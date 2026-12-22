/* dogs: two builds, coat colours by breed, a walk, a run and barking. Uses the same bone pipeline as people. */
G.DOGS = (function () {
  const C = G.col, MT = G.MAT, D2R = Math.PI / 180, sin = Math.sin, cos = Math.cos, NB = 18, mesh = {};
  const PAR = [-1, 0, 1, 2, 0, 4, 1, 6, 7, 1, 9, 10, 0, 12, 13, 0, 15, 16];
  const J = [[0, .48, -.24], [0, .48, 0], [0, .55, .25], [0, .70, .39], [0, .535, -.34], [0, .52, -.46], [.072, .435, .185], [.08, .30, .15], [.08, .125, .172], [-.072, .435, .185], [-.08, .30, .15], [-.08, .125, .172], [.07, .465, -.245], [.082, .318, -.165], [.079, .158, -.318], [-.07, .465, -.245], [-.082, .318, -.165], [-.079, .158, -.318]];
  const SW = [0, 1, 2, 3, 4, 5, 9, 10, 11, 6, 7, 8, 15, 16, 17, 12, 13, 14];
  // slot 0 back, slot 1 belly and legs
  const BREED = { 'pit bull': ['short', '#6f7076', '#b9b8b6'], 'German shepherd': ['fluffy', '#241c16', '#9a6a3a'], chihuahua: ['fluffy', '#b88a5a', '#e2ccaa'], rottweiler: ['short', '#121010', '#7a4420'], lab: ['short', '#c39a5e', '#d8b98a'], husky: ['fluffy', '#4b5058', '#dcdcda'], boxer: ['short', '#8a5228', '#e0dcd6'] };
  function build() {
    for (const n of ['short', 'fluffy']) mesh[n] = G.DOGDATA[n].map(s => {
      const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); const d = new DataView(u.buffer), nv = d.getUint16(0, true), ni = d.getUint32(2, true), buf = new ArrayBuffer(nv * 80), f = new Float32Array(buf), B = new Uint8Array(buf), I = new Int8Array(buf), idx = new Uint16Array(ni * 2);
      for (let q = 0; q < 2; q++) for (let i = 0; i < nv; i++) { const p = 6 + i * 18, v = q * nv + i, k = v * 10, h = v * 40, sx = q ? -1 : 1, id = d.getUint8(p + 10), mt = id === 0 || id === 1 ? (n === 'fluffy' ? MT.strand : MT.fabric) : MT.lens, x = d.getInt16(p, true) / 32767 * 2, y = d.getInt16(p + 2, true) / 32767 * 2, z = d.getInt16(p + 4, true) / 32767 * 2, T = G.TILE[mt] || 1;
        f[k] = x * sx; f[k + 1] = y; f[k + 2] = z; f[k + 3] = (y + x * .7) / T; f[k + 4] = (z - y * .35) / T; I[h + 20] = d.getInt8(p + 6) * sx; I[h + 21] = d.getInt8(p + 7); I[h + 22] = d.getInt8(p + 8); B[h + 23] = d.getUint8(p + 9); const c = id > 1 ? 24 : 255; B[h + 24] = B[h + 25] = B[h + 26] = c; B[h + 28] = mt; B[h + 29] = id === 1 ? 1 : id > 1 ? 7 : 0;
        let w0 = 255; for (let r = 0; r < 4; r++) { const j = d.getUint8(p + 11 + r); B[h + 32 + r] = q ? SW[j] : j; if (r) { const w = d.getUint8(p + 14 + r); B[h + 36 + r] = w; w0 -= w; } } B[h + 36] = w0; }
      const q0 = 6 + nv * 18; for (let i = 0; i < ni; i += 3) { const a = d.getUint16(q0 + i * 2, true), b = d.getUint16(q0 + i * 2 + 2, true), c = d.getUint16(q0 + i * 2 + 4, true); idx.set([a, b, c], i); idx.set([a + nv, c + nv, b + nv], ni + i); }
      return G.R.mesh({ buf, idx, bb: [-.2, 0, -.7, .2, .95, .7], stride: 40 }); });
    G.DOGDATA = null;
  }
  const W = [...Array(NB)].map(() => new Float32Array(9)), P = [...Array(NB)].map(() => [0, 0, 0]), a = new Float32Array(9), b = new Float32Array(9);
  function draw(sc, d, ground) {
    const F = G.frameN || 0, dt = Math.min(.1, G.frameDt || .016), M3 = G.PEOPLE.mul3, E = G.PEOPLE.yxz3, st = d._a || (d._a = { f: -9, ph: Math.random(), x: d.x, z: d.z, v: 0, h: d.h || 0, m: new Float32Array(NB * 12), pm: new Float32Array(NB * 12), wag: Math.random() * 6 }), fresh = st.f !== F - 1, br = BREED[d.breed] || BREED.lab, s = d.size * 1.0;
    if (st.f !== F) {
      const ds = Math.hypot(d.x - st.x, d.z - st.z); st.v += ((ds > 1 ? 0 : ds / Math.max(dt, .001)) - st.v) * Math.min(1, dt * 10); st.x = d.x; st.z = d.z; st.h += G.angDiff(st.h, d.h || 0) * (fresh ? 1 : Math.min(1, dt * 8)); const run = G.smooth(2.2, 3.6, st.v), g = G.clamp(st.v / .8, 0, 1); st.ph = (st.ph + ds / s / G.lerp(.62, 1.35, run)) % 1; st.wag += dt * (d.bark > .9 ? 16 : 7);
      const t = st.ph * 6.2832, T = G.simT * 1.7 + st.wag, bark = d.bark > 1.1 && d.run !== undefined ? Math.max(0, sin(G.simT * 22)) : 0, A = [...Array(NB)].map(() => [0, 0, 0]);   // yaw, pitch (+ nose down), roll
      const leg = (u, l, p, off, hind) => { const c = cos(t + off), q = Math.max(0, sin(t + off)), am = G.lerp(24, 42, run) * g; A[u][1] = -c * am + (hind ? run * 6 : 0); A[l][1] = (hind ? -1 : 1) * q * G.lerp(34, 62, run) * g * (hind ? -.4 : 1); A[p][1] = (hind ? q * 30 : q * 26) * g; };
      leg(6, 7, 8, 0, false); leg(9, 10, 11, G.lerp(Math.PI, .7, run), false); leg(12, 13, 14, G.lerp(Math.PI, Math.PI + .3, run), true); leg(15, 16, 17, G.lerp(0, Math.PI + .9, run), true);
      const spin = sin(t) * run * g; A[0][1] = -spin * 9; A[1][1] = spin * 10; A[2] = [sin(T * .3) * 10 * (1 - g), -14 * run * g + sin(t * 2) * 3 * g + 4 * (1 - g) + bark * -10, 0]; A[3] = [sin(T * .23 + 1) * 16 * (1 - g), 10 * run * g + sin(T * .4) * 4 * (1 - g) + bark * -8, 0]; A[4] = [sin(T * 1.6) * (18 + 14 * (1 - run)), -26 + 10 * run, 0]; A[5] = [sin(T * 1.6 - .7) * 24, -14, 0];
      const lift = run * g * .07 * Math.max(0, sin(t + .6));
      for (let i = 0; i < NB; i++) { const q = A[i]; if (i) { const w = W[PAR[i]], r = J[PAR[i]], x = (J[i][0] - r[0]) * s, y = (J[i][1] - r[1]) * s, z = (J[i][2] - r[2]) * s, p = P[PAR[i]]; P[i] = [p[0] + w[0] * x + w[1] * y + w[2] * z, p[1] + w[3] * x + w[4] * y + w[5] * z, p[2] + w[6] * x + w[7] * y + w[8] * z]; M3(W[i], w, E(a, q[0] * D2R, q[1] * D2R, q[2] * D2R)); } else { E(b, st.h + q[0] * D2R, q[1] * D2R, 0); W[0].set(b); const o = J[0][2] * s; P[0] = [d.x + sin(st.h) * o, ground + (J[0][1] + lift) * s, d.z + cos(st.h) * o]; } }
      let lo = 9; for (const i of [8, 11, 14, 17]) { const j = J[i]; for (const z of [-.005, .06]) { const w = W[i], y = P[i][1] + (w[4] * -j[1] + w[5] * z) * s; if (y < lo) lo = y; } } const dy = ground + lift * s - lo;
      const M = st.pm; st.pm = st.m; st.m = M; for (let i = 0; i < NB; i++) { const w = W[i], j = J[i], k = i * 12; for (let r = 0; r < 3; r++) { const m0 = w[r * 3] * s, m1 = w[r * 3 + 1] * s, m2 = w[r * 3 + 2] * s; M[k + r * 4] = m0; M[k + r * 4 + 1] = m1; M[k + r * 4 + 2] = m2; M[k + r * 4 + 3] = P[i][r] + (r === 1 ? dy : 0) - (m0 * j[0] + m1 * j[1] + m2 * j[2]); } } if (fresh) st.pm.set(st.m); st.f = F;
    }
    if (!d._c) { d._c = new Float32Array(32).fill(1); [br[1], br[2]].forEach((h, i) => { const c = C(h); d._c.set([c[0], c[1], c[2], 1], i * 4); }); }
    const e = sc.cam.eye, l = Math.hypot(d.x - e[0], d.z - e[2]) < 16 ? 0 : 1, m = [mesh[br[0]][l]]; sc.chars.push({ x: d.x, y: ground, z: d.z, parts: m, sparts: m, write(arr, c, pv) { arr.set(st.m, c); arr.set(st.pm, pv); arr.set(d._c, c + 288); arr.set(d._c, pv + 288); } });
  }
  return { build, draw };
})();
