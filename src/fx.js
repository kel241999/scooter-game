/* fx: dust, sparks, smoke, steam, rain, splashes, tyre marks and the glare of headlights. One list of soft sprites, rebuilt every frame. */
G.fx = (function () {
  const MAX = 1300, A = new Float32Array(MAX * 12), P = [], R = Math.random, drops = [], marks = new Array(220).fill(null); let n = 0, sparkT = 0, slideT = 0, spinT = 0, steamT = 0, mk = 0, tail = null;
  /* x y z size, r g b a, turn stretchX stretchY kind (0 light, 1 smoke, 2 streak, 3 flat on the ground) */
  const put = (x, y, z, s, r, g, b, a, t = 0, sx = 1, sy = 1, k = 0) => { if (n >= MAX) return; const o = n++ * 12; A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = s; A[o + 4] = r; A[o + 5] = g; A[o + 6] = b; A[o + 7] = a; A[o + 8] = t; A[o + 9] = sx; A[o + 10] = sy; A[o + 11] = k; };
  const add = o => { if (P.length < 620) P.push(o); }, burns = new Array(18).fill(null); let bk = 0;
  function dust(x, y, z, c, k) { for (let i = 0; i < c; i++) { const a = R() * 6.28, v = (.4 + R() * .9) * k; add({ k: 1, x: x + Math.cos(a) * .12, y: y + .04, z: z + Math.sin(a) * .12, vx: Math.cos(a) * v, vy: .15 + R() * .4 * k, vz: Math.sin(a) * v, s: .09 + R() * .1, g: .55, t: 0, l: .5 + R() * .4, c: [.62, .56, .48], a: .30, r: R() * 6.28 }); } }
  const HOT = [9, 4.6, 1.3];
  function spark(x, y, z, dt, c = HOT) { sparkT += dt; while (sparkT > .009) { sparkT -= .009; const a = R() * 6.28, v = .6 + R() * 2.2; add({ k: 0, x, y, z, vx: Math.cos(a) * v, vy: .6 + R() * 1.9, vz: Math.sin(a) * v, s: .016 + R() * .014, gv: 9, t: 0, l: .18 + R() * .28, c, a: 1, st: 1 }); } }
  function hit(p, c = 8) { for (let i = 0; i < c; i++) { const a = R() * 6.28, v = 1 + R() * 3; add({ k: 0, x: p[0], y: p[1], z: p[2], vx: Math.cos(a) * v, vy: R() * 3, vz: Math.sin(a) * v, s: .016, gv: 9, t: 0, l: .15 + R() * .2, c: [8, 5, 2], a: 1, st: 1 }); } smoke(p, 2, .5); }
  function smoke(p, c = 3, k = 1) { for (let i = 0; i < c; i++) add({ k: 1, x: p[0], y: p[1], z: p[2], vx: (R() - .5) * .5, vy: .25 + R() * .4, vz: (R() - .5) * .5, s: .05 + R() * .04, g: .8 * k, t: 0, l: .5 + R() * .5, c: [.7, .7, .72], a: .22, r: R() * 6.28 }); }
  /* cloth and dust off somebody or something a bullet went into. k: hard things throw up more */
  function puff(p, k = 0) { for (let i = 0; i < (k ? 4 : 3); i++) add({ k: 1, x: p[0], y: p[1], z: p[2], vx: (R() - .5) * 1.4, vy: .2 + R() * .8, vz: (R() - .5) * 1.4, s: .05 + R() * .05, g: k ? 1.1 : .7, t: 0, l: .28 + R() * .3, c: k ? [.62, .59, .54] : [.46, .44, .43], a: k ? .34 : .26, r: R() * 6.28 }); }
  /* burning bits thrown out of a blast: they glow, drop and drag. v: how hard */
  function embers(p, n, v, up = 1) { for (let i = 0; i < n; i++) { const a = R() * 6.28, e = R() * 1.3 * up + .12, q = v * (.35 + R() * .75), c = Math.cos(e); add({ k: 0, x: p[0], y: p[1], z: p[2], vx: Math.cos(a) * c * q, vy: Math.sin(e) * q, vz: Math.sin(a) * c * q, s: .022 + R() * .03, gv: 7, t: 0, l: .5 + R() * 1.3, c: [14, 5.5, 1.3], a: 1, dg: 1.1, b: .06, st: .45 }); } }
  /* small sparks floating up out of a fire */
  function cinder(x, y, z) { add({ k: 0, x: x + (R() - .5) * .9, y, z: z + (R() - .5) * .9, vx: (R() - .5) * .8, vy: 1.6 + R() * 2.2, vz: (R() - .5) * .8, s: .014 + R() * .012, gv: -.6, t: 0, l: .8 + R() * 1.2, c: [9, 3.4, .8], a: 1, dg: .5, b: .06, st: .25 }); }
  /* a black scar on the ground */
  function scorch(x, y, z, r) { if (G.marks) return G.marks.burn(x, y, z, r); burns[bk] = { x, y, z, r, h: R() * 6.28, t: 0, s: R() }; bk = (bk + 1) % burns.length; }
  /* blood: a little red mist that hangs for a moment, and drops that fall */
  function gore(p, d, k = 1) {
    const q0 = Math.sqrt(Math.min(k, 1.2)); for (let i = 0; i < 1 + 5 * k; i++) add({ k: 1, x: p[0] + (R() - .5) * .05, y: p[1] + (R() - .5) * .05, z: p[2] + (R() - .5) * .05, vx: d[0] * (1 + R() * 2.4) * k + (R() - .5) * .8, vy: d[1] * 1.5 * k + (R() - .35) * .8, vz: d[2] * (1 + R() * 2.4) * k + (R() - .5) * .8, s: (.028 + R() * .035) * q0, g: .55 * q0, t: 0, l: .14 + R() * .18, c: [.34, .012, .010], a: .15 + .40 * Math.min(k, 1), r: R() * 6.28 });
    for (let i = 0; i < 5 + 12 * k; i++) { const q = 1 + R() * 3.6, a = R() * 6.28; add({ k: 1, w: 1, x: p[0], y: p[1], z: p[2], vx: d[0] * q * k + Math.cos(a) * .9, vy: .4 + R() * 2.0 + d[1] * q, vz: d[2] * q * k + Math.sin(a) * .9, s: .007 + R() * .012, g: 0, gv: 9.5, t: 0, l: .6 + R() * .5, c: [.26, .008, .007], a: .95, r: 0 }); }
  }
  /* something went into the water */
  function splash(x, y, z, k = 1) { for (let i = 0; i < 16 * k + 8; i++) { const a = R() * 6.28, v = (.5 + R() * 1.6) * Math.sqrt(k); add({ k: 1, w: 0, x: x + Math.cos(a) * .15 * k, y, z: z + Math.sin(a) * .15 * k, vx: Math.cos(a) * v, vy: (2 + R() * 3.4) * Math.sqrt(k), vz: Math.sin(a) * v, s: .03 + R() * .05 * k, g: .16, gv: 9.5, t: 0, l: .5 + R() * .6 * Math.sqrt(k), c: [.86, .92, .96], a: .6, r: 0, dr: .2 }); } for (let i = 0; i < 5; i++) add({ k: 1, x, y: y + .1, z, vx: (R() - .5) * k, vy: .8 * k * R() + .3, vz: (R() - .5) * k, s: .18 * k, g: 1.1 * k, t: 0, l: .6 + R() * .5, c: [.86, .91, .94], a: .3, r: R() * 6 }); }
  /* smoke from under a hood */
  function fume(x, y, z) { add({ k: 1, x: x + (R() - .5) * .4, y, z: z + (R() - .5) * .4, vx: .3 + R() * .3, vy: 1.1 + R() * .7, vz: .1 + R() * .2, s: .16 + R() * .08, g: .75, t: 0, l: 1.5 + R() * 1.0, c: [.13, .13, .14], a: .34, r: R() * 6.28, dr: .4 }); }
  /* a spent case, thrown out to the right */
  function shell(p, h) { const v = 1.3 + R() * .8; add({ k: 1, w: 1, x: p[0], y: p[1], z: p[2], vx: -Math.cos(h) * v - Math.sin(h) * .3, vy: 1.7 + R() * .8, vz: Math.sin(h) * v - Math.cos(h) * .3, s: .017, g: 0, gv: 9, t: 0, l: 1.1, c: [1.5, 1.05, .35], a: .95, r: 0 }); }
  const drop = (x, y, z, vx, vy, vz, s = .02) => add({ k: 1, w: 1, x, y, z, vx, vy, vz, s: s * (.7 + R() * .7), g: .05, gv: 9, t: 0, l: .22 + R() * .22, c: [.8, .86, .95], a: .5, r: 0 });
  /* the back wheel sliding in a drift: smoke on dry road, spray on wet, and sparks once the slide has been held a while */
  function slide(x, y, z, wet, t, dt) {
    slideT += dt; while (slideT > .022) { slideT -= .022; const a = R() * 6.28; if (wet > .35) for (let i = 0; i < 2; i++) drop(x, y + .03, z, Math.cos(a) * 1.6, 1.1 + R() * 1.3, Math.sin(a) * 1.6, .03); else for (let i = 0; i < 2; i++) { const b = a + i * 2.4; add({ k: 1, x: x + (R() - .5) * .2, y: y + .06, z: z + (R() - .5) * .2, vx: Math.cos(b) * .7, vy: .25 + R() * .5, vz: Math.sin(b) * .7, s: .10 + R() * .08, g: 1.45, t: 0, l: .6 + R() * .7, c: [.9, .9, .92], a: .30, r: R() * 6.28 }); } }
    if (t > .95) spark(x, y + .04, z, dt * .45, t > 1.7 ? HOT : [1.6, 4.4, 9.5]);
  }
  /* what the wheels throw up while rolling: water on a wet street, dust and clippings on dirt and grass */
  function spray(x, y, z, v, wet, grass, dt) {
    if (wet < .25 && !grass) return; spinT += dt * Math.min(v, 14); while (spinT > .55) { spinT -= .55; const a = R() * 6.28; if (grass) { if (R() < .7) add({ k: 1, x, y: y + .04, z, vx: Math.cos(a) * .4, vy: .3 + R() * .3, vz: Math.sin(a) * .4, s: .06, g: .5, t: 0, l: .4 + R() * .3, c: [.55, .48, .36], a: .22, r: a }); } else drop(x + (R() - .5) * .1, y + .03, z + (R() - .5) * .1, Math.cos(a) * .7, .8 + R() * 1.0, Math.sin(a) * .7, .022); }
  }
  /* tyre marks: short dark strips laid flat on the road, joined up while the wheel keeps sliding */
  function mark(x, y, z, h, len, a) {
    if (tail && G.simT - tail.f < .06 && Math.abs(G.angDiff(tail.h, h)) < .12 && tail.len < .8) { const d = Math.hypot(x - tail.x0, z - tail.z0); tail.f = G.simT; tail.len = Math.max(tail.len, d); tail.x = (tail.x0 + x) / 2; tail.z = (tail.z0 + z) / 2; return; }
    let x0 = x, z0 = z; if (tail && G.simT - tail.f < .06) { x0 = tail.x * 2 - tail.x0; z0 = tail.z * 2 - tail.z0; }   // carry on from where the last strip ended
    tail = marks[mk] = { x, y, z, x0, z0, h, len: Math.max(len, .12) * 1.5, a, t: 0, f: G.simT }; mk = (mk + 1) % marks.length;
  }
  function steam(x, y, z) { add({ k: 1, x: x + (R() - .5) * .3, y, z: z + (R() - .5) * .3, vx: .18 + R() * .25, vy: .75 + R() * .5, vz: .06 + R() * .14, s: .2, g: .55, t: 0, l: 1.8 + R() * 1.4, c: [.8, .81, .85], a: .10, r: R() * 6.28, dr: .3 }); }
  function update(dt, env, cam) {
    n = 0; const FK = G.lerp(1, .22, env.night); const e = cam.eye, f = [cam.at[0] - e[0], cam.at[1] - e[1], cam.at[2] - e[2]], fl = Math.hypot(...f); f.forEach((v, i) => f[i] = v / fl); dt = Math.min(dt, .05);
    for (let i = 0; i < marks.length; i++) { const m = marks[i]; if (!m) continue; if ((m.t += dt) > 24) { marks[i] = null; if (tail === m) tail = null; continue; } if (Math.abs(m.x - e[0]) < 55 && Math.abs(m.z - e[2]) < 55) put(m.x, m.y + .012, m.z, 1, .02, .02, .022, m.a * Math.min(1, (24 - m.t) / 8), m.h, .042, m.len * .5 + .05, 3); }
    for (let i = 0; i < burns.length; i++) { const b = burns[i]; if (!b) continue; if ((b.t += dt) > 170) { burns[i] = null; continue; } if (Math.abs(b.x - e[0]) < 80 && Math.abs(b.z - e[2]) < 80) put(b.x, b.y + .014, b.z, b.r, .010 + Math.floor(b.s * 9) * 1e-3, .0095, .009, .93 * Math.min(1, (170 - b.t) / 25) * Math.min(1, b.t * 7), b.h, 1, 1, 4); }
    // steam from a manhole or two when it is cool out
    if (env.night > .35 && G.city.vents.length && (steamT -= dt) < 0) { steamT = .11; for (const v of G.city.vents) if (Math.abs(v[0] - e[0]) < 60 && Math.abs(v[1] - e[2]) < 60) steam(v[0], .06, v[1]); }
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; if (p.t >= p.l || (p.w && p.y < .02)) { P[i] = P[P.length - 1]; P.pop(); continue; } const u = p.t / p.l; p.vy -= (p.gv || 0) * dt; if (p.k && !p.w) { const q = 1 - dt * (p.dr == null ? 2.4 : p.dr); p.vx *= q; p.vz *= q; } if (p.dg) { const q = Math.exp(-p.dg * dt); p.vx *= q; p.vy *= q; p.vz *= q; } if (p.g) p.s += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.b && p.y < p.b && p.vy < 0) { p.vy *= -.35; p.vx *= .5; p.vz *= .5; p.y = p.b; }
      if (p.k === 1) put(p.x, p.y, p.z, p.s, p.c[0], p.c[1], p.c[2], p.a * (1 - u) * Math.min(1, u * 8), p.r + u, 1, 1, 1); else { const sp = Math.hypot(p.vx, p.vy, p.vz), rx = -f[2], rz = f[0], h = p.vx * rx + p.vz * rz; const g = p.b ? FK : 1; put(p.x, p.y, p.z, p.s, p.c[0] * g, p.c[1] * g, p.c[2] * g, p.a * (1 - u), Math.atan2(-h, p.vy), 1, 1 + sp * .9 * (p.b ? p.st : 1), 0); } }
    // glare from lamps that point at you
    if (env.night > .05 && !cam.indoor) for (const c of G.traffic.cars) { const dx = e[0] - c.x, dz = e[2] - c.z, d = Math.hypot(dx, dz); if (d > 130 || d < 2.4 || c.empty) continue; const s = Math.sin(c.h), k = Math.cos(c.h), fc = (dx * s + dz * k) / d, N = env.night * Math.min(1, d / 6), M = G.models.cars[c.type], front = fc > .12; if (Math.abs(fc) < .12) continue;
      const [X, Y, Z] = front ? M.lf : M.lr, z = Z + (front ? .1 : -.1); for (const g of [-1, 1]) { const x = X * g * .96, px = c.x + s * z + k * x, pz = c.z + k * z - s * x, y = (c.y || 0) + Y;
        if (front) put(px + dx / d * .15, y, pz + dz / d * .15, .55 + d * .016, 9, 8.3, 7.1, N * fc * fc, 0, 1, 1, .4); else put(px + dx / d * .12, y, pz + dz / d * .12, .26 + d * .008, 4.6, .34, .16, N * -fc * (c.braking ? 1.25 : .42), 0, 1, 1, .4); } }
    // rain falls in a box that follows the camera
    if (env.rain > .02) { const want = Math.round(260 * env.rain * (G.settings.gfx ? 1 : .5)), B = 9; while (drops.length < want) drops.push([(R() - .5) * 2 * B, R() * 8, (R() - .5) * 2 * B, 8.5 + R() * 3]); drops.length = Math.min(drops.length, want);
      for (const d of drops) { d[1] -= d[3] * dt; let x = e[0] + f[0] * 5 + ((d[0] - e[0] - f[0] * 5 + 9000) % (2 * B)) - B, z = e[2] + f[2] * 5 + ((d[2] - e[2] - f[2] * 5 + 9000) % (2 * B)) - B; if (d[1] < .05) { put(x, .06, z, .035, .75, .8, .85, .5, 0, 1.6, .5, 1); d[1] = 7 + R() * 1.5; d[0] = (R() - .5) * 2 * B; d[2] = (R() - .5) * 2 * B; } put(x, d[1], z, .24, .8, .86, .95, .34, .06, .035, 1.25, 2); } } else drops.length = 0;
    return { a: A, n };
  }
  function clear() { P.length = 0; marks.fill(null); burns.fill(null); tail = null; }
  return { update, dust, spark, hit, gore, embers, cinder, scorch, splash, smoke, puff, fume, shell, slide, spray, mark, steam, clear };
})();
