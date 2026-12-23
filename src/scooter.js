/* scooter: the machines, and how somebody stands on one (including what hands, feet and deck do in the air).
   Two halves share one line, the steering axis: the deck with the back wheel, and the bars with the front wheel.
   LOOKS has the six you can own. Grips and deck are in the same place on all of them, so the rider fits every one. */
G.SCOOT = (function () {
  const C = G.col, MT = G.MAT, MB = G.MB, T = G.M4, PI = Math.PI, cl = G.clamp, sm = G.smooth, S = {};
  const WR = .127, HUB = [0, WR, .50], REAR = [0, WR, -.445], DECK = .158, A = [0, .30, .4638], U = [0, .9785, -.2063], TILT = Math.atan2(.2063, .9785);
  /* wr: wheel radius, tw: half the tire width, dw: deck width. The rest are the parts that make it what it is */
  const LOOKS = {
    one: { body: '#1f2226', acc: '#e0561a', led: '#7adfff', wr: .127, tw: .031, dw: .176 },
    dash: { body: '#cfd4d8', acc: '#0c9a88', led: '#6affd8', wr: .122, tw: .027, dw: .158, slim: true, grip: '#0b5f55', rim: '#0c9a88' },
    street: { body: '#1f4a7c', acc: '#ffae1f', led: '#ffd27a', wr: .146, tw: .043, dw: .200, spring: true, knob: true, cover: true },
    trick: { body: '#4f18a4', acc: '#b9ea30', led: '#c4f23c', wr: .119, tw: .030, dw: .160, bmx: true, pegs: true, grip: '#84bd1c', rim: '#b9ea30', five: true },
    haul: { body: '#46563a', acc: '#f0bc18', led: '#ffe9a0', wr: .140, tw: .041, dw: .206, rack: true, knob: true, cover: true },
    storm: { body: '#0e0f12', acc: '#d0121a', led: '#ff3a48', wr: .152, tw: .054, dw: .228, spring: true, twin: true, lamps: true, cover: true, motor: true, rim: '#2a2c30' }
  };
  /* steering frame: origin on the axis at A, y up along the stem, z ahead */
  const toSteer = T.mul(T.T(...A), T.Rx(-TILT)), fromSteer = T.inv(toSteer), L = p => T.xf(fromSteer, p).slice(0, 3);
  const blk = C('#0e0f10'), gun = C('#3c4046'), alu = C('#b9bdc2'), rub = C('#111213'), KD = C('#8f959c');
  function arc(mb, cx, cy, cz, r, a0, a1, w, th, c, n = 14) { // curved fender over a wheel
    const P = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; P.push([Math.cos(a), Math.sin(a)]); }
    const q = (i, R, x) => [cx + x, cy + P[i][1] * R, cz + P[i][0] * R], W = w / 2, W2 = W * .72;
    for (let i = 0; i < n; i++) { const nm = [0, P[i][1], P[i][0]], n2 = [0, P[i + 1][1], P[i + 1][0]], R = r + th; const Q = (x0, r0, x1, r1, nx, ny) => { const f = (j, x, rr, m) => mb.vert(q(j, rr, x), [nx, m[1] * ny, m[2] * ny], c); const a = f(i, x0, r0, nm), b = f(i, x1, r1, nm), d = f(i + 1, x1, r1, n2), e = f(i + 1, x0, r0, n2); mb.faceN(a, b, d); mb.faceN(a, d, e); };
      Q(-W2, R, W2, R, 0, 1); for (const s of [-1, 1]) { Q(s * W2, R, s * W, R - .012, s * .6, 1); Q(s * W, R - .012, s * W, r - .02, s, .1); } Q(-W, r - .004, W, r - .004, 0, -1); }
    for (const [i, s] of [[0, 1], [n, -1]]) { const d = [0, -P[i][0] * s, P[i][1] * s]; void d; }
  }
  const build = () => { for (const k in LOOKS) S[k] = make(LOOKS[k]); };
  const of = k => S[k] || S.one;
  /* a coil spring between two points */
  function coil(mb, a, b, r, w, col, n = 6) { const P = [], u = nrm3(b.map((v, i) => v - a[i])), x = nrm3([u[1], -u[0], 0].some(v => Math.abs(v) > .01) ? [u[1], -u[0], 0] : [1, 0, 0]), y = [u[1] * x[2] - u[2] * x[1], u[2] * x[0] - u[0] * x[2], u[0] * x[1] - u[1] * x[0]]; for (let i = 0; i <= n * 8; i++) { const t = i / (n * 8), q = i / 8 * 2 * PI; P.push([0, 1, 2].map(k => a[k] + (b[k] - a[k]) * t + (x[k] * Math.cos(q) + y[k] * Math.sin(q)) * r)); } mb.m(MT.paint, () => mb.tube(P, w, col, 5)); mb.m(MT.steel, () => mb.rod(a, b, r * .5, gun, 8)); }
  function make(o) {
    const K = { led: C(o.led), wr: o.wr }, body = C(o.body), acc = C(o.acc), grip = o.grip ? C(o.grip) : rub, up = o.wr - WR, tw = o.tw, dw = o.dw, X = dw / 2, wr = o.wr, fw = tw * 2 + .020, fc = o.cover ? body : blk, fm = o.cover ? MT.paint : MT.plastic;
    const hub = K.hub = [0, wr, .50 + up * .8], rear = K.rear = [0, wr, -.445 - up * .9], ax = tw + .031, fx = tw + .021, tl = .175 + up, ty = wr + .613 * tl, tz = rear[2] - .79 * tl;
    // ---- deck half
    const d = new MB();
    d.m(MT.paint, () => { d.bbox(0, .083, -.045, dw, .066, .60, body, .018); d.bbox(0, .098, .262, Math.min(.15, dw * .67), .05, .05, body, .016);
      const R = (y, z, w, h) => MB.ring('xy', 0, y, z, w / 2, h / 2, 14, 4); d.loft([R(.120, .245, dw * .85, .072), R(.140, .300, .112, .078), R(.190, .356, .074, .084), R(.262, .418, .060, .074), R(.300, .452, .058, .066)], body); });
    d.m(MT.rubber, () => { d.bbox(0, .1485, -.045, dw - .026, .008, .565, rub, .004); for (let k = 0; k < 15; k++) d.box(0, .1562, -.30 + k * .0365, dw - .038, .0022, .014, C('#1c1d1f')); });
    d.m(MT.gloss, () => { for (const s of [-1, 1]) { d.box(s * (X + .0005), .112, -.045, .003, .012, .50, acc); } });
    if (o.motor) d.m(MT.steel, () => { for (const s of [-1, 1]) d.rod([s * (X + .006), .134, -.33], [s * (X + .006), .134, .235], .009, acc, 8, .009, 0, true); });
    d.p3 = 0; for (const s of [-1, 1]) d.m(MT.lens, () => d.box(s * (X + .0012), .0935, -.045, .002, .005, .48, K.led, .22)); d.p3 = 0;
    d.m(MT.steel, () => { for (const s of [-1, 1]) { d.loft([MB.ring('xy', s * (ax + .004), .112, -.330, .011, .028, 10, 4), MB.ring('xy', s * (ax + .002), .118 + up * .4, -.385 - up * .4, .008, .026, 10, 4), MB.ring('xy', s * ax, wr, rear[2] - .010, .007, .020, 10, 4), MB.ring('xy', s * ax, wr, rear[2] - .023, .005, .010, 10, 4)], o.motor ? acc : gun); d.rod([s * (tw + .021), wr, rear[2]], [s * (tw + (o.pegs ? .098 : .045)), wr, rear[2]], .013, alu, 10, o.pegs ? .013 : .011, 0, true); } });
    if (o.spring) for (const s of [-1, 1]) coil(d, [s * (ax + .017), .150, -.315], [s * (ax + .015), wr + .012, rear[2] + .02], .013, .0036, acc);
    d.m(fm, () => { arc(d, 0, wr, rear[2], wr + .016, PI * (o.bmx ? .46 : .30), PI * (o.bmx ? .86 : .93), fw, .006, fc, 16); }); d.m(MT.plastic, () => d.bbox(0, ty + .033, tz + .083, .07, .03, .03, blk, .008));
    d.m(MT.lens, () => { d.p3 = 1; d.bbox(0, ty - .012, tz, .052, .024, .012, C('#8a0c06'), .004, .16); d.p3 = 0; });
    d.m(MT.steel, () => { d.rod([X - .002, .085, .10], [X + .010, .083, -.12], .006, gun, 6, .006, 0, true); d.rod([X + .004, .09, .1], [X - .018, .1, .1], .008, gun, 6); });
    d.m(MT.gloss, () => { d.bbox(0, .288, .476, .036, .05, .018, C('#0b0b0c'), .005); }); // folding latch
    d.m(MT.paint, () => d.bbox(.0, .335, .497, .014, .036, .012, acc, .004));
    if (o.rack) { // a steel rack over the back wheel with a hard box on it
      const y = wr * 2 + .050, z = -.545; d.m(MT.steel, () => { for (const s of [-1, 1]) { d.tube([[s * .10, y, z + .17], [s * .10, y, z - .15], [s * .06, y, z - .175]], .007, gun, 6); d.rod([s * (ax + .006), wr + .01, rear[2]], [s * .10, y, z + .02], .006, gun, 6); d.rod([s * (ax + .004), .125, -.34], [s * .10, y, z + .165], .006, gun, 6); } for (let k = 0; k < 4; k++) d.rod([-.10, y, z + .13 - k * .085], [.10, y, z + .13 - k * .085], .005, gun, 6); });
      d.m(MT.plastic, () => { d.bbox(0, y + .008, z, .295, .185, .305, C('#1b1d20'), .022); d.bbox(0, y + .182, z, .312, .040, .322, C('#24272b'), .014); }); d.m(MT.gloss, () => { d.bbox(0, y + .135, z - .158, .06, .03, .012, KD, .003); for (const s of [-1, 1]) d.box(s * .1485, y + .085, z, .003, .022, .27, acc); d.box(0, y + .085, z - .1535, .26, .022, .003, acc); }); d.m(MT.lens, () => { d.p3 = 1; d.box(0, y + .035, z - .154, .20, .018, .003, C('#8a0c06'), .10); d.p3 = 0; }); }
    K.deck = G.R.mesh(d);
    const bk = new MB(); bk.p3 = 1; bk.m(MT.lens, () => bk.bbox(0, ty - .013, tz - .0015, .054, .026, .012, C('#ff2010'), .004, .8)); K.brake = G.R.mesh(bk);
    // ---- bars half, built in its own upright frame
    const b = new MB(), H = L(hub), top = .795, st = o.slim ? .0195 : .0225, mid = o.bmx ? .690 : top, end = o.bmx ? .60 : top - .05;
    b.m(MT.steel, () => { b.rod([0, -.045, 0], [0, .075, 0], .031, gun, 18, .031, 0, true); b.rod([0, .072, 0], [0, .088, 0], .034, alu, 18, .034, 0, true);
      for (const s of [-1, 1]) b.loft([MB.ring('xz', s * .020, 0, -.036, .020, .017, 10, 4), MB.ring('xz', s * (fx - .006), .006, -.052, .012, .017, 10, 4), MB.ring('xz', s * (fx - .002), H[2] * .55, G.lerp(-.052, H[1], .55), .008, .015, 10, 4), MB.ring('xz', s * fx, H[2], H[1] - .012, .007, .012, 10, 4)], o.motor ? acc : gun);
      for (const s of [-1, 1]) b.rod([s * (fx - .006), H[1], H[2]], [s * (fx + (o.pegs ? .062 : .014)), H[1], H[2]], .012, alu, 10, o.pegs ? .012 : .010, 0, true); });
    if (o.spring) for (const s of [-1, 1]) coil(b, [s * (fx + .014), .030, -.050], [s * (fx + .016), H[1] + .03, H[2] - .008], .016, .0042, acc);
    b.m(MT.paint, () => {
      if (o.twin) { for (const s of [-1, 1]) b.rod([s * .040, .085, 0], [s * .040, top - .03, 0], .0195, body, 16, .0190); for (const y of [.10, .345, .575, top - .055]) b.bbox(0, y, 0, .128, .026, .050, y === .345 ? acc : body, .008); }
      else { b.rod([0, .085, 0], [0, end, 0], st, body, 18, st - .001); b.rod([0, .30, 0], [0, .345, 0], st + .0037, body, 18, st + .0037, 0, true); b.rod([0, end - .025, 0], [0, end + .032, 0], st + .004, o.slim ? acc : body, 18, st + .004, 0, true); } });
    b.m(MT.gloss, () => { b.bbox(0, .315, o.twin ? .030 : .028, .022, .016, .016, blk, .004); if (!o.twin) b.box(0, .40, st + .0001, .012, .18, .0012, acc); });
    b.xform(T.T(0, H[1], H[2]), () => b.m(fm, () => arc(b, 0, 0, 0, wr + .016, PI * (o.bmx ? .36 : .26) + TILT, PI * (o.bmx ? .70 : .78) + TILT, fw, .006, fc, 12)));
    b.m(MT.plastic, () => { const q = o.twin ? .062 : 0; b.tube([[.018 + q, mid - .05, .024], [.027 + q, .56, .026], [.028 + q, .3, .026], [.030 + q * .4, .08, .034], [fx - .008, -.03, .04]], .0036, blk, 5); b.tube([[-.018 - q, mid - .05, .024], [-.026 - q, .54, .026], [-.027 - q, .3, .026], [-.034 - q * .4, .06, .03], [.002 - fx, -.08, .05]], .0030, blk, 5); });
    b.m(MT.steel, () => {
      if (o.bmx) { for (const s of [-1, 1]) b.tube([[s * .012, .588, .012], [s * .050, .618, .012], [s * .108, .715, .004], [s * .140, .782, -.006], [s * .165, top + .003, -.013], [s * .262, top + .006, -.030]], .0112, gun, 10); b.tube([[-.103, .706, .005], [.103, .706, .005]], .0085, gun, 8); b.bbox(0, .565, .018, .058, .046, .040, alu, .008); }
      else b.tube([[-.262, top + .006, -.030], [-.15, top + .003, -.012], [-.05, top, 0], [.05, top, 0], [.15, top + .003, -.012], [.262, top + .006, -.030]], .0118, gun, 12); });
    if (o.bmx) b.m(MT.fabric, () => b.rod([-.062, .706, .005], [.062, .706, .005], .021, acc, 12, .021, 0, true));
    b.m(MT.rubber, () => { for (const s of [-1, 1]) { for (let k = 0; k < 9; k++) { const u = k / 8, x = s * (.152 + u * .106), z = -.013 - u * .017, y = top + .003 + u * .003; b.rod([x, y, z], [x + s * .0085, y, z - .0013], .0166 + (k & 1) * .0010, grip, 12, .0166 + (k & 1) * .0010, 0, true); } b.rod([s * .150, top + .003, -.0125], [s * .260, top + .006, -.030], .0157, grip, 12); b.rod([s * .259, top + .006, -.0297], [s * .266, top + .006, -.0308], .0178, grip, 12, .015, 0, true); } });
    b.m(MT.plastic, () => { if (!o.bmx) b.bbox(0, top - .012, .012, o.twin ? .118 : .092, .030, .062, blk, .010); b.bbox(.118, top - .010, .004, .030, .030, .036, blk, .008); b.bbox(-.118, top - .010, .004, .030, .030, .036, blk, .008); });
    b.m(MT.steel, () => { b.tube([[.112, top - .004, .022], [.150, top - .010, .040], [.205, top - .014, .038], [.232, top - .012, .030]], t => .0055 - t * .0015, alu, 6); if (o.motor || o.spring) b.tube([[-.112, top - .004, .022], [-.150, top - .010, .040], [-.205, top - .014, .038], [-.232, top - .012, .030]], t => .0055 - t * .0015, alu, 6); });
    b.m(MT.paint, () => b.bbox(-.128, top - .024, -.022, .018, .010, .026, acc, .004)); // thumb throttle
    b.m(MT.steel, () => b.at(.086, top + .014, -.004, 0, () => b.lathe([[.017, 0], [.017, .006], [.013, .015], [0, .019]], alu, 14)));
    // display and the phone that runs your orders
    if (!o.bmx) b.xform(T.mul(T.T(0, top + .019, .008), T.Rx(-.62)), () => { G.CARS.pic(b, 'dash', 0, 0, .002, .076, .036, 0, 1, .55); });
    b.xform(T.mul(T.T(0, mid + .070, .028), T.Rx(-.34)), () => { b.m(MT.plastic, () => { b.bbox(0, -.066, -.012, .030, .05, .016, blk, .004); b.bbox(0, -.045, -.0045, .080, .018, .012, blk, .003); }); b.m(MT.gloss, () => b.bbox(0, -.038, 0, .071, .146, .0085, C('#0b0b0d'), .0035)); b.p3 = 1; b.m(MT.lens, () => { b.quad([-.0325, -.032, .0047], [.0325, -.032, .0047], [.0325, .102, .0047], [-.0325, .102, .0047], [0, 0, 1], C('#1b2a22'), .30); b.quad([-.0325, .074, .0050], [.0325, .074, .0050], [.0325, .102, .0050], [-.0325, .102, .0050], [0, 0, 1], C('#d0301c'), .30); b.quad([-.006, -.032, .0050], [.004, -.032, .0050], [.012, .04, .0050], [.001, .04, .0050], [0, 0, 1], C('#4aa8ff'), .36); b.quad([.001, .04, .0050], [.012, .04, .0050], [-.02, .066, .0050], [-.028, .058, .0050], [0, 0, 1], C('#4aa8ff'), .36); }); b.p3 = 0; });
    // headlight
    const ly = o.bmx ? .528 : top - .044, lz = o.bmx ? .044 : .053; b.m(MT.gloss, () => b.bbox(0, ly - .018, lz - .017, o.twin ? .070 : .044, .036, .032, blk, .009)); b.p3 = 0; b.m(MT.lens, () => { b.sphere(0, ly, lz, o.twin ? .029 : .017, .013, .004, C('#fff6e0'), 12, 6, .95); }); b.p3 = 0;
    if (o.lamps) for (const s of [-1, 1]) { b.m(MT.gloss, () => b.at(s * .062, .205, .030, 0, () => b.xform(T.Rx(PI / 2), () => b.lathe([[0, -.022], [.022, -.018], [.031, 0], [.031, .022], [.026, .026]], blk, 18)))); b.m(MT.lens, () => b.sphere(s * .062, .205, .053, .026, .026, .008, C('#fff6e0'), 16, 8, .8)); }
    if (o.rack) { // wire basket on the front
      const y = .335, z = .175, bw = .165, bd = .115, bh = .175, wire = C('#22252a'), bar = (p, q, r = .0032) => b.rod(p, q, r, wire, 5); b.m(MT.steel, () => { for (const h of [0, .5, 1]) { const Y = y + bh * h, e = .012 * h, R = h === 1 ? .0058 : .0032; bar([-bw - e, Y, z - bd], [bw + e, Y, z - bd], R); bar([-bw - e, Y, z + bd + e], [bw + e, Y, z + bd + e], R); for (const s of [-1, 1]) bar([s * (bw + e), Y, z - bd], [s * (bw + e), Y, z + bd + e], R); } for (let k = 0; k <= 8; k++) { const x = -bw + k * bw / 4; bar([x, y, z + bd], [x * 1.07, y + bh, z + bd + .012]); bar([x, y, z - bd], [x * 1.07, y + bh, z - bd]); bar([x, y, z - bd], [x, y, z + bd]); } for (let k = 1; k < 6; k++) for (const s of [-1, 1]) bar([s * bw, y, z - bd + k * bd / 3], [s * (bw + .012), y + bh, z - bd + k * (bd * 2 + .012) / 6]); for (const s of [-1, 1]) { bar([s * .02, y + .03, .02], [s * .06, y + .03, z - bd], .006); bar([s * .05, .06, .035], [s * .11, y, z + .02], .006); } });
      b.m(MT.fabric, () => { b.bbox(-.055, y + .005, z - .005, .17, .205, .125, C('#8f6230'), .012, 0, .12); b.bbox(.095, y + .005, z + .012, .10, .150, .13, C('#9c7038'), .010, 0, -.1); }); b.m(MT.paint, () => b.box(-.055, y + .125, z + .060, .09, .045, .002, C('#c42418'), 0, .12)); }
    K.bars = G.R.mesh(b); K.lamp = [0, ly, lz + .005];
    // ---- wheel
    const w = new MB(), W = tw, r0 = wr * (tw > .05 ? .60 : .693), k0 = (wr - r0) / .039, ry = r => r0 + (r - .088) * k0, rm = o.rim ? C(o.rim) : gun, sr = o.motor ? .070 : .052; w.xform(T.Rz(-PI / 2), () => { w.m(MT.rubber, () => { w.lathe([[.088, W * .78], [.096, W * .96], [.110, W], [.1205, W * .78], [.1262, W * .4], [WR, 0], [.1262, -W * .4], [.1205, -W * .78], [.110, -W], [.096, -W * .96], [.088, -W * .78]].map(([r, y]) => [ry(r), y]), rub, 30); }); w.m(MT.steel, () => { w.lathe([[r0 + .001, W * .78], [r0 - .002, W * .5], [r0 - .008, W * .42], [r0 - .008, -W * .42], [r0 - .002, -W * .5], [r0 + .001, -W * .78]], rm, 30); w.lathe([[0, W * .82], [sr - .006, W * .82], [sr, W * .6], [sr, -W * .6], [sr - .006, -W * .82], [0, -W * .82]], C('#2b2e32'), 26); });
      if (o.motor) w.m(MT.paint, () => { for (const q of [1, -1]) w.lathe([[.050, q * W * .83], [.052, q * W * .86], [.060, q * W * .86], [.062, q * W * .83]], acc, 26); }); });
    const n = o.five ? 5 : o.motor ? 9 : 6; w.m(o.five || o.slim ? MT.paint : MT.steel, () => { for (let k = 0; k < n; k++) { const a = k / n * 2 * PI; w.xform(T.Rx(a), () => w.bbox(0, sr - .006, 0, o.five ? .030 : .020, r0 - sr + .004, o.five ? .024 : .013, rm, .004)); } });
    w.m(MT.rubber, () => { const N = o.knob ? 26 : 40; for (let k = 0; k < N; k++) { const a = k / N * 2 * PI; w.xform(T.Rx(a), () => o.knob ? w.box((k & 1 ? 1 : -1) * W * .42, wr - .0022, 0, W * .72, .0052, .013, C('#17181a')) : w.box((k & 1 ? 1 : -1) * W * .32, wr - .0008, 0, W * .52, .0018, .006, C('#1a1b1c'))); } });
    K.wheel = G.R.mesh(w); const sw = new MB(); sw.xform(T.Rz(-PI / 2), () => sw.m(MT.rubber, () => sw.lathe([[0, W], [wr, W], [wr, -W], [0, -W]], rub, 10))); K.shade = G.R.mesh(sw); return K;
  }
  /* put it in the frame. base: ground frame under the deck; o: kind, steer, spin (wheel turn), whip (deck round the stem), bar (bars round the stem), brake */
  function draw(out, base, o = {}, id = S) {
    const Q = of(o.kind), spin = (o.spin || 0) * WR / Q.wr;
    const whip = o.whip ? T.mul(T.mul(toSteer, T.Ry(o.whip)), fromSteer) : null, D = whip ? T.mul(base, whip) : base, B = T.mul(T.mul(base, toSteer), T.Ry((o.steer || 0) + (o.bar || 0))), H = L(Q.hub), M = [D, B, T.mul(D, T.mul(T.T(...Q.rear), T.Rx(spin))), T.mul(B, T.mul(T.T(H[0], H[1], H[2]), T.Rx(spin + TILT)))];
    const F = G.frameN || 0, st = id._sc || (id._sc = {}), pm = st.f === F - 1 && st.k === Q ? st.M : M; st.f = F; st.M = M; st.k = Q;
    out.push({ mesh: Q.deck, m: M[0], pm: pm[0] }, { mesh: Q.bars, m: M[1], pm: pm[1], emi: o.off ? 0 : 1 }, { mesh: Q.wheel, m: M[2], pm: pm[2], ns: true }, { mesh: Q.wheel, m: M[3], pm: pm[3], ns: true }, { mesh: Q.shade, m: M[2], so: true }, { mesh: Q.shade, m: M[3], so: true }); if (o.brake) out.push({ mesh: Q.brake, m: M[0], pm: pm[0], ns: true });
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
  /* picking the scooter up and stepping on. sc: the scooter as it is drawn now. o: { g: 1 it lies on its right side, -1 on its left. The bars are on that
     side, so that is where you stand. u: 0 lying .. 1 upright, v: 0 next to it .. 1 on the deck, t: seconds since the run ended, x y z yaw: where it is,
     yaw0 and yaw1: how it lay and which way it will point, from: { hip, yaw, ank } how the run ended, spot: where you stand } */
  function pickup(sc, o, s) {
    const P = G.PEOPLE, sm = G.smooth, lp = G.lerp, sd = -o.g, q = sm(.10, .95, o.u), e = o.from ? sm(0, .22, o.t) : 1, w = sm(0, 1, o.v), at = yaw => T.trs(o.x, o.y, o.z, yaw), F = at(o.yaw), on = rider(sc, { body: sc.base, flat: F }, s), twist = k => sd * lp(.36, -.50, k), arc = (k, m) => Math.sin(Math.PI * k) * m;
    const [sx, sz] = o.spot, h0 = o.yaw + twist(q), h1 = o.from ? o.from.yaw + G.angDiff(o.from.yaw, h0) * e : h0, hd = h1 + G.angDiff(h1, o.yaw) * w, f = [Math.sin(hd), 0, Math.cos(hd)], l = [Math.cos(hd), 0, -Math.sin(hd)], low = 1 - q;
    // hips: down low to reach the bars, up with them, then over the deck
    let hip = xf(F, [sd * sx, 0, sz]); hip = [hip[0] - Math.sin(h0) * .15 * low, o.y + lp(.60, .93, q) * s, hip[2] - Math.cos(h0) * .15 * low]; if (o.from) hip = mix(o.from.hip, hip, e); hip = mix(hip, on.ride.hip, w); hip[1] += arc(w, .045);
    const tw = sd * lp(16, -19, q), A = { yaw: 0, pit: lp(36, 5, q), rol: 0, s1: lp(27, 6, q), s1y: tw * .4, s2: lp(18, 5, q), s2y: tw * .6, nk: lp(-14, -5, q), nky: tw * .2, hd: lp(-16, -6, q), hdy: tw * .3, hdr: 0 }, pose = {}; for (const k in A) pose[k] = lp(A[k], on.ride.pose[k] || 0, w);
    const feet = [0, 1].map(i => {   // small steps around with the scooter, then one foot after the other onto the deck
      const stand = (yaw, k) => { const a = twist(k), x = i ? -.12 : .12, z = i ? -.07 : .06, p = xf(at(yaw), [sd * sx + Math.cos(a) * x + Math.sin(a) * z, .09, sz - Math.sin(a) * x + Math.cos(a) * z]); return { p, a: yaw + a + (i ? -.22 : .18) }; };
      const first = i === (sd > 0 ? 0 : 1), a = stand(o.yaw0, 0), b = stand(o.yaw1, 1), k = first ? sm(.10, .50, o.u) : sm(.46, .88, o.u), go = Math.min(1, Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2]) / .3); let p = mix(a.p, b.p, k), y = a.a + G.angDiff(a.a, b.a) * k; p[1] += arc(k, .06 * go);
      if (o.from) { const c = first ? sm(0, .15, o.t) : sm(.07, .24, o.t), g0 = o.from.ank[i], far = Math.min(1, Math.hypot(p[0] - g0[0], p[2] - g0[2]) / .3); p = mix(g0, p, c); p[1] += arc(c, .05 * far); y = o.from.yaw + G.angDiff(o.from.yaw, y) * c; }
      const m = first ? sm(.34, 1, o.v) : sm(0, .64, o.v), d = on.ride.feet[i], z = o.yaw + (i ? -.62 : .16); p = mix(p, d.p, m); p[1] += arc(m, .10); y += G.angDiff(y, z) * m; const out = hd + (i ? -.35 : .35);
      return { p, F: P.yxz3(P.m9(), y, arc(m, .30), 0), pole: mix([Math.sin(out), .15, Math.cos(out)], d.pole, m) }; });
    // hands: the one on the high side takes its grip first and pulls, the other follows once it can reach
    const ik = {}; for (const R of ['L', 'R']) { const g = R === 'L' ? 1 : -1, G0 = on.ik[R], k = g === o.g ? sm(0, .20, o.t) : Math.max(sm(.38, .74, o.u), w), rest = [0, 1, 2].map(i => hip[i] + l[i] * g * .25 + f[i] * lp(.16, .26, low) + (i === 1 ? -.04 : 0)), pole = [0, 1, 2].map(i => l[i] * g * .75 - f[i] * .35 + (i === 1 ? -.55 : 0));
      ik[R] = { p: mix(rest, G0.p, k), H: k > .5 ? G0.H : null, pole: mix(pole, G0.pole, w), curl: lp(.5, G0.curl, k) }; }
    return { ride: { rot: P.yxz3(P.m9(), hd, 0, 0), hip, feet, pose }, ik };
  }
  const nrm3 = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
  return { build, draw, rider, pickup, of, LOOKS, DECK, xf, dir };
})();
