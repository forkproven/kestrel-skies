# Kestrel Skies — Island Circuit

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/forkproven/kestrel-skies/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/forkproven/kestrel-skies/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

An original 3D flight game for the make.fun
[“Make the best flight game”](https://make.fun/bounty/best-flight-game-20261126-0057)
bounty. One island, one Kestrel K-1 tourer, eight rings in the sky: take off
north from the island strip, thread every ring — over the west hills, through
the mountain pass, along the coast past the harbour town — then come home and
land on the runway. Fuel, airframe integrity and your sink rate all matter;
grease the touchdown for the bonus.

The game runs in a desktop browser from static files with no network request,
and is played with keyboard and mouse. It has a chase camera and a cockpit
seat with a live six-gauge instrument panel, a full HUD (altitude, speed,
heading, vertical speed, compass ribbon), synthesised engine/wind/ring audio,
and a scored debrief at the end of every sortie.

## Play it

```sh
node serve.ts            # then open http://localhost:8080 in desktop Chrome
```

Controls: **W/S** pitch, **A/D** bank, **Q/E** rudder, mouse steers,
**Shift/V** or the wheel for throttle, **Space** brake, **C** camera,
**P** pause, **R** restart.

## Layout

- `main.ts` — the hand-in program (Node 22, standard library only): copies
  `game/` and `screenshots/` to the output directory and writes
  `dossier.json` with the vendored make.fun library.
- `game/` — the playable game as static files. `game/index.html` opens and
  plays; `game/src/` holds the game's own modules, one job each:
  `config.js` (tuning), `terrain.js` (the island), `scenery.js` (airfield,
  town, lighthouse, forest), `aircraft.js` (the Kestrel K-1), `cockpit.js`
  (the instrument panel), `flight.js` (the flight model), `rings.js` (the
  target-ring circuit), `mission.js` (the sortie and its score), `hud.js`,
  `camera.js`, `input.js`, `audio.js` (synthesised sound), `shots.js`
  (deterministic screenshot scenes), `main.js` (orchestration).
  three.js is vendored at `game/vendor/three.module.min.js`.
- `screenshots/` — four real renders of the game: the cover (chase view on
  the harbour-town leg, next ring ahead), the cockpit on final approach, the
  north-peaks gate, and the homecoming debrief.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

## License

MIT — see `LICENSE`.
