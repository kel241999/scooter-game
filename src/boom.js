/* boom: things that blow up. Cars take damage, smoke, catch fire and go off, and leave a burnt shell behind. Gas pumps and
   fuel drums go up too, and set off whatever stands next to them. Also rockets and grenades on their way, who gets hurt and
   thrown, flying pieces, car alarms, and the fire, smoke and light of it all (the pictures come from tools/fx, gl.js draws them). */
G.boom = (function () {
  const R = Math.random, PI = Math.PI, cl = G.clamp, sm = G.smooth, lerp = G.lerp, hyp = Math.hypot, M = G.M4, GRAV = 9.8;
  const P = () => G.player.S, rnd = (a, b) => a + R() * (b - a), play = (n, ...a) => { const f = G.audio && G.audio[n]; if (f) f(...a); }, floor = (x, z) => G.city.groundY(x, z), far = (x, z) => { const p = P(); return hyp(x - p.x, z - p.z); };
  const Q = [], hurt = new Map(), wrecks = [], fires = [], glows = [], todo = [], fly = [], bits = [], rockets = [], nades = [], items = [], alarms = [];
  const cinder = (x, y, z) => { if (G.fx && G.fx.cinder) G.fx.cinder(x, y, z); }, later = (t, f) => todo.push({ t, f }), drop = (a, i) => { a[i] = a[a.length - 1]; a.pop(); };
  let solids = [], parts = {}, gawkT = 0, burnT = 0; const n = { blasts: 0, cars: 0, chain: 0 };

  /* ---------- fire and smoke on screen ---------- */
  const MAX = 170, A = new Float32Array(MAX * 12), out = { a: A, n: 0 }; let tmp = [];
  /* k 0 a whole blast, 1 flames that loop, 2 a puff. s: half its width, g: growth, dl: wait first, soot 0 black .. 1 dusty */
  const spr = o => { if (Q.length < MAX - 30) Q.push(Object.assign({ k: 2, t: 0, l: 2, s: 1, g: 0, turn: 0, spin: 0, a: 1, heat: 0, soot: .3, ratio: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, dr: 1, row: R() < .5 ? 0 : 8, flip: R() < .5 ? -1 : 1, dl: 0 }, o)); };
  const puff = (x, y, z, o) => spr(Object.assign({ x, y, z, turn: R() * 6.28, spin: rnd(-.25, .25) }, o));
  function stepSprites(dt) {
    for (let i = Q.length - 1; i >= 0; i--) { const q = Q[i]; if (q.dl > 0) { q.dl -= dt; continue; } if ((q.t += dt) >= q.l) { drop(Q, i); continue; } const d = Math.exp(-q.dr * dt); q.vx *= d; q.vz *= d; if (q.k === 2) q.vy = q.up != null ? q.up + (q.vy - q.up) * d : q.vy * d; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.s += q.g * dt * Math.exp(-q.t * .5); q.turn += q.spin * dt; }
  }
  /* sprites for this moment, farthest first */
  function sprites(cam) {
    const e = cam.eye, f = cam.fwd || [Math.sin(cam.yaw || 0), 0, Math.cos(cam.yaw || 0)]; tmp.length = 0;
    const put = (x, y, z, s, fr, k, turn, a, heat, soot, ratio, left) => { const dx = x - e[0], dy = y - e[1], dz = z - e[2], w = dx * f[0] + dy * f[1] + dz * f[2]; if (w < -Math.abs(s) || a < .01 || dx * dx + dz * dz > 48400) return; tmp.push([w, x, y, z, s, fr, k, turn, a, heat, soot, ratio, left]); };
    for (const q of Q) { if (q.dl > 0) continue; const u = q.t / q.l;
      if (q.k === 0) put(q.x, q.y, q.z, q.s * q.flip, Math.max(0, 48.6 * Math.pow(u, 1 / 1.7) - .35), 0, q.turn, q.a, q.heat, q.soot, q.ratio, 1 - sm(.60, 1, u));
      else put(q.x, q.y, q.z, q.s * q.flip, q.row + Math.min(6.99, u * 7), 2, q.turn, q.a * Math.min(1, u * (q.in || 7)), q.heat * (1 - sm(0, .3, u)), q.soot, q.ratio, 1 - sm(.3, 1, u)); }
    for (const q of fires) if (q.k > .02) put(q.x, q.y, q.z, q.s * (.55 + .45 * q.k) * q.flip, q.t * 22 + q.ph, 1, 0, Math.min(1, q.k * 1.6), .5, .06, 1.5 * (.5 + .5 * q.k), 1);
    tmp.sort((a, b) => b[0] - a[0]); if (tmp.length > MAX) tmp.splice(0, tmp.length - MAX); tmp.forEach((q, i) => A.set(q.slice(1), i * 12)); out.n = tmp.length; return out;
  }

  /* ---------- a blast ---------- */
  /* o: x y z, k how big (1 a car), r how far it hurts, dmg to people, car to vehicles, by whoever set it off, src what blew up */
  function blast(o) {
    if (wet(o.x, o.z) && (o.y == null || o.y < SEA() + 1.2)) { water(o); return; }
    const { x, z, by = null, src = null } = o, y = o.y != null ? o.y : floor(x, z) + .3, k = o.k || 1, r = o.r || 8.5 * Math.pow(k, .7), g = floor(x, z), low = y - g < 1.6, d = far(x, z), p = P(); n.blasts++;
    // the picture: one big rolling ball, smaller ones around it, dust racing out along the ground and smoke that hangs around
    const gy = low ? g + .02 : y - 2.4 * k, S = 5.5 * k, L = 3.1 * Math.sqrt(k); spr({ k: 0, x, y: gy, z, s: S, l: L, heat: 1.1, soot: .21, dr: 0 });
    for (let i = 0; i < (k > .8 ? 3 : 2); i++) { const a = R() * 6.28, q = rnd(1.0, 2.1) * k; spr({ k: 0, x: x + Math.cos(a) * q, y: gy, z: z + Math.sin(a) * q, s: S * rnd(.48, .68), l: L * rnd(.62, .85), heat: 1.1, soot: .19, dl: .02 + i * rnd(.05, .11), dr: 0 }); }
    if (low) for (let i = 0, m = Math.round(9 + 4 * k); i < m; i++) { const a = i / m * 6.28 + R() * .4, v = rnd(8, 13) * Math.sqrt(k); puff(x + Math.cos(a) * .8, g + .35, z + Math.sin(a) * .8, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: .3, up: .25, dr: 2.6, s: .5 * k, g: 2.4 * k, l: rnd(1.3, 2.1), a: .30, soot: .95, ratio: .62 }); }
    for (let i = 0; i < 5; i++) puff(x + rnd(-1.2, 1.2) * k, g + rnd(1.5, 3.4) * k, z + rnd(-1.2, 1.2) * k, { dl: L * .35 + i * .22, vx: .5 + R() * .4, vz: rnd(-.2, .3), vy: 2.2, up: 1.0, dr: .7, s: 1.7 * k, g: 1.5 * k, l: rnd(4.5, 7), a: .42, soot: .12, in: 3 });
    const F = G.fx; if (F && F.embers) { F.embers([x, y + .4, z], Math.round((d < 60 ? 46 : 18) * Math.min(1.3, k)), 15 * Math.sqrt(k)); if (low) F.scorch(x, g, z, 3.1 * k + .6); }
    glows.push({ x, y: Math.max(y, g + 1.2) + 1.2 * k, z, t: 0, l: .95 * Math.sqrt(k), k }); G.quake = Math.max(G.quake || 0, 1.15 * k * sm(70, 3, d)); play('boom', d, k);
    // everybody close: hurt, thrown, or both. A wall in between takes nearly all of it
    const reach = (X, Y, Z) => { const q = hyp(X - x, Y - y, Z - z); if (q > r) return 0; if (q > 1.6 && G.city.raycast(x, z, X, Z, Math.max(1.3, y + .4)) !== null) return 0; return Math.pow(1 - q / r, .75); };
    const away = (X, Z, f) => { const a = Math.atan2(X - x, Z - z) + rnd(-.25, .25), v = f * 9.5 * Math.pow(k, .35); return [Math.sin(a) * v, 2.2 + v * .58, Math.cos(a) * v]; }, C = G.combat, dmg = o.dmg || 175, mine = by === 'player';
    for (const f of C.fighters) { if (f.gone || f === src) continue; const q = reach(f.x, f.y + 1, f.z); if (!q) continue; const was = f.out, down = !was && C.damage(f, dmg * q, { x, z }, 'body'); if (down && mine) C.onDown(f, 'player'); if (q > .22 || f.out) toss(f, away(f.x, f.z, Math.max(q, .3)), down || was ? 0 : 2.6); }
    for (const f of G.peds.list) { if (!f.active) continue; const q = reach(f.x, 1.1, f.z); if (!q) continue; const was = f.state === 'out', down = !was && C.damage(f, dmg * q, { x, z }, 'body'); if (down && mine) C.onDown(f, 'player'); if (q > .22 || was) toss(f, away(f.x, f.z, Math.max(q, .3)), down || was ? 0 : 2.8); }
    { const q = reach(p.x, p.y + 1, p.z); if (q > .04) { const h = dmg * .55 * q * (mine ? .9 : 1), b = Math.min(C.st.armor, h * .6); C.st.armor -= b; p.inj = Math.min(100, p.inj + h - b); C.st.hurtFlash = .5; C.st.hurtA = Math.atan2(x - p.x, z - p.z); C.st.hurtT = 1.2; if (q > .24 && !C.st.outcome) G.player.thrown(...away(p.x, p.z, q * .85)); if (q > .5) play('ring'); } }
    // everything else that can go off
    const hit = o.car || 430; for (const c of cars()) { if (c === src || c.gone) continue; const [cx, cz] = [c.x, c.z], q = 1 - Math.max(0, hyp(cx - x, cz - z) - 1.5) / r; if (q > 0) hurtCar(c, hit * q, by, true); else if (!c.pts && hyp(cx - x, cz - z) < 30 && R() < .4 && alarms.length < 4 && !alarms.some(a => a.c === c)) alarms.push({ c, t: rnd(7, 12), b: R() * .3 }); }
    for (const it of items) { if (it === src || it.dead) continue; const q = 1 - hyp(it.x - x, it.z - z) / (r * .85); if (q > .12) { it.dead = 1; it.t = 0; n.chain++; later(rnd(.10, .38), () => burst(it, by)); } }
    for (const b of bits) if (b.rest) { const q = 1 - hyp(b.x - x, b.z - z) / (r * .7); if (q > 0) { b.rest = false; const v = away(b.x, b.z, q); b.vx += v[0]; b.vy += v[1]; b.vz += v[2]; } }
    for (const f of nades) if (hyp(f.x - x, f.z - z) < r * .5) f.t = Math.min(f.t, .12);
    // the whole street notices
    G.peds.panic(x, z, 58); for (const c of G.traffic.cars) if (!c.police && hyp(c.x - x, c.z - z) < 48) c.flee = 9;
    for (const f of C.fighters) if (!f.out && !f.gone && f.kind === 'crew' && f.state === 'idle' && hyp(f.x - x, f.z - z) < 26) { if (mine) C.provoke(f, 'shots'); else { f.state = 'flee'; f.t = 0; } }
    if (mine) { C.crime('blast', 48, x, z, { loud: true }); if (C.st.heat > 5) C.st.heat = Math.max(C.st.heat, 56); C.st.lastShot = C.st.now; }
  }

  const splash = (x, z, k) => { if (G.fx && G.fx.splash) G.fx.splash(x, SEA(), z, k); play('splash', far(x, z), k); };
  /* going off in the sea: a white column of water, a thud, and nobody gets hurt */
  function water(o) { const k = o.k || 1, y = SEA(); n.blasts++; splash(o.x, o.z, 3 * k); for (let i = 0; i < 14; i++) puff(o.x + rnd(-.6, .6) * k, y + .4, o.z + rnd(-.6, .6) * k, { vx: rnd(-1.6, 1.6) * k, vz: rnd(-1.6, 1.6) * k, vy: rnd(5, 13) * Math.sqrt(k), up: -2.2, dr: 1.5, s: .6 * k, g: 1.6 * k, l: rnd(1.2, 2.4), a: .6, soot: 1.9, dl: i * .02 }); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; puff(o.x, y + .2, o.z, { vx: Math.cos(a) * 7, vz: Math.sin(a) * 7, dr: 2.4, s: .5 * k, g: 1.8 * k, l: 1.6, a: .35, soot: 1.8, ratio: .5, up: 0 }); } glows.push({ x: o.x, y: y + .5, z: o.z, t: 0, l: .3, k: k * .35 }); G.quake = Math.max(G.quake || 0, .5 * k * sm(60, 3, far(o.x, o.z))); play('boom', far(o.x, o.z) + 30, k * .5); G.peds.panic(o.x, o.z, 40); }

  /* ---------- people in the air ---------- */
  /* knock: seconds on the ground for somebody who is going to get up again */
  function toss(o, v, knock) { let q = fly.find(e => e.o === o); if (!q) fly.push(q = { o }); Object.assign(q, { vx: v[0], vy: v[1], vz: v[2], t: 0, sp: rnd(300, 520) * (R() < .5 ? -1 : 1), up: true, ped: o.out === undefined }); if (q.ped) { if (knock && o.state !== 'out') { o.state = 'down'; o.t = knock; o.down = .4; o.blown = true; } } else if (knock && !o.out) { o.knock = knock; o.tac = null; } o.air = { p: 0, v: v.slice() }; }
  const wet = (x, z) => { const c = G.city.coast; return !!c && !!c.x1 && (x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1); }, SEA = () => G.city.coast.y;
  const inBox = (x, z, y, r = .28) => { for (const b of G.city.query(x, z, 1)) if (b.h > y && b.h > .4 && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return true; return false; };
  function stepPeople(dt) {
    for (let i = fly.length - 1; i >= 0; i--) { const q = fly[i], o = q.o, base = q.ped ? .16 : floor(o.x, o.z); if (o.air && o.air.rag) { q.t += dt; if (o.air.rag.asleep || q.t > 5 || (q.ped ? !o.active : o.gone)) { o.air = null; if (q.ped) o.fy = 0; drop(fly, i); } continue; }   /* in sight: people.js lets the body fall */ let y = q.ped ? base + (o.fy || 0) : o.y; q.t += dt; q.vy -= 12 * dt; y += q.vy * dt; const nx = o.x + q.vx * dt, nz = o.z + q.vz * dt;
      if (inBox(nx, nz, y)) { q.vx *= -.25; q.vz *= -.25; } else { o.x = nx; o.z = nz; } if (wet(o.x + Math.sign(q.vx) * .9, o.z + Math.sign(q.vz) * .9)) { const c = G.city.coast; o.x = cl(o.x, c.x0 + .9, c.x1 - .9); o.z = cl(o.z, c.z0 + .9, c.z1 - .9); q.vx *= -.2; q.vz *= -.2; }   // the rail stops them
      if (y <= base) { if (q.up && q.vy < -2.5) { play('thud', cl(-q.vy / 12, .2, .8)); if (G.fx) G.fx.dust(o.x, base, o.z, 5, 1); } y = base; q.vy = q.up && q.vy < -5 ? -q.vy * .18 : 0; q.up = q.vy > 0; const k = Math.exp(-5.5 * dt); q.vx *= k; q.vz *= k; }
      if (q.ped) o.fy = y - base; else o.y = y; if (o.air) { if (q.up) o.air.p += q.sp * dt; else o.air.p += (Math.round(o.air.p / 360) * 360 - o.air.p) * Math.min(1, dt * 11); }
      if ((!q.up && hyp(q.vx, q.vz) < .25 && q.t > .2) || q.t > 6 || (q.ped ? !o.active : o.gone)) { o.air = null; if (q.ped) o.fy = 0; drop(fly, i); } }
  }

  /* ---------- cars ---------- */
  const LIFE = { sedan: 240, coupe: 230, hatch: 220, cab: 250, suv: 300, pickup: 310, van: 330, amb: 390, box: 400, police: 350 };
  const head = c => c.ry != null ? c.ry : c.h, len = c => c.L || G.models.cars[c.type].L;
  /* every car there is: driving, parked on the street, and in driveways while somebody is home */
  function* cars() { yield* G.traffic.cars; yield* G.city.parked; for (const h of G.city.houses) if (h.car && G.runnr.isHome(h)) yield h.car; }
  /* what a bullet hit: a car with a route, or a box that belongs to a parked car, a pump or a drum */
  const owner = b => !b ? null : b.pts ? b : b.car || b.item || null;
  function hit(ref, dmg, by) { const o = owner(ref); if (!o || o.gone || o.dead) return false; if (o.k === 'pump' || o.k === 'drum') { o.hp -= dmg; if (o.hp > 0 || o.lit) return true; o.lit = 1; later(o.k === 'drum' ? .05 : .5, () => { if (!o.dead) { o.dead = 1; o.t = 0; burst(o, by); } }); if (o.k === 'pump') { fire(o.x, o.y + .6, o.z, .8, .7); } return true; } hurtCar(o, dmg, by); return true; }
  function hurtCar(c, dmg, by, quick) {
    if (c.gone) return; if (c.onHit) { c.onHit(dmg, by); return; } let e = hurt.get(c); if (!e) hurt.set(c, e = { hp: c.flat ? 130 : LIFE[c.type] || 250, burn: 0, by: null, fume: 0, dead: false }), e.max = e.hp; if (by) e.by = by; if (e.dead) return;
    if (e.burn > 0) { if (quick && dmg > 60) { e.dead = true; n.chain++; later(rnd(.08, .35), () => explode(c)); } else e.burn -= dmg / 85; return; }
    e.hp -= dmg; if (c.pts && !c.police) c.flee = 10; if (e.hp > 0) return;
    if (quick && dmg > 150) { e.dead = true; if (dmg < 400) n.chain++; later(dmg > 400 ? .03 : rnd(.12, .42), () => explode(c)); } else ignite(c, e);
  }
  function ignite(c, e) { e.burn = rnd(3.4, 4.8); e.hp = 0; play('ignite', far(c.x, c.z)); if (c.pts && !c.police && !c.empty) { c.hold = 9; later(.5, () => bail(c)); } }
  /* the driver gets out and runs, or is thrown out */
  function bail(c, v) { if (c.empty || c.gone) return; c.empty = true; const s = Math.sin(c.h), k = Math.cos(c.h), p = G.peds.bail && G.peds.bail(c.x + k * 1.7, c.z - s * 1.7, c._look, c.x, c.z); if (p) { c._look = null; if (v) toss(p, v, 2.6); } }
  function explode(c) {
    const e = hurt.get(c); if (!e || c.gone) return; hurt.delete(c); const tr = !!c.pts, k = G.models.cars[c.type], h = head(c), x = c.x, z = c.z, y = tr ? .02 : c.y != null ? c.y : .155, s = Math.sin(h), q = Math.cos(h), by = e.by, p = P(), mul = k.fixed ? [.2, .2, .2] : tr ? c.mul : G.col(c.color); n.cars++;
    const w = { type: c.type, x, z, y, h, L: k.L, W: k.W, vy: rnd(4.0, 5.4), vx: 0, vz: 0, t: 0, h0: h, spin: rnd(-.35, .35), pit: 0, roll: 0, p0: rnd(-.42, .42), turn: R() < .17 ? (R() < .5 ? PI : -PI) : 0, heat: 1, lost: [R() < .4, R() < .4, R() < .5, R() < .5], src: tr ? null : c, down: false, age: 0 }; w.T = 2 * w.vy / 12;
    if (c.story) { const f = c.onBoom; c.story = c.mark = c.onBoom = null; if (f) f(by); }   // one a mission was about
    if (tr) { // a car on the road lands by the curb, so others can still get past
      let sd = 0; if (!c.claim) { const hw = G.city.edgeHW(c.a, c.b), lo = hw > 7 ? (c.lane ? 6.5 : 2.5) : 3; sd = hw > 7 && !c.lane ? 0 : Math.min(2.1, hw - lo - 1.05); } let vx = (-q * sd) / w.T + s * c.v * .3, vz = (s * sd) / w.T + q * c.v * .3; if (inBox(x + vx * w.T, z + vz * w.T, .6, 1)) vx = vz = 0; w.vx = vx; w.vz = vz;
      if (!c.police && !c.empty) bail(c, [q * 6 + rnd(-1, 1), 6.5, -s * 6 + rnd(-1, 1)]); if (G.aim.A.lock === c) G.aim.lockOn(null);
      const C = G.combat; if (c.police) { if (by === 'player') { C.st.heat = Math.max(C.st.heat, 82); C.st.wanted = true; } for (const f of C.fighters) if (f.car === c) f.car = null; } Object.assign(c, { flat: false, unit: false, deployed: false, hp: null, empty: false, flee: 0, fume: 0, off: 0, claim: null }); G.traffic.release(c); if (!G.traffic.respawn(c, 95, 240)) G.traffic.respawn(c, 60, 500); c._d = null;
    } else c.gone = w;
    wrecks.push(w); refresh();
    // pieces
    const at = (a, b, u) => [x + s * a - q * b, y + u, z + q * a + s * b], L = k.L / 2, paint = mul.map(v => v * .6);
    for (const [m, a, b, u, o] of [['door', .1, -.95, .8, 1], ['door', .1, .95, .8, 1], ['hood', L * .7, 0, 1.0, 1], ['bumper', L, 0, .5, 0], ['trunk', -L * .75, 0, 1.0, 1]]) if (R() < .78) { const pt = at(a, b, u), v = rnd(4, 8.5); bit(parts[m], pt, [(pt[0] - x) * .8 * v * .5 + rnd(-1.6, 1.6), rnd(6, 11.5), (pt[2] - z) * .8 * v * .5 + rnd(-1.6, 1.6)], { mul: paint, emi: R() < .5 ? -1.35 : 1, fire: R() < .45 }); }
    for (let i = 0; i < 4; i++) if (w.lost[i]) { const sz = i < 2 ? 1 : -1, sx = i % 2 ? -1 : 1, pt = at(sz > 0 ? k.zf : k.zr, sx * -k.wx, k.wr); bit(k.rims[0].far, pt, [(pt[0] - x) * rnd(2.5, 5), rnd(4, 8), (pt[2] - z) * rnd(2.5, 5)], { s: k.wr, ax: 0, emi: R() < .5 ? -1.2 : 1, mul: [1, 1, 1], fire: R() < .5, rad: k.wr }); }
    for (let i = 0; i < 12; i++) { const a = R() * 6.28, v = rnd(3, 11); bit(parts[R() < .5 ? 'shard' : 'scrap'], [x + rnd(-.8, .8), y + rnd(.4, 1.2), z + rnd(-.8, .8)], [Math.sin(a) * v, rnd(4, 12), Math.cos(a) * v], { mul: R() < .5 ? paint : [.08, .08, .08], emi: R() < .6 ? -1.6 : 1, l: rnd(9, 20), s: rnd(.6, 1.5) }); }
    blast({ x, y: y + .7, z, k: c.type === 'box' || c.type === 'van' || c.type === 'amb' ? 1.15 : 1, by, src: c, dmg: 185 }); fire(x, y + .35, z, 1.3, rnd(17, 26), w, .1); fire(x, y + .3, z, .95, rnd(9, 16), w, -.55);
  }
  function stepCars(dt) {
    for (const [c, e] of hurt) { if (c.gone) { hurt.delete(c); continue; } const d = far(c.x, c.z); if (d > 190 && !e.burn) { hurt.delete(c); continue; } const k = cl(1 - e.hp / e.max, 0, 1); if (k < .5) continue; const h = head(c), L = len(c), hx = c.x + Math.sin(h) * L * .36, hz = c.z + Math.cos(h) * L * .36, y = (c.y || .1) + .95;
      if ((e.fume -= dt) < 0 && d < 110) { e.fume = e.burn > 0 ? .10 : lerp(.34, .13, (k - .5) * 2); puff(hx + rnd(-.3, .3), y, hz + rnd(-.3, .3), { vx: rnd(.1, .7), vz: rnd(-.2, .4), vy: 2, up: 1.5, dr: .9, s: .22 + .2 * k, g: .75 + .5 * k, l: rnd(1.6, 2.6), a: .25 + .4 * k, soot: lerp(.75, .04, (k - .5) * 2), in: 5 }); }
      if (e.burn > 0) { if (!e.f) e.f = fire(hx, y - .15, hz, .9, 99); e.f.x = hx; e.f.y = y - .2; e.f.z = hz; e.f.l = e.f.t + .3; if (e.f.k > .5 && R() < dt * 14) cinder(hx, y + .3, hz); if ((e.burn -= dt) <= 0 && !e.dead) { e.dead = true; explode(c); } } }
  }
  const HOP = 12;
  function stepWrecks(dt) {
    let moved = false; for (let i = wrecks.length - 1; i >= 0; i--) { const w = wrecks[i]; w.age += dt; w.heat = Math.max(0, w.heat - dt / 32);
      if (!w.down) { w.t += dt; const u = Math.min(1, w.t / w.T); w.y0 = w.y0 == null ? w.y : w.y0; w.x += w.vx * dt; w.z += w.vz * dt; w.y = w.y0 + Math.max(0, w.vy * w.t - HOP / 2 * w.t * w.t); w.pit = w.p0 * Math.sin(u * PI); w.roll = w.turn ? w.turn * sm(0, 1, u) : w.p0 * .5 * Math.sin(u * PI * 2) * (1 - u); w.h = w.h0 + w.spin * u;
        if (u >= 1) { w.down = true; w.y = w.y0; w.b = .22; play('crash', cl(1.3 - far(w.x, w.z) / 60, .1, 1.2)); if (G.fx) G.fx.dust(w.x, w.y, w.z, 14, 2.2); G.quake = Math.max(G.quake || 0, .3 * sm(30, 3, far(w.x, w.z))); moved = true; } }
      else if (w.b > 0) { w.b = Math.max(0, w.b - dt * .9); w.pit = Math.sin(w.b * 40) * w.b * .12; }
      if (w.age > 95 && far(w.x, w.z) > 165) { if (w.src) w.src.gone = null; drop(wrecks, i); moved = true; } }
    if (moved) refresh();
  }

  /* ---------- fires that keep burning ---------- */
  /* on: a wreck it belongs to, a: how far forward on it */
  function fire(x, y, z, s, l, on, a = 0) { const q = { x, y, z, s, l, t: 0, k: 0, ph: R() * 32, flip: R() < .5 ? -1 : 1, on, a, fume: R() * .2 }; fires.push(q); return q; }
  function stepFires(dt) {
    const p = P(), C = G.combat; let near = 0; for (let i = fires.length - 1; i >= 0; i--) { const q = fires[i]; q.t += dt; if (q.on) { const w = q.on; q.x = w.x + Math.sin(w.h) * w.L * .5 * q.a; q.z = w.z + Math.cos(w.h) * w.L * .5 * q.a; q.y = w.y + .3; } const left = q.l - q.t; q.k += ((left > 0 ? Math.min(1, left / 4) : 0) - q.k) * Math.min(1, dt * 3.5); if (left < -1) { drop(fires, i); continue; }
      const d = far(q.x, q.z); if (d < 130 && (q.fume -= dt) < 0) { q.fume = d < 60 ? .13 : .22; puff(q.x + rnd(-.3, .3) * q.s, q.y + 1.6 * q.s, q.z + rnd(-.3, .3) * q.s, { vx: rnd(.2, .8), vz: rnd(-.1, .4), vy: 2.8, up: 1.9, dr: .6, s: .55 * q.s, g: 1.05 * q.s, l: rnd(2.6, 4.4), a: .55 * q.k + .1, soot: .02, in: 4 }); if (R() < .5 * q.k) cinder(q.x, q.y + .8, q.z); }
      if (q.k > .3 && d < 1.25 * q.s + .5) near = Math.max(near, q.k); }
    if (near && p.fall <= 0 && !C.st.outcome) { p.inj = Math.min(100, p.inj + 11 * near * dt); if ((burnT -= dt) < 0) { burnT = .5; C.st.hurtFlash = .3; play('thud', .2); } }
    if (fires.length) { const d = Math.min(...fires.map(q => far(q.x, q.z))); play('fire', d); } else play('fire', Infinity);
  }
  /* light on everything around: the flash of a blast, and flames flickering */
  function lights(L) {
    const N = G.night || 0; for (const g of glows) { const u = g.t / g.l, i = lerp(900, 170, N) * g.k * Math.pow(1 - u, 1.7) * (u < .08 ? 1.6 : 1); L.push({ x: g.x, y: g.y, z: g.z, r: 34 + 14 * g.k, cr: i, cg: i * lerp(.72, .42, u), cb: i * lerp(.42, .12, u), soft: .7, pri: 60 }); }
    for (const q of fires) if (q.k > .05) { const f = .72 + .28 * Math.sin(q.t * 17 + q.ph) * Math.sin(q.t * 7.3 + q.ph * 2), i = lerp(46, 22, N) * q.k * q.s * f; L.push({ x: q.x + Math.sin(q.t * 9) * .12, y: q.y + 1.1 * q.s, z: q.z + Math.cos(q.t * 11) * .12, r: 17, cr: i, cg: i * .46, cb: i * .13, soft: .6, pri: 7 }); }
    for (const q of rockets) { const i = lerp(60, 22, N); L.push({ x: q.x, y: q.y, z: q.z, r: 14, cr: i, cg: i * .6, cb: i * .25, soft: .6, pri: 25 }); }
  }

  /* ---------- pumps and drums ---------- */
  function burst(it, by) {
    const pump = it.k === 'pump'; it.by = by; refresh();
    if (pump) { for (let i = 0; i < 7; i++) { const a = R() * 6.28, v = rnd(3, 9); bit(parts[i < 3 ? 'scrap' : 'shard'], [it.x, it.y + 1, it.z], [Math.sin(a) * v, rnd(5, 12), Math.cos(a) * v], { mul: [.5, .05, .04], emi: R() < .6 ? -1.5 : 1, s: rnd(1, 1.9), fire: R() < .4 }); } blast({ x: it.x, y: it.y + .9, z: it.z, k: 1.45, r: 11.5, dmg: 230, car: 640, by, src: it }); fire(it.x, it.y + .1, it.z, 1.75, rnd(28, 40)); for (const s of [-1, 1]) later(rnd(.25, .7), () => { const x = it.x + s * rnd(1.2, 2.6), z = it.z + rnd(-1.5, 1.5); spr({ k: 0, x, y: floor(x, z), z, s: rnd(3, 4.4), l: 2.4, heat: 1.1, soot: .2, dr: 0 }); play('boom', far(x, z), .5); }); }
    else { bit(parts.drum, [it.x, it.y + .5, it.z], [rnd(-2.5, 2.5), rnd(9, 14), rnd(-2.5, 2.5)], { emi: -1.7, ax: 0, rad: .3, fire: true, mul: [1, 1, 1] }); blast({ x: it.x, y: it.y + .5, z: it.z, k: .78, r: 7.2, dmg: 160, car: 330, by, src: it }); fire(it.x, it.y, it.z, 1.05, rnd(9, 14)); }
  }
  /* boxes for everything here that is in the way: shells of cars, drums */
  function refresh() {
    solids = []; for (const w of wrecks) if (w.down || w.t < .15) { const v = Math.abs(Math.sin(w.h)), a = v > .82 ? w.L / 2 : v < .57 ? w.W / 2 : w.L * .36, b = v > .82 ? w.W / 2 : v < .57 ? w.L / 2 : w.L * .36; solids.push({ x0: w.x - a, x1: w.x + a, z0: w.z - b, z1: w.z + b, h: 1.35, k: 'car', wreck: w }); }
    for (const it of items) if (it.k === 'drum' && !it.dead) solids.push(it.box || (it.box = { x0: it.x - .3, x1: it.x + .3, z0: it.z - .3, z1: it.z + .3, h: .9, k: 'drum', item: it }));
  }
  function stepItems(dt) { let ch = false; for (const it of items) if (it.dead && (it.t += dt) > 110 && far(it.x, it.z) > 160) { it.dead = 0; it.lit = 0; it.hp = it.max; ch = true; } if (ch) refresh(); }

  /* ---------- pieces flying around ---------- */
  /* ax: the thin side of the piece, so it ends up lying flat (0 across, 1 up) */
  function bit(mesh, p, v, o = {}) { if (!mesh) return; if (bits.length > 72) bits.shift(); const w = [rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)], a = R() * 6.28; bits.push(Object.assign({ mesh, x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], w, r: [Math.cos(a), 0, -Math.sin(a), 0, 1, 0, Math.sin(a), 0, Math.cos(a)], s: 1, ax: 1, rad: .06, mul: [1, 1, 1], emi: 1, t: 0, l: rnd(24, 40), rest: false, fire: false, fume: 0 }, o)); }
  function spin(r, x, y, z, a) { const l = hyp(x, y, z); if (l < 1e-5) return; const c = Math.cos(a), s = Math.sin(a), t = 1 - c; x /= l; y /= l; z /= l; const m = [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c], q = r.slice(); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = m[i * 3] * q[j] + m[i * 3 + 1] * q[3 + j] + m[i * 3 + 2] * q[6 + j]; }
  function stepBits(dt) {
    for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; if ((b.t += dt) > b.l) { drop(bits, i); continue; } if (b.emi < -1) b.emi = Math.min(-1, b.emi + dt * .05); if (b.rest) continue;
      b.vy -= GRAV * 1.15 * dt; const nx = b.x + b.vx * dt, nz = b.z + b.vz * dt; if (inBox(nx, nz, b.y, .05)) { b.vx *= -.3; b.vz *= -.3; } else { b.x = nx; b.z = nz; } b.y += b.vy * dt; spin(b.r, b.w[0], b.w[1], b.w[2], hyp(...b.w) * dt); if (b.y < 0 && wet(b.x, b.z)) { if (b.y < SEA()) { splash(b.x, b.z, Math.min(1.6, .5 + b.rad * 3)); drop(bits, i); } continue; } const g = floor(b.x, b.z) + b.rad;
      if (b.fire && b.t < 2.6 && (b.fume -= dt) < 0) { b.fume = .045; puff(b.x, b.y, b.z, { s: .16, g: .5, l: .8, a: .5, soot: .05, heat: b.t < 1.5 ? .5 : 0, vy: .5, up: .6 }); }
      if (b.y < g) { b.y = g; if (b.vy < -2) { if (b.rad > .04 && far(b.x, b.z) < 30) play(b.ax ? 'clank' : 'thud', .4); b.vy *= -.32; b.w = b.w.map(v => v * .55); } else b.vy = 0; const k = Math.exp(-3.4 * dt); b.vx *= k; b.vz *= k; b.w = b.w.map(v => v * Math.exp(-4 * dt)); const a = b.ax, n0 = [b.r[a], b.r[3 + a], b.r[6 + a]], sg = n0[1] < 0 ? -1 : 1, c = [n0[2] * -sg, 0, n0[0] * sg], q = hyp(c[0], c[2]); if (q > .02) spin(b.r, c[0], 0, c[2], Math.min(q, dt * 7)); if (hyp(b.vx, b.vz) < .15 && Math.abs(b.vy) < .3 && q < .06) b.rest = true; } }
  }

  /* ---------- rockets ---------- */
  function rocket(o, d, by, lock) { rockets.push({ x: o[0], y: o[1], z: o[2], d: d.slice(), v: 20, t: 0, by, lock, fume: 0, roll: 0 }); play('rocket'); const b = [o[0] - d[0] * 1.6, o[1] - d[1] * 1.6, o[2] - d[2] * 1.6]; for (let i = 0; i < 6; i++) puff(b[0], b[1], b[2], { vx: -d[0] * rnd(3, 10) + rnd(-.8, .8), vy: -d[1] * 4 + rnd(-.2, .7), vz: -d[2] * rnd(3, 10) + rnd(-.8, .8), dr: 3.2, s: .18, g: 1.5, l: rnd(.8, 1.7), a: .4, soot: 1.1, up: .3 }); }
  function stepRockets(dt) {
    for (let i = rockets.length - 1; i >= 0; i--) { const q = rockets[i]; q.t += dt; q.v = Math.min(64, q.v + 110 * dt); q.roll += dt * 9; const o = [q.x, q.y, q.z];
      if (q.lock && G.aim.live(q.lock) && q.t > .08) { const T = G.aim.spot(G.aim.body(q.lock), 0), v = [T[0] - q.x, T[1] - q.y, T[2] - q.z], l = hyp(...v); if (l > 1.5 && l < 90) { const k = Math.min(1, dt * 5.5); q.d = q.d.map((c, j) => c + (v[j] / l - c) * k); const m = hyp(...q.d); q.d = q.d.map(c => c / m); } } else q.d[1] -= .035 * dt;
      const L = q.v * dt, h = G.aim.trace(o, q.d, L + .2); let end = q.t > 3.4;
      if (h.k) { end = true; q.x = h.p[0] - q.d[0] * .3; q.y = Math.max(h.p[1] - q.d[1] * .3, .12); q.z = h.p[2] - q.d[2] * .3; } else { q.x += q.d[0] * L; q.y += q.d[1] * L; q.z += q.d[2] * L; }
      for (let s = 0; s < L; s += .55) puff(o[0] + q.d[0] * s, o[1] + q.d[1] * s, o[2] + q.d[2] * s, { s: .10, g: .55, l: rnd(.7, 1.5), a: .42, soot: 1.15, heat: s < .6 ? .25 : 0, dr: 2, vy: .1, up: .25 });
      if (end) { drop(rockets, i); const c = h.k === 'car' && owner(h.ref); blast({ x: q.x, y: q.y, z: q.z, k: .92, r: 8, dmg: 210, car: 460, by: q.by, src: null }); if (c && !c.dead && !c.gone && c.type) { const e = hurt.get(c); if (e && !e.dead) { e.dead = true; e.by = q.by; later(.02, () => explode(c)); } } } }
  }

  /* ---------- grenades ---------- */
  const FUSE = 2.3;
  /* how to throw something from a so that it comes down on b */
  function arc(a, b) { let dx = b[0] - a[0], dz = b[2] - a[2], D = hyp(dx, dz); const mx = 27; if (D > mx) { dx *= mx / D; dz *= mx / D; D = mx; } const T = cl(D / 15.5, .42, 1.5), dy = cl(b[1] - a[1], -6, 7); return [dx / T, (dy + GRAV / 2 * T * T) / T, dz / T]; }
  function lob(o, v, by) { nades.push({ x: o[0], y: o[1], z: o[2], vx: v[0], vy: v[1], vz: v[2], t: FUSE, by, r: [1, 0, 0, 0, 1, 0, 0, 0, 1], w: [rnd(-12, 12), rnd(-6, 6), rnd(-12, 12)], call: .25 }); }
  function bounce(q, dt) { // one step of its flight. True when it touched something
    q.vy -= GRAV * dt; const l = hyp(q.vx, q.vy, q.vz), L = l * dt; if (l < 1e-4) return false; const d = [q.vx / l, q.vy / l, q.vz / l], h = G.aim.world([q.x, q.y, q.z], d, L + .06); let t = false;
    if (h && h.k !== 'ground') { const m = Math.max(0, h.t - .06); q.x += d[0] * m; q.y += d[1] * m; q.z += d[2] * m; const a = Math.abs(h.n); if (a === 2) { q.vy *= -.34; q.vx *= .7; q.vz *= .7; } else if (h.ref && h.ref.pts) { q.vx *= -.35; q.vz *= -.35; } else if (a === 1) { q.vx *= -.42; q.vz *= .8; } else { q.vz *= -.42; q.vx *= .8; } t = true; } else { q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; }
    if (wet(q.x, q.z)) { if (q.y < SEA() && !q.in) { q.in = true; if (dt < .03) splash(q.x, q.z, .7); q.vx *= .1; q.vz *= .1; q.vy = -.6; } if (q.in) { q.vy = Math.max(q.vy, -.8); if (dt > .03) return true; } return t; }
    const g = floor(q.x, q.z) + .045; if (q.y < g) { q.y = g; if (q.vy < -.9) { q.vy *= -.33; q.vx *= .50; q.vz *= .50; t = true; } else { q.vy = 0; const k = Math.exp(-4.5 * dt); q.vx *= k; q.vz *= k; } } return t;
  }
  function stepNades(dt) {
    for (let i = nades.length - 1; i >= 0; i--) { const q = nades[i]; q.t -= dt; if (bounce(q, dt)) { q.w = q.w.map(v => v * .6 + rnd(-3, 3)); play('tink', far(q.x, q.z)); } const v = hyp(q.vx, q.vz); if (q.vy === 0) q.w = [q.vz * 18, 0, -q.vx * 18]; spin(q.r, q.w[0], q.w[1], q.w[2], hyp(...q.w) * dt); void v;
      if ((q.call -= dt) < 0 && q.t > .3) { q.call = .4; scatter(q); } if (q.t <= 0) { drop(nades, i); blast({ x: q.x, y: q.y + .1, z: q.z, k: .66, r: 7.4, dmg: 190, car: 340, by: q.by }); } }
  }
  const YELL = ['GRENADE!', 'Oh sh—', 'MOVE MOVE!', 'Get back!', 'RUN!'];
  /* whoever sees it land gets away from it, if there is time */
  function scatter(q) { for (const f of G.combat.fighters) if (!f.out && !f.gone && hyp(f.x - q.x, f.z - q.z) < 8.5 && !(f.scare > 0)) { f.scare = Math.max(.9, q.t + .35); f.scareX = q.x; f.scareZ = q.z; f.tac = null; if (R() < .5) G.hud.bubble([f.x, 2.05, f.z], G.pick(R, YELL), 1.2, f); } G.peds.panic(q.x, q.z, 9); }
  /* where it would go if you let go now: points along the way, for the dotted line */
  function path(o, v) { const q = { x: o[0], y: o[1], z: o[2], vx: v[0], vy: v[1], vz: v[2] }, pts = []; for (let i = 0; i < 46; i++) { if (bounce(q, 1 / 24)) { pts.push([q.x, q.y, q.z]); break; } pts.push([q.x, q.y, q.z]); } return pts; }

  /* ---------- every step ---------- */
  function update(dt) {
    for (let i = todo.length - 1; i >= 0; i--) { const q = todo[i]; if ((q.t -= dt) <= 0) { todo.splice(i, 1); q.f(); } }
    for (let i = glows.length - 1; i >= 0; i--) if ((glows[i].t += dt) >= glows[i].l) drop(glows, i);
    stepCars(dt); stepWrecks(dt); stepFires(dt); stepItems(dt); stepBits(dt); stepPeople(dt); stepRockets(dt); stepNades(dt); stepSprites(dt);
    for (let i = alarms.length - 1; i >= 0; i--) { const a = alarms[i]; a.t -= dt; a.b += dt; if (a.t <= 0 || a.c.gone) { a.c.blink = false; drop(alarms, i); continue; } const on = a.b % .62 < .31; if (on && !a.c.blink) play('alarm', far(a.c.x, a.c.z)); a.c.blink = on; }
    // people who stop to look at a burning car, and film it
    if ((gawkT -= dt) < 0) { gawkT = 1.1; for (const w of wrecks) if (w.age > 5 && w.age < 45 && w.heat > .1) for (const p of G.peds.list) if (p.active && (p.state === 'walk' || p.state === 'idle') && R() < .3) { const d = hyp(p.x - w.x, p.z - w.z); if (d > 11 && d < 30) { p.state = 'gawk'; p.t = rnd(4, 8); p.gawk = R() < .6 ? 'film' : 'talk'; p.gx = w.x; p.gz = w.z; if (p.say <= 0 && R() < .3) { G.hud.bubble([p.x, 2.05, p.z], G.pick(R, ['Yo that car just blew up!', 'Somebody call the fire department!', 'Nah, I\'m filming this.', 'What is going ON out here?!']), 2.2, p); p.say = 9; } } } }
  }
  /* ---------- drawing ---------- */
  const mat = (b, s) => { const r = b.r; return new Float32Array([r[0] * s, r[3] * s, r[6] * s, 0, r[1] * s, r[4] * s, r[7] * s, 0, r[2] * s, r[5] * s, r[8] * s, 0, b.x, b.y, b.z, 1]); };
  function draw(outI, sc, cam) {
    const e = cam.eye, F = G.frameN || 0, push = (o, mesh, m, x) => { const pm = o._f === F - 1 ? o._m : m; o._m = m; o._f = F; outI.push(Object.assign({ mesh, m, pm }, x)); }, seen = (x, z, r) => hyp(x - e[0], z - e[2]) < 150 && (hyp(x - e[0], z - e[2]) < 12 || G.R.inView(x, 1, z, r));
    for (const w of wrecks) if (seen(w.x, w.z, 4)) G.CARS.wreck(outI, w, cam);
    for (const b of bits) if (seen(b.x, b.z, 1.4)) push(b, b.mesh, mat(b, b.s), { mul: b.mul, emi: b.emi, s: b.s });
    for (const it of items) { if (!seen(it.x, it.z, 1.6)) continue; if (it.k === 'drum') { if (!it.dead) push(it, parts.drum, M.trs(it.x, it.y, it.z, it.ry || 0), { mul: [1, 1, 1] }); } else push(it, G.R.kindMesh('gasp'), it.dead ? M.mul(M.trs(it.x, it.y, it.z, it.ry || 0, .16, .1), new Float32Array([1, 0, 0, 0, 0, .52, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])) : M.trs(it.x, it.y, it.z, it.ry || 0), { mul: [1, 1, 1], emi: it.dead ? -1 - Math.max(0, 1 - it.t / 40) : 1 }); }
    for (const q of rockets) { const h = Math.atan2(q.d[0], q.d[2]), p = Math.asin(cl(-q.d[1], -1, 1)); push(q, G.models.rocket, M.mul(M.trs(q.x, q.y, q.z, h, p), M.Rz(q.roll)), {}); }
    for (const q of nades) push(q, G.models.weapons.grenade, mat(q, 1.25), {});
    sc.boom = sprites(cam);
  }
  const busy = () => rockets.length || nades.length || todo.length;
  /* panels, scraps and the red drum. Made white where they take the colour of the car */
  function meshes() {
    const C = G.col, MT = G.MAT, MB = G.MB, W = [1, 1, 1], blk = C('#141516'), mk = f => { const b = new MB(); f(b); return G.R.mesh(b); }, o = {};
    o.door = mk(b => { b.m(MT.paint, () => b.bbox(0, -.02, 0, 1.04, .045, .62, W, .02)); b.m(MT.plastic, () => { b.bbox(0, -.055, -.02, .94, .035, .5, blk, .012); b.bbox(.1, -.075, .06, .4, .025, .1, blk, .01); }); b.m(MT.gloss, () => { b.box(0, -.01, .47, .96, .03, .03, blk); b.box(-.45, -.01, .39, .03, .03, .18, blk); b.box(.42, -.01, .39, .03, .03, .18, blk); }); });
    o.hood = mk(b => { b.m(MT.paint, () => { b.bbox(0, 0, 0, 1.34, .035, .98, W, .015); b.bbox(0, .03, .05, .7, .02, .7, W, .01); }); b.m(MT.steel, () => { b.bbox(0, -.03, 0, 1.2, .03, .1, blk, .01); b.bbox(.3, -.03, 0, .08, .03, .85, blk, .01); b.bbox(-.3, -.03, 0, .08, .03, .85, blk, .01); }); });
    o.trunk = mk(b => { b.m(MT.paint, () => { b.bbox(0, 0, 0, 1.2, .035, .6, W, .015); b.bbox(0, -.12, -.29, 1.2, .24, .035, W, .012); }); });
    o.bumper = mk(b => { b.m(MT.paint, () => { b.bbox(0, 0, 0, 1.66, .2, .1, W, .035); for (const s of [-1, 1]) b.bbox(s * .84, 0, -.16, .08, .2, .4, W, .03); }); b.m(MT.plastic, () => b.bbox(0, -.05, .03, 1.1, .12, .08, blk, .02)); });
    const torn = (n, r, th, seed) => mk(b => { const q = G.rng(seed), P1 = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283, d = r * (.45 + q() * .75); P1.push([Math.cos(a) * d, Math.sin(a) * d * .8]); } b.m(MT.paint, () => { const up = [], dn = []; for (const [x, z] of P1) { const y = (q() - .5) * r * .35; up.push(b.vert([x, y + th, z], [0, 1, 0], W)); dn.push(b.vert([x, y, z], [0, -1, 0], W)); } const c = b.vert([0, th, 0], [0, 1, 0], W), d = b.vert([0, 0, 0], [0, -1, 0], W); for (let i = 0; i < n; i++) { const j = (i + 1) % n; b.faceN(c, up[j], up[i]); b.faceN(d, dn[i], dn[j]); b.faceN(up[i], up[j], dn[j]); b.faceN(up[i], dn[j], dn[i]); } }); });
    o.shard = torn(5, .16, .012, 3); o.scrap = torn(8, .30, .015, 9);
    o.drum = mk(b => { const red = C('#a51a12'), w = C('#d8d4cc'); b.m(MT.gloss, () => { b.lathe([[0, 0], [.285, 0], [.295, .012], [.295, .03], [.28, .04], [.28, .285], [.294, .30], [.294, .315], [.28, .33], [.28, .575], [.294, .59], [.294, .605], [.28, .62], [.28, .855], [.295, .865], [.295, .885], [.285, .893], [.272, .888], [.27, .868], [0, .868]], i => i === 0 ? blk : red, 22); b.cyl(.14, .868, .06, .035, .02, 10, C('#6a6e72')); b.cyl(-.15, .868, -.05, .018, .016, 8, C('#6a6e72')); }); for (const ry of [0, 2.2, 4.2]) b.at ? b.xform(M.Ry(ry), () => b.m(MT.gloss, () => { b.quad([-.10, .36, .2815], [.10, .36, .2815], [.10, .55, .2815], [-.10, .55, .2815], [0, 0, 1], w); const f = C('#c8500e'); b.quad([-.045, .385, .284], [.045, .385, .284], [.03, .475, .284], [-.03, .475, .284], [0, 0, 1], f); b.quad([-.03, .455, .2845], [.022, .455, .2845], [.004, .53, .2845], [-.004, .53, .2845], [0, 0, 1], f); })) : 0; });
    return o;
  }
  function init() {
    parts = meshes(); const p = G.city.places; items.length = 0;
    for (const q of p.pumps || []) { const it = { k: 'pump', x: q.x, y: q.y, z: q.z, ry: q.ry || 0, hp: 130, max: 130, dead: 0, t: 0 }; if (q.b) q.b.item = it; items.push(it); }
    for (const q of p.drums || []) items.push({ k: 'drum', x: q.x, y: q.y, z: q.z, ry: q.ry || 0, hp: 34, max: 34, dead: 0, t: 0 });
    refresh();
  }
  /* back to how it was before anything blew up */
  /* out of a building: nothing keeps burning in the next one */
  function sweep() { for (const l of [Q, fires, glows, bits, rockets, nades]) for (let i = l.length - 1; i >= 0; i--) if (l[i].x < -1500) l.splice(i, 1); for (let i = fly.length - 1; i >= 0; i--) if (fly[i].o.x < -1500) fly.splice(i, 1); }
  function clear() { for (const w of wrecks) if (w.src) w.src.gone = null; for (const a of alarms) a.c.blink = false; for (const l of [Q, wrecks, fires, glows, todo, fly, bits, rockets, nades, alarms]) l.length = 0; hurt.clear(); for (const it of items) { it.dead = it.lit = 0; it.hp = it.max; } G.quake = 0; refresh(); }
  return { Q, init, clear, sweep, update, draw, lights, blast, hit, hurtCar, explode, rocket, lob, arc, path, toss, owner, fire, busy, wrecks, fires, items, bits, nades, rockets, hurt, alarms, n, sprites, get solids() { return solids; }, FUSE };
})();
