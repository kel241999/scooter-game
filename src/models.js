/* models: meshes for cars, people, the scooter, dogs and the target beam.
   Paint parts are built white and tinted per draw, so one mesh serves every colour. */
G.models = (function () {
  const C = G.col, M = {};
  const WHITE = [1, 1, 1];
  function carMeshes(type) {
    const paint = new G.MB(), trim = new G.MB(), brake = new G.MB(), R = G.rng(7);
    const L = { sedan: 4.5, suv: 4.8, pickup: 5.3, hatch: 4.0 }[type], Wd = { sedan: 1.82, suv: 1.95, pickup: 1.98, hatch: 1.75 }[type];
    const bodyH = type === 'suv' || type === 'pickup' ? .85 : .66, base = type === 'suv' || type === 'pickup' ? .42 : .32;
    paint.box(0, base, 0, Wd, bodyH, L, WHITE, 0, 0, true);
    paint.box(0, base + bodyH - .05, L / 2 - .5, Wd - .05, .08, .9, WHITE.map(v => v * .95));
    const glass = C('#1a2128'), dark = C('#141518'), chrome = C('#b8bcc0');
    let cabL, cabZ, cabH = type === 'suv' ? .82 : .6;
    if (type === 'sedan') { cabL = 2.3; cabZ = -.25; } else if (type === 'hatch') { cabL = 2.3; cabZ = -.45; }
    else if (type === 'suv') { cabL = 3.0; cabZ = -.55; } else { cabL = 1.9; cabZ = .55; }
    const cy = base + bodyH;
    trim.box(0, cy, cabZ, Wd - .14, cabH, cabL, glass);
    paint.box(0, cy + cabH, cabZ, Wd - .12, .07, cabL - .3, WHITE);
    for (const sx of [-1, 1]) paint.box(sx * (Wd / 2 - .09), cy, cabZ, .06, cabH, .14, WHITE);
    if (type === 'pickup') { paint.box(0, cy, -1.4, Wd, .35, .1, WHITE); trim.box(0, cy - .2, -1.35, Wd - .3, .05, 2.2, dark); }
    // wheels
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      trim.cyl(sx * (Wd / 2 - .12), .34, sz * (L / 2 - .85), .34, .26, 10, dark, 'x');
      trim.cyl(sx * (Wd / 2 - .02), .34, sz * (L / 2 - .85), .18, .04, 8, chrome, 'x');
    }
    trim.box(0, base - .05, L / 2 + .02, Wd + .02, .22, .12, dark); trim.box(0, base - .05, -L / 2 - .02, Wd + .02, .22, .12, dark);
    for (const sx of [-1, 1]) {
      trim.box(sx * (Wd / 2 - .3), base + bodyH - .3, L / 2 + .02, .42, .16, .06, C('#fff8e0'), 1);
      trim.box(sx * (Wd / 2 - .25), base + bodyH - .3, -L / 2 - .02, .38, .16, .06, C('#c81a12'), .35);
      brake.box(sx * (Wd / 2 - .25), base + bodyH - .3, -L / 2 - .05, .4, .18, .04, C('#ff2a1a'), 1);
    }
    trim.box(0, .02, 0, Wd - .2, .01, L - .4, C('#000000'));
    return { paint: G.R.mesh(paint), trim: G.R.mesh(trim), brake: G.R.mesh(brake), L, W: Wd };
  }
  function person() {
    // parts are built around their pivots: hips for legs, shoulders for arms
    const legs = new G.MB(), torso = new G.MB(), arm = new G.MB(), head = new G.MB(), hair = new G.MB(), shoe = new G.MB();
    legs.box(0, -.86, 0, .17, .86, .2, WHITE, 0, 0, true);
    shoe.box(0, -.9, .04, .19, .1, .3, C('#e8e8e8'), 0, 0, true);
    torso.box(0, .88, 0, .46, .6, .26, WHITE, 0, 0, true);
    torso.box(0, 1.44, 0, .12, .08, .12, WHITE);
    arm.box(0, -.62, 0, .12, .62, .14, WHITE, 0, 0, true);
    head.box(0, 1.5, .01, .23, .26, .24, WHITE, 0, 0, true);
    head.box(0, 1.6, .126, .14, .03, .01, C('#0c0c0c'));
    hair.box(0, 1.73, -.01, .25, .07, .26, WHITE, 0, 0, true);
    hair.box(0, 1.55, -.12, .25, .2, .04, WHITE);
    const bag = new G.MB(); bag.box(0, 1.0, -.3, .44, .48, .34, C('#c8331f'), 0, 0, true); bag.box(0, 1.18, -.475, .3, .14, .01, C('#f2f2f2'), .3);
    return { legs: G.R.mesh(legs), torso: G.R.mesh(torso), arm: G.R.mesh(arm), head: G.R.mesh(head), hair: G.R.mesh(hair), shoe: G.R.mesh(shoe), bag: G.R.mesh(bag) };
  }
  function scooter() {
    const b = new G.MB(), dark = C('#1e2024'), body = C('#3a3f46'), acc = C('#c9c9c9'), tire = C('#111111');
    b.box(0, .1, -.02, .2, .07, .82, body, 0, 0, true);
    b.box(0, .17, -.02, .17, .01, .74, C('#262626'));
    b.cyl(0, .11, .46, .11, .11, 12, tire, 'x'); b.cyl(0, .11, -.5, .11, .11, 12, tire, 'x');
    b.cyl(0, .11, .46, .06, .12, 8, acc, 'x'); b.cyl(0, .11, -.5, .06, .12, 8, acc, 'x');
    b.box(0, .2, -.52, .14, .03, .3, dark);
    // stem raked toward the rider
    const stem = new G.MB(); stem.box(0, 0, 0, .05, 1.0, .05, body, 0, 0, true);
    const bar = new G.MB(); bar.box(0, 0, 0, .52, .04, .04, dark, 0, 0, true);
    bar.box(-.24, -.01, 0, .08, .06, .06, C('#202020')); bar.box(.24, -.01, 0, .08, .06, .06, C('#202020'));
    bar.box(0, -.08, .03, .1, .08, .05, C('#fffbe8'), 1);
    b.box(0, .14, -.42, .1, .05, .02, C('#ff2a1a'), 1);
    b.box(.11, .08, 0, .01, .02, .6, C('#2ad0ff'), .9); b.box(-.11, .08, 0, .01, .02, .6, C('#2ad0ff'), .9);
    return { base: G.R.mesh(b), stem: G.R.mesh(stem), bar: G.R.mesh(bar) };
  }
  function dog() {
    const d = new G.MB();
    d.box(0, .32, 0, .26, .26, .62, WHITE, 0, 0, true);
    d.box(0, .48, .38, .2, .2, .24, WHITE, 0, 0, true); d.box(0, .48, .53, .1, .1, .1, C('#202020'));
    for (const sx of [-.09, .09]) for (const sz of [-.22, .22]) d.box(sx, 0, sz, .07, .33, .07, WHITE, 0, 0, true);
    d.box(0, .5, -.34, .05, .05, .22, WHITE);
    return G.R.mesh(d);
  }
  function beam() {
    const b = new G.MB();
    for (let i = 0; i < 16; i++) {
      const a0 = i / 16 * Math.PI * 2, a1 = (i + 1) / 16 * Math.PI * 2, r = 1.1;
      b.quad([Math.cos(a0) * r, 0, Math.sin(a0) * r], [Math.cos(a1) * r, 0, Math.sin(a1) * r], [Math.cos(a1) * r * .7, 30, Math.sin(a1) * r * .7], [Math.cos(a0) * r * .7, 30, Math.sin(a0) * r * .7], [0, 1, 0], WHITE);
    }
    return G.R.mesh(b);
  }
  function ring() {
    const b = new G.MB();
    for (let i = 0; i < 24; i++) {
      const a0 = i / 24 * Math.PI * 2, a1 = (i + 1) / 24 * Math.PI * 2, r0 = 2.6, r1 = 3.0;
      b.quad([Math.cos(a0) * r0, .2, Math.sin(a0) * r0], [Math.cos(a1) * r0, .2, Math.sin(a1) * r0], [Math.cos(a1) * r1, .2, Math.sin(a1) * r1], [Math.cos(a0) * r1, .2, Math.sin(a0) * r1], [0, 1, 0], WHITE);
    }
    return G.R.mesh(b);
  }
  function blob() { const b = new G.MB(); b.disc(0, .03, 0, 1, 12, [0, 0, 0]); return G.R.mesh(b); }
  M.init = function () {
    M.cars = {}; for (const t of ['sedan', 'suv', 'pickup', 'hatch']) M.cars[t] = carMeshes(t);
    M.person = person(); M.scooter = scooter(); M.dog = dog(); M.beam = beam(); M.ring = ring(); M.blob = blob();
  };
  /* push one person into the draw list. pose: {walk, armL, armR, legL, legR, lean, down} */
  M.drawPerson = function (out, x, y, z, h, look, pose) {
    const T = G.M4;
    let base = T.trs(x, y, z, h);
    if (pose.down) base = T.mul(base, T.mul(T.T(0, .2, 0), T.Rx(-Math.PI / 2 * pose.down)));
    if (pose.roll) base = T.mul(base, T.Rz(pose.roll));
    if (pose.lean) base = T.mul(base, T.Rx(pose.lean));
    const p = M.person;
    for (const [sx, a] of [[-.1, pose.legL || 0], [.1, pose.legR || 0]]) {
      const m = T.mul(base, T.mul(T.T(sx, .88, 0), T.Rx(a)));
      out.push({ mesh: p.legs, m, mul: look.pants }, { mesh: p.shoe, m, mul: look.shoes });
    }
    out.push({ mesh: p.torso, m: base, mul: look.shirt });
    for (const [sx, a, r] of [[-.3, pose.armL || 0, -.08], [.3, pose.armR || 0, .08]]) out.push({ mesh: p.arm, m: T.mul(base, T.mul(T.T(sx, 1.42, 0), T.mul(T.Rx(a), T.Rz(r)))), mul: look.shirt });
    out.push({ mesh: p.head, m: base, mul: look.skin }, { mesh: p.hair, m: base, mul: look.hair });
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
    return { skin: C(G.pick(r, SKIN)), shirt: C(G.pick(r, SHIRT)), pants: C(G.pick(r, PANTS)), hair: C(G.pick(r, HAIR)), shoes: C(G.pick(r, ['#e8e8e8', '#1a1a1a', '#8a6a4a', '#c03030'])) };
  };
  return M;
})();
