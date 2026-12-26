// Run with node test/bump.js. Riding into people: a bump is a bump, a hard hit is an accident until you ride off, and guns stay out of it.
const assert = require('node:assert/strict');
const { G } = require('./stubs.js')(['kit', 'city', 'nav', 'tricks', 'player', 'traffic', 'peds', 'aim', 'boom', 'combat']);
const C = G.city, P = G.player.S, B = G.combat, st = B.st, dt = 1 / 60, said = [], look = () => ({ s: 1, sty: .3, skin: [.1, .1, .1], shirt: [0, 0, 0] });
G.models = { cars: new Proxy({}, { get: () => ({ L: 4.6, W: 1.9 }) }), randomLook: look };
Object.assign(G, { extraSolids: () => [], TIME_SCALE: 15, input: {}, simT: 0, on() { }, look: { dx: 0, dy: 0, active: false }, settings: {}, save() { }, SKY: { W: { rain: 0 } }, hud: { toast: m => said.push(m), bubble() { }, outcome() { } }, runnr: { st: { cash: 100, log: [] }, day: () => 1, clock: () => '', hour: () => 14, onCrash() { } }, cam: { pitch: 0 } });
C.build(); B.init(); C.dogs.length = 0;
const x = C.xs[3], z = (C.zs[3] + C.zs[4]) / 2;
const ped = (a, b, o = {}) => Object.assign({ id: 1, li: 0, u: 0, x: x + a, z: z + b, h: 0, dir: 1, spd: 0, state: 'gawk', t: 1e9, phase: 0, look: look(), active: true, say: 0, down: 0, hp: 60, night: true }, o);
const crew = (a, b, w = 'pistol') => { const f = B.spawn({ team: 'north', x: x + a, z: z + b, weapon: w, look: look() }); f.home = { x: f.x, z: f.z, h: 0 }; return f; };
const fresh = () => { B.fighters.length = G.peds.list.length = G.traffic.cars.length = said.length = 0; Object.assign(st, { heat: 0, wanted: false, callT: -1, outcome: null, bump: null, calm: false, now: st.now + 500 }); Object.assign(P, { mode: 'ride', x, z, y: .02, h: 0, v: 0, fall: 0, inj: 0, rag: null, sled: null, air: false }); };
const run = (t, each) => { for (let i = 0; i < t / dt; i++) { G.simT += dt; G.input = {}; each && each(); G.peds.update(dt, 14); B.update(dt); } };
const hit = (o, v) => { P.fall = 0; P.v = v; P.x = o.x; P.z = o.z - .5; run(dt); };
const by = () => G.peds.list.push(ped(6, 3, { id: 2 }));   // somebody who sees it

// slow: they stumble, you stay up, nobody calls anybody
fresh(); let q = ped(0, 1); G.peds.list.push(q); by(); hit(q, 3.5); assert.equal(P.fall, 0); assert.notEqual(q.state, 'down'); assert(P.v < 2); P.v = 0; run(20); assert(st.heat === 0 && !st.wanted);
// hard, and you stay: no heat
fresh(); q = ped(0, 1, { spot: { x, z: z + 1, h: 0, y: .15 }, act: 'phone' }); G.peds.list.push(q); by(); hit(q, 9); assert(P.fall > 0); assert.equal(q.state, 'down'); assert(st.heat === 0 && st.bump); P.fall = 0; P.v = 0; run(6); assert(!st.bump && st.heat === 0 && !st.wanted); assert(said.some(m => /alright/.test(m)));
// hard, and you ride off: hit and run, and the police come
fresh(); q = ped(0, 1); G.peds.list.push(q); by(); hit(q, 9); P.fall = 0; P.z += 25; run(1); assert(st.heat >= 12); run(16, () => { P.inj = 0; }); assert(st.wanted);
// nobody around to see it, nobody to call it in
fresh(); q = ped(0, 1); G.peds.list.push(q); hit(q, 9); q.state = 'out'; P.fall = 0; P.z += 25; run(1); assert.equal(st.heat, 0);
// two people in a row is not an accident
fresh(); q = ped(0, 1); const q2 = ped(4, 1); G.peds.list.push(q, q2); by(); hit(q, 9); hit(q2, 9); assert(st.heat >= 14);
// slow into a crew: words. The third time he puts his hands up, and nobody else moves
fresh(); let a = crew(0, 1), b = crew(3, 1); hit(a, 3.5); P.v = 0; run(3); assert(a.state === 'idle' && b.state === 'idle' && st.heat === 0); hit(a, 3.5); P.v = 0; run(2); hit(a, 3.5); assert(a.state === 'hostile' && !a.weapon && b.state === 'idle');
// hard into a crew: he fights you, with his fists. No shots, no police, the rest watch
fresh(); a = crew(0, 1); b = crew(3, 1); const m = a.mag; hit(a, 9); assert(a.knock > 0 && a.state === 'hostile' && !a.weapon && b.state === 'idle'); P.fall = 0; P.v = 0; P.mode = 'walk'; run(12, () => { P.inj = 0; }); assert(b.state === 'idle' && a.mag === m && st.heat === 0 && !st.wanted);
// fists back are fine; walk off and he drops it, and has his gun again
B.damage(a, 9, P, 'head', { side: 0, k: 1 }); assert(a.fair && b.state === 'idle'); P.x += 30; run(4); assert(a.state !== 'hostile' && a.weapon === 'pistol');
// a weapon, or the same crew twice, and it is on
fresh(); a = crew(0, 1); b = crew(3, 1); hit(a, 9); B.damage(a, 20, P, 'body'); assert(a.weapon === 'pistol' && b.state === 'hostile');
fresh(); a = crew(0, 1); b = crew(3, 1); hit(a, 9); hit(b, 9); assert(a.weapon === 'pistol' && a.state === 'hostile' && b.state === 'hostile' && b.weapon === 'pistol');
// a walker with a temper leaves the crowd, fights with his fists and is gone once you are
fresh(); q = ped(0, 1); G.peds.list.push(q); hit(q, 9); q.mad = true; P.fall = 0; P.v = 0; run(3.5); const f = B.fighters[0]; assert(f && f.fair && f.state === 'hostile' && !f.weapon && B.fighters.length === 1); P.x += 60; run(1); assert(!B.fighters.length);
console.log('Bumps, accidents, hit and runs, crews and tempers passed');
