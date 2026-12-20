# Scooter Game (working title)

An electric-scooter, GTA-style hood game: run deliveries by day, hit licks by night, survive.
Markel's game, built by Claude. The full design is in [DESIGN.md](DESIGN.md).

## Play
Open `index.html` in a browser. Phone (sideways) or computer. No install, no server.
- Phone: left thumb steers, right thumb GAS and BRAKE, 📱 opens the phone.
- Keyboard: W/S or arrows, A/D steer, F hop off/on, E action (charge, sleep), P phone, Enter accepts an order.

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

## How it's built
- `src/*.js` are the modules (core, gl, city, models, player, traffic, peds, runnr, audio, hud, main), `src/page.html` and `src/style.css` the page.
- `python3 build.py` joins them into `index.html`.
- `test/shots.py` (Python Playwright) loads the game on a phone-size screen, rides, runs a delivery, crashes in a pothole, and saves screenshots. `test/walk.py` checks hopping off, walking and hopping back on.

## Next (see DESIGN.md milestones)
The Scout, The Lick, Heat, The Life (shop, upgrades, locks), Story, Combat.
