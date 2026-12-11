import assert from 'node:assert/strict';
import test from 'node:test';

import { loadCodex, normalizeBlock } from '../codex/loader.mjs';
import { renderEntry, renderSummary, visibleTo } from '../codex/render.mjs';

const BLOCKS = [
  {
    block: 'core.institution',
    id: 'institution.currency',
    summary: '盐票是这一带通行的货币。',
    visibility: 'public',
    tags: ['economy'],
    body: '盐票由盐商行会发行……',
    data: { backedBy: 'salt' },
  },
  {
    block: 'core.mechanic',
    id: 'mechanic.force',
    summary: '力量 10 约等于一拳打碎木板。',
    visibility: 'hidden',
    tags: ['mechanics'],
    data: { scale: 'force', unit: 'N' },
  },
  {
    block: 'mymod.secret',
    id: 'secret.grey-cloak',
    summary: '灰袍客人其实是守塔人。',
    visibility: 'npc:npc.innkeeper',
    tags: ['secret'],
  },
];

test('块校验：命名空间、summary、visibility', () => {
  assert.throws(() => normalizeBlock({ block: 'bad', id: 'x', summary: 's' }), /命名空间/);
  assert.throws(() => normalizeBlock({ block: 'core.x', id: 'x', summary: '' }), /summary/);
  assert.throws(
    () => normalizeBlock({ block: 'core.x', id: 'x', summary: 's', visibility: 'everyone' }),
    /visibility/,
  );
});

test('加载：同 id 冲突默认报错，显式 overrides 才允许覆盖', () => {
  const duplicate = [
    { block: 'core.a', id: 'same', summary: 'A' },
    { block: 'mymod.a', id: 'same', summary: 'B' },
  ];

  assert.throws(() => loadCodex(duplicate), /冲突/);

  const merged = loadCodex(duplicate, { overrides: ['same'] });
  assert.equal(merged.get('same').summary, 'B');
});

test('投影：观察者全知，玩家只看 public，NPC 额外看自己的条目', () => {
  const codex = loadCodex(BLOCKS);

  const observer = renderSummary(codex, { view: 'observer' });
  assert.match(observer, /institution\.currency/);
  assert.match(observer, /mechanic\.force/);
  assert.match(observer, /secret\.grey-cloak/);

  const player = renderSummary(codex, { view: 'player' });
  assert.match(player, /institution\.currency/);
  assert.doesNotMatch(player, /mechanic\.force/);
  assert.doesNotMatch(player, /secret\.grey-cloak/);

  const npc = renderSummary(codex, { view: 'npc', actor: 'npc.innkeeper' });
  assert.match(npc, /secret\.grey-cloak/);

  const otherNpc = renderSummary(codex, { view: 'npc', actor: 'npc.stranger' });
  assert.doesNotMatch(otherNpc, /secret\.grey-cloak/);
});

test('投影：按 id 排序，输出稳定（缓存前缀）', () => {
  const codex = loadCodex([...BLOCKS].reverse());
  const first = renderSummary(codex, { view: 'observer' });
  const second = renderSummary(codex, { view: 'observer' });
  assert.equal(first, second);
  assert.ok(first.indexOf('institution.currency') < first.indexOf('secret.grey-cloak'));
});

test('按需读取：玩家看不到 hidden 条目的 body', () => {
  const codex = loadCodex(BLOCKS);

  assert.equal(renderEntry(codex, 'mechanic.force', { view: 'player' }), null);
  assert.ok(renderEntry(codex, 'mechanic.force', { view: 'observer' }).brief !== undefined);
  assert.equal(visibleTo(codex.get('secret.grey-cloak'), 'npc', 'npc.innkeeper'), true);
});
