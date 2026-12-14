/**
 * 浮动窗口（窗口套窗口）状态核心：纯数据，不碰 DOM。
 *
 *   rect   { x, y, w, h }   像素，相对游戏屏幕
 *   z      叠放顺序，越大越前
 *   min    最小化（只剩标题条）
 *   vis    是否显示；隐藏的窗口仍在这里，管理器能找回
 */

export const WINDOW_IDS = ['scene', 'status', 'info', 'log', 'bag', 'choices', 'settings'];

export const WINDOW_TITLES = {
  scene: '场景',
  status: '状态',
  info: '游戏内选项',
  log: '记录',
  bag: '物品栏',
  choices: '选项',
  settings: '设置',
};

export const WINDOW_VERSION = 1;

/** 默认摆位：沿用原网格（左栏 / 中区 / 右栏 / 底部），互不重叠。 */
export function defaultWindows(size = { w: 1200, h: 760 }) {
  const { w, h } = size;
  const gap = 10;
  const leftW = Math.min(300, Math.round(w * 0.24));
  const rightW = Math.max(320, Math.min(520, Math.round(w * 0.34)));
  const viewW = Math.max(240, w - leftW - rightW - gap * 3);

  const statusH = Math.max(180, Math.round((h - gap * 3) * 0.48));
  const infoY = gap + statusH + gap;
  const infoH = Math.max(120, h - infoY - gap);

  const choicesH = Math.max(220, Math.round((h - gap * 3) * 0.62));
  const settingsY = gap + choicesH + gap;
  const settingsH = Math.max(90, h - settingsY - gap);

  const bagH = Math.max(110, Math.round(h * 0.3));
  const bagY = h - bagH - gap;
  const logH = Math.min(220, Math.max(120, Math.round(h * 0.24)));
  const logY = Math.max(gap, bagY - logH - gap);

  return {
    version: WINDOW_VERSION,
    z: 10,
    windows: {
      scene: { x: 0, y: 0, w: w - 2, h: h - 2, z: 1, min: false, vis: true },

      status: { x: gap, y: gap, w: leftW, h: statusH, z: 3, min: false, vis: true },
      info: { x: gap, y: infoY, w: leftW, h: infoH, z: 3, min: false, vis: true },

      choices: { x: w - rightW - gap, y: gap, w: rightW, h: choicesH, z: 4, min: false, vis: true },
      settings: { x: w - rightW - gap, y: settingsY, w: rightW, h: settingsH, z: 4, min: false, vis: true },

      bag: { x: leftW + gap * 2, y: bagY, w: viewW, h: bagH, z: 5, min: false, vis: true },
      log: { x: leftW + gap * 2, y: logY, w: viewW, h: logH, z: 6, min: false, vis: true },
    },
  };
}

export function cloneWindows(state) {
  return {
    version: WINDOW_VERSION,
    z: state.z ?? 10,
    windows: Object.fromEntries(
      Object.entries(state.windows ?? {}).map(([id, win]) => [id, { ...win }]),
    ),
  };
}

export function normalizeWindows(raw, size = { w: 1200, h: 760 }) {
  const base = defaultWindows(size);
  const state = cloneWindows(base);
  if (!raw || typeof raw !== 'object' || !raw.windows) return state;
  if (raw.version !== WINDOW_VERSION) return state;

  for (const id of WINDOW_IDS) {
    const source = raw.windows[id];
    if (!source || typeof source !== 'object') continue;
    const list = state.windows[id];
    for (const key of ['x', 'y', 'w', 'h', 'z']) {
      if (Number.isFinite(source[key])) list[key] = source[key];
    }
    list.w = Math.max(120, list.w);
    list.h = Math.max(48, list.h);
    list.min = Boolean(source.min);
    list.vis = source.vis !== false;
  }

  state.z = Number.isFinite(raw.z) ? raw.z : state.z;
  return state;
}

export function raiseWindow(state, id) {
  const next = cloneWindows(state);
  if (!next.windows[id]) return next;
  next.z += 1;
  next.windows[id].z = next.z;
  return next;
}

export function moveWindow(state, id, x, y) {
  const next = cloneWindows(state);
  const win = next.windows[id];
  if (!win) return next;
  win.x = Math.round(x);
  win.y = Math.round(y);
  return next;
}

export function toggleMin(state, id) {
  const next = cloneWindows(state);
  const win = next.windows[id];
  if (!win) return next;
  win.min = !win.min;
  return next;
}

export function toggleVis(state, id) {
  const next = cloneWindows(state);
  const win = next.windows[id];
  if (!win) return next;
  win.vis = !win.vis;
  return next;
}

/** 窗口被拖出屏幕时拉回来。 */
export function clampWindows(state, size = { w: 1200, h: 760 }) {
  const next = cloneWindows(state);
  for (const win of Object.values(next.windows)) {
    win.w = Math.min(Math.max(120, win.w), size.w);
    win.h = Math.min(Math.max(48, win.h), size.h);
    win.x = Math.min(Math.max(-win.w + 80, win.x), size.w - 60);
    win.y = Math.min(Math.max(0, win.y), size.h - 30);
  }
  return next;
}
export function resizeWindow(state, id, w, h) {
  const next = cloneWindows(state);
  const win = next.windows[id];
  if (!win) return next;
  win.w = Math.max(160, Math.round(w));
  win.h = Math.max(80, Math.round(h));
  return next;
}
/** 槽位：默认摆位就是可吸附的槽。scene 不参与。 */
export function layoutSlots(size = { w: 1200, h: 760 }) {
  const base = defaultWindows(size);
  return Object.entries(base.windows)
    .filter(([id]) => id !== 'scene')
    .map(([id, rect]) => ({ id, rect: { x: rect.x, y: rect.y, w: rect.w, h: rect.h } }));
}

/** 找重叠面积最大的槽；重叠不足 minRatio 就不吸附。 */
export function findSlot(slots, rect, minRatio = 0.18) {
  let best = null;
  let bestRatio = 0;

  for (const slot of slots) {
    const left = Math.max(slot.rect.x, rect.x);
    const top = Math.max(slot.rect.y, rect.y);
    const right = Math.min(slot.rect.x + slot.rect.w, rect.x + rect.w);
    const bottom = Math.min(slot.rect.y + slot.rect.h, rect.y + rect.h);
    const overlap = Math.max(0, right - left) * Math.max(0, bottom - top);
    const area = Math.max(1, rect.w * rect.h);
    const ratio = overlap / area;

    if (ratio > bestRatio) {
      bestRatio = ratio;
      best = slot;
    }
  }

  return bestRatio >= minRatio ? best : null;
}

export function placeWindow(state, id, rect) {
  const next = cloneWindows(state);
  const win = next.windows[id];
  if (!win) return next;
  win.x = Math.round(rect.x);
  win.y = Math.round(rect.y);
  win.w = Math.max(120, Math.round(rect.w));
  win.h = Math.max(48, Math.round(rect.h));
  return next;
}
