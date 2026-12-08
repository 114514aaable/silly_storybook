import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';

import { createServer } from '../hosts/web/server.mjs';

const HERE = import.meta.dirname;

async function withServer(run) {
  const directory = await mkdtemp(path.join(HERE, '.tmp-web-'));
  const app = createServer({
    port: 0,
    host: '127.0.0.1',
    seed: 7,
    saveDir: directory,
    windowConfig: path.join(directory, 'window.json'),
    allowQuit: false,
  });
  const address = await app.listen();
  const base = `http://127.0.0.1:${address.port}`;
  try {
    await run(base, app);
  } finally {
    await new Promise((resolve) => app.server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  }
}

async function getJson(url) {
  const response = await fetch(url);
  return { status: response.status, body: await response.json() };
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  return { status: response.status, body: await response.json() };
}

test('首屏是主菜单：没有进行中的故事，也没有存档', async () => {
  await withServer(async (base) => {
    const page = await fetch(`${base}/`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /menuScreen/);
    assert.match(html, /menuPrimary/);

    const { body } = await getJson(`${base}/api/bootstrap`);
    assert.equal(body.screen, 'menu');
    assert.equal(body.view, undefined, '主菜单不该带故事视图');
    assert.deepEqual(body.saves, []);
    assert.equal(body.window.width, 1440);
    assert.equal(body.window.height, 900);
    assert.equal(body.windowPresets.length, 4);
    assert.ok(body.theme.locations['tavern.door'].accent);
    assert.equal(body.menu.title, '酒馆的一夜');
    assert.equal(body.menu.continue.enabled, false);
    assert.equal(body.menu.continue.disabledReason, '还没有存档');
    assert.equal(body.menu.primary.find((action) => action.id === 'new').enabled, true);

    const menu = await getJson(`${base}/api/menu`);
    assert.equal(menu.body.menu.title, '酒馆的一夜');
    assert.equal(menu.body.menu.continue.enabled, false);
  });
});

test('主菜单下发故事命令会被拒绝（app.not_in_story）', async () => {
  await withServer(async (base) => {
    const { status, body } = await postJson(`${base}/api/command`, {
      command: { kind: 'choose', choiceId: 'arrival.observe' },
    });
    assert.equal(status, 409);
    assert.equal(body.error.code, 'app.not_in_story');
  });
});

test('开始新游戏 → 故事屏；命令走同一个 StoryRuntime', async () => {
  await withServer(async (base) => {
    const created = await postJson(`${base}/api/new`, {});
    assert.equal(created.body.screen, 'story');
    assert.equal(created.body.view.sceneId, 'tavern.arrival');

    const moved = await postJson(`${base}/api/command`, {
      command: { kind: 'choose', choiceId: 'arrival.enter' },
    });
    assert.equal(moved.body.screen, 'story');
    assert.equal(moved.body.outcome.next, 'tavern.rumor');
    assert.equal(moved.body.view.scene.scope.id, 'tavern.bar');
  });
});

test('存档 → 回主菜单 → 读档 / 继续，都回到同一场景', async () => {
  await withServer(async (base) => {
    await postJson(`${base}/api/new`, {});
    await postJson(`${base}/api/command`, { command: { kind: 'choose', choiceId: 'arrival.enter' } });

    const saved = await postJson(`${base}/api/save`, { name: 'menu-save' });
    assert.equal(saved.body.result.ok, true);

    const list = await getJson(`${base}/api/saves`);
    assert.equal(list.body.ok, true);
    assert.ok(list.body.value.some((meta) => meta.id === 'menu-save'));

    const menu = await postJson(`${base}/api/menu`, {});
    assert.equal(menu.body.screen, 'menu');
    assert.equal(menu.body.view, undefined);
    assert.ok(menu.body.saves.some((meta) => meta.id === 'menu-save'), '主菜单要能看到存档');

    const opened = await postJson(`${base}/api/start`, { saveId: 'menu-save' });
    assert.equal(opened.body.screen, 'story');
    assert.equal(opened.body.view.sceneId, 'tavern.rumor');

    await postJson(`${base}/api/menu`, {});
    const menuAfter = await getJson(`${base}/api/menu`);
    assert.equal(menuAfter.body.menu.continue.enabled, true);
    assert.ok(menuAfter.body.menu.continue.summary.lastLine.length > 0);

    const continued = await postJson(`${base}/api/start`, { saveId: 'menu-save' });
    assert.equal(continued.body.screen, 'story');
    assert.equal(continued.body.view.sceneId, 'tavern.rumor');
  });
});

test('窗口档位：只接受四个预设，写进 window.json', async () => {
  await withServer(async (base, app) => {
    const applied = await postJson(`${base}/api/window`, { width: 1600, height: 1000 });
    assert.equal(applied.status, 200);
    assert.deepEqual(applied.body.window, { width: 1600, height: 1000 });

    const bootstrap = await getJson(`${base}/api/bootstrap`);
    assert.equal(bootstrap.body.window.width, 1600);

    const rejected = await postJson(`${base}/api/window`, { width: 1920, height: 1081 });
    assert.equal(rejected.status, 400);
    assert.equal(rejected.body.error.code, 'window.unsupported');

    assert.ok(app.app.repository);
  });
});

test('未知路由返回结构化错误，不是 500', async () => {
  await withServer(async (base) => {
    const { status, body } = await getJson(`${base}/api/nope`);
    assert.equal(status, 404);
    assert.equal(body.error.code, 'web.not_found');
  });
});
