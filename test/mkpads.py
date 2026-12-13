# Builds the eight built-in pad recordings: python3 -I mkpads.py <stereo-wav-dir> <out-dir>
import sys, wave, array, math, random
src, out = sys.argv[1], sys.argv[2]
SR = 44100; MARGIN = int(0.2 * SR)
def db(x): return 20 * math.log10(max(x, 1e-9))
def read(name):
    w = wave.open(f'{src}/{name}.wav'); assert w.getnchannels() == 2 and w.getframerate() == SR and w.getsampwidth() == 2
    a = array.array('h', w.readframes(w.getnframes()))
    return [x / 32768 for x in a[0::2]], [x / 32768 for x in a[1::2]]
def write(name, L, R):
    a = array.array('h', [0]) * (2 * len(L))
    for i in range(len(L)):
        a[2 * i] = int(max(-1, min(1, L[i])) * 32767); a[2 * i + 1] = int(max(-1, min(1, R[i])) * 32767)
    w = wave.open(f'{out}/{name}.wav', 'w'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(a.tobytes()); w.close()
def rms(L, R): return math.sqrt(sum(x * x for x in L) / len(L) / 2 + sum(x * x for x in R) / len(R) / 2)
def peak(L, R): return max(max(abs(x) for x in L), max(abs(x) for x in R))
def scale(L, R, g): return [x * g for x in L], [x * g for x in R]
def report(name, L, R, extra=''): print(f'{name:10s} {len(L)/SR:5.1f}s peak {db(peak(L,R)):6.1f} rms {db(rms(L,R)):6.1f} {extra}')

# One-shots: cut from a to b seconds, fade the ends, bring the peak to `pk` dB.
def shot(name, srcname, a, b, pk, fin=0.02, fout=2.0):
    L, R = read(srcname); i0, i1 = int(a * SR), min(len(L), int(b * SR)); L, R = L[i0:i1], R[i0:i1]
    n = len(L); nf, no = int(fin * SR), int(fout * SR)
    for ch in (L, R):
        for i in range(nf): ch[i] *= i / nf
        for i in range(no): ch[n - 1 - i] *= (i / no) ** 2
    L, R = scale(L, R, 10 ** (pk / 20) / peak(L, R)); write(name, L, R); report(name, L, R)

# Loops: a signal that repeats exactly every `n` samples, written out with a
# margin at each end, so the page can loop between the margins without a seam
# whatever the encoder adds at the start.
def loop(name, L, R, level):
    n = len(L); g = 10 ** (level / 20) / rms(L, R); L, R = scale(L, R, g)
    pk = peak(L, R)
    if pk > 0.9: L, R = scale(L, R, 0.9 / pk)
    ext = lambda ch: ch[n - MARGIN:] + ch + ch[:MARGIN]
    write(name, ext(L), ext(R)); report(name, L, R, f'loopAt [{MARGIN/SR}, {MARGIN/SR + n/SR}]')

def circ_lp(x, hz, passes=1):
    k = 1 - math.exp(-2 * math.pi * hz / SR)
    for _ in range(passes):
        y = 0.0
        for rnd in range(2):          # twice round, so the end runs into the start
            for i in range(len(x)):
                y += (x[i] - y) * k
                if rnd: x[i] = y
    return x
def circ_hp(x, hz):
    lo = circ_lp(list(x), hz); return [a - b for a, b in zip(x, lo)]

random.seed(7)
# 1 Record crackle: sparse small clicks, a few bigger pops, and a little surface noise.
n = 20 * SR
def crackle():
    x = [0.0] * n
    t = 0.0
    while True:
        t += random.expovariate(9)     # about nine a second
        if t >= 20: break
        big = random.random() < 0.06
        amp = (0.5 + random.random() * 0.5) if big else 0.04 + random.random() ** 3 * 0.25
        length = random.randint(40, 120) if big else random.randint(8, 40)
        p = int(t * SR); sign = random.choice((-1, 1))
        for j in range(length): x[(p + j) % n] += sign * amp * math.exp(-5 * j / length) * (1 if j < 3 else random.uniform(-1, 1))
    hiss = circ_hp(circ_lp([random.uniform(-1, 1) for _ in range(n)], 5000), 400)
    x = circ_lp(x, 6000)
    return [a + 0.012 * b for a, b in zip(x, hiss)]
c = crackle()
# nearly mono, as a record is: the right side is the left with its own surface noise
c2 = circ_lp([random.uniform(-1, 1) for _ in range(n)], 4000)
loop('crackle', c, [a + 0.004 * b for a, b in zip(c, c2)], -34)

# 2 Room air: low, soft noise whose level and colour move slowly.
n = 24 * SR
def air(seed):
    random.seed(seed)
    x = circ_hp(circ_lp([random.uniform(-1, 1) for _ in range(n)], 420, 2), 60)
    hi = circ_lp([random.uniform(-1, 1) for _ in range(n)], 1800, 2)
    ph = [random.uniform(0, 6.28) for _ in range(4)]
    o = []
    for i in range(n):
        u = 2 * math.pi * i / n
        m = 1 + 0.22 * math.sin(2 * u + ph[0]) + 0.15 * math.sin(3 * u + ph[1]) + 0.1 * math.sin(7 * u + ph[2])
        o.append(x[i] * m + hi[i] * 0.05 * (1 + math.sin(u + ph[3])))
    return o
loop('air', air(11), air(12), -30)

# 8 Metal shimmer: the steady part of a triangle roll, joined end to start.
L, R = read('Triangle6-Roll_v2_rr1_Sum'); a, b, F = int(1.5 * SR), int(18.5 * SR), int(2.5 * SR)
def join(ch):
    seg = ch[a:b]; body = seg[F:]; m = len(body)
    for i in range(F):
        w = i / F; body[m - F + i] = body[m - F + i] * math.cos(w * math.pi / 2) + seg[i] * math.sin(w * math.pi / 2)
    return body
loop('shimmer', join(L), join(R), -26)

shot('bowed', 'susCymb1-bow-1', 0, 15.5, -6, fin=0.05, fout=3)
shot('swell', 'susCymb1-cresc-Long_v1', 0, 16.5, -3, fin=0.05, fout=1)
shot('gong', 'gongHit_p', 0, 24, -6, fin=0.005, fout=8)
shot('scrape', 'gongscrape_mf', 0, 9.5, -6, fin=0.01, fout=3)
shot('rumble', 'bassdrum_rub3_v1', 0, 9.6, -6, fin=0.05, fout=1.5)
