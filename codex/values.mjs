/**
 * 世界数值：档位定义、裁决映射、判定参数——全部来自世界书。
 *
 * 引擎不认识"远大于"，只按世界给的 bands 分类。
 * 世界不写 bands 时用默认值（仍然只是默认，不是硬编码规则）。
 */

export const DEFAULT_BANDS = Object.freeze([
  { id: 'beyond', min: 1000, label: '超出理解', verdict: 'auto-success' },
  { id: 'far-above', min: 5, label: '远大于', verdict: 'auto-success' },
  { id: 'above', min: 1.1, label: '大于', verdict: 'check' },
  { id: 'parity', min: 0.9, label: '相持', verdict: 'check' },
  { id: 'below', min: 0.5, label: '略差', verdict: 'check' },
  { id: 'far-below', min: 0, label: '远小于', verdict: 'fail' },
]);

export const COMPARISON_KINDS = Object.freeze(['linear', 'log', 'ordinal']);

/**
 * 世界的"怎么比"：把两个值换算成同一把分数尺。
 *   linear   分数 = a / b        （牛顿、米）
 *   log      分数 = a - b        （分贝、pH、震级；差值本身就是量级差）
 *   ordinal  分数 = 档位下标差    （练气/筑基/金丹）
 */
export function measure({ kind = 'linear', a = 0, b = 0, order = [] } = {}) {
  if (kind === 'linear') {
    return { kind, score: b === 0 ? Infinity : a / b };
  }
  if (kind === 'log') {
    return { kind, score: a - b };
  }
  if (kind === 'ordinal') {
    const from = order.indexOf(a);
    const to = order.indexOf(b);
    if (from < 0 || to < 0) throw new Error(`ordinal 比较需要 order 包含双方：${a} / ${b}`);
    return { kind, score: from - to };
  }
  throw new Error(`未知比较方式：${kind}`);
}

export function loadValues(world = {}) {
  const raw = world.values ?? {};
  const bands = Array.isArray(raw.bands) && raw.bands.length > 0
    ? raw.bands
        .map((band, index) => {
          if (typeof band.label !== 'string' || band.label === '') {
            throw new Error(`values.bands[${index}].label: 不能为空`);
          }
          if (typeof band.min !== 'number') {
            throw new Error(`values.bands[${index}].min: 必须是数字`);
          }
          if (!['auto-success', 'check', 'fail'].includes(band.verdict)) {
            throw new Error(`values.bands[${index}].verdict: 期望 auto-success / check / fail`);
          }
          return { id: band.id ?? `band-${index}`, min: band.min, label: band.label, verdict: band.verdict };
        })
        .sort((a, b) => b.min - a.min)
    : DEFAULT_BANDS.map((band) => ({ ...band }));

  const scales = {};
  for (const [id, scale] of Object.entries(raw.scales ?? {})) {
    const kind = scale.comparison ?? 'linear';
    if (!COMPARISON_KINDS.includes(kind)) {
      throw new Error(`values.scales.${id}.comparison: 期望 ${COMPARISON_KINDS.join(" / ")}`);
    }
    scales[id] = { ...scale, comparison: kind };
  }

  return {
    bands,
    scales,
    resolution: raw.resolution ?? {},
  };
}

/** 比例 → 世界定义的档位（取第一个 min <= ratio 的档）。 */
export function classifyRatio(ratio, bands = DEFAULT_BANDS) {
  for (const band of bands) {
    if (ratio >= band.min) return band;
  }
  return bands[bands.length - 1];
}
