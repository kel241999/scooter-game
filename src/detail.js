/* detail: the second picture sheet. Soft-edged wear for streets and walls (tar, cracks, potholes, grime, leaves),
   painted faces, and prints for shirts and jackets. Everything is drawn here at start-up, all of it original. */
G.detail = (function () {
  const W = 2048, H = 1024, UV = {}; let cv, g, cx = 2, cy = 2, rowH = 0;
  /* smooth value noise, tileable every p cells when p is given */
  function noise(seed) {
    const r = G.rng(seed), T = new Float32Array(65536); for (let i = 0; i < 65536; i++) T[i] = r();
    const at = (x, y) => T[((x & 255) + ((y & 255) << 8)) & 65535];
    const n = (x, y, p = 256) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h), m = q => ((q % p) + p) % p, a = at(m(i), j), b = at(m(i + 1), j), c = at(m(i), j + 1), d = at(m(i + 1), j + 1); return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v; };
    return (x, y, o = 4, p = 256) => { let s = 0, a = .5, k = 0; for (let q = 0; q < o; q++) { s += a * n(x + q * 17.3, y + q * 9.1, p); k += a; a *= .5; x *= 2; y *= 2; p *= 2; } return s / k; };
  }
  /* pictures are collected first, then placed on shelves from the tallest to the smallest so little is wasted */
  const queue = [], shelves = [];
  function slot(name, w, h, draw) { queue.push([name, w, h, draw]); }
  function flush() {
    queue.sort((a, b) => b[2] - a[2] || b[1] - a[1]); let top = 0;
    for (const [name, w, h, draw] of queue) {
      let s = shelves.find(q => q.x + w + 4 <= W && h <= q.h && h > q.h * .55); if (!s) { s = { x: 2, y: top + 2, h }; top += h + 4; if (top > H) throw new Error('detail sheet is full at ' + name); shelves.push(s); }
      cx = s.x; cy = s.y; s.x += w + 4; g.save(); g.beginPath(); g.rect(cx, cy, w, h); g.clip(); g.translate(cx, cy); draw(g, w, h); g.restore();
      UV[name] = [(cx + .5) / W, (cy + h - .5) / H, (cx + w - .5) / W, (cy + .5) / H]; UV[name].ratio = w / h;
    }
    rowH = top; queue.length = 0;
  }
  /* paint pixel by pixel: fn(u, v) returns [r, g, b, a] with u, v from 0 to 1 and v up */
  function pixels(name, w, h, fn) {
    slot(name, w, h, () => { const im = new ImageData(w, h), d = im.data; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn((x + .5) / w, 1 - (y + .5) / h), o = (y * w + x) * 4; d[o] = c[0] * 255; d[o + 1] = c[1] * 255; d[o + 2] = c[2] * 255; d[o + 3] = G.clamp(c[3], 0, 1) * 255; } g.putImageData(im, cx, cy); });
  }
  const sm = G.smooth, cl = G.clamp;
  /* a wandering line with branches, like a crack */
  function crack(g, r, x, y, a, len, w, col, turn = .55, branch = .10, mid = null) {
    g.strokeStyle = col; g.lineCap = 'round'; let k = 0; while (k < len) { const s = 4 + r() * 8, nx = x + Math.cos(a) * s, ny = y + Math.sin(a) * s; g.lineWidth = Math.max(.6, w * (1 - k / len * .6) * (.6 + r() * .8)); g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; a += (r() - .5) * turn; if (mid != null) a = a * .90 + (mid - y) * .006; k += s; if (r() < branch && w > .9) crack(g, r, x, y, a + (r() < .5 ? -1 : 1) * (.6 + r() * .7), len * .22 * r() + 10, w * .6, col, turn, branch * .5); }
  }
  /* distance to the border between cells: the pattern of crazed asphalt */
  function cells(seed, n) { const r = G.rng(seed), P = []; for (let i = 0; i < n * n; i++) P.push([(i % n + .15 + r() * .7) / n, (Math.floor(i / n) + .15 + r() * .7) / n]); return (u, v) => { let a = 9, b = 9; const ci = Math.floor(u * n), cj = Math.floor(v * n); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const x = ci + i, y = cj + j; if (x < 0 || y < 0 || x >= n || y >= n) continue; const p = P[y * n + x], d = Math.hypot(p[0] - u, p[1] - v) * n; if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }; }
  function decals() {
    const n1 = noise(11), n2 = noise(23), n3 = noise(37);
    // potholes: broken rim, loose gravel at the bottom
    for (const k of [0, 1]) pixels('hole' + k, 188, 188, (u, v) => { const x = u * 2 - 1, y = v * 2 - 1, a = Math.atan2(y, x), rr = Math.hypot(x, y) / (.62 + .22 * n1(Math.cos(a) * 2.2 + 5 + k * 9, Math.sin(a) * 2.2 + 5, 3) + .06 * Math.sin(a * 5 + k)), f = n2(u * 34, v * 34, 3), q = n1(u * 90, v * 90, 2), deep = sm(1.0, .80, rr), lip = sm(1.22, 1.02, rr) * (1 - deep), st = .10 + .22 * q * q; const side = .5 + .5 * (x * .5 + y * .7);
      const inC = [st * 1.02 + .02, st * .96 + .015, st * .86, 1], sh = 1 - .72 * sm(.55, 1, rr) * (1 - side * .6); const c = deep > .02 ? inC.map((q2, i) => i < 3 ? q2 * sh : 1) : [.20 + .14 * f, .20 + .14 * f, .205 + .14 * f, 1]; const rim = deep > .02 ? 1 : lip * .75 * sm(.35, .6, f); return [c[0], c[1], c[2], Math.max(deep, rim) * sm(1.35, 1.1, rr)]; });
    // long cracks, crazed patches, and black tar squeezed into old ones
    for (const k of [0, 1]) slot('crack' + k, 380, 124, (g, w, h) => { const r = G.rng(70 + k); g.shadowColor = 'rgba(10,10,12,.5)'; g.shadowBlur = 3; crack(g, r, 4, h * (.35 + r() * .3), 0, w * 1.15, 2.4, 'rgba(12,12,14,.92)', 1.1, .14, h * .5); });
    { const c = cells(91, 11); pixels('gator', 188, 188, (u, v) => { const x = u + (n1(u * 9, v * 9, 3) - .5) * .07, y = v + (n2(u * 9, v * 9, 3) - .5) * .07, d = Math.hypot(u * 2 - 1, v * 2 - 1) + (n3(u * 4, v * 4, 3) - .5) * .8, k = sm(.95, .35, d), l = sm(.10, .015, c(cl(x, .01, .99), cl(y, .01, .99))); return [.04, .04, .043, k * (l * .92 + .10)]; }); }
    for (const k of [0, 1]) slot('tar' + k, 380, 92, (g, w, h) => { const r = G.rng(120 + k); let y = h * .5, a = 0; g.lineCap = g.lineJoin = 'round'; for (let x = 6; x < w - 6; x += 7) { const ny = cl(y + Math.sin(a) * 6, 14, h - 14); a = a * .8 + (r() - .5) * 1.1 + (h * .5 - y) * .012; g.strokeStyle = 'rgba(14,14,16,.95)'; g.lineWidth = 6.5 + r() * 4.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 7, ny); g.stroke(); if (r() < .022) { g.lineWidth = 4.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 30, ny + (r() < .5 ? -30 : 30)); g.stroke(); } y = ny; } });
    pixels('patch', 188, 124, (u, v) => { const e = Math.min(u, 1 - u) * 1.5, q = Math.min(v, 1 - v), n = n1(u * 60, v * 40, 3), edge = Math.min(e, q), w = (n2(u * 12, v * 9, 2) - .5) * .05; const tar = sm(.075 + w, .045 + w, edge), a = sm(.012, .04, edge + w * .4), c = .155 + .10 * (n - .5) + .05 * (n3(u * 7, v * 5, 3) - .5); return [G.lerp(c, .045, tar), G.lerp(c, .045, tar), G.lerp(c * 1.03, .05, tar), a]; });
    pixels('skid', 380, 60, (u, v) => { const t = Math.abs(v - .5) * 2, body = sm(1, .72, t), lines = .55 + .45 * Math.sin(v * 44), f = n1(u * 50, v * 8, 3), e = sm(0, .10, u) * sm(1, .55, u); return [.035, .035, .038, body * lines * e * sm(.18, .7, f) * .85]; });
    pixels('oilspot', 124, 124, (u, v) => { const x = u * 2 - 1, y = v * 2 - 1, d = Math.hypot(x, y) + (n1(u * 7, v * 7, 4) - .5) * .75; return [.03, .03, .035, sm(.86, .20, d) * .85 * (.55 + .6 * n2(u * 18, v * 18, 3))]; });
    pixels('drip', 124, 252, (u, v) => { const x = Math.abs(u * 2 - 1); let a = 0; const f = n1(u * 9, v * 22, 4), s = n2(u * 26, v * 60, 2); a = sm(.95, .05, x + (f - .5) * .9) * .55 + sm(.70, .78, s) * sm(.9, .3, x) * .6; return [.035, .035, .04, a * sm(0, .12, v) * sm(1, .88, v)]; });
    for (const k of [0, 1]) pixels('stain' + k, 188, 188, (u, v) => { const x = u * 2 - 1, y = v * 2 - 1, d = Math.hypot(x, y), f = n1(u * 5 + k * 7, v * 5, 5), q = n2(u * 22, v * 22, 3); const a = sm(1, .35, d + (f - .5) * .9) * sm(.38, .68, f * .7 + q * .3); return k ? [.10, .085, .06, a * .62] : [.05, .05, .052, a * .55]; });
    // dirt that gathers along the foot of walls, and streaks that rain leaves under windows and ledges
    pixels('grime', 252, 92, (u, v) => { const f = n1(u * 10, v * 3, 5, 10), q = n2(u * 40, v * 14, 3, 40), top = .30 + .55 * f; return [.085, .072, .055, sm(top, 0, v) * (.45 + .75 * q)]; });
    pixels('streak', 92, 252, (u, v) => { const x = u, l = n1(x * 13, .5, 3), t = 1 - v, len = .25 + .85 * n2(x * 17, 3.5, 2), f = n3(x * 38, v * 5, 3); return [.055, .050, .042, sm(.35, .75, l) * sm(len, len * .15, t) * (.35 + .75 * f) * sm(0, .10, u) * sm(1, .90, u) * .95]; });
    pixels('rust', 60, 124, (u, v) => { const l = n1(u * 9, .5, 3), t = 1 - v, len = .4 + .7 * n2(u * 13, 1.5, 2); return [.30, .13, .045, sm(.36, .72, l) * sm(len, 0, t) * sm(0, .15, u) * sm(1, .85, u)]; });
    pixels('soot', 124, 124, (u, v) => { const x = u * 2 - 1, d = Math.hypot(x, (v * 2 - .5) * .7) + (n1(u * 8, v * 8, 4) - .5) * .7; return [.03, .028, .026, sm(1, .1, d) * .75]; });
    pixels('dirt', 188, 188, (u, v) => { const x = u * 2 - 1, y = v * 2 - 1, d = Math.hypot(x, y) + (n1(u * 5, v * 5, 5) - .5) * 1.0, q = n2(u * 46, v * 46, 3), s = n3(u * 90, v * 90, 1); const c = .30 + .20 * (q - .5) + .10 * (s - .5); return [c, c * .82, c * .60, sm(.95, .30, d) * (.45 + .75 * q)]; });
    // quick marker and spray tags
    const TAG = [['KOLA1', '#f4f0e6', 0], ['9TH', '#1a1a22', 1], ['SMOKE', '#c8302a', 2], ['ROY.B', '#2a5ac8', 3], ['EAST', '#e8c040', 4]];
    for (const [t, c, k] of TAG) slot('tag' + k, 188, 84, (g, w, h) => { const r = G.rng(160 + k); g.translate(w / 2, h / 2 + 4); g.transform(1, -.10 + r() * .08, -.28, 1, 0, 0); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = c; g.globalAlpha = .9; g.font = 'italic 900 50px "Trebuchet MS",Arial,sans-serif'; g.lineWidth = 3.4; for (let i = 0; i < 2; i++) g.strokeText(t, (r() - .5) * 3, (r() - .5) * 3, w - 34); g.lineWidth = 3.6; g.beginPath(); g.moveTo(-76, 26); g.quadraticCurveTo(-10, 38, 78, 14); g.lineTo(64, 24); g.stroke(); });
    // shade where things meet the ground
    pixels('shade', 60, 60, (u, v) => { const d = Math.hypot(u * 2 - 1, v * 2 - 1); return [0, 0, 0, Math.pow(sm(1, 0, d), 1.6) * .85]; });
    pixels('edge', 28, 60, (u, v) => [0, 0, 0, Math.pow(1 - v, 2.6) * .72]);
    slot('leaves', 188, 188, (g, w, h) => { const r = G.rng(140); for (let i = 0; i < 74; i++) { const a = r() * 6.283, d = Math.pow(r(), .55) * 88, s = 4 + r() * 4.5, c = [[150, 92, 34], [172, 122, 46], [112, 70, 30], [128, 118, 48], [96, 104, 44]][Math.floor(r() * 5)], k = .7 + r() * .5; g.save(); g.translate(94 + Math.cos(a) * d, 94 + Math.sin(a) * d); g.rotate(r() * 6.28); g.scale(1, .45 + r() * .4); g.fillStyle = `rgb(${c.map(v => Math.round(v * k)).join(',')})`; g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(0, -s * .8, s, 0); g.quadraticCurveTo(0, s * .8, -s, 0); g.fill(); g.strokeStyle = 'rgba(40,24,10,.7)'; g.lineWidth = .9; g.beginPath(); g.moveTo(-s * 1.4, 0); g.lineTo(s * .8, 0); g.stroke(); g.restore(); } });
    slot('litter', 188, 124, (g, w, h) => { const r = G.rng(150); const paper = (x, y, a, bw, bh, c) => { g.save(); g.translate(x, y); g.rotate(a); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 3; g.shadowOffsetY = 1.5; g.fillStyle = c; g.beginPath(); g.moveTo(-bw, -bh); g.lineTo(bw * .9, -bh * 1.1); g.lineTo(bw, bh * .9); g.lineTo(-bw * .8, bh); g.fill(); g.shadowBlur = 0; g.shadowOffsetY = 0; g.fillStyle = 'rgba(0,0,0,.28)'; for (let i = 0; i < 4; i++) g.fillRect(-bw * .7, -bh * .7 + i * bh * .4, bw * (.7 + r() * .6), 1.4); g.restore(); }; paper(40, 40, .4, 15, 20, '#d8d4c6'); paper(96, 74, -.8, 11, 15, '#c9b48a'); paper(150, 34, 1.3, 13, 9, '#e6e2d8'); g.fillStyle = '#c8302a'; g.beginPath(); g.ellipse(134, 92, 13, 6.5, .5, 0, 7); g.fill(); g.fillStyle = '#eee8dc'; g.beginPath(); g.ellipse(145, 98, 5, 6.5, .5, 0, 7); g.fill(); for (let i = 0; i < 16; i++) { g.fillStyle = r() < .5 ? '#cfc8b4' : '#8a7a5a'; g.fillRect(r() * w, r() * h, 3, 1.6); } });
  }

  /* ---------- faces, seen from the front. Red = shade (.5 leaves the skin alone), green = hair, blue = lips ---------- */
  const FACES = 8;
  function faces() {
    for (let k = 0; k < FACES; k++) slot('face' + k, 248, 248, (g, w, h) => {
      const f = k >= 4, r = G.rng(500 + k * 7), S = 248 / 200, X = v => 124 + v * S, Y = v => (1.83 - v) / .26 * 248, mm = 248 / 260, col = (R, Gg, B, a = 1) => `rgba(${R},${Gg},${B},${a})`;
      g.fillStyle = col(128, 0, 0); g.fillRect(0, 0, w, h);
      const shade = (x, y, rx, ry, a, dark = true, rot = 0) => { g.save(); g.translate(X(x), Y(y)); g.rotate(rot); g.scale(rx * S, ry * mm); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1), c = dark ? 0 : 255; q.addColorStop(0, col(c, 0, 0, a)); q.addColorStop(.55, col(c, 0, 0, a * .55)); q.addColorStop(1, col(c, 0, 0, 0)); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
      const age = [.2, .5, .9, .35, .15, .3, .75, .2][k], wide = [1, 1.08, 1.05, .95, .94, 1, 1.02, .97][k], lipH = [1.15, 1.35, 1.0, 1.3, 1.3, 1.45, 1.15, 1.4][k], ey = 1.683;
      // the bones of the face: sockets, sides of the nose, under the cheekbones and chin, light on brow, nose and cheeks
      for (const s of [-1, 1]) { shade(s * 31, ey + .004, 25, 19, .50); shade(s * 21, ey - .004, 13, 14, .32); shade(s * 14, 1.668, 8, 24, .30, true, s * .1); shade(s * 50, 1.632, 20, 24, .26, true, s * .5); shade(s * 66, 1.655, 16, 60, .34); shade(s * 41, 1.664, 19, 12, .24, false); shade(s * 27, 1.722, 24, 10, .16, false); shade(s * 27, 1.6255, 9, 18, .20 + age * .22, true, s * .42); shade(s * 31, ey - .0185, 19, 6, .20 + age * .30, true, s * -.12); }
      shade(0, 1.690, 6, 30, .20, false); shade(0, 1.657, 9, 9, .26, false); shade(0, 1.6425, 11, 5, .26); shade(0, 1.6365, 4, 6, .18); shade(0, 1.6060, 17, 5, .36); shade(0, 1.588, 13, 10, .18, false); shade(0, 1.566, 60, 14, .42);
      for (const s of [-1, 1]) { shade(s * 6.6, 1.6462, 3.6, 2.3, .85); shade(s * 17.0, 1.6515, 3.4, 7, .34); }
      // lines that come with age
      if (age > .4) { g.lineCap = 'round'; for (const s of [-1, 1]) { g.strokeStyle = col(40, 0, 0, .30 * age); g.lineWidth = 1.7; g.beginPath(); g.moveTo(X(s * 17), Y(1.648)); g.quadraticCurveTo(X(s * 27), Y(1.635), X(s * 29), Y(1.615)); g.stroke(); for (let i = 0; i < 3; i++) { g.lineWidth = 1; g.beginPath(); g.moveTo(X(s * 50), Y(ey + .003 - i * .003)); g.lineTo(X(s * 61), Y(ey + .009 - i * .0075)); g.stroke(); } } g.strokeStyle = col(40, 0, 0, .22 * age); g.lineWidth = 1.3; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(X(-34), Y(1.742 + i * .010)); g.quadraticCurveTo(X(0), Y(1.748 + i * .011), X(34), Y(1.742 + i * .010)); g.stroke(); } }
      // eyelids: a dark lash line, a fold above, a soft lower lid
      for (const s of [-1, 1]) { g.save(); g.translate(X(s * 31), Y(ey)); g.scale(s * S * wide, mm); g.lineCap = 'round'; g.strokeStyle = col(8, 0, 0, .95); g.lineWidth = f ? 3.0 : 2.3; g.beginPath(); g.moveTo(-15.5, 1.5); g.quadraticCurveTo(-5, -9.5, 6, -7.2); g.quadraticCurveTo(13, -5, 17, 1.5); if (f) g.lineTo(20.5, -1.8); g.stroke(); g.strokeStyle = col(30, 0, 0, .55); g.lineWidth = 1.5; g.beginPath(); g.moveTo(-14, -5.5); g.quadraticCurveTo(0, -15.5, 17, -5); g.stroke(); g.strokeStyle = col(40, 0, 0, .55); g.lineWidth = 1.3; g.beginPath(); g.moveTo(-14.5, 2); g.quadraticCurveTo(1, 9.5, 16.5, 2); g.stroke(); g.restore(); }
      // eyebrows, hair by hair
      const by = f ? 1.7075 : 1.7065, th = f ? 3.8 : 7.4; for (const s of [-1, 1]) for (let i = 0; i < (f ? 105 : 170); i++) { const t = r(), x = (f ? 13 : 12) + t * 38, y = by + (Math.sin(t * 2.4 + .25) * (f ? .0088 : .0056) - (f ? .0026 : .0012)) + (r() - .5) * .001 * th * (1 - t * .55), a = -.3 - t * .5 + (r() - .5) * .5, l = 5 + r() * 3; g.strokeStyle = col(64, 235, 0, .62); g.lineWidth = 1.05; g.beginPath(); g.moveTo(X(s * x), Y(y)); g.lineTo(X(s * (x + Math.cos(a) * l * .8)), Y(y) + Math.sin(a) * l * (f ? .5 : .6) * mm); g.stroke(); }
      // lips: upper darker than lower, a crisp line between them and a little shine
      g.save(); g.translate(X(0), Y(1.6215)); g.scale(S * wide, mm); const lw = f ? 22 : 24; g.fillStyle = col(104, 0, 235, .85); g.beginPath(); g.moveTo(-lw, .4); g.quadraticCurveTo(-11, -7.4 * lipH, -4.5, -7.2 * lipH); g.quadraticCurveTo(0, -5.0 * lipH, 4.5, -7.2 * lipH); g.quadraticCurveTo(11, -7.4 * lipH, lw, .4); g.quadraticCurveTo(0, 2.2, -lw, .4); g.fill(); g.fillStyle = col(140, 0, 235, .85); g.beginPath(); g.moveTo(-lw, .4); g.quadraticCurveTo(0, 2.6, lw, .4); g.quadraticCurveTo(12, 10.5 * lipH, 0, 10.8 * lipH); g.quadraticCurveTo(-12, 10.5 * lipH, -lw, .4); g.fill(); g.strokeStyle = col(10, 0, 160, .85); g.lineWidth = 1.7; g.beginPath(); g.moveTo(-lw - 1.5, -.2); g.quadraticCurveTo(-9, 2.6, 0, .9); g.quadraticCurveTo(9, 2.6, lw + 1.5, -.2); g.stroke(); g.restore(); shade(0, 1.6155, 11, 2.8, .30, false);
      // cheeks and forehead are never one flat colour
      for (let i = 0; i < 260; i++) { const x = (r() - .5) * 170, y = 1.575 + r() * .24; shade(x, y, 2 + r() * 5, 2 + r() * 5, .05 + r() * .05, r() < .55); }
      if (!f && k % 2) for (let i = 0; i < 1500; i++) { const x = (r() - .5) * 130, y = 1.572 + r() * .076; if (y > 1.628 && Math.abs(x) < 27 && y < 1.640) continue; if (y > 1.645 && Math.abs(x) < 46) continue; g.fillStyle = col(96, 255, 0, .16); g.fillRect(X(x), Y(y), 1.4, 1.8); }
    });
  }
  /* ---------- prints for the front and back of tops: white shows the fabric colour, see-through leaves it alone ---------- */
  const PRINTS = ['pr:shift', 'pr:star', 'pr:nine', 'pr:wave', 'pr:volt', 'pr:script', 'pr:bolt', 'pr:palm'];
  function prints() {
    const FAT = '900 ', F = 'px "Arial Black",Impact,Arial,sans-serif', put = (id, fn) => slot(id, 156, 156, (g, w, h) => { g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; fn(g, w, h); wear(g, w, h, id.length * 31 + id.charCodeAt(3)); });
    const wear = (g, w, h, s) => { const r = G.rng(s); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { g.globalAlpha = .25 + r() * .5; g.fillRect(r() * w, r() * h, 1 + r() * 2.2, 1); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
    put('pr:shift', (g, w, h) => { g.save(); g.translate(78, 78); g.transform(1, 0, -.18, 1, 0, 0); g.fillStyle = '#f6f2e6'; g.font = FAT + 46 + F; g.fillText('NIGHT', 0, -22, 146); g.fillStyle = '#ff6745'; g.fillText('SHIFT', -6, 24, 146); g.restore(); });
    put('pr:star', (g) => { g.fillStyle = '#f2c14a'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? 26 : 62; g.lineTo(78 + Math.cos(a) * q, 80 + Math.sin(a) * q); } g.fill(); g.fillStyle = '#1a1420'; g.font = FAT + 34 + F; g.fillText('01', 78, 84); });
    put('pr:nine', (g) => { g.font = FAT + 118 + F; g.fillStyle = '#f4f0e6'; g.strokeStyle = '#b5231e'; g.lineWidth = 9; g.strokeText('9', 78, 84); g.fillText('9', 78, 84); });
    put('pr:wave', (g) => { const c = ['#ff8a4c', '#ff5a6a', '#c8408a', '#6a3aa0', '#2f3a8a']; c.forEach((q, i) => { g.fillStyle = q; g.beginPath(); g.arc(78, 92, 62 - i * 11, Math.PI, 0); g.fill(); }); g.fillStyle = '#f4efe2'; g.font = FAT + 21 + F; g.fillText('HARBOR SIDE', 78, 116, 140); });
    put('pr:volt', (g) => { g.fillStyle = '#cbff52'; g.beginPath(); g.moveTo(92, 14); g.lineTo(44, 88); g.lineTo(76, 88); g.lineTo(60, 142); g.lineTo(116, 62); g.lineTo(84, 62); g.fill(); });
    put('pr:script', (g) => { g.save(); g.translate(78, 78); g.rotate(-.10); g.font = 'italic 900 48px Georgia,serif'; g.fillStyle = '#f4efe2'; g.fillText('Hustle', 0, 0, 148); g.fillRect(-58, 26, 104, 4); g.restore(); });
    put('pr:bolt', (g) => { g.fillStyle = '#e8e4da'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(26 + i * 34, 40); g.lineTo(60 + i * 34, 78); g.lineTo(26 + i * 34, 116); g.lineTo(42 + i * 34, 116); g.lineTo(76 + i * 34, 78); g.lineTo(42 + i * 34, 40); g.fill(); } });
    put('pr:palm', (g) => { g.fillStyle = '#ffb45a'; g.beginPath(); g.arc(78, 66, 44, 0, 7); g.fill(); g.strokeStyle = '#14232a'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(72, 134); g.quadraticCurveTo(84, 96, 80, 58); g.stroke(); g.lineWidth = 5; for (const a of [-2.9, -2.4, -1.9, -1.2, -.7, -.2]) { g.beginPath(); g.moveTo(80, 58); g.quadraticCurveTo(80 + Math.cos(a) * 26, 58 + Math.sin(a) * 26 - 6, 80 + Math.cos(a) * 42, 60 + Math.sin(a) * 26 + 12); g.stroke(); } g.fillStyle = '#f4efe2'; g.font = FAT + 19 + F; g.fillText('9TH AVE', 78, 146, 130); });
  }
  function build() { cv = document.createElement('canvas'); cv.width = W; cv.height = H; g = cv.getContext('2d', { willReadFrequently: false }); shelves.length = 0; faces(); decals(); prints(); flush(); return cv; }
  return { UV, FACES, PRINTS, build, get canvas() { return cv; }, get used() { return rowH; } };
})();
