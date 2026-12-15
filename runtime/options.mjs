/**
 * 选项生成：观察者每回合给 2–3 个可复用选项。
 *
 * 不复述房间，只给"接下来可以做什么"；
 * 能对上已有动作就给 actionId（走确定性命令），否则给 intent（走自由输入）。
 */

import { chatJson } from './llm.mjs';
import { describePositions } from './positions.mjs';

const SYSTEM = [
  '你在给叙事游戏生成"接下来可以做什么"的选项。',
  '只输出 JSON：{"options":[{"label":"给玩家看的短句","intent":"这句选项对应的意图","actionId":"可选，只能是给定动作 id","target":"可选，对某个 NPC 说话时填 NPC id"}]}',
  '规则：',
  '- 2 到 3 条，不要更多',
  '- 不要复述房间；选项要具体、可执行',
  '- 能对上给定动作时填 actionId；对不上就不填（不要输出空字符串）',
  '- 如果是「对某个 NPC 说话」：不要写成世界动作；label 写玩家会说的话/想做的事，intent 写意图，target 填该 NPC 的 id（如 npc.innkeeper，不要填名字，也不要填 actionId）',
  '- 不要发明房间里没有的东西',
].join('\n');

export function validateOptions(raw, actionIds = [], npcs = []) {
  // npcs 可以是 id 数组，也可以是 { id, name } 数组；模型偶尔会写名字，这里宽容解析成 id
  const targetMap = new Map();
  for (const npc of npcs) {
    if (typeof npc === 'string') targetMap.set(npc, npc);
    else if (npc && npc.id) {
      targetMap.set(npc.id, npc.id);
      if (npc.name) targetMap.set(npc.name, npc.id);
    }
  }
  if (!raw || !Array.isArray(raw.options)) return { ok: false, error: '缺少 options 数组' };

  const seen = new Set();
  const options = [];

  for (const [index, option] of raw.options.entries()) {
    if (!option || typeof option.label !== 'string' || option.label.trim() === '') {
      return { ok: false, error: `options[${index}].label 不能为空` };
    }
    if (typeof option.intent !== 'string' || option.intent.trim() === '') {
      return { ok: false, error: `options[${index}].intent 不能为空` };
    }
    const actionId = typeof option.actionId === 'string' ? option.actionId.trim() : '';
    const rawTarget = typeof option.target === 'string' ? option.target.trim() : '';
    if (actionId && !actionIds.includes(actionId)) {
      return { ok: false, error: `options[${index}].actionId 不在可用动作里：${actionId}` };
    }
    let targetId = null;
    if (rawTarget) {
      targetId = targetMap.get(rawTarget) ?? null;
    }

    const key = option.label.trim();
    if (seen.has(key)) continue;
    seen.add(key);

    const entry = { label: key, intent: option.intent.trim() };
    if (targetId) entry.target = targetId;
    else if (actionId) entry.actionId = actionId;
    options.push(entry);
  }

  if (options.length === 0) return { ok: false, error: '没有有效选项' };
  return { ok: true, value: options.slice(0, 3) };
}

export async function suggestOptions({
  config,
  scene = '酒馆',
  actions = [],
  inventory = [],
  recent = [],
  count = 3,
}) {
  const sceneText = typeof scene === 'string' ? scene : [
    scene.title ? '地点：' + scene.title : '',
    scene.zone ? '区域：' + scene.zone : '',
    scene.description ? '描述：' + scene.description : '',
    Array.isArray(scene.entities) && scene.entities.length > 0
      ? '在场：' + describePositions(scene.entities)
      : '',
  ].filter(Boolean).join('\n');

  const npcs = (Array.isArray(scene.entities) ? scene.entities : []).filter((e) => e.kind === 'npc');
  const npcIds = npcs.map((e) => e.id);
  const actionText = actions.length > 0
    ? actions.map((action) => `${action.label}(${action.id})`).join('、')
    : '（无预设动作）';

  const inventoryText = inventory.length > 0
    ? inventory.map((item) => `${item.name}×${item.count}`).join('、')
    : '（空）';

  const recentText = recent.length > 0 ? recent.join('\n') : '（刚开始）';

  const messages = [
    { role: 'system', content: SYSTEM },
    {
      role: 'user',
      content: [
        sceneText,
        '可用动作：' + actionText,
        '玩家背包：' + inventoryText,
        '最近发生：\n' + recentText,
        `请给 ${count} 条选项。`,
      ].join('\n'),
    },
  ];

  const raw = await chatJson({ ...config, messages, maxTokens: 500, temperature: 0.6 });
  return validateOptions(raw, actions.map((action) => action.id), npcs);
}
