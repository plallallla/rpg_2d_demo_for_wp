# 验收记录（主代理维护，最后更新 2026-12-22）

## 规则

- 不允许通过删除测试、降低断言、硬编码结果的方式通过验收。测试修正只能是因为合同本身变了，并在提交说明里写明原因。
- 每个阶段合并前跑三条命令，页面改动另做浏览器检查；没跑的检查要在报告里明确标注「未跑」。
- 提交只 `git add` 具体文件；不提交密钥、个人信息、缓存、临时文件；不清理他人未提交成果；不 force push。

## 当前结果（提交 16f14c2，已推送）

| 检查 | 结果 |
|---|---|
| `node --test tests/*.test.mjs` | 150 通过 / 0 失败（含 veil 15、trials 10、trials-view 1、fieldbook 19、save 13、wardrobe 8、adventure-shell 1） |
| `node tools/check-v1.mjs` | Preflight OK: 6 moves, 13 images, 10 sounds, 14 fixture rows |
| `node tools/check-adventure.mjs` | Adventure OK: 5 pages, 73 local files, 8 rooms, 160 reachable gate states, no dead ends |
| 冒险页（清醒 / 低语 / 窥视 / 沉沦、HUD、隐藏石台、首领房） | headless Chrome 已跑，无异常（70d72e6 时） |
| 试炼页（ready → fight → offer → 三选一 → paused → resumed；第 4 波倒下） | headless Chrome 已跑，无异常（f829aa3 时） |
| 手札页（进度开关、路线图、层高、六阶段卡、八房间卡、招式表、录制 4 敌 × 4 脚本 × 2 阶段、骑士沉沦录制、时间轴） | headless Chrome 已跑，LOGS 为空（04a003e） |
| 手札页交互（自动播放 / 暂停 / 上一帧 / 下一帧 / ← → ↑ ↓ 空格 / 拖动条 / 时间轴点击 / 2× 播到结尾自动停 / 回到开头 / 切敌重录） | headless Chrome 已跑，17 项通过，LOGS 为空（16f14c2，脚本 `/tmp/fieldbook-transport.mjs`） |
| 推送远端 | ✅ 代理 127.0.0.1:1082 第 5 次重试成功（2026-12-22 11:11），`main` 与 `origin/main` 同步到 16f14c2 |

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

### P1（待验收）
- A 战斗数据驱动：迁移后 `node --test` 全过；`check-v1` 能校验 `data/moves.json`；手札招式表仍能标注疯狂阶段。
- B 动画框架：`drawHero` 输出与迁移前逐帧截图对比无可见差异；图鉴 / 手札可播放。
- C 关卡格式 + 编辑器：`rooms.json` 加载后 `check-adventure` 的 160 个门状态不变；编辑器能导出并重新加载。
- D 装备 / 物品：物品表 ≥60、build ≥6、槽位 18；`wardrobe` 测试全过。
