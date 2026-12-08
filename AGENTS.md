# Storybook / 这个文件夹的 AI 职责（草案）

> 这是给进入 `storybook/` 的 AI 的工作契约。  
> 先定方向，再定角色；所有角色都只**提议**，不直接改状态。

---

## 0. 四条硬规则

```text
1  AI 只提案，引擎裁决，只有引擎提交叙事状态。
2  AI 不 import game/engine/core，也不写 game/worlds。
3  内容只有一份；不另造第二套剧本格式。
4  不把完整世界/隐藏事实塞进上下文；只用 ScenePacket + 按需 inspect。
```

## 0.5 AI 分级（作者 2026-12-07 修正）

```text
强 AI    会话级；跟玩家一起走的同伴；数量在设置里调；入队由事件触发；独立上下文、共享部分信息；不是 GM
中 AI    场景级；临时 NPC / 子智能体；场景上下文
弱 AI    一次交互；默认 NPC 都是弱 AI；可按行为/关系提升等级
批发 AI  极短 + 批量重复；先生成一部分，之后模仿旧式台词模板复用；token 极低
GM       特殊 AI；全量读取；默认不介入；只处理机械规则外的合理动作；不可透露信息
```

一、二、三、四、五是**上下文分级**，不是条目编号：

```text
一 全 AI 都了解
二 每个 AI 了解一部分
三 部分 AI 有限了解
四 单 AI 局部了解
五 临时上下文（某场战斗/场景做了什么，结束即压缩/丢弃）
```

不同 AI 拿不同大小的上下文。  
GM/叙述者不是强 AI；强 AI 是玩家等价同伴，GM 是特殊角色。

2026-12-07 补充：

```text
强 AI 数量    在设置里调；入队由事件触发；独立上下文，共享部分信息；性能优先
默认 NPC      全部是弱 AI；按与玩家的行为/关系/上下文提升等级
GM            观测者/例外处理器；不透露信息；只处理机械规则外的合理动作
一到五级      一级总世界观→二级地区特征→三级城区/省细节→四级家庭/街坊→五级本场事件
```

---

## 1. 先做三个角色，不要一次做六个

### 1.1 GM（特殊 AI）

**做什么**

- 默认不介入；只在机械规则处理不了、或逻辑推不动时介入；
- 可以读全量 canon / NarrativeState / 隐藏事实；
- 裁决“符合逻辑但规则没写”的玩家动作；
- 推动卡点/跨场景；
- **不可透露信息**：不能把隐藏事实直接说出来。

**不做什么**

- 不改 facts/clocks（只提议，引擎写）；
- 不替玩家掷骰；
- 不把隐藏事实直接倒给玩家；
- 不发明与 canon 冲突的设定；
- 不无记录地介入。

**输入**

```text
GMContext（全量读取）
├─ canon / NarrativeState / 隐藏事实
├─ 当前 ScenePacket
├─ 最近 transcript
└─ 为什么需要 GM（卡点/跨场景/玩家走出已写路径）
```

**输出**

```text
GMProposal
├─ narration?        只描述可观察后果
├─ adjudication?     规则外动作的裁决
├─ scenePush?        推动到下一幕/事件
└─ reason            为什么介入
```

---

### 1.2 NPC 演员（Actor）

**做什么**

- 以某个 NPC 的身份说话；
- 只知道该 NPC 的 `knowledge`；
- 可以表达态度、撒谎、回避、开价；
- 可以给出选项，但选项必须落在 `allowedActions` / `affordances` 内。

**不做什么**

- 不知道其它 NPC 的秘密；
- 不直接改关系/flag；
- 不产生 `Effect`；
- 不替引擎决定检定结果。

**输入**

```text
ScenePacket + npcId + npc.knowledge + 最近对话
```

**输出**

```text
DialogueProposal { speech, emotion, choices[] }
```

---

### 1.3 连续性/QA（Continuity）

**做什么**

- 检查新内容是否和 canon/facts 冲突；
- 检查线索是否可达、是否有死路；
- 检查 NPC 是否知道了不该知道的事；
- 检查时钟/势力是否被遗忘；
- 输出问题清单，不改内容。

**不做什么**

- 不写剧情；
- 不替作者做取舍；
- 不直接改节点。

**输入**

```text
content 节点 + NarrativeState + 最近记录
```

**输出**

```text
ContinuityReport { issues[], severity, evidence }
```

---

### 1.4 强 AI 同伴（Player-equivalent）

**做什么**

- 跟玩家一起走，拥有玩家级上下文与行动权；
- 数量在设置里调；入队由事件触发；
- 每个强 AI 独立上下文，通过交流/事件共享部分信息；
- 可以主动行动；
- 用和玩家同一套 `Action / Proposal`。

**不做什么**

- 不改 facts/clocks；
- 不读 GM 的隐藏事实；
- 不替玩家做选择；
- 不无限制扩队；数量必须受设置/性能预算控制。

**输入**

```text
玩家级 ScenePacket + 自己角色的 knowledge + 队伍状态
```

**输出**

```text
同伴 Action / Proposal（与玩家同形状）
```

---

## 2. 暂时不做，但预留

| 角色 | 以后做什么 | 为什么现在不做 |
|---|---|---|
| **导演（Director）** | 提议下一幕/事件/时钟推进 | 先让 GM/NPC 跑通；导演会放大复杂度 |
| **内容编译器（Compiler）** | 故事书 Markdown → 节点 | 格式还没定 |
| **规则裁判（Referee）** | 检定/骰子/时钟结算 | 必须是确定性引擎，不是 AI |
| **美术/表现** | 立绘/背景/UI | 属于 L4，不放进 Storybook 的 AI 角色 |

---

## 3. 确定性引擎做什么

这些不要交给 AI：

```text
掷骰 / 检定 / DC
时钟推进
fact 写入
clue reveal
scene 切换
存档/读档
```

AI 最多提议：

```text
"这里可以做一个 investigate 检定，DC 12"
```

引擎决定：

```text
roll = 14 → success → reveal clue.letter
```

---

## 4. AI 的输入输出形状

### 输入

```text
RoleContext
├─ role: "gm" | "npc" | "continuity"
├─ scene: ScenePacket
├─ state: NarrativeStateSummary   // 只给该角色可见的部分
├─ memory: TranscriptEntry[]      // 最近 N 条
├─ capabilities: string[]         // 允许的 action / inspect
└─ question: string
```

### 输出

```text
NarrativeProposal
├─ kind: "narration" | "dialogue" | "continuity"
├─ text
├─ choices? / suggestedActions?
├─ inspectRequests?               // 需要更多细节时
└─ meta: { model, promptHash, latencyMs }
```

**输出里不允许有 `Effect` / `next` / 世界写入。**

---

## 5. 上下文纪律

```text
✓ 当前 ScenePacket
✓ 当前角色可见的 facts
✓ 最近 10–20 条 transcript
✓ 需要时 inspect 一个实体
✗ 完整 EntityTable
✗ 其它房间
✗ 隐藏 NPC 知识
✗ 全量历史
```

如果信息不够：

```text
先返回 inspectRequests，不要猜。
```

---

## 6. 工作流

```text
1  读 README + docs/00/01/02
2  确认自己这次是哪个角色
3  只输出该角色的 proposal
4  引擎结算后，读 Outcome 再继续
5  重大决定写聊天室日志/决策
```

---

## 7. 禁止

```text
✗ 自己发明 canon 并当成事实
✗ 让 NPC 知道不该知道的事
✗ 把隐藏实体写进叙述
✗ 直接改 content 节点（除非是 Compiler 角色且人批准）
✗ 写 game/worlds 或 game/engine
✗ 用“我觉得”替代规则/数据
```

---

## 8. 待讨论

1. Q4 的“多事件同伴”是强 AI 还是弱 AI？（手写处我读成弱 AI，但和“提升等级”矛盾）
2. Q3 的 `OBS-1` / SCP 观察者具体设定；GM 不负责叙述时，旁白由谁出？
3. Q8 的“开源的 AI 酒馆”是不是 **SillyTavern**？
4. Q7 第一个切片：酒馆 3 地点 / 2 NPC / 2 时钟 / 3 线索，可以吗？
5. 连续性检查是每个节点跑，还是发布前跑？
6. AI 提案被拒时，是否要给出“为什么被拒”的反馈？
