import assert from 'node:assert/strict';
import test from 'node:test';

import { hasVisibleFeedback } from '../contracts/index.mjs';
import { CANON } from '../canon/tavern.mjs';
import tavernContent from '../content/tavern/index.mjs';
import { loadCanon, loadContent } from '../content/loader.mjs';
import { WIRED, act, startStory, tryChoose } from './helpers.mjs';

const PLAY_SCRIPT = [
  'arrival.observe',
  'arrival.listen',
  'arrival.enter',
  'rumor.talk_innkeeper',
  'rumor.talk_innkeeper',
  'rumor.talk_innkeeper',
  'rumor.ask_merchant',
  'rumor.ask_merchant',
  'rumor.search_crate',
  'rumor.search_crate',
  'rumor.go_corner',
  'rumor.corner_table',
  'rumor.return_bar',
];

test('跑一整局：每个被接受的回合都有 narration + 至少一个可见后果（silent_turns = 0）', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const { runtime, opened } = startStory(seed);
    const outcomes = [opened.outcome];

    for (const actionId of PLAY_SCRIPT) {
      const outcome = tryChoose(runtime, actionId);
      if (outcome) outcomes.push(outcome);
    }
    if (!runtime.finished) {
      const exit = runtime.choices.find((choice) => choice.id.includes('leave'));
      if (exit) outcomes.push(act(runtime, exit.id));
    }

    const accepted = outcomes.filter((outcome) => outcome.accepted === true);
    assert.ok(accepted.length >= 8, `seed ${seed}: 应该有足够多的回合`);

    for (const outcome of accepted) {
      assert.equal(
        hasVisibleFeedback(outcome),
        true,
        `seed ${seed}: 出现了沉默的回合 → ${JSON.stringify(outcome.feedback)}`,
      );
      for (const delta of outcome.feedback.deltas) {
        assert.ok(delta.reason && delta.reason.trim() !== '', `seed ${seed}: delta 缺少 reason`);
      }
    }

    assert.equal(runtime.finished, true, `seed ${seed}: 应该走到结束场景`);
    const ending = accepted[accepted.length - 1];
    assert.ok(ending.feedback.hooks.length >= 1, `seed ${seed}: 结束场景必须有钩子`);
  }
});

test('delta 一定对应一条观察：CLI 不会印出“无解释的数值变化”', () => {
  const { runtime } = startStory(7);
  act(runtime, 'arrival.enter');
  const outcome = act(runtime, 'rumor.search_crate');
  if (outcome.feedback.deltas.length > 0) {
    assert.ok(outcome.feedback.observations.length > 0);
  }
  assert.ok(outcome.feedback.narration.trim().length > 0);
});

// ------------------------------------------------------- 内容校验（装载期）

function mutate(mutator) {
  const canon = structuredClone(CANON);
  const content = structuredClone(tavernContent);
  mutator({ canon, content });
  return { canon, content };
}

function loadMutated(mutator) {
  const { canon, content } = mutate(mutator);
  return loadContent(content, loadCanon(canon));
}

test('装载期拒绝 effect 没写 note 的内容', () => {
  assert.throws(
    () => loadMutated(({ content }) => delete content.nodes['tavern.arrival'].actions[0].effects[0].note),
    /缺少 note/,
  );
});

test('装载期拒绝“有检定没有失败分支”的内容', () => {
  assert.throws(
    () => loadMutated(({ content }) => delete content.nodes['tavern.arrival'].actions[1].onFailure),
    /onFailure/,
  );
});

test('装载期拒绝结束场景没有钩子的内容', () => {
  assert.throws(
    () => loadMutated(({ content }) => {
      for (const entry of content.nodes['tavern.leave'].entries) delete entry.hooks;
    }),
    /钩子/,
  );
});

test('装载期拒绝跳转到不存在节点的内容', () => {
  assert.throws(
    () => loadMutated(({ content }) => {
      content.nodes['tavern.arrival'].actions[2].next = 'tavern.nowhere';
    }),
    /未知节点/,
  );
});

test('装载期拒绝引用未声明线索的内容', () => {
  assert.throws(
    () => loadMutated(({ content }) => {
      const action = content.nodes['tavern.rumor'].actions[0];
      action.effects = [...(action.effects ?? []), { op: 'clue.reveal', id: 'clue.saltx', note: 'x' }];
    }),
    /未声明的线索/,
  );
});

test('装载期拒绝 talk 行动没写 npcId（命令路由会匹配不到）', () => {
  assert.throws(
    () => loadMutated(({ content }) => {
      const talk = content.nodes['tavern.rumor'].actions.find((action) => action.id === 'rumor.talk_innkeeper');
      delete talk.npcId;
    }),
    /必须写 npcId/,
  );
});

test('canon 与 content 分开校验：canonId 对不上就拒绝', () => {
  assert.throws(() => loadMutated(({ content }) => {
    content.canonId = 'another-world';
  }), /canonId/);
});

test('正式的酒馆包本身是合法的，且规模符合 v1 约定', () => {
  assert.ok(WIRED.content.nodes['tavern.arrival']);
  assert.ok(WIRED.content.nodes['tavern.rumor']);
  assert.ok(WIRED.content.nodes['tavern.leave']);
  assert.equal(Object.keys(WIRED.canon.locations).length, 3);
  assert.equal(Object.keys(WIRED.canon.npcs).length, 2);
  assert.equal(Object.keys(WIRED.canon.clocks).length, 2);
  assert.equal(Object.keys(WIRED.canon.clues).length, 3);
});
