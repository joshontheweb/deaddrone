// The sampled piano: recordings of a real grand (the Salamander Grand Piano,
// every third note), pitched to the notes in between. A soft note is quieter
// and duller, like a felted piano played gently.

const NAMES = ['C', 'Ds', 'Fs', 'A'];
const SAMPLES = [{ file: 'A0', note: 21 }];
for (let o = 1; o <= 7; o++) NAMES.forEach((n, i) => SAMPLES.push({ file: `${n}${o}`, note: 12 * (o + 1) + 3 * i }));
SAMPLES.push({ file: 'C8', note: 108 });

export class Piano {
  constructor(ctx, out, dir = 'piano') {
    this.ctx = ctx;
    this.out = out;
    this.buffers = new Map(); // sample note -> AudioBuffer
    this.sounding = new Map(); // note -> [{ src, g }]
    // 0 to 1: a strip of felt between the hammers and the strings. Notes are
    // darker, speak less sharply, and the action can be heard working.
    this.felt = 0;
    // The action: a 90 ms thump of low noise, played under each note.
    const n = Math.floor(0.09 * ctx.sampleRate), x = (this.thump = ctx.createBuffer(1, n, ctx.sampleRate)).getChannelData(0);
    let y = 0;
    for (let i = 0; i < n; i++) { y += (Math.random() * 2 - 1 - y) * 0.08; x[i] = y * Math.min(1, i / 80) * Math.exp(-i / (0.018 * ctx.sampleRate)); }
    // Fetched four at a time, middle of the keyboard first, each tried up to
    // three times: thirty requests at once is more than a small server takes.
    const todo = [...SAMPLES].sort((a, b) => Math.abs(a.note - 62) - Math.abs(b.note - 62));
    const one = async (s) => {
      for (let attempt = 1; ; attempt++) {
        try {
          const res = await fetch(`${dir}/${s.file}.mp3`);
          if (!res.ok) throw new Error(`${s.file}.mp3: ${res.status}`);
          this.buffers.set(s.note, await ctx.decodeAudioData(await res.arrayBuffer()));
          return;
        } catch (e) {
          if (attempt === 3) throw e;
          await new Promise((r) => setTimeout(r, 300 * attempt));
        }
      }
    };
    const worker = async () => { while (todo.length) await one(todo.shift()); };
    this.ready = Promise.all([worker(), worker(), worker(), worker()]);
  }

  on(note, vel = 0.7) {
    let best = null;
    for (const n of this.buffers.keys()) if (best === null || Math.abs(n - note) < Math.abs(best - note)) best = n;
    if (best === null) return; // still loading
    const { ctx } = this, t = ctx.currentTime;
    const src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.buffers.get(best);
    src.playbackRate.value = Math.pow(2, (note - best) / 12);
    lp.type = 'lowpass';
    lp.Q.value = 0.5;
    // 0.3 opens to about 1 kHz at middle C, 0.6 to 2 kHz, 1.0 to 5.5 kHz.
    // Felt takes up to an octave and a half more off the top.
    const felt = this.felt;
    lp.frequency.value = Math.min(16000, 500 * Math.pow(2, vel * 3.5 + (note - 60) / 24 - felt * 1.5));
    const level = LEVEL * Math.pow(vel, 1.5) * (1 + felt * 0.5); // made up for the top that is gone
    if (felt > 0) {
      // The hammer lands through cloth: the note arrives over a few milliseconds.
      g.gain.value = 0;
      g.gain.setTargetAtTime(level, t, 0.001 + felt * 0.006);
      const th = ctx.createBufferSource(), tg = ctx.createGain();
      th.buffer = this.thump;
      th.playbackRate.value = 0.8 + Math.random() * 0.4;
      tg.gain.value = THUMP * felt * (0.6 + vel * 0.8);
      th.connect(tg).connect(this.out);
      th.start(t);
      th.onended = () => tg.disconnect();
    } else g.gain.value = level;
    src.connect(lp).connect(g).connect(this.out);
    src.start(t);
    const v = { src, g };
    src.onended = () => {
      g.disconnect();
      const list = this.sounding.get(note);
      if (list) { const i = list.indexOf(v); if (i >= 0) list.splice(i, 1); }
    };
    if (!this.sounding.has(note)) this.sounding.set(note, []);
    this.sounding.get(note).push(v);
  }

  // Key up: the damper comes down, slower on low notes.
  off(note) {
    const list = this.sounding.get(note);
    if (!list) return;
    const t = this.ctx.currentTime, tc = note < 48 ? 0.35 : 0.22;
    for (const { src, g } of list.splice(0)) {
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0, t, tc);
      src.stop(t + tc * 8);
    }
  }
}

// Loudness of the hardest note; set against the synth patches by measurement.
const LEVEL = 4.5;
// Loudness of the action's thump at full felt.
const THUMP = 0.5;
