/* scooter: the machine itself, and how somebody stands on it (including what hands, feet and deck do in the air).
   Two halves share one line, the steering axis: the deck with the back wheel, and the bars with the front wheel. */
G.SCOOT = (function () {
  const C = G.col, MT = G.MAT, MB = G.MB, T = G.M4, PI = Math.PI, cl = G.clamp, sm = G.smooth, S = {};
  const WR = .127, HUB = [0, WR, .50], REAR = [0, WR, -.445], DECK = .158, A = [0, .30, .4638], U = [0, .9785, -.2063], TILT = Math.atan2(.2063, .9785);
  /* steering frame: origin on the axis at A, y up along the stem, z ahead */
  const toSteer = T.mul(T.T(...A), T.Rx(-TILT)), fromSteer = T.inv(toSteer), L = p => T.xf(fromSteer, p).slice(0, 3);
  const blk = C('#0e0f10'), body = C('#1f2226'), gun = C('#3c4046'), alu = C('#b9bdc2'), rub = C('#111213'), acc = C('#e0561a');
  function arc(mb, cx, cy, cz, r, a0, a1, w, th, c, n = 14) { // curved fender over a wheel
    const P = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; P.push([Math.cos(a), Math.sin(a)]); }
    const q = (i, R, x) => [cx + x, cy + P[i][1] * R, cz + P[i][0] * R], W = w / 2, W2 = W * .72;
    for (let i = 0; i < n; i++) { const nm = [0, P[i][1], P[i][0]], n2 = [0, P[i + 1][1], P[i + 1][0]], R = r + th; const Q = (x0, r0, x1, r1, nx, ny) => { const f = (j, x, rr, m) => mb.vert(q(j, rr, x), [nx, m[1] * ny, m[2] * ny], c); const a = f(i, x0, r0, nm), b = f(i, x1, r1, nm), d = f(i + 1, x1, r1, n2), e = f(i + 1, x0, r0, n2); mb.faceN(a, b, d); mb.faceN(a, d, e); };
      Q(-W2, R, W2, R, 0, 1); for (const s of [-1, 1]) { Q(s * W2, R, s * W, R - .012, s * .6, 1); Q(s * W, R - .012, s * W, r - .02, s, .1); } Q(-W, r - .004, W, r - .004, 0, -1); }
    for (const [i, s] of [[0, 1], [n, -1]]) { const d = [0, -P[i][0] * s, P[i][1] * s]; void d; }
  }
  function build() {
    // ---- deck half
    const d = new MB();
    d.m(MT.paint, () => { d.bbox(0, .083, -.045, .176, .066, .60, body, .018); d.bbox(0, .098, .262, .118, .05, .05, body, .016);
      const R = (y, z, w, h) => MB.ring('xy', 0, y, z, w / 2, h / 2, 14, 4); d.loft([R(.120, .245, .150, .072), R(.140, .300, .112, .078), R(.190, .356, .074, .084), R(.262, .418, .060, .074), R(.300, .452, .058, .066)], body); });
    d.m(MT.rubber, () => { d.bbox(0, .1485, -.045, .150, .008, .565, rub, .004); for (let k = 0; k < 15; k++) d.box(0, .1562, -.30 + k * .0365, .138, .0022, .014, C('#1c1d1f')); });
    d.m(MT.gloss, () => { for (const s of [-1, 1]) { d.box(s * .0885, .112, -.045, .003, .012, .50, acc); } });
    d.p3 = 0; for (const s of [-1, 1]) d.m(MT.lens, () => d.box(s * .0892, .0935, -.045, .002, .005, .48, C('#7adfff'), .22)); d.p3 = 0;
    d.m(MT.steel, () => { for (const s of [-1, 1]) { d.loft([MB.ring('xy', s * .066, .112, -.330, .011, .028, 10, 4), MB.ring('xy', s * .064, .118, -.385, .008, .026, 10, 4), MB.ring('xy', s * .062, WR, -.455, .007, .020, 10, 4), MB.ring('xy', s * .062, WR, -.468, .005, .010, 10, 4)], gun); d.rod([s * .052, WR, -.445], [s * .076, WR, -.445], .013, alu, 10, .011, 0, true); } });
    d.m(MT.plastic, () => { arc(d, 0, WR, -.445, .143, PI * .30, PI * .93, .082, .006, blk, 16); d.bbox(0, .255, -.500, .07, .03, .03, blk, .008); });
    d.m(MT.lens, () => { d.p3 = 1; d.bbox(0, .222, -.583, .052, .024, .012, C('#8a0c06'), .004, .16); d.p3 = 0; });
    d.m(MT.steel, () => { d.rod([.086, .085, .10], [.098, .083, -.12], .006, gun, 6, .006, 0, true); d.rod([.092, .09, .1], [.07, .1, .1], .008, gun, 6); });
    d.m(MT.gloss, () => { d.bbox(0, .288, .476, .036, .05, .018, C('#0b0b0c'), .005); }); // folding latch
    d.m(MT.paint, () => d.bbox(.0, .335, .497, .014, .036, .012, acc, .004));
    S.deck = G.R.mesh(d);
    const bk = new MB(); bk.p3 = 1; bk.m(MT.lens, () => bk.bbox(0, .221, -.5845, .054, .026, .012, C('#ff2010'), .004, .8)); S.brake = G.R.mesh(bk);
    // ---- bars half, built in its own upright frame
    const b = new MB(), H = L(HUB), top = .795;
    b.m(MT.steel, () => { b.rod([0, -.045, 0], [0, .075, 0], .031, gun, 18, .031, 0, true); b.rod([0, .072, 0], [0, .088, 0], .034, alu, 18, .034, 0, true);
      for (const s of [-1, 1]) b.loft([MB.ring('xz', s * .020, 0, -.036, .020, .017, 10, 4), MB.ring('xz', s * .046, .006, -.052, .012, .017, 10, 4), MB.ring('xz', s * .050, H[2] * .55, G.lerp(-.052, H[1], .55), .008, .015, 10, 4), MB.ring('xz', s * .052, H[2], H[1] - .012, .007, .012, 10, 4)], gun);
      for (const s of [-1, 1]) b.rod([s * .046, H[1], H[2]], [s * .066, H[1], H[2]], .012, alu, 10, .010, 0, true); });
    b.m(MT.paint, () => { b.rod([0, .085, 0], [0, top - .05, 0], .0225, body, 18, .0215); b.rod([0, .30, 0], [0, .345, 0], .0262, body, 18, .0262, 0, true); b.rod([0, top - .075, 0], [0, top - .018, 0], .0265, body, 18, .0265, 0, true); });
    b.m(MT.gloss, () => { b.bbox(0, .315, .028, .022, .016, .016, blk, .004); b.box(0, .42, .0226, .012, .20, .0012, acc); });
    b.m(MT.plastic, () => { b.xform(T.T(0, H[1], H[2]), () => arc(b, 0, 0, 0, .143, PI * .26 + TILT, PI * .78 + TILT, .082, .006, blk, 12)); b.tube([[.018, top - .05, .024], [.027, .60, .026], [.028, .3, .026], [.030, .08, .034], [.044, -.03, .04]], .0036, blk, 5); b.tube([[-.018, top - .05, .024], [-.026, .56, .026], [-.027, .3, .026], [-.034, .06, .03], [-.05, -.08, .05]], .0030, blk, 5); });
    b.m(MT.steel, () => { b.tube([[-.262, top + .006, -.030], [-.15, top + .003, -.012], [-.05, top, 0], [.05, top, 0], [.15, top + .003, -.012], [.262, top + .006, -.030]], .0118, gun, 12); });
    b.m(MT.rubber, () => { for (const s of [-1, 1]) { for (let k = 0; k < 9; k++) { const u = k / 8, x = s * (.152 + u * .106), z = -.013 - u * .017, y = top + .003 + u * .003; b.rod([x, y, z], [x + s * .0085, y, z - .0013], .0166 + (k & 1) * .0010, rub, 12, .0166 + (k & 1) * .0010, 0, true); } b.rod([s * .150, top + .003, -.0125], [s * .260, top + .006, -.030], .0157, rub, 12); b.rod([s * .259, top + .006, -.0297], [s * .266, top + .006, -.0308], .0178, rub, 12, .015, 0, true); } });
    b.m(MT.plastic, () => { b.bbox(0, top - .012, .012, .092, .030, .062, blk, .010); b.bbox(.118, top - .010, .004, .030, .030, .036, blk, .008); b.bbox(-.118, top - .010, .004, .030, .030, .036, blk, .008); });
    b.m(MT.steel, () => { b.tube([[.112, top - .004, .022], [.150, top - .010, .040], [.205, top - .014, .038], [.232, top - .012, .030]], t => .0055 - t * .0015, alu, 6); });
    b.m(MT.paint, () => b.bbox(-.128, top - .024, -.022, .018, .010, .026, acc, .004)); // thumb throttle
    b.m(MT.steel, () => b.at(.086, top + .014, -.004, 0, () => b.lathe([[.017, 0], [.017, .006], [.013, .015], [0, .019]], alu, 14)));
    // display and the phone that runs your orders
    b.xform(T.mul(T.T(0, top + .019, .008), T.Rx(-.62)), () => { G.CARS.pic(b, 'dash', 0, 0, .002, .076, .036, 0, 1, .55); });
    b.xform(T.mul(T.T(0, top + .070, .028), T.Rx(-.34)), () => { b.m(MT.plastic, () => { b.bbox(0, -.066, -.012, .030, .05, .016, blk, .004); b.bbox(0, -.045, -.0045, .080, .018, .012, blk, .003); }); b.m(MT.gloss, () => b.bbox(0, -.038, 0, .071, .146, .0085, C('#0b0b0d'), .0035)); b.p3 = 1; b.m(MT.lens, () => { b.quad([-.0325, -.032, .0047], [.0325, -.032, .0047], [.0325, .102, .0047], [-.0325, .102, .0047], [0, 0, 1], C('#1b2a22'), .30); b.quad([-.0325, .074, .0050], [.0325, .074, .0050], [.0325, .102, .0050], [-.0325, .102, .0050], [0, 0, 1], C('#d0301c'), .30); b.quad([-.006, -.032, .0050], [.004, -.032, .0050], [.012, .04, .0050], [.001, .04, .0050], [0, 0, 1], C('#4aa8ff'), .36); b.quad([.001, .04, .0050], [.012, .04, .0050], [-.02, .066, .0050], [-.028, .058, .0050], [0, 0, 1], C('#4aa8ff'), .36); }); b.p3 = 0; });
    // headlight
    b.m(MT.gloss, () => b.bbox(0, top - .062, .036, .044, .036, .032, blk, .009)); b.p3 = 0; b.m(MT.lens, () => { b.sphere(0, top - .044, .053, .017, .013, .004, C('#fff6e0'), 12, 6, .95); }); b.p3 = 0;
    S.bars = G.R.mesh(b); S.lamp = [0, top - .044, .058];
    // ---- wheel
    const w = new MB(), W = .031; w.xform(T.Rz(-PI / 2), () => { w.m(MT.rubber, () => { w.lathe([[.088, W * .78], [.096, W * .96], [.110, W], [.1205, W * .78], [.1262, W * .4], [WR, 0], [.1262, -W * .4], [.1205, -W * .78], [.110, -W], [.096, -W * .96], [.088, -W * .78]], rub, 30); }); w.m(MT.steel, () => { w.lathe([[.089, W * .78], [.086, W * .5], [.080, W * .42], [.080, -W * .42], [.086, -W * .5], [.089, -W * .78]], gun, 30); w.lathe([[0, W * .82], [.046, W * .82], [.052, W * .6], [.052, -W * .6], [.046, -W * .82], [0, -W * .82]], C('#2b2e32'), 26); }); });
    w.m(MT.steel, () => { for (let k = 0; k < 6; k++) { const a = k / 6 * 2 * PI; w.xform(T.Rx(a), () => w.bbox(0, .046, 0, .020, .042, .013, gun, .004)); } }); w.m(MT.rubber, () => { for (let k = 0; k < 40; k++) { const a = k / 40 * 2 * PI; w.xform(T.Rx(a), () => w.box((k & 1 ? 1 : -1) * .010, WR - .0008, 0, .016, .0018, .006, C('#1a1b1c'))); } });
    S.wheel = G.R.mesh(w);
  }
  /* put it in the frame. base: ground frame under the deck; o: steer, spin (wheel turn), whip (deck round the stem), bar (bars round the stem), brake */
  function draw(out, base, o = {}, id = S) {
    const whip = o.whip ? T.mul(T.mul(toSteer, T.Ry(o.whip)), fromSteer) : null, D = whip ? T.mul(base, whip) : base, B = T.mul(T.mul(base, toSteer), T.Ry((o.steer || 0) + (o.bar || 0))), H = L(HUB), M = [D, B, T.mul(D, T.mul(T.T(...REAR), T.Rx(o.spin || 0))), T.mul(B, T.mul(T.T(H[0], H[1], H[2]), T.Rx((o.spin || 0) + TILT)))];
    const F = G.frameN || 0, st = id._sc || (id._sc = {}), pm = st.f === F - 1 ? st.M : M; st.f = F; st.M = M;
    out.push({ mesh: S.deck, m: M[0], pm: pm[0], mul: o.mul }, { mesh: S.bars, m: M[1], pm: pm[1], emi: o.off ? 0 : 1, mul: o.mul }, { mesh: S.wheel, m: M[2], pm: pm[2] }, { mesh: S.wheel, m: M[3], pm: pm[3] }); if (o.brake) out.push({ mesh: S.brake, m: M[0], pm: pm[0], ns: true });
    return { deck: D, bars: B, base };
  }
  const xf = (m, p) => { const q = T.xf(m, p); return [q[0], q[1], q[2]]; }, dir = (m, v) => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2], m[1] * v[0] + m[5] * v[1] + m[9] * v[2], m[2] * v[0] + m[6] * v[1] + m[10] * v[2]], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  /* how the rider stands. r: crouch 0..1, back (weight over the back wheel -1..1), tuck (feet off the deck), hands (0 on the bars .. 1 let go), grab, turn (upper body), lean, push */
  function rider(sc, r, s) {
    const P = G.PEOPLE, k = r.crouch || 0, bk = r.back || 0, tk = r.tuck || 0, hf = r.hands || 0, base = r.body || sc.base, D = sc.deck, B = sc.bars, th = .795;
    const hip = xf(base, [(r.side || 0) + (r.foot || 0) * .05, DECK + .892 - .36 * k + tk * .02 + (r.lift || 0), -.075 - .13 * k - bk * .20 - (r.lean || 0) * .06]);
    const rot = P.of4(base), pose = { yaw: -11 + (r.turn || 0) * 10, pit: 9 + 26 * k + bk * 4 + (r.lean || 0) * 9, rol: 0, s1: 6 + 16 * k + (r.lean || 0) * 6, s1y: 5 + (r.turn || 0) * 8, s2: 5 + 7 * k, s2y: 6 + (r.turn || 0) * 12, nk: -8 - 14 * k, nky: (r.turn || 0) * 14, hd: -8 - 24 * k - (r.lean || 0) * 10, hdy: (r.turn || 0) * 22, hdr: 0 };
    const feet = [0, 1].map(i => { // 0 left foot in front, 1 right foot behind and turned out
      const kx = i ? -.034 : .034, kz = i ? -.262 : .045, yw = i ? -.62 : .16, on = xf(D, [kx, DECK + .090, kz]), F0 = P.mul3(P.m9(), P.of4(D), P.yxz3(P.m9(), yw, 0, 0));
      if (r.foot > .02 && !i && tk < .01) { const g = xf(base, [.27, .090 + (r.sink || 0), .16]); return { p: mix(on, g, sm(0, 1, r.foot)).map((v, q) => q === 1 ? v + Math.sin(Math.PI * cl(r.foot, 0, 1)) * .05 : v), F: P.mul3(P.m9(), P.of4(r.flat || base), P.yxz3(P.m9(), G.lerp(yw, .30, r.foot), 0, 0)), pole: dir(base, [G.lerp(.28, .55, r.foot), .15, 1]) }; }
      if (tk < .01 && !(r.push && i)) return { p: on, F: F0, pole: dir(base, [i ? -.42 : .28, .15, 1]) };
      const a = r.push && i ? r.push : 0, up = xf(base, [i ? -.13 : .13, DECK + .27 + .10 * tk, i ? -.18 : .06]), ps = a ? xf(base, [-.17, .09 + .05 * Math.max(0, Math.sin(a)), .02 - .34 * Math.cos(a)]) : null, F1 = P.mul3(P.m9(), P.of4(base), P.yxz3(P.m9(), i ? -.25 : .12, a ? .1 : .35, 0));
      return { p: a ? ps : mix(on, up, sm(0, 1, tk)), F: tk > .5 || a ? F1 : F0, pole: dir(base, [i ? -.4 : .4, .3, 1]) }; });
    const ik = {}; for (const R of [0, 1]) { const g = R ? -1 : 1, u = nrm3(dir(B, [0, -.42, .91])), tb = nrm3(dir(B, [-g, 0, .10])), H = P.frame(P.m9(), u, tb), bkH = nrm3(dir(B, [0, .91, .42])), gp = xf(B, [g * .205, th + .004, -.022]); let p = [0, 1, 2].map(i => gp[i] - u[i] * .078 * s + bkH[i] * .026 * s), curl = 1.35; const pole = dir(base, [g * .85, -.55, -.35]);
      if (hf > .01) { const q = xf(base, [g * .30, 1.28 - .25 * k, .22]); p = mix(p, q, sm(0, 1, hf)); curl = G.lerp(1.35, .35, hf); }
      if (r.grab && R) { const q = xf(D, [-.10, DECK + .015, -.02]); const w = sm(0, 1, r.grab), u2 = nrm3(dir(D, [.75, -.62, .1])), H2 = P.frame(P.m9(), u2, nrm3(dir(D, [0, .1, 1]))); p = mix(p, [0, 1, 2].map(i => q[i] - u2[i] * .06), w); if (w > .5) { ik.R = { p, H: H2, pole: dir(base, [-1, .2, -.3]), curl: 1.1 }; continue; } }
      ik[R ? 'R' : 'L'] = { p, H: hf > .5 ? null : H, pole, curl }; }
    return { ride: { rot, hip, feet, pose: Object.assign(pose, r.pose) }, ik };
  }
  const nrm3 = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
  return { build, draw, rider, S, DECK, WR, REAR, HUB, xf, dir };
})();
