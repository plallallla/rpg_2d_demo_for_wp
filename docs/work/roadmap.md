# 《深渊回响》1 小时试玩 Demo 路线图（主代理维护，最后更新 2026-12-22）

> 给后续 agent 的接手规划。目标：把现在的「24 房 + 15 敌 + 8 武器 + 3 Boss」原型扩成一段 **流程约 60 分钟、可从头玩到结局** 的试玩 demo，内容覆盖多种敌人、饰品与可收集物品、NPC、动作模组（武器招式组 + 角色能力动作）、武器与枪械改装。
> 对应 GDD §13 里程碑：本文是 **M4 垂直切片的放大版 + M5 的精简版**（GDD 的 M5 是 4–6 小时，这里只取 1 小时的量，规则照 GDD §13.1：先砍数量，不砍核心循环）。

---

## 0. 接手须知（先读这一节）

### 0.1 阅读顺序
1. 本文（目标、预算、任务卡）
2. `docs/work/backlog.md`（最近一批卡与已知问题）
3. `docs/work/interfaces.md`（模块接口合同，改接口前必读）
4. `docs/work/swarm-status.md`（谁在改什么、接口请求）
5. `docs/work/acceptance.md`（上一轮验收结果与「未跑」清单）
6. `GDD.md`（设计原文；与本文冲突时以用户最新指示为准，其次以 GDD 为准）

### 0.2 项目事实
- HTML + 原生 ES modules（`.mjs`），无依赖、无构建；Node 25；测试 `node --test tests/*.test.mjs`（当前 223 项 / 24 个文件）。
- 页面：`index.html` 训练场、`adventure.html` 冒险（主流程）、`trials.html` 钟楼试炼、`fieldbook.html` 猎人手札、`editor.html` 关卡编辑器、`anim-preview.html` 动画预览、`preview.html`。
- 数据表：`data/demo-v1.json`（`c`，含 `moves` 块）、`data/moves.json`（镜像）、`data/items.json`（18 槽 / 65 物品 / 7 预设 / 经济 / lore）、`data/bestiary.json`（15 条图鉴）、`data/rooms.json`（必须与 `room-format.DEFAULT_ROOMS` deepEqual）。
- 固定步长 60Hz，画布 960×540，地面 y=450；所有数值走数据表，`check-v1` / `check-adventure` 校验一致性。
- 输入位：jump 1 · dash 2 · light(J) 4 · heavy(K) 8 · shoot(Q) 16 · left 32 · right 64 · F 128 · E 256 · V 512 · C 1024 · 换枪(X / 滚轮) 2048；数字键 1–5 近战、6–8 枪械直选（`main.mjs`）。**新能力动作从 4096 起分配。**

### 0.3 铁律（来自用户，逐条遵守）
- 每个必要的修改都要 **commit + push 同步**；提交用 `git commit -m … -- <显式路径>`；推送 `git -c http.proxy=http://127.0.0.1:1082 -c http.version=HTTP/1.1 push origin main`（偶发 408 / 503，循环重试 5 次即可），推完 `ls-remote` 核对。**禁止 force push、禁止改 git 配置。**
- **禁止多代理同时编辑同一个文件**；代理不做任何 git 操作（不 add / commit / stash / checkout / reset），由主代理统一提交。
- **禁止清理或覆盖他人未提交成果**；不要提交密钥、个人信息、缓存、临时文件；不要直接清理工作区。
- 验收不允许删测试、降断言、硬编码结果；合同确实变了才改测试，并在提交说明里写明原因。
- 没跑的检查在 `acceptance.md` 明确标「未跑」。
- 代理失败（API 限额、超时）后先 `git status --short` + `git diff` 看落盘了什么，再决定续做或还原（2026-12-22 三个代理撞限额，一个留下了完整函数，另两个什么都没有）。
- 回复用户用中文、简短；按任务卡范围交付。

### 0.4 每张任务卡的格式（GDD §11.4）
每张卡必须有：目标 / 输入文件 / 允许修改 / 禁止修改 / 接口约束 / 验收标准 / 测试要求 / 回滚方式。本文第 5 节的卡都按这个格式给；派代理时把卡原文 + 0.2 / 0.3 节贴进提示词。

---

## 1. 目标与现状

### 1.1 1 小时 demo 的定义
- 从标题画面点「开始」到看到结局字幕，**熟悉动作游戏的玩家首通 55–70 分钟**；死亡重来计入。
- 四个区域 + 一个终局区域，**4 个区域 Boss + 1 个最终 Boss**，结局 1 个（+1 个隐藏结局可选）。
- 每个区域至少一次「新能力 → 回访旧门」的回环（GDD §4.2）。
- 4 位 NPC 全部登场，至少 2 位有服务功能（商店 / 强化）。
- 饰品 ≥ 16 件可收集（含 4 件禁忌遗物），收集品 ≥ 24 条铭文 + 12 片真相。
- 武器 5 近战 + 4 枪（新增圣钉），每把近战有 1 个武器技，每把枪 2 个改装件。
- 敌人图鉴 ≥ 24 条（含精英与真名型），全部在流程中可遇到。

### 1.2 现状（2026-12-22，远端 main = 5d3b627）

| 系统 | 已有 | 缺口 |
|---|---|---|
| 房间 | 24 间、4 区（教会 / 墓窖 / 钟楼 / 书阁）、3 Boss 房（5 / 14 / 19）、9 盏魂灯、3 条捷径、每房背景 / 场景 / 配乐、Tab 地图、编辑器 | 没有终局区域与最终 Boss；书阁没有 Boss（存档房 22 的魂灯无处庇护）；无商店房 / NPC 房 / 奖励房；窥视隐藏门只有零星几处 |
| 敌人 | 15 条图鉴（12 普通 + 3 Boss），AI 决策框架（权重 / 距离 / 连招 / 破部位 / 二阶段），12 种招式行为 | 群体型、真名型未实现；chorister / gazer / shade 没放进任何房；原 4 种的弹丸招式固定向右飞（`moves.mjs:188` 缺 `aim:true`） |
| 武器 | 5 近战 + 3 枪，轻击连段 / 重击蓄力 / 枪反 / 处决，HUD 装备栏 | 无武器技（动作模组）、无升级、无改装、缺第 4 把枪圣钉 |
| 能力 | 冲刺、单跳（土狼时间 / 跳跃缓冲） | 二段跳、滑铲、下踢弹跳、攀墙 / 抓边、破墙都没有；门控只有钥匙 / 翼印 / 吊桥 / 捷径 / 抄本 / 三捷径 / 钟数 |
| 疯狂 | 四阶段、见证、诅咒、镇定、凝视、休息、敌人按阶段解锁、HUD、存档 | 低 / 高疯狂的 Boss 台词与额外招式；疯狂流派的装备取向 |
| 装备 | 18 槽 65 件（形状 `[槽位族, 名称, 重量, 加成{}]`，只有数值加成）、7 预设、配装间 | **没有效果型饰品**（GDD §6.3「改变行为而非百分比」）、没有禁忌遗物槽、没有升级 / 改装 |
| 经济 | 余烬、死亡掉原地 / 回收 / 二次死亡丢失、按 tier 掉落、`shopStock / canAfford / buy / itemCost` 纯函数 | 没有商店入口（无 NPC）、金币用途单一（GDD §6.6）、材料 / 图纸 |
| NPC | 无 | NPC 框架、对话 UI、四位 NPC、服务面板 |
| 收集 | 魂灯、铭文（隐藏互动 `inscription`）、抄本归位、钟序、`p.pickups / pins`、lore 表 | 没有收集总览页；饰品 / 真相碎片 / 遗物未定义 |
| 存档 | 版本号、进度位 / 钟数 / 已清房 / 魂灯 / 足迹 / 标记 / 拾取、袋子与掉落点、捷径开关 | 能力位、NPC 状态、结局标记、收集品、改装 |
| 手札 / 试炼 | 手札列 4 种敌人（代理 G 待重派扩到 15）、试炼用旧装备表（代理 I 待重派） | 两页都要跟上图鉴与装备表 |
| 音画 | 矢量绘制全部角色与场景、14 个环境音、按房配乐、`forge-echo.py` 合成器 | 11 新敌 + Boss 二阶段的图集帧（用户负责美术）、`break` 事件无音效 |

### 1.3 已知 bug / 待办（开工先清）
- seer（gaze / twin / trinity）与 boss（echoBlades）弹丸固定向右：三处表加 `aim:true`，重录 `tests/ai.test.mjs` 基线（只许 seer / boss 行变）。
- 编辑器 ward 字段（42567ae）的浏览器检查「未跑」：`/tmp/editor-ward-check.mjs` 若已丢，按 acceptance.md 的描述重写。
- 手札 `FOES` 写死 4 个；试炼页未接 `applyItems` / `validateBestiary`。

---

## 2. 内容预算（1 小时 demo）

| 维度 | 现在 | 目标 | 备注 |
|---|---|---|---|
| 区域 | 4 | 5 | 新增「深渊核心」终局区（GDD §4.3） |
| 房间 | 24 | 34–38 | 每区 +1 商店 / NPC 房或奖励房；核心区 5–6 间 |
| 普通敌人 | 12 | 20 | 每区 4 种 + 精英变体；新增群体型（尸蛾群）、真名型（窥视才现） |
| Boss | 3 | 5 | 补「无名馆主」（书阁）与「深渊见证者」（终局） |
| 近战武器 | 5 | 5 + 5 武器技 | 数量够，缺动作模组 |
| 枪械 | 3 | 4 + 8 改装件 | 新增圣钉（异常叠加） |
| 饰品 | 0 效果型 | 16（含 4 遗物） | 每件有效果 + 代价 |
| 收集品 | 铭文若干 | 24 铭文 + 12 真相 + 4 遗物 | 真相解锁隐藏结局线索 |
| NPC | 0 | 4 | 修女（商店）/ 铁匠（强化）/ 记录官（地图）/ 旅人（禁忌交换） |
| 能力 | 冲刺 | + 二段跳、滑铲、下踢 | 攀墙 / 破墙留到 demo 之后（范围控制） |
| 结局 | 无 | 1 + 1 隐藏 | 清醒 / 窥视二选一，沉沦结局后置 |

**范围控制**：时间不够时按这个顺序砍——攀墙 → 第 5 区缩成 3 间 → 群体型敌人 → 隐藏结局 → 改装件减半。**不砍**：4 位 NPC、饰品效果、武器技、二段跳与滑铲、最终 Boss。

---

## 3. 流程节奏（分钟 → 内容）

| 分钟 | 区域 | 教学 / 事件 | 能力 / 奖励 | Boss |
|---|---|---|---|---|
| 0–6 | 教会入口（房 0–4） | 移动、近战连段、第一场战斗、猎人遗骸拿快刀 | 冲刺（已预授） | — |
| 6–14 | 教会（房 5–9） | 短铳、枪反、处决、第一次凝视进窥视 | 散炮（窥视门后） | 断誓骑士（房 5）→ 滑铲 |
| 14–16 | 教会存档房（房 1 / 4） | 盲眼修女商店开张、记录官给地图标记 | — | — |
| 16–26 | 墓窖（房 10–14） | 低矮通道滑铲教学、破部位（缝尸主教）、真名型初见 | 长瞳、第 1 件遗物 | 缝尸主教（房 14）→ 二段跳 |
| 26–36 | 钟楼（房 15–19） | 高台二段跳回环、移动机关、群体型尸蛾 | 圣钉、武器技教学 | 倒悬钟灵（房 19）→ 下踢弹跳 |
| 36–44 | 书阁（房 20–23） | 真假空间、窥视弱点、无面旅人禁忌交换、失声铁匠改装 | 第 2–3 件遗物、真相碎片 | 无名馆主（新房）→ 传送解锁 |
| 44–55 | 深渊核心（新房 24–29） | 能力组合考试、多枪械战斗、低 / 高疯狂分支台词 | 真相集齐 → 隐藏结局线索 | 深渊见证者（终局房） |
| 55–60 | 结局 | 清醒 / 窥视二选一，字幕，收集总览 | — | — |

节奏规则：Boss 前必有存档房（现有 `ward` 规则天然满足）；每获得一个能力 **10 分钟内**遇到一次新能力应用门（GDD §4.5）；传送在房 22 之后解锁，缩短回访。

---

## 4. 系统设计要点（接口约束）

每条只写「必须成立」的事，实现细节由任务卡负责人决定；改到 `interfaces.md` 列出的导出签名时先改文档再改代码。

### 4.1 动作模组（武器招式组）
- 数据：`c.moves.weapons[id]` 增加可选块 `art`（武器技：`{id,label,wind,act,rec,kind,dmg,kb,cost:{ammo?,madness?},unlock:'boss:5'|'room:12'|'npc:smith'}`），轻击连段 / 重击沿用现有 `weapon.mjs` 状态机（`act` 为 `l1/l2/l3/heavy/charge/fire/exec/parry/aim`）。
- 入口：新输入位 **4096 = 武器技**（键位建议 `L` 或 `Shift+J`，可重映射），`updateWeapon` 处理；武器技在 `c.moves` 三处（demo-v1 / moves.json / `DEFAULT_TABLE`）同步，`check-v1` 校验。
- 动画：每把武器技在 `anim.mjs` 加 1 个片段（骨骼关键帧或 flipbook），`poses.mjs` 走 `sample()`，`drawHero` 签名不变。
- 敌人招式仍是 `moves.mjs` 12 种 `kind`；新增 `kind`（如 `spawn` 群体召唤、`clone` 真假攻击）必须同时加 `validateTable` 的字段校验。

### 4.2 能力与门控
- 进度位扩展：`FLAGS` 加 `slide`（滑铲）、`doubleJump`（二段跳）、`downKick`（下踢）；`room-format.CONDITION_KEYS` / `validateRooms` / `save.normalize` / `field-data.FLAG_SPEC` 同步（这是过去每次加位都漏的地方）。
- 输入：滑铲 = 跳跃键 + 下（或独立键，位 8192）；二段跳 = 空中再按跳跃；下踢 = 空中 + 下 + 重击。全部在 `sim/motion.mjs`（纯模拟，`tests/03-motion`、`field-data` 的跳跃剖面同步）。
- 门控：`gates(id,p)` 新增 `lock` 类型 `slide`（低矮通道，判定为门而非平台）、`doubleJump`（高台）、`downKick`（需要弹跳的垂直房）；编辑器下拉同步加选项。

### 4.3 饰品 / 遗物效果系统
- 物品形状扩展为 `[槽位族, 名称, 重量, 加成{}, effects?:{}]`（第五位可选，旧物品不受影响）。`effects` 的键是**白名单事件**：`onParry {ammo, madness}`、`onExecute {heal, madness, dmg%}`、`onHurt {…}`、`onKill {…}`、`onWitness {…}`、`gunDmg%`、`meleeDmg%`、`maxHp±`、`parryWindow±`、`curse+`、`hidden+`（窥视发现更多）。
- 唯一入口：`items.effectOf(build)` 返回合并后的效果对象，`contact.hurtHero`、`weapon.mjs` 枪反 / 处决、`veil.mjs` 见证只读这个对象；禁止在多个模块里各自解析物品。
- 禁忌遗物：`tags:['relic']`，高收益 + 硬代价（如「见证强化 +50%，诅咒时长 +100%」），每件有固定获取途径（Boss 固定掉落 / 隐藏房 / 旅人交换），不靠概率。
- `validateItems` 校验效果键在白名单内、数值有限；`tests/items.test.mjs` 覆盖叠加规则（同类效果相加、互斥遗物不能同穿）。

### 4.4 收集品
- 三类：**铭文**（已有隐藏互动 `inscription`，补到 24 条）、**真相碎片**（新隐藏互动类型 `truth`，12 片，窥视阶段可见，GDD §3.5）、**遗物**（见 4.3）。
- 进度：`p.pickups` 已按房记录；新增 `p.lore[]`（真相 id 列表）进 `save.normalize`；手札加「收集」页签，列出已得 / 未得（未得只显示区域与提示，不剧透）。
- 真相 ≥ 9 片时终局房出现隐藏结局选项（文案线索提前在各区铭文里埋好，GDD §8.4）。

### 4.5 NPC 框架与四位 NPC
- 数据：新 `data/npcs.json`：`{id, name, room, x, service:'shop'|'forge'|'map'|'trade'|null, lines:{default[], byBoss:{'5':[…]}, byStage:{peek:[…]}, byItem:{…}}, stock?:[物品 id], unlock?:cond}`；`room-format` 不改（NPC 是房间的附加表，由 `npc.mjs` 读取并校验房间号存在）。
- 模块：新 `src/adventure/npc.mjs`（纯数据 + 纯函数：`npcAt(room)`、`linesFor(npc,p,c)`、`stockFor(npc,c)`、`validateNpcs(data, rooms)`）+ `npc-view.mjs`（矢量绘制 + 对话框 + 服务面板，画在 `presentation.mjs` 的 HUD 层之后）。
- 交互：靠近按 F（位 128）打开对话 → 服务面板（商店 = `shopStock / buy`，强化 = 4.6，地图 = 买标记 `p.pins` 上限 +1 / 传送解锁，交换 = 疯狂 +15 换遗物）；Esc / F 关闭；打开时 `w.stop` 冻结世界。
- 存档：`p.npc = {met:[], talked:{id:次数}, bought:{itemId: true}}`；Boss 击败与疯狂阶段变化后对话更新（`linesFor`）。
- 四位 NPC 的落位：盲眼修女 → 房 1（教会第一个存档房）；失声铁匠 → 房 13（墓窖存档房）；记录官 → 房 18（钟楼存档房）；无面旅人 → 房 23（书阁真名圣龛）。

### 4.6 武器升级 / 枪械改装 / 商店
- 升级：`c.economy.forge = {levels:[{cost, dmgBonus}], materials:{shard:'余烬', seal:'区域印'}}`；`items.upgradeCost(c,id,level)`、`weaponLevel` 存进袋子（`abyss.bag.forged`），最高 +3，每级 +6% 伤害（数值由任务卡定，走数据表）。
- 改装：`c.moves.guns[id].mods = [{id,label,desc,apply:{parryWindow:+, spread:+, pellets:-, dmg%:-}, cost}]`，每枪最多装 1–2 个；`gunTable(c,id,mods)` 返回合并后的规格，`contact.aim()` 与 `weapon.mjs` 只读 `w.gunSpec`，不感知改装。
- 商店库存 = 弹药（6 发一包）、镇定剂 ×2、防具 2 件、标记服务；价格走 `economy.items[id].cost`。

### 4.7 敌人 / Boss 扩展
- 新敌人只加 `data/bestiary.json`（同步 `DEFAULT_BESTIARY`）+ `c.moves` 招式（同步 `moves.json`）+ `enemy.mjs` 矢量绘制 + `rooms.json` 的 `foes` 叙事（`check-adventure` 断言一致）。
- 群体型（`swarm`）：图鉴 `ai.approach:'swarm'`，`spawn` 多个实例（`enemy.mjs` 需支持一房多实例：`w.knights[]`，`w.knight` 为主目标——这是本节最大的接口变更，先在 `interfaces.md` §3 登记）。
- 真名型（`truesight`）：只在 `veil.index >= PEEK` 出现，低疯狂不可见、不受击；击杀掉遗物材料。
- Boss：`ai.phase2` 已有；补 `lines:{phase1, phase2, lowMadness, highMadness}` 到图鉴，Boss 房 HUD 下方显示台词（`presentation.mjs` 一行）；每个 Boss 至少一个招式考验本区新能力（GDD §7.3），在 `tests/ai.test.mjs` 加断言。

### 4.8 房间扩展（第五区域 + 补房）
- 新区「深渊核心」：`REGIONS` 加 `core`，`TYPES` 不变；5–6 间：入口存档、能力组合房、多枪械战斗房、真相房、终局 Boss 房（`ward` = 核心存档房 + 书阁存档房 22，让 22 的魂灯有用途）。背景 / 场景 / 配乐各加一套（`art.mjs` 背景、`scenery.mjs` 场景、`music.mjs` 曲目）。
- 书阁补 Boss 房「无名馆主」（`ward:[22]`），教会 / 墓窖 / 钟楼各加 1 间奖励房或 NPC 房。
- `DEFAULT_ROOMS` 改后用 `JSON.stringify(DEFAULT_ROOMS,null,2)+'\n'` 重写 `data/rooms.json`；`terrain.mjs` 的 `CANDLES/LAMPS`、`field-data` 的 `MAP`、`atlas.mjs` 的节点布局、`tests/fixtures/gates.golden*.json`（旧 24 间冻结 + 新房分支）都要跟上。
- 门图 BFS 无死区（`check-adventure`），`tools/estimate-run.mjs`（见 4.9）能算出主线时长。

### 4.9 传送 / 节奏 / 遥测 / 时长估算
- 传送：在存档房休息面板加「前往已点亮魂灯」（Tab 地图上点亮节点可选）；房 22 的 Boss 击败后解锁。
- 遥测：`adventure.html?telemetry=1` 把每房进入 / 离开 tick、死亡次数、击杀、疯狂阶段写 `localStorage['abyss.telemetry']`；提供 `tools/read-telemetry.mjs` 打印逐房时长表，供人工试玩后核对节奏表。
- 时长估算：`tools/estimate-run.mjs` 用 `route.travel` 的门图做主线 BFS，每房按 `enemies[id]` 的 hp / 玩家估算 DPS 给期望战斗时长 + 探索时长常数，输出总分钟数；目标 55–70，偏差大就调房间数或敌人血量，不靠加血拖时长（GDD §7.3）。

### 4.10 音画与可访问性
- 美术：新敌人 / Boss 二阶段 / 武器技的图集帧由用户生成；工程侧只保证 `art.mjs` 裁切表与 `anim.mjs` 采样接口不变，矢量绘制作为占位必须能跑。
- 音频：每个武器技、`break`、NPC 对话开合、结局各 1 个音效（`tools/forge-echo.py` 合成，`soundbank.soundNames` 登记）；核心区 1 首配乐。
- 可访问性（GDD §10.4，demo 只做前三项）：按键重映射（`platform/input.js` 加映射表 + 设置面板）、屏幕震动开关（`presentation.mjs` `shake`）、闪烁 / 扭曲强度（`veil-fx.mjs`）。

---

## 5. 阶段与任务卡

状态：⏳ 待开始 · 🔄 进行中 · ✅ 已完成。卡片编号固定，提交说明里引用卡号（如 `[P3-02]`）。

### P3 · 补缺口与基础框架（预计 2–3 轮合并）

| 卡 | 目标 | 允许修改 | 禁止修改 | 验收 | 依赖 |
|---|---|---|---|---|---|
| P3-01 ⏳ | seer / boss 弹丸朝向英雄：三处表加 `aim:true`，重录 `ai.test` 基线（只许 seer / boss 行变） | `data/demo-v1.json`、`data/moves.json`、`src/adventure/moves.mjs`、`tests/ai.test.mjs` | 其它 | `ai` 20 项全过；hound / guard 32 行哈希逐字不变；浏览器进房 3 看弹丸向左 | — |
| P3-02 ⏳ | 手札敌人页扩到图鉴全量（代理 G 重派，端口 8771） | `fieldbook.mjs`、`field-data.mjs`、`fieldbook.html`、`tests/fieldbook.test.mjs` | 其它 | 列表 = `Object.keys(c.bestiary.foes)`；15 页签无横向溢出；每敌可录制 | — |
| P3-03 ⏳ | 试炼页接装备表与图鉴 + 开始界面配装下拉（代理 I 重派，端口 8772） | `trials.mjs`、`trial-ui.mjs`、`trial-view.mjs`、`trials.html`、`tests/trials*.test.mjs` | 其它 | 启动 = `applyItems` + `validateBestiary`；每套预设可开局 | — |
| P3-04 ⏳ | `break` 事件音效 + `soundOf` 映射 | `tools/forge-echo.py`、`assets/resonance/`、`src/adventure/soundbank.mjs`、`src/adventure/main.mjs`（仅 `soundOf` 一行） | 其它 | `check-v1` sounds 10 → 11；浏览器破部位有声音 | — |
| P3-05 ⏳ | 能力动作：二段跳、滑铲、下踢弹跳（纯模拟 + 门控 + 教学） | `src/sim/motion.mjs`、`src/platform/input.js`、`src/adventure/room-format.mjs`（FLAGS / 门类型）、`save.mjs`、`field-data.mjs`、`terrain.mjs`、`editor.mjs`、`tests/03-motion`、`tests/rooms`、`tests/save`、`tests/fieldbook` | `weapon.mjs`、`enemy.mjs` | 三个能力各有单测；门图 golden 冻结旧 24 间；手札跳跃剖面与模拟一致（±2px） | — |
| P3-06 ⏳ | 武器技框架 + 5 把近战各 1 个武器技（动作模组） | `src/adventure/weapon.mjs`、`anim.mjs`、`poses.mjs`、`feedback.mjs`、`src/platform/input.js`、三处 moves 表、`tests/animation`、`tests/anim`、`tests/adventure-shell` | `enemy.mjs`、`ai.mjs` | 输入位 4096；每把武器技有测试（前摇 / 有效帧 / 消耗）；`anim-preview` 能播 | P3-05（输入位分配） |
| P3-07 ⏳ | 第 4 把枪「圣钉」（异常叠加）+ 枪械改装框架（`mods` 数据、`gunTable(c,id,mods)`） | 三处 moves 表、`weapon.mjs`、`contact.mjs`（`aim()`）、`main.mjs`（数字键 9 + 2048 轮换顺序） | 其它 | `moves.test` 加圣钉与改装用例；HUD 9 格不溢出 | — |
| P3-08 ⏳ | 一房多敌（群体型）：`w.knights[]`，`w.knight` 为主目标 | `game.mjs`、`enemy.mjs`、`contact.mjs`、`presentation.mjs`（血条只画主目标 + 小血条）、`ai.mjs`（`approach:'swarm'`） | 数据表 | 现有 223 项不变（单敌房 `knights=[knight]`）；群体房 3 只尸蛾可打 | — |

### P4 · 饰品 / 收集 / NPC / 强化（预计 3 轮合并）

| 卡 | 目标 | 允许修改 | 禁止修改 | 验收 | 依赖 |
|---|---|---|---|---|---|
| P4-01 ⏳ | 饰品效果系统：物品第五位 `effects`、白名单、`effectOf(build)` 唯一入口、三处挂接 | `data/items.json`、`src/adventure/items.mjs`、`contact.mjs`（hurtHero / 枪反）、`weapon.mjs`（处决）、`veil.mjs`（见证）、`wardrobe.mjs`（显示效果与冲突）、`tests/items`、`tests/wardrobe` | `enemy.mjs` | 16 件饰品 + 4 遗物入表；`validateItems` 拒绝未知效果键；叠加规则测试 | — |
| P4-02 ⏳ | 收集品：铭文补到 24、真相碎片 12（隐藏互动 `truth`，窥视可见）、手札「收集」页签、`p.lore[]` 存档 | `room-format.mjs`（SECRET_KINDS / DEFAULT_ROOMS）、`data/rooms.json`、`save.mjs`、`fieldbook.mjs`、`field-data.mjs`、`fieldbook.html`、`veil-fx.mjs`、`tests/rooms`、`tests/save`、`tests/fieldbook` | `items.mjs` | 每区 ≥ 4 铭文 ≥ 2 真相；golden 冻结；收集页无溢出 | P3-02 |
| P4-03 ⏳ | NPC 框架：`data/npcs.json`、`npc.mjs`、`npc-view.mjs`、F 交互、对话 / 服务面板、`p.npc` 存档 | 新 `npc.mjs` / `npc-view.mjs` / `data/npcs.json`、`main.mjs`（F 分支 + 冻结）、`presentation.mjs`（一行调用）、`save.mjs`、`editor.html` 导航、`tests/npc.test.mjs`、`tools/check-adventure.mjs` | `game.mjs` 的战斗结算 | 四位 NPC 落位；对话随 Boss / 阶段变化有测试；`check-adventure` 校验 npcs.json | — |
| P4-04 ⏳ | 商店（盲眼修女）：弹药 / 镇定剂 / 防具 / 标记服务接 `shopStock / buy` | `npc.mjs`、`npc-view.mjs`、`items.mjs`（`economy.shop` 数据）、`tests/npc`、`tests/items` | 其它 | 买后袋子持久化、余烬不足禁用；浏览器走一遍购买 | P4-03 |
| P4-05 ⏳ | 强化（失声铁匠）：武器升级 +3、枪械改装装卸、材料 | `items.mjs`（`forge` 数据 / `upgradeCost`）、`weapon.mjs`（读等级）、`npc.mjs` / `npc-view.mjs`、`tests/items`、`tests/npc` | `contact.mjs` | 升级 / 改装走数据表；改装前后差异在面板显示（GDD §10.3） | P4-03、P3-07 |
| P4-06 ⏳ | 记录官（地图标记 + 传送解锁）与无面旅人（疯狂 +15 换遗物） | `npc.mjs`、`npc-view.mjs`、`atlas.mjs`（传送选点）、`main.mjs`（传送）、`veil.mjs`（交换加疯） | 其它 | 传送只到已点亮魂灯；交换一次一遗物有测试 | P4-03、P5-02 |

### P5 · 内容扩展到 1 小时（预计 4 轮合并）

| 卡 | 目标 | 允许修改 | 禁止修改 | 验收 | 依赖 |
|---|---|---|---|---|---|
| P5-01 ⏳ | 敌人扩到 24：每区 +2（含群体型尸蛾、真名型）、补齐未登场的 chorister / gazer / shade 落房、精英变体 | `data/bestiary.json`、`ai.mjs`（`DEFAULT_BESTIARY`）、三处 moves 表、`enemy.mjs`（绘制）、`data/rooms.json` + `room-format.mjs`（`DEFAULT_ROOMS` 的 foes / 叙事）、`tests/ai`、`tests/rooms` | 其它 | `check-adventure` 叙事一致；`ai.test` 录制基线补新敌；每种敌人在至少 1 间房出现（加断言） | P3-08 |
| P5-02 ⏳ | 书阁 Boss「无名馆主」+ 终局区「深渊核心」5–6 间 + 最终 Boss「深渊见证者」+ 结局演出（清醒 / 窥视二选一） | `room-format.mjs`、`data/rooms.json`、`bestiary.json` / `ai.mjs`、`enemy.mjs`、`terrain.mjs`、`scenery.mjs`、`art.mjs`、`music.mjs`、`atlas.mjs`、`field-data.mjs`（MAP / BOSS_ROOMS）、`save.mjs`、`main.mjs`（结局模式）、`tests/*` golden | `weapon.mjs` | 门图无死区；两个 Boss 各 3 可学招式 + 考验本区能力；结局字幕页；`estimate-run` 主线 55–70 分钟 | P4-02 |
| P5-03 ⏳ | Boss 台词与疯狂分支（`lines.lowMadness / highMadness / phase2`），HUD 台词一行 | `bestiary.json` / `ai.mjs`、`presentation.mjs`、`veil-fx.mjs` | 其它 | 高疯狂只加台词 / 视觉，不惩罚低疯狂（GDD §7.3）有测试 | P5-02 |
| P5-04 ⏳ | 16 件饰品 + 4 遗物的获取途径铺设（Boss 固定掉落 / 隐藏房 / 旅人）与 `dropsFor` 的 `relics` 档 | `items.mjs`（掉落表 / 保底兑换材料）、`room-format.mjs`、`data/rooms.json`、`tests/items`、`tests/rooms` | 其它 | 关键装备不依赖低概率掉落（GDD §6.5）：每件有固定来源的断言 | P4-01、P5-02 |
| P5-05 ⏳ | 每区 +1 奖励房 / NPC 房，窥视隐藏门补齐（每区 ≥ 1） | `room-format.mjs`、`data/rooms.json`、`terrain.mjs`、`atlas.mjs`、`tests/rooms` | 其它 | 房间数 34–38；golden 冻结；无死区 | P5-02 |

### P6 · 节奏 / 遥测 / 打磨（预计 2 轮合并）

| 卡 | 目标 | 允许修改 | 禁止修改 | 验收 | 依赖 |
|---|---|---|---|---|---|
| P6-01 ⏳ | `tools/estimate-run.mjs` 时长估算 + `?telemetry=1` 遥测 + `tools/read-telemetry.mjs` | 新 `tools/*.mjs`、`main.mjs`（遥测写入）、`docs/work/acceptance.md` | 其它 | 估算 55–70 分钟；人工试玩 1 次后的逐房时长表贴进 acceptance | P5-02 |
| P6-02 ⏳ | 可访问性：按键重映射、震动开关、闪烁强度 | `src/platform/input.js`、`adventure.html`（设置面板）、`presentation.mjs`、`veil-fx.mjs`、`save.mjs`（设置） | 其它 | 三项各有测试或浏览器检查；映射存进存档 | — |
| P6-03 ⏳ | 音效补齐（武器技 ×5、NPC 开合、结局、核心区配乐）与 `forge-echo.py` 音色 | `tools/forge-echo.py`、`assets/resonance/`、`soundbank.mjs`、`music.mjs`、`main.mjs`（`soundOf`） | 其它 | `check-v1` 计数更新；无缺失文件 | P3-06、P4-03、P5-02 |
| P6-04 ⏳ | 平衡 pass：用遥测调敌人血量 / 疯狂增减 / 经济价格；`demo-v1.json` 数值改动附表 | `data/demo-v1.json`、`data/bestiary.json`、`data/items.json` 及其镜像与基线 | 代码逻辑 | 基线重录有说明；三条命令全过 | P6-01 |
| P6-05 ⏳ | 美术替换接口验证：用户提供图集后 `art.mjs` 裁切表 + `anim.mjs` 片段接入，矢量绘制保留为缺省 | `art.mjs`、`anim.mjs`、`poses.mjs`、`assets/manifest.json` | 其它 | `check-v1` 图片计数；`anim-preview` 可播；无图时回退矢量 | 用户美术到位 |

### P7 · 验收与发布（1 轮）

| 卡 | 目标 | 验收 |
|---|---|---|
| P7-01 ⏳ | 全流程 headless 跑通：`tools/playthrough.mjs` 用确定性输入脚本从房 0 到结局（允许跳过 Boss 的调试开关只在脚本里），截图每区 1 张 | 无异常；结局页可达；LOGS 为空 |
| P7-02 ⏳ | 人工试玩 2 人次（用户 + 1 位），对照 GDD §12.2 指标与本文第 3 节节奏表，问题回填 backlog | 指标表贴进 acceptance |
| P7-03 ⏳ | 发布整理：README「试玩 demo」节、`index.html` 入口加「开始冒险（约 1 小时）」、版本号 `0.3`、`docs/work/acceptance.md` 终版 | 推送 + 打 tag `v0.3-demo`（tag 由用户决定是否推） |

---

## 6. 并行分工与文件独占

原则：同一轮里卡片的两两「允许修改」集合不得有交集；有交集的排到不同轮，或由主代理先做交集文件的一次性接口改动再并行。

- **轮次 A（可同时派 3 个代理 + 主代理）**：P3-02（手札）、P3-03（试炼）、P3-04（音效：`forge-echo.py` / `soundbank.mjs` / `main.mjs` 一行）；主代理做 P3-01（moves 表 + 基线）。
- **轮次 B**：P3-05（能力，动 `motion / input / room-format / save / field-data / terrain / editor`）与 P3-07（圣钉 + 改装，动 `moves 表 / weapon / contact / main`）可并行；P3-06（武器技）等 P3-05 定下输入位后开工，与 P3-08（多敌）并行（`weapon/anim/poses` vs `game/enemy/contact/presentation`）。
- **轮次 C**：P4-01（饰品，`items / contact / weapon / veil / wardrobe`）与 P4-02（收集，`room-format / save / fieldbook / veil-fx`）与 P4-03（NPC 框架，新文件 + `main / presentation / save`）—— `save.mjs` 是 P4-02 与 P4-03 的交集，由主代理先在 P4-02 之前把 `p.lore` / `p.npc` 两个字段一次加好，之后两卡都不再动 `save.mjs`。
- **轮次 D**：P4-04 / P4-05 / P4-06 都只动 `npc.mjs / npc-view.mjs / items.mjs` 的不同函数——仍建议串行或由同一代理连做，避免同文件冲突；P5-01（敌人）可与 P4 系并行（`bestiary / ai / enemy / moves` 与 NPC 文件无交集，但 `data/rooms.json` 是 P5-01 与 P4-02 / P5-02 的交集，由主代理统一重写）。
- **`data/rooms.json`、`room-format.mjs` 的 DEFAULT_ROOMS、`tests/fixtures/gates.golden*.json`** 永远只由主代理或单一指定代理改；其它代理需要新房 / 新门时写进 swarm-status「接口请求」。
- 浏览器检查端口分配：8771 手札、8772 试炼、8773 编辑器、8774 NPC、8775 冒险全流程、8776 遥测；脚本只 `pkill` 自己的端口。

---

## 7. 完成定义（1 小时 demo 的 DoD）

1. `node --test tests/*.test.mjs`、`node tools/check-v1.mjs`、`node tools/check-adventure.mjs` 全过，测试数只增不减（当前 223）。
2. `tools/estimate-run.mjs` 主线估算 55–70 分钟；至少 1 次人工试玩逐房时长表贴进 acceptance。
3. 四区 + 终局区、4 + 1 Boss、4 NPC、5 近战（各 1 武器技）+ 4 枪（各 2 改装）、16 饰品 + 4 遗物、24 铭文 + 12 真相、24 敌人图鉴全部可在一周目内遇到 / 取得。
4. 三个新能力（二段跳 / 滑铲 / 下踢）各有教学房与至少 2 道应用门，获得后 10 分钟内有应用。
5. 结局可达成（清醒 / 窥视），死亡 / 存档 / 传送 / 商店 / 强化全流程无阻断。
6. 浏览器检查：`playthrough.mjs` 全程无异常；手札 / 试炼 / 编辑器 / NPC 面板检查脚本全部 PASS；未跑项为 0。
7. `README.md`「试玩 demo」节与 `docs/work/*` 四份文档与代码一致。

---

## 8. 风险与对策（在 GDD §14 基础上补充工程侧）

| 风险 | 对策 |
|---|---|
| 多敌实例（P3-08）牵一发动全身 | 先做接口登记（`interfaces.md` §3 `w.knights`），单敌房保持 `knights=[knight]` 让 223 项不变，再开群体房 |
| 加进度位漏改一处（FLAG_SPEC / MAP / golden / save） | P3-05 的验收列全五处；`check-adventure` 加「FLAGS 与 field-data.FLAG_SPEC 数量一致」断言 |
| 时长估算失真 | 遥测优先，估算工具只做粗校准；不加血拖时长 |
| 代理撞限额留半成品 | 卡片粒度控制在一次代理运行内可完成（≤ 1 小时）；失败先 `git status` 核对 |
| 美术未到位阻塞 | 所有绘制以矢量占位先跑通，图集到位只换 `art.mjs` 裁切表 |
| 内容量失控 | 按第 2 节砍量顺序执行；每轮合并后更新 backlog 的剩余预算 |
