/**
 * 时间钟表：引擎级的时间源，纯函数 + 状态，不依赖运行时。
 *
 * 世界书用 canon.time 决定模式：
 *   action  只有玩家行动才推进（默认；回合制）
 *   auto    现实时间自动推进（挂机世界也会动）
 *   both    两者都算
 *
 * 暂停：
 *   玩家手动暂停（reason 'user'）
 *   小游戏/活动期间暂停（reason 'activity'），现实花 30 秒、游戏里可以只算 1 拍
 */

export const TIME_MODES = ['action', 'auto', 'both'];

export function normalizeTimeConfig(raw = {}) {
  const mode = TIME_MODES.includes(raw.mode) ? raw.mode : 'action';
  const tickMs = Number.isFinite(raw.tickMs) ? Math.max(500, raw.tickMs) : 60_000;
  const ticksPerAction = Number.isInteger(raw.ticksPerAction) && raw.ticksPerAction >= 1 ? raw.ticksPerAction : 1;
  const activityTicks = Number.isInteger(raw.activityTicks) && raw.activityTicks >= 0 ? raw.activityTicks : 1;
  const autoPauseInActivity = raw.autoPauseInActivity !== false;

  return { mode, tickMs, ticksPerAction, activityTicks, autoPauseInActivity };
}

export function createTimekeeper(config = {}) {
  const cfg = normalizeTimeConfig(config);
  const pausedReasons = new Set();
  let accumulatorMs = 0;

  return {
    config: cfg,

    get paused() {
      return pausedReasons.size > 0;
    },

    pauseReasons() {
      return [...pausedReasons];
    },

    pause(reason = 'user') {
      if (typeof reason !== 'string' || reason === '') throw new Error('pause reason 必须是非空字符串');
      pausedReasons.add(reason);
    },

    resume(reason = 'user') {
      pausedReasons.delete(reason);
    },

    /** 玩家行动：返回应该推进的逻辑拍数（action / both 模式才有）。 */
    onAction() {
      if (cfg.mode === 'auto') return 0;
      return cfg.ticksPerAction;
    },

    /** 现实时间过去 ms：返回应该推进的逻辑拍数（auto / both 模式且未暂停才有）。 */
    onElapsed(ms) {
      if (cfg.mode === 'action') return 0;
      if (!Number.isFinite(ms) || ms <= 0) return 0;

      // 玩家暂停 / 活动暂停都会停住自动时间
      if (pausedReasons.size > 0) return 0;

      accumulatorMs += ms;
      const ticks = Math.floor(accumulatorMs / cfg.tickMs);
      accumulatorMs -= ticks * cfg.tickMs;
      return ticks;
    },

    /** 小游戏/活动开始：暂停自动时间（若配置），返回是否真的暂停了。 */
    beginActivity() {
      if (cfg.mode === 'action') return false;
      if (!cfg.autoPauseInActivity) return false;
      pausedReasons.add('activity');
      return true;
    },

    /** 活动结束：恢复并返回压缩后的逻辑拍数（现实长、游戏短）。 */
    finishActivity() {
      pausedReasons.delete('activity');
      return cfg.activityTicks;
    },

    /** 用于调试/存档：当前未消费的现实毫秒余数。 */
    pendingMs() {
      return accumulatorMs;
    },
  };
}
