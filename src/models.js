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
      cab: [[-.55, .87, 1.06, 1.12], [-.45, .86, 1.06, 1.8], [.55, .86, 1.06, 1.84], [1.25, .85, 1.06, 1.15], [1.35, .86, 1.06, 1.1]], wheelZ: 1.7, wr: .39, bed: true },
    van: { L: 5.6, body: [[-2.8, .95, .52, 2.3, 9], [-2.75, 1.02, .5, 2.42, 10], [1.2, 1.02, .5, 2.45, 10], [1.75, 1.0, .5, 2.0, 8], [2.35, .98, .52, 1.35, 6], [2.75, .92, .55, 1.15, 5], [2.82, .82, .6, 1.0, 4]],
      cab: [[1.3, 1.035, 1.4, 1.45], [1.4, 1.035, 1.4, 2.2], [1.85, 1.02, 1.4, 2.05], [2.3, 1.0, 1.4, 1.5], [2.4, .99, 1.4, 1.42]], wheelZ: 1.85, wr: .4 }
  };
  function wheel(mb, x, y, z, r, w) {
    const tire = C('#141416'), rim = C('#5e6268');
    mb.xform(G.M4.mul(G.M4.T(x, y, z), G.M4.Rz(Math.PI / 2)), () => {
      mb.lathe([[0, -w / 2 - .005], [r * .72, -w / 2], [r * .93, -w / 2 + .02], [r, -w / 2 + .06], [r, w / 2 - .06], [r * .93, w / 2 - .02], [r * .72, w / 2], [0, w / 2 + .005]], tire, 16);
      const s = Math.sign(x) || 1;
      mb.m(MT.chrome, () => mb.lathe([[0, -s * (w / 2 + .012)], [r * .5, -s * (w / 2 + .01)], [r * .54, -s * (w / 2 - .01)]], rim, 12));
    });
  }
  function carMeshes(type, opt = {}) {
    const sh = SHAPES[type], paint = new MB(), trim = new MB(), brake = new MB(), n = 18;
    const glass = C('#151c24'), dark = C('#16171a');
    // body; police cars are black and white, the ambulance white
    const bodyCol = opt.police ? (i => Math.abs(sh.body[i][0]) < 1.15 ? WHITE : C('#0e0f12')) : () => WHITE;
    paint.m(MT.paint, () => paint.loft(sh.body.map(([z, hw, b, t, p]) => MB.ring('xy', 0, (b + t) / 2, z, hw, (t - b) / 2, n, p)), i => bodyCol(i)));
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
    const out = { L: sh.L, W: sh.body[3][1] * 2 };
    if (opt.police || opt.amb) {
      // light bar on the roof, push bar on police cars, red stripe on the ambulance
      const top = opt.amb ? sh.body[2][3] + .03 : rt + .05, lz = opt.amb ? .9 : (roof[0][0] + roof[2][0]) / 2;
      trim.rbox(0, top - .02, lz, 1.25, .08, .3, dark, .4);
      const lr = new MB(), lb = new MB();
      trim.box(-.31, top + .05, lz, .55, .09, .24, C('#7a0c0c'), .2); trim.box(.31, top + .05, lz, .55, .09, .24, opt.amb ? C('#7a0c0c') : C('#0c1a7a'), .2);
      lr.box(-.31, top + .05, lz, .57, .1, .26, C('#ff2a1a'), 1); lb.box(.31, top + .05, lz, .57, .1, .26, opt.amb ? C('#ff2a1a') : C('#2a5aff'), 1);
      out.lbR = G.R.mesh(lr); out.lbB = G.R.mesh(lb); out.lightY = top + .1; out.lightZ = lz;
      if (opt.police) { const fz = sh.body[sh.body.length - 1][0]; trim.bar([-.55, .45, fz + .12], [-.55, .95, fz + .12], .06, .06, dark); trim.bar([.55, .45, fz + .12], [.55, .95, fz + .12], .06, .06, dark); trim.bar([-.6, .9, fz + .12], [.6, .9, fz + .12], .06, .06, dark); trim.bar([-.6, .55, fz + .12], [.6, .55, fz + .12], .06, .06, dark); }
      if (opt.amb) for (const sx of [-1, 1]) { trim.box(sx * (sh.body[2][1] + .012), 1.05, -.3, .02, .22, 4.4, C('#c81a12')); trim.box(sx * (sh.body[2][1] + .012), 1.65, -.9, .02, .5, .5, C('#c81a12')); }
      out.fixed = true;
    }
    out.paint = G.R.mesh(paint); out.trim = G.R.mesh(trim); out.brake = G.R.mesh(brake);
    return out;
  }
  function person() {
    const thigh=new MB(),shin=new MB(),upper=new MB(),fore=new MB();
    thigh.m(MT.cloth,()=>thigh.limb(.445,.088,.074,WHITE));
    shin.m(MT.cloth,()=>shin.xform(G.M4.T(0,-.425,0),()=>shin.limb(.42,.073,.055,WHITE)));
    upper.m(MT.cloth,()=>upper.limb(.36,.064,.053,WHITE));
    fore.m(MT.cloth,()=>fore.xform(G.M4.T(0,-.34,0),()=>fore.limb(.28,.054,.042,WHITE)));
    const legs = new MB(), torso = new MB(), arm = new MB(), head = new MB(), hair = new MB(), shoe = new MB();
    legs.m(MT.cloth, () => legs.limb(.84, .085, .058, WHITE));
    shoe.rbox(0, -.9, .035, .12, .11, .28, WHITE, .45);
    shoe.rbox(0,-.91,.04,.129,.033,.29,C('#d4dae0'),.33);
    for(const z of [.062,.094,.126])shoe.box(0,-.802,z,.088,.012,.009,C('#ababab'));
    // torso: hips to shoulders, rounded sections
    const T = [[.83, .16, .1], [.9, .165, .105], [1.05, .155, .1], [1.22, .175, .11], [1.36, .2, .115], [1.42, .19, .1], [1.46, .07, .06], [1.5, .055, .05]];
    torso.m(MT.cloth, () => torso.loft(T.slice(0, 6).map(([y, w, d]) => MB.ring('xz', 0, 0, y, w, d, 16, 2.6)), WHITE));
    torso.m(MT.cloth,()=>{
      torso.lathe([[.082,1.405],[.104,1.45],[.088,1.48]],C('#acacac'),12);
      torso.rbox(0,.875,0,.347,.056,.23,C('#929292'),.3);
      torso.box(0,.94,.113,.009,.47,.009,C('#bdbdbd'));
      for(const side of [-1,1])torso.bar([side*.15,1.12,.064],[side*.071,1.01,.107],.009,.009,C('#939393'));
    });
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
    for(const side of [-1,1]){
      head.bar([side*.021,1.673,.109],[side*.066,1.671,.092],.006,.004,C('#302622'));
      head.sphere(side*.101,1.605,.015,.012,.02,.017,C('#ad7771'),5,3);
    }
    head.bar([-.03,1.564,.103],[.03,1.564,.103],.004,.004,C('#874747'));
    for(let i=0;i<13;i++){
      const a=i*2.4;
      hair.sphere(.086*Math.sin(a),1.713+.02*Math.sin(i*3),.086*Math.cos(a)-.014,.04,.046,.04,WHITE,6,4);
    }
    const hand = new MB(); hand.m(MT.skin, () => hand.sphere(0, -.66, .0, .045, .055, .04, WHITE, 8, 6));
    const bag = new MB();
    // Reinforced thermal pack, reflective chevrons, piping and strap buckles.
    const nylon=C('#141a23'), orange=C('#e74724'), tape=C('#fff5c4');
    bag.m(MT.cloth,()=>{
      bag.rbox(0,.96,-.29,.49,.51,.34,nylon,.2);
      bag.rbox(0,1,-.305,.46,.43,.34,orange,.2);
      bag.rbox(0,1.39,-.30,.5,.088,.365,C('#ec5a31'),.2);
      bag.rbox(0,1.025,-.48,.39,.225,.04,nylon,.23);
      for(const side of [-1,1]){
        const x=.18*side;
        bag.box(x,1.23,-.48,.031,.186,.027,nylon);
        bag.box(x,1.274,-.496,.044,.044,.018,C('#9ca1a8'));
        bag.box(x*.76,.99,-.12,.05,.45,.056,nylon);
        bag.box(.233*side,1.08,-.30,.018,.027,.3,tape,.35);
      }
    });
    for(let i=-1;i<=1;i++){
      const x=i*.074;
      for(const j of [-1,1])bag.bar([x-.026,1.14+j*.052,-.508],[x+.024,1.14,-.508],.014,.014,tape);
    }
    bag.box(0,1.357,-.48,.32,.017,.012,tape,.32);
    bag.box(0,.99,-.475,.39,.016,.015,tape,.4);
    const cap = new MB(); cap.m(MT.cloth, () => { cap.sphere(0, 1.67, -.005, .118, .07, .125, WHITE, 14, 6); cap.rbox(0, 1.665, .13, .2, .025, .13, WHITE, .5); });
    return { thigh:G.R.mesh(thigh),shin:G.R.mesh(shin),upper:G.R.mesh(upper),fore:G.R.mesh(fore),legs: G.R.mesh(legs), torso: G.R.mesh(torso), arm: G.R.mesh(arm), head: G.R.mesh(head), hair: G.R.mesh(hair), shoe: G.R.mesh(shoe), bag: G.R.mesh(bag), hand: G.R.mesh(hand), cap: G.R.mesh(cap) };
  }
  function scooter() {
    const b = new MB(), dark = C('#1c1e22'), body = C('#2e3238'), acc = C('#c9c9c9');
    b.m(MT.paint, () => b.rbox(0, .085, -.03, .2, .085, .86, body, .45));
    b.rbox(0, .168, -.03, .17, .012, .74, C('#1a1a1a'), .4);
    for (const z of [.47, -.52]) wheel(b, 0, .125, z, .125, .085);
    b.m(MT.paint, () => { b.rbox(0, .23, -.5, .13, .03, .32, dark, .5); b.rbox(0, .23, .48, .11, .025, .22, dark, .5); });
    b.sphere(0, .17, -.44, .045, .02, .01, C('#ff2a1a'), 8, 4, 1);
    for (const sx of [-1, 1]) b.box(sx * .104, .1, -.03, .008, .02, .6, C('#2ad0ff'), .9);
    for(const side of [-1,1]){
      b.bar([side*.057,.13,-.52],[side*.057,.18,-.29],.021,.025,body);
      b.bar([side*.05,.125,.47],[side*.05,.27,.422],.018,.019,acc);
      b.box(side*.055,.22,-.657,.043,.032,.014,C('#ff3521'),.95);
    }
    b.box(0,.224,-.659,.12,.02,.014,C('#ff2111'),.9);
    const stem = new MB(); stem.m(MT.paint, () => stem.cyl(0, 0, 0, .028, 1.0, 10, body));
    stem.m(MT.paint, () => stem.cyl(0, 0, 0, .042, .12, 10, dark));
    stem.wire([.027,.18,0],[.045,.88,.015],.13,C('#fe582f'),.009);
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
  /* weapons are built around the grip, pointing down +z, top toward +y */
  function weapons() {
    const dark = C('#17181b'), steel = C('#9a9ea4'), wood = C('#6e4426'), poly = C('#26272a'), W = {};
    const k = new MB();
    k.m(MT.cloth, () => k.rbox(0, -.016, -.05, .028, .032, .12, dark, .5));
    k.box(0, -.022, .02, .05, .044, .012, steel);
    k.m(MT.chrome, () => k.loft([[.025, .017], [.08, .018], [.16, .013], [.22, .002]].map(([z, hb]) => MB.ring('xy', 0, -.002, z, .0035, hb, 8, 2)), steel));
    W.knife = G.R.mesh(k);
    const p = new MB();
    p.m(MT.paint, () => p.rbox(0, .02, .03, .03, .038, .2, dark, .25));
    p.xform(G.M4.mul(G.M4.T(0, .03, -.035), G.M4.Rx(.28)), () => p.m(MT.cloth, () => p.rbox(0, -.12, 0, .028, .12, .045, poly, .35)));
    p.bar([0, .0, .03], [0, -.03, .06], .01, .01, dark); p.bar([0, -.03, .06], [0, -.015, .1], .01, .01, dark);
    p.m(MT.chrome, () => p.bar([0, .04, .13], [0, .04, .145], .012, .012, steel));
    p.box(0, .058, .11, .006, .008, .01, dark);
    W.pistol = G.R.mesh(p);
    const a = new MB();
    a.m(MT.paint, () => { a.rbox(0, .02, .0, .05, .07, .26, dark, .2); a.rbox(0, .03, .24, .055, .06, .22, poly, .3); });
    a.m(MT.chrome, () => { a.bar([0, .06, .35], [0, .06, .47], .016, .016, dark); a.bar([0, .06, .47], [0, .06, .51], .026, .026, dark); });
    a.box(0, .09, .02, .025, .02, .2, dark); a.box(0, .11, -.06, .03, .035, .035, dark); a.box(0, .1, .32, .012, .04, .012, dark);
    a.xform(G.M4.mul(G.M4.T(0, .02, .07), G.M4.Rx(-.15)), () => a.rbox(0, -.16, 0, .035, .16, .07, poly, .2));
    a.xform(G.M4.mul(G.M4.T(0, .02, -.06), G.M4.Rx(.28)), () => a.rbox(0, -.11, 0, .03, .11, .045, poly, .35));
    a.bar([0, .06, -.13], [0, .05, -.32], .03, .05, poly);
    W.ar = G.R.mesh(a);
    const s = new MB();
    s.m(MT.paint, () => s.rbox(0, .02, .02, .05, .075, .22, dark, .25));
    s.m(MT.chrome, () => { s.bar([0, .075, .13], [0, .075, .68], .024, .024, dark); s.bar([0, .04, .13], [0, .04, .6], .026, .026, dark); });
    s.m(MT.wood, () => { s.rbox(0, .015, .38, .055, .055, .2, wood, .4); s.bar([0, .06, -.08], [0, .0, -.46], .045, .11, wood); });
    s.xform(G.M4.mul(G.M4.T(0, .02, -.06), G.M4.Rx(.3)), () => s.m(MT.wood, () => s.rbox(0, -.1, 0, .032, .1, .05, wood, .35)));
    s.box(0, .095, .64, .008, .012, .008, steel);
    W.shotgun = G.R.mesh(s);
    const rev = new MB(), micro = new MB(), scout = new MB();
    rev.m(MT.chrome, () => {
      rev.bar([0,.05,-.02],[0,.05,.08],.045,.045,steel);
      rev.bar([0,.065,.08],[0,.065,.25],.02,.02,steel);
      rev.box(0,.067,.16,.027,.025,.16,dark);
    });
    rev.bar([0,.03,-.02],[0,-.12,-.064],.044,.054,wood);
    micro.m(MT.paint, () => micro.rbox(0,.015,.07,.064,.093,.31,dark,.18));
    micro.bar([0,.065,.2],[0,.065,.3],.017,.017,steel);
    micro.box(0,-.21,0,.04,.25,.058,poly);
    for(let i=0;i<6;i++) micro.box(0,.1,.025*i,.068,.017,.012,steel);
    scout.m(MT.wood, () => scout.bar([0,.012,-.4],[0,.04,.35],.08,.038,wood));
    scout.bar([0,.07,0],[0,.07,.86],.025,.016,dark);
    scout.box(0,.075,.06,.035,.07,.14,steel);
    scout.bar([0,.15,-.09],[0,.15,.26],.03,.045,dark);
    scout.bar([0,.15,.26],[0,.15,.264],.035,.035,C('#5497bf'));
    W.revolver = G.R.mesh(rev); W.smg = G.R.mesh(micro); W.scout = G.R.mesh(scout);
    return W;
  }
  /* repeated props, drawn instanced: origin at the base, facing +z */
  function props() {
    const P = {}, R = G.rng(55);
    const leaf = C('#2f5a22'), leaf2 = C('#3d6b28'), pineC = C('#22401a'), bark = C('#4a3424');
    const tree = (h, w, lc, n) => { const b = new MB();
      b.m(MT.bark, () => b.lathe([[.24, 0], [.17, .4], [.14, h * .55], [.08, h * .8]], bark, 8));
      for(let j=0;j<5;j++){
        const a=j*2.4,dx=Math.sin(a)*w,dz=Math.cos(a)*w;
        b.m(MT.bark,()=>b.bar([0,h*.34,0],[dx*.79,h*.66,dz*.79],.089,.026,bark));
        b.m(MT.leaf,()=>b.ico(dx*.88,h*(.63+.09*(j%3)),dz*.88,w*.44,G.jit(R,lc,.35),R,.84));
      }
      b.m(MT.leaf, () => { b.ico(0, h * .78, 0, w, lc, R, 1.05); for (let k = 0; k < n; k++) { const a = k / n * 6.283 + R(); b.ico(Math.cos(a) * w * .55, h * (.62 + R() * .25), Math.sin(a) * w * .55, w * (.55 + R() * .2), G.jit(R, lc, .3), R, .9); } });
      return G.R.mesh(b); };
    P.oak = tree(4.2, 1.7, leaf, 4); P.maple = tree(5.4, 1.4, leaf2, 3);
    const pn = new MB();
    pn.m(MT.bark, () => pn.lathe([[.22, 0], [.16, 1], [.1, 8.5], [.05, 10]], C('#5a3e2a'), 8));
    pn.m(MT.leaf, () => { for (let k = 0; k < 5; k++) { const a = k * 1.3; pn.ico(Math.cos(a) * .7, 7.6 + k * .45, Math.sin(a) * .7, 1.1 + R() * .3, G.jit(R, pineC, .25), R, .55); } });
    P.pine = G.R.mesh(pn);
    const bu = new MB(); bu.m(MT.leaf, () => { bu.ico(0, .45, 0, .6, leaf, R, .75); bu.ico(.35, .4, .1, .45, leaf2, R, .8); }); P.bush = G.R.mesh(bu);
    const lampMesh = dbl => { const b = new MB(), pole = C('#3a3d42');
      b.m(MT.chrome, () => { b.cyl(0, 0, 0, .1, 6.3, 10, pole); b.cyl(0, 0, 0, .17, .5, 10, pole); });
      for (const sg of dbl ? [1, -1] : [1]) { b.m(MT.chrome, () => { b.bar([0, 6.0, 0], [0, 6.25, sg * .7], .07, .07, pole); b.bar([0, 6.25, sg * .7], [0, 6.2, sg * 1.6], .07, .07, pole); });
        b.sphere(0, 6.15, sg * 1.75, .22, .09, .38, pole, 12, 6); b.sphere(0, 6.07, sg * 1.75, .16, .03, .3, C('#ffd9a0'), 10, 4, 1); }
      return G.R.mesh(b); };
    P.lamp = lampMesh(false); P.lamp2 = lampMesh(true);
    const tp = tr => { const b = new MB(), wd = C('#5a4632');
      b.m(MT.bark, () => b.lathe([[.15, 0], [.13, 9.4]], wd, 8));
      b.m(MT.wood, () => b.box(0, 8.3, 0, 2.3, .12, .12, wd));
      for (const x of [-1, 0, 1]) b.cyl(x * 1.0, 8.42, 0, .04, .12, 6, C('#7a8a7a'));
      if (tr) b.m(MT.metal, () => b.cyl(0, 6.9, .32, .24, .8, 10, C('#7a7e84')));
      return G.R.mesh(b); };
    P.tpole = tp(false); P.tpoleT = tp(true);
    const hy = new MB(); hy.m(MT.paint, () => { hy.lathe([[.16, 0], [.13, .06], [.12, .5], [.14, .52], [.1, .62], [.02, .68]], C('#b0302a'), 10); hy.cyl(0, .38, 0, .04, .34, 6, C('#b0302a'), 'x'); }); P.hydrant = G.R.mesh(hy);
    const bin = new MB(); bin.m(MT.paint, () => { bin.rbox(0, 0, 0, .66, 1.0, .7, WHITE, .15); bin.rbox(0, .98, 0, .72, .07, .76, C('#202224'), .3); }); P.bin = G.R.mesh(bin);
    const win = lit => { const b = new MB(), tr = C('#ecebe4'), sh = C('#2a3030');
      b.m(MT.glass, () => b.box(0, 0, .02, 1.4, 1.2, .06, C('#24303a'), lit ? 2 : 0));
      b.box(0, -.08, .03, 1.6, .08, .16, tr); b.box(0, 1.2, .03, 1.6, .08, .12, tr);
      b.box(0, 0, .03, .05, 1.2, .1, tr); b.box(0, .58, .03, 1.4, .05, .1, tr);
      for (const k of [-1, 1]) { b.box(k * .74, 0, .03, .07, 1.24, .12, tr); b.m(MT.wood, () => b.box(k * 1.04, -.05, .03, .44, 1.3, .06, sh)); }
      return G.R.mesh(b); };
    P.win = win(false); P.winL = win(true);
    const aw = lit => { const b = new MB(); b.m(MT.glass, () => b.box(0, 0, .02, 1.3, 1.35, .06, C('#202a33'), lit ? 2 : 0)); b.m(MT.concrete, () => { b.box(0, -.12, .05, 1.5, .1, .16, C('#9a958c')); b.box(0, 1.37, .04, 1.5, .12, .1, C('#9a958c')); }); return G.R.mesh(b); };
    P.awin = aw(false); P.awinL = aw(true);
    return P;
  }
  /* traffic signal head, lenses facing +z; lit bulbs are drawn on top */
  function signal() {
    const b = new MB(), body = C('#1a1b1d');
    b.m(MT.paint, () => b.rbox(0, 0, 0, .34, 1.0, .26, body, .2));
    b.box(0, -.03, -.14, .46, 1.06, .02, C('#c8a020'));
    for (let k = 0; k < 3; k++) { const y = .82 - k * .32; b.sphere(0, y, .13, .11, .11, .02, C('#141414'), 10, 5); b.box(0, y + .12, .2, .26, .02, .14, body); }
    const bulb = col => { const m = new MB(); m.sphere(0, 0, 0, .11, .11, .03, C(col), 10, 5, 1); return G.R.mesh(m); };
    return { head: G.R.mesh(b), red: bulb('#ff2a1a'), yellow: bulb('#ffb31a'), green: bulb('#2aff7a') };
  }
  function fxMeshes() {
    const F = {}, t = new MB(); t.box(0, -.012, .5, .025, .025, 1, WHITE, 0, 0, true); F.tracer = G.R.mesh(t);
    const fl = new MB();
    for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3, cx = Math.cos(a), sy = Math.sin(a);
      fl.quad([-cx * .1, -sy * .1, 0], [cx * .1, sy * .1, 0], [cx * .025, sy * .025, .38], [-cx * .025, -sy * .025, .38], [0, 0, 1], C('#ffcf7a')); }
    F.flash = G.R.mesh(fl);
    const g = new MB();
    for (let i = 0; i < 16; i++) { const a0 = i / 16 * 6.2832, a1 = (i + 1) / 16 * 6.2832; g.v([0, 0, 0], [0, 0, 1], [1, 1, 1], 0); g.v([Math.cos(a0), Math.sin(a0), 0], [0, 0, 1], [0, 0, 0], 0); g.v([Math.cos(a1), Math.sin(a1), 0], [0, 0, 1], [0, 0, 0], 0); }
    F.glow = G.R.mesh(g);
    const sp = new MB(); sp.box(0, -.02, 0, .04, .04, .04, WHITE, 0, 0, true); F.spark = G.R.mesh(sp);
    return F;
  }
  M.init = function () {
    M.cars = {}; for (const t of ['sedan', 'suv', 'pickup', 'hatch', 'van']) M.cars[t] = carMeshes(t);
    M.cars.police = carMeshes('sedan', { police: true }); M.cars.amb = carMeshes('van', { amb: true });
    M.person = person(); M.scooter = scooter(); M.dog = dog(); M.beam = beam(); M.ring = ring();
    M.weapons = weapons(); M.props = props(); M.signal = signal(); M.fx = fxMeshes();
  };
  /* push one person into the draw list. pose: {legL, legR, armL, armR, lean, roll, down} */
  M.drawPerson = function (out, x, y, z, h, look, pose) {
    const T = G.M4, p = M.person;
    const bend=(m,offset,angle)=>T.mul(m,T.mul(T.T(0,-offset,0),T.mul(T.Rx(angle),T.T(0,offset,0))));
    let base = T.trs(x, y, z, h);
    if (pose.down) base = T.mul(base, T.mul(T.T(0, .2, 0), T.Rx(-Math.PI / 2 * pose.down)));
    if (pose.roll) base = T.mul(base, T.Rz(pose.roll));
    if (pose.lean) base = T.mul(base, T.mul(T.T(0, .85, 0), T.mul(T.Rx(pose.lean), T.T(0, -.85, 0))));
    for (const [sx, a] of [[-.09, pose.legL || 0], [.09, pose.legR || 0]]) {
      const hip=sx<0?pose.hipL:pose.hipR;
      const m = T.mul(base,T.mul(T.T(sx,.88,0),hip?T.mul(T.Rz(hip),T.Rx(a)):T.Rx(a)));
      const knee=sx<0?pose.kneeL:pose.kneeR;
      if(knee){
        const lower=bend(m,.43,knee);
        out.push({mesh:p.thigh,m,mul:look.pants},{mesh:p.shin,m:lower,mul:look.pants},{mesh:p.shoe,m:lower,mul:look.shoes});
      } else out.push({ mesh: p.legs, m, mul: look.pants }, { mesh: p.shoe, m, mul: look.shoes });
    }
    if(pose.twist) base=T.mul(base,T.Ry(pose.twist));
    out.push({ mesh: p.torso, m: base, mul: look.shirt });
    let armR = null;
    for (const [sx, a, r] of [[-.215, pose.armL || 0, pose.armLz != null ? pose.armLz : -.1], [.215, pose.armR || 0, pose.armRz != null ? pose.armRz : .1]]) {
      const m = T.mul(base, T.mul(T.T(sx, 1.38, 0), T.mul(T.Rx(a), T.Rz(r))));
      const elbow=sx<0?pose.elbowL:pose.elbowR;
      armR=elbow?bend(m,.35,elbow):m;
      if(elbow) out.push({mesh:p.upper,m,mul:look.shirt},{mesh:p.fore,m:armR,mul:look.shirt});
      else out.push({mesh:p.arm,m,mul:look.shirt});
      out.push({mesh:p.hand,m:armR,mul:look.skin});
    }
    if (pose.weapon && M.weapons[pose.weapon]) out.push({ mesh: M.weapons[pose.weapon], m: T.mul(armR, T.mul(T.T(0, -.67, .01), T.Rx(Math.PI / 2 + (pose.wrist || 0)))) });
    out.push({ mesh: p.head, m: base, mul: look.skin });
    if (look.cap) out.push({ mesh: p.cap, m: base, mul: look.cap }); else out.push({ mesh: p.hair, m: base, mul: look.hair });
    if (look.bag) out.push({ mesh: p.bag, m: base });
  };
  M.drawCar = function (out, shadow, c, braking) {
    const m = G.M4.trs(c.x, c.y || 0, c.z, c.ry != null ? c.ry : c.h), k = M.cars[c.type];
    out.push({ mesh: k.paint, m, mul: k.fixed ? WHITE : c.mul }, { mesh: k.trim, m });
    if (braking) out.push({ mesh: k.brake, m });
    if (k.lbR && c.lights) { const ph = (G.clockMs / 110 | 0) % 3, f = G.flashK || 1; out.push({ mesh: k.lbR, m, emi: (ph === 0 ? 3 : .15) * f }, { mesh: k.lbB, m, emi: (ph === 1 ? 3 : .15) * f }); }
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
