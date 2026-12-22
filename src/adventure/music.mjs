// 冒险模式配乐：纯 Web Audio 程序化生成，无外部素材、无网络请求。
// 档名与房间的对应在 data/rooms.json 的 music 字段（route.tracks），这里只按档名查参数。
import {TRACKS} from './room-format.mjs'
import {tracks} from './route.mjs'
const HZ = (m) => 440 * 2 ** ((m - 69) / 12);
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
const VOICING = [0, 2, 4, 7];

// arp 每项为和弦音序号，-1 为休止；bass 为触发 16 分格；drums 为打击层强度。
// 键即 data/rooms.json 的 music 档名；0–7 八间的参数与旧版（按房号索引）完全一致。
export const bank = {
  outer:   { bpm: 72, scale: MINOR, root: 45, prog: [0, 5, 3, 4], bass: [0, 8], bell: 2, padAtk: 0.5, drums: 0,
    arp: [-1, 0, -1, -1, 1, -1, 0, -1, -1, 2, -1, -1, 1, -1, -1, -1] },
  graveyard:{ bpm: 78, scale: MINOR, root: 43, prog: [0, 3, 5, 4], bass: [0, 6, 8], bell: 2, padAtk: 0.45, drums: 0,
    arp: [0, -1, 1, -1, -1, 2, -1, 1, 0, -1, -1, 2, -1, 1, -1, -1] },
  cloister: { bpm: 84, scale: PHRYGIAN, root: 41, prog: [0, 1, 4, 0], bass: [0, 7, 8], bell: 1, padAtk: 0.4, drums: 0,
    arp: [-1, -1, 0, -1, 2, -1, -1, 1, -1, 0, -1, 2, -1, -1, 1, -1] },
  tower:   { bpm: 90, scale: MINOR, root: 45, prog: [0, 4, 5, 3], bass: [0, 4, 8, 12], bell: 1, padAtk: 0.35, drums: 0,
    arp: [0, -1, -1, 1, -1, 2, -1, -1, 3, -1, -1, 2, -1, 1, -1, -1] },
  bridge:  { bpm: 96, scale: PHRYGIAN, root: 43, prog: [0, 5, 1, 4], bass: [0, 4, 8, 12], bell: 1, padAtk: 0.3, drums: 0.3,
    arp: [0, 1, 2, 3, 2, 1, 0, -1, 1, 2, 3, 2, 1, -1, 0, -1] },
  boss:    { bpm: 138, scale: PHRYGIAN, root: 40, prog: [0, 1, 0, 4], bass: [0, 2, 4, 6, 8, 10, 12, 14], bell: 1, padAtk: 0.08, drums: 1,
    arp: [0, 0, 2, 0, 3, 0, 2, 0, 0, 0, 2, 0, 3, 2, 1, 0] },
  // 水窖与墓穴：高音区让给可敲的钟，鼓层留空。
  water:   { bpm: 60, scale: MINOR, root: 38, prog: [0, 5, 3, 0], bass: [0], bell: 0, padAtk: 1, drums: 0,
    arp: [-1,-1,-1,-1,-1,-1,0,-1,-1,-1,-1,-1,-1,-1,-1,-1] },
  archive: { bpm: 75, scale: MINOR, root: 50, prog: [0, 2, 5, 3], bass: [0,10], bell: 4, padAtk: .65, drums: 0,
    arp: [0,-1,-1,1,-1,-1,2,-1,3,-1,-1,-1,2,-1,1,-1] },
  // 存档房与圣龛：更慢、更长起音，只留一次高钟。
  chapel:  { bpm: 56, scale: MINOR, root: 50, prog: [0, 3, 5, 4], bass: [0], bell: 1, padAtk: 1.2, drums: 0,
    arp: [-1,-1,-1,-1,0,-1,-1,-1,-1,-1,-1,-1,2,-1,-1,-1] },
  relic:   { bpm: 64, scale: PHRYGIAN, root: 43, prog: [0, 1, 5, 4], bass: [0, 8], bell: 2, padAtk: .8, drums: 0,
    arp: [0,-1,-1,-1,1,-1,-1,-1,2,-1,-1,-1,1,-1,-1,-1] },
  crypt:   { bpm: 66, scale: PHRYGIAN, root: 38, prog: [0, 1, 0, 4], bass: [0, 8], bell: 2, padAtk: .9, drums: 0,
    arp: [-1,-1,0,-1,-1,-1,1,-1,-1,-1,0,-1,-1,2,-1,-1] },
  bossCrypt:{ bpm: 126, scale: PHRYGIAN, root: 38, prog: [0, 1, 4, 1], bass: [0,2,4,6,8,10,12,14], bell: 1, padAtk: .1, drums: .85,
    arp: [0,0,-1,0,2,0,-1,1,0,0,3,0,2,0,1,0] },
  belfry:  { bpm: 88, scale: MINOR, root: 41, prog: [0, 4, 1, 5], bass: [0, 6, 8, 12], bell: 1, padAtk: .45, drums: .15,
    arp: [0,-1,2,-1,1,-1,3,-1,2,-1,1,-1,0,-1,-1,-1] },
  bossBelfry:{ bpm: 132, scale: PHRYGIAN, root: 41, prog: [0, 5, 1, 4], bass: [0,2,4,6,8,10,12,14], bell: 1, padAtk: .09, drums: .95,
    arp: [0,2,0,3,0,2,0,1,0,2,0,3,2,1,0,-1] },
  stacks:  { bpm: 70, scale: MINOR, root: 47, prog: [0, 2, 5, 3], bass: [0, 10], bell: 4, padAtk: .7, drums: 0,
    arp: [0,-1,-1,1,-1,-1,2,-1,3,-1,-1,-1,2,-1,1,-1] },
};

export function createMusic() {
  let ctx = null, master = null, noiseBuf = null;
  let timer = 0, step = 0, nextTime = 0, track = TRACKS[0], muted = false, running = false;

  const deg = (scale, d) => {
    const n = scale.length;
    return scale[((d % n) + n) % n] + 12 * Math.floor(d / n);
  };

  function env(t, peak, attack, decay) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(master);
    return g;
  }

  function osc(type, f, g, t, end) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.connect(g);
    o.start(t);
    o.stop(end);
    return o;
  }

  function piano(m, t, dur, vol) {
    const f = HZ(m);
    const g = env(t, vol, 0.006, dur);
    osc('triangle', f, g, t, t + dur + 0.05);
    const g2 = ctx.createGain();
    g2.gain.value = 0.3;
    g2.connect(g);
    osc('sine', f * 2, g2, t, t + dur + 0.05);
  }

  function bell(m, t, vol) {
    const f = HZ(m);
    const g = env(t, vol, 0.004, 2.6);
    osc('sine', f, g, t, t + 2.8);
    const g2 = ctx.createGain();
    g2.gain.value = 0.35;
    g2.connect(g);
    osc('sine', f * 2.76, g2, t, t + 1.2);
  }

  function bass(m, t, dur, vol) {
    const f = HZ(m);
    const g = env(t, vol, 0.01, dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    lp.connect(g);
    osc('triangle', f, lp, t, t + dur + 0.05);
    osc('sine', f / 2, lp, t, t + dur + 0.05);
  }

  function pad(midis, t, dur, atk, vol) {
    for (const m of midis) {
      const f = HZ(m);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol / midis.length, t + atk);
      g.gain.setValueAtTime(vol / midis.length, t + dur - 0.2);
      g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.3);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      lp.connect(g);
      g.connect(master);
      osc('sawtooth', f * 0.997, lp, t, t + dur + 0.35);
      osc('sawtooth', f * 1.003, lp, t, t + dur + 0.35);
    }
  }

  function noise(t, dur, vol, type, freq) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = type;
    bp.frequency.value = freq;
    bp.connect(env(t, vol, 0.002, dur));
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  function kick(t, vol) {
    const g = env(t, vol, 0.004, 0.16);
    const o = osc('sine', 150, g, t, t + 0.25);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
  }

  function scheduleStep(s, t) {
    const r = bank[track];
    const i = s % 16;
    const bar = (s / 16) | 0;
    const spb = 60 / r.bpm / 4;
    const d = r.prog[bar % r.prog.length];
    const tone = (k) => r.root + deg(r.scale, d + VOICING[k & 3] + (k >> 2) * 7);
    if (r.arp[i] >= 0) piano(tone(r.arp[i]) + 12, t, spb * 3, 0.15);
    if (r.bass.includes(i)) bass(tone(0) - 12, t, spb * (r.drums ? 1.8 : 3.4), 0.2);
    if (i === 0) {
      pad([tone(0) + 12, tone(1) + 12, tone(2) + 12], t, spb * 16, r.padAtk, r.drums ? 0.04 : 0.055);
      if (r.bell && bar % r.bell === 0) bell(tone(3) + 24, t, 0.055);
    }
    if (r.drums) {
      if (i % 4 === 0) kick(t, 0.24 * r.drums);
      if (i % 8 === 4) noise(t, 0.12, 0.09 * r.drums, 'bandpass', 1900);
      if (i % 2 === 1) noise(t, 0.03, 0.028 * r.drums, 'highpass', 7000);
    }
  }

  function tick() {
    while (nextTime < ctx.currentTime + 0.12) {
      scheduleStep(step, nextTime);
      nextTime += 60 / bank[track].bpm / 4;
      step = (step + 1) % 64;
    }
  }

  return {
    start() {
      if (running) return;
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 6;
      master = ctx.createGain();
      master.gain.value = muted ? 0.0001 : 0.4;
      master.connect(comp);
      comp.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      step = 0;
      nextTime = ctx.currentTime + 0.08;
      running = true;
      if (ctx.state === 'suspended') ctx.resume();
      timer = setInterval(tick, 25);
      tick();
    },
    // 房号 → data/rooms.json 的 music 档名；同名档不重置拍型（相邻房间共用一条配乐）。
    setRoom(r) {
      const name = tracks[r | 0];
      const n = bank[name] ? name : TRACKS[0];
      if (n === track) return;
      track = n;
      step = 0;
      if (running) nextTime = Math.max(nextTime, ctx.currentTime + 0.05);
    },
    mute(on) {
      muted = !!on;
      if (master) master.gain.setTargetAtTime(muted ? 0.0001 : 0.4, ctx.currentTime, 0.06);
    },
    stop() {
      if (!running) return;
      running = false;
      clearInterval(timer);
      timer = 0;
      master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
      const c = ctx;
      setTimeout(() => c.close().catch(() => {}), 350);
      ctx = null;
      master = null;
    },
  };
}
