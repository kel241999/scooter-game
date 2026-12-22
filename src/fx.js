/* fx: dust, sparks, smoke, rain, splashes and the glare of headlights. One list of soft sprites, rebuilt every frame. */
G.fx = (function () {
  const MAX = 900, A = new Float32Array(MAX * 12), P = [], R = Math.random, drops = []; let n = 0, sparkT = 0;
  /* x y z size, r g b a, turn stretchX stretchY kind (0 light, 1 smoke, 2 streak) */
  const put = (x, y, z, s, r, g, b, a, t = 0, sx = 1, sy = 1, k = 0) => { if (n >= MAX) return; const o = n++ * 12; A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = s; A[o + 4] = r; A[o + 5] = g; A[o + 6] = b; A[o + 7] = a; A[o + 8] = t; A[o + 9] = sx; A[o + 10] = sy; A[o + 11] = k; };
  const add = o => { if (P.length < 360) P.push(o); };
  function dust(x, y, z, c, k) { for (let i = 0; i < c; i++) { const a = R() * 6.28, v = (.4 + R() * .9) * k; add({ k: 1, x: x + Math.cos(a) * .12, y: y + .04, z: z + Math.sin(a) * .12, vx: Math.cos(a) * v, vy: .15 + R() * .4 * k, vz: Math.sin(a) * v, s: .09 + R() * .1, g: .55, t: 0, l: .5 + R() * .4, c: [.62, .56, .48], a: .30, r: R() * 6.28 }); } }
  function spark(x, y, z, dt) { sparkT += dt; while (sparkT > .009) { sparkT -= .009; const a = R() * 6.28, v = .6 + R() * 2.2; add({ k: 0, x, y, z, vx: Math.cos(a) * v, vy: .6 + R() * 1.9, vz: Math.sin(a) * v, s: .016 + R() * .014, gv: 9, t: 0, l: .18 + R() * .28, c: [9, 4.6, 1.3], a: 1, st: 1 }); } }
  function hit(p, c = 8) { for (let i = 0; i < c; i++) { const a = R() * 6.28, v = 1 + R() * 3; add({ k: 0, x: p[0], y: p[1], z: p[2], vx: Math.cos(a) * v, vy: R() * 3, vz: Math.sin(a) * v, s: .016, gv: 9, t: 0, l: .15 + R() * .2, c: [8, 5, 2], a: 1, st: 1 }); } smoke(p, 2, .5); }
  function smoke(p, c = 3, k = 1) { for (let i = 0; i < c; i++) add({ k: 1, x: p[0], y: p[1], z: p[2], vx: (R() - .5) * .5, vy: .25 + R() * .4, vz: (R() - .5) * .5, s: .05 + R() * .04, g: .8 * k, t: 0, l: .5 + R() * .5, c: [.7, .7, .72], a: .22, r: R() * 6.28 }); }
  function update(dt, env, cam) {
    n = 0; const e = cam.eye, f = [cam.at[0] - e[0], cam.at[1] - e[1], cam.at[2] - e[2]], fl = Math.hypot(...f); f.forEach((v, i) => f[i] = v / fl); dt = Math.min(dt, .05);
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; if (p.t >= p.l) { P[i] = P[P.length - 1]; P.pop(); continue; } const u = p.t / p.l; p.vy -= (p.gv || 0) * dt; if (p.k) { p.vx *= 1 - dt * 2.4; p.vz *= 1 - dt * 2.4; p.s += p.g * dt; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.k === 1) put(p.x, p.y, p.z, p.s, p.c[0], p.c[1], p.c[2], p.a * (1 - u) * Math.min(1, u * 8), p.r + u, 1, 1, 1); else { const sp = Math.hypot(p.vx, p.vy, p.vz), rx = -f[2], rz = f[0], h = p.vx * rx + p.vz * rz; put(p.x, p.y, p.z, p.s, p.c[0], p.c[1], p.c[2], p.a * (1 - u), Math.atan2(-h, p.vy), 1, 1 + sp * .9, 0); } }
    // glare from lamps that point at you
    if (env.night > .05) for (const c of G.traffic.cars) { const dx = e[0] - c.x, dz = e[2] - c.z, d = Math.hypot(dx, dz); if (d > 90 || d < 3) continue; const s = Math.sin(c.h), k = Math.cos(c.h), fc = (dx * s + dz * k) / d, w = c.W * .36, N = env.night * Math.min(1, d / 8);
      if (fc > .15) for (const g of [-1, 1]) put(c.x + s * c.L * .49 + k * w * g, .74, c.z + k * c.L * .49 - s * w * g, .34 + d * .012, 1.9, 1.75, 1.45, N * fc * fc * 1.1); else if (fc < -.15) for (const g of [-1, 1]) put(c.x - s * c.L * .49 + k * w * g, .86, c.z - k * c.L * .49 - s * w * g, .2 + d * .004, 1.5, .10, .05, N * (c.braking ? 1.3 : .45)); }
    // rain falls in a box that follows the camera
    if (env.rain > .02) { const want = Math.round(260 * env.rain * (G.settings.gfx ? 1 : .5)), B = 9; while (drops.length < want) drops.push([(R() - .5) * 2 * B, R() * 8, (R() - .5) * 2 * B, 8.5 + R() * 3]); drops.length = Math.min(drops.length, want);
      for (const d of drops) { d[1] -= d[3] * dt; let x = e[0] + f[0] * 5 + ((d[0] - e[0] - f[0] * 5 + 9000) % (2 * B)) - B, z = e[2] + f[2] * 5 + ((d[2] - e[2] - f[2] * 5 + 9000) % (2 * B)) - B; if (d[1] < .05) { put(x, .06, z, .035, .75, .8, .85, .5, 0, 1.6, .5, 1); d[1] = 7 + R() * 1.5; d[0] = (R() - .5) * 2 * B; d[2] = (R() - .5) * 2 * B; } put(x, d[1], z, .24, .8, .86, .95, .34, .06, .035, 1.25, 2); } } else drops.length = 0;
    return { a: A, n };
  }
  return { update, dust, spark, hit, smoke };
})();
