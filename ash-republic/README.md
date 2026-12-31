# Catcher Freeman
Alternate history, Virginia, 1868. Catcher Freeman escapes slavery at Freeman Yard with Ruth and Eli. Open the gate, defeat the Mercer brothers who enslaved them, then face General Vale and the army they summoned. Recover Ruth’s family register and reach the field telegraph. Stay within the marked circle for 12 seconds in total and defeat the Choir. Select Freeman Yard, Bell’s Crossing or Red Bank for solo Outbreak: waves of the undead, a boss every second wave (Warden, Choir, Goliath). Try every weapon: a proving ground with everything unlocked, nothing saved. Grant is the planned final opponent, not playable yet.

## Chapter II · New River
Select Chapter II from the main menu to join Ruth and Eli near Jacksonville, North Carolina. Speak to Major Ward, hold the bridge, take the far-bank fieldworks and return to camp. Tap the contextual button or press H to speak, board either horse-drawn wagon or dismount. Steer with the movement stick or WASD. The chapter uses Campaign difficulty and the existing career.

## Outbreak · Quartermaster’s trail
Open the radar chart for three landmark riddles. Rub the brass tallies on the map by tapping the prompt or pressing H. One hides the armory chest key. Count the strokes on all three rubbings, then enter the digits in the order stamped on the pay safe. Teal squares mark both containers. Each gives local supplies and unlocks a missing firearm from its pool, or refills ammunition once that pool is complete. Weapons carry over to later runs. The combination changes each run.

## Chapter III · Red Bank
Meet Mara Reed of the fictional Cedar Ferry Nation, recover the residents’ route book inside the south cabin, seize the Freemasons’ Ash Lodge charter and escort the families to the landing. Pike marks the ground with a delayed strike. Voss casts expanding compass rings. Both generals fight alongside the campaign’s existing firearms and stamina systems.

The route book unlocks the Foundry buckler. Hold Guard or L to block attacks from the front. Defeating Voss unlocks the riveted cuirass. In Armory → Loadout, toggle either piece and choose Force or Finesse for level-scaled weapon damage. Equipment weight changes movement speed, roll distance and stamina recovery. The Workbench reinforces individual weapons.

Campaign opens with a skippable four-shot prologue. Houses and barns have open doorways and furnished ground floors. The sky uses original floating-point panoramas for dusk and night. New River and the Red Bank landing render planar water reflections. The camera blur respects reduced-motion preferences. The reflector is from three.js r160, under the included MIT license.

## Chapter IV · Blackglass Laboratory
On victory choose Continue to see the next chapter’s four-shot film. A chapter picked directly plays its own film too. Next or Enter advances the shot, Skip film or Escape starts the mission. Sound follows the career sound setting.

Start inside the containment hall. Follow the green lamps to trigger the siege. The loading gate and both side doors stay open. Face a raised surface at close range and press Jump (G) when it reads Climb. Walk off to drop down. The Crucible can reach the same benches, vats, cargo, platforms and rooftops. Dodge its landing and avoid the green acid pools.

Run `node test/blackglass.mjs` with Node 22.18+ for the headless traversal, mission and film checks.

## Run it
`python3 -m http.server 8000` in this folder, then open http://localhost:8000/dist/. No build step. Needs WebGL2 and DecompressionStream (iOS 16.4 or newer). three.js is r160.

## Systems
Loot, gear, weapon upgrades, challenges and events each have a file in `dist/` (`loot.js`, `items.js`, `deeds.js`) and plug into `game.js` as described in `SYSTEMS.md`. Open the armory for Gear, Workbench and Challenges. Tests: `python3 test/<name>.py`.

Parked: co-op Outbreak (`net.js`). The code is in place but its play test has not passed yet. Its button only shows with `?coop=1`.

## The site
GitHub Pages serves the `main` branch, so the game is at https://kel241999.github.io/scooter-game/ash-republic/. Work happens on the `ash-republic` branch. To update the site, on `main`: `git checkout ash-republic -- ash-republic`, commit, push. Progress is saved per site, so a career on the Claude page does not show up here.

## Difficulty
Tap the difficulty beside Campaign or Outbreak to cycle Easy, Medium and Hard before starting. Each mode remembers its own choice. Old saves default to Medium. Pausing keeps the current difficulty, and the proving ground stays independent.

- Campaign changes detection range, pursuit, firing intervals, Vale’s burst length and boss endurance. Dodge out of the Choir’s circles and expect runners when it drops below half health.
- Outbreak changes wave size, spawn intervals, runner frequency, enemy speed, boss attacks and recovery between waves. Easy restores 55 health, Medium 45 and Hard 20.
- Balance values live in `dist/difficulty.js`. The active index is available at `ASH.s.difficulty` (0 Easy, 1 Medium, 2 Hard).

## Field notes
- Between Outbreak waves, tap a supply or press Z for Powder (+25% damage), X for Plate (30% less damage taken), or B for Tonic (double stamina regeneration). The selection lasts one wave and defaults to Powder.
- Cycle Weather from the main or pause menu. Auto moves through rain, sleet, snow, fog and clear skies in 75-second intervals. Select a fixed condition to keep it for the session.
- Judgment adds a 3.5 m blast at its first impact. Cover blocks splash damage. Fatal close-range blade and heavy firearm hits can sever limbs on ordinary enemies. Turn Blood off to disable severing.

## Files in dist
- `story.js` manages objectives, props, dialogue and the telegraph defense.
- `engine.js` renderer, sky, fog, surfaces, and the film stage (occlusion, bloom, light shafts, tone, grade). `GFX.level` 0 light, 1 good, 2 full; `pace()` lowers it when a phone is too slow.
- `world.js` the town, road, grass, trees, and `walls` / `posts` (what blocks). `rayWorld()` stops bullets, `clear()` is line of sight.
- `people.js` unpacks the bodies, the shared cloth/skin/metal/wood shader, the 21-bone skeleton (`Body.solve`), walking (`stride`) and falling (`Fall`, a verlet ragdoll).
- `arms.js` weapon numbers and models. `fx.js` smoke, blood, beams, blade arcs. `sound.js` all sound, made in code.
- `game.js` rules, enemies, pathfinding (`spread`, `way`), controls, camera, HUD. `profile.js` XP, unlocks, armory.
- `models.js` and `tex/` are made by the tools below, do not edit by hand.

## Weapons
Real: Springfield 1861, Colt Army 1860, Spencer carbine, Henry 1860, 10 gauge coach gun, cavalry saber. Not of this world: Judgment (Catcher's own rifle, from the start; pierces, then jumps to three more; kills with other weapons refill it), Lazarus ray (300 XP or beat the Warden), North Star (150 XP or free the captives).

## Tools
- `tools/sculpt/ash.cpp` describes every body and weapon as solids. `g++ -O3 -march=native -ffast-math -pthread ash.cpp -o ash && ./ash && python3 pack.py` writes `dist/models.js`. `./ash hero` only draws previews to /tmp.
- `tools/tex/bake.py` makes every texture.

Progress stays in localStorage under `ash.republic.2`, same as before. `self.ASH` in the console steps and inspects the game for tests.

### Field gear and story props
Run `blender -b --factory-startup --python-exit-code 1 --python tools/field/bake.py` from this folder with Blender 4.3. The same Python source runs through the Blender MCP add-on in a fresh scene with this working directory. The baker writes only `dist/field.js`. It uses millimetres, Y up and +Z forward. Gear is bound to the chest, upper arms or head in the existing skeleton. The loader merges the gear into the shared body geometry, keeping the distant enemy meshes light. The register and field key use the same surface shader as the weapons.

The Three.js ImprovedNoise helper in `dist/lib/field-noise.js` comes from kel241999/three.js, adapted to the bundled r160 import. It varies wear on the new meshes at load time. Run `python3 test/field.py` for the phone-size render, skeleton indices and story interaction checks.

## Time relay and field progression
Each campaign chapter starts with three respawns. Mission objectives carry through a respawn. A brass time relay near the starting position accepts a period firearm and 25 scrap. It delivers its modern counterpart and unlocks it in the career armory. The Workbench also fits three ranks each of sights and grips. Earn a level every 100 XP up to level 50. Mission victories award 100 additional XP, and other completed runs award up to 60 based on kills. The proving ground remains temporary.
