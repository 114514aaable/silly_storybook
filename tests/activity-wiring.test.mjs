import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { createStoryRuntime } from '../runtime/bootstrap.mjs';
import { applyNarrativeEffects } from '../runtime/effects.mjs';
import { createNarrativeState } from '../contracts/state.mjs';
import { WIRED } from './helpers.mjs';

const HERE = import.meta.dirname;

async function lockpickPack() {
  const raw = await readFile(path.join(HERE, '..', 'activities', 'lockpick', 'activity.json'), 'utf8');
  return JSON.parse(raw);
}

function runtimeWith(pack) {
  const runtime = createStoryRuntime({ ...WIRED, seed: 7, activityPacks: [pack] });
  runtime.open();
  return runtime;
}

test('启动活动：进入后叙事命令被拒，只能走 activity.*', async () => {
  const pack = await lockpickPack();
  const runtime = runtimeWith(pack);

  const started = runtime.startActivity('activity.lockpick', { dc: 3 });
  assert.equal(started.outcome.accepted, true);
  assert.equal(runtime.activities.active, true);
  assert.ok(started.activity.slots.length > 0);

  const blocked = runtime.execute({ kind: 'choose', choiceId: 'arrival.enter' });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error.code, 'command.unavailable');
});

test('活动结算：成功时 effects 写进叙事状态，活动自动退出', async () => {
  const pack = await lockpickPack();
  // 去掉"掷 1 断卡"的分支，让这次结算确定成功
  pack.rules[0].steps = pack.rules[0].steps.filter((step) => !step.when || step.when.eq === undefined);
  pack.state.dc.init = 1;

  const runtime = runtimeWith(pack);
  runtime.startActivity('activity.lockpick', { dc: 1 });

  const outcome = runtime.execute({ kind: 'activity.step', actionId: 'pick' });
  assert.equal(outcome.ok, true);
  assert.equal(runtime.activities.active, false, '活动结束后清空');
  assert.equal(runtime.state.facts['fact.cellar_open'], true);
  assert.ok(outcome.feedback.deltas.length > 0 || outcome.feedback.observations.length > 0);
});

test('中途退出：活动清空，叙事命令恢复', async () => {
  const pack = await lockpickPack();
  const runtime = runtimeWith(pack);
  runtime.startActivity('activity.lockpick', {});

  const exited = runtime.execute({ kind: 'activity.exit' });
  assert.equal(exited.ok, true);
  assert.equal(runtime.activities.active, false);

  const after = runtime.execute({ kind: 'wait' });
  assert.equal(after.ok, true);
});

test('没有活动时退出 → 明确错误，不静默', async () => {
  const pack = await lockpickPack();
  const runtime = runtimeWith(pack);
  const outcome = runtime.execute({ kind: 'activity.exit' });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.error.code, 'command.unavailable');
});

test('物品效果：item.add / item.consume 写 inventory', () => {
  const state = createNarrativeState({ seed: 1 });
  const applied = applyNarrativeEffects(state, [
    { op: 'item.add', id: 'item.salt', count: 2, note: '拿到两撮盐。' },
    { op: 'item.consume', id: 'item.salt', note: '用掉一撮。' },
  ]);

  assert.equal(state.inventory['item.salt'], 1);
  assert.equal(applied.deltas.length, 2);
});

test('命令契约：activity.step 能通过 parseCommand', async () => {
  const pack = await lockpickPack();
  const runtime = runtimeWith(pack);
  runtime.startActivity('activity.lockpick', {});

  const outcome = runtime.execute({ kind: 'activity.step', actionId: 'pick', params: {} });
  assert.equal(typeof outcome.ok, 'boolean');
});

test('内容触发：酒馆的「撬锁」行动会进入活动', async () => {
  const pack = await lockpickPack();
  const runtime = runtimeWith(pack);

  runtime.execute({ kind: 'choose', choiceId: 'arrival.enter' });
  const started = runtime.execute({ kind: 'choose', choiceId: 'rumor.cellar_lock' });

  assert.equal(started.accepted, true);
  assert.equal(runtime.activities.active, true);
  assert.match(started.narration, /地窖|发卡/);
});
