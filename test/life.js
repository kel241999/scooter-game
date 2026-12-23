// Run with node test/life.js. Scooters to buy, test rides, parts that stay with their machine, things to wear, and saves.
const assert = require('node:assert/strict');
const mods = ['kit', 'city', 'nav', 'tricks', 'player', 'traffic', 'peds', 'aim', 'boom', 'combat', 'runnr', 'shift', 'lick', 'life', 'rooms', 'inside', 'places'], said = [];
const boot = keep => {
  const x = require('./stubs.js')(mods), { G, document } = x; if (keep) for (const [k, v] of keep) x.store.set(k, v);
  G.models = { cars: new Proxy({}, { get: () => ({ L: 4.6, W: 1.9 }) }), randomLook: () => ({ s: 1, sty: .3 }) }; document.body.classList = { add() { }, remove() { }, toggle() { } };
  document.getElementById('deal').querySelector = () => ({ innerHTML: '' });
  Object.assign(G, { extraSolids: () => [], input: {}, look: {}, settings: { lock: 1 }, simT: 0, on() { }, emit() { }, cam: { yaw: 0, base: 0 }, SKY: { W: { rain: 0 } }, hud: { toast: m => said.push(m), bubble() { }, outcome() { }, togglePhone() { }, banner() { } }, audio: new Proxy({}, { get: () => () => { } }), living: { state: {}, load() { }, panel(t, m, b) { G.panel = { t, m, b }; } } });
  G.city.build(); G.combat.init(); G.combat.fighters.length = 0; G.traffic.cars.length = 0; G.slot = 1; G.runnr.st.story = 2; G.runnr.st.online = false; G.life.load(null); return x;
};
let { G, store } = boot(); const L = G.life, S = G.player.S, R = G.runnr.st, dt = 1 / 60, C = G.city, D = C.places.dealer, idle = { gas: 0, brake: 0, steer: 0, mx: 0, my: 0 };
const own = (g, k) => { g.life.st.own[k] = g.life.st.own[k] || { up: null, batt: 1 }; g.life.use(k); };
const road = (g, v = 0) => { const z = g.city.zs[3]; Object.assign(g.player.S, { mode: 'ride', x: 40, z: z + 2.6, y: 0, h: Math.PI / 2, v, vy: 0, air: false, fall: 0, inj: 0, batt: 1, rail: null, man: 0, drift: null, slip: 0, juice: 0, steer: 0 }); g.tricks.reset(); };

// the speed on the card is the speed on the street, and each one is what it says it is
const got = {}; const holes = C.potholes.splice(0);
for (const k of L.LIST) { own(G, k); assert.equal(L.kind, k); road(G); let top = 0; for (let i = 0; i < 26 / dt; i++) { S.batt = 1; G.player.update(dt, { ...idle, gas: 1 }); if (S.x > 560) S.x = 40; top = Math.max(top, S.v); } got[k] = +(top * 2.23694).toFixed(1); assert(Math.abs(got[k] - L.mph(L.CAT[k].s)) < 1.4, k + ' ' + got[k] + ' / ' + L.mph(L.CAT[k].s)); }
assert(got.storm > got.street + 5 && got.street > got.dash && got.dash > got.one + 1.5);
const hop = k => { own(G, k); road(G, 6); G.tricks.pop(S, 1); let top = 0; for (let i = 0; i < 70; i++) { G.player.update(dt, idle); top = Math.max(top, S.y); } return top; }; const h1 = hop('one'), h2 = hop('trick'); assert(h2 > h1 * 1.18, 'hop ' + h1 + ' ' + h2);
C.potholes.push({ x: 60, z: C.zs[3] + 2.6, r: .45 }); const hole = k => { own(G, k); road(G, 9); for (let i = 0; i < 200; i++) G.player.update(dt, { ...idle, gas: 1 }); return S.fall > 0 || S.crashes; };
S.crashes = 0; assert(hole('one')); S.crashes = 0; S.fall = 0; S.rag = null; assert(!hole('street')); assert(!hole('storm')); C.potholes.length = 0; C.potholes.push(...holes);
for (const k of L.LIST) { const s = L.CAT[k].s; assert(L.miles(s) >= 2 && L.miles(s) < 14, k + ' ' + L.miles(s)); }
// off the pavement you are slower, but not by much, and being hurt never slows the scooter
const surf = C.surface; for (const k of L.LIST) { own(G, k); const fast = (on, inj) => { C.surface = () => on; road(G); let top = 0; for (let i = 0; i < 16 / dt; i++) { S.batt = 1; S.inj = inj; G.player.update(dt, { ...idle, gas: 1 }); if (S.x > 560) S.x = 40; top = Math.max(top, S.v); } return top; }, a = fast('road', 0), b = fast('grass', 0); C.surface = surf; assert(b > a * .76 && b < a * .88, k + ' on grass ' + (b / a).toFixed(2)); assert(Math.abs(fast('road', 70) - a) < .05, k + ' hurt'); C.surface = surf; }
console.log('Speeds in mph', JSON.stringify(got), 'and hops', h1.toFixed(2), h2.toFixed(2), 'passed');

// buying
{ ({ G, store } = boot()); const L = G.life, S = G.player.S, R = G.runnr.st, D = G.city.places.dealer, free = (x, z) => ![...G.city.query(x, z, .4)].some(b => b.h > .3 && x > b.x0 - .3 && x < b.x1 + .3 && z > b.z0 - .3 && z < b.z1 + .3);
  Object.assign(S, { mode: 'walk', x: D.x, z: D.z, fall: 0 }); assert.equal(G.places.near().type, 'dealer'); S.up.motor = 2; S.batt = .4; const first = S.up;
  R.cash = 100; assert(!L.buy('dash', D) && R.cash === 100); R.cash = 900; assert(L.buy('street', D)); assert.equal(R.cash, 340); assert.equal(L.kind, 'street'); assert.deepEqual({ ...S.up }, { battery: 0, motor: 0, tires: 0, brakes: 0 }); assert.equal(S.batt, 1); assert(!L.buy('street', D));
  const SC = G.player.SC; assert(Math.hypot(SC.x - D.x, SC.z - D.z) < 3.6 && free(SC.x, SC.z), 'parked by the door');
  S.up.tires = 1; assert(L.use('one', G.city.home)); assert.equal(S.up, first); assert.equal(S.up.motor, 2); assert.equal(S.batt, 1, 'charged at home'); assert(Math.hypot(SC.x - G.city.home.x, SC.z - G.city.home.z) < 3.6 && free(SC.x, SC.z)); assert(L.use('street')); assert.equal(S.up.tires, 1);
  // a test ride: somebody else's machine, nothing of yours changes, and it is over after a while
  S.batt = .6; Object.assign(SC, { x: 9, z: 9 }); L.testRide('storm'); assert(L.trial && L.kind === 'storm' && S.mode === 'ride' && S.batt === 1 && S.up.tires === 0); assert(/Test ride/.test(G.runnr.target().label)); assert(G.save()); let d = JSON.parse(store.get('scoot.save1')); assert.equal(d.life.cur, 'street'); assert.equal(d.p.up.tires, 1); assert.equal(d.p.batt, .6); assert.equal(d.p.sc.x, 9);
  for (let i = 0; i < 80 / dt && L.trial; i++) L.tick(dt); assert(!L.trial && L.kind === 'street' && S.up.tires === 1 && S.batt === .6 && SC.x === 9 && S.mode === 'walk'); { const q = G.inside.spot(); assert(Math.hypot(q.x - D.x, q.z - D.z) < 1); } if (G.places.room) { L.hide(); G.places.leave(); }
  L.testRide('dash'); G.combat.st.outcome = 'wasted'; L.tick(dt); assert(!L.trial && L.kind === 'street' && SC.x === 9); G.combat.st.outcome = null;
  // things to wear and carry
  R.cash = 1000; const again = () => { }, buy = (at, n) => { const b = L.goods(at, again).find(q => q[0].startsWith(n)); assert(b, n); b[1](); };
  buy('style', 'Cap'); assert.equal(G.player.look.hs, 'h_cap'); buy('style', 'Beanie'); assert.equal(G.player.look.hs, 'h_bean'); assert(!L.on('cap') && L.on('bean')); buy('style', 'Take off beanie'); assert.equal(G.player.look.hs, 'h_fade'); buy('style', 'Shades'); buy('pawn', 'Gold chain'); assert(G.player.look.shades && G.player.look.rope); assert.equal(L.room(), 0); buy('market', 'Duffel'); assert.equal(L.room(), 4); assert.equal(R.cash, 1000 - 18 - 15 - 25 - 160 - 90); L.st.own.haul = { up: null, batt: 1 }; L.use('haul'); assert.equal(L.room(), 8); assert.equal(L.goods('market', again).map(q => q[0]).join(), 'Earbuds · $45');
  // it all comes back after closing the game
  L.use('street'); S.batt = .5; assert(G.save()); d = boot(store); assert(d.G.load()); const q = d.G.life; assert.equal(q.kind, 'street'); assert.equal(d.G.player.S.up.tires, 1); assert.equal(q.st.own.one.up.motor, 2); assert(q.on('shades', 'chain') && d.G.player.look.rope && q.has('duffel')); q.use('one'); assert.equal(d.G.player.S.up.motor, 2);
  // a career from before there was anything to buy keeps its parts
  const o = JSON.parse(store.get('scoot.save1')); delete o.life; o.p.up = { battery: 1, motor: 3, tires: 0, brakes: 2 }; const m = new Map([['scoot.save1', JSON.stringify(o)]]), e = boot(m); assert(e.G.load()); assert.equal(e.G.life.kind, 'one'); assert.equal(e.G.player.S.up.motor, 3); e.G.runnr.st.cash = 5000; assert(e.G.life.buy('storm', e.G.city.places.dealer)); e.G.life.use('one'); assert.equal(e.G.player.S.up.motor, 3);
  console.log('Buying, swapping, test rides, things to wear and saves passed'); }
