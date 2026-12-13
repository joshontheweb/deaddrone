# Builds the library recordings for the sample pads from field recordings of
# BigSoundBank (CC0; the numbers are its sound numbers, see the readme):
#   python3 -I mklib.py <dir of 44.1 kHz stereo 16-bit WAVs named by number> <out-dir>
# then each WAV is encoded with: afconvert -f m4af -d aac -b 112000 x.wav x.m4a
import sys, wave, array, math
src, out = sys.argv[1], sys.argv[2]
SR = 44100; MARGIN = int(0.2 * SR)
def db(x): return 20 * math.log10(max(x, 1e-9))
def read(name, a, b):
    w = wave.open(f'{src}/{name}.wav'); assert w.getnchannels() == 2 and w.getframerate() == SR and w.getsampwidth() == 2
    w.setpos(int(a * SR)); x = array.array('h', w.readframes(int((b - a) * SR)))
    return [v / 32768 for v in x[0::2]], [v / 32768 for v in x[1::2]]
def write(name, L, R):
    a = array.array('h', [0]) * (2 * len(L))
    for i in range(len(L)):
        a[2 * i] = int(max(-1, min(1, L[i])) * 32767); a[2 * i + 1] = int(max(-1, min(1, R[i])) * 32767)
    w = wave.open(f'{out}/{name}.wav', 'w'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(a.tobytes()); w.close()
def rms(L, R): return math.sqrt(sum(x * x for x in L) / len(L) / 2 + sum(x * x for x in R) / len(R) / 2)
def peak(L, R): return max(max(abs(x) for x in L), max(abs(x) for x in R))
def scale(L, R, g): return [x * g for x in L], [x * g for x in R]
# Takes out what is below `hz`: wind on the microphone and handling.
def hp(x, hz):
    k = 1 - math.exp(-2 * math.pi * hz / SR); y = x[0]; o = []
    for v in x: y += (v - y) * k; o.append(v - y)
    return o

# One-shots: a to b seconds, the ends faded, the peak brought to `pk` dB.
def shot(name, srcname, a, b, pk, fin=0.02, fout=2.0):
    L, R = read(srcname, a, b); L, R = hp(L, 30), hp(R, 30)
    n = len(L); nf, no = int(fin * SR), int(fout * SR)
    for ch in (L, R):
        for i in range(nf): ch[i] *= i / nf
        for i in range(no): ch[n - 1 - i] *= (i / no) ** 2
    L, R = scale(L, R, 10 ** (pk / 20) / peak(L, R)); write(name, L, R)
    print(f'{name:10s} {n/SR:5.1f}s peak {db(peak(L,R)):6.1f} rms {db(rms(L,R)):6.1f}')

# Loops: a to b seconds, with the first `fade` seconds blended into the end so
# that it repeats exactly; written with a margin at each end, so the page can
# loop between the margins without a seam whatever the encoder adds.
# `level` is the loudness in dB (RMS), or the peak when `by` is 'peak'.
def loop(name, srcname, a, b, fade, level, by='rms', low=40, mix=True, soft=0):
    L, R = read(srcname, a, b); L, R = hp(L, low), hp(R, low); F = int(fade * SR)
    def join(ch):
        body = ch[F:]; m = len(body)
        for i in range(F):
            w = i / F
            # equal power for noise; a plain cut (mix off) for something that ticks
            body[m - F + i] = body[m - F + i] * math.cos(w * math.pi / 2) + ch[i] * math.sin(w * math.pi / 2) if mix else body[m - F + i]
        return body
    L, R = join(L), join(R); n = len(L)
    L, R = scale(L, R, 10 ** (level / 20) / (peak(L, R) if by == 'peak' else rms(L, R)))
    # `soft` rounds off what rises above it: the pops of a fire, far louder than the fire
    if soft: L, R = [soft * math.tanh(x / soft) for x in L], [soft * math.tanh(x / soft) for x in R]
    pk = peak(L, R)
    if pk > 0.9: L, R = scale(L, R, 0.9 / pk)
    ext = lambda ch: ch[n - MARGIN:] + ch + ch[:MARGIN]
    write(name, ext(L), ext(R))
    print(f'{name:10s} {n/SR:5.1f}s peak {db(peak(L,R)):6.1f} rms {db(rms(L,R)):6.1f} loopAt [{MARGIN/SR}, {MARGIN/SR + n/SR:.3f}]')

# Something that ticks has to repeat after a whole number of ticks: the length,
# near `about` seconds, at which the recording most resembles itself.
def period(srcname, a, about, span=0.7):
    L, R = read(srcname, a, a + about + span + 3); D = 20
    env = [abs(L[i]) + abs(R[i]) for i in range(0, len(L), D)]
    ref = env[:3 * SR // D]; best = (-1, 0)
    for lag in range(int((about - span) * SR / D), int((about + span) * SR / D)):
        c = sum(ref[i] * env[lag + i] for i in range(0, len(ref), 2))
        if c > best[0]: best = (c, lag)
    return best[1] * D / SR

which = sys.argv[3:]
def want(name): return not which or name in which
if want('ocean'): loop('ocean', '0698', 60, 94, 4, -22)
if want('shore'): loop('shore', '1447', 14, 44, 4, -24)
if want('rain'): loop('rain', '1019', 2, 30, 3, -26)
if want('tent'): loop('tent', '0820', 4, 30, 3, -28)
if want('wind'): loop('wind', '0904', 80, 112, 4, -28, low=80)
if want('stream'): loop('stream', '1354', 10, 32, 2.5, -26)
if want('fire'): loop('fire', '2855', 0, 28, 2, -32, soft=0.25)
if want('forest'): loop('forest', '2715', 84, 116, 4, -26, low=120)
if want('night'): loop('night', '1880', 230, 256, 3, -26, low=120)
if want('clock'):
    p = period('1567', 1.3, 13); print('clock period', p)
    loop('clock', '1567', 1.3, 1.3 + p, 0, -8, by='peak', mix=False)
if want('thunder'): shot('thunder', '2718', 0, 21, -3, fin=0.02, fout=4)
if want('bowlsing'): shot('bowlsing', '1109', 0, 32, -6, fin=0.05, fout=6)
if want('bowl'): shot('bowl', '1110', 0, 18, -6, fin=0.005, fout=5)
