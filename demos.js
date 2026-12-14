// Seven more demo songs. Like demo.js, each is a piece and a score that makes
// the performer's own moves, so everything in them can be played by hand.
// Each one leans on a different part of the instrument:
//
//   Slow piano        the piano alone over record crackle; the bed arrives late
//   Bowed and frozen  no piano: strings and horn played by hand, freeze, riding a level
//   Tape              one loop left recording, a few notes a pass, brightness opening and closing
//   Far away          single high notes into a long echo, room air, a cymbal swell into the middle
//   Undertow          low and dark: sustain builds chords from single notes, hold chord stops the loop
//   First light       bright chords with an extra note in them, and a melody made of the notes they share
//   Shoreline         waves from the pad library, a felted piano, the swelled guitar and the voices
//
// `v` is where the sliders stand at the start (anything not listed is at its
// default) and `pads` puts a library recording on a pad for as long as the
// demo plays; the page puts the performer's own settings back afterwards.
import { parseNote } from './music.js';

const midi = (name) => { const m = /^([A-G][#b]?)(-?\d)$/.exec(name); return 12 * (Number(m[2]) + 1) + parseNote(m[1]); };
const PIANO = 'Piano', SWELL = 'Bowed swell', BELL = 'Soft bell', SYNTH = 'Synth piano', CELLO = 'Cello', VIOLA = 'Viola', HORN = 'Horn', GUITAR = 'Guitar', VOICES = 'Voices';
// The pads, by what is on them (PADS in music.js).
const CRACKLE = 0, AIR = 1, BOWED = 2, CYMBAL = 3, GONG = 4, SCRAPE = 5, RUMBLE = 6, SHIMMER = 7;

function score() {
  const ev = [];
  const at = (t, what, value) => ev.push({ t, do: what, value });
  return {
    at,
    say: (t, text) => at(t, 'say', text),
    // notes(patch, start, [[seconds after start, note, how long it is held, how hard (0 to 1)], ...])
    notes: (patch, base, list) => { for (const [t, n, dur, vel = 0.5] of list) ev.push({ t: base + t, do: 'note', patch, note: midi(n), dur, vel }); },
    // a slider moved steadily from one value to another
    move: (id, t, from, to, secs) => { for (let x = 0; x <= secs; x += 0.5) ev.push({ t: t + x, do: 'set', id, value: Math.round((from + (to - from) * x / secs) * 1000) / 1000 }); },
    events: () => ev.sort((a, b) => a.t - b.t),
  };
}

// ------------------------------------------------------------- Slow piano
// E minor. The piano plays alone over the crackle of a record for most of a
// minute; the bed and then the cellos come in underneath it.
function slowPiano() {
  const s = score();
  const piece = {
    name: 'Slow piano', key: 'E', scale: 'Minor',
    sections: ['Em', 'Em 8, C 6, G 6', 'Em 8, C 6, Am 6', 'C 8, G 6, D 4, Em 6', 'E5'],
    layers: [[], [], ['bed'], ['bed', 'cello'], ['cello']],
  };
  s.at(0.5, 'pad', CRACKLE);
  s.say(0, 'No fade in and no chord: only the crackle of a record (pad 1). A little noise first makes the first note sound as if it were found on an old recording.');

  // 0:06  Twenty-second loop, twice, piano alone: a low note, two notes
  // climbing from it, and one note on top that is left to ring.
  const A = 6;
  s.at(A, 'section', 1);
  s.say(A, 'The piano alone, with no layer switched on in this section. A low note, two notes climbing from it, and one high note left to ring until the chord changes.');
  s.notes(PIANO, A, [
    [0, 'E3', 7, 0.55], [1.2, 'B3', 5, 0.4], [2.4, 'G4', 5, 0.42], [4.4, 'B4', 3.4, 0.55],
    [8, 'C3', 5.6, 0.55], [9.2, 'G3', 4, 0.38], [10.4, 'E4', 3.4, 0.42], [12, 'G4', 2, 0.5],
    [14, 'G2', 5.6, 0.55], [15.2, 'D4', 4, 0.38], [16.4, 'B3', 3.4, 0.4], [18, 'D5', 2, 0.5],
  ]);
  s.say(A + 20, 'The same again with one change: the top notes move up. Repeating a shape and changing one thing is most of what a melody needs here.');
  s.notes(PIANO, A + 20, [
    [0, 'E3', 7, 0.6], [1.2, 'B3', 5, 0.42], [2.4, 'G4', 5, 0.45], [4.4, 'E5', 3.4, 0.62],
    [8, 'C3', 5.6, 0.58], [9.2, 'G3', 4, 0.4], [10.4, 'E4', 3.4, 0.45], [12, 'E5', 2, 0.55],
    [14, 'G2', 5.6, 0.58], [15.2, 'D4', 4, 0.4], [16.4, 'B3', 3.4, 0.42], [17.6, 'D5', 1.2, 0.5], [18.8, 'B4', 1.2, 0.4],
  ]);

  // 0:46  The last chord becomes A minor, and the bed comes in under the piano.
  const B = 46;
  s.at(B, 'section', 2);
  s.say(B, 'The bed comes in now, long after the piano: the section has the Bed layer switched on. The third chord has changed from G to A minor, a darker turn.');
  s.notes(PIANO, B, [
    [0, 'E3', 7, 0.55], [1.2, 'B3', 5, 0.4], [2.4, 'G4', 5, 0.42], [4.4, 'B4', 3.4, 0.5],
    [8, 'C3', 5.6, 0.55], [9.2, 'G3', 4, 0.38], [10.4, 'E4', 3.4, 0.42], [12, 'C5', 2, 0.5],
    [14, 'A2', 5.6, 0.55], [15.2, 'E4', 4, 0.38], [16.4, 'C4', 3.4, 0.4], [18, 'A4', 2, 0.45],
  ]);
  s.say(B + 20, 'The left hand stops. Only the top notes are left, further apart, and the bed fills the space the piano has given up.');
  s.notes(PIANO, B + 20, [[0.4, 'B4', 6, 0.5], [8.4, 'C5', 4, 0.45], [14.4, 'A4', 5, 0.42]]);

  // 1:26  A new loop that starts away from home, with cellos. A few high notes
  // go onto the loop so that they return during the ending.
  const C = 86;
  s.at(C, 'section', 3);
  s.at(C, 'rec', true);
  s.say(C, 'A new loop that starts on C, away from home, with the cellos. Loop record is on for one pass, so these notes will still be coming round at the end.');
  s.notes(PIANO, C, [
    [0, 'C3', 7, 0.6], [1.2, 'G3', 5, 0.42], [2.4, 'E4', 5, 0.45], [4.4, 'G4', 3.4, 0.55],
    [8, 'G2', 5.6, 0.58], [9.2, 'D4', 4, 0.4], [10.4, 'B4', 3.4, 0.5],
    [14, 'D3', 3.6, 0.55], [15.2, 'A3', 2.6, 0.4], [16.4, 'F#4', 1.6, 0.48],
    [18, 'E3', 5.6, 0.55], [19.2, 'B3', 4.4, 0.4], [20.4, 'G4', 3.4, 0.45],
  ]);
  s.at(C + 24, 'rec', false);
  s.say(C + 24, 'Loop record is off. The hands play only bass notes now, and the piano on the tape answers from further away each time.');
  s.notes(PIANO, C + 24, [[0, 'C2', 7, 0.6], [8, 'G2', 5, 0.55], [14, 'D3', 3.5, 0.5], [18, 'E2', 5.5, 0.6]]);

  // 2:14  One held fifth. The bed leaves; the cellos and the tape are what is left.
  const D = 134;
  s.at(D, 'section', 4);
  s.say(D, 'One held chord with no third in it, neither major nor minor. The bed has gone; the cellos, the tape and the crackle are left.');
  s.notes(PIANO, D, [[3, 'E3', 6, 0.5], [5, 'B3', 5, 0.38], [11, 'E4', 5, 0.35], [19, 'B3', 5, 0.28], [28, 'E3', 8, 0.25]]);
  s.say(D + 26, 'Fade out. The crackle is the last thing to go, as it was the first to arrive.');
  s.at(D + 26, 'fade', { to: 0, secs: 22 });
  return { name: 'Demo 2: Slow piano', piece, v: { volume: 0.6, f1cut: 1100, revDecay: 9, revMix: 0.4, delayMix: 0.06, bed: 0.65, celloLevel: 0.45 }, sec: 0, events: s.events(), length: D + 50 };
}

// ------------------------------------------------------- Bowed and frozen
// G major, and no piano. Two viola notes are frozen and become the drone the
// piece stands on; horn, cello and viola are played by hand over layers whose
// level is moved while they play.
function bowed() {
  const s = score();
  const piece = {
    name: 'Bowed and frozen', key: 'G', scale: 'Major',
    sections: ['Gsus2', 'G 10, Em 8', 'C 8, G 6, D 8', 'G5'],
    layers: [[], ['cello'], ['bed', 'cello', 'horn'], ['viola']],
  };
  s.at(0, 'fade', { to: 0.6, secs: 6 });
  s.say(0, 'No bed and no piano in this one. Two viola notes are played by hand and then frozen (Tab), so they go on sounding after the keys are let go.');
  s.notes(VIOLA, 0, [[2, 'D4', 7, 0.3], [2.3, 'G4', 6.7, 0.3]]);
  s.at(7.6, 'freeze', 'swap');
  s.say(11, 'A third note is frozen on top of the first two (Shift and Tab). The three of them are now the drone for the piece, and both hands are free.');
  s.notes(VIOLA, 0, [[11.5, 'A4', 6.5, 0.3]]);
  s.at(16.6, 'freeze', 'add');

  // 0:22  Two long chords. The cello layer enters and its level is ridden up
  // and back down while a horn plays three notes.
  const A = 22;
  s.at(A, 'section', 1);
  s.say(A, 'Two long chords, 10 and 8 seconds. The cello layer comes in very quietly and its level is being moved by hand (hold = and -): a swell that takes twenty seconds.');
  s.move('celloLevel', A, 0.15, 0.7, 20);
  s.notes(HORN, A, [[3, 'B3', 6, 0.35], [11, 'G3', 6, 0.35]]);
  s.say(A + 18, 'The swell turns round and goes back down. A horn, played by hand, holds one note per chord and nothing more.');
  s.move('celloLevel', A + 20, 0.7, 0.3, 16);
  s.notes(HORN, A + 18, [[1, 'D4', 7, 0.4], [10, 'E4', 6, 0.4]]);
  s.at(A + 30, 'pad', BOWED);

  // 0:58  The fullest part. The frozen notes are let go as the bed arrives.
  const B = 58;
  s.at(B, 'section', 2);
  s.at(B, 'freeze', 'off');
  s.say(B, 'The frozen notes are let go and the bed takes over from them, so the ground changes without a gap. A bowed cymbal (pad 3) covers the join. Low cello notes are played by hand.');
  s.move('celloLevel', B, 0.3, 0.5, 6);
  s.notes(CELLO, B, [[0, 'C2', 7.5, 0.45], [8, 'G2', 5.5, 0.4], [14, 'D2', 7.5, 0.45]]);
  s.say(B + 22, 'Second time round, a viola line on top: four notes in 22 seconds, each one a note of the chord under it.');
  s.notes(CELLO, B + 22, [[0, 'C2', 7.5, 0.45], [8, 'G2', 5.5, 0.4], [14, 'D2', 7.5, 0.4]]);
  s.notes(VIOLA, B + 22, [[0.5, 'E4', 6.5, 0.4], [8.3, 'D4', 5, 0.4], [14.3, 'F#4', 3.5, 0.45], [18, 'A4', 3.6, 0.4]]);
  // two notes to freeze for the ending
  s.notes(VIOLA, B + 36, [[2.5, 'D4', 6, 0.3], [2.8, 'G4', 5.7, 0.3]]);
  s.at(B + 43.4, 'freeze', 'swap');

  // 1:42  One held fifth, with the violas and a newly frozen pair of notes.
  const C = 102;
  s.at(C, 'section', 3);
  s.say(C, 'The ending stands on a newly frozen pair of notes, the same two the piece began with. One long horn note, one long cello note.');
  s.notes(HORN, C, [[4, 'G3', 11, 0.3]]);
  s.notes(CELLO, C, [[12, 'G2', 16, 0.3]]);
  s.move('violaLevel', C + 14, 0.5, 0.15, 18);
  s.say(C + 26, 'Fade out, and the frozen notes are let go while it fades.');
  s.at(C + 26, 'fade', { to: 0, secs: 20 });
  s.at(C + 38, 'freeze', 'off');
  return { name: 'Demo 3: Bowed and frozen', piece, v: { volume: 0, f1cut: 1300, revDecay: 20, revMix: 0.6, celloLevel: 0.15, playedLevel: 0.55 }, sec: 0, events: s.events(), length: C + 50 };
}

// ------------------------------------------------------------------- Tape
// A major. One 23-second loop, with loop record left on for four passes and
// only three or four notes added on each. The tape keeps most of every pass
// and wobbles; the brightness opens over two minutes and closes again.
function tape() {
  const s = score();
  const loop = 'A 9, F#m 6, D 8';
  const piece = {
    name: 'Tape', key: 'A', scale: 'Major',
    sections: [loop, loop, 'A5'],
    layers: [['bed'], ['bed', 'viola'], ['bed']],
  };
  s.at(0, 'fade', { to: 0.6, secs: 10 });
  s.at(0, 'rec', true);
  s.say(0, 'One loop of 23 seconds for the whole piece. Loop record is on from the start and stays on, but each pass adds only three or four notes. The tape is set to keep 92% of every pass, so they pile up slowly.');
  s.notes(BELL, 0, [[1, 'E5', 3, 0.55], [10, 'C#5', 3, 0.5], [16.5, 'F#5', 3, 0.5]]);
  s.say(23, 'Second pass: a different sound, low down, in the gaps the bells left. Brightness starts to open (it is being moved by hand) and will take a minute to get there.');
  s.notes(SYNTH, 23, [[0, 'A2', 5, 0.6], [9, 'F#2', 4, 0.55], [15, 'D3', 3, 0.5], [19.5, 'A3', 2.5, 0.4]]);
  s.move('f1cut', 23, 700, 2200, 66);
  s.say(46, 'Third pass: bells again, in different places. Nothing is in time with anything else; the loop is what holds it together.');
  s.notes(BELL, 46, [[4, 'A5', 3, 0.5], [12.5, 'A4', 3, 0.5], [20, 'D5', 2.5, 0.45]]);
  s.say(69, 'Fourth pass: three long bowed notes, and that is the last thing to go on. The tape wobble is turned up, so the older layers have started to drift out of tune.');
  s.notes(SWELL, 69, [[0, 'C#4', 8, 0.5], [9, 'A3', 5.5, 0.5], [15, 'F#4', 7, 0.5]]);

  // 1:32  Same chords, now with violas and a slow shimmer; nothing is played.
  const B = 92;
  s.at(B, 'rec', false);
  s.at(B, 'section', 1);
  s.at(B, 'pad', SHIMMER);
  s.say(B, 'Loop record is off and nothing is played for two passes. The chords are the same, but this section adds violas, and a slowed-down metal shimmer (pad 8) is running. Listening is part of playing.');
  s.say(B + 23, 'Brightness is coming back down. The loop loses a little on every pass, so the first bells are nearly gone by now.');
  s.move('f1cut', B + 23, 2200, 600, 45);

  // 2:18  One held fifth while the tape runs down.
  const C = 138;
  s.at(C, 'section', 2);
  s.at(C, 'pad', SHIMMER);
  s.say(C, 'One held chord. The tape goes on turning under it, darker each time, and two last bell notes are played over it but not recorded.');
  s.notes(BELL, C, [[4, 'E5', 4, 0.4], [14, 'A4', 5, 0.35]]);
  s.say(C + 22, 'Fade out over 25 seconds.');
  s.at(C + 22, 'fade', { to: 0, secs: 25 });
  return { name: 'Demo 4: Tape', piece, v: { volume: 0, f1cut: 700, keep: 0.92, dark: 0.45, wobble: 0.6, hiss: 0.5, loopLevel: 0.75, delayMix: 0.2 }, sec: 0, events: s.events(), length: C + 50 };
}

// --------------------------------------------------------------- Far away
// C major. Single high piano notes, a long way apart, into a long echo and a
// longer reverb; room air underneath; a cymbal swell carries it into the middle.
function farAway() {
  const s = score();
  const piece = {
    name: 'Far away', key: 'C', scale: 'Major pentatonic',
    sections: ['C5', 'C 12, Am 8', 'F 8, C 6, G5 6, Am 4', 'Csus2'],
    layers: [['horn'], ['bed', 'horn'], ['bed', 'cello', 'viola'], ['bed']],
  };
  s.at(0, 'pad', AIR);
  s.at(0, 'fade', { to: 0.6, secs: 14 });
  s.say(0, 'Room air (pad 2) and two horns, fading in. The echo is turned up and set to about a second, and the reverb is long: every note played here will be heard several times.');
  s.notes(PIANO, 0, [[10, 'G5', 2, 0.45], [16, 'E5', 2, 0.4]]);
  s.say(9, 'Single piano notes, six seconds apart. The echo fills the gap, so playing more would only blur it.');

  // 0:22  Two long chords, 12 and 8 seconds. Notes come in pairs.
  const A = 22;
  s.at(A, 'section', 1);
  s.say(A, 'Two chords, 12 and 8 seconds, and the bed comes in. The notes now come in pairs a second apart, close to the echo time, so the echo falls between them.');
  s.notes(PIANO, A, [[1, 'E5', 2, 0.5], [2.1, 'G5', 2, 0.42], [7, 'D5', 2, 0.45], [13, 'C5', 2, 0.5], [14.1, 'E5', 2, 0.4]]);
  s.say(A + 20, 'A low note under each chord, and the pairs move higher. A cymbal swell (pad 4) has been started early so that it peaks as the next section arrives.');
  s.notes(PIANO, A + 20, [[0, 'C3', 6, 0.6], [3, 'G5', 2, 0.48], [4.1, 'A5', 2, 0.42], [9, 'E5', 2, 0.42], [12, 'A2', 5, 0.55], [15, 'C5', 2, 0.48], [16.1, 'D5', 2, 0.4]]);
  s.at(A + 26, 'pad', CYMBAL);

  // 1:02  Four chords in 24 seconds, strings in place of horns. One pass goes
  // onto the loop; the next is left to long bowed notes.
  const B = 62;
  s.at(B, 'section', 2);
  s.at(B, 'rec', true);
  s.say(B, 'The middle: four chords, cellos and violas in place of the horns. The piano comes down into the middle of the keyboard and this pass goes onto the loop.');
  s.notes(PIANO, B, [
    [0, 'F3', 5, 0.6], [1.5, 'A4', 3, 0.45], [3, 'C5', 3, 0.5], [5, 'F5', 2.5, 0.45],
    [8, 'E3', 4, 0.55], [9.5, 'G4', 3, 0.4], [11, 'C5', 2.5, 0.5],
    [14, 'G3', 4, 0.55], [15.5, 'D5', 3, 0.45], [17, 'G5', 2.5, 0.5],
    [20, 'A3', 3.5, 0.5], [21.5, 'E5', 2.3, 0.45],
  ]);
  s.at(B + 24, 'rec', false);
  s.say(B + 24, 'The piano stops and is left to the loop and the echo. Four long bowed notes, one to a chord.');
  s.notes(SWELL, B + 24, [[0, 'A4', 7, 0.5], [8, 'G4', 5.5, 0.5], [14, 'D5', 5.5, 0.5], [20, 'C5', 4, 0.5]]);

  // 1:50  Back to one held chord, with a single gong stroke to mark it.
  const C = 110;
  s.at(C, 'section', 3);
  s.at(C + 0.5, 'pad', GONG);
  s.say(C, 'One soft gong stroke (pad 5) marks the return to a single held chord. It is the only time it is used: a sound heard once is remembered.');
  s.notes(PIANO, C, [[4, 'G5', 2, 0.42], [5.1, 'D5', 2, 0.36], [13, 'C5', 2, 0.38], [22, 'G4', 3, 0.28]]);
  s.say(C + 24, 'Fade out over 25 seconds, with the room air still running.');
  s.at(C + 24, 'fade', { to: 0, secs: 25 });
  return { name: 'Demo 5: Far away', piece, v: { volume: 0, f1cut: 1800, delayMix: 0.45, delayTime: 1.1, revDecay: 25, revMix: 0.6, hornLevel: 0.5 }, sec: 0, events: s.events(), length: C + 52 };
}

// --------------------------------------------------------------- Undertow
// D minor, low and slow. Sustain turns single cello and horn notes into
// chords; in the middle the loop is stopped on one chord with Hold chord and
// started again.
function undertow() {
  const s = score();
  const piece = {
    name: 'Undertow', key: 'D', scale: 'Minor',
    sections: ['D5', 'Dm 9, Bb 7, Gm 6', 'Bb 8, F 6, C 5, Dm 4', 'Dsus2'],
    layers: [['cello'], ['bed', 'cello'], ['bed', 'cello', 'horn'], ['horn']],
  };
  s.at(0, 'fade', { to: 0.6, secs: 10 });
  s.at(2, 'pad', RUMBLE);
  s.say(0, 'A low rumble (pad 7) and two cellos on an open fifth, fading in. Brightness is turned well down for this one, so everything sits low.');
  s.at(6, 'sustain', true);
  s.say(6, 'Sustain is on (Space). Three cello notes are played one at a time and each goes on sounding after its key is let go, so one finger builds a chord.');
  s.notes(CELLO, 0, [[6.5, 'D2', 3, 0.35], [10, 'A2', 3, 0.35], [13.5, 'D3', 3, 0.3]]);

  // 0:22  22-second loop. The sustained notes are let go as the bed arrives.
  const A = 22;
  s.at(A, 'section', 1);
  s.at(A + 0.5, 'sustain', false);
  s.say(A, 'Sustain is off, and the held notes leave as the bed arrives under them. The piano plays a low note and two above it on each chord. Every one is a lit key: a note of the chord that is sounding.');
  s.notes(PIANO, A, [
    [0, 'D2', 8, 0.6], [2, 'A3', 5, 0.4], [4, 'F4', 4, 0.45],
    [9, 'Bb2', 6, 0.55], [11, 'F4', 4, 0.4], [13, 'D4', 3, 0.4],
    [16, 'G2', 5, 0.55], [18, 'D4', 3, 0.4], [19.5, 'Bb3', 2.5, 0.38],
  ]);
  s.say(A + 22, 'Second pass, with a melody on top. The middle note of each three is an unlit key, on its way down from one lit key to the next: it is not held, so it does not clash.');
  s.notes(PIANO, A + 22, [
    [0, 'D2', 8, 0.55], [1, 'A4', 2.5, 0.5], [3.5, 'G4', 1.2, 0.4], [4.7, 'F4', 3.5, 0.45],
    [9, 'Bb2', 6, 0.5], [9.5, 'D5', 2.5, 0.5], [12, 'C5', 1.2, 0.4], [13.2, 'Bb4', 2.5, 0.45],
    [16, 'G2', 5, 0.5], [16.5, 'D5', 2, 0.5], [18.5, 'C5', 1.2, 0.4], [19.7, 'Bb4', 2.2, 0.42],
  ]);

  // 1:06  The loop is stopped on D minor for sixteen seconds.
  const H = 66;
  s.at(H + 2, 'hold', true);
  s.say(H + 2, 'Hold chord is on (\\ key): the loop has stopped on D minor and will stay there. A pause made by not moving, with a gong scrape (pad 6) and one long horn note in it.');
  s.at(H + 4, 'pad', SCRAPE);
  s.notes(PIANO, H, [[0, 'D2', 9, 0.55]]);
  s.notes(HORN, H, [[6, 'A3', 10, 0.35]]);
  s.at(H + 18, 'hold', false);
  s.say(H + 18, 'Hold chord is off, and the loop moves on at once to its next chord, as if nothing had happened.');
  s.notes(PIANO, H + 18, [[0.5, 'Bb2', 6, 0.55], [2, 'F4', 3, 0.4], [7.3, 'G2', 5, 0.55], [8.8, 'D4', 3, 0.4]]);

  // 1:37  A second loop that starts away from home; the horns join. One pass
  // goes onto the tape.
  const B = 97;
  s.at(B, 'section', 2);
  s.at(B, 'rec', true);
  s.say(B, 'A new loop of four chords that starts on B flat and only reaches home at its end. The horns join. This pass is going onto the loop.');
  s.notes(PIANO, B, [
    [0, 'Bb2', 7, 0.6], [1.5, 'F4', 2, 0.45], [3, 'Bb4', 2, 0.5], [4.5, 'D5', 3, 0.5],
    [8, 'F2', 5.5, 0.58], [9.5, 'C4', 2, 0.42], [11, 'A4', 2.5, 0.5],
    [14, 'C3', 4.5, 0.55], [15.5, 'G4', 2, 0.45], [17, 'E4', 1.8, 0.4],
    [19, 'D3', 3.8, 0.55], [20.5, 'A4', 2.3, 0.45],
  ]);
  s.at(B + 23, 'rec', false);
  s.say(B + 23, 'Loop record is off. The piano is on the tape now, so the hands change to the cello: one long note to each chord, climbing by step.');
  s.notes(CELLO, B + 23, [[0, 'D4', 7.5, 0.4], [8, 'C4', 5.5, 0.4], [14, 'E4', 4.5, 0.4], [19, 'F4', 3.8, 0.42]]);
  s.at(B + 43, 'pad', RUMBLE);

  // 2:23  One held chord; a horn chord built with sustain, as at the start.
  const C = 143;
  s.at(C, 'section', 3);
  s.say(C, 'One held chord, and the rumble again. The bed and cellos have gone. Sustain is on once more, and three horn notes are stacked into a chord as the cello notes were at the start.');
  s.at(C + 2, 'sustain', true);
  s.notes(HORN, C, [[3, 'D3', 3, 0.3], [7, 'A3', 3, 0.3], [11, 'E4', 3, 0.28]]);
  s.say(C + 22, 'Fade out. Sustain is let go half way through the fade, so the horn chord leaves before the room does.');
  s.at(C + 22, 'fade', { to: 0, secs: 22 });
  s.at(C + 34, 'sustain', false);
  return { name: 'Demo 6: Undertow', piece, v: { volume: 0, f1cut: 900, xfade: 5, revDecay: 18, revMix: 0.55, celloLevel: 0.4, hornLevel: 0.35 }, sec: 0, events: s.events(), length: C + 48 };
}

// ------------------------------------------------------------ First light
// F major and brighter than the others. The chords have a fourth note in
// them (added ninths, major sevenths, a sixth), they change very slowly, and
// the melody keeps to the notes that neighbouring chords share.
function firstLight() {
  const s = score();
  const piece = {
    name: 'First light', key: 'F', scale: 'Major',
    sections: ['Fadd9', 'Fmaj7 9, Dm7 6, Bbmaj7 8', 'Bbadd9 7, F6 5, Csus 6', 'Fmaj7'],
    layers: [['bed'], ['bed', 'viola'], ['bed', 'viola', 'cello'], ['viola']],
  };
  s.at(0, 'pad', SHIMMER);
  s.at(0, 'fade', { to: 0.6, secs: 12 });
  s.say(0, 'A brighter one. The chord is F with a ninth added, so four notes are lit on the keys instead of three, and a slowed metal shimmer (pad 8) runs under it. Three bell notes, all lit keys.');
  s.notes(BELL, 0, [[6, 'G5', 3, 0.45], [10.5, 'C5', 3, 0.4], [15, 'A5', 3, 0.42]]);

  // 0:22  23-second loop of seventh chords; the bed takes six seconds to
  // change chord. One pass of synth piano goes onto the loop.
  const A = 22;
  s.at(A, 'section', 1);
  s.at(A, 'rec', true);
  s.say(A, 'Three chords with sevenths in them. Chord change is set to six seconds, so the bed is nearly always between two chords. A soft synth piano goes onto the loop for one pass.');
  s.notes(SYNTH, A, [
    [0.5, 'F3', 6, 0.5], [2, 'E4', 3, 0.4], [3.5, 'A4', 3, 0.45], [5.5, 'C5', 3, 0.4],
    [9.5, 'D3', 5, 0.5], [11, 'C4', 2.5, 0.4], [12.5, 'F4', 2.5, 0.42],
    [15.5, 'Bb2', 6, 0.5], [17, 'A4', 3, 0.42], [18.5, 'D5', 3, 0.45], [20.5, 'F5', 2.2, 0.4],
  ]);
  s.at(A + 23, 'rec', false);
  s.say(A + 23, 'Loop record is off. Watch the A keys: they stay lit through all three chords, because every chord here has an A in it. The bells keep coming back to that note.');
  s.notes(BELL, A + 23, [[1, 'A5', 3, 0.5], [5, 'E5', 3, 0.4], [10, 'A5', 3, 0.45], [13, 'C5', 2, 0.4], [16, 'A5', 3, 0.45], [20, 'D5', 2.5, 0.4]]);

  // 1:08  18-second loop, three times. Viola by hand; brightness opens and closes.
  const B = 68;
  s.at(B, 'section', 2);
  s.say(B, 'A shorter loop, 18 seconds, and the cellos join. A viola is played by hand, one note to a chord. Brightness is being opened slowly over the next half minute.');
  s.move('f1cut', B, 2400, 3600, 30);
  s.notes(VIOLA, B, [[0.5, 'D4', 6, 0.4], [7.3, 'C4', 4.5, 0.4], [12.3, 'G4', 5.2, 0.4]]);
  s.notes(BELL, B, [[3, 'C5', 2.5, 0.4], [9, 'A5', 2.5, 0.4]]);
  s.say(B + 18, 'Second pass: the viola goes a third higher and a low synth piano note marks each chord. A bowed cymbal (pad 3) is on its way in.');
  s.notes(VIOLA, B + 18, [[0.5, 'F4', 6, 0.42], [7.3, 'A4', 4.5, 0.42], [12.3, 'G4', 5.2, 0.4]]);
  s.notes(SYNTH, B + 18, [[0, 'Bb2', 6, 0.5], [7, 'F2', 4.5, 0.5], [12, 'C3', 5.5, 0.5]]);
  s.at(B + 28, 'pad', BOWED);
  s.say(B + 36, 'Third pass: almost nothing is played, three bell notes, while brightness comes back down. The first loop is still faintly turning underneath.');
  s.move('f1cut', B + 36, 3600, 1800, 18);
  s.notes(BELL, B + 36, [[2, 'D5', 3, 0.4], [8.5, 'C5', 3, 0.38], [14, 'G5', 3, 0.36]]);

  // 2:02  One held chord with the violas alone.
  const C = 122;
  s.at(C, 'section', 3);
  s.say(C, 'One held chord, F with its seventh, and only the violas under it. Four last bell notes, each lower and softer than the one before.');
  s.notes(BELL, C, [[4, 'E5', 3, 0.4], [10, 'A4', 3, 0.35], [16, 'C5', 3, 0.3], [22, 'F4', 4, 0.25]]);
  s.say(C + 20, 'Fade out over 22 seconds.');
  s.at(C + 20, 'fade', { to: 0, secs: 22 });
  return { name: 'Demo 7: First light', piece, v: { volume: 0, f1cut: 2400, xfade: 6, revDecay: 16, delayMix: 0.25, delayTime: 0.75, violaLevel: 0.4, keep: 0.85, wobble: 0.15 }, sec: 0, events: s.events(), length: C + 46 };
}

// -------------------------------------------------------------- Shoreline
// D major. The newer parts of the instrument together: waves from the pad
// library, a felted piano, a guitar with no pick on its notes, and voices.
function shoreline() {
  const s = score();
  const piece = {
    name: 'Shoreline', key: 'D', scale: 'Major',
    sections: ['Dsus2', 'D 8, Bm 6, G 8', 'G 7, D 6, A5 5', 'Bm 8, G 10', 'D5'],
    layers: [['guitar'], ['bed', 'guitar'], ['bed', 'guitar', 'voices'], ['bed', 'cello', 'voices'], ['voices']],
  };
  s.at(0, 'pad', AIR);
  s.at(0, 'fade', { to: 0.6, secs: 10 });
  s.say(0, 'Waves on a beach, from the library of recordings any pad can take: for this demo pad 2 carries Ocean waves. Over them the Guitar layer, alone: notes with no pick at their start, swelling in and out on the notes of the chord.');
  s.say(9, 'Felt is up on the piano: the notes are dark and soft at the front, and the thump of the action can be heard under each. The lit keys are the notes of the chord; these three are all lit.');
  s.notes(PIANO, 0, [[10, 'A3', 5, 0.4], [13, 'E4', 4, 0.38], [16, 'D4', 4, 0.35]]);

  // 0:20  22-second loop, twice. The felt piano goes onto the loop; then a
  // guitar is played by hand over it.
  const A = 20;
  s.at(A, 'section', 1);
  s.at(A, 'rec', true);
  s.say(A, 'Three chords, 22 seconds, and the bed comes in. A low note and a slow climb from it on each chord, played softly; loop record is on for this pass.');
  s.notes(PIANO, A, [
    [0, 'D3', 7, 0.5], [1.5, 'A3', 5, 0.38], [3, 'F#4', 4, 0.42], [5, 'A4', 3, 0.4],
    [8, 'B2', 5.5, 0.5], [9.5, 'F#3', 4, 0.38], [11, 'D4', 3, 0.42],
    [14, 'G2', 7.5, 0.5], [15.5, 'D4', 5, 0.38], [17, 'B3', 4, 0.4], [19, 'D5', 3, 0.42],
  ]);
  s.at(A + 22, 'rec', false);
  s.say(A + 22, 'Loop record is off and the piano comes round on the tape. The keys now play the Guitar sound: one long note to a chord. A soft key swells in slowly, a harder one sooner.');
  s.notes(GUITAR, A + 22, [[0.5, 'F#4', 6.5, 0.45], [8.3, 'D4', 5, 0.4], [14.3, 'B4', 7, 0.5]]);
  s.notes(PIANO, A + 22, [[0, 'D2', 6, 0.5], [14, 'G2', 6, 0.5]]);

  // 1:04  18-second loop, twice. The voices arrive.
  const B = 64;
  s.at(B, 'section', 2);
  s.say(B, 'A shorter loop that starts on G, and the Voices layer is switched on: a small choir singing "oo" on notes of the chord, kept dark and low in the mix. The piano goes on as before.');
  s.notes(PIANO, B, [
    [0, 'G2', 6, 0.5], [1.5, 'D4', 4, 0.38], [3, 'B4', 3.5, 0.42],
    [7, 'D3', 5.5, 0.5], [8.5, 'A3', 4, 0.38], [10, 'F#4', 3, 0.4],
    [13, 'A2', 5, 0.5], [14.5, 'E4', 3, 0.4], [16, 'A4', 2, 0.38],
  ]);
  s.say(B + 18, 'Second pass: the Voices level is being raised by hand, the left hand has stopped, and a guitar note sits under each of the piano\'s top notes.');
  s.move('voicesLevel', B + 18, 0.35, 0.55, 12);
  s.notes(PIANO, B + 18, [[0.5, 'B4', 5, 0.42], [7.5, 'A4', 5, 0.4], [13.5, 'E5', 4, 0.4]]);
  s.notes(GUITAR, B + 18, [[0.3, 'D4', 6, 0.4], [7.3, 'F#4', 5, 0.4]]);

  // 1:40  Two long chords. The guitar layer leaves, cellos come in; voices
  // and guitar are played by hand.
  const C = 100;
  s.at(C, 'section', 3);
  s.say(C, 'Two long chords, B minor and G. The guitar layer has left and the cellos have come in. The keys sing now: two notes of the Voices sound, with a guitar note high over each.');
  s.notes(VOICES, C, [[0.5, 'F#3', 7, 0.4], [8.5, 'G3', 9, 0.4]]);
  s.notes(GUITAR, C, [[2, 'D5', 5, 0.45], [10, 'B4', 7, 0.45]]);
  s.say(C + 18, 'Felt goes all the way up and the piano comes back, softer than before; the Voices level is let down again.');
  s.move('felt', C + 18, 0.7, 1, 6);
  s.move('voicesLevel', C + 18, 0.55, 0.4, 12);
  s.notes(PIANO, C + 18, [[0, 'B2', 7, 0.45], [2, 'F#4', 5, 0.35], [8, 'G2', 9, 0.45], [10, 'D4', 6, 0.35], [13, 'B4', 4, 0.32]]);

  // 2:16  One held fifth, the voices alone under it.
  const D = 136;
  s.at(D, 'section', 4);
  s.say(D, 'One held chord with no third in it. Only the voices are left of the layers, with the tape and the waves. A few last piano notes and one guitar note.');
  s.notes(PIANO, D, [[3, 'D3', 6, 0.4], [5, 'A3', 5, 0.32], [11, 'D4', 5, 0.3], [19, 'A3', 5, 0.25]]);
  s.notes(GUITAR, D, [[8, 'A4', 8, 0.35]]);
  s.say(D + 22, 'Fade out. The waves were there first and are the last thing heard.');
  s.at(D + 22, 'fade', { to: 0, secs: 22 });
  return { name: 'Demo 8: Shoreline', piece, pads: { [AIR]: 'ocean.m4a' }, v: { volume: 0, felt: 0.7, f1cut: 1500, revDecay: 14, delayMix: 0.1, bed: 0.6, guitarLevel: 0.5, voicesLevel: 0.35, celloLevel: 0.35, keep: 0.82 }, sec: 0, events: s.events(), length: D + 48 };
}

export const DEMOS = [slowPiano(), bowed(), tape(), farAway(), undertow(), firstLight(), shoreline()];
