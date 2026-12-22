#!/usr/bin/env node
/**
 * 压力测试 mod 的子程序：独立 Node 进程 + 自己的端口 + 自己的页面。
 *
 * 由 Storybook 宿主按需启动（/api/lab/stress/start）。
 * 页面通过 postMessage（storybook-window/1 / channel=stress）与母程序双向通信。
 * 这是实验/测试代码，不进入游戏引擎，也不依赖 Storybook 源码。
 */
import http from 'node:http';
import process from 'node:process';

function argValue(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
}

const port = Number.parseInt(argValue('--port') ?? '', 10);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('[stress-app] 需要 --port <1-65535>');
  process.exit(1);
}

const PAGE = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>压力测试 · 子程序</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; }
  body {
    display: flex; flex-direction: column; gap: 10px;
    padding: 12px; background: #15110d; color: #eadfce;
    font: 13px/1.5 "Microsoft YaHei", system-ui, sans-serif;
    overflow: hidden;
  }
  h2 { margin: 0; font-size: 14px; color: #e0a458; font-weight: 600; }
  .hint { font-size: 11px; color: #8c7d6b; }
  .toolbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  button {
    padding: 6px 12px; border: 1px solid rgba(224,164,88,.35);
    background: rgba(224,164,88,.08); color: #eadfce; cursor: pointer;
  }
  button:hover { border-color: #e0a458; background: rgba(224,164,88,.16); }
  .board { display: grid; grid-template-columns: repeat(3, 56px); gap: 6px; }
  .cell {
    height: 46px; padding: 0; font-size: 13px; color: #eadfce;
    border: 1px solid rgba(224,164,88,.25); background: rgba(255,255,255,.04);
  }
  .cell.is-hit { background: rgba(224,164,88,.42); color: #1b1209; }
  .child-log {
    flex: 1 1 auto; min-height: 80px; overflow: auto; padding: 8px;
    border: 1px solid rgba(224,164,88,.15); background: rgba(0,0,0,.25);
    font: 11px/1.55 Consolas, "Courier New", monospace; white-space: pre-wrap;
  }
  .line { padding: 1px 0; }
</style>
</head>
<body>
  <h2>压力测试 · 子程序（独立 Node 进程）</h2>
  <div class="hint">我是另一个程序：有自己的端口 __PORT__ 和自己的页面。<br>点击下面任意格子，我会记录点击并把事件发给母程序；母程序确认后我也会记下来。</div>
  <div class="toolbar">
    <button id="childBurst" type="button">连发 5 次点击</button>
  </div>
  <div class="board" aria-label="测试棋盘">
    <button type="button" class="cell" data-cell="A1">A1</button>
    <button type="button" class="cell" data-cell="A2">A2</button>
    <button type="button" class="cell" data-cell="A3">A3</button>
    <button type="button" class="cell" data-cell="B1">B1</button>
    <button type="button" class="cell" data-cell="B2">B2</button>
    <button type="button" class="cell" data-cell="B3">B3</button>
    <button type="button" class="cell" data-cell="C1">C1</button>
    <button type="button" class="cell" data-cell="C2">C2</button>
    <button type="button" class="cell" data-cell="C3">C3</button>
  </div>
  <div class="child-log" id="childLog" aria-live="polite"></div>
<script>
(function () {
  var logEl = document.getElementById('childLog');
  var seq = 0;

  function log(text) {
    var line = document.createElement('div');
    line.className = 'line';
    line.textContent = '[子程序 ' + new Date().toLocaleTimeString() + '] ' + text;
    logEl.appendChild(line);
    logEl.scrollTop = logEl.scrollHeight;
    while (logEl.children.length > 200) logEl.firstElementChild.remove();
  }

  function envelope(type, payload, id) {
    var message = { protocol: 'storybook-window/1', channel: 'stress', type: type, payload: payload || {} };
    if (id) message.id = id;
    return message;
  }

  function send(type, payload, id) {
    if (window.parent && window.parent !== window) window.parent.postMessage(envelope(type, payload, id), '*');
  }

  function sendClick(payload) {
    seq += 1;
    var id = 'c' + seq;
    log('我点击了：' + JSON.stringify(payload) + '（' + id + '）');
    send('child-click', payload, id);
  }

  document.querySelectorAll('[data-cell]').forEach(function (button) {
    button.addEventListener('click', function () {
      button.classList.add('is-hit');
      setTimeout(function () { button.classList.remove('is-hit'); }, 180);
      sendClick({ cell: button.dataset.cell, at: Date.now() });
    });
  });

  document.getElementById('childBurst').addEventListener('click', function () {
    for (var i = 1; i <= 5; i++) {
      setTimeout(function (n) { return function () { sendClick({ burst: n, at: Date.now() }); }; }(i), i * 80);
    }
  });

  window.addEventListener('message', function (event) {
    if (event.source !== window.parent) return;
    var data = event.data || {};
    if (data.protocol !== 'storybook-window/1' || data.channel !== 'stress') return;
    if (data.type === 'parent-click') {
      log('收到母程序点击（' + data.id + '）：' + JSON.stringify(data.payload));
      send('child-ack', { received: true, at: Date.now() }, data.id);
    } else if (data.type === 'parent-ack') {
      log('母程序确认收到 ' + data.id + '：' + JSON.stringify(data.payload));
    }
  });

  send('ready', { at: Date.now() });
})();
</script>
</body>
</html>`;

const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1');

  if (url.pathname === '/health') {
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    response.end(JSON.stringify({ ok: true, pid: process.pid }));
    return;
  }

  if (url.pathname === '/' || url.pathname === '/index.html') {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    response.end(PAGE.replace('__PORT__', String(port)));
    return;
  }

  response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  response.end('not found');
});

function shutdown() {
  try { server.close(); } catch { /* 忽略 */ }
  process.exit(0);
}

server.listen(port, '127.0.0.1', () => {
  console.log(`[stress-app] pid=${process.pid} http://127.0.0.1:${port}/`);
});

// 母程序退出（IPC 断开）时子程序也退出，避免留下孤儿进程。
process.on('disconnect', shutdown);
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
