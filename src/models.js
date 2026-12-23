/* models: smooth meshes for cars, people, the scooter, dogs and the target beam.
   Paint parts are built white and tinted per draw, so one mesh serves every colour. */
G.models = (function () {
  const C = G.col, M = {}, MT = G.MAT, MB = G.MB;
  const WHITE = [1, 1, 1];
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
    const blk = C('#101113'), gun = C('#1b1d20'), steel = C('#8d9197'), wood = C('#6b3f22'), poly = C('#161719'), W = {}, R = G.M4;
    const grip = (b, z, a, w, h, d, c) => b.xform(R.mul(R.T(0, .012, z), R.Rx(a)), () => { b.m(MT.plastic, () => b.bbox(0, -h, 0, w, h, d, c, .007)); b.m(MT.rubber, () => { for (let i = 0; i < 5; i++) b.box(0, -h + .018 + i * .016, d / 2, w * .8, .005, .0016, blk, 0, 0, true); }); });
    const guard = (b, z0, z1, y) => b.m(MT.gloss, () => b.tube([[0, .012, z0], [0, y, z0 + .008], [0, y - .002, (z0 + z1) / 2], [0, y + .004, z1 - .006], [0, .012, z1]], .0032, blk, 5));
    const k = new MB();
    k.m(MT.rubber, () => { k.loft([[-.112, .008, .012], [-.10, .011, .016], [-.05, .0105, .0145], [-.01, .0115, .016], [.012, .010, .015]].map(([z, w, h]) => MB.ring('xy', 0, 0, z, w, h, 10, 2.6)), blk); });
    k.m(MT.steel, () => { k.bbox(0, -.021, .018, .011, .042, .008, steel, .002); k.loft([[.022, .0022, .0155], [.10, .0022, .0165], [.145, .0018, .0125], [.176, .0008, .003]].map(([z, w, h]) => MB.ring('xy', 0, z > .12 ? .002 : 0, z, w, h, 8, 2)), C('#b9bdc2')); });
    W.knife = G.R.mesh(k);
    const p = new MB();
    p.m(MT.steel, () => { p.bbox(0, .034, .046, .026, .032, .188, gun, .004); p.rod([0, .050, .138], [0, .050, .146], .0066, C('#050505'), 10, .0066, 0, true); p.box(0, .040, .046, .0274, .012, .036, C('#2b2e32')); }); p.m(MT.plastic, () => { p.bbox(0, .008, .052, .024, .027, .164, poly, .004); });
    p.m(MT.gloss, () => { for (let i = 0; i < 6; i++) p.box(0, .038, -.036 + i * .0058, .0276, .022, .0022, blk); p.box(0, .066, .130, .004, .007, .006, C('#e8e8e8')); p.box(0, .066, -.034, .018, .008, .008, blk); p.xform(R.mul(R.T(0, .004, .032), R.Rx(.18)), () => p.box(0, -.022, 0, .006, .024, .005, blk, 0, 0, true)); });
    grip(p, -.020, .26, .027, .105, .046, poly); guard(p, .008, .066, -.026); W.pistol = G.R.mesh(p);
    const a = new MB();
    a.m(MT.steel, () => { a.bbox(0, .020, .030, .038, .050, .205, gun, .006); a.bbox(0, .060, .030, .034, .022, .205, gun, .005); a.rod([0, .058, .13], [0, .058, .455], .0085, gun, 10); a.rod([0, .058, .445], [0, .058, .505], .0125, blk, 10, .0125, 0, true); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) a.box(s * .0125, .054, .458 + i * .014, .002, .008, .007, C('#000')); });
    a.m(MT.plastic, () => { a.bbox(0, .034, .235, .044, .048, .205, poly, .008); a.bbox(0, .010, -.205, .032, .074, .115, poly, .010); a.rod([0, .045, -.075], [0, .045, -.17], .0135, gun, 12); }); a.m(MT.gloss, () => { for (let i = 0; i < 18; i++) a.box(0, .081, -.055 + i * .0158, .021, .006, .008, blk); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) a.box(s * .0222, .050, .155 + i * .036, .001, .010, .020, C('#000')); a.bbox(0, .088, .012, .030, .036, .060, blk, .006); a.bbox(0, .087, .315, .008, .034, .010, blk, .002); });
    a.m(MT.lens, () => { a.quad([-.010, .092, .0423], [.010, .092, .0423], [.010, .114, .0423], [-.010, .114, .0423], [0, 0, 1], C('#7a2030')); }); a.xform(R.mul(R.T(0, .022, .082), R.Rx(-.10)), () => a.m(MT.gloss, () => { a.bbox(0, -.165, .006, .023, .165, .058, gun, .005); }));
    grip(a, -.030, .34, .030, .098, .042, poly); guard(a, .006, .056, -.018); W.ar = G.R.mesh(a);
    const s = new MB();
    s.m(MT.steel, () => { s.bbox(0, .018, .022, .040, .062, .215, gun, .008); s.rod([0, .066, .12], [0, .066, .690], .0122, gun, 14, .0122, 0, true); s.rod([0, .040, .12], [0, .040, .575], .0118, gun, 12, .0118, 0, true); s.box(0, .050, .555, .012, .018, .014, gun); }); s.m(MT.gloss, () => { s.sphere(0, .080, .680, .003, .003, .003, C('#e8c060'), 6, 4); s.box(.0205, .040, .03, .001, .020, .070, blk); });
    s.m(MT.wood, () => { s.loft([MB.ring('xy', 0, .046, .30, .021, .023, 12, 3), MB.ring('xy', 0, .044, .32, .026, .028, 12, 3), MB.ring('xy', 0, .044, .45, .026, .028, 12, 3), MB.ring('xy', 0, .046, .47, .021, .023, 12, 3)], wood); s.loft([MB.ring('xy', 0, .040, -.080, .019, .027, 12, 3), MB.ring('xy', 0, .018, -.150, .017, .024, 12, 3), MB.ring('xy', 0, -.002, -.230, .019, .040, 12, 3), MB.ring('xy', 0, -.016, -.385, .021, .060, 12, 3)], wood); }); s.m(MT.rubber, () => s.loft([MB.ring('xy', 0, -.016, -.385, .021, .060, 12, 3), MB.ring('xy', 0, -.017, -.405, .020, .058, 12, 3)], blk));
    s.m(MT.gloss, () => { for (let i = 0; i < 7; i++) s.box(0, .0165, .325 + i * .019, .0530, .055, .004, C('#4a2a16'), 0, 0, true); }); grip(s, -.055, .62, .026, .070, .034, wood); guard(s, -.006, .056, -.020); W.shotgun = G.R.mesh(s);
    // revolver: long nickel barrel, wooden grip
    const nick = C('#8f949a'), v = new MB();
    v.m(MT.steel, () => { v.bbox(0, .010, .022, .024, .060, .082, nick, .006); v.rod([0, .054, .050], [0, .054, .196], .0098, nick, 14, .0098, 0, true); v.rod([0, .054, .190], [0, .054, .1975], .0062, C('#050505'), 10, .0062, 0, true); v.bbox(0, .061, .124, .0072, .0095, .140, nick, .002); v.bbox(0, .036, .112, .012, .012, .092, nick, .004);
      v.xform(R.mul(R.T(0, .034, .030), R.Rx(Math.PI / 2)), () => v.lathe([[0, -.021], [.0185, -.021], [.0195, -.018], [.0195, .016], [.0175, .021], [0, .021]], nick, 18)); for (let i = 0; i < 6; i++) { const q = i / 6 * 6.283 + .5; v.rod([Math.cos(q) * .0193, .034 + Math.sin(q) * .0193, .036], [Math.cos(q) * .0185, .034 + Math.sin(q) * .0185, .052], .0034, C('#3a3d42'), 6, .0034); } });
    v.m(MT.gloss, () => { v.xform(R.mul(R.T(0, .058, -.020), R.Rx(-.55)), () => v.bbox(0, 0, 0, .008, .022, .010, gun, .002)); v.box(0, .070, .186, .004, .009, .012, C('#c02a1a')); v.xform(R.mul(R.T(0, .002, .036), R.Rx(.25)), () => v.box(0, -.020, 0, .006, .022, .005, gun, 0, 0, true)); });
    v.m(MT.wood, () => v.loft([MB.ring('xz', 0, -.014, .012, .0125, .019, 12, 3), MB.ring('xz', 0, -.021, -.020, .0140, .020, 12, 3), MB.ring('xz', 0, -.034, -.058, .0145, .021, 12, 3), MB.ring('xz', 0, -.042, -.094, .0165, .026, 12, 3), MB.ring('xz', 0, -.043, -.104, .0140, .022, 12, 3)], wood)); guard(v, .012, .060, -.026); W.revolver = G.R.mesh(v);
    // micro SMG: square receiver, magazine through the grip
    const u = new MB();
    u.m(MT.steel, () => { u.bbox(0, .012, .040, .042, .060, .270, gun, .006); u.rod([0, .046, .172], [0, .046, .222], .0085, blk, 12, .0085, 0, true); u.rod([0, .046, .168], [0, .046, .182], .0145, gun, 14, .0145, 0, true); u.tube([[.017, .062, -.090], [.017, .078, -.092], [.017, .082, .060], [-.017, .082, .060], [-.017, .078, -.092], [-.017, .062, -.090]], .0030, C('#2a2c30'), 6); });
    u.m(MT.gloss, () => { u.bbox(0, .072, .070, .020, .012, .018, blk, .004); for (const q of [-1, 1]) for (let i = 0; i < 6; i++) u.box(q * .0214, .030, .075 + i * .012, .001, .024, .005, C('#000')); u.box(0, .078, .164, .010, .012, .005, blk); u.box(0, .078, -.080, .018, .012, .005, blk); u.bbox(0, -.196, -.012, .021, .110, .032, gun, .004); });
    grip(u, -.012, .06, .030, .112, .046, poly); guard(u, .016, .078, -.026); W.smg = G.R.mesh(u);
    // Scout: bolt-action rifle with a scope
    const q = new MB(), tan = C('#4a4636');
    q.m(MT.steel, () => { q.rod([0, .040, -.080], [0, .040, .190], .0165, gun, 16, .0155, 0, true); q.rod([0, .040, .185], [0, .040, .800], .0118, gun, 14, .0080, 0, true); q.rod([0, .040, .770], [0, .040, .815], .0110, blk, 12, .0110, 0, true); q.rod([.012, .040, -.055], [.052, .018, -.062], .0050, gun, 8); q.sphere(.056, .014, -.063, .0105, .0105, .0105, blk, 10, 8); });
    q.m(MT.plastic, () => { q.loft([MB.ring('xy', 0, .018, .430, .015, .017, 14, 3), MB.ring('xy', 0, .014, .400, .021, .024, 14, 3), MB.ring('xy', 0, .010, .200, .023, .028, 14, 3), MB.ring('xy', 0, .010, .050, .023, .032, 14, 3), MB.ring('xy', 0, .012, -.070, .021, .029, 14, 3), MB.ring('xy', 0, .000, -.130, .017, .028, 14, 3), MB.ring('xy', 0, -.008, -.210, .019, .046, 14, 3), MB.ring('xy', 0, -.020, -.370, .021, .060, 14, 3)], tan); q.bbox(0, .040, -.260, .032, .024, .130, tan, .008); q.bbox(0, -.045, .072, .024, .044, .070, blk, .005); });
    q.m(MT.rubber, () => q.loft([MB.ring('xy', 0, -.020, -.370, .021, .060, 12, 3), MB.ring('xy', 0, -.021, -.392, .020, .058, 12, 3)], blk));
    q.m(MT.gloss, () => { q.xform(R.mul(R.T(0, .094, 0), R.Rx(Math.PI / 2)), () => q.lathe([[.0150, -.120], [.0185, -.118], [.0185, -.080], [.0130, -.068], [.0130, .060], [.0175, .082], [.0235, .110], [.0235, .165], [.0195, .166]], blk, 18)); for (const z of [-.040, .045]) q.bbox(0, .055, z, .022, .032, .018, gun, .004); q.rod([0, .094, 0], [0, .116, 0], .0085, blk, 10, .0085, 0, true); q.rod([0, .094, 0], [.021, .094, 0], .0085, blk, 10, .0085, 0, true); });
    q.m(MT.lens, () => { for (const [z, r, n] of [[.160, .0205, 1], [-.1185, .0150, -1]]) q.xform(R.mul(R.T(0, .094, z), R.Rx(n * Math.PI / 2)), () => q.cyl(0, 0, 0, r, .001, 16, C('#1c2f4a'))); });
    grip(q, -.045, .72, .028, .060, .036, tan); guard(q, .000, .052, -.024); W.scout = G.R.mesh(q);
    // the big sniper rifle: long barrel with a muzzle brake, box magazine, folded bipod, heavy scope
    const bg = new MB(), sand = C('#7d7054'), dkk = C('#17181a');
    bg.m(MT.steel, () => { bg.bbox(0, .010, .085, .044, .072, .42, gun, .008); bg.bbox(0, .080, .085, .026, .012, .40, dkk, .003); bg.rod([0, .052, .29], [0, .052, 1.03], .0140, gun, 16, .0108, 0, true); bg.rod([.022, .050, .02], [.064, .040, .012], .0055, gun, 8); bg.sphere(.068, .039, .012, .010, .010, .010, blk, 10, 8); });
    bg.m(MT.gloss, () => { bg.bbox(0, .035, 1.065, .042, .034, .095, dkk, .006); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) bg.box(s * .0212, .042, 1.036 + i * .028, .0016, .020, .013, C('#000')); bg.rod([0, .052, 1.108], [0, .052, 1.114], .0085, C('#000'), 12, .0085, 0, true); for (let i = 0; i < 16; i++) bg.box(0, .0925, -.095 + i * .024, .021, .005, .012, blk); bg.bbox(0, -.108, .150, .030, .122, .088, dkk, .005); for (let i = 0; i < 3; i++) bg.box(0, -.09 + i * .03, .150, .0315, .004, .080, blk); });
    bg.m(MT.plastic, () => { bg.bbox(0, .018, .425, .050, .060, .27, sand, .013); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) bg.box(s * .0252, .040, .33 + i * .045, .0012, .013, .026, C('#0c0c0c')); bg.bbox(0, .010, -.20, .038, .062, .19, sand, .012); bg.bbox(0, -.040, -.315, .036, .116, .19, sand, .014); bg.bbox(0, .066, -.265, .032, .026, .17, sand, .010); }); bg.m(MT.rubber, () => bg.bbox(0, -.044, -.421, .036, .124, .026, blk, .009));
    bg.m(MT.steel, () => { for (const s of [-1, 1]) { bg.rod([s * .020, .012, .545], [s * .034, -.004, .835], .0068, dkk, 8); bg.rod([s * .034, -.004, .830], [s * .036, -.006, .862], .0098, blk, 8, .0098, 0, true); } bg.bbox(0, .004, .545, .052, .020, .030, dkk, .005); });
    bg.m(MT.gloss, () => { bg.xform(R.mul(R.T(0, .146, 0), R.Rx(Math.PI / 2)), () => bg.lathe([[.0185, -.165], [.0235, -.162], [.0240, -.110], [.0165, -.092], [.0165, .080], [.0225, .108], [.0315, .145], [.0320, .235], [.0275, .237]], blk, 22)); for (const z of [-.055, .055]) { bg.bbox(0, .090, z, .030, .046, .022, dkk, .004); } bg.rod([0, .146, .004], [0, .178, .004], .0125, blk, 12, .0125, 0, true); bg.rod([0, .146, .004], [.031, .146, .004], .0120, blk, 12, .0120, 0, true); });
    bg.m(MT.lens, () => { for (const [z, r, n] of [[.226, .0280, 1], [-.1625, .0190, -1]]) bg.xform(R.mul(R.T(0, .146, z), R.Rx(n * Math.PI / 2)), () => bg.cyl(0, 0, 0, r, .001, 20, C('#33204a'))); });
    grip(bg, -.022, .30, .030, .104, .044, dkk); guard(bg, .006, .066, -.026); W.sniper = G.R.mesh(bg);
    // hand grenade: green steel body, lever down the side, pin ring
    const g = new MB(), od = C('#3d4526'), od2 = C('#2b301c');
    g.m(MT.gloss, () => { g.xform(R.T(0, .012, .012), () => { g.lathe([[0, -.036], [.014, -.035], [.026, -.027], [.0325, -.012], [.0335, .003], [.030, .018], [.021, .029], [.012, .033], [0, .034]], od, 20); for (let i = 0; i < 6; i++) { const y = -.022 + i * .0085, r = Math.sqrt(Math.max(0, .0342 ** 2 - (y - .001) ** 2)); g.lathe([[r - .0006, y - .0006], [r + .0004, y], [r - .0006, y + .0006]], od2, 20); } }); });
    g.m(MT.steel, () => { g.cyl(0, .044, .012, .0105, .018, 12, C('#8d8f8a')); g.bbox(0, .058, .016, .013, .008, .026, C('#7d8078'), .002); g.xform(R.mul(R.T(0, .040, .0365), R.Rx(.16)), () => g.bbox(0, -.034, .002, .011, .062, .003, C('#7d8078'), .001)); const P = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * 6.283; P.push([-.018 + Math.cos(a) * .0105, .052 + Math.sin(a) * .0105, .012]); } g.tube(P, .0011, C('#c9ccd0'), 5); });
    g.m(MT.gloss, () => g.box(0, .0135, -.0212, .012, .006, .001, C('#c8b040'))); W.grenade = G.R.mesh(g);
    // rocket launcher: steel tube with a wooden heat shield over the shoulder, two grips, a flared back end
    const tube = (b, full) => {
      const T = .118, gr = C('#3c4038'), wd = C('#7a4a28');
      b.m(MT.steel, () => { b.xform(R.mul(R.T(0, T, 0), R.Rx(Math.PI / 2)), () => { b.lathe([[.0225, .555], [.0245, .555], [.0245, .33], [.0215, .325], [.0215, -.33], [.0245, -.335], [.0245, -.40], [.030, -.43], [.041, -.50], [.0505, -.555], [.0475, -.555], [.030, -.45], [.021, -.40]], gr, 22); }); b.xform(R.mul(R.T(0, T, .5545), R.Rx(Math.PI / 2)), () => b.cyl(0, -.001, 0, .0225, .001, 16, C('#050505'))); b.bbox(0, .062, .012, .026, .040, .085, gr, .005); b.bbox(.028, T + .02, .16, .007, .052, .008, gr, .002); b.bbox(.028, T + .02, -.03, .007, .046, .008, gr, .002); });
      b.m(MT.wood, () => { b.xform(R.mul(R.T(0, T, 0), R.Rx(Math.PI / 2)), () => { b.lathe([[.0235, .115], [.0325, .105], [.0345, .06], [.0345, -.21], [.0325, -.255], [.0235, -.265]], wd, 18); }); for (const z of [-.18, -.08, .03]) b.xform(R.mul(R.T(0, T, z), R.Rx(Math.PI / 2)), () => b.lathe([[.0345, -.004], [.0355, 0], [.0345, .004]], C('#3a2414'), 18)); });
      b.m(MT.gloss, () => { b.bbox(-.036, T + .012, .055, .020, .036, .125, blk, .006); b.rod([-.036, T + .030, -.012], [-.036, T + .030, -.030], .014, blk, 12, .016); b.xform(R.mul(R.T(0, .004, .024), R.Rx(.2)), () => b.box(0, -.022, 0, .006, .024, .005, blk, 0, 0, true)); for (const z of [.30, -.345]) b.xform(R.mul(R.T(0, T, z), R.Rx(Math.PI / 2)), () => b.lathe([[.0245, -.012], [.0275, -.010], [.0275, .010], [.0245, .012]], blk, 18)); });
      grip(b, -.016, .22, .028, .098, .042, wood); guard(b, .004, .056, -.022); b.xform(R.T(0, .05, .175), () => { b.m(MT.wood, () => b.loft([MB.ring('xz', 0, .032, 0, .013, .017, 12, 3), MB.ring('xz', 0, -.03, -.004, .0135, .018, 12, 3), MB.ring('xz', 0, -.062, -.010, .015, .020, 12, 3)], wood)); });
      if (full) warhead(b, T, .50);
    };
    const warhead = (b, y, z) => { const gn = C('#4d5531'), br = C('#b08a3a'); b.xform(R.mul(R.T(0, y, z), R.Rx(Math.PI / 2)), () => { b.m(MT.steel, () => { b.lathe([[0, -.05], [.017, -.05], [.017, .075], [.021, .085]], C('#55584f'), 16); b.lathe([[.012, .335], [.013, .36], [.009, .385], [.004, .394], [0, .395]], br, 14); }); b.m(MT.gloss, () => b.lathe([[.021, .083], [.030, .10], [.040, .135], [.0425, .16], [.0415, .185], [.034, .235], [.022, .30], [.0125, .338]], gn, 22)); b.m(MT.gloss, () => b.lathe([[.0424, .150], [.0432, .152], [.0432, .162], [.0424, .164]], C('#c8a020'), 22)); }); };
    const r1 = new MB(), r2 = new MB(); tube(r1, true); tube(r2, false); W.rpg = G.R.mesh(r1); W.rpgE = G.R.mesh(r2);
    const fly = new MB(); warhead(fly, 0, -.2); fly.m(MT.steel, () => { fly.rod([0, 0, -.42], [0, 0, -.2], .013, C('#55584f'), 12, .013, 0, true); for (let i = 0; i < 4; i++) fly.xform(R.Rz(i * Math.PI / 2 + .4), () => fly.box(0, .012, -.38, .002, .065, .07, C('#3a3d38'), 0, 0, true)); }); fly.m(MT.lens, () => { fly.p3 = 1; fly.xform(R.mul(R.T(0, 0, -.43), R.Rx(-Math.PI / 2)), () => fly.lathe([[.014, 0], [.030, .05], [.022, .14], [0, .30]], C('#ffb060'), 12, 1)); fly.p3 = 0; }); M.rocket = G.R.mesh(fly);
    return W;
  }
  /* repeated props, drawn instanced: origin at the base, facing +z */
  function props() {
    const P = {}, R = G.rng(55);
    const leaf = C('#2f5a22'), leaf2 = C('#3d6b28'), pineC = C('#22401a'), bark = C('#4a3424');
    const tree = (h, w, lc, n) => { const b = new MB();
      b.m(MT.bark, () => b.lathe([[.24, 0], [.17, .4], [.14, h * .55], [.08, h * .8]], bark, 8));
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
    const f = new MB(); f.m(MT.paint, () => { f.box(0, 0, 0, .34, 1.0, .26, body); for (let k = 0; k < 3; k++) f.box(0, .71 - k * .32, .125, .2, .2, .02, C('#141414')); }); f.box(0, -.03, -.14, .46, 1.06, .02, C('#c8a020'));
    return { head: G.R.mesh(b), plain: G.R.mesh(f), red: bulb('#ff2a1a'), yellow: bulb('#ffb31a'), green: bulb('#2aff7a') };
  }
  function fxMeshes() {
    const F = {}, t = new MB(); t.box(0, -.012, .5, .025, .025, 1, WHITE, 0, 0, true); F.tracer = G.R.mesh(t);
    const fl = new MB();
    for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3, cx = Math.cos(a), sy = Math.sin(a);
      fl.quad([-cx * .1, -sy * .1, 0], [cx * .1, sy * .1, 0], [cx * .025, sy * .025, .38], [-cx * .025, -sy * .025, .38], [0, 0, 1], C('#ffcf7a')); }
    F.flash = G.R.mesh(fl);
    const g = new MB();
    { const c0 = g.vert([0, 0, 0], [0, 0, 1], [1, 1, 1]), rr = []; for (let j = 1; j <= 5; j++) { const q = [], f = Math.pow(1 - j / 5, 2.2); for (let i = 0; i <= 20; i++) { const t = i / 20 * 6.2832; q.push(g.vert([Math.cos(t) * j / 5, Math.sin(t) * j / 5, 0], [0, 0, 1], [f, f, f])); } rr.push(q); } for (let i = 0; i < 20; i++) { g.face(c0, rr[0][i], rr[0][i + 1]); for (let j = 0; j < 4; j++) { g.face(rr[j][i], rr[j + 1][i], rr[j + 1][i + 1]); g.face(rr[j][i], rr[j + 1][i + 1], rr[j][i + 1]); } } }
    F.glow = G.R.mesh(g);
    const cn = new MB(); for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3, c = Math.cos(a), s = Math.sin(a), w = z => .5 + z * 11, R0 = [0, .06, .3, 1].map((z, i) => [-1, 0, 1].map(q => cn.vert([c * q * w(z), s * q * w(z), z], [0, 1, 0], q ? [0, 0, 0] : [[.9, .62, .34, 0][i], [.9, .62, .34, 0][i], [.9, .62, .34, 0][i]]))); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { cn.face(R0[i][j], R0[i][j + 1], R0[i + 1][j + 1]); cn.face(R0[i][j], R0[i + 1][j + 1], R0[i + 1][j]); } } F.cone = G.R.mesh(cn);
    const sp = new MB(); sp.box(0, -.02, 0, .04, .04, .04, WHITE, 0, 0, true); F.spark = G.R.mesh(sp);
    return F;
  }
  /* channel buoy: a float, a cage on top of it and a lamp */
  function buoy(col) { const b = new MB(), c = C(col), dk = C('#2a2d30'); b.m(MT.gloss, () => { b.lathe([[0, -.7], [.95, -.6], [1.15, -.15], [1.15, .35], [1.0, .55], [.5, .62], [0, .62]], c, 20); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + .4; b.rod([Math.cos(a) * .7, .6, Math.sin(a) * .7], [Math.cos(a) * .22, 2.6, Math.sin(a) * .22], .045, c, 6); } b.cyl(0, 1.5, 0, .46, .05, 14, c); b.cyl(0, 2.55, 0, .30, .10, 14, dk); b.box(0, 1.7, 0, .5, .75, .02, c); }); b.m(MT.lens, () => { b.cyl(0, 2.65, 0, .13, .30, 12, c); }); return G.R.mesh(b); }
  M.init = function () {
    M.buoyR = buoy('#b3221a'); M.buoyG = buoy('#157a3c');
    M.cars = G.CARS.build();
    G.PEOPLE.build(); G.SCOOT.build(); G.DOGS.build(); M.beam = beam(); M.ring = ring();
    M.weapons = weapons(); M.signal = signal(); M.fx = fxMeshes();
    const K = G.KIT.props(), seen = new Map(), up = m => { if (!seen.has(m)) seen.set(m, G.R.mesh(m)); return seen.get(m); };
    for (const k in K) { const [lods, o] = K[k]; G.R.kind(k, lods.filter(l => l[0].nv).map(([m, d]) => [up(m), d]), o); }
    G.R.kind('sig', [[M.signal.head, 45], [M.signal.plain, 300]]);
  };
  M.randomLook = (r, o) => G.PEOPLE.randomLook(r, o);
  return M;
})();
