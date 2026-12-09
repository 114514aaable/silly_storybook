/**
 * canon/：只读设定集（第二本书 · 占位故事）。
 *
 * 它的作用是验证“书架能放多本书”，不是完整内容。
 */

export const CANON = {
  id: 'lantern',
  title: '灯塔的最后一夜',

  locations: {
    'lantern.room': {
      name: '塔顶',
      description: '风把窗玻璃推得发响，灯在转，海面上什么都没有。',
    },
  },

  npcs: {
    'npc.keeper': {
      name: '守塔人',
      detail: '整夜没合眼，手里攥着一串钥匙',
    },
  },

  clocks: {
    'clock.storm': { name: '风暴', max: 3 },
  },

  clues: {
    'clue.log': {
      name: '航海日志',
      description: '最后一页的日期是明天。',
    },
  },

  factLabels: {
    'fact.lamp_lit': '灯亮着',
    'fact.keeper_trusts': '守塔人信你',
    'clue.log': '航海日志',
  },
};
