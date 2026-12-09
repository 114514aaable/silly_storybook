/**
 * 占位故事：灯塔的最后一夜（两幕，验证书架与多故事）。
 */

export const NODES = {
  'lantern.arrival': {
    id: 'lantern.arrival',
    title: '灯塔 · 塔顶',
    locations: ['lantern.room'],
    npcs: ['npc.keeper'],
    activities: [{ id: 'act.wind', label: '窗玻璃被风推得发响。' }],
    entries: [
      {
        narration:
          '你爬上最后一级铁梯，风从窗缝里挤进来。\n' +
          '灯在转，海面上什么都没有。守塔人靠在墙边，没有回头。',
        observations: ['他的钥匙串用一根麻绳拴着，绳子磨得发白。'],
        hooks: ['他说：“今晚不该有人上来。”'],
      },
    ],
    idle: {
      narration: '你站着没动，听灯每转一圈就响一下。',
      effects: [
        {
          op: 'clock.advance',
          key: 'clock.storm',
          label: '风暴',
          note: '风又紧了一格，窗户开始晃。',
        },
      ],
      hooks: ['塔身某处传来一声闷响。'],
    },
    actions: [
      {
        id: 'lantern.ask',
        kind: 'talk',
        npcId: 'npc.keeper',
        label: '问守塔人今晚发生了什么',
        narration: '你走到他旁边：“今晚不该有人上来？”',
        check: { dc: 6 },
        onSuccess: {
          narration: '他沉默了一会儿，把钥匙串换到另一只手。',
          effects: [
            {
              op: 'clue.reveal',
              id: 'clue.log',
              label: '线索 · 航海日志',
              note: '他从抽屉里抽出一本泡过水的航海日志，最后一页的日期是明天。',
            },
            {
              op: 'fact.set',
              key: 'fact.keeper_trusts',
              value: true,
              label: '守塔人',
              note: '他把日志推到你面前，而不是收回去。',
            },
          ],
          hooks: ['明天的日志，是谁写的？'],
        },
        onFailure: {
          narration: '他把钥匙串攥紧了，没有回答。',
          effects: [
            {
              op: 'clock.advance',
              key: 'clock.storm',
              label: '风暴',
              note: '风撞在窗上，灯晃了一下。',
            },
          ],
          hooks: ['他开始往门口看。'],
        },
      },
      {
        id: 'lantern.light',
        kind: 'use',
        target: 'lamp',
        label: '把灯调亮',
        narration: '你伸手去够灯罩的旋钮。',
        effects: [
          {
            op: 'fact.set',
            key: 'fact.lamp_lit',
            value: true,
            label: '灯',
            note: '灯芯被挑高，光扫过海面，照出一片什么都没有的白。',
          },
        ],
        hooks: ['光扫过的地方，海面平得像一块铁。'],
      },
      {
        id: 'lantern.leave',
        kind: 'move',
        label: '下楼离开',
        narration: '你转身走向铁梯。',
        effects: [
          {
            op: 'story.advance',
            phases: 1,
            label: '故事时间',
            note: '铁梯下面的门开着，风把雨吹了进来。',
          },
        ],
        next: 'lantern.end',
      },
    ],
  },

  'lantern.end': {
    id: 'lantern.end',
    title: '灯塔 · 离开',
    locations: ['lantern.room'],
    end: true,
    entries: [
      {
        when: [{ clue: 'clue.log' }],
        narration: '你带着那本日志下楼。守塔人没有拦你，只是把灯又调亮了一格。',
        observations: ['日志的最后一页在你口袋里，日期是明天。'],
        hooks: ['明天的第一班船，会从这片海面过来。'],
      },
      {
        narration: '你走下铁梯。身后的灯还在转，一圈一圈，照着什么都没有的海。',
        observations: ['门口的雨比来时更密了。'],
        hooks: ['塔上的灯，今晚不会灭。'],
      },
    ],
    actions: [],
  },
};

export const START_NODE = 'lantern.arrival';
