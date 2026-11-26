// aircraft.js — the Kestrel K-1, a single-engine high-wing tourer built from
// primitives: white fuselage, red cheatline, glass canopy, spinning prop.
// The model faces -Z (three.js forward), origin at the fuselage centre,
// wheels touching y = -1.55.

import * as THREE from '../vendor/three.module.min.js';

export function buildAircraft(livery = 0xc23b2e) {
  const plane = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.35, metalness: 0.12 });
  const accent = new THREE.MeshStandardMaterial({ color: livery, roughness: 0.4, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.6, metalness: 0.3 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1d3a52, roughness: 0.08, metalness: 0.55 });

  // Fuselage: a stretched, tapered body from nose (-Z) to tail (+Z).
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.34, 6.4, 14), white);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.z = 0.4;
  plane.add(fuselage);
  fuselage.name = 'fuselage';
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.8, 14, 10), accent);
  nose.scale.set(1, 0.92, 1.1);
  nose.position.z = -2.75;
  plane.add(nose);
  // Cheatline stripe down both flanks.
  const hiddenFromSeat = [];
  for (const sx of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 4.6), accent);
    stripe.position.set(sx * 0.72, -0.05, 0.1);
    plane.add(stripe);
    hiddenFromSeat.push(stripe);
  }

  // Canopy glass over the cabin.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.72, 14, 10), glass);
  canopy.scale.set(0.88, 0.72, 1.5);
  canopy.position.set(0, 0.52, -0.7);
  canopy.name = 'canopy';
  plane.add(canopy);
  plane.userData.canopy = canopy;

  // High wing with a hint of dihedral, red tips.
  const wing = new THREE.Group();
  const wingMat = white;
  for (const sx of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.14, 1.5), wingMat);
    panel.position.x = sx * 2.15;
    panel.rotation.z = sx * 0.045;
    wing.add(panel);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.15, 1.5), accent);
    tip.position.x = sx * 4.45;
    tip.rotation.z = sx * 0.045;
    wing.add(tip);
    // Wing struts down to the fuselage.
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.25, 6), dark);
    strut.position.set(sx * 1.5, -0.92, -0.55);
    strut.rotation.z = sx * 0.6;
    wing.add(strut);
  }
  wing.position.set(0, 1.06, -0.55);
  plane.add(wing);

  // Tail: horizontal stabiliser and a red fin with rudder line.
  const stab = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.11, 0.95), white);
  stab.position.set(0, 0.28, 3.45);
  plane.add(stab);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.35, 1.15), accent);
  fin.position.set(0, 0.85, 3.4);
  plane.add(fin);

  // Propeller: spinner plus two blades, spun by main.js through userData.
  const prop = new THREE.Group();
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 10), accent);
  spinner.rotation.x = -Math.PI / 2;
  prop.add(spinner);
  const bladeGeo = new THREE.BoxGeometry(0.16, 2.5, 0.05);
  const blade = new THREE.Mesh(bladeGeo, dark);
  prop.add(blade);
  const blade2 = new THREE.Mesh(bladeGeo, dark);
  blade2.rotation.z = Math.PI / 2;
  prop.add(blade2);
  prop.position.z = -3.55;
  plane.add(prop);
  plane.userData.prop = prop;

  // Fixed tricycle gear with spats.
  const gearMat = dark;
  for (const [gx, gz] of [[-0.95, -0.5], [0.95, -0.5], [0, -2.3]]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.15, 6), gearMat);
    strut.position.set(gx * 0.8, -1.0, gz);
    plane.add(strut);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 12), gearMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(gx, -1.55, gz);
    plane.add(wheel);
    const spat = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.4, 0.95), accent);
    spat.position.set(gx, -1.38, gz);
    plane.add(spat);
    hiddenFromSeat.push(spat);
  }
  // The fuselage shell is also hidden from the seat: the cabin furniture
  // lives inside it, and the nose alone reads as the cowling from inside.
  hiddenFromSeat.push(fuselage);
  plane.userData.cockpitHidden = hiddenFromSeat;

  // Navigation lights: red on the left tip, green on the right, white tail.
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff2a1a }));
  navL.position.set(-4.7, 1.13, -0.55);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), new THREE.MeshBasicMaterial({ color: 0x2aff5a }));
  navR.position.set(4.7, 1.13, -0.55);
  const navT = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  navT.position.set(0, 0.3, 3.95);
  plane.add(navL, navR, navT);

  plane.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return plane;
}
