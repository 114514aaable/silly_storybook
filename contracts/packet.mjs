/**
 * ScenePacket：Storybook 的「WorldView」。
 *
 * 借 RPG 内核的「只读视图」：AI / 宿主只拿这一份裁剪过的、可序列化的快照，
 * 不拿完整 NarrativeState，也不回查世界。
 */

import { arr, bool, literal, num, obj, oneOf, record, str } from './schema.mjs';

const nonEmpty = { minLength: 1 };

export const zoneViewShape = obj(
  { id: str(nonEmpty), name: str(nonEmpty), description: str() },
  { optional: ['description'] },
);

export const exitViewShape = obj(
  { to: str(nonEmpty), label: str(nonEmpty), locked: bool() },
  { optional: ['locked'] },
);

export const entityViewShape = obj(
  { id: str(nonEmpty), name: str(nonEmpty), kind: oneOf('npc', 'object', 'player'), detail: str(), x: num(), y: num(), role: oneOf('anchor', 'prop'), certainty: num() },
  { optional: ['detail', 'x', 'y', 'role', 'certainty'] },
);

export const activityViewShape = obj({ id: str(nonEmpty), label: str(nonEmpty) });

export const scenePacketShape = obj(
  {
    protocol: literal(1),
    sceneId: str(nonEmpty),
    scope: obj({ kind: oneOf('room', 'zone', 'region', 'abstract'), id: str(nonEmpty) }),
    mode: oneOf('tabletop', 'rpg', 'dungeon'),
    time: obj({
      day: num({ integer: true, min: 1 }),
      phase: str(nonEmpty),
      tick: num({ integer: true, min: 0 }),
    }),
    observer: obj({ id: str(nonEmpty), zone: str() }, { optional: ['zone'] }),
    zones: arr(zoneViewShape, { min: 1 }),
    exits: arr(exitViewShape),
    entities: arr(entityViewShape),
    activities: arr(activityViewShape),
    allowedActions: arr(str(nonEmpty)),
    assets: record(str()),
  },
  { optional: ['assets'] },
);
