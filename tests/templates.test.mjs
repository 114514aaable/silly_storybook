import assert from 'node:assert/strict';
import test from 'node:test';

import { createTemplateBook, pickTemplate, renderTemplate } from '../narrate/templates.mjs';

test('模板：槽位替换', () => {
  assert.equal(
    renderTemplate('{{actor}}把{{item}}放在{{place}}上。', { actor: '你', item: '铜钥匙', place: '吧台' }),
    '你把铜钥匙放在吧台上。',
  );
});

test('模板：缺槽位报错（不静默留空）', () => {
  assert.throws(
    () => renderTemplate('{{actor}}走了。', {}),
    (error) => error.code === 'template.missing_slot',
  );
});

test('模板：同一 seed 选同一条', () => {
  const variants = ['甲', '乙', '丙'];
  assert.equal(pickTemplate(variants, 3), pickTemplate(variants, 3));
  assert.equal(pickTemplate(variants, 0), '甲');
  assert.equal(pickTemplate(variants, 99), '甲');
});

test('模板本：按 key 渲染，缺失返回 fallback', () => {
  const book = createTemplateBook({
    'narration.take': ['{{actor}}接过{{item}}。', '{{item}}到了{{actor}}手里。'],
  });

  assert.equal(book.has('narration.take'), true);
  assert.equal(
    book.render('narration.take', { slots: { actor: '你', item: '钥匙' }, seed: 1 }),
    '钥匙到了你手里。',
  );
  assert.equal(book.render('narration.none', { fallback: '（无）' }), '（无）');
});
