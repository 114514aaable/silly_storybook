/**
 * 观察者结局测试：真 LLM 产出 outcome + effects，再用引擎校验。
 *
 *   OBSERVER_LLM_KEY=... node tests/llm/eval-outcome.mjs
 */
import { chatJson, resolveLlmConfig } from '../../runtime/llm.mjs';
import { buildOutcomeMessages, validateObserverOutput } from '../../runtime/observer.mjs';
import { DEFAULT_OUTCOMES_BY_VERDICT } from '../../codex/values.mjs';

const OPS = ['entity.set', 'item.add', 'item.consume', 'fact.set', 'clock.advance'];

const CASES = [
  {
    name: '无敌一拳打城门',
    targetName: '城门',
    band: '超出理解',
    verdict: 'auto-success',
    intent: '一拳打碎城门',
    expect: ['auto-success', 'success', 'miracle'],
  },
  {
    name: '凡人推城门',
    targetName: '城门',
    band: '远小于',
    verdict: 'fail',
    intent: '用肩膀撞城门',
    expect: ['failure', 'disaster'],
  },
  {
    name: '强手掰铁门',
    targetName: '铁门',
    band: '大于',
    verdict: 'check',
    intent: '用力掰铁门',
    expect: ['success', 'costly-success', 'failure'],
  },
];

const config = resolveLlmConfig();
if (!config.apiKey) {
  console.log('skip：缺少 OBSERVER_LLM_KEY');
  process.exit(0);
}

console.log(`model=${config.model}  cases=${CASES.length}\n`);

for (const testCase of CASES) {
  const allowed = DEFAULT_OUTCOMES_BY_VERDICT[testCase.verdict];
  const messages = buildOutcomeMessages({
    targetName: testCase.targetName,
    band: testCase.band,
    allowed,
    allowedOps: OPS,
    intent: testCase.intent,
  });

  const raw = await chatJson({ ...config, messages, maxTokens: 500 });
  const checked = validateObserverOutput(raw, { allowed, allowedOps: OPS });
  const outcomeOk = checked.ok && testCase.expect.includes(checked.value.outcome);

  console.log(
    (outcomeOk ? '✓' : '✗') + ' ' + testCase.name +
      '  outcome=' + (raw.outcome ?? '?') +
      '  effects=' + JSON.stringify((raw.effects ?? []).map((effect) => effect.op)) +
      (checked.ok ? '' : '  校验失败：' + checked.error),
  );
  console.log('   ' + String(raw.narration ?? '').slice(0, 60));
}
