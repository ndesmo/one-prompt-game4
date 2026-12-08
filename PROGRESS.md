# PROGRESS.md

Started 2026-12-08 06:08 UTC.

## Where things stand

**Milestone: Playable reached** (grey-box, start to ending). Next: **The look**.

The game is THE LONG QUIET, a first-person mystery at a radio telescope array on a flooded salt
flat. See `DESIGN.md`.

## Tools checked (one real call each)

| Tool | Result |
|------|--------|
| Blender MCP `execute_blender_code` | works (Blender 5.3) |
| Blender `generate_3d` | **fails**: no 3D generator is switched on. Owner-only fix; working without it. |
| Blender `search_assets` (Poly Haven) | works |
| Local image generation (FLUX schnell) | works, about 30 s an image |
| Playwright (own script, headless Chromium with GPU) | works; used for screenshots and the playthrough |

Port 5173 on this machine belongs to something else, so the dev server uses **5183**.

## How to run and check

- `npm run dev` then http://localhost:5183/
- `node tests/shot.mjs "name|query|ticks" ...` saves `.playwright-mcp/name.png` in about 2 s each.
- `node tests/playthrough.mjs` plays start to ending with real key events (about 55 s).
  `SHOTS=1` also saves a frame at each stage.
- Test-only URL parameters:
  - `s=0..7` start stage: 1 at the compound, 2 power on, 3 control room open, 4 array aligned,
    5 dish 6 unlocked, 6 tuned and ready, 7 the pass playing.
  - `pos=x,z,yawDeg,pitchDeg` place the player. `tod=<sun elevation in degrees>` fix the time of
    day (7 is arrival, -13 is night). `fps=1` shows a frame counter.

## What works (checked by the playthrough test)

Walking and collision, reading notes, the quarters door, the generator sequence (and its refusal
without the relay), the keypad (wrong and right code), reading dish 4's circles, the azimuth and
elevation wheels, the slew, dish 6 lockout, tuning, the pass, the ending and end card.

## What is weak right now

- Everything except sky and water is grey-box: buildings, dishes, props, console.
- Golden-hour sky at arrival is pale and washed out; dusk and night already look good.
- Cloud noise shows straight creases.
- Interiors are lit by ambient light as if they had no roof.
- Touch controls exist but have not been tried at phone size.

## Next

1. The look: sky keyframes and clouds, salt and water tuning, then the hero dish model in
   Blender, then buildings and interiors.
2. Fresh-eyes review at each milestone.
