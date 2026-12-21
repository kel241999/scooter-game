/* body: people and dogs. Bodies are sculpted from simple solids blended together, turned into one smooth
   mesh, and bent by a 16-bone skeleton on the graphics card, so a whole street of people costs a few draws.
   Parts (heads, hair, hats, bags, chains, weapons) are separate meshes riding on the same skeleton. */
G.body = (function () {
  const PI = Math.PI, clamp = G.clamp, smooth = G.smooth, lerp = G.lerp;
  /* bones. Left is +x and right is -x when someone faces +z. */
  const B = { pelvis: 0, spine: 1, chest: 2, head: 3, armL: 4, foreL: 5, handL: 6, armR: 7, foreR: 8, handR: 9, legL: 10, shinL: 11, footL: 12, legR: 13, shinR: 14, footR: 15 };
  const NB = 16, ROW = 60, MAXROWS = 176, ANG = .66, SA = Math.sin(ANG), CA = Math.cos(ANG);
  const UA = .285, FA = .255, TH = .425, SHN = .413;     // limb lengths
  /* colour slots a person carries; higher numbers use the colour painted on the mesh */
  const RG = { skin: 0, top: 1, legs: 2, shoe: 3, sole: 4, hair: 5, accA: 6, accB: 7, white: 8, dark: 9, lip: 10, raw: 11, glow: 12, metal: 13, gloss: 14 };

  /* ---------- sculpting ---------- */
  const cap = (a, b, r0, r1) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = dx * dx + dy * dy + dz * dz || 1e-9, R = Math.max(r0, r1), [ax, ay, az] = a, dr = r1 - r0;
    return { f(x, y, z) { const px = x - ax, py = y - ay, pz = z - az; let t = (px * dx + py * dy + pz * dz) / L; t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = px - dx * t, qy = py - dy * t, qz = pz - dz * t; return Math.sqrt(qx * qx + qy * qy + qz * qz) - r0 - dr * t; },
      box: [Math.min(a[0], b[0]) - R, Math.min(a[1], b[1]) - R, Math.min(a[2], b[2]) - R, Math.max(a[0], b[0]) + R, Math.max(a[1], b[1]) + R, Math.max(a[2], b[2]) + R] };
  };
  const ell = (cx, cy, cz, rx, ry, rz) => { const m = Math.min(rx, ry, rz); return { f(x, y, z) { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k = Math.sqrt(a * a + b * b + c * c); if (k < .6) return (k - 1) * m; const a2 = a / rx, b2 = b / ry, c2 = c / rz; return k * (k - 1) / Math.sqrt(a2 * a2 + b2 * b2 + c2 * c2); }, box: [cx - rx, cy - ry, cz - rz, cx + rx, cy + ry, cz + rz] }; };
  const rbox = (cx, cy, cz, hx, hy, hz, r) => ({ f(x, y, z) { const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r, c = Math.abs(z - cz) - hz + r, o = Math.sqrt(Math.max(a, 0) ** 2 + Math.max(b, 0) ** 2 + Math.max(c, 0) ** 2); return o + Math.min(Math.max(a, b, c), 0) - r; }, box: [cx - hx, cy - hy, cz - hz, cx + hx, cy + hy, cz + hz] });
  /* a trunk made of oval slices: rows of [y, half width, half depth, z centre] from bottom to top */
  function stack(rows) {
    const n = rows.length, y0 = rows[0][0], y1 = rows[n - 1][0]; let ma = 0, mb = 0; for (const r of rows) { ma = Math.max(ma, r[1]); mb = Math.max(mb, r[2] + Math.abs(r[3] || 0)); }
    const at = (k, y) => { let i = 1; while (i < n - 1 && rows[i][0] < y) i++; const p = rows[Math.max(0, i - 2)], a = rows[i - 1], b = rows[i], q = rows[Math.min(n - 1, i + 1)], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), A = a[k] || 0, Bb = b[k] || 0, m0 = (Bb - (p[k] || 0)) / Math.max(b[0] - p[0], 1e-6) * (b[0] - a[0]), m1 = ((q[k] || 0) - A) / Math.max(q[0] - a[0], 1e-6) * (b[0] - a[0]), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * A + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * Bb + (t3 - t2) * m1; };
    const N = Math.ceil((y1 - y0) / .003) + 1, T = new Float32Array(N * 3), st = (y1 - y0) / (N - 1); for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) T[i * 3 + k] = at(k + 1, y0 + i * st);
    return { f(x, y, z) { let i = Math.round((y - y0) / st); i = (i < 0 ? 0 : i >= N ? N - 1 : i) * 3; const a = T[i], b = T[i + 1], u = x / a, v = (z - T[i + 2]) / b, k = Math.sqrt(u * u + v * v), d = (k - 1) * (a < b ? a : b), e = y0 - y, q = y - y1, m = e > q ? e : q; return d > m ? d : m; }, box: [-ma - .02, y0, -mb - .02, ma + .02, y1, mb + .02] };
  }
  /* cut a solid with a plane: keep the side where dot(p, n) < d */
  const cut = (s, n, d) => ({ f: (x, y, z) => Math.max(s.f(x, y, z), x * n[0] + y * n[1] + z * n[2] - d), box: s.box });
  const wrinkle = (s, amp, k = 1) => { const f = s.f; return { f: (x, y, z) => { const d = f(x, y, z); return d > .05 || d < -.05 ? d : d - amp * Math.sin(x * 41 * k + z * 27 * k + 1.3) * Math.sin(y * 47 * k + x * 19 * k) * (.6 + .4 * Math.sin(z * 53 * k + y * 21 * k)); }, box: grow(s.box, amp) }; };
  const grow = (b, m) => [b[0] - m, b[1] - m, b[2] - m, b[3] + m, b[4] + m, b[5] + m];
  /* solids that melt into each other (k = how much), all one colour slot. carve = [[solid, softness]] cuts out;
     bump(x, y, z) adds surface detail */
  function group(region, k, solids, carve = null, bump = null, amp = 0) {
    let box = [9, 9, 9, -9, -9, -9]; for (const s of solids) for (let i = 0; i < 3; i++) { box[i] = Math.min(box[i], s.box[i]); box[i + 3] = Math.max(box[i + 3], s.box[i + 3]); }
    return { region, box: grow(box, .004 + k * .3 + amp), k, solids, carve, bump };
  }
  /* turn groups into a mesh. Each solid only fills in the grid cells around it; then one point is placed
     in every cell the surface crosses, and the points are joined up. */
  function sculptAt(groups, cell) {
    const bb = [9, 9, 9, -9, -9, -9]; for (const g of groups) for (let i = 0; i < 3; i++) { bb[i] = Math.min(bb[i], g.box[i]); bb[i + 3] = Math.max(bb[i + 3], g.box[i + 3]); }
    const pad = cell * 2.7, ox = bb[0] - pad, oy = bb[1] - pad, oz = bb[2] - pad, inv = 1 / cell;
    const nx = Math.ceil((bb[3] - bb[0] + pad * 2) * inv) + 1, ny = Math.ceil((bb[4] - bb[1] + pad * 2) * inv) + 1, nz = Math.ceil((bb[5] - bb[2] + pad * 2) * inv) + 1, nxy = nx * ny, V = new Float32Array(nxy * nz).fill(1);
    const F = groups.map(g => {
      const m = cell * 2.3, i0 = Math.max(0, Math.floor((g.box[0] - m - ox) * inv)), j0 = Math.max(0, Math.floor((g.box[1] - m - oy) * inv)), k0 = Math.max(0, Math.floor((g.box[2] - m - oz) * inv));
      const w = Math.min(nx, Math.ceil((g.box[3] + m - ox) * inv) + 1) - i0, h = Math.min(ny, Math.ceil((g.box[4] + m - oy) * inv) + 1) - j0, d = Math.min(nz, Math.ceil((g.box[5] + m - oz) * inv) + 1) - k0, A = new Float32Array(w * h * d).fill(1);
      const over = (b, mm, fn) => {
        const a0 = Math.max(0, Math.floor((b[0] - mm - ox) * inv) - i0), a1 = Math.min(w - 1, Math.ceil((b[3] + mm - ox) * inv) - i0), b0 = Math.max(0, Math.floor((b[1] - mm - oy) * inv) - j0), b1 = Math.min(h - 1, Math.ceil((b[4] + mm - oy) * inv) - j0), c0 = Math.max(0, Math.floor((b[2] - mm - oz) * inv) - k0), c1 = Math.min(d - 1, Math.ceil((b[5] + mm - oz) * inv) - k0);
        for (let c = c0; c <= c1; c++) { const z = oz + (c + k0) * cell; for (let q = b0; q <= b1; q++) { const y = oy + (q + j0) * cell; let id = a0 + w * (q + h * c); for (let a = a0; a <= a1; a++, id++) fn(id, ox + (a + i0) * cell, y, z); } } };
      const K = g.k;
      for (const s of g.solids) { const f = s.f; if (K > 0) over(s.box, m + K * .6, (id, x, y, z) => { const e = f(x, y, z), o = A[id], q = K - Math.abs(o - e); A[id] = (o < e ? o : e) - (q > 0 ? q * q / K * .25 : 0); }); else over(s.box, m, (id, x, y, z) => { const e = f(x, y, z); if (e < A[id]) A[id] = e; }); }
      if (g.carve) for (const [s, kk] of g.carve) { const f = s.f; over(s.box, m + kk, (id, x, y, z) => { const e = -f(x, y, z), o = A[id], q = kk - Math.abs(o - e); A[id] = (o > e ? o : e) + (q > 0 ? q * q / kk * .25 : 0); }); }
      if (g.bump) over(g.box, m, (id, x, y, z) => { if (A[id] < cell * 4 && A[id] > -cell * 4) A[id] -= g.bump(x, y, z); });
      for (let c = 0; c < d; c++) for (let q = 0; q < h; q++) { let id = w * (q + h * c), o = i0 + nx * (q + j0) + nxy * (c + k0); for (let a = 0; a < w; a++, id++, o++) if (A[id] < V[o]) V[o] = A[id]; }
      return { A, i0, j0, k0, w, h, d, region: g.region };
    });
    /* smooth sample of a grid */
    const samp = (A, w, h, d, x, y, z) => { let i = x | 0, j = y | 0, k = z | 0; if (x < 0 || y < 0 || z < 0 || i >= w - 1 || j >= h - 1 || k >= d - 1) return 1; const u = x - i, v = y - j, t = z - k, q = i + w * (j + h * k), wh = w * h, a = A[q] + (A[q + 1] - A[q]) * u, b = A[q + w] + (A[q + w + 1] - A[q + w]) * u, c = A[q + wh] + (A[q + wh + 1] - A[q + wh]) * u, e = A[q + wh + w] + (A[q + wh + w + 1] - A[q + wh + w]) * u, f = a + (b - a) * v; return f + (c + (e - c) * v - f) * t; };
    const id = new Int32Array(nxy * nz).fill(-1), P = [], C = [1, 0, 0], v = new Float32Array(8);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) { let q = nx * j + nxy * k; for (let i = 0; i < nx - 1; i++, q++) {
      const a = V[q]; if (a > cell * 2 || a < -cell * 2) continue;
      v[0] = a; v[1] = V[q + 1]; v[2] = V[q + nx]; v[3] = V[q + nx + 1]; v[4] = V[q + nxy]; v[5] = V[q + nxy + 1]; v[6] = V[q + nxy + nx]; v[7] = V[q + nxy + nx + 1];
      let m = 0; for (let e = 0; e < 8; e++) if (v[e] < 0) m |= 1 << e; if (m === 0 || m === 255) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (let e = 0; e < 12; e++) { const e0 = EDGE[e][0], e1 = EDGE[e][1], va = v[e0], vb = v[e1]; if ((va < 0) === (vb < 0)) continue; const t = va / (va - vb); sx += lerp(e0 & 1, e1 & 1, t); sy += lerp(e0 >> 1 & 1, e1 >> 1 & 1, t); sz += lerp(e0 >> 2 & 1, e1 >> 2 & 1, t); n++; }
      id[q] = P.length; P.push([i + sx / n, j + sy / n, k + sz / n]);
    } }
    const N = P.map(p => { const g = (x, y, z) => samp(V, nx, ny, nz, x, y, z), x = p[0], y = p[1], z = p[2]; const a = g(x + 1, y, z) - g(x - 1, y, z), b = g(x, y + 1, z) - g(x, y - 1, z), c = g(x, y, z + 1) - g(x, y, z - 1), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; });
    const T = [], tri = (a, b, c) => {
      const p = P[a], q = P[b], r = P[c], x = (p[0] + q[0] + r[0]) / 3, y = (p[1] + q[1] + r[1]) / 3, z = (p[2] + q[2] + r[2]) / 3; let best = 9, rg = 0;
      if (F.length === 1) rg = F[0].region; else for (const g of F) { const d = samp(g.A, g.w, g.h, g.d, x - g.i0, y - g.j0, z - g.k0); if (d < best) { best = d; rg = g.region; } } T.push([a, b, c, rg]); };
    const quad = (a, b, c, d) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; tri(a, b, c); tri(a, c, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) { let q = 1 + nx * j + nxy * k; for (let i = 1; i < nx - 1; i++, q++) {
      const a = V[q]; if (a > cell * 2 || a < -cell * 2) continue; const s = a < 0;
      if (s !== V[q + 1] < 0) quad(id[q - nx - nxy], id[q - nxy], id[q], id[q - nx]);
      if (s !== V[q + nx] < 0) quad(id[q - 1 - nxy], id[q - nxy], id[q], id[q - 1]);
      if (s !== V[q + nxy] < 0) quad(id[q - 1 - nx], id[q - nx], id[q], id[q - 1]);
    } }
    for (const p of P) { p[0] = ox + p[0] * cell; p[1] = oy + p[1] * cell; p[2] = oz + p[2] * cell; }
    return { P, N, T };
  }
  const sculpt = sculptAt;
  const EDGE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

  /* a mesh being collected for the skeleton: position 3f, normal 3b + slot, bones 2 + weight, colour 4b = 24 bytes */
  class Skin {
    constructor() { this.v = []; this.i = []; this.map = new Map(); }
    vert(p, n, rg, w, c) { this.v.push([p, n, rg, w, c]); return this.v.length - 1; }
    /* add a sculpted mesh; bones(p, region) returns [bone a, bone b, weight of a] */
    add(m, bones, color = null, xf = null) {
      const seen = new Map();
      for (const [a, b, c, rg] of m.T) for (const q of [a, b, c]) {
        const key = q * 32 + rg; let id = seen.get(key);
        if (id === undefined) { let p = m.P[q], n = m.N[q]; const w = bones(p, rg); if (xf) { p = xf(p); n = xf(n, true); } const l = color ? color(m.P[q], rg, n) : null; id = this.vert(p, n, rg, w, l || [1, 1, 1]); seen.set(key, id); }
        this.i.push(id);
      }
      return this;
    }
    /* add ordinary built geometry (bags, weapons, glasses) fixed to one bone, keeping its own colours */
    rigid(mb, bone, region = RG.raw) {
      const f = mb.f, base = new Map();
      for (let k = 0; k < mb.n; k += 11) {
        const mt = f[k + 10], e = f[k + 9], rg = e > .15 ? RG.glow : region !== RG.raw ? region : mt === G.MAT.chrome ? RG.metal : mt === G.MAT.paint || mt === G.MAT.glass ? RG.gloss : RG.raw;
        const key = f[k] + ',' + f[k + 1] + ',' + f[k + 2] + ',' + f[k + 3] + ',' + f[k + 4] + ',' + f[k + 5] + ',' + f[k + 6] + ',' + rg; let id = base.get(key);
        if (id === undefined) { const g = v => Math.sqrt(clamp(v, 0, 1)); id = this.vert([f[k], f[k + 1], f[k + 2]], [f[k + 3], f[k + 4], f[k + 5]], rg, [bone, bone, 1], [g(f[k + 6]), g(f[k + 7]), g(f[k + 8])]); base.set(key, id); }
        this.i.push(id);
      }
      return this;
    }
    blob(cx, cy, cz, rx, ry, rz, rg, bone, seg = 8, rings = 6) { const mb = new G.MB(); mb.sphere(cx, cy, cz, rx, ry, rz, [1, 1, 1], seg, rings); return this.rigid(mb, bone, rg); }
    data() {
      const n = this.v.length, vb = new ArrayBuffer(n * 24), F = new Float32Array(vb), I = new Int8Array(vb), U = new Uint8Array(vb);
      this.v.forEach(([p, nn, rg, w, c], i) => { const f = i * 6, b = i * 24; F[f] = p[0]; F[f + 1] = p[1]; F[f + 2] = p[2]; I[b + 12] = Math.round(nn[0] * 127); I[b + 13] = Math.round(nn[1] * 127); I[b + 14] = Math.round(nn[2] * 127); I[b + 15] = rg; U[b + 16] = w[0]; U[b + 17] = w[1]; U[b + 18] = Math.round(w[2] * 255); U[b + 19] = 255; U[b + 20] = Math.round(clamp(c[0], 0, 1) * 255); U[b + 21] = Math.round(clamp(c[1], 0, 1) * 255); U[b + 22] = Math.round(clamp(c[2], 0, 1) * 255); U[b + 23] = 255; });
      return { vb, nv: n, i: n < 65536 ? new Uint16Array(this.i) : new Uint32Array(this.i), skin: true };
    }
  }

  /* ---------- the skeleton at rest ---------- */
  function rest(f) {
    const sx = f ? .150 : .176, J = { sx, sy: f ? 1.415 : 1.425, sz: -.008, hx: .092, hy: .93, hz: -.004, kx: .098, ky: .505, ax: .102, ay: .092 };
    J.elbow = [sx + UA * SA, J.sy - UA * CA, J.sz]; J.wrist = [sx + (UA + FA) * SA, J.sy - (UA + FA) * CA, J.sz];
    return J;
  }
  const REST = [rest(false), rest(true)];
  const along = (J, s, t = 0, z = 0) => [J.sx + SA * s + CA * t, J.sy - CA * s + SA * t, J.sz + z];
  const mir = p => [-p[0], p[1], p[2]];
  /* which bones move a point of the body */
  function weights(J, arms = true) {
    return (p, rg) => {
      const side = p[0] >= 0 ? 0 : 3, x = Math.abs(p[0]), s = (x - J.sx) * SA - (p[1] - J.sy) * CA, tt = (x - J.sx) * CA + (p[1] - J.sy) * SA, rad = Math.hypot(tt, p[2] - J.sz);
      const armW = arms && s > -.04 && rad < .13 && x > J.sx - .05 ? smooth(-.035, .095, s + clamp(x - J.sx, -.05, .05) * .6) * (1 - smooth(.074, .108, -tt)) : 0;
      if (armW > .03) {
        if (s > UA + FA * .5) { const w = smooth(UA + FA - .02, UA + FA + .02, s); return w > .5 ? [B.handL + side, B.foreL + side, w] : [B.foreL + side, B.handL + side, 1 - w]; }
        if (s > UA * .5) { const w = smooth(UA - .05, UA + .05, s); return w > .5 ? [B.foreL + side, B.armL + side, w] : [B.armL + side, B.foreL + side, 1 - w]; }
        return armW > .5 ? [B.armL + side, B.chest, armW] : [B.chest, B.armL + side, 1 - armW];
      }
      const ls = p[0] >= 0 ? 0 : 3;
      if (p[1] < J.hy + .07 && rg !== RG.top && rg !== RG.accB) {
        if (p[1] < .22) { const w = smooth(J.ay + .025, J.ay - .03, p[1]); return w > .5 ? [B.footL + ls, B.shinL + ls, w] : [B.shinL + ls, B.footL + ls, 1 - w]; }
        if (p[1] < .74) { const w = smooth(J.ky + .06, J.ky - .06, p[1]); return w > .5 ? [B.shinL + ls, B.legL + ls, w] : [B.legL + ls, B.shinL + ls, 1 - w]; }
        const w = smooth(J.hy + .06, J.hy - .09, p[1]) * smooth(-.012, .045, x); return w > .5 ? [B.legL + ls, B.pelvis, w] : [B.pelvis, B.legL + ls, 1 - w];
      }
      if (p[1] < 1.10) { const w = smooth(.97, 1.09, p[1]); return w > .5 ? [B.spine, B.pelvis, w] : [B.pelvis, B.spine, 1 - w]; }
      if (p[1] < 1.36) { const w = smooth(1.10, 1.26, p[1]); return w > .5 ? [B.chest, B.spine, w] : [B.spine, B.chest, 1 - w]; }
      const w = smooth(1.47, 1.56, p[1]); return w > .5 ? [B.head, B.chest, w] : [B.chest, B.head, 1 - w];
    };
  }

  /* ---------- clothes and bodies ---------- */
  const TORSO = [
    [[.885, .197, .142, -.013], [.95, .190, .137, -.012], [1.05, .176, .121, -.003], [1.15, .175, .119, .002], [1.28, .188, .132, .008], [1.37, .188, .124, .003], [1.42, .181, .107, -.004], [1.457, .158, .089, -.010], [1.482, .112, .075, -.012], [1.503, .076, .067, -.012]],
    [[.885, .193, .145, -.015], [.955, .182, .136, -.013], [1.04, .154, .110, -.004], [1.12, .143, .102, .0], [1.21, .150, .106, .002], [1.29, .162, .111, .004], [1.37, .165, .108, .0], [1.415, .154, .095, -.005], [1.45, .133, .081, -.009], [1.478, .094, .069, -.010], [1.50, .068, .060, -.010]]];
  const body = g => { g.body = true; return g; };   // the trunk of a garment never moves with the arms
  function clothes(o) {
    const F = o.f ? 1 : 0, J = REST[F], out = [], both = (fn) => [fn(1), fn(-1)], S = (p, s) => s > 0 ? p : mir(p);
    const arm = (s0, s1, r0, r1) => both(s => cap(S(along(J, s0), s), S(along(J, s1), s), r0, r1));
    const inflate = (da, db, y0 = 0) => TORSO[F].filter(r => r[0] >= y0).map(([y, a, b, z]) => [y, a + da, b + db, z]);
    const bust = F ? both(s => ell(s * .066, 1.272, .078, .068, .064, .058)) : [];
    const slv = (s1, r0, r1) => both(s => cut(cap(S(along(J, -.015), s), S(along(J, s1 + .05), s), r0, r1), [s * SA, -CA, 0], J.sx * SA - J.sy * CA + s1));
    const thin = F ? .88 : 1;
    if (o.top === 'tee' || o.top === 'tank') {
      const rows = o.top === 'tank' ? TORSO[F].map(([y, a, b, z]) => [y, y > 1.36 ? a * .86 : a + .002, b + .002, z]) : inflate(.004, .005);
      out.push(body(group(RG.top, .045, [wrinkle(stack(rows), .0015), ...bust]))); if (o.top === 'tee') out.push(group(RG.top, 0, slv(.165, .0575 * thin, .0700 * thin)));
      out.push(group(RG.skin, .03, [...arm(o.top === 'tank' ? 0 : .08, UA, (o.top === 'tank' ? .058 : .049) * thin, .041 * thin), ...arm(UA, UA + .08, .041 * thin, .044 * thin), ...arm(UA + .08, UA + FA + .01, .044 * thin, .027 * thin)]));
      if (o.top === 'tank') out.push(body(group(RG.accB, 0, [stack([[1.235, .197 - F * .032, .1355 - F * .006, .007], [1.262, .199 - F * .032, .1375 - F * .006, .007]])])));
    } else if (o.top === 'hoodie') {
      const r = inflate(.013, .017); r[0] = [.900, .183, .138, -.010]; r.splice(1, 0, [.925, .199, .153, -.011]);
      out.push(body(group(RG.top, .05, [wrinkle(stack(r), .002), ...bust, ell(0, 1.02, .127 - F * .012, .115, .066, .022),
        cap([-.082, 1.468, .035], [-.105, 1.492, -.045], .026, .034), cap([.082, 1.468, .035], [.105, 1.492, -.045], .026, .034), cap([-.105, 1.492, -.045], [0, 1.515, -.118], .034, .046), cap([.105, 1.492, -.045], [0, 1.515, -.118], .034, .046)])));
      out.push(group(RG.top, .03, [...arm(.004, UA, .0615 * thin, .0585 * thin).map(s => wrinkle(s, .002)), ...arm(UA, UA + FA - .045, .058 * thin, .048 * thin).map(s => wrinkle(s, .002))]));
      out.push(group(RG.accB, 0, [...arm(UA + FA - .06, UA + FA - .012, .039, .036), stack([[.888, .184, .139, -.010], [.918, .187, .142, -.010]])]));
      out.push(body(group(RG.sole, 0, both(s => cap([s * .036, 1.452, .093], [s * .042, 1.325, .139 + F * .008], .0055, .0055)))));
      out.push(group(RG.skin, .02, arm(UA + FA - .06, UA + FA + .01, .030 * thin, .027 * thin)));
    } else if (o.top === 'puffer') {
      const r = inflate(.036, .042); r[0] = [.93, .190, .140, -.004]; r.splice(1, 0, [.955, .222, .172, -.005]);
      const base = stack(r), ridge = { f: (x, y, z) => base.f(x, y, z) - .013 * Math.sqrt(Math.abs(Math.sin((y - .93) * 38.5))), box: grow(base.box, .015) };
      const rs = (a) => a.map((c, i) => ({ f: (x, y, z) => { const s = (Math.abs(x) - J.sx) * SA - (y - J.sy) * CA; return c.f(x, y, z) - .010 * Math.sqrt(Math.abs(Math.sin(s * 40))); }, box: grow(c.box, .012) }));
      out.push(group(RG.top, .02, [...rs(arm(.004, UA, .0715, .0735)), ...rs(arm(UA, UA + FA - .02, .073, .057))]));
      out.push(body(group(RG.top, .04, [ridge, cap([-.066, 1.52, .032], [-.078, 1.525, -.045], .030, .032), cap([.066, 1.52, .032], [.078, 1.525, -.045], .030, .032), cap([-.078, 1.525, -.045], [0, 1.53, -.084], .032, .034), cap([.078, 1.525, -.045], [0, 1.53, -.084], .032, .034)])));
      out.push(body(group(RG.accB, 0, [stack([[.955, .0065, .179, .004], [1.25, .0065, .181, .008], [1.45, .0065, .140, .004]])])));
      out.push(group(RG.skin, .02, arm(UA + FA - .05, UA + FA + .01, .030, .027)));
    } else {   // buttoned shirt or jacket with long sleeves
      out.push(body(group(RG.top, .045, [wrinkle(stack(inflate(.006, .008)), .0015), ...bust, cap([-.058, 1.49, .036], [-.068, 1.50, -.045], .017, .018), cap([.058, 1.49, .036], [.068, 1.50, -.045], .017, .018), cap([-.068, 1.50, -.045], [0, 1.505, -.072], .018, .019), cap([.068, 1.50, -.045], [0, 1.505, -.072], .018, .019)])));
      out.push(group(RG.top, .02, [...arm(.004, UA, .0560 * thin, .053 * thin).map(s => wrinkle(s, .0015)), ...arm(UA, UA + FA - .015, .053 * thin, .039 * thin).map(s => wrinkle(s, .0015))]));
      out.push(body(group(RG.accB, 0, [stack([[.955, .197 - F * .006, .146, -.012], [.998, .192 - F * .012, .140, -.008]])])));
      out.push(group(RG.skin, .02, arm(UA + FA - .04, UA + FA + .01, .030 * thin, .027 * thin)));
    }
    // legs. Nothing below the waist reaches higher than the hem of the top, so no trousers poke through a shirt
    const top = o.top === 'puffer' ? .975 : .915, under = s => cut(s, [0, 1, 0], top), hip = s => [s * J.hx, J.hy + .02, J.hz], knee = s => [s * J.kx, J.ky, .006], ank = s => [s * J.ax, J.ay, -.018];
    const seat = [under(stack([[.84, .135, .098, -.006], [.90, .166 + F * .004, .119, -.012], [.97, .164 + F * .004, .116, -.010], [1.04, .158 - F * .018, .109, -.004]])), ...both(s => under(ell(s * .078, .905, -.062, .088, .088, .068 + F * .006)))];
    const mid = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
    if (o.legs === 'shorts') {
      out.push(group(RG.legs, .05, [...seat, ...both(s => wrinkle(under(cut(cap(hip(s), mid(hip(s), knee(s), .88), .094, .097), [0, -1, 0], -.575)), .002))]));
      out.push(group(RG.skin, .03, [...both(s => cap(mid(hip(s), knee(s), .5), knee(s), .072 * thin, .050 * thin)), ...both(s => cap(knee(s), mid(knee(s), ank(s), .5), .049 * thin, .044)), ...both(s => ell(s * .10, .37, -.022, .047 * thin, .10, .050 * thin)), ...both(s => cap(mid(knee(s), ank(s), .5), ank(s), .044 * thin, .032))]));
      out.push(group(RG.sole, .01, both(s => cap([s * .101, .235, -.017], [s * .102, .10, -.018], .0395, .037))));
    } else {
      const k = { jeans: [.092, .072, .070, .068], joggers: [.093, .076, .073, .060], slim: [.086, .056, .055, .039] }[o.legs] || [.092, .072, .070, .068], t = o.legs === 'slim' ? 1 : thin;
      const hem = o.legs === 'jeans' ? .062 : o.legs === 'joggers' ? .165 : .115;
      out.push(group(RG.legs, .045, [...seat, ...both(s => wrinkle(under(cap(hip(s), knee(s), k[0], k[1] * t)), .0018)), ...both(s => { const c = cut(cap(knee(s), [s * J.ax, o.legs === 'jeans' ? .05 : J.ay, -.018], k[2] * t, k[3] * t), [0, -1, 0], -hem); return o.legs === 'jeans' ? { f: (x, y, z) => c.f(x, y, z) - (y < .24 ? .005 * Math.sin(y * 105 + x * 20) : 0), box: grow(c.box, .006) } : wrinkle(c, .003); }), ...(o.legs === 'slim' ? both(s => ell(s * .10, .37, -.024, .050, .11, .052)) : [])]));
      if (o.legs === 'joggers') out.push(group(RG.legs, 0, both(s => cap([s * .1015, .165, -.017], [s * .102, .125, -.018], .042, .040))));
      if (o.legs !== 'jeans') out.push(group(o.legs === 'slim' ? RG.skin : RG.sole, 0, both(s => cap([s * .1018, .14, -.018], [s * .102, .09, -.018], .034, .034))));
    }
    return out;
  }
  const HANDS = () => { const J = REST[0], out = [];
    for (const s of [1, -1]) { const w = J.wrist, at = (a, in_, z) => [s * (w[0] + SA * a - CA * in_), w[1] - CA * a - SA * in_, w[2] + z];
      const F = []; for (let k = 0; k < 4; k++) { const z = .027 - k * .0185, L = [.068, .076, .070, .055][k]; F.push(cap(at(.075, .004, z), at(.075 + L * .5, .012, z * .95), .0098, .0092), cap(at(.075 + L * .5, .012, z * .95), at(.075 + L * .85, .034, z * .9), .0092, .0078)); }
      out.push(group(RG.skin, .014, [cap(at(-.01, 0, 0), at(.02, 0, 0), .024, .024), { ...ellAt(at(.050, .002, 0), s) }, ...F, cap(at(.025, .008, .030), at(.062, .022, .050), .0125, .0112), cap(at(.062, .022, .050), at(.092, .030, .054), .0112, .0092)])); }
    return out; };
  /* a closed hand, for handlebars, grips and punches. What it holds runs through (FA0, FI0) */
  const FA0 = .086, FI0 = .030;
  const FIST = s => { const w = REST[0].wrist, at = (a, in_, z) => [s * (w[0] + SA * a - CA * in_), w[1] - CA * a - SA * in_, w[2] + z], F = [];
    for (let k = 0; k < 4; k++) { const z = .0285 - k * .0188, q = [.96, 1.04, 1, .88][k], a = .085 - Math.abs(k - 1.3) * .0022, p1 = [a + .027 * q, .033 * q], p2 = [p1[0] - .0205 * q, p1[1] + .0205], p3 = [p2[0] - .020 * q, p2[1] - .004]; F.push(cap(at(a - .012, -.002, z), at(p1[0], p1[1], z), .0106, .0102), cap(at(p1[0], p1[1], z), at(p2[0], p2[1], z), .0100, .0092), cap(at(p2[0], p2[1], z), at(p3[0], p3[1], z), .0092, .0082)); }
    return [group(RG.skin, .007, [cap(at(-.01, 0, 0), at(.02, 0, 0), .024, .024), { ...ellAt(at(.050, .003, 0), s) }, ...F, cap(at(.020, .010, .028), at(.050, .036, .043), .0140, .0120), cap(at(.050, .036, .043), at(.078, .059, .036), .0118, .0096)])]; };
  /* palm: a flat oval lined up with the resting arm */
  function ellAt(c, s) { const e = ell(0, 0, 0, .017, .046, .040); return { f: (x, y, z) => { const dx = (x - c[0]) * s, dy = y - c[1]; return e.f(dx * CA + dy * SA, -(dx * SA - dy * CA), z - c[2]); }, box: [c[0] - .06, c[1] - .06, c[2] - .05, c[0] + .06, c[1] + .06, c[2] + .05] }; }
  const SHOES = () => [1, -1].flatMap(s => { const x = s * .104; return [
    group(RG.shoe, .03, [cut(ell(x, .052, .075, .047, .050, .112), [0, -1, 0], -.022), cut(ell(x, .066, -.030, .042, .058, .062), [0, -1, 0], -.022), cap([x, .10, -.022], [x, .072, .045], .040, .036)]),
    group(RG.sole, .016, [rbox(x, .017, .066, .047, .017, .095, .016), rbox(x, .019, -.045, .041, .019, .052, .016)])]; });
  const HEAD = f => { const j = f ? .90 : 1, m = f ? 1.08 : 1; return [group(RG.skin, .024, [ell(0, 1.716, -.012, .0765, .091, .098), ell(0, 1.662, .016, .064, .088, .078), ell(0, 1.607, .028, .049 * j, .037, .052), ell(0, 1.5885, .0720, .0205 * j, .0155, .0165), ell(.041, 1.657, .044, .026, .030, .027), ell(-.041, 1.657, .044, .026, .030, .027), ell(0, 1.622, .056, .031, .025, .031),
    cap([-.034, 1.704, .078], [.034, 1.704, .078], .0125 * (f ? .8 : 1), .0125 * (f ? .8 : 1)),
    cap([0, 1.60, -.020], [0, 1.45, -.024], f ? .044 : .053, f ? .052 : .062)], [[ell(.031, 1.683, .104, .017, .012, .016), .016], [ell(-.031, 1.683, .104, .017, .012, .016), .016]]),
    group(RG.skin, .013, [ell(0, 1.662, .016, .060, .080, .072), cap([0, 1.697, .0825], [0, 1.665, .0975], .0082, .0102 * j), ell(0, 1.6565, .0985, .0125 * j, .0108, .0118), ell(.0118, 1.6518, .0905, .0088, .0074, .0100), ell(-.0118, 1.6518, .0905, .0088, .0074, .0100), cap([0, 1.650, .088], [0, 1.632, .086], .0050, .0055)]),
    group(RG.skin, .004, [ell(.0785, 1.672, -.010, .0095, .029, .018), ell(-.0785, 1.672, -.010, .0095, .029, .018)]),
    group(RG.skin, .007, [1, -1].flatMap(s => [ell(s * .0312, 1.6942, .0765, .0195, .0066, .0126), ell(s * .0312, 1.6732, .0760, .0185, .0058, .0118)])),
    group(RG.skin, .006, [cap([-.0175, 1.6258, .0805], [0, 1.6276, .0888], .0040 * m, .0062 * m), cap([.0175, 1.6258, .0805], [0, 1.6276, .0888], .0040 * m, .0062 * m), cap([-.0140, 1.6166, .0815], [.0140, 1.6166, .0815], .0060 * m, .0060 * m), ell(0, 1.6162, .0850, .0128, .0068 * m, .0080)])]; };
  function face(S) { for (const s of [1, -1]) S.blob(s * .031, 1.6835, .0770, .0160, .0112, .0098, RG.white, B.head, 14, 10); }
  /* ---------- hair ---------- */
  const shell = (d, carveY, back = 1) => group(RG.hair, .02, [ell(0, 1.717, -.013, .0765 + d, .091 + d, .098 + d), ell(0, 1.67, -.035, .074 + d * .8, .075, .076 + d)], [[rbox(0, carveY, .115, .064, .092, .074, .03), .018], [rbox(0, 1.52, 0, .2, .095, .2, .01), .012]]);
  /* cut low: thick on top, down to nothing at the sides, where the painted fade takes over */
  const low = (y, dx, dz) => group(RG.hair, .02, [ell(0, y, -.0135, .0765 + dx, .0950, .098 + dz)], [[rbox(0, 1.666, .115, .064, .092, .074, .03), .018], [rbox(0, 1.575, 0, .2, .105, .2, .01), .010]]);
  const HAIR = {
    fade: () => [low(1.7245, .0026, .0035)],
    waves: () => [{ ...low(1.7260, .0044, .0052), bump: (x, y, z) => .0028 * Math.sin(Math.hypot(x, z + .03) * 190) }],
    curls: () => { const r = G.rng(3), s = []; for (let i = 0; i < 74; i++) { const a = i * 2.39996, t = i / 74, ph = Math.acos(1 - t * 1.18), q = [Math.sin(ph) * Math.cos(a), Math.cos(ph), Math.sin(ph) * Math.sin(a)]; if (q[2] > .55 && q[1] < .52) continue; s.push(ell(q[0] * .083, 1.722 + q[1] * .095, -.014 + q[2] * .104, .020 + r() * .005, .020, .020 + r() * .005)); } return [group(RG.hair, .008, [...s, ell(0, 1.722, -.014, .082, .094, .102)], [[rbox(0, 1.640, .115, .064, .066, .060, .03), .012]])]; },
    afro: () => [group(RG.hair, .02, [ell(0, 1.765, -.022, .150, .138, .150), ell(.085, 1.715, -.02, .075, .085, .085), ell(-.085, 1.715, -.02, .075, .085, .085)], [[rbox(0, 1.625, .115, .068, .094, .085, .035), .03]], (x, y, z) => .0055 * Math.sin(x * 120) * Math.sin(y * 117 + 1) * Math.sin(z * 123), .006)],
    hightop: () => [group(RG.hair, .016, [ell(0, 1.717, -.013, .081, .095, .102), rbox(0, 1.815, -.012, .073, .062, .086, .026)], [[rbox(0, 1.652, .115, .064, .080, .070, .03), .018], [rbox(0, 1.52, 0, .2, .105, .2, .01), .012]], (x, y, z) => .003 * Math.sin(x * 210) * Math.sin(y * 200) * Math.sin(z * 205), .004)],
    locs: () => { const r = G.rng(9), s = [ell(0, 1.722, -.014, .084, .096, .104)]; for (let i = 0; i < 30; i++) { const a = .52 + (i / 29) * (6.283 - 1.04) + PI / 2, ca = Math.cos(a), sa = Math.sin(a), top = [ca * .066, 1.775 - r() * .03, sa * .080 - .014], mid = [ca * .100, 1.675, sa * .114 - .018], end = [ca * (.112 + r() * .012), 1.560 - r() * .06, sa * .118 - .026]; s.push(cap(top, mid, .013, .0125), cap(mid, end, .0125, .0085)); } return [group(RG.hair, .006, s, [[rbox(0, 1.638, .13, .058, .072, .07, .03), .01]])]; },
    braids: () => { const r = G.rng(12), s = [ell(0, 1.720, -.014, .0825, .095, .103)]; for (let i = 0; i < 26; i++) { const a = .80 + (i / 25) * (6.283 - 1.60) + PI / 2, ca = Math.cos(a), sa = Math.sin(a), mid = [ca * .092, 1.670, sa * .106 - .018], b2 = [ca * .108, 1.530, Math.min(sa * .105, -.01) - .05], end = [ca * .105 + (r() - .5) * .02, 1.340 - r() * .05, Math.min(sa * .09, -.03) - .088]; s.push(cap([ca * .062, 1.770, sa * .076 - .014], mid, .0115, .011), cap(mid, b2, .011, .010), cap(b2, end, .010, .0065)); } return [group(RG.hair, .005, s, [[rbox(0, 1.638, .13, .058, .074, .07, .03), .01]])]; },
    long: () => [group(RG.hair, .035, [ell(0, 1.722, -.014, .085, .097, .106), ell(.075, 1.60, -.030, .028, .115, .050), ell(-.075, 1.60, -.030, .028, .115, .050), ell(0, 1.55, -.085, .088, .170, .040), ell(0, 1.42, -.112, .082, .105, .030)], [[rbox(0, 1.634, .13, .056, .074, .074, .03), .015]])],
    pony: () => [group(RG.hair, .012, [ell(0, 1.718, -.013, .081, .094, .102), cap([0, 1.775, -.090], [0, 1.760, -.135], .026, .034), cap([0, 1.760, -.135], [0, 1.640, -.165], .040, .034), cap([0, 1.640, -.165], [0, 1.500, -.150], .034, .014)], [[rbox(0, 1.638, .115, .064, .082, .066, .03), .018], [rbox(0, 1.52, .06, .2, .105, .12, .01), .012]])],
    bun: () => { const s = group(RG.hair, .012, [ell(0, 1.718, -.013, .081, .094, .102), ell(0, 1.835, -.045, .050, .044, .050)], [[rbox(0, 1.638, .115, .064, .082, .066, .03), .018], [rbox(0, 1.52, .06, .2, .105, .12, .01), .012]]); return [s]; },
    puffs: () => [group(RG.hair, .010, [ell(0, 1.718, -.013, .080, .093, .101), ell(.088, 1.800, -.030, .058, .055, .056), ell(-.088, 1.800, -.030, .058, .055, .056)], [[rbox(0, 1.638, .115, .064, .082, .066, .03), .018], [rbox(0, 1.52, 0, .2, .105, .2, .01), .012]], (x, y, z) => Math.abs(x) > .05 && y > 1.76 ? .005 * Math.sin(x * 130) * Math.sin(y * 127) * Math.sin(z * 125) : 0, .005)],
    rows: () => [{ ...shell(.008, 1.668), bump: (x, y, z) => .0042 * Math.abs(Math.sin(x * 135)) - .003 }]
  };
  const BEARDS = { full: () => [group(RG.hair, .02, [ell(0, 1.607, .030, .0545, .0425, .0600), ell(0, 1.585, .066, .028, .024, .028), ell(.050, 1.640, .012, .018, .042, .034), ell(-.050, 1.640, .012, .018, .042, .034)], [[ell(0, 1.625, .102, .026, .0135, .03), .008], [rbox(0, 1.71, .03, .1, .055, .12, .01), .01], [rbox(0, 1.6, -.075, .1, .09, .055, .01), .01]])],
    goatee: () => [group(RG.hair, .012, [ell(0, 1.588, .066, .023, .021, .020), cap([-.024, 1.636, .083], [.024, 1.636, .083], .0055, .0055), cap([.027, 1.634, .080], [.024, 1.600, .072], .0055, .007), cap([-.027, 1.634, .080], [-.024, 1.600, .072], .0055, .007)])] };

  /* ---------- hats and gear ---------- */
  function gear(q) {
    const W = [1, 1, 1], sculpt = (g, c) => sculptAt(g, c * q), out = {}, mk = fn => () => { const S = new Skin(); fn(S); return S; }, hd = () => [B.head, B.head, 1], ch = () => [B.chest, B.chest, 1];
    out.cap = mk(S => { S.add(sculpt([group(RG.accA, .012, [cut(ell(0, 1.728, -.012, .0905, .098, .112), [0, -1, 0], -1.722)]), group(RG.accA, .01, [{ f: (x, y, z) => { const r = Math.hypot(x / .080, (z - .085) / .095); return Math.max((r - 1) * .08, Math.abs(y - 1.734 + Math.abs(x) * Math.abs(x) * 2.6 + Math.max(0, z - .09) * .16) - .0058, .02 - z); }, box: [-.09, 1.69, .02, .09, 1.76, .19] }])], .0105), hd); S.blob(0, 1.828, -.012, .009, .006, .009, RG.accA, B.head, 6, 4); });
    out.capB = mk(S => { S.add(sculpt([group(RG.accA, .012, [cut(ell(0, 1.728, -.012, .0905, .098, .112), [0, -1, 0], -1.722)]), group(RG.accA, .01, [{ f: (x, y, z) => { const r = Math.hypot(x / .078, (z + .110) / .090); return Math.max((r - 1) * .08, Math.abs(y - 1.734 + x * x * 2.6 + Math.max(0, -z - .115) * .2) - .0058, z + .05); }, box: [-.09, 1.69, -.21, .09, 1.76, -.05] }])], .0105), hd); });
    out.beanie = mk(S => S.add(sculpt([group(RG.accA, .02, [cut(wrinkle(ell(0, 1.745, -.014, .0895, .100, .110), .0015, 2), [0, -1, 0], -1.735)]), group(RG.accA, .006, [{ f: (x, y, z) => { const r = Math.hypot(x / .0935, (z + .014) / .1145); return Math.max((r - 1) * .09 - .0012 * Math.sin(Math.atan2(x, z) * 40), Math.abs(y - 1.742) - .019, -(r - .82) * .09); }, box: [-.10, 1.72, -.135, .10, 1.765, .106] }])], .0095), hd));
    out.bucket = mk(S => S.add(sculpt([group(RG.accA, .012, [{ f: (x, y, z) => { const t = clamp((y - 1.735) / .085, 0, 1), k = lerp(1, .80, t), r = Math.hypot(x / (.094 * k), (z + .014) / (.114 * k)); return Math.max((r - 1) * .09, 1.735 - y, y - 1.822); }, box: [-.1, 1.73, -.13, .1, 1.83, .11] }, { f: (x, y, z) => { const t = clamp((1.742 - y) / .05, 0, 1), k = lerp(1, 1.42, t), r = Math.hypot(x / (.094 * k), (z + .014) / (.114 * k)); return Math.max(Math.abs(r - 1) * .1 - .006, y - 1.745, 1.692 - y); }, box: [-.145, 1.69, -.18, .145, 1.75, .155] }])], .0105), hd));
    out.copcap = mk(S => { S.add(sculpt([group(RG.accA, .015, [{ f: (x, y, z) => { const t = clamp((y - 1.755) / .055, 0, 1), k = lerp(1, 1.30, t), r = Math.hypot(x / (.090 * k), (z + .012) / (.112 * k)); return Math.max((r - 1) * .09, 1.752 - y, y - 1.815 - z * .10); }, box: [-.12, 1.75, -.17, .12, 1.84, .15] }]), group(RG.dark, .01, [{ f: (x, y, z) => { const r = Math.hypot(x / .080, (z - .080) / .062); return Math.max((r - 1) * .07, Math.abs(y - 1.752 + Math.max(0, z - .08) * .5) - .005, .03 - z); }, box: [-.09, 1.70, .03, .09, 1.77, .15] }])], .0105), hd); S.blob(0, 1.782, .116, .016, .019, .006, RG.metal, B.head, 8, 5); });
    out.helmet = mk(S => S.add(sculpt([group(RG.accA, .02, [ell(0, 1.735, -.012, .108, .108, .128)], [[rbox(0, 1.615, .10, .2, .105, .10, .02), .02], [rbox(0, 1.55, 0, .2, .10, .3, .02), .02], [ell(0, 1.715, -.012, .090, .095, .108), .004]]), group(RG.dark, 0, [cap([-.03, 1.845, -.05], [-.03, 1.838, .05], .006, .006), cap([.03, 1.845, -.05], [.03, 1.838, .05], .006, .006)])], .0125), hd));
    out.hood = mk(S => S.add(sculpt([group(RG.top, .03, [ell(0, 1.722, -.026, .108, .118, .128), ell(0, 1.60, -.055, .098, .100, .098)], [[ell(0, 1.700, .10, .074, .105, .105), .02], [ell(0, 1.70, -.012, .092, .105, .112), .008], [rbox(0, 1.46, 0, .3, .07, .3, .01), .02]])], .0125), hd));
    out.mask = mk(S => S.add(sculpt([group(RG.accB, .02, [ell(0, 1.640, .022, .072, .060, .088), ell(0, 1.605, .030, .056, .044, .060)], [[rbox(0, 1.74, 0, .2, .068, .2, .01), .008], [rbox(0, 1.6, -.10, .2, .2, .09, .01), .01]])], .0105), hd));
    out.shades = mk(S => { const m = new G.MB(), d = [.012, .012, .015]; for (const s of [1, -1]) { m.m(G.MAT.glass, () => m.sphere(s * .033, 1.684, .090, .026, .0175, .010, d, 12, 7)); m.bar([s * .058, 1.690, .080], [s * .083, 1.684, -.01], .005, .007, d); } m.bar([-.012, 1.690, .099], [.012, 1.690, .099], .005, .005, d); S.rigid(m, B.head); });
    out.chain = mk(S => { const m = new G.MB(), gold = G.col('#f0b030'); m.m(G.MAT.chrome, () => { const n = 26, pt = k => { const a = k / n * PI * 2, q = Math.cos(a); return [Math.sin(a) * .086, 1.452 - Math.max(q, 0) * .125 - (1 - Math.abs(Math.sin(a))) * .008, q > 0 ? .070 + q * .076 : -.012 + q * .075]; }; for (let k = 0; k < n; k++) { const a = pt(k), b = pt(k + 1); m.bar(a, b, .0105, .0085, k % 2 ? gold : gold.map(v => v * .72)); } m.sphere(0, 1.306, .154, .021, .025, .007, gold, 12, 7); m.box(0, 1.283, .160, .006, .036, .006, gold.map(v => v * .6)); }); S.rigid(m, B.chest); });
    out.watch = mk(S => { const J = REST[0], m = new G.MB(), s = UA + FA - .012, c = along(J, s); m.m(G.MAT.chrome, () => m.xform(G.M4.mul(G.M4.T(c[0], c[1], c[2]), G.M4.Rz(ANG)), () => { m.cyl(0, -.010, 0, .0345, .020, 14, G.col('#d8dce2')); m.sphere(.034, 0, 0, .008, .015, .015, G.col('#1a2030'), 8, 6); })); S.rigid(m, B.foreL); });
    out.phones = mk(S => { const m = new G.MB(), c = [1, 1, 1]; for (let k = 0; k < 10; k++) { const a = (k / 10 - .5) * PI * .96, b = ((k + 1) / 10 - .5) * PI * .96; m.bar([Math.sin(a) * .094, 1.690 + Math.cos(a) * .130, -.006], [Math.sin(b) * .094, 1.690 + Math.cos(b) * .130, -.006], .018, .009, c); } for (const s of [1, -1]) m.m(G.MAT.cloth, () => m.sphere(s * .092, 1.672, -.006, .019, .036, .034, c, 12, 8)); S.rigid(m, B.head, RG.accB); });
    out.buds = mk(S => { const m = new G.MB(); for (const s of [1, -1]) { m.sphere(s * .086, 1.668, .004, .007, .008, .007, W, 6, 5); m.bar([s * .087, 1.666, .006], [s * .086, 1.646, .014], .006, .006, W); } S.rigid(m, B.head, RG.white); });
    // courier box bag with reflective chevrons
    out.bag = mk(S => { const m = new G.MB(), nylon = G.col('#141a23'), orange = G.col('#e74724'), tape = G.col('#fff5c4');
      m.m(G.MAT.cloth, () => { m.rbox(0, 1.00, -.300, .400, .440, .315, nylon, .12); m.rbox(0, 1.025, -.302, .412, .385, .285, orange, .12); m.rbox(0, 1.405, -.300, .412, .060, .330, G.col('#ec5a31'), .3); m.rbox(0, 1.05, -.452, .320, .200, .030, nylon, .3);
        for (const s of [-1, 1]) { m.box(s * .150, 1.26, -.459, .026, .165, .012, nylon); m.box(s * .208, 1.12, -.302, .012, .024, .26, tape, .3); m.bar([s * .105, 1.455, -.150], [s * .118, 1.470, .040], .042, .014, nylon); m.bar([s * .118, 1.470, .040], [s * .120, 1.380, .118], .042, .014, nylon); m.bar([s * .120, 1.380, .118], [s * .150, 1.160, .105], .042, .014, nylon); m.bar([s * .150, 1.160, .105], [s * .168, 1.080, -.120], .034, .012, nylon); } });
      for (let i = -1; i <= 1; i++) for (const j of [-1, 1]) m.bar([i * .070 + .024, 1.152 + j * .046, -.471], [i * .070 - .022, 1.152, -.471], .013, .010, tape); m.box(0, 1.372, -.452, .28, .014, .010, tape, .3); S.rigid(m, B.chest); });
    out.pack = mk(S => { S.add(sculpt([group(RG.accA, .04, [rbox(0, 1.215, -.205, .135, .195, .075, .05), rbox(0, 1.120, -.285, .100, .095, .030, .025)]), group(RG.accB, .01, [cap([.095, 1.440, -.135], [.108, 1.485, .030], .016, .016), cap([.108, 1.485, .030], [.112, 1.360, .138], .016, .016), cap([.112, 1.360, .138], [.150, 1.120, .080], .015, .012), cap([-.095, 1.440, -.135], [-.108, 1.485, .030], .016, .016), cap([-.108, 1.485, .030], [-.112, 1.360, .138], .016, .016), cap([-.112, 1.360, .138], [-.150, 1.120, .080], .015, .012)])], .0145), ch); });
    out.phone = mk(S => { const J = REST[0], m = new G.MB(), c = along(J, UA + FA + .085); m.xform(G.M4.mul(G.M4.T(-c[0] + .024, c[1] - .008, c[2] + .012), G.M4.Rz(-ANG)), () => { m.rbox(0, -.045, 0, .010, .145, .072, G.col('#15171c'), .3); m.box(-.0056, -.040, 0, .001, .134, .064, G.col('#a8d4ff'), 1); }); S.rigid(m, B.handR); });
    return out;
  }
  /* put something built around a grip (pointing down +z, top +y) into the right hand */
  function holdable(mb) {
    const J = REST[0], c = along(J, UA + FA + FA0), S = new Skin(), m2 = new G.MB();
    const M = G.M4.mul(G.M4.T(-c[0] + .0237, c[1] - .0184, c[2] + .002), G.M4.mul(G.M4.Rz(-ANG), G.M4.Rx(PI / 2)));
    const f = mb.f; for (let k = 0; k < mb.n; k += 11) { m2.mat = f[k + 10]; const o = m2.M; m2.M = M; m2.v([f[k], f[k + 1], f[k + 2]], [f[k + 3], f[k + 4], f[k + 5]], [f[k + 6], f[k + 7], f[k + 8]], f[k + 9]); m2.M = o; }
    return S.rigid(m2, B.handR);
  }
  /* ---------- dog: a different 8-bone skeleton on the same system ---------- */
  const DB = { body: 0, head: 1, tail: 2, fl: 3, fr: 4, bl: 5, br: 6, jaw: 7 };
  const DOGJ = [[0, .42, 0], [0, .50, .26], [0, .48, -.27], [.075, .36, .19], [-.075, .36, .19], [.075, .38, -.19], [-.075, .38, -.19], [0, .55, .36]];
  function dogMesh(cell) {
    const S = new Skin(), P = (rg, k, s) => group(rg, k, s);
    const g = [P(RG.top, .06, [ell(0, .43, .10, .100, .125, .165), ell(0, .44, -.12, .088, .108, .170), cap([0, .49, .20], [0, .585, .33], .078, .066), ell(0, .610, .355, .072, .070, .082), cap([0, .590, .40], [0, .575, .475], .043, .034), cap([.045, .66, .33], [.056, .715, .315], .024, .009), cap([-.045, .66, .33], [-.056, .715, .315], .024, .009), cap([0, .49, -.27], [0, .60, -.40], .026, .012),
      ...[1, -1].flatMap(s => [cap([s * .072, .42, .19], [s * .075, .22, .185], .050, .028), cap([s * .075, .22, .185], [s * .075, .035, .195], .028, .022), ell(s * .075, .025, .212, .027, .024, .040), cap([s * .068, .43, -.19], [s * .077, .25, -.16], .066, .034), cap([s * .077, .25, -.16], [s * .077, .15, -.225], .032, .021), cap([s * .077, .15, -.225], [s * .077, .035, -.205], .021, .021), ell(s * .077, .025, -.188, .027, .024, .040)])]),
      P(RG.dark, 0, [ell(0, .590, .512, .017, .014, .012)]), P(RG.dark, 0, [ell(.030, .633, .418, .011, .011, .009), ell(-.030, .633, .418, .011, .011, .009)]), P(RG.accB, 0, [{ f: (x, y, z) => { const d = Math.hypot(x, (y - .545) * .77 - (z - .285) * -.64); const al = (y - .545) * .64 + (z - .285) * .77; return Math.max(d - .078, Math.abs(al) - .013); }, box: [-.09, .44, .19, .09, .65, .38] }])];
    S.add(sculpt(g, cell), (p) => {
      if (p[1] < .36 && Math.abs(p[2]) > .06) { const fr = p[2] > 0, b = (fr ? DB.fl : DB.bl) + (p[0] > 0 ? 0 : 1), w = smooth(.40, .28, p[1]); return w > .5 ? [b, 0, w] : [0, b, 1 - w]; }
      if (p[2] > .16 && p[1] > .47) { const w = smooth(.18, .30, p[2] + (p[1] - .5) * .5); return w > .5 ? [1, 0, w] : [0, 1, 1 - w]; }
      if (p[2] < -.25 && p[1] > .45) { const w = smooth(-.25, -.31, p[2]); return w > .5 ? [2, 0, w] : [0, 2, 1 - w]; }
      return [0, 0, 1]; });
    return S;
  }

  /* ---------- meshes for the renderer ---------- */
  const KINDS = { teeM: { top: 'tee', legs: 'jeans' }, hoodM: { top: 'hoodie', legs: 'joggers' }, puffM: { top: 'puffer', legs: 'jeans' }, tankM: { top: 'tank', legs: 'shorts' }, shirtM: { top: 'shirt', legs: 'jeans' }, teeShortM: { top: 'tee', legs: 'shorts' }, teeF: { f: 1, top: 'tee', legs: 'slim' }, hoodF: { f: 1, top: 'hoodie', legs: 'slim' }, tankF: { f: 1, top: 'tank', legs: 'joggers' }, shirtF: { f: 1, top: 'shirt', legs: 'jeans' }, puffF: { f: 1, top: 'puffer', legs: 'slim' } };
  const TOPC = { tee: 1, hoodie: 2, puffer: 3, tank: 4, shirt: 5 }, LEGC = { jeans: 1, joggers: 2, slim: 3, shorts: 4 };
  const mesh = {}, jobs = [];      // mesh: name -> [near, far]. jobs: what is still to be sculpted
  /* list the work. Call work() until it returns 0; until a mesh is ready the closest finished one is used */
  function init() {
    const R = G.R.skinMesh, hdw = () => [B.head, B.head, 1], nk = p => { const w = smooth(1.475, 1.555, p[1]); return w > .5 ? [B.head, B.chest, w] : [B.chest, B.head, 1 - w]; }, memo = {}, once = (k, f) => memo[k] || (memo[k] = f());
    const wf = [weights(REST[0]), weights(REST[1])], wb = [weights(REST[0], false), weights(REST[1], false)], hands = q => once('hands' + q, () => sculpt(HANDS(), q ? .022 : .0098)), shoes = q => once('shoes' + q, () => sculpt(SHOES(), q ? .026 : .0125)), heads = (f, q) => once('head' + f + q, () => sculpt(HEAD(f), q ? .020 : .0072));
    const foot = p => { const s = p[0] > 0 ? 0 : 3; return [B.footL + s, B.footL + s, 1]; }, hand = p => { const s = p[0] > 0 ? 0 : 3; return [B.handL + s, B.handL + s, 1]; };
    const dx = REST[0].wrist[0] - REST[1].wrist[0], dy = REST[0].wrist[1] - REST[1].wrist[1], fem = (p, n) => n ? p : [p[0] - Math.sign(p[0]) * dx, p[1] - dy, p[2]];
    const job = (name, lod, fn) => { mesh[name] = mesh[name] || [null, null]; jobs.push({ name, lod, fn: () => { mesh[name][lod] = R(fn().data()); } }); };
    for (const k in KINDS) { const o = KINDS[k], f = o.f ? 1 : 0; job(k, 1, () => { const b = new Skin(); for (const g of clothes(o)) b.add(sculpt([g], .036), (g.body ? wb : wf)[f]); b.add(hands(1), hand, null, f ? fem : null).add(shoes(1), foot).add(heads(f, 1), nk); for (const s of [1, -1]) b.blob(s * .031, 1.683, .082, .013, .0085, .008, RG.dark, B.head, 6, 4); return b; }); job(k, 0, () => { const b = new Skin(); for (const g of clothes(o)) b.add(sculpt([g], .0185), (g.body ? wb : wf)[f]); return b.add(hands(0), hand, null, f ? fem : null).add(shoes(0), foot); }); }
    for (const f of [0, 1]) { mesh['head' + f] = [null, null]; job('head' + f, 0, () => { const s = new Skin().add(heads(f, 0), nk); face(s, f); return s; }); }
    for (const k in HAIR) { const w = k === 'long' || k === 'braids' || k === 'pony' ? p => { const q = smooth(1.60, 1.42, p[1]) * .5; return [B.head, B.chest, 1 - q]; } : hdw; job('hair:' + k, 1, () => new Skin().add(sculpt(HAIR[k](), .024), w)); job('hair:' + k, 0, () => new Skin().add(sculpt(HAIR[k](), .0108), w)); }
    for (const f of [0, 1]) for (const s of [1, -1]) for (const q of [1, 0]) job('fist' + (s > 0 ? 'L' : 'R') + f, q, () => { const o = s > 0 ? 0 : 3; return new Skin().add(once('fist' + s + q, () => sculpt(FIST(s), q ? .018 : .0082)), () => [B.handL + o, B.foreL + o, 1], null, f ? fem : null); });
    for (const k in BEARDS) job('beard:' + k, 0, () => new Skin().add(sculpt(BEARDS[k](), .0085), hdw));
    for (const [q, lod] of [[2.3, 1], [1, 0]]) { const g = gear(q); for (const k in g) { if (lod && ['shades', 'watch', 'buds', 'phone', 'chain'].includes(k)) { mesh[k] = mesh[k] || [null, null]; continue; } job(k, lod, g[k]); } }
    job('dog', 1, () => dogMesh(.034)); job('dog', 0, () => dogMesh(.0165));
  }
  /* do the jobs whose names are listed first, or as many as fit in the time given (ms) */
  function work(ms, first = null) { const t = performance.now(); if (first) for (const [n, l] of first) { const i = jobs.findIndex(q => q.name === n && q.lod === l); if (i >= 0) jobs.splice(i, 1)[0].fn(); } while (jobs.length && performance.now() - t < ms) jobs.shift().fn(); return jobs.length; }
  const addHeld = (name, mb) => { const m = G.R.skinMesh(holdable(mb).data()); mesh['hold:' + name] = [m, m]; };

  /* ---------- posing: bone frames in the world ---------- */
  const W = new Float32Array(NB * 12), M = new Float32Array(9), rows = new Float32Array(MAXROWS * ROW * 4);
  const rx = a => { const c = Math.cos(a), s = Math.sin(a); M[0] = 1; M[1] = 0; M[2] = 0; M[3] = 0; M[4] = c; M[5] = s; M[6] = 0; M[7] = -s; M[8] = c; };
  /* turn: yaw (y), then pitch (x), then roll (z) as one 3x3 (columns) */
  function yxz(y, x, z) { const cy = Math.cos(y), sy = Math.sin(y), cx = Math.cos(x), sx = Math.sin(x), cz = Math.cos(z), sz = Math.sin(z);
    M[0] = cy * cz + sy * sx * sz; M[1] = cx * sz; M[2] = -sy * cz + cy * sx * sz; M[3] = -cy * sz + sy * sx * cz; M[4] = cx * cz; M[5] = sy * sz + cy * sx * cz; M[6] = sy * cx; M[7] = -sx; M[8] = cy * cx; }
  /* pitch forward (x), out sideways (z), then twist (y): how shoulders and hips turn */
  function xzy(x, z, y) { const cy = Math.cos(y), sy = Math.sin(y), cx = Math.cos(x), sx = Math.sin(x), cz = Math.cos(z), sz = Math.sin(z);
    const a0 = cz, a1 = cx * sz, a2 = sx * sz, b0 = -sz, b1 = cx * cz, b2 = sx * cz, c0 = 0, c1 = -sx, c2 = cx;
    M[0] = a0 * cy - c0 * sy; M[1] = a1 * cy - c1 * sy; M[2] = a2 * cy - c2 * sy; M[3] = b0; M[4] = b1; M[5] = b2; M[6] = a0 * sy + c0 * cy; M[7] = a1 * sy + c1 * cy; M[8] = a2 * sy + c2 * cy; }
  function child(b, p, x, y, z) {
    const q = p * 12, o = b * 12, a0 = W[q], a1 = W[q + 1], a2 = W[q + 2], b0 = W[q + 3], b1 = W[q + 4], b2 = W[q + 5], c0 = W[q + 6], c1 = W[q + 7], c2 = W[q + 8];
    for (let k = 0; k < 3; k++) { const u = M[k * 3], v = M[k * 3 + 1], w = M[k * 3 + 2]; W[o + k * 3] = a0 * u + b0 * v + c0 * w; W[o + k * 3 + 1] = a1 * u + b1 * v + c1 * w; W[o + k * 3 + 2] = a2 * u + b2 * v + c2 * w; }
    W[o + 9] = a0 * x + b0 * y + c0 * z + W[q + 9]; W[o + 10] = a1 * x + b1 * y + c1 * z + W[q + 10]; W[o + 11] = a2 * x + b2 * y + c2 * z + W[q + 11];
  }
  const tmp = [0, 0, 0];
  const point = (b, x, y, z, out = tmp) => { const o = b * 12; out[0] = W[o] * x + W[o + 3] * y + W[o + 6] * z + W[o + 9]; out[1] = W[o + 1] * x + W[o + 4] * y + W[o + 7] * z + W[o + 10]; out[2] = W[o + 2] * x + W[o + 5] * y + W[o + 8] * z + W[o + 11]; return out; };
  /* bend a two-part limb so its end reaches a world point. bend = +1 knees, -1 elbows; (hx,hy,hz) is where the joint should point */
  function reach(bu, bl, p, jx, jy, jz, tx, ty, tz, l1, l2, hx, hy, hz, bend, s) {
    const j = point(p, jx, jy, jz, [0, 0, 0]); l1 *= s; l2 *= s;
    let dx = tx - j[0], dy = ty - j[1], dz = tz - j[2], d = Math.hypot(dx, dy, dz) || 1e-5; const mx = (l1 + l2) * .999; const dd = clamp(d, Math.abs(l1 - l2) + .02, mx); dx /= d; dy /= d; dz /= d; d = dd;
    const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
    let k = hx * dx + hy * dy + hz * dz, px = hx - dx * k, py = hy - dy * k, pz = hz - dz * k, pl = Math.hypot(px, py, pz) || 1e-5; px /= pl; py /= pl; pz /= pl;
    const ux = dx * ca + px * sa, uy = dy * ca + py * sa, uz = dz * ca + pz * sa, ex = j[0] + ux * l1, ey = j[1] + uy * l1, ez = j[2] + uz * l1;
    let wx = j[0] + dx * d - ex, wy = j[1] + dy * d - ey, wz = j[2] + dz * d - ez; const wl = Math.hypot(wx, wy, wz) || 1e-5; wx /= wl; wy /= wl; wz /= wl;
    // hinge axis: the way the joint folds
    let ax = (py * dz - pz * dy) * bend, ay = (pz * dx - px * dz) * bend, az = (px * dy - py * dx) * bend; const al = Math.hypot(ax, ay, az) || 1e-5; ax /= al; ay /= al; az /= al;
    const put = (b, vx, vy, vz, ox, oy, oz) => { const o = b * 12, yx = -vx, yy = -vy, yz = -vz; W[o] = ax * s; W[o + 1] = ay * s; W[o + 2] = az * s; W[o + 3] = yx * s; W[o + 4] = yy * s; W[o + 5] = yz * s; W[o + 6] = (ay * yz - az * yy) * s; W[o + 7] = (az * yx - ax * yz) * s; W[o + 8] = (ax * yy - ay * yx) * s; W[o + 9] = ox; W[o + 10] = oy; W[o + 11] = oz; };
    put(bu, ux, uy, uz, j[0], j[1], j[2]); put(bl, wx, wy, wz, ex, ey, ez);
  }
  /* write one bone's skin matrix as three rows */
  function emit(o, b, jx, jy, jz, ang, g) {
    const q = b * 12; let x0 = W[q] * g, x1 = W[q + 1] * g, x2 = W[q + 2] * g, y0 = W[q + 3], y1 = W[q + 4], y2 = W[q + 5]; const z0 = W[q + 6] * g, z1 = W[q + 7] * g, z2 = W[q + 8] * g;
    if (ang) { const c = Math.cos(ang), s = Math.sin(ang), a0 = x0 * c - y0 * s, a1 = x1 * c - y1 * s, a2 = x2 * c - y2 * s; y0 = x0 * s + y0 * c; y1 = x1 * s + y1 * c; y2 = x2 * s + y2 * c; x0 = a0; x1 = a1; x2 = a2; }
    o += b * 12; rows[o] = x0; rows[o + 1] = y0; rows[o + 2] = z0; rows[o + 3] = W[q + 9] - x0 * jx - y0 * jy - z0 * jz; rows[o + 4] = x1; rows[o + 5] = y1; rows[o + 6] = z1; rows[o + 7] = W[q + 10] - x1 * jx - y1 * jy - z1 * jz; rows[o + 8] = x2; rows[o + 9] = y2; rows[o + 10] = z2; rows[o + 11] = W[q + 11] - x2 * jx - y2 * jy - z2 * jz;
  }
  /* solve a pose into row r. Angles: arms and legs swing forward when negative, knees bend with +, elbows with -.
     pose.ik = { handL, handR, footL, footR } are world points the limbs must reach; gripL, gripR = { c, a, i } close a
     hand around a bar at c, fingers pointing along a and palm facing i. chL, chR are wrist points on the chest. */
  function solve(r, f, pose, x, y, z, h, scale, girth) {
    const J = REST[f], P = pose, s = scale;
    if (P.M) { const m = P.M; W[0] = m[0] * s; W[1] = m[1] * s; W[2] = m[2] * s; W[3] = m[4] * s; W[4] = m[5] * s; W[5] = m[6] * s; W[6] = m[8] * s; W[7] = m[9] * s; W[8] = m[10] * s; W[9] = m[12]; W[10] = m[13]; W[11] = m[14]; }
    else { const c = Math.cos(h) * s, q = Math.sin(h) * s; W[0] = c; W[1] = 0; W[2] = -q; W[3] = 0; W[4] = s; W[5] = 0; W[6] = q; W[7] = 0; W[8] = c; W[9] = x; W[10] = y; W[11] = z; }
    // the whole body tipping over (falling) or rolling
    const dn = P.down || 0, rl = P.roll || 0;
    if (dn || rl) { yxz(0, -PI / 2 * dn, rl); child(0, 0, 0, dn * .13, 0); }
    // pelvis: up and down, side to side, turned and tilted
    yxz(P.hipYaw || 0, (P.hipPitch || 0) + (P.lean || 0) * .45, P.hipRoll || 0); child(0, 0, P.swayX || 0, .955 + (P.drop || 0), P.swayZ || 0);
    // pelvis frame sits at y .955; joints below are relative to it
    const hy = J.hy - .955, L = P.lean || 0, tw = P.twist || 0;
    yxz(tw * .4 - (P.hipYaw || 0) * .6, L * .25 + (P.bend || 0) * .5, (P.side || 0) * .5 - (P.hipRoll || 0) * .6); child(1, 0, 0, .085, 0);
    yxz(tw * .6, L * .30 + (P.bend || 0) * .5 + (P.breath || 0), (P.side || 0) * .5); child(2, 1, 0, .15, 0);
    yxz((P.headYaw || 0) - tw * .55, (P.headPitch || 0) - L * .75 - (P.bend || 0) * .55, (P.headRoll || 0) - (P.side || 0) * .5); child(3, 2, 0, .303, -.014);
    const ik = P.ik, cy = J.sy - 1.19;
    for (const sd of [1, -1]) {
      const lf = sd > 0, ua = lf ? 4 : 7, gr = ik && (lf ? ik.gripL : ik.gripR); let t = ik && (lf ? ik.handL : ik.handR);
      const lc = lf ? P.chL : P.chR; if (lc) t = point(2, lc[0], lc[1] - 1.19, lc[2], [0, 0, 0]);
      if (gr) { const c = gr.c, a = gr.a, i = gr.i, u = FA0 * s, v = FI0 * s; t = [c[0] - a[0] * u - i[0] * v, c[1] - a[1] * u - i[1] * v, c[2] - a[2] * u - i[2] * v]; }
      if (t) { const e = ik && (lf ? ik.elbowL : ik.elbowR), c = W, ef = P.elF == null ? .35 : -P.elF, hx = e ? e[0] : c[24] * sd * .55 - c[27] * .8 - c[30] * ef, hhy = e ? e[1] : c[25] * sd * .55 - c[28] * .8 - c[31] * ef, hz = e ? e[2] : c[26] * sd * .55 - c[29] * .8 - c[32] * ef; reach(ua, ua + 1, 2, sd * J.sx, cy, J.sz, t[0], t[1], t[2], UA, FA, hx, hhy, hz, -1, s); }
      else { xzy((lf ? P.armL : P.armR) || 0, sd * .09 + ((lf ? P.armLz : -(P.armRz || 0)) || 0), (lf ? P.armLt : -(P.armRt || 0)) || 0); child(ua, 2, sd * J.sx, cy, J.sz); rx((lf ? P.elbowL : P.elbowR) || -.12); child(ua + 1, ua, 0, -UA, 0); }
      const w = lf ? P.wristL : P.wristR; xzy((w || 0), 0, t && ik ? (lf ? ik.twistL || 0 : ik.twistR || 0) : 0); child(ua + 2, ua + 1, 0, -FA, 0);
      if (gr) { const o = (ua + 2) * 12, a = gr.a, i = gr.i, k = lf ? 1 : -1, zx = (i[1] * a[2] - i[2] * a[1]) * k, zy = (i[2] * a[0] - i[0] * a[2]) * k, zz = (i[0] * a[1] - i[1] * a[0]) * k; for (let q = 0; q < 3; q++) { W[o + q] = -i[q] * k * s; W[o + 3 + q] = -a[q] * s; } W[o + 6] = zx * s; W[o + 7] = zy * s; W[o + 8] = zz * s; }
      const th = lf ? 10 : 13, ft = ik && (lf ? ik.footL : ik.footR);
      if (ft) { const k = lf ? ik.kneeL : ik.kneeR, hx = k ? k[0] : W[6] + W[0] * sd * .12, hhy = k ? k[1] : W[7] + W[1] * sd * .12, hz = k ? k[2] : W[8] + W[2] * sd * .12; reach(th, th + 1, 0, sd * J.hx, hy, J.hz, ft[0], ft[1], ft[2], TH, SHN, hx, hhy, hz, 1, s); }
      else { xzy((lf ? P.legL : P.legR) || 0, sd * .012 + ((lf ? P.hipL : -(P.hipR || 0)) || 0), 0); child(th, 0, sd * J.hx, hy, J.hz); rx((lf ? P.kneeL : P.kneeR) || .04); child(th + 1, th, 0, -TH, 0); }
      // feet: either follow the shin or hold a world direction
      const fd = ik && (lf ? ik.toeL : ik.toeR);
      if (fd) { const o = (th + 2) * 12, sh = (th + 1) * 12, ex = W[sh + 9] - W[sh + 3] * SHN, ey = W[sh + 10] - W[sh + 4] * SHN, ez = W[sh + 11] - W[sh + 5] * SHN; const zx = fd[0], zy = fd[1], zz = fd[2], U = ik.up || UP; let xx = U[1] * zz - U[2] * zy, xy = U[2] * zx - U[0] * zz, xz = U[0] * zy - U[1] * zx; const l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l; W[o] = xx * s; W[o + 1] = xy * s; W[o + 2] = xz * s; W[o + 3] = (zy * xz - zz * xy) * s; W[o + 4] = (zz * xx - zx * xz) * s; W[o + 5] = (zx * xy - zy * xx) * s; W[o + 6] = zx * s; W[o + 7] = zy * s; W[o + 8] = zz * s; W[o + 9] = ex; W[o + 10] = ey; W[o + 11] = ez; }
      else { rx((lf ? P.footL : P.footR) || 0); child(th + 2, th + 1, 0, -SHN, 0); }
    }
    const o = r * ROW * 4, g = girth, ga = 1 + (g - 1) * .55;
    emit(o, 0, 0, .955, 0, 0, g); emit(o, 1, 0, 1.04, 0, 0, g); emit(o, 2, 0, 1.19, 0, 0, 1 + (g - 1) * .7); emit(o, 3, 0, 1.51, -.018, 0, 1);
    for (const sd of [1, -1]) { const u = sd > 0 ? 4 : 7, t = sd > 0 ? 10 : 13;
      emit(o, u, sd * J.sx, J.sy, J.sz, sd * ANG, ga); emit(o, u + 1, sd * J.elbow[0], J.elbow[1], J.sz, sd * ANG, ga); emit(o, u + 2, sd * J.wrist[0], J.wrist[1], J.sz, sd * ANG, 1);
      emit(o, t, sd * J.hx, J.hy, J.hz, 0, ga); emit(o, t + 1, sd * J.hx, J.ky, J.hz, 0, ga); emit(o, t + 2, sd * J.hx, J.ay, J.hz, 0, 1); }
  }
  const UP = [0, 1, 0];

  /* ---------- the crowd: everyone drawn this frame ---------- */
  let n = 0; const use = {}, list = { main: {}, shadow: {} };
  const eye = [0, 0, 0]; let nearD = 13;
  function begin(e, q) { n = 0; eye[0] = e[0]; eye[1] = e[1]; eye[2] = e[2]; nearD = q === 0 ? 6 : q === 1 ? 11 : 15; for (const k in list.main) list.main[k].length = 0; for (const k in list.shadow) list.shadow[k].length = 0; }
  function color(o, k, c, m = 0) { o += (48 + k) * 4; rows[o] = c[0]; rows[o + 1] = c[1]; rows[o + 2] = c[2]; rows[o + 3] = m; }
  const put = (name, lod, r, sh) => { let m = mesh[name]; if (!m) return; if (!m[lod]) { if (lod === 0 && m[1]) lod = 1; else if (KINDS[name] && !m[0]) { name = 'teeM'; m = mesh.teeM; lod = m[lod] ? lod : 1; if (!m[lod]) return; } else return; } const k = name + '|' + lod; (list.main[k] = list.main[k] || []).push(r); if (sh) { const b = m[1] || m[0], kk = name + '|' + (m[1] ? 1 : 0); (list.shadow[kk] = list.shadow[kk] || []).push(r); } };
  const WHITE = [1, 1, 1], GREY = [.05, .05, .055], TX = [0, 0, 0], NONE = [0, 0, 0];
  /* add one person. look = colours and what they wear */
  function person(look, pose, x, y, z, h, shadow = true) {
    if (n >= MAXROWS) return -1;
    const r = n++, f = look.f ? 1 : 0, d = Math.hypot(x - eye[0], y - eye[1], z - eye[2]), lod = d < nearD || look.hi ? 0 : 1, o = r * ROW * 4;
    solve(r, f, pose, x, y, z, h, look.size || 1, look.girth || 1);
    color(o, 0, look.skin); color(o, 1, look.shirt); color(o, 2, look.pants); color(o, 3, look.shoes); color(o, 4, look.sole || WHITE); color(o, 5, look.hair); color(o, 6, look.cap || look.acc || GREY); color(o, 7, look.acc2 || GREY);
    const hatOn = !!(look.hat || look.cap), bd = look.body || (f ? 'teeF' : 'teeM'), kd = KINDS[bd]; TX[0] = (look.face == null ? (f ? 4 : 0) : look.face) + (look.beard === 'full' ? 16 : look.beard ? 8 : 0) + (!hatOn && (look.style === 'fade' || look.style === 'waves' || look.style === 'hightop' || look.style === 'curls') || hatOn ? 32 : 0); TX[1] = look.print || 0; TX[2] = look.printB || 0; color(o, 8, TX, look.seed || 0); TX[0] = TOPC[kd.top]; TX[1] = LEGC[kd.legs] + (look.stripe ? 8 : 0); const ik = pose.ik, fl = (pose.fistL || pose.fists || (ik && ik.gripL)) && mesh['fistL' + f] && mesh['fistL' + f][1], fr = (pose.fistR || pose.fists || pose.weapon || (ik && ik.gripR)) && mesh['fistR' + f] && mesh['fistR' + f][1]; TX[2] = (fl ? 1 : 0) + (fr ? 2 : 0); color(o, 9, TX);
    const nearOk = lod === 0 && mesh[bd] && mesh[bd][0] && mesh['head' + f][0]; put(bd, nearOk ? 0 : 1, r, shadow); if (nearOk) put('head' + f, 0, r, false);
    const hat = look.hat || (look.cap ? 'cap' : null);
    if (hat) { put(hat, lod, r, shadow); if (look.style === 'locs' || look.style === 'braids' || look.style === 'long' || look.style === 'pony') put('hair:' + look.style, lod, r, false); else if (hat !== 'hood') put('hair:fade', lod, r, false); }
    else if (look.style !== 'bald') put('hair:' + (look.style || 'fade'), lod, r, shadow);
    if (look.beard === 'full' && look.bushy) put('beard:full', lod, r, false);
    if (look.bag === true) put('bag', lod, r, shadow); else if (look.bag) put(look.bag, lod, r, shadow);
    if (look.gear) for (const k of look.gear) put(k, lod, r, false);
    if (fl) put('fistL' + f, lod, r, false); if (fr) put('fistR' + f, lod, r, false);
    if (pose.weapon) put('hold:' + pose.weapon, lod, r, false);
    if (pose.phone) put('phone', lod, r, false);
    return r;
  }
  function dog(d, mul, x, y, z, h, ph, run, collar) {
    if (n >= MAXROWS) return;
    const r = n++, o = r * ROW * 4, s = d.size, c = Math.cos(h) * s, q = Math.sin(h) * s, a = run ? .75 : .38, dist = Math.hypot(x - eye[0], z - eye[2]);
    W[0] = c; W[1] = 0; W[2] = -q; W[3] = 0; W[4] = s; W[5] = 0; W[6] = q; W[7] = 0; W[8] = c; W[9] = x; W[10] = y; W[11] = z;
    const go = ph !== null, S = go ? Math.sin(ph) : 0, C = go ? Math.cos(ph) : 0;
    for (let k = 0; k < 12; k++) W[8 * 12 + k] = W[k];
    rx(run ? S * .10 : 0); child(0, 8, 0, DOGJ[0][1] + (run ? Math.abs(C) * .06 : 0), 0);
    yxz(d.look || 0, (d.bark > 0 && d.bark > d.barkTop - .25 ? -.35 : 0) - (run ? S * .1 : 0), 0); child(1, 0, 0, DOGJ[1][1] - DOGJ[0][1], DOGJ[1][2]);
    yxz(Math.sin(G.simT * 13) * (run ? .2 : .5), 0, 0); child(2, 0, 0, DOGJ[2][1] - DOGJ[0][1], DOGJ[2][2]);
    const L = run ? [S * a, Math.sin(ph + .5) * a, -S * a, -Math.sin(ph + .5) * a] : [S * a, -S * a, -S * a, S * a];
    for (let k = 0; k < 4; k++) { rx(go ? L[k] : 0); child(3 + k, 0, DOGJ[3 + k][0], DOGJ[3 + k][1] - DOGJ[0][1], DOGJ[3 + k][2]); }
    for (let k = 0; k < 7; k++) emit(o, k, ...DOGJ[k], 0, 1);
    color(o, 1, mul, 32); color(o, 7, collar || [.5, .03, .03]); color(o, 0, mul); color(o, 8, NONE); color(o, 9, NONE); put('dog', dist < 14 ? 0 : 1, r, true);
  }
  return { work, get pending() { return jobs.length; }, B, RG, KINDS, HAIR: Object.keys(HAIR), BEARDS: Object.keys(BEARDS), init, addHeld, begin, person, dog, mesh, list, rows, ROW, MAXROWS, point: (r, b) => { const o = r * ROW * 4 + b * 12; return o; }, bone: (b, x, y, z) => point(b, x, y, z, [0, 0, 0]), get count() { return n; }, UA, FA, TH, SHN, sculpt, group, cap, ell, rbox, cut, Skin };
})();
