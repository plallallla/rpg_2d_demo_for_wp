// 冒险模式场景：原创纯矢量多层景深，深蓝灰哥特。960×540，脚点 450，不画人物/文字/门/平台。
import {regions, scenes} from './route.mjs'
const W = 960, H = 540, GY = 450, TAU = Math.PI * 2;
const C = { night: '#070a14', deep: '#0c1220', wall: '#131b2e', stone: '#1a2439', mid: '#243252', lite: '#35476e', pale: '#64789f',
  mist: '#9db0d2', white: '#eaeff8', teal: '#45d1cb', gold: '#d7a94c', blood: '#a32638', violet: '#6b4b9e' };
const hsh = (i, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const vgrad = (ctx, y0, y1, st) => { const g = ctx.createLinearGradient(0, y0, 0, y1); for (const [p, c] of st) g.addColorStop(p, c); return g; };
const sky = (ctx, a, b, c) => { ctx.fillStyle = vgrad(ctx, 0, GY, [[0, a], [0.6, b], [1, c]]); ctx.fillRect(0, 0, W, H); };
const fog = (ctx, y, h, a) => { ctx.fillStyle = vgrad(ctx, y, y + h, [[0, 'rgba(157,176,210,0)'], [0.5, `rgba(157,176,210,${a})`], [1, 'rgba(157,176,210,0)']]); ctx.fillRect(0, y, W, h); };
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
const spire = (ctx, x, w, top, base, col) => poly(ctx, [[x - w / 2, base], [x - w / 2, top + w], [x, top], [x + w / 2, top + w], [x + w / 2, base]], col);
function arch(ctx, x, y, w, h) { // 尖拱路径：x 中心，y 底部
  const s = w / 2, top = y - h, ap = y - h * 0.55;
  ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x - s, ap);
  ctx.quadraticCurveTo(x - s * 0.9, top + h * 0.08, x, top); ctx.quadraticCurveTo(x + s * 0.9, top + h * 0.08, x + s, ap);
  ctx.lineTo(x + s, y); ctx.closePath();
}
function bricks(ctx, y0, y1, bw, bh, col, a) { // 错缝砖墙暗线
  ctx.strokeStyle = col; ctx.globalAlpha = a; ctx.lineWidth = 1; ctx.beginPath();
  for (let y = y0, r = 0; y < y1; y += bh, r++) {
    ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5);
    for (let x = (r % 2) * bw / 2; x < W; x += bw) { ctx.moveTo(x + 0.5, y); ctx.lineTo(x + 0.5, Math.min(y + bh, y1)); }
  }
  ctx.stroke(); ctx.globalAlpha = 1;
}
const battlement = (ctx, x0, x1, top, col, mw = 20, mh = 12) => { ctx.fillStyle = col; for (let x = x0; x < x1; x += mw * 2) ctx.fillRect(x, top - mh, mw, mh); };
function column(ctx, x, top, bot, w, col = C.stone) {
  ctx.fillStyle = col; ctx.fillRect(x - w / 2, top, w, bot - top);
  ctx.fillStyle = C.lite; ctx.fillRect(x - w / 2, top, w * 0.26, bot - top);
  ctx.fillStyle = C.night; ctx.fillRect(x + w * 0.3, top, w * 0.2, bot - top);
  ctx.fillStyle = C.pale; ctx.fillRect(x - w * 0.78, top, w * 1.56, 8); ctx.fillRect(x - w * 0.78, bot - 8, w * 1.56, 8);
}
function lancet(ctx, x, y, w, h, cols, frame = C.lite) { // 尖拱彩窗
  arch(ctx, x, y, w, h); ctx.fillStyle = frame; ctx.fill();
  ctx.save(); arch(ctx, x, y - 6, w - 10, h - 14); ctx.clip();
  ctx.fillStyle = C.night; ctx.fillRect(x - w, y - h, w * 2, h);
  const gw = (w - 10) / cols.length;
  cols.forEach((c, i) => { ctx.fillStyle = c; ctx.globalAlpha = 0.85; ctx.fillRect(x - (w - 10) / 2 + i * gw, y - h, gw * 0.55, h); });
  ctx.globalAlpha = 1; ctx.fillStyle = frame; ctx.fillRect(x - 1.5, y - h, 3, h);
  for (let j = 1; j < 4; j++) ctx.fillRect(x - w / 2, y - (h * j) / 4, w, 2.5);
  ctx.restore();
}
function rose(ctx, x, y, r, cols, broken) { // 玫瑰花窗，broken 留缺损扇面
  glow(ctx, x, y, r * 2.2, '107,75,158', 0.2);
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
  ctx.fillStyle = C.night; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  for (let i = 0; i < 12; i++) {
    if (broken && [2, 3, 8].includes(i)) continue;
    ctx.fillStyle = cols[i % cols.length]; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, i * TAU / 12, (i + 1) * TAU / 12); ctx.fill();
  }
  ctx.globalAlpha = 1; ctx.strokeStyle = C.lite; ctx.lineWidth = 3;
  for (const rr of [0.94, 0.38]) { ctx.beginPath(); ctx.arc(x, y, r * rr, 0, TAU); ctx.stroke(); }
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.38, y + Math.sin(a) * r * 0.38); ctx.lineTo(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94); ctx.stroke();
  }
  ctx.restore(); ctx.strokeStyle = C.pale; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(x, y, r * 0.12, 0, TAU); ctx.fill();
}
function tiles(ctx, grout, a, b, tw0 = 60, checker = false) { // 前景地砖：三行透视
  ctx.fillStyle = grout; ctx.fillRect(0, GY, W, H - GY);
  const ys = [GY, GY + 22, GY + 52, GY + 90];
  for (let r = 0; r < 3; r++) {
    const y0 = ys[r], y1 = ys[r + 1], tw = tw0 * (0.7 + r * 0.5), off = (r % 2) * tw * 0.5;
    for (let x = -tw + off, k = 0; x < W + tw; x += tw, k++) {
      ctx.fillStyle = checker ? ((k + r) % 2 ? a : b) : (hsh(k * 31 + r * 7, 5) > 0.5 ? a : b); ctx.fillRect(x + 2, y0 + 2, tw - 4, y1 - y0 - 4);
    }
  }
  ctx.fillStyle = 'rgba(234,239,248,0.16)'; ctx.fillRect(0, GY, W, 2);
}
function dots(ctx, t, n, seed, col, o = {}) { // 星辰/漂浮粒子：drift 横漂，rise 自地面升起
  ctx.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const sp = o.drift ? 0.1 + hsh(i, seed + 3) * 0.3 : 0, ph = hsh(i, seed + 5) * TAU;
    const x = o.drift ? (hsh(i, seed) * (W + 80) + t * sp) % (W + 80) - 40 : hsh(i, seed) * W;
    const y = o.rise ? GY - 10 - ((hsh(i, seed + 1) * 400 + t * sp * 1.6) % 400) : (o.y0 ?? 0) + hsh(i, seed + 7) * (o.yMax ?? 440) + (o.drift ? Math.sin(t * 0.03 + ph) * 12 : 0);
    ctx.globalAlpha = (o.a ?? 1) * (0.3 + 0.7 * hsh(i, seed + 29)) * (0.6 + 0.4 * Math.sin(t * 0.05 + ph));
    ctx.beginPath(); ctx.arc(x, y, 0.5 + hsh(i, seed + 13) * 1.2, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function moon(ctx, x, y, r, cutCol) { // cutCol 非空画新月
  glow(ctx, x, y, r * 3.4, '234,239,248', 0.3);
  ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(100,120,159,0.35)';
  for (const [dx, dy, dr] of [[-0.3, -0.15, 0.2], [0.3, 0.3, 0.13], [0.15, -0.45, 0.1]]) { ctx.beginPath(); ctx.arc(x + dx * r, y + dy * r, dr * r, 0, TAU); ctx.fill(); }
  if (cutCol) { ctx.fillStyle = cutCol; ctx.beginPath(); ctx.arc(x + r * 0.5, y - r * 0.25, r * 0.9, 0, TAU); ctx.fill(); }
}
function vignette(ctx) {
  ctx.fillStyle = vgrad(ctx, GY - 40, H, [[0, 'rgba(7,10,20,0)'], [1, 'rgba(7,10,20,0.7)']]); ctx.fillRect(0, GY - 40, W, H - GY + 40);
  const g = ctx.createRadialGradient(W / 2, H / 2, 220, W / 2, H / 2, 640);
  g.addColorStop(0, 'rgba(7,10,20,0)'); g.addColorStop(1, 'rgba(7,10,20,0.5)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
// ---------- 道具 ----------
function tree(ctx, x, base, h, col) { // 枯树
  ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(3, h * 0.08);
  ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(x + h * 0.05, base - h); ctx.stroke(); ctx.lineWidth = Math.max(2, h * 0.04);
  for (const [dx, dy, ex, ey] of [[0.05, -0.55, -0.4, -0.9], [0.05, -0.7, 0.45, -1.05], [0.03, -0.4, 0.3, -0.65]]) {
    ctx.beginPath(); ctx.moveTo(x + dx * h, base + dy * h); ctx.lineTo(x + ex * h, base + ey * h); ctx.stroke();
  }
}
function tomb(ctx, x, base, w, h, col, kind = 0) { // 墓碑，kind 1 为十字
  ctx.fillStyle = col;
  if (kind === 1) { ctx.fillRect(x - 3.5, base - h, 7, h); ctx.fillRect(x - h * 0.22, base - h * 0.78, h * 0.44, 6); return; }
  ctx.beginPath(); ctx.moveTo(x - w / 2, base); ctx.lineTo(x - w / 2, base - h + w / 2);
  ctx.arc(x, base - h + w / 2, w / 2, Math.PI, 0); ctx.lineTo(x + w / 2, base); ctx.closePath(); ctx.fill();
}
function key(ctx, x, y, s, ang, col) { // 钥匙纪念碑
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineWidth = s * 0.16;
  ctx.beginPath(); ctx.arc(0, -s * 0.9, s * 0.3, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -s * 0.6); ctx.lineTo(0, s * 0.6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, s * 0.6); ctx.lineTo(s * 0.3, s * 0.6); ctx.moveTo(0, s * 0.36); ctx.lineTo(s * 0.2, s * 0.36); ctx.stroke(); ctx.restore();
}
function bell(ctx, x, y, s) {
  poly(ctx, [[x - s, y + s * 1.6], [x - s * 0.9, y + s * 0.3], [x - s * 0.4, y], [x + s * 0.4, y], [x + s * 0.9, y + s * 0.3], [x + s, y + s * 1.6]], C.gold);
  ctx.fillStyle = C.night; ctx.beginPath(); ctx.arc(x, y + s * 1.75, s * 0.22, 0, TAU); ctx.fill();
}
function candle(ctx, x, base) {
  glow(ctx, x, base - 24, 44, '215,169,76', 0.4); ctx.fillStyle = C.pale; ctx.fillRect(x - 3, base - 16, 6, 16);
  poly(ctx, [[x - 3.5, base - 16], [x, base - 28], [x + 3.5, base - 16]], C.gold);
}
function brokenSword(ctx, x, base) { // 断剑纪念碑
  poly(ctx, [[x - 44, base], [x - 30, base - 26], [x + 30, base - 26], [x + 44, base]], C.lite);
  poly(ctx, [[x - 7, base - 26], [x - 6, base - 120], [x - 2, base - 136], [x + 3, base - 118], [x + 7, base - 26]], C.pale);
  ctx.fillStyle = C.gold; ctx.fillRect(x - 24, base - 30, 48, 7); ctx.fillRect(x - 4, base - 24, 8, 22); ctx.beginPath(); ctx.arc(x, base + 1, 5, 0, TAU); ctx.fill();
  poly(ctx, [[x + 34, base], [x + 40, base - 12], [x + 66, base - 2], [x + 62, base]], C.pale);
}
// ---------- 六个房间 ----------
function r0(ctx, t) { // 外墙：月下城郭
  sky(ctx, C.night, C.deep, C.mid); dots(ctx, t, 60, 1, C.white, { yMax: 380 }); moon(ctx, 770, 120, 44);
  poly(ctx, [[0, 360], [120, 300], [230, 340], [400, 270], [560, 330], [700, 290], [960, 350], [960, GY], [0, GY]], C.wall);
  spire(ctx, 420, 36, 200, 330, C.wall); spire(ctx, 470, 22, 225, 330, C.wall); spire(ctx, 150, 18, 250, 340, C.wall); fog(ctx, 330, 60, 0.18);
  ctx.fillStyle = C.stone; ctx.fillRect(0, 320, W, GY - 320); battlement(ctx, 0, W, 320, C.stone); bricks(ctx, 320, GY, 80, 26, C.night, 0.5);
  spire(ctx, 120, 90, 160, GY, C.mid); spire(ctx, 840, 90, 160, GY, C.mid); ctx.fillStyle = C.night;
  for (const x of [120, 840]) ctx.fillRect(x - 3, 290, 6, 30);
  for (const x of [300, 480, 660]) ctx.fillRect(x - 3, 370, 6, 22);
  poly(ctx, [[0, GY], [0, 418], [60, 404], [140, 426], [220, 410], [300, 430], [330, GY]], C.deep);
  poly(ctx, [[620, GY], [660, 428], [760, 404], [860, 420], [960, 398], [960, GY]], C.deep);
  tiles(ctx, C.night, C.stone, '#182238'); dots(ctx, t, 24, 11, C.white, { drift: true });
}
function r1(ctx, t) { // 钥匙墓园：新月枯树
  sky(ctx, C.night, '#101426', C.mid); dots(ctx, t, 45, 21, C.white, { yMax: 360, a: 0.8 }); moon(ctx, 190, 110, 38, C.night);
  poly(ctx, [[0, 330], [200, 300], [420, 335], [640, 295], [960, 340], [960, GY], [0, GY]], '#182338');
  tree(ctx, 80, 330, 70, C.wall); tree(ctx, 620, 318, 90, C.wall); tree(ctx, 910, 325, 60, C.wall); fog(ctx, 320, 70, 0.2);
  ctx.fillStyle = C.deep; ctx.fillRect(0, 395, W, GY - 395); ctx.fillStyle = C.stone;
  for (let x = 0; x <= W; x += 36) { ctx.fillRect(x - 2, 340, 4, 55); poly(ctx, [[x - 4, 340], [x, 332], [x + 4, 340]], C.stone); }
  ctx.fillRect(0, 356, W, 3); ctx.fillRect(0, 378, W, 3);
  for (const [x, w, h] of [[60, 34, 50], [250, 30, 44], [430, 36, 56], [700, 30, 46], [880, 34, 50]]) tomb(ctx, x, 402, w, h, C.stone);
  tomb(ctx, 560, 402, 0, 44, C.stone, 1); key(ctx, 330, 426, 56, -0.35, C.lite);
  tomb(ctx, 150, 440, 50, 70, C.mid); tomb(ctx, 790, 440, 0, 66, C.mid, 1);
  ctx.save(); ctx.translate(600, 440); ctx.rotate(1.35); tomb(ctx, 0, 0, 56, 22, C.mid); ctx.restore(); fog(ctx, 400, 50, 0.22);
  tiles(ctx, '#0a1420', C.stone, '#16283a', 56); dots(ctx, t, 22, 31, C.mist, { drift: true });
}
function r2(ctx, t) { // 回廊：拱廊月光
  ctx.fillStyle = C.wall; ctx.fillRect(0, 0, W, GY); bricks(ctx, 150, GY, 64, 24, C.night, 0.35);
  for (let i = 0; i < 5; i++) {
    const cx = 96 + i * 192;
    arch(ctx, cx, 418, 150, 300); ctx.fillStyle = vgrad(ctx, 120, 418, [[0, '#0b1324'], [1, C.mid]]); ctx.fill();
    ctx.save(); arch(ctx, cx, 418, 150, 300); ctx.clip(); dots(ctx, t, 10, 40 + i, C.white, { y0: 120, yMax: 290, a: 0.9 });
    if (i === 2) moon(ctx, 480, 240, 36);
    ctx.restore();
    arch(ctx, cx, 418, 150, 300); ctx.strokeStyle = C.lite; ctx.lineWidth = 3; ctx.stroke();
    poly(ctx, [[cx - 70, 418], [cx + 20, 418], [cx + 110, GY], [cx - 10, GY]], 'rgba(234,239,248,0.06)');
  }
  for (let i = 0; i <= 5; i++) column(ctx, i * 192, 150, 418, 26, C.stone);
  ctx.fillStyle = C.lite; ctx.fillRect(0, 148, W, 5);
  for (let i = 0; i < 5; i++) { glow(ctx, 96 + i * 192, 90, 70, '69,209,203', 0.12); lancet(ctx, 96 + i * 192, 134, 40, 92, [C.teal, C.gold, C.blood]); }
  tiles(ctx, C.night, C.stone, '#20304f', 48, true); dots(ctx, t, 20, 51, C.white, { drift: true });
}
function r3(ctx, t) { // 高塔：三高窗星空
  ctx.fillStyle = C.wall; ctx.fillRect(0, 0, W, GY); bricks(ctx, 0, GY, 72, 22, C.night, 0.35);
  ctx.strokeStyle = 'rgba(100,120,159,0.5)'; ctx.lineWidth = 5;
  for (const [x0, cx, cy] of [[0, 80, 60], [W, 880, 60], [150, 300, 110], [810, 660, 110]]) { ctx.beginPath(); ctx.moveTo(x0, GY); ctx.quadraticCurveTo(cx, cy, 480, 0); ctx.stroke(); }
  const win = (cx, y, w, h, hasMoon) => {
    glow(ctx, cx, y - h * 0.5, w * 1.3, '69,209,203', 0.12);
    arch(ctx, cx, y, w, h); ctx.fillStyle = C.lite; ctx.fill();
    ctx.save(); arch(ctx, cx, y - 6, w - 12, h - 16); ctx.clip();
    ctx.fillStyle = vgrad(ctx, y - h, y, [[0, C.night], [1, C.mid]]); ctx.fillRect(cx - w, y - h, w * 2, h);
    dots(ctx, t, 14, Math.round(cx), C.white, { y0: y - h + 10, yMax: h - 30 });
    if (hasMoon) moon(ctx, cx, y - h * 0.62, w * 0.3);
    ctx.restore();
    arch(ctx, cx, y - 6, w - 12, h - 16); ctx.strokeStyle = C.pale; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = C.pale; ctx.fillRect(cx - 1.5, y - h + 10, 3, h - 20);
    for (let j = 1; j < 4; j++) ctx.fillRect(cx - w / 2, y - (h * j) / 4, w, 2.5);
    ctx.fillStyle = C.lite; ctx.fillRect(cx - w / 2 - 8, y, w + 16, 8);
  };
  win(480, 440, 150, 380, true); win(220, 440, 100, 300, false); win(740, 440, 100, 300, false);
  for (const x of [90, 870]) { ctx.fillStyle = C.lite; ctx.fillRect(x - 3, 250, 6, 30); candle(ctx, x, 250); }
  tiles(ctx, C.night, C.stone, '#1e2c4a', 52); dots(ctx, t, 26, 61, C.gold, { drift: true });
}
function r4(ctx, t) { // 钟桥：悬索灯笼
  sky(ctx, '#090d1c', C.deep, C.mid); dots(ctx, t, 90, 71, C.white, { yMax: 400 }); moon(ctx, 480, 150, 62);
  poly(ctx, [[0, 360], [160, 290], [320, 350], [560, 310], [760, 340], [960, 280], [960, GY], [0, GY]], C.wall);
  spire(ctx, 140, 70, 120, 370, C.stone); spire(ctx, 830, 60, 150, 360, C.stone);
  arch(ctx, 140, 300, 36, 60); ctx.fillStyle = C.night; ctx.fill(); bell(ctx, 140, 268, 12);
  arch(ctx, 830, 310, 30, 50); ctx.fillStyle = C.night; ctx.fill(); bell(ctx, 830, 284, 10);
  const cy = x => { const u = x / W; return (1 - u) * (1 - u) * 180 + 2 * (1 - u) * u * 330 + u * u * 170; };
  ctx.strokeStyle = 'rgba(53,71,110,0.9)'; ctx.lineWidth = 1.5;
  for (let x = 80; x < W; x += 80) { ctx.beginPath(); ctx.moveTo(x, cy(x)); ctx.lineTo(x, GY); ctx.stroke(); }
  ctx.strokeStyle = C.stone; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 180); ctx.quadraticCurveTo(480, 330, 960, 170); ctx.stroke();
  for (const x of [300, 660]) {
    const y = cy(x) + 20;
    ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, cy(x)); ctx.lineTo(x, y - 12); ctx.stroke(); glow(ctx, x, y, 40, '215,169,76', 0.4);
    poly(ctx, [[x - 6, y - 6], [x, y - 12], [x + 6, y - 6]], C.pale); ctx.fillStyle = C.gold; ctx.fillRect(x - 4, y - 6, 8, 12);
  }
  fog(ctx, 390, 60, 0.25);
  tiles(ctx, C.night, C.stone, '#1b2740', 64); dots(ctx, t, 28, 81, C.white, { drift: true });
}
function r5(ctx, t) { // 断誓大厅：碎玫瑰窗与断剑
  ctx.fillStyle = '#141222'; ctx.fillRect(0, 0, W, GY); bricks(ctx, 0, GY, 80, 26, C.night, 0.3);
  rose(ctx, 480, 150, 96, [C.blood, C.gold, C.violet, C.teal], true);
  for (const x of [150, 330, 630, 810]) { glow(ctx, x, 310, 90, '215,169,76', 0.12); lancet(ctx, x, 420, 56, 220, [C.blood, C.gold, C.violet]); }
  column(ctx, 60, 0, GY, 60); column(ctx, 900, 0, GY, 60); column(ctx, 245, 60, GY, 40, C.mid); column(ctx, 715, 60, GY, 40, C.mid);
  for (const x of [245, 715]) poly(ctx, [[x - 20, 62], [x - 12, 44], [x - 4, 62], [x + 5, 38], [x + 12, 62], [x + 20, 50], [x + 20, 62]], C.mid);
  poly(ctx, [[380, GY], [400, 436], [430, 442], [470, 430], [520, 440], [560, 434], [600, GY]], C.mid);
  brokenSword(ctx, 480, 432); candle(ctx, 300, 434); candle(ctx, 660, 434);
  tiles(ctx, C.night, '#1c1a2c', '#26223a', 64);
  ctx.strokeStyle = 'rgba(215,169,76,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(480, 488, 150, 26, 0, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(480, 488, 90, 15, 0, 0, TAU); ctx.stroke();
  dots(ctx, t, 30, 91, C.gold, { drift: true, rise: true });
}
// 六个矢量场景按名字取（data/rooms.json 的 scene 字段），无图降级时按房间选景。
const ROOMS = { walls: r0, grave: r1, cloister: r2, tower: r3, bridge: r4, hall: r5 };
// 区域色调：同一场景在墓穴里偏青、钟楼里偏冷、书库里偏金（只加一层薄色，不改画法）。
const TINT = {
  crypt: 'rgba(28,86,96,0.16)', belfry: 'rgba(38,52,120,0.16)',
  library: 'rgba(150,116,42,0.12)', church: 'rgba(0,0,0,0)'
};
export function scenePainters() { return Object.keys(ROOMS); }
export function drawScenery(ctx, w) {
  ctx.save();
  const t = (w && w.tick) || 0;
  const id = (w && w.room) | 0;
  const paint = ROOMS[scenes[id]] || r0;
  paint(ctx, t);
  const tint = TINT[regions[id]];
  if (tint && tint !== 'rgba(0,0,0,0)') { ctx.fillStyle = tint; ctx.fillRect(0, 0, W, GY); }
  vignette(ctx);
  ctx.restore();
}
