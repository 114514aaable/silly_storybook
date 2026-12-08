#!/usr/bin/env node
/**
 * Storybook CLI 适配器（docs/07 模式 5）。
 *
 * 它只做三件事：把输入解析成 StoryCommand、把 Outcome/DialogueView 念出来、
 * 把存档交给 repository。没有规则、没有状态写入、没有 AI。
 *
 *   node storybook/hosts/cli/main.mjs                交互
 *   node storybook/hosts/cli/main.mjs --demo         跑一段固定脚本（自检/演示）
 *   node storybook/hosts/cli/main.mjs --seed 3       指定骰子种子
 */

import process from 'node:process';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { loadTavern } from '../../content/loader.mjs';
import { createStoryRuntime } from '../../runtime/bootstrap.mjs';
import { FileSaveRepository } from '../file-save-repository.mjs';
import {
  renderChoices,
  renderClockBar,
  renderFeedback,
  renderHeader,
  renderJournal,
  renderSaveList,
  renderScene,
  renderStatus,
} from './render.mjs';

const RULE = '─'.repeat(64);
const SAVE_DIRECTORY = path.join(import.meta.dirname, '.saves');

const HELP = [
  RULE,
  '  指令',
  RULE,
  '  数字        选择一个行动',
  '  0 / 回车    什么也不做，让时间过去一拍',
  '  s           看状态（时钟 / 线索 / 行动数）',
  '  t           看最近 10 条记录',
  '  save [名字] 存档（默认用当前回合数命名）',
  '  load [名字] 读档',
  '  saves       列出存档',
  '  h           帮助',
  '  q           离开',
  RULE,
].join('\n');

const DEMO_SCRIPT = [
  'arrival.observe',
  'arrival.listen',
  'arrival.enter',
  'rumor.talk_innkeeper',
  'rumor.talk_innkeeper',
  'rumor.ask_merchant',
  'rumor.search_crate',
  'rumor.go_corner',
  'rumor.corner_table',
  'rumor.return_bar',
  'rumor.leave_normal',
];

function parseArgs(argv) {
  const options = { demo: false, seed: 7, help: false, saveDir: SAVE_DIRECTORY };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--demo') options.demo = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--seed') {
      const value = Number.parseInt(argv[index + 1] ?? '', 10);
      if (!Number.isInteger(value)) throw new Error('--seed 需要一个整数');
      options.seed = value;
      index += 1;
    } else if (arg === '--save-dir') {
      const value = argv[index + 1];
      if (!value) throw new Error('--save-dir 需要目录');
      options.saveDir = path.resolve(value);
      index += 1;
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  return options;
}

function boot(seed, repository) {
  const { canon, content } = loadTavern();
  const runtime = createStoryRuntime({ canon, content, seed, repository });
  const opened = runtime.open();
  return { runtime, opened };
}

function write(line = '') {
  process.stdout.write(`${line}\n`);
}

function writeOutcome(outcome) {
  if (outcome.roll) {
    write(
      `  〔检定 d10=${outcome.roll.rolled} 修正 ${outcome.roll.bonus >= 0 ? '+' : ''}${outcome.roll.bonus} = ` +
        `${outcome.roll.total}，DC ${outcome.roll.dc} → ${outcome.roll.success ? '成功' : '失败'}〕`,
    );
  }
  if (outcome.error) {
    write(`  〔拒绝 · ${outcome.error.code}${outcome.error.retryable ? ' · 可重试' : ''}〕`);
  }
  write(renderFeedback(outcome.feedback));
}

function writeTickline(view) {
  write('');
  write(`  〔第 ${view.day} 天 · ${view.phase}〕${renderClockBar(view)}`);
}

/**
 * 输入适配器（hosts 层该干的事）。
 *
 * TTY：交给 readline。
 * 管道/重定向：readline 在第二行之后不会再有 question 解决（Node 的已知行为），
 * 所以直接把 stdin 读成行数组。这样 `echo ... | node main.mjs` 也能完整跑完。
 */
async function createInput() {
  if (process.stdin.isTTY) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    return {
      async ask(prompt) {
        return rl.question(prompt);
      },
      close() {
        rl.close();
      },
    };
  }

  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  const lines = Buffer.concat(chunks).toString('utf8').split(/\r?\n/);
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  let cursor = 0;

  return {
    async ask(prompt) {
      process.stdout.write(prompt);
      if (cursor >= lines.length) return null;
      const line = lines[cursor];
      cursor += 1;
      process.stdout.write(`${line}\n`);
      return line;
    },
    close() {},
  };
}

async function playInteractive(seed, repository) {
  const { runtime, opened } = boot(seed, repository);
  let view = opened.view;

  write(RULE);
  write(`  《${runtime.content.title}》 · Storybook M0 文本宿主`);
  write('  输入 h 看指令；输入 q 离开。');
  write(RULE);

  write(renderHeader(view, runtime.content.title));
  writeOutcome(opened.outcome);
  write(renderScene(view));

  const io = await createInput();

  try {
    for (;;) {
      if (view.finished) {
        writeEnding(view);
        break;
      }

      write(renderChoices(view));

      const raw = await io.ask('\n  > ');
      if (raw === null) {
        write('');
        write('  （输入结束。）');
        break;
      }
      const answer = raw.trim();

      if (answer === 'q' || answer === 'quit') break;

      if (answer === 'h' || answer === '?') {
        write(HELP);
        continue;
      }
      if (answer === 's') {
        write(renderStatus(view));
        continue;
      }
      if (answer === 't') {
        write(renderJournal(runtime.query({ kind: 'journal' })));
        continue;
      }
      if (answer === 'saves') {
        const listed = await runtime.list();
        write(listed.ok ? renderSaveList(listed.value) : `  读列表失败：${listed.error.code} ${listed.error.message}`);
        continue;
      }
      if (answer.startsWith('save')) {
        const name = answer.slice(4).trim() || `turn-${view.version}`;
        const result = await runtime.save(name);
        if (!result.ok) {
          write(`  存档失败：${result.error.code} ${result.error.message}`);
          continue;
        }
        const { id, state, events } = result.value;
        write(`  已存档：${id}（第 ${state.turn} 回合，${events.length} 条事件）`);
        continue;
      }
      if (answer.startsWith('load')) {
        const name = answer.slice(4).trim();
        const listed = await runtime.list();
        if (!name) {
          write(listed.ok ? renderSaveList(listed.value) : `  读列表失败：${listed.error.message}`);
          continue;
        }
        const result = await runtime.load(name);
        if (!result.ok) {
          write(`  读档失败：${result.error.code} ${result.error.message}`);
          continue;
        }
        view = result.value;
        write(renderHeader(view, runtime.content.title));
        write(renderScene(view));
        continue;
      }

      let outcome;
      if (answer === '' || answer === '0') {
        outcome = runtime.execute({ kind: 'wait', expectedVersion: view.version });
      } else {
        const index = Number.parseInt(answer, 10);
        if (!Number.isInteger(index) || index < 1 || index > view.choices.length) {
          write('  没有这个选项。');
          continue;
        }
        const choice = view.choices[index - 1];
        outcome = runtime.execute({ kind: 'choose', choiceId: choice.id, expectedVersion: view.version });
      }

      writeOutcome(outcome);
      if (!outcome.accepted) continue;

      view = runtime.view;
      write(renderScene(view));
      if (!view.finished) writeTickline(view);
    }
  } finally {
    io.close();
  }
}

function writeEnding(view) {
  write('');
  write(RULE);
  write('  故事到这里。');
  write(RULE);
  write(renderStatus(view));
}

async function runDemo(seed) {
  const { runtime, opened } = boot(seed, null);

  write(RULE);
  write(`  《${runtime.content.title}》 · demo（seed=${seed}）`);
  write(RULE);
  write(renderHeader(opened.view, runtime.content.title));
  writeOutcome(opened.outcome);

  for (const actionId of DEMO_SCRIPT) {
    if (runtime.finished) break;
    const choice = runtime.availableAction(actionId);
    if (!choice) {
      write('');
      write(`  （跳过：${actionId} 现在不可用）`);
      continue;
    }
    writeOutcome(runtime.execute({ kind: 'choose', choiceId: choice.id, expectedVersion: runtime.state.version }));
  }

  if (!runtime.finished) {
    const exit = runtime.choices.find((choice) => choice.id.includes('leave'));
    if (exit) {
      writeOutcome(runtime.execute({ kind: 'choose', choiceId: exit.id, expectedVersion: runtime.state.version }));
    }
  }

  writeEnding(runtime.view);
  if (runtime.finished) write('  （已到达结束场景。）');
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    write(HELP);
    write('');
    write('  node storybook/hosts/cli/main.mjs [--demo] [--seed N] [--save-dir DIR]');
    return;
  }
  if (options.demo) {
    await runDemo(options.seed);
    return;
  }
  await playInteractive(options.seed, new FileSaveRepository(options.saveDir));
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(`\n[storybook] ${error.message}\n`);
    process.exitCode = 1;
  });
}

export { main, parseArgs, runDemo };
