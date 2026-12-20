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

/* Mesh builder. Vertex: position 3, normal 3, color 3, emissive 1.
   Emissive 0..1 glows in its own color; 1..2 is a window: glass by day, warm light at night. */
G.MB = class {
  constructor() { this.a = []; }
  tri(p0, p1, p2, n, c, e = 0) { for (const p of [p0, p1, p2]) this.a.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], e); }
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
  /* gable roof, ridge along local x */
  gable(x, y, z, w, h, d, c, ry = 0) {
    const cs = Math.cos(ry), sn = Math.sin(ry), W = w / 2, D = d / 2;
    const P = (lx, ly, lz) => [x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs];
    const N = (nx, ny, nz) => { const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; return [nx * cs + nz * sn, ny, -nx * sn + nz * cs]; };
    this.quad(P(-W, 0, D), P(W, 0, D), P(W, h, 0), P(-W, h, 0), N(0, D, h), c);
    this.quad(P(W, 0, -D), P(-W, 0, -D), P(-W, h, 0), P(W, h, 0), N(0, D, -h), c);
    const c2 = c.map(v => v * .85);
    this.tri(P(W, 0, D), P(W, 0, -D), P(W, h, 0), N(1, 0, 0), c2);
    this.tri(P(-W, 0, -D), P(-W, 0, D), P(-W, h, 0), N(-1, 0, 0), c2);
  }
  /* cylinder: axis 'y' rises from y; axis 'x' is centred on (x, y, z) along local x */
  cyl(x, y, z, r, len, seg, c, axis = 'y', e = 0, ry = 0) {
    const cs = Math.cos(ry), sn = Math.sin(ry);
    const R = (lx, ly, lz) => [x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs];
    const RN = (nx, ny, nz) => [nx * cs + nz * sn, ny, -nx * sn + nz * cs];
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2, am = (a0 + a1) / 2;
      if (axis === 'y') {
        const p = (a, h) => R(Math.cos(a) * r, h, Math.sin(a) * r);
        this.quad(p(a0, 0), p(a1, 0), p(a1, len), p(a0, len), RN(Math.cos(am), 0, Math.sin(am)), c, e);
        this.tri(R(0, len, 0), p(a0, len), p(a1, len), [0, 1, 0], c, e);
      } else {
        const L = len / 2, p = (a, s) => R(s, Math.cos(a) * r, Math.sin(a) * r);
        this.quad(p(a0, -L), p(a1, -L), p(a1, L), p(a0, L), RN(0, Math.cos(am), Math.sin(am)), c, e);
        this.tri(R(L, 0, 0), p(a0, L), p(a1, L), RN(1, 0, 0), c, e);
        this.tri(R(-L, 0, 0), p(a1, -L), p(a0, -L), RN(-1, 0, 0), c, e);
      }
    }
  }
  /* low-poly blob (icosahedron) for trees and bushes */
  ico(x, y, z, r, c, rnd, sy = 1) {
    const t = (1 + Math.sqrt(5)) / 2;
    const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
      .map(p => { const l = Math.hypot(...p), k = r * (0.85 + rnd() * 0.3) / l; return [x + p[0] * k, y + p[1] * k * sy, z + p[2] * k]; });
    const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (const [a, b, d] of f) {
      const A = v[a], B = v[b], D = v[d];
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = D[0] - A[0], wy = D[1] - A[1], wz = D[2] - A[2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz);
      // point normals outward
      const cx = (A[0] + B[0] + D[0]) / 3 - x, cy = (A[1] + B[1] + D[1]) / 3 - y, cz = (A[2] + B[2] + D[2]) / 3 - z;
      const sg = (nx * cx + ny * cy + nz * cz) < 0 ? -1 : 1;
      this.tri(A, B, D, [nx / l * sg, ny / l * sg, nz / l * sg], G.jit(rnd, c, .25));
    }
  }
  disc(x, y, z, r, seg, c, e = 0, rnd = null) {
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const r0 = rnd ? r * (0.75 + rnd() * 0.5) : r;
      this.tri([x, y, z], [x + Math.cos(a1) * r0, y, z + Math.sin(a1) * r0], [x + Math.cos(a0) * r, y, z + Math.sin(a0) * r], [0, 1, 0], c, e);
    }
  }
  flat(x0, z0, x1, z1, y, c, e = 0) { this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, 1, 0], c, e); }
  data() { return new Float32Array(this.a); }
};
