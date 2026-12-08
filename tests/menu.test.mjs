import assert from 'node:assert/strict';
import test from 'node:test';

import { buildMenuModel, buildMenuSummaries, storyMetaOf } from '../runtime/menu.mjs';
import { menuModelShape, storyMetaShape } from '../contracts/index.mjs';
import { validate } from '../contracts/index.mjs';
import { WIRED } from './helpers.mjs';

const META = storyMetaOf(WIRED.content);

const saveMeta = (overrides = {}) => ({
  id: 'save-1',
  name: 'save-1',
  contentId: 'tavern',
  savedAt: '2026-12-09T10:00:00.000Z',
  turn: 12,
  tick: 14,
  day: 1,
  phase: '入夜',
  version: 23,
  scene: 'tavern.rumor',
  lastLine: '灰袍客人没有说话。',
  ...overrides,
});

test('storyMetaOf：从 content 抽出 StoryMeta，版本转成字符串', () => {
  assert.equal(validate(META, storyMetaShape).ok, true);
  assert.equal(META.contentId, 'tavern');
  assert.equal(META.version, '0.1.0');
  assert.equal(META.startNode, 'tavern.arrival');
  assert.ok(META.description.length > 0);
});

test('无存档：继续与读取都禁用，新故事可用', () => {
  const model = buildMenuModel({ meta: META, summaries: [] });
  assert.equal(validate(model, menuModelShape).ok, true);

  const byId = Object.fromEntries(model.primary.map((action) => [action.id, action]));
  assert.equal(byId.continue.enabled, false);
  assert.match(byId.continue.disabledReason, /没有存档/);
  assert.equal(byId.load.enabled, false);
  assert.equal(byId.new.enabled, true);
  assert.equal(model.continue.enabled, false);
  assert.equal(model.continue.summary, undefined, '没有存档时不该带 summary');
});

test('有存档：继续带 chapter + lastLine，并按 updatedAt 取最新', () => {
  const older = saveMeta({ id: 'old', savedAt: '2026-12-08T10:00:00.000Z', scene: 'tavern.arrival' });
  const newer = saveMeta({ id: 'new', savedAt: '2026-12-09T12:00:00.000Z', scene: 'tavern.rumor', lastLine: '纸上是盐路的批号。' });

  const summaries = buildMenuSummaries([older, newer], META);
  assert.equal(summaries[0].saveId, 'new', '最新的排第一');

  const model = buildMenuModel({ meta: META, summaries });
  assert.equal(model.continue.enabled, true);
  assert.equal(model.continue.summary.saveId, 'new');
  assert.equal(model.continue.summary.chapter, 'tavern.rumor');
  assert.equal(model.continue.summary.lastLine, '纸上是盐路的批号。');
  assert.match(model.continue.detail, /酒馆的一夜/);
  assert.match(model.continue.detail, /纸上是盐路的批号/);

  const first = model.primary[0];
  assert.equal(first.id, 'continue');
  assert.equal(first.summary, undefined, 'primary 里的按钮不带 summary');
  assert.equal(validate(model, menuModelShape).ok, true);
});

test('菜单摘要不依赖完整快照：缺 lastLine / scene 也能显示', () => {
  const bare = saveMeta({ id: 'bare', scene: undefined, lastLine: undefined });
  const model = buildMenuModel({ meta: META, summaries: buildMenuSummaries([bare], META) });
  assert.equal(model.continue.enabled, true);
  assert.equal(model.continue.summary.chapter, '');
  assert.equal(model.continue.summary.lastLine, '');
  assert.match(model.continue.detail, /酒馆的一夜/);
  assert.equal(validate(model, menuModelShape).ok, true);
});
