// Renders the instrument without a browser, to WAV files that can be measured.
//   node test/render.mjs <out-dir>
// Writes piece.wav (a chord loop with notes played over it and the looper
// running) and one <patch>.wav per played-layer patch (single notes, dry).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { BED_DEFAULTS, PATCHES, PIECES, parseSection, parseNote, voicing, tonicHz, tonicMidi, scaleNotes, SCALES } from '../music.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = process.argv[2];
if (!outDir) { console.error('usage: node test/render.mjs <out-dir>'); process.exit(1); }
const SR = 48000, B = 128;

const procs = {};
globalThis.sampleRate = SR;
globalThis.AudioWorkletProcessor = class { constructor() { this.port = { postMessage() {}, onmessage: null }; } };
globalThis.registerProcessor = (name, cls) => { procs[name] = cls; };
for (const f of ['bed-processor.js', 'looper-processor.js']) vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });

const wasm = await WebAssembly.compile(fs.readFileSync(path.join(ROOT, 'synth.wasm')));
async function makeSynth(patch) {
  const w = (await WebAssembly.instantiate(wasm, { env: { progress() {}, score_batch() {} } })).exports;
  const ptr = w.params_json();
  const defs = JSON.parse(new TextDecoder().decode(new Uint8Array(w.memory.buffer, ptr, w.out_len())));
  w.synth_init(SR);
  defs.forEach((d, i) => w.set_param(i, patch[d.id] !== undefined ? patch[d.id] : d.default));
  for (const k of Object.keys(patch)) if (!k.startsWith('_') && !defs.some((d) => d.id === k)) throw new Error(`patch has unknown knob ${k}`);
  return { w, block() { const p = w.process(B); return new Float32Array(w.memory.buffer, p, B); } };
}

function writeWav(file, L, R) {
  const n = L.length, buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
  }
  fs.writeFileSync(file, buf);
}

// --- single notes of each patch, dry
for (const [name, patch] of Object.entries(PATCHES)) {
  const s = await makeSynth(patch);
  const secs = 12, out = new Float32Array(SR * secs);
  const notes = [[0, 57], [4, 64], [8, 73]];
  for (let b = 0; b * B < out.length; b++) {
    const t = b * B / SR;
    for (const [at, n] of notes) {
      if (Math.abs(t - at) < B / SR / 2) s.w.note_on(n);
      if (Math.abs(t - at - 2.5) < B / SR / 2) s.w.note_off(n);
    }
    out.set(s.block().subarray(0, Math.min(B, out.length - b * B)), b * B);
  }
  writeWav(path.join(outDir, name.replace(/\W+/g, '_') + '.wav'), out, out);
}

// --- a piece: bed + played notes + looper, through the shared space
const piece = PIECES[Number(process.argv[3] || 0)];
const tonic = parseNote(piece.key);
const bed = new procs.bed(), looper = new procs.looper();
bed.port.onmessage({ data: { params: { ...BED_DEFAULTS, root: tonicHz(tonic) }, init: true } });
const sec = parseSection(piece.sections[0]);
const setChord = (ch) => bed.port.onmessage({ data: { ratios: voicing(ch, tonic).map((st) => Math.pow(2, st / 12)), deal: true } });
looper.port.onmessage({ data: { len: sec.total, rec: true, keep: 0.8, dark: 0.3 } });
const piano = await makeSynth(PATCHES['Synth piano']), swell = await makeSynth(PATCHES['Bowed swell']);
const scale = scaleNotes(tonic, SCALES[piece.scale], 57, 81);
let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

const secs = 90, total = SR * secs;
const OL = new Float32Array(total), OR = new Float32Array(total);
const busL = new Float32Array(B), busR = new Float32Array(B), loL = new Float32Array(B), loR = new Float32Array(B);
const oL = new Float32Array(B), oR = new Float32Array(B);
let step = -1, nextChord = 0, nextNote = 6, held = [], swellOff = -1;
for (let b = 0; (b + 1) * B <= total; b++) {
  const t = b * B / SR;
  if (t >= nextChord) { step = (step + 1) % sec.steps.length; setChord(sec.steps[step].chord); nextChord += sec.steps[step].hold; }
  if (t >= nextNote && t < secs - 15) {
    for (const n of held) piano.w.note_off(n);
    held = [scale[Math.floor(rnd() * scale.length)]];
    if (rnd() < 0.3) held.push(scale[Math.floor(rnd() * scale.length)]);
    for (const n of held) piano.w.note_on(n);
    nextNote += 1 + rnd() * 2.5;
  }
  if (Math.abs(t - 30) < B / SR / 2) { swell.w.note_on(tonicMidi(tonic) + 31); swellOff = 38; }
  if (swellOff > 0 && t >= swellOff) { swell.w.all_notes_off(); swellOff = -1; }
  if (t > secs - 15) bed.port.onmessage({ data: { params: { volume: BED_DEFAULTS.volume * Math.max(0, (secs - 3 - t) / 12) } } });
  const a = piano.block(), c = swell.block();
  for (let i = 0; i < B; i++) busL[i] = busR[i] = 0.5 * a[i] + 0.4 * c[i];
  looper.process([[busL, busR]], [[loL, loR]]);
  for (let i = 0; i < B; i++) { busL[i] += 0.7 * loL[i]; busR[i] += 0.7 * loR[i]; }
  bed.process([[busL, busR]], [[oL, oR]]);
  OL.set(oL, b * B); OR.set(oR, b * B);
}
writeWav(path.join(outDir, 'piece.wav'), OL, OR);
console.log('rendered', piece.name, 'to', outDir);
