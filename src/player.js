/* player: the scooter and its rider. Handling, battery, surfaces, curbs, potholes, crashes and injuries. */
G.player = (function () {
  const S = {
    x: 0, z: 0, y: .16, h: 0, v: 0, steer: 0, lean: 0, pitch: 0, batt: 1, inj: 0, fall: 0, fallDir: 1, fallSpin: 0,
    surf: 'walk', bump: 0, shake: 0, kick: 0, wheel: 0, braking: false, charging: false, msg: null,
    // upgrade levels 0..3 (shop comes in a later milestone)
    up: { battery: 0, motor: 0, tires: 0, brakes: 0 }, crashes: 0, odo: 0
  };
  const look = { skin: G.col('#4a2c1e'), shirt: G.col('#26282c'), pants: G.col('#2a3550'), hair: G.col('#0c0a09'), shoes: G.col('#e8e8e8'), bag: true };
  const stats = () => {
    const u = S.up;
    return {
      top: 8.6 + u.motor * 1.2,                         // m/s (about 19 mph stock)
      accel: 3.3 + u.motor * .5,
      brake: 6.0 + u.brakes * 1.5,
      grip: 1 + u.tires * .15,
      cap: 1 + u.battery * .35                          // battery capacity multiplier
    };
  };
  const MPS_TO_MPH = 2.23694;
  function place(x, z, h) { S.x = x; S.z = z; S.h = h; S.v = 0; S.fall = 0; }

  function crash(sev, why) {
    if (S.fall > 0) return;
    S.fall = 2.4; S.fallDir = Math.random() < .5 ? -1 : 1; S.fallSpeed = S.v;
    const hurt = G.clamp(sev * 3.2, 6, 45);
    S.inj = G.clamp(S.inj + hurt, 0, 100); S.crashes++; S.shake = 1;
    G.audio && G.audio.thud(1);
    G.hud && G.hud.toast(why === 'pothole' ? 'Pothole! You ate it.' : why === 'car' ? 'Hit by a car!' : why === 'ped' ? 'You hit somebody!' : 'Wiped out!', 'bad');
    G.runnr && G.runnr.onCrash(sev);
    G.emit && G.emit('crash', { sev, why });
  }

  function update(dt, inp) {
    const st = stats(), city = G.city;
    // healing: 8 points per game hour
    S.inj = Math.max(0, S.inj - dt * G.TIME_SCALE / 3600 * 8);
    if (S.fall > 0) {
      S.fall -= dt;
      S.v *= Math.pow(.06, dt);
      S.x += Math.sin(S.h) * S.v * dt; S.z += Math.cos(S.h) * S.v * dt;
      collide(true);
      if (S.fall <= 0) { S.v = 0; S.lean = 0; }
      return;
    }
    const injK = 1 - S.inj / 260;
    const surf = city.surface(S.x, S.z); S.surf = surf;
    let top = st.top * injK, acc = st.accel * injK;
    if (surf === 'grass') { top *= .5; acc *= .6; }
    if (S.batt <= 0) { top = 1.7; acc = .8; }
    else if (S.batt < .12) { top *= .72; }      // limp mode on a low battery
    const thr = G.clamp(inp.gas, 0, 1), brk = G.clamp(inp.brake, 0, 1);
    S.braking = brk > .05;
    if (thr > 0 && S.v >= -.1) S.v += acc * thr * (1 - Math.max(S.v, 0) / top) * dt * (S.v < 0 ? 3 : 1);
    if (brk > 0) {
      if (S.v > .3) S.v -= st.brake * brk * dt;
      else if (thr === 0) S.v = Math.max(S.v - 1.6 * dt, -1.1); // walk it back
    }
    // rolling resistance and air
    const drag = (surf === 'grass' ? 1.2 : .22) + .012 * S.v * S.v;
    if (S.v > 0) S.v = Math.max(0, S.v - drag * dt); else if (S.v < 0) S.v = Math.min(0, S.v + drag * dt * 2);
    if (S.v > top) S.v -= (S.v - top) * 2 * dt;
    // steering: tight at walking pace, gentle at speed
    S.steer += (G.clamp(inp.steer, -1, 1) - S.steer) * Math.min(1, dt * 9);
    const maxA = G.lerp(.55, .13, G.clamp(Math.abs(S.v) / 11, 0, 1)) * st.grip;
    const ang = S.steer * maxA;
    S.h -= (S.v / 1.05) * Math.tan(ang) * dt;
    const leanT = G.clamp(ang * Math.abs(S.v) * .2, -.5, .5);
    S.lean += (leanT - S.lean) * Math.min(1, dt * 6);
    // battery: about 11 minutes of full throttle on the stock pack
    const use = (.00004 + thr * Math.max(S.v, 1) * .00015 * (surf === 'grass' ? 1.4 : 1)) / st.cap;
    S.batt = Math.max(0, S.batt - use * dt);
    // move
    const ox = S.x, oz = S.z;
    S.x += Math.sin(S.h) * S.v * dt; S.z += Math.cos(S.h) * S.v * dt;
    S.odo += Math.hypot(S.x - ox, S.z - oz);
    S.wheel += S.v * dt / .11;
    // ride height: roads are lower than sidewalks, so curbs bump
    const ty = city.heightOf(city.surface(S.x, S.z));
    if (Math.abs(ty - S.y) > .05) {
      if (S.v > 4 && ty > S.y) { S.bump = .5; S.shake = Math.max(S.shake, .35); G.audio && G.audio.thud(.3); if (S.v > 9.5 && Math.random() < .25) { crash(S.v * .6, 'curb'); } }
      else if (S.v > 2) S.bump = .25;
    }
    S.y += (ty - S.y) * Math.min(1, dt * 18);
    S.bump = Math.max(0, S.bump - dt * 2);
    S.pitch = Math.sin(S.bump * 20) * S.bump * .12;
    // potholes under the front wheel
    const fx = S.x + Math.sin(S.h) * .45, fz = S.z + Math.cos(S.h) * .45;
    for (const p of city.potholes) {
      const dx = fx - p.x, dz = fz - p.z;
      if (dx * dx + dz * dz < p.r * p.r) {
        if (!S.inHole) {
          S.inHole = true;
          if (S.v > 5.2 + st.grip * .8) crash(S.v * .9, 'pothole');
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

  /* circle vs boxes and parked or driveway cars */
  function collide(falling) {
    const r = .42, boxes = G.city.query(S.x, S.z, 2);
    for (const b of boxes) push(b, r, falling);
    for (const b of G.extraSolids()) push(b, r, falling);
  }
  function push(b, r, falling) {
    if (b.h < .22) return;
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
  function draw(out, shadow) {
    const T = G.M4, M = G.models;
    let fallA = 0, slide = 0;
    if (S.fall > 0) { const t = 2.4 - S.fall; fallA = G.clamp(t * 5, 0, 1) * 1.45 * S.fallDir; slide = Math.min(t, 1); }
    const roll = S.fall > 0 ? fallA : S.lean;
    const base = T.mul(T.trs(S.x, S.y, S.z, S.h), T.mul(T.Rx(-S.pitch), T.Rz(roll)));
    out.push({ mesh: M.scooter.base, m: base });
    const stemM = T.mul(base, T.mul(T.T(0, .16, .42), T.Rx(-.18)));
    out.push({ mesh: M.scooter.stem, m: stemM });
    const barM = T.mul(base, T.mul(T.T(0, 1.12, .6), T.Ry(-S.steer * .35)));
    out.push({ mesh: M.scooter.bar, m: barM });
    shadow.push({ mesh: M.scooter.base, m: base }, { mesh: M.scooter.stem, m: stemM });
    // rider stands on the deck; thrown off sideways in a crash
    const n0 = out.length;
    if (S.fall > 0) {
      const t = 2.4 - S.fall, off = G.clamp(t * 3, 0, 1);
      const rx = S.x + Math.cos(S.h) * -S.fallDir * 1.1 * off + Math.sin(S.h) * slide * .8, rz = S.z - Math.sin(S.h) * -S.fallDir * 1.1 * off + Math.cos(S.h) * slide * .8;
      G.models.drawPerson(out, rx, S.y, rz, S.h, look, { down: G.clamp(t * 3, 0, 1), armL: -2.6, armR: -.6, legL: .4, legR: -.3 });
    } else {
      const kick = S.batt <= 0 && S.v > .3 ? Math.sin(S.kick += .25) * .5 : 0;
      const p = { lean: .12 + Math.min(S.v, 10) * .012, roll: S.lean * .6, armL: -1.05, armR: -1.05, legL: .05, legR: -.18 + kick };
      G.models.drawPerson(out, S.x - Math.sin(S.h) * .05, S.y + .2, S.z - Math.cos(S.h) * .05, S.h, look, p);
    }
    for (let i = n0; i < out.length; i++) shadow.push({ mesh: out[i].mesh, m: out[i].m });
  }
  return { S, update, crash, charge, mph, draw, place, stats, look };
})();
