# PROGRESS

> 只在这里写进度；不要写 `聊天室/`。  
> 每个 PR/每天一条；卡点写清楚，不要自己改架构。

---

## 2026-12-08 · 初始状态

- 做了什么：项目书/启动交接完成，尚未写代码。
- 改了哪些文件：无。
- 验证：无。
- 卡点：无。
- 需要人拍板：
  - `OBS-1` / GM 与引擎旁白的边界
  - 第一个切片是否就是酒馆 3 地点 / 2 NPC / 2 时钟 / 3 线索
- 下一步：
  1. 读 `START_HERE.md` / `PROJECT.md` / `AGENTS.md`
  2. M0：contracts + StoryRuntime + content/tavern + hosts/cli

---

## 2026-12-08 · M0 交付（contracts + runtime + content/tavern + hosts/cli + tests）

- 做了什么：

  **contracts/**（纯数据 + 纯校验，零依赖）
  - `schema.mjs`：最小形状校验器（带路径错误信息，不是通用 JSON Schema）
  - `shapes.mjs`：`NarrativeState` / `ScenePacket` / `NarrativeAction` / `Outcome` / `FeedbackBundle` 的可执行形状，字段名照 PROJECT.md §6 不改；另加 `hasVisibleFeedback`（docs/06 的硬规则）
  - `time.mjs`：一拍 = 1 tick，四拍一天（黄昏/入夜/深夜/凌晨）
  - `narrative-state.mjs`：状态工厂 + 线索读取（线索用 `facts['clue.*']`，不新增第二个容器）

  **runtime/**
  - `rules-engine.mjs`：唯一写状态的地方。7 个 effect op（fact.set / clock.advance / clock.set / clue.reveal / relationship.change / knowledge.add / time.advance）；**每个 effect 必须带 note**，否则装载期就拒绝；每次真实变化产出 `delta{before,after,reason}`
  - `conditions.mjs`：条件 DSL（fact / clue / clockAtLeast / clockBelow / relationshipAtLeast / visited / all / any / not），写错会在装载期抛
  - `rng.mjs`：mulberry32；检定 d10 + 修正 >= DC，种子进 state，可复现
  - `scene-resolver.mjs`：节点 + 状态 → ScenePacket（只给当前可见）
  - `content-validator.mjs`：装载期校验（引用、note、onSuccess/onFailure、兜底入口、结束钩子、未声明线索）
  - `story-runtime.mjs`：`open / submit / advance`；`expectedVersion` 乐观锁；**沉默回合直接抛错**

  **content/**
  - `loader.mjs`：唯一装载入口（先校验再返回）
  - `tavern/world.mjs`：3 地点（门口/吧台/角落）、2 NPC（老板/灰袍客人）、2 时钟（南路的传闻/守卫的耐心，均 4 格）、3 线索（盐渍/批号纸/铜钥匙）
  - `tavern/nodes.mjs`：`tavern.arrival` → `tavern.rumor` → `tavern.leave`；arrival 4 个行动、rumor 10 个行动、leave 5 个分支入口

  **hosts/cli/**
  - `main.mjs`：文本循环（选行动 / 0 推进一拍 / s 状态 / t 记录 / h 帮助 / q 离开）；`--demo` 跑固定脚本；`--seed N`
  - `render.mjs`：场景头、时钟条、线索、观察/变化/风险/钩子/同伴动态

  **tests/**（31 个，全绿）
  - `contracts.test.mjs`：五个契约的合法/非法样本；未知字段必须被拒
  - `runtime.test.mjs`：骰子确定性、条件 DSL、effect 结算与封顶、拒绝路径（旧版本/未知行动/类型不符/地点不符）、advance
  - `scene.test.mjs`：arrival→rumor→leave 主线拿满 3 线索；同一行动成功/失败留下不同状态；守卫满换离开方式；门口提前离开；同 seed 同骰子
  - `feedback.test.mjs`：5 个 seed 各跑一整局，`silent_turns = 0`；装载期拒绝缺 note / 缺失败分支 / 结束无钩子 / 未知节点 / 未声明线索

- 改了哪些文件：
  - 新增 `storybook/contracts/`（5 个）、`storybook/runtime/`（6 个）、`storybook/content/`（loader + tavern 3 个）、`storybook/hosts/cli/`（2 个）、`storybook/tests/`（5 个）
  - 修改 `storybook/PROGRESS.md`（本文件）、`storybook/README.md`（补运行方式）
  - `storybook/` 以外零改动；未 import `game/**`、`tools/**`

- 验证命令/结果：
  - `node --test "storybook/tests/**/*.test.mjs"` → 31 pass / 0 fail
  - `node storybook/hosts/cli/main.mjs --demo --seed 7` → 走完 arrival → rumor → leave，到达结束场景
  - 管道输入 `1 / 1 / 1 / s / t / q` 喂给 `node storybook/hosts/cli/main.mjs` → 交互循环、状态、记录、退出均正常（exit 0）
  - 无模型、无网络、无新增依赖、无构建链

- 卡点：
  1. 时间模型：一拍 = 1 tick，11 拍之后会显示“第 3 天”。酒馆的一夜跨 3 天不合理，但现在没有“场景内不计天数”的规则。
  2. `Outcome.scenePatch` 契约已定，但 M0 没有任何 op 会产出 patch（恒为空数组）。真正的出口/实体动态变化等 M2 再启用，不先造一个假机制。
  3. 移动（只换地点、不换节点）目前靠内容的 `observations` 让人看见；位置本身没有作为 delta 报出来。

- 需要人拍板：
  1. 时间模型：**A** 保持“一拍 = 1 tick”（简单）；**B** 场景内 tick 不进 day，离开场景才结算天数；**C** 一局固定一夜，tick 只用于时钟。倾向 B。
  2. `scenePatch` 是否保留在契约里等 M2 启用，还是现在删掉（倾向保留，已被测试覆盖形状）。
  3. 移动类行动要不要引擎自动产出一条 `地点：吧台 → 角落` 的 delta（现在由作者写 observation）。
  4. `storybook/` 目前整个目录在 git 里是未跟踪状态（`?? storybook/`），是否要我提交；提交只包含 `storybook/**`。
  5. 原卡点仍在：`OBS-1` / GM 与引擎旁白的边界（M2 之前不阻塞）。

- 下一步：
  1. 等上面 1/3 拍板；若选 B 或 3，改 runtime 不动内容格式。
  2. PR2：`FeedbackBundle` 补全（companionFeed 从 ambient 换成 NPC 反应）、存档/读档（`snapshot()` 已经有了，缺 `restore`）、`silent_turns = 0` 的指标化。
  3. PR3：`NarrativePort` + `FakeActor`，GM / NPC / 强 AI 同伴三角色（假模型，不接真 API）。

---

## 2026-12-08 · 内核重构（按 docs/07 的九个模式）

- 做了什么：

  **分层归位（canon / content / runtime / hosts）**
  - 新增 `canon/tavern.mjs`：只读设定集（3 地点 / 2 NPC / 2 时钟 / 3 线索）。解决上一版“世界名词塞在 content 里”的错位。
  - `content/tavern/` 只剩剧情节点，`content/loader.mjs` 分开 `loadCanon` / `loadContent`。

  **contracts 拆成契约文件**（对应 docs/07 §3）
  - `effect.mjs`（NarrativeEffect）、`state.mjs`、`packet.mjs`、`action.mjs`、`outcome.mjs`、`view.mjs`、`proposal.mjs`、`time.mjs`、`schema.mjs`
  - `action.mjs` 同时定义 `NarrativeAction`（对外契约）和 `StoryCommand`（宿主命令：choose/move/talk/use/wait）
  - `view.mjs` 定义 `DialogueView` / `inspectResult` / `journal`（投影是值）

  **runtime 拆成内核组件**
  - `bootstrap.mjs`：loadCanon → loadContent → initState → buildSceneRegistry → buildRules → buildStoryteller → createStoryRuntime（分阶段、每段可单测）
  - `story-runtime.mjs`：`execute(command)` / `advanceTime()` / `query()` / `view` / `save()` / `load()`
  - `commands.mjs`：CommandRouter（choose/move/talk/use/wait）+ `NarrativeAction → StoryCommand` 唯一适配点
  - `queries.mjs`：view / inspect / journal
  - `effects.mjs`：`applyNarrativeEffects`（唯一写状态）
  - `scenes.mjs`：`SceneRegistry` + `SceneStack`（push/replace/pop）+ `buildScenePacket` + `transitionOf`
  - `rules.mjs`：确定性检定与修正
  - `storyteller.mjs`：端口，`maybeEvent()` 恒返回 null（M4 才有内容）
  - `persistence.mjs`：`StorySaveRepository` 端口 + `MemorySaveRepository`；`StorySave` 带 `protocol: 1`
  - `validate.mjs`：canon / content 分开校验（新增 talk 必须写 npcId、命令路由可用性）

  **hosts/cli 变成薄适配器**
  - `main.mjs` 只做 parse → command、渲染 view/outcome、调用 repository
  - `save-file.mjs`：文件存档仓库（唯一 import fs 的地方）
  - 修掉一个真实 bug：管道输入时 `readline/promises` 第二行之后不再 resolve，导致 `echo ... | node main.mjs` 只跑一条命令。现在非 TTY 走行数组读取，整段脚本能跑完。

  **删掉的旧文件**
  - `contracts/shapes.mjs`、`contracts/narrative-state.mjs`
  - `runtime/scene-resolver.mjs`、`runtime/rules-engine.mjs`、`runtime/content-validator.mjs`
  - `content/tavern/world.mjs`（迁成 `canon/tavern.mjs`）

- 改了哪些文件：`storybook/` 内新增/改写 20 个 .mjs，删除 6 个；`README.md` 第 4/7/8 节重写。`storybook/` 以外零改动。

- 验证命令/结果：
  - `node --test "storybook/tests/**/*.test.mjs"` → **51 pass / 0 fail**
  - `node storybook/hosts/cli/main.mjs --demo --seed 3` → 走完 arrival → rumor → leave
  - 管道脚本 `1 / 1 / save a / saves / load a / s / q` → 存档、列表、读档、状态都正常（存档落到 `--save-dir`）
  - 架构护栏测试：`runtime/` 不含 `node:fs` / `node:http` / `../hosts`；`contracts/` 不含 `../runtime` / `../content`

- 卡点：
  1. `narrative/` 目录仍然没有。现在存档走 repository（内存/文件），没有事件日志。上一版提的“快照 vs 事件重放”还没定。
  2. `Outcome.scenePatch` 仍然恒为空数组（契约保留，M4 Storyteller 接入时才有 patch）。
  3. `companionFeed` 仍然由节点的 `ambient` 填（NPC 环境描写），语义上应该只留给强 AI 同伴（M2）。
  4. Storyteller 只有端口，`maybeEvent()` 恒 null；`content.eventCards` 还不存在。

- 需要人拍板：
  1. 时间模型（同上，倾向 B）。
  2. `narrative/` 的角色：**A** 只作为存档目录；**B** 存档 + `events.jsonl` 事件流（可重放/QA）；**C** 暂不建目录，存档就是 repository 的事。倾向 B（能支撑 M5 试玩回放），但要先定事件粒度。
  3. 第三个 AI 角色：AGENTS.md 说 Continuity，PROJECT/START_HERE 说强 AI 同伴 —— 需要一句话裁决，我按 PROJECT 做。
  4. 内容格式：现在是 `.mjs` 数据对象；要不要为了以后的 Markdown→JSON 编译器改成纯 JSON 文件。
  5. `storybook/` 仍未进 git（`?? storybook/`），要不要提交。

- 下一步：
  1. 按拍板结果补 `narrative/`（如果选 B，加 `events.jsonl` 写入端口）。
  2. M2：`NarrativePort` + `FakeActor`，提案走 `NarrativeProposal` → 校验 → 转成 `StoryCommand`/`effect` 提案 → 引擎裁决；拒绝要带 reason。
  3. `companionFeed` 语义收窄 + NPC 环境描写另开字段。
  4. PR2 剩余项：`silent_turns` / `hooks_per_scene` 指标化（现在只有测试，没有指标输出）。

---

## 2026-12-08 · 时间/存档/错误码（按 lead 的五条决定）

- 做了什么：

  **① 独立仓库**
  - `storybook/` 现在是独立 git 仓库（`storybook/.git`），只跟踪 `storybook/**`；
  - 父仓库 `newworld` 看到的是未跟踪目录，互不影响；
  - 尚未配置 remote（等 lead 给地址）。

  **② 时间拆成两套（模仿 RPG 的 Store.step + Timeline）**
  - `contracts/time.mjs`：`PHASES`、`createTime()`、`advanceStory`、`setStory`、`describeStory`
  - `NarrativeState.time = { logical: { tick }, story: { day, phase } }`
  - 逻辑时间：每个被接受的命令 +1，只有 `StoryRuntime.#passTime` 能推；用于复现/排序/冷却
  - 故事时间：只由内容 `story.advance` / `story.set` 推；闲聊再多也不会过夜
  - `ScenePacket.time` 仍然是 `{ day, phase, tick }`，RPG 宿主看到的形状不变
  - 酒馆里只有“离开”会推进故事时间（4 个离开行动各带一条 `story.advance`）

  **③ 存档走 B：快照 + events.jsonl（并对齐 RPG v2）**
  - `contracts/save.mjs`：`SaveSnapshot { protocol, id, name, contentId, savedAt, seed, options, scene, state, stack, events }`，`SAVE_PROTOCOL = 2`
  - `runtime/events.mjs`：`EventLog`（追加式）、`toJSONL` / `fromJSONL`
  - `runtime/persistence.mjs`：`save(snapshot)` / `load(id)` / `list()` / `appendEvents(id, events)`
  - `hosts/cli/save-file.mjs`：一个存档写两份 —— `{id}.json`（快照）+ `{id}.events.jsonl`（事件流）
  - `runtime/replay.mjs`：`replaySnapshot()` 拿 events 重跑，逐字段对比；测试覆盖“能复现”和“被改过会报错”
  - `StoryRuntime.save(name)` / `load(name)` / `list(contentId = content.id)` 返回 `Result`
  - 场景栈语义修正：`sceneId` 单独持有，`stack` 只存压栈历史（原来 replace 会把根场景冲掉，导致回放从当前场景开始）

  **④ 有限错误码 + Result**
  - `contracts/errors.mjs`：11 个错误码（`command.invalid` / `command.stale` / `command.unknown` / `command.unavailable` / `scene.transition` / `story.finished` / `persistence.unavailable` / `persistence.missing` / `persistence.bad_save` / `persistence.mismatch` / `engine.silent_turn`），带 `retryable` 与可选 `hint`
  - 回合失败 → `Outcome.error`；存档/读档失败 → `Result<T, GameError>`
  - `command.stale` 标为可重试（AI 拿到新 view 后重发同一条命令即可）

  **⑤ 宿主适配**
  - CLI 显示 `故事时间` 与 `逻辑拍` 分开；拒绝时打印 `〔拒绝 · 错误码 · 可重试〕`
  - `save` / `load` / `saves` 走 Result，失败不抛异常

- 改了哪些文件：
  - 新增 `contracts/{errors,result,event,save}.mjs`、`runtime/{events,replay}.mjs`
  - 改写 `contracts/{time,state,effect,outcome,view,index}.mjs`、`runtime/{effects,commands,queries,persistence,story-runtime,scenes,bootstrap}.mjs`、`content/tavern/nodes.mjs`、`hosts/cli/{main,render,save-file}.mjs`、`tests/*`
  - `storybook/` 以外零改动

- 验证命令/结果：
  - `node --test "storybook/tests/**/*.test.mjs"` → **58 pass / 0 fail**
  - `node storybook/hosts/cli/main.mjs --demo --seed 7` → 结束时 `故事时间 第 1 天 · 入夜 / 逻辑拍 11`
  - 管道脚本 `1 / save a / saves / load a / s / q` → 存档写 2 个文件，读档回到 v2，状态正常
  - 回放测试：存档 → `replaySnapshot` 逐字段一致；篡改快照 facts 会被指出

- 卡点：
  1. `narrative/` 目录仍不存在：存档目录由 repository 决定（CLI 默认 `hosts/cli/.saves/`），事件流写在存档旁边，不是项目目录。
  2. `scenePatch` 仍恒为空（Storyteller 接入时才有）。
  3. `companionFeed` 仍由节点 `ambient` 填，语义上该留给强 AI 同伴。
  4. canon/content 目前由 loader 直接 import 具体文件；`ContentRepository` 端口还没抽（RPG v2 的 P4）。
  5. 事件粒度：现在“一个被接受的回合一条 + 一条拒绝”，没有 turnId / proposal 记录。

- 需要人拍板：
  1. 仓库 remote 地址（我本地 init + 首个 commit，没有 push）。
  2. 存档默认目录：留 `hosts/cli/.saves/`（repo 内）还是改到用户目录。
  3. 事件粒度是否够 QA：要不要加 `turnId` 与 AI proposal 记录（M2 前定）。
  4. `ContentRepository` 端口是否现在就抽（P4），还是等 Web 宿主出现再抽。

- 下一步：
  1. 等 remote；之后按 PR 粒度提交。
  2. M2：`NarrativePort` + `FakeActor`；提案 → 校验 → 转 `StoryCommand` → 引擎裁决，拒绝带错误码。
  3. `companionFeed` 收窄 + NPC 环境另开字段。

---

## 2026-12-08 · 可见 UI（按 lead 线框图）

- 做了什么：

  **布局**（对照 lead 手绘线框图，1440×900 实测）
  - 左栏 300px：状态（故事时间 / 逻辑拍 / 线索数 / 时钟条 / 关系）+「游戏内选项」（属性 / 线索 / 日志 / 地图 四个页签）
  - 中上：视图（地点色调 + 地名大字 + 水印字 + 右上 NPC 卡 + 环境小字 + 出口）
  - 视图底部：对话气泡（叙事 + 观察 / 变化 / 风险 / 钩子 / 同伴动态 + 检定条 + 错误码），固定高度内部滚动、尖角在右下
  - 左下：物品栏（线索卡 + 空槽）
  - 右下：「选项」（行动按钮：字形 + 文案 + DC + 数字键）+「设置」（存档 / 读档 / 列表 / 重开 / 字号）
  - 上下比例从线框图的 61/39 调成 **57/43**：39% 放不下 4–5 个选项按钮（写进 docs/08 的偏差表）
  - NPC 卡改放视图右上：放左下会被对话气泡压住

  **代码**
  - `hosts/web/server.mjs`：`node:http` 零依赖；`/api/bootstrap` `/api/command` `/api/journal` `/api/saves` `/api/save` `/api/load` `/api/reset`；绑定 127.0.0.1
  - `hosts/web/public/`：`index.html` + `style.css`（CSS Grid，无框架）+ `app.js`（只渲染投影、只发 StoryCommand）
  - `hosts/web/theme.mjs`：地点色调 / NPC 颜色 / 时钟与线索配色 / 行动字形；带 hash 兜底，新地点不用改代码
  - `hosts/web/snapshot.mjs`：把真实 `DialogueView` 内联成静态 HTML，用来截图验收（`preview.html` 已 ignore）
  - `hosts/file-save-repository.mjs`：从 CLI 目录挪出来，两个宿主共用（原 `hosts/cli/save-file.mjs` 删除）
  - `contracts/view.mjs` + `runtime/queries.mjs`：view 新增 `relationships` / `flags` / `clue.description`；`flags` 只暴露 `canon.factLabels` 里登记过的 fact，没登记的一律不进 UI
  - `canon/tavern.mjs`：新增 `factLabels`（7 条），手工登记哪些 fact 能上 HUD
  - `runtime/story-runtime.mjs`：补 `lastOutcome`（页面刷新后还能看到上一回合）

  **交互**
  - 点击按钮 / 键盘 `1`–`9` 选行动，`0` 或「等一拍」推进逻辑时间
  - 拒绝的命令显示错误码（`command.stale · 可重试` 等）
  - 存档写在 `hosts/web/.saves/`（gitignore），与 CLI 共用同一份 repository 实现

- 改了哪些文件：新增 `hosts/web/**`（7 个）、`tests/web.test.mjs`、`docs/08`、`docs/images/ui-01.png`；修改 `contracts/view.mjs`、`runtime/queries.mjs`、`runtime/story-runtime.mjs`、`canon/tavern.mjs`、`hosts/cli/main.mjs`、`.gitignore`、`README.md`、`tests/*`。`storybook/` 以外零改动。

- 验证命令/结果：
  - `node --test "storybook/tests/**/*.test.mjs"` → **63 pass / 0 fail**（新增 web 宿主 5 个：静态页、命令、拒绝码、存读档/重置、404）
  - `node storybook/hosts/web/server.mjs --port 4180` 起服务，`/api/bootstrap` 返回 `tavern.arrival` 与 4 个行动；`choose arrival.enter` → `tavern.rumor / tavern.bar`
  - `node storybook/hosts/web/snapshot.mjs --play ...` 生成 `preview.html`，截图见 `docs/images/ui-01.png`（1440×900）

- 卡点：
  1. 视图 57% 高、79% 宽在没有美术时仍是"色块 + 水印 + NPC 卡"，视觉密度偏低；等绘画 AI 交付后会好。
  2. 物品栏只有线索卡和空槽，真正的 items 系统还没有（契约里也没有）。
  3. 日志页签每次切换重新拉取，没有增量。
  4. 设置里的"字号"只是切换一档，没有持久化。

- 需要人拍板：
  1. 上下比例 57/43 是否接受（线框图是 61/39）。
  2. NPC 卡片放右上是否接受（线框图没说位置）。
  3. 物品栏先用线索占位，还是现在就加 items 契约。
  4. 对话气泡要不要打字机效果（现在直接出字）。

- 下一步：
  1. 按线框图微调（比例 / 位置）后，把静态页截图与线框图做一次并排对比。
  2. 绘画 AI 的资产进来时，按 `docs/08` §2 的语义 id 落 `storybook/assets/`，UI 不用改。
  3. M2：`NarrativePort` + `FakeActor`。

---

## 2026-12-08 · 固定画布 + 桌面 exe

- 做了什么：

  **固定画布（根治"窗口大小影响 UI"）**
  - `public/app.js`：`fitStage()` 按 `min(内宽/1440, 内高/900, 1)` 设 `app.style.zoom`
  - `public/style.css`：`.app` 固定 1440×900，body 居中留边；toast 移进画布内，跟着缩放
  - 实测 1280×800 / 1440×900 / 1920×1080 布局完全一致（小窗等比缩小、大窗居中）
  - 踩坑记录：先用了 `transform: scale()`，因为按未缩放的布局盒居中，1280 下右侧被裁；换 `zoom` 后正确

  **桌面启动器（exe）**
  - `hosts/desktop/StorybookLauncher.cs`：找 node → 随机空闲端口起 `hosts/web/server.mjs` → 等端口 → `cmd /c start` 拉起 Edge `--app` 窗口 → 轮询带本 profile 的 msedge 进程 → 关窗口后杀 node
  - `hosts/desktop/build.ps1`：用 Windows 自带 `csc.exe` 编译，**零 npm 依赖**，产物 `Storybook.exe`（8KB）
  - Edge profile 用 `hosts/desktop/.edge-profile`（ignore）；日志 `launcher.log`、失败 `launcher-error.txt`

- 改了哪些文件：新增 `hosts/desktop/**`（3 个）、改 `public/{index.html,app.js,style.css}`、`README.md`、`docs/08`、`.gitignore`。`storybook/` 以外零改动。

- 验证命令/结果：
  - `Storybook.exe --check` → `ok port=65256 node=C:\Program Files\nodejs\node.exe`（起服务、连通、写 check 文件、退出）
  - 真实启动：`Storybook.exe` → 6 个 msedge（带 `.edge-profile`）+ 1 个 launcher + 1 个 node；杀掉 Edge 后 5 秒内 launcher 与 node 全部退出，无孤儿进程
  - `node --test "storybook/tests/**/*.test.mjs"` → 63 pass（未受影响）
  - 截图：1280×800 与 1920×1080 下画面比例一致

- 卡点：
  1. exe 不是自包含：目标机需要 Node 24+ 和 Edge；要真正单文件得走 Electron/Tauri（引入 npm 依赖或 Rust 工具链），与"零依赖"冲突。
  2. 启动器在受限宿主里第一次跑不通，原因有两个：子进程继承 stdout 管道；`.edge-profile` 原来放 %TEMP%，被沙箱拒绝写。都修了（抽干 stdout、profile 放仓库内）。
  3. `.edge-profile` 约 20MB，未自动清理。

- 需要人拍板：
  1. exe 是否接受"启动器 + 需要 Node"这个形态；如果要单文件分发，我再评估 Electron（会和零依赖冲突）。
  2. `Storybook.exe` 要不要进 git（8KB）还是只留源码 + build.ps1（现在是后者）。
  3. 固定在 1440×900 是否合适，还是想要 1600×1000。
  4. 窗口缩放后黑边留白是否可接受（要不要改成"整页拉伸铺满"，代价是比例失真）。

- 下一步：
  1. 等你双击验收 exe。
  2. 布局微调 / 打字机效果 / items 契约，按上一轮的拍板继续。
  3. M2：`NarrativePort` + `FakeActor`。




