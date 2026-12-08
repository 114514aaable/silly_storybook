#!/usr/bin/env node
/**
 * Web 宿主：零依赖 HTTP 适配器（docs/07 模式 5）。
 *
 * 浏览器只做两件事：GET 投影、POST 命令。业务全在 StoryRuntime。
 * 不 import 框架、不跑构建、不联网。
 *
 *   node storybook/hosts/web/server.mjs                默认 127.0.0.1:4180
 *   node storybook/hosts/web/server.mjs --port 4200 --seed 7
 */

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { loadTavern } from '../../content/loader.mjs';
import { createStoryRuntime } from '../../runtime/bootstrap.mjs';
import { FileSaveRepository } from '../file-save-repository.mjs';
import { buildTheme } from './theme.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(HERE, 'public');
const SAVE_DIR = path.join(HERE, '.saves');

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

function createGame(seed, saveDir = SAVE_DIR) {
  const { canon, content } = loadTavern();
  const repository = new FileSaveRepository(saveDir);
  const runtime = createStoryRuntime({ canon, content, seed, repository });
  runtime.open();
  return { canon, content, runtime, repository, theme: buildTheme(canon) };
}

function gamePayload(game, extra = {}) {
  return {
    title: game.content.title,
    view: game.runtime.view,
    theme: game.theme,
    lastOutcome: game.runtime.lastOutcome,
    finished: game.runtime.finished,
    ...extra,
  };
}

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
  const args = { port: 4180, host: '127.0.0.1', seed: 7, saveDir: SAVE_DIR, ...options };
  let game = createGame(args.seed, args.saveDir);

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

      // --- 只读投影 ---
      if (request.method === 'GET' && url.pathname === '/api/bootstrap') {
        sendJson(response, 200, gamePayload(game));
        return;
      }

      if (request.method === 'GET' && url.pathname === '/api/journal') {
        const limit = Number.parseInt(url.searchParams.get('limit') ?? '20', 10);
        sendJson(response, 200, game.runtime.query({ kind: 'journal', limit: Number.isInteger(limit) ? limit : 20 }));
        return;
      }

      if (request.method === 'GET' && url.pathname === '/api/saves') {
        sendJson(response, 200, await game.runtime.list());
        return;
      }

      // --- 命令 ---
      if (request.method === 'POST' && url.pathname === '/api/command') {
        const body = await readJsonBody(request);
        const outcome = game.runtime.execute(body.command);
        sendJson(response, 200, gamePayload(game, { outcome }));
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/save') {
        const body = await readJsonBody(request);
        const result = await game.runtime.save(body.name);
        sendJson(response, 200, { result, view: game.runtime.view });
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/load') {
        const body = await readJsonBody(request);
        const result = await game.runtime.load(body.name);
        sendJson(response, 200, { result, ...gamePayload(game) });
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/reset') {
        const body = await readJsonBody(request);
        const seed = Number.isInteger(body.seed) ? body.seed : args.seed;
        game = createGame(seed, args.saveDir);
        sendJson(response, 200, gamePayload(game));
        return;
      }

      sendJson(response, 404, { error: { code: 'web.not_found', message: `没有这个路由：${url.pathname}` } });
    } catch (error) {
      sendJson(response, 400, { error: { code: 'web.bad_request', message: error.message } });
    }
  });

  return {
    server,
    listen() {
      return new Promise((resolve) => {
        server.listen(args.port, args.host, () => resolve(server.address()));
      });
    },
    get game() {
      return game;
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

export { gamePayload, createGame };
