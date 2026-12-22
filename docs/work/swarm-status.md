# 多代理状态（主代理维护，最后更新 2026-12-22）

规则：每个代理独占一组文件；**禁止两个代理同时编辑同一个文件**；需要别人文件里的改动，写进本文「接口请求」，由主代理在合并时处理。代理只 `git add` 自己的文件，不 push；主代理合并验收后统一推送。

## 当前在跑 / 排队

| 代理 | 任务 | 独占文件（可写） | 只读依赖 | 状态 | 报告要点 |
|---|---|---|---|---|---|
| E · 武器 / 敌人 / Boss 内容 + AI 框架 | 8 武器 / 12 敌人 / 3 Boss；选招权重 / 距离条件 / 连招链数据化 | 新 `data/bestiary.json`、`src/adventure/ai.mjs`、`tests/ai.test.mjs`；可改 `src/adventure/enemy.mjs`、`src/adventure/weapon.mjs`、`data/demo-v1.json` 的 `moves` 块、`data/moves.json`、`tools/check-v1.mjs` | `moves.mjs` `veil.mjs` `contact.mjs` `game.mjs` | 排队（本轮启动） | 新表字段、AI 框架接口、未跑的检查 |
| F · 24 房间内容 | 主线 8 间保留，新增 16 间支线 / 试炼房，编辑器产出 | 新 `data/rooms-ext.json` 或直接改 `data/rooms.json` + `src/adventure/room-format.mjs` 的 `DEFAULT_ROOMS`（两者必须一致）、`tests/rooms.test.mjs`、`tests/fixtures/gates.golden.json`、`docs/tide-atlas.md` | `route.mjs` `editor.mjs` `check-adventure.mjs` | 排队（本轮启动） | 房间清单、门图 BFS 无死区、golden 基线变化说明 |
| 主代理 | 合并、验收、文档、提交推送 | `docs/work/*`、`README.md`、各页面 html 导航、`tests/*` 合并修正 | 全部 | 🔄 | 见 acceptance.md |

## 已完成（P1，2026-12-22）

| 代理 / 来源 | 任务 | 提交 | 验收 |
|---|---|---|---|
| 代理 D | 装备 / 物品 / 经济数据表 | 393d15c | 11 项测试；`validateItems` 接入 check-adventure |
| 代理 A | 战斗数据驱动 `moves.mjs` | 3669382 | 8 项测试；基线录制逐字节一致；迁移前后既有测试全过 |
| 代理 C | 关卡格式 `room-format.mjs` + `editor.html` | 0b9627c | 16 项测试；160 个门状态不变；导出与 rooms.json 逐字节一致 |
| 代理 B | 动画框架 `anim.mjs` + `anim-preview.html` | b7f2f03 | 11 项测试；`poses.mjs` 改走 `sample()`，`drawHero` 签名不变 |
| 主代理 | 经济接线（掉落 / 死亡掉落点 / 回收 / 袋子持久化 / 配装间余烬） | be193d3 | 199 全过；headless Chrome 6 项通过（击杀 → +余烬；死亡 → 掉原地；走回回收） |
| 主代理 | 导航登记编辑器、潮汐文档校正 | 38112f2 | — |

## 接口请求（等主代理处理）

（空。以下为已处理的记录）

- ✅ B → 主代理：`poses.mjs` 已直接 import `anim.sample()`，`weapon.mjs` 的 `drawHero` 无需改动。
- ✅ A → 主代理：招式数值在 `demo-v1.json` 的 `moves` 块，`data/moves.json` 为镜像，`check-v1` 校验三处一致。
- ✅ D → 主代理：`main.mjs` boot 已 `applyItems`；掉落挂在 `reward` 事件上（`game.mjs` 未改）。
- ✅ C → 主代理：`editor.html` 已登记到冒险 / 试炼 / 手札三页导航与 README。
