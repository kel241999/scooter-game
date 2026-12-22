# Scooter Game (working title)

An electric-scooter, GTA-style hood game: run deliveries by day, hit licks by night, survive.
Markel's game, built by Claude. The full design is in [DESIGN.md](DESIGN.md).

## Play
Open `index.html` in a browser. Phone (sideways) or computer. No install, no server.
- Phone (sideways): left thumb steers when riding and walks you when on foot. Right thumb: gas, brake and the trick pad on the scooter, run and fire on foot. Drag anywhere else to look around. The phone button opens your phone (orders, notes, bank, tricks, settings).
- Keyboard: WASD or arrows, Shift run, F hop off/on, J fire, Q switch weapon, R reload, E action (charge, sleep, talk), P phone, Enter accepts an order. Tricks: Space hop (hold for height), A/D spin in the air, J/L barspin, U/O tailwhip, K grab or manual, I superman or nose manual.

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
- **Consequences:** changed on 2026-12-22, see below. High heat makes customers recognize you (lost stars). Rating under 4.0 = Runnr deactivates you (3-day appeal).

## Update 2026-12-22: new look, tricks, respawning
- **New look.** The renderer and every model were remade. Physically based surfaces, real shadows from the sun and street lamps, reflections on paint, glass and wet roads, drifting clouds, rain and puddles, soft night light, film-style color, and the picture stays smooth when the phone gets busy. Houses with porches, siding and rooms behind the windows, shops you can see into, leafy trees, grass that moves.
- **People** are sculpted characters with faces, hair, clothes and hands. They walk, run, talk, use their phones, aim, fall and sit behind the wheel. Cars have real bodies, interiors, spinning wheels and lights. New scooter, dogs and weapons.
- **Tricks.** Hop, 180 to 720 spins, barspin, tailwhip, deck grab, superman, manual, nose manual, and grinds on rails, ledges, benches and curbs. Combos with a multiplier, close calls with traffic, gaps, car hops. Four skills that level up with use and change how the scooter rides. Four skate spots (orange on the map) with their own records. Everything is listed in the phone's Tricks tab.
- **No murder charge.** Going down is WASTED, getting caught is BUSTED. A few slow seconds, then you are outside the hospital (10% of your cash, at least $50) or the police station (20%, at least $75), never below $0. No time is lost, you keep your guns, and your scooter is next to you. Saves are never wiped.
- Old saves keep working.

## How it's built
- `src/*.js` are the modules, joined in the order listed in `build.py`: core (math, mesh builder), tex (surfaces baked on the graphics chip), art (signs, faces, leaves painted at start-up), shaders, sky, gl (the renderer), kit (house and street parts), city, cars, people, dogs, scooter, models, tricks, player, traffic, peds, combat, runnr, audio, fx, hud, main. `src/page.html`, `src/style.css` and `src/fonts.css` are the page.
- `src/assets_*.js` hold the sculpted cars, people and dogs. They are made by the programs in `tools/sculpt` (C++, no libraries): `g++ -std=c++17 -O3 -march=native -ffast-math -pthread people.cpp -o people && ./people`.
- `python3 build.py` joins everything into `index.html`. No other files are needed to play.
- `test/shots.py` (Python Playwright) plays the game on a phone-size screen: rides, hops, does tricks, grinds, walks, fires every weapon, gets wasted and busted, buys from the plug, runs a delivery, loads an old save, and saves screenshots. `python3 test/shots.py out 1` runs it on Medium.

## Next (see DESIGN.md milestones)
The Lick (casing houses from your notes, entry, quiet vs loud, the fence, a lookout), The Life (scooter shop, upgrades, locks and theft, clothes), Story (the debt, the job, Rios, the gang, RICO).
