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

  return {
    bands,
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
