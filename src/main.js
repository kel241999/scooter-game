/* main: time of day lighting, the camera, actions (charge, sleep, talk), draw lists, the frame loop and start-up. */
G.events = {};
G.on = (e, f) => (G.events[e] = G.events[e] || []).push(f);
G.emit = (e, d) => (G.events[e] || []).forEach(f => f(d));
G.settings = { q: matchMedia('(pointer:coarse)').matches ? 1 : 2, vol: .7 };
try { Object.assign(G.settings, JSON.parse(localStorage.getItem('scoot.settings') || '{}')); } catch (e) { }
G.saveSettings = () => { try { localStorage.setItem('scoot.settings', JSON.stringify(G.settings)); } catch (e) { } };
G.simT = 0; G.clockMs = 0;

/* ---------- time of day ---------- */
const SKY_KEYS = [
  // hour, sun/moon light, sky ambient, ground ambient, horizon, zenith, fog
  [0, '#4a5a80', '#1a2440', '#0a0c12', '#392447', '#060c20', '#161e36'],
  [5.2, '#4a5a80', '#1a2440', '#0a0c12', '#1a2034', '#05070f', '#121828'],
  [6.4, '#ff9a5a', '#4a5a7a', '#2a2018', '#f09060', '#2a3a6a', '#a07a6a'],
  [8, '#ffe4c0', '#7a9ac8', '#4a4232', '#b8cce0', '#4a7ac0', '#a8b8cc'],
  [12, '#fff6e8', '#8eb0e0', '#5a5040', '#c8d8ec', '#3a6ab8', '#b8c8dc'],
  [16.5, '#ffe2b4', '#7a98c8', '#4a4030', '#c4ccd8', '#3a64b0', '#b0b8c8'],
  [18.4, '#ff864a', '#8074ab', '#403651', '#ff9872', '#384589', '#bd7784'],
  [19.4, '#a04a5a', '#2e2e50', '#100c10', '#6a3a5a', '#141838', '#3a2a40'],
  [20.6, '#4a5a80', '#1a2440', '#0a0c12', '#392447', '#060c20', '#161e36'],
  [24, '#4a5a80', '#1a2440', '#0a0c12', '#392447', '#060c20', '#161e36']
];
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
    hor: c(4), zen: c(5), fog: c(6).map(v => v * .9), fogD: G.lerp(.0042, .0056, night),
    bloom: G.lerp(.075, .155, night), bloomThr: 1.0, exposure: G.lerp(1.0, 1.3, night)
  };
}

// Weather follows game time so reloading a career keeps the current sky.
function weather(hour,day,mode){
  const phase=(hour+day*24)*1.7;
  const cloud=mode==='rain'?1:mode==='clear'?0:G.smooth(-.2,.85,Math.sin(phase)+.25*Math.cos(phase*.43));
  const rain=G.smooth(.45,1,cloud);
  return {cloud,rain};
}
const drops=Array.from({length:340},(_,i)=>[(i*.618034)%1,(i*.754878)%1,.4+(i%13)*.05]);
function atmosphere(env,t,cam){
  const {rain,cloud}=weather(G.runnr.hour(),G.runnr.day(),G.settings.weather);
  env.rain=rain;
  env.sunC=env.sunC.map(v=>v*(1-cloud*.78));
  const gray=[.26,.32,.4].map(v=>v*(1-.91*env.night));
  for(const k of ['hor','zen','fog','sky']) env[k]=G.mixc(env[k],gray,cloud*(k==='sky'?.42:.78));
  env.fogD*=1+cloud*.95;
  const cv=document.getElementById('rain');
  if(!rain && cv.hidden)return;
  cv.hidden=!rain;
  if(!rain)return;
  const w=Math.min(innerWidth,1200),h=Math.round(w*innerHeight/innerWidth);
  if(cv.width!==w || cv.height!==h){cv.width=w;cv.height=h;}
  const g=cv.getContext('2d');
  g.clearRect(0,0,w,h);g.strokeStyle='rgba(210,233,255,'+(.29*rain)+')';
  const drift=.16*Math.cos(cam.yaw)+.08;
  g.beginPath();
  const count=Math.floor(rain*(G.settings.q===0?80:340));
  for(let i=0;i<count;i++){
    const [a,b,z]=drops[i],y=((b+t*z*1.62)%1)*(h+25)-20;
    const x=((a*w+y*drift+2*w)%w);
    g.moveTo(x,y);g.lineTo(x+drift*17*z,y+17*z);
  }
  g.stroke();
}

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
  let dist = walk ? (P.aiming ? 3.0 : 3.7) : 5.45 + sp * .16, hgt = walk ? 1.95 : 2.35 + sp * .05;
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), rx = -Math.cos(cam.yaw), rz = Math.sin(cam.yaw);
  cam.side += ((walk && P.aiming ? .55 : 0) - cam.side) * Math.min(1, dt * 6);
  for (let k = .3; k <= 1.001; k += .1) {
    const x = P.x - fx * dist * k, z = P.z - fz * dist * k;
    let hit = false; for (const bx of G.city.query(x, z, .5)) if (bx.h > 2.2 && x > bx.x0 - .3 && x < bx.x1 + .3 && z > bx.z0 - .3 && z < bx.z1 + .3) { hit = true; break; }
    if (hit) { dist *= Math.max(.35, k - .12); break; }
  }
  cam.dist += (dist - cam.dist) * Math.min(1, dt * 5);
  const sh = P.shake * .12, rnd = () => (Math.random() - .5) * sh, py = cam.pitch * cam.dist * 1.1;
  const ey = [P.x - fx * cam.dist + rx * cam.side + rnd(), P.y + P.air*.55 + hgt + py + rnd(), P.z - fz * cam.dist + rz * cam.side + rnd()];
  for (let k = 0; k < 3; k++) cam.eye[k] += (ey[k] - cam.eye[k]) * Math.min(1, dt * 12);
  cam.at = [P.x + fx * 4.2 + rx * cam.side, P.y + P.air*.6 + (walk ? 1.15 : .9) - py * .3, P.z + fz * 4.2 + rz * cam.side];
  cam.fov += (((walk && P.aiming ? (G.combat.inv.cur === 'scout' ? 34 : 51) : 60) + sp * (walk ? .5 : 1.4)) * Math.PI / 180 - cam.fov) * Math.min(1, dt * 3);
  cam.focus = [P.x, P.y, P.z];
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

/* ---------- draw lists ---------- */
let worldMeshes = [], groundMesh;
const colorCache = {};
const tint = hex => colorCache[hex] || (colorCache[hex] = G.col(hex));
const NO_SHADOW = new Set(['win', 'winL', 'awin', 'awinL', 'sig', 'hydrant']);
function gather(t, env) {
  const items = [{ mesh: groundMesh }], shadow = [], fx = [], P = G.player.S;
  const fwd = [Math.sin(cam.yaw), Math.cos(cam.yaw)];
  for (const ch of worldMeshes) {
    const dx = ch.cx - cam.eye[0], dz = ch.cz - cam.eye[2], d = Math.hypot(dx, dz);
    if (d > 240) continue;
    if (d > 75 && (dx * fwd[0] + dz * fwd[1]) / d < -.35) continue;
    items.push({ mesh: ch.mesh });
    const near = Math.hypot(ch.cx - P.x, ch.cz - P.z) < 95;
    if (near) shadow.push({ mesh: ch.mesh });
    for (const p of ch.props) { items.push({ mesh: p.mesh }); if (near && !NO_SHADOW.has(p.k)) shadow.push({ mesh: p.mesh }); }
  }
  for (const c of G.city.parked) { const dx = c.x - P.x, dz = c.z - P.z; if (dx * dx + dz * dz < 140 * 140) G.models.drawCar(items, dx * dx + dz * dz < 55 * 55 ? shadow : null, { x: c.x, z: c.z, ry: c.ry, type: c.type, mul: tint(c.color) }, false); }
  for (const h of G.city.houses) if (h.car && G.runnr.isHome(h)) { const c = h.car, dx = c.x - P.x, dz = c.z - P.z; if (dx * dx + dz * dz < 120 * 120) G.models.drawCar(items, dx * dx + dz * dz < 55 * 55 ? shadow : null, { x: c.x, z: c.z, y: .15, ry: c.ry, type: c.type, mul: tint(c.color) }, false); }
  // traffic light bulbs
  const S = G.models.signal, k = G.flashK * 1.6;
  for (const sig of G.city.signals) {
    if (Math.abs(sig.x - P.x) > 130 || Math.abs(sig.z - P.z) > 130) continue;
    for (const hd of sig.heads) {
      const s = G.city.signalState(sig, hd.axis, G.simT), y = s === 'r' ? .82 : s === 'y' ? .5 : .18;
      items.push({ mesh: s === 'r' ? S.red : s === 'y' ? S.yellow : S.green, m: G.M4.mul(G.M4.trs(hd.x, hd.y, hd.z, hd.ry), G.M4.T(0, y, .14)), emi: k });
    }
  }
  G.traffic.draw(items, shadow, cam);
  G.peds.draw(items, shadow, cam);
  G.combat.draw(items, shadow, cam, fx);
  G.player.draw(items, shadow);
  if (env.night>.1 && G.settings.q) for (const l of G.city.lamps) {
    if ((l[0]-P.x)**2+(l[2]-P.z)**2 < 4900)
      fx.push({mesh:G.models.fx.glow,m:billboardM([l[0],l[1]-.12,l[2]],2.7),col:[1,.58,.23],a:env.night*.57});
  }
  if(P.mode==='ride' && P.fall<=0){
    const x=P.x-Math.sin(P.h)*.66,z=P.z-Math.cos(P.h)*.66;
    fx.push({mesh:G.models.fx.glow,m:billboardM([x,P.y+P.air+.25,z],P.braking?.78:.4),
      col:[1.6,.035,.01],a:P.braking?.84:.12+.26*env.night});
  }
  // glows over police lights
  const ph = (G.clockMs / 110 | 0) % 3;
  for (const c of G.traffic.cars) if (c.lights && Math.hypot(c.x - P.x, c.z - P.z) < 120) {
    const km = G.models.cars[c.type], y = (km.lightY || 1.6), lz = km.lightZ || 0, sx = Math.cos(c.h) * .32, sz = -Math.sin(c.h) * .32, bx = c.x + Math.sin(c.h) * lz, bz = c.z + Math.cos(c.h) * lz;
    if (ph === 0) fx.push({ mesh: G.models.fx.glow, m: billboardM([bx - sx, y, bz - sz], 1.1), col: [4, .3, .2], a: 1 });
    if (ph === 1) fx.push({ mesh: G.models.fx.glow, m: billboardM([bx + sx, y, bz + sz], 1.1), col: [.3, .7, 4], a: 1 });
  }
  const tg = G.runnr.target();
  if (tg) { const m = G.M4.T(tg.x, .16, tg.z); fx.push({ mesh: G.models.beam, m, col: tg.col.map(v => v * .5), beam: true }, { mesh: G.models.ring, m, col: tg.col }); }
  if (P.batt < .3 || P.charging) for (const c of G.city.chargers) fx.push({ mesh: G.models.ring, m: G.M4.T(c.x, .16, c.z), col: [.1, .5, 1] });
  if (P.mode === 'walk') { const SC = G.player.SC; fx.push({ mesh: G.models.ring, m: G.M4.mul(G.M4.T(SC.x, .02, SC.z), new Float32Array([.35, 0, 0, 0, 0, 1, 0, 0, 0, 0, .35, 0, 0, 0, 0, 1])), col: [1, .8, .1], a: .6 }); }
  const pl = G.city.places.plug; if (pl && Math.hypot(pl.x - P.x, pl.z - P.z) < 60) fx.push({ mesh: G.models.ring, m: G.M4.mul(G.M4.T(pl.x, .02, pl.z), new Float32Array([.4, 0, 0, 0, 0, 1, 0, 0, 0, 0, .4, 0, 0, 0, 0, 1])), col: [1, .85, .2], a: .5 });
  return { items, shadow, fx };
}
function billboardM(p, s) {
  const f0 = [cam.at[0] - cam.eye[0], cam.at[1] - cam.eye[1], cam.at[2] - cam.eye[2]], l = Math.hypot(...f0), f = f0.map(v => v / l);
  let r = [f[2], 0, -f[0]]; const rl = Math.hypot(...r) || 1; r = r.map(v => v / rl);
  const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  return new Float32Array([r[0] * s, r[1] * s, r[2] * s, 0, u[0] * s, u[1] * s, u[2] * s, 0, -f[0], -f[1], -f[2], 0, p[0], p[1], p[2], 1]);
}
/* 16 nearest lights: street lamps at night, headlights, police lights and muzzle flashes */
const lampBuf = new Float32Array(64), lampCol = new Float32Array(48);
function lights(env) {
  const P = G.player.S, list = [];
  if (env.night > .02) for (const l of G.city.lamps) list.push([l[0], l[1], l[2], env.night, 1, .66, .36]);
  if (env.night>.02) for (const r of G.city.restaurants) {
    const rgb=tint(r.color); list.push([r.x,3,r.z,env.night*1.4,...rgb]);
  }
  if(P.mode==='ride' && P.fall<=0 && env.night>.06){
    list.push([P.x,P.y+P.air+.12,P.z,.072*env.night,.035,.57,1]);
    if(P.braking)list.push([P.x-Math.sin(P.h)*.8,P.y+P.air+.22,P.z-Math.cos(P.h)*.8,.16*env.night,1,.045,.01]);
  }
  G.traffic.lights(list, env.night); G.combat.lights(list);
  for (const l of list) { const dx = l[0] - P.x, dz = l[2] - P.z; l[7] = dx * dx + dz * dz - (l[3] > 2 ? 900 : 0); }
  list.sort((a, b) => a[7] - b[7]);
  lampBuf.fill(0); lampCol.fill(0);
  for (let i = 0; i < 16 && i < list.length; i++) { const l = list[i]; lampBuf.set([l[0], l[1], l[2], l[3]], i * 4); lampCol.set([l[4], l[5], l[6]], i * 3); }
  env.lamps = lampBuf; env.lampC = lampCol;
}

/* ---------- loop ---------- */
let last = 0, acc = 0, running = false, saveT = 0;
const DT = 1 / 60;
function step() {
  if(G.living.paused)return;
  if(G.places.room){G.places.step(DT);return;}
  if(G.hud.phoneOpen){G.input.jump=G.input.tapFire=false;return;}
  const hour = G.runnr.hour();
  if (!G.combat.st.outcome) {
    G.player.update(DT, G.input);
    actions(DT);
  }
  G.traffic.update(DT);
  G.peds.update(DT, hour);
  G.combat.update(DT);
  G.runnr.update(DT); G.shift.step(DT);
  if ((dwT -= DT) <= 0) { dwT = 2; refreshDriveways(); }
  updateCamera(DT);
  G.simT += DT;
}
function render(dt) {
  const P = G.player.S, env = environment(G.runnr.hour());
  G.clockMs += dt * 1000; G.flashK = 2.2 / G.lerp(.12, 2.4, env.night);
  if(G.places.room)return G.places.draw(dt,environment(14));
  atmosphere(env,G.simT,cam);
  lights(env);
  env.hp = [P.x + Math.sin(P.h) * .7, P.y + P.air + 1.05, P.z + Math.cos(P.h) * .7];
  env.hd = (() => { const v = [Math.sin(P.h), -.2, Math.cos(P.h)], l = Math.hypot(...v); return v.map(x => x / l); })();
  env.hl = P.fall > 0 || P.mode === 'walk' ? 0 : G.smooth(.15, .6, env.night);
  const { items, shadow, fx } = gather(G.simT, env);
  G.R.frame(env, cam, items, shadow, fx, G.simT);
  G.hud.update(dt, cam);
  G.audio.ride(P.mode === 'ride' ? P.v : 0, P.mode === 'ride' ? G.input.gas : 0, P.surf);
  let sd = Infinity; for (const c of G.traffic.cars) if (c.lights) sd = Math.min(sd, Math.hypot(c.x - P.x, c.z - P.z)); G.audio.siren(sd < 220 ? sd : Infinity);
}
function loop(now) {
  if (!running) return;
  const dt = Math.min(.1, (now - last) / 1000 || DT); last = now;
  G.R.adjust(dt);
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
  const tb = performance.now();
  G.models.init();
  G.city.build();
  const propMesh = k => k === 'sig' ? G.models.signal.head : G.models.props[k];
  worldMeshes = G.city.chunks().map(c => { const o = { mesh: G.R.mesh(c.mb), cx: c.cx, cz: c.cz, props: Object.keys(c.props).map(k => ({ k, mesh: G.R.instanced(propMesh(k), new Float32Array(c.props[k])) })) }; c.mb = null; return o; });
  groundMesh = G.R.mesh(G.city.ground());
  const buildMs = performance.now() - tb;
  G.traffic.spawn(42, 5);
  G.peds.spawn(90);
  G.combat.init();
  const H = G.city.home;
  G.player.place(H.x + 3.2, H.z + 1.2, 0);
  G.slot=0;
  refreshDriveways();
  cam.yaw = G.player.S.h; updateCamera(1);
  G.hud.buildMap(); G.hud.initControls();
  // Compose a static boulevard shot with the actual rider, without advancing a save.
  function titleFrame() {
    const p=G.player.S, prev={...p}, view={...cam}, t=G.runnr.st.t;
    const x=G.city.xs[4]+20,z=G.city.zs[3]+3;
    Object.assign(p,{x,z,y:.02,h:-1.28,mode:'ride',lean:.08});
    G.runnr.st.t=18.22*3600;
    Object.assign(cam,{eye:[x+3.3,.76,z-1.6],at:[x-.25,.96,z+1.9],yaw:-.8,focus:[x,0,z],fov:.76});
    render(0);
    Object.assign(p,prev); Object.assign(cam,view); G.runnr.st.t=t;
  }
  titleFrame();
  document.getElementById('guide').onclick = () => document.getElementById('how').showModal();
  window.addEventListener('resize',()=>{if(!running && !document.getElementById('title').classList.contains('hide')) titleFrame();});
  const go = () => {
    if (running) return;
    G.audio.start();
    document.getElementById('title').classList.add('hide'); document.getElementById('hud').classList.remove('hide');
    if(G.slot) G.save();
    running = true; last = performance.now(); requestAnimationFrame(loop);
  };
  const slots=document.getElementById('slots');
  function launch(n,fresh){
    G.slot=n;
    if(n && !fresh && !G.load()){G.slot=0;alert('Could not load this save. It has been left untouched.');location.reload();return;}
    if(slots.open)slots.close();
    if(!n) G.combat.setTest(true);
    if(fresh) G.runnr.firstDrop(); else if(n && !G.runnr.st.story && !G.runnr.st.done && !G.runnr.st.order) G.hud.toast('First shift · Open Runnr and tap Go Online to start delivering.', 'info');
    refreshDriveways(); cam.yaw=G.player.S.h; updateCamera(1);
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
  // test hooks
  window.GAME = {
    G, cam,
    run(seconds, inp) { Object.assign(G.input, inp || {}); const n = Math.round(seconds / DT); for (let i = 0; i < n; i++) step(); render(DT); return G.player.S; },
    frame() { render(DT); },
    setHour(h) { const s = G.runnr.st; s.t = Math.floor(s.t / 86400) * 86400 + h * 3600; s.lastDay = G.runnr.day(); },
    start: go, pause() { running = false; },
    stats() { let v = 0, i = 0, inst = 0; for (const w of worldMeshes) { v += w.mesh.verts; i += w.mesh.n; for (const p of w.props) inst += p.mesh.count; } return { buildMs: Math.round(buildMs), chunkVerts: v, chunkTris: i / 3, propInstances: inst }; }
  };
}
boot();
