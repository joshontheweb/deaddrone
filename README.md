# Deaddrone

A browser instrument for performing slow, dark, chord-loop music live, in the manner of The Dead Texan's self-titled album. No build step and no dependencies.

## Run it

Play it online at https://joshontheweb.github.io/deaddrone/ (Chrome), or run it from a copy of this repo:

```
python3 serve.py
```

Then open http://localhost:8776/ in Chrome and press Start, or just play a note: the sound turns on and fades in. To hear what it can do, choose a demo under **Performance** and press **Play**. A demo is performed with the same controls you have, so you can play along or take over, and while it plays the bar at the bottom says what it is doing and why. Use headphones if a microphone is on, or the reverb feeds back.

The bar at the bottom explains whatever the pointer is over. With nothing under the pointer it makes one suggestion about the piece or about how it is being played (a loop that is too short, chords that are all the same length, layers that never change, loop record left on).

## What is on the page

- **The strip at the top** stays in view and shows the chord that is sounding and holds the fades and the volume. Hold chord is under Piece, Record loop under Loop, Sustain under Played layer, and Freeze and Add under Live input; each button shows its key. Sections change with the arrow keys or by pressing a section's number. The row of lamps shows which sources are sounding: bed, cello, viola, horn, guitar, voices, the played layer, the loop, the pads and the live input.
- **Piece**: a key and a list of sections. A section is a loop of chords, each lasting its own number of seconds, or one chord that is held until you move on. The chords are blocks: click one to pick another chord from the key, change its kind or how long it lasts; drag its right edge to stretch it; press + to add one. The dots on the chord buttons count the notes a chord keeps from the one before it. Under each section are six switches for the layers that play in it: bed, cello, viola, horn, guitar, voices. **Roll** beside a section replaces it with a random chord loop in the piece's key (two to four chords that share notes, unequal lengths, 10 to 23 seconds), and **Back** undoes the roll. **Random piece** makes a whole new piece by chance: key, opening, two loops, ending and layers. Copying, deleting and restoring the starter pieces are under **⋯**. Pieces are saved in the browser.
- **Bed**: the sustained chord underneath, 18 slowly drifting voices that melt from one chord to the next.
- **Strings, horn, guitar and voices**: recordings of a cello section, a viola section, a horn, an electric guitar and a small choir that play the section's chord by themselves. The guitar's notes have no pick at their start: they swell in from nothing and are held, as with a volume pedal or a bow on the string. The voices are men and women singing "oo", a few at a time, kept dark and quiet. Each voice comes in, holds, leaves and returns on another note of the chord in its own time. A layer switched on for a section drifts in when the section starts and out when you move to one without it. **Ride** chooses a level to move by hand: hold `=` and `-`, or use a MIDI mod wheel or expression pedal.
- **Performance**: record your moves (notes, sections, loop, fades, sliders, pads) as a take, play it back, save it to a file. The list starts with eight demo songs, each a take written by hand that leans on a different part of the instrument: loops, solo piano over record crackle, strings with freeze and a ridden level, one tape loop left recording, single notes into a long echo, sustain and hold chord in a low dark piece, bright four-note chords with a melody on the notes they share, and ocean waves under a felted piano, the swelled guitar and the voices. A demo starts from the default settings plus its own, and your settings come back when it stops. When a performance has faded itself out, the loop is emptied and the volume comes back, so the instrument is ready to play. What comes in through the live input is not kept.
- **Played layer**: a sampled piano, the cello, viola, horn, guitar and voice recordings (held as long as the key is down, swelling in more slowly when played softly) and three synth sounds (synth piano, bowed swell, soft bell), played from the computer keyboard, the on-screen keys, or an optional MIDI keyboard. The keys are locked to the piece's scale, so there are no wrong notes. While a chord sounds, the keys that play its notes are lit, the root brightest. Keys a semitone above a chord note, which clash with it, are dimmed. Notes have a strength: soft ones are quieter and duller. **Felt** makes the piano darker and softer at the start of each note, with the thump of the action under it. Computer keys use the Touch slider (Shift strikes harder), on-screen keys are harder towards their lower edge, and a MIDI keyboard sends its own. "Add patch file" loads a preset saved from synthmatch.
- **Loop**: a tape-style loop. Each pass the old sound gets quieter and duller, so layers sink away, and the tape wobbles in pitch and hisses. Its length follows the section's chord loop unless you untick that.
- **Live input**: a microphone or an instrument through an audio interface. **Swell notes in** takes the start off each note and fades it in, like a volume pedal. **Freeze** holds the last second of what was just heard (the input, the keys or the pads) for as long as you like; **Add** stacks up to four.
- **Samples**: eight pads, each with a texture already on it: record crackle, room air, bowed cymbal, cymbal swell, soft gong, gong scrape, low rumble, metal shimmer. Press a pad or its number key to start it, and again to fade it out; the pad fills as the recording plays. **⋯** on a pad opens its settings: the sound, speed, loop and level. The sound list puts any recording from the library on the pad: the eight above, and ocean waves, shoreline, rain, rain on canvas, thunder, wind in trees, a stream, a fireplace, forest birds, a night field, a clock, and a singing bowl rubbed and struck. **File…** (or dropping a file on the pad) puts a recording of your own on it; **↺** puts the original back. Half and quarter speed play lower as well as slower. The recordings are kept in the browser.

Everything passes through the same echo and reverb.

## Keys

| Key | Does |
| --- | --- |
| Three letter rows (`Z` row lowest) | Play notes; with `Shift`, harder |
| `Space` | Sustain on and off |
| `→` or `Enter`, `←` | Next and previous section |
| `\` | Hold the current chord |
| `` ` `` | Loop record on and off |
| `Tab` | Freeze what was just heard; again to let it go. With `Shift`, add to what is frozen |
| Hold `=` or `-` | Swell the level chosen under Ride up or down |
| `9`, `0` | Choose which level is ridden |
| `1` to `8` | Start a sample pad; again to fade it out |

Double-click a slider to reset it.

## Files

| File | What it is |
| --- | --- |
| `index.html`, `main.js` | The page |
| `demo.js` | The first demo song: its piece and the score that performs it |
| `demos.js` | The seven other demo songs |
| `sampler.js`, `piano/` | The sampled piano and its recordings |
| `sustain.js`, `sustain/` | The cello, viola, horn, guitar and voices: recordings, the looping that lets a note last, and the layers that play the chord by themselves. `sustain/index.json` lists each recording's note and how far out of tune it is, in cents |
| `input-processor.js` | Swell and freeze for the live input |
| `pads/` | The recordings for the sample pads: the eight they start with (`PADS` in `music.js`) and the rest of the library (`LIBRARY`) |
| `music.js` | Chords, scales, patches, starter pieces, and the bed's settings |
| `bed-processor.js` | The bed, echo and reverb. Derived from `../drone/drone-processor.js`, with an audio input and crossfading chord changes added |
| `looper-processor.js` | The loop |
| `synth-worklet.js`, `synth.wasm` | The played layer's synth. `synth.wasm` is a copy of `../synthmatch/web/www/synth.wasm` (built there with `web/build.sh`); copy it again after changing the engine |
| `test/render.mjs` | Renders a piece to WAV files without a browser: `node test/render.mjs <out-dir> [piece number]` |
| `test/ui.mjs` | Checks the controls in headless Chrome, in about a minute: `node test/ui.mjs [screenshot.png] [width] [height]` |
| `test/demo.mjs` | Plays a demo from start to end in headless Chrome, printing the levels and what the page shows every 8 seconds, then checks that the settings and volume came back: `node test/demo.mjs [demo 1 to 8] [screenshot.png]` |
| `test/browser.mjs` | What the two browser tests share. The page must be served first (`python3 serve.py`); `URL` and `CHROME` in the environment point them at another address or another Chrome |

The bed's default settings were chosen by comparing renders with measurements of the album: most of the sound below 1 to 2 kHz, chord loops of 10 to 23 seconds, open fifths and suspended chords, a loop that settles onto one held chord.

## Credits

The piano recordings in `piano/` are from the Salamander Grand Piano by Alexander Holm, licensed CC BY 3.0, in the MP3 set published with Tone.js (https://tonejs.github.io/audio/salamander/).

The cello, viola and horn recordings in `sustain/` are from the Versilian Studios Chamber Orchestra 2 Community Edition (https://github.com/sgossner/VSCO-2-CE), released into the public domain under CC0. They were cut to eight seconds, levelled, made mono and encoded as AAC.

The guitar recordings in `sustain/` are from Black And Green Guitars by Karoryfer Samples (https://github.com/sfzinstruments/karoryfer.black-and-green-guitars, a Gretsch Anniversary recorded by Brian Wood), released into the public domain under CC0. `test/mksustain.py` made them: each note had its pick removed and its level held steady, and was then played forwards and backwards so that it can loop.

The voice recordings in `sustain/voice/` are made from VocalSet (Julia Wilkins, Prem Seetharaman, Alison Wahl and Bryan Pardo, "VocalSet: A Singing Voice Dataset", ISMIR 2018, https://zenodo.org/records/10200775), which is licensed under Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/). They are not the recordings as published: `test/mkvoices.py` cut the steady stretches out of the twenty singers' quiet long notes and slow quiet arpeggios on "oo" and "oh", tuned each to its note, and overlapped them, five at a time and passing from one singer to another, into eight-second notes that loop. The results are under the same license.

Six of the pad recordings in `pads/` (the cymbals, gongs, bass drum rub and triangle roll) are from the same library, trimmed and levelled. Record crackle and room air were generated for this project.

The other library recordings in `pads/` (waves, rain, thunder, wind, stream, fire, birds, night, clock, bowls) are cut from field recordings on [BigSoundBank](https://bigsoundbank.com) by Joseph Sardin, with one (forest birds) by Pierre Sibanarco, all released under CC0. `test/mklib.py` lists the sound numbers and does the cutting.

## License

The code is under the MIT License (see `LICENSE`). The recordings in `piano/`, `sustain/` and `pads/` keep the licenses named under Credits.
