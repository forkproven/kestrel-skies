// capture-v2.mjs — screenshot capture for Kestrel Skies v2 via CDP.
// Usage: node capture-v2.mjs <baseUrl> <outDir>
// Reads shots.json, loads each ?shot= scene, waits for __shotReady,
// captures a 1280x720 JPEG. Headless Chrome + SwiftShader, like v1.
import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';

const base = process.argv[2] || 'http://localhost:8123';
const outDir = process.argv[3] || 'screenshots';
const PORT = 9334;
mkdirSync(outDir, { recursive: true });

const chrome = spawn('google-chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  `--remote-debugging-port=${PORT}`,
  '--user-data-dir=/tmp/chrome-v2-profile',
  '--window-size=1280,720', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function wsUrl() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      const j = await r.json();
      if (j.webSocketDebuggerUrl) return j.webSocketDebuggerUrl;
    } catch {}
    await sleep(500);
  }
  throw new Error('chrome CDP did not come up');
}

let msgId = 0;
const pending = new Map();
const events = [];
let ws;

function send(method, params = {}, sessionId) {
  const id = ++msgId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}

async function main() {
  ws = new WebSocket(await wsUrl());
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) {
      const p = pending.get(d.id); pending.delete(d.id);
      if (d.error) p.reject(new Error(JSON.stringify(d.error)));
      else p.resolve(d.result);
    } else if (d.method) {
      events.push(d);
    }
  };

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Runtime.enable', {}, sessionId);
  await send('Page.enable', {}, sessionId);
  // Force the exact 1280x720 viewport: --window-size alone left the
  // layout viewport at 1280x633 in this headless environment.
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 720, deviceScaleFactor: 1, mobile: false,
  }, sessionId);

  const shots = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8'));
  for (const shot of shots) {
    const url = base + '/' + shot.query;
    await send('Page.navigate', { url }, sessionId);
    // Wait for the frozen shot scene to signal readiness. SwiftShader
    // shader compilation can keep the first frames slow, so poll long.
    let ready = false;
    for (let i = 0; i < 240 && !ready; i++) {
      await sleep(500);
      const r = await send('Runtime.evaluate', {
        expression: 'window.__shotReady === true', returnByValue: true,
      }, sessionId);
      ready = r.result?.value === true;
    }
    await sleep(900); // let the chase camera and HUD settle fully
    const errs = events.filter((e) => e.method === 'Runtime.exceptionThrown');
    if (errs.length) {
      for (const e of errs) console.log('EXCEPTION:', e.params.exceptionDetails?.exception?.description?.split('\n')[0] || e.params.exceptionDetails?.text);
    }
    console.log(shot.name, 'ready =', ready);
    const shotRes = await send('Page.captureScreenshot', { format: 'jpeg', quality: 90 }, sessionId);
    writeFileSync(outDir + '/' + shot.name, Buffer.from(shotRes.data, 'base64'));
    console.log('WROTE', outDir + '/' + shot.name);
    events.length = 0;
  }
  await send('Target.closeTarget', { targetId });
}

try {
  await main();
} finally {
  try { ws?.close(); } catch {}
  chrome.kill('SIGKILL');
}
