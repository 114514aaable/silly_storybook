/**
 * 效果应用：NarrativeEffect → NarrativeState。
 *
 * 借 RPG 内核的「唯一写入口」：内容/场景只声明 effect，只有这里能动状态。
 * 两条结构约束（不是自觉）：
 *   - 每个 effect 必须带 note，否则装载期就拒绝；
 *   - 每次真实变化都产出 delta(before/after/reason)，UI 印得出来。
 */

import { EFFECT_OPS } from '../contracts/effect.mjs';
import { PHASES, advanceStory, describeStory, setStory } from '../contracts/time.mjs';

const CLOCK_OPS = new Set(['clock.advance', 'clock.set']);

function fail(message) {
  throw new Error(message);
}

function requireString(value, where) {
  if (typeof value !== 'string' || value.trim() === '') fail(`${where}: 必须是非空字符串`);
}

function requireInteger(value, where, { min = 0 } = {}) {
  if (!Number.isInteger(value) || value < min) fail(`${where}: 必须是 >= ${min} 的整数，实际 ${value}`);
}

function requireClock(state, key) {
  const clock = state.clocks[key];
  if (!clock) fail(`未知时钟 "${key}"（已声明：${Object.keys(state.clocks).join(', ')}）`);
  return clock;
}

function deltaOf(effect, label, before, after) {
  return { label, before, after, reason: effect.note, op: effect.op };
}

// ------------------------------------------------------------------ 校验

export function validateEffect(effect, where = 'effect') {
  if (!effect || typeof effect !== 'object' || Array.isArray(effect)) {
    fail(`${where}: effect 必须是对象`);
  }
  const op = effect.op;
  if (!EFFECT_OPS.includes(op)) {
    fail(`${where}: 未知 effect.op "${op}"（允许：${EFFECT_OPS.join(', ')}）`);
  }
  if (typeof effect.note !== 'string' || effect.note.trim() === '') {
    fail(`${where}: ${op} 缺少 note —— 每次状态变化都要写玩家能看见的后果（docs/06 §4）`);
  }
  if (CLOCK_OPS.has(op)) requireString(effect.label, `${where}.label（时钟必须有人看得懂的名字）`);

  switch (op) {
    case 'fact.set':
      requireString(effect.key, `${where}.key`);
      if (!['string', 'number', 'boolean'].includes(typeof effect.value)) {
        fail(`${where}.value: 只支持 string / number / boolean`);
      }
      break;
    case 'clock.advance':
      requireString(effect.key, `${where}.key`);
      if (effect.by !== undefined) requireInteger(effect.by, `${where}.by`, { min: 1 });
      break;
    case 'clock.set':
      requireString(effect.key, `${where}.key`);
      requireInteger(effect.value, `${where}.value`, { min: 0 });
      break;
    case 'clue.reveal':
      requireString(effect.id, `${where}.id`);
      if (!effect.id.startsWith('clue.')) fail(`${where}.id: 线索 id 必须以 "clue." 开头（收到 "${effect.id}"）`);
      break;
    case 'relationship.change':
      requireString(effect.actor, `${where}.actor`);
      if (typeof effect.by !== 'number' || !Number.isFinite(effect.by)) fail(`${where}.by: 必须是数字`);
      break;
    case 'knowledge.add':
      requireString(effect.npc, `${where}.npc`);
      requireString(effect.fact, `${where}.fact`);
      break;
    case 'story.advance':
      if (effect.phases !== undefined && (!Number.isInteger(effect.phases) || effect.phases < 1)) {
        fail(`${where}.phases: 故事时间只能向前推进（必须是 >= 1 的整数）`);
      }
      break;
    case 'story.set':
      requireInteger(effect.day, `${where}.day`, { min: 1 });
      if (!PHASES.includes(effect.phase)) fail(`${where}.phase: 期望 ${PHASES.join(' / ')}`);
      break;
    case 'item.add':
    case 'item.consume':
      requireString(effect.id, `${where}.id`);
      if (effect.count !== undefined) requireInteger(effect.count, `${where}.count`, { min: 1 });
      break;
    case 'entity.set':
      requireString(effect.entity, `${where}.entity`);
      requireString(effect.key, `${where}.key`);
      break;
    case 'entity.add':
      requireString(effect.entity, `${where}.entity`);
      requireString(effect.key, `${where}.key`);
      if (typeof effect.by !== 'number' || !Number.isFinite(effect.by)) {
        fail(`${where}.by: 必须是数字`);
      }
      break;
    default:
      fail(`${where}: 未处理的 effect.op ${op}`);
  }

  return effect;
}

export function validateEffects(effects, where = 'effects') {
  if (effects === undefined) return;
  if (!Array.isArray(effects)) fail(`${where}: 必须是数组`);
  effects.forEach((effect, index) => validateEffect(effect, `${where}[${index}]`));
}

// ------------------------------------------------------------------ 应用

function applyOne(state, effect) {
  switch (effect.op) {
    case 'fact.set': {
      const before = state.facts[effect.key];
      state.facts[effect.key] = effect.value;
      return {
        observation: effect.note,
        delta: before === effect.value ? null : deltaOf(effect, effect.label ?? effect.key, before, effect.value),
      };
    }

    case 'clock.advance': {
      const clock = requireClock(state, effect.key);
      const before = clock.value;
      const after = Math.min(clock.max, before + (effect.by ?? 1));
      clock.value = after;
      const delta = after === before ? null : deltaOf(effect, effect.label, before, after);
      const risk = after >= clock.max ? (effect.risk ?? `${effect.label}已经满了。`) : null;
      return { observation: effect.note, delta, risk };
    }

    case 'clock.set': {
      const clock = requireClock(state, effect.key);
      const before = clock.value;
      const after = Math.min(clock.max, effect.value);
      clock.value = after;
      const delta = after === before ? null : deltaOf(effect, effect.label, before, after);
      const risk = after >= clock.max ? (effect.risk ?? `${effect.label}已经满了。`) : null;
      return { observation: effect.note, delta, risk };
    }

    case 'clue.reveal': {
      const already = state.facts[effect.id] === true;
      state.facts[effect.id] = true;
      return {
        observation: effect.note,
        delta: already ? null : deltaOf(effect, effect.label ?? `线索 · ${effect.id}`, '未发现', '已发现'),
      };
    }

    case 'relationship.change': {
      const before = state.relationships[effect.actor] ?? 0;
      const after = before + effect.by;
      state.relationships[effect.actor] = after;
      return {
        observation: effect.note,
        delta: after === before ? null : deltaOf(effect, effect.label ?? `${effect.actor} 的态度`, before, after),
      };
    }

    case 'knowledge.add': {
      const known = state.knowledge[effect.npc] ?? [];
      const already = known.includes(effect.fact);
      if (!already) state.knowledge[effect.npc] = [...known, effect.fact];
      return {
        observation: effect.note,
        delta: already ? null : deltaOf(effect, effect.label ?? `${effect.npc} 知道了 ${effect.fact}`, '未知', effect.fact),
      };
    }

    case 'story.advance': {
      const before = { ...state.time.story };
      const after = advanceStory(before, effect.phases ?? 1);
      state.time.story = after;
      return {
        observation: effect.note,
        delta: {
          label: effect.label ?? '故事时间',
          before: describeStory(before),
          after: describeStory(after),
          reason: effect.note,
          op: effect.op,
        },
      };
    }

    case 'story.set': {
      const before = { ...state.time.story };
      const after = setStory({ day: effect.day, phase: effect.phase });
      state.time.story = after;
      return {
        observation: effect.note,
        delta: {
          label: effect.label ?? '故事时间',
          before: describeStory(before),
          after: describeStory(after),
          reason: effect.note,
          op: effect.op,
        },
      };
    }

    case 'item.add': {
      const before = state.inventory[effect.id] ?? 0;
      state.inventory[effect.id] = before + (effect.count ?? 1);
      return {
        observation: effect.note,
        delta: deltaOf(effect, effect.label ?? effect.id, before, state.inventory[effect.id]),
      };
    }

    case 'item.consume': {
      const before = state.inventory[effect.id] ?? 0;
      state.inventory[effect.id] = Math.max(0, before - (effect.count ?? 1));
      return {
        observation: effect.note,
        delta: deltaOf(effect, effect.label ?? effect.id, before, state.inventory[effect.id]),
      };
    }

    case 'entity.set': {
      const bag = state.entities[effect.entity] ?? (state.entities[effect.entity] = {});
      const before = bag[effect.key];
      bag[effect.key] = effect.value;
      return {
        observation: effect.note,
        delta: before === effect.value ? null : deltaOf(effect, effect.label ?? `${effect.entity}.${effect.key}`, before, effect.value),
      };
    }

    case 'entity.add': {
      const bag = state.entities[effect.entity] ?? (state.entities[effect.entity] = {});
      const before = Number(bag[effect.key] ?? 0);
      const after = before + effect.by;
      bag[effect.key] = after;
      return {
        observation: effect.note,
        delta: before === after ? null : deltaOf(effect, effect.label ?? `${effect.entity}.${effect.key}`, before, after),
      };
    }

    default:
      fail(`未处理的 effect.op ${effect.op}`);
  }
}

/**
 * @returns {{deltas: object[], observations: string[], risks: string[], patches: object[]}}
 */
export function applyNarrativeEffects(state, effects = []) {
  const deltas = [];
  const observations = [];
  const risks = [];
  const patches = [];

  effects.forEach((effect) => {
    validateEffect(effect);
    const result = applyOne(state, effect);
    if (result.observation) observations.push(result.observation);
    if (result.delta) deltas.push(result.delta);
    if (result.risk) risks.push(result.risk);
    if (result.patch) patches.push(result.patch);
  });

  return { deltas, observations, risks, patches };
}

/** 把一条 delta 写成人话，CLI 和 QA 共用。 */
export function describeDelta(delta) {
  const format = (value) => {
    if (value === undefined) return '—';
    if (value === null) return '空';
    if (value === true) return '是';
    if (value === false) return '否';
    return String(value);
  };
  return `${delta.label}：${format(delta.before)} → ${format(delta.after)}`;
}
