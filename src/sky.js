/* sky: light for every hour of the day. The air itself is simulated (the same maths as the sky shader), so sunrise,
   noon, golden hour, dusk and night all get their colours from the sun's height instead of from a hand-made table.
   Also the weather: clouds that build and clear, showers, and streets that stay wet for a while afterwards. */
G.SKY = (function () {
  const RE = 6360e3, RA = 6440e3, BR = [5.802e-6, 13.558e-6, 33.1e-6], BO = [.65e-6, 1.881e-6, .085e-6], E0 = 21, PI = Math.PI;
  const rsi = (o, d, r) => { const b = o[0] * d[0] + o[1] * d[1] + o[2] * d[2], c = o[0] * o[0] + o[1] * o[1] + o[2] * o[2] - r * r, h = b * b - c; if (h < 0) return [1e9, -1e9]; const s = Math.sqrt(h); return [-b - s, -b + s]; };
  function od(p, out, ds) { const h = Math.hypot(p[0], p[1], p[2]) - RE; out[0] += Math.exp(-h / 8000) * ds; out[1] += Math.exp(-h / 1200) * ds; out[2] += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * ds; }
  const ext = (o, bm, i) => Math.exp(-(BR[i] * o[0] + bm * 1.11 * o[1] + BO[i] * o[2]));
  function trans(p, s, bm) { const g = rsi(p, s, RE); if (g[0] > 0 && g[0] < 1e8) return [0, 0, 0]; const t = rsi(p, s, RA)[1], o = [0, 0, 0]; let pr = 0; for (let i = 0; i < 8; i++) { let x = (i + 1) / 8; x *= x; const a = x * t, m = (a + pr) / 2; od([p[0] + s[0] * m, p[1] + s[1] * m, p[2] + s[2] * m], o, a - pr); pr = a; } return [0, 1, 2].map(i => ext(o, bm, i)); }
  const ss = G.smooth;
  function sky(d, s, bm) {
    const o = [0, RE + 80, 0]; d = [d[0], Math.max(d[1], .0015), d[2]]; const l = Math.hypot(...d); d = d.map(v => v / l); const t = rsi(o, d, RA)[1], mu = d[0] * s[0] + d[1] * s[1] + d[2] * s[2], g = .78;
    const pr = 3 / (16 * PI) * (1 + mu * mu), pm = 3 / (8 * PI) * ((1 - g * g) * (1 + mu * mu)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5)), L = [0, 0, 0], O = [0, 0, 0]; let q = 0;
    for (let i = 0; i < 12; i++) { let x = (i + 1) / 12; x *= x; const a = x * t, ds = a - q, m = (a + q) / 2, p = [o[0] + d[0] * m, o[1] + d[1] * m, o[2] + d[2] * m], k = [0, 0, 0]; od(p, k, 1); for (let j = 0; j < 3; j++) O[j] += k[j] * ds; const S = trans(p, s, bm), tw = .4 * ss(-.12, .2, s[1]);
      for (let j = 0; j < 3; j++) { const T = ext(O, bm, j), ms = (BR[j] * k[0] + bm * k[1]) * .075 * (S[j] * .6 + tw); L[j] += T * ds * (S[j] * (BR[j] * k[0] * pr + bm * k[1] * pm) + ms / (4 * PI) * 6); } q = a; }
    return L.map(v => v * E0);
  }
  /* sky brightness in 64 directions for a set of sun heights, once at start; frames just look it up */
  const DN = 64, dirs = [], ELS = [-.3, -.16, -.1, -.05, -.02, .01, .04, .08, .14, .22, .34, .5, .7, .93]; let tab = null, sunT = null; const HZ = 5.2e-6;
  for (let i = 0; i < DN; i++) { const y = (i + .5) / DN, r = Math.sqrt(1 - y * y), a = i * 2.39996; dirs.push([r * Math.cos(a), y, r * Math.sin(a)]); }
  function prep() { tab = ELS.map(y => { const s = [0, y, Math.sqrt(1 - y * y)]; return dirs.map(d => sky(d, s, HZ)); }); sunT = ELS.map(y => trans([0, RE + 80, 0], [0, y, Math.sqrt(1 - y * y)], HZ)); }
  const look = (T, y, f) => { let i = 0; while (i < ELS.length - 2 && ELS[i + 1] <= y) i++; const t = G.clamp((y - ELS[i]) / (ELS[i + 1] - ELS[i]), 0, 1); return f(T[i], T[i + 1], t); };
  const lerp3 = (a, b, t) => [G.lerp(a[0], b[0], t), G.lerp(a[1], b[1], t), G.lerp(a[2], b[2], t)];

  /* weather: cover 0..1, rain 0..1, wet 0..1. Changes slowly with game time, the same for a given day */
  const W = { cover: .42, rain: 0, wet: 0, force: null };
  function weather(day, hour, dt) {
    const r = G.rng(day * 7919 + 13), a = r(), b = r(), st = 13 + r() * 10, len = 1.5 + r() * 2.5; let cov = .3 + .24 * a, rain = 0;
    const h = hour < 5 ? hour + 24 : hour; if (b > .52 && day > 0) { const k = ss(st - 2.5, st, h) * (1 - ss(st + len, st + len + 2, h)); cov = G.lerp(cov, .92, k); rain = ss(.55, .95, k) * (.55 + .45 * a); }
    if (W.force) { cov = W.force.cover ?? cov; rain = W.force.rain ?? rain; if (W.force.wet != null) W.wet = W.force.wet; }
    const k = Math.min(1, dt * .25); W.cover += (cov - W.cover) * (dt > 1 ? 1 : k); W.rain += (rain - W.rain) * (dt > 1 ? 1 : k);
    if (!W.force || W.force.wet == null) W.wet = G.clamp(W.wet + (W.rain > .1 ? W.rain * dt / 25 : -dt / 260), 0, 1);
    return W;
  }
  /* spherical-harmonic constants squared, times the cosine lobe (1, 2/3, 1/4), so the shader only needs x, y, z products */
  const KN = [.282095 ** 2, .488603 ** 2 * 2 / 3, .488603 ** 2 * 2 / 3, .488603 ** 2 * 2 / 3, 1.092548 ** 2 / 4, 1.092548 ** 2 / 4, .315392 ** 2 / 4, 1.092548 ** 2 / 4, .546274 ** 2 / 4];
  const sh = new Float32Array(27), AMB = 2.0;   // skylight is lifted a little over the measured value so shade stays readable
  /* the moon: up in the east as the sun goes down, down in the west by morning. How far it runs behind the sun changes from day to
     day, so it is full on some nights and waxing or waning on others, always bright enough to see by */
  function moonAt(hour, day) { const lag = PI * (1 + .36 * Math.sin((day || 0) * 1.1)), t = (hour - 6) / 12 * PI - lag, v = [Math.cos(t) * .82, Math.sin(t) * .84, -.30], l = Math.hypot(...v); return v.map(q => q / l); }
  /* the light of the whole sky at one time of day. It is added up from every direction, which takes a while, so it is worked out every 45
     seconds of game time and everything between two of those is a blend of both */
  const BOWL = [0, 1].map(() => ({ k: null, cv: -9, at: 0, sh: new Float32Array(27), up: [0, 0, 0] })); let bowlN = 0;
  function bowl(k) {
    let o = BOWL.find(q => q.k === k && Math.abs(q.cv - W.cover) < .01); if (o) { o.at = ++bowlN; return o; }
    o = BOWL.find(q => q.k === k) || (BOWL[0].at < BOWL[1].at ? BOWL[0] : BOWL[1]); o.k = k; o.cv = W.cover; o.at = ++bowlN;
    const th = (k * .0125 - 6) / 12 * PI, l = Math.hypot(Math.cos(th) * .8, Math.sin(th), .45), y = Math.sin(th) / l, night = 1 - ss(-.09, .05, y), cover = W.cover, dull = ss(.6, .92, cover), az = Math.atan2(Math.cos(th) * .8, .45), sh = o.sh, up = o.up; up[0] = up[1] = up[2] = 0;
    sh.fill(0); const ca = Math.cos(az), sa = Math.sin(az), w = 2 * PI / DN;
    look(tab, y, (A, B, t) => { for (let i = 0; i < DN; i++) { const d = dirs[i], x = d[0] * ca + d[2] * sa, z = -d[0] * sa + d[2] * ca, yy = d[1], hz = Math.exp(-yy * 5);
      const Q = [1, yy, z, x, x * yy, yy * z, 3 * z * z - 1, x * z, x * x - yy * yy];
      for (let c = 0; c < 3; c++) { let L = G.lerp(A[i][c], B[i][c], t); const gr = .30 * E0 / PI * (.2 + .8 * Math.max(y, 0)) * ss(-.12, .25, y) * [.92, .98, 1.06][c]; L = G.lerp(L * (1 + .55 * cover * (1 - dull)), gr * (.75 + .5 * yy), dull); L += night * ([.010, .0165, .034][c] * (1 - .3 * dull) + [.036, .031, .034][c] * hz * .26 + dull * .007);
        up[c] += L * yy * w / PI; for (let k = 0; k < 9; k++) sh[k * 3 + c] += L * Q[k] * w * KN[k] * AMB; } } });
    return o;
  }
  function skylight(hour) { const h = hour / .0125, k = Math.floor(h), t = h - k, A = bowl(k), B = bowl(k + 1); for (let i = 0; i < 27; i++) sh[i] = A.sh[i] + (B.sh[i] - A.sh[i]) * t; return [0, 1, 2].map(i => A.up[i] + (B.up[i] - A.up[i]) * t); }
  function env(hour) {
    if (!tab) prep();
    const th = (hour - 6) / 12 * PI, sv = [Math.cos(th) * .8, Math.sin(th), .45], l = Math.hypot(...sv); for (let i = 0; i < 3; i++) sv[i] /= l;
    const y = sv[1], night = 1 - ss(-.09, .05, y), cover = W.cover, dull = ss(.6, .92, cover);
    const T = look(sunT, y, lerp3), vis = ss(-.02, .03, y) * (1 - .93 * dull); let sun = sv, sunC = T.map(v => v * E0 / PI * vis);
    // the moon takes over once the sun is well down
    const moon = moonAt(hour, G.runnr && G.runnr.day ? G.runnr.day() - (hour < 12 ? 1 : 0) : 0), lit = .5 - .5 * (sv[0] * moon[0] + sv[1] * moon[1] + sv[2] * moon[2]), mk = ss(-.06, -.16, y) * (1 - .8 * dull) * ss(.05, .26, moon[1]) * lit;
    if (y < -.045) { sun = moon; sunC = [.34 * mk * .24, .45 * mk * .24, .70 * mk * .24]; }
    const mT = look(sunT, Math.max(moon[1], -.02), lerp3), mUp = ss(-.03, .01, moon[1]), mx = [-moon[2], 0, moon[0]], ml = Math.hypot(...mx), mr = mx.map(v => v / ml), mu = [mr[1] * moon[2] - mr[2] * moon[1], mr[2] * moon[0] - mr[0] * moon[2], mr[0] * moon[1] - mr[1] * moon[0]], dt3 = a => a[0] * sv[0] + a[1] * sv[1] + a[2] * sv[2];
    // clouds are high up: they keep the sun a while after it has left the street, and burn pink
    const aft = y > -.085, cT = look(sunT, Math.max(y + .022, .012), lerp3).map((v, i) => Math.max(v, [.05, .012, .009][i]) * ss(-.085, -.012, y));
    // light from the whole sky, as nine numbers
    const up = skylight(hour);
    // the disc itself: blinding white high up, a burning orange ball at the horizon
    const tm = Math.max(T[0], T[1], T[2], 1e-5), hi = ss(.04, .32, y), dsc = T.map(v => G.lerp(Math.pow(v / tm, .62) * 24 * ss(-.045, -.012, y) * (1 - .93 * dull), v * 900 * vis, hi));
    const gold = ss(-.05, .04, y) * (1 - ss(.12, .42, y));
    const gnd = [.2, .185, .165].map((a, i) => a * (sunC[i] * Math.max(sun[1], 0) * .7 + up[i] * AMB));
    const day = ss(-.06, .16, y);
    return {
      sunVis: sv, sun, night, sunC, sunE: [E0, E0, E0].map(v => v * (1 - .75 * dull)), sh, gndC: gnd, haze: HZ * (1 + 1.2 * gold + 3 * dull + 2 * W.rain), glow: [.040, .037, .042].map(v => v * .055), disc: dsc, sunR: G.lerp(.034, .0170, ss(.0, .35, y)),
      moon, moonV: mUp * (1 - .75 * dull) * G.lerp(.16, 1, night), moonC: mT.map((v, i) => Math.pow(Math.max(v, 1e-4), .75) * [1, .97, .90][i] * G.lerp(.42, .50, night) * mUp), moonS: G.lerp(.064, .046, ss(.0, .4, moon[1])), moonP: [dt3(mr), dt3(mu), -dt3(moon)], moonK: y < -.045 ? mk * night : 0,
      cldC: aft ? cT.map(v => v * E0 / PI * (1.15 - .6 * dull)) : [.03 * mk, .04 * mk, .06 * mk], cldL: aft ? sv : moon, cldA: up.map((v, i) => (v * .6 + (up[0] + up[1] + up[2]) * .27) * (1.9 - .9 * dull) + night * [.009, .0095, .012][i]), cover: .3 + cover * .5,
      fogD: G.lerp(.0011, .0019, night) + gold * .0009 + dull * .0009 + W.rain * .0018, fogT: [1, 1, 1].map(v => v * G.lerp(1, .85, night) * (1 - .4 * night * dull)), dayC: up.map((v, i) => v * 1.0 + sunC[i] * .06), star: night * (1 - dull),
      expo: Math.exp(G.lerp(Math.log(.44), Math.log(3.5), night)), key: G.lerp(.30, .135, night), high: G.mixc(G.mixc([1.035, 1.0, .945], [1.07, .985, .87], gold), [1.05, 1.0, .93], night), con: G.lerp(.30, .24, night) - dull * .1, bloom: G.lerp(.035, .085, night) + W.rain * .02, spread: .7, air: G.lerp(.002, .0018, night) + W.rain * .0035 + W.wet * .0012,
      tint: G.mixc(G.mixc([1, 1, 1], [1.05, 1, .93], gold), [.97, 1, 1.05], night * .5), shad: G.mixc([.05, .2, .35], [.05, .18, .5], night), shaft: y > -.045 ? G.lerp(.14, .60, gold) * (1 - .8 * dull) + W.rain * .1 : .5 * (1 - .7 * dull), sat: G.lerp(1.08, 1.12, night) + gold * .13 - dull * .1, wet: Math.max(W.wet, .64 * night), rain: W.rain, partC: up.map((v, i) => v * 1.4 + sunC[i] * .35 + night * .03), day, gold, up
    };
  }
  return { env, weather, W, sky, trans };
})();
