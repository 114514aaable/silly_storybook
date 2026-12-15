# 代码作用清单 · 图鉴与世界 codex / memory / context / narrate

> 自动生成：`node tools/gen-code-map.mjs`。删导出前先看这里；`tests/code-map.test.mjs` 会校验清单里的导出仍然存在。

## codex/graph.mjs

用途：世界图：节点 + 带条件的边。 / reachable      带门过滤的可达集合 / shortestPath   Dijkstra（按 cost 权重）

导出：buildGraph

## codex/interior.mjs

用途：内景网格：城镇、地牢内部用格子，不用图。 / 原因：在这个尺度上，"点"不再能代表一个房间，墙、门、拐角、距离都需要位置。 / 地图用字符画：

导出：loadInterior, moveOnGrid, pathOnGrid

## codex/loader.mjs

用途：图鉴加载器：块（block）是唯一的存储单位。 / 核心只认四个字段：block / id / summary / visibility； / data 的结构由块自己解释，核心不校验——这样第三方世界能带自己的块。

导出：loadCodex, normalizeBlock

## codex/render.mjs

用途：图鉴渲染：同一份块，三套投影。 / observer  全知 / player    public（以后加"已解锁"）

导出：renderEntry, renderSummary, visibleTo

## codex/values.mjs

用途：世界数值：标尺、比较方式、档位。 / 全部来自世界书（codex.values）。引擎只提供基础函数： / measure()        线性 / 对数 / 指数 / 档位

导出：COMPARISON_KINDS, DEFAULT_BANDS, DEFAULT_OUTCOMES_BY_VERDICT, allowedOutcomes, classifyRatio, classifyScore, loadValues, measure, normalizeBands

## codex/world-map.mjs

用途：世界地图：国家 / 区域 / 生物群系 / 国境门。 / 只做数据和校验；通行判定读 facts（文书等），不在这里加玩法。

导出：loadWorldMap, renderAscii

## context/lanes.mjs

用途：上下文车道：不同层级的 AI 拿不同的前缀。 / 弱 AI（weak）    共用 lane.shared，一次预热全员命中 / 中 / 强 AI      各自 lane.unit.<id>，记忆互不可见

导出：LANE_ORDER, buildLane, hashText, prefixHit, resolveLane

## memory/forgetting.mjs

用途：遗忘机制：记忆不是无限增长的。 / 每条记忆带 importance（0–10）与 turn；保留分数 = importance × 0.5^(年龄 / halfLife)。 / 强 AI 容量大、半衰期长；中 AI 小一些；弱 AI 几乎不留。

导出：TIER_PROFILES, applyForgetting, isAnchor, profileFor, retentionScore, touch

## memory/profiles.mjs

用途：角色记忆档案（Memory Profile）：同一套遗忘算法，不同角色不同参数。 / 现实里人的记忆能力不同；LLM 理论上可以"拉爆"记忆，所以档案里留了 / eidetic（近乎过目不忘）——但容量越大，token 越贵，由世界/角色设定决定。

导出：DEFAULT_PROFILE, MEMORY_PROFILES, asTierProfile, estimateTokens, profileOf

## narrate/templates.mjs

用途：旁白模板：可复用的固定句 + 槽位。 / 观察者大量旁白并不需要每次调用模型——模板填空足够； / 只有模板覆盖不到、或需要角色口吻时，才交给 LLM。

导出：createTemplateBook, pickTemplate, renderTemplate
