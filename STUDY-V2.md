# STUDY — Kestrel Skies v2 realism pass

## 1. The competition field (bounty Feed / dev leaders)

The bounty page (make.fun/bounty/best-flight-game-20261126-0057) was fetched
from this session on 2026-11-26. Its text layer carries the brief, escrow and
rules only: the Feed is a JS app and the round is blind ("no one's rank or
score shows here until the results are published"), so **rival contact sheets
are not reachable from this session** — no live browser is available to a
subagent. What the page does confirm: 6,998 submissions in 48 hours, i.e. the
field is enormous and mostly low-effort; the four fixed house games (the kit
starter is house game #2 — a plain 2D canvas dodge-and-collect game) are the
calibration anchors. A complete, genuinely 3D flight game with photographic
screenshot composition should clear the bulk of the field on criterion 1
alone; the fight is against the minority of real 3D entries, won on criteria
3–4 (feel/polish, look/originality) — hence this pass concentrates on light,
texture and composition rather than more features.

## 2. Proven open-source technique (read, not copied)

- **birdybird** (pmmathias, three.js discourse showcase): custom terrain
  shader blending **6 layers by height + slope**; ocean built on three.js's
  Water class specifically for the **sun glint path**; instanced procedural
  forest in the thousands. → Adopted: height/slope colour blending with
  smooth (not banded) mixes; water whose main job is a sun specular path;
  denser instanced forest with per-instance colour variation.
- **DRIFTWING** (KyleBuildsAI, golden-hour glider, full prompt published):
  gradient sky dome **with a sun disc**, fog colour matched to the sky,
  water with **sun glint streak + foam band at shorelines**, soft instanced
  cloud puffs, biomes blended as vertex colours, landmarks (lighthouse)
  scattered for orientation. → Adopted: sun disc in the sky shader, foam
  band + shallows in the water, warmer matched fog.
- **threejs-landscape skill** (MengTo): "Colour by what the ground is doing,
  not by a texture" — slope → rock, low/moist → lush green, sand by the
  waterline, and **a low-frequency noise over everything so colour never
  bands**; domain-warped noise reads as erosion. → Adopted: smoothstep
  palette mixing driven by height, slope and a moisture term, jittered by
  two noise octaves so no band edge is a clean line.
- **Terrain texture practice** (three.js community): at grazing camera
  angles a ground texture needs **anisotropic filtering** or it greys out;
  a single world-space texture (fields, roads) multiplied over vertex
  colour reads as farmland from altitude. → Adopted: one 2048px world
  canvas (grain + field patchwork + two roads) as the terrain `map`,
  anisotropy 8.

## 3. What makes a flight screenshot read as "real"

- **Golden-hour key light**: low sun, warm colour, long shadows from a
  shadow camera that follows the plane; ACES tone mapping.
- **Aerial perspective**: exponential fog tinted with the horizon colour so
  far ridges go blue-peach and separate from near ground.
- **Textured ground at screenshot altitude**: vertex colour alone reads as
  plastic; per-pixel grain + field patchwork + shoreline foam sell scale.
- **Composition**: aircraft off-centre, a ring/runway/approach-light line
  drawing the eye forward, horizon in the upper third, terrain recognisable
  (coast, river, town) rather than generic green.
- **Aircraft that looks built**: blurred prop disc at power (a frozen
  two-blade cross reads as "parked model"), glass canopy with frames,
  registration on the fin, nav lights, exhaust, pitot, antenna wire.
- **Cockpit that looks flown**: bigger panel, screws and labels, a GPS
  moving-map screen, glareshield compass, throttle lever — and no giant
  featureless wing slab filling the top of the frame (the wing is above
  the pilot's eye line in a real high-wing tourer at approach attitude).

## 4. Adopted into v2 (and where)

| Technique | File |
|---|---|
| Smooth height/slope/moisture palette, noise-jittered bands, vegetation mosaic | terrain.js `colourFor` |
| World canvas: grain, field patchwork, roads; anisotropy | terrain.js `buildWorldTexture` |
| Water shader: fresnel sky reflection, sun glint path, turquoise shallows, animated foam from a packed height texture | terrain.js `buildOcean` + `buildHeightTexture` |
| Sky sun disc + warm scatter band + dither | terrain.js `buildSky` |
| Softer deterministic cloud puffs, layered distances | terrain.js `buildClouds` |
| PAPI + threshold/end lights + approach light line; church, boats, rocks; forest 900→1500 with instance colours | scenery.js |
| Prop blur disc, fin registration, canopy frames, exhaust, pitot, antenna + wire, beacon, hinge lines | aircraft.js (+ flight.js `syncPlane` drives the blur) |
| Panel texture (brushed metal, screws, labels), GPS moving map, glareshield compass, throttle quadrant, larger panel | cockpit.js (+ main.js passes GPS state) |
| Wing panels hidden from the seat; recomposed shot poses | aircraft.js / shots.js |
