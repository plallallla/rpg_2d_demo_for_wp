// 冒险模式主角动画：跑步 flipbook、转身压扁过渡、跳跃/下落、二段跳翻滚、落地压缩、冲刺、受击、停步、换武器。
// 时间戳优先读 w.turnAt/turnFrom/flipAt/landAt/hurtAt/swapAt；未设置(undefined)时退回本地逐 tick 跟踪的回退值。
// 姿态数据统一走 anim.mjs 的采样器（跑步 / 空中 / 翻滚 / 落地 / 冲刺 / 受击），绘制仍用本文件的路径。
import {heroClips, sample, blend, stickPose} from './anim.mjs';
const TAU = Math.PI * 2;
const cl = (v, a, b) => (v < a ? a : v > b ? b : v);
const HERO = heroClips(), AIR0 = sample(HERO.jump, 0), AIR1 = sample(HERO.fall, HERO.fall.length);
// 稀有度：[名称, 高光色, 飘带/辉光色, 亮边色]
const TIER = { blade: ['稀有', '#5ad8ff', 'rgba(96,226,255,0.95)', '#e8fbff'],
  great: ['史诗', '#c98cff', 'rgba(196,140,255,0.95)', '#f3e8ff'],
  spear: ['传说', '#ffcb4a', 'rgba(255,203,74,0.95)', '#fff4cf'] };
const NONE = -1e9, track = new WeakMap();

function sense(w, h) {                                              // 每 tick 一次：跟踪转身 / 落地 / 翻滚 / 换武器 / 停步
  let st = track.get(w);
  if (!st) track.set(w, st = { tick: -1, f: h.facing, g: h.grounded, v: 0, pv: 0, aj: w.airJump, wp: w.weapon, cyc: 0,
    turnAt: NONE, turnFrom: h.facing, flipAt: NONE, landAt: NONE, stopAt: NONE, swapAt: NONE });
  if (st.tick === w.tick) return st;
  const elapsed=st.tick<0?1:w.tick-st.tick;
  st.tick = w.tick;
  const sp = Math.abs(h.vx);
  st.cyc = (st.cyc + elapsed*(h.grounded ? 0.03 + sp / 300 * 0.04 : 0.02)) % 1;
  if (h.facing !== st.f) { st.turnAt = w.tick; st.turnFrom = st.f; st.f = h.facing; }
  if (h.grounded && !st.g) st.landAt = w.tick;
  if (!h.grounded && st.g) st.landAt = NONE;
  if (w.airJump && !st.aj) st.flipAt = w.tick;
  if (w.weapon !== st.wp) { st.swapAt = w.tick; st.wp = w.weapon; }
  if (h.grounded && sp < 40 && Math.abs(st.v) >= 40) st.stopAt = w.tick;
  st.g = h.grounded; st.aj = w.airJump;
  st.pv = st.v; st.v = h.vx;
  return st;
}

export function drawActor(ctx, w, stick, k, p) {
  const h = w.hero, f = h.facing, st = sense(w, h), T = TIER[w.weapon] || TIER.blade, act = (w.wp && w.wp.act) || 'idle';
  if (!p) return stick(ctx, h.x, h.y, f, { ang: k.rest, ext: 0, lean: 0, crouch: 0 }, k, 1, w.tick, cl(h.vx / 320, -1, 1), false);
  const pick = (v, fb) => (v === undefined ? fb : v);
  const u = (t, n) => cl((w.tick - t) / n, 0, 1);
  const turnU = u(pick(w.turnAt, st.turnAt), 8), flipU = u(pick(w.flipAt, st.flipAt), 20), landU = u(pick(w.landAt, st.landAt), 9),
    hurtU = u(pick(w.hurtAt, h.action && h.action.kind === 'hurt' ? h.action.start : NONE), 12), swapU = u(pick(w.swapAt, st.swapAt), 12),
    stopU = u(st.stopAt, 8), turnFrom = pick(w.turnFrom, st.turnFrom);
  const sp = cl(Math.abs(h.vx) / 300, 0, 1), air = !h.grounded, dash = !!h.dashing, free = act === 'idle',
    run = free && h.grounded && !dash && sp > 0.12,
    skid = free && h.grounded && !dash && !run && Math.abs(h.vx) > 20 && Math.abs(h.vx) < Math.abs(st.pv) - 0.5;
  // 姿态量：躯干倾斜 / 下蹲 / 武器角与伸展 / 缩放 / 翻滚角 / 腿 [前后, 抬起]
  let lean = p.lean || 0, crouch = p.crouch || 0, ang = p.ang, ext = p.ext || 0, bob = 0, sx = 1, sy = 1, rot = 0;
  let A = [6 + ext * 8, 0], B = [-6, 0];
  // 采样姿势写回旧姿态量：w 缩放整段贡献（慢跑幅度小），lw 单独缩放倾角，set 用覆盖代替叠加
  const put = (pz, o = {}) => {
    const s = stickPose(pz), wgt = o.w ?? 1, lw = o.lw ?? wgt;
    A = s.F; B = s.B; bob += s.bob * wgt; sx *= s.sx; sy *= s.sy;
    if (o.rot !== false) rot = s.rot * f;
    if (o.set) { lean = s.lean; crouch = s.crouch; }
    else { lean += s.lean * lw; crouch += s.crouch * wgt; }
  };
  if (air) put(blend(AIR0, AIR1, cl((h.vy + 300) / 600, 0, 1)));           // 上升团腿 → 下落展腿
  else if (run) put(sample(HERO.run, st.cyc * HERO.run.length, 'step'), { rot: false, lw: sp });   // 跑步 8 帧逐格
  if (free && h.grounded) ang += Math.sin(st.cyc * TAU) * 0.1 * sp;
  if (free && air && flipU < 1) put(sample(HERO.flip, flipU * HERO.flip.length), { set: true });   // 二段跳翻滚
  if (landU < 1 && h.grounded) put(sample(HERO.land, landU * HERO.land.length), { rot: false });   // 落地压缩
  if (dash) put(sample(HERO.dash, w.tick), { set: true, rot: false });                              // 冲刺
  if (hurtU < 1) { const q = 1 - hurtU; put(sample(HERO.hurt, hurtU * HERO.hurt.length), { set: true, rot: false }); ang = k.rest - 0.6 * q; }
  if (free && swapU < 1) { const q = Math.sin(swapU * Math.PI); ang = k.rest - 2.4 * q; lean -= 0.08 * q; }
  if (skid) { lean -= 0.22 * sp; A = [12 * sp + 4, 0]; B = [-10 * sp - 2, 0]; crouch += 3 * sp; }
  else if (stopU < 1 && h.grounded && !run) { const q = Math.sin(stopU * Math.PI); crouch += 3 * q; lean += 0.12 * q; }
  // 绘制：脚点为原点；落地压缩以脚为轴，翻滚以身体中心为轴，转身沿 x 压扁并在中点切换朝向
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.translate(h.x, h.y);
  if (free && turnU < 1) ctx.scale(Math.max(0.18, Math.abs(Math.cos(turnU * Math.PI))), 1);
  ctx.scale(sx, sy);
  const df = free && turnU < 0.5 ? turnFrom : f, ga = ctx.globalAlpha;
  if (rot) { ctx.translate(0, -34); ctx.rotate(rot); ctx.translate(0, 34); }
  const hipY = -30 + crouch + bob, shX = df * lean * 30, shY = hipY - 25 + crouch * 0.35, col = '#eef4ff';
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 3.4;
  ctx.beginPath();
  for (const e of [A, B]) {                                        // 髋 → 膝 → 脚 → 靴尖
    const fx = df * e[0], fy = -e[1];
    ctx.moveTo(shX, hipY); ctx.lineTo(df * (e[0] * 0.45 + 5 + e[1] * 0.35), hipY + 15 - e[1] * 0.4);
    ctx.lineTo(fx, fy); ctx.lineTo(fx + df * 5, fy);
  }
  ctx.moveTo(shX, hipY); ctx.lineTo(shX, shY); ctx.stroke();
  const off = hurtU < 1 || air || dash;                            // 后手：受击前伸，空中/冲刺后摆，跑步与腿反向
  ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(shX, shY + 4);
  ctx.lineTo(shX + (hurtU < 1 ? df * 14 : off ? -df * 12 : df * (B[0] * 0.6 - 4)), shY + (hurtU < 1 ? -8 : off ? -2 : 12)); ctx.stroke();
  // Mantle and brooch key off the shoulder so they follow every pose.
  ctx.save()
  ctx.translate(shX,shY);ctx.scale(df,1)
  ctx.fillStyle='#102335';ctx.strokeStyle='#d7b275';ctx.lineWidth=1.1
  ctx.beginPath();ctx.moveTo(4,-2);ctx.lineTo(8,12)
  ctx.quadraticCurveTo(-1,9,-9,15)
  ctx.lineTo(-8,11);ctx.lineTo(-16-sp*7,15+Math.sin(w.tick*.2)*2)
  ctx.quadraticCurveTo(-10,5,-6,0);ctx.closePath();ctx.fill();ctx.stroke()
  ctx.restore()
  ribbon(ctx, shX - df * 2, shY + 3, df, w.tick, h);
  ctx.beginPath(); ctx.arc(shX + df * 2, shY - 12, 8.4, 0, TAU); ctx.fill();      // 头 + 朝向眼缝
  ctx.strokeStyle = '#153345'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(shX + df * 4, shY - 13); ctx.lineTo(shX + df * 8.5, shY - 13); ctx.stroke();
  ctx.strokeStyle=T[1];ctx.lineWidth=1.4;ctx.stroke()
  // Extend the elbow during an overhead pose so the grip clears the face.
  const lift=Math.max(0,-Math.sin(ang))**4
  const rl=15+ext*20,hx=shX+df*(Math.cos(ang)*rl+18*lift),hy=shY+4+Math.sin(ang)*rl+lift*7
  ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(shX, shY + 4); ctx.lineTo(hx, hy); ctx.stroke();
  ctx.beginPath();ctx.arc(shX+df*3,shY+3,2.8,0,TAU)
  ctx.fillStyle='#d79d38';ctx.fill()
  ctx.strokeStyle='#fff0bc';ctx.lineWidth=.9;ctx.stroke()
  if (free && air && flipU < 1) {                                                 // 翻滚残光
    ctx.globalAlpha = ga * 0.4 * (1 - flipU); ctx.strokeStyle = T[2]; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, -34, 22, rot - 1.2, rot + 0.6); ctx.stroke(); ctx.globalAlpha = ga;
  }
  if (free && swapU < 1) {                                                 // 换武器：稀有度光环 + 阶名
    ctx.globalAlpha = ga * (1 - swapU); ctx.strokeStyle = T[1]; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(hx, hy, 8 + swapU * 18, 0, TAU); ctx.stroke();
    ctx.fillStyle = T[1]; ctx.font = '600 10px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui'; ctx.textAlign = 'center'; ctx.fillText(T[0], hx, hy - 26); ctx.globalAlpha = ga;
  }
  weapon(ctx, hx, hy, df, ang, k, p, T, w.tick);
  ctx.restore();
}

function ribbon(ctx, x, y, df, tick, h) {                       // 颈后飘带：随速度后飘，上升下垂 / 下落上扬
  const sp = cl(Math.abs(h.vx) / 300, 0, 1), vy = cl(-h.vy / 500, -1.2, 1.2);
  ctx.save()
  ctx.translate(x,y);ctx.scale(df,1)
  for(const front of [false,true]){
    const length=(front?40:29)+sp*31
    const lift=(front?6:15)-sp*15+vy*15
    const phase=tick*.095+(front?0:1.5)
    ctx.beginPath()
    for(let i=0;i<=24;i++){
      const u=i<=12?i/12:2-i/12
      const wave=Math.sin(phase-u*7)*u*5
      const hem=(1-u*u)*(i<=12?-3:3)
      ctx.lineTo(-length*u,lift*u+wave+hem)
    }
    ctx.closePath();ctx.fillStyle=front?'#13c4bf':'#046e85';ctx.fill()
    ctx.strokeStyle=front?'#9bfff1':'#1eb6b2';ctx.lineWidth=.8;ctx.stroke()
  }
  ctx.restore()
}

// Local x axis points along the blade; the hilt stays attached to the hand.
function weapon(ctx,hx,hy,df,ang,k,p,T,tick){
  ctx.save()
  ctx.translate(hx,hy);ctx.scale(df,1);ctx.rotate(ang)
  const [,edge,,light]=T
  const len=k.len*(1+(p.ext||0)*(k.thrust?.5:.12))
  const path=(pts,color,width=0)=>{
    ctx.beginPath()
    for(let i=0;i<pts.length;i+=2)ctx.lineTo(pts[i],pts[i+1])
    if(width){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
    else{ctx.closePath();ctx.fillStyle=color;ctx.fill()}
  }
  if(p.aim){
    path([2,7,1,-2,25,-2],'#edbd77',6)
    path([2,7,1,-2,25,-2],'#2b2435',3.5)
    path([6,-6,14,0,18,-3],'#fff0bf',1.5)
    path([24,-5,24,1],'#ffcc70',2)
    ctx.restore()
    return
  }
  path([-10,0,5,0],'#c69452',4)
  path([-9,0,4,0],'#221826',2)
  const swing=Math.sin(tick*.19)*3
  path([-8,0,-14,3,-22,5+swing,-13,6],edge)
  if(k.wid>6){
    const w=k.wid
    path([3,-4,19,-w,len-8,-w,len+8,0,len-8,w,19,w,3,4],light)
    path([5,-3,20,-w+1.4,len-8,-w+1.4,len+6,0,len-8,w-1.4,20,w-1.4,5,3],edge)
    path([6,0,len+4,0,len-9,w-2,20,w-2],'#7048a4')
    path([9,0,26,-3,len-11,0,26,3],'#412e64')
    path([15,0,25,-1.6,42,0,25,1.6],light)
  }else if(k.thrust){
    path([0,0,len,0],'#ffe59a',3.6)
    path([1,0,len-3,0],'#674027',1.8)
    path([len-14,0,len-3,-5,len+14,0,len-3,5],light)
    path([len-10,0,len-3,-4,len+14,0,len-3,1],edge)
    path([len-9,0,len-24,8+swing,len-19,3,len-26,2],edge)
    for(const x of [12,18,len-16,len-12])path([x,-2,x,2],edge,2)
  }else{
    path([4,-2,13,-3.6,len-3,-2,len+4,-4,len,0,14,3,4,2],light)
    path([6,0,14,-2.8,len-2,-1,len-7,0,14,2],edge)
    path([6,0,14,1.7,len-5,0,12,3],'#338fb3')
  }
  const width=k.thrust?5:k.wid>6?13:9
  path([10,-width,3,0,10,width,2,width*.65,0,0,2,-width*.65],'#e6b872')
  path([5,-4,10,0,5,4,1,0],'#48364c')
  path([5,-2.8,8,0,5,2.8,2,0],edge)
  ctx.restore()
}
