// Plays the synth (synth.wasm, built from synth/) on the audio thread. The
// page sends knob settings and notes as messages; a note carries a velocity
// from 0 to 1.
class SynthProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.w = null;
    this.queue = [];
    this.port.onmessage = (e) => this.receive(e.data);
  }

  async receive(m) {
    if (m.type === 'init') {
      const { instance } = await WebAssembly.instantiate(m.bytes, { env: { progress() {}, score_batch() {} } });
      this.w = instance.exports;
      this.w.synth_init(sampleRate);
      for (const q of this.queue) this.apply(q);
      this.queue = [];
      this.port.postMessage({ type: 'ready' });
    } else if (!this.w) {
      this.queue.push(m);
    } else {
      this.apply(m);
    }
  }

  apply(m) {
    const w = this.w;
    switch (m.type) {
      case 'param': w.set_param(m.i, m.v); break;
      case 'patch': m.values.forEach((v, i) => w.set_param(i, v)); break;
      case 'on': w.note_on(m.note, m.vel === undefined ? 0.7 : m.vel); break;
      case 'off': w.note_off(m.note); break;
      case 'panic': w.all_notes_off(); break;
    }
  }

  process(_inputs, outputs) {
    if (!this.w) return true;
    const out = outputs[0];
    const n = out[0].length;
    const ptr = this.w.process(n); // call first: it may grow memory
    const buf = new Float32Array(this.w.memory.buffer, ptr, n);
    for (const ch of out) ch.set(buf);
    return true;
  }
}

registerProcessor('synth', SynthProcessor);
