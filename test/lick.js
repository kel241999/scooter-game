// Run with node test/lick.js. A house lick from the notebook to the pawn shop, without pictures.
const assert = require('node:assert/strict');
const { G, document, store } = require('./stubs.js')(['kit', 'city', 'nav', 'rooms', 'tricks', 'player', 'traffic', 'peds', 'aim', 'boom', 'combat', 'runnr', 'shift', 'lick', 'inside']);
const C = G.city, P = G.player.S, B = G.combat, L = G.lick, R = G.runnr, dt = 1 / 60, said = [];
G.models = { cars: new Proxy({}, { get: () => ({ L: 4.6, W: 1.9 }) }), randomLook: () => ({ s: 1, sty: .3 }) }; document.body.classList = { add() { }, remove() { }, toggle() { } };
Object.assign(G, { extraSolids: () => [], input: {}, look: {}, settings: { lock: 1 }, simT: 0, on() { }, emit() { }, cam: { yaw: 0, base: 0 }, SKY: { W: { rain: 0 } }, hud: { toast: m => said.push(m), bubble() { }, outcome() { }, togglePhone() { }, banner() { } }, audio: new Proxy({}, { get: () => () => { } }), living: { state: {}, load() { }, panel(t, m, b) { G.panel = { t, m, b }; } } }); G.places = { clearPin() { } };
const I = G.inside, X = I.X0;
C.build(); B.init(); B.fighters.length = 0; G.traffic.cars.length = 0; G.slot = 1; R.st.story = 2;
const hour = h => { R.st.t = Math.floor(R.st.t / 86400) * 86400 + h * 3600; }, stand = (h, way) => { const w = h.ways[way]; Object.assign(P, { mode: 'walk', x: w.x, z: w.z, y: .15, h: 0, v: 0, fall: 0, flight: null, cuffed: false }); };
const out = s => { for (let i = 0; i < s / dt; i++) L.outside(dt); }, go = (s, i = {}) => { for (let k = 0; k < s / dt && L.inside; k++) { G.input = { mx: 0, my: 0, run: false, act: false, ...i }; G.camYaw = 0; G.player.update(dt, G.input); I.step(dt); } }, exit = () => { P.x = X + L.job.ox; P.z = L.job.oz; go(.2); const a = I.action(); assert.equal(a && a.label, 'LEAVE'); a.run(); };
const Q = G.ROOMS.get('crib', '0'), free = (x, z) => Math.abs(x) < 3.3 && z > -4.3 && z < 4.1 && !Q.solids.some(b => b.h > .45 && X + x > b.x0 - .29 && X + x < b.x1 + .29 && z > b.z0 - .29 && z < b.z1 + .29);
const work = (perfect = true) => { L.tap(); let n = 0; while (L.open && n++ < 6000) { const o = L.open; if (o.way === 'back') { if (perfect ? o.x > o.z.lo + .02 && o.x < o.z.lo + o.z.w - .02 : n % 20 === 0) L.tap(); } else if (o.act <= 0 && o.n < o.need) L.tap(); L.outside(dt); } return L.inside; };
const heist = (h, way, hr, eyes = false) => { B.st.heat = 0; B.st.wanted = false; B.st.callT = -1; hour(hr); L.start({ id: h.id, way, eyes }); stand(h, way); };

// every house has three ways in that you can stand at, and the back ones can be walked to from the street
let walk = 0; for (const h of C.houses) for (const k of ['back', 'window']) { const w = h.ways[k]; assert(![...C.query(w.x, w.z, .3)].some(b => b.k === 'house' && w.x > b.x0 && w.x < b.x1 && w.z > b.z0 && w.z < b.z1)); G.nav.step(); const p = G.nav.find(h.x, h.z, w.x, w.z), e = p && p[p.length - 1]; if (e && Math.hypot(e[0] - w.x, e[1] - w.z) < 1.6) walk++; }
assert(walk > C.houses.length * 2 * .85, walk + ' of ' + C.houses.length * 2);
// inside, everything can be reached from both doors
{ const S = .1, ok = new Set(), key = (i, j) => i * 1000 + j, start = [L.DOOR.front, L.DOOR.back, L.DOOR.window]; for (const d of start) assert(free(d[0], d[1]), 'you start in a free spot'); const q = [[Math.round(start[0][0] / S), Math.round(start[0][1] / S)]]; ok.add(key(...q[0])); while (q.length) { const [i, j] = q.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + a, J = j + b; if (ok.has(key(I, J)) || !free(I * S, J * S)) continue; ok.add(key(I, J)); q.push([I, J]); } }
  for (const d of start.slice(1)) assert(ok.has(key(Math.round(d[0] / S), Math.round(d[1] / S))), 'the back door is connected'); for (const id in L.LOOT) { const [x, , z] = L.LOOT[id].at; let best = 9; for (const k of ok) { const j = ((k % 1000) + 1500) % 1000 - 500, i = (k - j) / 1000; best = Math.min(best, Math.hypot(i * S - x, j * S - z)); } assert(best < 1.05, id + ' ' + best); } }
console.log('Ways in and everything inside can be reached:', walk, 'back ways');

const h = C.houses.find(h => h.sched && !h.dog && !h.night && L.stock(h).length >= 5), n = C.houses.find(h => h.night), s = L.stock(h); assert.deepEqual(L.stock(h), s); assert(L.haul(h) > 200 && L.haul(h, 3) < L.haul(h));
// the plan and the marker, and nobody breaks in while somebody is up
heist(h, 'back', 19.9); assert(L.awake(h)); assert.equal(L.target().z, h.ways.back.z); assert.equal(L.here().label, 'PICK THE LOCK'); L.tap(); assert(!L.open && /up in there/.test(said.at(-1))); hour(12); assert(!L.awake(h)); hour(1); assert(!L.awake(h)); hour(23.5); assert(!L.awake(n)); hour(7); assert(L.awake(n)); B.st.wanted = true; hour(12); L.tap(); assert(!L.open); 
// quiet: work the lock, sneak, take what fits, leave as a ghost with nobody after you
heist(h, 'back', 12); assert(work()); assert(L.job && !L.job.alarm && L.job.noise < 30 && L.job.sneak); { const z = P.z; go(1.5, { my: -1 }); assert(z - P.z > 1 && L.job.noise < 8, 'sneaking is quiet'); } const near = q => { const a = L.LOOT[q.id].at; let b = null, d = 9; for (let x = -3.3; x < 3.3; x += .1) for (let z = -4.3; z < 4.1; z += .1) { const e = Math.hypot(x - a[0], z - a[2]); if (e < d && free(x, z)) { d = e; b = [x, z]; } } P.x = X + b[0]; P.z = b[1]; P.v = 0; };
let got = 0; for (const q of s.filter(q => L.LOOT[q.id].s <= 2).slice(0, 3)) { near(q); go(.1); go(L.LOOT[q.id].t + .2, { act: true }); got++; go(1.2); } assert.equal(L.st.bag.length, got); assert(L.used() <= L.CAP); exit(); assert(!L.inside && !I.on && !B.st.wanted && B.st.heat === 0); assert.equal(L.st.ghosts, 1); assert(Math.hypot(P.x - h.ways.back.x, P.z - h.ways.back.z) < .01); assert(/cool down/.test(L.note(h.id)));
// the marker goes to the pawn shop, which pays part of the price
assert(/Cash Express/.test(L.target().label)); const cash = R.st.cash, worth = L.st.bag.reduce((a, q) => a + q.v, 0); L.sell({ name: 'Cash Express' }); G.panel.b[0][1](); assert.equal(R.st.cash - cash, Math.round(worth * .5)); assert.equal(L.st.bag.length, 0); assert.equal(L.target(), null); assert(L.rate() > .5);
console.log('Quiet lick, bag, ghost bonus and selling passed');

// loud: the front door brings the police, running wakes people, and a full bag stays full
heist(n, 'front', 23.5); assert(work()); assert(L.job.alarm && L.job.eta > 30); const eta = L.job.eta; go(1); assert(L.job.eta < eta); L.st.bag = [{ id: 'safe', n: 'Small safe', v: 500, s: 6 }]; { const q = { id: 'tv' }; L.job.loot = [{ ...L.LOOT.tv, id: 'tv', v: 200, gone: 0 }]; near(q); go(.1); go(4, { act: true }); assert.equal(L.st.bag.length, 1); assert(/No room/.test(said.join())); } go(120); assert(!L.inside, 'the police end it'); assert(B.st.wanted && B.st.heat >= 58); assert.equal(B.fighters.filter(f => f.kind === 'cop').length, 2);
// getting caught costs you the bag
assert.equal(L.st.bag.length, 1); B.arrested(); assert.equal(L.st.bag.length, 0); assert(!I.on); assert.equal(L.plan, null); B.overStep(5); B.fighters.length = 0;
const a = C.houses.find(q => q.id !== h.id && q.id !== n.id && !q.night && !q.dog); heist(a, 'back', 2); assert(work()); assert(L.job.who && !L.job.alarm); L.job.floor = 0; L.job.noise = 10; const t0 = L.job.t; let k = 0; while (L.inside && !L.job.alarm && k++ < 60 * 30) { P.x = X - .2; P.z = 1.0; go(dt, { run: true, my: 1 }); } assert(L.job.alarm, 'running wakes them'); assert(L.job.t - t0 < 8); assert(L.job.bed.awake); exit(); assert(B.st.wanted);
// slipping on the lock is loud, breaking the glass is louder, walking off drops it
B.st.wanted = false; heist(a, 'window', 2); L.st.done = {}; assert(work()); assert(L.job.noise >= 42); L.lost(); I.close(); heist(a, 'back', 2); L.tap(); for (let i = 0; i < 4; i++) { L.open.x = .99; L.open.z = { lo: .1, w: .1 }; L.tap(); } assert(L.open.noise >= 44); G.input = { mx: 1, my: 0 }; out(.5); assert(!L.open); G.input = {};
// saves
L.st.bag = [{ id: 'watch', n: 'Watch', v: 100, s: 1 }]; assert(G.save()); const keep = L.save(); L.st.bag = []; L.st.deals = 0; assert(G.load()); assert.equal(JSON.stringify(L.save()), JSON.stringify(keep));
console.log('Loud entry, waking people, police, a full bag, getting caught and saving passed');
