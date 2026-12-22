import {stamp,bloom} from './art.mjs'
import {body,intersects,strike,hurtHero,weaknessOpen} from './contact.mjs'
import {PEEK,SUNK} from './veil.mjs'
// 冒险模式敌人：猎犬 / 重甲守卫 / 凝视者 / 断誓骑士
const GY = 450, W = 960, TAU = Math.PI * 2;
const GOLD = '#d9a441', EYE = '#ffd76a', BONE = '#e8e0d0', VEIL = '#d49cff';

const DEF = {
  hound: { hp: 42, sp: 2.2, keep: 0, cd: 70, c: '#c8322a' },
  guard: { hp: 95, sp: 0.7, keep: 0, cd: 92, c: '#8e2b28' },
  seer: { hp: 55, sp: 1.1, keep: 240, cd: 82, c: '#7b2f86' },
  boss: { hp: 210, sp: 1.0, keep: 0, cd: 55, c: '#6d2a3a' },
};
const SEED = { hound: 101, guard: 211, seer: 331, boss: 443 };

// wind=预警(可枪反) act=生效 rec=收招。
// veil: 0 常驻 / 1 窥视起 / 2 沉沦起；weight: 选招权重；after+chain: 收招后按概率接上的强化招式。
const MOVES = {
  hound: [
    { id: 'pounce', label: '扑咬', veil: 0, weight: 3, wind: 26, act: 20, rec: 28, range: 320,
      run: (e, w) => { e.x += e.dir * 9; w.dangerBox = strike(e, e.dir, 38, 46, 0); if (intersects(w.dangerBox, body(w.hero))) hurt(e, w, 10, 6); } },
    { id: 'backbite', label: '回身咬', veil: 1, weight: 2, after: 'pounce', chain: .6, wind: 14, act: 10, rec: 24, range: 90,
      run: (e, w) => { w.dangerBox = strike(e, e.dir, 64, 54, 0); if (intersects(w.dangerBox, body(w.hero))) hurt(e, w, 12, 6); } },
    { id: 'howl', label: '嚎叫', veil: 2, weight: 2, wind: 40, act: 8, rec: 34, range: 440,
      run: (e, w) => { if (w.tick !== actTick(e, w)) return; w.events.push('swing'); e.wave = { x: e.x + e.dir * 30, vx: e.dir * 5.2, life: 60 }; } },
  ],
  guard: [
    { id: 'slam', label: '砸地', veil: 0, weight: 3, wind: 46, act: 12, rec: 34, range: 88,
      run: (e, w) => { e.x += e.dir * 3; melee(e, w, 16, 96); if (w.tick === actTick(e, w)) { w.events.push('swing'); e.wave = { x: e.x + e.dir * 30, vx: e.dir * 5.2, life: 46 }; } } },
    { id: 'spin', label: '横扫', veil: 1, weight: 2, after: 'slam', chain: .65, wind: 18, act: 12, rec: 30, range: 120,
      run: (e, w) => { if (w.tick !== actTick(e, w)) return; w.events.push('swing'); for (const d of [-1, 1]) { w.dangerBox = strike(e, d, 104, 76, 12); if (intersects(w.dangerBox, body(w.hero))) hurt(e, w, 14, 4); } } },
    { id: 'charge', label: '冲撞', veil: 2, weight: 2, wind: 48, act: 30, rec: 40, range: 440,
      run: (e, w) => { e.x += e.dir * 8; w.dangerBox = strike(e, e.dir, 40, 80, 0); if (intersects(w.dangerBox, body(w.hero))) hurt(e, w, 16, 8); } },
  ],
  seer: [
    { id: 'gaze', label: '凝视弹', veil: 0, weight: 3, wind: 48, act: 16, rec: 10, range: 470,
      run: (e, w) => { if (w.tick === actTick(e, w)) shoot(e, w, 1, 3.4, 12); } },
    { id: 'twin', label: '双瞳', veil: 1, weight: 2, wind: 44, act: 28, rec: 12, range: 470,
      run: (e, w) => { const t = w.tick - actTick(e, w) + 1; if (t === 1 || t === 14) shoot(e, w, 1, 3.4, 10); } },
    { id: 'trinity', label: '三重凝视', veil: 2, weight: 2, wind: 50, act: 42, rec: 12, range: 470,
      run: (e, w) => { const t = w.tick - actTick(e, w) + 1; if (t === 1) shoot(e, w, 1, 3.4, 10); else if (t === 14) shoot(e, w, 1, 2.6, 10); else if (t === 27) shoot(e, w, 1, 4.4, 10); } },
  ],
  boss: [
    { id: 'thrust', label: '突刺', veil: 0, weight: 3, wind: 38, act: 16, rec: 32, range: 160,
      run: (e, w) => { e.x += e.dir * (e.phase === 2 ? 10 : 7); if (w.tick === actTick(e, w)) w.events.push('swing'); melee(e, w, 18, 76); } },
    { id: 'leap', label: '跃斩', veil: 0, weight: 3, wind: 42, act: 34, rec: 38, range: 360, leap: true, run: () => {} },
    { id: 'cleave', label: '横斩', veil: 1, weight: 2, wind: 30, act: 14, rec: 36, range: 170,
      run: (e, w) => { const t = w.tick - actTick(e, w) + 1; if (t === 1) { w.events.push('swing'); melee(e, w, 16, 104); e.wave = { x: e.x + e.dir * 30, vx: e.dir * 5.6, life: 70 }; } } },
    { id: 'echoBlades', label: '回声刃', veil: 2, weight: 2, wind: 44, act: 36, rec: 30, range: 640,
      run: (e, w) => { const t = w.tick - actTick(e, w) + 1; if (t === 1 || t === 15) shoot(e, w, 1, 3.6, 10); if (t === 8) { const side = w.hero.x < e.x ? -1 : 1; shoot(e, w, -side, 3.2, 10, w.hero.x + side * 280); } } },
  ],
};

// 手札与图鉴按索引取招式名与解锁阶段
export const moveName = (type, index) => MOVES[type]?.[index]?.label ?? ('第' + (index + 1) + '招');
export const moveVeil = (type, index) => MOVES[type]?.[index]?.veil ?? 0;
export const moveCount = (type) => MOVES[type]?.length ?? 0;

const mv = (e) => MOVES[e.type][e.move];
const fx = (e) => (e.state === 'act' ? e.dir : e.facing);
// 当前是生效期的第几 tick（从 1 起）
const actTick = (e, w) => e.until - mv(e).act + 1;
// 疯狂招式解锁层级：清醒 / 低语只有常驻招，窥视 +1，沉沦 +2
const tierOf = (w) => Math.max(0, (w.veil?.index ?? 0) - 1);

function near(e, w, rx, ry) {
  return Math.abs(w.hero.x - e.x) < rx && Math.abs(w.hero.y - e.y) < ry;
}

function melee(e, w, dmg, reach) {
  w.dangerBox = strike(e, e.dir, reach, 76, 12);
  if (intersects(w.dangerBox, body(w.hero))) hurt(e, w, dmg, 4);
}

function shoot(e, w, dir, vx, dmg, fromX) {
  e.shots.push({ x: fromX ?? e.x + dir * 20, y: e.y - 48, vx: dir * vx, dmg });
  w.events.push('warning');
}

const hurt = (e, w, dmg, kb) => hurtHero(w, dmg, kb, e.x);

function rnd(e) {
  e.rng = (e.rng * 1664525 + 1013904223) >>> 0;
  return e.rng / 4294967296;
}

// 确定性选招：远程的骑士必用跃斩，其余按已解锁招式的权重抽签。
function pick(w, e, ad) {
  const list = MOVES[e.type];
  if (e.type === 'boss' && ad > 200) return list.findIndex(m => m.leap);
  const tier = tierOf(w);
  const pool = list.filter(m => m.veil <= tier);
  let total = 0;
  for (const m of pool) total += m.weight;
  let r = rnd(e) * total;
  for (const m of pool) { r -= m.weight; if (r < 0) return list.indexOf(m); }
  return 0;
}

export function createEnemy(type) {
  const d = DEF[type] || DEF.hound;
  return { type, x: type === 'boss' ? 780 : 660, y: GY, facing: -1, dir: -1, vy: 0,
    hp: d.hp, maxHp: d.hp, stunUntil: 0, phase: 1, state: 'idle', until: 0, cd: 55,
    warn: 0, wr: 0.05, parryOpen: false, shots: [], wave: null, move: 0, chain: 0, rng: SEED[type] || 7 };
}

export function updateEnemy(w) {
  const e = w.knight;
  if (!e || e.hp <= 0) return;
  const D = DEF[e.type], h = w.hero, dx = h.x - e.x, ad = Math.abs(dx);
  const p2 = e.phase === 2, tier = tierOf(w);

  // Phase break: a floor-wide pulse. Jumping or a timed dash avoids it.
  if (e.quakeAt === w.tick) {
    w.events.push('swing');
    if (h.grounded) hurt(e, w, 22, 8);
  }
  // 硬直：取消攻击
  if (w.tick < e.stunUntil) { e.state = 'idle'; e.until = 0; e.warn = 0; e.parryOpen = false; return; }

  // 断誓骑士：半血换阶段
  if (e.type === 'boss' && !p2 && e.hp <= e.maxHp / 2) {
    e.y = GY; e.vy = 0; e.warn = 0; e.parryOpen = false; e.quakeAt = w.tick + 62; e.phase = 2; e.state = 'idle'; e.cd = 40; e.stunUntil = w.tick + 36;
    w.events.push('warning'); return;
  }

  if (e.state === 'idle' || e.state === 'rec') { e.facing = dx >= 0 ? 1 : -1; e.dir = e.facing; }

  if (e.state === 'idle') {
    if (ad > D.keep + 30) e.x += e.facing * D.sp * (p2 ? 1.6 : 1);
    else if (ad < D.keep - 60) e.x -= e.facing * D.sp * 1.4;
    if (e.cd <= 0) {
      e.move = pick(w, e, ad);
      const m = mv(e);
      if (ad <= m.range) {
        const dur = Math.round(m.wind * (p2 ? 0.6 : 1));
        e.state = 'wind'; e.until = w.tick + dur; e.wr = 1 / dur;
        w.events.push('warning');
      }
    }
    e.cd--;
  } else if (e.state === 'wind') {

    if (w.tick >= e.until) {
      e.state = 'act'; e.until = w.tick + mv(e).act;
      if (mv(e).leap) e.vy = -12;
    }
  } else if (e.state === 'act') {
    mv(e).run(e, w);
    if (mv(e).leap) {
      e.x += e.dir * 6; e.vy += 0.75; e.y += e.vy;
      if (e.y >= GY) { e.y = GY; e.vy = 0; e.until = w.tick; w.events.push('swing');
        if (near(e, w, 76, 60) && h.grounded) hurt(e, w, 20, 7); }
    }
    if (w.tick >= e.until) { e.state = 'rec'; e.until = w.tick + mv(e).rec; }
  } else if (w.tick >= e.until) {
    // 二阶段骑士：突刺后接一记更快的回身刺
    const follow = MOVES[e.type].find(m => m.after === mv(e).id && m.veil <= tier);
    if (p2 && e.type === 'boss' && mv(e).id === 'thrust' && !e.chain) {
      e.chain = 1; e.state = 'wind'; e.until = w.tick + 22; e.wr = 1 / 22;
      w.events.push('warning');
    } else if (follow && !e.chain && ad <= follow.range + 40 && rnd(e) < follow.chain) {
      // 疯狂招式：收招不停顿，直接接强化招。预警仍然可枪反。
      e.chain = 1; e.move = MOVES[e.type].indexOf(follow); e.facing = dx >= 0 ? 1 : -1; e.dir = e.facing;
      e.state = 'wind'; e.until = w.tick + follow.wind; e.wr = 1 / follow.wind;
      w.events.push('warning');
    } else {
      e.chain = 0; e.state = 'idle'; e.warn = 0;
      e.cd = D.cd + (p2 ? -20 : 20);
    }
  }

  e.x = Math.max(44, Math.min(W - 44, e.x));
  e.warn = e.state === 'wind' ? Math.min(1, e.warn + e.wr) : 0;
  // 枪反窗口：窥视起 +15%
  e.parryOpen = e.state === 'wind' && e.until > w.tick && e.until - w.tick <= Math.round((p2 ? 9 : 13) * (w.veil?.parryWindow ?? 1));

  e.shots = e.shots.filter((s) => {
    s.x += s.vx; s.y += Math.sin(w.tick * 0.15) * 0.5;
    if (w.tick >= h.invulnerableUntil && Math.abs(s.x - h.x) < 16 && Math.abs(s.y - (h.y - 38)) < 42) {
      hurt(e, w, s.dmg, 3); return false;
    }
    return s.x > -30 && s.x < W + 30;
  });
  if (e.wave) {
    e.wave.x += e.wave.vx; e.wave.life--;
    if (h.grounded && Math.abs(h.x - e.wave.x) < 22) { hurt(e, w, 12, 5); e.wave = null; }
    else if (e.wave.life <= 0 || e.wave.x < -20 || e.wave.x > W + 20) e.wave = null;
  }
}

// ── 绘制 ─────────────────────────────────────
function limb(ctx, pts, c, lw) {
  ctx.strokeStyle = c; ctx.lineWidth = lw;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
}

function blob(ctx, x, y, r, c) {
  ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}

function plate(ctx,points,fill,rim){
  ctx.beginPath()
  for(const [x,y] of points)ctx.lineTo(x,y)
  ctx.closePath()
  ctx.fillStyle=fill;ctx.fill()
  if(rim){ctx.strokeStyle=rim;ctx.lineWidth=.85;ctx.stroke()}
}

function tag(ctx,str,x,y,color,size=13){
  ctx.font='600 '+size+'px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui'
  ctx.textAlign='center';ctx.lineWidth=4;ctx.strokeStyle='#0a0d18'
  ctx.strokeText(str,x,y);ctx.fillStyle=color;ctx.fillText(str,x,y)
}

function armor(ctx,o,art){
  // The painted silhouette ends at the belt. Keep legs, cape and weapon articulated.
  if(o.horns && stamp(ctx,art,'lord',-5,-25,52,61))return
  if(o.robe && stamp(ctx,art,'oracle',-3,-25,39,54))return
  if(o.ham && stamp(ctx,art,'sentry',-1,-25,44,54))return
  ctx.fillStyle = o.c; ctx.strokeStyle = o.g || GOLD; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-13, -58); ctx.lineTo(13, -58);
  ctx.lineTo(9, -30); ctx.lineTo(-9, -30); ctx.closePath(); ctx.fill(); ctx.stroke();
  blob(ctx, -10, -55, 6, o.g || GOLD); blob(ctx, 12, -55, 6, o.g || GOLD);
  blob(ctx, 2, -67, 8, o.c);
  if (o.hood) { ctx.fillStyle = o.hood; ctx.beginPath(); ctx.arc(1, -66, 10, Math.PI * 0.45, Math.PI * 1.55); ctx.fill(); }
  if (o.horns) { limb(ctx, [[-3, -74], [-9, -84]], GOLD, 3); limb(ctx, [[7, -74], [13, -84]], GOLD, 3); }
  if (o.eyeR) blob(ctx, 6, -68, o.eyeR, o.eye || EYE);
}

function figure(ctx, o, art) {
  const s = o.s || 1
  ctx.save();ctx.translate(o.x,o.y);ctx.scale(o.f*s,s)
  ctx.lineJoin='round'
  if(o.cape){
    const flutter=o.flut||0
    plate(ctx,[[-8,-55],[-38-flutter,-12],[-29,-18],[-32,-4],[-17,-13],[-19,-4],[2,-36]],o.cape,'#c45042')
    plate(ctx,[[-10,-48],[-34-flutter,-17],[-15,-26]],'#8c1b28')
  }
  if(o.robe){
    ctx.translate(0,o.bob)
    plate(ctx,[[-9,-34],[-21,-1],[-6,-8],[0,-4],[9,-9],[17,0],[10,-34]],'#241330','#a56ab0')
    plate(ctx,[[-6,-32],[0,-6],[5,-32]],'#551b69','#d3a15c')
    bloom(ctx,0,-8,25,'#de68fc',.32)
  }else{
    for(const dir of [-1,1]){
      const x=dir*(10-o.leg),knee=dir*8+4
      const path=[[dir*5,-33+o.bob],[knee,-15],[x,-3],[x+6,-2]]
      limb(ctx,path,'#a08063',8)
      limb(ctx,path,'#161526',6.3)
      limb(ctx,[[knee-3,-16],[knee+3,-17]],'#dcb078',2)
      limb(ctx,[[x,-11],[x,-6]],'#54516c',3)
    }
    ctx.translate(0,o.bob)
    plate(ctx,[[-10,-32],[-16,-15],[-5,-18],[0,-12],[13,-17],[10,-31]],o.c,'#ab7453')
  }
  armor(ctx,o,art)
  if(o.horns && o.eyeR>3)bloom(ctx,8,-46,31,'#ff2e13',.54)
  const palm=o.arm||o.wp[0]
  limb(ctx,[[9,-49],palm],'#bc945a',6.5)
  limb(ctx,[[9,-49],palm],'#261933',4.5)
  ctx.translate(...palm)
  if(o.ham){
    ctx.rotate(-.5)
    limb(ctx,[[-7,0],[21,0]],'#cf884a',4)
    plate(ctx,[[8,-12],[20,-12],[24,-9],[24,10],[19,13],[7,11],[10,0]],'#231f2b','#e9ca88')
    limb(ctx,[[19,-9],[19,10]],'#ff9443',2)
    limb(ctx,[[10,0],[16,0]],'#ffb13c',2)
  }else if(o.wp){
    ctx.rotate(Math.atan2(o.wp[1][1]-palm[1],o.wp[1][0]-palm[0]))
    plate(ctx,[[4,-3],[16,-6],[46,0],[16,6],[4,3]],'#432431','#ffdaa2')
    plate(ctx,[[7,1],[44,0],[16,5]],'#ec6944')
    limb(ctx,[[9,-9],[4,0],[9,9]],'#ddb677',2.5)
    limb(ctx,[[-8,0],[4,0]],'#e59150',3)
  }
  blob(ctx,0,0,3.7,'#b19065')
  blob(ctx,0,0,2.5,'#2a1d37')
  ctx.restore()
}

function drawHound(ctx, e, w) {
  const ph=w.tick*.45, stride=e.state==='act'?12:e.state==='idle'?6:1
  const edge=e.parryOpen?'#ffe489':'#f66d42'
  ctx.save();ctx.translate(e.x,e.y);ctx.scale(fx(e)*(1+e.warn*.18),1-e.warn*.34)
  ctx.lineJoin='round'
  for(const side of [-1,1]){
    for(const hip of [-14,11]){
      const end=hip+side*Math.sin(ph+hip*.12)*stride
      const path=[[hip,-16],[hip+(hip<0?-6:5),-10],[end,-2],[end+3,-2]]
      limb(ctx,path,side<0?'#923337':edge,4.3)
      limb(ctx,path,'#2d1526',2.4)
    }
  }
  const wave=4*Math.sin(ph*.45)
  plate(ctx,[[-14,-21],[-27,-25],[-45,-36+wave],[-35,-22+wave],[-41,-24+wave],[-26,-16],[-14,-14]],'#ad2531',edge)
  plate(ctx,[[-21,-16],[-14,-25],[-2,-23],[-12,-32],[3,-29],[-1,-38],[15,-28],[22,-16],[10,-9],[-14,-12]],'#1b1524',edge)
  for(let i=0;i<3;i++)limb(ctx,[[-6+i*6,-26-i*2],[i*6,-16]],'#ba4c36',1.9)
  plate(ctx,[[14,-23],[8,-41],[20,-32],[23,-39],[26,-25],[35,-20],[32,-16],[22,-16],[27,-12],[18,-14]],'#401831',edge)
  bloom(ctx,24,-23,13,'#ff391e',.92)
  limb(ctx,[[20,-25],[26,-23]],'#fff5b0',2.2)
  ctx.restore();
}

function drawGuard(ctx, e, w, art) {
  const remain = e.state === 'wind' ? Math.max(0, (e.until - w.tick) / 46) : 0;
  const act = e.state === 'act';
  const lift=e.state==='wind'?1-remain:0
  const fall=act?Math.min(1,(13-e.until+w.tick)/4):0
  const recover=e.state==='rec'?Math.max(0,(e.until-w.tick)/34):0
  const hx=act?5+45*fall:22-17*lift+28*recover
  const hy=act?-88+78*fall:-44-44*lift+34*recover
  figure(ctx, { x: e.x, y: e.y, f: fx(e), s: 1.1, c: e.parryOpen ? '#b8383a' : DEF.guard.c,
    leg: Math.sin(w.tick * 0.18) * 5, bob: Math.sin(w.tick * 0.12) * 1.5,
    eyeR: 2, wp: [[hx, hy], [hx + 12, hy - 8]], ham: [hx + 12, hy - 8] },art);
  if (e.wave) {
    ctx.save(); ctx.globalAlpha = Math.min(1, e.wave.life / 18);
    ctx.strokeStyle = '#ff7a4a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(e.wave.x, GY - 3, 13 + Math.sin(w.tick * 0.6) * 3, Math.PI, TAU); ctx.stroke();
    ctx.restore();
  }
}

function drawSeer(ctx, e, w, art) {
  figure(ctx, { x: e.x, y: e.y, f: fx(e), c: DEF.seer.c, robe: DEF.seer.c, hood: '#5a215f',
    bob: Math.sin(w.tick * 0.1) * 4, arm: [20+7*e.warn, -46-30*e.warn],
    eye: e.parryOpen ? '#ff5a3c' : EYE, eyeR: 3 + e.warn * 3 },art);
  if(e.warn>0)blob(ctx,e.x+e.facing*28,e.y-52-30*e.warn,2+6*e.warn,EYE)
  for (const s of e.shots) {
    ctx.save(); ctx.translate(s.x, s.y); blob(ctx, 0, 0, 5, EYE);
    ctx.strokeStyle = '#ff5a3c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 8 + Math.sin(w.tick * 0.4) * 2, 0, TAU); ctx.stroke();
    ctx.restore();
  }
}

function drawBoss(ctx, e, w, art) {
  const p2 = e.phase === 2, wind = e.state === 'wind', id = mv(e).id
  const slash = id === 'thrust' || id === 'cleave'
  let tip = [26, -20];
  if (slash) tip = wind ? [6, -48] : e.state === 'act' ? [48, -46] : tip;
  else if (id === 'leap') tip = wind ? [12, -78] : e.state === 'act' ? [16, -86] : tip;
  else tip = wind ? [-14, -92] : e.state === 'act' ? [10, -100] : tip;
  if(wind)tip=[tip[0]-e.warn*13,tip[1]-e.warn*11]
  if(e.state==='rec'){
    const r=Math.min(1,(e.until-w.tick)/32)
    tip=[26+18*r,-20+11*r]
  }
  figure(ctx, { x: e.x, y: e.y, f: fx(e), s: 1.2, c: p2 ? '#a8202a' : DEF.boss.c,
    bob: Math.sin(w.tick * .09) * 1.2,
    cape: p2 ? '#4a0f16' : '#2a1420', flut: Math.sin(w.tick * 0.1) * 6,
    horns: true, leg: Math.sin(w.tick * 0.15) * 1.5,
    eye: p2 ? '#ff5a3c' : EYE, eyeR: p2 ? 3.5 : 2.5,
    wp: [tip, [tip[0] + (wind?-18:26), tip[1] - (wind?25:8)], BONE] },art);
}

export function drawEnemy(ctx, w, art) {
  const e = w.knight;
  if (!e || e.hp <= 0) return;
  const tier = w.veil?.index ?? 0
  ctx.save();
  if(e.quakeAt>w.tick){
    const width=480*(1-(e.quakeAt-w.tick)/62);
    ctx.fillStyle='#f9665688';
    ctx.fillRect(480-width,444,2*width,6);
    ctx.textAlign='center';ctx.font='bold 17px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui';
    ctx.fillStyle='#fff1c9';ctx.fillText('裂地 · 起跳',480,188);
  }
  // 沉沦：敌人体内透出红光；窥视起：真实弱点显露，疯狂招式带紫色标签。
  if(tier>=SUNK)bloom(ctx,e.x,e.y-42,52+6*Math.sin(w.tick*.2),'#ff3c2e',.2)
  if (w.tick < e.stunUntil) ctx.globalAlpha = 0.55;
  if (e.type === 'hound') drawHound(ctx, e, w);
  else if (e.type === 'guard') drawGuard(ctx, e, w, art);
  else if (e.type === 'seer') drawSeer(ctx, e, w, art);
  else drawBoss(ctx, e, w, art);
  ctx.globalAlpha=1
  if(e.state==='wind'&&mv(e).veil>0)tag(ctx,mv(e).label+' · 疯狂',e.x,body(e).top-(e.type==='guard'?52:40),VEIL,12)
  if(tier>=PEEK&&weaknessOpen(w)){
    const wx=e.type==='seer'?e.x+e.facing*28:e.x-fx(e)*18,wy=e.type==='seer'?e.y-52:e.y-60
    const pulse=.7+.3*Math.sin(w.tick*.3)
    bloom(ctx,wx,wy,22,'#ffd257',.5*pulse)
    tag(ctx,'弱',wx,wy+4,'#1a1206',11)
  }
  ctx.restore();
}
