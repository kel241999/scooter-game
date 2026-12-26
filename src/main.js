/* main: weather and light, the camera, actions (doors, charge, sleep, talk), what gets drawn, the frame loop,
   the title screen, choosing a save and start-up. */
G.events = {};
G.on = (e, f) => (G.events[e] = G.events[e] || []).push(f);
G.emit = (e, d) => (G.events[e] || []).forEach(f => f(d));
G.settings = { gfx: matchMedia('(pointer:coarse)').matches ? 0 : 2, vol: .7, weather: 'auto' };
try { Object.assign(G.settings, JSON.parse(localStorage.getItem('scoot.settings') || '{}')); } catch (e) { }
if (!G.settings.smooth) { G.settings.smooth = 1; if (matchMedia('(pointer:coarse)').matches && !window.HOLD) { G.settings.gfx = 0; G.settings.own = false; } }   // Smooth is new: every phone starts on it once
G.saveSettings = () => { try { localStorage.setItem('scoot.settings', JSON.stringify(G.settings)); } catch (e) { } };
G.simT = 0; G.clockMs = 0;

/* ---------- weather: the sky module works it out from the day; Settings can pin it. Lightning in heavy rain ---------- */
G.wet = 0;
let bolt = -1, boltT = 6;
function atmosphere(dt, hour) {
  const W = G.SKY.W, w = G.settings.weather; if (!W.fixed) W.force = w === 'rain' ? { cover: .95, rain: .85 } : w === 'clear' ? { cover: .3, rain: 0 } : null;
  G.SKY.weather(G.runnr.day(), hour, Math.max(dt, .0001)); G.wet = W.wet; const env = G.SKY.env(hour);
  if (W.rain > .6 && dt > .001 && (boltT -= dt) < 0) { boltT = 9 + Math.random() * 22; bolt = .5; const d = .4 + Math.random() * 2.6; setTimeout(() => G.audio.thunder && G.audio.thunder(d), d * 1000); }
  env.bolt = bolt > -.4; if (bolt > -.4) bolt -= dt;
  if (bolt > 0) { const k = Math.max(0, Math.sin(bolt * 34)) * bolt * G.lerp(1.6, .5, env.night); for (let i = 0; i < 3; i++) { const c = [.6, .72, 1][i] * k; env.sh[i] += c * .28; env.cldA[i] += c * .5; env.cldC[i] += c * .4; env.dayC[i] += c * .5; } }
  return env;
}
G.atmos = atmosphere;

/* ---------- camera: follows behind, drag to look around. While a gun is up aim.js decides where it goes ---------- */
const cam = G.cam = { eye: [0, 3, -5], at: [0, 1, 0], fov: 1.0, yaw: 0, pitch: 0, focus: [0, 0, 0], dist: 4, lookT: 9, side: 0, up: [0, 1, 0], roll: 0, base: 0, fol: [0, 3, -5] };
/* Follow something that moves, and do it the same way however long a picture took. Going "a part of the way" every picture leaves the camera at another
   distance whenever one comes late, so the scooter jerked back and forth in front of you and looked smeared. was, now: where the thing was and is, k: how fast */
const trail = (at, was, now, k, dt) => { k /= 1 - k / 60; const e = Math.exp(-k * dt), v = (now - was) / (k * dt); return now + (at - was + v) * e - v; };
function updateCamera(dt) {
  const P = G.player.S, walk = P.mode === 'walk', tall = innerHeight > innerWidth, AM = G.aim.A;
  if (AM.on && (walk || AM.lock)) { if (G.look.dx || G.look.dy) G.aim.look(G.look.dx, G.look.dy); G.look.dx = G.look.dy = 0; if (walk) { cam.yaw = AM.yaw; cam.pitch += (G.clamp(-AM.pitch * .5, -.3, .5) - cam.pitch) * Math.min(1, dt * 6); cam.lookT = 0; } else cam.lookT = 9; }
  // locked on to somebody with your fists: the camera stays on him, a sideways drag goes to the next one
  const foe = walk && !AM.on && P.aiming ? G.combat.st.foe : null; if (foe) { if (G.look.dx) G.combat.lookFoe(G.look.dx); cam.pitch = G.clamp(cam.pitch + G.look.dy * .004, -.34, .62); G.look.dx = G.look.dy = 0; cam.lookT = 9; }
  // aiming by yourself from the scooter: the picture stays where you point it, and turns with the scooter
  const own = AM.on && !walk && !AM.lock; if (own) cam.yaw += G.angDiff(cam.ph == null ? P.h : cam.ph, P.h); cam.ph = P.h;
  if (!own) cam.level = .6; else if (cam.level > 0) { cam.level = G.look.dx || G.look.dy ? 0 : cam.level - dt; cam.pitch += (-.13 - cam.pitch) * Math.min(1, dt * 8); }   // it starts out level, not on the road in front of the wheel
  if (G.look.dx || G.look.dy) { const k = own ? .6 * (G.settings.aimSpeed || 1) : 1; cam.yaw -= G.look.dx * .0065 * k; cam.pitch = G.clamp(cam.pitch + G.look.dy * .004 * k, -.34, .62); G.look.dx = G.look.dy = 0; cam.lookT = 0; }
  { const o = foe ? (G.angDiff(P.aimH, cam.yaw) < 0 ? -.40 : .40) : 0; cam.off = foe && cam.off ? cam.off : o; }   // from a little to the side, so you do not stand in front of him
  cam.lookT += dt; if (G.photo) cam.lookT = 0; const air = !walk && P.air, fell = !walk && P.fall > 0 ? P.rag : null;
  if ((foe || !G.look.active) && cam.lookT > (walk ? 1.0 : .5)) {
    let target = null;
    if (walk) { if (P.aiming) target = P.aimH + cam.off; else if (Math.abs(P.v) > .6 && !P.hip) target = P.h; }
    else target = own ? null : AM.on && AM.lock ? P.h + G.clamp(G.angDiff(P.h, AM.yaw), -1.25, 1.25) * .66 : P.v < -.2 ? null : P.drift ? P.th - P.slip * .35 : P.h;   // shooting from the scooter: look between the road and the target
    if (target != null) { const a = -G.angDiff(cam.yaw, target); cam.yaw += trail(a, cam.yt == null ? 0 : -G.angDiff(cam.yt, target), 0, walk ? (foe ? 5.5 : P.aiming ? 7 : 1.7) : (fell ? fell.ph > 2 ? 2.2 : .3 : air ? 2 : P.drift ? 3.4 : 4.8), dt) - a; } cam.yt = target;
    if (!own) cam.pitch += (0 - cam.pitch) * Math.min(1, dt * 1.2);
  } else cam.yt = null;
  G.camYaw = cam.yaw - (foe ? cam.off * Math.max(0, 1 - Math.abs(G.angDiff(cam.yaw, P.aimH + cam.off)) / .5) : 0);   // up on the stick is still towards him
  const sp = Math.max(0, P.v), k = Math.min(1, sp / 16);
  const IN = G.inside.on; let dist = walk ? (foe ? 3.5 : P.aiming ? 2.7 : 3.4) : 4.25 + k * 1.15 + (air ? .8 : 0) + (P.boosting ? .5 : 0) - (AM.on ? .7 : 0), hgt = walk ? 1.86 : 2.02 - k * .30 + (air ? .4 : 0); if (IN) { dist = P.aiming && !foe ? 2.0 : 2.5; hgt = 1.74; } if (tall) { dist *= IN ? 1.12 : 1.22; hgt *= IN ? 1.05 : 1.12; }
  // off the scooter: keep you and the scooter in the picture, and come back to it with you
  const c = fell || P, gap = fell ? Math.min(12, Math.hypot(c.x - P.x, c.z - P.z)) : 0; cam.fk = fell ? (cam.fk || 0) + ((fell.ph > 2 ? 0 : .64) - (cam.fk || 0)) * Math.min(1, dt * (fell.ph > 2 ? 5 : 4)) : 0; if (fell) { dist += gap * .42; hgt += gap * .13; }
  const px = G.lerp(P.x, c.x, cam.fk), pz = G.lerp(P.z, c.z, cam.fk), fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), rx = -Math.cos(cam.yaw), rz = Math.sin(cam.yaw);
  { const o = AM.on ? G.angDiff(P.h, AM.yaw) : 0; cam.sg = o > .08 ? -1 : o < .02 ? 1 : cam.sg || 1; }   // shooting from the scooter: stay on the side where you are not in front of the target
  cam.side += ((foe ? -.45 * Math.sign(cam.off) : walk && P.aiming ? .62 : IN ? 0 : walk ? .12 : -P.steer * .32 * k + (AM.on ? .66 * cam.sg : 0)) - cam.side) * Math.min(1, dt * 5);
  if (!walk) for (let q = .2; q <= 1.001; q += .08) {
    const x = px - fx * dist * q + rx * cam.side, z = pz - fz * dist * q + rz * cam.side;
    let hit = false; for (const bx of G.city.query(x, z, .5)) if (bx.h > 2.2 && bx.k !== 'pole' && bx.k !== 'tree' && x > bx.x0 - .28 && x < bx.x1 + .28 && z > bx.z0 - .28 && z < bx.z1 + .28) { hit = true; break; }
    if (hit) { dist *= Math.max(.30, q - .11); break; }
  }
  // on foot: come in closer rather than looking through a car that stands behind you
  if (walk && !IN) { const top = P.y + hgt; for (let q = .3; q <= 1.001; q += .1) { const x = px - fx * dist * q + rx * cam.side, z = pz - fz * dist * q + rz * cam.side; let hit = false; for (const c of G.traffic.cars) { const X = x - c.x, Z = z - c.z; if (X * X + Z * Z > 16) continue; const s = Math.sin(c.h), k = Math.cos(c.h); if (Math.abs(X * s + Z * k) < c.L / 2 + .35 && Math.abs(X * k - Z * s) < c.W / 2 + .35 && top < 3) { hit = true; break; } } if (hit) { dist *= Math.max(.42, q - .1); break; } } }
  cam.dist += (dist - cam.dist) * Math.min(1, dt * (dist < cam.dist ? 14 : 4));
  const by = P.y + (walk ? P.lift * .6 : 0); cam.base = trail(cam.base, cam.by == null ? by : cam.by, by, air ? 6 : 9, dt); cam.by = by;
  const sh = P.shake * .10, rnd = () => (Math.random() - .5) * sh, py = cam.pitch * cam.dist * 1.1;
  const ey = [px - fx * cam.dist + rx * cam.side + rnd(), Math.max(cam.base + hgt + py + rnd(), .45), pz - fz * cam.dist + rz * cam.side + rnd()];
  const e0 = cam.ey || ey; for (let q = 0; q < 3; q++) cam.fol[q] = trail(cam.fol[q], e0[q], ey[q], q === 1 ? 9 : 14, dt); cam.ey = ey;
  cam.eye = cam.fol.slice(); cam.at = [px + fx * 4.4 + rx * cam.side, cam.base + (walk ? 1.22 : 1.04) - py * .34, pz + fz * 4.4 + rz * cam.side]; if (walk && G.inside.lens) G.inside.lens(cam, dt); else cam.tight = false;
  let f = walk ? (foe ? 56 : P.aiming ? 48 : 54 + sp * .6) : 54 + k * 13 + (P.boosting ? 9 : 0) - (AM.on ? 6 : 0); if (tall) f = Math.min(86, 2 * Math.atan(Math.tan(f * Math.PI / 360) * 1.36) * 180 / Math.PI);
  if (AM.k > 0 && walk) { const v = G.aim.view(dt), q = G.smooth(0, 1, AM.k), j = P.shake * .035, jx = (Math.random() - .5) * j, jy = (Math.random() - .5) * j; for (let i = 0; i < 3; i++) { const s = i === 1 ? jy : jx; cam.eye[i] = G.lerp(cam.fol[i], v.eye[i] + s, q); cam.at[i] = G.lerp(cam.at[i], v.at[i] + s, q); } if (AM.on) { cam.fov += (v.fov - cam.fov) * Math.min(1, dt * 14); f = null; } }
  if (f != null) cam.fov += (f * Math.PI / 180 - cam.fov) * Math.min(1, dt * (AM.k > 0 ? 8 : 3.4));
  // the ground jumps when something blows up nearby: a few fast swings that die down
  if (G.quake > .003) { const q = G.quake, t = G.simT * 6.283, a = q * .16; cam.eye[0] += Math.sin(t * 6.1) * a; cam.eye[1] += Math.sin(t * 7.7 + 1.3) * a * .8; cam.eye[2] += Math.sin(t * 5.3 + 2.1) * a; cam.at[0] += Math.sin(t * 5.7 + .7) * a * 1.4; cam.at[1] += Math.sin(t * 8.3 + 2.6) * a * 1.5; cam.at[2] += Math.sin(t * 6.7 + 4) * a * 1.4; cam.roll += Math.sin(t * 4.9 + 1) * q * dt * .9; G.quake = q * Math.exp(-dt * 3.6); } else G.quake = 0;
  const roll = walk || fell ? 0 : P.lean * .16; cam.roll += (roll - cam.roll) * Math.min(1, dt * 5); cam.up = [rx * cam.roll, 1, rz * cam.roll];
  cam.focus = [P.x, cam.base, P.z];
}
function snapCamera() { cam.yaw = G.player.S.h; cam.base = G.player.S.y; for (let i = 0; i < 40; i++) updateCamera(.05); cam.cut = true; }

/* ---------- things in the world you can do ---------- */
G.actionHere = function () {
  const P = G.player.S, r = G.runnr, sc = G.player.scooterPos(), ms = G.mission.action() || (!G.combat.st.outcome && G.story.post()); if (ms) return ms;
  if (G.inside.on) return G.inside.action();
  if (P.flight || P.air || P.fall > 0 || G.combat.st.outcome) return null;
  const lk = G.lick.here(); if (lk) return lk;
  const door = G.places.near(); if (door) return { label: 'ENTER', door };
  if (G.combat.plugNear()) return { label: 'TALK', plug: true };
  const person = G.living.nearby(); if (person) return { label: 'CHAT', person };
  for (const c of G.city.chargers) if (Math.hypot(sc.x - c.x, sc.z - c.z) < 2.8 && Math.hypot(P.x - c.x, P.z - c.z) < 4 && Math.abs(P.v) < .6)
    return { label: P.charging ? 'STOP' : c.price ? 'CHARGE $' + c.price.toFixed(2) + '/%' : 'CHARGE', charger: c };
  const H = G.city.home;
  if (H && Math.hypot(P.x - H.x, P.z - H.z) < 3 && Math.abs(P.v) < .6) { const h = r.hour(); if (h >= 18 || h < 5) return { label: 'SLEEP', sleep: true }; }
  return null;
};
let actLatch = false, chargeAcc = 0, mountLatch = false;
function actions(dt) {
  const P = G.player.S, inp = G.input; let a = G.actionHere();
  if (inp.mountTap || (inp.mount && !mountLatch)) { inp.mountTap = false; mountLatch = true;   // a tap shorter than a frame still counts
    if (P.mode === 'ride') G.player.hopOff(); else G.player.hopOn(); }
  if (!inp.mount) mountLatch = false;
  if (inp.enterTap || (inp.act && !actLatch)) {
    inp.enterTap = false; actLatch = true;
    if (a && a.run) a.run();
    else if (a && a.lick) G.lick.tap();
    else if (a && a.person) G.living.chat(a.person);
    else if (a && a.door) G.places.enter(a.door);
    else if (a && a.plug) G.hud.openShop();
    else if (a && a.sleep) { if (G.combat.st.wanted) G.hud.toast('Not with the police looking for you.', 'bad'); else G.runnr.sleep(); }
    else if (a && a.charger) { P.charging = !P.charging; if (P.charging) G.hud.toast('Charging at ' + a.charger.name + (a.charger.price ? ' · $' + a.charger.price.toFixed(2) + ' per 1%' : ' · free'), 'info'); }
  }
  if (!inp.act) actLatch = false;
  if (P.charging) {
    const sc = G.player.scooterPos(), ch = G.city.chargers.find(c => Math.hypot(sc.x - c.x, sc.z - c.z) < 2.8);
    if (ch && (!a || !a.charger)) a = { charger: ch };
    if (!ch || (P.mode === 'ride' && Math.abs(P.v) > .6) || P.batt >= 1) { if (P.batt >= 1) G.hud.toast('Battery full.', 'good'); P.charging = false; return; }
    const before = P.batt; G.player.charge(dt, .0065);
    if (a.charger.price) {
      chargeAcc += (P.batt - before) * 100 * a.charger.price;
      if (chargeAcc >= .25) { if (G.runnr.st.cash < chargeAcc) { P.charging = false; G.hud.toast('Not enough money to keep charging.', 'bad'); } else { G.runnr.st.cash -= chargeAcc; } chargeAcc = 0; }
    }
  }
}
/* cars sitting in driveways only when the owners are home */
let drivewayCache = [], dwT = 0;
G.extraSolids = function () { const a = G.boom.solids, b = G.mission.solids; return a.length || b.length ? drivewayCache.concat(a, b) : drivewayCache; };
function refreshDriveways() {
  drivewayCache = [];
  for (const h of G.city.houses) if (h.car && !h.car.gone && G.runnr.isHome(h)) { const c = h.car; drivewayCache.push({ car: c, x0: c.x - .95, x1: c.x + .95, z0: c.z - 2.3, z1: c.z + 2.3, h: 1.6, k: 'car' }); }
}

/* ---------- what is on screen ---------- */
const scene = { chunks: [], items: [], chars: [], fx: [], parts: null, hurt: 0, gray: 0, fade: 0 };
const colorCache = {};
const tint = hex => colorCache[hex] || (colorCache[hex] = G.col(hex));
function gather(t, env, C) {
  G.R.blobs0(); const items = scene.items = [], chars = scene.chars = [], fx = scene.fx = [], P = G.player.S, e = C.eye;
  const out = { items, chars, fx, cam: C }, seen = (x, z) => { const dx = x - e[0], dz = z - e[2]; return dx * dx + dz * dz < 2600 || G.R.inView(x, 1, z, 4); };
  for (const c of G.city.parked) { if (c.gone) continue; const dx = c.x - e[0], dz = c.z - e[2]; if (dx * dx + dz * dz < 150 * 150 && seen(c.x, c.z)) G.CARS.draw(items, { x: c.x, z: c.z, y: c.y || 0, ry: c.ry, type: c.type, mul: tint(c.color), id: c }, !!c.blink, C, env.night); }
  for (const h of G.city.houses) if (h.car && !h.car.gone && G.runnr.isHome(h)) { const c = h.car, dx = c.x - e[0], dz = c.z - e[2]; if (dx * dx + dz * dz < 130 * 130 && seen(c.x, c.z)) G.CARS.draw(items, { x: c.x, z: c.z, y: .15, ry: c.ry, type: c.type, mul: tint(c.color), id: c }, !!c.blink, C, env.night); }
  G.boom.draw(items, scene, C);
  // the scooters on show outside Volt Cycles
  for (const d of G.city.places.display || []) if (Math.abs(d.x - e[0]) < 70 && Math.abs(d.z - e[2]) < 70 && seen(d.x, d.z)) G.SCOOT.draw(items, G.M4.mul(G.M4.trs(d.x, d.y || .16, d.z, d.h), G.M4.Rz(.15)), { steer: .42, off: true, kind: d.kind }, d);
  // the lighthouse turns, buoys bob and blink
  { const l = G.city.places.light, n = env.night, sy = G.city.coast.y; if (l && n > .2) { const a = G.simT * .85, d = Math.atan2(e[0] - l.x, e[2] - l.z), F = G.models.fx, k = n * n * .5; for (const o of [0, Math.PI]) { const w = Math.pow(Math.max(0, Math.cos(G.angDiff(a + o, d))), 90); fx.push({ mesh: F.cone, m: G.M4.mul(G.M4.trs(l.x, l.y, l.z, a + o, .02), new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 230, 0, 0, 0, 0, 1])), col: [.13 * k, .12 * k, .085 * k], a: 1 }); if (w > .02) fx.push({ mesh: F.glow, m: billboardM(C, [l.x, l.y, l.z], 3 + 11 * w), col: [3 * k * w, 2.7 * k * w, 1.9 * k * w], a: 1 }); } fx.push({ mesh: F.glow, m: billboardM(C, [l.x, l.y, l.z], 2.6), col: [1.4 * k, 1.2 * k, .8 * k], a: 1 }); }
    for (const b of G.city.places.buoys || []) { const dx = b.x - e[0], dz = b.z - e[2], q = dx * dx + dz * dz; if (q > 90000 || !G.R.inView(b.x, 0, b.z, 4)) continue; const t = G.simT * 1.1 + b.p, on = (G.simT * .5 + b.p) % 1 < .16; items.push({ mesh: b.red ? G.models.buoyR : G.models.buoyG, m: G.M4.mul(G.M4.trs(b.x, sy + Math.sin(t) * .14, b.z, b.p, Math.sin(t * .8) * .09, 0), G.M4.Rz(Math.sin(t * .67 + 1) * .10)), ns: true }); if (on && n > .15) fx.push({ mesh: G.models.fx.glow, m: billboardM(C, [b.x, sy + 3.1, b.z], 1.5), col: (b.red ? [2.2, .22, .12] : [.2, 2, .5]).map(v => v * n * .7), a: 1 }); } }
  // traffic light bulbs
  const S = G.models.signal;
  for (const sig of G.city.signals) {
    if (Math.abs(sig.x - e[0]) > 170 || Math.abs(sig.z - e[2]) > 170) continue;
    for (const hd of sig.heads) {
      const st = G.city.signalState(sig, hd.axis, G.simT), y = st === 'r' ? .82 : st === 'y' ? .5 : .18;
      items.push({ mesh: st === 'r' ? S.red : st === 'y' ? S.yellow : S.green, m: G.M4.mul(G.M4.trs(hd.x, hd.y, hd.z, hd.ry), G.M4.T(0, y, .14)), emi: G.lerp(1, .55, env.night), ns: true });
    }
  }
  G.traffic.draw(items, null, C, env, out);
  G.peds.draw(items, null, C, out);
  G.combat.draw(items, null, C, fx, out);
  G.player.draw(items, null, out); G.mission.draw(out);
  // glow around police lights
  const ph = (G.clockMs / 110 | 0) % 3;
  for (const c of G.traffic.cars) if (c.lights && Math.hypot(c.x - e[0], c.z - e[2]) < 120) {
    const km = G.models.cars[c.type], y = (km.lightY || 1.6), lz = km.lightZ || 0, sx = Math.cos(c.h) * .32, sz = -Math.sin(c.h) * .32, bx = c.x + Math.sin(c.h) * lz, bz = c.z + Math.cos(c.h) * lz, k = G.lerp(1.2, .5, env.night);
    if (ph === 0) fx.push({ mesh: G.models.fx.glow, m: billboardM(C, [bx - sx, y, bz - sz], 1.1), col: [3 * k, .2 * k, .12 * k], a: 1 });
    if (ph === 1) fx.push({ mesh: G.models.fx.glow, m: billboardM(C, [bx + sx, y, bz + sz], 1.1), col: [.2 * k, .5 * k, 3 * k], a: 1 });
  }
  // where to go, and things on the ground you can use
  const tg = title || G.mission.scene ? null : G.runnr.target(), fk = G.lerp(1.2, .16, env.night), at = (x, y, z, s) => G.M4.mul(G.M4.T(x, y, z), scaleM(s)), ring = (m, col, a = 1) => fx.push({ mesh: G.models.ring, m, col: col.map(v => v * fk), a });
  if (tg && tg.ring !== false) { const m = G.M4.T(tg.x, .16, tg.z); fx.push({ mesh: G.models.beam, m, col: tg.col.map(v => v * .5 * fk), beam: true, a: G.smooth(3, 13, Math.hypot(tg.x - e[0], tg.z - e[2])) }); ring(m, tg.col.map(v => v * 1.2)); }
  if ((P.batt < .3 || P.charging) && !G.mission.scene) for (const c of G.city.chargers) if (Math.hypot(c.x - P.x, c.z - P.z) < 160) ring(G.M4.T(c.x, .16, c.z), [.1, .5, 1]);
  if (P.mode === 'walk' && !G.mission.scene) { const SC = G.player.SC; ring(at(SC.x, SC.y - .14, SC.z, .33), [1, .8, .1], .55); }
  const pl = G.city.places.plug; if (pl && Math.hypot(pl.x - P.x, pl.z - P.z) < 60) ring(at(pl.x, .02, pl.z, .4), [1, .85, .2], .5);
  const nd = P.mode === 'walk' && !P.flight && !G.mission.scene ? G.places.near() : null; if (nd) ring(at(nd.x, .02, nd.z, .34), [.4, 1, .6], .6);
  return scene;
}
const scaleM = (s, y = 1) => new Float32Array([s, 0, 0, 0, 0, y, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]);
function billboardM(C, p, s) {
  const f0 = [C.at[0] - C.eye[0], C.at[1] - C.eye[1], C.at[2] - C.eye[2]], l = Math.hypot(...f0), f = f0.map(v => v / l);
  let r = [f[2], 0, -f[0]]; const rl = Math.hypot(...r) || 1; r = r.map(v => v / rl);
  const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  return new Float32Array([r[0] * s, r[1] * s, r[2] * s, 0, u[0] * s, u[1] * s, u[2] * s, 0, -f[0], -f[1], -f[2], 0, p[0], p[1], p[2], 1]);
}
/* the lights nearest you: street lamps, signs, headlights, police lights and muzzle flashes. Farther lamps are in the city light map. */
const halo = scene.halo = { a: new Float32Array(12 * 100), n: 0 };
/* the glow around street lamps in the damp night air */
function halos(env, C) {
  halo.n = 0; if (env.night < .1 || !G.R.cfg.fwd) return; const A = halo.a, e = C.eye, W = G.SKY.W, w = 1 + (W ? W.rain * .8 + W.wet * .5 : 0);
  for (const l of G.city.lamps) { const dx = l[0] - e[0], dz = l[2] - e[2], d = Math.sqrt(dx * dx + dz * dz); if (d > 130 || d < 1.5 || halo.n >= 99 || !G.R.inView(l[0], l[1], l[2], 3)) continue; const c = l[3] || [1, .66, .34], k = env.night * (l[4] || 1) * (1 - G.smooth(70, 130, d)) * .6 * w, o = halo.n++ * 12; A[o] = l[0]; A[o + 1] = l[1] - .1; A[o + 2] = l[2]; A[o + 3] = (l[1] > 5 ? 2.5 : 1.5) + d * .012; A[o + 4] = c[0] * k; A[o + 5] = c[1] * k; A[o + 6] = c[2] * k; A[o + 7] = 1; A[o + 8] = 0; A[o + 9] = 1; A[o + 10] = 1; A[o + 11] = .2; }
}
function lights(env, C) {
  const P = C.focus ? { x: C.focus[0], z: C.focus[2] } : G.player.S, L = [];
  if (env.night > .02) for (const l of G.city.lamps) {
    const dx = l[0] - P.x, dz = l[2] - P.z, d = Math.hypot(dx, dz); if (d > 44) continue; const c = l[3] || [1, .66, .34], k = env.night * (l[4] || 1) * (1 - G.smooth(28, 42, d));
    L.push({ x: l[0], y: l[1], z: l[2], r: 17, cr: c[0] * k * 26, cg: c[1] * k * 26, cb: c[2] * k * 26, dx: 0, dy: -1, dz: 0, cone: l[5] ? null : .12, d: d - (l[5] ? 0 : 2), lamp: !l[5] && l[1] > 5 });
  }
  G.traffic.lights(L, env.night); G.combat.lights(L); G.boom.lights(L); G.player.lights(L, env); if (G.fx && G.fx.lights) G.fx.lights(L);
  for (const l of L) if (l.d == null) l.d = Math.hypot(l.x - P.x, l.z - P.z) - (l.pri || 0);
  L.sort((a, b) => a.d - b.d);
  // the two closest street lamps cast shadows, and have to be first in the list
  const sl = L.filter(l => l.lamp && l.d < 13).slice(0, 2); for (const l of sl) l.shadow = 1 - G.smooth(7, 12.5, l.d);
  env.lights = sl.concat(L.filter(l => !sl.includes(l)));
}

/* ---------- loop ---------- */
let last = 0, running = false, saveT = 0, title = null, envNow = null, fadeIn = 0;
const DT = 1 / 60;
const REST = { gas: 0, brake: 0, steer: 0, mx: 0, my: 0 };
/* h: how much time this step is. Cars and people on the street move once per picture (last), by all of its time at once */
function step(h = DT, last = true, all = h) {
  if (G.living.paused) return; const street = () => { if (last) { G.traffic.update(all); G.peds.update(all, G.runnr.hour()); } };
  if (G.hud.phoneOpen || G.life.show) { G.input.jump = G.input.tapFire = G.input.enterTap = false; return; }
  if (G.photo) { cam.lookT = 0; updateCamera(h); return; }
  if (G.mission.busy) {   // people are talking: the street goes on, you listen
    G.mission.tick(h); if (!G.inside.on) street(); G.player.S.shake = 0; updateCamera(h); G.simT += h; return;
  }
  const out = G.combat.st.outcome;
  if (G.inside.on) {   // in a building: the street waits, you and whoever is in there with you do not
    if (!out) { G.player.update(h, G.input); actions(h); } else if (out === 'wasted') G.player.update(h, REST);
    if (G.inside.on) { G.inside.step(h); G.combat.update(h); G.boom.update(h); } G.mission.tick(h); updateCamera(h); G.simT += h; return;
  }
  if (!out) { const o = G.lick.open, P = G.player.S; if (o) { P.v = 0; P.shake = Math.max(0, P.shake - .03); P.y += (o.h.ways[o.way].y - P.y) * .2; } else G.player.update(h, G.input); actions(h); G.lick.outside(h); } else if (out === 'wasted') G.player.update(h, REST);
  street();
  G.combat.update(h); G.boom.update(h);
  G.runnr.update(h); G.shift.step(h); G.life.tick(h); G.mission.tick(h); G.story.tick(h);
  if ((dwT -= h) <= 0) { dwT = 2; refreshDriveways(); }
  updateCamera(h);
  G.simT += h;
}
/* red at the edges when you are hurt, gray and then black when it is over, and up from black when something new begins */
function ending(dt) {
  const P = G.player.S, o = G.combat.st, t = o.outT || 0, hurt = P.fall > 0 && !(P.rag && P.rag.ph) ? .22 : Math.max(o.hurtFlash * 1.5, Math.min(.55, Math.max(0, P.inj - 25) / 130));
  if (o.outcome) { fadeIn = 1; return { hurt, gray: G.smooth(0, .8, t) * (o.outcome === 'wasted' ? .95 : .55), fade: G.smooth(3.4, 4.05, t) }; } fadeIn = Math.max(0, fadeIn - dt * 1.7); return { hurt, gray: 0, fade: Math.max(fadeIn, G.mission.fade) };
}
function render(dt, view) {
  const P = G.player.S, C = view || cam; G.frameN = (G.frameN || 0) + 1; G.frameDt = dt * (G.combat.st.outcome ? .55 : 1); G.clockMs += dt * 1000;
  if (G.inside.on && !view) {
    if (G.camJump) { G.camJump = false; snapCamera(); fadeIn = 1; } G.flashK = 1; C.mb = G.aim.A.on ? .35 : 1; G.inside.render(dt, C, ending(dt)); G.mission.hud(); G.hud.update(dt, C); G.music.tick(); G.voice.tick(dt); G.audio.ride(0, 0, 'walk'); if (G.audio.rain) G.audio.rain(G.SKY.W.rain * .22); return;
  }
  const env = envNow = atmosphere(dt, view && view.hour != null ? view.hour : G.runnr.hour()); G.flashK = G.lerp(6, 1, env.night); G.night = env.night; if (view && view.look) view.look(env);
  G.lodK = G.clamp(.546 / Math.tan(C.fov / 2), 1, 5);   // looking through a scope brings far things close: draw them as if they were
  lights(env, C); halos(env, C); if (view && view.light) env.lights = view.light.concat(env.lights); gather(G.simT, env, C);
  scene.parts = G.fx.update(dt, env, C); G.marks.update(dt); scene.marks = G.marks.data(C);
  Object.assign(scene, view ? { hurt: 0, gray: 0, fade: Math.max(fadeIn = Math.max(0, fadeIn - dt * 1.7), G.mission.fade) } : ending(dt));
  if (G.camJump) { G.camJump = false; snapCamera(); }
  C.mb = view ? (view.mb || 0) : G.aim.A.on ? .35 : 1;
  G.R.frame(env, C, scene, Math.max(dt, .001), G.simT); G.mission.hud(); if (view) { if (view === G.mission.shot) { G.music.tick(); G.voice.tick(dt); G.audio.ride(0, 0, 'walk'); } return; }
  G.hud.update(dt, cam);
  G.music.tick(); G.voice.tick(dt); G.audio.ride(P.mode === 'ride' ? P.v : 0, P.mode === 'ride' ? Math.max(G.input.gas, P.boosting ? 1.4 : 0) : 0, P.surf);
  let sd = Infinity; for (const c of G.traffic.cars) if (c.lights) sd = Math.min(sd, Math.hypot(c.x - P.x, c.z - P.z)); G.audio.siren(sd < 220 ? sd : Infinity); if (G.audio.rain) G.audio.rain(G.SKY.W.rain);
}
/* one look at the street from a door, for the windows of the room behind it. d: the door, out: which way it faces, back: how far behind where you stand */
G.peek = function (d, out = 0, back = 2) {
  const s = Math.sin(out), c = Math.cos(out), x = d.x - s * back, z = d.z - c * back, y = G.city.groundY(d.x, d.z) + 1.5, fov = innerHeight > innerWidth ? 1.9 : 1.3, f = fadeIn, v = { eye: [x, y, z], at: [x + s * 9, y - .02, z + c * 9], fov, yaw: out, focus: [x + s * 5, 0, z + c * 5], up: [0, 1, 0], cut: true };
  G.unseen = true; try { for (let i = 0; i < 4; i++) render(.0001, v); G.R.keep(v); } catch (e) { console.warn(e); } G.unseen = false; fadeIn = f;
};
/* a phone that cannot keep up gets a lower graphics setting, unless the player picked one by hand */
function lower() { if (!G.settings.gfx) return false; G.settings.gfx--; G.saveSettings(); return true; }
function pace(ms) {
  if (!G.R.adapt(ms) || G.settings.own || !lower()) return; G.R.setQuality(G.settings.gfx);
  if (running) G.hud.toast('Graphics set to ' + ['Smooth', 'Medium'][G.settings.gfx] + ' to keep the game smooth. Change it in Settings.', 'info');
}
/* two starts in a row that never got going, or the graphics chip giving up twice in five minutes: start lower */
const note = (k, v) => { try { if (v === undefined) return +localStorage.getItem('scoot.' + k) || 0; localStorage.setItem('scoot.' + k, v); } catch (e) { } return 0; };
let leaving = false;
G.on('gfxlost', () => { if (document.hidden || leaving) return; const t = Date.now(); if (t - note('lost') < 3e5) lower(); note('lost', t); });
/* Pictures never come at perfectly even times. Moving the world on by the raw time since the last one makes it jerk: a late picture stays up longer and the
   next one jumps. So the steps are evened out, and what is left over is worked in over the next few. A real change of speed gets through at once */
let even = 0, owe = 0;
const evenly = ms => { if (!even || ms > 90 || ms > even * 2.6 || ms < even * .4) { even = Math.min(ms, 90); owe = 0; return ms; } even += (ms - even) * .12; const use = Math.max(ms * .4, even + owe * .14); owe += ms - use; return use; };
function loop(now) {
  if (!running) return;
  const ms = now - last; let dt = Math.min(.1, evenly(ms || 1000 * DT) / 1000); last = now; { const f = Math.round(dt * 60) / 60; if (f && Math.abs(dt - f) < .0005) dt = f; }   // browsers round the time to whole milliseconds
  // the world moves on by exactly the time that has passed, in one step or a few. Steps of one fixed size would give some pictures none and others two: a stutter
  const oc = G.combat.st.outcome; if (oc) G.combat.overStep(dt); const all = dt * (oc ? .3 : G.combat.pace(dt)), n = G.clamp(Math.round(all / DT), 1, 4); for (let i = 1; i <= n; i++) step(all / n, i === n, all);
  if ((saveT += dt) > 20) { saveT = 0; if (!oc) G.save(); }
  pace(ms); render(dt, G.inside.on ? undefined : G.mission.view() || undefined); requestAnimationFrame(loop);
}
/* the title screen: the same city, alive, seen by a slow drifting camera */
function titleLoop(now) {
  if (!title || running) return; const ms = now - last, dt = Math.min(.05, ms / 1000 || DT); last = now; title.t += dt; G.simT += dt;
  G.traffic.update(dt); G.peds.update(dt, 19); pace(ms); drawTitle(dt); requestAnimationFrame(titleLoop);
}
function drawTitle(dt) {
  const p = G.player.S, t = title.t, keep = { x: p.x, z: p.z, y: p.y, h: p.h, mode: p.mode, lean: p.lean, v: p.v, steer: p.steer, fall: p.fall, pitch: p.pitch, yaw: p.yaw, batt: p.batt }, W = G.SKY.W, wf = W.fixed, X = title.x, Z = title.z;
  Object.assign(p, { x: X, z: Z, y: G.city.groundY(X, Z), h: title.h, mode: 'ride', v: 0, steer: .35, fall: 0, lean: 0, pitch: 0, yaw: 0, batt: 1, stand: true }); W.fixed = true; W.force = { cover: .5, rain: 0, wet: .85 };
  const tall = innerHeight > innerWidth, a = title.h + Math.PI + .62 + Math.sin(t * .11) * .20, r = (tall ? 4.4 : 3.3) + Math.sin(t * .07) * .3, view = title.cam; view.eye = [X + Math.sin(a) * r, .72 + Math.sin(t * .09) * .12 + (tall ? .3 : 0), Z + Math.cos(a) * r];
  const rx = -Math.cos(a + Math.PI), rz = Math.sin(a + Math.PI), sh = tall ? 0 : -1.0; view.at = [X + rx * sh, tall ? 1.35 : 1.18, Z + rz * sh]; view.yaw = a + Math.PI; view.focus = [X, 0, Z]; view.fov = tall ? 1.12 : .82; view.up = [0, 1, 0];
  // a warm light from the camera's side and a rim from behind, so the rider reads against the dusk
  const lx = (s, u, f, r, c, k) => ({ x: X + Math.sin(a) * f + Math.cos(a) * s, y: u, z: Z + Math.cos(a) * f - Math.sin(a) * s, r, cr: c[0] * k, cg: c[1] * k, cb: c[2] * k, dx: 0, dy: 0, dz: 0, cone: null }); view.light = [lx(-1.7, 2.0, 2.3, 6.5, [1, .74, .52], 5.5), lx(1.6, 2.5, -1.9, 6, [1, .5, .26], 9)];
  render(dt, view); Object.assign(p, keep); p.stand = false; W.fixed = wf; if (!wf) W.force = null;
}

const nextFrame = () => new Promise(r => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 60); });
async function boot() {
  const cv = document.getElementById('cv'), $ = id => document.getElementById(id), bar = $('loadbar'), say = $('loadsay'); let n = 0; const N = 8, marks = [], tb = performance.now();
  const at = async msg => { marks.push([msg, Math.round(performance.now() - tb)]); if (bar) bar.style.width = Math.min(97, Math.round(++n / N * 100)) + '%'; if (say) say.textContent = msg; await nextFrame(); };
  const stop = msg => { $('nogl').classList.remove('hide'); $('loading').classList.add('hide'); if (msg) $('nogl').textContent = msg; };
  let ok = false; try { ok = G.R.init(cv); } catch (e) { console.error(e); } if (!ok) return stop();
  try { await Promise.race([Promise.all(['SG Anton', 'SG Archivo', 'SG Bitter', 'SG Comic'].map(f => document.fonts.load('40px "' + f + '"'))), new Promise(r => setTimeout(r, 2500))]); } catch (e) { }
  { const n = note('boot'); note('boot', n + 1); if (n > 1) { lower(); note('boot', 1); } addEventListener('pagehide', () => { leaving = true; note('boot', 0); }); addEventListener('pageshow', () => { leaving = false; }); }
  G.R.setQuality(G.settings.gfx); G.audio.setVol(G.settings.vol);
  try { for (const t of G.R.load()) await at(t); } catch (e) { console.error(e); return stop('The graphics could not start on this device. ' + e.message.slice(0, 160)); }
  await at('Parking the cars'); G.models.init();
  await at('Building the block'); G.city.build();
  await at('Planting trees');
  scene.chunks = G.city.chunks().map(c => { const o = { cx: c.cx, cz: c.cz, bb: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9] }; for (const [k, mb] of [['big', c.mb], ['det', c.det], ['dec', c.dec], ['cut', c.cut]]) if (mb && mb.nv) { o[k] = k === 'big' || k === 'det' ? G.R.tiled(mb, 22) : G.R.mesh(mb); for (let i = 0; i < 3; i++) { o.bb[i] = Math.min(o.bb[i], mb.bb[i]); o.bb[i + 3] = Math.max(o.bb[i + 3], mb.bb[i + 3]); } } c.mb = c.det = c.dec = c.cut = null; return o; });
  G.R.setProps(G.city.props()); G.R.bakeCity(scene.chunks, G.city.bounds(), G.city.lampMap(), G.city.grassMap());
  await at('Waking the neighbors');
  G.R.sea(G.city.coast); G.traffic.spawn(46, 5); G.peds.spawn(110); G.combat.init(); G.life.init(); G.mission.init();
  const H = G.city.home; G.player.place(H.x + 3.2, H.z + 1.2, 0); G.slot = 0;
  refreshDriveways(); snapCamera(); G.hud.buildMap(); G.hud.initControls(); G.SKY.weather(G.runnr.day(), G.runnr.hour(), 99);
  title = Object.assign({ t: 0, cam: { eye: [0, 1, 0], at: [0, 0, 0], fov: .8, yaw: 0, focus: [0, 0, 0], hour: 18.05, cut: true } }, G.city.titleSpot || { x: G.city.xs[4] + 8.6, z: G.city.zs[3] + 2.4, h: -1.18 });
  drawTitle(DT); await at('Ready'); const buildMs = performance.now() - tb; $('loading').classList.add('out'); setTimeout(() => $('loading').remove(), 800); last = performance.now(); setTimeout(() => note('boot', 0), 6000); if (!window.HOLD) requestAnimationFrame(titleLoop);
  $('guide').onclick = () => $('how').showModal();
  const go = () => {
    if (running) return;
    G.audio.start(); title = null; G.fx.clear(); G.boom.clear(); snapCamera(); G.SKY.W.wet = 0; G.SKY.W.force = null; G.SKY.weather(G.runnr.day(), G.runnr.hour(), 99);
    $('title').classList.add('hide'); $('hud').classList.remove('hide');
    if (G.slot) G.save();
    running = true; last = performance.now(); if (!window.HOLD) requestAnimationFrame(loop);
  };
  const slots = $('slots');
  function launch(n, fresh) {
    G.slot = n;
    if (n && !fresh && !G.load()) { G.slot = 0; slots.innerHTML = '<h2>That save did not load</h2><p>It has been left untouched. Try another slot.</p><button id="back">Back</button>'; slots.querySelector('#back').onclick = menu; return; }
    if (slots.open) slots.close();
    if (!n) { G.combat.setTest(true); G.lick.sample(); }
    if (fresh) G.runnr.firstDrop(); else if (n && !G.runnr.st.story && !G.runnr.st.done && !G.runnr.st.order) G.hud.toast('First shift · Open Runnr and tap Go Online to start delivering.', 'info');
    refreshDriveways(); go();
  }
  function intro(n) {
    slots.innerHTML = '<small>CHAPTER 01　 /　 MONDAY 8:30 AM</small><h2>First shift</h2><p>You moved in last night. This morning there’s a note under your door. <b>$175 rent due Sunday.</b> You’ve got $23 and a charged scooter.</p><p><b>RIOS</b>　“Remember that delivery app I showed you? I got you on the list. First pickup’s around the corner. Meet me at your place after the drop.”</p><p>Follow the orange arrow. Stop at the restaurant, then stop at the green marker to deliver.</p><button id="begin">Take the first order →</button><button id="back">Back</button>';
    slots.querySelector('#begin').onclick = () => launch(n, true);
    slots.querySelector('#back').onclick = menu;
  }
  /* deleting is for good, so it asks once. Only that slot goes */
  function ask(n, what) {
    slots.innerHTML = '<small>SAVE 0' + n + '</small><h2>Delete this save?</h2><p id="which"></p><p>It is gone for good. Your other saves stay.</p><button id="sure">Delete it</button><button id="back">Keep it</button>'; slots.querySelector('#which').textContent = what;
    slots.querySelector('#sure').onclick = () => { try { localStorage.removeItem(G.slotKey(n)); localStorage.removeItem('scoot.before4.' + n); } catch (e) { } menu(); };
    slots.querySelector('#back').onclick = menu;
  }
  function menu() {
    slots.innerHTML = '<small>NIGHT SHIFT　 /　 CAREER</small><h2>Choose a save</h2>';
    for (const n of [1, 2, 3]) {
      const row = document.createElement('div'), btn = document.createElement('button'); let raw = null; row.className = 'row'; btn.className = 'slot';
      try {
        raw = localStorage.getItem(G.slotKey(n)); const d = JSON.parse(raw);
        if (raw !== null && (!d || d.v !== 1 || !d.p || !Number.isFinite(d.cash))) throw Error();
        btn.textContent = '0' + n + '   /   ' + (d ? 'Day ' + (1 + Math.floor(d.t / 86400)) + '  ·  ' + G.runnr.money(d.cash) + '  ·  ' + d.done + ' drops' + (d.combat?.test ? '  ·  Reset test gear' : '') : 'New career   +');
        btn.onclick = () => d ? launch(n, false) : intro(n);
      } catch (e) { btn.textContent = 'Slot ' + n + ' unavailable'; btn.disabled = true; }
      row.append(btn);
      if (raw !== null) { const del = document.createElement('button'); del.className = 'del'; del.textContent = 'Delete'; del.setAttribute('aria-label', 'Delete save ' + n); del.onclick = () => ask(n, btn.textContent); row.append(del); }   // a save that will not open can go too
      slots.append(row);
    }
    slots.insertAdjacentHTML('beforeend', '<p>Autosaves on this browser. Test Mode is separate.</p><button id="back">Back</button>');
    slots.querySelector('#back').onclick = () => slots.close();
    if (!slots.open) slots.showModal();
  }
  $('play').onclick = menu;
  fresher(); document.addEventListener('visibilitychange', () => { if (!document.hidden) fresher(); });
  $('practice').onclick = () => launch(0, false);
  addEventListener('pagehide', () => { if (running && !G.combat.st.outcome) G.save(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && running && !G.combat.st.outcome) G.save(); const c = G.audio.ctx; if (c) document.hidden ? c.suspend() : c.resume(); });
  // test hooks
  window.GAME = {
    G, cam, scene, marks, title: () => title, launch, drawTitle,
    run(seconds, inp) { Object.assign(G.input, inp || {}); G.input.auto = true; const n = Math.round(seconds / DT); for (let i = 0; i < n; i++) step(); render(DT); return G.player.S; },
    sim(seconds, inp) { Object.assign(G.input, inp || {}); G.input.auto = true; const n = Math.round(seconds / DT); for (let i = 0; i < n; i++) step(); return G.player.S; },
    frame() { render(DT, G.inside.on ? undefined : G.mission.view() || undefined); }, still(n = 16) { fadeIn = 0; for (let i = 0; i < n; i++) render(.0001, G.inside.on ? undefined : G.mission.view() || undefined); }, look(eye, at, fov = .9, n = 12) { fadeIn = 0; const v = { eye, at, fov, yaw: Math.atan2(at[0] - eye[0], at[2] - eye[2]), focus: at.slice(), up: [0, 1, 0], cut: true }; for (let i = 0; i < n; i++) render(.0001, v); }, snap: snapCamera,
    setHour(h) { const s = G.runnr.st; s.t = Math.floor(s.t / 86400) * 86400 + h * 3600; s.lastDay = G.runnr.day(); },
    start: go, pause() { running = false; }, env: () => envNow,
    stats() { let v = 0, i = 0; for (const c of scene.chunks) for (const k of ['big', 'det', 'dec', 'cut']) if (c[k]) { v += c[k].verts; i += c[k].n; } return { buildMs: Math.round(buildMs), chunkVerts: v, chunkTris: i / 3, frame: { ...G.R.stat }, marks }; }
  };
}
/* a newer version online? Phones keep the page for ten minutes. Get the new one, and start it if you are still on the title.
   version.txt is written by build.py. Each version is tried once, so a page that will not update cannot go round in circles */
let asked = 0;
async function fresher() {
  if (running || !/^http/.test(location.protocol) || Date.now() - asked < 5000) return; asked = Date.now();
  try {
    const r = await fetch('version.txt?' + Date.now(), { cache: 'no-store' }), v = r.ok ? (await r.text()).trim() : '';
    if (!/^[0-9a-f]{12}$/.test(v) || v === window.BUILD || sessionStorage.getItem('scoot.tried') === v) return;
    const page = await fetch(location.href, { cache: 'reload' }); if (!page.ok || !(await page.text()).includes(v)) return;
    if (running) return; sessionStorage.setItem('scoot.tried', v); location.reload();
  } catch (e) { }   // no signal: play what is here
}
boot();
