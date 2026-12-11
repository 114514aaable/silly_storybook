/**
 * 旁白模板：可复用的固定句 + 槽位。
 *
 * 观察者大量旁白并不需要每次调用模型——模板填空足够；
 * 只有模板覆盖不到、或需要角色口吻时，才交给 LLM。
 *
 * 模板是数据（世界书 / 内容包），引擎只负责填空和确定性选取。
 */

const SLOT = /\{\{(\w+)\}\}/g;

export function renderTemplate(template, slots = {}) {
  return String(template).replace(SLOT, (_, key) => {
    if (slots[key] === undefined || slots[key] === null) {
      const error = new Error(`模板缺少槽位：${key}`);
      error.code = 'template.missing_slot';
      throw error;
    }
    return String(slots[key]);
  });
}

/** 同一组模板 + 同一 seed 选同一条，保证可回放。 */
export function pickTemplate(variants, seed = 0) {
  if (!Array.isArray(variants) || variants.length === 0) return null;
  const index = Math.abs(Number(seed) || 0) % variants.length;
  return variants[index];
}

export function createTemplateBook(templates = {}) {
  return {
    get: (key) => {
      const entry = templates[key];
      if (!entry) return null;
      return Array.isArray(entry) ? entry : [entry];
    },
    render(key, { slots = {}, seed = 0, fallback = null } = {}) {
      const variants = this.get(key);
      if (!variants) return fallback;
      const template = pickTemplate(variants, seed);
      return renderTemplate(template, slots);
    },
    has: (key) => Boolean(templates[key]),
  };
}
