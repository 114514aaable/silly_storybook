/**
 * Outcome / FeedbackBundle：引擎结算给玩家看的东西。
 *
 * 借 RPG 内核的「投影是值」：宿主拿到 Outcome + DialogueView 就够渲染，
 * 不需要回查状态。FeedbackBundle 的四层含义见 docs/06。
 */

import { any, arr, bool, num, obj, oneOf, str } from './schema.mjs';
import { gameErrorShape } from './errors.mjs';

const nonEmpty = { minLength: 1 };

export const deltaShape = obj(
  {
    label: str(nonEmpty),
    before: any(),
    after: any(),
    reason: str(nonEmpty),
    op: str(),
  },
  { optional: ['before', 'after', 'op'] },
);

export const feedbackShape = obj(
  {
    narration: str(nonEmpty),
    observations: arr(str(nonEmpty)),
    deltas: arr(deltaShape),
    hooks: arr(str(nonEmpty)),
    risks: arr(str(nonEmpty)),
    companionFeed: arr(str(nonEmpty)),
  },
  { optional: ['companionFeed'] },
);

/** M0 恒为空数组；M4 的 Storyteller 事件接入时才会产出 patch。 */
export const scenePatchShape = obj(
  {
    op: oneOf('entity.add', 'entity.remove', 'exit.add', 'exit.remove', 'activity.add'),
    id: str(nonEmpty),
    detail: str(),
  },
  { optional: ['detail'] },
);

export const rollShape = obj({
  dc: num({ integer: true, min: 1 }),
  rolled: num({ integer: true, min: 1 }),
  bonus: num({ integer: true }),
  total: num({ integer: true }),
  success: bool(),
});

export const outcomeShape = obj(
  {
    ok: bool(),
    accepted: bool(),
    narration: str(nonEmpty),
    feedback: feedbackShape,
    scenePatch: arr(scenePatchShape),
    next: str(nonEmpty),
    roll: rollShape,
    activityRolls: arr(num({ integer: true, min: 1 })),
    error: gameErrorShape,
  },
  { optional: ['next', 'roll', 'activityRolls', 'error'] },
);

/** 一条反馈里“可见后果”的数量：observation / delta / hook。 */
export function feedbackSignalCount(feedback) {
  return feedback.observations.length + feedback.deltas.length + feedback.hooks.length;
}

/**
 * docs/06 的硬规则：每个回合必须有 narration + 至少一个可见后果。
 * 不静默改数值：有 delta 就必须有 observation 或 hook 作解释。
 * 被拒的命令不算一个回合。
 */
export function hasVisibleFeedback(outcome) {
  if (!outcome || outcome.accepted !== true) return true;
  const { feedback } = outcome;
  if (typeof feedback.narration !== 'string' || feedback.narration.trim() === '') return false;
  if (feedbackSignalCount(feedback) < 1) return false;
  if (feedback.deltas.length > 0 && feedback.observations.length + feedback.hooks.length === 0) return false;
  return true;
}
