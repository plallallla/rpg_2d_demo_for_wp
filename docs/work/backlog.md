# 开发积压（主代理维护，最后更新 2026-12-22）

状态：✅ 已完成并提交 · 🔄 进行中 · ⏳ 待开始 · 🚫 阻塞

## P0 接管与补齐

| 项 | 状态 | 提交 | 说明 |
|---|---|---|---|
| 疯狂与侵蚀（GDD §3）：四阶段、见证、诅咒、镇定、凝视、休息、敌人/Boss 随阶段解锁招式、HUD、存档字段 | ✅ | 70d72e6 | `veil.mjs` / `veil-fx.mjs`，`tests/veil.test.mjs`，浏览器验证清醒 / 窥视 / 沉沦 |
| 钟楼试炼 `trials.html`：无尽波次、三选一强化、计分连击、最佳纪录 | ✅ | f829aa3 | 修复 `choose()` 返回值；`trial-view.mjs` / `trial-ui.mjs`；`tests/trials*.test.mjs` |
| 猎人手札 `fieldbook.html`：进度模拟器、路线图、层高、敌人动作研究 | ✅ | 04a003e | 修 4 处运行时错误；跳跃剖面改为与 `stepMotion` 同序积分；录制支持疯狂阶段；`tests/fieldbook.test.mjs` 19 项 |
| 存档 / 配装 / 门图检查（前任代理遗留） | ✅ | 044fde8 | `save.mjs` `wardrobe.mjs` `tools/check-adventure.mjs` |
| 推送远端 | ✅ | 16f14c2 | 2026-12-22 11:11 经代理 127.0.0.1:1082 重试成功，044fde8…16f14c2 已全部在 `origin/main`；后续推送继续用 `git -c http.proxy=http://127.0.0.1:1082 push origin main`，不改 git 配置、不 force push |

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

## P2 内容（当前阶段）

| 项 | 状态 | 负责人 / 文件 | 说明 |
|---|---|---|---|
| 8 把武器 / 12 种敌人 / 3 个 Boss / AI 框架 | 🔄 | 代理 E · 新 `data/bestiary.json`、`src/adventure/ai.mjs`、`tests/ai.test.mjs`；可改 `enemy.mjs` `weapon.mjs`、`demo-v1.json` moves 块、`data/moves.json`、`check-v1.mjs` | 敌人和 Boss 继续用 moves 表形状 + veil 层级；AI 框架 = 选招权重 / 距离条件 / 连招链的数据化；现有 199 测试必须全过 |
| 24 个房间 | 🔄 | 代理 F · `room-format.mjs` 的 `DEFAULT_ROOMS` + `data/rooms.json`、`tests/rooms.test.mjs`、`tests/fixtures/gates.golden.json`、`docs/tide-atlas.md` | 主线 8 间保留，新增 16 间支线 / 试炼房；编辑器导出；BFS 无死区 |
| 商店 NPC 盲眼修女（余烬消耗点） | ⏳ | 待 E / F 合并后分配 | `items.shopStock / buy` 已就位；需要 NPC 绘制、交互 F、面板；弹药 / 镇定剂 / 防具作为消耗点 |
| 试炼页接装备表（`applyItems`）与可选经济 | ⏳ | 主代理 | `trials.html` 目前用原始 `demo-v1.json` 的 build 表；接 `items.json` 后与冒险一致 |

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
