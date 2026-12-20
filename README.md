# Scooter Game (working title)

An electric-scooter, GTA-style hood game: run DoorDash deliveries and hit licks to survive.
Markel's game, built by Claude. Design comes from Markel's own ideas.

## Status
Repo set up on 2026-12-20. Waiting on Markel's instructions before any code is written.

## Plan for the build (same setup as DOMINION)
- Runs in one HTML page on a phone, no install.
- Game code split into modules in `src/`, joined into `index.html` by `python3 build.py`.
- Headless checks in `test/`.

## Code we can reuse from DOMINION (kel241999/Dominion, branch dev/modern-immersion)
- `build.py`: the module-joining build step.
- `camera.js`, `landscape.js`, `forces3d.js`: the in-house 3D mesh/camera code (no outside engine).
- `combatfx.js`, `audio.js`: effects and sound.
- `blender/`: the Blender-to-game model kit pipeline.

## Free asset sources (check each license before adding files here)
Kenney (game models, sprites, UI), Poly Haven, ambientCG, Freesound, Google Fonts.
