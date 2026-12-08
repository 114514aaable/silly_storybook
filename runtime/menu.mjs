/**
 * 主菜单模型：纯函数（docs/09 §5.1）。
 *
 * 输入：StoryMeta + SaveMeta 列表
 * 输出：MenuModel（纯数据，可单测，不读 DOM、不调 API、不加载完整存档）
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

/**
 * SaveMeta[] → MenuSaveSummary[]（按 updatedAt 倒序）。
 * 只用每条摘要里已有的字段，不打开 SaveSnapshot。
 */
export function buildMenuSummaries(saveMetas, storyMeta) {
  return saveMetas
    .map((save) => ({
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
    }))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

function detailOf(summary) {
  const parts = [summary.storyTitle];
  if (summary.chapter) parts.push(summary.chapter);
  if (summary.lastLine) parts.push(`“${summary.lastLine}”`);
  return parts.join(' · ');
}

/**
 * @param {{ meta: object, summaries: object[] }} input
 * @returns {object} MenuModel
 */
export function buildMenuModel({ meta, summaries }) {
  const sorted = [...summaries].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const latest = sorted.length > 0 ? sorted[0] : null;

  const continueAction = latest
    ? { id: 'continue', label: '继续', detail: detailOf(latest), enabled: true, summary: latest }
    : { id: 'continue', label: '继续', enabled: false, disabledReason: '还没有存档' };

  // primary 里的“继续”是按钮形状（MenuAction），不带 summary；summary 只在 model.continue 上。
  const continueButton = latest
    ? { id: 'continue', label: '继续', detail: detailOf(latest), enabled: true }
    : { id: 'continue', label: '继续', enabled: false, disabledReason: '还没有存档' };

  const newAction = { id: 'new', label: '开始新故事', enabled: true };

  const loadAction = sorted.length > 0
    ? { id: 'load', label: '读取存档', enabled: true, detail: `${sorted.length} 个存档` }
    : { id: 'load', label: '读取存档', enabled: false, disabledReason: '还没有存档' };

  const model = {
    title: meta.title,
    subtitle: meta.description,
    continue: continueAction,
    primary: [continueButton, newAction, loadAction],
    secondary: [
      { id: 'settings', label: '设置', enabled: true },
      { id: 'about', label: '关于', enabled: true },
      { id: 'quit', label: '退出', enabled: true },
    ],
  };

  assertValid(model, menuModelShape, 'MenuModel');
  return model;
}
