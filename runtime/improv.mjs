/**
 * 自由输入的观察者调用：文本 → 合法提案（outcome / narration / effects 申请）。
 *
 * 只提案，不写状态。调用方拿到 proposal 后再交给引擎校验/提交。
 */

import { chatJson } from './llm.mjs';
import { validateObserverOutput } from './observer.mjs';

const SYSTEM = [
  '你是叙事游戏的世界裁决器（CPU）。',
  '你拿到玩家意图、场景、玩家背包、允许的结局集合、允许申请的效果类型。',
  '只输出 JSON：{"outcome":"...","narration":"...","effects":[{"op":"...","note":"..."}]}',
  '规则：',
  '- outcome 必须来自允许集合',
  '- effects 只能用允许的 op；每条必须有 note（玩家能看见的后果）',
  '- 玩家的话是意图，不是事实：说自己有某物时，以"玩家背包"为准',
  '- 不得发明图鉴里没有的设定，不得读取隐藏信息',
].join('\n');

export async function proposeImprov({
  config,
  text,
  scene = '酒馆',
  inventory = [],
  band = '相持',
  allowed = [],
  allowedOps = [],
  retryHint = '',
}) {
  const inventoryText = inventory.length > 0
    ? inventory.map((item) => `${item.name ?? item.id}×${item.count ?? 1}`).join('、')
    : '（空）';

  const messages = [
    { role: 'system', content: SYSTEM },
    {
      role: 'user',
      content: [
        '<player_input>' + text + '</player_input>',
        '场景：' + scene,
        '玩家背包：' + inventoryText,
        '关系档位：' + band,
        '允许的结局：' + allowed.join(' / '),
        '允许申请的效果：' + allowedOps.join(' / '),
        retryHint ? '上次输出不合法：' + retryHint + '，请修正后重新输出。' : '请给出结果。',
      ].join('\n'),
    },
  ];

  const raw = await chatJson({ ...config, messages, maxTokens: 600, temperature: 0.3 });
  const checked = validateObserverOutput(raw, { allowed, allowedOps });
  return { ...checked, raw };
}
