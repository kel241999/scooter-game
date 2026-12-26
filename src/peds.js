/* peds: people walk the sidewalks, stop to look at their phones, cross at corners when it is clear,
   jump out of the way of a scooter coming at them, and talk about it. Others sit at bus stops and on benches,
   lean on walls, talk in pairs or dance by a speaker. When you land something wild they cheer and film you.
   Dogs guard their yards. */
G.peds = (function () {
  const town = [], R = G.rng(4242); let list = town;   // list: everybody around you. In a building it is whoever is in there with you (inside.js)
  const swap = l => { list = l || town; };
  const hyp = (x, z) => Math.sqrt(x * x + z * z);   // Math.hypot is many times slower
  const DODGE = ['Watch out!', 'Damn, bro!', 'Slow down!', 'Bruh!', 'You see me?!', 'Whoa!'];
  const HYPE = ['AYYY!', 'Sheesh!', 'Do it again!', 'Yo, you see that?!', 'No way!', 'I got that on video!', 'Okay, scooter!', 'WOOO!'];
  const NUDGE = ['Damn, bro!', 'Slow down!', 'You see me?!', 'You blind?!', 'Really?!'];   // a light bump
  const HIT = ['You blind?!', 'Really?!', 'I\'m calling somebody!', 'Ow, man!'];
  /* what you hear when you stand next to people who are talking to each other, or to their phone */
  const TALK = ['So I told her, it’s not the dog. It’s you.', 'You ever eat at Big Mama’s on a Sunday? Get there early.', 'They raised the rent again. Again!', 'My cousin bought one of those scooters. Sold it in a week.', 'Don’t look now. ...Okay, now look.', 'Twelve dollars. For a sandwich.', 'She said seven. It’s nine.', 'If it rains one more time, I’m moving.', 'Who’s watching the kids? ...I thought YOU were watching the kids.', 'You smell that? Somebody’s grilling.', 'He owes me forty bucks, and he waves at me like nothing happened.', 'I’m on my break. I’ve been on my break since ten.', 'Did you see that delivery guy last night? Flew right off the ramp.', 'I don’t trust a man who irons his jeans.', 'It’s not that hot. ...It’s pretty hot.', 'They closed that place? I loved that place.', 'Between you and me, I never liked that couch.', 'Tell your mother I said hello.', 'You can hear the water from here, if everybody shuts up.', 'I’m not saying I believe in ghosts. I’m saying the light was off.'];
  const CALL = ['No. No. ...No. Okay, yes.', 'I’m five minutes away. ...I haven’t left yet.', 'Can you hear me? ...How about now?', 'I’m outside. Where are you?', 'Did you feed the cat? ...Did you feed it twice?', 'Read me the list again. Slower.', 'Baby, I said I was sorry. I said it twice.', 'I can’t talk right now, I’m busy. ...Nothing. Standing here.'];
  let gabT = 4; const told = [];
  function gab(dt) {
    if ((gabT -= dt) > 0) return; gabT = 3 + Math.random() * 4; const P = G.player.S, c = G.combat && G.combat.st; if (!G.hud || !c || c.wanted || c.heat > 0 || Math.abs(P.v) > 5 || (G.mission && G.mission.scene)) return;
    const near = list.filter(p => p.active && p.state === 'act' && p.say <= 0 && /^(talk|smoke|call)$/.test(p.act) && hyp(p.x - P.x, p.z - P.z) < 8.5); if (!near.length) return;
    const p = near[Math.floor(Math.random() * near.length)], v = G.voice && G.voice.of(p), L = (p.act === 'call' ? CALL : TALK).filter(t => !told.includes(t)), K = v ? L.filter(t => G.voice.has(v, t)) : [], t = (K.length ? K : L)[Math.floor(Math.random() * (K.length || L.length))]; if (!t) { told.length = 0; return; }
    told.push(t); if (told.length > 14) told.shift(); p.say = 6; G.hud.bubble([p.x, 2.05, p.z], t, Math.max(1.8, .8 + t.length * .055), p);
  }
  function perim(L) { return 2 * ((L[2] - L[0]) + (L[3] - L[1])); }
  function at(L, u) {
    const w = L[2] - L[0], h = L[3] - L[1], p = perim(L); u = ((u % p) + p) % p;
    if (u < w) return [L[0] + u, L[1]];
    if (u < w + h) return [L[2], L[1] + u - w];
    if (u < 2 * w + h) return [L[2] - (u - w - h), L[3]];
    return [L[0], L[3] - (u - 2 * w - h)];
  }
  function corners(L) { if (L.cn) return L.cn; const w = L[2] - L[0], h = L[3] - L[1]; return L.cn = [[0, L[0], L[1]], [w, L[2], L[1]], [w + h, L[2], L[3]], [2 * w + h, L[0], L[3]]]; }
  function spawn(n) {
    const loops = G.city.loops;
    for (let i = 0; i < n; i++) {
      const li = Math.floor(R() * loops.length), L = loops[li], u = R() * perim(L), [x, z] = at(L, u);
      list.push({ id:i, li, u, x, z, h: 0, dir: R() < .5 ? 1 : -1, spd: 1.05 + R() * .55, state: 'walk', t: 0, phase: R() * 6, seed: R() * 6, look: G.models.randomLook(R), active: true, say: 0, cross: null, down: 0, night: R() < .45, hp: 60 });
    }
    if (G.city.spots) settle();
  }
  /* people who have somewhere to be: benches, bus stops, shop fronts, corners */
  function actor(act, x, z, h, y = .15) { const look = G.models.randomLook(R); list.push({ id: list.length, act, spot: { x, z, h, y }, li: 0, u: 0, x, z, h, dir: 1, spd: 1.2 + R() * .4, state: 'act', t: 0, phase: R() * 6, seed: R() * 6, look, active: true, say: 0, cross: null, down: 0, night: R() < .4, hp: 60 }); return list[list.length - 1]; }
  function settle() {
    const C = G.city; for (const s of C.spots || []) if (R() < .42) actor(s.kind, s.x, s.z, s.h, s.y);
    for (const r of C.restaurants) { if (R() < .55) { const a = R() < .5 ? -1 : 1, x = r.x + a * (2.2 + R()), z = r.z - .6; actor('talk', x, z, a * -.2 + Math.PI / 2 * a * -1); actor(R() < .5 ? 'talk' : 'smoke', x - a * .95, z + .15, Math.PI / 2 * a); } else if (R() < .6) actor(G.pick(R, ['phone', 'lean', 'call']), r.x + (R() < .5 ? -3.1 : 3.1), r.z - 2.05, 0); }
    for (const h of C.houses) if (R() < .10) actor(G.pick(R, ['phone', 'smoke', 'call']), h.x + .9, h.z + (h.z > 0 ? 0 : 0), R() * 6);
    for (const sk of C.places.skate || []) for (const [k, x, z, h] of sk.crowd || []) actor(k, x, z, h);
    for (const b of C.blocks) if (b.t === 'P' || b.t === 'J') for (let k = 0; k < 3; k++) { const x = (b.x0 + b.x1) / 2 + (R() - .5) * 26, z = (b.z0 + b.z1) / 2 + 14 + R() * 6; if (![...C.query(x, z, 1)].some(q => x > q.x0 - .5 && x < q.x1 + .5 && z > q.z0 - .5 && z < q.z1 + .5)) actor(k === 0 ? 'dance' : 'talk', x, z, R() * 6); }
  }
  /* someone just saw you land a combo: nearby people turn, cheer and film. Returns how many */
  function watch(x, z, total) { let n = 0; for (const p of list) { if (!p.active || !['walk', 'idle', 'act'].includes(p.state) || hyp(p.x - x, p.z - z) > 28) continue; n++; if (total < 350) continue; p.state = 'gawk'; p.t = 2.2 + R() * 1.6; p.gawk = R() < .5 ? 'film' : 'cheer'; if (n < 4 && p.say <= 0) { G.hud.bubble([p.x, 2.05, p.z], G.pick(R, HYPE), 1.8, p); p.say = 3; } } return n; }
  function carNear(x, z, r) { for (const c of G.traffic.cars) if (Math.abs(c.x - x) < r && Math.abs(c.z - z) < r) return true; return false; }
  let recycleT = 0, tick = 0;
  const rate = () => 3.4;
  function update(dt, hour) {
    const P = G.player.S, loops = G.city.loops;
    // walkers that wander far off come back around the corner near you
    if ((recycleT -= dt) <= 0) { recycleT = .3; for (const q of list) if (q.spot && q.state === 'out' && hyp(q.x - P.x, q.z - P.z) > 120) { q.state = 'act'; q.hp = 60; q.down = 0; q._w = null; Object.assign(q, { x: q.spot.x, z: q.spot.z, h: q.spot.h }); } const p = list.find(q => !q.spot && (q.state === 'walk' || q.state === 'out') && hyp(q.x - P.x, q.z - P.z) > 135);
      if (p && p.state === 'out') { p.state = 'walk'; p.hp = 60; p.down = 0; p._w = null; }
      if (p) for (let t = 0; t < 20; t++) { const li = Math.floor(R() * loops.length), L = loops[li], u = R() * perim(L), [x, z] = at(L, u), d = hyp(x - P.x, z - P.z);
        if (d > 40 && d < 115) { Object.assign(p, { li, u, x, z, cross: null }); break; } } }
    // Hurry during showers and rush hours, linger near stores at lunch.
    const wet = G.SKY && G.SKY.W.rain > .35;
    const rush=(hour>=7&&hour<9)||(hour>=16&&hour<18);
    const late = hour < 5.5 || hour > 22.5, lunch = !wet && hour >= 11 && hour < 14, today = lunch ? G.runnr.day() : 0; tick++;
    for (const p of list) {
      p.active = !(late && !p.night);
      if (!p.active) continue;
      p.say -= dt;
      const ox = p.x, oz = p.z;
      if (p.state === 'out') { p.down = Math.min(1, p.down + dt * 4); continue; }
      if (p.rising > G.simT && p.state !== 'down' && p.state !== 'out') continue;   // on the way back up
      if (p.mad && p.state === 'walk') { p.mad = false; if (G.combat.hothead(p)) { Object.assign(p, { state: 'out', x: 1e4, z: 1e4, look: G.models.randomLook(R), _a: null, _w: null }); continue; } }   // up again, and mad about it
      if (p.state === 'down') { p.down = Math.min(1, p.down + dt * 4); p.t -= dt; if (p.t <= 0) { p.state = p.spot ? 'return' : 'walk'; p.down = 0; if (p.blown) { p.blown = false; p.state = 'flee'; p.t = 9; p.fx = P.x; p.fz = P.z; p.side = R() < .5 ? 1 : -1; } else G.hud.bubble([p.x, 2, p.z], G.pick(R, HIT), 2, p); } continue; }
      if (p.state === 'flee') {
        p.t -= dt; const fx = p.x - p.fx, fz = p.z - p.fz, fd = hyp(fx, fz) || 1;
        let nx = p.x + fx / fd * 4.6 * dt, nz = p.z + fz / fd * 4.6 * dt;
        for (const b of G.city.query(nx, nz, 1)) if (b.h > .5 && nx > b.x0 - .3 && nx < b.x1 + .3 && nz > b.z0 - .3 && nz < b.z1 + .3) { nx = p.x + fz / fd * 4.6 * dt * p.side; nz = p.z - fx / fd * 4.6 * dt * p.side; break; }
        p.x = nx; p.z = nz;
        if (p.t <= 0) { p.state = 'return'; }
        const mx = p.x - ox, mz = p.z - oz, mv = hyp(mx, mz); if (mv > .001) { p.h = Math.atan2(mx, mz); p.phase += mv * rate(4.6); } p.moving = true; p.vel = 4.6;
        continue;
      }
      // dodge a scooter headed our way
      const dx = p.x - P.x, dz = p.z - P.z, d = hyp(dx, dz);
      if (P.fall <= 0 && P.mode === 'ride' && Math.abs(P.v) > 3 && d < 6.5 && p.state !== 'dodge') {
        const f = dx * Math.sin(P.h) + dz * Math.cos(P.h), l = dx * Math.cos(P.h) - dz * Math.sin(P.h);
        if (f > 0 && Math.abs(l) < 1.4 && R() < dt * 6) {
          p.state = 'dodge'; p.t = .55; const side = l >= 0 ? 1 : -1;
          p.dx = Math.cos(P.h) * side; p.dz = -Math.sin(P.h) * side;
          if (p.say <= 0) { G.hud.bubble([p.x, 2, p.z], G.pick(R, DODGE), 1.6, p); p.say = 5; G.emit && G.emit('scare', p); }
        }
      }
      // collision with the scooter
      if (d < .72 && P.fall <= 0 && P.y < 1.3) {
        if (Math.abs(P.v) > 2.2 && P.mode === 'ride' && !(p.bumpT > G.combat.st.now)) {
          if (G.combat.ranInto(p)) { p.state = 'down'; p.t = 3.2; p.down = 0; p.mad = !p.spot && R() < .12; continue; }   // hard: they go down. One in eight gets up swinging
          const side = dx * Math.cos(P.h) - dz * Math.sin(P.h) >= 0 ? 1 : -1; p.state = 'dodge'; p.t = .4; p.dx = Math.cos(P.h) * side; p.dz = -Math.sin(P.h) * side; p.cross = null;
          if (p.say <= 0) { G.hud.bubble([p.x, 2, p.z], G.pick(R, NUDGE), 1.6, p); p.say = 4; } continue; }
        const k = (.72 - d) / (d || 1); p.x += dx * k; p.z += dz * k;
      }
      if (p.state === 'dodge') {
        p.x += p.dx * 4.2 * dt; p.z += p.dz * 4.2 * dt; p.t -= dt;
        if (p.t <= 0) { p.state = 'return'; }
      } else if (p.state === 'return') {
        const [tx, tz] = p.spot ? [p.spot.x, p.spot.z] : at(loops[p.li], p.u), ddx = tx - p.x, ddz = tz - p.z, dd = hyp(ddx, ddz);
        if (dd < .2) { p.state = p.spot ? 'act' : 'walk'; if (p.spot) { p.x = tx; p.z = tz; p.h = p.spot.h; } } else { p.x += ddx / dd * p.spd * dt; p.z += ddz / dd * p.spd * dt; }
      } else if (p.state === 'idle') {
        p.t -= dt; if (p.t <= 0) p.state = p.spot ? 'act' : 'walk';
      } else if (p.state === 'hands') {   // somebody is holding a gun on them
        p.t -= dt; p.h += G.angDiff(p.h, Math.atan2(P.x - p.x, P.z - p.z)) * Math.min(1, dt * 7); if (p.t <= 0) { p.state = 'flee'; p.t = 7; p.fx = P.x; p.fz = P.z; p.side = R() < .5 ? 1 : -1; }
      } else if (p.state === 'gawk') {
        p.t -= dt; const g = p.gx != null; p.h += G.angDiff(p.h, Math.atan2((g ? p.gx : P.x) - p.x, (g ? p.gz : P.z) - p.z)) * Math.min(1, dt * 6); if (p.t <= 0) { p.gx = null; p.state = p.spot ? 'act' : 'walk'; if (p.spot) p.h = p.spot.h; }
      } else if (p.state === 'act') {
        if (p.act !== 'sit' && p.act !== 'lean' && d < 3.2) p.look_ = Math.atan2(P.x - p.x, P.z - p.z); else p.look_ = null;
      } else if (p.state === 'wait') {
        if (!carNear((p.x + p.cross.x) / 2, (p.z + p.cross.z) / 2, 16)) p.state = 'cross';
        else { p.t -= dt; if (p.t <= 0) { p.state = 'walk'; p.cross = null; } }
      } else if (p.state === 'cross') {
        const ddx = p.cross.x - p.x, ddz = p.cross.z - p.z, dd = hyp(ddx, ddz);
        if (dd < .3) { p.li = p.cross.li; p.u = p.cross.u; p.state = 'walk'; p.cross = null; }
        else { p.x += ddx / dd * p.spd * 1.25 * dt; p.z += ddz / dd * p.spd * 1.25 * dt; }
      } else {
        const L = loops[p.li], u0 = p.u; p.u += p.dir * p.spd * (wet?1.5:rush?1.23:1) * dt;
        if (lunch && p.lunch !== today && (tick + p.id) % 20 === 0) for (const r of G.city.restaurants) { const rx = r.x - p.x, rz = r.z - p.z; if (rx * rx + rz * rz < 81) { p.lunch = today; p.state = 'idle'; p.t = 6; p.phone = true; break; } }
        const pr = perim(L);
        for (const cn of corners(L)) {
          const cu = cn[0], cx = cn[1], cz = cn[2], crossed = p.dir > 0 ? (u0 < cu && p.u >= cu) || (cu === 0 && u0 > pr - 1 && p.u >= pr) : (u0 > cu && p.u <= cu) || (cu === 0 && u0 < 1 && p.u < 0);
          if (crossed && R() < .3) { const t = crossTarget(p.li, cx, cz); if (t) { p.cross = t; p.state = 'wait'; p.t = 8; p.u = cu; break; } }
        }
        p.u = ((p.u % pr) + pr) % pr;
        [p.x, p.z] = at(L, p.u);
        if (R() < dt * .03) { p.state = 'idle'; p.t = 2 + R() * 5; p.phone = R() < .6; }
      }
      const mx = p.x - ox, mz = p.z - oz, mv = hyp(mx, mz);
      if (mv > .001 && p.state !== 'act' && p.state !== 'gawk' && p.state !== 'hands') { p.h += G.angDiff(p.h, Math.atan2(mx, mz)) * Math.min(1, dt * 10); p.phase += mv * rate(mv / dt); }
      p.moving = mv / dt > .3; p.vel = mv / dt;
    }
    updateDogs(dt); gab(dt);
  }
  /* corner of a neighbouring block across one street */
  function crossTarget(li, cx, cz) {
    const loops = G.city.loops, opts = [];
    loops.forEach((L, i) => {
      if (i === li) return;
      for (const [cu, x, z] of corners(L)) {
        const dx = Math.abs(x - cx), dz = Math.abs(z - cz);
        if ((dx < .5 && dz > 10 && dz < 30) || (dz < .5 && dx > 10 && dx < 30)) opts.push({ li: i, u: cu, x, z });
      }
    });
    return opts.length ? G.pick(R, opts) : null;
  }
  const DOGCOL = { 'pit bull': '#8a8a8a', 'German shepherd': '#6a4a2a', chihuahua: '#d8b080', rottweiler: '#1a1410', lab: '#d8b46a', husky: '#b8bcc4', boxer: '#a8682a' };
  function updateDogs(dt) {
    const P = G.player.S;
    for (const d of G.city.dogs) {
      const y = d.yard, dist = hyp(P.x - d.x, P.z - d.z); if (dist > 110) continue;
      d.bark -= dt; d.t -= dt;
      let tx = d.tx, tz = d.tz, spd = 1.2;
      if (dist < 12) { tx = G.clamp(P.x, y[0], y[2]); tz = G.clamp(P.z, y[1], y[3]); spd = 4.5;
        if (d.bark <= 0) { d.bark = d.barkTop = 1.4 + Math.random(); G.hud.bubble([d.x, 1.3, d.z], d.size < .6 ? 'yip yip!' : 'WOOF!', .9); G.audio && G.audio.bark(dist, d.size); G.emit && G.emit('dog', d); } }
      else if (d.t <= 0) { d.t = 3 + Math.random() * 5; d.tx = y[0] + Math.random() * (y[2] - y[0]); d.tz = y[1] + Math.random() * (y[3] - y[1]); tx = d.tx; tz = d.tz; }
      const dx = tx - d.x, dz = tz - d.z, dd = hyp(dx, dz);
      if (dd > .3) { d.x += dx / dd * spd * dt; d.z += dz / dd * spd * dt; d.h += G.angDiff(d.h, Math.atan2(dx, dz)) * Math.min(1, dt * 9); d.run = spd > 2; d.ph = (d.ph || 0) + spd * dt * (spd > 2 ? 3.6 : 7) / d.size; d.go = true; } else { d.run = false; d.go = false; if (dist < 12) d.h += G.angDiff(d.h, Math.atan2(P.x - d.x, P.z - d.z)) * Math.min(1, dt * 8); }
      d.mul = d.mul || G.col(DOGCOL[d.breed] || '#8a6a4a');
    }
  }
  /* what somebody is up to, in the words the character system knows */
  const ACT = { phone: { phone: 1 }, call: { phone: 2 }, talk: { talk: true }, smoke: { smoke: true }, sit: { sit: true }, lean: { lean: true }, dance: { dance: true }, film: { film: true }, cheer: { cheer: true }, crossed: { cross: true }, pockets: { pocket: true } };
  function draw(out, shadow, cam, sc) {
    const f = cam.focus, e = cam.eye, P = G.player.S, q = G.settings ? G.settings.gfx : 2, far = (q === 0 ? 55 : q === 1 ? 78 : 95) * Math.min(2.6, G.lodK || 1) * (1 - .1 * (G.R.thin || 0));
    for (const p of list) {
      if (!p.active) continue;
      const dx = p.x - f[0], dz = p.z - f[2], d2 = dx * dx + dz * dz; if (d2 > far * far || (d2 > 700 && !G.R.inView(p.x, 1, p.z, 2.6))) continue;
      const near = hyp(p.x - P.x, p.z - P.z), w = p.look.sty, down = p.state === 'down' || p.state === 'out'; let act;
      if (down) act = { down: p.down, prone: p.prone != null ? p.prone : w > .5, air: p.air }; else if (p.state === 'hands') act = { hands: true };
      else if (p.state === 'flee') act = { flee: true }; else if (p.state === 'dodge') act = { dodge: true };
      else if (p.state === 'gawk') act = Object.assign({}, ACT[p.gawk]);
      else if (p.state === 'act') act = Object.assign({}, ACT[p.act]);
      else if (p.state === 'idle' && p.phone) act = { phone: w < .5 ? 1 : 2 };
      else if (p.state === 'idle' || p.state === 'wait') act = w < .3 ? { pocket: true } : w < .55 ? { cross: true } : {};
      else act = w > .9 ? { phone: 2 } : w < .12 ? { pocket: true } : {};
      if (near < 9 && !down && p.state !== 'flee' && !act.dance && !act.phone && (p.state === 'gawk' || p.say > 2 || w > .35)) act.look = [P.x, P.y + 1.5, P.z];
      G.PEOPLE.draw(sc, p, p.x, p.act === 'sit' && p.state === 'act' ? p.spot.y : .16 + (p.fy || 0), p.z, p.h, p.look, act);
    }
    for (const d of G.city.dogs) { const dx = d.x - f[0], dz = d.z - f[2]; if (dx * dx + dz * dz > 75 * 75 || !G.R.inView(d.x, .5, d.z, 2)) continue; G.DOGS.draw(sc, d, .16); }
  }
  /* gunfire and fights: people nearby run away from the spot, some yell */
  const SCREAM = ['AAAH!', 'They shooting!', 'RUN!', 'Oh my God!', 'Get down!', 'Call 911!'];
  function panic(x, z, r) {
    for (const p of list) {
      if (!p.active || p.state === 'down' || p.state === 'out') continue;
      if (hyp(p.x - x, p.z - z) > r) continue;
      p.state = 'flee'; p.t = 6 + R() * 5; p.fx = x; p.fz = z; p.side = R() < .5 ? 1 : -1; p.cross = null;
      if (p.say <= 0 && R() < .35) { G.hud.bubble([p.x, 2, p.z], G.pick(R, SCREAM), 1.4, p); p.say = 4; }
    }
  }
  const BEG = ['Okay, okay!', 'Don\'t shoot!', 'Take it easy!', 'Please, man!', 'I don\'t want trouble!'];
  function holdUp(p) { if (p.state === 'hands') { p.t = Math.max(p.t, .5); return; } if (['out', 'down', 'flee'].includes(p.state)) return; p.state = 'hands'; p.t = 1.1; p.cross = null; if (p.say <= 0) { G.hud.bubble([p.x, 2.1, p.z], G.pick(R, BEG), 1.6, p); p.say = 5; } }
  function hurt(p, dmg, fx, fz) {
    if (p.state === 'out') return false;
    p.hp -= dmg;
    if (p.hp <= 0) { p.state = 'out'; p.down = 0; return true; }
    p.state = 'flee'; p.t = 8; p.fx = fx; p.fz = fz; p.side = 1; return false;
  }
  /* the driver of a car that is on fire jumps out and runs: somebody from far away takes that part. Returns them */
  function bail(x, z, look, fx, fz) {
    const P = G.player.S, p = list.find(q => !q.spot && (q.state === 'walk' || q.state === 'idle') && hyp(q.x - P.x, q.z - P.z) > 75 && hyp(q.x - x, q.z - z) > 60); if (!p) return null;
    const loops = G.city.loops; let bd = 1e9; for (let li = 0; li < loops.length; li++) { const L = loops[li], n = perim(L); for (let u = 0; u < n; u += 6) { const [a, b] = at(L, u), d = hyp(a - x, b - z); if (d < bd) { bd = d; p.li = li; p.u = u; } } }
    if (look) p.look = Object.assign({}, look, { s: Math.max(look.s || 1, .96) }); Object.assign(p, { x, z, state: 'flee', t: 9, fx, fz, side: R() < .5 ? 1 : -1, cross: null, hp: 60, down: 0, active: true, night: true, say: 0, _a: null }); G.hud.bubble([x, 2, z], G.pick(R, ['My car!', 'It\'s gonna blow!', 'GET BACK!', 'Nooo, my whip!']), 1.8, p); return p;
  }
  /* how many people could see something happen here */
  function witnesses(x, z, r) { let n = 0; for (const p of list) if (p.active && p.state !== 'out' && p.state !== 'down' && hyp(p.x - x, p.z - z) < r) n++; return n; }
  return { get list() { return list; }, swap, spawn, update, draw, panic, hurt, holdUp, witnesses, watch, bail };
})();
