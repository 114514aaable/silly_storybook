import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { createActivity, validateActivity } from '../runtime/activity.mjs';

const HERE = import.meta.dirname;

async function loadPack(name) {
  const raw = await readFile(path.join(HERE, '..', 'activities', name, 'activity.json'), 'utf8');
  return JSON.parse(raw);
}

const OPS = ['item.consume', 'fact.set', 'item.add', 'clock.advance', 'entity.set'];

function rolls(...values) {
  let index = 0;
  return () => values[Math.min(index++, values.length - 1)];
}

test('撬锁：拨到 DC 就成功，并吐出 fact.set', async () => {
  const pack = await loadPack('lockpick');
  const activity = createActivity(pack, { roll: rolls(5), allowedOps: OPS });

  assert.equal(activity.actions().find((action) => action.id === 'pick').enabled, true);

  const result = activity.step('pick');
  assert.equal(result.done, true);
  assert.equal(result.result.success, true);
  assert.deepEqual(result.effects.map((effect) => effect.op), ['fact.set', 'entity.set']);
  assert.equal(result.effects[0].key, 'fact.cellar_open');
  assert.ok(result.observations.length === 0, '成功不产生失败观测');
});

test('撬锁：掷出 1 就断，发卡被消耗', async () => {
  const pack = await loadPack('lockpick');
  const activity = createActivity(pack, { roll: rolls(1), allowedOps: OPS });

  const result = activity.step('pick');
  assert.equal(result.done, true);
  assert.equal(result.result.success, false);
  assert.deepEqual(result.effects.map((effect) => effect.op), ['item.consume']);
  assert.match(result.observations[0], /发卡断了/);
});

test('撬锁：次数用尽就失败，动作随之不可用', async () => {
  const pack = await loadPack('lockpick');
  const activity = createActivity(pack, { roll: rolls(2), allowedOps: OPS });

  assert.equal(activity.step('pick').done, false);
  assert.equal(activity.step('pick').done, false);
  const last = activity.step('pick');
  assert.equal(last.done, true);
  assert.equal(last.result.success, false);
  assert.match(last.result.message, /卡死/);

  assert.equal(activity.actions().find((action) => action.id === 'pick').enabled, false);
});

test('撬锁：UI 按像素定位，槽位只投影内容', async () => {
  const pack = await loadPack('lockpick');
  const activity = createActivity(pack, { roll: rolls(5), allowedOps: OPS });
  const view = activity.view();

  assert.deepEqual(view.size, { width: 480, height: 320 });
  assert.deepEqual(view.slots[0].rect, [40, 40, 56, 56]);
  assert.equal(view.slots[0].itemId, 'item.hairpin');
  assert.equal(view.slots[0].count, 1);
  assert.equal(view.buttons[0].enabled, true);
  assert.deepEqual(view.images[0].state, { open: false, broken: false });
});

test('做饭：槽位显示食材，凑够两样开火成功', async () => {
  const pack = await loadPack('cook');
  const activity = createActivity(pack, { roll: rolls(5), allowedOps: OPS });

  assert.equal(activity.step('add', { item: 'item.salt' }).done, false);
  assert.equal(activity.step('add', { item: 'item.herb' }).done, false);

  const view = activity.view();
  assert.equal(view.slots[0].itemId, 'item.salt');
  assert.equal(view.slots[1].itemId, 'item.herb');

  const result = activity.step('fire');
  assert.equal(result.done, true);
  assert.equal(result.result.success, true);
  assert.deepEqual(result.effects.map((effect) => effect.op), ['item.add']);
  assert.equal(view.buttons[0].label, '开火');
});

test('做饭：只放一样就开火会烧糊', async () => {
  const pack = await loadPack('cook');
  const activity = createActivity(pack, { roll: rolls(5), allowedOps: OPS });

  activity.step('add', { item: 'item.salt' });
  const result = activity.step('fire');

  assert.equal(result.result.success, false);
  assert.match(result.result.message, /烧糊/);
  assert.deepEqual(result.effects.map((effect) => effect.op), ['clock.advance']);
});

test('装载期：未声明的槽直接报错', async () => {
  const pack = await loadPack('lockpick');
  const broken = structuredClone(pack);
  broken.rules[0].steps[1].when = { gte: [{ var: 'nope' }, 3] };
  assert.throws(() => validateActivity(broken, { allowedOps: OPS }), (error) => error.code === 'activity.bad_var');
});

test('装载期：产出没有模块提供的 op 会拒绝', async () => {
  const pack = await loadPack('lockpick');
  const broken = structuredClone(pack);
  broken.rules[0].steps[1].then.push({ effect: { op: 'magic.spell', note: 'x' } });
  assert.throws(() => validateActivity(broken, { allowedOps: OPS }), (error) => error.code === 'activity.bad_op');
});

test('装载期：UI 指向不存在的动作会拒绝', async () => {
  const pack = await loadPack('lockpick');
  const broken = structuredClone(pack);
  broken.ui.buttons[0].action = 'nope';
  assert.throws(() => validateActivity(broken, { allowedOps: OPS }), (error) => error.code === 'activity.bad_ui');
});
