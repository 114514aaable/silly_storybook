/**
 * 布局核心：区 + 面板 + 标签页，纯数据，不碰 DOM。
 *
 *   zones   每个区里按顺序放面板 id；只有 active 那个可见
 *   hidden  被折叠/隐藏的面板，仍在这里，随时能找回
 *   version 结构版本，升级时用来迁移
 */

export const ZONES = ['left', 'center', 'right', 'bottom'];

export const PANELS = [
  { id: 'status', title: '状态' },
  { id: 'info', title: '游戏内选项' },
  { id: 'scene', title: '场景' },
  { id: 'log', title: '记录' },
  { id: 'bag', title: '物品栏' },
  { id: 'choices', title: '选项' },
  { id: 'settings', title: '设置' },
];

export const PANEL_IDS = PANELS.map((panel) => panel.id);

export const LAYOUT_VERSION = 1;

export function defaultLayout() {
  return {
    version: LAYOUT_VERSION,
    zones: {
      left: ['status', 'info'],
      center: ['scene', 'log'],
      right: ['choices', 'settings'],
      bottom: ['bag'],
    },
    active: { left: 'status', center: 'scene', right: 'choices', bottom: 'bag' },
    hidden: [],
  };
}

export function cloneLayout(layout) {
  return {
    version: LAYOUT_VERSION,
    zones: Object.fromEntries(ZONES.map((zone) => [zone, [...(layout.zones?.[zone] ?? [])]])),
    active: { ...(layout.active ?? {}) },
    hidden: [...(layout.hidden ?? [])],
  };
}

const isKnown = (id) => PANEL_IDS.includes(id);

/** 读入外部数据（localStorage / 设置）时清洗：未知 id 丢掉，重复只留一次。 */
export function normalizeLayout(raw) {
  const layout = defaultLayout();
  if (!raw || typeof raw !== 'object') return layout;

  const seen = new Set();
  const zones = { left: [], center: [], right: [], bottom: [] };

  for (const zone of ZONES) {
    const list = Array.isArray(raw.zones?.[zone]) ? raw.zones[zone] : [];
    for (const id of list) {
      if (!isKnown(id) || seen.has(id)) continue;
      seen.add(id);
      zones[zone].push(id);
    }
  }

  const hidden = [];
  for (const id of Array.isArray(raw.hidden) ? raw.hidden : []) {
    if (!isKnown(id) || seen.has(id)) continue;
    seen.add(id);
    hidden.push(id);
  }

  // 没出现过的面板：放回默认位置，不凭空消失
  const fallback = defaultLayout();
  for (const id of PANEL_IDS) {
    if (seen.has(id)) continue;
    const zone = ZONES.find((name) => fallback.zones[name].includes(id)) ?? 'left';
    zones[zone].push(id);
    seen.add(id);
  }

  const active = {};
  for (const zone of ZONES) {
    const wanted = raw.active?.[zone];
    active[zone] = zones[zone].includes(wanted) ? wanted : (zones[zone][0] ?? null);
  }

  return { version: LAYOUT_VERSION, zones, active, hidden };
}

export function zoneOf(layout, id) {
  for (const zone of ZONES) {
    if (layout.zones[zone]?.includes(id)) return zone;
  }
  return null;
}

export function movePanel(layout, id, zone) {
  const next = cloneLayout(layout);
  if (!isKnown(id) || !ZONES.includes(zone)) return next;

  for (const name of ZONES) {
    next.zones[name] = next.zones[name].filter((item) => item !== id);
  }
  next.hidden = next.hidden.filter((item) => item !== id);
  next.zones[zone].push(id);
  next.active[zone] = id;

  for (const name of ZONES) {
    if (!next.zones[name].includes(next.active[name])) {
      next.active[name] = next.zones[name][0] ?? null;
    }
  }
  return next;
}

export function hidePanel(layout, id) {
  const next = cloneLayout(layout);
  if (!isKnown(id)) return next;

  for (const name of ZONES) {
    next.zones[name] = next.zones[name].filter((item) => item !== id);
  }
  if (!next.hidden.includes(id)) next.hidden.push(id);

  for (const name of ZONES) {
    if (!next.zones[name].includes(next.active[name])) {
      next.active[name] = next.zones[name][0] ?? null;
    }
  }
  return next;
}

export function showPanel(layout, id, zone) {
  if (!isKnown(id)) return cloneLayout(layout);
  const target = zone && ZONES.includes(zone) ? zone : (zoneOf(defaultLayout(), id) ?? 'left');
  return movePanel(layout, id, target);
}

export function setActive(layout, zone, id) {
  const next = cloneLayout(layout);
  if (!ZONES.includes(zone)) return next;
  if (!next.zones[zone].includes(id)) return next;
  next.active[zone] = id;
  return next;
}

/** 面板在界面上的可见性：在某个区且是该区 active。 */
export function isVisible(layout, zone, id) {
  return layout.zones[zone]?.includes(id) && layout.active[zone] === id;
}
