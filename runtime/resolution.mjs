/**
 * 判定器模块：按世界书声明的 resolution 求值。
 *
 * 引擎不认识单位；单位只是世界书里的字符串。
 * 三种比较方式：ratio（倍率）/ difference（差值）/ tier（档位）。
 */

export const RESOLUTION_CAPABILITY = 'resolution';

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

  function evaluate({ mode = 'ratio', capability = 0, target = 0, rollValue = Math.ceil(faces / 2), order = [] }) {
    const luck = luckOf(rollValue);

    if (mode === 'tier') {
      const from = order.indexOf(capability);
      const to = order.indexOf(target);
      if (from < 0 || to < 0) {
        throw new Error(`tier 比较需要 order 包含双方：capability=${capability} target=${target}`);
      }
      if (from > to) return { mode, success: true, auto: true, delta: from - to, luck };
      if (from < to) return { mode, success: false, auto: true, delta: from - to, luck };
      const success = luck >= 1;
      return { mode, success, auto: false, delta: 0, luck };
    }

    if (mode === 'difference') {
      const margin = capability - target;
      const success = margin + (luck - 1) * Math.abs(target || 1) >= 0;
      return { mode, success, auto: margin >= 10, margin, luck };
    }

    // ratio（默认）
    const effective = capability * luck;
    const success = effective >= target;
    const ratio = target === 0 ? Infinity : capability / target;
    const rule = modes.ratio ?? { autoAt: 10, checkAt: 0.5 };
    const auto = ratio >= (rule.autoAt ?? 10);
    const hopeless = ratio < (rule.checkAt ?? 0.5);
    return { mode: 'ratio', effective, success, auto, hopeless, ratio, luck };
  }

  return { evaluate, faces, luckOf };
}

function numberFromDice(dice) {
  const match = /^d(\d+)$/.exec(String(dice).trim());
  return match ? Number.parseInt(match[1], 10) : 10;
}
