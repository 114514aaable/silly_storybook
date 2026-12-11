import assert from 'node:assert/strict';
import test from 'node:test';

import { bandOf, buildMessages, buildOutcomeMessages, expectedVerdict, validateObserverOutput } from '../runtime/observer.mjs';

test('档位：明显压制与明显不足', () => {
  assert.equal(bandOf(5000), '超出理解');
  assert.equal(bandOf(10), '远大于');
  assert.equal(bandOf(2.5), '大于');
  assert.equal(bandOf(1), '相持');
  assert.equal(bandOf(0.5), '略差');
  assert.equal(bandOf(0.05), '远小于');
});

test('期望裁决：高倍压倒、低倍失败、中间掷骰', () => {
  assert.equal(expectedVerdict(10), 'auto-success');
  assert.equal(expectedVerdict(2.5), 'check');
  assert.equal(expectedVerdict(0.5), 'check');
  assert.equal(expectedVerdict(0.1), 'fail');
});

test('提示词：band 变体给档位，number 变体给数字', () => {
  const bandMessage = buildMessages({
    capability: 100,
    target: 40,
    targetName: '铁门',
    band: '大于',
    variant: 'band',
  });
  assert.match(bandMessage[1].content, /大于/);
  assert.doesNotMatch(bandMessage[1].content, /100/);

  const numberMessage = buildMessages({
    capability: 100,
    target: 40,
    targetName: '铁门',
    band: '大于',
    variant: 'number',
  });
  assert.match(numberMessage[1].content, /100/);
});

test('提示词：band-rule 变体附带判定规则', () => {
  const messages = buildMessages({
    capability: 100,
    target: 40,
    targetName: '铁门',
    band: '大于',
    variant: 'band-rule',
  });
  assert.match(messages[1].content, /×5/);
});

test('结局校验：合法输出通过', () => {
  const checked = validateObserverOutput(
    { outcome: 'miracle', narration: '城门像纸一样塌了。', effects: [{ op: 'entity.set', entity: 'gate', key: 'broken', value: true, note: '碎了' }] },
    { allowed: ['auto-success', 'success', 'miracle'], allowedOps: ['entity.set'] },
  );

  assert.equal(checked.ok, true);
  assert.equal(checked.value.outcome, 'miracle');
});

test('结局校验：集合外 / 非法 op / 缺 note 都拒绝', () => {
  const allowed = ['success', 'failure'];
  const allowedOps = ['fact.set'];

  assert.equal(
    validateObserverOutput({ outcome: 'miracle', narration: 'x' }, { allowed, allowedOps }).ok,
    false,
  );
  assert.equal(
    validateObserverOutput({ outcome: 'success', narration: 'x', effects: [{ op: 'nuke', note: 'x' }] }, { allowed, allowedOps }).ok,
    false,
  );
  assert.equal(
    validateObserverOutput({ outcome: 'success', narration: 'x', effects: [{ op: 'fact.set' }] }, { allowed, allowedOps }).ok,
    false,
  );
  assert.equal(
    validateObserverOutput({ outcome: 'success', narration: '   ' }, { allowed, allowedOps }).ok,
    false,
  );
});

test('结局提示词：带上允许集合与效果白名单', () => {
  const messages = buildOutcomeMessages({
    targetName: '城门',
    band: '超出理解',
    allowed: ['auto-success', 'miracle'],
    allowedOps: ['entity.set'],
    intent: '一拳打碎城门',
  });

  assert.match(messages[1].content, /超出理解/);
  assert.match(messages[1].content, /miracle/);
  assert.match(messages[1].content, /entity\.set/);
});
