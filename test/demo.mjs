// Plays one of the built-in demos from start to end in headless Chrome and prints, every 8 seconds,
// the levels in dB and what the page shows: volume, chord, section, loop record, freeze, pads,
// how many voices each layer has sounding, and the info bar.
// Then checks that the settings and the volume came back and that no pad is still playing.
//   node test/demo.mjs [demo 1 to 7, default 1] [screenshot.png]
import { openPage, sleep, q } from './browser.mjs';

const n = Number(process.argv[2] || 1) - 1;
const page = await openPage();
const { ev } = page;
let failed = false;
try {
  await ev(`${q('start')}.click()`); await sleep(5000);
  // A slider moved by hand, to see that it is put back after the demo.
  await ev(`(() => { const i = [...document.querySelectorAll('.ctl input')].find((e) => e.getAttribute('aria-label') === 'Reverb length'); i.value = i.max * 0.3; i.dispatchEvent(new Event('input')); })()`);
  const before = JSON.parse(await ev(`JSON.stringify(deaddrone.state.v)`));
  console.log('performances:', await ev(`[...${q('take')}.options].map((o) => o.textContent).join(' | ')`));
  await ev(`${q('take')}.value = ${n}; ${q('take')}.dispatchEvent(new Event('change')); ${q('takePlay')}.click()`);
  const len = await ev(`(() => { const m = /\\((\\d+):(\\d+)\\)/.exec(${q('take')}.selectedOptions[0].textContent); return m[1] * 60 + Number(m[2]); })()`);
  for (let t = 6; t <= len + 12; t += 8) {
    await sleep(t === 6 ? 6000 : 8000);
    console.log(String(t).padStart(3), await ev(`JSON.stringify({...__levels(), vol: deaddrone.state.v.volume.toFixed(2), now: ${q('now')}.textContent, sec: deaddrone.seq.sec + 1, rec: ${q('loopRec')}.firstChild.textContent === 'Recording' ? 1 : 0, fz: ${q('freezeInfo')}.textContent, pads: [...document.querySelectorAll('.pad.playing .name')].map((e) => e.textContent).join('+'), lay: Object.entries(deaddrone.layers).map(([k, l]) => k[0] + l.voices.filter((v) => v.v).length).join(' '), say: ${q('infoName')}.textContent + ': ' + ${q('infoText')}.textContent.slice(0, 40)})`));
  }
  const after = JSON.parse(await ev(`JSON.stringify(deaddrone.state.v)`));
  const check = (name, ok, extra = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, extra); if (!ok) failed = true; };
  const changed = Object.keys(before).filter((k) => before[k] !== after[k]).map((k) => `${k} ${before[k]} -> ${after[k]}`);
  check('settings back as they were', !changed.length, changed.join(', '));
  check('volume is up', after.volume > 0.05, after.volume.toFixed(2));
  check('no pad still playing', await ev(`document.querySelectorAll('.pad.playing').length`) === 0);
  check('performance has stopped', await ev(`${q('takePlay')}.textContent`) !== 'Stop');
  await page.shot(process.argv[3]);
  console.log('problems:', page.problems.length ? page.problems : 'none');
} finally { page.close(); }
process.exit(failed || page.problems.length ? 1 : 0);
