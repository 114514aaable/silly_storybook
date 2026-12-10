# Storybook / 故事书

> **给 RPG 用的文字叙事内核**：确定性引擎 + 故事包 + 可插拔的玩法包与活动包。  
> 不是 AI 聊天前端，也不是游戏客户端的分支；和游戏共用 **ScenePacket / NarrativeState / Action** 契约。

- 零依赖 Node（无 npm / 无构建链），WebView2 桌面壳
- 故事书（书架）选书，存档记录"读到哪儿"，一本书可以读很多遍
- 玩法包 / 活动包可开关：撬锁、做饭……以后加战斗、经营

- **新工程师先读：[START_HERE.md](START_HERE.md)**
- **项目书：[PROJECT.md](PROJECT.md)（v0.1）**
- 状态：M0 可玩（酒馆 + 灯塔），玩法层逐步接入
- 日期：2026-12-08
- 相关：
  - `聊天室/叙事控制线-桌游与RPG双适配.md`
  - `聊天室/场景数据包-ScenePacket与转接核心.md`
  - `聊天室/酒馆模式-并行剧本方案.md`

---

## 1. 它是什么

```text
Storybook
├─ 可独立运行的桌游/跑团/酒馆叙事游戏
├─ 高兼容的叙事运行时（不依赖 game/engine）
├─ 内容作者的工作台（故事书 → 场景节点）
└─ RPG 侧的验证器（同一 ScenePacket，先在这里跑）
```

它优先做 **桌游侧**：

- 抽象地点 / 房间；
- 自由行动 / 选择 / 检定；
- 线索、时钟、势力、NPC 知识；
- 文本 / 立绘 / 背景 / 简单 UI；
- 简单的地牢探索、小游戏。

---

## 2. 它不是什么

```text
✗ 不是 game/ 的第二个客户端
✗ 不 import game/engine/core
✗ 不做空间/碰撞/战斗
✗ 不是第二套剧本格式
✗ 不是“AI 自由写故事，状态随便改”
```

它是**第二个宿主**，不是第二个引擎。

---

## 3. 高兼容的边界

### 共享契约（将来抽成纯类型）

```text
NarrativeState     facts / clocks / factions / knowledge / visited
ScenePacket        当前场景、实体、对象、出口、activities
NarrativeAction    move / talk / search / use / wait / custom
Outcome            narration + scenePatch，不含世界 Effect
```

### 不共享的东西

```text
game/engine/core/src/store.ts
game/engine/core/src/space.ts
game/systems/rules/*
game/systems/render/*
```

Storybook 只依赖纯类型，不依赖游戏实现。  
这样以后 RPG 侧可以接同一个 `ScenePacket`，而不是重写故事。

---

## 4. 现在的结构（M0 已落地）

```text
storybook/
├─ START_HERE.md / PROJECT.md / AGENTS.md / PROGRESS.md / README.md
├─ docs/                      00–10（07 = 从 RPG 引擎借架构，08 = UI 与资产槽位，09 = 主菜单，10 = 资源包）
├─ canon/                     只读设定集：地点 / NPC / 时钟 / 线索
│  └─ tavern.mjs
├─ content/                   剧情节点（唯一一份）
│  ├─ loader.mjs              loadCanon / loadContent
│  └─ tavern/{index,nodes}.mjs
├─ contracts/                 纯数据 + 纯校验（没有 I/O，不 import runtime）
│  ├─ schema.mjs              最小形状校验器
│  ├─ errors.mjs              有限错误码 + GameError
│  ├─ result.mjs              Result<T, GameError>
│  ├─ effect.mjs              NarrativeEffect
│  ├─ state.mjs               NarrativeState
│  ├─ packet.mjs              ScenePacket
│  ├─ action.mjs              NarrativeAction（对外）+ StoryCommand（宿主）
│  ├─ outcome.mjs             Outcome / FeedbackBundle
│  ├─ event.mjs               EventRecord（表演记录）
│  ├─ save.mjs                SaveSnapshot / SaveMeta
│  ├─ view.mjs                DialogueView / inspect / journal
│  ├─ proposal.mjs            NarrativeProposal（M2 端口，先定形状）
│  └─ time.mjs                逻辑时间 + 故事时间
├─ runtime/                   内核：唯一写入口 + 只读视图 + 场景栈
│  ├─ bootstrap.mjs           分阶段装配 createStoryRuntime
│  ├─ story-runtime.mjs       StoryRuntime：execute / advanceTime / query / save
│  ├─ commands.mjs            CommandRouter + NarrativeAction 适配
│  ├─ queries.mjs             view / inspect / journal / events
│  ├─ effects.mjs             applyNarrativeEffects（唯一写状态）
│  ├─ scenes.mjs              SceneRegistry / SceneStack / ScenePacket
│  ├─ rules.mjs               确定性检定与修正
│  ├─ conditions.mjs          条件 DSL
│  ├─ storyteller.mjs         事件端口（M4 才有内容，现在恒 null）
│  ├─ events.mjs              EventLog + events.jsonl
│  ├─ replay.mjs              拿 events 重放并对比
│  ├─ persistence.mjs         SaveRepository 端口 + 内存实现
│  ├─ validate.mjs            canon / content 装载期校验
│  └─ rng.mjs                 确定性骰子
├─ hosts/                     适配器：parse / serialize，业务不在这里
│  ├─ cli/                   文本宿主（main / render）
│  ├─ web/                   可见 UI（server / theme / snapshot / public）
│  └─ file-save-repository.mjs  两个宿主共用的文件存档实现
└─ tests/                     63 个测试：契约 / 内核 / 场景 / 反馈 / 回放 / Web 宿主 / 架构护栏
```

`storybook/` 是**独立 git 仓库**（自己的 `.git`），不跟父仓库的 `game/`、`tools/` 一起提交。

怎么跑见下面第 7 节，分层理由见第 8 节。

---

## 5. 先讨论什么

1. Storybook 首先是**可玩游戏**，还是**作者工作台/验证器**？
2. 这个文件夹的 AI 具体做哪几件事？GM、NPC、导演、连续性、编译，先做哪几个？
3. 世界观/剧情/事件的** canon 归谁**：人写、AI 提议、还是混合？
4. 内容格式：故事书 Markdown、JSON 节点，还是两者？
5. v1 要不要骰子/检定/时钟？还是先纯对话？
6. 第一个垂直切片：酒馆 3 地点 / 2 NPC / 2 时钟 / 3 线索，够不够？

---

## 6. 当前建议

- 先做 **可玩的桌游 MVP**，同时兼作验证器；
- AI 先只做三件事：**GM 叙述、NPC 扮演、连续性检查**；
- 规则/骰子/时钟由**确定性引擎**做，AI 只提议；
- 内容先沿用 `content/` 节点思路，不另造格式；
- 资产走 artdrop，先立绘/背景/UI，不做 tile/entity。

具体见 [docs/00-定位与边界.md](docs/00-定位与边界.md)、[docs/01-AI职责草案.md](docs/01-AI职责草案.md)、[docs/02-待定问题.md](docs/02-待定问题.md)。

---

## 7. 怎么跑（M0）

零依赖、零构建；只用 Node 24 和仓库里已有的东西。

```bash
# 玩：文本
node storybook/hosts/cli/main.mjs

# 玩：可见 UI（本地服务，浏览器打开 http://127.0.0.1:4180/）
node storybook/hosts/web/server.mjs --port 4180

# 桌面窗口（WebView2：起服务 + 原生窗口，关窗口即退出）
#   首次构建（用 Windows 自带的 csc，无需 npm / 安装任何东西）
powershell -ExecutionPolicy Bypass -File storybook/hosts/desktop/build.ps1
#   运行
storybook\hosts\desktop\dist\Storybook.exe

# 静态预览（不需要服务，生成一页带真实数据的 HTML，适合截图）
node storybook/hosts/web/snapshot.mjs

# 测试（只跑 storybook 的，不要跑全仓库）
node --test "storybook/tests/**/*.test.mjs"
```

CLI 指令：数字选行动，`0` 或回车 = 让时间过去一拍，`s` 状态，`t` 最近记录，`save [名字]` / `load [名字]` / `saves` 存档，`h` 帮助，`q` 离开。  
存档默认写到 `storybook/hosts/cli/.saves/`，可用 `--save-dir` 换目录；一个存档写两份：

```text
{id}.json          快照，能立刻恢复
{id}.events.jsonl  事件流，能回放 / QA
```

代码分工：

```text
contracts/  纯数据 + 纯校验，没有 I/O          ← 先读这里
canon/      只读设定集（名词）
content/    剧情数据（唯一一份），loader 负责装载期校验
runtime/    内核：唯一写状态的地方
hosts/      只解析命令、只渲染投影，不做规则（cli 文本 / web 可见 UI）
tests/      契约 / 内核 / 一整局 / 反馈 / 架构护栏
```

M0 明确没有的东西：AI、网络、模型、UI 框架、战斗、空间移动、动画。存档已经做了（内存/文件仓库都行），Storyteller 只有端口没有内容。

---

## 8. 内核分层（对应 docs/07 的九个模式）

```text
宿主输入 ──► StoryCommand ──► CommandRouter ──► rules 掷骰 ──► effects 结算
                │                                    │
                │                                    ▼
                │                            NarrativeState（唯一写入口）
                ▼                                    │
          StoryRuntime ──► StoryResult（意图） ──► 场景栈 push/replace/pop
                │
                ├─► Outcome + FeedbackBundle（给玩家）
                └─► DialogueView（投影，宿主不回查状态）
```

| docs/07 的模式 | 落点 |
|---|---|
| 1 唯一写入口 | 只有 `runtime/story-runtime.mjs` 写状态；内容/场景只声明 effect |
| 2 只读视图 | `contracts/packet.mjs` 的 ScenePacket；AI 只拿 view，不拿 state |
| 3 场景返回意图 | 内容写 `next`（字符串或 `{op:'push'|'replace'|'pop'}`），runtime 执行 |
| 4 投影是值 | `runtime/queries.mjs` → DialogueView；CLI 只吃它 |
| 5 端口/适配器 | `runtime/story-runtime.mjs` 是应用服务；`hosts/cli` 只做 parse/serialize |
| 6 分阶段 bootstrap | `runtime/bootstrap.mjs`：loadCanon → loadContent → initState → registry → rules → storyteller |
| 7 Command/Query | `contracts/action.mjs` 定义 StoryCommand；`runtime/commands.mjs` 路由；`query({kind})` 走 queries |
| 8 Persistence 端口 | `runtime/persistence.mjs` 只定义端口 + 内存实现；文件实现在 `hosts/cli/save-file.mjs` |
| 9 时间只由 runtime 推进 | `StoryRuntime.#passTime`；AI 只能发 `wait` 命令 |

### 时间：逻辑时间 / 故事时间

```text
logical.tick   引擎拍。每个被接受的命令 +1，只有 runtime 能推；用于复现/排序/冷却
story.day/phase 叙事日历。只由内容里的 story.advance / story.set 推，闲聊不会过夜
```

`ScenePacket.time` 仍然输出 `{ day, phase, tick }`，RPG 宿主看到的形状不变。

### 失败：错误码 + Result

```text
回合失败   → Outcome { ok:false, accepted:false, error:{ code, message, retryable, hint? } }
存档/读档  → Result<T, GameError>（{ ok:true, value } | { ok:false, error }）
```

错误码是有限集合（`command.stale`、`command.unavailable`、`persistence.bad_save` 等，见 `contracts/errors.mjs`），
`retryable` 让 AI/客户端决定“重试 / 换方案 / 放弃”，不靠中文文案。

### 存档：快照 + 事件流

```text
SaveSnapshot { protocol:2, id, name, contentId, savedAt, seed, options, scene, state, stack, events }
```

对齐 RPG v2 的 `SaveSnapshot` / `PersistencePort`（`save(snapshot)` / `load(id)` / `list()`）。
`runtime/replay.mjs` 能拿 events 重跑一局并逐字段对比——这是“存档 + events.jsonl”的兑现。

这三条依赖方向有测试守着（`tests/kernel.test.mjs`）：

```text
contracts ← runtime ← hosts      （contracts 不 import runtime；runtime 不 import fs/http/hosts）
```

## 许可

| 范围 | 许可 |
|---|---|
| 代码（`contracts/`、`runtime/`、`hosts/`、`tests/`） | [MIT](LICENSE) |
| 故事内容（`canon/`、`content/`、`activities/` 的文本与设定） | [CC BY-NC-SA 4.0](LICENSE-CONTENT) |

引擎可商用（MIT）；用它跑的故事内容不可商用，除非另有授权。
