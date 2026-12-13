// Four more demo songs. Like demo.js, each is a piece and a score that makes
// the performer's own moves, so everything in them can be played by hand.
// Each one leans on a different part of the instrument:
//
//   Slow piano        the piano alone over record crackle; the bed arrives late
//   Bowed and frozen  no piano: strings and horn played by hand, freeze, riding a level
//   Tape              one loop left recording, a few notes a pass, brightness opening and closing
//   Far away          single high notes into a long echo, room air, a cymbal swell into the middle
//
// `v` is where the sliders stand at the start (anything not listed is at its
// default); the page puts the performer's own settings back afterwards.
import { parseNote } from './music.js';

const midi = (name) => { const m = /^([A-G][#b]?)(-?\d)$/.exec(name); return 12 * (Number(m[2]) + 1) + parseNote(m[1]); };
const PIANO = 'Piano', SWELL = 'Bowed swell', BELL = 'Soft bell', SYNTH = 'Synth piano', CELLO = 'Cello', VIOLA = 'Viola', HORN = 'Horn';
// The pads, by what is on them (PADS in music.js).
const CRACKLE = 0, AIR = 1, BOWED = 2, CYMBAL = 3, GONG = 4, SHIMMER = 7;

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

export const DEMOS = [slowPiano(), bowed(), tape(), farAway()];
