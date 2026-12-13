# Emberfall Tactics

A complete turn-based tactics game in plain static files — no build step,
no network, no libraries. Open `game/index.html` in a desktop browser
(or run `node serve.ts` and visit http://localhost:8080).

Five heroes (Knight, Lancer, Archer, Pyromancer, Cleric), each with a
signature ability, fight three grid battlefields against an enemy AI that
plans its moves with the same damage forecast the player sees. Terrain
matters: pinewood gives cover and blocks sight, high ground adds damage,
forts heal, rivers block everyone but wraiths.

Controls: click to select / move / attack, hover for the exact damage
forecast, Tab cycles heroes, arrows + Enter aim, 1 uses the ability,
E ends the turn, H help, M mute.

Layout: `game/src/config.js` (classes, terrain, maps), `board.js`
(movement, line of sight, combat maths), `ai.js` (enemy planning),
`render.js` (all drawing), `audio.js` (synth sound), `rng.js` (seeded
dice), `main.js` (state and turn flow). `main.ts` hands the entry in.

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/taigedi123/emberfall-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/taigedi123/emberfall-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
