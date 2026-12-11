/**
 * 最小 LLM 客户端：OpenAI 兼容 /chat/completions，零依赖 fetch。
 *
 * 密钥只从环境变量或调用方传入，不写进仓库。
 */

export function resolveLlmConfig(env = process.env) {
  return {
    base: env.OBSERVER_LLM_BASE ?? 'https://api.deepseek.com/v1',
    model: env.OBSERVER_LLM_MODEL ?? 'deepseek-flash',
    apiKey: env.OBSERVER_LLM_KEY ?? '',
  };
}

function parseContent(text) {
  const raw = String(text ?? '').trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(raw);
  const body = fenced ? fenced[1] : raw;
  return JSON.parse(body);
}

export async function chatJson({ base, model, apiKey, messages, temperature = 0.2, maxTokens = 400 }) {
  if (!apiKey) throw new Error('缺少 API key（OBSERVER_LLM_KEY）');

  const response = await fetch(`${base.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      response_format: { type: 'json_object' },
    }),
  });

  if (!response.ok) {
    throw new Error(`LLM ${response.status}: ${(await response.text()).slice(0, 200)}`);
  }

  const data = await response.json();
  return parseContent(data.choices?.[0]?.message?.content);
}
