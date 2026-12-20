# best-flight-game-20261220-1200

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/akbarrrputraa/best-flight-game-20261220-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/akbarrrputraa/best-flight-game-20261220-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Emberwing Ridge Rescue** — a dawn flight game over a seeded mountain valley. Fly the Emberwing K-7 on three sorties: thread 8 ember rings along the ridge with streak bonuses, drop parachute supply crates to five smoke-beacon rescue crews, or grease a slow, flat, centred landing on runway 09. Throttle/stall energy physics, banked turns, flaps and gear, fuel and hull management, ridge thermals and gusty dawn wind, chase/cockpit/wing cameras, full flight instruments (compass, speed and altitude tapes, attitude ball, engine gauges, minimap), synthesised engine and wind audio, and a scored debrief after every sortie.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 — press 1/2/3 to pick a sortie, Enter to take off.
# Hand-in check: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Controls: W/S throttle, arrow keys (or mouse drag) pitch and bank, A/D rudder, F flaps, G gear, B drop crate, C camera, P pause, M mute, R restart.

The game is plain static files under `game/` with no build step and no network request; every sound is synthesised and every ridge, pine and rooftop is drawn from a seeded heightfield in code.

---

<sub>Entered on [make.fun](https://make.fun/?ref=zm2jvf0q&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
