import assert from 'node:assert/strict';
import test from 'node:test';

import { act, choose, repeatUntil, startStory } from './helpers.mjs';

test('主线：门口 → 吧台 → 离开，三条线索都能拿到', () => {
  const { runtime } = startStory(7);

  assert.equal(act(runtime, 'arrival.observe').accepted, true);

  const enter = act(runtime, 'arrival.enter');
  assert.equal(enter.accepted, true);
  assert.equal(enter.next, 'tavern.rumor');
  assert.equal(runtime.node.id, 'tavern.rumor');
  assert.equal(runtime.state.location, 'tavern.bar');

  repeatUntil(runtime, 'rumor.talk_innkeeper', (state) => state.clocks['clock.rumor'].value >= 1);
  assert.ok(runtime.state.clocks['clock.rumor'].value >= 1, '传闻时钟应该动过');

  repeatUntil(runtime, 'rumor.ask_merchant', (state) => state.facts['clue.salt'] === true);
  assert.equal(runtime.state.facts['clue.salt'], true, '应拿到线索 clue.salt');

  repeatUntil(runtime, 'rumor.search_crate', (state) => state.facts['clue.key'] === true);
  assert.equal(runtime.state.facts['clue.key'], true, '应拿到线索 clue.key');

  act(runtime, 'rumor.go_corner');
  assert.equal(runtime.state.location, 'tavern.corner');
  act(runtime, 'rumor.corner_table');
  assert.equal(runtime.state.facts['clue.letter'], true, '应拿到线索 clue.letter');

  const leave = runtime.availableAction('rumor.leave_back')
    ? act(runtime, 'rumor.leave_back')
    : runtime.availableAction('rumor.leave_guard')
      ? act(runtime, 'rumor.leave_guard')
      : act(runtime, 'rumor.leave_normal');

  assert.equal(leave.next, 'tavern.leave');
  assert.equal(runtime.node.id, 'tavern.leave');
  assert.equal(runtime.finished, true);

  assert.deepEqual(runtime.state.visited, ['tavern.arrival', 'tavern.rumor', 'tavern.leave']);
  assert.deepEqual(runtime.clues, ['clue.key', 'clue.letter', 'clue.salt']);
  assert.ok(leave.feedback.hooks.length >= 1, '结束场景必须留钩子');
  assert.ok(runtime.state.transcript.length >= 6);
});

test('选择真的改状态：同一行动成功和失败留下不同的 flag / 关系 / 时钟', () => {
  const samples = [];
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const { runtime } = startStory(seed);
    act(runtime, 'arrival.enter');
    const talk = act(runtime, 'rumor.talk_innkeeper');
    samples.push({ seed, talk, state: runtime.state });
  }

  const success = samples.filter(({ talk }) => talk.roll?.success);
  const failure = samples.filter(({ talk }) => talk.roll?.success === false);
  assert.ok(success.length > 0, '应该至少有一次成功');
  assert.ok(failure.length > 0, '应该至少有一次失败');

  const successState = success[0].state;
  assert.equal(successState.facts['fact.innkeeper_warm'], true);
  assert.ok(successState.clocks['clock.rumor'].value >= 1);

  const failureState = failure[0].state;
  assert.equal(failureState.relationships['npc.innkeeper'], -1);
  assert.ok(failureState.clocks['clock.guard'].value >= 1);
});

test('守卫的耐心满了，离开的方式就换了：leave_normal 消失，leave_guard 出现', () => {
  const { runtime } = startStory(11);
  act(runtime, 'arrival.enter');

  for (let index = 0; index < 4; index += 1) runtime.advanceTime();
  assert.equal(runtime.state.clocks['clock.guard'].value, 4);
  assert.equal(runtime.availableAction('rumor.leave_normal'), null);
  assert.ok(runtime.availableAction('rumor.leave_guard'));

  const leave = act(runtime, 'rumor.leave_guard');
  assert.equal(runtime.state.facts['event.guard_arrives'], true);
  assert.equal(leave.next, 'tavern.leave');
  assert.match(leave.narration, /守卫/);
  assert.equal(runtime.finished, true);
});

test('门口的提前离开也走得到结尾，并且照样有钩子', () => {
  const { runtime } = startStory(7);
  const leave = act(runtime, 'arrival.leave');
  assert.equal(leave.next, 'tavern.leave');
  assert.equal(runtime.finished, true);
  assert.equal(runtime.state.facts['clue.salt'], undefined);
  assert.match(leave.narration, /像一个没关掉的问题/);
  assert.ok(leave.feedback.hooks.length >= 1);
});

test('同一个 seed + 同一串命令 = 同一串骰子', () => {
  const first = startStory(7);
  const second = startStory(7);
  const a = act(first.runtime, 'arrival.listen');
  const b = act(second.runtime, 'arrival.listen');
  assert.deepEqual(a.roll, b.roll);
  assert.equal(first.runtime.state.rollIndex, second.runtime.state.rollIndex);
});

test('结束场景之后不能再提交命令，也不能再推进时间', () => {
  const { runtime } = startStory(7);
  choose(runtime, 'arrival.leave');
  assert.equal(runtime.finished, true);

  const rejected = runtime.advanceTime();
  assert.equal(rejected.accepted, false);
  assert.match(rejected.narration, /已经结束/);
  assert.equal(runtime.choices.length + (runtime.view.canWait ? 1 : 0), 0);
});
