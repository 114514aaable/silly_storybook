/**
 * 观察：只说"你注意到什么"，不新增设定、不产生效果。
 *
 * 新手不知道能做什么时，这个按钮给出具体的、可行动的线索。
 */

import { chatText } from './llm.mjs';
import { describePositions } from './positions.mjs';

const SYSTEM = [
  '你在一个叙事场景里，替玩家做一次"观察"。',
  '只输出 1–2 句中文：说出你注意到的具体东西（人、物、动静、出口）。',
  '不要新增设定，不要编造不存在的东西，不要产生任何效果。',
  '可以顺带点出一个"可以试试"的方向，但不要写成选项列表。',
].join('\n');

export async function observeScene({ config, scene = {}, inventory = [] }) {
  const lines = [];

  if (scene.title) lines.push('地点：' + scene.title);
  if (scene.zone) lines.push('区域：' + scene.zone);
  if (scene.description) lines.push('描述：' + scene.description);
  if (Array.isArray(scene.entities) && scene.entities.length > 0) {
    lines.push('在场：' + describePositions(scene.entities));
  }
  if (Array.isArray(scene.actions) && scene.actions.length > 0) {
    lines.push('可以做的事：' + scene.actions.map((action) => action.label).join('、'));
  }
  if (inventory.length > 0) {
    lines.push('你身上：' + inventory.map((item) => item.name).join('、'));
  }

  const text = await chatText({
    ...config,
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: lines.join('\n') },
    ],
    maxTokens: 300,
    temperature: 0.4,
  });

  return String(text ?? '').trim();
}

/** 没有模型时的兜底：把已知的场景信息说一遍。 */
export function fallbackObserve(scene = {}) {
  const parts = [];
  if (scene.zone) parts.push(`这里是${scene.zone}。`);
  if (scene.description) parts.push(scene.description);
  if (Array.isArray(scene.entities) && scene.entities.length > 0) {
    parts.push('在场的有：' + scene.entities.map((entity) => entity.name).join('、') + '。');
  }
  if (Array.isArray(scene.actions) && scene.actions.length > 0) {
    parts.push('你能做的大概是：' + scene.actions.map((action) => action.label).join('、') + '。');
  }
  return parts.join('');
}
