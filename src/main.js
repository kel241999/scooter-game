/* main: time of day lighting, chase camera, actions (charge, sleep), the frame loop and start-up. */
G.events = {};
G.on = (e, f) => (G.events[e] = G.events[e] || []).push(f);
G.emit = (e, d) => (G.events[e] || []).forEach(f => f(d));
G.settings = { q: matchMedia('(pointer:coarse)').matches ? 1 : 2, vol: .7 };
try { Object.assign(G.settings, JSON.parse(localStorage.getItem('scoot.settings') || '{}')); } catch (e) { }
G.saveSettings = () => { try { localStorage.setItem('scoot.settings', JSON.stringify(G.settings)); } catch (e) { } };

/* ---------- time of day ---------- */
const SKY_KEYS = [
  // hour, sun/moon light, sky ambient, ground ambient, horizon, zenith, fog
  [0, '#4a5a80', '#1a2440', '#0a0c12', '#141c30', '#03050c', '#0e1422'],
  [5.2, '#4a5a80', '#1a2440', '#0a0c12', '#1a2034', '#05070f', '#121828'],
  [6.4, '#ff9a5a', '#4a5a7a', '#2a2018', '#f09060', '#2a3a6a', '#a07a6a'],
  [8, '#ffe4c0', '#7a9ac8', '#4a4232', '#b8cce0', '#4a7ac0', '#a8b8cc'],
  [12, '#fff6e8', '#8eb0e0', '#5a5040', '#c8d8ec', '#3a6ab8', '#b8c8dc'],
  [16.5, '#ffe2b4', '#7a98c8', '#4a4030', '#c4ccd8', '#3a64b0', '#b0b8c8'],
  [18.4, '#ff8040', '#5a5a80', '#2a2018', '#ff9a5a', '#3a3a70', '#b07a6a'],
  [19.4, '#a04a5a', '#2e2e50', '#100c10', '#6a3a5a', '#141838', '#3a2a40'],
  [20.6, '#4a5a80', '#1a2440', '#0a0c12', '#141c30', '#03050c', '#0e1422'],
  [24, '#4a5a80', '#1a2440', '#0a0c12', '#141c30', '#03050c', '#0e1422']
];
const lampBuf = new Float32Array(48);
function environment(hour) {
  let i = 0; while (i < SKY_KEYS.length - 2 && SKY_KEYS[i + 1][0] <= hour) i++;
  const a = SKY_KEYS[i], b = SKY_KEYS[i + 1], t = G.smooth(0, 1, (hour - a[0]) / (b[0] - a[0]));
  const c = k => G.mixc(G.col(a[k]), G.col(b[k]), t);
  const th = (hour - 6) / 12 * Math.PI, sv = [Math.cos(th) * .8, Math.sin(th), .45], l = Math.hypot(...sv); sv.forEach((v, k) => sv[k] = v / l);
  const night = 1 - G.smooth(-.06, .14, sv[1]);
  const moon = [-sv[0], Math.abs(sv[1]) * .7 + .3, -sv[2]], ml = Math.hypot(...moon); moon.forEach((v, k) => moon[k] = v / ml);
  const sun = sv[1] > .02 ? sv : moon;
  const dayK = G.lerp(2.7, .35, night);
  return {
    sunVis: sv, sun, night, sunC: c(1).map(v => v * dayK), sky: c(2).map(v => v * G.lerp(.85, 1.0, night)), gnd: c(3).map(v => v * .8),
    hor: c(4), zen: c(5), fog: c(6).map(v => v * .9), fogD: G.lerp(.0043, .0058, night)
  };
}

/* ---------- camera ---------- */
const cam = { eye: [0, 3, -5], at: [0, 1, 0], fov: 1.05, yaw: 0, focus: [0, 0, 0], dist: 4 };
function updateCamera(dt) {
  const P = G.player.S;
  const target = P.v < -.2 ? cam.yaw : P.h;
  cam.yaw += G.angDiff(cam.yaw, target) * Math.min(1, dt * (P.fall > 0 ? 1 : 4.5));
  const sp = Math.max(0, P.v), walk = P.mode === 'walk';
  let dist = walk ? 3.6 : 5.0 + sp * .16, hgt = walk ? 1.95 : 2.35 + sp * .05;
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
  // pull in if a wall is behind us
  for (let k = .3; k <= 1.001; k += .1) {
    const x = P.x - fx * dist * k, z = P.z - fz * dist * k;
    let hit = false; for (const bx of G.city.query(x, z, .5)) if (bx.h > 2.2 && x > bx.x0 - .3 && x < bx.x1 + .3 && z > bx.z0 - .3 && z < bx.z1 + .3) { hit = true; break; }
    if (hit) { dist *= Math.max(.35, k - .12); break; }
  }
  cam.dist += (dist - cam.dist) * Math.min(1, dt * 5);
  const sh = P.shake * .12, rnd = () => (Math.random() - .5) * sh;
  const ey = [P.x - fx * cam.dist + rnd(), P.y + hgt + rnd(), P.z - fz * cam.dist + rnd()];
  for (let k = 0; k < 3; k++) cam.eye[k] += (ey[k] - cam.eye[k]) * Math.min(1, dt * 12);
  cam.at = [P.x + fx * 4.2, P.y + 1.15, P.z + fz * 4.2];
  cam.fov += ((60 + sp * 1.4) * Math.PI / 180 - cam.fov) * Math.min(1, dt * 3);
  cam.focus = [P.x, P.y, P.z];
}

/* ---------- things in the world you can do ---------- */
G.actionHere = function () {
  const P = G.player.S, r = G.runnr, sc = G.player.scooterPos();
  if (P.fall > 0) return null;
  for (const c of G.city.chargers) if (Math.hypot(sc.x - c.x, sc.z - c.z) < 2.8 && Math.hypot(P.x - c.x, P.z - c.z) < 4 && Math.abs(P.v) < .6 && (P.mode === 'walk' || true))
    return { label: P.charging ? 'STOP' : c.price ? 'CHARGE $' + (c.price * 100 / 100).toFixed(2) + '/%' : 'CHARGE', charger: c };
  const H = G.city.home;
  if (H && Math.hypot(P.x - H.x, P.z - H.z) < 3 && Math.abs(P.v) < .6) { const h = r.hour(); if (h >= 18 || h < 5) return { label: 'SLEEP', sleep: true }; }
  return null;
};
let actLatch = false, chargeAcc = 0, mountLatch = false;
function actions(dt) {
  const P = G.player.S, inp = G.input; let a = G.actionHere();
  if (inp.mount && !mountLatch) { mountLatch = true; if (P.mode === 'ride') G.player.hopOff(); else G.player.hopOn(); }
  if (!inp.mount) mountLatch = false;
  if (inp.act && !actLatch) {
    actLatch = true;
    if (a && a.sleep) G.runnr.sleep();
    else if (a && a.charger) { P.charging = !P.charging; if (P.charging) G.hud.toast('Charging at ' + a.charger.name + (a.charger.price ? ' · $' + a.charger.price.toFixed(2) + ' per 1%' : ' · free'), 'info'); }
  }
  if (!inp.act) actLatch = false;
  if (P.charging) {
    const sc = G.player.scooterPos(), ch = G.city.chargers.find(c => Math.hypot(sc.x - c.x, sc.z - c.z) < 2.8);
    if (ch && (!a || !a.charger)) a = { charger: ch };
    if (!ch || (P.mode === 'ride' && Math.abs(P.v) > .6) || P.batt >= 1) { if (P.batt >= 1) G.hud.toast('Battery full.', 'good'); P.charging = false; return; }
    const rate = .0065;  // about 2.5 real minutes from empty
    const before = P.batt; G.player.charge(dt, rate);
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

/* ---------- draw lists ---------- */
let worldMeshes = [], groundMesh;
const colorCache = {};
const tint = hex => colorCache[hex] || (colorCache[hex] = G.col(hex));
function gather(t) {
  const items = [{ mesh: groundMesh }], shadow = [], beams = [], P = G.player.S;
  const fwd = [Math.sin(cam.yaw), Math.cos(cam.yaw)];
  for (const ch of worldMeshes) {
    const dx = ch.cx - cam.eye[0], dz = ch.cz - cam.eye[2], d = Math.hypot(dx, dz);
    if (d > 230) continue;
    if (d > 70 && (dx * fwd[0] + dz * fwd[1]) / d < -.35) continue;
    items.push({ mesh: ch.mesh });
    if (Math.hypot(ch.cx - P.x, ch.cz - P.z) < 90) shadow.push({ mesh: ch.mesh });
  }
  for (const c of G.city.parked) { const dx = c.x - P.x, dz = c.z - P.z; if (dx * dx + dz * dz < 130 * 130) G.models.drawCar(items, dx * dx + dz * dz < 55 * 55 ? shadow : null, { x: c.x, z: c.z, ry: c.ry, type: c.type, mul: tint(c.color) }, false); }
  for (const h of G.city.houses) if (h.car && G.runnr.isHome(h)) { const c = h.car, dx = c.x - P.x, dz = c.z - P.z; if (dx * dx + dz * dz < 120 * 120) G.models.drawCar(items, dx * dx + dz * dz < 55 * 55 ? shadow : null, { x: c.x, z: c.z, y: .15, ry: c.ry, type: c.type, mul: tint(c.color) }, false); }
  G.traffic.draw(items, shadow, cam);
  G.peds.draw(items, shadow, cam);
  G.player.draw(items, shadow);
  const tg = G.runnr.target();
  if (tg) { const m = G.M4.T(tg.x, .16, tg.z); beams.push({ mesh: G.models.beam, m, col: tg.col.map(v => v * .5) }, { mesh: G.models.ring, m, col: tg.col }); }
  if (P.batt < .3 || P.charging) for (const c of G.city.chargers) beams.push({ mesh: G.models.ring, m: G.M4.T(c.x, .16, c.z), col: [.1, .5, 1] });
  return { items, shadow, beams };
}
function lights(env, out) {
  const P = G.player.S, list = [];
  if (env.night > .02) {
    for (const l of G.city.lamps) { const dx = l[0] - P.x, dz = l[2] - P.z; list.push([l[0], l[1], l[2], 1, dx * dx + dz * dz]); }
    const cl = []; G.traffic.lights(cl); for (const l of cl) { const dx = l[0] - P.x, dz = l[2] - P.z; list.push([l[0], l[1], l[2], l[3], dx * dx + dz * dz]); }
    list.sort((a, b) => a[4] - b[4]);
  }
  out.fill(0);
  for (let i = 0; i < 12 && i < list.length; i++) { out[i * 4] = list[i][0]; out[i * 4 + 1] = list[i][1]; out[i * 4 + 2] = list[i][2]; out[i * 4 + 3] = list[i][3] * env.night; }
  return out;
}

/* ---------- loop ---------- */
let last = 0, acc = 0, running = false, simT = 0, saveT = 0;
const DT = 1 / 60;
function step() {
  const hour = G.runnr.hour();
  G.player.update(DT, G.input);
  actions(DT);
  G.traffic.update(DT);
  G.peds.update(DT, hour);
  G.runnr.update(DT);
  if ((dwT -= DT) <= 0) { dwT = 2; refreshDriveways(); }
  updateCamera(DT);
  simT += DT;
}
function render(dt) {
  const P = G.player.S, env = environment(G.runnr.hour());
  env.lamps = lights(env, lampBuf);
  env.hp = [P.x + Math.sin(P.h) * .7, P.y + 1.05, P.z + Math.cos(P.h) * .7];
  env.hd = (() => { const v = [Math.sin(P.h), -.2, Math.cos(P.h)], l = Math.hypot(...v); return v.map(x => x / l); })();
  env.hl = P.fall > 0 ? 0 : G.smooth(.15, .6, env.night);
  const { items, shadow, beams } = gather(simT);
  G.R.frame(env, cam, items, shadow, beams, simT);
  G.hud.update(dt, cam);
  G.audio.ride(P.v, G.input.gas, P.surf);
}
function loop(now) {
  if (!running) return;
  const dt = Math.min(.1, (now - last) / 1000 || DT); last = now;
  acc += dt; let n = 0;
  while (acc >= DT && n < 6) { step(); acc -= DT; n++; }
  if (n === 6) acc = 0;
  if ((saveT += dt) > 20) { saveT = 0; G.save(); }
  render(dt);
  requestAnimationFrame(loop);
}

function boot() {
  const cv = document.getElementById('cv');
  let ok = false; try { ok = G.R.init(cv); } catch (e) { console.error(e); }
  if (!ok) { document.getElementById('nogl').classList.remove('hide'); return; }
  G.R.setQuality(G.settings.q); G.audio.setVol(G.settings.vol);
  G.city.build();
  worldMeshes = G.city.chunks().map(c => ({ mesh: G.R.mesh(c.mb), cx: c.cx, cz: c.cz }));
  groundMesh = G.R.mesh(G.city.ground());
  G.models.init();
  G.traffic.spawn(42);
  G.peds.spawn(80);
  const H = G.city.home;
  G.player.place(H.x + 3.2, H.z + 1.2, 0);
  const had = G.load();
  if (had) { document.getElementById('play').textContent = 'CONTINUE'; document.getElementById('fresh').classList.remove('hide'); }
  refreshDriveways();
  cam.yaw = G.player.S.h; updateCamera(1);
  G.hud.buildMap(); G.hud.initControls();
  // draw one frame behind the title so it is not black
  render(0);
  const go = () => {
    G.audio.start();
    document.getElementById('title').classList.add('hide'); document.getElementById('hud').classList.remove('hide');
    if (!had) setTimeout(() => G.hud.toast('Open your phone 📱 and go online to get orders.', 'info'), 600);
    running = true; last = performance.now(); requestAnimationFrame(loop);
  };
  document.getElementById('play').onclick = go;
  document.getElementById('fresh').onclick = e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to wipe your save'; return; } try { localStorage.removeItem('scoot.save1'); } catch (er) { } location.reload(); };
  // test hooks
  window.GAME = {
    G, cam,
    run(seconds, inp) { Object.assign(G.input, inp || {}); const n = Math.round(seconds / DT); for (let i = 0; i < n; i++) step(); render(DT); return G.player.S; },
    frame() { render(DT); },
    setHour(h) { const s = G.runnr.st; s.t = Math.floor(s.t / 86400) * 86400 + h * 3600; s.lastDay = G.runnr.day(); },
    start: go
  };
}
boot();
