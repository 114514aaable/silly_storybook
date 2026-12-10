/**
 * 模块注册表：把"写死在代码里的机制"变成"可插拔的模块"。
 *
 * 为接模型铺路：观察者、判定器、世界查询都作为 capability 注册。
 * 现在只有内置模块；以后 LLM observer 只是多一个模块。
 */

export function defineModule({ id, version = 1, provides = [], requires = [], create }) {
  if (!id) throw new Error('module.id 不能为空');
  if (!Array.isArray(provides) || provides.length === 0) throw new Error(`${id}: provides 不能为空`);
  if (typeof create !== 'function') throw new Error(`${id}: create 必须是函数`);
  return { id, version, provides, requires, create };
}

/**
 * 组装注册表：同一 capability 只能有一个提供者；缺依赖直接报错。
 * @returns {{ get: (capability: string) => object, has: (capability: string) => boolean, modules: object[] }}
 */
export function buildModuleRegistry(modules = []) {
  const providers = new Map();

  for (const mod of modules) {
    for (const capability of mod.provides) {
      const existing = providers.get(capability);
      if (existing) {
        throw new Error(`capability "${capability}" 有两个提供者：${existing.id} 与 ${mod.id}`);
      }
      providers.set(capability, mod);
    }
  }

  for (const mod of modules) {
    for (const required of mod.requires ?? []) {
      if (!providers.has(required)) {
        throw new Error(`module ${mod.id} 缺少依赖：${required}`);
      }
    }
  }

  return {
    has: (capability) => providers.has(capability),
    get: (capability) => {
      const mod = providers.get(capability);
      if (!mod) throw new Error(`没有模块提供 capability：${capability}`);
      return mod;
    },
    modules: [...modules],
  };
}
