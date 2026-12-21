/* fx: light glows, smoke, sparks, dust, splashes, tyre marks and other small things drawn as sprites. */
G.fx = (function () {
  const MAX = 2560, data = new Float32Array(MAX * 12), NAMES = ['s:glow', 's:smoke', 's:spark', 's:ring', 's:star', 's:beam', 's:pool', 's:dot', 's:leaf', 's:note', 's:white', 'oil'], ID = {}; NAMES.forEach((n, i) => ID[n.replace('s:', '')] = i);
  const batch = { data, n: 0, mirror: 0 }, R = Math.random;
  const add = (x, y, z, sx, sy, r, g, b, a, spr, rot = 0, mode = 0) => { if (batch.n >= MAX) return; const o = batch.n++ * 12; data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = sx; data[o + 4] = r; data[o + 5] = g; data[o + 6] = b; data[o + 7] = a; data[o + 8] = sy; data[o + 9] = rot; data[o + 10] = spr; data[o + 11] = mode; };
  /* light that adds to the picture */
  const glow = (x, y, z, size, col, k = 1, spr = ID.glow) => add(x, y, z, size, size, col[0] * k, col[1] * k, col[2] * k, 0, spr);

  /* ---------- particles ---------- */
  const P = [], pool = [];
  function part(o) { if (P.length > 620) return; const p = pool.pop() || {}; p.x = o.x; p.y = o.y; p.z = o.z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0; p.t = 0; p.life = o.life || 1; p.s = o.s || .1; p.grow = o.grow || 0; p.rot = o.rot == null ? R() * 6.28 : o.rot; p.rv = o.rv || 0; p.c = o.c || WHITE; p.a = o.a == null ? 1 : o.a; p.g = o.g || 0; p.drag = o.drag || 0; p.spr = o.spr == null ? ID.smoke : o.spr; p.add = !!o.add; p.bounce = o.bounce || 0; p.sy = o.sy || 0; p.floor = o.floor == null ? .03 : o.floor; P.push(p); }
  const WHITE = [1, 1, 1], DUST = [.42, .37, .30], SMOKE = [.62, .62, .64], HOT = [6, 3.4, 1.1], WET = [.55, .62, .70];
  function update(dt) {
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.t += dt; if (p.t >= p.life) { pool.push(p); P[i] = P[P.length - 1]; P.pop(); continue; }
      p.vy -= p.g * dt; if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.rv * dt; p.s += p.grow * dt; if (p.y < p.floor && p.vy < 0) { if (p.bounce) { p.y = p.floor; p.vy *= -p.bounce; p.vx *= .6; p.vz *= .6; } else if (p.g) { p.t = p.life; } }
    }
    for (const m of marks) if (m) m.age += dt;
  }
  function sparks(x, y, z, dx, dz, n = 8, k = 1) { for (let i = 0; i < n; i++) { const a = R() * 6.28, s = 1 + R() * 3.5; part({ x, y, z, vx: dx * (.3 + R() * .5) + Math.cos(a) * s * k, vy: 1 + R() * 3.4 * k, vz: dz * (.3 + R() * .5) + Math.sin(a) * s * k, life: .25 + R() * .45, s: .045, sy: .012, g: 12, spr: ID.spark, add: true, c: HOT, bounce: .4 }); } }
  function dust(x, y, z, n = 4, col = DUST, k = 1) { for (let i = 0; i < n; i++) part({ x: x + (R() - .5) * .3, y: y + R() * .1, z: z + (R() - .5) * .3, vx: (R() - .5) * 1.4 * k, vy: .3 + R() * .7 * k, vz: (R() - .5) * 1.4 * k, life: .5 + R() * .7, s: .10 * k, grow: .75 * k, c: col, a: .34, drag: 1.8 }); }
  function smoke(x, y, z, k = 1, col = SMOKE) { part({ x, y, z, vx: (R() - .5) * .5, vy: .25 + R() * .5, vz: (R() - .5) * .5, life: .55 + R() * .5, s: .10 * k, grow: .9 * k, c: col, a: .30, drag: 1.2 }); }
  function steam(x, y, z) { part({ x: x + (R() - .5) * .4, y, z: z + (R() - .5) * .4, vx: .25 + R() * .3, vy: .9 + R() * .6, vz: .1 + R() * .2, life: 2 + R() * 1.6, s: .25, grow: .55, c: [.55, .56, .60], a: .13, drag: .25 }); }
  function splash(x, z, n = 3, k = 1) { for (let i = 0; i < n; i++) part({ x: x + (R() - .5) * .2, y: .06, z: z + (R() - .5) * .2, vx: (R() - .5) * 1.8 * k, vy: 1 + R() * 1.6 * k, vz: (R() - .5) * 1.8 * k, life: .35 + R() * .25, s: .018 + R() * .02, g: 9, c: WET, a: .5, spr: ID.dot }); }
  function burst(x, y, z, col, n = 16) { for (let i = 0; i < n; i++) { const a = R() * 6.28, s = 1 + R() * 3; part({ x, y, z, vx: Math.cos(a) * s, vy: 2 + R() * 3, vz: Math.sin(a) * s, life: .6 + R() * .6, s: .045, g: 7, spr: ID.dot, add: true, c: col }); } }
  function notes(x, y, z, n = 10) { for (let i = 0; i < n; i++) { const a = R() * 6.28, s = .6 + R() * 1.6; part({ x, y, z, vx: Math.cos(a) * s, vy: 2 + R() * 2, vz: Math.sin(a) * s, life: 1.2 + R() * .8, s: .07, sy: .11, g: 3.4, drag: 1.2, rv: (R() - .5) * 9, spr: ID.note, c: WHITE, a: 1 }); } }

  /* ---------- tyre marks on the road ---------- */
  const marks = new Array(260).fill(null); let mk = 0;
  function mark(x, z, h, len, w, a, y = .035) { marks[mk] = { x, z, h, len, w, a, y, age: 0 }; mk = (mk + 1) % marks.length; }

  /* fill the sprite list for this frame. Lights come first: only those show up in puddles. */
  function begin() { batch.n = 0; batch.mirror = 0; }
  function endLights() { batch.mirror = batch.n; }
  function drawAll(eye) {
    for (const m of marks) if (m && m.age < 26 && Math.abs(m.x - eye[0]) < 60 && Math.abs(m.z - eye[2]) < 60) { const a = m.a * Math.min(1, (26 - m.age) / 8); add(m.x, m.y, m.z, m.w, m.len, .012 * a, .012 * a, .013 * a, a, ID.white, m.h, 1); }
    for (const p of P) { const f = 1 - p.t / p.life, a = p.a * (p.add ? f : Math.min(1, f * 1.6) * Math.min(1, p.t * 12)), sy = p.sy || p.s; let rot = p.rot; if (p.spr === ID.spark) rot = Math.atan2(p.vy, Math.hypot(p.vx, p.vz) * .8 + .01); if (p.add) add(p.x, p.y, p.z, p.s, sy, p.c[0] * a, p.c[1] * a, p.c[2] * a, 0, p.spr, rot); else add(p.x, p.y, p.z, p.s, sy, p.c[0] * a, p.c[1] * a, p.c[2] * a, a, p.spr, rot); }
  }
  return { NAMES, ID, batch, add, glow, part, update, sparks, dust, smoke, steam, splash, burst, notes, mark, begin, endLights, drawAll, get alive() { return P.length; }, clear() { P.length = 0; marks.fill(null); } };
})();
