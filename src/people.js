/* people: puts the sculpted pieces in assets_people.js together into characters and moves them.
   21 bones. Every limb is posed in a "hanging" frame: it points down -y, its front is +z, the back of the hand faces out.
   Walking and running are worked out from how far somebody really moved, and feet are kept on the ground. */
G.PEOPLE = (function () {
  const C = G.col, MT = G.MAT, MB = G.MB, NB = 21, PI = Math.PI, D2R = PI / 180, cos = Math.cos, sin = Math.sin, cl = G.clamp, sm = G.smooth;
  const mesh = {}; let BODY = {};
  /* ---------- small 3x3 maths (row major, 9 numbers) ---------- */
  const m9 = () => new Float32Array(9);
  const mul = (o, a, b) => { const a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3], a4 = a[4], a5 = a[5], a6 = a[6], a7 = a[7], a8 = a[8], b0 = b[0], b1 = b[1], b2 = b[2], b3 = b[3], b4 = b[4], b5 = b[5], b6 = b[6], b7 = b[7], b8 = b[8];
    o[0] = a0 * b0 + a1 * b3 + a2 * b6; o[1] = a0 * b1 + a1 * b4 + a2 * b7; o[2] = a0 * b2 + a1 * b5 + a2 * b8; o[3] = a3 * b0 + a4 * b3 + a5 * b6; o[4] = a3 * b1 + a4 * b4 + a5 * b7; o[5] = a3 * b2 + a4 * b5 + a5 * b8; o[6] = a6 * b0 + a7 * b3 + a8 * b6; o[7] = a6 * b1 + a7 * b4 + a8 * b7; o[8] = a6 * b2 + a7 * b5 + a8 * b8; return o; };
  const rx = (o, a) => { const c = cos(a), s = sin(a); o[0] = 1; o[1] = 0; o[2] = 0; o[3] = 0; o[4] = c; o[5] = -s; o[6] = 0; o[7] = s; o[8] = c; return o; };
  const ry = (o, a) => { const c = cos(a), s = sin(a); o[0] = c; o[1] = 0; o[2] = s; o[3] = 0; o[4] = 1; o[5] = 0; o[6] = -s; o[7] = 0; o[8] = c; return o; };
  const rz = (o, a) => { const c = cos(a), s = sin(a); o[0] = c; o[1] = -s; o[2] = 0; o[3] = s; o[4] = c; o[5] = 0; o[6] = 0; o[7] = 0; o[8] = 1; return o; };
  const t1 = m9(), t2 = m9(), t3 = m9(), t4 = m9(), t5 = m9();
  /* turn y, then tip x, then roll z */
  const yxz = (o, y, x, z) => mul(o, mul(t5, ry(t1, y), rx(t2, x)), rz(t3, z));
  const v3 = (m, x, y, z) => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  /* frame of a limb that points along d with its front toward f */
  const frame = (o, d, f) => { const Y = [-d[0], -d[1], -d[2]]; let k = dot(f, Y), Z = nrm([f[0] - Y[0] * k, f[1] - Y[1] * k, f[2] - Y[2] * k]); const X = cross(Y, Z); o[0] = X[0]; o[3] = X[1]; o[6] = X[2]; o[1] = Y[0]; o[4] = Y[1]; o[7] = Y[2]; o[2] = Z[0]; o[5] = Z[1]; o[8] = Z[2]; return o; };
  const of4 = m => new Float32Array([m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]]);

  /* ---------- skeleton ---------- */
  const PAR = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 2, 9, 10, 11, 0, 13, 14, 15, 0, 17, 18, 19];
  const mir = p => [-p[0], p[1], p[2]];
  function skeleton(d, fem) {
    const hip = [.094, .925, -.004], kn = [.103, .505, .010], an = [.107, .090, -.024], ba = [.113, .030, .112];
    const J = [[0, .93, 0], [0, 1.03, -.01], [0, 1.19, -.015], [0, 1.455, -.028], [0, 1.585, -.008], d.sh, d.el, d.wr, d.kn, mir(d.sh), mir(d.el), mir(d.wr), mir(d.kn), hip, kn, an, ba, mir(hip), mir(kn), mir(an), mir(ba)];
    const D = (dir, s) => { const t = nrm(add([0, 0, 1], dir, -dir[2])), n = cross(t, dir), c = [[0, -1, 0], [0, 0, 1], [s, 0, 0]], b = [dir, t, s > 0 ? n : [-n[0], -n[1], -n[2]]], o = m9(); if (s < 0) b[2] = cross(dir, t); for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) o[r * 3 + q] = c[0][r] * b[0][q] + c[1][r] * b[1][q] + c[2][r] * b[2][q]; return o; };
    const len = (a, b) => Math.hypot(...sub(a, b));
    return { J, D1L: D(d.d1, 1), D2L: D(d.d2, 1), D1R: D(mir(d.d1), -1), D2R: D(mir(d.d2), -1), a1: len(d.sh, d.el), a2: len(d.el, d.wr), l1: len(hip, kn), l2: len(kn, an), fem };
  }

  /* ---------- pieces ---------- */
  const [SKIN, FACE, TOP, TOP2, BOTTOM, DENIM, SHOE, SOLE, LACE, HAIR, HAT, METAL, PRF, PRB, LEATHER, PLASTIC] = [...Array(16).keys()];
  /* colour slots per person: 0 skin 1 top 2 bottom 3 shoes 4 hair 5 accent 6 soles and laces 7 plain white */
  const LOOK = { [SKIN]: ['skin', 0], [FACE]: ['face', 0], [TOP]: ['cloth', 1], [TOP2]: ['cloth', 5], [BOTTOM]: ['denim', 2], [SHOE]: ['plastic', 3], [SOLE]: ['rubber', 6], [LACE]: ['cloth', 6], [HAIR]: ['curl', 4], [HAT]: ['cloth', 5], [METAL]: ['chrome', 7, '#b8bcc0'], [PRF]: ['print', 1], [PRB]: ['print', 1], [LEATHER]: ['plastic', 7, '#0d0d0e'], [PLASTIC]: ['gloss', 7, '#111214'] };
  const raw = {};
  function unpack(s) { const t = atob(s), n = t.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = t.charCodeAt(i); return new DataView(u.buffer); }
  const SW = [0, 1, 2, 3, 4, 9, 10, 11, 12, 5, 6, 7, 8, 17, 18, 19, 20, 13, 14, 15, 16];
  function make(name, o = {}) {
    const src = raw[name] || (raw[name] = G.PEOPLEDATA.parts[name].map(unpack)), key = o.key || name;
    return mesh[key] = src.map(d => {
      const nv = d.getUint16(0, true), ni = d.getUint32(2, true), buf = new ArrayBuffer(nv * 2 * 40), f = new Float32Array(buf), B = new Uint8Array(buf), I8 = new Int8Array(buf), idx = new Uint16Array(ni * 2);
      for (let s = 0; s < 2; s++) for (let i = 0; i < nv; i++) {
        const p = 6 + i * 22, v = s * nv + i, k = v * 10, h = v * 40, sx = s ? -1 : 1, id = d.getUint8(p + 10), L = LOOK[id], mt = MT[(o.mat && o.mat[id]) || L[0]], c = L[2] ? C(L[2]) : null;
        f[k] = d.getInt16(p, true) / 32767 * 2 * sx; f[k + 1] = d.getInt16(p + 2, true) / 32767 * 2; f[k + 2] = d.getInt16(p + 4, true) / 32767 * 2;
        let U = d.getInt16(p + 18, true) / 32767 * 4, V = d.getInt16(p + 20, true) / 32767 * 4, pg = 0;
        const r = id === FACE ? o.face : id === PRF || id === PRB ? o.print : null;
        if (r) { if (s) U = 1 - U; if (id === PRB) U = 1 - U; U = r.uv[0] + (r.uv[2] - r.uv[0]) * cl(U, .02, .98); V = r.uv[1] + (r.uv[3] - r.uv[1]) * cl(V, .02, .98); pg = r.p; } else { const T = G.TILE[mt] || 1; U /= T; V /= T; }
        f[k + 3] = U; f[k + 4] = V; I8[h + 20] = d.getInt8(p + 6) * sx; I8[h + 21] = d.getInt8(p + 7); I8[h + 22] = d.getInt8(p + 8); B[h + 23] = d.getUint8(p + 9);
        for (let q = 0; q < 3; q++) B[h + 24 + q] = c ? Math.sqrt(c[q]) * 255 : 255; B[h + 27] = 0; B[h + 28] = mt; B[h + 29] = L[1]; B[h + 30] = pg; B[h + 31] = 0;
        let w0 = 255; for (let q = 0; q < 4; q++) { const j = d.getUint8(p + 11 + q); B[h + 32 + q] = s ? SW[j] : j; if (q) { const w = d.getUint8(p + 14 + q); B[h + 36 + q] = w; w0 -= w; } } B[h + 36] = w0;
      }
      const q0 = 6 + nv * 22; for (let i = 0; i < ni; i += 3) { const a = d.getUint16(q0 + i * 2, true), b = d.getUint16(q0 + i * 2 + 2, true), c = d.getUint16(q0 + i * 2 + 4, true); idx[i] = a; idx[i + 1] = b; idx[i + 2] = c; idx[ni + i] = a + nv; idx[ni + i + 1] = c + nv; idx[ni + i + 2] = b + nv; }
      return G.R.mesh({ buf, idx, bb: [-.7, 0, -.4, .7, 1.95, .4], stride: 40 });
    });
  }
  /* something hard fixed to one bone, built in the standing pose */
  function rigid(name, bone, fn, lo) {
    const one = q => { const mb = new MB(512); mb.p1 = 7; fn(mb, q); const d = mb.data(), n = d.buf.byteLength / 32, buf = new ArrayBuffer(n * 40), A = new Uint8Array(d.buf), B = new Uint8Array(buf); for (let i = 0; i < n; i++) { B.set(A.subarray(i * 32, i * 32 + 32), i * 40); B[i * 40 + 29] = 7; B[i * 40 + 32] = bone; B[i * 40 + 36] = 255; } return G.R.mesh({ buf, idx: d.idx, bb: [-.7, 0, -.7, .7, 1.95, .7], stride: 40 }); };
    const a = one(0); mesh[name] = [a, lo ? one(1) : a, lo ? one(1) : a];
  }
  /* picture on a rigid piece: same as cars' pic() but through the 'print' material */
  function pic(mb, name, x, y, z, w, h, turn, e = 0) { const r = G.ART.uv(name), T = G.TILE[MT.print] || 1, u = r.uv; mb.xform(G.M4.trs(x, y, z, turn), () => { mb.mat = MT.print; mb.p2 = r.p; mb.p3 = 1; const q = (X, Y, U, V) => mb.vert([X, Y, 0], [0, 0, 1], [1, 1, 1], e, U * T, V * T), a = q(-w / 2, -h / 2, u[0], u[3]), b = q(w / 2, -h / 2, u[2], u[3]), c = q(w / 2, h / 2, u[2], u[1]), d = q(-w / 2, h / 2, u[0], u[1]); mb.faceN(a, b, c); mb.faceN(a, c, d); mb.mat = 0; mb.p2 = 0; mb.p3 = 0; }); }
  const HEADS = [['head0', 0], ['head0', 2], ['head1', 1], ['head1', 5], ['head3', 0], ['head3', 1], ['head2', 3], ['head2', 4]];
  function build() {
    BODY.M = skeleton(G.PEOPLEDATA.M, false); BODY.F = skeleton(G.PEOPLEDATA.F, true);
    HEADS.forEach(([h, f], i) => make(h, { key: 'H' + i, face: G.ART.uv('face' + f) }));
    for (const h of ['h_fade', 'h_afro', 'h_locs', 'h_cap', 'h_bean', 'h_puff']) make(h); for (const h of ['h_long', 'h_short']) make(h, { mat: { [HAIR]: 'strand' } });
    for (const t of ['tee_m', 'hood_m', 'puff_m', 'cop_m', 'tee_f', 'hood_f', 'tank_f', 'legs_m', 'arms_m', 'hand_m', 'legs_f', 'arms_f', 'hand_f', 'bust_f', 'snkr', 'boot']) make(t, t.startsWith('puff') ? { mat: { [TOP]: 'plastic' } } : {});
    for (const b of ['jean_m', 'jean_f']) { make(b); make(b, { key: b.replace('jean', 'slac'), mat: { [BOTTOM]: 'cloth' } }); } for (const b of ['shor_m', 'shor_f']) make(b, { mat: { [BOTTOM]: 'cloth' } });
    for (let i = 0; i < 4; i++) for (const g of ['m', 'f']) if (i !== 2) make('tee_' + g + '_pf', { key: 'pr' + i + g, print: G.ART.uv('pr' + i) }); make('cop_m_pb', { key: 'prcop', print: G.ART.uv('pr2') });
    // delivery backpack: a stiff insulated box with straps
    rigid('bag', 2, (b, lo) => { const red = C('#b8190e'), dk = C('#141416'); b.m(MT.cloth, () => { b.bbox(0, .985, -.325, .43, .47, .33, red, lo ? .01 : .028); b.bbox(0, 1.44, -.325, .445, .05, .345, C('#8f130b'), .014); });
      if (!lo) { b.m(MT.cloth, () => { for (const s of [-1, 1]) { b.tube([[s * .12, 1.40, -.165], [s * .125, 1.515, -.075], [s * .13, 1.505, .035], [s * .135, 1.40, .108], [s * .15, 1.22, .118], [s * .172, 1.09, .03], [s * .165, 1.05, -.12]], .017, dk, 5); } b.bbox(0, 1.02, -.158, .30, .38, .02, dk, .008); b.tube([[-.07, 1.485, -.33], [-.05, 1.525, -.33], [.05, 1.525, -.33], [.07, 1.485, -.33]], .009, dk, 5); }); b.m(MT.gloss, () => { b.box(0, 1.405, -.4925, .40, .012, .004, C('#c9ccd0')); for (const x of [-.216, .216]) b.box(x, 1.045, -.325, .004, .014, .30, C('#c9ccd0')); }); }
      pic(b, 'bag', 0, 1.215, -.4915, .36, .18, PI); pic(b, 'bag', .2165, 1.215, -.325, .27, .135, PI / 2); pic(b, 'bag', -.2165, 1.215, -.325, .27, .135, -PI / 2); }, true);
    const J = BODY.M.J, w = J[11], k = J[12], u = nrm(sub(k, w)), hc = add(w, u, .085);
    rigid('phone', 11, b => { const m = new Float32Array(16), n = nrm([.68, .72, .13].map((v, i) => i === 0 ? -v : v)), T = [0, 0, 1]; const Y = u.map(v => -v), t = nrm(sub(T, Y.map(v => v * dot(T, Y)))), x = cross(Y, t); m.set([...x, 0, ...Y, 0, ...t, 0, hc[0] - x[0] * .0, hc[1], hc[2], 1]); void n; b.xform(m, () => { b.at(.024, -.012, .004, PI / 2, () => { b.m(MT.gloss, () => b.bbox(0, -.075, 0, .072, .150, .008, C('#0c0c0e'), .003)); b.p3 = 1; b.m(MT.lens, () => b.quad([-.033, -.07, .0045], [.033, -.07, .0045], [.033, .07, .0045], [-.033, .07, .0045], [0, 0, 1], C('#cfe4ff'), .30)); b.p3 = 0; }); }); });
    rigid('chain', 2, b => { const P = []; for (let i = 0; i <= 22; i++) { const a = i / 22 * 2 * PI; P.push([sin(a) * .082, 1.452 - (1 + cos(a)) * .046 + .0, -.016 + cos(a) * .098 + (cos(a) > 0 ? .022 * cos(a) : 0)]); } b.m(MT.chrome, () => b.tube(P, .0036, C('#e0b050'), 4)); });
    rigid('glasses', 4, b => { b.m(MT.gloss, () => { for (const s of [-1, 1]) { const P = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * 2 * PI; P.push([s * .0325 + cos(a) * .024, 1.6735 + sin(a) * .0175, .094 - Math.abs(cos(a) * s + 1) * .003]); } b.tube(P, .0021, C('#0c0c0d'), 4); b.rod([s * .056, 1.678, .088], [s * .0775, 1.676, -.004], .0019, C('#0c0c0d'), 4); } b.rod([-.0095, 1.677, .0955], [.0095, 1.677, .0955], .0019, C('#0c0c0d'), 4); }); });
    // a thick one that hangs over a hoodie
    rigid('rope', 2, b => { const P = [], gold = C('#e8b848'); const H = [[0, 1.288, .170], [.030, 1.300, .169], [.062, 1.345, .162], [.086, 1.412, .142], [.098, 1.470, .098], [.098, 1.512, .030], [.066, 1.520, -.050], [0, 1.512, -.088]], K = H.concat(H.slice(1, -1).reverse().map(p => [-p[0], p[1], p[2]])), n = K.length;
      for (let i = 0; i <= 40; i++) { const u = i / 40 * n, k = Math.floor(u) % n, t = u - Math.floor(u), q = j => K[(k + j + n) % n]; P.push([0, 1, 2].map(j => { const a = q(-1)[j], b = q(0)[j], c = q(1)[j], d = q(2)[j]; return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); })); } b.m(MT.chrome, () => { b.tube(P, .0052, gold, 6); for (let i = 0; i < 40; i++) { const p = P[i]; b.sphere(p[0], p[1], p[2], .0068, .0058, .0068, gold, 6, 4); } b.xform(G.M4.mul(G.M4.T(0, 1.272, .172), G.M4.Rx(-.12)), () => { b.bbox(0, -.020, 0, .034, .040, .007, gold, .003); b.bbox(0, -.010, .004, .018, .020, .004, C('#fff2c8'), .002); }); }); });
    rigid('shades', 4, b => { const k = C('#0b0b0c'); b.m(MT.gloss, () => { for (const s of [-1, 1]) { const P = [], q = i => { const a = i / 14 * 2 * PI, ca = cos(a), sa = sin(a); return [s * .0335 + Math.sign(ca) * Math.pow(Math.abs(ca), .7) * .0275, 1.6745 + Math.sign(sa) * Math.pow(Math.abs(sa), .7) * .0195, .096 - Math.abs(ca * s + 1) * .0045]; }; for (let i = 0; i <= 14; i++) P.push(q(i)); b.tube(P, .0024, k, 4); const m = [s * .0335, 1.6745, .0935]; for (let i = 0; i < 14; i++) { const A = b.vert(m, [0, 0, 1], C('#0a0c10')), B = b.vert(q(i), [s * .2, 0, 1], C('#0a0c10')), D = b.vert(q(i + 1), [s * .2, 0, 1], C('#0a0c10')); b.faceN(A, B, D); } b.rod([s * .060, 1.681, .088], [s * .0785, 1.677, -.004], .0026, k, 4); } b.rod([-.008, 1.680, .0965], [.008, 1.680, .0965], .0026, k, 4); }); });
    for (const n in raw) delete raw[n]; G.PEOPLEDATA = null;
  }

  /* ---------- who wears what ---------- */
  /* skin in linear light, dark to light */
  const SKINS = [[.050, .029, .021], [.068, .040, .028], [.088, .052, .036], [.115, .068, .046], [.150, .090, .060], [.205, .128, .087], [.300, .195, .137], [.420, .290, .215], [.500, .355, .270]];
  const TOPS = ['#17181b', '#d9d9d6', '#7a1414', '#1e3566', '#2c4a30', '#6f624a', '#4a1f4e', '#a87a1c', '#47484d', '#1e6a70', '#a8501c', '#8f8f8c', '#20304a', '#5a1420'];
  const JEANS = ['#22304e', '#1a2338', '#3c5478', '#15161a', '#4a5a74', '#2b2c30'], SLACK = ['#17181b', '#4c4030', '#6a6250', '#26282c', '#3a3f38', '#7a7060'];
  function randomLook(r, o = {}) {
    const p = a => a[Math.floor(r() * a.length)], fem = o.fem != null ? o.fem : r() < .42, jean = r() < .62, sk = Math.floor(Math.pow(r(), 1.35) * SKINS.length), grey = r() < .1, light = sk > 6;
    const L = { fem, skin: SKINS[sk], shirt: C(p(TOPS)), pants: C(jean ? p(JEANS) : p(SLACK)), shoes: C(p(['#e4e4e2', '#e4e4e2', '#18181a', '#9a9a98', '#7a1414', '#243a66'])), hair: C(grey ? '#6a6a6a' : light ? p(['#1c120c', '#3a2414', '#6a4a2a', '#8a6a3a']) : p(['#0b0908', '#0d0a09', '#120d0a', fem ? '#3a1a12' : '#0b0908'])), accent: C(p(['#17181b', '#7a1414', '#1e3566', '#d9d9d6', '#2c4a30'])), sole: C('#dcdcd8'), cap: null, s: (fem ? .935 : 1) * (.955 + r() * .085) };
    L.head = fem ? 6 + Math.floor(r() * 2) : Math.floor(r() * 6);
    const h = r(); L.hs = fem ? (light ? 'h_long' : h < .42 ? 'h_long' : h < .72 ? 'h_puff' : h < .88 ? 'h_locs' : 'h_afro') : light ? (h < .7 ? 'h_short' : h < .9 ? 'h_cap' : 'bald') : h < .38 ? 'h_fade' : h < .56 ? 'h_locs' : h < .66 ? 'h_afro' : h < .82 ? 'h_cap' : h < .93 ? 'h_bean' : 'bald';
    if (L.hs === 'h_cap' || L.hs === 'h_bean') L.cap = L.accent;
    const t = r(); L.top = fem ? (t < .42 ? 'tee' : t < .78 ? 'hood' : 'tank') : t < .42 ? 'tee' : t < .78 ? 'hood' : 'puff'; L.print = L.top === 'tee' && r() < .5 ? [0, 1, 3][Math.floor(r() * 3)] : null;
    const b = r(); L.bot = b < .2 ? 'shor' : jean ? 'jean' : 'slac'; L.chain = !fem && r() < .22; L.glasses = r() < .12; L.sty = r(); return L;
  }
  function parts(L, extra) {
    const g = L.fem ? '_f' : '_m', N = ['H' + (L.head != null ? L.head : 0)];
    if (L.hs && L.hs !== 'bald') N.push(L.hs); const top = L.top || 'hood';
    if (top === 'cop') { N.push('cop_m', 'arms_m', 'prcop'); } else { N.push(top + g); if (top === 'tank') N.push('bust_f', 'arms_f'); else N.push(top === 'tee' ? 'arms' + g : 'hand' + g); if (top === 'tee' && L.print != null) N.push('pr' + L.print + g[1]); }
    N.push((L.bot || 'jean') + g); if (L.bot === 'shor') N.push('legs' + g); N.push(L.boots ? 'boot' : 'snkr');
    if (L.bag) N.push('bag'); if (L.chain && top !== 'puff') N.push('chain'); if (L.glasses) N.push('glasses'); if (L.shades) N.push('shades'); if (L.rope) N.push('rope'); if (extra) N.push(...extra); return N;
  }
  const SITS = [{ pit: -4, s1: 14, s2: 10, nk: -4, hd: 6 }, { pit: -14, s1: -4, s2: 4, nk: 4, hd: 6 }, { pit: 2, s1: 24, s2: 12, nk: -10, hd: -2 }];
  /* on a bench: y is the ground, the seat is 48 cm up */
  function seated(x, y, z, h, s, k, t) {
    const S0 = Math.sin(h), C0 = Math.cos(h), at = (r, u, f) => [x + C0 * r + S0 * f, y + u, z - S0 * r + C0 * f], rot = ry(m9(), h), up = v3(rot, 0, .2, 1), P0 = SITS[k], b = sin(t * 1.5) * .8;
    const foot = (r, f, yw, tp) => ({ p: at(r, .09 * s, f), F: mul(m9(), ry(m9(), h + yw), rx(m9(), tp)), pole: add(up, v3(rot, r * 1.6, 0, 0)) });
    const feet = k === 1 ? [foot(.12, .62, .12, 0), foot(-.02, .58, -.2, 0)] : [foot(.15, .40, .2, 0), foot(-.15, .40 - k * .05, -.2, 0)];
    const ik = k === 0 ? { L: { p: at(.15, .66, .34), pole: at(.8, -.4, -.6).map((v, i) => v - [x, y, z][i]), palm: [0, -1, 0], curl: .4 }, R: { p: at(-.15, .66, .34), pole: at(-.8, -.4, -.6).map((v, i) => v - [x, y, z][i]), palm: [0, -1, 0], curl: .4 } }
      : k === 1 ? { L: { p: at(.52, .93, -.16), pole: at(.4, -.6, -1).map((v, i) => v - [x, y, z][i]), palm: [0, 1, 0], curl: .3 }, R: { p: at(-.13, .66, .26), pole: at(-.8, -.4, -.6).map((v, i) => v - [x, y, z][i]), palm: [0, -1, 0], curl: .4 } } : null;
    return { ride: { rot, hip: at(0, .565 * s, -.05 - (k === 1 ? 0 : .03)), feet, pose: { ...P0, s2: P0.s2 + b, Lc: 30, Rc: 30, hdy: sin(t * .33) * 24, nky: sin(t * .33) * 12 } }, ik };
  }
  const lodOf = new Map();
  function setOf(L, l, phone) { const k = (phone ? 8 : 0) + l, c = L._p || (L._p = []); if (c[k]) return c[k]; const N = parts(L, phone ? ['phone'] : null); return c[k] = N.filter(n => l < 2 || !/^(chain|rope|glasses|shades|phone|pr\d|H?_never)/.test(n)).map(n => { if (!mesh[n]) throw new Error('no piece ' + n); return mesh[n][l]; }); }
  function palette(L) { if (L._c) return L._c; const w = [1, 1, 1], dye = c => { const l = c[0] * .25 + c[1] * .65 + c[2] * .1; return c.map(v => (v * .66 + l * .34) * .86 + .004); }, P = [L.skin, dye(L.shirt), dye(L.pants), dye(L.shoes || w), L.hair || w, dye(L.cap || L.accent || w), dye(L.sole || C('#dcdcd8')), w], a = new Float32Array(32); P.forEach((c, i) => { a[i * 4] = c[0]; a[i * 4 + 1] = c[1]; a[i * 4 + 2] = c[2]; a[i * 4 + 3] = 1; }); return L._c = a; }

  /* ---------- poses: a list of angles in degrees ---------- */
  const K = { y: 0, pit: 1, rol: 2, yaw: 3, s1: 4, s1y: 5, s1r: 6, s2: 7, s2y: 8, s2r: 9, nk: 10, nky: 11, hd: 12, hdy: 13, hdr: 14, Lf: 15, La: 16, Lt: 17, Le: 18, Lp: 19, Lw: 20, Lc: 21, Rf: 22, Ra: 23, Rt: 24, Re: 25, Rp: 26, Rw: 27, Rc: 28, lf: 29, la: 30, lt: 31, lk: 32, lh: 33, lo: 34, rf: 35, ra: 36, rt: 37, rk: 38, rh: 39, ro: 40, gnd: 41, NP: 42 };
  const NP = K.NP, set = (p, o) => { for (const k in o) p[K[k]] = o[k]; return p; }, bump = (x, c, w) => { let d = x - c; d -= Math.round(d); return Math.exp(-d * d / (w * w)); };
  function gait(p, ph, v, L, o = {}) {
    const run = sm(2.6, 4.4, v), g = cl(v / 1.15, 0, 1), w = 1 - run, st = L.sty != null ? L.sty : .5, sw = (.8 + st * .5) * (o.arms != null ? o.arms : 1);
    for (const s of [0, 1]) {
      const f = ph + s * .5, c = cos(f * 2 * PI), H = w * (7 + 21 * c) + run * (18 + 37 * cos((f + .03) * 2 * PI)), k = w * (6 + 13 * bump(f, .13, .1) + 55 * bump(f, .72, .125)) + run * (22 + 20 * bump(f, .13, .1) + 78 * bump(f, .68, .16)), a = w * (-7 * bump(f, .06, .05) + 9 * bump(f, .42, .15) - 20 * bump(f, .62, .08)) + run * (12 * bump(f, .2, .13) - 30 * bump(f, .42, .1) - 8 * bump(f, .75, .2)), t = w * 28 * bump(f, .57, .08) + run * 25 * bump(f, .4, .08);
      const i = s ? K.rf : K.lf; p[i] = H * g; p[i + 1] = 1.5; p[i + 2] = 6; p[i + 3] = k * g + 3 * (1 - g); p[i + 4] = a * g + (1 - g) * 2; p[i + 5] = t * g;
      const j = s ? K.Rf : K.Lf, b = -c; p[j] = (w * (3 + 20 * b * sw) + run * (8 + 40 * b)) * g; p[j + 1] = 8 + run * 6 + (1 - w) * 3; p[j + 2] = w * 8 + run * 22; p[j + 3] = 14 + w * (10 + 12 * Math.max(0, b)) * g + run * (78 + 14 * b); p[j + 4] = 6 + run * 6; p[j + 5] = 0; p[j + 6] = 26 + run * 26;
    }
    const s1 = sin(ph * 2 * PI), c1 = cos(ph * 2 * PI);
    p[K.y] = run * g * .055 * Math.abs(sin((ph + .12) * 2 * PI)); p[K.pit] = 0; p[K.rol] = -s1 * 2.4 * g; p[K.yaw] = -c1 * 5 * g; p[K.s1] = 2 + run * 9; p[K.s1y] = c1 * 5 * g; p[K.s1r] = s1 * 2 * g; p[K.s2] = 1 + run * 5; p[K.s2y] = c1 * 7 * g * (1 + run * .6); p[K.s2r] = 0; p[K.nk] = -run * 5; p[K.nky] = -c1 * 4 * g; p[K.hd] = -run * 7 + st * 3; p[K.hdy] = -c1 * 3 * g; p[K.hdr] = 0; p[K.gnd] = 1; return p;
  }
  function stand(p, t, L) { const s = L.sty || 0, b = sin(t * 1.5 + s * 9), w = sin(t * .23 + s * 20), k = sm(-.35, .35, w) * 2 - 1;
    set(p, { y: 0, pit: 0, rol: k * 2.6, yaw: k * 4, s1: 1.5, s1y: 0, s1r: -k * 3, s2: 1 + b * .8, s2y: w * 3, s2r: -k * 1.2, nk: 1, nky: w * 5, hd: 2, hdy: sin(t * .31 + s * 5) * 9, hdr: k, Lf: 2 + w * 2, La: 9 - k, Lt: 10, Le: 15 + b, Lp: 6, Lw: 2, Lc: 30, Rf: 2 - w * 2, Ra: 9 + k, Rt: 10, Re: 16 + b, Rp: 6, Rw: 2, Rc: 30, lf: 3 + (k < 0 ? -k * 9 : 0), la: 3.5 - k * 2.6, lt: 9, lk: 4 + (k < 0 ? -k * 16 : 0), lh: 1 + (k < 0 ? -k * 7 : 0), lo: 0, rf: 3 + (k > 0 ? k * 9 : 0), ra: 3.5 + k * 2.6, rt: 9, rk: 4 + (k > 0 ? k * 16 : 0), rh: 1 + (k > 0 ? k * 7 : 0), ro: 0, gnd: 1 }); return p; }
  function lie(p, o) { set(p, { y: 0, rol: 4, yaw: 0, s1: -3, s1y: 8, s1r: 6, s2: -2, s2y: 6, s2r: 0, nk: 6, nky: 24, hd: 4, hdy: 28, hdr: 0, Lf: 18, La: 62, Lt: 0, Le: 34, Lp: 20, Lw: 10, Lc: 36, Rf: -6, Ra: 38, Rt: 0, Re: 66, Rp: 10, Rw: 5, Rc: 40, lf: 8, la: 12, lt: 24, lk: 14, lh: -22, lo: 0, rf: 34, ra: 20, rt: 26, rk: 62, rh: -14, ro: 0, gnd: 0 }); p[K.pit] = o ? 88 : -88; return p; }

  /* ---------- one person on screen ---------- */
  const W = [...Array(NB)].map(m9), P = [...Array(NB)].map(() => [0, 0, 0]), S = m9(), S2 = m9(), tmp = m9(), tmp2 = m9(), cur = new Float32Array(NP);
  const IDENT = m9(); IDENT[0] = IDENT[4] = IDENT[8] = 1;
  function child(sk, b, s) { const a = PAR[b], q = sk.J[b], r = sk.J[a], w = W[a], x = (q[0] - r[0]) * s, y = (q[1] - r[1]) * s, z = (q[2] - r[2]) * s, p = P[a], o = P[b]; o[0] = p[0] + w[0] * x + w[1] * y + w[2] * z; o[1] = p[1] + w[3] * x + w[4] * y + w[5] * z; o[2] = p[2] + w[6] * x + w[7] * y + w[8] * z; return o; }
  /* bend an arm so the wrist lands on T with the hand held in frame H (or straight from the forearm) */
  function armIK(sk, s, R, T, H, pole, curl, palm) {
    const b = R ? 9 : 5, sg = R ? -1 : 1, A = child(sk, b, s), L1 = sk.a1 * s, L2 = sk.a2 * s; let d = sub(T, A), l = Math.hypot(...d); const u = nrm(d), dd = cl(l, .08, (L1 + L2) * .996), a = (dd * dd + L1 * L1 - L2 * L2) / (2 * dd), h = Math.sqrt(Math.max(0, L1 * L1 - a * a)); let v = nrm(sub(pole, u.map(q => q * dot(pole, u))));
    const E = [A[0] + u[0] * a + v[0] * h, A[1] + u[1] * a + v[1] * h, A[2] + u[2] * a + v[2] * h], Tw = [A[0] + u[0] * dd, A[1] + u[1] * dd, A[2] + u[2] * dd], e1 = nrm(sub(E, A)), e2 = nrm(sub(Tw, E));
    frame(S, e1, add(e2, v, -.02)); mul(W[b], S, R ? sk.D1R : sk.D1L); P[b + 1] = E;
    if (!H) { frame(S2, e2, palm || [0, 1, 0]); H = S2; }
    const zf = [H[2], H[5], H[8]]; frame(tmp2, e2, zf); mul(W[b + 1], tmp2, R ? sk.D2R : sk.D2L); P[b + 2] = Tw; mul(W[b + 2], H, R ? sk.D2R : sk.D2L); child(sk, b + 3, s); mul(tmp, H, rz(t4, -sg * curl)); mul(W[b + 3], tmp, R ? sk.D2R : sk.D2L);
  }
  function legIK(sk, s, R, T, F, pole) {
    const b = R ? 17 : 13, A = child(sk, b, s), L1 = sk.l1 * s, L2 = sk.l2 * s, d = sub(T, A), l = Math.hypot(...d), u = nrm(d), dd = cl(l, .2, (L1 + L2) * .998), a = (dd * dd + L1 * L1 - L2 * L2) / (2 * dd), h = Math.sqrt(Math.max(0, L1 * L1 - a * a)), v = nrm(sub(pole, u.map(q => q * dot(pole, u))));
    const Kn = [A[0] + u[0] * a + v[0] * h, A[1] + u[1] * a + v[1] * h, A[2] + u[2] * a + v[2] * h], An = [A[0] + u[0] * dd, A[1] + u[1] * dd, A[2] + u[2] * dd];
    frame(W[b], nrm(sub(Kn, A)), v); P[b + 1] = Kn; frame(W[b + 1], nrm(sub(An, Kn)), v); P[b + 2] = An; W[b + 2].set(F); child(sk, b + 3, s); W[b + 3].set(F);
  }
  const SOLE_PTS = [[15, .108, 0, -.118], [15, .112, 0, .10], [16, .118, .002, .192], [19, -.108, 0, -.118], [19, -.112, 0, .10], [20, -.118, .002, .192]];
  /* angles -> bone frames and positions. x,z: where they stand, y: height of the ground there */
  function solve(sk, p, x, y, z, h, s, act) {
    const r = D2R, up = .93 * s, rd = act.ride;
    if (rd) { mul(W[0], rd.rot, yxz(tmp, p[K.yaw] * r, p[K.pit] * r, p[K.rol] * r)); P[0] = rd.hip.slice(); }
    else { ry(t4, h); mul(W[0], t4, yxz(tmp, p[K.yaw] * r, p[K.pit] * r, p[K.rol] * r)); const lay = Math.abs(sin(p[K.pit] * r)); P[0] = [x, y + G.lerp(up, .115 * s, lay) + p[K.y] * s, z]; }
    child(sk, 1, s); mul(W[1], W[0], yxz(tmp, p[K.s1y] * r, p[K.s1] * r, p[K.s1r] * r)); child(sk, 2, s); mul(W[2], W[1], yxz(tmp, p[K.s2y] * r, p[K.s2] * r, p[K.s2r] * r)); child(sk, 3, s); mul(W[3], W[2], yxz(tmp, p[K.nky] * r, p[K.nk] * r, 0)); child(sk, 4, s); mul(W[4], W[3], yxz(tmp, p[K.hdy] * r, p[K.hd] * r, p[K.hdr] * r));
    for (const R of [0, 1]) {
      const g = R ? -1 : 1, i = R ? K.Rf : K.Lf, b = R ? 9 : 5, ik = act.ik && act.ik[R ? 'R' : 'L'];
      if (ik) { const o = ik.local ? add(P[ik.b || 2], v3(W[ik.b || 2], (ik.p[0] - sk.J[ik.b || 2][0]) * s, (ik.p[1] - sk.J[ik.b || 2][1]) * s, (ik.p[2] - sk.J[ik.b || 2][2]) * s)) : ik.p, pl = ik.pole ? (ik.local ? v3(W[2], ...ik.pole) : ik.pole) : v3(W[2], g * .7, -.6, -.45); armIK(sk, s, R, o, ik.H || (ik.hd ? frame(m9(), nrm(v3(W[ik.b || 2], ...ik.hd)), v3(W[ik.b || 2], ...ik.hz)) : null), pl, ik.curl != null ? ik.curl : 1.2, ik.palm ? (ik.local ? v3(W[2], ...ik.palm) : ik.palm) : null); continue; }
      child(sk, b, s); mul(S, W[2], mul(tmp, mul(tmp2, rx(t1, -p[i] * r), rz(t2, g * p[i + 1] * r)), ry(t3, g * -p[i + 2] * r))); mul(W[b], S, R ? sk.D1R : sk.D1L); child(sk, b + 1, s);
      mul(S2, S, mul(tmp, rx(t1, -p[i + 3] * r), ry(t2, g * -p[i + 4] * r))); mul(W[b + 1], S2, R ? sk.D2R : sk.D2L); child(sk, b + 2, s); mul(S, S2, rz(t1, -g * p[i + 5] * r)); mul(W[b + 2], S, R ? sk.D2R : sk.D2L); child(sk, b + 3, s); mul(S2, S, rz(t1, -g * p[i + 6] * r)); mul(W[b + 3], S2, R ? sk.D2R : sk.D2L);
    }
    for (const R of [0, 1]) {
      const g = R ? -1 : 1, i = R ? K.rf : K.lf, b = R ? 17 : 13, ft = rd && rd.feet[R];
      if (ft) { legIK(sk, s, R, ft.p, ft.F, ft.pole || v3(W[0], g * .22, .1, 1)); continue; }
      child(sk, b, s); mul(W[b], W[0], mul(tmp, mul(tmp2, rx(t1, -p[i] * r), rz(t2, g * p[i + 1] * r)), ry(t3, g * p[i + 2] * r))); child(sk, b + 1, s); mul(W[b + 1], W[b], rx(t1, p[i + 3] * r)); child(sk, b + 2, s); mul(W[b + 2], W[b + 1], rx(t1, -p[i + 4] * r)); child(sk, b + 3, s); mul(W[b + 3], W[b + 2], rx(t1, -p[i + 5] * r));
    }
    solve.dy = 0; if (!rd && p[K.gnd] > .01) { let lo = 1e9; for (const [b, a, c, e] of SOLE_PTS) { const j = sk.J[b], w = W[b], q = P[b][1] + (w[3] * (a - j[0]) + w[4] * (c - j[1]) + w[5] * (e - j[2])) * s; if (q < lo) lo = q; } const dy = solve.dy = (y + p[K.y] * s - lo) * p[K.gnd]; for (let b = 0; b < NB; b++) P[b] = [P[b][0], P[b][1] + dy, P[b][2]]; }
  }
  const LODD = [[8, 20], [11, 28], [16, 40]];
  /* put a person into the frame. who: an object that lives as long as they do (animation memory is kept on it).
     act: { v, down, prone, phone, cross, talk, flee, dodge, sit, lean, smoke, dance, film, cheer, weapon, aim, swing 0..1 (stab), punch, boot, guard, block,
     reload 0..1, kick, hop 0..1 (vault), squat 0..1, look:[x,y,z], ride:{...} } */
  function draw(sc, who, x, y, z, h, L, act) {
    const F = G.frameN || 0, dt = Math.min(.1, G.frameDt || 1 / 60), a = who._a || (who._a = { f: -9, ph: (L.sty || Math.random()) * 7 % 1, x, z, v: 0, h, k: '', t: 1, from: new Float32Array(NP), cur: new Float32Array(NP), m: new Float32Array(NB * 12), pm: new Float32Array(NB * 12), hy: 0, hp: 0, seed: Math.random() * 40 }), fresh = a.f !== F - 1;
    if (a.f !== F) {
      const ds = Math.hypot(x - a.x, z - a.z); if (fresh || ds > 2) { a.v = act.v || 0; a.h = h; } else { a.v += (cl(ds / Math.max(dt, .001), 0, 8) - a.v) * Math.min(1, dt * 12); const run = sm(2.6, 4.4, a.v); let turn = 0, back = 1; if (act.weapon && act.aim && ds > 1e-4) { turn = G.angDiff(h, Math.atan2(x - a.x, z - a.z)); if (Math.abs(turn) > 1.75) { back = -1; turn = G.angDiff(PI, turn); } } a.turn = (a.turn || 0) + (turn - (a.turn || 0)) * Math.min(1, dt * 9); a.ph = (a.ph + back * ds / (L.s || 1) / G.lerp(1.42, 2.75, run) + 1) % 1; } a.x = x; a.z = z;
      const T = G.simT + a.seed, sk = L.fem ? BODY.F : BODY.M, s = L.s || 1, p = cur; let key;
      if (act.sit) { const k = Math.floor((L.sty || 0) * 2.99), q = seated(x, y, z, h, s, k, T); act = Object.assign({}, act, { ride: q.ride, ik: q.ik }); if (k === 2) { act.phone = 1; act.ik = { R: { local: true, p: [-.09, 1.13, .27], pole: [-.55, -.85, -.1], hd: [.22, .70, .66], hz: [-.93, .23, .10], curl: .75 }, L: { local: true, p: [.05, 1.07, .27], pole: [.6, -.8, -.1], palm: [-.4, .8, .3], curl: .8 } }; act.ride.pose.hd = 22; act.ride.pose.hdy = act.ride.pose.nky = 0; } }
      if (act.down > 0) { key = 'down'; lie(p, act.prone); if (act.air) { const q = act.air.p, w = Math.min(1, Math.abs(Math.sin(q * D2R / 2)) * 1.6); p[K.pit] += q; p[K.lf] += (40 + sin(T * 13) * 30) * w; p[K.rf] += (30 - sin(T * 11) * 34) * w; p[K.lk] += (50 + sin(T * 9) * 30) * w; p[K.La] += sin(T * 12) * 40 * w; p[K.Ra] += (30 + sin(T * 10 + 1) * 40) * w; p[K.s1] += sin(T * 8) * 14 * w; } }
      else if (act.ride) { key = 'ride'; p.fill(0); set(p, { Lc: 80, Rc: 80 }); set(p, act.ride.pose || {}); }
      else if (act.hop != null) { key = act.vault ? 'vault' : 'hop'; stand(p, T, L); }
      else if (a.v > .22) { key = act.weapon && act.aim ? 'aimw' : 'move'; gait(p, a.ph, a.v, L, act.phone ? { arms: .4 } : {}); if (key === 'aimw' && a.turn) { const q = a.turn / D2R; p[K.yaw] += q; p[K.s1y] -= q * .5; p[K.s2y] -= q * .5; } }
      else { key = act.lean ? 'lean' : act.dance ? 'dance' : act.film ? 'film' : act.cheer ? 'cheer' : act.smoke ? 'smoke' : act.boot != null ? 'boot' : act.block ? 'block' : act.cross ? 'cross' : act.pocket ? 'pock' : act.phone ? 'phone' : act.talk ? 'talk' : act.dodge ? 'dodge' : act.weapon ? 'arm' : 'stand'; stand(p, T, L); }
      const local = {}; let ik = null;
      if (key !== 'down' && !act.ride) {
        if (act.cross && a.v < .3) { ik = { L: { local: true, p: [-.085, 1.205, .165], pole: [.8, -.7, .1], palm: [0, 1, 0], curl: .5 }, R: { local: true, p: [.075, 1.235, .195], pole: [-.8, -.7, .1], palm: [0, 1, 0], curl: .4 } }; p[K.s2] += 3; p[K.hd] -= 2; }
        else if (act.pocket && a.v < 2) { ik = { L: { local: true, b: 0, p: [.205, .985, .045], pole: [.55, .1, -.9], palm: [-.3, .1, 1], curl: .5 }, R: { local: true, b: 0, p: [-.205, .985, .045], pole: [-.55, .1, -.9], palm: [.3, .1, 1], curl: .5 } }; }
        if (act.phone) { (ik = ik || {}).R = { local: true, p: [-.075, 1.215, .235], pole: [-.55, -.85, -.1], hd: [.22, .70, .66], hz: [-.93, .23, .10], curl: .75 }; p[K.hd] = 22; p[K.nk] = 12; p[K.hdy] = -4; p[K.nky] = -3; if (act.phone === 2) { ik.R = { local: true, b: 4, p: [-.128, 1.575, .035], pole: [-.75, -.6, .25], hd: [.22, .95, -.10], hz: [-.1, -.1, -.95], curl: .7 }; p[K.hd] = 2; p[K.nk] = 2; p[K.hdy] = 8; } }
        if (act.talk && !act.phone && a.v < .3) { const q = T * 2.1, u = sin(q) * .5 + sin(q * 1.7 + 1) * .5, w = Math.max(0, sin(q * .43)); (ik = ik || {}).R = { local: true, p: [-.19 - u * .05, 1.13 + w * .12 + u * .05, .25 + w * .05], pole: [-.5, -.8, -.3], palm: [.5, .8, .2], curl: .35 }; p[K.hd] += u * 4; p[K.s2y] += u * 4; if (w > .4) ik.L = { local: true, p: [.2 + u * .04, 1.12 + w * .1 - u * .04, .22], pole: [.5, -.8, -.3], palm: [-.5, .8, .2], curl: .35 }; }
        if (act.flee) { p[K.s1] += 6; p[K.hd] -= 4; if ((L.sty || 0) > .55) { ik = { L: { local: true, b: 4, p: [.12, 1.72 + sin(T * 9) * .02, -.02], pole: [.9, .1, .3], palm: [-.6, .2, .5], curl: .5 }, R: { local: true, b: 4, p: [-.12, 1.72 - sin(T * 9) * .02, -.02], pole: [-.9, .1, .3], palm: [.6, .2, .5], curl: .5 } }; } }
        if (act.dodge) { p[K.s1] = -12; p[K.s2] = -8; p[K.lf] = 22; p[K.lk] = 34; ik = { L: { local: true, p: [.26, 1.44, .34], pole: [.9, -.5, 0], palm: [-.2, 1, 0], curl: .15 }, R: { local: true, p: [-.26, 1.40, .36], pole: [-.9, -.5, 0], palm: [.2, 1, 0], curl: .15 } }; }
        if (act.hurt) { if (act.hurt === 2) { p[K.s1] += 20; p[K.s2] += 14; p[K.hd] += 8; p[K.yaw] += 14; set(p, { Lf: 34, La: 12, Le: 86, Rf: 30, Ra: 10, Re: 92 }); } else if (act.hurt === 3) { p[K.lf] += 26; p[K.lk] += 58; p[K.lh] += 22; p[K.rf] += 12; p[K.rk] += 40; p[K.s1] += 22; p[K.rol] -= 7; set(p, { Lf: 40, La: 30, Le: 40, Rf: 26, Ra: 26, Re: 60 }); } else { p[K.s1] = -16; p[K.s2] = -12; p[K.hd] = -14; set(p, { Lf: 40, La: 34, Le: 50, Rf: 30, Ra: 40, Re: 60 }); } }
        if (act.hands) { ik = { L: { local: true, b: 4, p: [.20, 1.78, .06], pole: [1, -.2, 0], palm: [0, 1, .2], curl: .1 }, R: { local: true, b: 4, p: [-.20, 1.78, .06], pole: [-1, -.2, 0], palm: [0, 1, .2], curl: .1 } }; }
        if (act.lean && a.v < .3) { p[K.pit] = -9; p[K.s1] = 3; p[K.hd] = 9; p[K.rol] = 0; p[K.lf] = 11; p[K.lk] = 4; p[K.rf] = 46; p[K.rk] = 84; p[K.rh] = 26; p[K.la] = p[K.ra] = 3; ik = { L: { local: true, p: [-.085, 1.205, .165], pole: [.8, -.7, .1], palm: [0, 1, 0], curl: .5 }, R: { local: true, p: [.075, 1.235, .195], pole: [-.8, -.7, .1], palm: [0, 1, 0], curl: .4 } }; }
        if (act.dance && a.v < .3) { const q = T * 7.2, b = sin(q), c2 = cos(q), hh = sin(q * .5), st = Math.floor((L.sty || 0) * 2.99); p[K.y] = -.035 - Math.abs(b) * .035; p[K.lk] = 26 + b * 13; p[K.rk] = 26 - b * 13; p[K.lf] = 14 + b * 7; p[K.rf] = 14 - b * 7; p[K.la] = p[K.ra] = 8; p[K.yaw] = hh * 16; p[K.s1y] = -hh * 12; p[K.s2y] = -hh * 12; p[K.rol] = hh * 5; p[K.s1r] = -hh * 7; p[K.hd] = 4 + Math.abs(b) * 7; p[K.lh] = 12; p[K.rh] = 12;
          ik = st === 0 ? { L: { local: true, p: [.22 + c2 * .05, 1.24 + b * .08, .26], pole: [.9, -.6, -.1], palm: [-.2, 1, .1], curl: .9 }, R: { local: true, p: [-.22 + c2 * .05, 1.24 - b * .08, .26], pole: [-.9, -.6, -.1], palm: [.2, 1, .1], curl: .9 } }
            : st === 1 ? { L: { local: true, b: 4, p: [.26 + c2 * .06, 1.86 + b * .05, .02], pole: [1, 0, 0], palm: [0, .6, .8], curl: .3 }, R: { local: true, p: [-.2, 1.12 + b * .06, .24], pole: [-.8, -.7, 0], palm: [.2, 1, 0], curl: 1 } }
            : { L: { local: true, p: [.38 + Math.abs(c2) * .08, 1.2 + b * .1, .12], pole: [.8, -.6, -.4], palm: [0, 1, .2], curl: .5 }, R: { local: true, p: [-.38 - Math.abs(c2) * .08, 1.2 - b * .1, .12], pole: [-.8, -.6, -.4], palm: [0, 1, .2], curl: .5 } }; }
        if (act.film && a.v < .3) { ik = { R: { local: true, p: [-.055, 1.41 + sin(T * 1.3) * .008, .345], pole: [-.7, -.8, -.1], hd: [.10, .93, .34], hz: [-.93, .13, .10], curl: .75 }, L: { local: true, p: [.075, 1.37 + sin(T * 1.3) * .008, .325], pole: [.7, -.8, -.1], palm: [-.6, .5, .5], curl: .9 } }; p[K.hd] = 1; p[K.hdy] = -4; p[K.nky] = 0; p[K.s2y] = 0; }
        if (act.cheer && a.v < .3) { const j = Math.abs(sin(T * 6)), w = sin(T * 9) * .05; p[K.y] = j * .05; p[K.lk] = p[K.rk] = 16 * (1 - j); p[K.lf] = p[K.rf] = 9 * (1 - j); p[K.lh] = p[K.rh] = 7; p[K.s1] = -3; p[K.hd] = -7; ik = { L: { local: true, b: 4, p: [.27 + w, 1.95, .05], pole: [1, -.1, 0], palm: [0, .3, 1], curl: .2 }, R: { local: true, b: 4, p: [-.27 + w, 1.93, .05], pole: [-1, -.1, 0], palm: [0, .3, 1], curl: (L.sty || 0) > .5 ? 1.7 : .2 } }; }
        if (act.smoke && a.v < .3) { const q = sm(.25, .8, sin(T * .75)); (ik = ik || {}).R = { local: true, b: q > .5 ? 4 : 2, p: q > .5 ? [-.055, 1.60 - (1 - q) * .30, .155 + (1 - q) * .16] : [-.17 + q * .1, 1.10 + q * .35, .26], pole: [-.75, -.7, -.05], palm: [.7, .5, -.3], curl: .55 }; p[K.hd] += q > .5 ? -5 : 2; }
        if (act.boot != null) { const t = act.boot, up = sm(0, .28, t), ex = sm(.24, .44, t) * (1 - sm(.52, .72, t)), dn = 1 - sm(.7, 1, t), g = up * dn; p[K.pit] = -13 * g; p[K.yaw] = 14 * g; p[K.rf] = 74 * g + 12 * ex; p[K.rk] = 96 * g * (1 - ex) + 8 * ex; p[K.rh] = 20 * ex; p[K.lk] = 14 * g; p[K.lf] = 2; p[K.s1] = 2 - 6 * ex; ik = { L: { local: true, p: [.20, 1.30, .25], pole: [.8, -.7, 0], palm: [0, 1, 0], curl: 1.7 }, R: { local: true, p: [-.24, 1.22, .10], pole: [-.8, -.6, -.3], palm: [0, 1, 0], curl: 1.7 } }; }
        if (act.block) { ik = { L: { local: true, p: [.075, 1.50, .235], pole: [.75, -.7, .1], palm: [0, .1, -1], curl: 1.7 }, R: { local: true, p: [-.075, 1.49, .215], pole: [-.75, -.7, .1], palm: [0, .1, -1], curl: 1.7 } }; p[K.s1] += 9; p[K.nk] += 5; p[K.hd] += 5; p[K.lk] = p[K.rk] = 20; p[K.lf] = 18; p[K.rf] = 4; }
        if (act.punch != null) { const t = act.punch, e = t < .35 ? sm(0, .35, t) : 1 - sm(.45, 1, t), R = act.fist !== 'L', g = R ? -1 : 1, G1 = { local: true, p: [g * .13, 1.36, .24], pole: [g * .7, -.8, 0], palm: [0, 1, 0], curl: 1.7 }, H1 = { local: true, p: [G.lerp(g * .15, g * .02, e), G.lerp(1.34, 1.44, e), G.lerp(.2, .60, e)], pole: [g * .8, -.6, 0], palm: [g * -.8 * e, 1, 0], curl: 1.7 }; ik = R ? { R: H1, L: Object.assign(G1, { p: [.13, 1.36, .24], pole: [.7, -.8, 0] }) } : { L: H1, R: Object.assign(G1, { p: [-.13, 1.36, .24], pole: [-.7, -.8, 0] }) }; p[K.s2y] += g * -28 * e + g * 12; p[K.s1y] += g * -12 * e; p[K.s1] += 6 * e; }
        else if (act.guard) { ik = { L: { local: true, p: [.12, 1.38, .27], pole: [.7, -.8, 0], palm: [0, 1, 0], curl: 1.7 }, R: { local: true, p: [-.13, 1.35, .20], pole: [-.7, -.8, 0], palm: [0, 1, 0], curl: 1.7 } }; p[K.s2y] -= 14; p[K.s1] += 5; }
      }
      if (act.squat && key !== 'down' && !act.ride) { const q = cl(act.squat, 0, 1); p[K.lf] += 34 * q; p[K.rf] += 30 * q; p[K.lk] += 58 * q; p[K.rk] += 54 * q; p[K.lh] += 22 * q; p[K.rh] += 22 * q; p[K.s1] += 20 * q; p[K.hd] -= 12 * q; p[K.La] += 14 * q; p[K.Ra] += 14 * q; }
      if (act.low > .01 && key !== 'down' && !act.ride) { // down behind something: one knee on the ground, or bent legs while moving
        const q = cl(act.low, 0, 1), mv = sm(.2, .9, a.v), to = (k, v) => { p[k] += (v - p[k]) * q * (1 - mv); }; const tk = act.tuck ? 1 : 0; to(K.lf, 86 + 28 * tk); to(K.lk, 106 + 30 * tk); to(K.lh, 20 + 2 * tk); to(K.la, 9); to(K.rf, -4 + 58 * tk); to(K.rk, 98 + 44 * tk); to(K.rh, 24 + 8 * tk); to(K.ra, 6); to(K.yaw, -6);
        p[K.lf] += 34 * q * mv; p[K.rf] += 34 * q * mv; p[K.lk] += 62 * q * mv; p[K.rk] += 62 * q * mv; p[K.lh] += 26 * q * mv; p[K.rh] += 26 * q * mv; p[K.s1] += (act.aim ? 6 : 25) * q; p[K.s2] += (act.aim ? 3 : 17) * q; p[K.hd] -= (act.aim ? 6 : 14) * q; }
      if (key === 'hop') { // push off, knees up, reach for the ground
        const t = act.hop, up = sm(0, .16, t), tk = sm(.10, .42, t) * (1 - sm(.55, .9, t)), dn = sm(.6, .95, t);
        set(p, { y: 0, pit: 6 - 8 * dn, rol: 0, yaw: 0, s1: 6 + 10 * tk, s1y: 0, s1r: 0, s2: 3, s2y: 0, s2r: 0, nk: -3, nky: 0, hd: -4 - 4 * tk, hdy: 0, hdr: 0, Lf: 40 * up + 24 * tk - 30 * dn, La: 26 + 24 * tk, Lt: 14, Le: 52, Lp: 8, Lw: 4, Lc: 40, Rf: -10 * up + 50 * tk, Ra: 26 + 24 * tk, Rt: 14, Re: 48, Rp: 8, Rw: 4, Rc: 40, lf: 6 + 56 * tk + 16 * dn, la: 5, lt: 6, lk: 8 + 82 * tk + 16 * dn, lh: -24 * tk + 6 * dn, lo: 0, rf: -14 * up + 40 * tk + 22 * dn, ra: 5, rt: 6, rk: 16 + 78 * tk + 8 * dn, rh: -26 * tk + 4 * dn, ro: 0, gnd: 0 });
      } else if (key === 'vault') { // left hand on the fence, both legs swing past on the right
        const t = act.hop, on = sm(.06, .26, t) * (1 - sm(.6, .82, t)), g = sm(.12, .4, t) * (1 - sm(.62, .92, t)), dn = sm(.66, .96, t);
        set(p, { y: 0, pit: 16 * on - 6 * dn, rol: 20 * g, yaw: -14 * g, s1: 14 * on + 6, s1y: 8 * g, s1r: -10 * g, s2: 6, s2y: 8 * g, s2r: -8 * g, nk: -4, nky: 0, hd: -10 * on, hdy: 0, hdr: 0, Lf: 30 * on, La: 24, Lt: 0, Le: 22, Lp: 0, Lw: 0, Lc: 12, Rf: 34 * g, Ra: 40 * g + 10, Rt: 20, Re: 58, Rp: 6, Rw: 4, Rc: 40, lf: 10 + 72 * g + 14 * dn, la: -14 * g, lt: 4, lk: 14 + 66 * g + 12 * dn, lh: -20 * g, lo: 0, rf: 60 * g + 20 * dn - 8, ra: 22 * g, rt: 8, rk: 20 + 46 * g + 6 * dn, rh: -24 * g, ro: 0, gnd: 0 });
        if (on > .5) ik = { L: { local: true, b: 0, p: [.28, .70, .20], pole: [.9, .1, -.5], palm: [0, -.4, 1], curl: .3 } };
      }
      // ease from the last pose when what they are doing changes
      if (fresh) { a.k = key; a.t = 1; a.from.set(p); a.dn = act.down > 0 ? act.down : 0; } else if (key !== a.k) { a.from.set(a.cur); a.k = key; a.t = 0; }
      const spd = key === 'down' ? 3.2 : key === 'hop' || key === 'vault' ? 11 : 4.2; a.t = Math.min(1, a.t + dt * spd); const w = key === 'down' ? Math.min(a.t, 1) : sm(0, 1, a.t); if (w < 1) for (let i = 0; i < NP; i++) p[i] = a.from[i] + (p[i] - a.from[i]) * w;
      if (key === 'down' && w < 1) { p[K.lk] += 50 * sin(w * PI); p[K.rk] += 60 * sin(w * PI); p[K.lf] += 34 * sin(w * PI); p[K.rf] += 30 * sin(w * PI); }
      // glance at something
      let hy = 0, hp = 0; if (act.look && key !== 'down') { const dx = act.look[0] - x, dz = act.look[2] - z, yw = G.angDiff(h, Math.atan2(dx, dz)); if (Math.abs(yw) < 1.5) { hy = cl(yw / D2R, -62, 62); hp = cl(-Math.atan2(act.look[1] - (y + 1.6), Math.hypot(dx, dz)) / D2R, -25, 30); } } const q = Math.min(1, dt * 5); a.hy += (hy - a.hy) * q; a.hp += (hp - a.hp) * q; p[K.nky] += a.hy * .4; p[K.hdy] += a.hy * .6; p[K.hd] += a.hp;
      // body turns in smoothly
      if (fresh || act.ride) a.h = h; else a.h += G.angDiff(a.h, h) * Math.min(1, dt * 14);
      a.cur.set(p); let wm = null; const o = Object.assign({}, act, { ik });
      if (act.weapon && act.ride && key !== 'down') { wm = oneHand(sk, p, x, y, z, a.h, s, act, a, dt); if (!wm) a.wm = null; }
      else if (act.weapon && !act.ride && key !== 'down') wm = hold(sk, p, x, y, z, a.h, s, act, o, a, dt); else solve(sk, p, x, y, z, a.h, s, act.ride ? act : o);
      // bone matrices for the shader
      const M = a.pm; a.pm = a.m; a.m = M; for (let b = 0; b < NB; b++) { const w = W[b], j = sk.J[b], q = P[b], k = b * 12; for (let r = 0; r < 3; r++) { const m0 = w[r * 3] * s, m1 = w[r * 3 + 1] * s, m2 = w[r * 3 + 2] * s; M[k + r * 4] = m0; M[k + r * 4 + 1] = m1; M[k + r * 4 + 2] = m2; M[k + r * 4 + 3] = q[r] - (m0 * j[0] + m1 * j[1] + m2 * j[2]); } } if (fresh) a.pm.set(a.m);
      a.f = F; { const hw = v3(W[4], 0, .105 * s, .012 * s); a.hc = add(P[4], hw); a.nk = P[3].slice(); } a.head = P[4].slice(); a.hand = P[11].slice(); a.w0 = P[0].slice(); if (wm) { a.wm = wm; }
    }
    const e = sc.cam.eye, d = Math.hypot(x - e[0], z - e[2]) / (G.lodK || 1), q = LODD[G.settings.gfx] || LODD[1], l = d < q[0] ? 0 : d < q[1] ? 1 : 2, ph = (act.phone || act.film) && d < 30;
    const pal = palette(L), A = a; sc.chars.push({ x, y, z, parts: setOf(L, l, ph), sparts: setOf(L, Math.min(2, l + 1), false), write(arr, c, pv) { arr.set(A.m, c); arr.set(A.pm, pv); arr.set(pal, c + 288); arr.set(pal, pv + 288); } });
    const wk = act.bare ? act.weapon + 'E' : act.weapon; if (act.weapon && a.wm && !(act.down > 0) && G.models.weapons[wk]) { sc.items.push({ mesh: G.models.weapons[wk], m: a.wm, pm: fresh ? a.wm : a.wpm || a.wm }); a.wpm = a.wm; }
    return a;
  }
  /* weapon in the hands: the gun is placed first, then the arms reach for it */
  const lerpv = G.lerp, RX90 = rx(m9(), PI / 2), RX90T = rx(m9(), -PI / 2);
  function hold(sk, p, x, y, z, h, s, act, o, a, dt) {
    const k = act.weapon, tube = k === 'rpg', long = tube || k === 'ar' || k === 'shotgun' || k === 'scout' || k === 'sniper', aim = act.aim ? 1 : 0; a.aim = (a.aim || 0) + (aim - (a.aim || 0)) * Math.min(1, dt * 11); const w = a.aim, kick = act.kick || 0, rl = act.reload || 0;
    if (w > .5) { p[K.nk] += 2; p[K.hd] += long ? 7 : 3; if (long) p[K.hdr] -= 7; p[K.s2y] += long ? 22 * w : 0; p[K.nky] -= long ? 14 : 0; p[K.hdy] -= long ? 8 : 0; }
    o.ik = null; solve(sk, p, x, y, z, h, s, { ik: { L: null, R: null } });
    const f = [sin(h), 0, cos(h)], lt = [cos(h), 0, -sin(h)], sh = add(P[2], [0, .23 * s - solve.dy, 0]), pit = act.pitch || 0, WG = m9(), pos = (r, u, d) => [sh[0] + lt[0] * r * s + f[0] * d * s, sh[1] + u * s, sh[2] + lt[2] * r * s + f[2] * d * s];
    if (k === 'knife') { const t = act.swing, e = t != null ? sin(cl(t, 0, 1) * PI) : 0, pr = t != null; const q = pr ? (act.stab ? pos(-.10, -.10 + .05 * e, .14 + .44 * e) : pos(G.lerp(-.34, .06, cl(t * 1.5, 0, 1)), G.lerp(.12, -.12, t), .26 + .26 * e)) : pos(-.27, -.36, .16); const H = frame(m9(), nrm(add(f.map(v => v * (pr ? 1 : .55)), [0, 1, 0], pr ? -.1 : -.75)), [0, 1, 0]); o.ik = { R: { p: q, H, pole: v3(W[2], -.7, -.6, -.5), curl: 1.55 } }; if (pr) o.ik.L = { p: pos(.16, -.06, .24), pole: v3(W[2], .7, -.7, 0), palm: [0, 1, 0], curl: 1.4 }; solve(sk, p, x, y, z, h, s, o); return attach(sk, s); }
    if (k === 'grenade') { // held low; cocked back behind the head to throw, the other arm pointing where it goes; then over the top
      const t = act.toss, th = t != null, u = th ? cl(t / .5, 0, 1) : 0, fo = th ? sm(.55, 1, t) : 0, lw = [-.27, -.40, .15], bk = [-.34, .12, -.20], tp = [-.20, .36, .16], en = [-.02, .02, .56], b3 = (a, b, c, q) => a.map((v, i) => v * (1 - q) * (1 - q) + 2 * b[i] * q * (1 - q) + c[i] * q * q), g = th ? (t < .5 ? b3(bk, tp, en.map((v, i) => i === 1 ? .22 : v), sm(.1, 1, u)) : en.map((v, i) => lerpv(i === 1 ? .22 : v, i === 1 ? -.34 : i === 2 ? .40 : v + .16, fo))) : lw.map((v, i) => G.lerp(v, bk[i], w));
      if (w > .3 || th) { const tw = th ? -20 + 46 * sm(0, .5, t) - 16 * fo : -20 * w; p[K.s2y] += tw; p[K.s1y] += tw * .6; p[K.s1] += th ? 12 * sm(.1, .5, t) * (1 - fo) - 6 : -6 * w; p[K.nky] -= tw * .8; p[K.hdy] -= tw * .8; solve(sk, p, x, y, z, h, s, { ik: { L: null, R: null } }); }
      const H = frame(m9(), nrm(add(add([0, 1, 0], f, th ? .9 * u : -.35 * w), lt, -.15)), add(lt, f, .2).map(v => -v)); o.ik = { R: { p: pos(...g), H, pole: v3(W[2], -.9, -.35, -.35 - .4 * w), curl: 1.1 } }; if (w > .3 || th) o.ik.L = { p: pos(.12 + .10 * fo, -.02 + Math.sin(pit) * .3 - .32 * fo, G.lerp(.52, .26, fo)), pole: v3(W[2], .6, -.8, 0), palm: [0, -.6, .8], curl: .25 };
      solve(sk, p, x, y, z, h, s, o); return attach(sk, s); }
    // where the gun is: up at the eyes when aiming, low and ready when not
    const lo = tube ? [-.165, -.03, .15] : long ? [-.02, -.33, .20] : [-.24, -.42, .17], hi = tube ? [-.155, -.015, .175] : long ? [-.105, .015, .16] : [-.035, .085, .50]; const at = [0, 1, 2].map(i => G.lerp(lo[i], hi[i], w)); at[2] -= kick * (long ? .035 : .055); at[1] += kick * (long ? .01 : .03) - rl * .12;
    const pt = G.lerp(tube ? -.42 : long ? .62 : .95, -pit, w) - kick * (long ? .05 : .22) + rl * .35, yw = h + G.lerp(tube ? .10 : long ? .75 : .1, 0, w) + rl * .3; mul(WG, ry(t1, yw), rx(t2, pt)); const Gp = pos(at[0], at[1], at[2]);
    const H = mul(m9(), WG, RX90T), wrist = add(Gp, v3(H, 0, .078 * s, -.018 * s)); // the palm sits behind the grip
    o.ik = { R: { p: wrist, H, pole: v3(W[2], long && w > .5 ? -.95 : -.5, long && w > .5 ? -.45 : -.8, -.25), curl: 1.35 } };
    if (long) { const g = add(Gp, v3(WG, .012, (tube ? .035 : .0) - rl * .1, (tube ? .185 : k === 'shotgun' ? .40 : k === 'sniper' ? .40 : k === 'scout' ? .33 : .27) - rl * .2)), d = v3(WG, -.55, .55, .62), HL = frame(m9(), nrm(d), v3(WG, .3, -.2, 1)); o.ik.L = { p: add(g, d, -.082), H: HL, pole: v3(W[2], .5, -.9, 0), curl: .95 }; }
    else if (w > .3) { const HL = mul(m9(), H, ry(t3, -.45)); o.ik.L = { p: add(add(Gp, v3(H, .035 * s, .070 * s, -.012 * s)), [0, -.02 - rl * .12, 0]), H: HL, pole: v3(W[2], .5, -.85, -.1), curl: 1.2 }; }
    solve(sk, p, x, y, z, h, s, o); return attach(sk, s);
  }
  /* on the scooter: left hand on the bars, the right arm out toward the target. aim 0 puts the hand back on the bars */
  function oneHand(sk, p, x, y, z, h, s, act, a, dt) {
    a.aim = (a.aim || 0) + ((act.aim ? 1 : 0) - (a.aim || 0)) * Math.min(1, dt * 10); const w = sm(.02, .9, a.aim); if (w < .02 || !act.ik || !act.ik.R) { solve(sk, p, x, y, z, h, s, act); return null; }
    solve(sk, p, x, y, z, h, s, { ride: act.ride, ik: { L: act.ik.L, R: null } }); const S0 = P[9].slice(), kick = act.kick || 0, pt = act.pitch || 0, c = cos(pt), d = [sin(act.yaw) * c, sin(pt), cos(act.yaw) * c], WG = mul(m9(), ry(t1, act.yaw), rx(t2, -pt - kick * .2)), H = mul(m9(), WG, RX90T);
    const Gp = add(add(S0, d, (.55 - kick * .06) * s), [0, .05 * s, 0]), wrist = add(Gp, v3(H, 0, .078 * s, -.018 * s)), B = act.ik.R, T = [0, 1, 2].map(i => G.lerp(B.p[i], wrist[i], w) + (i === 1 ? sin(w * PI) * .10 : 0));
    solve(sk, p, x, y, z, h, s, { ride: act.ride, ik: { L: act.ik.L, R: { p: T, H: w > .45 ? H : B.H, pole: v3(W[2], -.6, -.75, -.15), curl: 1.35 } } }); return w > .45 ? attach(sk, s) : null;
  }
  /* matrix of whatever the right hand is holding: grip at the origin, barrel +z, top +y */
  function attach(sk, s) { const H = mul(m9(), W[11], tr(sk.D2R)), R = mul(m9(), H, RX90), q = add(P[11], v3(H, 0, -.078 * s, .018 * s)); return new Float32Array([R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, q[0], q[1], q[2], 1]); }
  const tr = a => { const o = m9(); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[j * 3 + i]; return o; };
  return { build, draw, randomLook,  mesh, K, frame, of4, mul3: mul, yxz3: yxz, m9, v3, skins: SKINS };
})();
