/**
 * EventRecord：表演记录（performance record）。
 *
 * 借 RPG v2 的可观测性目标：不是开发日志，是“这一局到底发生过什么”，
 * 可以写成 events.jsonl、可以重放、可以拿来 QA。
 */

import { arr, bool, literal, num, obj, oneOf, str } from './schema.mjs';
import { storyCommandShape } from './action.mjs';
import { deltaShape } from './outcome.mjs';

export const eventRecordShape = obj(
  {
    seq: num({ integer: true, min: 0 }),
    turn: num({ integer: true, min: 0 }),
    tick: num({ integer: true, min: 0 }),
    kind: oneOf('open', 'action', 'advance', 'reject'),
    actionId: str({ nullable: true }),
    narration: str({ minLength: 1 }),
    deltas: arr(deltaShape),
    accepted: bool(),
    command: storyCommandShape,
    errorCode: str({ minLength: 1 }),
  },
  { optional: ['command', 'errorCode'] },
);
