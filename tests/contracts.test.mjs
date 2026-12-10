import assert from 'node:assert/strict';
import test from 'node:test';

import {
  actionShape,
  createNarrativeState,
  hasVisibleFeedback,
  narrativeProposalShape,
  storyCommandShape,
  validate,
  dialogueViewShape,
  feedbackShape,
  narrativeStateShape,
  outcomeShape,
  scenePacketShape,
} from '../contracts/index.mjs';
import { fromNarrativeAction } from '../runtime/commands.mjs';
import { buildScenePacket } from '../runtime/scenes.mjs';
import { WIRED } from './helpers.mjs';

const { canon, content } = WIRED;

test('NarrativeState 工厂产出合法状态，时间是 logical + story 两套', () => {
  const state = createNarrativeState({ seed: 3, clockMax: { 'clock.guard': 4 } });
  assert.equal(validate(state, narrativeStateShape).ok, true);
  assert.deepEqual(state.clocks['clock.guard'], { value: 0, max: 4 });
  assert.deepEqual(state.time, { logical: { tick: 0 }, story: { day: 1, phase: '黄昏' } });
  for (const key of ['facts', 'factions', 'knowledge', 'relationships']) {
    assert.deepEqual(state[key], {});
  }
  assert.deepEqual(state.visited, []);
  assert.deepEqual(state.transcript, []);
  assert.equal(state.version, 0);
});

test('状态里多出未知字段会被拒绝（防止悄悄改契约）', () => {
  const state = createNarrativeState();
  state.clues = ['clue.salt'];
  const result = validate(state, narrativeStateShape);
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /未知字段/);
});

test('ScenePacket：真实场景能通过校验，缺 zones 会被拒绝', () => {
  const state = createNarrativeState({
    clockMax: Object.fromEntries(Object.entries(canon.clocks).map(([id, clock]) => [id, clock.max])),
  });
  state.location = 'tavern.bar';
  const packet = buildScenePacket({ node: content.nodes['tavern.rumor'], state, canon });
  assert.equal(validate(packet, scenePacketShape).ok, true);
  assert.equal(packet.mode, 'tabletop');
  assert.equal(packet.scope.id, 'tavern.bar');
  assert.ok(packet.entities.some((entity) => entity.id === 'npc.innkeeper'));

  const broken = { ...packet };
  delete broken.zones;
  assert.equal(validate(broken, scenePacketShape).ok, false);
});

test('StoryCommand：五种命令，权重字段缺失要被拒', () => {
  assert.equal(validate({ kind: 'choose', choiceId: 'arrival.enter' }, storyCommandShape).ok, true);
  assert.equal(validate({ kind: 'move', to: 'tavern.corner' }, storyCommandShape).ok, true);
  assert.equal(validate({ kind: 'talk', npcId: 'npc.innkeeper' }, storyCommandShape).ok, true);
  assert.equal(validate({ kind: 'use', targetId: 'crate' }, storyCommandShape).ok, true);
  assert.equal(validate({ kind: 'wait' }, storyCommandShape).ok, true);

  assert.equal(validate({ kind: 'choose' }, storyCommandShape).ok, false);
  assert.equal(validate({ kind: 'fly', to: 'moon' }, storyCommandShape).ok, false);
});

test('NarrativeAction 是对外契约：六个 kind，且有唯一的适配入口', () => {
  const base = { id: 'arrival.observe', sceneId: 'tavern.arrival', actor: 'player', kind: 'search' };
  assert.equal(validate({ ...base, expectedVersion: 1 }, actionShape).ok, true);
  assert.equal(validate({ ...base, kind: 'cast', expectedVersion: 1 }, actionShape).ok, false);

  assert.deepEqual(fromNarrativeAction({ ...base, kind: 'move', target: 'tavern.corner' }), {
    kind: 'move',
    to: 'tavern.corner',
  });
  assert.deepEqual(fromNarrativeAction({ ...base, kind: 'talk', target: 'npc.innkeeper' }), {
    kind: 'talk',
    npcId: 'npc.innkeeper',
  });
  assert.deepEqual(fromNarrativeAction({ ...base, kind: 'wait' }), { kind: 'wait' });
  assert.deepEqual(fromNarrativeAction({ ...base, expectedVersion: 4 }), {
    kind: 'choose',
    choiceId: 'arrival.observe',
    expectedVersion: 4,
  });
});

test('Outcome：narration 不能为空，feedback 结构必须完整', () => {
  const outcome = {
    ok: true,
    accepted: true,
    narration: '你推开门。',
    feedback: { narration: '你推开门。', observations: ['门轴响了一声。'], deltas: [], hooks: [], risks: [] },
    scenePatch: [],
  };
  assert.equal(validate(outcome, outcomeShape).ok, true);
  assert.equal(validate({ ...outcome, narration: '  ' }, outcomeShape).ok, false);
  assert.equal(validate({ ...outcome, feedback: { narration: 'x' } }, outcomeShape).ok, false);
});

test('Outcome.error：拒绝必须带有限错误码，未知码会被拒', () => {
  const rejected = {
    ok: false,
    accepted: false,
    narration: '这个场景里没有那个行动。',
    feedback: { narration: '这个场景里没有那个行动。', observations: [], deltas: [], hooks: [], risks: [] },
    scenePatch: [],
    error: { code: 'command.unknown', message: '没有这个行动', retryable: false },
  };
  assert.equal(validate(rejected, outcomeShape).ok, true);

  rejected.error = { code: 'something.fine', message: '随便写', retryable: false };
  assert.equal(validate(rejected, outcomeShape).ok, false, '错误码必须是有限集合');

  rejected.error = { code: 'command.stale', message: '版本旧了', retryable: 'yes' };
  assert.equal(validate(rejected, outcomeShape).ok, false);
});

test('FeedbackBundle：delta 必须带 reason，否则就是“静默改数值”', () => {
  const feedback = {
    narration: '灯晃了一下。',
    observations: [],
    deltas: [{ label: '守卫的耐心', before: 0, after: 1 }],
    hooks: [],
    risks: [],
  };
  assert.equal(validate(feedback, feedbackShape).ok, false);
  feedback.deltas[0].reason = '你听见了靴子声。';
  assert.equal(validate(feedback, feedbackShape).ok, true);
});

test('hasVisibleFeedback：只有 narration 不算一条反馈；有 delta 必须有 observation 或 hook', () => {
  const silent = {
    ok: true,
    accepted: true,
    narration: '你等着。',
    feedback: { narration: '你等着。', observations: [], deltas: [], hooks: [], risks: [] },
    scenePatch: [],
  };
  assert.equal(hasVisibleFeedback(silent), false);

  const deltaOnly = structuredClone(silent);
  deltaOnly.feedback.deltas.push({ label: '守卫的耐心', before: 0, after: 1, reason: '靴子声近了。' });
  assert.equal(hasVisibleFeedback(deltaOnly), false);

  const explained = structuredClone(deltaOnly);
  explained.feedback.observations.push('靴子声近了。');
  assert.equal(hasVisibleFeedback(explained), true);

  assert.equal(hasVisibleFeedback({ ...silent, ok: false, accepted: false }), true, '被拒的命令不算一个回合');
});

test('DialogueView / NarrativeProposal 的形状是定死的（M2 之前只校验不实现）', () => {
  const view = {
    protocol: 1,
    contentId: 'tavern',
    sceneId: 'tavern.arrival',
    sceneTitle: '酒馆 · 门口',
    scene: {
      protocol: 1,
      sceneId: 'tavern.arrival',
      scope: { kind: 'room', id: 'tavern.door' },
      mode: 'tabletop',
      time: { day: 1, phase: '黄昏', tick: 0 },
      observer: { id: 'player' },
      zones: [{ id: 'tavern.door', name: '门口' }],
      exits: [],
      entities: [],
      activities: [],
      allowedActions: [],
    },
    stack: ['tavern.arrival'],
    version: 1,
    tick: 0,
    day: 1,
    phase: '黄昏',
    clocks: [],
    clues: [],
    relationships: [],
    entities: [],
    inventory: [],
    flags: [],
    choices: [],
    canWait: true,
    finished: false,
  };
  assert.equal(validate(view, dialogueViewShape).ok, true);

  const proposal = {
    kind: 'dialogue',
    text: '他说：“今晚不太平。”',
    meta: { model: 'fake', promptHash: 'abc', latencyMs: 12 },
  };
  assert.equal(validate(proposal, narrativeProposalShape).ok, true);
  const withEffect = { ...proposal, effects: [{ op: 'fact.set', key: 'x', value: true, note: 'x' }] };
  assert.equal(validate(withEffect, narrativeProposalShape).ok, false, 'AI 输出里不允许有 Effect');
});
