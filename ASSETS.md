# ASSETS.md

Everything in the game that was not written by hand in this repository's code.

## Libraries

| What | Licence | Source |
|------|---------|--------|
| three.js 0.187 | MIT | https://threejs.org |
| Vite (build only) | MIT | https://vite.dev |
| Playwright (tests only) | Apache-2.0 | https://playwright.dev |

## Third-party art

Three surface textures from Poly Haven (https://polyhaven.com), all **CC0**. Downloaded as 1k
JPG (colour, roughness, OpenGL normal) into `public/tex/`.

| Files | Poly Haven asset | Used for |
|-------|------------------|----------|
| `wood_planks_grey_*` | https://polyhaven.com/a/wood_planks_grey | boardwalk, steps, table, shelving |
| `rusty_metal_02_*` | https://polyhaven.com/a/rusty_metal_02 | rust layer on cabin walls, tanks, drums, the generator |
| `linoleum_brown_*` | https://polyhaven.com/a/linoleum_brown | cabin floors |

## Models

Every model in `public/models/` was built for this game by the scripts in `tools/blender/`
(run in Blender; they export the GLB files). No downloaded or generated models are used.
`generate_3d` was not available.

## Generated art

None in the game. A few concept images were made with the local image model while choosing the
look; they were only looked at, never committed or used as textures. Sky, water, salt, sound,
signs, notes and screens are produced in code.
