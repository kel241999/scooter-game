/* models: smooth meshes for cars, people, the scooter, dogs and the target beam.
   Paint parts are built white and tinted per draw, so one mesh serves every colour. */
G.models = (function () {
  const C = G.col, M = {}, MT = G.MAT, MB = G.MB;
  const WHITE = [1, 1, 1];
  /* car body as a loft of rounded sections from back (-z) to front (+z):
     [z, half width, bottom, top, squareness] */
  const SHAPES = {
    sedan: { L: 4.6, body: [[-2.3, .78, .46, .78, 3], [-2.24, .88, .43, .92, 4], [-2.0, .9, .42, .98, 5], [-1.2, .92, .41, .99, 5], [1.0, .92, .41, .94, 5], [1.7, .9, .42, .86, 5], [2.15, .84, .43, .74, 4], [2.3, .7, .46, .64, 3]],
      cab: [[-1.55, .78, .9, .96], [-1.15, .77, .9, 1.38], [.25, .77, .9, 1.42], [1.0, .76, .9, 1.0], [1.15, .77, .9, .95]], wheelZ: 1.42, wr: .34 },
    hatch: { L: 4.05, body: [[-2.02, .8, .44, .95, 4], [-1.95, .87, .41, 1.0, 5], [-1.2, .88, .4, 1.02, 5], [.8, .88, .4, .95, 5], [1.55, .86, .41, .86, 5], [1.95, .8, .43, .72, 4], [2.03, .68, .46, .62, 3]],
      cab: [[-1.92, .78, .98, 1.02], [-1.8, .77, .98, 1.42], [.2, .77, .98, 1.46], [.85, .76, .98, 1.02], [1.0, .77, .98, .97]], wheelZ: 1.28, wr: .32 },
    suv: { L: 4.85, body: [[-2.42, .86, .55, 1.0, 5], [-2.36, .95, .51, 1.12, 6], [-1.6, .97, .5, 1.15, 6], [1.2, .97, .5, 1.12, 6], [1.95, .95, .51, 1.05, 6], [2.35, .9, .53, .95, 5], [2.43, .8, .56, .86, 4]],
      cab: [[-2.3, .86, 1.08, 1.14], [-2.2, .85, 1.08, 1.78], [.5, .85, 1.08, 1.82], [1.2, .84, 1.08, 1.16], [1.3, .85, 1.08, 1.12]], wheelZ: 1.5, wr: .38 },
    pickup: { L: 5.35, body: [[-2.67, .9, .56, .98, 7], [-2.62, .98, .53, 1.08, 7], [-1.0, .99, .52, 1.1, 7], [1.5, .99, .52, 1.12, 6], [2.25, .97, .53, 1.05, 6], [2.6, .92, .55, .95, 5], [2.68, .82, .58, .86, 4]],
      cab: [[-.55, .87, 1.06, 1.12], [-.45, .86, 1.06, 1.8], [.55, .86, 1.06, 1.84], [1.25, .85, 1.06, 1.15], [1.35, .86, 1.06, 1.1]], wheelZ: 1.7, wr: .39, bed: true }
  };
  function wheel(mb, x, y, z, r, w) {
    const tire = C('#141416'), rim = C('#5e6268');
    mb.xform(G.M4.mul(G.M4.T(x, y, z), G.M4.Rz(Math.PI / 2)), () => {
      mb.lathe([[0, -w / 2 - .005], [r * .72, -w / 2], [r * .93, -w / 2 + .02], [r, -w / 2 + .06], [r, w / 2 - .06], [r * .93, w / 2 - .02], [r * .72, w / 2], [0, w / 2 + .005]], tire, 16);
      const s = Math.sign(x) || 1;
      mb.m(MT.chrome, () => mb.lathe([[0, -s * (w / 2 + .012)], [r * .5, -s * (w / 2 + .01)], [r * .54, -s * (w / 2 - .01)]], rim, 12));
    });
  }
  function carMeshes(type) {
    const sh = SHAPES[type], paint = new MB(), trim = new MB(), brake = new MB(), n = 18;
    const glass = C('#151c24'), dark = C('#16171a');
    // body
    paint.m(MT.paint, () => paint.loft(sh.body.map(([z, hw, b, t, p]) => MB.ring('xy', 0, (b + t) / 2, z, hw, (t - b) / 2, n, p)), WHITE));
    // glass house and roof
    trim.m(MT.glass, () => trim.loft(sh.cab.map(([z, hw, b, t]) => MB.ring('xy', 0, (b + t) / 2, z, hw, (t - b) / 2, n, 4)), glass));
    const roof = sh.cab.slice(1, 4), rt = Math.max(...roof.map(r => r[3]));
    paint.m(MT.paint, () => paint.rbox(0, rt - .02, (roof[0][0] + roof[2][0]) / 2, roof[0][1] * 1.9, .07, roof[2][0] - roof[0][0] - .1, WHITE, .4));
    // pillars between the windows
    if (sh.bed) {
      const z0 = -2.55, z1 = -.6, top = 1.32;
      paint.m(MT.paint, () => { for (const sx of [-1, 1]) paint.box(sx * .93, 1.0, (z0 + z1) / 2, .09, top - 1.0, z1 - z0, WHITE); paint.box(0, 1.0, z0, 1.9, top - 1.0, .09, WHITE); });
      trim.box(0, 1.08, (z0 + z1) / 2, 1.76, .02, z1 - z0, dark);
    }
    // wheels and wheel-well shadows
    const wz = sh.wheelZ, wr = sh.wr, wx = (sh.body[3][1]) - .07;
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
      wheel(trim, sx * wx, wr, sz * wz, wr, .24);
    }
    // lights, grille, bumpers, mirrors, handles
    const front = sh.body[sh.body.length - 2], back = sh.body[1], fz = front[0] + .12, bz = back[0] - .03;
    const ly = front[3] - .16;
    for (const sx of [-1, 1]) {
      trim.sphere(sx * (front[1] - .2), ly, fz - .02, .17, .07, .08, C('#fffbe8'), 10, 6, 1);
      trim.sphere(sx * (back[1] - .16), back[3] - .2, bz, .16, .06, .05, C('#b0160e'), 10, 6, .4);
      brake.sphere(sx * (back[1] - .16), back[3] - .2, bz - .015, .165, .065, .05, C('#ff2a1a'), 10, 6, 1);
      trim.m(MT.paint, () => trim.sphere(sx * (sh.cab[1][1] + .1), sh.cab[0][2] + .14, sh.cab[3][0] - .05, .08, .06, .05, dark, 8, 5));
      trim.box(sx * (front[1] + .005), (front[2] + front[3]) / 2 + .05, .3, .02, .03, .16, C('#2a2b2e'));
    }
    trim.m(MT.chrome, () => trim.rbox(0, ly - .22, fz - .06, front[1] * 1.1, .16, .08, C('#1e1f22'), .3));
    trim.rbox(0, sh.body[0][2] - .02, sh.body[sh.body.length - 1][0] - .08, front[1] * 1.9, .2, .16, dark, .4);
    trim.rbox(0, sh.body[0][2] - .02, sh.body[0][0] + .08, back[1] * 1.9, .2, .16, dark, .4);
    trim.box(.0, .02, 0, sh.body[3][1] * 1.6, .005, sh.L - .6, C('#000000'));
    return { paint: G.R.mesh(paint), trim: G.R.mesh(trim), brake: G.R.mesh(brake), L: sh.L, W: sh.body[3][1] * 2 };
  }
  function person() {
    const legs = new MB(), torso = new MB(), arm = new MB(), head = new MB(), hair = new MB(), shoe = new MB();
    legs.m(MT.cloth, () => legs.limb(.84, .085, .058, WHITE));
    shoe.rbox(0, -.9, .035, .12, .11, .28, WHITE, .45);
    // torso: hips to shoulders, rounded sections
    const T = [[.83, .16, .1], [.9, .165, .105], [1.05, .155, .1], [1.22, .175, .11], [1.36, .2, .115], [1.42, .19, .1], [1.46, .07, .06], [1.5, .055, .05]];
    torso.m(MT.cloth, () => torso.loft(T.slice(0, 6).map(([y, w, d]) => MB.ring('xz', 0, 0, y, w, d, 16, 2.6)), WHITE));
    arm.m(MT.cloth, () => arm.limb(.36, .058, .05, WHITE));
    // forearm and hand sit lower on the same mesh (skin-colored hand drawn with head colour)
    arm.m(MT.cloth, () => arm.xform(G.M4.T(0, -.34, 0), () => arm.limb(.27, .05, .042, WHITE)));
    head.m(MT.skin, () => {
      head.lathe([[.0, 1.44], [.05, 1.445], [.052, 1.5], [.05, 1.53]], WHITE, 10);
      head.sphere(0, 1.62, .005, .105, .125, .115, WHITE, 14, 10);
      head.sphere(0, 1.6, .115, .022, .03, .025, WHITE, 6, 4);
      head.sphere(-.105, 1.61, 0, .02, .035, .025, WHITE, 6, 4); head.sphere(.105, 1.61, 0, .02, .035, .025, WHITE, 6, 4);
      // hands, at the end of the arms in the drawn pose: drawn as a separate mesh
    });
    head.sphere(-.04, 1.645, .1, .018, .012, .01, C('#0b0b0b'), 6, 4); head.sphere(.04, 1.645, .1, .018, .012, .01, C('#0b0b0b'), 6, 4);
    hair.m(MT.cloth, () => hair.sphere(0, 1.655, -.012, .114, .11, .122, WHITE, 14, 8));
    const hand = new MB(); hand.m(MT.skin, () => hand.sphere(0, -.66, .0, .045, .055, .04, WHITE, 8, 6));
    const bag = new MB();
    bag.rbox(0, .98, -.32, .46, .5, .34, C('#c8331f'), .25); bag.box(0, 1.2, -.495, .3, .12, .012, C('#f2f2f2'), .3);
    bag.m(MT.cloth, () => { for (const sx of [-.12, .12]) bag.box(sx, 1.0, -.14, .05, .44, .03, C('#2a2a2a')); });
    const cap = new MB(); cap.m(MT.cloth, () => { cap.sphere(0, 1.67, -.005, .118, .07, .125, WHITE, 14, 6); cap.rbox(0, 1.665, .13, .2, .025, .13, WHITE, .5); });
    return { legs: G.R.mesh(legs), torso: G.R.mesh(torso), arm: G.R.mesh(arm), head: G.R.mesh(head), hair: G.R.mesh(hair), shoe: G.R.mesh(shoe), bag: G.R.mesh(bag), hand: G.R.mesh(hand), cap: G.R.mesh(cap) };
  }
  function scooter() {
    const b = new MB(), dark = C('#1c1e22'), body = C('#2e3238'), acc = C('#c9c9c9');
    b.m(MT.paint, () => b.rbox(0, .085, -.03, .2, .085, .86, body, .45));
    b.rbox(0, .168, -.03, .17, .012, .74, C('#1a1a1a'), .4);
    for (const z of [.47, -.52]) wheel(b, 0, .125, z, .125, .085);
    b.m(MT.paint, () => { b.rbox(0, .23, -.5, .13, .03, .32, dark, .5); b.rbox(0, .23, .48, .11, .025, .22, dark, .5); });
    b.sphere(0, .17, -.44, .045, .02, .01, C('#ff2a1a'), 8, 4, 1);
    for (const sx of [-1, 1]) b.box(sx * .104, .1, -.03, .008, .02, .6, C('#2ad0ff'), .9);
    const stem = new MB(); stem.m(MT.paint, () => stem.cyl(0, 0, 0, .028, 1.0, 10, body));
    stem.m(MT.paint, () => stem.cyl(0, 0, 0, .042, .12, 10, dark));
    const bar = new MB();
    bar.m(MT.chrome, () => bar.cyl(0, 0, 0, .016, .54, 10, C('#3a3d42'), 'x'));
    for (const sx of [-.22, .22]) bar.cyl(sx, 0, 0, .022, .1, 10, C('#151515'), 'x');
    bar.rbox(0, -.04, .0, .09, .06, .07, dark, .4);
    bar.sphere(0, -.06, .04, .035, .03, .015, C('#fffbe8'), 10, 6, 1);
    return { base: G.R.mesh(b), stem: G.R.mesh(stem), bar: G.R.mesh(bar) };
  }
  function dog() {
    const d = new MB();
    d.m(MT.cloth, () => {
      d.sphere(0, .42, 0, .13, .13, .32, WHITE, 12, 8);
      d.sphere(0, .58, .36, .1, .1, .12, WHITE, 10, 7);
      d.sphere(0, .55, .48, .05, .05, .08, WHITE, 8, 5);
      for (const sx of [-.07, .07]) d.sphere(sx, .68, .33, .03, .05, .02, WHITE, 6, 4);
      for (const sx of [-.08, .08]) for (const sz of [-.2, .2]) d.xform(G.M4.T(sx, .4, sz), () => d.limb(.38, .04, .03, WHITE, 8));
      d.xform(G.M4.mul(G.M4.T(0, .48, -.3), G.M4.Rx(-.9)), () => d.limb(.22, .025, .012, WHITE, 6));
    });
    d.sphere(0, .56, .555, .022, .018, .015, C('#111111'), 6, 4);
    return G.R.mesh(d);
  }
  function beam() {
    const b = new MB();
    for (let i = 0; i < 16; i++) {
      const a0 = i / 16 * Math.PI * 2, a1 = (i + 1) / 16 * Math.PI * 2, r = 1.1;
      b.quad([Math.cos(a0) * r, 0, Math.sin(a0) * r], [Math.cos(a1) * r, 0, Math.sin(a1) * r], [Math.cos(a1) * r * .7, 30, Math.sin(a1) * r * .7], [Math.cos(a0) * r * .7, 30, Math.sin(a0) * r * .7], [0, 1, 0], WHITE);
    }
    return G.R.mesh(b);
  }
  function ring() {
    const b = new MB();
    for (let i = 0; i < 24; i++) {
      const a0 = i / 24 * Math.PI * 2, a1 = (i + 1) / 24 * Math.PI * 2, r0 = 2.6, r1 = 3.0;
      b.quad([Math.cos(a0) * r0, .2, Math.sin(a0) * r0], [Math.cos(a1) * r0, .2, Math.sin(a1) * r0], [Math.cos(a1) * r1, .2, Math.sin(a1) * r1], [Math.cos(a0) * r1, .2, Math.sin(a0) * r1], [0, 1, 0], WHITE);
    }
    return G.R.mesh(b);
  }
  M.init = function () {
    M.cars = {}; for (const t of ['sedan', 'suv', 'pickup', 'hatch']) M.cars[t] = carMeshes(t);
    M.person = person(); M.scooter = scooter(); M.dog = dog(); M.beam = beam(); M.ring = ring();
  };
  /* push one person into the draw list. pose: {legL, legR, armL, armR, lean, roll, down} */
  M.drawPerson = function (out, x, y, z, h, look, pose) {
    const T = G.M4, p = M.person;
    let base = T.trs(x, y, z, h);
    if (pose.down) base = T.mul(base, T.mul(T.T(0, .2, 0), T.Rx(-Math.PI / 2 * pose.down)));
    if (pose.roll) base = T.mul(base, T.Rz(pose.roll));
    if (pose.lean) base = T.mul(base, T.mul(T.T(0, .85, 0), T.mul(T.Rx(pose.lean), T.T(0, -.85, 0))));
    for (const [sx, a] of [[-.09, pose.legL || 0], [.09, pose.legR || 0]]) {
      const m = T.mul(base, T.mul(T.T(sx, .88, 0), T.Rx(a)));
      out.push({ mesh: p.legs, m, mul: look.pants }, { mesh: p.shoe, m, mul: look.shoes });
    }
    out.push({ mesh: p.torso, m: base, mul: look.shirt });
    for (const [sx, a, r] of [[-.215, pose.armL || 0, -.1], [.215, pose.armR || 0, .1]]) {
      const m = T.mul(base, T.mul(T.T(sx, 1.38, 0), T.mul(T.Rx(a), T.Rz(r))));
      out.push({ mesh: p.arm, m, mul: look.shirt }, { mesh: p.hand, m, mul: look.skin });
    }
    out.push({ mesh: p.head, m: base, mul: look.skin });
    if (look.cap) out.push({ mesh: p.cap, m: base, mul: look.cap }); else out.push({ mesh: p.hair, m: base, mul: look.hair });
    if (look.bag) out.push({ mesh: p.bag, m: base });
  };
  M.drawCar = function (out, shadow, c, braking) {
    const m = G.M4.trs(c.x, c.y || 0, c.z, c.ry != null ? c.ry : c.h), k = M.cars[c.type];
    out.push({ mesh: k.paint, m, mul: c.mul }, { mesh: k.trim, m });
    if (braking) out.push({ mesh: k.brake, m });
    if (shadow) shadow.push({ mesh: k.paint, m });
  };
  const SKIN = ['#3b2219', '#5a3a28', '#7a4e34', '#a06a48', '#c8946a', '#e0b896', '#f0d0b0'];
  const SHIRT = ['#1d1f24', '#e6e6e6', '#b02a2a', '#2a4a8a', '#3a6a3a', '#8a7a5a', '#6a2a6a', '#d0a030', '#5a5a60', '#2aa0a0', '#d06a2a'];
  const PANTS = ['#1a2030', '#2a3a5a', '#3a3a3a', '#5a4a3a', '#1a1a1a', '#6a6a70', '#2a2a40'];
  const HAIR = ['#0e0b0a', '#1a1410', '#3a2414', '#6a4a2a', '#9a7a4a', '#c8c0b0'];
  M.randomLook = function (r) {
    return { skin: C(G.pick(r, SKIN)), shirt: C(G.pick(r, SHIRT)), pants: C(G.pick(r, PANTS)), hair: C(G.pick(r, HAIR)), shoes: C(G.pick(r, ['#e8e8e8', '#1a1a1a', '#8a6a4a', '#c03030'])),
      cap: r() < .25 ? C(G.pick(r, ['#1a1a1a', '#b02a2a', '#2a4a8a', '#e6e6e6'])) : null };
  };
  return M;
})();
