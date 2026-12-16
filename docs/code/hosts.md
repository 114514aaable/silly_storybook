# 代码作用清单 · 宿主 hosts

> 自动生成：`node tools/gen-code-map.mjs`。删导出前先看这里；`tests/code-map.test.mjs` 会校验清单里的导出仍然存在。

## hosts/cli/main.mjs

用途：Storybook CLI 适配器（docs/07 模式 5）。 / 它只做三件事：把输入解析成 StoryCommand、把 Outcome/DialogueView 念出来、 / 把存档交给 repository。没有规则、没有状态写入、没有 AI。

导出：main, parseArgs, runDemo

## hosts/cli/render.mjs

用途：CLI 渲染：把 DialogueView / Outcome / Journal 念出来。 / 借 docs/07 模式 4：宿主只吃投影（view / outcome），不回查运行时状态。 / 所以这里没有 state 参数，也没有任何规则判断。

导出：renderChoices, renderClockBar, renderClues, renderFeedback, renderHeader, renderJournal, renderSaveList, renderScene, renderStatus

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/_locales/zh_CN/messages.json

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/_locales/zh_TW/messages.json

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/_metadata/verified_contents.json

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/background.js-96c9fe96.js

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/chrome-runtime-promise-71a4e0c4.css

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/chrome-runtime-promise-fcd5d99a.js

导出：J, _, i, s

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/content-292a538b.css

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/content.css

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/content.js-c1c147bd.js

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/content.js-loader-58705284.js

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/index-7b1b919b.js

导出：u, v, x

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/modulepreload-polyfill-2ad73d06.js

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/options-5397978f.css

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/options.html-00931483.js

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/popup-261c28b8.css

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/popup.html-c5ecd74b.js

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/runtime-dom.esm-bundler-65457635.js

导出：A, B, F, a, b, c, d, e, f, g, h, i, j, k, l, m, n, o, p, q, r, s, t, u, v, w, x, y, z

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/stat-b988e0dc.js

导出：G, I, a, b, c, d, e, g, i, s

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/tool-aa30449a.js

导出：a, b, c, d, e, f, g, h, i, j, o, p, r, s, t

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/util-2d803e2a.js

导出：A, B, C, D, E, F, G, H, I, J, K, L, M, N, O, P, Q, R, S, T, U, V, X, a, b, c, d, e, f, g, h, i, j, k, l, m, n, o, p, q, r, s, t, u, v, w, x, y, z

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/xl-images-611f39f0.js

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/assets/xl-images-998ea1e9.css

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/manifest.json

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/options.html

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/popup.html

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/service-worker-loader.js

导出：（无）

## hosts/desktop/.edge-profile/Default/Extensions/ncennffkjdiamlpmcbajkmaiiiddgioo/3.52.5_0/xl-images.html

导出：（无）

## hosts/desktop/.edge-profile/Default/IntentRerankConfig.json

导出：（无）

## hosts/desktop/.edge-profile/Default/arbitration_service_config.json

导出：（无）

## hosts/desktop/.edge-profile/component_crx_cache/metadata.json

导出：（无）

## hosts/desktop/.edge-profile/extensions_crx_cache/metadata.json

导出：（无）

## hosts/desktop/window.json

导出：（无）

## hosts/file-save-repository.mjs

用途：文件存档仓库 —— 两个宿主（CLI / Web）共用的 adapter 实现。 / 借 docs/07 模式 8：runtime 不认识 fs；这里实现 PersistencePort 的文件版。 / 一个存档写两份：

导出：FileSaveRepository

## hosts/web/public/app.js

导出：（无）

## hosts/web/public/apps/demo/index.html

导出：（无）

## hosts/web/public/index.html

导出：（无）

## hosts/web/public/preview.html

导出：（无）

## hosts/web/public/style.css

导出：（无）

## hosts/web/public/window-registry.mjs

用途：窗口注册表：加一个窗口 = defineWindow 一次。 / 定义里只有"框"的信息（id/标题/图标/默认位置/默认可见）； / 内容是另一回事，由各自的模块负责填。

导出：buildWindowRegistry, builtinWindows, defineWindow

## hosts/web/public/windows-core.mjs

用途：默认摆位直接来自注册表。

导出：REGISTRY, WINDOW_ICONS, WINDOW_IDS, WINDOW_TITLES, WINDOW_VERSION, WORLD, clampCamera, clampWindows, cloneWindows, defaultWindows, moveWindow, normalizeWindows, overviewCamera, placeWindow, raiseWindow, resizeWindow, toggleMin, toggleVis, worldBounds, zoomAt

## hosts/web/server.mjs

用途：Web 宿主：零依赖 HTTP 适配器（docs/07 模式 5）。 / 两层： / App（本文件）—— 书架（故事书）/ 选书 / 存档 / 设置 / 退出，决定"在哪本书里"

导出：WINDOW_PRESETS, appPayload, createApp, createServer, startStory

## hosts/web/settings.json

导出：（无）

## hosts/web/snapshot.mjs

用途：静态预览：把一份真实的 DialogueView + theme 内联进 index.html。 / 用途：没有服务也能截图对比布局（像素级验收），不参与正常游玩。 / node storybook/hosts/web/snapshot.mjs

导出：（无）

## hosts/web/theme.mjs

用途：界面的"长相"数据：地点色调、NPC 颜色、图标字形。 / 属于宿主层（表现），不进 canon / contracts： / canon 只说"有什么"，这里决定"长什么样"。

导出：ACTION_GLYPHS, buildTheme
