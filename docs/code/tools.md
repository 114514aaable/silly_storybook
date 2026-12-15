# 代码作用清单 · 工具 tools

> 自动生成：`node tools/gen-code-map.mjs`。删导出前先看这里；`tests/code-map.test.mjs` 会校验清单里的导出仍然存在。

## tools/gen-code-map.mjs

用途：生成代码作用清单：每个模块组输出一份 docs/code/<group>.md。 / node tools/gen-code-map.mjs / 清单列出：每个源码文件的用途（文件头注释）与导出符号。

导出：（无）

## tools/render-map.mjs

用途：把 world.json 画成一张 SVG 地图（离线工具，不进运行时）。 / node tools/render-map.mjs worlds/borderland/world.json out.html

导出：（无）
