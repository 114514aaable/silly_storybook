import assert from 'node:assert/strict';
import test from 'node:test';

import { buildMenuSummaries, buildShelfModel, storyMetaOf, summaryOf } from '../runtime/menu.mjs';
import { menuModelShape, validate } from '../contracts/index.mjs';
import { loadCatalog } from '../content/loader.mjs';
import { WIRED } from './helpers.mjs';

const PACKS = loadCatalog().map(({ content }) => ({ meta: storyMetaOf(content) }));

const saveMeta = (overrides = {}) => ({
  id: 'save-1',
  name: 'save-1',
  contentId: 'tavern',
  savedAt: '2026-12-10T10:00:00.000Z',
  turn: 12,
  tick: 14,
  day: 1,
  phase: '入夜',
  version: 23,
  scene: 'tavern.rumor',
  lastLine: '灰袍客人没有说话。',
  ...overrides,
});

test('目录里有三本书：酒馆 + 灯塔占位 + 卡法拉萨', () => {
  assert.equal(PACKS.length, 3);
  assert.deepEqual(PACKS.map((pack) => pack.meta.contentId), ['tavern', 'lantern', 'khasfara']);
  assert.equal(PACKS[1].meta.title, '灯塔的最后一夜');
  assert.equal(PACKS[1].meta.version, '0.0.1');
  assert.equal(PACKS[2].meta.title, '卡法拉萨 · 恐惧之村');
});

test('书架：每本书带存档数，最近一次存档决定“继续”', () => {
  const older = saveMeta({ id: 'old', savedAt: '2026-12-09T10:00:00.000Z' });
  const newer = saveMeta({ id: 'new', savedAt: '2026-12-10T12:00:00.000Z', lastLine: '纸上是盐路的批号。' });

  const model = buildShelfModel({
    packs: PACKS,
    savesByContent: { tavern: [older, newer], lantern: [] },
  });

  assert.equal(validate(model, menuModelShape).ok, true);
  assert.equal(model.title, '故事书');

  const tavern = model.packs.find((pack) => pack.contentId === 'tavern');
  assert.equal(tavern.saveCount, 2);
  assert.equal(tavern.lastSave.saveId, 'new');
  assert.equal(tavern.lastSave.lastLine, '纸上是盐路的批号。');
  assert.equal(tavern.lastSave.storyTitle, '酒馆的一夜');

  const lantern = model.packs.find((pack) => pack.contentId === 'lantern');
  assert.equal(lantern.saveCount, 0);
  assert.equal(lantern.lastSave, undefined, '没读过就没有 lastSave');
});

test('书架摘要不加载完整快照：缺 scene / lastLine 也能构建', () => {
  const bare = saveMeta({ id: 'bare', scene: undefined, lastLine: undefined });
  const model = buildShelfModel({ packs: PACKS, savesByContent: { tavern: [bare] } });
  const tavern = model.packs.find((pack) => pack.contentId === 'tavern');

  assert.equal(tavern.lastSave.chapter, '');
  assert.equal(tavern.lastSave.lastLine, '');
  assert.equal(validate(model, menuModelShape).ok, true);
});

test('summaryOf / buildMenuSummaries：按 updatedAt 倒序，带上书名', () => {
  const meta = storyMetaOf(WIRED.content);
  const summaries = buildMenuSummaries(
    [saveMeta({ id: 'a', savedAt: '2026-12-08T10:00:00.000Z' }), saveMeta({ id: 'b', savedAt: '2026-12-10T10:00:00.000Z' })],
    meta,
  );

  assert.equal(summaries[0].saveId, 'b');
  assert.equal(summaries[0].storyTitle, '酒馆的一夜');
  assert.equal(summaryOf(saveMeta({ id: 'x' }), meta).chapter, 'tavern.rumor');
});

test('一本书可以有很多存档：书架只显示最新的，但存档数照实统计', () => {
  const saves = [1, 2, 3].map((index) =>
    saveMeta({ id: `s${index}`, savedAt: `2026-12-10T0${index}:00:00.000Z` }),
  );
  const model = buildShelfModel({ packs: PACKS, savesByContent: { tavern: saves } });
  const tavern = model.packs.find((pack) => pack.contentId === 'tavern');

  assert.equal(tavern.saveCount, 3);
  assert.equal(tavern.lastSave.saveId, 's3');
});
