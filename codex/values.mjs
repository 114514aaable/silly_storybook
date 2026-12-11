/**
 * 世界数值：标尺、比较方式、档位。
 *
 * 全部来自世界书（codex.values）。引擎只提供基础函数：
 *   measure()        线性 / 对数 / 指数 / 档位
 *   classifyScore()  分数 → 档位
 *   bandsFor()       按标尺取对应档位表
 */

export const COMPARISON_KINDS = Object.freeze(['linear', 'log', 'exp', 'ordinal']);

export const DEFAULT_BANDS = Object.freeze([
  { id: 'beyond', min: 1000, label: '超出理解', verdict: 'auto-success' },
  { id: 'far-above', min: 5, label: '远大于', verdict: 'auto-success' },
  { id: 'above', min: 1.1, label: '大于', verdict: 'check' },
  { id: 'parity', min: 0.9, label: '相持', verdict: 'check' },
  { id: 'below', min: 0.5, label: '略差', verdict: 'check' },
  { id: 'far-below', min: 0, label: '远小于', verdict: 'fail' },
]);

function normalizeBandList(list, where) {
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error(`${where}: 必须是非空数组`);
  }
  return list
    .map((band, index) => {
      if (typeof band.label !== 'string' || band.label === '') throw new Error(`${where}[${index}].label: 不能为空`);
      if (typeof band.min !== 'number') throw new Error(`${where}[${index}].min: 必须是数字`);
      if (!['auto-success', 'check', 'fail'].includes(band.verdict)) {
        throw new Error(`${where}[${index}].verdict: 期望 auto-success / check / fail`);
      }
      return {
        id: band.id ?? `band-${index}`,
        min: band.min,
        label: band.label,
        verdict: band.verdict,
        outcomes: Array.isArray(band.outcomes) ? band.outcomes.map(String) : null,
      };
    })
    .sort((a, b) => b.min - a.min);
}

export function normalizeBands(raw) {
  if (Array.isArray(raw)) return { default: normalizeBandList(raw, 'values.bands') };
  if (raw && typeof raw === 'object') {
    const map = {};
    for (const [scaleId, list] of Object.entries(raw)) {
      map[scaleId] = normalizeBandList(list, `values.bands.${scaleId}`);
    }
    return map;
  }
  return { default: DEFAULT_BANDS.map((band) => ({ ...band })) };
}

/**
 * 两个值 → 同一把分数尺。
 *   linear    比值（牛顿、米）
 *   log       差值（分贝）
 *   exp       指数差（震级、pH）
 *   ordinal   档位下标差
 */
export function measure({ kind = 'linear', a = 0, b = 0, order = [] } = {}) {
  if (kind === 'linear') return { kind, score: b === 0 ? Infinity : a / b };
  if (kind === 'log' || kind === 'exp') return { kind, score: a - b };
  if (kind === 'ordinal') {
    const from = order.indexOf(a);
    const to = order.indexOf(b);
    if (from < 0 || to < 0) throw new Error(`ordinal 比较需要 order 包含双方：${a} / ${b}`);
    return { kind, score: from - to };
  }
  throw new Error(`未知比较方式：${kind}`);
}

export function classifyScore(score, bands = DEFAULT_BANDS) {
  for (const band of bands) {
    if (score >= band.min) return band;
  }
  return bands[bands.length - 1];
}

/** 兼容旧调用：比例就是线性分数。 */
export function classifyRatio(ratio, bands = DEFAULT_BANDS) {
  return classifyScore(ratio, bands);
}

export function loadValues(world = {}) {
  const raw = world.values ?? {};
  const bandsByScale = normalizeBands(raw.bands);

  const scales = {};
  for (const [id, scale] of Object.entries(raw.scales ?? {})) {
    const kind = scale.comparison ?? 'linear';
    if (!COMPARISON_KINDS.includes(kind)) {
      throw new Error(`values.scales.${id}.comparison: 期望 ${COMPARISON_KINDS.join(' / ')}`);
    }
    scales[id] = { ...scale, comparison: kind };
  }

  function bandsFor(scaleId) {
    return bandsByScale[scaleId] ?? bandsByScale.default ?? DEFAULT_BANDS;
  }

  return {
    bands: bandsByScale.default,
    bandsByScale,
    scales,
    resolution: raw.resolution ?? {},
    bandsFor,
    classify(scaleId, score) {
      return classifyScore(score, bandsFor(scaleId));
    },
  };
}

export const DEFAULT_OUTCOMES_BY_VERDICT = Object.freeze({
  'auto-success': ['auto-success', 'success', 'miracle'],
  check: ['success', 'costly-success', 'failure'],
  fail: ['failure', 'disaster'],
});

/**
 * 档位允许的结局集合。
 * 世界可以在 band.outcomes 里覆盖；否则按 verdict 给默认范围。
 * 观察者只能在这个范围里挑，不能自己发明结局类型。
 */
export function allowedOutcomes(band) {
  if (band && Array.isArray(band.outcomes) && band.outcomes.length > 0) return band.outcomes;
  return DEFAULT_OUTCOMES_BY_VERDICT[band?.verdict] ?? ['failure'];
}
