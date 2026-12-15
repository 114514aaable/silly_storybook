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
    settingsConfig: path.join(directory, 'settings.json'),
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

test('首屏是故事书：三本书，没有进行中的故事', async () => {
  await withServer(async (base) => {
    const page = await fetch(`${base}/`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /shelf/);
    assert.match(html, /故事书/);

    const { body } = await getJson(`${base}/api/bootstrap`);
    assert.equal(body.screen, 'menu');
    assert.equal(body.title, '故事书');
    assert.equal(body.menu.packs.length, 3);
    assert.deepEqual(body.menu.packs.map((pack) => pack.contentId), ['tavern', 'lantern', 'khasfara']);
    assert.equal(body.menu.packs[0].saveCount, 0);
    assert.equal(body.view, undefined, '书架不该带故事视图');
    assert.equal(body.window.width, 1280);
  });
});

test('选书：没给 contentId 会被拒；给了才进入故事', async () => {
  await withServer(async (base) => {
    const missing = await postJson(`${base}/api/start`, {});
    assert.equal(missing.status, 400);
    assert.equal(missing.body.error.code, 'app.no_story');

    const unknown = await postJson(`${base}/api/start`, { contentId: 'nope' });
    assert.equal(unknown.status, 404);
    assert.equal(unknown.body.error.code, 'app.unknown_story');

    const started = await postJson(`${base}/api/start`, { contentId: 'tavern' });
    assert.equal(started.body.screen, 'story');
    assert.equal(started.body.contentId, 'tavern');
    assert.equal(started.body.view.sceneId, 'tavern.arrival');

    const moved = await postJson(`${base}/api/command`, {
      command: { kind: 'choose', choiceId: 'arrival.enter' },
    });
    assert.equal(moved.body.outcome.next, 'tavern.rumor');
  });
});

test('第二本书也能玩：灯塔有自己的一条线', async () => {
  await withServer(async (base) => {
    const started = await postJson(`${base}/api/start`, { contentId: 'lantern' });
    assert.equal(started.body.contentId, 'lantern');
    assert.equal(started.body.view.sceneId, 'lantern.arrival');
    assert.equal(started.body.title, '灯塔的最后一夜');

    const asked = await postJson(`${base}/api/command`, {
      command: { kind: 'talk', npcId: 'npc.keeper' },
    });
    assert.equal(asked.body.outcome.accepted, true);
  });
});

test('存档按书过滤：酒馆的存档不会出现在灯塔里', async () => {
  await withServer(async (base) => {
    await postJson(`${base}/api/start`, { contentId: 'tavern' });
    await postJson(`${base}/api/command`, { command: { kind: 'choose', choiceId: 'arrival.enter' } });
    const saved = await postJson(`${base}/api/save`, { name: 'tavern-save' });
    assert.equal(saved.body.result.ok, true);

    const tavernSaves = await getJson(`${base}/api/saves?contentId=tavern`);
    assert.ok(tavernSaves.body.value.some((save) => save.id === 'tavern-save'));

    const lanternSaves = await getJson(`${base}/api/saves?contentId=lantern`);
    assert.deepEqual(lanternSaves.body.value, []);

    const menu = await getJson(`${base}/api/menu`);
    const tavern = menu.body.menu.packs.find((pack) => pack.contentId === 'tavern');
    assert.equal(tavern.saveCount, 1);
    assert.equal(tavern.lastSave.saveId, 'tavern-save');

    // 回书架再读这本书的档
    await postJson(`${base}/api/menu`, {});
    const resumed = await postJson(`${base}/api/start`, { contentId: 'tavern', saveId: 'tavern-save' });
    assert.equal(resumed.body.screen, 'story');
    assert.equal(resumed.body.view.sceneId, 'tavern.rumor');
  });
});

test('一本书可以读很多遍：同一本书可以有多个存档', async () => {
  await withServer(async (base) => {
    await postJson(`${base}/api/start`, { contentId: 'lantern' });
    await postJson(`${base}/api/save`, { name: 'read-1' });

    await postJson(`${base}/api/menu`, {});
    await postJson(`${base}/api/start`, { contentId: 'lantern' });
    await postJson(`${base}/api/save`, { name: 'read-2' });

    const saves = await getJson(`${base}/api/saves?contentId=lantern`);
    assert.equal(saves.body.value.length, 2);

    const menu = await getJson(`${base}/api/menu`);
    const lantern = menu.body.menu.packs.find((pack) => pack.contentId === 'lantern');
    assert.equal(lantern.saveCount, 2);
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

test('活动：撬锁能从 HTTP 触发并推进', async () => {
  await withServer(async (base) => {
    await postJson(`${base}/api/start`, { contentId: 'tavern' });
    await postJson(`${base}/api/command`, { command: { kind: 'choose', choiceId: 'arrival.enter' } });

    const started = await postJson(`${base}/api/command`, {
      command: { kind: 'choose', choiceId: 'rumor.cellar_lock' },
    });
    assert.equal(started.body.activity.slots.length, 1);
    assert.equal(started.body.activity.buttons[0].enabled, true);
    assert.deepEqual(started.body.activity.slots[0].rect, [40, 40, 56, 56]);

    const step = await postJson(`${base}/api/command`, {
      command: { kind: 'activity.step', actionId: 'pick', params: {} },
    });
    assert.equal(typeof step.body.outcome.ok, 'boolean');
  });
});

test('玩法包：禁用后需要它的书打不开', async () => {
  await withServer(async (base) => {
    const off = await postJson(`${base}/api/packs`, { id: 'activity.lockpick', enabled: false });
    assert.equal(off.status, 200);

    const started = await postJson(`${base}/api/start`, { contentId: 'tavern' });
    assert.equal(started.status, 409);
    assert.equal(started.body.error.code, 'pack.missing');

    await postJson(`${base}/api/packs`, { id: 'activity.lockpick', enabled: true });
    const ok = await postJson(`${base}/api/start`, { contentId: 'tavern' });
    assert.equal(ok.status, 200);
  });
});

test('图鉴：payload 只带 public 条目，hidden 不出现', async () => {
  await withServer(async (base) => {
    const { body } = await getJson(`${base}/api/bootstrap`);
    const ids = body.codex.entries.map((entry) => entry.id);

    assert.ok(ids.includes('institution.salt-ticket'));
    assert.ok(ids.includes('custom.rain-night'));
    assert.ok(!ids.includes('secret.grey-cloak'));
  });
});
