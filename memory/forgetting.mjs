/**
 * 遗忘机制：记忆不是无限增长的。
 *
 * 每条记忆带 importance（0–10）与 turn；保留分数 = importance × 0.5^(年龄 / halfLife)。
 * 强 AI 容量大、半衰期长；中 AI 小一些；弱 AI 几乎不留。
 *
 * 纯函数：clock 由调用方传 turn，不读 Date.now，保证可回放。
 */

export const TIER_PROFILES = Object.freeze({
  weak: { capacity: 8, halfLife: 3, minScore: 0.6 },
  mid: { capacity: 24, halfLife: 8, minScore: 0.3 },
  strong: { capacity: 64, halfLife: 24, minScore: 0.15 },
});

export function retentionScore(entry, { turn, halfLife }) {
  const age = Math.max(0, turn - (entry.turn ?? turn));
  const importance = Number(entry.importance ?? 5);
  return importance * Math.pow(0.5, age / Math.max(1, halfLife));
}

/** 锚点：身份、承诺、关系转折——永远不淘汰。 */
export function isAnchor(entry) {
  return entry.anchor === true || (entry.importance ?? 0) >= 9;
}

/** 被提到 = 记忆强化：刷新时间，减缓衰减。 */
export function touch(entry, turn) {
  return { ...entry, turn, lastAccess: turn };
}

export function profileFor(tier = 'weak') {
  return TIER_PROFILES[tier] ?? TIER_PROFILES.weak;
}

/**
 * @param {object[]} entries { id, text, turn, importance? }
 * @returns {{ kept: object[], forgotten: object[], dropped: number }}
 */
export function applyForgetting(entries, { turn = 0, tier = 'weak', profile = null, summarize = null } = {}) {
  const active = profile ?? profileFor(tier);

  const anchors = entries.filter(isAnchor);
  const candidates = entries.filter((entry) => !isAnchor(entry));

  const scored = candidates.map((entry) => ({
    entry,
    score: retentionScore(entry, { turn, halfLife: active.halfLife }),
  }));

  const ranked = scored
    .filter((item) => item.score >= active.minScore)
    .sort((a, b) => b.score - a.score || (b.entry.turn ?? 0) - (a.entry.turn ?? 0));

  const kept = [...anchors, ...ranked.slice(0, active.capacity).map((item) => item.entry)];
  const keptSet = new Set(kept);

  const forgotten = scored
    .filter((item) => !keptSet.has(item.entry))
    .map((item) => ({ ...item.entry, score: Number(item.score.toFixed(3)) }));

  return {
    kept,
    forgotten,
    summary: summarize && forgotten.length > 0 ? summarize(forgotten) : null,
    dropped: entries.length - kept.length,
  };
}
