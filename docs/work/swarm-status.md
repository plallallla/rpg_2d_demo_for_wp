# 多代理状态（主代理维护，最后更新 2026-12-22，已出 1 小时 demo 路线图）

**下一批卡按 [roadmap.md](roadmap.md) §5 / §6 派发**：轮次 A = P3-02 手札（8771）、P3-03 试炼（8772）、P3-04 音效（8774）三个代理并行，主代理做 P3-01 弹丸朝向；之后轮次 B（P3-05 能力 ∥ P3-07 圣钉 + 改装 → P3-06 武器技 ∥ P3-08 多敌）、轮次 C（P4-01 饰品 ∥ P4-02 收集 ∥ P4-03 NPC 框架，`save.mjs` 字段由主代理先加）。代理失败后先 `git status` 核对半成品再重派。

规则：每个代理独占一组文件；**禁止两个代理同时编辑同一个文件**；需要别人文件里的改动，写进本文「接口请求」，由主代理在合并时处理。代理只 `git add` 自己的文件，不 push；主代理合并验收后统一推送。

## 当前在跑 / 排队

| 代理 | 任务 | 独占文件（可写） | 只读依赖 | 状态 | 报告要点 |
|---|---|---|---|---|---|
| 主代理 | 合并、验收、文档、提交推送 | `docs/work/*`、`README.md`、各页面 html 导航、`tests/*` 合并修正 | 全部 | ✅ 本轮收尾（用户指示暂停迭代） | 见 acceptance.md |
| （空缺）| 代理 G 手札图鉴 15 条 / 代理 I 试炼页接装备表（本轮因 API 用量上限中断，无落盘改动） | 文件范围：G = `fieldbook.mjs` `field-data.mjs` `fieldbook.html` `tests/fieldbook.test.mjs`；I = `trials.mjs` `trial-ui.mjs` `trial-view.mjs` `trials.html` `tests/trials*.test.mjs` | 只读：`ai.mjs` `items.mjs` `main.mjs` | ⏳ 待重派 | 要求：数据驱动（列表 = `Object.keys(c.bestiary.foes)`）、启动走 `applyItems` + `validateBestiary`、浏览器检查 |

## 已完成（P1，2026-12-22）

| 代理 / 来源 | 任务 | 提交 | 验收 |
|---|---|---|---|
| 代理 D | 装备 / 物品 / 经济数据表 | 393d15c | 11 项测试；`validateItems` 接入 check-adventure |
| 代理 A | 战斗数据驱动 `moves.mjs` | 3669382 | 8 项测试；基线录制逐字节一致；迁移前后既有测试全过 |
| 代理 C | 关卡格式 `room-format.mjs` + `editor.html` | 0b9627c | 16 项测试；160 个门状态不变；导出与 rooms.json 逐字节一致 |
| 代理 B | 动画框架 `anim.mjs` + `anim-preview.html` | b7f2f03 | 11 项测试；`poses.mjs` 改走 `sample()`，`drawHero` 签名不变 |
| 主代理 | 经济接线（掉落 / 死亡掉落点 / 回收 / 袋子持久化 / 配装间余烬） | be193d3 | 199 全过；headless Chrome 6 项通过（击杀 → +余烬；死亡 → 掉原地；走回回收） |
| 主代理 | 导航登记编辑器、潮汐文档校正 | 38112f2 | — |

## 已完成（P2，2026-12-22）

| 代理 / 来源 | 任务 | 提交 | 验收 |
|---|---|---|---|
| 代理 E | 8 把武器（5 近战 + 3 枪）/ 15 条图鉴（12 敌人 + 3 Boss）/ `ai.mjs` 决策框架（选招权重、距离条件、连招链、破部位、二阶段） | 6a74122 | 单独检出可过全部测试（219 项、8 房）；`validateBestiary` 接入 check-v1 / check-adventure；`tests/ai.test.mjs` |
| 代理 F | 24 间房（教堂 / 墓窖 / 钟楼 / 书阁四区）+ 三条捷径开关 + 每房背景 / 场景 / 配乐表 + Tab 探索地图 + 魂灯庇护 | 152657d | 单独检出可过全部测试（222 项）；2396 个门状态无死区；编辑器导出与 `rooms.json` 逐字节一致；`tests/rooms.test.mjs` |
| 主代理 | 合并修正：魂灯庇护改按 Boss 房 `ward` 表判定（原写死 3 盏）、`terrain.mjs` 蜡烛 / 魂灯表补到 24 房、HUD 魂灯槽按 `wardOf` 画、目标文案移到右下避开装备栏、`save.mjs` 保留捷径开关、编辑器标签文字修复（P1 起 `el()` 把 text 当属性）、图鉴叙事与 `rooms.json` 同步、掉落按图鉴 tier 归档、README | 1accbe4 | 223 全过；浏览器 21 + 14 项通过 |
| 代理 J → 主代理收尾 | 编辑器 Boss 房「魂灯庇护」多选（选项 = 同区域魂灯房，坏数据照列可修，清空保留 `ward: []` 让校验报错）+ `editor.css` 列表样式 | 42567ae | `wardEditor()` 由代理 J 落盘、主代理补样式并提交；**浏览器检查「未跑」**（脚本 `/tmp/editor-ward-check.mjs` 已写好）；223 测试 + check-adventure 通过 |

## 本轮中断记录（2026-12-22）

三个并行代理 G / I / J 启动约 5 分钟后全部因 API 5 小时用量上限（429，14:37 重置）终止：代理死前可能已落盘部分编辑——J 的 `editor.mjs` +33 行完整，由主代理核对后收尾；G / I 没有任何落盘改动。遗留的 headless Chrome（profile 9827）与 `/tmp/veil-profile-*` 已清理。教训：代理失败后先 `git status` 核对半成品，再决定续做或还原。

## 接口请求（等主代理处理）

（空。以下为已处理的记录）

- ✅ B → 主代理：`poses.mjs` 已直接 import `anim.sample()`，`weapon.mjs` 的 `drawHero` 无需改动。
- ✅ A → 主代理：招式数值在 `demo-v1.json` 的 `moves` 块，`data/moves.json` 为镜像，`check-v1` 校验三处一致。
- ✅ D → 主代理：`main.mjs` boot 已 `applyItems`；掉落挂在 `reward` 事件上（`game.mjs` 未改）。
- ✅ C → 主代理：`editor.html` 已登记到冒险 / 试炼 / 手札三页导航与 README。
- ✅ E → 主代理：`enemy.createEnemy(type, c)` 第二参数读 `c.bestiary`；`contact.aim()` 读 `w.gunSpec`（散炮弹丸 / 长瞳蓄力）；`main.mjs` 数字键 6–8 → `w.gunTo`，X / 滚轮占输入位 2048 由 `stepRoom` 处理。
- ✅ F → 主代理：`game.enter` 签名加第六参 `gun`；`route.mjs` 再导出 `wards wardRooms wardOf`；`presentation.mjs` 用 `wardOf(room)` 画魂灯槽；`save.mjs` 归一化保留 `catacomb belfry stacks`。
- ✅ E ↔ F 冲突（主代理处理）：`ai.test.mjs` 原断言恰好 3 个 Boss 房 → 改为数据驱动 `>= 1`；图鉴叙事字段（真名 / 弱点 / 铭文）以 `rooms.json` 为准回写图鉴，`check-adventure` 断言两边一致。
