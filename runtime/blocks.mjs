/**
 * 积木解释器：表达式 / 效果 / 规则。
 *
 * 只做数据解释，不做 IO、不读时间、不碰 Math.random（随机走 ctx.roll）。
 * 所有可变写操作都落到 ctx.state 上，由 activity 实例统一提交。
 */

function getPath(root, path) {
  let current = root;
  for (const key of String(path).split('.')) {
    if (current == null) return undefined;
    current = current[key];
  }
  return current;
}

function setPath(root, path, value) {
  const keys = String(path).split('.');
  let current = root;
  for (let index = 0; index < keys.length - 1; index += 1) {
    const key = keys[index];
    if (current[key] == null || typeof current[key] !== 'object') current[key] = {};
    current = current[key];
  }
  current[keys[keys.length - 1]] = value;
}

function asNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

export function evalExpr(expr, ctx) {
  if (expr === null || expr === undefined) return undefined;
  if (typeof expr === 'number' || typeof expr === 'boolean' || typeof expr === 'string') return expr;
  if (Array.isArray(expr)) return expr.map((item) => evalExpr(item, ctx));

  const keys = Object.keys(expr);
  if (keys.length !== 1) {
    const error = new Error(`表达式只能有一个操作符：${JSON.stringify(expr)}`);
    error.code = 'blocks.bad_expr';
    throw error;
  }

  const [op] = keys;
  const arg = expr[op];

  switch (op) {
    case 'var':
      return getPath(ctx.state, arg);
    case 'param':
      return getPath(ctx.params, arg);
    case 'add':
      return arg.reduce((sum, item) => sum + asNumber(evalExpr(item, ctx)), 0);
    case 'sub':
      return arg.slice(1).reduce((acc, item) => acc - asNumber(evalExpr(item, ctx)), asNumber(evalExpr(arg[0], ctx)));
    case 'mul':
      return arg.reduce((acc, item) => acc * asNumber(evalExpr(item, ctx)), 1);
    case 'eq':
      return evalExpr(arg[0], ctx) === evalExpr(arg[1], ctx);
    case 'ne':
      return evalExpr(arg[0], ctx) !== evalExpr(arg[1], ctx);
    case 'lt':
      return asNumber(evalExpr(arg[0], ctx)) < asNumber(evalExpr(arg[1], ctx));
    case 'lte':
      return asNumber(evalExpr(arg[0], ctx)) <= asNumber(evalExpr(arg[1], ctx));
    case 'gt':
      return asNumber(evalExpr(arg[0], ctx)) > asNumber(evalExpr(arg[1], ctx));
    case 'gte':
      return asNumber(evalExpr(arg[0], ctx)) >= asNumber(evalExpr(arg[1], ctx));
    case 'and':
      return arg.every((item) => Boolean(evalExpr(item, ctx)));
    case 'or':
      return arg.some((item) => Boolean(evalExpr(item, ctx)));
    case 'not':
      return !evalExpr(arg, ctx);
    case 'count': {
      const target = arg.list ? getPath(ctx.state, arg.list) : getPath(ctx.state, arg.slot);
      return Array.isArray(target) ? target.length : 0;
    }
    case 'sum': {
      const target = getPath(ctx.state, arg.list ?? arg.map);
      if (Array.isArray(target)) return target.reduce((total, item) => total + asNumber(item), 0);
      if (target && typeof target === 'object') return Object.values(target).reduce((total, item) => total + asNumber(item), 0);
      return 0;
    }
    case 'has': {
      const list = getPath(ctx.state, arg.list);
      return Array.isArray(list) && list.includes(evalExpr(arg.value, ctx));
    }
    case 'in': {
      const value = evalExpr(arg[0], ctx);
      return Array.isArray(arg[1]) && arg[1].includes(value);
    }
    case 'roll': {
      const value = ctx.roll(String(arg));
      if (Array.isArray(ctx.rolls)) ctx.rolls.push(value);
      return value;
    }
    default: {
      const error = new Error(`未知表达式操作符：${op}`);
      error.code = 'blocks.unknown_op';
      throw error;
    }
  }
}

export function applyEffect(effect, ctx) {
  if (!effect || typeof effect !== 'object') {
    const error = new Error('效果必须是对象');
    error.code = 'blocks.bad_effect';
    throw error;
  }

  if (effect.set) {
    setPath(ctx.state, effect.set.var, evalExpr(effect.value, ctx));
    return;
  }
  if (effect.add) {
    const current = asNumber(getPath(ctx.state, effect.add.var));
    setPath(ctx.state, effect.add.var, current + asNumber(evalExpr(effect.value, ctx)));
    return;
  }
  if (effect.push) {
    const list = getPath(ctx.state, effect.push.list);
    if (!Array.isArray(list)) {
      const error = new Error(`push 的目标不是列表：${effect.push.list}`);
      error.code = 'blocks.bad_push';
      throw error;
    }
    list.push(evalExpr(effect.value, ctx));
    return;
  }
  if (effect.remove) {
    const list = getPath(ctx.state, effect.remove.list);
    if (Array.isArray(list)) {
      const index = list.indexOf(evalExpr(effect.value, ctx));
      if (index >= 0) list.splice(index, 1);
    }
    return;
  }
  if (effect.emit) {
    if (effect.emit.observation) ctx.observations.push(String(effect.emit.observation));
    if (effect.emit.hook) ctx.hooks.push(String(effect.emit.hook));
    return;
  }
  if (effect.effect) {
    ctx.effects.push({ ...effect.effect });
    return;
  }
  if (effect.win !== undefined) {
    ctx.done = true;
    ctx.result = { success: true, message: String(effect.win) };
    return;
  }
  if (effect.lose !== undefined) {
    ctx.done = true;
    ctx.result = { success: false, message: String(effect.lose) };
    return;
  }

  const error = new Error(`未知效果：${JSON.stringify(effect)}`);
  error.code = 'blocks.unknown_op';
  throw error;
}

export function runRule(rule, ctx) {
  for (const step of rule.steps ?? []) {
    if (ctx.done) break;
    const passes = step.when === undefined ? true : Boolean(evalExpr(step.when, ctx));
    if (!passes) continue;
    for (const effect of step.then ?? []) {
      if (ctx.done) break;
      applyEffect(effect, ctx);
    }
  }
}
