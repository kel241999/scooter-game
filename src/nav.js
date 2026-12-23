/* nav: finds a way on foot around houses, walls, fences and parked cars, for anybody who wants to get somewhere.
   Half-metre squares over the whole city, worked out the first time somebody needs them, and a short A* search. */
G.nav = (function () {
  const Q = .5, N = 176, H = N / 2; let W = 0, D = 0, cells = null, stamp = 0, left = 2;
  const g = new Float32Array(N * N), from = new Int32Array(N * N), seen = new Int32Array(N * N), done = new Int32Array(N * N), hk = new Float32Array(N * N * 2), hv = new Int32Array(N * N * 2);
  /* nobody can stand here: 2 blocked, 1 free */
  function cell(i, j) {
    if (i * Q < -1500) return G.inside && G.inside.on && G.inside.free((i + .5) * Q, (j + .5) * Q) ? 1 : 2;
    if (!cells) { W = Math.ceil(G.city.WX / Q) + 120; D = Math.ceil(G.city.WZ / Q) + 120; cells = new Uint8Array(W * D); }
    const a = i + 60, b = j + 60; if (a < 0 || b < 0 || a >= W || b >= D) return 2; const k = a * D + b; if (cells[k]) return cells[k]; const x = (i + .5) * Q, z = (j + .5) * Q; let v = 1;
    for (const c of G.city.query(x, z, .5)) if (c.h > .45 && x > c.x0 - .38 && x < c.x1 + .38 && z > c.z0 - .38 && z < c.z1 + .38) { v = 2; break; } return cells[k] = v;
  }
  const at = (x, z) => cell(Math.floor(x / Q), Math.floor(z / Q)) === 1;
  /* a straight walk with nothing in the way */
  function direct(x0, z0, x1, z1) { const dx = x1 - x0, dz = z1 - z0, n = Math.ceil(Math.hypot(dx, dz) / .4); for (let i = 1; i < n; i++) if (!at(x0 + dx * i / n, z0 + dz * i / n)) return false; return true; }
  /* corners to walk by, ending at the goal (or as near to it as there is a way). null if this step has done enough searching already */
  function find(x0, z0, x1, z1) {
    if (left <= 0) return null; left--; if (!at(x0, z0)) { let bd = 9; for (let i = -5; i < 6; i++) for (let j = -5; j < 6; j++) { const x = (Math.floor(x0 / Q) + i + .5) * Q, z = (Math.floor(z0 / Q) + j + .5) * Q, d = Math.hypot(x - x0, z - z0); if (d < bd && at(x, z)) { bd = d; find.x = x; find.z = z; } } if (bd < 9) { x0 = find.x; z0 = find.z; } }   // pressed up against something: start from the nearest free square
    const ci = Math.floor(x0 / Q), cj = Math.floor(z0 / Q), oi = ci - H, oj = cj - H, gi = Math.floor(x1 / Q) - oi, gj = Math.floor(z1 / Q) - oj, s = ++stamp; let n = 0, best = -1, bh = 1e9;
    const h = (i, j) => { const a = Math.abs(i - gi), b = Math.abs(j - gj); return (Math.max(a, b) + .414 * Math.min(a, b)) * 1.25; };
    const push = (k, v) => { let i = n++; while (i > 0) { const p = i - 1 >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
    const pop = () => { const v = hv[0], k = hk[--n], w = hv[n]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = w; return v; };
    const st = H * N + H; g[st] = 0; from[st] = -1; seen[st] = s; push(h(H, H), st);
    for (let it = 0; n && it < 5200; it++) {
      const c = pop(); if (done[c] === s) continue; done[c] = s; const i = c / N | 0, j = c % N, q = h(i, j); if (q < bh) { bh = q; best = c; if (Math.abs(i - gi) <= 1 && Math.abs(j - gj) <= 1) break; }
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { if (!a && !b) continue; const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= N || J >= N) continue; const k = I * N + J; if (done[k] === s || cell(I + oi, J + oj) !== 1) continue; if (a && b && (cell(i + a + oi, j + oj) !== 1 || cell(i + oi, j + b + oj) !== 1)) continue; const v = g[c] + (a && b ? 1.414 : 1); if (seen[k] !== s || v < g[k]) { seen[k] = s; g[k] = v; from[k] = c; push(v + h(I, J), k); } }
      if (n > N * N * 2 - 10) break;
    }
    const raw = []; for (let c = best; c >= 0 && raw.length < 600; c = from[c]) raw.push([((c / N | 0) + oi + .5) * Q, (c % N + oj + .5) * Q]); raw.reverse(); if (bh < 3) raw[raw.length ? raw.length - 1 : 0] = [x1, z1];
    const out = []; let i = 0, px = x0, pz = z0; while (i < raw.length) { let k = raw.length - 1; while (k > i && !direct(px, pz, raw[k][0], raw[k][1])) k = k - i > 12 ? k - 6 : k - 1; out.push(raw[k]); [px, pz] = raw[k]; i = k + 1; } return out;
  }
  return { find, direct, at, step() { left = 2; } };
})();
