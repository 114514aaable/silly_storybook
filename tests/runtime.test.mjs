import assert from 'node:assert/strict';
import test from 'node:test';

import { ERROR_CODES } from '../contracts/errors.mjs';
import { PHASES } from '../contracts/time.mjs';
import { createNarrativeState } from '../contracts/state.mjs';
import { testCondition, validateCondition } from '../runtime/conditions.mjs';
import { applyNarrativeEffects, describeDelta, validateEffect } from '../runtime/effects.mjs';
import { parseCommand, resolveCommand } from '../runtime/commands.mjs';
import { createRng, rollCheck } from '../runtime/rng.mjs';
import { act, choose, command, startStory } from './helpers.mjs';

// ------------------------------------------------------------------- 骰子

test('骰子是确定性的：同 seed 同序列，不同 seed 分开', () => {
  const a = createRng(7);
  const b = createRng(7);
  const c = createRng(8);
  const seqA = Array.from({ length: 8 }, () => a.d10());
  const seqB = Array.from({ length: 8 }, () => b.d10());
  const seqC = Array.from({ length: 8 }, () => c.d10());
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, seqC);
  assert.ok(seqA.every((value) => value >= 1 && value <= 10));
});

test('检定是 d10 + 修正 >= DC，并且暴露 rolled/bonus/total', () => {
  const rng = createRng(11);
  const result = rollCheck(rng, { dc: 7, bonus: 2 });
  assert.equal(result.dc, 7);
  assert.equal(result.bonus, 2);
  assert.equal(result.total, result.rolled + 2);
  assert.equal(result.success, result.total >= 7);
  assert.equal(rng.cursor, 1);
});

// ------------------------------------------------------------------- 条件

test('条件 DSL：fact / clue / clock / relationship / visited / all / any / not', () => {
  const state = createNarrativeState({ clockMax: { 'clock.guard': 4 } });
  state.facts['fact.door_noticed'] = true;
  state.facts['clue.salt'] = true;
  state.clocks['clock.guard'].value = 3;
  state.relationships['npc.innkeeper'] = 2;
  state.visited.push('tavern.arrival');

  assert.equal(testCondition(state, { fact: 'fact.door_noticed' }), true);
  assert.equal(testCondition(state, { fact: 'fact.door_noticed', is: false }), false);
  assert.equal(testCondition(state, { clue: 'clue.salt' }), true);
  assert.equal(testCondition(state, { noClue: 'clue.key' }), true);
  assert.equal(testCondition(state, { clockAtLeast: { key: 'clock.guard', value: 3 } }), true);
  assert.equal(testCondition(state, { clockBelow: { key: 'clock.guard', value: 3 } }), false);
  assert.equal(testCondition(state, { relationshipAtLeast: { actor: 'npc.innkeeper', value: 2 } }), true);
  assert.equal(testCondition(state, { visited: 'tavern.arrival' }), true);
  assert.equal(testCondition(state, [{ fact: 'fact.door_noticed' }, { clue: 'clue.salt' }]), true);
  assert.equal(testCondition(state, { all: [{ clue: 'clue.salt' }, { noClue: 'clue.key' }] }), true);
  assert.equal(testCondition(state, { any: [{ clue: 'clue.key' }, { clue: 'clue.salt' }] }), true);
  assert.equal(testCondition(state, { not: { clue: 'clue.key' } }), true);
  assert.equal(testCondition(state, undefined), true);
});

test('条件写错要在装载时就抛：未知操作符 / 未知时钟', () => {
  assert.throws(() => validateCondition({ fatc: 'typo' }), /未知条件字段/);
  assert.throws(
    () => validateCondition({ fact: 'x', clockAtLeast: { key: 'clock.guard', value: 1 } }),
    /恰好包含一个操作符/,
  );
  const state = createNarrativeState();
  assert.throws(() => testCondition(state, { clockAtLeast: { key: 'clock.nope', value: 1 } }), /未知时钟/);
});

// ------------------------------------------------------------------- 效果

test('effect：fact.set 产生 before/after 的 delta，并且 note 变成可见观察', () => {
  const state = createNarrativeState();
  const applied = applyNarrativeEffects(state, [
    { op: 'fact.set', key: 'fact.door_noticed', value: true, label: '门口', note: '门框上多了一根新铁钉。' },
  ]);
  assert.equal(state.facts['fact.door_noticed'], true);
  assert.equal(applied.deltas.length, 1);
  assert.equal(applied.deltas[0].before, undefined);
  assert.equal(applied.deltas[0].after, true);
  assert.equal(applied.deltas[0].reason, '门框上多了一根新铁钉。');
  assert.deepEqual(applied.observations, ['门框上多了一根新铁钉。']);
  assert.equal(describeDelta(applied.deltas[0]), '门口：— → 是');
});

test('effect：时钟封顶，满了就产出风险提示', () => {
  const state = createNarrativeState({ clockMax: { 'clock.guard': 4 } });
  const first = applyNarrativeEffects(state, [
    { op: 'clock.advance', key: 'clock.guard', label: '守卫的耐心', by: 3, note: '靴子在石板上蹭了一下。' },
  ]);
  assert.equal(state.clocks['clock.guard'].value, 3);
  assert.equal(first.risks.length, 0);

  const second = applyNarrativeEffects(state, [
    { op: 'clock.advance', key: 'clock.guard', label: '守卫的耐心', by: 3, note: '门口的影子不动了。' },
  ]);
  assert.equal(state.clocks['clock.guard'].value, 4);
  assert.equal(second.risks.length, 1);
  assert.match(second.risks[0], /已经满了/);

  const third = applyNarrativeEffects(state, [
    { op: 'clock.advance', key: 'clock.guard', label: '守卫的耐心', note: '影子还是没动。' },
  ]);
  assert.equal(third.deltas.length, 0);
  assert.deepEqual(third.observations, ['影子还是没动。']);
});

test('effect：故事时间只能向前，跨天要正确进位', () => {
  const state = createNarrativeState();
  const first = applyNarrativeEffects(state, [
    { op: 'story.advance', phases: 1, note: '天又暗了一层。' },
  ]);
  assert.deepEqual(state.time.story, { day: 1, phase: '入夜' });
  assert.equal(first.deltas.length, 1);
  assert.equal(first.deltas[0].before, '第 1 天 · 黄昏');
  assert.equal(first.deltas[0].after, '第 1 天 · 入夜');

  applyNarrativeEffects(state, [{ op: 'story.advance', phases: 3, note: '一夜过去。' }]);
  assert.deepEqual(state.time.story, { day: 2, phase: '黄昏' });

  assert.throws(() => applyNarrativeEffects(state, [{ op: 'story.advance', phases: 0, note: '不能退。' }]), /只能向前/);

  const set = applyNarrativeEffects(state, [
    { op: 'story.set', day: 3, phase: '深夜', note: '你在第二天早上醒来。' },
  ]);
  assert.deepEqual(state.time.story, { day: 3, phase: '深夜' });
  assert.equal(set.deltas[0].before, '第 2 天 · 黄昏');
  assert.equal(set.deltas[0].after, '第 3 天 · 深夜');
});

test('effect 没写 note / 未知 op / 线索前缀错 都会被拒绝', () => {
  assert.throws(() => validateEffect({ op: 'fact.set', key: 'fact.x', value: true }), /缺少 note/);
  assert.throws(() => validateEffect({ op: 'state.overwrite', note: 'x' }), /未知 effect\.op/);
  assert.throws(() => validateEffect({ op: 'clue.reveal', id: 'salt', note: 'x' }), /必须以 "clue\." 开头/);
});

// ------------------------------------------------------------------- 命令

test('CommandRouter：choose / move / talk / use / wait 都能匹配到行动', () => {
  const { runtime } = startStory(7);
  act(runtime, 'arrival.enter');

  assert.equal(parseCommand({ kind: 'talk', npcId: 'npc.innkeeper' }).ok, true);

  const node = runtime.node;
  const state = runtime.state;

  assert.equal(resolveCommand({ kind: 'choose', choiceId: 'rumor.talk_innkeeper' }, { node, state }).action.id, 'rumor.talk_innkeeper');
  assert.equal(resolveCommand({ kind: 'talk', npcId: 'npc.innkeeper' }, { node, state }).action.id, 'rumor.talk_innkeeper');
  assert.equal(resolveCommand({ kind: 'move', to: 'tavern.corner' }, { node, state }).action.id, 'rumor.go_corner');
  assert.equal(resolveCommand({ kind: 'wait' }, { node, state }).wait, true);

  assert.equal(resolveCommand({ kind: 'choose', choiceId: 'nope' }, { node, state }).error.code, ERROR_CODES.COMMAND_UNKNOWN);
  assert.equal(resolveCommand({ kind: 'choose', choiceId: 'rumor.leave_back' }, { node, state }).error.code, ERROR_CODES.COMMAND_UNAVAILABLE);
  assert.equal(resolveCommand({ kind: 'move', to: 'tavern.door' }, { node, state }).error.code, ERROR_CODES.COMMAND_UNAVAILABLE);
  assert.equal(resolveCommand({ kind: 'talk', npcId: 'npc.nobody' }, { node, state }).error.code, ERROR_CODES.COMMAND_UNAVAILABLE);
});

test('talk / move 命令真的能驱动游戏，和 choose 等价', () => {
  const viaCommand = startStory(7).runtime;
  act(viaCommand, 'arrival.enter');
  const talked = viaCommand.execute({ kind: 'talk', npcId: 'npc.innkeeper', expectedVersion: viaCommand.state.version });
  assert.equal(talked.accepted, true);

  const viaChoice = startStory(7).runtime;
  act(viaChoice, 'arrival.enter');
  const chosen = choose(viaChoice, 'rumor.talk_innkeeper');
  assert.deepEqual(talked.roll, chosen.roll);
});

// ------------------------------------------------------- StoryRuntime 的拒绝

test('open 之后版本为 1、visited 有起始场景，重复 open 会被拒绝', () => {
  const { runtime } = startStory(7);
  assert.equal(runtime.node.id, 'tavern.arrival');
  assert.equal(runtime.state.version, 1);
  assert.deepEqual(runtime.state.visited, ['tavern.arrival']);
  assert.throws(() => runtime.open(), /已经打开/);
});

test('被拒命令带错误码：格式错 / 旧版本 / 未知选项 / 结束之后', () => {
  const { runtime } = startStory(7);
  const version = runtime.state.version;

  const malformed = runtime.execute({ kind: 'choose' });
  assert.equal(malformed.accepted, false);
  assert.equal(malformed.error.code, ERROR_CODES.COMMAND_INVALID);

  const stale = runtime.execute({ kind: 'choose', choiceId: 'arrival.observe', expectedVersion: version - 1 });
  assert.equal(stale.accepted, false);
  assert.equal(stale.error.code, ERROR_CODES.COMMAND_STALE);
  assert.equal(stale.error.retryable, true);

  const unknown = runtime.execute({ kind: 'choose', choiceId: 'arrival.fly', expectedVersion: version });
  assert.equal(unknown.accepted, false);
  assert.equal(unknown.error.code, ERROR_CODES.COMMAND_UNKNOWN);
  assert.equal(unknown.error.retryable, false);

  assert.equal(runtime.state.version, version, '被拒的命令不应该改变版本');
  assert.equal(runtime.state.turn, 1);
});

test('换到角落以后，吧台的行动不可用（错误码是 unavailable）', () => {
  const { runtime } = startStory(7);
  act(runtime, 'arrival.enter');
  assert.equal(runtime.state.location, 'tavern.bar');

  const corner = act(runtime, 'rumor.go_corner');
  assert.equal(corner.accepted, true);
  assert.equal(runtime.state.location, 'tavern.corner');
  assert.ok(!runtime.choices.some((choice) => choice.id === 'rumor.talk_innkeeper'));

  const rejected = command(runtime, { kind: 'choose', choiceId: 'rumor.talk_innkeeper' });
  assert.equal(rejected.accepted, false);
  assert.equal(rejected.error.code, ERROR_CODES.COMMAND_UNAVAILABLE);
});

// ------------------------------------------------------------- 时间

test('逻辑时间和故事时间分开：行动只推逻辑拍，过夜必须由内容显式推进', () => {
  const { runtime } = startStory(7);
  const before = structuredClone(runtime.state.time);

  act(runtime, 'arrival.observe');
  assert.equal(runtime.state.time.logical.tick, before.logical.tick + 1);
  assert.deepEqual(runtime.state.time.story, before.story, '闲聊不该让故事时间走');

  act(runtime, 'arrival.enter');
  assert.deepEqual(runtime.state.time.story, before.story);

  // 只有离开酒馆（内容里写了 story.advance）才推进故事时间
  act(runtime, 'rumor.leave_normal');
  assert.notDeepEqual(runtime.state.time.story, before.story);
  assert.ok(PHASES.includes(runtime.state.time.story.phase));
});

test('advanceTime：推进一拍有旁白有反馈，故事时间不动', () => {
  const { runtime } = startStory(7);
  const before = structuredClone(runtime.state.time);
  const outcome = runtime.advanceTime();
  assert.equal(outcome.accepted, true);
  assert.equal(runtime.state.time.logical.tick, before.logical.tick + 1);
  assert.deepEqual(runtime.state.time.story, before.story);
  assert.ok(outcome.feedback.observations.length + outcome.feedback.deltas.length > 0);
});

test('view 是纯投影：可 JSON 化，且不泄露完整状态', () => {
  const { runtime } = startStory(7);
  act(runtime, 'arrival.enter');

  const view = runtime.view;
  assert.equal(view.version, runtime.state.version);
  assert.equal(view.tick, runtime.state.time.logical.tick);
  assert.equal(view.day, runtime.state.time.story.day);
  assert.ok(Array.isArray(view.choices) && view.choices.length > 0);
  assert.ok(!('facts' in view), 'view 不应该带出完整 facts');
  assert.ok(!('transcript' in view), 'view 不应该带出完整 transcript');
  assert.deepEqual(JSON.parse(JSON.stringify(view)), view);
});
