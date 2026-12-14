/**
 * 位置描述模板：给 LLM 和界面共用的一套"物品；位置"写法。
 *
 * 位置是自由文本，模板只是建议；LLM 可以根据场景自创说法。
 */

export const POSITION_SEPARATOR = '；';

/** 模板里的 {name} = 物品名，{anchor} = 参照物，{where} = 方位（上/旁/后/前/里）。 */
export const POSITION_TEMPLATES = Object.freeze([
  '{anchor}{where}',        // 吧台边上
  '{where}{anchor}',        // 头顶的吊灯 → 用于 at 的短语形式
  '{anchor}附近',
  '{anchor}后面',
  '离{anchor}两步远',
]);

export function renderPosition(template, { anchor = '', where = '' } = {}) {
  return String(template).replaceAll('{anchor}', anchor).replaceAll('{where}', where);
}

/** 把一组实体压成"物品；位置"的短语，给 LLM 用。 */
export function describePositions(entities = []) {
  return entities
    .filter((entity) => entity && entity.name)
    .map((entity) => (entity.at ? `${entity.name}${POSITION_SEPARATOR}${entity.at}` : entity.name))
    .join('、');
}

/** 给提示词的写法说明。 */
export const POSITION_RULE = '位置写法：用"名称；位置"格式，位置尽量简短（如 吧台；屋子中央、杯子；吧台边上）。可以在模板基础上自创方位说法（如 在…旁 / 在…后 / 在…上方）。';
