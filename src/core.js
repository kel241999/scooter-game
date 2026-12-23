/* core: shared helpers, 4x4 matrices and the mesh builder. Everything hangs off window.G. */
'use strict';
const G = window.G = {};
G.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
G.lerp = (a, b, t) => a + (b - a) * t;
G.smooth = (a, b, x) => { const t = G.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
G.rng = function (seed) {
  let a = seed >>> 0;
  return function () {
    a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
};
G.pick = (r, arr) => arr[Math.floor(r() * arr.length)];
/* sRGB hex to linear rgb, optional brightness k */
G.col = (hex, k = 1) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => Math.pow(c / 255, 2.2) * k); };
G.mixc = (a, b, t) => [G.lerp(a[0], b[0], t), G.lerp(a[1], b[1], t), G.lerp(a[2], b[2], t)];
G.jit = (r, c, amt = .12) => { const k = 1 + (r() - .5) * amt; return [c[0] * k, c[1] * k, c[2] * k]; };
G.angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

/* column-major 4x4 matrices. Ry(h) maps local +z to (sin h, 0, cos h). */
const M4 = G.M4 = {
  I() { const o = new Float32Array(16); o[0] = o[5] = o[10] = o[15] = 1; return o; },
  mul(a, b) {
    const o = new Float32Array(16), a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3], a4 = a[4], a5 = a[5], a6 = a[6], a7 = a[7], a8 = a[8], a9 = a[9], a10 = a[10], a11 = a[11], a12 = a[12], a13 = a[13], a14 = a[14], a15 = a[15];
    for (let c = 0; c < 16; c += 4) { const x = b[c], y = b[c + 1], z = b[c + 2], w = b[c + 3]; o[c] = a0 * x + a4 * y + a8 * z + a12 * w; o[c + 1] = a1 * x + a5 * y + a9 * z + a13 * w; o[c + 2] = a2 * x + a6 * y + a10 * z + a14 * w; o[c + 3] = a3 * x + a7 * y + a11 * z + a15 * w; }
    return o;
  },
  persp(fy, asp, n, f) { const t = 1 / Math.tan(fy / 2), o = new Float32Array(16); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; },
  ortho(l, r, b, t, n, f) { const o = M4.I(); o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n); o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); return o; },
  look(e, c, u) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    let xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx; l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    const o = new Float32Array(16); o[0] = xx; o[1] = yx; o[2] = zx; o[4] = xy; o[5] = yy; o[6] = zy; o[8] = xz; o[9] = yz; o[10] = zz;
    o[12] = -(xx * e[0] + xy * e[1] + xz * e[2]); o[13] = -(yx * e[0] + yy * e[1] + yz * e[2]); o[14] = -(zx * e[0] + zy * e[1] + zz * e[2]); o[15] = 1; return o;
  },
  T(x, y, z) { const o = M4.I(); o[12] = x; o[13] = y; o[14] = z; return o; },
  Ry(a) { const c = Math.cos(a), s = Math.sin(a), o = new Float32Array(16); o[0] = o[10] = c; o[2] = -s; o[8] = s; o[5] = o[15] = 1; return o; },
  Rx(a) { const c = Math.cos(a), s = Math.sin(a), o = new Float32Array(16); o[5] = o[10] = c; o[6] = s; o[9] = -s; o[0] = o[15] = 1; return o; },
  Rz(a) { const c = Math.cos(a), s = Math.sin(a), o = new Float32Array(16); o[0] = o[5] = c; o[1] = s; o[4] = -s; o[10] = o[15] = 1; return o; },
  /* translate, then yaw, pitch, roll: T Ry Rx Rz worked out by hand. It runs hundreds of times a frame and used to leave up to seven matrices behind each time */
  trs(x, y, z, ry = 0, rx = 0, rz = 0) {
    const o = new Float32Array(16), c = Math.cos(ry), s = Math.sin(ry); o[12] = x; o[13] = y; o[14] = z; o[15] = 1;
    if (!rx && !rz) { o[0] = o[10] = c; o[2] = -s; o[8] = s; o[5] = 1; return o; }
    const cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz), a = s * sx, b = c * sx;
    o[0] = c * cz + a * sz; o[1] = cx * sz; o[2] = b * sz - s * cz; o[4] = a * cz - c * sz; o[5] = cx * cz; o[6] = s * sz + b * cz; o[8] = s * cx; o[9] = -sx; o[10] = c * cx; return o;
  },
  inv(a) {
    const o = new Float32Array(16);
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7],
      a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11,
      b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30,
      b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let d = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06; if (!d) return M4.I(); d = 1 / d;
    o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * d; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * d;
    o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * d; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * d;
    o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * d; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * d;
    o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * d; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * d;
    o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * d; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * d;
    o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * d; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * d;
    o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * d; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * d;
    o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * d; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * d;
    return o;
  },
  xf(m, p) { const x = p[0], y = p[1], z = p[2], w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w, w]; }
};

/* Mesh builder. 32 bytes per vertex: position 3 floats, uv 2 floats (metres divided by the material's tile size),
   normal + baked occlusion (4 bytes), colour (square-root encoded) + glow (4 bytes), material + 3 parameters (4 bytes).
   Material picks a texture layer and a way of shading (see G.MATS in tex.js). xform() nests transforms.
   Glow: 0 none .. 1 full; parameter 3 = 1 keeps it on by day (signals, open signs), 0 = street lighting that comes on at dusk. */
G.MAT = {}; G.TILE = [];
G.MB = class {
  constructor(n = 2048) {
    this.cap = n; this.alloc(n); this.nv = 0; this.idx = new Uint32Array(n * 2); this.ni = 0;
    this.mat = 0; this.M = null; this.ao = 1; this.p1 = 0; this.p2 = 0; this.p3 = 0; this.uvo = [0, 0]; this.uvs = 1;
    this.bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  }
  alloc(n) { const o = this.buf; this.buf = new ArrayBuffer(n * 32); this.f = new Float32Array(this.buf); this.b = new Uint8Array(this.buf); this.i8 = new Int8Array(this.buf); if (o) this.b.set(new Uint8Array(o)); this.cap = n; }
  get count() { return this.nv; }
  /* add one vertex, returns its index. uv in metres (local), or worked out from the dominant axis */
  vert(p, n, c, e = 0, u = null, v = 0, ao = this.ao) {
    let x = p[0], y = p[1], z = p[2], nx = n[0], ny = n[1], nz = n[2];
    if (u === null) { const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz); if (ay > ax * 1.01 && ay > az * 1.01) { u = x; v = z; } else if (ax > az) { u = z; v = y; } else { u = x; v = y; } }
    const M = this.M;
    if (M) { const a = M[0] * x + M[4] * y + M[8] * z + M[12], b = M[1] * x + M[5] * y + M[9] * z + M[13], d = M[2] * x + M[6] * y + M[10] * z + M[14]; x = a; y = b; z = d;
      const q = M[0] * nx + M[4] * ny + M[8] * nz, r = M[1] * nx + M[5] * ny + M[9] * nz, s = M[2] * nx + M[6] * ny + M[10] * nz; nx = q; ny = r; nz = s; }
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    if (this.nv >= this.cap) this.alloc(this.cap * 2);
    const k = this.nv * 8, h = this.nv * 32, f = this.f, B = this.b, bb = this.bb, t = this.uvs / (G.TILE[this.mat] || 1);
    f[k] = x; f[k + 1] = y; f[k + 2] = z; f[k + 3] = (u + this.uvo[0]) * t; f[k + 4] = (v + this.uvo[1]) * t;
    // paint mirrors its surroundings, so its normals must be finer than 8 bits: the rest goes into uv and glow, which paint does not use
    if (this.mat === G.MAT.paint) { const r = c => c / l - Math.round(c / l * 127) / 127; f[k + 3] = r(nx); f[k + 4] = r(ny); e = r(nz) * 100 + .5; }
    this.i8[h + 20] = Math.round(nx / l * 127); this.i8[h + 21] = Math.round(ny / l * 127); this.i8[h + 22] = Math.round(nz / l * 127); B[h + 23] = ao >= 1 ? 255 : ao * 255;
    B[h + 24] = c[0] >= 1 ? 255 : Math.sqrt(c[0]) * 255 + .5; B[h + 25] = c[1] >= 1 ? 255 : Math.sqrt(c[1]) * 255 + .5; B[h + 26] = c[2] >= 1 ? 255 : Math.sqrt(c[2]) * 255 + .5; B[h + 27] = e >= 1 ? 255 : e * 255;
    B[h + 28] = this.mat; B[h + 29] = this.p1; B[h + 30] = this.p2; B[h + 31] = this.p3;
    if (x < bb[0]) bb[0] = x; if (y < bb[1]) bb[1] = y; if (z < bb[2]) bb[2] = z; if (x > bb[3]) bb[3] = x; if (y > bb[4]) bb[4] = y; if (z > bb[5]) bb[5] = z;
    return this.nv++;
  }
  face(a, b, c) { if (this.ni + 3 > this.idx.length) { const g = new Uint32Array(this.idx.length * 2); g.set(this.idx); this.idx = g; } const I = this.idx; I[this.ni] = a; I[this.ni + 1] = b; I[this.ni + 2] = c; this.ni += 3; }
  /* face wound so that it is seen from the side its normal points to */
  faceN(a, b, c) {
    const f = this.f, A = a * 8, B = b * 8, C = c * 8, ux = f[B] - f[A], uy = f[B + 1] - f[A + 1], uz = f[B + 2] - f[A + 2], vx = f[C] - f[A], vy = f[C + 1] - f[A + 1], vz = f[C + 2] - f[A + 2];
    const n = this.i8, s = (i, k) => n[a * 32 + 20 + k] + n[b * 32 + 20 + k] + n[c * 32 + 20 + k];
    const d = (uy * vz - uz * vy) * s(0, 0) + (uz * vx - ux * vz) * s(0, 1) + (ux * vy - uy * vx) * s(0, 2);
    if (d < 0) this.face(a, c, b); else this.face(a, b, c);
  }
  data() { return { buf: this.buf.slice(0, this.nv * 32), idx: this.idx.slice(0, this.ni), bb: this.bb.slice() }; }
  /* append another builder's geometry (already baked, no transform) */
  add(o) { const base = this.nv; while (this.nv + o.nv > this.cap) this.alloc(this.cap * 2); this.b.set(new Uint8Array(o.buf, 0, o.nv * 32), this.nv * 32); this.nv += o.nv; for (let i = 0; i < o.ni; i += 3) this.face(o.idx[i] + base, o.idx[i + 1] + base, o.idx[i + 2] + base); for (let k = 0; k < 3; k++) { this.bb[k] = Math.min(this.bb[k], o.bb[k]); this.bb[k + 3] = Math.max(this.bb[k + 3], o.bb[k + 3]); } }
  /* a straight bar from a to b with a w x h cross-section (wires, gun barrels, rails) */
  bar(a, b, w, h, c, e = 0) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); if (L < 1e-6) return;
    const z = d.map(v => v / L), up = Math.abs(z[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
    let x = [up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]]; const lx = Math.hypot(...x); x = x.map(v => v / lx);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    const m = new Float32Array([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, a[0], a[1], a[2], 1]);
    this.xform(m, () => this.box(0, -h / 2, L / 2, w, h, L, c, e, 0, true));
  }
  /* round bar between two points: r0 at a, r1 at b */
  rod(a, b, r0, c, seg = 8, r1 = r0, e = 0, caps = false) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); if (L < 1e-6) return;
    const y = d.map(v => v / L), up = Math.abs(y[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
    let x = [up[1] * y[2] - up[2] * y[1], up[2] * y[0] - up[0] * y[2], up[0] * y[1] - up[1] * y[0]]; const lx = Math.hypot(...x); x = x.map(v => v / lx);
    const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    const A = [], B = [], per = Math.PI * 2 * Math.max(r0, r1);
    for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t), n = [x[0] * ct + z[0] * st, x[1] * ct + z[1] * st, x[2] * ct + z[2] * st];
      A.push(this.vert([a[0] + n[0] * r0, a[1] + n[1] * r0, a[2] + n[2] * r0], n, c, e, i / seg * per, 0)); B.push(this.vert([b[0] + n[0] * r1, b[1] + n[1] * r1, b[2] + n[2] * r1], n, c, e, i / seg * per, L)); }
    for (let i = 0; i < seg; i++) { this.faceN(A[i], A[i + 1], B[i + 1]); this.faceN(A[i], B[i + 1], B[i]); }
    if (caps) for (const [p, r, s] of [[a, r0, -1], [b, r1, 1]]) { const n = y.map(v => v * s), c0 = this.vert(p, n, c, e); let pr = null; for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, ct = Math.cos(t) * r, st = Math.sin(t) * r, q = this.vert([p[0] + x[0] * ct + z[0] * st, p[1] + x[1] * ct + z[1] * st, p[2] + x[2] * ct + z[2] * st], n, c, e); if (pr !== null) this.faceN(c0, pr, q); pr = q; } }
  }
  /* rounded tube through points */
  tube(pts, r, c, seg = 6, e = 0) {
    const R = i => typeof r === 'function' ? r(i / (pts.length - 1)) : r; let prev = null, ref = [0, 1, 0], len = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const L = Math.hypot(...d) || 1; d = d.map(v => v / L);
      if (Math.abs(d[0] * ref[0] + d[1] * ref[1] + d[2] * ref[2]) > .95) ref = Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
      let x = [ref[1] * d[2] - ref[2] * d[1], ref[2] * d[0] - ref[0] * d[2], ref[0] * d[1] - ref[1] * d[0]]; const lx = Math.hypot(...x) || 1; x = x.map(v => v / lx);
      const y = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]]; ref = y; if (i) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
      const ring = [], rr = R(i); for (let k = 0; k <= seg; k++) { const t = k / seg * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t), n = [x[0] * ct + y[0] * st, x[1] * ct + y[1] * st, x[2] * ct + y[2] * st]; ring.push(this.vert([pts[i][0] + n[0] * rr, pts[i][1] + n[1] * rr, pts[i][2] + n[2] * rr], n, c, e, k / seg * 6.283 * rr, len)); }
      if (prev) for (let k = 0; k < seg; k++) { this.faceN(prev[k], prev[k + 1], ring[k + 1]); this.faceN(prev[k], ring[k + 1], ring[k]); }
      prev = ring;
    }
  }
  /* sagging wire between two points */
  wire(a, b, sag, c, t = .03, n = 8) { const P = []; for (let k = 0; k <= n; k++) { const u = k / n; P.push([G.lerp(a[0], b[0], u), G.lerp(a[1], b[1], u) - sag * 4 * u * (1 - u), G.lerp(a[2], b[2], u)]); } this.tube(P, t / 2, c, 3); }
  xform(m, fn) { const o = this.M; this.M = o ? G.M4.mul(o, m) : m; fn(this); this.M = o; return this; }
  at(x, y, z, ry, fn) { return this.xform(G.M4.trs(x, y, z, ry || 0), fn); }
  m(mat, fn) { const o = this.mat; this.mat = mat; fn(this); this.mat = o; return this; }
  tri(p0, p1, p2, n, c, e = 0) { this.faceN(this.vert(p0, n, c, e), this.vert(p1, n, c, e), this.vert(p2, n, c, e)); }
  /* uv: optional [u0, v0, u1, v1] in metres for p0..p2 corners (p0 = u0,v0; p1 = u1,v0; p2 = u1,v1; p3 = u0,v1) */
  quad(p0, p1, p2, p3, n, c, e = 0, uv = null) {
    let a, b, d, f;
    if (uv) { a = this.vert(p0, n, c, e, uv[0], uv[1]); b = this.vert(p1, n, c, e, uv[2], uv[1]); d = this.vert(p2, n, c, e, uv[2], uv[3]); f = this.vert(p3, n, c, e, uv[0], uv[3]); }
    else { a = this.vert(p0, n, c, e); b = this.vert(p1, n, c, e); d = this.vert(p2, n, c, e); f = this.vert(p3, n, c, e); }
    this.faceN(a, b, d); this.faceN(a, d, f);
  }
  /* box: (x, z) centre, y bottom, w along local x, d along local z, turned by ry */
  box(x, y, z, w, h, d, c, e = 0, ry = 0, bot = false, top = true) {
    const cs = Math.cos(ry), sn = Math.sin(ry), W = w / 2, D = d / 2, r = ry !== 0;
    const P = (lx, ly, lz) => [x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs], N = (nx, nz) => [nx * cs + nz * sn, 0, -nx * sn + nz * cs];
    const X = r ? 0 : x, Z = r ? 0 : z;
    if (top) this.quad(P(-W, h, -D), P(W, h, -D), P(W, h, D), P(-W, h, D), [0, 1, 0], c, e, [X - W, Z - D, X + W, Z + D]);
    this.quad(P(-W, 0, D), P(W, 0, D), P(W, h, D), P(-W, h, D), N(0, 1), c, e, [X - W, y, X + W, y + h]);
    this.quad(P(W, 0, -D), P(-W, 0, -D), P(-W, h, -D), P(W, h, -D), N(0, -1), c, e, [X + W, y, X - W, y + h]);
    this.quad(P(W, 0, D), P(W, 0, -D), P(W, h, -D), P(W, h, D), N(1, 0), c, e, [Z + D, y, Z - D, y + h]);
    this.quad(P(-W, 0, -D), P(-W, 0, D), P(-W, h, D), P(-W, h, -D), N(-1, 0), c, e, [Z - D, y, Z + D, y + h]);
    if (bot) this.quad(P(-W, 0, D), P(W, 0, D), P(W, 0, -D), P(-W, 0, -D), [0, -1, 0], c, e, [X - W, Z + D, X + W, Z - D]);
  }
  /* box with softened (bevelled) edges that catch the light */
  bbox(x, y, z, w, h, d, c, b = .02, e = 0, ry = 0) {
    const m = G.M4.trs(x, y + h / 2, z, ry), W = w / 2, H = h / 2, D = d / 2; b = Math.min(b, W * .9, H * .9, D * .9);
    this.xform(m, () => {
      const S = [-1, 1];
      for (const s of S) {
        this.quad([-W + b, -H + b, s * D], [W - b, -H + b, s * D], [W - b, H - b, s * D], [-W + b, H - b, s * D], [0, 0, s], c, e);
        this.quad([s * W, -H + b, -D + b], [s * W, -H + b, D - b], [s * W, H - b, D - b], [s * W, H - b, -D + b], [s, 0, 0], c, e);
        this.quad([-W + b, s * H, -D + b], [W - b, s * H, -D + b], [W - b, s * H, D - b], [-W + b, s * H, D - b], [0, s, 0], c, e);
      }
      for (const s of S) for (const t of S) {
        const E = (a, na, b2, nb) => { const i = this.vert(a[0], na, c, e), j = this.vert(a[1], na, c, e), k = this.vert(b2[1], nb, c, e), l = this.vert(b2[0], nb, c, e); this.faceN(i, j, k); this.faceN(i, k, l); };
        E([[-W + b, s * (H - b), t * D], [W - b, s * (H - b), t * D]], [0, 0, t], [[-W + b, s * H, t * (D - b)], [W - b, s * H, t * (D - b)]], [0, s, 0]);
        E([[s * W, t * (H - b), -D + b], [s * W, t * (H - b), D - b]], [s, 0, 0], [[s * (W - b), t * H, -D + b], [s * (W - b), t * H, D - b]], [0, t, 0]);
        E([[s * W, -H + b, t * (D - b)], [s * W, H - b, t * (D - b)]], [s, 0, 0], [[s * (W - b), -H + b, t * D], [s * (W - b), H - b, t * D]], [0, 0, t]);
        for (const q of S) { const i = this.vert([s * W, t * (H - b), q * (D - b)], [s, 0, 0], c, e), j = this.vert([s * (W - b), t * H, q * (D - b)], [0, t, 0], c, e), k = this.vert([s * (W - b), t * (H - b), q * D], [0, 0, q], c, e); this.faceN(i, j, k); }
      }
    });
  }
  /* gable roof, ridge along local x; ov = how far the roof hangs past the walls is up to the caller */
  gable(x, y, z, w, h, d, c, ry = 0, endC = null, endMat = null) {
    const cs = Math.cos(ry), sn = Math.sin(ry), W = w / 2, D = d / 2, sl = Math.hypot(D, h);
    const P = (lx, ly, lz) => [x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs];
    const N = (nx, ny, nz) => { const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; return [nx * cs + nz * sn, ny, -nx * sn + nz * cs]; };
    this.quad(P(-W, 0, D), P(W, 0, D), P(W, h, 0), P(-W, h, 0), N(0, D, h), c, 0, [-W, 0, W, sl]);
    this.quad(P(W, 0, -D), P(-W, 0, -D), P(-W, h, 0), P(W, h, 0), N(0, D, -h), c, 0, [W, 0, -W, sl]);
    if (endC !== false) { const c2 = endC || c, om = this.mat; if (endMat != null) this.mat = endMat;
      this.tri(P(W, 0, D), P(W, 0, -D), P(W, h, 0), N(1, 0, 0), c2); this.tri(P(-W, 0, -D), P(-W, 0, D), P(-W, h, 0), N(-1, 0, 0), c2); this.mat = om; }
  }
  /* cylinder: axis 'y' rises from y; axis 'x' is centred on (x, y, z) along local x. Smooth sides. */
  cyl(x, y, z, r, len, seg, c, axis = 'y', e = 0, ry = 0, r2 = r) {
    if (axis === 'y') return this.rod([x, y, z], [x, y + len, z], r, c, seg, r2, e, true);
    const cs = Math.cos(ry), sn = Math.sin(ry), L = len / 2; this.rod([x - L * cs, y, z + L * sn], [x + L * cs, y, z - L * sn], r, c, seg, r2, e, true);
  }
  /* smooth surface through rings of points (each ring a closed loop, all the same length) */
  loft(rings, c, e = 0, caps = true) {
    const nr = rings.length, nv = rings[0].length;
    const cen = rings.map(r => { let x = 0, y = 0, z = 0; for (const p of r) { x += p[0]; y += p[1]; z += p[2]; } return [x / nv, y / nv, z / nv]; });
    const col = (i, j) => typeof c === 'function' ? c(i, j) : c, I = []; let len = 0;
    for (let i = 0; i < nr; i++) { const row = []; let per = 0; if (i) len += Math.hypot(cen[i][0] - cen[i - 1][0], cen[i][1] - cen[i - 1][1], cen[i][2] - cen[i - 1][2]);
      for (let j0 = 0; j0 <= nv; j0++) { const j = j0 % nv;
        const a = rings[i][(j + 1) % nv], b = rings[i][(j - 1 + nv) % nv], u = rings[Math.min(i + 1, nr - 1)][j], d = rings[Math.max(i - 1, 0)][j], p = rings[i][j];
        const t1 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], t2 = [u[0] - d[0], u[1] - d[1], u[2] - d[2]];
        let n = [t1[1] * t2[2] - t1[2] * t2[1], t1[2] * t2[0] - t1[0] * t2[2], t1[0] * t2[1] - t1[1] * t2[0]];
        const o = [p[0] - cen[i][0], p[1] - cen[i][1], p[2] - cen[i][2]];
        if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) n = n.map(v => -v);
        if (Math.hypot(...n) < 1e-9) n = o; if (Math.hypot(...n) < 1e-9) n = [0, 1, 0];
        if (j0) { const q = rings[i][j0 - 1]; per += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
        row.push(this.vert(p, n, col(i, j), e, per, len)); }
      I.push(row); }
    for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nv; j++) { this.faceN(I[i][j], I[i + 1][j], I[i + 1][j + 1]); this.faceN(I[i][j], I[i + 1][j + 1], I[i][j + 1]); }
    if (caps) for (const [i, k] of [[0, 1], [nr - 1, nr - 2]]) {
      const ax = [cen[i][0] - cen[k][0], cen[i][1] - cen[k][1], cen[i][2] - cen[k][2]]; if (Math.hypot(...ax) < 1e-6) continue;
      const c0 = this.vert(cen[i], ax, col(i, 0), e), rr = rings[i].map((p, j) => this.vert(p, ax, col(i, j), e)); for (let j = 0; j < nv; j++) this.faceN(c0, rr[j], rr[(j + 1) % nv]);
    }
  }
  /* superellipse ring in a plane. plane 'xy' at z=o, 'xz' at y=o, 'zy' at x=o */
  static ring(plane, cx, cy, o, ha, hb, n = 16, pw = 2.6) {
    const out = [];
    for (let k = 0; k < n; k++) {
      const t = k / n * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t);
      const a = cx + ha * Math.sign(ct) * Math.pow(Math.abs(ct), 2 / pw), b = cy + hb * Math.sign(st) * Math.pow(Math.abs(st), 2 / pw);
      out.push(plane === 'xy' ? [a, b, o] : plane === 'xz' ? [a, o, b] : [o, b, a]);
    }
    return out;
  }
  /* smooth ellipsoid */
  sphere(x, y, z, rx, ry, rz, c, seg = 12, rings = 8, e = 0) {
    const I = [];
    for (let i = 0; i <= rings; i++) { const row = [], th = i / rings * Math.PI, s = Math.sin(th), k = Math.cos(th);
      for (let j = 0; j <= seg; j++) { const ph = j / seg * Math.PI * 2, q = [s * Math.cos(ph), k, s * Math.sin(ph)]; row.push(this.vert([x + q[0] * rx, y + q[1] * ry, z + q[2] * rz], [q[0] / rx, q[1] / ry, q[2] / rz], c, e, j / seg * 6.283 * rx, i / rings * 3.1416 * ry)); } I.push(row); }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { if (i) this.faceN(I[i][j], I[i + 1][j], I[i][j + 1]); if (i < rings - 1) this.faceN(I[i][j + 1], I[i + 1][j], I[i + 1][j + 1]); }
  }
  /* rounded block: a loft of superellipse sections along z, ends tucked in */
  rbox(x, y, z, w, h, d, c, r = .3, e = 0, ry = 0, n = 16) {
    const rings = [], k = Math.min(r, .45) * Math.min(w, h, d), m = Math.min(w, h);
    for (const [zz, s] of [[-d / 2, 1 - k / m], [-d / 2 + k * .3, 1 - k * .3 / m], [-d / 2 + k, 1], [d / 2 - k, 1], [d / 2 - k * .3, 1 - k * .3 / m], [d / 2, 1 - k / m]]) rings.push(G.MB.ring('xy', 0, h / 2, zz, w / 2 * s, h / 2 * s, n, 6));
    this.xform(G.M4.trs(x, y, z, ry), () => this.loft(rings, c, e));
  }
  /* tapered limb hanging down from the pivot at (0,0,0) */
  limb(len, r0, r1, c, n = 10) {
    const rings = []; for (const [t, k] of [[-.02, .45], [0, .85], [.06, 1], [.5, 1], [.94, 1], [1, .85], [1.02, .4]]) { const r = G.lerp(r0, r1, G.clamp(t, 0, 1)) * k; rings.push(G.MB.ring('xz', 0, 0, -t * len, r, r * .92, n, 2)); }
    this.loft(rings, c);
  }
  /* solid of revolution around y: profile [[radius, y], ...]; hard profile corners come from repeating a point */
  lathe(profile, c, n = 14, e = 0) {
    const m = profile.length, I = []; let len = 0;
    for (let i = 0; i < m; i++) { const [r, y] = profile[i], a = profile[Math.max(0, i - 1)], b = profile[Math.min(m - 1, i + 1)]; if (i) len += Math.hypot(r - a[0], y - a[1]);
      let dr = b[0] - a[0], dy = b[1] - a[1]; if (i && r === a[0] && y === a[1]) { dr = b[0] - r; dy = b[1] - y; } else if (i < m - 1 && r === b[0] && y === b[1]) { dr = r - a[0]; dy = y - a[1]; }
      const row = []; for (let k = 0; k <= n; k++) { const t = k / n * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t); row.push(this.vert([r * ct, y, r * st], [dy * ct, -dr, dy * st], typeof c === 'function' ? c(i) : c, e, k / n * 6.283 * r, len)); } I.push(row); }
    for (let i = 0; i < m - 1; i++) { if (profile[i][0] === profile[i + 1][0] && profile[i][1] === profile[i + 1][1]) continue; for (let k = 0; k < n; k++) { if (profile[i][0] > 1e-5) this.faceN(I[i][k], I[i][k + 1], I[i + 1][k + 1]); if (profile[i + 1][0] > 1e-5) this.faceN(I[i][k], I[i + 1][k + 1], I[i + 1][k]); } }
  }
  /* flat outline (list of [x, y]) pushed out along z from z0 to z1; bevel softens the rim */
  extrude(poly, z0, z1, c, e = 0, back = true) {
    const n = poly.length; let area = 0; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; } const P = area < 0 ? poly.slice().reverse() : poly;
    const T = G.triangulate(P), F = P.map(p => this.vert([p[0], p[1], z1], [0, 0, 1], c, e)), B = back ? P.map(p => this.vert([p[0], p[1], z0], [0, 0, -1], c, e)) : null;
    for (const t of T) { this.faceN(F[t[0]], F[t[1]], F[t[2]]); if (B) this.faceN(B[t[0]], B[t[1]], B[t[2]]); }
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], nx = b[1] - a[1], ny = a[0] - b[0]; if (Math.hypot(nx, ny) < 1e-6) continue; this.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], [nx, ny, 0], c, e, [0, z0, Math.hypot(nx, ny), z1]); }
  }
  ico(x, y, z, r, c, rnd, sy = 1) { rnd(); this.sphere(x, y, z, r, r * sy, r, G.jit(rnd, c, .2), 9, 6); }
  disc(x, y, z, r, seg, c, e = 0, rnd = null) {
    const rr = []; for (let i = 0; i < seg; i++) rr.push(rnd ? r * (0.75 + rnd() * 0.5) : r);
    const n = [0, 1, 0], c0 = this.vert([x, y, z], n, c, e), R = rr.map((q, i) => { const a = i / seg * Math.PI * 2; return this.vert([x + Math.cos(a) * q, y, z + Math.sin(a) * q], n, c, e); });
    for (let i = 0; i < seg; i++) this.faceN(c0, R[i], R[(i + 1) % seg]);
  }
  flat(x0, z0, x1, z1, y, c, e = 0) { this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, 1, 0], c, e, [x0, z0, x1, z1]); }
};
/* ear clipping for simple outlines (counter-clockwise) */
G.triangulate = function (P) {
  const n = P.length, I = [...Array(n).keys()], out = [], cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guard = 0;
  while (I.length > 3 && guard++ < 5000) {
    let cut = false;
    for (let k = 0; k < I.length; k++) {
      const a = P[I[(k + I.length - 1) % I.length]], b = P[I[k]], c = P[I[(k + 1) % I.length]]; if (cr(a, b, c) <= 1e-12) continue;
      let ok = true; for (const j of I) { const p = P[j]; if (p === a || p === b || p === c) continue; if (cr(a, b, p) >= 0 && cr(b, c, p) >= 0 && cr(c, a, p) >= 0) { ok = false; break; } }
      if (!ok) continue; out.push([I[(k + I.length - 1) % I.length], I[k], I[(k + 1) % I.length]]); I.splice(k, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (I.length >= 3) for (let k = 1; k < I.length - 1; k++) out.push([I[0], I[k], I[k + 1]]);
  return out;
};
