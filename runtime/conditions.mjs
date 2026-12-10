/**
 * 条件 DSL：内容节点用它决定“这个行动现在能不能做 / 这一版入口是否适用”。
 *
 * 只读 NarrativeState，不写。条件写错必须尽早炸——
 * 所以 validateCondition 会在装载内容时跑一遍，不等到玩家点了才发现。
 */

export const CONDITION_OPERATORS = [
  'fact',
  'clue',
  'noClue',
  'clockAtLeast',
  'clockBelow',
  'relationshipAtLeast',
  'entityAtLeast',
  'entityEquals',
  'visited',
  'all',
  'any',
  'not',
];

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readClock(state, key, where) {
  const clock = state.clocks[key];
  if (!clock) throw new Error(`${where}: 未知时钟 "${key}"`);
  return clock;
}

export function validateCondition(cond, where = 'when') {
  if (cond === undefined || cond === null) return;
  if (Array.isArray(cond)) {
    cond.forEach((item, index) => validateCondition(item, `${where}[${index}]`));
    return;
  }
  if (!isPlainObject(cond)) throw new Error(`${where}: 条件必须是对象或数组`);

  const keys = Object.keys(cond);
  const operators = keys.filter((key) => CONDITION_OPERATORS.includes(key));
  const unknown = keys.filter((key) => !CONDITION_OPERATORS.includes(key) && key !== 'is');
  if (unknown.length > 0) throw new Error(`${where}: 未知条件字段 ${unknown.join(', ')}`);
  if (operators.length !== 1) {
    throw new Error(
      `${where}: 条件必须恰好包含一个操作符（${CONDITION_OPERATORS.join(' / ')}），实际：${operators.join(', ') || '无'}`,
    );
  }

  const op = operators[0];
  switch (op) {
    case 'fact':
      if (typeof cond.fact !== 'string' || cond.fact === '') throw new Error(`${where}.fact: 必须是非空字符串`);
      if ('is' in cond && !['boolean', 'number', 'string'].includes(typeof cond.is)) {
        throw new Error(`${where}.is: 只支持 boolean / number / string`);
      }
      return;
    case 'clue':
    case 'noClue':
    case 'visited':
      if (typeof cond[op] !== 'string' || cond[op] === '') throw new Error(`${where}.${op}: 必须是非空字符串`);
      return;
    case 'clockAtLeast':
    case 'clockBelow': {
      const spec = cond[op];
      if (!isPlainObject(spec)) throw new Error(`${where}.${op}: 必须是 { key, value }`);
      if (typeof spec.key !== 'string' || spec.key === '') throw new Error(`${where}.${op}.key: 必须是非空字符串`);
      if (!Number.isInteger(spec.value)) throw new Error(`${where}.${op}.value: 必须是整数`);
      return;
    }
    case 'relationshipAtLeast': {
      const spec = cond[op];
      if (!isPlainObject(spec)) throw new Error(`${where}.${op}: 必须是 { actor, value }`);
      if (typeof spec.actor !== 'string' || spec.actor === '') throw new Error(`${where}.${op}.actor: 必须是非空字符串`);
      if (typeof spec.value !== 'number') throw new Error(`${where}.${op}.value: 必须是数字`);
      return;
    }
    case 'entityAtLeast':
    case 'entityEquals': {
      const spec = cond[op];
      if (!isPlainObject(spec)) throw new Error(`${where}.${op}: 必须是 { entity, key, value }`);
      if (typeof spec.entity !== 'string' || spec.entity === '') throw new Error(`${where}.${op}.entity: 必须是非空字符串`);
      if (typeof spec.key !== 'string' || spec.key === '') throw new Error(`${where}.${op}.key: 必须是非空字符串`);
      if (spec.value === undefined) throw new Error(`${where}.${op}.value: 不能为空`);
      return;
    }
    case 'all':
    case 'any':
      if (!Array.isArray(cond[op]) || cond[op].length === 0) throw new Error(`${where}.${op}: 必须是非空数组`);
      validateCondition(cond[op], `${where}.${op}`);
      return;
    case 'not':
      validateCondition(cond.not, `${where}.not`);
      return;
    default:
      throw new Error(`${where}: 未处理的条件操作符 ${op}`);
  }
}

export function testCondition(state, cond, where = 'when') {
  if (cond === undefined || cond === null) return true;

  // 数组 = all，方便内容写成 [{...}, {...}]
  if (Array.isArray(cond)) return cond.every((item, index) => testCondition(state, item, `${where}[${index}]`));

  if (cond.all) return cond.all.every((item, index) => testCondition(state, item, `${where}.all[${index}]`));
  if (cond.any) return cond.any.some((item, index) => testCondition(state, item, `${where}.any[${index}]`));
  if (cond.not) return !testCondition(state, cond.not, `${where}.not`);

  if (cond.fact !== undefined) {
    const value = state.facts[cond.fact];
    if ('is' in cond) return value === cond.is;
    return Boolean(value);
  }
  if (cond.clue !== undefined) return state.facts[cond.clue] === true;
  if (cond.noClue !== undefined) return state.facts[cond.noClue] !== true;
  if (cond.visited !== undefined) return state.visited.includes(cond.visited);

  if (cond.clockAtLeast) {
    return readClock(state, cond.clockAtLeast.key, where).value >= cond.clockAtLeast.value;
  }
  if (cond.clockBelow) {
    return readClock(state, cond.clockBelow.key, where).value < cond.clockBelow.value;
  }
  if (cond.relationshipAtLeast) {
    const { actor, value } = cond.relationshipAtLeast;
    return (state.relationships[actor] ?? 0) >= value;
  }
  if (cond.entityAtLeast) {
    const { entity, key, value } = cond.entityAtLeast;
    return Number(state.entities?.[entity]?.[key] ?? 0) >= value;
  }
  if (cond.entityEquals) {
    const { entity, key, value } = cond.entityEquals;
    return state.entities?.[entity]?.[key] === value;
  }

  throw new Error(`${where}: 未知条件 ${JSON.stringify(cond)}`);
}

/** 条件 DSL 的糖，只给运行时代码用；内容里仍写普通对象（内容是数据，不是代码）。 */
export const when = {
  fact: (key, is) => (is === undefined ? { fact: key } : { fact: key, is }),
  clue: (id) => ({ clue: id }),
  noClue: (id) => ({ noClue: id }),
  clockAtLeast: (key, value) => ({ clockAtLeast: { key, value } }),
  clockBelow: (key, value) => ({ clockBelow: { key, value } }),
  relationshipAtLeast: (actor, value) => ({ relationshipAtLeast: { actor, value } }),
  visited: (nodeId) => ({ visited: nodeId }),
  all: (...items) => ({ all: items.flat() }),
  any: (...items) => ({ any: items.flat() }),
  not: (item) => ({ not: item }),
};
