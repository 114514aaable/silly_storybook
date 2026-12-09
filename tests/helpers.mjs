/**
 * 测试辅助：统一走 bootstrap 装配，统一发 StoryCommand。
 * 测试不直接 import 节点文件，避免绕过装载校验。
 */

import { loadPack } from '../content/loader.mjs';
import { STORY_PACKS } from '../content/catalog.mjs';
import { createStoryRuntime } from '../runtime/bootstrap.mjs';
import { MemorySaveRepository } from '../runtime/persistence.mjs';

export const WIRED = loadPack(STORY_PACKS[0]);

export function createRuntime({ seed = 7, repository = null } = {}) {
  return createStoryRuntime({ ...WIRED, seed, repository });
}

export function startStory(seed = 7, { repository = null } = {}) {
  const runtime = createRuntime({ seed, repository });
  const opened = runtime.open();
  return { runtime, opened };
}

export function command(runtime, body) {
  return runtime.execute({ ...body, expectedVersion: runtime.state.version });
}

export function choose(runtime, choiceId) {
  return command(runtime, { kind: 'choose', choiceId });
}

export function tryChoose(runtime, choiceId) {
  return runtime.availableAction(choiceId) ? choose(runtime, choiceId) : null;
}

export function act(runtime, choiceId) {
  const outcome = tryChoose(runtime, choiceId);
  if (!outcome) {
    throw new Error(`行动不可用：${choiceId}（场景 ${runtime.node.id}，地点 ${runtime.state.location}）`);
  }
  return outcome;
}

export function repeatUntil(runtime, choiceId, predicate, limit = 40) {
  const outcomes = [];
  for (let index = 0; index < limit && !predicate(runtime.state); index += 1) {
    const outcome = tryChoose(runtime, choiceId);
    if (!outcome) break;
    outcomes.push(outcome);
  }
  return outcomes;
}

export function newRepository() {
  return new MemorySaveRepository();
}
