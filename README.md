# HAMMERFALL — End 8, Down 6–7: Take Out Mara Vane's Shot Stone

[![bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/hackedbyexteam-debug/hammerfall-last-stone-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/hackedbyexteam-debug/hammerfall-last-stone-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

Entry for the make.fun bounty
[best-curling-game-20261228-2125](https://make.fun/c/best-curling-game-20261228-2125).

A top-down curling decider on a bright pebbled sheet: it is End 8, you trail
Mara Vane 6–7, her yellow stone sits on the button, and the hammer — the last
stone of the match — is yours. Take out her shot stone and your two reds count
for the win; draw for one to tie; miss and she takes the match.

## How to play

- **Mouse** aims, with a dotted line predicting the curl.
- **Hold and release** to throw: the power meter marks guard, draw and takeout weight.
- **Q / E** set the curl direction; rotation bends the stone as it slows.
- **Hold SPACE** while your stone runs to sweep: the brooms polish a bright path
  ahead of it, so it runs farther and straighter.
- **DRAW / GUARD / TAKEOUT** buttons (or keys 1/2/3) call the shot.
- **R** starts a full 8-end rematch against Mara, who draws, guards and takes
  out with a human-sized error. Hammer passes to the team that did not score.
- **M** mutes. Sound is WebAudio only: sliding granite, broom swish, stone clack.

Physics is real curling physics in miniature: sliding friction, curl that grows
as the stone slows, sweeping that cuts friction and straightens the line, and
near-elastic granite collisions, so takeouts, raises, freezes and guards all
emerge from the same rules. Only the closest team's stones in the house score.

## Layout

Static files under `game/` (no build step, no network): `index.html` plus ES
modules in `game/src/` — `state.js` (match and scoring), `physics.js` (friction,
curl, sweeping, collisions), `ai.js` (Mara's shot calls), `ice.js` (the sheet
from above), `stones.js` (granite, brooms, brush trail), `hud.js` (scoreboard),
`audio.js` (WebAudio arena), `main.js` (input and game loop).

Run `node serve.ts` and open http://localhost:8080 to play.
`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` hands the entry in.
