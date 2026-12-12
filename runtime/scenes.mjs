/**
 * 场景层：注册表 + 场景栈 + ScenePacket 构造。
 *
 * 借 RPG 内核的两点：
 * - 场景是数据（注册表），不是代码分支；
 * - 场景切换是栈操作（push / replace / pop），由 runtime 执行，内容只表达意图。
 *
 * 这里不写状态，只读 NarrativeState。
 */

import { assertValid } from '../contracts/schema.mjs';
import { scenePacketShape } from '../contracts/packet.mjs';
import { testCondition } from './conditions.mjs';

export class SceneRegistry {
  constructor(nodes) {
    this.nodes = nodes;
  }

  has(nodeId) {
    return Boolean(this.nodes[nodeId]);
  }

  get(nodeId) {
    const node = this.nodes[nodeId];
    if (!node) throw new Error(`未知场景节点：${nodeId}`);
    return node;
  }

  ids() {
    return Object.keys(this.nodes);
  }
}

export class SceneStack {
  #frames;

  constructor(ids = []) {
    this.#frames = Array.isArray(ids) ? [...ids] : [];
  }

  static from(ids) {
    return new SceneStack(ids);
  }

  get size() {
    return this.#frames.length;
  }

  /** 栈顶 = “压栈之前所在的场景”；当前场景由 StoryRuntime.sceneId 持有。 */
  get top() {
    return this.#frames[this.#frames.length - 1];
  }

  get frames() {
    return [...this.#frames];
  }

  push(nodeId) {
    this.#frames.push(nodeId);
    return this.top;
  }

  replace(nodeId) {
    this.#frames[this.#frames.length - 1] = nodeId;
    return this.top;
  }

  pop() {
    if (this.#frames.length === 0) throw new Error('场景栈是空的，不能再 pop');
    this.#frames.pop();
    return this.top;
  }

  toJSON() {
    return [...this.#frames];
  }
}

export function isActionAvailable(node, action, state) {
  if (action.at && !action.at.includes(state.location)) return false;
  if (action.when && !testCondition(state, action.when, `action(${action.id}).when`)) return false;
  return true;
}

export function availableActions(node, state) {
  return node.actions.filter((action) => isActionAvailable(node, action, state));
}

export function pickEntry(node, state) {
  const entry = node.entries.find(
    (candidate) => candidate.when === undefined || testCondition(state, candidate.when, `${node.id}.entry.when`),
  );
  if (!entry) throw new Error(`场景 ${node.id} 没有可用的入口`);
  return entry;
}

/** 场景切换意图：字符串 = replace；对象 = push / replace / pop。 */
export function transitionOf(source) {
  if (source === undefined || source === null) return null;
  if (typeof source === 'string') return { op: 'replace', id: source };
  const { op = 'replace', id } = source;
  if (!['push', 'replace', 'pop'].includes(op)) {
    throw new Error(`未知的场景切换操作：${op}`);
  }
  if (op !== 'pop' && (typeof id !== 'string' || id === '')) {
    throw new Error(`场景切换 ${op} 需要一个目标节点 id`);
  }
  return { op, id };
}

export function buildScenePacket({ node, state, canon }) {
  const locationId = state.location ?? node.locations[0];
  if (!node.locations.includes(locationId)) {
    throw new Error(`场景 ${node.id} 没有地点 ${locationId}`);
  }

  const zones = node.locations.map((id) => {
    const location = canon.locations[id];
    if (!location) throw new Error(`场景 ${node.id} 引用了未知地点 ${id}`);
    const zone = { id, name: location.name };
    if (location.description) zone.description = location.description;
    return zone;
  });

  const exits = node.locations
    .filter((id) => id !== locationId)
    .map((id) => ({ to: id, label: `前往${canon.locations[id].name}`, locked: false }));

  const location = canon.locations[locationId];
  const anchorMap = new Map((location.anchors ?? []).map((anchor) => [anchor.id, anchor]));

  const hash = (text) => {
    let value = 0;
    for (let index = 0; index < text.length; index += 1) value = (value * 31 + text.charCodeAt(index)) >>> 0;
    return value;
  };

  const clamp01 = (value) => Math.max(0.08, Math.min(0.92, value));

  // 锚点 + 关系 → 坐标；抖动角度由 id 决定，保证可回放
  const resolvePlacement = (placement = {}, seed = '') => {
    const anchor = placement.anchor ? anchorMap.get(placement.anchor) : null;
    if (!anchor) {
      return typeof placement.x === 'number' && typeof placement.y === 'number'
        ? { x: placement.x, y: placement.y }
        : { x: 0.5, y: 0.5 };
    }

    const relation = placement.relation ?? 'near';
    const angle = (hash(anchor.id + seed) % 360) * (Math.PI / 180);
    const radius = { at: 0, near: 0.09, behind: 0.06, 'left-of': 0.12, 'right-of': 0.12 }[relation] ?? 0.08;

    let dx = Math.cos(angle) * radius;
    let dy = Math.sin(angle) * radius;
    if (relation === 'left-of') { dx = -radius; dy = 0; }
    if (relation === 'right-of') { dx = radius; dy = 0; }
    if (relation === 'behind') { dy = -radius; }

    return { x: clamp01(anchor.x + dx), y: clamp01(anchor.y + dy) };
  };

  const entities = (node.npcs ?? [])
    .filter((id) => Boolean(canon.npcs[id]))
    .map((id) => {
      const npc = canon.npcs[id];
      const entity = { id, name: npc.name, kind: 'npc' };

      if (npc.detail) entity.detail = npc.detail;
      Object.assign(entity, resolvePlacement(npc.placement ?? {}, id));
      if (typeof npc.placement?.certainty === 'number') entity.certainty = npc.placement.certainty;

      return entity;
    });

  const anchors = (location.anchors ?? []).map((anchor) => ({
    id: anchor.id,
    name: anchor.name,
    kind: 'object',
    role: 'anchor',
    x: anchor.x,
    y: anchor.y,
  }));

  const props = (location.props ?? []).map((prop) => ({
    id: prop.id,
    name: prop.name,
    kind: 'object',
    role: 'prop',
    ...resolvePlacement(prop, prop.id),
  }));

  const activities = (node.activities ?? []).map((activity) => ({ id: activity.id, label: activity.label }));

  const packet = {
    protocol: 1,
    sceneId: node.id,
    scope: { kind: 'room', id: locationId },
    mode: 'tabletop',
    time: {
      day: state.time.story.day,
      phase: state.time.story.phase,
      tick: state.time.logical.tick,
    },
    observer: { id: 'player', zone: locationId },
    zones,
    exits,
    entities: [...anchors, ...entities, ...props],
    activities,
    allowedActions: availableActions(node, state).map((action) => action.id),
  };

  assertValid(packet, scenePacketShape, `ScenePacket(${node.id})`);
  return packet;
}
