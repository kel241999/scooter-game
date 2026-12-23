/* goods: what stands on the shelves. Boxes, bags, cans, bottles and jugs of brands that only exist in this neighbourhood,
   painted at start-up on one page: single fronts for the packs you can walk round, whole shelves for the rows behind them,
   and what is in the coolers. draw() is called by art.js with its own paint tools. */
G.GOODS = (function () {
  let c, F, R; const PI = Math.PI;
  const rnd = (a, b) => a + R() * (b - a), pick = a => a[Math.floor(R() * a.length)], hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
  const circ = (x, y, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }, el = (x, y, a, b, f, t = 0) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, a, b, t, 0, 7); c.fill(); };
  const lin = (x0, y0, x1, y1, ...s) => { const g = c.createLinearGradient(x0, y0, x1, y1); s.forEach((q, i) => g.addColorStop(Array.isArray(q) ? q[0] : i / (s.length - 1), Array.isArray(q) ? q[1] : q)); return g; };
  function rr(x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  /* brand name: fat outline, colour, thin light edge, on a slight slope if asked */
  function brand(t, x, y, w, s, f, fg, ol, tilt = 0) { c.save(); c.translate(x, y); c.rotate(tilt); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; for (; s > 6; s -= .5) { c.font = s + 'px ' + f; if (c.measureText(t).width <= w) break; } if (ol) { c.strokeStyle = ol; c.lineWidth = s * .24; c.strokeText(t, 0, s * .04); } c.fillStyle = fg; c.fillText(t, 0, 0); c.restore(); return s; }
  const small = (t, x, y, s, fg, w = 999, al = 'center') => { c.textAlign = al; c.textBaseline = 'middle'; c.font = s + 'px ' + F.arch; c.fillStyle = fg; c.fillText(t, x, y, w); };
  const lines = (x, y, w, n, col, st = 4) => { c.fillStyle = col; for (let i = 0; i < n; i++) c.fillRect(x, y + i * st, w * rnd(.6, 1), 1.4); };

  /* ---------- pictures of food ---------- */
  const FOOD = {
    rings(x, y, s, h = 36) { bowl(x, y, s); for (let i = 0; i < 46; i++) { const a = rnd(0, 6.28), r = Math.sqrt(R()) * s * .82, X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r * .34 - rnd(0, s * .12), q = s * .13; el(X + 1, Y + 1.5, q, q * .8, '#0004'); c.strokeStyle = hsl(h + rnd(-6, 6), 76, rnd(46, 62)); c.lineWidth = q * .72; c.beginPath(); c.ellipse(X, Y, q * .8, q * .62, a, 0, 7); c.stroke(); } rim(x, y, s); },
    stars(x, y, s) { bowl(x, y, s); for (let i = 0; i < 40; i++) { const a = rnd(0, 6.28), r = Math.sqrt(R()) * s * .8, X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r * .34 - rnd(0, s * .12), H = pick([345, 270, 215, 45, 120]); el(X + 1, Y + 1.5, s * .13, s * .1, '#0004'); c.fillStyle = hsl(H, 78, rnd(52, 64)); c.beginPath(); for (let k = 0; k < 10; k++) { const b = k * PI / 5 + a, q = s * (k & 1 ? .07 : .15); c.lineTo(X + Math.cos(b) * q, Y + Math.sin(b) * q * .85); } c.fill(); } rim(x, y, s); },
    moons(x, y, s) { bowl(x, y, s, '#d8b898'); for (let i = 0; i < 44; i++) { const a = rnd(0, 6.28), r = Math.sqrt(R()) * s * .82, X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r * .34 - rnd(0, s * .12); ball(X, Y, s * .12, 20, 46, rnd(20, 32)); } rim(x, y, s); },
    flakes(x, y, s) { bowl(x, y, s); for (let i = 0; i < 40; i++) { const a = rnd(0, 6.28), r = Math.sqrt(R()) * s * .84, X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r * .34 - rnd(0, s * .12); el(X + 1, Y + 1.4, s * .17, s * .10, '#0003', a); el(X, Y, s * .17, s * .10, hsl(rnd(28, 38), 66, rnd(44, 62)), a); el(X - 1, Y - 1, s * .09, s * .05, hsl(38, 74, 72), a); } for (let i = 0; i < 9; i++) ball(x + rnd(-.6, .6) * s, y + rnd(-.25, .16) * s, s * .07, 300, 24, 18); rim(x, y, s); },
    tiles(x, y, s, h = 34) { for (let i = 0; i < 17; i++) { const X = x + rnd(-1, 1) * s * .82, Y = y + rnd(-.35, .4) * s, a = rnd(-.7, .7), q = s * .26; c.save(); c.translate(X, Y); c.rotate(a); c.fillStyle = '#0004'; c.fillRect(-q + 2, -q + 3, q * 2, q * 2); c.fillStyle = lin(-q, -q, q, q, hsl(h, 84, 66), hsl(h - 6, 80, 48)); rr(-q, -q, q * 2, q * 2, q * .22); c.fill(); for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) circ(u * q * .52, v * q * .52, q * .07, hsl(h - 10, 70, 34)); c.restore(); } },
    crisps(x, y, s, h = 44, l = 62) { for (let i = 0; i < 24; i++) { const X = x + rnd(-1, 1) * s * .85, Y = y + rnd(-.42, .46) * s, a = rnd(0, 6.28), q = s * rnd(.26, .36); c.save(); c.translate(X, Y); c.rotate(a); el(2, 3, q, q * .68, '#0005'); el(0, 0, q, q * .68, lin(-q, -q * .5, q, q * .5, hsl(h, 82, l + 12), hsl(h - 4, 78, l - 6), hsl(h - 10, 70, l - 20))); c.strokeStyle = hsl(h, 80, l + 16, .7); c.lineWidth = 1; c.beginPath(); c.ellipse(0, -q * .1, q * .62, q * .34, .2, 3.4, 5.9); c.stroke(); c.restore(); } },
    corns(x, y, s, h = 30) { for (let i = 0; i < 20; i++) { const X = x + rnd(-1, 1) * s * .82, Y = y + rnd(-.4, .44) * s, a = rnd(0, 6.28), q = s * .32; c.save(); c.translate(X, Y); c.rotate(a); c.fillStyle = '#0005'; c.beginPath(); c.moveTo(2, -q + 3); c.lineTo(q + 2, q * .7 + 3); c.lineTo(-q + 2, q * .7 + 3); c.fill(); c.fillStyle = lin(-q, -q, q, q, hsl(h + 6, 88, 60), hsl(h - 8, 84, 40)); c.beginPath(); c.moveTo(0, -q); c.lineTo(q, q * .7); c.lineTo(-q, q * .7); c.fill(); for (let k = 0; k < 5; k++) circ(rnd(-q, q) * .4, rnd(-.2, .5) * q, 1.1, hsl(h - 14, 80, 28)); c.restore(); } },
    curls(x, y, s, h = 26) { c.lineCap = 'round'; for (let i = 0; i < 22; i++) { const X = x + rnd(-1, 1) * s * .84, Y = y + rnd(-.4, .44) * s, a = rnd(0, 6.28), q = s * .2; for (const [d, w, f] of [[2, q * .95, '#0004'], [0, q * .95, hsl(h, 94, 50)], [-1.4, q * .4, hsl(h + 6, 98, 64)]]) { c.strokeStyle = f; c.lineWidth = w; c.beginPath(); c.arc(X + d, Y + d, q, a, a + 2.4); c.stroke(); } } },
    pasta(x, y, s) { c.lineCap = 'round'; for (let i = 0; i < 40; i++) { const X = x + rnd(-1, 1) * s * .9, Y = y + rnd(-.42, .46) * s, a = rnd(0, 6.28), q = s * .13; for (const [d, w, f] of [[1.5, q, '#0004'], [0, q, hsl(44, 74, 60)], [-1, q * .38, hsl(48, 84, 76)]]) { c.strokeStyle = f; c.lineWidth = w; c.beginPath(); c.arc(X + d, Y + d, q * .9, a, a + 2.6); c.stroke(); } } },
    cake(x, y, s) { el(x, y + s * .42, s * .95, s * .16, '#e8ecee'); c.fillStyle = lin(0, y - s * .3, 0, y + s * .4, '#7a4424', '#4a2410'); c.fillRect(x - s * .62, y - s * .22, s * 1.24, s * .6); el(x, y + s * .38, s * .62, s * .12, '#4a2410'); el(x, y - s * .22, s * .62, s * .14, '#f6dce4'); c.fillStyle = '#f6dce4'; for (let k = 0; k < 9; k++) el(x - s * .56 + k * s * .14, y - s * .16 + rnd(0, .1) * s, s * .07, s * rnd(.1, .18), '#f6dce4'); c.fillRect(x - s * .62, y + s * .04, s * 1.24, s * .05); for (let k = 0; k < 5; k++) ball(x - s * .4 + k * s * .2, y - s * .3, s * .07, 350, 84, 44); }
  };
  function bowl(x, y, s, milk = '#f8f6ee') { c.fillStyle = lin(x - s, 0, x + s, 0, '#c8d4e0', '#ffffff', '#b8c6d4'); c.beginPath(); c.moveTo(x - s, y); c.quadraticCurveTo(x - s * .86, y + s * .78, x - s * .36, y + s * .84); c.lineTo(x + s * .36, y + s * .84); c.quadraticCurveTo(x + s * .86, y + s * .78, x + s, y); c.fill(); el(x, y, s, s * .36, '#e4ebf2'); el(x, y + 1, s * .92, s * .32, milk); }
  function rim(x, y, s) { c.strokeStyle = '#2a5ab0'; c.lineWidth = s * .05; c.beginPath(); c.ellipse(x, y + s * .17, s * .95, s * .36, 0, .32, PI - .32); c.stroke(); }
  function ball(x, y, r, h, sat, l) { circ(x + r * .16, y + r * .22, r, '#0004'); const g = c.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r); g.addColorStop(0, hsl(h, sat, Math.min(92, l + 34))); g.addColorStop(.5, hsl(h, sat, l)); g.addColorStop(1, hsl(h, sat, l * .55)); circ(x, y, r, g); }

  /* ---------- packs. Each one is drawn in its own little space and scaled to where it goes ---------- */
  const at = (x, y, w, h, W, H, fn) => { c.save(); c.translate(x, y); c.scale(w / W, h / H); fn(); c.restore(); };
  /* cardboard: a, b colours | t name | u what it is | p picture | k pattern */
  const BOXES = [
    { a: '#f2b01c', b: '#d8720c', t: 'GOLDEN', t2: 'RINGS', u: 'TOASTED HONEY OATS', p: 'rings', f: 'anton', fg: '#fff', ol: '#7a2a04', k: 0 },
    { a: '#6a2aa8', b: '#c02a86', t: 'BERRY', t2: 'STARS', u: 'FIVE FRUITY COLORS', p: 'stars', f: 'com', fg: '#ffe84a', ol: '#2a0a4a', k: 1 },
    { a: '#5a2c14', b: '#2c1408', t: 'COCOA', t2: 'MOONS', u: 'CRUNCHY CHOCOLATE CEREAL', p: 'moons', f: 'arch', fg: '#ffd9a0', ol: '#1a0a04', k: 2 },
    { a: '#1c4a86', b: '#0c2a58', t: 'MARLOW\u2019S', t2: 'BRAN & RAISIN', u: 'HIGH FIBER', p: 'flakes', f: 'bit', fg: '#fff', ol: '#0a1c3a', k: 3 },
    { a: '#d8281a', b: '#a0120c', t: 'CHEESE', t2: 'TILES', u: 'BAKED SNACK CRACKERS', p: 'tiles', f: 'arch', fg: '#ffd21a', ol: '#5a0a04', k: 0 },
    { a: '#e8e2d2', b: '#c8bc9c', t: 'Nonna Lia', t2: 'ELBOWS', u: 'NO. 14 \u00b7 COOKS IN 9 MIN', p: 'pasta', f: 'bit', fg: '#1a4a2a', ol: '#fff', k: 3 },
    { a: '#f4a8c0', b: '#d8507c', t: 'SUNDAY', t2: 'CAKE MIX', u: 'DEVIL\u2019S FOOD', p: 'cake', f: 'com', fg: '#fff', ol: '#8a1a4a', k: 1 },
    { a: '#1a8a50', b: '#0a5a34', t: 'SALTED', t2: 'CRACKERS', u: '4 SLEEVES \u00b7 ORIGINAL', p: 'tiles', q: 42, f: 'anton', fg: '#fff', ol: '#043018', k: 2 }];
  function box(x, y, w, h, d) {
    at(x, y, w, h, 128, 176, () => {
      c.save(); c.beginPath(); c.rect(0, 0, 128, 176); c.clip(); c.fillStyle = lin(0, 0, 0, 176, d.a, d.b); c.fillRect(0, 0, 128, 176);
      if (d.k === 0) { c.save(); c.translate(64, 112); c.fillStyle = '#ffffff24'; for (let i = 0; i < 14; i++) { c.rotate(PI / 7); c.beginPath(); c.moveTo(0, 0); c.lineTo(-17, -170); c.lineTo(17, -170); c.fill(); } c.restore(); }
      else if (d.k === 1) { c.fillStyle = '#ffffff2e'; c.beginPath(); c.moveTo(0, 74); c.bezierCurveTo(40, 40, 80, 110, 128, 66); c.lineTo(128, 100); c.bezierCurveTo(80, 140, 40, 78, 0, 108); c.fill(); }
      else if (d.k === 2) { c.fillStyle = '#ffffff1c'; el(64, 124, 74, 60, '#ffffff1c'); el(64, 124, 58, 46, '#ffffff1c'); }
      else { c.fillStyle = '#0000001c'; c.fillRect(0, 96, 128, 80); c.fillStyle = d.fg; c.fillRect(0, 94, 128, 2.5); }
      const f = F[d.f], s = brand(d.t, 64, 34, 112, 38, f, d.fg, d.ol, d.k === 1 ? -.07 : 0); brand(d.t2, 64, 34 + s * .5 + 13, 108, 24, f, d.k === 3 ? d.fg : '#fff', d.ol, d.k === 1 ? -.07 : 0);
      FOOD[d.p](64, 122, 44, d.q); c.fillStyle = '#0000003c'; c.fillRect(0, 164, 128, 12); small(d.u, 64, 80, 7.2, d.k === 3 && d.a[1] === 'e' ? '#3a3a2a' : '#fff', 116); small('NET WT 14.2 OZ (402 g)', 5, 170, 5, '#ffffffd0', 70, 'left'); c.fillStyle = '#fff'; rr(96, 146, 27, 15, 2); c.fill(); small('2.99', 109.5, 154, 8, '#c8140c', 24);
      c.fillStyle = '#ffffff30'; c.fillRect(0, 0, 128, 1.6); c.fillStyle = '#00000030'; c.fillRect(0, 7, 128, 1); c.fillStyle = lin(0, 0, 128, 0, '#00000048', [.07, '#00000000'], [.2, '#ffffff1c'], [.4, '#00000000'], [.93, '#00000000'], '#00000050'); c.fillRect(0, 0, 128, 176); c.restore();
    });
  }
  const BAGS = [
    { a: '#d81e14', b: '#8a0a08', t: 'BLAZE', u: 'EXTRA HOT', p: 'curls', q: 12, fg: '#ffe01a', ol: '#2a0402', f: 'anton' }, { a: '#f4c81e', b: '#d89a0c', t: 'KETTLE CUT', u: 'SEA SALT', p: 'crisps', q: 46, fg: '#fff', ol: '#8a3a04', f: 'arch' },
    { a: '#1f8a3e', b: '#0c5424', t: 'SOUR CREAM', u: '& ONION CHIPS', p: 'crisps', q: 52, fg: '#fff', ol: '#043016', f: 'arch' }, { a: '#1a1a1e', b: '#050506', t: 'BBQ RIDGES', u: 'SMOKEHOUSE', p: 'crisps', q: 22, fg: '#ff8a2a', ol: '#3a0c02', f: 'anton' },
    { a: '#f07a14', b: '#b84a08', t: 'PUFF\u2019D', u: 'REAL CHEDDAR', p: 'curls', q: 30, fg: '#fff', ol: '#6a2004', f: 'com' }, { a: '#1c58c8', b: '#0c2c7a', t: 'COOL CORN', u: 'TORTILLA CHIPS', p: 'corns', q: 38, fg: '#fff', ol: '#061848', f: 'arch' },
    { a: '#7ac01e', b: '#3c7a08', t: 'LIME TWIST', u: 'CORN CHIPS', p: 'corns', q: 46, fg: '#fff', ol: '#1c4004', f: 'com' }, { a: '#7a2a9a', b: '#46105e', t: 'SWEET HEAT', u: 'CHILI & HONEY', p: 'crisps', q: 16, fg: '#ffd84a', ol: '#260636', f: 'anton' }];
  function bagEdge() { c.beginPath(); c.moveTo(5, 0); for (let i = 0; i <= 20; i++) c.lineTo(5 + i * 5.9, i & 1 ? 2.4 : 0); c.bezierCurveTo(118, 24, 128, 40, 127, 82); c.bezierCurveTo(127, 122, 119, 138, 123, 160); for (let i = 20; i >= 0; i--) c.lineTo(5 + i * 5.9, i & 1 ? 157.6 : 160); c.bezierCurveTo(9, 138, 1, 122, 1, 82); c.bezierCurveTo(0, 40, 10, 24, 5, 0); c.closePath(); }
  function bag(x, y, w, h, d, full) {
    at(x, y, w, h, 128, 160, () => {
      c.save(); if (full) { c.beginPath(); c.rect(0, 0, 128, 160); } else bagEdge(); c.clip(); c.fillStyle = lin(0, 0, 0, 160, d.b, [.14, d.a], [.6, d.a], d.b); c.fillRect(0, 0, 128, 160);
      el(64, 112, 58, 40, '#00000030'); FOOD[d.p](64, 114, 46, d.q); el(64, 52, 60, 25, d.b); el(64, 51, 57, 22, lin(0, 28, 0, 74, d.b, d.a)); brand(d.t, 64, 47, 102, 28, F[d.f], d.fg, d.ol, -.05); small(d.u, 64, 65, 8, '#fff', 90);
      small('NET WT 9 OZ', 8, 151, 5, '#ffffffc8', 60, 'left'); c.fillStyle = '#ffffff46'; for (let k = 0; k < 6; k++) { c.fillRect(0, 3 + k * 2, 128, .8); c.fillRect(0, 146 + k * 2, 128, .6); }
      // light on crinkled foil
      c.globalAlpha = .5; for (let k = 0; k < 15; k++) { const X = rnd(4, 120), Y = pick([rnd(12, 34), rnd(126, 148), rnd(12, 148)]), l = rnd(8, 26), a = rnd(-.5, .5) + (X < 64 ? .3 : -.3); c.strokeStyle = R() < .5 ? '#ffffff70' : '#00000050'; c.lineWidth = rnd(.8, 2.4); c.beginPath(); c.moveTo(X, Y); c.lineTo(X + Math.sin(a) * l, Y + Math.cos(a) * l); c.stroke(); } c.globalAlpha = 1;
      c.fillStyle = lin(0, 0, 128, 0, '#0000006a', [.12, '#00000000'], [.22, '#ffffff4c'], [.34, '#ffffff00'], [.72, '#00000000'], [.80, '#ffffff22'], [.88, '#00000000'], '#00000078'); c.fillRect(0, 0, 128, 160); c.restore();
    });
  }
  const CANS = [
    { a: '#c81c14', b: '#f4f0e4', t: 'TOMATO', u: 'SOUP', h: 4, s: 80, l: 42 }, { a: '#1a1a20', b: '#e8b41a', t: 'BLACK BEANS', u: 'NO SALT ADDED', h: 270, s: 14, l: 14 }, { a: '#f0bc1a', b: '#1a7a34', t: 'SWEET CORN', u: 'WHOLE KERNEL', h: 48, s: 90, l: 56 }, { a: '#8a1c10', b: '#f0a01a', t: 'BIG POT', u: 'CHILI WITH BEANS', h: 14, s: 70, l: 32 },
    { a: '#f08a4a', b: '#fff4e0', t: 'PEACHES', u: 'IN LIGHT SYRUP', h: 30, s: 92, l: 60 }, { a: '#1a5aa8', b: '#e8f2fa', t: 'HARBOR', u: 'CHUNK TUNA', h: 205, s: 40, l: 72 }, { a: '#2a8a34', b: '#f4f8e0', t: 'GREEN BEANS', u: 'CUT \u00b7 TENDER', h: 110, s: 56, l: 38 }, { a: '#e8e0d0', b: '#7a4a24', t: 'COCO MILK', u: 'UNSWEETENED', h: 30, s: 30, l: 88 }];
  function label(x, y, w, h, d) {
    at(x, y, w, h, 128, 92, () => { c.save(); c.beginPath(); c.rect(0, 0, 128, 92); c.clip(); c.fillStyle = d.b; c.fillRect(0, 0, 128, 92); c.fillStyle = lin(0, 0, 0, 46, d.a, d.a); c.fillRect(0, 0, 128, 47); c.fillRect(0, 84, 128, 8); c.fillStyle = '#ffffffb0'; c.fillRect(0, 47, 128, 1.6);
      for (let k = 0; k < 12; k++) ball(64 + rnd(-46, 46), 70 + rnd(-6, 8), rnd(5, 8), d.h, d.s, d.l); const dk = d.a === '#e8e0d0'; brand(d.t, 64, 21, 108, 24, F.arch, dk ? '#5a2c10' : '#fff', dk ? '#fff' : '#0006'); small(d.u, 64, 39, 8, dk ? '#5a2c10' : '#fff', 100); c.restore(); });
  }
  function can(x, y, w, h, d) {
    label(x, y + h * .07, w, h * .86, d); c.fillStyle = lin(x, 0, x + w, 0, '#6a7076', [.25, '#f0f4f6'], [.6, '#a0a8ae'], '#565c62'); c.fillRect(x, y, w, h * .07); c.fillRect(x, y + h * .93, w, h * .07); c.fillStyle = '#0005'; c.fillRect(x, y + h * .065, w, 1);
    c.fillStyle = lin(x, 0, x + w, 0, '#000000a0', [.18, '#00000018'], [.28, '#ffffff66'], [.42, '#ffffff00'], [.7, '#00000020'], '#000000b4'); c.fillRect(x, y, w, h);
  }
  /* plastic bottles: soap, oil, juice. b body, l label, c cap */
  const JUGS = [{ b: '#1c5ad0', l: '#fff', c: '#e8281a', t: 'SUDSO', f: '#1c3aa0' }, { b: '#e8c81a', l: '#1a7a3a', c: '#fff', t: 'LEMON', f: '#fff' }, { b: '#e8ecee', l: '#1a5ab8', c: '#1a5ab8', t: 'BLEACH', f: '#fff' }, { b: '#38a84a', l: '#f4f8e8', c: '#fff', t: 'PINE', f: '#0a5a24' }, { b: '#c03a9a', l: '#fff', c: '#fff', t: 'BLOOM', f: '#9a1a74' }, { b: '#ec7a1a', l: '#fff', c: '#1c5ad0', t: 'BRIGHT', f: '#d84a08' }];
  function jug(x, y, w, h, d) {
    at(x, y, w, h, 60, 150, () => { const body = () => { c.beginPath(); c.moveTo(22, 14); c.lineTo(38, 14); c.bezierCurveTo(40, 34, 57, 34, 57, 56); c.lineTo(57, 142); c.quadraticCurveTo(57, 149, 50, 149); c.lineTo(10, 149); c.quadraticCurveTo(3, 149, 3, 142); c.lineTo(3, 56); c.bezierCurveTo(3, 34, 20, 34, 22, 14); c.closePath(); }; body(); c.fillStyle = d.b; c.fill(); c.save(); body(); c.clip(); c.fillStyle = d.l; rr(7, 62, 46, 70, 5); c.fill(); c.fillStyle = d.f; el(30, 88, 21, 13, d.f); brand(d.t, 30, 88, 38, 15, F.arch, d.l === '#fff' ? '#fff' : d.l, null, -.08); lines(13, 108, 34, 4, d.f + '90', 5); c.fillStyle = lin(0, 0, 60, 0, '#00000070', [.16, '#00000000'], [.26, '#ffffff80'], [.36, '#ffffff00'], [.75, '#00000010'], '#00000080'); c.fillRect(0, 0, 60, 150); c.restore(); c.fillStyle = lin(18, 0, 42, 0, '#0006', [.3, '#fff8'], '#0006'); c.fillStyle = d.c; rr(19, 0, 22, 16, 2); c.fill(); c.fillStyle = lin(19, 0, 41, 0, '#0000006a', [.3, '#ffffff70'], [.6, '#00000000'], '#0000006a'); c.fillRect(19, 0, 22, 16); });
  }
  /* drinks: clear bottle or can. b liquid, l label */
  const DRINKS = [{ b: '#2a0f08', l: '#c8140e', c: '#c8140e', t: 'FIZZ', f: '#fff' }, { b: '#cfe8b8', l: '#1a9a3a', c: '#1a9a3a', t: 'LIMON', f: '#ffe84a' }, { b: '#f08a14', l: '#1c4ab0', c: '#f08a14', t: 'ORANJO', f: '#fff' }, { b: '#5a1a78', l: '#e8c81a', c: '#5a1a78', t: 'GRAPE', f: '#4a1068' }, { b: '#d4ecf6', l: '#2a86d0', c: '#fff', t: 'SPRING', f: '#fff', w: 1 }, { b: '#a8581a', l: '#f4e8c8', c: '#e8b01a', t: 'SWEET T', f: '#7a3408' }, { b: '#f06a7a', l: '#fff', c: '#d8203a', t: 'BERRY', f: '#c81a3a' }, { b: '#f4c23a', l: '#e84a1a', c: '#2a8a3a', t: 'MANGO', f: '#fff' }];
  function drink(x, y, w, h, d) {
    at(x, y, w, h, 40, 130, () => { const body = () => { c.beginPath(); c.moveTo(14, 10); c.lineTo(26, 10); c.bezierCurveTo(27, 28, 38, 30, 38, 48); c.lineTo(38, 122); c.quadraticCurveTo(38, 129, 32, 129); c.lineTo(8, 129); c.quadraticCurveTo(2, 129, 2, 122); c.lineTo(2, 48); c.bezierCurveTo(2, 30, 13, 28, 14, 10); c.closePath(); }; body(); c.fillStyle = d.w ? '#dff0f8' : lin(0, 20, 0, 30, '#e8eef0', d.b); c.fill(); c.save(); body(); c.clip(); c.fillStyle = d.l; c.fillRect(0, 56, 40, 38); c.fillStyle = '#ffffff50'; c.fillRect(0, 56, 40, 1.5); c.fillRect(0, 92.5, 40, 1.5); c.save(); c.translate(20, 75); c.rotate(-PI / 2 + PI / 2); brand(d.t, 0, 0, 34, 13, F.anton, d.f, d.f === '#fff' ? '#0005' : null, -.12); c.restore(); c.fillStyle = lin(0, 0, 40, 0, '#00000080', [.14, '#00000000'], [.24, '#ffffffa8'], [.34, '#ffffff10'], [.68, '#00000000'], [.80, '#ffffff40'], [.86, '#00000000'], '#00000088'); c.fillRect(0, 0, 40, 130); c.restore(); c.fillStyle = d.c; rr(13, 0, 14, 11, 1.5); c.fill(); c.fillStyle = lin(13, 0, 27, 0, '#0000006a', [.3, '#ffffff70'], [.6, '#00000000'], '#0000006a'); c.fillRect(13, 0, 14, 11); });
  }
  const TINS = [{ a: '#c8140e', b: '#7a0806', t: 'FIZZ', f: '#fff' }, { a: '#0c0c10', b: '#1c1c22', t: 'VOLTA', f: '#b8f23a' }, { a: '#1a8a3a', b: '#0a5a20', t: 'LIMON', f: '#ffe84a' }, { a: '#e8ecf0', b: '#a8b4c0', t: 'ZERO', f: '#c8140e' }, { a: '#e87a10', b: '#a84a04', t: 'ORANJO', f: '#fff' }, { a: '#1c3aa8', b: '#0c1c6a', t: 'BOLT', f: '#fff' }];
  function tin(x, y, w, h, d) { at(x, y, w, h, 40, 78, () => { c.fillStyle = lin(4, 0, 36, 0, '#7a8086', [.3, '#fff'], '#6a7076'); rr(4, 0, 32, 8, 3); c.fill(); c.fillStyle = lin(0, 4, 0, 78, d.a, d.b); rr(1, 5, 38, 72, 5); c.fill(); c.save(); rr(1, 5, 38, 72, 5); c.clip(); c.save(); c.translate(20, 42); c.rotate(-1.25); brand(d.t, 0, 0, 60, 24, F.anton, d.f, '#0004'); c.restore(); c.fillStyle = lin(0, 0, 40, 0, '#0000008c', [.16, '#00000010'], [.27, '#ffffff8c'], [.40, '#ffffff08'], [.72, '#00000018'], '#0000009c'); c.fillRect(0, 0, 40, 78); c.restore(); }); }

  /* ---------- whole shelves: a dark back row, then the front row, close together like in a shop ---------- */
  function shelf(w, h, fn, back = .88) {
    c.fillStyle = lin(0, 0, 0, h, '#0a0a0b', '#1a1917'); c.fillRect(0, 0, w, h); let x = -6; while (x < w) x += fn(x + 5, h * (1 - back) - 2, back) + 1; c.fillStyle = lin(0, 0, 0, h, '#000000c8', '#00000078'); c.fillRect(0, 0, w, h);
    x = 1; while (x < w - 4) x += fn(x, 0, 1) + 1.5; c.fillStyle = lin(0, 0, 0, h, '#00000070', [.16, '#00000000'], [.9, '#00000000'], '#00000060'); c.fillRect(0, 0, w, h);
  }
  function draw(put, fonts, rng) {
    F = fonts; R = rng; const P = 6, go = (n, x, y, w, h, fn) => put(n, P, x, y, w, h, (q, W, H) => { c = q; fn(W, H); });
    BOXES.forEach((d, i) => go('box' + i, i * 128, 0, 128, 176, (w, h) => box(0, 0, w, h, d)));
    BAGS.forEach((d, i) => go('bag' + i, i * 128, 176, 128, 156, (w, h) => bag(0, 0, w, h, d, true)));
    CANS.forEach((d, i) => go('can' + i, i * 128, 332, 128, 92, (w, h) => label(0, 0, w, h, d)));
    // the same product stands three or four times side by side
    let left = 0, cur = null; const run = (a, lo, hi) => { if (left-- <= 0) { cur = pick(a); left = Math.floor(rnd(lo, hi)); } return cur; };
    go('goods0', 512, 424, 512, 150, (w, h) => shelf(w, h, (x, dy, k) => { const d = run(BOXES, 1, 4), W = 84 * k, H = (124 + BOXES.indexOf(d) % 3 * 8) * k; box(x, h - dy - H, W, H, d); return W; }));
    left = 0; go('goods1', 512, 574, 512, 150, (w, h) => shelf(w, h, (x, dy, k) => { const d = run(BAGS, 1, 4), W = 92 * k, H = 126 * k; bag(x, h - dy - H, W, H, d); return W - 5; }));
    left = 0; go('goods2', 512, 724, 512, 150, (w, h) => shelf(w, h, (x, dy, k) => { const d = run(JUGS, 2, 5), W = 48 * k, H = (112 + JUGS.indexOf(d) % 3 * 9) * k; jug(x, h - dy - H, W, H, d); return W; }));
    left = 0; go('goods3', 512, 874, 512, 150, (w, h) => shelf(w, h, (x, dy, k) => { const d = run(CANS, 2, 5), W = 40 * k, H = 56 * k; for (let i = 0; i < 2; i++) can(x, h - dy - H * (i + 1), W, H, d); return W; }));
    for (let q = 0; q < 2; q++) go('cool' + q, q * 256, 424, 256, 576, (w, h) => {
      c.fillStyle = lin(0, 0, w, 0, '#c4d4de', '#f4fafc', '#c4d4de'); c.fillRect(0, 0, w, h); const n = 6, g = h / n;
      for (let i = 0; i < n; i++) { const y = i * g, tall = q ? i < 4 : i % 3 !== 2, set = tall ? DRINKS : TINS; c.fillStyle = lin(0, y, 0, y + g, '#5a6a74', '#c8d6de'); c.fillRect(0, y, w, g - 9); left = 0; const f = (x, k, dy) => { const d = run(set, 3, 5), W = (tall ? 25 : 27) * k, H = (tall ? 80 : 52) * k; (tall ? drink : tin)(x, y + g - 9 - dy - H, W, H, d); if (!tall && H < 40) return W; return W; }; for (let x = -4; x < w; x += f(x, .9, 7) + 1); c.fillStyle = '#0a1a24a0'; c.fillRect(0, y, w, g - 9); left = 0; for (let x = 2; x < w - 10; x += f(x, 1, 0) + 1.4); c.fillStyle = lin(0, y, 0, y + g, '#00000078', [.2, '#00000000'], '#00000000'); c.fillRect(0, y, w, g - 9);
        c.fillStyle = lin(0, y + g - 9, 0, y + g, '#f4f6f8', '#8a949c'); c.fillRect(0, y + g - 9, w, 9); for (let k = 0; k < 5; k++) { const x = 8 + k * 51; c.fillStyle = k % 2 ? '#ffe14a' : '#fff'; c.fillRect(x, y + g - 8.5, 26, 8); small(pick(['1.99', '2.49', '2/$3', '.99', '3.29']), x + 13, y + g - 4.2, 7, '#a0120c', 24); } }
    });
    go('tags', 0, 1000, 512, 24, (w, h) => { c.fillStyle = '#d8d4c8'; c.fillRect(0, 0, w, h); c.fillStyle = lin(0, 0, 0, h, '#ffffff90', '#00000040'); c.fillRect(0, 0, w, h); for (let x = 5; x < w - 40; x += rnd(44, 66)) { c.fillStyle = R() < .3 ? '#ffe01a' : '#fbfbf6'; c.fillRect(x, 2.5, 36, 19); small(pick(['1.99', '3.49', '.79', '2.29', '4.99', '1.29', '5.49', '2/$5']), x + 13, 12.5, 11, '#111', 22); c.fillStyle = '#111'; for (let k = 0; k < 7; k++) c.fillRect(x + 26 + k * 1.2, 5, rnd(.4, .9), 14); } });
    left = 0; cur = null;
  }
  /* colour of the sides of each pack */
  const side = n => { const i = +n.slice(-1); return n[0] === 'b' && n[1] === 'o' ? BOXES[i].b : n[0] === 'b' ? BAGS[i].b : CANS[i].a; };
  return { draw, side, N: 8 };
})();
