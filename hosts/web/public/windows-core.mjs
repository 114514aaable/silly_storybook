/**
 * 世界 + 相机：窗口是这个世界里的"建筑"，相机负责平移缩放。
 *
 *   world    世界尺寸（比视口大）
 *   camera   { x, y, zoom }，x/y 为世界坐标平移到视口左上角的位置
 *   windows  每个窗口在世界坐标里的 rect / z / min / vis
 */

export const WORLD = { w: 4200, h: 3000 };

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

export const WINDOW_VERSION = 4;

export function defaultWindows(size = WORLD) {
  const w = size.w ?? WORLD.w;
  const h = size.h ?? WORLD.h;
  const gap = 24;
  const leftW = 340;
  const rightW = 460;

  return {
    version: WINDOW_VERSION,
    camera: { x: 0, y: 0, zoom: 1 },
    windows: {
      scene: { x: 400, y: 40, w: w - 400 - rightW - gap * 2, h: h - 80, z: 1, min: false, vis: true },

      status: { x: gap, y: 40, w: leftW, h: 380, z: 3, min: false, vis: true },
      info: { x: gap, y: 440, w: leftW, h: 440, z: 3, min: false, vis: true },
      bag: { x: gap, y: 900, w: leftW, h: 300, z: 3, min: false, vis: true },

      log: { x: w - rightW - gap, y: 40, w: rightW, h: 460, z: 4, min: false, vis: true },
      choices: { x: w - rightW - gap, y: 520, w: rightW, h: 520, z: 4, min: false, vis: true },
      settings: { x: w - rightW - gap, y: 1060, w: rightW, h: 320, z: 4, min: false, vis: true },
    },
  };
}

export function cloneWindows(state) {
  return {
    version: WINDOW_VERSION,
    camera: { ...(state.camera ?? { x: 0, y: 0, zoom: 1 }) },
    windows: Object.fromEntries(
      Object.entries(state.windows ?? {}).map(([id, win]) => [id, { ...win }]),
    ),
  };
}

export function normalizeWindows(raw, size = WORLD) {
  const base = defaultWindows(size);
  const state = cloneWindows(base);
  if (!raw || typeof raw !== 'object' || !raw.windows) return state;
  if (raw.version !== WINDOW_VERSION) return state;

  for (const id of WINDOW_IDS) {
    const source = raw.windows[id];
    if (!source || typeof source !== 'object') continue;
    const win = state.windows[id];
    for (const key of ['x', 'y', 'w', 'h', 'z']) {
      if (Number.isFinite(source[key])) win[key] = source[key];
    }
    win.w = Math.max(160, win.w);
    win.h = Math.max(60, win.h);
    win.min = Boolean(source.min);
    win.vis = source.vis !== false;
  }

  const camera = raw.camera ?? {};
  if (Number.isFinite(camera.x)) state.camera.x = camera.x;
  if (Number.isFinite(camera.y)) state.camera.y = camera.y;
  if (Number.isFinite(camera.zoom)) state.camera.zoom = Math.max(0.4, Math.min(2, camera.zoom));

  return state;
}

export function raiseWindow(state, id) {
  const next = cloneWindows(state);
  if (!next.windows[id]) return next;
  const maxZ = Math.max(...Object.values(next.windows).map((win) => win.z ?? 0));
  next.windows[id].z = maxZ + 1;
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

export function resizeWindow(state, id, w, h) {
  const next = cloneWindows(state);
  const win = next.windows[id];
  if (!win) return next;
  win.w = Math.max(160, Math.round(w));
  win.h = Math.max(60, Math.round(h));
  return next;
}

export function placeWindow(state, id, rect) {
  const next = cloneWindows(state);
  const win = next.windows[id];
  if (!win) return next;
  win.x = Math.round(rect.x);
  win.y = Math.round(rect.y);
  win.w = Math.max(160, Math.round(rect.w));
  win.h = Math.max(60, Math.round(rect.h));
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

export function clampWindows(state) {
  const next = cloneWindows(state);
  for (const win of Object.values(next.windows)) {
    win.w = Math.min(Math.max(160, win.w), WORLD.w);
    win.h = Math.min(Math.max(60, win.h), WORLD.h);
    win.x = Math.min(Math.max(0, win.x), WORLD.w - 120);
    win.y = Math.min(Math.max(0, win.y), WORLD.h - 60);
  }
  return next;
}

/** 相机夹在世界内：缩放后世界不能露出视口外。 */
export function worldBounds(state, pad = 240) {
  const list = Object.values(state.windows ?? {}).filter((win) => win.vis);
  if (list.length === 0) return { x: -pad, y: -pad, w: 2000, h: 1200 };

  const minX = Math.min(...list.map((win) => win.x)) - pad;
  const minY = Math.min(...list.map((win) => win.y)) - pad;
  const maxX = Math.max(...list.map((win) => win.x + win.w)) + pad;
  const maxY = Math.max(...list.map((win) => win.y + win.h)) + pad;

  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** 相机夹在内容包围盒内。 */
export function clampCamera(camera, view = { w: 1200, h: 800 }, bounds = null) {
  const box = bounds ?? { x: 0, y: 0, w: WORLD.w, h: WORLD.h };
  const zoom = Math.max(0.2, Math.min(2, camera.zoom ?? 1));

  const minX = Math.min(box.x, view.w - (box.x + box.w) * zoom);
  const maxX = Math.max(box.x, view.w - (box.x + box.w) * zoom);
  const minY = Math.min(box.y, view.h - (box.y + box.h) * zoom);
  const maxY = Math.max(box.y, view.h - (box.y + box.h) * zoom);

  return {
    zoom,
    x: Math.min(maxX, Math.max(minX, camera.x ?? 0)),
    y: Math.min(maxY, Math.max(minY, camera.y ?? 0)),
  };
}

/** 归位：缩放并居中，让所有窗口都进视野。 */
export function overviewCamera(state, view = { w: 1200, h: 800 }) {
  const box = worldBounds(state);
  const zoom = Math.max(0.2, Math.min(1, Math.min(view.w / box.w, view.h / box.h) * 0.94));
  return clampCamera({
    zoom,
    x: view.w / 2 - (box.x + box.w / 2) * zoom,
    y: view.h / 2 - (box.y + box.h / 2) * zoom,
  }, view, box);
}

/** 以视口内一点为中心缩放。 */
export function zoomAt(camera, view, clientX, clientY, factor, bounds = null) {
  const zoom = Math.max(0.4, Math.min(2, (camera.zoom ?? 1) * factor));
  const k = zoom / (camera.zoom ?? 1);
  return clampCamera({
    zoom,
    x: clientX - (clientX - camera.x) * k,
    y: clientY - (clientY - camera.y) * k,
  }, view, bounds);
}
