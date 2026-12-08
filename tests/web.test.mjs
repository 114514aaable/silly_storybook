import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';

import { createServer } from '../hosts/web/server.mjs';

const HERE = import.meta.dirname;

async function withServer(run) {
  const saveDir = await mkdtemp(path.join(HERE, '.tmp-web-'));
  const app = createServer({ port: 0, host: '127.0.0.1', seed: 7, saveDir });
  const address = await app.listen();
  const base = `http://127.0.0.1:${address.port}`;
  try {
    await run(base, app);
  } finally {
    await new Promise((resolve) => app.server.close(resolve));
    await rm(saveDir, { recursive: true, force: true });
  }
}

test('Web 宿主：静态页 + bootstrap 把同一份投影交给浏览器', async () => {
  await withServer(async (base) => {
    const page = await fetch(`${base}/`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /app\.js/);
    assert.match(html, /游戏内选项/);

    const boot = await (await fetch(`${base}/api/bootstrap`)).json();
    assert.equal(boot.view.sceneId, 'tavern.arrival');
    assert.equal(boot.title, '酒馆的一夜');
    assert.ok(boot.theme.locations['tavern.door'].accent);
    assert.equal(boot.lastOutcome.accepted, true);
    assert.ok(boot.lastOutcome.feedback.narration.length > 0);
  });
});

test('Web 宿主：命令走的是同一个 StoryRuntime，视图随命令变化', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/command`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ command: { kind: 'choose', choiceId: 'arrival.enter' } }),
    });
    const payload = await response.json();
    assert.equal(payload.outcome.accepted, true);
    assert.equal(payload.outcome.next, 'tavern.rumor');
    assert.equal(payload.view.sceneId, 'tavern.rumor');
    assert.equal(payload.view.scene.scope.id, 'tavern.bar');
    assert.ok(payload.view.choices.length > 0);
  });
});

test('Web 宿主：拒绝的命令带回错误码，页面能显示', async () => {
  await withServer(async (base) => {
    const boot = await (await fetch(`${base}/api/bootstrap`)).json();
    const stale = boot.view.version - 1;

    const response = await fetch(`${base}/api/command`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ command: { kind: 'choose', choiceId: 'arrival.observe', expectedVersion: stale } }),
    });
    const payload = await response.json();
    assert.equal(payload.outcome.accepted, false);
    assert.equal(payload.outcome.error.code, 'command.stale');
    assert.equal(payload.outcome.error.retryable, true);
  });
});

test('Web 宿主：存档 / 读档 / 重置都走 Result', async () => {
  await withServer(async (base) => {
    const post = (path, body) =>
      fetch(`${base}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body ?? {}),
      }).then((response) => response.json());

    await post('/api/command', { command: { kind: 'choose', choiceId: 'arrival.enter' } });

    const saved = await post('/api/save', { name: 'web-test' });
    assert.equal(saved.result.ok, true);
    assert.equal(saved.result.value.id, 'web-test');

    const list = await (await fetch(`${base}/api/saves`)).json();
    assert.equal(list.ok, true);
    assert.ok(list.value.some((meta) => meta.id === 'web-test'));

    await post('/api/command', { command: { kind: 'choose', choiceId: 'rumor.go_corner' } });
    const loaded = await post('/api/load', { name: 'web-test' });
    assert.equal(loaded.result.ok, true);
    assert.equal(loaded.view.sceneId, 'tavern.rumor');
    assert.equal(loaded.view.scene.scope.id, 'tavern.bar', '读档回到存档时的地点');

    const reset = await post('/api/reset', {});
    assert.equal(reset.view.sceneId, 'tavern.arrival');
    assert.equal(reset.view.tick, 0);
  });
});

test('Web 宿主：未知路由返回结构化错误，不是 500', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/nope`);
    assert.equal(response.status, 404);
    const payload = await response.json();
    assert.equal(payload.error.code, 'web.not_found');
  });
});
