# 07 从 RPG 引擎借架构（小抄）

> 给 Storybook 工程 AI：  
> **RPG 的内核架构可以借；RPG 的宿主层债务不要借。**
> 目标：让 Storybook 长成“小一号的干净 RPG 内核”，不是“再写一个 serve.mjs”。

---

## 0. 先分清三层

RPG 端真正值得学的是这个分层：

```text
engine/core     机制：状态、效果、事件、时间、只读视图
systems/*       玩法：规则、场景、内容、投影
systems/host    组装：runtime、命令、查询、存档
tools/serve     适配器：HTTP，薄
```

Storybook 对应：

```text
contracts/      机制：NarrativeState / ScenePacket / Action / Outcome
runtime/        叙事玩法：StoryRuntime、SceneResolver、RulesEngine、Storyteller
hosts/cli       适配器：文本输入输出，薄
```

**不要让宿主变成第二个引擎。**

---

## 1. 七个可复制模式

### 模式 1：唯一写入口

RPG：

```text
规则/场景只返回 Effect
Host.applyEffects 统一拦截
Store.submit / step 原子应用
```

Storybook：

```text
AI / 场景只返回 Proposal / NarrativeEffect
StoryRuntime 统一应用
StoryState 只由 runtime 写
```

**不要**让 AI 或 UI 直接改 `StoryState`。

---

### 模式 2：只读视图

RPG：

```text
规则拿 WorldView，不拿 Store
```

Storybook：

```text
AI 拿 ScenePacket / RoleContext
不拿完整 NarrativeState / canon
```

`ScenePacket` 就是 Storybook 的 `WorldView`：只读、裁剪、可序列化。

---

### 模式 3：场景返回意图，不直接改状态

RPG：

```ts
SceneResult { effects?, next? }
```

Storybook：

```ts
StoryResult {
  effects?: NarrativeEffect[];
  next?: { op: "push" | "replace" | "pop"; id?: string };
}
```

场景只描述“想发生什么”，runtime 决定怎么落地。

---

### 模式 4：投影是值

RPG：

```text
Projector.snapshot() → FrameSnapshot
渲染器拿到后不回查世界
```

Storybook：

```text
StoryRuntime.view() → DialogueView + FeedbackBundle
UI 拿到后不回查状态
```

这保证“逻辑 / 表现”分离，也方便测试。

---

### 模式 5：端口/适配器

RPG 的目标：

```text
GameRuntime      应用服务
GamePort         AI 外部边界
serve.mjs        HTTP adapter
play.mjs         CLI adapter
```

Storybook：

```text
StoryRuntime     应用服务
NarrativePort    AI 外部边界
hosts/cli        CLI adapter
hosts/web        Web adapter（以后）
```

**adapter 只做 parse/serialize；业务在 runtime。**

---

### 模式 6：bootstrap 分阶段，不要 god function

RPG 的教训：`buildSession` 一个函数做八件事。  
Storybook 要反过来：

```ts
async function createStoryRuntime(input) {
  const canon = loadCanon(input);          // 只读设定集
  const content = loadContent(input);      // 场景节点
  const state = initState(canon, input);   // NarrativeState
  const scenes = buildSceneRegistry(content);
  const rules = buildRules(canon);
  const storyteller = buildStoryteller(canon, input);
  return new StoryRuntime({ canon, content, state, scenes, rules, storyteller });
}
```

每个阶段输入/输出明确，可单测，不需要起 CLI。

---

### 模式 7：Command / Query 分开

RPG 的问题：`act()`、`skill()`、`sceneCommand()` 各一条路。  
Storybook 一开始就分开：

```ts
type StoryCommand =
  | { kind: "choose"; choiceId: string }
  | { kind: "move"; to: string }
  | { kind: "talk"; npcId: string }
  | { kind: "use"; targetId: string }
  | { kind: "wait" };

type StoryQuery =
  | { kind: "view" }
  | { kind: "inspect"; entityId: string }
  | { kind: "journal" };
```

CLI/Web 只解析成 Command；runtime 只处理 Command。

---

### 模式 8：Persistence 端口

RPG 的教训：`saveGame` 直接在 `serve.mjs` 里写文件。  
Storybook 一开始就抽：

```ts
interface StorySaveRepository {
  save(snapshot: StorySave): Promise<void>;
  load(id: string): Promise<StorySave | null>;
  list(): Promise<StorySaveMeta[]>;
}
```

runtime 不 import fs；CLI/Web 用文件/内存实现。

---

### 模式 9：时间只由 runtime 推进

RPG：

```text
只有 Store.step 推进 tick
```

Storybook：

```text
只有 StoryRuntime.advanceTime 推进 tick/clock
AI 只能提议“等待/继续”，不能自己加时间
```

---

## 2. 映射表

| RPG | Storybook |
|---|---|
| `Store` | `StoryState` + `StoryRuntime` 写入口 |
| `Effect` | `NarrativeEffect` / `ScenePatch` |
| `WorldView` | `ScenePacket` + `RoleContext` |
| `SceneResult` | `StoryResult` |
| `Projector` | `DialogueView` / `FeedbackBundle` |
| `GameRuntime` | `StoryRuntime` |
| `GamePort` | `NarrativePort` |
| `Command` / `Query` | `StoryCommand` / `StoryQuery` |
| `PersistencePort` | `StorySaveRepository` |
| `DevLog` / event | `EventLog` / `PerformanceRecord` |

---

## 3. Storybook 最小结构

```text
storybook/
├─ contracts/
│  ├─ state.ts        NarrativeState
│  ├─ packet.ts       ScenePacket
│  ├─ action.ts       StoryCommand / Action
│  ├─ outcome.ts      Outcome / FeedbackBundle
│  └─ proposal.ts     NarrativeProposal
├─ runtime/
│  ├─ runtime.ts      StoryRuntime
│  ├─ bootstrap.ts    createStoryRuntime
│  ├─ commands.ts     CommandRouter
│  ├─ queries.ts      view/inspect/journal
│  ├─ effects.ts      applyNarrativeEffect
│  ├─ scenes.ts       SceneRegistry / SceneStack
│  ├─ rules.ts        deterministic checks/clocks
│  ├─ storyteller.ts  event cards / profiles
│  └─ persistence.ts  StorySaveRepository
├─ content/tavern/
├─ hosts/cli/
└─ tests/
```

---

## 4. 不要复制 RPG 的债

```text
✗ 2,400 行 serve.mjs
✗ 模块级 let session
✗ buildSession 一个函数做八件事
✗ 玩法规则塞进 engine/core
✗ 存档逻辑写在路由里
✗ 每次 snapshot 全量拷贝世界
```

Storybook 现在没有这些债，**别在第一个月长出来**。

---

## 5. 第一版实现顺序

```text
1  contracts/state + packet + action + outcome
2  runtime/effects + scenes + rules
3  runtime/runtime（打开场景/提交命令/推进）
4  content/tavern 3 节点
5  hosts/cli
6  persistence
7  反馈测试（silent_turns = 0）
```

**不要先做 AI、Storyteller、Web UI。**

---

## 6. 验收

```text
[ ] AI/UI 不直接写 StoryState
[ ] Scene 只返回 StoryResult
[ ] runtime 不 import fs/HTTP
[ ] CLI 只做 parse/serialize
[ ] bootstrap 分阶段
[ ] 存/读档走 repository
[ ] 每个回合有 FeedbackBundle
```

---

## 7. 一句话

**借 RPG 的“内核分层 + 唯一写入口 + 只读视图 + 投影是值 + 端口/适配器”；不要借它的“单例宿主 + god bootstrap + 路由里写业务”。**
