// Run with node test/aim.js. Aiming, the lock, bullets, cover and finding a way around things, in the real city without pictures.
const assert = require('node:assert/strict');
const { G } = require('./stubs.js')(['kit', 'city', 'nav', 'tricks', 'player', 'traffic', 'peds', 'aim', 'boom', 'combat']);
const C = G.city, P = G.player.S, B = G.combat, A = G.aim.A, dt = 1 / 60;
G.models = { cars: new Proxy({}, { get: () => ({ L: 4.6, W: 1.9 }) }), randomLook: () => ({ s: 1, sty: .3, skin: [.1, .1, .1], shirt: [0, 0, 0] }) };
Object.assign(G, { extraSolids: () => [], TIME_SCALE: 15, input: {}, simT: 0, on() { }, look: { dx: 0, dy: 0, active: false }, settings: {}, save() { }, SKY: { W: { rain: 0 } }, hud: { toast() { }, bubble() { }, outcome() { } }, runnr: { st: { cash: 100, log: [] }, day: () => 1, clock: () => '', hour: () => 14 }, cam: { pitch: 0 } });
C.build(); B.init(); B.setTest(true); G.traffic.cars.length = 0; B.fighters.length = 0; G.peds.list.length = 0;

// an open stretch of road, and people on it that do not walk off
const road = { x: C.xs[3], z: (C.zs[3] + C.zs[4]) / 2 }, person = (x, z, o = {}) => { const f = Object.assign({ kind: 'crew', team: 'north', x: road.x + x, z: road.z + z, y: .02, h: Math.PI, v: 0, hp: 100, maxHp: 100, state: 'hostile', t: 0, cool: 1e9, say: 9, aimT: 0, phase: 0, out: false, down: 0, outT: 0, gone: false, weapon: 'knife', mag: 0, stagger: 0, swing: 0, arrestT: 0, low: 0, limp: 0, tough: 0, relT: 0, tac: null, home: { x: road.x + x, z: road.z + z, h: 0 }, look: { s: 1, sty: .3 } }, o); return f; };
const put = (gun, ...who) => { B.fighters.length = 0; B.fighters.push(...who); G.peds.list.length = 0; G.aim.reset(); Object.assign(P, { mode: 'walk', x: road.x, z: road.z, y: .02, h: 0, v: 0, fall: 0, inj: 0, flight: null, lift: 0, cuffed: false }); G.camYaw = 0; Object.assign(B.st, { reload: 0, cool: 0, heat: 0, wanted: false, callT: -1, outcome: null, armor: 0 }); B.inv.cur = gun; B.inv.mag[gun] = B.W[gun].mag; B.inv.ammo[gun] = 200; };
const hold = new Map(), step = (t, inp = {}) => { const n = Math.round(t / dt); for (let i = 0; i < n; i++) { G.input = { fire: false, tapFire: false, run: false, ...inp, ...(i ? { aimTap: false, aimDrop: false, duckTap: false, tapFire: false } : {}) }; G.simT += dt; for (const f of B.fighters) { hold.set(f, [f.x, f.z]); f.cool = 1e9; } B.update(dt); if (A.k) G.aim.view(dt); for (const f of B.fighters) if (f.pin !== false && hold.has(f)) [f.x, f.z] = hold.get(f); if (P.mode === 'ride') G.camYaw = P.h; else if (A.on) G.camYaw = A.yaw; } };
const mag = () => B.inv.mag[B.inv.cur];
/* two quick taps on AIM: auto aim. Then t seconds more */
const auto = (t = 0) => { step(.1, { aimTap: true }); step(Math.max(dt, t), { aimTap: true }); };
const sure = f => { const s = B.W.pistol.sp; B.W.pistol.sp = 0; step(.6); try { return f(); } finally { B.W.pistol.sp = s; } };   // no spread

// AIM raises the gun and leaves the pointing to you: it never locks on by itself, not even right next to somebody, and it never shoots
let foe = person(1, 14), other = person(-6, 14); put('pistol', foe, other); step(.02, { aimTap: true }); assert(A.on && !A.lock && !A.auto); step(2); assert(A.on && !A.lock); assert.equal(mag(), 15); { const y = A.yaw, q = A.pitch; G.aim.look(100, -50); step(.05); assert(A.yaw < y - .2 && A.pitch > q + .1 && !A.lock, 'a drag moves it'); }
// another tap puts it down, once it is clear that no second one is coming. A drag that starts on the button does not
step(.2, { aimTap: true }); assert(A.on); step(.3); assert(!A.on); step(1, { aimTap: true }); assert(A.on); step(.1, { aimTap: true, aimHeld: true }); step(.5, { aimHeld: true, aimDrag: true }); step(1, { aimDrag: true }); assert(A.on, 'you were turning, not tapping'); step(.2, { aimTap: true, aimHeld: true }); step(.4); assert(!A.on);
// let go of the mouse button and it goes down at once
step(1, { aimTap: true }); assert(A.on); step(dt, { aimDrop: true }); assert(!A.on);
// two quick taps lock on, two more and you aim by yourself again, and one puts the gun down from there too
put('pistol', foe, other); auto(); assert(A.on && A.auto && A.lock === foe); step(1); auto(); assert(A.on && !A.auto && !A.lock); step(1); assert(A.on && !A.lock); auto(); assert.equal(A.lock, foe); step(1); step(.5, { aimTap: true }); assert(!A.on && !A.auto);
// Settings: always, or never
G.settings.autoaim = 1; put('pistol', foe, other); step(.5, { aimTap: true }); assert(A.auto && A.lock === foe); G.settings.autoaim = 2; put('pistol', foe, other); auto(.1); assert(!A.lock && !A.auto); step(1); G.settings.autoaim = 0;
put('pistol', foe, other); auto(); step(2); assert.equal(mag(), 15); assert.equal(A.who, foe); assert.equal(A.part, 'body');
// the middle of the picture is the line the bullet takes
{ const v = G.aim.view(dt), d = [0, 1, 2].map(i => (v.at[i] - v.eye[i]) / 10), t = ((A.point[0] - v.eye[0]) * d[0] + (A.point[1] - v.eye[1]) * d[1] + (A.point[2] - v.eye[2]) * d[2]); for (let i = 0; i < 3; i++) assert(Math.abs(v.eye[i] + d[i] * t - A.point[i]) < 1e-3); }
// one tap, one shot. Held, it keeps going at the gun's own pace, and stops when you let go
step(.4, { tapFire: true }); assert.equal(mag(), 14); step(1, { fire: true }); assert(mag() <= 11 && mag() >= 9, mag()); { const m = mag(); step(1); assert.equal(mag(), m); }
// FIRE with the gun down: from the hip. No aiming, no lock, the camera stays where it is, one shot a tap, and a second later the gun hangs down again
put('pistol', person(0, 6, { hp: 1e6 })); { const y = G.camYaw = .02; step(.05, { tapFire: true }); assert(!A.on && !A.lock); assert.equal(mag(), 15); step(.3); assert.equal(mag(), 14); assert(P.hip && !P.aiming && !A.on && A.k === 0 && G.camYaw === y); step(1); assert(!P.hip && !A.on); step(5); assert.equal(mag(), 14); }
// held, it keeps going. Close by it hits, far away it mostly does not
{ const rate = (gun, d) => { const f = person(0, d, { hp: 1e9, maxHp: 1e9 }); let hit = 0, n = 0; for (let k = 0; k < 14; k++) { put(gun, f); f.hp = 1e9; const h0 = f.hp; let last = h0, m = mag(); while (mag() > 1) { step(dt, { fire: true }); if (mag() !== m) { m = mag(); n++; if (f.hp < last) hit++; last = f.hp; } } } return hit / n; }, near = rate('smg', 4), far = rate('smg', 32); console.log('from the hip: ' + Math.round(near * 100) + '% hits at 4 m, ' + Math.round(far * 100) + '% at 32 m'); assert(near > .6 && far < .3); }
// it goes where you look, not where somebody is, and works while you walk
put('pistol', person(0, 8, { hp: 1e6, maxHp: 1e6 })); G.camYaw = 1.2; step(.4, { tapFire: true }); assert.equal(B.fighters[0].hp, 1e6); assert(Math.abs(P.aimH - 1.2) < .2);
// up for the head, down for the legs
const dmg = drag => { const f = person(1, 14, { hp: 1000, maxHp: 1000 }); put('pistol', f); auto(.6); if (drag) { G.aim.look(0, drag); step(.5); } sure(() => step(.1, { tapFire: true })); return [1000 - f.hp, A.part, f]; };
const body = dmg(0), head = dmg(-64), legs = dmg(64); assert.equal(body[1], 'body'); assert.equal(head[1], 'head'); assert.equal(legs[1], 'legs'); assert(Math.abs(head[0] / body[0] - 2.4) < .01 && Math.abs(legs[0] / body[0] - .65) < .01); assert(legs[2].limp > 0 && !body[2].limp);
// a pull to the side takes the next person on that side, and lets go when there is nobody
foe = person(0, 14); other = person(-4, 14); put('pistol', foe, other); auto(.6); assert.equal(A.lock, foe); G.aim.look(40, 0); step(.02); assert.equal(A.lock, foe); G.look.active = true; G.aim.look(30, 0); assert.equal(A.lock, other); G.aim.look(70, 0); assert.equal(A.lock, null); G.look.active = false;
// somebody goes down: on to the next one who is after you, never to a bystander
foe = person(0, 12); other = person(3, 15); put('pistol', foe, other); G.peds.list.push({ active: true, state: 'walk', x: road.x - 1, z: road.z + 12, hp: 60, look: { s: 1 }, h: 0, say: 9 }); auto(.5); assert.equal(A.lock, foe); foe.out = true; step(.6); assert.equal(A.lock, other); other.out = true; step(1.5); assert.equal(A.lock, null); assert(A.on);
// RUN puts the gun away
put('pistol', person(1, 14)); step(1.5, { aimTap: true }); assert(A.on && !A.lock); step(.1, { run: true }); assert(!A.on);
put('pistol', person(1, 14)); step(.02, { aimTap: true, run: true }); step(.3, { run: true }); assert(A.on, 'RUN was already down when AIM was tapped'); step(.05); step(.05, { run: true }); assert(!A.on);
// a crew member held at gunpoint gets a warning's worth of time, a walker puts his hands up
{ const q = person(0, 8, { state: 'idle', weapon: null }); put('pistol', q); auto(.1); step(.8); assert.equal(q.state, 'idle'); step(1.2); assert.notEqual(q.state, 'idle'); const w = { active: true, state: 'walk', x: road.x, z: road.z + 7, hp: 60, look: { s: 1 }, h: 0, say: 9 }; put('pistol'); G.peds.list.push(w); auto(1); assert.equal(w.state, 'hands'); }
console.log('Aim, lock, one shot a tap, head and legs, switching and letting go passed');

// walls stop bullets, and so do cars up to their windows
const car = C.parked.find(c => { const v = Math.abs(Math.sin(c.ry)) < .5; return v && G.nav.at(c.x + 1.7, c.z) && G.nav.at(c.x - 4, c.z) && G.nav.at(c.x - 8, c.z) && G.nav.at(c.x - 1.75, c.z) && G.nav.at(c.x + 9, c.z) && G.aim.clear([c.x - 8, 1.5, c.z], [c.x + 9, 1.4, c.z]); }); assert(car, 'a parked car with room on both sides');
const y = C.groundY(car.x + 1.7, car.z); { const o = [car.x - 8, 1.45, car.z], aim = h => { const d = [9.7, h - 1.45, 0], l = Math.hypot(...d); return G.aim.trace(o, d.map(v => v / l), 30); }; B.fighters.length = 0; const f = person(0, 0); Object.assign(f, { x: car.x + 1.7, z: car.z, y }); B.fighters.push(f); assert.equal(aim(y + 1.3).who, f); f.low = 1; assert.equal(aim(y + .8).k, 'car'); }
const house = C.cols.find(b => b.k === 'house'); { const z = (house.z0 + house.z1) / 2, h = G.aim.trace([house.x0 - 5, 1.5, z], [1, 0, 0], 60); assert.equal(h.k !== 'person' && h.t < 5.1, true); assert(!G.aim.clear([house.x0 - 5, 1.5, z], [house.x1 + 5, 1.5, z])); }
// ducked behind a car you are out of sight. FIRE brings you up for the shot and then you drop again
foe = person(0, 0); put('pistol', foe); Object.assign(foe, { x: car.x + 9, z: car.z, y: C.groundY(car.x + 9, car.z) }); {
  assert(G.aim.clear([car.x - 1.7, 1.5, car.z], [foe.x, 1.4, foe.z]), 'a clear shot over the car'); Object.assign(P, { x: car.x - 1.75, z: car.z, y: C.groundY(car.x - 1.75, car.z), h: Math.PI / 2 }); G.camYaw = Math.PI / 2; auto(.6); assert.equal(A.lock, foe); step(.6, { duckTap: true }); assert(A.tuck && A.low > .95); step(.02, { tapFire: true }); assert.equal(mag(), 15); step(.4); assert.equal(mag(), 14); step(1.4); assert(A.tuck && A.low > .95); }
console.log('Walls, cars and ducking passed');

// from the scooter: one-handed guns only, a lock in front or to the side, one shot a tap
const ride = (gun, ...who) => { put(gun, ...who); Object.assign(P, { mode: 'ride', v: 6, air: false, rail: null, drift: null, th: null }); G.camYaw = 0; };
foe = person(5, 12, { hp: 1000, maxHp: 1000 }); ride('pistol', foe); auto(); assert(A.on && A.ride && A.lock === foe); step(1); assert.equal(mag(), 15); assert.equal(A.who, foe); sure(() => step(.4, { tapFire: true })); assert.equal(mag(), 14); assert.equal(foe.hp, 970); assert(Math.abs(P.aimH - Math.atan2(5, 12)) < .05);
P.mode = 'walk'; step(.05); assert(!A.on, 'getting off puts the gun down'); for (const k of ['ar', 'shotgun', 'scout']) { ride(k, person(5, 12)); auto(.3); step(.3, { fire: true }); assert(!A.on); assert.equal(mag(), B.W[k].mag); }
ride('smg', person(1, -14)); auto(.3); assert(A.on && A.auto && !A.lock, 'nobody behind you'); ride('smg', person(0, 12), person(1, -14)); auto(.3); assert(A.lock); B.fighters[0].x = P.x - 1; B.fighters[0].z = P.z - 12; B.fighters[0].pin = false; step(1.5); assert.notEqual(A.lock, B.fighters[0]);
// a police car that is after you: lock on, shoot it up, it stops and somebody gets out. Far away it is towed and goes back to work
{ const car = { type: 'police', police: true, unit: true, hp: 210, maxHp: 210, pts: [], x: road.x + 3, z: road.z + 16, h: Math.PI, v: 5, hold: 0, L: 4.6, W: 1.9, mode: 'pursue', lights: true }; G.traffic.cars.push(car); const rs = G.traffic.respawn, rl = G.traffic.release; G.traffic.respawn = () => { car.back = 1; }; G.traffic.release = () => { }; ride('revolver'); B.st.wanted = true; B.st.heat = 50; auto(.4); assert.equal(A.lock, car); assert.equal(A.who, car); const w = B.W.revolver.sp; B.W.revolver.sp = 0; let n = 0; while (!car.flat && n++ < 12) { B.st.wanted = true; car.mode = 'pursue'; car.deployed = false; step(.7, { tapFire: true }); } B.W.revolver.sp = w; assert.equal(n, 4); assert.equal(car.mode, 'parked'); assert(B.fighters.some(f => f.kind === 'cop')); step(.6); assert.notEqual(A.lock, car); B.fighters.length = 0; B.st.wanted = false; B.st.heat = 0; P.x += 200; step(1); assert(car.back && !car.flat && !car.unit); G.traffic.cars.length = 0; Object.assign(G.traffic, { respawn: rs, release: rl }); B.st.wanted = false; B.st.heat = 0; P.mode = 'walk'; }
// aiming by yourself from the scooter: the gun points at what is in the middle of the picture. FIRE alone shoots straight ahead
{ const f = person(-3, 14, { hp: 1e6, maxHp: 1e6 }), look = (x, y, z) => { G.cam.eye = [P.x - .6, P.y + 2, P.z - 4.2]; G.cam.at = [f.x + x, f.y + y, f.z + z]; }; ride('pistol', f); G.cam.pitch = 0; look(0, 1.2, 0); step(.5, { aimTap: true }); assert(A.on && !A.lock && A.mid); assert.equal(A.who, f, 'the middle of the picture'); sure(() => { look(0, 1.2, 0); step(.3, { tapFire: true }); }); assert(f.hp < 1e6); look(3, 1.2, 0); step(.3); assert.notEqual(A.who, f); step(.5, { aimTap: true }); assert(!A.on); f.x = road.x; f.z = road.z + 7; f.hp = 1e6; ride('smg', f); hold.clear(); let n = 0; while (f.hp === 1e6 && n++ < 40) step(.1, { fire: true }); assert(f.hp < 1e6 && !A.on && A.hip > 0); ride('ar', f); step(.4, { fire: true }); assert.equal(mag(), B.W.ar.mag, 'long guns need both hands'); delete G.cam.eye; P.mode = 'walk'; }
console.log('Shooting from the scooter and shooting out police cars passed');

// people who shoot back find spots that really hide them
let spots = 0; for (const hg of C.hangouts) for (let a = 0; a < 6; a += 1) { const x = hg.x + Math.sin(a) * 13, z = hg.z + Math.cos(a) * 13; if (!G.nav.at(x, z)) continue; Object.assign(P, { x, z, y: C.groundY(x, z), low: 0 }); const c = B.cover({ x: hg.x, z: hg.z, y: .16, weapon: 'pistol' }); if (!c) continue; spots++; assert(!G.aim.clear([P.x, P.y + 1.45, P.z], [c.x, .16 + (c.low ? .75 : 1.3), c.z], 0)); assert(G.aim.clear([c.X, 1.55, c.Z], [P.x, P.y + 1.28, P.z])); assert(G.nav.at(c.x, c.z)); } assert(spots > 40, spots);
// and a way round a house, with every leg of it clear
let ways = 0; for (const b of C.cols.filter(b => b.k === 'house').slice(0, 60)) { const z = (b.z0 + b.z1) / 2, a = [b.x0 - 1.2, z], e = [b.x1 + 1.2, z]; if (!G.nav.at(...a) || !G.nav.at(...e)) continue; G.nav.step(); const w = G.nav.find(...a, ...e); assert(w && w.length); if (Math.hypot(w[w.length - 1][0] - e[0], w[w.length - 1][1] - e[1]) > .8) continue; let [x, q] = a; for (const p of w) { assert(G.nav.direct(x, q, ...p)); [x, q] = p; } assert(w.length > 1); ways++; } assert(ways > 15, ways);
console.log(spots, 'hiding spots and', ways, 'ways around houses passed');
