/**
 * 图鉴渲染：同一份块，三套投影。
 *
 *   observer  全知
 *   player    public（以后加"已解锁"）
 *   npc:<id>  public + 明确给这个 NPC 的条目
 *
 * 输出必须是**稳定字符串**（按 id 排序、无时间戳），否则提示词前缀缓存会失效。
 */

export function visibleTo(block, view = 'observer', actor = null) {
  if (view === 'observer') return true;
  if (view === 'player') return block.visibility === 'public';
  if (view === 'npc') {
    return block.visibility === 'public' || block.visibility === `npc:${actor}`;
  }
  throw new Error(`未知图鉴视图：${view}`);
}

export function renderSummary(codex, { view = 'observer', actor = null, tags = [], blockPrefix = null } = {}) {
  const blocks = codex.blocks
    .filter((block) => visibleTo(block, view, actor))
    .filter((block) => tags.length === 0 || tags.some((tag) => block.tags.includes(tag)))
    .filter((block) => !blockPrefix || block.block.startsWith(blockPrefix))
    .sort((a, b) => a.id.localeCompare(b.id));

  return blocks.map((block) => `[${block.id}] ${block.summary}`).join('\n');
}

/** 按需取一条（body + data），给 inspect 用。 */
export function renderEntry(codex, id, { view = 'observer', actor = null } = {}) {
  const block = codex.get(id);
  if (!block) return null;
  if (!visibleTo(block, view, actor)) return null;

  return {
    id: block.id,
    block: block.block,
    summary: block.summary,
    brief: block.brief,
    detail: block.detail,
    sections: block.sections,
    tables: block.tables,
    data: block.data,
    refs: block.refs,
  };
}
