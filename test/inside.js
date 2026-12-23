// Run with node test/inside.js. Every building from the inside: walking, walls, the camera, the counter, the way out, and what
// happens when you rob the place. No pictures.
const assert = require('node:assert/strict');
const { G, document, elements } = require('./stubs.js')(['kit', 'city', 'nav', 'rooms', 'tricks', 'player', 'traffic', 'peds', 'aim', 'boom', 'combat', 'runnr', 'shift', 'lick', 'inside', 'places']);
const said = [], cls = new Set(); document.body.classList = { add: c => cls.add(c), remove: c => cls.delete(c), toggle() { } };
G.models = { cars: new Proxy({}, { get: () => ({ L: 4.6, W: 1.9 }) }), randomLook: () => ({ s: 1, sty: .3, skin: [.1, .1, .1] }), fx: {}, weapons: {} };
Object.assign(G, { extraSolids: () => [], input: {}, look: {}, settings: { lock: 1 }, simT: 0, on() { }, emit() { }, cam: { yaw: 0, base: 0 }, SKY: { W: { rain: 0 } }, hud: { toast: m => said.push(m), bubble() { }, outcome() { }, togglePhone() { }, banner() { } }, audio: new Proxy({}, { get: () => () => { } }), living: { state: {}, load() { }, counter: (r, p) => { G.menu = [r.type, p]; } } });
G.PEOPLE.randomLook = () => ({ s: 1, sty: .3, skin: [.1, .1, .1] });
const C = G.city, P = G.player.S, B = G.combat, I = G.inside, X = I.X0, dt = 1 / 60; C.build(); B.init(); B.fighters.length = 0; G.traffic.cars.length = 0; G.slot = 1; G.runnr.st.story = 2; G.runnr.st.t = 13 * 3600;
const tick = (i = {}) => { G.input = { mx: 0, my: 0, run: false, fire: false, ...i }; G.nav.step(); if (I.on) { G.player.update(dt, G.input); I.step(dt); B.update(dt); } G.simT += dt; };
const run = (s, i) => { for (let k = 0; k < s / dt; k++) tick(typeof i === 'function' ? i() : i); };
/* walk there the way a player would, around the furniture */
const walk = (x, z, r = .35, t = 14) => { for (let k = 0; k < t / dt; k++) { if (Math.hypot(P.x - X - x, P.z - z) < r) return true; G.nav.step(); const p = G.nav.find(P.x, P.z, X + x, z), q = p && p[0] || [X + x, z], a = Math.atan2(q[0] - P.x, q[1] - P.z) - G.cam.yaw; G.camYaw = G.cam.yaw; tick({ mx: -Math.sin(a), my: Math.cos(a) }); } return false; };
const doors = [C.home && { ...C.home, type: 'home' }, { ...C.places.hospital, type: 'clinic' }, { ...C.places.police, type: 'desk' }, C.places.dealer, ...C.places.shops, ...C.restaurants.map(r => ({ ...r, type: 'cafe' }))], seen = {};
const enter = d => { Object.assign(P, { mode: 'walk', x: d.x, z: d.z, y: .16, h: Math.PI, v: 0, fall: 0, inj: 0 }); B.st.heat = 0; B.st.wanted = false; G.places.enter(G.places.near()); };

let boxes = 0, n = 0; const town = G.peds.list;
for (const d of doors) {
  const id = d.type + (d.type === 'cafe' ? /Mart|Quick/.test(d.name) : ''); if (seen[id]) continue; seen[id] = 1; n++;
  enter(d); assert(I.on && G.places.room && cls.has('inside'), id + ' lets you in'); assert(P.x < -1500 && G.peds.list === I.on.people && G.peds.list !== town); boxes = Math.max(boxes, I.on.q.solids.length);
  assert(![...C.query(P.x, P.z, .3)].some(b => b.h > .45), id + ': you start in a free spot'); assert.equal(C.surface(P.x, P.z), 'floor');
  // the counter, the way out, and nothing but floor under you
  if (d.type !== 'home') { assert(walk(0, 1.05), id + ': the counter can be reached'); run(.6, {}); const a = I.action(); assert(a && a.label !== 'EXIT', id + ' ' + JSON.stringify(a)); assert.equal(I.on.people.filter(o => o.staff).length, 1); }
  else for (const [x, z, , want] of [[-1.7, 1.5, 0, 'BED'], [2.1, 2.7, 0, 'KITCHEN'], [2.3, -3.3, 0, 'WARDROBE']]) { assert(walk(x, z, .45), 'home: ' + want); run(.3, {}); assert.equal(I.action().label, want); I.action().run(); assert.equal(G.menu[0], 'home'); }
  // nobody gets through a wall, whichever way they push
  let a = 0; for (let k = 0; k < 20 / dt; k++) { if (k % 45 === 0) a = Math.random() * 6.28; tick({ mx: Math.sin(a), my: Math.cos(a), run: true, jump: k % 200 === 0 }); if (!I.on) break; assert(Math.abs(P.x - X) < 3.32 && P.z > -4.33 && P.z < 4.13, id + ' ' + [P.x - X, P.z]); }
  // and neither does the camera
  for (let k = 0; k < 400; k++) { P.x = X + (Math.random() - .5) * 6.4; P.z = -4.2 + Math.random() * 8.2; if (I.on.q.solids.some(b => b.h > 1.2 && P.x > b.x0 - .3 && P.x < b.x1 + .3 && P.z > b.z0 - .3 && P.z < b.z1 + .3)) continue; const y = Math.random() * 6.28, c = Object.assign(G.cam, { yaw: y, base: 0, cut: true, eye: [P.x - Math.sin(y) * 2.5, 1.74 + Math.random() * 1.4, P.z - Math.cos(y) * 2.5], at: [P.x, 1.2, P.z] }); I.lens(c, 1); assert(Math.abs(c.eye[0] - X) < 3.6 && c.eye[2] > -4.6 && c.eye[2] < 4.4 && c.eye[1] < 3 && c.eye[1] > .2, id + ' camera ' + c.eye.map(v => v.toFixed(2))); assert(!I.on.q.solids.some(b => b.h > 1.6 && c.eye[1] < b.h && c.eye[0] > b.x0 && c.eye[0] < b.x1 && c.eye[2] > b.z0 && c.eye[2] < b.z1), id + ': the camera is not in a cupboard'); }
  G.cam.yaw = 0; const e = I.on.q.exit; Object.assign(P, { x: X + I.on.q.way[0], z: I.on.q.way[1], v: 0, fall: 0, flight: null, lift: 0 }); I.on.police = -1; I.on.back = 0; B.st.heat = 0; assert(walk(e[0], e[1], .75), id + ': the way out'); run(.3, {}); assert.equal(I.action().label, 'EXIT'); I.action().run(); assert(!I.on && !G.places.room && !cls.has('inside')); assert(Math.hypot(P.x - d.x, P.z - d.z) < .01); assert(G.peds.list === town);
}
console.log(n + ' kinds of building: walls, camera, counters and doors passed. Up to ' + boxes + ' solid boxes in a room');

// a gun on whoever works the register: hands up, the money on the counter, the police on their way
const shop = C.places.shops.find(s => s.type === 'market'), cash = G.runnr.st.cash; B.give('pistol', 60, true); B.inv.cur = 'pistol'; enter(shop); run(.6, {}); assert(walk(0, .9));
{ const clerk = I.on.people.find(o => o.staff); G.camYaw = 0; tick({ aimTap: true }); run(.1, {}); tick({ aimTap: true }); run(1.6, {}); assert.equal(G.aim.A.lock, clerk); assert.equal(clerk.state, 'hands'); assert(I.on.police > 0, 'somebody hits the alarm'); for (let k = 0; k < 12 / dt && !I.on.bag; k++) tick({}); assert(I.on.bag, 'the money is on the counter'); const v = I.on.bag.v; tick({ aimTap: true }); walk(I.on.bag.x - X, 1.05); for (let k = 0; k < 40 && I.on.bag; k++) run(.1, {}); assert.equal(G.runnr.st.cash - cash, v); assert(I.shut[Math.round(shop.x) + ',' + Math.round(shop.z)] > G.runnr.st.t); }
// stay too long and they walk in
for (let k = 0; k < 30 / dt && !I.on.came; k++) tick({}); assert.equal(I.on.came, 1); assert.equal(B.fighters.filter(f => f.kind === 'cop' && f.x < -1500).length, 2); { const f = B.fighters[0], z0 = f.z; P.inj = 0; run(1.2, () => { P.inj = 0; return {}; }); assert(f.z > z0 + .4, 'they come at you'); assert(f.z < 1.6 && Math.abs(f.x - X) < 3.4); }
// out of there: wanted, officers on the street, and nobody left behind in the room
B.st.outcome = null; P.fall = 0; P.inj = 0; Object.assign(P, { x: X, z: -3.6 }); run(.1, {}); I.leave(); assert(!I.on && B.st.wanted && B.st.heat >= 40); assert(!B.fighters.some(f => f.x < -1500)); assert.equal(B.fighters.filter(f => f.kind === 'cop').length, 2); B.fighters.length = 0;
// the next visit they throw you out, and the police are on their way again
enter(shop); assert(I.on.angry && I.action() == null); run(4, {}); assert(I.on.police > 0); I.close(); assert(I.save()[Math.round(shop.x) + ',' + Math.round(shop.z)]);
// going down in a shop puts you outside the hospital, not in the shop
B.st.heat = 0; B.st.wanted = false; G.runnr.st.t += 9 * 3600; enter(shop); assert(!I.on.angry); P.inj = 100; B.knockedOut(); B.overStep(5); assert(!I.on && P.x > 0 && G.peds.list === town && Math.hypot(P.x - C.places.hospital.x, P.z - C.places.hospital.z) < 3);
console.log('Robbery, the alarm, police walking in, getting out, being thrown out and going down in a shop passed');
