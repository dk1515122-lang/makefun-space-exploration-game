# makefun-space-exploration-game

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/dk1515122-lang/makefun-space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/dk1515122-lang/makefun-space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

STARLIGHT SURVEY — a complete space exploration game. Pilot the survey ship SS Wayfinder across an uncharted star system: thrust between worlds, scan what you find, mind your fuel, and bring the survey home.

## How to play

- **Thrust** with WASD or the arrow keys. The ship drifts — cutting the engines does not stop it.
- **Click** anywhere to set the autopilot; click a world to fly to it.
- **SPACE** (or the SCAN button) scans a world when you are close: each scan reveals a discovery — fuel algae, a thermal vent, a frozen archive, a singing anomaly — and writes it into the Survey Log.
- **E** docks at Harborlight Station to refuel and sell minerals.
- Fuel is the question every route has to answer: thrusting burns it, scans cost a little, rock strikes in the Shattered Belt cost more. Run dry far from home and the ship goes adrift.
- Chart all 8 surveyable worlds to complete the survey. Survey 5 worlds and the long-range scope picks up a ninth signal: The Hollow Choir, far spinward.
- Ranks at the end: S (Master Surveyor) down to C, by fuel left and sols taken.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. The game is plain static files under `game/` — no build step, no network requests, no external assets; all art is drawn in code and all sound is synthesized with WebAudio.

`main.ts` (Node 22) hands the game in: it copies `game/` and `screenshots/` to the output directory (`$MAKEFUN_OUTPUT_DIR`, or `/output` in the grader) and writes `dossier.json` there using the vendored library in `vendor/`.

## Files

- `game/index.html` — the page, HUD, survey log and screens
- `game/style.css` — the cockpit chrome
- `game/js/world.mjs` — the star map: worlds, discoveries, belt rocks
- `game/js/ship.mjs` — thrust, drift and autopilot physics
- `game/js/render.mjs` — everything drawn: starfield, planets, ship, minimap
- `game/js/game.mjs` — the rules: fuel, scanning, docking, winning, losing
- `game/js/ui.mjs` — HUD, log, banners and screens
- `game/js/audio.mjs` — synthesized sound effects
- `game/js/rng.mjs` — the seeded random generator behind the map

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
