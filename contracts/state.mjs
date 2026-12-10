/**
 * NarrativeState：唯一可变的故事状态。
 *
 * 借 RPG 内核的「Store 只有一个写入口」：工厂在这里，写操作只在 runtime/。
 * 线索用 facts 的 `clue.` 前缀表示，不新增第二个容器（内容只有一份）。
 * 时间拆成 logical（引擎拍）和 story（叙事日历），见 contracts/time.mjs。
 */

import { any, arr, assertValid, bool, literal, num, obj, oneOf, record, str, union } from './schema.mjs';
import { PHASES } from './time.mjs';
import { createTime } from './time.mjs';

export const CLUE_PREFIX = 'clue.';

export const transcriptEntryShape = obj({
  turn: num({ integer: true, min: 0 }),
  tick: num({ integer: true, min: 0 }),
  actor: str({ minLength: 1 }),
  kind: oneOf('open', 'enter', 'action', 'advance', 'reject', 'end'),
  actionId: str({ nullable: true }),
  text: str({ minLength: 1 }),
  meta: any(),
}, { optional: ['meta'] });

const factValue = union(str(), num(), bool());

export const narrativeStateShape = obj({
  protocol: literal(1),
  // 运行时记账字段（附加，不替代 PROJECT.md §6.1 的七个字段）
  version: num({ integer: true, min: 0 }),
  seed: num({ integer: true }),
  rollIndex: num({ integer: true, min: 0 }),
  turn: num({ integer: true, min: 0 }),
  location: str({ nullable: true }),

  time: obj({
    logical: obj({ tick: num({ integer: true, min: 0 }) }),
    story: obj({
      day: num({ integer: true, min: 1 }),
      phase: oneOf(...PHASES),
    }),
  }),

  facts: record(factValue),
  clocks: record(
    obj({
      value: num({ integer: true, min: 0 }),
      max: num({ integer: true, min: 1 }),
    }),
  ),
  factions: record(obj({ stance: num(), resources: num() })),
  knowledge: record(arr(str({ minLength: 1 }))),
  relationships: record(num()),
  visited: arr(str({ minLength: 1 })),
  inventory: record(num()),
  entities: record(any()),
  activity: any({ nullable: true }),
  transcript: arr(transcriptEntryShape),
}, { optional: ['inventory', 'entities', 'activity'] });

export function createNarrativeState({ seed = 1, clockMax = {}, location = null, entities = {} } = {}) {
  const clocks = {};
  for (const [id, max] of Object.entries(clockMax)) {
    clocks[id] = { value: 0, max };
  }

  const state = {
    protocol: 1,
    version: 0,
    seed: seed >>> 0,
    rollIndex: 0,
    turn: 0,
    location,
    time: createTime(),

    facts: {},
    clocks,
    factions: {},
    knowledge: {},
    relationships: {},
    visited: [],
    inventory: {},
    entities,
    activity: null,
    transcript: [],
  };

  assertValid(state, narrativeStateShape, 'NarrativeState');
  return state;
}

export function cloneState(state) {
  return structuredClone(state);
}

export function hasClue(state, clueId) {
  return state.facts[clueId] === true;
}

export function revealedClues(state) {
  return Object.keys(state.facts)
    .filter((key) => key.startsWith(CLUE_PREFIX) && state.facts[key] === true)
    .sort();
}

export function knows(state, npcId, fact) {
  return (state.knowledge[npcId] ?? []).includes(fact);
}
