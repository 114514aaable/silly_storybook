import assert from 'node:assert/strict';
import test from 'node:test';

import { buildLane, prefixHit, resolveLane } from '../context/lanes.mjs';
import { applyForgetting, isAnchor, profileFor, retentionScore, touch } from '../memory/forgetting.mjs';
import { asTierProfile, estimateTokens, profileOf } from '../memory/profiles.mjs';

test('车道：弱 AI 共用 shared，中/强 AI 各自独立', () => {
  assert.equal(resolveLane({ tier: 'weak', id: 'npc.a' }), 'lane.shared');
  assert.equal(resolveLane({ id: 'npc.a' }), 'lane.shared');
  assert.equal(resolveLane({ tier: 'mid', id: 'npc.a' }), 'lane.unit.npc.a');
  assert.equal(resolveLane({ tier: 'strong', id: 'npc.a' }), 'lane.unit.npc.a');
});

test('车道：稳定部分不变时前缀命中，memory 增长只影响尾部', () => {
  const base = { persona: '你是老板。', knowledge: '知道盐路。', scene: '吧台。', input: '倒酒。' };

  const first = buildLane({ ...base, memory: '第 1 拍：他来了。' });
  const second = buildLane({ ...base, memory: '第 1 拍：他来了。\n第 2 拍：他走了。' });

  assert.equal(prefixHit(first, second).hit, true);

  const changed = buildLane({ ...base, persona: '你是灰袍客人。' });
  assert.equal(prefixHit(first, changed).hit, false);
});

test('遗忘：重要性高、时间近的记忆留下', () => {
  const entries = [
    { id: 'a', turn: 1, importance: 9, text: '她救过你' },
    { id: 'b', turn: 1, importance: 0.1, text: '喝了杯水' },
    { id: 'c', turn: 10, importance: 3, text: '刚发生的事' },
  ];

  const { kept, forgotten } = applyForgetting(entries, { turn: 10, tier: 'strong' });
  const ids = kept.map((entry) => entry.id);

  assert.ok(ids.includes('a'));
  assert.ok(ids.includes('c'));
  assert.ok(forgotten.some((entry) => entry.id === 'b'));
});

test('遗忘：强 AI 记得比中 AI 多', () => {
  const entries = Array.from({ length: 30 }, (_, index) => ({
    id: `m${index}`,
    turn: index,
    importance: 5,
    text: `事件 ${index}`,
  }));

  const mid = applyForgetting(entries, { turn: 30, tier: 'mid' });
  const strong = applyForgetting(entries, { turn: 30, tier: 'strong' });

  assert.ok(strong.kept.length > mid.kept.length);
});

test('遗忘：半衰期越长，旧记忆衰减越慢', () => {
  const entry = { turn: 0, importance: 10 };
  const short = retentionScore(entry, { turn: 10, halfLife: 3 });
  const long = retentionScore(entry, { turn: 10, halfLife: 24 });

  assert.ok(long > short);
});

test('遗忘：容量上限生效且结果确定', () => {
  const entries = Array.from({ length: 100 }, (_, index) => ({
    id: `m${index}`,
    turn: 50,
    importance: 5,
  }));

  const first = applyForgetting(entries, { turn: 50, tier: 'weak' });
  const second = applyForgetting(entries, { turn: 50, tier: 'weak' });

  assert.equal(first.kept.length, profileFor('weak').capacity);
  assert.deepEqual(first.kept.map((entry) => entry.id), second.kept.map((entry) => entry.id));
});

test('遗忘：锚点永不淘汰', () => {
  const entries = [
    { id: 'promise', turn: 1, importance: 2, anchor: true, text: '答应带她走' },
    { id: 'small', turn: 1, importance: 0.1, text: '喝了杯水' },
  ];

  const { kept } = applyForgetting(entries, { turn: 50, tier: 'weak' });
  assert.ok(kept.some((entry) => entry.id === 'promise'));
  assert.equal(isAnchor(entries[0]), true);
});

test('遗忘：被忘掉的记忆可以交给摘要回调', () => {
  const entries = [
    { id: 'a', turn: 1, importance: 0.1, text: '雨很大' },
    { id: 'b', turn: 1, importance: 0.1, text: '他打了个喷嚏' },
    { id: 'keep', turn: 10, importance: 9, text: '她说出名字' },
  ];

  const result = applyForgetting(entries, {
    turn: 10,
    tier: 'weak',
    summarize: (forgotten) => forgotten.map((entry) => entry.text).join('；'),
  });

  assert.match(result.summary, /雨很大/);
  assert.ok(!result.summary.includes('她说出名字'));
});

test('遗忘：touch 刷新时间后更不容易被忘', () => {
  const old = { id: 'x', turn: 0, importance: 5 };
  const refreshed = touch(old, 20);

  assert.ok(retentionScore(refreshed, { turn: 20, halfLife: 8 }) > retentionScore(old, { turn: 20, halfLife: 8 }));
});

test('记忆档案：默认 average，未知档案报错', () => {
  assert.equal(profileOf({}).name, 'average');
  assert.equal(profileOf({ memoryProfile: 'sharp' }).capacity, 64);
  assert.throws(() => profileOf({ memoryProfile: 'godlike' }), /未知记忆档案/);
});

test('记忆档案：容量排序 forgetful < average < sharp < eidetic', () => {
  const order = ['forgetful', 'average', 'sharp', 'eidetic'].map((name) => profileOf({ memoryProfile: name }).capacity);
  for (let index = 1; index < order.length; index += 1) {
    assert.ok(order[index] > order[index - 1]);
  }
});

test('记忆档案：可直接喂给遗忘算法，且能估 token', () => {
  const profile = profileOf({ memoryProfile: 'sharp' });
  const entries = Array.from({ length: 100 }, (_, index) => ({ id: `m${index}`, turn: 50, importance: 5 }));

  const result = applyForgetting(entries, { turn: 50, profile: asTierProfile(profile) });
  assert.equal(result.kept.length, profile.capacity);
  assert.ok(estimateTokens(profile) > estimateTokens(profileOf({ memoryProfile: 'average' })));
});
