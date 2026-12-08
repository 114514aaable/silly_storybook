/**
 * SaveSnapshot：存档就是一份完整快照 + 表演记录。
 *
 * 对齐 RPG v2 的 `SaveSnapshot`（version + engine + scene + seed + options），
 * 另外把 events 一起带上：这就是“存档 + events.jsonl”的 B 方案——
 * 快照能立刻恢复，事件流能回放/QA。
 */

import { arr, assertValid, literal, num, obj, str } from './schema.mjs';
import { eventRecordShape } from './event.mjs';
import { narrativeStateShape } from './state.mjs';

export const SAVE_PROTOCOL = 2;

export const saveMetaShape = obj({
  id: str({ minLength: 1 }),
  name: str({ minLength: 1 }),
  contentId: str({ minLength: 1 }),
  savedAt: str({ minLength: 1 }),
  turn: num({ integer: true, min: 0 }),
  tick: num({ integer: true, min: 0 }),
  day: num({ integer: true, min: 1 }),
  phase: str({ minLength: 1 }),
  version: num({ integer: true, min: 0 }),
});

export const saveSnapshotShape = obj({
  protocol: literal(SAVE_PROTOCOL),
  id: str({ minLength: 1 }),
  name: str({ minLength: 1 }),
  contentId: str({ minLength: 1 }),
  savedAt: str({ minLength: 1 }),
  seed: num({ integer: true }),
  options: obj({}, { strict: false }),
  scene: str({ minLength: 1 }),
  state: narrativeStateShape,
  stack: arr(str({ minLength: 1 })),
  events: arr(eventRecordShape),
});

export function validateSave(snapshot) {
  assertValid(snapshot, saveSnapshotShape, 'SaveSnapshot');
  return snapshot;
}

export function saveMetaOf(snapshot) {
  return {
    id: snapshot.id,
    name: snapshot.name,
    contentId: snapshot.contentId,
    savedAt: snapshot.savedAt,
    turn: snapshot.state.turn,
    tick: snapshot.state.time.logical.tick,
    day: snapshot.state.time.story.day,
    phase: snapshot.state.time.story.phase,
    version: snapshot.state.version,
  };
}
