import assert from 'node:assert/strict';
import test from 'node:test';

import { createTimekeeper, normalizeTimeConfig, TIME_MODES } from '../runtime/timekeeper.mjs';

test('时间配置：默认 action；非法值回落', () => {
  assert.deepEqual(normalizeTimeConfig(), {
    mode: 'action',
    tickMs: 60000,
    ticksPerAction: 1,
    activityTicks: 1,
    autoPauseInActivity: true,
  });
  assert.equal(normalizeTimeConfig({ mode: 'weird' }).mode, 'action');
  assert.equal(normalizeTimeConfig({ mode: 'auto', tickMs: 10 }).tickMs, 500);
  assert.deepEqual(TIME_MODES, ['action', 'auto', 'both']);
});

test('action 模式：只有行动推进，现实时间不动世界', () => {
  const clock = createTimekeeper({ mode: 'action' });
  assert.equal(clock.onAction(), 1);
  assert.equal(clock.onElapsed(10 * 60 * 1000), 0);
});

test('auto 模式：现实时间累积成拍；玩家暂停时不推进', () => {
  const clock = createTimekeeper({ mode: 'auto', tickMs: 1000 });
  assert.equal(clock.onAction(), 0);
  assert.equal(clock.onElapsed(2500), 2);
  assert.equal(clock.pendingMs(), 500);

  clock.pause('user');
  assert.equal(clock.onElapsed(5000), 0);
  assert.equal(clock.pendingMs(), 500);

  clock.resume('user');
  assert.equal(clock.onElapsed(500), 1);
});

test('auto 模式：活动期间暂停，结束时按压缩拍数结算', () => {
  const clock = createTimekeeper({ mode: 'auto', tickMs: 1000, activityTicks: 2 });
  assert.equal(clock.beginActivity(), true);
  assert.equal(clock.onElapsed(30000), 0);
  assert.deepEqual(clock.pauseReasons(), ['activity']);
  assert.equal(clock.finishActivity(), 2);
  assert.equal(clock.paused, false);
});

test('both 模式：行动和现实时间都推进', () => {
  const clock = createTimekeeper({ mode: 'both', tickMs: 1000, ticksPerAction: 2 });
  assert.equal(clock.onAction(), 2);
  assert.equal(clock.onElapsed(3000), 3);
});
