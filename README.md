![make.fun — Best Physics Sandbox Game](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)
![Rank — make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/sayaaku12/makefun-rocketworks-game/rank.svg)
![Reward — make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/sayaaku12/makefun-rocketworks-game/reward.svg)

[Best Physics Sandbox Game bounty on make.fun](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

# ROCKETWORKS — Build, Launch, Land

A 2D physics sandbox game. Assemble a rocket (or a rover, a tower, a pile of crates — anything) from parts on the launch pad, light the engine, and try to reach your mission altitude and bring the capsule back down softly on a landing pad. Everything is simulated by a small deterministic physics engine written for this game: gravity, thrust, drag, collisions, and joints between parts that snap when you push them too hard.

Bounty: https://make.fun/bounty/best-physics-sandbox-game-20261129-0300

## How to play

1. **Build** — click a part in the toolbar (or press 1–9), then click near the rocket to place it. Parts snap to a grid and bolt themselves to neighbours. Press **E** and click a part to erase it.
2. **Launch** — press **Space** (or the LAUNCH button).
3. **Fly** — hold **W** for throttle, **A / D** to steer, **X** to stage (jettison the lower stage), **P** to deploy the parachute.
4. **Land** — touch down gently on a pad. Too fast and the craft breaks apart.
5. **Reset** — press **R** to rebuild. Press **M** to cycle missions, **Esc** to pause.

## Controls

| Key | Action |
| --- | ------ |
| 1–9 | Pick a part (Capsule, Tank, Engine, Fin, Wheel, Strut, Chute, Ball, Crate) |
| Mouse | Place / erase parts |
| Space | Launch |
| W / ↑ | Throttle |
| A / D / ← / → | Steer |
| X | Stage separation |
| P | Deploy parachute |
| R | Reset / rebuild |
| M | Next mission |
| Esc | Pause |

## Missions

Five challenges, from **First Hop** (150 m, land on Pad A) to **Summit Run** (1,000 m, land on Pad D, 1,350 m east). The HUD tracks altitude, speed, distance, fuel, stage and mission progress live.

## Physics notes

- Fixed timestep (1/60 s) with a seeded RNG, so the same seed always plays the same way. `?shot=<name>&seed=<n>` renders fixed scenes for screenshots.
- Bodies are circles with mass; joints are distance constraints solved by position-based iteration, with a break strain — overload a joint and it snaps.
- Thrust is a force spread over the whole connected craft (mass matters: a heavy stack needs more engine or more fuel). Drag is quadratic; an open parachute brakes the whole assembly bolted to the capsule.
- Terrain is seeded rolling hills with flat launch and landing pads.
- Sound is synthesised with WebAudio (engine rumble, staging clunk, explosion, landing thud, success chime). No audio files.

## Files

- `game/index.html` + `game/style.css` — page and styling
- `game/src/main.js` — game glue: state machine, loop, camera, flight rules
- `game/src/physics.js` — the physics engine (bodies, joints, collisions)
- `game/src/parts.js` — part catalog and rocket assembly
- `game/src/world.js` — terrain and landing pads
- `game/src/levels.js` — missions
- `game/src/render.js` — all canvas drawing (world, parts, HUD, toolbar)
- `game/src/particles.js` — smoke, fire, explosion, confetti
- `game/src/audio.js` — synthesised WebAudio sounds
- `game/src/input.js` — mouse and keyboard
- `game/src/rng.js` — seeded RNG
- `game/src/shots.js` — deterministic staged scenes (`?shot=`)
- `main.ts` — entrypoint: copies `game/` + `screenshots/` to the output dir and writes `dossier.json` via `vendor/makefun-game.ts`
- `serve.mjs` — tiny local static server for play-testing (`node serve.mjs`)
- `shot.mjs` — headless-Chromium screenshot runner

Play it offline: serve `game/` with any static server and open `index.html`.
No network requests, no external files.

## Run it

```sh
node serve.mjs
```

Then open <http://localhost:8080/game/> in a browser.

## Screenshots

![Gameplay](screenshots/1-play.jpg)
![Title screen](screenshots/2-title.jpg)
![Crash](screenshots/3-crash.jpg)
![Landing](screenshots/4-landing.jpg)

## License

MIT — see [LICENSE](LICENSE).

---

Entry for the [Best Physics Sandbox Game bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300) on [make.fun](https://make.fun).
