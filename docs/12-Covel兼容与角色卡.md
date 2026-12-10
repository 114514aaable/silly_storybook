# 12 Covel 兼容与角色卡

- 日期：2026-12-10
- 状态：角色卡导入已落地；世界包导入待做
- 参考：Covel（`ackness/covel`，MIT）· SillyTavern 角色卡 V2

---

## 0. 为什么是 Covel

它已经把"世界包 / 插件包 / 主题包"三层跑通了，我们不必重新发明：

```text
Covel 世界包        world.yaml + WORLD.md + data/ + characters/ + media/
Covel 插件包        角色/玩法/判定/任务/背包/好感
Covel 主题包        外观，可导入导出
```

我们的目标不是取代它，是**能读它的世界包、能和它交换角色卡**。

---

## 1. 映射表（我们的 ↔ Covel）

| 我们 | Covel | 状态 |
|---|---|---|
| `canon` 设定 | `WORLD.md`（含 narrator-only 段） | 待做 |
| `canon.locations` | `data/dimensions.yaml` 的 geography 维度 | 待做 |
| `canon.npcs` + 角色卡 | `characters/characters.json` + `characterSchema` | **角色卡已做** |
| `canon.clocks` | dimensions（numeric schema + updateRule） | 待做 |
| `canon.clues` | `data/lorebook.yaml`（selective 条目） | 待做 |
| `content.nodes` | 无对应（Covel 是 AI 即兴） | 我们独有 |
| `SaveMeta` / 存档 | session / checkpoint / branch | 语义不同，不映射 |
| `assets.json` | `media/scenes/` + `media/portraits/` + presence | 待做 |
| 材质包 | theme pack | 待做 |
| 生图 | 社区插件走 `ctx.images` | 不内置，留接口 |

**关键差异**：Covel 的世界没有"节点"，叙事由 AI 按维度和设定即兴推进；我们的是确定性节点 + 判定。所以世界包导入的结果是 **canon + 角色卡 + 素材 + 待补的节点**，不是开箱即玩。

---

## 2. 角色卡（已实现）

```text
contracts/character.mjs     角色卡契约（ST 核心字段 + role: npc/player/companion）
interop/sillytavern.mjs     导入 V2 / V1 / PNG(tEXt chara|ccv3)
content/tavern/characters/  老板、灰袍客人（V2 示例卡）
tests/character.test.mjs    9 个用例
```

用法：

```js
import { loadCharacterCard } from './interop/sillytavern.mjs';

const card = loadCharacterCard(pngBuffer);      // 或 JSON 对象 / JSON 字符串
// { id, name, role, description, greeting, tags, source: 'sillytavern', … }
```

约定：

- `id` 优先用调用方给的；否则英文名转 slug，中文名用名字哈希（`card-xxxxxxxx`），保证稳定不撞车；
- 只读 ST 的字段，不执行其中的脚本/扩展；
- `extensions` 不在契约里，原样保留但不解析。

---

## 3. 世界包导入（下一步）

需要先解决 YAML：Covel 的 `world.yaml` / `dimensions.yaml` 是 YAML，我们零依赖。

```text
interop/yaml.mjs            最小 YAML 子集（映射/序列/标量/块文本/flow）
interop/covel/world.mjs     读世界包目录 → { meta, lore, characters, dimensions, media }
interop/covel/map.mjs       映射成我们的 canon + cards + assets（nodes 留空并报 TODO）
```

映射规则（草案）：

```text
world.yaml.name/summary/version/author/license  → StoryMeta
WORLD.md                                        → canon.lore（narrator-only 段单独存）
characters/characters.json                      → characterCard[]
data/dimensions.yaml  numeric/clock schema      → canon.clocks
media/scenes/* + scenes.registry.json           → assets.json（scene.<id>）
media/portraits/* + presence.json               → assets.json（portrait.<id>）
plugins                                         → 只记录，不执行
```

---

## 4. 生图

Covel 的原则我们照抄：**缺模型就跳过，已有素材照常显示**。

```text
AssetProvider（我们）
├─ resolve(id, contentId) → 文件 URL / 占位块
└─ 可选：外部命令生成（用户自己配），失败回退占位
```

不在核心里接任何模型 SDK。

---

## 5. 许可

- Covel 是 MIT：可以借鉴代码，但**必须署名**，并在文件头注明来源；
- SillyTavern 角色卡格式是事实标准，字段名照抄不涉及许可；
- RP-Hub 是 CC BY-NC：只学设计，不复制代码，避免污染商业发行。
