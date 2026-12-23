/* Falls off the scooter hundreds of times, all over the city, and checks that you always get back on by yourself: node test/remount.js */
const assert = require('node:assert/strict');
const { G } = require('./stubs.js')(['kit', 'city', 'nav', 'tricks', 'player', 'traffic', 'peds', 'aim', 'boom', 'combat']);
G.SKY = { W: { rain: 0 } }; G.runnr = { day: () => 1, hour: () => 12, st: { cash: 100 }, onCrash() { } }; G.audio = new Proxy({}, { get: () => () => { } }); G.fx = new Proxy({}, { get: () => () => { } }); G.hud = new Proxy({}, { get: () => () => { } }); G.emit = () => { }; G.extraSolids = () => []; G.TIME_SCALE = G.TIME_SCALE || 60; G.input = {}; G.simT = 0;
G.city.build(); const C = G.city, P = G.player.S, dt = 1 / 60, idle = { gas: 0, brake: 0, steer: 0, mx: 0, my: 0 }, R = G.rng(77);
const inside = (x, z, r = .1) => [...C.query(x, z, 1)].some(b => b.h > .45 && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r), hyp = Math.hypot;
const step = inp => { G.nav.step(); G.player.update(dt, inp); G.simT += dt; };
/* one fall. go: what happens. Returns how long it took and how fast you ever moved while on your feet */
function fall(x, z, h, v, go, inp = idle) {
  G.player.place(x, z, h); P.mode = 'ride'; P.inj = 0; P.v = v; go(); assert(P.fall > 0 && P.rag, 'did not fall'); let t = 0, fast = 0, ph = 0, h0 = P.h;
  while (P.fall > 0) { const r = P.rag, a = r && [r.x, r.z, r.ph, P.x]; step(inp); t += dt; assert(t < 9, `never got back on: ${[x, z, h, v].map(q => q.toFixed(2))} stuck in step ${P.rag && P.rag.ph}`); assert(Number.isFinite(P.x + P.z + P.h)); if (a && P.rag && a[2] > 0 && P.rag.ph === a[2] && Math.abs(a[3] - P.x) < .5) fast = Math.max(fast, hyp(P.rag.x - a[0], P.rag.z - a[1]) / dt); if (P.rag) { assert(P.rag.ph >= ph); ph = P.rag.ph; } }
  assert(!P.rag && !P.sled && P.mode === 'ride' && P.v === 0 && P.lean === 0); return { t, fast, turned: Math.abs(G.angDiff(h0, P.h)) };
}
const B = C.bounds(), spots = []; while (spots.length < 420) { const x = B.x0 + R() * (B.x1 - B.x0), z = B.z0 + R() * (B.z1 - B.z0); if (!inside(x, z, .5) && x > 4 && z > 4) spots.push([x, z]); }
let n = 0, sum = 0, worst = 0, stuck = 0, blocked = 0, fast = 0;
for (const [x, z] of spots) {
  const h = R() * 6.28, v = 3 + R() * 11, q = n % 3 === 2, r = fall(x, z, h, v, q ? () => G.player.thrown((R() - .5) * 14, 4, (R() - .5) * 14) : () => G.player.crash(v, 'wall')); n++; sum += r.t; worst = Math.max(worst, r.t); fast = Math.max(fast, r.fast); if (inside(P.x, P.z, .05)) blocked++;
  const a = [P.x, P.z]; for (let i = 0; i < 90; i++) step({ ...idle, gas: 1 }); if (P.fall <= 0 && hyp(P.x - a[0], P.z - a[1]) < 1.2) stuck++;
}
console.log(`${n} falls: ${(sum / n).toFixed(2)} s on average, longest ${worst.toFixed(2)} s, fastest on foot ${fast.toFixed(1)} m/s, ${blocked} ended inside something, ${stuck} could not ride off`);
assert(sum / n < 4 && worst < 7.5 && fast < 8 && blocked === 0 && stuck <= n * .01);
{ // on an open road you go on the way you were going, and GAS makes it quicker
  const z = C.zs[3] + 2.6, a = fall(60, z, Math.PI / 2, 9, () => G.player.crash(6, 'pothole')), b = fall(60, z, Math.PI / 2, 9, () => G.player.crash(6, 'pothole'), { ...idle, gas: 1 }); assert(a.turned < .01 && b.turned < .01); assert(b.t < a.t - .3 && a.t < 3.8, a.t + ' ' + b.t); console.log(`open road: ${a.t.toFixed(2)} s, with GAS held ${b.t.toFixed(2)} s, same heading`);
}
{ // when it is over you stay down
  G.player.place(60, C.zs[3] + 2.6, 0); P.mode = 'ride'; P.v = 8; G.player.crash(8, 'wall'); G.combat.st.outcome = 'wasted'; for (let i = 0; i < 400; i++) step(idle); assert(P.fall > 0 && P.rag && P.rag.ph === 0); G.combat.st.outcome = null; console.log('Wasted: you stay down. Passed');
}
