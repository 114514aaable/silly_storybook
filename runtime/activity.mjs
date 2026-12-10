/**
 * 活动运行时：装载校验 + 实例 + UI 投影。
 *
 * 积木包（数据）和代码包（模块）走同一个接口；这里先实现积木包。
 * 约束：活动只读投影、只产 effects、状态可序列化、随机走注入的 roll。
 */

import { evalExpr, runRule } from './blocks.mjs';

const STATE_TYPES = new Set(['number', 'bool', 'string', 'list', 'map', 'board', 'pieces', 'resources']);

function fail(code, message) {
  const error = new Error(message);
  error.code = code;
  throw error;
}

function collectVars(expr, out = new Set()) {
  if (!expr || typeof expr !== 'object') return out;
  if (Array.isArray(expr)) {
    for (const item of expr) collectVars(item, out);
    return out;
  }
  const keys = Object.keys(expr);
  if (keys.length === 1 && keys[0] === 'var') {
    out.add(String(expr.var).split('.')[0]);
    return out;
  }
  for (const value of Object.values(expr)) collectVars(value, out);
  return out;
}

function checkRect(rect, where) {
  if (!Array.isArray(rect) || rect.length !== 4 || rect.some((value) => typeof value !== 'number')) {
    fail('activity.bad_ui', `${where} 的 rect 必须是 [x, y, w, h]`);
  }
}

/**
 * 装载期校验：开书就炸，不留到运行时。
 * @param {object} pack
 * @param {{ allowedOps?: string[] }} [options]
 */
export function validateActivity(pack, options = {}) {
  if (!pack || typeof pack !== 'object') fail('activity.bad', '活动包必须是对象');
  if (!pack.id) fail('activity.bad', '活动包缺少 id');
  if (!pack.state || typeof pack.state !== 'object') fail('activity.bad', `${pack.id} 缺少 state`);

  const stateKeys = new Set(Object.keys(pack.state));
  for (const [key, slot] of Object.entries(pack.state)) {
    if (!STATE_TYPES.has(slot.type)) fail('activity.bad_state', `${pack.id}.${key} 的类型非法：${slot.type}`);
    if (slot.type === 'number' && typeof slot.init !== 'number') fail('activity.bad_state', `${pack.id}.${key} 需要 number init`);
    if (slot.type === 'bool' && typeof slot.init !== 'boolean') fail('activity.bad_state', `${pack.id}.${key} 需要 bool init`);
    if (slot.type === 'list' && !Array.isArray(slot.init)) fail('activity.bad_state', `${pack.id}.${key} 需要 array init`);
  }

  const ruleIds = new Set((pack.rules ?? []).map((rule) => rule.id));
  for (const rule of pack.rules ?? []) {
    if (!rule.id) fail('activity.bad_rule', `${pack.id} 有规则缺 id`);
    for (const step of rule.steps ?? []) {
      for (const variable of collectVars(step.when)) {
        if (!stateKeys.has(variable)) fail('activity.bad_var', `${rule.id} 用了未声明的槽：${variable}`);
      }
      for (const effect of step.then ?? []) {
        if (effect.set) {
          const variable = String(effect.set.var).split('.')[0];
          if (!stateKeys.has(variable)) fail('activity.bad_var', `${rule.id} 写了未声明的槽：${variable}`);
        }
        if (effect.push && !stateKeys.has(String(effect.push.list).split('.')[0])) {
          fail('activity.bad_var', `${rule.id} push 到未声明的槽：${effect.push.list}`);
        }
        if (effect.effect?.op && Array.isArray(options.allowedOps) && !options.allowedOps.includes(effect.effect.op)) {
          fail('activity.bad_op', `${rule.id} 产出了没有模块提供的 op：${effect.effect.op}`);
        }
      }
    }
  }

  for (const action of pack.actions ?? []) {
    if (!action.id || !action.resolve) fail('activity.bad_action', `${pack.id} 的动作缺 id 或 resolve`);
    if (!ruleIds.has(action.resolve)) fail('activity.bad_action', `${pack.id}.${action.id} 指向不存在的规则：${action.resolve}`);
    for (const variable of collectVars(action.when)) {
      if (!stateKeys.has(variable)) fail('activity.bad_var', `${action.id} 的 when 用了未声明的槽：${variable}`);
    }
  }

  const ui = pack.ui ?? {};
  for (const slot of ui.slots ?? []) {
    checkRect(slot.rect, `槽位 ${slot.id}`);
    if (slot.holds?.list && !stateKeys.has(slot.holds.list)) fail('activity.bad_ui', `槽位 ${slot.id} 绑定了未声明的列表：${slot.holds.list}`);
    if (slot.holds?.var && !stateKeys.has(slot.holds.var)) fail('activity.bad_ui', `槽位 ${slot.id} 绑定了未声明的槽：${slot.holds.var}`);
  }
  const actionIds = new Set((pack.actions ?? []).map((action) => action.id));
  for (const button of ui.buttons ?? []) {
    checkRect(button.rect, `按键 ${button.id}`);
    if (!actionIds.has(button.action)) fail('activity.bad_ui', `按键 ${button.id} 指向不存在的动作：${button.action}`);
  }
  for (const image of ui.images ?? []) checkRect(image.rect, `图像 ${image.id}`);

  return pack;
}

/** 把一个积木包装成可运行的实例。 */
export function createActivity(pack, options = {}) {
  const { params = {}, roll = () => 1, allowedOps, inputs = {} } = options;
  validateActivity(pack, { allowedOps });

  const state = structuredClone(pack.state);
  for (const [key, slot] of Object.entries(state)) state[key] = slot.init;

  const selected = new Set();
  const view = { size: pack.ui?.size ?? { width: 640, height: 400 } };

  function runEffects(effects) {
    const ctx = { state, params, effects: [], observations: [], hooks: [], done: false, result: null };
    for (const effect of effects ?? []) runRule({ steps: [{ then: [effect] }] }, ctx);
    return ctx;
  }

  if (Array.isArray(pack.setup)) runEffects(pack.setup);

  return {
    id: pack.id,
    inputs,

    actions() {
      const ctx = { state, params, roll, effects: [], observations: [], hooks: [], done: false, result: null };
      return (pack.actions ?? []).map((action) => ({
        id: action.id,
        label: action.label ?? action.id,
        enabled: action.when === undefined ? true : Boolean(evalExpr(action.when, ctx)),
      }));
    },

    snapshot() {
      return structuredClone(state);
    },

    restore(data) {
      Object.assign(state, structuredClone(data));
    },

    select(slotId) {
      if (selected.has(slotId)) selected.delete(slotId);
      else selected.add(slotId);
      return [...selected];
    },

    step(actionId, actionParams = {}) {
      const action = (pack.actions ?? []).find((item) => item.id === actionId);
      if (!action) fail('activity.unknown_action', `没有这个动作：${actionId}`);
      if (action.when !== undefined) {
        const gate = { state, params: actionParams, roll, effects: [], observations: [], hooks: [], done: false, result: null };
        if (!evalExpr(action.when, gate)) fail('activity.unavailable', `动作不可用：${actionId}`);
      }

      const rule = (pack.rules ?? []).find((item) => item.id === action.resolve);
      const ctx = { state, params: actionParams, roll, effects: [], observations: [], hooks: [], rolls: [], done: false, result: null };
      runRule(rule, ctx);

      return {
        state,
        effects: ctx.effects,
        observations: ctx.observations,
        hooks: ctx.hooks,
        rolls: ctx.rolls,
        done: ctx.done,
        result: ctx.result,
      };
    },

    view() {
      const slots = (pack.ui?.slots ?? []).map((slot) => {
        let value;
        if (slot.holds?.list) value = state[slot.holds.list]?.[slot.holds.index ?? 0];
        else if (slot.holds?.var) value = state[slot.holds.var];

        const itemId = value && typeof value === 'object' ? value.id ?? null : value ?? null;
        const count = value && typeof value === 'object' ? Number(value.count ?? 1) : value ? 1 : 0;

        return {
          id: slot.id,
          rect: slot.rect,
          itemId,
          count,
          label: slot.label ?? null,
          selected: selected.has(slot.id),
        };
      });

      const available = new Map(this.actions().map((action) => [action.id, action]));
      const buttons = (pack.ui?.buttons ?? []).map((button) => ({
        id: button.id,
        rect: button.rect,
        icon: button.icon ?? null,
        label: button.label ?? button.action,
        action: button.action,
        enabled: available.get(button.action)?.enabled ?? false,
      }));

      const ctx = { state, params: {}, roll, effects: [], observations: [], hooks: [], done: false, result: null };
      const images = (pack.ui?.images ?? []).map((image) => {
        const resolved = image.state ? Object.fromEntries(
          Object.entries(image.state).map(([key, expr]) => [key, evalExpr(expr, ctx)]),
        ) : {};
        return { id: image.id, rect: image.rect, src: image.src ?? null, state: resolved };
      });

      return { ...view, slots, buttons, images, selected: [...selected] };
    },
  };
}
