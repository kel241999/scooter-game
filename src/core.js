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

/* 32-bit float to 16-bit half float */
G.toHalf = (() => {
  const f = new Float32Array(1), u = new Uint32Array(f.buffer), base = new Uint16Array(512), sh = new Uint8Array(512);
  for (let i = 0; i < 256; i++) {
    const e = i - 127;
    if (e < -27) { base[i] = 0; base[i | 256] = 0x8000; sh[i] = sh[i | 256] = 24; }
    else if (e < -14) { base[i] = 0x400 >> (-e - 14); base[i | 256] = base[i] | 0x8000; sh[i] = sh[i | 256] = -e - 1; }
    else if (e <= 15) { base[i] = (e + 15) << 10; base[i | 256] = base[i] | 0x8000; sh[i] = sh[i | 256] = 13; }
    else { base[i] = 0x7c00; base[i | 256] = 0xfc00; sh[i] = sh[i | 256] = e < 128 ? 24 : 13; }
  }
  return v => { f[0] = v; const b = u[0], e = (b >>> 23) & 511; return base[e] + ((b & 0x7fffff) >>> sh[e]); };
})();

/* column-major 4x4 matrices. Ry(h) maps local +z to (sin h, 0, cos h). */
const M4 = G.M4 = {
  I() { const o = new Float32Array(16); o[0] = o[5] = o[10] = o[15] = 1; return o; },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  persp(fy, asp, n, f) { const t = 1 / Math.tan(fy / 2), o = new Float32Array(16); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; },
  ortho(l, r, b, t, n, f) { const o = M4.I(); o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n); o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); return o; },
  look(e, c, u) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    let xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx; l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  },
  T(x, y, z) { const o = M4.I(); o[12] = x; o[13] = y; o[14] = z; return o; },
  Ry(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); },
  Rx(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); },
  Rz(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
  /* translate, then yaw, pitch, roll */
  trs(x, y, z, ry = 0, rx = 0, rz = 0) {
    let m = M4.mul(M4.T(x, y, z), M4.Ry(ry));
    if (rx) m = M4.mul(m, M4.Rx(rx));
    if (rz) m = M4.mul(m, M4.Rz(rz));
    return m;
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

/* Mesh builder. Vertex: position 3, normal 3, color 3, emissive 1, material 1.
   Emissive 0..1 glows in its own color; 1..2 is a window: glass by day, warm light at night.
   Material picks a surface pattern in the shader (see G.MAT). xform() nests transforms. */
G.MAT = { plain: 0, asphalt: 1, grass: 2, concrete: 3, siding: 4, brick: 5, shingle: 6, wood: 7, dirt: 8, paint: 9, glass: 10, chrome: 11, cloth: 12, skin: 13, leaf: 14, bark: 15, metal: 16, chain: 17,
  roof: 18, stucco: 19, block: 20, tile: 21, floor: 22, carpet: 23, walk: 24, decal: 25, room: 26, neon: 27, card: 28, car: 29, wheel: 30, soft: 34, line: 35 };
G.MB = class {
  constructor() { this.f = new Float32Array(11 * 4096); this.n = 0; this.mat = 0; this.M = null; }
  v(p, n, c, e) {
    if (this.M) { const m = this.M; p = [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
      n = [m[0] * n[0] + m[4] * n[1] + m[8] * n[2], m[1] * n[0] + m[5] * n[1] + m[9] * n[2], m[2] * n[0] + m[6] * n[1] + m[10] * n[2]]; const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l]; }
    if (this.n + 11 > this.f.length) { const g = new Float32Array(this.f.length * 2); g.set(this.f); this.f = g; }
    const f = this.f, k = this.n;
    f[k] = p[0]; f[k + 1] = p[1]; f[k + 2] = p[2]; f[k + 3] = n[0]; f[k + 4] = n[1]; f[k + 5] = n[2];
    f[k + 6] = c[0]; f[k + 7] = c[1]; f[k + 8] = c[2]; f[k + 9] = e; f[k + 10] = this.mat; this.n += 11;
  }
  get count() { return this.n / 11; }
  /* shared vertices are merged and drawn with an index list, then packed to 24 bytes each:
     position 3 x float, normal 3 x int8 + material, colour (or picture coordinates) + emissive 4 x half float */
  data() {
    const nv = this.n / 11, src = this.f, bits = new Uint32Array(src.buffer, 0, this.n);
    let size = 1; while (size < nv * 2) size <<= 1;
    const table = new Int32Array(size).fill(-1), first = new Uint32Array(nv), idx = new Uint32Array(nv);
    let m = 0;
    for (let i = 0; i < nv; i++) {
      const o = i * 11; let h = 2166136261;
      for (let k = 0; k < 11; k++) { h ^= bits[o + k]; h = Math.imul(h, 16777619); }
      h ^= h >>> 15;
      let s = (h >>> 0) & (size - 1);
      for (;;) {
        const t = table[s];
        if (t < 0) { table[s] = m; first[m] = o; idx[i] = m++; break; }
        const q = first[t]; let same = true;
        for (let k = 0; k < 11; k++) if (bits[q + k] !== bits[o + k]) { same = false; break; }
        if (same) { idx[i] = t; break; }
        s = (s + 1) & (size - 1);
      }
    }
    const vb = new ArrayBuffer(m * 24), F = new Float32Array(vb), B = new Int8Array(vb), H = new Uint16Array(vb), half = G.toHalf;
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let i = 0; i < m; i++) {
      const o = first[i], f = i * 6, b = i * 24 + 12, w = i * 12 + 8, x = src[o], y = src[o + 1], z = src[o + 2];
      F[f] = x; F[f + 1] = y; F[f + 2] = z;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
      B[b] = Math.round(src[o + 3] * 127); B[b + 1] = Math.round(src[o + 4] * 127); B[b + 2] = Math.round(src[o + 5] * 127); B[b + 3] = src[o + 10];
      H[w] = half(src[o + 6]); H[w + 1] = half(src[o + 7]); H[w + 2] = half(src[o + 8]); H[w + 3] = half(src[o + 9]);
    }
    return { vb, nv: m, i: m < 65536 ? Uint16Array.from(idx) : idx, box: [x0, y0, z0, x1, y1, z1] };
  }
  /* a flat picture or window pane: colour carries the picture coordinates. ry is the way it faces.
     uv = [u0, v0, u1, v1] with v0 at the bottom; b is the third number (tint, seed) and e the glow */
  pane(x, y, z, w, h, ry, uv, b = 1, e = 0, mat = G.MAT.decal, tilt = 0) {
    const nx = Math.sin(ry), nz = Math.cos(ry), W = w / 2, ct = Math.cos(tilt), st = Math.sin(tilt), om = this.mat; this.mat = mat;
    const P = (u, v) => [x + nz * u * W + nx * st * v * h, y + ct * v * h, z - nx * u * W + nz * st * v * h];
    const n = [nx * ct, -st, nz * ct];
    const a = P(-1, 0), bb = P(1, 0), c = P(1, 1), d = P(-1, 1), ca = [uv[0], uv[1], b], cb = [uv[2], uv[1], b], cc = [uv[2], uv[3], b], cd = [uv[0], uv[3], b];
    this.v(a, n, ca, e); this.v(bb, n, cb, e); this.v(c, n, cc, e); this.v(a, n, ca, e); this.v(c, n, cc, e); this.v(d, n, cd, e);
    this.mat = om;
  }
  /* a picture lying on the ground, its top pointing along ry */
  floorPic(x, y, z, w, l, ry, uv, b = 1, e = 0, mat = G.MAT.decal) {
    const s = Math.sin(ry), c = Math.cos(ry), om = this.mat; this.mat = mat;
    const P = (u, v) => [x + -c * u * w / 2 + s * v * l / 2, y, z + s * u * w / 2 + c * v * l / 2], n = [0, 1, 0];
    const a = P(-1, -1), bb = P(1, -1), cc = P(1, 1), d = P(-1, 1), ca = [uv[0], uv[1], b], cb = [uv[2], uv[1], b], c2 = [uv[2], uv[3], b], cd = [uv[0], uv[3], b];
    this.v(a, n, ca, e); this.v(bb, n, cb, e); this.v(cc, n, c2, e); this.v(a, n, ca, e); this.v(cc, n, c2, e); this.v(d, n, cd, e);
    this.mat = om;
  }
  /* a straight bar from a to b with a w x h cross-section (wires, gun barrels, rails) */
  bar(a, b, w, h, c, e = 0) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); if (L < 1e-6) return;
    const z = d.map(v => v / L), up = Math.abs(z[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
    let x = [up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]]; const lx = Math.hypot(...x); x = x.map(v => v / lx);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    const m = new Float32Array([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, a[0], a[1], a[2], 1]);
    this.xform(m, () => this.box(0, -h / 2, L / 2, w, h, L, c, e, 0, true));
  }
  /* sagging wire between two points */
  wire(a, b, sag, c, t = .03) {
    const n = 6; let p0 = a;
    for (let k = 1; k <= n; k++) { const u = k / n, p1 = [G.lerp(a[0], b[0], u), G.lerp(a[1], b[1], u) - sag * 4 * u * (1 - u), G.lerp(a[2], b[2], u)]; this.bar(p0, p1, t, t, c); p0 = p1; }
  }
  xform(m, fn) { const o = this.M; this.M = o ? G.M4.mul(o, m) : m; fn(); this.M = o; return this; }
  m(mat, fn) { const o = this.mat; this.mat = mat; fn(); this.mat = o; return this; }
  tri(p0, p1, p2, n, c, e = 0) { this.v(p0, n, c, e); this.v(p1, n, c, e); this.v(p2, n, c, e); }
  quad(p0, p1, p2, p3, n, c, e) { this.tri(p0, p1, p2, n, c, e); this.tri(p0, p2, p3, n, c, e); }
  /* box: (x, z) centre, y bottom, w along local x, d along local z, turned by ry */
  box(x, y, z, w, h, d, c, e = 0, ry = 0, bot = false) {
    const cs = Math.cos(ry), sn = Math.sin(ry), W = w / 2, D = d / 2;
    const P = (lx, ly, lz) => [x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs];
    const N = (nx, ny, nz) => [nx * cs + nz * sn, ny, -nx * sn + nz * cs];
    this.quad(P(-W, h, -D), P(W, h, -D), P(W, h, D), P(-W, h, D), [0, 1, 0], c, e);
    this.quad(P(-W, 0, D), P(W, 0, D), P(W, h, D), P(-W, h, D), N(0, 0, 1), c, e);
    this.quad(P(W, 0, -D), P(-W, 0, -D), P(-W, h, -D), P(W, h, -D), N(0, 0, -1), c, e);
    this.quad(P(W, 0, D), P(W, 0, -D), P(W, h, -D), P(W, h, D), N(1, 0, 0), c, e);
    this.quad(P(-W, 0, -D), P(-W, 0, D), P(-W, h, D), P(-W, h, -D), N(-1, 0, 0), c, e);
    if (bot) this.quad(P(-W, 0, D), P(W, 0, D), P(W, 0, -D), P(-W, 0, -D), [0, -1, 0], c, e);
  }
  /* four walls with no top or bottom */
  walls(x, y, z, w, h, d, c, e = 0) {
    const W = w / 2, D = d / 2, q = (a, b, n) => this.quad([a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]], n, c, e);
    q([x - W, z + D], [x + W, z + D], [0, 0, 1]); q([x + W, z - D], [x - W, z - D], [0, 0, -1]); q([x + W, z + D], [x + W, z - D], [1, 0, 0]); q([x - W, z - D], [x - W, z + D], [-1, 0, 0]);
  }
  /* gable roof, ridge along local x */
  gable(x, y, z, w, h, d, c, ry = 0) {
    const cs = Math.cos(ry), sn = Math.sin(ry), W = w / 2, D = d / 2;
    const P = (lx, ly, lz) => [x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs];
    const N = (nx, ny, nz) => { const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; return [nx * cs + nz * sn, ny, -nx * sn + nz * cs]; };
    this.quad(P(-W, 0, D), P(W, 0, D), P(W, h, 0), P(-W, h, 0), N(0, D, h), c);
    this.quad(P(W, 0, -D), P(-W, 0, -D), P(-W, h, 0), P(W, h, 0), N(0, D, -h), c);
    const c2 = c.map(v => v * .85), om = this.mat; if (om === G.MAT.shingle) this.mat = G.MAT.siding;
    this.tri(P(W, 0, D), P(W, 0, -D), P(W, h, 0), N(1, 0, 0), c2);
    this.tri(P(-W, 0, -D), P(-W, 0, D), P(-W, h, 0), N(-1, 0, 0), c2);
    this.mat = om;
  }
  /* cylinder: axis 'y' rises from y; axis 'x' is centred on (x, y, z) along local x. Smooth sides. */
  cyl(x, y, z, r, len, seg, c, axis = 'y', e = 0, ry = 0) {
    const cs = Math.cos(ry), sn = Math.sin(ry);
    const R = (lx, ly, lz) => [x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs];
    const RN = (nx, ny, nz) => [nx * cs + nz * sn, ny, -nx * sn + nz * cs];
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      if (axis === 'y') {
        const p = (a, h) => R(Math.cos(a) * r, h, Math.sin(a) * r), n = a => RN(Math.cos(a), 0, Math.sin(a));
        this.v(p(a0, 0), n(a0), c, e); this.v(p(a1, 0), n(a1), c, e); this.v(p(a1, len), n(a1), c, e);
        this.v(p(a0, 0), n(a0), c, e); this.v(p(a1, len), n(a1), c, e); this.v(p(a0, len), n(a0), c, e);
        this.tri(R(0, len, 0), p(a0, len), p(a1, len), [0, 1, 0], c, e);
      } else {
        const L = len / 2, p = (a, s) => R(s, Math.cos(a) * r, Math.sin(a) * r), n = a => RN(0, Math.cos(a), Math.sin(a));
        this.v(p(a0, -L), n(a0), c, e); this.v(p(a1, -L), n(a1), c, e); this.v(p(a1, L), n(a1), c, e);
        this.v(p(a0, -L), n(a0), c, e); this.v(p(a1, L), n(a1), c, e); this.v(p(a0, L), n(a0), c, e);
        this.tri(R(L, 0, 0), p(a0, L), p(a1, L), RN(1, 0, 0), c, e);
        this.tri(R(-L, 0, 0), p(a1, -L), p(a0, -L), RN(-1, 0, 0), c, e);
      }
    }
  }
  /* smooth surface through rings of points (each ring a closed loop, all the same length) */
  loft(rings, c, e = 0, caps = true) {
    const nr = rings.length, nv = rings[0].length;
    const cen = rings.map(r => { let x = 0, y = 0, z = 0; for (const p of r) { x += p[0]; y += p[1]; z += p[2]; } return [x / nv, y / nv, z / nv]; });
    const N = [];
    for (let i = 0; i < nr; i++) { N.push([]); for (let j = 0; j < nv; j++) {
      const a = rings[i][(j + 1) % nv], b = rings[i][(j - 1 + nv) % nv], u = rings[Math.min(i + 1, nr - 1)][j], d = rings[Math.max(i - 1, 0)][j];
      const t1 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], t2 = [u[0] - d[0], u[1] - d[1], u[2] - d[2]];
      let n = [t1[1] * t2[2] - t1[2] * t2[1], t1[2] * t2[0] - t1[0] * t2[2], t1[0] * t2[1] - t1[1] * t2[0]];
      const p = rings[i][j], o = [p[0] - cen[i][0], p[1] - cen[i][1], p[2] - cen[i][2]];
      if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) n = n.map(v => -v);
      let l = Math.hypot(...n); if (l < 1e-9) { n = o; l = Math.hypot(...n) || 1; }
      N[i].push(n.map(v => v / l));
    } }
    const col = (i, j) => typeof c === 'function' ? c(i, j) : c;
    for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nv; j++) {
      const j2 = (j + 1) % nv;
      this.v(rings[i][j], N[i][j], col(i, j), e); this.v(rings[i + 1][j], N[i + 1][j], col(i + 1, j), e); this.v(rings[i + 1][j2], N[i + 1][j2], col(i + 1, j2), e);
      this.v(rings[i][j], N[i][j], col(i, j), e); this.v(rings[i + 1][j2], N[i + 1][j2], col(i + 1, j2), e); this.v(rings[i][j2], N[i][j2], col(i, j2), e);
    }
    if (caps) for (const [i, k] of [[0, 1], [nr - 1, nr - 2]]) {
      const ax = [cen[i][0] - cen[k][0], cen[i][1] - cen[k][1], cen[i][2] - cen[k][2]], l = Math.hypot(...ax);
      if (l < 1e-6) continue; let n = [0, 0, 0]; for (let j = 0; j < nv; j++) { const p = rings[i][j], q = rings[i][(j + 1) % nv]; n[0] += (p[1] - q[1]) * (p[2] + q[2]); n[1] += (p[2] - q[2]) * (p[0] + q[0]); n[2] += (p[0] - q[0]) * (p[1] + q[1]); }
      const nl = Math.hypot(...n), sg = n[0] * ax[0] + n[1] * ax[1] + n[2] * ax[2] < 0 ? -1 : 1; n = nl < 1e-9 ? ax.map(v => v / l) : n.map(v => v / nl * sg);
      for (let j = 0; j < nv; j++) this.tri(cen[i], rings[i][j], rings[i][(j + 1) % nv], n, col(i, j), e);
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
  sphere(x, y, z, rx, ry, rz, c, seg = 12, rings = 8, e = 0, jit = null) {
    const P = (i, j) => { const th = i / rings * Math.PI, ph = j / seg * Math.PI * 2, k = jit ? 1 + (jit(i * 31 + j * 7) - .5) * .25 : 1;
      return [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph), k]; };
    const pts = []; for (let i = 0; i <= rings; i++) { pts.push([]); for (let j = 0; j <= seg; j++) { const q = P(i, j % seg); if (i === 0 || i === rings) q[3] = 1; pts[i].push(q); } }
    const V = q => [x + q[0] * rx * q[3], y + q[1] * ry * q[3], z + q[2] * rz * q[3]], Nn = q => { const n = [q[0] / rx, q[1] / ry, q[2] / rz], l = Math.hypot(...n); return n.map(v => v / l); };
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
      const a = pts[i][j], b = pts[i + 1][j], cc = pts[i + 1][j + 1], d = pts[i][j + 1];
      this.v(V(a), Nn(a), c, e); this.v(V(b), Nn(b), c, e); this.v(V(cc), Nn(cc), c, e);
      this.v(V(a), Nn(a), c, e); this.v(V(cc), Nn(cc), c, e); this.v(V(d), Nn(d), c, e);
    }
  }
  /* rounded block: a loft of superellipse sections along z, ends tucked in */
  rbox(x, y, z, w, h, d, c, r = .3, e = 0, ry = 0) {
    const n = 14, rings = [], k = Math.min(r, .45) * Math.min(w, h, d);
    for (const [zz, s] of [[-d / 2, 1 - k / Math.min(w, h)], [-d / 2 + k * .3, 1 - k * .3 / Math.min(w, h)], [-d / 2 + k, 1], [d / 2 - k, 1], [d / 2 - k * .3, 1 - k * .3 / Math.min(w, h)], [d / 2, 1 - k / Math.min(w, h)]])
      rings.push(G.MB.ring('xy', 0, h / 2, zz, w / 2 * s, h / 2 * s, n, 6));
    this.xform(G.M4.trs(x, y, z, ry), () => this.loft(rings, c, e));
  }
  /* tapered limb hanging down from the pivot at (0,0,0) */
  limb(len, r0, r1, c, n = 10) {
    const rings = [];
    for (const [t, k] of [[-.02, .45], [0, .85], [.06, 1], [.5, 1], [.94, 1], [1, .85], [1.02, .4]]) { const r = G.lerp(r0, r1, G.clamp(t, 0, 1)) * k; rings.push(G.MB.ring('xz', 0, 0, -t * len, r, r * .92, n, 2)); }
    this.loft(rings, c);
  }
  /* solid of revolution around y: profile [[radius, y], ...] */
  lathe(profile, c, n = 14, e = 0) { this.loft(profile.map(([r, y]) => G.MB.ring('xz', 0, 0, y, Math.max(r, .0001), Math.max(r, .0001), n, 2)), c, e); }
  ico(x, y, z, r, c, rnd, sy = 1) {
    // smooth, lumpy ball for leaves and bushes
    const seed = rnd(); this.sphere(x, y, z, r, r * sy, r, G.jit(rnd, c, .2), 9, 6, 0, k => G.rng(Math.floor(seed * 1e6) + k)());
  }
  disc(x, y, z, r, seg, c, e = 0, rnd = null) {
    const rr = []; for (let i = 0; i < seg; i++) rr.push(rnd ? r * (0.75 + rnd() * 0.5) : r);
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2, r0 = rr[i], r1 = rr[(i + 1) % seg];
      this.tri([x, y, z], [x + Math.cos(a1) * r1, y, z + Math.sin(a1) * r1], [x + Math.cos(a0) * r0, y, z + Math.sin(a0) * r0], [0, 1, 0], c, e);
    }
  }
  flat(x0, z0, x1, z1, y, c, e = 0) { this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, 1, 0], c, e); }
};
