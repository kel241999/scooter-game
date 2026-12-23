/* city: lays out the neighborhood. 8 x 7 blocks of mixed sizes on a street grid with two 4-lane boulevards
   (Kingsway Blvd and Harbor Blvd) and traffic lights where they cross other streets.
   Open water all around it, behind a sea wall with a walk along it. Houses with alleys, strip malls, corner stores, your apartment, the projects, a police station, a hospital,
   a motel, a church, gas stations, a fast food place, warehouses, a junkyard, parks, empty lots and skate spots.
   Also colliders, surfaces, potholes, lamps, power lines, sidewalk loops, the road graph, crew hangouts and rails to grind.
   R decides where things are (its order must not change, or saved notes about houses would go wrong); V only dresses them. */
G.city = (function () {
  const C = G.col, R = G.rng(20261220), V = G.rng(777123), MT = G.MAT, SW = 3, K = G.KIT, KC = K.COL, L = K.L, M4 = G.M4;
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
  const asph = [.45, .445, .438], line = C('#e2ddd0'), yel = C('#d8a020'), walkC = C('#928d83'), curbC = C('#99948a'), drive = C('#9a958b');
  const blockIdx = (arr, v) => { for (let i = 0; i < arr.length - 2; i++) if (v < arr[i + 1]) return i; return arr.length - 2; };
  const nearIdx = (arr, v) => { let b = 0, bd = 1e9; for (let i = 0; i < arr.length; i++) { const d = Math.abs(v - arr[i]); if (d < bd) { bd = d; b = i; } } return b; };
  const chunks = [], chunkMap = {};
  function chunk(x, z) {
    const bi = blockIdx(xs, x), bj = blockIdx(zs, z), k = bi + ',' + bj;
    if (!chunkMap[k]) { chunkMap[k] = new K.Chunk((xs[bi] + xs[bi + 1]) / 2, (zs[bj] + zs[bj + 1]) / 2); chunks.push(chunkMap[k]); }
    return chunkMap[k];
  }
  /* benches and bus stops are also places people sit; manholes are where steam comes up */
  const spots = [], vents = [];
  const prop = (kind, x, y, z, ry = 0, s = 1, tint = null) => { if (kind === 'bench') spots.push({ kind: 'sit', x, z, h: ry, y }); else if (kind === 'busstop') for (const o of [-.9, .5]) spots.push({ kind: 'sit', x: x + Math.cos(ry) * o - Math.sin(ry) * .30, z: z - Math.sin(ry) * o - Math.cos(ry) * .30, h: ry, y }); chunk(x, z).prop(kind, x, y, z, ry, s, tint); };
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
  const solidC = (x, z, w, d, h, k) => solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, h, k);
  const room = x => x < -1500 && G.inside && G.inside.on ? G.inside : null;   // in a building: see inside.js
  function query(x, z, r) {
    const I = room(x); if (I) return I.query(x, z, r); const out = new Set();
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const g = grid.get(i * 1000 + j); if (g) for (const b of g) out.add(b); }
    return out;
  }
  /* first solid taller than y between two points (fraction 0..1), or null */
  function raycast(x0, z0, x1, z1, y = 1.2) {
    const I = room(x0); if (I) return I.raycast(x0, z0, x1, z1, y);
    const dx = x1 - x0, dz = z1 - z0, D = Math.hypot(dx, dz), n = Math.ceil(D / 4) + 1, seen = new Set(); let best = null;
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
  /* a straight 3D line against one box standing on the ground: { t, n } where it goes in (n: 1 x, 2 top, 3 z, signed), or null */
  function slab(o, d, x0, z0, x1, z1, h, max) {
    let t0 = 0, t1 = max, n = 0; const lo = [x0, -1, z0], hi = [x1, h, z1];
    for (let a = 0; a < 3; a++) {
      if (Math.abs(d[a]) < 1e-9) { if (o[a] < lo[a] || o[a] > hi[a]) return null; continue; }
      let p = (lo[a] - o[a]) / d[a], q = (hi[a] - o[a]) / d[a]; if (p > q) { const r = p; p = q; q = r; }
      if (p > t0) { t0 = p; n = (a + 1) * -Math.sign(d[a]); } if (q < t1) t1 = q; if (t0 > t1) return null;
    }
    return { t: t0, n };
  }
  const GLASS = 1.22;   // cars stop bullets up to their windows
  /* the first solid that line runs into within L metres: { t, n, b }, or null */
  function ray(o, d, L, skip) {
    const I = room(o[0]); if (I) return I.ray(o, d, L, skip);
    let i = Math.floor(o[0] / CELL), j = Math.floor(o[2] / CELL), t = 0, max = L, best = null; const seen = new Set(), si = d[0] > 0 ? 1 : -1, sj = d[2] > 0 ? 1 : -1;
    const dx = Math.abs(d[0]) > 1e-9 ? CELL / Math.abs(d[0]) : Infinity, dz = Math.abs(d[2]) > 1e-9 ? CELL / Math.abs(d[2]) : Infinity;
    let tx = dx < Infinity ? ((si > 0 ? i + 1 : i) * CELL - o[0]) / d[0] : Infinity, tz = dz < Infinity ? ((sj > 0 ? j + 1 : j) * CELL - o[2]) / d[2] : Infinity;
    for (let k = 0; k < 64 && t <= max; k++) {
      const g = grid.get(i * 1000 + j); if (g) for (const b of g) { if (seen.has(b)) continue; seen.add(b); if (skip && skip(b)) continue; const q = slab(o, d, b.x0, b.z0, b.x1, b.z1, b.k === 'car' ? GLASS : b.h, max); if (q) { max = q.t; q.b = b; best = q; } }
      if (tx < tz) { t = tx; tx += dx; i += si; } else { t = tz; tz += dz; j += sj; }
    }
    return best;
  }
  const paved = {};
  function pave(x0, z0, x1, z1) { const k = blockIdx(xs, (x0 + x1) / 2) + ',' + blockIdx(zs, (z0 + z1) / 2); (paved[k] = paved[k] || []).push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]); }
  const lamps = [], potholes = [], chargers = [], restaurants = [], houses = [], loops = [], parked = [], dogs = [], blocks = [], signals = [], hangouts = [], glows = [];
  const cuts = [], rails = [], ramps = [];          // lowered curbs, edges you can grind, things you can jump off
  const places = { skate: [], shops: [], pumps: [], drums: [] }, noGrass = [];
  let home = null;
  const SEA = -1.95, PW = 7.5, coast = { y: SEA };   // the water, and how wide the walk along it is

  function tree(x, z, y = .15, s = 1, kind) {
    kind = kind || (R() < .5 ? 'oak' : 'maple'); const ry = R() * 6.28, sc = s * (.85 + R() * .3), t = G.jit(R, [1, 1, 1], .25);
    prop(kind + 'W', x, y, z, ry, sc); prop(kind + 'L', x, y, z, ry, sc, [t[0] * (V() < .2 ? 1.25 : 1), t[1], t[2] * .95]);
    solidC(x, z, .5, .5, 4, 'tree'); if (y > .1 && V() < .6) chunk(x, z).gnd('leaves', x + V() - .5, z + V() - .5, 2.4, 2.4, V() * 6, { y: y + .012, fade: 40, a: .8 });
  }
  const bush = (x, z) => { const ry = R() * 6.28, s = .8 + R() * .5, t = G.jit(R, [1, 1, 1], .3); prop('bush', x, .13, z, ry, s * .85, t); };
  function lampPost(x, z, dx, dz, dbl = false) {
    prop(dbl ? 'lamp2' : 'lamp', x, .15, z, Math.atan2(dx, dz));
    solidC(x, z, .3, .3, 6, 'pole');
    lamps.push([x + dx * 1.75, 6.0, z + dz * 1.75]); if (dbl) lamps.push([x - dx * 1.75, 6.0, z - dz * 1.75]);
  }
  /* small warm lights (porches, shop fronts): [x, y, z, colour, strength, true] */
  const glow = (x, z, y, col = [1, .7, .4], k = .22) => glows.push([x, y, z, col, k, true]);
  const glowList = { push(a) { glow(a[0], a[1], a[2], a[3], a[4]); } };
  function car(x, z, ry, type, color) {
    parked.push({ x, z, ry, type, color, y: surfaceY(x, z) }); const w = 1.95, l = type === 'pickup' || type === 'van' || type === 'amb' ? 5.6 : 4.7;
    const vert = Math.abs(Math.sin(ry)) > .5; solidC(x, z, vert ? l : w, vert ? w : l, 1.6, 'car').car = parked[parked.length - 1];
  }
  const surfaceY = (x, z) => { const i = nearIdx(xs, x), j = nearIdx(zs, z); return Math.abs(x - xs[i]) <= XW[i] || Math.abs(z - zs[j]) <= ZW[j] ? .02 : .155; };
  const CAR_COLORS = ['#e9e9e6', '#151619', '#9ea3a8', '#5a5e63', '#6e1b1b', '#1b2a4a', '#4b1e26', '#2f4a3a', '#a8a08c', '#2c5a8a', '#8c3a1a'];
  const CAR_TYPES = ['sedan', 'sedan', 'suv', 'suv', 'pickup', 'hatch'];
  const COLOR_NAMES = { '#e9e9e6': 'white', '#151619': 'black', '#9ea3a8': 'silver', '#5a5e63': 'gray', '#6e1b1b': 'red', '#1b2a4a': 'navy', '#4b1e26': 'maroon', '#2f4a3a': 'green', '#a8a08c': 'tan', '#2c5a8a': 'blue', '#8c3a1a': 'orange' };
  const TYPE_NAMES = { sedan: 'sedan', suv: 'SUV', pickup: 'pickup truck', hatch: 'hatchback' };
  const randCar = (x, z, ry) => car(x, z, ry, G.pick(R, CAR_TYPES), G.pick(R, CAR_COLORS));
  const vp = a => a[Math.floor(V() * a.length)];
  const rail = (x0, z0, x1, z1, y, kind = 'ledge', y1 = y) => rails.push({ x0, z0, x1, z1, y, y1, kind });

  /* ---------- roads ---------- */
  function roads() {
    for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) {
      const x = xs[i], z = zs[j], c = chunk(x + 1, z + 1);
      c.mb.m(MT.asphalt, () => c.mb.flat(x - XW[i], z - ZW[j], x + XW[i], z + ZW[j], .02, asph));
      if (R() < .3) { const mx = x + (R() - .5) * 6, mz = z + (R() - .5) * 6; c.gnd('manhole', mx, mz, .78, .78, V() * 6, { rough: .5, fade: 70 }); if (vents.length < 18) vents.push([mx, mz]); }
      for (let k = 0; k < 2; k++) if (V() < .6) c.gnd(vp(['crack0', 'crack1', 'tar']), x + (V() - .5) * XW[i] * 1.2, z + (V() - .5) * ZW[j] * 1.2, 4.5, 4.5, V() * 6, { fade: 60 });
      if (V() < .55) c.gnd('skid', x + (V() - .5) * 5, z + (V() - .5) * 5, 1.9, 6 + V() * 4, V() * 6, { a: .55, fade: 70 });
      if (XW[i] > 7 || ZW[j] > 7) signalAt(i, j);
    }
    for (let i = 0; i <= NX; i++) for (let j = 0; j < NZ; j++) seg(xs[i], zs[j] + ZW[j], xs[i], zs[j + 1] - ZW[j + 1], true, XW[i], i, j);
    for (let j = 0; j <= NZ; j++) for (let i = 0; i < NX; i++) seg(xs[i] + XW[i], zs[j], xs[i + 1] - XW[i + 1], zs[j], false, ZW[j], i, j);
    corners();
  }
  /* signal poles on the near-right corner of each approach, heads over the lanes */
  function signalAt(i, j) {
    const x = xs[i], z = zs[j], sig = { i, j, x, z, key: i * 100 + j, off: (i * 7 + j * 13) % 30, heads: [] };
    for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const r = [-d[1], d[0]], own = d[0] ? ZW[j] : XW[i], cross = d[0] ? XW[i] : ZW[j];
      const px = x - d[0] * (cross + 1.6) + r[0] * (own + 1.3), pz = z - d[1] * (cross + 1.6) + r[1] * (own + 1.3);
      const hx = px - r[0] * (own * .55 + 1.3), hz = pz - r[1] * (own * .55 + 1.3), c = chunk(px, pz), b = c.mb, g = KC.galv;
      b.m(MT.steel, () => { b.rod([px, .15, pz], [px, 6.7, pz], .15, g, 12, .1, 0, true); b.tube([[px, 5.9, pz], [G.lerp(px, hx, .2), 6.15, G.lerp(pz, hz, .2)], [hx - r[0] * .5, 6.35, hz - r[1] * .5]], t => .085 - t * .035, g, 8); b.at(px, .15, pz, 0, () => b.lathe([[.26, 0], [.26, .05], [.26, .05], [.17, .1], [.15, .3]], g, 14)); b.rod([hx, 6.28, hz], [hx, 5.95, hz], .03, g, 6); });
      c.det.m(MT.gloss, () => { c.det.bbox(px + r[0] * .17, 1.0, pz + r[1] * .17, .12, .22, .12, KC.yellow, .02); });
      c.at(px, 0, pz, Math.atan2(-d[0], -d[1]), () => { const n = d[0] ? NSN[i] : EWN[j]; K.board(c.mb, 'st:' + n, 1.7, 5.45, 0, 1.75, .36, { t: .02, two: true, bare: true, rough: .4 }); c.mb.m(MT.steel, () => c.mb.box(1.7, 5.8, 0, .04, .42, .03, g)); });
      solidC(px, pz, .35, .35, 6, 'pole');
      const ry = Math.atan2(-d[0], -d[1]);
      prop('sig', hx, 5.0, hz, ry);
      sig.heads.push({ x: hx, y: 5.0, z: hz, ry, axis: d[0] ? 'x' : 'z' });
    }
    signals.push(sig);
  }
  function seg(x0, z0, x1, z1, ns, hw, si, sj) {
    const c = chunk((x0 + x1) / 2, (z0 + z1) / 2), mb = c.mb, len = ns ? z1 - z0 : x1 - x0, blvd = hw > 7;
    if (len < 4) return;
    const along = (t, off) => ns ? [x0 + off, z0 + t] : [x0 + t, z0 + off], ang = ns ? 0 : Math.PI / 2;
    const rect = (t0, t1, o0, o1, fn) => { const a = along(t0, o0), b = along(t1, o1); fn(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])); };
    const tone = .94 + V() * .14, ac = asph.map(v => v * tone), gw = .42;
    // the shader wears the street where the wheels run, so it is told how far across the street every spot is (in the glow channel)
    mb.m(MT.asphalt, () => { const W = hw - gw, A = along(0, -W), B = along(0, W), D = along(len, W), E = along(len, -W), o = [mb.p1, mb.p3]; mb.p1 = Math.round(W * 20); mb.p3 = ns ? 0 : 2; const v = (p, e) => mb.vert([p[0], .02, p[1]], [0, 1, 0], ac, e, p[0], p[1]), i = v(A, 0), j = v(B, 1), k = v(D, 1), l = v(E, 0); mb.faceN(i, j, k); mb.faceN(i, k, l); [mb.p1, mb.p3] = o; });
    // gutters
    mb.m(MT.curb, () => { for (const s of [-1, 1]) rect(0, len, s * hw, s * (hw - gw), (a, b, d, e) => mb.flat(a, b, d, e, .022, C('#7e7a72'))); });
    // repairs, cracks, oil, tyre marks
    for (let k = 0; k < (blvd ? 5 : 3); k++) if (R() < .6) { const t = R() * (len - 8) + 4, o = (R() - .5) * hw * 1.4, a = 2 + R() * 4, w = 1 + R() * 2.5; R(); const [px, pz] = along(t + a / 2, G.clamp(o + w / 2, -hw + 1.4, hw - 1.4)); c.gnd('patch', px, pz, w * 1.15, a * 1.15, ang, { fade: 120, a: .8 }); }
    for (let k = 0; k < (blvd ? 9 : 6); k++) { const [px, pz] = along(4 + V() * (len - 8), (V() - .5) * hw * 1.7); const n = vp(['crack0', 'crack1', 'tar', 'tar', 'stain', 'oil']); c.gnd(n, px, pz, 3 + V() * 3, 3 + V() * 3.5, n === 'tar' ? ang + (V() < .3 ? 1.57 : 0) : V() * 6, { fade: 75, a: n === 'oil' ? .6 : .92 }); }
    for (const [t, s] of [[len - 7, 1], [7, -1]]) for (const lo of blvd ? [2.5, 6.5] : [3]) { const [px, pz] = along(t, (ns ? -1 : 1) * s * lo); c.gnd('oil', px, pz, 1.5, 4.2, ang, { a: .55, fade: 60 }); }
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const [px, pz] = along(3 + V() * (len - 6), s * (hw - .55)); c.gnd(V() < .4 ? 'litter' : 'leaves', px, pz, 1.1, 2 + V() * 2, ang, { fade: 38, a: .9 }); }
    for (const s of [-1, 1]) { const [px, pz] = along(s > 0 ? 6 : len - 6, s * (hw - .3)); c.gnd('drain', px, pz, .62, 1.0, ang, { rough: .5, fade: 55, y: .026 }); }
    { const [px, pz] = along(len * (.3 + V() * .4), (V() - .5) * 3); if (V() < .7) c.gnd('manhole', px, pz, .74, .74, V() * 6, { rough: .5, fade: 70 }); }
    const strip = (t0, t1, o0, o1, col) => rect(t0, t1, o0, o1, (a, b, d, e) => c.paint(a, b, d, e, col, .025, .95));
    if (blvd) {
      // raised median with planting, double street lights, dashed lane lines
      const a = along(5, -.7), b = along(len - 5, .7), X0 = Math.min(a[0], b[0]), X1 = Math.max(a[0], b[0]), Z0 = Math.min(a[1], b[1]), Z1 = Math.max(a[1], b[1]);
      curbBox(mb, X0, Z0, X1, Z1, .16); mb.m(MT.grass, () => mb.flat(X0 + .24, Z0 + .24, X1 - .24, Z1 - .24, .163, L(.5))); for (const s of [-1, 1]) { const p = along(5.4, s * .62), q = along(len - 5.4, s * .62); rail(p[0], p[1], q[0], q[1], .17, 'curb'); }
      for (let t = 7; t < len - 7; t += .8 + V() * .6) { const [px, pz] = along(t, (V() - .5) * .5); if (Math.abs((t - 18) % 30) < 1) continue; prop(V() < .3 ? 'flower' : V() < .5 ? 'weed' : 'shrub', px, .15, pz, V() * 6, .5 + V() * .25, G.jit(V, [1, 1, 1], .3)); }
      for (let t = 18; t < len - 10; t += 30) { const [lx, lz] = along(t, 0); lampPost(lx, lz, ns ? 1 : 0, ns ? 0 : 1, true); }
      for (const o of [-4.5, 4.5]) for (let t = 6; t < len - 6; t += 6) strip(t, t + 3, o - .065, o + .065, line);
      for (const s of [-1, 1]) { strip(4, len - 4, s * (hw - .62), s * (hw - .72), line); strip(4, len - 4, s * .92, s * 1.02, yel); }
      for (const [t, s] of [[len - 11, 1], [11, -1]]) for (const [lo, n] of [[2.5, 'arrowL'], [6.5, 'arrowS']]) { const [px, pz] = along(t, (ns ? -1 : 1) * s * lo); c.gnd(n, px, pz, 1.5, 3.2, ns ? (s > 0 ? Math.PI : 0) : (s > 0 ? -Math.PI / 2 : Math.PI / 2), { y: .026, a: .9 }); }
    } else { strip(4.4, len - 4.4, -.2, -.1, yel); strip(4.4, len - 4.4, .1, .2, yel); }
    // crosswalks, and stop lines on the lanes arriving at each end (traffic keeps right)
    for (const [t0, dir] of [[0, 1], [len, -1]]) {
      for (let o = -hw + .6; o < hw - .4; o += 1.1) strip(t0 + dir * .6, t0 + dir * 3, o, o + .5, line);
      const pos = (dir === 1) === ns ? 1 : -1, lane = pos > 0 ? [.5, hw - .5] : [-hw + .5, -.5];
      strip(t0 + dir * 3.5, t0 + dir * 3.95, lane[0], lane[1], line);
    }
    // potholes in the lanes
    const n = R() < .35 ? 0 : R() < .6 ? 1 : 2;
    for (let k = 0; k < n; k++) {
      const t = 8 + R() * (len - 16), o = (R() < .5 ? -1 : 1) * (1.4 + R() * (hw - 2.8)), [px, pz] = along(t, o), r = .45 + R() * .35;
      for (let q = 0; q < 18; q++) R();
      c.gnd('pothole', px, pz, r * 3.3, r * 3.3, V() * 6, { y: .028 }); c.det.m(MT.oldasph, () => { for (let q = 0; q < 9; q++) { const a = q * .7 + V(), rr = r * (1.0 + V() * .35), s = .05 + V() * .08; c.det.bbox(px + Math.cos(a) * rr, .012, pz + Math.sin(a) * rr, s, s * .5, s * .8, L(.36), .012, 0, V() * 3); } });
      potholes.push({ x: px, z: pz, r });
    }
    for (const f of [.28, .74]) { const side = (f < .5 ? 1 : -1), [lx, lz] = along(len * f, side * (hw + .7)); lampPost(lx, lz, ns ? -side : 0, ns ? 0 : -side); }
    // power lines on one side of ordinary streets
    if (!blvd) {
      const side = -1, poles = [];
      for (let t = 9; t < len - 5; t += 29) { const [px, pz] = along(t, side * (hw + 2.4)); prop(R() < .25 ? 'tpoleT' : 'tpole', px, .15, pz, ns ? 0 : Math.PI / 2); solidC(px, pz, .35, .35, 9, 'pole'); poles.push([px, pz]); }
      const wc = C('#17181a');
      for (let k = 1; k < poles.length; k++) for (const o of [-1, 0, 1]) {
        const a = poles[k - 1], b = poles[k], ox = ns ? o : 0, oz = ns ? 0 : o, y = o ? 8.66 : 9.75;
        c.mb.m(MT.rubber, () => c.mb.wire([a[0] + ox, y, a[1] + oz], [b[0] + ox, y, b[1] + oz], .55, wc, .03, 10));
      }
      if (poles.length > 1) for (const h of [7.1, 6.7]) c.mb.m(MT.rubber, () => c.mb.wire([poles[0][0], h, poles[0][1]], [poles[1][0], h, poles[1][1]], .7, wc, .045, 10));
    }
    for (let k = 0; k < (blvd ? 3 : 2); k++) if (R() < .55) { const side = R() < .5 ? 1 : -1, [tx, tz] = along(12 + R() * (len - 24), side * (hw + 1.6)); tree(tx, tz, .15, .85); c.det.m(MT.dirt, () => c.det.flat(tx - .55, tz - .55, tx + .55, tz + .55, .156, L(.42))); }
    for (let k = 0; k < 2; k++) if (R() < .25) { const side = R() < .5 ? 1 : -1, [hx, hz] = along(5 + R() * (len - 10), side * (hw + .6)); prop('hydrant', hx, .15, hz, R() * 6.28); solidC(hx, hz, .3, .3, .7, 'hydrant'); }
    // cars parked along the curb, clear of corners and lamp posts
    const co = blvd ? 9.4 : 4.9;
    for (const side of [-1, 1]) for (let t = 16; t < len - 16; t += 6.2) if (R() < (blvd ? .15 : .22)) {
      const [cx, cz] = along(t, side * co), ry = ns ? (side > 0 ? Math.PI : 0) : (side > 0 ? Math.PI / 2 : -Math.PI / 2);
      if (lamps.some(l => Math.abs(l[0] - cx) < 3.5 && Math.abs(l[2] - cz) < 3.5)) continue;
      randCar(cx, cz, ry); t += 3;
    }
    // signs near the curb
    const sg = (n, t, side, face) => { const [px, pz] = along(t, side * (hw + .42)); prop(n, px, .15, pz, ns ? (face > 0 ? 0 : Math.PI) : (face > 0 ? Math.PI / 2 : -Math.PI / 2)); };
    if (V() < .3) sg('s_speed', len * .5, ns ? 1 : -1, 1); if (V() < .35) sg('s_nopark', len * .42, V() < .5 ? 1 : -1, 1); if (V() < .22) sg('s_ped', len * .62, ns ? -1 : 1, -1);
  }
  /* stop signs and street names where two ordinary streets meet */
  function corners() {
    for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) {
      const x = xs[i], z = zs[j], big = XW[i] > 7 || ZW[j] > 7; if (big) continue;
      for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const bi = i - d[0], bj = j - d[1]; if (bi < 0 || bj < 0 || bi > NX || bj > NZ) continue;
        const r = [-d[1], d[0]], own = d[0] ? ZW[j] : XW[i], cross = d[0] ? XW[i] : ZW[j], px = x - d[0] * (cross + 3.4) + r[0] * (own + .45), pz = z - d[1] * (cross + 3.4) + r[1] * (own + .45); prop('stop', px, .13, pz, Math.atan2(-d[0], -d[1]));
      }
      const px = x + (i < NX ? 1 : -1) * (XW[i] + .5), pz = z + (j < NZ ? 1 : -1) * (ZW[j] + .5), c = chunk(px, pz); c.at(px, .13, pz, 0, () => { c.det.m(MT.steel, () => c.det.rod([0, 0, 0], [0, 3.05, 0], .03, KC.galv, 7)); K.board(c.det, 'st:' + EWN[j], 0, 2.72, 0, .98, .2, { t: .012, two: true, bare: true, rough: .4 }); }); c.at(px, .13, pz, Math.PI / 2, () => K.board(c.det, 'st:' + NSN[i], 0, 2.95, 0, .98, .2, { t: .012, two: true, bare: true, rough: .4 }));
    }
  }
  /* a long low concrete block with a rounded top edge: medians, planters, ledges */
  function curbBox(b, x0, z0, x1, z1, h, col = curbC, y = .02) {
    const e = .04; b.m(MT.curb, () => { for (const s of [0, 1]) { const x = s ? x1 : x0, n = s ? 1 : -1, xi = x - n * e; b.quad([x, y, s ? z1 : z0], [x, y, s ? z0 : z1], [x, h - e, s ? z0 : z1], [x, h - e, s ? z1 : z0], [n, 0, 0], col); b.quad([x, h - e, z0], [x, h - e, z1], [xi, h, z1 - e], [xi, h, z0 + e], [n, 1, 0], col); const z = s ? z1 : z0, zi = z - n * e; b.quad([s ? x0 : x1, y, z], [s ? x1 : x0, y, z], [s ? x1 : x0, h - e, z], [s ? x0 : x1, h - e, z], [0, 0, n], col); b.quad([x0, h - e, z], [x1, h - e, z], [x1 - e, h, zi], [x0 + e, h, zi], [0, 1, n], col); }
      b.flat(x0 + e, z0 + e, x1 - e, z1 - e, h, col); });
  }

  /* ---------- sidewalk around a block: slabs, curbs, ramps at the corners, dips at driveways ---------- */
  function rim(x0, z0, x1, z1) { loops.push([x0 + 1.5, z0 + 1.5, x1 - 1.5, z1 - 1.5]); }
  const rampH = (a, b) => { // how far the corner drops toward the street: a, b = distance from the two curbs
    const f = (p, q) => (1 - G.smooth(.0, 1.25, p)) * G.smooth(1.05, 1.5, q) * (1 - G.smooth(2.55, 3.0, q)); return .15 - .122 * Math.max(f(a, b), f(b, a)); };
  function walkways(c, x0, z0, x1, z1, own) {
    const mb = c.mb, h = .15, CW = .16, S = MT.sidewalk;
    // corners
    for (const sx of [0, 1]) for (const sz of [0, 1]) {
      const n = 8, P = (i, j) => { const a = i / n * SW, b = j / n * SW; return [sx ? x1 - a : x0 + a, rampH(a, b), sz ? z1 - b : z0 + b]; }, I = [];
      mb.m(S, () => { for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const p = P(i, j), e = .02, a = i / n * SW, b = j / n * SW, gx = (rampH(a + e, b) - rampH(a - e, b)) / (2 * e) * (sx ? -1 : 1), gz = (rampH(a, b + e) - rampH(a, b - e)) / (2 * e) * (sz ? -1 : 1); I.push(mb.vert(p, [-gx, 1, -gz], walkC, 0, a, b)); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; mb.faceN(I[a], I[a + 1], I[a + n + 2]); mb.faceN(I[a], I[a + n + 2], I[a + n + 1]); } });
      mb.m(MT.curb, () => { for (let i = 0; i < n; i++) { const p = P(i, 0), q = P(i + 1, 0), r = P(0, i), s = P(0, i + 1); mb.quad([p[0], .0, p[2]], [q[0], .0, q[2]], q, p, [0, 0, sz ? 1 : -1], curbC); mb.quad([r[0], .0, r[2]], [s[0], .0, s[2]], s, r, [sx ? 1 : -1, 0, 0], curbC); } });
      // yellow bumpy strips at the bottom of each ramp
      const T = (ax, az, w, d) => { const X = sx ? x1 - ax : x0 + ax, Z = sz ? z1 - az : z0 + az; c.det.m(MT.plastic, () => { const y = .06; c.det.quad([X - w / 2, rampH(...(w > d ? [ax, az] : [ax - (sx ? -1 : 1) * w / 2, az])) + .008, Z + d / 2], [X + w / 2, rampH(...(w > d ? [ax, az] : [ax + (sx ? -1 : 1) * w / 2, az])) + .008, Z + d / 2], [X + w / 2, rampH(...(w > d ? [ax, az] : [ax + (sx ? -1 : 1) * w / 2, az])) + .008, Z - d / 2], [X - w / 2, rampH(...(w > d ? [ax, az] : [ax - (sx ? -1 : 1) * w / 2, az])) + .008, Z - d / 2], [0, 1, 0], C('#c8921c')); }); };
      T(.3, 2.02, .5, 1.0); T(2.02, .3, 1.0, .5);
    }
    // straight runs, split where the curb drops for a driveway
    for (const [side, len, X, Z] of [[0, x1 - x0, x0, z0], [1, x1 - x0, x0, z1], [2, z1 - z0, x0, z0], [3, z1 - z0, x1, z0]]) {
      const horiz = side < 2, inw = side === 0 || side === 2 ? 1 : -1, mine = own.filter(k => k.side === side).map(k => [Math.max(SW, k.a), Math.min(len - SW, k.b)]).filter(k => k[1] > k[0]).sort((a, b) => a[0] - b[0]);
      const W = (t, d, y) => horiz ? [X + t, y, Z + inw * d] : [X + inw * d, y, Z + t], nUp = [0, 1, 0], nOut = horiz ? [0, 0, -inw] : [-inw, 0, 0];
      const run = (a, b, lo0, lo1) => { // piece from a to b with curb heights lo0, lo1 (0 = full height, 1 = dropped)
        if (b - a < .02) return; const y0 = h - .115 * lo0, y1 = h - .115 * lo1, e = .035;
        mb.m(MT.curb, () => { mb.quad(W(a, 0, 0), W(b, 0, 0), W(b, 0, y1 - e), W(a, 0, y0 - e), nOut, curbC); mb.quad(W(a, 0, y0 - e), W(b, 0, y1 - e), W(b, e, y1), W(a, e, y0), [nOut[0], 1, nOut[2]], curbC); mb.quad(W(a, e, y0), W(b, e, y1), W(b, CW, y1 + .001), W(a, CW, y0 + .001), nUp, curbC); });
        mb.m(S, () => { const q = (d0, d1, h0, h1, h2, h3) => { const A = W(a, d0, h0), B = W(b, d0, h1), D = W(b, d1, h2), E = W(a, d1, h3), i = mb.vert(A, nUp, walkC, 0, a, d0), j = mb.vert(B, nUp, walkC, 0, b, d0), k = mb.vert(D, nUp, walkC, 0, b, d1), l = mb.vert(E, nUp, walkC, 0, a, d1); mb.faceN(i, j, k); mb.faceN(i, k, l); }; if (lo0 || lo1) { q(CW, 1.5, y0, y1, h, h); q(1.5, SW, h, h, h, h); } else q(CW, SW, h, h, h, h); }); };
      let t = SW; for (const [a, b] of mine) { run(t, a - .7, 0, 0); run(Math.max(t, a - .7), a, 0, 1); run(a, b, 1, 1); run(b, Math.min(len - SW, b + .7), 1, 0); t = Math.min(len - SW, b + .7); cuts.push(horiz ? { x0: X + a - .6, x1: X + b + .6, z0: Math.min(Z, Z + inw * 1.5), z1: Math.max(Z, Z + inw * 1.5), side, X, Z } : { z0: Z + a - .6, z1: Z + b + .6, x0: Math.min(X, X + inw * 1.5), x1: Math.max(X, X + inw * 1.5), side, X, Z }); }
      run(t, len - SW, 0, 0);
      for (let k = 0; k < 5; k++) { const p = W(SW + V() * (len - 6), .8 + V() * 1.6, 0); c.gnd(vp(['stain', 'litter', 'leaves', 'crack0']), p[0], p[2], 1.2 + V(), 1.2 + V(), V() * 6, { y: .163, a: .6, fade: 38 }); }
      if (horiz && V() < .06) { const p = W(len * .5, 1.7, 0); c.gnd('hop', p[0], p[2], 1.3, 2.6, Math.PI / 2, { y: .163, fade: 50 }); }
    }
  }

  /* ---------- houses: two rows with an alley ---------- */
  const SIDING = ['#c9b79c', '#8fa3ad', '#b5655a', '#d9d4c7', '#6f7f62', '#a88d6b', '#7a6a8a', '#e0c98f', '#9aa38f', '#c4a7a0'];
  const ROOFS = ['#3b3a3a', '#4a3328', '#2f3a44', '#5a4a3a', '#43403a'];
  const BREEDS = ['pit bull', 'German shepherd', 'chihuahua', 'rottweiler', 'lab', 'husky', 'boxer'];
  function houseBlock(bi, bj, x0, z0, x1, z1, own) {
    const c = chunk(x0 + 1, z0 + 1), mb = c.mb, zm = (z0 + z1) / 2, w = x1 - x0 - 2 * SW, n = Math.max(2, Math.round(w / 14.5)), lw = w / n;
    mb.m(MT.grass, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .15, L(.5)));
    mb.m(MT.oldasph, () => mb.flat(x0 + SW, zm - 2.5, x1 - SW, zm + 2.5, .156, [.5, .49, .47])); own.push({ side: 2, a: zm - 2.5 - z0, b: zm + 2.5 - z0 }, { side: 3, a: zm - 2.5 - z0, b: zm + 2.5 - z0 });
    for (let k = 0; k < 10; k++) c.gnd(vp(['crack0', 'crack1', 'tar', 'oil', 'stain', 'litter', 'litter', 'leaves']), x0 + SW + 3 + V() * (w - 6), zm + (V() - .5) * 4, 2 + V() * 2, 2 + V() * 2, V() * 6, { y: .162, fade: 55, a: .85 });
    mb.m(MT.dirt, () => { for (const s of [-1, 1]) mb.flat(x0 + SW, zm + s * 2.5 - .3, x1 - SW, zm + s * 2.5 + .3, .153, L(.4)); }); for (let x = x0 + SW + 1; x < x1 - SW; x += .7 + V() * 1.6) prop('weed', x, .14, zm + (V() < .5 ? -1 : 1) * (2.5 + V() * .3), V() * 6, .4 + V() * .5, G.jit(V, [1, 1, 1], .4));
    pave(x0 + SW, zm - 2.5, x1 - SW, zm + 2.5);
    for (let k = 0; k < 3; k++) { const x = x0 + SW + 4 + R() * (w - 8), z = zm + (R() < .5 ? -2 : 2);
      prop('bin', x, .15, z, R() * .4, 1, R() < .5 ? C('#2e4d2e') : C('#30343a')); solidC(x, z, .7, .7, 1.1, 'bin'); }
    // alley power line
    const pz = zm + 2.2, poles = [];
    for (let x = x0 + SW + 6; x < x1 - SW - 3; x += 26) { prop('tpole', x, .15, pz, Math.PI / 2); solidC(x, pz, .35, .35, 9, 'pole'); poles.push(x); }
    for (let k = 1; k < poles.length; k++) for (const o of [-1, 0, 1]) mb.m(MT.rubber, () => mb.wire([poles[k - 1], o ? 8.66 : 9.75, pz + o], [poles[k], o ? 8.66 : 9.75, pz + o], .5, C('#17181a'), .028, 8));
    for (const f of [-1, 1]) {
      const zf = f < 0 ? z0 + SW : z1 - SW, zb = f < 0 ? zm - 2.5 : zm + 2.5, street = f < 0 ? EWN[bj] : EWN[bj + 1];
      for (let k = 0; k < n; k++) makeHouse(c, x0 + SW + k * lw, x0 + SW + (k + 1) * lw, zf, zb, f, street, (bi + 1) * 100 + k * 8 + (f < 0 ? 2 : 1), k, own, x0, poles, pz);
    }
    if (bj >= 4 && R() < .6) hangouts.push({ x: x0 + SW + lw * (.5 + Math.floor(R() * n)), z: zm, crew: 'south', kind: 'alley' });
  }
  function makeHouse(c, lx0, lx1, zf, zb, f, street, num, k, own, bx0, poles, pz) {
    const s = -f, lw = lx1 - lx0, driveLeft = R() < .5, hw = Math.min(8.4, lw - 5.4), hd = 8, mb = c.mb;
    const hx = driveLeft ? lx1 - .9 - hw / 2 : lx0 + .9 + hw / 2, dx = driveLeft ? lx0 + 2.2 : lx1 - 2.2;
    const hz = zf + s * (7 + hd / 2), front = zf + s * 7;
    const sid = C(G.pick(R, SIDING)), roof = C(G.pick(R, ROOFS)).map(v => v * 1.5 + .012);
    const brick = R() < .25, trimC = C(G.pick(R, ['#ecebe4', '#f2efe6', '#3a3a3a', '#e8e0cc']));
    const brickC = brick ? C(G.pick(R, ['#8a4a36', '#9a5a40', '#7a4232'])) : null;
    const rh = 1.7 + R() * .6, chim = R() < .5 ? (R() - .5) * hw * .6 : null;
    solidC(hx, hz, hw, hd, 4, 'house');
    const doorX = hx + (R() < .5 ? -1.8 : 1.8), outRy = s > 0 ? Math.PI : 0;
    const doorC = C(G.pick(R, ['#3b2a1e', '#5a1f1a', '#1e2a3a', '#e8e4da', '#2a4a3a'])), lit = R() < .6;
    for (const wx of [hx - hw * .33, hx + hw * .33]) if (Math.abs(wx - doorX) > 1.3) lit && R() < .85;
    for (const sx of [-1, 1]) lit && R() < .5;
    R(); lit && R() < .6;
    const dir = outRy ? -1 : 1, type = V() < .4 ? 0 : V() < .36 ? 1 : V() < .6 ? 2 : 3;
    c.at(hx, .15, hz, outRy, () => K.house(c, { w: hw, d: hd, sid: sid.map(v => v * .92), brick, brickC, roof, trim: trimC.map(v => v * .84), rh, chim, door: (doorX - hx) * dir, doorC, lit, type, glow: glowList }, V));
    // number by the door
    c.at(hx, .15, hz, outRy, () => { const u = G.ART.uv('digits'), S = String(num), d = c.det, w = .11, dd = (doorX - hx) * dir; d.p1 = u.p; d.p2 = 120; d.p3 = 0; d.m(MT.atlas, () => { [...S].forEach((ch, i) => { const q = +ch, u0 = u.uv[0] + (u.uv[2] - u.uv[0]) * (q + .12) / 10, u1 = u.uv[0] + (u.uv[2] - u.uv[0]) * (q + .88) / 10, x = dd - .84 - S.length * w / 2 + i * w; d.quad([x, 2.0, hd / 2 + .03], [x + w, 2.0, hd / 2 + .03], [x + w, 2.17, hd / 2 + .03], [x, 2.17, hd / 2 + .03], [0, 0, 1], L(.5), 0, [u0, u.uv[3], u1, u.uv[1]]); }); }); d.p1 = d.p2 = 0; });
    // driveway in slabs, path to the door
    const zi = zf + s * 15; mb.m(MT.sidewalk, () => { mb.uvo = [-(dx - 1.6), -zf]; mb.flat(dx - 1.6, Math.min(zf, zi), dx + 1.6, Math.max(zf, zi), .158, drive); mb.uvo = [-(doorX - .6), -zf]; mb.flat(doorX - .6, Math.min(zf, front - s * 2.4), doorX + .6, Math.max(zf, front - s * 2.4), .157, walkC); mb.uvo = [0, 0]; });
    own.push({ side: f < 0 ? 0 : 1, a: dx - 1.6 - bx0, b: dx + 1.6 - bx0 }); c.gnd('oil', dx, zf + s * 5.4, 1.6, 2.6, 0, { y: .165, fade: 45, a: .7 }); if (V() < .7) c.gnd(vp(['crack0', 'crack1', 'stain']), dx, zf + s * (3 + V() * 9), 2.8, 2.8, V() * 6, { y: .165, fade: 50, a: .8 });
    pave(dx - 1.6, zf, dx + 1.6, zf + s * 15);
    pave(doorX - .6, zf, doorX + .6, front - s * 1.6);
    if (R() < .6) { const tx = driveLeft ? lx1 - 3 : lx0 + 3; let q = (tx + hx) / 2 + (R() - .5) * 2; for (const [m, w] of [[doorX, 1.7], [dx, 2.5]]) if (Math.abs(q - m) < w) q = m + (q < m ? -w : w); tree(q, zf + s * 3.4); }   // not in the way of the front door or the drive
    bush(hx - hw / 2 + .6, front - s * .7); bush(hx + hw / 2 - .6, front - s * .7);
    prop('mailbox', dx + (driveLeft ? 2 : -2), .15, zf - s * .1, outRy + Math.PI, 1, C(vp(['#1c1d20', '#d8d4c8', '#7a1c18', '#24406a', '#9a9ca0'])));
    const wood = R() < .6, fc = wood ? C(G.pick(R, ['#7a5a3c', '#8d6d4a', '#5d4632'])).map(v => v * 1.25) : null;
    const fh = wood ? 1.8 : 1.3, zbk = hz + s * (hd / 2), Y = .15;
    const fence = (a, b, e, g) => c.at(0, Y, 0, 0, () => wood ? K.woodFence(c, a, b, e, g, fh, fc, V) : K.chainFence(c, a, b, e, g, fh));
    if (k > 0) { fence(lx0, zbk, lx0, zb); solid(lx0 - .06, zbk, lx0 + .06, zb, fh, 'fence'); }
    const gate = lx0 + 3 + R() * (lw - 6.5);
    fence(lx0, zb - s * .05, gate, zb - s * .05); solid(lx0, zb - s * .1, gate, zb, fh, 'fence');
    fence(gate + 1.6, zb - s * .05, lx1, zb - s * .05); solid(gate + 1.6, zb - s * .1, lx1, zb, fh, 'fence');
    const cam = R() < .5, dog = R() < .35 ? G.pick(R, BREEDS) : null;
    if (cam) c.at(hx, .15, hz, outRy, () => { const x = (doorX - hx) * dir - .74, d = c.det; d.m(MT.gloss, () => { d.bbox(x, 1.45, hd / 2 + .03, .055, .15, .03, KC.black, .01); d.p3 = 1; d.at(x, 1.49, hd / 2 + .046, 0, () => d.xform(M4.Rx(Math.PI / 2), () => d.lathe([[.016, 0], [.02, 0], [.02, .004], [.016, .004]], C('#3aa0ff'), 12, .5))); d.p3 = 0; }); });
    let carInfo = null;
    if (R() < .65) { const color = G.pick(R, CAR_COLORS), type2 = G.pick(R, CAR_TYPES); carInfo = { color, type: type2, name: COLOR_NAMES[color] + ' ' + TYPE_NAMES[type2], x: dx, z: zf + s * 5.5, ry: s > 0 ? Math.PI : 0 }; }
    const sched = R() < .3 ? null : { out: 6.5 + R() * 3, back: 15.5 + R() * 4.5 };
    const yard = [Math.min(lx0, lx1) + .8, Math.min(zbk, zb) + .8, Math.max(lx0, lx1) - .8, Math.max(zbk, zb) - .8];
    if (dog) {
      const dhx = (lx0 + lx1) / 2 + (R() - .5) * (lw - 8), dhz = (zbk + zb) / 2;
      c.at(dhx, .15, dhz, 0, () => { const b = c.det; b.m(MT.wood, () => { b.box(0, 0, 0, 1.2, .8, 1.0, C('#9a7a54')); b.gable(0, .8, 0, 1.4, .5, 1.2, C('#7a4a34')); }); b.m(MT.plain, () => { b.quad([-.25, 0, .505], [.25, 0, .505], [.25, .62, .505], [-.25, .62, .505], [0, 0, 1], L(.008)); }); }); solidC(dhx, dhz, 1.2, 1.0, 1, 'doghouse');
      dogs.push({ breed: dog, yard, x: (yard[0] + yard[2]) / 2, z: (yard[1] + yard[3]) / 2, h: 0, tx: 0, tz: 0, t: 0, bark: 0, size: { chihuahua: .45, lab: .9, husky: .9, boxer: .85, rottweiler: 1.05, 'German shepherd': 1, 'pit bull': .85 }[dog] });
      prop('s_dog', gate - 1.2, .25, zb + s * .03, s > 0 ? 0 : Math.PI);
    }
    houses.push({ id: houses.length, addr: num + ' ' + street, x: doorX, z: front - s * 2.4, cam, dog, car: carInfo, sched, lit, tier: carInfo && carInfo.type === 'suv' ? 2 : 1, night: houses.length % 6 === 4,
      // where you stand at the front door, the back door and the back window
      ways: { front: { x: doorX, z: hz + dir * 4.72, h: dir > 0 ? Math.PI : 0, y: .57 }, back: { x: hx + dir * hw * .38, z: hz - dir * 4.72, h: dir > 0 ? 0 : Math.PI, y: .15 }, window: { x: hx - dir * hw * .25, z: hz - dir * 4.66, h: dir > 0 ? 0 : Math.PI, y: .15 } } });
    // back yard life, and the wire from the pole to the house
    if (V() < .35) c.at((lx0 + lx1) / 2, .15, (zbk + zb) / 2 + s * 1.2, V() * .4, () => clothesline(c)); else if (V() < .4) { const gx = lx0 + 2.2, gz = (zbk + zb) / 2; c.at(gx, .15, gz, V() < .5 ? 0 : Math.PI / 2, () => shed(c)); solidC(gx, gz, 1.9, 1.9, 2.2, 'shed'); }
    if (V() < .28 && !carInfo) c.at(dx + (driveLeft ? -1.9 : 1.9), .15, zf + s * 11, outRy, () => hoop(c.det, 3.05));
    if (V() < .5) { const px = poles.reduce((a, b) => Math.abs(b - hx) < Math.abs(a - hx) ? b : a, poles[0]); if (px != null) mb.m(MT.rubber, () => mb.wire([px, 7.4, pz], [hx + (px > hx ? 1 : -1) * hw * .3, 3.7, zbk], .5, C('#17181a'), .022, 8)); }
    for (let q = 0; q < 3; q++) if (V() < .5) prop('weed', lx0 + .2 + V() * .3, .15, G.lerp(zbk, zb, V()), V() * 6, .35 + V() * .3);
  }
  function clothesline(c) { const t = c.det; t.m(MT.steel, () => { for (const s of [-1, 1]) { t.rod([s * 2.2, 0, 0], [s * 2.2, 2.0, 0], .03, KC.galv, 6); t.box(s * 2.2, 1.95, 0, .05, .05, 1.0, KC.galv, 0, 0, true); } for (const z of [-.4, 0, .4]) t.wire([-2.2, 1.98, z], [2.2, 1.98, z], .06, L(.6), .012, 4); }); t.m(MT.fabric, () => { for (let x = -1.8; x < 1.7; x += .55 + V() * .3) if (V() < .75) { const w = .35 + V() * .35, h = .5 + V() * .5, col = C(vp(['#e8e8e4', '#3a5a8a', '#8a2a2a', '#d8c8a0', '#2a2a30', '#5a8a6a', '#c86a8a'])), z = vp([-.4, 0, .4]); for (const s of [-1, 1]) t.quad([x, 1.94 - h, z + s * .006], [x + w, 1.94 - h, z + s * .006], [x + w, 1.94, z + s * .006], [x, 1.94, z + s * .006], [0, 0, s], col); } }); }
  function shed(c) { const b = c.mb; b.m(MT.siding, () => b.box(0, 0, 0, 1.9, 1.75, 1.9, C('#a8b0a4'))); b.m(MT.shingle, () => b.gable(0, 1.75, 0, 2.1, .55, 2.2, C('#5a5450'), 0, C('#a8b0a4'), MT.siding)); c.prop('mdoor', 0, 0, .95, 0, .8, C('#d8d4c8')); }
  function hoop(t, h) { t.m(MT.steel, () => { t.rod([0, 0, -.5], [0, h - .3, -.4], .05, KC.black, 8); t.bar([0, h - .2, -.4], [0, h, 0], .06, .06, KC.black); }); t.m(MT.gloss, () => { t.bbox(0, h - .15, .02, 1.35, .9, .04, L(.78), .01); for (const [x, y, w, k] of [[0, h + .1, .5, .04], [0, h + .42, .5, .04]]) t.box(x, y, .046, w, k, .006, KC.red); for (const s of [-1, 1]) t.box(s * .25, h + .1, .046, .04, .36, .006, KC.red); }); t.m(MT.steel, () => { const n = 14, r = .225, z0 = .3; for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = (i + 1) / n * 6.283; t.rod([Math.cos(a) * r, h, z0 + Math.sin(a) * r], [Math.cos(b) * r, h, z0 + Math.sin(b) * r], .011, C('#d8541a'), 5); t.rod([Math.cos(a) * r, h, z0 + Math.sin(a) * r], [Math.cos(a + .3) * r * .6, h - .4, z0 + Math.sin(a + .3) * r * .6], .004, L(.75), 3); } t.bar([0, h, .04], [0, h, .09], .1, .02, C('#d8541a')); }); }

  /* ---------- parking lots ---------- */
  function lotFloor(c, x0, z0, x1, z1, mat = MT.oldasph, col = [.5, .5, .5], y = .155) { c.mb.p1 = 1; c.mb.m(mat, () => c.mb.flat(x0, z0, x1, z1, y, col)); c.mb.p1 = 0; const n = (x1 - x0) * (z1 - z0) / 130; for (let k = 0; k < n; k++) { const m = vp(['crack0', 'crack1', 'tar', 'oil', 'oil', 'stain', 'stain', 'litter']); c.gnd(m, x0 + 2 + V() * (x1 - x0 - 4), z0 + 2 + V() * (z1 - z0 - 4), 2 + V() * 3, 2 + V() * 3, V() * 6, { y: y + .006, fade: 60, a: m === 'oil' ? .6 : .85 }); } }
  const stripe = (c, x, z0, z1) => c.paint(x, z0, x + .11, z1, line, .164, .95);
  function stops(c, x, z) { c.prop('pstop', x, .15, z, Math.PI / 2); rail(x - .85, z, x + .85, z, .28, 'curb'); }

  const SHOPS = ['Big Mama\'s Wings', 'Lucky Wok', 'Tacos El Primo', 'Slice House', 'Burger Barn', 'Soul Kitchen', 'Pho 99', 'Crab Shack', 'Gyro King', 'Waffle Spot', 'Fish & Grits', 'Chicken Hut', 'Bayou Boil', 'Jerk Pit', 'Donut Den'];
  const SHOPC = ['#ff7a2e', '#ff3a3a', '#36d17a', '#ffcf3a', '#ff9d2e', '#c46bff', '#3ae0ff', '#ff5a7a', '#4a8cff', '#ffd27a', '#5affd2', '#ff6a3a', '#ff4a9a', '#9aff3a', '#ff9ad2'];
  const CORNER = [['Corner Mart', '#ffcf3a', true], ['Suds Laundry', '#3ae0ff', false], ['Fresh Cutz', '#ff3a6a', false], ['Cash Express', '#3aff7a', false],
    ['Phone Fix', '#c46bff', false], ['Beauty Supply', '#ff9ad2', false], ['Smoke & More', '#ffa13a', false], ['Quick Stop', '#ff5a3a', true], ['Dollar Deals', '#6affff', false]];
  /* the gun store: the fifth and the twentieth corner store, one near home and one down south */
  const GUNS = ['Ironside Arms', '#ffae3a', false], ARMS = { 4: GUNS, 19: GUNS };
  const BAND = { 'Ironside Arms': '#1a1c20', 'Lucky Wok': '#8a1818', 'Fresh Cutz': '#1c1c20', 'Smoke & More': '#242424', 'Slice House': '#28282a', 'Jerk Pit': '#1a1a1a' };
  let shopIdx = 0, cornerIdx = 0;
  function storefront(c, cx, fz, sw, H, name, hex, pickup = true, o = {}) {
    c.at(cx, .15, fz, 0, () => K.store(c, sw, H, name, BAND[name] || hex, V, Object.assign({ glow: glowList }, o)));
    if (pickup) restaurants.push({ id: restaurants.length, name, color: hex, x: cx, z: fz + 2.6 });
    else if (name === 'Cash Express') places.shops.push({ x: cx, z: fz + 2.6, name, type: 'pawn' }); else if (name === 'Ironside Arms') places.shops.push({ x: cx, z: fz + 2.6, name, type: 'guns' }); else if (name === 'Dollar Deals') places.shops.push({ x: cx, z: fz + 2.6, name, type: 'market' }); else if (name === 'Fresh Cutz' || name === 'Beauty Supply') places.shops.push({ x: cx, z: fz + 2.6, name, type: 'style' });
  }
  function shopBlock(bi, bj, x0, z0, x1, z1, own) {
    const c = chunk(x0 + 1, z0 + 1), mb = c.mb, bz0 = z0 + SW + 1, bz1 = bz0 + 14, bx0 = x0 + SW + 2, bx1 = x1 - SW - 2, H = 5.6;
    lotFloor(c, x0 + SW, z0 + SW, x1 - SW, z1 - SW); pave(x0 + SW, bz1, x1 - SW, z1 - SW);
    pave(x0 + SW, z0 + SW, bx0, z1 - SW); pave(bx1, z0 + SW, x1 - SW, z1 - SW);
    const stucco = C(G.pick(R, ['#cfc2a8', '#b9b2a6', '#d6cbb8', '#a99b88'])), cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2, W = bx1 - bx0, D = bz1 - bz0;
    c.at(cx, .15, cz, 0, () => { mb.m(MT.stucco, () => mb.box(0, 0, 0, W, H, D, stucco, 0, 0, false, false)); mb.m(MT.block, () => { mb.quad([W / 2, 0, -D / 2 - .01], [-W / 2, 0, -D / 2 - .01], [-W / 2, H, -D / 2 - .01], [W / 2, H, -D / 2 - .01], [0, 0, -1], stucco.map(v => v * .8), 0, [0, 0, W, H]); }); K.roofFlat(c, W, D, H, { p: .8, wc: stucco, c: L(.4) });
      for (let x = -W / 2 + 6; x < W / 2 - 4; x += 13.5) { c.prop('mdoor', x, 0, -D / 2 - .01, Math.PI, 1, C(vp(['#5a5e62', '#7a3a2a', '#3a4a5a']))); if (V() < .5) c.at(0, 0, -D / 2 - .02, Math.PI, () => c.wall('graf' + Math.floor(V() * 6), -x - 4.5, .5, .012, 4.2, 1.85, { rough: .8 })); c.at(0, 0, -D / 2 - .02, Math.PI, () => c.wall('streak', -x + 3, H - 3, .012, 6, 3, { a: .5 })); } });
    for (let x = bx0 + 8; x < bx1 - 6; x += 18) prop('hvac', x, H + .15, bz0 + 4, 0);
    solid(bx0, bz0, bx1, bz1, 6, 'building');
    const n = Math.max(2, Math.floor((bx1 - bx0) / 13.5)), sw = (bx1 - bx0) / n;
    const back = vp(['#8a5a48', '#6a6460', '#9a7a5a', '#5a6a70']);
    for (let k = 0; k < n; k++) { const i = shopIdx++ % SHOPS.length; storefront(c, bx0 + sw * (k + .5), bz1, sw, H, SHOPS[i], SHOPC[i], true, { pc: C(back), pm: MT.brick }); }
    // walkway in front of the stores with a curb you can hop
    curbBox(mb, bx0, bz1, bx1, bz1 + 2.1, .27, walkC.map(v => v * .95), .15); rail(bx0 + .3, bz1 + 2.06, bx1 - .3, bz1 + 2.06, .28, 'curb');
    for (let k = 0; k < n; k++) { const x = bx0 + sw * (k + .5), z = bz1 + .62; const a = [['trash', sw * .46], ['bench', -sw * .28], ['soda', -sw * .46], ['icebox', sw * .3], ['newsbox', sw * .4], ['pot', -sw * .1]]; for (const [nme, o] of a) if (V() < .4) prop(nme, x + o, .27, nme === 'bench' ? z + .1 : z - .1, 0, 1, nme === 'newsbox' ? C(vp(['#b8201a', '#1a4a8a', '#c8a01a'])) : null); prop('bollard', x + sw / 2, .15, bz1 + 2.5); }
    for (let x = x0 + SW + 3; x < x1 - SW - 2; x += 3) { stripe(c, x, bz1 + 5.5, bz1 + 10.5); stripe(c, x, z1 - SW - 6, z1 - SW - 1); if (x + 1.5 < x1 - SW - 3) { stops(c, x + 1.5, bz1 + 5.3); } }
    for (let x = x0 + SW + 4.5; x < x1 - SW - 3; x += 3) { if (R() < .35) randCar(x, bz1 + 8, R() < .5 ? 0 : Math.PI); if (R() < .3) randCar(x, z1 - SW - 3.5, R() < .5 ? 0 : Math.PI); }
    lampPost((x0 + x1) / 2 - 12, bz1 + 13, 0, 1); lampPost((x0 + x1) / 2 + 12, bz1 + 13, 0, -1);
    for (const x of [bx0 - 1.2, bx1 + 1.2]) { prop('dumpster', x, .15, bz0 + 2, Math.PI / 2 * (x < cx ? 1 : -1), 1, C(vp(['#2c4a6a', '#3a5a3a', '#5a3a2a']))); solidC(x, bz0 + 2, 1.8, 1.2, 1.5, 'dumpster'); }
    for (const s of [2, 3]) own.push({ side: s, a: bz1 + 11 - z0, b: bz1 + 17 - z0 }); own.push({ side: 1, a: (x1 - x0) / 2 - 3.4, b: (x1 - x0) / 2 + 3.4 });
  }
  /* corner stores right on the sidewalk, walk-up apartments behind */
  function cornerBlock(bi, bj, x0, z0, x1, z1, own) {
    const c = chunk(x0 + 1, z0 + 1), mb = c.mb, w = x1 - x0 - 2 * SW, h = z1 - z0 - 2 * SW, fz = z1 - SW, bz0 = fz - 12, cx = (x0 + x1) / 2, H = 4.75;
    lotFloor(c, x0 + SW, z0 + SW, x1 - SW, z1 - SW); pave(x0 + SW, z0 + SW, x1 - SW, bz0);
    const n = Math.max(2, Math.floor(w / 13)), sw = w / n, brickC = C(G.pick(R, ['#8a5a48', '#7a4a3a', '#9a8070', '#6a5a50'])).map(v => v * 1.15);
    c.at(cx, .15, (bz0 + fz) / 2, 0, () => { mb.m(MT.brick, () => mb.box(0, 0, 0, w, H, 12, brickC, 0, 0, false, false)); K.roofFlat(c, w, 12, H, { p: .85, wc: brickC, mat: MT.brick, c: L(.2) });
      mb.m(MT.concrete, () => mb.box(0, H - .1, 6.02, w + .1, .22, .12, KC.conc, 0, 0, true)); c.det.m(MT.brick, () => { for (let x = -w / 2 + .3; x < w / 2; x += .6) c.det.box(x, H + .3, 6.03, .28, .22, .1, brickC, 0, 0, true); });
      for (const s of [-1, 1]) c.at(s * w / 2, 0, 0, s * Math.PI / 2, () => { if (V() < .6) c.wall('graf' + Math.floor(V() * 6), (V() - .5) * 3, .6, .015, 5.2, 2.27); if (V() < .8) c.wall('tag' + Math.floor(V() * 8), 3.6, .8, .015, 1.6, .8); c.wall('streak', -2, 1.4, .013, 7, H - 1.4, { a: .55 }); c.det.m(MT.gloss, () => { c.det.box(-5, .3, .06, .1, H - .3, .09, KC.brown); }); if (V() < .5) c.prop('winac', 1.5, 3.1, 0, 0); });
      c.at(0, 0, -6, Math.PI, () => { for (let k = 0; k < n; k++) { c.prop('mdoor', -w / 2 + sw * (k + .5), 0, .01, 0, 1, C(vp(['#4a4e52', '#6a3224', '#2c4a3a']))); if (V() < .5) c.wall('tag' + Math.floor(V() * 8), -w / 2 + sw * (k + .5) + 2.2, .9, .015, 1.8, .9); } }); });
    solid(x0 + SW, bz0, x1 - SW, fz, 5, 'building');
    for (let k = 0; k < n; k++) { const [name, hex, pick] = ARMS[cornerIdx] || CORNER[cornerIdx % CORNER.length]; cornerIdx++; storefront(c, x0 + SW + sw * (k + .5), fz, sw, H, name, hex, pick, { pc: brickC.map(v => v * .8), pm: MT.brick }); }
    for (let x = cx - 9; x < cx + 9; x += 12) prop('hvac', x, H + .15, bz0 + 4, V() * .1, .8);
    for (let k = 0; k < 6; k++) { const x = x0 + SW + 2 + V() * (w - 4); if (V() < .7) { const m = vp(['newsbox', 'trash', 'meter', 'meter', 'mbox', 'newsbox']); prop(m, x, .15, fz + (m === 'meter' ? 2.45 : 2.3), 0, 1, m === 'newsbox' ? C(vp(['#b8201a', '#1a4a8a', '#c8a01a', '#2a7a3a'])) : null); } } if (V() < .7) prop('atm', x0 + SW + sw * .98, .15, fz + .35, 0); if (V() < .8) prop('icebox', x0 + SW + sw * .12 + .4, .15, fz + .48, 0);
    hangouts.push({ x: x0 + SW + sw * .5 + 2, z: fz + 1.4, crew: bj <= 3 ? 'north' : 'south', kind: 'store' });
    if (h > 40) {
      const ax0 = x0 + SW + 2, ax1 = x1 - SW - 2, az0 = z0 + SW + 2, az1 = az0 + 12, bc = C(G.pick(R, ['#7a4a3a', '#6a4a40', '#8a6050'])).map(v => v * 1.15);
      solid(ax0, az0, ax1, az1, 10, 'building'); for (let fl = 0; fl < 3; fl++) for (let x = ax0 + 2; x < ax1 - 1.5; x += 3.4) R();
      c.at((ax0 + ax1) / 2, .15, (az0 + az1) / 2, 0, () => { K.flats(c, ax1 - ax0, 12, 3, { c: bc, doors: [0], doorSide: 0, escape: true, escSide: 2, lit: .45 }, V); entrance(c, 0, 6); c.prop('hvac', -8, 9.9, 0); });
      for (let x = ax0 + 3; x < ax1 - 2; x += 3) stripe(c, x, az1 + 4, az1 + 9);
      for (let x = ax0 + 4.5; x < ax1 - 3; x += 3) { if (R() < .4) randCar(x, az1 + 6.5, R() < .5 ? 0 : Math.PI); stops(c, x, az1 + 3.8); }
    }
    for (const s of [2, 3]) own.push({ side: s, a: bz0 - 9 - z0, b: bz0 - 3 - z0 });
    prop('dumpster', x0 + SW + 6, .15, bz0 - 1.2, 0, 1, C('#3a5a3a')); solidC(x0 + SW + 6, bz0 - 1.2, 1.8, 1.4, 1.5, 'dumpster');
    lampPost(x0 + SW + 4, fz - 14, 1, 0);
  }
  /* front steps, glass door and a small roof for blocks of flats */
  function entrance(c, x, z, w = 2.6) { const b = c.mb, t = c.det; c.at(x, 0, z, 0, () => { b.m(MT.concrete, () => { b.box(0, 0, 1.0, w + .8, .5, 2.0, KC.conc); for (let k = 0; k < 3; k++) b.box(0, 0, 2.0 + .16 + k * .3, w, .5 * (3 - k) / 4, .3, KC.conc); }); b.m(MT.gloss, () => { b.box(0, .5, .03, w, 2.75, .12, KC.dark); }); K.glassRoom(b, -w / 2 + .1, w / 2 - .1, .56, 2.9, .1, -w / 2, w / 2, 1, true); t.m(MT.steel, () => { t.box(0, .5, .12, .07, 2.4, .06, KC.alu); t.box(0, 2.7, .12, w - .1, .07, .06, KC.alu, 0, 0, true); t.rod([-.12, 1.3, .2], [-.12, 1.8, .2], .015, KC.steel, 5); t.rod([.12, 1.3, .2], [.12, 1.8, .2], .015, KC.steel, 5); for (const s of [-1, 1]) { t.tube([[s * (w / 2 + .3), .5, .1], [s * (w / 2 + .3), 1.4, .1], [s * (w / 2 + .3), 1.4, 1.95], [s * (w / 2 + .3), .95, 2.9], [s * (w / 2 + .3), 0, 2.9]], .025, KC.black, 6); } }); b.m(MT.gloss, () => b.bbox(0, 3.2, .85, w + 1.0, .16, 1.8, KC.dark, .02)); t.p3 = 0; t.m(MT.lens, () => t.box(0, 3.185, .9, .5, .015, .3, C('#ffe2b4'), .8, 0, true)); const g = c.world(0, 1.1); glow(g[0], g[1], 3.0, [1, .82, .58], .4); }); }

  /* ---------- apartments ---------- */
  function aptBlock(bi, bj, x0, z0, x1, z1, isHome, own) {
    const c = chunk(x0 + 1, z0 + 1), mb = c.mb;
    lotFloor(c, x0 + SW, z0 + SW, x1 - SW, z1 - SW); pave(x0 + SW, z0 + SW, x1 - SW, z1 - SW);
    const brick = C(G.pick(R, ['#7a4a3a', '#8a5c48', '#6a5a50', '#9a8a78'])).map(v => v * 1.15);
    const blds = [[x0 + SW + 3, z0 + SW + 3, x1 - SW - 3, z0 + SW + 15, 0], [x1 - SW - 15, z0 + SW + 20, x1 - SW - 3, z1 - SW - 4, 1]], hx = x0 + SW + 10, hz = z0 + SW + 15;
    for (const [a, b, d, e, bidx] of blds) {
      solid(a, b, d, e, 10, 'building');
      for (let fl = 0; fl < 3; fl++) { if (bidx === 0) for (let x = a + 2; x < d - 1.5; x += 3.4) { R(); R(); } else for (let z = b + 2; z < e - 1.5; z += 3.4) R(); }
      const W = d - a, D = e - b, mx = (a + d) / 2, mz = (b + e) / 2;
      c.at(mx, .15, mz, 0, () => { K.flats(c, W, D, 3, { c: brick, lit: .5, doors: [bidx === 0 ? (isHome ? hx - mx : 0) : 0], doorSide: bidx === 0 ? 0 : 3, escape: bidx === 1, escSide: 1 }, V);
        if (bidx === 0) { // open walkways with railings on the upper floors
          for (let f = 1; f < 3; f++) { const y = f * 3.1 + .35; mb.m(MT.concrete, () => mb.box(0, y, D / 2 + .7, W, .16, 1.4, KC.conc, 0, 0, true)); c.det.m(MT.steel, () => { for (const yy of [1.05, .12]) c.det.box(0, y + .16 + yy, D / 2 + 1.34, W, .05, .05, KC.black, 0, 0, true); for (let x = -W / 2; x <= W / 2; x += .16) c.det.box(x, y + .2, D / 2 + 1.34, .02, 1.02, .02, KC.black, 0, 0, false, false); }); for (let x = -W / 2 + 4; x < W / 2; x += 6.6) { c.prop('door', x, y + .16, D / 2, 0, 1, C(vp(['#3a4a5a', '#6a2a20', '#2a4a3a']))); c.prop('plamp', x + .8, y + 1.9, D / 2, 0); } }
          mb.m(MT.steel, () => { for (let x = -W / 2 + .1; x <= W / 2; x += (W - .2) / 6) mb.rod([x, 0, D / 2 + 1.3], [x, 9.3, D / 2 + 1.3], .06, KC.black, 8); }); mb.m(MT.gloss, () => mb.box(0, 9.3, D / 2 + .7, W + .2, .14, 1.6, KC.dark, 0, 0, true)); }
        else c.at(-W / 2, 0, 0, -Math.PI / 2, () => entrance(c, 0, 0));
        c.prop('hvac', W * .2, 9.9, 0); c.prop('hvac', -W * .25, 9.9, 1, Math.PI / 2); });
    }
    for (let x = x0 + SW + 4; x < x1 - SW - 18; x += 3) { stripe(c, x, z1 - SW - 7, z1 - SW - 1.5); if (R() < .4) randCar(x + 1.5, z1 - SW - 4.2, R() < .5 ? 0 : Math.PI); }
    lampPost(x0 + 22, z0 + 34, 1, 0);
    own.push({ side: 1, a: 24, b: 31 }, { side: 2, a: 30, b: 37 }); 
    // front walk, planted strip and a row of parking under the building; some life on the open side
    const fz = z0 + SW + 15, ex = x1 - SW - 15, lx = x0 + SW; mb.m(MT.sidewalk, () => { mb.uvo = [-lx, -fz]; mb.flat(lx + 3, fz, ex, fz + 2.5, .163, walkC); mb.flat(ex - 2.2, fz + 2.5, ex, z1 - SW - 2, .163, walkC); mb.uvo = [0, 0]; });
    for (const [u0, u1] of [[lx + .5, hx - 2.4], [hx + 6.4, hx + 15], [hx + 17, ex - 3]]) { if (u1 - u0 < 2) continue; mb.m(MT.grass, () => mb.flat(u0, fz + 2.7, u1, fz + 4.7, .176, [.5, .54, .5])); curbBox(mb, u0, fz + 2.5, u1, fz + 2.7, .185, curbC, .155); curbBox(mb, u0, fz + 4.7, u1, fz + 4.9, .185, curbC, .155); curbBox(mb, u0 - .2, fz + 2.5, u0, fz + 4.9, .185, curbC, .155); curbBox(mb, u1, fz + 2.5, u1 + .2, fz + 4.9, .185, curbC, .155); rail(u0, fz + 4.8, u1, fz + 4.8, .19, 'curb'); for (let q = u0 + .8; q < u1 - .4; q += .9) if (V() < .72) prop(vp(['shrub', 'shrub', 'flower', 'weed']), q, .17, fz + 3.7 + (V() - .5) * .7, V() * 6, .55 + V() * .3, G.jit(V, [1, 1, 1], .25)); if (u1 - u0 > 7) { const tx = (u0 + u1) / 2, k = V(); prop('mapleW', tx, .15, fz + 3.7, k * 6, .82); prop('mapleL', tx, .15, fz + 3.7, k * 6, .82, G.jit(V, [1, 1, 1], .2)); solidC(tx, fz + 3.7, .4, .4, 4, 'tree'); } }
    for (let x = hx + 7; x < ex - 3.2; x += 3) { stripe(c, x, fz + 5.6, fz + 10.6); prop('pstop', x + 1.55, .155, fz + 5.7, 0); if (V() < .55) car(x + 1.55, fz + 8.3, V() < .7 ? Math.PI : 0, vp(CAR_TYPES), vp(CAR_COLORS)); }
    prop('chair', lx + 5.5, .163, fz + .9, .3, 1, C('#e8e8e4')); prop('chair', lx + 6.8, .163, fz + 1.0, -.4, 1, C('#3a8a8a')); prop('mbox', hx + 5, .16, fz + .6, 0); prop('bin', ex - 1, .16, fz + 1.2, Math.PI, 1, C('#2a4a34')); prop('bin', ex - 1.9, .16, fz + 1.2, Math.PI, 1, C('#26364e')); prop('acunit', lx + 1.6, .155, fz + .7, 0);
    for (const [v0, v1] of [[fz + 7, fz + 11], [fz + 20.5, z1 - SW - 9]]) { if (v1 - v0 < 2) continue; const e1 = lx + 3.4; mb.m(MT.grass, () => mb.flat(lx, v0, e1, v1, .176, [.5, .54, .5])); curbBox(mb, e1, v0 - .2, e1 + .2, v1 + .2, .185, curbC, .155); curbBox(mb, lx, v0 - .2, e1, v0, .185, curbC, .155); curbBox(mb, lx, v1, e1, v1 + .2, .185, curbC, .155); rail(e1 + .1, v0, e1 + .1, v1, .19, 'curb'); for (let q = v0 + .7; q < v1 - .4; q += 1.1) if (V() < .8) prop(vp(['shrub', 'shrub', 'weed', 'flower']), lx + .9 + V() * 1.7, .17, q, V() * 6, .7 + V() * .3, G.jit(V, [1, 1, 1], .25)); if (v1 - v0 > 6) for (const q of [v0 + 2.5, v1 - 2.5]) { const k = V() * 6; prop('oakW', lx + 1.7, .15, q, k, .8); prop('oakL', lx + 1.7, .15, q, k, .8, G.jit(V, [1, 1, 1], .2)); solidC(lx + 1.7, q, .45, .45, 4, 'tree'); } }
    if (isHome) { // somebody's homemade setup in the open part of the lot
      const px = lx + 17, pz = fz + 22; kicker(c, px - 6, pz, Math.PI / 2, 2.2, 2.3, .55); railBar(c, px + 1, pz + 4.6, px + 8.5, pz + 4.6, .32, C('#c83a2a')); ledge(c, px + 6, pz - 3.4, 0, 5, .7, .34); prop('cone', px - 8.2, .16, pz - 1.6); prop('cone', px - 8.2, .16, pz + 1.6); c.gnd('graf2', px + 3, pz + .6, 4.4, 1.9, 0, { y: .167, fade: 80 }); places.skate.push({ x: px, z: pz, r: 13, name: 'Home lot' });
      { const hz2 = fz + 27, bx = lx + 4.2; c.at(bx, .155, hz2, Math.PI / 2, () => hoop(mb, 3.05)); solidC(bx - .45, hz2, .2, .2, 3, 'pole'); for (const [q0, w0, q1, w1] of [[0, -2.4, 5.8, -2.32], [0, 2.32, 5.8, 2.4], [5.72, -2.4, 5.8, 2.4]]) c.paint(bx + q0, hz2 + w0, bx + q1, hz2 + w1, line, .167); } }
    prop('dumpster', x1 - SW - 18, .15, z1 - SW - 1.6, 0, 1, C('#2c4a6a')); solidC(x1 - SW - 18, z1 - SW - 1.6, 1.8, 1.4, 1.5, 'dumpster'); prop('soda', x0 + SW + 22, .15, hz + .5, 0);
    if (isHome) {
      c.at(hx, .15, hz, 0, () => { c.prop('door', 0, 0, .01, 0, 1, C('#7a2018')); c.prop('plamp', .8, 1.75, 0, 0); c.prop('pot', -.95, 0, .35, 0, 1.1); c.prop('shrub', -.95, .3, .35, 0, .45); c.det.m(MT.fabric, () => c.det.box(0, 0, .55, .9, .02, .55, C('#3a3a3c'))); mb.m(MT.gloss, () => mb.bbox(0, 2.5, .55, 1.7, .1, 1.1, KC.dark, .02)); });
      const g = [hx, hz + .8]; glow(g[0], g[1], 2.4, [1, .74, .46], .3);
      prop('hcharge', hx + 2.4, .15, hz + 1.2, 0);
      solidC(hx + 2.4, hz + 1.2, .35, .3, 1.3, 'charger');
      home = { x: hx, z: hz + 2.2 };
      chargers.push({ x: hx + 2.4, z: hz + 2.2, price: 0, name: 'Home' });
    } else hangouts.push({ x: (x0 + x1) / 2, z: z1 - SW - 10, crew: bj <= 3 ? 'north' : 'south', kind: 'lot' });
  }
  /* ---------- the projects: three brick buildings around a courtyard ---------- */
  function projectsBlock(bi, bj, x0, z0, x1, z1, own) {
    const c = chunk(x0 + 1, z0 + 1), mb = c.mb, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    mb.m(MT.grass, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .15, [.52, .48, .42]));
    const brick = C(G.pick(R, ['#7a3e30', '#6e4436'])).map(v => v * 1.2);
    const B = [[x0 + SW + 2, z0 + SW + 2, x1 - SW - 2, z0 + SW + 13, 'n'], [x0 + SW + 2, z0 + SW + 18, x0 + SW + 13, z1 - SW - 8, 'w'], [x1 - SW - 13, z0 + SW + 18, x1 - SW - 2, z1 - SW - 8, 'e']];
    for (const [a, b, d, e, side] of B) {
      solid(a, b, d, e, 10, 'building');
      for (let fl = 0; fl < 3; fl++) { if (side === 'n') for (let x = a + 2; x < d - 1.5; x += 3.2) { R(); R(); } else for (let z = b + 2; z < e - 1.5; z += 3.2) R(); }
      const W = d - a, D = e - b, ds = side === 'n' ? 0 : side === 'w' ? 1 : 3;
      c.at((a + d) / 2, .15, (b + e) / 2, 0, () => { K.flats(c, W, D, 3, { c: brick, lit: .42, doors: [0], doorSide: ds, escape: side !== 'n', escSide: side === 'w' ? 3 : 1, band: C('#a09a8e') }, V); const ry = ds === 0 ? 0 : ds === 1 ? Math.PI / 2 : -Math.PI / 2; c.at(Math.sin(ry) * W / 2, 0, Math.cos(ry) * D / 2, ry, () => entrance(c, 0, 0, 2.2)); c.prop('hvac', 0, 9.9, 0); const q = side === 'n' ? Math.PI : ry + Math.PI; c.at(Math.sin(q) * W / 2, 0, Math.cos(q) * D / 2, q, () => { if (V() < .8) c.wall('graf' + Math.floor(V() * 6), 0, .7, .014, 5.0, 2.2); c.wall('streak', 3, 5, .012, 8, 4, { a: .5 }); }); });
    }
    const pathM = (a, b, d, e) => mb.m(MT.sidewalk, () => { mb.uvo = [-a, -b]; mb.flat(a, b, d, e, .158, walkC); mb.uvo = [0, 0]; }); pathM(cx - 1.5, z0 + SW + 13, cx + 1.5, z1 - SW); pathM(x0 + SW + 13, cz - 1.5, x1 - SW - 13, cz + 1.5);
    mb.m(MT.asphalt, () => mb.flat(cx - 7, cz + 4, cx + 7, cz + 14, .16, [.42, .5, .52]));
    for (const [a, b, d, e] of [[-6.8, 4.2, 6.8, 4.3], [-6.8, 13.7, 6.8, 13.8], [-6.8, 4.2, -6.7, 13.8], [6.7, 4.2, 6.8, 13.8], [-1.8, 9.2, -1.72, 13.8], [1.72, 9.2, 1.8, 13.8], [-1.8, 9.2, 1.8, 9.28]]) c.paint(cx + a, cz + b, cx + d, cz + e, line, .166);
    pave(cx - 1.5, z0 + SW + 13, cx + 1.5, z1 - SW); pave(x0 + SW + 13, cz - 1.5, x1 - SW - 13, cz + 1.5); pave(cx - 7, cz + 4, cx + 7, cz + 14);
    c.at(cx, .15, cz + 14.2, Math.PI, () => hoop(mb, 3.05)); solidC(cx, cz + 14.6, .2, .2, 3, 'pole');
    for (const bx of [-8, 8]) { prop('bench', cx + bx, .15, cz - 4, 0); solidC(cx + bx, cz - 4, 2, .6, .6, 'bench'); rail(cx + bx - .9, cz - 4, cx + bx + .9, cz - 4, .63, 'bench'); }
    c.at(x0 + SW + 17, .15, cz - 10, 0, () => clothesline(c)); c.at(x1 - SW - 17, .15, cz - 10, .2, () => clothesline(c)); c.at(cx + 13, .15, cz - 9, .2, () => swings(c));
    for (const x of [x0 + SW + 4, x1 - SW - 4]) { prop('dumpster', x, .15, z1 - SW - 4, 0, 1, C('#3a5a3a')); solidC(x, z1 - SW - 4, 1.8, 1.2, 1.5, 'dumpster'); }
    for (let k = 0; k < 6; k++) tree(x0 + SW + 16 + R() * (x1 - x0 - 38), z1 - SW - 3 - R() * 3, .15, .9);
    lampPost(cx - 5, cz, 1, 0); lampPost(cx + 5, cz + 8, -1, 0); prop('trash', cx - 6, .15, cz - 3.9); prop('trash', cx + 9.5, .15, cz + 5);
    hangouts.push({ x: cx, z: cz + 2, crew: bj <= 3 ? 'north' : 'south', kind: 'projects' }, { x: cx + 4, z: cz + 10, crew: bj <= 3 ? 'north' : 'south', kind: 'court' });
  }
  function swings(c) { const b = c.det; b.m(MT.steel, () => { for (const s of [-1, 1]) { b.rod([s * 2, 2.4, 0], [s * 2.2, 0, 1.0], .035, C('#c83a2a'), 7); b.rod([s * 2, 2.4, 0], [s * 2.2, 0, -1.0], .035, C('#c83a2a'), 7); } b.rod([-2.1, 2.4, 0], [2.1, 2.4, 0], .04, C('#2a5ab0'), 8); for (const x of [-1.1, .5]) for (const s of [0, .5]) b.rod([x + s, 2.4, 0], [x + s, .55, .06], .006, KC.galv, 3); }); b.m(MT.rubber, () => { for (const x of [-1.1, .5]) b.box(x + .25, .52, .06, .5, .03, .2, KC.black, 0, 0, true); }); }

  /* ---------- gas station with EV chargers ---------- */
  function gasBlock(bi, bj, x0, z0, x1, z1, own) {
    const c = chunk(x0 + 1, z0 + 1), mb = c.mb, t = c.det, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2 + 2, red = C('#c01a16');
    lotFloor(c, x0 + SW, z0 + SW, x1 - SW, z1 - SW, MT.concrete, C('#9a978e')); pave(x0 + SW, z0 + SW, x1 - SW, z1 - SW);
    for (const [px, pz] of [[-8, -4], [8, -4], [-8, 6], [8, 6]]) { mb.m(MT.gloss, () => { mb.bbox(cx + px, .15, cz + pz, .45, 5, .45, L(.72), .03); mb.box(cx + px, .15, cz + pz, .5, .9, .5, red); }); solidC(cx + px, cz + pz, .45, .45, 5, 'pillar'); }
    c.at(cx, 5.1, cz + 1, 0, () => { mb.m(MT.gloss, () => { mb.box(0, 0, 0, 20, .85, 14, L(.74), 0, 0, true); for (const s of [-1, 1]) { mb.box(0, .12, s * 7.02, 20.08, .5, .06, red); mb.box(s * 10.02, .12, 0, .06, .5, 14.08, red); } }); mb.p3 = 0; mb.m(MT.lens, () => { for (const x of [-7.5, -2.5, 2.5, 7.5]) for (const z of [-4.2, 0, 4.2]) mb.box(x, -.03, z, 1.1, .035, 1.1, C('#f4f6ff'), .62, 0, true); }); mb.m(MT.roof, () => mb.flat(-10, -7, 10, 7, .855, L(.5))); for (const s of [-1, 1]) c.at(0, 0, 0, s < 0 ? Math.PI : 0, () => K.board(mb, 'FUELUP', -5, .1, 7.05, 3.2, .6, { t: .06, e: .3, bare: true })); });
    lamps.push([cx - 5, 4.6, cz + 1], [cx + 5, 4.6, cz + 1]);
    for (const px of [-4, 4]) { curbBox(mb, cx + px - 1.0, cz - 1.4, cx + px + 1.0, cz + 3.4, .3, curbC, .15); places.pumps.push({ x: cx + px, y: .3, z: cz + 1, b: solidC(cx + px, cz + 1, 1, .6, 1.8, 'pump') }); prop('trash', cx + px, .3, cz + 2.8); for (const s of [-1.1, 3.1]) prop('bollard', cx + px + (s < 0 ? -.6 : .6), .3, cz + s, 0, .9); rail(cx + px - 1, cz - 1.38, cx + px + 1, cz - 1.38, .3, 'curb'); }
    const sz0 = z0 + SW + 1;
    solid(cx - 12, sz0, cx + 12, sz0 + 8, 5, 'building');
    c.at(cx, .15, sz0 + 4, 0, () => { mb.m(MT.block, () => mb.box(0, 0, 0, 24, 4.3, 8, C('#d2ccbe'), 0, 0, false, false)); K.roofFlat(c, 24, 8, 4.3, { p: .5, wc: C('#c8241c'), mat: MT.gloss, c: L(.5) }); c.prop('hvac', 5, 4.3, 0); for (const s of [-1, 1]) c.at(s * 12, 0, 0, s * Math.PI / 2, () => { c.wall('tag' + Math.floor(V() * 8), 1.5, .8, .014, 1.8, .9); c.prop('mdoor', -2, 0, .01, 0, 1, C('#5a6066')); c.wall('streak', 0, 1.3, .012, 7, 3, { a: .5 }); }); });
    c.at(cx, .15, sz0 + 8, 0, () => K.store(c, 17, 4.3, 'Quick Stop', '#c81818', V, { glow: glowList, pc: C('#8a8478'), pm: MT.block, frame: KC.alu }));
    for (const [n, x] of [['icebox', -9.6], ['soda', 9.3], ['soda', 10.4], ['newsbox', -11], ['trash', 7.6]]) prop(n, cx + x, .15, sz0 + 8.5, 0, 1, n === 'newsbox' ? C('#1a4a8a') : null); prop('atm', cx - 7.9, .15, sz0 + 8.4);
    const ex = x1 - SW - 5;
    for (const dz of [-4, 2]) {
      prop('evc', ex + 2.5, .15, cz + dz, -Math.PI / 2); mb.m(MT.oldasph, () => mb.flat(ex - 2, cz + dz - 1.2, ex + 2, cz + dz + 1.2, .158, [.12, .34, .62])); c.paint(ex - 2, cz + dz - 1.25, ex + 2, cz + dz - 1.15, line, .165); c.paint(ex - 2, cz + dz + 1.15, ex + 2, cz + dz + 1.25, line, .165);
      solidC(ex + 2.5, cz + dz, .5, .4, 1.6, 'charger');
      chargers.push({ x: ex, z: cz + dz, price: .25, name: 'QuikCharge' });
    }
    c.at(ex + 3.6, .15, cz - 1, -Math.PI / 2, () => { t.m(MT.steel, () => { for (const s of [-1, 1]) t.rod([s * .8, 0, 0], [s * .8, 2.9, 0], .04, KC.black, 7); }); K.board(t, 'QUIK', 0, 2.1, .02, 2.1, .79, { t: .06, e: .34 }); });
    lampPost(x0 + 10, z1 - 8, 1, 0);
    c.at(x0 + SW + 3.2, .15, z1 - SW - 2.2, 0, () => { curbBox(mb, -1.6, -.8, 1.6, .8, .35, KC.conc, 0); mb.m(MT.gloss, () => { for (const s of [-1, 1]) mb.bbox(s * 1.25, 0, 0, .22, 5.4, .22, L(.72), .02); }); K.board(mb, 'GAS', 0, 2.5, 0, 2.7, 2.03, { t: .12, two: true, e: .34 }); K.board(mb, 'FUELUP', 0, 4.65, 0, 2.7, .5, { t: .14, two: true, e: .34 }); for (let k = 0; k < 5; k++) c.prop('flower', -1.2 + k * .6, .3, .2, V() * 6, .5); });
    own.push({ side: 1, a: 14, b: 22 }, { side: 1, a: x1 - x0 - 24, b: x1 - x0 - 16 }, { side: 2, a: z1 - z0 - 24, b: z1 - z0 - 16 }, { side: 3, a: z1 - z0 - 16, b: z1 - z0 - 9 });
    hangouts.push({ x: cx - 9, z: sz0 + 10.5, crew: bj <= 3 ? 'north' : 'south', kind: 'gas' });
  }

  /* ---------- park ---------- */
  function parkBlock(bi, bj, x0, z0, x1, z1, own) {
    const c = chunk(x0 + 1, z0 + 1), mb = c.mb, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rr = Math.min(x1 - x0, z1 - z0) / 2 - 10;
    mb.m(MT.grass, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .15, [.5, .54, .5]));
    const r0 = rr - 1.2, r1 = rr + 1.2; noGrass.push([cx, cz, r0 - .15, r1 + .15]);
    mb.m(MT.concrete, () => { for (let i = 0; i < 40; i++) { const a0 = i / 40 * Math.PI * 2, a1 = (i + 1) / 40 * Math.PI * 2; mb.quad([cx + Math.cos(a0) * r0, .158, cz + Math.sin(a0) * r0], [cx + Math.cos(a1) * r0, .158, cz + Math.sin(a1) * r0], [cx + Math.cos(a1) * r1, .158, cz + Math.sin(a1) * r1], [cx + Math.cos(a0) * r1, .158, cz + Math.sin(a0) * r1], [0, 1, 0], walkC); } });
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr; pave(x - 1.8, z - 1.8, x + 1.8, z + 1.8); }
    const pathM = (a, b, d, e) => mb.m(MT.sidewalk, () => { mb.uvo = [-a, -b]; mb.flat(a, b, d, e, .159, walkC); mb.uvo = [0, 0]; }); pathM(cx - 1.2, z0 + SW, cx + 1.2, cz - r0); pathM(cx - 1.2, cz + r0, cx + 1.2, z1 - SW);
    pave(cx - 1.2, z0 + SW, cx + 1.2, cz - r0 + 1); pave(cx - 1.2, cz + r0 - 1, cx + 1.2, z1 - SW);
    const plaza = bi === 7; if (plaza) skatePlaza(c, cx, cz); else {
    mb.m(MT.asphalt, () => mb.flat(cx - 8, cz - 5, cx + 8, cz + 5, .16, [.3, .44, .56])); pave(cx - 8, cz - 5, cx + 8, cz + 5);
    for (const [a, b, d, e] of [[-7.9, -4.9, 7.9, -4.82], [-7.9, 4.82, 7.9, 4.9], [-7.9, -4.9, -7.82, 4.9], [7.82, -4.9, 7.9, 4.9], [-.04, -4.9, .04, 4.9], [-7.9, -1.8, -3.6, -1.72], [-7.9, 1.72, -3.6, 1.8], [-3.68, -1.8, -3.6, 1.8], [3.6, -1.8, 7.9, -1.72], [3.6, 1.72, 7.9, 1.8], [3.6, -1.8, 3.68, 1.8]]) c.paint(cx + a, cz + b, cx + d, cz + e, line, .167);
    for (let k = 0; k < 28; k++) { const a0 = k / 28 * 6.283, a1 = (k + 1) / 28 * 6.283, q = 1.3, w = .08; c.paintQ([cx + Math.cos(a0) * q, .167, cz + Math.sin(a0) * q], [cx + Math.cos(a1) * q, .167, cz + Math.sin(a1) * q], [cx + Math.cos(a1) * (q + w), .167, cz + Math.sin(a1) * (q + w)], [cx + Math.cos(a0) * (q + w), .167, cz + Math.sin(a0) * (q + w)], line); }
    for (const sx of [-1, 1]) { const hx = cx + sx * 7.6; c.at(hx + sx * .15, .15, cz, sx > 0 ? -Math.PI / 2 : Math.PI / 2, () => hoop(mb, 3.05)); solidC(hx + sx * .5, cz, .2, .2, 3, 'pole'); }
    }
    for (let i = 0; i < 22; i++) { const a = R() * Math.PI * 2, d = rr + 3 + R() * 4; const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (Math.abs(x - cx) > 2.5 && Math.abs(z - cz) > 2.5 && x > x0 + 5 && x < x1 - 5 && z > z0 + 5 && z < z1 - 5) tree(x, z, .15, .9 + R() * .4, R() < .3 ? 'pine' : null); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + .4, x = cx + Math.cos(a) * (rr - 2.4), z = cz + Math.sin(a) * (rr - 2.4), ry = -a + Math.PI / 2 + Math.PI; prop('bench', x, .15, z, ry); solidC(x, z, 1.4, 1.4, .6, 'bench'); prop('trash', x + Math.cos(ry) * 1.5, .15, z - Math.sin(ry) * 1.5); rail(x - Math.cos(ry) * .9, z + Math.sin(ry) * .9, x + Math.cos(ry) * .9, z - Math.sin(ry) * .9, .62, 'bench'); }
    lampPost(cx + rr * .7, cz - rr * .7, -1, 0); lampPost(cx - rr * .7, cz + rr * .7, 1, 0);
    for (let k = 0; k < 40; k++) { const a = V() * 6.28, d = rr + 1.8 + V() * 8, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (x > x0 + 4 && x < x1 - 4 && z > z0 + 4 && z < z1 - 4 && Math.abs(x - cx) > 2) prop(vp(['weed', 'fern', 'shrub', 'flower']), x, .15, z, V() * 6, .6 + V() * .6, G.jit(V, [1, 1, 1], .4)); }
    if (!plaza) { c.at(cx - rr * .62, .15, cz - rr * .15, .3, () => swings(c)); skateSpot(c, cx, cz + rr * .54, 0, 'park'); places.skate.push({ x: cx, z: cz + rr * .54, r: 12, name: 'North court' }); }
    hangouts.push({ x: plaza ? cx - 16.5 : cx + 4, z: plaza ? cz + 9.5 : cz + 6.5, crew: bj <= 3 ? 'north' : 'south', kind: 'court' });
  }

  /* ---------- places to ride: ramps, rails, ledges ---------- */
  /* ramp: goes up along local +z over length len to height h; run-up end is at -len/2. Used by the player's ground height. */
  function kicker(c, x, z, ry, w, len, h, mat = MT.wood, col = C('#a8865c'), curve = .55) {
    const b = c.mb, n = 8, H = t => h * Math.pow(t, 1 + curve); c.at(x, .155, z, ry, () => { b.m(mat, () => { for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, z0 = (t0 - .5) * len, z1 = (t1 - .5) * len; b.quad([-w / 2, H(t0), z0], [w / 2, H(t0), z0], [w / 2, H(t1), z1], [-w / 2, H(t1), z1], [0, len / n, -(H(t1) - H(t0))], col); for (const s of [-1, 1]) b.quad([s * w / 2, 0, z0], [s * w / 2, 0, z1], [s * w / 2, H(t1), z1], [s * w / 2, H(t0), z0], [s, 0, 0], col.map(v => v * .8)); } b.quad([-w / 2, 0, len / 2], [w / 2, 0, len / 2], [w / 2, h, len / 2], [-w / 2, h, len / 2], [0, 0, 1], col.map(v => v * .7)); }); c.det.m(MT.steel, () => c.det.box(0, h - .012, len / 2 - .05, w, .02, .1, KC.steel)); });
    ramps.push({ x, z, s: Math.sin(ry), c: Math.cos(ry), w: w / 2, len, h, k: 1 + curve });
  }
  function railBar(c, x0, z0, x1, z1, h, col = KC.steel) { c.mb.m(MT.steel, () => { c.mb.rod([x0, .155 + h, z0], [x1, .155 + h, z1], .032, col, 9, .032, 0, true); const L0 = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L0 / 1.8) + 1); for (let i = 0; i < n; i++) { const t = .06 + .88 * i / (n - 1), x = G.lerp(x0, x1, t), z = G.lerp(z0, z1, t); c.mb.rod([x, .155, z], [x, .155 + h, z], .024, col, 7); } }); rail(x0, z0, x1, z1, .155 + h, 'rail'); }
  function ledge(c, x, z, ry, len, w, h, col = KC.conc) { const co = Math.cos(ry), si = Math.sin(ry), hz = Math.abs(si) > .5, X = hz ? w / 2 : len / 2, Z = hz ? len / 2 : w / 2; curbBox(c.mb, x - X, z - Z, x + X, z + Z, .155 + h, col, .15); c.det.m(MT.steel, () => { for (const s of [-1, 1]) hz ? c.det.box(x + s * (X - .02), .155 + h - .035, z, .045, .038, len - .1, KC.steel) : c.det.box(x, .155 + h - .035, z + s * (Z - .02), len - .1, .038, .045, KC.steel); }); solid(x - X, z - Z, x + X, z + Z, .155 + h, 'ledge'); for (const s of [-1, 1]) hz ? rail(x + s * (X - .03), z - Z, x + s * (X - .03), z + Z, .165 + h, 'ledge') : rail(x - X, z + s * (Z - .03), x + X, z + s * (Z - .03), .165 + h, 'ledge'); }
  function skateSpot(c, x, z, ry, size) {
    if (size === 'park') { c.mb.m(MT.concrete, () => c.mb.flat(x - 9, z - 4.6, x + 9, z + 4.6, .157, walkC)); pave(x - 9, z - 4.6, x + 9, z + 4.6); kicker(c, x - 5.2, z + 1.6, Math.PI / 2, 2.2, 2.4, .55); kicker(c, x + 5.2, z + 1.6, -Math.PI / 2, 2.2, 2.4, .55); ledge(c, x, z + 1.6, 0, 4.4, .9, .34); railBar(c, x - 3.4, z - 2.2, x + 3.4, z - 2.2, .38, C('#c83a2a')); c.gnd('graf0', x, z - 3.6, 3.6, 1.5, 0, { y: .165 }); return; }
    // a homemade skate park on the empty lot: bank ramps at both ends, a box in the middle, rails and ledges either side
    c.mb.m(MT.concrete, () => c.mb.flat(x - 17, z - 11, x + 17, z + 11, .158, C('#9c988e'))); pave(x - 17, z - 11, x + 17, z + 11); for (let k = 0; k < 14; k++) { const n = vp(['crack0', 'crack1', 'stain', 'tar', 'oil']); c.gnd(n, x + (V() - .5) * 30, z + (V() - .5) * 19, 3.4, 3.4, V() * 6, { y: .166, fade: 60, a: n === 'oil' || n === 'stain' ? .4 : .9 }); } for (let k = 0; k < 6; k++) c.gnd('graf' + k, x - 13 + k * 5.2, z + (k & 1 ? 8.4 : -8.6), 4, 1.75, V() < .5 ? 0 : Math.PI, { y: .167, fade: 90 });
    if (size === 'gap') { // the other lot: a gap over a barrier, a long low pad to ride on one wheel, a long rail
      for (const s of [-1, 1]) { kicker(c, x + s * 15.2, z + 2.4, s * Math.PI / 2, 8, 3.6, 1.3, MT.wood, C('#8f7452'), .9); solid(x + s * 17.05 - .15, z - 1.6, x + s * 17.05 + .15, z + 6.4, .9, 'ramp'); }
      kicker(c, x - 9.2, z - 4.2, Math.PI / 2, 3.4, 3, .92); kicker(c, x - .6, z - 4.2, -Math.PI / 2, 3.4, 3.6, .8); prop('jersey', x - 5.1, .16, z - 4.2, Math.PI / 2); solidC(x - 5.1, z - 4.2, .6, 3, .95, 'ledge'); prop('barrel', x - 5.1, .16, z - 1.9); prop('barrel', x - 5.1, .16, z - 6.5);
      ledge(c, x + 8.4, z - 5, 0, 8, 2.8, .22); railBar(c, x - 1, z + 1.2, x + 10, z + 1.2, .46, C('#c83a2a')); ledge(c, x - 7.5, z + 6.4, 0, 7.5, .8, .42); ledge(c, x + 6.5, z + 7.4, 0, 5, .8, .56); railBar(c, x - 10, z + 2, x - 4, z + 2, .3, C('#d8a818'));
      prop('cone', x - 11.8, .16, z - 6.8); prop('cone', x + 2.8, .16, z - 7.2); prop('bench', x + 13, .16, z + 9.9, Math.PI); return; }
    kicker(c, x - 15.2, z, -Math.PI / 2, 9, 3.4, 1.15, MT.wood, C('#b08c60'), .9); kicker(c, x + 15.2, z, Math.PI / 2, 9, 3.4, 1.15, MT.wood, C('#b08c60'), .9); solid(x - 17.2, z - 4.5, x - 16.9, z + 4.5, .8, 'ramp'); solid(x + 16.9, z - 4.5, x + 17.2, z + 4.5, .8, 'ramp');
    kicker(c, x - 3.9, z, Math.PI / 2, 3.2, 2.6, .62); kicker(c, x + 3.9, z, -Math.PI / 2, 3.2, 2.6, .62); c.mb.m(MT.wood, () => { c.mb.box(x, .155, z, 5.2, .62, 3.2, C('#a8865c')); }); solid(x - 2.6, z - 1.6, x + 2.6, z + 1.6, .775, 'deck'); railBar(c, x - 2.4, z + .1, x + 2.4, z + .1, .62 + .34, C('#d8a818'));
    ledge(c, x - 5, z + 6.2, 0, 6, .8, .36); ledge(c, x + 5.5, z + 6.2, 0, 4.4, .8, .5); railBar(c, x - 8, z - 5.4, x + 1.5, z - 5.4, .42); railBar(c, x + 4, z - 6.2, x + 10, z - 6.2, .34, C('#2a6ab0'));
    prop('cone', x - 9, .16, z + 9.6); prop('cone', x + 10, .16, z - 9.4); prop('barrel', x + 12.6, .16, z + 8.8); prop('jersey', x + 1, .16, z + 10.4, 0); solidC(x + 1, z + 10.4, 3, .6, .95, 'ledge'); rail(x - .5, z + 10.4, x + 2.5, z + 10.4, .97, 'ledge'); prop('bench', x - 11, .16, z + 9.9, Math.PI);
  }

  /* the skate plaza: smooth concrete, a quarter pipe at each end, a box with a rail in the middle, ledges and a long flat rail */
  function skatePlaza(c, x, z) {
    const pale = C('#b9b5ab'), A = [x - 15, z - 11, x + 15, z + 11]; c.mb.m(MT.concrete, () => c.mb.flat(A[0], A[1], A[2], A[3], .158, pale)); pave(...A);
    for (let k = -2; k < 3; k++) c.paint(x + k * 5 - .012, z - 11, x + k * 5 + .012, z + 11, L(.18), .160, .7); for (const q of [-3.7, 3.7]) c.paint(x - 15, z + q - .012, x + 15, z + q + .012, L(.18), .160, .7);
    for (let k = 0; k < 9; k++) c.gnd(vp(['crack0', 'crack1', 'stain', 'tar']), x + (V() - .5) * 27, z + (V() - .5) * 19, 3, 3, V() * 6, { y: .164, fade: 60, a: .5 }); c.gnd('graf4', x, z + 4.3, 6.4, 2.8, 0, { y: .165, fade: 90 }); c.gnd('graf1', x - 9, z - 8.6, 4, 1.75, 0, { y: .165, fade: 90 }); c.gnd('graf2', x + 9.4, z + 8.8, 4, 1.75, Math.PI, { y: .165, fade: 90 });
    for (const s of [-1, 1]) { kicker(c, x + s * 12.9, z, s * Math.PI / 2, 14, 4.2, 1.5, MT.concrete, pale, 1.05); c.mb.m(MT.concrete, () => c.mb.box(x + s * 15.35, .15, z, .7, 1.5, 14, pale, 0, 0, false)); solid(x + s * 15.35 - .35, z - 7, x + s * 15.35 + .35, z + 7, 1.05, 'ramp'); }
    kicker(c, x - 4.7, z, Math.PI / 2, 4, 3.2, .8, MT.concrete, C('#c4beb0'), .5); kicker(c, x + 4.7, z, -Math.PI / 2, 4, 3.2, .8, MT.concrete, C('#c4beb0'), .5); c.mb.m(MT.concrete, () => c.mb.box(x, .155, z, 6.2, .8, 4, C('#c4beb0'))); solid(x - 3.1, z - 2, x + 3.1, z + 2, .955, 'deck'); railBar(c, x - 2.8, z + .7, x + 2.8, z + .7, .8 + .34, C('#d8a818'));
    ledge(c, x - 4.4, z - 7.7, 0, 8, .9, .42); ledge(c, x + 6.4, z - 7.7, 0, 6.4, 2.6, .2); railBar(c, x - 4.6, z + 7.4, x + 5, z + 7.4, .42, C('#c83a2a')); kicker(c, x - 7.5, z + 7.4, Math.PI / 2, 2.6, 2.6, .55, MT.wood, C('#b08c60'));
    for (const [q, w] of [[-10.6, 0], [10.6, 0]]) { prop('bench', x + q, .16, z + 10.3, Math.PI); prop('trash', x + q + 1.6, .16, z + 10.4); void w; } for (const [a, b] of [[-15.6, -11.6], [15.6, -11.6], [-15.6, 11.6], [15.6, 11.6]]) lampPost(x + a, z + b, -Math.sign(a), 0);
    places.skate.push({ x, z: z + 4, r: 20, name: 'Skate plaza', crowd: [['dance', -5.2, 9.9], ['dance', -3.6, 10.2], ['film', -1.4, 9.7], ['film', 1.8, 9.9], ['talk', 4.2, 10.2], ['talk', 5.2, 9.9], ['cheer', 7.4, 10]].map(([k, a, b]) => [k, x + a, z + b, Math.PI + (V() - .5) * .5]) });
  }
  /* a pile of packed dirt to jump off or land on. Same rules as kicker(), softer to look at */
  function mound(c, x, z, ry, w, len, h, curve = .5) {
    const n = 9, H = t => h * Math.pow(t, 1 + curve), q = v => .16 + v * .62, b = c.mb, col = C('#8d6f4c').map(v => v * 1.5); c.at(x, .15, z, ry, () => b.m(MT.dirt, () => {
      const R0 = []; for (let i = 0; i <= n; i++) { const t = i / n, y = H(t), zz = (t - .5) * len, o = q(y), wob = () => (V() - .5) * .12; R0.push([[-w / 2 - o + wob(), 0, zz], [-w / 2, y + .006, zz], [w / 2, y + .006, zz], [w / 2 + o + wob(), 0, zz]]); }
      const N = [[-.75, .66, 0], [0, 1, -.2], [0, 1, -.2], [.75, .66, 0]], I = R0.map((r, i) => r.map((p, k) => b.vert(p, [N[k][0], N[k][1], k === 1 || k === 2 ? -(H(Math.min(1, (i + 1) / n)) - H(Math.max(0, (i - 1) / n))) / (2 * len / n) : 0], col.map(v => v * (.9 + V() * .2)), 0, p[0], p[2]))); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { b.faceN(I[i][k], I[i][k + 1], I[i + 1][k + 1]); b.faceN(I[i][k], I[i + 1][k + 1], I[i + 1][k]); }
      const e = R0[n], back = e.map(p => [p[0] * (p[1] ? 1 : 1.02), 0, len / 2 + (p[1] ? h * .42 : .1)]), J = [...e, ...back].map((p, k) => b.vert(p, [0, .5, .86], col.map(v => v * (.85 + V() * .2)), 0, p[0], p[1])); for (let k = 0; k < 3; k++) { b.faceN(J[k], J[k + 1], J[k + 5]); b.faceN(J[k], J[k + 5], J[k + 4]); } }));
    ramps.push({ x, z, s: Math.sin(ry), c: Math.cos(ry), w: w / 2, len, h, k: 1 + curve });
  }
  /* two lines of dirt jumps on the back half of the lot on 1st Ave */
  function dirtJumps(c, x0, z0) {
    const P = Math.PI / 2, A = z0 + 41.5, B = z0 + 48.8; mound(c, x0 + 14, A, P, 4.2, 4.4, 1.3); mound(c, x0 + 24.2, A, -P, 4.6, 5.6, 1.15, .1);
    for (const [x, h] of [[33, .6], [39.5, .75], [46, .6]]) { mound(c, x0 + x - 1.3, A, P, 4.4, 2.6, h, .35); mound(c, x0 + x + 1.3, A, -P, 4.4, 2.6, h, .35); }
    mound(c, x0 + 47.5, B, -P, 4, 4.6, 1.55, .6); mound(c, x0 + 35.6, B, P, 4.6, 6.2, 1.3, .1); mound(c, x0 + 24, B, -P, 3.6, 3.6, .95); mound(c, x0 + 15.8, B, P, 4.2, 4.6, .8, .1);
    for (const z of [A, B]) for (let k = 0; k < 9; k++) c.gnd('stain', x0 + 6 + k * 6, z + (V() - .5), 5, 3.4, 0, { y: .157, a: .5, fade: 60 }); prop('barrel', x0 + 6, .15, A - 2.6); prop('cone', x0 + 9.6, .15, A + 2.4); prop('cone', x0 + 52, .15, B - 2.5);
    places.dirt = { x: x0 + 8, z: A, name: 'Dirt jumps' }; places.skate.push({ x: x0 + 31, z: z0 + 45, r: 23, name: 'Dirt jumps' });
  }

  /* ---------- empty lot (one of them is where the plug parks) ---------- */
  function lotBlock(bi, bj, x0, z0, x1, z1, plug, own) {
    const c = chunk(x0 + 1, z0 + 1), mb = c.mb, w = x1 - x0, h = z1 - z0, skate = !plug && h > 60;
    mb.m(MT.dirt, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .15, L(.5)));
    for (let i = 0; i < 14; i++) { const x = x0 + SW + 3 + R() * (w - 12), z = z0 + SW + 3 + R() * (h - 12), r = 1.5 + R() * 2.5; R(); const rr = []; for (let q = 0; q < 9; q++) rr.push(r * (.75 + R() * .5)); mb.m(MT.grass, () => { const c0 = mb.vert([x, .1535, z], [0, 1, 0], [.5, .47, .4]), I = rr.map((q, k) => { const a = k / 9 * 6.283; return mb.vert([x + Math.cos(a) * q, .1535, z + Math.sin(a) * q], [0, 1, 0], [.5, .47, .4]); }); for (let k = 0; k < 9; k++) mb.faceN(c0, I[k], I[(k + 1) % 9]); }); }
    const SX = (x0 + x1) / 2, SZ = z0 + SW + 21, dirt = bi === 0 && skate, inSpot = (x, z) => (skate && Math.abs(x - SX) < 18.5 && Math.abs(z - SZ) < 12.5) || (dirt && z > z0 + 37.5 && z < z0 + 52.5);
    for (let i = 0; i < 9; i++) { const x = x0 + SW + 3 + R() * (w - 12), z = z0 + SW + 3 + R() * (h - 12); if (inSpot(x, z)) { R(); R(); R(); } else bush(x, z); }
    for (let k = 0; k < 90; k++) { const x = x0 + SW + 1 + V() * (w - 8), z = z0 + SW + 1 + V() * (h - 8); if (!inSpot(x, z)) prop('weed', x, .14, z, V() * 6, .5 + V() * .8, G.jit(V, [1.05, 1, .9], .4)); }
    const fx0 = x0 + SW + .5, fx1 = x1 - SW - .5, fz0 = z0 + SW + .5, fz1 = z1 - SW - .5;
    const fence = (a, b, d, e) => { c.at(0, .15, 0, 0, () => K.chainFence(c, a, b, d, e, 2.2, !skate)); solid(a - .05, b - .05, d + .05, e + .05, 2.2, 'fence'); };
    fence(fx0, fz0, fx1, fz0); fence(fx0, fz0, fx0, fz1); fence(fx1, fz0, fx1, fz1);
    fence(fx0, fz1, (fx0 + fx1) / 2 - 3, fz1); fence((fx0 + fx1) / 2 + 3, fz1, fx1, fz1); prop('s_trespass', fx0 + 6, .15, fz1 + .04, 0); own.push({ side: 1, a: w / 2 - 3, b: w / 2 + 3 });
    if (plug) {
      const px = (x0 + x1) / 2 + 6, pz = z1 - SW - 12;
      car(px, pz, Math.PI / 2, 'sedan', '#151619');
      c.at(px - 2.62, .95, pz, 0, () => mb.xform(M4.Rz(.12), () => mb.m(MT.paint, () => mb.bbox(0, 0, 0, .06, .72, 1.45, C('#151619'), .02)))); // open trunk lid
      places.plug = { x: px - 3.9, z: pz + .5, h: -Math.PI / 2 };
    } else {
      if (!skate) car(x0 + 22, z0 + 26, .7, 'sedan', '#6a4a2a'); else { parked.push({ x: x0 + 9, z: z1 - 11, ry: .7, type: 'sedan', color: '#6a4a2a', y: .155 }); solidC(x0 + 9, z1 - 11, 4, 4, 1.6, 'car').car = parked[parked.length - 1]; }
      hangouts.push({ x: (x0 + x1) / 2 - 6, z: z1 - SW - 6, crew: bj <= 3 ? 'north' : 'south', kind: 'lot' });
    }
    for (let i = 0; i < 5; i++) { const x = x0 + w * .6 + R() * 6, z = z0 + h * .6 + R() * 6; if (inSpot(x, z)) continue; tyre(c, x, .15, z); }
    if (dirt) dirtJumps(c, x0, z0); else c.at(x0 + w * .45, .15, z0 + h * .7, .3, () => { c.det.m(MT.fabric, () => c.det.bbox(0, 0, 0, 1.9, .24, 1.4, C('#b8ae98'), .06)); c.gnd('stain', 0, 0, 1.6, 1.2, 0, { y: .245, fade: 40 }); });
    if (skate) { const two = places.skate.some(q => q.name === 'The Slab'); skateSpot(c, SX, SZ, 0, two ? 'gap' : 'big'); places.skate.push({ x: SX, z: SZ, r: 24, name: two ? 'The Gap' : 'The Slab' }); lampPost(SX - 14, SZ + 12.6, 0, -1); lampPost(SX + 14, SZ + 12.6, 0, -1); }
  }
  function tyre(c, x, y, z) { c.det.m(MT.rubber, () => c.det.at(x, y, z, 0, () => c.det.lathe([[.2, .02], [.24, 0], [.31, .0], [.335, .03], [.335, .17], [.31, .2], [.24, .2], [.2, .18], [.2, .02]], KC.rubber, 16))); }

  /* ---------- police station ---------- */
  function policeBlock(bi, bj, x0, z0, x1, z1, own) {
    const c = chunk(x0 + 1, z0 + 1), mb = c.mb, cx = (x0 + x1) / 2, bz0 = z0 + SW + 2, bz1 = bz0 + 14, blue = C('#22355c');
    lotFloor(c, x0 + SW, z0 + SW, x1 - SW, z1 - SW); pave(x0 + SW, bz1, x1 - SW, z1 - SW);
    solid(cx - 19, bz0, cx + 19, bz1, 8, 'building'); for (let fl = 0; fl < 2; fl++) for (let x = cx - 16; x <= cx + 16; x += 3.6) if (Math.abs(x - cx) > 3) R();
    c.at(cx, .15, (bz0 + bz1) / 2, 0, () => { const H = 7.4; mb.m(MT.stucco, () => mb.box(0, 0, 0, 38, H, 14, C('#d2cec4'), 0, 0, false, false)); mb.m(MT.brick, () => mb.box(0, 0, 0, 38.16, 1.3, 14.16, C('#7a5444'))); mb.m(MT.concrete, () => { mb.box(0, 1.3, 0, 38.3, .14, 14.3, KC.conc); mb.box(0, 3.7, 0, 38.14, .3, 14.14, blue); }); K.roofFlat(c, 38, 14, H, { p: .7, wc: C('#d2cec4'), cap: blue, c: L(.42) });
      for (const s of [0, 1]) c.at(0, 0, s ? -7 : 7, s ? Math.PI : 0, () => { for (let fl = 0; fl < 2; fl++) for (let x = -16.2; x <= 16.3; x += 3.6) if (s || Math.abs(x) > 3.6) c.prop('cwin', x, 1.62 + fl * 2.95, .005, 0, 1, [V(), V(), V() < .7 ? 1 : 0]); });
      for (const x of [-6, 7]) c.prop('hvac', x, H, 1); c.det.m(MT.steel, () => { c.det.rod([12, H, -3], [12, H + 7, -3], .05, KC.galv, 6, .02); for (let k = 0; k < 4; k++) c.det.box(12, H + 3 + k, -3, 1.2 - k * .2, .03, .03, KC.galv); });
      c.at(0, 0, 7, 0, () => { mb.m(MT.concrete, () => { mb.box(0, 0, 1.6, 8.4, .3, 3.2, KC.conc); for (let k = 0; k < 2; k++) mb.box(0, 0, 3.2 + .17 + k * .34, 6, .3 * (2 - k) / 3, .34, KC.conc); }); K.glassRoom(mb, -2.6, 2.6, .34, 3.3, .06, -2.6, 2.6, 12, true); c.det.m(MT.steel, () => { for (const x of [-2.6, -1.3, 0, 1.3, 2.6]) c.det.box(x, .3, .09, .08, 3.05, .1, KC.alu); for (const y of [2.55, 3.3]) c.det.box(0, y, .09, 5.3, .09, .1, KC.alu, 0, 0, true); }); mb.m(MT.concrete, () => { for (const x of [-3.5, 3.5]) mb.bbox(x, .3, 2.7, .55, 3.3, .55, C('#d2cec4'), .03); mb.bbox(0, 3.6, 1.6, 8.6, .55, 3.5, C('#d2cec4'), .03); }); K.board(mb, 'POLICE', 0, 4.35, 2.6, 4.6, .86, { t: .14, e: .36 }); const g = c.world(0, 1.5); glow(g[0], g[1], 3.3, [.8, .88, 1], .6); mb.p3 = 0; mb.m(MT.lens, () => mb.box(0, 3.58, 1.6, 3, .02, .4, C('#eef4ff'), .7, 0, true)); }); });
    const fx = cx + 8, fz = bz1 + 3; flagpole(c, fx, fz); solidC(cx + 8, bz1 + 3, .2, .2, 9, 'pole');
    for (let x = x0 + SW + 4; x < x1 - SW - 2; x += 3.2) stripe(c, x, bz1 + 6, bz1 + 11);
    let k = 0; for (let x = x0 + SW + 5.6; x < x1 - SW - 3 && k < 4; x += 6.4, k++) car(x, bz1 + 8.5, Math.PI, 'police', '#ffffff');
    lampPost(x0 + 12, z1 - 6, 1, 0); lampPost(x1 - 12, z1 - 6, -1, 0); own.push({ side: 1, a: 20, b: 28 }, { side: 3, a: bz1 + 5 - z0, b: Math.min(z1 - z0 - 4, bz1 + 12 - z0) });
    for (let q = -18; q < 19; q += 1.1) if (Math.abs(q) > 5) prop(V() < .3 ? 'flower' : 'shrub', cx + q, .15, bz1 + .7, V() * 6, .75, G.jit(V, [1, 1, 1], .2)); prop('bench', cx - 7.5, .15, bz1 + 2.6, 0); prop('trash', cx - 5.6, .15, bz1 + 2.4); prop('mbox', cx + 12, .15, bz1 + 2.6);
    places.police = { x: cx, z: bz1 + 2.2, lot: { x: x1 - SW - 6, z: z1 - SW - 4 } };
  }
  function flagpole(c, x, z) { c.mb.m(MT.steel, () => { c.mb.rod([x, .15, z], [x, 9.2, z], .055, L(.7), 9, .03); c.mb.sphere(x, 9.25, z, .08, .08, .08, KC.brass, 10, 6); }); c.at(x, 7.9, z, .3, () => { const b = c.det; b.m(MT.fabric, () => { const n = 10; for (let j = 0; j < 7; j++) for (let i = 0; i < n; i++) { const f = (u, v) => [.06 + u * 1.75, v * 1.05 - u * .1, Math.sin(u * 7) * .1 * u], y0 = j / 7, y1 = (j + 1) / 7, col = i < 4 && j > 2 ? C('#20305e') : j & 1 ? L(.8) : C('#b02428'); for (const s of [-1, 1]) b.quad(f(i / n, y0), f((i + 1) / n, y0), f((i + 1) / n, y1), f(i / n, y1), [Math.cos(i) * .3, 0, s], col); } }); }); }
  /* ---------- hospital ---------- */
  function hospitalBlock(bi, bj, x0, z0, x1, z1, own) {
    const c = chunk(x0 + 1, z0 + 1), mb = c.mb, cx = (x0 + x1) / 2, bz0 = z0 + SW + 2, bz1 = bz0 + 17;
    lotFloor(c, x0 + SW, z0 + SW, x1 - SW, z1 - SW); pave(x0 + SW, bz1, x1 - SW, z1 - SW);
    solid(cx - 24, bz0, cx + 24, bz1, 13, 'building');
    c.at(cx, .15, (bz0 + bz1) / 2, 0, () => { const H = 12.5, wc = C('#e2dfd6'); mb.m(MT.stucco, () => mb.box(0, 0, 0, 48, H, 17, wc, 0, 0, false, false)); mb.m(MT.concrete, () => { mb.box(0, 0, 0, 48.14, .6, 17.14, KC.conc2); for (const y of [3.4, 7.3, 11.2]) mb.box(0, y, 0, 48.12, .5, 17.12, C('#7a98a8')); }); K.roofFlat(c, 48, 17, H, { p: .9, wc, c: L(.5) });
      for (const s of [0, 1]) c.at(0, 0, s ? -8.5 : 8.5, s ? Math.PI : 0, () => { for (let f = 0; f < 3; f++) for (let x = -22; x <= 22; x += 2.2) { if (!s && f === 0 && Math.abs(x - 10) < 4) continue; c.prop('cwin', x, 1.45 + f * 3.9, .005, 0, 1.12, [V(), V() * .5 + .5, V() < .8 ? 1 : 0]); } }); for (const s of [-1, 1]) c.at(s * 24, 0, 0, s * Math.PI / 2, () => { for (let f = 0; f < 3; f++) for (let x = -6.6; x <= 6.7; x += 2.2) c.prop('cwin', x, 1.45 + f * 3.9, .005, 0, 1.12, [V(), V() * .5 + .5, V() < .8 ? 1 : 0]); });
      for (const x of [-14, -4, 8, 16]) c.prop('hvac', x, H, (V() - .5) * 6, 0, 1.3); c.at(0, 0, 8.5, 0, () => { mb.p3 = 0; mb.m(MT.gloss, () => { for (const [w, h] of [[1.0, 3.2], [3.2, 1.0]]) mb.box(-19, 8.6 + (3.2 - h) / 2, .12, w, h, .2, C('#e01a14'), .42); }); K.board(mb, 'HOSPITAL', -8, 11.25, .1, 8.2, 1.35, { t: .14, e: .3 });
        c.at(10, 0, 0, 0, () => { K.glassRoom(mb, -3.2, 3.2, .1, 3.0, .06, -3.2, 3.2, 11, true); c.det.m(MT.steel, () => { for (const x of [-3.2, -1.1, 0, 1.1, 3.2]) c.det.box(x, .05, .1, .08, 3.0, .1, KC.alu); c.det.box(0, 2.6, .1, 6.4, .08, .1, KC.alu, 0, 0, true); }); mb.m(MT.gloss, () => { mb.bbox(0, 3.6, 2.8, 12, .7, 5.6, L(.72), .04); for (const x of [-5.4, 5.4]) mb.cyl(x, 0, 5.0, .22, 3.6, 14, L(.7)); }); K.board(mb, 'EMERGENCY', 0, 3.62, 5.62, 4.2, .66, { t: .08, e: .4 }); mb.m(MT.lens, () => { for (const x of [-3, 0, 3]) mb.box(x, 3.585, 2.8, 1.2, .02, .6, C('#f0f6ff'), .7, 0, true); }); const g = c.world(0, 3); glow(g[0], g[1], 3.3, [.85, .93, 1], .8); for (const x of [-4.4, 4.4]) c.prop('bollard', x, 0, 5.4); }); }); });
    car(cx + 10, bz1 + 8, Math.PI / 2, 'amb', '#ffffff');
    for (let x = x0 + SW + 4; x < cx - 4; x += 3) { stripe(c, x, z1 - SW - 7, z1 - SW - 1.5); if (R() < .45) randCar(x + 1.5, z1 - SW - 4.2, 0); }
    lampPost(x0 + 12, z1 - 9, 1, 0); lampPost(x1 - 8, z1 - 9, -1, 0); own.push({ side: 1, a: x1 - x0 - 26, b: x1 - x0 - 17 }, { side: 1, a: x1 - x0 - 12, b: x1 - x0 - 5 }); for (let q = -22; q < 4; q += 1.3) prop(V() < .4 ? 'flower' : 'shrub', cx + q, .15, bz1 + .8, V() * 6, .8); prop('bench', cx - 6, .15, bz1 + 2.2, 0); prop('bench', cx - 12, .15, bz1 + 2.2, 0); prop('trash', cx - 9, .15, bz1 + 2.2); prop('soda', cx + 5, .15, bz1 + .5);
    places.hospital = { x: cx + 10, z: bz1 + 3 };
  }
  /* ---------- motel ---------- */
  function motelBlock(bi, bj, x0, z0, x1, z1, own) {
    const c = chunk(x0 + 1, z0 + 1), mb = c.mb, t = c.det, a = x0 + SW + 2, b = z0 + SW + 2, d = x1 - SW - 2, wall = C('#dcc9a4'), W = d - a;
    lotFloor(c, x0 + SW, z0 + SW, x1 - SW, z1 - SW); pave(a + 9, b + 9, x1 - SW, z1 - SW); pave(x0 + SW, b + 27, x1 - SW, z1 - SW);
    solid(a, b, d, b + 9, 7, 'building'); solid(a, b + 9, a + 9, b + 27, 7, 'building');
    c.at((a + d) / 2, .15, b + 4.5, 0, () => { mb.m(MT.stucco, () => mb.box(0, 0, 0, W, 6.4, 9, wall, 0, 0, false, false)); K.roofFlat(c, W, 9, 6.4, { p: .45, wc: C('#b8482e'), mat: MT.gloss, c: L(.36) }); c.prop('hvac', 5, 6.4, 0); }); c.at(a + 4.5, .15, b + 18, 0, () => { mb.m(MT.stucco, () => mb.box(0, 0, 0, 9, 6.4, 18, wall, 0, 0, false, false)); K.roofFlat(c, 9, 18, 6.4, { p: .45, wc: C('#b8482e'), mat: MT.gloss, c: L(.36) }); });
    for (let fl = 0; fl < 2; fl++) for (let x = a + 11; x < d - 1; x += 3.6) R();
    c.at((a + 9 + d) / 2, .15, b + 9, 0, () => { const w2 = d - a - 9; mb.m(MT.concrete, () => { mb.box(0, 3.05, 1.0, w2, .2, 2, KC.conc, 0, 0, true); mb.box(0, 0, 1.0, w2, .12, 2.2, KC.conc); }); mb.m(MT.gloss, () => { mb.box(0, 6.25, 1.0, w2 + .2, .16, 2.3, C('#b8482e'), 0, 0, true); for (let x = -w2 / 2 + .2; x <= w2 / 2; x += (w2 - .4) / 5) mb.box(x, 0, 1.92, .11, 6.3, .11, L(.75)); }); t.m(MT.gloss, () => { t.box(0, 4.25, 1.92, w2, .06, .05, L(.75), 0, 0, true); t.box(0, 3.35, 1.92, w2, .04, .04, L(.75), 0, 0, true); for (let x = -w2 / 2; x < w2 / 2; x += .15) t.box(x, 3.25, 1.92, .02, 1.0, .02, L(.75), 0, 0, false, false); });
      for (let fl = 0; fl < 2; fl++) for (let x = -w2 / 2 + 2; x < w2 / 2 - 1; x += 3.6) { const y = fl * 3.25; c.prop('door', x, y + (fl ? 0 : .1), .005, 0, 1, C('#2a6a72')); c.prop('cwin', x + 1.6, y + .95, .005, 0, 1, [V(), V(), V() < .55 ? 1 : 0]); c.prop('plamp', x - .78, y + 1.75, 0, 0); if (V() < .5) c.prop('winac', x + 1.6, y + .35, .02, 0); if (fl === 0 && V() < .5) c.prop('chair', x + .85, .12, .6, V() - .5, 1, C(vp(['#e8e8e4', '#c84a3a', '#3a8a8a']))); if (fl === 0) { const g = c.world(x, 1.2); if ((x | 0) % 2) glow(g[0], g[1], 2.6, [1, .74, .46], .18); } } });
    c.at(a + 9, .15, b + 18.5, Math.PI / 2, () => { c.at(-5.6, 0, 0, 0, () => K.store(c, 6, 3.3, 'Corner Mart', '#b8482e', V, { glow: null })); for (let x = 0; x < 8; x += 3.4) { c.prop('door', x, 0, .005, 0, 1, C('#2a6a72')); c.prop('cwin', x + 1.6, .95, .005, 0, 1, [V(), V(), V() < .5 ? 1 : 0]); } });
    for (let x = a + 11; x < d; x += 3.2) { stripe(c, x, b + 14, b + 19); if (x + 1.6 < d) stops(c, x + 1.6, b + 13.8); }
    for (let x = a + 12; x < d - 1; x += 3.2) if (R() < .5) randCar(x + 1.6, b + 16.5, Math.PI);
    const sx = d - 2, sz = z1 - SW - 3;
    c.at(sx, .15, sz, 0, () => { curbBox(mb, -1, -.7, 1, .7, .5, C('#a8583c'), 0); mb.m(MT.steel, () => { for (const s of [-1, 1]) mb.cyl(s * .6, 0, 0, .1, 6, 10, KC.pole); }); K.board(mb, 'MOTEL', 0, 5.2, 0, 3.7, 2.78, { t: .22, two: true, e: .5 }); mb.m(MT.gloss, () => { for (let k = 0; k < 14; k++) for (const s of [-1, 1]) mb.sphere(-1.95 + k * .3, 5.05, s * .16, .05, .05, .05, C('#ffd27a'), 6, 4, .75); }); }); solidC(sx, sz, .3, .3, 6, 'pole');
    lamps.push([sx, 6.5, sz]); own.push({ side: 1, a: 14, b: 22 }, { side: 3, a: b + 21 - z0, b: Math.min(z1 - z0 - 4, b + 27 - z0) });
    hangouts.push({ x: (a + d) / 2 + 6, z: b + 23, crew: 'north', kind: 'motel' });
  }
  /* ---------- church ---------- */
  function churchBlock(bi, bj, x0, z0, x1, z1, own) {
    const c = chunk(x0 + 1, z0 + 1), mb = c.mb, t = c.det, cx = (x0 + x1) / 2, cz = z0 + SW + 20, wall = C('#e4ddcd'), sh = C('#4c4648');
    mb.m(MT.grass, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .15, L(.5)));
    lotFloor(c, x0 + SW, cz + 18, x1 - SW, z1 - SW, MT.oldasph, L(.5), .156); pave(x0 + SW, cz + 18, x1 - SW, z1 - SW);
    solid(cx - 7, cz - 13, cx + 7, cz + 13, 8, 'building'); solid(cx - 2.25, cz + 11.75, cx + 2.25, cz + 16.25, 15, 'building'); for (const sxx of [-1, 1]) for (let z = cz - 10; z <= cz + 8; z += 4.5) R();
    c.at(cx, .15, cz, 0, () => { mb.m(MT.brick, () => mb.box(0, 0, 0, 14.12, 1.0, 26.12, C('#8a5a48'))); mb.m(MT.siding, () => mb.box(0, 1.0, 0, 14, 5.6, 26, wall, 0, 0, false, false)); c.at(0, 0, 0, Math.PI / 2, () => K.roofGable(c, 26, 14, 6.6, 6, { c: sh, trim: L(.72), end: wall, endMat: MT.siding, vent: true, ov: .6, rk: .5, spouts: [-1, 1] }));
      for (const s of [-1, 1]) for (let z = -10; z <= 8; z += 4.5) c.at(s * 7.01, 1.8, z, s * Math.PI / 2, () => { const pts = [[-.7, 0], [.7, 0], [.7, 2.5]]; for (let k = 1; k < 8; k++) { const a = k / 8 * Math.PI; pts.push([Math.cos(a) * .7, 2.5 + Math.sin(a) * .95]); } pts.push([-.7, 2.5]); mb.m(MT.plain, () => mb.extrude(pts.map(([x, y]) => [x * 1.2, (y - 1.6) * 1.08 + 1.6]), 0, .08, L(.76))); mb.p3 = 0; mb.m(MT.glass, () => { const cols = ['#a83030', '#3058b0', '#c0902a', '#2f9a58', '#7a3aa0']; for (let j = 0; j < 7; j++) for (let i = 0; i < 4; i++) { const x = -.66 + i * .33, y = .06 + j * .46; if (y > 2.4 && (i === 0 || i === 3)) continue; mb.quad([x + .015, y, .095], [x + .315, y, .095], [x + .315, y + .43, .095], [x + .015, y + .43, .095], [0, 0, 1], C(cols[(i * 2 + j * 3) % 5]), .26); } }); });
      c.at(0, 0, 14, 0, () => { mb.m(MT.siding, () => mb.box(0, .6, 0, 4.5, 13.4, 4.5, wall, 0, 0, false, false)); mb.m(MT.brick, () => mb.box(0, 0, 0, 4.62, 1.0, 4.62, C('#8a5a48'))); mb.m(MT.plain, () => { for (const y of [6.6, 10, 13.9]) mb.box(0, y, 0, 4.8, .22, 4.8, L(.74), 0, 0, true); for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.box(sx * 2.2, 1, sz * 2.2, .2, 13, .2, L(.74)); for (let q = 0; q < 4; q++) c.at(0, 0, 0, q * Math.PI / 2, () => { mb.box(0, 10.6, 2.27, 2.2, 2.8, .06, L(.03)); for (let k = 0; k < 12; k++) t.xform(M4.mul(M4.T(0, 10.7 + k * .225, 2.32), M4.Rx(.5)), () => t.box(0, 0, 0, 2.2, .02, .2, L(.74), 0, 0, true)); }); });
        mb.m(MT.shingle, () => { const k = 2.55; for (let q = 0; q < 4; q++) c.at(0, 14.1, 0, q * Math.PI / 2, () => { const i = mb.vert([-k, 0, k], [0, k, 7], sh, 0, -k, 0), j = mb.vert([k, 0, k], [0, k, 7], sh, 0, k, 0), l = mb.vert([0, 7, 0], [0, k, 7], sh, 0, 0, 7.4); mb.faceN(i, j, l); }); }); mb.m(MT.chrome, () => { mb.box(0, 21, 0, .12, 1.7, .12, KC.brass); mb.box(0, 22.05, 0, .85, .12, .12, KC.brass, 0, 0, true); });
        mb.m(MT.concrete, () => { for (let k = 0; k < 4; k++) mb.box(0, 0, 2.3 + .3 + k * .36, 4 + .2 * k, .6 * (4 - k) / 5, .38, KC.conc); }); for (const s of [-1, 1]) c.prop('door', s * .5, .55, 2.26, 0, 1.12, C('#6a2a1a')); c.prop('plamp', 1.5, 2.6, 2.25, 0); c.prop('plamp', -1.5, 2.6, 2.25, 0); const g = c.world(0, 3.4); glow(g[0], g[1], 3, [1, .78, .5], .4); }); });
    c.at(cx - 10, .15, z1 - SW - 1.5, 0, () => { mb.m(MT.brick, () => mb.box(0, 0, 0, 3.6, .7, .5, C('#8a5a48'))); K.board(mb, 'CHURCH', 0, .75, .02, 3.1, 1.16, { t: .1, two: true, e: .26 }); }); for (let k = 0; k < 6; k++) prop('flower', cx - 11.5 + k * .6, .15, z1 - SW - .9, V() * 6, .6);
    for (let x = x0 + SW + 3; x < x1 - SW - 2; x += 3) stripe(c, x, z1 - SW - 7, z1 - SW - 1.5); mb.m(MT.sidewalk, () => { mb.uvo = [-(cx - 1.5), -(cz + 17)]; mb.flat(cx - 1.5, cz + 16.3, cx + 1.5, cz + 18, .158, walkC); mb.uvo = [0, 0]; });
    for (let k = 0; k < 6; k++) tree(x0 + SW + 2 + R() * 4, z0 + SW + 4 + k * 7, .15, 1, k % 2 ? 'pine' : null);
    for (let k = -12; k < 13; k += 1.4) for (const s of [-1, 1]) if (V() < .8) prop(V() < .3 ? 'flower' : 'shrub', cx + s * 7.8, .15, cz + k, V() * 6, .8); own.push({ side: 1, a: x1 - x0 - 22, b: x1 - x0 - 15 });
    for (const s of [-1, 1]) { const hx = cx + s * 2.5; mb.m(MT.steel, () => { mb.tube([[hx, 1.12, cz + 16.3], [hx, 1.12, cz + 16.9], [hx, .66, cz + 18.9], [hx, .66, cz + 19.4]], .03, KC.black, 8); for (const [y, q] of [[1.12, 16.6], [.89, 17.9], [.66, 19.2]]) mb.rod([hx, .15, cz + q], [hx, y, cz + q], .022, KC.black, 7); }); rail(hx, cz + 16.8, hx, cz + 19.2, 1.14, 'rail', .68); solid(hx - .04, cz + 16.3, hx + .04, cz + 17.4, .9, 'handrail'); }
    lampPost(x1 - 8, cz + 22, -1, 0);
  }
  /* ---------- warehouses ---------- */
  function warehouseBlock(bi, bj, x0, z0, x1, z1, own) {
    const c = chunk(x0 + 1, z0 + 1), mb = c.mb, h = z1 - z0;
    lotFloor(c, x0 + SW, z0 + SW, x1 - SW, z1 - SW, MT.concrete, C('#8c8a84')); pave(x0 + SW, z0 + SW, x1 - SW, z1 - SW);
    const a = x0 + SW + 4, e = x1 - SW - 4, b = z0 + SW + 4, d = b + Math.min(26, h - 24), W = e - a, D = d - b;
    const metal = C(G.pick(R, ['#8a9098', '#7a8a80', '#9a8a70', '#6a7a8a']));
    solid(a, b, e, d, 10, 'building');
    c.at((a + e) / 2, .15, (b + d) / 2, 0, () => { mb.m(MT.metal, () => { mb.box(0, 1.2, 0, W, 7.9, D, metal, 0, 0, false, false); mb.gable(0, 9.1, 0, W + .5, 1.6, D + .6, metal.map(v => v * .85), 0, metal, MT.metal); }); mb.m(MT.block, () => mb.box(0, 0, 0, W + .06, 1.25, D + .06, L(.36), 0, 0, false, true)); mb.m(MT.gloss, () => { for (const s of [-1, 1]) mb.box(0, 9.0, s * (D / 2 + .28), W + .5, .2, .14, metal.map(v => v * .6), 0, 0, true); for (let x = -W / 2 + 5; x < W / 2; x += 9) mb.cyl(x, 10.2, 0, .4, .7, 12, L(.4)); });
      for (const s of [-1, 1]) c.at(s * W / 2, 0, 0, s * Math.PI / 2, () => { for (let x = -D / 2 + 3; x < D / 2 - 2; x += 4.5) c.prop('cwin', x, 5.6, .03, 0, 1.1, [V(), V(), V() < .4 ? 1 : 0]); c.wall('graf' + Math.floor(V() * 6), 0, 1.5, .06, 6.4, 2.8); c.wall('streak', -3, 5.5, .055, 8, 3.4, { a: .5 }); c.wall('tag' + Math.floor(V() * 8), D / 2 - 3, 1.6, .06, 2, 1); });
      c.at(0, 0, D / 2, 0, () => { mb.m(MT.concrete, () => mb.bbox(0, 0, 1.5, W - 4, 1.2, 3, KC.conc2, .03)); for (let x = -W / 2 + 4; x < W / 2 - 3; x += 7) { mb.m(MT.gloss, () => { for (let k = 0; k < 8; k++) mb.bbox(x, 1.22 + k * .5, .06, 3.9, .485, .07, L(.62), .012); for (const s of [-1, 1]) mb.box(x + s * 2.05, 1.2, .08, .2, 4.2, .14, KC.dark); mb.box(x, 5.25, .08, 4.3, .25, .16, KC.dark, 0, 0, true); }); mb.m(MT.rubber, () => { for (const s of [-1, 1]) mb.bbox(x + s * 1.5, .5, 3.06, .3, .6, .12, KC.rubber, .02); }); c.at(x, 5.7, .05, 0, () => { c.det.m(MT.gloss, () => { c.det.tube([[0, 0, 0], [0, .25, .2], [0, .25, .5]], .03, KC.black, 5); c.det.at(0, .06, .55, 0, () => c.det.lathe([[.2, 0], [.14, .1], [.04, .18], [0, .2]], KC.black, 10)); }); c.det.p3 = 0; c.det.m(MT.lens, () => c.det.sphere(0, .08, .55, .07, .05, .07, C('#ffe2b0'), 8, 5, .9)); }); const g = c.world(x, 1.6); glow(g[0], g[1], 5.4, [1, .82, .55], .5); }
        for (const s of [-1, 1]) { c.at(s * (W / 2 - 2.6), 0, 1.5, 0, () => mb.m(MT.concrete, () => { for (let k = 0; k < 6; k++) mb.box(s * (.45 + k * .3), 0, 0, .3, 1.2 * (6 - k) / 7, 1.4, KC.conc2); })); } }); });
    rail(a + 2.2, d + 2.98, e - 2.2, d + 2.98, 1.36, 'ledge'); solid(a + 2, d, e - 2, d + 3, 1.35, 'dock');
    const cc = ['#8a2a1a', '#1a4a7a', '#2a6a3a', '#c8a020', '#5a5a5a'];
    for (let k = 0; k < 4; k++) { const x = a + 2 + k * 7, z = z1 - SW - 8, col = C(G.pick(R, cc)); container(c, x, .15, z, col); solidC(x, z, 2.44, 6.1, 2.8, 'container');
      if (R() < .5) { container(c, x + (V() - .5) * .1, 2.75, z, C(G.pick(R, cc))); } }
    for (let k = 0; k < 6; k++) pallet(c, e - 6 + (k % 3) * 1.3, .15 + Math.floor(k / 3) * .15, z1 - SW - 10, V() * .1);
    const fx0 = x0 + SW + .6, fx1 = x1 - SW - .6, fz1 = z1 - SW - .6;
    const fence = (p, q, r, s) => { c.at(0, .15, 0, 0, () => K.chainFence(c, p, q, r, s, 2.4, true)); solid(p - .05, q - .05, r + .05, s + .05, 2.4, 'fence'); };
    fence(fx0, fz1, (fx0 + fx1) / 2 - 4, fz1); fence((fx0 + fx1) / 2 + 4, fz1, fx1, fz1); own.push({ side: 1, a: (x1 - x0) / 2 - 4, b: (x1 - x0) / 2 + 4 }); prop('s_trespass', fx0 + 5, .15, fz1 + .04); for (let k = 0; k < 14; k++) prop('weed', fx0 + V() * (fx1 - fx0), .14, fz1 + .1, V() * 6, .5 + V() * .4);
    prop('dumpster', e - 3, .15, z1 - SW - 4, 0, 1, C('#5a3a2a')); prop('barrel', e - 5.4, .15, z1 - SW - 3.6);
    lampPost(x0 + 10, z1 - 12, 1, 0);
  }
  function container(c, x, y, z, col) { const b = c.mb, t = c.det; c.at(x, y, z, 0, () => { b.m(MT.rust, () => { const w = 1.22, H = 2.58, L0 = 3.05, n = 22; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const z0 = -L0 + .12 + i * (2 * L0 - .24) / n, dz = (2 * L0 - .24) / n, o = i & 1 ? .05 : 0, x0 = s * (w - .06 + o), x1 = s * (w - .06 + (i & 1 ? 0 : .05)); b.quad([x0, .14, z0], [x0, .14, z0 + dz * .7], [x0, H - .12, z0 + dz * .7], [x0, H - .12, z0], [s, 0, 0], col); b.quad([x0, .14, z0 + dz * .7], [x1, .14, z0 + dz], [x1, H - .12, z0 + dz], [x0, H - .12, z0 + dz * .7], [s * .8, 0, o ? .6 : -.6], col); } b.box(0, .1, 0, 2.3, H - .2, 6.0, col.map(v => v * .7)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * (w - .07), 0, sz * (L0 - .07), .16, H, .16, col); for (const sy of [0, H - .14]) { for (const sx of [-1, 1]) b.box(sx * (w - .06), sy, 0, .13, .14, 2 * L0, col, 0, 0, true); for (const sz of [-1, 1]) b.box(0, sy, sz * (L0 - .06), 2 * w, .14, .13, col, 0, 0, true); } }); t.m(MT.steel, () => { for (const q of [-.75, -.3, .3, .75]) { t.rod([q, .12, 3.06], [q, 2.5, 3.06], .022, KC.galv, 6); t.box(q, 1.05, 3.07, .06, .06, .06, KC.galv); } }); }); }
  function pallet(c, x, y, z, ry) { c.at(x, y, z, ry, () => { const t = c.det; t.m(MT.wood, () => { for (let k = 0; k < 7; k++) t.box(0, .11, -.52 + k * .173, 1.2, .022, .12, C('#a8885c'), 0, 0, true); for (const xx of [-.55, 0, .55]) t.box(xx, .02, 0, .09, .09, 1.15, C('#9a7a50')); for (let k = 0; k < 3; k++) t.box(0, 0, -.5 + k * .5, 1.2, .02, .1, C('#a8885c')); }); }); }
  /* ---------- auto shop and junkyard ---------- */
  function autoBlock(bi, bj, x0, z0, x1, z1, own) {
    const c = chunk(x0 + 1, z0 + 1), mb = c.mb, t = c.det, a = x0 + SW + 3, b = z0 + SW + 3;
    lotFloor(c, x0 + SW, z0 + SW, x1 - SW, z1 - SW, MT.dirt, [.46, .46, .47]); for (let k = 0; k < 14; k++) c.gnd('oil', x0 + 8 + V() * (x1 - x0 - 16), z0 + 20 + V() * (z1 - z0 - 28), 3, 3, V() * 6, { y: .163, fade: 60, a: .8 }); pave(x0 + SW, z0 + SW, x1 - SW, z1 - SW);
    solid(a, b, a + 26, b + 14, 6, 'building');
    c.at(a + 13, .15, b + 7, 0, () => { mb.m(MT.block, () => mb.box(0, 0, 0, 26, 5.2, 14, C('#c2b9a6'), 0, 0, false, false)); K.roofFlat(c, 26, 14, 5.2, { p: .6, wc: C('#24406a'), mat: MT.metal, c: L(.36) }); mb.m(MT.gloss, () => mb.box(0, 0, .01, 26.05, 1.1, 14.05, C('#24406a')));
      c.at(0, 0, 7, 0, () => { for (let k = 0; k < 3; k++) { const x = -8.5 + k * 8.5, open = k === 1; K.glassRoom; if (open) { mb.m(MT.plain, () => { mb.quad([x - 2.5, .02, .012], [x + 2.5, .02, .012], [x + 2.5, 3.6, .012], [x - 2.5, 3.6, .012], [0, 0, 1], L(.012)); }); K.glassRoom(mb, x - 2.5, x + 2.5, .02, 3.0, .02, x - 2.5, x + 2.5, 13, true); } mb.m(MT.gloss, () => { for (let q = open ? 6 : 0; q < 7; q++) { mb.bbox(x, .02 + q * .515, .05, 4.9, .5, .06, L(.66), .012); if (q === 4) mb.box(x, .1 + q * .515, .085, 4.4, .32, .012, C('#1c242a')); } for (const s of [-1, 1]) mb.box(x + s * 2.6, 0, .07, .22, 3.7, .14, KC.dark); mb.box(x, 3.62, .07, 5.4, .22, .14, KC.dark, 0, 0, true); }); } K.board(mb, 'AUTO', 0, 4.02, .06, 7.4, 1.38, { t: .12, e: .34 }); const g = c.world(0, 2); glow(g[0], g[1], 3.6, [1, .88, .66], .6); for (const x of [-4.3, 4.3]) c.prop('soda', x, 0, .5); for (let k = 0; k < 4; k++) for (let q = 0; q < 3 + k % 2; q++) tyre(c, -12.3 + k * .72, q * .205, 1.0); }); });
    for (let k = 0; k < 9; k++) { const x = x0 + SW + 6 + (k % 5) * 10, z = b + 22 + Math.floor(k / 5) * 9;
      car(x + R() * 2, z + R() * 2, R() * 6.28, G.pick(R, CAR_TYPES), G.pick(R, ['#5a4a3a', '#6a6a60', '#7a3a2a', '#3a4a5a', '#8a8a7a'])); parked[parked.length - 1].junk = true; }
    for (let k = 0; k < 8; k++) { const x = x1 - SW - 4 - (k % 2) * 1.6, z = b + 2 + Math.floor(k / 2) * 1.8; for (let q = 0; q < 4; q++) tyre(c, x + (V() - .5) * .08, .15 + q * .205, z + (V() - .5) * .08); solidC(x, z, .7, .7, 1, 'tires'); }
    const fz1 = z1 - SW - .6; c.at(0, .15, 0, 0, () => K.chainFence(c, x0 + SW, fz1, x1 - SW - 16, fz1, 2.2, true)); solid(x0 + SW, fz1 - .05, x1 - SW - 16, fz1 + .05, 2.2, 'fence'); own.push({ side: 1, a: x1 - x0 - 17, b: x1 - x0 - 5 }); for (let k = 0; k < 40; k++) prop('weed', x0 + SW + 1 + V() * (x1 - x0 - 8), .14, z0 + SW + 18 + V() * (z1 - z0 - 25), V() * 6, .4 + V() * .6);
    places.shops.push({ x: a + 13, z: b + 16.5, name: 'Eastside Garage', type: 'garage' });
    container(c, a + 34, .15, b + 5, C('#6a3a24')); solidC(a + 34, b + 5, 2.44, 6.1, 2.8, 'container');
    lampPost(x1 - 10, z1 - 8, -1, 0);
  }
  /* ---------- fast food with a drive-thru ---------- */
  function fastFoodBlock(bi, bj, x0, z0, x1, z1, own) {
    const c = chunk(x0 + 1, z0 + 1), mb = c.mb, t = c.det, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, red = C('#b8200e');
    lotFloor(c, x0 + SW, z0 + SW, x1 - SW, z1 - SW); pave(x0 + SW, z0 + SW, x1 - SW, z1 - SW);
    solid(cx - 8, cz - 6, cx + 8, cz + 6, 5, 'building');
    c.at(cx, .15, cz, 0, () => { mb.m(MT.stucco, () => mb.box(0, 0, 0, 16, 4.5, 12, C('#e2d2b2'), 0, 0, false, false)); mb.m(MT.brick, () => mb.box(0, 0, 0, 16.12, 1.0, 12.12, C('#9a5a40'))); K.roofFlat(c, 16, 12, 4.5, { p: .9, wc: red, mat: MT.gloss, cap: C('#ffb820'), c: L(.4) }); c.prop('hvac', 2, 4.5, -1); c.prop('hvac', -4, 4.5, 1); c.at(8, 0, 0, Math.PI / 2, () => { K.glassRoom(mb, 1.0, 3.0, 1.0, 2.5, .03, 0, 4, 1, true); c.det.m(MT.steel, () => { c.det.box(2, .92, .1, 2.2, .08, .3, KC.steel); for (const x of [1, 2, 3]) c.det.box(x, 1.0, .05, .06, 1.5, .07, KC.dark); c.det.box(2, 2.5, .05, 2.1, .08, .08, KC.dark); }); mb.m(MT.fabric, () => mb.quad([.7, 2.7, 1.2], [3.3, 2.7, 1.2], [3.3, 3.2, .05], [.7, 3.2, .05], [0, 1, .5], red)); }); for (const s of [2, 3]) c.at(s === 2 ? 0 : -8, 0, s === 2 ? -6 : 0, s === 2 ? Math.PI : -Math.PI / 2, () => { for (let x = -3.5; x < 5; x += 3.4) K.glassRoom(mb, x - 1.2, x + 1.2, 1.0, 2.9, .03, -6, 6, 0, true); c.det.m(MT.steel, () => { for (let x = -3.5; x < 5; x += 3.4) for (const q of [-1.2, 0, 1.2]) c.det.box(x + q, 1.0, .05, .06, 1.9, .07, KC.dark); }); }); });
    storefront(c, cx, cz + 6, 14, 4.5, 'Krown Burger', '#ffb31a', true, { pc: C('#9a5a40'), band: red });
    for (let z = z0 + SW + 2; z < z1 - SW - 2; z += 3) c.paint(cx + 10.5, z, cx + 10.62, z + 1.5, yel, .164); c.gnd('arrowS', cx + 12.4, cz - 6, 1.4, 2.8, 0, { y: .165 }); c.gnd('arrowS', cx + 12.4, cz + 4, 1.4, 2.8, 0, { y: .165 });
    c.at(cx + 11.2, .15, cz - 7.5, -Math.PI / 2, () => { t.m(MT.gloss, () => { for (const s of [-1, 1]) t.box(s * .8, 0, 0, .08, 1.1, .08, KC.dark); }); K.board(t, 'post7', -.55, 1.0, 0, 1.0, 1.3, { t: .08, e: .3 }); K.board(t, 'post0', .55, 1.0, 0, 1.0, 1.3, { t: .08, e: .3 }); });
    const px = x0 + SW + 3, pz = z1 - SW - 3; c.at(px, .15, pz, 0, () => { curbBox(mb, -1.4, -.8, 1.4, .8, .5, C('#9a5a40'), 0); mb.m(MT.gloss, () => { for (const s of [-1, 1]) mb.bbox(s * .7, 0, 0, .3, 8.2, .3, red, .03); }); K.board(mb, 'Krown Burger', 0, 7.8, 0, 5.6, 1.4, { t: .25, two: true, e: .42 }); K.board(mb, 'post7', 0, 5.7, 0, 1.5, 1.95, { t: .16, two: true, e: .32 }); });
    solidC(x0 + SW + 3, z1 - SW - 3, .4, .4, 9, 'pole'); lamps.push([x0 + SW + 3, 8, z1 - SW - 3]);
    for (let x = x0 + SW + 6; x < cx - 9; x += 3) { stripe(c, x, z0 + SW + 2, z0 + SW + 7); if (R() < .45) randCar(x + 1.5, z0 + SW + 4.5, Math.PI); }
    for (let q = -7; q < 8; q += 1.2) if (Math.abs(q - 4) > 2) prop(V() < .4 ? 'flower' : 'shrub', cx + q, .15, cz - 6.8, V() * 6, .7); prop('trash', cx - 8.6, .15, cz + 7); prop('bench', cx - 6, .15, cz + 9.4, 0); own.push({ side: 1, a: 10, b: 18 }, { side: 3, a: 24, b: 31 }, { side: 0, a: 26, b: 34 });
    voltCycles(c, cx + 21.2, z0 + SW + 8.5);
  }

  /* the scooter dealer: dark box, glass front, four machines outside */
  function voltCycles(c, x, z) {
    const mb = c.mb, W = 14, D = 13, H = 5.2, f = z + D / 2, wall = C('#33363e'); solid(x - W / 2, z - D / 2, x + W / 2, f, 6, 'building');
    c.at(x, .15, z, 0, () => { mb.m(MT.stucco, () => mb.box(0, 0, 0, W, H, D, wall, 0, 0, false, false)); K.roofFlat(c, W, D, H, { p: .7, wc: wall, cap: C('#9fd42a'), c: L(.3) }); c.prop('hvac', 3, H, -2); for (const s of [-1, 1]) c.at(s * W / 2, 0, 0, s * Math.PI / 2, () => { c.wall('graf' + (s < 0 ? 2 : 4), s, .7, .015, 5.4, 2.36); c.wall('streak', -3, 1.6, .013, 6, H - 1.8, { a: .4 }); }); c.at(0, 0, -D / 2, Math.PI, () => { c.prop('mdoor', 2, 0, .01, 0, 1, C('#4a4e52')); c.wall('tag3', -2.4, .9, .015, 2, 1); }); });
    storefront(c, x, f, W, H, 'Volt Cycles', '#9fd42a', false, { pc: C('#26282e'), band: C('#1c1e22'), frame: KC.black }); places.dealer = { x, z: f + 2.6, name: 'Volt Cycles', type: 'dealer' };
    places.display = [[-4.6, 'dash'], [-2.9, 'street'], [1.5, 'trick'], [3.2, 'storm']].map(([u, kind]) => ({ x: x + u, z: f + 1.45, h: -.55, kind })); solid(x - 5.3, f + .8, x - 2.2, f + 2.0, 1, 'rack'); solid(x + .8, f + .8, x + 3.9, f + 2.0, 1, 'rack');
  }

  /* ---------- the edge of the map: a walk behind a sea wall all the way round, then open water (gl.js draws that). The rail is as far as anybody gets ---------- */
  function border() {
    const ox = XW[0] + SW, ex = WX + XW[NX] + SW, oz = ZW[0] + SW, ez = WZ + ZW[NZ] + SW, X0 = -ox - PW, X1 = ex + PW, Z0 = -oz - PW, Z1 = ez + PW, sand = C('#b7a68c'), cap = C('#b6b1a6'), wet = C('#5d5c4c'), alg = C('#2c3222'), rail2 = C('#c9cdd0');
    Object.assign(coast, { x0: X0, z0: Z0, x1: X1, z1: Z1 });
    // the ground: sidewalk along the road, a brick band, then the wide walk
    const strip = (a, b, d, e, m, c, y0 = 0, y1 = .15) => { const long = d - a > e - b, n = Math.ceil((long ? d - a : e - b) / 70); for (let k = 0; k < n; k++) { const p = long ? [a + (d - a) * k / n, b, a + (d - a) * (k + 1) / n, e] : [a, b + (e - b) * k / n, d, b + (e - b) * (k + 1) / n], q = chunk((p[0] + p[2]) / 2, (p[1] + p[3]) / 2).mb; q.m(m, () => { q.uvo = [-a, -b]; q.box((p[0] + p[2]) / 2, y0, (p[1] + p[3]) / 2, p[2] - p[0], y1 - y0, p[3] - p[1], c); q.uvo = [0, 0]; }); } };
    for (const [a, b, d, e] of [[-ox, -oz, ex, -ZW[0]], [-ox, WZ + ZW[NZ], ex, ez], [-ox, -ZW[0], -XW[0], WZ + ZW[NZ]], [WX + XW[NX], -ZW[0], ex, WZ + ZW[NZ]]]) strip(a, b, d, e, MT.sidewalk, walkC);
    const B = .45; for (const [a, b, d, e] of [[-ox - B, -oz - B, ex + B, -oz], [-ox - B, ez, ex + B, ez + B], [-ox - B, -oz, -ox, ez], [ex, -oz, ex + B, ez]]) strip(a, b, d, e, MT.brick, C('#8a5a48'));
    for (const [a, b, d, e] of [[X0, Z0, X1, -oz - B], [X0, ez + B, X1, Z1], [X0, -oz - B, -ox - B, ez + B], [ex + B, -oz - B, X1, ez + B]]) strip(a, b, d, e, MT.sidewalk, sand);
    // the wall, one side after another: along it, and which way the water is
    const sides = [[X0, Z0, 1, 0, X1 - X0, 0, -1], [X1, Z1, -1, 0, X1 - X0, 0, 1], [X0, Z1, 0, -1, Z1 - Z0, -1, 0], [X1, Z0, 0, 1, Z1 - Z0, 1, 0]];
    for (const [sx, sz, ux, uz, len, nx, nz] of sides) {
      const at = (t, o, y) => [sx + ux * t + nx * o, y, sz + uz * t + nz * o], n = Math.ceil(len / 36), ry = Math.atan2(nx, nz);
      for (let k = 0; k < n; k++) { const a = len * k / n, d = len * (k + 1) / n, m = at((a + d) / 2, 0, 0), c = chunk(m[0], m[2]), q = c.mb, t = c.det, L1 = d - a, face = (y0, y1, c0) => q.quad(at(a, 0, y0), at(d, 0, y0), at(d, 0, y1), at(a, 0, y1), [nx, 0, nz], c0);
        q.m(MT.concrete, () => { const p = at((a + d) / 2, -.27, 0); q.bbox(p[0], .15, p[2], ux ? L1 : .54, .45, ux ? .54 : L1, cap, .03); face(-.75, .16, cap.map(v => v * .86)); face(-1.45, -.75, wet); face(SEA - .5, -1.45, alg); });
        q.m(MT.steel, () => { for (const [y, r] of [[1.24, .034], [1.02, .015], [.82, .015]]) q.rod(at(a, -.27, y), at(d, -.27, y), r, rail2, 7); });
        t.m(MT.steel, () => { const np = Math.round(L1 / 2.25); for (let i = 0; i < np; i++) { const p = at(a + (i + .5) * L1 / np, -.27, 0); t.rod([p[0], .58, p[2]], [p[0], 1.24, p[2]], .024, rail2, 7); t.cyl(p[0], .6, p[2], .055, .012, 8, rail2); } }); }
      // boulders in the water along it, lamps, palms and benches on the walk
      for (let t = 1; t < len - 1; t += .95 + V() * 1.0) { const o = .55 + V() * V() * 2.6, p = at(t, o, 0), s = .45 + V() * .75; if (V() < .86) prop(V() < .5 ? 'rock' : 'rock2', p[0], SEA - .18 * s + (o < 1.4 ? V() * .38 : -.12), p[2], V() * 6.28, s, G.jit(V, [1, 1, 1], .35)); }
      let i = 0; for (let t = 9; t < len - 7; t += 9.2, i++) { const j = i % 4, p = at(t, j === 2 ? -1.55 : -PW + 1.7, 0);
        if (j === 1) lampPost(p[0], p[2], nx, nz); else if (j === 2) { prop('bench', p[0], .15, p[2], ry); solidC(p[0], p[2], ux ? 2 : .6, ux ? .6 : 2, .6, 'bench'); if (V() < .4) { const q = at(t + 2.2, -1.5, 0); prop('trash', q[0], .15, q[2]); } }
        else { const k = V() < .5 ? 'palm' : 'palm2', a = V() * 6.28, s = .86 + V() * .3, g = V() * .3 + .85; prop(k + 'W', p[0], .13, p[2], a, s); prop(k + 'L', p[0], .13, p[2], a, s, [g, g * (.96 + V() * .08), g * .95]); solidC(p[0], p[2], .42, .42, 5, 'tree'); const c = chunk(p[0], p[2]); c.mb.m(MT.dirt, () => c.mb.flat(p[0] - .62, p[2] - .62, p[0] + .62, p[2] + .62, .156, [.42, .38, .34])); for (let q = 0; q < 4; q++) prop(V() < .3 ? 'flower' : 'weed', p[0] + (V() - .5) * .8, .15, p[2] + (V() - .5) * .8, V() * 6, .45 + V() * .3); } }
    }
    const w = 3; solid(X0 - w, Z0 - w, X1 + w, Z0 + .56, 1.24, 'seawall'); solid(X0 - w, Z1 - .56, X1 + w, Z1 + w, 1.24, 'seawall'); solid(X0 - w, Z0, X0 + .56, Z1, 1.24, 'seawall'); solid(X1 - .56, Z0, X1 + w, Z1, 1.24, 'seawall');
    // out in the water: a lighthouse on its own rocks, channel buoys, and low hills far away to the north
    const lx = X1 + 78, lz = Z0 - 46, c = chunk(lx, lz), q = c.mb, wh = C('#e9e6de'), rd = C('#b3271c'); places.light = { x: lx, z: lz, y: 25.9 };
    for (let i = 0; i < 46; i++) { const a = V() * 6.28, r = 3 + V() * 6.5; prop(V() < .5 ? 'rock' : 'rock2', lx + Math.cos(a) * r, SEA + 1.0 - r * .13, lz + Math.sin(a) * r, V() * 6, 1.3 + V() * 1.5, G.jit(V, [1, 1, 1], .3)); }
    c.at(lx, 0, lz, 0, () => { q.m(MT.concrete, () => { q.cyl(0, SEA - 1, 0, 6.2, 3.1, 26, C('#8d887c')); q.cyl(0, 1.1, 0, 4.4, .5, 26, C('#a8a294')); }); q.m(MT.stucco, () => { for (let k = 0; k < 6; k++) { const y0 = 1.6 + k * 3.7, r = y => G.lerp(2.75, 1.75, (y - 1.6) / 22.2); q.lathe([[r(y0), y0], [r(y0 + 3.7), y0 + 3.7]], k % 2 ? rd : wh, 28); } });
      q.m(MT.gloss, () => { q.cyl(0, 23.8, 0, 2.75, .28, 28, C('#2a2d30')); q.lathe([[1.5, 27.6], [1.62, 27.7], [1.2, 28.5], [.3, 29.3], [.12, 29.9], [0, 30.0]], rd, 24); q.cyl(0, 24.05, 0, 1.25, .75, 20, C('#2a2d30')); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; q.rod([Math.cos(a) * 1.32, 24.6, Math.sin(a) * 1.32], [Math.cos(a) * 1.32, 27.7, Math.sin(a) * 1.32], .05, C('#2a2d30'), 5); } for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283; q.rod([Math.cos(a) * 2.6, 24, Math.sin(a) * 2.6], [Math.cos(a) * 2.6, 25.1, Math.sin(a) * 2.6], .03, C('#2a2d30'), 4); } }); q.m(MT.lens, () => q.lathe([[.55, 24.9], [.85, 25.5], [.85, 26.6], [.55, 27.2]], C('#fff2c8'), 18, 1));
      q.m(MT.gloss, () => { for (const [y, a] of [[7, 3.6], [13.4, 4.2], [19.4, 3.9]]) { const r = G.lerp(2.75, 1.75, (y - 1.6) / 22.2) + .01; q.xform(G.M4.trs(Math.sin(a) * r, y, Math.cos(a) * r, a), () => { q.box(0, 0, 0, .7, 1.1, .08, C('#1b2228')); q.box(0, -.08, 0, .9, .08, .2, wh); }); } }); });
    places.buoys = []; for (let k = 0; k < 9; k++) { const s = sides[k % 4], t = s[4] * (.18 + V() * .64), o = 46 + V() * 90; places.buoys.push({ x: s[0] + s[2] * t + s[5] * o, z: s[1] + s[3] * t + s[6] * o, red: k % 2, p: V() * 6 }); }
    const hz = Z0 - 1500, h = chunk(WX / 2, 1).mb, N = 64, hill = x => Math.max(0, 16 + 34 * Math.sin(x * .0021 + 1) + 20 * Math.sin(x * .0057 + 2) + 9 * Math.sin(x * .013) + 5 * Math.sin(x * .031 + 4)) * G.smooth(1700, 1000, Math.abs(x - WX / 2 + 260)); h.m(MT.grass, () => { let pr = null; for (let i = 0; i <= N; i++) { const x = WX / 2 - 2100 + 3700 * i / N, y = hill(x), cc = [.30, .34, .28], r = [h.vert([x, SEA - 2, hz + 60], [0, .5, .86], cc, 0, 0, 0), h.vert([x, SEA + y * .55, hz], [0, .6, .8], cc, 0, 0, 1), h.vert([x, SEA + y, hz - 90], [0, .8, .6], cc, 0, 0, 2)]; if (pr && (y > .5 || pr.y > .5)) for (let j = 0; j < 2; j++) { h.faceN(pr[j], r[j], r[j + 1]); h.faceN(pr[j], r[j + 1], pr[j + 1]); } pr = r; pr.y = y; } });
  }

  /* more green: street trees in the line of the lamp posts, shade trees, pines and crape myrtles in the yards. Comes last and has
     dice of its own, so nothing that was placed before it moves */
  function greenery() {
    const Y = G.rng(90210), rnd = (a, b) => a + Y() * (b - a), done = cols.filter(b => b.k === 'tree').map(b => [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2]), pit = L(.40);
    const gap = (x, z, b) => Math.hypot(Math.max(b.x0 - x, x - b.x1, 0), Math.max(b.z0 - z, z - b.z1, 0)), clear = (x, z, wall, low) => { for (const b of query(x, z, wall)) if (gap(x, z, b) < (b.h > 2.4 && b.k !== 'pole' ? wall : low)) return false; return true; }, lone = (x, z, d) => done.every(p => Math.abs(p[0] - x) > d || Math.abs(p[1] - z) > d || Math.hypot(p[0] - x, p[1] - z) > d);
    const put = (kind, x, z, s) => { const ry = Y() * 6.28, sc = s * rnd(.86, 1.14), t = G.jit(Y, [1, 1, 1], .22), h = Y(); prop(kind + 'W', x, .15, z, ry, sc); prop(kind + 'L', x, .15, z, ry, sc, [t[0] * (h < .16 ? 1.28 : 1), t[1], t[2] * .95]); const w = kind === 'myrtle' ? .5 : kind === 'oakB' ? .75 : .5; solidC(x, z, w, w, 4, 'tree'); done.push([x, z]); };
    // along the streets
    const line = (x, z, res) => { if (surface(x, z) !== 'walk' || !clear(x, z, 1.6, 1.3) || !lone(x, z, 7) || cuts.some(c => x > c.x0 - 2.2 && x < c.x1 + 2.2 && z > c.z0 - 2.2 && z < c.z1 + 2.2)) return; const k = Y(); put(k < .42 ? 'maple' : k < .68 ? 'oak' : 'myrtle', x, z, k < .68 ? .84 : .95); const c = chunk(x, z); c.det.m(MT.dirt, () => c.det.flat(x - .5, z - .5, x + .5, z + .5, .1665, pit)); void res; };
    for (const b of blocks) { const res = 'HhJPRAB'.includes(b.t), p = res ? .74 : .42; for (const [ax, x, a, e, o] of [[0, b.x0 + .85, b.z0, b.z1, b.bi], [0, b.x1 - .85, b.z0, b.z1, NX - 1 - b.bi], [1, b.z0 + .85, b.x0, b.x1, b.bj], [1, b.z1 - .85, b.x0, b.x1, NZ - 1 - b.bj]]) for (let t = a + SW + 3.5 + Y() * 5; t < e - SW - 3.5; t += rnd(10, 16)) if (Y() < p) { if (ax) line(t, x, res); else line(x, t, res); } }
    // in the yards: small flowering trees in front, big ones behind the houses
    for (const b of blocks) { const n = { H: 20, h: 20, J: 12, R: 9, L: 7, P: 6 }[b.t]; if (!n) continue; const house = b.t === 'H' || b.t === 'h', zm = (b.z0 + b.z1) / 2; let c = 0;
      for (let q = 0; q < n * 9 && c < n; q++) { const x = rnd(b.x0 + SW + 1, b.x1 - SW - 1), z = rnd(b.z0 + SW + 1, b.z1 - SW - 1), back = house && Math.abs(z - zm) < 13; if (surface(x, z) !== 'grass' || noGrass.some(g => { const d = Math.hypot(g[0] - x, g[1] - z); return d > g[2] - .8 && d < g[3] + .8; })) continue; if ([[.9, 0], [-.9, 0], [0, .9], [0, -.9]].some(([i, j]) => surface(x + i, z + j) !== 'grass')) continue;
        const k = Y(), kind = back ? (k < .34 ? 'oakB' : k < .72 ? 'pine' : 'oak') : k < .46 ? 'myrtle' : k < .72 ? 'maple' : k < .86 ? 'oak' : 'pine', wall = kind === 'oakB' ? 2.6 : kind === 'pine' ? 1.5 : kind === 'myrtle' ? 1.5 : 2.2; if (!clear(x, z, wall, .75) || !lone(x, z, kind === 'oakB' ? 7 : 4.6)) continue; put(kind, x, z, kind === 'oakB' ? .92 : kind === 'pine' ? 1.12 : 1); c++; } }
  }
  function build() {
    roads();
    for (let bj = 0; bj < NZ; bj++) for (let bi = 0; bi < NX; bi++) {
      const x0 = xs[bi] + XW[bi], x1 = xs[bi + 1] - XW[bi + 1], z0 = zs[bj] + ZW[bj], z1 = zs[bj + 1] - ZW[bj + 1], t = LAYOUT[bj][bi], own = [];
      rim(x0, z0, x1, z1);
      blocks.push({ bi, bj, t, x0, z0, x1, z1 });
      if (t === 'H' || t === 'h') houseBlock(bi, bj, x0, z0, x1, z1, own);
      else if (t === 'S') shopBlock(bi, bj, x0, z0, x1, z1, own);
      else if (t === 'C') cornerBlock(bi, bj, x0, z0, x1, z1, own);
      else if (t === 'A' || t === 'B') aptBlock(bi, bj, x0, z0, x1, z1, t === 'A', own);
      else if (t === 'J') projectsBlock(bi, bj, x0, z0, x1, z1, own);
      else if (t === 'G') gasBlock(bi, bj, x0, z0, x1, z1, own);
      else if (t === 'P') parkBlock(bi, bj, x0, z0, x1, z1, own);
      else if (t === 'X') policeBlock(bi, bj, x0, z0, x1, z1, own);
      else if (t === 'M') hospitalBlock(bi, bj, x0, z0, x1, z1, own);
      else if (t === 'T') motelBlock(bi, bj, x0, z0, x1, z1, own);
      else if (t === 'R') churchBlock(bi, bj, x0, z0, x1, z1, own);
      else if (t === 'W') warehouseBlock(bi, bj, x0, z0, x1, z1, own);
      else if (t === 'K') autoBlock(bi, bj, x0, z0, x1, z1, own);
      else if (t === 'F') fastFoodBlock(bi, bj, x0, z0, x1, z1, own);
      else lotBlock(bi, bj, x0, z0, x1, z1, bi === 7 && bj === 3, own);
      const c = chunk(x0 + 1, z0 + 1); walkways(c, x0, z0, x1, z1, own); dressing(c, bi, bj, t, x0, z0, x1, z1);
    }
    border(); fuel(); greenery(); uncover();
  }
  /* street trees stand beside the sign of the gun store, not in front of it. After everything else, so nothing that found its place by
     what was there before ends up somewhere new */
  function uncover() {
    for (const q of places.shops) if (q.type === 'guns') for (const b of query(q.x, q.z - 1.5, 5)) {
      const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2; if (b.k !== 'tree' || Math.abs(x - q.x) > 5 || Math.abs(z - q.z) > 3) continue; const c = chunk(x, z), X = q.x + (x < q.x ? -6.7 : 6.7);
      for (const k in c.props) if (/[WL]$/.test(k)) { const a = c.props[k]; for (let i = 0; i < a.length; i += 8) if (Math.abs(a[i] - x) < .01 && Math.abs(a[i + 2] - z) < .01) a[i] = X; }
      for (const g of grid.values()) { const i = g.indexOf(b); if (i >= 0) g.splice(i, 1); } cols.splice(cols.indexOf(b), 1); solidC(X, z, b.x1 - b.x0, b.z1 - b.z0, b.h, 'tree'); c.det.m(MT.dirt, () => c.det.flat(X - .5, z - .5, X + .5, z + .5, .1665, L(.40)));
    }
  }
  /* red fuel drums standing in the yards, behind the garage and by the gas stations (boom.js draws them and blows them up) */
  function fuel() {
    const r = G.rng(4141), NEXT = { building: 1, dock: 1, container: 1, fence: 1, tires: 1, dumpster: 1 }, lone = (x, z, q) => { for (const b of query(x, z, q + .5)) if (x > b.x0 - q && x < b.x1 + q && z > b.z0 - q && z < b.z1 + q) return false; return true; };
    const beside = (x, z) => { for (const b of query(x, z, 3)) if (NEXT[b.k] && Math.hypot(x - Math.max(b.x0, Math.min(b.x1, x)), z - Math.max(b.z0, Math.min(b.z1, z))) < 1.5) return true; return false; };
    for (const b of blocks) { const n = { W: 3, K: 3, G: 1, T: 1, L: 1, S: 1, J: 1 }[b.t] || 0;
      for (let c = 0, t = 0; c < n && t < 500; t++) { const x = b.x0 + SW + 1 + r() * (b.x1 - b.x0 - 2 * SW - 2), z = b.z0 + SW + 1 + r() * (b.z1 - b.z0 - 2 * SW - 2); if (!lone(x, z, .8) || !beside(x, z) || restaurants.some(q => Math.hypot(q.x - x, q.z - z) < 7) || places.shops.some(q => Math.hypot(q.x - x, q.z - z) < 5) || (b.t !== 'L' && surface(x, z) !== 'pave')) continue;
        c++; for (let k = 0, m = 2 + Math.floor(r() * 3), t0 = r() * 6.28; k < m; k++) { const a = t0 + k * 2.1, d = k ? .37 + r() * .06 : .02, X = x + Math.cos(a) * d * (k ? 1.75 : 1), Z = z + Math.sin(a) * d * (k ? 1.75 : 1); if (!lone(X, Z, .32) || places.drums.some(q => Math.hypot(q.x - X, q.z - Z) < .6)) continue; places.drums.push({ x: X, y: groundY(X, Z), z: Z, ry: r() * 6.28 }); } } }
  }
  /* bus stops, mail boxes, roadworks: a few extras along the curbs */
  function dressing(c, bi, bj, t, x0, z0, x1, z1) {
    const w = x1 - x0; if (!'Hh'.includes(t) && V() < .55) { const x = x0 + w * .5 + (V() - .5) * 8, z = z0 + 1.15; if (!lamps.some(l => Math.abs(l[0] - x) < 3 && Math.abs(l[2] - z) < 3)) { prop('busstop', x, .15, z + .1, Math.PI); } }
    if (V() < .3) prop('mbox', x0 + .75, .15, z1 - 5.4, -Math.PI / 2);
    if (V() < .16) { const x = x0 + w * .3 + V() * w * .3, z = z1 + 1.3; for (let k = 0; k < 4; k++) prop('cone', x + k * 1.6, .02, z + (k === 0 || k === 3 ? 0 : .5), V() * 3); }
  }

  function surface(x, z) {
    if (room(x)) return 'floor';
    const ox = XW[0] + SW, oz = ZW[0] + SW;
    if (x < -ox || z < -oz || x > WX + XW[NX] + SW || z > WZ + ZW[NZ] + SW) return coast.x1 && (x < coast.x0 || z < coast.z0 || x > coast.x1 || z > coast.z1) ? 'sea' : 'walk';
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
  const heightOf = s => s === 'road' ? .02 : s === 'sea' ? SEA - 1 : s === 'floor' ? 0 : .16;
  /* ground height with corner ramps, driveway dips and jump ramps. Third value of rampAt is the slope along the ramp. */
  function rampAt(x, z) { for (const r of ramps) { const dx = x - r.x, dz = z - r.z, lz = dx * r.s + dz * r.c, lx = dx * r.c - dz * r.s; if (Math.abs(lx) <= r.w && Math.abs(lz) <= r.len / 2) { const t = lz / r.len + .5; return [.155 + r.h * Math.pow(t, r.k), r, r.h * r.k * Math.pow(Math.max(t, .001), r.k - 1) / r.len]; } } return null; }
  function groundY(x, z) {
    const I = room(x); if (I) return I.groundY(x, z);
    const r = rampAt(x, z); if (r) return r[0]; const s = surface(x, z); if (s !== 'walk') return heightOf(s);
    const i = nearIdx(xs, x), j = nearIdx(zs, z), a = Math.abs(x - xs[i]) - XW[i], b = Math.abs(z - zs[j]) - ZW[j]; if (a < 0 || b < 0) return .16;
    if (a < SW && b < SW) return rampH(a, b) + .01;
    for (const k of cuts) if (x > k.x0 && x < k.x1 && z > k.z0 && z < k.z1) { const d = Math.min(a >= 0 && a < SW ? a : 9, b >= 0 && b < SW ? b : 9); return .045 + .115 * G.smooth(0, 1.5, d); }
    return .16;
  }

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

  /* everything the renderer wants to know about the ground: repeated props, street lighting and where grass grows */
  function props() { const o = {}; for (const c of chunks) for (const k in c.props) { const a = o[k] || (o[k] = []); for (const v of c.props[k]) a.push(v); } return o; }
  const bounds = () => ({ x0: -30, z0: -30, x1: WX + 30, z1: WZ + 30 });
  function lampMap() {
    const n = 512, b = bounds(), sx = (b.x1 - b.x0) / n, sz = (b.z1 - b.z0) / n, E = new Float32Array(n * n * 3), a = new Uint8Array(n * n * 4);
    for (const l of lamps.concat(glows)) { const c = l[3] || [1, .66, .34], I = 26 * (l[4] || 1), h = Math.max(l[1], 2), rr = 17, ix = (l[0] - b.x0) / sx, iz = (l[2] - b.z0) / sz, rx = Math.ceil(rr / sx), rz = Math.ceil(rr / sz);
      for (let j = Math.max(0, Math.floor(iz - rz)); j <= Math.min(n - 1, iz + rz); j++) for (let i = Math.max(0, Math.floor(ix - rx)); i <= Math.min(n - 1, ix + rx); i++) { const dx = (i + .5 - ix) * sx, dz = (j + .5 - iz) * sz, d2 = dx * dx + dz * dz; if (d2 > rr * rr) continue; const w = Math.pow(1 - d2 * d2 / (rr ** 4), 2), e = I * h / Math.pow(d2 + h * h, 1.5) * w, o = (j * n + i) * 3; E[o] += e * c[0]; E[o + 1] += e * c[1]; E[o + 2] += e * c[2]; } }
    for (let i = 0; i < n * n; i++) { for (let k = 0; k < 3; k++) a[i * 4 + k] = Math.min(255, Math.sqrt(E[i * 3 + k]) * 255); a[i * 4 + 3] = 255; }
    return { n, a };
  }
  /* half a metre per point, and each point holds how much of its square is lawn, so the shader finds the true edge between two points */
  function grassMap() {
    const b = bounds(), s = .5, w = Math.round((b.x1 - b.x0) / s), h = Math.round((b.z1 - b.z0) / s), a = new Uint8Array(w * h), D = { H: 96, h: 96, P: 112, L: 0, J: 84, R: 100 };
    const cut = (x0, z0, x1, z1) => { x0 = (x0 - b.x0) / s; x1 = (x1 - b.x0) / s; z0 = (z0 - b.z0) / s; z1 = (z1 - b.z0) / s; for (let j = Math.max(0, Math.floor(z0)); j <= Math.min(h - 1, z1); j++) for (let i = Math.max(0, Math.floor(x0)); i <= Math.min(w - 1, x1); i++) { const q = Math.max(0, Math.min(i + 1, x1) - Math.max(i, x0)) * Math.max(0, Math.min(j + 1, z1) - Math.max(j, z0)); if (q > 0) a[j * w + i] *= 1 - q; } };
    for (const k of blocks) { const v = D[k.t]; if (!v) continue; const X0 = (k.x0 + SW - b.x0) / s, X1 = (k.x1 - SW - b.x0) / s, Z0 = (k.z0 + SW - b.z0) / s, Z1 = (k.z1 - SW - b.z0) / s;
      for (let j = Math.floor(Z0); j < Z1; j++) for (let i = Math.floor(X0); i < X1; i++) a[j * w + i] = v * Math.min(1, i + 1 - X0, X1 - i) * Math.min(1, j + 1 - Z0, Z1 - j); }
    for (const k in paved) for (const r of paved[k]) cut(r[0], r[1], r[2], r[3]);
    for (const c of cols) if (c.k !== 'fence' && c.k !== 'tree') cut(c.x0, c.z0, c.x1, c.z1);
    for (const [x, z, r0, r1] of noGrass) for (let j = Math.floor((z - r1 - b.z0) / s); j <= (z + r1 - b.z0) / s; j++) for (let i = Math.floor((x - r1 - b.x0) / s); i <= (x + r1 - b.x0) / s; i++) { const d = Math.hypot(b.x0 + (i + .5) * s - x, b.z0 + (j + .5) * s - z); a[j * w + i] *= 1 - G.clamp((d - r0) / s + .5, 0, 1) * G.clamp((r1 - d) / s + .5, 0, 1); }
    return { w, h, a };
  }
  return { build, chunks: () => chunks, props, bounds, lampMap, grassMap, xs, zs, XW, ZW, NX, NZ, WX, WZ, SW, query, raycast, ray, slab, GLASS, cols, surface, heightOf, groundY, rampAt,
    lamps, glows, rails, ramps, spots, vents, potholes, chargers, restaurants, houses, loops, parked, dogs, blocks, signals, hangouts, places, coast,
    get home() { return home; }, node, neighbors, edgeHW, crossHW, nodeHW, nearestNode, streetAt, signalFor, signalState, EWN, NSN, LAYOUT };
})();
