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
  // CylinderGeometry's top (+Y) lands on +Z after the rotation below, so
  // the small radius goes first: full at the nose, slim at the tail cone —
  // a fat flat cap at the tail reads as a disc from the chase camera.
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.78, 6.4, 14), white);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.z = 0.4;
  plane.add(fuselage);
  fuselage.name = 'fuselage';
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.8, 14, 10), accent);
  nose.scale.set(1, 0.92, 1.1);
  nose.position.z = -2.75;
  plane.add(nose);
  // Cheatline stripe down both flanks, yawed a few degrees so it follows
  // the fuselage taper (the radius shrinks 0.44 over the body's length)
  // instead of floating off the slim tail.
  const hiddenFromSeat = [];
  for (const sx of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 4.6), accent);
    stripe.position.set(sx * 0.575, -0.05, 0.1);
    stripe.rotation.y = sx * -0.0687;
    plane.add(stripe);
    hiddenFromSeat.push(stripe);
  }

  // Canopy glass over the cabin, with frame posts and a centre divider
  // so the glass reads as panes, not a bubble.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.72, 14, 10), glass);
  canopy.scale.set(0.88, 0.72, 1.5);
  canopy.position.set(0, 0.52, -0.7);
  canopy.name = 'canopy';
  plane.add(canopy);
  plane.userData.canopy = canopy;
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.4, metalness: 0.1 });
  const divider = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.06), frameMat);
  divider.position.set(0, 0.78, -1.62);
  divider.rotation.x = 0.5;
  plane.add(divider);
  // The canopy frames hide with the glass from the seat: without the
  // pane around them they read as floating white slabs in the view.
  hiddenFromSeat.push(divider);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.06), frameMat);
    post.position.set(sx * 0.5, 0.76, -1.5);
    post.rotation.x = 0.5;
    post.rotation.z = sx * -0.25;
    plane.add(post);
    hiddenFromSeat.push(post);
  }

  // High wing with a hint of dihedral, red tips, and hinge lines where
  // the flaps and ailerons meet the trailing edge.
  const wing = new THREE.Group();
  const wingMat = white;
  const hingeMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.6 });
  for (const sx of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.14, 1.5), wingMat);
    panel.position.x = sx * 2.15;
    panel.rotation.z = sx * 0.045;
    wing.add(panel);
    hiddenFromSeat.push(panel);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.15, 1.5), accent);
    tip.position.x = sx * 4.45;
    tip.rotation.z = sx * 0.045;
    wing.add(tip);
    hiddenFromSeat.push(tip);
    const hinge = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.03, 0.05), hingeMat);
    hinge.position.set(sx * 2.15, 0.085, 0.52);
    hinge.rotation.z = sx * 0.045;
    wing.add(hinge);
    hiddenFromSeat.push(hinge);
    // Wing struts down to the fuselage.
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.25, 6), dark);
    strut.position.set(sx * 1.5, -0.92, -0.55);
    strut.rotation.z = sx * 0.6;
    wing.add(strut);
  }
  wing.position.set(0, 1.06, -0.55);
  plane.add(wing);
  plane.userData.wingGroup = wing;

  // Tail: horizontal stabiliser and a red fin with rudder line.
  const stab = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.11, 0.95), white);
  stab.position.set(0, 0.28, 3.45);
  plane.add(stab);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.35, 1.15), accent);
  fin.position.set(0, 0.85, 3.4);
  plane.add(fin);
  // Registration on both faces of the fin: K-1, as painted on.
  const regCv = document.createElement('canvas');
  regCv.width = 256; regCv.height = 128;
  const rg = regCv.getContext('2d');
  rg.clearRect(0, 0, 256, 128);
  rg.fillStyle = '#f7f3ea';
  rg.font = 'bold 64px system-ui, sans-serif';
  rg.textAlign = 'center';
  rg.fillText('K-1', 128, 62);
  rg.font = 'bold 25px system-ui, sans-serif';
  rg.fillText('KESTREL', 128, 102);
  const regTex = new THREE.CanvasTexture(regCv);
  regTex.colorSpace = THREE.SRGBColorSpace;
  for (const sx of [-1, 1]) {
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(1.02, 0.51),
      new THREE.MeshBasicMaterial({ map: regTex, transparent: true }),
    );
    decal.position.set(sx * 0.068, 0.88, 3.4);
    decal.rotation.y = sx * Math.PI / 2;
    plane.add(decal);
  }
  // Anti-collision beacon on the fin cap.
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff2214 }));
  beacon.position.set(0, 1.58, 3.4);
  plane.add(beacon);

  // Propeller: spinner plus two blades, spun by main.js through userData,
  // and a blur disc that fades in with rpm — at power the prop is a
  // shimmering circle, not a frozen cross. flight.js drives the blend.
  const prop = new THREE.Group();
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 10), accent);
  spinner.rotation.x = -Math.PI / 2;
  prop.add(spinner);
  const bladeMat = dark.clone();
  bladeMat.transparent = true;
  const bladeGeo = new THREE.BoxGeometry(0.16, 2.5, 0.05);
  const blade = new THREE.Mesh(bladeGeo, bladeMat);
  prop.add(blade);
  const blade2 = new THREE.Mesh(bladeGeo, bladeMat);
  blade2.rotation.z = Math.PI / 2;
  prop.add(blade2);
  prop.position.z = -3.55;
  plane.add(prop);
  plane.userData.prop = prop;
  plane.userData.bladeMat = bladeMat;

  const blurCv = document.createElement('canvas');
  blurCv.width = blurCv.height = 256;
  const bg = blurCv.getContext('2d');
  const discGrad = bg.createRadialGradient(128, 128, 8, 128, 128, 128);
  discGrad.addColorStop(0, 'rgba(38,38,44,0.05)');
  discGrad.addColorStop(0.75, 'rgba(38,38,44,0.13)');
  discGrad.addColorStop(0.97, 'rgba(30,30,36,0.28)');
  discGrad.addColorStop(1, 'rgba(30,30,36,0)');
  bg.fillStyle = discGrad;
  bg.beginPath(); bg.arc(128, 128, 128, 0, Math.PI * 2); bg.fill();
  bg.strokeStyle = 'rgba(52,52,60,0.10)';
  for (let i = 0; i < 46; i++) {
    const a0 = Math.random() * Math.PI * 2, r = 40 + Math.random() * 84;
    bg.beginPath(); bg.arc(128, 128, r, a0, a0 + 0.5 + Math.random() * 0.9); bg.stroke();
  }
  const blurTex = new THREE.CanvasTexture(blurCv);
  const blurMat = new THREE.MeshBasicMaterial({
    map: blurTex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
  });
  const blurDisc = new THREE.Mesh(new THREE.CircleGeometry(1.34, 28), blurMat);
  blurDisc.position.z = -3.58;
  plane.add(blurDisc);
  plane.userData.propBlur = blurMat;

  // Small truths: exhaust stub under the cowling, a pitot under the left
  // wing, a cabin-top antenna mast with its wire running to the fin.
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.5, 6), new THREE.MeshStandardMaterial({ color: 0x4a3a30, roughness: 0.8, metalness: 0.4 }));
  exhaust.position.set(0.42, -0.72, -2.2);
  exhaust.rotation.x = 0.7;
  plane.add(exhaust);
  const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 5), dark);
  pitot.position.set(-2.6, 0.82, -1.15);
  plane.add(pitot);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.42, 5), dark);
  mast.position.set(0, 0.74, 0.6);
  plane.add(mast);
  const wireGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.95, 0.6), new THREE.Vector3(0, 1.45, 3.35),
  ]);
  const wire = new THREE.Line(wireGeo, new THREE.LineBasicMaterial({ color: 0x1c1f24 }));
  plane.add(wire);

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
  navT.position.set(0, 0, 3.68);
  plane.add(navL, navR, navT);

  plane.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return plane;
}
