/* city: builds the neighborhood. 6 x 6 blocks on a street grid: houses with alleys, strip malls,
   apartments (home), a gas station with EV chargers, parks and empty lots. Also colliders,
   surfaces, potholes, lamps, sidewalk loops for walkers and the road graph for traffic. */
G.city = (function () {
  const NB = 6, P = 76, HW = 6, SW = 3, W = NB * P;
  const C = G.col, R = G.rng(20261220), MT = G.MAT;
  const mat = (mb, m, fn) => mb.m(m, fn);
  const EW = ['Maple St', 'Cedar St', 'Pine St', 'Oak St', 'Birch St', 'Elm St', 'Ash St'];
  const NS = ['1st Ave', '2nd Ave', '3rd Ave', '4th Ave', '5th Ave', '6th Ave', '7th Ave'];
  // block layout, rows north (j=0) to south. H houses, S shops, A home apartments, G gas, P park, L empty lot, B apartments
  const LAYOUT = ['HHSHHL', 'HSHGHH', 'HHHASH', 'PHSHHB', 'HHHHPH', 'LHHSHH'];
  const pal = {
    asph: C('#2a2c30'), patch: C('#232428'), line: C('#cfcabb'), yel: C('#c8961c'), walk: C('#8b8882'), curb: C('#a7a39a'),
    grass: C('#3c6629'), grass2: C('#467532'), dirt: C('#5e4e38'), conc: C('#96928a'), pave: C('#3b3d42'), alley: C('#4a4a4b'),
    pole: C('#3a3d42'), lamp: C('#ffd9a0'), trunk: C('#4a3424'), leaf: C('#2f5a22'), leaf2: C('#3d6b28'), wood: C('#6b4a30'),
    chain: C('#80868a'), glass: C('#24303a'), dark: C('#1c1d20'), white: C('#e8e6df'), red: C('#b0302a'), hoop: C('#d06a20')
  };
  const chunks = [], chunkMap = {};
  function ch(x, z) {
    const bi = G.clamp(Math.floor(x / P), 0, NB - 1), bj = G.clamp(Math.floor(z / P), 0, NB - 1), k = bi + ',' + bj;
    if (!chunkMap[k]) { chunkMap[k] = { mb: new G.MB(), cx: (bi + .5) * P, cz: (bj + .5) * P }; chunks.push(chunkMap[k]); }
    return chunkMap[k].mb;
  }
  /* colliders in a spatial hash */
  const CELL = 8, grid = new Map(), cols = [];
  function solid(x0, z0, x1, z1, h = 3, k = 'wall') {
    const b = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), h, k };
    cols.push(b);
    for (let i = Math.floor(b.x0 / CELL); i <= Math.floor(b.x1 / CELL); i++)
      for (let j = Math.floor(b.z0 / CELL); j <= Math.floor(b.z1 / CELL); j++) {
        const key = i * 1000 + j; if (!grid.has(key)) grid.set(key, []); grid.get(key).push(b);
      }
    return b;
  }
  function solidC(x, z, w, d, h, k) { return solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, h, k); }
  function query(x, z, r) {
    const out = new Set();
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const g = grid.get(i * 1000 + j); if (g) for (const b of g) out.add(b); }
    return out;
  }
  const paved = {};
  function pave(x0, z0, x1, z1) { const k = Math.floor((x0 + x1) / 2 / P) + ',' + Math.floor((z0 + z1) / 2 / P); (paved[k] = paved[k] || []).push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]); }
  const lamps = [], potholes = [], chargers = [], restaurants = [], houses = [], loops = [], parked = [], dogs = [], blocks = [];
  let home = null;

  function tree(mb, x, z, y = .15, s = 1) {
    mat(mb, MT.bark, () => mb.xform(G.M4.T(x, y, z), () => mb.lathe([[.24 * s, 0], [.16 * s, .4 * s], [.13 * s, 2.2 * s], [.07 * s, 3.2 * s]], pal.trunk, 8)));
    const lc = R() < .5 ? pal.leaf : pal.leaf2;
    mat(mb, MT.leaf, () => {
      mb.ico(x, y + 3.2 * s, z, 1.6 * s, lc, R, 1.05);
      for (let k = 0; k < 3; k++) { const a = R() * 6.3; mb.ico(x + Math.cos(a) * .9 * s, y + (2.6 + R() * 1.1) * s, z + Math.sin(a) * .9 * s, (.9 + R() * .4) * s, G.jit(R, lc, .3), R, .9); }
    });
    solidC(x, z, .5, .5, 4, 'tree');
  }
  function bush(mb, x, z) { mat(mb, MT.leaf, () => { mb.ico(x, .45, z, .6, R() < .5 ? pal.leaf : pal.leaf2, R, .75); mb.ico(x + .35, .4, z + .1, .45, pal.leaf2, R, .8); }); }
  function lampPost(x, z, dx, dz) {
    const mb = ch(x, z);
    mat(mb, MT.chrome, () => { mb.cyl(x, .15, z, .09, 6.2, 10, pal.pole); mb.cyl(x, .15, z, .16, .5, 10, pal.pole); });
    const ax = x + dx * 1.4, az = z + dz * 1.4;
    mb.box((x + ax) / 2, 6.1, (z + az) / 2, Math.abs(dx) * 1.4 + .12, .1, Math.abs(dz) * 1.4 + .12, pal.pole);
    mb.sphere(ax, 5.95, az, .32, .14, .32, pal.pole, 12, 6);
    mb.sphere(ax, 5.86, az, .24, .05, .24, pal.lamp, 10, 4, 1);
    solidC(x, z, .3, .3, 6, 'pole');
    lamps.push([ax, 5.6, az]);
  }
  function car(x, z, ry, type, color) { parked.push({ x, z, ry, type, color }); const w = 1.9, l = type === 'pickup' ? 5.4 : 4.6;
    const vert = Math.abs(Math.sin(ry)) > .5; solidC(x, z, vert ? l : w, vert ? w : l, 1.6, 'car'); }
  const CAR_COLORS = ['#e9e9e6', '#151619', '#9ea3a8', '#5a5e63', '#6e1b1b', '#1b2a4a', '#4b1e26', '#2f4a3a', '#a8a08c', '#2c5a8a', '#8c3a1a'];
  const CAR_TYPES = ['sedan', 'sedan', 'suv', 'suv', 'pickup', 'hatch'];
  const COLOR_NAMES = { '#e9e9e6': 'white', '#151619': 'black', '#9ea3a8': 'silver', '#5a5e63': 'gray', '#6e1b1b': 'red', '#1b2a4a': 'navy', '#4b1e26': 'maroon', '#2f4a3a': 'green', '#a8a08c': 'tan', '#2c5a8a': 'blue', '#8c3a1a': 'orange' };
  const TYPE_NAMES = { sedan: 'sedan', suv: 'SUV', pickup: 'pickup truck', hatch: 'hatchback' };

  /* ---------- roads ---------- */
  function roads() {
    for (let i = 0; i <= NB; i++) for (let j = 0; j <= NB; j++) {
      const x = i * P, z = j * P, mb = ch(x, z);
      mat(mb, MT.asphalt, () => mb.flat(x - HW, z - HW, x + HW, z + HW, .02, pal.asph));
      if (R() < .3) mb.disc(x + (R() - .5) * 6, .03, z + (R() - .5) * 6, .45, 8, pal.pole);
    }
    for (let i = 0; i <= NB; i++) for (let j = 0; j < NB; j++) {
      seg(i * P, j * P + HW, i * P, (j + 1) * P - HW, true);   // north-south pieces
      seg(j * P + HW, i * P, (j + 1) * P - HW, i * P, false); // east-west pieces
    }
  }
  function seg(x0, z0, x1, z1, ns) {
    const mb = ch((x0 + x1) / 2, (z0 + z1) / 2), len = ns ? z1 - z0 : x1 - x0;
    const along = (t, off) => ns ? [x0 + off, z0 + t] : [x0 + t, z0 + off];
    const rect = (t0, t1, o0, o1, y, c, e) => { const a = along(t0, o0), b = along(t1, o1); mb.flat(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), y, c, e); };
    mb.mat = MT.asphalt;
    rect(0, len, -HW, HW, .02, pal.asph);
    // patches and stains
    for (let k = 0; k < 3; k++) if (R() < .6) { const t = R() * (len - 8) + 4, o = (R() - .5) * 8; rect(t, t + 2 + R() * 4, o, o + 1 + R() * 2.5, .024, R() < .5 ? pal.patch : C('#313338')); }
    mb.mat = 0;
    // double yellow centre line
    rect(4, len - 4, -.22, -.1, .028, pal.yel); rect(4, len - 4, .1, .22, .028, pal.yel);
    // crosswalks and stop lines at both ends
    for (const [t0, dir] of [[0, 1], [len, -1]]) {
      for (let o = -HW + .6; o < HW - .4; o += 1.1) rect(t0 + dir * .6, t0 + dir * 3, o, o + .55, .027, pal.line);
      // stop line sits on the lane that arrives at this end; traffic keeps right
      const lane = ns ? (dir === 1 ? [-HW + .3, -.4] : [.4, HW - .3]) : (dir === 1 ? [.4, HW - .3] : [-HW + .3, -.4]);
      rect(t0 + dir * 3.4, t0 + dir * 3.9, lane[0], lane[1], .027, pal.line);
    }
    // potholes in the lanes
    const n = R() < .35 ? 0 : R() < .6 ? 1 : 2;
    for (let k = 0; k < n; k++) {
      const t = 8 + R() * (len - 16), o = (R() < .5 ? -1 : 1) * (1.4 + R() * 3.2), [px, pz] = along(t, o), r = .45 + R() * .35;
      mb.disc(px, .026, pz, r + .18, 9, C('#3d3e42'), 0, R); mb.disc(px, .03, pz, r, 9, C('#121214'), 0, R);
      potholes.push({ x: px, z: pz, r });
    }
    // street lamps and sidewalk trees
    for (const f of [.3, .75]) {
      const side = (f < .5 ? 1 : -1) * (ns ? 1 : -1), [lx, lz] = along(len * f, side * (HW + .7));
      lampPost(lx, lz, ns ? -side : 0, ns ? 0 : -side);
    }
    for (let k = 0; k < 2; k++) if (R() < .55) { const side = R() < .5 ? 1 : -1, [tx, tz] = along(12 + R() * (len - 24), side * (HW + 1.6)); tree(ch(tx, tz), tx, tz, .15, .85); }
    for (let k = 0; k < 2; k++) if (R() < .25) { const side = R() < .5 ? 1 : -1, [hx, hz] = along(5 + R() * (len - 10), side * (HW + .6));
      mat(mb, MT.paint, () => mb.xform(G.M4.T(hx, .15, hz), () => mb.lathe([[.16, 0], [.13, .06], [.12, .5], [.14, .52], [.1, .62], [.02, .68]], pal.red, 10))); solidC(hx, hz, .3, .3, .7, 'hydrant'); }
    // cars parked along the curb, clear of corners
    for (const side of [-1, 1]) for (let t = 16; t < len - 16; t += 6.2) if (R() < .22) {
      const [cx, cz] = along(t, side * 4.9), ry = ns ? (side > 0 ? Math.PI : 0) : (side > 0 ? Math.PI / 2 : -Math.PI / 2);
      if (lamps.some(l => Math.abs(l[0] - cx) < 3.5 && Math.abs(l[2] - cz) < 3.5)) continue;
      car(cx, cz, ry, G.pick(R, CAR_TYPES), G.pick(R, CAR_COLORS)); t += 3; }
  }

  /* ---------- sidewalk rim of a block ---------- */
  function rim(x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), h = .15;
    mb.mat = MT.concrete;
    mb.box((x0 + x1) / 2, 0, z0 + SW / 2, x1 - x0, h, SW, pal.walk);
    mb.box((x0 + x1) / 2, 0, z1 - SW / 2, x1 - x0, h, SW, pal.walk);
    mb.box(x0 + SW / 2, 0, (z0 + z1) / 2, SW, h, z1 - z0 - SW * 2, pal.walk);
    mb.box(x1 - SW / 2, 0, (z0 + z1) / 2, SW, h, z1 - z0 - SW * 2, pal.walk);
    mb.box((x0 + x1) / 2, 0, z0 + .15, x1 - x0, h + .01, .3, pal.curb); mb.box((x0 + x1) / 2, 0, z1 - .15, x1 - x0, h + .01, .3, pal.curb);
    mb.box(x0 + .15, 0, (z0 + z1) / 2, .3, h + .01, z1 - z0, pal.curb); mb.box(x1 - .15, 0, (z0 + z1) / 2, .3, h + .01, z1 - z0, pal.curb);
    // expansion joints
    for (let x = x0 + 3; x < x1 - 1; x += 3) { mb.flat(x, z0 + .3, x + .06, z0 + SW, h + .002, pal.curb); mb.flat(x, z1 - SW, x + .06, z1 - .3, h + .002, pal.curb); }
    mb.mat = 0;
    loops.push([x0 + 1.5, z0 + 1.5, x1 - 1.5, z1 - 1.5]);
  }

  /* ---------- house block: two rows of four houses with an alley ---------- */
  const SIDING = ['#c9b79c', '#8fa3ad', '#b5655a', '#d9d4c7', '#6f7f62', '#a88d6b', '#7a6a8a', '#e0c98f', '#9aa38f', '#c4a7a0'];
  const ROOFS = ['#3b3a3a', '#4a3328', '#2f3a44', '#5a4a3a', '#43403a'];
  const BREEDS = ['pit bull', 'German shepherd', 'chihuahua', 'rottweiler', 'lab', 'husky', 'boxer'];
  function houseBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), zm = (z0 + z1) / 2;
    mat(mb, MT.grass, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .15, pal.grass));
    mat(mb, MT.asphalt, () => mb.flat(x0 + SW, zm - 2.5, x1 - SW, zm + 2.5, .156, pal.alley));
    for (let x = x0 + SW + 4; x < x1 - SW - 2; x += 9) if (R() < .5) mb.flat(x, zm - .6 + R(), x + 1.5, zm + .2 + R(), .16, C('#3a3a3b'));
    pave(x0 + SW, zm - 2.5, x1 - SW, zm + 2.5);
    // alley clutter: trash bins
    for (let k = 0; k < 3; k++) { const x = x0 + SW + 4 + R() * (x1 - x0 - 14), z = zm + (R() < .5 ? -2 : 2);
      mat(mb, MT.paint, () => { mb.rbox(x, .15, z, .66, 1.0, .7, R() < .5 ? C('#2e4d2e') : C('#30343a'), .15); mb.rbox(x, 1.13, z, .72, .07, .76, C('#202224'), .3); }); solidC(x, z, .7, .7, 1.1, 'bin'); }
    for (const f of [-1, 1]) {
      const zf = f < 0 ? z0 + SW : z1 - SW, zb = f < 0 ? zm - 2.5 : zm + 2.5, street = f < 0 ? EW[bj] : EW[bj + 1];
      for (let k = 0; k < 4; k++) makeHouse(mb, x0 + SW + k * 14.5, x0 + SW + (k + 1) * 14.5, zf, zb, f, street, bi * 100 + 100 + k * 8 + (f < 0 ? 2 : 1), k);
    }
  }
  function makeHouse(mb, lx0, lx1, zf, zb, f, street, num, k) {
    const s = -f, driveLeft = R() < .5, hw = 8.4, hd = 8;
    const hx = driveLeft ? lx1 - .9 - hw / 2 : lx0 + .9 + hw / 2, dx = driveLeft ? lx0 + 2.2 : lx1 - 2.2;
    const hz = zf + s * (7 + hd / 2), front = zf + s * 7;
    const sid = C(G.pick(R, SIDING)), roof = C(G.pick(R, ROOFS)), ry = 0;
    const brick = R() < .25, trimC = C(G.pick(R, ['#ecebe4', '#f2efe6', '#3a3a3a', '#e8e0cc']));
    mat(mb, MT.concrete, () => mb.box(hx, .15, hz, hw + .2, .5, hd + .2, C('#77736b')));
    mat(mb, brick ? MT.brick : MT.siding, () => mb.box(hx, .15, hz, hw, 3.05, hd, brick ? C(G.pick(R, ['#8a4a36', '#9a5a40', '#7a4232'])) : sid));
    for (const cx of [-1, 1]) for (const cz of [-1, 1]) mb.box(hx + cx * (hw / 2 - .05), .6, hz + cz * (hd / 2 - .05), .16, 2.6, .16, trimC);
    const rh = 1.7 + R() * .6;
    mat(mb, MT.shingle, () => mb.gable(hx, 3.2, hz, hw + 1.1, rh, hd + 1.2, roof));
    mb.box(hx, 3.06, hz, hw + 1.1, .16, hd + 1.2, trimC);
    if (R() < .5) mat(mb, MT.brick, () => mb.box(hx + (R() - .5) * hw * .6, 3.2, hz + s * 1.2, .7, rh + .6, .7, C('#7a4434')));
    solidC(hx, hz, hw, hd, 4, 'house');
    const doorX = hx + (R() < .5 ? -1.8 : 1.8), dF = front - s * .06;
    mat(mb, MT.wood, () => mb.box(doorX, .65, dF, 1.0, 2.1, .1, C(G.pick(R, ['#3b2a1e', '#5a1f1a', '#1e2a3a', '#e8e4da', '#2a4a3a']))));
    mb.box(doorX, .65, front - s * .03, 1.24, 2.25, .08, trimC);
    mb.sphere(doorX + .35, 1.65, dF - s * .06, .035, .035, .035, C('#d8b84a'), 6, 4);
    // porch: slab, steps, roof on two posts
    mat(mb, MT.concrete, () => { mb.box(doorX, .15, front - s * 1.0, 3.2, .45, 2.0, C('#8a867e')); mb.box(doorX, .15, front - s * 2.2, 1.6, .25, .5, C('#8a867e')); });
    mb.box(doorX, 2.85, front - s * 1.0, 3.4, .12, 2.2, trimC);
    for (const px of [-1.45, 1.45]) mb.cyl(doorX + px, .6, front - s * 1.9, .07, 2.25, 8, trimC);
    mb.sphere(doorX + .75, 2.4, front - s * .1, .07, .1, .07, pal.lamp, 8, 5, 1);
    const lit = R() < .6, shut = C(G.pick(R, ['#2a3a2a', '#2a2a3a', '#3a2a22', '#1e1e1e']));
    const win = (wx, wy, wz, ry, on) => {
      const cs = Math.cos(ry), sn = Math.sin(ry);
      mb.box(wx, wy, wz, 1.4, 1.2, .1, pal.glass, on ? 2 : 0, ry);
      mb.box(wx, wy - .08, wz, 1.6, .08, .16, trimC, 0, ry); mb.box(wx, wy + 1.2, wz, 1.6, .08, .14, trimC, 0, ry);
      mb.box(wx, wy, wz, .06, 1.2, .13, trimC, 0, ry); mb.box(wx, wy + .58, wz, 1.4, .05, .13, trimC, 0, ry);
      for (const k of [-1, 1]) { mb.box(wx + cs * k * .78, wy, wz - sn * k * .78, .06, 1.25, .14, trimC, 0, ry); mb.box(wx + cs * k * 1.05, wy - .05, wz - sn * k * 1.05, .45, 1.3, .08, shut, 0, ry); }
    };
    for (const wx of [hx - 2.8, hx + 2.8]) if (Math.abs(wx - doorX) > 1.2) win(wx, 1.0, front - s * .05, 0, lit && R() < .85);
    for (const sx of [hx - hw / 2, hx + hw / 2]) win(sx - Math.sign(sx - hx) * .05, 1.0, hz, Math.PI / 2, lit && R() < .5);
    win(hx + (R() - .5) * 3, 1.0, hz + s * (hd / 2 + .05), 0, lit && R() < .6);
    // driveway and walkway
    mat(mb, MT.concrete, () => mb.flat(dx - 1.6, Math.min(zf, zf + s * 15), dx + 1.6, Math.max(zf, zf + s * 15), .158, pal.conc));
    pave(dx - 1.6, zf, dx + 1.6, zf + s * 15);
    mat(mb, MT.concrete, () => mb.flat(doorX - .6, Math.min(zf, front - s * 2.4), doorX + .6, Math.max(zf, front - s * 2.4), .157, pal.conc));
    pave(doorX - .6, zf, doorX + .6, front - s * 1.6);
    // yard: tree, bushes, mailbox
    if (R() < .6) { const tx = driveLeft ? lx1 - 3 : lx0 + 3; tree(mb, (tx + hx) / 2 + (R() - .5) * 2, zf + s * 3.4); }
    bush(mb, hx - hw / 2 + .6, front - s * .7); bush(mb, hx + hw / 2 - .6, front - s * .7);
    mb.cyl(dx + (driveLeft ? 2 : -2), .15, zf + s * .4, .05, 1.0, 8, pal.wood); mat(mb, MT.paint, () => mb.rbox(dx + (driveLeft ? 2 : -2), 1.1, zf + s * .4, .24, .24, .48, C('#2a2a2c'), .5));
    // fences: side fence from back of house to alley, back fence with gate
    const wood = R() < .6, fc = wood ? C(G.pick(R, ['#7a5a3c', '#8d6d4a', '#5d4632'])) : pal.chain;
    const fh = wood ? 1.8 : 1.3, zbk = hz + s * (hd / 2);
    mb.mat = wood ? MT.wood : MT.chrome;
    if (k > 0) { mb.box(lx0, .15, (zbk + zb) / 2, .1, fh, Math.abs(zb - zbk), fc); solid(lx0 - .06, zbk, lx0 + .06, zb, fh, 'fence'); }
    const gate = lx0 + 3 + R() * 8;
    mb.box((lx0 + gate) / 2, .15, zb - s * .05, gate - lx0, fh, .1, fc); solid(lx0, zb - s * .1, gate, zb, fh, 'fence');
    mb.box((gate + 1.6 + lx1) / 2, .15, zb - s * .05, lx1 - gate - 1.6, fh, .1, fc); solid(gate + 1.6, zb - s * .1, lx1, zb, fh, 'fence');
    for (let px = lx0; px <= lx1 + .01; px += wood ? 2.4 : 3) mb.box(px, .15, zb - s * .05, .12, fh + .1, .12, fc.map(v => v * .8));
    mb.mat = 0;
    // scouting facts
    const cam = R() < .5, dog = R() < .35 ? G.pick(R, BREEDS) : null;
    if (cam) { mb.box(doorX - .7, 1.25, front - s * .1, .12, .2, .06, C('#111214')); mb.box(doorX - .7, 1.37, front - s * .14, .05, .04, .02, C('#3aa0ff'), 1); }
    let carInfo = null;
    if (R() < .65) { const color = G.pick(R, CAR_COLORS), type = G.pick(R, CAR_TYPES); carInfo = { color, type, name: COLOR_NAMES[color] + ' ' + TYPE_NAMES[type], x: dx, z: zf + s * 5.5, ry: s > 0 ? Math.PI : 0 }; }
    const sched = R() < .3 ? null : { out: 6.5 + R() * 3, back: 15.5 + R() * 4.5 };
    const yard = [Math.min(lx0, lx1) + .8, Math.min(zbk, zb) + .8, Math.max(lx0, lx1) - .8, Math.max(zbk, zb) - .8];
    if (dog) {
      const dhx = (lx0 + lx1) / 2 + (R() - .5) * 6, dhz = (zbk + zb) / 2;
      mat(mb, MT.wood, () => { mb.box(dhx, .15, dhz, 1.2, .8, 1.0, C('#8a6a48')); mb.gable(dhx, .95, dhz, 1.4, .5, 1.2, C('#5a3a2a')); }); solidC(dhx, dhz, 1.2, 1.0, 1, 'doghouse');
      dogs.push({ breed: dog, yard, x: (yard[0] + yard[2]) / 2, z: (yard[1] + yard[3]) / 2, h: 0, tx: 0, tz: 0, t: 0, bark: 0, size: { chihuahua: .45, lab: .9, husky: .9, boxer: .85, rottweiler: 1.05, 'German shepherd': 1, 'pit bull': .85 }[dog] });
    }
    houses.push({ id: houses.length, addr: num + ' ' + street, x: doorX, z: front - s * 2.4, cam, dog, car: carInfo, sched, lit, tier: carInfo && carInfo.type === 'suv' ? 2 : 1 });
  }

  /* ---------- strip mall ---------- */
  const SHOPS = [['Big Mama\'s Wings', '#ff7a2e'], ['Lucky Wok', '#ff3a3a'], ['Tacos El Primo', '#36d17a'], ['Slice House', '#ffcf3a'],
    ['Burger Barn', '#ff9d2e'], ['Soul Kitchen', '#c46bff'], ['Pho 99', '#3ae0ff'], ['Crab Shack', '#ff5a7a'], ['Gyro King', '#4a8cff'],
    ['Waffle Spot', '#ffd27a'], ['Fish & Grits', '#5affd2'], ['Chicken Hut', '#ff6a3a'], ['Bayou Boil', '#ff4a9a'], ['Jerk Pit', '#9aff3a'], ['Donut Den', '#ff9ad2'], ['Sub Station', '#6affff']];
  let shopIdx = 0;
  function shopBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), bz0 = z0 + SW + 1, bz1 = bz0 + 14, bx0 = x0 + SW + 2, bx1 = x1 - SW - 2;
    mat(mb, MT.asphalt, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, pal.pave)); pave(x0 + SW, bz1, x1 - SW, z1 - SW);
    pave(x0 + SW, z0 + SW, bx0, z1 - SW); pave(bx1, z0 + SW, x1 - SW, z1 - SW);
    const stucco = C(G.pick(R, ['#cfc2a8', '#b9b2a6', '#d6cbb8', '#a99b88']));
    mat(mb, MT.concrete, () => { mb.box((bx0 + bx1) / 2, .15, (bz0 + bz1) / 2, bx1 - bx0, 5.6, bz1 - bz0, stucco);
      mb.box((bx0 + bx1) / 2, 5.75, (bz0 + bz1) / 2, bx1 - bx0 + .3, .5, bz1 - bz0 + .3, stucco.map(v => v * .8)); });
    mat(mb, MT.chrome, () => { for (let k = 0; k < 3; k++) mb.box(bx0 + 8 + k * 18, 5.75, bz0 + 4, 2.2, 1.1, 1.6, C('#9a9ea2')); });
    solid(bx0, bz0, bx1, bz1, 6, 'building');
    const n = 4, sw = (bx1 - bx0) / n;
    for (let s = 0; s < n; s++) {
      const [name, hex] = SHOPS[shopIdx++ % SHOPS.length], c = C(hex), cx = bx0 + sw * (s + .5);
      mat(mb, MT.glass, () => mb.box(cx, .3, bz1 + .05, sw - 3, 2.5, .1, pal.glass, 1.75));
      mb.box(cx, .15, bz1 + .08, sw - 2.8, .3, .1, C('#2a2a2c'));
      mb.box(cx + sw / 2 - 1.2, .15, bz1 + .06, 1.1, 2.3, .1, C('#1a1c20'));
      mat(mb, MT.cloth, () => { const ac = c.map(v => v * .55); mb.quad([cx - sw / 2 + .3, 3.4, bz1], [cx + sw / 2 - .3, 3.4, bz1], [cx + sw / 2 - .3, 2.8, bz1 + 1.6], [cx - sw / 2 + .3, 2.8, bz1 + 1.6], [0, .94, .35], ac); mb.box(cx, 2.55, bz1 + 1.6, sw - .6, .25, .04, ac); });
      mb.box(cx, 3.6, bz1 + .1, sw - 2.5, 1.0, .25, c, 1);
      mb.box(cx, 3.6, bz1 + .25, sw - 3.2, .55, .04, C('#ffffff'), 1);
      if (s < n - 1) mb.box(bx0 + sw * (s + 1), .15, bz1 + .2, .3, 5.6, .4, stucco.map(v => v * .9));
      restaurants.push({ id: restaurants.length, name, color: hex, x: cx, z: bz1 + 2.6 });
    }
    // parking lines and parked cars
    for (let x = x0 + SW + 3; x < x1 - SW - 2; x += 3) { mb.flat(x, bz1 + 5.5, x + .12, bz1 + 10.5, .16, pal.line); mb.flat(x, z1 - SW - 6, x + .12, z1 - SW - 1, .16, pal.line); }
    for (let x = x0 + SW + 4.5; x < x1 - SW - 3; x += 3) {
      if (R() < .35) car(x, bz1 + 8, R() < .5 ? 0 : Math.PI, G.pick(R, CAR_TYPES), G.pick(R, CAR_COLORS));
      if (R() < .3) car(x, z1 - SW - 3.5, R() < .5 ? 0 : Math.PI, G.pick(R, CAR_TYPES), G.pick(R, CAR_COLORS));
    }
    lampPost((x0 + x1) / 2 - 12, bz1 + 13, 0, 1); lampPost((x0 + x1) / 2 + 12, bz1 + 13, 0, -1);
    for (const x of [bx0 - 1.2, bx1 + 1.2]) { mb.box(x, .15, bz0 + 2, 1.8, 1.4, 1.2, C('#2c4a6a')); solidC(x, bz0 + 2, 1.8, 1.2, 1.5, 'dumpster'); }
  }

  /* ---------- apartments ---------- */
  function aptBlock(bi, bj, x0, z0, x1, z1, isHome) {
    const mb = ch(x0 + 1, z0 + 1);
    mat(mb, MT.asphalt, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, pal.pave)); pave(x0 + SW, z0 + SW, x1 - SW, z1 - SW);
    const brick = C(G.pick(R, ['#7a4a3a', '#8a5c48', '#6a5a50', '#9a8a78']));
    const blds = [[x0 + SW + 3, z0 + SW + 3, x1 - SW - 3, z0 + SW + 15], [x1 - SW - 15, z0 + SW + 20, x1 - SW - 3, z1 - SW - 4]];
    blds.forEach(([a, b, c, d], bidx) => {
      mat(mb, MT.brick, () => mb.box((a + c) / 2, .15, (b + d) / 2, c - a, 9.6, d - b, brick));
      mat(mb, MT.concrete, () => mb.box((a + c) / 2, 9.75, (b + d) / 2, c - a + .3, .4, d - b + .3, C('#8a8680')));
      solid(a, b, c, d, 10, 'building');
      for (let fl = 0; fl < 3; fl++) {
        const y = 1.0 + fl * 3.1;
        if (bidx === 0) for (let x = a + 2; x < c - 1.5; x += 3.4) { mb.box(x, y, d + .05, 1.4, 1.3, .1, pal.glass, R() < .5 ? 2 : 0); mb.box(x, y, b - .05, 1.4, 1.3, .1, pal.glass, R() < .4 ? 2 : 0); }
        else for (let z = b + 2; z < d - 1.5; z += 3.4) { mb.box(a - .05, y, z, 1.4, 1.3, .1, pal.glass, R() < .5 ? 2 : 0, Math.PI / 2); }
        if (fl > 0) mb.box((a + c) / 2, y - .4, bidx === 0 ? d + .7 : (b + d) / 2, bidx === 0 ? c - a : .1, .12, bidx === 0 ? 1.4 : .1, C('#5a5a5a'));
      }
    });
    for (let x = x0 + SW + 4; x < x1 - SW - 18; x += 3) { mb.flat(x, z1 - SW - 7, x + .12, z1 - SW - 1.5, .16, pal.line); if (R() < .4) car(x + 1.5, z1 - SW - 4.2, R() < .5 ? 0 : Math.PI, G.pick(R, CAR_TYPES), G.pick(R, CAR_COLORS)); }
    lampPost(x0 + 22, z0 + 34, 1, 0);
    if (isHome) {
      const hx = x0 + SW + 10, hz = z0 + SW + 15;
      mb.box(hx, .15, hz + .06, 1.1, 2.2, .1, C('#3a2a20'));
      mb.box(hx, 2.5, hz + .1, .2, .2, .1, pal.lamp, 1);
      // home charging post: you can charge here for free
      mb.box(hx + 2.4, .15, hz + 1.2, .35, 1.3, .3, C('#d8d8d2')); mb.box(hx + 2.4, 1.0, hz + 1.38, .2, .25, .04, C('#3aff8a'), 1);
      solidC(hx + 2.4, hz + 1.2, .35, .3, 1.3, 'charger');
      home = { x: hx, z: hz + 2.2 };
      chargers.push({ x: hx + 2.4, z: hz + 2.2, price: 0, name: 'Home' });
    }
  }

  /* ---------- gas station with EV chargers ---------- */
  function gasBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    mat(mb, MT.concrete, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, C('#6a6c6e'))); pave(x0 + SW, z0 + SW, x1 - SW, z1 - SW);
    for (const [px, pz] of [[-8, -4], [8, -4], [-8, 6], [8, 6]]) { mb.box(cx + px, .15, cz + pz, .45, 5, .45, pal.white); solidC(cx + px, cz + pz, .45, .45, 5, 'pillar'); }
    mb.box(cx, 5.1, cz + 1, 20, .7, 14, pal.white); mb.box(cx, 5.05, cz + 1, 19, .06, 13, C('#f4f4ff'), 1);
    mb.box(cx, 5.2, cz - 6.05, 20, .5, .1, C('#d02a2a'), 1);
    lamps.push([cx - 5, 4.6, cz + 1], [cx + 5, 4.6, cz + 1]);
    for (const px of [-4, 4]) { mb.box(cx + px, .15, cz + 1, 1.0, 1.7, .6, C('#c9c9c4')); mb.box(cx + px, 1.1, cz + 1.31, .6, .35, .02, C('#40ff9a'), .8); solidC(cx + px, cz + 1, 1, .6, 1.8, 'pump'); }
    const sz0 = z0 + SW + 1;
    mb.box(cx, .15, sz0 + 4, 24, 4.2, 8, C('#d6d0c4')); solid(cx - 12, sz0, cx + 12, sz0 + 8, 5, 'building');
    mb.box(cx, .4, sz0 + 8.05, 16, 2.4, .1, pal.glass, 1.8);
    mb.box(cx, 3.5, sz0 + 8.15, 14, .7, .2, C('#ff3a3a'), 1);
    // EV charging bays on the east side
    const ex = x1 - SW - 5;
    for (const dz of [-4, 2]) {
      mb.box(ex + 2.5, .15, cz + dz, .5, 1.6, .4, C('#e8e8ea')); mb.box(ex + 2.5, 1.1, cz + dz - .21, .3, .4, .02, C('#3ab4ff'), 1);
      mb.flat(ex - 2, cz + dz - 1.2, ex + 2, cz + dz + 1.2, .16, C('#2a5a8a'));
      solidC(ex + 2.5, cz + dz, .5, .4, 1.6, 'charger');
      chargers.push({ x: ex, z: cz + dz, price: .25, name: 'QuikCharge' });
    }
    lampPost(x0 + 10, z1 - 10, 1, 0);
  }

  /* ---------- park ---------- */
  function parkBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    mat(mb, MT.grass, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .15, pal.grass2));
    const r0 = 20, r1 = 22.5;
    for (let i = 0; i < 28; i++) {
      const a0 = i / 28 * Math.PI * 2, a1 = (i + 1) / 28 * Math.PI * 2;
      mb.quad([cx + Math.cos(a0) * r0, .158, cz + Math.sin(a0) * r0], [cx + Math.cos(a1) * r0, .158, cz + Math.sin(a1) * r0], [cx + Math.cos(a1) * r1, .158, cz + Math.sin(a1) * r1], [cx + Math.cos(a0) * r1, .158, cz + Math.sin(a0) * r1], [0, 1, 0], pal.conc);
    }
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, x = cx + Math.cos(a) * 21.2, z = cz + Math.sin(a) * 21.2; pave(x - 1.8, z - 1.8, x + 1.8, z + 1.8); }
    mb.flat(cx - 1.2, z0 + SW, cx + 1.2, cz - r0, .158, pal.conc); pave(cx - 1.2, z0 + SW, cx + 1.2, cz - r0 + 1);
    mb.flat(cx - 1.2, cz + r0, cx + 1.2, z1 - SW, .158, pal.conc); pave(cx - 1.2, cz + r0 - 1, cx + 1.2, z1 - SW);
    // basketball court
    mb.flat(cx - 8, cz - 5, cx + 8, cz + 5, .16, C('#3a4a5a')); pave(cx - 8, cz - 5, cx + 8, cz + 5);
    mb.flat(cx - .05, cz - 5, cx + .05, cz + 5, .165, pal.line);
    for (const sx of [-1, 1]) { const hx = cx + sx * 7.6; mb.cyl(hx + sx * .5, .15, cz, .08, 3.2, 6, pal.pole); mb.box(hx + sx * .3, 2.9, cz, .08, 1.0, 1.6, pal.white, 0, 0); mb.box(hx, 3.0, cz, .5, .04, .5, pal.hoop); solidC(hx + sx * .5, cz, .2, .2, 3, 'pole'); }
    for (let i = 0; i < 22; i++) { const a = R() * Math.PI * 2, d = 25 + R() * 4; const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (Math.abs(x - cx) > 2.5 && Math.abs(z - cz) > 2.5) tree(mb, x, z, .15, .9 + R() * .4); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + .4, x = cx + Math.cos(a) * 18.6, z = cz + Math.sin(a) * 18.6; mb.box(x, .15, z, 2, .5, .6, pal.wood, 0, -a + Math.PI / 2); solidC(x, z, 1.4, 1.4, .6, 'bench'); }
    lampPost(cx + 15, cz - 15, -1, 0); lampPost(cx - 15, cz + 15, 1, 0);
  }

  /* ---------- empty lot ---------- */
  function lotBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1);
    mat(mb, MT.dirt, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .15, pal.dirt));
    mat(mb, MT.grass, () => { for (let i = 0; i < 14; i++) { const x = x0 + SW + 3 + R() * 52, z = z0 + SW + 3 + R() * 52; mb.disc(x, .153, z, 1.5 + R() * 2.5, 9, R() < .5 ? pal.grass : C('#5a6a34'), 0, R); } });
    for (let i = 0; i < 9; i++) bush(mb, x0 + SW + 3 + R() * 52, z0 + SW + 3 + R() * 52);
    const fx0 = x0 + SW + .5, fx1 = x1 - SW - .5, fz0 = z0 + SW + .5, fz1 = z1 - SW - .5;
    const fence = (a, b, c, d) => { mb.box((a + c) / 2, .15, (b + d) / 2, Math.max(c - a, .06), 2.2, Math.max(d - b, .06), pal.chain); solid(a - .05, b - .05, c + .05, d + .05, 2.2, 'fence'); };
    fence(fx0, fz0, fx1, fz0); fence(fx0, fz0, fx0, fz1); fence(fx1, fz0, fx1, fz1);
    fence(fx0, fz1, (fx0 + fx1) / 2 - 3, fz1); fence((fx0 + fx1) / 2 + 3, fz1, fx1, fz1);
    for (let x = fx0; x <= fx1; x += 3) for (const z of [fz0]) mb.cyl(x, .15, z, .05, 2.3, 4, pal.pole);
    car(x0 + 22, z0 + 26, .7, 'sedan', '#6a4a2a');
    for (let i = 0; i < 5; i++) mb.cyl(x0 + 40 + R() * 6, .15, z0 + 40 + R() * 6, .35, .25, 8, pal.dark);
    mb.box(x0 + 30, .15, z0 + 44, 1.9, .25, 1.4, C('#a8a090'), 0, .3);
  }

  /* ---------- boundary: tree line, wall and distant skyline ---------- */
  function border() {
    const o = HW + SW, e = W + o;
    const mbs = [];
    for (let t = -o; t < e; t += 6) for (const [x, z] of [[t, -o - 2], [t, e + 2], [-o - 2, t], [e + 2, t]]) { const mb = ch(x, z); tree(mb, x + (R() - .5) * 2, z + (R() - .5) * 2, 0, 1.2 + R() * .5); }
    // outer sidewalks
    for (const [a, b, c, d] of [[-o, -o, e, -HW], [-o, W + HW, e, e], [-o, -HW, -HW, W + HW], [W + HW, -HW, e, W + HW]]) {
      const mb = ch((a + c) / 2, (b + d) / 2); mb.box((a + c) / 2, 0, (b + d) / 2, c - a, .15, d - b, pal.walk);
      mb.flat(a, b, c, d, .152, pal.walk);
    }
    solid(-o - 3, -o - 3, e + 3, -o, 6, 'wall'); solid(-o - 3, e, e + 3, e + 3, 6, 'wall');
    solid(-o - 3, -o, -o, e, 6, 'wall'); solid(e, -o, e + 3, e, 6, 'wall');
    for (let i = 0; i < 46; i++) {
      const a = i / 46 * Math.PI * 2, d = W * .5 + 70 + R() * 60, x = W / 2 + Math.cos(a) * d, z = W / 2 + Math.sin(a) * d;
      const mb = ch(x, z), w = 10 + R() * 16, h = 14 + R() * 40;
      mb.box(x, 0, z, w, h, w, C(G.pick(R, ['#3a3f48', '#4a4a50', '#2e333b', '#545660'])));
      for (let y = 3; y < h - 2; y += 3.2) if (R() < .5) mb.box(x, y, z, w + .1, .8, w + .1, pal.glass, R() < .5 ? 1.6 : 0);
    }
  }

  /* ---------- build ---------- */
  function build() {
    roads();
    for (let bj = 0; bj < NB; bj++) for (let bi = 0; bi < NB; bi++) {
      const x0 = bi * P + HW, z0 = bj * P + HW, x1 = (bi + 1) * P - HW, z1 = (bj + 1) * P - HW, t = LAYOUT[bj][bi];
      rim(x0, z0, x1, z1);
      blocks.push({ bi, bj, t, x0, z0, x1, z1 });
      if (t === 'H') houseBlock(bi, bj, x0, z0, x1, z1);
      else if (t === 'S') shopBlock(bi, bj, x0, z0, x1, z1);
      else if (t === 'A' || t === 'B') aptBlock(bi, bj, x0, z0, x1, z1, t === 'A');
      else if (t === 'G') gasBlock(bi, bj, x0, z0, x1, z1);
      else if (t === 'P') parkBlock(bi, bj, x0, z0, x1, z1);
      else lotBlock(bi, bj, x0, z0, x1, z1);
    }
    border();
    const g = new G.MB(); g.mat = MT.grass; g.flat(-400, -400, W + 400, W + 400, -.01, C('#2f4f22'));
    ground = g;
  }
  let ground;

  function surface(x, z) {
    const o = HW + SW;
    if (x < -o || z < -o || x > W + o || z > W + o) return 'grass';
    const ix = Math.round(x / P), iz = Math.round(z / P), ax = Math.abs(x - ix * P), az = Math.abs(z - iz * P);
    if ((ax <= HW && ix >= 0 && ix <= NB) || (az <= HW && iz >= 0 && iz <= NB)) return 'road';
    if (ax <= o || az <= o) return 'walk';
    const pv = paved[Math.floor(x / P) + ',' + Math.floor(z / P)];
    if (pv) for (const r of pv) if (x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]) return 'pave';
    return 'grass';
  }
  const heightOf = s => s === 'road' ? .02 : .16;

  /* road graph for traffic: intersections (i, j) */
  function node(i, j) { return [i * P, j * P]; }
  function neighbors(i, j) { const n = []; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a <= NB && b <= NB) n.push([a, b]); } return n; }
  function streetAt(x, z) {
    const ix = Math.round(x / P), iz = Math.round(z / P);
    return Math.abs(x - ix * P) < Math.abs(z - iz * P) ? NS[G.clamp(ix, 0, NB)] : EW[G.clamp(iz, 0, NB)];
  }

  return { build, chunks: () => chunks, ground: () => ground, NB, P, HW, SW, W, query, cols, surface, heightOf, lamps, potholes, chargers, restaurants, houses, loops, parked, dogs, blocks,
    get home() { return home; }, node, neighbors, streetAt, EW, NS, LAYOUT };
})();
