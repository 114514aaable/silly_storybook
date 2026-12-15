import assert from 'node:assert/strict';
import test from 'node:test';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const HERE = import.meta.dirname;
const ROOT = path.join(HERE, '..');
const DOCS = path.join(ROOT, 'docs', 'code');

function exportedNames(source) {
  const names = new Set();
  for (const match of source.matchAll(/export\s+(?:async\s+)?function\s+([A-Za-z0-9_$]+)/g)) names.add(match[1]);
  for (const match of source.matchAll(/export\s+(?:const|let|var|class)\s+([A-Za-z0-9_$]+)/g)) names.add(match[1]);
  for (const match of source.matchAll(/export\s*\{([^}]+)\}/g)) {
    for (const part of match[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop().trim();
      if (name) names.add(name);
    }
  }
  return names;
}

test('代码作用清单：清单里记录的导出必须仍然存在', async () => {
  const files = (await readdir(DOCS)).filter((name) => name.endsWith('.md'));
  assert.ok(files.length >= 5, '至少应生成 5 组代码清单');

  const missing = [];
  for (const doc of files) {
    const text = await readFile(path.join(DOCS, doc), 'utf8');
    const sections = text.split(/^## /m).slice(1);

    for (const section of sections) {
      const [fileLine, ...rest] = section.split('\n');
      const file = fileLine.trim();
      if (!file || !/\.(mjs|js)$/.test(file)) continue;

      const exportLine = rest.find((line) => line.startsWith('导出：'));
      if (!exportLine) continue;
      const names = exportLine.replace('导出：', '').split(',').map((name) => name.trim()).filter((name) => name && name !== '（无）');
      if (names.length === 0) continue;

      const source = await readFile(path.join(ROOT, ...file.split('/')), 'utf8');
      const actual = exportedNames(source);
      for (const name of names) {
        if (!actual.has(name)) missing.push(`${file}: ${name}`);
      }
    }
  }

  assert.deepEqual(missing, [], '这些导出在源码里找不到了（被误删？）');
});

test('代码作用清单：关键文件都在清单里', async () => {
  const all = (await Promise.all(
    (await readdir(DOCS)).filter((n) => n.endsWith('.md')).map((n) => readFile(path.join(DOCS, n), 'utf8')),
  )).join('\n');

  for (const file of [
    'runtime/story-runtime.mjs',
    'runtime/observer.mjs',
    'runtime/improv.mjs',
    'runtime/options.mjs',
    'runtime/npc-ai.mjs',
    'hosts/web/public/app.js',
    'hosts/web/public/windows-core.mjs',
    'hosts/web/public/window-registry.mjs',
    'hosts/web/server.mjs',
  ]) {
    assert.ok(all.includes(file), `清单里缺少 ${file}（重新运行 node tools/gen-code-map.mjs）`);
  }
});
