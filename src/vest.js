/* vest: body armor you can see. Each one is cut out of the shirt's own surface, pushed out until it lies over the jacket, and keeps
   the shirt's bones, so it bends with whoever wears it. Straps, webbing and pouches are then put on top of that surface.
   What a vest costs and stops is in combat.js (VESTS); this is only how it looks. The same shapes hang in the gun store. */
G.VEST = (function () {
  const C = G.col, MT = G.MAT, sm = G.smooth, cl = G.clamp, SW = [0, 1, 2, 3, 4, 9, 10, 11, 12, 5, 6, 7, 8, 17, 18, 19, 20, 13, 14, 15, 16];
  /* th: how thick, low: where it ends, arm: how far in the arm holes go, neck: how wide and how deep the neck is cut (front, back) */
  const LOOKS = {
    light: { th: .009, low: 1.075, arm: .152, neck: [.106, .150, .074], c: '#1d2128', rim: '#0d0f12', side: '#353a42' },
    street: { th: .014, low: 1.050, arm: .162, neck: [.104, .124, .064], c: '#363b30', rim: '#1b1e17', side: '#2b2f26', web: '#454b3d' },
    plate: { th: .018, low: 1.030, arm: .166, neck: [.103, .112, .060], c: '#6e5f46', rim: '#372f22', side: '#584b37', web: '#7f6e53', plate: .016 }
  };
  const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /* a piece of clothing as plain lists: both halves, corners that lie on top of each other counted once */
  function cloth(d) {
    const nv = d.getUint16(0, true), ni = d.getUint32(2, true), V = [], I = [], at = new Map(), id = [];
    for (let s = 0; s < 2; s++) for (let i = 0; i < nv; i++) {
      const p = 6 + i * 22, sx = s ? -1 : 1, q = [d.getInt16(p, true) / 32767 * 2 * sx, d.getInt16(p + 2, true) / 32767 * 2, d.getInt16(p + 4, true) / 32767 * 2], k = q.map(v => Math.round(v * 2000)).join(), n = [d.getInt8(p + 6) * sx, d.getInt8(p + 7), d.getInt8(p + 8)];
      let j = at.get(k); if (j == null) { const w = new Map(); let w0 = 255; for (let e = 0; e < 4; e++) { const b = d.getUint8(p + 11 + e), v = e ? d.getUint8(p + 14 + e) : 0; if (e) { w0 -= v; if (v) w.set(s ? SW[b] : b, v); } } const b0 = d.getUint8(p + 11); w.set(s ? SW[b0] : b0, w0); at.set(k, j = V.length); let arm = 0; for (const [b, v] of w) if (b > 4 && b < 13) arm += v / 255; V.push({ p: q, n: [0, 0, 0], w, arm, ao: d.getUint8(p + 9), u: d.getInt16(p + 18, true) / 32767 * 4, v: d.getInt16(p + 20, true) / 32767 * 4, near: new Set() }); }
      const o = V[j]; for (let e = 0; e < 3; e++) o.n[e] += n[e]; id[s * nv + i] = j;
    }
    const q0 = 6 + nv * 22; for (let s = 0; s < 2; s++) for (let i = 0; i < ni; i += 3) { const a = id[s * nv + d.getUint16(q0 + i * 2, true)], b = id[s * nv + d.getUint16(q0 + i * 2 + 2, true)], c = id[s * nv + d.getUint16(q0 + i * 2 + 4, true)]; if (a === b || b === c || a === c) continue; I.push(s ? [a, c, b] : [a, b, c]); for (const [x, y] of [[a, b], [b, c], [c, a]]) { V[x].near.add(y); V[y].near.add(x); } }
    for (const o of V) o.n = nrm(o.n); return { V, I };
  }
  /* above zero: covered by the vest. p: a spot on the shirt, standing with the arms out */
  function inside(o, p) {
    const s = Math.abs(p[0]), y = p[1], fr = p[2] > -.02, nw = o.neck[0], nd = o.neck[fr ? 1 : 2], top = 1.515, low = y - o.low - .018 * sm(.09, .19, s);
    const hole = y > 1.20 ? G.lerp(.215, o.arm, sm(1.205, 1.335, y)) - s - (y > 1.40 ? (y - 1.40) * .12 : 0) : .215 - s, e = Math.hypot(s / nw, Math.max(0, top - y) / nd) - 1;
    return Math.min(low, hole, e * Math.min(nw, nd));
  }
  /* everything about one vest as triangles in the standing pose: P where, N which way, K colour, W bones, M material, U cloth pattern */
  function cut(shirt, jacket, o) {
    const { V, I } = shirt, J = jacket.V.filter(q => q.arm < .5 && q.p[1] > .96 && q.p[1] < 1.58);
    // how far out the jacket reaches at each spot, evened out so its folds do not show
    let off = V.map(q => { if (q.p[1] < .98 || q.arm > .6) return .018; let m = .008; for (const h of J) { const d = sub(h.p, q.p), t = dot(d, q.n); if (t > m && t < .06 && dot(d, d) - t * t < .0007) m = t; } return m + .006; }); const need = off.slice();
    for (let k = 0; k < 10; k++) off = off.map((v, i) => { const q = V[i]; let s = 0; for (const j of q.near) s += off[j]; return Math.max(v * .45 + s / (q.near.size || 1) * .55, k < 7 ? need[i] - .002 : 0); });
    const f = V.map(q => inside(o, q.p)), main = C(o.c), side = C(o.side), rim = C(o.rim), out = { P: [], N: [], K: [], W: [], M: [], U: [], I: [] };
    const push = (p, n, k, w, m, u, ao = 255) => { out.P.push(p); out.N.push(n); out.K.push(k); out.W.push(w); out.M.push(m); out.U.push(u); (out.A || (out.A = [])).push(ao); return out.P.length - 1; };
    // a hard plate in the front and the back pushes the cloth out
    const lift = p => o.plate ? o.plate * sm(.150, .118, Math.abs(p[0])) * sm(1.105, 1.140, p[1]) * sm(1.440, 1.395, p[1]) : 0, tone = p => Math.abs(p[0]) > .150 && p[1] < 1.235 ? side : main;
    const made = new Map(), corner = i => { let k = made.get(i); if (k == null) { const q = V[i]; made.set(i, k = push(add(q.p, q.n, off[i] + o.th + lift(q.p)), q.n, tone(q.p), q.w, MT.fabric, [q.u, q.v], q.ao)); } return k; };
    const between = (a, b) => { const k = a < b ? a * 1e5 + b : b * 1e5 + a; let r = made.get('e' + k); if (r) return r; if (a > b) [a, b] = [b, a]; const A = V[a], B = V[b], t = f[a] / (f[a] - f[b]), p = add(A.p, sub(B.p, A.p), t), n = nrm(add(A.n, sub(B.n, A.n), t)), w = new Map(); for (const [j, v] of A.w) w.set(j, v * (1 - t)); for (const [j, v] of B.w) w.set(j, (w.get(j) || 0) + v * t); const h = G.lerp(off[a], off[b], t), u = [G.lerp(A.u, B.u, t), G.lerp(A.v, B.v, t)]; r = { p, n, w, h, u, top: push(add(p, n, h + o.th + lift(p)), n, tone(p), w, MT.fabric, u) }; made.set('e' + k, r); return r; };
    for (const [a, b, c] of I) {
      const T = [a, b, c], n = T.filter(i => f[i] > 0).length; if (!n) continue; if (n === 3) { out.I.push(corner(a), corner(b), corner(c)); continue; }
      const poly = [], cutE = []; for (let k = 0; k < 3; k++) { const i = T[k], j = T[(k + 1) % 3]; if (f[i] > 0) poly.push(corner(i)); if (f[i] > 0 !== f[j] > 0) { const e = between(i, j); poly.push(e.top); cutE.push([e, f[i] > 0]); } }
      for (let k = 1; k < poly.length - 1; k++) out.I.push(poly[0], poly[k], poly[k + 1]);
      // the edge: bound with tape, as thick as the vest
      if (cutE.length === 2) { const [x, y] = cutE[0][1] ? [cutE[0][0], cutE[1][0]] : [cutE[1][0], cutE[0][0]], hi = e => add(e.p, e.n, e.h + o.th + lift(e.p)), lo = e => add(e.p, e.n, e.h * .5), N = nrm(cross(sub(hi(y), hi(x)), x.n)), S = dot(N, nrm(add(sub(T.map(i => V[i].p).reduce((s, p) => add(s, p, 1 / 3), [0, 0, 0]), x.p), [0, 0, 0], 1))), q = [[hi(x), x], [hi(y), y], [lo(y), y], [lo(x), x]].map(([p, e]) => push(p, N, rim, e.w, MT.rubber, [0, 0])); void S; out.I.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
    }
    return out;
  }
  /* a spot on the outside of the vest, straight in front (or behind): where it is, which way it faces, which bones carry it */
  function spot(m, x, y, back) {
    let best = null; for (let t = 0; t < m.n0; t += 3) { const a = m.P[m.I[t]], b = m.P[m.I[t + 1]], c = m.P[m.I[t + 2]], d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(d) < 1e-9) continue; const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d, w = 1 - u - v; if (u < -.001 || v < -.001 || w < -.001) continue;
      const z = a[2] * u + b[2] * v + c[2] * w; if (best && (back ? z > best.p[2] : z < best.p[2])) continue; const q = i => m.I[t + i], n = nrm([0, 1, 2].map(i => m.N[q(0)][i] * u + m.N[q(1)][i] * v + m.N[q(2)][i] * w)); if (back ? n[2] > 0 : n[2] < 0) continue; best = { p: [x, y, z], n, w: m.W[q(u > v ? u > w ? 0 : 2 : v > w ? 1 : 2)] }; }
    return best;
  }
  function trim(m, k, o) {
    m.n0 = m.I.length; const P = (p, n, c, w, mt) => { m.P.push(p); m.N.push(n); m.K.push(c); m.W.push(w); m.M.push(mt); m.U.push([p[0], p[1]]); m.A.push(255); return m.P.length - 1; };
    /* a block sewn on at one spot, its front a little smaller than its back. dy: from the middle of the spot */
    const block = (x, y, w, h, d, c, q = {}) => { const s = q.at || spot(m, x, y, q.back); if (!s) return; const f = nrm([s.n[0], q.lean ? s.n[1] : 0, s.n[2]]), r = nrm(cross([0, 1, 0], f)), u = cross(f, r), e = q.e == null ? .004 : q.e, col = C(c), mt = q.m == null ? MT.fabric : q.m, B = (a, b, z, g) => add(add(add(s.p, r, a * (w / 2 - g)), u, b * (h / 2 - g)), f, z), z0 = -.010, S = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      const face = (L, n) => { const i = L.map(p => P(p, n, col, s.w, mt)); m.I.push(i[0], i[1], i[2], i[0], i[2], i[3]); }; face(S.map(([a, b]) => B(a, b, d, e)), f);
      for (let i = 0; i < 4; i++) { const [a, b] = S[i], [a2, b2] = S[(i + 1) % 4], n = i === 0 ? u.map(v => -v) : i === 1 ? r : i === 2 ? u : r.map(v => -v), n2 = nrm(add(n, f, 1)), g = d - e; face([B(a, b, z0, 0), B(a2, b2, z0, 0), B(a2, b2, g, 0), B(a, b, g, 0)], n); face([B(a, b, g, 0), B(a2, b2, g, 0), B(a2, b2, d, e), B(a, b, d, e)], n2); } };
    /* a flat strap across, following the body */
    const strap = (x0, x1, y, h, c, back, up = .003) => { const n = Math.max(3, Math.round(Math.abs(x1 - x0) / .022)), col = C(c); let pr = null; for (let i = 0; i <= n; i++) { const x = G.lerp(x0, x1, i / n), s = spot(m, x, y, back); if (!s) { pr = null; continue; } const a = P(add([s.p[0], y - h / 2, s.p[2]], s.n, up), s.n, col, s.w, MT.fabric), b = P(add([s.p[0], y + h / 2, s.p[2]], s.n, up), s.n, col, s.w, MT.fabric); if (pr) { const ok = back ? x1 < x0 : x1 > x0; ok ? m.I.push(pr[0], a, b, pr[0], b, pr[1]) : m.I.push(pr[0], b, a, pr[0], pr[1], b); } pr = [a, b]; } };
    if (k === 'light') { for (const s of [-1, 1]) { block(s * .108, 1.405, .050, .056, .004, '#4a5059', { lean: 1 }); block(s * .108, 1.405, .050, .056, .004, '#4a5059', { lean: 1, back: 1 }); strap(s * .172, s * .122, 1.120, .034, '#4a5059'); strap(s * .172, s * .122, 1.190, .034, '#4a5059'); } block(0, 1.300, .100, .036, .004, '#0f1114', { lean: 1 }); return; }
    const web = o.web, dark = o.rim, plate = k === 'plate';
    for (const b of [false, true]) for (const y of plate ? [1.190, 1.228, 1.266, 1.304] : [1.205, 1.243, 1.281]) strap(b ? .118 : -.118, b ? -.118 : .118, y, .020, web, b);
    // pouches in a row over the belly, each with a flap and a pull tab
    const xs = plate ? [-.129, -.043, .043, .129] : [-.090, 0, .090]; for (const x of xs) { const w = plate ? .074 : .078, y = o.low + .068, d = plate ? .034 : .030; block(x, y, w, .104, d, o.c, { e: .007 }); block(x, y + .036, w + .006, .040, d + .006, o.side, { e: .005 }); block(x, y + .012, .018, .014, d + .009, dark, { m: MT.rubber, e: .002 }); }
    for (const s of [-1, 1]) { const at = spot(m, s * .112, 1.412); if (at) { block(0, 0, .048, .024, .010, '#101113', { at, lean: 1, m: MT.plastic, e: .003 }); } }   // buckles
    block(plate ? -.046 : -.040, 1.345, .086, .040, .006, dark, { lean: 1 }); block(plate ? .062 : .066, 1.352, .040, .058, .022, '#0f1012', { m: MT.plastic, e: .005 });   // a name strip, and a radio
    { const s = spot(m, plate ? .062 : .066, 1.352); if (s) block(0, 0, .008, .062, .010, '#0b0c0d', { at: { p: add(s.p, [.012, .055, .010], 1), n: s.n, w: s.w }, m: MT.rubber, e: .002 }); }
    block(0, 1.415, .080, .020, .014, dark, { back: 1, lean: 1, e: .005 });   // the handle to drag somebody by
    if (plate) for (const s of [-1, 1]) { block(s * .096, 1.378, .046, .030, .018, o.side, { lean: 1, e: .006 }); }
  }
  /* for the renderer: 40 bytes a corner, like everything else people wear */
  function pack(m) {
    const nv = m.P.length, buf = new ArrayBuffer(nv * 40), F = new Float32Array(buf), B = new Uint8Array(buf), S = new Int8Array(buf);
    for (let i = 0; i < nv; i++) { const k = i * 10, h = i * 40, T = G.TILE[m.M[i]] || 1; F.set(m.P[i], k); F[k + 3] = m.U[i][0] / T; F[k + 4] = m.U[i][1] / T; for (let e = 0; e < 3; e++) { S[h + 20 + e] = Math.round(m.N[i][e] * 127); B[h + 24 + e] = Math.sqrt(m.K[i][e]) * 255; } B[h + 23] = m.A[i]; B[h + 27] = 0; B[h + 28] = m.M[i]; B[h + 29] = 7; const w = [...m.W[i]].sort((a, b) => b[1] - a[1]).slice(0, 4), t = w.reduce((s, q) => s + q[1], 0) || 1; let left = 255; w.forEach(([b, v], e) => { B[h + 32 + e] = b; if (e) { const q = Math.round(v / t * 255); B[h + 36 + e] = q; left -= q; } }); B[h + 36] = left; }
    return { buf, idx: Uint16Array.from(m.I), bb: [-.7, 0, -.4, .7, 1.95, .4], stride: 40 };
  }
  const kept = {}; let form = null;
  /* parts: the clothes as they come out of assets_people.js (each a list of levels of detail), before they are thrown away */
  function build(parts) {
    const shirt = cloth(parts.tee_m[0]), jacket = cloth(parts.hood_m[0]), out = {}; for (const k in LOOKS) { const o = LOOKS[k], m = cut(shirt, jacket, o); trim(m, k, o); kept[k] = m; out['vest_' + k] = pack(m); }
    { const V = shirt.V, f = V.map(q => Math.min(q.p[1] - .97, (q.p[1] > 1.24 ? .185 : .23) - Math.abs(q.p[0]))); form = { V, I: shirt.I.filter(t => t.every(i => f[i] > 0)) }; }
    return out;
  }
  /* one on a stand, for the store: mb is a room's mesh builder. The stand's own spot is 0,0 */
  function stand(mb, k) {
    const m = kept[k]; if (!m || !form) return false; const id = new Map(), skin = C('#191a1d'), gr = [...new Set(m.M)];
    mb.m(MT.fabric, () => { for (const t of form.I) { const v = t.map(i => { let q = id.get(i); if (q == null) { const o = form.V[i]; id.set(i, q = mb.vert(o.p, o.n, skin, 0, o.u, o.v)); } return q; }); mb.face(...v); } });
    for (const g of gr) mb.m(g, () => { const seen = new Map(); for (let t = 0; t < m.I.length; t += 3) { if (m.M[m.I[t]] !== g) continue; mb.face(...[0, 1, 2].map(e => { const i = m.I[t + e]; let q = seen.get(i); if (q == null) seen.set(i, q = mb.vert(m.P[i], m.N[i], m.K[i], 0, m.U[i][0], m.U[i][1])); return q; })); } });
    mb.m(MT.fabric, () => { mb.at(0, 1.47, -.02, 0, () => mb.lathe([[.085, 0], [.066, .03], [.060, .09], [.060, .09], [0, .095]], skin, 18)); }); mb.m(MT.steel, () => { mb.rod([0, .02, -.01], [0, 1.02, -.01], .018, C('#8d9197'), 10); mb.at(0, 0, -.01, 0, () => mb.lathe([[.17, 0], [.17, .012], [.03, .034], [.018, .05]], C('#2a2c30'), 22)); }); return true;
  }
  return { LOOKS, build, stand, cloth, cut, trim, spot, inside, get kept() { return kept; } };
})();
