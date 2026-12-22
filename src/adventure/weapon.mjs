import {weaponLight} from './vfx.mjs'
import {body,intersects,strike,aim} from './contact.mjs'
import {onShot,onExecute,onMeleeHit,gain} from './veil.mjs'
import {weaponTable,gunTable,meleeIds,gunIds} from './moves.mjs'
// 冒险模式武器：三套动作 / 蓄力 / 枪反处决 / 回弹 / 残影，以及主角绘制。
// 近战数值在 moves.weapons（快刀 / 重剑 / 长枪 / 链刃 / 拳套），枪械在 moves.guns（短铳 / 散炮 / 长瞳）。
const L = 4, HV = 8, P = 16, TAU = Math.PI * 2, GY = 450, EXEC_REACH = 100, MAX_AMMO = 6;
const cl = (v, a, b) => (v < a ? a : v > b ? b : v);
const lp = (a, b, t) => a + (b - a) * t;
const eo = t => 1 - (1 - t) * (1 - t);
const sm = t => t * t * (3 - 2 * t);

// 武器数值表在 data/demo-v1.json 的 moves.weapons 块（见 moves.mjs）。
// chain/heavy: [前摇, 命中, 收招, 伤害]；charge: [最少蓄力, 满蓄力]；cmul: 蓄力伤害倍率

const phaseOf = s => !s.dat ? (s.act === 'charge' || s.act === 'aim' ? -1 : 3)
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
  else if (a === 'aim') { aim = 1; ang = 0.18; lean = -0.12 * cl(s.t / 20, 0, 1); }   // 长瞳按住蓄力
  else if (a === 'parry') { aim = 1; ang = -0.3; lean = -0.16 * Math.sin(u * Math.PI); crouch = 3 * Math.sin(u * Math.PI); }
  else if (a === 'exec' && ph === 0) { ang = lp(k.rest, k.arc[0] - 0.7, eo(u)); crouch = 8 * eo(u); lean = -0.2 * eo(u); }
  else if (a === 'exec') { ang = lp(k.arc[0] - 0.7, 0.55, eo(u)); ext = 1.15; lean = 0.28; crouch = 7; }
  else if (ph === 0) { ang = lp(k.rest, k.arc[0], eo(u)); ext = -0.4 * eo(u); lean = -0.12 * eo(u); crouch = 5 * eo(u); }
  else if (ph === 1) { ang = lp(k.arc[0], k.arc[1], eo(u)); ext = k.thrust ? -0.4 + 1.5 * eo(u) : 0.1; lean = 0.18 * eo(u); }
  else { const v = sm(u); ang = lp(k.arc[1], k.rest, v); ext = (k.thrust ? 1.1 : 0.1) * (1 - v); lean = 0.18 * (1 - v); crouch = 2 * (1 - v); }
  return { ang, ext, lean, crouch, aim };
}

// 链刃横扫：从身后 40px 到身前 reach 的宽判定（可扫到多个目标）
const sweepBox = (h, f, reach) => ({ left: f > 0 ? h.x - 40 : h.x - reach, right: f > 0 ? h.x + reach : h.x + 40, top: h.y - 78, bottom: h.y - 4 });

function activeHit(w, s, k, e, f, a, c) {
  const h = w.hero, dealt = w.veil?.dealt ?? 1, g = s.gun, marked = !!e && e.markUntil > w.tick;
  if (a === 'fire') {
    h.vx = -f * (g?.knock ? 200 : 280);
    fx(s, 'muzzle', h.x + f * 34, h.y - 46, f, g?.pellets ? 22 : 15, 7);
    const reach = g?.reach ?? 230, d = e ? Math.abs(e.x - h.x) : 1e9;
    if (e && e.hp > 0 && (e.x - h.x) * f > 0 && d <= reach && Math.abs(e.y - h.y) < (g?.band ?? 50) + 20) {
      // 疯狂倍率在扣扳机的瞬间快照，弹道飞行期间的变化不影响这一枪。
      let dmg = s.dat[3] * (s.mul ?? 1);
      if (g?.pellets) {   // 散炮：近距离整束命中，远处只剩部分弹丸且带衰减
        const hits = Math.max(2, g.pellets - Math.floor(d / reach * (g.pellets - 2)));
        dmg *= hits * (1 - (1 - (g.falloff ?? 1)) * (d / reach));
      }
      if (g?.near && d <= g.near) dmg *= g.nearMul;              // 长瞳贴身乏力
      if (marked) dmg *= w.gunSpec?.markMul ?? 1;                // 被标记的弱点吃更多伤害
      e.hp -= Math.round(dmg);
      if (g?.mark && s.charged) e.markUntil = w.tick + g.mark;   // 满蓄力命中：标记弱点
      if (g?.knock) e.x = cl(e.x + f * g.knock, 44, 916);        // 大击退
      w.events.push('hit'); fx(s, 'spark', e.x, e.y - 46, f, g?.pellets ? 26 : 15, 9);
    }
  } else if (a === 'exec') {
    if (e && e.hp > 0) {
      w.ammo=Math.min(MAX_AMMO,w.ammo+2); e.hp -= Math.round(65 * dealt); e.stunUntil = w.tick + 40; h.hp = Math.min(100, h.hp + 4);
      onExecute(w, c, e.elite ?? (e.type !== 'hound'));
      w.events.push('hit'); fx(s, 'burst', e.x, e.y - 48, f, 62, 20);
    }
  } else if (a[0] === 'l' || a === 'heavy') {
    const ch = s.charged, reach = k.reach * (ch ? 1.15 : 1);
    let dmg = Math.round(s.dat[3] * (ch ? k.cmul : 1) * dealt);
    if (k.sweep && e && Math.abs(e.x - h.x) < 50) dmg = Math.ceil(dmg * 0.6);   // 链刃贴身只有链柄
    if (marked) dmg = Math.round(dmg * (w.gunSpec?.markMul ?? 1.25));
    if(s.t===s.dat[0]){
    w.events.push({blade:'knife',great:'claymore',spear:'lance',chain:'claw',fists:'punch'}[w.weapon]||'swing');
    fx(s, 'slash', h.x, h.y - 42, f, reach, k.thrust?8:12);
    h.vx = f * k.lunge * (ch ? 1.4 : 1);
    }
    w.attackBox = k.sweep ? sweepBox(h, f, reach) : k.thrust ? strike(h,f,reach,55,26) : strike(h,f,reach,78,4);
    if(!s.hit && e && e.hp>0 && intersects(w.attackBox,body(e))){
      s.hit=true;
      // Front armour opens after an attack. Charge, flank or parry to bypass it.
      const armoured = (e.armour ?? (e.type==='boss'||e.type==='guard')) && e.state!=='rec' &&
        e.stunUntil<=w.tick && (h.x-e.x)*e.facing>=0 && !ch;
      e.hp -= armoured?Math.ceil(dmg*.45):dmg;
      if (k.calm) gain(w, -k.calm, '拳套', c);                    // 拳套：每次命中降疯狂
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
  const s = w.wp, h = w.hero, e = w.knight, k = weaponTable(c, w.weapon), g = w.gunSpec ?? gunTable(c, w.gun);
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
  } else if (a === 'aim') {
    // 长瞳：按住 Q 蓄力，松开射击。不足最少蓄力的射击威力减半；满蓄力命中标记弱点。
    if (h.grounded) h.vx *= 0.86;
    if (!(held & P)) {
      const p = cl((s.t - g.charge[0]) / (g.charge[1] - g.charge[0]), 0, 1), full = s.t >= g.charge[1];
      start(s, k, 'fire', [...g.shot, Math.round(g.damage * (0.5 + 0.5 * p))], full);
      s.gun = g; s.mul = s.aimMul; if (s.aimKind === 'special') w.empowerShot = false;
      w.ammo -= g.cost; w.events.push('pistol');
    }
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
      if(kind==='parry'){                                   // 枪反（窗口与耗弹按枪械表）
        start(s, k, 'parry', [...g.parry, 0], false);
        e.executeUntil=e.stunUntil=w.tick+60; w.ammo-=g.parryCost;
        if(w.progress?.archive&&w.refundedAt===undefined){
          w.ammo++
          w.refundedAt=w.tick
        }
        h.vx = -f * 190; w.events.push('parry');
        fx(s, 'ring', (e.x + h.x) / 2, h.y - 48, f, 36, 16);
      } else if (g.charge) {                                // 长瞳：进入蓄力瞄准
        start(s, k, 'aim', null, false); s.gun = g;
        s.aimMul=(w.veil?.gun??1)*(w.veil?.dealt??1); s.aimKind=kind;
      } else if (w.ammo >= g.cost) {
        start(s, k, 'fire', [...g.shot, g.damage], false); s.gun = g;
        s.mul=(w.veil?.gun??1)*(w.veil?.dealt??1)
        if(kind==='special')w.empowerShot=false
        w.ammo-=g.cost; w.events.push('pistol');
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

  s.p = pose(w, s, k, ph2); s.p.gun = w.gun;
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
  if (p.aim) {                                                     // 枪械：短铳 / 散炮（短粗双管）/ 长瞳（长管 + 瞄准镜）
    ctx.lineWidth = 3; ctx.beginPath();
    if (p.gun === 'scatter') {
      ctx.moveTo(hx - f * 3, hy - 2); ctx.lineTo(hx + f * 22, hy - 2); ctx.lineTo(hx + f * 22, hy + 2); ctx.lineTo(hx + f * 8, hy + 2);
      ctx.moveTo(hx - f * 3, hy + 4); ctx.lineTo(hx + f * 20, hy + 4); ctx.lineTo(hx + f * 20, hy + 8); ctx.lineTo(hx + f * 8, hy + 8);
      ctx.moveTo(hx + f * 8, hy); ctx.lineTo(hx + f * 8, hy + 10);
    } else if (p.gun === 'rifle') {
      ctx.moveTo(hx - f * 6, hy + 1); ctx.lineTo(hx + f * 42, hy + 1); ctx.lineTo(hx + f * 42, hy + 4); ctx.lineTo(hx - f * 6, hy + 4);
      ctx.moveTo(hx + f * 10, hy + 1); ctx.lineTo(hx + f * 10, hy - 4); ctx.lineTo(hx + f * 18, hy - 4); ctx.lineTo(hx + f * 18, hy + 1);
      ctx.moveTo(hx - f * 3, hy + 4); ctx.lineTo(hx - f * 3, hy + 11);
    } else {
      ctx.moveTo(hx - f * 3, hy); ctx.lineTo(hx + f * 15, hy); ctx.lineTo(hx + f * 15, hy + 7);
      ctx.moveTo(hx + f * 15, hy); ctx.lineTo(hx + f * 25, hy - 1);
    }
    ctx.stroke();
    return;
  }
  if (k.calm) {                                                    // 拳套：护手甲，无刃
    plateW(ctx, [[hx - 7, hy - 7], [hx + 9, hy - 8], [hx + 11, hy + 5], [hx - 6, hy + 8]], ghost ? ctx.strokeStyle : '#2a2f3a', '#9ad0ff');
    for (let i = -1; i <= 1; i++) blobW(ctx, hx + f * 10, hy + i * 5, 2.4, ghost ? ctx.strokeStyle : '#dfe9ff');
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
  if (k.sweep) {                                                   // 链刃：链节 + 末端刃
    for (let i = 1; i <= 6; i++) { const u = i / 6; blobW(ctx, hx + f * c * len * u, hy + sn * len * u, 2.2, ghost ? ctx.strokeStyle : '#b8c6da'); }
    plateW(ctx, [[tx - f * c * 4, ty - sn * 4], [tx + f * c * 16, ty + sn * 16], [tx + px * 5 - f * c * 2, ty + py * 5], [tx - px * 5 - f * c * 2, ty - py * 5]], ghost ? ctx.strokeStyle : '#e8f0ff', '#ffdaa2');
    return;
  }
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

// 小工具：链刃 / 拳套 / HUD 用的填充多边形与圆点
function plateW(ctx, points, fill, rim) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  if (rim) { ctx.strokeStyle = rim; ctx.lineWidth = 1.2; ctx.stroke(); }
}
function blobW(ctx, x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }

// 底部装备栏：5 近战 + 3 枪械（数字键顺序），当前项高亮，弹药按当前枪的耗弹显示。
// 由 main.mjs 在 paintGame 之后调用，覆盖 feedback.belt 的旧 3 格栏。
export function drawLoadout(ctx, w, c) {
  const melee = meleeIds(c), guns = gunIds(c);
  ctx.save();
  ctx.fillStyle = '#050b16ee'; ctx.fillRect(8, 484, 7 + melee.length * 44 + 4 + guns.length * 52 + 6 + MAX_AMMO * 6 + 6, 34);
  ctx.font = '11px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const slot = (x, wid, key, on, text, color, sub) => {
    ctx.fillStyle = on ? '#263749' : '#121f31'; ctx.fillRect(x, 488, wid, 26);
    ctx.fillStyle = on ? color : '#8294ac'; ctx.fillText(text, x + wid / 2, 497);
    if (sub) { ctx.fillStyle = on ? '#ffe9b0' : '#5f6f86'; ctx.fillText(sub, x + wid / 2, 508); }
    if (on) { ctx.fillStyle = color; ctx.fillRect(x, 514, wid, 2); }
  };
  melee.forEach((id, i) => slot(12 + i * 44, 42, id, id === w.weapon, (i + 1) + ' ' + (weaponTable(c, id).label ?? id), '#5ad8ff'));
  const gx = 12 + melee.length * 44 + 6;
  guns.forEach((id, i) => {
    const g = gunTable(c, id);
    slot(gx + i * 52, 50, id, id === w.gun, (i + 6) + ' ' + (g.label ?? id).split(' · ')[0], '#ffcf6b', '耗 ' + g.cost + (g.charge ? ' · 蓄力' : g.pellets ? ' · 散射' : ''));
  });
  for (let i = 0; i < MAX_AMMO; i++) { ctx.fillStyle = i < w.ammo ? '#efc988' : '#344457'; ctx.fillRect(gx + guns.length * 52 + 4 + i * 6, 494, 4, 14); }
  ctx.restore();
}

export function drawHero(ctx, w, drawActor) {
  const s = w.wp || { act: 'idle', dat: null, t: 0, trail: [], fx: [], p: null }, h = w.hero, k = weaponTable(w.physics, w.weapon);
  ctx.save();
  for (const g of s.trail) stick(ctx, g.x, g.y, g.f, g.p, weaponTable(w.physics, g.kp), g.life / g.max, w.tick, g.v, true);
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
