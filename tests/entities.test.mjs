import assert from 'node:assert/strict';
import test from 'node:test';

import { initState } from '../runtime/bootstrap.mjs';
import { applyNarrativeEffects } from '../runtime/effects.mjs';
import { testCondition } from '../runtime/conditions.mjs';
import { WIRED } from './helpers.mjs';

test('实体状态槽：canon 声明的槽在开局初始化', () => {
  const state = initState(WIRED.canon, { seed: 7 });

  assert.equal(state.entities['npc.innkeeper'].relation, 0);
  assert.equal(state.entities['tavern.bar'].cellarOpen, false);
});

test('实体状态槽：entity.set / entity.add 写进对应实体', () => {
  const state = initState(WIRED.canon, { seed: 7 });

  const applied = applyNarrativeEffects(state, [
    { op: 'entity.add', entity: 'npc.innkeeper', key: 'relation', by: 2, note: '老板觉得你上道。' },
    { op: 'entity.set', entity: 'tavern.bar', key: 'cellarOpen', value: true, note: '地窖门开了。' },
  ]);

  assert.equal(state.entities['npc.innkeeper'].relation, 2);
  assert.equal(state.entities['tavern.bar'].cellarOpen, true);
  assert.equal(applied.deltas.length, 2);
  assert.match(applied.deltas[0].reason, /上道/);
});

test('实体条件：entityAtLeast / entityEquals 读状态槽', () => {
  const state = initState(WIRED.canon, { seed: 7 });

  assert.equal(testCondition(state, { entityAtLeast: { entity: 'npc.innkeeper', key: 'relation', value: 2 } }), false);
  state.entities['npc.innkeeper'].relation = 2;
  assert.equal(testCondition(state, { entityAtLeast: { entity: 'npc.innkeeper', key: 'relation', value: 2 } }), true);

  assert.equal(testCondition(state, { entityEquals: { entity: 'tavern.bar', key: 'cellarOpen', value: true } }), false);
  state.entities['tavern.bar'].cellarOpen = true;
  assert.equal(testCondition(state, { entityEquals: { entity: 'tavern.bar', key: 'cellarOpen', value: true } }), true);
});
