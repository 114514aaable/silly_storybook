#!/usr/bin/env node
/**
 * Web 宿主：零依赖 HTTP 适配器（docs/07 模式 5）。
 *
 * 两层：
 *   App（本文件）—— 主菜单 / 读取 / 设置 / 退出，决定"在不在故事里"
 *   StoryRuntime  —— 故事内部的一切（打开场景、命令、存档）
 *
 * 浏览器只做两件事：GET 投影、POST 命令。业务全在服务端。
 *
 *   node storybook/hosts/web/server.mjs                默认 127.0.0.1:4180
 *   node storybook/hosts/web/server.mjs --port 4200 --seed 7
 */

import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { loadTavern } from '../../content/loader.mjs';
import { createStoryRuntime } from '../../runtime/bootstrap.mjs';
import { FileSaveRepository } from '../file-save-repository.mjs';
import { buildTheme } from './theme.mjs';
import { buildMenuModel, buildMenuSummaries, storyMetaOf } from '../../runtime/menu.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(HERE, 'public');
const SAVE_DIR = path.join(HERE, '.saves');
const WINDOW_CONFIG = path.join(HERE, '..', 'desktop', 'window.json');

const WINDOW_PRESETS = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1600, height: 1000 },
  { width: 1920, height: 1200 },
];

const DEFAULT_WINDOW = WINDOW_PRESETS[1];

const STATIC_FILES = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
]);

const MAX_BODY = 1_000_000;

function parseArgs(argv) {
  const options = { port: 4180, host: '127.0.0.1', seed: 7 };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--port') {
      options.port = Number.parseInt(argv[index + 1] ?? '', 10);
      index += 1;
    } else if (arg === '--seed') {
      options.seed = Number.parseInt(argv[index + 1] ?? '', 10);
      index += 1;
    } else if (arg === '--host') {
      options.host = argv[index + 1];
      index += 1;
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  if (!Number.isInteger(options.port) || options.port < 1 || options.port > 65535) {
    throw new Error('--port 需要一个 1-65535 的整数');
  }
  if (!Number.isInteger(options.seed)) throw new Error('--seed 需要整数');
  return options;
}

// ------------------------------------------------------------------ 窗口档位

async function readWindowSize(configPath = WINDOW_CONFIG) {
  try {
    const raw = JSON.parse(await readFile(configPath, 'utf8'));
    const match = WINDOW_PRESETS.find((preset) => preset.width === raw.width && preset.height === raw.height);
    return match ?? { ...DEFAULT_WINDOW };
  } catch {
    return { ...DEFAULT_WINDOW };
  }
}

async function writeWindowSize(width, height, configPath = WINDOW_CONFIG) {
  const match = WINDOW_PRESETS.find((preset) => preset.width === width && preset.height === height);
  if (!match) {
    const error = new Error(`不支持的分辨率：${width}×${height}`);
    error.code = 'window.unsupported';
    throw error;
  }
  await writeFile(configPath, `${JSON.stringify(match, null, 2)}\n`, 'utf8');
  return match;
}

// ------------------------------------------------------------------ 应用状态

function createApp(seed, saveDir = SAVE_DIR) {
  const { canon, content } = loadTavern();
  return {
    canon,
    content,
    repository: new FileSaveRepository(saveDir),
    theme: buildTheme(canon),
    seed,
    screen: 'menu',
    runtime: null,
  };
}

function startStory(app, seed) {
  if (Number.isInteger(seed)) app.seed = seed;
  app.runtime = createStoryRuntime({
    canon: app.canon,
    content: app.content,
    seed: app.seed,
    repository: app.repository,
  });
  app.runtime.open();
  app.screen = 'story';
}

async function appPayload(app, windowConfig = WINDOW_CONFIG, extra = {}) {
  const window = await readWindowSize(windowConfig);
  const saves = await app.repository.list();
  const storyMeta = storyMetaOf(app.content);
  const summaries = buildMenuSummaries(saves, storyMeta);

  const payload = {
    screen: app.screen,
    title: app.content.title,
    theme: app.theme,
    window,
    windowPresets: WINDOW_PRESETS,
    saves,
    storyMeta,
    menu: buildMenuModel({ meta: storyMeta, summaries }),
  };

  if (app.screen === 'story' && app.runtime) {
    payload.view = app.runtime.view;
    payload.lastOutcome = app.runtime.lastOutcome;
    payload.finished = app.runtime.finished;
  }

  return { ...payload, ...extra };
}

function requireStory(app) {
  if (app.screen !== 'story' || !app.runtime) {
    const error = new Error('当前在主菜单，没有进行中的故事。');
    error.code = 'app.not_in_story';
    throw error;
  }
  return app.runtime;
}

// ------------------------------------------------------------------ HTTP

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error('请求体太大');
    chunks.push(chunk);
  }
  if (size === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  });
  response.end(body);
}

async function sendStatic(response, name, type) {
  try {
    const body = await readFile(path.join(PUBLIC_DIR, name));
    response.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
    response.end(body);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('not found');
  }
}

export function createServer(options = {}) {
  const args = {
    port: 4180,
    host: '127.0.0.1',
    seed: 7,
    saveDir: SAVE_DIR,
    windowConfig: WINDOW_CONFIG,
    allowQuit: true,
    ...options,
  };

  let app = createApp(args.seed, args.saveDir);

  const server = http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, `http://${request.headers.host ?? 'localhost'}`);

      const staticEntry = STATIC_FILES.get(url.pathname);
      if (request.method === 'GET' && staticEntry) {
        await sendStatic(response, staticEntry[0], staticEntry[1]);
        return;
      }

      if (url.pathname === '/favicon.ico') {
        response.writeHead(204);
        response.end();
        return;
      }

      // --- 启动时的投影 ---
      if (request.method === 'GET' && url.pathname === '/api/bootstrap') {
        sendJson(response, 200, await appPayload(app, args.windowConfig));
        return;
      }

      // --- 主菜单 ---
      if (request.method === 'GET' && url.pathname === '/api/menu') {
        sendJson(response, 200, await appPayload(app, args.windowConfig));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/start') {
        const body = await readJsonBody(request);
        if (body.saveId) {
          startStory(app);
          const loaded = await app.runtime.load(body.saveId);
          if (!loaded.ok) {
            app.screen = 'menu';
            app.runtime = null;
            sendJson(response, 409, { error: loaded.error });
            return;
          }
          sendJson(response, 200, await appPayload(app, args.windowConfig));
          return;
        }
        startStory(app, Number.isInteger(body.seed) ? body.seed : undefined);
        sendJson(response, 200, await appPayload(app, args.windowConfig));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/new') {
        const body = await readJsonBody(request);
        startStory(app, Number.isInteger(body.seed) ? body.seed : undefined);
        sendJson(response, 200, await appPayload(app, args.windowConfig));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/continue') {
        const saves = await app.repository.list();
        if (saves.length === 0) {
          sendJson(response, 409, {
            error: { code: 'app.no_saves', message: '还没有存档，先开始新游戏。' },
          });
          return;
        }
        startStory(app);
        const loaded = await app.runtime.load(saves[0].id);
        if (!loaded.ok) {
          app.screen = 'menu';
          app.runtime = null;
          sendJson(response, 409, { error: loaded.error });
          return;
        }
        sendJson(response, 200, await appPayload(app, args.windowConfig));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/open') {
        const body = await readJsonBody(request);
        if (typeof body.name !== 'string' || body.name.trim() === '') {
          sendJson(response, 400, { error: { code: 'app.bad_save_name', message: '需要一个存档名。' } });
          return;
        }
        startStory(app);
        const loaded = await app.runtime.load(body.name);
        if (!loaded.ok) {
          app.screen = 'menu';
          app.runtime = null;
          sendJson(response, 409, { error: loaded.error });
          return;
        }
        sendJson(response, 200, await appPayload(app, args.windowConfig));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/menu') {
        app.screen = 'menu';
        sendJson(response, 200, await appPayload(app, args.windowConfig));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/quit') {
        sendJson(response, 200, { ok: true });
        if (args.allowQuit) {
          setTimeout(() => process.exit(0), 120);
        }
        return;
      }

      // --- 窗口档位 ---
      if (request.method === 'POST' && url.pathname === '/api/window') {
        const body = await readJsonBody(request);
        try {
          const saved = await writeWindowSize(body.width, body.height, args.windowConfig);
          sendJson(response, 200, { ok: true, window: saved });
        } catch (error) {
          sendJson(response, 400, { error: { code: error.code ?? 'window.bad', message: error.message } });
        }
        return;
      }

      // --- 故事内 ---
      if (request.method === 'GET' && url.pathname === '/api/journal') {
        const runtime = requireStory(app);
        const limit = Number.parseInt(url.searchParams.get('limit') ?? '20', 10);
        sendJson(response, 200, runtime.query({ kind: 'journal', limit: Number.isInteger(limit) ? limit : 20 }));
        return;
      }

      if (request.method === 'GET' && url.pathname === '/api/saves') {
        sendJson(response, 200, { ok: true, value: await app.repository.list() });
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/command') {
        const runtime = requireStory(app);
        const body = await readJsonBody(request);
        const outcome = runtime.execute(body.command);
        sendJson(response, 200, await appPayload(app, args.windowConfig, { outcome }));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/save') {
        const runtime = requireStory(app);
        const body = await readJsonBody(request);
        const result = await runtime.save(body.name);
        sendJson(response, 200, { result, ...(await appPayload(app, args.windowConfig)) });
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/load') {
        const runtime = requireStory(app);
        const body = await readJsonBody(request);
        const result = await runtime.load(body.name);
        sendJson(response, 200, { result, ...(await appPayload(app, args.windowConfig)) });
        return;
      }

      sendJson(response, 404, { error: { code: 'web.not_found', message: `没有这个路由：${url.pathname}` } });
    } catch (error) {
      const status = error.code === 'app.not_in_story' ? 409 : 400;
      sendJson(response, status, {
        error: { code: error.code ?? 'web.bad_request', message: error.message },
      });
    }
  });

  return {
    server,
    listen() {
      return new Promise((resolve) => {
        server.listen(args.port, args.host, () => resolve(server.address()));
      });
    },
    get app() {
      return app;
    },
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const app = createServer(options);
  const address = await app.listen();
  const url = `http://${address.address}:${address.port}/`;
  console.log(`[storybook] web host: ${url}`);
  console.log(`[storybook] 存档目录: ${SAVE_DIR}`);
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(`\n[storybook] ${error.message}\n`);
    process.exitCode = 1;
  });
}

export { createApp, startStory, appPayload, WINDOW_PRESETS };
