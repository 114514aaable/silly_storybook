/**
 * 卡法拉萨（Khas Fara）内容包：老门 → 村子 → 水署 / 神庙 / 偏屋 → 夜。
 *
 * 改编自 Jason Morningstar《Khas Fara, Village of Fear》(2008, CC-BY 3.0)。
 */

export const NODES = {
  'khas.gate': {
    id: 'khas.gate',
    title: '卡法拉萨 · 老门',
    map: { x: 0.18, y: 0.62 },
    locations: ['place.gate'],
    entries: [
      {
        narration:
          '商道从低地一路爬上来，风变得又干又硬。\n' +
          '半里外的石拱门缺了一角，拱下火塘还温着；旁边堆着羊骨，和一小堆被特意分开的、属于鬣狗人的粪便。',
        observations: ['再往里，就是卡法拉萨。村口没有人迎出来。'],
        hooks: ['火塘边有新鲜的脚印，往村里去了。'],
      },
    ],
    idle: {
      narration: '你在拱门下站了一会儿。风把火塘吹得明明灭灭。',
      effects: [
        {
          op: 'clock.advance',
          key: 'clock.witch',
          label: '辛塔的掌控',
          note: '天光又暗了一分，村里还是没人出来。',
        },
      ],
      hooks: ['远处传来一声很短的狗叫，然后戛然而止。'],
    },
    actions: [
      {
        id: 'khas.enter',
        kind: 'move',
        label: '走进村子',
        narration: '你沿着商道往里走，土坯房渐渐多了起来。',
        next: 'khas.village',
      },
      {
        id: 'khas.gate_to_graves',
        kind: 'move',
        label: '先去看看路边的墓地',
        narration: '你拐进路旁的阿月浑子果园。',
        next: 'khas.graves',
      },
    ],
  },

  'khas.graves': {
    id: 'khas.graves',
    title: '卡法拉萨 · 墓地',
    map: { x: 0.36, y: 0.45 },
    locations: ['place.graves'],
    idle: {
      narration: '风从果园里穿过去，把新土吹起一层。你站着，没有再动那些坟。',
      observations: ['土里的黑毛在风里轻轻动了一下。'],
      hooks: ['村子的方向飘来一点烟味，很快又散了。'],
    },
    entries: [
      {
        narration:
          '果园边上是一片很旧的墓地。\n' +
          '有半打坟的土被翻动过，又草草拍实。土里混着短短的黑毛，还有几根被啃过的骨头。',
        observations: ['翻动的手法很仓促，不像行家。'],
        hooks: ['新土下面埋着什么——或者，是谁在挖？'],
      },
    ],
    actions: [
      {
        id: 'khas.search_graves',
        kind: 'search',
        label: '仔细查看被翻动的坟',
        narration: '你蹲下去，用手指拨开新土。',
        effects: [
          {
            op: 'clue.reveal',
            id: 'clue.graves',
            label: '线索 · 翻过的坟',
            note: '土里混着短短的黑毛——不是人的。',
          },
          {
            op: 'fact.set',
            key: 'fact.graves_seen',
            value: true,
            label: '墓地',
            note: '你记住了翻动的手法：仓促，像是被人催着。',
          },
        ],
        hooks: ['鬣狗会挖坟。可谁在指使它们？'],
      },
      {
        id: 'khas.graves_to_village',
        kind: 'move',
        label: '往村里走',
        narration: '你拍掉手上的土，沿着小路走进村子。',
        next: 'khas.village',
      },
    ],
  },

  'khas.village': {
    id: 'khas.village',
    title: '卡法拉萨 · 村中',
    map: { x: 0.55, y: 0.52 },
    locations: ['place.square'],
    entries: [
      {
        narration:
          '土坯房、草顶、共用的灶。村里的狗不叫。\n' +
          '有人看见你，低头往屋里退；也有人远远地看着，像在等你先开口。',
        observations: ['水署的白墙在坡上，是这里最气派的房子。'],
        hooks: ['一个抱着孩子的女人小声说：“别去水署。”'],
      },
    ],
    idle: {
      narration: '你在村中站了一会儿，听见有人把门掩上。',
      effects: [
        {
          op: 'clock.advance',
          key: 'clock.witch',
          label: '辛塔的掌控',
          note: '村里人不敢抬头，话也更少了。',
        },
      ],
      hooks: ['有人往水署的方向看了一眼，又赶紧收回目光。'],
    },
    actions: [
      {
        id: 'khas.to_temple',
        kind: 'move',
        label: '去神庙找达内尔',
        narration: '你朝村里最体面的那座建筑走去。',
        next: 'khas.temple',
      },
      {
        id: 'khas.to_hut',
        kind: 'move',
        label: '去找接生婆希拉特',
        narration: '有人悄悄给你指了路边那间偏屋。',
        next: 'khas.hut',
      },
      {
        id: 'khas.to_parcel',
        kind: 'move',
        label: '上坡去水署',
        narration: '你沿着坡道走向白石墙的大屋。',
        next: 'khas.parcel',
      },
      {
        id: 'khas.to_graves',
        kind: 'move',
        label: '出村去看墓地',
        narration: '你回头往村外走。',
        next: 'khas.graves',
      },
      {
        id: 'khas.to_night',
        kind: 'move',
        label: '等到入夜，看看会发生什么',
        narration: '你找了个避风的屋檐下，等着天黑。',
        effects: [
          {
            op: 'story.advance',
            phases: 1,
            label: '故事时间',
            note: '黄昏沉下去，山谷里只剩下风声。',
          },
        ],
        next: 'khas.night',
      },
    ],
  },

  'khas.temple': {
    id: 'khas.temple',
    title: '卡法拉萨 · 神庙',
    map: { x: 0.62, y: 0.4 },
    locations: ['place.temple'],
    npcs: ['npc.danel', 'npc.arbella'],
    idle: {
      narration: '你站在神庙的院子里，炉火低低地烧着。达内尔又咳了一阵，阿贝拉低头给郁金香浇水。',
      observations: ['阿贝拉浇花的手在抖。'],
      hooks: ['没有人开口，风把铜饰吹得轻轻相碰。'],
    },
    entries: [
      {
        narration:
          '神庙不大，但收拾得很干净。院子的棚下是红铜炉，炉边挂着成串的铜饰。\n' +
          '达内尔咳得很深，阿贝拉在门口整理一盆郁金香。',
        observations: ['阿贝拉的手指一直绞着衣角。'],
        hooks: ['“你是外地来的？”达内尔问，声音哑得厉害。'],
      },
    ],
    actions: [
      {
        id: 'khas.temple_to_village',
        kind: 'move',
        label: '回到村中',
        narration: '你退出神庙的院子。',
        next: 'khas.village',
      },
      {
        id: 'khas.temple_to_parcel',
        kind: 'move',
        label: '去水署看看',
        narration: '你沿着坡道往上走。',
        next: 'khas.parcel',
      },
    ],
  },

  'khas.hut': {
    id: 'khas.hut',
    title: '卡法拉萨 · 希拉特的偏屋',
    map: { x: 0.48, y: 0.7 },
    locations: ['place.hut'],
    npcs: ['npc.shirat'],
    idle: {
      narration: '偏屋里很静。希拉特捻着那截线头，偶尔看你一眼。',
      observations: ['她把线头绕在手指上，一圈，又一圈。'],
      hooks: ['“你要问什么，就问吧。”她终于说。'],
    },
    entries: [
      {
        narration:
          '偏屋又矮又暗。希拉特坐在门口，手里捻着一小截线头。\n' +
          '她抬头看你，眼睛里没有多少惊讶，倒像是早就等着有人来。',
        observations: ['屋角堆着几只旧陶罐，墙上挂着一束晒干的药草。'],
        hooks: ['“你是来问水署的事，还是来问拉姆的？”'],
      },
    ],
    actions: [
      {
        id: 'khas.search_hut',
        kind: 'search',
        label: '翻看希拉特留着的旧账',
        narration: '你征得她点头，翻开了墙角那摞发黄的账页。',
        effects: [
          {
            op: 'fact.set',
            key: 'fact.shirat_trusts',
            value: true,
            label: '希拉特信任你',
            note: '账页上记着水署历年分发水的数目，一笔一笔，从没断过。',
          },
        ],
        hooks: ['“她没来之前，村里没饿死过一个人。”希拉特说。'],
      },
      {
        id: 'khas.hut_to_village',
        kind: 'move',
        label: '回到村中',
        narration: '你从偏屋出来，走回村中的空地。',
        next: 'khas.village',
      },
    ],
  },

  'khas.parcel': {
    id: 'khas.parcel',
    title: '卡法拉萨 · 水署',
    map: { x: 0.78, y: 0.36 },
    locations: ['place.parcel'],
    npcs: ['npc.simta', 'npc.asor', 'npc.nardeen', 'npc.ram'],
    entries: [
      {
        narration:
          '白石墙的大屋，院子正中是水窖。\n' +
          '台阶上站着一个红发、满身纹身的女人，肩头停着一只脏白的猫头鹰；廊下是醉醺醺的阿索尔，门边站着背大剑的纳丁。角落里，拉姆低头站着，像不在这里。',
        observations: ['辛塔在打量你，像在估一件旧货的价钱。'],
        hooks: ['“外乡人，”她开口了，“卡法拉萨欢迎你。”'],
      },
    ],
    idle: {
      narration: '你站在水署院子里。辛塔没有催你，只是笑着看你。',
      effects: [
        {
          op: 'clock.advance',
          key: 'clock.witch',
          label: '辛塔的掌控',
          note: '水窖边的人都不说话，等着她先开口。',
        },
      ],
      hooks: ['有人从窗后看你，又缩了回去。'],
    },
    actions: [
      {
        id: 'khas.search_trunk',
        kind: 'search',
        label: '趁没人注意，翻看里屋的戏箱',
        narration: '你侧身进了里屋，掀开那只旧木箱。',
        effects: [
          {
            op: 'clue.reveal',
            id: 'clue.trunk',
            label: '线索 · 戏箱',
            note: '海娜染剂、画着符文的纸、一罐臭油膏——那些“法术”，不过是道具。',
          },
          {
            op: 'fact.set',
            key: 'fact.trunk_seen',
            value: true,
            label: '戏箱',
            note: '你确认了：她的把戏靠的是箱子，不是魔法。',
          },
        ],
        hooks: ['没有咒文，没有魔药，只有用来装扮的颜料和油膏。'],
      },
      {
        id: 'khas.expose_simta',
        kind: 'custom',
        label: '当众揭穿辛塔的把戏',
        narration: '你回过身，把箱子里的东西一件件说给院里的人听。',
        effects: [
          {
            op: 'fact.set',
            key: 'fact.simta_exposed',
            value: true,
            label: '假女巫',
            note: '阿索尔想动手，却被纳丁按住了肩；辛塔的脸第一次僵住。',
          },
          {
            op: 'clock.advance',
            key: 'clock.witch',
            label: '辛塔的掌控',
            note: '村里人开始窃窃私语，有人往后退了一步。',
          },
        ],
        hooks: ['她没有仙法。她只有三个帮凶、一只猫头鹰和一群信了她的人。'],
      },
      {
        id: 'khas.parcel_to_village',
        kind: 'move',
        label: '离开水署，回村里',
        narration: '你走下台阶，辛塔的目光一直跟着你。',
        next: 'khas.village',
      },
    ],
  },

  'khas.night': {
    id: 'khas.night',
    title: '卡法拉萨 · 夜',
    map: { x: 0.55, y: 0.84 },
    locations: ['place.square'],
    npcs: ['npc.rachagh'],
    idle: {
      narration: '夜里，鬣狗在村口来回踱步，鼻息喷在土上。拉查格一动不动地盯着你。',
      observations: ['她身后那几个战士把手按在了武器上。'],
      hooks: ['风里有一股越来越近的腥味。'],
    },
    entries: [
      {
        narration:
          '入夜后，风里多了另一种气味：又腥又骚，像很久没洗过的野兽。\n' +
          '村口出现了一群披着破皮的鬣狗人。为首的那个比旁人高出半个头，身后跟着六只龇着牙的鬣狗——她被族里叫作“斑纹者”拉查格。',
        observations: ['她们不像是来劫掠的。她们在找什么。'],
        hooks: ['拉查格吸了吸鼻子，用生硬的通用语说：“谁打了……鬣狗？”'],
      },
    ],
    actions: [
      {
        id: 'khas.parley_gnolls',
        kind: 'custom',
        label: '上前和拉查格说话',
        narration: '你举起空空的双手，慢慢朝村口走去。',
        effects: [
          {
            op: 'fact.set',
            key: 'fact.gnoll_parley',
            value: true,
            label: '与鬣狗人谈过',
            note: '拉查格听完，喉咙里滚出一声低吼，没有下令动手。',
          },
          {
            op: 'clock.advance',
            key: 'clock.gnolls',
            label: '鬣狗人将至',
            note: '她的族人围得更近了，等着一个答复。',
          },
        ],
        hooks: ['她要一个说法：鬣狗不能被当牲口抽打。'],
      },
      {
        id: 'khas.night_to_end',
        kind: 'move',
        label: '让辛塔自己面对她们',
        narration: '你侧过身，把通往水署的路让开。',
        effects: [
          {
            op: 'fact.set',
            key: 'fact.simta_gone',
            value: true,
            label: '辛塔离开',
            note: '鬣狗人的吼声一路往水署去了。那边很快传来叫喊，然后是沉默。',
          },
        ],
        next: 'khas.ending',
      },
      {
        id: 'khas.night_leave',
        kind: 'move',
        label: '趁乱离开卡法拉萨',
        narration: '你退回墙根，沿着来时的商道往外走。',
        next: 'khas.ending',
      },
    ],
  },

  'khas.ending': {
    id: 'khas.ending',
    title: '卡法拉萨 · 之后',
    map: { x: 0.9, y: 0.8 },
    locations: ['place.square'],
    end: true,
    entries: [
      {
        when: [{ fact: 'fact.simta_exposed' }, { fact: 'fact.simta_gone' }],
        narration:
          '天亮时，水署的院门开着。\n辛塔和她的儿子、保镖都不在了；白墙上留着一道被火燎过的黑印。水窖边，希拉特正在替拉姆理衣领。',
        observations: ['拉姆抬头看了一眼太阳，像是刚被人从梦里叫醒。'],
        hooks: ['卡法拉萨今年第一次没有在春天断水。'],
      },
      {
        when: [{ fact: 'fact.trunk_seen' }],
        narration:
          '你离开时，回头看见水署的台阶。\n风把里屋的门吹开一条缝，那只戏箱翻倒着，染剂洒了一地。',
        observations: ['村里人还没有人敢去捡。'],
        hooks: ['他们只是还需要一点时间。'],
      },
      {
        when: [{ fact: 'fact.gnoll_parley' }],
        narration:
          '拉查格带着她的族人和鬣狗走了。\n走之前她回头看你一眼，把一根还带着腥气的羽毛扔在你脚边。',
        observations: ['羽毛很硬，根部被啃得发白。'],
        hooks: ['至少在旧商道上，这一夜她们认了你这个人。'],
      },
      {
        narration:
          '你沿着商道离开。风把身后的炊烟压得很低。\n卡法拉萨小了，最后缩成山谷里一团灰。',
        observations: ['没有人送你。'],
        hooks: ['但村子还在那里。'],
      },
    ],
    actions: [],
  },
};

export const START_NODE = 'khas.gate';
