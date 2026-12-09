/**
 * 书架模型：主菜单是"故事书"，不是某一本书（docs/09 扩展）。
 *
 * 书架 = 若干故事包 + 每本书的存档摘要。
 * 书是书（StoryMeta），存档是"读到哪儿"（MenuSaveSummary）；一本书可以有很多存档。
 */

import { arr, bool, num, obj, str } from './schema.mjs';

const nonEmpty = { minLength: 1 };

export const menuActionShape = obj(
  {
    id: str(nonEmpty),
    label: str(nonEmpty),
    detail: str(),
    enabled: bool(),
    disabledReason: str(),
    badge: str(),
  },
  { optional: ['detail', 'disabledReason', 'badge'] },
);

export const menuSaveSummaryShape = obj(
  {
    saveId: str(nonEmpty),
    contentId: str(nonEmpty),
    storyTitle: str(nonEmpty),
    chapter: str(),
    lastLine: str(),
    updatedAt: str(nonEmpty),
    turn: num({ integer: true, min: 0 }),
    day: num({ integer: true, min: 1 }),
    phase: str(nonEmpty),
    version: num({ integer: true, min: 0 }),
    playtimeMinutes: num({ min: 0 }),
  },
  { optional: ['playtimeMinutes'] },
);

/** 书架上的一本书 */
export const menuPackEntryShape = obj(
  {
    contentId: str(nonEmpty),
    title: str(nonEmpty),
    description: str(),
    version: str(nonEmpty),
    saveCount: num({ integer: true, min: 0 }),
    estimatedMinutes: num({ integer: true, min: 1 }),
    coverAsset: str(nonEmpty),
    lastSave: menuSaveSummaryShape,
  },
  { optional: ['estimatedMinutes', 'coverAsset', 'lastSave'] },
);

export const menuModelShape = obj(
  {
    title: str(nonEmpty),
    subtitle: str(),
    packs: arr(menuPackEntryShape, { min: 1 }),
    secondary: arr(menuActionShape),
  },
  { optional: ['subtitle'] },
);
