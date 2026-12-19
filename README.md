# SALTLINE — The Last Air Courier

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/xsrazy/makefun-saltline/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/xsrazy/makefun-saltline/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

One mustard-yellow utility plane, one fictional mountain island, three
contracts before dark. SALTLINE is a raw WebGL2 flight game with a Canvas
HUD, an energy flight model (stall, flaps, bank load factor, fuel burn,
landing classification), chase and cockpit cameras with a six-instrument
analog panel, and procedural WebAudio engine, wind and stall-warning sound.
No libraries, no network requests: the whole game is static files in `game/`.

## The contracts

1. **Medicine Run** - fly east through both amber gates so the village watch
   can see you coming, then land at Kala Beach Strip. Rough banks and hard
   landings break the medicine vials in the cargo pod.
2. **Valley Survey** - thread six survey rings through the mountain valley
   in order. Quality is scored on centring, alignment and holding a steady
   survey speed, with a crosswind blowing down the valley.
3. **The Last Light** - land at the Cape Meridian lighthouse strip, stop in
   the marked zone to take the injured keeper aboard, then fly him home into
   the dusk. With a passenger the plane stalls 8% sooner and climbs 12%
   slower.

Every contract is won by a safe landing at the right strip and scored out of
10,000 (objective, landing, precision, aircraft condition, fuel, time) with
an S/A/B/C grade. Running the tank dry turns the last leg into an emergency
glide, not an instant failure.

## Controls

| Key | Action |
| --- | --- |
| W / S or Up / Down | Pitch (S pulls the nose up, like a stick) |
| A / D or Left / Right | Bank |
| Q / E | Rudder |
| Shift / Ctrl (or + / -) | Throttle up / down |
| F | Flaps |
| B | Wheel brake |
| C | Chase / cockpit camera |
| Mouse drag | Look around |
| P | Pause |
| R | Restart contract |
| 1 / 2 / 3, Enter | Choose and start a contract |
| M | Mute |

Rotate at about 56 kt. Stall is 49 kt clean, 41 kt with flaps, and rises
with bank angle, so steep turns at low speed will drop a wing.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Requires Node 22+ for the local server and a desktop Chrome with WebGL2 for
the game. Deterministic screenshot scenes live at `?shot=cover`,
`?shot=cockpit`, `?shot=survey` and `?shot=rescue`.

## Layout

- `game/index.html` plus `game/src/` - one ES module per job: config, rng,
  terrain, world, plane, physics, missions, render, shaders, hud, audio,
  input, camera, shots, main.
- `main.ts` - copies `game/` and `screenshots/` to the output directory and
  writes `dossier.json` via the vendored make.fun library.
- `screenshots/` - four renders of the game (cover first).

<sub>Entered on [make.fun](https://make.fun/?ref=vt8phga2&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
