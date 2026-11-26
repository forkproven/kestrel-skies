// rings.js — the target-ring circuit: glowing gates hung in the sky, each
// facing along the course, with a light pillar marking the next one.

import * as THREE from '../vendor/three.module.min.js';
import { RINGS, MISSION } from './config.js';

export class RingCourse {
  constructor(scene) {
    this.group = new THREE.Group();
    this.rings = [];
    this.nextIndex = 0;
    this.passedCount = 0;

    const geo = new THREE.TorusGeometry(MISSION.ringRadius, 1.05, 12, 40);
    for (let i = 0; i < RINGS.length; i++) {
      const def = RINGS[i];
      const centre = new THREE.Vector3(...def.pos);
      const prev = i === 0 ? new THREE.Vector3(0, 20, 950) : new THREE.Vector3(...RINGS[i - 1].pos);
      const next = i === RINGS.length - 1 ? new THREE.Vector3(0, 14, 700) : new THREE.Vector3(...RINGS[i + 1].pos);
      const normal = next.clone().sub(prev).normalize();
      const mat = new THREE.MeshStandardMaterial({
        color: 0xff8c1a, emissive: 0xff7a00, emissiveIntensity: 0.9,
        roughness: 0.4, transparent: true, opacity: 0.96,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(centre);
      mesh.lookAt(centre.clone().add(normal)); // torus axis faces along the course
      this.group.add(mesh);
      this.rings.push({ centre, normal, mesh, mat, label: def.label, prevSide: null });
    }

    // A pillar of light on the active ring so it can be found from afar.
    const beamGeo = new THREE.CylinderGeometry(1.8, 2.8, 600, 12, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x53ff9a, transparent: true, opacity: 0.08,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    this.beam = new THREE.Mesh(beamGeo, beamMat);
    this.group.add(this.beam);

    scene.add(this.group);
    this.refresh(0);
  }

  refresh(time) {
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (i < this.nextIndex) {
        r.mat.color.setHex(0x3f7d6b); r.mat.emissive.setHex(0x1d4d3f);
        r.mat.emissiveIntensity = 0.35; r.mat.opacity = 0.5;
      } else if (i === this.nextIndex) {
        const pulse = 1.15 + Math.sin(time * 4.2) * 0.45;
        r.mat.color.setHex(0x2aff7a); r.mat.emissive.setHex(0x17e85e);
        r.mat.emissiveIntensity = pulse; r.mat.opacity = 1;
      } else {
        r.mat.color.setHex(0xff8c1a); r.mat.emissive.setHex(0xff7a00);
        r.mat.emissiveIntensity = 0.9; r.mat.opacity = 0.96;
      }
    }
    if (this.nextIndex < this.rings.length) {
      const c = this.rings[this.nextIndex].centre;
      this.beam.position.set(c.x, c.y - 60, c.z);
      this.beam.visible = true;
    } else {
      this.beam.visible = false;
    }
  }

  // Returns the ring index when the plane threads the active gate.
  checkPass(planePos) {
    if (this.nextIndex >= this.rings.length) return -1;
    const r = this.rings[this.nextIndex];
    const side = planePos.clone().sub(r.centre).dot(r.normal);
    if (r.prevSide !== null && r.prevSide < 0 && side >= 0) {
      const dist = planePos.clone().sub(r.centre).length();
      r.prevSide = side;
      if (dist <= MISSION.ringRadius + 2.5) {
        this.nextIndex++;
        this.passedCount++;
        return this.nextIndex - 1;
      }
      return -1;
    }
    r.prevSide = side;
    return -1;
  }

  nextRing() {
    return this.nextIndex < this.rings.length ? this.rings[this.nextIndex] : null;
  }

  get done() {
    return this.nextIndex >= this.rings.length;
  }

  reset() {
    this.nextIndex = 0;
    this.passedCount = 0;
    for (const r of this.rings) r.prevSide = null;
    this.refresh(0);
  }
}
