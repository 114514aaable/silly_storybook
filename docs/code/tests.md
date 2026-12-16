# 代码作用清单 · 测试 tests

> 自动生成：`node tools/gen-code-map.mjs`。删导出前先看这里；`tests/code-map.test.mjs` 会校验清单里的导出仍然存在。

## tests/activity-wiring.test.mjs

导出：（无）

## tests/activity.test.mjs

导出：（无）

## tests/character.test.mjs

导出：（无）

## tests/code-map.test.mjs

导出：（无）

## tests/codex.test.mjs

导出：（无）

## tests/context-memory.test.mjs

导出：（无）

## tests/contracts.test.mjs

导出：（无）

## tests/entities.test.mjs

导出：（无）

## tests/feedback.test.mjs

用途：------------------------------------------------------- 内容校验（装载期）

导出：（无）

## tests/graph.test.mjs

导出：（无）

## tests/helpers.mjs

用途：测试辅助：统一走 bootstrap 装配，统一发 StoryCommand。 / 测试不直接 import 节点文件，避免绕过装载校验。

导出：WIRED, act, choose, command, createRuntime, newRepository, repeatUntil, startStory, tryChoose

## tests/idle-merge.test.mjs

导出：（无）

## tests/improv.test.mjs

导出：（无）

## tests/input-grammar.test.mjs

导出：（无）

## tests/interior.test.mjs

导出：（无）

## tests/kernel.test.mjs

用途：------------------------------------------------------------- bootstrap

导出：（无）

## tests/llm/eval-improv.mjs

用途：自由输入 → 观察者 → 校验 的端到端测试。 / OBSERVER_LLM_KEY=... node tests/llm/eval-improv.mjs

导出：（无）

## tests/llm/eval-memory.mjs

用途：记忆探针：全量 / 遗忘 / 遗忘+摘要，三种策略下模型还能不能记住早期的关键事实。 / OBSERVER_LLM_KEY=... node tests/llm/eval-memory.mjs

导出：（无）

## tests/llm/eval-observer.mjs

用途：观察者 A/B/C：原始数字 / 预计算档位 / 档位 + 明确规则。 / OBSERVER_LLM_KEY=... node tests/llm/eval-observer.mjs

导出：（无）

## tests/llm/eval-outcome.mjs

用途：观察者结局测试：真 LLM 产出 outcome + effects，再用引擎校验。 / OBSERVER_LLM_KEY=... node tests/llm/eval-outcome.mjs

导出：（无）

## tests/menu.test.mjs

导出：（无）

## tests/modules.test.mjs

导出：（无）

## tests/observer.test.mjs

导出：（无）

## tests/positions.test.mjs

导出：（无）

## tests/runtime.test.mjs

用途：------------------------------------------------------------------- 骰子

导出：（无）

## tests/scene.test.mjs

导出：（无）

## tests/templates.test.mjs

导出：（无）

## tests/timekeeper.test.mjs

导出：（无）

## tests/ui-sanity.test.mjs

导出：（无）

## tests/values.test.mjs

导出：（无）

## tests/web.test.mjs

导出：（无）

## tests/window-registry.test.mjs

导出：（无）

## tests/windows.test.mjs

导出：（无）

## tests/world-map.test.mjs

导出：（无）
