/* city: builds the neighborhood. 8 x 7 blocks of mixed sizes on a street grid with two 4-lane boulevards
   (Kingsway Blvd and Harbor Blvd) and traffic lights where they cross other streets.
   Houses with alleys, strip malls, corner stores, your apartment, the projects, a police station, a hospital,
   a motel, a church, gas stations, a fast food place, warehouses, a junkyard, parks and empty lots.
   Also colliders, surfaces, potholes, lamps, power lines, sidewalk loops, the road graph and crew hangouts,
   ramps, rails and the skate plaza, and the list of lights that gets baked into the ground.
   Repeated props (trees, windows, poles, lamps) are recorded as instances and drawn in one call each.
   R decides what exists (houses, cars, dogs) and must keep its order so saves still match; R2 only decorates. */
G.city = (function () {
  const C = G.col, R = G.rng(20261220), R2 = G.rng(4471), MT = G.MAT, SW = 3, PI = Math.PI;
  const U = n => (G.tex && G.tex.UV[n]) || [0, 0, 1, 1];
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
    asph: C('#4a4c51'), patch: C('#3a3c41'), line: C('#cfcabb'), yel: C('#c8961c'), walk: C('#a09c94'), curb: C('#b4b0a6'),
    grass: C('#59683a'), grass2: C('#5d6c3c'), dirt: C('#7a6448'), conc: C('#a8a49a'), pave: C('#55575c'), alley: C('#5c5c5e'),
    pole: C('#3a3d42'), lamp: C('#ffd9a0'), wood: C('#6b4a30'), chain: C('#80868a'), glass: C('#24303a'), dark: C('#1c1d20'),
    white: C('#e8e6df'), red: C('#b0302a'), hoop: C('#d06a20')
  };
  const blockIdx = (arr, v) => { for (let i = 0; i < arr.length - 2; i++) if (v < arr[i + 1]) return i; return arr.length - 2; };
  const nearIdx = (arr, v) => { let b = 0, bd = 1e9; for (let i = 0; i < arr.length; i++) { const d = Math.abs(v - arr[i]); if (d < bd) { bd = d; b = i; } } return b; };
  const chunks = [], chunkMap = {};
  function chunk(x, z) {
    const bi = blockIdx(xs, x), bj = blockIdx(zs, z), k = bi + ',' + bj;
    if (!chunkMap[k]) { chunkMap[k] = { mb: new G.MB(), soft: new G.MB(), cx: (xs[bi] + xs[bi + 1]) / 2, cz: (zs[bj] + zs[bj + 1]) / 2, props: {} }; chunks.push(chunkMap[k]); }
    return chunkMap[k];
  }
  const ch = (x, z) => chunk(x, z).mb;
  /* soft marks: on the ground (dec) or on a wall (wdec). a is how strong, gloss makes it shiny like tar or oil */
  const DU = n => (G.detail && G.detail.UV[n]) || [0, 0, 1, 1], ONW = .034, ONL = .173;
  const dec = (name, x, z, w, l, ry = 0, a = 1, gloss = 0, y = ONW) => chunk(x, z).soft.floorPic(x, y, z, w, l, ry, DU(name), a, gloss, MT.soft);
  const wdec = (name, wl, u, y, w, h, a = 1, off = .012) => { const [x, z] = on(wl[0], wl[1], wl[2], u, off); chunk(x, z).soft.pane(x, y, z, w, h, wl[2], DU(name), a, 0, MT.soft); };
  /* a dirty foot along a wall and shade on the ground in front of it */
  const footing = (wl, len, y = .15, a = 1) => { const n = Math.max(1, Math.round(len / 2.8)), st = len / n; for (let k = 0; k < n; k++) { const u = -len / 2 + st * (k + .5); wdec('grime', wl, u, y, st + .01, .75 + R2() * .5, a * (.55 + R2() * .45), .022); const [x, z] = on(wl[0], wl[1], wl[2], u, .42); chunk(x, z).soft.floorPic(x, y + .023, z, st + .02, .84, wl[2] + PI, DU('edge'), a, 0, MT.soft); } };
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
  const places = {shops:[]}, ramps = [], rails = [], stunts = [], glows = [], vents = [], spots = [], signsOut = [];
  let home = null;

  function tree(x, z, y = .15, s = 1, kind) {
    prop(kind || (R() < .5 ? 'oak' : 'maple'), x, y, z, R() * 6.28, s * (.85 + R() * .3), G.jit(R, [1, 1, 1], .25));
    solidC(x, z, .5, .5, 4, 'tree'); dec('shade', x, z, 1.5, 1.5, 0, .9, 0, y + .024); if (R2() < .75) dec('leaves', x + (R2() - .5), z + (R2() - .5), 3 + R2() * 1.6, 3 + R2() * 1.6, R2() * 6, .9, 0, y + .026);
  }
  const bush = (x, z) => { prop('bush', x, .15, z, R() * 6.28, .8 + R() * .5, G.jit(R, [1, 1, 1], .3)); dec('shade', x, z, 1.9, 1.7, 0, .8, 0, ONL); };
  /* ---------- wall helpers. ry is the way a wall faces; u runs left to right as you look at it ---------- */
  const on = (cx, cz, ry, u, out = 0) => [cx + Math.cos(ry) * u + Math.sin(ry) * out, cz - Math.sin(ry) * u + Math.cos(ry) * out];
  const wbox = (mb, w, u, y, bw, bh, bd, c, e = 0, out = 0) => { const [x, z] = on(w[0], w[1], w[2], u, bd / 2 + out); mb.box(x, y, z, bw, bh, bd, c, e, w[2], true); };
  const wpic = (mb, name, w, u, y, width, off = .035, b = 1, e = 0) => { const uv = U(name), [x, z] = on(w[0], w[1], w[2], u, off); mb.pane(x, y, z, width, width / (uv.ratio || 2), w[2], uv, b, e); };
  const wprop = (kind, w, u, y, out = 0, turn = 0, tint = null) => { const [x, z] = on(w[0], w[1], w[2], u, out); prop(kind, x, y, z, w[2] + turn, 1, tint); };
  /* a building: walls, plinth, flat roof behind a parapet, and things on the roof */
  function bldg(mb, cx, cz, w, d, h, m, col, o = {}) {
    const y = .15, top = y + h, cap = o.cap || C('#a29d92'), rf = top - (o.par || .55);
    mat(mb, m, () => { mb.walls(cx, y, cz, w, h, d, col); const i = .28, W = w / 2 - i, D = d / 2 - i, q = (a, b, n) => mb.quad([a[0], rf, a[1]], [b[0], rf, b[1]], [b[0], top, b[1]], [a[0], top, a[1]], n, col.map(v => v * .8), 0);
      q([cx - W, cz + D], [cx + W, cz + D], [0, 0, -1]); q([cx - W, cz - D], [cx + W, cz - D], [0, 0, 1]); q([cx + W, cz - D], [cx + W, cz + D], [-1, 0, 0]); q([cx - W, cz - D], [cx - W, cz + D], [1, 0, 0]); });
    mat(mb, MT.roof, () => mb.flat(cx - w / 2 + .2, cz - d / 2 + .2, cx + w / 2 - .2, cz + d / 2 - .2, rf, C('#77746e')));
    mat(mb, MT.concrete, () => { for (const s of [-1, 1]) { mb.box(cx, top - .04, cz + s * (d / 2 - .13), w + .14, .14, .40, cap, 0, 0, true); mb.box(cx + s * (w / 2 - .13), top - .04, cz, .40, .14, d - .5, cap, 0, 0, true); } if (o.plinth !== false) mb.walls(cx, y, cz, w + .10, .55, d + .10, o.base || C('#77736a')); for (const by of o.bands || []) mb.box(cx, y + by, cz, w + .14, .20, d + .14, cap, 0, 0, true); });
    if (o.dirty !== false) for (const [wl, len] of [[[cx, cz + d / 2, 0], w], [[cx, cz - d / 2, PI], w], [[cx + w / 2, cz, PI / 2], d], [[cx - w / 2, cz, -PI / 2], d]]) { footing([on(wl[0], wl[1], wl[2], 0, .05)[0], on(wl[0], wl[1], wl[2], 0, .05)[1], wl[2]], len, y); const n = Math.round(len / 4.5); for (let k = 0; k < n; k++) if (R2() < .62) wdec(R2() < .12 ? 'rust' : 'streak', wl, (R2() - .5) * (len - 2), top - .1 - (1.6 + R2() * 2.2), 1.1 + R2() * 1.6, 1.6 + R2() * 2.2, .5 + R2() * .4); }
    if (o.roof !== false) { const n = Math.max(1, Math.floor(w * d / 170)); for (let k = 0; k < n; k++) prop(R2() < .6 ? 'fan' : 'vent', cx + (R2() - .5) * (w - 5), rf, cz + (R2() - .5) * (d - 4), R2() < .5 ? 0 : PI / 2); if (o.tank) prop('tank', cx + (R2() - .5) * w * .5, rf, cz + (R2() - .5) * (d - 5), R2() * 6); }
    return rf;
  }
  /* oil, cracks and dirt on a parking lot or yard; nothing is painted under buildings */
  function lotWear(x0, z0, x1, z1, k = 1) { const n = Math.round((x1 - x0) * (z1 - z0) / 30 * k); for (let i = 0; i < n; i++) { const x = x0 + 1.5 + R2() * (x1 - x0 - 3), z = z0 + 1.5 + R2() * (z1 - z0 - 3), r = R2(), a = R2() * 6.28; let hit = false; for (const b of query(x, z, .5)) if (b.h > 2 && x > b.x0 - .3 && x < b.x1 + .3 && z > b.z0 - .3 && z < b.z1 + .3) { hit = true; break; } if (hit) continue;
    if (r < .26) dec('oilspot', x, z, .9 + R2() * 1.5, .9 + R2() * 1.7, a, .85, .75, ONL); else if (r < .46) dec('stain' + (R2() < .6 ? 0 : 1), x, z, 2 + R2() * 4, 2 + R2() * 4, a, .8, 0, ONL); else if (r < .64) dec('crack' + (R2() < .5 ? 0 : 1), x, z, 4 + R2() * 5, 1.4 + R2(), a, .9, 0, ONL); else if (r < .76) dec('tar' + (R2() < .5 ? 0 : 1), x, z, 4 + R2() * 5, 1 + R2() * .5, a, .9, .85, ONL); else if (r < .85) dec('gator', x, z, 2 + R2() * 2.4, 2 + R2() * 2.4, a, .85, 0, ONL); else if (r < .93) dec('dirt', x, z, 1.6 + R2() * 2.6, 1.4 + R2() * 2, a, .75, 0, ONL); else dec(R2() < .5 ? 'litter' : 'leaves', x, z, 1.2 + R2(), .9 + R2() * .8, a, .9, 0, ONL); } }
  const TAGS = ['g:harbor', 'g:kings', 'g:ride', 'g:nine', 'g:hustle'], POST = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
  let tagN = 0, postN = 0;
  /* the plain side of a building: service doors, pipes, meters, vents, paint and posters */
  function backWall(mb, cx, cz, len, ry, h, o = {}) {
    const w = [cx, cz, ry], grey = C('#8a8e92'), dk = C('#33363b');
    const n = Math.max(1, Math.round(len / 7.5)), st = len / n;
    for (let k = 0; k < n; k++) {
      const u = -len / 2 + st * (k + .5), r = R2();
      if (o.doors !== false && r < .72) { const c = C(G.pick(R2, ['#4a5a54', '#6a3a30', '#3c4450', '#5a5448'])), du = u + (R2() - .5) * 1.5; mat(mb, MT.paint, () => { wbox(mb, w, du, .15, 1.14, 2.24, .06, dk); wbox(mb, w, du, .17, 1.0, 2.12, .10, c); wbox(mb, w, du + .38, 1.12, .05, .12, .15, grey); }); mat(mb, MT.neon, () => wbox(mb, w, du, 2.62, .28, .12, .16, C('#ffcf90'), .8)); const [gx, gz] = on(cx, cz, ry, du, 1.0); glows.push([gx, gz, 6.5, .50, .33, .17]); if (R2() < .5) wprop('boxes', w, du + 1.3, .15, .5, R2()); if (R2() < .4) wprop('bags', w, du - 1.2, .15, .6, R2() * 3); }
      if (R2() < .55) wprop('gasm', w, u + st * .34, .15, .02);
      if (R2() < .5) wprop('power', w, u - st * .36, .15, .32);
      mat(mb, MT.paint, () => { const pu = u + st * .47; wbox(mb, w, pu, .3, .10, h - .8, .10, C('#6a6660')); if (R2() < .5) wbox(mb, w, pu - .25, .8, .05, h - 1.6, .05, C('#8a8a86')); });
      mat(mb, MT.metal, () => { if (R2() < .5) { const vu = u - st * .15; wbox(mb, w, vu, 3.0, .8, .55, .08, grey); for (let i = 0; i < 4; i++) wbox(mb, w, vu, 3.05 + i * .13, .7, .05, .12, dk); } });
      if (R2() < .5) wdec('tag' + Math.floor(R2() * 5), w, u + (R2() - .5) * 4, .6 + R2() * 1.3, 1.1 + R2() * .9, .5 + R2() * .4, .9);
      if (o.tags !== false && R2() < (o.tagP || .42)) wpic(mb, TAGS[tagN++ % TAGS.length], w, u + (R2() - .5) * 2, .75 + R2() * .5, 2.6 + R2() * 1.3);
      else if (R2() < .3) { const q = 1 + Math.floor(R2() * 3); for (let i = 0; i < q; i++) wpic(mb, POST[postN++ % POST.length], w, u - .6 + i * .66, 1.15 + R2() * .15, .58); }
    }
  }
  /* rows of windows on a wall */
  function windows(w, len, y0, floors, gap, kind = 'awin', skip = null) { const n = Math.max(1, Math.floor((len - 1.6) / gap)), st = (len - 1.2) / n; for (let f = 0; f < floors; f++) for (let k = 0; k < n; k++) { const u = -len / 2 + .6 + st * (k + .5); if (skip && skip(u, f)) continue; wprop(kind, w, u, y0 + f * 3.1, 0); if (R2() < .55) wdec('streak', w, u, y0 + f * 3.1 - 1.35, 1.5, 1.25, .45 + R2() * .45); if (kind === 'awin' && f > 0 && R2() < .16) wprop('ac', w, u, y0 + f * 3.1, .06); } }
  /* iron stairs zig-zagging down the front of an apartment building */
  function fireEscape(mb, w, u, y0, floors) {
    const c = C('#2c2f33'), P = (a, y, o) => { const [x, z] = on(w[0], w[1], w[2], u + a, o); return [x, y, z]; };
    mat(mb, MT.paint, () => { for (let f = 0; f < floors; f++) { const y = y0 + f * 3.1; for (let k = 0; k < 7; k++) mb.bar(P(-1.6, y, .15 + k * .155), P(1.6, y, .15 + k * .155), .05, .035, c); mb.bar(P(-1.6, y, 1.12), P(1.6, y, 1.12), .06, .10, c); for (const a of [-1.6, 1.6]) { mb.bar(P(a, y, .05), P(a, y, 1.12), .05, .08, c); mb.bar(P(a, y + .95, .05), P(a, y + .95, 1.12), .035, .035, c); }
      mb.bar(P(-1.6, y + .95, 1.12), P(1.6, y + .95, 1.12), .04, .04, c); mb.bar(P(-1.6, y + .5, 1.12), P(1.6, y + .5, 1.12), .025, .025, c); for (let k = 0; k <= 8; k++) mb.bar(P(-1.6 + k * .4, y, 1.12), P(-1.6 + k * .4, y + .95, 1.12), .022, .022, c);
      if (f < floors - 1) { const s = f % 2 ? 1 : -1; for (const o of [.35, .85]) mb.bar(P(-1.25 * s, y, o), P(1.25 * s, y + 3.1, o), .05, .10, c); for (let k = 1; k < 11; k++) { const t = k / 11; mb.bar(P(s * (-1.25 + 2.5 * t), y + 3.1 * t, .35), P(s * (-1.25 + 2.5 * t), y + 3.1 * t, .85), .16, .02, c); } } }
      for (const a of [1.15, 1.45]) mb.bar(P(a, y0 - 2.1, 1.0), P(a, y0, 1.0), .035, .035, c); for (let k = 0; k < 6; k++) mb.bar(P(1.15, y0 - 2 + k * .34, 1.0), P(1.45, y0 - 2 + k * .34, 1.0), .025, .025, c); });
  }
  const parkTree = (x, z, s = 1, k = null) => { prop(k || G.pick(R2, ['oak', 'maple', 'oak', 'autumn']), x, .15, z, R2() * 6.28, s * (.9 + R2() * .3), G.jit(R2, [1, 1, 1], .25)); solidC(x, z, .5, .5, 4, 'tree'); };
  const put = (kind, x, z, ry = 0, w = 0, d = 0, h = 1, s = 1, tint = null, y = .15) => { prop(kind, x, y, z, ry, s, tint); if (w) { dec('shade', x, z, Math.max(w, .35) * 1.75 + .25, Math.max(d, .35) * 1.75 + .25, ry, .9, 0, y + .024); const v = Math.abs(Math.sin(ry)) > .7; solidC(x, z, v ? d : w, v ? w : d, h, kind); } };
  const lawn = (mb, x0, z0, x1, z1, n) => { for (let k = 0; k < n; k++) prop('tuft', x0 + R2() * (x1 - x0), .15, z0 + R2() * (z1 - z0), R2() * 6.28, .45 + R2() * .45, G.jit(R2, [1.25, 1.22, .92], .4)); };

  /* ---------- ramps and rails. (x, z) is the middle of the low edge, h the way you ride up ---------- */
  function rampY(r, f) { const t = f / r.l; if (r.kind === 'kicker') return r.ht * Math.pow(t, 1.45); if (r.kind === 'quarter') { const L = r.l - r.deck; if (f >= L) return r.ht; const rad = (L * L + r.ht * r.ht) / (2 * r.ht); return Math.min(r.ht, rad - Math.sqrt(Math.max(0, rad * rad - f * f))); } if (r.kind === 'table') { const a = r.up; return f < a ? r.ht * f / a : f > r.l - a ? r.ht * (r.l - f) / a : r.ht; } if (r.kind === 'roller') return r.ht * .5 * (1 - Math.cos(t * PI * 2)); if (r.kind === 'box') return r.ht; return r.ht * t; }
  function rampHeight(x, z) { let y = 0; for (const r of ramps) { const dx = x - r.x, dz = z - r.z; if (dx * dx + dz * dz > r.far) continue; const f = dx * r.s + dz * r.c, u = dx * r.c - dz * r.s; if (f < 0 || f > r.l || Math.abs(u) > r.w / 2) continue; const h = rampY(r, f); if (h > y) y = h; } return y; }
  function ramp(kind, x, z, h, w, l, ht, o = {}) {
    const r = Object.assign({ kind, x, z, h, w, l, ht, s: Math.sin(h), c: Math.cos(h), far: (l + w) * (l + w), deck: 1.6, up: l * .3 }, o); ramps.push(r);
    const mb = ch(x + r.s * l / 2, z + r.c * l / 2), n = kind === 'box' ? 1 : kind === 'table' ? 10 : 14, y0 = o.y == null ? .16 : o.y, W = w / 2, top = o.mat || MT.wood, col = o.col || C('#a07c50'), side = o.side || C('#5c4630');
    const P = (u, f, y) => [x + r.s * f + r.c * u, y0 + y, z + r.c * f - r.s * u], Y = f => kind === 'box' ? ht : rampY(r, f);
    for (let k = 0; k < n; k++) { const a = l * k / n, b = l * (k + 1) / n, ya = Y(Math.max(a, 1e-4)), yb = Y(Math.min(b, l - 1e-4)), sl = (yb - ya) / (b - a), nl = Math.hypot(1, sl), nn = [-r.s * sl / nl, 1 / nl, -r.c * sl / nl];
      mat(mb, top, () => mb.quad(P(-W, a, ya + .012), P(W, a, ya + .012), P(W, b, yb + .012), P(-W, b, yb + .012), nn, col.map(v => v * (.94 + (k % 2) * .08)), 0)); mat(mb, o.mat || MT.wood, () => { for (const s of [-1, 1]) mb.quad(P(s * W, a, -.15), P(s * W, b, -.15), P(s * W, b, yb), P(s * W, a, ya), [r.c * s, 0, -r.s * s], side, 0); }); }
    const e = Y(l - 1e-4); if (e > .05) mat(mb, o.mat || MT.wood, () => mb.quad(P(-W, l, -.15), P(W, l, -.15), P(W, l, e), P(-W, l, e), [r.s, 0, r.c], side, 0)); if (Y(1e-4) > .05) mat(mb, o.mat || MT.wood, () => mb.quad(P(-W, 0, -.15), P(W, 0, -.15), P(W, 0, ht), P(-W, 0, ht), [-r.s, 0, -r.c], side, 0));
    const lipF = kind === 'quarter' ? l - r.deck : l; if (kind !== 'roller') mat(mb, MT.chrome, () => { mb.bar(P(-W, lipF, Y(Math.min(lipF, l - 1e-4)) + .02), P(W, lipF, Y(Math.min(lipF, l - 1e-4)) + .02), .06, .06, C('#c0c4c8')); if (kind === 'box' || kind === 'table') for (const s of [-1, 1]) if (kind === 'box') mb.bar(P(s * W, 0, ht), P(s * W, l, ht), .05, .05, C('#c0c4c8')); });
    if (o.sign) { const f = l * .55, y = Y(f) + .02, f2 = l * .95, y2 = Y(f2) + .02, uv = U('stunt'); mb.mat = MT.decal; const A = P(-W * .5, f, y), B2 = P(W * .5, f, y), D2 = P(W * .5, f2, y2), E2 = P(-W * .5, f2, y2), nn = [0, 1, 0], v = (p, a, b) => mb.v(p, nn, [a, b, 1], .25); v(A, uv[2], uv[1]); v(B2, uv[0], uv[1]); v(D2, uv[0], uv[3]); v(A, uv[2], uv[1]); v(D2, uv[0], uv[3]); v(E2, uv[2], uv[3]); mb.mat = 0; }
    return r;
  }
  function rail(ax, az, bx, bz, y = .55, y2 = y) {
    rails.push({ a: [ax, y + .16, az], b: [bx, y2 + .16, bz], L: Math.hypot(bx - ax, bz - az) }); const mb = ch((ax + bx) / 2, (az + bz) / 2), c = C('#c8ccd0'), n = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / 2.2));
    mat(mb, MT.chrome, () => { mb.bar([ax, y + .16, az], [bx, y2 + .16, bz], .065, .065, c); for (let k = 0; k <= n; k++) { const t = G.lerp(.04, .96, k / n), x = G.lerp(ax, bx, t), z = G.lerp(az, bz, t), yy = G.lerp(y, y2, t); mb.bar([x, .1, z], [x, yy + .14, z], .05, .05, c.map(v => v * .7)); } });
  }

  function palmAt(x, z, y = .15, s = 1) { prop(R2() < .6 ? 'palm' : 'palmB', x, y, z, R2() * 6.28, s * (.88 + R2() * .30), G.jit(R2, [1, 1, 1], .2)); solidC(x, z, .4, .4, 6, 'tree'); dec('shade', x, z, 1.2, 1.2, 0, .9, 0, y + .024); }
  function lampPost(x, z, dx, dz, dbl = false) {
    prop(dbl ? 'lamp2' : 'lamp', x, .15, z, Math.atan2(dx, dz));
    solidC(x, z, .3, .3, 6, 'pole'); dec('shade', x, z, .9, .9, 0, .9, 0, .175);
    lamps.push([x + dx * 1.75, 6.0, z + dz * 1.75]); if (dbl) lamps.push([x - dx * 1.75, 6.0, z - dz * 1.75]);
  }
  function car(x, z, ry, type, color) {
    parked.push({ x, z, ry, type, color }); const w = 1.95, l = type === 'pickup' || type === 'van' || type === 'amb' ? 5.6 : 4.7;
    const vert = Math.abs(Math.sin(ry)) > .5; solidC(x, z, vert ? l : w, vert ? w : l, 1.6, 'car'); dec('shade', x, z, 2.9, l + 1.0, ry, 1, 0, cityY(x, z)); dec('shade', x, z, 2.5, l + .4, ry, .9, 0, cityY(x, z) + .001); if (R2() < .5) dec('oilspot', x + (R2() - .5), z + (R2() - .5), 1 + R2(), 1 + R2(), R2() * 6, .9, .8, cityY(x, z));
  }
  /* ground marks sit just above the road or just above a paved lot */
  const cityY = (x, z) => { const i = nearIdx(xs, x), j = nearIdx(zs, z); return Math.abs(x - xs[i]) < XW[i] || Math.abs(z - zs[j]) < ZW[j] ? ONW : ONL; };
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
      if (R() < .3) { const mx = x + (R() - .5) * 6, mz = z + (R() - .5) * 6; mb.floorPic(mx, .028, mz, .95, .95, 0, U('manhole')); if (vents.length < 14) vents.push([mx, mz]); }
      corners(i, j);
      if (XW[i] > 7 || ZW[j] > 7) signalAt(i, j);
    }
    for (let i = 0; i <= NX; i++) for (let j = 0; j < NZ; j++) seg(xs[i], zs[j] + ZW[j], xs[i], zs[j + 1] - ZW[j + 1], true, XW[i]);
    for (let j = 0; j <= NZ; j++) for (let i = 0; i < NX; i++) seg(xs[i] + XW[i], zs[j], xs[i + 1] - XW[i + 1], zs[j], false, ZW[j]);
  }
  /* stop signs and street names at a crossing */
  function corners(i, j) {
    const x = xs[i], z = zs[j], sig = XW[i] > 7 || ZW[j] > 7;
    for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = [i - d[0], j - d[1]]; if (n[0] < 0 || n[1] < 0 || n[0] > NX || n[1] > NZ) continue;
      const r = [-d[1], d[0]], own = d[0] ? ZW[j] : XW[i], cross = d[0] ? XW[i] : ZW[j], px = x - d[0] * (cross + 3.5) + r[0] * (own + .55), pz = z - d[1] * (cross + 3.5) + r[1] * (own + .55), ry = Math.atan2(-d[0], -d[1]);
      if (!sig) { prop('stop', px, .15, pz, ry); solidC(px, pz, .14, .14, 2.4, 'pole'); }
      if (!sig && (d[0] + d[1] > 0)) { const mb = ch(px, pz), blade = (nm, y, a) => { for (const s of [0, PI]) { const b = a + s; if (!s) mat(mb, MT.paint, () => mb.box(px, y - .01, pz, Math.abs(Math.sin(a)) > .5 ? .03 : 1.28, .238, Math.abs(Math.sin(a)) > .5 ? 1.28 : .03, C('#0d5a38'), 0, 0, true)); mb.pane(px + Math.sin(b) * .022, y, pz + Math.cos(b) * .022, 1.25, .218, b, U('st:' + nm), 1, .10); } }; blade(NSN[i], 2.62, PI / 2); blade(EWN[j], 2.88, 0); }
    }
  }
  /* signal poles on the near-right corner of each approach, heads over the lanes */
  function signalAt(i, j) {
    const x = xs[i], z = zs[j], sig = { i, j, x, z, key: i * 100 + j, off: (i * 7 + j * 13) % 30, heads: [] };
    for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const r = [-d[1], d[0]], own = d[0] ? ZW[j] : XW[i], cross = d[0] ? XW[i] : ZW[j];
      const px = x - d[0] * (cross + 1.6) + r[0] * (own + 1.3), pz = z - d[1] * (cross + 1.6) + r[1] * (own + 1.3);
      const hx = px - r[0] * (own * .55 + 1.3), hz = pz - r[1] * (own * .55 + 1.3);
      const mb = ch(px, pz);
      mat(mb, MT.paint, () => { mb.cyl(px, .15, pz, .13, 6.4, 10, C('#4a4d52')); mb.cyl(px, .15, pz, .22, .5, 10, C('#3a3d42')); mb.bar([px, 6.1, pz], [hx, 6.1, hz], .1, .1, C('#4a4d52')); });
      { const nm = d[0] ? NSN[i] : EWN[j], a = Math.atan2(-d[0], -d[1]), sx = (px * .62 + hx * .38) + Math.sin(a) * .07, sz = (pz * .62 + hz * .38) + Math.cos(a) * .07; mb.pane(sx, 5.62, sz, 1.75, .305, a, U('st:' + nm), 1, .22); mat(mb, MT.paint, () => mb.box(sx - Math.sin(a) * .03, 5.60, sz - Math.cos(a) * .03, d[0] ? .03 : 1.8, .345, d[0] ? 1.8 : .03, C('#5a6066'), 0, 0, true)); }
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
    { // the surface: two pale wheel tracks and a dark oily line down every lane, dirt by the curb
      const lanes = blvd ? [2.5, 6.5] : [3], S = [[-hw, .74, .10], [-hw + 1.0, .95, .02], [0, .94, 0]], tone = .84 + R2() * .34;
      for (const l of lanes) for (const sg of [-1, 1]) for (const [d, k] of [[-1.55, .99], [-.85, 1.13], [-.38, .92], [0, .76], [.38, .92], [.85, 1.13], [1.55, .99]]) S.push([sg * (l + d), k, 0]);
      S.push([hw - 1.0, .95, .02], [hw, .74, .10]); S.sort((p, q) => p[0] - q[0]); const col = q => { const k = q[1] * tone; return [pal.asph[0] * k + q[2] * .10, pal.asph[1] * k + q[2] * .08, pal.asph[2] * k + q[2] * .04]; }, up = [0, 1, 0];
      mb.mat = MT.asphalt; for (let k = 1; k < S.length; k++) { const a = S[k - 1], b = S[k]; if (b[0] - a[0] < .01) continue; const p = along(0, a[0]), q = along(len, a[0]), r = along(len, b[0]), s = along(0, b[0]), ca = col(a), cb = col(b), P = v => [v[0], .02, v[1]]; mb.v(P(p), up, ca, 0); mb.v(P(q), up, ca, 0); mb.v(P(r), up, cb, 0); mb.v(P(p), up, ca, 0); mb.v(P(r), up, cb, 0); mb.v(P(s), up, cb, 0); }
      const D = (name, t, o, w, l, a, al = 1, g = 0) => { const [x, z] = along(t, o); dec(name, x, z, w, l, a, al, g); }, lane = () => (R2() < .5 ? -1 : 1) * G.pick(R2, lanes), long = ns ? PI / 2 : 0, cross = ns ? 0 : PI / 2;
      for (let k = 0; k < len / 9; k++) { const t = 6 + R2() * (len - 12), r = R2(); if (r < .30) D('crack' + (R2() < .5 ? 0 : 1), t, (R2() - .5) * hw * 1.5, 4 + R2() * 4, 1.5 + R2(), cross + (R2() - .5) * .7, .9); else if (r < .52) D('crack' + (R2() < .5 ? 0 : 1), t, (R2() - .5) * hw * 1.6, 5 + R2() * 5, 1.5 + R2(), long + (R2() - .5) * .25, .9); else if (r < .74) D('tar' + (R2() < .5 ? 0 : 1), t, (R2() - .5) * hw * 1.5, 5 + R2() * 5, 1.1 + R2() * .6, (R2() < .6 ? long : cross) + (R2() - .5) * .3, .95, .9); else if (r < .86) D('gator', t, lane() + (R2() - .5) * 2, 1.8 + R2() * 1.8, 1.8 + R2() * 1.6, R2() * 6, .85); else D('stain0', t, lane(), 2 + R2() * 3, 2 + R2() * 3, R2() * 6, .8); }
      for (const l of lanes) for (const sg of [-1, 1]) for (let t = 6; t < len - 8; t += 7 + R2() * 9) if (R2() < .5) D('drip', t, sg * l + (R2() - .5) * .3, .8 + R2() * .5, 4 + R2() * 4, ns ? 0 : PI / 2, .7, .4);
      for (const [t0, dir] of [[0, 1], [len, -1]]) if (R2() < .55) { const pos = (dir === 1) === ns ? 1 : -1, l = pos * G.pick(R2, lanes), L = 4 + R2() * 6, sk = (R2() - .5) * .10; for (const w of [-.74, .74]) D('skid', t0 + dir * (5 + L / 2), l + w, L, .25, long + sk, .9); }
      for (let t = 5; t < len - 4; t += 5 + R2() * 7) for (const sg of [-1, 1]) if (R2() < .55) D(R2() < .62 ? 'leaves' : R2() < .5 ? 'litter' : 'dirt', t, sg * (hw - .55 - R2() * .5), 1.3 + R2() * 1.5, 1.1 + R2() * .9, R2() * 6, .85);
    }
    mb.mat = MT.asphalt;
    for (let k = 0; k < (blvd ? 5 : 3); k++) if (R() < .6) { const t = R() * (len - 8) + 4, o = (R() - .5) * hw * 1.4, pl = 2 + R() * 4, pw = 1 + R() * 2.5; R(); const [px, pz] = along(t + pl / 2, o + pw / 2); dec('patch', px, pz, ns ? pw : pl, ns ? pl : pw, 0, .92, .15); }
    mb.mat = MT.line;
    if (blvd) {
      // raised median with double street lights, dashed lane lines
      mat(mb, MT.concrete, () => { const a = along(5, -.7), b = along(len - 5, .7); mb.box((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]), .16, Math.abs(b[1] - a[1]), pal.curb); });
      for (let t = 18; t < len - 10; t += 30) { const [lx, lz] = along(t, 0); lampPost(lx, lz, ns ? 1 : 0, ns ? 0 : 1, true); }
      for (const o of [-4.5, 4.5]) for (let t = 6; t < len - 6; t += 6) rect(t, t + 3, o - .07, o + .07, .028, pal.line);
      for (let t = 33; t < len - 8; t += 30) { const [lx, lz] = along(t, 0); palmAt(lx, lz, .16); } if (len > 40) { const [lx, lz] = along(8.5, 0); palmAt(lx, lz, .16, .85); }
    } else { rect(4, len - 4, -.22, -.1, .028, pal.yel); rect(4, len - 4, .1, .22, .028, pal.yel); }
    // drains at the curb, reflector studs, oil stains, lane arrows, manholes
    mb.mat = 0;
    for (const side of [-1, 1]) {
      const a = side > 0 ? len - 7 : 6, edge = side * (hw - .42); rect(a, a + 1.1, edge - .29, edge + .29, .027, C('#101318')); for (let j = 0; j < 8; j++) rect(a + .14 * j, a + .14 * j + .047, edge - .28, edge + .28, .029, C('#596063'));
      for (let k = 0; k < 2; k++) if (R2() < .7) { const [ox, oz] = along(8 + R2() * (len - 16), side * (hw * .5 + (R2() - .5) * 1.2)); dec('oilspot', ox, oz, .8 + R2() * 1.2, 1 + R2() * 1.6, R2() * 6, .85, .7); }
      // the lane on this side travels toward +t when side matches the road's direction
      const dirT = (side > 0) === ns ? -1 : 1, ry = ns ? (dirT > 0 ? 0 : PI) : (dirT > 0 ? PI / 2 : -PI / 2), at = dirT > 0 ? len - 13 : 13;
      if (blvd) { for (const o of [2.5, 6.5]) { const [ax, az] = along(at, side * o); mb.floorPic(ax, .029, az, .95, 3.0, ry, U('arrow')); } }
      else if (len > 50) { const [bx, bz] = along(dirT > 0 ? 9 : len - 9, side * (hw - 1.0)); mb.floorPic(bx, .029, bz, .95, 1.95, ry, U('bike')); }
    }
    if (R2() < .5) { const [mx, mz] = along(len * (.3 + R2() * .4), (R2() < .5 ? -1 : 1) * hw * .5); mb.floorPic(mx, .028, mz, .95, .95, 0, U('manhole')); if (vents.length < 14 && R2() < .5) vents.push([mx, mz]); }
    for (let t = 10; t < len - 6; t += 7) { const off = blvd ? .89 : 0; rect(t, t + .07, off - .05, off + .05, .034, C('#ffc356'), .4); }
    // crosswalks, and stop lines on the lanes arriving at each end (traffic keeps right)
    mb.mat = MT.line;
    for (const [t0, dir] of [[0, 1], [len, -1]]) {
      for (let o = -hw + .6; o < hw - .4; o += 1.1) rect(t0 + dir * .6, t0 + dir * 3, o, o + .55, .027, pal.line, .45);
      const pos = (dir === 1) === ns ? 1 : -1, lane = pos > 0 ? [.5, hw - .3] : [-hw + .3, -.5];
      rect(t0 + dir * 3.4, t0 + dir * 3.9, lane[0], lane[1], .027, pal.line);
    }
    mb.mat = 0;
    // potholes in the lanes
    const n = R() < .35 ? 0 : R() < .6 ? 1 : 2;
    for (let k = 0; k < n; k++) {
      const t = 8 + R() * (len - 16), o = (R() < .5 ? -1 : 1) * (1.4 + R() * (hw - 2.8)), [px, pz] = along(t, o), r = .45 + R() * .35;
      for (let i = 0; i < 18; i++) R(); dec('gator', px, pz, r * 4.6, r * 4.6, R2() * 6, .8); dec('hole' + (R2() < .5 ? 0 : 1), px, pz, r * 2.75, r * 2.75, R2() * 6.28, 1, 0, .036); if (R2() < .7) dec('dirt', px + (R2() - .5), pz + (R2() - .5), 1.6, 1.4, R2() * 6, .6);
      potholes.push({ x: px, z: pz, r });
    }
    for (const f of [.28, .74]) { const side = (f < .5 ? 1 : -1), [lx, lz] = along(len * f, side * (hw + .7)); lampPost(lx, lz, ns ? -side : 0, ns ? 0 : -side); }
    const free = (x, z, r) => !lamps.some(l => Math.abs(l[0] - x) < r && Math.abs(l[2] - z) < r) && ![...query(x, z, 1)].some(b => x > b.x0 - .5 && x < b.x1 + .5 && z > b.z0 - .5 && z < b.z1 + .5);
    for (const side of [-1, 1]) {
      const inward = ns ? (side > 0 ? -PI / 2 : PI / 2) : (side > 0 ? PI : 0);   // facing the road
      if (blvd) for (let t = 13; t < len - 12; t += 6.2) { const [mx, mz] = along(t, side * (hw + .45)); if (R2() < .5 && free(mx, mz, 1.2)) put('meter', mx, mz, inward, .14, .14, 1.4); }
      const K = [['can', .6, .6], ['bench', 1.9, .7], ['mail', .6, .6], ['news', 1.0, .5], ['rack', .7, 2.2], ['planter', 1.6, .8], ['power', 1.0, .6]];
      for (let k = 0; k < (blvd ? 3 : 2); k++) { if (R2() > (blvd ? .85 : .5)) continue; const [kind, w, d] = G.pick(R2, blvd ? K : K.filter(q => q[0] !== 'rack' && q[0] !== 'planter')), t = 14 + R2() * (len - 28), [fx, fz] = along(t, side * (hw + .85)); if (!free(fx, fz, 1.6)) continue; const a = kind === 'bench' ? inward + PI : kind === 'news' || kind === 'mail' ? inward + PI : inward; put(kind, fx, fz, a, w, d, kind === 'bench' ? .6 : 1); if (kind === 'bench') spots.push({ kind: 'sit', x: fx, z: fz, h: a, y: .47 }); }
      if (blvd && side > 0 && len > 55) { const [sx, sz] = along(len * .5, side * (hw + 1.05)); if (free(sx, sz, 2.4)) { put('shelter', sx, sz, inward, 4.2, 1.5, 2.4); const [gx, gz] = [sx, sz]; glows.push([gx, gz, 7, .55, .62, .72]); for (const o of [-.9, 0, .6]) { const v = Math.sin(inward), c = Math.cos(inward); spots.push({ kind: 'sit', x: sx + c * o - v * .28, z: sz - v * o - c * .28, h: inward, y: .49 }); } } }
    }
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
    for (let k = 0; k < (blvd ? 3 : 2); k++) if (R() < .55) { const side = R() < .5 ? 1 : -1, [tx, tz] = along(12 + R() * (len - 24), side * (hw + .95)); tree(tx, tz, .15, .85); mat(mb, MT.dirt, () => mb.flat(tx - .55, tz - .55, tx + .55, tz + .55, .163, pal.dirt)); }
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
    const mb = ch(x0 + 1, z0 + 1), h = .15, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2;
    mb.mat = MT.walk;
    mb.box(xm, 0, z0 + SW / 2, x1 - x0, h, SW, pal.walk); mb.box(xm, 0, z1 - SW / 2, x1 - x0, h, SW, pal.walk);
    mb.box(x0 + SW / 2, 0, zm, SW, h, z1 - z0 - SW * 2, pal.walk); mb.box(x1 - SW / 2, 0, zm, SW, h, z1 - z0 - SW * 2, pal.walk);
    mb.mat = MT.concrete;
    mb.box(xm, 0, z0 + .15, x1 - x0, h + .01, .3, pal.curb); mb.box(xm, 0, z1 - .15, x1 - x0, h + .01, .3, pal.curb); mb.box(x0 + .15, 0, zm, .3, h + .01, z1 - z0, pal.curb); mb.box(x1 - .15, 0, zm, .3, h + .01, z1 - z0, pal.curb);
    // gutters and curb cuts at the corners
    mat(mb, MT.concrete, () => { const g = pal.curb.map(v => v * .72); mb.flat(x0 + 1, z0 - .35, x1 - 1, z0, .0245, g); mb.flat(x0 + 1, z1, x1 - 1, z1 + .35, .0245, g); mb.flat(x0 - .35, z0 + 1, x0, z1 - 1, .0245, g); mb.flat(x1, z0 + 1, x1 + .35, z1 - 1, .0245, g); });
    mat(mb, MT.concrete, () => { const y = C('#c8a030'); for (const [cx, cz] of [[x0 + 1.1, z0 + 1.1], [x1 - 1.1, z0 + 1.1], [x0 + 1.1, z1 - 1.1], [x1 - 1.1, z1 - 1.1]]) mb.flat(cx - .55, cz - .55, cx + .55, cz + .55, h + .012, y); });
    mb.mat = 0; loops.push([x0 + 1.85, z0 + 1.85, x1 - 1.85, z1 - 1.85]);
    const w = x1 - x0, d = z1 - z0; for (let k = 0; k < (w + d) / 5; k++) { const u = R2() * 2 * (w + d), e = .7 + R2() * 1.9; let x, z; if (u < w) { x = x0 + u; z = z0 + e; } else if (u < w + d) { x = x1 - e; z = z0 + u - w; } else if (u < 2 * w + d) { x = x0 + u - w - d; z = z1 - e; } else { x = x0 + e; z = z0 + u - 2 * w - d; } x = G.clamp(x, x0 + 1.2, x1 - 1.2); z = G.clamp(z, z0 + 1.2, z1 - 1.2); const r = R2(), s = .9 + R2() * 1.6; dec(r < .5 ? 'stain0' : r < .72 ? 'stain1' : r < .86 ? 'leaves' : 'litter', x, z, s * (r > .86 ? .75 : 1), s * (r > .86 ? .5 : 1), R2() * 6, .8, 0, ONL); }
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
  let yardN = 0;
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
    mat(mb, MT.wood, () => { mb.box(hx, 3.06, hz, hw + 1.1, .16, hd + 1.2, trimC, 0, 0, true); for (const sx of [-1, 1]) { const gx = hx + sx * (hw + 1.1) / 2; for (const sz of [-1, 1]) mb.bar([gx, 3.24, hz + sz * (hd + 1.2) / 2], [gx, 3.24 + rh, hz], .10, .20, trimC); mb.box(gx - sx * .02, 3.62, hz, .06, .62, .78, trimC); mb.box(gx + sx * .01, 3.68, hz, .05, .50, .64, C('#2c2e30')); } });
    { const rt = R2(); if (rt < .55) prop('vent', hx + (R2() - .5) * hw * .5, 3.2 + rh * .55, hz + s * 1.9, 0, .55); if (rt > .4) prop('dish', hx + hw * .36, 3.2 + rh * .45, hz - s * 2.4, R2() * 6, .9); }
    if (R() < .5) mat(mb, MT.brick, () => mb.box(hx + (R() - .5) * hw * .6, 3.2, hz + s * 1.2, .7, rh + .6, .7, C('#7a4434')));
    solidC(hx, hz, hw, hd, 4, 'house');
    const doorX = hx + (R() < .5 ? -1.8 : 1.8), dF = front - s * .06, outRy = s > 0 ? Math.PI : 0;
    { const dc = C(G.pick(R, ['#3b2a1e', '#5a1f1a', '#1e2a3a', '#e8e4da', '#2a4a3a'])), pz = (o, d) => front - s * (o + d / 2);
      mat(mb, MT.paint, () => { mb.box(doorX, .65, pz(0, .05), 1.26, 2.26, .05, trimC); mb.box(doorX, .65, pz(.03, .07), 1.0, 2.1, .07, dc); for (const [px, py, pw, ph] of [[-.23, .22, .34, .62], [.23, .22, .34, .62], [-.23, 1.0, .34, .42], [.23, 1.0, .34, .42]]) mb.box(doorX + px, .65 + py, pz(.09, .02), pw, ph, .02, dc.map(v => v * 1.25)); });
      mat(mb, MT.glass, () => mb.box(doorX, 2.18, pz(.09, .025), .70, .38, .025, pal.glass)); mat(mb, MT.chrome, () => mb.sphere(doorX + .37, 1.62, front - s * .14, .035, .035, .035, C('#e8c860'), 8, 6));
      // porch: floor, steps, posts, rails and a little roof
      mat(mb, MT.wood, () => { mb.box(doorX, .15, front - s * 1.0, 3.3, .47, 2.05, C('#8f8878')); mb.box(doorX, .60, front - s * 1.0, 3.4, .05, 2.15, C('#a49c8a')); });
      mat(mb, MT.concrete, () => { mb.box(doorX, .15, front - s * 2.18, 1.5, .31, .34, C('#a8a49a')); mb.box(doorX, .15, front - s * 2.50, 1.5, .16, .34, C('#a8a49a')); });
      mat(mb, MT.wood, () => { for (const px of [-1.52, 1.52]) { mb.box(doorX + px, .62, front - s * 1.92, .13, 2.2, .13, trimC); mb.box(doorX + px, .62, front - s * 1.92, .20, .24, .20, trimC); mb.box(doorX + px, 1.42, front - s * 1.0, .07, .07, 1.8, trimC); for (let j = 1; j < 7; j++) mb.box(doorX + px, .64, front - s * j * .27, .045, .80, .045, trimC); }
        for (const px of [-1.14, 1.14]) { mb.box(doorX + px, 1.42, front - s * 1.92, .76, .07, .07, trimC); for (let j = 0; j < 3; j++) mb.box(doorX + px - .25 + j * .25, .64, front - s * 1.92, .045, .80, .045, trimC); } mb.box(doorX, 2.80, front - s * 1.0, 3.6, .14, 2.3, trimC, 0, 0, true); });
      mat(mb, MT.shingle, () => { const a = front, b = front - s * 2.18, y0 = 2.94, y1 = 3.34, W = 1.86, n = [0, .98, -s * .2]; mb.quad([doorX - W, y0, b], [doorX + W, y0, b], [doorX + W, y1, a], [doorX - W, y1, a], n, roof, 0); });
      mat(mb, MT.neon, () => mb.sphere(doorX + .82, 2.34, front - s * .12, .06, .09, .06, pal.lamp, 8, 6, .85)); if (R2() < .55) glows.push([doorX, front - s * 1.6, 5.5, .42, .28, .15]);
      for (const gx of [-1, 1]) mat(mb, MT.paint, () => mb.box(hx + gx * (hw / 2 - .1), .15, front - s * .09, .085, 2.92, .085, trimC));
      if (R2() < .4) { const c = R2() < .5 ? -1 : 1; prop('chair', doorX + c * 1.05, .65, front - s * .75, s > 0 ? PI : 0, .85); }
    }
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
    lawn(mb, lx0 + .6, Math.min(zf, front - s * .8), lx1 - .6, Math.max(zf, front - s * .8), 7);
    { const yz = (hz + s * hd / 2 + zb) / 2, q = yardN++ % 8, tx = hx + (R2() - .5) * 3; lawn(mb, lx0 + 1, Math.min(hz + s * hd / 2, zb) + .5, lx1 - 1, Math.max(hz + s * hd / 2, zb) - .5, 5); if (q === 1 || q === 5) prop('grill', tx, .15, hz + s * (hd / 2 + 1.4), R2() * 6); if (q === 2 || q === 5) { prop('chair', tx - 1.4, .15, yz, R2() * 6); prop('chair', tx, .15, yz + .6, R2() * 6); } if (q === 3) prop('flamingo', hx + (R2() - .5) * 5, .15, front - s * (1.2 + R2() * 3), R2() * 6); if (q === 4) prop('tires', tx, .15, yz); if (q === 7) prop('swing', (lx0 + lx1) / 2, .15, yz, 0, .8); }
    { const bx = dx + (driveLeft ? 2 : -2), bz = zf + s * .4, c = C(G.pick(R2, ['#2a2a2c', '#2a2a2c', '#8a2a22', '#2a4a7a', '#d8d4c8'])); mat(mb, MT.wood, () => mb.box(bx, .15, bz, .09, 1.0, .09, pal.wood)); mat(mb, MT.paint, () => { mb.rbox(bx, 1.1, bz, .22, .24, .46, c, .5); mb.box(bx + .12, 1.24, bz, .02, .13, .05, C('#c83a2a')); }); }
    const wood = R() < .6, fc = wood ? C(G.pick(R, ['#7a5a3c', '#8d6d4a', '#5d4632'])) : pal.chain;
    const fh = wood ? 1.8 : 1.3, zbk = hz + s * (hd / 2);
    mb.mat = wood ? MT.wood : MT.chain;
    if (k > 0) { mb.box(lx0, .15, (zbk + zb) / 2, .1, fh, Math.abs(zb - zbk), fc); solid(lx0 - .06, zbk, lx0 + .06, zb, fh, 'fence'); }
    const gate = lx0 + 3 + R() * (lw - 6.5);
    mb.box((lx0 + gate) / 2, .15, zb - s * .05, gate - lx0, fh, .1, fc); solid(lx0, zb - s * .1, gate, zb, fh, 'fence');
    mb.box((gate + 1.6 + lx1) / 2, .15, zb - s * .05, lx1 - gate - 1.6, fh, .1, fc); solid(gate + 1.6, zb - s * .1, lx1, zb, fh, 'fence');
    mb.mat = wood ? MT.wood : MT.chrome; for (let px = lx0; px <= lx1 + .01; px += wood ? 2.4 : 3) mb.box(px, .15, zb - s * .05, .12, fh + .1, .12, fc.map(v => v * .8));
    mb.mat = 0;
    const cam = R() < .5, dog = R() < .35 ? G.pick(R, BREEDS) : null;
    if (cam) { mat(mb, MT.paint, () => mb.box(doorX - .74, 1.55, front - s * .07, .11, .22, .05, C('#111214'))); mat(mb, MT.neon, () => mb.box(doorX - .74, 1.60, front - s * .11, .05, .05, .02, C('#3aa0ff'), .9)); }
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
  let seedN = 0;
  function storefront(mb, cx, fz, sw, s, name, hex, pickup = true) {
    const c = C(hex), ry = s > 0 ? 0 : PI, w = [cx, fz, ry], frame = C('#1d1f23'), gw = sw - 3.6, sd = (seedN++ * .137) % 1, gu = -.55, rt = name === 'Volt Cycles' ? 4 : pickup ? 3 : 1;
    // big window with the shop inside it, and a glass door
    { const [x, z] = on(cx, fz, ry, gu, .05); mb.pane(x, .55, z, gw, 2.2, ry, [0, .40, gw, 2.60], rt + sd, 0, MT.room); }
    { const [x, z] = on(cx, fz, ry, sw / 2 - 1.25, .05); mb.pane(x, .17, z, 1.02, 2.2, ry, [gw + .3, .05, gw + 1.32, 2.25], rt + sd, 0, MT.room); }
    mat(mb, MT.tile, () => wbox(mb, w, gu, .15, gw + .2, .42, .14, C(G.pick(R2, ['#7a6a5a', '#5a6a72', '#8a5a48', '#4a4a50']))));
    mat(mb, MT.paint, () => { for (let u = 0; u <= Math.round(gw / 1.7); u++) wbox(mb, w, gu - gw / 2 + u * gw / Math.round(gw / 1.7), .55, .07, 2.22, .11, frame); wbox(mb, w, gu, 2.72, gw + .1, .09, .13, frame); wbox(mb, w, gu, .53, gw + .1, .07, .16, frame); const du = sw / 2 - 1.25; for (const k of [-.55, .55]) wbox(mb, w, du + k, .15, .09, 2.35, .13, frame); wbox(mb, w, du, 2.38, 1.2, .10, .13, frame); });
    mat(mb, MT.chrome, () => wbox(mb, w, sw / 2 - 1.62, .95, .035, .55, .15, C('#c8ccd0')));
    // striped awning
    mat(mb, MT.cloth, () => { const n = Math.max(6, Math.round((sw - .6) / .62)), st = (sw - .6) / n, dark = c.map(v => v * .62), lt = C('#f2ece0'); for (let k = 0; k < n; k++) { const u0 = -(sw - .6) / 2 + k * st, col = k % 2 ? lt : dark, A = on(cx, fz, ry, u0, .02), B = on(cx, fz, ry, u0 + st, .02), D = on(cx, fz, ry, u0 + st, 1.55), E = on(cx, fz, ry, u0, 1.55), nn = [Math.sin(ry) * .36, .93, Math.cos(ry) * .36]; mb.quad([A[0], 3.46, A[1]], [B[0], 3.46, B[1]], [D[0], 2.86, D[1]], [E[0], 2.86, E[1]], nn, col, 0); mb.quad([E[0], 2.60, E[1]], [D[0], 2.60, D[1]], [D[0], 2.86, D[1]], [E[0], 2.86, E[1]], [Math.sin(ry), 0, Math.cos(ry)], col, 0); } });
    // lit sign board with little lamps over it
    const bw = Math.min(sw - 1.6, 7.4), bh = bw / 5.52, by = 3.62; mat(mb, MT.paint, () => { wbox(mb, w, 0, by - .07, bw + .16, bh + .14, .16, frame); }); wpic(mb, 'sign:' + name, w, 0, by, bw, .175, 1, .78);
    mat(mb, MT.paint, () => { for (const u of [-bw * .32, 0, bw * .32]) { wbox(mb, w, u, by + bh + .16, .04, .04, .48, frame); wbox(mb, w, u, by + bh + .07, .18, .12, .14, frame, 0, .42); } });
    if (R2() < .6) wpic(mb, 'open', w, gu + gw * .30, 1.75, .82, .075, 1, 1.0); if (R2() < .5) wpic(mb, POST[postN++ % POST.length], w, gu - gw * .40, .85, .5, .075);
    if (pickup && R2() < .6) wpic(mb, 'menu', w, gu + gw * .02, 1.95, 1.1, .070, 1, .5);
    { const [x, z] = on(cx, fz, ry, 0, 2.6); glows.push([x, z, 9.5, .34 + c[0] * .75, .26 + c[1] * .75, .17 + c[2] * .75]); }
    const r = R2(); if (pickup && r < .45) { wprop('table', w, -sw * .28, .15, 2.35); const [x, z] = on(cx, fz, ry, -sw * .28, 2.35); solidC(x, z, 1, 1, 1, 'table'); } else if (r < .6) wprop('crate', w, -sw * .36, .15, .65); else if (r < .75) wprop('vend', w, -sw / 2 + .75, .15, .5);
    if(!pickup && ['Beauty Supply','Dollar Deals','Fresh Cutz'].includes(name))
      places.shops.push({x:cx,z:fz+s*2.6,name,type:name==='Dollar Deals'?'market':'style'});
    if (!pickup && name === 'Cash Express') places.pawn = { x: cx, z: fz + s * 2.6, name }; if (!pickup && name === 'Phone Fix') places.tech = places.tech || { x: cx, z: fz + s * 2.6, name };
    if (pickup) restaurants.push({ id: restaurants.length, name, color: hex, x: cx, z: fz + s * 2.6 });
  }
  const SHOPS = [['Big Mama\'s Wings', '#ff7a2e'], ['Lucky Wok', '#ff3a3a'], ['Tacos El Primo', '#36d17a'], ['Slice House', '#ffcf3a'],
    ['Burger Barn', '#ff9d2e'], ['Soul Kitchen', '#c46bff'], ['Pho 99', '#3ae0ff'], ['Crab Shack', '#ff5a7a'], ['Gyro King', '#4a8cff'],
    ['Waffle Spot', '#ffd27a'], ['Fish & Grits', '#5affd2'], ['Chicken Hut', '#ff6a3a'], ['Bayou Boil', '#ff4a9a'], ['Jerk Pit', '#9aff3a'], ['Donut Den', '#ff9ad2'], ['Sub Station', '#6affff']];
  const CORNER = [['Corner Mart', '#ffcf3a', true], ['Suds Laundry', '#3ae0ff', false], ['Fresh Cutz', '#ff3a6a', false], ['Cash Express', '#3aff7a', false],
    ['Phone Fix', '#c46bff', false], ['Beauty Supply', '#ff9ad2', false], ['Smoke & More', '#ffa13a', false], ['Quick Stop', '#ff5a3a', true], ['Dollar Deals', '#6affff', false]];
  const SIGNS = [...SHOPS, ...CORNER.map(c => [c[0], c[1]]), ['Krown Burger', '#ffb31a'], ['Volt Cycles', '#cbff52']];
  let shopIdx = 0, cornerIdx = 0;
  function shopBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), bz0 = z0 + SW + 1, bz1 = bz0 + 14, bx0 = x0 + SW + 2, bx1 = x1 - SW - 2;
    mat(mb, MT.asphalt, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, pal.pave)); pave(x0 + SW, bz1, x1 - SW, z1 - SW);
    pave(x0 + SW, z0 + SW, bx0, z1 - SW); pave(bx1, z0 + SW, x1 - SW, z1 - SW);
    const stucco = C(G.pick(R, ['#cfc2a8', '#b9b2a6', '#d6cbb8', '#a99b88']));
    bldg(mb, (bx0 + bx1) / 2, (bz0 + bz1) / 2, bx1 - bx0, bz1 - bz0, 5.9, R2() < .5 ? MT.stucco : MT.block, stucco, { cap: stucco.map(v => v * .7) });
    backWall(mb, (bx0 + bx1) / 2, bz0, bx1 - bx0, PI, 5.9, { tagP: .5 });
    for (const s of [-1, 1]) { const w = [s < 0 ? bx0 : bx1, (bz0 + bz1) / 2, s * PI / 2]; if (R2() < .55) wpic(mb, R2() < .5 ? 'g:mural' : 'g:shift', w, 0, 1.2, 8.6); else backWall(mb, w[0], w[1], bz1 - bz0, w[2], 5.9, { doors: false }); }
    solid(bx0, bz0, bx1, bz1, 6, 'building');
    const n = Math.max(2, Math.floor((bx1 - bx0) / 13.5)), sw = (bx1 - bx0) / n;
    for (let k = 0; k < n; k++) {
      const [name, hex] = SHOPS[shopIdx++ % SHOPS.length], cx = bx0 + sw * (k + .5);
      storefront(mb, cx, bz1, sw, 1, name, hex);
      if (k < n - 1) mat(mb, MT.stucco, () => mb.box(bx0 + sw * (k + 1), .15, bz1 + .16, .42, 5.7, .32, stucco.map(v => v * .85)));
    }
    for (let x = x0 + SW + 3; x < x1 - SW - 2; x += 3) { mb.flat(x, bz1 + 5.5, x + .12, bz1 + 10.5, .16, pal.line); mb.flat(x, z1 - SW - 6, x + .12, z1 - SW - 1, .16, pal.line); }
    for (let x = x0 + SW + 4.5; x < x1 - SW - 3; x += 3) { if (R() < .35) randCar(x, bz1 + 8, R() < .5 ? 0 : Math.PI); if (R() < .3) randCar(x, z1 - SW - 3.5, R() < .5 ? 0 : Math.PI); }
    lampPost((x0 + x1) / 2 - 12, bz1 + 13, 0, 1); lampPost((x0 + x1) / 2 + 12, bz1 + 13, 0, -1);
    for (const x of [bx0 - 1.2, bx1 + 1.2]) { prop('dumpster', x, .15, bz0 + 2, 0, .92, C('#3c6a8a')); solidC(x, bz0 + 2, 1.8, 1.2, 1.5, 'dumpster'); }
    for (const u of [.25, .5, .75]) { const px = G.lerp(x0 + SW, x1 - SW, u); put('planter', px, z1 - SW - .55, 0, 1.5, .7, .6); }
  }
  /* corner stores right on the sidewalk, walk-up apartments behind */
  function cornerBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), w = x1 - x0 - 2 * SW, h = z1 - z0 - 2 * SW, fz = z1 - SW, bz0 = fz - 12;
    mat(mb, MT.asphalt, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, pal.pave)); pave(x0 + SW, z0 + SW, x1 - SW, bz0);
    const n = Math.max(2, Math.floor(w / 13)), sw = w / n, brickC = C(G.pick(R, ['#8a5a48', '#7a4a3a', '#9a8070', '#6a5a50']));
    const crf = bldg(mb, (x0 + x1) / 2, (bz0 + fz) / 2, w, 12, 5.4, MT.brick, brickC.map(v => v * 1.35), {});
    backWall(mb, (x0 + x1) / 2, bz0, w, PI, 5.4); for (const s of [-1, 1]) { const wl = [s < 0 ? x0 + SW : x1 - SW, (bz0 + fz) / 2, s * PI / 2]; if (R2() < .6) wpic(mb, TAGS[tagN++ % TAGS.length], wl, 0, .9, 4.4); else if (R2() < .6) wpic(mb, 'g:mural', wl, 0, 1.0, 7.4); }
    { const bb = ['bb:runnr', 'bb:krown', 'bb:volt', 'bb:union'][(bi + bj) % 4], ax = (x0 + x1) / 2; prop('board', ax, crf, fz - 2.2, 0); mb.pane(ax, crf + 1.98, fz - 2.2 + .13, 6.7, 3.11, 0, U(bb), 1, .34); }
    solid(x0 + SW, bz0, x1 - SW, fz, 5, 'building');
    for (let k = 0; k < n; k++) { const [name, hex, pick] = CORNER[cornerIdx++ % CORNER.length]; storefront(mb, x0 + SW + sw * (k + .5), fz, sw, 1, name, hex, pick); }
    hangouts.push({ x: x0 + SW + sw * .5 + 2, z: fz + 1.4, crew: bj <= 3 ? 'north' : 'south', kind: 'store' });
    if (h > 40) {
      const ax0 = x0 + SW + 2, ax1 = x1 - SW - 2, az0 = z0 + SW + 2, az1 = az0 + 12;
      const abc = C(G.pick(R, ['#7a4a3a', '#6a4a40', '#8a6050'])).map(v => v * 1.3), acx = (ax0 + ax1) / 2, acz = (az0 + az1) / 2, aw = ax1 - ax0;
      bldg(mb, acx, acz, aw, 12, 13.0, MT.brick, abc, { bands: [3.3, 12.0], tank: true }); solid(ax0, az0, ax1, az1, 13, 'building');
      windows([acx, az0, PI], aw, 1.1, 4, 3.4); for (const s of [-1, 1]) windows([s < 0 ? ax0 : ax1, acz, s * PI / 2], 12, 1.1, 4, 3.8); windows([acx, az1, 0], aw, 10.3, 1, 3.4);
      fireEscape(mb, [acx, az1, 0], aw * .30, 3.75, 3); if (aw > 34) fireEscape(mb, [acx, az1, 0], -aw * .30, 3.75, 3);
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
      const abr = brick.map(v => v * 1.3), acx = (a + c) / 2, acz = (b + d) / 2; bldg(mb, acx, acz, c - a, d - b, 13.0, MT.brick, abr, { bands: [3.3, 12.0], tank: bidx === 0 }); solid(a, b, c, d, 13, 'building');
      if (bidx === 0) { windows([acx, d, 0], c - a, 10.3, 1, 3.4); windows([acx, b, PI], c - a, 10.3, 1, 3.4); for (const s of [-1, 1]) windows([s < 0 ? a : c, acz, s * PI / 2], d - b, 1.1, 4, 3.8); } else { windows([a, acz, -PI / 2], d - b, 10.3, 1, 3.4); windows([c, acz, PI / 2], d - b, 1.1, 4, 3.4); for (const s of [-1, 1]) windows([acx, s < 0 ? b : d, s < 0 ? PI : 0], c - a, 1.1, 4, 3.8); fireEscape(mb, [a, acz, -PI / 2], (d - b) * .12, 3.75, 3); }
      for (let fl = 0; fl < 3; fl++) {
        const y = 1.0 + fl * 3.1;
        if (bidx === 0) for (let x = a + 2; x < c - 1.5; x += 3.4) { prop(R() < .5 ? 'awinL' : 'awin', x, y, d, 0); prop(R() < .4 ? 'awinL' : 'awin', x, y, b, Math.PI); }
        else for (let z = b + 2; z < d - 1.5; z += 3.4) prop(R() < .5 ? 'awinL' : 'awin', a, y, z, -Math.PI / 2);
        if (fl > 0 && bidx === 0) { mat(mb, MT.concrete, () => mb.box((a + c) / 2, y - .42, d + .7, c - a, .14, 1.4, C('#8a867c'), 0, 0, true)); mat(mb, MT.paint, () => { const rc = C('#2c2f33'); mb.bar([a, y + .72, d + 1.36], [c, y + .72, d + 1.36], .05, .05, rc); for (let x = a; x <= c + .01; x += .42) mb.bar([x, y - .3, d + 1.36], [x, y + .72, d + 1.36], .022, .022, rc); }); }
      }
    }
    for (let x = x0 + SW + 4; x < x1 - SW - 18; x += 3) { mb.flat(x, z1 - SW - 7, x + .12, z1 - SW - 1.5, .16, pal.line); if (R() < .4) randCar(x + 1.5, z1 - SW - 4.2, R() < .5 ? 0 : Math.PI); }
    lampPost(x0 + 22, z0 + 34, 1, 0);
    if (isHome) {
      const hx = x0 + SW + 10, hz = z0 + SW + 15;
      mat(mb, MT.paint, () => { mb.box(hx, .15, hz + .04, 1.5, 2.5, .08, C('#2a2c30')); mb.box(hx, .15, hz + .10, 1.12, 2.2, .1, C('#7a2f22')); mb.box(hx, 2.72, hz + .85, 2.6, .14, 1.7, C('#2a2c30'), 0, 0, true); }); mat(mb, MT.chrome, () => mb.box(hx + .4, 1.05, hz + .18, .05, .22, .05, C('#d8b84a')));
      mat(mb, MT.neon, () => { mb.box(hx, 2.68, hz + .85, .8, .03, .3, C('#ffd9a0'), .9, 0, true); mb.box(hx + 2.4, 1.02, hz + 1.37, .2, .25, .03, C('#3aff8a'), .8); }); glows.push([hx, hz + 1.8, 7, .60, .42, .24], [hx + 2.4, hz + 2.4, 4, .10, .45, .24]);
      mat(mb, MT.paint, () => { mb.rbox(hx + 2.4, .15, hz + 1.2, .36, 1.35, .30, C('#e4e4de'), .2); }); mb.wire([hx + 2.4, 1.0, hz + 1.38], [hx + 2.15, .3, hz + 1.7], .18, C('#141416'), .03); put('bench', hx - 2.4, hz + .7, 0, 1.9, .7, .6); spots.push({ kind: 'sit', x: hx - 2.4, z: hz + .7, h: 0, y: .47 });
      solidC(hx + 2.4, hz + 1.2, .35, .3, 1.3, 'charger');
      home = { x: hx, z: hz + 2.2 };
      chargers.push({ x: hx + 2.4, z: hz + 2.2, price: 0, name: 'Home' });
    } else hangouts.push({ x: (x0 + x1) / 2, z: z1 - SW - 10, crew: bj <= 3 ? 'north' : 'south', kind: 'lot' });
  }
  /* ---------- the projects: three brick buildings around a courtyard ---------- */
  function projectsBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    mat(mb, MT.grass, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .15, C('#515e36')));
    const brick = C(G.pick(R, ['#7a3e30', '#6e4436']));
    const B = [[x0 + SW + 2, z0 + SW + 2, x1 - SW - 2, z0 + SW + 13, 'n'], [x0 + SW + 2, z0 + SW + 18, x0 + SW + 13, z1 - SW - 8, 'w'], [x1 - SW - 13, z0 + SW + 18, x1 - SW - 2, z1 - SW - 8, 'e']];
    for (const [a, b, c, d, side] of B) {
      const pcx = (a + c) / 2, pcz = (b + d) / 2, F = side === 'n' ? 7 : 6, ph = .4 + F * 3.1; bldg(mb, pcx, pcz, c - a, d - b, ph, MT.brick, brick.map(v => v * 1.35), { bands: [3.3, ph - .9], tank: true }); solid(a, b, c, d, ph, 'building');
      if (side === 'n') { windows([pcx, d, 0], c - a, 10.3, F - 3, 3.2); windows([pcx, b, PI], c - a, 10.3, F - 3, 3.2); for (const q of [-1, 1]) windows([q < 0 ? a : c, pcz, q * PI / 2], d - b, 1.0, F, 3.6); fireEscape(mb, [pcx, b, PI], (c - a) * .25, 3.65, F - 2); fireEscape(mb, [pcx, b, PI], -(c - a) * .25, 3.65, F - 2); }
      else { const inn = side === 'w' ? PI / 2 : -PI / 2; windows([side === 'w' ? c : a, pcz, inn], d - b, 10.3, F - 3, 3.2); windows([side === 'w' ? a : c, pcz, -inn], d - b, 1.0, F, 3.2); for (const q of [-1, 1]) windows([pcx, q < 0 ? b : d, q < 0 ? PI : 0], c - a, 1.0, F, 3.6, 'awin', (u, f) => q > 0 && f < 2); wpic(mb, side === 'w' ? 'g:shift' : 'g:harbor', [pcx, d, 0], 0, 1.0, 7.6); }
      for (let fl = 0; fl < 3; fl++) { const y = 1.0 + fl * 3.1;
        if (side === 'n') for (let x = a + 2; x < c - 1.5; x += 3.2) { prop(R() < .4 ? 'awinL' : 'awin', x, y, d, 0); prop(R() < .3 ? 'awinL' : 'awin', x, y, b, Math.PI); }
        else for (let z = b + 2; z < d - 1.5; z += 3.2) { const fx = side === 'w' ? c : a; prop(R() < .4 ? 'awinL' : 'awin', fx, y, z, side === 'w' ? Math.PI / 2 : -Math.PI / 2); }
      }
      { const w = side === 'n' ? [cx, d, 0] : side === 'w' ? [c, (b + d) / 2, PI / 2] : [a, (b + d) / 2, -PI / 2]; mat(mb, MT.paint, () => { wbox(mb, w, 0, .15, 2.2, 2.6, .10, C('#2a2c30')); for (const u of [-.5, .5]) wbox(mb, w, u, .15, .92, 2.2, .16, C('#4a5a4a')); wbox(mb, w, 0, 2.75, 3.0, .16, 1.5, C('#8a867c')); }); mat(mb, MT.neon, () => wbox(mb, w, 0, 2.70, .8, .04, .3, C('#ffd9a0'), .9, .5)); const [gx, gz] = on(w[0], w[1], w[2], 0, 2); glows.push([gx, gz, 7, .58, .40, .22]); }
    }
    mat(mb, MT.concrete, () => { mb.flat(cx - 1.5, z0 + SW + 13, cx + 1.5, z1 - SW, .158, pal.conc); mb.flat(x0 + SW + 13, cz - 1.5, x1 - SW - 13, cz + 1.5, .158, pal.conc); mb.flat(cx - 7, cz + 4, cx + 7, cz + 14, .16, C('#4a5058')); });
    pave(cx - 1.5, z0 + SW + 13, cx + 1.5, z1 - SW); pave(x0 + SW + 13, cz - 1.5, x1 - SW - 13, cz + 1.5); pave(cx - 7, cz + 4, cx + 7, cz + 14);
    prop('hoop', cx, .15, cz + 14.7, PI); solidC(cx, cz + 14.6, .2, .2, 3, 'pole'); { const lc = pal.line; mb.flat(cx - 7, cz + 4, cx + 7, cz + 4.09, .166, lc); mb.flat(cx - 7, cz + 13.9, cx + 7, cz + 14, .166, lc); mb.flat(cx - 7, cz + 4, cx - 6.9, cz + 14, .166, lc); mb.flat(cx + 6.9, cz + 4, cx + 7, cz + 14, .166, lc); mb.flat(cx - 2, cz + 9.6, cx + 2, cz + 9.7, .166, lc); mb.flat(cx - 2, cz + 9.6, cx - 1.9, cz + 14, .166, lc); mb.flat(cx + 1.9, cz + 9.6, cx + 2, cz + 14, .166, lc); }
    for (const bx of [-8, 8]) { prop('bench', cx + bx, .15, cz - 4, 0); solidC(cx + bx, cz - 4, 2, .6, .6, 'bench'); spots.push({ kind: 'sit', x: cx + bx, z: cz - 4, h: 0, y: .47 }); } lawn(mb, x0 + SW + 14, z0 + SW + 15, x1 - SW - 14, z1 - SW - 2, 40); prop('swing', cx - 11, .15, cz + 9, PI / 2);
    for (const zz of [cz - 8, cz - 12]) { mb.cyl(x0 + SW + 16, .15, zz, .05, 2.2, 6, pal.pole); mb.cyl(x1 - SW - 16, .15, zz, .05, 2.2, 6, pal.pole); mb.wire([x0 + SW + 16, 2.2, zz], [x1 - SW - 16, 2.2, zz], .3, C('#cccccc'), .015); }
    for (const x of [x0 + SW + 4, x1 - SW - 4]) { prop('dumpster', x, .15, z1 - SW - 4, 0, .92, C('#4a7a4a')); solidC(x, z1 - SW - 4, 1.8, 1.2, 1.5, 'dumpster'); prop('bags', x + 1.6, .15, z1 - SW - 3.6, R2() * 6); }
    for (let k = 0; k < 6; k++) tree(x0 + SW + 16 + R() * (x1 - x0 - 38), z1 - SW - 3 - R() * 3, .15, .9);
    lampPost(cx - 5, cz, 1, 0); lampPost(cx + 5, cz + 8, -1, 0);
    hangouts.push({ x: cx, z: cz + 2, crew: bj <= 3 ? 'north' : 'south', kind: 'projects' }, { x: cx + 4, z: cz + 10, crew: bj <= 3 ? 'north' : 'south', kind: 'court' });
  }

  /* ---------- gas station with EV chargers ---------- */
  function gasBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2 + 2;
    mat(mb, MT.concrete, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, C('#8a8c8e'))); pave(x0 + SW, z0 + SW, x1 - SW, z1 - SW);
    mat(mb, MT.paint, () => { for (const [px, pz] of [[-8, -4], [8, -4], [-8, 6], [8, 6]]) { mb.box(cx + px, .15, cz + pz, .42, 5, .42, pal.white); mb.box(cx + px, .15, cz + pz, .8, .5, .8, C('#c8b02a')); solidC(cx + px, cz + pz, .45, .45, 5, 'pillar'); }
      mb.box(cx, 5.1, cz + 1, 20, .8, 14, pal.white, 0, 0, true); mb.walls(cx, 5.22, cz + 1, 20.06, .34, 14.06, C('#d02a2a')); });
    mat(mb, MT.neon, () => { for (const lx of [-6, 0, 6]) for (const lz of [-3, 5]) mb.box(cx + lx, 5.07, cz + lz, 1.2, .03, 1.2, C('#f4f8ff'), .9, 0, true); mb.walls(cx, 5.62, cz + 1, 20.08, .05, 14.08, C('#ff4a3a'), .8); });
    glows.push([cx - 5, cz + 1, 15, .95, 1.0, 1.08], [cx + 5, cz + 1, 15, .95, 1.0, 1.08]);
    for (const px of [-4, 4]) mat(mb, MT.concrete, () => mb.box(cx + px, .15, cz + 1, 2.0, .16, 5.2, pal.curb));
    lamps.push([cx - 5, 4.6, cz + 1], [cx + 5, 4.6, cz + 1]);
    for (const px of [-4, 4]) { for (const pz of [-.9, 2.9]) { mat(mb, MT.paint, () => { mb.rbox(cx + px, .3, cz + pz, .62, 1.75, .92, C('#e4e4de'), .12); mb.box(cx + px, 1.92, cz + pz, .70, .22, 1.0, C('#d02a2a')); for (const q of [-1, 1]) mb.box(cx + px + q * .34, .9, cz + pz + .25, .06, .32, .12, C('#1a1a1c')); }); mat(mb, MT.neon, () => { for (const q of [-1, 1]) mb.box(cx + px + q * .315, 1.32, cz + pz, .01, .30, .5, C('#7affc0'), .55); }); } solidC(cx + px, cz + 1, 1, .6, 1.8, 'pump'); }
    const sz0 = z0 + SW + 1;
    bldg(mb, cx, sz0 + 4, 24, 8, 4.6, MT.stucco, C('#d6d0c4')); solid(cx - 12, sz0, cx + 12, sz0 + 8, 5, 'building'); backWall(mb, cx, sz0, 24, PI, 4.6); for (const q of [-1, 1]) backWall(mb, cx + q * 12, sz0 + 4, 8, q * PI / 2, 4.6, { doors: false, tagP: .8 });
    { const w = [cx, sz0 + 8, 0], fr = C('#1d1f23'); mb.pane(cx, .40, sz0 + 8.05, 16, 2.4, 0, [0, .25, 16, 2.65], 1.6, 0, MT.room); mat(mb, MT.paint, () => { for (let u = -8; u <= 8; u += 2) wbox(mb, w, u, .30, .08, 2.6, .12, fr); wbox(mb, w, 0, 2.80, 16.2, .12, .16, fr); wbox(mb, w, 0, 3.32, 14.2, .92, .14, fr); }); mat(mb, MT.neon, () => { wbox(mb, w, 0, 3.40, 13.9, .10, .17, C('#ff3a3a'), .9); wbox(mb, w, 0, 4.02, 13.9, .10, .17, C('#ff3a3a'), .9); }); wpic(mb, 'sign:Quick Stop', w, 0, 3.52, 2.75, .16, 1, .8); wprop('vend', w, -9.4, .15, .5); wprop('vend', w, -10.5, .15, .5); wprop('news', w, 9.4, .15, .5); wpic(mb, 'open', w, 5, 1.7, .9, .08, 1, 1); glows.push([cx - 4, sz0 + 10, 9, .8, .62, .42], [cx + 4, sz0 + 10, 9, .8, .62, .42]); }
    const ex = x1 - SW - 5;
    for (const dz of [-4, 2]) {
      mat(mb, MT.paint, () => mb.rbox(ex + 2.5, .15, cz + dz, .5, 1.75, .4, C('#e8e8ea'), .15)); mat(mb, MT.neon, () => { mb.box(ex + 2.24, 1.15, cz + dz, .02, .42, .28, C('#3ab4ff'), .8); mb.box(ex + 2.5, 1.86, cz + dz, .4, .05, .3, C('#3ab4ff'), .8); }); mb.wire([ex + 2.3, .9, cz + dz + .2], [ex + 1.9, .4, cz + dz + .5], .3, C('#16181c'), .035);
      mat(mb, MT.concrete, () => mb.flat(ex - 2, cz + dz - 1.2, ex + 2, cz + dz + 1.2, .16, C('#4a86ba'))); glows.push([ex + 1, cz + dz, 5, .12, .40, .75]);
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
    const skate = bi === 7; lawn(mb, x0 + 5, z0 + 5, x1 - 5, z1 - 5, 90);
    mb.mat = MT.concrete;
    for (let i = 0; i < 28; i++) {
      const a0 = i / 28 * Math.PI * 2, a1 = (i + 1) / 28 * Math.PI * 2;
      mb.quad([cx + Math.cos(a0) * r0, .158, cz + Math.sin(a0) * r0], [cx + Math.cos(a1) * r0, .158, cz + Math.sin(a1) * r0], [cx + Math.cos(a1) * r1, .158, cz + Math.sin(a1) * r1], [cx + Math.cos(a0) * r1, .158, cz + Math.sin(a0) * r1], [0, 1, 0], pal.conc);
    }
    mb.mat = 0;
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr; pave(x - 1.8, z - 1.8, x + 1.8, z + 1.8); }
    mat(mb, MT.concrete, () => { mb.flat(cx - 1.2, z0 + SW, cx + 1.2, cz - r0, .158, pal.conc); mb.flat(cx - 1.2, cz + r0, cx + 1.2, z1 - SW, .158, pal.conc); });
    pave(cx - 1.2, z0 + SW, cx + 1.2, cz - r0 + 1); pave(cx - 1.2, cz + r0 - 1, cx + 1.2, z1 - SW);
    if (skate) skatePlaza(mb, cx, cz); else { mat(mb, MT.asphalt, () => mb.flat(cx - 8, cz - 5, cx + 8, cz + 5, .16, C('#5a7a9a'))); pave(cx - 8, cz - 5, cx + 8, cz + 5); const lc = pal.line, L = (a, b, c, d) => mb.flat(a, b, c, d, .165, lc);
      L(cx - .05, cz - 5, cx + .05, cz + 5); L(cx - 8, cz - 5, cx + 8, cz - 4.9); L(cx - 8, cz + 4.9, cx + 8, cz + 5); for (const q of [-1, 1]) { L(cx + q * 7.95 - .05, cz - 5, cx + q * 7.95 + .05, cz + 5); L(Math.min(cx + q * 8, cx + q * 4), cz - 1.6, Math.max(cx + q * 8, cx + q * 4), cz - 1.5); L(Math.min(cx + q * 8, cx + q * 4), cz + 1.5, Math.max(cx + q * 8, cx + q * 4), cz + 1.6); L(cx + q * 4 - .05, cz - 1.6, cx + q * 4 + .05, cz + 1.6); prop('hoop', cx + q * 8.4, .15, cz, -q * PI / 2); solidC(cx + q * 8.1, cz, .2, .2, 3, 'pole'); } }
    if (!skate) { prop('swing', cx - 13, .15, cz + 12, .5); prop('swing', cx + 13, .15, cz - 13, 2.2); rail(cx + 6, cz - 14, cx + 14, cz - 9, .5); }
    for (let i = 0; i < 22; i++) { const a = R() * Math.PI * 2, d = rr + 3 + R() * 4; const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (Math.abs(x - cx) > 2.5 && Math.abs(z - cz) > 2.5 && x > x0 + 5 && x < x1 - 5 && z > z0 + 5 && z < z1 - 5) tree(x, z, .15, .9 + R() * .4, R() < .3 ? 'pine' : null); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + .4, x = cx + Math.cos(a) * (rr - 2.4), z = cz + Math.sin(a) * (rr - 2.4); prop('bench', x, .15, z, -a + PI / 2 + PI); solidC(x, z, 1.4, 1.4, .6, 'bench'); spots.push({ kind: 'sit', x, z, h: -a + PI / 2 + PI, y: .47 }); }
    lampPost(cx + rr * .7, cz - rr * .7, -1, 0); lampPost(cx - rr * .7, cz + rr * .7, 1, 0);
    hangouts.push({ x: skate ? cx - 16.5 : cx + 4, z: skate ? cz + 9 : cz + 6.5, crew: bj <= 3 ? 'north' : 'south', kind: 'court' });
  }
  /* the skate plaza: two quarter pipes facing each other, a table, a kicker, a ledge and rails */
  function skatePlaza(mb, cx, cz) {
    const A = [cx - 15, cz - 11, cx + 15, cz + 11], cc = C('#b4b0a8'), sd = C('#8f8b84'), o = { mat: MT.concrete, col: cc, side: sd };
    mat(mb, MT.concrete, () => mb.flat(A[0], A[1], A[2], A[3], .163, cc)); pave(...A); places.skate = { x: cx, z: cz + 9, name: 'Skate plaza' };
    ramp('quarter', cx + 9.6, cz, PI / 2, 14, 5.2, 1.7, o); ramp('quarter', cx - 9.6, cz, -PI / 2, 14, 5.2, 1.7, o);
    ramp('table', cx - 5.2, cz, PI / 2, 5.2, 10.4, 1.05, { ...o, up: 3.4, col: C('#c8c2b6') }); ramp('box', cx - 4, cz - 7.6, PI / 2, 1.1, 8, .48, o); ramp('kicker', cx - 6, cz + 7.2, PI / 2, 2.8, 2.9, .95, { ...o, col: C('#d8a040'), sign: true });
    rail(cx - 3.4, cz + 9.6, cx + 5.4, cz + 9.6, .55); rail(cx - 2.6, cz - 4.6, cx + 2.6, cz - 4.6, 1.42); wpicFloor(mb, 'g:shift', cx, cz + 4.6, 7.5);
    for (const [x, z] of [[cx - 15.4, cz - 12], [cx + 15.4, cz - 12], [cx - 15.4, cz + 12], [cx + 15.4, cz + 12]]) lampPost(x, z, Math.sign(cx - x), 0);
  }
  const wpicFloor = (mb, name, x, z, w, h = 0) => { const uv = U(name); mb.floorPic(x, .166, z, w, w / (uv.ratio || 2), h, uv, .8); };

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
    mb.mat = MT.chrome; for (let x = fx0; x <= fx1; x += 3) mb.cyl(x, .15, fz0, .05, 2.3, 4, pal.pole);
    mb.mat = 0; lawn(mb, fx0 + 1, fz0 + 1, fx1 - 1, fz1 - 1, 70);
    if (bi === 0) { // dirt jumps
      const o = { mat: MT.dirt, col: C('#8a6c48'), side: C('#6e5438') }, X = x0 + SW + 5, Z = (z0 + z1) / 2 - 6; ramp('kicker', X + 7, Z, PI / 2, 4.2, 4.6, 1.5, o); ramp('wedge', X + 21.5, Z, -PI / 2, 4.6, 6.0, 1.3, o); ramp('roller', X + 27, Z - 2, PI / 2, 5, 4.4, .55, o); ramp('roller', X + 32, Z - 2, PI / 2, 5, 4.4, .75, o); ramp('roller', X + 37, Z - 2, PI / 2, 5, 4.4, .55, o); ramp('kicker', X + 44, Z + 17, -PI / 2, 4, 4.4, 1.7, { ...o, sign: false }); ramp('wedge', X + 27, Z + 17, PI / 2, 4.6, 6.4, 1.4, o); places.dirt = { x: X + 4, z: Z, name: 'Dirt jumps' }; }
    if (plug) {
      const px = (x0 + x1) / 2 + 6, pz = z1 - SW - 12;
      car(px, pz, Math.PI / 2, 'sedan', '#151619');
      mat(mb, MT.paint, () => mb.box(px - 2.50, 1.28, pz, .06, .95, 1.4, C('#151619'))); glows.push([px - 3.6, pz, 6, .7, .55, .3]); prop('crate', px + .5, .15, pz + 2.6, .3); prop('tires', px - 1, .15, pz - 2.4);
      places.plug = { x: px - 3.9, z: pz + .5, h: -Math.PI / 2 };
    } else {
      car(x0 + 22, z0 + 26, .7, 'sedan', '#6a4a2a');
      hangouts.push({ x: (x0 + x1) / 2 - 6, z: z1 - SW - 6, crew: bj <= 3 ? 'north' : 'south', kind: 'lot' });
    }
    for (let i = 0; i < 5; i++) prop('tires', x0 + w * .6 + R() * 6, .15, z0 + h * .6 + R() * 6, i);
    prop('pallet', x0 + w * .45, .15, z0 + h * .7, .3); prop('pallet', x0 + w * .45 + .2, .28, z0 + h * .7, .6); prop('bags', x0 + w * .3, .15, z1 - SW - 2, 1); prop('boxes', x0 + w * .3 + 1.4, .15, z1 - SW - 2.2, 2);
  }

  /* ---------- police station ---------- */
  function policeBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), cx = (x0 + x1) / 2, bz0 = z0 + SW + 2, bz1 = bz0 + 14;
    mat(mb, MT.asphalt, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, pal.pave)); pave(x0 + SW, bz1, x1 - SW, z1 - SW);
    const pm = (bz0 + bz1) / 2; bldg(mb, cx, pm, 38, 14, 10.4, MT.concrete, C('#d2cec4'), { cap: C('#2a3a5a'), bands: [6.6] }); mat(mb, MT.brick, () => mb.walls(cx, .15, pm, 38.12, 1.3, 14.12, C('#8a6a56')));
    windows([cx, bz0, PI], 38, 1.6, 3, 3.8, 'offwin'); for (const q of [-1, 1]) windows([cx + q * 19, pm, q * PI / 2], 14, 1.6, 3, 4.2, 'offwin'); windows([cx, bz1, 0], 38, 7.8, 1, 3.8, 'offwin');
    solid(cx - 19, bz0, cx + 19, bz1, 10, 'building');
    for (let fl = 0; fl < 2; fl++) for (let x = cx - 16; x <= cx + 16; x += 3.6) if (Math.abs(x - cx) > 3) prop(R() < .5 ? 'awinL' : 'awin', x, 1.6 + fl * 3, bz1, 0);
    mb.pane(cx, .20, bz1 + .06, 4, 3, 0, [0, .05, 4, 3.05], 2.3, 0, MT.room); mat(mb, MT.paint, () => { const w = [cx, bz1, 0], b = C('#2a3a5a'); for (const u of [-2, -.7, .7, 2]) wbox(mb, w, u, .15, .10, 3.1, .14, C('#1d1f23')); wbox(mb, w, 0, 3.3, 6.4, .24, 2.2, b); for (const u of [-3, 3]) wbox(mb, w, u, .15, .22, 3.2, .22, b, 0, 1.85); wbox(mb, w, 0, 4.0, 9.4, 1.3, .16, b); });
    wpic(mb, 'policeW', [cx, bz1, 0], 0, 4.12, 4.6, .20, 1, .8); mat(mb, MT.neon, () => { for (const u of [-4.4, 4.4]) mb.sphere(cx + u, 3.0, bz1 + .35, .20, .24, .20, C('#3a7aff'), 12, 8, .8); }); glows.push([cx, bz1 + 3, 11, .35, .50, .95]);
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
    const hm = (bz0 + bz1) / 2; bldg(mb, cx, hm, 48, 17, 20.6, MT.concrete, C('#ece9e2'), { cap: C('#4a6a86') }); solid(cx - 24, bz0, cx + 24, bz1, 21, 'building');
    for (let fl = 0; fl < 5; fl++) { const y = 1.3 + fl * 3.9, sk = fl === 0; for (const [wx, wz, ry, len] of [[cx, bz1, 0, 46], [cx, bz0, PI, 46], [cx - 24, hm, -PI / 2, 15], [cx + 24, hm, PI / 2, 15]]) { if (sk && ry === 0) continue; const [px, pz] = on(wx, wz, ry, 0, .04); mb.pane(px, y, pz, len, 2.1, ry, [0, fl * 2.9, len, fl * 2.9 + 2.1], 2 + fl * .13, 0, MT.room); mat(mb, MT.paint, () => { const w = [wx, wz, ry]; for (let u = -len / 2; u <= len / 2 + .01; u += len / Math.round(len / 3.6)) wbox(mb, w, u, y - .05, .12, 2.2, .12, C('#8a98a4')); wbox(mb, w, 0, y - .14, len + .2, .12, .18, C('#8a98a4')); wbox(mb, w, 0, y + 2.1, len + .2, .12, .18, C('#8a98a4')); }); } }
    mat(mb, MT.neon, () => { mb.box(cx - 14, 15.4, bz1 + .22, 1.2, 4, .2, C('#ff2a2a'), .8); mb.box(cx - 14, 16.8, bz1 + .22, 4, 1.2, .2, C('#ff2a2a'), .8); }); mat(mb, MT.concrete, () => mb.cyl(cx + 12, 20.4, hm, 5.5, .22, 28, C('#6a6e74'))); mb.box(cx + 12, 20.63, hm, .7, .02, 4, pal.white); for (const q of [-1.3, 1.3]) mb.box(cx + 12 + q, 20.63, hm, .7, .02, 4, pal.white);
    { const w = [cx, bz1, 0]; mb.pane(cx - 8, .35, bz1 + .05, 22, 2.5, 0, [0, .1, 22, 2.6], 2.7, 0, MT.room); mat(mb, MT.paint, () => { for (let u = -19; u <= 3; u += 2.2) wbox(mb, w, u, .15, .10, 2.8, .14, C('#8a98a4')); wbox(mb, w, -8, 2.85, 22.4, .16, .2, C('#8a98a4')); }); }
    mat(mb, MT.paint, () => { mb.box(cx + 10, 3.6, bz1 + 2.6, 12, .42, 5.2, C('#e0e0de'), 0, 0, true); for (const px of [-5.5, 5.5]) { mb.cyl(cx + 10 + px, .15, bz1 + 4.8, .16, 3.5, 12, C('#d8d8d8')); solidC(cx + 10 + px, bz1 + 4.8, .3, .3, 3.5, 'pole'); } }); mb.pane(cx + 10, 4.05, bz1 + 5.14, 6.4, 1.01, 0, U('hosp'), 1, .95);
    mb.pane(cx + 10, .20, bz1 + .06, 5, 3, 0, [0, .05, 5, 3.05], 2.4, 0, MT.room); mat(mb, MT.paint, () => { for (const u of [7.5, 10, 12.5]) mb.box(cx + u, .15, bz1 + .08, .1, 3.1, .14, C('#1d1f23')); }); mat(mb, MT.neon, () => mb.box(cx + 10, 3.57, bz1 + 2.6, 8, .03, 1.2, C('#f4f8ff'), .9, 0, true)); glows.push([cx + 10, bz1 + 3.4, 13, .95, .98, 1.05], [cx - 8, bz1 + 3, 10, .5, .55, .62]); for (const u of [-18, -13, -3]) put('planter', cx + u, bz1 + 1.4, 0, 1.5, .7, .6);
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
    bldg(mb, (a + c) / 2, b + 4.5, c - a, 9, 6.8, MT.stucco, wall, { cap: C('#3a9a9a') }); bldg(mb, a + 4.5, b + 18, 9, 18, 6.8, MT.stucco, wall, { cap: C('#3a9a9a') }); backWall(mb, (a + c) / 2, b, c - a, PI, 6.8); backWall(mb, a, b + 13.5, 27, -PI / 2, 6.8, { doors: false }); windows([a + 4.5, b + 27, 0], 9, 1.0, 2, 3.4);
    solid(a, b, c, b + 9, 7, 'building'); solid(a, b + 9, a + 9, b + 27, 7, 'building');
    mat(mb, MT.concrete, () => mb.box((a + c) / 2 + 4.5, 3.2, b + 10, c - a - 9, .2, 2, C('#a8a090'), 0, 0, true)); mat(mb, MT.paint, () => { const rc = C('#3a9a9a'); for (let x = a + 9; x <= c - .1; x += .42) mb.bar([x, 3.4, b + 11], [x, 4.4, b + 11], .025, .025, rc); mb.bar([a + 9, 4.4, b + 11], [c, 4.4, b + 11], .06, .06, rc); for (let x = a + 10; x <= c; x += 6.3) mb.box(x, .15, b + 10.9, .14, 6.2, .14, rc); mb.box((a + c) / 2 + 4.5, 6.35, b + 10, c - a - 9, .16, 2.3, rc, 0, 0, true); });
    mat(mb, MT.neon, () => { for (let x = a + 11; x < c - 1; x += 3.6) for (const y of [2.95, 6.15]) mb.box(x + .7, y, b + 9.2, .14, .20, .12, C('#ffcf90'), .8); mb.walls((a + c) / 2, 6.62, b + 4.5, c - a + .3, .05, 9.3, C('#ff5ac0'), .9); }); for (let x = a + 14; x < c; x += 9) glows.push([x, b + 11, 7, .60, .38, .34]); wprop('vend', [c - 1, b + 9, 0], 0, .15, .5);
    for (let fl = 0; fl < 2; fl++) for (let x = a + 11; x < c - 1; x += 3.6) { mat(mb, MT.paint, () => { mb.box(x, .15 + fl * 3.2, b + 9.03, 1.16, 2.2, .06, C('#e8e4da')); mb.box(x, .15 + fl * 3.2, b + 9.07, 1, 2.1, .08, C('#c85a3a')); mb.box(x + .36, 1.15 + fl * 3.2, b + 9.13, .05, .05, .05, C('#d8c070')); }); prop(R() < .55 ? 'awinL' : 'awin', x + 1.5, 1.0 + fl * 3.2, b + 9, 0); }
    for (let x = a + 11; x < c; x += 3.2) mb.flat(x, b + 14, x + .12, b + 19, .16, pal.line);
    for (let x = a + 12; x < c - 1; x += 3.2) if (R() < .5) randCar(x + 1.6, b + 16.5, Math.PI);
    const sx = c - 2, sz = z1 - SW - 3;
    mat(mb, MT.paint, () => { mb.cyl(sx, .15, sz, .15, 5.6, 10, pal.pole); mb.box(sx, 5.5, sz, 4.4, 2.95, .36, C('#1a1024'), 0, 0, true); }); for (const q of [0, PI]) mb.pane(sx, 5.62, sz + (q ? -.19 : .19), 4.1, 2.7, q, U('motel'), 1, 1.1); mat(mb, MT.neon, () => { mb.walls(sx, 5.42, sz, 4.5, .07, .44, C('#3ae0ff'), 1); mb.walls(sx, 8.46, sz, 4.5, .07, .44, C('#ff3aa8'), 1); }); glows.push([sx, sz, 12, .85, .22, .62]); solidC(sx, sz, .3, .3, 6, 'pole');
    
    hangouts.push({ x: (a + c) / 2 + 6, z: b + 23, crew: 'north', kind: 'motel' });
  }
  /* ---------- church ---------- */
  function churchBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), cx = (x0 + x1) / 2, cz = z0 + SW + 20;
    mat(mb, MT.grass, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .15, pal.grass));
    mat(mb, MT.asphalt, () => mb.flat(x0 + SW, cz + 18, x1 - SW, z1 - SW, .156, pal.pave)); pave(x0 + SW, cz + 18, x1 - SW, z1 - SW);
    const wall = C('#e4dccb');
    mat(mb, MT.siding, () => mb.walls(cx, .15, cz, 14, 7, 26, wall)); mat(mb, MT.concrete, () => mb.walls(cx, .15, cz, 14.1, .7, 26.1, C('#8a867c'))); lawn(mb, x0 + 6, z0 + 6, x1 - 6, cz + 15, 60);
    mat(mb, MT.shingle, () => mb.gable(cx, 7.15, cz, 15.2, 6, 27, C('#3a3434'), Math.PI / 2));
    mat(mb, MT.siding, () => mb.walls(cx, .15, cz + 14, 4.5, 15, 4.5, wall)); mat(mb, MT.wood, () => { mb.box(cx, 14.9, cz + 14, 5.0, .3, 5.0, C('#f2efe6')); mb.box(cx, 9.4, cz + 14, 4.8, .22, 4.8, C('#f2efe6')); for (const q of [0, PI / 2, PI, -PI / 2]) { const w = [cx + Math.sin(q) * 2.25, cz + 14 + Math.cos(q) * 2.25, q]; wbox(mb, w, 0, 10.6, 1.4, 3.0, .08, C('#2a2c30')); for (let k = 0; k < 9; k++) wbox(mb, w, 0, 10.7 + k * .32, 1.3, .08, .16, C('#d8d4c8')); } });
    mat(mb, MT.shingle, () => mb.xform(G.M4.T(cx, 15.15, cz + 14), () => mb.lathe([[3.4, 0], [.05, 6.5]], C('#3a3434'), 4)));
    mat(mb, MT.chrome, () => { mb.box(cx, 21.6, cz + 14, .12, 1.6, .12, C('#d8c070')); mb.box(cx, 22.5, cz + 14, .8, .12, .12, C('#d8c070')); });
    solid(cx - 7, cz - 13, cx + 7, cz + 13, 8, 'building'); solid(cx - 2.25, cz + 11.75, cx + 2.25, cz + 16.25, 15, 'building');
    const glassCols = ['#c83a3a', '#3a6ac8', '#c8a03a', '#3ac86a'];
    for (const sxx of [-1, 1]) for (let z = cz - 10; z <= cz + 8; z += 4.5) { const gc = C(G.pick(R, glassCols)), w = [cx + sxx * 7, z, sxx * PI / 2]; mat(mb, MT.neon, () => { for (let a = 0; a < 3; a++) for (let b2 = 0; b2 < 7; b2++) wbox(mb, w, -.42 + a * .42, 2.0 + b2 * .5, .37, .45, .05, (a + b2) % 3 === 0 ? C('#e8c04a') : (a * 2 + b2) % 4 === 0 ? C('#3a6ac8') : gc, .30); }); mat(mb, MT.concrete, () => { wbox(mb, w, 0, 1.8, 1.6, .16, .16, C('#d8d4c8')); wbox(mb, w, 0, 5.5, 1.6, .18, .16, C('#d8d4c8')); for (const u of [-.72, .72]) wbox(mb, w, u, 1.9, .14, 3.7, .13, C('#d8d4c8')); }); }
    mat(mb, MT.wood, () => { mb.box(cx, .15, cz + 16.28, 2.6, 3.3, .10, C('#f2efe6')); for (const u of [-.56, .56]) mb.box(cx + u, .15, cz + 16.36, 1.06, 2.9, .10, C('#7a3a24')); }); mat(mb, MT.concrete, () => { for (let k = 0; k < 4; k++) mb.box(cx, .15, cz + 17.6 + k * .32 - .5, 4 + k * .3, .56 - k * .14, .34, C('#a8a49a')); }); rail(cx - 2.6, cz + 16.8, cx - 2.6, cz + 20.4, .95, .45); rail(cx + 2.6, cz + 16.8, cx + 2.6, cz + 20.4, .95, .45); glows.push([cx, cz + 19, 9, .55, .42, .26]);
    mat(mb, MT.brick, () => mb.box(cx - 10, .15, z1 - SW - 1.5, 3.9, 1.65, .4, C('#a87a62'))); mb.pane(cx - 10, .5, z1 - SW - 1.29, 3.4, .99, 0, U('church'), 1, .25);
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
    mat(mb, MT.metal, () => mb.walls((a + c) / 2, .15, (b + d) / 2, c - a, 9, d - b, metal.map(v => v * 1.2))); mat(mb, MT.block, () => mb.walls((a + c) / 2, .15, (b + d) / 2, c - a + .12, 2.2, d - b + .12, C('#a8a49a')));
    { const mx = (a + c) / 2, mz = (b + d) / 2; for (const [wx, wz, ry, len] of [[mx, b, PI, c - a], [a, mz, -PI / 2, d - b], [c, mz, PI / 2, d - b], [mx, d, 0, c - a]]) { const w = [wx, wz, ry], n = Math.max(2, Math.floor(len / 4.2)); for (let k = 0; k < n; k++) { const [px, pz] = on(wx, wz, ry, -len / 2 + len / n * (k + .5), .05); mb.pane(px, 6.6, pz, 2.4, 1.3, ry, [k * 3.6, 0, k * 3.6 + 2.4, 1.3], 2.2 + k * .07, 0, MT.room); } mat(mb, MT.paint, () => { for (let k = 0; k <= n; k++) wbox(mb, w, -len / 2 + len / n * k, .3, .22, 8.8, .14, metal.map(v => v * .7)); }); if (ry !== 0) backWall(mb, wx, wz, len, ry, 5.6, { tagP: .62, doors: ry === PI }); } }
    mat(mb, MT.metal, () => mb.gable((a + c) / 2, 9.15, (b + d) / 2, c - a + .4, 1.6, d - b + .6, metal.map(v => v * .95))); for (let k = 0; k < 3; k++) prop('vent', a + (c - a) * (.2 + k * .3), 10.3, (b + d) / 2 + 1, 0, 1.3);
    solid(a, b, c, d, 10, 'building');
    mat(mb, MT.concrete, () => mb.box((a + c) / 2, .15, d + 1.5, c - a - 4, 1.2, 3, C('#7a7a7a')));
    for (let x = a + 4; x < c - 3; x += 7) { mat(mb, MT.paint, () => { mb.box(x, 1.3, d + .05, 4.4, 4.3, .08, C('#2a2c30')); for (let q = 0; q < 8; q++) mb.box(x, 1.36 + q * .5, d + .10, 4, .47, .06, C('#c8c4b8')); for (const u of [-1.4, 1.4]) mb.box(x + u, 1.35, d + .4, .3, .7, .5, C('#16171a')); }); { const uv = U('hazard'); mb.pane(x, .95, d + 3.02, 4, .3, 0, uv); } mat(mb, MT.neon, () => mb.box(x, 5.8, d + .3, .5, .16, .34, pal.lamp, .9)); glows.push([x, d + 4, 8, .55, .42, .25]); }
    const cc = ['#8a2a1a', '#1a4a7a', '#2a6a3a', '#c8a020', '#5a5a5a'];
    for (let k = 0; k < 4; k++) { const x = a + 2 + k * 7, z = z1 - SW - 8; const box = (y, col) => { mat(mb, MT.metal, () => mb.box(x, y, z, 2.44, 2.6, 6.1, col.map(v => v * 1.5))); mat(mb, MT.paint, () => { for (const q of [-1, 1]) for (const e of [-1, 1]) mb.box(x + q * 1.2, y, z + e * 3.03, .12, 2.6, .12, col.map(v => v * .6)); for (const u of [-.75, -.3, .3, .75]) mb.box(x + u, y + .1, z + 3.08, .05, 2.4, .05, C('#c8c8c4')); }); }; box(.15, C(G.pick(R, cc))); solidC(x, z, 2.44, 6.1, 2.8, 'container');
      if (R() < .5) box(2.75, C(G.pick(R, cc))); }
    for (let k = 0; k < 9; k++) prop(k % 4 === 3 ? 'crate' : 'pallet', c - 7 + (k % 3) * 1.5, .15 + (k % 4 === 3 ? 0 : Math.floor(k / 3) * .135), z1 - SW - 10 - (k % 4 === 3 ? 2 : 0), R2() * .2); prop('dumpster', a - 1.6 + 6, .15, d + 5.5, 0, 1, C('#8a5a3a'));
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
    bldg(mb, a + 13, b + 7, 26, 14, 5.8, MT.block, C('#c8c0ae'), { cap: C('#c8a030') }); solid(a, b, a + 26, b + 14, 6, 'building'); backWall(mb, a + 13, b, 26, PI, 5.8, { tagP: .7 }); for (const q of [-1, 1]) backWall(mb, a + 13 + q * 13, b + 7, 14, q * PI / 2, 5.8, { doors: false });
    for (let k = 0; k < 3; k++) { const x = a + 4.5 + k * 8.5, w = [x, b + 14, 0]; if (k === 1) { mb.pane(x, .16, b + 14.04, 5, 3.6, 0, [0, .05, 5, 3.0], 2.9, 0, MT.room); } mat(mb, MT.paint, () => { for (const u of [-2.6, 2.6]) wbox(mb, w, u, .15, .2, 3.9, .12, C('#2a2c30')); wbox(mb, w, 0, 3.75, 5.4, .22, .14, C('#2a2c30')); if (k !== 1) for (let q = 0; q < 7; q++) wbox(mb, w, 0, .17 + q * .51, 5, .48, .08, C('#d0ccc0')); }); }
    mb.pane(a + 13, 4.45, b + 14.13, 10, 1.18, 0, U('garage'), 1, .55); glows.push([a + 13, b + 17, 10, .8, .62, .34]); prop('tires', a + 9.2, .15, b + 15, 0); prop('tires', a + 9.9, .15, b + 15.2, 1); prop('power', a + 17.2, .15, b + 14.5, 0);
    places.shops.push({x:a+13,z:b+16.5,name:'Eastside Garage',type:'garage'});
    
    for (let k = 0; k < 9; k++) { const x = x0 + SW + 6 + (k % 5) * 10, z = b + 22 + Math.floor(k / 5) * 9;
      car(x + R() * 2, z + R() * 2, R() * 6.28, G.pick(R, CAR_TYPES), G.pick(R, ['#5a4a3a', '#6a6a60', '#7a3a2a', '#3a4a5a', '#8a8a7a'])); }
    for (let k = 0; k < 8; k++) { const x = x1 - SW - 4 - (k % 2) * 1.6, z = b + 2 + Math.floor(k / 2) * 1.8; prop('tires', x, .15, z, k); prop('tires', x, .70, z, k + 1); solidC(x, z, .7, .7, 1, 'tires'); }
    mb.mat = MT.chain;
    const fz1 = z1 - SW - .6; mb.box((x0 + x1) / 2 - 8, .15, fz1, x1 - x0 - 2 * SW - 16, 2.2, .06, pal.chain); solid(x0 + SW, fz1 - .05, x1 - SW - 16, fz1 + .05, 2.2, 'fence');
    mb.mat = 0;
    lampPost(x1 - 10, z1 - 8, -1, 0);
  }
  /* ---------- fast food with a drive-thru ---------- */
  function fastFoodBlock(bi, bj, x0, z0, x1, z1) {
    const mb = ch(x0 + 1, z0 + 1), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    mat(mb, MT.asphalt, () => mb.flat(x0 + SW, z0 + SW, x1 - SW, z1 - SW, .155, pal.pave)); pave(x0 + SW, z0 + SW, x1 - SW, z1 - SW);
    bldg(mb, cx, cz, 16, 12, 4.9, MT.stucco, C('#ead9b6'), { cap: C('#c8241a') }); mat(mb, MT.paint, () => mb.walls(cx, 4.35, cz, 16.2, .55, 12.2, C('#c8241a'))); mat(mb, MT.neon, () => mb.walls(cx, 4.28, cz, 16.24, .05, 12.24, C('#ffcf5a'), .9)); mat(mb, MT.tile, () => mb.walls(cx, .15, cz, 16.08, 1.0, 12.08, C('#9a4a3a'))); backWall(mb, cx, cz - 6, 16, PI, 4.2, { tags: false }); mb.pane(cx - 8.05, .9, cz, 8, 1.9, -PI / 2, [0, .5, 8, 2.4], 3.31, 0, MT.room);
    { // Volt Cycles, the scooter dealer, shares the block
      const vx = cx + 21.2, vz = z0 + SW + 8.5, f = vz + 6.5; bldg(mb, vx, vz, 14, 13, 6.0, MT.stucco, C('#3a3d46'), { cap: C('#cbff52') }); solid(vx - 7, vz - 6.5, vx + 7, vz + 6.5, 6, 'building'); backWall(mb, vx, vz - 6.5, 14, PI, 5.6); for (const q of [-1, 1]) wpic(mb, q < 0 ? 'bb:volt' : 'g:ride', [vx + q * 7, vz, q * PI / 2], 0, 1.0, q < 0 ? 7.4 : 4.6); storefront(mb, vx, f, 14, 1, 'Volt Cycles', '#cbff52', false); places.dealer = { x: vx, z: f + 2.6, name: 'Volt Cycles', type: 'dealer' }; places.display = [['blink', -4.4], ['gator', -2.6], ['raven', 1.6], ['phantom', 3.4]].map(([kind, u]) => ({ kind, x: vx + u, z: f + 1.35, h: -.55 })); solid(vx - 5, f + .7, vx - 2, f + 1.9, 1, 'rack'); solid(vx + 1, f + .7, vx + 4, f + 1.9, 1, 'rack'); }
    solid(cx - 8, cz - 6, cx + 8, cz + 6, 5, 'building');
    storefront(mb, cx, cz + 6, 14, 1, 'Krown Burger', '#ffb31a');
    { const w = [cx + 8, cz - 2, PI / 2]; mb.pane(cx + 8.05, 1.0, cz - 2, 1.6, 1.3, PI / 2, [0, .6, 1.6, 1.9], 3.44, 0, MT.room); mat(mb, MT.paint, () => { wbox(mb, w, 0, .9, 1.9, .1, .3, C('#c8241a')); wbox(mb, w, 0, 2.3, 2.6, .14, 1.0, C('#c8241a')); }); wpic(mb, 'menu', [cx + 13.2, cz + 8, -PI / 2], 0, .9, 1.9, .06, 1, .6); mat(mb, MT.paint, () => mb.box(cx + 13.25, .15, cz + 8, .1, 2.2, 2.1, C('#2a2c30'))); solidC(cx + 13.25, cz + 8, .2, 2.1, 2, 'sign'); }
    for (let z = z0 + SW + 2; z < z1 - SW - 2; z += 3) mb.flat(cx + 10.5, z, cx + 10.62, z + 1.5, .16, pal.line);
    { const px = x0 + SW + 3, pz = z1 - SW - 3; mat(mb, MT.paint, () => { mb.cyl(px, .15, pz, .2, 9, 12, pal.pole); mb.box(px, 8.0, pz, 5.3, 2.7, .4, C('#1d1f23'), 0, 0, true); }); for (const q of [0, PI]) mb.pane(px, 8.1, pz + (q ? -.21 : .21), 5.1, 2.4, q, U('bb:krown'), 1, .85); }
    solidC(x0 + SW + 3, z1 - SW - 3, .4, .4, 9, 'pole'); lamps.push([x0 + SW + 3, 8, z1 - SW - 3]);
    for (let x = x0 + SW + 6; x < cx - 9; x += 3) { mb.flat(x, z0 + SW + 2, x + .12, z0 + SW + 7, .16, pal.line); if (R() < .45) randCar(x + 1.5, z0 + SW + 4.5, Math.PI); }
  }

  /* ---------- boundary: tree line, wall, water tower and distant skyline ---------- */
  function border() {
    const ox = XW[0] + SW, ex = WX + XW[NX] + SW, oz = ZW[0] + SW, ez = WZ + ZW[NZ] + SW;
    for (let t = -ox; t < ex; t += 7) for (const z of [-oz - 3, ez + 3]) prop(R() < .6 ? 'pine' : 'oak', t + (R() - .5) * 3, 0, z + (R() - .5) * 2, R() * 6.28, 1.1 + R() * .5);
    for (let t = -oz; t < ez; t += 7) for (const x of [-ox - 3, ex + 3]) prop(R() < .6 ? 'pine' : 'oak', x + (R() - .5) * 2, 0, t + (R() - .5) * 3, R() * 6.28, 1.1 + R() * .5);
    for (const [a, b, c, d] of [[-ox, -oz, ex, -ZW[0]], [-ox, WZ + ZW[NZ], ex, ez], [-ox, -ZW[0], -XW[0], WZ + ZW[NZ]], [WX + XW[NX], -ZW[0], ex, WZ + ZW[NZ]]]) {
      const mb = ch((a + c) / 2, (b + d) / 2); mat(mb, MT.walk, () => mb.box((a + c) / 2, 0, (b + d) / 2, c - a, .15, d - b, pal.walk));
    }
    solid(-ox - 3, -oz - 3, ex + 3, -oz, 6, 'wall'); solid(-ox - 3, ez, ex + 3, ez + 3, 6, 'wall');
    solid(-ox - 3, -oz, -ox, ez, 6, 'wall'); solid(ex, -oz, ex + 3, ez, 6, 'wall');
    // a painted block wall runs around the edge of the neighborhood
    const side = (cx, cz, ry, len) => { const n = Math.round(len / 14), st = len / n; for (let k = 0; k < n; k++) { const u = -len / 2 + st * (k + .5), [x, z] = on(cx, cz, ry, u, -.15), mb = ch(x, z), v = Math.abs(Math.sin(ry)) > .5; mat(mb, MT.block, () => mb.box(x, 0, z, v ? .3 : st, 2.3, v ? st : .3, C('#a8a298'))); mat(mb, MT.concrete, () => mb.box(x, 2.3, z, v ? .42 : st, .1, v ? st : .42, C('#8a867c'))); if (R2() < .34) { const [px, pz] = on(cx, cz, ry, u, .03); const uv = U(R2() < .22 ? 'g:mural' : TAGS[tagN++ % TAGS.length]); mb.pane(px, .3, pz, uv.ratio > 2 ? 4.0 : 2.5, 1.86, ry, uv); } } };
    side(WX / 2, -oz, 0, ex + ox); side(WX / 2, ez, PI, ex + ox); side(-ox, WZ / 2, PI / 2, ez + oz); side(ex, WZ / 2, -PI / 2, ez + oz);
    // downtown in the distance: glass towers whose floors light up at night
    for (let i = 0; i < 64; i++) {
      const a = i / 64 * PI * 2 + R2() * .05, d = Math.max(WX, WZ) * .55 + 70 + R2() * 90, x = WX / 2 + Math.cos(a) * d * 1.05, z = WZ / 2 + Math.sin(a) * d, mb = ch(x, z), w = 13 + R2() * 16, dd = 13 + R2() * 14, h = 16 + R2() * R2() * 74, c = C(G.pick(R2, ['#5a6270', '#70706e', '#4a525e', '#7a746a', '#5e6672'])), sd = Math.floor(R2() * 40) * 3.6;
      mat(mb, MT.concrete, () => { mb.box(x, 0, z, w, h, dd, c); for (const q of [-1, 1]) for (const e of [-1, 1]) mb.box(x + q * w / 2, 0, z + e * dd / 2, 1.2, h + 1, 1.2, c.map(v => v * 1.2)); mb.box(x, h, z, w * .5, 3, dd * .5, c.map(v => v * .8)); });
      for (const [ry, len, o] of [[0, w, dd / 2], [PI, w, dd / 2], [PI / 2, dd, w / 2], [-PI / 2, dd, w / 2]]) { const [px, pz] = on(x, z, ry, 0, o + .08); mb.pane(px, 3, pz, len - 2.4, h - 5, ry, [sd, 0, sd + len - 2.4, h - 5], 2 + (i % 9) * .1, 0, MT.room); }
      if (h > 48) mat(mb, MT.neon, () => mb.box(x, h + 9, z, .5, .5, .5, C('#ff3a2a'), 1)), mat(mb, MT.paint, () => mb.box(x, h + 3, z, .3, 6, .3, c));
    }
    const tx = WX + 110, tz = -40, mb = ch(tx, tz);
    mat(mb, MT.paint, () => { for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) mb.bar([tx + dx * 1.3, 0, tz + dz * 1.3], [tx + dx, 24, tz + dz], .6, .6, C('#9aa2aa')); mb.xform(G.M4.T(tx, 23, tz), () => mb.lathe([[1, -3], [5, -1], [8, 2], [8.2, 6], [6, 9], [.5, 11]], C('#b8c4cc'), 20)); mb.xform(G.M4.T(tx, 23, tz), () => mb.lathe([[8.26, 3], [8.26, 4.4]], C('#2a5a8a'), 20)); mb.cyl(tx, 0, tz, .8, 22, 10, C('#9aa2aa')); });
  }
  /* every fixed light, for the light map: [x, z, radius, red, green, blue] */
  const lightList = () => [...lamps.map(l => [l[0], l[2], 16, 1.02, .66, .34]), ...glows];

  let ground;
  /* the last pass: palms and trees along the sidewalks, and worn crossings */
  function dress() {
    const clear = (x, z, r) => !lamps.some(l => Math.abs(l[0] - x) < 2.4 && Math.abs(l[2] - z) < 2.4) && ![...query(x, z, r)].some(b => x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r);
    for (const b of blocks) {
      const home = b.t === 'H' || b.t === 'h', k0 = blockIdx(xs, (b.x0 + b.x1) / 2) + ',' + blockIdx(zs, (b.z0 + b.z1) / 2), drive = (x, z) => home && (paved[k0] || []).some(p => x > p[0] - 1.2 && x < p[2] + 1.2 && z > p[1] - .5 && z < p[3] + .5);
      for (const [ax, az, bx, bz, ix, iz, hw] of [[b.x0, b.z0, b.x1, b.z0, 0, 1, ZW[b.bj]], [b.x0, b.z1, b.x1, b.z1, 0, -1, ZW[b.bj + 1]], [b.x0, b.z0, b.x0, b.z1, 1, 0, XW[b.bi]], [b.x1, b.z0, b.x1, b.z1, -1, 0, XW[b.bi + 1]]]) {
        const L = Math.hypot(bx - ax, bz - az), big = hw > 7, st = big ? 13.5 : 11.5; for (let t = 8 + R2() * 4; t < L - 7; t += st * (.8 + R2() * .5)) {
          if (R2() > (big ? .82 : home ? .50 : .42)) continue; const x = G.lerp(ax, bx, t / L) + ix * .98, z = G.lerp(az, bz, t / L) + iz * .98; if (!clear(x, z, 1.15) || drive(x + ix * 4, z + iz * 4)) continue;
          const mb = ch(x, z); mat(mb, MT.dirt, () => mb.flat(x - .6, z - .6, x + .6, z + .6, .164, pal.dirt)); mat(mb, MT.concrete, () => { for (const [dx, dz, w, d] of [[0, -.64, 1.4, .1], [0, .64, 1.4, .1], [-.64, 0, .1, 1.2], [.64, 0, .1, 1.2]]) mb.box(x + dx, .15, z + dz, w, .045, d, pal.curb); });
          if (big ? R2() < .8 : R2() < .22) palmAt(x, z, .15, big ? 1 : .86); else { prop(G.pick(R2, ['oak', 'maple', 'oak', 'autumn']), x, .15, z, R2() * 6.28, .72 + R2() * .28, G.jit(R2, [1, 1, 1], .25)); solidC(x, z, .5, .5, 4, 'tree'); dec('shade', x, z, 1.5, 1.5, 0, .9, 0, .176); if (R2() < .6) dec('leaves', x + (R2() - .5) * 1.4, z + (R2() - .5) * 1.4, 2 + R2() * 1.4, 1.8 + R2(), R2() * 6, .9, 0, ONL); }
        }
      }
    }
    for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) { const x = xs[i], z = zs[j], a = XW[i], b = ZW[j], P = () => [x + (R2() - .5) * a * 1.7, z + (R2() - .5) * b * 1.7]; for (let k = 0; k < 4 + (a + b) / 5; k++) { const [px, pz] = P(), r = R2(); if (r < .3) dec('stain0', px, pz, 3 + R2() * 4, 3 + R2() * 4, R2() * 6, .8); else if (r < .5) dec('tar' + (R2() < .5 ? 0 : 1), px, pz, 5 + R2() * 6, 1.2, R2() * 6, .9, .9); else if (r < .68) dec('crack' + (R2() < .5 ? 0 : 1), px, pz, 5 + R2() * 6, 1.8, R2() * 6, .9); else if (r < .86) { const h = R2() * 6.28, L = 4 + R2() * 6; for (const w of [-.74, .74]) dec('skid', px + Math.cos(h) * 0 + Math.sin(h) * w, pz + Math.cos(h) * w, L, .25, h, .85); } else dec('patch', px, pz, 2 + R2() * 4, 1.6 + R2() * 2.4, R2() < .5 ? 0 : PI / 2, .9, .15); } }
  }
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
      if (!'HhPRL'.includes(t)) lotWear(x0 + SW, z0 + SW, x1 - SW, z1 - SW); if (t === 'H' || t === 'h') lotWear(x0 + SW, (z0 + z1) / 2 - 2.6, x1 - SW, (z0 + z1) / 2 + 2.6, 1.6);
    }
    dress(); border();
    const g = new G.MB(); g.mat = MT.grass; g.flat(-500, -500, WX + 500, WZ + 500, -.01, pal.grass);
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
  /* height of whatever is under a point, ramps included */
  const groundAt = (x, z) => heightOf(surface(x, z)) + rampHeight(x, z);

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

  return { ramps, rails, stunts, glows, vents, spots, rampHeight, groundAt, lightList, SIGNS, STREETS: [...NSN, ...EWN], build, chunks: () => chunks, ground: () => ground, xs, zs, XW, ZW, NX, NZ, WX, WZ, SW, query, raycast, cols, surface, heightOf,
    lamps, potholes, chargers, restaurants, houses, loops, parked, dogs, blocks, signals, hangouts, places,
    get home() { return home; }, node, neighbors, edgeHW, crossHW, nodeHW, nearestNode, streetAt, signalFor, signalState, EWN, NSN, LAYOUT };
})();
