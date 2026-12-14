import assert from 'node:assert/strict';
import test from 'node:test';

import {
  clampWindows,
  findSlot,
  layoutSlots,
  placeWindow,
  defaultWindows,
  moveWindow,
  normalizeWindows,
  raiseWindow,
  toggleMin,
  toggleVis,
} from '../hosts/web/public/windows-core.mjs';

const SIZE = { w: 1200, h: 760 };

test('默认窗口：场景铺底，其他窗口在屏幕内', () => {
  const state = defaultWindows(SIZE);
  assert.equal(state.windows.scene.w, 1198);
  assert.equal(state.windows.scene.z, 1);
  assert.ok(state.windows.status.x >= 0);
  assert.ok(state.windows.log.x + state.windows.log.w <= SIZE.w);
});

test('normalize：删掉未知窗口、夹住过小尺寸', () => {
  const state = normalizeWindows({
    version: 1,
    z: 20,
    windows: {
      status: { x: -999, y: 20, w: 10, h: 10, min: true, vis: false },
      ghost: { x: 0, y: 0, w: 100, h: 100 },
    },
  }, SIZE);

  assert.equal(state.windows.ghost, undefined);
  assert.equal(state.windows.status.w, 120);
  assert.equal(state.windows.status.min, true);
  assert.equal(state.windows.status.vis, false);
  assert.equal(state.z, 20);
});

test('raise：激活窗口 z 变大', () => {
  let state = defaultWindows(SIZE);
  state = raiseWindow(state, 'status');
  const z = state.windows.status.z;
  assert.ok(z > state.windows.choices.z);
});

test('move：移动后可夹回屏幕内', () => {
  let state = defaultWindows(SIZE);
  state = moveWindow(state, 'status', -500, -500);
  state = clampWindows(state, SIZE);
  assert.ok(state.windows.status.x >= -state.windows.status.w + 80);
  assert.ok(state.windows.status.y >= 0);
});

test('toggle：最小化与显示可来回切换', () => {
  let state = defaultWindows(SIZE);
  state = toggleMin(state, 'log');
  assert.equal(state.windows.log.min, true);
  state = toggleMin(state, 'log');
  assert.equal(state.windows.log.min, false);

  state = toggleVis(state, 'bag');
  assert.equal(state.windows.bag.vis, false);
  state = toggleVis(state, 'bag');
  assert.equal(state.windows.bag.vis, true);
});

test('normalize：版本不匹配时丢弃旧坐标', () => {
  const state = normalizeWindows({ version: 0, windows: { status: { x: 1, y: 2, w: 300, h: 300 } } }, SIZE);
  assert.equal(state.windows.status.x, 10);
  assert.equal(state.windows.status.y, 10);
});

test('槽位：默认摆位可吸附，重叠够大才命中', () => {
  const slots = layoutSlots(SIZE);
  assert.ok(slots.length >= 10);

  const status = slots.find((slot) => slot.id === 'left');
  const hit = findSlot(slots, { x: status.rect.x + 5, y: status.rect.y + 5, w: status.rect.w, h: status.rect.h });
  assert.equal(hit.id, 'left');

  const miss = findSlot(slots, { x: 600, y: 100, w: 40, h: 40 });
  assert.equal(miss, null);
});

test('placeWindow：吸附后坐标等于槽位', () => {
  let state = defaultWindows(SIZE);
  const slots = layoutSlots(SIZE);
  const bag = slots.find((slot) => slot.id === 'bottom-bar');
  state = placeWindow(state, 'log', bag.rect);
  assert.equal(state.windows.log.x, bag.rect.x);
  assert.equal(state.windows.log.w, bag.rect.w);
});
