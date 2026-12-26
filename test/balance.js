// Run with node test/balance.js [tries]. How hard are the fights? Three kinds of player go through every fight of the story many times:
// hold: keeps the button down and nothing else. ok: sees half of the punches coming, takes cover when hurt. good: sees most of them.
const N = +process.argv[2] || 40, { G } = require('./stubs.js')(['kit', 'city', 'nav', 'tricks', 'player', 'traffic', 'peds', 'aim', 'boom', 'combat']);
const C = G.city, P = G.player.S, B = G.combat, dt = 1 / 60, H = Math.hypot;
G.models = { cars: new Proxy({}, { get: (t, k) => t[k] || (t[k] = { L: 4.6, W: 1.9, wr: .33, zf: 1.4, zr: -1.3, wx: .8, wheel: [{}, {}], rims: [{ near: {}, far: {}, hub: {} }] }) }), randomLook: () => ({ s: 1, sty: .3, skin: [.1, .1, .1] }) }; G.PEOPLE = { jolt() { }, randomLook: () => ({ s: 1, sty: .3 }) }; G.CARS = G.CARS || {};
Object.assign(G, { TIME_SCALE: 15, input: {}, simT: 0, on() { }, emit() { }, look: { dx: 0, dy: 0, active: false }, settings: {}, save() { }, SKY: { W: { rain: 0 } }, places: { room: null }, lick: { inside: null, lost() { } }, hud: { toast() { }, bubble() { }, outcome() { } }, runnr: { onCrash() { }, st: { cash: 500, log: [] }, isHome: () => true, clock: () => '', day: () => 1, hour: () => 13 } });
C.build(); G.extraSolids = () => []; B.init(); B.setTest(false); G.traffic.spawn(46, 5); G.traffic.cars.length = 0; G.peds.list = [];
const free = (x, z) => { for (let r = 0; r < 10; r += .6) for (let k = 0; k < 12; k++) { const a = k * .5236 + r, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r; if (G.nav.at(X, Z)) return [X, Z]; } return [x, z]; };
const SCENES = {
  'Late Fee: cousins': { me: [153, 333], L: [0, 1, 2].map(i => [150 + Math.sin(i * 2.1 + .5) * 15, 330 + Math.cos(i * 2.1 + .5) * 15, null, 74 + i * 8]) },
  'Wrong Block: fists': { me: [38, 421.6], L: [[35.2, 416.6, null, 78], [37.2, 413.8, null, 84], [41.4, 414.6, 'knife', 74]] },
  'Wrong Block: guns': { me: [38, 421.6], gun: 'pistol', vest: 80, L: [[48, 399, 'pistol', 80], [52, 408, 'pistol', 80], [24, 397, 'pistol', 80], [51, 425, 'smg', 74], [38, 394, 'pistol', 84]] },
  'Put In Work: yard': { me: [543, 76], gun: 'pistol', vest: 80, L: [[547, 60, 'pistol', 74], [558, 51, 'pistol', 74], [536, 48, 'smg', 74], [566, 63.5, 'pistol', 74]] },
  'Taken: Kash': { me: [300, 400], gun: 'pistol', vest: 80, L: [[302.4, 418, 'pistol', 84], [297.6, 418.6, 'pistol', 84], [302.6, 414.2, 'smg', 84], [297.4, 421.2, 'shotgun', 84], [300, 422.4, 'ar', 250]] },
  'Last Payment: 1': { me: [551, 502.6], gun: 'pistol', vest: 80, L: [[556, 494, 'pistol', 80], [548, 493, 'pistol', 80], [563, 500, 'smg', 80], [530.5, 498, 'pistol', 80], [566, 510, 'pistol', 80]] },
  'Last Payment: 2': { me: [543, 508], gun: 'pistol', vest: 80, L: [[522, 490.5, 'pistol', 84], [560, 490.5, 'shotgun', 84], [569, 493, 'ar', 84], [553, 490.5, 'pistol', 84], [516, 500, 'smg', 84], [545, 494, 'pistol', 84]] },
  'Last Payment: Vance': { me: [543, 508], gun: 'pistol', vest: 80, L: [[562, 491.5, 'revolver', 255], [556, 491, 'pistol', 80], [568, 496, 'pistol', 80]] }
};
const SEE = { hold: 0, ok: .5, good: .85 };
function fight(S, who) {
  const [mx, mz] = free(...S.me); G.aim.reset(); B.fighters.length = 0; Object.assign(B.st, { outcome: null, armor: 0, vest: null, foe: null, calm: true, heat: 0, wanted: false, swing: 0, reload: 0, cool: 0, dodge: null, dodgeT: 0, dodgeC: 0, counterT: 0, chainUntil: 0, slowT: 0 });
  Object.assign(P, { mode: 'walk', x: mx, z: mz, y: C.groundY(mx, mz), v: 0, fall: 0, toss: null, inj: 0, flight: null, lift: 0, cuffed: false, rag: null }); if (S.vest) B.wear('street', S.vest);
  B.inv.cur = S.gun || 'fists'; if (S.gun) { B.inv.owned[S.gun] = true; B.inv.mag[S.gun] = B.W[S.gun].mag; B.inv.ammo[S.gun] = 75; }
  const L = S.L.map(([x, z, weapon, hp]) => { const q = free(x, z), f = B.spawn({ state: 'hostile', story: true, x: q[0], z: q[1], h: 0, hp, weapon, boss: hp > 200 }); f.bad = true; return f; }); P.h = G.camYaw = Math.atan2(L[0].x - P.x, L[0].z - P.z);
  let t = 0, act = null, actT = 0, tap = 0, hide = false; const seen = new Set(); let fresh = 0;
  for (; t < 240 && !B.st.outcome; t += dt) {
    const u = L.filter(f => !f.out && !f.gone); if (!u.length) break; for (const f of u) { f.calm = 0; if (f.state !== 'hostile' && f.state !== 'chase') f.state = 'hostile'; }
    const near = B.st.foe || u.reduce((a, b) => H(a.x - P.x, a.z - P.z) < H(b.x - P.x, b.z - P.z) ? a : b), d = H(near.x - P.x, near.z - P.z), to = Math.atan2(near.x - P.x, near.z - P.z), I = { fire: false, tapFire: false, run: false, guard: false, steer: 0, gas: 0, brake: 0, mx: 0, my: 0, lean: 0, aimTap: false, duckTap: false };
    if (!S.gun) {
      G.camYaw += G.angDiff(G.camYaw, B.st.foe ? P.aimH : to) * Math.min(1, dt * 5.5); const rel = G.angDiff(G.camYaw, to);
      for (const f of u) { if (f.wind > 0 && !seen.has(f)) { seen.add(f); if (H(f.x - P.x, f.z - P.z) < 2.6 && Math.random() < SEE[who]) { act = Math.random() < .6 ? 'guard' : 'dodge'; actT = .18 + Math.random() * .22; } } else if (!(f.wind > 0)) seen.delete(f); }   // a thumb needs a fifth of a second, or two
      if (act) { actT -= dt; if (actT <= 0) { if (act === 'guard') { I.guard = true; if (actT < -.4) act = null; } else { I.jump = true; act = null; } } } else { I.fire = d < 2.6; }
      if (d > 1.4) { I.mx = -Math.sin(rel); I.my = Math.cos(rel); }
    } else {
      const A = G.aim.A; tap -= dt; if (!A.on && tap <= 0) { I.aimTap = true; tap = .12; } else if (A.on && !A.auto && tap <= 0) { I.aimTap = true; tap = .5; }
      const hurt = P.inj > (who === 'ok' ? 55 : 40); if (who !== 'hold' && A.on) { if ((hurt || B.st.reload > 0) !== hide) { hide = !hide; I.duckTap = true; } }
      if (A.lock) { if (!(who !== 'hold' && hide && hurt && B.st.calmT < 3)) { if (who === 'hold') I.fire = true; else if ((fresh -= dt) <= 0) { I.tapFire = I.fire = true; fresh = who === 'good' ? .27 : .34; } } } else { A.yaw += G.angDiff(A.yaw, to) * Math.min(1, dt * 4); G.camYaw = A.yaw; if (d > 22 || t > 20) { const r = G.angDiff(G.camYaw, to); I.mx = -Math.sin(r); I.my = Math.cos(r); } }
      if (who !== 'hold' && A.lock && !hide) I.mx = Math.sin(t * .9) > 0 ? .8 : -.8;
    }
    G.input = I; G.simT += dt; G.player.update(dt, G.input); B.update(dt); G.boom.update && G.boom.update(dt); if (G.cam) G.cam.pitch = 0;
  }
  return { won: L.every(f => f.out), t, inj: P.inj, left: L.filter(f => !f.out).length };
}
const out = {}, only = process.argv[3];
for (const [name, S] of Object.entries(SCENES)) { if (only && !name.includes(only)) continue; let row = name.padEnd(22); out[name] = {}; for (const who of ['hold', 'ok', 'good']) { const r = Array.from({ length: N }, () => fight(S, who)), w = r.filter(q => q.won), k = w.length / N; out[name][who] = k; row += `  ${who} ${String(Math.round(k * 100)).padStart(3)}% ${(w.reduce((s, q) => s + q.t, 0) / (w.length || 1)).toFixed(0).padStart(3)}s hurt ${(w.reduce((s, q) => s + q.inj, 0) / (w.length || 1)).toFixed(0).padStart(2)}${w.length < N ? ' left ' + (r.filter(q => !q.won).reduce((s, q) => s + q.left, 0) / (N - w.length)).toFixed(1) : '         '} |`; } console.log(row); }
module.exports = out;
