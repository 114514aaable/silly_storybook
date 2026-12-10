/**
 * 装载期校验：canon 与 content 分开验。
 *
 * 目的不是“好看”，是让作者的错误在开跑之前就炸：
 * - 引用了不存在的地点 / NPC / 时钟 / 线索 / 节点；
 * - effect 没写 note（= 偷偷改数值）；
 * - 检定只有 onSuccess 没有 onFailure；
 * - 最后一个入口没兜底（玩家会撞进空白）；
 * - 结束场景没有钩子；
 * - talk / use / move 命令缺少可匹配的字段。
 */

import { CONDITION_OPERATORS, validateCondition } from './conditions.mjs';
import { validateEffects } from './effects.mjs';
import { transitionOf } from './scenes.mjs';

export const ACTION_KINDS = ['move', 'talk', 'search', 'use', 'wait', 'custom'];

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isNonEmptyString = (value) => typeof value === 'string' && value.trim() !== '';

function fail(ok, message) {
  if (!ok) throw new Error(message);
}

function collectClueRefs(cond, acc = new Set()) {
  if (!cond) return acc;
  if (Array.isArray(cond)) {
    cond.forEach((item) => collectClueRefs(item, acc));
    return acc;
  }
  if (!isObject(cond)) return acc;
  if (typeof cond.clue === 'string') acc.add(cond.clue);
  if (typeof cond.noClue === 'string') acc.add(cond.noClue);
  for (const key of ['all', 'any']) {
    if (Array.isArray(cond[key])) cond[key].forEach((item) => collectClueRefs(item, acc));
  }
  if (cond.not) collectClueRefs(cond.not, acc);
  return acc;
}

// ------------------------------------------------------------------- canon

function validateEntitySlots(entity, where) {
  if (entity?.slots === undefined) return;
  fail(isObject(entity.slots), `${where}.slots: 必须是对象`);
  for (const [key, slot] of Object.entries(entity.slots)) {
    const at = `${where}.slots.${key}`;
    fail(isObject(slot), `${at}: 必须是对象`);
    fail(isNonEmptyString(slot.label), `${at}.label: 不能为空`);
    fail(['number', 'bool', 'string'].includes(slot.type), `${at}.type: 期望 number / bool / string`);
    if (slot.widget !== undefined) fail(['bar', 'chip', 'square'].includes(slot.widget), `${at}.widget: 期望 bar / chip / square`);
    if (slot.type === 'number') {
      fail(typeof slot.initial === 'number', `${at}.initial: 必须是数字`);
      if (slot.min !== undefined) fail(typeof slot.min === 'number', `${at}.min: 必须是数字`);
      if (slot.max !== undefined) fail(typeof slot.max === 'number', `${at}.max: 必须是数字`);
    }
    if (slot.type === 'bool') fail(typeof slot.initial === 'boolean', `${at}.initial: 必须是布尔值`);
    if (slot.type === 'string') fail(typeof slot.initial === 'string', `${at}.initial: 必须是字符串`);
  }
}

export function validateCanon(canon) {
  fail(isObject(canon), 'canon: 必须是对象');
  fail(isNonEmptyString(canon.id), 'canon.id: 不能为空');
  fail(isNonEmptyString(canon.title), 'canon.title: 不能为空');

  for (const key of ['locations', 'npcs', 'clocks', 'clues']) {
    fail(isObject(canon[key]), `canon.${key}: 必须是对象`);
    fail(Object.keys(canon[key]).length > 0, `canon.${key}: 不能为空`);
  }

  for (const [id, location] of Object.entries(canon.locations)) {
    fail(isNonEmptyString(location?.name), `canon.locations.${id}: 缺少 name`);
  }
  for (const [id, npc] of Object.entries(canon.npcs)) {
    fail(isNonEmptyString(npc?.name), `canon.npcs.${id}: 缺少 name`);
  }
  for (const [id, clock] of Object.entries(canon.clocks)) {
    fail(isNonEmptyString(clock?.name), `canon.clocks.${id}: 缺少 name`);
    fail(Number.isInteger(clock?.max) && clock.max >= 1, `canon.clocks.${id}.max: 必须是 >= 1 的整数`);
  }
  for (const [id, clue] of Object.entries(canon.clues)) {
    fail(id.startsWith('clue.'), `canon.clues.${id}: id 必须以 "clue." 开头`);
    fail(isNonEmptyString(clue?.name), `canon.clues.${id}: 缺少 name`);
  }

  return canon;
}

// ----------------------------------------------------------------- content

function validateLines(value, where) {
  if (value === undefined) return;
  fail(Array.isArray(value), `${where}: 必须是数组`);
  value.forEach((line, index) => fail(isNonEmptyString(line), `${where}[${index}]: 不能为空`));
}

function validateBranch(branch, where, { canon, node, nodeIds }) {
  fail(isObject(branch), `${where}: 必须是对象`);
  if (branch.narration !== undefined) fail(isNonEmptyString(branch.narration), `${where}.narration: 不能为空`);
  validateEffects(branch.effects, `${where}.effects`);
  validateLines(branch.observations, `${where}.observations`);
  validateLines(branch.hooks, `${where}.hooks`);
  validateLines(branch.risks, `${where}.risks`);

  if (branch.location !== undefined) {
    fail(node.locations.includes(branch.location), `${where}.location: 未知地点 ${branch.location}`);
  }
  if (branch.next !== undefined) {
    const transition = transitionOf(branch.next);
    if (transition.op !== 'pop') fail(nodeIds.includes(transition.id), `${where}.next: 未知节点 ${transition.id}`);
  }
  if (branch.npcId !== undefined) {
    fail(Boolean(canon.npcs[branch.npcId]), `${where}.npcId: 未知 NPC ${branch.npcId}`);
  }
  return branch;
}

function validateAction(action, where, { canon, node, nodeIds }) {
  fail(isObject(action), `${where}: 必须是对象`);
  fail(isNonEmptyString(action.id), `${where}.id: 不能为空`);
  fail(ACTION_KINDS.includes(action.kind), `${where}.kind: 期望 ${ACTION_KINDS.join(' / ')}`);
  fail(isNonEmptyString(action.label), `${where}.label: 不能为空`);
  fail(isNonEmptyString(action.narration), `${where}.narration: 不能为空（每个回合都要有 narration）`);

  if (action.at !== undefined) {
    fail(Array.isArray(action.at) && action.at.length > 0, `${where}.at: 必须是非空数组`);
    action.at.forEach((id) => fail(node.locations.includes(id), `${where}.at: 未知地点 ${id}`));
  }
  if (action.when !== undefined) validateCondition(action.when, `${where}.when`);

  validateEffects(action.effects, `${where}.effects`);
  validateLines(action.observations, `${where}.observations`);
  validateLines(action.hooks, `${where}.hooks`);
  validateLines(action.risks, `${where}.risks`);

  // 命令路由要能匹配到行动：talk 需要 npcId，use 需要 target。
  if (action.kind === 'talk') {
    fail(isNonEmptyString(action.npcId), `${where}.npcId: talk 行动必须写 npcId（命令路由要用）`);
    fail(Boolean(canon.npcs[action.npcId]), `${where}.npcId: 未知 NPC ${action.npcId}`);
  }
  if (action.kind === 'use') {
    fail(isNonEmptyString(action.target), `${where}.target: use 行动必须写 target（命令路由要用）`);
  }

  if (action.location !== undefined) {
    fail(node.locations.includes(action.location), `${where}.location: 未知地点 ${action.location}`);
  }
  if (action.next !== undefined) {
    const transition = transitionOf(action.next);
    if (transition.op !== 'pop') fail(nodeIds.includes(transition.id), `${where}.next: 未知节点 ${transition.id}`);
  }

  if (action.activity !== undefined) {
    fail(isObject(action.activity), `${where}.activity: 必须是对象`);
    fail(isNonEmptyString(action.activity.packId), `${where}.activity.packId: 不能为空`);
    if (action.activity.params !== undefined) {
      fail(isObject(action.activity.params), `${where}.activity.params: 必须是对象`);
    }
    if (action.next !== undefined) fail(`${where}: activity 行动不能再写 next`);
    if (action.check !== undefined) fail(`${where}: activity 行动不能再写 check`);
  }

  let branches = [action];
  if (action.check !== undefined) {
    fail(isObject(action.check), `${where}.check: 必须是对象`);
    fail(Number.isInteger(action.check.dc) && action.check.dc >= 1, `${where}.check.dc: 必须是 >= 1 的整数`);
    if (action.check.bonus !== undefined) {
      fail(Number.isInteger(action.check.bonus), `${where}.check.bonus: 必须是整数`);
    }
    if (action.check.bonusFacts !== undefined) {
      fail(Array.isArray(action.check.bonusFacts), `${where}.check.bonusFacts: 必须是数组`);
      action.check.bonusFacts.forEach((fact) => fail(isNonEmptyString(fact), `${where}.check.bonusFacts: 不能为空`));
    }
    fail(isObject(action.onSuccess), `${where}.onSuccess: 有 check 就必须写成功分支`);
    fail(isObject(action.onFailure), `${where}.onFailure: 有 check 就必须写失败分支`);
    branches = [
      validateBranch(action.onSuccess, `${where}.onSuccess`, { canon, node, nodeIds }),
      validateBranch(action.onFailure, `${where}.onFailure`, { canon, node, nodeIds }),
    ];
  }

  const hasVisibleEffect = (item) =>
    (item.effects?.length ?? 0) > 0 ||
    (item.observations?.length ?? 0) > 0 ||
    (item.hooks?.length ?? 0) > 0 ||
    item.location !== undefined ||
    item.next !== undefined ||
    item.activity !== undefined;

  fail(
    hasVisibleEffect(action) || branches.some(hasVisibleEffect),
    `${where}: 这个行动没有任何可见后果（effect / observation / hook / location / next）`,
  );

  return action;
}

function validateNode(nodeId, node, { canon, nodeIds }) {
  const where = `nodes.${nodeId}`;
  fail(isObject(node), `${where}: 必须是对象`);
  fail(node.id === nodeId, `${where}.id: 必须等于键名 "${nodeId}"`);
  fail(isNonEmptyString(node.title), `${where}.title: 不能为空`);

  fail(Array.isArray(node.locations) && node.locations.length > 0, `${where}.locations: 必须是非空数组`);
  node.locations.forEach((id) => fail(Boolean(canon.locations[id]), `${where}.locations: 未知地点 ${id}`));
  fail(new Set(node.locations).size === node.locations.length, `${where}.locations: 不能重复`);

  (node.npcs ?? []).forEach((id) => fail(Boolean(canon.npcs[id]), `${where}.npcs: 未知 NPC ${id}`));

  fail(Array.isArray(node.entries) && node.entries.length > 0, `${where}.entries: 必须是非空数组`);
  node.entries.forEach((entry, index) => {
    const entryWhere = `${where}.entries[${index}]`;
    fail(isObject(entry), `${entryWhere}: 必须是对象`);
    fail(isNonEmptyString(entry.narration), `${entryWhere}.narration: 不能为空`);
    if (entry.when !== undefined) validateCondition(entry.when, `${entryWhere}.when`);
    validateEffects(entry.effects, `${entryWhere}.effects`);
    validateLines(entry.observations, `${entryWhere}.observations`);
    validateLines(entry.hooks, `${entryWhere}.hooks`);
    validateLines(entry.risks, `${entryWhere}.risks`);

    const visible =
      (entry.effects?.length ?? 0) > 0 ||
      (entry.observations?.length ?? 0) > 0 ||
      (entry.hooks?.length ?? 0) > 0;
    fail(visible, `${entryWhere}: 入口没有任何可见内容（effects / observations / hooks）`);
  });

  const catchAll = node.entries[node.entries.length - 1];
  fail(catchAll.when === undefined, `${where}.entries: 最后一个入口必须无 when（兜底），否则玩家可能撞进空白`);

  if (node.end === true) {
    fail((catchAll.hooks?.length ?? 0) > 0, `${where}: 结束场景必须有钩子（docs/06 §4 规矩 3）`);
  }

  if (node.idle !== undefined) {
    fail(isObject(node.idle), `${where}.idle: 必须是对象`);
    fail(isNonEmptyString(node.idle.narration), `${where}.idle.narration: 不能为空`);
    validateEffects(node.idle.effects, `${where}.idle.effects`);
  }

  validateLines(node.ambient, `${where}.ambient`);

  const actions = node.actions ?? [];
  fail(Array.isArray(actions), `${where}.actions: 必须是数组`);
  fail(node.end === true || actions.length > 0, `${where}.actions: 非结束场景必须有行动`);

  const actionIds = new Set();
  actions.forEach((action, index) => {
    validateAction(action, `${where}.actions[${index}]`, { canon, node, nodeIds });
    fail(!actionIds.has(action.id), `${where}.actions: 重复的行动 id "${action.id}"`);
    actionIds.add(action.id);
  });

  return node;
}

/**
 * 装载一份内容包：校验通过原样返回（方便链式）。
 */
export function validateContent(content, canon) {
  fail(isObject(content), 'content: 必须是对象');
  fail(isNonEmptyString(content.id), 'content.id: 不能为空');
  fail(isNonEmptyString(content.title), 'content.title: 不能为空');
  fail(isNonEmptyString(content.start), 'content.start: 不能为空');
  fail(isObject(content.nodes) && Object.keys(content.nodes).length > 0, 'content.nodes: 不能为空');
  fail(content.canonId === canon.id, `content.canonId: 与 canon.id 不一致（${content.canonId} ≠ ${canon.id}）`);

  const nodeIds = Object.keys(content.nodes);
  fail(nodeIds.includes(content.start), `content.start: 未知节点 ${content.start}`);

  for (const [nodeId, node] of Object.entries(content.nodes)) {
    validateNode(nodeId, node, { canon, nodeIds });
  }

  const declaredClues = new Set(Object.keys(canon.clues));
  for (const [nodeId, node] of Object.entries(content.nodes)) {
    const seen = new Set();
    for (const entry of node.entries) collectClueRefs(entry.when, seen);
    for (const action of node.actions) {
      collectClueRefs(action.when, seen);
      for (const effect of [
        ...(action.effects ?? []),
        ...(action.onSuccess?.effects ?? []),
        ...(action.onFailure?.effects ?? []),
      ]) {
        if (effect.op === 'clue.reveal') seen.add(effect.id);
      }
    }
    for (const clueId of seen) {
      fail(declaredClues.has(clueId), `nodes.${nodeId}: 引用了未声明的线索 ${clueId}`);
    }
  }

  return content;
}

export { CONDITION_OPERATORS };
