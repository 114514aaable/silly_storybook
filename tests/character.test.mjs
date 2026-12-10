import assert from 'node:assert/strict';
import test from 'node:test';

import { loadCharacterCard, parseSillyTavernCard, readCardJsonFromPng } from '../interop/sillytavern.mjs';

const V2 = {
  spec: 'chara_card_v2',
  spec_version: '2.0',
  data: {
    name: '灰袍客人',
    description: '靠窗那张桌子坐着的客人。',
    personality: '谨慎、耐心。',
    first_mes: '他没有抬头。',
    mes_example: '{{user}}: 你在等人？',
    system_prompt: '你知道盐路的事。',
    post_history_instructions: '不主动解释来历。',
    tags: ['酒馆', '神秘'],
    creator: 'storybook',
    character_version: '0.1.0',
  },
};

function pngWithText(key, value) {
  const payload = Buffer.from(`${key}\0${value}`, 'latin1');
  const chunk = Buffer.alloc(12 + payload.length);
  chunk.writeUInt32BE(payload.length, 0);
  chunk.write('tEXt', 4, 'ascii');
  payload.copy(chunk, 8);

  const end = Buffer.alloc(12);
  end.writeUInt32BE(0, 0);
  end.write('IEND', 4, 'ascii');

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk,
    end,
  ]);
}

test('V2 卡：字段映射到我们的角色卡', () => {
  const card = parseSillyTavernCard(V2);

  assert.equal(card.name, '灰袍客人');
  assert.equal(card.role, 'npc');
  assert.equal(card.description, '靠窗那张桌子坐着的客人。');
  assert.equal(card.personality, '谨慎、耐心。');
  assert.equal(card.greeting, '他没有抬头。');
  assert.equal(card.exampleDialogue, '{{user}}: 你在等人？');
  assert.equal(card.systemPrompt, '你知道盐路的事。');
  assert.equal(card.postHistory, '不主动解释来历。');
  assert.deepEqual(card.tags, ['酒馆', '神秘']);
  assert.equal(card.source, 'sillytavern');
  assert.match(card.id, /^card-[0-9a-f]+$/, '中文名给稳定哈希 id，不撞成 card-1');
});

test('V1 扁平卡也能吃', () => {
  const card = parseSillyTavernCard({ name: 'Innkeeper', description: '擦杯子的人', first_mes: '喝点什么？' });
  assert.equal(card.name, 'Innkeeper');
  assert.equal(card.id, 'innkeeper');
  assert.equal(card.greeting, '喝点什么？');
});

test('同一张卡解析两次 id 稳定', () => {
  assert.equal(parseSillyTavernCard(V2).id, parseSillyTavernCard(V2).id);
});

test('PNG 卡：从 tEXt 的 chara 块里读 JSON', () => {
  const json = JSON.stringify(V2);
  const base64 = Buffer.from(json, 'utf8').toString('base64');
  const png = pngWithText('chara', base64);

  const card = loadCharacterCard(png);
  assert.equal(card.name, '灰袍客人');
});

test('PNG 里没有 chara 块 → 明确报错', () => {
  const png = pngWithText('other', 'x');
  assert.throws(() => readCardJsonFromPng(png), (error) => error.code === 'card.no_payload');
});

test('非 PNG 字节 → 明确报错', () => {
  assert.throws(() => readCardJsonFromPng(Buffer.from('not a png')), (error) => error.code === 'card.bad_png');
});

test('缺 name → card.no_name', () => {
  assert.throws(() => parseSillyTavernCard({ data: { description: 'x' } }), (error) => error.code === 'card.no_name');
});

test('role 非法 → card.bad_role', () => {
  assert.throws(
    () => parseSillyTavernCard(V2, { role: 'boss' }),
    (error) => error.code === 'card.bad_role',
  );
});

test('显式 id 优先', () => {
  assert.equal(parseSillyTavernCard(V2, { id: 'npc.grey-cloak' }).id, 'npc.grey-cloak');
});
