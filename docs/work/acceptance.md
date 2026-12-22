# 验收记录（主代理维护，最后更新 2026-12-22，本轮收尾）

## 规则

- 不允许通过删除测试、降低断言、硬编码结果的方式通过验收。测试修正只能是因为合同本身变了，并在提交说明里写明原因。
- 每个阶段合并前跑三条命令，页面改动另做浏览器检查；没跑的检查要在报告里明确标注「未跑」。
- 提交只 `git add` 具体文件；不提交密钥、个人信息、缓存、临时文件；不清理他人未提交成果；不 force push。

## 当前结果（P2 全部合并 6a74122 + 152657d + 1accbe4，之后 42567ae；路线图提交见文末）

| 检查 | 结果 |
|---|---|
| `node --test tests/*.test.mjs` | 223 通过 / 0 失败（motion 5、combat 8、knight 15、duel 2、shot 16、resources 10、adventure-shell 1、adventure 9、**ai 20**、anim 11、animation 2、build 4、contact 6、fieldbook 19、items 14、moves 8、**rooms 18**、**save 14**、soundbank 2、tide 5、trials-view 1、trials 10、veil 15、wardrobe 8） |
| `node tools/check-v1.mjs` | Preflight OK: 6 moves, 13 images, 10 sounds, 14 fixture rows, 49 adventure moves, 15 foes (structure only)；另断言 `data/moves.json` = `demo-v1.json` moves 块 = `moves.DEFAULT_TABLE`，`data/bestiary.json` = `ai.DEFAULT_BESTIARY` |
| `node tools/check-adventure.mjs` | Adventure OK: 7 pages, 83 local files, 24 rooms, 2396 reachable gate states, no dead ends；另断言 `data/rooms.json` = `DEFAULT_ROOMS`、`validateRooms` / `validateItems` / `validateBestiary` 为空、每房敌人都登记在图鉴且叙事字段（名 / 真名 / 弱点 / 铭文）与路线表一致 |
| 冒险页 24 房实机（12 间代表性房间逐间进入无异常且画面有内容：0 6 8 11 12 14 16 17 19 20 21 23；X / 滚轮 / 数字键 6 8 3 / E 切武器 HUD 像素级变化；Tab 地图开关） | headless Chrome 已跑，21 / 21 通过，LOGS 为空（脚本 `/tmp/p2-check.mjs`）；截图 `/tmp/p2-room{8,12,14,17,19}.png` `/tmp/p2-hud-*.png` `/tmp/p2-map.png` 已肉眼看 |
| 关卡编辑器 + 手札 + 冒险页（编辑器列 24 房 / 列表自滚 / 新建第 25 房仍合法 / 导出与 `rooms.json` 逐字节一致 / 属性面板含 区域 房型 背景 场景 配乐 地图位 / 手札路线图 24 节点在画布内 / 冒险页 8 17 23 房渲染） | headless Chrome 已跑，17 项（其中 1 项对 3 间房循环）全部通过，LOGS 为空（脚本 `/tmp/editor-check.mjs`）；**拖拽平台与导入文件「未跑」** |
| 冒险页经济流（击杀掉余烬 / 死亡掉原地 / 走回回收 / 袋子保留） | headless Chrome 已跑，6 项通过（be193d3，脚本 `/tmp/economy-check.mjs`）；**P2 合并后未重跑**，但 `items` 14 项测试覆盖 tier 归档 |
| 冒险页疯狂四阶段 / HUD / 隐藏石台 / 首领房 | headless Chrome 已跑，无异常（70d72e6 时）；**P2 合并后未重跑**这组；P2 检查覆盖了 Boss 房 14 / 19 渲染与魂灯 HUD |
| 动画预览页 / 试炼页 / 手札页交互 | headless Chrome 已跑（b7f2f03 / f829aa3 / 16f14c2 时）；**P2 合并后未重跑**（P2 未改 `anim.mjs` `trials*.mjs`，手札只改了文案） |
| 关卡编辑器 ward 字段（42567ae，代理 J 落盘、主代理收尾）：Boss 房「魂灯庇护」多选、导出格式不变 | **浏览器检查「未跑」**（脚本 `/tmp/editor-ward-check.mjs` 已写好：房 5 / 14 / 19 选项与勾选、取消勾回、导出逐字节一致、去一间仍合法、清空报错）；提交前 `node --test` 223 / 0 与 `check-adventure` OK |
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

### P2 内容（已合并，2026-12-22）
- E 敌人图鉴 + AI 框架 6a74122：单独检出（`/tmp/veil-E2`）可过 219 项测试、8 房；`tests/ai.test.mjs` 20 项覆盖 `decide` 距离条件 / 加权抽签 / 连招链 / 破部位 / 二阶段 / 精英 / `validateBestiary` 拒绝坏数据；`check-v1` 断言 `bestiary.json` 与 `DEFAULT_BESTIARY` deepEqual。
- F 24 房间 152657d：单独检出（`/tmp/veil-F2`）可过 222 项测试；`check-adventure` 门图 BFS 2396 个可达状态无死区；`tests/rooms.test.mjs` 18 项含三条捷径开关与魂灯表校验。
- 合并修正（合同变更，不是放宽断言）：① 魂灯庇护原写死 `lamps.length===3`，9 间存档房后改为按 Boss 房 `ward` 表 `every` 判定（`moves.test` 151≠150 的根因）；② `terrain.mjs` 蜡烛 / 魂灯常量补到 24 房（`animation` 测试）；③ `ai.test` 的 Boss 房断言由「恰好 3 间」改为「≥ 1 且全部不可留在 cleared」（E 的 8 房版与 F 的 24 房版都要过）；④ `save.test` 新增捷径开关保留与旧档补足迹；⑤ `items.test` 新增 tier 归档测试。
- 浏览器：`/tmp/p2-check.mjs` 21 / 21、`/tmp/editor-check.mjs` 全部通过，LOGS 为空；HUD 像素级对比（装备栏 8 格、枪械副标「耗 n / 散射 / 蓄力」、魂灯槽按区显示、目标文案右下第二行）截图已看。
- 提交拆分：E 与 F 各自独立成笔（临时索引 + 检出验证），合并修正与文档为第三笔；索引里的旧 blob 已先 `git add` 刷新再提交。

- 42567ae 编辑器 ward 字段：本轮三个并行代理（G 手札图鉴 / I 试炼页装备表 / J 编辑器 ward）因 API 用量上限中途终止，只有 J 的改动落盘且完整；主代理补 `editor.css` 样式后提交。G / I 待重派（见 backlog）。按用户指示本轮到此收尾，不再迭代。

- 路线图（本轮最后一笔）：新增 `docs/work/roadmap.md` 并接入 backlog / swarm-status / README。纯文档提交，三条命令沿用 5d3b627 时的结果（223 / 0、Preflight OK、Adventure OK），本笔**未重跑**。

### P1 框架（已合并，2026-12-22）
- D 装备 / 物品 393d15c：物品表 65 ≥ 60、预设 7 ≥ 6、槽位 18；`validateItems` 对 `data/items.json` 原文查重复 id；`wardrobe` 8 + `items` 13 项测试全过。
- A 战斗数据驱动 3669382：迁移前后 `node --test` 全过；基线录制（`tests/fixtures`）逐字节一致，证明只改了数据来源；`check-v1` 校验 `data/moves.json` / `demo-v1.json` / `DEFAULT_TABLE` 三处一致；`moveName/moveVeil/moveCount` 仍供手札标注疯狂阶段。
- C 关卡格式 + 编辑器 0b9627c：`data/rooms.json` 加载后 `check-adventure` 的 160 个门状态不变（`tests/fixtures/gates.golden.json`）；编辑器导出与仓库文件逐字节一致（浏览器检查）。
- B 动画框架 b7f2f03：`poses.mjs` 全部改走 `anim.sample()`，`drawHero` 签名不变；`anim` 11 项测试；预览页可播放、可切片段。
- 经济接线 be193d3：`adventure-shell` 测试改为 `applyItems(demo-v1, items.json)` 后再断言（合同变更：页面启动即装入物品表，测试配置须与页面一致，不是放宽断言）。
- 教训（已修正）：一次 `git add … && git commit` 未带路径，把代理 B 暂存的 6 个文件卷进了经济提交；用 `reset --soft` 拆成 b7f2f03 / be193d3 两笔（均在推送前）。此后提交一律 `git commit -m … -- <显式路径>`。

## 推送记录

- 2026-12-22（路线图）06bddcc：第 1 次成功 `5d3b627..06bddcc main -> main`，`ls-remote` 核对远端 = 06bddcc。
- 2026-12-22（本轮收尾）42567ae c1823a3：第 1 次成功 `6710181..c1823a3 main -> main`，`ls-remote` 核对远端 = c1823a3。
- 2026-12-22（P2）6a74122 152657d 1accbe4：第 1 次 HTTP 408 断连，第 2 次成功 `9f828ab..1accbe4 main -> main`，`ls-remote` 核对远端 = 1accbe4。
- 2026-12-22 11:11 代理 127.0.0.1:1082 第 5 次重试成功，044fde8…16f14c2 到 `origin/main`。
- 2026-12-22（本轮）393d15c 3669382 0b9627c b7f2f03 be193d3 38112f2 98c8913：默认 HTTP/2 经代理 5 次失败（curl 16 / 408），改 `-c http.version=HTTP/1.1` 后第 1 次成功，`3decc30..98c8913 main -> main`。此后推送命令：`git -c http.proxy=http://127.0.0.1:1082 -c http.version=HTTP/1.1 push origin main`。
