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
  const [SKIN, FACE, TOP, TOP2, BOTTOM, DENIM, SHOE, SOLE, LACE, HAIR, HAT, METAL, PRF, PRB, LEATHER, PLASTIC, SHOE2] = [...Array(17).keys()];
  /* colour slots per person: 0 skin 1 top 2 bottom 3 shoes 4 hair 5 accent 6 soles and laces 7 plain white */
  const LOOK = { [SKIN]: ['skin', 0], [FACE]: ['face', 0], [TOP]: ['cloth', 1], [TOP2]: ['cloth', 5], [BOTTOM]: ['denim', 2], [SHOE]: ['leather', 3], [SHOE2]: ['leather', 5], [SOLE]: ['rubber', 6], [LACE]: ['cloth', 6], [HAIR]: ['curl', 4], [HAT]: ['cloth', 5], [METAL]: ['chrome', 7, '#b8bcc0'], [PRF]: ['print', 1], [PRB]: ['print', 1], [LEATHER]: ['plastic', 7, '#0d0d0e'], [PLASTIC]: ['gloss', 7, '#111214'] };
  /* where hair starts, front to back (the same line the sculpt uses) */
  const HZ = [-.12, -.075, -.035, -.018, .012, .045, .09], HY = [1.612, 1.618, 1.640, 1.678, 1.688, 1.738, 1.752], hairline = z => { if (z <= HZ[0]) return HY[0]; for (let i = 0; i < 6; i++) if (z < HZ[i + 1]) return G.lerp(HY[i], HY[i + 1], (z - HZ[i]) / (HZ[i + 1] - HZ[i])); return HY[6]; };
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
        // the skin of the head darkens toward the hair, so a fade fades
        let sh = 1; if ((id === SKIN || id === FACE) && name.startsWith('head')) { const y = f[k + 1], z = f[k + 2], x = Math.abs(f[k]), e = y - hairline(z); sh = 1 - .74 * sm(-.030, .002, e) * (z > .05 ? .35 : 1) * (x > .078 ? 0 : 1); }
        for (let q = 0; q < 3; q++) B[h + 24 + q] = c ? Math.sqrt(c[q]) * 255 : Math.sqrt(sh) * 255; B[h + 27] = id === FACE ? 255 : 0; B[h + 28] = mt; B[h + 29] = L[1]; B[h + 30] = pg; B[h + 31] = 0;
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
  function pic(mb, name, x, y, z, w, h, turn, e = 0, col = [1, 1, 1]) { const r = G.ART.uv(name), T = G.TILE[MT.print] || 1, u = r.uv; mb.xform(G.M4.trs(x, y, z, turn), () => { mb.mat = MT.print; mb.p2 = r.p; mb.p3 = 1; const q = (X, Y, U, V) => mb.vert([X, Y, 0], [0, 0, 1], col, e, U * T, V * T), a = q(-w / 2, -h / 2, u[0], u[3]), b = q(w / 2, -h / 2, u[2], u[3]), c = q(w / 2, h / 2, u[2], u[1]), d = q(-w / 2, h / 2, u[0], u[1]); mb.faceN(a, b, c); mb.faceN(a, c, d); mb.mat = 0; mb.p2 = 0; mb.p3 = 0; }); }
  const HEADS = [['head0', 0], ['head0', 1], ['head1', 1], ['head1', 0], ['head3', 0], ['head3', 1], ['head2', 2], ['head2', 3]];
  /* how a beard is worn: which parts of the growth map show (whole number, low = also the cheeks) and how thick (the rest). 0 is clean */
  const BEARDS = [0, 0, 2.34, 3.80, 6.80, 2.90, 8.72];
  function build() {
    BODY.M = skeleton(G.PEOPLEDATA.M, false); BODY.F = skeleton(G.PEOPLEDATA.F, true);
    HEADS.forEach(([h, f], i) => make(h, { key: 'H' + i, face: G.ART.uv('face' + f) }));
    for (const h of ['h_fade', 'h_afro', 'h_locs', 'h_cap', 'h_bean', 'h_puff']) make(h); for (const h of ['h_long', 'h_short']) make(h, { mat: { [HAIR]: 'strand' } });
    for (const t of ['tee_m', 'hood_m', 'puff_m', 'cop_m', 'tee_f', 'hood_f', 'tank_f', 'legs_m', 'arms_m', 'hand_m', 'legs_f', 'arms_f', 'hand_f', 'bust_f', 'snkr', 'boot', 'cord_m', 'cord_f']) make(t, t.startsWith('puff') ? { mat: { [TOP]: 'plastic' } } : {});
    for (const b of ['jean_m', 'jean_f']) { make(b); make(b, { key: b.replace('jean', 'slac'), mat: { [BOTTOM]: 'cloth' } }); } for (const b of ['shor_m', 'shor_f']) make(b, { mat: { [BOTTOM]: 'cloth' } });
    for (let i = 0; i < 4; i++) for (const g of ['m', 'f']) if (i !== 2) make('tee_' + g + '_pf', { key: 'pr' + i + g, print: G.ART.uv('pr' + i) }); make('cop_m_pb', { key: 'prcop', print: G.ART.uv('pr2') });
    /* delivery backpack: an insulated box of coated cloth. Piped edges, a lid that laps over, a zipped pocket, reflective tape,
       buckled side straps, a rubber foot, and a small red light that comes on at night */
    for (const over of [0, 1]) rigid(over ? 'bagv' : 'bag', 2, (b, lo) => { const red = C('#93170f'), rd2 = C('#7a120b'), dk = C('#17181a'), tape = C('#b9bdc1'), z0 = -.490 - over * .026, zc = -.325 - over * .026;   // bagv: worn over a vest
      b.m(MT.fabric, () => { b.bbox(0, .985, zc, .43, .415, .33, red, lo ? .012 : .026); b.bbox(0, 1.392, zc - .003, .446, .070, .346, rd2, lo ? .01 : .020); });
      if (!lo) {
        b.m(MT.fabric, () => { b.bbox(0, 1.030, z0 - .010, .340, .135, .030, rd2, .012); b.bbox(0, 1.158, z0 - .013, .346, .022, .034, rd2, .006); // pocket and its flap
          for (const s of [-1, 1]) { b.tube(over ? [[s * .12, 1.40, -.190], [s * .125, 1.552, -.080], [s * .13, 1.540, .050], [s * .135, 1.41, .150], [s * .152, 1.22, .164], [s * .214, 1.09, .04], [s * .195, 1.05, -.14]] : [[s * .12, 1.40, -.165], [s * .125, 1.515, -.075], [s * .13, 1.505, .035], [s * .135, 1.40, .108], [s * .15, 1.22, .118], [s * .172, 1.09, .03], [s * .165, 1.05, -.12]], .016, dk, 6); b.bbox(s * .219, 1.03, zc + .02, .007, .36, .030, dk, .002); b.bbox(s * .150, 1.395, z0 - .004, .030, .062, .010, dk, .003); }
          b.bbox(0, 1.02, -.158 - over * .026, .30, .38, .024, dk, .010); b.tube([[-.075, 1.462, zc], [-.055, 1.500, zc], [.055, 1.500, zc], [.075, 1.462, zc]], .010, dk, 6); });
        b.m(MT.rubber, () => { b.bbox(0, .972, zc, .424, .024, .322, C('#1c1d1e'), .006); // piping round the edges
          const X = .209, Zf = z0 + .006, Zb = -.166 - over * .026; for (const s of [-1, 1]) { b.tube([[s * X, .995, Zf], [s * X, 1.392, Zf]], .0052, dk, 5); b.tube([[s * X, .995, Zb], [s * X, 1.392, Zb]], .0052, dk, 5); } const Y = 1.396, U = .220, V0 = z0 - .013, V1 = -.158 - over * .026; b.tube([[-U, Y, V1], [-U, Y, V0 + .012], [-U + .012, Y, V0], [U - .012, Y, V0], [U, Y, V0 + .012], [U, Y, V1]], .0048, dk, 5); });
        b.m(MT.plastic, () => { for (const s of [-1, 1]) { b.bbox(s * .2235, 1.215, zc + .02, .012, .040, .040, C('#0c0c0d'), .004); b.bbox(s * .150, 1.368, z0 - .010, .034, .036, .012, C('#0c0c0d'), .004); } b.bbox(.120, 1.330, z0 - .006, .052, .026, .016, C('#0c0c0d'), .006); });
        b.m(MT.chrome, () => { b.box(0, 1.1555, z0 - .0265, .316, .0035, .003, C('#8d9196')); b.bbox(.148, 1.137, z0 - .030, .007, .024, .004, C('#c0c4c8'), .0015); });
      }
      b.m(MT.gloss, () => { b.box(0, 1.352, z0 - .0012, .428, .018, .002, tape); b.box(0, 1.012, z0 - (lo ? .001 : .0262), lo ? .428 : .336, .012, .002, tape); for (const x of [-.2165, .2165]) b.box(x, 1.352, zc, .002, .018, .326, tape); });
      b.m(MT.lens, () => b.bbox(.120, 1.334, z0 - .0145, .040, .018, .006, C('#ff2a18'), .002, .62));
      const pc = red; pic(b, 'bag', 0, 1.255, z0 - .0012, .37, .155, PI, 0, pc); pic(b, 'bag', .2166, 1.215, zc - .065, .20, .084, PI / 2, 0, pc); pic(b, 'bag', -.2166, 1.215, zc - .065, .20, .084, -PI / 2, 0, pc); }, true);
    const J = BODY.M.J, w = J[11], k = J[12], u = nrm(sub(k, w)), hc = add(w, u, .085);
    rigid('phone', 11, b => { const m = new Float32Array(16), n = nrm([.68, .72, .13].map((v, i) => i === 0 ? -v : v)), T = [0, 0, 1]; const Y = u.map(v => -v), t = nrm(sub(T, Y.map(v => v * dot(T, Y)))), x = cross(Y, t); m.set([...x, 0, ...Y, 0, ...t, 0, hc[0] - x[0] * .0, hc[1], hc[2], 1]); void n; b.xform(m, () => { b.at(.024, -.012, .004, PI / 2, () => { b.m(MT.gloss, () => b.bbox(0, -.075, 0, .072, .150, .008, C('#0c0c0e'), .003)); b.p3 = 1; b.m(MT.lens, () => b.quad([-.033, -.07, .0045], [.033, -.07, .0045], [.033, .07, .0045], [-.033, .07, .0045], [0, 0, 1], C('#cfe4ff'), .30)); b.p3 = 0; }); }); });
    rigid('chain', 2, b => { const P = []; for (let i = 0; i <= 22; i++) { const a = i / 22 * 2 * PI; P.push([sin(a) * .082, 1.452 - (1 + cos(a)) * .046 + .0, -.016 + cos(a) * .098 + (cos(a) > 0 ? .022 * cos(a) : 0)]); } b.m(MT.chrome, () => b.tube(P, .0036, C('#e0b050'), 4)); });
    rigid('glasses', 4, b => { b.m(MT.gloss, () => { for (const s of [-1, 1]) { const P = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * 2 * PI; P.push([s * .0325 + cos(a) * .024, 1.6735 + sin(a) * .0175, .094 - Math.abs(cos(a) * s + 1) * .003]); } b.tube(P, .0021, C('#0c0c0d'), 4); b.rod([s * .056, 1.678, .088], [s * .0775, 1.676, -.004], .0019, C('#0c0c0d'), 4); } b.rod([-.0095, 1.677, .0955], [.0095, 1.677, .0955], .0019, C('#0c0c0d'), 4); }); });
    // a thick one that hangs over a hoodie
    rigid('rope', 2, b => { const P = [], gold = C('#e8b848'); const H = [[0, 1.288, .170], [.030, 1.300, .169], [.062, 1.345, .162], [.086, 1.412, .142], [.098, 1.470, .098], [.098, 1.512, .030], [.066, 1.520, -.050], [0, 1.512, -.088]], K = H.concat(H.slice(1, -1).reverse().map(p => [-p[0], p[1], p[2]])), n = K.length;
      for (let i = 0; i <= 40; i++) { const u = i / 40 * n, k = Math.floor(u) % n, t = u - Math.floor(u), q = j => K[(k + j + n) % n]; P.push([0, 1, 2].map(j => { const a = q(-1)[j], b = q(0)[j], c = q(1)[j], d = q(2)[j]; return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); })); } b.m(MT.chrome, () => { b.tube(P, .0052, gold, 6); for (let i = 0; i < 40; i++) { const p = P[i]; b.sphere(p[0], p[1], p[2], .0068, .0058, .0068, gold, 6, 4); } b.xform(G.M4.mul(G.M4.T(0, 1.272, .172), G.M4.Rx(-.12)), () => { b.bbox(0, -.020, 0, .034, .040, .007, gold, .003); b.bbox(0, -.010, .004, .018, .020, .004, C('#fff2c8'), .002); }); }); });
    rigid('shades', 4, b => { const k = C('#0b0b0c'); b.m(MT.gloss, () => { for (const s of [-1, 1]) { const P = [], q = i => { const a = i / 14 * 2 * PI, ca = cos(a), sa = sin(a); return [s * .0335 + Math.sign(ca) * Math.pow(Math.abs(ca), .7) * .0275, 1.6745 + Math.sign(sa) * Math.pow(Math.abs(sa), .7) * .0195, .096 - Math.abs(ca * s + 1) * .0045]; }; for (let i = 0; i <= 14; i++) P.push(q(i)); b.tube(P, .0024, k, 4); const m = [s * .0335, 1.6745, .0935]; for (let i = 0; i < 14; i++) { const A = b.vert(m, [0, 0, 1], C('#0a0c10')), B = b.vert(q(i), [s * .2, 0, 1], C('#0a0c10')), D = b.vert(q(i + 1), [s * .2, 0, 1], C('#0a0c10')); b.faceN(A, B, D); } b.rod([s * .060, 1.681, .088], [s * .0785, 1.677, -.004], .0026, k, 4); } b.rod([-.008, 1.680, .0965], [.008, 1.680, .0965], .0026, k, 4); }); });
    { const o = {}; for (const n of ['tee_m', 'hood_m']) o[n] = raw[n] || G.PEOPLEDATA.parts[n].map(unpack); const V = G.VEST.build(o); for (const n in V) { const m = G.R.mesh(V[n]); mesh[n] = [m, m, m]; } }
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
    if (top === 'cop') { N.push('cop_m', 'arms_m', 'prcop'); } else { N.push(top + g); if (top === 'hood') N.push('cord' + g); if (top === 'tank') N.push('bust_f', 'arms_f'); else N.push(top === 'tee' ? 'arms' + g : 'hand' + g); if (top === 'tee' && L.print != null) N.push('pr' + L.print + g[1]); }
    N.push((L.bot || 'jean') + g); if (L.bot === 'shor') N.push('legs' + g); N.push(L.boots ? 'boot' : 'snkr');
    if (L.vest) N.push('vest_' + L.vest); if (L.bag) N.push(L.vest ? 'bagv' : 'bag'); if (L.chain && top !== 'puff') N.push('chain'); if (L.glasses) N.push('glasses'); if (L.shades) N.push('shades'); if (L.rope) N.push('rope'); if (extra) N.push(...extra); return N;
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
  function palette(L) { if (L._c) return L._c; const w = [1, 1, 1], dye = c => { const l = c[0] * .25 + c[1] * .65 + c[2] * .1; return c.map(v => (v * .66 + l * .34) * .86 + .004); }, P = [L.skin, dye(L.shirt), dye(L.pants), dye(L.shoes || w), L.hair || w, dye(L.cap || L.accent || w), dye(L.sole || C('#dcdcd8')), w], a = new Float32Array(32); P.forEach((c, i) => { a[i * 4] = c[0]; a[i * 4 + 1] = c[1]; a[i * 4 + 2] = c[2]; a[i * 4 + 3] = 1; }); a[3] = L.fem ? 0 : L.beard != null ? L.beard : BEARDS[Math.floor(((L.sty || .37) * 97.3 % 1) * BEARDS.length)]; return L._c = a; }

  /* ---------- poses: a list of angles in degrees ---------- */
  const K = { y: 0, pit: 1, rol: 2, yaw: 3, s1: 4, s1y: 5, s1r: 6, s2: 7, s2y: 8, s2r: 9, nk: 10, nky: 11, hd: 12, hdy: 13, hdr: 14, Lf: 15, La: 16, Lt: 17, Le: 18, Lp: 19, Lw: 20, Lc: 21, Rf: 22, Ra: 23, Rt: 24, Re: 25, Rp: 26, Rw: 27, Rc: 28, lf: 29, la: 30, lt: 31, lk: 32, lh: 33, lo: 34, rf: 35, ra: 36, rt: 37, rk: 38, rh: 39, ro: 40, gnd: 41, sx: 42, sz: 43, NP: 44 };
  const NP = K.NP, set = (p, o) => { for (const k in o) p[K[k]] = o[k]; return p; };
  /* walking and running: how far each joint bends through one stride, in steps of 5% (0 is the moment that heel lands), as measured on
     people in gait labs. Smoothed into tables once at the start */
  const cyc = v => { const n = 80, m = v.length, o = new Float32Array(n + 1); for (let i = 0; i <= n; i++) { const u = i / n * m, k = Math.floor(u), t = u - k, q = j => v[((k + j) % m + m) % m]; o[i] = .5 * (2 * q(0) + (q(1) - q(-1)) * t + (2 * q(-1) - 5 * q(0) + 4 * q(1) - q(2)) * t * t + (3 * q(0) - q(-1) - 3 * q(1) + q(2)) * t * t * t); } return o; };
  const at1 = (c, f) => { f -= Math.floor(f); const u = f * 80, i = u | 0; return c[i] + (c[i + 1] - c[i]) * (u - i); };
  const WALK = { hip: cyc([23, 21, 17, 12, 7, 2, -3, -7, -10, -12, -11, -5, 5, 14, 20, 23.5, 25, 25, 24, 23]), kn: cyc([4, 9, 15, 18, 17, 14, 10, 7, 5, 6, 11, 22, 38, 52, 60, 61, 53, 38, 19, 6]), an: cyc([1, -5, -6, -2, 2, 4, 6, 8, 9, 10, 8, 0, -12, -17, -13, -6, -1, 2, 3, 3]), toe: cyc([-6, 0, 0, 0, 0, 0, 0, 2, 6, 13, 22, 28, 20, 8, 2, 0, 0, -2, -4, -6]) };
  const RUN = { hip: cyc([33, 32, 27, 20, 11, 3, -5, -11, -14, -11, -3, 9, 22, 34, 43, 49, 51, 49, 43, 36]), kn: cyc([17, 28, 38, 43, 41, 35, 27, 20, 21, 33, 53, 75, 94, 104, 105, 94, 73, 47, 25, 14]), an: cyc([6, 8, 14, 19, 20, 16, 6, -8, -20, -24, -20, -14, -8, -3, 0, 3, 6, 8, 8, 7]), toe: cyc([-4, 0, 0, 0, 0, 4, 14, 24, 23, 10, 2, 0, 0, 0, 0, 0, 0, 0, -2, -4]) };
  const runK = v => sm(2.15, 2.95, v), stepW = v => cl(.56 + .35 * v, .5, 1.18), stepR = v => cl(.60 + .10 * v, .80, 1.26);
  /* metres covered by one full stride (two steps) at this speed; the legs swing just as far, so the feet do not slide */
  const stride = v => G.lerp(1.40 * stepW(v), 2.86 * stepR(v), runK(v));
  const TAU = 2 * PI, hump = (f, a, b) => { f -= Math.floor(f); return f > a && f < b ? sin((f - a) / (b - a) * PI) : 0; };
  /* o: arms (0..1 how much they swing), gun ('one': a pistol hanging in the right hand, 'long': both hands on a rifle), ready (0..1: knees bent, gun up or fists up) */
  function gait(p, ph, v, L, o = {}) {
    const run = runK(v), w = 1 - run, g = cl(v / .5, 0, 1), st = L.sty != null ? L.sty : .5, fem = L.fem ? 1 : 0, swag = !fem && !L.stiff && st > .70 ? (st - .70) / .30 * w : 0, Aw = stepW(v), Ar = stepR(v), rd = o.ready || 0, calm = 1 - .55 * rd, arms = o.arms != null ? o.arms : 1;
    for (const s of [0, 1]) {
      const f = ph + s * .5, i = s ? K.rf : K.lf, sh = 1 - .22 * rd;
      p[i] = g * (w * (6 + (at1(WALK.hip, f) - 6) * Aw * sh) + run * (17 + (at1(RUN.hip, f) - 17) * Ar * sh)) + rd * 15 + (1 - g) * 2; p[i + 1] = G.lerp(1.2, -.4, run) - fem * 1.4 + rd * 3; p[i + 2] = G.lerp(7, 3, run) + st * 3;
      p[i + 3] = g * (w * (at1(WALK.kn, f) * G.lerp(.86, 1, cl(Aw, 0, 1))) + run * at1(RUN.kn, f) * G.lerp(.88, 1.06, cl((v - 2.5) / 3, 0, 1))) + rd * 26 + (1 - g) * 3; p[i + 4] = g * (w * at1(WALK.an, f) + run * at1(RUN.an, f)) + rd * 12; p[i + 5] = g * (w * at1(WALK.toe, f) + run * at1(RUN.toe, f));
      // the arm swings against its own leg; the forearm trails a little behind the upper arm
      const j = s ? K.Rf : K.Lf, b = -cos((f - .02) * TAU), bl = -cos((f - .11) * TAU), k = arms * (s && o.gun === 'one' ? G.lerp(.45, .8, run) : 1) * (1 + swag * (s ? .5 : -.35)), A = (15 + 8 * st) * Math.min(Aw, 1.1) * k;
      p[j] = g * (w * (-4 + A * b) + run * (-13 + 37 * Ar * b * k)); p[j + 1] = 6.5 + fem * 1.5 + g * (w * 1.6 * (1 - b * b) + run * (7 - 3 * b)); p[j + 2] = 8 + g * (w * (3 + 5 * b) + run * (15 + 13 * b));
      p[j + 3] = 14 + g * (w * (3 + (7 + 8 * st) * (.5 + .5 * bl)) + run * (74 + 15 * bl)) + (s && o.gun === 'one' ? w * 6 : 0); p[j + 4] = 8 + run * 8 + w * 4 * b; p[j + 5] = g * w * 3 * sin((f - .1) * TAU) - run * 4 * bl; p[j + 6] = s && o.gun === 'one' ? 80 : 28 + run * 30;
    }
    const c = cos(ph * TAU), sn = sin(ph * TAU), c2 = cos((ph - .15) * TAU), sway = cos((ph - .30) * TAU), d2 = cos((ph - .04) * 2 * TAU), arm2 = G.lerp(1, .5, o.gun === 'long' ? 1 : 0) * calm;
    const yaw = -g * (w * 4.6 * Aw + run * 7.5) * cos((ph + .02) * TAU) * calm, rol = g * (w * (3.4 + fem * 2.2 + swag * 2) + run * 4.2) * c2 * calm, tw = g * (w * (5.5 + 3 * st) * Aw + run * 13 * Ar) * c * arm2;
    p[K.y] = run * g * .046 * Ar * (hump(ph, .385, .505) + hump(ph, .885, 1.005)) * calm; p[K.sx] = g * (w * (.021 + .008 * swag) + run * .010) * sway; p[K.sz] = 0;
    p[K.pit] = run * 2.5; p[K.rol] = rol; p[K.yaw] = yaw;
    p[K.s1] = 1.5 + w * g * 1.1 * d2 + run * (5.5 + 1.6 * d2) + rd * 9; p[K.s1y] = -yaw * .55 + tw * .42; p[K.s1r] = -rol * .75 + swag * 2.5 * sn; p[K.s2] = 1.5 + run * 3.5 + rd * 6; p[K.s2y] = -yaw * .45 + tw * .58; p[K.s2r] = -rol * .30 + swag * 2.5 * sn;
    const head = p[K.yaw] + p[K.s1y] + p[K.s2y]; p[K.nk] = -run * 4.5 - rd * 6; p[K.nky] = -head * .45; p[K.hd] = 1.5 - w * g * .9 * d2 - run * 5 - rd * 7 + st * 2; p[K.hdy] = -head * .50; p[K.hdr] = -(p[K.rol] + p[K.s1r] + p[K.s2r]) * .7; p[K.gnd] = 1; return p;
  }
  function stand(p, t, L) { const s = L.sty || 0, b = sin(t * 1.5 + s * 9), w = sin(t * .23 + s * 20), k = sm(-.35, .35, w) * 2 - 1;
    set(p, { sx: k * .022, sz: 0, y: 0, pit: 0, rol: k * 2.6, yaw: k * 4, s1: 1.5, s1y: 0, s1r: -k * 3, s2: 1 + b * .8, s2y: w * 3, s2r: -k * 1.2, nk: 1, nky: w * 5, hd: 2, hdy: sin(t * .31 + s * 5) * 9, hdr: k, Lf: 2 + w * 2, La: 9 - k, Lt: 10, Le: 15 + b, Lp: 6, Lw: 2, Lc: 30, Rf: 2 - w * 2, Ra: 9 + k, Rt: 10, Re: 16 + b, Rp: 6, Rw: 2, Rc: 30, lf: 3 + (k < 0 ? -k * 9 : 0), la: 3.5 - k * 2.6, lt: 9, lk: 4 + (k < 0 ? -k * 16 : 0), lh: 1 + (k < 0 ? -k * 7 : 0), lo: 0, rf: 3 + (k > 0 ? k * 9 : 0), ra: 3.5 + k * 2.6, rt: 9, rk: 4 + (k > 0 ? k * 16 : 0), rh: 1 + (k > 0 ? k * 7 : 0), ro: 0, gnd: 1 }); return p; }
  /* lying on the ground: arms and legs flat, not two people the same way. o: on the front, v: 0..1 which way they ended up */
  function lie(p, o, v = .4) { const u = v * 7.3 % 1, q = v * 3.7 % 1, k = o ? -1 : 1; set(p, { sx: 0, sz: 0, y: 0, rol: 3 - 6 * u, yaw: 0, s1: o ? -3 : -2, s1y: 6 - 12 * q, s1r: 9 - 18 * u, s2: o ? -4 : -1, s2y: 5 - 10 * u, s2r: 6 - 12 * q, nk: o ? -4 : 3, nky: u > .5 ? 30 : -28, hd: o ? -6 : 2, hdy: u > .5 ? 34 : -32, hdr: 0,
      Lf: (o ? 8 : -12) - 4 * q, La: 34 + 52 * u, Lt: o ? 60 : -62, Le: 16 + 46 * q, Lp: 10, Lw: 4, Lc: 34, Rf: (o ? 9 : -12) - 3 * u, Ra: 30 + 58 * q, Rt: o ? 55 : -58, Re: 20 + 60 * (1 - u), Rp: 10, Rw: 5, Rc: 40, lf: 4 + 10 * q, la: 9 + 9 * u, lt: 30, lk: o ? 6 + 8 * u : 10 + 10 * q, lh: -28, lo: 0, rf: (o ? 6 : 14) + (q > .5 ? 14 : 0), ra: 10 + 16 * q, rt: 34, rk: (q > .5 ? 40 : 10) * (o ? .5 : 1), rh: -26, ro: 0, gnd: 0 }); p[K.pit] = o ? 88 : -88; return p; }

  /* ---------- fist fighting ----------
     Whole-body moves over planted feet: weight goes onto one leg, the hips turn, the shoulders follow, the arm comes last and snaps
     back. Positions in metres from the feet: x to their left, y up, z ahead. A frame lists what changes from the guard; between
     frames the values speed up into the hit ('in') and ease out of it. H: the hand that lands goes to the spot being hit */
  const FB = ['yaw', 'pit', 'rol', 'sx', 'sz', 'y', 's1', 's1y', 's1r', 's2', 's2y', 's2r', 'nk', 'nky', 'hd', 'hdy', 'hdr', 'Lx', 'Ly', 'Lz', 'Rx', 'Ry', 'Rz', 'Lh', 'Rh', 'LYw', 'RYw', 'Le', 'Re', 'hit', 'Fx', 'Fy', 'Fz'], FI = {}; FB.forEach((k, i) => { FI[k] = i; });
  const GUARD = { yaw: -26, pit: 2, rol: 0, sx: 0, sz: -.01, y: -.040, s1: 5, s1y: -5, s1r: 0, s2: 6, s2y: -7, s2r: 0, nk: 2, nky: 17, hd: -9, hdy: 20, hdr: 0, Lx: .090, Ly: 1.425, Lz: .345, Rx: -.080, Ry: 1.400, Rz: .235, Lh: 3, Rh: 16, LYw: -14, RYw: -46, Le: 0, Re: 0, hit: 0, Fx: -.155, Fy: 0, Fz: -.150 };
  const frames = list => { const N = new Float32Array(FB.length); FB.forEach((k, i) => { N[i] = GUARD[k]; }); return list.map(([t, o, e]) => { const v = N.slice(); for (const k in o) v[FI[k]] = o[k]; return { t, v, e: e || 'io' }; }); };
  const MOVES = {
    jab: { R: 0, f: frames([[0, {}], [.16, { sz: -.03, y: -.054, Lx: .10, Ly: 1.40, Lz: .30, yaw: -22, s2y: -3 }, 'io'], [.44, { hit: 1, yaw: -36, s1y: -9, s2y: -17, sz: .10, sx: .02, y: -.050, s1: 6, s2: 6, nky: 28, hdy: 28, Rx: -.055, Ry: 1.47, Rz: .20, Le: -1, Lh: 6, Rh: 26 }, 'in'], [.54, { hit: .94, yaw: -35, s1y: -9, s2y: -16, sz: .10, sx: .02, y: -.050, nky: 27, hdy: 28, Rx: -.055, Ry: 1.47, Rz: .20, Le: -1, Lh: 5, Rh: 25 }], [1, {}]]) },
    cross: { R: 1, f: frames([[0, {}], [.20, { yaw: -36, s2y: -11, sz: -.045, sx: -.02, y: -.062, Rx: -.125, Ry: 1.39, Rz: .15, Ly: 1.45, Rh: 8 }], [.48, { hit: 1, yaw: 24, s1y: 11, s2y: 20, s1: 7, s2: 7, sz: .13, sx: .035, y: -.046, nky: -24, hdy: -27, hdr: -4, Lx: .115, Ly: 1.46, Lz: .20, Re: -1, Rh: 40, RYw: -8, Lh: 0, rol: 2 }, 'in'], [.58, { hit: .95, yaw: 25, s1y: 11, s2y: 19, s1: 8, s2: 7, sz: .13, sx: .035, y: -.046, nky: -24, hdy: -26, hdr: -4, Lx: .115, Ly: 1.46, Lz: .20, Re: -1, Rh: 40, RYw: -8, rol: 2 }], [1, {}]]) },
    hook: { R: 0, f: frames([[0, {}], [.22, { yaw: -6, s1y: 2, s2y: 7, y: -.094, sx: .045, sz: .0, s2r: -4, Lx: .235, Ly: 1.36, Lz: .23, Ry: 1.46, Rx: -.06, nky: -2, hdy: -2 }], [.38, { yaw: -26, s2y: 0, y: -.080, sx: .035, sz: .05, Lx: .285, Ly: 1.46, Lz: .43, Ry: 1.47, Rx: -.06, Le: 1, Lh: 18, LYw: -30, nky: 12, hdy: 14 }, 'in'], [.52, { hit: 1, yaw: -54, s1y: -13, s2y: -18, y: -.062, sx: -.01, sz: .06, s2r: 3, Lx: -.03, Rx: -.06, Ry: 1.47, Rz: .20, Le: 1, Lh: 32, LYw: -58, Rh: 6, nky: 40, hdy: 42 }, 'in'], [.66, { hit: .5, yaw: -60, s1y: -13, s2y: -19, y: -.064, sx: -.02, sz: .05, s2r: 3, Lx: -.17, Ly: 1.45, Lz: .38, Rx: -.06, Ry: 1.47, Rz: .20, Le: 1, Lh: 30, LYw: -56, Rh: 6, nky: 42, hdy: 44 }, 'out'], [1, {}]]) },
    upper: { R: 1, f: frames([[0, {}], [.26, { yaw: -38, s1: 16, s2: 13, s2y: -11, s2r: 6, y: -.150, sx: -.045, sz: -.01, Rx: -.17, Ry: 1.09, Rz: .20, Lx: .10, Ly: 1.43, hd: -14, Rh: 6 }], [.50, { hit: 1, yaw: 16, s1: 2, s2: 0, s1y: 8, s2y: 15, y: -.022, sx: .02, sz: .10, nky: -18, hdy: -20, hd: -4, Lx: .12, Ly: 1.44, Lz: .20, Re: -.4, Rh: 44, RYw: -14 }, 'in'], [.64, { hit: .5, yaw: 21, s1: 0, s2: -2, s1y: 8, s2y: 16, y: -.018, sx: .02, sz: .09, nky: -20, hdy: -22, hd: -4, Rx: -.01, Ry: 1.66, Rz: .37, Lx: .12, Ly: 1.44, Lz: .20, Re: -.4, Rh: 42, RYw: -14 }, 'out'], [1, {}]]) },
    body: { R: 0, low: 1, f: frames([[0, {}], [.24, { yaw: -2, s1: 15, s2: 13, s2y: 8, s2r: -7, y: -.140, sx: .05, Lx: .235, Ly: 1.13, Lz: .20, Ry: 1.47, Rx: -.06, nky: -4, hdy: -4, hd: -15 }], [.50, { hit: 1, yaw: -46, s1: 13, s2: 12, s1y: -10, s2y: -15, y: -.118, sx: .0, sz: .10, Rx: -.06, Ry: 1.46, Rz: .20, Le: .35, Lh: 28, LYw: -48, nky: 33, hdy: 36, hd: -14 }, 'in'], [.62, { hit: .85, yaw: -47, s1: 13, s2: 12, s1y: -10, s2y: -15, y: -.118, sz: .10, Rx: -.06, Ry: 1.46, Rz: .20, Le: .35, Lh: 26, LYw: -48, nky: 33, hdy: 36, hd: -14 }], [1, {}]]) },
    over: { R: 1, f: frames([[0, {}], [.26, { yaw: -44, s2y: -14, s2: 2, sz: -.05, sx: -.03, y: -.072, Rx: -.25, Ry: 1.52, Rz: .02, Re: 1, Lx: .06, Lz: .42, hdr: 5, Rh: 6 }], [.52, { hit: 1, yaw: 28, s1y: 12, s2y: 21, s1: 15, s2: 15, s2r: -7, sz: .15, sx: .05, y: -.105, nky: -25, hdy: -28, hd: -12, Lx: .125, Ly: 1.40, Lz: .20, Re: .5, Rh: 44, RYw: -6 }, 'in'], [.66, { hit: .6, yaw: 34, s1y: 12, s2y: 22, s1: 19, s2: 17, s2r: -8, sz: .14, sx: .05, y: -.115, nky: -27, hdy: -30, hd: -14, Rx: .10, Ry: 1.18, Rz: .44, Lx: .125, Ly: 1.40, Lz: .20, Re: .4, Rh: 44, RYw: -6 }, 'out'], [1, {}]]) },
    kick: { R: 1, kick: 1, f: frames([[0, {}], [.26, { yaw: -8, pit: -7, sz: .01, sx: .065, y: -.030, s1: 5, s2: 5, Fx: -.05, Fy: .50, Fz: .14, Rh: 22, RYw: -8, Lx: .15, Ly: 1.40, Lz: .30, Rx: -.19, Ry: 1.30, Rz: .10, LYw: 6, nky: 5, hdy: 6 }], [.46, { hit: 1, yaw: 12, pit: -17, sz: .10, sx: .055, y: -.012, s1: -1, s2: 8, Fx: -.02, Fy: .98, Fz: .84, Rh: -64, RYw: 0, Lx: .19, Ly: 1.36, Lz: .24, Rx: -.27, Ry: 1.18, Rz: -.02, LYw: 16, Lh: 6, nky: -5, hdy: -6, hd: 2 }, 'in'], [.57, { hit: .95, yaw: 12, pit: -16, sz: .10, sx: .055, y: -.012, s1: 0, s2: 8, Fx: -.02, Fy: .97, Fz: .82, Rh: -62, RYw: 0, Lx: .19, Ly: 1.36, Lz: .24, Rx: -.27, Ry: 1.18, Rz: -.02, LYw: 16, Lh: 6, nky: -5, hdy: -6 }], [.76, { yaw: 0, pit: -4, sz: .05, sx: .06, y: -.040, Fx: -.06, Fy: .42, Fz: .22, Rh: 14, RYw: -14, Lx: .13, Ly: 1.40, Lz: .30, Rx: -.14, Ry: 1.34, Rz: .14, LYw: 4 }], [1, {}]]) },
    block: { R: 0, f: frames([[0, {}], [.001, { yaw: -20, y: -.066, s1: 9, s2: 9, nk: 7, hd: 0, Lx: .072, Ly: 1.490, Lz: .375, Rx: -.072, Ry: 1.475, Rz: .345, nky: 13, hdy: 14 }], [1, { yaw: -20, y: -.066, s1: 9, s2: 9, nk: 7, hd: 0, Lx: .072, Ly: 1.490, Lz: .375, Rx: -.072, Ry: 1.475, Rz: .345, nky: 13, hdy: 14 }]]) }
  };
  const FV = new Float32Array(FB.length), EASE = { io: u => u * u * (3 - 2 * u), in: u => u * u * (1.6 - .6 * u), out: u => 1 - (1 - u) * (1 - u) };
  function fight(name, t) { const F = MOVES[name].f; t = cl(t, 0, 1); let i = 0; while (i < F.length - 2 && F[i + 1].t < t) i++; const A = F[i], B = F[i + 1], u = EASE[B.e](cl((t - A.t) / Math.max(B.t - A.t, 1e-4), 0, 1)); for (let k = 0; k < FV.length; k++) FV[k] = A.v[k] + (B.v[k] - A.v[k]) * u; return FV; }
  /* the pose and the hand and foot targets for a move. act.at: what the punch is going for (world), a: animation memory (for the bounce) */
  function fightPose(p, x, y, z, h, s, act, T, a) {
    const nm = act.block ? 'block' : act.boot != null ? 'kick' : act.punch != null ? (MOVES[act.fist] ? act.fist : act.fist === 'L' ? 'jab' : 'cross') : 'jab', M = MOVES[nm], tm = act.boot != null ? act.boot : act.punch, v = fight(nm, act.block ? .5 : tm != null ? tm : 0), q = k => v[FI[k]], b = sin(T * 6.1), b2 = sin(T * 3.05 + .8), idle = tm != null ? .25 : 1;
    p.fill(0); for (const k of ['yaw', 'pit', 'rol', 'sx', 'sz', 'y', 's1', 's1y', 's1r', 's2', 's2y', 's2r', 'nk', 'nky', 'hd', 'hdy', 'hdr']) p[K[k]] = q(k); p[K.y] += (.011 * b - .004) * idle; p[K.sx] += .018 * b2 * idle; p[K.sz] += .012 * sin(T * 4.4) * idle; p[K.s2r] -= 2.4 * b2 * idle; p[K.hdr] += 2 * b2 * idle; p[K.s2] += 1.2 * b * idle; p[K.gnd] = 0; p[K.Lc] = p[K.Rc] = 100;
    const S = sin(h), C2 = cos(h), root = (X, Y, Z) => [x + (C2 * X + S * Z) * s, y + Y * s, z + (-S * X + C2 * Z) * s], dir = (X, Y, Z) => [C2 * X + S * Z, Y, -S * X + C2 * Z];
    const L = [q('Lx') + .008 * sin(T * 5.3) * idle, q('Ly') + .010 * sin(T * 6.1 + .6) * idle, q('Lz') + .014 * sin(T * 4.1) * idle], R = [q('Rx') - .006 * sin(T * 4.7) * idle, q('Ry') + .009 * sin(T * 6.1 + 1.5) * idle, q('Rz') + .008 * sin(T * 3.7) * idle];
    if (act.punch != null && !M.kick && q('hit') > .001) { // land on the target if it is within reach, otherwise at head height straight ahead
      let H = [M.R ? -.01 : .0, M.low ? 1.10 : 1.50, nm === 'hook' || nm === 'upper' ? .56 : .87]; if (act.at) { const dx = (act.at[0] - x) / s, dz = (act.at[2] - z) / s; H = [cl(C2 * dx - S * dz, -.22, .22), cl((act.at[1] - y) / s, .95, 1.72), cl(S * dx + C2 * dz - .10, .40, nm === 'hook' || nm === 'upper' ? .68 : .93)]; } const W1 = M.R ? R : L, k = q('hit'); for (let i = 0; i < 3; i++) W1[i] = G.lerp(W1[i], H[i], k); }
    const pole = (e, sg) => e < 0 ? dir(sg * .55, -.80, -.1) : dir(sg * G.lerp(.42, 1.1, e), G.lerp(-1, .18, e), G.lerp(-.1, .1, e)), up = (e, k, sg) => nm === 'upper' && k > .3 ? dir(0, .1, -1) : k > .4 ? dir(-sg * G.lerp(.25, .2, k), 1, -.1) : dir(-sg, .12, -.15);
    const ik = { L: { p: root(...L), pole: pole(q('Le'), 1), palm: up(q('Le'), M.R ? 0 : q('hit'), 1), curl: 1.75 }, R: { p: root(...R), pole: pole(q('Re'), -1), palm: up(q('Re'), M.R ? q('hit') : 0, -1), curl: 1.75 } };
    const foot = (X, Z, yw, tip, H = 0) => { const F = mul(m9(), ry(m9(), h + yw * D2R), rx(m9(), tip * D2R)), sg = X > 0 ? 1 : -1, ba = root(X, .030 + H, Z), o = v3(F, -sg * .006 * s, .060 * s, -.136 * s); return { p: add(ba, o), F, pole: dir(Math.sin(yw * D2R) * .6 + sg * .22, H > .2 ? .6 : .1, 1), bend: H > .02 ? 0 : tip }; };
    return { ik, feet: [foot(.125, .215, q('LYw'), q('Lh')), foot(q('Fx'), q('Fz'), q('RYw'), q('Rh'), q('Fy'))] };
  }

  /* ---------- falling down: the pose comes from the weight of the body (ragdoll.js) ---------- */
  const mixW = (o, A, B, t) => { const m = i => A[i] + (B[i] - A[i]) * t; return frame(o, nrm([-m(1), -m(4), -m(7)]), nrm([m(2), m(5), m(8)])); }, Hw = m9();
  const rail = (x, z) => { const c = G.city.coast, L = []; if (c && c.x1) { if (x < c.x0 + 8) L.push({ x0: c.x0 - 90, x1: c.x0 + .3, z0: z - 90, z1: z + 90, h: 9 }); if (x > c.x1 - 8) L.push({ x0: c.x1 - .3, x1: c.x1 + 90, z0: z - 90, z1: z + 90, h: 9 }); if (z < c.z0 + 8) L.push({ x0: x - 90, x1: x + 90, z0: c.z0 - 90, z1: c.z0 + .3, h: 9 }); if (z > c.z1 - 8) L.push({ x0: x - 90, x1: x + 90, z0: c.z1 - .3, z1: c.z1 + 90, h: 9 }); } return L; };
  const env = { ground: (x, z) => x < -1500 ? 0 : G.city.groundY(x, z), walls: (x, z) => x < -1500 ? (G.inside.on ? G.inside.query(x, z, 2) : []) : [...G.city.query(x, z, 2)].filter(b => b.h > .3 && b.k !== 'car').concat(rail(x, z)), cars: (x, z) => x < -1500 ? [] : G.traffic.cars.concat(G.city.parked || []).filter(c => !c.gone && Math.hypot(c.x - x, c.z - z) < 6).map(c => ({ x: c.x, z: c.z, h: c.ry != null ? c.ry : c.h, L: c.L || 4.6, W: c.W || 1.9 })) };
  let awake = 0, awakeF = -1;
  /* ways up from the ground */
  const ZERO = { sx: 0, sz: 0, rol: 0, yaw: 0, s1y: 0, s1r: 0, s2y: 0, s2r: 0, nky: 0, hdy: 0, hdr: 0, lt: 4, rt: 4, lo: 0, ro: 0, Lp: 0, Rp: 0, Lw: 0, Rw: 0, Lc: 14, Rc: 14 };
  const SITUP = Object.assign({}, ZERO, { gnd: 0, y: -.345, pit: -35, s1: 20, s2: 16, nk: 8, hd: 12, Lf: -34, La: 24, Lt: 0, Le: 14, Rf: -30, Ra: 26, Rt: 0, Re: 18, lf: 90, la: 8, lk: 80, lh: 0, rf: 74, ra: 12, rk: 58, rh: -4 });
  const FOURS = Object.assign({}, ZERO, { gnd: 0, y: .27, pit: 62, s1: 8, s2: 6, nk: -14, hd: -22, Lf: 66, La: 12, Lt: 0, Le: 16, Rf: 62, Ra: 14, Rt: 0, Re: 22, lf: 74, la: 6, lk: 98, lh: -24, rf: 66, ra: 8, rk: 92, rh: -24 });
  const KNEE = Object.assign({}, ZERO, { gnd: 1, y: 0, pit: 6, s1: 24, s2: 14, nk: -4, hd: -8, Lf: 46, La: 14, Lt: 10, Le: 40, Rf: 24, Ra: 16, Rt: 6, Re: 34, lf: 88, la: 9, lk: 108, lh: 20, rf: -4, ra: 6, rk: 98, rh: 24, yaw: -6 });
  /* the moment they lose it: where every joint is, how fast it moves, and what hit them */
  function fallen(who, a, sk, s, act, bag) {
    const M = a.m, Q = a.pm, J = sk.J, R = G.RAG, t = Math.max(1 / 90, a.dt || 1 / 60), of = i => R.JOINT[i] < 0 ? [4, J[4][0], J[4][1] + .17, J[4][2] + .01] : [R.JOINT[i], ...J[R.JOINT[i]]], at = (m, i) => { const [b, x, y, z] = of(i), k = b * 12; return [m[k] * x + m[k + 1] * y + m[k + 2] * z + m[k + 3], m[k + 4] * x + m[k + 5] * y + m[k + 6] * z + m[k + 7], m[k + 8] * x + m[k + 9] * y + m[k + 10] * z + m[k + 11]]; };
    const hit = who._j && G.simT - who._j.t < .3 ? who._j : null, zone = hit ? hit.z === 'head' ? 'head' : hit.z === 'legs' ? 'legs' : 'body' : null, r = R.make(sk, s, i => at(M, i), i => { const p = at(M, i), q = at(Q, i); return p.map((v, c) => act.body ? 0 : cl((v - q[c]) / t, -5, 5)); }, { limp: act.air ? 0 : zone === 'head' ? .10 : zone === 'legs' ? .08 : (who === G.player.S ? .16 : .42) + (a.seed % 1) * .25, bag: bag ? .27 : 0 });
    if (act.air && act.air.v) { const v = act.air.v, w = Math.hypot(v[0], v[2]) || 1, k = 3 + (a.seed % 1) * 3; R.throw(r, v, [v[2] / w * k, (a.seed % .7 - .35) * 6, -v[0] / w * k]); act.air.rag = r; }
    else if (hit) { const k = Math.min(3.2, .55 + hit.k * .95) * (zone === 'head' ? 1.7 : zone === 'legs' ? 1.5 : 1); R.push(r, [Math.sin(hit.a) * k, .15 * k, Math.cos(hit.a) * k], zone); } return r;
  }
  /* the points -> bone frames and positions */
  function bodyPose(r, sk, s) {
    const R = G.RAG, p = i => R.pt(r, i), J = sk.J, lf = nrm(sub(p(R.HL), p(R.HR))), up = nrm(sub(p(R.CH), p(R.PEL))), fw = nrm(cross(lf, up)), lc = nrm(sub(p(R.SL), p(R.SR))), uc = nrm(sub(p(R.NK), p(R.CH))), fc = nrm(cross(lc, uc)), neg = v => [-v[0], -v[1], -v[2]];
    frame(W[0], neg(nrm(cross(fw, lf))), fw); frame(W[2], neg(nrm(cross(fc, lc))), fc); mixW(W[1], W[0], W[2], .5); P[0] = p(R.PEL); child(sk, 1, s); child(sk, 2, s); child(sk, 3, s);
    const uh = nrm(sub(p(R.HD), p(R.NK))), fh = nrm(cross(lc, uh)), tilt = Math.atan2(J[4][2] + .01 - J[3][2], J[4][1] + .17 - J[3][1]); frame(tmp, neg(nrm(cross(fh, lc))), fh); mul(Hw, tmp, rx(tmp2, -tilt)); mixW(W[3], W[2], Hw, .5); child(sk, 4, s); W[4].set(Hw);
    for (const k of [0, 1]) { const el = p(k ? R.ER : R.EL), wr = p(k ? R.WR : R.WL), A = child(sk, k ? 9 : 5, s), po = sub(el, A), d = nrm(sub(wr, el)), pm = Math.abs(dot(d, fc)) > .85 ? lc : fc; armIK(sk, s, k, wr, null, po, .45, pm); }
    for (const k of [0, 1]) {
      const hp = child(sk, k ? 17 : 13, s), kn = p(k ? R.KR : R.KL), an = p(k ? R.AR : R.AL), to = p(k ? R.TR : R.TL), b = k ? 19 : 15, mid = [0, 1, 2].map(i => (hp[i] + an[i]) / 2), po = add(sub(kn, mid), fw, .04), zs = nrm(sub(to, an)), dn = nrm(sub(an, kn)); let xs = sub(lf, zs.map(v => v * dot(lf, zs))); if (Math.hypot(...xs) < .25) xs = cross(neg(dn), zs); xs = nrm(xs); const ys = cross(zs, xs), zb = nrm(sub(J[b + 1], J[b])), xb = nrm([1, 0, -zb[0] / (zb[2] || 1)]), yb = cross(zb, xb), F = m9(); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) F[i * 3 + j] = xs[i] * xb[j] + ys[i] * yb[j] + zs[i] * zb[j]; legIK(sk, s, k, an, F, po);
    }
  }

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
    const zf = [H[2], H[5], H[8]]; frame(tmp2, e2, zf); mul(W[b + 1], tmp2, R ? sk.D2R : sk.D2L); P[b + 2] = Tw; mul(W[b + 2], H, R ? sk.D2R : sk.D2L); child(sk, b + 3, s); mul(tmp, H, rz(t4, -sg * (curl + .35 * sm(1.4, 1.7, curl)))); const fk = 1 - .46 * sm(1.4, 1.7, curl); tmp[1] *= fk; tmp[4] *= fk; tmp[7] *= fk; mul(W[b + 3], tmp, R ? sk.D2R : sk.D2L);   // a closed fist: the fingers fold in, so they get shorter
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
    else { ry(t4, h); mul(W[0], t4, yxz(tmp, p[K.yaw] * r, p[K.pit] * r, p[K.rol] * r)); const lay = Math.abs(sin(p[K.pit] * r)); const lx = p[K.sx] * s, lz = p[K.sz] * s; P[0] = [x + cos(h) * lx + sin(h) * lz, y + G.lerp(up, .115 * s, lay) + p[K.y] * s, z - sin(h) * lx + cos(h) * lz]; }
    child(sk, 1, s); mul(W[1], W[0], yxz(tmp, p[K.s1y] * r, p[K.s1] * r, p[K.s1r] * r)); child(sk, 2, s); mul(W[2], W[1], yxz(tmp, p[K.s2y] * r, p[K.s2] * r, p[K.s2r] * r)); child(sk, 3, s); mul(W[3], W[2], yxz(tmp, p[K.nky] * r, p[K.nk] * r, 0)); child(sk, 4, s); mul(W[4], W[3], yxz(tmp, p[K.hdy] * r, p[K.hd] * r, p[K.hdr] * r));
    for (const R of [0, 1]) {
      const g = R ? -1 : 1, i = R ? K.Rf : K.Lf, b = R ? 9 : 5, ik = act.ik && act.ik[R ? 'R' : 'L'];
      if (ik) { const o = ik.local ? add(P[ik.b || 2], v3(W[ik.b || 2], (ik.p[0] - sk.J[ik.b || 2][0]) * s, (ik.p[1] - sk.J[ik.b || 2][1]) * s, (ik.p[2] - sk.J[ik.b || 2][2]) * s)) : ik.p, pl = ik.pole ? (ik.local ? v3(W[2], ...ik.pole) : ik.pole) : v3(W[2], g * .7, -.6, -.45); armIK(sk, s, R, o, ik.H || (ik.hd ? frame(m9(), nrm(v3(W[ik.b || 2], ...ik.hd)), v3(W[ik.b || 2], ...ik.hz)) : null), pl, ik.curl != null ? ik.curl : 1.2, ik.palm ? (ik.local ? v3(W[2], ...ik.palm) : ik.palm) : null); continue; }
      child(sk, b, s); mul(S, W[2], mul(tmp, mul(tmp2, rx(t1, -p[i] * r), rz(t2, g * p[i + 1] * r)), ry(t3, g * -p[i + 2] * r))); mul(W[b], S, R ? sk.D1R : sk.D1L); child(sk, b + 1, s);
      mul(S2, S, mul(tmp, rx(t1, -p[i + 3] * r), ry(t2, g * -p[i + 4] * r))); mul(W[b + 1], S2, R ? sk.D2R : sk.D2L); child(sk, b + 2, s); mul(S, S2, rz(t1, -g * p[i + 5] * r)); mul(W[b + 2], S, R ? sk.D2R : sk.D2L); child(sk, b + 3, s); mul(S2, S, rz(t1, -g * p[i + 6] * r)); mul(W[b + 3], S2, R ? sk.D2R : sk.D2L);
    }
    for (const R of [0, 1]) {
      const g = R ? -1 : 1, i = R ? K.rf : K.lf, b = R ? 17 : 13, ft = rd ? rd.feet[R] : act.feet && act.feet[R];
      if (ft) { legIK(sk, s, R, ft.p, ft.F, ft.pole || v3(W[0], g * .22, .1, 1)); if (ft.bend) mul(W[b + 3], ft.F, rx(t1, -ft.bend * r)); continue; }
      child(sk, b, s); mul(W[b], W[0], mul(tmp, mul(tmp2, rx(t1, -p[i] * r), rz(t2, g * p[i + 1] * r)), ry(t3, g * p[i + 2] * r))); child(sk, b + 1, s); mul(W[b + 1], W[b], rx(t1, p[i + 3] * r)); child(sk, b + 2, s); mul(W[b + 2], W[b + 1], rx(t1, -p[i + 4] * r)); child(sk, b + 3, s); mul(W[b + 3], W[b + 2], rx(t1, -p[i + 5] * r));
    }
    solve.dy = 0; if (!rd && p[K.gnd] > .01) { let lo = 1e9; for (const [b, a, c, e] of SOLE_PTS) { const j = sk.J[b], w = W[b], q = P[b][1] + (w[3] * (a - j[0]) + w[4] * (c - j[1]) + w[5] * (e - j[2])) * s; if (q < lo) lo = q; } const dy = solve.dy = (y + p[K.y] * s - lo) * p[K.gnd]; for (let b = 0; b < NB; b++) P[b] = [P[b][0], P[b][1] + dy, P[b][2]]; }
  }
  /* when somebody switches to something else (gun down, fists up, phone away) the hands and feet start from where they are and close the gap */
  const EFF = [7, 11, 15, 19];
  function settle(sk, a, s, x, y, z, h, mode, dt, fresh) {
    const E = a.E || (a.E = { m: ['', '', '', ''], l: EFF.map(() => [0, 0, 0]), o: EFF.map(() => [0, 0, 0]), t: new Float32Array(4).fill(9) }), S0 = sin(h), C0 = cos(h);
    for (let e = 0; e < 4; e++) {
      const R = e & 1, leg = e > 1, b = EFF[e], w = P[b], dx = w[0] - x, dz = w[2] - z, q = [(C0 * dx - S0 * dz) / s, (w[1] - y) / s, (S0 * dx + C0 * dz) / s], l = E.l[e], of = E.o[e], D = leg ? .20 : .28;
      if (fresh || E.m[e] === '') { E.m[e] = mode[e]; E.t[e] = 9; } else if (E.m[e] !== mode[e]) { for (let i = 0; i < 3; i++) of[i] = l[i] - q[i]; E.t[e] = Math.hypot(...of) > 1.3 ? 9 : 0; E.m[e] = mode[e]; }
      if (E.t[e] < D) { E.t[e] += dt; const k = 1 - sm(0, D, E.t[e]); if (k > .004) {
        for (let i = 0; i < 3; i++) q[i] += of[i] * k; const T = [x + (C0 * q[0] + S0 * q[2]) * s, y + q[1] * s, z + (-S0 * q[0] + C0 * q[2]) * s], tip = W[b + 1].slice();
        if (leg) legIK(sk, s, R, T, W[b].slice(), [W[b - 2][2], W[b - 2][5], W[b - 2][8]]); else { const H = mul(m9(), W[b], tr(R ? sk.D2R : sk.D2L)), po = sub(P[b - 1], P[b - 2]); armIK(sk, s, R, T, H, add(po, sub(w, P[b - 2]), -.35), 1); } W[b + 1].set(tip); } }
      l[0] = q[0]; l[1] = q[1]; l[2] = q[2];
    }
  }
  /* a foot that has been put down stays put until it leaves the ground, however fast they really move */
  function plant(sk, a, s, dt, v, fresh) {
    const Q = a.Q || (a.Q = [{ ox: 0, oz: 0 }, { ox: 0, oz: 0 }]), run = runK(v);
    for (const R of [0, 1]) {
      const q = Q[R], b = R ? 17 : 13, f = (a.ph + R * .5) % 1, on = !fresh && f > G.lerp(.06, .03, run) && f < G.lerp(.58, .36, run), B = P[b + 3]; if (fresh) { q.on = false; q.ox = q.oz = 0; }
      if (on && !q.on) { q.x = B[0] + q.ox; q.z = B[2] + q.oz; } q.on = on;
      if (on) { q.ox = q.x - B[0]; q.oz = q.z - B[2]; const d = Math.hypot(q.ox, q.oz), m = .17 * s; if (d > m) { q.ox *= m / d; q.oz *= m / d; q.x = B[0] + q.ox; q.z = B[2] + q.oz; } } else { const k = Math.exp(-dt * 12); q.ox *= k; q.oz *= k; }
      if (Math.abs(q.ox) + Math.abs(q.oz) > .003) { const toe = W[b + 3].slice(), an = P[b + 2]; legIK(sk, s, R, [an[0] + q.ox, an[1], an[2] + q.oz], W[b + 2].slice(), [W[b][2], W[b][5], W[b][8]]); W[b + 3].set(toe); }
    }
  }
  /* a wound, kept in the shape they stand in when nobody poses them, so it moves with the cloth. It soaks in over a few seconds */
  const JOINTS = { head: [4], face: [4], body: [2, 1, 0], legs: [13, 14, 17, 18] };
  function wound(who, q, r, part) {
    const a = who._a; if (!a || !a.sk) return; const M = a.m, J = a.sk.J; let k = -1, bd = 1e9; for (const b of JOINTS[part] || JOINTS.body) { const j = J[b], o = b * 12, c = J[Math.min(b + 1, NB - 1)], y = part === 'legs' ? (j[1] + c[1]) / 2 : j[1] + .08, d = Math.hypot(...[0, 1, 2].map(i => M[o + i * 4] * j[0] + M[o + i * 4 + 1] * y + M[o + i * 4 + 2] * j[2] + M[o + i * 4 + 3] - q[i])); if (d < bd) { bd = d; k = o; } }
    const s2 = M[k] * M[k] + M[k + 4] * M[k + 4] + M[k + 8] * M[k + 8], d = [q[0] - M[k + 3], q[1] - M[k + 7], q[2] - M[k + 11]], p = [0, 1, 2].map(c => (M[k + c] * d[0] + M[k + 4 + c] * d[1] + M[k + 8 + c] * d[2]) / s2);
    if (part === 'face') { p[0] = (Math.random() - .5) * .03; p[1] = 1.625; p[2] = .115; } else if (part === 'head') { const c = [0, 1.70, .01], v = nrm(sub(p, c)); for (let i = 0; i < 3; i++) p[i] = c[i] + v[i] * .100; } else if (part !== 'legs') { p[1] = cl(p[1], .98, 1.46); const l = Math.hypot(p[0] / .165, (p[2] + .01) / .120) || 1; p[0] /= l; p[2] = (p[2] + .01) / l - .01; }
    const W0 = who._w || (who._w = []); if (W0.length > 3) W0.splice(W0.findIndex(w => w.f) < 0 ? 0 : W0.findIndex(w => w.f), 1); W0.push({ p, r, t: G.simT, f: part === 'face' }); }
  /* somebody takes a hit: a = which way it pushes (world angle), k = how hard (1 a good punch), z = head, body or legs */
  function jolt(who, a, k, z) { who._j = { a, k, z, t: G.simT, n: (who._j ? who._j.n : 0) + 1 }; }
  const LONG = { ar: 1, shotgun: 1, scout: 1, sniper: 1, rpg: 1 }, P2 = new Float32Array(NP);
  const hypot2 = (a, b) => a * a + b * b;
  const LODD = [[8, 20], [11, 28], [16, 40]];
  /* put a person into the frame. who: an object that lives as long as they do (animation memory is kept on it).
     act: { v, down, prone, phone, cross, talk, flee, dodge, sit, lean, smoke, dance, film, cheer, weapon, aim, swing 0..1 (stab), punch, boot, guard, block,
     reload 0..1, kick, hop 0..1 (vault), squat 0..1, low 0..1, sneak, look:[x,y,z], ride:{...} } */
  function draw(sc, who, x, y, z, h, L, act) {
    const F = G.frameN || 0, a = who._a || (who._a = { f: -9, ph: (L.sty || Math.random()) * 7 % 1, x, z, v: 0, h, k: '', t: 1, from: new Float32Array(NP), cur: new Float32Array(NP), m: new Float32Array(NB * 12), pm: new Float32Array(NB * 12), hy: 0, hp: 0, seed: Math.random() * 40 }), fresh = a.f !== F - 1;
    // somebody down the street moves on every picture, but takes up a new pose only every other one: nobody can tell, and it is half the work
    let dt = Math.min(.1, G.frameDt || 1 / 60); { const e = sc.cam.eye, q = 18 * (G.lodK || 1); if (!fresh && a.f !== F && !act.ride && !act.weapon && !(act.down > 0) && act.hop == null && !a.rg && who !== G.player.S && hypot2(x - e[0], z - e[2]) > q * q && !a.half) {
      const M = a.pm, N = a.pm = a.m, dx = x - a.sx, dy = y - a.sy, dz = z - a.sz; a.m = M; M.set(N); for (let k = 3; k < M.length; k += 12) { M[k] += dx; M[k + 4] += dy; M[k + 8] += dz; } a.f = F; a.half = dt; } }
    a.sx = x; a.sy = y; a.sz = z;
    if (a.f !== F) {
      if (a.half) { dt = Math.min(.1, dt + a.half); a.half = 0; }
      const ds = Math.hypot(x - a.x, z - a.z); if (fresh || ds > 2) { a.v = act.v || 0; a.h = h; } else { a.v += (cl(ds / Math.max(dt, .001), 0, 8) - a.v) * Math.min(1, dt * 12); let turn = 0, back = 1; if ((act.weapon && act.aim || act.guard || act.block) && ds > 1e-4) { turn = G.angDiff(h, Math.atan2(x - a.x, z - a.z)); if (Math.abs(turn) > 1.75) { back = -1; turn = G.angDiff(PI, turn); } } a.turn = (a.turn || 0) + (turn - (a.turn || 0)) * Math.min(1, dt * 9); a.ph = (a.ph + back * ds / (L.s || 1) / stride(a.v) + 1) % 1; } if (act.tread != null) { a.v = act.tread; a.ph = (act.phase != null ? act.phase : a.ph + act.tread * dt / stride(act.tread)) % 1; } a.x = x; a.z = z;
      { const h0 = a.h; if (fresh || act.ride) a.h = h; else a.h += G.angDiff(a.h, h) * Math.min(1, dt * 12); const yr = fresh ? 0 : cl(G.angDiff(h0, a.h) / Math.max(dt, .001), -9, 9), ac = fresh ? 0 : cl((a.v - (a.v0 || 0)) / Math.max(dt, .001), -12, 12); a.v0 = a.v; a.yr = (a.yr || 0) + (yr - (a.yr || 0)) * Math.min(1, dt * 9); a.ac = (a.ac || 0) + (ac - (a.ac || 0)) * Math.min(1, dt * 7); }
      const hh0 = a.h, T = G.simT + a.seed, sk = L.fem ? BODY.F : BODY.M, s = L.s || 1, p = cur, _sk = a.sk = sk, box = (act.punch != null || act.boot != null || act.guard || act.block) && !act.ride && !(act.down > 0), turn = act.tread == null && !act.ride && !act.aim ? Math.min(.9, Math.abs(a.yr) * .24) * (Math.abs(a.yr) > .9 ? 1 : 0) : 0; let key, fp = null;
      if (act.sit) { const k = Math.floor((L.sty || 0) * 2.99), q = seated(x, y, z, h, s, k, T); act = Object.assign({}, act, { ride: q.ride, ik: q.ik }); if (k === 2) { act.phone = 1; act.ik = { R: { local: true, p: [-.09, 1.13, .27], pole: [-.55, -.85, -.1], hd: [.22, .70, .66], hz: [-.93, .23, .10], curl: .75 }, L: { local: true, p: [.05, 1.07, .27], pole: [.6, -.8, -.1], palm: [-.4, .8, .3], curl: .8 } }; act.ride.pose.hd = 22; act.ride.pose.hdy = act.ride.pose.nky = 0; } }
      if (act.down > 0) { key = 'down'; lie(p, act.prone, act.pose != null ? act.pose : (a.seed * 7.7) % 1); if (act.air) { const q = act.air.p, w = Math.min(1, Math.abs(Math.sin(q * D2R / 2)) * 1.6); p[K.pit] += q; p[K.lf] += (40 + sin(T * 13) * 30) * w; p[K.rf] += (30 - sin(T * 11) * 34) * w; p[K.lk] += (50 + sin(T * 9) * 30) * w; p[K.La] += sin(T * 12) * 40 * w; p[K.Ra] += (30 + sin(T * 10 + 1) * 40) * w; p[K.s1] += sin(T * 8) * 14 * w; } }
      else if (act.ride) { key = 'ride'; p.fill(0); set(p, { Lc: 80, Rc: 80 }); set(p, act.ride.pose || {}); }
      else if (act.hop != null) { key = act.vault ? 'vault' : 'hop'; stand(p, T, L); }
      else if (box && (a.v < .40 || act.punch != null || act.boot != null)) { key = 'fight'; fp = fightPose(p, x, y, z, hh0, s, act, T, a); }
      else if (a.v > .22 || turn > .22) {
        const long = LONG[act.weapon], v = Math.max(a.v, turn); if (a.v <= .22) a.ph = (a.ph + turn * dt / stride(turn)) % 1;   // turning on the spot takes small steps
        key = act.weapon && act.aim ? 'aimw' : 'move'; gait(p, a.ph, v, L, { arms: act.phone ? .4 : act.pocket || act.cross ? .5 : 1, gun: act.weapon ? long ? 'long' : 'one' : null, ready: key === 'aimw' ? .75 : box ? .6 : act.flee ? .12 : 0 });
        p[K.pit] += cl(a.ac * 1.1, -7, 9) * (1 - .6 * (box ? 1 : 0)); p[K.rol] -= cl(a.yr * a.v * 1.15, -11, 11); p[K.nky] += cl(a.yr * 4, -16, 16); p[K.hdy] += cl(a.yr * 5, -18, 18);   // lean into starts, stops and turns; the head leads
        if (box) fp = fightPose(P2, x, y, z, hh0, s, act, T, a); if ((key === 'aimw' || box) && a.turn) { const q = a.turn / D2R; p[K.yaw] += q; p[K.s1y] -= q * .5; p[K.s2y] -= q * .5; } }
      else { key = act.lean ? 'lean' : act.dance ? 'dance' : act.film ? 'film' : act.cheer ? 'cheer' : act.smoke ? 'smoke' : act.cross ? 'cross' : act.pocket ? 'pock' : act.phone ? 'phone' : act.talk ? 'talk' : act.dodge ? 'dodge' : act.weapon ? 'arm' : 'stand'; stand(p, T, L); }
      const local = {}; let ik = null;
      if (key !== 'down' && !act.ride) {
        if (act.cross && a.v < .3) { ik = { L: { local: true, p: [-.085, 1.205, .165], pole: [.8, -.7, .1], palm: [0, 1, 0], curl: .5 }, R: { local: true, p: [.075, 1.235, .195], pole: [-.8, -.7, .1], palm: [0, 1, 0], curl: .4 } }; p[K.s2] += 3; p[K.hd] -= 2; }
        else if (act.pocket && a.v < 2) { ik = { L: { local: true, b: 0, p: [.205, .985, .045], pole: [.55, .1, -.9], palm: [-.3, .1, 1], curl: .5 }, R: { local: true, b: 0, p: [-.205, .985, .045], pole: [-.55, .1, -.9], palm: [.3, .1, 1], curl: .5 } }; }
        if (act.phone) { (ik = ik || {}).R = { local: true, p: [-.075, 1.215, .235], pole: [-.55, -.85, -.1], hd: [.22, .70, .66], hz: [-.93, .23, .10], curl: .75 }; p[K.hd] = 22; p[K.nk] = 12; p[K.hdy] = -4; p[K.nky] = -3; if (act.phone === 2) { ik.R = { local: true, b: 4, p: [-.116, 1.528, .062], pole: [-.42, -.90, .04], hd: [.16, .96, -.20], hz: [-.1, -.1, -.95], curl: .7 }; p[K.hd] = 2; p[K.nk] = 2; p[K.hdy] = 6; } }
        if (who.talk) { p[K.hd] += (a.mo || 0) * .10; p[K.hdy] += Math.sin(T * 1.3) * 2.5; }   // the head goes with the words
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
        if (fp) ik = fp.ik;
      }
      if (act.squat && key !== 'down' && !act.ride) { const q = cl(act.squat, 0, 1); p[K.lf] += 34 * q; p[K.rf] += 30 * q; p[K.lk] += 58 * q; p[K.rk] += 54 * q; p[K.lh] += 22 * q; p[K.rh] += 22 * q; p[K.s1] += 20 * q; p[K.hd] -= 12 * q; p[K.La] += 14 * q; p[K.Ra] += 14 * q; }
      if (act.low > .01 && key !== 'down' && !act.ride) { // down behind something: one knee on the ground, or bent legs while moving
        const q = cl(act.low, 0, 1), mv = sm(.2, .9, a.v), to = (k, v) => { p[k] += (v - p[k]) * q * (1 - mv); }; const tk = act.tuck ? 1 : 0; to(K.lf, 86 + 28 * tk); to(K.lk, 106 + 30 * tk); to(K.lh, 20 + 2 * tk); to(K.la, 9); to(K.rf, -4 + 58 * tk); to(K.rk, 98 + 44 * tk); to(K.rh, 24 + 8 * tk); to(K.ra, 6); to(K.yaw, -6);
        p[K.lf] += 34 * q * mv; p[K.rf] += 34 * q * mv; p[K.lk] += 62 * q * mv; p[K.rk] += 62 * q * mv; p[K.lh] += 26 * q * mv; p[K.rh] += 26 * q * mv; p[K.s1] += (act.aim ? 6 : 25) * q; p[K.s2] += (act.aim ? 3 : 17) * q; p[K.hd] -= (act.aim ? 6 : 14) * q;
        if (act.sneak) { const w = Math.sin(a.ph * 2 * PI) * mv; p[K.Lf] += (24 + 9 * w - p[K.Lf]) * .9; p[K.Rf] += (24 - 9 * w - p[K.Rf]) * .9; p[K.Le] += (74 - p[K.Le]) * .9; p[K.Re] += (74 - p[K.Re]) * .9; p[K.La] += (17 - p[K.La]) * .9; p[K.Ra] += (17 - p[K.Ra]) * .9; p[K.Lc] += (28 - p[K.Lc]) * .8; p[K.Rc] += (28 - p[K.Rc]) * .8; p[K.hd] -= 9 * mv; p[K.lh] += 8 * mv; p[K.rh] += 8 * mv; } }   // hands up in front, on the balls of the feet
      if (key === 'hop') { // push off, knees up, reach for the ground
        const t = act.hop, up = sm(0, .16, t), tk = sm(.10, .42, t) * (1 - sm(.55, .9, t)), dn = sm(.6, .95, t);
        set(p, { sx: 0, sz: 0, y: 0, pit: 6 - 8 * dn, rol: 0, yaw: 0, s1: 6 + 10 * tk, s1y: 0, s1r: 0, s2: 3, s2y: 0, s2r: 0, nk: -3, nky: 0, hd: -4 - 4 * tk, hdy: 0, hdr: 0, Lf: 40 * up + 24 * tk - 30 * dn, La: 26 + 24 * tk, Lt: 14, Le: 52, Lp: 8, Lw: 4, Lc: 40, Rf: -10 * up + 50 * tk, Ra: 26 + 24 * tk, Rt: 14, Re: 48, Rp: 8, Rw: 4, Rc: 40, lf: 6 + 56 * tk + 16 * dn, la: 5, lt: 6, lk: 8 + 82 * tk + 16 * dn, lh: -24 * tk + 6 * dn, lo: 0, rf: -14 * up + 40 * tk + 22 * dn, ra: 5, rt: 6, rk: 16 + 78 * tk + 8 * dn, rh: -26 * tk + 4 * dn, ro: 0, gnd: 0 });
      } else if (key === 'vault') { // left hand on the fence, both legs swing past on the right
        const t = act.hop, on = sm(.06, .26, t) * (1 - sm(.6, .82, t)), g = sm(.12, .4, t) * (1 - sm(.62, .92, t)), dn = sm(.66, .96, t);
        set(p, { sx: 0, sz: 0, y: 0, pit: 16 * on - 6 * dn, rol: 20 * g, yaw: -14 * g, s1: 14 * on + 6, s1y: 8 * g, s1r: -10 * g, s2: 6, s2y: 8 * g, s2r: -8 * g, nk: -4, nky: 0, hd: -10 * on, hdy: 0, hdr: 0, Lf: 30 * on, La: 24, Lt: 0, Le: 22, Lp: 0, Lw: 0, Lc: 12, Rf: 34 * g, Ra: 40 * g + 10, Rt: 20, Re: 58, Rp: 6, Rw: 4, Rc: 40, lf: 10 + 72 * g + 14 * dn, la: -14 * g, lt: 4, lk: 14 + 66 * g + 12 * dn, lh: -20 * g, lo: 0, rf: 60 * g + 20 * dn - 8, ra: 22 * g, rt: 8, rk: 20 + 46 * g + 6 * dn, rh: -24 * g, ro: 0, gnd: 0 });
        if (on > .5) ik = { L: { local: true, b: 0, p: [.28, .70, .20], pole: [.9, .1, -.5], palm: [0, -.4, 1], curl: .3 } };
      }
      // ease from the last pose when what they are doing changes
      if (fresh) { a.k = key; a.t = 1; a.from.set(p); a.dn = act.down > 0 ? act.down : 0; } else if (key !== a.k) { a.from.set(a.cur); a.k = key; a.t = 0; }
      const spd = key === 'down' ? 1.75 : key === 'hop' || key === 'vault' ? 11 : 4.2; a.t = Math.min(1, a.t + dt * spd); const w = key === 'down' ? (u => u * u * (1.35 - .35 * u))(Math.min(a.t / .86, 1)) : sm(0, 1, a.t); if (w < 1) for (let i = 0; i < NP; i++) p[i] = a.from[i] + (p[i] - a.from[i]) * w;
      if (key === 'down' && a.t < 1) { const q = sin(cl(a.t / .8, 0, 1) * PI), b = sin(cl((a.t - .80) / .20, 0, 1) * PI); p[K.lk] += 74 * q; p[K.rk] += 62 * q; p[K.lf] += 40 * q; p[K.rf] += 26 * q; p[K.y] -= .30 * q; p[K.La] += 26 * q; p[K.Rf] += 30 * q; p[K.Re] += 30 * q; p[K.hd] += (act.prone ? -16 : 18) * q - 7 * b; p[K.y] += .025 * b; p[K.s2] += 9 * b; }
      // glance at something
      if (act.hear) { const u = G.simT * .37 + a.seed * 3.1, n = Math.floor(u), f = (u - n) / .17, r = Math.abs(Math.sin(n * 12.9898 + a.seed) * 43758.5453) % 1; if (f < 1 && r < .6) p[K.hd] += Math.sin(f * PI) * (r < .25 ? 5 : 3.2); }   // listening: a small nod now and then
      let hy = 0, hp = 0; if (act.look && key !== 'down') { const dx = act.look[0] - x, dz = act.look[2] - z, yw = G.angDiff(h, Math.atan2(dx, dz)); if (Math.abs(yw) < 1.5) { hy = cl(yw / D2R, -62, 62); hp = cl(-Math.atan2(act.look[1] - (y + 1.6), Math.hypot(dx, dz)) / D2R, -25, 30); } } const q = Math.min(1, dt * 5); a.hy += (hy - a.hy) * q; a.hp += (hp - a.hp) * q; p[K.nky] += a.hy * .4; p[K.hdy] += a.hy * .6; p[K.hd] += a.hp;
      // being hit shakes the head and the body like a spring
      const J = who._j, V = a.J || (a.J = new Float32Array(12)); if (J && J.n !== a.jn) { a.jn = J.n; if (!fresh) { const d = G.angDiff(a.h, J.a), fx = sin(d), fz = cos(d), k = J.k, hd = J.z === 'head' ? 1 : .35, bd = J.z === 'head' ? .45 : 1; V[6] += fz * k * 760 * hd; V[7] += fx * k * 900 * hd; V[8] += (J.z === 'body' ? Math.abs(fz) * .9 : fz) * k * 330 * bd; V[9] += fx * k * 420 * bd; V[10] -= fx * k * 330 * bd; V[11] += k * (J.z === 'legs' ? 260 : 90); } }
      { let on = 0; for (let i = 0; i < 6; i++) { V[6 + i] += (-250 * V[i] - 10.5 * V[6 + i]) * dt; V[i] += V[6 + i] * dt; on += Math.abs(V[i]); } if (on > .05 && key !== 'down') { p[K.hd] += cl(V[0], -40, 34); p[K.nk] += cl(V[0], -40, 34) * .45; p[K.hdy] += cl(V[1], -50, 50); p[K.nky] += cl(V[1], -50, 50) * .3; p[K.s2] += cl(V[2], -24, 26); p[K.s1] += cl(V[2], -24, 26) * .5; p[K.s2y] += cl(V[3], -30, 30); p[K.s2r] += cl(V[4], -20, 20); p[K.lk] += cl(V[5], 0, 26); p[K.rk] += cl(V[5], 0, 26); p[K.lf] += cl(V[5], 0, 26) * .5; p[K.rf] += cl(V[5], 0, 26) * .5; } }
      a.cur.set(p); let wm = null; const o = Object.assign({}, act, { ik, feet: fp && key === 'fight' ? fp.feet : null });
      if (act.weapon && act.ride && key !== 'down') { wm = oneHand(sk, p, x, y, z, a.h, s, act, a, dt); if (!wm) a.wm = null; }
      else if (act.weapon && !act.ride && key !== 'down') { hold(sk, p, x, y, z, a.h, s, act, o, a, dt); wm = 1; }
      else if (!(key === 'down' && a.rg)) solve(sk, p, x, y, z, a.h, s, act.ride ? act : o);
      if (awakeF !== F) { awakeF = F; awake = 0; }
      if (key !== 'down') a.stiff = false; else if (!a.rg && !a.stiff) { if (!fresh && !act.ride && act.pose == null && (awake < 7 || who === G.player.S) && Math.hypot(x - sc.cam.eye[0], z - sc.cam.eye[2]) < 48) a.rg = fallen(who, a, sk, s, act, L.bag); else a.stiff = true; }   // far away or out of sight: the drawn fall will do
      if (a.rg) {
        const r = a.rg, R = G.RAG, to = act.body || who;   // body: whoever is drawn is thrown off something and goes his own way
        if (key === 'down') {
          const J = who._j, b = act.air; if (r.up) { r.up = 0; r.jn = J && J.n; r.t = r.low = 0; r.limp = .08; r.asleep = r.thud = false; if (J && G.simT - J.t < .3) R.push(r, [sin(J.a) * J.k, .1, cos(J.a) * J.k], J.z); }
          if (J && J.n !== r.jn) { if (r.jn != null && r.t > .05) { const k = Math.min(1.6, J.k); r.t = Math.min(r.t, 1); r.low = Math.min(r.low, .9); R.push(r, [sin(J.a) * k, .55 * k, cos(J.a) * k], J.z); } r.jn = J.n; }   // more bullets move them
          if (b && b.v && !b.rag) { b.rag = r; r.t = r.low = 0; r.thud = false; R.throw(r, b.v, [b.v[2], (a.seed % .7 - .35) * 6, -b.v[0]]); }
          if (!r.asleep) { awake++; if (fresh) for (let i = 0; i < 90 && !r.asleep; i++) R.step(r, 1 / 60, env); else R.step(r, dt, env); if (!Number.isFinite(r.p[0] + r.p[21] + r.p[42])) { a.rg = null; a.stiff = true; solve(sk, p, x, y, z, a.h, s, o); } else if (to.x != null) { to.x = r.p[0]; to.z = r.p[2]; if (act.body) to.doll = r; a.x = x = r.p[0]; a.z = z = r.p[2]; } if (!r.thud && r.t > .15 && r.touch > 4) { r.thud = true; const e = sc.cam.eye; if (G.audio && G.audio.thud) G.audio.thud(.5 / (1 + Math.hypot(x - e[0], z - e[2]) / 7)); } } if (a.rg) bodyPose(r, sk, s);
        } else if (fresh || Math.hypot(x - r.p[0], z - r.p[2]) > 3 || (r.up = (r.up || 0) + dt / (act.up || 1.5)) >= 1 || act.ride) a.rg = null;
        else { // back on their feet: sit up or push up from the ground, onto one knee, into a crouch, and stand
          const u = r.up, g = P2, i = R.CH * 3;
          if (r.hh == null || r.up0 !== r) { r.up0 = r; const lc = sub(R.pt(r, R.SL), R.pt(r, R.SR)), uc = sub(R.pt(r, R.NK), R.pt(r, R.CH)); r.back = cross(lc, uc)[1] > 0; const q = r.back ? -1 : 1; r.hh = Math.atan2((r.p[i] - r.p[0]) * q, (r.p[i + 2] - r.p[2]) * q); r.mv = r.back ? .34 : -.18; const nx = r.p[0] + sin(r.hh) * r.mv, nz = r.p[2] + cos(r.hh) * r.mv; if (env.walls(nx, nz).some(b => nx > b.x0 - .3 && nx < b.x1 + .3 && nz > b.z0 - .3 && nz < b.z1 + .3)) r.mv = 0; if (to.x != null) { to.x = r.p[0] + sin(r.hh) * r.mv; to.z = r.p[2] + cos(r.hh) * r.mv; if (act.body) to.yaw = r.hh; else to.h = r.hh; who.rising = G.simT + (act.up || 1.5) - .05; a.x = x = to.x; a.z = z = to.z; } }
          if (u < .72) a.h = r.hh; g.set(p); let bx = 0;
          if (u < .30) { set(g, r.back ? SITUP : FOURS); bx = -r.mv; } else if (u < .60) set(g, KNEE); else { const q = 1 - sm(.66, .97, u); g[K.lf] += 62 * q; g[K.rf] += 50 * q; g[K.lk] += 96 * q; g[K.rk] += 84 * q; g[K.lh] += 32 * q; g[K.rh] += 30 * q; g[K.s1] += 30 * q; g[K.s2] += 12 * q; g[K.hd] -= 10 * q; g[K.Lf] += 26 * q; g[K.Rf] += 26 * q; }
          solve(sk, g, x + sin(a.h) * bx, y, z + cos(a.h) * bx, a.h, s, {});
          const T = R.JOINT.map(b => b < 0 ? add(P[4], v3(W[4], 0, .17 * s, .01 * s)) : P[b].slice()); R.pull(r, T, r.up, dt, env); bodyPose(r, sk, s); wm = null;
        }
      }
      if (!act.ride && key !== 'down' && !a.rg) { // hands and feet glide from what they were doing to what comes next, and feet stay where they were put down
        const im = act.weapon ? 'gun' + (a.gm || '') : ik ? key + (act.phone || '') + (act.talk ? 't' : '') + (act.hands ? 'h' : '') + (act.flee ? 'f' : '') : 'free', L0 = act.weapon ? im : ik && ik.L ? im : 'free', R0 = act.weapon ? im : ik && ik.R ? im : 'free', lg = o.feet ? 'set' : key === 'hop' || key === 'vault' ? key : 'free';
        settle(sk, a, s, x, y, z, a.h, [L0, R0, lg, lg], dt, fresh); if (key === 'move' || key === 'aimw') plant(sk, a, s, dt, Math.max(a.v, turn), fresh); else if (a.Q) a.Q[0].on = a.Q[1].on = false; }
      else if (a.E) a.E.m = ['', '', '', ''], a.E.t.fill(9);
      if (wm === 1) wm = attach(sk, s);
      // bone matrices for the shader
      const M = a.pm; a.pm = a.m; a.m = M; for (let b = 0; b < NB; b++) { const w = W[b], j = sk.J[b], q = P[b], k = b * 12; for (let r = 0; r < 3; r++) { const m0 = w[r * 3] * s, m1 = w[r * 3 + 1] * s, m2 = w[r * 3 + 2] * s; M[k + r * 4] = m0; M[k + r * 4 + 1] = m1; M[k + r * 4 + 2] = m2; M[k + r * 4 + 3] = q[r] - (m0 * j[0] + m1 * j[1] + m2 * j[2]); } } if (fresh) a.pm.set(a.m);
      a.f = F; a.dt = dt; { const hw = v3(W[4], 0, .105 * s, .012 * s); a.hc = add(P[4], hw); a.nk = P[3].slice(); } a.head = P[4].slice(); a.hand = P[11].slice(); a.w0 = P[0].slice(); if (who === G.player.S) a.ank = [P[15].slice(), P[19].slice()]; if (wm) { a.wm = wm; }
    }
    const e = sc.cam.eye, d = Math.hypot(x - e[0], z - e[2]) / (G.lodK || 1), q = LODD[G.settings.gfx] || LODD[1], l = d < q[0] ? 0 : d < q[1] ? 1 : 2, ph = (act.phone || act.film) && d < 30;
    { const e = sc.cam && sc.cam.eye; if (e && Math.abs(x - e[0]) < .5 && Math.abs(z - e[2]) < .5 && e[1] < y + 2 && hypot2(x - e[0], z - e[2]) < .21) return a; }   // the camera is inside them
    if (d < 34 && !act.ride && !(act.down > 0)) G.R.blob(x, y + .006, z, 0, .42 * (L.s || 1), .42 * (L.s || 1), .55 * (1 - d / 34), 0);
    // the face is alive up close: it blinks every few seconds, and the mouth moves with what is said (the shader bends the painted face)
    if (l === 0) { const T = G.simT + a.seed * 9, per = 2.7 + a.seed % 2.4, u = (T % per) / .19, said = who.talk || who.tt > G.simT, on = said || (act.talk && who.talk !== 0) ? 1 : 0, w = Math.max(0, .55 * Math.sin(T * 15.7 + 1.3 * Math.sin(T * 3.9)) + .45 * Math.sin(T * 6.1 + .7) + .28) * G.smooth(-.5, .15, Math.sin(T * 1.9) + .9 * Math.sin(T * 3.3)); a.bl = act.down > .5 ? 1 : u < 1 ? Math.sin(u * PI) : 0;
      const V = said && who.lips ? who.lips(G.simT) : null, mo = act.down > .5 ? 3 : V ? V[0] * 27 : on * w * 17, k = Math.min(1, dt * (mo > (a.mo || 0) ? 38 : 27)); a.mo = (a.mo || 0) + (mo - (a.mo || 0)) * k; a.rd = (a.rd || 0) + ((V ? V[1] : 0) - (a.rd || 0)) * k; a.bw = (a.bw || 0) + ((V ? V[2] : 0) - (a.bw || 0)) * Math.min(1, dt * 7); }
    const pal = palette(L), A = a; sc.chars.push({ x, y, z, parts: setOf(L, l, ph), sparts: setOf(L, Math.min(2, l + 1), false), write(arr, c, pv) { arr.set(A.m, c); arr.set(A.pm, pv); arr.set(pal, c + 288); arr.set(pal, pv + 288); const w = G.settings.blood === 0 ? null : who._w; for (let i = 0; i < 4; i++) { const o = c + 252 + i * 4, q = w && w[i]; arr[o + 3] = q ? q.r * (.22 + .78 * (1 - Math.exp(-(G.simT - q.t) / 2.4))) : 0; if (q) { arr[o] = q.p[0]; arr[o + 1] = q.p[1]; arr[o + 2] = q.p[2]; } } arr[c + 268] = arr[pv + 268] = A.mo || 0; arr[c + 269] = A.bl || 0; arr[c + 270] = A.rd || 0; arr[c + 271] = A.bw || 0; } });
    const wk = act.bare ? act.weapon + 'E' : act.weapon; if (act.weapon && a.wm && !(act.down > 0) && G.models.weapons[wk]) { sc.items.push({ mesh: G.models.weapons[wk], m: a.wm, pm: fresh ? a.wm : a.wpm || a.wm }); a.wpm = a.wm; }
    return a;
  }
  /* weapon in the hands. Not aiming: a pistol, knife or grenade hangs in the right hand and swings with the arm, a long gun rides
     across the chest and moves with the shoulders. Aiming: the gun is placed first, then the arms reach for it */
  const lerpv = G.lerp, RX90 = rx(m9(), PI / 2), RX90T = rx(m9(), -PI / 2);
  const mixF = (o, A, B, t) => { const m = i => A[i] + (B[i] - A[i]) * t; return frame(o, nrm([-m(1), -m(4), -m(7)]), nrm([m(2), m(5), m(8)])); };
  function hold(sk, p, x, y, z, h, s, act, o, a, dt) {
    const k = act.weapon, tube = k === 'rpg', long = !!LONG[k], aim = act.aim ? 1 : 0; a.aim = cl((a.aim || 0) + (aim - (a.aim || 0)) * Math.min(1, dt * 10) + (aim ? dt * .4 : -dt * .4), 0, 1); a.hip = (a.hip || 0) + ((act.hip && !tube ? 1 : 0) - (a.hip || 0)) * Math.min(1, dt * (a.aim < .2 ? 60 : 9)); const hp = a.hip, w = sm(0, 1, a.aim), kick = act.kick || 0, rl = act.reload || 0, run = runK(a.v), mv = cl(a.v / 1.1, 0, 1), ph = a.ph * TAU, wk = act.low > .3 ? .6 : 0; a.gm = '';
    if (w > .02) { const e = w * (1 - hp); p[K.nk] += 2 * e; p[K.hd] += (long ? 7 : 3) * e; if (long) p[K.hdr] -= 7 * e; const tw = (long ? 22 : 9 + 9 * hp) * w; p[K.s2y] += tw; p[K.nky] -= tw * .62; p[K.hdy] -= tw * .38; }
    if (!long) p[K.Rc] = Math.max(p[K.Rc], 80);
    const keep = o.ik; o.ik = null; solve(sk, p, x, y, z, h, s, { ik: { L: null, R: null }, feet: o.feet });
    // sh: where the shoulders are, without the bounce of the steps while aiming
    const by = P[2][1] - y; a.gy = a.gy == null || dt > .09 ? by : a.gy + (by - a.gy) * Math.min(1, dt * 9); const ey = G.lerp(by, a.gy, .75);
    const f = [sin(h), 0, cos(h)], lt = [cos(h), 0, -sin(h)], sh = [P[2][0], y + ey + .23 * s - solve.dy, P[2][2]], pit = act.pitch || 0, WG = m9(), pos = (r, u, d) => [sh[0] + lt[0] * r * s + f[0] * d * s, sh[1] + u * s, sh[2] + lt[2] * r * s + f[2] * d * s];
    const free = { p: P[11].slice(), H: mul(m9(), W[11], tr(sk.D2R)), pole: add(sub(P[10], P[9]), sub(P[11], P[9]), -.35) };   // where the arm hangs or swings by itself
    if (k === 'knife') { const t = act.swing, pr = t != null, g = pr ? 1 : act.guard || act.block ? .8 : 0; a.gm = pr ? 'cut' : g ? 'up' : ''; if (!g) { o.ik = keep ? { L: keep.L } : null; if (o.ik) solve(sk, p, x, y, z, h, s, o); return; }
      const e = pr ? sm(.12, .46, t) * (1 - sm(.62, 1, t)) : 0, wu = pr ? sm(0, .18, t) * (1 - sm(.2, .42, t)) : 0; if (pr) { const tw = act.stab ? -14 * wu + 30 * e : -30 * wu + 34 * sm(.18, .55, t) * (1 - sm(.7, 1, t)); p[K.s2y] += tw * .6; p[K.s1y] += tw * .4; p[K.yaw] += tw * .4; p[K.s1] += 9 * e; p[K.nky] -= tw * .7; p[K.hdy] -= tw * .6; solve(sk, p, x, y, z, h, s, { ik: { L: null, R: null }, feet: o.feet }); }
      const q = pr ? (act.stab ? pos(-.13 + .09 * e, -.17 - .06 * wu + .06 * e, .16 - .10 * wu + .50 * e) : pos(G.lerp(-.38, .20, sm(.14, .60, t)), G.lerp(.14, -.16, sm(.14, .60, t)), .22 - .06 * wu + .34 * sin(cl((t - .12) / .6, 0, 1) * PI))) : pos(-.12, -.10, .27);
      const H = frame(m9(), nrm(add(add(f, lt, pr && !act.stab ? G.lerp(-.5, .7, sm(.14, .60, t)) : .15), [0, 1, 0], pr ? -.05 : .35)), pr && !act.stab ? add([0, .55, 0], lt, -.8) : [0, 1, 0]); o.ik = { R: { p: q, H, pole: v3(W[2], -.7, -.6, -.5), curl: 1.55 }, L: { p: pos(.12, -.02, .27), pole: v3(W[2], .5, -.85, 0), palm: [0, 1, 0], curl: 1.4 } }; solve(sk, p, x, y, z, h, s, o); return; }
    if (k === 'grenade') { // cocked back behind the head to throw, the other arm pointing where it goes; then over the top
      const t = act.toss, th = t != null, u = th ? cl(t / .5, 0, 1) : 0, fo = th ? sm(.55, 1, t) : 0, bk = [-.34, .12, -.20], tp = [-.20, .36, .16], en = [-.02, .02, .56], b3 = (a, b, c, q) => a.map((v, i) => v * (1 - q) * (1 - q) + 2 * b[i] * q * (1 - q) + c[i] * q * q); a.gm = th ? 'toss' : ''; if (w < .02 && !th) { o.ik = keep ? { L: keep.L } : null; if (o.ik) solve(sk, p, x, y, z, h, s, o); return; }
      const g = th ? (t < .5 ? b3(bk, tp, en.map((v, i) => i === 1 ? .22 : v), sm(.1, 1, u)) : en.map((v, i) => lerpv(i === 1 ? .22 : v, i === 1 ? -.34 : i === 2 ? .40 : v + .16, fo))) : bk;
      { const tw = th ? -20 + 46 * sm(0, .5, t) - 16 * fo : -20 * w; p[K.s2y] += tw; p[K.s1y] += tw * .6; p[K.s1] += th ? 12 * sm(.1, .5, t) * (1 - fo) - 6 : -6 * w; p[K.nky] -= tw * .8; p[K.hdy] -= tw * .8; solve(sk, p, x, y, z, h, s, { ik: { L: null, R: null }, feet: o.feet }); }
      const H = frame(m9(), nrm(add(add([0, 1, 0], f, th ? .9 * u : -.35 * w), lt, -.15)), add(lt, f, .2).map(v => -v)), q = pos(...g), m = th ? 1 : w; o.ik = { R: { p: free.p.map((v, i) => lerpv(v, q[i], m) + (i === 1 ? 0 : 0)), H: m > .98 ? H : mixF(m9(), free.H, H, m), pole: v3(W[2], -.9, -.35, -.35 - .4 * w), curl: 1.1 } }; if (w > .3 || th) o.ik.L = { p: pos(.12 + .10 * fo, -.02 + Math.sin(pit) * .3 - .32 * fo, G.lerp(.52, .26, fo)), pole: v3(W[2], .6, -.8, 0), palm: [0, -.6, .8], curl: .25 }; a.gm = th ? 'toss' : w > .3 ? 'up' : '';
      solve(sk, p, x, y, z, h, s, o); return; }
    // the gun up at the eyes, or down at the hip: a long one with the stock under the arm, a pistol in one hand
    const hi = tube ? [-.155, -.015, .175] : long ? [-.105, .015, .16] : [-.035, .085, .50], lo = long ? [-.185, -.375, .13] : [-.205, -.295, .30], at = hi.map((v, i) => v + (lo[i] - v) * hp); at[2] -= kick * (long ? .035 : .055); at[1] += kick * (long ? .01 : .03);
    mul(WG, ry(t1, h), rx(t2, -pit - kick * (long ? .05 : .22))); let Gp = pos(at[0], at[1], at[2]); const c1 = cos(ph), s1 = sin(ph), dbl = cos(2 * (ph - .7));
    if (long && w < .999) { // carried: standing and walking it points at the ground ahead and to the left, running it comes up across the chest. It swings with the shoulders and lags the steps
      const lo = tube ? [-.165, -.03, .15] : [G.lerp(-.075, -.115, run), G.lerp(-.300, -.215, run), G.lerp(.185, .20, run)], yw = tube ? .10 : G.lerp(.72, 1.02, run) + (G.lerp(.05, .11, run) * c1 * mv), pt = tube ? -.42 : G.lerp(.66, -.62, run) + G.lerp(.02, .06, run) * dbl * mv, W2 = mul(m9(), W[2], yxz(tmp, yw, pt, tube ? 0 : G.lerp(-.12, -.30, run))), c0 = add(P[2], v3(W[2], (lo[0] + G.lerp(.006, .022, run) * s1 * mv) * s, (lo[1] + .23 + G.lerp(.004, .014, run) * dbl * mv) * s, lo[2] * s));
      const up = act.low > .3 || rl > .01 ? 1 : 0; a.rdy = (a.rdy || 0) + (up - (a.rdy || 0)) * Math.min(1, dt * 8); if (a.rdy > .01) { const q = pos(-.075, -.13, .20), R2 = mul(m9(), ry(t1, h + .35), rx(t2, -.55 + rl * .5)); for (let i = 0; i < 3; i++) c0[i] = G.lerp(c0[i], q[i], a.rdy); W2.set(mixF(m9(), W2, R2, a.rdy)); }
      Gp = Gp.map((v, i) => lerpv(c0[i], v, w)); WG.set(mixF(m9(), W2, WG, w)); }
    else if (!long && w < .999) { // a pistol: down at the side, or close to the chest in both hands while loading or behind cover
      const up = rl > .01 || act.low > .3 ? 1 : 0; a.rdy = (a.rdy || 0) + (up - (a.rdy || 0)) * Math.min(1, dt * 9); const m = Math.max(w, a.rdy); if (m < .02) { a.gm = 'side'; o.ik = keep ? { L: keep.L } : null; if (o.ik) solve(sk, p, x, y, z, h, s, o); return; }
      const Hf = mul(m9(), free.H, RX90), gf = add(free.p, v3(free.H, 0, -.078 * s, .018 * s)), rd = a.rdy * (1 - w), q = pos(-.055, -.13, .27), R2 = mul(m9(), ry(t1, h + .25), rx(t2, act.low > .3 && rl < .01 ? -.8 : -.35)); for (let i = 0; i < 3; i++) Gp[i] = G.lerp(G.lerp(gf[i], Gp[i], m), G.lerp(q[i], Gp[i], w), a.rdy); Gp = add(Gp, f, .07 * s * sin(w * PI)); if (rd > .01) WG.set(mixF(m9(), R2, WG, w)); if (m < .99) WG.set(mixF(m9(), Hf, WG, m)); }
    if (rl > .01) { mul(WG, WG.slice(), rx(t2, long ? .22 * rl : -.25 * rl)); mul(WG, WG.slice(), rz(t3, (long ? -.35 : .45) * rl)); }
    const H = mul(m9(), WG, RX90T), wrist = add(Gp, v3(H, 0, .078 * s, -.018 * s)); // the palm sits behind the grip
    o.ik = { R: { p: wrist, H, pole: v3(W[2], long && w > .5 ? -.95 : -.5, long && w > .5 ? -.45 : -.8, -.25), curl: 1.35 } }; const m2 = !long ? Math.max(w, a.rdy || 0) : 1; a.gm = long ? 'long' : m2 * (1 - hp) > .3 ? 'two' : 'side';
    const rt = act.rel != null ? act.rel : null, belt = rt != null ? sm(.12, .34, rt) * (1 - sm(.46, .70, rt)) : rl > .01 ? rl * .8 : 0;   // the left hand goes down for a fresh magazine and back up into the gun
    if (long) { const g = add(Gp, v3(WG, .012, (tube ? .035 : .0), (tube ? .185 : k === 'shotgun' ? .40 : k === 'sniper' ? .40 : k === 'scout' ? .33 : .27))), d = v3(WG, -.55, .55, .62), HL = frame(m9(), nrm(d), v3(WG, .3, -.2, 1)), T = add(g, d, -.082), B = pos(.19, -.50, .10); o.ik.L = { p: belt > .01 ? T.map((v, i) => lerpv(v, B[i], belt)) : T, H: belt > .5 ? null : HL, pole: v3(W[2], .5, -.9, 0), palm: belt > .5 ? v3(W[2], -.9, 0, .3) : null, curl: .95 }; }
    else if (m2 * (1 - hp) > .3) { const HL = mul(m9(), H, ry(t3, -.45)), T = add(add(Gp, v3(H, .035 * s, .070 * s, -.012 * s)), [0, -.02, 0]), B = pos(.17, -.52, .08); o.ik.L = { p: belt > .01 ? T.map((v, i) => lerpv(v, B[i], belt)) : T, H: belt > .5 ? null : HL, pole: v3(W[2], .5, -.85, -.1), palm: belt > .5 ? v3(W[2], -.9, 0, .3) : null, curl: 1.2 }; }
    else if (keep && keep.L) o.ik.L = keep.L;
    solve(sk, p, x, y, z, h, s, o);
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
  return { build, draw, jolt, wound, bones: P, MOVES, stride, randomLook,  mesh, K, frame, of4, mul3: mul, yxz3: yxz, m9, v3, skins: SKINS };
})();
