/**
 * NarrativeEffect：内容/场景只描述“想发生什么”，由 runtime 统一应用。
 *
 * 借 RPG 内核的「唯一写入口」：规则层只产出 Effect，宿主层不碰状态。
 * note 是硬要求——没有可见后果的状态变化不允许存在（docs/06 §4）。
 */

import { obj, oneOf, str } from './schema.mjs';

export const EFFECT_OPS = Object.freeze([
  'fact.set',
  'clock.advance',
  'clock.set',
  'clue.reveal',
  'relationship.change',
  'knowledge.add',
  'story.advance',
  'story.set',
  'item.add',
  'item.consume',
  'entity.set',
  'entity.add',
]);

export const narrativeEffectShape = obj(
  {
    op: oneOf(...EFFECT_OPS),
    note: str({ minLength: 1 }),
  },
  { strict: false },
);
