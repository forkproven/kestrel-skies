// scenery.js — everything built on the island: the airfield with its marked
// runway, the harbour town, the lighthouse point and the island's forests.

import * as THREE from '../vendor/three.module.min.js';
import { AIRFIELD } from './config.js';
import { heightAt } from './terrain.js';
import { rngRange, makeRng } from './random.js';

function runwayTexture() {
  // Asphalt with threshold bars, centreline dashes and the runway number.
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 1024;
  const g = cv.getContext('2d');
  g.fillStyle = '#3c3f45'; g.fillRect(0, 0, 256, 1024);
  // Worn patches (seeded, so the strip is the same on every load).
  const wear = makeRng(4177);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(255,255,255,${wear() * 0.03})`;
    g.fillRect(wear() * 256, wear() * 1024, 3, 3);
  }
  g.fillStyle = '#f5f2e8';
  // Threshold piano keys at both ends.
  for (const y0 of [10, 950]) {
    for (let i = 0; i < 8; i++) g.fillRect(28 + i * 26, y0, 15, 56);
  }
  // Centreline dashes.
  for (let y = 110; y < 920; y += 84) g.fillRect(122, y, 12, 46);
  // Edge lines.
  g.fillRect(8, 0, 5, 1024); g.fillRect(243, 0, 5, 1024);
  // Runway designator.
  g.save();
  g.translate(128, 190); g.rotate(Math.PI);
  g.font = 'bold 92px system-ui, sans-serif';
  g.textAlign = 'center'; g.fillText('36', 0, 0);
  g.restore();
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

export function buildAirfield(scene) {
  const group = new THREE.Group();
  const length = AIRFIELD.thresholdZ - AIRFIELD.farEndZ;
  const midZ = (AIRFIELD.thresholdZ + AIRFIELD.farEndZ) / 2;

  // Apron slab under the whole field so grass never pokes through.
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(AIRFIELD.width + 90, 0.6, length + 130),
    new THREE.MeshStandardMaterial({ color: 0x9aa0a2, roughness: 1 }),
  );
  apron.position.set(AIRFIELD.centreX, AIRFIELD.elevation - 0.28, midZ);
  apron.receiveShadow = true;
  group.add(apron);

  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(AIRFIELD.width, 0.5, length),
    new THREE.MeshStandardMaterial({ map: runwayTexture(), roughness: 0.94 }),
  );
  strip.position.set(AIRFIELD.centreX, AIRFIELD.elevation + 0.02, midZ);
  strip.receiveShadow = true;
  group.add(strip);

  // Edge lights: small warm lamps down both sides.
  const lampGeo = new THREE.SphereGeometry(0.55, 8, 6);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, 44);
  const m4 = new THREE.Matrix4();
  let li = 0;
  for (let i = 0; i < 22; i++) {
    const z = AIRFIELD.farEndZ + 12 + i * (length - 24) / 21;
    for (const sx of [-1, 1]) {
      m4.setPosition(AIRFIELD.centreX + sx * (AIRFIELD.width / 2 + 3), AIRFIELD.elevation + 0.7, z);
      lamps.setMatrixAt(li++, m4);
    }
  }
  group.add(lamps);

  // Hangar, tower and a windsock give the field its silhouette.
  const hangarMat = new THREE.MeshStandardMaterial({ color: 0xb8bfc4, roughness: 0.6, metalness: 0.35 });
  const hangar = new THREE.Mesh(new THREE.BoxGeometry(34, 11, 26), hangarMat);
  hangar.position.set(58, AIRFIELD.elevation + 5.5, 760);
  hangar.castShadow = true;
  group.add(hangar);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(17.5, 17.5, 26, 12, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0x7d8894, roughness: 0.5, metalness: 0.4 }));
  roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2;
  roof.position.set(58, AIRFIELD.elevation + 11, 760);
  group.add(roof);

  const tower = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(6, 17, 6), new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.8 }));
  shaft.position.y = 8.5; shaft.castShadow = true;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(8.5, 3.6, 8.5), new THREE.MeshStandardMaterial({ color: 0x2c4a63, roughness: 0.2, metalness: 0.3 }));
  cab.position.y = 18.6;
  tower.add(shaft, cab);
  tower.position.set(-52, AIRFIELD.elevation, 690);
  group.add(tower);

  const sockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 9), new THREE.MeshStandardMaterial({ color: 0xdddddd }));
  sockPole.position.set(-30, AIRFIELD.elevation + 4.5, 905);
  group.add(sockPole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 4.6, 10, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xff7f2a, side: THREE.DoubleSide, roughness: 0.8 }),
  );
  sock.rotation.z = Math.PI / 2 - 0.18;
  sock.position.set(-27.6, AIRFIELD.elevation + 8.6, 905);
  group.add(sock);
  group.userData.windsock = sock;

  // Approach lighting: the details a pilot's eye hunts for on final.
  const lightBall = (r) => new THREE.SphereGeometry(r, 8, 6);
  const greenMat = new THREE.MeshBasicMaterial({ color: 0x2aff7a });
  const redMat = new THREE.MeshBasicMaterial({ color: 0xff3524 });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xfff3d0 });
  // Threshold bar green, far-end bar red.
  for (let i = 0; i < 8; i++) {
    const x = AIRFIELD.centreX - 14 + i * 4;
    const tg = new THREE.Mesh(lightBall(0.42), greenMat);
    tg.position.set(x, AIRFIELD.elevation + 0.55, AIRFIELD.thresholdZ + 1.5);
    group.add(tg);
    const te = new THREE.Mesh(lightBall(0.42), redMat);
    te.position.set(x, AIRFIELD.elevation + 0.55, AIRFIELD.farEndZ - 1.5);
    group.add(te);
  }
  // PAPI: four boxes left of the touchdown zone, two white and two red.
  const papiBox = new THREE.BoxGeometry(1.1, 0.55, 0.5);
  const papiShell = new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.6 });
  [0xffffff, 0xffffff, 0xff3524, 0xff3524].forEach((col, i) => {
    const z = AIRFIELD.thresholdZ - 74 + i * 7;
    const unit = new THREE.Mesh(papiBox, papiShell);
    unit.position.set(AIRFIELD.centreX - AIRFIELD.width / 2 - 9, AIRFIELD.elevation + 0.6, z);
    group.add(unit);
    const lens = new THREE.Mesh(lightBall(0.3), new THREE.MeshBasicMaterial({ color: col }));
    lens.position.set(AIRFIELD.centreX - AIRFIELD.width / 2 - 9, AIRFIELD.elevation + 0.62, z + 0.35);
    group.add(lens);
  });
  // The approach centreline: lit masts running south from the threshold,
  // with a crossbar — the line the eye follows all the way down final.
  const poleGeo = new THREE.CylinderGeometry(0.09, 0.09, 2.4, 5);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x555b61, roughness: 0.8 });
  for (let z = AIRFIELD.thresholdZ + 60; z <= 1560; z += 60) {
    const gy = Math.max(heightAt(AIRFIELD.centreX, z), 0);
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(AIRFIELD.centreX, gy + 1.2, z);
    group.add(pole);
    const lamp = new THREE.Mesh(lightBall(0.34), whiteMat);
    lamp.position.set(AIRFIELD.centreX, gy + 2.5, z);
    group.add(lamp);
    if (z === 1260) {
      for (let bx = -8; bx <= 8; bx += 4) {
        const bar = new THREE.Mesh(lightBall(0.3), whiteMat);
        bar.position.set(AIRFIELD.centreX + bx, gy + 2.5, z);
        group.add(bar);
      }
    }
  }

  scene.add(group);
  return group;
}

function facadeTexture(rng, litRatio, cols, rows) {
  // One building face: a wall tone with a grid of windows, some of them
  // lit warm for the late hour. Seeded, so the town is stable per load.
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#e8e6e0'; g.fillRect(0, 0, 128, 128);
  const cw = 128 / cols, rh = 128 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = rng() < litRatio;
      g.fillStyle = lit ? '#ffd98c' : '#54626e';
      g.fillRect(c * cw + cw * 0.28, r * rh + rh * 0.24, cw * 0.44, rh * 0.5);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildTown(scene, rng) {
  // The harbour town: pastel houses and a few taller blocks on the east
  // shore, a church spire over the roofs, boats at anchor in the bay.
  const facades = [
    facadeTexture(rng, 0.42, 6, 6),
    facadeTexture(rng, 0.3, 5, 8),
    facadeTexture(rng, 0.52, 7, 5),
  ];
  const group = new THREE.Group();
  const palette = [0xf2e3c8, 0xe8b4a0, 0xcfe0ea, 0xf5f0f0, 0xe6d189, 0xd9e6c3];
  const roofPalette = [0x9c4f38, 0x7a4a3a, 0x5d6a72, 0x8a5a30];
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cx = 1180, cz = -160;
  // The town climbs the harbour hillside: plots are accepted anywhere the
  // slope is buildable, and every house stands on a stone foundation that
  // reaches down into the hill, so nothing floats and nothing sinks.
  const foundationMat = new THREE.MeshStandardMaterial({ color: 0x8d8578, roughness: 1 });
  for (let i = 0; i < 130; i++) {
    const a = rng() * Math.PI * 2, r = 30 + Math.pow(rng(), 0.6) * 270;
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r * 0.8;
    const ground = heightAt(x, z);
    if (ground < 6 || ground > 175) continue;
    const e = 9;
    const slope = Math.abs(heightAt(x + e, z) - ground) / e + Math.abs(heightAt(x, z + e) - ground) / e;
    if (slope > 0.85) continue;
    const tall = rng() < 0.2;
    const w = rngRange(rng, 11, 20), d = rngRange(rng, 11, 20);
    const hgt = tall ? rngRange(rng, 26, 44) : rngRange(rng, 8, 16);
    const rot = rng() * Math.PI;
    const base = new THREE.Mesh(boxGeo, foundationMat);
    base.scale.set(w + 2, 7, d + 2);
    base.position.set(x, ground - 2.2, z);
    base.rotation.y = rot;
    group.add(base);
    const mat = new THREE.MeshStandardMaterial({
      color: palette[Math.floor(rng() * palette.length)],
      roughness: 0.85, map: facades[Math.floor(rng() * facades.length)],
    });
    const b = new THREE.Mesh(boxGeo, mat);
    b.scale.set(w, hgt, d);
    b.position.set(x, ground + hgt / 2 - 0.3, z);
    b.rotation.y = rot;
    b.castShadow = true;
    group.add(b);
    const roofMat = new THREE.MeshStandardMaterial({
      color: roofPalette[Math.floor(rng() * roofPalette.length)], roughness: 0.9,
    });
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.74, hgt * 0.28, 4), roofMat);
    roof.position.set(x, ground + hgt + hgt * 0.13, z);
    roof.rotation.y = rot + Math.PI / 4;
    roof.castShadow = true;
    group.add(roof);
  }
  // The church: a nave and a spired tower at the town's heart.
  const churchGround = heightAt(cx + 24, cz - 30);
  if (churchGround > 6 && churchGround < 175) {
    const stone = new THREE.MeshStandardMaterial({ color: 0xe9e2d2, roughness: 0.9 });
    const nave = new THREE.Mesh(new THREE.BoxGeometry(13, 9, 26), stone);
    nave.position.set(cx + 24, churchGround + 4.1, cz - 30);
    nave.castShadow = true;
    group.add(nave);
    const naveRoof = new THREE.Mesh(new THREE.ConeGeometry(10.5, 5, 4), new THREE.MeshStandardMaterial({ color: 0x5d6a72, roughness: 0.9 }));
    naveRoof.position.set(cx + 24, churchGround + 11, cz - 30);
    naveRoof.rotation.y = Math.PI / 4;
    naveRoof.scale.set(1, 1, 1.9);
    group.add(naveRoof);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(6.5, 24, 6.5), stone);
    tower.position.set(cx + 24, churchGround + 11.6, cz - 46);
    tower.castShadow = true;
    group.add(tower);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(4.9, 10, 4), new THREE.MeshStandardMaterial({ color: 0x3f5a52, roughness: 0.8 }));
    spire.position.set(cx + 24, churchGround + 28.6, cz - 46);
    spire.rotation.y = Math.PI / 4;
    group.add(spire);
  }
  // The pier reaching into the harbour.
  const pier = new THREE.Mesh(new THREE.BoxGeometry(10, 2, 120), new THREE.MeshStandardMaterial({ color: 0x8a7358, roughness: 1 }));
  const pierX = 1560, pierZ = -60;
  pier.position.set(pierX, 1.2, pierZ);
  group.add(pier);
  // Sailboats at anchor: found by walking each bearing out from the town
  // centre until the seabed drops away, so every hull truly floats.
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xf0ede6, roughness: 0.5 });
  const hullAccent = new THREE.MeshStandardMaterial({ color: 0x2a6db0, roughness: 0.5 });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xfbfaf6, roughness: 0.85, side: THREE.DoubleSide });
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x6b5636, roughness: 0.8 });
  let boats = 0;
  for (let i = 0; i < 8 && boats < 6; i++) {
    const bearing = -0.9 + i * 0.32; // fan of bearings toward the open bay
    let bx = 0, bz = 0, found = false;
    for (let r = 240; r < 2300; r += 40) {
      const x = cx + Math.sin(bearing) * r, z = cz + Math.cos(bearing) * r;
      if (heightAt(x, z) < -2.5) { bx = x + rng() * 30; bz = z + rng() * 30; found = true; break; }
    }
    if (!found) continue;
    const boat = new THREE.Group();
    // A hexagonal hull: cylinder laid along Z, flattened and narrowed.
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.7, 7.5, 6), boats % 2 ? hullMat : hullAccent);
    hull.rotation.x = Math.PI / 2;
    hull.scale.set(0.75, 1, 0.55);
    hull.position.y = 0.35;
    boat.add(hull);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 8.5, 5), mastMat);
    mast.position.y = 4.4;
    boat.add(mast);
    const sailGeo = new THREE.BufferGeometry();
    sailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
      0, 1.2, 0.25, 0, 8.2, 0.25, 0, 1.2, 3.4,
    ]), 3));
    sailGeo.computeVertexNormals();
    const sail = new THREE.Mesh(sailGeo, sailMat);
    boat.add(sail);
    boat.position.set(bx, 0, bz);
    boat.rotation.y = rng() * Math.PI * 2;
    group.add(boat);
    boats++;
  }
  scene.add(group);
  return group;
}

export function buildLighthouse(scene) {
  const group = new THREE.Group();
  const x = 1980, z = -980;
  const ground = heightAt(x, z);
  const white = new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.7 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc23b2e, roughness: 0.7 });
  for (let i = 0; i < 4; i++) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(4.6 - i * 0.5, 5 - i * 0.5, 6, 14), i % 2 ? red : white);
    band.position.y = 3 + i * 6;
    band.castShadow = true;
    group.add(band);
  }
  const lampRoom = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 3.4, 10), new THREE.MeshBasicMaterial({ color: 0xffe9a8 }));
  lampRoom.position.y = 25.6;
  group.add(lampRoom);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(3.9, 3, 10), red);
  cap.position.y = 28.8;
  group.add(cap);
  const beam = new THREE.PointLight(0xffdf9e, 900, 700, 1.6);
  beam.position.y = 25.6;
  group.add(beam);
  group.position.set(x, ground, z);
  scene.add(group);
  return group;
}

export function buildForest(scene, rng) {
  // Instanced pines wherever the land is green and gentle, each crown
  // tinted somewhere between deep pine and sunlit green so the canopy
  // reads as a forest, not a stamp.
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 3.2, 5);
  const crownGeo = new THREE.ConeGeometry(2.6, 8.5, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 1 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  const COUNT = 1500;
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, COUNT);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, COUNT);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const crownDeep = new THREE.Color(0x2a5a2e);
  const crownLight = new THREE.Color(0x5d8a3c);
  const crownDry = new THREE.Color(0x77743a);
  const tint = new THREE.Color();
  let placed = 0, guard = 0;
  while (placed < COUNT && guard++ < COUNT * 30) {
    const x = (rng() * 2 - 1) * 2500, z = (rng() * 2 - 1) * 2500;
    const h = heightAt(x, z);
    if (h < 16 || h > 215) continue;
    if (Math.abs(x) < 120 && z > 0 && z < 1100) continue;      // keep the field clear
    if (Math.abs(x - 1180) < 330 && Math.abs(z + 160) < 300) continue; // keep the town clear
    const e = 10;
    const slope = Math.abs(heightAt(x + e, z) - h) / e + Math.abs(heightAt(x, z + e) - h) / e;
    if (slope > 0.75) continue;
    const scale = 0.8 + rng() * 0.9;
    p.set(x, h + 1.4 * scale, z);
    s.set(scale, scale, scale);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI);
    m4.compose(p, q, s);
    trunks.setMatrixAt(placed, m4);
    p.y = h + (3.2 + 3.6) * scale;
    m4.compose(p, q, s);
    crowns.setMatrixAt(placed, m4);
    tint.copy(crownDeep).lerp(crownLight, rng());
    if (rng() < 0.07) tint.lerp(crownDry, 0.6); // the odd dry crown
    crowns.setColorAt(placed, tint);
    placed++;
  }
  trunks.count = placed; crowns.count = placed;
  scene.add(trunks, crowns);

  // Scattered rocks: shore boulders and crag outcrops, grey-brown and
  // sun-catching, so slopes and beaches have something at human scale.
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  const ROCKS = 240;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, ROCKS);
  const rockGrey = new THREE.Color(0x8a8378);
  const rockBrown = new THREE.Color(0x77685a);
  let rPlaced = 0; guard = 0;
  while (rPlaced < ROCKS && guard++ < ROCKS * 40) {
    const x = (rng() * 2 - 1) * 2700, z = (rng() * 2 - 1) * 2700;
    const h = heightAt(x, z);
    if (h < -3 || h > 430) continue;
    if (Math.abs(x) < 90 && z > 0 && z < 1100) continue;
    const e = 8;
    const slope = Math.abs(heightAt(x + e, z) - h) / e + Math.abs(heightAt(x, z + e) - h) / e;
    const shore = h < 6;
    if (!shore && slope < 0.35) continue; // crags live on steeps and shores
    const scale = (shore ? 0.7 : 1.1) + rng() * 2.6;
    p.set(x, h + scale * 0.25, z);
    s.set(scale * (0.8 + rng() * 0.5), scale, scale * (0.8 + rng() * 0.5));
    q.setFromAxisAngle(new THREE.Vector3(rng(), rng(), rng()).normalize(), rng() * Math.PI);
    m4.compose(p, q, s);
    rocks.setMatrixAt(rPlaced, m4);
    rocks.setColorAt(rPlaced, tint.copy(rockGrey).lerp(rockBrown, rng()));
    rPlaced++;
  }
  rocks.count = rPlaced;
  rocks.castShadow = true;
  scene.add(rocks);
  return { trunks, crowns, placed, rocks: rPlaced };
}
