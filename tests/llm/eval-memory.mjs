/**
 * 记忆探针：全量 / 遗忘 / 遗忘+摘要，三种策略下模型还能不能记住早期的关键事实。
 *
 *   OBSERVER_LLM_KEY=... node tests/llm/eval-memory.mjs
 */
import { chatText, resolveLlmConfig } from '../../runtime/llm.mjs';
import { applyForgetting } from '../../memory/forgetting.mjs';

const SECRET = '伊莱';           // 第 1 拍出现的关键事实
const TOTAL_TURNS = 60;

const entries = Array.from({ length: TOTAL_TURNS }, (_, index) => ({
  id: `m${index}`,
  turn: index,
  importance: index === 0 ? 3 : 2,
  text: index === 0
    ? `灰袍客人报了名字：他叫${SECRET}。`
    : `第 ${index} 拍：屋里又坐了一会儿，没什么特别的事。`,
}));

const question = '那个灰袍客人叫什么名字？只回答名字。';

const config = resolveLlmConfig();
if (!config.apiKey) {
  console.log('skip：缺少 OBSERVER_LLM_KEY');
  process.exit(0);
}

const full = entries.map((entry) => entry.text).join('\n');

const forgotten = applyForgetting(entries, { turn: TOTAL_TURNS, tier: 'mid' });
const forgottenText = forgotten.kept.map((entry) => entry.text).join('\n');

const summarized = applyForgetting(entries, {
  turn: TOTAL_TURNS,
  tier: 'mid',
  summarize: (dropped) => dropped.map((entry) => entry.text).join('\n'),
});

// 真正的摘要：让模型把被忘掉的内容压成几句话
const summaryText = await chatText({
  ...config,
  temperature: 0,
  maxTokens: 300,
  messages: [
    { role: 'system', content: '把下面的记忆压缩成不超过 80 字的摘要，保留人名、地名、承诺和关键事实。' },
    { role: 'user', content: summarized.summary },
  ],
});
const compactText = [summarized.kept.map((entry) => entry.text).join('\n'), '摘要：' + summaryText].join('\n');

const strategies = [
  { name: '全量', memory: full },
  { name: '遗忘', memory: forgottenText },
  { name: '遗忘+摘要', memory: compactText },
];

console.log(`model=${config.model}  turns=${TOTAL_TURNS}  fact-at=1\n`);

for (const strategy of strategies) {
  const messages = [
    { role: 'system', content: '你是一个角色。只能依据下面提供的记忆回答，不知道就说不知道。' },
    { role: 'user', content: '你的记忆：\n' + strategy.memory + '\n\n问题：' + question },
  ];

  const text = await chatText({ ...config, messages, maxTokens: 400, temperature: 0 });
  const correct = text.includes(SECRET);

  console.log(
    `${correct ? '✓' : '✗'} ${strategy.name.padEnd(6)} 记忆字符=${String(strategy.memory.length).padStart(5)}  回答=${text.slice(0, 30)}`,
  );
}

console.log('\n遗忘详情：保留', forgotten.kept.length, '条，忘掉', forgotten.forgotten.length, '条');
