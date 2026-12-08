/**
 * 确定性规则：检定、修正、时钟上限。
 *
 * 借 RPG 内核的「rules 不碰宿主」：这里只做纯计算，写操作仍然只在 runtime。
 * AI 最多提议“这里可以做个 DC 12 的检定”，骰子只能在这里掷（AGENTS.md §3）。
 */

import { rollCheck } from './rng.mjs';

export function createRules({ canon }) {
  return {
    canon,

    /** 修正 = 显式 bonus + 每个满足的 bonusFact +2。 */
    bonusFor(check, state) {
      let bonus = check.bonus ?? 0;
      for (const fact of check.bonusFacts ?? []) {
        if (state.facts[fact] === true) bonus += 2;
      }
      return bonus;
    },

    roll(rng, check, state) {
      return rollCheck(rng, { dc: check.dc, bonus: this.bonusFor(check, state) });
    },

    clockMax(clockId) {
      const clock = canon.clocks[clockId];
      if (!clock) throw new Error(`canon 里没有时钟 ${clockId}`);
      return clock.max;
    },
  };
}
