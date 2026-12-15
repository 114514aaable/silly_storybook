# 代码作用清单 · 运行时 runtime

> 自动生成：`node tools/gen-code-map.mjs`。删导出前先看这里；`tests/code-map.test.mjs` 会校验清单里的导出仍然存在。

## runtime/activity-host.mjs

用途：ActivityHost：把活动包接进叙事运行时。 / 职责很小： / - 管"当前有没有活动"（state.activity）

导出：ActivityHost

## runtime/activity.mjs

用途：活动运行时：装载校验 + 实例 + UI 投影。 / 积木包（数据）和代码包（模块）走同一个接口；这里先实现积木包。 / 约束：活动只读投影、只产 effects、状态可序列化、随机走注入的 roll。

导出：createActivity, validateActivity

## runtime/blocks.mjs

用途：积木解释器：表达式 / 效果 / 规则。 / 只做数据解释，不做 IO、不读时间、不碰 Math.random（随机走 ctx.roll）。 / 所有可变写操作都落到 ctx.state 上，由 activity 实例统一提交。

导出：applyEffect, evalExpr, runRule

## runtime/bootstrap.mjs

用途：Bootstrap：分阶段的装配函数（docs/07 模式 6）。 / 每一阶段输入/输出明确、可以单独测，不需要起 CLI： / loadCanon → loadContent → initState → buildSceneRegistry → buildRules → buildStoryteller

导出：buildRules, buildSceneRegistry, buildStoryteller, createStoryRuntime, initState, loadCanon, loadContent

## runtime/commands.mjs

用途：CommandRouter：宿主命令 → 场景里的行动。 / 借 docs/07 模式 7：CLI/Web 只解析成 Command，runtime 只处理 Command。 / 这里只做匹配并返回结构化错误（有限错误码），真正的结算在 StoryRuntime。

导出：fromNarrativeAction, parseCommand, resolveCommand

## runtime/conditions.mjs

用途：条件 DSL：内容节点用它决定“这个行动现在能不能做 / 这一版入口是否适用”。 / 只读 NarrativeState，不写。条件写错必须尽早炸—— / 所以 validateCondition 会在装载内容时跑一遍，不等到玩家点了才发现。

导出：CONDITION_OPERATORS, testCondition, validateCondition, when

## runtime/effects.mjs

用途：效果应用：NarrativeEffect → NarrativeState。 / 借 RPG 内核的「唯一写入口」：内容/场景只声明 effect，只有这里能动状态。 / 两条结构约束（不是自觉）：

导出：applyNarrativeEffects, describeDelta, validateEffect, validateEffects

## runtime/events.mjs

用途：事件日志：追加式表演记录（docs/07 的 EventLog / RPG v2 的 PerformanceRecord）。 / 它不参与结算，只记录“发生过什么”：命令、结果、delta、拒绝原因。 / 存档时一起落盘成 events.jsonl，可以回放、可以 QA。

导出：EventLog, fromJSONL, toJSONL

## runtime/improv.mjs

用途：自由输入的观察者调用：文本 → 合法提案（outcome / narration / effects 申请）。 / 关键约定：**观察者不复述房间**。房间内容由界面呈现； / 观察者只判断"这句话改变了什么"，并在缺东西时明确指出来。

导出：matchChoice, proposeImprov

## runtime/input-grammar.mjs

用途：输入语法：用前缀明确"这是命令 / 动作 / 台词"，不靠模型猜。 / .go  region.saltport          移动（直接走命令） / .use item.bronze_key on place.bar   使用物品（命令）

导出：parseInput

## runtime/llm.mjs

用途：最小 LLM 客户端：OpenAI 兼容 /chat/completions，零依赖 fetch。 / 密钥只从环境变量或调用方传入，不写进仓库。

导出：chatJson, chatText, resolveLlmConfig

## runtime/menu.mjs

用途：书架模型：纯函数（docs/09 §5.1 的扩展版）。 / 输入：故事包元数据 + 按书分组的存档摘要 / 输出：MenuModel（书架）——纯数据，可单测，不读 DOM、不调 API、不打开完整存档

导出：buildMenuSummaries, buildShelfModel, storyMetaOf, summaryOf

## runtime/modules.mjs

用途：模块注册表：把"写死在代码里的机制"变成"可插拔的模块"。 / 为接模型铺路：观察者、判定器、世界查询都作为 capability 注册。 / 现在只有内置模块；以后 LLM observer 只是多一个模块。

导出：buildModuleRegistry, defineModule

## runtime/npc-ai.mjs

用途：NPC 说话处理：玩家对某个 NPC 说话时，由这个 NPC 的 AI 回应。 / 只拿：人设、该 NPC 可见的图鉴条目、当前场景、最近记录、玩家这句话。 / 不是世界裁决器——不负责判定世界变化，只回话并申请少量后果（关系/记忆）。

导出：SPEAK_OPS, speakToNpc

## runtime/observe.mjs

用途：观察：只说"你注意到什么"，不新增设定、不产生效果。 / 新手不知道能做什么时，这个按钮给出具体的、可行动的线索。

导出：fallbackObserve, observeScene

## runtime/observer.mjs

用途：观察者的判定端口（研究版）：比较"给数字"和"给档位"两种输入。 / 输出 verdict 只有三档：auto-success / check / fail。 / 真正的裁决仍由 resolution 计算；这里测的是 LLM 能不能对齐。

导出：VERDICTS, bandOf, buildMessages, buildOutcomeMessages, expectedVerdict, judgeCase, sanitizeEffects, validateObserverOutput

## runtime/options.mjs

用途：选项生成：观察者每回合给 2–3 个可复用选项。 / 不复述房间，只给"接下来可以做什么"； / 能对上已有动作就给 actionId（走确定性命令），否则给 intent（走自由输入）。

导出：suggestOptions, validateOptions

## runtime/persistence.mjs

用途：Persistence 端口（对齐 RPG v2 的 PersistencePort）。 / save(snapshot)   → Promise<void> / load(id)         → Promise<SaveSnapshot | null>

导出：MemorySaveRepository

## runtime/positions.mjs

用途：位置描述模板：给 LLM 和界面共用的一套"物品；位置"写法。 / 位置是自由文本，模板只是建议；LLM 可以根据场景自创说法。

导出：POSITION_RULE, POSITION_SEPARATOR, POSITION_TEMPLATES, describePositions, renderPosition

## runtime/queries.mjs

用途：Query 侧：view / inspect / journal。 / 借 docs/07 模式 4「投影是值」：view 是普通对象，宿主拿到就能渲染， / 不需要回查状态。所以它必须是可 JSON 化的、只含当前可见信息的。

导出：buildDialogueView, inspectEntity, journalOf

## runtime/replay.mjs

用途：回放：拿存档里的 events 重跑一遍，验证结果可复现。 / 这是 B 方案（快照 + events.jsonl）的兑现： / - 存档能立刻恢复（快照）；

导出：replaySnapshot

## runtime/resolution.mjs

用途：判定器模块：按世界书声明的 resolution 求值。 / 引擎不认识单位；单位只是世界书里的字符串。 / 修正（buff / 装备 / 状态）通过 modifiers 传入，判定器只负责算：

导出：RESOLUTION_CAPABILITY, createResolution

## runtime/rng.mjs

用途：确定性骰子。 / 骰子归引擎，不归 AI（AGENTS.md §3）。种子进 NarrativeState， / 所以同一个 seed + 同一串行动 = 同一串结果；测试和以后存档都要这个性质。

导出：createRng, rollCheck

## runtime/rules.mjs

用途：确定性规则：检定、修正、时钟上限。 / 借 RPG 内核的「rules 不碰宿主」：这里只做纯计算，写操作仍然只在 runtime。 / AI 最多提议“这里可以做个 DC 12 的检定”，骰子只能在这里掷（AGENTS.md §3）。

导出：createRules

## runtime/scenes.mjs

用途：场景层：注册表 + 场景栈 + ScenePacket 构造。 / 借 RPG 内核的两点： / - 场景是数据（注册表），不是代码分支；

导出：SceneRegistry, SceneStack, availableActions, buildScenePacket, isActionAvailable, pickEntry, transitionOf

## runtime/story-runtime.mjs

用途：StoryRuntime：应用服务层（docs/07 模式 5）。 / 唯一写 StoryState 的地方： / 命令 → CommandRouter → rules 掷骰 → effects 结算 → 场景栈切换 → Outcome/View

导出：StoryRuntime

## runtime/storyteller.mjs

用途：Storyteller 端口（M4 才长出内容，现在只是接口）。 / 借 docs/07 模式 6：bootstrap 阶段就把它装进来，但默认什么都不做。 / 现在返回 null 是明确行为，不是待办注释——M0/M1 不应该有随机事件。

导出：createStoryteller

## runtime/timekeeper.mjs

用途：时间钟表：引擎级的时间源，纯函数 + 状态，不依赖运行时。 / 世界书用 canon.time 决定模式： / action  只有玩家行动才推进（默认；回合制）

导出：TIME_MODES, createTimekeeper, normalizeTimeConfig

## runtime/validate.mjs

用途：装载期校验：canon 与 content 分开验。 / 目的不是“好看”，是让作者的错误在开跑之前就炸： / - 引用了不存在的地点 / NPC / 时钟 / 线索 / 节点；

导出：ACTION_KINDS, CONDITION_OPERATORS, validateCanon, validateContent
