# Storybook 项目书 v0.1

- 日期：2026-12-08
- 状态：**可开工草案**（M0/M1 可以开始；AI 部分先留端口）
- 读者：接手 Storybook 的新工程师
- 先说一句：**不要从 `game/` 开始读。Storybook 是一个独立宿主，不 import 游戏引擎。**

---

## 0. 一句话

> **Storybook 是一个“文字优先、反馈优先”的桌游/跑团叙事游戏；它和 RPG 共用世界观数据与场景契约，但不共用空间/战斗运行时。**

它同时是：

```text
1  可独立玩的文字叙事游戏
2  剧本/世界观/事件的低成本验证器
3  以后 RPG 侧的叙事前端
```

---

## 1. 为什么做这个

现有游戏是“空间 + 战斗 + 内容树”的 RPG。  
但故事、世界观、事件、关系这些内容，不需要先等地图/战斗/动画做完才能验证。

Storybook 先做一个 **没有移动/战斗的文字宿主**：

```text
房间/地点 → 对话/行动 → 线索/时钟 → 事件 → 下一幕
```

好处：

- 验证成本低：文本就能跑；
- 剧本/世界观可以独立迭代；
- 同一套 `ScenePacket` 以后可以接 RPG；
- 画师/作者可以先用立绘/背景/UI 测试。

---

## 2. 设计支柱

### 2.1 反馈优先（反 Melvor）

参考 Melvor Idle 的教训：**数值在涨，但玩家没有参与感/没有反馈**。

我们的硬规则：

```text
不允许静默改数值。
每个 delta 必须有 observation / hook / risk。
每个场景结束必须有钩子。
```

详见 [06-反馈设计-从梅尔沃放置学什么.md](docs/06-反馈设计-从梅尔沃放置学什么.md)。

### 2.2 逻辑优先，GM 例外

```text
默认：RulesEngine + 模板 + 场景节点推进
例外：GM 处理“符合逻辑但规则没写”的动作，或推动卡点
```

GM 不是每轮 narrator。  
**旁白默认由引擎/世界逻辑生成；GM 可以改动控制，但不可透露隐藏信息。**

### 2.3 AI 是一个“剧组”，不是一个聊天机器人

```text
强 AI      玩家等价同伴；可多个；设置里调；事件入队
中 AI      场景 NPC；按场景上下文
弱 AI      默认 NPC；可按行为/关系提升
批发 AI    模板/批量复用；不逐实体调模型
GM         特殊 AI；全量读取；不透露；只处理例外
```

### 2.4 一个 canon，两个宿主

```text
canon/ + narrative/
   ├─ Storybook 宿主（文字）
   └─ RPG 宿主（空间/战斗）
```

不复制剧本，不复制世界观。  
Storybook 不 import `game/engine`；以后共享类型抽到中性 `contracts/`。

### 2.5 桌游先行，高兼容

先做桌游/文字侧，因为它：

- 不需要空间/战斗/动画；
- 用同一套 `ScenePacket` 验证；
- 以后 RPG 接同一个契约，而不是再接一遍故事。

### 2.6 玩家推进时间，AI 自动行动

```text
玩家做一个行动 / 推进一个时段
→ 引擎结算
→ 强 AI 同伴自动行动
→ NPC 反应
→ Storyteller 判断是否插入事件
→ 下一拍
```

不是实时，也不是全自动挂机。

---

## 3. 它是什么 / 不是什么

### 是

```text
✓ 文字叙事游戏
✓ 桌游/跑团式场景
✓ 世界观/剧情/事件控制线
✓ 低成本验证器
✓ 以后可接 RPG 的叙事宿主
```

### 不是

```text
✗ 不是 game/ 的第二个客户端
✗ 不做空间/碰撞/战斗
✗ 不是第二套剧本格式
✗ 不是“AI 自由写故事，状态随便改”
✗ 不是 Melvor 式纯挂机
```

---

## 4. 核心循环

```text
1  打开场景
2  构造 ScenePacket（只含当前可见/可知）
3  玩家选择行动
4  RulesEngine / SceneResolver 结算
5  产出 Outcome + FeedbackBundle
6  AI 角色反应（同伴/NPC/GM 仅在需要时）
7  推进时间（玩家决定）
8  Storyteller 判断是否插入事件
9  下一场景 / 下一拍
```

一个回合必须有：

```text
narration
observation / delta / hook 至少一个
```

---

## 5. 目录结构（目标）

```text
storybook/
├─ PROJECT.md                 本文件
├─ README.md                  快速入口
├─ AGENTS.md                  AI 工作契约
├─ docs/                      设计/问题/回答/反馈
├─ contracts/                 纯类型：ScenePacket/NarrativeState/Action/Outcome
├─ canon/                     世界观/设定集（只读）
├─ narrative/                 运行时状态/事件日志/场景节点
├─ runtime/                   StoryRuntime / RulesEngine / Storyteller
├─ content/                   故事节点（v1 酒馆）
├─ hosts/                     CLI / Web / 酒馆 UI
└─ tests/                     契约/场景/反馈测试
```

**v1 只做 `contracts/`、`runtime/`、`content/tavern/`、`hosts/cli/`。**

---

## 6. 核心契约

> 下面是接口草案；实现时放 `contracts/`，不要 import `game/`。

### 6.1 NarrativeState

```ts
interface NarrativeState {
  facts: Record<string, boolean | number | string>;
  clocks: Record<string, { value: number; max: number }>;
  factions: Record<string, { stance: number; resources: number }>;
  knowledge: Record<string, string[]>;      // NPC -> facts
  relationships: Record<string, number>;    // actor -> attitude
  visited: string[];
  transcript: TranscriptEntry[];
}
```

### 6.2 ScenePacket

```ts
interface ScenePacket {
  protocol: 1;
  sceneId: string;
  scope: { kind: "room" | "zone" | "region" | "abstract"; id: string };
  mode: "tabletop" | "rpg" | "dungeon";
  time: { day: number; phase: string; tick: number };
  observer: { id: string; zone?: string };
  zones: ZoneView[];
  exits: ExitView[];
  entities: EntityView[];
  activities: ActivityView[];
  allowedActions: string[];
  assets?: Record<string, string>;
}
```

### 6.3 Action / Outcome

```ts
interface NarrativeAction {
  id: string;
  sceneId: string;
  actor: string;
  kind: "move" | "talk" | "search" | "use" | "wait" | "custom";
  target?: string;
  text?: string;
  expectedVersion: number;
}

interface Outcome {
  ok: boolean;
  accepted: boolean;
  narration: string;
  feedback: FeedbackBundle;
  scenePatch: ScenePatch[];
  next?: string;
}
```

### 6.4 FeedbackBundle

```ts
interface FeedbackBundle {
  narration: string;
  observations: string[];
  deltas: { label: string; before?: unknown; after?: unknown; reason: string }[];
  hooks: string[];
  risks: string[];
  companionFeed?: string[];
}
```

### 6.5 AI 契约

```ts
interface NarrativeProposal {
  kind: "narration" | "dialogue" | "gm" | "continuity";
  text?: string;
  choices?: ChoiceProposal[];
  suggestedActions?: string[];
  inspectRequests?: { entityId: string; fields: string[] }[];
  meta: { model: string; promptHash: string; latencyMs: number };
}
```

**AI 输出里不允许有 `Effect` / `setState` / 世界写入。**

---

## 7. AI 系统

### 7.1 五个知识层级

```text
一级  给所有人：总世界观，尽可能简洁
二级  具有该地区特征的人（东北/西南等）
三级  该地区部分特征的人（城区/省）
四级  人际关系（家庭/街坊）
五级  本场事件压缩（仅一场完整）
```

不是 token 数，是**知识范围**；不同 AI 拿不同层级。

### 7.2 AI 分级

| 类型 | 寿命 | 上下文 | 谁 |
|---|---|---|---|
| 强 AI | 会话 | 玩家级 | 跟随玩家的同伴；可多个；设置里调；事件入队 |
| 中 AI | 场景 | 场景级 | 临时 NPC / 子智能体 |
| 弱 AI | 一次 | 单实体 | 默认 NPC；可按行为/关系提升 |
| 批发 AI | 批量 | 模板/复用 | 小怪/背景；先生成一部分，再模板复用 |
| GM | 故事 | 全量读取 | 特殊；默认不介入；不可透露信息 |

### 7.3 GM

```text
✓ 全量读 canon / NarrativeState / 隐藏事实
✓ 处理机械规则外的合理动作
✓ 推动卡点/跨场景
✓ 可以改动旁白控制
✗ 不可透露隐藏信息
✗ 不替玩家选择
✗ 不改写 canon
```

### 7.4 Narrator

```text
默认：引擎/世界逻辑 + 模板生成旁白
GM 只在例外时覆盖/控制
```

### 7.5 SillyTavern 参考

参考它的：

```text
角色卡
世界书 / World Info
群聊多角色上下文
API 后端切换
上下文预算 / 摘要
```

不要照搬 UI。

---

## 8. Storyteller：向 RimWorld 学什么

RimWorld 的核心不是“随机事件”，是 **AI Storyteller 按局势选事件、控制节奏**：

- 会考虑财富、人数、最近伤亡、距上次大事件的时间；
- 有不同性格的讲述者（Cassandra 渐强 / Phoebe 舒缓 / Randy 随机）；
- 事件有类别、权重、冷却、规模；
- 事件要“可读、可应对”，不是纯惩罚。

参考：[RimWorld AI 故事叙述者](https://rimworld.huijiwiki.com/wiki/AI%E6%95%85%E4%BA%8B%E5%8F%99%E8%BF%B0%E8%80%85)、[袭击点数](https://rimworld.huijiwiki.com/wiki/%E8%A2%AD%E5%87%BB%E7%82%B9%E6%95%B0)

### 8.1 我们借什么

```text
✓ 事件卡（category / weight / cooldown / tension range）
✓ 讲述者 profile（classic / calm / chaos）
✓ 最近伤亡 / 时间间隔 / 玩家压力
✓ 节奏：紧张 → 喘息 → 再紧张
✓ 事件必须可读、可应对
```

### 8.2 我们不照搬什么

```text
✗ 殖民地财富/袭击点数原样搬
✗ 纯随机惩罚
✗ 用数值膨胀制造难度
```

### 8.3 Storyteller 与 GM 的分工

```text
Storyteller  决定“什么时候发生什么类别的事件”
GM           只在事件/行动超出机械规则时裁决
Narrator     把结果写成可读旁白
```

### 8.4 最小事件卡

```ts
interface EventCard {
  id: string;
  category: "threat" | "opportunity" | "relationship" | "mystery" | "world" | "downtime";
  weight: number;
  minTension: number;
  maxTension: number;
  cooldown: number;
  telegraph: string;       // 先兆
  counterplay: string[];   // 玩家可做的应对
  sceneId: string;
}
```

v1 先做 **3 张事件卡**，不要做完整事件库。

---

## 9. 反馈系统

四层：

```text
1 动作反馈   narration + observation + delta + hook + risk
2 场景反馈   时钟 / 关系 / 线索 / 出口
3 同伴反馈   主动说话 / 发表意见 / 自己做小事
4 世界反馈   势力 / 物价 / 传闻 / 世界事件
```

硬规则：

```text
✗ 静默改数值
✓ 每个 delta 都有 observation 或 hook
✓ 每个场景结束都有钩子
✓ 离线不是“+资源”，是“叙事摘要”
```

v1 指标：

```text
silent_turns = 0
每回合至少一个 observation / delta / hook
```

---

## 10. Canon 与内容

```text
canon/          只读：world / factions / species / items / locations / history / relations / constants
narrative/      可变：facts / clocks / relationships / knowledge / events.jsonl
content/        场景节点（v1 酒馆）
```

- canon 由人/架构书维护；AI 只能提议；
- narrative 由运行时写；AI 不能直接写；
- 静态状态库锁在存档；只有“灵气复苏/大地震”这类世界事件才能改，且必须重启存档；
- 内容只有一份，不另造第二套剧本格式。

---

## 11. 与 RPG 的兼容

```text
StorybookSource → ScenePacket
GameSource      → ScenePacket
```

共享：

- `ScenePacket` / `NarrativeState` / `Action` / `Outcome`；
- canon；
- 资产语义 id（artdrop）。

不共享：

- `Store` / `Space` / 战斗 / 渲染 / tick。

**Storybook 不 import `game/engine/core`。**  
以后要共享，抽到中性 `contracts/`。

---

## 12. v1 范围

### 做

```text
✓ 3 个地点：门口 / 吧台 / 角落
✓ 2 个 NPC：老板 / 客人
✓ 2 个时钟：rumor / guard
✓ 3 条线索：salt / letter / key
✓ 1 个事件：guard_arrives
✓ 对话 / 选择 / 简单检定
✓ 文本 CLI（先）
✓ 存档 / 读档
✓ 反馈四层
```

### 不做

```text
✗ 空间移动/碰撞
✗ 战斗
✗ 完整地牢
✗ 多章节
✗ 实时 AI 导演
✗ 骨架动画
✗ 多语言
```

### 验收

```text
[ ] 文本 CLI 能走完 20–30 分钟
[ ] silent_turns = 0
[ ] 选择真的改变后续（flag/clue/clock）
[ ] 线索可达，无死路
[ ] 存档/读档回到同一句
[ ] AI 只提案，不写状态
[ ] 游戏侧以后能复用同一份内容
```

---

## 13. 里程碑

### M0 — 契约与骨架（1 周）

```text
contracts/ 类型 + schema 校验
runtime/ StoryRuntime 骨架
content/tavern 3 个节点
hosts/cli 最小可跑
```

### M1 — 可玩文字切片（1–2 周）

```text
3 地点 / 2 NPC / 2 时钟 / 3 线索
FeedbackBundle
存档/读档
```

### M2 — AI 端口（1 周）

```text
NarrativePort + FakeActor
GM / NPC / 强 AI 同伴 三个角色
不接真模型
```

### M3 — 接模型 / SillyTavern 上下文（1–2 周）

```text
API 后端
角色卡 / 世界书
上下文预算/摘要
强 AI 自动行动
```

### M4 — Storyteller 与调优（1–2 周）

```text
3 张事件卡
classic/calm/chaos profile
反馈指标
```

### M5 — 试玩与内容扩展

```text
作者/玩家试玩
修死路/节奏/上下文
再扩地点/NPC
```

---

## 14. 新工程师先做什么

### 第 1 天

1. 读 `PROJECT.md`（本文件）
2. 读 `AGENTS.md`
3. 读 `docs/00`–`06`
4. 不要读 `game/`（v1 不需要）

### 第 1 周

```text
1  contracts/：NarrativeState / ScenePacket / Action / Outcome / FeedbackBundle
2  runtime/：StoryRuntime 最小循环
3  content/tavern：3 个节点
4  hosts/cli：文本跑通
5  tests：契约 + 场景
```

### 先不要做

```text
✗ 美术/动画
✗ 战斗
✗ GamePort
✗ MCP/DSH
✗ 多模型路由
✗ 大事件库
```

---

## 15. 需要作者后续拍板

1. `OBS-1` / SCP 观察者的具体设定；
2. GM 与“引擎旁白”的边界；
3. 第一个切片是否就是酒馆 3 地点/2 NPC/2 时钟/3 线索；
4. 反馈优先级：即时 / 短时 / 长时；
5. canon 是否抽独立目录（现在先按 `canon/` 设计，允许以后迁移）。

---

## 16. 风险

1. **AI 过度自由**：必须只提案，状态归引擎。
2. **无反馈**：每个 delta 必须有可见后果。
3. **两套剧本**：content 只有一份。
4. **双权威**：canon 只读、NarrativeState 可变。
5. **上下文爆炸**：按知识层级/ScenePacket 裁剪，不塞全量。
6. **范围膨胀**：v1 只做酒馆，不做战斗/地牢/动画。
7. **Melvor 化**：不要用数值膨胀代替叙事反馈。

---

## 17. 参考

- [RimWorld AI Storyteller](https://rimworld.huijiwiki.com/wiki/AI%E6%95%85%E4%BA%8B%E5%8F%99%E8%BF%B0%E8%80%85)
- [RimWorld 袭击点数](https://rimworld.huijiwiki.com/wiki/%E8%A2%AD%E5%87%BB%E7%82%B9%E6%95%B0)
- [Melvor Idle 豆瓣评论](https://www.douban.com/game/35305614/comments)
- [Melvor Idle Steam 评测](https://steamcommunity.com/id/krilleks/recommended/1267910/)
- [SillyTavern](https://github.com/SillyTavern/SillyTavern)

---

## 18. 一句话交接

**先做文字酒馆，不做 RPG；先做反馈，不做数值；先做契约，不做插件。**  
Storybook 的目标不是“又一个 AI 聊天”，是“一个每一步都能回应的故事机”。
