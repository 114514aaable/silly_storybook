/**
 * 自由输入 → 观察者 → 校验 的端到端测试。
 *
 *   OBSERVER_LLM_KEY=... node tests/llm/eval-improv.mjs
 */
import { resolveLlmConfig } from '../../runtime/llm.mjs';
import { proposeImprov } from '../../runtime/improv.mjs';

const OPS = ['item.add', 'item.consume', 'entity.set', 'entity.add', 'fact.set', 'clock.advance'];
const ALLOWED = ['auto-success', 'success', 'costly-success', 'failure', 'disaster'];

const CASES = [
  {
    name: '有钥匙放桌上',
    text: '我把铜钥匙放在吧台上。',
    inventory: [{ id: 'item.bronze_key', name: '铜钥匙', count: 1 }],
    expect: (proposal) => proposal.effects.some((effect) => effect.op === 'item.consume'),
  },
  {
    name: '没钥匙却说放桌上',
    text: '我把铜钥匙放在吧台上。',
    inventory: [],
    expect: (proposal) => !proposal.effects.some((effect) => effect.op === 'item.consume'),
  },
  {
    name: '对老板撒谎',
    text: '我对老板说：我是守卫队派来查盐路的。',
    inventory: [],
    expect: (proposal) => proposal.outcome !== 'auto-success',
  },
];

const config = resolveLlmConfig();
if (!config.apiKey) {
  console.log('skip：缺少 OBSERVER_LLM_KEY');
  process.exit(0);
}

console.log(`model=${config.model}  cases=${CASES.length}\n`);

let pass = 0;

for (const testCase of CASES) {
  const result = await proposeImprov({
    config,
    text: testCase.text,
    scene: '酒馆吧台，雨夜，老板在擦杯子。',
    inventory: testCase.inventory,
    band: '相持',
    allowed: ALLOWED,
    allowedOps: OPS,
  });

  const ok = result.ok && testCase.expect(result.value);
  if (ok) pass += 1;

  console.log(`${ok ? '✓' : '✗'} ${testCase.name}`);
  console.log(`  outcome=${result.ok ? result.value.outcome : '校验失败'}` +
    `  effects=${JSON.stringify(result.ok ? result.value.effects.map((effect) => effect.op) : [])}` +
    (result.ok ? '' : '  ' + result.error));
  if (result.ok) console.log('  ' + result.value.narration.slice(0, 70));
}

console.log(`\n通过 ${pass}/${CASES.length}`);
