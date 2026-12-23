# Starlight Kart Racer

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/nguyenphuongtrinh38370-hash/starlight-kart-racer/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/nguyenphuongtrinh38370-hash/starlight-kart-racer/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

An original top-down kart racer for the [make.fun "Make the best kart racer game" bounty](https://make.fun/bounty/best-kart-racer-game-20261222-1600).

Four karts line up on the starting grid under the stars — you are RUBY, racing
AZURE, JADE and AMBER over three laps of a winding circuit. Grab the purple
`?` boxes for a rocket Boost, an invincible Star, or a Slick to drop behind
you. Grass slows you down, karts bump and spin each other out, and the first
kart across the checkered line after lap 3 takes the trophy.

## How to play

Open `game/index.html` in a desktop browser (Chrome recommended), or serve
the folder with `node serve.ts` and open http://localhost:8080. No network,
no install, no external assets — all art is drawn on canvas, all sound is
synthesized with WebAudio.

- **Drive** — ↑ ↓ ← → or W A S D (mouse click also uses an item)
- **Use item** — Space: Boost 🚀, Star ⭐ (invincible, spins rivals out on contact), Slick 🛢️ (drops oil behind you)
- **Pickup boxes** — drive through a purple `?` box; it respawns after 5 seconds
- **Laps** — 3 laps; the HUD shows LAP, position (1st–4th), race time, best lap, speed and a live minimap
- **Off-road** — grass caps your speed, so stay on the asphalt
- **Pause** — P · **Mute** — M · **Restart** — R · **Start / race again** — Enter

## Files

- `game/index.html` — the page: canvas stage, HUD, menu and results screens
- `game/style.css` — night-race styling for the HUD and overlays
- `game/src/main.js` — boot, game loop, track rendering, HUD, countdown, results
- `game/src/config.js` — race tuning, track control points, racers, item boxes
- `game/src/track.js` — closed Catmull-Rom spline, lap/position progress math
- `game/src/kart.js` — player physics, AI drivers (with rubber-banding), collisions
- `game/src/items.js` — pickup boxes and oil slicks
- `game/src/audio.js` — synthesized engine, pickup, boost, spin and win sounds
- `main.ts` — the hand-in: copies `game/` and `screenshots/` to `/output`
  and writes `/output/dossier.json` with the vendored make.fun library
- `vendor/makefun-game.ts` — the kit's library, unchanged
