// Checks the controls in headless Chrome: a pad press turns the sound on, the keys on the buttons work,
// the lamps light, freeze, the piece menu, the guitar and voices, the felt piano, every control explains itself in the info bar, and a demo plays.
// Takes about a minute.
//   node test/ui.mjs [screenshot.png] [width] [height]
import { openPage, sleep, q } from './browser.mjs';

const page = await openPage();
const { ev, key } = page;
let failed = false;
const check = (name, ok, extra = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, extra); if (!ok) failed = true; };
const lit = (name) => ev(`[...document.querySelectorAll('.lamp')].find((l) => l.firstChild.textContent === '${name}').classList.contains('lit')`);
const lamps = `[...document.querySelectorAll('.lamp')].map((l) => l.firstChild.textContent + (l.classList.contains('lit') ? '*' : '')).join(' ')`;
try {
  check('start button shown', await ev(`!${q('start')}.hidden`));
  await ev(`document.querySelector('.pad').click()`); await sleep(5000);
  check('pad press started the sound', await ev(`${q('start')}.hidden && document.querySelectorAll('.pad.playing').length === 1`), await ev(`'volume ' + deaddrone.state.v.volume.toFixed(2)`));
  check('pad fills as it plays', await ev(`parseFloat(document.querySelector('.pad .sweep').style.width) > 0`), await ev(`document.querySelector('.pad .sweep').style.width`));
  await ev(`document.querySelector('.pad .gear').click()`);
  check('pad settings open without stopping the pad', await ev(`getComputedStyle(document.querySelector('.pad .opts')).display !== 'none' && document.querySelectorAll('.pad.playing').length === 1`));
  await ev(`document.querySelector('.pad .gear').click(); document.querySelector('.pad').click()`);

  // The library: every recording decodes and its loop lies inside it; one can be put on a pad, plays, and ↺ undoes it.
  const lib = await ev(`(async () => { const { LIBRARY } = await import('./music.js'); const ac = new AudioContext(); const bad = [];
    for (const x of LIBRARY) { try { const b = await ac.decodeAudioData(await (await fetch('pads/' + x.file)).arrayBuffer()); if (x.loopAt && !(x.loopAt[0] >= 0.2 && x.loopAt[1] <= b.duration - 0.19)) bad.push(x.file + ' loop ' + x.loopAt + ' of ' + b.duration.toFixed(2)); } catch (e) { bad.push(x.file + ' ' + e.message); } }
    ac.close(); return LIBRARY.length + ' recordings' + (bad.length ? ': ' + bad.join(', ') : ''); })()`);
  check('library recordings decode', /^\d+ recordings$/.test(lib), lib);
  const pad3 = `document.querySelectorAll('.pad')[2]`;
  await ev(`(() => { const s = ${pad3}.querySelector('.lib'); s.value = 'ocean.m4a'; s.dispatchEvent(new Event('change')); })()`); await sleep(2500);
  await ev(`${pad3}.click()`); await sleep(1500);
  check('library sound on a pad plays', await ev(`${pad3}.querySelector('.name').textContent === 'Ocean waves' && ${pad3}.classList.contains('playing') && !${pad3}.querySelector('.back').hidden && deaddrone.state.pads[2].lib === 'ocean.m4a'`), await ev(`${pad3}.dataset.name + ', levels ' + JSON.stringify(__levels())`));
  await ev(`${pad3}.querySelector('.back').click()`); await sleep(1500);
  check('↺ puts the pad\'s own sound back', await ev(`${pad3}.querySelector('.name').textContent === 'Bowed cymbal' && !${pad3}.classList.contains('playing') && ${pad3}.querySelector('.back').hidden && ${pad3}.querySelector('.lib').value === 'bowed.m4a' && !${pad3}.classList.contains('wait')`));

  await key('keydown', 'Backquote', '`'); await sleep(300);
  check('record loop by key', await ev(`${q('loopRec')}.firstChild.textContent === 'Recording' && ${q('loopRec')}.querySelector('kbd').textContent === '\`'`));
  await ev(`${q('loopRec')}.click()`); await sleep(300);
  check('record loop off by button', await ev(`${q('loopRec')}.firstChild.textContent === 'Record loop'`));

  await key('keydown', 'KeyA', 'a'); await sleep(700);
  check('played lamp lights', await lit('Played'), await ev(lamps));
  await key('keydown', 'Tab', 'Tab'); await sleep(1500);
  check('freeze', await ev(`${q('freeze')}.firstChild.textContent === 'Let go'`), await ev(`${q('lamps')}.lastChild.firstChild.textContent + ' / ' + ${q('freezeInfo')}.textContent`));
  await key('keyup', 'KeyA', 'a'); await ev(`${q('freeze')}.click()`);

  const n0 = await ev(`deaddrone.state.pieces.length`);
  await ev(`document.querySelector('details.menu summary').click()`); await sleep(200);
  const open = await ev(`document.querySelector('details.menu').open`);
  await ev(`${q('newPiece')}.click()`); await sleep(200);
  check('piece menu copies the piece and closes', open && await ev(`!document.querySelector('details.menu').open && deaddrone.state.pieces.length === ${n0} + 1`));

  // The guitar and the voices: their recordings load, they play the chord when
  // switched on for the section, and the keys can play them.
  check('guitar and voice recordings loaded', await ev(`Promise.all([deaddrone.layers.guitar.inst.ready, deaddrone.layers.voices.inst.ready]).then(() => deaddrone.layers.guitar.inst.samples.every((s) => s.b > s.a) && deaddrone.layers.voices.inst.samples.every((s) => s.b > s.a))`),
    await ev(`deaddrone.layers.guitar.inst.samples.length + ' guitar notes, ' + deaddrone.layers.voices.inst.samples.length + ' sung notes'`));
  const layBtn = (name) => `[...document.querySelectorAll('.lay')[deaddrone.seq.sec].querySelectorAll('button')].find((b) => b.textContent === '${name}')`;
  await ev(`${layBtn('Guitar')}.click()`); await ev(`${layBtn('Voices')}.click()`); await sleep(9000);
  check('guitar and voices play the chord', await lit('Guitar') && await lit('Voices'), await ev(lamps));
  await ev(`${layBtn('Guitar')}.click()`); await ev(`${layBtn('Voices')}.click()`);
  for (const patch of ['Guitar', 'Voices']) {
    await ev(`${q('patch')}.value = '${patch}'; ${q('patch')}.dispatchEvent(new Event('change'))`); await sleep(6000);
    const before = await lit('Played');
    await key('keydown', 'KeyD', 'd'); await sleep(1500);
    check(`${patch} played from the keys`, !before && await lit('Played'), await ev(lamps));
    await key('keyup', 'KeyD', 'd');
  }
  await ev(`${q('patch')}.value = 'Piano'; ${q('patch')}.dispatchEvent(new Event('change'))`);
  const felt = `[...document.querySelectorAll('.ctl')].find((c) => c.textContent.startsWith('Felt')).querySelector('input')`;
  await ev(`${felt}.value = ${felt}.max; ${felt}.dispatchEvent(new Event('input'))`); await sleep(4000);
  await key('keydown', 'KeyD', 'd'); await sleep(500);
  check('felt piano plays', await ev(`deaddrone.state.v.felt === 1`) && await lit('Played'), await ev(lamps));
  await key('keyup', 'KeyD', 'd');
  await ev(`${felt}.value = 0; ${felt}.dispatchEvent(new Event('input'))`);

  const mute = await ev(`[...document.querySelectorAll('button, select, .ctl, .lamp, .pad, input[type=checkbox]')].filter((e) => !e.closest('[title],[data-info]')).map((e) => e.id || e.className || e.textContent).join(' | ')`);
  check('every control has info', !mute, mute);

  await ev(`${q('take')}.value = 4; ${q('take')}.dispatchEvent(new Event('change')); ${q('takePlay')}.click()`); await sleep(30000);
  check('demo playing', await ev(`${q('takePlay')}.textContent === 'Stop'`), await ev(`${lamps} + ' | ' + ${q('nowInfo')}.textContent`));
  check('bed lamp lit in the demo', await ev(`document.querySelector('.lamp').classList.contains('lit')`));
  await page.shot(process.argv[2], Number(process.argv[3]), Number(process.argv[4]));
  console.log('problems:', page.problems.length ? page.problems : 'none');
} finally { page.close(); }
process.exit(failed || page.problems.length ? 1 : 0);
