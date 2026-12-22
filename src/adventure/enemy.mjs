import {stamp,bloom} from './art.mjs'
import {body,hurtHero,weaknessOpen} from './contact.mjs'
import {PEEK,SUNK,gain} from './veil.mjs'
import {moveTable,runMove} from './moves.mjs'
import {foe,isBoss,isElite,keepDistance,decide,markUsed,nextChain,parryTicks,windMul,phase2 as phase2Of,breaks,cooldown} from './ai.mjs'
// 冒险模式敌人状态机：idle → wind(预警,可枪反) → act(生效) → rec(收招) → idle。
// 数值 / AI 规则全部来自 data/bestiary.json（见 ai.mjs），招式来自 data/demo-v1.json 的 moves 块（见 moves.mjs）。
const GY = 450, W = 960, TAU = Math.PI * 2;
const GOLD = '#d9a441', EYE = '#ffd76a', BONE = '#e8e0d0', VEIL = '#d49cff';
const QUAKE_DMG = 22, QUAKE_KB = 8;          // Boss 转阶段的裂地脉冲（跳跃 / 时机冲刺可躲）
const FIRST_CD = 55;                          // 出场后的首次出招冷却
// 外观色（表现层常量，不进数据表）
const COLORS = { hound: '#c8322a', guard: '#8e2b28', seer: '#7b2f86', boss: '#6d2a3a',
  wretch: '#5f6b3a', bellower: '#7a5a2a', moth: '#8a8a9a', pilgrim: '#5d4a7c', chorister: '#9a4a7a', hollow: '#4b4f63',
  stitcher: '#7a6a5a', gazer: '#4a3a7a', shade: '#141a2c', bishop: '#5a3a4a', bellspirit: '#3a2a4a' };

// 手札与图鉴按索引取招式名与解锁阶段（无配置时用模块内默认表）
export const moveName = (type, index) => moveTable(null, type)[index]?.label ?? ('第' + (index + 1) + '招');
export const moveVeil = (type, index) => moveTable(null, type)[index]?.veil ?? 0;
export const moveCount = (type) => moveTable(null, type).length;

// 敌人当前招式：配置从 w.physics（= {...c, room}）取，模拟签名保持 updateEnemy(w)
const mv = (e, w) => moveTable(w?.physics, e.type)[e.move];
const fx = (e) => (e.state === 'act' ? e.dir : e.facing);
// 受击统一走 hurtHero；凝视型（图鉴 gaze>0）任何来源命中都额外加疯狂（弹 / 波 / 震地与 moves.mjs 的近战共用此规则）
const hurt = (e, w, dmg, kb) => {
  const hit = hurtHero(w, dmg, kb, e.x);
  if (hit && e.gaze) gain(w, e.gaze, '凝视', w.physics);
  return hit;
};

export function createEnemy(type, c) {
  const f = foe(c, type), hp = f?.hp ?? 42;
  const e = { type, x: f?.spawn ?? 660, y: f?.fly ? GY - f.fly : GY, facing: -1, dir: -1, vy: 0,
    hp, maxHp: hp, stunUntil: 0, executeUntil: 0, phase: 1, state: 'idle', until: 0, cd: FIRST_CD,
    warn: 0, wr: 0.05, parryOpen: false, shots: [], wave: null, wave2: null, move: 0, chain: 0, rng: f?.seed ?? 7 };
  // 图鉴派生字段：contact / weapon 通过它们读规则（它们不能 import ai.mjs）
  e.moveId = moveTable(c, type)[0]?.id ?? null;
  e.parryable = true;            // 当前招式是否可枪反（招式 parryable:false 时为 false）
  e.armour = !!f?.armour;        // 正面有甲
  e.gaze = f?.gaze ?? 0;         // 命中额外加疯狂（凝视型）
  e.fly = f?.fly ?? 0;           // 悬空高度（飞行型）
  e.elite = isElite(type, c);    // 精英：处决 / 击杀降疯更多
  e.weakSpec = f?.weak ?? null;  // 弱点规则 { states, moves?, behind? }
  e.markUntil = 0;               // 长瞳标记到期帧（期间视为弱点）
  e.used = {};                   // 招式上次使用的 tick（cooldown / once 规则）
  return e;
}

export function updateEnemy(w) {
  const e = w.knight;
  if (!e || e.hp <= 0) return;
  const c = w.physics, h = w.hero, dx = h.x - e.x, ad = Math.abs(dx);
  const p2 = phase2Of(e, c);

  // Phase break: a floor-wide pulse. Jumping or a timed dash avoids it.
  if (e.quakeAt === w.tick) {
    w.events.push('swing');
    if (h.grounded) hurt(e, w, QUAKE_DMG, QUAKE_KB);
  }
  // 硬直：取消攻击
  if (w.tick < e.stunUntil) { e.state = 'idle'; e.until = 0; e.warn = 0; e.parryOpen = false; return; }

  // Boss（图鉴 role: boss）：半血换阶段
  if (isBoss(e.type, c) && !p2 && e.hp <= e.maxHp / 2) {
    const q = foe(c, e.type).ai.phase2;
    e.y = GY; e.vy = 0; e.warn = 0; e.parryOpen = false; e.quakeAt = w.tick + q.quakeDelay; e.quakeFrom = w.tick;
    e.phase = 2; e.state = 'idle'; e.cd = q.cd; e.stunUntil = w.tick + q.stun;
    w.events.push('warning'); return;
  }

  if (e.state === 'idle' || e.state === 'rec') { e.facing = dx >= 0 ? 1 : -1; e.dir = e.facing; }

  if (e.state === 'idle') {
    e.x += keepDistance(w, e, c);
    if (e.fly) e.y += (GY - e.fly - e.y) * 0.08;             // 飞行型：空闲时缓浮回悬空高度
    if (e.cd <= 0) {
      const list = moveTable(c, e.type), i = decide(w, e, list, ad, c);
      if (i >= 0) {
        const m = list[i];
        e.move = i; e.moveId = m.id;                     // 与迁移前一致：抽出但超距的招式也记录在 e.move
        if (ad <= m.range) startMove(e, w, i, m, Math.round(m.wind * windMul(e, c)));
      }
    }
    e.cd--;
  } else if (e.state === 'wind') {
    if (w.tick >= e.until) {
      const m = mv(e, w);
      e.state = 'act'; e.until = w.tick + m.act;
      if (m.kind === 'leap' || m.kind === 'hop') e.vy = -m.vy;
    }
  } else if (e.state === 'act') {
    const m = mv(e, w);
    runMove(e, w, m);
    if (w.tick >= e.until) { e.state = 'rec'; e.until = w.tick + m.rec; }
  } else if (w.tick >= e.until) {
    const list = moveTable(c, e.type), done = mv(e, w);
    const br = breaks(e, c, done.id);
    const nx = br ? null : nextChain(w, e, list, done, c);
    if (br) {
      // 破部位：收招后缝线崩开，硬直 stun 帧，期间 J 处决
      e.chain = 0; e.state = 'idle'; e.warn = 0;
      e.stunUntil = e.executeUntil = w.tick + br.stun; e.cd = cooldown(e, c);
      w.events.push('break');
    } else if (nx) {
      // 接招（图鉴 chains 或招式表 after+chain）：收招不停顿，直接接下一招。预警仍然可枪反。
      startMove(e, w, nx.index, list[nx.index], nx.wind);
      e.chain = 1;
    } else {
      e.chain = 0; e.state = 'idle'; e.warn = 0;
      e.cd = cooldown(e, c);
    }
  }

  e.x = Math.max(44, Math.min(W - 44, e.x));
  e.warn = e.state === 'wind' ? Math.min(1, e.warn + e.wr) : 0;
  // 枪反窗口：窥视起 +15%；不可枪反的招式不开金环
  e.parryOpen = e.state === 'wind' && e.parryable && e.until > w.tick && e.until - w.tick <= parryTicks(w, e, c);

  e.shots = e.shots.filter((s) => {
    s.x += s.vx; s.y += Math.sin(w.tick * 0.15) * 0.5;
    if (w.tick >= h.invulnerableUntil && Math.abs(s.x - h.x) < 16 && Math.abs(s.y - (h.y - 38)) < 42) {
      hurt(e, w, s.dmg, s.kb ?? 3); return false;
    }
    return s.x > -30 && s.x < W + 30;
  });
  for (const key of ['wave', 'wave2']) {
    const v = e[key];
    if (!v) continue;
    v.x += v.vx; v.life--;
    if (h.grounded && Math.abs(h.x - v.x) < 22) { hurt(e, w, v.dmg ?? 12, v.kb ?? 5); e[key] = null; }
    else if (v.life <= 0 || v.x < -20 || v.x > W + 20) e[key] = null;
  }
}

// 进入预警（wind）：记录招式 / 可枪反 / 使用时间
function startMove(e, w, index, m, dur) {
  e.move = index; e.moveId = m.id; e.parryable = m.parryable !== false;
  markUsed(e, w, m);
  e.state = 'wind'; e.until = w.tick + dur; e.wr = 1 / dur;
  w.events.push('warning');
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
  const palm=o.arm||(o.wp&&o.wp[0])||o.ham   // ham 单独给（朝圣者）时手落在锤柄上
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
  figure(ctx, { x: e.x, y: e.y, f: fx(e), s: 1.1, c: e.parryOpen ? '#b8383a' : COLORS.guard,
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
  figure(ctx, { x: e.x, y: e.y, f: fx(e), c: COLORS.seer, robe: COLORS.seer, hood: '#5a215f',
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
  const p2 = e.phase === 2, wind = e.state === 'wind', id = mv(e, w).id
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
  figure(ctx, { x: e.x, y: e.y, f: fx(e), s: 1.2, c: p2 ? '#a8202a' : COLORS.boss,
    bob: Math.sin(w.tick * .09) * 1.2,
    cape: p2 ? '#4a0f16' : '#2a1420', flut: Math.sin(w.tick * 0.1) * 6,
    horns: true, leg: Math.sin(w.tick * 0.15) * 1.5,
    eye: p2 ? '#ff5a3c' : EYE, eyeR: p2 ? 3.5 : 2.5,
    wp: [tip, [tip[0] + (wind?-18:26), tip[1] - (wind?25:8)], BONE] },art);
}

// ── 新敌人画法（同一套 figure 向量风格；二阶段 Boss 换色 + 红光）──
function drawShots(ctx, e, w, color) {
  for (const s of e.shots) {
    ctx.save(); ctx.translate(s.x, s.y); blob(ctx, 0, 0, 5, color || EYE);
    ctx.strokeStyle = '#ff5a3c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 8 + Math.sin(w.tick * 0.4) * 2, 0, TAU); ctx.stroke();
    ctx.restore();
  }
}
function drawWaves(ctx, e, w, color) {
  for (const v of [e.wave, e.wave2]) {
    if (!v) continue;
    ctx.save(); ctx.globalAlpha = Math.min(1, v.life / 18);
    ctx.strokeStyle = color || '#ff7a4a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(v.x, GY - 3, 13 + Math.sin(w.tick * 0.6) * 3, Math.PI, TAU); ctx.stroke();
    ctx.restore();
  }
}
const walk = (e, w, amp = 5) => Math.sin(w.tick * 0.18) * amp, bob = (e, w, f = 0.12, a = 1.5) => Math.sin(w.tick * f) * a;

function drawWretch(ctx, e, w, art) {
  const lunge = e.state === 'act', px = lunge ? 34 : 22, py = lunge ? -24 : -40;
  figure(ctx, { x: e.x, y: e.y, f: fx(e), s: .85, c: e.parryOpen ? '#b8383a' : COLORS.wretch, leg: walk(e, w, 7), bob: bob(e, w, .2, 2),
    eye: '#ff6a3c', eyeR: 2.2, arm: [px, py] }, art);
  for (let i = -1; i <= 1; i++) limb(ctx, [[e.x + fx(e) * px, e.y + py], [e.x + fx(e) * (px + 10), e.y + py + i * 4 - 2]], BONE, 2);
}
function drawBellower(ctx, e, w, art) {
  figure(ctx, { x: e.x, y: e.y, f: fx(e), c: COLORS.bellower, robe: COLORS.bellower, bob: bob(e, w),
    arm: [18 + 6 * e.warn, -50 - 26 * e.warn] }, art);
  // 钟头：倒梯形 + 钟舌
  const x = e.x + fx(e) * 2, y = e.y - 72;
  plate(ctx, [[x - 15, y + 12], [x + 15, y + 12], [x + 11, y - 14], [x - 11, y - 14]], '#6a4a1a', e.parryOpen ? '#ffe489' : GOLD);
  limb(ctx, [[x, y + 12], [x, y + 22 + 6 * e.warn]], GOLD, 2.5); blob(ctx, x, y + 22 + 6 * e.warn, 3, EYE);
  drawShots(ctx, e, w); drawWaves(ctx, e, w);
}
function drawMoth(ctx, e, w) {
  const flap = Math.sin(w.tick * 0.25) * 0.5 + 0.5, diving = e.state === 'act' && e.moveId !== 'dust';
  ctx.save(); ctx.translate(e.x, e.y); ctx.scale(fx(e) * (1 + e.warn * 0.12), 1 - e.warn * 0.2);
  for (const side of [-1, 1]) {
    const span = (diving ? 26 : 44) * (1 - flap * 0.55);
    plate(ctx, [[0, -30], [side * span, -52 + flap * 10], [side * (span + 14), -30 + flap * 16], [side * span * 0.6, -12]],
      side < 0 ? '#8a8a9a' : '#b4b4c4', e.parryOpen ? '#ffe489' : '#6c6c7c');
  }
  plate(ctx, [[-8, -40], [8, -40], [6, -6], [-6, -6]], '#2a2434', '#c9c0d8');
  bloom(ctx, 0, -44, 10, e.parryOpen ? '#ffe489' : '#ff8ad0', 0.8);
  blob(ctx, -4, -46, 2.2, '#fff'); blob(ctx, 4, -46, 2.2, '#fff');
  ctx.restore();
  drawWaves(ctx, e, w, '#d8b0ff');
}
function drawPilgrim(ctx, e, w, art) {
  const slam = e.state === 'act' && e.moveId !== 'pilgrimSweep', lift = e.state === 'wind' ? e.warn : 0;
  figure(ctx, { x: e.x, y: e.y, f: fx(e), s: 1.15, c: e.parryOpen ? '#b8383a' : COLORS.pilgrim, leg: walk(e, w, 4), bob: bob(e, w),
    eye: '#ffd76a', eyeR: 2, ham: [30 + 8 * lift, -70 - 30 * lift + (slam ? 60 : 0)] }, art);
  // 宽檐帽（铁面之上）
  const x = e.x, y = e.y - 86;
  plate(ctx, [[x - 22, y], [x + 22, y], [x + 12, y - 6], [x - 12, y - 6]], '#2a1f3a', '#c9a86a');
  plate(ctx, [[x - 10, y - 6], [x + 10, y - 6], [x + 7, y - 16], [x - 7, y - 16]], '#2a1f3a', '#c9a86a');
  drawWaves(ctx, e, w);
}
function drawChorister(ctx, e, w, art) {
  figure(ctx, { x: e.x, y: e.y, f: fx(e), c: COLORS.chorister, robe: COLORS.chorister, hood: '#5a2150', bob: bob(e, w, 0.1, 4),
    arm: [22 + 7 * e.warn, -48 - 28 * e.warn], eye: e.parryOpen ? '#ff5a3c' : EYE, eyeR: 3 + e.warn * 3 }, art);
  // 三个声部：喉咙处的三只小眼
  for (let i = 0; i < 3; i++) blob(ctx, e.x + fx(e) * (6 + i * 5), e.y - 52 + i * 5, 2.4 + e.warn * 2, e.parryOpen ? '#ffe489' : '#ff9ad0');
  drawShots(ctx, e, w, '#ffb0e0');
}
function drawHollow(ctx, e, w, art) {
  const thrust = e.moveId === 'hollowThrust' || e.moveId === 'hollowCharge', wind = e.state === 'wind', act = e.state === 'act';
  let tip = [26, -20];
  if (thrust) tip = wind ? [4, -50] : act ? [70, -48] : tip;
  else tip = wind ? [-12, -94] : act ? [12, -100] : tip;
  if (wind) tip = [tip[0] - e.warn * 13, tip[1] - e.warn * 11];
  figure(ctx, { x: e.x, y: e.y, f: fx(e), s: 1.1, c: e.parryOpen ? '#b8383a' : COLORS.hollow, cape: '#1e1e2c', flut: Math.sin(w.tick * 0.1) * 4,
    leg: walk(e, w, 3), bob: bob(e, w), eyeR: 0, wp: [tip, [tip[0] + (wind ? -18 : 26), tip[1] - (wind ? 25 : 8)], '#cfd4e4'] }, art);
  // 空壳面甲：只有黑洞
  plate(ctx, [[e.x - 7, e.y - 72], [e.x + 9, e.y - 72], [e.x + 9, e.y - 60], [e.x - 7, e.y - 60]], '#05060c', '#8a8fa8');
}
function drawStitcher(ctx, e, w, art) {
  const slam = e.moveId === 'stitchSlam', wind = e.state === 'wind', act = e.state === 'act';
  const hx = act ? 44 : 22 + 26 * (wind ? 1 - e.warn : 0), hy = act ? -60 : -70 - 30 * (wind ? e.warn : 0);
  figure(ctx, { x: e.x, y: e.y, f: fx(e), s: 1.15, c: e.parryOpen ? '#b8383a' : COLORS.stitcher, leg: walk(e, w, 4), bob: bob(e, w),
    eye: '#ff6a3c', eyeR: 2.4, arm: [hx, hy] }, art);
  // 胸口缝线 + 手针
  for (let i = 0; i < 4; i++) limb(ctx, [[e.x - 14 + i * 7, e.y - 60 + (i % 2)], [e.x - 8 + i * 7, e.y - 46 - (i % 2)]], BONE, 1.4);
  limb(ctx, [[e.x + hx, e.y + hy], [e.x + hx + fx(e) * 46, e.y + hy + 10]], '#d8d8e8', 2);
  if (w.tick < e.stunUntil && e.executeUntil > w.tick) bloom(ctx, e.x, e.y - 52, 26, '#ffd257', 0.5 + 0.3 * Math.sin(w.tick * 0.3));
  drawShots(ctx, e, w, '#d8d8e8');
}
function drawGazer(ctx, e, w, art) {
  figure(ctx, { x: e.x, y: e.y, f: fx(e), c: COLORS.gazer, robe: COLORS.gazer, hood: '#2a1f4a', bob: bob(e, w, 0.1, 3),
    arm: [20 + 7 * e.warn, -46 - 30 * e.warn], eye: e.parryOpen ? '#ff5a3c' : EYE, eyeR: 3 + e.warn * 3 }, art);
  // 满身的眼睛：窥视起更多
  const n = w.veil.index >= PEEK ? 5 : 3;
  for (let i = 0; i < n; i++) blob(ctx, e.x + ((i % 2) ? 8 : -8) + i * 2, e.y - 46 + i * 9, 2 + e.warn * 2, e.parryOpen ? '#ffe489' : '#c9a0ff');
  drawShots(ctx, e, w, '#c9a0ff'); drawWaves(ctx, e, w, '#c9a0ff');
}
function drawShade(ctx, e, w, art) {
  ctx.save(); ctx.globalAlpha *= 0.82;
  figure(ctx, { x: e.x, y: e.y, f: fx(e), c: COLORS.shade, cape: '#0b0e1a', flut: Math.sin(w.tick * 0.13) * 5, leg: walk(e, w, 4), bob: bob(e, w, 0.09),
    eye: e.parryOpen ? '#ffe489' : '#8fd6ff', eyeR: 2.5, wp: [[30, -30], [56, -44], '#8fd6ff'] }, art);
  ctx.restore();
  // 清醒 / 低语：只是影子（半透明蹲伏）
  if (w.veil.index < PEEK) { ctx.save(); ctx.globalAlpha = 0.6; tag(ctx, '影', e.x, e.y - 96, '#8fd6ff', 11); ctx.restore(); }
  drawWaves(ctx, e, w, '#8fd6ff');
}
function drawBishop(ctx, e, w, art) {
  const p2 = e.phase === 2, wind = e.state === 'wind', act = e.state === 'act';
  const slam = e.moveId === 'coffinSlam', sweep = e.moveId === 'twinSweep';
  let tip = [30, -24];
  if (slam) tip = wind ? [8 - e.warn * 12, -96 - e.warn * 10] : act ? [54, -60] : tip;
  else if (sweep) tip = wind ? [6 - e.warn * 12, -50 - e.warn * 10] : act ? [64, -44] : tip;
  figure(ctx, { x: e.x, y: e.y, f: fx(e), s: 1.25, c: p2 ? '#a8202a' : COLORS.bishop, bob: bob(e, w, 0.09, 1.2),
    cape: p2 ? '#4a0f16' : '#2a1420', flut: Math.sin(w.tick * 0.1) * 6, horns: true, leg: walk(e, w, 1.5),
    eye: p2 ? '#ff5a3c' : EYE, eyeR: p2 ? 3.5 : 2.5, wp: [tip, [tip[0] + (wind ? -18 : 26), tip[1] - (wind ? 25 : 8)], BONE] }, art);
  // 披肩上的缝线；破部位时崩开发光
  const open = e.executeUntil > w.tick;
  for (let i = 0; i < 5; i++) limb(ctx, [[e.x - 20 + i * 9, e.y - 76 + (i % 2) * 2], [e.x - 12 + i * 9, e.y - 58 - (i % 2) * 2]], open ? '#ffd257' : BONE, open ? 2.4 : 1.6);
  if (p2) bloom(ctx, e.x, e.y - 60, 70 + 6 * Math.sin(w.tick * 0.2), '#ff2e13', 0.22);
  drawShots(ctx, e, w, '#ffb0a0'); drawWaves(ctx, e, w, '#ff7a4a');
}
function drawBellspirit(ctx, e, w) {
  const p2 = e.phase === 2, wind = e.state === 'wind', act = e.state === 'act', sway = Math.sin(w.tick * 0.08) * 6;
  const rim = e.parryOpen ? '#ffe489' : p2 ? '#ff5a3c' : '#a88ac8';
  limb(ctx, [[e.x, e.y - 96 + sway], [e.x, 100]], '#4a4a5a', 1.5);          // 从塔顶垂下的钟索
  ctx.save(); ctx.translate(e.x, e.y + sway); ctx.scale(fx(e) * (1 + e.warn * 0.1), 1 - e.warn * 0.15);
  for (const side of [-1, 1]) limb(ctx, [[side * 20, -60], [side * (44 + (act ? 14 : 0)), -40 - (wind ? 20 : 0)]], rim, 4);
  plate(ctx, [[-28, -96], [28, -96], [16, -30], [0, -14], [-16, -30]], p2 ? '#6a1a2a' : COLORS.bellspirit, rim);
  plate(ctx, [[-10, -90], [4, -90], [2, -40], [-6, -40]], p2 ? '#8a2030' : '#4a3a5a', null);
  limb(ctx, [[0, -14], [0, -2]], GOLD, 3); blob(ctx, 0, -2, 4, EYE);           // 钟舌
  if (p2) { limb(ctx, [[-10, -90], [-4, -60], [2, -72]], '#ff5a3c', 1.5); limb(ctx, [[12, -88], [8, -66]], '#ff5a3c', 1.5); }
  bloom(ctx, 0, -62, 18, wind ? '#ffe489' : p2 ? '#ff5a3c' : '#c9a0ff', 0.7);
  ctx.restore();
  drawWaves(ctx, e, w, p2 ? '#ff7a4a' : '#c9a0ff');
}

export function drawEnemy(ctx, w, art) {
  const e = w.knight;
  if (!e || e.hp <= 0) return;
  const tier = w.veil?.index ?? 0, m = mv(e, w), boss = isBoss(e.type, w.physics)
  ctx.save();
  if (e.quakeAt > w.tick) {
    const width = 480 * (1 - (e.quakeAt - w.tick) / (e.quakeAt - (e.quakeFrom ?? e.quakeAt - 62)));
    ctx.fillStyle = '#f9665688';
    ctx.fillRect(480 - width, 444, 2 * width, 6);
    ctx.textAlign = 'center'; ctx.font = 'bold 17px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui';
    ctx.fillStyle = '#fff1c9'; ctx.fillText('裂地 · 起跳', 480, 188);
  }
  // 沉沦：敌人体内透出红光；窥视起：真实弱点显露，疯狂招式带紫色标签。
  if (tier >= SUNK) bloom(ctx, e.x, e.y - 42, 52 + 6 * Math.sin(w.tick * .2), '#ff3c2e', .2)
  if (w.tick < e.stunUntil) ctx.globalAlpha = 0.55;
  if (e.type === 'hound') drawHound(ctx, e, w);
  else if (e.type === 'guard') drawGuard(ctx, e, w, art);
  else if (e.type === 'seer') drawSeer(ctx, e, w, art);
  else if (e.type === 'boss') drawBoss(ctx, e, w, art);
  else if (e.type === 'wretch') drawWretch(ctx, e, w, art);
  else if (e.type === 'bellower') drawBellower(ctx, e, w, art);
  else if (e.type === 'moth') drawMoth(ctx, e, w);
  else if (e.type === 'pilgrim') drawPilgrim(ctx, e, w, art);
  else if (e.type === 'chorister') drawChorister(ctx, e, w, art);
  else if (e.type === 'hollow') drawHollow(ctx, e, w, art);
  else if (e.type === 'stitcher') drawStitcher(ctx, e, w, art);
  else if (e.type === 'gazer') drawGazer(ctx, e, w, art);
  else if (e.type === 'shade') drawShade(ctx, e, w, art);
  else if (e.type === 'bishop') drawBishop(ctx, e, w, art);
  else if (e.type === 'bellspirit') drawBellspirit(ctx, e, w);
  else drawWretch(ctx, e, w, art);
  ctx.globalAlpha = 1
  if (e.state === 'wind' && m?.veil > 0) tag(ctx, m.label + ' · 疯狂', e.x, body(e).top - (e.y - body(e).top > 80 ? 52 : 40), VEIL, 12)
  if (e.state === 'wind' && e.parryable === false) tag(ctx, '霸体 · 不可枪反', e.x, body(e).top - (e.y - body(e).top > 80 ? 72 : 60), '#ffb08a', 11)
  const ranged = (foe(w.physics, e.type)?.keep ?? 0) > 0
  if ((tier >= PEEK && weaknessOpen(w)) || e.markUntil > w.tick) {
    const wx = ranged ? e.x + e.facing * 28 : e.x - fx(e) * 18, wy = ranged ? e.y - 52 : e.y - 60
    const pulse = .7 + .3 * Math.sin(w.tick * .3)
    bloom(ctx, wx, wy, 22, e.markUntil > w.tick ? '#8fd6ff' : '#ffd257', .5 * pulse)
    tag(ctx, e.markUntil > w.tick ? '标' : '弱', wx, wy + 4, e.markUntil > w.tick ? '#06121a' : '#1a1206', 11)
  }
  ctx.restore();
}
