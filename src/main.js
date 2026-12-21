/* main: time of day, weather, the camera, actions (charge, sleep, talk), what gets drawn, the frame loop and start-up. */
G.events = {};
G.on = (e, f) => (G.events[e] = G.events[e] || []).push(f);
G.emit = (e, d) => (G.events[e] || []).forEach(f => f(d));
G.settings = { q: matchMedia('(pointer:coarse)').matches ? 1 : 2, vol: .7 };
try { Object.assign(G.settings, JSON.parse(localStorage.getItem('scoot.settings') || '{}')); } catch (e) { }
G.saveSettings = () => { try { localStorage.setItem('scoot.settings', JSON.stringify(G.settings)); } catch (e) { } };
G.simT = 0; G.clockMs = 0;

/* ---------- time of day ---------- */
const SKY_KEYS = [
  // hour, sun/moon light, sky ambient, ground ambient, horizon, zenith, haze
  [0, '#5a6c9c', '#1e2b4a', '#0e1018', '#2b2c40', '#060d20', '#181d2e'],
  [5.2, '#5a6c9c', '#1e2a4c', '#0e1018', '#2a2a44', '#060a1a', '#181c32'],
  [6.4, '#ff8e4c', '#5a6890', '#362a22', '#f5a06a', '#3c4c86', '#b88a78'],
  [7.6, '#ffd6a0', '#7a98c4', '#54483a', '#e6d4bc', '#4a78be', '#c0b8b0'],
  [10, '#ffeccf', '#88a8d4', '#645844', '#d3dfe6', '#3f74bc', '#bccbd6'],
  [13, '#fff1da', '#8cacd8', '#685c48', '#d2dee6', '#3a70ba', '#bccad4'],
  [16, '#ffdca4', '#86a0c8', '#645640', '#e0d9c8', '#3e6eb4', '#c8c0ae'],
  [17.6, '#ffa85a', '#8088b0', '#54443a', '#f8bd80', '#4a62a4', '#d0a07a'],
  [18.5, '#ff6e34', '#7a669a', '#42323a', '#ff8a4c', '#4a4688', '#c0705c'],
  [19.3, '#c8584e', '#4a4470', '#221c26', '#c85e70', '#272c60', '#64486a'],
  [20.4, '#5a6c9c', '#222d50', '#11131c', '#3c3450', '#0a1530', '#1f2136'],
  [24, '#5a6c9c', '#1e2b4a', '#0e1018', '#2b2c40', '#060d20', '#181d2e']
];
function environment(hour) {
  let i = 0; while (i < SKY_KEYS.length - 2 && SKY_KEYS[i + 1][0] <= hour) i++;
  const a = SKY_KEYS[i], b = SKY_KEYS[i + 1], t = G.smooth(0, 1, (hour - a[0]) / (b[0] - a[0]));
  const c = k => G.mixc(G.col(a[k]), G.col(b[k]), t);
  const th = (hour - 6) / 12 * Math.PI, sv = [Math.cos(th) * .8, Math.sin(th), .45], l = Math.hypot(...sv); sv.forEach((v, k) => sv[k] = v / l);
  const night = 1 - G.smooth(-.08, .15, sv[1]);
  const moon = [-sv[0], Math.abs(sv[1]) * .7 + .3, -sv[2]], ml = Math.hypot(...moon); moon.forEach((v, k) => moon[k] = v / ml);
  // the light never lies flat on the ground, so sunset shadows stay long but readable
  let sun = sv[1] > .02 ? [sv[0], Math.max(sv[1], .13), sv[2]] : moon; const sl = Math.hypot(...sun); sun = sun.map(v => v / sl);
  const dayK = G.lerp(3.1, .36, night), gold = G.smooth(.42, .05, sv[1]) * (1 - night);
  return {
    sunVis: sv, sun, night, sunC: c(1).map(v => v * dayK), sky: c(2).map(v => v * G.lerp(.86, 1.15, night)), gnd: c(3).map(v => v * .95),
    hor: c(4), zen: c(5), fog: c(6).map(v => v * .92), fogD: G.lerp(.0041, .0050, night) * (1 + gold * .35), haze: 1 + gold * .9, shafts: .07 + gold * .13,
    bloom: G.lerp(.050, .125, night) + gold * .02, bloomThr: 1.15, exposure: G.lerp(.96, 1.40, night), sat: G.lerp(.96, 1.05, gold) + night * .04,
    // cool shadows and warm light in the day, purple shadows at sunset, blue shadows and amber light at night
    tint: G.mixc(G.mixc([.93, .99, 1.07], [.97, .95, 1.10], gold), [.90, .97, 1.12], night), tintH: G.mixc(G.mixc([1.035, 1.0, .945], [1.06, .985, .91], gold), [1.04, 1.0, .95], night), aoK: G.lerp(.95, .80, night), vig: .62
  };
}

// Weather follows game time so reloading a career keeps the current sky.
function weather(hour,day,mode){
  const phase=(hour+day*24)*1.7;
  const cloud=mode==='rain'?1:mode==='clear'?0:G.smooth(-.2,.85,Math.sin(phase)+.25*Math.cos(phase*.43));
  const rain=G.smooth(.45,1,cloud);
  return {cloud,rain};
}
/* wet streets build up fast in rain and dry slowly after it */
G.wet = 0; G.flashT = 0;
function atmosphere(env, dt) {
  const { rain, cloud } = weather(G.runnr.hour(), G.runnr.day(), G.settings.weather);
  G.wet += (rain > .08 ? Math.min(dt / 5, 1 - G.wet) * Math.min(1, rain * 2) : -Math.min(G.wet, dt / 55)); G.wet = G.clamp(G.wet, 0, 1);
  env.rain = rain; env.cloud = cloud; env.wet = Math.max(G.wet, .40 * env.night, .06); env.cs = (.30 + .45 * G.smooth(0, .35, cloud)) * (1 - G.smooth(.55, .95, cloud)) * (1 - env.night);
  env.sunC = env.sunC.map(v => v * (1 - cloud * .80)); const gray = [.27, .32, .39].map(v => v * (1 - .90 * env.night));
  for (const k of ['hor', 'zen', 'fog', 'sky']) env[k] = G.mixc(env[k], gray, cloud * (k === 'sky' ? .38 : .74)); env.fogD *= 1 + cloud * .9; env.sat *= 1 - cloud * .12;
  // lightning in heavy rain
  if (rain > .75 && dt > 0) { if ((G.flashT -= dt) < 0) { G.flashT = 9 + Math.random() * 22; G.bolt = .5; const d = .4 + Math.random() * 2.6; setTimeout(() => G.audio.thunder && G.audio.thunder(d), d * 1000); } }
  if (G.bolt > 0) { G.bolt -= dt; const k = Math.max(0, Math.sin(G.bolt * 34)) * G.bolt * 2.4; env.sky = env.sky.map((v, i) => v + k * [.5, .6, .85][i]); env.zen = env.zen.map(v => v + k * .25); env.hor = env.hor.map(v => v + k * .3); }
}

/* ---------- camera: follows behind, drag to look around ---------- */
const cam = { eye: [0, 3, -5], at: [0, 1, 0], fov: 1.0, yaw: 0, pitch: 0, focus: [0, 0, 0], dist: 4, lookT: 9, side: 0, up: [0, 1, 0], h: 0, roll: 0, base: 0 };
function updateCamera(dt) {
  const P = G.player.S, walk = P.mode === 'walk', tall = innerHeight > innerWidth;
  if (G.look.dx || G.look.dy) { cam.yaw -= G.look.dx * .0065; cam.pitch = G.clamp(cam.pitch + G.look.dy * .004, -.34, .62); G.look.dx = G.look.dy = 0; cam.lookT = 0; }
  cam.lookT += dt; if (G.photo) cam.lookT = 0; const air = !walk && P.flight && P.flight.ride, fell = P.fall > 0 && P.rag;
  if (!G.look.active && cam.lookT > (walk ? 1.0 : .5)) {
    let target = null;
    if (walk) { if (P.aiming) target = P.aimH; else if (Math.abs(P.v) > .6) target = P.h; }
    else target = P.v < -.2 ? null : P.drift ? P.th - P.slip * .35 : P.h;
    if (target != null) cam.yaw += G.angDiff(cam.yaw, target) * Math.min(1, dt * (walk ? (P.aiming ? 7 : 1.7) : (fell ? .3 : air ? 2 : P.drift ? 3.4 : 4.8)));
    cam.pitch += (0 - cam.pitch) * Math.min(1, dt * 1.2);
  }
  G.camYaw = cam.yaw;
  const sp = Math.max(0, P.v), k = Math.min(1, sp / 16);
  let dist = walk ? (P.aiming ? 2.7 : 3.5) : 4.35 + k * 1.15 + (air ? .9 : 0) + (P.boosting ? .5 : 0), hgt = walk ? 1.86 : 2.05 - k * .30 + (air ? .5 : 0); if (tall) { dist *= 1.22; hgt *= 1.12; }
  const c = fell ? P.rag : P, px = fell ? G.lerp(P.x, c.x, .7) : P.x, pz = fell ? G.lerp(P.z, c.z, .7) : P.z, fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), rx = -Math.cos(cam.yaw), rz = Math.sin(cam.yaw);
  cam.side += ((walk && P.aiming ? .62 : walk ? .12 : -P.steer * .32 * k) - cam.side) * Math.min(1, dt * 5);
  for (let q = .2; q <= 1.001; q += .08) {
    const x = px - fx * dist * q + rx * cam.side, z = pz - fz * dist * q + rz * cam.side;
    let hit = false; for (const bx of G.city.query(x, z, .5)) if (bx.h > 2.2 && bx.k !== 'pole' && bx.k !== 'tree' && x > bx.x0 - .28 && x < bx.x1 + .28 && z > bx.z0 - .28 && z < bx.z1 + .28) { hit = true; break; }
    if (hit) { dist *= Math.max(.30, q - .11); break; }
  }
  cam.dist += (dist - cam.dist) * Math.min(1, dt * (dist < cam.dist ? 14 : 4));
  const by = walk ? P.y + P.air * .6 : P.py != null ? P.py : P.y; cam.base += (by - cam.base) * Math.min(1, dt * (air ? 6 : 9));
  const sh = P.shake * .10, rnd = () => (Math.random() - .5) * sh, py = cam.pitch * cam.dist * 1.1;
  const ey = [px - fx * cam.dist + rx * cam.side + rnd(), Math.max(cam.base + hgt + py + rnd(), .45), pz - fz * cam.dist + rz * cam.side + rnd()];
  for (let q = 0; q < 3; q++) cam.eye[q] += (ey[q] - cam.eye[q]) * Math.min(1, dt * (q === 1 ? 9 : 14));
  cam.at = [px + fx * 4.4 + rx * cam.side, cam.base + (walk ? 1.22 : 1.04) - py * .34, pz + fz * 4.4 + rz * cam.side];
  let f = walk ? (P.aiming ? (G.combat.inv.cur === 'scout' ? 30 : 46) : 54 + sp * .6) : 53 + k * 13 + (P.boosting ? 9 : 0); if (tall) f = Math.min(86, 2 * Math.atan(Math.tan(f * Math.PI / 360) * 1.36) * 180 / Math.PI);
  cam.fov += (f * Math.PI / 180 - cam.fov) * Math.min(1, dt * 3.4);
  const roll = walk || fell ? 0 : P.lean * .16; cam.roll += (roll - cam.roll) * Math.min(1, dt * 5); cam.up = [rx * cam.roll, 1, rz * cam.roll];
  cam.focus = [P.x, cam.base, P.z];
}

/* ---------- things in the world you can do ---------- */
G.actionHere = function () {
  const P = G.player.S, r = G.runnr, sc = G.player.scooterPos();
  if (P.flight || P.fall > 0 || G.places.room) return null;
  const door=G.places.near();
  if(door)return {label:'ENTER',door};
  if (G.combat.plugNear()) return { label: 'TALK', plug: true };
  const person=G.living.nearby(); if(person)return {label:'CHAT',person};
  for (const c of G.city.chargers) if (Math.hypot(sc.x - c.x, sc.z - c.z) < 2.8 && Math.hypot(P.x - c.x, P.z - c.z) < 4 && Math.abs(P.v) < .6)
    return { label: P.charging ? 'STOP' : c.price ? 'CHARGE $' + c.price.toFixed(2) + '/%' : 'CHARGE', charger: c };
  const H = G.city.home;
  if (H && Math.hypot(P.x - H.x, P.z - H.z) < 3 && Math.abs(P.v) < .6) { const h = r.hour(); if (h >= 18 || h < 5) return { label: 'SLEEP', sleep: true }; }
  return null;
};
let actLatch = false, chargeAcc = 0, mountLatch = false;
function actions(dt) {
  const P = G.player.S, inp = G.input; let a = G.actionHere();
  if (inp.mount && !mountLatch) { mountLatch = true; if (P.mode === 'ride') G.player.hopOff(); else G.player.hopOn(); }
  if (!inp.mount) mountLatch = false;
  if (inp.enterTap || (inp.act && !actLatch)) {
    inp.enterTap=false; actLatch = true;
    if(a && a.person) G.living.chat(a.person);
    else if(a && a.door) G.places.enter(a.door);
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
G.extraSolids = function () { return drivewayCache; };
function refreshDriveways() {
  drivewayCache = [];
  for (const h of G.city.houses) if (h.car && G.runnr.isHome(h)) { const c = h.car; drivewayCache.push({ x0: c.x - .95, x1: c.x + .95, z0: c.z - 2.3, z1: c.z + 2.3, h: 1.6, k: 'car' }); }
}

/* ---------- what gets drawn ---------- */
let worldMeshes = [], groundMesh;
const colorCache = {};
const tint = hex => colorCache[hex] || (colorCache[hex] = G.col(hex));
const DOT = [[1, .16, .10], [1, .62, .10], [.14, 1, .42]];
function lampLights(env) {
  // glow around street lamps and other fixed lights, and a soft cone of lit air under them in fog or rain
  const X = G.fx, N = env.night, e = cam.eye; if (N < .06) return; const hazy = .10 + env.rain * .5 + env.cloud * .15;
  for (const l of G.city.lamps) { const dx = l[0] - e[0], dz = l[2] - e[2], d = Math.hypot(dx, dz); if (d > 230 || (d > 12 && !G.R.inView(l[0], l[1], l[2], 4))) continue; X.glow(l[0], l[1] + .20, l[2], .55 + d * .012, [1, .66, .34], N * (.95 + hazy * .4)); X.glow(l[0], l[1] + .18, l[2], .26 + d * .002, [2.6, 1.9, 1.1], N, X.ID.star); if (d < 80) X.add(l[0], l[1] - 2.7, l[2], 2.5, 3.0, .34 * N * hazy, .22 * N * hazy, .11 * N * hazy, 0, X.ID.beam, 0, 2); }
}
function gather(t, env) {
  const items = [{ mesh: groundMesh }], shadow = [], fx = [], P = G.player.S, X = G.fx, e = cam.eye; G.fleet.begin(); G.body.begin(e, G.settings.q); X.begin();
  const seen = (x, z, r = 3.4) => { const dx = x - e[0], dz = z - e[2]; return dx * dx + dz * dz < 420 || G.R.inView(x, 1, z, r); };
  for (const c of G.city.parked) { const dx = c.x - P.x, dz = c.z - P.z, d2 = dx * dx + dz * dz; if (d2 < 165 * 165 && (d2 < 2600 || seen(c.x, c.z))) G.fleet.add(c.type === 'sedan' && (c.x * 7 + c.z * 3 | 0) % 3 === 0 ? 'coupe' : c.type, c.x, 0, c.z, c.ry, tint(c.color), Math.sqrt(d2), 0, 0, 0, c.x % 6); }
  for (const h of G.city.houses) if (h.car && G.runnr.isHome(h)) { const c = h.car, dx = c.x - P.x, dz = c.z - P.z, d2 = dx * dx + dz * dz; if (d2 < 130 * 130 && (d2 < 2600 || seen(c.x, c.z))) G.fleet.add(c.type, c.x, .14, c.z, c.ry, tint(c.color), Math.sqrt(d2)); }
  // the scooters on show outside Volt Cycles
  for (const d of G.city.places.display || []) if (Math.abs(d.x - P.x) < 80 && Math.abs(d.z - P.z) < 80 && seen(d.x, d.z)) G.models.drawScooter(items, shadow, d.kind, G.M4.mul(G.M4.trs(d.x, .16, d.z, d.h), G.M4.Rz(-.13)), { steer: .5, off: true });
  // lights first: these also show up in puddles
  lampLights(env); const k = 1.1 + env.night * 1.2;
  for (const sig of G.city.signals) {
    if (Math.abs(sig.x - P.x) > 190 || Math.abs(sig.z - P.z) > 190) continue;
    for (const hd of sig.heads) { const s = Math.sin(hd.ry), c = Math.cos(hd.ry); if ((e[0] - hd.x) * s + (e[2] - hd.z) * c < 0) continue; const q = G.city.signalState(sig, hd.axis, G.simT), n = q === 'r' ? 0 : q === 'y' ? 1 : 2, y = [.82, .5, .18][n], d = Math.hypot(e[0] - hd.x, e[2] - hd.z), x = hd.x + s * .17, z = hd.z + c * .17; X.add(x, hd.y + y, z, .11, .11, DOT[n][0] * k * 1.6, DOT[n][1] * k * 1.6, DOT[n][2] * k * 1.6, 0, X.ID.dot); X.glow(x, hd.y + y, z, .38 + d * .008, DOT[n], .30 + env.night * .5); }
  }
  G.traffic.draw(items, shadow, cam); if (G.race) G.race.draw(items, shadow, cam, env, fx); if (G.life) G.life.draw(items, shadow, cam, env, fx);
  if (P.mode === 'ride' && P.fall <= 0) { const s = Math.sin(P.h), c = Math.cos(P.h), y = P.py + .24; X.glow(P.x - s * .62, y, P.z - c * .62, P.braking ? .24 : .10, [2.0, .08, .04], P.braking ? .8 : .18 + env.night * .3); if (env.night > .2) X.glow(P.x + s * .46, P.py + .98, P.z + c * .46, .16, [1.6, 1.5, 1.3], env.night * .7, X.ID.star);
    const g = (G.life && G.life.ride().glow) || tint('#2ad0ff'); if (env.night > .15) X.add(P.x, P.y + .035, P.z, .62, 1.0, g[0] * .55 * env.night, g[1] * .55 * env.night, g[2] * .55 * env.night, 0, X.ID.glow, P.h, 1); }
  G.combat.draw(items, shadow, cam, fx); X.endLights();
  G.peds.draw(items, shadow, cam); G.player.draw(items, shadow);
  for (const v of G.city.vents) if (Math.abs(v[0] - P.x) < 60 && Math.abs(v[1] - P.z) < 60 && Math.random() < .16) X.steam(v[0], .1, v[1]);
  X.drawAll(e);
  const tg = G.runnr.target(); if (tg) { const m = G.M4.T(tg.x, .16, tg.z), c = tg.col; fx.push({ mesh: G.models.beam, m, col: c.map(v => v * .5), beam: true, a: G.smooth(3, 13, Math.hypot(tg.x - e[0], tg.z - e[2])) }, { mesh: G.models.ring, m, col: c }); }
  const disc = s => new Float32Array([s, 0, 0, 0, 0, 1, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]), at = (x, y, z, s) => G.M4.mul(G.M4.T(x, y, z), disc(s));
  if (P.batt < .3 || P.charging) for (const c of G.city.chargers) if (Math.hypot(c.x - P.x, c.z - P.z) < 160) fx.push({ mesh: G.models.ring, m: G.M4.T(c.x, .16, c.z), col: [.1, .5, 1] });
  if (P.mode === 'walk' && !G.player.SC.gone) { const SC = G.player.SC; fx.push({ mesh: G.models.ring, m: at(SC.x, .02, SC.z, .30), col: [1, .8, .1], a: .5 }); }
  const pl = G.city.places.plug; if (pl && Math.hypot(pl.x - P.x, pl.z - P.z) < 60) fx.push({ mesh: G.models.ring, m: at(pl.x, .02, pl.z, .4), col: [1, .85, .2], a: .5 });
  const nd = P.mode === 'walk' && !G.places.room ? G.places.near() : null; if (nd) fx.push({ mesh: G.models.ring, m: at(nd.x, .02, nd.z, .34), col: [.4, 1, .6], a: .55 });
  // dark patches under the nearest cars and under you
  const cs = [[P.x, P.z, .62 + P.air * .4, .62 + P.air * .4]], near = []; for (const c of G.traffic.cars) near.push([c.x, c.z, Math.abs(Math.sin(c.h)), (c.x - P.x) ** 2 + (c.z - P.z) ** 2]); for (const c of G.city.parked) { const d = (c.x - P.x) ** 2 + (c.z - P.z) ** 2; if (d < 900) near.push([c.x, c.z, Math.abs(Math.sin(c.ry)), d]); }
  near.sort((a, b) => a[3] - b[3]); for (const c of near.slice(0, 7)) if (c[3] < 1300) cs.push([c[0], c[1], G.lerp(1.12, 2.62, c[2]), G.lerp(2.62, 1.12, c[2])]);
  return { items, shadow, fx, more: { world: worldMeshes, sprites: X.batch, contact: cs } };
}
/* the 8 most important moving lights: police, gunfire, headlights, your own glow */
const lampBuf = new Float32Array(32), lampCol = new Float32Array(24);
function lights(env) {
  const P = G.player.S, list = [];
  if (P.mode === 'ride' && P.fall <= 0 && env.night > .06) { const g = (G.life && G.life.ride().glow) || tint('#2ad0ff'); list.push([P.x, P.py + .14, P.z, .055 * env.night, g[0], g[1], g[2]]); if (P.braking) list.push([P.x - Math.sin(P.h) * .9, P.py + .24, P.z - Math.cos(P.h) * .9, .10 * env.night, 1, .05, .01]); }
  if (P.drift && P.drift.t > .95) list.push([P.x - Math.sin(P.h) * .5, .3, P.z - Math.cos(P.h) * .5, .35, ...(P.drift.t > 1.7 ? [1, .45, .1] : [.2, .5, 1])]);
  G.traffic.lights(list, env.night); G.combat.lights(list); if (G.race) G.race.lights(list, env.night);
  for (const l of list) { const dx = l[0] - P.x, dz = l[2] - P.z; l[7] = dx * dx + dz * dz - (l[3] > 1.2 ? 1200 : 0); } list.sort((a, b) => a[7] - b[7]);
  lampBuf.fill(0); lampCol.fill(0); for (let i = 0; i < 8 && i < list.length; i++) { const l = list[i]; lampBuf.set([l[0], l[1], l[2], l[3]], i * 4); lampCol.set([l[4], l[5], l[6]], i * 3); }
  env.lamps = lampBuf; env.lampC = lampCol;
}

/* ---------- loop ---------- */
let last = 0, acc = 0, running = false, saveT = 0, title = null;
const DT = 1 / 60;
G.slow = 1; G.slowT = 1;
function step() {
  if(G.living.paused)return;
  if(G.lick && G.lick.active){G.lick.step(DT);G.simT+=DT;return;}
  if(G.places.room){G.places.step(DT);return;}
  if(G.hud.phoneOpen){G.input.jump=G.input.tapFire=false;return;}
  if(G.photo){cam.lookT=0;updateCamera(DT);return;}
  const hour = G.runnr.hour();
  if (!G.combat.st.outcome) {
    G.player.update(DT, G.input);
    actions(DT);
  }
  G.traffic.update(DT);
  G.peds.update(DT, hour);
  G.combat.update(DT);
  G.runnr.update(DT); G.shift.step(DT); if (G.race) G.race.step(DT); if (G.life) G.life.step(DT);
  G.fx.update(DT);
  if ((dwT -= DT) <= 0) { dwT = 2; refreshDriveways(); }
  updateCamera(DT);
  G.simT += DT;
}
function render(dt, view) {
  const P = G.player.S, C = view || cam;
  G.clockMs += dt * 1000;
  if(G.lick && G.lick.active)return G.lick.draw(dt);
  if(G.places.room)return G.places.draw(dt,environment(14));
  const env = environment(G.runnr.hour()); atmosphere(env, dt); G.env = env; G.flashK = 2.2 / G.lerp(.12, 2.4, env.night); lights(env);
  env.hp = [P.x + Math.sin(P.h) * .55, P.py + .98, P.z + Math.cos(P.h) * .55];
  env.hd = (() => { const v = [Math.sin(P.h - (P.steer || 0) * .25), -.17, Math.cos(P.h - (P.steer || 0) * .25)], l = Math.hypot(...v); return v.map(x => x / l); })();
  env.hl = P.fall > 0 || P.mode === 'walk' ? 0 : G.smooth(.15, .6, env.night) * .95;
  const { items, shadow, fx, more } = gather(G.simT, env), slowmo = G.slow < .9;
  more.blur = P.fall > 0 ? -.8 : slowmo ? -.45 : P.mode === 'ride' ? G.clamp((P.v - 8.5) / 9, 0, 1) * .55 + (P.boosting ? .55 : 0) : 0; if (view) more.blur = 0; if (G.fade != null) more.fade = G.fade; if (G.combat.st.outcome) more.gray = .85;
  G.R.frame(env, C, items, shadow, fx, G.simT, more); if (view) return;
  G.hud.update(dt, cam);
  G.audio.ride(P.mode === 'ride' ? P.v : 0, P.mode === 'ride' ? Math.max(G.input.gas, P.boosting ? 1.4 : 0) : 0, P.surf); if (G.audio.world) G.audio.world(env, P);
  let sd = Infinity; for (const c of G.traffic.cars) if (c.lights) sd = Math.min(sd, Math.hypot(c.x - P.x, c.z - P.z)); G.audio.siren(sd < 220 ? sd : Infinity);
}
function loop(now) {
  if (!running) return;
  const dt = Math.min(.1, (now - last) / 1000 || DT); last = now;
  G.R.adjust(dt); G.slowT = G.combat.st.outcome ? .22 : G.lick && G.lick.active ? 1 : G.slowWant || 1; G.slow += (G.slowT - G.slow) * Math.min(1, dt * 7);
  acc += dt * G.slow; let n = 0;
  while (acc >= DT && n < 6) { step(); acc -= DT; n++; }
  if (n === 6) acc = 0;
  if ((saveT += dt) > 20) { saveT = 0; G.save(); }
  render(dt); if (G.body.pending) G.body.work(3);
  requestAnimationFrame(loop);
}
/* the title screen: the same city, alive, seen by a slow drifting camera */
function titleLoop(now) {
  if (!title || running) return; const dt = Math.min(.05, (now - last) / 1000 || DT); last = now; title.t += dt; G.simT += dt;
  G.traffic.update(dt); G.peds.update(dt, 19); G.fx.update(dt); G.R.adjust(dt); drawTitle(dt); G.body.work(6); requestAnimationFrame(titleLoop);
}
function drawTitle(dt) {
  const p = G.player.S, t = title.t, keep = { x: p.x, z: p.z, y: p.y, py: p.py, h: p.h, mode: p.mode, lean: p.lean, v: p.v, foot: p.foot, steer: p.steer, look: p.look, fall: p.fall }, tm = G.runnr.st.t, wx = G.settings.weather, wet = G.wet, X = title.x, Z = title.z;
  Object.assign(p, { x: X, z: Z, y: .02, py: .02, h: title.h, mode: 'ride', v: 0, foot: 1, steer: .25, look: Math.sin(t * .3) * .8, fall: 0 }); G.runnr.st.t = 19.05 * 3600; G.settings.weather = 'clear'; G.wet = .82;
  const tall = innerHeight > innerWidth, a = title.h + Math.PI + .52 + Math.sin(t * .11) * .22, r = (tall ? 4.6 : 3.5) + Math.sin(t * .07) * .35, view = title.cam; view.eye = [X + Math.sin(a) * r, .62 + Math.sin(t * .09) * .14 + (tall ? .3 : 0), Z + Math.cos(a) * r]; const rx = -Math.cos(a + Math.PI), rz = Math.sin(a + Math.PI), sh = tall ? 0 : -1.05; view.at = [X + rx * sh, tall ? 1.35 : 1.22, Z + rz * sh]; view.yaw = a + Math.PI; view.focus = [X, 0, Z]; view.fov = tall ? 1.12 : .80; view.up = [0, 1, 0];
  const ce = cam.eye, ca = cam.at, cf = cam.focus, cy = cam.yaw; cam.eye = view.eye; cam.at = view.at; cam.focus = view.focus; cam.yaw = view.yaw; render(dt, view); cam.eye = ce; cam.at = ca; cam.focus = cf; cam.yaw = cy; Object.assign(p, keep); G.runnr.st.t = tm; G.settings.weather = wx; G.wet = wet;
}

const nextFrame = () => new Promise(r => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 60); });
async function boot() {
  const cv = document.getElementById('cv'), bar = document.getElementById('loadbar'), say = document.getElementById('loadsay');
  const at = async (k, msg) => { if (bar) bar.style.width = Math.round(k * 100) + '%'; if (say && msg) say.textContent = msg; await nextFrame(); };
  await at(.04, 'Waking up the graphics card');
  let ok = false; try { ok = G.R.init(cv); } catch (e) { console.error(e); }
  if (!ok) { document.getElementById('nogl').classList.remove('hide'); return; }
  G.R.setQuality(G.settings.q); G.audio.setVol(G.settings.vol);
  const tb = performance.now();
  await at(.18, 'Painting signs'); G.R.setAtlas(G.tex.build(G.city.SIGNS, G.city.STREETS), G.fx.NAMES); G.R.setDetail(G.detail.build(), G.detail);
  await at(.28, 'Building cars and scooters'); G.models.init();
  await at(.40, 'Laying out the blocks'); G.city.build();
  await at(.58, 'Pouring concrete');
  const kind = k => k === 'sig' ? { near: G.models.signal.head, far: G.models.signal.head, shade: false, mirror: true } : G.models.props[k];
  for (const c of G.city.chunks()) { const mesh = G.R.mesh(c.mb), b = mesh.box, o = { mesh, cx: (b[0] + b[3]) / 2, cz: (b[2] + b[5]) / 2, r: Math.hypot(b[3] - b[0], b[5] - b[2]) / 2 + 2, props: [] }; for (const k in c.props) { const d = kind(k); if (!d) { console.warn('no model for ' + k); continue; } const inst = G.R.instances(new Float32Array(c.props[k])); o.props.push({ k, near: G.R.instanced(d.near, inst), far: d.far === d.near ? null : G.R.instanced(d.far, inst), shade: d.shade, mirror: d.mirror, skipFar: d.skipFar }); } for (const q of o.props) if (!q.far) q.far = q.near; if (c.soft && c.soft.n) o.soft = G.R.mesh(c.soft); c.mb = c.soft = null; worldMeshes.push(o); }
  groundMesh = G.R.mesh(G.city.ground());
  await at(.72, 'Turning on the street lights'); { const C = G.city, wall = (x, z) => { for (const b of C.query(x, z, .1)) if (b.h > 2.6 && b.k !== 'pole' && b.k !== 'tree' && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true; return false; }; G.R.bakeLight(C.lightList(), -34, -34, C.WX + 34, C.WZ + 34, wall); }
  await at(.80, 'Waking the neighbors'); G.body.init(); G.body.work(0, [['hoodM', 1], ['hoodM', 0], ['head0', 0], ['hair:fade', 0], ['bag', 0], ['teeM', 1], ['teeF', 1]]);
  await at(.92, 'Starting traffic');
  const buildMs = performance.now() - tb;
  G.traffic.spawn(52, 5); G.peds.spawn(120); G.combat.init();
  const H = G.city.home; G.player.place(H.x + 3.2, H.z + 1.2, 0); G.slot = 0;
  refreshDriveways(); cam.yaw = G.player.S.h; for (let i = 0; i < 40; i++) updateCamera(.05);
  G.hud.buildMap(); G.hud.initControls(); if (G.life) G.life.init(); if (G.race) G.race.init();
  title = { t: 0, x: G.city.xs[4] + 8.6, z: G.city.zs[3] + 2.4, h: -1.18, cam: { eye: [0, 1, 0], at: [0, 0, 0], fov: .8, yaw: 0, focus: [0, 0, 0] } };
  drawTitle(DT); await at(1, 'Ready'); document.getElementById('loading').classList.add('out'); setTimeout(() => document.getElementById('loading').remove(), 800); last = performance.now(); requestAnimationFrame(titleLoop);
  document.getElementById('guide').onclick = () => document.getElementById('how').showModal();
  const go = () => {
    if (running) return;
    G.audio.start(); title = null; G.R.resetShadows(); G.fx.clear();
    document.getElementById('title').classList.add('hide'); document.getElementById('hud').classList.remove('hide');
    if(G.slot) G.save();
    running = true; last = performance.now(); requestAnimationFrame(loop);
  };
  const slots=document.getElementById('slots');
  function launch(n,fresh){
    G.slot=n;
    if(n && !fresh && !G.load()){G.slot=0;slots.innerHTML='<h2>That save did not load</h2><p>It has been left untouched. Try another slot.</p><button id="back">Back</button>';slots.querySelector('#back').onclick=menu;return;}
    if(slots.open)slots.close();
    if(!n) G.combat.setTest(true);
    if(fresh) G.runnr.firstDrop(); else if(n && !G.runnr.st.story && !G.runnr.st.done && !G.runnr.st.order) G.hud.toast('First shift · Open Runnr and tap Go Online to start delivering.', 'info');
    refreshDriveways(); cam.yaw=G.player.S.h; for(let i=0;i<40;i++)updateCamera(.05);
    if(G.life)G.life.loaded();
    go();
  }
  function intro(n){
    slots.innerHTML='<small>CHAPTER 01　 /　 MONDAY 8:30 AM</small><h2>First shift</h2><p>You moved in last night. This morning there’s a note under your door. <b>$175 rent due Sunday.</b> You’ve got $23 and a charged scooter.</p><p><b>RIOS</b>　“Remember that delivery app I showed you? I got you on the list. First pickup’s around the corner. Meet me at your place after the drop.”</p><p>Follow the orange arrow. Stop at the restaurant, then stop at the green marker to deliver.</p><button id="begin">Take the first order →</button><button id="back">Back</button>';
    slots.querySelector('#begin').onclick=()=>launch(n,true);
    slots.querySelector('#back').onclick=menu;
  }
  function menu(){
    slots.innerHTML='<small>NIGHT SHIFT　 /　 CAREER</small><h2>Choose a save</h2>';
    for(const n of [1,2,3]){
      const btn=document.createElement('button');
      try{
        const raw=localStorage.getItem(G.slotKey(n)), d=JSON.parse(raw);
        if(raw!==null && (!d || d.v!==1 || !d.p || !Number.isFinite(d.cash)))throw Error();
        btn.textContent='0'+n+'   /   '+(d?'Day '+(1+Math.floor(d.t/86400))+'  ·  '+G.runnr.money(d.cash)+'  ·  '+d.done+' drops'+(d.combat?.test?'  ·  Reset test gear':''):'New career   +');
        btn.onclick=()=>d?launch(n,false):intro(n);
      }catch(e){btn.textContent='Slot '+n+' unavailable';btn.disabled=true;}
      slots.append(btn);
    }
    slots.insertAdjacentHTML('beforeend','<p>Autosaves on this browser. Test Mode is separate.</p><button id="back">Back</button>');
    slots.querySelector('#back').onclick=()=>slots.close();
    if(!slots.open)slots.showModal();
  }
  document.getElementById('play').onclick=menu;
  document.getElementById('practice').onclick=()=>launch(0,false);
  window.addEventListener('pagehide',()=>{if(running && !G.combat.st.outcome)G.save();});
  document.addEventListener('visibilitychange', () => { if (document.hidden && running && !G.combat.st.outcome) G.save(); });
  addEventListener('resize',()=>{if(running)return;last=performance.now();});
  // test hooks
  window.GAME = {
    G, cam,
    run(seconds, inp, draw = true) { Object.assign(G.input, inp || {}); G.input.auto = true; const n = Math.round(seconds / DT); for (let i = 0; i < n; i++) step(); if (draw) render(DT); return G.player.S; },
    frame() { render(DT); },
    setHour(h) { const s = G.runnr.st; s.t = Math.floor(s.t / 86400) * 86400 + h * 3600; s.lastDay = G.runnr.day(); },
    start: go, pause() { running = false; },
    stats() { let v = 0, i = 0, inst = 0; for (const w of worldMeshes) { v += w.mesh.verts; i += w.mesh.n; for (const p of w.props) inst += p.near.count; } return { buildMs: Math.round(buildMs), chunkVerts: v, chunkTris: i / 3, propInstances: inst }; }
  };
}
boot();
