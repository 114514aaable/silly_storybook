/**
 * NPC 说话处理：玩家对某个 NPC 说话时，由这个 NPC 的 AI 回应。
 *
 * 只拿：人设、该 NPC 可见的图鉴条目、当前场景、最近记录、玩家这句话。
 * 不是世界裁决器——不负责判定世界变化，只回话并申请少量后果（关系/记忆）。
 */

import { chatJson } from './llm.mjs';
import { validateObserverOutput } from './observer.mjs';

const SPEAK_OPS = ['relationship.change', 'knowledge.add', 'fact.set', 'clue.reveal'];

const SYSTEM = [
  '你在扮演一个 NPC，只以第一人称回应玩家对你说的话。',
  '规则：',
  '- 只回 1–2 句符合身份的话，可以隐瞒、可以撒谎',
  '- 不要复述场景，不要替玩家做决定，不要写旁白式总结',
  '- effects 只能申请少量后果（关系变化、记忆），每条必须有 note 且字段齐全',
  '- 不知道的事就说不知道；不要发明设定',
  '只输出 JSON：{"intent":"...","outcome":"success","narration":"你要说的话","effects":[]}',
].join('\n');

export async function speakToNpc({
  config,
  npc = {},
  knowledge = [],
  scene = {},
  text,
  recent = [],
  effectsAllowed = SPEAK_OPS,
}) {
  const lines = [];

  if (npc.name) lines.push('你是：' + npc.name + (npc.detail ? '（' + npc.detail + '）' : ''));
  if (knowledge.length > 0) lines.push('你知道：\n' + knowledge.map((item) => '- ' + item).join('\n'));
  if (scene.title) lines.push('地点：' + scene.title);
  if (scene.zone) lines.push('区域：' + scene.zone);
  if (Array.isArray(scene.entities) && scene.entities.length > 0) {
    lines.push('在场：' + scene.entities.map((entity) => entity.name).join('、'));
  }
  if (recent.length > 0) lines.push('最近：\n' + recent.join('\n'));
  lines.push('<player_input>「' + text + '」</player_input>');
  lines.push('请回应。');

  const raw = await chatJson({
    ...config,
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: lines.join('\n') },
    ],
    maxTokens: 400,
    temperature: 0.6,
  });

  const checked = validateObserverOutput(raw, {
    allowed: ['success'],
    allowedOps: effectsAllowed,
  });

  if (checked.ok && !checked.value.intent) checked.value.intent = '对' + (npc.name ?? '某人') + '说话';

  return checked;
}

export { SPEAK_OPS };
