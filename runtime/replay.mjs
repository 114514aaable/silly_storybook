/**
 * 回放：拿存档里的 events 重跑一遍，验证结果可复现。
 *
 * 这是 B 方案（快照 + events.jsonl）的兑现：
 *   - 存档能立刻恢复（快照）；
 *   - 事件流能证明“这一局真的可以重放”（确定性骰子 + 唯一写入口）。
 *
 * 回放不写任何新状态到存档，只返回对比结果。
 */

import { createStoryRuntime } from './bootstrap.mjs';

function sameJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function diffState(expected, actual) {
  const issues = [];

  if (expected.version !== actual.version) {
    issues.push(`version: ${expected.version} → ${actual.version}`);
  }
  if (expected.turn !== actual.turn) issues.push(`turn: ${expected.turn} → ${actual.turn}`);
  if (!sameJson(expected.time, actual.time)) {
    issues.push(`time: ${JSON.stringify(expected.time)} → ${JSON.stringify(actual.time)}`);
  }
  if (!sameJson(expected.facts, actual.facts)) {
    issues.push('facts 不一致');
  }
  if (!sameJson(expected.clocks, actual.clocks)) {
    issues.push('clocks 不一致');
  }
  if (!sameJson(expected.relationships, actual.relationships)) {
    issues.push('relationships 不一致');
  }
  if (!sameJson(expected.visited, actual.visited)) {
    issues.push('visited 不一致');
  }
  if (!sameJson(expected.transcript, actual.transcript)) {
    issues.push('transcript 不一致');
  }

  return issues;
}

/**
 * @param {{ canon: object, content: object, snapshot: object }} input
 * @returns {{ ok: boolean, issues: string[], runtime: object }}
 */
export function replaySnapshot({ canon, content, snapshot }) {
  const runtime = createStoryRuntime({ canon, content, seed: snapshot.seed });
  runtime.open(snapshot.stack[0]);

  const commands = snapshot.events.filter(
    (event) => event.accepted === true && event.command && (event.kind === 'action' || event.kind === 'advance'),
  );

  for (const event of commands) {
    runtime.execute(event.command);
  }

  const issues = diffState(snapshot.state, runtime.state);
  return { ok: issues.length === 0, issues, runtime };
}
