# MEASUREMENTS — ROCKETWORKS (variant-b)

Measured 2026-11-29 ~11:00 WIB, headless Chromium (Playwright, cached
chromium-1148), 1280x720 viewport, `node shot.mjs` / `node playtest.mjs` /
`MAKEFUN_OUTPUT_DIR=outN node main.ts`.

## Entrypoint determinism (main.ts run twice)

- `MAKEFUN_OUTPUT_DIR=out1 node main.ts` and `out2` both exited 0.
- `diff -r out1 out2` → empty (no differences).
- dossier.json sha256, both runs:
  `40d17e7567de681c2873504d9b8769fb8f714fbad9ee4b6099ccbd1e250fd055`
- dossier.json: 488,880 bytes (cap 1.5 MiB). Keys: cover, images, schema, text.

## Screenshots (1280x720 JPEG q85, all ≤ 256 KiB)

| file | bytes | sha256 |
| --- | --- | --- |
| 1-play.jpg (cover) | 63,283 | 69f76a9e7c50a8c664f4221245237a4cd3e75ec2a486cc2f7be3aa13d268cd42 |
| 2-title.jpg | 89,360 | e3defbbba59beb663c702f6f87001ff05504a347b075b82d5af8aff7456862bf |
| 3-crash.jpg | 84,656 | 5723dd11089b337d7ef0abe92b312156f65e4f64ce61dec67c9688c294f4df05 |
| 4-landing.jpg | 79,411 | 7c801979e6aa87948a02866566c63e9e856ce08696ab92fde6a4f40c8c8b11aa |

- Determinism: every shot taken twice (`node shot.mjs <port> 2`) — all four
  files byte-identical across the two runs (same sha256, same byte size).
- `file` confirms all four are JPEG 1280x720. No page errors in any shot run.

## Game size

- `game/`: 63,408 bytes, 13 files (index.html, style.css, 11 JS modules).
- Source total: 1,588 lines across the 11 modules + HTML/CSS.
- `screenshots/`: 316,710 bytes total, 4 files.
- `vendor/makefun-game.ts`: copied unchanged, sha256
  `dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129`.

## No-network check

- `grep -rEn "https?://|fetch\(|eval\(|XMLHttpRequest|WebSocket|document\.cookie|serviceWorker|navigator\.sendBeacon" game/` → NO MATCHES.
- All scripts are local ES-module imports; no CDN, no external files.

## Play-test (interactive, real mouse + keyboard, `node playtest.mjs`)

Final run, no page errors (`page errors []`):

1. Load → title screen, 7 parts, 6 joints, fuel 240.
2. Click title → build mode; joints hold (6/6), nothing sags (physics frozen
   in build mode by design).
3. Key `2` + click → extra Tank placed, parts 8, fuel 360. Key `E` + click →
   erased, parts 7, fuel 240.
4. Space → launch; hold W 4 s → altitude 186 m, speed 78 m/s, joints 6/6.
5. Key `X` → staging: lower stage separates, joints 6→5, stage 1.
6. Burnout + coast → max altitude 986 m (mission "High Flyer" target 500 m
   reached), then falls.
7. Key `P` at 316 m falling → parachute opens, terminal descent ~14 m/s.
8. Final: **LANDED on PAD A** (landedPad 0), soft, speed 0 — mission complete
   conditions met. Key `R` → rebuild, back to build mode, 7 parts, fuel 240.

Earlier play-test runs caught and fixed real bugs (see NOTES below):
- Thrust was applied to the engine body alone, so the stack could not lift
  (maxAlt 28 m) — fixed by spreading thrust over the whole craft mass.
- Joints snapped in build mode (gravity settling) — physics now frozen until
  launch.
- Jettisoned stage debris hitting the ground triggered a false CRASH — only
  the capsule / stage-0 parts can now end a flight.
- The parachute braked only the capsule and tore its joint — it now brakes
  the whole assembly bolted to the capsule.
- Particles were drawn in world coordinates, so smoke/fire/confetti never
  appeared on screen — fixed by mapping through the camera transform.
  (Proved by emptying the particle list: screenshot hash was unchanged
  before the fix, and differs after it.)

## Known weaknesses

- On touchdown the stack's joints usually snap as the craft settles/tips,
  even on a soft landing (constraints 5→0 in the final play-test). The
  landing still registers and the banner shows, but the rocket rarely stays
  standing tall after landing.
- Landing on a hillside (not a pad) counts as landed but does not complete a
  mission; the player must steer onto a pad.
- Steering authority is modest: A/D tilts via engine torque only, so long
  cross-country flights to Pad D need early, sustained steering.
- No mobile/touch support; desktop keyboard + mouse only.
