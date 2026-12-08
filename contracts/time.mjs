/**
 * 时间契约：逻辑时间 / 故事时间分开（模仿 RPG 的 Store.step + Timeline）。
 *
 *   逻辑时间（logical）：引擎拍。每个被接受的命令 +1，只有 runtime 能推；
 *                        用于复现、排序、冷却，不直接给玩家看。
 *   故事时间（story）  ：叙事日历（第几天 / 哪个时段）。只由内容显式推进
 *                        （story.advance / story.set effect），不会因为多聊两句就过夜。
 *
 * ScenePacket.time 仍然输出 { day, phase, tick }，与 RPG 宿主的形状保持一致。
 */

export const PHASES = ['黄昏', '入夜', '深夜', '凌晨'];

export const PHASES_PER_DAY = PHASES.length;

export const DEFAULT_STORY_TIME = Object.freeze({ day: 1, phase: PHASES[0] });

export function createTime() {
  return {
    logical: { tick: 0 },
    story: { day: DEFAULT_STORY_TIME.day, phase: DEFAULT_STORY_TIME.phase },
  };
}

export function phaseIndex(phase) {
  const index = PHASES.indexOf(phase);
  if (index < 0) throw new Error(`未知时段：${phase}（允许：${PHASES.join(' / ')}）`);
  return index;
}

export function storyIndex({ day, phase }) {
  if (!Number.isInteger(day) || day < 1) throw new Error(`故事时间的天必须 >= 1，收到 ${day}`);
  return (day - 1) * PHASES_PER_DAY + phaseIndex(phase);
}

export function storyFromIndex(index) {
  if (!Number.isInteger(index) || index < 0) throw new Error(`非法的故事时间序号：${index}`);
  return {
    day: Math.floor(index / PHASES_PER_DAY) + 1,
    phase: PHASES[index % PHASES_PER_DAY],
  };
}

/** 只能向前：故事时间退回会让玩家困惑，也破坏回放。 */
export function advanceStory(story, phases = 1) {
  if (!Number.isInteger(phases) || phases < 1) throw new Error(`故事时间只能向前推进，收到 ${phases}`);
  return storyFromIndex(storyIndex(story) + phases);
}

export function setStory({ day, phase }) {
  storyIndex({ day, phase });
  return { day, phase };
}

export function describeStory(story) {
  return `第 ${story.day} 天 · ${story.phase}`;
}

export function compareStory(a, b) {
  return storyIndex(a) - storyIndex(b);
}
