/* wheels: a tyre with tread and sidewall lettering, a rim you can look into, spokes or pressed steel, nuts and a cap.
   What does not turn with it (brake disc, caliper, dust plate) is a mesh of its own. Axle along x, the good side toward +x,
   tyre radius 1, half its width .3. */
G.WHEELS = (function () {
  const C = G.col, MT = G.MAT, TAU = Math.PI * 2, W = .3, L = G.lerp;
  const TREAD = C('#2c2c2d'), WALL = C('#242526'), IRON = C('#8b8a87'), PLATE = C('#0c0c0d');
  const turned = (mb, fn) => mb.xform(G.M4.Rz(-Math.PI / 2), fn);   // solids of revolution turn round y; this lays y along +x
  /* styles: n spokes (each split in two where split > 0), w half widths at hub and rim, y how far out the face stands at hub, middle
     and rim, d depth, face and side colours */
  const S = {
    multi: { n: 10, w: [.034, .048], y: [.60, .56, .80], d: [.30, .22], face: C('#c3c7cc'), side: C('#8d9298'), cap: C('#b8bcc2') },
    alloy: { n: 5, split: .30, w: [.040, .036], y: [.66, .52, .84], d: [.34, .22], face: C('#d2d5d9'), side: C('#2a2c30'), cap: C('#2a2c30'), pock: true },
    dark: { n: 6, w: [.085, .105], y: [.66, .58, .80], d: [.40, .30], face: C('#34373b'), side: C('#1c1e21'), cap: C('#1a1b1e') },
    sport: { n: 7, split: .20, w: [.028, .026], y: [.42, .40, .86], d: [.30, .16], face: C('#3a3d42'), side: C('#24262a'), cap: C('#16171a'), cal: C('#b01410') },
    turbine: { n: 15, w: [.024, .040], tw: .22, y: [.62, .60, .82], d: [.28, .20], face: C('#cfd2d6'), side: C('#5c6067'), cap: C('#cfd2d6') },
    steel: { press: true, face: C('#1f2023'), cap: C('#c4c8cd') },
    cover: { press: true, plate: true, face: C('#a9adb2'), cap: C('#b9bdc2') }
  };
  function tyre(mb, n, lo) {
    turned(mb, () => {
      if (lo) { mb.m(MT.rubber, () => mb.lathe([[.68, -W * .8], [.92, -W], [.985, -W * .8], [1, -W * .5], [1, W * .5], [.985, W * .8], [.92, W], [.68, W * .84]], WALL, n)); return; }
      const g = .022, y = W * .33, T = [[.985, -W * .80], [.998, -W * .66], [1, -y - g], [1, -y - g], [.972, -y - g * .5], [.972, -y + g * .5], [1, -y + g], [1, -y + g], [1.002, 0], [1, y - g], [1, y - g], [.972, y - g * .5], [.972, y + g * .5], [1, y + g], [1, y + g], [.998, W * .66], [.985, W * .80]];
      mb.m(MT.tread, () => mb.lathe(T, i => i > 3 && i < 6 || i > 10 && i < 13 ? PLATE : TREAD, n));
      mb.m(MT.rubber, () => { mb.lathe([[.66, -W * .72], [.70, -W * .9], [.80, -W], [.90, -W * .98], [.955, -W * .91], [.985, -W * .80]], WALL, n);
        mb.lathe([[.985, W * .80], [.955, W * .91], [.915, W * .965], [.905, W * .985], [.895, W * .985], [.80, W], [.745, W * .975], [.735, W * 1.0], [.72, W * 1.0], [.712, W * .955], [.66, W * .78]], WALL, n); });
    });
  }
  /* raised lettering round the sidewall */
  function letters(mb) {
    const r = G.ART.uv('tyre'), T = G.TILE[MT.atlas] || 1, u = r.uv, n = 30; mb.m(MT.atlas, () => { mb.p1 = r.p; mb.p2 = 200; mb.uvs = 1;
      for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, h = i % (n / 2) / (n / 2), k = h + 2 / n, P = (t, q) => [W * (q ? .990 : 1.004), Math.cos(t) * (q ? .888 : .815), -Math.sin(t) * (q ? .888 : .815)], v = (t, q, s) => mb.vert(P(t, q), [1, .03, 0], [1, 1, 1], 0, L(u[0], u[2], s) * T, (q ? u[1] : u[3]) * T); const A = v(a, 0, h), B = v(b, 0, k), D = v(b, 1, k), E = v(a, 1, h); mb.faceN(A, B, D); mb.faceN(A, D, E); }
      mb.p1 = 0; mb.p2 = 0; });
  }
  /* one spoke: a bevelled bar that runs from the hub out to the rim. Returns nothing, adds to mb */
  function spoke(mb, a0, a1, o, w0, w1, r0, r1, fc, sc, n = 6) {
    const Q = [], b = .011; for (let i = 0; i <= n; i++) { const t = i / n, r = L(r0, r1, t), a = L(a0, a1, t * t * (3 - 2 * t) * .35 + t * .65), foot = Math.pow(Math.max(0, t - .72) / .28, 2) * .022 + Math.pow(Math.max(0, .22 - t) / .22, 2) * .012, w = L(w0, w1, t) + foot, y = W * (o.y[0] * (1 - t) * (1 - t) + 2 * t * (1 - t) * (2 * o.y[1] - (o.y[0] + o.y[2]) / 2) + o.y[2] * t * t), d = W * L(o.d[0], o.d[1], t), c = Math.cos(a), s = Math.sin(a), P = (q, x) => [x, c * r - s * q, s * r + c * q]; Q.push([P(-w * 1.18, y - d), P(-w, y - b * 1.4), P(-w + b, y), P(w - b, y), P(w, y - b * 1.4), P(w * 1.18, y - d)]); }
    for (let j = 0; j < 5; j++) { const col = j === 2 ? fc : j === 1 || j === 3 ? fc.map(v => v * .9) : sc, I = []; mb.mat = j === 0 || j === 4 ? (sc[0] < .1 ? MT.gloss : MT.metalrim) : fc[0] < .1 ? MT.gloss : MT.metalrim;
      for (let i = 0; i <= n; i++) { const A = Q[i][j], B = Q[i][j + 1], U = Q[Math.max(0, i - 1)][j], D = Q[Math.min(n, i + 1)][j], x = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], y = [D[0] - U[0], D[1] - U[1], D[2] - U[2]]; const nr = [y[1] * x[2] - y[2] * x[1], y[2] * x[0] - y[0] * x[2], y[0] * x[1] - y[1] * x[0]], sg = j === 2 ? Math.sign(nr[0]) : 1; const dr = j < 2 ? -1 : 1, cx = (A[1] + B[1]) / 2 - (Q[i][0][1] + Q[i][5][1]) / 2, cz = (A[2] + B[2]) / 2 - (Q[i][0][2] + Q[i][5][2]) / 2, s2 = j === 2 ? sg : Math.sign(nr[1] * cx + nr[2] * cz + nr[0] * .001) || 1; void dr;
        const N = nr.map(v => v * s2), ao = j === 2 ? 1 : .8 - .35 * (j === 0 || j === 4 ? 1 : 0); I.push([mb.vert(A, N, col, 0, null, 0, j === 0 ? .3 : ao), mb.vert(B, N, col, 0, null, 0, j === 4 ? .3 : ao)]); }
      for (let i = 0; i < n; i++) { mb.faceN(I[i][0], I[i][1], I[i + 1][1]); mb.faceN(I[i][0], I[i + 1][1], I[i + 1][0]); } }
  }
  /* pressed steel: a dish with a ring of slots */
  function pressed(mb, o, n) {
    const N = o.plate ? 18 : 14, col = o.face, mat = o.plate ? MT.metalrim : MT.gloss, r1 = o.plate ? .40 : .42, r2 = o.plate ? .57 : .535, y1 = W * (o.plate ? .56 : .36), y2 = W * (o.plate ? .62 : .44);
    mb.m(mat, () => { turned(mb, () => { mb.lathe([[.655, W * .56], [.62, W * .60], [r2, y2]], col, n); mb.lathe([[r1, y1], [.30, W * .30], [.25, W * .30], [.22, W * .46], [.12, W * .50], [0, W * .52]], col, n); });
      for (let i = 0; i < N; i++) { const a = i / N * TAU, h = TAU / N * (o.plate ? .24 : .26), p = (r, t, y) => [y, Math.cos(t) * r, Math.sin(t) * r]; // metal between two slots, with an edge folded inward on both sides
        mb.quad(p(r1, a - h, y1), p(r1, a + h, y1), p(r2, a + h, y2), p(r2, a - h, y2), [1, 0, 0], col); for (const s of [-1, 1]) { const m = [.25, -Math.sin(a) * s, Math.cos(a) * s]; mb.ao = .45; mb.quad(p(r1, a + s * h, y1), p(r2, a + s * h, y2), p(r2 + .01, a + s * h * .8, y2 - .05), p(r1 - .01, a + s * h * .8, y1 - .05), m, col); mb.ao = 1; } }
      turned(mb, () => { mb.ao = .5; mb.lathe([[r2 + .005, y2 - .05], [r2, y2]], col, n); mb.ao = 1; }); });
    if (!o.plate) { mb.m(MT.chrome, () => turned(mb, () => mb.lathe([[.215, W * .44], [.205, W * .60], [.17, W * .68], [.09, W * .73], [0, W * .74]], o.cap, 18))); }
    else mb.m(MT.metalrim, () => turned(mb, () => mb.lathe([[.17, W * .47], [.16, W * .60], [.12, W * .64], [0, W * .66]], o.cap, 16)));
  }
  function rim(mb, st, n, sp) {
    const o = S[st], lip = o.press && !o.plate ? o.face : o.face, m = lip[0] < .1 ? MT.gloss : MT.metalrim;
    turned(mb, () => { mb.m(m, () => { mb.lathe([[.70, W * .80], [.712, W * .93], [.700, W * .985], [.688, W * .985], [.676, W * .95], [.664, W * .84], [.655, W * .70]], lip, n); });
      // the inside of the barrel, seen between the spokes
      mb.m(MT.steel, () => { const c = o.side && o.side[0] < .1 ? C('#3a3d41') : C('#7d8187'), k = [1, .72, .45, .3]; [[.655, .70, .640, .20], [.640, .20, .605, -.05], [.605, -.05, .600, -.42], [.600, -.42, .625, -.72]].forEach(([a, b, d, e], i) => { mb.ao = k[i]; mb.lathe([[a, W * b], [d, W * e]], c, n); }); mb.ao = 1; }); });
    if (o.press) { pressed(mb, o, n); return; }
    const N = o.n;
    for (let k = 0; k < N; k++) { const a = k / N * TAU; if (o.split) for (const s of [-1, 1]) spoke(mb, a + s * o.split * .22, a + s * o.split * .72, o, o.w[0], o.w[1], .15, .664, o.face, o.side, sp); else spoke(mb, a, a + (o.tw || 0), o, o.w[0], o.w[1], .15, .664, o.face, o.side, sp); }
    // hub, nuts, cap
    const hy = W * o.y[0], hf = o.pock ? o.side : o.face; mb.m(hf[0] < .1 ? MT.gloss : MT.metalrim, () => turned(mb, () => { mb.lathe([[.215, hy - W * .36], [.215, hy - W * .07], [.205, hy - W * .02], [.19, hy], [.10, hy + W * .02]], hf, 20); }));
    turned(mb, () => { mb.m(MT.gloss, () => mb.lathe([[.098, hy - W * .02], [.096, hy + W * .10], [.082, hy + W * .13], [0, hy + W * .145]], o.cap, 18)); mb.m(MT.chrome, () => mb.lathe([[.062, hy + W * .136], [.056, hy + W * .15], [.034, hy + W * .152], [.028, hy + W * .142]], C('#aeb3b8'), 14)); });
    if (!sp || sp > 3) mb.m(MT.chrome, () => { for (let k = 0; k < 5; k++) { const a = (k + .5) / 5 * TAU, y = Math.cos(a) * .148, z = Math.sin(a) * .148; mb.rod([hy - W * .05, y, z], [hy + W * .06, y, z], .021, C('#7d8187'), 6, .019, 0, true); } });
  }
  /* what stays still behind the spokes */
  function hub(st) {
    const mb = new G.MB(256), o = S[st]; mb.p3 = 2;
    turned(mb, () => {
      mb.m(MT.plastic, () => { mb.ao = .3; mb.lathe([[.63, -W * .46], [.30, -W * .40], [.12, -W * .30], [0, -W * .30]], PLATE, 20); mb.ao = 1; });
      if (!(o.press && o.plate)) mb.m(MT.steel, () => { mb.lathe([[.49, -W * .20], [.49, -W * .04]], IRON.map(v => v * .6), 26); mb.ao = .85; mb.lathe([[.49, -W * .04], [.235, -W * .04]], i => i ? IRON.map(v => v * .8) : IRON, 26); mb.ao = .6; mb.lathe([[.235, -W * .04], [.225, W * .14], [.20, W * .17], [0, W * .17]], C('#4c4a47'), 20); mb.ao = 1; });
    });
    if (!o.press) mb.m(o.cal ? MT.gloss : MT.steel, () => { const c = o.cal || C('#5b5d60'), n = 6, a0 = .42, a1 = 1.18, I = []; mb.ao = .8; // caliper: a curved block gripping the disc
      for (let i = 0; i <= n; i++) { const a = L(a0, a1, i / n), y = Math.cos(a), z = Math.sin(a), P = (r, x) => [x, y * r, z * r]; I.push([P(.565, -W * .28), P(.565, W * .16), P(.545, W * .22), P(.335, W * .22), P(.315, W * .10)]); }
      const N = [[0, 1, 0], [.7, .7, 0], [1, 0, 0], [.6, -.8, 0]]; for (let i = 0; i < n; i++) { const a = L(a0, a1, (i + .5) / n), y = Math.cos(a), z = Math.sin(a); for (let j = 0; j < 4; j++) mb.quad(I[i][j], I[i + 1][j], I[i + 1][j + 1], I[i][j + 1], [N[j][0], y * N[j][1], z * N[j][1]], c); }
      for (const [i, s] of [[0, -1], [n, 1]]) { const a = i ? a1 : a0, m = [0, -Math.sin(a) * s, Math.cos(a) * s]; mb.quad(I[i][0], I[i][1], I[i][3], I[i][4], m, c); } mb.ao = 1; });
    return mb;
  }
  /* the same wheel for cars far away: a dish with light and dark wedges */
  function plain(mb, st) {
    const o = S[st], n = 16, N = o.press ? 14 : o.n * 2; tyre(mb, n, true); const fc = o.face.map(v => v * (o.press ? .9 : .8)), dk = C('#0b0b0c');
    mb.m(fc[0] < .1 ? MT.gloss : MT.steel, () => turned(mb, () => { mb.lathe([[.70, W * .84], [.70, W * .96], [.655, W * .7]], fc, n); mb.lathe([[.24, W * .5], [.12, W * .6], [0, W * .62]], o.press ? o.cap : fc, 8); }));
    for (let k = 0; k < N; k++) { const a = k / N * TAU, b = (k + 1) / N * TAU, on = o.press || !(k & 1), p = (r, t, y) => [y, Math.cos(t) * r, Math.sin(t) * r], y = o.press ? W * .42 : W * .6; mb.m(on ? (fc[0] < .1 ? MT.gloss : MT.steel) : MT.plastic, () => mb.quad(p(.22, a, on ? y : W * .1), p(.22, b, on ? y : W * .1), p(.665, b, on ? W * .68 : W * .1), p(.665, a, on ? W * .68 : W * .1), [1, 0, 0], on ? fc : dk)); }
  }
  /* and in between, for cars across the street: the real rim with fewer corners, no tread or lettering */
  function middle(mb, st) { tyre(mb, 20, true); mb.p3 = 2; rim(mb, st, 18, 2); }
  /* something round and dark: all a shadow needs */
  function blank(mb) { turned(mb, () => mb.m(MT.rubber, () => mb.lathe([[0, -W], [.96, -W], [1, -W * .5], [1, W * .5], [.96, W], [0, W]], WALL, 12))); }
  let shade = null; const made = {};
  function get(st) {
    if (made[st]) return made[st]; const a = new G.MB(4096), b = new G.MB(512), c = new G.MB(2048); a.p3 = b.p3 = c.p3 = 2; tyre(a, 34); letters(a); a.p3 = 2; rim(a, st, 34); plain(b, st); middle(c, st); if (!shade) { const q = new G.MB(256); blank(q); shade = G.R.mesh(q); }
    return made[st] = { near: G.R.mesh(a), mid: G.R.mesh(c), far: G.R.mesh(b), hub: G.R.mesh(hub(st)), shade };
  }
  return { get, STYLES: Object.keys(S) };
})();
