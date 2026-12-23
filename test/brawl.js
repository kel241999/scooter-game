// Run with node test/brawl.js. Fist fights: people take turns, step in, land punches when the arm gets there, back off, block, and
// the police on foot are slower than you.
const assert = require('node:assert/strict');
const { G } = require('./stubs.js')(['kit', 'city', 'nav', 'tricks', 'player', 'traffic', 'peds', 'aim', 'boom', 'combat']);
const C = G.city, P = G.player.S, B = G.combat, dt = 1 / 60, jolts = [];
G.models = { cars: new Proxy({}, { get: (t, k) => t[k] || (t[k] = { L: 4.6, W: 1.9, wr: .33, zf: 1.4, zr: -1.3, wx: .8, wheel: [{}, {}] }) }), randomLook: () => ({ s: 1, sty: .3 }) };
G.PEOPLE = { jolt: (o, a, k, z) => jolts.push([o, a, k, z]) };
Object.assign(G, { TIME_SCALE: 15, input: {}, simT: 0, on() { }, emit() { }, look: { dx: 0, dy: 0, active: false }, settings: { lock: 1 }, save() { }, SKY: { W: { rain: 0 } }, places: { room: null }, lick: { inside: null, lost() { } }, hud: { toast() { }, bubble() { }, outcome() { } }, runnr: { onCrash() { }, st: { cash: 500, log: [] }, isHome: () => true, clock: () => '', day: () => 1, hour: () => 13 } });
C.build(); G.extraSolids = () => []; B.init(); B.setTest(true); G.traffic.spawn(46, 5); G.traffic.cars.length = 0; G.peds.list = []; B.inv.cur = 'fists';
const Z = (C.zs[3] + C.zs[4]) / 2, X = C.xs[3], dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const step = (n, inp = {}, f) => { for (let i = 0; i < n; i++) { G.input = Object.assign({ fire: false, tapFire: false, run: false, steer: 0, gas: 0, brake: 0, mx: 0, my: 0, lean: 0 }, inp); G.simT += dt; if (!B.st.outcome) G.player.update(dt, G.input); B.update(dt); f && f(i); } };
const at = (x, z, h = 0) => { Object.assign(P, { mode: 'walk', x, z, y: C.groundY(x, z), h, v: 0, fall: 0, toss: null, inj: 0, flight: null, lift: 0, cuffed: false }); G.camYaw = h; B.st.outcome = null; B.st.armor = 0; G.aim.reset(); };
const person = (x, z, o = {}) => { const f = Object.assign({ kind: 'crew', team: 'north', x: X + x, z: Z + z, y: .02, h: Math.PI, v: 0, hp: 100, maxHp: 100, state: 'hostile', t: 0, cool: 0, say: 9, aimT: 0, phase: Math.random() * 6, out: false, down: 0, outT: 0, gone: false, mag: 0, stagger: 0, swing: 0, arrestT: 0, low: 0, limp: 0, tough: 0, relT: 0, tac: null, weapon: null, home: { x: X, z: Z, h: 0 }, look: { s: 1, sty: .3 } }, o); B.fighters.push(f); return f; };

// four of them: never more than two swinging at once, everybody gets a turn, hits land with the arm out, and they step back out of reach in between
at(X, Z); B.fighters.length = 0; const four = [[0, 3], [2, 2.5], [-2, 2.5], [0, -3]].map(([x, z]) => person(x, z)); let most = 0, hurt = 0, last = 0, moves = new Set(), far = 0, n = 0; const swung = new Set();
step(1500, {}, () => { const s = four.filter(f => f.swing > 0); most = Math.max(most, s.length); s.forEach(f => { swung.add(f); moves.add(f.mv); }); if (P.inj > last) { hurt++; const near = four.filter(f => f.swing > 0 && dist(f, P) < 1.65); assert(near.length, 'nobody close enough to have landed that'); } P.inj = Math.min(P.inj, 40); last = P.inj; n++; far += four.filter(f => dist(f, P) > 1.4).length / 4; });
assert(most <= 2, most + ' at once'); assert(swung.size >= 3, 'turns: ' + swung.size); assert(hurt > 5, 'hits ' + hurt); assert(moves.size >= 5, [...moves].join()); assert(far / n > .4, 'they keep their distance between turns ' + (far / n).toFixed(2)); assert(jolts.some(j => j[0] === P)); console.log('Four against one: turns, ' + [...moves].join(', ') + ', ' + hurt + ' hits in 25 s: passed');

// walk away from a punch that has started: it misses
at(X, Z); B.fighters.length = 0; let missed = 0, tries = 0; for (let k = 0; k < 12; k++) { at(X, Z); B.fighters.length = 0; const f = person(0, 1.0); let g = 0; while (f.swing <= 0 && g++ < 400) step(1); if (f.swing <= 0) continue; tries++; P.inj = 0; P.x += 2.2; step(30); if (P.inj === 0) missed++; } assert(tries > 6 && missed === tries, missed + '/' + tries); console.log('Stepping out of the way works: passed');

// hands up: most of it is stopped
{ at(X, Z); B.fighters.length = 0; const f = person(0, 1.0); let a = 0, b = 0; const run = guard => { at(X, Z); let s = 0, h = 0; for (let i = 0; i < 900; i++) { const q = P.inj; step(1, { guard }); P.h = Math.atan2(f.x - P.x, f.z - P.z); if (P.inj > q) { s += P.inj - q; h++; } P.inj = 0; f.hp = 100; f.out = false; } return s / Math.max(h, 1); }; a = run(false); b = run(true); assert(b < a * .35, a.toFixed(1) + ' ' + b.toFixed(1)); console.log('Guard: ' + a.toFixed(1) + ' a hit down to ' + b.toFixed(1) + ': passed'); }

// your own combo: five different moves, the last one a kick, they get knocked back and can go down
{ at(X, Z); B.fighters.length = 0; const f = person(0, 1.3, { hp: 60, maxHp: 60 }); const seen = new Set(); let z0 = f.z, moved = 0; step(170, { fire: true }, () => { if (B.st.swing > 0) seen.add(B.st.move); moved = Math.max(moved, f.z - z0); }); assert(seen.size >= 4, [...seen].join()); assert(f.out || f.hp < 40); assert(moved > .12, 'pushed ' + moved.toFixed(2)); console.log('Your combo: ' + [...seen].join(', ') + ': passed'); }

// police on foot: you can outrun them, and they get tired. Walking away does not work
{ const cop = { kind: 'cop', team: 'cop', state: 'chase', weapon: 'pistol', z: Z }; for (const [mode, inp, gap] of [['run', { my: 1, run: true }, 14], ['walk', { my: 1 }, -3]]) { at(X, C.zs[1] + 8, 0); B.fighters.length = 0; const f = person(0, 0, cop); f.x = P.x + .5; f.z = P.z - 5; B.st.wanted = true; B.st.heat = 30; const d0 = dist(f, P); let top = 0; step(480, inp, () => { B.st.heat = 30; B.st.wanted = true; f.arrestT = 0; G.camYaw = 0; top = Math.max(top, f.vs || 0); }); const g = dist(f, P) - d0; assert(gap > 0 ? g > gap * .6 : g < gap * .5, mode + ' gap ' + g.toFixed(1)); assert(top <= 4.35, 'top speed ' + top.toFixed(2)); } console.log('Police on foot can be outrun, not outwalked: passed'); }
