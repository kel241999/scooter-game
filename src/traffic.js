/* traffic: cars drive the street grid, keep right, stop at every 4-way stop, take turns,
   keep their distance, brake for people and the scooter, and honk when you block them. */
G.traffic = (function () {
  const cars = [], R = G.rng(99);
  const LANE = 3, OUT = 7, STOP = 12.4;
  const TYPES = ['sedan', 'sedan', 'suv', 'suv', 'pickup', 'hatch', 'sedan'];
  const COLORS = ['#e9e9e6', '#151619', '#9ea3a8', '#5a5e63', '#6e1b1b', '#1b2a4a', '#4b1e26', '#2f4a3a', '#2c5a8a', '#8c3a1a', '#c8b02a'];
  const key = (i, j) => i * 100 + j;

  function nodePos(n) { return G.city.node(n[0], n[1]); }
  function dirRight(a, b) { const A = nodePos(a), B = nodePos(b), l = Math.hypot(B[0] - A[0], B[1] - A[1]), d = [(B[0] - A[0]) / l, (B[1] - A[1]) / l]; return { A, B, d, r: [-d[1], d[0]] }; }
  /* add points for the rest of edge a->b plus the turn into the next edge */
  function extend(c) {
    const { B, d, r } = dirRight(c.a, c.b);
    c.pts.push({ x: B[0] - d[0] * STOP + r[0] * LANE, z: B[1] - d[1] * STOP + r[1] * LANE, stop: key(c.b[0], c.b[1]) });
    c.pts.push({ x: B[0] - d[0] * OUT + r[0] * LANE, z: B[1] - d[1] * OUT + r[1] * LANE, enter: key(c.b[0], c.b[1]) });
    let nb = G.city.neighbors(c.b[0], c.b[1]).filter(n => !(n[0] === c.a[0] && n[1] === c.a[1]));
    const nxt = G.pick(R, nb);
    const e2 = dirRight(c.b, nxt);
    const p0 = [B[0] - d[0] * OUT + r[0] * LANE, B[1] - d[1] * OUT + r[1] * LANE], p2 = [B[0] + e2.d[0] * OUT + e2.r[0] * LANE, B[1] + e2.d[1] * OUT + e2.r[1] * LANE];
    const straight = Math.abs(d[0] * e2.d[0] + d[1] * e2.d[1]) > .9;
    const p1 = straight ? [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2] : [B[0] + r[0] * LANE + e2.r[0] * LANE, B[1] + r[1] * LANE + e2.r[1] * LANE];
    for (let k = 1; k <= 6; k++) { const t = k / 6, u = 1 - t;
      c.pts.push({ x: u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], z: u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1], turn: !straight, exit: k === 6 ? key(c.b[0], c.b[1]) : 0 }); }
    c.a = c.b; c.b = nxt;
  }
  function spawn(n) {
    const NB = G.city.NB; let tries = 0;
    while (cars.length < n && tries++ < 500) {
      const a = [Math.floor(R() * (NB + 1)), Math.floor(R() * (NB + 1))], nb = G.city.neighbors(a[0], a[1]), b = G.pick(R, nb);
      const { A, d, r } = dirRight(a, b), t = 10 + R() * 40;
      const x = A[0] + d[0] * (OUT + t * .3) + r[0] * LANE, z = A[1] + d[1] * (OUT + t * .3) + r[1] * LANE;
      if (cars.some(c => Math.hypot(c.x - x, c.z - z) < 14)) continue;
      const type = G.pick(R, TYPES);
      const c = { type, mul: G.col(G.pick(R, COLORS)), x, z, h: Math.atan2(d[0], d[1]), v: 0, a, b, pts: [{ x, z }], k: 0, s: 0, wait: 0, passed: new Set(), stuck: 0, ghost: 0, honk: 0, blockT: 0, hold: 0, braking: false, L: 0, W: 0, max: 9 + R() * 3 };
      extend(c); extend(c);
      cars.push(c);
    }
    for (const c of cars) { const k = G.models.cars[c.type]; c.L = k.L; c.W = k.W; }
  }
  /* keep traffic around the player: cars that drift far away come back on a street nearby */
  function respawn(c) {
    const P = G.player.S, NB = G.city.NB, P0 = G.city.P;
    for (let tries = 0; tries < 30; tries++) {
      const a = [G.clamp(Math.round(P.x / P0) + Math.floor(R() * 7) - 3, 0, NB), G.clamp(Math.round(P.z / P0) + Math.floor(R() * 7) - 3, 0, NB)];
      const b = G.pick(R, G.city.neighbors(a[0], a[1])), { A, d, r } = dirRight(a, b), t = OUT + 4 + R() * 30;
      const x = A[0] + d[0] * t + r[0] * LANE, z = A[1] + d[1] * t + r[1] * LANE, pd = Math.hypot(x - P.x, z - P.z);
      if (pd < 55 || pd > 190) continue;
      if (cars.some(o => o !== c && Math.hypot(o.x - x, o.z - z) < 14)) continue;
      Object.assign(c, { x, z, h: Math.atan2(d[0], d[1]), v: 6, a, b, pts: [{ x, z }], k: 0, s: 0, wait: 0, passed: new Set(), stuck: 0, ghost: 0, hold: 0 });
      extend(c); extend(c); return true;
    }
    return false;
  }
  let recycleT = 0;
  function local(c, x, z) { const dx = x - c.x, dz = z - c.z, s = Math.sin(c.h), co = Math.cos(c.h); return [dx * s + dz * co, -(dx * co - dz * s)]; }
  function occupied(nodeKey, self) {
    const i = Math.floor(nodeKey / 100), j = nodeKey % 100, [nx, nz] = G.city.node(i, j);
    for (const o of cars) if (o !== self && Math.abs(o.x - nx) < 8.5 && Math.abs(o.z - nz) < 8.5) return true;
    return false;
  }
  function update(dt) {
    const P = G.player.S;
    if ((recycleT -= dt) <= 0) { recycleT = .5; for (const c of cars) if (Math.hypot(c.x - P.x, c.z - P.z) > 215) { respawn(c); break; } }
    for (const c of cars) {
      if (c.pts.length - c.k < 12) extend(c);
      // distance to the next stop point
      let vDes = c.max, dist = 0, px = c.x, pz = c.z, braking = false;
      for (let i = c.k + 1; i < c.pts.length && dist < 40; i++) {
        const p = c.pts[i]; dist += Math.hypot(p.x - px, p.z - pz); px = p.x; pz = p.z;
        if (p.turn && dist < 16) vDes = Math.min(vDes, 4.6 + dist * .25);
        if (p.stop && !c.passed.has(i)) {
          const need = dist < .8 ? 0 : Math.sqrt(2 * 4.2 * (dist - .8));
          vDes = Math.min(vDes, need);
          if (dist < 1.4) {
            if (c.v < .4) c.wait += dt;
            if (c.wait > .7 && !occupied(p.stop, c)) { c.passed.add(i); c.wait = 0; }
          }
          break;
        }
      }
      if (c.hold > 0) { c.hold -= dt; vDes = 0; }
      // look ahead for cars, people and the scooter
      let blockedByPlayer = false;
      const look = (x, z, lat, gapOff) => {
        const [f, l] = local(c, x, z);
        if (f > 0 && f < 22 && Math.abs(l) < lat) { const gap = f - gapOff; const v = Math.sqrt(2 * 5 * Math.max(0, gap - .6)); if (v < vDes) { vDes = v; return true; } }
        return false;
      };
      if (c.ghost <= 0) for (const o of cars) if (o !== c && Math.abs(o.x - c.x) < 24 && Math.abs(o.z - c.z) < 24) look(o.x, o.z, 2.1, (c.L + o.L) / 2 + 1.4);
      for (const p of G.peds.list) if (p.active && Math.abs(p.x - c.x) < 24 && Math.abs(p.z - c.z) < 24) look(p.x, p.z, 1.7, c.L / 2 + 1.6);
      if (Math.abs(P.x - c.x) < 24 && Math.abs(P.z - c.z) < 24) blockedByPlayer = look(P.x, P.z, 1.8, c.L / 2 + 1.5);
      // speed
      if (c.v < vDes) c.v = Math.min(vDes, c.v + 2.8 * dt); else { c.v = Math.max(vDes, c.v - 8 * dt); braking = c.v > .05 || vDes < .1; }
      c.braking = braking || c.v < .2;
      if (c.v < .1 && vDes < .1) { c.stuck += dt; if (c.stuck > 7 && !blockedByPlayer) { c.ghost = 2.5; c.stuck = 0; } } else c.stuck = 0;
      c.ghost -= dt;
      if (blockedByPlayer && c.v < .3) { c.blockT += dt; if (c.blockT > 2.8 && c.honk <= 0) { c.honk = 5; G.audio && G.audio.honk(Math.hypot(P.x - c.x, P.z - c.z)); G.hud && G.hud.bubble([c.x, 2.2, c.z], G.pick(Math.random, ['MOVE!', 'Come on, man!', 'Get out the road!', '*HONK*']), 1.6); } } else c.blockT = 0;
      c.honk -= dt;
      // advance along the path
      let step = c.v * dt;
      while (step > 0 && c.k < c.pts.length - 1) {
        const a = c.pts[c.k], b = c.pts[c.k + 1], L = Math.hypot(b.x - a.x, b.z - a.z) || .001;
        if (c.s + step < L) { c.s += step; step = 0; } else { step -= L - c.s; c.s = 0; c.k++; }
      }
      const a = c.pts[c.k], b = c.pts[c.k + 1] || a, L = Math.hypot(b.x - a.x, b.z - a.z) || .001, t = c.s / L;
      c.x = a.x + (b.x - a.x) * t; c.z = a.z + (b.z - a.z) * t;
      if (L > .01) c.h += G.angDiff(c.h, Math.atan2(b.x - a.x, b.z - a.z)) * Math.min(1, dt * 8);
      // trim old points
      if (c.k > 30) { const cut = c.k - 2; c.pts.splice(0, cut); c.k -= cut; const np = new Set(); for (const i of c.passed) if (i - cut >= 0) np.add(i - cut); c.passed = np; }
      hitPlayer(c);
    }
  }
  function hitPlayer(c) {
    const P = G.player.S; if (P.fall > 0) return;
    const [f, l] = local(c, P.x, P.z), hl = c.L / 2 + .42, hw = c.W / 2 + .42;
    if (Math.abs(f) > hl || Math.abs(l) > hw) return;
    const cvx = Math.sin(c.h) * c.v, cvz = Math.cos(c.h) * c.v, pvx = Math.sin(P.h) * P.v, pvz = Math.cos(P.h) * P.v;
    const rel = Math.hypot(cvx - pvx, cvz - pvz);
    // push the scooter out along the shallowest side
    const s = Math.sin(c.h), co = Math.cos(c.h);
    if (hw - Math.abs(l) < hl - Math.abs(f)) { const out = Math.sign(l || 1) * (hw - Math.abs(l)); P.x += -co * out; P.z += s * out; }
    else { const out = Math.sign(f || 1) * (hl - Math.abs(f)); P.x += s * out; P.z += co * out; }
    if (rel > 2.6) {
      G.player.crash(rel * 1.4, 'car'); c.hold = 3.5;
      G.hud && G.hud.bubble([c.x, 2.2, c.z], G.pick(Math.random, ['Yo, you good?!', 'My fault, my fault!', 'You came outta nowhere!']), 2.4);
      G.emit && G.emit('carhit', { car: c, rel });
    } else P.v *= .5;
  }
  function draw(out, shadow, cam) {
    for (const c of cars) {
      const dx = c.x - cam.focus[0], dz = c.z - cam.focus[2];
      if (dx * dx + dz * dz > 140 * 140) continue;
      G.models.drawCar(out, dx * dx + dz * dz < 60 * 60 ? shadow : null, c, c.braking);
    }
  }
  /* headlights as light sources at night */
  function lights(list) { for (const c of cars) list.push([c.x + Math.sin(c.h) * 5, 1.0, c.z + Math.cos(c.h) * 5, .55]); }
  return { cars, spawn, update, draw, lights, local };
})();
