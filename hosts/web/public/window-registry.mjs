/**
 * 窗口注册表：加一个窗口 = defineWindow 一次。
 *
 * 定义里只有"框"的信息（id/标题/图标/默认位置/默认可见）；
 * 内容是另一回事，由各自的模块负责填。
 */

const ID = /^[a-z][a-z0-9-]*$/;

export function defineWindow(def = {}) {
  if (typeof def.id !== 'string' || !ID.test(def.id)) throw new Error(`窗口 id 不合法：${def.id}`);
  if (typeof def.title !== 'string' || def.title.trim() === '') throw new Error(`窗口 ${def.id} 缺少 title`);

  const rect = def.defaultRect ?? { x: 0, y: 0, w: 420, h: 320 };
  for (const key of ['x', 'y', 'w', 'h']) {
    if (!Number.isFinite(rect[key])) throw new Error(`窗口 ${def.id} 的 defaultRect.${key} 必须是数字`);
  }
  if (rect.w < 160 || rect.h < 60) throw new Error(`窗口 ${def.id} 的默认尺寸太小`);

  return Object.freeze({
    id: def.id,
    title: def.title.trim(),
    icon: typeof def.icon === 'string' ? def.icon : '▫',
    defaultRect: Object.freeze({ ...rect }),
    defaultVisible: def.defaultVisible !== false,
    defaultMin: Boolean(def.defaultMin),
    frameless: def.frameless === true,
    kind: def.kind === 'embed' ? 'embed' : 'panel',
    src: typeof def.src === 'string' ? def.src : null,
    content: typeof def.content === 'string' && def.content ? def.content : def.id,
    z: Number.isFinite(def.z) ? def.z : 3,
  });
}

export function buildWindowRegistry(definitions = []) {
  const byId = new Map();

  for (const raw of definitions) {
    const def = defineWindow(raw);
    if (byId.has(def.id)) throw new Error(`窗口重复：${def.id}`);
    byId.set(def.id, def);
  }

  const list = [...byId.values()];

  return {
    list,
    get: (id) => byId.get(id) ?? null,
    ids: list.map((def) => def.id),
    titles: Object.fromEntries(list.map((def) => [def.id, def.title])),
    icons: Object.fromEntries(list.map((def) => [def.id, def.icon])),
    defaultRects: () => Object.fromEntries(list.map((def) => [def.id, { ...def.defaultRect }])),
  };
}

/** 内置窗口：顺序即初始创建顺序。 */
export function builtinWindows() {
  return buildWindowRegistry([
    { id: 'scene', title: '场景', icon: '▣', defaultRect: { x: 420, y: 40, w: 980, h: 760 }, z: 1 },
    { id: 'status', title: '状态', icon: '◈', defaultRect: { x: 24, y: 40, w: 340, h: 380 } },
    { id: 'info', title: '属性', icon: '☰', defaultRect: { x: 24, y: 440, w: 340, h: 300 } },
    { id: 'clues', title: '线索', icon: '✦', defaultRect: { x: 24, y: 760, w: 340, h: 260 } },
    { id: 'journal', title: '日志', icon: '≡', defaultRect: { x: 24, y: 1040, w: 340, h: 260 } },
    { id: 'bag', title: '物品栏', icon: '▤', defaultRect: { x: 24, y: 900, w: 340, h: 300 } },
    { id: 'log', title: '记录', icon: '✎', defaultRect: { x: 1520, y: 40, w: 460, h: 460 } },
    { id: 'choices', title: '选项', icon: '◆', defaultRect: { x: 1520, y: 520, w: 460, h: 520 } },
    { id: 'settings', title: '设置', icon: '⚙', defaultRect: { x: 1520, y: 1060, w: 460, h: 320 } },
    { id: 'codex', title: '图鉴', icon: '❖', defaultRect: { x: 640, y: 120, w: 800, h: 620 }, defaultVisible: false, z: 6 },
    { id: 'map', title: '大地图', icon: '◉', defaultRect: { x: 560, y: 160, w: 760, h: 520 }, defaultVisible: false, z: 6 },
    { id: 'minimap', title: '小地图', icon: '◇', defaultRect: { x: 1180, y: 520, w: 300, h: 240 }, defaultVisible: true, z: 7 },
    { id: 'quest', title: '任务书', icon: '⟐', defaultRect: { x: 340, y: 120, w: 380, h: 480 }, defaultVisible: false, z: 6 },
    { id: 'clock', title: '钟', icon: '◷', defaultRect: { x: 48, y: 14, w: 220, h: 70 }, defaultVisible: true, frameless: true, z: 8 },
    { id: 'demo', title: '演示应用', icon: '▦', defaultRect: { x: 700, y: 200, w: 420, h: 300 }, defaultVisible: false, kind: 'embed', src: './apps/demo/index.html', z: 7 },
    { id: 'stress', title: '压力测试', icon: '⚡', defaultRect: { x: 620, y: 130, w: 820, h: 620 }, defaultVisible: false, z: 7 },
  ]);
}
