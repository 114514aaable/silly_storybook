/**
 * Bootstrap：分阶段的装配函数（docs/07 模式 6）。
 *
 * 每一阶段输入/输出明确、可以单独测，不需要起 CLI：
 *   loadCanon → loadContent → initState → buildSceneRegistry → buildRules → buildStoryteller
 *
 * 不要把它长成 RPG 那个 buildSession 式的 god function。
 */

import { createNarrativeState } from '../contracts/state.mjs';
import { SceneRegistry, SceneStack } from './scenes.mjs';
import { createRules } from './rules.mjs';
import { createStoryteller } from './storyteller.mjs';
import { StoryRuntime } from './story-runtime.mjs';
import { validateCanon, validateContent } from './validate.mjs';

export function loadCanon(canon) {
  return validateCanon(canon);
}

export function loadContent(content, canon) {
  return validateContent(content, canon);
}

export function initState(canon, { seed = 7 } = {}) {
  const clockMax = Object.fromEntries(Object.entries(canon.clocks).map(([id, clock]) => [id, clock.max]));

  const entities = {};
  for (const group of ['locations', 'npcs']) {
    for (const [id, entity] of Object.entries(canon[group] ?? {})) {
      if (!entity.slots) continue;
      entities[id] = Object.fromEntries(Object.entries(entity.slots).map(([key, slot]) => [key, slot.initial]));
    }
  }

  return createNarrativeState({ seed, clockMax, entities });
}

export function buildSceneRegistry(content) {
  return new SceneRegistry(content.nodes);
}

export function buildRules(canon) {
  return createRules({ canon });
}

export function buildStoryteller(content) {
  return createStoryteller({ cards: content.eventCards ?? [] });
}

/**
 * @param {{ canon: object, content: object, seed?: number, state?: object, stack?: string[], repository?: object }} input
 */
export function createStoryRuntime(input = {}) {
  const canon = loadCanon(input.canon);
  const content = loadContent(input.content, canon);

  const state = input.state ?? initState(canon, { seed: input.seed ?? 7 });
  const stack = input.stack ? SceneStack.from(input.stack) : new SceneStack([]);

  return new StoryRuntime({
    canon,
    content,
    state,
    stack,
    registry: buildSceneRegistry(content),
    rules: buildRules(canon),
    storyteller: buildStoryteller(content),
    repository: input.repository ?? null,
    activityPacks: input.activityPacks ?? [],
  });
}
