/**
 * MenuModel：主菜单是数据，不是 HTML（docs/09 §2.3）。
 *
 * CLI / Web 只负责把这份模型画出来；它由 buildMenuModel(meta, saves) 生成，
 * 不读 DOM、不调 API、不加载完整存档。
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

export const menuContinueShape = obj(
  {
    id: str(nonEmpty),
    label: str(nonEmpty),
    detail: str(),
    enabled: bool(),
    disabledReason: str(),
    summary: menuSaveSummaryShape,
  },
  { optional: ['detail', 'disabledReason', 'summary'] },
);

export const menuModelShape = obj(
  {
    title: str(nonEmpty),
    subtitle: str(),
    continue: menuContinueShape,
    primary: arr(menuActionShape, { min: 1 }),
    secondary: arr(menuActionShape),
  },
  { optional: ['subtitle'] },
);
