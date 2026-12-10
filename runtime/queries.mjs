/**
 * Query 侧：view / inspect / journal。
 *
 * 借 docs/07 模式 4「投影是值」：view 是普通对象，宿主拿到就能渲染，
 * 不需要回查状态。所以它必须是可 JSON 化的、只含当前可见信息的。
 */

import { assertValid } from '../contracts/schema.mjs';
import { revealedClues } from '../contracts/state.mjs';
import { dialogueViewShape, inspectResultShape, journalShape } from '../contracts/view.mjs';

export function buildDialogueView({ content, canon, node, state, stack, packet, choices, finished }) {
  const view = {
    protocol: 1,
    contentId: content.id,
    sceneId: node.id,
    sceneTitle: node.title,
    scene: packet,
    stack: [...stack.frames, node.id],
    version: state.version,
    tick: state.time.logical.tick,
    day: state.time.story.day,
    phase: state.time.story.phase,
    clocks: Object.entries(state.clocks).map(([id, clock]) => ({
      id,
      name: canon.clocks[id]?.name ?? id,
      value: clock.value,
      max: clock.max,
    })),
    clues: revealedClues(state).map((id) => {
      const clue = canon.clues[id] ?? { name: id };
      const view = { id, name: clue.name };
      if (clue.description) view.description = clue.description;
      return view;
    }),
    relationships: Object.entries(state.relationships).map(([actor, value]) => ({
      actor,
      name: canon.npcs[actor]?.name ?? actor,
      value,
    })),
    inventory: Object.entries(state.inventory ?? {})
      .filter(([, count]) => count > 0)
      .map(([id, count]) => ({ id, name: id.replace(/^item\./, ''), count })),

    entities: [
      ...Object.entries(canon.locations ?? {}).map(([id, entity]) => ({ id, kind: 'location', entity })),
      ...Object.entries(canon.npcs ?? {}).map(([id, entity]) => ({ id, kind: 'npc', entity })),
    ]
      .filter(({ entity }) => entity.slots && Object.keys(entity.slots).length > 0)
      .map(({ id, kind, entity }) => ({
        id,
        kind,
        name: entity.name,
        slots: Object.entries(entity.slots).map(([key, slot]) => ({
          key,
          label: slot.label,
          type: slot.type,
          value: state.entities?.[id]?.[key] ?? slot.initial,
        })),
      })),

    flags: Object.entries(canon.factLabels ?? {})
      .filter(([key]) => state.facts[key] !== undefined)
      .map(([key, label]) => ({ key: key.replace(/^(fact|event)\./, ''), label, value: state.facts[key] })),
    choices,
    canWait: node.end !== true,
    finished,
  };

  assertValid(view, dialogueViewShape, 'DialogueView');
  return view;
}

export function inspectEntity({ packet, entityId, state }) {
  const entity = packet.entities.find((item) => item.id === entityId);
  if (!entity) throw new Error(`当前场景里没有 ${entityId}`);

  const facts = Object.entries(state.facts)
    .filter(([key]) => key.includes(entityId))
    .map(([key, value]) => ({ key, value }));

  const result = {
    entity,
    facts,
    activities: packet.activities.map((activity) => activity.label),
  };

  assertValid(result, inspectResultShape, 'InspectResult');
  return result;
}

export function journalOf(transcript, limit = 10) {
  const entries = transcript.slice(-Math.max(1, limit));
  const result = { entries };
  assertValid(result, journalShape, 'Journal');
  return result;
}
