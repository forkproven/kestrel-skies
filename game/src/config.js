// config.js — every tuning constant for Kestrel Skies in one place.
// World units are metres and seconds. North is -Z, east is +X, up is +Y.

export const WORLD = {
  size: 6400,            // terrain plane spans this many metres
  segments: 220,         // terrain mesh resolution per side
  seaLevel: 0,
  islandRadius: 2900,    // beyond this the ground sinks under the sea
};

export const AIRFIELD = {
  // The runway sits on a flattened plateau in the island's south-centre.
  centreX: 0,
  thresholdZ: 950,       // south end, where a landing approach begins
  farEndZ: 100,          // north end
  width: 34,
  elevation: 12,         // plateau height the terrain blends to
  headingDeg: 0,         // take off and land toward the north (-Z)
  startZ: 880,           // where the plane begins its take-off roll
};

export const PLANE = {
  maxThrustSpeed: 92,    // m/s at full throttle, level
  idleSpeed: 0,
  accel: 14,             // m/s^2 of thrust authority at low speed
  dragK: 0.0016,         // quadratic drag coefficient
  stallSpeed: 24,        // below this, lift fades and the nose drops
  rotateSpeed: 27,       // speed where a gentle pull lifts the nose wheel
  pitchRate: 0.85,       // rad/s at full stick
  rollRate: 1.9,         // rad/s at full stick
  yawRate: 0.35,         // rudder authority
  maxBankTurn: 0.55,     // rad/s of heading change at full bank, cruise speed
  gearHeight: 1.55,      // fuselage origin height above ground on its wheels
  groundPitchLimit: 0.06,
  crashSink: -9.5,       // m/s vertical speed that counts as a crash on contact
  hardSink: -5.5,        // m/s that counts as a hard landing (damage)
  fuelStart: 100,
  fuelBurn: 0.55,        // units per second at full throttle
};

export const MISSION = {
  ringRadius: 15,
  ringScore: 1000,
  ringTimeBonus: 250,    // per ring, scaled by how fast the circuit is flown
  landingBonus: 1500,
  softLandingBonus: 750, // extra for touching down under 2.5 m/s sink
  fuelBonusPerUnit: 12,
};

// The circuit: take off north, climb over the island, thread the mountain
// pass, dive along the east coast over the harbour town, then a low gate
// south of the field lines the plane up for landing.
export const RINGS = [
  { pos: [0, 190, -120], label: 'Climb out' },
  { pos: [-460, 545, -720], label: 'West hills' },
  { pos: [-1050, 520, -1650], label: 'Mountain pass' },
  { pos: [120, 560, -2150], label: 'North peaks' },
  { pos: [1100, 545, -1500], label: 'East ridge' },
  { pos: [1230, 215, -280], label: 'Harbour town' },
  { pos: [660, 100, 520], label: 'River mouth' },
  { pos: [0, 78, 1290], label: 'Final gate' },
];

export const SKY = {
  topColor: 0x2f66ad,
  midColor: 0x9fc3e8,
  horizonColor: 0xffc98a,
  sunColor: 0xffe3b3,
  sunDirection: [-0.85, 0.26, 0.42], // low in the west-south-west: long shadows
  fogColor: 0xf0bd8a,
  fogDensity: 0.00024,
};
