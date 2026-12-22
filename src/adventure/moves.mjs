// 冒险模式招式与武器数值表。数值全部来自 data/demo-v1.json 的 moves 块（镜像 data/moves.json），
// 这里只保留参数化的「行为种类」(kind)。浏览器不能同步读 JSON，所以配置对象 c 由页面 fetch 后
// 贯穿所有函数；缺 c 或缺 c.moves 的旧调用方回退到下面同一份默认表。
import {body, intersects, strike, hurtHero} from './contact.mjs'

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
  },
  weapons: {
    blade: { reach: 96, len: 56, wid: 3, rest: -0.5, arc: [-1.62, 0.86], thrust: 0, kick: 0, lunge: 130, cmul: 1.9,
      chain: [[6, 4, 9, 9], [6, 4, 9, 11], [8, 5, 13, 15]], heavy: [11, 6, 15, 17], charge: [24, 36] },
    great: { reach: 122, len: 80, wid: 9, rest: -1.36, arc: [-2.25, 1.02], thrust: 0, kick: 150, lunge: 95, cmul: 1.9,
      chain: [[11, 6, 15, 17], [13, 7, 18, 21]], heavy: [16, 8, 20, 24], charge: [32, 48] },
    spear: { reach: 158, len: 104, wid: 2.6, rest: -0.22, arc: [-0.42, 0.26], thrust: 1, kick: 0, lunge: 165, cmul: 1.2,
      chain: [[8, 4, 10, 10], [8, 4, 10, 11], [10, 5, 14, 14]], heavy: [12, 5, 16, 18], charge: [22, 42] },
  },
};

// ── 行为种类 ───────────────────────────────────
// 每个种类只描述「怎么打」，全部数值从招式 m 上读。事件顺序必须与迁移前一致（录制逐帧比对）。

// 当前是生效期的第几 tick（从 1 起）
export const actTick = (e, m) => e.until - m.act + 1;

const hurt = (e, w, dmg, kb) => hurtHero(w, dmg, kb, e.x);

function near(e, w, rx, ry) {
  return Math.abs(w.hero.x - e.x) < rx && Math.abs(w.hero.y - e.y) < ry;
}

// 近战判定框：固定 76 高 / 12 底，命中击退 4
function melee(e, w, m) {
  w.dangerBox = strike(e, e.dir, m.reach, 76, 12);
  if (intersects(w.dangerBox, body(w.hero))) hurt(e, w, m.dmg, 4);
}

function shoot(e, w, dir, vx, dmg, fromX) {
  e.shots.push({ x: fromX ?? e.x + dir * 20, y: e.y - 48, vx: dir * vx, dmg });
  w.events.push('warning');
}

function emitWave(e, w, m) {
  e.wave = { x: e.x + e.dir * m.xOffset, vx: e.dir * m.vx, life: m.life };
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
  // 凝视弹：生效首帧发一枚
  shot(e, w, m) {
    if (w.tick === actTick(e, m)) shoot(e, w, m.dir, m.vx, m.dmg);
  },
  // 双瞳 / 三重凝视：生效期第 ticks[i] 帧各发一枚，速度 vx[i]
  volley(e, w, m) {
    const i = m.ticks.indexOf(w.tick - actTick(e, m) + 1);
    if (i >= 0) shoot(e, w, m.dir, m.vx[i], m.dmg);
  },
  // 回声刃：正面多段 + 背后一发（从英雄另一侧 280px 处反向射来）
  echo(e, w, m) {
    const t = w.tick - actTick(e, m) + 1;
    if (m.ticks.includes(t)) shoot(e, w, m.dir, m.vx, m.dmg);
    if (t === m.backTick) {
      const side = w.hero.x < e.x ? -1 : 1;
      shoot(e, w, -side, m.backVx, m.backDmg, w.hero.x + side * m.backDist);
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
};

// 每个种类的参数形状：num = 正数，int = 正整数，? = 可选
const PARAMS = {
  lunge: { step: 'num', step2: 'num?', reach: 'num', top: 'num', bottom: 'zero', dmg: 'num', kb: 'num', swing: 'bool?' },
  strike: { reach: 'num', top: 'num', bottom: 'zero', dmg: 'num', kb: 'num' },
  sweep: { reach: 'num', top: 'num', bottom: 'zero', dmg: 'num', kb: 'num' },
  slam: { step: 'num', reach: 'num', dmg: 'num', xOffset: 'num', vx: 'num', life: 'int' },
  cleave: { reach: 'num', dmg: 'num', xOffset: 'num', vx: 'num', life: 'int' },
  wave: { xOffset: 'num', vx: 'num', life: 'int' },
  shot: { dir: 'num', vx: 'num', dmg: 'num' },
  volley: { dir: 'num', ticks: 'ticks', vx: 'speeds', dmg: 'num' },
  echo: { dir: 'num', ticks: 'ticks', vx: 'num', dmg: 'num', backTick: 'int', backVx: 'num', backDmg: 'num', backDist: 'num' },
  leap: { vy: 'num', step: 'num', gravity: 'num', dmg: 'num', kb: 'num', nearX: 'num', nearY: 'num' },
};
const COMMON = ['id', 'label', 'veil', 'weight', 'wind', 'act', 'rec', 'range', 'kind', 'after', 'chain'];

const num = v => typeof v === 'number' && Number.isFinite(v) && v > 0;
const int = v => Number.isInteger(v) && v > 0;
const Check = {
  'num': num, 'int': int, 'zero': v => typeof v === 'number' && Number.isFinite(v) && v >= 0,
  'bool': v => typeof v === 'boolean',
  'num?': v => v === undefined || num(v), 'bool?': v => v === undefined || typeof v === 'boolean',
  'ticks': v => Array.isArray(v) && v.length > 0 && v.every(int),
  'speeds': v => Array.isArray(v) && v.length > 0 && v.every(num),   // 长度与 ticks 对齐，单独校验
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
    if (!k.chain.length) return bad(tag + ' chain 为空');
    for (const row of [...k.chain, k.heavy]) {
      if (row.length !== 4 || !row.every(int)) return bad(tag + ' chain/heavy 需要 [前摇,命中,收招,伤害] 全正整数');
    }
    if (k.charge.length !== 2 || !k.charge.every(int) || k.charge[0] > k.charge[1]) return bad(tag + ' charge');
  }
  return t;
}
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

// 生效期每帧调用：按 kind 分发
export function runMove(e, w, m) {
  KINDS[m.kind](e, w, m);
}
