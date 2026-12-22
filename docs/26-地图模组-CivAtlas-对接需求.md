# 26 地图模组（CivAtlas）对接：现状回答与第一版需求

- 日期：2026-12-23（按 CivAtlas 实际情况修订）
- 对象：CivAtlas 工程侧 ↔ Storybook（文字酒馆）工程侧
- 状态：合作总纲，未实现
- 相关：[23-窗口与数据包.md](23-窗口与数据包.md)、[25-全局UI皮肤规范.md](25-全局UI皮肤规范.md)、[27-通用窗口契约.md](27-通用窗口契约.md)、[28-本地云电脑.md](28-本地云电脑.md)

---

## 0. 结论先说

```text
酒馆本体 = Storybook（代码 MIT；故事内容另按 CC-BY-NC-SA 4.0）
地图是独立可选模组，不装也能玩；CivAtlas 独立运行，经 iframe 接入
第一版只读：不改历史、不改时间、不改存档；不替换原有大地图/小地图
CivAtlas 现状 = 纯前端 Vite 应用：
  · 没有稳定本地 HTTP API（pnpm dev / vite preview 只是页面服务）
  · 还没有 storybook-map/1 握手（需要新增 ?embed=storybook 最小嵌入模式）
  · 没有跨应用稳定 worldId（靠 seed/参数/场景/本地保存/分享链接）
  · 许可证 = AGPL-3.0-only；地图数据的许可证未单独确认
```

第一版允许两种形态：

```text
模式 A  bare iframe：无握手，纯窗口嵌入；CivAtlas 内部自己完成一切
模式 B  storybook-map/1 桥：CivAtlas 新增 ?embed=storybook 最小只读桥后的增强形态
```

**握手是增强，不是打开地图窗口的前提。** 不要把任何一方写成"已有 API / 已能握手"。

---

## 1. 对方三个问题的直接回答

### 1.1 酒馆现在用什么插件机制？

**目前没有通用第三方插件加载器。** 现状只有两类：

```text
玩法包 / 活动包（PACK_CATALOG）
  · activity.lockpick、activity.cook 等，静态注册
  · 设置里可以开关；content 可以声明 packs.requires / suggests
  · 只影响内容可用性，不能注入窗口、UI 或代码

窗口
  · window-registry.mjs 静态注册（id/title/icon/defaultRect/kind/src…）
  · kind: 'panel'（同页面 DOM）或 'embed'（iframe）
  · 没有"运行时安装/卸载一个 UI 模块"的机制
```

"不装地图模组也能玩、装了才完整、卸载不破坏本体"需要酒馆侧补一个**声明式可选窗口模块机制**（见 [27](27-通用窗口契约.md) / [28](28-本地云电脑.md)）；核心不认识 CivAtlas。

### 1.2 能不能放独立面板？

**能。** 已有 `kind: 'embed'` 的 iframe 窗口：独立窗口、可拖动/缩放/最小化、默认隐藏，可从左上角 ◎ 或右上「窗口」打开；`/apps/*` 已有静态服务。示例：`apps/demo/index.html`、`apps/synthesis/`。

限制：现有 embed iframe 的 sandbox 是 `allow-scripts`（不透明源），对 CivAtlas 不够——详见 §4.1。

### 1.3 本地页面用 iframe 还是服务接口？

**第一版只走 iframe + postMessage，不要依赖 HTTP API。**

```text
CivAtlas 目前是纯前端 Vite 应用：
  pnpm dev / vite preview 只是把页面供出来
  没有单独后端、没有鉴权、CORS、数据端点
  → 不能把"调用 CivAtlas API"写成已有能力

Storybook 现有 iframe 桥（storybook 通用 embed）：
  宿主 → iframe：{ type:'state', ... }（游戏状态包）
  iframe → 宿主：{ type:'ready' }、{ type:'command', command }
  → 这是玩法应用桥，不是地图协议；不能拿来当 CivAtlas 接口

Storybook 目前没有：
  · 通用地图上下文接口
  · 国家/民族/州/城市数据模型
  · CORS 代理
  · CivAtlas 集成代码
```

推荐：

```text
CivAtlas 作为独立页面（本地 Vite dev/preview 或它的构建产物）运行
Storybook 用"世界地图"可选窗口 iframe 指过去
需要联动时再实现 storybook-map/1 最小只读桥
```

若页面不能被 iframe，退化为：独立窗口打开（按钮），或以后由 Storybook 端做没有 AGPL 代码的适配页（需要 CivAtlas 提供可用接口才行，第一版不假设）。

---

## 2. 职责边界（修订版）

### 2.1 Storybook 本体（代码 MIT）

```text
负责：
  · 通用地图窗口接口：宿主可提供什么、可接收什么（见 27）
  · 空状态 / 文字兜底：无模组、服务未启动、世界未映射
  · 可选窗口的声明式挂载
  · 当前故事标识与时间投影（day/phase/tick）；年份是可选的 calendar

不负责：
  · 国家、民族、州、城市、年份、编年史的数据与存储
  · 地图绘制、历史地理数据、CivAtlas 协议实现
  · 把地图选择写回世界/历史/地形/时间
```

两个重要事实：

```text
1 现有"大地图/小地图"是故事节点与地点坐标图，不是历史世界地图；
  CivAtlas 是新增的可选「世界地图」窗口，不替换它们。
2 Storybook 世界时间是 day/phase/tick，没有公历年份；官方书也没有 calendar。
  第一版不要求年份同步：
    世界书提供 calendar → 可选传给地图
    没有 → context.calendar = null，地图自己的年份并标注"年份未与酒馆同步"
  setYear 只作为以后有 calendar 时使用。
```

### 2.2 地图模组（可选、独立发布）

```text
负责：
  · 自己的窗口声明、embed URL 或启动配置
  · CivAtlas 的接入：打开页面、只读运行、嵌入模式
  · world 映射表：contentId → CivAtlas 的 seed/场景/世界文件/分享链接
      映射不到 → 明确显示"未映射"，绝不自动猜
  · 把当前世界/年份/选择以只读事件回传（有桥时）
  · CivAtlas 不可用时的错误与重试界面

不负责：
  · 修改 Storybook 游戏状态、时间、存档
  · 进入 Storybook 的 MIT 源文件；不 import 进内核
```

### 2.3 CivAtlas（外部项目）

```text
现状：
  · 纯前端 Vite 应用，没有单独后端/HTTP API
  · 世界靠 seed + 参数、场景、本机保存、分享链接
  · 许可证：AGPL-3.0-only
  · 源码/素材里的第三方数据许可未单独声明
职责：
  · 自己的世界、年份、国家、民族、州、城市、编年史数据与交互
  · 自己遵守 AGPL-3.0-only 与第三方素材许可
  · 可选新增 ?embed=storybook 只读嵌入模式（第一版增强项）
```

---

## 3. 第一版范围

### 3.1 必做（只读）

```text
A 基础（必须）
  □ 一个可选「世界地图」窗口（iframe），不装不影响游戏
  □ 可配置的 CivAtlas 页面地址（CivAtlas 自己跑起来；Vite dev/preview 均可）
  □ 无握手时：标题、载入失败/未映射文字兜底
  □ 原有大地图/小地图完全不变

B 最小握手（若 CivAtlas 提供 ?embed=storybook）
  □ 页面只读运行，隐藏编辑/导入入口
  □ CivAtlas → 宿主：ready / state / selection / error
  □ 宿主 → CivAtlas：context / setYear
  □ selection 仅只读展示，不写回酒馆
```

### 3.2 明确不做（第一版）

```text
✗ 调用不存在的 CivAtlas HTTP API
✗ 修改世界历史、编年史、地形、人口、政治
✗ 把地图年份写进游戏时间或存档
✗ 从地图写入 Storybook 事实/时钟/线索/任务
✗ 让 Storybook 核心依赖 CivAtlas
✗ 复制 CivAtlas 代码或数据进 MIT 目录
✗ 替换内置故事节点地图
✗ 自动从 contentId 推导 CivAtlas 世界
```

### 3.3 以后

```text
· 世界书提供 calendar / chronicle，与地图只读同步
· 酒馆内选中的国家/城市 → 地图聚焦（需世界书先有这些标识）
· 多地图提供者
```

---

## 4. 第一版方案

### 4.1 两种模式

```text
模式 A：bare iframe（无握手）
  窗口描述只有 iframe 地址
  地图窗口就是 CivAtlas 页面；年份/选择/编年史都在 CivAtlas 内操作
  宿主不知道地图内部状态
  → 这是第一版最后的保证，不依赖 CivAtlas 改代码

模式 B：storybook-map/1（最小握手）
  需要 CivAtlas 新增 ?embed=storybook：
    只读运行；换年份通过内部 UI；发送 ready/state/selection/error；
    接收 context/setYear；不写酒馆
  宿主声明 protocols: ['storybook-map/1'] 才启用；握手失败仍可显示 iframe
```

### 4.2 iframe sandbox 与来源

现有玩法 embed 固定 `sandbox="allow-scripts"`，**不要直接套给 CivAtlas**：

```text
CivAtlas 是 Vite 前端，会用到浏览器存储（存不了会退内存，但保存会丢）
还可能有 ES module / HMR / WebSocket
若不透明源 → localStorage/IndexedDB 等不可用
```

地图窗口需要单独的信任级别：

```text
trusted-local（推荐给 CivAtlas 本地页面）
  sandbox: allow-scripts allow-same-origin
  让它以自己的 origin 运行（例如独立端口）
  不要把它同源代理到 Storybook 下——allow-scripts+allow-same-origin
  同源时等于沙箱失效
untrusted
  默认 allow-scripts，不给存储
```

部署注意（需要 CivAtlas / 使用者确认）：

```text
· Vite dev / vite preview 是否带 X-Frame-Options / CSP frame-ancestors
· 端口是否固定（origin 变了存储就换一份）
· ?embed=storybook 下隐藏编辑入口、只读
· 页面在 iframe 中 HMR/WebSocket 是否正常
· 如果将来要打包 CivAtlas 构建产物，AGPL/源码随包方式另议
```

### 4.3 握手封包（storybook-map/1，草案）

```json
{ "protocol": "storybook-map/1", "type": "context", "id": "可选", "payload": { } }
```

宿主 → 地图：

```json
{
  "protocol": "storybook-map/1",
  "type": "context",
  "payload": {
    "contentId": "tavern",
    "contentTitle": "酒馆的一夜",
    "locale": "zh-CN",
    "worldRef": null,
    "theme": { "skin": "default" },
    "calendar": null,
    "selection": null,
    "chronicle": null
  }
}
```

```json
{ "protocol": "storybook-map/1", "type": "setYear", "payload": { "year": 1215 } }
```

地图 → 宿主：

```text
type: 'ready'        可以是空 payload
type: 'state'        { year?, worldLabel?, selection? }
type: 'selection'    { kind: 'country'|'city'|'ethnicity'|'state', id, name, detail? }
type: 'error'        { code, message, retryable? }
```

规则：

```text
· 未知 type/字段忽略；带 id 的请求原 id 回应；版本写在 protocol 里
· context.calendar 没有就是 null，不要求假年份
· selection 只读；宿主不因 selection 修改游戏状态
· 地图内部数据不经过 Storybook 转发
· 握手失败/无响应：保留 iframe + 降级提示，不阻塞游戏
```

### 4.4 worldId 映射（由地图模组维护）

```text
CivAtlas 没有跨应用稳定 worldId：靠 seed+参数、场景、本机保存或分享链接
映射表放在地图模组配置中，例如：

contentId → {
  url: 'http://127.0.0.1:5173/?seed=...&scene=...&embed=storybook',
  label: '卡法拉萨',
  date: '...'
}
```

- 宿主只传 contentId/contentTitle/可选 worldRef；不推导、不猜 seed；
- 模组负责构造 CivAtlas URL；
- 映射不到：窗口显示「此世界尚未映射到地图」并提供打开配置/外部打开的入口（取决于实现）。

### 4.5 模组描述（示意，最终以 27/28 为准）

```json
{
  "id": "atlas",
  "title": "世界地图",
  "version": "0.1.0",
  "source": {
    "type": "iframe",
    "url": "http://127.0.0.1:5173/?embed=storybook"
  },
  "trust": "trusted-local",
  "protocols": [],
  "worldMap": {
    "tavern": { "seed": "…", "scene": "…" }
  },
  "window": {
    "defaultRect": { "x": 700, "y": 120, "w": 940, "h": 620 },
    "defaultVisible": false
  }
}
```

说明：

```text
protocols 为空 → 模式 A（黑盒 iframe）
protocols: ['storybook-map/1'] → 模式 B
worldMap 属于模组，不属于 Storybook 核心
```

---

## 5. 许可边界（精确版）

```text
Storybook 代码              MIT
Storybook 故事内容          CC-BY-NC-SA 4.0（LICENSE-CONTENT）
CivAtlas 代码               AGPL-3.0-only
CivAtlas 的地图数据/第三方素材  许可证未单独确认；随其来源单独遵守
```

硬约束：

```text
1 Storybook MIT 目录里不放 CivAtlas AGPL 源码，不直接 import 其代码
2 许可边界落在进程 / iframe / HTTP，而不是同一页面里复制一段代码
3 打包或修改 CivAtlas 的模组按 AGPL-3.0-only 发布：
    源码、许可证全文、修改说明、原项目署名与 NOTICE
4 只是"声明式外壳"（配置 URL、iframe 包装、不打包也不修改 CivAtlas）的模组，
   不自动视为 AGPL；其自身许可可另定。一旦打包/修改 CivAtlas，就按 AGPL 发布。
5 CivAtlas 的地图数据/第三方素材：代码许可（AGPL）与数据许可分开声明，
   在拿到明确的数据许可前，不写"数据许可随 CivAtlas 数据来源"这类结论。
6 卸载模组 = 删除模组包/关闭开关，Storybook 本体、官方书与存档完整可用
```

---

## 6. 验收清单（可测）

### 6.1 无模组

```text
□ Storybook 正常启动，所有官方书可进可玩可存读
□ 现有故事节点地图（大地图/小地图）不变
□ 不出现地图窗口；无 CivAtlas 请求；控制台无相关报错
```

### 6.2 装模组（模式 A：bare iframe）

```text
□ CivAtlas 服务已启动时：窗口打开，看到当前配置的世界页面
□ 在 CivAtlas 里切年份/点国家/城市/看编年史（在它自身内）
□ CivAtlas 未启动/映射不到：窗口显示明确错误或"未映射"，主流程不受影响
□ 不向 iframe 广播 Storybook 游戏状态；iframe 不能发游戏 command
```

### 6.3 装模组（模式 B：最小握手）

```text
□ ready/context 握手成功；显示 state.year（或"年份未同步"）
□ setYear → 地图切年；国家/民族/州/城市/编年史刷新
□ selection 只读显示；不改变 Storybook 时间/事实/时钟/线索/存档
□ 未实现握手时不崩：仍按模式 A 显示
```

### 6.4 卸载 / 通用

```text
□ 删除模组或关闭开关后，与"无模组"一致；无残留窗口/进程/端口
□ CivAtlas 停掉：地图窗口显示错误与重试，主流程不受影响
□ 桌面 WebView2 与浏览器都可用（无跨源/存储报错）
□ Storybook 保留 MIT 与 CC-BY-NC-SA 说明；AGPL 仅随模组/外部项目
```

---

## 7. 还需要 CivAtlas 侧确认的问题

```text
1 CivAtlas 仓库、版本、准确许可证（当前已知 AGPL-3.0-only）
2 地图数据的许可 / 第三方素材清单
3 页面是否能被 iframe；有无 X-Frame-Options / CSP frame-ancestors
4 Vite dev/preview 的启动方式、端口、是否固定端口；origin 变化对存储的影响
5 是否愿意新增 ?embed=storybook 最小只读桥（ready/state/selection/error；
   接受 context/setYear）；不新增也能以模式 A 上线
6 embed 模式下是否隐藏编辑/导入等写入口
7 世界如何标识：seed、场景、世界文件、分享链接；映射表由谁维护
8 年份范围、默认年份、切换年份方式
9 国家/民族/州/城市/编年史的数据结构与查询方式（地图内部使用即可）
10 是否依赖 localStorage/IndexedDB/cookies/ES module/HMR
11 打包构建产物时的 AGPL 合规方式（源码、NOTICE、修改说明）
```

---

## 8. 分工建议

```text
CivAtlas 侧：
  · 给出可 iframe 的只读页面与 embed 模式（第一版增强项；可不做）
  · 若做 embed：实现 ?embed=storybook 的 ready/state/selection/error +
    接受 context/setYear
  · 不负责 Storybook 状态/存档；不把 selection 写回酒馆

Storybook 侧（我们）：
  · 通用窗口契约（27）与可选窗口机制
  · 地图窗口（bare iframe 优先；协议桥为可选）
  · 只读上下文与兜底文案；世界映射表由模组提供
  · 保持现有内置地图、官方书不受影响

地图模组（独立包）：
  · 声明窗口、CivAtlas URL、contentId → world 映射表、trust/sandbox
  · 仅当打包/修改 CivAtlas 时按 AGPL-3.0-only 发布；否则许可另定
```
