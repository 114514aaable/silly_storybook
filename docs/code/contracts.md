# 代码作用清单 · 契约层 contracts

> 自动生成：`node tools/gen-code-map.mjs`。删导出前先看这里；`tests/code-map.test.mjs` 会校验清单里的导出仍然存在。

## contracts/action.mjs

用途：行动层的两个契约，分清楚谁是外部、谁是宿主： / NarrativeAction  —— 对外契约（PROJECT.md §6.3）。RPG 宿主/以后的 AI 端口都发这个。 / StoryCommand     —— 宿主命令（docs/07 模式 7）。CLI/Web 只解析成 Command。

导出：actionShape, activityExitCommandShape, activityStepCommandShape, chooseCommandShape, moveCommandShape, sayCommandShape, storyCommandKinds, storyCommandShape, talkCommandShape, useCommandShape, waitCommandShape

## contracts/character.mjs

用途：角色卡契约（兼容 SillyTavern 的 V2 数据块）。 / 我们的角色卡 = ST 卡的核心字段 + 角色定位（npc / player / companion）。 / ST 的 extensions 原样保留，不校验——那是别人的扩展区，我们只读不改。

导出：assertCharacterRole, characterCardShape, characterRoleValues

## contracts/effect.mjs

用途：NarrativeEffect：内容/场景只描述“想发生什么”，由 runtime 统一应用。 / 借 RPG 内核的「唯一写入口」：规则层只产出 Effect，宿主层不碰状态。 / note 是硬要求——没有可见后果的状态变化不允许存在（docs/06 §4）。

导出：EFFECT_OPS, narrativeEffectShape

## contracts/errors.mjs

用途：错误码：有限集合，区分“拒绝 / 失败 / 重试”。 / 借 RPG v2 的 `Result<T, GameError>`：AI 和 cliente 需要知道 / 该重试、换方案、还是放弃；中文文案不是协议。

导出：CODE_VALUES, ERROR_CODES, RETRYABLE, gameError, gameErrorShape

## contracts/event.mjs

用途：EventRecord：表演记录（performance record）。 / 借 RPG v2 的可观测性目标：不是开发日志，是“这一局到底发生过什么”， / 可以写成 events.jsonl、可以重放、可以拿来 QA。

导出：eventRecordShape

## contracts/index.mjs

用途：Storybook 契约入口：纯数据 + 纯校验。 / 不 import game/，不 import runtime/，不碰任何 I/O。 / 依赖方向永远是：contracts ← runtime ← hosts。

导出：（无）

## contracts/menu.mjs

用途：书架模型：主菜单是"故事书"，不是某一本书（docs/09 扩展）。 / 书架 = 若干故事包 + 每本书的存档摘要。 / 书是书（StoryMeta），存档是"读到哪儿"（MenuSaveSummary）；一本书可以有很多存档。

导出：menuActionShape, menuModelShape, menuPackEntryShape, menuSaveSummaryShape

## contracts/outcome.mjs

用途：Outcome / FeedbackBundle：引擎结算给玩家看的东西。 / 借 RPG 内核的「投影是值」：宿主拿到 Outcome + DialogueView 就够渲染， / 不需要回查状态。FeedbackBundle 的四层含义见 docs/06。

导出：deltaShape, feedbackShape, feedbackSignalCount, hasVisibleFeedback, outcomeShape, rollShape, scenePatchShape

## contracts/packet.mjs

用途：ScenePacket：Storybook 的「WorldView」。 / 借 RPG 内核的「只读视图」：AI / 宿主只拿这一份裁剪过的、可序列化的快照， / 不拿完整 NarrativeState，也不回查世界。

导出：activityViewShape, entityViewShape, exitViewShape, scenePacketShape, zoneViewShape

## contracts/proposal.mjs

用途：NarrativeProposal：AI 端口的输出契约（M2 才会接上）。 / 现在只定义形状和边界，不实现任何角色： / - AI 只能提案，输出里不允许出现 Effect / next / 世界写入；

导出：choiceProposalShape, inspectRequestShape, narrativeProposalShape

## contracts/result.mjs

用途：Result 形状：命令之外的失败（存档 / 读档 / 装配）用它。 / - 回合本身用 Outcome：被拒时带 `error`（见 contracts/outcome.mjs）； / - 回合之外的一次性操作（save / load / list）用 Result<T, GameError>。

导出：err, isOk, ok, resultShape, unwrap

## contracts/save.mjs

用途：SaveSnapshot：存档就是一份完整快照 + 表演记录。 / 对齐 RPG v2 的 `SaveSnapshot`（version + engine + scene + seed + options）， / 另外把 events 一起带上：这就是“存档 + events.jsonl”的 B 方案——

导出：SAVE_PROTOCOL, saveMetaOf, saveMetaShape, saveSnapshotShape, validateSave

## contracts/schema.mjs

用途：最小 schema 校验器（零依赖）。 / 只覆盖 Storybook contracts 需要的形状，不是通用 JSON Schema 实现。 / 错误信息带路径，例如：`$.clocks.clock.guard.max: 期望整数`。

导出：any, arr, assertValid, bool, literal, num, obj, oneOf, record, str, union, validate

## contracts/state.mjs

用途：NarrativeState：唯一可变的故事状态。 / 借 RPG 内核的「Store 只有一个写入口」：工厂在这里，写操作只在 runtime/。 / 线索用 facts 的 `clue.` 前缀表示，不新增第二个容器（内容只有一份）。

导出：CLUE_PREFIX, cloneState, createNarrativeState, hasClue, knows, narrativeStateShape, revealedClues, transcriptEntryShape

## contracts/story.mjs

用途：StoryMeta：一个故事的元数据。 / 对应 docs/09 §2.1。它是"故事包"的身份证，不是运行时状态； / 以后多故事时由 StoryCatalog 提供，v1 直接从 content/tavern 导出。

导出：storyMetaShape

## contracts/time.mjs

用途：时间契约：逻辑时间 / 故事时间分开（模仿 RPG 的 Store.step + Timeline）。 / 逻辑时间（logical）：引擎拍。每个被接受的命令 +1，只有 runtime 能推； / 用于复现、排序、冷却，不直接给玩家看。

导出：DEFAULT_STORY_TIME, PHASES, PHASES_PER_DAY, advanceStory, compareStory, createTime, describeStory, phaseIndex, setStory, storyFromIndex, storyIndex

## contracts/view.mjs

用途：DialogueView：StoryRuntime.view() 的产物（docs/07 模式 4「投影是值」）。 / 宿主拿到它就能完整渲染，不需要再问运行时任何问题。 / 它只包含玩家此刻看得见的东西：不含隐藏 fact、不含 NPC 知识、不含未来节点。

导出：choiceViewShape, clockViewShape, clueViewShape, dialogueViewShape, entitySlotViewShape, entityViewShape, flagViewShape, inspectResultShape, inventoryItemViewShape, journalShape, relationshipViewShape
