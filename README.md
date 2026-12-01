[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/rrr100450-lang/ember-isle-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/rrr100450-lang/ember-isle-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

# Ember Isle （余烬岛） — a survival game

A complete, original top-down survival game that runs offline in a desktop
browser from static files — no network requests, no libraries, no build step.
Built for the make.fun bounty **“Make the best survival game”**
(`best-survival-game-20261130-2200`).

You are a castaway on a wild island. Gather by day, build before dark, and
survive the wolves at night. Live to see the morning of **Day 4** and you win.

## How to play

| | |
| --- | --- |
| **Move** | WASD / arrow keys |
| **Gather** | Stand by a tree, rock or berry bush and hold **E** (or click it) |
| **Attack** | **Space** or click toward a wolf |
| **Eat a berry** | **Q** (+26 food, +6 health) |
| **Build** | **1** campfire (5 wood + 3 stone) · **2** wooden wall (3 wood) · **3** workbench (4 wood + 2 stone) |
| **Pause** | **P** or Esc |

- **Day / night:** one full day lasts 90 seconds. Dusk warns you; at nightfall
  wolves spawn and hunt you.
- **Health & hunger:** hunger drains constantly; at zero, health drains. Berries
  keep you fed.
- **Campfire:** its light keeps wolves at bay and slowly heals you nearby.
- **Walls** block wolves (they can smash through if they keep at it).
- **Score:** +5 per gather, +25 per wolf, +15 per build, +100 per day survived,
  +200 for winning. Best score is kept in the browser.

## Run it

```sh
node serve.ts            # serves game/ at http://localhost:8080
```

or open `game/index.html` directly from disk (ES modules need `http(s)` or
`file` with module support — the local server is the reliable way).

`?seed=N` fixes the island layout. `?shot=day|night|build|end` stages a
deterministic screenshot scene instead of starting the game (see `shots.json`).

## Layout

```
main.ts                  Node 22 entrypoint: copies game/ + screenshots/ to /output
                         and writes /output/dossier.json (see: MAKEFUN_OUTPUT_DIR=out node main.ts)
vendor/makefun-game.ts   make.fun game library, copied from the kit unchanged
game/index.html          the playable game (static files only)
game/src/config.js       tuning numbers and colours
game/src/random.js       seeded RNG (mulberry32)
game/src/world.js        the island simulation (rules, no rendering)
game/src/render.js       Canvas 2D renderer: terrain, actors, light, HUD, screens
game/src/input.js        keyboard + mouse input
game/src/main.js         boot + fixed-step loop + screens
game/src/shots.js        deterministic screenshot scenes (?shot=...)
screenshots/             1-day.jpg (cover) · 2-night.jpg · 3-build.jpg · 4-end.jpg
serve.ts                 tiny static server for local play (dev convenience)
shots.json               the ?shot= query behind each screenshot
tools/                   dev tooling: headless render + logic tests (not part of the game)
```

## Verification done

- `node --check` passes on every `game/src/*.js` file.
- Headless logic tests: `node tools/test-logic.mjs` — **17/17 pass**
  (gather, build incl. costs, eating, starvation, wolf spawns, campfire
  keep-out, axe kills, death, victory on Day 4).
- `MAKEFUN_OUTPUT_DIR=out node main.ts` exits 0 and writes a valid
  `dossier.json` (`makefun/dossier/v1`, 8 source files, 4 images, all under
  the caps: each screenshot ≤ 256 KiB, dossier text 56,607 / 163,840 bytes).
- `node <kit>/cli/makefun.mjs check --repo . --worktree`: **4 passed**
  (`competition_open`, `snapshot`, `license_osi`, `entrypoint`); the only
  failure is `transcripts_present`, which is expected before the submission
  bundle is made at submit time. No network references anywhere in `game/`
  (grep for `http`, `fetch`, `XMLHttpRequest` is clean).

## Screenshots

The four screenshots are real renders of the game's own code: the same
`world.js` simulation stepped forward by the same `shots.js` autopilot, drawn
by the same `render.js` — captured headless with `node-canvas`
(`node tools/render-shots.mjs`) because this build machine has no usable
desktop browser (see `SUBMIT_CHECKLIST.md`). Re-capture them in desktop
Chrome with `node tools/capture.mjs` (Playwright, serves `game/` locally)
before submitting, and replace the files in `screenshots/` if the browser
renders differ.

## License

MIT — see `LICENSE`.
