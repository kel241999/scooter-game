# Scooter Game V4 • Night Shift

A third-person electric scooter game set in one city: deliver by day, stay out of trouble at night, make rent. Markel's game. The full design is in [DESIGN.md](DESIGN.md).

Open `index.html` in a WebGL2 browser, sideways or upright. No install and no server. Saves stay in that browser.

## New in V4
**Graphics**
- New sky, clouds, haze, sun shafts, film color and automatic exposure for day, sunset, night and rain.
- Worn streets: cracks, patches, potholes, stains, crossings, leaves, plus palms and street trees.
- People have sculpted faces, haircuts, clothes with seams and prints, and hands that close around the bars. Cars reflect the street around them.
- Drawn loading screens and phone wallpaper, made from the game's own scenes (`art/`).

**Riding**
- Drift: hold BRAKE and steer hard at speed, let go to shoot out. Boost burns Juice, which you earn from tricks.
- Spins, flips, tailwhips, barspins, manuals and grinds, chained into a combo. There is a skate plaza and a dirt lot.

**Display**
- New map, meters, buttons and trick feed. The phone has a home screen with Runnr, Map, Street jobs, Notes, Bank, Camera and Settings. Works upright too.

**Saves**
- V2 and V3 careers load as before. A copy of a save from before V3.2 is kept the first time it is opened.

## Not built yet
The Lick, buying scooters and clothes (Volt Cycles is only scenery), races, music and new indoor rooms.

## Build and test
- `python3 build.py` joins `src/` and `art/` into `index.html`.
- `node test/v2.js`, `node test/streets.js`, `node test/places.js` and `node test/living.js` check the simulation without a screen.

---

# Earlier notes: V2 • Night Shift

This branch builds on the original Slice 2 game. Run `python3 build.py` to regenerate the standalone index.html. Open it in a WebGL2 browser in landscape. Saves stay in the current browser and origin.

- Open **Phone → Jobs** to race through Harbor sprint, escape a police chase with Sealed cargo, or stop at three storefronts without crashing in Clean run. Finish deliveries before taking a job. Timed jobs end when you reload.
- Rep earns an extra $5 per completed job up to a $50 bonus. Scroll down in Jobs for the garage, armor and loadout. GPS tracks The Plug. Stop and hop off near the dealer to shop.
- Added the revolver, Micro SMG and Scout. Settings → Test mode grants all eight weapon choices. Police response now scales from one to five patrol cars, with armored backup at maximum heat.
- Wet pavement lighting, illuminated storefront names, a layered skyline, new glass and fabric shading, updated camera and adaptive resolution. Low graphics disables wet reflections, shadows and bloom.
- Run `node test/v2.js` for simulation checks. The Playwright script accepts a CHROMIUM executable path.

## Original development notes

# Scooter Game (working title)

An electric-scooter, GTA-style hood game: run deliveries by day, hit licks by night, survive.
Markel's game, built by Claude. The full design is in [DESIGN.md](DESIGN.md).

## Play
Open `index.html` in a browser. Phone (sideways) or computer. No install, no server.
- Phone (sideways): left thumb steers when riding and walks you when on foot. Right thumb: GAS and BRAKE on the scooter, RUN and FIRE on foot. Drag anywhere else to look around. The weapon button switches weapons. 📱 opens the phone.
- Keyboard: WASD or arrows, Shift run, F hop off/on, J fire, Q switch weapon, R reload, E action (charge, sleep, talk), P phone, Enter accepts an order.

## What's in slice 1: The Ride (2026-12-20)
- 3D neighborhood, 6 x 6 blocks: houses with alleys and back fences, strip malls with 24 restaurants, your apartment, a gas station with EV chargers, two parks, empty lots, potholes, street lamps, a skyline.
- Own WebGL2 renderer: sun shadows, sky with sun, moon and stars, day/night cycle, street lamps and a scooter headlight at night, fog, lit windows.
- Scooter handling: acceleration, top speed (~19 mph stock), lean, tight low-speed turns, curbs, grass slows you down, walking it backwards.
- Battery: about 11 minutes of full throttle; limp mode under 12%; dead battery means kicking it. Charge free at home or pay per % at QuikCharge.
- Potholes and collisions throw you off. Injuries slow you down and heal over game time.
- Traffic AI: cars keep right, stop at every 4-way stop, take turns, keep distance, brake for walkers and you, honk when you block them, stop after hitting you.
- Walker AI: sidewalk loops, phone breaks, cross at corners when clear, dodge you, get knocked down and talk about it.
- Dogs guard back yards and bark at you through the fence.
- Runnr (made-up delivery app): offers with pay and tip, pickup, drop-off timer, food cooling, spilled bags from crashes, tips and star ratings.
- Every drop is scouting: doorbell camera, dog, the car in the driveway, who is home. Saved in the phone's Notes.
- Bills on a clock: phone ($55) on day 3, room rent ($175) weekly, $9 food every night, late fees.
- Sleep at home after 6 PM. Autosaves in the browser.
- Settings: graphics Low/Medium/High, sound.

## Update 2026-12-20 (evening)
- Get off the scooter: HOP OFF / HOP ON button (F on keyboard). On foot you walk, then jog. The scooter stays where you left it (yellow dot on the map) and keeps charging if you park it at a charger.
- Rounder graphics: smooth people, cars with curved bodies, real tires, shiny paint and glass, rounded trees and bushes, round lamp posts and hydrants. Surface detail in the shader: asphalt grain, grass, siding, brick, shingles, wood fences, dirt. Houses got window frames, shutters, porches with posts, chimneys, trim. Contact shading at the base of walls.
- Faster scooter: about 24 mph stock (was 19), quicker off the line. Potholes still throw you above about 16 mph.
- More traffic: 42 cars that stay around you, cars parked along the curbs, 80 walkers.

## Update 2026-12-20 (night): slice 2, the block
- **On foot:** the stick walks you where you push it, relative to the camera. RUN sprints. Drag the screen to look around.
- **Graphics:** HDR lighting with bloom (lamps, signs, headlights and police lights glow), filmic color, vignette, clouds that drift, surface bump detail (brick, siding, shingles, asphalt, bark, metal), 16 colored lights at once (street lamps, headlights, red and blue police lights, muzzle flashes), power lines with sagging wires, traffic lights. Repeated things (trees, windows, poles, lamps) are drawn as instances, so the bigger map is lighter than the old one.
- **Bigger map:** 8 x 7 blocks of mixed sizes, two 4-lane boulevards (Kingsway Blvd and Harbor Blvd) with medians and traffic lights. New places: police station, hospital, the projects, a motel, a church, two gas stations, a burger spot with a drive-thru, corner stores with walk-up apartments, warehouses with shipping containers, an auto shop and junkyard.
- **Weapons:** knife, pistol, mini AR (full auto) and shotgun, with auto-aim, tracers, muzzle flash, magazines and reloads. Carry limit: one long gun at a time. Buy from the plug (the empty lot on 9th Ave by the hospital: walk up and tap TALK), or pick weapons up from people who go down. Settings has a **Test mode** that gives you everything.
- **Crews:** Northside (green) and Southside (purple) hang out at the projects, corner stores, parks, lots and the motel. Some carry pistols, knives or a shotgun. They talk to you, warn you, and fight back if you shoot near them, hit one, or point a gun at one too long.
- **Heat and police:** crimes only count if someone sees them (people, crews, police, doorbell cameras). Witnesses call 911. Police cars run lights and sirens, take the streets toward you without stopping, then officers get out and chase on foot. With high heat, or with your gun out, they shoot. Lose them and the heat cools off. Escaping through alleys and parks on the scooter works.
- **Consequences:** arrested = fine, guns taken, 12 hours lost. A murder charge ends the save unless you have $100,000 for a lawyer (in Test mode the save is kept). Going down = hospital, $250 bill, 8 hours lost. High heat makes customers recognize you (lost stars). Rating under 4.0 = Runnr deactivates you (3-day appeal).

## How it's built
- `src/*.js` are the modules (core, gl, city, models, player, traffic, peds, combat, runnr, audio, hud, main), `src/page.html` and `src/style.css` the page.
- `python3 build.py` joins them into `index.html`.
- `test/shots.py` (Python Playwright) loads the game on a phone-size screen, rides, walks, fires every weapon, starts a fight with a crew, gets chased, arrested and hospitalized, buys from the plug, runs a delivery, and saves screenshots.

## Next (see DESIGN.md milestones)
The Lick (casing houses from your notes, entry, quiet vs loud, the fence, a lookout), The Life (scooter shop, upgrades, locks and theft, clothes), Story (the debt, the job, Rios, the gang, RICO).
