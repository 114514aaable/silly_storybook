/**
 * 上下文车道：不同层级的 AI 拿不同的前缀。
 *
 *   弱 AI（weak）    共用 lane.shared，一次预热全员命中
 *   中 / 强 AI      各自 lane.unit.<id>，记忆互不可见
 *
 * 顺序固定：persona → knowledge → memory → scene → input
 * （越稳定越靠前，memory 增长只影响尾部）
 */

export const LANE_ORDER = ['persona', 'knowledge', 'memory', 'scene', 'input'];

export function resolveLane(actor = {}) {
  const tier = actor.tier ?? 'weak';
  if (tier === 'weak') return 'lane.shared';
  return `lane.unit.${actor.id}`;
}

export function hashText(text) {
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(index)) >>> 0;
  }
  return hash.toString(16);
}

/**
 * @param {{ persona?: string, knowledge?: string, memory?: string, scene?: string, input?: string }} sections
 */
export function buildLane(sections = {}) {
  const parts = [];
  for (const name of LANE_ORDER) {
    const text = sections[name];
    if (typeof text === 'string' && text.trim() !== '') {
      parts.push({ name, text, hash: hashText(text) });
    }
  }

  const stable = parts.filter((part) => part.name !== 'memory' && part.name !== 'input');
  const volatile = parts.filter((part) => part.name === 'memory' || part.name === 'input');

  return {
    parts,
    stableHash: hashText(stable.map((part) => part.text).join('\n')),
    fullHash: hashText(parts.map((part) => part.text).join('\n')),
    text: parts.map((part) => part.text).join('\n'),
    volatile,
  };
}

/** 车道前缀是否还能命中缓存：稳定部分没变就行。 */
export function prefixHit(previous, current) {
  if (!previous) return { hit: false, reason: 'first-call' };
  if (previous.stableHash === current.stableHash) return { hit: true, reason: 'stable' };
  return { hit: false, reason: 'stable-changed' };
}
