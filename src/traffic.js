/* traffic: cars drive the street grid and keep right. Two-lane streets have 4-way stops; the boulevards have
   two lanes each way, faster traffic and traffic lights. Cars keep their distance, brake for people and the
   scooter, honk when you block them, and speed off when shot at.
   Police cars patrol like everyone else; when the heat is on they run lights and siren, take the streets
   toward you without stopping, then pull up and let officers out (see combat.js). */
G.traffic = (function () {
  const cars = [], R = G.rng(99);
  const TYPES = ['sedan', 'coupe', 'suv', 'suv', 'pickup', 'hatch', 'sedan', 'van', 'sedan', 'cab', 'box', 'hatch'];
  const COLORS = ['#e9e9e6', '#151619', '#9ea3a8', '#5a5e63', '#6e1b1b', '#1b2a4a', '#4b1e26', '#2f4a3a', '#2c5a8a', '#8c3a1a', '#c8b02a'];
  const key = (i, j) => i * 100 + j;
  const hyp = (x, z) => Math.sqrt(x * x + z * z);   // Math.hypot is many times slower
  const C = () => G.city;

  function geo(a, b, lane) {
    const A = C().node(a[0], a[1]), B = C().node(b[0], b[1]), l = hyp(B[0] - A[0], B[1] - A[1]), d = [(B[0] - A[0]) / l, (B[1] - A[1]) / l];
    const hw = C().edgeHW(a, b), lanes = hw > 7 ? [2.5, 6.5] : [3];
    return { A, B, d, r: [-d[1], d[0]], lo: lanes[Math.min(lane, lanes.length - 1)], startOut: C().crossHW(b, a) + 1, endOut: C().crossHW(a, b) + 1, stop: C().crossHW(a, b) + 6.4, blvd: hw > 7 };
  }
  /* stop point and intersection entry for the edge the car is on (c.a -> c.b) */
  function edgePts(c) {
    const g = geo(c.a, c.b, c.lane), B = g.B, d = g.d, r = g.r, lo = g.lo, lim = g.blvd ? 15 : 10.5;
    c.pts.push({ x: B[0] - d[0] * g.stop + r[0] * lo, z: B[1] - d[1] * g.stop + r[1] * lo, stop: key(c.b[0], c.b[1]), axis: d[0] ? 'x' : 'z', limit: lim });
    c.pts.push({ x: B[0] - d[0] * g.endOut + r[0] * lo, z: B[1] - d[1] * g.endOut + r[1] * lo, limit: lim, out: true, edge: [c.a, c.b], lane: c.lane });
  }
  /* turn at c.b into the next street (toward c.goal if set), then that street's points */
  function extend(c) {
    const g = geo(c.a, c.b, c.lane), B = g.B, d = g.d, r = g.r, lo = g.lo;
    const nb = C().neighbors(c.b[0], c.b[1]).filter(n => !(n[0] === c.a[0] && n[1] === c.a[1]));
    let nxt;
    if (c.goal) { nb.sort((p, q) => (Math.abs(p[0] - c.goal[0]) + Math.abs(p[1] - c.goal[1])) - (Math.abs(q[0] - c.goal[0]) + Math.abs(q[1] - c.goal[1]))); nxt = c.story || R() < .9 ? nb[0] : G.pick(R, nb); }
    else nxt = G.pick(R, nb);
    const lane2 = C().edgeHW(c.b, nxt) > 7 ? (R() < .5 ? 0 : 1) : 0;
    const e2 = geo(c.b, nxt, lane2), lo2 = e2.lo;
    const p0 = [B[0] - d[0] * g.endOut + r[0] * lo, B[1] - d[1] * g.endOut + r[1] * lo], p2 = [B[0] + e2.d[0] * e2.startOut + e2.r[0] * lo2, B[1] + e2.d[1] * e2.startOut + e2.r[1] * lo2];
    const straight = Math.abs(d[0] * e2.d[0] + d[1] * e2.d[1]) > .9;
    const p1 = straight ? [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2] : [B[0] + r[0] * lo + e2.r[0] * lo2, B[1] + r[1] * lo + e2.r[1] * lo2];
    for (let k = 1; k <= 6; k++) { const t = k / 6, u = 1 - t;
      c.pts.push({ x: u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], z: u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1], turn: !straight, limit: 10.5 }); }
    c.a = c.b; c.b = nxt; c.lane = lane2;
    edgePts(c);
  }
  function place(c, a, b, t, lane) {
    const g = geo(a, b, lane);
    t = Math.min(t, hyp(g.B[0]-g.A[0],g.B[1]-g.A[1])-g.stop-2);
    const x = g.A[0] + g.d[0] * t + g.r[0] * g.lo, z = g.A[1] + g.d[1] * t + g.r[1] * g.lo;
    Object.assign(c, { x, z, h: Math.atan2(g.d[0], g.d[1]), a, b, lane, pts: [{ x, z }], k: 0, s: 0, wait: 0, passed: new Set(), claim: null, queued: null, hold: 0 });
    edgePts(c); extend(c); extend(c);
  }
  /* drop the planned route after the current street and plan again (used when a goal changes) */
  function replan(c) {
    let i = -1, n = c.k + 1; if (c.claim) { const e = c.pts.indexOf(c.claim.path[6]); if (e >= n) n = e; }   // already in a junction: finish that turn first
    for (let k = n; k < c.pts.length; k++) if (c.pts[k].out) { i = k; break; }
    if (i < 0) return;
    c.pts.length = i + 1; c.a = c.pts[i].edge[0]; c.b = c.pts[i].edge[1]; c.lane = c.pts[i].lane;
    for (const p of [...c.passed]) if (p > i) c.passed.delete(p);
    extend(c); extend(c);
  }
  function make(type, color, police) {
    const c = { type, mul: G.col(color), v: 0, honk: 0, blockT: 0, braking: false, max: 9.5 + R() * 3, police: !!police, mode: 'patrol', lights: false, flee: 0, goal: null };
    const k = G.models.cars[type]; c.L = k.L; c.W = k.W; return c;
  }
  function spawn(n, cops = 4) {
    const NX = C().NX, NZ = C().NZ; let tries = 0;
    while (cars.length < n + cops && tries++ < 2000) {
      const isCop = cars.filter(c => c.police).length < cops;
      const a = [Math.floor(R() * (NX + 1)), Math.floor(R() * (NZ + 1))], b = G.pick(R, C().neighbors(a[0], a[1]));
      const g = geo(a, b, 0), t = g.startOut + 4 + R() * 30;
      const x = g.A[0] + g.d[0] * t, z = g.A[1] + g.d[1] * t;
      if (cars.some(c => hyp(c.x - x, c.z - z) < 16)) continue;
      const c = isCop ? make('police', '#ffffff', true) : make(G.pick(R, TYPES), G.pick(R, COLORS));
      place(c, a, b, t, C().edgeHW(a, b) > 7 ? (R() < .5 ? 0 : 1) : 0);
      cars.push(c);
    }
  }
  /* a car a mission needs: from one corner toward the next, t metres in. send() gives it somewhere to be */
  function add(type, color, a, b, t = 26) { const c = make(type, color, type === 'police'); place(c, a, b, t, C().edgeHW(a, b) > 7 ? 1 : 0); c.v = 5; c.extra = true; cars.push(c); return c; }
  function send(c, n) { c.goal = n; c.mode = 'patrol'; replan(c); }
  /* bring a car back on a street near the player */
  function respawn(c, near = 55, far = 190) {
    const P = G.player.S, NX = C().NX, NZ = C().NZ, [pi, pj] = C().nearestNode(P.x, P.z);
    for (let tries = 0; tries < 40; tries++) {
      const a = [G.clamp(pi + Math.floor(R() * 7) - 3, 0, NX), G.clamp(pj + Math.floor(R() * 7) - 3, 0, NZ)];
      const b = G.pick(R, C().neighbors(a[0], a[1])), g = geo(a, b, 0), t = g.startOut + 4 + R() * 26;
      const x = g.A[0] + g.d[0] * t, z = g.A[1] + g.d[1] * t, pd = hyp(x - P.x, z - P.z);
      if (pd < near || pd > far) continue;
      if (cars.some(o => o !== c && hyp(o.x - x, o.z - z) < 16)) continue;
      place(c, a, b, t, C().edgeHW(a, b) > 7 ? (R() < .5 ? 0 : 1) : 0); c.v = 6; return true;
    }
    return false;
  }
  let recycleT = 0;
  function local(c, x, z) { const dx = x - c.x, dz = z - c.z, s = Math.sin(c.h), co = Math.cos(c.h); return [dx * s + dz * co, -(dx * co - dz * s)]; }
  // A reservation follows the actual turn curve. Non-conflicting lanes can
  // advance together, but the second driver cannot race into the same gap.
  let ticket = 0;
  function canEnter(c, i) {
    const path = c.pts, stop = path[i], end = path[i+7];
    if (!end) return false;
    const next = path[i+8], yaw = Math.atan2(next.x-end.x,next.z-end.z);
    const dx=Math.sin(yaw), dz=Math.cos(yaw);
    for (const o of cars) {
      if (o===c || Math.abs(o.x-stop.x)>40 || Math.abs(o.z-stop.z)>40) continue;
      if (o.pts[o.k+1]?.stop===stop.stop) {
        const [f,l]=local(c,o.x,o.z);
        if(f>0 && Math.abs(l)<2.15) return false;
      }
      const ahead = (o.x-end.x)*dx+(o.z-end.z)*dz;
      const side = (o.x-end.x)*dz-(o.z-end.z)*dx;
      if (Math.abs(side)<2.25 && ahead>=0 && ahead<6.6 && o.v<2) return false;
      if (o.pts[o.k+1]?.stop===stop.stop && o.pts[o.k+1].axis===stop.axis && o.wait>c.wait+.5 && o.wait>1.5 && !o.claim) return false;
      if (!C().signalFor(stop.stop) && o.queued===stop.stop && o.ticket<c.ticket && o.wait>.38 && !o.yielding) return false;
      if (o.claim && o.claim.node===stop.stop) {
        const first = Math.max(0, o.k - o.pts.indexOf(o.claim.path[0]));
        for (let k=i+1;k<=i+7;k++) for(let j=first;j<7;j++){
          const q=o.claim.path[j];
          if ((q.x-path[k].x)**2+(q.z-path[k].z)**2<11) return false;
        }
      }
      if (o.v<.4) for(let k=i+1;k<=i+7;k++) {
        if ((o.x-path[k].x)**2+(o.z-path[k].z)**2<10) return false;
      }
    }
    return true;
  }
  function enter(c,i) {
    c.passed.add(i); c.wait=0; c.queued=null;
    c.claim={node:c.pts[i].stop,path:c.pts.slice(i+1,i+8)};
  }
  /* where all cars are right now, and everybody on foot sorted into squares of 24 m. Nearly all of them are too far apart to matter to each
     other, and this finds that out quickly. HEAD: the first one in a square, NEXT: the one after somebody */
  let CX = new Float64Array(128), CZ = new Float64Array(128), WX = new Float64Array(512), WZ = new Float64Array(512), NEXT = new Int32Array(512), nw = 0; const HEAD = new Int32Array(1 << 14).fill(-1), cell = v => Math.floor(v / 24) & 127;
  function census() {
    const n = cars.length; if (n > CX.length) { CX = new Float64Array(n * 2); CZ = new Float64Array(n * 2); } for (let i = 0; i < n; i++) { CX[i] = cars[i].x; CZ[i] = cars[i].z; }
    for (let i = 0; i < nw; i++) HEAD[cell(WX[i]) * 128 + cell(WZ[i])] = -1; nw = 0;
    const L = G.peds.list, F = G.combat ? G.combat.fighters : [], m = L.length + F.length + 1; if (m > WX.length) { WX = new Float64Array(m * 2); WZ = new Float64Array(m * 2); NEXT = new Int32Array(m * 2); }
    const add = (x, z) => { const k = cell(x) * 128 + cell(z); WX[nw] = x; WZ[nw] = z; NEXT[nw] = HEAD[k]; HEAD[k] = nw++; };
    for (const p of L) if (p.active && p.state !== 'down' && p.state !== 'out') add(p.x, p.z); for (const f of F) if (!f.gone && !f.out) add(f.x, f.z);
    return n;
  }
  function update(dt) {
    const P = G.player.S, T = G.simT || 0;
    if ((recycleT -= dt) <= 0) { recycleT = .5; for (let i = cars.length - 1; i >= 0; i--) if (cars[i].extra && !cars[i].story && hyp(cars[i].x - P.x, cars[i].z - P.z) > 130) cars.splice(i, 1); for (const c of cars) if (c.mode === 'patrol' && !c.story && hyp(c.x - P.x, c.z - P.z) > 200) { respawn(c); break; } }
    let n = census();
    for (let ci = 0; ci < cars.length; ci++) {
      const c = cars[ci]; if (cars.length !== n) n = census();   // a mission took one away or brought one
      if(c.claim && c.k>=c.pts.indexOf(c.claim.path[6])) c.claim=null;
      if (c.pts.length - c.k < 12) extend(c);
      const rushing = c.mode === 'pursue' || c.flee > 0;
      const lim = (c.pts[c.k + 1] && c.pts[c.k + 1].limit) || 10.5;
      let vDes = lim * (c.max / 11) * (rushing ? 1.45 : 1), dist = 0, px = c.x, pz = c.z, braking = false;
      for (let i = c.k + 1; i < c.pts.length && dist < 45; i++) {
        const p = c.pts[i]; dist += hyp(p.x - px, p.z - pz); px = p.x; pz = p.z;
        if (p.turn && dist < 18) vDes = Math.min(vDes, (rushing ? 7.5 : 4.8) + dist * .3);
        if (p.stop != null && !c.passed.has(i)) {
          const sig = C().signalFor(p.stop);
          const light = sig && C().signalState(sig,p.axis,T);
          if(sig && dist<1.5 && c.v<.5) c.wait+=dt;
          const go = rushing || light==='g' || (light==='y' && dist<9);
          if (go && dist>Math.max(3,c.v*c.v/18+1.5)) continue;
          if (!sig && !rushing && dist<1.6 && c.v<.55) {
            if (c.queued!==p.stop) { c.queued=p.stop; c.ticket=++ticket; }
            c.wait+=dt;
          }
          if (go || (!sig && c.wait>.38)) {
            c.yielding=!canEnter(c,i);
            if (!c.yielding) { enter(c,i); continue; }
          }
          vDes=Math.min(vDes,Math.sqrt(10*Math.max(0,dist-.65)));
          break;
        }
      }
      if (c.hold > 0) { c.hold -= dt; vDes = 0; }
      if (c.mode === 'parked') vDes = 0;
      // look ahead for cars, people and the scooter: f metres in front, l to the side
      let blockedByPlayer = false; const cx = c.x, cz = c.z, hs = Math.sin(c.h), hc = Math.cos(c.h);
      const look = (x, z, lat, gapOff) => {
        const dx = x - cx, dz = z - cz, f = dx * hs + dz * hc; if (f <= 0 || f >= 30 || Math.abs(dz * hs - dx * hc) >= lat) return false;
        const v = Math.sqrt(10 * Math.max(0, f - gapOff - .6)); if (v < vDes) { vDes = v; return true; } return false;
      };
      for (let j = 0; j < n; j++) {
        const dx = CX[j] - cx, dz = CZ[j] - cz; if (dx > 31 || dx < -31 || dz > 31 || dz < -31 || j === ci) continue;
        const f = dx * hs + dz * hc; if (f <= 0 || f >= 30 || Math.abs(dz * hs - dx * hc) >= 2.05) continue; const o = cars[j];
        // A turning car's tangent can point straight at an unrelated queue.
        if (c.claim && c.pts[c.k+1].stop==null && !o.claim && !c.claim.path.some(q=>(q.x-o.x)**2+(q.z-o.z)**2<13)) {
          const end=c.claim.path[6];
          if (hyp(end.x-c.x,end.z-c.z)>5) continue;
        }
        look(o.x,o.z,2.05,(c.L+o.L)*.5+.95);
      }
      if (!rushing) { const qx = cell(cx), qz = cell(cz); for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) for (let j = HEAD[(qx + i & 127) * 128 + (qz + k & 127)]; j >= 0; j = NEXT[j]) { const dx = WX[j] - cx, dz = WZ[j] - cz; if (dx < 24 && dx > -24 && dz < 24 && dz > -24) look(WX[j], WZ[j], 1.7, c.L / 2 + 1.6); } }
      // a burnt-out car in the way: pull out around it if nobody is coming, or wait behind it
      { let want = 0; const o0 = c.off || 0, s = Math.sin(c.h), k = Math.cos(c.h), bx = c.x + k * o0, bz = c.z - s * o0;
        if (G.boom) for (const w of G.boom.wrecks) { const dx = w.x - bx, dz = w.z - bz; if (Math.abs(dx) > 30 || Math.abs(dz) > 30) continue; const f = dx * s + dz * k, l = -dx * k + dz * s, side = Math.abs(Math.sin(w.h - c.h)) > .7 ? w.L / 2 : w.W / 2, need = side + c.W / 2 + .5; if (f < -c.L - 1.5 || f > 24 || Math.abs(l) > need) continue;
          let o = Math.abs(l - need) <= Math.abs(l + need) && l - need > -4.6 || l + need > 1.7 ? l - need : l + need; let come = false; if (o < -1.2 && f > 2) for (const q of cars) if (q !== c && q.v > .5) { const [a, b] = local(c, q.x, q.z); if (a > -4 && a < 34 && b < -1 && b > -7.5 && Math.cos(q.h - c.h) < -.5) { come = true; break; } }
          c.held = come && f > c.L * .5 + 3 ? (c.held || 0) + dt : 0; if (come && c.held > 0 && c.held < 7) { vDes = Math.min(vDes, Math.sqrt(8 * Math.max(0, f - c.L / 2 - side - 2.2))); continue; }
          want = o; vDes = Math.min(vDes, rushing ? 9 : 5.5); }
        c.want = want; }
      if (Math.abs(P.x - cx) < 24 && Math.abs(P.z - cz) < 24) blockedByPlayer = look(P.x, P.z, 1.8, c.L / 2 + (c.police ? 4 : 1.5));
      if (P.rag && P.fall > 0) look(P.rag.x, P.rag.z, 1.9, c.L / 2 + 1.6);   // you, next to your scooter
      if (c.v < vDes) c.v = Math.min(vDes, c.v + (rushing ? 4.5 : 2.8) * dt); else { c.v = Math.max(vDes, c.v - 10 * dt); braking = c.v > .05 || vDes < .1; }
      c.braking = braking || c.v < .2;
      c.flee = Math.max(0, c.flee - dt);
      if (blockedByPlayer && c.v < .3 && !c.police) { c.blockT += dt; if (c.blockT > 2.8 && c.honk <= 0) { c.honk = 5; G.audio && G.audio.honk(hyp(P.x - c.x, P.z - c.z)); G.hud && G.hud.bubble([c.x, 2.2, c.z], G.pick(Math.random, ['MOVE!', 'Come on, man!', 'Get out the road!', '*HONK*']), 1.6); } } else c.blockT = 0;
      c.honk -= dt;
      let step = c.v * dt;
      while (step > 0 && c.k < c.pts.length - 1) {
        const a = c.pts[c.k], b = c.pts[c.k + 1], L = hyp(b.x - a.x, b.z - a.z) || .001;
        if (c.s + step < L) { c.s += step; step = 0; } else { step -= L - c.s; c.s = 0; c.k++; }
      }
      const a = c.pts[c.k], b = c.pts[c.k + 1] || a, L = hyp(b.x - a.x, b.z - a.z) || .001, t = c.s / L;
      c.x = a.x + (b.x - a.x) * t; c.z = a.z + (b.z - a.z) * t; const off0 = c.off || 0; if (c.want || off0) c.off = off0 + G.clamp((c.want || 0) - off0, -dt * .42 * c.v, dt * .42 * c.v);
      if (L > .01) c.h += G.angDiff(c.h, Math.atan2(b.x - a.x, b.z - a.z) - (c.off && c.v > .4 ? Math.atan2(c.off - off0, c.v * dt) : 0)) * Math.min(1, dt * 8);
      if (c.off) { const y = Math.atan2(b.x - a.x, b.z - a.z); if (L > .01) { c.oy = y; } const q = c.oy == null ? c.h : c.oy; c.x -= Math.cos(q) * c.off; c.z += Math.sin(q) * c.off; if (Math.abs(c.off) < .01 && !c.want) c.off = 0; }
      if (c.k > 30) { const cut = c.k - 2; c.pts.splice(0, cut); c.k -= cut; const np = new Set(); for (const i of c.passed) if (i - cut >= 0) np.add(i - cut); c.passed = np; }
      CX[ci] = c.x; CZ[ci] = c.z; hitPlayer(c);
    }
  }
  /* police: head toward a spot with lights on; park with lights on; go back to patrol */
  function chase(c, x, z) {
    const g = C().nearestNode(x, z);
    c.mode = 'pursue'; c.lights = true;
    if (!c.goal || c.goal[0] !== g[0] || c.goal[1] !== g[1]) { c.goal = g; replan(c); }
  }
  function park(c) { c.mode = 'parked'; c.lights = true; }
  function release(c) { c.mode = 'patrol'; c.goal = null; c.lights = false; c.hold = 0; }
  function hitPlayer(c) {
    const P = G.player.S; if (P.fall > 0 || P.y > 1.25) return;
    const [f, l] = local(c, P.x, P.z), hl = c.L / 2 + .42, hw = c.W / 2 + .42;
    if (Math.abs(f) > hl || Math.abs(l) > hw) return;
    const cvx = Math.sin(c.h) * c.v, cvz = Math.cos(c.h) * c.v, pvx = Math.sin(P.h) * P.v, pvz = Math.cos(P.h) * P.v;
    const rel = hyp(cvx - pvx, cvz - pvz);
    const s = Math.sin(c.h), co = Math.cos(c.h);
    if (hw - Math.abs(l) < hl - Math.abs(f)) { const out = Math.sign(l || 1) * (hw - Math.abs(l)); P.x += -co * out; P.z += s * out; }
    else { const out = Math.sign(f || 1) * (hl - Math.abs(f)); P.x += s * out; P.z += co * out; }
    if (rel > 2.6) {
      G.PEOPLE && G.PEOPLE.jolt && G.PEOPLE.jolt(P, Math.atan2(cvx, cvz) || c.h, Math.min(3.4, rel * .36), 'legs'); G.player.crash(rel * 1.4, 'car'); if (P.rag) { P.rag.vx += cvx * .45; P.rag.vz += cvz * .45; P.rag.vy = Math.min(4.2, P.rag.vy + rel * .12); } c.hold = 3.5;
      if (!c.police) G.hud && G.hud.bubble([c.x, 2.2, c.z], G.pick(Math.random, ['Yo, you good?!', 'My fault, my fault!', 'You came outta nowhere!']), 2.4);
      G.emit && G.emit('carhit', { car: c, rel });
    } else P.v *= .5;
  }
  function draw(out, shadow, cam, env, sc) {
    for (const c of cars) {
      const dx = c.x - cam.focus[0], dz = c.z - cam.focus[2], d2 = dx * dx + dz * dz; if (d2 > 160 * 160 || (d2 > 3000 && !G.R.inView(c.x, 1, c.z, 4))) continue;
      // the body leans back under power, dips under the brakes and rolls in a turn
      const acc = c.v - (c.v0 == null ? c.v : c.v0); c.v0 = c.v; c.pitch = G.lerp(c.pitch || 0, G.clamp(-acc * .10, -.022, .03), .12); const dh = G.angDiff(c.h0 == null ? c.h : c.h0, c.h); c.h0 = c.h; c.roll = G.lerp(c.roll || 0, G.clamp(dh * c.v * .12, -.03, .03), .12);
      G.CARS.draw(out, c, c.braking, cam, env.night, sc);
    }
  }
  /* headlights at night, flashing red and blue on police cars running lights */
  function lights(list, night) {
    for (const c of cars) {
      if (night > .05) { const s = Math.sin(c.h), k = Math.cos(c.h), I = 34 * night; list.push({ x: c.x + s * (c.L / 2 - .1), y: .72, z: c.z + k * (c.L / 2 - .1), r: 24, cr: I, cg: I * .93, cb: I * .8, dx: s * .985, dy: -.17, dz: k * .985, cone: .68 }); }
      if (c.lights) { const k = G.models.cars[c.type], ph = (G.clockMs / 110 | 0) % 3, y = (k.lightY || 1.6) + .3, sx = Math.cos(c.h) * .5, sz = -Math.sin(c.h) * .5;
        const K = G.lerp(60, 26, night); if (ph === 0) list.push({ x: c.x - sx, y, z: c.z - sz, r: 20, cr: K, cg: K * .06, cb: K * .03, pri: 12 }); else if (ph === 1) list.push({ x: c.x + sx, y, z: c.z + sz, r: 20, cr: K * .05, cg: K * .2, cb: K, pri: 12 }); }
    }
  }
  return { cars, spawn, add, send, update, draw, lights, local, chase, park, release, respawn };
})();
