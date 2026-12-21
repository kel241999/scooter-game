/* city: builds the neighborhood. 8 x 7 blocks of mixed sizes on a street grid with two 4-lane boulevards
   (Kingsway Blvd and Harbor Blvd) and traffic lights where they cross other streets.
   Houses with alleys, strip malls, corner stores, your apartment, the projects, a police station, a hospital,
   a motel, a church, gas stations, a fast food place, warehouses, a junkyard, parks and empty lots.
   Also colliders, surfaces, potholes, lamps, power lines, sidewalk loops, the road graph and crew hangouts.
   Repeated props (trees, windows, poles, lamps) are recorded as instances and drawn in one call each. */
G.city = (function () {
  const C = G.col, R = G.rng(20261220), MT = G.MAT, SW = 3;
  const mat = (mb, m, fn) => mb.m(m, fn);
  // road lines: half widths (6 = two-lane street, 10.5 = four-lane boulevard) and block sizes between them
  const XW = [6, 6, 6, 6, 10.5, 6, 6, 6, 6], XB = [64, 64, 46, 64, 64, 46, 64, 64];
  const ZW = [6, 6, 6, 10.5, 6, 6, 6, 6], ZB = [64, 64, 64, 46, 64, 64, 64];
  const xs = [0], zs = [0];
  for (let i = 0; i < XB.length; i++) xs.push(xs[i] + XW[i] + XB[i] + XW[i + 1]);
  for (let j = 0; j < ZB.length; j++) zs.push(zs[j] + ZW[j] + ZB[j] + ZW[j + 1]);
  const NX = XB.length, NZ = ZB.length, WX = xs[NX], WZ = zs[NZ];
  const NSN = ['1st Ave', '2nd Ave', '3rd Ave', '4th Ave', 'Kingsway Blvd', '6th Ave', '7th Ave', '8th Ave', '9th Ave'];
  const EWN = ['Maple St', 'Cedar St', 'Pine St', 'Harbor Blvd', 'Oak St', 'Birch St', 'Elm St', 'Ash St'];
  /* H/h houses, S strip mall, C corner stores, A your apartments, B apartments, J the projects, G gas, P park,
     L empty lot, X police, M hospital, T motel, R church, W warehouses, K auto shop and junkyard, F fast food */
  const LAYOUT = ['HHCHHRHW', 'HShBGhHW', 'PHCASCHK', 'FGCXMTCL', 'HHhJJhHP', 'LHCHShHW', 'HHhHHCLW'];
  const pal = {
    asph: C('#2a2c30'), patch: C('#232428'), line: C('#cfcabb'), yel: C('#c8961c'), walk: C('#8b8882'), curb: C('#a7a39a'),
    grass: C('#3c6629'), grass2: C('#467532'), dirt: C('#5e4e38'), conc: C('#96928a'), pave: C('#3b3d42'), alley: C('#4a4a4b'),
    pole: C('#3a3d42'), lamp: C('#ffd9a0'), wood: C('#6b4a30'), chain: C('#80868a'), glass: C('#24303a'), dark: C('#1c1d20'),
    white: C('#e8e6df'), red: C('#b0302a'), hoop: C('#d06a20')
  };
  const blockIdx = (arr, v) => { for (let i = 0; i < arr.length - 2; i++) if (v < arr[i + 1]) return i; return arr.length - 2; };
  const nearIdx = (arr, v) => { let b = 0, bd = 1e9; for (let i = 0; i < arr.length; i++) { const d = Math.abs(v - arr[i]); if (d < bd) { bd = d; b = i; } } return b; };
  const chunks = [], chunkMap = {};
  function chunk(x, z) {
    const bi = blockIdx(xs, x), bj = blockIdx(zs, z), k = bi + ',' + bj;
    if (!chunkMap[k]) { chunkMap[k] = { mb: new G.MB(), cx: (xs[bi] + xs[bi + 1]) / 2, cz: (zs[bj] + zs[bj + 1]) / 2, props: {} }; chunks.push(chunkMap[k]); }
    return chunkMap[k];
  }
  const ch = (x, z) => chunk(x, z).mb;
  function prop(kind, x, y, z, ry = 0, s = 1, tint = null) {
    const c = chunk(x, z), a = c.props[kind] || (c.props[kind] = []), t = tint || [1, 1, 1];
    a.push(x, y, z, ry, t[0], t[1], t[2], s);
  }
  /* colliders in a spatial hash */
  const CELL = 8, grid = new Map(), cols = [];
  function solid(x0, z0, x1, z1, h = 3, k = 'wall') {
    const b = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), h, k };
    cols.push(b);
    if(k==='fence') {
      const x=(b.x0+b.x1)/2,z=(b.z0+b.z1)/2,mb=ch(x,z);
      const w=b.x1-b.x0,d=b.z1-b.z0,n=Math.ceil(Math.max(w,d)/3.2);
      const wood=h===1.8, tint=wood?C('#473327'):C('#8b969c');
      mb.m(wood?MT.wood:MT.chrome,()=>{
        for(let i=0;i<=n;i++)mb.box(x+(w>d?w*(i/n-.5):0),.15,z+(w>d?0:d*(i/n-.5)),.13,h+.09,.13,tint);
        mb.box(x,h+.12,z,Math.max(w,.135),.07,Math.max(d,.135),tint);
        if(wood)mb.box(x,.65,z,Math.max(w,.14),.09,Math.max(d,.14),tint);
      });
    }
    for (let i = Math.floor(b.x0 / CELL); i <= Math.floor(b.x1 / CELL); i++)
      for (let j = Math.floor(b.z0 / CELL); j <= Math.floor(b.z1 / CELL); j++) {
        const key = i * 1000 + j; if (!grid.has(key)) grid.set(key, []); grid.get(key).push(b);
      }
    return b;
  }
  const solidC = (x, z, w, d, h, k) => solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, h, k);
  function query(x, z, r) {
    const out = new Set();
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const g = grid.get(i * 1000 + j); if (g) for (const b of g) out.add(b); }
    return out;
  }
  /* first solid taller than y between two points (fraction 0..1), or null */
  function raycast(x0, z0, x1, z1, y = 1.2) {
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), n = Math.ceil(L / 4) + 1, seen = new Set(); let best = null;
    for (let s = 0; s <= n; s++) {
      const px = x0 + dx * s / n, pz = z0 + dz * s / n;
      for (let oi = -1; oi <= 1; oi++) for (let oj = -1; oj <= 1; oj++) {
        const g = grid.get((Math.floor(px / CELL) + oi) * 1000 + Math.floor(pz / CELL) + oj); if (!g) continue;
        for (const b of g) {
          if (seen.has(b) || b.h < y) continue; seen.add(b);
          let t0 = 0, t1 = 1, miss = false;
          for (const [p, d, lo, hi] of [[x0, dx, b.x0, b.x1], [z0, dz, b.z0, b.z1]]) {
            if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) { miss = true; break; } continue; }
            let a = (lo - p) / d, c = (hi - p) / d; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c);
          }
          if (!miss && t0 <= t1 && t0 <= 1 && (best === null || t0 < best)) best = t0;
        }
      }
    }
    return best;
  }
  const paved = {};
  function pave(x0, z0, x1, z1) { const k = blockIdx(xs, (x0 + x1) / 2) + ',' + blockIdx(zs, (z0 + z1) / 2); (paved[k] = paved[k] || []).push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]); }
  const lamps = [], potholes = [], chargers = [], restaurants = [], houses = [], loops = [], parked = [], dogs = [], blocks = [], signals = [], hangouts = [];
  const places = {shops:[]};
  let home = null;

  function tree(x, z, y = .15, s = 1, kind) {
    prop(kind || (R() < .5 ? 'oak' : 'maple'), x, y, z, R() * 6.28, s * (.85 + R() * .3), G.jit(R, [1, 1, 1], .25));
    solidC(x, z, .5, .5, 4, 'tree');
  }
  const bush = (x, z) => prop('bush', x, .15, z, R() * 6.28, .8 + R() * .5, G.jit(R, [1, 1, 1], .3));
  function lampPost(x, z, dx, dz, dbl = false) {
    prop(dbl ? 'lamp2' : 'lamp', x, .15, z, Math.atan2(dx, dz));
    solidC(x, z, .3, .3, 6, 'pole');
    lamps.push([x + dx * 1.75, 6.0, z + dz * 1.75]); if (dbl) lamps.push([x - dx * 1.75, 6.0, z - dz * 1.75]);
  }
  function car(x, z, ry, type, color) {
    parked.push({ x, z, ry, type, color }); const w = 1.95, l = type === 'pickup' || type === 'van' || type === 'amb' ? 5.6 : 4.7;
    const vert = Math.abs(Math.sin(ry)) > .5; solidC(x, z, vert ? l : w, vert ? w : l, 1.6, 'car');
  }
  const CAR_COLORS = ['#e9e9e6', '#151619', '#9ea3a8', '#5a5e63', '#6e1b1b', '#1b2a4a', '#4b1e26', '#2f4a3a', '#a8a08c', '#2c5a8a', '#8c3a1a'];
  const CAR_TYPES = ['sedan', 'sedan', 'suv', 'suv', 'pickup', 'hatch'];
  const COLOR_NAMES = { '#e9e9e6': 'white', '#151619': 'black', '#9ea3a8': 'silver', '#5a5e63': 'gray', '#6e1b1b': 'red', '#1b2a4a': 'navy', '#4b1e26': 'maroon', '#2f4a3a': 'green', '#a8a08c': 'tan', '#2c5a8a': 'blue', '#8c3a1a': 'orange' };
  const TYPE_NAMES = { sedan: 'sedan', suv: 'SUV', pickup: 'pickup truck', hatch: 'hatchback' };
  const randCar = (x, z, ry) => car(x, z, ry, G.pick(R, CAR_TYPES), G.pick(R, CAR_COLORS));

  /* ---------- roads ---------- */
  function roads() {
    for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) {
      const x = xs[i], z = zs[j], mb = ch(x + 1, z + 1);
      mat(mb, MT.asphalt, () => mb.flat(x - XW[i], z - ZW[j], x + XW[i], z + ZW[j], .02, pal.asph));
      if (R() < .3) mb.disc(x + (R() - .5) * 6, .03, z + (R() - .5) * 6, .45, 8, pal.pole);
      if (XW[i] > 7 || ZW[j] > 7) signalAt(i, j);
    }
    for (let i = 0; i <= NX; i++) for (let j = 0; j < NZ; j++) seg(xs[i], zs[j] + ZW[j], xs[i], zs[j + 1] - ZW[j + 1], true, XW[i]);
    for (let j = 0; j <= NZ; j++) for (let i = 0; i < NX; i++) seg(xs[i] + XW[i], zs[j], xs[i + 1] - XW[i + 1], zs[j], false, ZW[j]);
  }
  /* signal poles on the near-right corner of each approach, heads over the lanes */
  function signalAt(i, j) {
    const x = xs[i], z = zs[j], sig = { i, j, x, z, key: i * 100 + j, off: (i * 7 + j * 13) % 30, heads: [] };
    for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const r = [-d[1], d[0]], own = d[0] ? ZW[j] : XW[i], cross = d[0] ? XW[i] : ZW[j];
      const px = x - d[0] * (cross + 1.6) + r[0] * (own + 1.3), pz = z - d[1] * (cross + 1.6) + r[1] * (own + 1.3);
      const hx = px - r[0] * (own * .55 + 1.3), hz = pz - r[1] * (own * .55 + 1.3);
      const mb = ch(px, pz);
      mat(mb, MT.paint, () => { mb.cyl(px, .15, pz, .13, 6.4, 10, C('#4a4d52')); mb.bar([px, 6.1, pz], [hx, 6.1, hz], .1, .1, C('#4a4d52')); });
      solidC(px, pz, .35, .35, 6, 'pole');
      const ry = Math.atan2(-d[0], -d[1]);
      prop('sig', hx, 5.0, hz, ry);
      sig.heads.push({ x: hx, y: 5.0, z: hz, ry, axis: d[0] ? 'x' : 'z' });
    }
    signals.push(sig);
  }
  function seg(x0, z0, x1, z1, ns, hw) {
    const mb = ch((x0 + x1) / 2, (z0 + z1) / 2), len = ns ? z1 - z0 : x1 - x0, blvd = hw > 7;
    if (len < 4) return;
    const along = (t, off) => ns ? [x0 + off, z0 + t] : [x0 + t, z0 + off];
    const rect = (t0, t1, o0, o1, y, c, e) => { const a = along(t0, o0), b = along(t1, o1); mb.flat(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), y, c, e); };
    mb.mat = MT.asphalt;
    rect(0, len, -hw, hw, .02, pal.asph);
    for (let k = 0; k < (blvd ? 5 : 3); k++) if (R() < .6) { const t = R() * (len - 8) + 4, o = (R() - .5) * hw * 1.4; rect(t, t + 2 + R() * 4, o, o + 1 + R() * 2.5, .024, R() < .5 ? pal.patch : C('#313338')); }
    mb.mat = 0;
    if (blvd) {
      // raised median with double street lights, dashed lane lines
      mat(mb, MT.concrete, () => { const a = along(5, -.7), b = along(len - 5, .7); mb.box((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]), .16, Math.abs(b[1] - a[1]), pal.curb); });
      for (let t = 18; t < len - 10; t += 30) { const [lx, lz] = along(t, 0); lampPost(lx, lz, ns ? 1 : 0, ns ? 0 : 1, true); }
      for (const o of [-4.5, 4.5]) for (let t = 6; t < len - 6; t += 6) rect(t, t + 3, o - .07, o + .07, .028, pal.line);
    } else { rect(4, len - 4, -.22, -.1, .028, pal.yel); rect(4, len - 4, .1, .22, .028, pal.yel); }
    // Rubber streaks near the stop lines, reflector studs and drain grates.
    for(const side of [-1,1]){
      const off=side*(hw-1.8);
      for(let j=0;j<2;j++){
        const t=side<0?7:len-17, q=off-side*(.7+1.45*j);
        rect(t,t+10,q-.08,q+.08,.026,C('#232429'));
      }
      const a=side>0?len-7:6, edge=side*(hw-.42);
      rect(a,a+1.1,edge-.29,edge+.29,.027,C('#101318'));
      for(let j=0;j<8;j++)rect(a+.14*j,a+.14*j+.047,edge-.28,edge+.28,.029,C('#596063'));
    }
    for(let t=10;t<len-6;t+=7){
      const off=blvd?.89:0;
      rect(t,t+.13,off-.08,off+.08,.034,C('#ffc356'),.53);
    }
    // crosswalks, and stop lines on the lanes arriving at each end (traffic keeps right)
    for (const [t0, dir] of [[0, 1], [len, -1]]) {
      for (let o = -hw + .6; o < hw - .4; o += 1.1) rect(t0 + dir * .6, t0 + dir * 3, o, o + .55, .027, pal.line);
      const pos = (dir === 1) === ns ? 1 : -1, lane = pos > 0 ? [.5, hw - .3] : [-hw + .3, -.5];
      rect(t0 + dir * 3.4, t0 + dir * 3.9, lane[0], lane[1], .027, pal.line);
    }
    // potholes in the lanes
    const n = R() < .35 ? 0 : R() < .6 ? 1 : 2;
    for (let k = 0; k < n; k++) {
      const t = 8 + R() * (len - 16), o = (R() < .5 ? -1 : 1) * (1.4 + R() * (hw - 2.8)), [px, pz] = along(t, o), r = .45 + R() * .35;
      mb.disc(px, .026, pz, r + .18, 9, C('#3d3e42'), 0, R); mb.disc(px, .03, pz, r, 9, C('#121214'), 0, R);
      potholes.push({ x: px, z: pz, r });
    }
    for (const f of [.28, .74]) { const side = (f < .5 ? 1 : -1), [lx, lz] = along(len * f, side * (hw + .7)); lampPost(lx, lz, ns ? -side : 0, ns ? 0 : -side); }
    // power lines on one side of ordinary streets
    if (!blvd) {
      const side = -1, poles = [];
      for (let t = 9; t < len - 5; t += 29) { const [px, pz] = along(t, side * (hw + 2.4)); prop(R() < .25 ? 'tpoleT' : 'tpole', px, .15, pz, ns ? 0 : Math.PI / 2); solidC(px, pz, .35, .35, 9, 'pole'); poles.push([px, pz]); }
      const wc = C('#1a1a1a');
      for (let k = 1; k < poles.length; k++) for (const o of [-1, 0, 1]) {
        const a = poles[k - 1], b = poles[k], ox = ns ? o : 0, oz = ns ? 0 : o;
        mb.wire([a[0] + ox, 8.5, a[1] + oz], [b[0] + ox, 8.5, b[1] + oz], .55, wc, .025);
      }
    }
    for (let k = 0; k < (blvd ? 3 : 2); k++) if (R() < .55) { const side = R() < .5 ? 1 : -1, [tx, tz] = along(12 + R() * (len - 24), side * (hw + 1.6)); tree(tx, tz, .15, .85); }
    for (let k = 0; k < 2; k++) if (R() < .25) { const side = R() < .5 ? 1 : -1, [hx, hz] = along(5 + R() * (len - 10), side * (hw + .6)); prop('hydrant', hx, .15, hz, R() * 6.28); solidC(hx, hz, .3, .3, .7, 'hydrant'); }
    // cars parked along the curb, clear of corners and lamp posts
    const co = blvd ? 9.4 : 4.9;
    for (const side of [-1, 1]) for (let t = 16; t < len - 16; t += 6.2) if (R() < (blvd ? .15 : .22)) {
      const [cx, cz] = along(t, side * co), ry = ns ? (side > 0 ? Math.PI : 0) : (side > 0 ? Math.PI / 2 : -Math.PI / 2);
      if (lamps.some(l => Math.abs(l[0] - cx) < 3.5 && Math.abs(l[2] - cz) < 3.5)) continue;
      randCar(cx, cz, ry); t += 3;
    }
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
    for (let x = x0 + 3; x < x1 - 1; x += 3) { mb.flat(x, z0 + .3, x + .06, z0 + SW, h + .002, pal.curb); mb.flat(x, z1 - SW, x + .06, z1 - .3, h + .002, pal.curb); }
    mb.mat = 0;
    loops.push([x0 + 1.5, z0 + 1.5, x1 - 1.5, z1 - 1.5]);
  }

  /* ---------- houses: two rows with an alley ---------- */
  const SIDING = ['#c9b79c', '#8fa3ad', '#b5655a', '#d9d4c7', '#6f7f62', '#a88d6b', '#7a6a8a', '#e0c98f', '#9aa38f', '#c4a7a0'];
  const ROOFS = ['#3b3a3a', '#4a3328', '#2f3a44', '#5a4a3a', '#43403a'];
  const BREEDS = ['pit bull', 'German shepherd', 'chihuahua', 'rottweiler', 'lab', 'husky', 'boxer'];
  function houseBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), zm = (z0 + z1) / 2, w = x1 - x0 - 2 * SW, n = Math.max(2, Math.round(w / 14.5)), lw = w / n;
    mat(mb, MT.grass, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .15, pal.grass));
    mat(mb, MT.asphalt, () => mb.flat(x0 + SW, zm - 2.5, x1 - SW, zm + 2.5, .156, pal.alley));
    pave(x0 + SW, zm - 2.5, x1 - SW, zm + 2.5);
    for (let k = 0; k < 3; k++) { const x = x0 + SW + 4 + R() * (w - 8), z = zm + (R() < .5 ? -2 : 2);
      prop('bin', x, .15, z, R() * .4, 1, R() < .5 ? C('#2e4d2e') : C('#30343a')); solidC(x, z, .7, .7, 1.1, 'bin'); }
    // alley power line
    const pz = zm + 2.2, poles = [];
    for (let x = x0 + SW + 6; x < x1 - SW - 3; x += 26) { prop('tpole', x, .15, pz, Math.PI / 2); solidC(x, pz, .35, .35, 9, 'pole'); poles.push(x); }
    for (let k = 1; k < poles.length; k++) for (const o of [-1, 0, 1]) mb.wire([poles[k - 1], 8.5, pz + o], [poles[k], 8.5, pz + o], .5, C('#1a1a1a'), .025);
    for (const f of [-1, 1]) {
      const zf = f < 0 ? z0 + SW : z1 - SW, zb = f < 0 ? zm - 2.5 : zm + 2.5, street = f < 0 ? EWN[bj] : EWN[bj + 1];
      for (let k = 0; k < n; k++) makeHouse(mb, x0 + SW + k * lw, x0 + SW + (k + 1) * lw, zf, zb, f, street, (bi + 1) * 100 + k * 8 + (f < 0 ? 2 : 1), k);
    }
    if (bj >= 4 && R() < .6) hangouts.push({ x: x0 + SW + lw * (.5 + Math.floor(R() * n)), z: zm, crew: 'south', kind: 'alley' });
  }
  function makeHouse(mb, lx0, lx1, zf, zb, f, street, num, k) {
    const s = -f, lw = lx1 - lx0, driveLeft = R() < .5, hw = Math.min(8.4, lw - 5.4), hd = 8;
    const hx = driveLeft ? lx1 - .9 - hw / 2 : lx0 + .9 + hw / 2, dx = driveLeft ? lx0 + 2.2 : lx1 - 2.2;
    const hz = zf + s * (7 + hd / 2), front = zf + s * 7;
    const sid = C(G.pick(R, SIDING)), roof = C(G.pick(R, ROOFS));
    const brick = R() < .25, trimC = C(G.pick(R, ['#ecebe4', '#f2efe6', '#3a3a3a', '#e8e0cc']));
    mat(mb, MT.concrete, () => mb.box(hx, .15, hz, hw + .2, .5, hd + .2, C('#77736b')));
    mat(mb, brick ? MT.brick : MT.siding, () => mb.box(hx, .15, hz, hw, 3.05, hd, brick ? C(G.pick(R, ['#8a4a36', '#9a5a40', '#7a4232'])) : sid));
    for (const cx of [-1, 1]) for (const cz of [-1, 1]) mb.box(hx + cx * (hw / 2 - .05), .6, hz + cz * (hd / 2 - .05), .16, 2.6, .16, trimC);
    const rh = 1.7 + R() * .6;
    mat(mb, MT.shingle, () => mb.gable(hx, 3.2, hz, hw + 1.1, rh, hd + 1.2, roof));
    mb.box(hx, 3.06, hz, hw + 1.1, .16, hd + 1.2, trimC);
    if (R() < .5) mat(mb, MT.brick, () => mb.box(hx + (R() - .5) * hw * .6, 3.2, hz + s * 1.2, .7, rh + .6, .7, C('#7a4434')));
    solidC(hx, hz, hw, hd, 4, 'house');
    const doorX = hx + (R() < .5 ? -1.8 : 1.8), dF = front - s * .06, outRy = s > 0 ? Math.PI : 0;
    mat(mb, MT.wood, () => mb.box(doorX, .65, dF, 1.0, 2.1, .1, C(G.pick(R, ['#3b2a1e', '#5a1f1a', '#1e2a3a', '#e8e4da', '#2a4a3a']))));
    mb.box(doorX, .65, front - s * .03, 1.24, 2.25, .08, trimC);
    mb.sphere(doorX + .35, 1.65, dF - s * .06, .035, .035, .035, C('#d8b84a'), 6, 4);
    mat(mb, MT.concrete, () => { mb.box(doorX, .15, front - s * 1.0, 3.2, .45, 2.0, C('#8a867e')); mb.box(doorX, .15, front - s * 2.2, 1.6, .25, .5, C('#8a867e')); });
    mb.box(doorX, 2.85, front - s * 1.0, 3.4, .12, 2.2, trimC);
    for (const px of [-1.45, 1.45]) mb.cyl(doorX + px, .6, front - s * 1.9, .07, 2.25, 8, trimC);
    mb.sphere(doorX + .75, 2.4, front - s * .1, .07, .1, .07, pal.lamp, 8, 5, 1);
    // Porch balusters, gutters and inset door glass.
    for(const side of [-1,1]){
      const x=doorX+side*1.43;
      mb.box(x,1.39,front-s,.085,.07,1.86,trimC);
      for(let j=1;j<6;j++)mb.box(x,.6,front-s*j*.31,.042,.8,.042,trimC);
      mb.box(hx+side*(hw*.5-.1),.15,front-s*.09,.095,2.92,.1,trimC);
    }
    mat(mb,MT.glass,()=>mb.box(doorX,2.02,dF-s*.06,.68,.48,.025,pal.glass));
    mb.box(doorX,2.02,dF-s*.08,.034,.48,.02,trimC);
    mb.box(doorX,2.25,dF-s*.08,.68,.03,.02,trimC);
    const lit = R() < .6;
    const win = (wx, wz, ry, on) => prop(on ? 'winL' : 'win', wx, 1.15, wz, ry);
    for (const wx of [hx - hw * .33, hx + hw * .33]) if (Math.abs(wx - doorX) > 1.3) win(wx, front, outRy, lit && R() < .85);
    for (const sx of [-1, 1]) win(hx + sx * hw / 2, hz, sx > 0 ? Math.PI / 2 : -Math.PI / 2, lit && R() < .5);
    win(hx + (R() - .5) * 3, hz + s * hd / 2, outRy + Math.PI, lit && R() < .6);
    mat(mb, MT.concrete, () => mb.flat(dx - 1.6, Math.min(zf, zf + s * 15), dx + 1.6, Math.max(zf, zf + s * 15), .158, pal.conc));
    pave(dx - 1.6, zf, dx + 1.6, zf + s * 15);
    mat(mb, MT.concrete, () => mb.flat(doorX - .6, Math.min(zf, front - s * 2.4), doorX + .6, Math.max(zf, front - s * 2.4), .157, pal.conc));
    pave(doorX - .6, zf, doorX + .6, front - s * 1.6);
    if (R() < .6) { const tx = driveLeft ? lx1 - 3 : lx0 + 3; tree((tx + hx) / 2 + (R() - .5) * 2, zf + s * 3.4); }
    bush(hx - hw / 2 + .6, front - s * .7); bush(hx + hw / 2 - .6, front - s * .7);
    mb.cyl(dx + (driveLeft ? 2 : -2), .15, zf + s * .4, .05, 1.0, 8, pal.wood); mat(mb, MT.paint, () => mb.rbox(dx + (driveLeft ? 2 : -2), 1.1, zf + s * .4, .24, .24, .48, C('#2a2a2c'), .5));
    const wood = R() < .6, fc = wood ? C(G.pick(R, ['#7a5a3c', '#8d6d4a', '#5d4632'])) : pal.chain;
    const fh = wood ? 1.8 : 1.3, zbk = hz + s * (hd / 2);
    mb.mat = wood ? MT.wood : MT.chain;
    if (k > 0) { mb.box(lx0, .15, (zbk + zb) / 2, .1, fh, Math.abs(zb - zbk), fc); solid(lx0 - .06, zbk, lx0 + .06, zb, fh, 'fence'); }
    const gate = lx0 + 3 + R() * (lw - 6.5);
    mb.box((lx0 + gate) / 2, .15, zb - s * .05, gate - lx0, fh, .1, fc); solid(lx0, zb - s * .1, gate, zb, fh, 'fence');
    mb.box((gate + 1.6 + lx1) / 2, .15, zb - s * .05, lx1 - gate - 1.6, fh, .1, fc); solid(gate + 1.6, zb - s * .1, lx1, zb, fh, 'fence');
    for (let px = lx0; px <= lx1 + .01; px += wood ? 2.4 : 3) mb.box(px, .15, zb - s * .05, .12, fh + .1, .12, fc.map(v => v * .8));
    mb.mat = 0;
    const cam = R() < .5, dog = R() < .35 ? G.pick(R, BREEDS) : null;
    if (cam) { mb.box(doorX - .7, 1.25, front - s * .1, .12, .2, .06, C('#111214')); mb.box(doorX - .7, 1.37, front - s * .14, .05, .04, .02, C('#3aa0ff'), 1); }
    let carInfo = null;
    if (R() < .65) { const color = G.pick(R, CAR_COLORS), type = G.pick(R, CAR_TYPES); carInfo = { color, type, name: COLOR_NAMES[color] + ' ' + TYPE_NAMES[type], x: dx, z: zf + s * 5.5, ry: s > 0 ? Math.PI : 0 }; }
    const sched = R() < .3 ? null : { out: 6.5 + R() * 3, back: 15.5 + R() * 4.5 };
    const yard = [Math.min(lx0, lx1) + .8, Math.min(zbk, zb) + .8, Math.max(lx0, lx1) - .8, Math.max(zbk, zb) - .8];
    if (dog) {
      const dhx = (lx0 + lx1) / 2 + (R() - .5) * (lw - 8), dhz = (zbk + zb) / 2;
      mat(mb, MT.wood, () => { mb.box(dhx, .15, dhz, 1.2, .8, 1.0, C('#8a6a48')); mb.gable(dhx, .95, dhz, 1.4, .5, 1.2, C('#5a3a2a')); }); solidC(dhx, dhz, 1.2, 1.0, 1, 'doghouse');
      dogs.push({ breed: dog, yard, x: (yard[0] + yard[2]) / 2, z: (yard[1] + yard[3]) / 2, h: 0, tx: 0, tz: 0, t: 0, bark: 0, size: { chihuahua: .45, lab: .9, husky: .9, boxer: .85, rottweiler: 1.05, 'German shepherd': 1, 'pit bull': .85 }[dog] });
    }
    houses.push({ id: houses.length, addr: num + ' ' + street, x: doorX, z: front - s * 2.4, cam, dog, car: carInfo, sched, lit, tier: carInfo && carInfo.type === 'suv' ? 2 : 1 });
  }

  /* ---------- storefront helper: lit sign, glass, door and awning on a wall facing +z (s=1) or -z (s=-1) ---------- */
  // Bake shop lettering into the chunk once, with one quad per lit scanline run.
  const sign = document.createElement('canvas');
  sign.width=200; sign.height=16;
  const ink=sign.getContext('2d',{willReadFrequently:true});
  function lettering(mb,cx,z,width,s,name) {
    ink.clearRect(0,0,200,16);
    ink.font='900 13px sans-serif';
    ink.fillText(name.toUpperCase(),0,13,198);
    const w=Math.min(199,Math.ceil(ink.measureText(name.toUpperCase()).width));
    const pix=ink.getImageData(0,0,200,16).data, unit=Math.min(width/w,.061);
    const point=(x,y)=>[cx+s*(x-w/2)*unit,4.1+(8-y)*unit,z];
    for(let y=0;y<16;y++) for(let x=0;x<w;x++) {
      if(pix[4*(y*200+x)+3]<105) continue;
      let start=x;
      while(x<w && pix[4*(y*200+x)+3]>=105) x++;
      mb.quad(point(start,y),point(x,y),point(x,y+1),point(start,y+1),[0,0,s],[1,.92,.75],.85);
    }
  }
  function storefront(mb, cx, fz, sw, s, name, hex, pickup = true) {
    const c = C(hex);
    mat(mb, MT.glass, () => mb.box(cx, .3, fz + s * .05, sw - 3, 2.5, .1, pal.glass, 1.75));
    mb.box(cx, .15, fz + s * .08, sw - 2.8, .3, .1, C('#2a2a2c'));
    mb.box(cx + sw / 2 - 1.2, .15, fz + s * .06, 1.1, 2.3, .1, C('#1a1c20'));
    mat(mb, MT.cloth, () => { const ac = c.map(v => v * .55); mb.quad([cx - sw / 2 + .3, 3.4, fz], [cx + sw / 2 - .3, 3.4, fz], [cx + sw / 2 - .3, 2.8, fz + s * 1.6], [cx - sw / 2 + .3, 2.8, fz + s * 1.6], [0, .94, .35 * s], ac); mb.box(cx, 2.55, fz + s * 1.6, sw - .6, .25, .04, ac); });
    mb.box(cx, 3.6, fz + s * .1, sw - 2.5, 1.0, .25, c, 1);
    mb.box(cx, 3.67, fz + s * .25, sw - 2.65, .86, .04, C('#141421'));
    lettering(mb,cx,fz+s*.29,sw-3,s,name);
    for(let dx=-sw/2+2;dx<sw/2-1.8;dx+=1.8) mb.box(cx+dx,.34,fz+s*.14,.065,2.4,.09,pal.dark);
    mb.box(cx,2.45,fz+s*.18,sw-3,.045,.045,c,1);
    for(let j=0;j<8;j++){
      const x=cx-sw/2+.53+j*(sw-.6)/8;
      mb.box(x,2.57,fz+s*1.628,(sw-.6)/16,.21,.028,C('#fff2ca'));
    }
    mb.box(cx,3.43,fz+s*.12,sw-.8,.052,.14,c,1);
    if(!pickup && ['Beauty Supply','Dollar Deals','Fresh Cutz'].includes(name))
      places.shops.push({x:cx,z:fz+s*2.6,name,type:name==='Dollar Deals'?'market':'style'});
    if (pickup) restaurants.push({ id: restaurants.length, name, color: hex, x: cx, z: fz + s * 2.6 });
  }
  const SHOPS = [['Big Mama\'s Wings', '#ff7a2e'], ['Lucky Wok', '#ff3a3a'], ['Tacos El Primo', '#36d17a'], ['Slice House', '#ffcf3a'],
    ['Burger Barn', '#ff9d2e'], ['Soul Kitchen', '#c46bff'], ['Pho 99', '#3ae0ff'], ['Crab Shack', '#ff5a7a'], ['Gyro King', '#4a8cff'],
    ['Waffle Spot', '#ffd27a'], ['Fish & Grits', '#5affd2'], ['Chicken Hut', '#ff6a3a'], ['Bayou Boil', '#ff4a9a'], ['Jerk Pit', '#9aff3a'], ['Donut Den', '#ff9ad2'], ['Sub Station', '#6affff']];
  const CORNER = [['Corner Mart', '#ffcf3a', true], ['Suds Laundry', '#3ae0ff', false], ['Fresh Cutz', '#ff3a6a', false], ['Cash Express', '#3aff7a', false],
    ['Phone Fix', '#c46bff', false], ['Beauty Supply', '#ff9ad2', false], ['Smoke & More', '#ffa13a', false], ['Quick Stop', '#ff5a3a', true], ['Dollar Deals', '#6affff', false]];
  let shopIdx = 0, cornerIdx = 0;
  function shopBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), bz0 = z0 + SW + 1, bz1 = bz0 + 14, bx0 = x0 + SW + 2, bx1 = x1 - SW - 2;
    mat(mb, MT.asphalt, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, pal.pave)); pave(x0 + SW, bz1, x1 - SW, z1 - SW);
    pave(x0 + SW, z0 + SW, bx0, z1 - SW); pave(bx1, z0 + SW, x1 - SW, z1 - SW);
    const stucco = C(G.pick(R, ['#cfc2a8', '#b9b2a6', '#d6cbb8', '#a99b88']));
    mat(mb, MT.concrete, () => { mb.box((bx0 + bx1) / 2, .15, (bz0 + bz1) / 2, bx1 - bx0, 5.6, bz1 - bz0, stucco); mb.box((bx0 + bx1) / 2, 5.75, (bz0 + bz1) / 2, bx1 - bx0 + .3, .5, bz1 - bz0 + .3, stucco.map(v => v * .8)); });
    mat(mb, MT.metal, () => { for (let x = bx0 + 8; x < bx1 - 6; x += 18) mb.box(x, 5.75, bz0 + 4, 2.2, 1.1, 1.6, C('#9a9ea2')); });
    solid(bx0, bz0, bx1, bz1, 6, 'building');
    const n = Math.max(2, Math.floor((bx1 - bx0) / 13.5)), sw = (bx1 - bx0) / n;
    for (let k = 0; k < n; k++) {
      const [name, hex] = SHOPS[shopIdx++ % SHOPS.length], cx = bx0 + sw * (k + .5);
      storefront(mb, cx, bz1, sw, 1, name, hex);
      if (k < n - 1) mb.box(bx0 + sw * (k + 1), .15, bz1 + .2, .3, 5.6, .4, stucco.map(v => v * .9));
    }
    for (let x = x0 + SW + 3; x < x1 - SW - 2; x += 3) { mb.flat(x, bz1 + 5.5, x + .12, bz1 + 10.5, .16, pal.line); mb.flat(x, z1 - SW - 6, x + .12, z1 - SW - 1, .16, pal.line); }
    for (let x = x0 + SW + 4.5; x < x1 - SW - 3; x += 3) { if (R() < .35) randCar(x, bz1 + 8, R() < .5 ? 0 : Math.PI); if (R() < .3) randCar(x, z1 - SW - 3.5, R() < .5 ? 0 : Math.PI); }
    lampPost((x0 + x1) / 2 - 12, bz1 + 13, 0, 1); lampPost((x0 + x1) / 2 + 12, bz1 + 13, 0, -1);
    for (const x of [bx0 - 1.2, bx1 + 1.2]) { mat(mb, MT.metal, () => mb.box(x, .15, bz0 + 2, 1.8, 1.4, 1.2, C('#2c4a6a'))); solidC(x, bz0 + 2, 1.8, 1.2, 1.5, 'dumpster'); }
  }
  /* corner stores right on the sidewalk, walk-up apartments behind */
  function cornerBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), w = x1 - x0 - 2 * SW, h = z1 - z0 - 2 * SW, fz = z1 - SW, bz0 = fz - 12;
    mat(mb, MT.asphalt, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, pal.pave)); pave(x0 + SW, z0 + SW, x1 - SW, bz0);
    const n = Math.max(2, Math.floor(w / 13)), sw = w / n, brickC = C(G.pick(R, ['#8a5a48', '#7a4a3a', '#9a8070', '#6a5a50']));
    mat(mb, MT.brick, () => mb.box((x0 + x1) / 2, .15, (bz0 + fz) / 2, w, 4.6, 12, brickC));
    mat(mb, MT.concrete, () => mb.box((x0 + x1) / 2, 4.75, (bz0 + fz) / 2, w + .3, .4, 12.3, C('#8a8680')));
    solid(x0 + SW, bz0, x1 - SW, fz, 5, 'building');
    for (let k = 0; k < n; k++) { const [name, hex, pick] = CORNER[cornerIdx++ % CORNER.length]; storefront(mb, x0 + SW + sw * (k + .5), fz, sw, 1, name, hex, pick); }
    hangouts.push({ x: x0 + SW + sw * .5 + 2, z: fz + 1.4, crew: bj <= 3 ? 'north' : 'south', kind: 'store' });
    if (h > 40) {
      const ax0 = x0 + SW + 2, ax1 = x1 - SW - 2, az0 = z0 + SW + 2, az1 = az0 + 12;
      mat(mb, MT.brick, () => mb.box((ax0 + ax1) / 2, .15, (az0 + az1) / 2, ax1 - ax0, 9.4, 12, C(G.pick(R, ['#7a4a3a', '#6a4a40', '#8a6050']))));
      mat(mb, MT.concrete, () => mb.box((ax0 + ax1) / 2, 9.55, (az0 + az1) / 2, ax1 - ax0 + .3, .4, 12.3, C('#8a8680')));
      solid(ax0, az0, ax1, az1, 10, 'building');
      for (let fl = 0; fl < 3; fl++) for (let x = ax0 + 2; x < ax1 - 1.5; x += 3.4) prop(R() < .45 ? 'awinL' : 'awin', x, 1.0 + fl * 3.1, az1, 0);
      mat(mb, MT.concrete, () => { mb.box((ax0 + ax1) / 2, .15, az1 + 1, 3, .5, 2, pal.conc); mb.box((ax0 + ax1) / 2, .15, az1 + 2.2, 2.4, .3, .6, pal.conc); });
      for (let x = ax0 + 3; x < ax1 - 2; x += 3) mb.flat(x, az1 + 4, x + .12, az1 + 9, .16, pal.line);
      for (let x = ax0 + 4.5; x < ax1 - 3; x += 3) if (R() < .4) randCar(x, az1 + 6.5, R() < .5 ? 0 : Math.PI);
    }
    lampPost(x0 + SW + 4, fz - 14, 1, 0);
  }

  /* ---------- apartments ---------- */
  function aptBlock(bi, bj, x0, z0, x1, z1, isHome) {
    const mb = ch(x0 + 1, z0 + 1);
    mat(mb, MT.asphalt, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, pal.pave)); pave(x0 + SW, z0 + SW, x1 - SW, z1 - SW);
    const brick = C(G.pick(R, ['#7a4a3a', '#8a5c48', '#6a5a50', '#9a8a78']));
    const blds = [[x0 + SW + 3, z0 + SW + 3, x1 - SW - 3, z0 + SW + 15, 0], [x1 - SW - 15, z0 + SW + 20, x1 - SW - 3, z1 - SW - 4, 1]];
    for (const [a, b, c, d, bidx] of blds) {
      mat(mb, MT.brick, () => mb.box((a + c) / 2, .15, (b + d) / 2, c - a, 9.6, d - b, brick));
      mat(mb, MT.concrete, () => mb.box((a + c) / 2, 9.75, (b + d) / 2, c - a + .3, .4, d - b + .3, C('#8a8680')));
      solid(a, b, c, d, 10, 'building');
      for (let fl = 0; fl < 3; fl++) {
        const y = 1.0 + fl * 3.1;
        if (bidx === 0) for (let x = a + 2; x < c - 1.5; x += 3.4) { prop(R() < .5 ? 'awinL' : 'awin', x, y, d, 0); prop(R() < .4 ? 'awinL' : 'awin', x, y, b, Math.PI); }
        else for (let z = b + 2; z < d - 1.5; z += 3.4) prop(R() < .5 ? 'awinL' : 'awin', a, y, z, -Math.PI / 2);
        if (fl > 0 && bidx === 0) mb.box((a + c) / 2, y - .4, d + .7, c - a, .12, 1.4, C('#5a5a5a'));
      }
    }
    for (let x = x0 + SW + 4; x < x1 - SW - 18; x += 3) { mb.flat(x, z1 - SW - 7, x + .12, z1 - SW - 1.5, .16, pal.line); if (R() < .4) randCar(x + 1.5, z1 - SW - 4.2, R() < .5 ? 0 : Math.PI); }
    lampPost(x0 + 22, z0 + 34, 1, 0);
    if (isHome) {
      const hx = x0 + SW + 10, hz = z0 + SW + 15;
      mb.box(hx, .15, hz + .06, 1.1, 2.2, .1, C('#3a2a20'));
      mb.box(hx, 2.5, hz + .1, .2, .2, .1, pal.lamp, 1);
      mb.box(hx + 2.4, .15, hz + 1.2, .35, 1.3, .3, C('#d8d8d2')); mb.box(hx + 2.4, 1.0, hz + 1.38, .2, .25, .04, C('#3aff8a'), 1);
      solidC(hx + 2.4, hz + 1.2, .35, .3, 1.3, 'charger');
      home = { x: hx, z: hz + 2.2 };
      chargers.push({ x: hx + 2.4, z: hz + 2.2, price: 0, name: 'Home' });
    } else hangouts.push({ x: (x0 + x1) / 2, z: z1 - SW - 10, crew: bj <= 3 ? 'north' : 'south', kind: 'lot' });
  }
  /* ---------- the projects: three brick buildings around a courtyard ---------- */
  function projectsBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    mat(mb, MT.grass, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .15, C('#4a5a32')));
    const brick = C(G.pick(R, ['#7a3e30', '#6e4436']));
    const B = [[x0 + SW + 2, z0 + SW + 2, x1 - SW - 2, z0 + SW + 13, 'n'], [x0 + SW + 2, z0 + SW + 18, x0 + SW + 13, z1 - SW - 8, 'w'], [x1 - SW - 13, z0 + SW + 18, x1 - SW - 2, z1 - SW - 8, 'e']];
    for (const [a, b, c, d, side] of B) {
      mat(mb, MT.brick, () => mb.box((a + c) / 2, .15, (b + d) / 2, c - a, 9.6, d - b, brick));
      mat(mb, MT.concrete, () => mb.box((a + c) / 2, 9.75, (b + d) / 2, c - a + .3, .4, d - b + .3, C('#7a7670')));
      solid(a, b, c, d, 10, 'building');
      for (let fl = 0; fl < 3; fl++) { const y = 1.0 + fl * 3.1;
        if (side === 'n') for (let x = a + 2; x < c - 1.5; x += 3.2) { prop(R() < .4 ? 'awinL' : 'awin', x, y, d, 0); prop(R() < .3 ? 'awinL' : 'awin', x, y, b, Math.PI); }
        else for (let z = b + 2; z < d - 1.5; z += 3.2) { const fx = side === 'w' ? c : a; prop(R() < .4 ? 'awinL' : 'awin', fx, y, z, side === 'w' ? Math.PI / 2 : -Math.PI / 2); }
      }
      mb.box(side === 'n' ? cx : side === 'w' ? c + .05 : a - .05, .15, side === 'n' ? d + .05 : (b + d) / 2, side === 'n' ? 1.2 : .1, 2.2, side === 'n' ? .1 : 1.2, C('#2a2420'));
    }
    mat(mb, MT.concrete, () => { mb.flat(cx - 1.5, z0 + SW + 13, cx + 1.5, z1 - SW, .158, pal.conc); mb.flat(x0 + SW + 13, cz - 1.5, x1 - SW - 13, cz + 1.5, .158, pal.conc); mb.flat(cx - 7, cz + 4, cx + 7, cz + 14, .16, C('#4a5058')); });
    pave(cx - 1.5, z0 + SW + 13, cx + 1.5, z1 - SW); pave(x0 + SW + 13, cz - 1.5, x1 - SW - 13, cz + 1.5); pave(cx - 7, cz + 4, cx + 7, cz + 14);
    mat(mb, MT.chrome, () => { mb.cyl(cx, .15, cz + 14.6, .08, 3.2, 8, pal.pole); mb.box(cx, 2.9, cz + 14.3, 1.6, 1.0, .08, pal.white); }); mb.box(cx, 3.0, cz + 13.95, .5, .04, .5, pal.hoop); solidC(cx, cz + 14.6, .2, .2, 3, 'pole');
    for (const bx of [-8, 8]) { mat(mb, MT.wood, () => mb.box(cx + bx, .15, cz - 4, 2, .5, .6, pal.wood)); solidC(cx + bx, cz - 4, 2, .6, .6, 'bench'); }
    for (const zz of [cz - 8, cz - 12]) { mb.cyl(x0 + SW + 16, .15, zz, .05, 2.2, 6, pal.pole); mb.cyl(x1 - SW - 16, .15, zz, .05, 2.2, 6, pal.pole); mb.wire([x0 + SW + 16, 2.2, zz], [x1 - SW - 16, 2.2, zz], .3, C('#cccccc'), .015); }
    for (const x of [x0 + SW + 4, x1 - SW - 4]) { mat(mb, MT.metal, () => mb.box(x, .15, z1 - SW - 4, 1.8, 1.4, 1.2, C('#3a5a3a'))); solidC(x, z1 - SW - 4, 1.8, 1.2, 1.5, 'dumpster'); }
    for (let k = 0; k < 6; k++) tree(x0 + SW + 16 + R() * (x1 - x0 - 38), z1 - SW - 3 - R() * 3, .15, .9);
    lampPost(cx - 5, cz, 1, 0); lampPost(cx + 5, cz + 8, -1, 0);
    hangouts.push({ x: cx, z: cz + 2, crew: bj <= 3 ? 'north' : 'south', kind: 'projects' }, { x: cx + 4, z: cz + 10, crew: bj <= 3 ? 'north' : 'south', kind: 'court' });
  }

  /* ---------- gas station with EV chargers ---------- */
  function gasBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2 + 2;
    mat(mb, MT.concrete, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, C('#6a6c6e'))); pave(x0 + SW, z0 + SW, x1 - SW, z1 - SW);
    for (const [px, pz] of [[-8, -4], [8, -4], [-8, 6], [8, 6]]) { mb.box(cx + px, .15, cz + pz, .45, 5, .45, pal.white); solidC(cx + px, cz + pz, .45, .45, 5, 'pillar'); }
    mb.box(cx, 5.1, cz + 1, 20, .7, 14, pal.white); mb.box(cx, 5.05, cz + 1, 19, .06, 13, C('#f4f4ff'), 1);
    mb.box(cx, 5.2, cz - 6.05, 20, .5, .1, C('#d02a2a'), 1);
    lamps.push([cx - 5, 4.6, cz + 1], [cx + 5, 4.6, cz + 1]);
    for (const px of [-4, 4]) { mb.box(cx + px, .15, cz + 1, 1.0, 1.7, .6, C('#c9c9c4')); mb.box(cx + px, 1.1, cz + 1.31, .6, .35, .02, C('#40ff9a'), .8); solidC(cx + px, cz + 1, 1, .6, 1.8, 'pump'); }
    const sz0 = z0 + SW + 1;
    mat(mb, MT.concrete, () => mb.box(cx, .15, sz0 + 4, 24, 4.2, 8, C('#d6d0c4'))); solid(cx - 12, sz0, cx + 12, sz0 + 8, 5, 'building');
    mat(mb, MT.glass, () => mb.box(cx, .4, sz0 + 8.05, 16, 2.4, .1, pal.glass, 1.8));
    mb.box(cx, 3.5, sz0 + 8.15, 14, .7, .2, C('#ff3a3a'), 1);
    const ex = x1 - SW - 5;
    for (const dz of [-4, 2]) {
      mb.box(ex + 2.5, .15, cz + dz, .5, 1.6, .4, C('#e8e8ea')); mb.box(ex + 2.5, 1.1, cz + dz - .21, .3, .4, .02, C('#3ab4ff'), 1);
      mb.flat(ex - 2, cz + dz - 1.2, ex + 2, cz + dz + 1.2, .16, C('#2a5a8a'));
      solidC(ex + 2.5, cz + dz, .5, .4, 1.6, 'charger');
      chargers.push({ x: ex, z: cz + dz, price: .25, name: 'QuikCharge' });
    }
    lampPost(x0 + 10, z1 - 8, 1, 0);
    hangouts.push({ x: cx - 9, z: sz0 + 10.5, crew: bj <= 3 ? 'north' : 'south', kind: 'gas' });
  }

  /* ---------- park ---------- */
  function parkBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rr = Math.min(x1 - x0, z1 - z0) / 2 - 10;
    mat(mb, MT.grass, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .15, pal.grass2));
    const r0 = rr - 1.2, r1 = rr + 1.2;
    mb.mat = MT.concrete;
    for (let i = 0; i < 28; i++) {
      const a0 = i / 28 * Math.PI * 2, a1 = (i + 1) / 28 * Math.PI * 2;
      mb.quad([cx + Math.cos(a0) * r0, .158, cz + Math.sin(a0) * r0], [cx + Math.cos(a1) * r0, .158, cz + Math.sin(a1) * r0], [cx + Math.cos(a1) * r1, .158, cz + Math.sin(a1) * r1], [cx + Math.cos(a0) * r1, .158, cz + Math.sin(a0) * r1], [0, 1, 0], pal.conc);
    }
    mb.mat = 0;
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr; pave(x - 1.8, z - 1.8, x + 1.8, z + 1.8); }
    mat(mb, MT.concrete, () => { mb.flat(cx - 1.2, z0 + SW, cx + 1.2, cz - r0, .158, pal.conc); mb.flat(cx - 1.2, cz + r0, cx + 1.2, z1 - SW, .158, pal.conc); });
    pave(cx - 1.2, z0 + SW, cx + 1.2, cz - r0 + 1); pave(cx - 1.2, cz + r0 - 1, cx + 1.2, z1 - SW);
    mat(mb, MT.asphalt, () => mb.flat(cx - 8, cz - 5, cx + 8, cz + 5, .16, C('#3a4a5a'))); pave(cx - 8, cz - 5, cx + 8, cz + 5);
    mb.flat(cx - .05, cz - 5, cx + .05, cz + 5, .165, pal.line);
    for (const sx of [-1, 1]) { const hx = cx + sx * 7.6; mat(mb, MT.chrome, () => mb.cyl(hx + sx * .5, .15, cz, .08, 3.2, 8, pal.pole)); mb.box(hx + sx * .3, 2.9, cz, .08, 1.0, 1.6, pal.white); mb.box(hx, 3.0, cz, .5, .04, .5, pal.hoop); solidC(hx + sx * .5, cz, .2, .2, 3, 'pole'); }
    for (let i = 0; i < 22; i++) { const a = R() * Math.PI * 2, d = rr + 3 + R() * 4; const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (Math.abs(x - cx) > 2.5 && Math.abs(z - cz) > 2.5 && x > x0 + 5 && x < x1 - 5 && z > z0 + 5 && z < z1 - 5) tree(x, z, .15, .9 + R() * .4, R() < .3 ? 'pine' : null); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + .4, x = cx + Math.cos(a) * (rr - 2.4), z = cz + Math.sin(a) * (rr - 2.4); mat(mb, MT.wood, () => mb.box(x, .15, z, 2, .5, .6, pal.wood, 0, -a + Math.PI / 2)); solidC(x, z, 1.4, 1.4, .6, 'bench'); }
    lampPost(cx + rr * .7, cz - rr * .7, -1, 0); lampPost(cx - rr * .7, cz + rr * .7, 1, 0);
    hangouts.push({ x: cx + 4, z: cz + 6.5, crew: bj <= 3 ? 'north' : 'south', kind: 'court' });
  }

  /* ---------- empty lot (one of them is where the plug parks) ---------- */
  function lotBlock(bi, bj, x0, z0, x1, z1, plug) {
    const mb = ch(x0 + 1, z0 + 1), w = x1 - x0, h = z1 - z0;
    mat(mb, MT.dirt, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .15, pal.dirt));
    mat(mb, MT.grass, () => { for (let i = 0; i < 14; i++) { const x = x0 + SW + 3 + R() * (w - 12), z = z0 + SW + 3 + R() * (h - 12); mb.disc(x, .153, z, 1.5 + R() * 2.5, 9, R() < .5 ? pal.grass : C('#5a6a34'), 0, R); } });
    for (let i = 0; i < 9; i++) bush(x0 + SW + 3 + R() * (w - 12), z0 + SW + 3 + R() * (h - 12));
    const fx0 = x0 + SW + .5, fx1 = x1 - SW - .5, fz0 = z0 + SW + .5, fz1 = z1 - SW - .5;
    mb.mat = MT.chain;
    const fence = (a, b, c, d) => { mb.box((a + c) / 2, .15, (b + d) / 2, Math.max(c - a, .06), 2.2, Math.max(d - b, .06), pal.chain); solid(a - .05, b - .05, c + .05, d + .05, 2.2, 'fence'); };
    fence(fx0, fz0, fx1, fz0); fence(fx0, fz0, fx0, fz1); fence(fx1, fz0, fx1, fz1);
    fence(fx0, fz1, (fx0 + fx1) / 2 - 3, fz1); fence((fx0 + fx1) / 2 + 3, fz1, fx1, fz1);
    for (let x = fx0; x <= fx1; x += 3) mb.cyl(x, .15, fz0, .05, 2.3, 4, pal.pole);
    mb.mat = 0;
    if (plug) {
      const px = (x0 + x1) / 2 + 6, pz = z1 - SW - 12;
      car(px, pz, Math.PI / 2, 'sedan', '#151619');
      mat(mb, MT.paint, () => mb.box(px - 2.75, 1.0, pz, .08, .9, 1.5, C('#151619')));
      places.plug = { x: px - 3.9, z: pz + .5, h: -Math.PI / 2 };
    } else {
      car(x0 + 22, z0 + 26, .7, 'sedan', '#6a4a2a');
      hangouts.push({ x: (x0 + x1) / 2 - 6, z: z1 - SW - 6, crew: bj <= 3 ? 'north' : 'south', kind: 'lot' });
    }
    for (let i = 0; i < 5; i++) mb.cyl(x0 + w * .6 + R() * 6, .15, z0 + h * .6 + R() * 6, .35, .25, 8, pal.dark);
    mb.box(x0 + w * .45, .15, z0 + h * .7, 1.9, .25, 1.4, C('#a8a090'), 0, .3);
  }

  /* ---------- police station ---------- */
  function policeBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), cx = (x0 + x1) / 2, bz0 = z0 + SW + 2, bz1 = bz0 + 14;
    mat(mb, MT.asphalt, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, pal.pave)); pave(x0 + SW, bz1, x1 - SW, z1 - SW);
    mat(mb, MT.concrete, () => mb.box(cx, .15, (bz0 + bz1) / 2, 38, 7.4, 14, C('#c8c4bb')));
    mat(mb, MT.brick, () => mb.box(cx, .15, (bz0 + bz1) / 2, 38.2, 1.2, 14.2, C('#6a4a3a')));
    mb.box(cx, 7.55, (bz0 + bz1) / 2, 38.4, .4, 14.4, C('#2a3a5a'));
    solid(cx - 19, bz0, cx + 19, bz1, 8, 'building');
    for (let fl = 0; fl < 2; fl++) for (let x = cx - 16; x <= cx + 16; x += 3.6) if (Math.abs(x - cx) > 3) prop(R() < .5 ? 'awinL' : 'awin', x, 1.6 + fl * 3, bz1, 0);
    mat(mb, MT.glass, () => mb.box(cx, .15, bz1 + .05, 4, 3, .1, pal.glass, 1.8));
    mb.box(cx, 3.4, bz1 + .5, 6, .2, 1.4, C('#2a3a5a'));
    mb.box(cx, 4.2, bz1 + .12, 9, .9, .2, C('#3a7aff'), 1);
    mb.box(cx, 4.2, bz1 + .25, 8, .4, .04, C('#ffffff'), 1);
    mat(mb, MT.chrome, () => mb.cyl(cx + 8, .15, bz1 + 3, .06, 9, 8, C('#c8c8c8'))); mb.box(cx + 8.85, 7.6, bz1 + 3, 1.6, 1.0, .02, C('#c82a2a')); solidC(cx + 8, bz1 + 3, .2, .2, 9, 'pole');
    for (let x = x0 + SW + 4; x < x1 - SW - 2; x += 3.2) mb.flat(x, bz1 + 6, x + .12, bz1 + 11, .16, pal.line);
    let k = 0; for (let x = x0 + SW + 5.6; x < x1 - SW - 3 && k < 4; x += 6.4, k++) car(x, bz1 + 8.5, Math.PI, 'police', '#ffffff');
    lampPost(x0 + 12, z1 - 6, 1, 0); lampPost(x1 - 12, z1 - 6, -1, 0);
    places.police = { x: cx, z: bz1 + 2.2, lot: { x: x1 - SW - 6, z: z1 - SW - 4 } };
  }
  /* ---------- hospital ---------- */
  function hospitalBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), cx = (x0 + x1) / 2, bz0 = z0 + SW + 2, bz1 = bz0 + 17;
    mat(mb, MT.asphalt, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, pal.pave)); pave(x0 + SW, bz1, x1 - SW, z1 - SW);
    mat(mb, MT.concrete, () => mb.box(cx, .15, (bz0 + bz1) / 2, 48, 12.5, 17, C('#e8e6e0')));
    solid(cx - 24, bz0, cx + 24, bz1, 13, 'building');
    for (let fl = 0; fl < 3; fl++) mat(mb, MT.glass, () => mb.box(cx, 1.2 + fl * 3.9, bz1 + .05, 46, 1.8, .1, C('#3a5a7a'), 1.5));
    mb.box(cx - 14, 6, bz1 + .15, 1.2, 4, .2, C('#ff2a2a'), 1); mb.box(cx - 14, 7.4, bz1 + .15, 4, 1.2, .2, C('#ff2a2a'), 1);
    mb.box(cx + 10, 3.6, bz1 + 2.6, 12, .3, 5, C('#d8d8d8')); for (const px of [-5.5, 5.5]) mb.cyl(cx + 10 + px, .15, bz1 + 4.8, .15, 3.5, 8, C('#d8d8d8'));
    mb.box(cx + 10, 3.95, bz1 + .2, 9, .7, .2, C('#ff3a2a'), 1);
    mat(mb, MT.glass, () => mb.box(cx + 10, .15, bz1 + .06, 5, 3, .1, pal.glass, 1.9));
    car(cx + 10, bz1 + 8, Math.PI / 2, 'amb', '#ffffff');
    for (let x = x0 + SW + 4; x < cx - 4; x += 3) { mb.flat(x, z1 - SW - 7, x + .12, z1 - SW - 1.5, .16, pal.line); if (R() < .45) randCar(x + 1.5, z1 - SW - 4.2, 0); }
    lampPost(x0 + 12, z1 - 9, 1, 0); lampPost(x1 - 8, z1 - 9, -1, 0);
    places.hospital = { x: cx + 10, z: bz1 + 3 };
  }
  /* ---------- motel ---------- */
  function motelBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), a = x0 + SW + 2, b = z0 + SW + 2, c = x1 - SW - 2;
    mat(mb, MT.asphalt, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, pal.pave)); pave(a + 9, b + 9, x1 - SW, z1 - SW); pave(x0 + SW, b + 27, x1 - SW, z1 - SW);
    const wall = C('#d8c8a8');
    mat(mb, MT.concrete, () => { mb.box((a + c) / 2, .15, b + 4.5, c - a, 6.4, 9, wall); mb.box(a + 4.5, .15, b + 18, 9, 6.4, 18, wall); });
    solid(a, b, c, b + 9, 7, 'building'); solid(a, b + 9, a + 9, b + 27, 7, 'building');
    mat(mb, MT.concrete, () => mb.box((a + c) / 2 + 4.5, 3.2, b + 10, c - a - 9, .2, 2, C('#a8a090')));
    for (let x = a + 10; x <= c - .5; x += 1.6) mb.bar([x, 3.4, b + 11], [x, 4.4, b + 11], .04, .04, C('#e8e8e8'));
    mb.bar([a + 9, 4.4, b + 11], [c, 4.4, b + 11], .06, .06, C('#e8e8e8'));
    for (let fl = 0; fl < 2; fl++) for (let x = a + 11; x < c - 1; x += 3.6) { mat(mb, MT.wood, () => mb.box(x, .15 + fl * 3.2, b + 9.05, 1, 2.1, .1, C('#7a3a2a'))); prop(R() < .55 ? 'awinL' : 'awin', x + 1.5, 1.0 + fl * 3.2, b + 9, 0); }
    for (let x = a + 11; x < c; x += 3.2) mb.flat(x, b + 14, x + .12, b + 19, .16, pal.line);
    for (let x = a + 12; x < c - 1; x += 3.2) if (R() < .5) randCar(x + 1.6, b + 16.5, Math.PI);
    const sx = c - 2, sz = z1 - SW - 3;
    mat(mb, MT.chrome, () => mb.cyl(sx, .15, sz, .15, 6.5, 8, pal.pole)); mb.box(sx, 6.2, sz, 4.2, 1.6, .4, C('#ff3aa8'), 1); mb.box(sx, 5.7, sz, 3, .3, .45, C('#3ae0ff'), 1); solidC(sx, sz, .3, .3, 6, 'pole');
    lamps.push([sx, 6.5, sz]);
    hangouts.push({ x: (a + c) / 2 + 6, z: b + 23, crew: 'north', kind: 'motel' });
  }
  /* ---------- church ---------- */
  function churchBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), cx = (x0 + x1) / 2, cz = z0 + SW + 20;
    mat(mb, MT.grass, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .15, pal.grass));
    mat(mb, MT.asphalt, () => mb.flat(x0 + SW, cz + 18, x1 - SW, z1 - SW, .156, pal.pave)); pave(x0 + SW, cz + 18, x1 - SW, z1 - SW);
    const wall = C('#e4dccb');
    mat(mb, MT.concrete, () => mb.box(cx, .15, cz, 14, 7, 26, wall));
    mat(mb, MT.shingle, () => mb.gable(cx, 7.15, cz, 15.2, 6, 27, C('#3a3434'), Math.PI / 2));
    mat(mb, MT.concrete, () => mb.box(cx, .15, cz + 14, 4.5, 15, 4.5, wall));
    mat(mb, MT.shingle, () => mb.xform(G.M4.T(cx, 15.15, cz + 14), () => mb.lathe([[3.4, 0], [.05, 6.5]], C('#3a3434'), 4)));
    mb.box(cx, 21.6, cz + 14, .12, 1.6, .12, C('#d8c070')); mb.box(cx, 22.5, cz + 14, .8, .12, .12, C('#d8c070'));
    solid(cx - 7, cz - 13, cx + 7, cz + 13, 8, 'building'); solid(cx - 2.25, cz + 11.75, cx + 2.25, cz + 16.25, 15, 'building');
    const glassCols = ['#c83a3a', '#3a6ac8', '#c8a03a', '#3ac86a'];
    for (const sxx of [-1, 1]) for (let z = cz - 10; z <= cz + 8; z += 4.5) mb.box(cx + sxx * 7.05, 2.0, z, .1, 3.4, 1.3, C(G.pick(R, glassCols)), .6);
    mat(mb, MT.wood, () => mb.box(cx, .15, cz + 16.3, 2.2, 3, .12, C('#5a2a1a')));
    mb.box(cx - 10, .15, z1 - SW - 1.5, 3.6, 1.6, .3, C('#e8e8e8')); mb.box(cx - 10, .6, z1 - SW - 1.33, 3.2, .8, .02, C('#1a2a4a'));
    for (let x = x0 + SW + 3; x < x1 - SW - 2; x += 3) mb.flat(x, z1 - SW - 7, x + .12, z1 - SW - 1.5, .16, pal.line);
    for (let k = 0; k < 6; k++) tree(x0 + SW + 2 + R() * 4, z0 + SW + 4 + k * 7, .15, 1, k % 2 ? 'pine' : null);
    lampPost(x1 - 8, cz + 22, -1, 0);
  }
  /* ---------- warehouses ---------- */
  function warehouseBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), h = z1 - z0;
    mat(mb, MT.concrete, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, C('#5e6064'))); pave(x0 + SW, z0 + SW, x1 - SW, z1 - SW);
    const a = x0 + SW + 4, c = x1 - SW - 4, b = z0 + SW + 4, d = b + Math.min(26, h - 24);
    const metal = C(G.pick(R, ['#8a9098', '#7a8a80', '#9a8a70', '#6a7a8a']));
    mat(mb, MT.metal, () => mb.box((a + c) / 2, .15, (b + d) / 2, c - a, 9, d - b, metal));
    mat(mb, MT.metal, () => mb.gable((a + c) / 2, 9.15, (b + d) / 2, c - a + .4, 1.4, d - b + .4, metal.map(v => v * .8)));
    solid(a, b, c, d, 10, 'building');
    mat(mb, MT.concrete, () => mb.box((a + c) / 2, .15, d + 1.5, c - a - 4, 1.2, 3, C('#7a7a7a')));
    for (let x = a + 4; x < c - 3; x += 7) { mat(mb, MT.metal, () => mb.box(x, 1.35, d + .06, 4, 4, .1, C('#c8c4b8'))); mb.box(x, 5.6, d + .4, .4, .3, .3, pal.lamp, 1); }
    const cc = ['#8a2a1a', '#1a4a7a', '#2a6a3a', '#c8a020', '#5a5a5a'];
    for (let k = 0; k < 4; k++) { const x = a + 2 + k * 7, z = z1 - SW - 8; mat(mb, MT.metal, () => mb.box(x, .15, z, 2.44, 2.6, 6.1, C(G.pick(R, cc)))); solidC(x, z, 2.44, 6.1, 2.8, 'container');
      if (R() < .5) mat(mb, MT.metal, () => mb.box(x, 2.75, z, 2.44, 2.6, 6.1, C(G.pick(R, cc)))); }
    for (let k = 0; k < 6; k++) mat(mb, MT.wood, () => mb.box(c - 6 + (k % 3) * 1.3, .15 + Math.floor(k / 3) * .15, z1 - SW - 10, 1.2, .14, 1.2, C('#9a7a50')));
    mb.mat = MT.chrome;
    mb.mat = MT.chain;
    const fx0 = x0 + SW + .6, fx1 = x1 - SW - .6, fz1 = z1 - SW - .6;
    const fence = (p, q, r, s) => { mb.box((p + r) / 2, .15, (q + s) / 2, Math.max(r - p, .06), 2.4, Math.max(s - q, .06), pal.chain); solid(p - .05, q - .05, r + .05, s + .05, 2.4, 'fence'); };
    fence(fx0, fz1, (fx0 + fx1) / 2 - 4, fz1); fence((fx0 + fx1) / 2 + 4, fz1, fx1, fz1);
    mb.mat = 0;
    for (const o of [.05, .25]) mb.wire([fx0, 2.6 + o, fz1], [(fx0 + fx1) / 2 - 4, 2.6 + o, fz1], .05, C('#888888'), .015);
    lampPost(x0 + 10, z1 - 12, 1, 0);
  }
  /* ---------- auto shop and junkyard ---------- */
  function autoBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), a = x0 + SW + 3, b = z0 + SW + 3;
    mat(mb, MT.dirt, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, C('#4a4640'))); pave(x0 + SW, z0 + SW, x1 - SW, z1 - SW);
    mat(mb, MT.metal, () => mb.box(a + 13, .15, b + 7, 26, 5.2, 14, C('#b8b0a0'))); solid(a, b, a + 26, b + 14, 6, 'building');
    for (let k = 0; k < 3; k++) { const x = a + 4.5 + k * 8.5; mat(mb, MT.metal, () => mb.box(x, k === 1 ? 3.35 : .15, b + 14.05, 5, k === 1 ? .4 : 3.6, .1, C('#d0ccc0'))); if (k === 1) mb.box(x, .15, b + 13.9, 5, 3.2, .05, C('#121214')); }
    places.shops.push({x:a+13,z:b+16.5,name:'Eastside Garage',type:'garage'});
    mb.box(a + 13, 4.4, b + 14.15, 10, .8, .2, C('#ffcf3a'), 1);
    for (let k = 0; k < 9; k++) { const x = x0 + SW + 6 + (k % 5) * 10, z = b + 22 + Math.floor(k / 5) * 9;
      car(x + R() * 2, z + R() * 2, R() * 6.28, G.pick(R, CAR_TYPES), G.pick(R, ['#5a4a3a', '#6a6a60', '#7a3a2a', '#3a4a5a', '#8a8a7a'])); }
    for (let k = 0; k < 8; k++) { const x = x1 - SW - 4 - (k % 2) * 1.6, z = b + 2 + Math.floor(k / 2) * 1.8; for (let t = 0; t < 4; t++) mb.cyl(x, .15 + t * .24, z, .33, .23, 10, pal.dark); solidC(x, z, .7, .7, 1, 'tires'); }
    mb.mat = MT.chain;
    const fz1 = z1 - SW - .6; mb.box((x0 + x1) / 2 - 8, .15, fz1, x1 - x0 - 2 * SW - 16, 2.2, .06, pal.chain); solid(x0 + SW, fz1 - .05, x1 - SW - 16, fz1 + .05, 2.2, 'fence');
    mb.mat = 0;
    lampPost(x1 - 10, z1 - 8, -1, 0);
  }
  /* ---------- fast food with a drive-thru ---------- */
  function fastFoodBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    mat(mb, MT.asphalt, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, pal.pave)); pave(x0 + SW, z0 + SW, x1 - SW, z1 - SW);
    mat(mb, MT.concrete, () => mb.box(cx, .15, cz, 16, 4.4, 12, C('#e8d8b8'))); mb.box(cx, 4.55, cz, 16.4, .7, 12.4, C('#c8241a'));
    solid(cx - 8, cz - 6, cx + 8, cz + 6, 5, 'building');
    storefront(mb, cx, cz + 6, 14, 1, 'Krown Burger', '#ffb31a');
    mat(mb, MT.glass, () => mb.box(cx + 8.05, 1.0, cz - 2, .1, 1.2, 1.6, pal.glass, 1.8));
    for (let z = z0 + SW + 2; z < z1 - SW - 2; z += 3) mb.flat(cx + 10.5, z, cx + 10.62, z + 1.5, .16, pal.line);
    mat(mb, MT.chrome, () => mb.cyl(x0 + SW + 3, .15, z1 - SW - 3, .2, 9, 10, pal.pole)); mb.box(x0 + SW + 3, 8.2, z1 - SW - 3, 4, 2.2, .5, C('#ffb31a'), 1); mb.box(x0 + SW + 3, 8.4, z1 - SW - 2.7, 3.2, .8, .05, C('#c8241a'), 1);
    solidC(x0 + SW + 3, z1 - SW - 3, .4, .4, 9, 'pole'); lamps.push([x0 + SW + 3, 8, z1 - SW - 3]);
    for (let x = x0 + SW + 6; x < cx - 9; x += 3) { mb.flat(x, z0 + SW + 2, x + .12, z0 + SW + 7, .16, pal.line); if (R() < .45) randCar(x + 1.5, z0 + SW + 4.5, Math.PI); }
  }

  /* ---------- boundary: tree line, wall, water tower and distant skyline ---------- */
  function border() {
    const ox = XW[0] + SW, ex = WX + XW[NX] + SW, oz = ZW[0] + SW, ez = WZ + ZW[NZ] + SW;
    for (let t = -ox; t < ex; t += 7) for (const z of [-oz - 3, ez + 3]) prop(R() < .6 ? 'pine' : 'oak', t + (R() - .5) * 3, 0, z + (R() - .5) * 2, R() * 6.28, 1.1 + R() * .5);
    for (let t = -oz; t < ez; t += 7) for (const x of [-ox - 3, ex + 3]) prop(R() < .6 ? 'pine' : 'oak', x + (R() - .5) * 2, 0, t + (R() - .5) * 3, R() * 6.28, 1.1 + R() * .5);
    for (const [a, b, c, d] of [[-ox, -oz, ex, -ZW[0]], [-ox, WZ + ZW[NZ], ex, ez], [-ox, -ZW[0], -XW[0], WZ + ZW[NZ]], [WX + XW[NX], -ZW[0], ex, WZ + ZW[NZ]]]) {
      const mb = ch((a + c) / 2, (b + d) / 2); mat(mb, MT.concrete, () => mb.box((a + c) / 2, 0, (b + d) / 2, c - a, .15, d - b, pal.walk));
    }
    solid(-ox - 3, -oz - 3, ex + 3, -oz, 6, 'wall'); solid(-ox - 3, ez, ex + 3, ez + 3, 6, 'wall');
    solid(-ox - 3, -oz, -ox, ez, 6, 'wall'); solid(ex, -oz, ex + 3, ez, 6, 'wall');
    for (let i = 0; i < 60; i++) {
      const a = i / 60 * Math.PI * 2, d = Math.max(WX, WZ) * .55 + 60 + R() * 70, x = WX / 2 + Math.cos(a) * d, z = WZ / 2 + Math.sin(a) * d;
      const mb = ch(x, z), w = 10 + R() * 16, h = 14 + R() * 46;
      mat(mb, MT.concrete, () => mb.box(x, 0, z, w, h, w, C(G.pick(R, ['#3a3f48', '#4a4a50', '#2e333b', '#545660']))));
      for (let y = 3; y < h - 2; y += 3.2) if (R() < .5) mb.box(x, y, z, w + .1, .8, w + .1, pal.glass, R() < .5 ? 1.6 : 0);
    }
    const tx = WX + 110, tz = -40, mb = ch(tx, tz);
    mat(mb, MT.metal, () => { for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) mb.cyl(tx + dx, 0, tz + dz, .3, 22, 6, C('#8a9098')); mb.sphere(tx, 26, tz, 7, 4.5, 7, C('#a8b0b8'), 16, 8); });
  }

  let ground;
  function build() {
    roads();
    for (let bj = 0; bj < NZ; bj++) for (let bi = 0; bi < NX; bi++) {
      const x0 = xs[bi] + XW[bi], x1 = xs[bi + 1] - XW[bi + 1], z0 = zs[bj] + ZW[bj], z1 = zs[bj + 1] - ZW[bj + 1], t = LAYOUT[bj][bi];
      rim(x0, z0, x1, z1);
      blocks.push({ bi, bj, t, x0, z0, x1, z1 });
      if (t === 'H' || t === 'h') houseBlock(bi, bj, x0, z0, x1, z1);
      else if (t === 'S') shopBlock(bi, bj, x0, z0, x1, z1);
      else if (t === 'C') cornerBlock(bi, bj, x0, z0, x1, z1);
      else if (t === 'A' || t === 'B') aptBlock(bi, bj, x0, z0, x1, z1, t === 'A');
      else if (t === 'J') projectsBlock(bi, bj, x0, z0, x1, z1);
      else if (t === 'G') gasBlock(bi, bj, x0, z0, x1, z1);
      else if (t === 'P') parkBlock(bi, bj, x0, z0, x1, z1);
      else if (t === 'X') policeBlock(bi, bj, x0, z0, x1, z1);
      else if (t === 'M') hospitalBlock(bi, bj, x0, z0, x1, z1);
      else if (t === 'T') motelBlock(bi, bj, x0, z0, x1, z1);
      else if (t === 'R') churchBlock(bi, bj, x0, z0, x1, z1);
      else if (t === 'W') warehouseBlock(bi, bj, x0, z0, x1, z1);
      else if (t === 'K') autoBlock(bi, bj, x0, z0, x1, z1);
      else if (t === 'F') fastFoodBlock(bi, bj, x0, z0, x1, z1);
      else lotBlock(bi, bj, x0, z0, x1, z1, bi === 7 && bj === 3);
    }
    border();
    const g = new G.MB(); g.mat = MT.grass; g.flat(-500, -500, WX + 500, WZ + 500, -.01, C('#2f4f22'));
    ground = g;
  }

  function surface(x, z) {
    const ox = XW[0] + SW, oz = ZW[0] + SW;
    if (x < -ox || z < -oz || x > WX + XW[NX] + SW || z > WZ + ZW[NZ] + SW) return 'grass';
    const i = nearIdx(xs, x), j = nearIdx(zs, z), ax = Math.abs(x - xs[i]), az = Math.abs(z - zs[j]);
    const inX = ax <= XW[i], inZ = az <= ZW[j];
    if (inX || inZ) {
      if (inX && !inZ && XW[i] > 7 && ax < .7) return 'walk';
      if (inZ && !inX && ZW[j] > 7 && az < .7) return 'walk';
      return 'road';
    }
    if (ax <= XW[i] + SW || az <= ZW[j] + SW) return 'walk';
    const pv = paved[blockIdx(xs, x) + ',' + blockIdx(zs, z)];
    if (pv) for (const r of pv) if (x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]) return 'pave';
    return 'grass';
  }
  const heightOf = s => s === 'road' ? .02 : .16;

  /* road graph: intersections (i, j) */
  const node = (i, j) => [xs[i], zs[j]];
  function neighbors(i, j) { const n = []; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a <= NX && b <= NZ) n.push([a, b]); } return n; }
  /* the road an edge runs along, and the road it crosses at its far end */
  const edgeHW = (a, b) => a[0] === b[0] ? XW[a[0]] : ZW[a[1]];
  const crossHW = (a, b) => a[0] === b[0] ? ZW[b[1]] : XW[b[0]];
  const nodeHW = (i, j) => Math.max(XW[i], ZW[j]);
  const nearestNode = (x, z) => [nearIdx(xs, x), nearIdx(zs, z)];
  function streetAt(x, z) { const i = nearIdx(xs, x), j = nearIdx(zs, z); return Math.abs(x - xs[i]) < Math.abs(z - zs[j]) ? NSN[i] : EWN[j]; }
  let sigMap = null;
  function signalFor(key) { if (!sigMap) { sigMap = {}; for (const s of signals) sigMap[s.key] = s; } return sigMap[key] || null; }
  /* signal colour for traffic moving along an axis ('x' or 'z'): 22 second cycle */
  function signalState(sig, axis, T) {
    const t = (T + sig.off) % 22;
    if (axis === 'x') return t < 12 ? 'g' : t < 15 ? 'y' : 'r';
    return t >= 12 && t < 19 ? 'g' : t >= 19 && t < 21.5 ? 'y' : 'r';
  }

  return { build, chunks: () => chunks, ground: () => ground, xs, zs, XW, ZW, NX, NZ, WX, WZ, SW, query, raycast, cols, surface, heightOf,
    lamps, potholes, chargers, restaurants, houses, loops, parked, dogs, blocks, signals, hangouts, places,
    get home() { return home; }, node, neighbors, edgeHW, crossHW, nodeHW, nearestNode, streetAt, signalFor, signalState, EWN, NSN, LAYOUT };
})();
