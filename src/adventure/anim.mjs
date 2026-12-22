// 统一动画采样器：骨骼关键帧（defineClip/sample）+ 图集 flipbook（defineFlip/frameAt）+ 主角片段库 + 火柴人绘制。
// 空间约定：局部空间 +x 为面朝方向、+y 向下、原点是脚点；骨骼值一律 [角度弧度, 长度倍率]，角度 0 的指向见 BONES 注释。
// 根通道 root = {x, crouch, bob, rot, sx, sy}：髋 = (x, -30 + crouch + bob)，rot 以身体中心 (0,-34) 为轴、乘 facing 后生效。
// 时间约定：tick 是 60Hz 模拟帧；片段 fps 把 tick 换算成片段内帧数 f = tick * fps / 60，关键帧的 t 与 clip.length 都用帧数。
import {frameRect, frameIds} from './art.mjs'

const TAU = Math.PI * 2
const cl = (v, a, b) => (v < a ? a : v > b ? b : v)
const num = (v, fb = 0) => { const n = +v; return Number.isFinite(n) ? n : fb }
const eo = t => 1 - (1 - t) * (1 - t)
const ZERO = [0, 1]

// 骨骼表：[长度 px, 父骨骼, 静止角, 静止长度倍率]
//   torso  0 = 正上方，正值前倾            head  相对躯干，0 = 正上方
//   arm*   0 = 垂直向下，正值向前摆        fore* 相对上臂，正值肘部前收
//   leg*   0 = 垂直向下，正值向前迈        shin* 相对大腿，负值 = 屈膝（脚向后收）
//   scarf* 0 = 水平向后飘，正值下垂、负值上扬
export const BONES = Object.freeze({
  torso: [25, null, 0, 1], head: [12, 'torso', 0, 1],
  armF: [8.5, 'torso', 0.16, 1], foreF: [8.5, 'armF', 0.1, 1],
  armB: [8.5, 'torso', -0.16, 1], foreB: [8.5, 'armB', -0.1, 1],
  legF: [15, null, 0.14, 1], shinF: [15, 'legF', -0.06, 1],
  legB: [15, null, -0.14, 1], shinB: [15, 'legB', -0.03, 1],
  scarf0: [8, 'torso', -0.1, 1], scarf1: [8, 'scarf0', -0.02, 1], scarf2: [8, 'scarf1', 0.04, 1],
  scarf3: [8, 'scarf2', 0.1, 1], scarf4: [8, 'scarf3', 0.16, 1]
})
export const BONE_NAMES = Object.freeze(Object.keys(BONES))
export const ROOT_KEYS = Object.freeze(['x', 'crouch', 'bob', 'rot', 'sx', 'sy'])
const REST = Object.fromEntries(BONE_NAMES.map(n => [n, [BONES[n][2], BONES[n][3]]]))
const ROOT = Object.freeze({ x: 0, crouch: 0, bob: 0, rot: 0, sx: 1, sy: 1 })

function freeze(o) {
  for (const v of Object.values(o)) if (v && typeof v === 'object') freeze(v)
  return Object.freeze(o)
}
function readBones(b) {
  const out = {}
  if (!b || typeof b !== 'object') return out
  for (const [n, v] of Object.entries(b)) {
    if (!v || typeof v !== 'object') continue
    const r = REST[n] || ZERO
    out[n] = [num(v[0], r[0]), Math.max(0, num(v[1], r[1]))]     // 长度倍率不为负
  }
  return out
}
function readRoot(r) {
  const out = {}
  for (const k of ROOT_KEYS) out[k] = num(r?.[k], ROOT[k])
  return out
}

// ── 骨骼关键帧片段 ────────────────────────────────────────────────────────────
// defineClip({fps, loop, length, name, keys:[{t, bones:{名:[角度,倍率]}, root:{...}}]})
// 缺失的骨骼按静止姿势 REST 补齐，因此关键帧只需要写变化的部分。
export function defineClip(def) {
  const keys = (def?.keys || []).map(k => ({ t: num(k?.t), bones: readBones(k?.bones), root: readRoot(k?.root) }))
    .sort((a, b) => a.t - b.t)
  if (!keys.length) throw Error('anim.defineClip：至少需要一个关键帧')
  const fps = num(def?.fps, 60) > 0 ? num(def?.fps, 60) : 60
  const span = keys[keys.length - 1].t - keys[0].t
  const length = def?.length === undefined ? Math.max(0, span) : Math.max(0, num(def.length, 0))
  return freeze({ name: def?.name || '', fps, loop: !!def?.loop, keys, length, ticks: length * 60 / fps })
}

const EASE = {
  linear: u => u,
  in: u => u * u,
  out: u => 1 - (1 - u) * (1 - u),
  inOut: u => (u < .5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u)),
  step: u => (u >= 1 ? 1 : 0)                                  // 逐格，不插值（flipbook 手感）
}
function easeOf(opt) {
  const e = typeof opt === 'object' && opt ? opt.ease : opt
  if (typeof e === 'function') return u => cl(num(e(u), u), 0, 1)
  return EASE[e] || EASE.linear
}

function mix(clip, a, b, u, t) {
  const bones = {}
  for (const n of new Set([...BONE_NAMES, ...Object.keys(a.bones || {}), ...Object.keys(b.bones || {})])) {
    const A = a.bones?.[n] || REST[n] || ZERO, B = b.bones?.[n] || REST[n] || ZERO
    bones[n] = [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u]
  }
  const root = {}
  const ra = a.root || ROOT, rb = b.root || ROOT
  for (const k of ROOT_KEYS) root[k] = ra[k] + (rb[k] - ra[k]) * u
  return { clip: clip || null, name: clip?.name || '', t, u, bones, root }
}

// sample(clip, tick, ease?) → {clip,name,t,u,bones,root}
// ease 可为 'linear' | 'in' | 'out' | 'inOut' | 'step'、自定函数，或 {ease}；两端夹紧，loop 回绕，负 / 小数 tick 安全。
export function sample(clip, tick, opt) {
  const keys = clip?.keys
  if (!keys || !keys.length) return mix(null, { bones: REST, root: ROOT }, { bones: REST, root: ROOT }, 0, 0)
  const fps = clip.fps > 0 ? clip.fps : 60
  let f = num(tick) * fps / 60
  const first = keys[0].t, n = keys.length
  if (clip.loop && n > 1) {
    const span = clip.length > 0 ? clip.length : keys[n - 1].t - first
    if (span > 0) f = ((f - first) % span + span) % span + first
  }
  let i = 0
  while (i < n - 1 && f >= keys[i + 1].t) i++
  const a = keys[i], b = keys[Math.min(i + 1, n - 1)]
  const raw = b.t > a.t ? (f - a.t) / (b.t - a.t) : (f >= a.t ? 1 : 0)
  return mix(clip, a, b, easeOf(opt)(cl(num(raw, 0), 0, 1)), f)
}

// 两个姿势按 u 混合（用于跳跃→下落这类连续过渡），u 夹紧到 0..1。
export function blend(a, b, u) {
  const t = cl(num(u), 0, 1)
  return mix(null, a, b, t, (num(a?.t) + (num(b?.t) - num(a?.t)) * t))
}

// play(state, clip, tick)：state 记住片段与起点，换片段即从当前 tick 重新开始；表现层每帧调用。
export function play(state, clip, tick) {
  const s = state && typeof state === 'object' ? state : {}
  const t = Math.max(0, Math.floor(num(tick)))
  if (s.clip !== clip || !Number.isFinite(s.from) || t < s.from) s.from = t
  s.clip = clip
  s.pose = sample(clip, t - s.from)
  return s.pose
}

// ── flipbook · 图集裁切 ─────────────────────────────────────────────────────
// defineFlip({sheet, frames:[{x,y,w,h} | 裁切 id | {cut:'id'}], fps, loop, anchor})
// anchor 默认 {x:.5,y:1}（脚点），与角色坐标一致。
export function defineFlip(def) {
  const fps = num(def?.fps, 60) > 0 ? num(def?.fps, 60) : 60
  const sheetName = def?.sheet || ''
  const frames = (def?.frames || []).map(fr => readFrame(fr, sheetName))
  if (!frames.length) throw Error('anim.defineFlip：至少需要一帧')
  const a = def?.anchor
  const anchor = typeof a === 'string'
    ? ({ foot: { x: .5, y: 1 }, center: { x: .5, y: .5 }, top: { x: .5, y: 0 } }[a] || { x: .5, y: 1 })
    : { x: num(a?.x, .5), y: num(a?.y, 1) }
  return freeze({ name: def?.name || '', sheet: sheetName || frames[0].sheet || '', fps,
    loop: def?.loop !== false, anchor, frames, length: frames.length, ticks: frames.length * 60 / fps })
}
function readFrame(fr, sheet) {
  const cut = typeof fr === 'string' ? fr : fr?.cut
  if (cut !== undefined) {
    const r = frameRect(cut)
    if (!r) throw Error('anim：未知的图集裁切 ' + cut)
    return typeof fr === 'string' ? r : { ...r, ...fr }
  }
  const w = num(fr?.w), h = num(fr?.h)
  if (!(w > 0 && h > 0)) throw Error('anim：flipbook 帧需要正的 w/h')
  return { sheet: fr?.sheet || sheet || '', x: num(fr?.x), y: num(fr?.y), w, h, edge: fr?.edge }
}

// frameAt(flip, tick) → {index, u, frame, rect, sheet, anchor}；loop 回绕、非 loop 夹紧，负 tick 安全。
export function frameAt(flip, tick) {
  const fr = flip?.frames || [], n = fr.length
  const raw = num(tick) * (flip?.fps > 0 ? flip.fps : 60) / 60
  let i = Math.floor(raw)
  if (!Number.isFinite(i)) i = 0
  i = flip?.loop !== false && n > 0 ? ((i % n) + n) % n : cl(i, 0, Math.max(0, n - 1))
  const f = n ? fr[i] : null
  return { index: n ? i : -1, u: Number.isFinite(raw) ? raw - Math.floor(raw) : 0,
    frame: f, rect: f, sheet: f?.sheet || flip?.sheet || '', anchor: flip?.anchor || { x: .5, y: 1 } }
}

// drawFlip(ctx, flip, images, tick, x, y, {scale, alpha, facing})：images 是 loadArt() 的图集对象；缺图返回 false。
export function drawFlip(ctx, flip, images, tick, x, y, o = {}) {
  const f = frameAt(flip, tick), r = f.rect
  const img = r && images?.[f.sheet]
  if (!img) return false
  const sc = num(o.scale, 1), w = r.w * sc, h = r.h * sc
  ctx.save()
  ctx.globalAlpha *= num(o.alpha, 1)
  ctx.translate(num(x), num(y))
  if (o.facing < 0) ctx.scale(-1, 1)
  ctx.drawImage(img, r.x, r.y, r.w, r.h, -w * f.anchor.x, -h * f.anchor.y, w, h)
  ctx.restore()
  return true
}

const flips = {}
// atlasFlip(图集名, 裁切 id 数组, {fps,loop,anchor})：帧全部来自 art.mjs 的裁切表，不写死坐标。
export function atlasFlip(sheet, ids, o = {}) {
  return defineFlip({ name: o.name || sheet, sheet, frames: ids || frameIds(sheet),
    fps: o.fps ?? 6, loop: o.loop !== false, anchor: o.anchor || 'foot' })
}
export function hunterFlip() { return flips.hunter ??= atlasFlip('hunter', frameIds('hunter'), { fps: 5 }) }
export function foesFlip() { return flips.foes ??= atlasFlip('foes', frameIds('foes'), { fps: 5 }) }

// ── 跑步循环：8 帧脚目标表（原 poses.mjs 的 RUN）─────────────────────────────
export const RUN = Object.freeze([[13, 0, -2], [8, 9, -3], [0, 14, -2], [-8, 12, 0],
  [-13, 3, -1], [-9, 1, -2], [-2, 2, -3], [7, 3, -2]])
// 每帧 [前脚 x, 前脚抬起, 后脚 x, 后脚抬起, 身体起伏]，后脚取 +4 帧
export function runFrames() {
  return RUN.map((r, i) => ({ t: i * 3, F: [r[0], r[1]], B: [RUN[(i + 4) % 8][0], RUN[(i + 4) % 8][1]], bob: r[2] }))
}

const LEG = 15
// 脚目标（脚点空间：x 向前，lift 离地）→ [大腿角, 小腿相对角]，等长两段解析解；够不着就整体拉长，永不出 NaN。
function legIk(fx, lift, root) {
  const hipY = -30 + (root?.crouch || 0) + (root?.bob || 0)
  const dx = fx - (root?.x || 0), dy = -lift - hipY
  const d = Math.hypot(dx, dy), th = Math.atan2(dx, dy), m = Math.max(1, d / (2 * LEG))
  const ph = Math.acos(cl(d / (2 * LEG), -1, 1))
  return [[th + ph, m], [-2 * ph, m]]
}
const K = (t, bones, root) => ({ t, bones, root })
const R = (o = {}) => ({ x: 0, crouch: 0, bob: 0, rot: 0, sx: 1, sy: 1, ...o })
const legs = (F, B, root) => {
  const [lf, sf] = legIk(F[0], F[1], root), [lb, sb] = legIk(B[0], B[1], root)
  return { legF: lf, shinF: sf, legB: lb, shinB: sb }
}
const SCARF = (a, w = 0.06) => ({ scarf0: [a, 1], scarf1: [a + w, 1], scarf2: [a + w * 2, 1], scarf3: [a + w * 3, 1], scarf4: [a + w * 4, 1] })

// ── 主角片段库 ────────────────────────────────────────────────────────────────
// 比例与 weapon.mjs 的 stick() 一致：髋 y-30、肩在髋上 25、头半径 8.4、单段腿 15、单段臂 8.5。
export const CLIP_NAMES = Object.freeze(['idle', 'run', 'jump', 'fall', 'flip', 'land', 'dash', 'hurt', 'light', 'heavy', 'execute', 'aim'])

function buildHeroClips() {
  const idle0 = K(0, { ...legs([6, 0], [-6, 0], R()), head: [-0.04, 1], armF: [0.18, 1], foreF: [0.22, 1],
    armB: [-0.2, 1], foreB: [-0.18, 1], ...SCARF(-0.12) }, R())
  const jumpEnd = { ...legs([13, 10], [-8, 11], R({ crouch: 3 })), torso: [0.08, 1], head: [-0.04, 1],
    armF: [-0.3, 1], foreF: [0.45, 1], armB: [0.35, 1], foreB: [0.3, 1], ...SCARF(-0.3, 0.05) }
  const dashPose = (lift) => ({ ...legs([14, 6], [-16, 10], R({ crouch: 4 })), torso: [0.5, 1], head: [-0.35, 1],
    armF: [-0.9, 1], foreF: [0.4, 1], armB: [0.7, 1], foreB: [0.3, 1], ...SCARF(-0.34 - lift, 0.05) })
  const dashRoot = R({ crouch: 4, sx: 1.1, sy: 0.92 })

  const runKeys = runFrames().map(fr => {
    const root = R({ crouch: 1, bob: fr.bob })
    return K(fr.t, { ...legs(fr.F, fr.B, root), torso: [0.1, 1], head: [-0.06, 1],
      armF: [-fr.F[0] / 13 * 0.85 + 0.12, 1], foreF: [0.55, 1],
      armB: [-fr.B[0] / 13 * 0.85 + 0.12, 1], foreB: [0.55, 1], ...SCARF(-0.3, 0.06) }, root)
  })
  runKeys.push({ ...runKeys[0], t: 24 })                    // 闭合关键帧：循环末尾回到第 0 帧

  const clips = {
    // 呼吸：90 tick 循环，只动起伏 / 头 / 围巾
    idle: defineClip({ name: 'idle', fps: 60, loop: true, length: 90, keys: [
      idle0,
      K(30, { ...legs([6, 0], [-6, 0], R({ bob: -1.2 })), torso: [0.03, 1], head: [0.03, 1], armF: [0.14, 1],
        foreF: [0.26, 1], armB: [-0.24, 1], foreB: [-0.14, 1], ...SCARF(-0.2) }, R({ bob: -1.2 })),
      K(60, { ...legs([6, 0], [-6, 0], R({ bob: 0.7 })), torso: [-0.02, 1], head: [-0.05, 1], armF: [0.2, 1],
        foreF: [0.2, 1], armB: [-0.17, 1], foreB: [-0.2, 1], ...SCARF(-0.06) }, R({ bob: 0.7 })),
      { ...idle0, t: 90 }
    ] }),
    // 跑步：RUN 8 帧 × 3 tick = 24 tick 循环，腿角由脚目标解析反解
    run: defineClip({ name: 'run', fps: 60, loop: true, length: 24, keys: runKeys }),
    // 上升团腿（14 tick，末端与 fall 首帧一致，方便 blend）
    jump: defineClip({ name: 'jump', fps: 60, keys: [
      K(0, { ...legs([10, 14], [-4, 6], R({ crouch: 3 })), torso: [0.1, 1], head: [-0.08, 1],
        armF: [-0.55, 1], foreF: [0.5, 1], armB: [0.5, 1], foreB: [0.35, 1], ...SCARF(-0.42, 0.03) }, R({ crouch: 3 })),
      K(14, jumpEnd, R({ crouch: 3 }))
    ] }),
    // 下落展腿（16 tick）
    fall: defineClip({ name: 'fall', fps: 60, keys: [
      K(0, jumpEnd, R({ crouch: 3 })),
      K(16, { ...legs([17, 2], [-15, 17], R({ crouch: 3 })), torso: [-0.06, 1], head: [0.12, 1],
        armF: [0.9, 1], foreF: [0.15, 1], armB: [-0.9, 1], foreB: [-0.2, 1], ...SCARF(0.06) }, R({ crouch: 3 }))
    ] }),
    // 二段跳翻滚：20 tick 转一整圈，rot 用 ease-out 采样后烘进关键帧
    flip: defineClip({ name: 'flip', fps: 60, keys: [0, 5, 10, 15, 20].map(t => {
      const root = R({ crouch: 6, rot: eo(t / 20) * TAU })
      return K(t, { ...legs([8, 18], [-6, 16], root), torso: [0.2, 1], head: [0.22, 1],
        armF: [0.6, 1], foreF: [0.9, 1], armB: [0.4, 1], foreB: [0.8, 1], ...SCARF(-0.5, 0.04) }, root)
    }) }),
    // 落地压缩：9 tick，横向 +14% / 纵向 -12%
    land: defineClip({ name: 'land', fps: 60, keys: [
      K(0, { ...legs([9, 0], [-9, 0], R({ crouch: 12 })), torso: [0.14, 1], head: [0.1, 1],
        armF: [0.5, 1], foreF: [0.3, 1], armB: [-0.5, 1], foreB: [-0.3, 1], ...SCARF(0.16) }, R({ crouch: 12, sx: 1.14, sy: 0.88 })),
      K(4, { ...legs([9, 0], [-9, 0], R({ crouch: 5 })), torso: [0.07, 1], head: [0.04, 1],
        armF: [0.3, 1], foreF: [0.24, 1], armB: [-0.34, 1], foreB: [-0.22, 1], ...SCARF(0.02) }, R({ crouch: 5, sx: 1.05, sy: 0.95 })),
      K(9, { ...legs([6, 0], [-6, 0], R()), torso: [0, 1], head: [0, 1], armF: [0.16, 1], foreF: [0.2, 1],
        armB: [-0.2, 1], foreB: [-0.2, 1], ...SCARF(-0.1) }, R())
    ] }),
    // 冲刺：12 tick 循环，围巾抖动
    dash: defineClip({ name: 'dash', fps: 60, loop: true, length: 12, keys: [
      K(0, dashPose(0), dashRoot), K(6, dashPose(0.12), dashRoot), K(12, dashPose(0), dashRoot)
    ] }),
    // 受击：12 tick，前伸手臂、后仰
    hurt: defineClip({ name: 'hurt', fps: 60, keys: [
      K(0, { ...legs([10, 0], [-12, 0], R({ crouch: 4 })), torso: [-0.34, 1], head: [-0.3, 1],
        armF: [2.2, 1], foreF: [0.25, 1], armB: [1.9, 1], foreB: [0.2, 1], ...SCARF(0.34) }, R({ crouch: 4 })),
      K(5, { ...legs([8, 0], [-9, 0], R({ crouch: 2 })), torso: [-0.16, 1], head: [-0.14, 1],
        armF: [1.5, 1], foreF: [0.35, 1], armB: [1.1, 1], foreB: [0.3, 1], ...SCARF(0.14) }, R({ crouch: 2 })),
      K(12, { ...legs([6, 0], [-6, 0], R()), torso: [0, 1], head: [0, 1], armF: [0.3, 1], foreF: [0.2, 1],
        armB: [-0.2, 1], foreB: [-0.2, 1], ...SCARF(-0.06) }, R())
    ] }),
    // 轻击三段连击：42 tick = 3 × 14（横斩 / 反手 / 过顶下劈）
    light: defineClip({ name: 'light', fps: 60, length: 42, keys: [
      K(0, { ...legs([7, 0], [-7, 0], R({ crouch: 2 })), torso: [-0.12, 1], armF: [-0.6, 1], foreF: [-0.4, 1],
        armB: [0.4, 1], foreB: [0.3, 1], ...SCARF(-0.2) }, R({ crouch: 2 })),
      K(3, { ...legs([10, 0], [-9, 0], R({ crouch: 3 })), torso: [0.3, 1], head: [0.05, 1], armF: [2.2, 1],
        foreF: [0.1, 1], armB: [-0.7, 1], foreB: [0.3, 1], ...SCARF(-0.36) }, R({ crouch: 3 })),
      K(9, { ...legs([8, 0], [-8, 0], R({ crouch: 2 })), torso: [0.14, 1], armF: [1.4, 1], foreF: [0.5, 1],
        armB: [-0.4, 1], foreB: [0.3, 1], ...SCARF(-0.22) }, R({ crouch: 2 })),
      K(14, { ...legs([9, 0], [-9, 0], R({ crouch: 3 })), torso: [-0.1, 1], armF: [2.6, 1], foreF: [0.7, 1],
        armB: [-0.6, 1], foreB: [0.4, 1], ...SCARF(-0.1) }, R({ crouch: 3 })),
      K(17, { ...legs([11, 0], [-10, 0], R({ crouch: 4 })), torso: [0.34, 1], head: [0.06, 1], armF: [0.4, 1],
        foreF: [0.1, 1], armB: [-0.9, 1], foreB: [0.3, 1], ...SCARF(-0.4) }, R({ crouch: 4 })),
      K(23, { ...legs([8, 0], [-8, 0], R({ crouch: 3 })), torso: [0.16, 1], armF: [0.8, 1], foreF: [0.4, 1],
        armB: [-0.5, 1], foreB: [0.3, 1], ...SCARF(-0.24) }, R({ crouch: 3 })),
      K(28, { ...legs([8, 0], [-9, 0], R({ crouch: 5 })), torso: [-0.26, 1], head: [-0.1, 1], armF: [-2.4, 1],
        foreF: [-0.6, 1], armB: [-1.4, 1], foreB: [-0.4, 1], ...SCARF(-0.1) }, R({ crouch: 5 })),
      K(32, { ...legs([11, 0], [-12, 0], R({ crouch: 8 })), torso: [0.46, 1], head: [0.12, 1], armF: [1.6, 1],
        foreF: [0.15, 1], armB: [1.2, 1], foreB: [0.2, 1], ...SCARF(-0.44) }, R({ crouch: 8, sx: 1.04, sy: 0.94 })),
      K(42, { ...legs([6, 0], [-6, 0], R()), torso: [0, 1], head: [0, 1], armF: [0.16, 1], foreF: [0.2, 1],
        armB: [-0.2, 1], foreB: [-0.2, 1], ...SCARF(-0.12) }, R())
    ] }),
    // 蓄力两档：22 tick 一档、38 tick 二档、44 tick 放手，共 54 tick
    heavy: defineClip({ name: 'heavy', fps: 60, length: 54, keys: [
      K(0, { ...legs([6, 0], [-6, 0], R()), torso: [0, 1], armF: [0.16, 1], foreF: [0.2, 1],
        armB: [-0.2, 1], foreB: [-0.2, 1], ...SCARF(-0.12) }, R()),
      K(10, { ...legs([7, 0], [-8, 0], R({ crouch: 3 })), torso: [-0.12, 1], armF: [-1.2, 1], foreF: [-0.5, 1],
        armB: [-0.5, 1], foreB: [-0.3, 1], ...SCARF(-0.3) }, R({ crouch: 3 })),
      K(22, { ...legs([8, 0], [-9, 0], R({ crouch: 6 })), torso: [-0.22, 1], head: [-0.12, 1], armF: [-2.2, 1],
        foreF: [-0.7, 1], armB: [-0.9, 1], foreB: [-0.4, 1], ...SCARF(-0.44) }, R({ crouch: 6, sx: 1.03 })),
      K(38, { ...legs([9, 0], [-10, 0], R({ crouch: 9 })), torso: [-0.3, 1], head: [-0.16, 1], armF: [-2.7, 1],
        foreF: [-0.9, 1], armB: [-1.2, 1], foreB: [-0.5, 1], ...SCARF(-0.52) }, R({ crouch: 9, sx: 1.06, sy: 0.97 })),
      K(44, { ...legs([12, 0], [-11, 0], R({ crouch: 6 })), torso: [0.6, 1], head: [0.16, 1], armF: [1.5, 1],
        foreF: [0.2, 1], armB: [-1, 1], foreB: [0.3, 1], ...SCARF(-0.5) }, R({ crouch: 6, sx: 1.1, sy: 0.9 })),
      K(54, { ...legs([6, 0], [-6, 0], R()), torso: [0, 1], head: [0, 1], armF: [0.3, 1], foreF: [0.2, 1],
        armB: [-0.2, 1], foreB: [-0.2, 1], ...SCARF(-0.1) }, R())
    ] }),
    // 处决：36 tick，过顶蓄力后下砸
    execute: defineClip({ name: 'execute', fps: 60, length: 36, keys: [
      K(0, { ...legs([6, 0], [-6, 0], R()), torso: [0, 1], armF: [0.16, 1], foreF: [0.2, 1],
        armB: [-0.2, 1], foreB: [-0.2, 1], ...SCARF(-0.12) }, R()),
      K(8, { ...legs([8, 0], [-9, 0], R({ crouch: 7 })), torso: [-0.3, 1], head: [-0.18, 1], armF: [-2.5, 1],
        foreF: [-0.8, 1], armB: [-1.6, 1], foreB: [-0.5, 1], ...SCARF(-0.46) }, R({ crouch: 7 })),
      K(14, { ...legs([9, 0], [-10, 0], R({ crouch: 9 })), torso: [-0.36, 1], head: [-0.2, 1], armF: [-2.9, 1],
        foreF: [-0.95, 1], armB: [-1.9, 1], foreB: [-0.6, 1], ...SCARF(-0.54) }, R({ crouch: 9, sx: 1.05, sy: 0.96 })),
      K(20, { ...legs([12, 0], [-13, 0], R({ crouch: 13 })), torso: [0.72, 1], head: [0.22, 1], armF: [1.2, 1],
        foreF: [0.1, 1], armB: [1, 1], foreB: [0.2, 1], ...SCARF(-0.5) }, R({ crouch: 13, sx: 1.12, sy: 0.86 })),
      K(28, { ...legs([10, 0], [-11, 0], R({ crouch: 10 })), torso: [0.5, 1], head: [0.16, 1], armF: [1, 1],
        foreF: [0.2, 1], armB: [0.8, 1], foreB: [0.25, 1], ...SCARF(-0.4) }, R({ crouch: 10, sx: 1.06, sy: 0.92 })),
      K(36, { ...legs([6, 0], [-6, 0], R()), torso: [0, 1], head: [0, 1], armF: [0.3, 1], foreF: [0.2, 1],
        armB: [-0.2, 1], foreB: [-0.2, 1], ...SCARF(-0.12) }, R())
    ] }),
    // 举枪：30 tick 循环，前手平举、后手托枪、双腿站稳
    aim: defineClip({ name: 'aim', fps: 60, loop: true, length: 30, keys: [
      K(0, { ...legs([9, 0], [-11, 0], R({ crouch: 2 })), torso: [-0.06, 1], head: [0.06, 1], armF: [Math.PI / 2, 1],
        foreF: [0, 1], armB: [-0.5, 1], foreB: [0.9, 1], ...SCARF(-0.14) }, R({ crouch: 2 })),
      K(15, { ...legs([9, 0], [-11, 0], R({ crouch: 2, bob: -0.6 })), torso: [-0.05, 1], head: [0.05, 1],
        armF: [Math.PI / 2 - 0.04, 1], foreF: [0.02, 1], armB: [-0.52, 1], foreB: [0.9, 1], ...SCARF(-0.2) },
        R({ crouch: 2, bob: -0.6 })),
      K(30, { ...legs([9, 0], [-11, 0], R({ crouch: 2 })), torso: [-0.06, 1], head: [0.06, 1], armF: [Math.PI / 2, 1],
        foreF: [0, 1], armB: [-0.5, 1], foreB: [0.9, 1], ...SCARF(-0.14) }, R({ crouch: 2 }))
    ] })
  }
  return clips
}

let HERO = null
// heroClips() → {idle, run, jump, fall, flip, land, dash, hurt, light, heavy, execute, aim}，首次调用后缓存并冻结。
export function heroClips() { return HERO ??= freeze(buildHeroClips()) }

// ── 正向运动学（单一实现，绘制与 stickPose 共用）──────────────────────────────
export function joints(pose) {
  const b = pose?.bones || {}, r = pose?.root || ROOT
  const g = n => {
    const v = b[n], d = BONES[n]
    return v && typeof v === 'object' ? [num(v[0], d?.[2] ?? 0), Math.max(0, num(v[1], d?.[3] ?? 1))] : [d?.[2] ?? 0, d?.[3] ?? 1]
  }
  const cr = num(r.crouch), hip = { x: num(r.x), y: -30 + cr + num(r.bob) }
  const [ta, tl] = g('torso'), lean = Math.sin(ta) * tl
  const sh = { x: hip.x + lean * 30, y: hip.y - 25 * tl + cr * 0.35 }
  const [ha, hl] = g('head'), hd = ta + ha
  const head = { x: sh.x + Math.sin(hd) * 12 * hl + 2, y: sh.y - Math.cos(hd) * 12 * hl, r: 8.4 * hl }
  // 长度倍率只作用于本段骨骼，不沿链条累乘（legIk 两段各给同一个倍率即为整条腿拉伸）
  const chain = (org, base, l1, n1, l2, n2) => {
    const [a1, m1] = g(n1), [a2, m2] = g(n2)
    const mid = { x: org.x + Math.sin(base + a1) * l1 * m1, y: org.y + Math.cos(base + a1) * l1 * m1 }
    const a3 = base + a1 + a2
    return [mid, { x: mid.x + Math.sin(a3) * l2 * m2, y: mid.y + Math.cos(a3) * l2 * m2 }]
  }
  const arm = { x: sh.x, y: sh.y + 4 }
  const [kneeF, footF] = chain(hip, 0, 15, 'legF', 15, 'shinF')
  const [kneeB, footB] = chain(hip, 0, 15, 'legB', 15, 'shinB')
  const [elbF, handF] = chain(arm, 0, 8.5, 'armF', 8.5, 'foreF')
  const [elbB, handB] = chain(arm, 0, 8.5, 'armB', 8.5, 'foreB')
  const scarf = [{ x: sh.x - 2, y: sh.y + 3 }]
  for (let i = 0; i < 5; i++) {
    const [a, m] = g('scarf' + i), p = scarf[i]
    scarf.push({ x: p.x - Math.cos(a) * 8 * m, y: p.y + Math.sin(a) * 8 * m })
  }
  return { hip, sh, lean, head, kneeF, footF, kneeB, footB, elbF, handF, elbB, handB, scarf }
}

// 采样姿势 → poses.mjs 旧的姿态量：A/B = [脚 x, 抬起]，髋起伏与下蹲分开，翻滚角不乘 facing。
export function stickPose(pose) {
  const j = joints(pose), r = pose?.root || ROOT
  return { F: [j.footF.x, -j.footF.y], B: [j.footB.x, -j.footB.y], lean: j.lean,
    crouch: num(r.crouch), bob: num(r.bob), sx: num(r.sx, 1), sy: num(r.sy, 1), rot: num(r.rot) }
}

// boneSegments(pose, {x,y,facing,scale}) → 世界坐标线段，用于标注骨骼名；无选项时返回局部坐标。
export function boneSegments(pose, o) {
  const j = joints(pose), r = pose?.root || ROOT
  const f = o && o.facing < 0 ? -1 : 1, sc = o ? num(o.scale, 1) : 1
  const sx = num(r.sx, 1), sy = num(r.sy, 1), rot = num(r.rot) * f
  const X = o ? num(o.x) : 0, Y = o ? num(o.y) : 0, c = Math.cos(rot), s = Math.sin(rot)
  const map = p => {
    const px = f * sx * p.x, py = sy * p.y + 34
    return [X + (px * c - py * s) * sc, Y + (px * s + py * c - 34) * sc]
  }
  const arm = { x: j.sh.x, y: j.sh.y + 4 }
  const seg = (name, a, b, extra) => ({ name, a: map(a), b: map(b), ...extra })
  return [seg('torso', j.hip, j.sh), seg('head', j.head, { x: j.head.x, y: j.head.y - j.head.r }, { r: j.head.r * sc }),
    seg('armF', arm, j.elbF), seg('foreF', j.elbF, j.handF), seg('armB', arm, j.elbB), seg('foreB', j.elbB, j.handB),
    seg('legF', j.hip, j.kneeF), seg('shinF', j.kneeF, j.footF), seg('legB', j.hip, j.kneeB), seg('shinB', j.kneeB, j.footB),
    ...j.scarf.slice(0, 5).map((p, i) => seg('scarf' + i, p, j.scarf[i + 1]))]
}

// ── 火柴人绘制：线宽 / 配色沿用 stick()，内部 save/restore，不改模拟 ───────────
const BODY = '#eef4ff', SCARF_OUT = 'rgba(96,226,255,0.95)', SCARF_IN = 'rgba(238,255,255,0.85)'
export function drawSkeleton(ctx, pose, o = {}) {
  const j = joints(pose), r = pose?.root || ROOT
  const f = o.facing < 0 ? -1 : 1, sc = num(o.scale, 1), al = num(o.alpha, 1)
  const col = o.ghost ? 'rgba(120,236,255,' + (0.32 * al).toFixed(3) + ')' : BODY
  ctx.save()
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'
  ctx.translate(num(o.x), num(o.y))
  if (sc !== 1) ctx.scale(sc, sc)
  ctx.globalAlpha *= al
  if (r.rot) { ctx.translate(0, -34); ctx.rotate(num(r.rot) * f); ctx.translate(0, 34) }   // 翻滚绕身体中心
  ctx.scale(f * num(r.sx, 1), num(r.sy, 1))
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 3.4
  ctx.beginPath()
  for (const [knee, foot] of [[j.kneeF, j.footF], [j.kneeB, j.footB]]) {                  // 髋 → 膝 → 脚 → 靴尖
    ctx.moveTo(j.hip.x, j.hip.y); ctx.lineTo(knee.x, knee.y); ctx.lineTo(foot.x, foot.y)
    ctx.lineTo(foot.x + 5, foot.y)
  }
  ctx.moveTo(j.hip.x, j.hip.y); ctx.lineTo(j.sh.x, j.sh.y)                                 // 躯干
  ctx.stroke()
  ctx.lineWidth = 3; ctx.beginPath()                                                       // 后手（画在身后）
  ctx.moveTo(j.sh.x, j.sh.y + 4); ctx.lineTo(j.elbB.x, j.elbB.y); ctx.lineTo(j.handB.x, j.handB.y); ctx.stroke()
  if (!o.ghost) {                                                                          // 围巾：外层青 + 内层白
    ctx.beginPath(); ctx.moveTo(j.scarf[0].x, j.scarf[0].y)
    for (let i = 1; i < j.scarf.length; i++) ctx.lineTo(j.scarf[i].x, j.scarf[i].y)
    ctx.strokeStyle = SCARF_OUT; ctx.lineWidth = 5.5; ctx.stroke()
    ctx.strokeStyle = SCARF_IN; ctx.lineWidth = 2; ctx.stroke()
  }
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(j.head.x, j.head.y, j.head.r, 0, TAU); ctx.fill()   // 头
  if (!o.ghost) {                                                                          // 朝向眼缝
    ctx.strokeStyle = '#153345'; ctx.lineWidth = 3; ctx.beginPath()
    ctx.moveTo(j.head.x + 2, j.head.y - 1); ctx.lineTo(j.head.x + 6.5, j.head.y - 1); ctx.stroke()
  }
  ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath()                                // 前手
  ctx.moveTo(j.sh.x, j.sh.y + 4); ctx.lineTo(j.elbF.x, j.elbF.y); ctx.lineTo(j.handF.x, j.handF.y); ctx.stroke()
  ctx.restore()
  return true
}
