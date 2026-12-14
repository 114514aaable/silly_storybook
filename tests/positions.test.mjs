import assert from 'node:assert/strict';
import test from 'node:test';

import { describePositions, renderPosition, POSITION_RULE, POSITION_TEMPLATES } from '../runtime/positions.mjs';

test('位置模板：替换 anchor / where', () => {
  assert.equal(renderPosition('{anchor}{where}', { anchor: '吧台', where: '边上' }), '吧台边上');
  assert.equal(renderPosition('{anchor}附近', { anchor: '门口' }), '门口附近');
  assert.ok(POSITION_TEMPLATES.length >= 3);
});

test('位置短语：物品；位置，缺失位置时只有名字', () => {
  const text = describePositions([
    { name: '吧台', at: '屋子中央' },
    { name: '吊灯', at: '头顶' },
    { name: '杯子' },
  ]);
  assert.equal(text, '吧台；屋子中央、吊灯；头顶、杯子');
});

test('给 LLM 的规则说明存在', () => {
  assert.match(POSITION_RULE, /名称；位置/);
});
