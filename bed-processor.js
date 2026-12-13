// The bed and the shared space. This is the engine from ../drone
// (drone-processor.js) with three changes:
//
//   - the node has an audio input (the played layer, the looper, live input
//     and samples), mixed in after the bed's filters so that everything shares
//     one echo and one reverb;
//   - a chord change cross-fades: each voice that has to move fades out, jumps
//     to its new note and fades back in, at a slightly different moment from
//     the others. Voices already on a note of the new chord stay where they are;
//   - `bed` is the level of the bed alone; `volume` is the level of everything.
//
//   voice swarm -> drive -> filter 1 (LP) -> filter 2 -> x bed -> + -> delay -> reverb -> out
//                    ^__ feedback comb tuned to the root __|        ^ input
//
// The page sends { params: {...} } and { ratios: [...], deal } messages. Parameter
// values and their ranges are defined in main.js.

const MAXV = 32;
const TWO_PI = 2 * Math.PI;

// Parameters that are smoothed once per block (about 50 ms time constant).
const SMOOTH = [
  'spread', 'detune', 'shape', 'tilt', 'drift', 'driftRate', 'ampDrift',
  'pulseDepth', 'pulseRate', 'pulseSpread', 'width', 'fm', 'ring',
  'drive', 'f1cut', 'f1res', 'f2cut', 'f2res', 'vowel', 'routing', 'wander', 'feedback',
  'delayFb', 'delayMix', 'revDecay', 'revMix', 'volume', 'bed',
];

const REV_LENS = [1553, 1877, 2221, 2659, 3061, 3539, 4027, 4513]; // samples at 48 kHz

// Formant frequencies (Hz) for the vowels A, E, I, O, U. In formant mode
// filter 2 becomes three parallel band-passes at these frequencies, scaled by
// cutoff / 1000 so the cutoff knob shifts the whole vowel up or down.
const VOWELS = [
  [730, 1090, 2440],
  [530, 1840, 2480],
  [270, 2290, 3010],
  [570, 840, 2410],
  [300, 870, 2240],
];
const FORMANT_GAIN = [1, 0.6, 0.3];

function blep(t, dt) {
  if (dt <= 0) return 0;
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}

class DroneProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    const sr = sampleRate;
    this.p = {};          // targets from the page
    this.c = {};          // smoothed values
    this.ready = false;
    this.ratios = [1];
    this.deal = false;    // true: voices are dealt round-robin across the ratios (chord mode)
    this.rootLog = 0;
    this.norm = 0;

    // Per-voice state.
    this.ph = new Float64Array(MAXV);    // oscillator phase
    this.inc = new Float64Array(MAXV);   // phase increment
    this.last = new Float64Array(MAXV);  // last output, for cross-modulation
    this.pt = new Float64Array(MAXV);    // pitch target, octaves above root
    this.pc = new Float64Array(MAXV);    // current pitch (glides to target)
    this.fade = new Float64Array(MAXV);  // voice on/off fade
    this.gL = new Float64Array(MAXV);
    this.gR = new Float64Array(MAXV);
    this.dL = new Float64Array(MAXV);
    this.dR = new Float64Array(MAXV);
    this.lph = new Float64Array(MAXV);   // pulse LFO phase
    this.off = new Float64Array(MAXV);   // fixed detune offset, -1..1
    this.off2 = new Float64Array(MAXV);  // fixed pulse-rate offset, -1..1
    this.pan = new Float64Array(MAXV);   // fixed pan position, -1..1
    this.act = new Int32Array(MAXV);
    this.asg = new Float64Array(MAXV).fill(NaN); // chord mode: the note each voice is assigned, octaves above root
    this.xg = new Float64Array(MAXV).fill(1);    // cross-fade gain
    this.xs = new Int32Array(MAXV);              // cross-fade stage: 0 steady, 1 waiting, 2 fading out, 3 fading in
    this.xd = new Float64Array(MAXV);            // seconds left to wait
    this.dirty = true;                           // the chord or the voice count changed
    this.lastN = 0;
    this.started = false;
    this.zero = new Float32Array(128);
    for (let v = 0; v < MAXV; v++) {
      this.ph[v] = Math.random();
      this.off[v] = v === 0 ? 0 : Math.random() * 2 - 1;
      this.off2[v] = Math.random() * 2 - 1;
      this.pan[v] = v === 0 ? 0 : ((v * 0.618034) % 1) * 2 - 1;
    }

    // Slow random walkers: three per voice (pitch, level, pan) and two for the filters.
    const NW = MAXV * 3 + 2;
    this.wt = new Float64Array(NW);
    this.w1 = new Float64Array(NW);
    this.w2 = new Float64Array(NW);
    this.wc = new Float64Array(NW);

    // Filters (two per channel), feedback comb, DC blocker.
    this.s1a = new Float64Array(2); this.s1b = new Float64Array(2);
    this.s2a = new Float64Array(2); this.s2b = new Float64Array(2);
    this.fsa = new Float64Array(6); this.fsb = new Float64Array(6); // formant bank state
    this.fa = new Float64Array(9);                                  // formant bank coefficients
    this.FBN = Math.ceil(sr / 18) + 4;
    this.fb = [new Float64Array(this.FBN), new Float64Array(this.FBN)];
    this.fbw = 0;
    this.fblp = new Float64Array(2);
    this.dcx = new Float64Array(2); this.dcy = new Float64Array(2);
    this.y = new Float64Array(2);

    // Delay.
    this.DN = Math.ceil(sr * 2.1);
    this.dbuf = [new Float64Array(this.DN), new Float64Array(this.DN)];
    this.dw = 0;
    this.dT = sr * 0.5;
    this.dlp = new Float64Array(2);

    // Reverb: 8-line feedback delay network.
    this.rlen = REV_LENS.map((l) => Math.round(l * sr / 48000));
    this.rbuf = this.rlen.map((l) => new Float64Array(l));
    this.rw = new Int32Array(8);
    this.rlp = new Float64Array(8);
    this.rg = new Float64Array(8);
    this.rr = new Float64Array(8);

    this.port.onmessage = (e) => {
      const d = e.data;
      if (d.ratios) { this.ratios = d.ratios; this.deal = !!d.deal; this.dirty = true; }
      if (d.params) {
        Object.assign(this.p, d.params);
        if (!this.ready && d.init) {
          this.c = { ...this.p };
          this.rootLog = Math.log2(this.p.root);
          this.ready = true;
        }
      }
    };
  }

  walk(i, step, k) {
    this.wc[i] -= step;
    if (this.wc[i] <= 0) {
      this.wt[i] = Math.random() * 2 - 1;
      this.wc[i] = 1 + Math.random() * 4;
    }
    this.w1[i] += (this.wt[i] - this.w1[i]) * k;
    this.w2[i] += (this.w1[i] - this.w2[i]) * k;
    const x = this.w2[i] * 1.6;
    return x > 1 ? 1 : x < -1 ? -1 : x;
  }

  // Chord mode: share the voices evenly between the notes, leaving a voice
  // where it is when its note is also in the new chord.
  assign(N) {
    const logs = this.ratios.map((r) => Math.log2(r));
    const Lr = logs.length;
    const quota = logs.map((_, k) => Math.floor(N / Lr) + (k < N % Lr ? 1 : 0));
    const count = new Array(Lr).fill(0);
    const loose = [];
    for (let v = 0; v < N; v++) {
      let kept = false;
      for (let k = 0; k < Lr && !kept; k++) {
        if (Math.abs(this.asg[v] - logs[k]) < 1e-4 && count[k] < quota[k]) { count[k]++; kept = true; }
      }
      if (!kept) loose.push(v);
    }
    for (const v of loose) {
      let best = 0;
      for (let k = 1; k < Lr; k++) if (quota[k] - count[k] > quota[best] - count[best]) best = k;
      count[best]++;
      this.asg[v] = logs[best];
    }
    if (!this.started) {
      for (let v = 0; v < N; v++) this.pc[v] = this.asg[v];
      this.started = true;
    }
  }

  process(inputs, outputs) {
    const out = outputs[0];
    const L = out[0], R = out[1] || out[0];
    const n = L.length;
    if (!this.ready) return true;
    if (this.zero.length < n) this.zero = new Float32Array(n);
    const inp = inputs[0];
    const inL = inp && inp[0] ? inp[0] : this.zero;
    const inR = inp && inp[1] ? inp[1] : inL;
    const p = this.p, c = this.c, sr = sampleRate;
    const dtB = n / sr;

    // ---- control rate -------------------------------------------------------
    const ks = 1 - Math.exp(-dtB / 0.05);
    for (let i = 0; i < SMOOTH.length; i++) {
      const k = SMOOTH[i];
      c[k] += (p[k] - c[k]) * ks;
    }
    const kg = 1 - Math.exp(-dtB / (p.glide / 3));
    this.rootLog += (Math.log2(p.root) - this.rootLog) * kg;
    const root = Math.pow(2, this.rootLog);

    const N = Math.max(1, Math.min(MAXV, Math.round(p.voices)));
    const rat = this.ratios, Lr = rat.length;
    const wStep = dtB * c.driftRate;
    const kw = 1 - Math.exp(-wStep / 1.5);
    const kf = 1 - Math.exp(-dtB / 0.7);
    const act = this.act;
    let na = 0, sumsq = 0;
    if (this.deal && (this.dirty || N !== this.lastN)) this.assign(N);
    this.dirty = false;
    this.lastN = N;
    const xf = this.deal ? p.xfade : 0;

    for (let v = 0; v < MAXV; v++) {
      const on = v < N;
      this.fade[v] += ((on ? 1 : 0) - this.fade[v]) * kf;
      const fade = this.fade[v];
      if (!on && fade < 1e-4) { this.gL[v] = 0; this.gR[v] = 0; continue; }
      act[na++] = v;

      if (on) {
        // Chord mode shares the voices evenly between the notes. Otherwise
        // Spread sets how far up the tuning the voices climb.
        if (this.deal) {
          this.pt[v] = this.asg[v];
        } else {
          const idx = N > 1 ? Math.round(v / (N - 1) * c.spread * (Lr - 1)) : 0;
          this.pt[v] = Math.log2(rat[Math.min(Lr - 1, idx)]);
        }
      }
      if (xf > 0.05) {
        const ramp = dtB / (xf * 0.2);
        if (this.xs[v] === 0 && Math.abs(this.pt[v] - this.pc[v]) > 1e-4) {
          this.xs[v] = 1;
          this.xd[v] = Math.random() * xf * 0.6;
        }
        if (this.xs[v] === 1) {
          this.xd[v] -= dtB;
          if (this.xd[v] <= 0) this.xs[v] = 2;
        } else if (this.xs[v] === 2) {
          this.xg[v] -= ramp;
          if (this.xg[v] <= 0) { this.xg[v] = 0; this.pc[v] = this.pt[v]; this.xs[v] = 3; }
        } else if (this.xs[v] === 3) {
          this.xg[v] += ramp;
          if (this.xg[v] >= 1) { this.xg[v] = 1; this.xs[v] = 0; }
        }
      } else {
        this.pc[v] += (this.pt[v] - this.pc[v]) * kg;
        this.xg[v] = 1;
        this.xs[v] = 0;
      }

      const wp = this.walk(v * 3, wStep, kw);
      const wa = this.walk(v * 3 + 1, wStep, kw);
      const wn = this.walk(v * 3 + 2, wStep, kw);

      const cents = c.detune * this.off[v] + c.drift * wp;
      const f = root * Math.pow(2, this.pc[v] + cents / 1200);
      this.inc[v] = Math.min(f / sr, 0.45);

      let lp = this.lph[v] + dtB * c.pulseRate * (1 + 0.5 * c.pulseSpread * this.off2[v]);
      lp -= Math.floor(lp);
      this.lph[v] = lp;
      const pulse = 1 - c.pulseDepth * (0.5 + 0.5 * Math.cos(TWO_PI * lp));
      const breathe = 1 - c.ampDrift * (0.5 + 0.5 * wa);
      const tiltAmp = Math.pow(2, -this.pc[v] * c.tilt);
      const a = tiltAmp * pulse * breathe * fade * this.xg[v];
      sumsq += tiltAmp * tiltAmp * fade * fade;

      let pan = (this.pan[v] + 0.5 * wn) * c.width;
      pan = pan > 1 ? 1 : pan < -1 ? -1 : pan;
      const ang = (pan + 1) * Math.PI / 4;
      this.dL[v] = (a * Math.cos(ang) - this.gL[v]) / n;
      this.dR[v] = (a * Math.sin(ang) - this.gR[v]) / n;
    }
    const normT = 0.6 / Math.sqrt(Math.max(sumsq, 0.2));
    if (this.norm === 0) this.norm = normT;
    this.norm += (normT - this.norm) * ks;
    const norm = this.norm;

    const shape = c.shape;
    const fm = c.fm * c.fm * 4;
    const ring = c.ring;

    // Filters.
    const w1 = this.walk(MAXV * 3, wStep, kw), w2 = this.walk(MAXV * 3 + 1, wStep, kw);
    const fc1 = Math.min(0.45 * sr, Math.max(20, c.f1cut * Math.pow(2, c.wander * w1)));
    const fc2 = Math.min(0.45 * sr, Math.max(20, c.f2cut * Math.pow(2, c.wander * w2)));
    // Resonance tops out at a Q of 10: enough to sing, not enough to whistle.
    const g1 = Math.tan(Math.PI * fc1 / sr), k1 = 2 / Math.pow(20, c.f1res);
    const g2 = Math.tan(Math.PI * fc2 / sr), k2 = 2 / Math.pow(20, c.f2res);
    const a11 = 1 / (1 + g1 * (g1 + k1)), a12 = g1 * a11, a13 = g1 * a12;
    const a21 = 1 / (1 + g2 * (g2 + k2)), a22 = g2 * a21, a23 = g2 * a22;
    const mode = p.f2mode | 0;
    const fa = this.fa;
    if (mode === 3) {
      const pos = Math.min(0.9999, Math.max(0, c.vowel)) * (VOWELS.length - 1);
      const vi = pos | 0, vf = pos - vi;
      const shift = fc2 / 1000;
      for (let f = 0; f < 3; f++) {
        const hz = VOWELS[vi][f] * Math.pow(VOWELS[vi + 1][f] / VOWELS[vi][f], vf) * shift;
        const g = Math.tan(Math.PI * Math.min(0.45 * sr, Math.max(20, hz)) / sr);
        const a1 = 1 / (1 + g * (g + k2));
        fa[f * 3] = a1; fa[f * 3 + 1] = g * a1; fa[f * 3 + 2] = g * g * a1;
      }
    }
    const routing = c.routing;
    const drive = c.drive, comp = 1 / Math.sqrt(drive);
    // The feedback amount is divided by the gain the loop already has (the
    // drive and the resonant peaks of both filters), so the loop only starts
    // to sing by itself near the top of the Feedback slider, whatever the
    // filters are doing. Without this it howled at the filter peak.
    const peak2 = mode === 3 ? 3 : Math.max(1, 1 / k2);
    const fbAmt = c.feedback / (Math.sqrt(drive) * Math.max(1, 1 / k1) * peak2);
    // The loop is also low-passed, so when it does sing it sings low.
    const kfb = 1 - Math.exp(-TWO_PI * Math.min(1500, 12 * root) / sr);
    const FBN = this.FBN;
    const fbLen = Math.min(FBN - 2, Math.max(2, sr / root));

    // Delay and reverb.
    const DN = this.DN;
    const dTarget = Math.min(DN - 2, p.delayTime * sr);
    const kd = 1 - Math.exp(-1 / (0.15 * sr));
    const dfb = c.delayFb, dmix = c.delayMix;
    for (let k = 0; k < 8; k++) this.rg[k] = Math.pow(10, -3 * this.rlen[k] / (sr * c.revDecay));
    const rmix = c.revMix;
    const vol = c.volume * c.volume * 1.5;
    const bed = c.bed * c.bed;
    const y = this.y, rr = this.rr;

    // ---- audio rate ---------------------------------------------------------
    for (let i = 0; i < n; i++) {
      // Voice swarm.
      let mL = 0, mR = 0;
      let nb = this.last[act[na - 1]];
      for (let j = 0; j < na; j++) {
        const v = act[j];
        let d = this.inc[v] * (1 + fm * nb);
        if (d < 0) d = 0; else if (d > 0.45) d = 0.45;
        let ph = this.ph[v] + d;
        if (ph >= 1) ph -= 1;
        this.ph[v] = ph;

        const saw = 2 * ph - 1 - blep(ph, d);
        let o;
        if (shape < 0.5) {
          const m = shape * 2;
          o = Math.sin(TWO_PI * ph) * (1 - m) + saw * m * 0.8;
        } else {
          const m = shape * 2 - 1;
          let ph2 = ph + 0.5; if (ph2 >= 1) ph2 -= 1;
          const sq = (ph < 0.5 ? 1 : -1) + blep(ph, d) - blep(ph2, d);
          o = saw * (1 - m) * 0.8 + sq * m * 0.6;
        }
        // Neighbours see the raw oscillator, not the ring-modulated one;
        // otherwise the ring products chain around the swarm and collapse to silence.
        const raw = o;
        if (ring > 0) o = o * (1 - ring) + o * nb * ring * 1.5;
        this.last[v] = raw;
        nb = raw;

        const gl = (this.gL[v] += this.dL[v]);
        const gr = (this.gR[v] += this.dR[v]);
        mL += o * gl;
        mR += o * gr;
      }

      // Drive, feedback comb and the two filters, per channel.
      let rp = this.fbw - fbLen; if (rp < 0) rp += FBN;
      const i0 = rp | 0, fr = rp - i0, i1 = i0 + 1 === FBN ? 0 : i0 + 1;
      for (let ch = 0; ch < 2; ch++) {
        const fbuf = this.fb[ch];
        const fbs = (this.fblp[ch] += (fbuf[i0] + (fbuf[i1] - fbuf[i0]) * fr - this.fblp[ch]) * kfb);
        const x = Math.tanh(((ch ? mR : mL) * norm + fbAmt * fbs) * drive) * comp;

        let v3 = x - this.s1b[ch];
        let v1 = a11 * this.s1a[ch] + a12 * v3;
        let v2 = this.s1b[ch] + a12 * this.s1a[ch] + a13 * v3;
        this.s1a[ch] = 2 * v1 - this.s1a[ch];
        this.s1b[ch] = 2 * v2 - this.s1b[ch];
        const lp1 = v2;

        const in2 = lp1 + (x - lp1) * routing; // series -> parallel
        let o2;
        if (mode === 3) {
          o2 = 0;
          for (let f = 0; f < 3; f++) {
            const si = f * 2 + ch, ci = f * 3;
            v3 = in2 - this.fsb[si];
            v1 = fa[ci] * this.fsa[si] + fa[ci + 1] * v3;
            v2 = this.fsb[si] + fa[ci + 1] * this.fsa[si] + fa[ci + 2] * v3;
            this.fsa[si] = 2 * v1 - this.fsa[si];
            this.fsb[si] = 2 * v2 - this.fsb[si];
            o2 += v1 * FORMANT_GAIN[f];
          }
          o2 *= k2 * 3; // constant peak level: resonance narrows the formants without making them louder
        } else {
          v3 = in2 - this.s2b[ch];
          v1 = a21 * this.s2a[ch] + a22 * v3;
          v2 = this.s2b[ch] + a22 * this.s2a[ch] + a23 * v3;
          this.s2a[ch] = 2 * v1 - this.s2a[ch];
          this.s2b[ch] = 2 * v2 - this.s2b[ch];
          o2 = mode === 0 ? v2 : mode === 1 ? v1 : in2 - k2 * v1 - v2;
        }

        const yy = (o2 + routing * lp1) * (1 - 0.4 * routing);
        const hp = yy - this.dcx[ch] + 0.995 * this.dcy[ch];
        this.dcx[ch] = yy; this.dcy[ch] = hp;
        fbuf[this.fbw] = hp;
        y[ch] = hp * bed + (ch ? inR[i] : inL[i]);
      }
      if (++this.fbw === FBN) this.fbw = 0;

      // Cross-fed stereo delay.
      this.dT += (dTarget - this.dT) * kd;
      let dOL, dOR;
      {
        let r = this.dw - this.dT; if (r < 0) r += DN;
        let a = r | 0, f = r - a, b = a + 1 === DN ? 0 : a + 1;
        dOL = this.dbuf[0][a] + (this.dbuf[0][b] - this.dbuf[0][a]) * f;
        r = this.dw - this.dT * 0.75; if (r < 0) r += DN;
        a = r | 0; f = r - a; b = a + 1 === DN ? 0 : a + 1;
        dOR = this.dbuf[1][a] + (this.dbuf[1][b] - this.dbuf[1][a]) * f;
      }
      this.dlp[0] += (dOL - this.dlp[0]) * 0.35;
      this.dlp[1] += (dOR - this.dlp[1]) * 0.35;
      this.dbuf[0][this.dw] = y[0] + dfb * this.dlp[1];
      this.dbuf[1][this.dw] = y[1] + dfb * this.dlp[0];
      if (++this.dw === DN) this.dw = 0;
      const sL = y[0] + dmix * dOL, sR = y[1] + dmix * dOR;

      // Reverb.
      let sum = 0;
      for (let k = 0; k < 8; k++) { rr[k] = this.rbuf[k][this.rw[k]]; sum += rr[k]; }
      sum *= 0.25;
      for (let k = 0; k < 8; k++) {
        const val = rr[k] - sum + (k & 1 ? sR : sL) * 0.5;
        this.rlp[k] += (val - this.rlp[k]) * 0.6;
        this.rbuf[k][this.rw[k]] = this.rlp[k] * this.rg[k];
        if (++this.rw[k] === this.rlen[k]) this.rw[k] = 0;
      }
      const rL = (rr[0] + rr[2] + rr[4] + rr[6]) * 0.35;
      const rR = (rr[1] + rr[3] + rr[5] + rr[7]) * 0.35;

      L[i] = Math.tanh((sL * (1 - 0.5 * rmix) + rL * rmix) * vol);
      R[i] = Math.tanh((sR * (1 - 0.5 * rmix) + rR * rmix) * vol);
    }
    return true;
  }
}

registerProcessor('bed', DroneProcessor);
