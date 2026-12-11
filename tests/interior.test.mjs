import assert from 'node:assert/strict';
import test from 'node:test';

import { loadInterior, moveOnGrid, pathOnGrid } from '../codex/interior.mjs';

const TAVERN = {
  id: 'interior.tavern',
  tiles: [
    '#######',
    '#.....#',
    '#..#..#',
    '#....E#',
    '#######',
  ],
  spawn: { x: 1, y: 1 },
  exits: { '5,3': 'region.saltport' },
};

test('内景：加载与字符校验', () => {
  const interior = loadInterior(TAVERN);
  assert.equal(interior.width, 7);
  assert.equal(interior.exits[0].to, 'region.saltport');
  assert.throws(() => loadInterior({ tiles: ['###', '#x#'] }), /未知字符/);
});

test('内景：墙挡住，地板可走', () => {
  const interior = loadInterior(TAVERN);

  assert.equal(moveOnGrid(interior, { x: 1, y: 1 }, -1, 0).moved, false);
  assert.deepEqual(moveOnGrid(interior, { x: 1, y: 1 }, 1, 0).position, { x: 2, y: 1 });
});

test('内景：BFS 绕开中间的柱子', () => {
  const interior = loadInterior(TAVERN);
  const path = pathOnGrid(interior, { x: 1, y: 1 }, { x: 4, y: 2 });

  assert.ok(path);
  assert.equal(interior.at(3, 2), '#');
  assert.ok(path.length >= 4);
});

test('内景：目标不可走返回 null', () => {
  const interior = loadInterior(TAVERN);
  assert.equal(pathOnGrid(interior, { x: 1, y: 1 }, { x: 0, y: 0 }), null);
});

test('内景：出口坐标可跳回世界图节点', () => {
  const interior = loadInterior(TAVERN);
  const exit = interior.exits[0];
  assert.equal(interior.at(exit.x, exit.y), 'E');
  assert.equal(exit.to, 'region.saltport');
});
