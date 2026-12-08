/**
 * 确定性骰子。
 *
 * 骰子归引擎，不归 AI（AGENTS.md §3）。种子进 NarrativeState，
 * 所以同一个 seed + 同一串行动 = 同一串结果；测试和以后存档都要这个性质。
 */

export function createRng(seed = 1) {
  let state = seed >>> 0;
  let cursor = 0;

  function nextUint32() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    cursor += 1;
    return (t ^ (t >>> 14)) >>> 0;
  }

  return {
    get seed() {
      return seed >>> 0;
    },
    get cursor() {
      return cursor;
    },
    nextUint32,
    d6() {
      return 1 + (nextUint32() % 6);
    },
    d10() {
      return 1 + (nextUint32() % 10);
    },
  };
}

/**
 * 一个最小检定：d10 + 修正 >= DC。
 * 用 d10 而不是 d20，是因为 v1 的难度区间只有“容易 7 / 一般 8 / 难 9”。
 * @returns {{dc:number, rolled:number, bonus:number, total:number, success:boolean}}
 */
export function rollCheck(rng, { dc, bonus = 0 }) {
  const rolled = rng.d10();
  const total = rolled + bonus;
  return { dc, rolled, bonus, total, success: total >= dc };
}
