# 模块接口（主代理维护，最后更新 2026-12-22）

本文是并行代理之间的唯一合同。改接口先改这里，再改代码；任何人不得在自己负责范围之外的文件里改接口。

## 1. 运行时约定

- 纯 JS ES 模块（`.mjs`），无依赖，Node ≥ 20 跑测试，浏览器直接打开 HTML。画布 960×540，地面 y=450，60Hz 固定步长 `stepRoom(w, input, c)`。
- 坐标为脚点。配置只读自数据表，不在代码里写死数值：`data/demo-v1.json`（下称 `c`，含 `moves` 块）、`data/items.json`（装备 / 经济，启动时 `applyItems(c, items)` 替换 `c.build.{slots,stats,items,presets}` 并挂 `c.economy` `c.lore`）、`data/rooms.json`（房间 / 门 / 机关，`route.mjs` 经 `room-format.compileRooms(DEFAULT_ROOMS)` 读表）。`data/moves.json` 是 `c.moves` 的镜像，由 `check-v1` 校验三处一致。
- 输入对象 `input={pressed,held,axis,released}`，位标志：跳 1 / 冲刺 2 / 轻击 4 / 蓄力 8 / 枪 Q 16 / 左 32 / 右 64 / 交互 F 128 / 换武器 E 256 / 凝视 V 512 / 镇定 C 1024。浏览器侧 `src/platform/input.js` 的 `bindInput(active, canvas)` 返回 `{sample, clear, dispose}`，只在 `active()` 为真时采样。
- 事件：每帧开头清空 `w.events`，模块 push 字符串（`hit hurt swing warning pistol parry execute dash click pickup reward portal sedative rest archive veil-up veil-down witness echo wrong low mid high winch`）。表现层只读事件，不改模拟。
- 顿帧：`w.stop>0` 时 `stepRoom` 直接返回且 `tick` 不前进（单次按键会暂存到 `w.pending`）。测试里要多步几帧，否则输入会被吞。

## 2. 模块图（无环，箭头表示 import）

```
room-format.mjs ──► route.mjs ──► veil.mjs ──► contact.mjs
                      │            │
                      ▼            ▼
moves.mjs ──────► game.mjs ◄── enemy.mjs / weapon.mjs / save.mjs / veil-fx.mjs
                      │
                      ▼
items.mjs ──┬─► presentation.mjs ◄── terrain.mjs / poses.mjs ◄── anim.mjs / vfx.mjs / feedback.mjs / art.mjs / scenery.mjs
            │        │
            │        ▼
            └──► main.mjs（冒险页）  trial-ui.mjs ◄── trial-view.mjs ◄── trials.mjs   fieldbook.mjs ◄── field-data.mjs
                                   editor.mjs（editor.html）   anim-preview.mjs（anim-preview.html，只用 anim / art）
```

禁止反向依赖：`sim/*` 与 `contact.mjs` 不得 import 任何 adventure 模块；`route.mjs` 不得 import `game.mjs`；表现层不得被模拟层 import；`moves.mjs` `room-format.mjs` `items.mjs` 是纯数据层，不得 import 模拟或表现层（`items.mjs` 只为掉落归属 import `route.mjs` 的 `rooms`）。

## 3. 世界对象 `w`（game.mjs `enter(c, p, room, weapon, build)` 创建）

| 字段 | 说明 |
|---|---|
| `tick` | 整数帧 |
| `room` | 0–7 房间号（`route.rooms`） |
| `hero` | `{x,y,vx,vy,facing,grounded,dashing,hp,invulnerableUntil}`，另有 `player` 状态（`coyoteUntil/dashEnd/dashReadyAt/bufferedUntil`） |
| `knight` | 当前敌人或 `null`（`enemy.createEnemy(type)`） |
| `weapon` / `wp` | 当前武器 id 与武器状态 `{act, cd, until, hit, ...}` |
| `ammo` | 手枪弹药 |
| `progress` | 探索进度 `p`（见 §4） |
| `veil` | 预先算好的疯狂倍率 `{index,id,name,cap,next,taken,gun,dealt,parryWindow}`，**只读**，由 `veil.syncVeil` 每帧刷新 |
| `events` | 本帧事件 |
| `physics` | `{...c, room:{...c.room, oneWay:[...]}}`，`layout()` 每次阶段变化重建 |
| `result` | `undefined` / `'won'` / `'lost'` |

## 4. 进度对象 `p`（`route.progress()` 创建，`save.mjs` 持久化）

结构字段：`key wing bridge shortcut archive bells(0–3) cleared[] lamps[] visited[] pins[]`。
运行字段：`madness cursed curses[] sedatives truenames[] pickups[]`。
`enter()` 会补齐缺失的运行字段（手札 / 试炼构造的进度可以只有结构字段）。

## 5. 各模块公开接口

| 模块 | 导出 | 备注 |
|---|---|---|
| `route.mjs` | `rooms enemies names trueNames weaknesses inscriptions progress() platforms(id) hiddenLedges(id) hiddenProp(id) bells lectern branchTarget(id,p,near) togglePin(p,room) gates(id,p) goal(id,p) travel(id,p,g) reward(id,p) shrine(id)` | 全部由 `compileRooms(DEFAULT_ROOMS)` 生成，模块内不再有字面量；门 `g={x,y,to,label,lock}`，`to` 为房间号或 `'lever'`；`lock` 非空即锁 |
| `room-format.mjs` | `FLAGS SOUNDS SECRET_KINDS CONDITION_KEYS DEFAULT_ROOMS conditionMet(cond,p) validateRooms(data) compileRooms(source)` → `{rooms,enemies,names,trueNames,weaknesses,inscriptions,platforms,hiddenLedges,hiddenProp,bells,lectern,gates,goal,travel,reward,shrine,branchTarget}` | `data/rooms.json` 必须与 `DEFAULT_ROOMS` 逐字节等价（`check-adventure` 断言）；编辑器只产出同格式；条件 `{flag,not,bells,bellsBelow,cleared}` |
| `veil.mjs` | `LUCID WHISPER PEEK SUNK DEFAULTS cfg(c) CURSES curseName stageIndex syncVeil gain witness onShot onExecute onKill onMeleeHit useSedative rest advanceVeil` | 阶段：清醒 0–24 / 低语 25–49 / 窥视 50–74 / 沉沦 75–99，100 见证 |
| `contact.mjs` | `body intersects strike separate aim hurtHero weaknessOpen advice debugBoxes` | 所有受击走 `hurtHero`，倍率读 `w.veil.taken` |
| `moves.mjs` | `DEFAULT_TABLE actTick(e,m) KINDS validateTable(t,where) moveTable(c,type) weaponTable(c,id) runMove(e,w,m)` | 10 种行为 `lunge strike sweep slam cleave wave shot volley echo leap`；表在 `c.moves={enemies,weapons}`，`data/moves.json` 与 `DEFAULT_TABLE` 是镜像，`check-v1` 校验三处一致；`runMove` 是敌人招式的唯一执行入口 |
| `enemy.mjs` | `createEnemy updateEnemy drawEnemy moveName(type,i) moveVeil(type,i) moveCount(type)` | 招式全部来自 `moveTable(w?.physics,type)`，`veil:0/1/2` 为解锁层级（窥视 +1、沉沦 +2）；LCG 种子确定 |
| `weapon.mjs` | `updateWeapon(w,input,c) drawHero(ctx,w,drawActor)` | 武器表来自 `weaponTable(c,id)`；`drawHero` 签名不变，姿势经 `poses.mjs` 走 `anim.sample` |
| `game.mjs` | `enter stepRoom layout close weapons elite` | 固定步更新顺序：输入 → stepMotion → separate → updateWeapon → updateEnemy → advanceVeil → 结算；`reward` 事件 = 敌人死亡（同时写 `w.ashes`） |
| `save.mjs` | `SAVE_VERSION saveKey backupKey writeSave(storage,w) readSave(storage,c) clearSave(storage)` | 只存进度与配装，不存战斗帧 |
| `wardrobe.mjs` | `itemPool(c,slot) openWardrobe(c,w) wardrobeChanged(s,c) editWardrobe(s,code,c) commitWardrobe(s,c) drawWardrobe(ctx,s,c)` | 槽位 / 物品 / 预设全部读 `c.build`；状态 `s.bag` 由 `main.mjs` 挂上，`drawWardrobe` 据此在标题行显示 `余烬 N` |
| `items.mjs` | `LIMITS applyItems(c,data) loadItems(url) validateItems(data,limits,raw) itemCost sourceOf shopStock dropPool(data,foe) dropsFor(data,foe,rng) newBag canAfford buy earn dropStain(bag,where) recoverStain(bag,stain) atStain(stain,room,x,y)` | 纯数据 + 纯函数；`dropsFor` 按敌人类型掉 2–5 / 6–12 / 9–16 / 40–60 余烬 + 40% 专属物品；`dropStain` 死亡清零并记 `{room,x,y,amount}`，`atStain` 判定 |dx|<36、|dy|<64 |
| `anim.mjs` | `BONES BONE_NAMES ROOT_KEYS defineClip sample(clip,tick,opt) blend play(state,clip,tick) defineFlip frameAt drawFlip atlasFlip hunterFlip foesFlip RUN runFrames CLIP_NAMES heroClips joints stickPose boneSegments drawSkeleton` | 12 个主角片段 `idle run jump fall flip land dash hurt light heavy execute aim`；`sample` 是骨骼与 flipbook 的统一采样器；`poses.mjs` 只消费 `heroClips/sample/blend/stickPose` |
| `art.mjs` | `backgrounds sheets frameRect(id) frameIds(sheet) loadArt stamp bloom drawPlate` | `frameRect/frameIds` 供 flipbook 裁切 |
| `trials.mjs` | `createTrial(c,{seed,wave,hp}) step(run,input,c) choose(run,c,id) pause resume togglePause summary waveInfo UPGRADES COMBO_WINDOW comboMult maxHp damageMul speedMul waveBonus available rollOffer readBest writeBest` | 纯模拟，phase `ready/fight/offer/paused/dead` |
| `trial-view.mjs` | `drawTrial(ctx,run,art,{debug,still,best}) trialHud(ctx,run,best)` | 复用 `paintGame` |
| `field-data.mjs` | 见 `grep ^export`：拓扑 / 可达 / 路径 / 解锁表 / 层高 / 录制 / 帧分析 | 纯计算，不触 DOM，不读真实存档；`recordFight(c,{type,script,weapon,ticks,madness})` |
| `soundbank.mjs` | `soundBank(manifest.sounds)` → `{scene(room,active), play(id)}` | 未知 id 忽略 |
| `music.mjs` | `createMusic()` → `{start, setRoom(r), mute(on)}` | |

## 6. P1 已落地（2026-12-22）与 P2 扩展点

- **战斗数据驱动**（3669382）：招式与武器表在 `c.moves`，`moves.mjs` 的 `KINDS` 是全部行为种类；新敌人 / 新武器 = 在 `demo-v1.json` 的 `moves` 块加条目并同步 `data/moves.json`（`check-v1` 会校验三处一致）。新行为种类才改 `moves.mjs`。AI 框架（选招权重 / 距离条件 / 连招链）应作为表的新字段加在每条招式上，`enemy.updateEnemy` 只读表。
- **动画框架**（b7f2f03）：新片段用 `defineClip` 定义后加进 `heroClips()`，`CLIP_NAMES` 顺序即预览页清单；敌人骨骼片段同样走 `sample`，不要在 `poses.mjs` 里写字面量姿势。新图集帧在 `art.mjs` 的 frames 表登记后 `frameIds/frameRect` 自动可用。
- **关卡格式 + 编辑器**（0b9627c）：新房间先在 `room-format.DEFAULT_ROOMS` 加条目，再用 `editor.html` 导出覆盖 `data/rooms.json`（两者必须逐字节一致）。`route.mjs` 不再接受手写字面量。
- **装备 / 经济**（393d15c + be193d3）：新物品只加 `data/items.json`；`validateItems` 的上限在 `LIMITS`（18 槽 / 60 物品 / 6 预设 / 每槽 3 件），超过要连 `LIMITS` 和测试一起改，不能静默放宽。
- 新页面必须在根目录（`check-adventure` 自动扫描 `*.html`），本地引用文件都会被检查；页面启动时 `fetch` 的数据表要像 `items.json` 那样在 `check-adventure` 里显式校验。

## 7. 经济运行时约定（`main.mjs`，后续商店 / 消耗点代理必须遵守）

- 袋子 `bag={currency,owned[],stain}` 存浏览器 `localStorage['abyss.bag']`，与冒险存档 `save.mjs` 分开，跨局保留；`stain` 为 `null` 或 `{room,x,y,amount}`。
- 击杀：`w.events` 含 `reward` 时 `collectDrops()` → `dropsFor(c, foes[w.room], rng)` → `earn` → `saveBag()`，弹 toast。
- 死亡：`pause('lost')` 时 `dropStain()` 清空 `currency`，记下 `{room,x,y}`；同房走近（`atStain`）即 `recoverStain()`；再次死亡前未回收则随新 `dropStain` 覆盖丢失（GDD §5.1）。
- 花费只走 `items.buy(bag,id,data)`（内部 `canAfford`），不要直接改 `bag.currency`；改完必须 `saveBag()`。
- 试炼页 `trials.html` 目前**未**接经济（不读不写袋子）；若接入，按同样约定走 `items.mjs`。
