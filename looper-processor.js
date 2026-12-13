// A tape-style loop. What comes in is laid over what is already on the loop;
// on every pass the old sound is turned down a little (`keep`) and dulled a
// little (`dark`), so layers sink away over a few passes instead of piling up.
//
// Two more tape habits: `wobble` makes the tape speed waver, so pitch drifts
// slightly and a little more on each pass, and `hiss` adds tape noise.
//
// The page sends { len, rec, keep, dark, wobble, hiss } (any subset) and
// { clear: true }.
// The node posts { pos, peak } about ten times a second for the display.

const MAX_SECONDS = 64;

class LooperProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.N = Math.ceil(sampleRate * MAX_SECONDS);
    this.buf = [new Float32Array(this.N), new Float32Array(this.N)];
    this.len = Math.round(sampleRate * 15);
    this.pos = 0;
    this.rec = 0;       // target, 0 or 1
    this.recG = 0;      // smoothed
    this.keep = 0.8;
    this.dark = 0.3;
    this.wobble = 0;
    this.hiss = 0;
    this.ph = [0, 0, 0];
    this.lp = [0, 0];
    this.tick = 0;
    this.peak = 0;
    this.zero = new Float32Array(128);
    this.port.onmessage = (e) => {
      const d = e.data;
      if (d.len !== undefined) this.len = Math.max(Math.round(sampleRate * 0.5), Math.min(this.N, Math.round(d.len * sampleRate)));
      if (d.rec !== undefined) this.rec = d.rec ? 1 : 0;
      if (d.keep !== undefined) this.keep = Math.max(0, Math.min(1, d.keep));
      if (d.dark !== undefined) this.dark = Math.max(0, Math.min(1, d.dark));
      if (d.wobble !== undefined) this.wobble = Math.max(0, Math.min(1, d.wobble));
      if (d.hiss !== undefined) this.hiss = Math.max(0, Math.min(1, d.hiss));
      if (d.clear) { this.buf[0].fill(0); this.buf[1].fill(0); this.lp[0] = this.lp[1] = 0; }
    };
  }

  process(inputs, outputs) {
    const out = outputs[0];
    const n = out[0].length;
    if (this.zero.length < n) this.zero = new Float32Array(n);
    const inp = inputs[0];
    const inL = inp && inp[0] ? inp[0] : this.zero;
    const inR = inp && inp[1] ? inp[1] : inL;
    const kr = 1 - Math.exp(-1 / (0.02 * sampleRate));
    const klp = 1 - Math.exp(-2 * Math.PI * 2000 / sampleRate);
    const keep = this.keep, dark = this.dark, len = this.len;
    const b0 = this.buf[0], b1 = this.buf[1];
    // The loop is read a little ahead of where it is written, and that
    // distance wavers: two slow swings (wow) and a fast small one (flutter).
    // At full wobble the pitch moves by up to about 20 cents.
    const ph = this.ph, TAU = 2 * Math.PI;
    const w0 = TAU * 0.37 / sampleRate, w1 = TAU * 0.61 / sampleRate, w2 = TAU * 6.3 / sampleRate;
    const depth = this.wobble * 2 * sampleRate;
    const hiss = this.hiss * this.hiss * 0.012;
    let pos = this.pos, peak = this.peak;
    for (let i = 0; i < n; i++) {
      if (pos >= len) pos = 0;
      this.recG += (this.rec - this.recG) * kr;
      ph[0] += w0; ph[1] += w1; ph[2] += w2;
      if (ph[0] > TAU) ph[0] -= TAU;
      if (ph[1] > TAU) ph[1] -= TAU;
      if (ph[2] > TAU) ph[2] -= TAU;
      const ahead = 2 + depth * (0.0012 * (1 + Math.sin(ph[0])) + 0.0006 * (1 + Math.sin(ph[1])) + 0.00003 * (1 + Math.sin(ph[2])));
      let r = pos + ahead;
      if (r >= len) r -= len;
      const i0 = r | 0, f = r - i0, i1 = i0 + 1 >= len ? 0 : i0 + 1;
      const oL = b0[i0] + (b0[i1] - b0[i0]) * f, oR = b1[i0] + (b1[i1] - b1[i0]) * f;
      this.lp[0] += (oL - this.lp[0]) * klp;
      this.lp[1] += (oR - this.lp[1]) * klp;
      // tanh: tape saturates instead of clipping when layers pile up
      b0[pos] = Math.tanh((oL + (this.lp[0] - oL) * dark) * keep + inL[i] * this.recG);
      b1[pos] = Math.tanh((oR + (this.lp[1] - oR) * dark) * keep + inR[i] * this.recG);
      out[0][i] = oL + hiss * (Math.random() * 2 - 1);
      if (out[1]) out[1][i] = oR + hiss * (Math.random() * 2 - 1);
      const a = oL < 0 ? -oL : oL;
      if (a > peak) peak = a;
      pos++;
    }
    this.pos = pos;
    this.peak = peak;
    this.tick += n;
    if (this.tick >= sampleRate / 10) {
      this.port.postMessage({ pos: pos / len, peak });
      this.tick = 0;
      this.peak = 0;
    }
    return true;
  }
}

registerProcessor('looper', LooperProcessor);
