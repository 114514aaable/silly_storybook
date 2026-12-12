/**
 * canon/：只读设定集。
 *
 * 这里只放“名词”——地点、NPC、时钟、线索。
 * 不放剧情（剧情在 content/），不放运行时状态（状态在 NarrativeState）。
 * AI 可以提议改 canon，但只有人能落笔（PROJECT.md §10）。
 */

export const CANON = {
  id: 'tavern',
  title: '酒馆的一夜',

  locations: {
    'tavern.door': {
      name: '门口',
      description: '雨从傍晚就没停。灯是这条街上唯一还亮着的。',
      anchors: [
        { id: 'anchor.door', name: '门', x: 0.5, y: 0.52 },
        { id: 'anchor.doorlamp', name: '门灯', x: 0.72, y: 0.28 },
      ],
    },
    'tavern.bar': {
      name: '吧台',
      description: '烧柴的爆响压在头顶。抹布、酒渍、一盏吊得太低的灯。',
      slots: {
        cellarOpen: { label: '地窖锁', type: 'bool', initial: false, widget: 'square' },
      },
      anchors: [
        { id: 'anchor.counter', name: '吧台', x: 0.5, y: 0.62 },
        { id: 'anchor.lamp', name: '吊灯', x: 0.55, y: 0.14 },
      ],
      props: [
        { id: 'prop.mug', name: '杯子', anchor: 'anchor.counter', relation: 'at' },
        { id: 'prop.cloth', name: '抹布', anchor: 'anchor.counter', relation: 'near' },
      ],
    },
    'tavern.corner': {
      name: '角落',
      description: '最里面那张桌子。桌面上有水渍，边缘起毛的纸压着一枚蜡印。',
      anchors: [
        { id: 'anchor.table', name: '桌子', x: 0.46, y: 0.58 },
      ],
      props: [
        { id: 'prop.paper', name: '蜡印纸', anchor: 'anchor.table', relation: 'at' },
        { id: 'prop.cup', name: '冷掉的酒', anchor: 'anchor.table', relation: 'near' },
      ],
    },
  },

  npcs: {
    'npc.innkeeper': {
      name: '老板',
      detail: '擦同一只杯子擦了半晚的人',
      slots: {
        relation: { label: '关系', type: 'number', min: -5, max: 5, initial: 0, widget: 'bar' },
        keyLent: { label: '钥匙', type: 'bool', initial: false, widget: 'square' },
      },
      placement: { anchor: 'anchor.counter', relation: 'behind', certainty: 0.95 },
    },
    'npc.salt_merchant': {
      name: '灰袍客人',
      detail: '坐在靠窗那张桌子上，面前的杯子没动过',
      placement: { anchor: 'anchor.counter', relation: 'left-of', certainty: 0.85 },
    },
  },

  clocks: {
    'clock.rumor': { name: '南路的传闻', max: 4 },
    'clock.guard': { name: '守卫的耐心', max: 4 },
  },

  clues: {
    'clue.salt': {
      name: '盐渍',
      description: '灰袍客人袖口上那圈白霜似的盐渍。',
    },
    'clue.letter': {
      name: '批号纸',
      description: '角落桌上那张折过很多次的纸，盐路批号，压着一枚没干的蜡印。',
    },
    'clue.key': {
      name: '铜钥匙',
      description: '吧台底下木箱里的铜钥匙，齿口磨得发亮，拴着一小段麻绳。',
    },
  },

  /**
   * 哪些 fact 可以出现在玩家 HUD 上（属性面板）。
   * 没登记的一律不暴露 —— 隐藏事实不会因为 UI 而被漏出去。
   */
  factLabels: {
    'fact.door_noticed': '门口',
    'fact.door_listened': '门缝',
    'fact.innkeeper_warm': '老板记得你',
    'fact.crate_opened': '木箱',
    'fact.letter_read': '批号纸',
    'fact.left_by_backdoor': '走后门',
    'event.guard_arrives': '守卫到了',
  },
};
