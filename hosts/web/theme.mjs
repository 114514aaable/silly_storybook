/**
 * 界面的"长相"数据：地点色调、NPC 颜色、图标字形。
 *
 * 属于宿主层（表现），不进 canon / contracts：
 * canon 只说"有什么"，这里决定"长什么样"。
 * 以后真美术进来，替换的是这里的色值 + assets 目录，不是内核。
 */

const LOCATION_THEMES = {
  'tavern.door': { from: '#16202b', to: '#2b3f52', accent: '#7fb3d5' },
  'tavern.bar': { from: '#241812', to: '#4a2c1a', accent: '#e0a458' },
  'tavern.corner': { from: '#161022', to: '#2d2340', accent: '#b39ddb' },
};

const NPC_COLORS = {
  'npc.innkeeper': '#d4a373',
  'npc.salt_merchant': '#9fb1c2',
};

const CLOCK_COLORS = {
  'clock.rumor': '#7fb3d5',
  'clock.guard': '#e07a5f',
};

const CLUE_COLORS = {
  'clue.salt': '#cfe3e9',
  'clue.letter': '#e8d5b7',
  'clue.key': '#d9b26a',
};

export const ACTION_GLYPHS = {
  move: '走',
  talk: '说',
  search: '搜',
  use: '用',
  wait: '等',
  custom: '·',
};

function hashHue(id) {
  let hash = 0;
  for (const char of String(id)) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return hash % 360;
}

function fallbackColor(id, lightness = 62) {
  return `hsl(${hashHue(id)} 45% ${lightness}%)`;
}

function fallbackLocation(id) {
  const hue = hashHue(id);
  return {
    from: `hsl(${hue} 24% 11%)`,
    to: `hsl(${hue} 26% 22%)`,
    accent: `hsl(${hue} 55% 72%)`,
  };
}

function initialOf(name) {
  return String(name ?? '?').trim().slice(0, 1) || '?';
}

export function buildTheme(canon) {
  const locations = {};
  for (const [id, location] of Object.entries(canon.locations)) {
    locations[id] = { ...(LOCATION_THEMES[id] ?? fallbackLocation(id)), name: location.name };
  }

  const npcs = {};
  for (const [id, npc] of Object.entries(canon.npcs)) {
    npcs[id] = {
      color: NPC_COLORS[id] ?? fallbackColor(id),
      initial: initialOf(npc.name),
      name: npc.name,
    };
  }

  const clocks = {};
  for (const [id, clock] of Object.entries(canon.clocks)) {
    clocks[id] = { color: CLOCK_COLORS[id] ?? fallbackColor(id, 66), name: clock.name };
  }

  const clues = {};
  for (const [id, clue] of Object.entries(canon.clues)) {
    clues[id] = { color: CLUE_COLORS[id] ?? fallbackColor(id, 70), name: clue.name };
  }

  return { version: 1, locations, npcs, clocks, clues, actions: ACTION_GLYPHS };
}
