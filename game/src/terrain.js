// terrain.js — the island of Kestrel Skies: one analytic height function
// shapes the mesh, the scenery placement and the ground collision, so what
// the pilot sees is exactly what the plane can touch. Colour is computed
// from what the ground is doing — height, slope, moisture — blended
// smoothly and jittered with noise so no band ever reads as printed, then
// multiplied by a world-space canvas of grain, fields and roads.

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

// Deterministic value noise: the same coordinates always give the same
// value, in the colour pass, the texture pass and every screenshot.
function hash2(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz; // 0..1
}
export function fbm(x, z, octaves) {
  let v = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    v += amp * vnoise(x * f, z * f);
    norm += amp; amp *= 0.5; f *= 2.03;
  }
  return v / norm; // 0..1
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

// The palette, one coastal style, mixed — never switched — by the blends.
const PAL = {
  wetSand: new THREE.Color(0xd9c491),
  sand: new THREE.Color(0xe8d49e),
  shoreGrass: new THREE.Color(0x7fae5f),
  meadow: new THREE.Color(0x579052),
  pasture: new THREE.Color(0x86a860),
  forestFloor: new THREE.Color(0x3f7040),
  deepForest: new THREE.Color(0x2f5c33),
  rock: new THREE.Color(0x8a7d6e),
  rockDark: new THREE.Color(0x6f6357),
  snow: new THREE.Color(0xf6f8fb),
};

function colourFor(x, z, h, slope, out) {
  // Moisture: low ground and the river banks stay lush; high dry slopes pale.
  const riverDist = Math.abs(x - riverCentreX(z));
  const moist = clamp(1.15 - h / 260, 0, 1) * 0.7 + gauss(riverDist, 0, 0, 0, 160) * 0.5;
  // Vegetation mosaic: broad patches of meadow, pasture and forest floor.
  const mosaic = fbm(x * 0.0016 + 7.3, z * 0.0016 - 2.1, 3);
  const detail = fbm(x * 0.017, z * 0.017, 3);

  out.copy(PAL.sand);
  out.lerp(PAL.shoreGrass, smoothstep(2.5, 9, h));
  // Green heartland: meadow ↔ pasture by mosaic, darkening into forest.
  const green = PAL.meadow.clone().lerp(PAL.pasture, smoothstep(0.35, 0.7, mosaic));
  green.lerp(PAL.forestFloor, smoothstep(90, 190, h));
  green.lerp(PAL.deepForest, smoothstep(150, 230, h) * smoothstep(0.45, 0.75, mosaic));
  green.offsetHSL(0.012 * (detail - 0.5), 0.03 * (moist - 0.5), 0.05 * (detail - 0.5));
  out.lerp(green, smoothstep(7, 22, h));
  // Rock takes over with height and with steepness, two tones by noise.
  const rock = PAL.rock.clone().lerp(PAL.rockDark, smoothstep(0.3, 0.75, detail));
  const rockiness = Math.max(smoothstep(195, 300, h), smoothstep(0.34, 0.62, slope));
  out.lerp(rock, rockiness * smoothstep(60, 160, h));
  // Snow above a noise-jittered line, kept off the steepest faces.
  const snowLine = SNOW_LINE + (detail - 0.5) * 90;
  out.lerp(PAL.snow, smoothstep(snowLine - 35, snowLine + 30, h) * (1 - smoothstep(0.62, 0.85, slope) * 0.7));
  // The waterline itself: wet sand, then the seabed fades to olive.
  out.lerp(PAL.wetSand, (1 - smoothstep(0.4, 2.2, h)) * smoothstep(-6, 0.2, h));
  if (h < -1) out.lerp(new THREE.Color(0x5d6b46), smoothstep(-1, -14, h) * 0.8);
  return out;
}

// One world-space canvas multiplied over the vertex colours: fine grain,
// a patchwork of farmed fields in the lowlands, and the island's roads.
function buildWorldTexture() {
  const S = 2048;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const px = (x) => (x / WORLD.size + 0.5) * S;
  g.fillStyle = '#f4f1ea';
  g.fillRect(0, 0, S, S);
  // Macro blotches: broad tan and olive washes so big areas never match.
  // (A local LCG, not Math.random: the island must paint identically
  // on every load.)
  let lcg = 123456789;
  const rnd = () => (lcg = (Math.imul(lcg, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 260; i++) {
    const x = rnd() * S, y = rnd() * S, r = 60 + rnd() * 260;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const tint = rnd() < 0.5 ? '206,186,130' : '128,150,96';
    grad.addColorStop(0, `rgba(${tint},${0.05 + rnd() * 0.06})`);
    grad.addColorStop(1, `rgba(${tint},0)`);
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Field patchwork: 150 m cells over the farmed lowlands, each tinted
  // like a different crop — wheat, pasture, fresh plough, fallow.
  const cell = 150;
  const tints = [
    'rgba(216,192,116,0.30)', 'rgba(150,178,102,0.26)', 'rgba(168,138,92,0.28)',
    'rgba(196,206,140,0.24)', 'rgba(128,160,88,0.26)', 'rgba(226,214,160,0.22)',
  ];
  for (let cx = -WORLD.size / 2; cx < WORLD.size / 2; cx += cell) {
    for (let cz = -WORLD.size / 2; cz < WORLD.size / 2; cz += cell) {
      const h = heightAt(cx + cell / 2, cz + cell / 2);
      if (h < 4 || h > 58) continue;
      const e = 20;
      const slope = Math.abs(heightAt(cx + cell / 2 + e, cz) - h) / e + Math.abs(heightAt(cx, cz + cell / 2 + e) - h) / e;
      if (slope > 0.22) continue;
      const n = hash2(Math.round(cx / cell), Math.round(cz / cell));
      if (n < 0.22) continue; // some cells stay plain grass
      g.fillStyle = tints[Math.floor(n * 61) % tints.length];
      g.fillRect(px(cx), px(cz), px(cx + cell) - px(cx), px(cz + cell) - px(cz));
    }
  }
  // Roads: soft-shouldered dark strokes along the island's routes.
  function road(points) {
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [w, style] of [[7, 'rgba(96,88,76,0.35)'], [3.4, 'rgba(74,68,60,0.6)']]) {
      g.strokeStyle = style; g.lineWidth = w;
      g.beginPath();
      points.forEach(([x, z], i) => { if (i === 0) g.moveTo(px(x), px(z)); else g.lineTo(px(x), px(z)); });
      g.stroke();
    }
  }
  road([[0, 720], [240, 380], [560, 60], [880, -110], [1150, -160]]);       // field → town
  road([[1150, -160], [1480, -420], [1780, -700], [1960, -950]]);          // town → lighthouse
  road([[0, 950], [180, 1180], [430, 900], [640, 560]]);                   // field → river mouth
  // Fine grain so no surface reads as flat colour up close: a small
  // noise field drawn over the whole map with overlay blending.
  const NS = 512;
  const ncv = document.createElement('canvas');
  ncv.width = ncv.height = NS;
  const ng = ncv.getContext('2d');
  const nimg = ng.createImageData(NS, NS);
  for (let j = 0; j < NS; j++) {
    for (let i = 0; i < NS; i++) {
      const v = 128 + (fbm(i * 0.11, j * 0.11, 2) - 0.5) * 84;
      const k = (j * NS + i) * 4;
      nimg.data[k] = nimg.data[k + 1] = nimg.data[k + 2] = v;
      nimg.data[k + 3] = 255;
    }
  }
  ng.putImageData(nimg, 0, 0);
  g.globalCompositeOperation = 'overlay';
  g.drawImage(ncv, 0, 0, S, S);
  g.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// The seabed height field, packed into two channels at centimetre
// precision, so the water shader knows exactly where the shore is.
export function buildHeightTexture() {
  const S = 512;
  const data = new Uint8Array(S * S * 4);
  for (let j = 0; j < S; j++) {
    for (let i = 0; i < S; i++) {
      const x = (i / (S - 1) - 0.5) * WORLD.size;
      const z = (j / (S - 1) - 0.5) * WORLD.size;
      const v = clamp((heightAt(x, z) + 40) / 640, 0, 1) * 65535;
      const k = (j * S + i) * 4;
      data[k] = Math.floor(v / 256);
      data[k + 1] = Math.floor(v % 256);
      data[k + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, S, S);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function buildTerrain(scene) {
  const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, WORLD.segments, WORLD.segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const e = 14;
    const slope = Math.min(1, (Math.abs(heightAt(x + e, z) - h) + Math.abs(heightAt(x, z + e) - h)) / (2 * e) * 2.4);
    colourFor(x, z, h, slope, c);
    colours[i * 3] = c.r; colours[i * 3 + 1] = c.g; colours[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, map: buildWorldTexture(), roughness: 0.97, metalness: 0.0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

export function buildOcean(scene) {
  // A shader sea: fresnel sky reflection, a sun glint path, turquoise
  // shallows and an animated foam edge where the seabed meets the light.
  const mat = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(...SKY.sunDirection).normalize() },
        uSunColor: { value: new THREE.Color(SKY.sunColor) },
        uDeep: { value: new THREE.Color(0x14486b) },
        uShallow: { value: new THREE.Color(0x3f9db4) },
        uSky: { value: new THREE.Color(SKY.midColor) },
        uHorizon: { value: new THREE.Color(SKY.horizonColor) },
        uHeights: { value: buildHeightTexture() },
        uWorldSize: { value: WORLD.size },
      },
    ]),
    vertexShader: `
      varying vec3 vWorld;
      #include <fog_pars_vertex>
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 vWorld;
      uniform float uTime;
      uniform vec3 uSunDir; uniform vec3 uSunColor;
      uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky; uniform vec3 uHorizon;
      uniform sampler2D uHeights; uniform float uWorldSize;
      #include <fog_pars_fragment>
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
                   mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      void main() {
        vec2 p = vWorld.xz;
        // Layered moving normals: two wave trains and a chop.
        float e = 0.55;
        float h0 = vnoise(p * 0.055 + uTime * 0.22) * 0.65 + vnoise(p * 0.16 - uTime * 0.31) * 0.35;
        float hx = vnoise((p + vec2(e, 0.0)) * 0.055 + uTime * 0.22) * 0.65 + vnoise((p + vec2(e, 0.0)) * 0.16 - uTime * 0.31) * 0.35;
        float hz = vnoise((p + vec2(0.0, e)) * 0.055 + uTime * 0.22) * 0.65 + vnoise((p + vec2(0.0, e)) * 0.16 - uTime * 0.31) * 0.35;
        vec3 N = normalize(vec3((h0 - hx) * 1.4, 1.0, (h0 - hz) * 1.4));
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(V, N), 0.0), 3.0);
        // Seabed depth from the packed height field.
        vec2 tuv = p / uWorldSize + 0.5;
        float seabed = -30.0;
        if (all(greaterThan(tuv, vec2(0.0))) && all(lessThan(tuv, vec2(1.0)))) {
          vec4 packed = texture2D(uHeights, tuv);
          seabed = (packed.r * 255.0 * 256.0 + packed.g * 255.0) / 65535.0 * 640.0 - 40.0;
        }
        float depth = clamp(-seabed, 0.0, 30.0);
        vec3 col = mix(uShallow, uDeep, smoothstep(0.5, 16.0, depth));
        col = mix(col, mix(uSky, uHorizon, 0.35), fres * 0.75);
        // The sun path: a tight glint stretched toward the viewer.
        vec3 H = normalize(V + uSunDir);
        float spec = pow(max(dot(N, H), 0.0), 340.0) * 1.6 + pow(max(dot(N, H), 0.0), 36.0) * 0.18;
        float sparkle = 0.75 + 0.5 * vnoise(p * 1.4 + uTime * 0.8);
        col += uSunColor * spec * sparkle;
        // Foam where the water is ankle-deep, breathing with the swell.
        float foamBand = 1.0 - smoothstep(0.0, 1.5, depth);
        float foamTex = vnoise(p * 0.9 + uTime * 0.35) * 0.6 + vnoise(p * 0.23 - uTime * 0.12) * 0.4;
        float foam = foamBand * smoothstep(0.42, 0.75, foamTex + 0.25 * sin(depth * 7.0 - uTime * 1.3));
        col = mix(col, vec3(0.97, 0.99, 1.0), foam * 0.85);
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }`,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.size * 2.6, WORLD.size * 2.6), mat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = WORLD.seaLevel;
  scene.add(sea);
  return { sea, mat };
}

export function buildSky(scene) {
  // Gradient dome: deep blue up top melting into a warm horizon, with a
  // real sun disc and a warm scatter band around its azimuth.
  const geo = new THREE.SphereGeometry(9000, 32, 20);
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
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.08, 1.0);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.22, h));
        col = mix(col, top, smoothstep(0.18, 0.65, h));
        float cosang = max(dot(d, sunDir), 0.0);
        // Warm scatter concentrated low and around the sun's azimuth.
        float az = pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(sunDir.x, 0.0, sunDir.z))), 0.0), 3.0);
        col += sunTint * az * (1.0 - smoothstep(0.0, 0.42, h)) * 0.16;
        col += sunTint * (pow(cosang, 6.0) * 0.22 + pow(cosang, 90.0) * 0.55);
        // The disc itself, with a soft rim.
        col += sunTint * smoothstep(0.9993, 0.99965, cosang) * 1.5;
        col += (hash(gl_FragCoord.xy) - 0.5) / 255.0; // dither against banding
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
  sun.shadow.camera.left = -320; sun.shadow.camera.right = 320;
  sun.shadow.camera.top = 320; sun.shadow.camera.bottom = -320;
  sun.shadow.camera.far = 14000;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  scene.add(sun.target);
  const hemi = new THREE.HemisphereLight(0xbdd8f2, 0x77684a, 0.85);
  scene.add(hemi);
  return { sun };
}

export function buildClouds(scene, rng) {
  // Soft billboard puffs scattered high over the island: many small
  // overlapping lobes with shaded bellies, drawn once from a seeded rng
  // so every load — and every screenshot — sees the same sky.
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 128;
  const g = cv.getContext('2d');
  for (let i = 0; i < 46; i++) {
    const x = 30 + rng() * 196, y = 40 + rng() * 42, r = 13 + rng() * 30;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,252,248,0.34)');
    grad.addColorStop(1, 'rgba(255,252,248,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 128);
  }
  // Shaded bellies: a soft grey gradient along the bottom of the puff.
  const belly = g.createLinearGradient(0, 62, 0, 128);
  belly.addColorStop(0, 'rgba(148,150,168,0)');
  belly.addColorStop(1, 'rgba(148,150,168,0.20)');
  g.fillStyle = belly;
  g.fillRect(0, 62, 256, 66);
  const tex = new THREE.CanvasTexture(cv);
  const group = new THREE.Group();
  const mats = [0.5, 0.38, 0.26].map((op) => new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, opacity: op,
  }));
  for (let i = 0; i < 40; i++) {
    const s = new THREE.Sprite(mats[i % 3]);
    const a = rng() * Math.PI * 2, r = 600 + rng() * 3400;
    s.position.set(Math.cos(a) * r, 480 + rng() * 420, Math.sin(a) * r);
    const w = 380 + rng() * 460;
    s.scale.set(w, w * 0.42, 1);
    group.add(s);
  }
  // A distant, fainter ring near the horizon for depth.
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Sprite(mats[2]);
    const a = (i / 14) * Math.PI * 2 + rng() * 0.3;
    s.position.set(Math.cos(a) * 7200, 620 + rng() * 380, Math.sin(a) * 7200);
    const w = 1500 + rng() * 900;
    s.scale.set(w, w * 0.3, 1);
    group.add(s);
  }
  scene.add(group);
  return group;
}
