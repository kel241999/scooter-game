/* cars: the sculpted bodies in assets_cars.js, dressed with paint, lamps, glass, seats, plates and wheels.
   Surface ids match the list at the top of tools/sculpt/cars.cpp. Paint is white here and tinted per car. */
G.CARS = (function () {
  const C = G.col, MT = G.MAT, MB = G.MB, WHITE = [1, 1, 1];
  const [PAINT, TRIM, DARK, GLASS, HEAD, TAIL, GRILL, CHROME, PLAST, INNER, BRAKE, LINE, AMBER, DOOR, TEXT, HOUS, LENS, LED, COVER, REDC, TLED, , , BEV, , GONE, REFL] = [...Array(27).keys()];
  /* packed half body -> arrays */
  function unpack(s) {
    const t = atob(s), n = t.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = t.charCodeAt(i);
    const d = new DataView(u.buffer), nv = d.getUint32(0, true), ni = d.getUint32(4, true), P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), A = new Uint8Array(nv), M = new Uint8Array(nv), I = new Uint16Array(ni);
    let o = 8; for (let i = 0; i < nv; i++, o += 12) { for (let k = 0; k < 3; k++) P[i * 3 + k] = d.getInt16(o + k * 2, true) / 32767 * 3.2; let x = d.getInt16(o + 6, true) / 32767, y = d.getInt16(o + 8, true) / 32767; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const a = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1), b = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = a; y = b; } const l = Math.hypot(x, y, z); N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l; A[i] = u[o + 10]; M[i] = u[o + 11]; }
    for (let i = 0; i < ni; i++, o += 2) I[i] = d.getUint16(o, true);
    const b = {}; for (let i = 0; i < nv; i++) { const q = b[M[i]] || (b[M[i]] = [9, 9, 9, -9, -9, -9]); for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < q[k]) q[k] = v; if (v > q[k + 3]) q[k + 3] = v; } }
    return { nv, ni, P, N, A, M, I, b };
  }
  /* add both halves of a body to mesh builders; how(id) gives {mb, mat, c, e, p3, art} or null to leave a surface out */
  function body(d, how) {
    const S = []; for (let k = 0; k < 27; k++) S[k] = how(k);
    for (const sx of [1, -1]) {
      const map = new Int32Array(d.nv).fill(-1);
      const at = i => { if (map[i] >= 0) return map[i]; const s = S[d.M[i]], mb = s.mb, x = d.P[i * 3], y = d.P[i * 3 + 1], z = d.P[i * 3 + 2], b = d.b[d.M[i]]; let u = z, v = y;
        mb.mat = s.mat; mb.p1 = mb.p2 = 0; mb.p3 = s.p3 || 0; mb.uvs = 1;
        if (s.art) { const r = s.art, a = s.zy ? (sx > 0 ? (b[5] - z) : (z - b[2])) / (b[5] - b[2]) : (x - b[0]) / (b[3] - b[0]), w = 1 - (y - b[1]) / (b[4] - b[1]), T = G.TILE[s.mat] || 1; u = G.lerp(r.uv[0], r.uv[2], G.clamp(a, 0, 1)) * T; v = G.lerp(r.uv[1], r.uv[3], G.clamp(w, 0, 1)) * T; mb.p1 = r.p; mb.p2 = s.rough || 30; }
        map[i] = mb.vert([x * sx, y, z], [d.N[i * 3] * sx, d.N[i * 3 + 1], d.N[i * 3 + 2]], s.c, s.e || 0, u, v, s.a != null ? s.a : .25 + .75 * d.A[i] / 255); return map[i]; };
      for (let i = 0; i < d.ni; i += 3) { const s = S[d.M[d.I[i]]]; if (!s) continue; const a = at(d.I[i]), b = at(d.I[i + 1]), c = at(d.I[i + 2]); if (sx > 0) s.mb.face(a, b, c); else s.mb.face(a, c, b); }
    }
    for (const s of S) if (s) { s.mb.mat = 0; s.mb.p1 = s.mb.p2 = s.mb.p3 = 0; }
  }
  const art = n => { const r = G.ART.uv(n); return r; };
  /* flat picture on a car: centre, width, height, tilt back, facing +1 front / -1 back */
  function pic(mb, name, x, y, z, w, h, tilt, dir, e = 0) {
    const r = art(name), T = G.TILE[MT.atlas] || 1, u = r.uv, m = G.M4.mul(G.M4.trs(x, y, z, dir > 0 ? 0 : Math.PI), G.M4.Rx(-tilt));
    mb.xform(m, () => { mb.mat = MT.atlas; mb.p1 = r.p; mb.p2 = 90; mb.p3 = 2; const q = (X, Y, U, V) => mb.vert([X, Y, 0], [0, 0, 1], WHITE, e, U * T, V * T); mb.uvs = 1; const a = q(-w / 2, -h / 2, u[0], u[3]), b = q(w / 2, -h / 2, u[2], u[3]), c = q(w / 2, h / 2, u[2], u[1]), d = q(-w / 2, h / 2, u[0], u[1]); mb.faceN(a, b, c); mb.faceN(a, c, d); mb.mat = 0; mb.p1 = mb.p2 = mb.p3 = 0; });
  }
  const blk = C('#0c0d0e'), rub = C('#141516'), fix = (mb, mat, fn) => { const o = mb.p3; mb.p3 = 2; mb.m(mat, fn); mb.p3 = o; };
  /* seats, dash and wheel you can see through the glass */
  function cabin(mb, o) {
    const cl = o.cloth || C('#25262a'), dk = C('#17181a');
    fix(mb, MT.fabric, () => {
      const seat = (x, z) => { mb.bbox(x, o.h - .22, z + .02, .5, .2, .52, cl, .05); mb.xform(G.M4.trs(x, o.h - .08, z - .25, 0, -.2), () => { mb.bbox(0, 0, 0, .47, .6, .13, cl, .05); mb.bbox(0, .64, .01, .25, .17, .1, cl, .045); }); };
      seat(.38, o.s); seat(-.38, o.s);
      if (o.rear) { mb.bbox(0, o.h - .22, o.rear + .05, 1.36, .2, .5, cl, .05); mb.xform(G.M4.trs(0, o.h - .08, o.rear - .22, 0, -.26), () => mb.bbox(0, 0, 0, 1.36, .56, .13, cl, .05)); }
    });
    fix(mb, MT.plastic, () => {
      mb.bbox(0, o.h + .1, o.d + .16, 1.5, .26, .42, dk, .07); mb.bbox(0, o.h - .2, o.s + .2, .22, .24, .8, dk, .05);
      mb.xform(G.M4.trs(.38, o.h + .27, o.d - .16, 0, -.42), () => { const P = []; for (let k = 0; k <= 18; k++) { const a = k / 18 * 6.2832; P.push([Math.cos(a) * .18, Math.sin(a) * .18, 0]); } mb.tube(P, .016, dk, 5); mb.bbox(0, -.06, 0, .12, .1, .03, dk, .015); mb.rod([-.17, 0, 0], [.17, 0, 0], .012, dk, 5); });
    });
    pic(mb, 'dash', .38, o.h + .34, o.d - .04, .3, .1, .3, -1, .5);
  }
  /* a coarser copy for cars far down the street: corners of the same surface that sit in the same 40 cm and face the same way become one */
  function coarse(src, g = .40) {
    const d = src.data(), F = new Float32Array(d.buf), I8 = new Int8Array(d.buf), U = new Uint32Array(d.buf), n = d.buf.byteLength / 32, map = new Map(), to = new Uint32Array(n), P = [], K = [], q = v => Math.round(v / g);
    for (let i = 0; i < n; i++) { const o = i * 8, b = i * 32, nx = I8[b + 20], ny = I8[b + 21], nz = I8[b + 22], ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), face = ay > ax && ay > az ? ny > 0 ? 0 : 1 : ax > az ? nx > 0 ? 2 : 3 : nz > 0 ? 4 : 5, m = I8[b + 28], e = d.buf.byteLength && new Uint8Array(d.buf, b + 27, 1)[0], k = q(F[o]) + ',' + q(F[o + 1]) + ',' + q(F[o + 2]) + ',' + face + ',' + (m === MT.paint ? 'p' + U[o + 6] : m === MT.atlas || m === MT.lens ? 'l' + U[o + 7] : 'd' + (e >> 4)); let c = map.get(k); if (c === undefined) { map.set(k, c = P.length); P.push([0, 0, 0, 0]); K.push(i); } to[i] = c; const p = P[c]; p[0] += F[o]; p[1] += F[o + 1]; p[2] += F[o + 2]; p[3]++; }
    const buf = new ArrayBuffer(P.length * 32), B = new Uint8Array(buf), O = new Float32Array(buf), S = new Uint8Array(d.buf), idx = [], seen = new Set(); P.forEach((p, i) => { B.set(S.subarray(K[i] * 32, K[i] * 32 + 32), i * 32); for (let j = 0; j < 3; j++) O[i * 8 + j] = p[j] / p[3]; });
    for (let i = 0; i < d.idx.length; i += 3) { const a = to[d.idx[i]], b = to[d.idx[i + 1]], c = to[d.idx[i + 2]]; if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((x, y) => x - y).join(); if (seen.has(k)) continue; seen.add(k); idx.push(a, b, c); }
    return G.R.mesh({ buf, idx: new Uint16Array(idx), bb: d.bb });
  }
  const SPEC = {
    sedan: { rim: ['multi', 'cover', 'turbine'], h: .5, s: -.12, d: .62, rear: -.86 }, hatch: { rim: ['alloy', 'cover', 'multi'], h: .52, s: -.14, d: .56, rear: -.84 }, suv: { rim: ['alloy', 'multi', 'dark'], h: .68, s: -.1, d: .62, rear: -.98, rails: true, cloth: C('#6a5a48') },
    pickup: { rim: ['dark', 'alloy', 'steel'], h: .74, s: .1, d: .74, rear: -.52, cloth: C('#4a4438') }, van: { rim: ['steel', 'cover'], h: .95, s: .84, d: 1.52 }
  };
    function make(type, o = {}) {
    const D = G.CARDATA[type], sp = Object.assign({}, SPEC[type], o.rim ? { rim: o.rim } : null), L0 = unpack(D.lod[0]), L1 = unpack(D.lod[1]), L2 = unpack(D.lod[2]), pol = o.police, amb = o.amb, cab = o.cab, out = { L: D.L, W: D.W, wr: D.wr, zf: D.zf, zr: D.zr, fixed: !!(pol || amb || cab) };
    const white = C('#eef0f2'), black = C('#0b0c0f'), pc = pol ? black : amb ? white : cab ? C('#e0a010') : WHITE, pp = pol || amb || cab ? 2 : 0;
    const main = new MB(), glass = new MB(), brake = new MB(), brakeF = new MB(), mid = new MB(), far = new MB();
    const mid3 = (...k) => { const b = k.map(q => L1.b[q] || L0.b[q]).find(q => q); return b ? [0, 1, 2].map(i => (b[i] + b[i + 3]) / 2) : null; }; out.lf = mid3(HEAD, LENS) || [D.W * .36, .74, D.L * .49]; out.lr = mid3(TAIL, BRAKE) || [D.W * .36, .86, -D.L * .49]; out.lf[2] = (L1.b[HEAD] || L0.b[LENS])[5]; out.lr[2] = (L1.b[TAIL] || L0.b[BRAKE])[2];   // the middle of each lamp, for its glare
    const lamp = C('#8f969d'), how = (mb, lo) => k => {
      switch (k) {
        case PAINT: case BEV: case GONE: return { mb, mat: MT.paint, c: pc, p3: pp };
        case DOOR: return pol ? { mb, mat: MT.paint, c: white, p3: 2 } : amb ? { mb, mat: MT.paint, c: C('#c4160e'), p3: 2 } : { mb, mat: MT.paint, c: pc, p3: pp };
        case TEXT: return pol || amb || cab ? { mb, mat: MT.atlas, c: WHITE, p3: 2, art: art(pol ? 'doorP' : amb ? 'doorA' : 'doorT'), zy: true, rough: 60 } : { mb, mat: MT.paint, c: pc, p3: pp };
        case TRIM: return { mb, mat: MT.plastic, c: C('#1c1d1f'), p3: 2 };
        case PLAST: return { mb, mat: MT.plastic, c: C('#26272a'), p3: 2 };
        case DARK: return { mb, mat: MT.gloss, c: blk, p3: 2 };
        case GLASS: return lo ? { mb, mat: MT.gloss, c: C('#10161a'), p3: 2, a: 1 } : { mb: glass, mat: MT.glass, c: C('#0d1512'), a: .46 };
        case HEAD: return { mb, mat: MT.atlas, c: WHITE, e: .62, p3: 2, art: art('lampF'), rough: 14 };
        case TAIL: return lo ? { mb, mat: MT.atlas, c: WHITE, e: .3, p3: 2, art: art('lampR'), rough: 14 } : { mb, mat: MT.gloss, c: C('#6a0b07'), p3: 2 };
        case REFL: return { mb, mat: MT.lens, c: C('#a01410'), p3: 2 };
        case HOUS: return { mb, mat: MT.chrome, c: lamp, p3: 2 };
        case LENS: return { mb, mat: MT.lens, c: C('#4a535c'), e: 1, p3: 2, a: 1 };
        case LED: return { mb, mat: MT.lens, c: C('#ccd4dc'), e: 1, p3: 2, a: 1 };
        case TLED: return { mb, mat: MT.lens, c: C('#ff3a28'), e: .62, p3: 2, a: 1 };
        case BRAKE: return lo ? null : { mb: brake, mat: MT.lens, c: C('#ff2a1a'), e: 1, p3: 1, a: 1 };
        case COVER: return { mb: glass, mat: MT.glass, c: C('#c9d2da'), a: .07 };
        case REDC: return { mb: glass, mat: MT.glass, c: C('#a80d08'), a: .50 };
        case AMBER: return { mb, mat: MT.lens, c: C('#d8700e'), p3: 2 };
        case GRILL: return lo ? { mb, mat: MT.atlas, c: WHITE, p3: 2, art: art(type === 'pickup' || type === 'suv' ? 'grilleB' : 'grilleA'), rough: 70 } : { mb, mat: MT.plastic, c: C('#070708'), p3: 2 };
        case CHROME: return { mb, mat: MT.chrome, c: C('#aeb4ba'), p3: 2 };
        case INNER: return { mb, mat: MT.fabric, c: C('#1c1d20'), p3: 2 };
        case LINE: return { mb, mat: 0, c: C('#040405'), p3: 2 };
        default: return null;
      }
    }, stop = k => k === TAIL ? { mb: brakeF, mat: MT.atlas, c: [1, .8, .8], e: .75, p3: 1, art: art('lampR'), rough: 14 } : null;
    body(L0, how(main)); body(L1, how(mid, true)); body(L1, stop); body(L2, how(far, true));
    cabin(main, sp);
    // plates, badges, exhaust, wipers, aerial
    const [py, pz, pn] = D.pr, [fy, fz, fn] = D.pf, id = { sedan: 0, hatch: 3, suv: 6, pickup: 9, van: 12 }[type] + (pol ? 1 : cab ? 2 : 0);
    fix(main, MT.plastic, () => { main.xform(G.M4.mul(G.M4.trs(0, py, pz - .004, Math.PI), G.M4.Rx(-pn)), () => main.bbox(0, -.088, 0, .33, .176, .012, C('#101113'), .004)); main.xform(G.M4.mul(G.M4.trs(0, fy, fz + .004, 0), G.M4.Rx(-fn)), () => main.bbox(0, -.088, 0, .33, .176, .012, C('#101113'), .004)); });
    pic(main, 'plate' + id, 0, py, pz - .014, .305, .152, pn, -1); if (pol || type !== 'hatch') pic(main, 'plate' + id, 0, fy, fz + .014, .305, .152, fn, 1);
    fix(main, MT.chrome, () => {
      main.rod([.5, .24, -D.L / 2 + .04], [.5, .24, -D.L / 2 + .3], .034, C('#8c9095'), 12); if (type !== 'van') main.rod([type === 'hatch' ? .5 : -.5, .24, -D.L / 2 + .04], [type === 'hatch' ? .5 : -.5, .24, -D.L / 2 + .3], .034, C('#8c9095'), 12);
      if (sp.rails) for (const s of [-1, 1]) { main.tube([[s * .6, 1.735, .1], [s * .63, 1.8, -.02], [s * .65, 1.815, -.9], [s * .63, 1.79, -1.62], [s * .6, 1.72, -1.76]], .016, C('#9a9ea4'), 6); }
    });
    out.lodY = 1;
    if (cab) { // lit sign on the roof
      for (const m of [main, mid, far]) fix(m, MT.plastic, () => { m.bbox(0, 1.435, -.12, .72, .035, .2, C('#141516'), .01); m.bbox(0, 1.47, -.12, .62, .155, .13, C('#d8c890'), .03); });
      for (const m of [main, mid, far]) for (const d of [1, -1]) pic(m, 'taxi', 0, 1.55, -.12 + d * .069, .52, .13, 0, d, .42);
    }
    if (o.coupe) for (const m of [main, mid, far]) { m.m(MT.paint, () => { m.bbox(0, 1.155, -2.12, 1.38, .035, .22, WHITE, .012); for (const s of [-1, 1]) m.bbox(s * .52, 1.0, -2.1, .05, .17, .13, WHITE, .01); }); fix(m, MT.plastic, () => { for (const s of [-1, 1]) m.bbox(s * .93, .17, -.05, .05, .09, 2.2, blk, .015); m.bbox(0, .15, D.L / 2 - .1, 1.5, .03, .2, blk, .01); }); }
    if (o.box) { // cargo box over the bed
      const wh = C('#e2e2dc'), al = C('#a9adb1'), z0 = -D.L / 2 + .06, z1 = -.62, zc = (z0 + z1) / 2, len = z1 - z0, y = .86, h = 1.62; out.L = D.L + .1;
      for (const m of [main, mid, far]) fix(m, MT.gloss, () => { m.bbox(0, y, zc, 2.06, h, len, wh, .02); m.bbox(0, y - .1, zc, 1.98, .11, len, C('#1a1b1d'), .01); });
      fix(main, MT.steel, () => { for (const s of [-1, 1]) { for (const yy of [y, y + h - .05]) main.box(s * 1.035, yy, zc, .03, .06, len + .03, al, 0, 0, true); for (const zz of [z0, z1]) main.box(s * 1.02, y, zz, .06, h, .05, al); } main.box(0, y, z0 - .012, .03, h, .02, al); for (const s of [-1, 1]) { main.rod([s * .18, y + .05, z0 - .03], [s * .18, y + h - .05, z0 - .03], .014, al, 6); main.bbox(s * .18, y + .62, z0 - .05, .14, .05, .03, al, .008); } main.box(0, .5, z0 - .1, 1.8, .06, .16, C('#2a2c2e')); });
      fix(main, MT.lens, () => { for (const s of [-1, 1]) { main.box(s * .9, y - .02, z0 - .015, .16, .05, .02, C('#7a100a'), .12); main.box(s * .9, y + h - .09, z0 - .015, .1, .04, .02, C('#7a100a'), .12); } });
      for (const s of [-1, 1]) { const name = ['Quick Stop', 'Corner Mart'][s < 0 ? 0 : 1], r = art(name), T = G.TILE[MT.atlas] || 1, u = r.uv, X = s * 1.032, yb = y + .58, hh = .48, a = zc + s * .96, b = zc - s * .96; main.m(MT.atlas, () => { main.p1 = r.p; main.p2 = 90; main.p3 = 2; main.uvs = 1; const q = (z, Y, U, V) => main.vert([X, Y, z], [s, 0, 0], WHITE, 0, U * T, V * T), i = q(a, yb, u[0], u[3]), j = q(b, yb, u[2], u[3]), k = q(b, yb + hh, u[2], u[1]), l = q(a, yb + hh, u[0], u[1]); main.faceN(i, j, k); main.faceN(i, k, l); main.p1 = main.p2 = main.p3 = 0; }); }
    }
    if (pol || amb) {
      const top = amb ? 2.45 : 1.44, lz = amb ? .55 : -.05, lr = new MB(), lb = new MB(), red = C('#ff2a1a'), blu = amb ? red : C('#2a5aff');
      for (const m of [main, mid, far]) { fix(m, MT.plastic, () => { m.bbox(0, top, lz, 1.24, .035, .3, C('#0c0d0f'), .012); m.bbox(0, top + .035, lz, .2, .085, .27, C('#0c0d0f'), .02); m.bbox(0, top + .13, lz, 1.2, .012, .28, C('#0c0d0f'), .005); }); fix(m, MT.gloss, () => { m.bbox(-.36, top + .035, lz, .5, .095, .26, C('#5a0a08'), .03); m.bbox(.36, top + .035, lz, .5, .095, .26, amb ? C('#5a0a08') : C('#0a1450'), .03); }); }
      for (const [m, s, c] of [[lr, -1, red], [lb, 1, blu]]) { m.p3 = 1; m.m(MT.lens, () => { for (let k = 0; k < 4; k++) for (const f of [-1, 1]) m.box(s * (.16 + k * .125), top + .055, lz + f * .13, .1, .055, .012, c, 1, 0, true); m.box(s * .62, top + .055, lz, .01, .055, .2, c, 1, 0, true); }); m.p3 = 0; }
      out.lbR = G.R.mesh(lr); out.lbB = G.R.mesh(lb); out.lightY = top + .09; out.lightZ = lz;
      if (pol) for (const m of [main, mid, far]) fix(m, MT.gloss, () => { // push bar
        const z = D.L / 2 + .07; for (const s of [-1, 1]) { m.tube([[s * .34, .3, z - .16], [s * .34, .34, z], [s * .34, .66, z + .015], [s * .34, .74, z - .05]], .024, C('#121315'), 6); } m.rod([-.36, .66, z + .01], [.36, .66, z + .01], .022, C('#121315'), 6); m.rod([-.36, .42, z], [.36, .42, z], .022, C('#121315'), 6); m.rod([.62, 1.03, .92], [.66, 1.13, .98], .02, C('#121315'), 6); });
    }
    out.main = G.R.mesh(main); out.glass = G.R.mesh(glass, { glass: true }); out.brake = G.R.mesh(brake); out.brakeF = G.R.mesh(brakeF); out.mid = G.R.mesh(mid); out.far = G.R.mesh(far); out.dot = coarse(far);
    out.rims = (pol || amb ? ['steel'] : [].concat(sp.rim)).map(n => G.WHEELS.get(n)); out.wx = D.ax - .145;
    out.seat = { x: .38, y: sp.h, z: sp.s }; out.wheelZ = sp.d - .16;
    return out;
  }
  function build() { const o = {}; for (const t of ['sedan', 'suv', 'pickup', 'hatch', 'van']) o[t] = make(t); o.police = make('sedan', { police: true }); o.amb = make('van', { amb: true }); o.cab = make('sedan', { cab: true, rim: 'cover' }); o.coupe = make('sedan', { coupe: true, rim: 'sport' }); o.box = make('pickup', { box: true, rim: 'steel' }); G.CARDATA = null; return o; }
  /* one car into the draw list. c.id keeps what it needs between frames.
     How far away each version is used, for Low, Medium and High: the full body, the simple body, the full wheel (it has more corners than
     the simple body), the middle one, any wheel at all, wheels in the shadow, and from where on only the coarse body is drawn */
  const T = G.M4, LOD = [[12, 26, 5, 12, 62, 16, 52], [14, 34, 7, 18, 90, 24, 74], [15, 38, 9, 24, 100, 30, 95]];
  const lod = () => LOD[G.R.q == null ? 1 : G.R.q], closer = () => (G.lodK || 1) * (1 - .12 * (G.R.thin || 0));
  /* m, moved to x y z of its own, turned by a around the upright axis, rolled by b, made s big: a wheel. Written into o, so a car keeps using the same few matrices */
  function wheelAt(o, m, x, y, z, a, b, s) {
    const c = Math.cos(a) * s, n = Math.sin(a) * s, cb = Math.cos(b), sb = Math.sin(b), ns = n * sb, nc = n * cb, cs = c * sb, cc = c * cb, sc = s * cb, ss = s * sb;
    for (let i = 0; i < 3; i++) { const p = m[i], q = m[i + 4], r = m[i + 8]; o[i] = p * c - r * n; o[i + 4] = p * ns + q * sc + r * cs; o[i + 8] = p * nc - q * ss + r * cc; o[i + 12] = p * x + q * y + r * z + m[i + 12]; }
    o[15] = 1; return o;
  }
  const mats = n => [...Array(n)].map(() => new Float32Array(16));
  function draw(out, c, braking, cam, night, sc) {
    const k = G.models.cars[c.type], key = c.id || c, m = T.trs(c.x, c.y || 0, c.z, c.ry != null ? c.ry : c.h, c.pitch || 0, c.roll || 0), F = G.frameN || 0, st = key._d || (key._d = { f: -9, spin: 0, x: c.x, z: c.z, h: 0, steer: 0 });
    const parked = c.v == null, h = c.ry != null ? c.ry : c.h, ds = parked ? 0 : (c.x - st.x) * Math.sin(h) + (c.z - st.z) * Math.cos(h);
    if (Math.abs(ds) < 3) { st.spin = (st.spin + ds / k.wr) % 6.2832; if (Math.abs(ds) > .004) st.steer += (G.clamp(G.angDiff(st.h, h) / ds * 2.6, -.46, .46) - st.steer) * .15; }
    const pm = st.f === F - 1 ? st.m : m, pw = st.f === F - 1 ? st.w : null; st.x = c.x; st.z = c.z; st.h = h; st.f = F; st.m = m;
    const dx = c.x - cam.eye[0], dz = c.z - cam.eye[2], d = Math.hypot(dx, dz), Q = lod(), K1 = closer(), far = d > (G.R.farCar || Q[1]) * K1, emi = parked || c.hold < 0 ? 0 : 1, mul = k.fixed ? WHITE : key._c === c.mul ? key._t : (key._c = c.mul, key._t = c.mul.map(v => v * (.5 + .22 * Math.min(1, c.mul[0] + c.mul[1] + c.mul[2]))));
    const near = !far && d < (G.R.nearCar || Q[0]) * K1; if (d < 70) G.R.blob(c.x, (c.y || 0) + .004, c.z, h, k.W * .56, k.L * .54, .72, 1);
    out.push({ mesh: d > Q[6] * K1 ? k.dot : far ? k.far : near ? k.main : k.mid, m, pm, mul, emi: parked ? 0 : emi, ns: !far });
    if (near) out.push({ mesh: k.glass, m, pm }); if (!far) out.push({ mesh: k.far, m, so: true });   // the simple body is enough for the shadow
    if (braking) out.push({ mesh: near ? k.brake : k.brakeF, m, pm, ns: true });
    if (k.lbR && c.lights) { const ph = (G.clockMs / 110 | 0) % 3, f = G.flashK || 1; out.push({ mesh: k.lbR, m, pm, emi: ph === 0 ? 1.4 * f : .05, ns: true }, { mesh: k.lbB, m, pm, emi: ph === 1 ? 1.4 * f : .05, ns: true }); }
    if (d < Q[4] * K1) { const w = [], rr = k.rims[(key._r == null ? key._r = Math.abs(Math.round(Math.sin(c.x * 12.9 + c.z * 78.2) * 997)) : key._r) % k.rims.length], me = d < Q[2] * K1 ? rr.near : d < Q[3] * K1 ? rr.mid : rr.far, dark = d < Q[5] * K1;
      const B = st.B || (st.B = [mats(8), mats(8)]), W = B[F & 1], sp = k.wr, hub = d < Q[3] * K1;
      for (let i = 0; i < 4; i++) { const sx = i & 1 ? -1 : 1, front = i < 2, z = front ? k.zf : k.zr, a = (front ? st.steer : 0) + (sx > 0 ? 0 : Math.PI), q = wheelAt(W[i], m, sx * k.wx, sp, z, a, sx * st.spin, sp); w.push(q); out.push({ mesh: me, m: q, pm: pw ? pw[i] : q, s: sp, ns: true }); if (dark) out.push({ mesh: rr.shade, m: q, s: sp, so: true }); if (hub) { const b = wheelAt(W[i + 4], m, sx * k.wx, sp, z, a, 0, sp); out.push({ mesh: rr.hub, m: b, pm: b, s: sp, ns: true }); } } st.w = w; } else st.w = null;
    if (sc && !parked && d < [15, 20, 26][G.R.q == null ? 1 : G.R.q] * K1 && !c.empty) driver(sc, c, k, m, st, h);
    return { k, m, pm, far, d };
  }
  /* what is left of a car after it blew up: the bare body, crumpled and burnt (the shader does that below emi -1), on the wheels it still has */
  function wreck(out, w, cam) {
    const k = G.models.cars[w.type], F = G.frameN || 0, c = .72, d = Math.hypot(w.x - cam.eye[0], w.z - cam.eye[2]), Q = lod(), K1 = closer(), far = d > (G.R.farCar || Q[1]) * K1, over = Math.cos(w.roll) < 0, lift = w.turn ? .05 * Math.abs(Math.sin(w.roll / 2)) - .32 * Math.abs(Math.sin(w.roll)) * 0 : -.05;
    const m = T.mul(T.mul(T.trs(w.x, w.y + c + lift, w.z, w.h, w.pit), T.Rz(w.roll)), T.mul(T.T(0, -c, 0), new Float32Array([1, 0, 0, 0, 0, .95, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]))), pm = w._f === F - 1 ? w._m : m, emi = -1 - w.heat; w._f = F; w._m = m; void over;
    out.push({ mesh: far ? k.far : d < Q[0] * K1 ? k.main : k.mid, m, pm, mul: WHITE, emi, ns: !far }); if (!far) out.push({ mesh: k.far, m, so: true, mul: WHITE, emi }); if (d > 90) return; let i = 0;
    for (const sz of [1, -1]) for (const sx of [1, -1]) { if (w.lost[i++]) continue; const s = k.wr * .9, q = T.mul(m, T.mul(T.trs(sx * k.wx, k.wr * .92, sz > 0 ? k.zf : k.zr, sx > 0 ? .12 : Math.PI - .1, 0, 0), T.mul(T.Rx(i * 1.3), SC(s)))); out.push({ mesh: d < Q[2] * K1 ? k.rims[0].near : d < Q[3] * K1 ? k.rims[0].mid : k.rims[0].far, m: q, mul: WHITE, emi: -1 - w.heat * .6, s, ns: true }); }
  }
  /* whoever is driving: same people as on the street, sitting down with both hands on the wheel */
  const SEAT = { yaw: 0, pit: -17, s1: 4, s2: 5, nk: 5, hd: 7, lf: 78, rf: 78, lk: 62, rk: 58, la: 4, ra: 4 };
  function driver(sc, c, k, m, st, h) {
    const P3 = G.PEOPLE, L = c._look || (c._look = c.police ? Object.assign(P3.randomLook(Math.random, { fem: false }), { top: 'cop', hs: 'h_fade', shirt: C('#1b2744'), pants: C('#12182a'), accent: C('#101216'), print: null, cap: null }) : Object.assign(P3.randomLook(Math.random), { s: .95 })); if (L.hs === 'h_afro' || L.hs === 'h_puff') L.hs = 'h_fade'; L.s = Math.min(L.s, .96);
    const xf = p => { const q = T.xf(m, p); return [q[0], q[1], q[2]]; }, dir = v => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2], m[1] * v[0] + m[5] * v[1] + m[9] * v[2], m[2] * v[0] + m[6] * v[1] + m[10] * v[2]], q = k.seat, wz = k.wheelZ, ho = q.y + .27, rot = P3.of4(m), ik = {};
    for (const R of [0, 1]) { const g = R ? -1 : 1, a = -g * st.steer * .9, hx = q.x + g * .175 * Math.cos(a), hy = ho + .02 + .16 * Math.sin(a) * g, d = dir([-g * .1, .35, .93]); ik[R ? 'R' : 'L'] = { p: xf([hx + g * .03, hy - .05, wz - .07]), hd: null, H: P3.frame(P3.m9(), d, dir([-g * .75, .66, 0])), pole: dir([g * .8, -.9, -.2]), curl: 1.2 }; }
    P3.draw(sc, c._drv || (c._drv = {}), c.x, c.y || 0, c.z, h, L, { ride: { rot, hip: xf([q.x, q.y + .055, q.z - .10]), feet: [], pose: Object.assign({}, SEAT, { hdy: st.steer * 30 }) }, ik });
  }
  const SC = s => new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]);
  return { build, draw, wreck, unpack, pic, fix };
})();
