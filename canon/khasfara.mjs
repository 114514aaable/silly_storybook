/**
 * canon/：卡法拉萨（Khas Fara），改编自 Jason Morningstar 的同名模组。
 *
 * 原作：Khas Fara, Village of Fear (2008)，CC-BY 3.0。
 * 本改编保留其核心人物与冲突；规则/数值部分不采用，改成世界书与裁决系统。
 */

export const CANON = {
  id: 'khasfara',
  title: '卡法拉萨 · 恐惧之村',
  time: { mode: 'auto', tickMs: 90000, ticksPerAction: 1, activityTicks: 1 },

  locations: {
    'place.gate': {
      name: '老门',
      map: { x: 0.2, y: 0.62 },
      description: '半里外的石拱门，曾经是商道繁荣的边界。拱下有火塘，还温着。',
      props: [
        { id: 'prop.pit', name: '火塘', at: '拱门下面' },
        { id: 'prop.bones', name: '羊骨堆', at: '火塘边上' },
      ],
    },
    'place.graves': {
      name: '墓地',
      map: { x: 0.36, y: 0.45 },
      description: '矮小的阿月浑子果园旁，一片很旧的墓地。几座坟被翻动过，土重新拍实。',
    },
    'place.square': {
      name: '村中',
      map: { x: 0.55, y: 0.52 },
      description: '土坯房、草顶、共用的灶。风里全是干土味，门口的狗都不叫。',
    },
    'place.temple': {
      name: '神庙',
      map: { x: 0.62, y: 0.4 },
      description: '村里最体面的公共建筑。红铜匠达内尔在这照顾山神，也照顾自己的女儿。',
      props: [
        { id: 'prop.forge', name: '红铜炉', at: '院子里' },
        { id: 'prop.symbol', name: '铜徽', at: '神案上' },
      ],
    },
    'place.hut': {
      name: '希拉特的偏屋',
      map: { x: 0.48, y: 0.7 },
      description: '接生婆被赶出水署后，在亲戚家的土坯房边上搭的一间小屋。',
    },
    'place.parcel': {
      name: '水署',
      map: { x: 0.78, y: 0.36 },
      description: '白石墙的大屋。村里唯一的水——暗渠在这里汇进水窖。',
      props: [
        { id: 'prop.cistern', name: '水窖', at: '院子正中' },
        { id: 'prop.trunk', name: '戏箱', at: '里屋角落' },
      ],
    },
  },

  npcs: {
    'npc.shirat': {
      name: '希拉特',
      detail: '做了三十年水官的接生婆，现在住偏屋',
      placement: { at: '偏屋门口' },
      knowledge: [
        '水署的水窖是全村唯一的水源',
        '辛塔用“摄魂”控制了拉姆',
      ],
      slots: {
        relation: { label: '关系', type: 'number', min: -5, max: 5, initial: 0, widget: 'bar' },
      },
    },
    'npc.danel': {
      name: '达内尔',
      detail: '红铜匠，也是村里的祭司，咳嗽很重',
      placement: { at: '神庙院子里' },
      slots: {
        relation: { label: '关系', type: 'number', min: -5, max: 5, initial: 0, widget: 'bar' },
      },
    },
    'npc.arbella': {
      name: '阿贝拉',
      detail: '达内尔的女儿，原本要和拉姆成亲',
      placement: { at: '神庙门口' },
    },
    'npc.simta': {
      name: '辛塔',
      detail: '红发、纹身、肩头停着一只猫头鹰的女人',
      placement: { at: '水署台阶上' },
      knowledge: [
        '她自称女巫，但她只会表演',
        '她控制了水窖，村里人不敢违逆',
      ],
      slots: {
        relation: { label: '关系', type: 'number', min: -5, max: 5, initial: 0, widget: 'bar' },
      },
    },
    'npc.asor': {
      name: '阿索尔',
      detail: '辛塔的儿子，醉了就找茬',
      placement: { at: '水署廊下' },
    },
    'npc.nardeen': {
      name: '纳丁',
      detail: '辛塔的保镖，背着一把处刑人的大剑',
      placement: { at: '水署门边' },
    },
    'npc.ram': {
      name: '拉姆',
      detail: '希拉特的儿子，被“摄魂”后听命于辛塔',
      placement: { at: '水署角落' },
      slots: {
        relation: { label: '关系', type: 'number', min: -5, max: 5, initial: 0, widget: 'bar' },
      },
    },
    'npc.rachagh': {
      name: '拉查格',
      detail: '鬣狗人（豺狼人）的女族长，纹皮，脾气很差',
      placement: { at: '村口' },
    },
  },

  clocks: {
    'clock.witch': { name: '辛塔的掌控', max: 4 },
    'clock.gnolls': { name: '鬣狗人将至', max: 4 },
  },

  clues: {
    'clue.graves': {
      name: '翻过的坟',
      description: '新土草草拍实，土里混着短短的黑毛。',
    },
    'clue.trunk': {
      name: '戏箱',
      description: '染发用的海娜、两三张画着符文的纸、一罐臭味很重的油膏——都不是法术。',
    },
    'clue.ram': {
      name: '拉姆的“诅咒”',
      description: '所谓摄魂，是辛塔骗他吃了父亲的尸骨，再让他自己相信。',
    },
    'clue.gnoll': {
      name: '鬣狗人的脚印',
      description: '村外小路上，一串赤脚的大脚印朝村里来。他们在找东西。',
    },
  },

  factLabels: {
    'fact.graves_seen': '墓地',
    'fact.trunk_seen': '戏箱',
    'fact.ram_exposed': '拉姆',
    'fact.simta_exposed': '假女巫',
    'fact.shirat_trusts': '希拉特信任你',
    'fact.arbella_safe': '阿贝拉',
    'fact.gnoll_parley': '与鬣狗人谈过',
    'fact.simta_gone': '辛塔离开',
  },
};
