// 动画片段预览：空格播放/暂停，←/→ 切片段，↑/↓ 调速，B 骨骼名，G 残影，F 镜像，R 重播。
// 纯表现层工具：不创建世界、不跑模拟，只调 anim.mjs 的采样器与图集裁切。
import {heroClips, sample, drawSkeleton, boneSegments, frameAt, drawFlip, hunterFlip, foesFlip, CLIP_NAMES} from './anim.mjs'
import {loadArt, frameIds, frameRect} from './art.mjs'

const TAU = Math.PI * 2
const canvas = document.querySelector('canvas')
const ctx = canvas.getContext('2d')
const H = heroClips()
const GOLD = '#e2c693', PAPER = '#fff2d3', DIM = '#94a8bc', TEAL = '#8bfbe2', BODY = '#eef4ff'
const BODY_FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui'
const state = { i: 0, tick: 0, playing: true, speed: 1, labels: true, ghosts: true, facing: 1 }
let art = null
loadArt().then(a => { art = a })

const clip = () => H[CLIP_NAMES[state.i]]
// 非循环片段播完停 18 tick 再重来，方便看收尾姿势
const local = () => {
  const c = clip()
  return Math.min(state.tick % (c.ticks + (c.loop ? 0 : 18)), c.ticks)
}
function text(str, x, y, color, size = 12, align = 'left', font = BODY_FONT) {
  ctx.fillStyle = color; ctx.font = '500 ' + size + 'px ' + font
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic'
  ctx.fillText(str, x, y)
}
function panel(x, y, w, h) {
  ctx.fillStyle = '#040f1cd9'; ctx.fillRect(x, y, w, h)
  ctx.strokeStyle = '#bfb08a66'; ctx.lineWidth = 1; ctx.strokeRect(x + .5, y + .5, w - 1, h - 1)
}

function draw() {
  const c = clip(), t = local(), pose = sample(c, t)
  ctx.fillStyle = '#050b16'; ctx.fillRect(0, 0, 960, 540)
  const ground = 452, ax = 300, ay = 430, scale = 2.4
  // 地面与脚点参考线
  ctx.strokeStyle = '#2b4152'; ctx.lineWidth = 1; ctx.beginPath()
  ctx.moveTo(24, ground + .5); ctx.lineTo(596, ground + .5); ctx.stroke()
  ctx.strokeStyle = '#1a2938'
  for (let x = 24; x < 596; x += 24) { ctx.beginPath(); ctx.moveTo(x, ground + 6); ctx.lineTo(x + 12, ground + 6); ctx.stroke() }
  text('地面 y=450 · 脚点坐标', 28, ground + 24, '#5d7386', 11)
  // 残影：前 6 个采样
  if (state.ghosts) {
    for (let k = 6; k >= 1; k--) {
      const back = t - k * 3
      if (back < 0 && !c.loop) continue
      drawSkeleton(ctx, sample(c, back), { x: ax, y: ay, facing: state.facing, scale, alpha: 0.2 - k * 0.026, ghost: true })
    }
  }
  drawSkeleton(ctx, pose, { x: ax, y: ay, facing: state.facing, scale })
  // 骨骼名 + 关节
  if (state.labels) {
    for (const s of boneSegments(pose, { x: ax, y: ay, facing: state.facing, scale })) {
      const mx = (s.a[0] + s.b[0]) / 2, my = (s.a[1] + s.b[1]) / 2
      ctx.fillStyle = TEAL; ctx.beginPath(); ctx.arc(s.a[0], s.a[1], 1.6, 0, TAU); ctx.fill()
      text(s.name, mx + 5, my - 4, '#79e0d0', 10)
    }
    text('骨骼：' + boneSegments(pose).length + ' 段 · 半径 ' + pose.root.sx.toFixed(2), 28, 32, '#5d7386', 11)
  }
  // 右侧片段清单
  panel(608, 20, 328, 268)
  text('主 角 片 段', 626, 44, GOLD, 12)
  CLIP_NAMES.forEach((name, i) => {
    const k = H[name], y = 66 + i * 18, on = i === state.i
    if (on) { ctx.fillStyle = '#0d2436'; ctx.fillRect(618, y - 12, 308, 16) }
    text(on ? '▸ ' + name : '　' + name, 626, y, on ? PAPER : DIM, 12)
    text(k.length + ' tick · ' + k.keys.length + ' 键' + (k.loop ? ' · loop' : ''), 916, y, on ? TEAL : '#5d7386', 10, 'right')
  })
  // 时间轴：关键帧打点
  const bx = 626, bw = 292, by = 268
  ctx.strokeStyle = '#3a5468'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(bx, by + .5); ctx.lineTo(bx + bw, by + .5); ctx.stroke()
  for (const key of c.keys) {
    const x = bx + bw * key.t / Math.max(1, c.length)
    ctx.strokeStyle = '#7d8d9c'; ctx.beginPath(); ctx.moveTo(x, by - 4); ctx.lineTo(x, by + 4); ctx.stroke()
  }
  const head = bx + bw * t / Math.max(1, c.length)
  ctx.fillStyle = TEAL; ctx.beginPath(); ctx.arc(head, by, 3, 0, TAU); ctx.fill()
  text('tick ' + Math.round(t) + ' / ' + c.length + '　·　' + (state.playing ? '播放中' : '已暂停') + (state.speed !== 1 ? '　×' + state.speed : ''),
    626, 288, PAPER, 11)
  // flipbook：art.mjs 的 hunter / foes 裁切
  panel(608, 300, 328, 216)
  text('图 集 FLIPBOOK', 626, 324, GOLD, 12)
  const flips = [['hunter', hunterFlip()], ['foes', foesFlip()]]
  flips.forEach(([name, flip], row) => {
    const y = 356 + row * 84
    text(name + ' · ' + flip.frames.length + ' 帧 @' + flip.fps + 'fps', 626, y - 26, DIM, 11)
    const f = frameAt(flip, state.tick)
    const ids = frameIds(name)
    ids.forEach((id, i) => {
      const r = frameRect(id), x = 640 + i * 74
      const sc = Math.min(0.1, 56 / r.h, 64 / r.w)
      ctx.strokeStyle = i === f.index ? TEAL : '#33475a'; ctx.lineWidth = 1
      if (i === f.index) { ctx.fillStyle = '#0d2436'; ctx.fillRect(x - 34, y - 62, 68, 70) }
      if (art && art[r.sheet]) {
        ctx.drawImage(art[r.sheet], r.x, r.y, r.w, r.h, x - r.w * sc / 2, y - r.h * sc, r.w * sc, r.h * sc)
        ctx.strokeRect(x - r.w * sc / 2, y - r.h * sc, r.w * sc, r.h * sc)
      } else {
        ctx.strokeRect(x - 30, y - 60, 60, 62)
        text('无图', x, y - 26, '#5d7386', 10, 'center')
      }
      text(r.w + '×' + r.h, x, y + 12, i === f.index ? TEAL : '#5d7386', 10, 'center')
    })
    // 当前帧走 drawFlip：按脚点锚定，和角色坐标一致
    if (art && art[f.sheet] && drawFlip(ctx, flip, art, state.tick, 880, y + 12, { scale: Math.min(0.1, 62 / f.rect.h, 52 / f.rect.w) }))
      text('当前帧', 880, y - 26, TEAL, 10, 'center')
  })
  // 缺图时给出一次提示
  if (!art) text('图集载入中（file:// 打开则没有图）', 626, 508, '#5d7386', 10)
  // 12 个片段同屏缩略
  const ty = 520
  CLIP_NAMES.forEach((name, i) => {
    const x = 40 + i * 47, k = H[name]
    const u = Math.min(state.tick % (k.ticks + (k.loop ? 0 : 18)), k.ticks)
    ctx.save(); ctx.globalAlpha = i === state.i ? 1 : 0.45
    drawSkeleton(ctx, sample(k, u), { x, y: ty, scale: 0.62, facing: 1 })
    ctx.restore()
    text(name.slice(0, 3), x, ty + 14, i === state.i ? TEAL : '#4d6072', 9, 'center')
  })
}

let last = 0, acc = 0
function loop(ms) {
  requestAnimationFrame(loop)
  const dt = Math.min(0.1, (ms - last) / 1000)
  last = ms
  if (state.playing) {
    acc += dt * 60 * state.speed
    while (acc >= 1) { acc -= 1; state.tick++ }
  }
  draw()
}
const step = d => { state.i = (state.i + d + CLIP_NAMES.length) % CLIP_NAMES.length; state.tick = 0; acc = 0 }
const speeds = [0.25, 0.5, 1, 2, 4]
addEventListener('keydown', e => {
  const k = e.code
  if (k === 'Space') { state.playing = !state.playing; e.preventDefault() }
  else if (k === 'ArrowRight') { step(1); e.preventDefault() }
  else if (k === 'ArrowLeft') { step(-1); e.preventDefault() }
  else if (k === 'ArrowUp') { state.speed = speeds[Math.min(speeds.length - 1, speeds.indexOf(state.speed) + 1)]; e.preventDefault() }
  else if (k === 'ArrowDown') { state.speed = speeds[Math.max(0, speeds.indexOf(state.speed) - 1)]; e.preventDefault() }
  else if (k === 'KeyB') state.labels = !state.labels
  else if (k === 'KeyG') state.ghosts = !state.ghosts
  else if (k === 'KeyF') state.facing = -state.facing
  else if (k === 'KeyR') { state.tick = 0; acc = 0 }
})
requestAnimationFrame(loop)
