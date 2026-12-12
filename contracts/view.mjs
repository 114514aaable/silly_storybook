/**
 * DialogueView：StoryRuntime.view() 的产物（docs/07 模式 4「投影是值」）。
 *
 * 宿主拿到它就能完整渲染，不需要再问运行时任何问题。
 * 它只包含玩家此刻看得见的东西：不含隐藏 fact、不含 NPC 知识、不含未来节点。
 */

import { any, arr, bool, literal, num, obj, oneOf, str, union } from './schema.mjs';
import { scenePacketShape } from './packet.mjs';
import { transcriptEntryShape } from './state.mjs';

const nonEmpty = { minLength: 1 };

export const choiceViewShape = obj(
  {
    id: str(nonEmpty),
    label: str(nonEmpty),
    kind: oneOf('move', 'talk', 'search', 'use', 'wait', 'custom'),
    check: obj({ dc: num({ integer: true, min: 1 }) }),
  },
  { optional: ['check'] },
);

export const clockViewShape = obj({
  id: str(nonEmpty),
  name: str(nonEmpty),
  value: num({ integer: true, min: 0 }),
  max: num({ integer: true, min: 1 }),
});

export const clueViewShape = obj(
  { id: str(nonEmpty), name: str(nonEmpty), description: str() },
  { optional: ['description'] },
);

export const relationshipViewShape = obj({
  actor: str(nonEmpty),
  name: str(nonEmpty),
  value: num(),
});

/** 只放 canon.factLabels 里登记过的 fact —— 没登记的保持隐藏。 */
export const flagViewShape = obj({
  key: str(nonEmpty),
  label: str(nonEmpty),
  value: union(str(), num(), bool()),
});

export const entitySlotViewShape = obj(
  {
    key: str(nonEmpty),
    label: str(nonEmpty),
    type: str(nonEmpty),
    value: any(),
    widget: str(nonEmpty),
    min: num(),
    max: num(),
  },
  { optional: ['widget', 'min', 'max'] },
);

export const entityViewShape = obj({
  id: str(nonEmpty),
  kind: oneOf('location', 'npc'),
  name: str(nonEmpty),
  slots: arr(entitySlotViewShape),
});

export const inventoryItemViewShape = obj({
  id: str(nonEmpty),
  name: str(nonEmpty),
  count: num({ integer: true, min: 1 }),
});

export const dialogueViewShape = obj({
  protocol: literal(1),
  contentId: str(nonEmpty),
  sceneId: str(nonEmpty),
  sceneTitle: str(nonEmpty),
  scene: scenePacketShape,
  stack: arr(str(nonEmpty), { min: 1 }),
  version: num({ integer: true, min: 0 }),
  tick: num({ integer: true, min: 0 }),
  day: num({ integer: true, min: 1 }),
  phase: str(nonEmpty),
  clocks: arr(clockViewShape),
  clues: arr(clueViewShape),
  relationships: arr(relationshipViewShape),
  entities: arr(entityViewShape),
  inventory: arr(inventoryItemViewShape),
  flags: arr(flagViewShape),
  choices: arr(choiceViewShape),
  canWait: bool(),
  finished: bool(),
});

export const inspectResultShape = obj({
  entity: obj(
    { id: str(nonEmpty), name: str(nonEmpty), kind: oneOf('npc', 'object', 'player'), detail: str(), x: num(), y: num(), role: oneOf('anchor', 'prop'), certainty: num() },
    { optional: ['detail', 'x', 'y', 'role', 'certainty'] },
  ),
  facts: arr(obj({ key: str(nonEmpty), value: union(str(), num(), bool()) })),
  activities: arr(str(nonEmpty)),
});

export const journalShape = obj({
  entries: arr(transcriptEntryShape),
});
