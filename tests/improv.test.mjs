import assert from 'node:assert/strict';
import test from 'node:test';

import { createStoryRuntime } from '../runtime/bootstrap.mjs';
import { matchChoice } from '../runtime/improv.mjs';
import { WIRED } from './helpers.mjs';

function runtime() {
  const rt = createStoryRuntime({ ...WIRED, seed: 7 });
  rt.open();
  return rt;
}

test('观察者提案：effects 由引擎提交，并记录隐藏 meta', () => {
  const rt = runtime();

  const outcome = rt.submitImprov({
    outcome: 'success',
    narration: '你把铜钥匙放在吧台上。',
    effects: [{ op: 'item.consume', id: 'item.bronze_key', note: '钥匙离手。' }],
    intent: '把钥匙放在吧台上',
    refs: ['item.bronze_key', 'place.bar'],
  });

  assert.equal(outcome.accepted, true);
  assert.equal(rt.state.inventory['item.bronze_key'] ?? 0, 0);
  const last = rt.state.transcript.at(-1);
  assert.equal(last.actionId, 'say');
  assert.ok(last.meta.deltas.length > 0);
  assert.equal(last.meta.intent, '把钥匙放在吧台上');
  assert.deepEqual(last.meta.refs, ['item.bronze_key', 'place.bar']);
});

test('观察者提案：没有 effects 时也给可见反馈', () => {
  const rt = runtime();
  const outcome = rt.submitImprov({ outcome: 'failure', narration: '你喊了一声，没人应。', effects: [] });

  assert.equal(outcome.accepted, true);
  assert.ok(outcome.feedback.observations.length > 0);
});

test('观察者提案：非法结局直接拒绝', () => {
  const rt = runtime();
  assert.throws(() => rt.submitImprov({ outcome: 'godmode', narration: 'x' }), /未知结局/);
});

test('matchChoice：refs 里命中可用动作就返回它', () => {
  const choices = [{ id: 'arrival.enter', label: '推门进去' }, { id: 'arrival.wait', label: '等' }];
  assert.equal(matchChoice(['arrival.enter'], choices).id, 'arrival.enter');
  assert.equal(matchChoice(['nope'], choices), null);
  assert.equal(matchChoice([], choices), null);
});
