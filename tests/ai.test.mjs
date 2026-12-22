import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createEnemy, drawEnemy, moveCount} from '../src/adventure/enemy.mjs'
import {decide, nextChain, isBoss, isElite, foe, bestiary, validateBestiary, DEFAULT_BESTIARY, parryTicks, windMul, cooldown, weakOpen} from '../src/adventure/ai.mjs'
import {moveTable, weaponTable, gunTable, meleeIds, gunIds, validateTable, KINDS, DEFAULT_TABLE} from '../src/adventure/moves.mjs'
import {aim, weaknessOpen} from '../src/adventure/contact.mjs'
import {drawHero, drawLoadout} from '../src/adventure/weapon.mjs'
import {enter, stepRoom, weapons, guns, elite} from '../src/adventure/game.mjs'
import {readSave, writeSave} from '../src/adventure/save.mjs'
import {enemies, progress} from '../src/adventure/route.mjs'
import {waveInfo} from '../src/adventure/trials.mjs'

// ── 测试驱动：平地竞技场（清空石台）、固定脚本、逐帧快照 → sha1 摘要（与 ai.mjs / enemy.mjs 重构前用旧代码录下的基线比对）──
// 与房间布局无关：房间 0 + 自建敌人 + 每帧清空 oneWay，只量敌人 / 武器行为。
const cfg = JSON.parse(readFileSync(new URL('../data/demo-v1.json', import.meta.url), 'utf8'))
const STILL = {axis: 0, held: 0, pressed: 0, released: 0}
// 站位脚本：observe 走到 140 内站桩；parry 金环亮才按 Q、硬直就 J；assault 贴身每 11 帧轻击；flee 始终拉开 260
function choreograph(mode, w) {
  const e = w.knight, h = w.hero
  if (!e || w.result) return STILL
  const dx = e.x - h.x, ad = Math.abs(dx), toward = dx >= 0 ? 1 : -1
  const i = {axis: 0, held: 0, pressed: 0, released: 0}
  const ready = !w.wp || (w.wp.act === 'idle' && (w.wp.cd || 0) <= 0)
  const stunned = (e.executeUntil || 0) > w.tick
  if (mode === 'observe') { if (ad > 140) i.axis = toward; return i }
  if (mode === 'flee') { if (ad < 260) i.axis = -toward; return i }
  if (ad > 160) i.axis = toward
  if (mode === 'parry') {
    if (e.parryOpen && ready && ad <= 230 && w.ammo > 0) i.pressed |= 16
    if (stunned) { if (ad > 96) i.axis = toward; else if (ready) i.pressed |= 4 }
    return i
  }
  if (ad > 110) i.axis = toward; else if (ready && w.tick % 11 === 0) i.pressed |= 4
  return i
}
function snap(w) {
  const e = w.knight
  return {tick: w.tick, state: e ? e.state : 'none', phase: e ? e.phase : 1, move: e ? e.move : 0, moveId: e ? e.moveId : null,
    remain: e ? Math.max(0, e.until - w.tick) : 0, warn: e ? Math.round(e.warn * 1000) / 1000 : 0,
    parry: !!(e && e.parryOpen), stun: e ? Math.max(0, e.stunUntil - w.tick) : 0, execute: e ? Math.max(0, (e.executeUntil || 0) - w.tick) : 0,
    hp: e ? Math.max(0, e.hp) : 0, x: e ? Math.round(e.x * 10) / 10 : 0, y: e ? Math.round(e.y * 10) / 10 : 0,
    shots: e ? e.shots.length : 0, wave: !!(e && e.wave), wave2: !!(e && e.wave2),
    heroHp: Math.max(0, w.hero.hp), heroX: Math.round(w.hero.x * 10) / 10, grounded: !!w.hero.grounded,
    ammo: w.ammo, stop: w.stop || 0, act: (w.wp && w.wp.act) || 'idle', gun: w.gun ?? null, events: w.events.slice()}
}
function drive(type, {mode = 'observe', madness = 0, ticks = 720, weapon = 'blade', gun = 'pistol', heroX} = {}) {
  const p = progress(); p.madness = madness
  let w = enter(c, p, 0, weapon, undefined, gun)
  w.knight = createEnemy(type, c)
  if (heroX !== undefined) w.hero.x = heroX
  const frames = []
  for (let i = 0; i < ticks; i++) {
    w.physics.room.oneWay = []
    w = stepRoom(w, choreograph(mode, w), c)
    frames.push(snap(w))
    if (w.result || !w.knight) break
  }
  return {frames, w}
}
// 迁移前没有 w.gun（等价于默认短铳）与 e.moveId，摘要里去掉这两个新字段，其余逐字节参与比对
const norm = f => Object.fromEntries(Object.entries(f).map(([k, v]) =>
  [k, k === 'gun' ? null : k === 'moveId' ? (f.state === 'none' ? null : undefined) : v]))
const digest = frames => createHash('sha1').update(frames.map(f => JSON.stringify(norm(f))).join('|')).digest('hex').slice(0, 12)

const bestiaryData = JSON.parse(readFileSync(new URL('../data/bestiary.json', import.meta.url), 'utf8'))
const c = {...structuredClone(cfg), bestiary: bestiaryData}   // 浏览器启动时 main.mjs 同样把图鉴挂到 c.bestiary（validateBestiary 之后）
assert.deepEqual(bestiary(c), bestiaryData)
const TYPES = Object.keys(bestiaryData.foes)
const BOSSES = TYPES.filter(t => isBoss(t))
const LEGACY = { hound: [42, 2.2, 0, 70, 101], guard: [95, .7, 0, 92, 211], seer: [55, 1.1, 240, 82, 331], boss: [210, 1, 0, 55, 443] }

// 迁移前（DEF / SEED 字面量 + 旧 pick()）用同一驱动录下的基线 [type, 脚本, 疯狂, 帧数, 摘要]：重构后 4 种旧敌人必须逐帧不变
// （帧数 <720 的是枪反 / 处决把敌人打死了，死亡帧也算在内）
const BASELINE = [
  ['hound', 'observe', 0, 720, '55c56df1bb56'],
  ['hound', 'observe', 40, 720, '55c56df1bb56'],
  ['hound', 'observe', 60, 720, '43cff1ac0502'],
  ['hound', 'observe', 90, 720, 'b6dd4b6d0664'],
  ['hound', 'parry', 0, 106, '16dcd6a9d96c'],
  ['hound', 'parry', 40, 106, '16dcd6a9d96c'],
  ['hound', 'parry', 60, 104, 'f4356989c8fd'],
  ['hound', 'parry', 90, 106, 'c9c4dda425ac'],
  ['hound', 'assault', 0, 158, '4e036ebaaae7'],
  ['hound', 'assault', 40, 158, '4e036ebaaae7'],
  ['hound', 'assault', 60, 161, '6fea15b6db7c'],
  ['hound', 'assault', 90, 161, '10c1737e7f8f'],
  ['hound', 'flee', 0, 720, '2584cf516d58'],
  ['hound', 'flee', 40, 720, '2584cf516d58'],
  ['hound', 'flee', 60, 720, '81f24fb1e711'],
  ['hound', 'flee', 90, 720, '92063ba8cfe4'],
  ['guard', 'observe', 0, 720, '2f56df094235'],
  ['guard', 'observe', 40, 720, '2f56df094235'],
  ['guard', 'observe', 60, 720, 'c9c396e7c89e'],
  ['guard', 'observe', 90, 720, 'a288fada9262'],
  ['guard', 'parry', 0, 311, '10618e5b6f30'],
  ['guard', 'parry', 40, 311, 'f97d7f79270d'],
  ['guard', 'parry', 60, 239, '00bdb26bb469'],
  ['guard', 'parry', 90, 249, '75f51a871be3'],
  ['guard', 'assault', 0, 436, '7b0c2c1b0e86'],
  ['guard', 'assault', 40, 436, '7b0c2c1b0e86'],
  ['guard', 'assault', 60, 439, '8d2931e4d5c5'],
  ['guard', 'assault', 90, 418, '4052e6037501'],
  ['guard', 'flee', 0, 720, '56b362055903'],
  ['guard', 'flee', 40, 720, '56b362055903'],
  ['guard', 'flee', 60, 720, '99ff65a4d6fc'],
  ['guard', 'flee', 90, 720, '2c0fe6703a1a'],
  ['seer', 'observe', 0, 720, '8a6a1f655c21'],
  ['seer', 'observe', 40, 720, '8a6a1f655c21'],
  ['seer', 'observe', 60, 720, '92bc3450e083'],
  ['seer', 'observe', 90, 720, '2044a9ecbe46'],
  ['seer', 'parry', 0, 128, '4eec61367b0b'],
  ['seer', 'parry', 40, 128, '4eec61367b0b'],
  ['seer', 'parry', 60, 126, 'e145117af99f'],
  ['seer', 'parry', 90, 128, 'a1cf5c95b6bd'],
  ['seer', 'assault', 0, 228, '2726bb42d2bd'],
  ['seer', 'assault', 40, 228, '2726bb42d2bd'],
  ['seer', 'assault', 60, 228, 'b220910ac8e8'],
  ['seer', 'assault', 90, 228, 'b220910ac8e8'],
  ['seer', 'flee', 0, 720, 'aec3415365e4'],
  ['seer', 'flee', 40, 720, 'aec3415365e4'],
  ['seer', 'flee', 60, 720, '5cc37d7899cd'],
  ['seer', 'flee', 90, 720, 'c54905785ca1'],
  ['boss', 'observe', 0, 1166, 'bc37947c0ee8'],
  ['boss', 'observe', 40, 1166, 'bc37947c0ee8'],
  ['boss', 'observe', 60, 1500, 'b820cc91ddee'],
  ['boss', 'observe', 90, 1500, '690286eaf61e'],
  ['boss', 'parry', 0, 491, '9d8a8d1c6975'],
  ['boss', 'parry', 40, 491, '57f6df98b260'],
  ['boss', 'parry', 60, 489, 'd7ef1741b1be'],
  ['boss', 'parry', 90, 403, '9e0b17efc26a'],
  ['boss', 'assault', 0, 1170, 'a2513818874a'],
  ['boss', 'assault', 40, 1170, 'a2513818874a'],
  ['boss', 'assault', 60, 1500, 'fea014457751'],
  ['boss', 'assault', 90, 1500, 'e3578b4c7ae5'],
  ['boss', 'flee', 0, 1483, 'bcf3a53f8154'],
  ['boss', 'flee', 40, 1483, 'bcf3a53f8154'],
  ['boss', 'flee', 60, 1491, '3767f173afc4'],
  ['boss', 'flee', 90, 1301, '5c3833de2432'],
]

test('AI 重构逐帧不变：猎犬 / 重卫 / 凝视者 / 断誓骑士 × 4 脚本 × 4 疯狂 = 64 条录制摘要与迁移前一致', () => {
  for (const [type, mode, madness, length, hash] of BASELINE) {
    const {frames} = drive(type, {mode, madness, ticks: type === 'boss' ? 1500 : 720})
    assert.equal(frames.length, length, type + '/' + mode + '/' + madness + ' 帧数与迁移前不一致')
    assert.equal(digest(frames), hash, type + '/' + mode + '/' + madness + ' 与迁移前不一致')
  }
})

test('decide 与迁移前 pick() 同种子同序列：权重抽签 / tier 过滤 / 骑士远距跃斩不消耗随机数', () => {
  const legacyPick = (w, e, ad) => {
    const list = moveTable(w.physics, e.type)
    if (e.type === 'boss' && ad > 200) return list.findIndex(m => m.kind === 'leap')
    const tier = Math.max(0, (w.veil?.index ?? 0) - 1)
    const pool = list.filter(m => m.veil <= tier)
    let total = 0; for (const m of pool) total += m.weight
    e.rng = (e.rng * 1664525 + 1013904223) >>> 0
    let r = e.rng / 4294967296 * total
    for (const m of pool) { r -= m.weight; if (r < 0) return list.indexOf(m) }
    return 0
  }
  for (const type of ['hound', 'guard', 'seer', 'boss']) for (const index of [0, 1, 2, 3]) {
    const a = createEnemy(type, c), b = createEnemy(type, c), w = {veil: {index, parryWindow: 1}, hero: {x: 100}, tick: 0, physics: c}
    for (let i = 0; i < 200; i++) {
      const ad = (i * 37 + 11) % 620
      assert.equal(decide(w, b, moveTable(c, type), ad, c), legacyPick(w, a, ad), type + ' idx ' + index + ' #' + i)
      assert.equal(b.rng, a.rng, '随机数消耗必须一致')
    }
  }
})

test('nextChain：二阶段骑士突刺后必接收身刺（前摇 22，不消耗随机数）；猎犬扑咬后按概率接回身咬', () => {
  const list = moveTable(c, 'boss'), thrust = list.find(m => m.id === 'thrust')
  const e = createEnemy('boss', c), before = e.rng
  const w = {tick: 10, hero: {x: e.x - 50}, veil: {index: 3}, physics: c}
  e.phase = 2
  assert.deepEqual(nextChain(w, e, list, thrust, c), {index: list.indexOf(thrust), wind: 22})
  assert.equal(e.rng, before, 'forced 接招不抽签')
  e.phase = 1
  assert.equal(nextChain(w, e, list, thrust, c), null, '一阶段不接')
  const hound = moveTable(c, 'hound'), pounce = hound.find(m => m.id === 'pounce'), h = createEnemy('hound', c)
  const r = nextChain(w, h, hound, pounce, c)
  assert.notEqual(h.rng, before, '招式表 after+chain 要抽一次签')
  assert.ok(r === null || (r.index === hound.findIndex(m => m.id === 'backbite') && r.wind === 14))
  h.chain = 1
  assert.equal(nextChain(w, h, hound, pounce, c), null, '已接过的不再接')
})

test('图鉴：15 种敌人数值与迁移前 DEF/SEED 一致（hp sp keep cd seed），每种至少 1 招常驻 + 1 招疯狂，Boss ≥3 招且带二阶段', () => {
  assert.equal(TYPES.length, 15)
  for (const [type, [hp, sp, keep, cd, seed]] of Object.entries(LEGACY)) {
    const f = foe(c, type)
    assert.deepEqual([f.hp, f.sp, f.keep, f.cd, f.seed], [hp, sp, keep, cd, seed], type)
  }
  for (const type of TYPES) {
    const list = moveTable(c, type)
    assert.ok(list.some(m => m.veil === 0), type + ' 缺常驻招')
    assert.ok(list.some(m => m.veil > 0), type + ' 缺疯狂招')
    assert.ok(moveCount(type) >= 2, type)
    if (isBoss(type)) { assert.ok(list.length >= 3, type); assert.ok(foe(c, type).ai.phase2, type) }
    assert.ok(bestiaryData.lore[type], type + ' 缺 lore')
  }
  assert.deepEqual(BOSSES, ['boss', 'bishop', 'bellspirit'])
  assert.equal(isBoss('hound'), false); assert.equal(isBoss('bishop'), true); assert.equal(isBoss('bellspirit'), true)
  assert.equal(isElite('hound'), false); assert.equal(isElite('wretch'), false); assert.equal(isElite('moth'), false)
  assert.equal(isElite('guard'), true); assert.equal(isElite('hollow'), true); assert.equal(elite('guard', c), true)
  assert.deepEqual(validateBestiary(DEFAULT_BESTIARY, c.moves), DEFAULT_BESTIARY, '回退图鉴自检')
  assert.equal(bestiaryData, validateBestiary(bestiaryData, c.moves))
  for (const type of TYPES) assert.deepEqual(foe(cfg, type), foe(c, type), type + '：c 缺 bestiary 时应回退到模块默认表')
  assert.deepEqual(bestiary(cfg), DEFAULT_BESTIARY, 'c 缺 bestiary 时回退到模块默认表')
})

test('validateBestiary：坏数据抛中文错误（缺 foes / 引用不存在的招式 / Boss 缺 phase2 / 飞行型用投射 / 未知字段）', () => {
  const bad = fn => assert.throws(() => validateBestiary(fn(structuredClone(bestiaryData)), c.moves), /图鉴 bestiary：/)
  bad(b => { delete b.foes; return b })
  bad(b => { b.foes.shade.ai.pick[0].move = 'nope'; return b })
  bad(b => { delete b.foes.bishop.ai.phase2; return b })
  bad(b => { b.foes.seer.fly = 96; return b }, '飞行型不能用投射招式')
  bad(b => { b.foes.hound.colour = '#fff'; return b })
  bad(b => { b.foes.hound.weak = {states: ['jump']}; return b })
  bad(b => { delete b.lore.hound; return b })
  assert.equal(validateBestiary(bestiaryData, c.moves), bestiaryData)
})

test('15 种敌人：createEnemy + 各 3 档疯狂 × 720 帧平地驱动不抛错、数值有限、招式索引合法', () => {
  for (const type of TYPES) for (const madness of [0, 60, 90]) for (const mode of ['observe', 'assault']) {
    const {frames, w} = drive(type, {mode, madness, ticks: 720})
    assert.ok(frames.length > 0, type)
    for (const f of frames) {
      for (const k of ['x', 'y', 'hp', 'heroHp', 'warn', 'remain']) assert.ok(Number.isFinite(f[k]), type + ' ' + k)
      assert.ok(f.state === 'none' || f.move >= 0 && f.move < moveCount(type), type + ' 招式索引 ' + f.move)
    }
    assert.ok(!w.events.some(x => /error/i.test(String(x))))
  }
})

test('影仆真名型：清醒 / 低语只防御不出手（600 帧无 wind），窥视起才出招', () => {
  for (const madness of [0, 20, 40]) {
    const {frames} = drive('shade', {mode: 'observe', madness, ticks: 600})
    assert.ok(frames.length === 600, '不该死人')
    assert.equal(frames.some(f => f.state === 'wind' || f.state === 'act'), false, '疯狂 ' + madness)
  }
  const peek = drive('shade', {mode: 'observe', madness: 55, ticks: 600}).frames
  assert.ok(peek.some(f => f.state === 'wind'), '窥视起应出手')
})

test('飞行型：灰蛾悬空 96px，俯冲落到离地 18px，收招后缓浮回悬空高度；俯冲期间能被近战打到', () => {
  const {frames} = drive('moth', {mode: 'observe', madness: 0, ticks: 600})
  assert.equal(frames[0].y, 354)
  assert.ok(frames.some(f => f.y === 432), '俯冲应落地')
  assert.ok(frames.at(-1).y < 432, '空闲时应浮回')
  const e = createEnemy('moth', c); e.y = 354
  assert.ok(aim({hero: {x: e.x - 60, y: 450, facing: 1}, knight: e, ammo: 6}) === '高度不符', '悬空时短铳打不到')
  e.y = 432
  assert.equal(aim({hero: {x: e.x - 60, y: 450, facing: 1}, knight: e, ammo: 6}), '射击')
})

test('霸体：朝圣者横扫 parryable:false —— 不开金环、aim 提示不可枪反', () => {
  const {frames} = drive('pilgrim', {mode: 'observe', madness: 0, ticks: 900})
  const sweep = frames.filter(f => f.state === 'wind' && f.moveId === 'pilgrimSweep')
  assert.ok(sweep.length > 0, '应出现过横扫')
  assert.equal(sweep.some(f => f.parry), false, '不可枪反的招式不开金环')
  const e = createEnemy('pilgrim', c); e.state = 'wind'; e.until = 10; e.parryable = false
  assert.equal(aim({hero: {x: e.x - 60, y: 450, facing: 1}, knight: e, ammo: 6}), '不可枪反')
  e.parryable = true
  assert.equal(aim({hero: {x: e.x - 60, y: 450, facing: 1}, knight: e, ammo: 6}), '过早')
})

test('凝视型：窥视者命中额外加疯狂（gaze 3）；破部位：缝尸砸地后进入可处决硬直', () => {
  const {w} = drive('gazer', {mode: 'observe', madness: 0, ticks: 600})
  assert.ok(w.progress.madness >= 3, '凝视命中应加疯狂，实际 ' + w.progress.madness)
  const {frames} = drive('stitcher', {mode: 'assault', madness: 0, ticks: 900})
  const open = frames.find(f => f.execute > 0 && f.state === 'idle' && f.moveId === 'stitchSlam')
  assert.ok(open, '砸地后应有破部位硬直')
  assert.ok(open.events.includes('break'))
  const e = createEnemy('stitcher', c); e.state = 'idle'; e.moveId = 'stitchSlam'; e.stunUntil = e.executeUntil = 50
  assert.equal(weaknessOpen({knight: e, hero: {x: e.x}, tick: 10}), true, '破部位窗口是弱点')
  e.executeUntil = 0; e.stunUntil = 0
  assert.equal(weaknessOpen({knight: e, hero: {x: e.x}, tick: 10}), false, '平时 idle 不是弱点')
})

test('双声道声波（both）：唱诗者 / 缝尸主教会同时放出前后两道波', () => {
  const {frames} = drive('bishop', {mode: 'flee', madness: 90, ticks: 1200})
  assert.ok(frames.some(f => f.wave && f.wave2), '沉沦后墓穴震波应双向')
})

test('二阶段：三个 Boss 半血即转阶段（预告 → 硬直 36 帧 → 延迟震地），之后速度 / 前摇 / 枪反窗口 / 冷却都按 phase2 表', () => {
  for (const type of BOSSES) {
    const e = createEnemy(type, c), f = foe(c, type), q = f.ai.phase2
    assert.equal(parryTicks({veil: {index: 0, parryWindow: 1}}, e, c), f.ai.parryTicks)
    e.phase = 2
    assert.equal(parryTicks({veil: {index: 0, parryWindow: 1}}, e, c), q.parry)
    assert.equal(windMul(e, c), q.windMul); assert.equal(cooldown(e, c), f.cd + q.cdShift)
    assert.ok(q.windMul < 1 && q.speed > 1 && q.cdShift < 0 && q.parry < f.ai.parryTicks, type)
    // 半血：下一帧立即预告并硬直；震地在 quakeDelay 帧后打到站在地上的主角
    const p = progress(); p.madness = 0
    const fresh = createEnemy(type, c)
    let w = enter(c, p, 0, 'blade', undefined, 'pistol'); w.knight = fresh; fresh.x = 400
    fresh.hp = Math.ceil(fresh.maxHp / 2)
    const seen = []
    for (let t = 0; t < q.quakeDelay + 5; t++) {
      w.physics.room.oneWay = []
      w = stepRoom(w, STILL, c)
      seen.push({tick: w.tick, phase: fresh.phase, stun: Math.max(0, fresh.stunUntil - w.tick), events: w.events.slice(), hp: w.hero.hp})
    }
    assert.equal(seen[0].phase, 2, type + ' 半血应立即转阶段')
    assert.ok(seen[0].events.includes('warning'), type + ' 应有预告事件')
    assert.equal(seen[0].stun, q.stun - 1, type + ' 转阶段硬直帧数（本帧 tick 已 +1）')
    // tick 在帧末 +1：seen[k] 记录的是 updateEnemy 时 tick=k 的那一帧，所以震地落在 seen[quakeAt]
    const quake = seen[fresh.quakeAt]
    assert.ok(quake, type + ' 震地帧应在录制范围内')
    assert.equal(quake.events.includes('swing'), true, type + ' 震地帧')
    assert.equal(quake.tick - seen[0].tick, q.quakeDelay, type + ' 震地延迟')
    assert.ok(quake.hp < seen[seen.indexOf(quake) - 1].hp, type + ' 站在地上的主角被震地打中')
    assert.equal(fresh.parryOpen, false)
  }
})

test('弱点规则：图鉴 weak 经 contact.weaknessOpen 生效，长瞳标记期间视为弱点', () => {
  for (const type of TYPES) {
    const e = createEnemy(type, c), f = foe(c, type), h = {x: e.x - e.facing * 40}
    const w = {knight: e, hero: h, tick: 10}
    for (const state of ['idle', 'wind', 'act', 'rec']) { e.state = state; assert.equal(weaknessOpen(w), weakOpen(w, e, f.weak, false), type + ' ' + state) }
    e.state = 'idle'; e.markUntil = 20
    assert.equal(weaknessOpen(w), true, type + ' 标记期间')
    e.markUntil = 0
    assert.equal(weaknessOpen(w), false, type + ' 清醒站桩不是弱点')
  }
})

test('近战表：5 把武器齐全（含 label），链刃 sweep 判定从身后 40px 延伸到身前 150px，贴身减伤 ×0.6，拳套 calm 命中降疯狂', () => {
  assert.deepEqual(meleeIds(c), ['blade', 'great', 'spear', 'chain', 'fists'])
  assert.deepEqual(Object.values(weapons), ['快刀', '重剑', '长枪', '链刃', '拳套'])
  assert.equal(weaponTable(c, 'chain').sweep, true); assert.equal(weaponTable(c, 'fists').calm, 2)
  assert.equal(weaponTable(c, 'nope'), DEFAULT_TABLE.weapons.blade)
  // 轻击一次然后跑 N 帧；敌人定身（stunUntil）以免走位干扰几何判定
  const swing = (weapon, enemy, ticks = 40, patch = {}, press = t => t === 0) => {
    let w = enter(c, {...progress(), madness: 30, ...patch}, 0, weapon, undefined, 'pistol')
    w.knight = enemy; enemy.stunUntil = 1e9
    w.hero.facing = 1                                  // 主角 x=236 面向右
    const boxes = [], hits = []
    for (let t = 0; t < ticks; t++) {
      w.physics.room.oneWay = []
      const before = enemy.hp
      w = stepRoom(w, {axis: 0, held: 0, pressed: press(t) ? 4 : 0, released: 0}, c); w.physics.room.oneWay = []
      if (w.attackBox) boxes.push(w.attackBox)
      if (enemy.hp < before) hits.push(before - enemy.hp)
    }
    return {w, box: boxes[0], hits}
  }
  const behind = () => { const e = createEnemy('guard', c); e.x = 185; return e }   // 身后 51px（身体 171–199，探进身后 40px 的判定框）
  const chainBehind = swing('chain', behind()), bladeBehind = swing('blade', behind())
  assert.equal(bladeBehind.w.knight.hp, 95, '快刀扫不到身后')
  assert.equal(chainBehind.w.knight.hp, 95 - 7, '链刃应扫到身后（首段 7 伤害）')
  assert.ok(chainBehind.box, '链刃应有判定框')
  assert.ok(chainBehind.box.left < 236 - 35 && chainBehind.box.right > 236 + 140, '链刃判定框应从身后约 40px 延伸到身前约 150px：' + JSON.stringify(chainBehind.box))
  assert.ok(bladeBehind.box.left >= 236 - 1, '快刀判定框从身前开始：' + JSON.stringify(bladeBehind.box))
  const point = swing('chain', (() => { const e = createEnemy('guard', c); e.x = 262; return e })())
  assert.equal(point.w.knight.hp, 95 - Math.ceil(7 * 0.6), '贴身链刃只有链柄，伤害 ×0.6')
  const full = swing('chain', (() => { const e = createEnemy('guard', c); e.x = 330; return e })())
  assert.equal(full.w.knight.hp, 95 - 7, '正常距离链刃全额 7')
  // 多段：每 12 帧再按一次轻击 → 链刃三段 7 + 7 + 9 全中
  const combo = swing('chain', (() => { const e = createEnemy('guard', c); e.x = 300; return e })(), 80, {}, t => t % 12 === 0)
  assert.deepEqual(combo.hits.slice(0, 3), weaponTable(c, 'chain').chain.map(r => r[3]), '链刃三段连击伤害按表 7 / 8 / 11（之后重新起手）')
  assert.equal(combo.hits.length, 6, '80 帧内两轮共 6 次命中')
  const single = swing('chain', (() => { const e = createEnemy('guard', c); e.x = 300; return e })())
  assert.deepEqual(single.hits, [7], '只按一次就只有第一段')
  const fists = swing('fists', (() => { const e = createEnemy('wretch', c); e.x = 262; return e })())
  assert.equal(fists.w.knight.hp, 30 - 5, '拳套首段 5 伤害')
  assert.equal(fists.w.progress.madness, 28, '拳套命中降 2 疯狂')
  const blade = swing('blade', (() => { const e = createEnemy('wretch', c); e.x = 262; return e })())
  assert.equal(blade.w.progress.madness, 30, '快刀不降疯狂')
})

test('枪械表：3 把枪齐全；散炮耗 2 弹、贴身整束 5 弹丸带衰减并大击退；长瞳按住蓄力（满蓄力 9 并标记，最短 5 不标记）；短铳与迁移前一致', () => {
  assert.deepEqual(gunIds(c), ['pistol', 'scatter', 'rifle'])
  assert.deepEqual(Object.values(guns), ['短铳 · 忏悔者', '散炮 · 鲸腹', '长瞳'])
  assert.equal(gunTable(c, 'nope').label, '短铳 · 忏悔者')
  // 定身敌人站在 heroX 指定处；hold = 按住 Q 的帧数（0 = 点射）
  const shoot = (gun, ticks, hold, enemyX = 360) => {
    let w = enter(c, progress(), 0, 'blade', undefined, gun)
    w.knight = createEnemy('guard', c); w.knight.x = enemyX; w.knight.stunUntil = 1e9; w.hero.facing = 1
    const log = []
    for (let t = 0; t < ticks; t++) {
      w.physics.room.oneWay = []
      w = stepRoom(w, {axis: 0, held: hold && t < hold ? 16 : 0, pressed: t === 0 ? 16 : 0, released: 0}, c); w.physics.room.oneWay = []
      log.push({tick: w.tick, ammo: w.ammo, hp: w.knight.hp, x: Math.round(w.knight.x), mark: w.knight.markUntil > w.tick, act: w.wp.act})
    }
    return {log, w}
  }
  const hitIdx = log => log.findIndex((f, i) => i > 0 && f.hp < log[i - 1].hp)
  const s = shoot('scatter', 30, 0, 290), si = hitIdx(s.log)
  assert.ok(si > 0, '散炮应命中')
  assert.equal(s.log[si].ammo, 4, '散炮耗 2 弹')
  assert.equal(s.log[si].hp, 95 - 17, '近身 d=54：5 弹丸 × 4 × (1 − 0.5×54/180) = 17')
  assert.equal(s.log[si].x, 300, '击退 10px')
  assert.equal(s.w.knight.markUntil > s.w.tick, false, '散炮不标记')
  const r = shoot('rifle', 70, 40), ri = hitIdx(r.log)
  assert.equal(r.log[0].act, 'aim', '长瞳按住进入蓄力瞄准')
  assert.equal(r.log[ri].hp, 95 - 9, '满蓄力 9 伤害（d=124 超过贴身乏力的 90）')
  assert.equal(r.log[ri].mark, true, '满蓄力命中应标记弱点')
  assert.equal(r.log.at(-1).ammo, 5, '长瞳耗 1 弹')
  const tap = shoot('rifle', 30, 3), ti = hitIdx(tap.log)
  assert.equal(tap.log[ti].hp, 95 - 5, '最短蓄力威力减半 4.5 → 5')
  assert.equal(tap.log[ti].mark, false, '不足满蓄力不标记')
  const nearR = shoot('rifle', 70, 40, 290), ni = hitIdx(nearR.log)
  assert.equal(nearR.log[ni].hp, 95 - Math.round(9 * 0.4), '长瞳贴身（≤90）×0.4')
  const p = shoot('pistol', 20, 0), pi = hitIdx(p.log)
  assert.equal(p.log[pi].hp, 92, '短铳 3 伤害'); assert.equal(p.log.at(-1).ammo, 5); assert.equal(p.log[pi].x, 360, '短铳无击退')
  // 弹药不足：散炮只剩 1 发 → 空仓提示，不开枪
  const low = (() => { let w = enter(c, progress(), 0, 'blade', undefined, 'scatter'); w.ammo = 1
    for (let t = 0; t < 10; t++) { w.physics.room.oneWay = []; w = stepRoom(w, {axis: 0, held: 0, pressed: t === 0 ? 16 : 0, released: 0}, c); w.physics.room.oneWay = [] }
    return w })()
  assert.equal(low.ammo, 1); assert.equal(low.wp.act, 'idle'); assert.equal(low.feedback, '空仓 · 近战补弹')
  const e = createEnemy('hound', c); e.x = 400
  assert.deepEqual([aim({hero: {x: 300, y: 450, facing: 1}, knight: e, ammo: 1, gunSpec: gunTable(c, 'scatter')}), aim({hero: {x: 300, y: 450, facing: 1}, knight: e, ammo: 1, gunSpec: gunTable(c, 'pistol')})], ['空仓 · 近战补弹', '射击'])
  assert.throws(() => validateTable({...structuredClone(c.moves), guns: {pistol: {...DEFAULT_TABLE.guns.pistol}, scatter: {...DEFAULT_TABLE.guns.scatter, spread: [1, 2]}}}), /spread/)
  assert.throws(() => validateTable({...structuredClone(c.moves), weapons: {...c.moves.weapons, fists: {...c.moves.weapons.fists, label: 5}}}), /label/)
  assert.throws(() => validateTable({...structuredClone(c.moves), enemies: {...c.moves.enemies, hound: c.moves.enemies.hound.map((m, i) => i ? m : {...m, aim: true})}}), /aim/, 'aim 只给投射招式')
})

test('枪反窗口按枪械表放大：散炮 ×1.35、长瞳 ×0.8、二阶段更短', () => {
  const e = createEnemy('hound', c)
  const w = {veil: {index: 0, parryWindow: 1}}
  assert.equal(parryTicks(w, e, c), 13)
  assert.equal(parryTicks({...w, gunSpec: gunTable(c, 'scatter')}, e, c), 18)
  assert.equal(parryTicks({...w, gunSpec: gunTable(c, 'rifle')}, e, c), 10)
  assert.equal(parryTicks({...w, veil: {index: 2, parryWindow: 1.15}}, e, c), 15)
})

test('换枪：X / 滚轮位（2048）轮换，6–8 直选（w.gunTo），换枪不改近战动作；enter 默认短铳并挂 gunSpec', () => {
  let w = enter(c, progress(), 0, 'spear', undefined, 'rifle')
  assert.equal(w.gun, 'rifle'); assert.equal(w.gunSpec.label, '长瞳'); assert.equal(w.weapon, 'spear')
  w = enter(c, progress(), 0)
  assert.equal(w.gun, 'pistol'); assert.equal(w.gunSpec.reach, 230)
  const step = (w, pressed) => { w = stepRoom(w, {axis: 0, held: 0, pressed, released: 0}, c); w.physics.room.oneWay = []; return w }
  w = step(w, 4); w = step(w, 2048)                        // 近战动作中也能换枪
  assert.equal(w.gun, 'scatter'); assert.equal(w.wp.act[0], 'l'); assert.ok(w.events.includes('click'))
  w = step(w, 2048); assert.equal(w.gun, 'rifle')
  w.gunTo = 'pistol'; w.gunSwapUntil = w.tick + 1; w = step(w, 0)
  assert.equal(w.gun, 'pistol'); assert.equal(w.gunSpec.pellets, undefined)
})

test('存档：Boss 房间都不可留在 cleared（KEEPABLE），读档后 cleared 不含任何 Boss 房间', () => {
  // Boss 房按路线表 + 图鉴 role 推出（24 间房时为 5 / 14 / 19），不写死
  const bossRooms = enemies.flatMap((type, id) => (type && isBoss(type) ? [id] : []))
  assert.ok(bossRooms.length >= 1, '路线里至少要有一个 Boss 房间')
  const map = new Map(), storage = {getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k)}
  const p = progress(); p.key = p.wing = p.bridge = true
  p.cleared = enemies.map((_, i) => i).filter(id => enemies[id])
  const w = enter(c, p, 0)
  assert.equal(writeSave(storage, w), true)
  const loaded = readSave(storage, cfg)
  for (const id of bossRooms) assert.equal(loaded.p.cleared.includes(id), false, 'Boss 房 ' + id + ' 不应保留')
  assert.ok(loaded.p.cleared.length > 0, '非 Boss 房应保留')
  assert.deepEqual([waveInfo(1).boss, waveInfo(4).boss], [false, true], '试炼 Boss 波由 isBoss 判定')
})

function stubCtx() {
  const stack = []
  const ctx = new Proxy({canvas: {width: 960, height: 540}, globalAlpha: 1,
    save() { stack.push(ctx.globalAlpha) }, restore() { assert.ok(stack.length > 0, 'restore 多于 save'); ctx.globalAlpha = stack.pop() },
    fillText() {}, measureText() { return {width: 40} }}, {
    get: (o, k) => o[k] ?? ((...args) => {
      for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), String(k) + ' nonfinite ' + args)
      if (k === 'arc') assert.ok(args[2] >= 0, 'arc 负半径')
      return {addColorStop() {}, width: 60}
    })
  })
  return {ctx, depth: () => stack.length}
}

test('绘制：15 种敌人 × 窥视 / 沉沦 × 二阶段 + 5 近战 × 3 枪械的主角与装备栏，Proxy ctx 不抛错且 save/restore 成对', () => {
  for (const type of TYPES) for (const madness of [0, 60, 90]) {
    const {frames, w} = drive(type, {mode: 'assault', madness, ticks: 400})
    assert.ok(frames.length > 0)
    for (const f of frames.filter((_, i) => i % 25 === 0)) {
      const s = stubCtx()
      w.tick = f.tick
      drawEnemy(s.ctx, w, null)
      assert.equal(s.depth(), 0, type + ' save/restore 不成对')
    }
    if (isBoss(type)) { w.knight.phase = 2; const s = stubCtx(); drawEnemy(s.ctx, w, null); assert.equal(s.depth(), 0) }
  }
  for (const weapon of meleeIds(c)) for (const gun of gunIds(c)) {
    let w = enter(c, progress(), 0, weapon, undefined, gun)
    w.knight = createEnemy('bishop', c); w.knight.x = 330
    for (let t = 0; t < 30; t++) { w = stepRoom(w, {axis: 0, held: t < 12 ? 8 : 0, pressed: t === 0 ? 8 : t === 14 ? 16 : 0, released: 0}, c); w.physics.room.oneWay = []
      const s = stubCtx(); drawHero(s.ctx, w, null); drawEnemy(s.ctx, w, null); drawLoadout(s.ctx, w, c)
      assert.equal(s.depth(), 0, weapon + '/' + gun + ' save/restore 不成对') }
  }
})

test('KINDS：12 种行为，dive / hop 被灰蛾 / 倒悬钟灵 / 唱诗者用到；每种敌人招式 kind 都有实现', () => {
  assert.equal(Object.keys(KINDS).length, 12)
  const used = new Set()
  for (const type of TYPES) for (const m of moveTable(c, type)) { assert.equal(typeof KINDS[m.kind], 'function', type + '.' + m.id); used.add(m.kind) }
  assert.deepEqual([...used].sort(), Object.keys(KINDS).sort())
})
