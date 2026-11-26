// flight.js — the Kestrel's arcade flight model: throttle, lift, stall,
// banked turns, ground roll, take-off, landing and crash judgement.
// Tuned so discipline pays: fast and sloppy sinks, slow and greasy floats.

import * as THREE from '../vendor/three.module.min.js';
import { PLANE, AIRFIELD } from './config.js';
import { heightAt, onRunway } from './terrain.js';

const _q = new THREE.Quaternion();
const _axis = new THREE.Vector3();
const _e = new THREE.Euler();

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

export class FlightModel {
  constructor(planeGroup) {
    this.plane = planeGroup;
    this.pos = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.vel = new THREE.Vector3();
    this.speed = 0;          // m/s along the nose
    this.throttle = 0;
    this.fuel = PLANE.fuelStart;
    this.integrity = 100;
    this.onGround = true;
    this.crashed = false;
    this.crashReason = '';
    this.propSpin = 0;
    this.stalled = false;
    this.lastTouchdown = null; // { sink, onRunway, at }
    this.wasAirborne = false;
    this.maxAltitude = 0;
    this.reset();
  }

  reset() {
    this.pos.set(AIRFIELD.centreX, AIRFIELD.elevation + PLANE.gearHeight, AIRFIELD.startZ);
    this.quat.identity(); // model nose faces -Z: heading 000, level
    this.vel.set(0, 0, 0);
    this.speed = 0;
    this.throttle = 0;
    this.fuel = PLANE.fuelStart;
    this.integrity = 100;
    this.onGround = true;
    this.crashed = false;
    this.crashReason = '';
    this.stalled = false;
    this.lastTouchdown = null;
    this.wasAirborne = false;
    this.maxAltitude = this.pos.y;
    this.syncPlane(0);
  }

  forward() {
    return new THREE.Vector3(0, 0, -1).applyQuaternion(this.quat);
  }

  headingDeg() {
    const f = this.forward();
    return (Math.atan2(f.x, -f.z) * 180 / Math.PI + 360) % 360;
  }

  euler() {
    _e.setFromQuaternion(this.quat, 'YXZ');
    return _e;
  }

  rotateLocal(x, y, z) {
    _q.setFromAxisAngle(_axis.set(1, 0, 0), x);
    this.quat.multiply(_q);
    _q.setFromAxisAngle(_axis.set(0, 1, 0), y);
    this.quat.multiply(_q);
    _q.setFromAxisAngle(_axis.set(0, 0, 1), z);
    this.quat.multiply(_q);
    this.quat.normalize();
  }

  update(dt, input) {
    if (this.crashed) { this.syncPlane(dt); return; }
    dt = Math.min(dt, 0.05);

    // Throttle lever.
    const engineOut = this.fuel <= 0;
    this.throttle = clamp(this.throttle + input.throttleDelta() * dt * 0.65, 0, 1);
    if (engineOut) this.throttle = 0;
    this.fuel = Math.max(0, this.fuel - (this.throttle * PLANE.fuelBurn + 0.045) * dt);

    const e = this.euler();
    const authority = clamp(this.speed / PLANE.stallSpeed, 0.15, 1);
    const pitchIn = input.pitchAxis();
    const rollIn = input.rollAxis();

    if (this.onGround) {
      // Steering on the roll: rudder and bank both swing the nose.
      const steer = (input.rudderAxis() * 0.5 + rollIn * 0.35) * clamp(this.speed / 18, 0, 1);
      this.rotateLocal(0, -steer * dt, 0);
      // Pitch is pinned to the ground until rotation speed.
      const targetPitch = this.speed > PLANE.rotateSpeed && pitchIn > 0.15 ? 0.16 * pitchIn : 0;
      this.rotateLocal((targetPitch - e.x) * Math.min(1, dt * 3), 0, -e.z * Math.min(1, dt * 2));
    } else {
      // In the air: full aerodynamic control, bank makes the turn.
      this.rotateLocal(pitchIn * PLANE.pitchRate * authority * dt, 0, -rollIn * PLANE.rollRate * authority * dt);
      const bankTurn = Math.sin(e.z) * (9.81 / Math.max(this.speed, 16)) * 0.92;
      this.rotateLocal(0, bankTurn * dt + input.rudderAxis() * PLANE.yawRate * authority * dt * -1, 0);
      // A gentle weathervane back toward level bank keeps the feel kind.
      this.rotateLocal(0, 0, -e.z * 0.12 * dt);
    }

    // Stall: below flying speed the nose drops and the wing gives up.
    this.stalled = !this.onGround && this.speed < PLANE.stallSpeed;
    if (this.stalled) {
      this.rotateLocal(-0.55 * dt, 0, 0); // nose falls through
    }

    // Speed along the nose: thrust fights drag and the climb.
    const fwd = this.forward();
    const thrust = engineOut ? 0 : this.throttle * PLANE.accel * (1 - this.speed / (PLANE.maxThrustSpeed * 1.12));
    let accel = thrust - PLANE.dragK * this.speed * this.speed - 9.4 * fwd.y;
    if (this.onGround && input.brakeHeld()) accel -= 16;
    if (this.onGround && this.throttle === 0) accel -= 2.2; // rolling friction
    this.speed = Math.max(0, this.speed + accel * dt);

    // Velocity chases the nose direction; gravity steals height when slow.
    const desired = fwd.clone().multiplyScalar(this.speed);
    const blend = 1 - Math.exp(-dt * (this.onGround ? 6 : 1.7));
    this.vel.lerp(desired, blend);
    if (!this.onGround) {
      const lift = clamp(this.speed / PLANE.stallSpeed, 0, 1);
      this.vel.y -= (1 - lift) * 10.5 * dt;
    } else {
      this.vel.y = Math.max(0, this.vel.y);
    }

    this.pos.addScaledVector(this.vel, dt);

    // Ground contact.
    const groundH = heightAt(this.pos.x, this.pos.z);
    const floorY = groundH + PLANE.gearHeight;
    if (this.pos.y <= floorY) {
      if (this.onGround) {
        // Rolling on the surface: stay glued to its profile, and lift off
        // only when the pilot rotates at flying speed.
        this.pos.y = floorY;
        if (this.vel.y < 0) this.vel.y = 0;
        if (this.speed >= PLANE.rotateSpeed && this.euler().x > 0.1) {
          this.onGround = false;
          this.wasAirborne = true;
          this.vel.y = Math.max(this.vel.y, 2.4);
          this.pos.y = floorY + 0.1;
        }
      } else {
        // A touchdown: judge it.
        const sink = this.vel.y;
        const onStrip = onRunway(this.pos.x, this.pos.z);
        const slope = Math.abs(heightAt(this.pos.x + 6, this.pos.z) - groundH) / 6;
        if (groundH <= 0.4 || sink <= PLANE.crashSink || slope > 0.5 || this.speed > 78) {
          this.crash(groundH <= 0.4 ? 'You ditched in the sea.' : sink <= PLANE.crashSink ? 'You hit the ground too hard.' : 'You struck rough terrain.');
          this.pos.y = floorY;
        } else {
          if (sink <= PLANE.hardSink) this.integrity -= 34;
          this.lastTouchdown = { sink, onRunway: onStrip, speed: this.speed };
          this.onGround = true;
          this.pos.y = floorY;
          if (this.vel.y < 0) this.vel.y = 0;
        }
      }
    } else if (this.onGround && this.pos.y > floorY + 0.5) {
      // Rolled off a lip in the ground: airborne whether we like it or not.
      this.onGround = false;
      this.wasAirborne = true;
    }

    if (this.pos.y > this.maxAltitude) this.maxAltitude = this.pos.y;
    if (this.integrity <= 0) this.crash('The airframe gave up.');

    this.propSpin += (2 + this.throttle * 55 + this.speed * 0.25) * dt;
    this.syncPlane(dt);
  }

  crash(reason) {
    if (this.crashed) return;
    this.crashed = true;
    this.crashReason = reason;
    this.throttle = 0;
  }

  syncPlane() {
    this.plane.position.copy(this.pos);
    this.plane.quaternion.copy(this.quat);
    if (this.plane.userData.prop) {
      this.plane.userData.prop.rotation.z = this.propSpin;
    }
    // Prop blur follows rpm: the blades dissolve into the disc as the
    // engine comes up, and sharpen again as it spools down.
    const spinRate = 2 + this.throttle * 55 + this.speed * 0.25;
    const blur = Math.min(1, Math.max(0, (spinRate - 7) / 38));
    if (this.plane.userData.propBlur) this.plane.userData.propBlur.opacity = blur * 0.9;
    if (this.plane.userData.bladeMat) this.plane.userData.bladeMat.opacity = 1 - blur * 0.88;
  }

  // Numbers the instruments speak: knots, feet, degrees.
  get speedKt() { return this.speed * 1.94384; }
  get altitudeFt() { return Math.max(0, (this.pos.y - PLANE.gearHeight)) * 3.28084; }
  get verticalFpm() { return this.vel.y * 196.85; }
  get rpmPct() { return Math.round(18 + this.throttle * 82); }
}
