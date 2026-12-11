/**
 * 把 world.json 画成一张 SVG 地图（离线工具，不进运行时）。
 *
 *   node tools/render-map.mjs worlds/borderland/world.json out.html
 */
import { readFile, writeFile } from 'node:fs/promises';
import { loadWorldMap } from '../codex/world-map.mjs';

const BIOME_COLORS = {
  coast: '#2f5d7a',
  marsh: '#4a5d3a',
  forest: '#2f4a2f',
  highland: '#5a5147',
};

const NATION_COLORS = ['#3b6ea5', '#8a4b3b', '#6b5a8a', '#4a7a6a'];
const CELL = 150;
const PAD = 60;

const input = process.argv[2] ?? 'worlds/borderland/world.json';
const output = process.argv[3] ?? '.map-preview.html';

const map = loadWorldMap(JSON.parse(await readFile(input, 'utf8')));
const nations = [...map.nations.values()];
const regions = [...map.regions.values()];

const maxX = Math.max(...regions.map((region) => region.grid[0]));
const maxY = Math.max(...regions.map((region) => region.grid[1]));
const width = PAD * 2 + (maxX + 1) * CELL;
const height = PAD * 2 + (maxY + 1) * CELL;

const nationColor = new Map(nations.map((nation, index) => [nation.id, NATION_COLORS[index % NATION_COLORS.length]]));

const byGrid = new Map(regions.map((region) => [`${region.grid[0]},${region.grid[1]}`, region]));

const lines = [];
for (const region of regions) {
  for (const neighborId of region.adjacent ?? []) {
    const neighbor = map.regions.get(neighborId);
    if (!neighbor) continue;
    if (region.id > neighbor.id) continue;
    const x1 = PAD + region.grid[0] * CELL + CELL / 2;
    const y1 = PAD + region.grid[1] * CELL + CELL / 2;
    const x2 = PAD + neighbor.grid[0] * CELL + CELL / 2;
    const y2 = PAD + neighbor.grid[1] * CELL + CELL / 2;
    lines.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(255,255,255,.18)" stroke-dasharray="4 6" />`);
  }
}

const cells = regions.map((region) => {
  const x = PAD + region.grid[0] * CELL;
  const y = PAD + region.grid[1] * CELL;
  const fill = BIOME_COLORS[region.biome] ?? '#333';
  const stroke = nationColor.get(region.nation) ?? '#888';
  const gate = region.gate ? `<text x="${x + 12}" y="${y + 24}" font-size="12" fill="#ffd479">🔒 需通行</text>` : '';

  return `
    <g>
      <rect x="${x + 4}" y="${y + 4}" width="${CELL - 8}" height="${CELL - 8}" fill="${fill}" stroke="${stroke}" stroke-width="3" />
      <text x="${x + 14}" y="${y + 46}" font-size="20" fill="#f2ead8">${region.name}</text>
      <text x="${x + 14}" y="${y + 70}" font-size="11" fill="rgba(255,255,255,.55)">${region.biome}</text>
      ${gate}
    </g>`;
}).join('\n');

const legend = nations.map((nation, index) => `
  <g transform="translate(0, ${index * 22})">
    <rect width="12" height="12" fill="${NATION_COLORS[index % NATION_COLORS.length]}" />
    <text x="20" y="11" font-size="12" fill="#cfc6b8">${nation.name}</text>
  </g>`).join('');

const html = `<!doctype html>
<meta charset="utf-8">
<style>
  body { margin: 0; background: #0b0f14; display: flex; justify-content: center; padding: 24px; font-family: "PingFang SC", "Microsoft YaHei", sans-serif; }
  svg { background: #0f151d; }
</style>
<svg width="${width + 160}" height="${height}" viewBox="0 0 ${width + 160} ${height}">
  <rect width="100%" height="100%" fill="#0f151d" />
  ${lines.join('\n')}
  ${cells}
  <g transform="translate(24, 24)">${legend}</g>
  <text x="24" y="${height - 24}" font-size="12" fill="rgba(255,255,255,.4)">${map.name}</text>
</svg>`;

await writeFile(output, html, 'utf8');
console.log(`rendered ${output} (${regions.length} regions, ${nations.length} nations)`);
