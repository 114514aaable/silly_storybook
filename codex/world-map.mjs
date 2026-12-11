/**
 * 世界地图：国家 / 区域 / 生物群系 / 国境门。
 *
 * 只做数据和校验；通行判定读 facts（文书等），不在这里加玩法。
 */

export function loadWorldMap(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('world.json: 必须是对象');
  if (typeof raw.id !== 'string' || raw.id === '') throw new Error('world.json: 缺少 id');

  const nations = new Map();
  for (const nation of raw.nations ?? []) {
    if (!nation.id) throw new Error('nation: 缺少 id');
    if (nations.has(nation.id)) throw new Error(`nation 重复：${nation.id}`);
    if (!nation.name) throw new Error(`nation ${nation.id}: 缺少 name`);
    nations.set(nation.id, nation);
  }

  const biomes = new Map(Object.entries(raw.biomes ?? {}));

  const regions = new Map();
  for (const region of raw.regions ?? []) {
    if (!region.id) throw new Error('region: 缺少 id');
    if (regions.has(region.id)) throw new Error(`region 重复：${region.id}`);
    if (!nations.has(region.nation)) throw new Error(`region ${region.id}: 未知国家 ${region.nation}`);
    if (!biomes.has(region.biome)) throw new Error(`region ${region.id}: 未知群系 ${region.biome}`);
    if (!Array.isArray(region.grid) || region.grid.length !== 2) {
      throw new Error(`region ${region.id}: grid 必须是 [x, y]`);
    }
    regions.set(region.id, region);
  }

  for (const region of regions.values()) {
    for (const neighbor of region.adjacent ?? []) {
      if (!regions.has(neighbor)) throw new Error(`region ${region.id}: 相邻区域不存在 ${neighbor}`);
    }
  }

  function canTravel(regionId, { facts = {} } = {}) {
    const region = regions.get(regionId);
    if (!region) throw new Error(`未知区域：${regionId}`);
    const requires = region.gate?.requires ?? [];
    const missing = requires.filter((fact) => facts[fact] !== true);
    return { ok: missing.length === 0, missing, reason: region.gate?.reason ?? '' };
  }

  function neighborsOf(regionId) {
    return (regions.get(regionId)?.adjacent ?? []).map((id) => regions.get(id));
  }

  return { id: raw.id, name: raw.name ?? raw.id, nations, biomes, regions, canTravel, neighborsOf };
}

/** 把地图画成字符网格，方便在终端里看。 */
export function renderAscii(map) {
  const cells = [...map.regions.values()];
  const maxX = Math.max(...cells.map((region) => region.grid[0]));
  const maxY = Math.max(...cells.map((region) => region.grid[1]));

  const rows = [];
  for (let y = 0; y <= maxY; y += 1) {
    const row = [];
    for (let x = 0; x <= maxX; x += 1) {
      const region = cells.find((item) => item.grid[0] === x && item.grid[1] === y);
      row.push(region ? pad(region.name + (region.gate ? '*' : '')) : pad('·'));
    }
    rows.push(row.join(' '));
  }
  return rows.join('\n');
}

function pad(text) {
  // 中文按两个字符宽计算，够用的近似
  const width = [...text].reduce((sum, char) => sum + (char.codePointAt(0) > 255 ? 2 : 1), 0);
  return text + ' '.repeat(Math.max(0, 8 - width));
}
