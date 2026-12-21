/* peds: people walk the sidewalks, stop to look at their phones, cross at corners when it is clear,
   jump out of the way of a scooter coming at them, and talk about it. Dogs guard their yards. */
G.peds = (function () {
  const list = [], R = G.rng(4242);
  const DODGE = ['Watch out!', 'Damn, bro!', 'Slow down!', 'Bruh!', 'You see me?!', 'Whoa!'];
  const HIT = ['You blind?!', 'Really?!', 'I\'m calling somebody!', 'Ow, man!'];
  function perim(L) { return 2 * ((L[2] - L[0]) + (L[3] - L[1])); }
  function at(L, u) {
    const w = L[2] - L[0], h = L[3] - L[1], p = perim(L); u = ((u % p) + p) % p;
    if (u < w) return [L[0] + u, L[1]];
    if (u < w + h) return [L[2], L[1] + u - w];
    if (u < 2 * w + h) return [L[2] - (u - w - h), L[3]];
    return [L[0], L[3] - (u - 2 * w - h)];
  }
  function corners(L) { const w = L[2] - L[0], h = L[3] - L[1]; return [[0, L[0], L[1]], [w, L[2], L[1]], [w + h, L[2], L[3]], [2 * w + h, L[0], L[3]]]; }
  function spawn(n) {
    const loops = G.city.loops;
    for (let i = 0; i < n; i++) {
      const li = Math.floor(R() * loops.length), L = loops[li], u = R() * perim(L), [x, z] = at(L, u);
      list.push({ id:i, li, u, x, z, h: 0, dir: R() < .5 ? 1 : -1, spd: 1.05 + R() * .55, state: 'walk', t: 0, phase: R() * 6, look: G.models.randomLook(R), active: true, say: 0, cross: null, down: 0, night: R() < .45, hp: 60 });
    }
  }
  function carNear(x, z, r) { for (const c of G.traffic.cars) if (Math.abs(c.x - x) < r && Math.abs(c.z - z) < r) return true; return false; }
  let recycleT = 0;
  function update(dt, hour) {
    const P = G.player.S, loops = G.city.loops;
    // walkers that wander far off come back around the corner near you
    if ((recycleT -= dt) <= 0) { recycleT = .3; const p = list.find(q => (q.state === 'walk' || q.state === 'out') && Math.hypot(q.x - P.x, q.z - P.z) > 170);
      if (p && p.state === 'out') { p.state = 'walk'; p.hp = 60; p.down = 0; }
      if (p) for (let t = 0; t < 20; t++) { const li = Math.floor(R() * loops.length), L = loops[li], u = R() * perim(L), [x, z] = at(L, u), d = Math.hypot(x - P.x, z - P.z);
        if (d > 45 && d < 140) { Object.assign(p, { li, u, x, z, cross: null }); break; } } }
    // Hurry during showers and rush hours, linger near stores at lunch.
    const wet=G.settings.weather==='rain'||(G.settings.weather!=='clear' && weather(hour,G.runnr.day(),'auto').rain>.4);
    const rush=(hour>=7&&hour<9)||(hour>=16&&hour<18);
    const late = hour < 5.5 || hour > 22.5;
    for (const p of list) {
      p.active = !(late && !p.night);
      if (!p.active) continue;
      p.say -= dt;
      const ox = p.x, oz = p.z;
      if (p.state === 'out') { p.down = Math.min(1, p.down + dt * 4); continue; }
      if (p.state === 'down') { p.down = Math.min(1, p.down + dt * 4); p.t -= dt; if (p.t <= 0) { p.state = 'walk'; p.down = 0; G.hud.bubble([p.x, 2, p.z], G.pick(R, HIT), 2); } continue; }
      if (p.state === 'flee') {
        p.t -= dt; const fx = p.x - p.fx, fz = p.z - p.fz, fd = Math.hypot(fx, fz) || 1;
        let nx = p.x + fx / fd * 4.6 * dt, nz = p.z + fz / fd * 4.6 * dt;
        for (const b of G.city.query(nx, nz, 1)) if (b.h > .5 && nx > b.x0 - .3 && nx < b.x1 + .3 && nz > b.z0 - .3 && nz < b.z1 + .3) { nx = p.x + fz / fd * 4.6 * dt * p.side; nz = p.z - fx / fd * 4.6 * dt * p.side; break; }
        p.x = nx; p.z = nz;
        if (p.t <= 0) { p.state = 'return'; }
        const mx = p.x - ox, mz = p.z - oz, mv = Math.hypot(mx, mz); if (mv > .001) { p.h = Math.atan2(mx, mz); p.phase += mv * 3; } p.moving = true;
        continue;
      }
      // dodge a scooter headed our way
      const dx = p.x - P.x, dz = p.z - P.z, d = Math.hypot(dx, dz);
      if (P.fall <= 0 && P.mode === 'ride' && Math.abs(P.v) > 3 && d < 6.5 && p.state !== 'dodge') {
        const f = dx * Math.sin(P.h) + dz * Math.cos(P.h), l = dx * Math.cos(P.h) - dz * Math.sin(P.h);
        if (f > 0 && Math.abs(l) < 1.4 && R() < dt * 6) {
          p.state = 'dodge'; p.t = .55; const side = l >= 0 ? 1 : -1;
          p.dx = Math.cos(P.h) * side; p.dz = -Math.sin(P.h) * side;
          if (p.say <= 0) { G.hud.bubble([p.x, 2, p.z], G.pick(R, DODGE), 1.6); p.say = 5; G.emit && G.emit('scare', p); }
        }
      }
      // collision with the scooter
      if (d < .72 && P.fall <= 0) {
        if (Math.abs(P.v) > 2.2 && P.mode === 'ride') { G.player.crash(Math.abs(P.v) * .7, 'ped'); p.state = 'down'; p.t = 3.2; p.down = 0; G.emit && G.emit('pedhit', p); continue; }
        const k = (.72 - d) / (d || 1); p.x += dx * k; p.z += dz * k;
      }
      if (p.state === 'dodge') {
        p.x += p.dx * 4.2 * dt; p.z += p.dz * 4.2 * dt; p.t -= dt;
        if (p.t <= 0) { p.state = 'return'; }
      } else if (p.state === 'return') {
        const [tx, tz] = at(loops[p.li], p.u), ddx = tx - p.x, ddz = tz - p.z, dd = Math.hypot(ddx, ddz);
        if (dd < .2) p.state = 'walk'; else { p.x += ddx / dd * p.spd * dt; p.z += ddz / dd * p.spd * dt; }
      } else if (p.state === 'idle') {
        p.t -= dt; if (p.t <= 0) p.state = 'walk';
      } else if (p.state === 'wait') {
        if (!carNear((p.x + p.cross.x) / 2, (p.z + p.cross.z) / 2, 16)) p.state = 'cross';
        else { p.t -= dt; if (p.t <= 0) { p.state = 'walk'; p.cross = null; } }
      } else if (p.state === 'cross') {
        const ddx = p.cross.x - p.x, ddz = p.cross.z - p.z, dd = Math.hypot(ddx, ddz);
        if (dd < .3) { p.li = p.cross.li; p.u = p.cross.u; p.state = 'walk'; p.cross = null; }
        else { p.x += ddx / dd * p.spd * 1.25 * dt; p.z += ddz / dd * p.spd * 1.25 * dt; }
      } else {
        const L = loops[p.li], u0 = p.u; p.u += p.dir * p.spd * (wet?1.5:rush?1.23:1) * dt;
        if(!wet && hour>=11 && hour<14 && p.lunch!==G.runnr.day() && G.city.restaurants.some(r=>Math.hypot(r.x-p.x,r.z-p.z)<9)){
          p.lunch=G.runnr.day();p.state='idle';p.t=6;p.phone=true;
        }
        const pr = perim(L);
        for (const [cu, cx, cz] of corners(L)) {
          const crossed = p.dir > 0 ? (u0 < cu && p.u >= cu) || (cu === 0 && u0 > pr - 1 && p.u >= pr) : (u0 > cu && p.u <= cu) || (cu === 0 && u0 < 1 && p.u < 0);
          if (crossed && R() < .3) { const t = crossTarget(p.li, cx, cz); if (t) { p.cross = t; p.state = 'wait'; p.t = 8; p.u = cu; break; } }
        }
        p.u = ((p.u % pr) + pr) % pr;
        [p.x, p.z] = at(L, p.u);
        if (R() < dt * .03) { p.state = 'idle'; p.t = 2 + R() * 5; p.phone = R() < .6; }
      }
      const mx = p.x - ox, mz = p.z - oz, mv = Math.hypot(mx, mz);
      if (mv > .001) { p.h += G.angDiff(p.h, Math.atan2(mx, mz)) * Math.min(1, dt * 10); p.phase += mv * 3.4; }
      p.moving = mv / dt > .3;
    }
    updateDogs(dt);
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
      const y = d.yard, dist = Math.hypot(P.x - d.x, P.z - d.z);
      d.bark -= dt; d.t -= dt;
      let tx = d.tx, tz = d.tz, spd = 1.2;
      if (dist < 12) { tx = G.clamp(P.x, y[0], y[2]); tz = G.clamp(P.z, y[1], y[3]); spd = 4.5;
        if (d.bark <= 0) { d.bark = 1.4 + Math.random(); G.hud.bubble([d.x, 1.3, d.z], d.size < .6 ? 'yip yip!' : 'WOOF!', .9); G.audio && G.audio.bark(dist, d.size); G.emit && G.emit('dog', d); } }
      else if (d.t <= 0) { d.t = 3 + Math.random() * 5; d.tx = y[0] + Math.random() * (y[2] - y[0]); d.tz = y[1] + Math.random() * (y[3] - y[1]); tx = d.tx; tz = d.tz; }
      const dx = tx - d.x, dz = tz - d.z, dd = Math.hypot(dx, dz);
      if (dd > .3) { d.x += dx / dd * spd * dt; d.z += dz / dd * spd * dt; d.h = Math.atan2(dx, dz); d.run = spd > 2; } else d.run = false;
      d.mul = d.mul || G.col(DOGCOL[d.breed] || '#8a6a4a');
    }
  }
  function draw(out, shadow, cam) {
    const f = cam.focus;
    for (const p of list) {
      if (!p.active) continue;
      const dx = p.x - f[0], dz = p.z - f[2]; if (dx * dx + dz * dz > 95 * 95) continue;
      const sw = p.moving ? Math.sin(p.phase) * .55 : 0;
      const pose = p.state === 'down' || p.state === 'out' ? { down: p.down, armL: -2.8, armR: -.3 }
        : p.state === 'flee' ? { legL: sw * 1.4, legR: -sw * 1.4, armL: -1.2 - sw, armR: -1.2 + sw, lean: .25 }
        : p.state === 'dodge' ? { armL: -2.4, armR: -2.4, legL: .5, legR: -.5, lean: -.25 }
        : p.state === 'idle' && p.phone ? { armR: -1.6, armL: 0, legL: 0, legR: 0, lean: .08 }
        : { legL: sw, legR: -sw, armL: -sw * .8, armR: sw * .8 };
      const n0 = out.length;
      G.models.drawPerson(out, p.x, .16, p.z, p.h, p.look, pose);
      if (dx * dx + dz * dz < 40 * 40) for (let i = n0; i < out.length; i++) shadow.push({ mesh: out[i].mesh, m: out[i].m });
    }
    for (const d of G.city.dogs) {
      const dx = d.x - f[0], dz = d.z - f[2]; if (dx * dx + dz * dz > 80 * 80) continue;
      const hop = d.run ? Math.abs(Math.sin(performance.now() / 70)) * .08 : 0;
      const m = G.M4.mul(G.M4.trs(d.x, .16 + hop, d.z, d.h || 0), new Float32Array([d.size, 0, 0, 0, 0, d.size, 0, 0, 0, 0, d.size, 0, 0, 0, 0, 1]));
      out.push({ mesh: G.models.dog, m, mul: d.mul }); shadow.push({ mesh: G.models.dog, m });
    }
  }
  /* gunfire and fights: people nearby run away from the spot, some yell */
  const SCREAM = ['AAAH!', 'They shooting!', 'RUN!', 'Oh my God!', 'Get down!', 'Call 911!'];
  function panic(x, z, r) {
    for (const p of list) {
      if (!p.active || p.state === 'down' || p.state === 'out') continue;
      if (Math.hypot(p.x - x, p.z - z) > r) continue;
      p.state = 'flee'; p.t = 6 + R() * 5; p.fx = x; p.fz = z; p.side = R() < .5 ? 1 : -1; p.cross = null;
      if (p.say <= 0 && R() < .35) { G.hud.bubble([p.x, 2, p.z], G.pick(R, SCREAM), 1.4); p.say = 4; }
    }
  }
  function hurt(p, dmg, fx, fz) {
    if (p.state === 'out') return false;
    p.hp -= dmg;
    if (p.hp <= 0) { p.state = 'out'; p.down = 0; return true; }
    p.state = 'flee'; p.t = 8; p.fx = fx; p.fz = fz; p.side = 1; return false;
  }
  /* how many people could see something happen here */
  function witnesses(x, z, r) { let n = 0; for (const p of list) if (p.active && p.state !== 'out' && p.state !== 'down' && Math.hypot(p.x - x, p.z - z) < r) n++; return n; }
  return { list, spawn, update, draw, panic, hurt, witnesses };
})();
