import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const HERE = import.meta.dirname;
const PUBLIC = path.join(HERE, '..', 'hosts', 'web', 'public');

async function readApp() {
  return readFile(path.join(PUBLIC, 'app.js'), 'utf8');
}

async function readHtml() {
  return readFile(path.join(PUBLIC, 'index.html'), 'utf8');
}

test('前端关键函数都在（防止切片替换误删）', async () => {
  const app = await readApp();
  const required = [
    'applyPayload', 'sendCommand', 'applyTheme', 'render', 'bind', 'boot',
    'renderChoices', 'requestOptions', 'renderPanels', 'renderLog', 'renderGame',
    'openCodex', 'closeCodex', 'initDock', 'installWindowDrag', 'ensureChrome',
    'refreshMap', 'renderMapWindows', 'buildPointMapSvg', 'showFatal',
  ];
  const missing = required.filter((name) => !app.includes(`function ${name}(`) && !app.includes(`function ${name} (`) && !app.includes(`async function ${name}(`));
  assert.deepEqual(missing, []);
});

test('关键函数的调用点都能找到定义', async () => {
  const app = await readApp();
  const called = ['applyPayload', 'applyTheme', 'sendCommand', 'refreshMap', 'renderChoices', 'renderPanels'];
  for (const name of called) {
    assert.ok(app.includes(`function ${name}(`) || app.includes(`async function ${name}(`), `${name} 有调用但没定义`);
  }
});

test('页面关键元素 id 都在', async () => {
  const html = await readHtml();
  const ids = [
    'menuScreen', 'gameScreen', 'mainMenu', 'shelf', 'codexOverlay', 'choiceList',
    'intentInput', 'intentTarget', 'btnWait', 'btnObserve', 'thinking',
  ];
  for (const id of ids) {
    assert.ok(html.includes(`id="${id}"`), `缺少元素 #${id}`);
  }
});
