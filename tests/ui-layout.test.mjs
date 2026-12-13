import assert from 'node:assert/strict';
import test from 'node:test';

import {
  defaultLayout,
  hidePanel,
  isVisible,
  movePanel,
  normalizeLayout,
  setActive,
  showPanel,
  zoneOf,
} from '../hosts/web/public/layout-core.mjs';

test('默认布局：所有面板各就各位', () => {
  const layout = defaultLayout();
  assert.deepEqual(layout.zones.left, ['status', 'info']);
  assert.deepEqual(layout.zones.center, ['scene', 'log']);
  assert.equal(zoneOf(layout, 'bag'), 'bottom');
  assert.equal(isVisible(layout, 'left', 'status'), true);
  assert.equal(isVisible(layout, 'left', 'info'), false);
});

test('normalize：未知 id / 重复 / 缺失都能收敛', () => {
  const layout = normalizeLayout({
    zones: { left: ['status', 'status', 'ghost'], center: ['scene'], right: [], bottom: [] },
    active: { left: 'ghost' },
    hidden: ['bag', 'ghost'],
  });

  // status 保留；缺失的 info 按默认归位到左区；ghost 被丢掉
  assert.deepEqual(layout.zones.left, ['status', 'info']);
  assert.ok(!layout.hidden.includes('ghost'));
  assert.ok(!layout.zones.left.includes('ghost'));
  // 显式 hidden 的 bag 保持隐藏（不会消失，管理器能找回）
  assert.ok(layout.hidden.includes('bag'));
  assert.ok(!layout.zones.bottom.includes('bag'));
  assert.ok(layout.zones.right.includes('choices'));
  // active 回落到第一个可见面板
  assert.equal(layout.active.left, 'status');
});

test('movePanel：跨区移动，并成为该区 active', () => {
  let layout = defaultLayout();
  layout = movePanel(layout, 'bag', 'left');
  assert.equal(zoneOf(layout, 'bag'), 'left');
  assert.equal(layout.active.left, 'bag');
  assert.ok(!layout.zones.bottom.includes('bag'));
});

test('hidePanel：隐藏后仍在 hidden 里，可找回', () => {
  let layout = defaultLayout();
  layout = hidePanel(layout, 'log');
  assert.equal(zoneOf(layout, 'log'), null);
  assert.ok(layout.hidden.includes('log'));
  assert.equal(layout.active.center, 'scene');

  layout = showPanel(layout, 'log');
  assert.equal(zoneOf(layout, 'log'), 'center');
  assert.ok(!layout.hidden.includes('log'));
});

test('setActive：只能激活本区的面板', () => {
  let layout = defaultLayout();
  layout = setActive(layout, 'center', 'log');
  assert.equal(layout.active.center, 'log');
  layout = setActive(layout, 'center', 'bag');
  assert.equal(layout.active.center, 'log');
});

test('isVisible：只有区里的 active 才可见', () => {
  let layout = defaultLayout();
  layout = setActive(layout, 'center', 'log');
  assert.equal(isVisible(layout, 'center', 'log'), true);
  assert.equal(isVisible(layout, 'center', 'scene'), false);
});
