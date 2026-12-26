/* player: the scooter and its rider.
   Riding: throttle, brakes, leaning turns, power slides, boost, ramps, thin air, battery, curbs, potholes, crashes and injuries
   (what happens off the ground and on rails is in tricks.js). On foot: walking, running, jumping and vaulting fences. */
G.player = (function () {
  const PI = Math.PI, clamp = G.clamp, lerp = G.lerp, sm = G.smooth;
  const S = {
    x: 0, z: 0, y: .16, h: 0, v: 0, steer: 0, lean: 0, pitch: 0, batt: 1, inj: 0, fall: 0, fallDir: 1,
    surf: 'walk', bump: 0, shake: 0, kick: 0, wheel: 0, braking: false, charging: false, msg: null,
    up: { battery: 0, motor: 0, tires: 0, brakes: 0 }, crashes: 0, odo: 0, mode: 'ride', phase: 0,
    // off the ground: vertical speed, in the air or not, body turned from the way you are going, one wheel up, on a rail
    vy: 0, air: false, airT: 0, yaw: 0, man: 0, rail: null, slide: false, slope: 0,
    // power slide: th is the way you travel, slip the angle between that and the nose. juice is what BOOST burns
    th: null, slip: 0, drift: null, juice: .35, boosting: false, kickT: 0,
    // on foot: a jump or a vault in progress, height above the ground, knees bent after landing
    flight: null, lift: 0, land: 0, best: { air: 0, jump: 0 }
  };
  // where the scooter is while you are on foot
  const SC = { x: 0, z: 0, y: .16, h: 0 };
  const look = { skin: [.088, .052, .036], shirt: G.col('#26282c'), pants: G.col('#2a3550'), hair: G.col('#0c0a09'), shoes: G.col('#e8e8e8'), accent: G.col('#17181b'), sole: G.col('#e4e4e0'), bag: true, fem: false, head: 0, hs: 'h_fade', top: 'hood', bot: 'jean', sty: .42, beard: 2.42, s: 1 };
  /* the machine you are on, before upgrades (life.js has them all): m/s, m/s2 */
  const STOCK = { top: 10.6, accel: 4.4, brake: 6.0, grip: 1, cap: 1, air: .012, hop: 1, turn: 1 };
  const spec = () => G.life ? G.life.spec() : STOCK, kind = () => G.life ? G.life.kind : 'one';
  const stats = () => { const u = S.up, m = spec(); return { top: m.top + u.motor * 1.3, accel: m.accel + u.motor * .6, brake: m.brake + u.brakes * 1.5, grip: m.grip + u.tires * .15, cap: m.cap + u.battery * .35, air: m.air, soft: m.soft }; };
  const MPS_TO_MPH = 2.23694, sound = (k, a) => G.audio && G.audio[k] && G.audio[k](a), T = () => G.tricks, riding = () => S.mode === 'ride';
  const heightAt = (x, z) => G.city.groundY ? G.city.groundY(x, z) : G.city.heightOf(G.city.surface(x, z));
  /* both feet, or both wheels, back on the ground with nothing going on */
  function ground() { S.flight = null; S.lift = 0; S.land = 0; S.vy = 0; S.air = false; S.airT = 0; S.gv = 0; S.drift = null; S.slip = 0; S.th = null; S.boosting = false; if (T()) T().reset(); }
  function place(x, z, h) { S.x = x; S.z = z; S.h = h; S.v = 0; S.fall = 0; S.rag = S.sled = S.toss = null; S.lean = 0; ground(); if (G.city && G.city.surface) S.y = heightAt(x, z); }
  /* hop off: the scooter stays where it is and you stand beside it */
  function hopOff() {
    if (!riding() || S.fall > 0 || S.air || S.rail || Math.abs(S.v) > 1.6) return false;
    Object.assign(SC, { x: S.x, z: S.z, y: S.y, h: S.h }); ground(); S.mode = 'walk'; S.v = 0; S.lean = 0; S.charging = false;
    S.x += -Math.cos(S.h) * .65; S.z += Math.sin(S.h) * .65;   // step off to the right
    sound('thud', .15); return true;
  }
  function nearScooter() { return !riding() && Math.hypot(S.x - SC.x, S.z - SC.z) < 1.9; }
  function hopOn() {
    if (S.flight || !nearScooter() || S.fall > 0) return false;
    ground(); S.mode = 'ride'; S.x = SC.x; S.z = SC.z; S.y = SC.y; S.h = SC.h; S.v = 0; S.charging = false; sound('thud', .15); return true;
  }
  /* the scooter's spot, wherever it is */
  function scooterPos() { return riding() ? S : SC; }

  /* ---------- jumping and vaulting on foot ---------- */
  // Check a narrow corridor through a single residential fence. Walls, security fencing, parked vehicles and obstructed landings stay solid.
  function vaultPath(h) {
    const dx = Math.sin(h), dz = Math.cos(h), boxes = [...G.city.query(S.x, S.z, 3), ...G.extraSolids()];
    const touches = (b, x, z, r) => x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r;
    for (const b of boxes) {
      if (b.k !== 'fence' || b.h > 1.85) continue;
      const alongX = b.x1 - b.x0 > b.z1 - b.z0, normal = alongX ? dz : dx; if (Math.abs(normal) < .7) continue;
      const t = (alongX ? (b.z0 + b.z1) / 2 - S.z : (b.x0 + b.x1) / 2 - S.x) / normal; if (t < .1 || t > 1.45 || !touches(b, S.x + dx * t, S.z + dz * t, .02)) continue;
      const len = t + .85 / Math.abs(normal);
      for (let i = 1; i <= 16; i++) { const x = S.x + dx * len * i / 16, z = S.z + dz * len * i / 16; if (boxes.some(o => o !== b && o.h > .32 && touches(o, x, z, .31))) return null; }
      return { dx: dx * len, dz: dz * len, height: b.h, contact: t / len };
    }
    return null;
  }
  function jump(inp) {
    if (S.fall > 0 || S.charging || riding() || S.flight || S.land > .04 || G.combat?.st.outcome) return;
    const moving = Math.hypot(inp.mx || 0, inp.my || 0) > .12, h = moving ? (G.camYaw ?? S.h) + Math.atan2(-inp.mx, inp.my) : S.h, vault = vaultPath(h);
    if (vault) { S.h = h; S.v = 0; S.aiming = false; }
    S.flight = { vault, x: S.x, z: S.z, t: 0, duration: vault ? .76 + vault.height * .12 : .74 };
  }
  /* true while a vault is carrying you, so the stick does nothing */
  function flying(dt) {
    S.land = Math.max(0, S.land - dt); const a = S.flight; if (!a) return false;
    const u = Math.min(1, (a.t += dt) / a.duration), v = a.vault;
    if (v) { const t = u < .5 ? v.contact * sm(0, .5, u) : v.contact + (1 - v.contact) * sm(.5, 1, u); S.x = a.x + v.dx * t; S.z = a.z + v.dz * t; S.y = G.city.heightOf(G.city.surface(S.x, S.z)); }
    S.lift = (v ? v.height + .02 : 4.905 * (a.duration / 2) ** 2) * 4 * u * (1 - u);
    if (u >= 1) { S.flight = null; S.lift = 0; S.land = .16; S.shake = Math.max(S.shake, .12); sound('thud', v ? .28 : .16); }
    return !!v;
  }

  /* ---------- going down ---------- */
  /* off the scooter: the rider keeps going the way they were going, the scooter slides on its side */
  function off(spd, up) { const s = Math.sin(S.h), c = Math.cos(S.h); S.rag = { x: S.x, y: S.y + .35, z: S.z, vx: s * spd * .80 + c * S.fallDir * 1.2, vy: up, vz: c * spd * .80 - s * S.fallDir * 1.2, yaw: S.h, yv: S.fallDir * (1 + Math.random() * 2) * Math.min(1, spd / 5), t: 0, ph: 0, pt: 0, v: 0 }; S.sled = { roll: 0, yaw: 0, yv: S.fallDir * (1.5 + spd * .28) }; }
  function crash(sev, why) {
    if (S.fall > 0) return; const spd = S.v, inAir = S.air;
    if (!riding()) { ground(); S.fall = 2.0; S.v = 0; S.inj = clamp(S.inj + clamp(sev * 2.5, 5, 40), 0, 100); S.shake = 1; sound('thud', 1);
      G.hud && G.hud.toast(why === 'car' ? 'You got hit by a car!' : 'You went down!', 'bad'); G.emit && G.emit('crash', { sev, why }); return; }
    if (T()) T().lose(); const y0 = S.y, grit = T() ? T().L('grit') : 0; S.fall = spd > 4 ? 2.8 : 2.5; S.fallDir = Math.random() < .5 ? -1 : 1; S.fallSpeed = S.v; S.air = false; S.drift = null; S.slip = 0; S.th = null; S.boosting = false; S.vy = Math.max(S.vy, 0) * .4;
    off(spd, clamp(spd * .22, 1, 3.4) + (inAir ? .4 : 0)); S.rag.y = y0 + .35;
    const hurt = why === 'trick' ? clamp(4 + sev * 1.5, 4, 14) * (1 - grit * .06) : clamp(sev * 3.2, 6, 45);
    S.inj = clamp(S.inj + hurt, 0, 100); S.crashes++; S.shake = 1; sound('crash', clamp(sev / 10, .4, 1.3)); if (G.fx && G.fx.dust) { G.fx.dust(S.x, S.y + .1, S.z, 9, 1); if (spd > 3) G.fx.hit([S.x, S.y + .1, S.z], 12); }
    G.hud && G.hud.toast(why === 'pothole' ? 'Pothole! You ate it.' : why === 'car' ? 'Hit by a car!' : why === 'ped' ? 'You hit somebody!' : why === 'trick' ? 'Bailed!' : why === 'blast' ? 'Blown off your scooter!' : 'Wiped out!', 'bad');
    G.runnr && G.runnr.onCrash(sev); G.emit && G.emit('crash', { sev, why });
  }
  /* thrown by an explosion, on foot or off the scooter */
  function thrown(vx, vy, vz) {
    if (S.fall > 0) return; if (riding()) { crash(2, 'blast'); if (S.rag) Object.assign(S.rag, { vx: S.rag.vx * .5 + vx, vy: Math.max(S.rag.vy, vy), vz: S.rag.vz * .5 + vz }); return; }
    ground(); S.fall = 2.0; S.v = 0; S.shake = 1; S.toss = { vx, vy, vz, t: 0, up: true }; S.fallDir = Math.cos(S.h - Math.atan2(vx, vz)) > 0 ? 1 : -1; sound('thud', .8); G.emit && G.emit('crash', { sev: 6, why: 'blast' });
  }
  function tumble(dt) {
    const r = S.rag, d = S.sled; if (!r) return; r.t += dt; d.roll += (1.38 * S.fallDir - d.roll) * Math.min(1, dt * 9); d.yaw += d.yv * dt; d.yv *= Math.exp(-2.6 * dt); if (S.v > 2 && G.fx && G.fx.spark) G.fx.spark(S.x, S.y + .08, S.z, dt * .5);
    if (r.ph) return; if (r.doll) { r.y = heightAt(r.x, r.z); return; }   // on screen: the body falls by its own weight (people.js, ragdoll.js)
    r.vy -= 13 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; r.yaw += r.yv * dt; edge(r, .9); const g = heightAt(r.x, r.z);
    if (r.y < g) { r.y = g; if (r.vy < -1.6) { r.vy *= -.28; sound('thud', .35); if (G.fx && G.fx.dust) G.fx.dust(r.x, g, r.z, 3, .6); } else r.vy = 0; const k = Math.exp(-4.2 * dt); r.vx *= k; r.vz *= k; r.yv *= k; }
    for (const b of [...G.city.query(r.x, r.z, 1), ...G.extraSolids()]) if (b.h > .5 && r.y < b.h && r.x > b.x0 - .3 && r.x < b.x1 + .3 && r.z > b.z0 - .3 && r.z < b.z1 + .3) { r.vx *= -.25; r.vz *= -.25; r.x += r.vx * dt * 2; r.z += r.vz * dt * 2; }
  }
  /* ---------- getting back on, all by itself ---------- */
  /* S.rag.ph: 0 tumbling and lying there, 1 getting up, 2 running back to the scooter, 3 picking it up, 4 stepping on. pt: how long already.
     Holding GAS or BOOST hurries you up */
  const UP = .82, LIFT = .50, STEP = .32, SPOT = [.46, -.06];
  /* a point next to the scooter the way it lies. a: metres toward the side its bars fell to, b: metres forward */
  function by(a, b) { const h = S.h + S.sled.yaw, s = Math.sin(h), c = Math.cos(h), k = -a * S.fallDir; return [S.x + c * k + s * b, S.z - s * k + c * b]; }
  const byCar = (x, z, r) => !!G.traffic && G.traffic.cars.some(q => { const dx = x - q.x, dz = z - q.z; if (q.v > 3 || Math.abs(dx) > 5 || Math.abs(dz) > 5) return false; const s = Math.sin(q.h), c = Math.cos(q.h); return Math.abs(dx * s + dz * c) < q.L / 2 + r && Math.abs(dx * c - dz * s) < q.W / 2 + r; });
  function free(x, z, r = .3, low = .45) { const c = G.city.coast; if (c && c.x1 && (x < c.x0 + .9 || x > c.x1 - .9 || z < c.z0 + .9 || z > c.z1 - .9)) return false; for (const L of [G.city.query(x, z, 1), G.extraSolids()]) for (const b of L) if (b.h > low && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return false; return !byCar(x, z, r); }
  /* the way back: straight there, or around whichever end of the scooter is closer, or around whatever else is in the way. null: there is none */
  function wayBack(r) {
    const h = S.h + S.sled.yaw, s = Math.sin(h), c = Math.cos(h), at = p => { const x = p[0] - S.x, z = p[1] - S.z; return [-(x * c - z * s) * S.fallDir, x * s + z * c]; }, me = [r.x, r.z], spot = by(...SPOT);
    const open = (p, q) => { const A = at(p), B = at(q), n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / .2); for (let i = 1; i <= n; i++) { const t = i / n, a = lerp(A[0], B[0], t), b = lerp(A[1], B[1], t); if ((b > -.7 && b < .78 && a > -.25 && a < (b > .12 ? .98 : .2)) || !free(lerp(p[0], q[0], t), lerp(p[1], q[1], t), .26)) return false; } return true; };
    let best = null, len = 11; for (const v of [[], [[1.2, .55]], [[.42, -1]], [[-.35, 1.15], [1.15, .95]], [[-.35, -1.05], [.42, -1]]]) { const L = [me, ...v.map(q => by(...q)), spot]; let l = 0; for (let i = 1; i < L.length && l < len; i++) l += open(L[i - 1], L[i]) ? Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]) : 99; if (l < len) { len = l; best = L.slice(1); } }
    if (!best && G.nav && Math.hypot(r.x - S.x, r.z - S.z) < 10) { const w = G.nav.find(r.x, r.z, spot[0], spot[1]), e = w && w[w.length - 1]; if (e && Math.hypot(e[0] - spot[0], e[1] - spot[1]) < .8) { let l = 0, q = me; for (const p of w) { l += Math.hypot(p[0] - q[0], p[1] - q[1]); q = p; } if (l < 11) { best = w.slice(0, -1); best.push(spot); } } }
    return best;
  }
  /* too far away, or no way to get there: the scooter is right next to you by the time you are up */
  function bring(r) { for (let i = 0; i < 16; i++) { const a = r.yaw + (i % 2 ? -1 : 1) * i * .4, q = 1.15 + (i > 9 ? .5 : 0), x = r.x + Math.sin(a) * q, z = r.z + Math.cos(a) * q; if (free(x, z, .42) || i === 15) { S.x = x; S.z = z; S.y = heightAt(x, z); S.v = S.vy = 0; break; } } r.way = [by(...SPOT)]; }
  /* which way to go on: the way you were going, unless something is right in front of you there */
  function onward() {
    const room = h => { const s = Math.sin(h), c = Math.cos(h); let t = .9; for (; t < 5; t += .45) { const x = S.x + s * t, z = S.z + c * t; if (!free(x, z, .44, .21)) break; } return Math.min(t, 5); };
    let best = S.h, bs = -9; for (const o of [0, .45, -.45, .9, -.9, 1.5, -1.5, 2.2, -2.2, PI]) { const k = room(S.h + o) - Math.abs(o) * .9; if (k > bs + .01) { bs = k; best = S.h + o; } if (!o && k >= 5) break; } return best;
  }
  function remount(dt, inp) {
    const r = S.rag, d = S.sled, next = () => { r.ph++; r.pt = 0; };
    if (G.combat && G.combat.st.outcome) { if (r.ph) { r.ph = 0; r.t = .5; r.doll = null; } return; }   // not this time
    r.k = inp.gas > 0 || inp.boost ? 1.35 : 1; r.pt += dt * r.k;
    if (r.ph === 0) {   // lying there until everything has stopped moving
      const q = r.doll, v = q ? q.asleep ? 0 : Math.hypot(q.v[0], q.v[1], q.v[2]) : r.y > heightAt(r.x, r.z) + .03 ? 9 : Math.hypot(r.vx, r.vz);
      if (r.t > .75 / r.k && (v < 1 || r.t > 1.55)) { next(); if (!q) { r.y = heightAt(r.x, r.z); r.vx = r.vz = 0; } }
    } else if (r.ph === 1) {
      const t = by(...SPOT); if (r.pt > UP * .7) r.yaw += G.angDiff(r.yaw, Math.atan2(t[0] - r.x, t[1] - r.z)) * Math.min(1, dt * 9);
      if (r.pt >= UP) { next(); d.yv = 0; r.way = wayBack(r); if (!r.way) bring(r); }
    } else if (r.ph === 2) {
      let t = r.way[0], dx = t[0] - r.x, dz = t[1] - r.z, q = Math.hypot(dx, dz), left = q; for (let i = 1; i < r.way.length; i++) left += Math.hypot(r.way[i][0] - r.way[i - 1][0], r.way[i][1] - r.way[i - 1][1]);
      const m = Math.min(q, (r.v += clamp(Math.min(5.4 * r.k, 1.6 + left * 2.1) - r.v, -16 * dt, 10 * dt)) * dt); if (q > 1e-4) { r.x += dx / q * m; r.z += dz / q * m; r.yaw += G.angDiff(r.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 12); }
      r.y += (heightAt(r.x, r.z) - r.y) * Math.min(1, dt * 12); if ((r.foot = (r.foot || 0) + m) > .85) { r.foot = 0; sound('step', r.v); }
      if (q - m < (r.way.length > 1 ? .3 : .02)) { r.way.shift(); if (!r.way.length) { next(); const h = onward(); d.yaw0 = G.angDiff(h, S.h + d.yaw); S.h = S.th = h; d.yaw = d.yaw0; d.roll0 = d.roll; r.t3 = 0; sound('thud', .12); } } else if (r.pt > 3.6) { bring(r); r.pt = 2; }
    } else {
      r.t3 += dt; const u = r.ph > 3 ? 1 : clamp(r.pt / LIFT, 0, 1), q = sm(.10, .95, u); d.roll = d.roll0 * (1 - q); d.yaw = d.yaw0 * (1 - sm(.12, .95, u)); r.u = u; r.w = r.ph > 3 ? clamp(r.pt / STEP, 0, 1) : 0;
      const p = by(...SPOT), w = sm(0, 1, r.w); r.x = lerp(p[0], S.x, w); r.z = lerp(p[1], S.z, w); r.y = heightAt(r.x, r.z); r.yaw = S.h + d.yaw;
      if (r.ph === 3 && u >= 1) { next(); sound('thud', .2); } else if (r.w >= 1) { S.fall = 0; S.v = 0; S.lean = 0; S.steer = 0; S.foot = 0; S.rag = S.sled = null; sound('thud', .15); }
    }
  }
  /* let go of a power slide: hold it longer and you shoot out faster */
  function endDrift(reward) {
    const d = S.drift; if (!d) return; S.drift = null; if (T()) T().driftEnd();
    if (reward && d.t > .55 && S.fall <= 0) { const k = d.t > 1.7 ? 2 : d.t > .95 ? 1 : 0; S.v = Math.min(S.v + [1.4, 2.8, 4.4][k], stats().top * 1.4); S.juice = Math.min(1, S.juice + [.05, .11, .2][k]); S.kickT = [.25, .45, .7][k]; sound('boost', k); }
  }

  function update(dt, inp) {
    if (S.inj >= 99.5 && G.combat) G.combat.knockedOut();
    if (S.perch) { Object.assign(S, { x: S.perch.x, z: S.perch.z, y: S.perch.y, v: 0, vy: 0, mode: 'walk', lift: 0 }); if (S.aiming) S.h += G.angDiff(S.h, S.aimH) * Math.min(1, dt * 18); S.shake = Math.max(0, S.shake - .03); inp.jump = false; return; }   // up on a roof with a rifle: you stay where you are
    const st = stats(), city = G.city;
    // healing: 8 points per game hour
    S.inj = Math.max(0, S.inj - dt * G.TIME_SCALE / 3600 * 8);
    if (inp.jump) { inp.jump = false; if (riding() ? false : G.combat && G.combat.dodge && G.combat.dodge(inp)) { } else if (riding()) T().flicks.push('u'); else jump(inp); }
    if (flying(dt)) return;
    if (!riding()) return walk(dt, inp);
    if (S.fall > 0) {
      S.fall = S.rag ? Math.max(.05, S.fall - dt) : Math.max(0, S.fall - dt); S.v *= Math.pow(.13, dt); if (S.v < .08 || (S.rag && S.rag.ph > 1)) S.v = 0; { const gy = support(S.x, S.z, S.y + .1); S.vy -= 11 * dt; S.y = Math.max(gy, S.y + S.vy * dt); if (S.y <= gy) S.vy = 0; }
      S.x += Math.sin(S.h) * S.v * dt; S.z += Math.cos(S.h) * S.v * dt; if (!(S.rag && S.rag.ph > 1)) collide(true); edge(S, .98);
      if (S.rag) { tumble(dt); remount(dt, inp); } else if (S.fall <= 0) { S.v = 0; S.lean = 0; S.sled = null; }
      return;
    }
    if (T()) { T().update(dt, S, inp); if (S.fall > 0) return; }
    S.kickT = Math.max(0, S.kickT - dt);
    if (S.rail) { S.boosting = false; S.odo += Math.abs(S.v) * dt; S.wheel += S.v * dt / .127; T().rideRail(S, dt); S.batt = Math.max(0, S.batt - .00004 * dt); S.lean += (0 - S.lean) * Math.min(1, dt * 6); S.pitch *= Math.pow(.01, dt); return finish(); }
    const air = S.air, surf = city.surface(S.x, S.z), wet = G.wet || 0, grass = surf === 'grass'; S.surf = surf;
    let top = st.top, acc = st.accel;   // being hurt slows you on foot, never on the scooter
    if (grass) { top *= .82; acc *= .92; }   // off the pavement: about four fifths of the speed you have on the road
    if (S.batt <= 0) { top = 1.7; acc = .8; } else if (S.batt < .12) top *= .72;      // limp mode on a low battery
    const thr = air ? 0 : clamp(inp.gas, 0, 1), brk = air ? 0 : clamp(inp.brake, 0, 1); S.braking = brk > .05;
    // boost burns Juice and battery
    const wants = !!inp.boost && !air && S.juice > .01 && S.batt > .02 && S.v > .5; if (wants && !S.boosting) sound('boost', 1); S.boosting = wants;
    if (wants) { top *= 1.48; acc *= 2.3; S.juice = Math.max(0, S.juice - dt / 3.4); } else if (S.v > 4) S.juice = Math.min(1, S.juice + dt * .006);
    if (S.kickT > 0) top *= 1.25;
    S.steer += (clamp(inp.steer, -1, 1) - S.steer) * Math.min(1, dt * 10);
    // power slide: brake and steer at speed
    if (!S.drift && !air && brk > .4 && Math.abs(S.steer) > .42 && S.v > 5 && !grass && !S.man) { S.drift = { dir: Math.sign(S.steer), t: 0 }; S.th = S.h; sound('skid'); }
    if (S.drift && (air || brk < .2 || S.v < 3.4 || S.steer * S.drift.dir < -.75)) endDrift(!air && brk < .2);
    const go = thr > 0 || (S.boosting && brk < .1) ? Math.max(thr, S.boosting ? 1 : 0) : 0;
    if (go > 0 && S.v >= -.1) S.v += acc * go * (1 - Math.max(S.v, 0) / top) * dt * (S.v < 0 ? 3 : 1);
    if (brk > 0 && !S.drift) { if (S.v > .3) S.v -= st.brake * brk * (1 - wet * .25) * dt; else if (thr === 0) S.v = Math.max(S.v - 1.6 * dt, -1.1); } // walk it back
    // rolling resistance, air and hills
    const drag = air ? .02 * S.v : (grass ? .45 : .22) + st.air * S.v * S.v * (S.boosting ? .5 : 1) + (S.slope ? 9.8 * S.slope * Math.sign(S.v || 1) : 0);
    if (S.v > 0) S.v = Math.max(0, S.v - drag * dt); else if (S.v < 0) S.v = Math.min(0, S.v + drag * dt * 2);
    if (S.v > top) S.v -= (S.v - top) * 1.6 * dt;
    let turn = 0;
    if (S.drift) {
      const d = S.drift, into = S.steer * d.dir; d.t += dt; turn = d.dir * (1.02 + .85 * clamp(into, -.6, 1)) * clamp(S.v / 6.5, .55, 1.15); S.v = Math.max(3.3, S.v - (thr > 0 ? .9 : 2.4) * dt);
      S.th -= turn * dt; S.slip += (d.dir * (.44 + .20 * into) - S.slip) * Math.min(1, dt * 6); S.h = S.th - S.slip; if (T()) T().driftStep(dt, d.t);
      const F = G.fx, bx = S.x - Math.sin(S.h) * .45, bz = S.z - Math.cos(S.h) * .45; if (F && F.slide) F.slide(bx, S.y, bz, wet, d.t, dt); sound('scrape', 0);
    } else if (!air) {
      // steering: tight at walking pace, gentle at speed, limited by grip
      const maxA = lerp(.55, .15, clamp(Math.abs(S.v) / 12, 0, 1)) * st.grip, lim = 8.8 * st.grip * (1 - wet * .22) * (grass ? .84 : 1) / Math.max(Math.abs(S.v), .8);
      turn = clamp((S.v / 1.05) * Math.tan(S.steer * maxA), -lim, lim) * (S.man ? .6 : 1); S.h -= turn * dt;
      if (S.slip) { S.slip *= Math.exp(-dt * 7); if (Math.abs(S.slip) < .004) S.slip = 0; } S.th = S.h + S.slip;
    }
    const leanT = air ? 0 : clamp(Math.atan(S.v * turn / 9.8) * .92 + (S.drift ? S.drift.dir * .12 : 0), -.66, .66); S.lean += (leanT - S.lean) * Math.min(1, dt * (air ? 5 : 8));
    // battery: about 11 minutes of full throttle on the stock pack
    S.batt = Math.max(0, S.batt - (.00004 + thr * Math.max(S.v, 1) * .00015 * (grass ? 1.2 : 1) * (S.boosting ? 2.6 : 1)) / st.cap * dt);
    // move along the way you travel
    const ox = S.x, oz = S.z, mh = S.th == null || air ? S.h : S.th, sx = Math.sin(mh), sz = Math.cos(mh); S.x += sx * S.v * dt; S.z += sz * S.v * dt; S.odo += Math.hypot(S.x - ox, S.z - oz); S.wheel += S.v * dt / .127;
    // height: ramps, curbs, whatever is under the wheels, and thin air
    const gy = support(S.x, S.z, S.y);
    if (!S.air) {
      const step = gy - S.y;
      if (step > .34) { S.x = ox; S.z = oz; const hit = Math.abs(S.v); S.v *= -.2; if (S.drift) endDrift(false); if (hit > 5.4) crash(hit, 'wall'); else if (hit > 1) { S.shake = .3; sound('thud', .5); } return finish(); } // the tall side of a ramp or box
      const gv = step / dt, onRamp = !!city.rampAt(S.x, S.z), soft = !(onRamp || S.wasRamp);
      if (S.gv > 1.1 && gy < S.y + S.gv * dt - .02 && S.v > 2.5) launch(Math.min(S.gv, 7.6));        // off the lip
      else if (step < -.22) launch(0);                                                           // rolled off an edge
      else if (soft) {
        if (Math.abs(step) > .05) { if (S.v > 4 && step > 0) { S.bump = .5; S.shake = Math.max(S.shake, .35); sound('thud', .3); if (S.v > 10.2 && !st.soft && Math.random() < .10) { crash(S.v * .6, 'curb'); return finish(); } } else if (S.v > 2) S.bump = .25; }
        S.y += step * Math.min(1, dt * 18); S.gv = 0;
      } else { S.gv = S.gv * .5 + gv * .5; S.y = gy; }
      S.wasRamp = onRamp;
      const f = support(S.x + sx * .47, S.z + sz * .47, S.y + .3), k = support(S.x - sx * .44, S.z - sz * .44, S.y + .3), on = S.wasRamp || f - k > .2; S.slope = on ? clamp((f - k) / .91, -.9, .9) : 0;
    } else {
      S.airT += dt; S.vy -= T().GRAV * dt; S.y += S.vy * dt; S.slope = 0; const q = T().findRail(S);
      if (q && T().catchRail(S, q)) { S.shake = Math.max(S.shake, .25); return finish(); }
      if (S.y <= gy && S.vy <= 0) {
        const drop = -S.vy, was = S.airT, from = T().a.from; S.y = gy; S.air = false; S.vy = 0; S.gv = 0; S.wasRamp = !!city.rampAt(S.x, S.z);
        const ok = T().land(S, drop); sound('land', clamp(drop / 9, .2, .95)); S.shake = Math.max(S.shake, clamp(drop / 14, 0, .5)); S.bump = Math.max(S.bump, clamp(drop / 14, 0, .4)); if (G.fx && G.fx.dust && was > .25) G.fx.dust(S.x, S.y, S.z, 7, .8);
        if (!ok) { crash(2 + drop * .25, 'trick'); return; }
        if (drop > 11 + T().L('grit') * .5) { crash(drop * .5, 'trick'); return; }
        if (was > .5) { S.best.air = Math.max(S.best.air, was); if (from) S.best.jump = Math.max(S.best.jump, Math.hypot(S.x - from[0], S.z - from[1])); }
      }
    }
    S.bump = Math.max(0, S.bump - dt * 2);
    const tp = S.air ? clamp(Math.atan2(S.vy, Math.max(4, S.v)) * .55 + .06, -.35, .45) : Math.atan(S.slope) + (S.man > 0 ? .34 : S.man < 0 ? -.30 : 0) + (T().bal && S.man ? T().bal.v * .13 : 0);
    S.pit = (S.pit || 0) + (tp - (S.pit || 0)) * Math.min(1, dt * (S.air ? 8 : S.man ? 9 : 16)); S.pitch = S.pit + Math.sin(S.bump * 20) * S.bump * .12;
    if (S.air) { collide(false); return finish(); }
    // water off the back wheel, dirt on grass, rubber on the road
    const F = G.fx; if (F && S.v > 3) { const bx = S.x - Math.sin(S.h) * .45, bz = S.z - Math.cos(S.h) * .45; if (F.spray) F.spray(bx, S.y, bz, S.v, wet, grass, dt); if (F.mark && !grass && wet < .6 && (S.drift || (brk > .9 && S.v > 6))) F.mark(bx, S.y, bz, mh, S.v * dt, S.drift ? .55 : .3); }
    // potholes under the front wheel
    const fx = S.x + Math.sin(S.h) * .45, fz = S.z + Math.cos(S.h) * .45;
    for (const p of city.potholes) {
      const dx = fx - p.x, dz = fz - p.z; if (dx * dx + dz * dz >= p.r * p.r) continue;
      if (!S.inHole) { S.inHole = true;
        if (S.man > 0) T().add('Pothole dodge', 90, 'hole'); else if (S.v > 6.2 + st.grip * .8 && !st.soft) crash(S.v * .9, 'pothole');
        else if (S.v > 1.5) { S.bump = st.soft ? .35 : .6; S.shake = st.soft ? .25 : .5; sound('thud', .4); S.v *= st.soft ? .97 : .85; } }
      collide(false); return finish();
    }
    S.inHole = false; collide(false); return finish();
  }
  function finish() { S.shake = Math.max(0, S.shake - .03); if (edge(S, .98) && S.v > 1) { S.v *= .82; if (S.air) S.v *= .6; } }
  /* nobody gets past the rail along the water, however high they jump */
  function edge(o, m) { const c = G.city.coast; if (!c || !c.x1 || o.x < -1500) return false; const x = clamp(o.x, c.x0 + m, c.x1 - m), z = clamp(o.z, c.z0 + m, c.z1 - m); if (x === o.x && z === o.z) return false; if (o.vx != null && x !== o.x) o.vx *= -.25; if (o.vz != null && z !== o.z) o.vz *= -.25; o.x = x; o.z = z; return true; }
  function launch(vy) { if (S.drift) endDrift(false); S.slip = 0; S.air = true; S.airT = 0; S.vy = vy; T().begin(S); S.gv = 0; }
  /* what is under this spot for something at height y: ground, ramps, and flat tops low enough to land on */
  function support(x, z, y) {
    let g = heightAt(x, z); const top = b => { if (b.h > .25 && b.h < 1.75 && y > b.h - .2 && x > b.x0 - .12 && x < b.x1 + .12 && z > b.z0 - .12 && z < b.z1 + .12 && b.h > g) g = b.h; };
    if (y > g + .1) { for (const b of G.city.query(x, z, .3)) top(b); for (const b of G.extraSolids()) top(b); } return g;
  }
  /* on foot: the stick walks you where you push it (relative to the camera), RUN sprints */
  function walk(dt, inp) {
    S.shake = Math.max(0, S.shake - .03);
    if (S.fall > 0) { const q = S.toss; if (!q) { S.fall -= dt; return; } if (q.air && q.air.rag && S._a && S._a.rg) { q.t += dt; S.y = heightAt(S.x, S.z); if (q.t > .7) S.fall -= dt; if (S.fall <= 0) S.toss = null; return; }   // thrown by a blast: fly, hit the ground, slide, lie there, get up
      q.vy -= 13 * dt; q.t += dt; const nx = S.x + q.vx * dt, nz = S.z + q.vz * dt; let hit = false; for (const b of [...G.city.query(nx, nz, 1), ...G.extraSolids()]) if (b.h > .45 && S.y < b.h - .1 && nx > b.x0 - .3 && nx < b.x1 + .3 && nz > b.z0 - .3 && nz < b.z1 + .3) { hit = true; break; } if (hit) { q.vx *= -.2; q.vz *= -.2; } else { S.x = nx; S.z = nz; }
      S.y += q.vy * dt; const g = heightAt(S.x, S.z); if (S.y <= g) { if (q.up) { q.up = false; sound('thud', .7); if (G.fx) G.fx.dust(S.x, g, S.z, 8, 1); } S.y = g; q.vy = 0; const k = Math.exp(-5 * dt); q.vx *= k; q.vz *= k; S.fall -= dt; } edge(S, .9); if (S.fall <= 0) S.toss = null; return; }
    const injK = 1 - S.inj / 300, mx = inp.mx || 0, my = inp.my || 0, m = Math.min(1, Math.hypot(mx, my)), yaw = G.camYaw != null ? G.camYaw : S.h;
    let dx = 0, dz = 0;
    if (m > .12) { dx = Math.sin(yaw) * my - Math.cos(yaw) * mx; dz = Math.cos(yaw) * my + Math.sin(yaw) * mx; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    const run = !!inp.run && m > .12 && !S.aiming && !S.hip, pace = G.inside && G.inside.on && G.inside.on.pace, want = m > .12 ? (pace ? pace(m, run) : run ? 5.6 : (1.1 + 1.0 * m) * (1 - .45 * (S.low || 0))) * injK : 0;
    S.v += clamp(want - S.v, -14 * dt, (run ? 7 : 5) * dt);
    if (S.aiming || S.hip) S.h += G.angDiff(S.h, S.aimH) * Math.min(1, dt * 18); else if (m > .12) S.h += G.angDiff(S.h, Math.atan2(dx, dz)) * Math.min(1, dt * 11);
    if (m > .12) { S.mvx = dx; S.mvz = dz; }
    const mvx = S.mvx != null ? S.mvx : Math.sin(S.h), mvz = S.mvz != null ? S.mvz : Math.cos(S.h), ox = S.x, oz = S.z;
    S.x += mvx * S.v * dt; S.z += mvz * S.v * dt; if (heightAt(S.x, S.z) - S.y > .55) { S.x = ox; S.z = oz; }
    const was = S.phase; S.phase += Math.abs(S.v) * dt * lerp(4.42, 2.28, sm(2.6, 4.4, Math.abs(S.v))); if (S.v > .5 && !S.flight && Math.floor(was / PI) !== Math.floor(S.phase / PI)) sound('step', S.v);
    S.surf = G.city.surface(S.x, S.z); S.y += (heightAt(S.x, S.z) - S.y) * Math.min(1, dt * 12);
    const r = .3, out = b => { const nx = clamp(S.x, b.x0, b.x1), nz = clamp(S.z, b.z0, b.z1), ddx = S.x - nx, ddz = S.z - nz, d = Math.hypot(ddx, ddz); if (d < r) { if (d < 1e-4) { S.x += r; return; } S.x += ddx / d * (r - d); S.z += ddz / d * (r - d); } };
    for (const b of G.city.query(S.x, S.z, 1.5)) if (b.h >= .45 && b.h > S.y + S.lift - .1) out(b); for (const b of G.extraSolids()) out(b);
    edge(S, .9); S.odo += Math.abs(S.v) * dt;
  }
  /* circle vs boxes and parked or driveway cars */
  function collide(falling) { const r = .42; for (const b of G.city.query(S.x, S.z, 2)) push(b, r, falling); for (const b of G.extraSolids()) push(b, r, falling); }
  function push(b, r, falling) {
    if (b.h < .22 || S.y > b.h - .12) return;   // sail over anything lower than the wheels
    const nx = clamp(S.x, b.x0, b.x1), nz = clamp(S.z, b.z0, b.z1); let dx = S.x - nx, dz = S.z - nz; const d2 = dx * dx + dz * dz; if (d2 >= r * r) return;
    let d = Math.sqrt(d2);
    if (d < 1e-4) { // centre inside the box: push out the short way
      const o = [[S.x - b.x0, -1, 0], [b.x1 - S.x, 1, 0], [S.z - b.z0, 0, -1], [b.z1 - S.z, 0, 1]].sort((a, c) => a[0] - c[0])[0]; dx = o[1]; dz = o[2]; S.x += dx * (o[0] + r); S.z += dz * (o[0] + r);
    } else { dx /= d; dz /= d; S.x += dx * (r - d); S.z += dz * (r - d); }
    if (falling) return;
    const mh = S.th == null || S.air ? S.h : S.th, vx = Math.sin(mh) * S.v, vz = Math.cos(mh) * S.v, into = -(vx * dx + vz * dz);
    if (into > 5.4) crash(into, b.k);
    else if (into > .6) { // glance off: turn along the wall and keep some speed
      const tx = -dz, tz = dx, s = Math.sign(tx * vx + tz * vz) || 1; if (into < 4 && S.v > 2 && !S.air) S.h += G.angDiff(S.h, Math.atan2(tx * s, tz * s)) * .35;
      S.v *= clamp(1 - into / 7, .3, .92); S.shake = Math.max(S.shake, into / 10); sound('thud', into / 8); if (S.drift) endDrift(false);
    }
  }
  function charge(dt, rate) { S.batt = Math.min(1, S.batt + dt * rate); }
  function mph() { return Math.abs(S.v) * MPS_TO_MPH; }

  /* ---------- drawing ---------- */
  /* with a gun in hand the delivery bag stays on the scooter, out of the way */
  let light = null; const bagless = () => { if (!light || light.shirt !== look.shirt || light.v !== look.v) light = Object.assign({}, look, { bag: false, _c: null, _p: null }); return light; };
  const parkedId = {};
  function drawParked(out) { const M = G.M4; G.SCOOT.draw(out, M.mul(M.trs(SC.x, SC.y, SC.z, SC.h), M.mul(M.T(.05, 0, 0), M.Rz(.15))), { steer: .42, off: true, kind: kind() }, parkedId); }
  function draw(out, shadow, sc) {
    const M = G.M4, SCO = G.SCOOT;
    if (!riding()) {
      if (S.x > -1500) drawParked(out); let act = S.fall > .95 || S.fall > 0 && G.combat.st.outcome ? { down: S.toss ? clamp(S.toss.t * 5, .01, 1) : clamp((2 - S.fall) * 3, 0, 1), prone: S.fallDir > 0, air: S.toss ? S.toss.air || (S.toss.air = { p: 0, v: [S.toss.vx, S.toss.vy, S.toss.vz] }) : null } : S.fall > 0 ? { v: 0, up: .92 } : Object.assign({ v: S.v }, G.combat ? G.combat.playerAct() : {});
      { const q = G.lick && G.lick.pose(); if (q) act = q; } if (S.phoneUp && !act.weapon) act.phone = 1; if (S.cuffed) act = { hands: true }; if ((S.aiming || S.hip) && act.weapon) act.pitch = S.aimP || 0;
      if (S.pose) act = S.pose;   // talking, in a scene
      if (S.flight) act = { hop: S.flight.t / S.flight.duration, vault: !!S.flight.vault }; else if (S.land > 0) act.squat = S.land / .16;
      if (((G.aim && G.aim.hidden) || (G.cam && G.cam.tight) || G.unseen) && S.fall <= 0) { S._a = null; return; }   // looking down a scope, or the camera is backed right up against a wall
      const a = G.PEOPLE.draw(sc, S, S.x, S.y + S.lift, S.z, S.h, G.combat && (G.combat.armed() || (G.inside && G.inside.on) || (S.bagT = G.combat.brawling() ? 3.5 : Math.max(0, (S.bagT || 0) - (G.frameDt || .016))) > 0) ? bagless() : look, act); S.handPos = a.hand; return;
    }
    if (S.fall > 0 && S.rag) {
      const d = S.sled, r = S.rag, ph = r.ph, u = ph > 2 ? sm(0, 1, r.u || 0) : 0, sco = S.sco = SCO.draw(out, M.mul(M.trs(S.x, S.y + .06 * clamp(r.t * 4, 0, 1) * (1 - u), S.z, S.h + d.yaw), M.Rz(d.roll)), { steer: .3 * (1 - u), spin: S.wheel, kind: kind() }, S);
      if (ph > 2) { if (!r.from) { const a = S._a; r.from = a && a.ank && a.f >= (G.frameN || 0) - 2 ? { hip: a.w0, yaw: a.h, ank: a.ank } : null; } G.PEOPLE.draw(sc, S, r.x, r.y, r.z, r.yaw, look, SCO.pickup(sco, { g: S.fallDir, u: r.u || 0, v: r.w || 0, t: r.t3, x: S.x, y: heightAt(S.x, S.z), z: S.z, yaw: S.h + d.yaw, yaw0: S.h + d.yaw0, yaw1: S.h, from: r.from, spot: SPOT }, look.s)); }
      else if (ph === 2) G.PEOPLE.draw(sc, S, r.x, r.y, r.z, r.yaw, look, { up: .2 });
      else if (ph === 1) G.PEOPLE.draw(sc, S, r.x, heightAt(r.x, r.z), r.z, r.yaw, look, { v: 0, up: UP / (r.k || 1), body: r });
      else G.PEOPLE.draw(sc, S, r.x, r.y, r.z, r.yaw, look, { down: clamp(r.t * 5, .01, 1), prone: S.fallSpeed > 4, body: r, air: r.air || (r.air = { p: 0, v: [r.vx, r.vy, r.vz] }) });
      return;
    }
    // one foot down while stopped
    S.foot = (S.foot || 0) + ((S.stand || (!S.air && !S.rail && Math.abs(S.v) < .4 && S.batt >= 0) ? 1 : 0) - (S.foot || 0)) * (S.stand ? 1 : Math.min(1, (G.frameDt || .016) * 9)); const down = S.batt <= 0 && S.v > .3 ? 0 : S.foot;
    // stand the whole machine on its contact patch, tip it, then lean it
    const tr = T().pose(S), K = SCO.of(kind()), piv = S.man > 0 ? K.rear : S.man < 0 ? K.hub : [0, K.wr, .02], pt = S.pitch; let base = M.trs(S.x, S.y, S.z, S.h + S.yaw);
    if (tr.flip) base = M.mul(base, M.mul(M.T(0, .80, 0), M.mul(M.Rx(tr.flip), M.T(0, -.80, 0))));
    base = M.mul(M.mul(base, M.mul(M.T(piv[0], piv[1], piv[2]), M.mul(M.Rx(-pt), M.T(-piv[0], -piv[1], -piv[2])))), M.Rz(S.lean - .085 * down));   // + leans to the right, into a right turn
    const sco = S.sco = SCO.draw(out, base, { steer: S.air ? 0 : -S.steer * .32 * (1 - clamp(S.v / 14, 0, .7)) + (S.drift ? S.slip * .75 : 0), spin: S.wheel, whip: tr.whip, bar: tr.bar, brake: S.braking, kind: kind() }, S);
    const push = S.batt <= 0 && S.v > .3 ? (S.kick += (G.frameDt || .016) * 7) : 0;
    const gn = G.combat && G.combat.rideAct ? G.combat.rideAct() : null, tw = S.gunTw = (S.gunTw || 0) + ((gn && gn.aim ? clamp(G.angDiff(S.h, gn.yaw), -1.9, 1.9) / 1.05 : 0) - (S.gunTw || 0)) * Math.min(1, (G.frameDt || .016) * 9);   // turn the shoulders toward the target
    const r = SCO.rider(sco, { crouch: Math.max(tr.crouch, S.boosting ? .34 : 0, S.drift ? .28 : 0), back: tr.back, tuck: Math.max(tr.tuck, tr.nof), hands: tr.hands, grab: tr.grab, turn: -clamp(S.steer, -1, 1) * (S.drift ? .2 : .8) - clamp((T().a.spinV || 0) / 300, -1, 1) * (S.air ? .9 : 0) + S.slip * 1.1 + tw, lean: clamp(S.v / 11, 0, 1) * .6 + (S.boosting ? .35 : 0) + (S.braking && !S.drift ? -.7 : 0), push, foot: down, sink: -.02, flat: M.trs(S.x, S.y, S.z, S.h), body: sco.base }, look.s);
    if (tr.nof > .02) for (const i of [0, 1]) { const q = SCO.xf(base, [i ? -.16 : .16, SCO.DECK + .42, -.78]), f = r.ride.feet[i]; f.p = f.p.map((v, k) => lerp(v, q[k], sm(0, 1, tr.nof))); }
    const a = G.PEOPLE.draw(sc, S, S.x, S.y, S.z, S.h, look, gn ? Object.assign(r, gn) : r); S.handPos = a.hand;
  }
  /* headlight, and the glow under the deck */
  function lights(L, env) {
    const k = env.night; if (k < .03 || !riding() || S.batt <= 0 || S.fall > 0 || !S.sco) return; const b = S.sco.bars, K = G.SCOOT.of(kind()), l = K.lamp, g = K.led, p = G.SCOOT.xf(b, l), d = G.SCOOT.dir(b, [0, -.24, .97]), I = 21 * k;
    L.push({ x: p[0], y: p[1], z: p[2], r: 26, cr: I, cg: I * .95, cb: I * .84, dx: d[0], dy: d[1], dz: d[2], cone: .60, pri: 30 });
    L.push({ x: S.x, y: S.y + .10, z: S.z, r: 2.6, cr: g[0] * g[0] * .95 * k, cg: g[1] * g[1] * k, cb: g[2] * g[2] * .95 * k, pri: 9 });   // light strip under the deck
    if (S.drift && S.drift.t > .95) { const q = S.drift.t > 1.7 ? [1.6, .8, .2] : [.3, .8, 1.7]; L.push({ x: S.x - Math.sin(S.h) * .5, y: S.y + .25, z: S.z - Math.cos(S.h) * .5, r: 4, cr: q[0] * k, cg: q[1] * k, cb: q[2] * k, pri: 8 }); }
    if (S.braking) L.push({ x: S.x - Math.sin(S.h) * .75, y: S.y + .3, z: S.z - Math.cos(S.h) * .75, r: 4, cr: 1.6 * k, cg: .08 * k, cb: .03 * k, pri: 8 });
  }
  return { S, SC, STOCK, spec, stats, look, thrown, ground, place, hopOff, hopOn, nearScooter, scooterPos, riding, vaultPath, update, launch, support, crash, off, charge, mph, draw, drawParked, lights };
})();
