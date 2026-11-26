// shots.js — deterministic scenes for the entry's screenshots, reached with
// ?shot=cover|cockpit|ring|final. Each poses the same game mid-flight with
// coherent instruments, so the pictures are real renders of real state.

import * as THREE from '../vendor/three.module.min.js';
import { AIRFIELD } from './config.js';

function setPose(flight, { pos, headingDeg, pitchDeg = 0, rollDeg = 0, speed = 0, throttle = 0 }) {
  flight.pos.set(pos[0], pos[1], pos[2]);
  const e = new THREE.Euler(
    THREE.MathUtils.degToRad(pitchDeg),
    THREE.MathUtils.degToRad(-headingDeg),
    THREE.MathUtils.degToRad(rollDeg),
    'YXZ',
  );
  flight.quat.setFromEuler(e);
  flight.speed = speed;
  flight.throttle = throttle;
  flight.vel.copy(flight.forward().multiplyScalar(speed));
  flight.onGround = speed === 0;
  flight.wasAirborne = speed > 0;
  flight.syncPlane(0);
}

export function applyShot(name, world) {
  const { flight, mission, course, rig } = world;
  mission.reset();
  if (name === 'cover') {
    // The harbour-town leg: plane and ring over the hillside town, the
    // coast and the sunlit sea beyond.
    setPose(flight, { pos: [1060, 232, -30], headingDeg: 47, pitchDeg: -3, rollDeg: 10, speed: 49, throttle: 0.68 });
    course.nextIndex = 5;
    course.passedCount = 5;
    flight.fuel = 47;
    mission.state = 'flying';
    mission.time = 298;
    mission.say('Ring 5 cleared. Next: Harbour town.', 999);
    rig.setMode('chase');
  } else if (name === 'cockpit') {
    // On short final: low and close, so the runway fills the windscreen
    // ahead over the cowling, every ring already threaded.
    setPose(flight, { pos: [8, 40, 1180], headingDeg: 359, pitchDeg: -4.5, rollDeg: 0, speed: 33, throttle: 0.3 });
    course.nextIndex = course.rings.length;
    course.passedCount = course.rings.length;
    flight.fuel = 34;
    flight.wasAirborne = true;
    mission.state = 'flying';
    mission.time = 402;
    mission.say('All rings cleared. Bring her home and land on the runway.', 999);
    rig.setMode('cockpit');
  } else if (name === 'ring') {
    // A breath before the north-peaks gate, snow on the ridges.
    setPose(flight, { pos: [-120, 585, -2030], headingDeg: 67, pitchDeg: 0, rollDeg: -18, speed: 55, throttle: 0.8 });
    course.nextIndex = 3;
    course.passedCount = 3;
    flight.fuel = 58;
    mission.state = 'flying';
    mission.time = 211;
    mission.say('Ring 3 cleared. Next: North peaks.', 999);
    rig.setMode('chase');
  } else if (name === 'final') {
    // Home: parked on the strip with the debrief on screen.
    setPose(flight, { pos: [-10, AIRFIELD.elevation + 1.55, 715], headingDeg: 18, speed: 0, throttle: 0 });
    course.nextIndex = course.rings.length;
    course.passedCount = course.rings.length;
    flight.fuel = 41;
    flight.wasAirborne = true;
    flight.lastTouchdown = { sink: -1.6, onRunway: true, speed: 31 };
    mission.state = 'landed';
    mission.time = 386;
    mission.message = '';
    mission.messageTimer = 0;
    mission.result = mission.score(false);
    rig.setMode('chase');
  } else {
    return false;
  }
  course.refresh(1.2);
  // Settle the chase camera behind the tail before the picture is taken.
  for (let i = 0; i < 12; i++) rig.update(0.4, flight, world.planeGroup);
  return true;
}
