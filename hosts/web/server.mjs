#!/usr/bin/env node
/**
 * Web 宿主：零依赖 HTTP 适配器（docs/07 模式 5）。
 *
 * 两层：
 *   App（本文件）—— 书架（故事书）/ 选书 / 存档 / 设置 / 退出，决定"在哪本书里"
 *   StoryRuntime  —— 某本书内部的一切（打开场景、命令、存读档）
 *
 *   node storybook/hosts/web/server.mjs                默认 127.0.0.1:4180
 *   node storybook/hosts/web/server.mjs --port 4200 --seed 7
 */

import http from 'node:http';
import { spawn } from 'node:child_process';
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { loadCatalog } from '../../content/loader.mjs';
import { loadCodex } from '../../codex/loader.mjs';
import { testCondition } from '../../runtime/conditions.mjs';
import { EFFECT_OPS } from '../../contracts/effect.mjs';
import { matchChoice, proposeImprov } from '../../runtime/improv.mjs';
import { suggestOptions } from '../../runtime/options.mjs';
import { fallbackObserve, observeScene } from '../../runtime/observe.mjs';
import { speakToNpc, SPEAK_OPS } from '../../runtime/npc-ai.mjs';
import { sanitizeEffects, validateObserverOutput } from '../../runtime/observer.mjs';
import { createStoryRuntime } from '../../runtime/bootstrap.mjs';
import { buildShelfModel, storyMetaOf } from '../../runtime/menu.mjs';
import { FileSaveRepository } from '../file-save-repository.mjs';
import { buildTheme } from './theme.mjs';
import lockpick from '../../activities/lockpick/activity.json' with { type: 'json' };
import cook from '../../activities/cook/activity.json' with { type: 'json' };

const ACTIVITY_PACKS = [lockpick, cook];

const PACK_CATALOG = [
  { id: 'activity.lockpick', title: '撬锁', kind: 'activity', description: '次数、工具、失败代价。' },
  { id: 'activity.cook', title: '做饭', kind: 'activity', description: '槽位组合 + 火候。' },
];


async function readSettings(configPath = SETTINGS_PATH) {
  try {
    const raw = JSON.parse(await readFile(configPath, 'utf8'));
    return {
      enabledPacks: Array.isArray(raw.enabledPacks) ? raw.enabledPacks : PACK_CATALOG.map((pack) => pack.id),
      ui: { font: 'md', motion: true, skin: 'default', ...(raw.ui ?? {}) },
      llm: raw.llm ?? null,
    };
  } catch {
    return { enabledPacks: PACK_CATALOG.map((pack) => pack.id), ui: { font: 'md', motion: true, skin: 'default' } };
  }
}

async function writeSettings(settings, configPath = SETTINGS_PATH) {
  await writeFile(configPath, `${JSON.stringify(settings, null, 2)}\n`, 'utf8');
  return settings;
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(HERE, 'public');
const SAVE_DIR = path.join(HERE, '.saves');
const SETTINGS_PATH = path.join(HERE, 'settings.json');
const CODEX_ROOT = path.join(HERE, '..', '..', 'worlds');
const WINDOW_CONFIG = path.join(HERE, '..', 'desktop', 'window.json');
const STRESS_APP = path.join(HERE, 'lab', 'stress-app.mjs');

const WINDOW_PRESETS = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1600, height: 1000 },
  { width: 1920, height: 1200 },
];

const DEFAULT_WINDOW = WINDOW_PRESETS[0];

function allocateLocalPort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function waitForHealth(url, timeoutMs = 12000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${url}health`, { signal: AbortSignal.timeout(500) });
      if (response.ok) return true;
    } catch {
      // 还没起来
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return false;
}

/** 实验性：按需启动一个独立 Node 子程序（压力测试 mod）。 */
function createLabWorker() {
  let child = null;
  let info = null;

  async function start() {
    if (child && child.exitCode === null && info) return { ...info, reused: true };

    const port = await allocateLocalPort();
    const proc = spawn(process.execPath, [STRESS_APP, '--port', String(port)], {
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      windowsHide: true,
    });
    child = proc;
    proc.stdout.resume();
    proc.stderr.resume();
    proc.once('exit', () => {
      if (child === proc) {
        child = null;
        info = null;
      }
    });

    const url = `http://127.0.0.1:${port}/`;
    const healthy = await waitForHealth(url);
    if (!healthy) {
      try { proc.kill(); } catch { /* 忽略 */ }
      throw new Error('压力测试子程序未能通过健康检查');
    }

    info = { port, url, pid: proc.pid, startedAt: Date.now() };
    return { ...info, reused: false };
  }

  function stop() {
    if (child) {
      try { child.kill(); } catch { /* 忽略 */ }
    }
    child = null;
    info = null;
  }

  function status() {
    return child && child.exitCode === null && info
      ? { running: true, ...info }
      : { running: false };
  }

  return { start, stop, status };
}

const STATIC_FILES = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/windows-core.mjs', ['windows-core.mjs', 'text/javascript; charset=utf-8']],
  ['/window-registry.mjs', ['window-registry.mjs', 'text/javascript; charset=utf-8']],
  ['/apps/demo/index.html', ['apps/demo/index.html', 'text/html; charset=utf-8']],
]);

const APPS_DIR = path.join(PUBLIC_DIR, 'apps');
const APP_MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

/** /apps/* 静态文件：可放独立玩法页面；只允许 apps 目录内的文件。 */
const SKINS_DIR = path.join(PUBLIC_DIR, 'skins');

/** 通用静态目录：只允许 dir 内文件。 */
async function serveDirFile(response, pathname, prefix, dir) {
  let rel;
  try {
    rel = decodeURIComponent(pathname.slice(prefix.length));
  } catch {
    return false;
  }
  if (!rel || rel.includes('\0')) return false;

  const target = path.resolve(dir, rel);
  if (target !== dir && !target.startsWith(dir + path.sep)) return false;

  try {
    const body = await readFile(target);
    const type = APP_MIME[path.extname(target).toLowerCase()] ?? 'application/octet-stream';
    response.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
    response.end(body);
    return true;
  } catch {
    return false;
  }
}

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
  const catalog = loadCatalog();
  const packs = new Map();

  for (const pack of catalog) {
    const meta = storyMetaOf(pack.content);
    packs.set(pack.content.id, { ...pack, meta, theme: buildTheme(pack.canon) });
  }

  const first = catalog[0];
  return {
    packs,
    repository: new FileSaveRepository(saveDir),
    theme: buildTheme(first.canon),
    seed,
    screen: 'menu',
    enabledPacks: PACK_CATALOG.map((pack) => pack.id),
    ui: { font: 'md', motion: true, skin: 'default' },
    contentId: null,
    runtime: null,
  };
}

function currentPack(app) {
  const pack = app.contentId ? app.packs.get(app.contentId) : null;
  if (!pack) {
    const error = new Error('没有选中的故事。');
    error.code = 'app.no_story';
    throw error;
  }
  return pack;
}

function startStory(app, contentId, seed) {
  if (!app.packs.has(contentId)) {
    const error = new Error(`没有这本书：${contentId}`);
    error.code = 'app.unknown_story';
    throw error;
  }

  const pack = app.packs.get(contentId);
  const required = pack.content.packs?.requires ?? [];
  const missing = required.filter((id) => !app.enabledPacks.includes(id));
  if (missing.length > 0) {
    const error = new Error(`这本书需要未启用的玩法包：${missing.join('、')}`);
    error.code = 'pack.missing';
    error.missing = missing;
    throw error;
  }
  if (Number.isInteger(seed)) app.seed = seed;

  app.contentId = contentId;
  app.runtime = createStoryRuntime({
    canon: pack.canon,
    content: pack.content,
    seed: app.seed,
    repository: app.repository,
    activityPacks: ACTIVITY_PACKS.filter((pack) => app.enabledPacks.includes(pack.id)),
  });
  app.runtime.open();
  app.screen = 'story';
}

function requireStory(app) {
  if (app.screen !== 'story' || !app.runtime) {
    const error = new Error('当前在书架，没有进行中的故事。');
    error.code = 'app.not_in_story';
    throw error;
  }
  return app.runtime;
}

async function readCodex(contentId = 'tavern') {
  for (const id of [contentId, 'tavern']) {
    try {
      const blocks = JSON.parse(await readFile(path.join(CODEX_ROOT, id, 'codex', 'entries.json'), 'utf8'));
      return loadCodex(blocks);
    } catch {
      // 试下一本
    }
  }
  return loadCodex([]);
}

async function appPayload(app, windowConfig = WINDOW_CONFIG, extra = {}) {
  const window = await readWindowSize(windowConfig);
  const saves = await app.repository.list();

  const savesByContent = {};
  for (const save of saves) {
    (savesByContent[save.contentId] ??= []).push(save);
  }

  const packs = [...app.packs.values()].map((pack) => ({ meta: pack.meta }));

  const payload = {
    screen: app.screen,
    paused: Boolean(app.paused),
    title: '故事书',
    theme: app.theme,
    window,
    windowPresets: WINDOW_PRESETS,
    menu: buildShelfModel({ packs, savesByContent }),
    codex: { entries: [] },
    packs: PACK_CATALOG.map((pack) => ({ ...pack, enabled: app.enabledPacks.includes(pack.id) })),
    settings: { ui: app.ui },
    saves,
  };

  if (app.screen === 'story' && app.runtime) {
    const pack = app.packs.get(app.contentId);
    payload.title = pack.content.title;
    payload.theme = pack.theme;
    payload.contentId = app.contentId;
    payload.time = pack.canon.time ?? { mode: 'action' };
    payload.view = app.runtime.view;
    payload.lastOutcome = app.runtime.lastOutcome;
    payload.finished = app.runtime.finished;
    payload.activity = app.runtime.activityView ?? null;
    payload.history = app.runtime.query({ kind: 'journal', limit: 80 });
  }

  const codex = await readCodex(app.contentId ?? 'tavern');
  payload.codex = {
    entries: codex.blocks
      .filter((block) => block.visibility === 'public')
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((block) => ({
        id: block.id,
        type: block.block,
        summary: block.summary,
        brief: block.brief,
        detail: block.detail,
        sections: block.sections,
        tables: block.tables,
        refs: block.refs,
        tags: block.tags,
      })),
  };

  return { ...payload, ...extra };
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

/** 简单常用操作：无检定、无活动、非对话（移动/打开/查看/等待）。 */
function simpleActionsOf(runtime) {
  const authored = new Map((runtime.node?.actions ?? []).map((action) => [action.id, action]));
  return runtime.choices.filter((choice) => {
    const action = authored.get(choice.id);
    if (!action) return false;
    if (action.kind === 'talk') return false;
    if (action.check) return false;
    if (action.activity) return false;
    return ['move', 'wait', 'search', 'use', 'custom'].includes(action.kind);
  });
}

/** 最近记录（闲置拍会标出来，让所有 AI 知道玩家在等/发呆）。 */
function recentLines(runtime, count = 4) {
  return runtime.state.transcript.slice(-count).map((entry) => {
    if (entry.meta?.idle) return '（玩家没有行动，发了一会儿呆；世界自己走过了一拍）' + entry.text;
    return entry.text;
  });
}

function rejectIfPaused(app, response) {
  if (!app.paused) return false;
  sendJson(response, 409, { error: { code: 'time.paused', message: '时间已暂停：先继续时间，再进行会推动时间的行动。' } });
  return true;
}

async function npcDialogue({ app, args, runtime, targetId, text }) {
  const npc = runtime.canon.npcs?.[targetId];
  if (!npc) {
    return { ok: false, status: 400, code: 'say.bad_target', message: '没有这个 NPC：' + targetId };
  }

  const scene = {
    title: runtime.view.sceneTitle,
    zone: runtime.view.scene?.zones?.find((zone) => zone.id === runtime.view.scene.scope?.id)?.name ?? '',
    description: runtime.view.scene?.zones?.find((zone) => zone.id === runtime.view.scene.scope?.id)?.description ?? '',
    entities: (runtime.view.scene?.entities ?? []).map((entity) => ({ id: entity.id, name: entity.name, at: entity.at })),
  };

  const reply = await speakToNpc({
    config: { base: args.llm.base, model: args.llm.model, apiKey: args.llm.key },
    npc: { name: npc.name, detail: npc.detail },
    knowledge: npc.knowledge ?? [],
    scene,
    text,
    recent: recentLines(runtime, 4),
    effectsAllowed: SPEAK_OPS,
  });

  if (!reply.ok) {
    return { ok: false, status: 422, code: 'npc.rejected', message: reply.error };
  }

  try {
    const outcome = runtime.submitImprov({ ...reply.value, speaker: npc.name, target: targetId });
    return { ok: true, outcome, target: targetId };
  } catch (error) {
    // 效果不合法就丢掉效果，保留这句回话
    try {
      const outcome = runtime.submitImprov({ ...reply.value, effects: [], speaker: npc.name, target: targetId });
      return { ok: true, outcome, target: targetId };
    } catch {
      return { ok: false, status: 422, code: 'npc.invalid_effect', message: error.message };
    }
  }
}

export function createServer(options = {}) {
  const args = {
    port: 4180,
    host: '127.0.0.1',
    seed: 7,
    saveDir: SAVE_DIR,
    windowConfig: WINDOW_CONFIG,
    settingsConfig: SETTINGS_PATH,
    llm: {
      base: process.env.OBSERVER_LLM_BASE ?? 'https://api.deepseek.com/v1',
      model: process.env.OBSERVER_LLM_MODEL ?? 'deepseek-flash',
      key: process.env.OBSERVER_LLM_KEY ?? '',
    },
    allowQuit: true,
    ...options,
  };

  let app = createApp(args.seed, args.saveDir);
  const lab = createLabWorker();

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

      // --- 实验性压力测试 mod：独立子程序、按需启动、端口由宿主分配 ---
      if (request.method === 'GET' && url.pathname === '/api/lab/stress/status') {
        sendJson(response, 200, { ok: true, ...lab.status() });
        return;
      }
      if (request.method === 'POST' && url.pathname === '/api/lab/stress/start') {
        await readJsonBody(request);
        try {
          const info = await lab.start();
          sendJson(response, 200, { ok: true, running: true, ...info });
        } catch (error) {
          sendJson(response, 500, { error: { code: 'lab.start_failed', message: error.message } });
        }
        return;
      }
      if (request.method === 'POST' && url.pathname === '/api/lab/stress/stop') {
        await readJsonBody(request);
        lab.stop();
        sendJson(response, 200, { ok: true, running: false });
        return;
      }

      if (request.method === 'GET' && url.pathname.startsWith('/apps/')) {
        if (await serveDirFile(response, url.pathname, '/apps/', APPS_DIR)) return;
      }

      if (request.method === 'GET' && url.pathname.startsWith('/skins/')) {
        if (await serveDirFile(response, url.pathname, '/skins/', SKINS_DIR)) return;
      }

      // --- 书架 ---
      if (request.method === 'GET' && (url.pathname === '/api/bootstrap' || url.pathname === '/api/menu')) {
        sendJson(response, 200, await appPayload(app, args.windowConfig));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/menu') {
        app.screen = 'menu';
        app.contentId = null;
        app.runtime = null;
        sendJson(response, 200, await appPayload(app, args.windowConfig));
        return;
      }

      // --- 开始 / 继续 / 读档 ---
      if (request.method === 'POST' && url.pathname === '/api/start') {
        const body = await readJsonBody(request);
        const contentId = typeof body.contentId === 'string' && body.contentId !== '' ? body.contentId : null;

        if (!contentId) {
          sendJson(response, 400, { error: { code: 'app.no_story', message: '需要 contentId（选一本书）。' } });
          return;
        }

        try {
          startStory(app, contentId, Number.isInteger(body.seed) ? body.seed : undefined);
        } catch (error) {
          sendJson(response, error.code === 'pack.missing' ? 409 : 404, { error: { code: error.code ?? 'app.unknown_story', message: error.message } });
          return;
        }

        if (body.saveId) {
          const loaded = await app.runtime.load(body.saveId);
          if (!loaded.ok) {
            app.screen = 'menu';
            app.runtime = null;
            app.contentId = null;
            sendJson(response, 409, { error: loaded.error });
            return;
          }
        }

        sendJson(response, 200, await appPayload(app, args.windowConfig));
        return;
      }

      if (request.method === 'GET' && url.pathname === '/api/saves') {
        const contentId = url.searchParams.get('contentId');
        const saves = await app.repository.list();
        sendJson(response, 200, {
          ok: true,
          value: contentId ? saves.filter((save) => save.contentId === contentId) : saves,
        });
        return;
      }

      // --- 故事内 ---
      if (request.method === 'GET' && url.pathname === '/api/journal') {
        const runtime = requireStory(app);
        const limit = Number.parseInt(url.searchParams.get('limit') ?? '20', 10);
        sendJson(response, 200, runtime.query({ kind: 'journal', limit: Number.isInteger(limit) ? limit : 20 }));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/observe') {
        const runtime = requireStory(app);
        if (rejectIfPaused(app, response)) return;
        const zone = runtime.view.scene?.zones?.find((item) => item.id === runtime.view.scene.scope?.id);
        const scene = {
          title: runtime.view.sceneTitle,
          zone: zone?.name ?? '',
          description: zone?.description ?? '',
          entities: (runtime.view.scene?.entities ?? []).map((entity) => ({ id: entity.id, name: entity.name, at: entity.at })),
          actions: runtime.choices.map((choice) => ({ id: choice.id, label: choice.label })),
        };

        let narration = '';
        if (args.llm.key) {
          try {
            narration = await observeScene({
              config: { base: args.llm.base, model: args.llm.model, apiKey: args.llm.key },
              scene,
              inventory: Object.entries(runtime.state.inventory ?? {})
                .filter(([, count]) => count > 0)
                .map(([id, count]) => ({ id, name: id.replace(/^item\./, ''), count })),
            });
          } catch {
            narration = '';
          }
        }
        if (!narration) narration = fallbackObserve(scene);

        const outcome = runtime.submitImprov({ outcome: 'success', narration, effects: [], actionId: 'observe' });
        sendJson(response, 200, await appPayload(app, args.windowConfig, { outcome, routed: 'observe' }));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/options') {
        const runtime = requireStory(app);
        if (!args.llm.key) {
          sendJson(response, 200, { options: [] });
          return;
        }

        const key = runtime.content.id + ':' + runtime.state.version;
        app.optionCache = app.optionCache ?? new Map();
        if (app.optionCache.has(key)) {
          sendJson(response, 200, { options: app.optionCache.get(key) });
          return;
        }

        const inventory = Object.entries(runtime.state.inventory ?? {})
          .filter(([, count]) => count > 0)
          .map(([id, count]) => ({ id, name: id.replace(/^item\./, ''), count }));

        const result = await suggestOptions({
          config: { base: args.llm.base, model: args.llm.model, apiKey: args.llm.key },
          scene: {
            title: runtime.view.sceneTitle,
            zone: runtime.view.scene?.zones?.find((zone) => zone.id === runtime.view.scene.scope?.id)?.name ?? '',
            description: runtime.view.scene?.zones?.find((zone) => zone.id === runtime.view.scene.scope?.id)?.description ?? '',
            entities: (runtime.view.scene?.entities ?? []).map((entity) => ({ id: entity.id, name: entity.name, at: entity.at, kind: entity.kind })),
          },
          actions: simpleActionsOf(runtime).map((choice) => ({ id: choice.id, label: choice.label })),
          inventory,
          recent: recentLines(runtime, 3),
        });

        const options = result.ok ? result.value : [];
        app.optionCache.set(key, options);
        sendJson(response, 200, { options });
        return;
      }

      if (request.method === 'GET' && url.pathname === '/api/questbook') {
        const runtime = requireStory(app);
        let book = null;
        try {
          book = JSON.parse(await readFile(path.join(CODEX_ROOT, app.contentId ?? 'tavern', 'questbook.json'), 'utf8'));
        } catch {
          book = null;
        }

        if (!book) {
          sendJson(response, 200, { title: '任务书', objectives: [], people: [] });
          return;
        }

        const open = (item) => !item.when || testCondition(runtime.state, item.when);
        const objectives = (book.objectives ?? []).filter(open).map((item) => ({ id: item.id, text: item.text }));
        const people = (book.people ?? []).filter(open).map((person) => ({
          npc: person.npc,
          name: person.name,
          role: person.role ?? '',
          notes: person.notes ?? [],
          relation: runtime.state.entities?.[person.npc]?.relation ?? null,
        }));

        sendJson(response, 200, { title: book.title ?? '任务书', objectives, people });
        return;
      }

      if (request.method === 'GET' && url.pathname === '/api/map') {
        const runtime = requireStory(app);
        const allNodes = runtime.registry.nodes instanceof Map
          ? [...runtime.registry.nodes.values()]
          : Object.values(runtime.registry.nodes ?? {});

        const nodes = allNodes.map((node) => ({
          id: node.id,
          title: node.title ?? node.id,
          ...(node.map ? { map: node.map } : {}),
        }));
        const edges = [];

        for (const node of allNodes) {
          for (const action of node.actions ?? []) {
            if (action.kind !== 'move' || !action.next) continue;
            edges.push({ from: node.id, to: action.next, label: action.label ?? '' });
          }
        }

        const currentZones = (runtime.view.scene?.zones ?? []).map((zone) => ({
          id: zone.id,
          name: zone.name,
          ...(zone.map ? { map: zone.map } : {}),
        }));
        sendJson(response, 200, { current: runtime.sceneId, nodes, edges, zones: currentZones, zone: runtime.state.location ?? null });
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/pause') {
        const body = await readJsonBody(request);
        app.paused = Boolean(body.paused);
        sendJson(response, 200, { paused: app.paused });
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/tick') {
        const runtime = requireStory(app);
        if (app.paused) {
          sendJson(response, 409, { error: { code: 'time.paused', message: '时间已暂停。' } });
          return;
        }
        const outcome = runtime.execute({ kind: 'wait' });
        const entry = runtime.state.transcript.at(-1);
        if (entry) entry.meta = { ...(entry.meta ?? {}), idle: true };
        sendJson(response, 200, await appPayload(app, args.windowConfig, { outcome, routed: 'idle' }));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/say') {
        const runtime = requireStory(app);
        if (rejectIfPaused(app, response)) return;
        const body = await readJsonBody(request);
        const text = String(body.text ?? '').trim();

        if (text === '') {
          sendJson(response, 400, { error: { code: 'say.empty', message: '说点什么吧。' } });
          return;
        }
        if (!args.llm.key) {
          sendJson(response, 503, { error: { code: 'llm.no_key', message: '没有配置模型密钥。' } });
          return;
        }

        const target = String(body.target ?? 'world');

        if (target.startsWith('npc.')) {
          const result = await npcDialogue({ app, args, runtime, targetId: target, text });
          if (!result.ok) {
            sendJson(response, result.status, { error: { code: result.code, message: result.message } });
            return;
          }
          sendJson(response, 200, await appPayload(app, args.windowConfig, { outcome: result.outcome, routed: 'npc', target }));
          return;
        }

        const inventory = Object.entries(runtime.state.inventory ?? {})
          .filter(([, count]) => count > 0)
          .map(([id, count]) => ({ id, name: id.replace(/^item\./, ''), count }));

        let proposal = await proposeImprov({
          config: { base: args.llm.base, model: args.llm.model, apiKey: args.llm.key },
          text,
          scene: {
            title: runtime.view.sceneTitle,
            zone: runtime.view.scene?.zones?.find((zone) => zone.id === runtime.view.scene.scope?.id)?.name ?? '',
            description: runtime.view.scene?.zones?.find((zone) => zone.id === runtime.view.scene.scope?.id)?.description ?? '',
            entities: (runtime.view.scene?.entities ?? []).map((entity) => ({ id: entity.id, name: entity.name, at: entity.at })),
            exits: (runtime.view.scene?.exits ?? []).map((exit) => ({ id: exit.id ?? exit.label, label: exit.label })),
            actions: simpleActionsOf(runtime).map((choice) => ({ id: choice.id, label: choice.label })),
          },
          inventory,
          band: '相持',
          allowed: ['auto-success', 'success', 'costly-success', 'failure', 'disaster', 'miracle'],
          allowedOps: EFFECT_OPS,
          recent: recentLines(runtime, 4),
        });

        if (!proposal.ok) {
          // 不重试：清洗掉字段不全的 effect，保留模型给出的结局与叙述
          proposal = validateObserverOutput(sanitizeEffects(proposal.raw, EFFECT_OPS), {
            allowed: ['auto-success', 'success', 'costly-success', 'failure', 'disaster', 'miracle'],
            allowedOps: EFFECT_OPS,
          });
        }

        if (!proposal.ok) {
          proposal = await proposeImprov({
            config: { base: args.llm.base, model: args.llm.model, apiKey: args.llm.key },
            text,
            scene: {
            title: runtime.view.sceneTitle,
            zone: runtime.view.scene?.zones?.find((zone) => zone.id === runtime.view.scene.scope?.id)?.name ?? '',
            description: runtime.view.scene?.zones?.find((zone) => zone.id === runtime.view.scene.scope?.id)?.description ?? '',
            entities: (runtime.view.scene?.entities ?? []).map((entity) => ({ id: entity.id, name: entity.name, at: entity.at })),
            exits: (runtime.view.scene?.exits ?? []).map((exit) => ({ id: exit.id ?? exit.label, label: exit.label })),
            actions: simpleActionsOf(runtime).map((choice) => ({ id: choice.id, label: choice.label })),
          },
            inventory,
            band: '相持',
            allowed: ['auto-success', 'success', 'costly-success', 'failure', 'disaster', 'miracle'],
            allowedOps: EFFECT_OPS,
            retryHint: proposal.error,
          });
        }

        if (!proposal.ok) {
          sendJson(response, 422, { error: { code: 'observer.rejected', message: proposal.error } });
          return;
        }

        // refs 命中可用动作 → 走确定性命令，和点选项完全一致
        const matched = matchChoice(proposal.value.refs, runtime.choices);
        if (matched) {
          const nodeAction = runtime.node?.actions?.find((action) => action.id === matched.id);
          if (matched.kind === 'talk' && nodeAction?.npcId) {
            const result = await npcDialogue({ app, args, runtime, targetId: nodeAction.npcId, text });
            if (result.ok) {
              sendJson(response, 200, await appPayload(app, args.windowConfig, { outcome: result.outcome, routed: 'npc', target: result.target }));
              return;
            }
          }
          if (simpleActionsOf(runtime).some((choice) => choice.id === matched.id)) {
            const outcome = runtime.execute({ kind: 'choose', choiceId: matched.id });
            sendJson(response, 200, await appPayload(app, args.windowConfig, { outcome, routed: 'action' }));
            return;
          }
          // 其它作者操作不执行，继续走即兴
        }

        let outcome;
        try {
          outcome = runtime.submitImprov(proposal.value);
        } catch (error) {
          try {
            outcome = runtime.submitImprov({ ...proposal.value, effects: [] });
          } catch {
            sendJson(response, 422, { error: { code: 'observer.invalid_effect', message: error.message } });
            return;
          }
        }
        sendJson(response, 200, await appPayload(app, args.windowConfig, { outcome, routed: 'improv' }));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/command') {
        if (rejectIfPaused(app, response)) return;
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

      // --- 设置 ---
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

      if (request.method === 'POST' && url.pathname === '/api/settings') {
        const body = await readJsonBody(request);
        app.ui = { ...app.ui, ...(body.ui ?? {}) };
        await writeSettings({ enabledPacks: app.enabledPacks, ui: app.ui }, args.settingsConfig);
        sendJson(response, 200, await appPayload(app, args.windowConfig));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/packs') {
        const body = await readJsonBody(request);
        const known = PACK_CATALOG.some((pack) => pack.id === body.id);
        if (!known) {
          sendJson(response, 404, { error: { code: 'pack.unknown', message: `没有这个玩法包：${body.id}` } });
          return;
        }
        app.enabledPacks = body.enabled
          ? [...new Set([...app.enabledPacks, body.id])]
          : app.enabledPacks.filter((id) => id !== body.id);
        await writeSettings({ enabledPacks: app.enabledPacks }, args.settingsConfig);
        sendJson(response, 200, await appPayload(app, args.windowConfig));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/quit') {
        sendJson(response, 200, { ok: true });
        if (args.allowQuit) setTimeout(() => process.exit(0), 120);
        return;
      }

      sendJson(response, 404, { error: { code: 'web.not_found', message: `没有这个路由：${url.pathname}` } });
    } catch (error) {
      const status = error.code === 'app.not_in_story' ? 409 : 400;
      sendJson(response, status, { error: { code: error.code ?? 'web.bad_request', message: error.message } });
    }
  });
  server.on('close', () => lab.stop());

  return {
    server,
    async listen() {
      const settings = await readSettings(args.settingsConfig);
      app.enabledPacks = settings.enabledPacks;
      app.ui = settings.ui;

      if (settings.llm && settings.llm.key) {
        args.llm = { ...args.llm, ...settings.llm };
      }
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
  console.log(`[storybook] web host: http://${address.address}:${address.port}/`);
  console.log(`[storybook] 存档目录: ${SAVE_DIR}`);
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(`\n[storybook] ${error.message}\n`);
    process.exitCode = 1;
  });
}

export { createApp, startStory, appPayload, WINDOW_PRESETS };
