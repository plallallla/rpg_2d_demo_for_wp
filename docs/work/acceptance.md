# 验收记录（主代理维护，最后更新 2026-12-22）

## 规则

- 不允许通过删除测试、降低断言、硬编码结果的方式通过验收。测试修正只能是因为合同本身变了，并在提交说明里写明原因。
- 每个阶段合并前跑三条命令，页面改动另做浏览器检查；没跑的检查要在报告里明确标注「未跑」。
- 提交只 `git add` 具体文件；不提交密钥、个人信息、缓存、临时文件；不清理他人未提交成果；不 force push。

## 当前结果（提交 38112f2，P1 全部合并）

| 检查 | 结果 |
|---|---|
| `node --test tests/*.test.mjs` | 199 通过 / 0 失败（含 veil 15、trials 10、trials-view 1、fieldbook 19、save 13、wardrobe 8、adventure-shell 1、items 13、moves 8、rooms 16、anim 11） |
| `node tools/check-v1.mjs` | Preflight OK: 6 moves, 13 images, 10 sounds, 14 fixture rows, 13 adventure moves (structure only)；另断言 `data/moves.json` = `demo-v1.json` moves 块 = `moves.DEFAULT_TABLE` |
| `node tools/check-adventure.mjs` | Adventure OK: 7 pages, 82 local files, 8 rooms, 160 reachable gate states, no dead ends；另断言 `data/rooms.json` = `DEFAULT_ROOMS` 且 `validateRooms` / `validateItems` 为空 |
| 冒险页（清醒 / 低语 / 窥视 / 沉沦、HUD、隐藏石台、首领房） | headless Chrome 已跑，无异常（70d72e6 时；P1 合并后未重跑这组，但经济检查覆盖了冒险页启动与战斗） |
| 冒险页经济流（开局袋 30 余烬 / 枪反 + 处决击杀 → 掉余烬 / 配装间标题显示余烬 / 重开袋子保留 / 死亡掉原地清零 / 重试走回回收） | headless Chrome 已跑，6 项通过，LOGS 为空（be193d3，脚本 `/tmp/economy-check.mjs`，确定性时间线：D 40–65 → Q@74 → D 80–110 → J@114） |
| 关卡编辑器（加载 8 房 / 点选回廊显示房名与敌人 / 导出与 `data/rooms.json` 逐字节一致 / 改名后导出含新名 / 丢弃草稿回到内置） | headless Chrome 已跑，6 项通过，LOGS 为空（0b9627c，脚本 `/tmp/editor-check.mjs`）；**拖拽平台与导入文件「未跑」** |
| 动画预览页（画布有内容且在播放 / 切遍 12 片段仍有内容） | headless Chrome 已跑，2 项通过，LOGS 为空（b7f2f03，脚本 `/tmp/anim-check.mjs`）；**与迁移前姿势逐帧比对「未跑」**，仅肉眼看了截图 `/tmp/anim-idle.png` `/tmp/anim-clip4-labels-ghosts.png` |
| 试炼页（ready → fight → offer → 三选一 → paused → resumed；第 4 波倒下） | headless Chrome 已跑，无异常（f829aa3 时；P1 合并后未重跑） |
| 手札页（进度开关、路线图、层高、六阶段卡、八房间卡、招式表、录制 4 敌 × 4 脚本 × 2 阶段、骑士沉沦录制、时间轴） | headless Chrome 已跑，LOGS 为空（04a003e；P1 合并后未重跑） |
| 手札页交互（自动播放 / 暂停 / 上一帧 / 下一帧 / ← → ↑ ↓ 空格 / 拖动条 / 时间轴点击 / 2× 播到结尾自动停 / 回到开头 / 切敌重录） | headless Chrome 已跑，17 项通过，LOGS 为空（16f14c2，脚本 `/tmp/fieldbook-transport.mjs`） |
| 推送远端 | 见文末「推送记录」 |

## 浏览器检查方法（可复现）

```
(python3 -m http.server 8765 --bind 127.0.0.1 >/tmp/veil-http.log 2>&1 &)
# /tmp/veil-shot.mjs  /tmp/trials-check.mjs  /tmp/fieldbook-check.mjs 用 CDP 驱动 headless Chrome：
# --headless=new --remote-debugging-port --user-data-dir=/tmp/veil-profile-<port>
# 等 boot 完成后 Runtime.evaluate 读 DOM、Page.captureScreenshot 截图、收集 Runtime.exceptionThrown
pkill -f "http.server 8765"; rm -rf /tmp/veil-profile-*
```
注意：纯 `--screenshot` 会在模块启动前截图，必须用 CDP 等待。Read 工具会缩小超过约 40 万像素的图片。

## 阶段验收清单

### P0 疯狂与侵蚀（已验收）
- 四阶段增减、见证爆发 + 诅咒、镇定剂、魂灯休息、凝视：`tests/veil.test.mjs`。
- 敌人招式按阶段解锁（扑咬 → 回身咬 → 嚎叫 等），沉沦枪反窗口 +15%：`tests/veil.test.mjs`、手札招式表。
- HUD 与存档字段：`veil-fx.mjs`，`save.mjs` 归一化。

### P0 钟楼试炼（已验收）
- 波次、周期、强化、计分、连击、最佳纪录、暂停：`tests/trials.test.mjs`。
- HUD 文案：`tests/trials-view.test.mjs`。

### P0 猎人手札（已验收）
- 拓扑 / 可达 / 预测 / 路径 / 解锁表 / 来源 / 阶段 / 层高 / 卡片 / 布局 / 录制 / 回放 / 帧分析 / 页面接线静态检查：`tests/fieldbook.test.mjs`。
- 跳跃剖面与真实模拟的单跳 / 二段跳一致（±2px），不写死。

### P1 框架（已合并，2026-12-22）
- D 装备 / 物品 393d15c：物品表 65 ≥ 60、预设 7 ≥ 6、槽位 18；`validateItems` 对 `data/items.json` 原文查重复 id；`wardrobe` 8 + `items` 13 项测试全过。
- A 战斗数据驱动 3669382：迁移前后 `node --test` 全过；基线录制（`tests/fixtures`）逐字节一致，证明只改了数据来源；`check-v1` 校验 `data/moves.json` / `demo-v1.json` / `DEFAULT_TABLE` 三处一致；`moveName/moveVeil/moveCount` 仍供手札标注疯狂阶段。
- C 关卡格式 + 编辑器 0b9627c：`data/rooms.json` 加载后 `check-adventure` 的 160 个门状态不变（`tests/fixtures/gates.golden.json`）；编辑器导出与仓库文件逐字节一致（浏览器检查）。
- B 动画框架 b7f2f03：`poses.mjs` 全部改走 `anim.sample()`，`drawHero` 签名不变；`anim` 11 项测试；预览页可播放、可切片段。
- 经济接线 be193d3：`adventure-shell` 测试改为 `applyItems(demo-v1, items.json)` 后再断言（合同变更：页面启动即装入物品表，测试配置须与页面一致，不是放宽断言）。
- 教训（已修正）：一次 `git add … && git commit` 未带路径，把代理 B 暂存的 6 个文件卷进了经济提交；用 `reset --soft` 拆成 b7f2f03 / be193d3 两笔（均在推送前）。此后提交一律 `git commit -m … -- <显式路径>`。

## 推送记录

- 2026-12-22 11:11 代理 127.0.0.1:1082 第 5 次重试成功，044fde8…16f14c2 到 `origin/main`。
- 2026-12-22（本轮）393d15c 3669382 0b9627c b7f2f03 be193d3 38112f2 98c8913：默认 HTTP/2 经代理 5 次失败（curl 16 / 408），改 `-c http.version=HTTP/1.1` 后第 1 次成功，`3decc30..98c8913 main -> main`。此后推送命令：`git -c http.proxy=http://127.0.0.1:1082 -c http.version=HTTP/1.1 push origin main`。
