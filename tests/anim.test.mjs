import {test} from 'node:test'
import assert from 'node:assert/strict'
import {defineClip, sample, blend, play, defineFlip, frameAt, drawFlip, atlasFlip, hunterFlip, foesFlip,
  heroClips, CLIP_NAMES, drawSkeleton, joints, stickPose, boneSegments, BONE_NAMES, runFrames} from '../src/adventure/anim.mjs'
import {frameRect, frameIds, sheets} from '../src/adventure/art.mjs'
import {drawActor} from '../src/adventure/poses.mjs'

const TAU = Math.PI * 2
const nums = o => {
  const out = []
  for (const v of Object.values(o)) typeof v === 'number' ? out.push(v) : out.push(...nums(v))
  return out
}
const finitePose = (pose, label) => {
  for (const v of [...nums(pose.bones), ...nums(pose.root), pose.t, pose.u]) {
    if (!Number.isFinite(v)) assert.fail(label + ' 出现非有限值：' + JSON.stringify(pose))
  }
}
const round = a => a.map(v => +v.toFixed(6))

// Proxy ctx：任何非有限参数、负半径、save/restore 不成对都会抛；save/restore 会真的还原 globalAlpha。
function stubCtx() {
  const calls = { moveTo: 0, lineTo: 0, arc: 0, drawImage: 0, fill: 0, stroke: 0 }
  const stack = []
  const ctx = new Proxy({ canvas: { width: 960, height: 540 }, globalAlpha: 1,
    save() { stack.push(ctx.globalAlpha) }, restore() { assert.ok(stack.length > 0, 'restore 多于 save'); ctx.globalAlpha = stack.pop() },
    moveTo() { calls.moveTo++ }, lineTo() { calls.lineTo++ }, arc() { calls.arc++ },
    drawImage() { calls.drawImage++ }, fill() { calls.fill++ }, stroke() { calls.stroke++ },
    fillText() {}, measureText() { return { width: 40 } } }, {
    get: (o, k) => o[k] ?? ((...args) => {
      for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), String(k) + ' nonfinite ' + args)
      if (k === 'arc') assert.ok(args[2] >= 0, 'arc 负半径')
      return { addColorStop() {}, width: 60 }
    })
  })
  return { ctx, calls, depth: () => stack.length }
}

test('关键帧插值：中点取平均、两端夹紧、缺失骨骼按静止姿势补齐', () => {
  const clip = defineClip({ name: 't', fps: 60, keys: [
    { t: 0, bones: { torso: [0, 1], armF: [0.2, 1] }, root: { crouch: 0, bob: 0 } },
    { t: 10, bones: { torso: [1, 3], armF: [1, 1] }, root: { crouch: 6, bob: -2 } }] })
  const mid = sample(clip, 5)
  assert.equal(mid.t, 5); assert.equal(mid.u, 0.5); assert.equal(mid.name, 't')
  assert.deepEqual(mid.bones.torso, [0.5, 2]); assert.ok(Math.abs(mid.bones.armF[0] - 0.6) < 1e-9)
  assert.equal(mid.root.crouch, 3); assert.equal(mid.root.bob, -1)
  const empty = defineClip({ keys: [{ t: 0 }, { t: 2 }] })
  assert.deepEqual(mid.bones.legF, sample(empty, 1).bones.legF, '未写的骨骼取 REST')
  for (const t of [-99, -1, 0]) {                                   // 前端夹紧
    const s = sample(clip, t)
    assert.deepEqual(s.bones.torso, [0, 1]); assert.equal(s.root.crouch, 0)
  }
  for (const t of [10, 11, 1e6]) {                                  // 后端夹紧
    const s = sample(clip, t)
    assert.deepEqual(s.bones.torso, [1, 3]); assert.equal(s.root.crouch, 6)
  }
  assert.equal(clip.ticks, 10); assert.equal(clip.loop, false)
  assert.equal(sample(undefined, 5).bones.torso[0], 0, '空片段退回静止姿势')
})

test('loop 回绕：跨长度等价、负 tick 对折、恰好一圈回到起点', () => {
  const clip = defineClip({ fps: 60, loop: true, length: 20, keys: [
    { t: 0, bones: { torso: [0, 1] } }, { t: 10, bones: { torso: [0.8, 1] } }, { t: 20, bones: { torso: [0, 1] } }] })
  for (const t of [0, 20, 40, -20, 1e9]) assert.ok(Math.abs(sample(clip, t).bones.torso[0]) < 1e-9, 't=' + t)
  for (const t of [5, 25, 45, -15]) assert.ok(Math.abs(sample(clip, t).bones.torso[0] - 0.4) < 1e-9, 't=' + t)
  assert.equal(sample(clip, 5).t, 5); assert.equal(sample(clip, 25).t, 5)   // 回绕后 t 落在片段内
  assert.equal(sample(clip, -15).t, 5)
  const once = defineClip({ fps: 60, keys: [{ t: 0, bones: { torso: [0, 1] } }, { t: 10, bones: { torso: [1, 1] } }] })
  assert.equal(sample(once, -5).bones.torso[0], 0); assert.equal(sample(once, 50).bones.torso[0], 1)
})

test('负 / 小数 / 巨大 tick 与脏数据都不产生 NaN；fps 换算正确', () => {
  const clip = defineClip({ fps: 30, loop: true, keys: [
    { t: 0, bones: { torso: [0, 1] }, root: { rot: 0 } }, { t: 12, bones: { torso: [2, 2] }, root: { rot: TAU, sx: 1.2 } }] })
  for (const t of [-1e9, -7.5, -0.5, 0, 1 / 3, 0.999, 12.25, 120.5, 1e9, NaN, undefined, null, '3']) {
    finitePose(sample(clip, t), 'tick=' + t)
    finitePose(sample(clip, t, 'out'), 'ease tick=' + t)
    finitePose(blend(sample(clip, t), sample(clip, t + 1), t), 'blend tick=' + t)
  }
  assert.equal(clip.ticks, 24)                                        // 12 帧 @30fps = 24 tick
  assert.equal(sample(clip, 6).t, 3)                                  // 30fps：6 tick = 3 帧
  assert.ok(Math.abs(sample(clip, 6).bones.torso[0] - 0.5) < 1e-9)
  assert.equal(sample(clip, 60).t, 6)                                 // 30 帧 = 两圈半，回绕到 6
  const bad = defineClip({ keys: [{ t: 0, bones: { torso: [NaN, -1] } }, { t: 2, bones: { torso: ['x', 1] }, root: { sx: NaN } }] })
  finitePose(sample(bad, 1), '脏数据')
  assert.ok(sample(bad, 0).bones.torso[1] >= 0, '长度倍率不为负')
  assert.equal(sample(bad, 2).root.sx, 1, '非数退回默认值')
  assert.throws(() => defineClip({ keys: [] }), /至少需要一个关键帧/)
})

test('缓动：线性 / in / out / inOut / step 与自定函数', () => {
  const clip = defineClip({ fps: 60, keys: [{ t: 0, bones: { torso: [0, 1] } }, { t: 10, bones: { torso: [1, 1] } }] })
  const at = (t, e) => sample(clip, t, e).bones.torso[0]
  assert.equal(at(5), 0.5)
  assert.ok(Math.abs(at(5, 'in') - 0.25) < 1e-9)
  assert.ok(Math.abs(at(5, 'out') - 0.75) < 1e-9)
  assert.equal(at(5, 'inOut'), 0.5)
  assert.equal(at(5, 'step'), 0)                                      // 逐格：段内取前一个关键帧
  assert.equal(at(10, 'step'), 1)
  assert.equal(at(5, { ease: 'inOut' }), 0.5)
  assert.equal(at(5, u => u * 0.1), 0.05)
  assert.equal(at(5, '不存在的名字'), 0.5)                             // 未知缓动退回线性
})

test('blend / play：两姿势混合、换片段重新起播', () => {
  const H = heroClips()
  const a = sample(H.jump, 0), b = sample(H.fall, H.fall.length), m = blend(a, b, 0.5)
  for (const v of [...nums(m.bones), ...nums(m.root)]) assert.ok(Number.isFinite(v))
  assert.deepEqual(blend(a, b, 0).bones.legF, a.bones.legF)
  assert.deepEqual(blend(a, b, 1).bones.legF, b.bones.legF)
  assert.deepEqual(blend(a, b, 9).bones.legF, b.bones.legF, 'u 夹紧')
  assert.deepEqual(blend(a, b, -9).bones.legF, a.bones.legF, 'u 夹紧')
  const st = {}
  assert.equal(play(st, H.light, 100).t, 0)
  assert.equal(play(st, H.light, 105).t, 5)
  assert.equal(play(st, H.light, 95).t, 0, '倒退的 tick 视为重新开始')
  assert.equal(play(st, H.heavy, 110).t, 0, '换片段从头播')
  assert.equal(st.clip, H.heavy); assert.equal(st.pose.t, 0)
})

test('flipbook：帧索引与 fps 的关系、回绕与夹紧、锚点', () => {
  const frames = [0, 1, 2, 3].map(i => ({ x: i * 8, y: 0, w: 8, h: 8 }))
  const flip = defineFlip({ sheet: 'stone', frames, fps: 8, loop: true })
  assert.equal(flip.length, 4); assert.equal(flip.ticks, 30)             // 4 帧 @8fps = 30 tick
  assert.equal(flip.loop, true); assert.deepEqual(flip.anchor, { x: 0.5, y: 1 })
  assert.deepEqual([0, 7, 8, 15, 22, 29].map(t => frameAt(flip, t).index), [0, 0, 1, 2, 2, 3])
  assert.equal(frameAt(flip, 30).index, 0)                              // 一圈回绕
  assert.equal(frameAt(flip, -1).index, 3)                              // 负 tick 回绕
  assert.equal(frameAt(flip, 0.5).index, 0)
  assert.equal(frameAt(flip, NaN).index, 0)
  assert.deepEqual(frameAt(flip, 8).rect, { sheet: 'stone', x: 8, y: 0, w: 8, h: 8, edge: undefined })
  assert.ok(Math.abs(frameAt(flip, 4).u - 4 * 8 / 60) < 1e-9)
  const once = defineFlip({ frames, fps: 60, loop: false })
  assert.equal(frameAt(once, 99).index, 3); assert.equal(frameAt(once, -5).index, 0)
  assert.equal(frameAt({ frames: [] }, 5).index, -1, '空 flipbook 不抛')
  assert.deepEqual(defineFlip({ frames, anchor: 'center' }).anchor, { x: 0.5, y: 0.5 })
  assert.deepEqual(defineFlip({ frames, anchor: { x: 0, y: 0 } }).anchor, { x: 0, y: 0 })
  assert.deepEqual(defineFlip({ frames, anchor: '不认识' }).anchor, { x: 0.5, y: 1 })
  assert.throws(() => defineFlip({ frames: [] }), /至少需要一帧/)
  assert.throws(() => defineFlip({ frames: [{ x: 0, y: 0 }] }), /w\/h/)
})

test("frameAt 接得上 art.mjs 的 'hunter' / 'foes' 图集裁切，矩形只来自裁切表", () => {
  assert.ok(sheets.includes('hunter') && sheets.includes('foes'))
  const hunter = hunterFlip(), foes = foesFlip()
  assert.equal(hunter.sheet, 'hunter')
  assert.ok(hunter.frames.length >= 3, 'hunter 有多个裁切')
  assert.deepEqual(hunter.frames.map(f => f.w), frameIds('hunter').map(id => frameRect(id).w))
  assert.deepEqual(hunter.frames.map(f => f.sheet), frameIds('hunter').map(() => 'hunter'))
  const seen = new Set()
  for (let t = 0; t < 200; t++) {
    const f = frameAt(hunter, t)
    assert.equal(f.sheet, 'hunter')
    assert.ok(f.rect.w > 0 && f.rect.h > 0 && f.rect.x >= 0 && f.rect.y >= 0, 'hunter 裁切矩形 ' + t)
    assert.ok(Number.isInteger(f.index) && f.index >= 0)
    seen.add(f.index)
  }
  assert.equal(seen.size, hunter.frames.length, '一圈内每帧都取得到')
  for (const id of frameIds('hunter')) {
    const r = frameRect(id)
    assert.equal(r.sheet, 'hunter'); assert.ok(r.w > 0 && r.h > 0)
    assert.deepEqual([r.x, r.y, r.w, r.h], [frameRect(id).x, frameRect(id).y, frameRect(id).w, frameRect(id).h])
  }
  assert.deepEqual(foes.frames.map(f => f.sheet), frameIds('foes').map(() => 'foes'))
  assert.equal(frameAt(foes, 12).index, 1)                             // 5fps：12 tick = 第 1 帧
  assert.deepEqual(atlasFlip('chimes', ['bell', 'book']).frames.map(f => f.w), ['bell', 'book'].map(id => frameRect(id).w))
  assert.equal(atlasFlip('chimes', ['bell', 'book']).name, 'chimes')
  assert.throws(() => defineFlip({ frames: ['没有这个裁切'] }), /未知的图集裁切/)
  assert.equal(frameRect('没有这个裁切'), undefined)
})

test('drawFlip：按锚点盖图，缺图返回 false', () => {
  const flip = defineFlip({ sheet: 'stone', frames: [{ x: 4, y: 6, w: 20, h: 10 }], fps: 60 })
  const a = stubCtx()
  assert.equal(drawFlip(a.ctx, flip, {}, 0, 100, 450), false)           // 缺图
  assert.equal(drawFlip(a.ctx, flip, null, 0, 100, 450), false)
  assert.equal(drawFlip(a.ctx, null, {}, 0, 0, 0), false)
  assert.equal(a.calls.drawImage, 0); assert.equal(a.depth(), 0)
  assert.ok(drawFlip(a.ctx, flip, { stone: {} }, 0, 100, 450, { scale: 2, facing: -1, alpha: 0.5 }))
  assert.equal(a.calls.drawImage, 1); assert.equal(a.depth(), 0)
  assert.equal(a.ctx.globalAlpha, 1, 'alpha 复原')
})

test('heroClips：12 个片段齐全，0..120 tick 逐 tick 采样数值有限且比例不变', () => {
  const H = heroClips()
  assert.equal(heroClips(), H, '缓存同一份')
  assert.deepEqual(Object.keys(H).sort(), [...CLIP_NAMES].sort())
  for (const name of CLIP_NAMES) {
    const clip = H[name]
    assert.equal(clip.name, name); assert.ok(clip.length > 0 && clip.keys.length >= 2, name)
    assert.equal(clip.fps, 60); assert.ok(clip.ticks > 0)
    for (let t = 0; t <= 120; t++) finitePose(sample(clip, t), name + '@' + t)
    for (const t of [-1, -0.25, 0.5, 1e7]) finitePose(sample(clip, t), name + '@' + t)
    for (const seg of boneSegments(sample(clip, 7))) for (const v of [...seg.a, ...seg.b]) assert.ok(Number.isFinite(v), name)
    const pose = sample(clip, 3)
    for (const n of BONE_NAMES) assert.ok(pose.bones[n], name + ' 缺骨骼 ' + n)
    assert.ok(pose.bones.legF[1] > 0 && pose.bones.torso[1] > 0, name + ' 长度倍率为正')
  }
  assert.deepEqual(boneSegments(sample(H.idle, 0)).map(s => s.name),
    ['torso', 'head', 'armF', 'foreF', 'armB', 'foreB', 'legF', 'shinF', 'legB', 'shinB', 'scarf0', 'scarf1', 'scarf2', 'scarf3', 'scarf4'])
  // 世界坐标锚点：脚点落在 (x,y)，镜像后前脚在身后，头半径随 scale 放大
  const world = boneSegments(sample(H.idle, 0), { x: 480, y: 450, facing: -1, scale: 2 })
  const foot = world.find(s => s.name === 'shinF').b, headSeg = world.find(s => s.name === 'head')
  assert.ok(Math.abs(foot[1] - 450) < 1e-9, '脚点踩在地面上')
  assert.ok(Math.abs(foot[0] - (480 - 6 * 2)) < 1e-9, '镜像后前脚落在身后')
  assert.equal(headSeg.r, 8.4 * 2)
  const local = boneSegments(sample(H.idle, 0)).find(s => s.name === 'torso')
  assert.deepEqual(round(local.a), [0, -30]); assert.deepEqual(round(local.b), [0, -55])
  // 与 weapon.mjs stick() 的比例一致：髋 y-30、肩在髋上 25、头半径 8.4、腿 15+15
  const rest = joints(sample(H.idle, 0))
  assert.equal(rest.hip.y, -30); assert.equal(rest.sh.y, -55); assert.equal(rest.head.r, 8.4)
  assert.equal(rest.sh.x, rest.hip.x, '静止躯干不歪')
  const stand = joints(sample(H.land, H.land.length))
  assert.equal(stand.hip.y, -30); assert.equal(stand.footF.y, 0, '腿正好踩到脚点')
  // 空中片段两端就是旧的 A/B 表：上升 [10,14]/[-4,6] → 下落 [17,2]/[-15,17]
  assert.deepEqual(round(stickPose(sample(H.jump, 0)).F), [10, 14])
  assert.deepEqual(round(stickPose(sample(H.jump, 0)).B), [-4, 6])
  assert.deepEqual(round(stickPose(sample(H.fall, H.fall.length)).F), [17, 2])
  assert.deepEqual(round(stickPose(sample(H.fall, H.fall.length)).B), [-15, 17])
  assert.deepEqual(round(stickPose(sample(H.dash, 0)).F), [14, 6])
  assert.deepEqual(round(stickPose(sample(H.dash, 0)).B), [-16, 10])
  assert.equal(stickPose(sample(H.land, 0)).crouch, 12)
  assert.ok(Math.abs(stickPose(sample(H.land, 0)).sx - 1.14) < 1e-9)
  assert.ok(Math.abs(sample(H.hurt, 0).bones.torso[0] + 0.34) < 1e-9, '受击后仰')
  assert.ok(Math.abs(sample(H.aim, 0).bones.armF[0] - Math.PI / 2) < 1e-9, '举枪平举')
  // 翻滚转一整圈，且角速度前快后慢
  assert.ok(Math.abs(sample(H.flip, 0).root.rot) < 1e-9)
  assert.ok(Math.abs(sample(H.flip, 5).root.rot - 0.4375 * TAU) < 1e-6)
  assert.ok(Math.abs(sample(H.flip, 20).root.rot - TAU) < 1e-9)
  assert.equal(sample(H.flip, 99).root.rot, TAU, '末端夹紧')
  // 跑步循环闭合，脚目标就是 RUN 8 帧表
  assert.deepEqual(round(stickPose(sample(H.run, 0, 'step')).F), round(stickPose(sample(H.run, H.run.length, 'step')).F))
  runFrames().forEach((fr, i) => {
    const s = stickPose(sample(H.run, i * 3, 'step'))
    assert.deepEqual(round(s.F), [fr.F[0], fr.F[1]], '前脚 ' + i)
    assert.deepEqual(round(s.B), [fr.B[0], fr.B[1]], '后脚 ' + i)
    assert.equal(s.bob, fr.bob, '身体起伏 ' + i)
  })
  assert.deepEqual([H.run, H.idle, H.dash, H.aim].every(c => c.loop), true)
  assert.deepEqual([H.flip, H.land, H.hurt, H.light, H.heavy, H.execute, H.jump, H.fall].some(c => c.loop), false)
})

test('drawSkeleton：Proxy ctx 冒烟渲染，save/restore 成对、有折线、不改传入姿势', () => {
  const H = heroClips()
  let drawn = 0
  for (const name of CLIP_NAMES) for (const t of [0, 5, 13]) {
    const pose = sample(H[name], t), before = JSON.stringify(pose)
    for (const o of [{}, { x: 300, y: 450 }, { x: 100, y: 450, facing: -1, scale: 2 }, { alpha: 0.5, ghost: true }]) {
      const { ctx, calls, depth } = stubCtx()
      assert.equal(drawSkeleton(ctx, pose, o), true)
      assert.equal(depth(), 0, name + ' save/restore')
      assert.ok(calls.moveTo >= 4 && calls.lineTo >= 8, name + ' 折线 ' + calls.moveTo + '/' + calls.lineTo)
      assert.equal(calls.arc, 1, name + ' 头部')
      assert.equal(ctx.globalAlpha, 1, 'alpha 复原')
      assert.equal(JSON.stringify(pose), before, '绘制不改姿势')
      drawn++
    }
  }
  assert.equal(drawn, CLIP_NAMES.length * 12)
  const { ctx, calls, depth } = stubCtx()
  assert.equal(drawSkeleton(ctx, sample(H.idle, 0), { ghost: true }), true)   // 残影：无围巾、无眼缝
  assert.equal(depth(), 0); assert.equal(calls.arc, 1); assert.ok(calls.lineTo > 0)
  const plain = stubCtx()
  drawSkeleton(plain.ctx, sample(H.idle, 0))
  assert.ok(plain.calls.lineTo > calls.lineTo, '非残影多画围巾与眼缝')
})

test('drawActor：跑 / 跳 / 落 / 翻滚 / 冲刺 / 受击都走采样器，几何有限且 Canvas 状态平衡', () => {
  const k = { rest: -0.4, len: 46, wid: 9, thrust: false, charge: [12, 30] }
  const p = { ang: -0.4, ext: 0, lean: 0, crouch: 0 }
  const mk = o => ({ tick: 0, weapon: o.weapon || 'blade', wp: { act: o.act || 'idle' }, airJump: !!o.airJump,
    physics: { room: { oneWay: [] } }, ...(o.at ? { [o.at]: 0 } : {}),
    hero: { x: 200, y: 450, vx: o.vx || 0, vy: o.vy || 0, facing: o.facing || 1, grounded: o.grounded !== false,
      dashing: !!o.dashing, invulnerableUntil: 0, action: o.action || null } })
  const scenes = [
    ['站立', {}], ['跑', { vx: 260 }], ['慢走', { vx: 60 }], ['上升', { grounded: false, vy: -300, vx: 120 }],
    ['下落', { grounded: false, vy: 320, vx: 60 }], ['翻滚', { grounded: false, vy: -120, airJump: true, at: 'flipAt' }],
    ['落地', { at: 'landAt' }], ['冲刺', { dashing: true, vx: 420 }], ['受击', { at: 'hurtAt' }],
    ['蓄力中受击', { at: 'hurtAt', act: 'charge' }], ['背身翻滚', { grounded: false, airJump: true, facing: -1, at: 'flipAt', vy: -80 }],
    ['换武器', { weapon: 'spear', at: 'swapAt' }]]
  for (const [label, o] of scenes) {
    const w = mk(o), { ctx, calls, depth } = stubCtx()
    for (let t = 0; t < 30; t++) {
      w.tick = t
      drawActor(ctx, w, () => assert.fail(label + ' 不该退回 stick'), k, p)
      assert.equal(depth(), 0, label)
    }
    assert.ok(calls.moveTo > 0 && calls.lineTo > 0 && calls.arc > 0, label)
    w.hero.facing = -1; w.hero.vx = -w.hero.vx
    drawActor(ctx, w, () => {}, k, p)                              // 反向
    drawActor(ctx, w, () => {}, k, null)                           // p=null 退回 stick
    assert.equal(depth(), 0, label + ' 反向/退回')
  }
  // 跑步脚步与采样器一致：drawActor 内部取的就是 run 片段的脚目标
  const w = mk({ vx: 300 }), { ctx } = stubCtx()
  for (let t = 0; t < 4; t++) { w.tick = t; drawActor(ctx, w, () => {}, k, p) }
  assert.equal(ctx.globalAlpha, 1)
})
