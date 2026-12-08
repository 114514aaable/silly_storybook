/**
 * Storybook 契约入口：纯数据 + 纯校验。
 *
 * 不 import game/，不 import runtime/，不碰任何 I/O。
 * 依赖方向永远是：contracts ← runtime ← hosts。
 */

export * from './schema.mjs';
export * from './errors.mjs';
export * from './result.mjs';
export * from './effect.mjs';
export * from './state.mjs';
export * from './packet.mjs';
export * from './action.mjs';
export * from './outcome.mjs';
export * from './event.mjs';
export * from './save.mjs';
export * from './story.mjs';
export * from './menu.mjs';
export * from './view.mjs';
export * from './proposal.mjs';
export * from './time.mjs';
