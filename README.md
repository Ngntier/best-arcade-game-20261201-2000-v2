# FLIPLINE — a gravity-flip tunnel runner

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/Ngntier/best-arcade-game-20261201-2000-v2/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/Ngntier/best-arcade-game-20261201-2000-v2/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

A one-button arcade game for the make.fun best-arcade-game bounty. You are a comet
orb riding the floor or the ceiling of a neon tunnel that never stops scrolling.
One rule, learned in ten seconds: **SPACE or CLICK flips gravity.** Stay on a
surface, cross the gaps, dodge the magenta spikes, and grab the orbs.

- **Gold orbs** are worth 10 points; each orb in a row raises your multiplier
  (up to x5). **Pink risk orbs** are worth 50 and sit where it hurts: over gaps
  and beside spikes.
- **Near-miss bonus:** flip just before a spike and earn +25 CLOSE! points.
- **Waves:** every 18 seconds the tunnel speeds up and the hazards pack closer,
  up to wave 10.
- **Lives:** 3. A lost life costs your combo and respawns you with 2 seconds of
  mercy. Every death names its cause on the game-over screen — fell through a
  gap, or the spikes got you.
- **Controls:** SPACE / ↑ / W / click flips gravity, P pauses, R or SPACE restarts
  instantly. The title screen runs a live autopilot demo behind the panel.
- **Sound:** all bleeps are synthesized with WebAudio; no audio files, no assets
  of any kind — the whole game is canvas and code, and it loads zero network
  requests.

## Layout

```
game/
  index.html        the page: one canvas, one module script
  src/
    config.js       every tuning number and colour
    random.js       seeded RNG (repeatable screenshots)
    input.js        keyboard + pointer, one-shot action flags
    world.js        the rules: runner physics, tunnel, score, lives, waves
    render.js       drawing only: tunnel, runner, HUD, panels
    shots.js        screenshot scenes + the autopilot that plays them
    sound.js        synthesized WebAudio bleeps
    main.js         boot and the fixed-step loop
main.ts             hands the game in: copies game/ + screenshots/, writes dossier.json
serve.ts            local static server for play-testing
```

## Play it

```
node serve.ts          # then open http://localhost:8080
```

## Screenshots

`?shot=start|play|end&seed=N` stages a scene from the real simulation for a
repeatable capture; `shots.json` lists the four used for this entry.
