# makefun-lantern-skies

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/AridropVip/makefun-lantern-skies/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/AridropVip/makefun-lantern-skies/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Lantern Skies — The Dusk Mail Run.** A complete original flight game that
runs from static files in a desktop browser, keyboard and mouse, with no
network request. At dusk over a nine-island archipelago, pilot a twin-float
mail plane through twelve glowing lantern rings — harbour gate, gull rock,
the high sable shoulder, lantern cay, the widow climb — then land on the lit
strip at Aurora Field before the fuel and the light run out. Chase and
cockpit views, lit brass instruments, a route minimap, wind gusts, stall
behaviour, graded ring crossings with combos, synthesised engine and chime
sound, and a landing grade with fuel and time bonuses.

## Play

```sh
node serve.ts          # then open http://localhost:8080
```

Or open `game/index.html` through any static file server.

| Control | Action |
| --- | --- |
| Enter / click | Take off, fly again |
| W / S or ↑ / ↓ | Pitch (push / pull) |
| A / D or ← / → | Bank and turn |
| Mouse move | Steer (pitch and bank) |
| Shift / Ctrl (or E / Q, wheel) | Throttle up / down |
| Space | Brake |
| C | Cockpit / chase view |
| P | Pause |
| M | Sound on / off |
| H | Help |
| R | Restart the run |

Centre each ring for a PERFECT, keep the combo alive, mind the stall below
about 47 knots, and flare gently onto the runway. The floats will also put
you down on harbour water — but only Aurora Field finishes the mail run.

## Build and verify

```sh
node tools/make-shots.mjs       # regenerate the 1280x480 screenshots
node tools/autopilot-test.mjs   # headless autopilot flies the whole run
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` with the vendored make.fun
library in `vendor/makefun-game.ts`. Two runs write identical bytes.

## Layout

- `game/` — the playable game: `index.html` plus ES modules in `game/src/`
  (`world.js` terrain, physics and mission; `render.js` the perspective
  painter shared by browser and screenshots; `main.js` input and loop;
  `audio.js` synthesised sound; `font.js` bitmap lettering; `shots.js`
  staged screenshot poses)
- `screenshots/` — four 1280×480 renders of the game's own code
- `tools/` — deterministic screenshot renderer and autopilot play-test
- `vendor/makefun-game.ts` — the make.fun game library, copied from the kit

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
