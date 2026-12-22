import {stamp,bloom} from './art.mjs'
import {shrine,bells,lectern} from './route.mjs'
// 冒险模式地形层：地面、浮空雕花石台、机关门。960×540 脚点 450；在人物之前绘制，不遮挡角色，y0–70 与 y473 以下留给 HUD。
const TAU = Math.PI * 2, W = 960, GY = 450, TOP = 70, BOT = 473;
const C = { night: '#070a14', deep: '#0c1220', stone: '#1a2439', mid: '#243252', lite: '#35476e', pale: '#64789f',
  gold: '#d7a94c', violet: '#a98fe0', moss: '#4fa37a', lock: '#ee967b', wood: '#3a2a2c' };
const STYLE = { door: '#7de6da', key: '#e8c36a', wing: '#45d1cb', gate: '#e47262', winch: '#d7a94c', shortcut: '#a98fe0' };
const RGB = { door: '125,230,218', key: '232,195,106', wing: '69,209,203', gate: '228,114,98', winch: '215,169,76', shortcut: '169,143,224' };
function kindOf(g,id){
  if(g.to==='lever')return 'winch'
  if((id===4&&g.to===0)||(id===0&&g.to===4))return 'shortcut'
  if(id===0&&g.to===2)return 'key'
  if(id===2&&g.to===4)return 'wing'
  if(g.to===5)return 'gate'
  return 'door'
}
const hsh = (i, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const vgrad = (ctx, y0, y1, c0, c1) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, c0); g.addColorStop(1, c1); return g; };
function glow(ctx, x, y, r, rgb, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
function poly(ctx, pts, col) {
  ctx.fillStyle = col; ctx.beginPath();
  for (const [i, p] of pts.entries()) (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
  ctx.closePath(); ctx.fill();
}
function arch(ctx, x, y, w, h) { // 尖拱路径：x 中心，y 底部
  const s = w / 2, top = y - h, ap = y - h * 0.55;
  ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x - s, ap);
  ctx.quadraticCurveTo(x - s * 0.9, top + h * 0.08, x, top); ctx.quadraticCurveTo(x + s * 0.9, top + h * 0.08, x + s, ap);
  ctx.lineTo(x + s, y); ctx.closePath();
}
function fireflies(ctx, t, n, seed, x0, x1, y0, y1, rgb) { // 萤火：慢漂 + 呼吸闪烁
  for (let i = 0; i < n; i++) {
    const x = x0 + hsh(i, seed) * (x1 - x0) + Math.sin(t * 0.03 + i * 1.3) * 7, y = y0 + hsh(i, seed + 1) * (y1 - y0) + Math.cos(t * 0.021 + i * 2.1) * 5;
    const a = (0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.08 + i * 2.7))) * (0.4 + 0.6 * hsh(i, seed + 3));
    glow(ctx, x, y, 9, rgb, a * 0.6); ctx.fillStyle = `rgba(${rgb},${a})`; ctx.beginPath(); ctx.arc(x, y, 1.3, 0, TAU); ctx.fill();
  }
}
function chain(ctx, x, y, top) { // 吊链：宽窄交替链环，自 y 向上到 top
  ctx.strokeStyle = 'rgba(100,120,159,0.85)'; ctx.lineWidth = 1.5;
  for (let i = 0, cy = y - 6; cy > top; cy -= 7, i++) { ctx.beginPath(); ctx.ellipse(x, cy, i % 2 ? 1.3 : 2.4, 3.5, 0, 0, TAU); ctx.stroke(); }
}

function ground(ctx) { // 实体地面：错缝石板 + 裂缝 + 碎石 + 草丛，只到 HUD 上沿 473
  ctx.save(); ctx.beginPath(); ctx.rect(0, GY - 18, W, BOT - GY + 18); ctx.clip();
  ctx.fillStyle = C.night; ctx.fillRect(0, GY, W, BOT - GY);
  for (let r = 0; r < 2; r++) {
    const y0 = GY + r * 11, tw = 64 - r * 16, off = (r % 2) * tw / 2;
    for (let x = -tw + off, k = 0; x < W + tw; x += tw, k++) {
      const s = hsh(k * 17 + r * 5, 3);
      ctx.fillStyle = s > 0.66 ? '#1f2b45' : s > 0.33 ? C.stone : '#162033'; ctx.fillRect(x + 1.5, y0 + 1.5, tw - 3, 8);
      if (s > 0.72) { ctx.fillStyle = 'rgba(234,239,248,0.06)'; ctx.fillRect(x + 1.5, y0 + 1.5, tw - 3, 1.5); }
    }
  }
  ctx.fillStyle = 'rgba(234,239,248,0.22)'; ctx.fillRect(0, GY, W, 1.5);
  ctx.strokeStyle = 'rgba(7,10,20,0.9)'; ctx.lineWidth = 1.2; ctx.lineJoin = 'round';
  for (let i = 0; i < 9; i++) {
    let x = hsh(i, 7) * W, y = GY + 1; ctx.beginPath(); ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) { x += (hsh(i, s + 11) - 0.5) * 16; y += 3 + hsh(i, s + 13) * 3; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  ctx.fillStyle = C.lite;
  for (let i = 0; i < 10; i++) ctx.fillRect(hsh(i, 31) * W, GY + 4 + hsh(i, 37) * 6, 2 + hsh(i, 41) * 3, 1.5);
  ctx.lineCap = 'round'; ctx.lineWidth = 1.5;
  for (let i = 0; i < 18; i++) {
    if (hsh(i, 23) < 0.35) continue;
    const x = hsh(i, 17) * W, s = 0.6 + hsh(i, 19) * 0.7;
    for (const [dx, h] of [[-5, 8], [0, 13], [5, 9], [-2, 6]]) {
      ctx.strokeStyle = hsh(i + dx, 29) > 0.5 ? C.moss : '#2f6b52'; ctx.beginPath(); ctx.moveTo(x + dx * 0.4, GY + 2);
      ctx.quadraticCurveTo(x + dx * 0.8, GY - h * s * 0.6, x + dx * 1.6, GY - h * s); ctx.stroke();
    }
  }
  ctx.restore();
}

function platform(ctx, a, t) { // 浮空雕花石台：吊链 + 台面 + 尖拱浮雕 + 玫瑰饰 + 角撑
  const l = a.left, r = a.right, y = a.y, cx = (l + r) / 2;
  glow(ctx, cx, y + 12, (r - l) * 0.55, '69,209,203', 0.07);
  chain(ctx, l + 16, y, TOP); chain(ctx, r - 16, y, TOP);
  poly(ctx, [[l + 8, y + 16], [r - 8, y + 16], [r - 2, y + 22], [l + 2, y + 22]], C.deep);
  poly(ctx, [[l + 4, y + 22], [l + 28, y + 22], [l + 4, y + 42]], C.mid);
  poly(ctx, [[r - 4, y + 22], [r - 28, y + 22], [r - 4, y + 42]], C.mid);
  ctx.fillStyle = C.stone; ctx.fillRect(l, y, r - l, 16);
  ctx.fillStyle = C.lite; ctx.fillRect(l, y, r - l, 4);
  ctx.fillStyle = 'rgba(234,239,248,0.45)'; ctx.fillRect(l, y, r - l, 1.5);
  ctx.fillStyle = C.night; ctx.fillRect(l, y + 16, r - l, 2);
  for (const x of [l, r]) { ctx.fillStyle = C.pale; ctx.fillRect(x - 1.5, y - 1, 3, 18); }
  ctx.strokeStyle = C.pale; ctx.lineWidth = 1;
  for (let x = l + 22; x <= r - 22; x += 24) if (Math.abs(x - cx) > 20) { arch(ctx, x, y + 15, 14, 9); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(cx, y + 10.5, 5, 0, TAU); ctx.stroke();
  for (let i = 0; i < 4; i++) { const an = i * TAU / 4; ctx.beginPath(); ctx.arc(cx + Math.cos(an) * 4.5, y + 10.5 + Math.sin(an) * 4.5, 2.2, 0, TAU); ctx.stroke(); }
  ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(cx, y + 10.5, 1.5, 0, TAU); ctx.fill();
  fireflies(ctx, t, 5, Math.round(cx), l - 20, r + 20, y - 30, y + 30, '69,209,203');
}

function frame(ctx, g, k, inner) { // 门体共用：石框 + 尖拱门洞 + 两侧壁柱 + 门槛
  const { x, y } = g;
  glow(ctx, x, y - 44, 90, RGB[k], 0.14);
  arch(ctx, x, y, 62, 96); ctx.fillStyle = C.lite; ctx.fill();
  arch(ctx, x, y, 48, 84); ctx.fillStyle = inner; ctx.fill();
  ctx.strokeStyle = STYLE[k]; ctx.lineWidth = 2; ctx.globalAlpha = 0.75; arch(ctx, x, y, 48, 84); ctx.stroke(); ctx.globalAlpha = 1;
  for (const s of [-1, 1]) { ctx.fillStyle = C.mid; ctx.fillRect(x + s * 32 - 4, y - 60, 8, 60); ctx.fillStyle = C.pale; ctx.fillRect(x + s * 32 - 6, y - 64, 12, 5); }
  ctx.fillStyle = C.pale; ctx.fillRect(x - 38, y - 2, 76, 4);
}
function door(ctx, g, t) { // 普通通路门：门后透光 + 双开门缝铁箍
  const { x, y } = g;
  frame(ctx, g, 'door', vgrad(ctx, y - 84, y, C.night, C.mid));
  ctx.save(); arch(ctx, x, y, 48, 84); ctx.clip();
  glow(ctx, x, y - 16, 36, RGB.door, 0.2); fireflies(ctx, t, 6, 3, x - 20, x + 20, y - 80, y - 10, RGB.door);
  ctx.strokeStyle = C.pale; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - 62); ctx.lineTo(x, y); ctx.stroke();
  ctx.fillStyle = C.lite; for (const yy of [y - 56, y - 24]) ctx.fillRect(x - 22, yy, 44, 4);
  ctx.fillStyle = C.gold; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + s * 6, y - 36, 2.5, 0, TAU); ctx.fill(); }
  ctx.restore();
}
function keyIcon(ctx, x, y, s, col) { // 铜钥：环 + 柄 + 齿
  ctx.save(); ctx.translate(x, y); ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineWidth = s * 2;
  ctx.beginPath(); ctx.arc(0, 0, s * 3.2, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(s * 3, 0); ctx.lineTo(s * 13, 0); ctx.moveTo(s * 9, 0); ctx.lineTo(s * 9, s * 3.5); ctx.moveTo(s * 13, 0); ctx.lineTo(s * 13, s * 4); ctx.stroke(); ctx.restore();
}
function keyDoor(ctx, g, t) { // 钥匙门：铁包木门板 + 锁孔，解锁后插着铜钥
  const { x, y } = g, open = !g.lock;
  frame(ctx, g, 'key', vgrad(ctx, y - 84, y, '#160f10', C.wood));
  ctx.save(); arch(ctx, x, y, 48, 84); ctx.clip();
  for (let i = -3; i <= 3; i++) { ctx.fillStyle = i % 2 ? '#3f2c2e' : C.wood; ctx.fillRect(x + i * 7 - 3.5, y - 84, 7, 84); }
  ctx.fillStyle = C.lite; for (const yy of [y - 60, y - 22]) ctx.fillRect(x - 24, yy, 48, 5);
  glow(ctx, x, y - 42, 26, RGB.key, open ? 0.5 : 0.2);
  ctx.fillStyle = open ? C.gold : C.pale;
  ctx.beginPath(); ctx.arc(x, y - 46, 6.5, 0, TAU); ctx.fill();
  poly(ctx, [[x - 4, y - 42], [x + 4, y - 42], [x + 2, y - 30], [x - 2, y - 30]], open ? C.gold : C.pale);
  ctx.fillStyle = C.night; ctx.beginPath(); ctx.arc(x, y - 46, 2.8, 0, TAU); ctx.fill(); ctx.fillRect(x - 1.5, y - 46, 3, 12);
  if (open) { ctx.save(); ctx.translate(x + 4, y - 40); ctx.rotate(-0.35); keyIcon(ctx, 0, 0, 1.1, C.gold); ctx.restore(); }
  ctx.restore();
  fireflies(ctx, t, 4, 13, x - 28, x + 28, y - 90, y - 20, RGB.key);
}
function wingDoor(ctx, g, t) { // 翼印门：三层羽翼浮雕，得印后点亮并飘羽
  const { x, y } = g, open = !g.lock;
  frame(ctx, g, 'wing', vgrad(ctx, y - 84, y, C.night, '#16303a'));
  ctx.save(); arch(ctx, x, y, 48, 84); ctx.clip();
  glow(ctx, x, y - 48, 30, RGB.wing, open ? 0.5 : 0.2);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const ry = y - 54 + i * 9, len = 26 - i * 5;
    poly(ctx, [[x + s * 3, ry - 3], [x + s * len, ry - 9 + i], [x + s * (len - 2), ry + 1], [x + s * 3, ry + 4]], ['#5fe0d9', '#3fbdb6', '#2a948f'][i]);
  }
  ctx.fillStyle = C.pale; ctx.fillRect(x - 1.5, y - 66, 3, 26);
  ctx.fillStyle = open ? C.gold : C.lite; ctx.fillRect(x - 12, y - 20, 24, 4);
  ctx.restore();
  fireflies(ctx, t, open ? 7 : 3, 8, x - 30, x + 30, y - 100, y - 20, RGB.wing);
}
function portcullis(ctx, g, t) { // 吊闸门：铁栅 + 吊链，绞盘启动后升起
  const { x, y } = g, open = !g.lock, lift = open ? -62 : 0, col = open ? C.gold : C.pale;
  frame(ctx, g, 'gate', vgrad(ctx, y - 84, y, C.night, '#2a2416'));
  glow(ctx, x, y - 40, 60, RGB.gate, open ? 0.3 : 0.12);
  chain(ctx, x, y - 96, TOP);
  ctx.save(); arch(ctx, x, y, 48, 84); ctx.clip();
  ctx.strokeStyle = col; ctx.lineWidth = 3;
  for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(x + i * 10, y - 84 + lift); ctx.lineTo(x + i * 10, y + lift); ctx.stroke(); }
  ctx.lineWidth = 2; for (const yy of [y - 26 + lift, y - 64 + lift]) { ctx.beginPath(); ctx.moveTo(x - 24, yy); ctx.lineTo(x + 24, yy); ctx.stroke(); }
  for (let i = -2; i <= 2; i++) poly(ctx, [[x + i * 10 - 4, y + lift], [x + i * 10, y + lift + 8], [x + i * 10 + 4, y + lift]], col);
  ctx.restore();
}
function winch(ctx, g, t, edge, amount,art) { // 机械绞盘：立柱 + 旋转齿轮，牵引升降桥（降下水平 / 升起竖直）
  const { x, y } = g, on = amount>0, col = on ? C.gold : C.pale, hx = edge ?? x + 60;
  glow(ctx, x, y - 30, 70, RGB.winch, on ? 0.3 : 0.12);
  if(!stamp(ctx,art,'crane',x,y,76)){
  ctx.fillStyle = C.pale; ctx.fillRect(x - 20, y - 3, 40, 4);
  ctx.fillStyle = C.mid; ctx.fillRect(x - 4, y - 52, 8, 52); ctx.fillStyle = C.lite; ctx.fillRect(x - 9, y - 56, 18, 5);
  ctx.save(); ctx.translate(x, y - 30); ctx.rotate(t * (on ? 0.09 : 0.015));
  ctx.strokeStyle = col; ctx.lineWidth = 1.5;
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14); ctx.lineTo(Math.cos(a) * 22, Math.sin(a) * 22); ctx.stroke(); }
  ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.stroke();
  ctx.lineWidth = 2; for (let i = 0; i < 4; i++) { const a = i * TAU / 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 15, Math.sin(a) * 15); ctx.stroke(); }
  ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, TAU); ctx.fill(); ctx.restore();
  }else{
    ctx.save()
    ctx.translate(x-2,y-39);ctx.rotate(amount*Math.PI*1.5)
    ctx.strokeStyle=on?'#fae1a8':'#e8c784aa'
    ctx.lineWidth=1.6
    for(let i=0;i<6;i++){
      ctx.rotate(TAU/6);ctx.beginPath();ctx.arc(0,0,20,0,.55);ctx.stroke()
    }
    ctx.restore()
  }
  const angle=-1.4*(1-amount)
  // The rope ends at the moving tip. The deck pivots about the walkable edge.
  ctx.save()
  ctx.strokeStyle='#805938';ctx.lineWidth=2
  ctx.beginPath();ctx.moveTo(x+17,y-34)
  ctx.lineTo(hx+68*Math.cos(angle),y+68*Math.sin(angle))
  ctx.stroke()
  ctx.translate(hx,y);ctx.rotate(angle)
  ctx.fillStyle='#110f1c';ctx.fillRect(-3,-1,76,13)
  for(let i=0;i<6;i++){
    ctx.fillStyle=i%2?'#603e2a':'#3d2b2a';ctx.fillRect(i*12,0,11,10)
    ctx.fillStyle='#d4b686';ctx.fillRect(i*12,0,11,1.6)
    ctx.fillStyle='#ca975e';ctx.fillRect(i*12+4,4,2,2)
  }
  ctx.strokeStyle='#edb65c';ctx.lineWidth=.8
  ctx.strokeRect(-1,0,73,11)
  for(const x of [0,68]){
    ctx.beginPath();ctx.arc(x,5,6,0,TAU);ctx.fillStyle='#1f2028';ctx.fill();ctx.stroke()
    ctx.beginPath();ctx.arc(x,5,2,0,TAU);ctx.fillStyle='#ebc477';ctx.fill()
  }
  ctx.restore()
  fireflies(ctx, t, on ? 6 : 2, 18, x - 30, hx + 40, y - 50, y + 10, RGB.winch);
}
function fissure(ctx,g,t,open){
  const {x,y}=g, pulse=Math.sin(t*.068)
  ctx.save()
  ctx.translate(x,y-53)
  // Floating facets orbit a slit of light. The shortcut opens into an almond iris.
  bloom(ctx,0,0,80,'#9757ff',open?.36:.22)
  ctx.lineWidth=1
  for(const sign of [-1,1]){
    ctx.save();ctx.scale(sign,1)
    const d=open?27:12
    ctx.fillStyle=vgrad(ctx,-50,50,'#6834a3','#170f38')
    ctx.strokeStyle='#ceabff'
    ctx.beginPath()
    ctx.moveTo(0,-54);ctx.bezierCurveTo(d+8,-27,d+6,15,0,52)
    ctx.closePath();ctx.fill();ctx.stroke()
    for(let i=0;i<5;i++){
      const a=t*.022+i*1.25,dx=d+10+4*Math.sin(a),dy=37*Math.cos(a)
      poly(ctx,[[dx,dy-7],[dx+3,dy],[dx-1,dy+6],[dx-3,dy]],i%2?'#8062bc':'#ebd0ff')
    }
    ctx.restore()
  }
  ctx.globalCompositeOperation='lighter'
  bloom(ctx,0,0,39,'#984bee',.57+pulse*.12)
  ctx.scale(open?1:.46,1)
  poly(ctx,[[0,-56],[4,-7],[14,0],[4,7],[0,53],[-4,7],[-14,0],[-4,-7]],'#ac79fc')
  poly(ctx,[[0,-32],[2,-2],[29,0],[2,2],[0,32],[-2,2],[-29,0],[-2,-2]],'#fffaff')
  ctx.restore()
  fireflies(ctx,t,open?11:6,28,x-32,x+32,y-100,y-9,RGB.shortcut)
}
function prompt(ctx, g, near, k) { // 门顶提示：接近时加 F 前缀；锁定时直接显示锁原因
  const col = g.lock ? "#ffcd92" : near ? '#fff4c7' : STYLE[k], str = (near && !g.lock ? 'F · ' : '') + (near && g.lock || g.label), y = g.y - (k==='winch'?104:g.y<450?123:g.to===6?110:154);
  if(!near&&k==='winch'&&g.lock)return;
  ctx.font = '500 13px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(str).width + 22, px = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, g.x));
  ctx.fillStyle = '#040d19d9';
  const l=px-w/2,r=px+w/2
  ctx.beginPath();ctx.moveTo(l-7,y+11);ctx.lineTo(l,y);ctx.lineTo(r,y);ctx.lineTo(r+7,y+11);ctx.lineTo(r,y+22);ctx.lineTo(l,y+22);ctx.closePath();ctx.fill();
  ctx.globalAlpha = near ? 1 : 0.55; ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = col; ctx.fillText(str, px, y + 11);
  if (near) poly(ctx, [[px - 5, y + 22], [px + 5, y + 22], [px, y + 28]], col);
}

function lantern(ctx,art,x,len,t){
  ctx.save()
  ctx.translate(x,0)
  ctx.rotate(.042*Math.sin(t*.017+x))
  chain(ctx,0,len,0)
  stamp(ctx,art,'lantern',0,len+85,35)
  bloom(ctx,0,len+52,68,'#ff832d',.27+.04*Math.sin(t*.07+x))
  ctx.restore()
}
// 每房一景的地面蜡烛与吊灯（脚点 x / 吊链长度）。0–7 与扩区前逐项相同；8–23 按场景族布置，避开门（x80 / x880）与魂灯位置。
const CANDLES=[[],[],[35,925],[145,815],[],[39,175,785,921],[],[190,372,555,780],
  [300,640],[420,700],[360,640],[260,700],[200,700],[250,700],[200,480,760],
  [400,600],[240,480,720],[240,720],[240,560,720],[200,480,760],
  [240,720],[260,700],[320,640],[240,480,720]]
const LAMPS=[[[35,78],[891,156]],[],[[40,103],[924,130]],[[89,120],[880,45]],[[925,157]],[[102,55],[860,55]],[],[],
  [],[[40,103],[924,130]],[],[[60,120]],[[102,55],[860,55]],[[120,110],[800,60]],[[102,55],[860,55]],
  [[89,120],[880,45]],[[925,157]],[[60,150],[925,157]],[[89,120],[880,45]],[[102,55],[860,55]],
  [[40,103],[924,130]],[[89,120],[880,45]],[[40,103],[924,130]],[[102,55],[860,55]]]
function setDressing(ctx,w,art,t){
  const id=w.room
  if(art?.chimes){
    for(const x of CANDLES[id]||[]){
      stamp(ctx,art,'candles',x,450,36)
      bloom(ctx,x,400,49,'#ff9533',.28+Math.sin(t*.08+x)*.055)
    }
  }
  if(!art?.relics)return
  if(id===1||id===8){
    ctx.save()
    ctx.globalAlpha=.7
    for(const [x,size] of [[35,65],[93,40],[537,45],[591,26],[795,31]])stamp(ctx,art,'monument',x,450,size)
    ctx.restore()
  }
  for(const [x,length] of LAMPS[id]||[])lantern(ctx,art,x,length,t)
}
function altar(ctx,w,t,art){
  const a=shrine(w.room)
  if(!a)return
  const {x,y}=a,lit=w.progress.lamps.includes(w.room)
  ctx.save()
  if(!lit)ctx.globalAlpha=w.knight?.hp>0?.34:.76
  if(!stamp(ctx,art,'shrine',x,y,44)){
    ctx.fillStyle='#43536b';ctx.fillRect(x-9,y-36,18,36)
    ctx.fillStyle=lit?'#7ffffe':'#fae1a8';ctx.fillRect(x-6,y-58,12,26)
  }
  ctx.restore()
  if(lit){
    bloom(ctx,x,y-40,70,'#1de9a2',.33+.1*Math.sin(t*.04))
    fireflies(ctx,t,10,3,x-23,x+23,y-96,y-22,RGB.wing)
  }else if(!w.knight){
    const near=Math.abs(w.hero.x-x)<65&&Math.abs(w.hero.y-y)<20&&w.hero.grounded
    if(near)prompt(ctx,{x,y:y+45,label:'点亮魂灯'},true,'wing')
    else{
      const v=y-90+Math.sin(t*.06)*3
      poly(ctx,[[x,v-7],[x+4,v],[x,v+7],[x-4,v]],'#ffe4a0')
    }
  }
}

function tideProps(ctx,w,t,art){
  const p=w.progress
  const near=a=>w.hero.grounded&&Math.abs(w.hero.x-a.x)<65&&Math.abs(w.hero.y-a.y)<20
  if(w.room===6){
    for(const [i,a] of bells.entries()){
      const {x,y}=a,h=79-i*8,lit=p.bells>i
      const age=w.ring?.target===a?t-w.ring.at:999
      const power=Math.max(0,1-age/65)
      const color=power&&!w.ring.correct?'#ff7555':lit?'#5effe9':'#e4ab5d'
      const top=y-h-12
      chain(ctx,x,top+4,0)
      ctx.save()
      ctx.translate(x,top)
      ctx.rotate(Math.sin(age*.26)*power*.45+.025*Math.sin(t*.028+i))
      if(!stamp(ctx,art,'bell',0,h,h*.59,h)){
        poly(ctx,[[0,1],[-12,15],[-20,h-6],[20,h-6],[12,15]],'#816344')
        ctx.fillStyle=color;ctx.fillRect(-20,h-7,40,3)
      }
      bloom(ctx,0,h*.74,58,color,lit?.48:.19)
      ctx.restore()
      if(power){
        ctx.save();ctx.strokeStyle=color;ctx.globalAlpha=power;ctx.lineWidth=1.8
        ctx.beginPath();ctx.ellipse(x,y-27,85-70*power,41-32*power,0,0,TAU);ctx.stroke()
        ctx.restore()
      }
      prompt(ctx,{...a,label:lit?a.label+' ✓':a.label},near(a)&&p.bells<3,lit?'wing':'key')
    }
  }
  if(w.room===7){
    const {x,y}=lectern
    if(!stamp(ctx,art,'book',x,y,52)){
      ctx.fillStyle='#af7740';ctx.fillRect(x-5,y-57,10,57)
      ctx.fillStyle='#ffeda2';ctx.fillRect(x-23,y-64,46,14)
    }
    bloom(ctx,x,y-68,72,p.archive?'#79fff2':'#ffbc50',.35+.1*Math.sin(t*.049))
    fireflies(ctx,t,12,x,x-30,x+30,y-91,y-10,RGB.key)
    prompt(ctx,p.archive?{x,y,label:'已抄录'}:lectern,!p.archive&&near(lectern),'key')
  }
}

export function drawTerrain(ctx, w, platforms = [], gates = [],art) {
  const t = (w && w.tick) || 0, hero = w && w.hero, prog = (w && w.progress) || {};
  ctx.save();
  setDressing(ctx,w,art,t)
  const tile=w.room===5?'inferno':w.room===3||w.room===4||w.room===7?'choir':'ruins'
  if(!stamp(ctx,art,tile,480,GY,974,72))ground(ctx)
  for (const a of platforms){
    if(!art?.stone){platform(ctx,a,t);continue}
    if(w.room===0||w.room===2){
      // Broken corbels, not chains through the moon and the abbey spires.
      for(const sign of [-1,1]){
        const x=(a.left+a.right)*.5
        ctx.save();ctx.translate(x,a.y+20);ctx.scale(sign,1)
        poly(ctx,[[7,0],[107,0],[72,8],[26,12],[0,36]],'#0b1525')
        poly(ctx,[[28,1],[86,1],[46,7],[0,30]],'#334257')
        ctx.strokeStyle='#9b8054';ctx.lineWidth=1.2
        ctx.beginPath();ctx.moveTo(93,1);ctx.quadraticCurveTo(14,2,0,33);ctx.stroke()
        poly(ctx,[[0,3],[5,9],[0,29]],'#82cbd0')
        ctx.restore()
      }
      glow(ctx,480,a.y+32,26,RGB.wing,.31)
    }else if(w.room!==6){
      for(const x of [a.left+13,a.right-13])chain(ctx,x,a.y,0)
    }
    const width=a.right-a.left
    stamp(ctx,art,w.room===5?'inferno':w.room===1?'ruins':'choir',(a.left+a.right)/2,a.y,width,Math.max(25,width*.136))
    ctx.fillStyle='#c9fcff9e'
    ctx.fillRect(a.left,a.y,width,1)
  }
  altar(ctx,w,t,art)
  tideProps(ctx,w,t,art)
  for (const g of gates) {
    const k = kindOf(g,w.room), near = !!hero && hero.grounded && Math.abs(hero.x - g.x) < 65 && Math.abs(hero.y - g.y) < 20;
    if (k === 'winch') winch(ctx, g, t, platforms.find(a => g.x >= a.left && g.x <= a.right)?.right, prog.bridge ? Math.min(1,(t-(w.leverAt??-30))/24) : 0,art);
    else if (k === 'shortcut') fissure(ctx, g, t, !!prog.shortcut);
    else if (art?.gates){
      const id=(g.to===7||w.room===7&&g.to===3)&&art?.chimes?'wingArch':k==='wing'?'sanctuary':g.lock?'seal':'passage'
      const h=g.y===450?122:90
      stamp(ctx,art,id,g.x,g.y,h*.748,h)
      bloom(ctx,g.x,g.y-h*.47,h*.59,g.lock?'#ed9f40':'#15d3ff',near?.29:.115)
      if(k==='gate'&&!g.lock){
        bloom(ctx,g.x,g.y-54,64,'#ff3618',.53+.16*Math.sin(t*.054))
        poly(ctx,[[g.x,g.y-73],[g.x+7,g.y-54],[g.x,g.y-35],[g.x-7,g.y-54]],'#ce3037')
        poly(ctx,[[g.x,g.y-68],[g.x+3,g.y-54],[g.x,g.y-40],[g.x-3,g.y-54]],'#fff3a7')
      }
      if(!g.lock)fireflies(ctx,t,7,g.x,g.x-30,g.x+30,g.y-h*.7,g.y-8,RGB.wing)
    }
    else if (k === 'key') keyDoor(ctx, g, t);
    else if (k === 'wing') wingDoor(ctx, g, t);
    else if (k === 'gate') portcullis(ctx, g, t);
    else door(ctx, g, t);
    prompt(ctx, g, near, k);
  }
  ctx.restore();
}
