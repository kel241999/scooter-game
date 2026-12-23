/* cars: the sculpted bodies in assets_cars.js, dressed with paint, lamps, glass, seats, plates and wheels.
   Surface ids match the list at the top of tools/sculpt/cars.cpp. Paint is white here and tinted per car. */
G.CARS = (function () {
  const C = G.col, MT = G.MAT, MB = G.MB, WHITE = [1, 1, 1];
  const [PAINT, TRIM, DARK, GLASS, HEAD, TAIL, GRILL, CHROME, PLAST, INNER, BRAKE, LINE, AMBER, DOOR, TEXT] = [...Array(15).keys()];
  /* packed half body -> arrays */
  function unpack(s) {
    const t = atob(s), n = t.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = t.charCodeAt(i);
    const d = new DataView(u.buffer), nv = d.getUint32(0, true), ni = d.getUint32(4, true), P = new Float32Array(nv * 3), N = new Int8Array(nv * 3), A = new Uint8Array(nv), M = new Uint8Array(nv), I = new Uint16Array(ni);
    let o = 8; for (let i = 0; i < nv; i++, o += 12) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = d.getInt16(o + k * 2, true) / 32767 * 3.2; N[i * 3 + k] = d.getInt8(o + 6 + k); } A[i] = u[o + 9]; M[i] = u[o + 10]; }
    for (let i = 0; i < ni; i++, o += 2) I[i] = d.getUint16(o, true);
    const b = {}; for (let i = 0; i < nv; i++) { const q = b[M[i]] || (b[M[i]] = [9, 9, 9, -9, -9, -9]); for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < q[k]) q[k] = v; if (v > q[k + 3]) q[k + 3] = v; } }
    return { nv, ni, P, N, A, M, I, b };
  }
  /* add both halves of a body to mesh builders; how(id) gives {mb, mat, c, e, p3, art} or null to leave a surface out */
  function body(d, how) {
    const S = []; for (let k = 0; k < 15; k++) S[k] = how(k);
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
  /* wheels: axle along x, the pretty side facing +x */
  function wheel(style, lo) {
    const mb = new MB(), n = lo ? 14 : 26, R = 1, w = .3; mb.p3 = 2;
    const rim = style === 'steel' ? C('#1b1c1e') : style === 'dark' ? C('#2a2c30') : C('#b9bdc3');
    mb.xform(G.M4.Rz(-Math.PI / 2), () => { // lathe turns round y; y now points to +x
      const T = lo ? [[.66, w * .8], [.93, w * .92], [1, w * .6], [1, -w * .6], [.9, -w * .92], [.6, -w * .8]] : [[.655, w * .74], [.69, w * .86], [.78, w * .98], [.88, w * .97], [.955, w * .86], [.988, w * .7], [1, w * .5], [1, w * .2], [.972, w * .17], [.972, w * .11], [1, w * .08], [1, -w * .08], [.972, -w * .11], [.972, -w * .17], [1, -w * .2], [1, -w * .6], [.95, -w * .88], [.8, -w * .96], [.66, -w * .8]];
      mb.m(MT.rubber, () => mb.lathe(T, rub, n));
      mb.m(style === 'steel' ? MT.gloss : MT.metalrim || MT.chrome, () => {
        if (lo) mb.lathe([[.0, w * .42], [.2, w * .46], [.3, w * .3], [.6, w * .42], [.66, w * .8]], style === 'steel' ? rim : C('#5c6066'), n);
        else { mb.lathe([[.6, -w * .8], [.6, w * .3], [.615, w * .6], [.64, w * .74], [.67, w * .8], [.685, w * .74]], rim, n); }
      });
      if (!lo) {
        if (style === 'steel') { mb.m(MT.gloss, () => mb.lathe([[0, w * .5], [.2, w * .5], [.26, w * .3], [.46, w * .2], [.56, w * .3], [.61, w * .34]], rim, n)); mb.m(MT.chrome, () => mb.lathe([[0, w * .74], [.1, w * .72], [.16, w * .6], [.17, w * .5]], C('#c9ccd0'), 14)); }
        else mb.m(MT.steel, () => mb.lathe([[0, w * .02], [.48, w * .02], [.485, -w * .04]], C('#7a7d82'), n)); // brake disc
      }
    });
    if (!lo && style !== 'steel') mb.m(MT.metalrim || MT.chrome, () => { // spokes
      const N = style === 'multi' ? 10 : 5, tw = style === 'multi' ? 0 : 1;
      for (let k = 0; k < N; k++) for (const s of tw ? [-1, 1] : [0]) {
        const a = k / N * 6.2832, A = a + s * .1, B = a + s * .24, h0 = tw ? .045 : .05, h1 = tw ? .04 : .046, p = (r, t, off, x) => [x, Math.cos(t) * r - Math.sin(t) * off, Math.sin(t) * r + Math.cos(t) * off];
        const x0 = w * .52, xm = w * .5, x1 = w * .66, f = w * .16, Q = [[.12, A, h0 * 1.2, x0], [.36, (A + B) / 2, h0, xm], [.63, B, h1, x1]];
        for (let i = 0; i < 2; i++) { const [r0, t0, o0, X0] = Q[i], [r1, t1, o1, X1] = Q[i + 1];
          const a0 = p(r0, t0, -o0 * .72, X0), b0 = p(r0, t0, o0 * .72, X0), a1 = p(r1, t1, -o1 * .72, X1), b1 = p(r1, t1, o1 * .72, X1), A0 = p(r0, t0, -o0 * 1.15, X0 - f), B0 = p(r0, t0, o0 * 1.15, X0 - f), A1 = p(r1, t1, -o1 * 1.15, X1 - f), B1 = p(r1, t1, o1 * 1.15, X1 - f), tn = (t0 + t1) / 2, nx = -Math.sin(tn), nz = Math.cos(tn);
          mb.quad(a0, b0, b1, a1, [1, 0, 0], rim); mb.quad(b0, B0, B1, b1, [.45, nx, nz], rim); mb.quad(a0, A0, A1, a1, [.45, -nx, -nz], rim); }
      }
      mb.xform(G.M4.Rz(-Math.PI / 2), () => mb.lathe([[0, w * .6], [.07, w * .59], [.1, w * .54], [.17, w * .5], [.19, w * .36]], rim, 14));
      for (let k = 0; k < 5; k++) { const a = (k + .5) / 5 * 6.2832; mb.rod([w * .42, Math.cos(a) * .135, Math.sin(a) * .135], [w * .53, Math.cos(a) * .135, Math.sin(a) * .135], .018, C('#50545a'), 6, .018, 0, true); }
    });
    return G.R.mesh(mb);
  }
  const SPEC = {
    sedan: { rim: 'multi', h: .5, s: -.12, d: .62, rear: -.86 }, hatch: { rim: 'alloy', h: .52, s: -.14, d: .56, rear: -.84 }, suv: { rim: 'alloy', h: .68, s: -.1, d: .62, rear: -.98, rails: true, cloth: C('#6a5a48') },
    pickup: { rim: 'dark', h: .74, s: .1, d: .74, rear: -.52, cloth: C('#4a4438') }, van: { rim: 'steel', h: .95, s: .84, d: 1.52 }
  };
  const W = {};
  function make(type, o = {}) {
    const D = G.CARDATA[type], sp = Object.assign({}, SPEC[type], o.rim ? { rim: o.rim } : null), L0 = unpack(D.lod[0]), L1 = unpack(D.lod[1]), pol = o.police, amb = o.amb, cab = o.cab, out = { L: D.L, W: D.W, wr: D.wr, zf: D.zf, zr: D.zr, fixed: !!(pol || amb || cab) };
    const white = C('#eef0f2'), black = C('#0b0c0f'), pc = pol ? black : amb ? white : cab ? C('#e0a010') : WHITE, pp = pol || amb || cab ? 2 : 0;
    const main = new MB(), glass = new MB(), brake = new MB(), far = new MB();
    const how = (mb, lo) => k => {
      switch (k) {
        case PAINT: return { mb, mat: MT.paint, c: pc, p3: pp };
        case DOOR: return pol ? { mb, mat: MT.paint, c: white, p3: 2 } : amb ? { mb, mat: MT.paint, c: C('#c4160e'), p3: 2 } : lo ? { mb, mat: MT.paint, c: pc, p3: pp } : null;
        case TEXT: return pol || amb || cab ? { mb, mat: MT.atlas, c: WHITE, p3: 2, art: art(pol ? 'doorP' : amb ? 'doorA' : 'doorT'), zy: true, rough: 60 } : null;
        case TRIM: return { mb, mat: MT.plastic, c: C('#1a1b1d'), p3: 2 };
        case PLAST: return { mb, mat: MT.plastic, c: C('#232427'), p3: 2 };
        case DARK: return { mb, mat: MT.gloss, c: blk, p3: 2 };
        case GLASS: return lo ? { mb, mat: MT.gloss, c: C('#10161a'), p3: 2, a: 1 } : { mb: glass, mat: MT.glass, c: C('#0d1512'), a: .46 };
        case HEAD: return { mb, mat: MT.atlas, c: WHITE, e: .62, p3: 2, art: art('lampF'), rough: 14 };
        case TAIL: return { mb, mat: MT.atlas, c: WHITE, e: .3, p3: 2, art: art('lampR'), rough: 14 };
        case BRAKE: return lo ? null : { mb: brake, mat: MT.atlas, c: [1, .8, .8], e: .6, p3: 1, art: art('lampR'), rough: 14 };
        case GRILL: return { mb, mat: MT.atlas, c: WHITE, p3: 2, art: art(type === 'pickup' || type === 'suv' ? 'grilleB' : 'grilleA'), rough: 70 };
        case CHROME: return { mb, mat: MT.chrome, c: C('#aeb4ba'), p3: 2 };
        case INNER: return { mb, mat: MT.fabric, c: C('#1c1d20'), p3: 2 };
        case LINE: return { mb, mat: 0, c: C('#040405'), p3: 2, a: .5 };
        default: return null;
      }
    };
    body(L0, how(main)); body(L1, how(far, true));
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
      for (const m of [main, far]) fix(m, MT.plastic, () => { m.bbox(0, 1.435, -.12, .72, .035, .2, C('#141516'), .01); m.bbox(0, 1.47, -.12, .62, .155, .13, C('#d8c890'), .03); });
      for (const m of [main, far]) for (const d of [1, -1]) pic(m, 'taxi', 0, 1.55, -.12 + d * .069, .52, .13, 0, d, .42);
    }
    if (o.coupe) for (const m of [main, far]) { m.m(MT.paint, () => { m.bbox(0, 1.155, -2.12, 1.38, .035, .22, WHITE, .012); for (const s of [-1, 1]) m.bbox(s * .52, 1.0, -2.1, .05, .17, .13, WHITE, .01); }); fix(m, MT.plastic, () => { for (const s of [-1, 1]) m.bbox(s * .93, .17, -.05, .05, .09, 2.2, blk, .015); m.bbox(0, .15, D.L / 2 - .1, 1.5, .03, .2, blk, .01); }); }
    if (o.box) { // cargo box over the bed
      const wh = C('#e2e2dc'), al = C('#a9adb1'), z0 = -D.L / 2 + .06, z1 = -.62, zc = (z0 + z1) / 2, len = z1 - z0, y = .86, h = 1.62; out.L = D.L + .1;
      for (const m of [main, far]) fix(m, MT.gloss, () => { m.bbox(0, y, zc, 2.06, h, len, wh, .02); m.bbox(0, y - .1, zc, 1.98, .11, len, C('#1a1b1d'), .01); });
      fix(main, MT.steel, () => { for (const s of [-1, 1]) { for (const yy of [y, y + h - .05]) main.box(s * 1.035, yy, zc, .03, .06, len + .03, al, 0, 0, true); for (const zz of [z0, z1]) main.box(s * 1.02, y, zz, .06, h, .05, al); } main.box(0, y, z0 - .012, .03, h, .02, al); for (const s of [-1, 1]) { main.rod([s * .18, y + .05, z0 - .03], [s * .18, y + h - .05, z0 - .03], .014, al, 6); main.bbox(s * .18, y + .62, z0 - .05, .14, .05, .03, al, .008); } main.box(0, .5, z0 - .1, 1.8, .06, .16, C('#2a2c2e')); });
      fix(main, MT.lens, () => { for (const s of [-1, 1]) { main.box(s * .9, y - .02, z0 - .015, .16, .05, .02, C('#7a100a'), .12); main.box(s * .9, y + h - .09, z0 - .015, .1, .04, .02, C('#7a100a'), .12); } });
      for (const s of [-1, 1]) { const name = ['Quick Stop', 'Corner Mart'][s < 0 ? 0 : 1], r = art(name), T = G.TILE[MT.atlas] || 1, u = r.uv, X = s * 1.032, yb = y + .58, hh = .48, a = zc + s * .96, b = zc - s * .96; main.m(MT.atlas, () => { main.p1 = r.p; main.p2 = 90; main.p3 = 2; main.uvs = 1; const q = (z, Y, U, V) => main.vert([X, Y, z], [s, 0, 0], WHITE, 0, U * T, V * T), i = q(a, yb, u[0], u[3]), j = q(b, yb, u[2], u[3]), k = q(b, yb + hh, u[2], u[1]), l = q(a, yb + hh, u[0], u[1]); main.faceN(i, j, k); main.faceN(i, k, l); main.p1 = main.p2 = main.p3 = 0; }); }
    }
    if (pol || amb) {
      const top = amb ? 2.45 : 1.44, lz = amb ? .55 : -.05, lr = new MB(), lb = new MB(), red = C('#ff2a1a'), blu = amb ? red : C('#2a5aff');
      for (const m of [main, far]) { fix(m, MT.plastic, () => { m.bbox(0, top, lz, 1.24, .035, .3, C('#0c0d0f'), .012); m.bbox(0, top + .035, lz, .2, .085, .27, C('#0c0d0f'), .02); m.bbox(0, top + .13, lz, 1.2, .012, .28, C('#0c0d0f'), .005); }); fix(m, MT.gloss, () => { m.bbox(-.36, top + .035, lz, .5, .095, .26, C('#5a0a08'), .03); m.bbox(.36, top + .035, lz, .5, .095, .26, amb ? C('#5a0a08') : C('#0a1450'), .03); }); }
      for (const [m, s, c] of [[lr, -1, red], [lb, 1, blu]]) { m.p3 = 1; m.m(MT.lens, () => { for (let k = 0; k < 4; k++) for (const f of [-1, 1]) m.box(s * (.16 + k * .125), top + .055, lz + f * .13, .1, .055, .012, c, 1, 0, true); m.box(s * .62, top + .055, lz, .01, .055, .2, c, 1, 0, true); }); m.p3 = 0; }
      out.lbR = G.R.mesh(lr); out.lbB = G.R.mesh(lb); out.lightY = top + .09; out.lightZ = lz;
      if (pol) for (const m of [main, far]) fix(m, MT.gloss, () => { // push bar
        const z = D.L / 2 + .07; for (const s of [-1, 1]) { m.tube([[s * .34, .3, z - .16], [s * .34, .34, z], [s * .34, .66, z + .015], [s * .34, .74, z - .05]], .024, C('#121315'), 6); } m.rod([-.36, .66, z + .01], [.36, .66, z + .01], .022, C('#121315'), 6); m.rod([-.36, .42, z], [.36, .42, z], .022, C('#121315'), 6); m.rod([.62, 1.03, .92], [.66, 1.13, .98], .02, C('#121315'), 6); });
    }
    out.main = G.R.mesh(main); out.glass = G.R.mesh(glass, { glass: true }); out.brake = G.R.mesh(brake); out.far = G.R.mesh(far);
    const rs = pol ? 'steel' : amb ? 'steel' : sp.rim; out.wheel = W[rs] || (W[rs] = [wheel(rs, false), wheel(rs, true)]); out.wx = D.ax - .145;
    out.seat = { x: .38, y: sp.h, z: sp.s }; out.wheelZ = sp.d - .16;
    return out;
  }
  function build() { const o = {}; for (const t of ['sedan', 'suv', 'pickup', 'hatch', 'van']) o[t] = make(t); o.police = make('sedan', { police: true }); o.amb = make('van', { amb: true }); o.cab = make('sedan', { cab: true, rim: 'steel' }); o.coupe = make('sedan', { coupe: true, rim: 'dark' }); o.box = make('pickup', { box: true, rim: 'steel' }); G.CARDATA = null; return o; }
  /* one car into the draw list. c.id keeps what it needs between frames */
  const T = G.M4;
  function draw(out, c, braking, cam, night, sc) {
    const k = G.models.cars[c.type], key = c.id || c, m = T.trs(c.x, c.y || 0, c.z, c.ry != null ? c.ry : c.h, c.pitch || 0, c.roll || 0), F = G.frameN || 0, st = key._d || (key._d = { f: -9, spin: 0, x: c.x, z: c.z, h: 0, steer: 0 });
    const parked = c.v == null, h = c.ry != null ? c.ry : c.h, ds = parked ? 0 : (c.x - st.x) * Math.sin(h) + (c.z - st.z) * Math.cos(h);
    if (Math.abs(ds) < 3) { st.spin = (st.spin + ds / k.wr) % 6.2832; if (Math.abs(ds) > .004) st.steer += (G.clamp(G.angDiff(st.h, h) / ds * 2.6, -.46, .46) - st.steer) * .15; }
    const pm = st.f === F - 1 ? st.m : m, pw = st.f === F - 1 ? st.w : null; st.x = c.x; st.z = c.z; st.h = h; st.f = F; st.m = m;
    const dx = c.x - cam.eye[0], dz = c.z - cam.eye[2], d = Math.hypot(dx, dz), far = d > (G.R.farCar || 30) * (G.lodK || 1), emi = parked || c.hold < 0 ? 0 : 1, mul = k.fixed ? WHITE : key._c === c.mul ? key._t : (key._c = c.mul, key._t = c.mul.map(v => v * (.5 + .22 * Math.min(1, c.mul[0] + c.mul[1] + c.mul[2]))));
    out.push({ mesh: far ? k.far : k.main, m, pm, mul, emi: parked ? 0 : emi, ns: !far });
    if (!far) out.push({ mesh: k.glass, m, pm }, { mesh: k.far, m, so: true });   // the simple body is enough for the shadow
    if (braking) out.push({ mesh: k.brake, m, pm, ns: true });
    if (k.lbR && c.lights) { const ph = (G.clockMs / 110 | 0) % 3, f = G.flashK || 1; out.push({ mesh: k.lbR, m, pm, emi: ph === 0 ? 1.4 * f : .05, ns: true }, { mesh: k.lbB, m, pm, emi: ph === 1 ? 1.4 * f : .05, ns: true }); }
    if (d < 90) { const w = [], me = k.wheel[far ? 1 : 0]; let i = 0;
      for (const sz of [1, -1]) for (const sx of [1, -1]) { const s = k.wr, q = T.mul(m, T.mul(T.trs(sx * k.wx, k.wr, sz > 0 ? k.zf : k.zr, (sz > 0 ? st.steer : 0) + (sx > 0 ? 0 : Math.PI)), T.mul(T.Rx(sx * st.spin), SC(s)))); w.push(q); out.push({ mesh: me, m: q, pm: pw ? pw[i] : q, s }); i++; } st.w = w; } else st.w = null;
    if (sc && !parked && d < 26 && !c.empty) driver(sc, c, k, m, st, h);
    return { k, m, pm, far, d };
  }
  /* what is left of a car after it blew up: the bare body, crumpled and burnt (the shader does that below emi -1), on the wheels it still has */
  function wreck(out, w, cam) {
    const k = G.models.cars[w.type], F = G.frameN || 0, c = .72, d = Math.hypot(w.x - cam.eye[0], w.z - cam.eye[2]), far = d > (G.R.farCar || 30) * (G.lodK || 1), over = Math.cos(w.roll) < 0, lift = w.turn ? .05 * Math.abs(Math.sin(w.roll / 2)) - .32 * Math.abs(Math.sin(w.roll)) * 0 : -.05;
    const m = T.mul(T.mul(T.trs(w.x, w.y + c + lift, w.z, w.h, w.pit), T.Rz(w.roll)), T.mul(T.T(0, -c, 0), new Float32Array([1, 0, 0, 0, 0, .95, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]))), pm = w._f === F - 1 ? w._m : m, emi = -1 - w.heat; w._f = F; w._m = m; void over;
    out.push({ mesh: far ? k.far : k.main, m, pm, mul: WHITE, emi, ns: !far }); if (!far) out.push({ mesh: k.far, m, so: true, mul: WHITE, emi }); if (d > 90) return; let i = 0;
    for (const sz of [1, -1]) for (const sx of [1, -1]) { if (w.lost[i++]) continue; const s = k.wr * .9, q = T.mul(m, T.mul(T.trs(sx * k.wx, k.wr * .92, sz > 0 ? k.zf : k.zr, sx > 0 ? .12 : Math.PI - .1, 0, 0), T.mul(T.Rx(i * 1.3), SC(s)))); out.push({ mesh: k.wheel[far ? 1 : 0], m: q, mul: WHITE, emi: -1 - w.heat * .6, s }); }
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
