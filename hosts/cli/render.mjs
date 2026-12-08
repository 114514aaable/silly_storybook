/**
 * CLI 渲染：把 DialogueView / Outcome / Journal 念出来。
 *
 * 借 docs/07 模式 4：宿主只吃投影（view / outcome），不回查运行时状态。
 * 所以这里没有 state 参数，也没有任何规则判断。
 */

import { describeDelta } from '../../runtime/effects.mjs';

const FILLED = '█';
const EMPTY = '·';
const RULE = '─'.repeat(64);

function section(title, lines, marker) {
  if (!lines || lines.length === 0) return [];
  const out = ['', `  ${title}`];
  for (const line of lines) out.push(`   ${marker} ${line}`);
  return out;
}

function locationName(view) {
  const { scene } = view;
  const zone = scene.zones.find((item) => item.id === scene.scope.id);
  return zone?.name ?? scene.scope.id;
}

export function renderClockBar(view) {
  return view.clocks
    .map((clock) => {
      const filled = FILLED.repeat(Math.max(0, Math.min(clock.value, clock.max)));
      const empty = EMPTY.repeat(Math.max(0, clock.max - clock.value));
      return `${clock.name} ${filled}${empty} ${clock.value}/${clock.max}`;
    })
    .join('    ');
}

export function renderClues(view) {
  return view.clues.length > 0 ? `线索：${view.clues.map((clue) => clue.name).join(' / ')}` : '线索：还没有';
}

export function renderHeader(view, title) {
  const lines = [];
  lines.push(RULE);
  lines.push(`  《${title}》  ${view.sceneId}`);
  lines.push(`  第 ${view.day} 天 · ${view.phase}   地点：${locationName(view)}   逻辑拍 ${view.tick}`);
  lines.push(`  ${renderClockBar(view)}`);
  lines.push(`  ${renderClues(view)}`);
  if (view.stack.length > 1) lines.push(`  场景栈：${view.stack.join(' → ')}`);
  lines.push(RULE);
  return lines.join('\n');
}

export function renderScene(view) {
  const { scene } = view;
  const lines = [];
  if (scene.entities.length > 0) {
    const names = scene.entities.map((entity) => (entity.detail ? `${entity.name}（${entity.detail}）` : entity.name));
    lines.push(`  在场：${names.join('、')}`);
  }
  if (scene.activities.length > 0) {
    lines.push(`  ${scene.activities.map((activity) => activity.label).join(' ')}`);
  }
  if (scene.exits.length > 0) {
    lines.push(`  出口：${scene.exits.map((exit) => exit.label).join('、')}`);
  }
  return lines.join('\n');
}

export function renderFeedback(feedback) {
  const lines = [''];
  for (const paragraph of feedback.narration.split('\n')) {
    lines.push(paragraph.trim() === '' ? '' : `  ${paragraph}`);
  }

  // 一条 delta 的 reason 已经印在“变化”里；同文重复的观察不再印第二遍。
  const reasons = new Set(feedback.deltas.map((delta) => delta.reason));
  const observations = feedback.observations.filter((line) => !reasons.has(line));
  lines.push(...section('观察', observations, '·'));
  lines.push(...section('变化', feedback.deltas.map((delta) => `${describeDelta(delta)}　（${delta.reason}）`), '·'));
  lines.push(...section('风险', feedback.risks, '!'));
  lines.push(...section('钩子', feedback.hooks, '→'));
  lines.push(...section('同伴动态', feedback.companionFeed ?? [], '·'));
  return lines.join('\n');
}

export function renderChoices(view, { advanceLabel = '什么也不做，让时间过去一拍' } = {}) {
  const lines = ['', '  你要做什么？'];
  view.choices.forEach((choice, index) => {
    const dc = choice.check ? `　[检定 DC ${choice.check.dc}]` : '';
    lines.push(`   ${index + 1}) ${choice.label}${dc}`);
  });
  if (view.canWait) lines.push(`   0) ${advanceLabel}`);
  return lines.join('\n');
}

export function renderStatus(view) {
  const lines = [RULE, '  状态', RULE];
  lines.push(`  场景：${view.sceneId}（${locationName(view)}）`);
  lines.push(`  故事时间：第 ${view.day} 天 · ${view.phase}　逻辑拍：${view.tick}　版本 v${view.version}`);
  lines.push(`  ${renderClockBar(view)}`);
  lines.push(`  ${renderClues(view)}`);
  lines.push(`  可做的行动：${view.choices.length} 个${view.canWait ? ' + 等待' : ''}`);
  if (view.stack.length > 1) lines.push(`  场景栈：${view.stack.join(' → ')}`);
  if (view.finished) lines.push('  已经到达结束场景。');
  return lines.join('\n');
}

export function renderJournal(journal) {
  const { entries } = journal;
  const lines = [RULE, `  最近 ${entries.length} 条`, RULE];
  for (const entry of entries) {
    const head = `#${entry.turn} [${entry.kind}]`;
    lines.push(`  ${head} ${entry.text.split('\n')[0]}`);
  }
  return lines.join('\n');
}

export function renderSaveList(saves) {
  if (saves.length === 0) return '  还没有存档。';
  const lines = [RULE, '  存档', RULE];
  for (const save of saves) lines.push(`  ${save.id}　第 ${save.turn} 回合　${save.savedAt}`);
  return lines.join('\n');
}
