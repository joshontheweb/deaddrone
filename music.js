// Chords, scales, the played-layer patches and the starter pieces. No audio and
// no page here, so test/render.mjs can use the same definitions.

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const QUALITIES = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  5: [0, 7],
  sus: [0, 5, 7],
  sus4: [0, 5, 7],
  sus2: [0, 2, 7],
  6: [0, 4, 7, 9],
  7: [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  add9: [0, 4, 7, 14],
  madd9: [0, 3, 7, 14],
};

export const SCALES = {
  'Major': [0, 2, 4, 5, 7, 9, 11],
  'Minor': [0, 2, 3, 5, 7, 8, 10],
  'Major pentatonic': [0, 2, 4, 7, 9],
  'Minor pentatonic': [0, 3, 5, 7, 10],
  'Chord notes': null, // the notes of the chord that is sounding
  'All twelve': [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

export function parseNote(s) {
  const m = /^([A-Ga-g])([#b]?)$/.exec(s.trim());
  if (!m) return null;
  return (LETTER[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? 11 : 0)) % 12;
}

// "F#m" -> { name, root: 6, intervals: [0, 3, 7] }, or null.
export function parseChord(s) {
  const m = /^([A-Ga-g][#b]?)(.*)$/.exec(s.trim());
  if (!m) return null;
  const root = parseNote(m[1]);
  const iv = QUALITIES[m[2]];
  if (root === null || !iv) return null;
  return { name: m[1][0].toUpperCase() + m[1].slice(1) + m[2], root, intervals: iv };
}

// "A 6, C#m 3, F#m 6" -> { steps: [{ chord, hold }], total } or { error }.
// A chord without a number is held for 4 seconds; a section with a single
// chord never moves on by itself.
export function parseSection(text) {
  const steps = [];
  for (const part of text.split(',')) {
    const t = part.trim();
    if (!t) continue;
    const [name, secs, extra] = t.split(/\s+/);
    const chord = parseChord(name);
    if (!chord) return { error: `"${name}" is not a chord this understands` };
    let hold = 4;
    if (secs !== undefined) {
      hold = Number(secs);
      if (!(hold >= 0.5 && hold <= 120) || extra !== undefined) return { error: `"${t}": write a chord and its seconds (0.5 to 120), like "${chord.name} 6"` };
    }
    steps.push({ chord, hold });
  }
  if (!steps.length) return { error: 'No chords here' };
  return { steps, total: steps.reduce((a, s) => a + s.hold, 0) };
}

// The bed's root: the tonic between F1 and E2.
export function tonicHz(tonic, cents = 0) {
  const midi = 29 + ((tonic - 5 + 12) % 12); // F1 = 29
  return 440 * Math.pow(2, (midi - 69 + cents / 100) / 12);
}
export function tonicMidi(tonic) {
  return 29 + ((tonic - 5 + 12) % 12);
}

// The bed's notes for a chord, in semitones above the bed's root: a bass note
// within a fourth or so of the tonic, its fifth and octave, then the chord's
// other notes an octave up, then a high fifth and octave.
export function voicing(chord, tonic) {
  let r = (chord.root - tonic + 12) % 12;
  if (r > 6) r -= 12;
  const colour = chord.intervals.filter((i) => i !== 0 && i !== 7).map((i) => r + 12 + i);
  return [r, r + 7, r + 12, ...colour, r + 19, r + 24];
}

// Every note of a scale (or chord) across the keyboard's range, as MIDI numbers.
export function scaleNotes(tonic, intervals, low, high) {
  const out = [];
  for (let n = low; n <= high; n++) if (intervals.includes((n - tonic + 120) % 12)) out.push(n);
  return out;
}

// The major and minor chords that belong to a key, as names.
export function chordsInKey(key, scale) {
  const tonic = parseNote(key);
  const own = SCALES[scale];
  const sc = own && own.length === 7 ? own : SCALES[/inor/.test(scale) ? 'Minor' : 'Major'];
  const out = [];
  for (let d = 0; d < 7; d++) {
    const third = (sc[(d + 2) % 7] - sc[d] + 12) % 12, fifth = (sc[(d + 4) % 7] - sc[d] + 12) % 12;
    if (fifth === 7) out.push(NOTE_NAMES[(tonic + sc[d]) % 12] + (third === 3 ? 'm' : ''));
  }
  return out;
}

// ---------------------------------------------------------------- by chance
//
// A random chord loop in a key, made the way the starter pieces are: two to
// four chords from the key, each change keeping a note where it can, some
// chords thinned to a fifth or a suspended chord, lengths that are not all the
// same, and 10 to 23 seconds in all. `rnd` is Math.random unless a test passes
// its own.
const pcsOf = (c) => c.intervals.map((i) => (c.root + i) % 12);
const shared = (a, b) => { const B = pcsOf(b); return pcsOf(a).filter((x) => B.includes(x)).length; };
function weighted(rnd, items, weight) {
  const w = items.map(weight);
  let x = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) { x -= w[i]; if (x <= 0) return items[i]; }
  return items[items.length - 1];
}
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];

export function randomSection(key, scale, rnd = Math.random, avoid = '') {
  const tonic = parseNote(key);
  const own = SCALES[scale];
  const sc = (own && own.length === 7 ? own : SCALES[/inor/.test(scale) ? 'Minor' : 'Major']).map((i) => (tonic + i) % 12);
  const pool = chordsInKey(key, scale).map(parseChord);
  for (let tries = 0; tries < 200; tries++) {
    const n = pick(rnd, [2, 3, 3, 3, 4, 4]);
    // start at home more often than anywhere else
    const chords = [weighted(rnd, pool, (c) => (c.root === tonic ? 4 : 1))];
    while (chords.length < n) {
      const prev = chords[chords.length - 1], last = chords.length === n - 1;
      chords.push(weighted(rnd, pool.filter((c) => !chords.includes(c)), (c) =>
        [0.3, 2, 4][shared(prev, c)] * (last ? [0.5, 1.5, 2][shared(c, chords[0])] : 1)));
    }
    // thin some of them out, keeping to the notes of the key
    const names = chords.map((c) => {
      const root = c.name.replace(/m$/, ''), major = c.intervals[1] === 4;
      const options = [[c.name, 5], [`${root}5`, 2.2], [`${root}sus2`, 1], [`${root}sus`, 0.8], [major ? `${root}add9` : `${root}madd9`, 0.7], [major ? `${root}maj7` : `${root}m7`, 0.4]]
        .filter(([name]) => pcsOf(parseChord(name)).every((x) => sc.includes(x)));
      return weighted(rnd, options, (o) => o[1])[0];
    });
    const holds = names.map(() => pick(rnd, [3, 4, 4, 5, 6, 6, 8]));
    const total = holds.reduce((a, b) => a + b, 0);
    if (total < 10 || total > 23 || holds.every((h) => h === holds[0])) continue;
    const text = names.map((nm, i) => `${nm} ${holds[i]}`).join(', ');
    if (text !== avoid) return text;
  }
  return `${key} 6, ${key}5 4`;
}

// A whole piece: a held opening, two loops that start on different chords, and
// a held chord to end on, with layers that grow and then thin out.
export function randomPiece(rnd = Math.random) {
  const key = pick(rnd, ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'D#', 'F#', 'G#', 'A#', 'C#']);
  const scale = rnd() < 0.65 ? 'Major' : 'Minor';
  const m = scale === 'Minor' ? 'm' : '';
  const a = randomSection(key, scale, rnd);
  let b = a;
  for (let i = 0; i < 20 && b.split(' ')[0] === a.split(' ')[0]; i++) b = randomSection(key, scale, rnd, a);
  const open = pick(rnd, [`${key}5`, `${key}5`, `${key}sus2`, `${key}${m}`]);
  const end = pick(rnd, [`${key}5`, `${key}5`, `${key}${m}`]);
  const one = pick(rnd, ['cello', 'viola']), other = one === 'cello' ? 'viola' : 'cello';
  const layers = [
    pick(rnd, [['bed'], ['bed'], [one]]),
    ['bed', one],
    pick(rnd, [['bed', 'cello', 'viola', 'horn'], ['bed', one, 'horn'], ['bed', 'cello', 'viola']]),
    pick(rnd, [[one, other], [other], ['bed', other]]),
  ];
  // Sometimes the guitar or the voices join the middle and stay for the end.
  const extra = pick(rnd, [null, null, 'guitar', 'voices']);
  if (extra) { layers[2] = [...layers[2], extra]; layers[3] = [...layers[3], extra]; }
  return { key, scale, sections: [open, a, b, end], layers };
}

// The eight recordings the sample pads start with (in pads/). Two are
// textures made for this page; the rest are from VSCO 2 CE (see the readme).
// `loopAt` is the stretch, in seconds, that repeats without a seam.
export const PADS = [
  { name: 'Record crackle', file: 'crackle.m4a', speed: 1, loop: true, level: 0.9, loopAt: [0.2, 20.2], about: 'The surface noise of an old record. Left running quietly under a whole piece, it makes the silences between notes feel like part of a recording instead of nothing.' },
  { name: 'Room air', file: 'air.m4a', speed: 1, loop: true, level: 0.7, loopAt: [0.2, 24.2], about: 'Low, soft air that slowly rises and falls. Start it before the first chord fades in, or leave it running after the last one has gone.' },
  { name: 'Bowed cymbal', file: 'bowed.m4a', speed: 0.5, loop: false, level: 0.45, about: 'A cymbal played with a bow: a long tone with no beginning. At half speed it is lower and twice as long. One of these as a section starts is an entrance nobody can point to.' },
  { name: 'Cymbal swell', file: 'swell.m4a', speed: 0.5, loop: false, level: 0.8, about: 'A cymbal roll that grows and dies away. Start it a few seconds before moving to a fuller section, so the change arrives at its peak.' },
  { name: 'Soft gong', file: 'gong.m4a', speed: 1, loop: false, level: 0.5, about: 'One quiet gong stroke that rings for twenty seconds. Use it once, at a turning point; at half speed it is deeper and rings twice as long.' },
  { name: 'Gong scrape', file: 'scrape.m4a', speed: 0.5, loop: false, level: 0.8, about: 'Metal drawn across a gong: a thin, eerie rise. Good far back in the reverb, once or twice in a piece.' },
  { name: 'Low rumble', file: 'rumble.m4a', speed: 1, loop: false, level: 0.5, about: 'A bass drum rubbed, not struck: ten seconds of low movement. Under a held chord it adds weight without adding a note.' },
  { name: 'Metal shimmer', file: 'shimmer.m4a', speed: 0.25, loop: true, level: 0.35, loopAt: [0.2, 14.7], about: 'A triangle roll slowed to a quarter speed, which turns it into a slow, glinting haze. Bring it in for the fullest section and take it out again.' },
];

// More recordings that can be put on any pad from its settings: field
// recordings from BigSoundBank (CC0, see the readme), cut by test/mklib.py.
const FIELD = [
  { name: 'Ocean waves', file: 'ocean.m4a', speed: 1, loop: true, level: 0.6, loopAt: [0.2, 30.2], about: 'Atlantic waves breaking on a beach, half a minute that repeats without a seam. Each wave is a slow swell of its own, so it can stand in for the bed between sections; at half speed it becomes a distant roar.' },
  { name: 'Shoreline', file: 'shore.m4a', speed: 1, loop: true, level: 0.5, loopAt: [0.2, 26.2], about: 'Small waves and foam running up the sand, recorded close. Lighter and nearer than Ocean waves.' },
  { name: 'Rain', file: 'rain.m4a', speed: 1, loop: true, level: 0.6, loopAt: [0.2, 25.2], about: 'Heavy summer rain on a terrace. Left low under a whole piece it does what record crackle does, with weather in it.' },
  { name: 'Rain on canvas', file: 'tent.m4a', speed: 1, loop: true, level: 0.6, loopAt: [0.2, 23.2], about: 'Steady rain heard from inside a tent: soft, close taps. At half speed the drops turn slow and heavy.' },
  { name: 'Thunder', file: 'thunder.m4a', speed: 1, loop: false, level: 0.6, about: 'One clap of thunder that rolls away for twenty seconds. Once, at a turning point; at half speed it is a long, low rumble.' },
  { name: 'Wind in trees', file: 'wind.m4a', speed: 1, loop: true, level: 0.7, loopAt: [0.2, 28.2], about: 'Light wind moving through a forest canopy. Air with some life in it: an outdoor Room air.' },
  { name: 'Stream', file: 'stream.m4a', speed: 1, loop: true, level: 0.5, loopAt: [0.2, 19.7], about: 'A small mountain stream, steady and bright. Bright sounds sit on top of everything, so keep it low, or slow it down to make it darker.' },
  { name: 'Fireplace', file: 'fire.m4a', speed: 1, loop: true, level: 0.8, loopAt: [0.2, 26.2], about: 'A wood fire: quiet, with pops and crackles. A warmer kind of record crackle.' },
  { name: 'Forest birds', file: 'forest.m4a', speed: 1, loop: true, level: 0.5, loopAt: [0.2, 28.2], about: 'Birdsong in a forest. At quarter speed the birds become slow, low calls that no longer sound like birds.' },
  { name: 'Night field', file: 'night.m4a', speed: 1, loop: true, level: 0.5, loopAt: [0.2, 23.2], about: 'Crickets in a meadow at night, with the odd frog. A steady, high shimmer for the quiet sections.' },
  { name: 'Clock', file: 'clock.m4a', speed: 1, loop: true, level: 0.5, loopAt: [0.2, 13.218], about: 'The pendulum of a grandfather clock. The only thing here that keeps time: under music with no beat, it makes the music seem slower still. At half speed it is a slow knock.' },
  { name: 'Singing bowl', file: 'bowlsing.m4a', speed: 1, loop: false, level: 0.5, about: 'A Tibetan bowl rubbed until it sings, then left to ring for half a minute. It has a pitch of its own, which may or may not agree with the key: try the other speeds.' },
  { name: 'Struck bowl', file: 'bowl.m4a', speed: 0.5, loop: false, level: 0.7, about: 'A Tibetan bowl struck once. At half speed it is a low bell that rings for half a minute. It has a pitch of its own, which may or may not agree with the key.' },
];
// Everything a pad can be given, by file: the eight above and the field recordings.
export const LIBRARY = [...PADS, ...FIELD];

// Every setting of the bed engine (bed-processor.js). The page's sliders change
// some of these; the rest stay as they are here. The values were chosen by
// rendering with test/render.mjs and comparing the spectrum with the album's.
export const BED_DEFAULTS = {
  root: 55, voices: 18, detune: 6, glide: 1, xfade: 3, spread: 0.5,
  drift: 5, ampDrift: 0.5, wander: 0.4, driftRate: 0.7, pulseDepth: 0, pulseRate: 0.5,
  pulseSpread: 0.2, width: 0.8, shape: 0.28, tilt: 1.5, fm: 0, ring: 0,
  drive: 1.2, feedback: 0, f1cut: 1500, f1res: 0.1, f2mode: 0, f2cut: 3000,
  f2res: 0.1, vowel: 0.3, routing: 0, delayMix: 0.15, delayTime: 0.6, delayFb: 0.4,
  revMix: 0.5, revDecay: 14, volume: 0.6, bed: 0.9,
};

// Played-layer synth patches (the sampled piano is in sampler.js): knob
// settings for the synth from ../synthmatch
// (anything not listed stays at its default). A preset saved from synthmatch
// has the same form and can be loaded on the page.
export const PATCHES = {
  'Synth piano': {
    osc1_wave: 0.6, osc1_level: 0.5, osc2_wave: 0, osc2_semi: 12, osc2_fine: 2, osc2_level: 0.12,
    filter_cutoff: 1500, filter_res: 0.05, filter_key: 0.6, filter_env: 0.35, filt_a: 0.002, filt_d: 0.9, filt_s: 0,
    amp_a: 0.006, amp_d: 7, amp_s: 0, amp_r: 2.2,
    string_mix: 0.6, string_decay: 7, string_damp: 0.8,
    body_mix: 0.25, body_low: 180, body_high: 900, body_q: 3,
    level: 0.6,
  },
  'Bowed swell': {
    osc1_wave: 1.7, osc2_wave: 1.7, osc2_fine: 9, osc2_level: 0.8,
    filter_cutoff: 900, filter_res: 0.1, filter_key: 0.5, lfo_rate: 0.3, lfo_filter: 0.12,
    amp_a: 2.2, amp_d: 3, amp_s: 0.85, amp_r: 4,
    vib_rate: 4.6, vib_depth: 5, chorus_mix: 0.6,
    level: 0.5,
  },
  'Soft bell': {
    osc1_wave: 0, osc2_wave: 0, osc2_semi: 0, osc2_fine: 0, osc2_level: 0,
    fm_amount: 0.25, mod_fm: 0.3, mod_a: 0.001, mod_d: 0.5,
    filter_cutoff: 2400, filter_key: 0.4,
    amp_a: 0.004, amp_d: 6, amp_s: 0, amp_r: 5,
    level: 0.5,
  },
};

// Starter pieces. Each section is a chord loop ("chord seconds, ...") or a
// single held chord. `layers` says which of bed, cello, viola, horn, guitar and voices play in
// each section (the bed alone when it is left out). Loop lengths, the open fifths and suspended chords, and
// the loop-then-settle shape follow what the album measures as.
export const PIECES = [
  { name: 'Fifteen', key: 'A', scale: 'Major', sections: ['A 6, C#m 3, F#m 6', 'A5 6, F#m 6, E5 3', 'A5'], layers: [['bed'], ['bed', 'cello', 'viola'], ['cello']] },
  { name: 'Two rooms', key: 'D', scale: 'Major', sections: ['D 6, Asus 6, G5 2', 'Bm 4, G5 4, D 6', 'D5'], layers: [['bed'], ['bed', 'guitar'], ['guitar', 'voices']] },
  { name: 'Slow turn', key: 'E', scale: 'Major', sections: ['Esus2 8', 'E5 8, A 8, F# 8', 'Esus2 6, E5 4, B5 2', 'E5'] },
  { name: 'Settling', key: 'F#', scale: 'Minor', sections: ['F#m 8, A5 6, C#sus 5', 'F#m 6, D 14', 'D5'], layers: [['cello'], ['bed', 'cello', 'horn'], ['bed']] },
  { name: 'One chord', key: 'B', scale: 'Major', sections: ['B5', 'B 12, Bm 4, D5 7', 'B'], layers: [['bed'], ['bed', 'voices'], ['bed', 'voices', 'guitar']] },
];
