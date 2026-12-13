// The demo song: a piece and a score that plays it. The score drives the same
// things the performer does by hand (sections, notes, loop record, fades), so
// everything in it can also be played live.
import { parseNote } from './music.js';

export const DEMO_PIECE = {
  name: 'Demo song', key: 'D', scale: 'Major', demo: true,
  sections: ['D5', 'D 6, Bm 5, G 4', 'Bm 6, G 6, D 4, Asus 4', 'D5'],
  // which layers play in each section: it starts thin, fills, and ends thinner than it began
  layers: [['bed'], ['bed', 'cello'], ['bed', 'cello', 'viola', 'horn'], ['cello', 'viola']],
};

const midi = (name) => { const m = /^([A-G][#b]?)(-?\d)$/.exec(name); return 12 * (Number(m[2]) + 1) + parseNote(m[1]); };
const ev = [];
const at = (t, what, value) => ev.push({ t, do: what, value });
// notes(patch, start, [[seconds after start, note, how long it is held, how hard (0 to 1)], ...])
const notes = (patch, base, list) => { for (const [t, n, dur, vel = 0.5] of list) ev.push({ t: base + t, do: 'note', patch, note: midi(n), dur, vel }); };
const PIANO = 'Piano', SWELL = 'Bowed swell', BELL = 'Soft bell';

// 0:00  One held chord. The bed fades in; two slow bowed notes over it.
at(0, 'fade', { to: 0.6, secs: 12 });
at(0, 'say', 'One held chord and nothing else, fading in over twelve seconds. Starting from almost nothing is what makes each later entrance count.');
at(6, 'say', 'Two long bowed notes, both notes of the chord. Few notes, held long, with time between them.');
notes(SWELL, 0, [[6, 'A4', 8], [15, 'F#4', 8]]);

// 0:26  First loop, 15 seconds: D, B minor, G. The piano figure goes onto the
// loop, so it comes round again by itself, quieter and duller each time.
const A = 26;
at(A, 'section', 1);
at(A, 'rec', true);
at(A, 'say', 'First loop: three chords lasting 6, 5 and 4 seconds, so it never feels like counted bars. The cellos come in by themselves. Loop record is on: this piano figure is going onto the tape.');
at(A + 15, 'say', 'Second pass. The piano now comes round by itself, so the hands are free: a few high bell notes answer it.');
at(A + 30, 'say', 'Loop record is off. Each pass the tape gets quieter and duller, so the figure sinks into the distance instead of repeating forever. One low note underneath.');
notes(PIANO, A, [
  [0, 'F#4', 1.4, 0.6], [1.5, 'A4', 1.4, 0.45], [3, 'D5', 1.4, 0.55], [4.5, 'A4', 1.4, 0.4],
  [6, 'F#4', 1.4, 0.6], [7.5, 'B4', 1.4, 0.45], [9, 'D5', 1.8, 0.5],
  [11, 'G4', 1.4, 0.55], [12.5, 'B4', 1.2, 0.4], [13.5, 'D5', 1.4, 0.35],
]);
// second time round: a few high bell notes answer it
notes(BELL, A + 15, [[2.25, 'F#5', 2, 0.6], [5.25, 'E5', 2, 0.5], [8.25, 'F#5', 2, 0.6], [12, 'B5', 2.5, 0.45]]);
// third and fourth: recording off, the loop sinks; a low bowed note, then piano bass
at(A + 30, 'rec', false);
notes(SWELL, A + 30, [[0, 'D3', 12]]);
notes(PIANO, A + 45, [[0, 'D3', 4, 0.7], [6, 'B2', 4, 0.6], [11, 'G2', 3.5, 0.65]]);

// 1:26  Second loop, 20 seconds: B minor, G, D, A suspended.
const B = 86;
at(B, 'section', 2);
at(B, 'rec', true);
at(B, 'say', 'Second loop, 20 seconds, starting on the minor chord. Violas and horns join one voice at a time: this is the fullest the piece gets.');
at(B + 40, 'say', 'Nothing new goes onto the loop now. One long note and two soft piano notes while it sinks.');
notes(PIANO, B, [
  [0, 'B3', 1.4, 0.7], [1.5, 'F#4', 1.4, 0.5], [3, 'D5', 1.4, 0.6], [4.5, 'C#5', 1.4, 0.45],
  [6, 'B3', 1.4, 0.65], [7.5, 'G4', 1.4, 0.5], [9, 'D5', 1.4, 0.6], [10.5, 'B4', 1.4, 0.4],
  [12, 'A3', 0.9, 0.7], [13, 'F#4', 0.9, 0.55], [14, 'D5', 1.8, 0.65],
  [16, 'A3', 0.9, 0.7], [17, 'E4', 0.9, 0.55], [18, 'D5', 0.9, 0.65], [19, 'E5', 1.5, 0.75],
]);
notes(BELL, B + 20, [[3, 'F#5', 2.5, 0.6], [9, 'G5', 2.5, 0.55], [13.5, 'A5', 2, 0.65], [17.5, 'E5', 2.5, 0.5]]);
notes(SWELL, B + 20, [[0, 'B3', 5], [6, 'G3', 5], [12, 'D4', 3.5], [16, 'A3', 3.5]]);
at(B + 40, 'rec', false);
notes(SWELL, B + 40, [[0, 'F#4', 10]]);
notes(PIANO, B + 40, [[6, 'D5', 2, 0.45], [12, 'A4', 2, 0.35]]);

// 2:26  Back to the one held chord. The loop keeps turning and sinks away
// under a last few notes; then everything fades.
const C = 146;
at(C, 'section', 3);
at(C, 'say', 'Back to the first chord, held. The bed leaves and the cellos and violas carry it alone: the piece ends with less than it had in the middle.');
at(C + 30, 'say', 'Fade out over twenty seconds. The loop is still turning under it; nothing stops, it only gets further away.');
notes(SWELL, C, [[4, 'D3', 20]]);
notes(PIANO, C, [[2, 'D4', 2, 0.6], [4, 'A4', 2, 0.5], [7, 'F#5', 3, 0.55], [12, 'D5', 3, 0.45], [18, 'A4', 3, 0.35], [24, 'D4', 4, 0.25]]);
at(C + 30, 'fade', { to: 0, secs: 20 });

export const DEMO_SCORE = ev.sort((a, b) => a.t - b.t);
export const DEMO_LENGTH = C + 52;
