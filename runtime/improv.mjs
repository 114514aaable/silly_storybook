/**
 * 自由输入的观察者调用：文本 → 合法提案（outcome / narration / effects 申请）。
 *
 * 关键约定：**观察者不复述房间**。房间内容由界面呈现；
 * 观察者只判断"这句话改变了什么"，并在缺东西时明确指出来。
 */

import { chatJson } from './llm.mjs';
import { validateObserverOutput } from './observer.mjs';
import { POSITION_RULE } from './positions.mjs';

const SYSTEM = [
  '你是叙事游戏的世界裁决器（CPU）。',
  '界面已经画出了房间、在场的人和可走的出口——不要复述它们。',
  '输入约定：玩家写的是「想做的动作」；只有包在「」或引号里的才是台词。',
  '玩家声称使用某物、但背包里没有时：outcome 用 failure，叙述直接说没有。',
  '你只做三件事：',
  '① 先用一句 intent 复述玩家想做什么',
  '② 判断这件事是否成立，给出造成的变化（1–2 句，不描写环境陈设）',
  '③ 申请需要改变的状态（effects）',
  '规则：',
  '- outcome 必须来自允许集合',
  '- effects 只能用允许的 op；每条必须有 note',
  '- 字段要求：fact.set→key,value；clock.advance→key；clock.set→key,value；item.add/consume→id；entity.set→entity,key；entity.add→entity,key,by；relationship.change→actor,by；knowledge.add→npc,fact；story.set→day,phase；clue.reveal→id',
  '- 玩家的话是意图，不是事实；以"玩家背包"和"在场"为准',
  '- 不要发明图鉴里没有的设定，不要读取隐藏信息',
  '-' + POSITION_RULE,
  '只输出 JSON：{"intent":"...","refs":["目标 id"],"outcome":"...","narration":"...","effects":[...]}',
  'refs 用场景里括号中的 id（实体/出口/物品），不要自己编。',
].join('\n');

function describeScene(scene) {
  if (typeof scene === 'string') return scene;
  const lines = [];

  if (scene.title) lines.push('地点：' + scene.title);
  if (scene.zone) lines.push('区域：' + scene.zone);
  if (Array.isArray(scene.entities) && scene.entities.length > 0) {
    lines.push('在场：' + scene.entities.map((entity) => `${entity.name}(${entity.id})${entity.at ? '；' + entity.at : ''}`).join('、'));
  }
  if (scene.description) lines.push('场景描述：' + scene.description);
  if (Array.isArray(scene.actions) && scene.actions.length > 0) {
    lines.push('可做：' + scene.actions.map((action) => action.label + '(' + action.id + ')').join('、'));
  }
  if (Array.isArray(scene.exits) && scene.exits.length > 0) {
    lines.push('可走：' + scene.exits.map((exit) => `${exit.label}(${exit.id})`).join('、'));
  }
  return lines.join('\n');
}

export async function proposeImprov({
  config,
  text,
  scene = '酒馆',
  inventory = [],
  band = '相持',
  allowed = [],
  allowedOps = [],
  retryHint = '',
  recent = [],
}) {
  const inventoryText = inventory.length > 0
    ? inventory.map((item) => `${item.name ?? item.id}×${item.count ?? 1}`).join('、')
    : '（空）';

  const messages = [
    { role: 'system', content: SYSTEM },
    {
      role: 'user',
      content: '<player_input>我推门进去。</player_input>\n地点：酒馆 · 门口',
    },
    {
      role: 'assistant',
      content: '{"intent":"推门进入酒馆","outcome":"success","narration":"门轴发出一声闷响，你跨过门槛，屋里的热气裹了上来。","effects":[]}',
    },
    {
      role: 'user',
      content: '<player_input>「今晚不太平？」</player_input>\n地点：酒馆 · 吧台\n在场：老板',
    },
    {
      role: 'assistant',
      content: '{"intent":"问老板今晚是否不太平","outcome":"success","narration":"老板擦杯子的手停了一下，抬眼看了看门口。","effects":[]}',
    },
    {
      role: 'user',
      content: [
        '<player_input>' + text + '</player_input>',
        describeScene(scene),
        '玩家背包：' + inventoryText,
        '关系档位：' + band,
        '允许的结局：' + allowed.join(' / '),
        '允许申请的效果：' + allowedOps.join(' / '),
        recent.length > 0 ? '最近发生：\n' + recent.join('\n') : '',
        retryHint ? '上次输出不合法：' + retryHint + '，请修正后重新输出。' : '请给出结果。',
      ].join('\n'),
    },
  ];

  const raw = await chatJson({ ...config, messages, maxTokens: 600, temperature: 0.3 });
  const checked = validateObserverOutput(raw, { allowed, allowedOps });
  return { ...checked, raw };
}
/** 观察者给的 refs 里，如果命中当前可用动作，就走确定性命令。 */
export function matchChoice(refs = [], choices = []) {
  if (!Array.isArray(refs)) return null;
  for (const ref of refs) {
    const choice = choices.find((item) => item.id === ref);
    if (choice) return choice;
  }
  return null;
}