// Sampled sustaining instruments (cello section, viola section, french horn,
// from the public-domain VSCO 2 Community Edition; an electric guitar with the
// pick taken off and its note held level, from Karoryfer Samples' public-domain
// Black And Green Guitars; and a small choir singing "oo", put together from
// the singers of VocalSet, CC BY 4.0: see the README), used two ways:
// - Sustain: an instrument you play. A note lasts as long as it is held: the
//   middle of the recording goes round in a loop with the join faded over.
// - Layer: an instrument that plays the piece's chord by itself. Its few
//   voices come in and leave one at a time, each choosing a note of the chord.

export const SUSTAINED = {
  Cello: { dir: 'cello', lo: 36, hi: 59 },
  Viola: { dir: 'viola', lo: 55, hi: 79 },
  Horn: { dir: 'horn', lo: 45, hi: 65 },
  // `tone` is how dark the layer is kept (Hz); `gain` sets it against the others.
  Guitar: { dir: 'guitar', lo: 45, hi: 72, tone: 3200, gain: 0.8 },
  Voices: { dir: 'voice', lo: 45, hi: 74, tone: 1700, gain: 0.7 },
};

let indexes = {};
const loadIndex = (dir) => (indexes[dir] ??= fetch(`${dir}/index.json`).then((r) => { if (!r.ok) throw new Error(`${dir}/index.json: ${r.status}`); return r.json(); }));
const rand = (a, b) => a + Math.random() * (b - a);

export class Sustain {
  constructor(ctx, out, name, dir = 'sustain') {
    this.ctx = ctx;
    this.out = out;
    this.samples = []; // { note, cents, buf, a, b } once loaded
    this.sounding = new Map(); // note -> [voice]
    const kind = SUSTAINED[name];
    this.ready = (async () => {
      const todo = [...(await loadIndex(dir))[kind.dir]];
      const one = async (s) => {
        for (let attempt = 1; ; attempt++) {
          try {
            const res = await fetch(`${dir}/${kind.dir}/${s.note}.m4a`);
            if (!res.ok) throw new Error(`${kind.dir}/${s.note}.m4a: ${res.status}`);
            this.samples.push({ ...s, ...this.bake(await ctx.decodeAudioData(await res.arrayBuffer()), s.body) });
            return;
          } catch (e) {
            if (attempt === 3) throw e;
            await new Promise((r) => setTimeout(r, 300 * attempt));
          }
        }
      };
      const worker = async () => { while (todo.length) await one(todo.shift()); };
      await Promise.all([worker(), worker(), worker()]);
    })();
  }

  // Make the stretch from 1.2 s to near the end of the note loop without a
  // click: its last 0.9 s fades into the 0.9 s that comes before its start.
  bake(buf, body) {
    const sr = buf.sampleRate, x = buf.getChannelData(0);
    const a = Math.floor(1.2 * sr), X = Math.floor(0.9 * sr);
    const b = Math.floor(Math.min(body - 0.4, buf.duration - 0.3) * sr);
    if (b - a < X + sr) return { buf, a: 0, b: 0 }; // too short to loop: plays once
    for (let i = 0; i < X; i++) {
      const w = (i / X) * Math.PI / 2;
      x[b - X + i] = x[b - X + i] * Math.cos(w) + x[a - X + i] * Math.sin(w);
    }
    return { buf, a: a / sr, b: b / sr };
  }

  // Start a note that swells in over about `attack` seconds. Returns null
  // while the recordings are still loading.
  start(note, attack = 1, level = 1) {
    let s = null;
    for (const c of this.samples) if (!s || Math.abs(c.note - note) < Math.abs(s.note - note)) s = c;
    if (!s) return null;
    const { ctx } = this, t = ctx.currentTime;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = s.buf;
    src.playbackRate.value = Math.pow(2, (note - s.note - s.cents / 100) / 12);
    if (s.b) { src.loop = true; src.loopStart = s.a; src.loopEnd = s.b; }
    g.gain.value = 0;
    g.gain.setTargetAtTime(level, t, attack / 3);
    src.connect(g).connect(this.out);
    src.start(t, rand(0, 0.3));
    src.onended = () => g.disconnect();
    return {
      note,
      stop: (release = 1.5) => {
        const now = ctx.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(0, now, release / 4);
        src.stop(now + release * 1.6);
      },
    };
  }

  // Played from the keys: a soft note swells in slowly, a hard one speaks sooner.
  on(note, vel = 0.7) {
    const v = this.start(note, 0.12 + (1 - vel) * 1.4, 0.35 + vel);
    if (!v) return;
    if (!this.sounding.has(note)) this.sounding.set(note, []);
    this.sounding.get(note).push(v);
  }
  off(note) {
    for (const v of (this.sounding.get(note) || []).splice(0)) v.stop(1.6);
  }
  // The same recordings, heard somewhere else (the layers' samples played by hand).
  into(out) {
    const other = Object.create(this);
    other.out = out;
    other.sounding = new Map();
    return other;
  }
}

export class Layer {
  constructor(ctx, out, name, voices = 3) {
    this.ctx = ctx;
    this.kind = SUSTAINED[name];
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass'; this.tone.frequency.value = this.kind.tone || 2600; this.tone.Q.value = 0.4;
    this.mix = ctx.createGain(); this.mix.gain.value = 0;     // in or out for this section
    this.level = ctx.createGain(); this.level.gain.value = 0;  // the slider, ridden by hand
    this.tone.connect(this.mix).connect(this.level).connect(out);
    this.inst = new Sustain(ctx, this.tone, name);
    this.voices = Array.from({ length: voices }, () => ({ v: null, until: 0 }));
    this.pool = [];      // [note, weight] this layer may play in the current chord
    this.pcs = new Set();
    this.on = false;
    this.offAt = 0;
    this.move = 0.5;
    this.change = 3;
  }
  setLevel(x) { this.level.gain.setTargetAtTime(x * LAYER_GAIN * (this.kind.gain || 1), this.ctx.currentTime, 0.05); }
  setMove(x) {
    this.move = x;
    const now = this.ctx.currentTime;
    for (const vc of this.voices) if (vc.v) vc.until = x > 0 ? Math.min(vc.until, now + rand(4, 14)) : Infinity;
  }
  // In or out, over `secs` seconds.
  setOn(on, secs = 4) {
    const now = this.ctx.currentTime;
    this.mix.gain.setTargetAtTime(on ? 1 : 0, now, secs / 3);
    if (on && !this.on) this.voices.forEach((vc, k) => { if (!vc.v) vc.until = now + k * rand(0.5, 2.5); });
    if (!on) this.offAt = now + secs * 1.5;
    this.on = on;
  }
  // The chord's notes as pitch classes; the root and fifth are chosen more often.
  setChord(pcs, root, change) {
    this.pcs = new Set(pcs);
    this.change = change;
    this.pool = [];
    for (let n = this.kind.lo; n <= this.kind.hi; n++) {
      const pc = n % 12;
      if (this.pcs.has(pc)) this.pool.push([n, pc === root ? 3 : pc === (root + 7) % 12 ? 2 : 1]);
    }
    this.tick();
  }
  pick() {
    const used = new Set(this.voices.filter((vc) => vc.v).map((vc) => vc.v.note));
    let pool = this.pool.filter(([n]) => !used.has(n));
    if (!pool.length) pool = this.pool;
    let r = Math.random() * pool.reduce((a, [, w]) => a + w, 0);
    for (const [n, w] of pool) { r -= w; if (r <= 0) return n; }
    return pool.length ? pool[0][0] : null;
  }
  // Called a few times a second.
  tick() {
    const now = this.ctx.currentTime;
    for (const vc of this.voices) {
      if (vc.v) {
        if (!this.on && now >= this.offAt) { vc.v.stop(2); vc.v = null; vc.until = 0; }
        else if (!this.pcs.has(vc.v.note % 12)) { vc.v.stop(this.change * 1.3); vc.v = null; vc.until = now + rand(0, this.change * 0.6); }
        else if (now >= vc.until) { vc.v.stop(rand(4, 7)); vc.v = null; vc.until = now + this.move * rand(2, 9); }
      } else if (this.on && now >= vc.until) {
        const note = this.pick();
        if (note === null) continue;
        vc.v = this.inst.start(note, Math.max(1.5, Math.min(6, this.change * rand(0.8, 1.6))), rand(0.6, 1));
        if (vc.v) vc.until = this.move > 0 ? now + rand(6, 16) / (0.4 + this.move) : Infinity;
      }
    }
  }
}

// Loudness of a layer at full level; set against the bed by measurement.
const LAYER_GAIN = 0.5;
