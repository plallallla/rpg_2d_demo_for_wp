// 冒险模式招式与武器数值表。数值全部来自 data/demo-v1.json 的 moves 块（镜像 data/moves.json），
// 这里只保留参数化的「行为种类」(kind)。浏览器不能同步读 JSON，所以配置对象 c 由页面 fetch 后
// 贯穿所有函数；缺 c 或缺 c.moves 的旧调用方回退到下面同一份默认表。
import {body, intersects, strike, hurtHero} from './contact.mjs'
import {gain} from './veil.mjs'

const GY = 450;                                    // 敌人落脚的地面（与 enemy.mjs 一致）
const EMPTY = Object.freeze([]);

// 回退表：必须与 data/demo-v1.json 的 moves 块逐字段一致（tools/check-v1.mjs 校验）。
export const DEFAULT_TABLE = {
  enemies: {
    hound: [
      { id: 'pounce', label: '扑咬', veil: 0, weight: 3, wind: 26, act: 20, rec: 28, range: 320,
        kind: 'lunge', step: 9, reach: 38, top: 46, bottom: 0, dmg: 10, kb: 6 },
      { id: 'backbite', label: '回身咬', veil: 1, weight: 2, after: 'pounce', chain: .6, wind: 14, act: 10, rec: 24, range: 90,
        kind: 'strike', reach: 64, top: 54, bottom: 0, dmg: 12, kb: 6 },
      { id: 'howl', label: '嚎叫', veil: 2, weight: 2, wind: 40, act: 8, rec: 34, range: 440,
        kind: 'wave', xOffset: 30, vx: 5.2, life: 60 },
    ],
    guard: [
      { id: 'slam', label: '砸地', veil: 0, weight: 3, wind: 46, act: 12, rec: 34, range: 88,
        kind: 'slam', step: 3, reach: 96, dmg: 16, xOffset: 30, vx: 5.2, life: 46 },
      { id: 'spin', label: '横扫', veil: 1, weight: 2, after: 'slam', chain: .65, wind: 18, act: 12, rec: 30, range: 120,
        kind: 'sweep', reach: 104, top: 76, bottom: 12, dmg: 14, kb: 4 },
      { id: 'charge', label: '冲撞', veil: 2, weight: 2, wind: 48, act: 30, rec: 40, range: 440,
        kind: 'lunge', step: 8, reach: 40, top: 80, bottom: 0, dmg: 16, kb: 8 },
    ],
    seer: [
      { id: 'gaze', label: '凝视弹', veil: 0, weight: 3, wind: 48, act: 16, rec: 10, range: 470,
        kind: 'shot', dir: 1, vx: 3.4, dmg: 12 },
      { id: 'twin', label: '双瞳', veil: 1, weight: 2, wind: 44, act: 28, rec: 12, range: 470,
        kind: 'volley', dir: 1, ticks: [1, 14], vx: [3.4, 3.4], dmg: 10 },
      { id: 'trinity', label: '三重凝视', veil: 2, weight: 2, wind: 50, act: 42, rec: 12, range: 470,
        kind: 'volley', dir: 1, ticks: [1, 14, 27], vx: [3.4, 2.6, 4.4], dmg: 10 },
    ],
    boss: [
      { id: 'thrust', label: '突刺', veil: 0, weight: 3, wind: 38, act: 16, rec: 32, range: 160,
        kind: 'lunge', step: 7, step2: 10, reach: 76, top: 76, bottom: 12, dmg: 18, kb: 4, swing: true },
      { id: 'leap', label: '跃斩', veil: 0, weight: 3, wind: 42, act: 34, rec: 38, range: 360,
        kind: 'leap', vy: 12, step: 6, gravity: .75, dmg: 20, kb: 7, nearX: 76, nearY: 60 },
      { id: 'cleave', label: '横斩', veil: 1, weight: 2, wind: 30, act: 14, rec: 36, range: 170,
        kind: 'cleave', reach: 104, dmg: 16, xOffset: 30, vx: 5.6, life: 70 },
      { id: 'echoBlades', label: '回声刃', veil: 2, weight: 2, wind: 44, act: 36, rec: 30, range: 640,
        kind: 'echo', dir: 1, ticks: [1, 15], vx: 3.6, dmg: 10, backTick: 8, backVx: 3.2, backDmg: 10, backDist: 280 },
    ],
    wretch: [
      { id: 'skitter', label: '爬扑', veil: 0, weight: 3, wind: 14, act: 12, rec: 22, range: 300,
        kind: 'lunge', step: 11, reach: 34, top: 40, bottom: 0, dmg: 7, kb: 5 },
      { id: 'rend', label: '撕抓', veil: 1, weight: 2, after: 'skitter', chain: .55, wind: 10, act: 8, rec: 20, range: 70,
        kind: 'strike', reach: 52, top: 44, bottom: 0, dmg: 8, kb: 4 },
      { id: 'shriek', label: '尖啸', veil: 2, weight: 2, wind: 30, act: 6, rec: 26, range: 400,
        kind: 'wave', xOffset: 24, vx: 6, life: 48 },
    ],
    bellower: [
      { id: 'toll', label: '钟鸣弹', veil: 0, weight: 3, wind: 48, act: 14, rec: 14, range: 470,
        kind: 'shot', dir: 1, aim: true, vx: 2.4, dmg: 20, kb: 9 },
      { id: 'clapper', label: '钟摆砸', veil: 1, weight: 2, wind: 34, act: 12, rec: 34, range: 96,
        kind: 'slam', step: 4, reach: 92, dmg: 16, xOffset: 30, vx: 4.8, life: 44, waveDmg: 12, waveKb: 6 },
      { id: 'doubleToll', label: '双钟', veil: 2, weight: 2, wind: 44, act: 30, rec: 16, range: 470,
        kind: 'volley', dir: 1, aim: true, ticks: [1, 16], vx: [2.4, 2.8], dmg: 14, kb: 8 },
    ],
    moth: [
      { id: 'dive', label: '俯冲', veil: 0, weight: 3, wind: 22, act: 26, rec: 26, range: 340, kind: 'dive',
        step: 7, drop: 9, reach: 40, top: 50, bottom: 0, dmg: 9, kb: 5, floor: 18 },
      { id: 'dust', label: '鳞粉波', veil: 1, weight: 2, wind: 26, act: 8, rec: 18, range: 440,
        kind: 'wave', xOffset: 26, vx: 4.8, life: 56, waveDmg: 8, waveKb: 4 },
      { id: 'returnDive', label: '回旋俯冲', veil: 2, weight: 2, after: 'dive', chain: .6, wind: 12, act: 24, rec: 22, range: 360,
        kind: 'dive', step: 8, drop: 9, reach: 42, top: 50, bottom: 0, dmg: 11, kb: 6, floor: 18 },
    ],
    pilgrim: [
      { id: 'pilgrimSweep', label: '横扫', veil: 0, weight: 3, wind: 36, act: 10, rec: 36, range: 110,
        kind: 'sweep', reach: 100, top: 80, bottom: 12, dmg: 18, kb: 7, parryable: false },
      { id: 'stomp', label: '踏地', veil: 1, weight: 2, wind: 30, act: 12, rec: 38, range: 90,
        kind: 'slam', step: 3, reach: 84, dmg: 14, xOffset: 26, vx: 4.6, life: 40, waveDmg: 10, waveKb: 5 },
      { id: 'confess', label: '忏悔重扫', veil: 2, weight: 2, wind: 34, act: 12, rec: 40, range: 130,
        kind: 'cleave', reach: 112, dmg: 20, xOffset: 28, vx: 5, life: 50, waveDmg: 12, parryable: false },
    ],
    chorister: [
      { id: 'trio', label: '三连唱', veil: 0, weight: 3, wind: 36, act: 32, rec: 12, range: 470,
        kind: 'volley', dir: 1, aim: true, ticks: [1, 12, 24], vx: [3.4, 3.4, 3.8], dmg: 8, kb: 3 },
      { id: 'recoil', label: '后跃', veil: 0, weight: 1, after: 'trio', chain: .8, wind: 10, act: 20, rec: 12, range: 600,
        kind: 'hop', step: 7, vy: 7, gravity: .7, back: true },
      { id: 'descant', label: '高声部', veil: 1, weight: 2, wind: 30, act: 36, rec: 12, range: 470,
        kind: 'volley', dir: 1, aim: true, ticks: [1, 10, 20, 30], vx: [3.2, 3.6, 3.2, 4], dmg: 7, kb: 3 },
      { id: 'anthem', label: '回声咏叹', veil: 2, weight: 2, wind: 40, act: 30, rec: 20, range: 640,
        kind: 'echo', dir: 1, aim: true, ticks: [1, 14], vx: 3.4, dmg: 8, backTick: 8, backVx: 3, backDmg: 8, backDist: 240, kb: 3 },
    ],
    hollow: [
      { id: 'hollowThrust', label: '突刺', veil: 0, weight: 3, wind: 24, act: 14, rec: 28, range: 200,
        kind: 'lunge', step: 8, reach: 66, top: 80, bottom: 8, dmg: 15, kb: 5, swing: true },
      { id: 'hollowSweep', label: '收势横扫', veil: 1, weight: 2, after: 'hollowThrust', chain: .7, wind: 14, act: 10, rec: 28, range: 120,
        kind: 'sweep', reach: 100, top: 78, bottom: 10, dmg: 12, kb: 5 },
      { id: 'hollowCharge', label: '空壳冲锋', veil: 2, weight: 2, wind: 36, act: 28, rec: 36, range: 440,
        kind: 'lunge', step: 8, reach: 42, top: 84, bottom: 0, dmg: 17, kb: 8 },
    ],
    stitcher: [
      { id: 'stitchSlam', label: '砸地', veil: 0, weight: 3, wind: 40, act: 12, rec: 40, range: 92,
        kind: 'slam', step: 3, reach: 90, dmg: 15, xOffset: 28, vx: 5, life: 42, waveDmg: 10 },
      { id: 'seamSlash', label: '缝线横斩', veil: 1, weight: 2, wind: 26, act: 12, rec: 34, range: 140,
        kind: 'cleave', reach: 104, dmg: 16, xOffset: 30, vx: 5.2, life: 60, waveDmg: 10 },
      { id: 'nailRain', label: '尸钉雨', veil: 2, weight: 2, wind: 36, act: 30, rec: 16, range: 470,
        kind: 'volley', dir: 1, aim: true, ticks: [1, 10, 20], vx: [3, 3.6, 3.2], dmg: 8, kb: 3 },
    ],
    gazer: [
      { id: 'gazeShot', label: '窥视弹', veil: 0, weight: 3, wind: 40, act: 14, rec: 12, range: 470,
        kind: 'shot', dir: 1, aim: true, vx: 3, dmg: 9, kb: 3 },
      { id: 'gazeTwin', label: '双瞳', veil: 1, weight: 2, wind: 36, act: 26, rec: 12, range: 470,
        kind: 'volley', dir: 1, aim: true, ticks: [1, 13], vx: [3.2, 3.2], dmg: 8, kb: 3 },
      { id: 'pulse', label: '疯狂脉冲', veil: 2, weight: 2, wind: 34, act: 8, rec: 26, range: 440,
        kind: 'wave', xOffset: 20, vx: 4.2, life: 60, both: true, waveDmg: 6, waveKb: 4 },
    ],
    shade: [
      { id: 'shadeStab', label: '影刺', veil: 0, weight: 3, wind: 18, act: 10, rec: 24, range: 90,
        kind: 'strike', reach: 60, top: 70, bottom: 0, dmg: 12, kb: 5 },
      { id: 'shadeDash', label: '影袭', veil: 1, weight: 2, after: 'shadeStab', chain: .5, wind: 20, act: 16, rec: 26, range: 300,
        kind: 'lunge', step: 9, reach: 40, top: 70, bottom: 0, dmg: 13, kb: 6 },
      { id: 'undertow', label: '暗潮', veil: 2, weight: 2, wind: 28, act: 8, rec: 26, range: 440,
        kind: 'wave', xOffset: 16, vx: 4.6, life: 56, both: true, waveDmg: 9 },
    ],
    bishop: [
      { id: 'coffinSlam', label: '砸棺', veil: 0, weight: 3, wind: 36, act: 12, rec: 36, range: 110,
        kind: 'slam', step: 4, reach: 104, dmg: 18, xOffset: 30, vx: 5.4, life: 48, waveDmg: 12 },
      { id: 'twinSweep', label: '双缝臂横扫', veil: 0, weight: 3, wind: 28, act: 10, rec: 32, range: 140,
        kind: 'sweep', reach: 118, top: 96, bottom: 10, dmg: 16, kb: 6 },
      { id: 'nailVolley', label: '尸钉三连', veil: 1, weight: 2, wind: 30, act: 34, rec: 18, range: 640,
        kind: 'volley', dir: 1, aim: true, ticks: [1, 12, 24], vx: [3.6, 3.6, 4.2], dmg: 9, kb: 3 },
      { id: 'cryptQuake', label: '墓穴震波', veil: 2, weight: 2, wind: 40, act: 8, rec: 30, range: 640,
        kind: 'wave', xOffset: 10, vx: 5.8, life: 90, both: true, waveDmg: 14, waveKb: 7, parryable: false },
    ],
    bellspirit: [
      { id: 'bellLeap', label: '跃钟', veil: 0, weight: 3, wind: 34, act: 30, rec: 32, range: 400,
        kind: 'leap', vy: 13, step: 6.5, gravity: .72, dmg: 18, kb: 7, nearX: 80, nearY: 60 },
      { id: 'bellDive', label: '倒悬俯冲', veil: 0, weight: 3, wind: 26, act: 30, rec: 30, range: 420, kind: 'dive',
        step: 8, drop: 10, reach: 46, top: 70, bottom: 0, dmg: 17, kb: 7, floor: 10 },
      { id: 'twinToll', label: '双向钟波', veil: 1, weight: 2, wind: 30, act: 8, rec: 26, range: 640,
        kind: 'wave', xOffset: 20, vx: 5, life: 70, both: true, waveDmg: 12, waveKb: 6 },
      { id: 'bellTears', label: '钟泪波', veil: 2, weight: 2, wind: 36, act: 8, rec: 22, range: 640,
        kind: 'wave', xOffset: 30, vx: 7.2, life: 80, waveDmg: 10, waveKb: 5 },
    ],
  },
  weapons: {
    blade: { label: '快刀', reach: 96, len: 56, wid: 3, rest: -0.5, arc: [-1.62, 0.86], thrust: 0, kick: 0, lunge: 130, cmul: 1.9,
      chain: [[6, 4, 9, 9], [6, 4, 9, 11], [8, 5, 13, 15]], heavy: [11, 6, 15, 17], charge: [24, 36] },
    great: { label: '重剑', reach: 122, len: 80, wid: 9, rest: -1.36, arc: [-2.25, 1.02], thrust: 0, kick: 150, lunge: 95, cmul: 1.9,
      chain: [[11, 6, 15, 17], [13, 7, 18, 21]], heavy: [16, 8, 20, 24], charge: [32, 48] },
    spear: { label: '长枪', reach: 158, len: 104, wid: 2.6, rest: -0.22, arc: [-0.42, 0.26], thrust: 1, kick: 0, lunge: 165, cmul: 1.2,
      chain: [[8, 4, 10, 10], [8, 4, 10, 11], [10, 5, 14, 14]], heavy: [12, 5, 16, 18], charge: [22, 42] },
    chain: { label: '链刃', reach: 150, len: 72, wid: 2.4, rest: -0.5, arc: [-1.9, 1.1], thrust: 0, kick: 0, lunge: 110, cmul: 1.6, sweep: true,
      chain: [[7, 4, 10, 7], [7, 4, 10, 8], [9, 5, 13, 11]], heavy: [14, 6, 18, 14], charge: [26, 40] },
    fists: { label: '拳套', reach: 64, len: 24, wid: 4, rest: -0.9, arc: [-1.2, 0.6], thrust: 0, kick: 0, lunge: 150, cmul: 1.5, calm: 2,
      chain: [[4, 3, 6, 5], [4, 3, 6, 5], [5, 3, 7, 6], [6, 3, 8, 7]], heavy: [9, 4, 12, 10], charge: [16, 28] },
  },
  guns: {
    pistol: { label: '短铳 · 忏悔者', reach: 230, damage: 3, cost: 1, parryCost: 1, parryWindow: 1, band: 50, knock: 0,
      shot: [4, 1, 10], parry: [3, 3, 12] },
    scatter: { label: '散炮 · 鲸腹', reach: 180, damage: 4, cost: 2, parryCost: 2, parryWindow: 1.35, band: 86, knock: 10,
      pellets: 5, spread: [-40, -20, 0, 20, 40], falloff: .5, shot: [6, 1, 14], parry: [5, 3, 14] },
    rifle: { label: '长瞳', reach: 420, damage: 9, cost: 1, parryCost: 1, parryWindow: .8, band: 56, knock: 2,
      charge: [18, 34], near: 90, nearMul: .4, mark: 120, markMul: 1.25, shot: [10, 1, 16], parry: [4, 3, 12] },
  },
};

// ── 行为种类 ───────────────────────────────────
// 每个种类只描述「怎么打」，全部数值从招式 m 上读。事件顺序必须与迁移前一致（录制逐帧比对）。

// 当前是生效期的第几 tick（从 1 起）
export const actTick = (e, m) => e.until - m.act + 1;

// 受击统一走 hurtHero；e.gaze（图鉴 gaze）>0 的凝视型敌人命中后额外加疯狂（veil.gain）
const hurt = (e, w, dmg, kb) => {
  const hit = hurtHero(w, dmg, kb, e.x);
  if (hit && e.gaze) gain(w, e.gaze, '凝视', w.physics);
  return hit;
};

function near(e, w, rx, ry) {
  return Math.abs(w.hero.x - e.x) < rx && Math.abs(w.hero.y - e.y) < ry;
}

// 近战判定框：固定 76 高 / 12 底，命中击退 4
function melee(e, w, m) {
  w.dangerBox = strike(e, e.dir, m.reach, 76, 12);
  if (intersects(w.dangerBox, body(w.hero))) hurt(e, w, m.dmg, 4);
}

// 弹道方向：招式表 dir 是绝对方向（迁移前语义，原 4 种敌人逐帧不变）；aim:true 表示再乘 e.dir（朝向英雄）
const aimDir = (e, m) => (m.aim ? e.dir * m.dir : m.dir);

function shoot(e, w, dir, vx, dmg, fromX, kb) {
  e.shots.push({ x: fromX ?? e.x + dir * 20, y: e.y - 48, vx: dir * vx, dmg, kb });
  w.events.push('warning');
}

// 声波：默认沿 dir 一道；both:true 时前后各一道（第二道存在 e.wave2）
function emitWave(e, w, m) {
  const dmg = m.waveDmg ?? 12, kb = m.waveKb ?? 5;
  e.wave = { x: e.x + e.dir * m.xOffset, vx: e.dir * m.vx, life: m.life, dmg, kb };
  if (m.both) e.wave2 = { x: e.x - e.dir * m.xOffset, vx: -e.dir * m.vx, life: m.life, dmg, kb };
}

export const KINDS = {
  // 扑咬 / 冲撞 / 突刺：朝 dir 平移一步再判定。step2 为二阶段速度；swing 在判定前推事件。
  lunge(e, w, m) {
    e.x += e.dir * (e.phase === 2 && m.step2 ? m.step2 : m.step);
    if (m.swing && w.tick === actTick(e, m)) w.events.push('swing');
    w.dangerBox = strike(e, e.dir, m.reach, m.top, m.bottom);
    if (intersects(w.dangerBox, body(w.hero))) hurt(e, w, m.dmg, m.kb);
  },
  // 回身咬：原地判定框，整个生效期持续
  strike(e, w, m) {
    w.dangerBox = strike(e, e.dir, m.reach, m.top, m.bottom);
    if (intersects(w.dangerBox, body(w.hero))) hurt(e, w, m.dmg, m.kb);
  },
  // 横扫：只在生效首帧，前后双向各判定一次
  sweep(e, w, m) {
    if (w.tick !== actTick(e, m)) return;
    w.events.push('swing');
    for (const d of [-1, 1]) {
      w.dangerBox = strike(e, d, m.reach, m.top, m.bottom);
      if (intersects(w.dangerBox, body(w.hero))) hurt(e, w, m.dmg, m.kb);
    }
  },
  // 砸地：小平移 + 持续近战，生效首帧再放一道声波（先判定后推事件）
  slam(e, w, m) {
    e.x += e.dir * m.step;
    melee(e, w, m);
    if (w.tick === actTick(e, m)) { w.events.push('swing'); emitWave(e, w, m); }
  },
  // 横斩：只在生效首帧打一记近战 + 声波（先推事件后判定）
  cleave(e, w, m) {
    if (w.tick !== actTick(e, m)) return;
    w.events.push('swing');
    melee(e, w, m);
    emitWave(e, w, m);
  },
  // 嚎叫：生效首帧放声波
  wave(e, w, m) {
    if (w.tick !== actTick(e, m)) return;
    w.events.push('swing');
    emitWave(e, w, m);
  },
  // 凝视弹：生效首帧发一枚（kb 为命中击退，缺省 3）
  shot(e, w, m) {
    if (w.tick === actTick(e, m)) shoot(e, w, aimDir(e, m), m.vx, m.dmg, undefined, m.kb);
  },
  // 双瞳 / 三重凝视：生效期第 ticks[i] 帧各发一枚，速度 vx[i]
  volley(e, w, m) {
    const i = m.ticks.indexOf(w.tick - actTick(e, m) + 1);
    if (i >= 0) shoot(e, w, aimDir(e, m), m.vx[i], m.dmg, undefined, m.kb);
  },
  // 回声刃：正面多段 + 背后一发（从英雄另一侧 backDist 处反向射来）
  echo(e, w, m) {
    const t = w.tick - actTick(e, m) + 1;
    if (m.ticks.includes(t)) shoot(e, w, aimDir(e, m), m.vx, m.dmg, undefined, m.kb);
    if (t === m.backTick) {
      const side = w.hero.x < e.x ? -1 : 1;
      shoot(e, w, -side, m.backVx, m.backDmg, w.hero.x + side * m.backDist, m.kb);
    }
  },
  // 跃斩：空中沿 dir 平移并落地，落地帧结束生效期并震一下
  leap(e, w, m) {
    e.x += e.dir * m.step; e.vy += m.gravity; e.y += e.vy;
    if (e.y >= GY) {
      e.y = GY; e.vy = 0; e.until = w.tick; w.events.push('swing');
      if (near(e, w, m.nearX, m.nearY) && w.hero.grounded) hurt(e, w, m.dmg, m.kb);
    }
  },
  // 俯冲（飞行型）：从悬空高度沿 dir 斜冲，每帧下沉 drop，触到 floor（离地高度）即结束生效期
  dive(e, w, m) {
    if (w.tick === actTick(e, m)) w.events.push('swing');
    e.x += e.dir * m.step; e.y += m.drop;
    w.dangerBox = strike(e, e.dir, m.reach, m.top, m.bottom);
    if (intersects(w.dangerBox, body(w.hero))) hurt(e, w, m.dmg, m.kb);
    if (e.y >= GY - m.floor) { e.y = GY - m.floor; e.until = w.tick; }
  },
  // 后跃（撤退位移）：起跳 vy 在 act 开始时赋值（同 leap），back:true 时朝背后平移，落地即结束生效期；无判定
  hop(e, w, m) {
    e.x += (m.back ? -e.dir : e.dir) * m.step; e.vy += m.gravity; e.y += e.vy;
    if (e.y >= GY) { e.y = GY; e.vy = 0; e.until = w.tick; }
  },
};

// 每个种类的参数形状：num = 正数，int = 正整数，? = 可选
const PARAMS = {
  lunge: { step: 'num', step2: 'num?', reach: 'num', top: 'num', bottom: 'zero', dmg: 'num', kb: 'num', swing: 'bool?' },
  strike: { reach: 'num', top: 'num', bottom: 'zero', dmg: 'num', kb: 'num' },
  sweep: { reach: 'num', top: 'num', bottom: 'zero', dmg: 'num', kb: 'num' },
  slam: { step: 'num', reach: 'num', dmg: 'num', xOffset: 'num', vx: 'num', life: 'int' },
  cleave: { reach: 'num', dmg: 'num', xOffset: 'num', vx: 'num', life: 'int' },
  wave: { xOffset: 'num', vx: 'num', life: 'int' },
  shot: { dir: 'num', vx: 'num', dmg: 'num', kb: 'num?' },
  volley: { dir: 'num', ticks: 'ticks', vx: 'speeds', dmg: 'num', kb: 'num?' },
  echo: { dir: 'num', ticks: 'ticks', vx: 'num', dmg: 'num', backTick: 'int', backVx: 'num', backDmg: 'num', backDist: 'num', kb: 'num?' },
  leap: { vy: 'num', step: 'num', gravity: 'num', dmg: 'num', kb: 'num', nearX: 'num', nearY: 'num' },
  dive: { step: 'num', drop: 'num', reach: 'num', top: 'num', bottom: 'zero', dmg: 'num', kb: 'num', floor: 'zero' },
  hop: { step: 'num', vy: 'num', gravity: 'num', back: 'bool?' },
};
// 任意种类都可带的字段：基础字段 + 声波伤害 / 击退 + 凝视型命中加疯 + 不可枪反标记 + 弹道朝向英雄
const WAVES = ['waveDmg', 'waveKb'];
const EXTRA = ['both', 'gaze', 'parryable', 'aim'];
const COMMON = ['id', 'label', 'veil', 'weight', 'wind', 'act', 'rec', 'range', 'kind', 'after', 'chain', ...WAVES, ...EXTRA];
const WAVE_KINDS = ['slam', 'cleave', 'wave'];
const SHOT_KINDS = ['shot', 'volley', 'echo'];

const num = v => typeof v === 'number' && Number.isFinite(v) && v > 0;
const int = v => Number.isInteger(v) && v > 0;
const zero = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const Check = {
  'num': num, 'int': int, 'zero': zero,
  'bool': v => typeof v === 'boolean',
  'num?': v => v === undefined || num(v), 'bool?': v => v === undefined || typeof v === 'boolean',
  'ticks': v => Array.isArray(v) && v.length > 0 && v.every(int),
  'speeds': v => Array.isArray(v) && v.length > 0 && v.every(num),   // 长度与 ticks 对齐，单独校验
  'nums': v => Array.isArray(v) && v.length > 0 && v.every(x => typeof x === 'number' && Number.isFinite(x)),
  'pair': v => Array.isArray(v) && v.length === 2 && v.every(int) && v[0] <= v[1],
  'triple': v => Array.isArray(v) && v.length === 3 && v.every(int),
};

// 校验一张表（enemies + weapons）。抛错即拒绝启动，避免把坏数据带进战斗。
export function validateTable(t, where = 'moves') {
  const bad = msg => { throw new Error('招式表 ' + where + '：' + msg); };
  if (!t || typeof t !== 'object') return bad('不是对象');
  if (!t.enemies || typeof t.enemies !== 'object') return bad('缺少 enemies');
  if (!t.weapons || typeof t.weapons !== 'object') return bad('缺少 weapons');

  for (const [type, list] of Object.entries(t.enemies)) {
    if (!Array.isArray(list) || !list.length) return bad(type + ' 招式列表为空');
    const ids = new Set();                          // id 在同一种敌人内唯一（after 靠它引用）
    for (const m of list) {
      const tag = type + '.' + (m && m.id);
      if (!m || typeof m !== 'object') return bad(tag + ' 不是对象');
      for (const key of ['id', 'label']) if (typeof m[key] !== 'string' || !m[key]) return bad(tag + ' 缺少 ' + key);
      if (ids.has(m.id)) return bad(tag + ' id 重复'); ids.add(m.id);
      if (![0, 1, 2].includes(m.veil)) return bad(tag + ' veil 必须是 0/1/2');
      if (!num(m.weight)) return bad(tag + ' weight');
      for (const key of ['wind', 'act', 'rec', 'range']) if (!int(m[key])) return bad(tag + ' ' + key);
      const spec = PARAMS[m.kind];
      if (!spec) return bad(tag + ' 未知 kind：' + m.kind);
      for (const [key, shape] of Object.entries(spec)) {
        if (!Check[shape](m[key])) return bad(tag + ' 参数 ' + key + ' 应为 ' + shape);
      }
      for (const key of Object.keys(m)) {
        if (!COMMON.includes(key) && !(key in spec)) return bad(tag + ' 多余字段 ' + key);
      }
      // 跨种类可选字段：声波伤害 / 击退只对会放声波的种类有意义；击退只对投射物；both 只对 wave
      for (const key of WAVES) if (m[key] !== undefined && (!WAVE_KINDS.includes(m.kind) || !num(m[key]))) return bad(tag + ' ' + key + ' 只用于声波且为正数');
      if (m.both !== undefined && (m.kind !== 'wave' || typeof m.both !== 'boolean')) return bad(tag + ' both 只用于 wave');
      if (m.aim !== undefined && (!SHOT_KINDS.includes(m.kind) || typeof m.aim !== 'boolean')) return bad(tag + ' aim 只用于投射且为布尔');
      if (m.gaze !== undefined && !num(m.gaze)) return bad(tag + ' gaze 应为正数');
      if (m.parryable !== undefined && typeof m.parryable !== 'boolean') return bad(tag + ' parryable 应为布尔');
      if (!SHOT_KINDS.includes(m.kind) && m.kb !== undefined && !(m.kind in {lunge:1,strike:1,sweep:1,leap:1,dive:1})) return bad(tag + ' kb 不适用于 ' + m.kind);
      if (m.kind === 'volley' && m.vx.length !== m.ticks.length) return bad(tag + ' vx 与 ticks 长度不一致');
      if (m.ticks && m.ticks.some(t => t > m.act)) return bad(tag + ' ticks 超出生效期 act');
      if (m.after !== undefined) {
        const host = list.find(o => o.id === m.after);
        if (!host) return bad(tag + ' after 指向不存在的招式 ' + m.after);
        if (!(m.chain > 0 && m.chain < 1)) return bad(tag + ' chain 应在 (0,1)');
      }
    }
    if (!list.some(m => m.veil === 0)) return bad(type + ' 没有常驻招（veil 0），低阶段将无招可出');
  }

  if (!t.weapons.blade) return bad('缺少 weapons.blade（未知武器的回退）');
  for (const [id, k] of Object.entries(t.weapons)) {
    const tag = 'weapons.' + id;
    for (const key of ['reach', 'len', 'wid', 'rest', 'thrust', 'kick', 'lunge', 'cmul']) {
      if (typeof k[key] !== 'number' || !Number.isFinite(k[key])) return bad(tag + ' ' + key);
    }
    if (!Array.isArray(k.arc) || k.arc.length !== 2) return bad(tag + ' arc');
    for (const key of ['chain', 'heavy', 'charge']) if (!Array.isArray(k[key])) return bad(tag + ' ' + key);
    if (k.label !== undefined && (typeof k.label !== 'string' || !k.label)) return bad(tag + ' label');
    if (!k.chain.length) return bad(tag + ' chain 为空');
    for (const row of [...k.chain, k.heavy]) {
      if (row.length !== 4 || !row.every(int)) return bad(tag + ' chain/heavy 需要 [前摇,命中,收招,伤害] 全正整数');
    }
    if (!Check.pair(k.charge)) return bad(tag + ' charge');
    // 专属机制（可选）：sweep 横向大范围（链刃）/ calm 命中降疯（拳套）
    for (const key of Object.keys(k)) {
      if (!WPN_KEYS.includes(key)) return bad(tag + ' 多余字段 ' + key);
    }
    if (k.sweep !== undefined && typeof k.sweep !== 'boolean') return bad(tag + ' sweep 应为布尔');
    if (k.calm !== undefined && !num(k.calm)) return bad(tag + ' calm 应为正数');
  }

  // 枪械表（moves.guns）：缺省整块时按只有短铳处理；有则逐把校验
  const guns = t.guns ?? DEFAULT_TABLE.guns;
  if (!guns || typeof guns !== 'object') return bad('guns 不是对象');
  if (!guns.pistol) return bad('缺少 guns.pistol（未知枪械的回退）');
  for (const [id, g] of Object.entries(guns)) {
    const tag = 'guns.' + id;
    for (const key of ['label']) if (typeof g[key] !== 'string' || !g[key]) return bad(tag + ' 缺少 ' + key);
    for (const key of ['reach', 'damage', 'cost', 'parryCost', 'parryWindow', 'band']) if (!num(g[key])) return bad(tag + ' ' + key);
    for (const key of ['knock', 'pellets', 'falloff', 'near', 'nearMul', 'mark', 'markMul']) {
      if (g[key] !== undefined && !(key === 'knock' ? zero(g[key]) : num(g[key]))) return bad(tag + ' ' + key);
    }
    if (!Check.triple(g.shot)) return bad(tag + ' shot 需要 [前摇,命中,收招]');
    if (!Check.triple(g.parry)) return bad(tag + ' parry 需要 [前摇,命中,收招]');
    if (g.charge !== undefined && !Check.pair(g.charge)) return bad(tag + ' charge');
    if (g.spread !== undefined && (!Check.nums(g.spread) || g.spread.length !== g.pellets)) return bad(tag + ' spread 长度应等于 pellets');
    if (g.pellets !== undefined && !int(g.pellets)) return bad(tag + ' pellets');
    for (const key of Object.keys(g)) if (!GUN_KEYS.includes(key)) return bad(tag + ' 多余字段 ' + key);
  }
  return t;
}
const WPN_KEYS = ['label', 'reach', 'len', 'wid', 'rest', 'arc', 'thrust', 'kick', 'lunge', 'cmul', 'chain', 'heavy', 'charge', 'sweep', 'calm'];
const GUN_KEYS = ['label', 'reach', 'damage', 'cost', 'parryCost', 'parryWindow', 'band', 'knock', 'shot', 'parry', 'charge',
  'pellets', 'spread', 'falloff', 'near', 'nearMul', 'mark', 'markMul'];
validateTable(DEFAULT_TABLE, 'default');

// 已校验过的表：配置对象全程只读，按引用缓存，避免每帧重新校验
const checked = new WeakSet();
function table(c) {
  const t = c && c.moves;
  if (!t) return DEFAULT_TABLE;
  if (!checked.has(t)) { validateTable(t); checked.add(t); }
  return t;
}

// 某种敌人的招式表（保持数据顺序，e.move 即下标）。未知类型给空表。
export function moveTable(c, type) {
  const t = table(c).enemies[type];
  return t || EMPTY;
}

// 某把武器的数值。未知 id 回退到快刀（与迁移前 WPN[id] || WPN.blade 一致）。
export function weaponTable(c, id) {
  return table(c).weapons[id] || DEFAULT_TABLE.weapons.blade;
}

// 某把枪械的数值。未知 id 回退到短铳。
export function gunTable(c, id) {
  return (table(c).guns || DEFAULT_TABLE.guns)[id] || DEFAULT_TABLE.guns.pistol;
}

// 近战 / 枪械 id 清单（数据顺序即 HUD 顺序与数字键顺序）
export const meleeIds = c => Object.keys(table(c).weapons);
export const gunIds = c => Object.keys(table(c).guns || DEFAULT_TABLE.guns);

// 生效期每帧调用：按 kind 分发
export function runMove(e, w, m) {
  KINDS[m.kind](e, w, m);
}
