import assert from 'node:assert/strict';
import test from 'node:test';

import { STORY_PACKS } from '../content/catalog.mjs';
import { loadPack } from '../content/loader.mjs';
import { createStoryRuntime } from '../runtime/bootstrap.mjs';

test('相同的沉默等待合并为一条，meta.repeats 计数', () => {
  const { canon, content } = loadPack(STORY_PACKS.find((pack) => pack.content.id === 'khasfara'));
  const runtime = createStoryRuntime({ canon, content, seed: 1 });
  runtime.open();
  runtime.execute({ kind: 'choose', choiceId: 'khas.enter' });
  runtime.execute({ kind: 'choose', choiceId: 'khas.to_temple' });

  const before = runtime.state.transcript.length;
  runtime.execute({ kind: 'wait' });
  runtime.execute({ kind: 'wait' });
  runtime.execute({ kind: 'wait' });

  assert.equal(runtime.state.transcript.length, before + 1);
  const last = runtime.state.transcript.at(-1);
  assert.equal(last.meta.repeats, 3);
  assert.equal(last.kind, 'advance');
});
