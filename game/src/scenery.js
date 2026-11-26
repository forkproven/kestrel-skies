// scenery.js — everything built on the island: the airfield with its marked
// runway, the harbour town, the lighthouse point and the island's forests.

import * as THREE from '../vendor/three.module.min.js';
import { AIRFIELD } from './config.js';
import { heightAt } from './terrain.js';
import { rngRange } from './random.js';

function runwayTexture() {
  // Asphalt with threshold bars, centreline dashes and the runway number.
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 1024;
  const g = cv.getContext('2d');
  g.fillStyle = '#3c3f45'; g.fillRect(0, 0, 256, 1024);
  // Worn patches.
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.03})`;
    g.fillRect(Math.random() * 256, Math.random() * 1024, 3, 3);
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

  scene.add(group);
  return group;
}

export function buildTown(scene, rng) {
  // The harbour town: pastel houses and a few taller blocks on the east
  // shore, lit windows from a shared canvas texture.
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#cfd4d8'; g.fillRect(0, 0, 128, 128);
  for (let y = 10; y < 118; y += 18) {
    for (let x = 10; x < 118; x += 18) {
      const lit = Math.random() < 0.42;
      g.fillStyle = lit ? '#ffd98c' : '#5a6a76';
      g.fillRect(x, y, 9, 11);
    }
  }
  const winTex = new THREE.CanvasTexture(cv);
  const group = new THREE.Group();
  const palette = [0xf2e3c8, 0xe8b4a0, 0xcfe0ea, 0xf5f0f0, 0xe6d189, 0xd9e6c3];
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cx = 1180, cz = -160;
  for (let i = 0; i < 74; i++) {
    const a = rng() * Math.PI * 2, r = 30 + Math.pow(rng(), 0.6) * 260;
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r * 0.8;
    const ground = heightAt(x, z);
    if (ground < 4 || ground > 60) continue;
    const tall = rng() < 0.2;
    const w = rngRange(rng, 12, 22), d = rngRange(rng, 12, 22);
    const hgt = tall ? rngRange(rng, 26, 44) : rngRange(rng, 8, 16);
    const mat = new THREE.MeshStandardMaterial({
      color: palette[Math.floor(rng() * palette.length)],
      roughness: 0.85, map: winTex,
    });
    const b = new THREE.Mesh(boxGeo, mat);
    b.scale.set(w, hgt, d);
    b.position.set(x, ground + hgt / 2 - 0.4, z);
    b.rotation.y = rng() * Math.PI;
    b.castShadow = true;
    group.add(b);
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x9c4f38, roughness: 0.9 });
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.74, hgt * 0.28, 4), roofMat);
    roof.position.set(x, ground + hgt + hgt * 0.13, z);
    roof.rotation.y = b.rotation.y + Math.PI / 4;
    group.add(roof);
  }
  // The pier reaching into the harbour.
  const pier = new THREE.Mesh(new THREE.BoxGeometry(10, 2, 120), new THREE.MeshStandardMaterial({ color: 0x8a7358, roughness: 1 }));
  const pierX = 1560, pierZ = -60;
  pier.position.set(pierX, 1.2, pierZ);
  group.add(pier);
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
  // Instanced pines wherever the land is green and gentle.
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 3.2, 5);
  const crownGeo = new THREE.ConeGeometry(2.6, 8.5, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 1 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x2f6134, roughness: 1 });
  const COUNT = 900;
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, COUNT);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, COUNT);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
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
    placed++;
  }
  trunks.count = placed; crowns.count = placed;
  scene.add(trunks, crowns);
  return { trunks, crowns, placed };
}
