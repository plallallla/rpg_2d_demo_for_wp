# 开发积压（主代理维护，最后更新 2026-12-22）

**完整路线图（1 小时试玩 demo，P3–P7 共 30 张任务卡）见 [roadmap.md](roadmap.md)。** 下表「P2 剩余 / 新发现」里的每一项都已映射为路线图卡：seer 弹丸 = P3-01，手札图鉴 = P3-02，试炼装备表 = P3-03，break 音效 = P3-04，商店 NPC = P4-03 / P4-04，未登场敌人 = P5-01，书阁 Boss / 第五区 = P5-02。后续 agent 从 roadmap §0 接手。

状态：✅ 已完成并提交 · 🔄 进行中 · ⏳ 待开始 · 🚫 阻塞

## P0 接管与补齐

| 项 | 状态 | 提交 | 说明 |
|---|---|---|---|
| 疯狂与侵蚀（GDD §3）：四阶段、见证、诅咒、镇定、凝视、休息、敌人/Boss 随阶段解锁招式、HUD、存档字段 | ✅ | 70d72e6 | `veil.mjs` / `veil-fx.mjs`，`tests/veil.test.mjs`，浏览器验证清醒 / 窥视 / 沉沦 |
| 钟楼试炼 `trials.html`：无尽波次、三选一强化、计分连击、最佳纪录 | ✅ | f829aa3 | 修复 `choose()` 返回值；`trial-view.mjs` / `trial-ui.mjs`；`tests/trials*.test.mjs` |
| 猎人手札 `fieldbook.html`：进度模拟器、路线图、层高、敌人动作研究 | ✅ | 04a003e | 修 4 处运行时错误；跳跃剖面改为与 `stepMotion` 同序积分；录制支持疯狂阶段；`tests/fieldbook.test.mjs` 19 项 |
| 存档 / 配装 / 门图检查（前任代理遗留） | ✅ | 044fde8 | `save.mjs` `wardrobe.mjs` `tools/check-adventure.mjs` |
| 推送远端 | ✅ | 98c8913 | 2026-12-22 P1 全部提交已到 `origin/main`；推送命令 `git -c http.proxy=http://127.0.0.1:1082 -c http.version=HTTP/1.1 push origin main`（HTTP/2 经代理会断连），不改 git 配置、不 force push |

## P1 框架（已全部合并，2026-12-22）

| 项 | 状态 | 提交 | 说明 |
|---|---|---|---|
| 文档：interfaces / backlog / swarm-status / acceptance | ✅ | 16f14c2 起 | 本文与同目录三份，每次合并后更新 |
| A 战斗数据驱动框架 | ✅ | 3669382 | `moves.mjs` 10 种行为，表在 `c.moves` + `data/moves.json` 镜像；`enemy/weapon` 只改数据来源，签名不变；8 项测试 |
| D 装备 / 物品 / 经济数据表 | ✅ | 393d15c | `data/items.json` 18 槽 / 65 物品 / 7 预设；`items.mjs` 校验、买卖、掉落；13 项测试 |
| C 物理 / 关卡格式 + 浏览器关卡编辑器 | ✅ | 0b9627c | `room-format.mjs` + `data/rooms.json`；`editor.html` 拖拽 / 属性 / 导出；160 个门状态 golden 基线；16 项测试 |
| B 动画 / 骨骼 + flipbook 框架 | ✅ | b7f2f03 | `anim.mjs` 统一采样器，12 个主角片段；`poses.mjs` 接入；预览页 `anim-preview.html`；11 项测试 |
| 经济接线：掉落 / 死亡掉落点 / 回收 / 袋子持久化 | ✅ | be193d3 | `main.mjs` 读 `abyss.bag`；击杀掉余烬 + 40% 专属物品；死亡掉原地、走回回收、二次死亡丢失（GDD §5.1）；配装间显示余烬 |
| 导航登记编辑器 / 潮汐文档校正 | ✅ | 38112f2 | 三页加「关卡编辑器 ↗」，编辑器加「返回冒险」 |

## P2 内容（E / F 已合并，2026-12-22）

| 项 | 状态 | 提交 | 说明 |
|---|---|---|---|
| E · 8 把武器（快刀 / 重剑 / 长枪 / 链刃 / 拳套 + 短铳 / 散炮 / 长瞳）/ 15 条图鉴（12 敌人 + 3 Boss，含精英变体）/ AI 框架 | ✅ | 6a74122 | `data/bestiary.json` + `ai.mjs`（`decide` 先强制规则再加权抽签，随机只走 `e.rng`）；`enemy.mjs` 只剩状态机；12 种招式行为；`check-v1` 校验图鉴与内置缺省 deepEqual |
| F · 24 个房间（教堂 / 墓窖 / 钟楼 / 书阁）+ 三条捷径 + 每房背景 / 场景 / 配乐 + 探索地图 | ✅ | 152657d | `DEFAULT_ROOMS` 与 `rooms.json` deepEqual；2396 个可达门状态无死区；编辑器可列 24 房、新建第 25 房仍合法；Tab 地图 24 节点 |
| 合并修正：魂灯庇护数据化、24 房蜡烛 / 魂灯、HUD 布局、存档捷径开关、编辑器标签修复、图鉴叙事同步、掉落 tier 归档、README | ✅ | 1accbe4 | 见 acceptance.md；223 测试全过，浏览器 21 + 14 项通过 |
| 编辑器 Boss 房「魂灯庇护」(ward) 多选 | ✅ | 42567ae | 选项 = 同区域魂灯房；坏数据照列可修；清空保留 `ward: []` 让校验报错。**浏览器检查「未跑」**（`/tmp/editor-ward-check.mjs` 已写好，下次先跑） |

## P2 剩余 / 新发现（按优先级）

| 项 | 状态 | 负责人 / 文件 | 说明 |
|---|---|---|---|
| 图鉴页与手札只列 4 种敌人 | ⏳ 代理 G 因 API 限额中断，无落盘改动，待重派 | `fieldbook.mjs` `FOES`（写死 `hound guard seer boss`）、`field-data.mjs`、`fieldbook.html`、`tests/fieldbook.test.mjs` | 扩到 15 条图鉴（`c.bestiary` 顺序），卡片 / 招式表 / 录制按图鉴取；需要看 15 张卡片的手札布局 |
| 商店 NPC 盲眼修女（余烬消耗点） | ⏳ | 待分配 | `items.shopStock / buy` 已就位；需要 NPC 绘制、交互 F、面板；弹药 / 镇定剂 / 防具作为消耗点；放在存档房（1 3 4 9 10 13 15 18 22）之一 |
| 试炼页接装备表（`applyItems`）与可选经济 | ⏳ 代理 I 因 API 限额中断，无落盘改动，待重派 | `trial-ui.mjs:133` 启动、`trials.mjs`、`trial-view.mjs`、`trials.html`、`tests/trials*.test.mjs` | `trials.html` 目前用原始 `demo-v1.json` 的 build 表；接 `items.json` + `bestiary.json` 后与冒险一致（照 `main.mjs:235-239`），开始界面加配装下拉 |
| 11 种新敌人 + 3 Boss 二阶段的图集帧 | ⏳ | 用户（美术）/ `art.mjs` 裁切表 | 目前全部是 `enemy.mjs` 矢量绘制，接口 `drawEnemy(ctx,w,art)` 不变 |
| 三把枪的受击反馈配色 | ⏳ | `feedback.mjs` | 目前只按三类近战配色，枪械命中 / 枪反沿用短铳配色 |
| `break`（破部位）事件没有专属音效 | ⏳ | `main.mjs` 事件 → `soundbank.play` | `forge-echo.py` 生成一个新 id 即可 |
| 先知（seer）/ 骑士回声刃弹丸固定向右飞 | ⏳ 根因已定位 | `data/demo-v1.json` moves 块 / `data/moves.json` / `moves.mjs` `DEFAULT_TABLE` 三处 | `moves.mjs:188` `aimDir = m.aim ? e.dir*m.dir : m.dir`；原 4 种敌人的 gaze / twin / trinity / echoBlades 没标 `aim:true`（E 的新敌人都有）。修法：三处加 `aim:true`，`tests/ai.test.mjs` BASELINE 用 `drive/digest` 重录，只允许 seer / boss 行变化、hound / guard 行逐字不变 |
| 歌者 / 凝视者 / 影裔没有放进任何房间 | ⏳ | `rooms.json` + `room-format.mjs` | 15 条图鉴里 3 条只能在试炼 / 手札见到；放进书阁 / 墓窖支线房 |
| 编辑器没有 `ward` 字段 | ⏳ | `editor.mjs` | 新建 Boss 房时无法在编辑器里配魂灯表，只能改 `DEFAULT_ROOMS`；加多选列表 |
| 书阁存档房 22 的魂灯无 Boss 可庇护 | ⏳ | 设计 | 书阁没有 Boss 房；`wardOf(22)` 为空，HUD 不显示槽位；可选：加第 4 个 Boss 或把 22 当纯存档房 |

## P3 / P4

| 项 | 状态 | 说明 |
|---|---|---|
| 美术：每把武器 / 每种敌人的图集帧、场景 | ⏳ | 用户负责美术生成；工程侧保证 `art.mjs` 裁切表与 `anim.mjs` 采样接口稳定 |
| 音频：每招式音效、阶段音乐 | ⏳ | `soundbank.play(id)` 已支持任意 id；`tools/forge-echo.py` 生成 WAV |

## 每次合并前的验收（不得删测试、降断言、硬编码）

```
node --test tests/*.test.mjs      # 全部通过
node tools/check-v1.mjs           # Preflight OK
node tools/check-adventure.mjs    # Adventure OK
```
浏览器检查（headless Chrome CDP）：改动页面无异常、主路径可走通。提交只 `git add` 本次改动的具体文件；推送 `git -c http.proxy=http://127.0.0.1:1082 push origin main`。
