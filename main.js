// The page: pieces and their chord sections, the played layer, the loop, live
// input and sample pads. Sound comes from three audio worklets:
//
//   played layer (sampler.js, ─┐
//     sustain.js, synth.wasm)  │
//   strings and horn layers ───┤
//   live input ─> swell/freeze ┼─> bus ─> bed-processor.js (bed + echo + reverb) ─> out
//   sample pads ───────────────┤    ^
//        └── "into the loop" ──┴─> looper-processor.js
//
import { NOTE_NAMES, SCALES, PATCHES, PIECES, PADS, LIBRARY, BED_DEFAULTS, parseNote, parseChord, parseSection, voicing, tonicHz, chordsInKey, randomSection, randomPiece } from './music.js';
import { DEMO_PIECE, DEMO_SCORE, DEMO_LENGTH } from './demo.js';
import { DEMOS } from './demos.js';
import { Piano } from './sampler.js';
import { Layer, SUSTAINED } from './sustain.js';

const $ = (id) => document.getElementById(id);
const STORE = 'deaddrone.v1';
const clone = (x) => JSON.parse(JSON.stringify(x));

// ------------------------------------------------------------------ controls

// to: 'bed' = a setting of the bed engine, sent to it under the same id.
const CONTROLS = {
  master: [
    { id: 'volume', label: 'Volume', min: 0, max: 1, def: 0.6, to: 'bed', hint: 'Level of everything. Fade in and Fade out move this.' },
    { id: 'f1cut', label: 'Brightness', min: 200, max: 8000, def: 1500, curve: 'log', unit: 'Hz', to: 'bed', wide: true, hint: 'How dark the bed is. The album sits low: most of its sound is below 1 to 2 kHz.' },
    { id: 'fadeTime', label: 'Fade time', min: 1, max: 60, def: 10, curve: 'log', unit: 's', hint: 'How long Fade in and Fade out take. Ten seconds or more: in this music nothing starts or stops suddenly.' },
    { id: 'tune', label: 'Bed tuning', min: -50, max: 50, def: 0, unit: 'cents', hint: 'Shifts the bed flat or sharp, for playing with an instrument that is not at concert pitch. The played layer stays at concert pitch.' },
  ],
  bed: [
    { id: 'bed', label: 'Level', min: 0, max: 1, def: 0.9, to: 'bed', hint: 'Level of the bed alone. It only sounds in sections where Bed is switched on.' },
    { id: 'xfade', label: 'Chord change', min: 0.1, max: 12, def: 3, curve: 'log', unit: 's', to: 'bed', hint: 'How long the bed takes to melt from one chord into the next.' },
    { id: 'voices', label: 'Voices', min: 4, max: 32, def: 18, int: true, to: 'bed', hint: 'How many voices the bed has. More is thicker and smoother; fewer lets you hear each one move.' },
    { id: 'detune', label: 'Detune', min: 0, max: 30, def: 6, unit: 'cents', to: 'bed', hint: 'Spreads the voices slightly apart so they beat against each other.' },
    { id: 'drift', label: 'Pitch drift', min: 0, max: 40, def: 5, unit: 'cents', to: 'bed', hint: 'Each voice wanders in pitch by itself.' },
    { id: 'ampDrift', label: 'Breathing', min: 0, max: 1, def: 0.5, to: 'bed', hint: 'Each voice slowly swells and fades by itself.' },
    { id: 'shape', label: 'Wave', min: 0, max: 1, def: 0.28, to: 'bed', hint: 'Sine at the left, saw in the middle, square at the right.' },
    { id: 'tilt', label: 'Bass weight', min: 0, max: 2, def: 1.5, to: 'bed', hint: 'How much quieter the higher voices are than the low ones.' },
  ],
  space: [
    { id: 'revMix', label: 'Reverb', min: 0, max: 1, def: 0.5, to: 'bed', hint: 'How much of everything goes into the reverb. High settings blur separate notes into one sound, which is most of this style.' },
    { id: 'revDecay', label: 'Reverb length', min: 1, max: 60, def: 14, curve: 'log', unit: 's', to: 'bed', hint: 'How long the reverb rings. Past ten seconds a note you played a while ago is still there under the next one, so play fewer of them.' },
    { id: 'delayMix', label: 'Echo', min: 0, max: 1, def: 0.15, to: 'bed', hint: 'Level of the echo. A little makes single piano notes answer themselves.' },
    { id: 'delayTime', label: 'Echo time', min: 0.05, max: 2, def: 0.6, curve: 'log', unit: 's', to: 'bed', hint: 'Time between echoes.' },
  ],
  layers: [
    { id: 'celloLevel', label: 'Cello', min: 0, max: 1, def: 0.5, hint: 'Level of the cello section, which plays the low notes of the chord by itself in sections where Cello is switched on. Real strings under the bed make it sound played rather than generated.' },
    { id: 'violaLevel', label: 'Viola', min: 0, max: 1, def: 0.5, hint: 'Level of the viola section, which plays the middle of the chord in sections where Viola is switched on.' },
    { id: 'hornLevel', label: 'Horn', min: 0, max: 1, def: 0.4, hint: 'Level of the two horns, in sections where Horn is switched on. Quiet and far back in the reverb they add warmth; loud, they take over.' },
    { id: 'guitarLevel', label: 'Guitar', min: 0, max: 1, def: 0.5, hint: 'Level of the electric guitar, in sections where Guitar is switched on. Each note has no pick at its start: it swells in from nothing and is held, as with a volume pedal or a bow on the string.' },
    { id: 'voicesLevel', label: 'Voices', min: 0, max: 1, def: 0.35, hint: 'Level of the voices, in sections where Voices is switched on: a small choir of men and women singing "oo" on notes of the chord, kept dark and quiet. Low in the mix it reads as breath in the chord more than as singing.' },
    { id: 'layerMove', label: 'Coming and going', min: 0, max: 1, def: 0.5, hint: 'How often each voice of these layers lets its note go and comes back on another note of the chord. At zero they hold; higher, the chord keeps shifting inside without changing.' },
  ],
  played: [
    { id: 'playedLevel', label: 'Level', min: 0, max: 1, def: 0.5, hint: 'Level of what the keys play. Taking it down after a phrase pushes the phrase into the distance.' },
    { id: 'octave', label: 'Octave', min: -2, max: 2, def: 0, int: true, hint: 'Moves the keys up or down by octaves. Single low notes anchor a chord; high ones sit on top like bells.' },
    { id: 'touch', label: 'Touch', min: 0.1, max: 1, def: 0.55, hint: 'How hard the computer keys strike: soft notes are quieter and duller. Hold Shift for a harder note. On-screen keys are harder towards their lower edge; a MIDI keyboard sends its own.' },
    { id: 'felt', label: 'Felt', min: 0, max: 1, def: 0, hint: 'Piano only. Puts felt between the hammers and the strings: notes get darker and speak less sharply, and the thump of the action can be heard under each one. Zero is the plain grand.' },
    { id: 'touchVar', label: 'Unevenness', min: 0, max: 0.4, def: 0.12, hint: 'How much each computer-key note differs from the last, so a run of notes is not all the same strength.' },
  ],
  loop: [
    { id: 'loopLevel', label: 'Level', min: 0, max: 1, def: 0.7, hint: 'Level of the loop.' },
    { id: 'keep', label: 'Kept each pass', min: 0, max: 1, def: 0.8, pct: true, hint: 'How much of the old sound survives each time round. 100% never fades; 80% is gone in about ten passes.' },
    { id: 'dark', label: 'Dulled each pass', min: 0, max: 1, def: 0.3, pct: true, hint: 'How much top the old sound loses each time round.' },
    { id: 'wobble', label: 'Tape wobble', min: 0, max: 1, def: 0.25, hint: 'The tape speed wavers, so the pitch of the loop drifts a little, and a little more each pass. Full is about a fifth of a semitone.' },
    { id: 'hiss', label: 'Tape hiss', min: 0, max: 1, def: 0.3, hint: 'Tape noise under the loop. A little fills the silences, so they sound like a room and not like nothing.' },
    { id: 'loopLen', label: 'Length', min: 2, max: 60, def: 15, curve: 'log', unit: 's', hint: 'Used when the length does not follow the section.' },
  ],
  input: [
    { id: 'inputGain', label: 'Gain', min: 0, max: 2, def: 1, hint: 'Level of the live input and of frozen sounds together.' },
    { id: 'swellTime', label: 'Swell time', min: 0.1, max: 4, def: 1.2, curve: 'log', unit: 's', hint: 'With "swell notes in" ticked, how long each new note takes to rise from nothing. Around a second turns a plucked guitar into something bowed.' },
    { id: 'freezeLevel', label: 'Frozen level', min: 0, max: 1.5, def: 0.8, hint: 'Level of frozen sounds.' },
    { id: 'freezeRelease', label: 'Frozen fade-out', min: 0.5, max: 20, def: 6, curve: 'log', unit: 's', hint: 'How long a frozen sound takes to go when you let it go. Long fades let the next thing arrive before the last has left.' },
  ],
};
const DEFS = Object.fromEntries(Object.values(CONTROLS).flat().map((d) => [d.id, d]));

// ------------------------------------------------------------------- state

const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } })();
const state = {
  v: Object.fromEntries(Object.values(DEFS).map((d) => [d.id, saved.v && saved.v[d.id] !== undefined ? saved.v[d.id] : d.def])),
  // The demo song is always the first piece, as written, and the one showing after a reload.
  pieces: [clone(DEMO_PIECE), ...(saved.pieces ? saved.pieces.filter((p) => !p.demo) : clone(PIECES))],
  cur: 0,
  patch: saved.patch || 'Piano',
  takes: saved.takes || [],
  userPatches: saved.userPatches || {},
  // A pad without a name plays its built-in recording (PADS in music.js), or
  // the library recording whose file is in `lib`; one with a name plays the
  // recording the user gave it.
  pads: Array.from({ length: 8 }, (_, i) => {
    const sp = saved.pads && saved.pads[i];
    return sp && (sp.name || sp.set) ? { name: '', speed: 1, loop: true, level: 0.7, ...sp } : builtinPad(i);
  }),
  flags: { playedToLoop: true, inputToLoop: true, samplesToLoop: false, loopFollow: true, swell: false, ...saved.flags },
  ride: saved.ride || 'bed',
};
if (state.cur >= state.pieces.length) state.cur = 0;
// A session that ended on a fade-out should not come back silent.
if (state.v.volume < 0.1) state.v.volume = DEFS.volume.def;
let saveTimer = 0;
function builtinPad(i) { const b = PADS[i]; return { name: '', speed: b.speed, loop: b.loop, level: b.level, set: 1 }; }
// The recording on a pad that is not the user's own: the one chosen from the library, or the one it came with.
// While a demo plays, a pad can carry a library recording the demo asks for;
// the performer's own pad is untouched and comes back when the demo stops.
const demoPads = {}; // pad -> its settings for the demo
const padM = (i) => demoPads[i] || state.pads[i];
async function setDemoPads(map) {
  const todo = new Set([...Object.keys(demoPads), ...Object.keys(map || {})].map(Number));
  for (const i of todo) {
    padStop(i);
    const b = map && LIBRARY.find((x) => x.file === map[i]);
    if (b) demoPads[i] = { name: '', lib: b.file, speed: b.speed, loop: b.loop, level: b.level, set: 1 }; else delete demoPads[i];
    padRt[i].buffer = null;
  }
  await Promise.all([...todo].map((i) => loadPadBuffer(i)));
}
function padDef(i) { const m = padM(i); return (m.lib && LIBRARY.find((x) => x.file === m.lib)) || PADS[i]; }
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => localStorage.setItem(STORE, JSON.stringify(state)), 300);
}
const piece = () => state.pieces[state.cur];
const allPatches = () => ({ ...PATCHES, ...state.userPatches });

// The layers that play a section's chord by themselves, and which of them are
// on in each section (the bed alone unless the piece says otherwise).
const LAYERS = [
  ['bed', 'Bed', 'the bed: the synthesised chord underneath'],
  ['cello', 'Cello', 'a cello section on the low notes of the chord'],
  ['viola', 'Viola', 'a viola section on the middle of the chord'],
  ['horn', 'Horn', 'two horns'],
  ['guitar', 'Guitar', 'an electric guitar whose notes swell in with no pick'],
  ['voices', 'Voices', 'a small choir singing "oo", dark and far back'],
];
const secLayers = (p, i) => (p.layers && p.layers[i]) || ['bed'];
function setSecLayers(p, i, list) {
  p.layers = p.sections.map((_, k) => secLayers(p, k));
  p.layers[i] = list;
}

// ------------------------------------------------------------------- audio

let ctx = null, bed, looper, inputFx, bedMix = 1, bus, loopIn, looperGain, playedGain, playedSend, inputGain, inputSend, sampleBus, sampleSend, analyser;
let wasmBytes, PARAMS;
const synths = {}; // patch name -> node
const layers = {}; // cello, viola, horn, guitar, voices

// Anything that needs the sound calls ensure(): the Start button, a note key,
// a pad, Play. It answers whether the sound is on.
let startP = null;
function ensure() {
  if (ctx) return Promise.resolve(true);
  return startP || (startP = start().then(() => { startP = null; return !!ctx; }));
}
async function start() {
  $('start').disabled = true;
  try {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    await Promise.all(['bed-processor.js', 'looper-processor.js', 'synth-worklet.js', 'input-processor.js'].map((f) => ctx.audioWorklet.addModule(f)));
    wasmBytes = await (await fetch('synth.wasm')).arrayBuffer();
    const w = (await WebAssembly.instantiate(wasmBytes, { env: { progress() {}, score_batch() {} } })).instance.exports;
    const ptr = w.params_json(); // call before touching memory: it may grow
    PARAMS = JSON.parse(new TextDecoder().decode(new Uint8Array(w.memory.buffer, ptr, w.out_len())));
  } catch (e) {
    $('msg').textContent = `Could not start the sound: ${e.message}`;
    $('start').disabled = false;
    ctx = null;
    return;
  }
  const stereo = { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' };
  bed = new AudioWorkletNode(ctx, 'bed', stereo);
  looper = new AudioWorkletNode(ctx, 'looper', stereo);
  const gain = (g = 1) => { const n = ctx.createGain(); n.gain.value = g; return n; };
  bus = gain(); loopIn = gain(); looperGain = gain(state.v.loopLevel);
  playedGain = gain(state.v.playedLevel); playedSend = gain(state.flags.playedToLoop ? 1 : 0);
  inputGain = gain(state.v.inputGain); inputSend = gain(state.flags.inputToLoop ? 1 : 0);
  sampleBus = gain(); sampleSend = gain(state.flags.samplesToLoop ? 1 : 0);
  analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
  bus.connect(bed).connect(ctx.destination);
  loopIn.connect(looper).connect(looperGain).connect(bus);
  playedGain.connect(bus); playedGain.connect(playedSend).connect(loopIn);
  inputGain.connect(bus); inputGain.connect(inputSend).connect(loopIn); inputGain.connect(analyser);
  sampleBus.connect(bus); sampleBus.connect(sampleSend).connect(loopIn);
  // The live input goes through swell and freeze; the played layer and the
  // pads are only listened to there, so that they can be frozen too.
  inputFx = new AudioWorkletNode(ctx, 'input-fx', { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });
  inputFx.connect(inputGain);
  playedGain.connect(inputFx, 0, 1); sampleBus.connect(inputFx, 0, 1);
  inputFx.port.postMessage({ swell: state.flags.swell, time: state.v.swellTime, level: state.v.freezeLevel, release: state.v.freezeRelease });
  inputFx.port.onmessage = (e) => { frozen = e.data.frozen; showFrozen(); };
  for (const [id, name, n] of [['cello', 'Cello', 3], ['viola', 'Viola', 3], ['horn', 'Horn', 2], ['guitar', 'Guitar', 2], ['voices', 'Voices', 3]]) {
    const l = layers[id] = new Layer(ctx, bus, name, n);
    l.setLevel(state.v[`${id}Level`]);
    l.setMove(state.v.layerMove);
    l.inst.ready.catch((e) => { $('msg').textContent = `Could not load the ${id} recordings: ${e.message}`; });
  }
  setInterval(() => { for (const l of Object.values(layers)) l.tick(); }, 250);

  const params = { ...BED_DEFAULTS };
  for (const d of Object.values(DEFS)) if (d.to === 'bed') params[d.id] = state.v[d.id];
  params.f2cut = 2 * params.f1cut;
  params.root = tonicHz(parseNote(piece().key), state.v.tune);
  bedMix = secLayers(piece(), 0).includes('bed') ? 1 : 0;
  params.bed *= bedMix;
  bed.port.postMessage({ params, init: true });
  looper.port.postMessage({ keep: state.v.keep, dark: state.v.dark, wobble: state.v.wobble, hiss: state.v.hiss, len: state.v.loopLen });
  looper.port.onmessage = (e) => { $('loopBar').style.width = `${e.data.pos * 100}%`; $('loopBar').style.opacity = e.data.peak > 1e-4 ? 1 : 0.35; };

  getSynth(state.patch);
  stats.t0 = ctx.currentTime;
  for (let i = 0; i < 8; i++) padRt[i].loading = loadPadBuffer(i);
  $('start').hidden = true;
  buildTaps();
  gotoSection(0);
  requestAnimationFrame(frame);
  // The sound comes up from nothing rather than starting at full level.
  const to = state.v.volume > 0.05 ? state.v.volume : DEFS.volume.def;
  setValue('volume', 0);
  fadeTo(to, 3);
}

// An instrument has on(note, velocity) and off(note). 'Piano' is the sampled
// piano, Cello, Viola, Horn, Guitar and Voices are the layers' recordings
// played by hand;
// every other name is a synth patch.
const SAMPLED = ['Piano', ...Object.keys(SUSTAINED)];
function getSynth(name) {
  if (!SAMPLED.includes(name) && !allPatches()[name]) name = 'Piano';
  if (!synths[name] && SUSTAINED[name]) {
    synths[name] = layers[name.toLowerCase()].inst.into(playedGain);
  } else if (!synths[name] && name === 'Piano') {
    synths[name] = new Piano(ctx, playedGain);
    synths[name].felt = state.v.felt;
    synths[name].ready.catch((e) => { $('msg').textContent = `Could not load the piano: ${e.message}`; });
  } else if (!synths[name]) {
    const patch = allPatches()[name];
    const node = new AudioWorkletNode(ctx, 'synth', { numberOfInputs: 0, outputChannelCount: [1] });
    // The patch's own echo and reverb stay off: everything shares the bed's.
    const values = PARAMS.map((d) => (d.id === 'reverb_mix' || d.id === 'delay_mix' ? 0 : patch[d.id] !== undefined ? patch[d.id] : d.default));
    node.port.postMessage({ type: 'init', bytes: wasmBytes.slice(0) });
    node.port.postMessage({ type: 'patch', values });
    node.connect(playedGain);
    synths[name] = {
      node,
      on: (note, vel) => node.port.postMessage({ type: 'on', note, vel }),
      off: (note) => node.port.postMessage({ type: 'off', note }),
    };
  }
  return synths[name];
}

// ---------------------------------------------------------------- sliders

const sliders = {};
function toNorm(d, x) {
  return d.curve === 'log' ? Math.log(x / d.min) / Math.log(d.max / d.min) : (x - d.min) / (d.max - d.min);
}
function fromNorm(d, n) {
  const x = d.curve === 'log' ? d.min * Math.pow(d.max / d.min, n) : d.min + n * (d.max - d.min);
  return d.int ? Math.round(x) : x;
}
function fmt(d, x) {
  if (d.pct) return `${Math.round(x * 100)}%`;
  const s = d.int ? String(x) : Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2);
  return d.unit ? `${s} ${d.unit}` : s;
}
function buildControls(hostId, defs) {
  const host = $(hostId);
  for (const d of defs) {
    const el = document.createElement('div');
    el.className = `ctl${d.wide ? ' wide' : ''}`;
    if (d.hint) el.title = d.hint;
    el.innerHTML = `<div class="head"><span>${d.label}</span><span class="val"></span></div><input type="range" min="0" max="1000" step="1" aria-label="${d.label}">`;
    const input = el.querySelector('input'), val = el.querySelector('.val');
    input.addEventListener('input', () => setValue(d.id, fromNorm(d, input.value / 1000), true));
    input.addEventListener('dblclick', () => setValue(d.id, d.def, true));
    sliders[d.id] = { input, val };
    host.appendChild(el);
    showValue(d.id);
  }
}
function showValue(id) {
  const d = DEFS[id], s = sliders[id];
  s.input.value = Math.round(toNorm(d, state.v[id]) * 1000);
  s.val.textContent = fmt(d, state.v[id]);
}
function setValue(id, x, byHand) {
  const d = DEFS[id];
  state.v[id] = Math.min(d.max, Math.max(d.min, x));
  showValue(id);
  save();
  if (id === 'volume' && byHand) stopFade();
  if (byHand) log('set', { id, value: state.v[id] });
  if (id === 'octave') renderKeys();
  if (!ctx) return;
  if (d.to === 'bed') {
    const params = { [id]: id === 'bed' ? state.v.bed * bedMix : state.v[id] };
    if (id === 'f1cut') params.f2cut = 2 * state.v[id];
    bed.port.postMessage({ params });
  }
  const t = ctx.currentTime;
  if (id === 'tune') bed.port.postMessage({ params: { root: tonicHz(parseNote(piece().key), state.v.tune) } });
  if (id === 'felt' && synths.Piano) synths.Piano.felt = state.v[id];
  if (id === 'playedLevel') playedGain.gain.setTargetAtTime(state.v[id], t, 0.03);
  if (id === 'loopLevel') looperGain.gain.setTargetAtTime(state.v[id], t, 0.03);
  if (id === 'inputGain') inputGain.gain.setTargetAtTime(state.v[id], t, 0.03);
  if (id === 'keep' || id === 'dark' || id === 'wobble' || id === 'hiss') looper.port.postMessage({ [id]: state.v[id] });
  if (id === 'loopLen') syncLoopLen();
  if (id.endsWith('Level') && layers[id.slice(0, -5)]) layers[id.slice(0, -5)].setLevel(state.v[id]);
  if (id === 'layerMove') for (const l of Object.values(layers)) l.setMove(state.v[id]);
  if (id === 'swellTime') inputFx.port.postMessage({ time: state.v[id] });
  if (id === 'freezeLevel') inputFx.port.postMessage({ level: state.v[id] });
  if (id === 'freezeRelease') inputFx.port.postMessage({ release: state.v[id] });
}

// The layers of the section that is playing drift in and out over `secs`.
let bedTimer = 0;
function applyLayers(secs = Math.max(2, state.v.xfade * 1.5)) {
  if (!ctx) return;
  const on = secLayers(piece(), seq.sec);
  for (const [id, l] of Object.entries(layers)) l.setOn(on.includes(id), secs);
  const target = on.includes('bed') ? 1 : 0, from = bedMix, t0 = performance.now();
  clearInterval(bedTimer);
  if (from === target) return;
  bedTimer = setInterval(() => {
    const x = Math.min(1, (performance.now() - t0) / (secs * 1000));
    bedMix = from + (target - from) * x;
    bed.port.postMessage({ params: { bed: state.v.bed * bedMix } });
    if (x >= 1) clearInterval(bedTimer);
  }, 50);
}

// Fades.
let fadeTimer = 0, fadeLevel = 0;
function stopFade() { clearInterval(fadeTimer); fadeTimer = 0; }
function fadeTo(target, secs = state.v.fadeTime) {
  stopFade();
  const from = state.v.volume, t0 = performance.now(), dur = secs * 1000;
  fadeTimer = setInterval(() => {
    const x = Math.min(1, (performance.now() - t0) / dur);
    setValue('volume', from + (target - from) * x);
    if (x >= 1) stopFade();
  }, 50);
}

// --------------------------------------------------------------- sequencer

// What the performer has been doing lately, for the suggestions in the bar at the bottom.
const stats = { notes: [], secSince: 0, recSince: 0, recEver: false, padEver: false, t0: 0 };
const seq = { sec: 0, step: 0, t0: 0, end: Infinity, hold: false, parsed: null, chord: null };

function gotoSection(i) {
  const p = piece();
  if (i < 0 || i >= p.sections.length) return;
  log('section', { value: i });
  seq.sec = i;
  const parsed = parseSection(p.sections[seq.sec]);
  markSection();
  if (parsed.error) { $('nowInfo').textContent = parsed.error; return; }
  seq.parsed = parsed;
  seq.step = -1;
  if (ctx) { stats.secSince = ctx.currentTime; advance(); syncLoopLen(); applyLayers(); }
}
function advance(onTime) {
  const steps = seq.parsed.steps;
  seq.step = (seq.step + 1) % steps.length;
  // Counting from where the last chord was due to end keeps a loop from drifting late.
  seq.t0 = onTime && ctx.currentTime - seq.end < 0.1 ? seq.end : ctx.currentTime;
  seq.end = steps.length > 1 ? seq.t0 + steps[seq.step].hold : Infinity;
  setChord(steps[seq.step].chord);
}
function setChord(chord) {
  const tonic = parseNote(piece().key);
  seq.chord = chord;
  bed.port.postMessage({ ratios: voicing(chord, tonic).map((st) => Math.pow(2, st / 12)), deal: true });
  const pcs = chord.intervals.map((i) => (chord.root + i) % 12);
  for (const l of Object.values(layers)) l.setChord(pcs, chord.root, state.v.xfade);
  $('now').textContent = chord.name;
  if (piece().scale === 'Chord notes') renderKeys(); else markKeys();
}
function syncLoopLen() {
  if (!ctx) return;
  const loops = seq.parsed && seq.parsed.steps.length > 1;
  if (state.flags.loopFollow && loops) {
    state.v.loopLen = Math.min(DEFS.loopLen.max, Math.max(DEFS.loopLen.min, seq.parsed.total));
    showValue('loopLen');
    save();
  }
  looper.port.postMessage({ len: state.v.loopLen });
}
setInterval(() => { if (ctx && seq.parsed && !seq.hold && ctx.currentTime >= seq.end) advance(true); }, 30);

// A lamp for each source, so that what is being heard can be seen. Each is a
// peak meter on that source before the echo, the reverb and the volume.
const LAMPS = [
  ['bed', 'Bed', 'The bed: lit while this section has the Bed layer switched on, as long as the Bed level.'],
  ['cello', 'Cello', 'The cello layer playing the chord by itself.'],
  ['viola', 'Viola', 'The viola layer playing the chord by itself.'],
  ['horn', 'Horn', 'The horn layer playing the chord by itself.'],
  ['guitar', 'Guitar', 'The guitar layer playing the chord by itself.'],
  ['voices', 'Voices', 'The voices singing the chord by themselves.'],
  ['played', 'Played', 'What the keys are playing.'],
  ['loop', 'Loop', 'What is on the loop. It goes on moving after you stop playing and sinks a little on every pass.'],
  ['pads', 'Pads', 'The sample pads.'],
  ['input', 'Input', 'The live input and anything that is frozen.'],
];
const lamps = {}, taps = {};
for (const [id, label, about] of LAMPS) {
  const el = document.createElement('div');
  el.className = 'lamp';
  el.dataset.name = `Sounding: ${label}`;
  el.dataset.info = `${about} The lamps show what is making the sound you hear.`;
  el.innerHTML = `<span>${label}</span><div class="meter"><i></i></div>`;
  $('lamps').appendChild(el);
  lamps[id] = { el, bar: el.querySelector('i'), x: 0 };
}
function buildTaps() {
  const tap = (node) => { const a = ctx.createAnalyser(); a.fftSize = 2048; node.connect(a); return a; };
  taps.played = tap(playedGain); taps.loop = tap(looperGain); taps.pads = tap(sampleBus); taps.input = analyser;
  for (const [id, l] of Object.entries(layers)) taps[id] = tap(l.level);
}
const tapBuf = new Float32Array(2048);
function showLamps() {
  for (const [id, lamp] of Object.entries(lamps)) {
    let x;
    if (id === 'bed') x = Math.min(1, bedMix * state.v.bed);
    else {
      const a = taps[id];
      const buf = tapBuf.subarray(0, a.fftSize);
      a.getFloatTimeDomainData(buf);
      let pk = 0;
      for (let i = 0; i < buf.length; i++) pk = Math.max(pk, Math.abs(buf[i]));
      // -66 dB to -6 dB across the meter, falling back slowly
      x = Math.max(Math.min(1, Math.max(0, (20 * Math.log10(pk + 1e-9) + 66) / 60)), lamp.x - 0.012);
    }
    lamp.x = x;
    lamp.bar.style.width = `${x * 100}%`;
    lamp.el.classList.toggle('lit', x > 0.04);
  }
  $('lamps').lastChild.firstChild.textContent = frozen ? `Frozen ${frozen}` : 'Input';
  const now = ctx.currentTime;
  for (const rt of padRt) {
    if (!rt.el) continue;
    const p = rt.playing;
    rt.el.querySelector('.sweep').style.width = p ? `${(p.loop ? ((now - p.t0) % p.dur) / p.dur : Math.min(1, (now - p.t0) / p.dur)) * 100}%` : '0';
  }
}

function frame() {
  markStep();
  showLamps();
  if (seq.parsed) {
    const steps = seq.parsed.steps, s = steps[seq.step];
    const held = steps.length === 1;
    const x = held || !s ? 0 : Math.min(1, (ctx.currentTime - seq.t0) / s.hold);
    $('stepBar').style.width = `${x * 100}%`;
    $('nowInfo').textContent = `Section ${seq.sec + 1} of ${piece().sections.length} · ` +
      (held ? 'held until you move on' : `chord ${seq.step + 1} of ${steps.length} · ${seq.parsed.total} s loop`) + (seq.hold ? ' · holding' : '') + playNote;
  }
  if (inputStream) {
    const buf = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(buf);
    let pk = 0;
    for (let i = 0; i < buf.length; i++) pk = Math.max(pk, Math.abs(buf[i]));
    $('inputMeter').style.width = `${Math.min(100, pk * 100)}%`;
    $('inputMeter').style.background = pk > 0.95 ? 'var(--warn)' : 'var(--on)';
  }
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ pieces

// A section is kept as text ("A 6, C#m 3"); the chord blocks are another way
// of writing the same text.
let sel = null;            // { sec, step }: the chord whose editor is open
let shownStep = '';
const QUALS = [
  ['', 'major', 'Major: bright and settled.'],
  ['m', 'minor', 'Minor: darker.'],
  ['5', 'fifth', 'A fifth: the root and the fifth with no third, so neither major nor minor. Open and still; the safest chord to hold for a long time or to end on.'],
  ['sus', 'sus4', 'Sus4: the fourth in place of the third, so the chord hangs unresolved. Good just before coming home.'],
  ['sus2', 'sus2', 'Sus2: the second in place of the third. Open like a fifth, with a little more colour.'],
  ['6', '6', 'Major with an added sixth: soft, a little nostalgic.'],
  ['7', '7', 'Seventh: it wants to move on to another chord, so it is restless when held for long.'],
  ['maj7', 'maj7', 'Major seventh: wistful; the seventh rubs gently against the root.'],
  ['m7', 'm7', 'Minor seventh: softer than plain minor.'],
  ['add9', 'add9', 'Major with the ninth on top: wide and glowing.'],
  ['madd9', 'm add9', 'Minor with the ninth on top: dark with one bright note.'],
];
const splitChord = (name) => { const m = /^([A-G][#b]?)(.*)$/.exec(name); return [m[1], m[2]]; };
const stepsText = (steps) => steps.length === 1 ? steps[0].name : steps.map((x) => `${x.name} ${x.hold}`).join(', ');
// The notes two chords have in common, as names.
function sharedNotes(a, b) {
  const pcs = (c) => new Set(c.intervals.map((i) => (c.root + i) % 12));
  const B = pcs(b);
  return [...pcs(a)].filter((x) => B.has(x)).map((x) => NOTE_NAMES[x]);
}
const clampHold = (x) => Math.min(120, Math.max(0.5, Math.round(x * 2) / 2));

// The major and minor chords that belong to the piece's key.
const keyChords = (p) => chordsInKey(p.key, p.scale);

// Rolling a section: a random chord loop in the piece's key takes its place.
// What was there is kept, so a roll can be taken back.
const rolled = new WeakMap(); // piece -> { section number: [earlier texts] }
const rollHistory = (p, i) => { if (!rolled.has(p)) rolled.set(p, {}); const h = rolled.get(p); return h[i] || (h[i] = []); };
function rollSection(i) {
  const p = piece();
  rollHistory(p, i).push(p.sections[i]);
  if (sel && sel.sec === i) sel = null;
  setSection(i, parseSection(randomSection(p.key, p.scale, Math.random, p.sections[i])).steps.map((x) => ({ name: x.chord.name, hold: x.hold })));
}
function unrollSection(i) {
  const p = piece(), h = rollHistory(p, i);
  if (!h.length) return;
  p.sections[i] = h.pop();
  if (sel && sel.sec === i) sel = null;
  save();
  applyParsed(i, parseSection(p.sections[i]));
  renderPiece();
}

// An edit to the section that is playing is heard straight away.
function applyParsed(i, r) {
  if (r.error || i !== seq.sec || !seq.parsed) return;
  seq.parsed = r;
  seq.step = Math.min(Math.max(seq.step, 0), r.steps.length - 1);
  if (!ctx) return;
  const st = r.steps[seq.step];
  if (!seq.chord || st.chord.name !== seq.chord.name) setChord(st.chord);
  seq.end = r.steps.length > 1 ? seq.t0 + st.hold : Infinity;
  syncLoopLen();
}
function setSection(i, steps) {
  piece().sections[i] = stepsText(steps);
  save();
  applyParsed(i, parseSection(piece().sections[i]));
  renderPiece();
}
function removeSection(i) {
  const p = piece();
  if (p.sections.length < 2) return;
  p.sections.splice(i, 1);
  if (p.layers) p.layers.splice(i, 1);
  rolled.delete(p);
  sel = null;
  save(); renderPiece();
  if (seq.sec >= p.sections.length) gotoSection(p.sections.length - 1);
  else if (seq.sec === i) gotoSection(i);
}

function renderPiece() {
  const p = piece();
  $('piece').innerHTML = state.pieces.map((q, i) => `<option value="${i}">${q.name.replace(/[<&]/g, '')}</option>`).join('');
  $('piece').value = state.cur;
  $('pieceName').value = p.name;
  $('key').value = p.key;
  $('scale').value = p.scale;
  $('delPiece').disabled = state.pieces.length < 2;
  const host = $('sections');
  host.innerHTML = '';
  p.sections.forEach((text, i) => {
    const first = parseSection(text);
    const typed = !!first.error; // a section that cannot be read is shown as text to be put right
    const row = document.createElement('div');
    row.className = 'sec';
    row.innerHTML = `<div class="line"><button title="Go to this section">${i + 1}</button><div class="mid"></div><span class="dim"></span>` +
      `<button class="roll" data-name="Roll section ${i + 1}" title="Replace this section with a random chord loop in the piece's key. Each one is two to four chords that hand a note on to the next, with lengths that are not all the same, 10 to 23 seconds in all. Keep pressing until one sounds right, then change what you like.">Roll</button>` +
      `<button class="unroll" data-name="Take back" title="Bring back the chords this section had before the last roll.">Back</button></div>`;
    const [btn, mid, info, roll, unroll] = row.firstChild.children;
    roll.addEventListener('click', () => rollSection(i));
    unroll.hidden = !rollHistory(p, i).length;
    unroll.addEventListener('click', () => unrollSection(i));
    const describe = (r) => {
      info.className = r.error ? 'err' : 'dim';
      info.textContent = r.error ? r.error : r.steps.length > 1 ? `${r.total} s loop` : 'held';
    };
    describe(first);
    btn.addEventListener('click', () => gotoSection(i));
    const lay = document.createElement('div');
    lay.className = 'lay';
    for (const [id, label, what] of LAYERS) {
      const b = document.createElement('button');
      b.textContent = label;
      if (secLayers(p, i).includes(id)) b.className = 'on';
      b.dataset.name = `${label} in section ${i + 1}`;
      b.title = `Whether section ${i + 1} has ${what}. A layer that is switched on drifts in over a few seconds when the section starts, one voice at a time, and drifts out when you move to a section without it. Give sections different layers: that is what makes a piece go somewhere.`;
      b.addEventListener('click', () => {
        const cur = secLayers(p, i);
        setSecLayers(p, i, cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
        save(); renderPiece();
        if (i === seq.sec) applyLayers(3);
      });
      lay.appendChild(b);
    }
    row.appendChild(lay);
    if (typed) {
      const input = document.createElement('input');
      input.type = 'text'; input.spellcheck = false; input.setAttribute('aria-label', `Section ${i + 1} chords`);
      input.value = text;
      input.addEventListener('input', () => {
        p.sections[i] = input.value;
        save();
        const r = parseSection(input.value);
        describe(r);
        applyParsed(i, r);
      });
      input.addEventListener('change', () => { if (!parseSection(input.value).error) renderPiece(); });
      input.addEventListener('keydown', (e) => { if (e.key === 'Backspace' && input.value === '') removeSection(i); });
      mid.appendChild(input);
    } else {
      const steps = first.steps.map((x) => ({ name: x.chord.name, hold: x.hold }));
      const loop = steps.length > 1;
      mid.className = 'mid chords';
      steps.forEach((st, k) => {
        const el = document.createElement('div');
        el.className = 'chord' + (sel && sel.sec === i && sel.step === k ? ' sel' : '');
        el.dataset.at = `${i}:${k}`;
        el.style.flexGrow = loop ? st.hold : 1;
        el.title = loop ? 'Click to change this chord; drag its right edge to make it longer or shorter' : 'Click to change this chord';
        el.innerHTML = `<b>${st.name}</b><span>${loop ? `${st.hold} s` : 'held'}</span>${loop ? '<i class="grip"></i>' : ''}`;
        el.addEventListener('click', () => { sel = sel && sel.sec === i && sel.step === k ? null : { sec: i, step: k }; renderPiece(); });
        if (loop) {
          const grip = el.lastChild;
          grip.addEventListener('click', (e) => e.stopPropagation());
          grip.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            grip.setPointerCapture(e.pointerId);
            const x0 = e.clientX, h0 = st.hold, pxPerSec = Math.max(4, el.getBoundingClientRect().width / h0);
            const move = (ev) => {
              st.hold = clampHold(h0 + (ev.clientX - x0) / pxPerSec);
              el.style.flexGrow = st.hold;
              el.children[1].textContent = `${st.hold} s`;
            };
            const up = () => { grip.removeEventListener('pointermove', move); if (st.hold !== h0) setSection(i, steps); };
            grip.addEventListener('pointermove', move);
            grip.addEventListener('pointerup', up, { once: true });
            grip.addEventListener('pointercancel', up, { once: true });
          });
        }
        mid.appendChild(el);
      });
      const add = document.createElement('button');
      add.className = 'addChord'; add.textContent = '+'; add.title = 'Add a chord to this section';
      add.addEventListener('click', () => {
        const last = steps[steps.length - 1];
        const pool = keyChords(p), next = pool.find((n) => !steps.some((x) => x.name === n)) || last.name;
        steps.push({ name: next, hold: last.hold });
        sel = { sec: i, step: steps.length - 1 };
        setSection(i, steps);
      });
      mid.appendChild(add);
      if (sel && sel.sec === i && steps[sel.step]) row.appendChild(chordEditor(i, steps, sel.step));
    }
    host.appendChild(row);
  });
  shownStep = '';
  markSection();
  renderKeys();
}

// The panel under a section for the chord that was clicked.
function chordEditor(i, steps, k) {
  const p = piece(), st = steps[k], [root, qual] = splitChord(st.name);
  const rootName = NOTE_NAMES[parseNote(root)];
  const box = document.createElement('div');
  box.className = 'edit';
  const line = (label) => { const d = document.createElement('div'); d.className = 'row'; d.innerHTML = `<span class="dim lab">${label}</span>`; box.appendChild(d); return d; };
  const button = (host, text, on, fn, title) => {
    const b = document.createElement('button');
    b.textContent = text; if (on) b.className = 'on'; if (title) b.title = title;
    b.addEventListener('click', fn); host.appendChild(b); return b;
  };
  const rename = (name) => { st.name = name; setSection(i, steps); };

  // Each chord of the key is marked with the notes it keeps from the chord
  // before this one: the more it keeps, the gentler the change.
  const before = steps.length > 1 ? parseChord(steps[(k - 1 + steps.length) % steps.length].name) : null;
  const inKey = line(`In ${p.key} ${/inor/.test(p.scale) ? 'minor' : 'major'}`);
  for (const name of keyChords(p)) {
    const b = button(inKey, name, name === rootName + qual, () => rename(name));
    if (!before) continue;
    const kept = sharedNotes(before, parseChord(name));
    if (kept.length) b.insertAdjacentHTML('beforeend', `<small>${'•'.repeat(kept.length)}</small>`);
    b.dataset.name = name;
    b.title = before.name === name ? `The same chord as the one before it.`
      : kept.length ? `${name} keeps ${kept.join(' and ')} from ${before.name}, the chord before it, so the change is gentle: the kept note${kept.length > 1 ? 's' : ''} hold${kept.length > 1 ? '' : 's'} still while the rest moves.`
        : `${name} shares no notes with ${before.name}, the chord before it, so the change is a step sideways. Once in a piece that is a surprise; every time, it is restless.`;
  }
  if (before) { const key = document.createElement('span'); key.className = 'dim'; key.textContent = `• = a note kept from ${before.name} ·`; inKey.appendChild(key); }
  const other = document.createElement('select');
  other.title = 'Any other root note';
  other.innerHTML = NOTE_NAMES.map((n) => `<option>${n}</option>`).join('');
  other.value = rootName;
  other.addEventListener('change', () => rename(other.value + qual));
  const lab = document.createElement('span'); lab.className = 'dim'; lab.textContent = 'or root';
  inKey.append(lab, other);

  const kinds = line('Kind');
  for (const [q, label, what] of QUALS) button(kinds, label, q === qual || (q === 'sus' && qual === 'sus4'), () => rename(rootName + q), what);

  const len = line('Lasts');
  if (steps.length > 1) {
    const setHold = (x) => { st.hold = clampHold(x); setSection(i, steps); };
    button(len, '−', false, () => setHold(st.hold - 1), 'One second shorter');
    const num = document.createElement('input');
    num.type = 'number'; num.min = 0.5; num.max = 120; num.step = 0.5; num.value = st.hold; num.style.width = '5em'; num.title = 'How many seconds this chord lasts. Chords of different lengths keep a loop from sounding like counted bars.';
    num.addEventListener('change', () => { if (Number(num.value) > 0) setHold(Number(num.value)); });
    len.appendChild(num);
    button(len, '+', false, () => setHold(st.hold + 1), 'One second longer');
    for (const m of [0.5, 2]) button(len, m === 2 ? '×2' : '½', false, () => setHold(st.hold * m), m === 2 ? 'Twice as long' : 'Half as long');
    const note = document.createElement('span'); note.className = 'dim';
    note.textContent = `seconds, of a ${steps.reduce((a, x) => a + x.hold, 0)} s loop`;
    len.appendChild(note);
  } else {
    const note = document.createElement('span'); note.className = 'dim';
    note.textContent = 'A single chord is held until you move on. Press + to add another and make a loop.';
    len.appendChild(note);
  }

  const act = line('');
  const swap = (d) => { [steps[k], steps[k + d]] = [steps[k + d], steps[k]]; sel = { sec: i, step: k + d }; setSection(i, steps); };
  button(act, '◀ Earlier', false, () => swap(-1), 'Move this chord one place earlier in the loop.').disabled = k === 0;
  button(act, 'Later ▶', false, () => swap(1), 'Move this chord one place later in the loop.').disabled = k === steps.length - 1;
  button(act, 'Copy chord', false, () => { steps.splice(k + 1, 0, { ...st }); sel = { sec: i, step: k + 1 }; setSection(i, steps); }, 'Put a copy of this chord after it. Coming back to the same chord with a different length is a simple way to make a loop less square.');
  button(act, 'Remove chord', false, () => { steps.splice(k, 1); sel = steps.length ? { sec: i, step: Math.min(k, steps.length - 1) } : null; setSection(i, steps); }, 'Take this chord out of the loop.').disabled = steps.length < 2;
  button(act, 'Remove section', false, () => { if (confirm(`Remove section ${i + 1}?`)) removeSection(i); }, 'Delete this whole section.').disabled = p.sections.length < 2;
  button(act, 'Done', false, () => { sel = null; renderPiece(); }, 'Close this panel.');
  return box;
}
function markSection() {
  [...$('sections').children].forEach((row, i) => row.classList.toggle('cur', i === seq.sec));
}
function markStep() {
  const at = ctx && seq.parsed ? `${seq.sec}:${seq.step}` : '';
  if (at === shownStep) return;
  shownStep = at;
  for (const el of document.querySelectorAll('#sections .chord')) el.classList.toggle('now', el.dataset.at === at);
}
function choosePiece(i) {
  stopTakeRec(); // a take is of one piece
  state.cur = i;
  save();
  seq.sec = 0;
  sel = null;
  renderPiece();
  if (ctx) {
    bed.port.postMessage({ params: { root: tonicHz(parseNote(piece().key), state.v.tune) } });
    gotoSection(0);
  }
}

// ---------------------------------------------------------- played layer

const ROWS = [
  [['KeyZ', 'Z'], ['KeyX', 'X'], ['KeyC', 'C'], ['KeyV', 'V'], ['KeyB', 'B'], ['KeyN', 'N'], ['KeyM', 'M'], ['Comma', ','], ['Period', '.'], ['Slash', '/']],
  [['KeyA', 'A'], ['KeyS', 'S'], ['KeyD', 'D'], ['KeyF', 'F'], ['KeyG', 'G'], ['KeyH', 'H'], ['KeyJ', 'J'], ['KeyK', 'K'], ['KeyL', 'L'], ['Semicolon', ';'], ['Quote', "'"]],
  [['KeyQ', 'Q'], ['KeyW', 'W'], ['KeyE', 'E'], ['KeyR', 'R'], ['KeyT', 'T'], ['KeyY', 'Y'], ['KeyU', 'U'], ['KeyI', 'I'], ['KeyO', 'O'], ['KeyP', 'P'], ['BracketLeft', '[']],
];
let keyNote = {};     // key code -> MIDI note
const keyEls = {};
const held = new Map();      // key code, pointer or MIDI id -> { synth, note }
let sustain = false;
const ringing = [];          // notes let go while sustain was on

// Each row climbs the scale from the tonic; each row starts an octave above
// the one below.
function noteLayout() {
  const p = piece(), tonic = parseNote(p.key);
  let iv = SCALES[p.scale];
  let base = 48 + tonic;
  if (base > 54) base -= 12;
  if (!iv) {
    const ch = seq.chord || { root: tonic, intervals: [0, 4, 7] };
    iv = [...new Set(ch.intervals.map((i) => i % 12))].sort((a, b) => a - b);
    let r = (ch.root - tonic + 12) % 12;
    if (r > 6) r -= 12;
    base += r;
  }
  base += 12 * state.v.octave;
  return (row, i) => base + 12 * row + 12 * Math.floor(i / iv.length) + iv[i % iv.length];
}
function renderKeys() {
  const at = noteLayout(), tonic = parseNote(piece().key);
  const host = $('keys');
  const fresh = !host.children.length;
  keyNote = {};
  [...ROWS].reverse().forEach((row, ri) => {
    const r = ROWS.length - 1 - ri;
    let rowEl;
    if (fresh) { rowEl = document.createElement('div'); rowEl.className = 'krow'; host.appendChild(rowEl); }
    row.forEach(([code, label], i) => {
      const n = at(r, i);
      keyNote[code] = n;
      if (fresh) {
        const el = document.createElement('div');
        el.className = 'key';
        el.dataset.name = `Key ${label}`;
        el.title = 'Plays the note shown, with the computer key or by pressing here (lower on the key strikes harder). Lit keys are the notes of the chord that is sounding, the brightest its root: they always fit, and the unlit ones pass between them. Dimmed keys are a semitone above a chord note and rub against it: pass through them, do not rest on them. Keys with a brighter edge are the home note of the piece: phrases that end there sound finished, phrases that end elsewhere ask for more.';
        el.innerHTML = `<b>${label}</b><span></span>`;
        el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); const box = el.getBoundingClientRect(); const vel = Math.min(1, Math.max(0.08, state.v.touch + ((e.clientY - box.top) / box.height - 0.5) * 0.7)); el.classList.add('down'); ensure().then((ok) => { if (ok && el.classList.contains('down')) noteOn(`p${code}`, keyNote[code], state.patch, vel); }); });
        const up = () => { noteOff(`p${code}`); el.classList.remove('down'); };
        el.addEventListener('pointerup', up);
        el.addEventListener('pointercancel', up);
        rowEl.appendChild(el);
        keyEls[code] = el;
      }
      keyEls[code].querySelector('span').textContent = `${NOTE_NAMES[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 1}`;
      keyEls[code].classList.toggle('tonic', ((n - tonic) % 12 + 12) % 12 === 0);
    });
  });
  markKeys();
}
// Lights the keys that belong to the chord that is sounding, its root most of all,
// and dims the ones a semitone above a chord note, which rub against it.
function markKeys() {
  const ch = ctx && seq.chord;
  for (const [code, n] of Object.entries(keyNote)) {
    const iv = ch ? ((n - ch.root) % 12 + 12) % 12 : -1;
    const fit = !!ch && ch.intervals.some((i) => i % 12 === iv);
    keyEls[code].classList.toggle('fit', fit);
    keyEls[code].classList.toggle('clash', !!ch && !fit && ch.intervals.some((i) => (i + 1) % 12 === iv));
    keyEls[code].classList.toggle('root', iv === 0);
  }
}
// How hard a computer key strikes: the Touch slider, a little unevenness, and
// harder with Shift.
function touchVel(shift) {
  return Math.min(1, Math.max(0.08, state.v.touch + (shift ? 0.3 : 0) + (Math.random() * 2 - 1) * state.v.touchVar));
}
function noteOn(id, note, patch = state.patch, vel = touchVel(false)) {
  if (!ctx || held.has(id) || note < 12 || note > 115) return;
  const synth = getSynth(patch);
  vel = Math.round(vel * 100) / 100;
  synth.on(note, vel);
  if (!String(id).startsWith('play')) { stats.notes.push(ctx.currentTime); if (stats.notes.length > 60) stats.notes.shift(); }
  held.set(id, { synth, note });
  log('on', { id, note, patch, vel });
}
function noteOff(id) {
  const h = held.get(id);
  if (!h) return;
  held.delete(id);
  log('off', { id });
  if (sustain) ringing.push(h);
  else h.synth.off(h.note);
}
function setSustain(on) {
  if (on !== sustain) log('sustain', { value: on });
  sustain = on;
  $('sustain').classList.toggle('on', on);
  if (!on) {
    for (const h of ringing.splice(0)) {
      if (![...held.values()].some((x) => x.synth === h.synth && x.note === h.note)) h.synth.off(h.note);
    }
  }
}

async function enableMidi() {
  if (!navigator.requestMIDIAccess) { $('midiInfo').textContent = 'This browser has no MIDI support'; return; }
  try {
    const access = await navigator.requestMIDIAccess();
    const hook = () => {
      let n = 0;
      for (const input of access.inputs.values()) { input.onmidimessage = onMidi; n++; }
      $('midiInfo').textContent = n ? `${n} MIDI input${n > 1 ? 's' : ''}` : 'No MIDI device found';
      $('midi').classList.toggle('on', n > 0);
    };
    access.onstatechange = hook;
    hook();
  } catch { $('midiInfo').textContent = 'MIDI access was refused'; }
}
function onMidi(e) {
  const [st, a, b] = e.data, kind = st & 0xf0;
  if (kind === 0x90 && b > 0) noteOn(`m${a}`, a, state.patch, Math.max(0.08, b / 127));
  else if (kind === 0x80 || kind === 0x90) noteOff(`m${a}`);
  else if (kind === 0xb0 && a === 64) setSustain(b >= 64);
  else if (kind === 0xb0 && (a === 1 || a === 11)) setValue(state.ride, fromNorm(DEFS[state.ride], b / 127), true); // mod wheel, expression pedal
}

// -------------------------------------------------------------------- loop

let recording = false;
function setRecording(on) {
  if (on !== recording) log('rec', { value: on });
  recording = on;
  if (ctx) { stats.recSince = on ? ctx.currentTime : 0; if (on) stats.recEver = true; }
  $('loopRec').classList.toggle('on', on);
  $('loopRec').firstChild.textContent = on ? 'Recording' : 'Record loop';
  if (ctx) looper.port.postMessage({ rec: on });
}

// --------------------------------------------------------- freeze and ride

let frozen = 0;
// how: 'swap' holds what was just heard in place of what is held, 'add' on top of it, 'off' lets go.
function freeze(how) {
  if (!ctx) return;
  log('freeze', { value: how });
  inputFx.port.postMessage({ freeze: how });
}
function showFrozen() {
  $('freeze').classList.toggle('on', frozen > 0);
  $('freeze').firstChild.textContent = frozen ? 'Let go' : 'Freeze';
  $('freezeInfo').textContent = frozen ? `holding ${frozen} sound${frozen > 1 ? 's' : ''}` : '';
}

// The level that the - and = keys and a MIDI wheel or pedal move.
const RIDE = [['bed', 'Bed'], ['celloLevel', 'Cello'], ['violaLevel', 'Viola'], ['hornLevel', 'Horn'], ['guitarLevel', 'Guitar'], ['voicesLevel', 'Voices'], ['playedLevel', 'Played layer'], ['loopLevel', 'Loop'], ['f1cut', 'Brightness']];
let rideDir = 0, rideTimer = 0;
function setRide(id) {
  state.ride = DEFS[id] ? id : 'bed';
  save();
  $('ride').value = state.ride;
  for (const [k, sl] of Object.entries(sliders)) sl.input.parentElement.classList.toggle('ridden', k === state.ride);
}
// While a key is held the level moves at a steady rate: the whole range in four seconds.
function rideBy(dir) {
  rideDir = dir;
  if (!dir) { clearInterval(rideTimer); rideTimer = 0; return; }
  if (rideTimer) return;
  rideTimer = setInterval(() => {
    const d = DEFS[state.ride];
    setValue(d.id, fromNorm(d, Math.min(1, Math.max(0, toNorm(d, state.v[d.id]) + rideDir * 0.0125))), true);
  }, 50);
}

// ------------------------------------------------------------ performances

// A take is a performance written down: the piece, where the sliders stood,
// and every move with its time. Playing a take makes the same moves again, so
// it sounds as it did, apart from anything that came in through the live
// input. The demo song is a take written by hand (demo.js).
const DEMO_TAKE = { name: 'Demo song', builtin: true, piece: DEMO_PIECE, v: { volume: 0 }, sec: 0, events: DEMO_SCORE, length: DEMO_LENGTH };
// The demo songs come first in the list and cannot be deleted. Each starts from
// the default settings plus its own, and the performer's settings are put back
// when it stops.
const BUILTIN = [DEMO_TAKE, ...DEMOS.map((d) => ({ ...d, builtin: true }))];
const takes = () => [...BUILTIN, ...state.takes];
let play = null, rec = null, playNote = '', takeSel = 0, said = '';
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Called from the controls themselves; writes the move down while recording.
function log(what, extra) {
  if (rec) rec.events.push({ t: Math.round((ctx.currentTime - rec.t0) * 1000) / 1000, do: what, ...extra });
}
function setFlag(id, on) { if ($(id).checked !== on) { $(id).checked = on; $(id).dispatchEvent(new Event('change')); } }
function lightKey(note, on) {
  for (const [code, n] of Object.entries(keyNote)) if (n === note) keyEls[code].classList.toggle('down', on);
}
// Both recording and playing start from the same clean state.
function cleanSlate() {
  for (const id of [...held.keys()]) noteOff(id);
  setSustain(false); setRecording(false);
  if (frozen) inputFx.port.postMessage({ freeze: 'off' });
  if (seq.hold) toggleHold();
  looper.port.postMessage({ clear: true });
}

async function startTakeRec() {
  if (!await ensure()) return;
  stopPlay();
  cleanSlate();
  gotoSection(seq.sec); // from the section's first chord
  rec = { t0: ctx.currentTime, events: [], v: clone(state.v), flags: clone(state.flags), sec: seq.sec };
  renderTakes();
}
function stopTakeRec() {
  if (!rec) return;
  for (const id of held.keys()) log('off', { id });
  const length = ctx.currentTime - rec.t0;
  const d = new Date(), two = (n) => String(n).padStart(2, '0');
  const p = clone(piece());
  delete p.demo;
  state.takes.push({ name: `${p.name}, ${d.getDate()} ${d.toLocaleString('en', { month: 'short' })} ${two(d.getHours())}:${two(d.getMinutes())}`, piece: p, v: rec.v, flags: rec.flags, sec: rec.sec, events: rec.events, length });
  rec = null;
  takeSel = takes().length - 1;
  save();
  renderTakes();
}

let starting = false;
async function playTake(take) {
  if (starting) return;
  starting = true;
  try { await beginTake(take); } finally { starting = false; }
}
async function beginTake(take) {
  if (!await ensure()) return;
  stopTakeRec();
  stopPlay();
  const patches = [...new Set(take.events.map((e) => e.patch).filter(Boolean))];
  for (const name of patches) getSynth(name);
  if (patches.includes('Piano')) { playNote = ' · loading the piano'; try { await synths.Piano.ready; } catch { /* reported by getSynth */ } }
  // The take's piece: the one here with the same chords, or a copy added to the list.
  const lay = (p) => JSON.stringify(p.sections.map((_, k) => secLayers(p, k)));
  const same = (p) => p.key === take.piece.key && JSON.stringify(p.sections) === JSON.stringify(take.piece.sections) && lay(p) === lay(take.piece);
  let i = state.pieces.findIndex((p) => p.name === take.piece.name && same(p));
  if (i < 0) i = state.pieces.findIndex(same);
  if (i < 0) { state.pieces.push(clone(take.piece)); i = state.pieces.length - 1; }
  cleanSlate();
  stopFade();
  const restore = take.builtin ? { v: clone(state.v), flags: clone(state.flags) } : null;
  if (take.builtin) {
    for (let k = 0; k < 8; k++) padStop(k);
    await setDemoPads(take.pads);
    for (const [id, d] of Object.entries(DEFS)) if (id !== 'volume' && id !== 'fadeTime' && state.v[id] !== d.def) setValue(id, d.def);
  }
  for (const [id, x] of Object.entries(take.v || {})) if (DEFS[id]) setValue(id, x);
  for (const [id, on] of Object.entries(take.flags || { playedToLoop: true, loopFollow: true })) if ($(id)) setFlag(id, on);
  choosePiece(i);
  if (take.sec) gotoSection(take.sec);
  play = { take, restore, t0: ctx.currentTime + 0.2, i: 0, offs: [], on: new Set(), n: 0, timer: setInterval(playTick, 20) };
  playNote = ` · playing "${take.name}"`;
  renderTakes();
}
function playTick() {
  const { take } = play, ev = take.events, now = ctx.currentTime - play.t0;
  play.offs = play.offs.filter((o) => { if (o.t > now) return true; noteOff(o.id); lightKey(o.note, false); return false; });
  while (play.i < ev.length && ev[play.i].t <= now) {
    const e = ev[play.i++];
    if (e.do === 'note') { const id = `play${play.n++}`; noteOn(id, e.note, e.patch, e.vel); lightKey(e.note, true); play.offs.push({ t: e.t + e.dur, id, note: e.note }); }
    else if (e.do === 'on') { noteOn(`play:${e.id}`, e.note, e.patch, e.vel); play.on.add(`play:${e.id}`); lightKey(e.note, true); }
    else if (e.do === 'off') { const h = held.get(`play:${e.id}`); if (h) lightKey(h.note, false); noteOff(`play:${e.id}`); play.on.delete(`play:${e.id}`); }
    else if (e.do === 'section') gotoSection(e.value);
    else if (e.do === 'rec') setRecording(e.value);
    else if (e.do === 'fade') fadeTo(e.value.to, e.value.secs);
    else if (e.do === 'hold') { if (seq.hold !== e.value) toggleHold(); }
    else if (e.do === 'sustain') setSustain(e.value);
    else if (e.do === 'pad') padToggle(e.value);
    else if (e.do === 'freeze') freeze(e.value);
    else if (e.do === 'say') said = e.value;
    else if (e.do === 'set' && DEFS[e.id]) setValue(e.id, e.value, true);
  }
  if (now >= take.length) {
    const back = play.restore ? play.restore.v.volume : 0;
    stopPlay();
    // A take that faded itself out leaves the page silent, which looks broken:
    // empty the loop and bring the volume back so the instrument is ready.
    if (state.v.volume < 0.05) { looper.port.postMessage({ clear: true }); fadeTo(back > 0.05 ? back : DEFS.volume.def, 5); }
    playNote = ` · "${take.name}" has ended`;
  }
}
function stopPlay() {
  if (!play) return;
  said = '';
  clearInterval(play.timer);
  for (const o of play.offs) { noteOff(o.id); lightKey(o.note, false); }
  for (const id of play.on) { const h = held.get(id); if (h) lightKey(h.note, false); noteOff(id); }
  const { restore } = play;
  play = null;
  if (restore) {
    for (let k = 0; k < 8; k++) padStop(k);
    setDemoPads(null);
    for (const [id, x] of Object.entries(restore.v)) if (id !== 'volume' && DEFS[id] && state.v[id] !== x) setValue(id, x);
    for (const [id, on] of Object.entries(restore.flags)) if ($(id)) setFlag(id, on);
  }
  playNote = '';
  setSustain(false); setRecording(false);
  if (frozen) inputFx.port.postMessage({ freeze: 'off' });
  renderTakes();
}
// The buttons: pressing Play while it plays stops it and brings the volume back.
function togglePlay(take) {
  if (play) { const was = play.take; stopPlay(); if (state.v.volume < DEFS.volume.def) fadeTo(DEFS.volume.def, 3); if (was === take) return; }
  playTake(take);
}

function renderTakes() {
  const list = takes();
  if (takeSel >= list.length) takeSel = 0;
  $('take').innerHTML = list.map((t, i) => `<option value="${i}">${t.name.replace(/[<&]/g, '')} (${mmss(t.length)})</option>`).join('');
  $('take').value = takeSel;
  const t = list[takeSel];
  $('takePlay').textContent = play ? 'Stop' : 'Play';
  $('takePlay').classList.toggle('on', !!play);
  $('takeRec').textContent = rec ? 'Stop recording' : 'Record performance';
  $('takeRec').classList.toggle('on', !!rec);
  $('takeDel').disabled = !!t.builtin;
  $('takeInfo').textContent = rec ? 'Recording your moves. Press Stop recording when the piece is over' : `${t.events.filter((e) => e.do === 'note' || e.do === 'on').length} notes, ${t.events.filter((e) => e.do === 'section').length} section changes`;
}
function checkTake(t) {
  const ok = t && typeof t.name === 'string' && t.piece && Array.isArray(t.piece.sections) && t.piece.sections.every((s) => typeof s === 'string') &&
    parseNote(String(t.piece.key)) !== null && Array.isArray(t.events) && t.events.every((e) => typeof e.t === 'number' && typeof e.do === 'string') && t.length > 0;
  if (!ok) throw new Error('not a saved performance');
  if (!SCALES.hasOwnProperty(t.piece.scale)) t.piece.scale = 'Major';
  delete t.builtin;
  return t;
}

// -------------------------------------------------------------- live input

let inputStream = null, inputSrc = null;
async function openInput(deviceId) {
  closeInput();
  try {
    inputStream = await navigator.mediaDevices.getUserMedia({
      audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch (e) {
    $('msg').textContent = `Could not open the input: ${e.message}`;
    return;
  }
  inputSrc = ctx.createMediaStreamSource(inputStream);
  inputSrc.connect(inputFx);
  $('inputOn').classList.add('on');
  $('inputOn').textContent = 'Input is on';
  const devs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
  const active = inputStream.getAudioTracks()[0].getSettings().deviceId;
  $('inputDev').innerHTML = devs.map((d, i) => `<option value="${d.deviceId}">${(d.label || `Input ${i + 1}`).replace(/[<&]/g, '')}</option>`).join('');
  $('inputDev').value = active;
  $('inputDev').disabled = false;
}
function closeInput() {
  if (inputSrc) inputSrc.disconnect();
  if (inputStream) inputStream.getTracks().forEach((t) => t.stop());
  inputSrc = inputStream = null;
  $('inputOn').classList.remove('on');
  $('inputOn').textContent = 'Turn on input';
  $('inputMeter').style.width = '0';
}

// ----------------------------------------------------------------- samples

// Pad settings are saved with everything else; the recordings themselves are
// kept in the browser's IndexedDB so they are still there after a reload.
const db = new Promise((res, rej) => {
  const r = indexedDB.open('deaddrone', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('samples');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
async function idb(mode, fn) {
  const d = await db;
  return new Promise((res, rej) => {
    const tx = d.transaction('samples', mode);
    const rq = fn(tx.objectStore('samples'));
    tx.oncomplete = () => res(rq.result);
    tx.onerror = () => rej(tx.error);
  });
}
const padRt = Array.from({ length: 8 }, () => ({ buffer: null, playing: null, el: null, loading: null }));
let pickPad = 0;

async function loadPadBuffer(i) {
  if (!ctx) return;
  const own = padM(i).name, def = padDef(i);
  try {
    let bytes;
    if (own) {
      const blob = await idb('readonly', (s) => s.get(i));
      bytes = blob && await blob.arrayBuffer();
    } else {
      const r = await fetch(`pads/${def.file}`);
      if (!r.ok) throw new Error(`${r.status}`);
      bytes = await r.arrayBuffer();
    }
    const buf = bytes && await ctx.decodeAudioData(bytes);
    if (padM(i).name === own && padDef(i) === def) padRt[i].buffer = buf || null;
  } catch (e) { $('msg').textContent = `Could not read "${own || def.name}": ${e.message}`; }
  renderPad(i);
}
async function setPadFile(i, file) {
  await idb('readwrite', (s) => s.put(file, i));
  padStop(i);
  Object.assign(state.pads[i], { name: file.name, lib: '', speed: 1, loop: true, level: 0.7 });
  save();
  padRt[i].buffer = null;
  renderPad(i);
  await loadPadBuffer(i);
}
// Puts a recording from the library on the pad; without `file`, the one the pad came with.
async function padRestore(i, file) {
  padStop(i);
  const b = file && file !== PADS[i].file && LIBRARY.find((x) => x.file === file);
  state.pads[i] = b ? { name: '', lib: b.file, speed: b.speed, loop: b.loop, level: b.level, set: 1 } : builtinPad(i);
  save();
  padRt[i].buffer = null;
  renderPad(i);
  try { await idb('readwrite', (s) => s.delete(i)); } catch (e) { /* nothing was stored */ }
  await loadPadBuffer(i);
}
function padStop(i) {
  const rt = padRt[i];
  if (!rt.playing) return;
  const { src, g } = rt.playing, t = ctx.currentTime;
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(g.gain.value, t);
  g.gain.linearRampToValueAtTime(0, t + 0.3);
  src.stop(t + 0.35);
  rt.playing = null;
  renderPad(i);
}
function padToggle(i) {
  const rt = padRt[i], m = padM(i);
  if (!ctx || !rt.buffer) return;
  log('pad', { value: i });
  const t = ctx.currentTime;
  if (rt.playing) {
    const { src, g } = rt.playing;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0, t + 2);
    src.stop(t + 2.05);
    rt.playing = null;
  } else {
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = rt.buffer;
    src.playbackRate.value = m.speed;
    src.loop = m.loop;
    const at = !m.name && padDef(i).loopAt;
    if (at) { src.loopStart = at[0]; src.loopEnd = at[1]; }
    stats.padEver = true;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(m.level, t + 0.4);
    src.connect(g).connect(sampleBus);
    src.start(0, at ? at[0] : 0);
    src.onended = () => { if (rt.playing && rt.playing.src === src) { rt.playing = null; renderPad(i); } };
    // t0, dur and loop are for the sweep that shows how far through it is
    rt.playing = { src, g, t0: t, dur: (at ? at[1] - at[0] : rt.buffer.duration) / m.speed, loop: m.loop };
  }
  renderPad(i);
}
// Pressing a pad, or its number key. The first press of all also turns the sound on.
async function padPress(i) {
  if (!ctx) { padRt[i].el.classList.add('wait'); if (!await ensure()) return; await padRt[i].loading; }
  padToggle(i);
}
function buildPads() {
  const host = $('pads');
  for (let i = 0; i < 8; i++) {
    const el = document.createElement('div');
    el.className = 'pad';
    el.innerHTML = `<div class="sweep"></div><div class="num">${i + 1}</div><div class="name"></div>
      <button class="gear" data-name="Pad ${i + 1} settings" title="The sound on this pad (from the library, or a recording of your own), its speed, loop and level.">⋯</button>
      <div class="opts">
        <select class="speed" title="Playback speed. Half and quarter speed are also an octave and two octaves lower: almost any recording turns into a slow, dark texture."><option value="1">1×</option><option value="0.5">½×</option><option value="0.25">¼×</option><option value="2">2×</option></select>
        <label class="check" title="Whether the recording starts again when it ends."><input type="checkbox" class="lp">loop</label>
        <select class="lib" aria-label="Pad ${i + 1} sound" title="The sound on this pad: any recording from the library. Choosing one sets its usual speed, loop and level."></select>
        <button class="own" title="Choose a recording of your own for this pad. Dropping a file on the pad does the same.">File…</button>
        <button class="back" title="Put back the recording this pad came with.">↺</button>
        <input type="range" min="0" max="100" class="lvl" aria-label="Pad ${i + 1} level" title="Level of this pad.">
      </div>`;
    el.addEventListener('click', (e) => { if (!e.target.closest('.opts, .gear')) padPress(i); });
    el.querySelector('.gear').addEventListener('click', () => el.classList.toggle('open'));
    el.querySelector('.own').addEventListener('click', () => { pickPad = i; $('fileSample').click(); });
    const speed = el.querySelector('.speed'), lp = el.querySelector('.lp'), lvl = el.querySelector('.lvl');
    el.querySelector('.back').addEventListener('click', () => padRestore(i));
    const lib = el.querySelector('.lib');
    lib.innerHTML = '<option value="" hidden>Your own file</option>' + LIBRARY.map((x) => `<option value="${x.file}">${x.name}</option>`).join('');
    lib.addEventListener('change', () => padRestore(i, lib.value));
    speed.addEventListener('change', () => { const m = state.pads[i]; m.speed = Number(speed.value); save(); if (padRt[i].playing) padRt[i].playing.src.playbackRate.value = m.speed; });
    lp.addEventListener('change', () => { const m = state.pads[i]; m.loop = lp.checked; save(); if (padRt[i].playing) { padRt[i].playing.src.loop = m.loop; padRt[i].playing.loop = m.loop; } });
    lvl.addEventListener('input', () => { const m = state.pads[i]; m.level = lvl.value / 100; save(); if (padRt[i].playing) padRt[i].playing.g.gain.setTargetAtTime(m.level, ctx.currentTime, 0.05); });
    el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('over'); });
    el.addEventListener('dragleave', () => el.classList.remove('over'));
    el.addEventListener('drop', (e) => { e.preventDefault(); el.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) setPadFile(i, f); });
    padRt[i].el = el;
    host.appendChild(el);
    renderPad(i);
  }
}
function renderPad(i) {
  const el = padRt[i].el, m = padM(i);
  if (!el) return;
  const def = padDef(i);
  el.querySelector('.name').textContent = m.name || def.name;
  el.dataset.name = `Pad ${i + 1}: ${m.name || def.name}`;
  el.dataset.info = `${m.name ? 'Your own recording.' : def.about} Press the pad or key ${i + 1} to start it; again to fade it out.`;
  el.querySelector('.back').hidden = def === PADS[i] && !m.name;
  el.querySelector('.lib').value = m.name ? '' : def.file;
  el.querySelector('.speed').value = String(m.speed);
  el.querySelector('.lp').checked = m.loop;
  el.querySelector('.lvl').value = Math.round(m.level * 100);
  el.classList.toggle('playing', !!padRt[i].playing);
  if (ctx) el.classList.toggle('wait', !padRt[i].buffer);
}

// ------------------------------------------------------------------- wiring

buildControls('master', CONTROLS.master);
buildControls('bedCtl', CONTROLS.bed);
buildControls('spaceCtl', CONTROLS.space);
buildControls('layerCtl', CONTROLS.layers);
buildControls('playedCtl', CONTROLS.played);
buildControls('loopCtl', CONTROLS.loop);
buildControls('inputCtl', CONTROLS.input);
buildPads();

$('key').innerHTML = NOTE_NAMES.map((n) => `<option>${n}</option>`).join('');
$('scale').innerHTML = Object.keys(SCALES).map((n) => `<option>${n}</option>`).join('');
function renderPatches() {
  $('patch').innerHTML = [...SAMPLED, ...Object.keys(allPatches())].map((n) => `<option>${n.replace(/[<&]/g, '')}</option>`).join('');
  if (!SAMPLED.includes(state.patch) && !allPatches()[state.patch]) state.patch = 'Piano';
  $('patch').value = state.patch;
}
renderPatches();
renderPiece();

$('start').addEventListener('click', ensure);
$('take').addEventListener('change', (e) => { takeSel = Number(e.target.value); renderTakes(); });
$('takePlay').addEventListener('click', () => togglePlay(takes()[takeSel]));
$('takeRec').addEventListener('click', () => { if (rec) stopTakeRec(); else startTakeRec(); });
$('takeDel').addEventListener('click', () => {
  const t = takes()[takeSel];
  if (t.builtin || !confirm(`Delete "${t.name}"?`)) return;
  if (play && play.take === t) stopPlay();
  state.takes.splice(takeSel - BUILTIN.length, 1); takeSel = 0; save(); renderTakes();
});
$('takeExport').addEventListener('click', () => {
  const t = takes()[takeSel];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(t)], { type: 'application/json' }));
  a.download = `${t.name.replace(/[^\w -]+/g, '').trim() || 'performance'}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('takeImport').addEventListener('click', () => $('fileTake').click());
$('fileTake').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try { state.takes.push(checkTake(JSON.parse(await f.text()))); takeSel = takes().length - 1; save(); renderTakes(); }
  catch (err) { $('msg').textContent = `Could not use ${f.name}: ${err.message}`; }
});
renderTakes();
function userFade(to) { log('fade', { value: { to, secs: state.v.fadeTime } }); fadeTo(to); }
$('fadeIn').addEventListener('click', async () => { if (await ensure()) userFade(fadeLevel || DEFS.volume.def); });
$('fadeOut').addEventListener('click', () => { if (state.v.volume > 0.05) fadeLevel = state.v.volume; userFade(0); });

$('piece').addEventListener('change', (e) => choosePiece(Number(e.target.value)));
$('pieceName').addEventListener('input', (e) => { piece().name = e.target.value || 'Untitled'; save(); $('piece').options[state.cur].textContent = piece().name; });
$('key').addEventListener('change', (e) => {
  piece().key = e.target.value; save(); renderKeys();
  if (ctx) { bed.port.postMessage({ params: { root: tonicHz(parseNote(piece().key), state.v.tune) } }); if (seq.chord) setChord(seq.chord); }
});
$('scale').addEventListener('change', (e) => { piece().scale = e.target.value; save(); renderKeys(); });
$('newPiece').addEventListener('click', () => { state.pieces.push({ ...clone(piece()), name: `${piece().name} copy` }); choosePiece(state.pieces.length - 1); });
$('delPiece').addEventListener('click', () => { if (state.pieces.length > 1 && confirm(`Delete "${piece().name}"?`)) { state.pieces.splice(state.cur, 1); choosePiece(Math.max(0, state.cur - 1)); } });
$('resetPieces').addEventListener('click', () => { if (confirm('Bring back the starter pieces and discard your own?')) { state.pieces = [clone(DEMO_PIECE), ...clone(PIECES)]; choosePiece(0); } });
$('randPiece').addEventListener('click', () => {
  const n = 1 + Math.max(0, ...state.pieces.map((q) => Number((/^Chance (\d+)$/.exec(q.name) || [])[1]) || 0));
  state.pieces.push({ name: `Chance ${n}`, ...randomPiece() });
  choosePiece(state.pieces.length - 1);
});
$('addSec').addEventListener('click', () => { const p = piece(); setSecLayers(p, p.sections.length, [...secLayers(p, p.sections.length - 1)]); p.sections.push(`${p.key}5`); sel = { sec: piece().sections.length - 1, step: 0 }; save(); renderPiece(); });
function toggleHold() { seq.hold = !seq.hold; log('hold', { value: seq.hold }); $('hold').classList.toggle('on', seq.hold); }
$('hold').addEventListener('click', toggleHold);

$('patch').addEventListener('change', (e) => { state.patch = e.target.value; save(); if (ctx) getSynth(state.patch); });
$('loadPatch').addEventListener('click', () => $('filePatch').click());
$('filePatch').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const p = JSON.parse(await f.text());
    if (typeof p !== 'object' || Array.isArray(p) || !Object.values(p).every((x) => typeof x === 'number')) throw new Error('not a synthmatch preset');
    const name = f.name.replace(/\.json$/i, '');
    if (SAMPLED.includes(name)) throw new Error('that name is taken by a sampled instrument');
    state.userPatches[name] = p;
    if (synths[name]) { synths[name].node.disconnect(); delete synths[name]; }
    state.patch = name;
    save(); renderPatches();
    if (ctx) getSynth(name);
  } catch (err) { $('msg').textContent = `Could not use ${f.name}: ${err.message}`; }
});
$('sustain').addEventListener('click', () => setSustain(!sustain));
$('midi').addEventListener('click', enableMidi);

const toggleRec = async () => { if (await ensure()) setRecording(!recording); };
$('loopRec').addEventListener('click', toggleRec);
$('loopClear').addEventListener('click', () => { if (ctx) looper.port.postMessage({ clear: true }); });
for (const [id, node] of [['playedToLoop', () => playedSend], ['inputToLoop', () => inputSend], ['samplesToLoop', () => sampleSend]]) {
  $(id).checked = state.flags[id];
  $(id).addEventListener('change', (e) => { state.flags[id] = e.target.checked; save(); if (ctx) node().gain.setTargetAtTime(e.target.checked ? 1 : 0, ctx.currentTime, 0.03); });
}
$('loopFollow').checked = state.flags.loopFollow;
$('loopFollow').addEventListener('change', (e) => { state.flags.loopFollow = e.target.checked; save(); syncLoopLen(); });

$('swell').checked = state.flags.swell;
$('swell').addEventListener('change', (e) => { state.flags.swell = e.target.checked; save(); if (ctx) inputFx.port.postMessage({ swell: e.target.checked }); });
$('freeze').addEventListener('click', () => freeze(frozen ? 'off' : 'swap'));
$('freezeAdd').addEventListener('click', () => freeze('add'));
$('ride').innerHTML = RIDE.map(([id, label]) => `<option value="${id}">${label}</option>`).join('');
$('ride').addEventListener('change', (e) => setRide(e.target.value));
setRide(state.ride);

$('inputOn').addEventListener('click', async () => { if (!await ensure()) return; if (inputStream) closeInput(); else openInput(); });
$('inputDev').addEventListener('change', (e) => openInput(e.target.value));
$('fileSample').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) setPadFile(pickPad, f); });

// Buttons give up the focus once clicked, so Space and Enter stay performance keys.
document.addEventListener('click', (e) => {
  const b = e.target.closest('button, summary');
  if (b) b.blur();
  for (const d of document.querySelectorAll('details.menu[open]')) if (!d.contains(e.target) || e.target.closest('.menu > div button')) d.open = false;
});

document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target, typing = t.tagName === 'SELECT' || (t.tagName === 'INPUT' && (t.type === 'text' || t.type === 'number'));
  if (typing) { if (e.key === 'Escape' || e.key === 'Enter') t.blur(); return; }
  const onSlider = t.tagName === 'INPUT' && t.type === 'range';
  if (onSlider && e.key.startsWith('Arrow')) return;
  if (e.code === 'Tab') { e.preventDefault(); if (!e.repeat) freeze(e.shiftKey ? 'add' : frozen ? 'off' : 'swap'); return; }
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) setSustain(!sustain); return; }
  if (e.repeat) return;
  if (e.code === 'ArrowRight' || e.code === 'Enter') { e.preventDefault(); gotoSection(seq.sec + 1); return; }
  if (e.code === 'ArrowLeft') { e.preventDefault(); gotoSection(seq.sec - 1); return; }
  if (e.code === 'Backslash') { toggleHold(); return; }
  if (e.code === 'Backquote') { toggleRec(); return; }
  if (/^Digit[1-8]$/.test(e.code)) { padPress(Number(e.code[5]) - 1); return; }
  if (e.code === 'Minus' || e.code === 'Equal') { e.preventDefault(); rideBy(e.code === 'Equal' ? 1 : -1); return; }
  if (e.code === 'Digit9' || e.code === 'Digit0') {
    const at = RIDE.findIndex(([id]) => id === state.ride);
    setRide(RIDE[(at + (e.code === 'Digit0' ? 1 : RIDE.length - 1)) % RIDE.length][0]);
    return;
  }
  if (keyNote[e.code] !== undefined) {
    e.preventDefault();
    const code = e.code, vel = touchVel(e.shiftKey);
    keyEls[code].classList.add('down');
    if (ctx) noteOn(code, keyNote[code], state.patch, vel);
    else ensure().then((ok) => { if (ok && keyEls[code].classList.contains('down')) noteOn(code, keyNote[code], state.patch, vel); });
  }
});
document.addEventListener('keyup', (e) => {
  if ((e.code === 'Minus' && rideDir < 0) || (e.code === 'Equal' && rideDir > 0)) rideBy(0);
  if (keyNote[e.code] !== undefined) { noteOff(e.code); keyEls[e.code].classList.remove('down'); }
});
window.addEventListener('blur', () => {
  rideBy(0);
  for (const id of [...held.keys()]) noteOff(id);
  for (const el of Object.values(keyEls)) el.classList.remove('down');
});

// ---------------------------------------------------------- information bar

// The bar at the bottom says what the thing under the pointer does. With
// nothing under the pointer it makes one suggestion about the piece or about
// how it is being played, or, while the demo plays, says what the demo is doing.
let hovered = null;
function showInfo(el) {
  const t = el && el.closest ? el.closest('[data-info],[title]') : null;
  hovered = t;
  if (!t) { showCoach(); return; }
  // The bar takes the place of the browser's own tooltips.
  if (t.title) { t.dataset.info = t.title; t.removeAttribute('title'); }
  const ctl = t.classList.contains('ctl') ? t : t.closest('.ctl');
  const text = t.tagName === 'BUTTON' ? t.firstChild && t.firstChild.textContent.trim() : '';
  $('infoName').textContent = t.dataset.name || (ctl ? `${ctl.closest('.panel') ? `${ctl.closest('.panel').querySelector('h2').textContent}: ` : ''}${ctl.querySelector('.head span').textContent}` : text && text.length < 24 ? text : '');
  $('infoText').textContent = t.dataset.info;
  $('info').className = '';
}
document.addEventListener('mouseover', (e) => showInfo(e.target));
document.addEventListener('focusin', (e) => showInfo(e.target));
document.documentElement.addEventListener('mouseleave', () => showInfo(null));

// Suggestions, most pressing first. Each looks at the piece as it stands or at
// the last minute of playing, so the advice arrives when it applies.
function coachTips() {
  if (!ctx) return ['Press Start, or just play a note on the three letter rows. To hear what this can do, choose a demo under Performance and press Play: it plays a whole piece with these same controls and says here what it is doing and why. Point at anything to see what it is for.'];
  if (play && said) return [said];
  const tips = [], p = piece(), now = ctx.currentTime;
  const r = seq.parsed, steps = r ? r.steps : [], loop = steps.length > 1, n = p.sections.length;
  const here = `Section ${seq.sec + 1}`;
  // how it is being played
  if (state.v.volume < 0.05) tips.push('Nothing can be heard: the volume is down. Fade in brings it up slowly, which is how these pieces begin.');
  if (stats.notes.filter((t) => now - t < 10).length >= 14) tips.push('That was a lot of notes in ten seconds. Try leaving a silence as long as the phrase you just played: the echo, the reverb and the loop will fill it.');
  if (recording && loop && now - stats.recSince > r.total * 2.2) tips.push('Loop record has been on for more than two passes, so everything you play keeps piling up. Turn it off (` key) and let what is there sink while you play something new over it.');
  if (loop && !stats.recEver && now - stats.secSince > r.total) tips.push(`This section comes round every ${r.total} seconds. Turn on loop record (\` key), play three or four notes, and turn it off: they will come back on every pass, quieter and duller each time.`);
  if (now - stats.secSince > 100 && seq.sec < n - 1) tips.push('You have been in this section for a while. Move on (right arrow), or take one layer away: slow music still needs something to change.');
  if (n > 1 && seq.sec === n - 1 && now - stats.secSince > 25 && state.v.volume > 0.05) tips.push('This is the last section. When it has settled, stop playing and press Fade out: let the loop and the reverb end the piece.');
  if (!stats.padEver && now - stats.t0 > 90) tips.push('The sample pads have not been used yet. Start Record crackle or Room air (keys 1 and 2) and leave it running quietly: a little noise underneath makes the silences part of the music.');
  // the piece
  if (loop && r.total < 8) tips.push(`${here} comes round every ${r.total} seconds, which the ear soon counts. Loops of 10 to 25 seconds are long enough to forget where they began: make the chords last longer.`);
  if (loop && steps.every((x) => x.hold === steps[0].hold)) tips.push(`Every chord in ${here.toLowerCase()} lasts ${steps[0].hold} seconds, so it ticks like bars. Make one chord half as long again, or twice as long (drag its right edge), and the loop starts to breathe.`);
  if (steps.length > 4) tips.push(`${here} has ${steps.length} chords. Two or three, held long, leave more room for what you play over them.`);
  if (loop) {
    for (let k = 0; k < steps.length; k++) {
      const a = steps[k].chord, b = steps[(k + 1) % steps.length].chord;
      if (!sharedNotes(a, b).length) { tips.push(`In ${here.toLowerCase()}, ${a.name} and ${b.name} share no notes, so that change is a step sideways. If it sounds restless, click ${b.name} and choose a chord with a dot: a dot is a note kept from the chord before.`); break; }
    }
  }
  if (n === 1) tips.push('This piece has one section. Add a second with different chords or different layers, and a last one that is a single held chord to end on.');
  const last = parseSection(p.sections[n - 1]);
  if (n > 1 && !last.error && last.steps.length > 1) tips.push('The piece ends on a loop, which never comes to rest. Try a last section of one held chord, a fifth or a sus chord on the key note, and fade out on it.');
  const lay = p.sections.map((_, k) => [...secLayers(p, k)].sort().join());
  if (n > 1 && lay.every((x) => x === lay[0])) tips.push('Every section has the same layers, so the piece stays one size. Switch a layer on in a middle section only (the small buttons under each section) and it will arrive and leave by itself.');
  else if (n > 1 && lay[0].split(',').length >= 3) tips.push('The first section already has most of the layers, which leaves nowhere to go. Start with one and let the others enter later.');
  if (!tips.length) tips.push('Nothing to suggest about this piece: unequal chord lengths, layers that change between sections, and a held chord to land on. Play it, and move on when each section has had its say.');
  return tips;
}
function showCoach() {
  if (hovered && hovered.isConnected) return;
  hovered = null;
  const tips = coachTips();
  $('infoName').textContent = play && said ? 'Demo' : 'Try';
  $('infoText').textContent = tips[Math.floor(Date.now() / 12000) % tips.length];
  $('info').className = 'coach';
}
setInterval(showCoach, 500);
showCoach();

// For looking inside from the browser console and from tests.
window.deaddrone = { state, seq, layers, stats };
