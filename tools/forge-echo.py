"""深渊回响 · 原创音效库合成器（仅标准库）。项目根执行：python3 tools/forge-echo.py
输出 assets/resonance/*.wav，mono / 22050Hz / 16bit PCM，随机种子固定可完全重复。
LOW 加厚低频，TAIL 拉长余响，DYN 提高压缩，三个全局值给整套音效统一调色。"""
import math, os, random, struct, wave

SR, LOOP = 22050, 8.0
OUT = os.path.join('assets', 'resonance')
LOW, TAIL, DYN = 1.0, 1.0, 1.0
D4, F4, A4, TAU = 293.66, 349.23, 440.0, 2 * math.pi
BELL = ((0.5, .5, 1.), (1., .85, .7), (1.19, .4, .5), (1.5, .3, .4), (2., .2, .28), (2.74, .12, .2))

def n_of(dur): return int(round(dur * SR))
def silence(dur): return [0.0] * n_of(dur)
def qf(freq): return round(freq * LOOP) / LOOP  # 循环内取整周期，循环点相位连续

def add(dst, src, at=0.0, gain=1.0):
    i0 = n_of(at)
    for i, v in enumerate(src):
        j = i0 + i
        if 0 <= j < len(dst):
            dst[j] += v * gain

def sine(freq, dur, amp=1.0):
    w = TAU * freq / SR
    return [amp * math.sin(w * i) for i in range(n_of(dur))]

def sweep(f0, f1, dur, amp=1.0):  # 指数滑音
    out, ph = [0.0] * n_of(dur), 0.0
    for i in range(len(out)):
        ph += TAU * f0 * (f1 / f0) ** (i / max(1, len(out) - 1)) / SR
        out[i] = amp * math.sin(ph)
    return out

def noise(dur, rng): return [rng.uniform(-1, 1) for _ in range(n_of(dur))]

def decay(src, tau):
    k = 1.0 / (tau * SR)
    return [v * math.exp(-k * i) for i, v in enumerate(src)]

def env(src, attack=0.005, release=0.08):
    n = len(src)
    na, nr = max(1, n_of(attack)), max(1, n_of(release))
    for i in range(min(na, n)): src[i] *= i / na
    for i in range(min(nr, n)): src[n - 1 - i] *= i / nr
    return src

def lp(src, cutoff):
    a, y, out = 1.0 - math.exp(-TAU * cutoff / SR), 0.0, []
    for x in src:
        y += a * (x - y)
        out.append(y)
    return out

def hp(src, cutoff): return [x - y for x, y in zip(src, lp(src, cutoff))]
def lowshelf(src, gain, cutoff=240.0): return [v + l * gain for v, l in zip(src, lp(src, cutoff))]

def band(src, f0, q=4.0, f1=None):  # 给 f1 则中心频率指数扫频
    out, y1, y2, n = [], 0.0, 0.0, len(src)
    for i, x in enumerate(src):
        f = f0 if f1 is None else f0 * (f1 / f0) ** (i / max(1, n - 1))
        w = TAU * f / SR
        r = math.exp(-w / (2 * q))
        y = (1 - r) * x + 2 * r * math.cos(w) * y1 - r * r * y2
        y2, y1 = y1, y
        out.append(y)
    return out

def reverb(src, tail=1.2, damp=2600.0, mix=0.35):  # 回授内低通 = 水底闷响
    out, a = src[:], 1.0 - math.exp(-TAU * damp / SR)
    for delay in (0.0297, 0.0371, 0.0411, 0.0437):
        d, ring, k, y = n_of(delay), [0.0] * n_of(delay), 0, 0.0
        g = 10.0 ** (-3.0 * delay / max(tail, 0.08))
        for i, x in enumerate(src):
            v = ring[k]
            y += a * (v - y)
            ring[k] = x + y * g
            out[i] += v * mix * 0.25
            k = (k + 1) % d
    for delay in (0.005, 0.0017):  # 全通扩散，消掉梳状金属感
        d, ring, k = n_of(delay), [0.0] * n_of(delay), 0
        for i in range(len(out)):
            v, x = ring[k], out[i]
            ring[k] = x + v * 0.62
            out[i] = v - x * 0.62
            k = (k + 1) % d
    return out

def wobble(src, rate=0.6, depth=70.0):  # 水下音高摇晃
    return [src[max(0, i - int(depth * (0.5 + 0.5 * math.sin(TAU * rate * i / SR))))] for i in range(len(src))]

def drive(src, amount=1.0, peak=0.9):  # 软饱和后归一，amount 越大动态越扁
    k, p = max(0.35, amount), max(1e-6, max(abs(v) for v in src))
    g = peak / math.tanh(k)
    return [math.tanh(v / p * k) * g for v in src]

def loopify(src):  # 余音与开头做互补淡化，避免循环内的电平跳变
    n = n_of(LOOP)
    out = src[:n]
    tail = src[n:]
    for i, v in enumerate(tail):
        blend = 0.5 - 0.5 * math.cos(math.pi * i / max(1, len(tail) - 1))
        out[i] = (1 - blend) * v + blend * out[i]
    return out

def save(name, src, loop=False):
    src = loopify(src) if loop else env(src, 0.005, min(0.4, 0.12 * len(src) / SR))
    scale = 0.88 / (max(abs(v) for v in src) or 1.0)
    frames = bytearray()
    for v in src: frames += struct.pack('<h', int(max(-1.0, min(1.0, v * scale)) * 32767))
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(bytes(frames))
    print('assets/resonance/%s.wav %.2fs%s' % (name, len(src) / SR, ' loop' if loop else ''))

def bell(freq, low=0.45, tail=1.8, dyn=0.8):  # 风铃铜钟
    rng, out = random.Random(int(freq * 7)), silence(2.6)
    for ratio, amp, d in BELL:
        add(out, decay(sine(freq * ratio, 2.6, amp), d * 1.45))
    add(out, decay(band(noise(0.08, rng), freq * 4.2, 2.5), 0.018), 0, 0.5)
    out = reverb(out, tail * TAIL, 2400.0, 0.5)
    out = lowshelf(lp(wobble(out), 4500.0), low * LOW)
    return drive(out, dyn * DYN)

def wrong():  # 高→低→中，顺序错位且轻柔失谐
    rng, out = random.Random(404), silence(1.5)
    for i, f in enumerate((A4 * 1.035, D4 * 0.965, F4 * 1.06)):
        hit = silence(1.0)
        add(hit, decay(sine(f, 1.0, 0.7), 0.15))
        add(hit, decay(sine(f * 2.02, 1.0, 0.22), 0.07))
        add(hit, decay(band(noise(0.05, rng), f * 3, 2.0), 0.012), 0, 0.35)
        add(out, env(hit, 0.004, 0.3), i * 0.27)
    out = reverb(lp(out, 1700.0), TAIL, 1500.0, 0.4)
    return drive(lowshelf(out, 0.3 * LOW), 0.7 * DYN)

def archive():  # 翻页 + 天使和弦
    rng, out = random.Random(66), silence(2.4)
    page = band(noise(0.5, rng), 900.0, 1.6, 3200.0)
    page = [v * math.sin(math.pi * i / (len(page) - 1)) ** 1.4 * (1 + 0.35 * math.sin(TAU * 13 * i / SR)) for i, v in enumerate(page)]
    add(out, page, 0.02, 0.55)
    add(out, decay(band(noise(0.16, rng), 3800.0, 2.2), 0.05), 0.34, 0.28)
    chord = silence(2.2)
    for f, amp in ((D4, .42), (A4, .36), (587.33, .3), (739.99, .24), (880.0, .13)):
        for det in (0.997, 1.003): add(chord, sine(f * det, 2.2, amp * 0.5))
    add(out, lp(env(chord, 0.45, 1.1), 5200.0), 0.22, 0.75)
    out = reverb(out, 1.6 * TAIL, 3200.0, 0.35)
    return drive(lowshelf(out, 0.35 * LOW), 0.7 * DYN)

def winch():  # 棘轮 + 落锁
    rng, out = random.Random(88), silence(1.3)
    for i in range(10):
        t = 0.05 * i * (1 - 0.012 * i)
        add(out, decay(band(noise(0.035, rng), 1500.0 + 70 * i, 5.0), 0.007), t, 0.5)
        add(out, decay(sine(180.0 + 12 * i, 0.05, 0.25), 0.01), t, 0.5)
    for f, amp, tau in ((58.0, .95, .11), (880.0, .35, .13), (1318.0, .2, .09)):
        add(out, decay(sine(f, 0.7, amp), tau), 0.6)
    add(out, decay(hp(noise(0.14, rng), 2200.0), 0.03), 0.6, 0.45)
    out = reverb(out, 0.5 * TAIL, 3400.0, 0.22)
    return drive(lowshelf(out, 0.7 * LOW), 1.2 * DYN)

def ward():  # 嗡鸣上扬 → 碎裂 → 残屑
    rng, out = random.Random(120), silence(1.15)
    glow = sweep(240.0, 560.0, 0.34, 0.5)
    add(out, [v * (0.5 + 0.5 * math.sin(TAU * 9 * i / SR)) * i / len(glow) for i, v in enumerate(glow)], 0, 0.5)
    add(out, decay(hp(noise(0.2, rng), 1800.0), 0.045), 0.34, 0.7)
    add(out, decay(sine(72.0, 0.4), 0.07), 0.34, 0.8)
    for f in (1174.7, 1567.98, 2093.0, 2637.0, 3136.0):
        add(out, decay(sine(f, 0.6, 0.26), 0.09), 0.34 + rng.uniform(0, 0.05))
    for _ in range(9): add(out, decay(sine(rng.uniform(1800, 5200), 0.2, 0.16), 0.03), rng.uniform(0.4, 0.95))
    out = reverb(out, TAIL, 4200.0, 0.3)
    return drive(lowshelf(out, 0.45 * LOW), 1.1 * DYN)

def whoosh(dur, f0, f1, q, arc, seed):  # 武器破风主体：扫频噪声 × 弧线包络
    body = band(noise(dur, random.Random(seed)), f0, q, f1)
    return [v * max(0,math.sin(math.pi * i / (len(body) - 1))) ** arc for i, v in enumerate(body)]

def knife():  # 快刀破风
    rng, out = random.Random(201), silence(0.34)
    add(out, whoosh(0.3, 700.0, 6200.0, 4.5, 0.8, 200), 0, 0.9)
    add(out, decay(hp(noise(0.05, rng), 4000.0), 0.012), 0.16, 0.5)
    out = reverb(out, 0.35 * TAIL, 5000.0, 0.18)
    return drive(lowshelf(out, 0.2 * LOW), 1.3 * DYN)

def claymore():  # 重剑厚重劈砍：闷风 + 低频砸落 + 剑身余震
    rng, out = random.Random(401), silence(0.9)
    add(out, lp(whoosh(0.5, 160.0, 1100.0, 2.2, 0.7, 400), 2200.0), 0, 0.8)
    add(out, decay(sine(54.0, 0.6), 0.13), 0.42)
    add(out, decay(band(noise(0.18, rng), 2600.0, 1.6), 0.035), 0.42, 0.6)
    for f in (196.0, 392.0, 523.25): add(out, decay(sine(f, 0.45, 0.22), 0.16), 0.44)
    out = reverb(out, 0.7 * TAIL, 2600.0, 0.28)
    return drive(lowshelf(out, 0.8 * LOW), 1.5 * DYN)

def lance():  # 长枪突刺：细而尖
    rng, out = random.Random(301), silence(0.42)
    add(out, whoosh(0.26, 1600.0, 7600.0, 6.0, 1.1, 300), 0, 0.85)
    add(out, decay(sine(2349.3, 0.2, 0.2), 0.03), 0.2)
    add(out, decay(hp(noise(0.03, rng), 5000.0), 0.006), 0.2, 0.6)
    out = reverb(out, 0.3 * TAIL, 5000.0, 0.15)
    return drive(lowshelf(out, 0.18 * LOW), 1.4 * DYN)

def water():  # 8s 水窖：低鸣 + 滴水 + 涟漪
    rng, dur = random.Random(501), LOOP + 1.6
    out = silence(dur)
    for i, v in enumerate(lp(noise(dur, rng), 140.0)):
        out[i] += v * (0.6 + 0.4 * math.sin(TAU * qf(0.25) * i / SR)) * 0.5
    add(out, lp(sine(qf(58.0), dur), 200.0), 0, 0.12)
    for _ in range(11):
        t, f = rng.uniform(0.05, LOOP + 0.4), rng.uniform(900.0, 1700.0)
        add(out, decay(sweep(f, f * 0.32, 0.07), 0.035), t, rng.uniform(0.16, 0.34))
        add(out, decay(sine(f * 0.62, 0.4), 0.09), t + 0.05, 0.05)
    out = reverb(out, 1.6 * TAIL, 2000.0, 0.4)
    return drive(lowshelf(out, 0.4 * LOW), 0.6 * DYN)

def paper():  # 8s 书库：风与纸页
    rng, dur = random.Random(601), LOOP + 1.2
    wind, gust = lp(noise(dur, rng), 420.0), hp(lp(noise(dur, rng), 900.0), 300.0)
    out = [0.0] * n_of(dur)
    for i in range(len(out)):
        s = 0.55 + 0.45 * math.sin(TAU * qf(0.125) * i / SR + 0.7)
        out[i] += wind[i] * s * 0.7 + gust[i] * s * 0.12
    for _ in range(9):
        add(out, env(band(noise(rng.uniform(0.18, 0.34), rng), rng.uniform(1800, 3600), 1.8), 0.03, 0.12),
            rng.uniform(0, LOOP), rng.uniform(0.10, 0.20))
    out = reverb(out, 1.1 * TAIL, 2400.0, 0.25)
    return drive(lowshelf(out, 0.3 * LOW), 0.6 * DYN)

def choir():  # 8s 教堂人声：共振峰元音 + 颤音 + 气声
    rng, dur = random.Random(701), LOOP + 1.6
    n, out = n_of(dur), [0.0] * n_of(dur)
    for f, amp in ((146.83, .5), (220.0, .4), (293.66, .32), (349.23, .26), (440.0, .18)):
        f, vib = qf(f), qf(4.6 + rng.uniform(-0.4, 0.4))
        mod = [math.sin(TAU * vib * i / SR) for i in range(n)]
        for h in range(1, 7):
            fh = f * h
            form = 0.35 + math.exp(-((fh - 700.0) / 420.0) ** 2) + 0.7 * math.exp(-((fh - 1150.0) / 500.0) ** 2)
            a, d, w = amp * form / h ** 0.6, 0.0035 * h, TAU * fh / SR
            out = [x + a * math.sin(w * i + d * m) for i, (x, m) in enumerate(zip(out, mod))]
    out = [v * (0.75 + 0.25 * math.sin(TAU * qf(0.125) * i / SR)) for i, v in enumerate(out)]
    out = [x + y * 0.035 for x, y in zip(lp(out, 3000.0), lp(noise(dur, rng), 2600.0))]
    out = reverb(out, 2.4 * TAIL, 2200.0, 0.45)
    return drive(lowshelf(out, 0.35 * LOW), 0.7 * DYN)

JOBS = (('low', lambda: bell(D4, 0.6, 2.0, 0.7)), ('mid', lambda: bell(F4, 0.45, 1.8, 0.8)),
        ('high', lambda: bell(A4, 0.3, 1.6, 0.9)), ('wrong', wrong), ('archive', archive),
        ('winch', winch), ('ward', ward), ('knife', knife), ('claymore', claymore), ('lance', lance),
        ('water', water), ('paper', paper), ('choir', choir))
LOOPS = ('water', 'paper', 'choir')

def main():
    os.makedirs(OUT, exist_ok=True)
    for name, build in JOBS:
        save(name, build(), name in LOOPS)

if __name__ == '__main__':
    main()
