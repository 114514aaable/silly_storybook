import assert from 'node:assert/strict';
import test from 'node:test';

import { bandOf, buildMessages, expectedVerdict } from '../runtime/observer.mjs';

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
