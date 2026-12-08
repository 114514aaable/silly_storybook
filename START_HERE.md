# START HERE · Storybook 启动交接书

- 日期：2026-12-08
- 给：接手 Storybook 的工程 AI
- 状态：**可以开工 M0/M1**
- 一句话：**你只在这个文件夹里工作；先把文字酒馆跑起来，不要碰游戏、不要接模型、不要做美术。**

---

## 0. 先记住三条

```text
1  你只写 storybook/**；不要改仓库其它目录。
2  先做“可玩的文字酒馆”，不做 AI、战斗、动画、MCP。
3  架构有冲突时，先停下来写进 PROGRESS.md，不要自己改架构。
```

---

## 1. 阅读顺序

按这个顺序读，不要跳：

```text
1  storybook/START_HERE.md      ← 本文件
2  storybook/PROJECT.md         项目书 v0.1
3  storybook/AGENTS.md          AI 工作契约
4  storybook/docs/00-定位与边界.md
5  storybook/docs/05-回答整理-2026-12-07.md
6  storybook/docs/06-反馈设计-从梅尔沃放置学什么.md
7  storybook/docs/07-从RPG引擎借架构.md
8  storybook/docs/08-UI与资产槽位.md       （只改 UI 时读）
9  storybook/docs/09-主菜单与世界包设计.md  （做菜单/存档入口时读）
10 storybook/docs/10-资源包机制.md          （接画师资源时读）
```

`docs/01`–`04` 是过程稿，可以当参考，不要当最终规范。  
**先不要读 `game/`、`tools/`、`artdrop/`、`对接池/`、`聊天室/`、`docs/intents/`。**  
它们包含历史讨论/外部系统，容易把你带偏；需要时由 lead 指定。

---

## 2. 你的工作范围（硬边界）

### 允许写

```text
storybook/**
```

具体是：

```text
storybook/contracts/
storybook/runtime/
storybook/content/
storybook/hosts/
storybook/tests/
storybook/PROGRESS.md
```

### 允许读（只读参考）

```text
storybook/**
docs/base/content-tree.md        （只看内容树概念）
docs/base/assets-protocol.md     （只看资产语义 id）
```

### 禁止写

```text
game/**
tools/**
artdrop/**
对接池/**
聊天室/**
docs/intents/**
package.json
tsconfig.json
.gitignore
根目录任何配置
```

### 禁止 import

```text
game/engine/core/**
game/systems/**
tools/serve.mjs
```

Storybook 是独立宿主，不依赖游戏运行时。

---

## 3. 现在要做什么

### M0：契约 + 骨架（第一个 PR）

目标：**不接 AI，先把“场景 → 行动 → 结果”跑通。**

```text
1  contracts/
   - NarrativeState
   - ScenePacket
   - NarrativeAction
   - Outcome
   - FeedbackBundle
   - 最小 schema 校验

2  runtime/
   - StoryRuntime：打开场景 / 提交行动 / 推进
   - RulesEngine：最小规则（flags/clocks/线索）
   - 不接模型

3  content/tavern/
   - tavern.arrival
   - tavern.rumor
   - tavern.leave
   - 3 个地点 / 2 个 NPC / 2 个时钟 / 3 条线索

4  hosts/cli/
   - 文本跑通：看场景 → 选行动 → 看结果 → 下一拍

5  tests/
   - 契约测试
   - 一条完整场景测试
```

### 第一个 PR 的验收

```text
[ ] node 能跑起 storybook/hosts/cli
[ ] 玩家能走完 tavern.arrival → rumor → leave
[ ] 选择会改 flag/clock/clue
[ ] 每个回合有 narration + 至少一个 observation/delta/hook
[ ] 没有 AI、没有网络、没有模型
[ ] 没有改 storybook/ 以外任何文件
```

### 第二个 PR

```text
[ ] FeedbackBundle 完整
[ ] 存档/读档
[ ] silent_turns = 0 的测试
```

### 第三个 PR

```text
[ ] NarrativePort + FakeActor
[ ] GM / NPC / 强 AI 同伴三个角色（假模型）
[ ] 不接真 API
```

**M0/M1 没跑通之前，不要做 M2。**

---

## 4. 技术约束

- Node 24（仓库已有）；优先零依赖。
- 可以用 `.mjs` 或 `.ts`；不要引入构建链。
- 不新增 npm 依赖；需要时先写进 `PROGRESS.md` 问。
- 不跑 `npm test` 全仓库；只跑 `storybook/` 下的测试。
- 不跑 `tools/build-web.mjs`、`tools/serve.mjs`、游戏 smoke。
- 不做 UI 框架/前端构建；v1 是 CLI/文本。
- 不做图片/音频/动画。

---

## 5. 架构约束

- AI 只提案，不写状态。
- `canon/` 只读；`narrative/` 可变。
- 规则/骰子/时钟/存档归引擎，不归 AI。
- 内容只有一份，不另造第二套剧本格式。
- 不把完整世界塞进上下文；用 `ScenePacket` + 按需 inspect。
- 先做桌游/文字侧，不做 RPG 空间/战斗。

详细契约见 `PROJECT.md` 第 6 节。

---

## 6. 汇报方式

不要写 `聊天室/`。  
每天/每个 PR 写 `storybook/PROGRESS.md`：

```text
## 2026-12-08

- 做了什么：
- 改了哪些文件：
- 验证命令/结果：
- 卡点：
- 需要人拍板：
- 下一步：
```

如果卡住：

```text
1  先写进 PROGRESS.md 的“卡点”
2  给 2–3 个选项
3  不要自己改 PROJECT.md / AGENTS.md
4  等 lead/作者确认
```

---

## 7. 禁止事项

```text
✗ 改 game/ 任何文件
✗ 改根目录 package.json / tsconfig / .gitignore
✗ import 游戏引擎
✗ 接模型/API（M2 之前）
✗ 做战斗/空间/动画/美术
✗ 做 MCP/DSH/GamePort
✗ 自己发明第二套剧本格式
✗ 让 AI 直接写状态
✗ 把完整 EntityTable 塞进 prompt
✗ 大规模重构 storybook/ 以外的代码
```

---

## 8. 第一个 PR 的提交说明

```text
feat(storybook): M0 contracts + tavern CLI

- contracts: ScenePacket / NarrativeState / Action / Outcome / FeedbackBundle
- runtime: minimal StoryRuntime + RulesEngine
- content/tavern: arrival / rumor / leave
- hosts/cli: playable text loop
- tests: contract + one full scene
```

---

## 9. 如果你只记住一句话

> **先把文字酒馆跑通，再谈 AI。**  
> **你只改 `storybook/`。**
