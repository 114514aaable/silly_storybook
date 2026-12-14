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

export const WINDOW_VERSION = 3;

export const DESK = { w: 2200, h: 1400 };

/** 默认摆位：按视口比例算，窗口坐标是真实像素。 */
export function defaultWindows(size = { w: 1440, h: 900 }) {
  const w = Math.max(640, size.w);
  const h = Math.max(480, size.h);
  const gap = 12;
  const leftW = Math.max(180, Math.min(300, Math.round(w * 0.2)));
  const rightW = Math.max(280, Math.min(440, Math.round(w * 0.3)));
  const sceneX = leftW + gap * 2;
  const sceneW = Math.max(240, w - sceneX - rightW - gap);
  const rightX = w - rightW - gap;

  return {
    version: WINDOW_VERSION,
    pan: { x: 0, y: 0 },
    zoom: 1,
    windows: {
      scene: { x: sceneX, y: gap, w: sceneW, h: Math.max(200, h - gap * 2), z: 1, min: false, vis: true },

      status: { x: gap, y: gap, w: leftW, h: Math.round(h * 0.34), z: 3, min: false, vis: true },
      info: { x: gap, y: gap + Math.round(h * 0.34) + gap, w: leftW, h: Math.round(h * 0.34), z: 3, min: false, vis: true },
      bag: { x: gap, y: h - Math.round(h * 0.2) - gap, w: leftW, h: Math.round(h * 0.2), z: 3, min: false, vis: true },

      log: { x: rightX, y: gap, w: rightW, h: Math.round(h * 0.34), z: 4, min: false, vis: true },
      choices: { x: rightX, y: gap + Math.round(h * 0.34) + gap, w: rightW, h: Math.round(h * 0.4), z: 4, min: false, vis: true },
      settings: { x: rightX, y: h - Math.round(h * 0.2) - gap, w: rightW, h: Math.round(h * 0.2), z: 4, min: false, vis: true },
    },
  };
}

export function cloneWindows(state) {
  return {
    version: WINDOW_VERSION,
    z: state.z ?? 10,
    pan: { ...(state.pan ?? { x: 0, y: 0 }) },
    zoom: state.zoom ?? 1,
    windows: Object.fromEntries(
      Object.entries(state.windows ?? {}).map(([id, win]) => [id, { ...win }]),
    ),
  };
}

export function normalizeWindows(raw, size = { w: 1200, h: 760 }) {
  const base = defaultWindows(size);
  const state = cloneWindows(base);
  if (raw && raw.pan && Number.isFinite(raw.pan.x) && Number.isFinite(raw.pan.y)) state.pan = { x: raw.pan.x, y: raw.pan.y };
  if (raw && Number.isFinite(raw.zoom)) state.zoom = Math.max(0.4, Math.min(1.6, raw.zoom));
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
export function clampWindows(state, size = DESK) {
  const next = cloneWindows(state);
  for (const win of Object.values(next.windows)) {
    win.w = Math.max(160, win.w);
    win.h = Math.max(60, win.h);
    win.x = Math.min(Math.max(0, win.x), Math.max(0, size.w - 120));
    win.y = Math.min(Math.max(0, win.y), Math.max(0, size.h - 60));
  }
  return next;
}

export function layoutSlots(size = { w: 1200, h: 760 }) {
  const { w, h } = size;
  const gap = 8;
  const colW = Math.round(w * 0.28);
  const centerX = colW + gap;
  const centerW = w - colW * 2 - gap * 2;
  const rightX = w - colW;
  const halfH = Math.round(h / 2);
  const bottomH = Math.round(h * 0.2);

  return [
    { id: 'full', rect: { x: 0, y: 0, w, h } },
    { id: 'left', rect: { x: 0, y: 0, w: colW, h } },
    { id: 'right', rect: { x: rightX, y: 0, w: colW, h } },
    { id: 'center', rect: { x: centerX, y: 0, w: centerW, h } },
    { id: 'top', rect: { x: 0, y: 0, w, h: halfH } },
    { id: 'bottom', rect: { x: 0, y: halfH, w, h: h - halfH } },
    { id: 'left-top', rect: { x: 0, y: 0, w: colW, h: halfH } },
    { id: 'left-bottom', rect: { x: 0, y: halfH, w: colW, h: h - halfH } },
    { id: 'right-top', rect: { x: rightX, y: 0, w: colW, h: halfH } },
    { id: 'right-bottom', rect: { x: rightX, y: halfH, w: colW, h: h - halfH } },
    { id: 'bottom-bar', rect: { x: centerX, y: h - bottomH, w: centerW, h: bottomH } },
  ];
}

/** 找重叠面积最大的槽；重叠不足 minRatio 就不吸附。 */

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
