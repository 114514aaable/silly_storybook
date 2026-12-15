/**
 * 生成代码作用清单：每个模块组输出一份 docs/code/<group>.md。
 *
 *   node tools/gen-code-map.mjs
 *
 * 清单列出：每个源码文件的用途（文件头注释）与导出符号。
 * tests/code-map.test.mjs 会校验清单里的导出仍然存在——清单也是防误删的守门人。
 */
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'docs', 'code');

const GROUPS = [
  { id: 'contracts', title: '契约层 contracts', dirs: ['contracts'] },
  { id: 'runtime', title: '运行时 runtime', dirs: ['runtime'] },
  { id: 'codex', title: '图鉴与世界 codex / memory / context / narrate', dirs: ['codex', 'memory', 'context', 'narrate'] },
  { id: 'content', title: '内容与设定 content / canon / worlds', dirs: ['content', 'canon', 'worlds'] },
  { id: 'hosts', title: '宿主 hosts', dirs: ['hosts'] },
  { id: 'tests', title: '测试 tests', dirs: ['tests'] },
  { id: 'tools', title: '工具 tools', dirs: ['tools'] },
];

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', '.saves', 'obj', 'bin', '.dsh-vision-router']);

async function walk(dir, out = []) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }

  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, out);
    else if (/\.(mjs|js|json|css|html)$/.test(entry.name) && !entry.name.startsWith('.')) out.push(full);
  }
  return out;
}

function headComment(source) {
  const block = source.match(/\/\*\*([\s\S]*?)\*\//);
  if (block) {
    const lines = block[1].split('\n').map((line) => line.replace(/^\s*\* ?/, '').trim()).filter(Boolean);
    return lines.slice(0, 3).join(' / ');
  }
  const line = source.match(/^\/\/\s*(.+)$/m);
  return line ? line[1].trim() : '';
}

function exportsOf(source) {
  const names = new Set();

  for (const match of source.matchAll(/export\s+(?:async\s+)?function\s+([A-Za-z0-9_$]+)/g)) names.add(match[1]);
  for (const match of source.matchAll(/export\s+(?:const|let|var|class)\s+([A-Za-z0-9_$]+)/g)) names.add(match[1]);
  for (const match of source.matchAll(/export\s*\{([^}]+)\}/g)) {
    for (const part of match[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop().trim();
      if (name) names.add(name);
    }
  }

  return [...names].sort();
}

await mkdir(OUT, { recursive: true });

for (const group of GROUPS) {
  const files = [];

  for (const dir of group.dirs) {
    const list = await walk(path.join(ROOT, ...dir.split('/')));
    for (const file of list) files.push(file);
  }

  files.sort();
  const rows = [];

  for (const file of files) {
    const relative = path.relative(ROOT, file).replaceAll('\\', '/');
    const source = await readFile(file, 'utf8');
    const exports = exportsOf(source);
    const purpose = headComment(source);

    rows.push({
      relative,
      purpose,
      exports,
    });
  }

  const lines = [`# 代码作用清单 · ${group.title}`, '', '> 自动生成：`node tools/gen-code-map.mjs`。删导出前先看这里；`tests/code-map.test.mjs` 会校验清单里的导出仍然存在。', ''];

  for (const row of rows) {
    lines.push(`## ${row.relative}`, '');
    if (row.purpose) lines.push(`用途：${row.purpose}`, '');
    lines.push(row.exports.length > 0 ? `导出：${row.exports.join(', ')}` : '导出：（无）', '');
  }

  await writeFile(path.join(OUT, `${group.id}.md`), lines.join('\n'), 'utf8');
  console.log(`${group.id}.md  ${rows.length} files`);
}
