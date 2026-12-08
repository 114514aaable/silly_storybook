/**
 * 最小 schema 校验器（零依赖）。
 *
 * 只覆盖 Storybook contracts 需要的形状，不是通用 JSON Schema 实现。
 * 错误信息带路径，例如：`$.clocks.clock.guard.max: 期望整数`。
 *
 * 约定：
 * - shape 是普通对象，`kind` 决定校验方式；
 * - 不抛异常的路径由 validate() 收集；assertValid() 会抛。
 */

function typeOf(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function isInteger(value) {
  return typeof value === 'number' && Number.isInteger(value);
}

// ---------------------------------------------------------------- shape 构造

export function str(opt = {}) {
  return { kind: 'string', ...opt };
}

export function num(opt = {}) {
  return { kind: 'number', ...opt };
}

export function bool(opt = {}) {
  return { kind: 'boolean', ...opt };
}

export function any(opt = {}) {
  return { kind: 'any', ...opt };
}

export function literal(value) {
  return { kind: 'literal', value };
}

export function oneOf(...values) {
  return { kind: 'enum', values };
}

export function union(...of) {
  return { kind: 'union', of };
}

export function arr(items, opt = {}) {
  return { kind: 'array', items, ...opt };
}

export function obj(fields, opt = {}) {
  return {
    kind: 'object',
    fields,
    optional: opt.optional ?? [],
    strict: opt.strict ?? true,
  };
}

export function record(values, opt = {}) {
  return { kind: 'record', values, ...opt };
}

// ------------------------------------------------------------------- 校验

function checkShape(shape, value, path, errors) {
  if (shape.nullable && value === undefined) return;
  if (value === undefined) {
    errors.push(`${path}: 缺少字段`);
    return;
  }
  if (value === null) {
    if (shape.nullable) return;
    errors.push(`${path}: 不允许 null`);
    return;
  }

  switch (shape.kind) {
    case 'any':
      return;

    case 'literal':
      if (value !== shape.value) errors.push(`${path}: 期望 ${JSON.stringify(shape.value)}`);
      return;

    case 'enum':
      if (!shape.values.includes(value)) {
        errors.push(`${path}: 期望 ${shape.values.map((v) => JSON.stringify(v)).join(' | ')}`);
      }
      return;

    case 'union': {
      const failures = [];
      for (const option of shape.of) {
        const optionErrors = [];
        checkShape(option, value, path, optionErrors);
        if (optionErrors.length === 0) return;
        failures.push(optionErrors[0]);
      }
      errors.push(`${path}: 不匹配联合类型（${failures.join('；')}）`);
      return;
    }

    case 'string': {
      if (typeof value !== 'string') {
        errors.push(`${path}: 期望 string，实际 ${typeOf(value)}`);
        return;
      }
      if (shape.minLength !== undefined && value.trim().length < shape.minLength) {
        errors.push(`${path}: 不能为空`);
      }
      if (shape.enum && !shape.enum.includes(value)) {
        errors.push(`${path}: 期望 ${shape.enum.join(' | ')}`);
      }
      if (shape.pattern && !shape.pattern.test(value)) {
        errors.push(`${path}: 格式不符 ${shape.pattern}`);
      }
      return;
    }

    case 'number': {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        errors.push(`${path}: 期望 number，实际 ${typeOf(value)}`);
        return;
      }
      if (shape.integer && !isInteger(value)) errors.push(`${path}: 期望整数`);
      if (shape.min !== undefined && value < shape.min) errors.push(`${path}: 不能小于 ${shape.min}`);
      if (shape.max !== undefined && value > shape.max) errors.push(`${path}: 不能大于 ${shape.max}`);
      return;
    }

    case 'boolean':
      if (typeof value !== 'boolean') errors.push(`${path}: 期望 boolean，实际 ${typeOf(value)}`);
      return;

    case 'array': {
      if (!Array.isArray(value)) {
        errors.push(`${path}: 期望 array，实际 ${typeOf(value)}`);
        return;
      }
      if (shape.min !== undefined && value.length < shape.min) {
        errors.push(`${path}: 至少 ${shape.min} 项，实际 ${value.length} 项`);
      }
      if (shape.max !== undefined && value.length > shape.max) {
        errors.push(`${path}: 最多 ${shape.max} 项，实际 ${value.length} 项`);
      }
      value.forEach((item, index) => checkShape(shape.items, item, `${path}[${index}]`, errors));
      return;
    }

    case 'object': {
      if (typeOf(value) !== 'object') {
        errors.push(`${path}: 期望 object，实际 ${typeOf(value)}`);
        return;
      }
      const optional = new Set(shape.optional);
      for (const [key, fieldShape] of Object.entries(shape.fields)) {
        const fieldPath = `${path}.${key}`;
        if (value[key] === undefined) {
          if (!optional.has(key)) errors.push(`${fieldPath}: 缺少字段`);
          continue;
        }
        checkShape(fieldShape, value[key], fieldPath, errors);
      }
      if (shape.strict) {
        for (const key of Object.keys(value)) {
          if (!(key in shape.fields)) errors.push(`${path}.${key}: 未知字段`);
        }
      }
      return;
    }

    case 'record': {
      if (typeOf(value) !== 'object') {
        errors.push(`${path}: 期望 object，实际 ${typeOf(value)}`);
        return;
      }
      for (const [key, item] of Object.entries(value)) {
        checkShape(shape.values, item, `${path}.${key}`, errors);
      }
      return;
    }

    default:
      throw new Error(`未知 schema kind: ${shape?.kind}`);
  }
}

/**
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function validate(value, shape) {
  const errors = [];
  checkShape(shape, value, '$', errors);
  return { ok: errors.length === 0, errors };
}

export function assertValid(value, shape, label = 'value') {
  const { ok, errors } = validate(value, shape);
  if (!ok) {
    throw new Error(`${label} 不合法：\n- ${errors.join('\n- ')}`);
  }
  return value;
}
