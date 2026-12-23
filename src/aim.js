/* aim: pointing a gun, on foot or with one hand from the scooter. AIM raises it and you aim by yourself (free aim). Two quick taps on AIM:
   auto aim, it locks on to somebody, stays with them and goes on to the next one after you. FIRE shoots. With the gun down it shoots from the
   hip: no aiming, straight ahead of the camera and a lot less exact. Nothing ever shoots by itself.
   Keeps where you point, the lock, how far shots spread and kick, puts the camera over your shoulder, and works out what
   a bullet really runs into: a head, a body, legs, a wall, a car or the ground.
   Locked on, a drag up or down moves the aim between head, body and legs; a pull to the side goes to the next person or breaks the lock. */
G.aim = (function () {
  const cl = G.clamp, sm = G.smooth, lerp = G.lerp, PI = Math.PI, RAD = PI / 180, R = Math.random;
  const P = () => G.player.S, gun = () => { const c = G.combat, w = c.W[c.inv.cur]; return w.mag ? w : null; };
  const held = () => !!(G.look && G.look.active);   // a finger is on the look pad
  const skill = () => G.tricks && G.tricks.st && G.tricks.st.sk.aim != null ? G.tricks.L('aim') : 0;
  /* auto: auto aim is on. tapT: seconds since AIM was pressed, drop: it goes down unless a second tap comes. hip: seconds left with the gun at the hip, hu: 0..1 how far it is up there.
     mid: the crosshair is the middle of the picture */
  const HIP = 1.0, A = { on: false, auto: false, tapT: 9, drop: false, hip: 0, hu: 0, ok: false, mid: true, k: 0, up: 0, t: 0, yaw: 0, pitch: 0, ry: 0, rp: 0, lock: null, lockT: 0, oy: 0, ox: 0, high: false, lost: 0, gone: 0, chk: 0, who: null, part: '', far: 40, point: [0, 0, 0], aimed: 0, on1: null,
    z2: 0, zk: 0, bloom: 0, spread: .02, duck: false, low: 0, tuck: false, pop: 0, side: .5, dist: 2, scope: 0, fov: .8, still: 9, slow: false, ride: false, behind: 0, pend: false, blocked: false, via: null, latch: false };

  /* ---------- people as something to hit ---------- */
  /* a police car that is after you counts too (traffic cars have a route, pts) */
  const foe = o => o.pts ? !!o.mark || !!o.unit && !o.flat && G.combat.st.wanted : !!o.kind && (!!o.bad || o.state === 'hostile' || (o.kind === 'cop' && o.state === 'chase' && G.combat.st.wanted));
  const live = o => o.pts ? !o.flat : o.out !== undefined ? !o.out && !o.gone : !!o.active && o.state !== 'out' && o.state !== 'down';
  function each(f) { for (const q of G.combat.fighters) if (live(q)) f(q); for (const q of G.peds.list) if (live(q)) f(q); }
  /* everybody you can lock on to: people, and the police cars chasing you */
  function all(f) { each(f); const w = gun(); if (w && w.rocket) { const p = P(); for (const c of G.traffic.cars) if (Math.abs(c.x - p.x) < 80 && Math.abs(c.z - p.z) < 80) f(c); } else for (const c of G.traffic.cars) if (c.mark || (c.unit && !c.flat && G.combat.st.wanted)) f(c); }   // a rocket will take any car
  /* where their head, neck, hips and feet are: in the pose they were just drawn in, or standing straight if they were not */
  function body(o) {
    if (o.pts) return { s: 1, head: [o.x, 1.18, o.z], neck: [o.x, .98, o.z], hip: [o.x, .5, o.z], foot: [o.x, .05, o.z] };
    const s = o.look && o.look.s || 1, y = o.y != null ? o.y : .16, a = o._a;
    if (a && a.hc && (G.frameN || 0) - a.f < 5 && Math.abs(o.x - a.x) + Math.abs(o.z - a.z) < 1) { const dx = o.x - a.x, dz = o.z - a.z, m = q => [q[0] + dx, q[1], q[2] + dz]; return { s, head: m(a.hc), neck: m(a.nk), hip: m(a.w0), foot: [o.x, y, o.z] }; }
    const q = o.low || 0; return { s, head: [o.x, y + (1.69 - .66 * q) * s, o.z], neck: [o.x, y + (1.46 - .63 * q) * s, o.z], hip: [o.x, y + (.93 - .47 * q) * s, o.z], foot: [o.x, y, o.z] };
  }
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  /* the point k picks on somebody: 0 the chest, 1 the head, -1 the legs */
  function spot(B, k) { const c = mix(B.hip, B.neck, .64); return k >= 0 ? mix(c, B.head, k) : mix(c, mix(B.foot, B.hip, .5), -k); }
  /* how close a line (from o, unit direction d) comes to the segment a-b, and how far along the line that is */
  function near(o, d, a, b) {
    const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], rx = a[0] - o[0], ry = a[1] - o[1], rz = a[2] - o[2], de = d[0] * ex + d[1] * ey + d[2] * ez, ee = ex * ex + ey * ey + ez * ez, dr = d[0] * rx + d[1] * ry + d[2] * rz, er = ex * rx + ey * ry + ez * rz, den = ee - de * de;
    const u = den > 1e-9 ? cl((de * dr - er) / den, 0, 1) : 0, t = Math.max(0, dr + de * u), x = o[0] + d[0] * t - a[0] - ex * u, y = o[1] + d[1] * t - a[1] - ey * u, z = o[2] + d[2] * t - a[2] - ez * u; return [Math.hypot(x, y, z), t];
  }

  /* ---------- what a straight line runs into ---------- */
  const ROOF = { van: 2.1, box: 2.5, amb: 2.2, suv: 1.2, pickup: 1.2 };
  /* walls, parked and moving cars, the ground: { t, n, k, ref } or null */
  function world(o, d, L) {
    let best = null, max = L; const C = G.city, put = (q, k, ref) => { if (q && q.t < max) { max = q.t; best = { t: q.t, n: q.n, k, ref }; } }, c = C.ray(o, d, L); if (c) put(c, c.b.k, c.b);
    for (const b of G.extraSolids ? G.extraSolids() : []) put(C.slab(o, d, b.x0, b.z0, b.x1, b.z1, b.k === 'car' ? C.GLASS : b.h, max), b.k, b);
    for (const q of G.traffic.cars) {
      const dx = q.x - o[0], dz = q.z - o[2]; if (Math.abs(dx) > max + 4 || Math.abs(dz) > max + 4) continue; const s = Math.sin(q.h), k = Math.cos(q.h);
      put(C.slab([-dx * k + dz * s, o[1], -dx * s - dz * k], [d[0] * k - d[2] * s, d[1], d[0] * s + d[2] * k], -q.W / 2, -q.L / 2, q.W / 2, q.L / 2, ROOF[q.type] || C.GLASS, max), 'car', q);
    }
    if (d[1] < -1e-6 && o[0] < -1500) put({ t: o[1] / -d[1], n: 2 }, 'floor', null); else if (d[1] < -1e-6) { const t = (o[1] - .08) / -d[1], x = o[0] + d[0] * t, z = o[2] + d[2] * t, c = C.coast; if (c && c.x1 && (x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1)) put({ t: (o[1] - c.y) / -d[1], n: 2 }, 'water', null); else put({ t, n: 2 }, 'ground', null); } return best;
  }
  /* the same with people in it: { t, p, who, part, k, ref, n } */
  function trace(o, d, L, skip) {
    const w = world(o, d, L), hit = { t: w ? w.t : L, who: null, part: '', k: w ? w.k : '', ref: w && w.ref, n: w ? w.n : 0 }, h2 = d[0] * d[0] + d[2] * d[2];
    each(q => {
      if (q === skip) return; const rx = q.x - o[0], rz = q.z - o[2]; if (h2 > .02) { const u = (rx * d[0] + rz * d[2]) / h2; if (u < -1 || u > hit.t + 2) return; const x = rx - d[0] * u, z = rz - d[2] * u; if (x * x + z * z > 1.2) return; }
      const B = body(q), h = near(o, d, B.head, B.head), t = near(o, d, B.neck, B.hip), l = near(o, d, B.hip, B.foot), part = h[0] < .15 * B.s ? 'head' : t[0] < .23 * B.s ? 'body' : l[0] < .19 * B.s ? 'legs' : ''; if (!part) return;
      const at = Math.max(.05, (part === 'head' ? h : part === 'body' ? t : l)[1] - .13); if (at < hit.t) Object.assign(hit, { t: at, who: q, part, k: 'person', ref: null, n: 0 });
    });
    if (hit.k === 'car' && hit.ref && (hit.ref.mark || (hit.ref.unit && !hit.ref.flat))) { hit.who = hit.ref; hit.part = 'body'; }
    hit.p = [o[0] + d[0] * hit.t, o[1] + d[1] * hit.t, o[2] + d[2] * hit.t]; return hit;
  }
  /* nothing solid between two points (the last slack metres do not count) */
  function clear(a, b, slack = .3) { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l = Math.hypot(x, y, z); return l < .6 || !world(a, [x / l, y / l, z / l], l - slack); }

  /* ---------- the aim line: starts beside your head and goes through the middle of the screen ---------- */
  const eyeY = () => { const p = P(); return p.y + (p.lift || 0) + lerp(1.57, 1.36, A.low); };   // ducking, you still see over a car
  const right = yaw => [-Math.cos(yaw), 0, Math.sin(yaw)];
  function line() { const p = P(), yaw = A.yaw + A.ry, pit = A.pitch + A.rp, r = right(yaw), c = Math.cos(pit); return { o: [p.x + r[0] * A.side, eyeY(), p.z + r[2] * A.side], d: [Math.sin(yaw) * c, Math.sin(pit), Math.cos(yaw) * c], r }; }
  /* where the gun is, for walls that are in its way but not in yours */
  function gunAt(low = A.low) { const p = P(), r = right(A.ride ? p.h : A.yaw); if (A.ride) return [p.x + r[0] * .22, p.y + 1.44, p.z + r[2] * .22]; return [p.x + r[0] * .2, p.y + (p.lift || 0) + lerp(1.45, 1.0, low), p.z + r[2] * .2]; }
  /* a pole or a corner can be in the way of the camera but not of the gun: then the shot goes straight from the gun to whoever is locked */
  function toLock() { const o = gunAt(0), T = spot(body(A.lock), A.high ? Math.max(A.oy, 1) : A.oy), v = [T[0] - o[0], T[1] - o[1], T[2] - o[2]], l = Math.hypot(...v); return l > .5 ? { o, d: v.map(q => q / l), r: right(Math.atan2(v[0], v[2])) } : null; }
  /* 2 you can hit their body from here, 1 only their head, 0 nothing */
  function seen(o) { const g = gunAt(0), B = body(o); if (o.pts) return clear(g, spot(B, 0), 2.8) ? 2 : 0; return clear(g, spot(B, 0)) ? 2 : clear(g, B.head) ? 1 : 0; }

  /* ---------- the lock ---------- */
  /* the best person to lock on to. side: only to the right (1) or left (-1) of the aim. foes: nobody else. near: only if almost on them already */
  function find(o = {}) {
    const p = P(), w = gun(); if (!w) return null; let best = null, bs = 1e9; const yaw = o.side && o.skip ? Math.atan2(o.skip.x - p.x, o.skip.z - p.z) : A.ride && G.camYaw != null ? G.camYaw : A.yaw, range = Math.min(w.scope ? 150 : 75, w.range * 1.1), foes = o.foes || (o.side && G.combat.fighters.concat(G.combat.st.wanted ? G.traffic.cars.filter(c => c.unit) : []).some(f => f !== o.skip && live(f) && foe(f) && Math.hypot(f.x - p.x, f.z - p.z) < range));
    all(q => {
      if (q === o.skip) return; const f = foe(q); if (foes && !f) return; const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d > range || d < .4) return; const off = G.angDiff(yaw, Math.atan2(dx, dz)), a = Math.abs(off);
      if (o.side && (off * o.side > -.015 || a > 1.35)) return; if (!o.side && a > (o.near ? (f ? .105 : .032) : o.cone || (f ? 1.1 : .24))) return;
      const sc = a * 2 + d * .02 - (f ? .9 : 0) - (w.rocket && q.pts ? .25 : 0); if (sc >= bs || !seen(q)) return; bs = sc; best = q;
    });
    return best;
  }
  function lockOn(o) { if (o && o !== A.lock) G.audio && G.audio.lock && G.audio.lock(); A.lock = o || null; A.lockT = 0; A.ox = A.oy = 0; A.high = false; A.lost = A.gone = A.chk = 0; }
  /* what Settings say about auto aim. 0: two taps on AIM, 1: always, 2: never */
  const mode = () => G.settings && G.settings.autoaim || 0;
  /* the gun comes up, pointing where you are looking */
  function raise(auto) {
    if (!gun()) return; const c = G.cam; Object.assign(A, { on: true, auto: false, drop: false, hip: 0, hu: 0, t: 0, pend: false, latch: !!G.input.run, still: 9, bloom: 0 }); A.yaw = G.camYaw != null ? G.camYaw : P().h; A.pitch = c ? -c.pitch * .8 - .03 : 0; A.lock = null;
    if (auto || mode() === 1) assist(true); if (G.audio && G.audio.raise) G.audio.raise();
  }
  /* auto aim on or off. On, it takes the best target there is: somebody who is after you comes first, even behind your back. With nobody there it waits for somebody */
  function assist(on) {
    if (on && mode() === 2) return; A.auto = !!on; A.lock = null; const n = on && (find({ foes: true }) || find({ foes: true, cone: A.ride ? 1.9 : PI }) || find()); if (n) lockOn(n); else if (G.audio && G.audio.click) G.audio.click();
  }
  function lower() { A.z2 = 0; A.on = false; A.auto = A.drop = false; A.lock = null; A.pend = false; A.duck = A.tuck = false; A.pop = 0; A.who = null; A.part = ''; if (G.cam) G.cam.pitch = cl(-A.pitch * .5, -.3, .5); }
  /* the look pad (and drags that start on AIM or FIRE) come here while the gun is up */
  function look(dx, dy) {
    A.still = 0; const s = G.settings && G.settings.aimSpeed || 1;
    if (A.lock) {
      A.oy = cl(A.oy - dy * s / 64, -1, 1.06); if (Math.abs(dy) > Math.abs(dx)) A.ox *= .85; A.ox += dx * s;
      if (Math.abs(A.ox) > 56) { const n = find({ side: Math.sign(A.ox), skip: A.lock }); if (n) lockOn(n); else { A.lock = null; A.ox = 0; } }
    } else { const k = .0047 * s * A.fov / .8 * (A.slow ? .72 : 1); A.yaw -= dx * k; A.pitch = cl(A.pitch - dy * k * .9, -.95, .8); }
  }
  /* a tap on the screen. two: the second of two quick ones. On somebody it locks on to them and raises the gun if it was down (while auto aim is on,
     a single tap is enough to change over to them), anywhere else it turns auto aim on or off */
  function tap(x, y, cam, two) {
    const w = gun(), p = P(); if (!w || (A.ride && w.long) || p.fall > 0 || mode() === 2 || !(two || (A.on && A.auto))) return false; let best = null, bd = 58;
    all(q => { if (Math.hypot(q.x - p.x, q.z - p.z) > w.range * 1.1) return; const B = body(q), a = G.R.project(cam, B.head), b = G.R.project(cam, B.foot); if (!a || !b) return; const vx = b[0] - a[0], vy = b[1] - a[1], u = cl(((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy || 1), 0, 1), d = Math.hypot(x - a[0] - vx * u, y - a[1] - vy * u) - (foe(q) ? 14 : 0); if (d < bd && seen(q)) { bd = d; best = q; } });
    if (!best) { if (two && A.on) assist(!A.auto); return !!(two && A.on); } if (!A.on) raise(false); A.auto = true; A.drop = false; lockOn(best); return true;
  }
  /* FIRE with the gun down. True when it can go off from the hip (combat.js pulls the trigger once hu is up) */
  function hip() { if (A.on || !A.ok) return false; if (A.hip <= 0) { A.t = 0; A.bloom = 0; } A.hip = HIP; return true; }
  /* from the hip: level, where the camera looks. Up and down it helps, onto whoever is right in front of you, and a hair to the side if they are after you */
  function blind(dt, p, w, ride) {
    const g = gunAt(); if (!ride) g[1] = p.y + (p.lift || 0) + 1.12; const c = G.cam; let yaw = G.camYaw != null ? G.camYaw : p.h, pit = c && !ride ? cl(-(c.pitch || 0) * .8, -.4, .4) : 0, T = null, bs = 1e9; if (ride) yaw = p.h + cl(G.angDiff(p.h, yaw), -2.2, 2.2);
    all(q => { const dx = q.x - g[0], dz = q.z - g[2], d = Math.hypot(dx, dz), off = G.angDiff(yaw, Math.atan2(dx, dz)), side = Math.abs(Math.sin(off)) * d; if (d > w.range || d < .4 || Math.abs(off) > 1.2 || side > (q.pts ? 1.2 : .4) + d * .035 || d + side * 5 >= bs) return; bs = d + side * 5; T = q; });
    if (T) { const t = spot(body(T), 0), x = t[0] - g[0], z = t[2] - g[2]; pit = Math.atan2(t[1] - g[1], Math.max(.5, Math.hypot(x, z))); if (foe(T)) yaw += cl(G.angDiff(yaw, Math.atan2(x, z)), -.045, .045); }
    const q = 1 - Math.exp(-dt * 30); if (A.hu < .2) { A.yaw = yaw; A.pitch = pit; } A.yaw += G.angDiff(A.yaw, yaw) * q; A.pitch += (pit - A.pitch) * q; point(p, w, g);
    A.spread += ((w.sp * 2.2 + 2.1 + Math.abs(p.v) * (ride ? .12 : .4) + A.bloom * 1.2) * (1 - skill() * .04) * RAD - A.spread) * Math.min(1, dt * 20);
  }
  /* the gun at g points along yaw and pitch: what is there */
  function point(p, w, g) {
    const y = A.yaw + A.ry, t = A.pitch + A.rp, c = Math.cos(t), d = [Math.sin(y) * c, Math.sin(t), Math.cos(y) * c], h = trace(g, d, w.range * 1.2); A.via = { o: g, d, r: right(y) }; A.far = h.t; A.who = h.who; A.part = h.part; A.point = h.p; A.blocked = A.slow = false; p.aimH = y; p.aimP = t;
  }

  function update(dt) {
    const p = P(), c = G.combat, inp = G.input, st = c.st, w = gun(), ride = p.mode === 'ride', ok = !!w && p.fall <= 0 && !st.outcome && !p.cuffed && (ride ? !w.long && !p.rail && !(p.air && p.airT > .5) : !p.flight);
    A.ok = ok; if (A.ride !== ride) { if (A.on) lower(); A.ride = ride; A.up = A.k = A.hip = A.hu = 0; }
    // AIM: one tap up, one tap down again. Two quick ones: auto aim on or off. Going down waits for a possible second tap, and a drag that starts on the button is not a tap
    A.tapT += dt; if (inp.aimDrop) { inp.aimDrop = false; if (A.on) lower(); }
    if (inp.aimTap) { inp.aimTap = false; const two = A.tapT < .36; A.tapT = two ? 9 : 0; if (!A.on) { if (ok) raise(two); } else if (two && mode() !== 2) { A.drop = false; assist(!A.auto); } else A.drop = true; }
    if (A.drop) { if (inp.aimDrag) A.drop = false; else if (!inp.aimHeld && A.tapT > .34) lower(); }
    if (inp.duckTap) { inp.duckTap = false; if (A.on && !ride) A.duck = !A.duck; }
    if (!inp.run) A.latch = false; if (A.on && (!ok || (inp.run && !A.latch))) lower();
    A.pop = Math.max(0, A.pop - dt); A.low += ((A.on && A.duck && A.pop <= 0 ? 1 : 0) - A.low) * Math.min(1, dt * (A.pop > 0 ? 13 : 10)); if (A.low < .004) A.low = 0; p.low = A.low;
    A.up = cl(A.up + (A.on ? dt / .2 : -dt / .24), 0, 1); A.k = cl(A.k + (A.on && !ride ? dt / .22 : -dt / .3), 0, 1); A.bloom *= Math.exp(-dt * 5); A.rp *= Math.exp(-dt * 8); A.ry *= Math.exp(-dt * 8);
    A.scope = cl(A.scope + (A.on && w && w.scope && A.up >= 1 && st.reload <= 0 ? dt / .16 : -dt / .12), 0, 1);
    if (A.hip > 0) { A.hip -= dt; if (!ok || A.on || (inp.run && !inp.fire && !A.pend && A.hip < HIP - .3)) A.hip = 0; } A.hu = cl(A.hu + (A.hip > 0 ? dt / .1 : -dt / .2), 0, 1); p.hip = A.hip > 0 && !ride;
    if (!A.on) { A.mid = false; A.t += dt; if (A.hip > 0) blind(dt, p, w, ride); return; } A.t += dt; const was = A.still; A.still += dt; A.mid = !ride || !A.lock;
    if (A.lock) {
      A.lockT += dt; if (A.still > .1 && !held()) A.ox *= Math.exp(-dt * 9);
      if (!live(A.lock)) { if ((A.gone += dt) > .34) { const n = A.auto && find({ foes: true, cone: 1.4, skip: A.lock }); if (n) lockOn(n); else A.lock = null; } }   // down: a beat, then on to the next one after you
      else if ((A.chk -= dt) <= 0) { A.chk = .1; const v = seen(A.lock), d = Math.hypot(A.lock.x - p.x, A.lock.z - p.z); A.high = v === 1; A.lost = v ? 0 : A.lost + .1; if (A.lost > .9 || d > w.range * 1.25) { const n = find({ foes: true, skip: A.lock }); if (n) lockOn(n); else A.lock = null; } }
    } else if (A.auto && !held() && ((was < .06 && A.still >= .06) || (was < .7 && A.still >= .7) || (A.still > .7 && Math.floor(was * 4) !== Math.floor(A.still * 4)))) { const n = find(A.still < .7 ? { near: true } : { foes: true, cone: ride ? 1.2 : .62 }); if (n) lockOn(n); }   // let go near somebody and it takes hold; keep still and it finds whoever is after you
    if (ride) { drive(dt, p, w); return; }
    // turn onto the part of them you picked
    if (A.lock) {
      if (A.still > .12 && !held()) { const n = A.oy > .5 ? 1 : A.oy < -.5 ? -1 : 0; A.oy += (n - A.oy) * Math.min(1, dt * 12); }
      const T = spot(body(A.lock), A.high ? Math.max(A.oy, 1) : A.oy), dx = T[0] - p.x, dz = T[2] - p.z, D = Math.max(.5, Math.hypot(dx, dz)), q = 1 - Math.exp(-dt * lerp(12, 75, sm(.14, .42, A.lockT)));
      A.yaw += G.angDiff(A.yaw, Math.atan2(dx, dz) + Math.asin(cl(A.side / D, -.8, .8)) - A.ox * .0008) * q; A.pitch += (Math.atan2(T[1] - eyeY(), Math.sqrt(Math.max(.1, D * D - A.side * A.side))) - A.rp * .5 - A.pitch) * q;
    }
    // what is under the crosshair, and turn to face it
    let L = line(), h = trace(L.o, L.d, w.range * 1.3); A.via = null; if (A.lock && h.who !== A.lock) { const v = toLock(), q = v && trace(v.o, v.d, w.range * 1.3); if (q && q.who === A.lock) { h = q; A.via = v; } }
    A.far = h.t; A.who = h.who; A.part = h.part; A.point = h.p; A.slow = !A.lock && !!h.who && foe(h.who);
    const wall = low => { const g = gunAt(low), x = h.p[0] - g[0], y = h.p[1] - g[1], z = h.p[2] - g[2], l = Math.hypot(x, y, z) || 1, b = l > .5 && world(g, [x / l, y / l, z / l], l - .35); return b && b.t < l - .8 ? b.t : 0; };
    A.blocked = !!wall(0); if (!A.duck) A.tuck = false; else if (A.pop <= 0 && A.low > .5) { const t = wall(1); A.tuck = !A.blocked && t > 0 && t < 4; }   // tuck: there is something low right in front to hide behind
    if (h.who && h.who === A.on1) A.aimed += dt; else { A.on1 = h.who; A.aimed = 0; }
    { const x = h.p[0] - p.x, z = h.p[2] - p.z, d = Math.hypot(x, z); p.aimH = d > 1.5 ? Math.atan2(x, z) : A.yaw; p.aimP = cl(Math.atan2(h.p[1] - eyeY() + .12, Math.max(d, .8)), -.9, .9); }
    // how far off a shot can go right now: the gun, moving, shooting fast, and not having settled yet
    const mv = Math.abs(p.v), want = (w.sp * (1 + 1.3 * (1 - sm(.05, .5, A.t))) + (w.scope ? 2.2 * (1 - A.scope) : 0) + mv * (w.scope ? 1.1 : .55) + A.bloom) * (1 - .32 * A.low) * (1 - skill() * .04) * RAD; A.spread += (want - A.spread) * Math.min(1, dt * 16);
  }
  /* from the scooter: one arm out, pointing at whoever is locked, or at what is in the middle of the picture. It has to stay in front of you or beside you */
  function drive(dt, p, w) {
    const g = gunAt(), hold = A.lock && live(A.lock), cam = G.cam; let yaw = G.camYaw != null ? G.camYaw : p.h, pit = 0;
    if (hold) { if (A.still > .12 && !held()) { const n = A.oy > .5 ? 1 : A.oy < -.5 ? -1 : 0; A.oy += (n - A.oy) * Math.min(1, dt * 12); } const T = spot(body(A.lock), A.high ? Math.max(A.oy, 1) : A.oy), x = T[0] - g[0], z = T[2] - g[2]; yaw = Math.atan2(x, z); pit = Math.atan2(T[1] - g[1], Math.max(.5, Math.hypot(x, z))); A.behind = Math.abs(G.angDiff(p.h, yaw)) > 2.15 ? A.behind + dt : 0; if (A.behind > .55) { A.lock = null; A.behind = 0; return; } }
    else if (cam && cam.eye) { const e = cam.eye, v = [cam.at[0] - e[0], cam.at[1] - e[1], cam.at[2] - e[2]], l = Math.hypot(...v) || 1, d = v.map(q => q / l), s = Math.max(.5, (p.x - e[0]) * d[0] + (p.z - e[2]) * d[2] + .8), T = trace([e[0] + d[0] * s, e[1] + d[1] * s, e[2] + d[2] * s], d, w.range * 1.2).p, x = T[0] - g[0], z = T[2] - g[2]; yaw = Math.atan2(x, z); pit = Math.atan2(T[1] - g[1], Math.max(.5, Math.hypot(x, z))); }
    const to = G.angDiff(p.h, yaw), off = cl(to, -2.2, 2.2), q = 1 - Math.exp(-dt * (hold ? lerp(12, 60, sm(.1, .4, A.lockT)) : 28)); A.yaw += G.angDiff(A.yaw, p.h + off) * q; A.pitch += (pit - (hold ? A.rp * .5 : 0) - A.pitch) * q; point(p, w, g); A.blocked = Math.abs(to) > 2.25;
    if (A.who && A.who === A.on1) A.aimed += dt; else { A.on1 = A.who; A.aimed = 0; }
    const want = (w.sp * 1.7 * (1 + 1.2 * (1 - sm(.05, .5, A.t))) + Math.abs(p.v) * .11 + A.bloom + (p.drift ? 1.6 : 0) + (p.air ? 1.6 : 0)) * (1 - skill() * .04) * RAD; A.spread += (want - A.spread) * Math.min(1, dt * 16);
  }
  /* pull the trigger: where every bullet of this shot ends up */
  function shoot(w) {
    const L = A.via && (A.lock || A.ride || !A.on) ? A.via : line(), g = A.on ? gunAt() : A.via ? A.via.o : gunAt(), out = [], up = [L.r[1] * L.d[2] - L.r[2] * L.d[1], L.r[2] * L.d[0] - L.r[0] * L.d[2], L.r[0] * L.d[1] - L.r[1] * L.d[0]], range = w.range * 1.3;
    for (let i = 0; i < w.pellets; i++) {
      const a = R() * 2 * PI, s = Math.tan(w.pellets > 1 ? A.spread * Math.sqrt(R()) : A.spread * R()), x = Math.cos(a) * s, y = Math.sin(a) * s, d = [0, 1, 2].map(k => L.d[k] + L.r[k] * x + up[k] * y), l = Math.hypot(...d); let h = trace(L.o, d.map(v => v / l), range);
      const v = [h.p[0] - g[0], h.p[1] - g[1], h.p[2] - g[2]], m = Math.hypot(...v) || 1, u = v.map(q => q / m); if (m > .6) { const b = trace(g, u, m - (h.who ? .35 : .05)); if (b.k && (b.who || b.t < m - .4)) h = b; }   // something is right in front of the barrel
      h.d = u; h.dist = Math.hypot(h.p[0] - g[0], h.p[2] - g[2]); out.push(h);
    }
    const k = w.kick * (1 - skill() * .04) * (1 - .3 * A.low) * RAD; A.rp += k * (.8 + R() * .4); A.ry += (R() - .5) * k * .7; if (!A.lock && A.on) A.pitch = cl(A.pitch + k * .22, -.95, .8); A.bloom = Math.min(w.bl * 5, A.bloom + w.bl); return out;
  }

  /* ---------- the camera while aiming ---------- */
  const thin = b => b.k === 'pole' || b.k === 'tree' || b.k === 'handrail' || b.k === 'charger';
  /* { eye, at, fov }: the middle of the picture is exactly where the gun points */
  function view(dt) {
    const p = P(), tall = innerHeight > innerWidth, w = gun(), z = A.scope, y = eyeY(), r = right(A.yaw + A.ry); let side = lerp(tall ? .42 : .55, 0, z), dist = lerp((tall ? 2.35 : 1.95) - A.low * .25, 0, z);
    const wall = G.city.ray([p.x, y, p.z], r, side + .32, thin); if (wall) side = Math.max(.04, Math.min(side, wall.t - .32)); A.side += (side - A.side) * (side < A.side ? 1 : Math.min(1, dt * 7));
    const L = line(), b = [-L.d[0], -L.d[1], -L.d[2]], back = dist > .05 && G.city.ray(L.o, b, dist + .3, thin); if (back) dist = Math.max(.12, Math.min(dist, back.t - .28)); if (L.d[1] > .05) dist = Math.min(dist, Math.max(.3, (y - p.y - .4) / L.d[1]));
    A.dist += (dist - A.dist) * Math.min(1, dt * (dist < A.dist ? 26 : 7)); if (z >= 1) A.dist = 0; const D = A.dist;
    // somebody far off: come in a little
    A.near = (A.near || 0) + ((A.lock ? sm(6, 28, A.far) : 0) - (A.near || 0)) * Math.min(1, dt * 4); A.zk += (A.z2 - A.zk) * Math.min(1, dt * 14); let f = lerp((w ? w.zoom : 46) * (1 - .3 * A.near), w && w.zooms ? lerp(w.zooms[0], w.zooms[1], A.zk) : 12, w && w.scope ? z : 0); if (tall) f = Math.min(86, 2 * Math.atan(Math.tan(f * RAD / 2) * 1.36) / RAD); A.fov = f * RAD;
    const eye = [L.o[0] + b[0] * D, L.o[1] + b[1] * D, L.o[2] + b[2] * D]; return { eye, at: [eye[0] + L.d[0] * 10, eye[1] + L.d[1] * 10, eye[2] + L.d[2] * 10], fov: A.fov };
  }
  /* through the scope: closer, or back out */
  function zoom() { const w = gun(); if (!w || !w.zooms || A.scope < .5) return; A.z2 = A.z2 ? 0 : 1; if (G.audio && G.audio.click) G.audio.click(); }
  /* how wide the crosshair stands open, in pixels */
  const gap = cam => Math.tan(A.spread) / Math.tan(cam.fov / 2) * cam.h / 2;
  function reset() { lower(); P().hip = false; A.tapT = 9; A.hip = A.hu = A.k = A.up = A.low = A.scope = A.rp = A.ry = A.bloom = 0; P().low = 0; }
  return { A, update, look, zoom, tap, hip, assist, raise, lower, lockOn, find, shoot, view, gap, trace, world, clear, body, spot, foe, live, reset, skill, get hidden() { return A.scope > .5 || (A.k > .8 && A.dist < .55); } };
})();
