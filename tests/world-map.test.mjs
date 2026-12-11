import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { loadWorldMap, renderAscii } from '../codex/world-map.mjs';

const HERE = import.meta.dirname;

async function loadBorderland() {
  const raw = JSON.parse(await readFile(path.join(HERE, '..', 'worlds', 'borderland', 'world.json'), 'utf8'));
  return loadWorldMap(raw);
}

test('世界地图：加载盐与灰（2 国 / 5 区 / 4 群系）', async () => {
  const map = await loadBorderland();

  assert.equal(map.nations.size, 2);
  assert.equal(map.regions.size, 5);
  assert.equal(map.biomes.size, 4);
  assert.equal(map.regions.get('region.ash-pass').nation, 'nation.ash');
});

test('通行：灰隘需要通行文书', async () => {
  const map = await loadBorderland();

  const blocked = map.canTravel('region.ash-pass', { facts: {} });
  assert.equal(blocked.ok, false);
  assert.deepEqual(blocked.missing, ['fact.papers']);

  const open = map.canTravel('region.ash-pass', { facts: { 'fact.papers': true } });
  assert.equal(open.ok, true);
});

test('通行：没有门的区域直接可走', async () => {
  const map = await loadBorderland();
  assert.equal(map.canTravel('region.greenwood', {}).ok, true);
});

test('相邻：绿林连着盐港、盐沼、灰隘', async () => {
  const map = await loadBorderland();
  const ids = map.neighborsOf('region.greenwood').map((region) => region.id).sort();

  assert.deepEqual(ids, ['region.ash-pass', 'region.salt-marsh', 'region.saltport']);
});

test('地图渲染：带门标记的字符网格', async () => {
  const map = await loadBorderland();
  const ascii = renderAscii(map);

  assert.match(ascii, /盐港/);
  assert.match(ascii, /灰隘\*/);
  assert.match(ascii.split('\n')[0], /盐港/);
});

test('校验：未知国家 / 未知群系 / 悬空相邻都会报错', () => {
  const base = {
    id: 'x',
    nations: [{ id: 'nation.a', name: 'A' }],
    biomes: { coast: {} },
    regions: [
      { id: 'r1', nation: 'nation.a', biome: 'coast', grid: [0, 0], adjacent: [] },
    ],
  };

  assert.throws(() => loadWorldMap({ ...base, regions: [{ ...base.regions[0], nation: 'nation.b' }] }), /未知国家/);
  assert.throws(() => loadWorldMap({ ...base, regions: [{ ...base.regions[0], biome: 'void' }] }), /未知群系/);
  assert.throws(() => loadWorldMap({ ...base, regions: [{ ...base.regions[0], adjacent: ['r9'] }] }), /相邻区域不存在/);
});
