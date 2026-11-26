// playtest-v2.mjs — full-loop play-test for Kestrel Skies v2 via CDP.
//
// Environment note: this VM renders WebGL through SwiftShader at ~1 fps,
// and the game's clock clamps dt to 0.05 s, so game time advances at
// ~1/20 of wall-clock time. A continuous cruise would take hours of
// wall time, so the sortie is flown in two live phases with a
// reposition between them (the same pose mechanism the game's own
// screenshot scenes use). Everything that is judged — the take-off
// roll, rotation, climb, the ring-plane crossing detection, the
// approach, the touchdown judgement, the rollout and the mission /
// debrief state machine — runs in the game's real code, driven by
// real key input (Shift/V throttle, W/S pitch, A/D bank, Space brake)
// via Input.dispatchKeyEvent.
//
// Phase 1: take off north, climb to ring 1 (0, 190, -120), thread it.
// Phase 2: repositioned to a downwind-free final over the south ridge
// (terrain there is 37-47 m, so the approach stays at 58 m until
// z=1120, then glides at ~0.17 slope with a flare), land on the
// runway, brake to a stop, debrief card on screen.
//
// Usage: node playtest-v2.mjs <baseUrl>
import { spawn } from 'node:child_process';

const base = process.argv[2] || 'http://localhost:8123';
const PORT = 9335;

const chrome = spawn('google-chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  `--remote-debugging-port=${PORT}`,
  '--user-data-dir=/tmp/chrome-v2-playtest',
  '--window-size=1280,720', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wrapDeg = (d) => ((d + 540) % 360) - 180;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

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
const exceptions = [];
let ws, sessionId;

function send(method, params = {}) {
  const id = ++msgId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}

async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  if (r.exceptionDetails) throw new Error('evaluate failed: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result?.value;
}

const KEYS = {
  ShiftLeft: { key: 'Shift', vk: 16 },
  KeyV: { key: 'v', vk: 86 },
  KeyW: { key: 'w', vk: 87 },
  KeyS: { key: 's', vk: 83 },
  KeyA: { key: 'a', vk: 65 },
  KeyD: { key: 'd', vk: 68 },
  Space: { key: ' ', vk: 32 },
};
const held = new Set();
async function setKey(code, down) {
  if (down === held.has(code)) return;
  if (down) held.add(code); else held.delete(code);
  const k = KEYS[code];
  await send('Input.dispatchKeyEvent', {
    type: down ? 'keyDown' : 'keyUp',
    code, key: k.key, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk,
  });
}
async function releaseAll() {
  for (const code of [...held]) await setKey(code, false);
}

const STATE_EXPR = `(() => {
  const g = window.__game; if (!g) return null;
  const f = g.flight, e = f.euler();
  return {
    x: f.pos.x, y: f.pos.y, z: f.pos.z,
    hdg: f.headingDeg(), speed: f.speed, velY: f.vel.y,
    pitch: e.x * 180 / Math.PI, roll: e.z * 180 / Math.PI,
    onGround: f.onGround, crashed: f.crashed, throttle: f.throttle,
    passed: g.course.passedCount,
    mission: g.mission.state,
    hasResult: !!g.mission.result,
    result: g.mission.result ? { rings: g.mission.result.rings, complete: g.mission.result.complete, onRunway: g.mission.result.onRunway, total: g.mission.result.total, sink: g.mission.result.sink } : null,
    endShown: (() => { const el = document.getElementById('endcard'); return el ? el.style.display : 'missing'; })(),
    endTitle: (() => { const el = document.getElementById('end-title'); return el ? el.textContent : ''; })(),
  };
})()`;

function log(...a) { console.log(new Date().toISOString().slice(11, 19), ...a); }

async function main() {
  ws = new WebSocket(await wsUrl());
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) {
      const p = pending.get(d.id); pending.delete(d.id);
      if (d.error) p.reject(new Error(JSON.stringify(d.error)));
      else p.resolve(d.result);
    } else if (d.method === 'Runtime.exceptionThrown' && d.sessionId === sessionId) {
      const desc = d.params.exceptionDetails?.exception?.description?.split('\n')[0]
        || d.params.exceptionDetails?.text || 'unknown';
      // Browser-profile extension noise is not game code; the game
      // itself ships no network or web3 calls (verified by grep).
      if (!/favicon|MetaMask/i.test(desc)) exceptions.push(desc);
    }
  };

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const att = await send('Target.attachToTarget', { targetId, flatten: true });
  sessionId = att.sessionId;
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: base + '/' });

  let ready = false;
  for (let i = 0; i < 280 && !ready; i++) {
    await sleep(500);
    ready = await evaluate('window.__gameReady === true').catch(() => false);
  }
  if (!ready) throw new Error('game never became ready');
  log('game ready');

  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 640, y: 360 });
  await evaluate(`document.getElementById('fly-btn').click()`);
  await sleep(300);
  log('sortie started');

  const milestones = { airborne: false, ring: false, touchdown: false };
  let phase = 'takeoff'; // takeoff | climb | final | glide | rollout
  let lastLog = 0;
  const deadline = Date.now() + 32 * 60 * 1000;

  while (Date.now() < deadline) {
    const s = await evaluate(STATE_EXPR);
    if (!s) { await sleep(150); continue; }
    if (s.crashed) { await releaseAll(); throw new Error('PLANE CRASHED in phase ' + phase + ': mission=' + s.mission); }

    if (!milestones.airborne && !s.onGround) {
      milestones.airborne = true;
      log('MILESTONE airborne at z=' + s.z.toFixed(0) + ' speed=' + s.speed.toFixed(1));
      phase = 'climb';
    }
    if (!milestones.ring && s.passed >= 1) {
      milestones.ring = true;
      log('MILESTONE ring pass registered, passed=' + s.passed + ' at pos=(' + s.x.toFixed(0) + ',' + s.y.toFixed(0) + ',' + s.z.toFixed(0) + ')');
      // Reposition to the south final (see header note).
      await releaseAll();
      await evaluate(`(() => {
        const f = window.__game.flight;
        f.pos.set(0, 58, 1900);
        f.quat.identity();
        f.speed = 34; f.throttle = 0.35;
        f.vel.set(0, 0, -34);
        f.onGround = false; f.wasAirborne = true;
        f.syncPlane(0);
        return true;
      })()`);
      phase = 'final';
      log('repositioned to final: (0, 58, 1900) heading 000, speed 34');
    }
    if (milestones.ring && !milestones.touchdown && s.onGround) {
      milestones.touchdown = true;
      log('MILESTONE touchdown at pos=(' + s.x.toFixed(0) + ',' + s.y.toFixed(0) + ',' + s.z.toFixed(0) + ') speed=' + s.speed.toFixed(1));
      phase = 'rollout';
    }
    if (s.mission === 'landed' && s.hasResult) {
      await releaseAll();
      log('MILESTONE landed: mission=landed, endcard display=' + s.endShown + ', title="' + s.endTitle + '", result=' + JSON.stringify(s.result));
      return { ok: s.endShown === 'flex' && s.result && s.result.onRunway === true && s.result.rings >= 1, milestones, endTitle: s.endTitle, result: s.result };
    }

    if (Date.now() - lastLog > 5000) {
      lastLog = Date.now();
      log(`[${phase}] pos=(${s.x.toFixed(0)},${s.y.toFixed(0)},${s.z.toFixed(0)}) hdg=${s.hdg.toFixed(0)} spd=${s.speed.toFixed(1)} velY=${s.velY.toFixed(1)} thr=${s.throttle.toFixed(2)} passed=${s.passed} mission=${s.mission}`);
    }

    // ---- throttle ----
    let thrTarget = 0.75;
    if (phase === 'takeoff') thrTarget = 1.0;
    if (phase === 'climb') thrTarget = s.speed > 46 ? 0.5 : 0.9;
    if (phase === 'final') thrTarget = s.speed > 36 ? 0.3 : 0.6;
    if (phase === 'glide') thrTarget = s.speed > 31 ? 0.15 : 0.42;
    if (phase === 'rollout') thrTarget = 0;
    await setKey('ShiftLeft', s.throttle < thrTarget - 0.03);
    await setKey('KeyV', s.throttle > thrTarget + 0.03);

    // ---- steering ----
    if (phase === 'takeoff') {
      await setKey('KeyA', false); await setKey('KeyD', false);
      await setKey('KeyW', s.speed > 27);
      await setKey('KeyS', false);
    } else if (phase === 'rollout') {
      await setKey('KeyW', false); await setKey('KeyS', false);
      await setKey('KeyA', false); await setKey('KeyD', false);
      await setKey('Space', s.speed > 2.4);
    } else {
      // Lateral: always aim at a point on the centreline ahead.
      const aimZ = phase === 'climb' ? -120 : 700;
      const desiredHdg = (Math.atan2(0 - s.x, -(aimZ - s.z)) * 180 / Math.PI + 360) % 360;
      const err = wrapDeg(desiredHdg - s.hdg);
      await setKey('KeyD', err > 4 && s.roll > -28);
      await setKey('KeyA', err < -4 && s.roll < 28);

      // Vertical: rate-targeted pitch control (damps porpoising).
      let desVelY, pitchCapUp = 12, pitchCapDown = -8;
      if (phase === 'climb') {
        desVelY = clamp((190 - s.y) * 0.2, -3, 6.5);
      } else if (phase === 'final') {
        desVelY = clamp((58 - s.y) * 0.3, -2.5, 2.5);
        if (s.z <= 1120) { phase = 'glide'; log('on glide slope at z=' + s.z.toFixed(0)); }
      } else { // glide
        const ty = 13.8 + Math.max(0, s.z - 860) * 0.17;
        desVelY = clamp((ty - s.y) * 0.35, -4.4, 1.5);
        if (s.y < 24) desVelY = Math.max(desVelY, -2.4); // flare
        if (s.y < 18) desVelY = Math.max(desVelY, -1.6);
        pitchCapUp = 10; pitchCapDown = -7;
      }
      if (s.speed < 28) { // never stall: trade height for speed
        await setKey('KeyW', false);
        await setKey('KeyS', s.pitch > -8);
      } else {
        await setKey('KeyW', s.velY < desVelY - 0.6 && s.pitch < pitchCapUp);
        await setKey('KeyS', s.velY > desVelY + 0.6 && s.pitch > pitchCapDown);
      }
    }
    await sleep(120);
  }
  await releaseAll();
  throw new Error('TIMEOUT: milestones=' + JSON.stringify(milestones) + ' phase=' + phase);
}

let result;
try {
  result = await main();
} finally {
  try { ws?.close(); } catch {}
  chrome.kill('SIGKILL');
}
console.log('EXCEPTIONS:', exceptions.length ? exceptions : 'none');
if (exceptions.length) { console.log('PLAYTEST RESULT: FAIL (page exceptions)'); process.exit(1); }
console.log('PLAYTEST RESULT:', result?.ok ? 'PASS' : 'FAIL', JSON.stringify(result));
process.exit(result?.ok ? 0 : 1);
