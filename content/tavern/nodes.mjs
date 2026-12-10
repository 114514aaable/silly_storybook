/**
 * 酒馆切片的三幕：tavern.arrival → tavern.rumor → tavern.leave。
 *
 * 内容格式（唯一一套，不另造第二套）：
 *   node = { id, title, locations, npcs?, activities?, ambient?,
 *            entries[{ when?, narration, effects?, observations?, hooks?, risks? }],
 *            idle?, actions[] }
 *   action = { id, kind, label, narration, at?, when?, check?,
 *              effects?, observations?, hooks?, risks?,
 *              location?, next?, onSuccess?, onFailure? }
 *
 * 写内容的规矩：
 * - 每个 effect 必须带 note（玩家能看见的后果）；
 * - 有 check 就必须同时写 onSuccess 和 onFailure；
 * - 每个场景的最后一个入口不写 when（兜底）；
 * - 结束场景必须留钩子。
 */

export const NODES = {
  'tavern.arrival': {
    id: 'tavern.arrival',
    title: '酒馆 · 门口',
    locations: ['tavern.door'],
    entries: [
      {
        narration:
          '雨从傍晚就开始下。酒馆门口的灯是这条街上唯一还亮着的，招牌缺了一角，风一吹就响。\n' +
          '门缝里漏出油烟和麦芽味，还有几句被压得很低的争执。',
        observations: ['门口的台阶是新抹的水泥，上面还留着一个朝外的鞋印。'],
        hooks: ['你靠近的时候，门里的争执停了一下——他们听见了。'],
      },
    ],
    idle: {
      narration: '你在屋檐下站着，雨顺着瓦口连成一条线。',
      effects: [
        {
          op: 'clock.advance',
          key: 'clock.guard',
          label: '守卫的耐心',
          note: '街角有人提着灯走过去，脚步没有停。',
        },
      ],
      hooks: ['那盏灯又折回来了。'],
    },
    actions: [
      {
        id: 'arrival.observe',
        kind: 'search',
        label: '先看一圈门面，不急着进去',
        narration: '你没有急着进去，先退后半步看了看这间屋子。',
        effects: [
          {
            op: 'fact.set',
            key: 'fact.door_noticed',
            value: true,
            label: '门口',
            note: '门框上新钉了一根铁钉，钉头还亮着，没生锈。',
          },
        ],
        hooks: ['门里刚有人加固过——或者刚被破过。'],
      },
      {
        id: 'arrival.listen',
        kind: 'wait',
        label: '贴到门缝上听',
        narration: '你把耳朵凑近门缝。',
        check: { dc: 8 },
        onSuccess: {
          narration: '你听清了一句半：“……南路那批，还没出城。”',
          effects: [
            {
              op: 'clock.advance',
              key: 'clock.rumor',
              label: '南路的传闻',
              note: '争执声停了一瞬，有人换了个话题。',
            },
          ],
          hooks: ['“南路”这个词，屋里的人说了两次。'],
        },
        onFailure: {
          narration: '你只听见烧柴的爆响和自己的心跳。',
          effects: [
            {
              op: 'fact.set',
              key: 'fact.door_listened',
              value: true,
              label: '门缝',
              note: '门里的声音没有变小，反而多了一个人的脚步。',
            },
          ],
          hooks: ['门里有人笑了一声，像是笑你。'],
        },
      },
      {
        id: 'arrival.enter',
        kind: 'move',
        label: '推门进去',
        narration: '你推开门。门轴响了一声，屋里三个人同时抬头。',
        next: 'tavern.rumor',
      },
      {
        id: 'arrival.leave',
        kind: 'move',
        label: '不进去了，转身走进雨里',
        narration: '你把手从门上收回来，转身走进雨里。',
        effects: [
          {
            op: 'story.advance',
            phases: 1,
            label: '故事时间',
            note: '雨比刚才更密了，街口的灯已经点上。',
          },
        ],
        next: 'tavern.leave',
      },
    ],
  },

  'tavern.rumor': {
    id: 'tavern.rumor',
    title: '酒馆 · 吧台',
    locations: ['tavern.bar', 'tavern.corner'],
    npcs: ['npc.innkeeper', 'npc.salt_merchant'],
    activities: [
      { id: 'act.wipe', label: '老板在擦同一只杯子，擦了很久。' },
      { id: 'act.watch', label: '灰袍客人的眼睛一直停在门口。' },
    ],
    ambient: ['盐商把杯子转到背光的一面。', '老板的抹布停在台面上，又接着擦。'],
    entries: [
      {
        narration:
          '门在你身后合上，雨声被关在外面。屋里只剩烧柴的爆响。\n' +
          '吧台后面的人抬眼看你一下，又低头擦杯子。靠窗那张桌子上坐着一个穿灰袍的客人，面前的杯子没动过。',
        observations: ['三个座位，两把椅子空着；最里面那把椅背上搭着一件湿外套。'],
        hooks: ['灰袍客人的袖口有一圈发白的东西。'],
      },
    ],
    idle: {
      narration: '你在原地站了一会儿。屋里的声音慢慢又浮起来。',
      effects: [
        {
          op: 'clock.advance',
          key: 'clock.guard',
          label: '守卫的耐心',
          note: '门口的影子换了个站姿。',
        },
      ],
      hooks: ['门外有人停了下来，没有推门。'],
    },
    actions: [
      {
        id: 'rumor.pour_drink',
        kind: 'custom',
        npcId: 'npc.innkeeper',
        label: '给老板也倒一杯',
        at: ['tavern.bar'],
        narration: '你拿起酒壶，先给老板倒了半杯。',
        effects: [
          {
            op: 'entity.add',
            entity: 'npc.innkeeper',
            key: 'relation',
            by: 1,
            label: '老板',
            note: '他接了，没说什么，但把杯子留在了手边。',
          },
        ],
        observations: ['他把抹布换到了另一只手上。'],
      },
      {
        id: 'rumor.ask_key',
        kind: 'custom',
        npcId: 'npc.innkeeper',
        label: '向老板要一把钥匙',
        at: ['tavern.bar'],
        when: {
          all: [
            { entityAtLeast: { entity: 'npc.innkeeper', key: 'relation', value: 2 } },
            { entityEquals: { entity: 'npc.innkeeper', key: 'keyLent', value: false } },
          ],
        },
        narration: '你把空杯推回去：“后头那扇门，能借把钥匙吗？”',
        effects: [
          {
            op: 'item.add',
            id: 'item.bronze_key',
            label: '铜钥匙',
            note: '他从围裙里摸出一把铜钥匙，放在台面上。',
          },
          {
            op: 'entity.set',
            entity: 'npc.innkeeper',
            key: 'keyLent',
            value: true,
            label: '钥匙',
            note: '他把钥匙给了你，只此一次。',
          },
        ],
        observations: ['钥匙是温的，像是刚从口袋掏出来。'],
      },
      {
        id: 'rumor.cellar_lock',
        kind: 'search',
        label: '撬开地窖的锁',
        at: ['tavern.bar'],
        narration: '你蹲到吧台后面那扇小门边，把发卡掰直。',
        activity: { packId: 'activity.lockpick', params: { dc: 3 } },
      },
      {
        id: 'rumor.talk_innkeeper',
        kind: 'talk',
        npcId: 'npc.innkeeper',
        label: '和老板搭话',
        at: ['tavern.bar'],
        narration: '你把杯子往吧台里推了推：“今晚不太平？”',
        check: { dc: 7, bonusFacts: ['fact.door_noticed'] },
        onSuccess: {
          narration: '老板往门口看了一眼，压低声音：“不太平。”他给你添了半杯，没要钱。',
          effects: [
            {
              op: 'clock.advance',
              key: 'clock.rumor',
              label: '南路的传闻',
              note: '他把声音又压低了半格，说到“南路”就停了。',
            },
            {
              op: 'fact.set',
              key: 'fact.innkeeper_warm',
              value: true,
              label: '老板',
              note: '他添酒的时候把杯子推到你手边，而不是搁在台面中间。',
            },
          ],
          hooks: ['他说“盐路”，又立刻改口成“南路”。'],
        },
        onFailure: {
          narration: '老板把抹布往肩上一甩：“喝酒就喝酒。”',
          effects: [
            {
              op: 'clock.advance',
              key: 'clock.guard',
              label: '守卫的耐心',
              note: '他抬高的声音让靠窗那个人回了一下头。',
            },
            {
              op: 'relationship.change',
              actor: 'npc.innkeeper',
              by: -1,
              label: '老板',
              note: '他的手停在台面上，等你走开。',
            },
          ],
          hooks: ['靠窗那个人开始留意你的手。'],
        },
      },
      {
        id: 'rumor.ask_merchant',
        kind: 'talk',
        npcId: 'npc.salt_merchant',
        label: '端着杯子去问灰袍客人',
        at: ['tavern.bar'],
        when: [{ clockAtLeast: { key: 'clock.rumor', value: 1 } }],
        narration: '你在灰袍客人对面坐下，把杯子放在桌上：“你是走盐路的？”',
        check: { dc: 8 },
        onSuccess: {
          narration: '他笑了一下，没有否认，也没有回答。',
          effects: [
            {
              op: 'clue.reveal',
              id: 'clue.salt',
              label: '线索 · 盐渍',
              note: '他抬手时，袖口翻出一圈白霜似的盐渍。',
            },
            {
              op: 'relationship.change',
              actor: 'npc.salt_merchant',
              by: 1,
              label: '灰袍客人',
              note: '他把杯子往你这边挪了半寸。',
            },
          ],
          hooks: ['他说他不是走盐路的——可袖口的盐比走盐路的人还厚。'],
        },
        onFailure: {
          narration: '他没有抬头：“你认错人了。”',
          effects: [
            {
              op: 'relationship.change',
              actor: 'npc.salt_merchant',
              by: -1,
              label: '灰袍客人',
              note: '他把手缩回桌子底下，杯底磕在木头上。',
            },
          ],
          hooks: ['他开始频繁地看后门。'],
        },
      },
      {
        id: 'rumor.search_crate',
        kind: 'search',
        label: '借着系鞋带，蹲下去摸吧台底下的木箱',
        at: ['tavern.bar'],
        narration: '你蹲下去，摸到吧台底下那只木箱。',
        check: { dc: 9 },
        onSuccess: {
          narration: '箱子没锁，扣环是松的。',
          effects: [
            {
              op: 'clue.reveal',
              id: 'clue.key',
              label: '线索 · 铜钥匙',
              note: '铜钥匙，齿口磨得发亮，拴着一小段麻绳。',
            },
            {
              op: 'fact.set',
              key: 'fact.crate_opened',
              value: true,
              label: '木箱',
              note: '箱底少了一格——那一格的灰印比别处浅。',
            },
          ],
          hooks: ['有人提前拿走了箱子里的东西，而且拿得很从容。'],
        },
        onFailure: {
          narration: '你刚碰到扣环，木箱就吱呀了一声。',
          effects: [
            {
              op: 'clock.advance',
              key: 'clock.guard',
              label: '守卫的耐心',
              note: '吧台后面的影子停住了。',
            },
            {
              op: 'relationship.change',
              actor: 'npc.innkeeper',
              by: -1,
              label: '老板',
              note: '老板把抹布压在台面上，没有回头。',
            },
          ],
          hooks: ['老板记住了你蹲下去的那一秒。'],
        },
      },
      {
        id: 'rumor.go_corner',
        kind: 'move',
        label: '端着杯子走去角落',
        at: ['tavern.bar'],
        narration: '你端着杯子，绕开地上的水渍，走到最里面那张桌边。',
        location: 'tavern.corner',
        observations: ['角落比吧台冷。靠墙的位置能同时看见门和吧台。'],
      },
      {
        id: 'rumor.corner_table',
        kind: 'search',
        label: '翻看角落桌上的东西',
        at: ['tavern.corner'],
        narration: '桌上留着一张折过很多次的纸，边角起毛。',
        effects: [
          {
            op: 'clue.reveal',
            id: 'clue.letter',
            label: '线索 · 批号纸',
            note: '纸上是盐路的批号，角上压着一枚还没干透的蜡印。',
          },
          {
            op: 'fact.set',
            key: 'fact.letter_read',
            value: true,
            label: '批号纸',
            note: '批号后面跟着一个名字，被水洇开了。',
          },
        ],
        hooks: ['蜡印的图案，和门口那根新铁钉一样新。'],
      },
      {
        id: 'rumor.return_bar',
        kind: 'move',
        label: '把纸折回去，回到吧台',
        at: ['tavern.corner'],
        narration: '你把纸按原样折回去，压回那枚蜡印底下，端着杯子回到吧台。',
        location: 'tavern.bar',
        observations: ['吧台的灯比角落低，老板的影子压在台面上。'],
      },
      {
        id: 'rumor.wait',
        kind: 'wait',
        label: '坐着，让时间过去',
        narration: '你把杯子端在手里，没有喝。',
        effects: [
          {
            op: 'clock.advance',
            key: 'clock.guard',
            label: '守卫的耐心',
            note: '门口的影子换了个站姿，靴子在石板上蹭了一下。',
          },
        ],
        hooks: ['门外有人停下来，站了很久，没有推门。'],
      },
      {
        id: 'rumor.leave_normal',
        kind: 'move',
        label: '把杯子推回去，往门口走',
        when: [{ clockBelow: { key: 'clock.guard', value: 4 } }],
        narration: '你把杯子推回吧台，往门口走。',
        effects: [
          {
            op: 'story.advance',
            phases: 1,
            label: '故事时间',
            note: '门外的雨小了一些，街面的水光比刚才暗。',
          },
        ],
        next: 'tavern.leave',
      },
      {
        id: 'rumor.leave_guard',
        kind: 'move',
        label: '趁乱从门口挤出去',
        when: [{ clockAtLeast: { key: 'clock.guard', value: 4 } }],
        narration: '门被推开，冷风先进来，然后是靴子。',
        effects: [
          {
            op: 'fact.set',
            key: 'event.guard_arrives',
            value: true,
            label: '守卫',
            note: '守卫站在门口，一只手按在刀柄上。',
          },
          {
            op: 'story.advance',
            phases: 1,
            label: '故事时间',
            note: '外面已经是换岗的时辰，街上的灯换了一轮。',
          },
        ],
        hooks: ['他在看每一双手。'],
        next: 'tavern.leave',
      },
      {
        id: 'rumor.leave_back',
        kind: 'move',
        label: '不回头，从吧台后面的窄门走',
        when: [{ clue: 'clue.key' }],
        narration: '你没有回头，绕到吧台后面那扇窄门。',
        effects: [
          {
            op: 'fact.set',
            key: 'fact.left_by_backdoor',
            value: true,
            label: '后门',
            note: '窄门后面的巷子有水，一直通到城南。',
          },
          {
            op: 'story.advance',
            phases: 1,
            label: '故事时间',
            note: '巷子里比屋里冷一档，天快亮了。',
          },
        ],
        hooks: ['巷口那盏灯是灭的。'],
        next: 'tavern.leave',
      },
    ],
  },

  'tavern.leave': {
    id: 'tavern.leave',
    title: '酒馆 · 离开',
    locations: ['tavern.door'],
    end: true,
    entries: [
      {
        when: [{ fact: 'fact.left_by_backdoor' }],
        narration:
          '你从后门出去。窄门在身后合上，只响了一声很轻的木头声。\n' +
          '巷子里的水没过鞋面，一直流到城南。没有人追出来。',
        observations: ['巷口那盏灯是灭的，但灯下站着一个人。'],
        hooks: ['他没有动，也没有叫你——只是把帽檐压低了一点。'],
      },
      {
        when: [{ clue: 'clue.letter' }],
        narration:
          '你走出门，雨已经小了。身后有人把门推开一条缝，把一张折好的纸塞进门框的缝里，然后门又关上了。',
        observations: ['纸上还是那个批号，和你在角落看到的那张一样。'],
        hooks: ['纸的背面有一行字：“别走南路。”'],
      },
      {
        when: [{ fact: 'event.guard_arrives' }],
        narration: '你从守卫身边挤过去。他没有拦你，只是把你的脸看了一遍，像在记账。',
        observations: ['他腰上挂着一串钥匙，其中一把是铜的。'],
        hooks: ['明天他还会站在这里，而你已经知道了他名牌上写的是什么。'],
      },
      {
        when: [{ fact: 'fact.innkeeper_warm' }],
        narration: '老板在柜台后面抬了抬下巴，算是送。你走进雨里，他把灯挑亮了一点。',
        observations: ['你口袋里那半杯酒的钱还在。'],
        hooks: ['他记得你的脸——这条街上，记得脸的人不多。'],
      },
      {
        narration: '你走进雨里。酒馆的灯在身后黄着，像一个没关掉的问题。',
        observations: ['门口的台阶上多了一个湿脚印，朝外，不是你的。'],
        hooks: ['盐路的批号今晚会有人烧掉，除非有人先把它记住。'],
      },
    ],
    actions: [],
  },
};

export const START_NODE = 'tavern.arrival';
