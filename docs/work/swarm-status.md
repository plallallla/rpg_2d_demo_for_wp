# 多代理状态（主代理维护，最后更新 2026-12-22）

规则：每个代理独占一组文件；**禁止两个代理同时编辑同一个文件**；需要别人文件里的改动，写进本文「接口请求」，由主代理在合并时处理。代理只 `git add` 自己的文件，不 push；主代理合并验收后统一推送。

## 当前在跑 / 排队

| 代理 | 任务 | 独占文件（可写） | 只读依赖 | 状态 | 报告要点 |
|---|---|---|---|---|---|
| A · 战斗数据驱动 | `enemy.MOVES` 与 `weapon.WPN` 迁出为数据表 + 行为种类；签名不变 | 新 `data/moves.json`、`src/adventure/moves.mjs`、`tests/moves.test.mjs`；可改 `src/adventure/enemy.mjs`、`src/adventure/weapon.mjs`、`tools/check-v1.mjs`（加校验） | `game.mjs` `contact.mjs` `veil.mjs` | 🔄 运行中 | 迁移前后 150 测试全过；招式表字段；未跑的检查 |
| B · 动画框架 | 骨骼关键帧 + flipbook 统一采样器，主角片段库 | 新 `src/adventure/anim.mjs`、`tests/anim.test.mjs`；可改 `src/adventure/poses.mjs`、`src/adventure/art.mjs` | `weapon.mjs`（只读 drawHero 的用法） | 🔄 运行中 | 采样 API、片段清单、与现姿势的对应表 |
| C · 关卡格式 + 编辑器 | 房间 / 平台 / 锚点数据外置；浏览器编辑器 | 新 `data/rooms.json`、`src/adventure/room-format.mjs`、`editor.html`、`src/adventure/editor.mjs`、`tests/rooms.test.mjs`；可改 `src/adventure/route.mjs`、`tools/check-adventure.mjs` | `game.mjs` `field-data.mjs` | 🔄 运行中 | rooms.json 格式、编辑器用法、基线 cmp |
| D · 装备 / 物品 / 经济 | 18 槽位、≥60 物品、≥6 build，表驱动 | 新 `data/items.json`、`src/adventure/items.mjs`、`tests/items.test.mjs`；可改 `src/adventure/wardrobe.mjs` | `save.mjs` | 🔄 运行中 | 槽位 / 物品 / 预设 / 经济、页面接线建议 |
| E · 武器 / 敌人 / Boss 内容 | 8 武器 / 12 敌人 / 3 Boss / AI 框架 | 待 A 合并后分配 | A 的 moves 框架 | 排队 | — |
| 主代理 | 合并、验收、文档、提交推送 | `docs/work/*`、`README.md`、各页面 html 导航、`tests/*` 合并修正 | 全部 | 🔄 | 见 acceptance.md |

## 已完成（本阶段）

| 代理 / 来源 | 任务 | 提交 |
|---|---|---|
| 主代理 | 疯狂与侵蚀系统 | 70d72e6 |
| 主代理 | 钟楼试炼接管 | f829aa3 |
| 前任代理 | 存档 / 配装 / 门图检查 | 044fde8 |
| 主代理 | 猎人手札接管 | 04a003e |

## 接口请求（等主代理处理）

- B → 主代理：`anim.mjs` 完成后，由主代理把 `weapon.mjs` 的 `drawHero/stick` 切到 `anim.sample()`（避免与 A 同时改 `weapon.mjs`）。
- A → 主代理：招式数值并入 `demo-v1.json` 的 `moves` 块（页面无需改动），`data/moves.json` 为镜像，由 check-v1 校验一致。
- D → 主代理：`main.mjs` boot 里 `c=applyItems(c, await loadItems())`；经济掉落挂到 `game.mjs` 的 reward 结算（主代理做）。
- C → 主代理：`editor.html` 需要在 `adventure.html` 导航与 README 登记，由主代理处理。
