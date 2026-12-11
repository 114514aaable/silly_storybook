/**
 * 角色记忆档案（Memory Profile）：同一套遗忘算法，不同角色不同参数。
 *
 * 现实里人的记忆能力不同；LLM 理论上可以"拉爆"记忆，所以档案里留了
 * eidetic（近乎过目不忘）——但容量越大，token 越贵，由世界/角色设定决定。
 *
 * 参数来源（开源项目，仅取参数思想，不引入代码）：
 *   mem0       提取事实 + 更新/去重        Apache-2.0
 *   Letta      核心记忆 / 归档记忆分层      Apache-2.0
 *   Zep        事实层 + 时间有效性          Apache-2.0
 *   MemoryScope 反思与摘要                  Apache-2.0
 *   Generative Agents  recency/importance/relevance 打分
 */

export const MEMORY_PROFILES = Object.freeze({
  // 健忘：路人、杂兵
  forgetful: {
    capacity: 12,
    halfLife: 4,
    minScore: 0.5,
    importanceWeight: 1.0,
    accessBoost: 0.2,
    summaryEvery: 8,
    anchors: 'weak',
  },

  // 普通：默认 NPC
  average: {
    capacity: 24,
    halfLife: 8,
    minScore: 0.3,
    importanceWeight: 1.0,
    accessBoost: 0.3,
    summaryEvery: 12,
    anchors: 'normal',
  },

  // 敏锐：关键 NPC、同伴
  sharp: {
    capacity: 64,
    halfLife: 24,
    minScore: 0.15,
    importanceWeight: 1.2,
    accessBoost: 0.4,
    summaryEvery: 20,
    anchors: 'strong',
  },

  // 过目不忘：AI 拉满（token 也拉满）
  eidetic: {
    capacity: 512,
    halfLife: 999,
    minScore: 0.01,
    importanceWeight: 1.5,
    accessBoost: 0.6,
    summaryEvery: 40,
    anchors: 'absolute',
  },
});

export const DEFAULT_PROFILE = 'average';

export function profileOf(character = {}) {
  const name = character.memoryProfile ?? DEFAULT_PROFILE;
  const profile = MEMORY_PROFILES[name];
  if (!profile) throw new Error(`未知记忆档案：${name}`);
  return { name, ...profile };
}

/** 供 forgetting 使用的 tier 形状（保持与旧接口兼容）。 */
export function asTierProfile(profile) {
  return {
    capacity: profile.capacity,
    halfLife: profile.halfLife,
    minScore: profile.minScore,
  };
}

/** 估算该档案大约能装多少 token（粗略：一条记忆 ~40 token）。 */
export function estimateTokens(profile) {
  return profile.capacity * 40;
}
