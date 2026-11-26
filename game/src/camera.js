// camera.js — two cameras the pilot can live in: a chase camera that lags
// and breathes behind the tail, and the cockpit seat itself.

import * as THREE from '../vendor/three.module.min.js';

const _desired = new THREE.Vector3();
const _look = new THREE.Vector3();
const _offset = new THREE.Vector3();

export class CameraRig {
  constructor(camera, cockpit) {
    this.camera = camera;
    this.cockpit = cockpit;
    this.mode = 'chase'; // chase | cockpit
    this.smoothed = new THREE.Vector3(0, 30, 950);
    this.lookSmoothed = new THREE.Vector3(0, 14, 800);
    this.initialised = false;
  }

  toggle() {
    this.mode = this.mode === 'chase' ? 'cockpit' : 'chase';
    this.cockpit.group.visible = this.mode === 'cockpit';
    this.initialised = false;
  }

  setMode(mode) {
    this.mode = mode;
    this.cockpit.group.visible = mode === 'cockpit';
    this.initialised = false;
  }

  update(dt, flight, planeGroup) {
    const cam = this.camera;
    // From the pilot's seat, parts of the airframe the pilot cannot see —
    // the canopy glass, the flank stripes, the wheel spats — are not drawn;
    // from outside they are part of the aeroplane's silhouette.
    const fromSeat = this.mode !== 'cockpit';
    if (planeGroup.userData.canopy) planeGroup.userData.canopy.visible = fromSeat;
    if (planeGroup.userData.cockpitHidden) {
      for (const part of planeGroup.userData.cockpitHidden) part.visible = fromSeat;
    }
    if (this.mode === 'cockpit') {
      // Sit in the seat: eye at the pilot's head, looking where the nose goes.
      _offset.set(0, 0.85, 0.15);
      const eye = planeGroup.localToWorld(_offset.clone());
      _offset.set(0, 0.8, -40);
      const ahead = planeGroup.localToWorld(_offset.clone());
      cam.position.copy(eye);
      cam.lookAt(ahead);
      cam.fov = 70;
      cam.updateProjectionMatrix();
      // The cockpit furniture rides with the plane, at the same eye point.
      this.cockpit.group.position.copy(eye);
      this.cockpit.group.quaternion.copy(planeGroup.quaternion);
      return;
    }
    // Chase: settle behind and above the tail, stiffer the faster we go.
    _offset.set(0, 3.4, 12.5);
    _desired.copy(_offset).applyQuaternion(flight.quat).add(flight.pos);
    const groundY = flight.pos.y - 2;
    if (_desired.y < 2.2) _desired.y = 2.2;
    if (!this.initialised) {
      this.smoothed.copy(_desired);
      this.initialised = true;
    }
    const stiff = flight.onGround ? 7 : 3.4;
    this.smoothed.lerp(_desired, 1 - Math.exp(-dt * stiff));
    cam.position.copy(this.smoothed);
    _look.copy(flight.forward()).multiplyScalar(26).add(flight.pos);
    _look.y += 1.2;
    this.lookSmoothed.lerp(_look, 1 - Math.exp(-dt * 6));
    cam.lookAt(this.lookSmoothed);
    const targetFov = 60 + Math.min(10, flight.speed * 0.09);
    cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 2);
    cam.updateProjectionMatrix();
    void groundY;
  }
}
