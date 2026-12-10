/**
 * 判定器模块：按世界书声明的 resolution 求值。
 *
 * 引擎不认识单位；单位只是世界书里的字符串。
 * 修正（buff / 装备 / 状态）通过 modifiers 传入，判定器只负责算：
 *   add        加值
 *   multiply   倍率
 *   advantage  优势（掷两次取高）
 *   disadvantage 劣势（掷两次取低）
 */

export const RESOLUTION_CAPABILITY = 'resolution';

const MODIFIER_KINDS = new Set(['add', 'multiply', 'advantage', 'disadvantage']);

function applyModifiers(capability, modifiers = []) {
  let adds = 0;
  let multiply = 1;
  let advantage = 0;

  for (const modifier of modifiers) {
    if (!MODIFIER_KINDS.has(modifier.kind)) {
      throw new Error(`未知修正类型：${modifier.kind}（来自 ${modifier.source ?? '?'}）`);
    }
    if (modifier.kind === 'add') adds += Number(modifier.value ?? 0);
    if (modifier.kind === 'multiply') multiply *= Number(modifier.value ?? 1);
    if (modifier.kind === 'advantage') advantage += 1;
    if (modifier.kind === 'disadvantage') advantage -= 1;
  }

  return { value: (capability + adds) * multiply, adds, multiply, advantage };
}

export function createResolution(mechanics = {}) {
  const config = mechanics.resolution ?? {};
  const roll = config.roll ?? { dice: 'd10', luck: [0.2, 1.8] };
  const modes = config.modes ?? { ratio: { autoAt: 10, checkAt: 0.5 } };
  const [luckMin, luckMax] = roll.luck ?? [0.2, 1.8];
  const faces = numberFromDice(roll.dice ?? 'd10');

  function luckOf(rollValue) {
    const clamped = Math.max(1, Math.min(faces, rollValue));
    return luckMin + ((luckMax - luckMin) * (clamped - 1)) / Math.max(1, faces - 1);
  }

  function pickRoll(rollValues, advantage) {
    const values = (rollValues ?? []).filter((value) => Number.isFinite(value));
    if (values.length === 0) return Math.ceil(faces / 2);
    if (advantage > 0) return Math.max(...values);
    if (advantage < 0) return Math.min(...values);
    return values[0];
  }

  /**
   * @param {{
   *   mode?: 'ratio'|'difference'|'tier',
   *   capability?: number,
   *   target?: number,
   *   rollValue?: number,
   *   rollValues?: number[],
   *   modifiers?: object[],
   *   order?: string[],
   * }} input
   */
  function evaluate(input = {}) {
    const {
      mode = 'ratio',
      capability = 0,
      target = 0,
      rollValues = [],
      modifiers = [],
      order = [],
    } = input;

    const applied = applyModifiers(capability, modifiers);
    const rolls = rollValues.length > 0 ? rollValues : input.rollValue !== undefined ? [input.rollValue] : [];
    const rollValue = pickRoll(rolls, applied.advantage);
    const luck = luckOf(rollValue);
    const meta = { modifiers, applied, rollValue, luck };

    if (mode === 'tier') {
      const from = order.indexOf(capability);
      const to = order.indexOf(target);
      if (from < 0 || to < 0) {
        throw new Error(`tier 比较需要 order 包含双方：capability=${capability} target=${target}`);
      }
      if (from > to) return { mode, success: true, auto: true, delta: from - to, ...meta };
      if (from < to) return { mode, success: false, auto: true, delta: from - to, ...meta };
      return { mode, success: luck >= 1, auto: false, delta: 0, ...meta };
    }

    if (mode === 'difference') {
      const margin = applied.value - target;
      const success = margin + (luck - 1) * Math.abs(target || 1) >= 0;
      return { mode, success, auto: margin >= 10, margin, ...meta };
    }

    const effective = applied.value * luck;
    const ratio = target === 0 ? Infinity : applied.value / target;
    const rule = modes.ratio ?? { autoAt: 10, checkAt: 0.5 };
    return {
      mode: 'ratio',
      effective,
      target,
      success: effective >= target,
      auto: ratio >= (rule.autoAt ?? 10),
      hopeless: ratio < (rule.checkAt ?? 0.5),
      ratio,
      ...meta,
    };
  }

  return { evaluate, faces, luckOf, applyModifiers };
}

function numberFromDice(dice) {
  const match = /^d(\d+)$/.exec(String(dice).trim());
  return match ? Number.parseInt(match[1], 10) : 10;
}
