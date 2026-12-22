import {weaponLight} from './vfx.mjs'
import {body,intersects,strike,aim} from './contact.mjs'
import {onShot,onExecute,onMeleeHit} from './veil.mjs'
// 冒险模式武器：三套动作 / 蓄力 / 短铳枪反处决 / 回弹 / 残影，以及主角绘制。
const L = 4, HV = 8, P = 16, TAU = Math.PI * 2, GY = 450, EXEC_REACH = 100, MAX_AMMO = 6;
const cl = (v, a, b) => (v < a ? a : v > b ? b : v);
const lp = (a, b, t) => a + (b - a) * t;
const eo = t => 1 - (1 - t) * (1 - t);
const sm = t => t * t * (3 - 2 * t);

// chain/heavy: [前摇, 命中, 收招, 伤害]；charge: [最少蓄力, 满蓄力]；cmul: 蓄力伤害倍率
const WPN = {
  blade: { reach: 96, len: 56, wid: 3, rest: -0.5, arc: [-1.62, 0.86], thrust: 0, kick: 0, lunge: 130, cmul: 1.9,
    chain: [[6, 4, 9, 9], [6, 4, 9, 11], [8, 5, 13, 15]], heavy: [11, 6, 15, 17], charge: [24, 36] },
  great: { reach: 122, len: 80, wid: 9, rest: -1.36, arc: [-2.25, 1.02], thrust: 0, kick: 150, lunge: 95, cmul: 1.9,
    chain: [[11, 6, 15, 17], [13, 7, 18, 21]], heavy: [16, 8, 20, 24], charge: [32, 48] },
  spear: { reach: 158, len: 104, wid: 2.6, rest: -0.22, arc: [-0.42, 0.26], thrust: 1, kick: 0, lunge: 165, cmul: 1.2,
    chain: [[8, 4, 10, 10], [8, 4, 10, 11], [10, 5, 14, 14]], heavy: [12, 5, 16, 18], charge: [22, 42] }
};

const phaseOf = s => !s.dat ? (s.act === 'charge' ? -1 : 3)
  : s.t < s.dat[0] ? 0 : s.t < s.dat[0] + s.dat[1] ? 1 : s.t < s.dat[0] + s.dat[1] + s.dat[2] ? 2 : 3;

function start(s, k, act, dat, charged) {
  s.act = act; s.dat = dat ? dat.slice() : null; s.t = 0; s.hit = false; s.next = false;
  s.charged = !!charged; s.n = act === 'heavy' && charged && k.thrust ? 3 : 1;
}

function fx(s, k, x, y, a, r, life) {
  s.fx.push({ k, x, y, a, r, t: 0, life: life || 12, weapon:s.weapon, reverse:s.act==="l2", charged:s.charged });
  if (s.fx.length > 26) s.fx.shift();
}

function pose(w, s, k, ph) {
  const d = s.dat, a = s.act;
  const u = d && ph >= 0 ? cl((s.t - (ph === 1 ? d[0] : ph >= 2 ? d[0] + d[1] : 0)) / Math.max(1, ph === 1 ? d[1] : ph >= 2 ? d[2] : d[0]), 0, 1) : 0;
  let ang = k.rest, ext = 0, lean = 0, crouch = 0, aim = 0;
  if (a === 'idle') { ang = k.rest + Math.sin(w.tick / 34) * 0.06; lean = Math.sin(w.tick / 41) * 0.04; }
  else if (a === 'charge') { const c = cl(s.t / k.charge[1], 0, 1);
    ang = lp(k.rest, k.arc[0] - 0.35, eo(c)); ext = -0.35 * c; crouch = 6 * c; lean = -0.14 * c; }
  else if (a === 'fire') { aim = 1; ang = ph === 1 ? 0.18 : 0; lean = ph === 1 ? -0.12 : 0; }
  else if (a === 'parry') { aim = 1; ang = -0.3; lean = -0.16 * Math.sin(u * Math.PI); crouch = 3 * Math.sin(u * Math.PI); }
  else if (a === 'exec' && ph === 0) { ang = lp(k.rest, k.arc[0] - 0.7, eo(u)); crouch = 8 * eo(u); lean = -0.2 * eo(u); }
  else if (a === 'exec') { ang = lp(k.arc[0] - 0.7, 0.55, eo(u)); ext = 1.15; lean = 0.28; crouch = 7; }
  else if (ph === 0) { ang = lp(k.rest, k.arc[0], eo(u)); ext = -0.4 * eo(u); lean = -0.12 * eo(u); crouch = 5 * eo(u); }
  else if (ph === 1) { ang = lp(k.arc[0], k.arc[1], eo(u)); ext = k.thrust ? -0.4 + 1.5 * eo(u) : 0.1; lean = 0.18 * eo(u); }
  else { const v = sm(u); ang = lp(k.arc[1], k.rest, v); ext = (k.thrust ? 1.1 : 0.1) * (1 - v); lean = 0.18 * (1 - v); crouch = 2 * (1 - v); }
  return { ang, ext, lean, crouch, aim };
}

function activeHit(w, s, k, e, f, a, c) {
  const h = w.hero, dealt = w.veil?.dealt ?? 1;
  if (a === 'fire') {
    h.vx = -f * 280;
    fx(s, 'muzzle', h.x + f * 34, h.y - 46, f, 15, 7);
    if (e && e.hp > 0 && (e.x - h.x) * f > 0 && Math.abs(e.x - h.x) <= 230 && Math.abs(e.y - h.y) < 70) {
      // 疯狂倍率在扣扳机的瞬间快照，弹道飞行期间的变化不影响这一枪。
      e.hp -= Math.round(s.dat[3] * (s.mul ?? 1));
      w.events.push('hit'); fx(s, 'spark', e.x, e.y - 46, f, 15, 9);
    }
  } else if (a === 'exec') {
    if (e && e.hp > 0) {
      w.ammo=Math.min(MAX_AMMO,w.ammo+2); e.hp -= Math.round(65 * dealt); e.stunUntil = w.tick + 40; h.hp = Math.min(100, h.hp + 4);
      onExecute(w, c, e.type !== 'hound');
      w.events.push('hit'); fx(s, 'burst', e.x, e.y - 48, f, 62, 20);
    }
  } else if (a[0] === 'l' || a === 'heavy') {
    const ch = s.charged, dmg = Math.round(s.dat[3] * (ch ? k.cmul : 1) * dealt), reach = k.reach * (ch ? 1.15 : 1);
    if(s.t===s.dat[0]){
    w.events.push({blade:'knife',great:'claymore',spear:'lance'}[w.weapon]||'swing');
    fx(s, 'slash', h.x, h.y - 42, f, reach, k.thrust?8:12);
    h.vx = f * k.lunge * (ch ? 1.4 : 1);
    }
    w.attackBox=k.thrust?strike(h,f,reach,55,26):strike(h,f,reach,78,4);
    if(!s.hit && e && e.hp>0 && intersects(w.attackBox,body(e))){
      s.hit=true;
      // Front armour opens after an attack. Charge, flank or parry to bypass it.
      const armoured = (e.type==='boss'||e.type==='guard') && e.state!=='rec' &&
        e.stunUntil<=w.tick && (h.x-e.x)*e.facing>=0 && !ch;
      e.hp -= armoured?Math.ceil(dmg*.45):dmg;
      onMeleeHit(w, c);
      w.credit=((w.credit||0)+1)%3;
      if(!w.credit)w.ammo=Math.min(MAX_AMMO,w.ammo+1);
      w.events.push('hit'); fx(s, 'spark', e.x, e.y - 46, f, 26, 12);
      if (k.kick) h.vx = -f * k.kick;
    }
  }
}

export function updateWeapon(w, input, c) {
  if (!w.wp) w.wp = { act: 'idle', dat: null, t: 0, chain: 0, cd: 0, open: 0, n: 1, hit: true, next: false,
    charged: false, p: null, trail: [], fx: [] };
  const s = w.wp, h = w.hero, e = w.knight, k = WPN[w.weapon] || WPN.blade;
  s.weapon=w.weapon; s.chargeTicks=k.charge[0]
  const held = (input && input.held) | 0, pr = (input && input.pressed) | 0, ax = (input && input.axis) || 0;
  s.t++;
  const a = s.act, ph = phaseOf(s);
  if (s.cd > 0) s.cd--;
  
  
  if(s.dir && s.dat && ph<2 && !h.dashing)h.facing=s.dir;
  const f = h.facing, alive = !!(e && e.hp > 0), dx = alive ? e.x - h.x : 1e9;
  const stunned = alive && e.executeUntil > w.tick;
  const near = alive && Math.abs(dx) <= EXEC_REACH && Math.abs(e.y-h.y)<65;

  if (a === 'charge') {
    if (h.grounded) h.vx *= 0.86;
    if (!(held & HV)) start(s, k, 'heavy', k.heavy, s.t >= k.charge[0]);
  } else if ((a === 'idle' || ph >= 2) && s.cd <= 0) {
    if (near && stunned && ((pr & L)||s.next)) {                      // 处决
      start(s, k, 'exec', [12, 5, 22, 0], true);
      h.facing = dx >= 0 ? 1 : -1; h.x = cl(e.x - h.facing * 42, 24, 936); h.vx = 0;
      h.invulnerableUntil = Math.max(h.invulnerableUntil || 0, w.tick + 39);
      e.executeUntil=0; e.stunUntil = w.tick + 39; w.events.push('execute');
    } else if (pr & P) {
      w.feedback=aim(w)
      w.feedbackUntil=w.tick+32
      // 枪反 > 枪反失败(敌人蓄势但错过金环) > 强化射击 > 普通开枪
      const kind=w.feedback==='弹反'?'parry':w.feedback==='过早'||w.feedback==='过晚'?'failed':w.empowerShot?'special':'shot'
      if(kind==='parry'){                                   // 枪反
        start(s, k, 'parry', [3, 3, 12, 0], false);
        e.executeUntil=e.stunUntil=w.tick+60; w.ammo--;
        if(w.progress?.archive&&w.refundedAt===undefined){
          w.ammo++
          w.refundedAt=w.tick
        }
        h.vx = -f * 190; w.events.push('parry');
        fx(s, 'ring', (e.x + h.x) / 2, h.y - 48, f, 36, 16);
      } else if (w.ammo > 0) {
        start(s, k, 'fire', [4, 1, 10, 3], false)
        s.mul=(w.veil?.gun??1)*(w.veil?.dealt??1)
        if(kind==='special')w.empowerShot=false
        w.ammo--; w.events.push('pistol');
      }
      else { s.cd = 14; fx(s, 'click', h.x + f * 28, h.y - 46, f, 6, 10); }
      if(w.feedback!=='空仓 · 近战补弹')onShot(w,c,kind)
    } else if ((pr & L) || (s.next && a[0] === 'l')) {             // 连段
      const nx = a[0] === 'l' && s.chain + 1 < k.chain.length ? s.chain + 1 : 0;
      s.chain = nx; start(s, k, 'l' + (nx + 1), k.chain[nx], false);
    } else if (pr & HV) start(s, k, 'charge', null, false);        // 蓄力
  } else if (ph <= 1 && (pr & L)) s.next = true;

  if (s.t>0 && s.act === a && a !== 'idle' && a !== 'charge' && ph === 3) {
    if (s.n > 1) { s.n--; s.t = s.dat[0]; s.hit = false; }         // 长枪满蓄力三连突
    else { s.act = 'idle'; s.dat = null; s.t = 0; s.chain = 0; s.next = false; }
  }
  if(s.t===0)s.dir=h.facing
  const ph2 = phaseOf(s);
  if (s.act !== 'idle' && s.act !== 'charge' && ph2 === 1 && (!s.hit||s.act==='heavy'||s.act[0]==='l')) {
    if(s.act==='fire'||s.act==='exec'||s.act==='parry')s.hit=true;
    activeHit(w, s, k, alive ? e : null, h.facing, s.act, c);
  }

  s.p = pose(w, s, k, ph2);
  if ((h.dashing || ph2 === 0 || ph2 === 1 || (s.act === 'charge' && s.t > k.charge[0])) && (w.tick & 1) === 0) {
    s.trail.push({ x: h.x, y: h.y, f: h.facing, v: cl(h.vx / 320, -1, 1), p: s.p, kp: w.weapon, life: 13, max: 13 });
    if (s.trail.length > 14) s.trail.shift();
  }
  for (const g of s.trail) g.life--;
  s.trail = s.trail.filter(g => g.life > 0);
  for (const q of s.fx) q.t++;
  s.fx = s.fx.filter(q => q.t < q.life);
}

function scarf(ctx, sx, sy, f, tick, v) {
  const sp = Math.abs(v);
  ctx.beginPath(); ctx.moveTo(sx, sy);
  for (let i = 1; i <= 5; i++) {
    const w1 = Math.sin(tick * 0.19 - i * 0.75) * (1.6 + 2.4 * i);
    ctx.lineTo(sx - f * i * (3.4 + sp * 7.5) + f * w1 * 0.35, sy + i * (2.8 - sp * 2) + w1 * 0.55);
  }
  ctx.strokeStyle = 'rgba(96,226,255,0.95)'; ctx.lineWidth = 5.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(238,255,255,0.85)'; ctx.lineWidth = 2; ctx.stroke();
}

function weapon(ctx, hx, hy, f, ang, k, p, ghost) {
  const c = Math.cos(ang), sn = Math.sin(ang), ext = p.ext || 0;
  if (p.aim) {                                                     // 短铳
    ctx.lineWidth = 3; ctx.beginPath();
    ctx.moveTo(hx - f * 3, hy); ctx.lineTo(hx + f * 15, hy); ctx.lineTo(hx + f * 15, hy + 7);
    ctx.moveTo(hx + f * 15, hy); ctx.lineTo(hx + f * 25, hy - 1); ctx.stroke();
    return;
  }
  const len = k.len * (1 + ext * (k.thrust ? 0.5 : 0.12));
  const tx = hx + f * c * len, ty = hy + sn * len, px = -sn, py = f * c;
  if (k.wid > 6) {                                                 // 大剑
    ctx.beginPath();
    ctx.moveTo(hx + px * 3, hy + py * 3); ctx.lineTo(tx + px * k.wid, ty + py * k.wid);
    ctx.lineTo(tx + f * c * 8, ty + sn * 8); ctx.lineTo(tx - px * k.wid, ty - py * k.wid);
    ctx.lineTo(hx - px * 3, hy - py * 3); ctx.closePath();
    ctx.fillStyle = ghost ? ctx.strokeStyle : 'rgba(224,238,255,0.92)'; ctx.fill();
    ctx.lineWidth = 3.5; ctx.beginPath();
    ctx.moveTo(hx + px * 14, hy + py * 14); ctx.lineTo(hx - px * 14, hy - py * 14); ctx.stroke();
    return;
  }
  ctx.lineWidth = k.thrust ? 2.6 : 3.4;
  ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke();
  ctx.strokeStyle = ghost ? ctx.strokeStyle : 'rgba(150,240,255,0.8)';
  if (k.thrust) {                                                  // 枪头 + 缨
    ctx.beginPath();
    ctx.moveTo(tx + f * c * 14, ty + sn * 14); ctx.lineTo(tx + px * 5, ty + py * 5);
    ctx.lineTo(tx - px * 5, ty - py * 5); ctx.closePath(); ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(tx - f * c * 5, ty - sn * 5); ctx.lineTo(tx - f * c * 16, ty - sn * 16 + 5); ctx.stroke();
  } else {                                                         // 刃光 + 护手
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(hx + f * c * 8, hy + sn * 8); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.lineWidth = 2.6; ctx.beginPath();
    ctx.moveTo(hx + px * 8, hy + py * 8); ctx.lineTo(hx - px * 8, hy - py * 8); ctx.stroke();
  }
}

function stick(ctx, x, y, f, p, k, al, tick, v, ghost) {
  const cr = p.crouch || 0, hipY = y - 30 + cr, shX = x + f * (p.lean || 0) * 30, shY = hipY - 25 + cr * 0.35;
  const run = Math.abs(v) > 0.06, pp = tick * 0.36;
  const fa = run ? Math.sin(pp) * 14 : 7, fb = run ? Math.sin(pp + Math.PI) * 14 : 7;
  const la = run ? Math.max(0, Math.cos(pp)) * 10 : 0, lb = run ? Math.max(0, Math.cos(pp + Math.PI)) * 10 : 0;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const col = ghost ? 'rgba(120,236,255,' + (0.32 * al).toFixed(3) + ')' : '#eef4ff';
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(shX, hipY); ctx.lineTo(x + f * fa * 0.4, hipY + 15); ctx.lineTo(x + f * fa, y - la);
  ctx.moveTo(shX, hipY); ctx.lineTo(x + f * fb * 0.4, hipY + 15); ctx.lineTo(x + f * fb, y - lb);
  ctx.moveTo(shX, hipY); ctx.lineTo(shX, shY); ctx.stroke();
  if (!ghost) scarf(ctx, shX - f * 2, shY + 3, f, tick, v);
  ctx.beginPath(); ctx.arc(shX + f * 2, shY - 12, 8.4, 0, TAU); ctx.fill();
  const rl = 15 + (p.ext || 0) * 20, ang = p.ang, lift=Math.max(0,-Math.sin(ang))**4;
  const hx = shX + f * (Math.cos(ang) * rl + 18*lift), hy = shY + 4 + Math.sin(ang) * rl + 7*lift;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(shX, shY + 4); ctx.lineTo(hx, hy); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(shX, shY + 4); ctx.lineTo(shX - f * 11, shY + 14); ctx.stroke();
  weapon(ctx, hx, hy, f, ang, k, p, ghost);
}

export function drawHero(ctx, w, drawActor) {
  const s = w.wp || { act: 'idle', dat: null, t: 0, trail: [], fx: [], p: null }, h = w.hero, k = WPN[w.weapon] || WPN.blade;
  ctx.save();
  for (const g of s.trail) stick(ctx, g.x, g.y, g.f, g.p, WPN[g.kp] || k, g.life / g.max, w.tick, g.v, true);
  let floor=GY
  for(const a of w.physics?.room.oneWay??[]){
    if(h.x>=a.left && h.x<=a.right && h.y<=a.y && h.vy>=0)floor=Math.min(floor,a.y)
  }
  const air = cl((floor - h.y) / 150, 0, 1);
  ctx.globalAlpha = 0.3 * (1 - air * 0.7); ctx.fillStyle = '#04060c';
  ctx.beginPath(); ctx.ellipse(h.x, floor + 2, 20 * (1 - air * 0.45), 4.6, 0, 0, TAU); ctx.fill();
  ctx.globalAlpha = h.invulnerableUntil > w.tick && (w.tick % 6) < 3 ? 0.45 : 1;
  const frame=s.p || pose(w,s,k,phaseOf(s));
  if(drawActor)drawActor(ctx,w,stick,k,frame);
  else stick(ctx,h.x,h.y,h.facing,frame,k,1,w.tick,cl(h.vx/320,-1,1),false);
  ctx.globalAlpha = 1;
  for (const q of s.fx) weaponLight(ctx, q);
  ctx.restore();
}
