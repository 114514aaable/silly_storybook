/**
 * 图鉴加载器：块（block）是唯一的存储单位。
 *
 * 核心只认四个字段：block / id / summary / visibility；
 * data 的结构由块自己解释，核心不校验——这样第三方世界能带自己的块。
 *
 * 不做文件 IO：扫描由宿主完成，这里只接收块数组。
 */

const VISIBILITY = /^(public|hidden|npc:.+)$/;
const BLOCK_ID = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/;

export function normalizeBlock(raw, where = 'block') {
  if (!raw || typeof raw !== 'object') throw new Error(`${where}: 必须是对象`);

  const block = String(raw.block ?? '');
  if (!BLOCK_ID.test(block)) {
    throw new Error(`${where}.block: 期望 <命名空间>.<类型>（收到 "${block}"）`);
  }
  if (typeof raw.id !== 'string' || raw.id.trim() === '') {
    throw new Error(`${where}.id: 不能为空`);
  }
  if (typeof raw.summary !== 'string' || raw.summary.trim() === '') {
    throw new Error(`${where}.summary: 不能为空（进稳定前缀用）`);
  }

  const visibility = raw.visibility ?? 'hidden';
  if (!VISIBILITY.test(visibility)) {
    throw new Error(`${where}.visibility: 期望 public / hidden / npc:<id>`);
  }

  return {
    block,
    id: raw.id,
    summary: raw.summary,
    visibility,
    version: Number(raw.version ?? 1),
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
    data: raw.data ?? {},
    brief: typeof raw.brief === 'string' ? raw.brief : (typeof raw.body === 'string' ? raw.body : ''),
    detail: typeof raw.detail === 'string' ? raw.detail : '',
    sections: Array.isArray(raw.sections) ? raw.sections : [],
    tables: raw.tables && typeof raw.tables === 'object' ? raw.tables : {},
    refs: Array.isArray(raw.refs) ? raw.refs.map(String) : [],
    schema: raw.schema,
  };
}

export function loadCodex(blocks = [], { overrides = [] } = {}) {
  const byId = new Map();
  const list = [];

  for (const [index, raw] of blocks.entries()) {
    const block = normalizeBlock(raw, `blocks[${index}]`);
    const existing = byId.get(block.id);

    if (existing) {
      if (!overrides.includes(block.id)) {
        throw new Error(`块 id 冲突：${block.id}（来源 ${existing.block} 与 ${block.block}）`);
      }
      list.splice(list.indexOf(existing), 1);
    }

    byId.set(block.id, block);
    list.push(block);
  }

  return {
    blocks: list,
    byId,
    get: (id) => byId.get(id) ?? null,
    byTag: (tag) => list.filter((block) => block.tags.includes(tag)),
    byBlock: (prefix) => list.filter((block) => block.block.startsWith(prefix)),
  };
}
