# PROGRESS.md

Started 2026-12-08 06:08 UTC.

## Where things stand

**Milestone: The look, in review.** Playable was reached first (grey-box, start to ending).
All models are now built in Blender and the whole station is at one level of finish.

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
- `node tests/playthrough.mjs` plays start to ending with real key events (about 2 minutes).
  `SHOTS=1` also saves a frame at each stage.
- Test-only URL parameters:
  - `s=0..7` start stage: 1 at the compound, 2 power on, 3 control room open, 4 array aligned,
    5 dish 6 unlocked, 6 tuned and ready, 7 the pass playing.
  - `pos=x,z,yawDeg,pitchDeg` place the player. `tod=<sun elevation in degrees>` fix the time of
    day (7 is arrival, -13 is night). `fps=1` shows a frame counter.
- `node tests/fps.mjs "s=1" ...` measures real frame rate at 1920x1080 for a start state.
- Models: run `tools/blender/dish.py` or `station.py` inside Blender with `REPO` set to this
  folder (see the top of each script); they write `public/models/*.glb`.

## What works (checked by the playthrough test)

Walking and collision, reading notes, the quarters door, the generator sequence (and its refusal
without the relay), the keypad (wrong and right code), reading dish 4's circles, the azimuth and
elevation wheels, the slew, dish 6 lockout, tuning, the pass, the ending and end card.

## What is weak right now

- Arrival light is pale next to dusk and night, which are the strong frames.
- Sound is all synthesised and has had no polish pass.
- Title and end card are plain.
- Touch controls exist but have not been tried at phone size.
- Frame rate measured 58 to 78 fps at 1920x1080 in the test browser on this machine; the game
  lowers its render resolution by itself if a second runs under 50 fps.

## Next

1. Fresh-eyes review of the look, fix what it finds.
2. Complete: title, ending, sound, every area at the same finish.
3. Polished: weakest ten, touch at phone size, README.
