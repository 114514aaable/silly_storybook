import assert from 'node:assert/strict';
import test from 'node:test';

import { buildModuleRegistry, defineModule } from '../runtime/modules.mjs';
import { createResolution } from '../runtime/resolution.mjs';

test('模块注册：同一 capability 只能有一个提供者', () => {
  const a = defineModule({ id: 'a', provides: ['x'], create: () => ({}) });
  const b = defineModule({ id: 'b', provides: ['x'], create: () => ({}) });

  assert.throws(() => buildModuleRegistry([a, b]), /两个提供者/);
});

test('模块注册：缺依赖直接报错', () => {
  const mod = defineModule({ id: 'a', provides: ['x'], requires: ['y'], create: () => ({}) });
  assert.throws(() => buildModuleRegistry([mod]), /缺少依赖/);
});

test('模块注册：正常组装后按 capability 取到模块', () => {
  const mod = defineModule({ id: 'a', provides: ['x'], create: () => ({ value: 1 }) });
  const registry = buildModuleRegistry([mod]);

  assert.equal(registry.has('x'), true);
  assert.equal(registry.get('x').create().value, 1);
});

test('判定器 ratio：力量 10 对木板 10 能过，对钻石 100 过不了', () => {
  const resolution = createResolution({
    resolution: { roll: { dice: 'd10', luck: [0.2, 1.8] }, modes: { ratio: { autoAt: 10, checkAt: 0.5 } } },
  });

  const wood = resolution.evaluate({ capability: 10, target: 10, rollValue: 6 });
  assert.equal(wood.success, true);

  const diamond = resolution.evaluate({ capability: 10, target: 100, rollValue: 10 });
  assert.equal(diamond.success, false);
  assert.equal(diamond.hopeless, true);
});

test('判定器 ratio：压倒性能力直接自动成功', () => {
  const resolution = createResolution({ resolution: { modes: { ratio: { autoAt: 10, checkAt: 0.5 } } } });
  const gate = resolution.evaluate({ capability: 1000000, target: 200, rollValue: 1 });

  assert.equal(gate.success, true);
  assert.equal(gate.auto, true);
  assert.ok(gate.ratio >= 10);
});

test('判定器 ratio：差太远标记 hopeless', () => {
  const resolution = createResolution({ resolution: { modes: { ratio: { autoAt: 10, checkAt: 0.5 } } } });
  const gate = resolution.evaluate({ capability: 1, target: 200, rollValue: 10 });

  assert.equal(gate.success, false);
  assert.equal(gate.hopeless, true);
});

test('判定器 tier：跨档碾压，同档看运气', () => {
  const resolution = createResolution({});
  const order = ['练气', '筑基', '金丹'];

  assert.equal(resolution.evaluate({ mode: 'tier', capability: '金丹', target: '练气', order }).success, true);
  assert.equal(resolution.evaluate({ mode: 'tier', capability: '练气', target: '金丹', order }).success, false);

  const same = resolution.evaluate({ mode: 'tier', capability: '金丹', target: '金丹', order });
  assert.equal(same.auto, false);
});

test('判定器 difference：差值比较', () => {
  const resolution = createResolution({});
  assert.equal(resolution.evaluate({ mode: 'difference', capability: 60, target: 50, rollValue: 5 }).success, true);
  assert.equal(resolution.evaluate({ mode: 'difference', capability: 40, target: 50, rollValue: 5 }).success, false);
});

test('修正：加值与倍率进入有效值', () => {
  const resolution = createResolution({});
  const result = resolution.evaluate({
    capability: 10,
    target: 30,
    rollValue: 1,
    modifiers: [
      { source: 'item.axe', kind: 'add', value: 5 },
      { source: 'buff.fury', kind: 'multiply', value: 2 },
    ],
  });

  assert.equal(result.applied.adds, 5);
  assert.equal(result.applied.multiply, 2);
  assert.equal(result.applied.value, 30);
  assert.equal(Math.round(result.effective), 6);
});

test('修正：优势取两次掷骰的高值', () => {
  const resolution = createResolution({});
  const normal = resolution.evaluate({ capability: 10, target: 10, rollValues: [2, 9] });
  const advantage = resolution.evaluate({
    capability: 10,
    target: 10,
    rollValues: [2, 9],
    modifiers: [{ source: 'buff.lucky', kind: 'advantage' }],
  });

  assert.ok(advantage.rollValue > normal.rollValue);
  assert.equal(advantage.rollValue, 9);
});

test('修正：未知类型直接报错', () => {
  const resolution = createResolution({});
  assert.throws(
    () => resolution.evaluate({ capability: 10, target: 10, modifiers: [{ kind: 'magic', value: 1 }] }),
    /未知修正类型/,
  );
});
