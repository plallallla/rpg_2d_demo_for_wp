# 模块接口（主代理维护，最后更新 2026-12-22）

本文是并行代理之间的唯一合同。改接口先改这里，再改代码；任何人不得在自己负责范围之外的文件里改接口。

## 1. 运行时约定

- 纯 JS ES 模块（`.mjs`），无依赖，Node ≥ 20 跑测试，浏览器直接打开 HTML。画布 960×540，地面 y=450，60Hz 固定步长 `stepRoom(w, input, c)`。
- 坐标为脚点。配置只读自 `data/demo-v1.json`（下称 `c`），不在代码里写死数值。
- 输入对象 `input={pressed,held,axis,released}`，位标志：跳 1 / 冲刺 2 / 轻击 4 / 蓄力 8 / 枪 Q 16 / 左 32 / 右 64 / 交互 F 128 / 换武器 E 256 / 凝视 V 512 / 镇定 C 1024。浏览器侧 `src/platform/input.js` 的 `bindInput(active, canvas)` 返回 `{sample, clear, dispose}`，只在 `active()` 为真时采样。
- 事件：每帧开头清空 `w.events`，模块 push 字符串（`hit hurt swing warning pistol parry execute dash click pickup reward portal sedative rest archive veil-up veil-down witness echo wrong low mid high winch`）。表现层只读事件，不改模拟。
- 顿帧：`w.stop>0` 时 `stepRoom` 直接返回且 `tick` 不前进（单次按键会暂存到 `w.pending`）。测试里要多步几帧，否则输入会被吞。

## 2. 模块图（无环，箭头表示 import）

```
route.mjs ──► veil.mjs ──► contact.mjs
   │            │
   ▼            ▼
game.mjs ◄── enemy.mjs / weapon.mjs / save.mjs / veil-fx.mjs
   │
   ▼
presentation.mjs ◄── terrain.mjs / poses.mjs / vfx.mjs / feedback.mjs / art.mjs / scenery.mjs
   │
   ▼
main.mjs（冒险页）  trial-ui.mjs ◄── trial-view.mjs ◄── trials.mjs   fieldbook.mjs ◄── field-data.mjs
```

禁止反向依赖：`sim/*` 与 `contact.mjs` 不得 import 任何 adventure 模块；`route.mjs` 不得 import `game.mjs`；表现层不得被模拟层 import。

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
| `route.mjs` | `rooms enemies names trueNames weaknesses inscriptions progress() platforms(id) hiddenLedges(id) hiddenProp(id) bells lectern branchTarget(id,p,near) togglePin(p,room) gates(id,p) goal(id,p) travel(id,p,g) reward(id,p) shrine(id)` | 门 `g={x,y,to,label,lock}`，`to` 为房间号或 `'lever'`；`lock` 非空即锁 |
| `veil.mjs` | `LUCID WHISPER PEEK SUNK DEFAULTS cfg(c) CURSES curseName stageIndex syncVeil gain witness onShot onExecute onKill onMeleeHit useSedative rest advanceVeil` | 阶段：清醒 0–24 / 低语 25–49 / 窥视 50–74 / 沉沦 75–99，100 见证 |
| `contact.mjs` | `body intersects strike separate aim hurtHero weaknessOpen advice debugBoxes` | 所有受击走 `hurtHero`，倍率读 `w.veil.taken` |
| `enemy.mjs` | `createEnemy updateEnemy MOVES(内部) moveName(type,i) moveVeil(type,i) moveCount(type)` | 招式数据驱动，`veil:0/1/2` 为解锁层级（窥视 +1、沉沦 +2）；LCG 种子确定 |
| `weapon.mjs` | `updateWeapon(w,input,c) drawHero` | `WPN` 表目前仍在模块内（P1 迁出到数据） |
| `game.mjs` | `enter stepRoom layout close weapons elite` | 固定步更新顺序：输入 → stepMotion → separate → updateWeapon → updateEnemy → advanceVeil → 结算 |
| `save.mjs` | `SAVE_VERSION saveKey backupKey writeSave(storage,w) readSave(storage,c) clearSave(storage)` | 只存进度与配装，不存战斗帧 |
| `wardrobe.mjs` | `itemPool(c,slot) openWardrobe(c,w) wardrobeChanged(s,c) editWardrobe(s,code,c) commitWardrobe(s,c) drawWardrobe(ctx,s,c)` | 槽位 / 物品 / 预设全部读 `c` 数据表 |
| `trials.mjs` | `createTrial(c,{seed,wave,hp}) step(run,input,c) choose(run,c,id) pause resume togglePause summary waveInfo UPGRADES COMBO_WINDOW comboMult maxHp damageMul speedMul waveBonus available rollOffer readBest writeBest` | 纯模拟，phase `ready/fight/offer/paused/dead` |
| `trial-view.mjs` | `drawTrial(ctx,run,art,{debug,still,best}) trialHud(ctx,run,best)` | 复用 `paintGame` |
| `field-data.mjs` | 见 `grep ^export`：拓扑 / 可达 / 路径 / 解锁表 / 层高 / 录制 / 帧分析 | 纯计算，不触 DOM，不读真实存档；`recordFight(c,{type,script,weapon,ticks,madness})` |
| `soundbank.mjs` | `soundBank(manifest.sounds)` → `{scene(room,active), play(id)}` | 未知 id 忽略 |
| `music.mjs` | `createMusic()` → `{start, setRoom(r), mute(on)}` | |

## 6. P1 扩展点（新增模块必须遵守）

- **战斗数据驱动**：新模块 `src/adventure/moves.mjs` 读 `c.moves.*`（或新文件 `data/moves.json`），输出与 `enemy.MOVES` 同形状的表；`weapon.WPN` 与 `enemy.MOVES` 逐步迁出，旧调用方签名不变（渐进迁移，不推倒重写）。
- **动画框架**：`src/adventure/anim.mjs` 导出 `play(state, clip, tick)` / `sample(clip, frame)`，骨骼走 `poses.mjs`，flipbook 走 `art.mjs` 的图集裁切；`drawHero(ctx,w,drawActor)` 签名不变。
- **物理 / 关卡格式**：`src/adventure/room-format.mjs` 把 `route.platforms/hiddenLedges/bells/lectern/shrine` 背后的字面量搬到 `data/rooms.json`，`route.mjs` 改为读取；浏览器编辑器 `editor.html` + `src/adventure/editor.mjs` 只能产出同格式 JSON。
- 新页面必须在 `tools/check-adventure.mjs` 的页面列表里登记，本地引用文件都会被检查。
