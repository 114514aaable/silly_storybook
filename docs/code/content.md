# 代码作用清单 · 内容与设定 content / canon / worlds

> 自动生成：`node tools/gen-code-map.mjs`。删导出前先看这里；`tests/code-map.test.mjs` 会校验清单里的导出仍然存在。

## canon/khasfara.mjs

用途：canon/：卡法拉萨（Khas Fara），改编自 Jason Morningstar 的同名模组。 / 原作：Khas Fara, Village of Fear (2008)，CC-BY 3.0。 / 本改编保留其核心人物与冲突；规则/数值部分不采用，改成世界书与裁决系统。

导出：CANON

## canon/lantern.mjs

用途：canon/：只读设定集（第二本书 · 占位故事）。 / 它的作用是验证“书架能放多本书”，不是完整内容。

导出：CANON

## canon/tavern.mjs

用途：canon/：只读设定集。 / 这里只放“名词”——地点、NPC、时钟、线索。 / 不放剧情（剧情在 content/），不放运行时状态（状态在 NarrativeState）。

导出：CANON

## content/catalog.mjs

用途：故事书目录：书架上有哪些书。 / 一个故事包 = canon（设定）+ content（剧情节点）。 / 以后加书只改这里；不碰 runtime。

导出：STORY_PACKS

## content/khasfara/index.mjs

用途：卡法拉萨（Khas Fara）：改编自 Jason Morningstar 的同名模组（CC-BY 3.0）。

导出：（无）

## content/khasfara/nodes.mjs

用途：卡法拉萨（Khas Fara）内容包：老门 → 村子 → 水署 / 神庙 / 偏屋 → 夜。 / 改编自 Jason Morningstar《Khas Fara, Village of Fear》(2008, CC-BY 3.0)。

导出：NODES, START_NODE

## content/lantern/index.mjs

用途：第二本书（占位）：灯塔的最后一夜。 / 只用来验证书架、多故事、按书过滤存档；内容本身两幕就结束。

导出：（无）

## content/lantern/nodes.mjs

用途：占位故事：灯塔的最后一夜（两幕，验证书架与多故事）。

导出：NODES, START_NODE

## content/loader.mjs

用途：内容装载：canon 与 content 分开装载、分开校验。 / 借 docs/07 模式 6：每个阶段输入/输出明确，可单测，不需要起 CLI。 / 宿主和测试都走这里，不直接 import 节点文件——写错只会在装载期炸。

导出：loadCanon, loadCatalog, loadContent, loadPack

## content/tavern/characters/grey-cloak.json

导出：（无）

## content/tavern/characters/innkeeper.json

导出：（无）

## content/tavern/index.mjs

用途：酒馆切片的内容包：只放剧情节点。 / 名词（地点/NPC/时钟/线索）在 canon/tavern.mjs；这里只引用 id，不复制。

导出：（无）

## content/tavern/nodes.mjs

用途：酒馆切片的三幕：tavern.arrival → tavern.rumor → tavern.leave。 / 内容格式（唯一一套，不另造第二套）： / node = { id, title, locations, npcs?, activities?, ambient?,

导出：NODES, START_NODE

## worlds/borderland/world.json

导出：（无）

## worlds/khasfara/codex/entries.json

导出：（无）

## worlds/khasfara/questbook.json

导出：（无）

## worlds/tavern/codex/entries.json

导出：（无）
