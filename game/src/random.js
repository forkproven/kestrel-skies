// random.js — a tiny seeded random generator so the island, its town and its
// trees grow identically on every load (and in every screenshot).

export function makeRng(seed) {
  let state = seed >>> 0;
  if (state === 0) state = 0x9e3779b9;
  // mulberry32: small, fast, good enough for scattering scenery.
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngRange(rng, min, max) {
  return min + (max - min) * rng();
}

export function rngPick(rng, list) {
  return list[Math.floor(rng() * list.length) % list.length];
}
