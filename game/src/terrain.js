// terrain.js — the island of Kestrel Skies: one analytic height function
// shapes the mesh, the scenery placement and the ground collision, so what
// the pilot sees is exactly what the plane can touch.

import * as THREE from '../vendor/three.module.min.js';
import { WORLD, AIRFIELD, SKY } from './config.js';

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
function gauss(x, z, cx, cz, sigma) {
  const dx = x - cx, dz = z - cz;
  return Math.exp(-(dx * dx + dz * dz) / (2 * sigma * sigma));
}

// The river runs from the north peaks down to the south-east coast.
function riverCentreX(z) {
  return 620 + 260 * Math.sin(z * 0.0011) + 120 * Math.sin(z * 0.0031);
}

// Ground height in metres at any point of the world.
export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  // Rolling heartland dome, gentler toward the southern shore.
  const southCalm = 0.35 + 0.65 * smoothstep(900, -900, z);
  let h = 105 * Math.pow(Math.max(0, 1 - (r / (WORLD.islandRadius * 1.15)) ** 2), 1.35) * southCalm + 14;
  // The northern mountain wall: three overlapping peaks.
  h += 430 * gauss(x, z, -720, -1480, 520);
  h += 540 * gauss(x, z, 640, -1780, 640);
  h += 300 * gauss(x, z, -60, -980, 430);
  // A western shoulder and an eastern headland.
  h += 150 * gauss(x, z, -1650, -350, 560);
  h += 120 * gauss(x, z, 1750, -620, 520);
  // Rolling detail so slopes never look machined.
  h += 9 * Math.sin(x * 0.011) * Math.cos(z * 0.009)
     + 5 * Math.sin(x * 0.023 + 1.7) * Math.sin(z * 0.019 + 0.4)
     + 2.2 * Math.sin(x * 0.061) * Math.cos(z * 0.055);
  // The river carves its channel down to near sea level.
  const riverDist = Math.abs(x - riverCentreX(z));
  const inRiverReach = smoothstep(-2600, -1900, z) * (1 - smoothstep(1500, 2100, z));
  h = h * (1 - inRiverReach * 0.92 * gauss(riverDist, 0, 0, 0, 85)) + 2.5 * inRiverReach * gauss(riverDist, 0, 0, 0, 85);
  // Off the island the seabed falls away.
  const sea = smoothstep(WORLD.islandRadius * 0.98, WORLD.islandRadius * 1.25, r);
  h = h * (1 - sea) + (-26) * sea;
  // The airfield plateau: blend to a dead-flat strip around the runway.
  const dxField = Math.max(0, Math.abs(x - AIRFIELD.centreX) - (AIRFIELD.width / 2 + 26));
  const dzField = Math.max(0, Math.max(AIRFIELD.farEndZ - 60 - z, z - (AIRFIELD.thresholdZ + 60)));
  const fieldDist = Math.hypot(dxField, dzField);
  const flat = 1 - smoothstep(0, 190, fieldDist);
  h = h * (1 - flat) + AIRFIELD.elevation * flat;
  return h;
}

// True when a point sits on the runway strip itself.
export function onRunway(x, z) {
  return Math.abs(x - AIRFIELD.centreX) <= AIRFIELD.width / 2 &&
    z >= AIRFIELD.farEndZ && z <= AIRFIELD.thresholdZ;
}

const SNOW_LINE = 480;

function colourFor(h, slope, out) {
  // Palette in one coastal style: pale sand, two greens, warm rock, snow.
  if (h < 3.5) out.setHex(0xe6d29b);                    // beach sand
  else if (h < 26) out.setHex(0x77a95c);                // shore grass
  else if (h < 120) out.setHex(0x4d8148);               // meadow green
  else if (h < 210) out.setHex(0x3c6b3e);               // forest green
  else if (h < SNOW_LINE) out.setHex(0x8a7f72);         // warm rock
  else out.setHex(0xf4f7fa);                            // snow caps
  if (slope > 0.55 && h >= 26 && h < SNOW_LINE) out.setHex(0x8a7f72); // steep = rock
  if (h < 0.5) out.setHex(0xd9c491);                            // wet sand at the waterline
  return out;
}

export function buildTerrain(scene) {
  const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, WORLD.segments, WORLD.segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const c2 = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const e = 14;
    const slope = Math.min(1, (Math.abs(heightAt(x + e, z) - h) + Math.abs(heightAt(x, z + e) - h)) / (2 * e) * 2.4);
    colourFor(h, slope, c);
    // Gentle variation so flat colour never looks printed.
    c2.copy(c).offsetHSL(0, 0, (Math.sin(x * 0.11) * Math.cos(z * 0.13) + 0.6 * Math.sin(x * 0.031 + 2.1) * Math.sin(z * 0.043 + 0.7)) * 0.035);
    colours[i * 3] = c2.r; colours[i * 3 + 1] = c2.g; colours[i * 3 + 2] = c2.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

export function buildOcean(scene) {
  // A canvas ripple texture gives the water its late-afternoon sparkle.
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#1d6f8e';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, l = 4 + Math.random() * 14;
    g.strokeStyle = `rgba(255,255,255,${0.03 + Math.random() * 0.08})`;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y); g.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(90, 90);
  const mat = new THREE.MeshPhongMaterial({
    color: 0x2a7d9f, shininess: 55, specular: 0xbb995f,
    map: tex, transparent: true, opacity: 0.96,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.size * 2.6, WORLD.size * 2.6), mat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = WORLD.seaLevel;
  scene.add(sea);
  return { sea, tex };
}

export function buildSky(scene) {
  // Gradient dome: deep blue up top melting into a warm horizon.
  const geo = new THREE.SphereGeometry(9000, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(SKY.topColor) },
      mid: { value: new THREE.Color(SKY.midColor) },
      horizon: { value: new THREE.Color(SKY.horizonColor) },
      sunDir: { value: new THREE.Vector3(...SKY.sunDirection).normalize() },
      sunTint: { value: new THREE.Color(SKY.sunColor) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 top; uniform vec3 mid; uniform vec3 horizon;
      uniform vec3 sunDir; uniform vec3 sunTint;
      void main() {
        float h = clamp(vDir.y, -0.08, 1.0);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.22, h));
        col = mix(col, top, smoothstep(0.18, 0.65, h));
        float sun = pow(max(dot(normalize(vDir), sunDir), 0.0), 90.0);
        float glow = pow(max(dot(normalize(vDir), sunDir), 0.0), 6.0);
        col += sunTint * (sun * 0.9 + glow * 0.22);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const dome = new THREE.Mesh(geo, mat);
  scene.add(dome);

  scene.fog = new THREE.FogExp2(SKY.fogColor, SKY.fogDensity);

  const sun = new THREE.DirectionalLight(SKY.sunColor, 2.6);
  sun.position.set(SKY.sunDirection[0] * 6000, SKY.sunDirection[1] * 6000, SKY.sunDirection[2] * 6000);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -260; sun.shadow.camera.right = 260;
  sun.shadow.camera.top = 260; sun.shadow.camera.bottom = -260;
  sun.shadow.camera.far = 14000;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  scene.add(sun.target);
  const hemi = new THREE.HemisphereLight(0xbdd8f2, 0x77684a, 0.85);
  scene.add(hemi);
  return { sun };
}

export function buildClouds(scene, rng) {
  // Soft billboard puffs scattered high over the island.
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 128;
  const g = cv.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const x = 40 + Math.random() * 176, y = 44 + Math.random() * 44, r = 16 + Math.random() * 30;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,252,248,0.55)');
    grad.addColorStop(1, 'rgba(255,252,248,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 128);
  }
  const tex = new THREE.CanvasTexture(cv);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.55 });
  const group = new THREE.Group();
  for (let i = 0; i < 34; i++) {
    const s = new THREE.Sprite(mat);
    const a = rng() * Math.PI * 2, r = 600 + rng() * 3400;
    s.position.set(Math.cos(a) * r, 480 + rng() * 420, Math.sin(a) * r);
    const w = 380 + rng() * 460;
    s.scale.set(w, w * 0.42, 1);
    group.add(s);
  }
  scene.add(group);
  return group;
}
