# Builds the voice notes in sustain/voice/ from VocalSet (Wilkins, Seetharaman,
# Wahl and Pardo, "VocalSet: A Singing Voice Dataset", ISMIR 2018; CC BY 4.0;
# https://zenodo.org/records/10200775): twenty singers, nine women and eleven
# men. The files used are each singer's quiet long notes and slow quiet
# arpeggios on "oo" and "oh" (long_tones/pp/*_[uo].wav and
# arpeggios/slow_piano/*_[uo].wav), made 44.1 kHz mono 16-bit with ffmpeg and
# put in one folder:
#   python3 -I mkvoices.py <wav-dir> <out-dir>
# No singer holds a note for long, and each sang only a few pitches. So every
# steady stretch of every file is cut out, tuned to its note, and filed under
# that note; a note of the instrument is then five lines of such stretches,
# each line passing from one singer to another, sounding together: a small
# choir that keeps renewing itself, eight seconds long and ending where it
# begins. It writes <midi note>.wav and prints the lines for sustain/index.json;
# the WAVs are encoded with: afconvert -f m4af -d aac -b 64000 x.wav x.m4a
import sys, os, wave, array, math, json, random
src, out = (sys.argv + ['', ''])[1:3]
SR = 44100; LEVEL = -21; CYCLE = 8.0; LINES = 5; X = 0.3; TAIL = 1.6
NOTES = [48, 52, 55, 57, 60, 64, 65, 67, 69, 72, 77]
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
# The lag, between lo and hi samples, at which x lines up with itself best:
# the first peak that is nearly as high as the highest.
def period(x, lo, hi, step=1):
    n = len(x) - hi
    c = [sum(x[i] * x[i + l] for i in range(0, n, step)) for l in range(lo, hi)]; top = max(c)
    if top <= 0: return None
    k = next((i for i in range(1, len(c) - 1) if c[i] > 0.85 * top and c[i] >= c[i - 1] and c[i] >= c[i + 1]), None)
    if k is None: return None
    a, b, d = c[k - 1], c[k], c[k + 1]
    return lo + k + 0.5 * (a - d) / ((a - 2 * b + d) or 1)
def midi(hz): return 69 + 12 * math.log2(hz / 440)

# The steady stretches of one file: [(note, samples tuned to that note, level 1)].
# The pitch is read ten times a second, within the range that men or women sang.
def stretches(path):
    x = read(path); woman = os.path.basename(path)[0] == 'f'
    d = x[::2]; sr = SR / 2; HOP = 0.1; hop, win = int(HOP * sr), int(0.1 * sr)
    lo, hi = (int(sr / 950), int(sr / 220)) if woman else (int(sr / 480), int(sr / 105))
    track = []
    for t in range(0, len(d) - win - hi, hop):
        seg = d[t:t + win + hi]; r = rms(seg[:win:4]); p = period(seg, lo, hi, 3) if r > 1e-4 else None
        track.append((r, midi(sr / p) if p else None))
    loud = sorted(r for r, _ in track)[len(track) * 3 // 4]; N = len(track)
    ok = [p is not None and r > 0.05 * loud for r, p in track]
    # Each reading becomes the middle one of the five around it: single readings wander.
    sm = [sorted(track[k][1] for k in range(max(0, i - 2), min(N, i + 3)) if ok[k])[sum(ok[max(0, i - 2):i + 3]) // 2] if ok[i] else None for i in range(N)]
    found = []; i = 0
    while i < N:
        if not ok[i]: i += 1; continue
        j = i; tot = 0.0
        while j < N and ok[j] and (j == i or abs(sm[j] - tot / (j - i)) < 0.7): tot += sm[j]; j += 1
        a, b = i * HOP + 0.15, (j - 1) * HOP + 0.1 - 0.15; at = tot / (j - i)
        n = min(NOTES, key=lambda v: abs(v - at))   # singers drift: up to a semitone and a bit is put right
        if b - a >= 0.45 and abs(n - at) < 1.3:
            seg = x[int(a * SR):int(b * SR)]
            sung = SR / (440 * 2 ** ((at - 69) / 12)); want = SR / (440 * 2 ** ((n - 69) / 12))
            p = period(seg, int(sung * 0.93), int(sung * 1.07) + 2, 2)   # over the whole stretch, vibrato and all
            if p:
                ratio = p / want   # read faster than 1 to raise the pitch to the note
                m = int((len(seg) - 2) / ratio); y = []
                for k in range(m):
                    q = k * ratio; q0 = int(q); f = q - q0; y.append(seg[q0] * (1 - f) + seg[q0 + 1] * f)
                g = 1 / max(rms(y), 1e-6); found.append((n, array.array('f', [v * g for v in y])))
        i = max(j, i + 1)
    return os.path.basename(path).split('_')[0], found

def main():
    from multiprocessing import Pool
    bank = {}   # note -> [(singer, samples)]
    with Pool() as pool:
        for singer, found in pool.map(stretches, sorted(f'{src}/{f}' for f in os.listdir(src) if f.endswith('.wav'))):
            for n, y in found: bank.setdefault(n, []).append((singer, y))
    print({n: (len(v), round(sum(len(y) for _, y in v) / SR / len(v), 2)) for n, v in sorted(bank.items())}, file=sys.stderr)

    rnd = random.Random(7); index = []; L = int(CYCLE * SR); XN = int(X * SR)
    for note in NOTES:
        # Men up to middle C, women from it; both where they meet.
        have = [(s, y) for s, y in bank.get(note, []) if (s[0] == 'm' and note <= 65) or (s[0] == 'f' and note >= 60)]
        mix = [0.0] * L; used = []
        for line in range(LINES):
            pos = rnd.randrange(L); left = L; last = None
            while left > 0:
                pool = [c for c in have if c[0] != last and c not in used] or [c for c in have if c[0] != last] or have
                c = rnd.choice(pool); used.append(c); last = c[0]; y = c[1]
                if len(y) - XN >= left: y = y[:left + XN]   # the last of the line: ends where the first began
                n = len(y)
                for i in range(n):
                    mix[(pos + i) % L] += y[i] * math.sin(0.5 * math.pi * min(1, i / XN, (n - 1 - i) / XN))
                pos += n - XN; left -= n - XN
        mix = lp(mix + mix[:int(TAIL * SR)], 6000)
        g = 10 ** (LEVEL / 20) / rms(mix); mix = [v * g for v in mix]; pk = max(abs(v) for v in mix)
        if pk > 0.95: mix = [v * 0.95 / pk for v in mix]
        for i in range(441): mix[i] *= i / 441; mix[-1 - i] *= i / 441
        write(f'{out}/{note}.wav', mix)
        index.append({'note': note, 'cents': 0, 'body': round(len(mix) / SR, 2)})
        print(f'note {note}: {len(have)} stretches from {len(set(s for s, _ in have))} singers, {len(set(id(c[1]) for c in used))} used, peak {20 * math.log10(pk):.1f} dB', file=sys.stderr)
    print(json.dumps(index, separators=(',', ':')))

if __name__ == '__main__': main()
