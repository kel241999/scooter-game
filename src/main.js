/* main: time of day lighting, the camera, actions (charge, sleep, talk), draw lists, the frame loop and start-up. */
G.events = {};
G.on = (e, f) => (G.events[e] = G.events[e] || []).push(f);
G.emit = (e, d) => (G.events[e] || []).forEach(f => f(d));
G.settings = { gfx: matchMedia('(pointer:coarse)').matches ? 1 : 2, vol: .7 };
try { Object.assign(G.settings, JSON.parse(localStorage.getItem('scoot.settings') || '{}')); } catch (e) { }
G.saveSettings = () => { try { localStorage.setItem('scoot.settings', JSON.stringify(G.settings)); } catch (e) { } };
G.simT = 0; G.clockMs = 0;

/* ---------- camera: follows behind, drag to look around ---------- */
const cam = { eye: [0, 3, -5], at: [0, 1, 0], fov: 1.05, yaw: 0, pitch: 0, focus: [0, 0, 0], dist: 4, lookT: 9, side: 0 };
function updateCamera(dt) {
  const P = G.player.S, walk = P.mode === 'walk';
  if (G.look.dx || G.look.dy) { cam.yaw -= G.look.dx * .0065; cam.pitch = G.clamp(cam.pitch + G.look.dy * .004, -.3, .55); G.look.dx = G.look.dy = 0; cam.lookT = 0; }
  cam.lookT += dt;
  if (!G.look.active && cam.lookT > (walk ? 1.0 : .5)) {
    let target = null;
    if (walk) { if (P.aiming) target = P.aimH; else if (Math.abs(P.v) > .6) target = P.h; }
    else target = P.v < -.2 ? null : P.h;
    if (target != null) cam.yaw += G.angDiff(cam.yaw, target) * Math.min(1, dt * (walk ? (P.aiming ? 7 : 1.7) : (P.fall > 0 ? 1 : 4.5)));
    cam.pitch += (0 - cam.pitch) * Math.min(1, dt * 1.2);
  }
  G.camYaw = cam.yaw;
  const sp = Math.max(0, P.v);
  let dist = walk ? (P.aiming ? 2.6 : 3.3) : 4.0 + sp * .13 + (P.air ? .5 : 0), hgt = walk ? 1.85 : 1.98 + sp * .04;
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), rx = -Math.cos(cam.yaw), rz = Math.sin(cam.yaw);
  cam.side += ((walk && P.aiming ? .55 : 0) - cam.side) * Math.min(1, dt * 6);
  for (let k = .3; k <= 1.001; k += .1) {
    const x = P.x - fx * dist * k, z = P.z - fz * dist * k;
    let hit = false; for (const bx of G.city.query(x, z, .5)) if (bx.h > 2.2 && x > bx.x0 - .3 && x < bx.x1 + .3 && z > bx.z0 - .3 && z < bx.z1 + .3) { hit = true; break; }
    if (hit) { dist *= Math.max(.35, k - .12); break; }
  }
  cam.dist += (dist - cam.dist) * Math.min(1, dt * 5);
  const sh = P.shake * .12, rnd = () => (Math.random() - .5) * sh, py = cam.pitch * cam.dist * 1.1;
  const ey = [P.x - fx * cam.dist + rx * cam.side + rnd(), P.y + hgt + py + rnd(), P.z - fz * cam.dist + rz * cam.side + rnd()];
  for (let k = 0; k < 3; k++) cam.eye[k] += (ey[k] - cam.eye[k]) * Math.min(1, dt * 12);
  cam.at = [P.x + fx * 4.2 + rx * cam.side, P.y + 1.15 - py * .3, P.z + fz * 4.2 + rz * cam.side];
  cam.fov += ((60 + sp * (walk ? .5 : 1.4)) * Math.PI / 180 - cam.fov) * Math.min(1, dt * 3);
  cam.focus = [P.x, P.y, P.z];
}

/* ---------- things in the world you can do ---------- */
G.actionHere = function () {
  const P = G.player.S, r = G.runnr, sc = G.player.scooterPos();
  if (P.fall > 0) return null;
  if (G.combat.plugNear()) return { label: 'TALK', plug: true };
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
  if (inp.act && !actLatch) {
    actLatch = true;
    if (a && a.plug) G.hud.openShop();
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

/* ---------- what is on screen ---------- */
const scene = { chunks: [], items: [], chars: [], fx: [], parts: null, hurt: 0, gray: 0, fade: 0 };
const colorCache = {};
const tint = hex => colorCache[hex] || (colorCache[hex] = G.col(hex));
function gather(t, env) {
  const items = scene.items = [], chars = scene.chars = [], fx = scene.fx = [], P = G.player.S;
  const out = { items, chars, fx, cam };
  for (const c of G.city.parked) { const dx = c.x - P.x, dz = c.z - P.z; if (dx * dx + dz * dz < 150 * 150) G.CARS.draw(items, { x: c.x, z: c.z, y: c.y || 0, ry: c.ry, type: c.type, mul: tint(c.color), id: c }, false, cam, env.night); }
  for (const h of G.city.houses) if (h.car && G.runnr.isHome(h)) { const c = h.car, dx = c.x - P.x, dz = c.z - P.z; if (dx * dx + dz * dz < 130 * 130) G.CARS.draw(items, { x: c.x, z: c.z, y: .15, ry: c.ry, type: c.type, mul: tint(c.color), id: c }, false, cam, env.night); }
  // traffic light bulbs
  const S = G.models.signal;
  for (const sig of G.city.signals) {
    if (Math.abs(sig.x - P.x) > 160 || Math.abs(sig.z - P.z) > 160) continue;
    for (const hd of sig.heads) {
      const st = G.city.signalState(sig, hd.axis, G.simT), y = st === 'r' ? .82 : st === 'y' ? .5 : .18;
      items.push({ mesh: st === 'r' ? S.red : st === 'y' ? S.yellow : S.green, m: G.M4.mul(G.M4.trs(hd.x, hd.y, hd.z, hd.ry), G.M4.T(0, y, .14)), emi: G.lerp(1, .55, env.night), ns: true });
    }
  }
  G.traffic.draw(items, null, cam, env, out);
  G.peds.draw(items, null, cam, out);
  G.combat.draw(items, null, cam, fx, out);
  G.player.draw(items, null, out);
  // glow around police lights
  const ph = (G.clockMs / 110 | 0) % 3;
  for (const c of G.traffic.cars) if (c.lights && Math.hypot(c.x - P.x, c.z - P.z) < 120) {
    const km = G.models.cars[c.type], y = (km.lightY || 1.6), lz = km.lightZ || 0, sx = Math.cos(c.h) * .32, sz = -Math.sin(c.h) * .32, bx = c.x + Math.sin(c.h) * lz, bz = c.z + Math.cos(c.h) * lz, k = G.lerp(1.2, .5, env.night);
    if (ph === 0) fx.push({ mesh: G.models.fx.glow, m: billboardM([bx - sx, y, bz - sz], 1.1), col: [3 * k, .2 * k, .12 * k], a: 1 });
    if (ph === 1) fx.push({ mesh: G.models.fx.glow, m: billboardM([bx + sx, y, bz + sz], 1.1), col: [.2 * k, .5 * k, 3 * k], a: 1 });
  }
  const tg = G.runnr.target(), fk = G.lerp(1.2, .16, env.night);
  if (tg) { const m = G.M4.T(tg.x, .16, tg.z); fx.push({ mesh: G.models.beam, m, col: tg.col.map(v => v * .5 * fk), beam: true }, { mesh: G.models.ring, m, col: tg.col.map(v => v * 1.4 * fk) }); }
  if (P.batt < .3 || P.charging) for (const c of G.city.chargers) fx.push({ mesh: G.models.ring, m: G.M4.T(c.x, .16, c.z), col: [.1 * fk, .5 * fk, fk] });
  if (P.mode === 'walk') { const SC = G.player.SC; fx.push({ mesh: G.models.ring, m: G.M4.mul(G.M4.T(SC.x, .02, SC.z), scaleM(.35)), col: [fk, .8 * fk, .1 * fk], a: .6 }); }
  const pl = G.city.places.plug; if (pl && Math.hypot(pl.x - P.x, pl.z - P.z) < 60) fx.push({ mesh: G.models.ring, m: G.M4.mul(G.M4.T(pl.x, .02, pl.z), scaleM(.4)), col: [fk, .85 * fk, .2 * fk], a: .5 });
  return scene;
}
const scaleM = (s, y = 1) => new Float32Array([s, 0, 0, 0, 0, y, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]);
function billboardM(p, s) {
  const f0 = [cam.at[0] - cam.eye[0], cam.at[1] - cam.eye[1], cam.at[2] - cam.eye[2]], l = Math.hypot(...f0), f = f0.map(v => v / l);
  let r = [f[2], 0, -f[0]]; const rl = Math.hypot(...r) || 1; r = r.map(v => v / rl);
  const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  return new Float32Array([r[0] * s, r[1] * s, r[2] * s, 0, u[0] * s, u[1] * s, u[2] * s, 0, -f[0], -f[1], -f[2], 0, p[0], p[1], p[2], 1]);
}
/* the lights nearest you: street lamps, signs, headlights, police lights and muzzle flashes. Farther lamps are in the city light map. */
function lights(env) {
  const P = G.player.S, L = [];
  if (env.night > .02) for (const l of G.city.lamps) {
    const dx = l[0] - P.x, dz = l[2] - P.z, d = Math.hypot(dx, dz); if (d > 44) continue; const c = l[3] || [1, .66, .34], k = env.night * (l[4] || 1) * (1 - G.smooth(28, 42, d));
    L.push({ x: l[0], y: l[1], z: l[2], r: 17, cr: c[0] * k * 26, cg: c[1] * k * 26, cb: c[2] * k * 26, dx: 0, dy: -1, dz: 0, cone: l[5] ? null : .12, d: d - (l[5] ? 0 : 2), lamp: !l[5] && l[1] > 5 });
  }
  G.traffic.lights(L, env.night); G.combat.lights(L); if (G.player.lights) G.player.lights(L, env);
  for (const l of L) if (l.d == null) l.d = Math.hypot(l.x - P.x, l.z - P.z) - (l.pri || 0);
  L.sort((a, b) => a.d - b.d);
  // the two closest street lamps cast shadows, and have to be first in the list
  const sl = L.filter(l => l.lamp && l.d < 13).slice(0, 2); for (const l of sl) l.shadow = 1 - G.smooth(7, 12.5, l.d);
  env.lights = sl.concat(L.filter(l => !sl.includes(l)));
}

/* ---------- loop ---------- */
let last = 0, acc = 0, running = false, saveT = 0;
const DT = 1 / 60;
const REST = { gas: 0, brake: 0, steer: 0, mx: 0, my: 0 };
function step() {
  const hour = G.runnr.hour();
  if (!G.combat.st.outcome) {
    G.player.update(DT, G.input);
    actions(DT);
  } else if (G.combat.st.outcome === 'wasted') G.player.update(DT, REST);
  G.traffic.update(DT);
  G.peds.update(DT, hour);
  G.combat.update(DT);
  G.runnr.update(DT);
  if ((dwT -= DT) <= 0) { dwT = 2; refreshDriveways(); }
  updateCamera(DT);
  G.simT += DT;
}
let envNow = null, fadeIn = 0;
function render(dt) {
  const P = G.player.S, h = G.runnr.hour(); G.SKY.weather(G.runnr.day(), h, Math.max(dt, .0001));
  const env = envNow = G.SKY.env(h);
  G.frameN = (G.frameN || 0) + 1; G.frameDt = dt; G.clockMs += dt * 1000; G.flashK = G.lerp(6, 1, env.night); G.night = env.night;
  lights(env); gather(G.simT, env);
  if (G.fx) scene.parts = G.fx.update(dt, env, cam);
  scene.hurt = P.fall > 0 ? .22 : Math.max(G.combat.st.hurtFlash * 1.5, Math.min(.55, Math.max(0, P.inj - 25) / 130));
  { const o = G.combat.st, t = o.outT || 0; if (o.outcome) { scene.gray = G.smooth(0, .8, t) * (o.outcome === 'wasted' ? .95 : .55); scene.fade = G.smooth(3.4, 4.05, t); fadeIn = 1; } else { fadeIn = Math.max(0, (fadeIn || 0) - dt * 1.7); scene.gray = 0; scene.fade = fadeIn; } }
  if (G.camJump) { G.camJump = false; cam.yaw = P.h; updateCamera(1); updateCamera(1); cam.cut = true; }
  G.R.frame(env, cam, scene, Math.max(dt, .001), G.simT);
  G.hud.update(dt, cam);
  G.audio.ride(P.mode === 'ride' ? P.v : 0, P.mode === 'ride' ? G.input.gas : 0, P.surf);
  let sd = Infinity; for (const c of G.traffic.cars) if (c.lights) sd = Math.min(sd, Math.hypot(c.x - P.x, c.z - P.z)); G.audio.siren(sd < 220 ? sd : Infinity);
}
function loop(now) {
  if (!running) return;
  const dt = Math.min(.1, (now - last) / 1000 || DT); last = now;
  const oc = G.combat.st.outcome; if (oc) G.combat.overStep(dt); acc += dt * (oc ? .3 : 1); let n = 0;
  while (acc >= DT && n < 6) { step(); acc -= DT; n++; }
  if (n === 6) acc = 0;
  if ((saveT += dt) > 20) { saveT = 0; G.save(); }
  G.R.adapt(dt * 1000);
  render(dt);
  requestAnimationFrame(loop);
}

async function boot() {
  const cv = document.getElementById('cv'), $ = id => document.getElementById(id), bar = $('lbar'), msg = $('lmsg');
  let ok = false; try { ok = G.R.init(cv); } catch (e) { console.error(e); }
  if (!ok) { $('nogl').classList.remove('hide'); return; }
  const tb = performance.now(), marks = []; let n = 0; const N = 9;
  const step1 = async t => { marks.push([t, Math.round(performance.now() - tb)]); if (msg) msg.textContent = t; if (bar) bar.style.width = Math.min(96, ++n / N * 100) + '%'; await new Promise(r => setTimeout(r, 16)); };
  try { await Promise.race([Promise.all(['SG Anton', 'SG Archivo', 'SG Bitter', 'SG Comic'].map(f => document.fonts.load('40px "' + f + '"'))), new Promise(r => setTimeout(r, 2500))]); } catch (e) { }
  G.R.setQuality(G.settings.gfx); G.audio.setVol(G.settings.vol);
  try { for (const t of G.R.load()) await step1(t); } catch (e) { console.error(e); $('nogl').classList.remove('hide'); $('nogl').textContent = 'The graphics could not start on this device. ' + e.message.slice(0, 160); return; }
  await step1('Parking the cars'); G.models.init();
  await step1('Building the block'); G.city.build();
  await step1('Planting trees');
  scene.chunks = G.city.chunks().map(c => { const o = { cx: c.cx, cz: c.cz, bb: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9] }; for (const [k, mb] of [['big', c.mb], ['det', c.det], ['dec', c.dec], ['cut', c.cut]]) if (mb && mb.nv) { o[k] = G.R.mesh(mb); for (let i = 0; i < 3; i++) { o.bb[i] = Math.min(o.bb[i], mb.bb[i]); o.bb[i + 3] = Math.max(o.bb[i + 3], mb.bb[i + 3]); } } c.mb = c.det = c.dec = c.cut = null; return o; });
  G.R.setProps(G.city.props()); G.R.bakeCity(scene.chunks, G.city.bounds(), G.city.lampMap(), G.city.grassMap());
  await step1('Waking everybody up');
  G.traffic.spawn(42, 5); G.peds.spawn(90); G.combat.init();
  const H = G.city.home; G.player.place(H.x + 3.2, H.z + 1.2, 0);
  const had = G.load();
  refreshDriveways(); cam.yaw = G.player.S.h; updateCamera(1); updateCamera(1); cam.cut = true;
  G.hud.buildMap(); G.hud.initControls(); G.SKY.weather(G.runnr.day(), G.runnr.hour(), 99);
  render(0); const buildMs = performance.now() - tb; marks.push(['ready', Math.round(buildMs)]);
  $('loading').classList.add('hide'); $('play').classList.remove('hide');
  if (had) { $('play').textContent = 'Continue'; $('fresh').classList.remove('hide'); }
  const go = () => {
    G.audio.start();
    $('title').classList.add('hide'); $('hud').classList.remove('hide');
    if (!had) setTimeout(() => G.hud.toast('Open your phone and go online to get orders.', 'info'), 600);
    running = true; last = performance.now(); requestAnimationFrame(loop);
  };
  $('keys').textContent = matchMedia('(pointer:coarse)').matches ? 'Left thumb steers and walks. Right thumb: gas, brake and the trick pad. Drag anywhere else to look. Every trick is listed in your phone.' : 'WASD to ride and walk, Shift runs, Space hops (tricks are listed in your phone, P). F hops off, E does things, J or click fires, Q switches weapon, R reloads.';
  $('play').onclick = go;
  $('fresh').onclick = e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to wipe your save'; return; } try { localStorage.removeItem('scoot.save1'); } catch (er) { } location.reload(); };
  // test hooks
  window.GAME = {
    G, cam, scene, marks,
    run(seconds, inp) { Object.assign(G.input, inp || {}); const n = Math.round(seconds / DT); for (let i = 0; i < n; i++) step(); render(DT); return G.player.S; },
    sim(seconds, inp) { Object.assign(G.input, inp || {}); const n = Math.round(seconds / DT); for (let i = 0; i < n; i++) step(); return G.player.S; },
    frame() { render(DT); }, still(n = 16) { fadeIn = 0; for (let i = 0; i < n; i++) render(.0001); },
    setHour(h) { const s = G.runnr.st; s.t = Math.floor(s.t / 86400) * 86400 + h * 3600; s.lastDay = G.runnr.day(); },
    start: go, pause() { running = false; }, env: () => envNow,
    stats() { let v = 0, i = 0; for (const c of scene.chunks) for (const k of ['big', 'det', 'dec', 'cut']) if (c[k]) { v += c[k].verts; i += c[k].n; } return { buildMs: Math.round(buildMs), chunkVerts: v, chunkTris: i / 3, frame: { ...G.R.stat }, marks }; }
  };
}
boot();
