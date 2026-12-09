#!/usr/bin/env node
/**
 * 静态预览：把一份真实的 DialogueView + theme 内联进 index.html。
 *
 * 用途：没有服务也能截图对比布局（像素级验收），不参与正常游玩。
 *
 *   node storybook/hosts/web/snapshot.mjs
 *   node storybook/hosts/web/snapshot.mjs --play arrival.observe,arrival.enter --out preview.html
 */

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { loadPack } from '../../content/loader.mjs';
import { STORY_PACKS } from '../../content/catalog.mjs';
import { createStoryRuntime } from '../../runtime/bootstrap.mjs';
import { buildTheme } from './theme.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(HERE, 'public');

const DEFAULT_PLAY = ['arrival.observe', 'arrival.enter'];

function parseArgs(argv) {
  const options = { seed: 7, play: DEFAULT_PLAY, content: 'tavern', out: path.join(PUBLIC, 'preview.html') };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--seed') {
      options.seed = Number.parseInt(argv[index + 1] ?? '', 10);
      index += 1;
    } else if (arg === '--play') {
      options.play = String(argv[index + 1] ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean);
      index += 1;
    } else if (arg === '--content') {
      options.content = String(argv[index + 1] ?? 'tavern');
      index += 1;
    } else if (arg === '--out') {
      options.out = path.resolve(argv[index + 1] ?? '');
      index += 1;
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const pack = STORY_PACKS.find((item) => item.content.id === options.content) ?? STORY_PACKS[0];
  const { canon, content } = loadPack(pack);
  const runtime = createStoryRuntime({ canon, content, seed: options.seed });
  runtime.open();

  for (const actionId of options.play) {
    const choice = runtime.availableAction(actionId);
    if (!choice) continue;
    runtime.execute({ kind: 'choose', choiceId: choice.id });
  }

  const payload = {
    screen: 'story',
    title: content.title,
    view: runtime.view,
    theme: buildTheme(canon),
    lastOutcome: runtime.lastOutcome,
    finished: runtime.finished,
  };

  const html = await readFile(path.join(PUBLIC, 'index.html'), 'utf8');
  const data = JSON.stringify(payload).replace(/</g, '\\u003c');
  const injected = html.replace(
    '<script src="./app.js"></script>',
    `<script>window.__STORY__ = ${data};</script>\n<script src="./app.js"></script>`,
  );

  await writeFile(options.out, injected, 'utf8');
  console.log(`[storybook] 静态预览：${options.out}`);
  console.log(`[storybook] 场景：${runtime.view.sceneId}　拍：${runtime.view.tick}`);
}

main().catch((error) => {
  console.error(`\n[storybook] ${error.message}\n`);
  process.exitCode = 1;
});
