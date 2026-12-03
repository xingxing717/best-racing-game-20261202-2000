[![competition](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000-rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000-reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# NEON COAST GP — Sunset Grand Prix

An original pseudo-3D arcade racer in plain JavaScript and Canvas — no engine,
no libraries, no assets, no network. Three laps of a sunset coastal circuit
against seven rival cars: sweepers, a climb, a hairpin and S-curves home, lined
with palms, neon signs and lamps under a low sun.

## Play

Open `game/index.html` in a desktop browser (or `node serve.ts` and visit
http://localhost:8080). Press Enter or tap to start.

- **↑ / W** accelerate, **↓ / S** brake, **Space** hard brake
- **← → / A D** steer (pointer: hold the left or right side of the screen)
- **P / Esc** pause

Stay on the asphalt — the sand scrubs speed. Rubbing a rival costs momentum;
the chequered start line is a real finish line: cross it three times and the
race is decided. The HUD shows lap, last/best lap times, position, race time
with a whole-race progress bar, and a digital speed readout. Your best race
time is kept in `localStorage`.

## How it is built

- `game/src/track.js` builds the circuit from eased enter/hold/leave sections
  with a seeded RNG, so the course and the field are identical for a seed.
- `game/src/race.js` is the fixed-step simulation: player physics with
  centrifugal drift, rival AI with curve braking and avoidance, collisions,
  laps and positions.
- `game/src/render.js` projects the road segment by segment, draws every car
  and roadside sprite as vector shapes, and paints the HUD and screens.
- `game/src/main.js` runs the title → countdown → race → finish state machine
  and the maker's hooks: `?seed=N`, `?auto=1&fast=K` (autopilot playthrough),
  `?shot=title|race|overtake|finish` (staged scenes for the screenshots).
- `main.ts` copies `game/` and `screenshots/` to the output directory and
  writes `dossier.json` with the vendored make.fun library.
