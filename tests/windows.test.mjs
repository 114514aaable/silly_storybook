import assert from 'node:assert/strict';
import test from 'node:test';

import {
  WORLD,
  clampCamera,
  clampWindows,
  defaultWindows,
  moveWindow,
  normalizeWindows,
  raiseWindow,
  resizeWindow,
  toggleMin,
  toggleVis,
  zoomAt,
} from '../hosts/web/public/windows-core.mjs';

const SIZE = { w: 1440, h: 900 };

test('默认窗口：铺在世界里，场景最大', () => {
  const state = defaultWindows(WORLD);
  assert.equal(state.version, 4);
  assert.ok(state.windows.scene.w > 500);
  assert.equal(state.windows.status.x, 24);
  assert.ok(state.windows.log.x + state.windows.log.w <= WORLD.w);
});

test('normalize：版本不匹配丢弃旧坐标；未知 id 忽略', () => {
  const stale = normalizeWindows({ version: 0, windows: { status: { x: 1, y: 2, w: 300, h: 300 } } }, SIZE);
  assert.equal(stale.windows.status.x, 24);

  const fresh = normalizeWindows({
    version: 4,
    camera: { x: -100, y: -80, zoom: 1.25 },
    windows: { status: { x: 40, y: 50, w: 300, h: 300, min: true, vis: false }, ghost: { x: 0, y: 0, w: 10, h: 10 } },
  }, SIZE);

  assert.equal(fresh.windows.ghost, undefined);
  assert.equal(fresh.windows.status.x, 40);
  assert.equal(fresh.windows.status.min, true);
  assert.equal(fresh.windows.status.vis, false);
  assert.deepEqual(fresh.camera, { x: -100, y: -80, zoom: 1.25 });
});

test('raise：激活窗口 z 最大', () => {
  const state = raiseWindow(defaultWindows(WORLD), 'status');
  const maxZ = Math.max(...Object.values(state.windows).map((win) => win.z));
  assert.equal(state.windows.status.z, maxZ);
});

test('move / resize / clamp：限制在世界内', () => {
  let state = defaultWindows(WORLD);
  state = moveWindow(state, 'status', -500, -500);
  state = resizeWindow(state, 'status', 10, 10);
  state = clampWindows(state);

  // 位置不再限制（世界无限），只保证尺寸有效
  assert.equal(state.windows.status.x, -500);
  assert.equal(state.windows.status.y, -500);
  assert.equal(state.windows.status.w, 160);
  assert.equal(state.windows.status.h, 60);
});

test('toggle：最小化与显隐', () => {
  let state = defaultWindows(WORLD);
  state = toggleMin(state, 'log');
  assert.equal(state.windows.log.min, true);
  state = toggleVis(state, 'bag');
  assert.equal(state.windows.bag.vis, false);
  state = toggleVis(state, 'bag');
  assert.equal(state.windows.bag.vis, true);
});

test('相机：无边界，只限制缩放；滚轮以鼠标为中心', () => {
  const view = { w: 1440, h: 900 };

  const clamped = clampCamera({ x: -999999, y: 999999, zoom: 5 });
  assert.equal(clamped.zoom, 2);
  assert.equal(clamped.x, -999999);
  assert.equal(clamped.y, 999999);

  const zoomed = zoomAt({ x: -100, y: -50, zoom: 1 }, view, 700, 400, 1.2);
  assert.ok(zoomed.zoom > 1);
  // 鼠标下的世界点保持不动
  const worldX = (700 - -100) / 1;
  const afterX = (700 - zoomed.x) / zoomed.zoom;
  assert.ok(Math.abs(worldX - afterX) < 1);
});
