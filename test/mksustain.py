# Builds the guitar notes in sustain/ (and built the first voice notes, since
# replaced by the ones mkvoices.py makes) from two CC0 sample libraries
# of Karoryfer Samples (github.com/sfzinstruments: karoryfer.black-and-green-guitars,
# Samples/green/ord/twang_*_mf_rr1.wav, and legato_vocal_tutorial,
# Samples/vowel_sustain/a/*.wav), each first made 44.1 kHz mono 16-bit with ffmpeg:
#   python3 -I mksustain.py guitar|voice <wav-dir> <out-dir>
# It writes <midi note>.wav for each and prints the lines for sustain/index.json;
# the WAVs are then encoded with: afconvert -f m4af -d aac -b 64000 x.wav x.m4a
import sys, os, wave, array, math, json
kind, src, out = sys.argv[1], sys.argv[2], sys.argv[3]
SR = 44100; LEVEL = -21
def db(x): return 20 * math.log10(max(x, 1e-9))
def read(path):
    w = wave.open(path); assert w.getnchannels() == 1 and w.getframerate() == SR and w.getsampwidth() == 2
    return [v / 32768 for v in array.array('h', w.readframes(w.getnframes()))]
def write(path, x):
    w = wave.open(path, 'w'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(array.array('h', [int(max(-1, min(1, v)) * 32767) for v in x]).tobytes()); w.close()
def rms(x): return math.sqrt(sum(v * v for v in x) / max(1, len(x)))
def lp(x, hz):
    k = 1 - math.exp(-2 * math.pi * hz / SR); y = 0.0; o = []
    for v in x: y += (v - y) * k; o.append(y)
    return o
def hp(x, hz): return [a - b for a, b in zip(x, lp(x, hz))]
# Loudness over time: RMS in windows of `win` seconds, one value per sample, smoothed.
def envelope(x, win=0.08):
    n = int(win * SR); sq = [v * v for v in x]; acc = 0.0; e = []
    for i in range(len(x)):
        acc += sq[i]
        if i >= n: acc -= sq[i - n]
        e.append(math.sqrt(max(acc, 0) / min(i + 1, n)))
    e = e[n // 2:] + [e[-1]] * (n // 2)   # centre the window
    return lp(lp(e, 8), 8)
# The pitch, as (midi note, cents off): the shortest lag at which half a second
# of the note lines up with itself.
def pitch(x, at):
    seg = x[int(at * SR):int((at + 0.5) * SR)][::2]; sr = SR / 2; n = len(seg) - int(sr / 55)
    def corr(lag): return sum(seg[i] * seg[i + lag] for i in range(0, n, 3))
    lags = range(int(sr / 1400), int(sr / 60)); c = [corr(l) for l in lags]; top = max(c)
    k = next(i for i in range(1, len(c) - 1) if c[i] > 0.85 * top and c[i] >= c[i - 1] and c[i] >= c[i + 1])
    a, b, d = c[k - 1], c[k], c[k + 1]; lag = lags[k] + 0.5 * (a - d) / (a - 2 * b + d)
    m = 69 + 12 * math.log2(sr / lag / 440); return round(m), round((m - round(m)) * 100)
def fade(x, a=0.02, b=0.05):
    na, nb = int(a * SR), int(b * SR)
    for i in range(na): x[i] *= i / na
    for i in range(nb): x[-1 - i] *= i / nb
    return x

index = []
for name in sorted(os.listdir(src)):
    if not name.endswith('.wav'): continue
    x = hp(read(f'{src}/{name}'), 40); pk = max(abs(v) for v in x)
    on = next(i for i, v in enumerate(x) if abs(v) > 0.1 * pk)
    if kind == 'guitar':
        # A plucked note dies away. Its level is held steady here from just after
        # the pick to where it has faded by 24 dB (further on, the hiss of the
        # recording would be raised with it), which leaves a tone that does
        # not begin or end, like a string kept ringing with a bow or a volume pedal.
        # Played forwards and then backwards it is long enough to loop, and ends
        # in the colour it began with.
        e = envelope(x); s0 = on + int(0.08 * SR); ref = e[s0]
        end = next((i for i in range(s0, len(x)) if e[i] < ref * 10 ** (-24 / 20)), len(x) - int(0.1 * SR))
        end = min(end, len(x) - int(0.1 * SR))
        flat = [x[i] * ref / max(e[i], ref * 1e-3) for i in range(s0, end)]
        flat = lp(lp(flat, 4500), 4500)
        y = flat + flat[::-1][:len(flat) - int(0.5 * SR)]
        note, cents = pitch(x, (on + 0.3 * SR) / SR)
    else:
        # A sung note: from its start to where the singer lets go.
        e = envelope(x); mid = sorted(e[on:])[len(e[on:]) // 2]
        end = max(i for i in range(on, len(x)) if e[i] > mid * 0.5)
        y = lp(x[max(0, on - int(0.03 * SR)):end], 6000)
        note, cents = pitch(x, on / SR + 1.2)
    g = 10 ** (LEVEL / 20) / rms(y); y = fade([v * g for v in y]); pk = max(abs(v) for v in y)
    if pk > 0.95: y = [v * 0.95 / pk for v in y]
    write(f'{out}/{note}.wav', y)
    index.append({'note': note, 'cents': cents, 'body': round(len(y) / SR, 2)})
    print(f'{name:28s} note {note} {cents:+4d} ct  {len(y)/SR:5.2f}s  peak {db(max(abs(v) for v in y)):6.1f} rms {db(rms(y)):6.1f}', file=sys.stderr)
print(json.dumps(sorted(index, key=lambda s: s['note']), separators=(',', ':')))
