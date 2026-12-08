/**
 * 错误码：有限集合，区分“拒绝 / 失败 / 重试”。
 *
 * 借 RPG v2 的 `Result<T, GameError>`：AI 和 cliente 需要知道
 * 该重试、换方案、还是放弃；中文文案不是协议。
 */

import { bool, obj, oneOf, str } from './schema.mjs';

export const ERROR_CODES = Object.freeze({
  COMMAND_INVALID: 'command.invalid',
  COMMAND_STALE: 'command.stale',
  COMMAND_UNKNOWN: 'command.unknown',
  COMMAND_UNAVAILABLE: 'command.unavailable',
  SCENE_TRANSITION: 'scene.transition',
  STORY_FINISHED: 'story.finished',
  ENGINE_SILENT_TURN: 'engine.silent_turn',
  PERSISTENCE_UNAVAILABLE: 'persistence.unavailable',
  PERSISTENCE_MISSING: 'persistence.missing',
  PERSISTENCE_BAD_SAVE: 'persistence.bad_save',
  PERSISTENCE_MISMATCH: 'persistence.mismatch',
});

/** 哪些错误值得原样重试（同一命令再发一次可能成功）。 */
export const RETRYABLE = Object.freeze({
  [ERROR_CODES.COMMAND_STALE]: true,
  [ERROR_CODES.PERSISTENCE_UNAVAILABLE]: true,
});

const CODE_VALUES = Object.freeze(Object.values(ERROR_CODES));

export function gameError(code, message, options = {}) {
  if (!CODE_VALUES.includes(code)) throw new Error(`未知错误码：${code}`);
  if (typeof message !== 'string' || message.trim() === '') throw new Error('错误必须有可读的 message');
  const error = { code, message, retryable: options.retryable ?? RETRYABLE[code] ?? false };
  if (options.hint) error.hint = options.hint;
  return error;
}

export const gameErrorShape = obj(
  {
    code: oneOf(...CODE_VALUES),
    message: str({ minLength: 1 }),
    retryable: bool(),
    hint: str(),
  },
  { optional: ['hint'] },
);

export { CODE_VALUES };
