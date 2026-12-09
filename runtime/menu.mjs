/**
 * 书架模型：纯函数（docs/09 §5.1 的扩展版）。
 *
 * 输入：故事包元数据 + 按书分组的存档摘要
 * 输出：MenuModel（书架）——纯数据，可单测，不读 DOM、不调 API、不打开完整存档
 */

import { assertValid } from '../contracts/schema.mjs';
import { menuModelShape } from '../contracts/menu.mjs';

/** content 里的 StoryMeta 字段 → 契约形状（缺省值集中在这里，不散落在宿主里）。 */
export function storyMetaOf(content) {
  const meta = {
    contentId: content.id,
    version: String(content.version ?? '0.1.0'),
    title: content.title,
    description: content.description ?? '',
    startNode: content.start,
  };

  if (content.author) meta.author = content.author;
  if (content.license) meta.license = content.license;
  if (content.estimatedMinutes) meta.estimatedMinutes = content.estimatedMinutes;
  if (content.contentWarnings) meta.contentWarnings = content.contentWarnings;
  if (content.coverAsset) meta.coverAsset = content.coverAsset;

  return meta;
}

/** 一条存档 → 菜单摘要（不打开完整快照）。 */
export function summaryOf(save, storyMeta) {
  return {
    saveId: save.id,
    contentId: save.contentId,
    storyTitle: storyMeta.title,
    chapter: save.scene ?? '',
    lastLine: save.lastLine ?? '',
    updatedAt: save.savedAt,
    turn: save.turn,
    day: save.day,
    phase: save.phase,
    version: save.version,
  };
}

/** SaveMeta[] → MenuSaveSummary[]（按 updatedAt 倒序）。 */
export function buildMenuSummaries(saveMetas, storyMeta) {
  return saveMetas
    .map((save) => summaryOf(save, storyMeta))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

/**
 * @param {{ packs: object[], savesByContent?: Record<string, object[]>, title?: string, subtitle?: string }} input
 * @returns {object} MenuModel
 */
export function buildShelfModel({ packs, savesByContent = {}, title = '故事书', subtitle }) {
  const entries = packs.map(({ meta }) => {
    const saves = (savesByContent[meta.contentId] ?? [])
      .slice()
      .sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));

    const entry = {
      contentId: meta.contentId,
      title: meta.title,
      description: meta.description ?? '',
      version: meta.version,
      saveCount: saves.length,
    };

    if (meta.estimatedMinutes) entry.estimatedMinutes = meta.estimatedMinutes;
    if (meta.coverAsset) entry.coverAsset = meta.coverAsset;
    if (saves.length > 0) entry.lastSave = summaryOf(saves[0], meta);

    return entry;
  });

  const model = {
    title,
    subtitle,
    packs: entries,
    secondary: [
      { id: 'settings', label: '设置', enabled: true },
      { id: 'about', label: '关于', enabled: true },
      { id: 'quit', label: '退出', enabled: true },
    ],
  };

  assertValid(model, menuModelShape, 'MenuModel');
  return model;
}
