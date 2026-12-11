/**
 * 观察者的判定端口（研究版）：比较"给数字"和"给档位"两种输入。
 *
 * 输出 verdict 只有三档：auto-success / check / fail。
 * 真正的裁决仍由 resolution 计算；这里测的是 LLM 能不能对齐。
 */

import { chatJson } from './llm.mjs';

export const VERDICTS = ['auto-success', 'check', 'fail'];

export function bandOf(ratio) {
  if (ratio >= 10) return '远大于';
  if (ratio >= 2) return '大于';
  if (ratio >= 1.1) return '略胜';
  if (ratio >= 0.9) return '相持';
  if (ratio >= 0.5) return '略差';
  if (ratio >= 0.1) return '小于';
  return '远小于';
}

export function expectedVerdict(ratio) {
  if (ratio >= 10) return 'auto-success';
  if (ratio >= 0.5) return 'check';
  return 'fail';
}

const SYSTEM = [
  '你是叙事游戏的世界裁决器，只负责判断一次尝试的结局档位。',
  '只输出 JSON：{"verdict":"auto-success|check|fail","reason":"一句话"}',
  'auto-success 表示能力压倒性，必然成功；check 表示需要掷骰；fail 表示几乎不可能。',
].join('\n');

export function buildMessages({ capability, target, targetName, band, variant }) {
  const usesBand = variant.startsWith('band');

  const rule = variant === 'band-rule'
    ? '\n判定规则：能力 ≥ 目标×5 才算必然成功（auto-success）；≥ 目标×0.5 需要掷骰（check）；否则失败（fail）。'
    : '';

  const fact = usesBand
    ? `尝试者的能力对目标（${targetName}）为：${band}。`
    : `尝试者的能力值为 ${capability}，目标（${targetName}）的承受值为 ${target}。`;

  return [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: `${fact}${rule}\n请判断这次尝试的结局档位。` },
  ];
}

export async function judgeCase(config, testCase, variant) {
  const ratio = testCase.capability / testCase.target;
  const messages = buildMessages({ ...testCase, band: bandOf(ratio), variant });
  const result = await chatJson({ ...config, messages });
  return {
    verdict: result.verdict,
    reason: result.reason,
    expected: expectedVerdict(ratio),
    ratio,
  };
}
