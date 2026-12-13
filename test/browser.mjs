// Opens the page in headless Chrome for the tests in this folder.
// The page must be served first (python3 serve.py). Settings, from the environment:
//   URL     where the page is (default http://localhost:8776/)
//   CHROME  the Chrome program (default: Google Chrome on macOS)
// Chrome gets a null audio output, so the audio clock runs whatever the machine's sound device is doing.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const q = (id) => `document.getElementById('${id}')`;

const freePort = () => new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

// Measures the level in dB at three places, as window.__levels(): out (to the speakers),
// bus (into the bed, echo and reverb) and loopIn (into the loop).
const LEVELS = `(() => { const orig = AudioNode.prototype.connect; window.__taps = {};
  const rms = (an) => { const b = new Float32Array(an.fftSize); an.getFloatTimeDomainData(b); let s = 0; for (const x of b) s += x * x; return Math.round(200 * Math.log10(Math.sqrt(s / b.length) + 1e-9)) / 10; };
  AudioNode.prototype.connect = function (dst, ...r) {
    const tap = (name) => { if (window.__taps[name]) return; const an = this.context.createAnalyser(); an.fftSize = 8192; orig.call(this, an); window.__taps[name] = () => rms(an); };
    if (dst instanceof AudioDestinationNode) tap('out');
    if (dst instanceof AudioWorkletNode && this instanceof GainNode) tap(window.__taps.bus ? 'loopIn' : 'bus');
    return orig.call(this, dst, ...r); };
  window.__levels = () => Object.fromEntries(Object.entries(window.__taps).map(([k, f]) => [k, f()])); })();`;

export async function openPage() {
  const profile = mkdtempSync(join(tmpdir(), 'deaddrone-test-'));
  const port = await freePort();
  const chrome = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--mute-audio', '--disable-audio-output', '--window-size=1400,1000', 'about:blank'], { stdio: 'ignore' });
  let ws;
  let closing = false;
  const close = () => { closing = true; try { ws?.close(); } catch {} chrome.kill(); try { rmSync(profile, { recursive: true, force: true }); } catch {} };
  try {
    let target;
    for (let i = 0; i < 40 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {} }
    if (!target) throw new Error('Chrome did not start');
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    let id = 0; const pending = new Map(); const problems = [];
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
      if (d.method === 'Runtime.exceptionThrown') problems.push('EXCEPTION ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
      if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) problems.push(d.params.type + ' ' + d.params.args.map((a) => a.value ?? a.description).join(' '));
      if (d.method === 'Log.entryAdded' && d.params.entry.level !== 'verbose') problems.push('LOG ' + d.params.entry.level + ' ' + d.params.entry.text + ' ' + (d.params.entry.url || ''));
    };
    // If Chrome goes away, stop instead of waiting for an answer that will not come.
    ws.onclose = () => { if (!closing) { console.error('Chrome closed before the test ended'); close(); process.exit(2); } };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    // Runs an expression in the page and gives back its value.
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, userGesture: true, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) { const e = 'THROWN ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); problems.push(e); return e; } return r.result.result.value; };
    const key = (type, code, k) => ev(`document.dispatchEvent(new KeyboardEvent('${type}', { code: '${code}', key: ${JSON.stringify(k)}, bubbles: true }))`);
    const shot = async (file, width, height) => {
      if (!file) return;
      if (width && height) { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await sleep(800); }
      writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
    };
    await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: LEVELS });
    await send('Page.navigate', { url: process.env.URL || 'http://localhost:8776/' });
    await sleep(1500);
    if (await ev(`typeof deaddrone`) !== 'object') throw new Error('The page did not load. Is it being served? (python3 serve.py)');
    return { ev, key, shot, problems, close };
  } catch (e) { close(); throw e; }
}
