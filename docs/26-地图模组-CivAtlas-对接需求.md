# 26 地图模组（CivAtlas）对接：现状回答与第一版需求

- 日期：2026-12-23
- 对象：外部地图 AI / CivAtlas 工程侧 ↔ Storybook（文字酒馆）工程侧
- 状态：需求与协议草案，未实现
- 相关：[23-窗口与数据包.md](23-窗口与数据包.md)、[10-资源包机制.md](10-资源包机制.md)、[25-全局UI皮肤规范.md](25-全局UI皮肤规范.md)

---

## 0. 结论先说

```text
酒馆本体 = Storybook（MIT 代码；故事内容另按 CC-BY-NC-SA 4.0）
地图是独立可选模组；CivAtlas 通过 iframe / 本地 HTTP 服务外接
核心不依赖 CivAtlas、不复制 AGPL 代码、不内嵌其数据模型
第一版只读：能看、能切年份、能选国家/城市看详情；不写历史、不写地形、不写世界
```

---

## 1. 对方三个问题的直接回答

### 1.1 酒馆现在用什么插件机制？

**目前没有通用第三方插件加载器。** 现状只有两类：

```text
玩法包 / 活动包（PACK_CATALOG）
  - activity.lockpick、activity.cook 等，静态注册
  - 设置里可以开关；content 可以声明 packs.requires / suggests
  - 只影响内容可用性，不能注入窗口、UI 或代码

窗口
  - window-registry.mjs 静态注册（id/title/icon/defaultRect/kind/src…）
  - kind: 'panel'（同页面 DOM）或 'embed'（iframe）
  - 没有"运行时安装/卸载一个 UI 模块"的机制
```

所以如果要"不装地图模组也能玩、装了才完整、卸载不破坏本体"，需要在酒馆侧补一个**极薄的声明式可选模块机制**：读取可选的模块描述文件（窗口 + iframe 地址 + 协议版本），不存在就不创建窗口。核心只认识"外部地图窗口"这个通用概念，不认识 CivAtlas。**这个机制还没做，是本次合作中酒馆侧的工作项。**

### 1.2 能不能放独立面板？

**能。** 已有 `kind: 'embed'` 的 iframe 窗口：

```text
注册：{ id, title, icon, defaultRect, defaultVisible, kind:'embed', src, z }
效果：独立窗口、可拖动/缩放/最小化、默认隐藏，可从左上角 ◎ 定位或右上「窗口」打开
文件：hosts/web/public/apps/<id>/... 由 /apps/* 静态服务提供
```

示例：`apps/demo/index.html`（iframe + postMessage），以及现有合成台 `apps/synthesis/`。

限制：

```text
iframe sandbox 默认是 allow-scripts（不透明源）
  可用于纯前端应用 + postMessage；
  但 localStorage / IndexedDB / ES module / 直接 fetch 本机 API 可能受限。
所以"直接嵌入 CivAtlas 自己的页面"需要确认它能接受这种 sandbox，或调整 iframe 的 sandbox 策略。
```

### 1.3 本地页面用 iframe 还是服务接口？

**两者都可以，但职责不同：**

```text
iframe / WebView：负责"显示地图界面"
服务接口（本地 HTTP）：负责"拿地图数据 / 切换年份 / 查询详情"（如需程序化访问）

当前已有的 iframe 桥（storybook 通用 embed）：
  宿主 → iframe：{ type:'state', ... }（游戏状态快照）
  iframe → 宿主：{ type:'ready' }、{ type:'command', command }（交给游戏引擎）
  这个桥是给"玩法应用"用的，不是地图协议；不能直接拿来做 CivAtlas 协议。

当前没有：
  · 通用的地图上下文接口（world/year/selection/chronicle）
  · Storybook 对外的 CORS 代理
  · 国家/民族/州/城市的数据模型
  · CivAtlas 的任何集成代码
```

**推荐的第一版形态：**

```text
Storybook 本地服务（127.0.0.1，MIT）
  └─ 可选地图模组（独立目录/包，可整体不装；装 CivAtlas 时按 AGPL-3.0 发布）
       ├─ 一个 iframe 窗口（"世界地图"）
       └─ 一个只读的地图协议适配层（声明式配置 + 少量胶水代码）
CivAtlas：独立本地服务 / 独立页面（AGPL-3.0，自己的进程与许可）
```

**不建议**把 CivAtlas 源码或它的数据模型复制进 Storybook 的 MIT 核心，也不建议让核心启动时硬依赖 CivAtlas。

---

## 2. 职责边界（修订版）

### 2.1 Storybook 本体（MIT 代码）

```text
负责：
  · 通用地图接口：只定义"宿主可以提供什么、可以收到什么"
      contentId / contentTitle / locale / theme
      calendar（可选，当前官方书没有年份）
      selection（可选，只读回显）
      chronicle（可选，只读事件上下文；第一版可为空）
  · 空状态 / 文字兜底：没有模组、服务未启动、世界无地图时给出说明
  · 可选窗口的声明式挂载（本次要补的薄机制）
  · 当前故事的标识与时间投影（day/phase/tick；年份是可选的）

不负责：
  · 国家、民族、州、城市、年份、编年史的数据与存储
  · 地图绘制、历史地理数据、CivAtlas 协议实现
  · 把地图选择写回世界/历史/地形
```

重要事实：**Storybook 现有的"大地图 / 小地图"是故事节点与地点坐标图，不是世界历史地图。** 它们属于官方世界现有功能，不应被 CivAtlas 覆盖或替换；CivAtlas 应是一个**新增的可选「世界地图」窗口**，缺省时原地图完全不受影响。

另外：当前 Storybook 的世界时间是 `day / phase / tick`，**没有公历年份**。第一版不要把"同步年份"做成核心的硬性前提：

```text
· 如果世界提供了 calendar，{ year, label? } 会随上下文发给地图模组
· 官方书目前没有 calendar → 上下文里 calendar = null
· 地图模组可以自行显示/选择自己的年份，并明确标注"年份未与酒馆同步"
· "切年份刷新信息"是 CivAtlas 自身能力；除非以后世界书提供年份映射，否则不回写酒馆时间
```

### 2.2 地图模组（可选、独立发布）

```text
负责：
  · 自己的窗口声明、页面（内嵌在 iframe）或启动参数
  · 连接 CivAtlas：加载世界、显示地图、切换年份、显示国家/民族/州/城市/编年史
  · 把 Storybook 的 contentId/contentTitle 映射到 CivAtlas 的 worldId
  · 把当前年份/选择以只读事件回传（可选）
  · CivAtlas 不可用时的错误与重试界面

不负责：
  · 修改 Storybook 的游戏状态、时间、存档
  · 进入 Storybook 的 MIT 源文件；不 import 进内核
```

### 2.3 CivAtlas（AGPL-3.0，外部项目）

```text
负责：
  · 世界、年份、国家、民族、州、城市、编年史等数据与地图交互
  · 自己的许可证与网络服务义务（AGPL 第 13 条等）
  · 保持独立进程/独立许可边界
```

---

## 3. 必须做/可以以后做

### 第一版必做（只读）

```text
1 打开一个「世界地图」可选窗口（iframe）
2 显示当前世界（至少 contentId/title 的映射或明确说明）
3 显示 CivAtlas 的当前年份；能切换年份并刷新国家/民族/州/城市/编年史
4 点选国家/城市能看到详情
5 模组不可用/未装/无地图时：文字兜底，核心流程不受影响
6 可选回传 selection（只读展示/记日志），不写游戏状态
7 完整许可声明与源码对应
```

### 明确不做（第一版）

```text
✗ 修改世界历史、编年史、地形、人口、政治
✗ 把地图年份写进游戏时间或存档
✗ 从地图写入 Storybook 的事实/时钟/线索/任务
✗ 让 Storybook 核心直接依赖 CivAtlas API 或数据库
✗ 复制 CivAtlas 代码或数据进 MIT 目录
✗ 替换现有的故事节点地图（大地图/小地图）
```

### 可以以后做

```text
· 双向同步：玩家在 Storybook 世界书里选中的国家/城市 → 地图聚焦（需要世界书先有国家/城市标识）
· 世界书提供 calendar / chronicle，事件按年出现在地图上下文
· 地图选择只读回显到 Storybook 记录栏
· 多地图提供者（不只 CivAtlas）
```

---

## 4. 第一版协议草案（与 CivAtlas 解耦）

### 4.1 窗口与传输

```text
窗口：新增可选窗口（建议 id: 'atlas'，标题「世界地图」）
来源：模块声明的 iframe src，或 Storybook 适配页（取决于 CivAtlas 是否支持跨源 iframe / postMessage）
传输：window.postMessage（iframe）或 WebView2 web message；不共享 DOM，不共享 JS 上下文
协议名：storybook-map/1（版本号写死在封包中）
```

关于 iframe 跨源的真实限制，需 CivAtlas 侧确认：

```text
· 页面是否允许被 iframe（X-Frame-Options / CSP frame-ancestors）
· 页面是否能在 sandbox 中运行（是否依赖 localStorage/IndexedDB/cookies/ES module）
· 是否可接受真实 origin sandbox（allow-same-origin），或愿意提供一个 postMessage 适配入口
· CivAtlas 本地服务的端口、启动方式、认证与 CORS 设置
```

**如果 CivAtlas 页面不能直接 iframe**：走备选方案——由 Storybook 提供同源适配页，适配页通过 CivAtlas 的本地 HTTP API 取数；或退化为"在新窗口打开地图"的按钮，不影响主流程。

### 4.2 封包形状

```json
{
  "protocol": "storybook-map/1",
  "type": "context",
  "id": "可选：请求/响应配对 id",
  "payload": {}
}
```

宿主（Storybook）→ 地图：

```text
ready/init 不要求；地图加载完发 ready，宿主回发 context
type: 'context'
payload: {
  contentId, contentTitle,
  locale: 'zh-CN',
  theme: { skin?: string, accent?: string },        // 可选，地图可忽略
  calendar: { year?: number, label?: string } | null, // 官方书目前为 null
  selection: { kind, id, name } | null,             // 第一版一般为 null
  chronicle: [{ year?: number, title, text, tags?: string[] }] | null // 第一版可空
}

type: 'setYear'   payload: { year }                // 可选：宿主主动要求地图跳到某年
type: 'select'    payload: { kind, id, name }      // 可选：宿主选中的国家/城市（以后做）
type: 'visibility' payload: { visible }            // 可选
```

地图 → 宿主：

```text
type: 'ready'        // 页面就绪，可接收 context
type: 'state'        payload: { world?: {id,title}, year?: number|null, selection?: ..., layers?: ... }
type: 'selection'    payload: { kind:'country'|'city'|'ethnicity'|'state', id, name, year?, detail? }
type: 'error'        payload: { code, message, retryable? }
```

协议规则：

```text
· 未知 type/payload 字段必须被忽略（向前兼容）
· 带 id 的消息必须原 id 回应
· 地图模组永远不写 Storybook 状态；selection 只用于只读展示/日志
· 封包只发协议字段，不发密钥、不整包发送完整故事记录
· 地图数据（国家列表/编年史）由地图内部向 CivAtlas 获取，不必经 Storybook 转发
```

### 4.3 模组描述（Storybook 侧要新增的薄机制）

```json
{
  "id": "atlas",
  "title": "世界地图",
  "protocol": "storybook-map/1",
  "window": {
    "defaultRect": { "x": 700, "y": 120, "w": 900, "h": 620 },
    "defaultVisible": false,
    "src": "http://127.0.0.1:<civatlas-port>/…"
  }
}
```

- 没有该描述文件 / 模组被禁用 / 页面加载失败：不建立窗口，不影响游戏；若界面有入口则显示文字兜底。
- 核心只认识 `storybook-map/1` 协议与描述文件，不 import 模组代码。

---

## 5. 许可边界（保持酒馆 MIT）

```text
酒馆本体（Storybook 代码）        MIT
酒馆故事内容                       CC-BY-NC-SA 4.0（LICENSE-CONTENT）
地图模组（若打包/修改 CivAtlas）   AGPL-3.0（含源码、协议、修改说明、署名与 NOTICE）
CivAtlas 本体                      按其 AGPL-3.0 条款独立发布
```

硬约束：

```text
1 MIT 目录里不出现 CivAtlas 的 AGPL 源码、不直接 import 它的代码
2 许可边界落在进程/iframe/HTTP，而不是"同一页面里复制一段"
3 模组单独成包，携带 AGPL LICENSE、源码链接、修改说明、原项目署名
4 卸载模组 = 删除模组包 / 关闭开关，酒馆本体、官方书与存档完整可用
5 地图数据（历史/地理/编年史）的许可随 CivAtlas 数据来源；不要混入 CC-BY-NC-SA 的故事内容
```

---

## 6. 验收清单（可测）

### 无模组

```text
□ Storybook 正常启动，所有官方书可进可玩可存读
□ 现有故事节点地图（大地图/小地图）不变
□ 不出现地图窗口；若有"世界地图"入口，显示明确文字兜底
□ 控制台无 CivAtlas 相关报错；测试全绿
```

### 装了模组

```text
□ 关闭/默认隐藏时不影响游戏；打开后出现独立地图窗口（iframe）
□ 显示当前世界（contentId/title 或模组声明映射）；显示年份，或明确"年份未同步"
□ 切换年份后：国家/民族/州/城市/编年史刷新
□ 点国家/城市：详情可读；可回传 selection（只读）
□ 地图操作不改变 Storybook 时间、事实、时钟、线索、存档
□ CivAtlas 停掉：地图窗口显示错误与重试，Storybook 主流程不受影响
□ 在桌面壳（WebView2）与浏览器都能用（无跨源/localStorage 错误）
```

### 卸载/禁用

```text
□ 删除模组或关闭开关后，核心与官方书恢复与"无模组"完全相同
□ 无残留窗口、无启动依赖、无未处理异常
```

### 许可

```text
□ 酒馆代码仍为 MIT；内容许可说明不变
□ 模组包含 AGPL-3.0 全文、源码获取方式、修改说明、CivAtlas 署名
□ 酒馆 MIT 源码不包含 AGPL 代码
```

---

## 7. 还需要 CivAtlas 侧确认的问题

```text
1 CivAtlas 的仓库地址、版本、准确许可证与数据许可
2 是否提供稳定的本地 HTTP API？如何启动？端口/认证/CORS？
3 页面能否被 iframe？能否加 postMessage 桥或 URL 参数（world/year）？
4 世界 ID 如何确定？与 Storybook 的 contentId 如何对应（谁维护映射表）？
5 年份范围、默认年份、切换年份的接口/URL 方案
6 国家/民族/州/城市/编年史的数据结构与只读查询方式
7 是否依赖 localStorage / IndexedDB / cookies（影响 iframe sandbox）
8 是否有部署包/服务命令；未启动时如何报错与重试
9 如果要打包：AGPL 源码与 NOTICE 的随包方式
10 "编年史"的归属：是 CivAtlas 自带，还是需要 Storybook 提供事件？
```

---

## 8. 分工建议

```text
CivAtlas 侧（对方 AI）：
  给出 API/iframe/许可情况；最好能提供一个可 iframe 的只读地图页面
  最好实现 storybook-map/1 最小握手：ready / context / selection / error

Storybook 侧（我们）：
  加"可选的声明式外部窗口"薄机制（没有模组就不创建）
  实现 storybook-map/1 宿主端（context 广播、selection 只读展示、兜底文案）
  世界书增加可选的 calendar 字段（以后；当前官方书无年份）
  现有大地图/小地图保持不动

验收前不做：
  不写回世界；不把 CivAtlas 做成核心依赖；不替换内置地图
```
