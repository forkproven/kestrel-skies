// main.js — Kestrel Skies: wires the island, the plane, the circuit and the
// pilot together. One island, one Kestrel K-1, eight rings, one runway home.

import * as THREE from '../vendor/three.module.min.js';
import { SKY } from './config.js';
import { makeRng } from './random.js';
import { Input } from './input.js';
import { buildTerrain, buildOcean, buildSky, buildClouds } from './terrain.js';
import { buildAirfield, buildTown, buildLighthouse, buildForest } from './scenery.js';
import { buildAircraft } from './aircraft.js';
import { Cockpit } from './cockpit.js';
import { FlightModel } from './flight.js';
import { RingCourse } from './rings.js';
import { Mission } from './mission.js';
import { Hud } from './hud.js';
import { CameraRig } from './camera.js';
import { SoundEngine } from './audio.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 1);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 22000);
camera.position.set(0, 30, 980);

const rng = makeRng(seed * 7919 + 13);
const { sun } = buildSky(scene);
buildTerrain(scene);
const ocean = buildOcean(scene);
buildClouds(scene, rng);
buildAirfield(scene);
buildTown(scene, rng);
buildLighthouse(scene);
buildForest(scene, rng);

const plane = buildAircraft();
scene.add(plane);

// A sister Kestrel parked by the hangar, in harbour blue.
const parked = buildAircraft(0x2a6db0);
parked.position.set(46, 13.55, 706);
parked.rotation.y = Math.PI / 2.4;
scene.add(parked);

const flight = new FlightModel(plane);
const cockpit = new Cockpit();
scene.add(cockpit.group);
const course = new RingCourse(scene);
const mission = new Mission(course, flight);
mission.reset();
const hud = new Hud();
const input = new Input(renderer.domElement);
const sound = new SoundEngine();
const rig = new CameraRig(camera, cockpit);

let state = 'menu'; // menu | playing | paused | over
let frozen = false;
let prevRings = 0;
let prevGrounded = true;
let endShown = false;
let frames = 0;

const world = { flight, mission, course, rig, planeGroup: plane };
window.__game = { flight, mission, course, rig };
if (shotName && applyShot(shotName, world)) {
  state = 'playing';
  frozen = true;
  hud.showMenu(false);
  if (mission.state === 'landed' && mission.result) {
    hud.showEnd(mission.result, '');
    endShown = true;
  }
} else {
  hud.showMenu(true);
}

function startFlying() {
  sound.start();
  hud.showMenu(false);
  hud.hideEnd();
  state = 'playing';
}

document.getElementById('fly-btn').addEventListener('click', startFlying);
document.getElementById('again-btn').addEventListener('click', () => {
  flight.reset();
  mission.reset();
  prevRings = 0;
  endShown = false;
  startFlying();
});

function restart() {
  flight.reset();
  mission.reset();
  prevRings = 0;
  endShown = false;
  hud.hideEnd();
  state = 'playing';
}

const clock = new THREE.Clock();

function instrumentState() {
  const e = flight.euler();
  return {
    speedKt: flight.speedKt,
    altitudeFt: flight.altitudeFt,
    verticalFpm: flight.verticalFpm,
    headingDeg: flight.headingDeg(),
    pitchDeg: THREE.MathUtils.radToDeg(e.x),
    rollDeg: THREE.MathUtils.radToDeg(e.z),
    rpmPct: flight.rpmPct,
    fuelPct: flight.fuel,
    stalled: flight.stalled,
    posX: flight.pos.x,
    posZ: flight.pos.z,
    ringsPassed: course.passedCount,
  };
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (!frozen) {
    if (input.justPressed('Enter') && state === 'menu') startFlying();
    if (input.justPressed('KeyC') && state === 'playing') rig.toggle();
    if ((input.justPressed('KeyP') || input.justPressed('Escape')) && (state === 'playing' || state === 'paused')) {
      state = state === 'playing' ? 'paused' : 'playing';
    }
    if (input.justPressed('KeyR') && state !== 'menu') restart();

    if (state === 'playing') {
      flight.update(dt, input);
      mission.update(dt);

      if (course.passedCount > prevRings) {
        prevRings = course.passedCount;
        sound.chime();
      }
      if (!prevGrounded && flight.onGround) {
        if (flight.crashed) sound.scrape();
        else if (flight.lastTouchdown && flight.lastTouchdown.sink <= -5.5) sound.scrape();
        else sound.thud();
      }
      prevGrounded = flight.onGround;

      if ((mission.state === 'landed' || mission.state === 'crashed') && !endShown) {
        endShown = true;
        state = 'over';
        if (mission.state === 'landed' && mission.result && mission.result.complete) sound.jingle();
        hud.showEnd(mission.result, flight.crashReason);
      }
      sound.update(flight.throttle, flight.speed / 92);
      sound.stallWarn(flight.stalled && state === 'playing');
    }
    input.endFrame();
  } else {
    // Screenshot scenes: keep the prop turning and the rings glowing.
    flight.propSpin += dt * (1.5 + flight.throttle * 30);
    flight.syncPlane(0);
  }

  course.refresh(t);
  cockpit.update(dt, instrumentState());
  rig.update(dt, flight, plane);

  // The shadow camera follows the plane; the sea keeps its slow sparkle.
  sun.position.set(
    flight.pos.x + SKY.sunDirection[0] * 6000,
    flight.pos.y + SKY.sunDirection[1] * 6000,
    flight.pos.z + SKY.sunDirection[2] * 6000,
  );
  sun.target.position.copy(flight.pos);
  ocean.mat.uniforms.uTime.value = t;

  hud.update(flight, mission);
  renderer.render(scene, camera);

  frames++;
  if (frames === 24) {
    window.__gameReady = true;
    if (frozen) window.__shotReady = true;
  }
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
