// What the live input passes through: swell and freeze.
//
// Swell takes the start off each note: when a new note is heard the level
// drops to nothing and rises again over `time` seconds, the way a volume pedal
// or a bow would do it. A plucked string then sounds bowed.
//
// Freeze takes the last second of what came in and keeps it sounding for as
// long as you like, by playing many short overlapping pieces of it from random
// places. Up to four frozen sounds can be stacked.
//
// A second input is only listened to (the played layer and the pads), so a
// freeze can catch those too.
//
// The page sends { swell, time, level, release } (any subset) and
// { freeze: 'add' | 'swap' | 'off' }. The node posts { frozen: count }.

const LOOKAHEAD = 256;   // samples the swelled sound is delayed, to catch the pick
const SNAP = 1.0;        // seconds kept by a freeze
const GRAIN = 0.4;       // seconds per piece
const OVERLAP = 6;
const MAX_FROZEN = 4;

class InputProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    const sr = sampleRate;
    this.swell = 0; this.swellMix = 0; this.time = 1.2;
    this.level = 1; this.release = 6;
    this.g = 1; this.fast = 0; this.slow = 0; this.since = 1e9; this.armed = true;
    this.dl = new Float32Array(LOOKAHEAD); this.dr = new Float32Array(LOOKAHEAD); this.di = 0;
    this.R = Math.ceil(sr * 2);
    this.ring = new Float32Array(this.R); this.ri = 0;
    this.glen = Math.round(GRAIN * sr);
    this.win = new Float32Array(this.glen);
    for (let i = 0; i < this.glen; i++) this.win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / this.glen);
    this.frozen = [];
    this.zero = new Float32Array(128);
    this.port.onmessage = (e) => {
      const d = e.data;
      if (d.swell !== undefined) this.swell = d.swell ? 1 : 0;
      if (d.time !== undefined) this.time = Math.max(0.05, d.time);
      if (d.level !== undefined) this.level = d.level;
      if (d.release !== undefined) this.release = Math.max(0.1, d.release);
      if (d.freeze === 'off' || d.freeze === 'swap') for (const f of this.frozen) f.target = 0;
      if (d.freeze === 'add' || d.freeze === 'swap') this.capture();
      if (d.freeze) this.report();
    };
  }
  report() { this.port.postMessage({ frozen: this.frozen.filter((f) => f.target > 0).length }); }
  capture() {
    const live = this.frozen.filter((f) => f.target > 0);
    if (live.length >= MAX_FROZEN) live[0].target = 0;
    const n = Math.round(SNAP * sampleRate), snap = new Float32Array(n);
    for (let i = 0; i < n; i++) snap[i] = this.ring[(this.ri - n + i + this.R) % this.R];
    this.frozen.push({ snap, gain: 0, target: 1, grains: [], next: 0 });
  }

  process(inputs, outputs) {
    const out = outputs[0], n = out[0].length;
    if (this.zero.length < n) this.zero = new Float32Array(n);
    const inp = inputs[0];
    const inL = inp && inp[0] ? inp[0] : this.zero, inR = inp && inp[1] ? inp[1] : inL;
    const oL = out[0], oR = out[1] || out[0];
    const lis = inputs[1], liL = lis && lis[0] ? lis[0] : this.zero, liR = lis && lis[1] ? lis[1] : liL;
    const sr = sampleRate;
    const ka = 1 - Math.exp(-1 / (0.001 * sr)), kr = 1 - Math.exp(-1 / (0.03 * sr)), ks = 1 - Math.exp(-1 / (0.2 * sr));
    const km = 1 - Math.exp(-1 / (0.03 * sr));
    const rise = 1 / (this.time * sr), holdoff = 0.12 * sr;
    for (let i = 0; i < n; i++) {
      const l = inL[i], r = inR[i];
      // A new note: the level jumps well above where it has been lately.
      const m = 0.5 * (Math.abs(l) + Math.abs(r));
      this.fast += (m - this.fast) * (m > this.fast ? ka : kr);
      this.slow += (this.fast - this.slow) * ks;
      this.since++;
      if (this.fast < 0.004) this.armed = true;
      if (this.since > holdoff && this.fast > 0.008 && (this.armed || this.fast > 2.2 * this.slow + 0.004)) { this.g = 0; this.since = 0; this.armed = false; }
      this.g = Math.min(1, this.g + rise);
      const sg = this.g * this.g * (3 - 2 * this.g);
      const dl = this.dl[this.di], dr = this.dr[this.di];
      this.dl[this.di] = l; this.dr[this.di] = r;
      this.di = (this.di + 1) % LOOKAHEAD;
      this.swellMix += (this.swell - this.swellMix) * km;
      const wl = l * (1 - this.swellMix) + dl * sg * this.swellMix;
      const wr = r * (1 - this.swellMix) + dr * sg * this.swellMix;
      this.ring[this.ri] = 0.5 * (wl + wr + liL[i] + liR[i]);
      this.ri = (this.ri + 1) % this.R;
      oL[i] = wl; oR[i] = wr;
    }
    // Frozen sounds.
    if (this.frozen.length) {
      const glen = this.glen, hop = Math.round(glen / OVERLAP), win = this.win, norm = this.level / 1.5;
      const kUp = 1 - Math.exp(-1 / (0.5 * sr)), kDown = 1 - Math.exp(-1 / (this.release / 4 * sr));
      for (const f of this.frozen) {
        const snap = f.snap, room = snap.length - glen;
        for (let i = 0; i < n; i++) {
          f.gain += (f.target - f.gain) * (f.target > f.gain ? kUp : kDown);
          if (--f.next <= 0) {
            const pan = Math.random() * 0.8 + 0.1;
            f.grains.push({ at: Math.floor(Math.random() * room), i: 0, gl: Math.cos(pan * Math.PI / 2), gr: Math.sin(pan * Math.PI / 2) });
            f.next = hop;
          }
          let sl = 0, sr2 = 0;
          for (const g of f.grains) {
            const s = snap[g.at + g.i] * win[g.i];
            sl += s * g.gl; sr2 += s * g.gr;
            g.i++;
          }
          if (f.grains.length && f.grains[0].i >= glen) f.grains.shift();
          const a = f.gain * norm * 1.41;
          oL[i] += sl * a; oR[i] += sr2 * a;
        }
      }
      const before = this.frozen.length;
      this.frozen = this.frozen.filter((f) => f.target > 0 || f.gain > 1e-4);
      if (this.frozen.length !== before) this.report();
    }
    return true;
  }
}

registerProcessor('input-fx', InputProcessor);
