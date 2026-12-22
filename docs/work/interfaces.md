# 模块接口（主代理维护，最后更新 2026-12-22，P2 E / F 已合并）

本文是并行代理之间的唯一合同。改接口先改这里，再改代码；任何人不得在自己负责范围之外的文件里改接口。

## 1. 运行时约定

- 纯 JS ES 模块（`.mjs`），无依赖，Node ≥ 20 跑测试，浏览器直接打开 HTML。画布 960×540，地面 y=450，60Hz 固定步长 `stepRoom(w, input, c)`。
- 坐标为脚点。配置只读自数据表，不在代码里写死数值：`data/demo-v1.json`（下称 `c`，含 `moves` 块）、`data/items.json`（装备 / 经济，启动时 `applyItems(c, items)` 替换 `c.build.{slots,stats,items,presets}` 并挂 `c.economy` `c.lore`）、`data/rooms.json`（房间 / 门 / 机关，`route.mjs` 经 `room-format.compileRooms(DEFAULT_ROOMS)` 读表）、`data/bestiary.json`（敌人图鉴，页面启动时 `c.bestiary = validateBestiary(bestiary, c.moves)`；`ai.mjs` 内置同一份 `DEFAULT_BESTIARY` 作缺省）。`data/moves.json` 是 `c.moves` 的镜像，由 `check-v1` 校验三处一致；`bestiary.json` 与 `DEFAULT_BESTIARY` 由 `check-v1` 校验 deepEqual。
- 输入对象 `input={pressed,held,axis,released}`，位标志：跳 1 / 冲刺 2 / 轻击 4 / 蓄力 8 / 枪 Q 16 / 左 32 / 右 64 / 交互 F 128 / 换武器 E 256 / 凝视 V 512 / 镇定 C 1024 / **换枪 X 或滚轮 2048**（P2）。数字键 1–5 近战直选（`w.switchTo`，空闲时换）、6–8 枪械直选（`w.gunTo`，立即换）在 `main.mjs` 处理，不占位。浏览器侧 `src/platform/input.js` 的 `bindInput(active, canvas)` 返回 `{sample, clear, dispose}`，只在 `active()` 为真时采样。
- 事件：每帧开头清空 `w.events`，模块 push 字符串（`hit hurt swing warning pistol parry execute dash click pickup reward portal sedative rest archive veil-up veil-down witness echo wrong low mid high winch ward break`；P2 新增 `ward` 魂灯庇护抵挡、`break` 破部位硬直）。表现层只读事件，不改模拟。
- 顿帧：`w.stop>0` 时 `stepRoom` 直接返回且 `tick` 不前进（单次按键会暂存到 `w.pending`）。测试里要多步几帧，否则输入会被吞。

## 2. 模块图（无环，箭头表示 import）

```
room-format.mjs ──► route.mjs ──► veil.mjs ──► contact.mjs
                      │            │
                      ▼            ▼
moves.mjs ──┬──► ai.mjs ──► game.mjs ◄── enemy.mjs / weapon.mjs / save.mjs / veil-fx.mjs / trials.mjs
            │      │          │
            │      ▼          ▼
            └──► contact  items.mjs ──┬─► presentation.mjs ◄── terrain.mjs / poses.mjs ◄── anim.mjs / vfx.mjs / feedback.mjs / art.mjs / scenery.mjs / music.mjs
                                      │        │
                                      │        ▼
                                      └──► main.mjs（冒险页）  trial-ui.mjs ◄── trial-view.mjs ◄── trials.mjs   fieldbook.mjs ◄── field-data.mjs ──► atlas.mjs
                                   editor.mjs（editor.html）   anim-preview.mjs（anim-preview.html，只用 anim / art）
```

禁止反向依赖：`sim/*` 与 `contact.mjs` 不得 import 任何 adventure 模块；`route.mjs` 不得 import `game.mjs`；表现层不得被模拟层 import；`moves.mjs` `room-format.mjs` `items.mjs` 是纯数据层，不得 import 模拟或表现层（`items.mjs` 只为掉落归属 import `route.mjs` 的 `rooms` 与 `ai.mjs` 的 `foe` 读 tier）。`ai.mjs` 是纯决策层：只 import `moves.mjs`，不碰 DOM，不读 `w`（`decide(w,e,…)` 只读 `w.tick` / `w.hero` / `w.veil`）。

## 3. 世界对象 `w`（game.mjs `enter(c, p, room, weapon='blade', build, gun='pistol')` 创建）

| 字段 | 说明 |
|---|---|
| `tick` | 整数帧 |
| `room` | 0–23 房间号（`route.rooms`） |
| `hero` | `{x,y,vx,vy,facing,grounded,dashing,hp,invulnerableUntil}`，另有 `player` 状态（`coyoteUntil/dashEnd/dashReadyAt/bufferedUntil`） |
| `knight` | 当前敌人或 `null`（`enemy.createEnemy(type, c)`，数值来自 `c.bestiary`；`e.fly` 悬空高度、`e.gaze` 凝视加疯、`e.armour` 正面有甲、`e.rng` LCG） |
| `weapon` / `wp` | 当前近战 id（`blade great spear chain fists`）与武器状态 `{act, cd, until, hit, ...}`；`switchTo` / `swapUntil` 是待换的近战 |
| `gun` / `gunSpec` | 当前枪械 id（`pistol scatter rifle`）与 `gunTable(c, gun)` 规格；`gunTo` / `gunSwapUntil` 是待换的枪（X / 滚轮 / 6–8） |
| `ward` | 魂灯庇护：本房 `wardRooms(room)` 列出的魂灯全亮才为真，抵挡一次伤害后消耗（事件 `ward`） |
| `ammo` | 弹药（上限 6；散炮一次耗 2） |
| `progress` | 探索进度 `p`（见 §4） |
| `veil` | 预先算好的疯狂倍率 `{index,id,name,cap,next,taken,gun,dealt,parryWindow}`，**只读**，由 `veil.syncVeil` 每帧刷新 |
| `events` | 本帧事件 |
| `physics` | `{...c, room:{...c.room, oneWay:[...]}}`，`layout()` 每次阶段变化重建 |
| `result` | `undefined` / `'won'` / `'lost'` |

## 4. 进度对象 `p`（`route.progress()` 创建，`save.mjs` 持久化）

结构字段：`key wing bridge shortcut archive bells(0–3) cleared[] lamps[] visited[] pins[]` + P2 捷径开关 `catacomb`（骨窖吊闸）`belfry`（钟腹绞轮）`stacks`（书阁暗门）。
运行字段：`madness cursed curses[] sedatives truenames[] pickups[]`。
`enter()` 会补齐缺失的运行字段（手札 / 试炼构造的进度可以只有结构字段）。

## 5. 各模块公开接口

| 模块 | 导出 | 备注 |
|---|---|---|
| `route.mjs` | `rooms enemies names trueNames weaknesses inscriptions progress() platforms(id) hiddenLedges(id) hiddenProp(id) bells bellsHome lectern lecternHome branchTarget(id,p,near) togglePin(p,room) gates(id,p) goal(id,p) travel(id,p,g) reward(id,p) shrine(id)` + P2 每房一景表 `regions types plates scenes tracks mapPoints gateDefs shortcuts` + `wards wardRooms(id) wardOf(id)` | 全部由 `compileRooms(DEFAULT_ROOMS)` 生成，模块内不再有字面量；门 `g={x,y,to,label,lock}`，`to` 为房间号或 `'lever'`；`lock` 非空即锁；`wardOf(id)` 给出 `id` 所在区域 Boss 的庇护魂灯列表（HUD 用），无 Boss 的区域为 `[]` |
| `room-format.mjs` | `FLAGS SOUNDS SECRET_KINDS CONDITION_KEYS REGIONS TYPES BACKGROUNDS SCENES TRACKS BOSSES MAP DEFAULT_ROOMS conditionMet(cond,p) validateRooms(data) compileRooms(source)` → `{rooms,enemies,names,trueNames,weaknesses,inscriptions,bells,bellsHome,lectern,lecternHome,regions,types,plates,scenes,tracks,mapPoints,gateDefs,shortcuts,wards,wardRooms,wardOf,platforms,hiddenLedges,hiddenProp,shrine,gates,travel,reward,goal,branchTarget}` | `data/rooms.json` 必须与 `DEFAULT_ROOMS` deepEqual（`check-adventure` 断言；文件是 `JSON.stringify(DEFAULT_ROOMS,null,2)+'\n'`）；每房必填 `name region type background scene music map:[col,row]`；Boss 房必填 `ward:[魂灯房间号…]`（同区域存档房），存档房必填 `shrine`；`FLAGS` 末尾是 `catacomb belfry stacks`；条件 `{flag,not,bells,bellsBelow,cleared}` |
| `veil.mjs` | `LUCID WHISPER PEEK SUNK DEFAULTS cfg(c) CURSES curseName stageIndex syncVeil gain witness onShot onExecute onKill onMeleeHit useSedative rest advanceVeil` | 阶段：清醒 0–24 / 低语 25–49 / 窥视 50–74 / 沉沦 75–99，100 见证 |
| `contact.mjs` | `body intersects strike separate aim hurtHero weaknessOpen advice debugBoxes` | 所有受击走 `hurtHero`，倍率读 `w.veil.taken`；`aim()` 按 `w.gunSpec`（散炮弹丸 / 长瞳蓄力）；`weaknessOpen` 读图鉴 `weak`（states / moves / behind） |
| `moves.mjs` | `DEFAULT_TABLE actTick(e,m) KINDS validateTable(t,where) moveTable(c,type) weaponTable(c,id) gunTable(c,id) meleeIds(c) gunIds(c) runMove(e,w,m)` | 12 种行为 `lunge strike sweep slam cleave wave shot volley echo leap dive hop`；表在 `c.moves={enemies,weapons,guns}`，`data/moves.json` 与 `DEFAULT_TABLE` 是镜像，`check-v1` 校验三处一致；`runMove` 是敌人招式的唯一执行入口；`weapons` 五把近战、`guns` 三把枪（`cost parryCost parryWindow pellets/spread/falloff 或 charge/near/mark`） |
| `ai.mjs`（P2） | `DEFAULT_BESTIARY bestiary(c) foe(c,type) isBoss(type,c) isElite(type,c) DEFAULT_PHASE rnd(e) tierOf decide(w,e,list,ad,c) markUsed keepDistance parryTicks windMul cooldown nextChain breaks validateBestiary(data,moves)` | 图鉴字段：`name trueName role tier hp sp keep cd seed spawn fly gaze armour elite ai{approach,parryTicks,pick[],chains[],breaks[],phase2} weak{states,moves,behind} weakness inscription`；`decide` 返回招式下标或 -1（先 forced 规则再加权抽签，随机只走 `e.rng`）；`validateBestiary` 校验结构、招式引用、Boss 的 `phase2`；叙事字段（name / trueName / weakness / inscription）必须与 `rooms.json` 的 `foes` 一致（`check-adventure` 断言） |
| `enemy.mjs` | `createEnemy(type,c) updateEnemy drawEnemy moveName(type,i) moveVeil(type,i) moveCount(type)` | 只保留状态机（idle → wind → act → rec）与执行；选招走 `ai.decide`，数值来自 `foe(c,type)`；招式全部来自 `moveTable(c,type)`，`veil:0/1/2` 为解锁层级；11 种新敌人各有矢量绘制 |
| `weapon.mjs` | `updateWeapon(w,input,c) drawHero(ctx,w,drawActor) drawLoadout(ctx,w,c)` | 近战表 `weaponTable(c,id)`、枪械表 `gunTable(c,id)`；链刃横扫、拳套命中 −2 疯狂、散炮 5 弹丸、长瞳按住蓄力瞄准（`act:'aim'`）；`drawLoadout` 画左下 8 格装备栏 + 弹药条（y 484–518）；`drawHero` 签名不变 |
| `game.mjs` | `enter stepRoom layout close weapons guns elite` | 固定步更新顺序：输入 → stepMotion → separate → updateWeapon → updateEnemy → advanceVeil → 结算；`reward` 事件 = 敌人死亡（`onKill` 按图鉴 elite 降疯）；`pressed&2048` 换枪（立即，事件 `click`）；过门 `enter(..., w.weapon, w.build, w.gun)` 保留枪械 |
| `save.mjs` | `SAVE_VERSION saveKey backupKey writeSave(storage,w) readSave(storage,c) clearSave(storage)` | 只存进度与配装，不存战斗帧；Boss 房按 `isBoss(type)` 推出（不可留在 `cleared`，也不作退回房）；归一化保留 `catacomb/belfry/stacks`，无 `visited` 的旧档按开关补足迹 |
| `wardrobe.mjs` | `itemPool(c,slot) openWardrobe(c,w) wardrobeChanged(s,c) editWardrobe(s,code,c) commitWardrobe(s,c) drawWardrobe(ctx,s,c)` | 槽位 / 物品 / 预设全部读 `c.build`；状态 `s.bag` 由 `main.mjs` 挂上，`drawWardrobe` 据此在标题行显示 `余烬 N` |
| `items.mjs` | `LIMITS applyItems(c,data) loadItems(url) validateItems(data,limits,raw) itemCost sourceOf shopStock dropPool(data,foe) dropsFor(data,foe,rng) newBag canAfford buy earn dropStain(bag,where) recoverStain(bag,stain) atStain(stain,room,x,y)` | 纯数据 + 纯函数；`dropsFor` 掉落表只登记四档 `hound/guard/seer/boss`，其它敌人按图鉴 `tier` 回退到同档（2–5 / 6–12 / 9–16 / 40–60 余烬 + 40% 该档专属物品）；`dropStain` 死亡清零并记 `{room,x,y,amount}`，`atStain` 判定 |dx|<36、|dy|<64 |
| `anim.mjs` | `BONES BONE_NAMES ROOT_KEYS defineClip sample(clip,tick,opt) blend play(state,clip,tick) defineFlip frameAt drawFlip atlasFlip hunterFlip foesFlip RUN runFrames CLIP_NAMES heroClips joints stickPose boneSegments drawSkeleton` | 12 个主角片段 `idle run jump fall flip land dash hurt light heavy execute aim`；`sample` 是骨骼与 flipbook 的统一采样器；`poses.mjs` 只消费 `heroClips/sample/blend/stickPose` |
| `art.mjs` | `backgrounds sheets frameRect(id) frameIds(sheet) loadArt stamp bloom drawPlate` | `frameRect/frameIds` 供 flipbook 裁切 |
| `trials.mjs` | `createTrial(c,{seed,wave,hp}) step(run,input,c) choose(run,c,id) pause resume togglePause summary waveInfo UPGRADES COMBO_WINDOW comboMult maxHp damageMul speedMul waveBonus available rollOffer readBest writeBest` | 纯模拟，phase `ready/fight/offer/paused/dead` |
| `trial-view.mjs` | `drawTrial(ctx,run,art,{debug,still,best}) trialHud(ctx,run,best)` | 复用 `paintGame` |
| `field-data.mjs` | 见 `grep ^export`：拓扑 / 可达 / 路径 / 解锁表 / 层高 / 录制 / 帧分析 | 纯计算，不触 DOM，不读真实存档；`recordFight(c,{type,script,weapon,ticks,madness})` |
| `soundbank.mjs` | `soundBank(manifest.sounds)` → `{scene(room,active), play(id)}` | 未知 id 忽略 |
| `music.mjs` | `bank createMusic()` → `{start, setRoom(r), mute(on)}` | 配乐按房号取 `tracks[id]`（`outer graveyard cloister tower bridge boss water archive chapel relic crypt bossCrypt belfry bossBelfry stacks`） |
| `scenery.mjs` / `art.mjs` / `atlas.mjs` | `scenePainters drawScenery` / `sheets backgrounds backgrounds` / `drawAtlas` | 场景按 `scenes[id]`、背景按 `plates[id]` 取；atlas 画 Tab 探索地图（24 节点） |

## 6. P1 已落地（2026-12-22）与 P2 扩展点

- **战斗数据驱动**（3669382）：招式与武器表在 `c.moves`，`moves.mjs` 的 `KINDS` 是全部行为种类；新敌人 / 新武器 = 在 `demo-v1.json` 的 `moves` 块加条目并同步 `data/moves.json`（`check-v1` 会校验三处一致）。新行为种类才改 `moves.mjs`。AI 框架（选招权重 / 距离条件 / 连招链）应作为表的新字段加在每条招式上，`enemy.updateEnemy` 只读表。
- **动画框架**（b7f2f03）：新片段用 `defineClip` 定义后加进 `heroClips()`，`CLIP_NAMES` 顺序即预览页清单；敌人骨骼片段同样走 `sample`，不要在 `poses.mjs` 里写字面量姿势。新图集帧在 `art.mjs` 的 frames 表登记后 `frameIds/frameRect` 自动可用。
- **关卡格式 + 编辑器**（0b9627c）：新房间先在 `room-format.DEFAULT_ROOMS` 加条目，再用 `editor.html` 导出覆盖 `data/rooms.json`（两者必须逐字节一致）。`route.mjs` 不再接受手写字面量。P2 起 Boss 房的 `ward`（魂灯庇护表）在编辑器里是多选（`wardEditor()`，42567ae），选项按同区域带 `shrine` 的房间推导，与 `validateRooms` 判据一致。
- **装备 / 经济**（393d15c + be193d3）：新物品只加 `data/items.json`；`validateItems` 的上限在 `LIMITS`（18 槽 / 60 物品 / 6 预设 / 每槽 3 件），超过要连 `LIMITS` 和测试一起改，不能静默放宽。
- 新页面必须在根目录（`check-adventure` 自动扫描 `*.html`），本地引用文件都会被检查；页面启动时 `fetch` 的数据表要像 `items.json` 那样在 `check-adventure` 里显式校验。

## 6b. P2 已落地（2026-12-22）与扩展点

- **敌人图鉴 + AI 框架**（6a74122，代理 E）：新敌人 = `data/bestiary.json` 加条目（并同步 `ai.mjs` 的 `DEFAULT_BESTIARY`）+ `demo-v1.json` moves 块加招式（同步 `data/moves.json`）+ `enemy.mjs` 加矢量绘制 + `rooms.json` 的 `foes` 写叙事（真名 / 弱点 / 铭文必须与图鉴一致）。选招权重、距离条件、连招链、破部位、二阶段全是图鉴数据，不改 `enemy.mjs`。
- **8 把武器**（6a74122）：新近战 / 枪械只在 moves 表加条目；`meleeIds/gunIds` 的顺序即数字键与 HUD 顺序（近战上限 5、枪械上限 3，超出要连 `main.mjs` 的 Digit 处理一起改）。
- **24 间房**（152657d，代理 F）：新房间先在 `DEFAULT_ROOMS` 加条目，用 `JSON.stringify(DEFAULT_ROOMS,null,2)+'\n'` 重写 `data/rooms.json`；表现层按房号取表（`plates/scenes/tracks/mapPoints`），`terrain.mjs` 的 `CANDLES/LAMPS` 常量要同步补到新房号；`field-data.mjs` 的 `FLAG_SPEC` / `BOSS_ROOMS` 与 `save.mjs` 的 `impliedRooms` 在加进度位时一起改。
- **魂灯庇护**（152657d）：按 Boss 房 `ward` 表判定；加新 Boss 房必须声明 `ward`（同区域存档房），HUD 自动按 `wardOf(room)` 画槽位。
- 掉落档：新敌人必须在图鉴填 `tier`（`hound/guard/seer/boss`），否则不掉余烬。

## 7. 经济运行时约定（`main.mjs`，后续商店 / 消耗点代理必须遵守）

- 袋子 `bag={currency,owned[],stain}` 存浏览器 `localStorage['abyss.bag']`，与冒险存档 `save.mjs` 分开，跨局保留；`stain` 为 `null` 或 `{room,x,y,amount}`。
- 击杀：`w.events` 含 `reward` 时 `collectDrops()` → `dropsFor(c, enemies[w.room] || 'hound', rng)`（内部按图鉴 tier 归档）→ `earn` → `saveBag()`，弹 toast。
- 死亡：`pause('lost')` 时 `dropStain()` 清空 `currency`，记下 `{room,x,y}`；同房走近（`atStain`）即 `recoverStain()`；再次死亡前未回收则随新 `dropStain` 覆盖丢失（GDD §5.1）。
- 花费只走 `items.buy(bag,id,data)`（内部 `canAfford`），不要直接改 `bag.currency`；改完必须 `saveBag()`。
- 试炼页 `trials.html` 目前**未**接经济（不读不写袋子）；若接入，按同样约定走 `items.mjs`。
