# HAMMERFALL — Last Stone vs Mara Vane

[![bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/hackedbyexteam-debug/hammerfall-last-stone-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/hackedbyexteam-debug/hammerfall-last-stone-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**End 8. Down 6–7. Your hammer, one stone left, Mara "The Hammer" Vane
sitting shot stone. Take her out and roll to count two — or lose Sheet C.**

A complete curling duel in the browser: 8 ends, 16 stones an end, hammer
and last-stone advantage, free-guard rule, hog-line and back-line
removals, steals, blank ends and extra ends. The sheet is seen from
above — house, both teams' stones, brush trails, end, hammer and score
always on screen.

## How to play

- **Mouse** aims the line; the dotted preview shows the predicted rest.
- **Wheel / ↑ ↓** sets the weight — guard, draw, hit-and-roll, take-out, peel.
- **A / D** sets curl (in-turn / out-turn). Stones curl harder as they slow.
- **1–4** calls the shot: GUARD, DRAW, FREEZE, TAKE-OUT.
- **Space** delivers. Then **sweep**: hold the mouse and scrub, mash **S**,
  or hold the SWEEP button. Brushing cuts friction and straightens the
  line, so a swept draw carries farther and a swept hit holds its aim.
- **P** pause, **M** mute, speed toggle up to 3×.

## The ladder

Three skips, rising skill: Pip Alder (club night), Sana Iqbal (regional
champion), and Mara "The Hammer" Vane, ten years unbeaten. Every rival
searches real candidate shots — draws, guards, freezes, take-outs — on
the same stone physics you throw on, then plays the best line she can
see with human error scaled by her skill. She guards her counters, hits
your shot stone, and gets greedier when behind late. Win to unlock the
next skip; progress is saved locally.

## The ice

Stones slide, curl late, and collide elastically; guards bury counters,
freezes stick to rival stones, and sweeping visibly bends the outcome.
Granite clacks, broom swish, stone rumble and crowd swells are all
synthesised with WebAudio — no audio files, no network, no libraries.
The whole game is static files under `game/`; open `game/index.html`
or run `node serve.ts`.

## Source layout

- `game/src/config.js` — sheet geometry, teams, rivals, shot calls
- `game/src/physics.js` — sliding, curl, sweeping, collisions, scoring
- `game/src/ai.js` — the rival skip's shot search
- `game/src/render.js` — the sheet from above: ice, house, stones, sweepers
- `game/src/audio.js` — synthesised granite, brooms and crowd
- `game/src/main.js` — match flow, ends, hammer, input, commentary
- `main.ts` — hands `game/` and `screenshots/` in with a dossier
