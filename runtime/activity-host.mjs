/**
 * ActivityHost：把活动包接进叙事运行时。
 *
 * 职责很小：
 *   - 管"当前有没有活动"（state.activity）
 *   - 活动推进时把 effects 交回给叙事层统一应用
 *   - 存档/读档时从 state.activity.data 里恢复
 */

import { createActivity } from './activity.mjs';
import { EFFECT_OPS } from '../contracts/effect.mjs';

export class ActivityHost {
  constructor({ packs = [], state, roll, applyEffects }) {
    this.packs = new Map(packs.map((pack) => [pack.id, pack]));
    this.state = state;
    this.roll = roll;
    this.applyEffects = applyEffects;
    this.instance = null;
  }

  get active() {
    return Boolean(this.state.activity);
  }

  get view() {
    if (!this.instance) return null;
    return this.instance.view();
  }

  #ensure() {
    if (this.instance || !this.state.activity) return this.instance;

    const pack = this.packs.get(this.state.activity.packId);
    if (!pack) throw new Error(`没有活动包：${this.state.activity.packId}`);

    this.instance = createActivity(pack, {
      params: this.state.activity.params ?? {},
      roll: this.roll,
      allowedOps: EFFECT_OPS,
    });
    this.instance.restore(this.state.activity.data);
    return this.instance;
  }

  start(packId, params = {}) {
    const pack = this.packs.get(packId);
    if (!pack) {
      const error = new Error(`没有活动包：${packId}`);
      error.code = 'activity.missing';
      throw error;
    }

    this.instance = createActivity(pack, { params, roll: this.roll, allowedOps: EFFECT_OPS });
    this.state.activity = { packId, params, data: this.instance.snapshot() };
    return this.view;
  }

  step(actionId, params = {}) {
    if (!this.state.activity) {
      const error = new Error('当前没有进行中的活动');
      error.code = 'activity.none';
      throw error;
    }

    const instance = this.#ensure();
    const result = instance.step(actionId, params);
    this.state.activity.data = instance.snapshot();

    const applied = result.effects.length > 0
      ? this.applyEffects(result.effects)
      : { deltas: [], observations: [], risks: [], patches: [] };

    if (result.done) {
      this.state.activity = null;
      this.instance = null;
    }

    return { ...result, applied };
  }

  exit() {
    const wasActive = Boolean(this.state.activity);
    this.state.activity = null;
    this.instance = null;
    return wasActive;
  }
}
