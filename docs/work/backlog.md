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

## P1 框架（当前阶段）

| 项 | 状态 | 负责人 / 文件 | 说明 |
|---|---|---|---|
| 文档：interfaces / backlog / swarm-status / acceptance | ✅ | 主代理 · docs/work/ | 本文与同目录三份 |
| A 战斗数据驱动框架 | ⏳ | 代理 A · 新 `src/adventure/moves.mjs`、`data/moves.json`、`tests/moves.test.mjs`；可改 `enemy.mjs` `weapon.mjs` 的数据引用 | 渐进迁移：`enemy.MOVES` → `moves.mjs`，`weapon.WPN` → 数据；签名不变；现有 150 测试必须全过 |
| B 动画 / 骨骼 + flipbook 框架 | ⏳ | 代理 B · 新 `src/adventure/anim.mjs`、`tests/anim.test.mjs`；可改 `poses.mjs` `art.mjs` | 骨骼关键帧与图集裁切统一到一个采样器；`drawHero` 签名不变；图鉴 `rehearsal.mjs` 继续可用 |
| C 物理 / 关卡框架 + 浏览器关卡编辑器 | ⏳ | 代理 C · 新 `src/adventure/room-format.mjs`、`data/rooms.json`、`editor.html`、`src/adventure/editor.mjs`、`tests/rooms.test.mjs`；可改 `route.mjs`（只改数据来源） | A/B 合并后启动。编辑器产出与 `rooms.json` 同格式；`check-adventure.mjs` 登记新页面 |
| D 装备 / 物品 / 经济 | ⏳ | 代理 D · 新 `data/items.json`、`src/adventure/items.mjs`；可改 `wardrobe.mjs` | A 合并后启动。18 槽位、≥60 物品、≥6 套 build；表驱动，沿用 `c` 数据约定 |

## P2 内容

| 项 | 状态 | 说明 |
|---|---|---|
| 8 把武器 / 12 种敌人 / 3 个 Boss / AI 框架 | ⏳ | 依赖 P1-A；敌人和 Boss 继续用 `MOVES` 形状 + veil 层级，AI 框架 = 选招权重 / 距离条件 / 连招链的数据化 |
| 24 个房间 | ⏳ | 依赖 P1-C 房间格式；主线 8 间保留，支线与试炼房用编辑器产出 |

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
