import assert from 'node:assert/strict';
import test from 'node:test';

import { parseInput } from '../runtime/input-grammar.mjs';

test('命令：.go / .use / .talk 直接映射为 StoryCommand', () => {
  assert.deepEqual(parseInput('.go region.saltport').command, { kind: 'move', to: 'region.saltport' });
  assert.deepEqual(parseInput('.use item.bronze_key on place.bar').command, { kind: 'use', targetId: 'item.bronze_key' });
  assert.deepEqual(parseInput('.talk npc.innkeeper 今晚不太平？').command, { kind: 'talk', npcId: 'npc.innkeeper' });
  assert.equal(parseInput('.talk npc.innkeeper 今晚不太平？').text, '今晚不太平？');
});

test('自由输入：.do / .say 带 mode，普通文本是 auto', () => {
  assert.deepEqual(parseInput('.do 我推门进去。'), { kind: 'free', mode: 'action', text: '我推门进去。' });
  assert.deepEqual(parseInput('.say 今晚不太平？'), { kind: 'free', mode: 'speech', text: '今晚不太平？' });
  assert.deepEqual(parseInput('我推门进去。'), { kind: 'free', mode: 'auto', text: '我推门进去。' });
});

test('错误：缺参数给出可读提示', () => {
  assert.match(parseInput('.go').message, /地点 id/);
  assert.match(parseInput('.use').message, /物品 id/);
  assert.match(parseInput('.talk').message, /NPC id/);
});

test('空输入', () => {
  assert.deepEqual(parseInput('   '), { kind: 'empty' });
});
