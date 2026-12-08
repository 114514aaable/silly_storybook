/**
 * Result 形状：命令之外的失败（存档 / 读档 / 装配）用它。
 *
 * - 回合本身用 Outcome：被拒时带 `error`（见 contracts/outcome.mjs）；
 * - 回合之外的一次性操作（save / load / list）用 Result<T, GameError>。
 *
 * 两者都能被机器判断，不靠中文文案。
 */

import { gameErrorShape } from './errors.mjs';
import { literal, obj, union } from './schema.mjs';

export function ok(value) {
  return { ok: true, value };
}

export function err(error) {
  return { ok: false, error };
}

export function isOk(result) {
  return result?.ok === true;
}

export function unwrap(result) {
  if (!isOk(result)) {
    throw new Error(`${result?.error?.code ?? 'unknown'}: ${result?.error?.message ?? '未知错误'}`);
  }
  return result.value;
}

export function resultShape(valueShape) {
  return union(
    obj({ ok: literal(true), value: valueShape }),
    obj({ ok: literal(false), error: gameErrorShape }),
  );
}
