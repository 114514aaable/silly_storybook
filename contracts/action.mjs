/**
 * 行动层的两个契约，分清楚谁是外部、谁是宿主：
 *
 *   NarrativeAction  —— 对外契约（PROJECT.md §6.3）。RPG 宿主/以后的 AI 端口都发这个。
 *   StoryCommand     —— 宿主命令（docs/07 模式 7）。CLI/Web 只解析成 Command。
 *
 * 两者之间只有 runtime/commands.mjs 里的一个适配函数，不搞第二套权威。
 */

import { any, literal, num, obj, oneOf, str, union } from './schema.mjs';

const nonEmpty = { minLength: 1 };
const version = num({ integer: true, min: 0 });
const expectedVersion = { optional: ['expectedVersion'] };

export const actionShape = obj(
  {
    id: str(nonEmpty),
    sceneId: str(nonEmpty),
    actor: str(nonEmpty),
    kind: oneOf('move', 'talk', 'search', 'use', 'wait', 'custom'),
    expectedVersion: version,
    target: str(),
    text: str(),
  },
  { optional: ['target', 'text'] },
);

export const chooseCommandShape = obj({ kind: literal('choose'), choiceId: str(nonEmpty), expectedVersion: version }, expectedVersion);
export const moveCommandShape = obj({ kind: literal('move'), to: str(nonEmpty), expectedVersion: version }, expectedVersion);
export const talkCommandShape = obj({ kind: literal('talk'), npcId: str(nonEmpty), expectedVersion: version }, expectedVersion);
export const useCommandShape = obj({ kind: literal('use'), targetId: str(nonEmpty), expectedVersion: version }, expectedVersion);
export const waitCommandShape = obj({ kind: literal('wait'), expectedVersion: version }, expectedVersion);

export const sayCommandShape = obj(
  {
    kind: literal('say'),
    text: str({ minLength: 1 }),
    expectedVersion: version,
  },
  expectedVersion,
);

export const activityStepCommandShape = obj(
  {
    kind: literal('activity.step'),
    actionId: str(nonEmpty),
    params: any(),
    expectedVersion: version,
  },
  { optional: ['params', 'expectedVersion'] },
);

export const activityExitCommandShape = obj({ kind: literal('activity.exit'), expectedVersion: version }, expectedVersion);

export const storyCommandShape = union(
  chooseCommandShape,
  moveCommandShape,
  talkCommandShape,
  useCommandShape,
  waitCommandShape,
  sayCommandShape,
  activityStepCommandShape,
  activityExitCommandShape,
);

export const storyCommandKinds = Object.freeze(['choose', 'move', 'talk', 'use', 'wait', 'say', 'activity.step', 'activity.exit']);
