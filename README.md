# Scooter Game V4 • Night Shift

A third-person electric scooter game set in one city: deliver by day, stay out of trouble at night, make rent, hit the skate spots in between. Markel's game, built by Claude. The full design is in [DESIGN.md](DESIGN.md).

Open `index.html` in a WebGL2 browser, sideways or upright, phone or computer. No install and no server. Saves stay in that browser.

## Controls
- **Phone, riding:** left thumb steers. GAS, BRAKE, BOOST and the trick pad on the right. Drag anywhere else to look around.
- **Phone, on foot:** left thumb walks you, on the street and in buildings. RUN, JUMP (clears backyard fences), PUNCH, GUARD. Stop and tap HOP OFF to get off. The phone (jobs, map, notes, bank, tricks, camera, settings) opens on foot.
- **Trick pad:** tap or flick up to hop, pull down first to load it. In the air: left or right barspin, down and to a side tailwhip, hold down grab, hold up superman. Rolling: hold down for a manual. Left thumb spins and flips you in the air and balances grinds.
- **Guns:** AIM raises the gun and you aim by yourself (free aim); tap it again to put the gun down. Tap AIM twice for auto aim: it locks on and stays on them. Then drag up for the head, down for the legs, pull sideways for the next person or to let go. FIRE shoots: tap for one shot, hold to keep going. FIRE without AIM shoots from the hip, straight ahead and less exact. Nothing shoots by itself. DUCK hides you behind cars and walls (FIRE brings you up for the shot), RELOAD, RUN puts the gun down. THROW lets a grenade go, ZOOM brings the sniper scope closer. On the scooter the pistol, revolver, micro SMG and grenades work with one hand, aimed or from the hip, while you keep riding. Settings: auto aim on a double tap, always or never, and aim speed.
- **Drift:** hold BRAKE and steer hard at speed, let go to shoot out.
- **Keyboard:** WASD or arrows, Space hop (hold it to go higher), W/S flip and A/D spin in the air, J/L bars, U/O whips, K grab or manual, I superman or nose manual, Shift boost or run, F hop on or off, E use, K aim (guard with fists or knife), J fire, T aim while riding (K or T twice for auto aim), C duck, Q switch, R reload, Z zoom, M radio, P phone, Enter accept an order. Mouse: hold the right button to aim (click it twice and hold for auto aim), left button to fire.

## Update 2026-12-26, morning: everybody recorded again
- All 860 lines are recorded again with the full voice model instead of the small one. **Your 81 lines are acted**: each has a mood of its own (cold, tense, soft, dry, warm, stunned...), and you talk a little slower.
- Under the hood: `tools/voice/act.json` says in what mood a line is said. The sound files are asked for by build, so an old one never plays against a new list.

## Update 2026-12-26: the combat overhaul, streets that shine, a warmer voice
- **You can see it coming.** Everybody winds up before the first punch, with a yellow mark over him (at the edge of the screen if he is behind you). **GUARD right then** is a perfect block, **DODGE** (the JUMP button while you are locked on) slips it. Either way he is open and your next punch is a counter: more than twice as hard, and he goes down.
- **Only punching does not work for long.** They start to read you, block, and punch back. The big ones are slower and hit harder. Knives wind up too, instead of hitting the moment they are close.
- **It feels like something.** A blink of stillness when a heavy one lands, slow motion for a perfect block and for the last man down, new hit sounds, a camera at an angle so you see both of you. Nobody stands in cars or in each other any more.
- **Catching your breath:** not hit for a few seconds and you get back to a bit over half. Starting a part of a mission over, you start nearly healthy.
- **Guns:** stand still in the open and they get their aim in, so move or duck. In the big fights three of them shoot at a time. Kash and Vance wear plates: go for the head.
- **Settings, Fights:** Easy, Normal, Hard.
- **Smooth looks new.** Damp streets at night that mirror shop windows, signs and lamps, an edge of light on people and cars, deeper shade, a film grade with warm light, sharper reflections and shadows. The mirror switches itself off when a phone needs the speed.
- **Your voice** has less hiss and more chest, and no line comes out at exactly the same pitch and pace twice.
- Under the hood: `opening()`, `dodge()`, `windUp()`, `slow()` in `src/combat.js`, `mirror()` in `src/fwd.js`, `TONE` and `pace()` in `src/voice.js`. `test/balance.js` sends three kinds of player through every fight of the story and says how often they win.

## Update 2026-12-25, night: fists lock on
- **Fists and the knife lock on by themselves** to whoever is fighting you within a few steps: you face him, the camera stays on him, the stick circles him, punches go to him, and you see his health. Drag sideways for the next one, tap somebody to pick him, RUN lets go. When he is down it goes on to the next one. Settings: Fist lock on or off.
- Under the hood: `lockStep()`, `lookFoe()` and `tapFoe()` in `src/combat.js`, `test/fistlock.js`.

## Update 2026-12-25: an accident is an accident
- **Under 10 mph** you bump somebody: they stumble and say something, you stay on the scooter. No heat.
- **Faster than that** they go down and so do you. Stay a few seconds until they are up and it is forgotten. Ride off and it is a hit and run: whoever saw it calls the police. A second person within a minute and a half is one right away.
- **Crews keep their guns put away.** Hit one of them hard, or bump him three times, and he fights you with his fists while the rest watch. Fighting back with your fists brings no police for the punches. Pull a weapon, or run into the same crew again, and they all come, armed.
- About one walker in eight gets up and wants to fight. Ride away and he lets it go.
- **Updates load by themselves:** the title screen checks for a newer version and starts it. Never while you play. Commit `version.txt` together with `index.html`.
- **Delete a save:** Career, then Delete next to the slot. It asks first, and only that slot goes.
- Under the hood: `ranInto()`, `atScene()` and `squareUp()` in `src/combat.js`, `test/bump.js`.

## Update 2026-12-24: Smooth
- **A new graphics setting, Smooth, and every phone starts on it.** It draws the way the basketball game does: one sharp picture straight to the screen, with clean edges, instead of putting a small one together from several earlier pictures. Nothing smears or shimmers while you ride, and it is both sharper and lighter on the phone than Medium. It takes the place of Low. Medium and High are still in Settings, with mirror reflections in puddles and softer light.
- **Fewer hiccups.** Fire, smoke, blood and sparks are made ready behind the title screen, so the first explosion no longer stops the game for a moment. The game leaves about a third less rubbish in memory for the phone to clean up.
- **Less drawn for nothing.** Grass is only drawn where grass grows and where you are looking (that alone was half of all the triangles). People far down the street take up a new pose every other picture. The light of the sky is worked out a few times a minute, not 60 times a second. The graphics chip is not told things it already knows.
- **New in Smooth:** a glow around street lamps at night, soft shadows on the ground under cars and people, greener trees at night.
- Under the hood: `src/fwd.js` cuts the material and light shaders of `src/shaders.js` apart and puts them together again so that a surface is lit while it is drawn. In `src/gl.js` that is `cfg.fwd`, `lit()` and `finishFwd()`; `drawGrass()`, `warmUp()` and `same()` serve every setting. `skylight()` is in `src/sky.js`.

## Update 2026-12-23, evening: a sharp, steady ride, a clean map, gun stores
- **No more blur while you ride.** Motion blur is off (Settings can turn it back on), and the moving picture is put together from finer textures and sharper frames.
- **Steady.** The scooter no longer jerks back and forth in the picture when a frame comes late: the camera follows the same way at any frame rate, and the time steps are evened out. The game finds the level your phone can hold, stays there, and starts from it the next time. The finished picture keeps its size, so nothing jumps while it looks for it.
- **The map shows what matters:** stores, restaurants, gas, charging, police, hospital, home, and people who are after you. No cars and no pedestrians.
- **Two gun stores, Ironside Arms,** one near home and one in the south. Walk in for guns, ammo and vests.
- **Vests you can see:** a light one ($40), a bullet vest ($75) and a plate carrier ($190). They soak up shots until they are used up, and you lose them when you get wasted.
- Leaving the app in the middle of a touch no longer leaves the gas or a button pressed.
- Under the hood: `G.pacer` in `src/gl.js` keeps the speed, `trail()` and `evenly()` in `src/main.js` keep the camera and the time steps even, `src/vest.js` cuts the vests from the shirts, `guns()` in `src/rooms.js` is the store.

## Update 2026-12-23, evening: faster, back on your feet, aiming
- **Faster on every graphics level, most of all on Low.** The picture looks the same with less than half the triangles and about half the calls to the graphics chip: whatever is far away, behind you or too small to see is drawn simpler or not at all, shadows, sky and clouds are redrawn only as often as they change, and buttons, map and messages no longer make the phone redraw the whole screen. The game's own work per frame (traffic, people) is about half of what it was.
- **Smoother.** The world now moves on by exactly the time that has passed since the last picture. Before, some pictures got no movement and others twice as much, which looks like stutter even at full speed, and a slow phone went into slow motion.
- **It finds your phone's speed quicker.** When it is too slow it first draws less in the distance, then a smaller picture, and gives quality back step by step. Whatever does not help is taken back.
- **Getting back on after a fall** works by itself, every time: you lie there until you have stopped, get up, run back around the scooter, pick it up by the bars, turn it the way you were going and step on. About three seconds, quicker while you hold GAS. The camera stays put and keeps both of you in the picture. Something right in front of you? You come out facing the open way. Cars wait for you.
- **Free aim.** AIM raises the gun and leaves the pointing to you, on foot and on the scooter. **Two taps on AIM** are auto aim. **FIRE by itself** shoots from the hip.

## Update 2026-12-23, voices and falls
- **Everybody in the story talks.** 24 different voices for more than 800 recordings: you, Rios (one voice as your girl, one as your day one), Vance, Mina, Tre, Kash, Officer Bell, Pastor Reed and the rest. Vance reads you his own letter.
- **It sounds like where it happens.** Close by in a scene, with an echo in a room, thin and tinny on the phone, quieter and duller with every step on the street, left or right of you. Music and traffic get quieter while somebody talks to you.
- **Mouths follow the recording** now, sound by sound, instead of the spelling.
- **The street has a voice too:** people you nearly run over, crews, police, clerks with a gun in their face. Stand next to people who are talking or on the phone and you hear what about.
- **Settings:** Voices Off, Low or Loud. Lines are still there to read.
- **Nobody falls the same way twice.** Whoever gets shot, knocked down, run over or blown up falls by the weight of their own body from the pose they were in: knees give way, somebody running falls forward, a wall or a car catches them, bodies stay lying the way they landed. If they are not done, they sit up or push themselves up, get onto a knee and stand.
- **You too.** Wipe out and you go over the bars, slide, get up and walk back to the scooter. The scooter slides on without you.
- The recordings are MP3 files in `voice/`, loaded one mission ahead, so the page itself starts as fast as before.

## Update 2026-12-23, the story: Rent Due
Fifteen missions in five chapters, with choices that come back later and three endings. It starts for every career, old or new, after the first Runnr delivery: Rios calls, and there is a note under your door.
- **How it works.** Whoever has work for you calls, is on the map with their first letter, and waits there. Walk or ride up and tap TALK. The Story app on the phone shows what is next, what you owe, what you decided so far, and lets you play finished missions again (that pays nothing and changes nothing). Test Mode can play any of them.
- **Scenes.** People talk to each other, with cameras that cut between them and subtitles. Tap for the next line, SKIP for the rest. Choices are buttons.
- **Mouths say the words.** Every letter of a line has its own mouth shape, so lips close on p, b and m, round on o and w and open on a. The jaw drops, eyebrows go up for a question, heads nod along, eyes blink. That goes for scenes, for lines while you ride, and for anybody on the street or behind a counter who has something to say.
- **What you do in them.** Follow somebody through town, a race, hot food against the clock, a foot chase, catching a rider, tailing a car without being noticed, taking pictures of a house, getting in at night while Rios keeps watch, fights with fists and with guns, burning cars, covering a friend from a roof with a rifle, medicine through a storm, wearing a wire or stopping a van, a chase with a purple van, drilling a safe, a last showdown, and a last mission that depends on your ending.
- **When it goes wrong** you start again at the part you were in, with the money and rounds you had then, or walk away and come back later. No hospital bill.
- **The endings:** Our Shift ($3 more per delivery), Kings ($10 more per street job), Two Phones ($2 and $6). What the endings of the old story paid keeps paying until you reach a new one.
- Under the hood: `src/mission.js` is the engine (scenes, people who walk, ride, shoot and follow, cars, timers, meters, checkpoints), `src/chapters.js` is the story itself, `test/bot.js` a bot that can play all of it.

## Update 2026-12-23, riding
- **Grass and dirt** still slow the scooter, but only to about four fifths of its speed on the road (it was a third). It also holds its line better there.
- **Being hurt** no longer slows the scooter at all. On foot it still does.

## Update 2026-12-23, later: the realism push
- **Cars.** Every body was cut again from one smooth skin: real gaps between the panels, lamps with lenses and light strips behind clear covers, grilles, wipers, wheel arches, a cabin you can see into. Wheels have tread, lettering, spokes and brake discs that stay still while the wheel turns. Paint mirrors the sky and is dusty low down.
- **Trees and lawns.** Trees branch, and each leaf takes the light its own way. Oaks, maples, crape myrtles, pines and palms, many more of them. Dense grass that stops at the edge of the sidewalk.
- **Streets.** Tyre tracks, oil, cracks, tar seams, patches where a pipe was dug up, dust along the kerb, worn paint. Older sidewalks, timber poles, rain streaks on walls.
- **People.** Painted faces with pores, lips and wet eyes, beards that grow where beards grow, hairlines that fade, knitted sweatshirts, sneakers in panels, a delivery bag with zips and tape.
- **Stores.** Shelves hold real packs with printed fronts: boxes, bags, cans, bottles, a full cooler. Every shop window shows the room behind it, taken from the room itself, and it moves the right way when you walk past. Cash Express is a real pawn shop now: guitars, televisions, jewellery under glass, a teller window. Apartment windows have rooms behind them too.
- **Light.** A deeper film look with more contrast, nights that are actually dark, headlights that glare from the lamps instead of glowing like balls.

## Update 2026-12-23: buildings work like the street
- **Same controls inside as outside.** Every shop, restaurant, the hospital, the police station, your apartment and every house you break into is now a place you walk around in: same stick, RUN, JUMP, look, punch, aim and shoot, with the camera behind you and never through a wall. The delivery bag stays outside. The button changes with where you stand: SHOP or TALK at the counter, EXIT at the door, BED, KITCHEN, WARDROBE and SCOOTERS at home.
- **The windows look out on the real street**: the cars, houses, weather and light that are out there right now. Sun comes in through the front, light bounces between the walls, and mirrors, glass and shiny floors show the room.
- **People inside** sit, wait, talk and look at you. Go behind the counter and they tell you off.
- **Rob the register.** Point a gun at whoever works there and they put their hands up, empty the register onto the counter and hit the alarm. Take it and leave before the police walk in, two at a time. A shop you robbed throws you out for five hours of game time.
- **Houses at night** are walked through with a torch in your hand instead of seen from above. You sneak by default: bent low, slow and quiet. STAND and SNEAK switch, RUN is loud, and so is jumping.

## Update 2026-12-22, overnight: light, movement, blood
- **New lighting.** The street around you is turned into an HDR light source many times a second, so shade under a roof picks up light from the sunny ground next to it, a red wall glows onto what stands beside it, and chrome, car paint, windows and water mirror what is really there. Contact shadows where things touch, shadows that get softer the farther they fall, sun shafts and haze, film-style tone with shade that opens up like it does for your eyes, and motion blur (Settings, can be turned off).
- **Everybody moves differently.** New walk, jog and run built from measured joint angles, feet that stay where they are put down, leaning into starts, stops and turns. With a pistol it hangs in the hand and swings along; a long gun is carried low across the body and comes up across the chest when running.
- **Fist fights look like fights.** Jab, cross, hook, uppercut, body shot, overhand and kick, each with the hips and shoulders in it, over planted feet, landing on the person they are thrown at. Heads snap, people get knocked back a step, some go down. The other side takes turns, steps in, throws a few, steps out, and blocks. Your chain is five hits long.
- **Blood** on hits, soaking into clothes where somebody was hit, on the ground, on walls behind them, and a pool under people who are not getting up. Bullet holes in walls. Settings: Blood on or off.
- **Police on foot** are slower than you and get tired.
- Grenades roll less and stay close to where the line says.

## Update 2026-12-22, night: the water
- **The city is on an island now.** The skyscrapers around the map are gone. There is open sea on every side, with a promenade, palms, benches, a sea wall with a rail, a lighthouse that turns at night, buoys, and hills far off in the haze. Nobody swims and nobody gets past the rail, however fast or high you come at it. Grenades and rockets that go over land in the water.
- **Sunrise and sunset over the water**, with clouds that burn orange and pink and stay lit a few minutes after the sun is gone. Sunrise is east, sunset is west.
- **A real moon.** It rises when the sun goes down, crosses the sky, lights the streets, and shines on the water. Full on some nights, a crescent-to-half on others.
- Test Mode has a **Time of day** switch in the phone's Settings to jump to sunrise, noon, sunset or night.

## Update 2026-12-22, late: things blow up
- **Cars.** Every car on the map takes damage: it smokes, catches fire, the driver jumps out and runs, and a few seconds later it goes off, flips, throws its doors, hood and wheels and leaves a burnt shell that keeps burning. Other traffic pulls out around the wreck. Cars, fuel drums and gas pumps standing close set each other off.
- **Real explosions.** Fire and smoke come from a fluid simulation made for this game, not from a cartoon puff. They light up the whole street, throw people (and you) through the air, leave scorch marks, set off car alarms and make the ground jump. The boom takes its time to reach you.
- **Grenades** (3 for $120): a dotted line shows where it lands, it bounces, and people who see it run. Works from the scooter.
- **RPG** ($1,800): one rocket at a time, with a smoke trail. Locks on to cars and follows them.
- **Sniper rifle** ($2,600): one shot drops anybody, two stop a car, goes through one person into the next, two zoom steps.
- **Better color.** Bright light now fades to white the way film does, and strong colors stay strong.

## Update 2026-12-22, the radio
- **Four stations, twelve songs**, all original and all made by the game itself while you play: The Block 98.5 (bells and 808s), Hot Grits 101 (dusty drums, warm keys), Low Tide 88.1 (slow ones for late nights) and Voltage 107.7 (for going sideways). About 25 minutes before anything repeats.
- **Tap the note in the top corner** to change the station or turn it off, even while riding. The new **Music** app has the stations, the next song and the volume.
- **The speaker is on your scooter**, so it fades when you walk away. Earbuds from a corner store take it with you. In the air the music goes under water and opens up again when you land.

## Update 2026-12-22, evening: Volt Cycles is open
- **Five more scooters to buy**, from $280 to $1,900: the Dash (quick off the line), the Street 2 (fat tires, potholes can't throw you), the Trick Pro (hops higher, spins faster), the Hauler (rides all day, keeps food hot, a box for bigger licks) and the Storm GT (30 mph before upgrades). They look different, ride different and glow in their own color at night.
- **The showroom.** Walk to the counter, flip through them on the turntable, drag to turn it, read what each one does in real mph and miles, and **take any of them out for a minute for free**.
- **They are yours to keep.** Each keeps its own motor, battery, tires and brakes from the garage. The ones you are not riding wait at your apartment on the charger. Swap at home, at the shop, or in the new **My stuff** app.
- **Things to wear and carry:** gold chain, shades, cap, beanie, and a duffel bag that holds 12. A cap or shades make it harder for customers to recognize you when you are hot; the chain brings in more followers.

## Update 2026-12-22, late night: shooting from the scooter
- **AIM and FIRE while you ride** with a pistol, a revolver or the micro SMG. One hand stays on the bars. The lock holds while they are ahead of you or beside you and lets go once they are behind you. Riding slow and straight keeps your shots together; speed, drifting and air spread them.
- **Police cars can be shot out.** Lock on to one that is chasing you. After about nine pistol rounds the engine smokes and quits, and the officers get out on foot. Wrecks are towed once you are far away.

## Update 2026-12-22, night: The Lick
- **Hit a house.** Every delivery fills the Notes app: cameras, dogs, cars, who is home and when. Pick a house you know, choose the back door (quiet, work the lock), the back window (quick, noisy) or the front door (three kicks, everybody hears), and whether Rios keeps watch for 20%.
- **Inside** you see the house from above, dark, with your torch on it. Furnished rooms, up to eleven kinds of things to take, and a bag that holds 8: a TV takes 5, a safe 6, a watch 1. Hold the button to take something. Sneak by pushing the stick a little; running, breaking glass and heavy things make noise.
- **Noise is what gets you caught.** If somebody is asleep in there they wake up, put the lights on and call it in. Then a clock runs until the police are at the door. Get out before that and lose them on the scooter; get caught or go down and the bag is gone.
- **Leave without being heard** and you are a Ghost: 15% more and no heat. Sell at Cash Express for half of what it is worth, more the better they know you. A house that was hit is left alone for 4 days, and may have a camera afterwards. New skill: Sneak.
- Days, people are at work but the street sees you. Nights, they are asleep in there. Some work nights.

## Update 2026-12-22, later: real shooting
- **You aim, you decide when to shoot.** An over-the-shoulder view with a crosshair in the exact middle of the screen, a lock that holds on to somebody while they move, health over their head, and a separate trigger. Bullets fly where the crosshair points and stop at walls, cars and whoever is in the way: 2.4 times the damage to the head, less to the legs (but it slows them down). Every gun spreads, kicks and reloads its own way, the Scout has a scope. A new skill, Aim, steadies your hands.
- **People who shoot back think.** They run for cover, duck, lean out for a few rounds, reload, drop to a knee, come around corners after you, limp when hit in the leg, and some run when it goes badly. Two of them shoot at a time. Their bullets are real too, so a car between you and them works for you as well.
- Point a gun at people on the street and they put their hands up, then run and call the police. An arc shows where you are being shot from.

## Update 2026-12-22: new look, tricks, respawning
- **New look, everywhere.** The renderer and every model were remade. Physically based surfaces, real shadows from the sun and street lamps, reflections on paint, glass and wet roads, drifting clouds, rain, lightning and puddles, film-style color. On a slow phone the picture shrinks by itself, and if that is not enough the graphics setting drops a level; pick one in Settings and it stays put. Houses with porches and siding, shops you can see into, leafy trees, grass that moves, new cars (taxis, coupes and box trucks too), new scooter, dogs and weapons.
- **People** are sculpted characters with faces, hair, clothes and hands. They walk, run, talk, film your tricks, dance, smoke, sit on benches, aim, fall and sit behind the wheel.
- **Real rooms.** The apartment, hospital, police station, restaurants, stores, barbershops and the garage are furnished places with their own light, windows, customers and clerks.
- **Tricks and skills.** Everything from V4 (spins, flips, tailwhips, barspins, manuals, grinds, drift, boost) now runs on a flick pad like Skate, plus grabs, supermans, nose manuals, handrails, gaps, car hops and close calls. Combos with a multiplier pay score, fill Juice and bring followers and a few dollars in tips. Four skills level up with use: Pop, Spin, Balance, Grit. Six spots keep their own records: Skate plaza, Dirt jumps, The Slab, The Gap, Home lot, North court. It is all in the phone's Tricks app.
- **No murder charge.** Going down is WASTED, getting caught is BUSTED. A few slow seconds, then you are outside the hospital (10% of your cash, at least $50) or the police station (20%, at least $75), never below $0. No time is lost, you keep your guns and gear, and your scooter is next to you. Saves are never wiped.
- **Saves.** V4 careers load as they are: money, story chapter, rep, garage parts, armor, clothes, stash.
- New loading pictures and phone wallpaper, taken with the new renderer (`art/`).

## What's in the game
- **City:** 8 x 7 blocks with two boulevards, traffic lights, 24 restaurants, police, hospital, the projects, a motel, a church, gas stations, warehouses, a junkyard, parks, and Volt Cycles. Day and night, clear days, showers and wet streets.
- **Work:** Runnr orders with pay, tips, timers, food that cools and star ratings. Street jobs with rep. Parcels for residents. A story of fifteen missions with choices and three endings. Rent, phone and food on a clock.
- **Scouting:** every drop notes cameras, dogs, cars and who is home.
- **Buildings:** ten kinds you can walk around in, with people, a real view out of the windows, and registers to rob.
- **Trouble:** knife, pistol, revolver, micro SMG, mini AR, shotgun, scout, sniper rifle, grenades and an RPG from the plug; cars, drums and gas pumps that blow up; punch, kick and guard; crews that shoot back; witnesses, heat, one to five police cars and officers on foot. Heat costs you stars.
- **Licks:** 188 houses to case, break into and empty, sold off at Cash Express.
- **Scooters:** six machines with their own speed, pickup, range, tires and tricks; battery and chargers, potholes; motor, battery, tire and brake upgrades at the garage; body armor.
- Three career slots and a Test Mode that saves nothing.

## Not built yet
Locks and theft, more tech, the gang and RICO, races.

## How it's built
- `src/*.js` are the modules, joined in the order listed in `build.py`: core (math, mesh builder), tex (surfaces baked on the graphics chip), art (signs, faces, leaves and labels painted at start-up), shaders, sky, gl (the renderer), kit (house and street parts), city, nav (ways around things on foot), cars, people, dogs, scooter, models, rooms (the interiors), tricks, player, traffic, peds, aim (pointing a gun, the lock, bullets), boom (everything that explodes), combat, runnr, lick (house licks), life (scooters you own, the showroom, clothes), audio, music (the radio: every sound and all the songs), fx, hud, shift (street jobs), inside (being in a building: walls, camera, people, the alarm), places (doors, routes, the map, what you can do in each room), living (residents, shops, home), story, main. `src/page.html`, `src/style.css` and `src/fonts.css` are the page.
- `src/ragdoll.js` is how bodies fall: eighteen points with weight, bones that keep their length and joints that only bend as far as they do.
- `src/assets_*.js` hold the sculpted cars, people and dogs. They are made by the programs in `tools/sculpt` (C++, no libraries): `g++ -std=c++17 -O3 -march=native -ffast-math -pthread people.cpp -o people && ./people`.
- `art/rooms.webp` are pictures of every kind of room, for the shop windows. `python3 tools/rooms/capture.py` takes them again after a change to `rooms.js`, `goods.js` or the light.
- `art/fx_*.webp` are the simulated explosions, fire and smoke. `tools/fx/blast.cpp` is the fluid simulation and `tools/fx/pack.py` packs its frames.
- `voice/*.mp3` and `src/assets_voice.js` are what people say. `tools/voice/render.py` makes them: it reads every line out of the source, works out how it is pronounced, lets [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0) say it, and writes down what the mouth does. Who has which voice is in `tools/voice/cast.json`. After changing a line, run it again, or that line is only there to read.
- `python3 build.py` joins `src/` and `art/` into `index.html`. To play you need that file, and the `voice` folder next to it if you want to hear anybody.

## Tests
- `node test/v2.js`, `node test/streets.js`, `node test/places.js` and `node test/living.js` check jobs, saves, traffic, jumping, fighting, routes, rooms and shops without a screen. `node test/story.js` lets a bot play all fifteen story missions with every answer (about eight minutes; `node test/story.js 3 4 0 -v` plays missions 4 and 5 only and tells you what it does).
- `node test/ragdoll.js` drops bodies in ten ways: bones keep their length, knees and hips bend the right way, everybody comes to rest.
- `node test/voice.js` checks the recordings against their list. `node test/story.js` says so if a line of the story has none.
- `node test/inside.js` walks through every kind of building: walls, camera, counters, the way out, and a robbery with the police coming in.
- `node test/lick.js` plays a lick from the notebook to the pawn shop, quiet and loud.
- `node test/life.js` buys, swaps and test rides scooters, times them against the speeds in the shop, and checks that saves keep all of it.
- `node test/music.js` makes every sound, checks each melody against its chords and plays all twelve songs through without a speaker.
- `node test/boom.js` blows up cars, drums, pumps and people, throws grenades, fires rockets, and sends traffic around a wreck.
- `node test/aim.js` checks free aim, auto aim, shots from the hip, bullets, cover and path finding.
- `node test/bump.js` rides into people, slow and hard, stays and rides off, and checks who fights, who shoots and who calls the police.
- `node test/remount.js` falls off the scooter 420 times all over the city and checks that you get back on.
- `node test/pacer.js` plays the slow-phone rules against made-up phones.
- `python3 test/shots.py out 1` (Python Playwright) plays the whole game on a phone-size screen and saves screenshots. The last number is the graphics setting.
- `python3 test/touch.py` plays with real touches.
