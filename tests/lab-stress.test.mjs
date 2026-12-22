import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';

import { createServer } from '../hosts/web/server.mjs';
import { builtinWindows } from '../hosts/web/public/window-registry.mjs';

const HERE = import.meta.dirname;

async function withServer(run) {
  const directory = await mkdtemp(path.join(HERE, '.tmp-stress-'));
  const app = createServer({
    port: 0,
    host: '127.0.0.1',
    seed: 7,
    saveDir: directory,
    windowConfig: path.join(directory, 'window.json'),
    settingsConfig: path.join(directory, 'settings.json'),
    allowQuit: false,
  });
  const address = await app.listen();
  const base = `http://127.0.0.1:${address.port}`;
  try {
    await run(base);
  } finally {
    await new Promise((resolve) => app.server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  }
}

async function requestJson(url, options) {
  const response = await fetch(url, options);
  return { status: response.status, body: await response.json() };
}

async function postJson(url, body = {}) {
  return requestJson(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function waitForDead(pid, timeoutMs = 4000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      process.kill(pid, 0);
    } catch {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return false;
}

test('压力测试 mod：按需启动独立子程序、分配端口、健康检查、可复用、可停止', async () => {
  let pid = null;
  await withServer(async (base) => {
    const idle = await requestJson(`${base}/api/lab/stress/status`);
    assert.equal(idle.body.running, false);

    const started = await postJson(`${base}/api/lab/stress/start`);
    assert.equal(started.status, 200);
    assert.equal(started.body.ok, true);
    assert.equal(started.body.running, true);
    assert.equal(started.body.reused, false);
    assert.match(started.body.url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    assert.ok(started.body.pid !== process.pid, '子程序应该是独立进程');
    pid = started.body.pid;

    const health = await requestJson(`${started.body.url}health`);
    assert.equal(health.status, 200);
    assert.equal(health.body.ok, true);
    assert.equal(health.body.pid, pid);

    const page = await fetch(started.body.url);
    const html = await page.text();
    assert.match(html, /storybook-window\/1/);
    assert.match(html, /child-click/);
    assert.match(html, /parent-click/);

    const again = await postJson(`${base}/api/lab/stress/start`);
    assert.equal(again.body.reused, true);
    assert.equal(again.body.pid, pid);
    assert.equal(again.body.port, started.body.port);

    const stopped = await postJson(`${base}/api/lab/stress/stop`);
    assert.equal(stopped.body.running, false);
    assert.equal((await requestJson(`${base}/api/lab/stress/status`)).body.running, false);
  });

  assert.ok(pid, '应该拿到过子程序 pid');
  assert.equal(await waitForDead(pid), true, '停止/宿主关闭后子进程应退出');
});

test('压力测试窗口：注册为默认隐藏的面板窗口', () => {
  const reg = builtinWindows();
  const def = reg.get('stress');
  assert.ok(def, '应注册 stress 窗口');
  assert.equal(def.title, '压力测试');
  assert.equal(def.kind, 'panel');
  assert.equal(def.defaultVisible, false);
});
