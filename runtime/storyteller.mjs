/**
 * Storyteller 端口（M4 才长出内容，现在只是接口）。
 *
 * 借 docs/07 模式 6：bootstrap 阶段就把它装进来，但默认什么都不做。
 * 现在返回 null 是明确行为，不是待办注释——M0/M1 不应该有随机事件。
 */

export function createStoryteller({ cards = [] } = {}) {
  return {
    cards,

    /**
     * @param {{ node: object, state: object, stack: string[] }} _context
     * @returns {null | { sceneId: string, cardId: string }}
     */
    maybeEvent(_context) {
      return null;
    },
  };
}
