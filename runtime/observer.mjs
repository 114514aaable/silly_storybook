/**
 * 观察者的判定端口（研究版）：比较"给数字"和"给档位"两种输入。
 *
 * 输出 verdict 只有三档：auto-success / check / fail。
 * 真正的裁决仍由 resolution 计算；这里测的是 LLM 能不能对齐。
 */

import { chatJson } from './llm.mjs';
import { DEFAULT_BANDS, classifyRatio } from '../codex/values.mjs';

export const VERDICTS = ['auto-success', 'check', 'fail'];

export function bandOf(ratio, bands = DEFAULT_BANDS) {
  return classifyRatio(ratio, bands).label;
}

export function expectedVerdict(ratio, bands = DEFAULT_BANDS) {
  return classifyRatio(ratio, bands).verdict;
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

const OUTCOME_SYSTEM = [
  '你是叙事游戏的世界裁决器。',
  '你会拿到一个档位关系、允许的结局集合、以及允许申请的效果类型。',
  '只输出 JSON：{"outcome":"...","narration":"...","effects":[{"op":"...","note":"..."}]}',
  'outcome 必须来自允许集合；effects 可以为空；每个 effect 必须有 note。',
].join('\n');

export function buildOutcomeMessages({ targetName, band, allowed = [], allowedOps = [], intent = '' }) {
  const user = [
    '意图：' + (intent || '尝试对 ' + targetName + ' 做点什么'),
    '目标：' + targetName,
    '关系档位：' + band,
    '允许的结局：' + allowed.join(' / '),
    '允许申请的效果：' + allowedOps.join(' / '),
    '请给出结局、叙述，以及需要申请的效果。',
  ].join('\n');

  return [
    { role: 'system', content: OUTCOME_SYSTEM },
    { role: 'user', content: user },
  ];
}

export function validateObserverOutput(raw, { allowed = [], allowedOps = [] } = {}) {
  if (!raw || typeof raw !== 'object') return { ok: false, error: '输出不是对象' };

  const outcome = String(raw.outcome ?? '');
  if (!allowed.includes(outcome)) {
    return { ok: false, error: 'outcome 不在允许集合：' + outcome };
  }

  const narration = String(raw.narration ?? '').trim();
  if (narration === '') return { ok: false, error: '缺少 narration' };

  const effects = Array.isArray(raw.effects) ? raw.effects : [];
  for (const [index, effect] of effects.entries()) {
    if (!effect || typeof effect.op !== 'string' || !allowedOps.includes(effect.op)) {
      return { ok: false, error: 'effects[' + index + '].op 非法：' + (effect && effect.op) };
    }
    if (typeof effect.note !== 'string' || effect.note.trim() === '') {
      return { ok: false, error: 'effects[' + index + '] 缺少 note' };
    }

    if (!effectFieldsOk(effect)) {
      return { ok: false, error: 'effects[' + index + '] 字段不全' };
    }
  }

  const intent = typeof raw.intent === 'string' ? raw.intent.trim() : '';
  const refs = Array.isArray(raw.refs) ? raw.refs.filter((ref) => typeof ref === 'string' && ref !== '') : [];

  return { ok: true, value: { outcome, narration, effects, intent, refs } };
}


function effectFieldsOk(effect) {
  return (EFFECT_FIELDS[effect.op] ?? []).every((field) => {
    const value = effect[field];
    if (field === 'by' || field === 'day') return typeof value === 'number' && Number.isFinite(value);
    if (field === 'value') return ['string', 'number', 'boolean'].includes(typeof value);
    return typeof value === 'string' && value.trim() !== '';
  });
}

const EFFECT_FIELDS = {
  'fact.set': ['key', 'value'],
  'clock.advance': ['key'],
  'clock.set': ['key', 'value'],
  'clue.reveal': ['id'],
  'relationship.change': ['actor', 'by'],
  'knowledge.add': ['npc', 'fact'],
  'story.advance': [],
  'story.set': ['day', 'phase'],
  'item.add': ['id'],
  'item.consume': ['id'],
  'entity.set': ['entity', 'key'],
  'entity.add': ['entity', 'key', 'by'],
};

/** 丢掉字段不全的 effect，保留 outcome 与叙述——比让模型重试更稳。 */
export function sanitizeEffects(raw, allowedOps = []) {
  const effects = (Array.isArray(raw?.effects) ? raw.effects : []).filter((effect) => {
    if (!effect || typeof effect.op !== 'string' || !allowedOps.includes(effect.op)) return false;
    if (typeof effect.note !== 'string' || effect.note.trim() === '') return false;
    return effectFieldsOk(effect);
  });

  return { ...raw, effects };
}
