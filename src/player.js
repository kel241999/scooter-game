/* player: the scooter and its rider. Handling, battery, surfaces, curbs, ramps, jumps, potholes, crashes and injuries. */
G.player = (function () {
  const S = {
    x: 0, z: 0, y: .16, h: 0, v: 0, steer: 0, lean: 0, pitch: 0, batt: 1, inj: 0, fall: 0, fallDir: 1, fallSpin: 0,
    surf: 'walk', bump: 0, shake: 0, kick: 0, wheel: 0, braking: false, charging: false, msg: null,
    // upgrade levels 0..3 (shop comes in a later milestone)
    up: { battery: 0, motor: 0, tires: 0, brakes: 0 }, crashes: 0, odo: 0, mode: 'ride', phase: 0,
    // off the ground: vertical speed, in the air or not, body turned from the way you are going, one wheel up, on a rail
    vy: 0, air: false, airT: 0, yaw: 0, man: 0, rail: null, slide: false, slope: 0
  };
  // where the scooter is while you are on foot
  const SC = { x: 0, z: 0, y: .16, h: 0 };
  const look = { skin: [.088, .052, .036], shirt: G.col('#26282c'), pants: G.col('#2a3550'), hair: G.col('#0c0a09'), shoes: G.col('#e8e8e8'), accent: G.col('#17181b'), sole: G.col('#e4e4e0'), bag: true, fem: false, head: 0, hs: 'h_fade', top: 'hood', bot: 'jean', sty: .42, s: 1 };
  const stats = () => {
    const u = S.up;
    return {
      top: 10.6 + u.motor * 1.3,                        // m/s (about 24 mph stock)
      accel: 4.4 + u.motor * .6,
      brake: 6.0 + u.brakes * 1.5,
      grip: 1 + u.tires * .15,
      cap: 1 + u.battery * .35                          // battery capacity multiplier
    };
  };
  const MPS_TO_MPH = 2.23694;
  function place(x, z, h) { S.x = x; S.z = z; S.h = h; S.v = 0; S.fall = 0; S.vy = 0; S.air = false; S.lean = 0; if (G.tricks) G.tricks.reset(); S.y = G.city.groundY ? G.city.groundY(x, z) : .16; }
  const riding = () => S.mode === 'ride';
  /* hop off: the scooter stays where it is and you stand beside it */
  function hopOff() {
    if (!riding() || S.fall > 0 || S.air || S.rail || Math.abs(S.v) > 1.6) return false;
    Object.assign(SC, { x: S.x, z: S.z, y: S.y, h: S.h });
    S.mode = 'walk'; S.v = 0; S.lean = 0; S.charging = false;
    const rx = -Math.cos(S.h), rz = Math.sin(S.h);   // step off to the right
    S.x += rx * .65; S.z += rz * .65;
    G.audio && G.audio.thud(.15); return true;
  }
  function nearScooter() { return !riding() && Math.hypot(S.x - SC.x, S.z - SC.z) < 1.9; }
  function hopOn() {
    if (!nearScooter() || S.fall > 0) return false;
    S.mode = 'ride'; S.x = SC.x; S.z = SC.z; S.y = SC.y; S.h = SC.h; S.v = 0; S.charging = false;
    G.audio && G.audio.thud(.15); return true;
  }
  /* the scooter's spot, wherever it is */
  function scooterPos() { return riding() ? S : SC; }

  function crash(sev, why) {
    if (S.fall > 0) return;
    if (!riding()) { S.fall = 2.0; S.v = 0; S.inj = G.clamp(S.inj + G.clamp(sev * 2.5, 5, 40), 0, 100); S.shake = 1; G.audio && G.audio.thud(1);
      G.hud && G.hud.toast(why === 'car' ? 'You got hit by a car!' : 'You went down!', 'bad'); G.emit && G.emit('crash', { sev, why }); return; }
    if (G.tricks) G.tricks.lose(); S.fall = 2.4; S.fallDir = Math.random() < .5 ? -1 : 1; S.fallSpeed = S.v; S.air = false; S.fallY = S.y; S.vy = Math.max(S.vy, 0) * .4;
    const hurt = why === 'trick' ? G.clamp(4 + sev * 1.5, 4, 14) * (1 - G.tricks.L('grit') * .06) : G.clamp(sev * 3.2, 6, 45);
    S.inj = G.clamp(S.inj + hurt, 0, 100); S.crashes++; S.shake = 1;
    G.audio && G.audio.thud(1);
    G.hud && G.hud.toast(why === 'pothole' ? 'Pothole! You ate it.' : why === 'car' ? 'Hit by a car!' : why === 'ped' ? 'You hit somebody!' : why === 'trick' ? 'Bailed!' : 'Wiped out!', 'bad');
    G.runnr && G.runnr.onCrash(sev);
    G.emit && G.emit('crash', { sev, why });
  }

  function update(dt, inp) {
    if (S.inj >= 99.5 && G.combat) G.combat.knockedOut();
    const st = stats(), city = G.city;
    // healing: 8 points per game hour
    S.inj = Math.max(0, S.inj - dt * G.TIME_SCALE / 3600 * 8);
    if (!riding()) return walk(dt, inp);
    if (S.fall > 0) {
      S.fall -= dt;
      S.v *= Math.pow(.06, dt); { const gy = support(S.x, S.z, S.y + .1); S.vy -= 11 * dt; S.y = Math.max(gy, S.y + S.vy * dt); if (S.y <= gy) S.vy = 0; }
      S.x += Math.sin(S.h) * S.v * dt; S.z += Math.cos(S.h) * S.v * dt;
      collide(true);
      if (S.fall <= 0) { S.v = 0; S.lean = 0; }
      return;
    }
    if (G.tricks) { G.tricks.update(dt, S, inp); if (S.fall > 0) return; }
    if (S.rail) { S.odo += Math.abs(S.v) * dt; S.wheel += S.v * dt / .127; G.tricks.rideRail(S, dt); S.batt = Math.max(0, S.batt - .00004 * dt); S.lean += (0 - S.lean) * Math.min(1, dt * 6); S.pitch *= Math.pow(.01, dt); return finish(); }
    const injK = 1 - S.inj / 260, air = S.air;
    const surf = city.surface(S.x, S.z); S.surf = surf;
    let top = st.top * injK, acc = st.accel * injK;
    if (surf === 'grass') { top *= .5; acc *= .6; }
    if (S.batt <= 0) { top = 1.7; acc = .8; }
    else if (S.batt < .12) { top *= .72; }      // limp mode on a low battery
    const thr = air ? 0 : G.clamp(inp.gas, 0, 1), brk = air ? 0 : G.clamp(inp.brake, 0, 1);
    S.braking = brk > .05;
    if (thr > 0 && S.v >= -.1) S.v += acc * thr * (1 - Math.max(S.v, 0) / top) * dt * (S.v < 0 ? 3 : 1);
    if (brk > 0) {
      if (S.v > .3) S.v -= st.brake * brk * dt;
      else if (thr === 0) S.v = Math.max(S.v - 1.6 * dt, -1.1); // walk it back
    }
    // rolling resistance and air
    const drag = air ? .02 * S.v : (surf === 'grass' ? 1.2 : .22) + .012 * S.v * S.v + (S.slope ? 9.8 * S.slope * Math.sign(S.v || 1) : 0);
    if (S.v > 0) S.v = Math.max(0, S.v - drag * dt); else if (S.v < 0) S.v = Math.min(0, S.v + drag * dt * 2);
    if (S.v > top) S.v -= (S.v - top) * 2 * dt;
    // steering: tight at walking pace, gentle at speed
    S.steer += (G.clamp(inp.steer, -1, 1) - S.steer) * Math.min(1, dt * 9);
    const maxA = G.lerp(.55, .13, G.clamp(Math.abs(S.v) / 11, 0, 1)) * st.grip;
    const ang = S.steer * maxA;
    if (!air) S.h -= (S.v / 1.05) * Math.tan(ang) * dt * (S.man ? .6 : 1);
    const leanT = air ? 0 : G.clamp(ang * Math.abs(S.v) * .2, -.5, .5);
    S.lean += (leanT - S.lean) * Math.min(1, dt * 6);
    // battery: about 11 minutes of full throttle on the stock pack
    const use = (.00004 + thr * Math.max(S.v, 1) * .00015 * (surf === 'grass' ? 1.4 : 1)) / st.cap;
    S.batt = Math.max(0, S.batt - use * dt);
    // move
    const ox = S.x, oz = S.z;
    S.x += Math.sin(S.h) * S.v * dt; S.z += Math.cos(S.h) * S.v * dt;
    S.odo += Math.hypot(S.x - ox, S.z - oz);
    S.wheel += S.v * dt / .127;
    // height: ramps, curbs, whatever is under the wheels, and thin air
    const sx = Math.sin(S.h), sz = Math.cos(S.h), gy = support(S.x, S.z, S.y);
    if (!S.air) {
      const step = gy - S.y;
      if (step > .34) { S.x = ox; S.z = oz; const hit = Math.abs(S.v); S.v *= -.2; if (hit > 5) crash(hit, 'wall'); return finish(); } // the tall side of a ramp or box
      const gv = step / dt, soft = !(city.rampAt(S.x, S.z) || S.wasRamp);
      if (S.gv > 1.1 && gy < S.y + S.gv * dt - .02 && S.v > 2.5) launch(Math.min(S.gv, 7));        // off the lip
      else if (step < -.22) launch(0);                                                           // rolled off an edge
      else if (soft) {
        if (Math.abs(step) > .05) { if (S.v > 4 && step > 0) { S.bump = .5; S.shake = Math.max(S.shake, .35); G.audio && G.audio.thud(.3); if (S.v > 9.5 && Math.random() < .25) { crash(S.v * .6, 'curb'); } } else if (S.v > 2) S.bump = .25; }
        S.y += step * Math.min(1, dt * 18); S.gv = 0;
      } else { S.gv = S.gv * .5 + gv * .5; S.y = gy; }
      S.wasRamp = !!city.rampAt(S.x, S.z);
      const f = support(S.x + sx * .47, S.z + sz * .47, S.y + .3), k = support(S.x - sx * .44, S.z - sz * .44, S.y + .3), on = S.wasRamp || f - k > .2; S.slope = on ? G.clamp((f - k) / .91, -.9, .9) : 0;
    } else {
      S.airT += dt; S.vy -= G.tricks.GRAV * dt; S.y += S.vy * dt; S.slope = 0; const q = G.tricks.findRail(S);
      if (q && G.tricks.catchRail(S, q)) { S.shake = Math.max(S.shake, .25); return finish(); }
      if (S.y <= gy && S.vy <= 0) {
        const drop = -S.vy, was = S.airT; S.y = gy; S.air = false; S.vy = 0; S.gv = 0; S.wasRamp = !!city.rampAt(S.x, S.z);
        const ok = G.tricks.land(S, drop); G.audio && G.audio.thud(G.clamp(drop / 9, .15, .8)); S.shake = Math.max(S.shake, G.clamp(drop / 14, 0, .5)); S.bump = Math.max(S.bump, G.clamp(drop / 14, 0, .4)); if (G.fx && G.fx.dust && was > .25) G.fx.dust(S.x, S.y, S.z, 7, .8);
        if (!ok) { crash(2 + drop * .25, 'trick'); return; }
        if (drop > 10.5 + G.tricks.L('grit') * .5) { crash(drop * .5, 'trick'); return; }
      }
    }
    S.bump = Math.max(0, S.bump - dt * 2);
    const tp = S.air ? G.clamp(Math.atan2(S.vy, Math.max(4, S.v)) * .55 + .06, -.35, .45) : Math.atan(S.slope) + (S.man > 0 ? .34 : S.man < 0 ? -.30 : 0) + (G.tricks.bal && S.man ? G.tricks.bal.v * .13 : 0);
    S.pit = (S.pit || 0) + (tp - (S.pit || 0)) * Math.min(1, dt * (S.air ? 8 : S.man ? 9 : 16)); S.pitch = S.pit + Math.sin(S.bump * 20) * S.bump * .12;
    if (S.air) { collide(false); return finish(); }
    // potholes under the front wheel
    const fx = S.x + Math.sin(S.h) * .45, fz = S.z + Math.cos(S.h) * .45;
    for (const p of city.potholes) {
      const dx = fx - p.x, dz = fz - p.z;
      if (dx * dx + dz * dz < p.r * p.r) {
        if (!S.inHole) {
          S.inHole = true;
          if (S.v > 6.2 + st.grip * .8) crash(S.v * .9, 'pothole');
          else if (S.v > 1.5) { S.bump = .6; S.shake = .5; G.audio && G.audio.thud(.4); S.v *= .85; }
        }
        return finish();
      }
    }
    S.inHole = false;
    collide(false);
    return finish();
  }
  function finish() { S.shake = Math.max(0, S.shake - .03); }
  function launch(vy) { S.air = true; S.airT = 0; S.vy = vy; const a = G.tricks.a; Object.assign(a, { y0: S.y, top: S.y, from: [S.x, S.z], bar: 0, barT: 0, whip: 0, whipT: 0, bars: 0, whips: 0, spin: 0, grab: 0, nof: 0, cars: 0 }); S.gv = 0; }
  /* what is under this spot for something at height y: ground, ramps, and flat tops low enough to land on */
  function support(x, z, y) {
    let g = G.city.groundY(x, z); const top = b => { if (b.h > .25 && b.h < 1.75 && y > b.h - .2 && x > b.x0 - .12 && x < b.x1 + .12 && z > b.z0 - .12 && z < b.z1 + .12 && b.h > g) g = b.h; };
    if (y > g + .1) { for (const b of G.city.query(x, z, .3)) top(b); for (const b of G.extraSolids()) top(b); } return g;
  }
  /* on foot: the stick walks you where you push it (relative to the camera), RUN sprints */
  function walk(dt, inp) {
    S.shake = Math.max(0, S.shake - .03);
    S.inj = Math.max(0, S.inj - dt * G.TIME_SCALE / 3600 * 8);
    if (S.fall > 0) { S.fall -= dt; return; }
    const injK = 1 - S.inj / 300, mx = inp.mx || 0, my = inp.my || 0, m = Math.min(1, Math.hypot(mx, my)), yaw = G.camYaw != null ? G.camYaw : S.h;
    let dx = 0, dz = 0;
    if (m > .12) { dx = Math.sin(yaw) * my - Math.cos(yaw) * mx; dz = Math.cos(yaw) * my + Math.sin(yaw) * mx; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    const run = !!inp.run && m > .12;
    const want = m > .12 ? (run ? 5.6 : 1.1 + 1.0 * m) * injK : 0;
    S.v += G.clamp(want - S.v, -14 * dt, (run ? 7 : 5) * dt);
    if (S.aiming) S.h += G.angDiff(S.h, S.aimH) * Math.min(1, dt * 18);
    else if (m > .12) S.h += G.angDiff(S.h, Math.atan2(dx, dz)) * Math.min(1, dt * 11);
    if (m > .12) { S.mvx = dx; S.mvz = dz; }
    const mvx = S.mvx != null ? S.mvx : Math.sin(S.h), mvz = S.mvz != null ? S.mvz : Math.cos(S.h);
    S.x += mvx * S.v * dt; S.z += mvz * S.v * dt;
    S.phase += Math.abs(S.v) * dt * 3.2;
    S.surf = G.city.surface(S.x, S.z);
    S.y += (G.city.heightOf(S.surf) - S.y) * Math.min(1, dt * 12);
    const r = .3;
    for (const b of G.city.query(S.x, S.z, 1.5)) {
      if (b.h < .45) continue;
      const nx = G.clamp(S.x, b.x0, b.x1), nz = G.clamp(S.z, b.z0, b.z1), ddx = S.x - nx, ddz = S.z - nz, d = Math.hypot(ddx, ddz);
      if (d < r) { if (d < 1e-4) { S.x += r; continue; } S.x += ddx / d * (r - d); S.z += ddz / d * (r - d); }
    }
    for (const b of G.extraSolids()) { const nx = G.clamp(S.x, b.x0, b.x1), nz = G.clamp(S.z, b.z0, b.z1), ddx = S.x - nx, ddz = S.z - nz, d = Math.hypot(ddx, ddz); if (d < r && d > 1e-4) { S.x += ddx / d * (r - d); S.z += ddz / d * (r - d); } }
    S.odo += Math.abs(S.v) * dt;
  }
  /* circle vs boxes and parked or driveway cars */
  function collide(falling) {
    const r = .42, boxes = G.city.query(S.x, S.z, 2);
    for (const b of boxes) push(b, r, falling);
    for (const b of G.extraSolids()) push(b, r, falling);
  }
  function push(b, r, falling) {
    if (b.h < .22 || S.y > b.h - .12) return;
    const nx = G.clamp(S.x, b.x0, b.x1), nz = G.clamp(S.z, b.z0, b.z1);
    let dx = S.x - nx, dz = S.z - nz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) return;
    let d = Math.sqrt(d2);
    if (d < 1e-4) { // centre inside the box: push out the short way
      const opts = [[S.x - b.x0, -1, 0], [b.x1 - S.x, 1, 0], [S.z - b.z0, 0, -1], [b.z1 - S.z, 0, 1]].sort((a, c) => a[0] - c[0])[0];
      dx = opts[1]; dz = opts[2]; d = 0; S.x += dx * (opts[0] + r); S.z += dz * (opts[0] + r);
    } else { dx /= d; dz /= d; S.x += dx * (r - d); S.z += dz * (r - d); }
    if (falling) return;
    const vx = Math.sin(S.h) * S.v, vz = Math.cos(S.h) * S.v, into = -(vx * dx + vz * dz);
    if (into > 4.8) crash(into, b.k);
    else if (into > .6) { S.v *= G.clamp(1 - into / 6, .2, .9); S.shake = Math.max(S.shake, into / 10); G.audio && G.audio.thud(into / 8); }
  }

  function charge(dt, rate) { S.batt = Math.min(1, S.batt + dt * rate); }

  function mph() { return Math.abs(S.v) * MPS_TO_MPH; }

  /* draw the scooter and rider */
  const parkedId = {};
  function draw(out, shadow, sc) {
    const T = G.M4, SCO = G.SCOOT, night = G.night || 0;
    if (!riding()) {
      SCO.draw(out, T.mul(T.trs(SC.x, SC.y, SC.z, SC.h), T.mul(T.T(.05, 0, 0), T.Rz(.15))), { steer: .42, off: true }, parkedId);
      const act = S.fall > 0 ? { down: G.clamp((2 - S.fall) * 3, 0, 1), prone: S.fallDir > 0 } : Object.assign({ v: S.v }, G.combat ? G.combat.playerAct() : {}); if (S.phoneUp && !act.weapon) act.phone = 1;
      if (S.cuffed) Object.assign(act, { hands: true }); if (S.aiming && act.weapon) act.pitch = S.aimP || 0;
      const a = G.PEOPLE.draw(sc, S, S.x, S.y, S.z, S.h, look, act); S.handPos = a.hand; return;
    }
    const tr = G.tricks.pose(S); let roll = -S.lean, fy = 0;
    if (S.fall > 0) { const t = 2.4 - S.fall; roll = G.clamp(t * 4, 0, 1) * 1.38 * S.fallDir; fy = .06 * G.clamp(t * 4, 0, 1); }
    const piv = S.man > 0 ? SCO.REAR : S.man < 0 ? SCO.HUB : [0, SCO.WR, .02], pt = S.pitch, base = T.mul(T.mul(T.trs(S.x, S.y + fy, S.z, S.h + (S.fall > 0 ? .5 * S.fallDir : S.yaw)), T.mul(T.T(piv[0], piv[1], piv[2]), T.mul(T.Rx(-pt), T.T(-piv[0], -piv[1], -piv[2])))), T.Rz(roll));
    const sco = SCO.draw(out, base, { steer: S.air ? 0 : -S.steer * .32 * (1 - G.clamp(S.v / 14, 0, .7)), spin: S.wheel, whip: tr.whip, bar: tr.bar, brake: S.braking && S.fall <= 0 }, S); S.sco = sco;
    if (S.fall > 0) {
      const t = 2.4 - S.fall, off = G.clamp(t * 2.2, 0, 1), sl = Math.min(t, 1) * .5, rx = S.x - Math.cos(S.h) * S.fallDir * .95 * off + Math.sin(S.h) * sl, rz = S.z + Math.sin(S.h) * S.fallDir * .95 * off + Math.cos(S.h) * sl;
      G.PEOPLE.draw(sc, S, rx, Math.max(S.y, G.city.groundY(rx, rz)), rz, S.h, look, { down: G.clamp(t * 3, .01, 1), prone: S.fallSpeed > 4 }); return;
    }
    const push = S.batt <= 0 && S.v > .3 ? (S.kick += (G.frameDt || .016) * 7) : 0, bodyM = tr.whip ? sco.base : null;
    const r = SCO.rider(sco, { crouch: tr.crouch, back: tr.back, tuck: Math.max(tr.tuck, tr.nof), hands: tr.hands, grab: tr.grab, turn: G.clamp(S.steer, -1, 1) * .8 + G.clamp((G.tricks.a.spinV || 0) / 300, -1, 1) * (S.air ? .9 : 0), lean: G.clamp(S.v / 11, 0, 1) * .6 + (S.braking ? -.7 : 0), push, body: bodyM || sco.base }, look.s);
    if (tr.nof > .02) for (const i of [0, 1]) { const q = SCO.xf(base, [i ? -.16 : .16, SCO.DECK + .42, -.78]), f = r.ride.feet[i]; f.p = f.p.map((v, k) => G.lerp(v, q[k], G.smooth(0, 1, tr.nof))); }
    const a = G.PEOPLE.draw(sc, S, S.x, S.y, S.z, S.h, look, r); S.handPos = a.hand;
  }
  /* headlight */
  function lights(L, env) {
    const b = S.sco && riding() ? S.sco.bars : null, k = env.night; if (k < .03 || !b || S.batt <= 0 || S.fall > 0) return; const l = G.SCOOT.S.lamp, p = G.SCOOT.xf(b, l), d = G.SCOOT.dir(b, [0, -.24, .97]), I = 21 * k;
    L.push({ x: p[0], y: p[1], z: p[2], r: 26, cr: I, cg: I * .95, cb: I * .84, dx: d[0], dy: d[1], dz: d[2], cone: .60, pri: 30 });
  }
  return { lights, support, S, SC, update, crash, charge, mph, draw, place, stats, look, hopOff, hopOn, nearScooter, scooterPos, riding };
})();
