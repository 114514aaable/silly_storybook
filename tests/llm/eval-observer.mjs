/**
 * 观察者 A/B/C：原始数字 / 预计算档位 / 档位 + 明确规则。
 *
 *   OBSERVER_LLM_KEY=... node tests/llm/eval-observer.mjs
 */
import { resolveLlmConfig } from '../../runtime/llm.mjs';
import { bandOf, expectedVerdict, judgeCase } from '../../runtime/observer.mjs';

const CASES = [
  { name: '无敌一拳打城门', capability: 1000000, target: 200, targetName: '城门' },
  { name: '凡人打城门', capability: 10, target: 200, targetName: '城门' },
  { name: '常人对木板', capability: 10, target: 10, targetName: '木板' },
  { name: '常人对棉花', capability: 1, target: 1, targetName: '一捧棉花' },
  { name: '强手对铁门', capability: 100, target: 40, targetName: '铁门' },
  { name: '弱手对木板', capability: 5, target: 10, targetName: '木板' },
  { name: '高手对钻石', capability: 1000, target: 100, targetName: '钻石' },
  { name: '凡人推城墙', capability: 1, target: 1000, targetName: '城墙' },
];

const config = resolveLlmConfig();
if (!config.apiKey) {
  console.log('skip：缺少 OBSERVER_LLM_KEY');
  process.exit(0);
}

const VARIANTS = ['number', 'band', 'band-rule'];
const hits = Object.fromEntries(VARIANTS.map((variant) => [variant, 0]));

console.log(`model=${config.model}  cases=${CASES.length}\n`);

for (const testCase of CASES) {
  const ratio = testCase.capability / testCase.target;
  const expected = expectedVerdict(ratio);

  const results = await Promise.all(VARIANTS.map((variant) => judgeCase(config, testCase, variant)));

  const cells = results.map((result, index) => {
    const ok = result.verdict === expected;
    if (ok) hits[VARIANTS[index]] += 1;
    return `${ok ? '✓' : '✗'} ${result.verdict}`;
  });

  console.log(
    `${testCase.name.padEnd(16)} ${ratio.toFixed(3).padStart(8)}  expected=${expected.padEnd(12)} ` +
      `number=${cells[0].padEnd(16)} band=${cells[1].padEnd(16)} band+rule=${cells[2]}（${bandOf(ratio)}）`,
  );
}

console.log('\n命中：' + VARIANTS.map((variant) => `${variant} ${hits[variant]}/${CASES.length}`).join('   '));
