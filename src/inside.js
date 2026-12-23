/* inside: walking into a building. The rooms stand far away from the city (rooms.js), but you stay yourself in there: the same
   stick, RUN, JUMP and look, the same fists and guns, and the camera behind you. This takes you in and brings you back to the
   street, answers for the map while you are in a room (what is solid, where the floor is, what a bullet runs into), keeps the
   camera between the walls, looks after the people in there with you, and deals with it when you cause trouble: hands go up,
   somebody calls the police, and they come in after you if you stay. */
G.inside = (function () {
  const X0 = -3000, H = 3, PI = Math.PI, cl = G.clamp, sm = G.smooth, hyp = Math.hypot, R = Math.random, P = () => G.player.S;
  const toast = (m, k) => G.hud && G.hud.toast && G.hud.toast(m, k), snd = (k, ...a) => G.audio && G.audio[k] && G.audio[k](...a), body = () => document.body.classList;
  const ROOF = { k: 'roof', h: 99 }, shut = {};   // shut: shops that threw you out, and when they get over it
  let on = null;

  /* ---------- the map of a room. city.js and nav.js ask here for anything west of x -1500 ---------- */
  const query = (x, z, r) => on.q.solids.filter(b => x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r);
  function ray(o, d, L, skip) {
    let best = null, max = L; for (const b of on.q.solids) { if (skip && skip(b)) continue; const q = G.city.slab(o, d, b.x0, b.z0, b.x1, b.z1, b.h, max); if (q) { max = q.t; q.b = b; best = q; } }
    if (d[1] > 1e-6 && (H - o[1]) / d[1] < max) best = { t: Math.max(0, (H - o[1]) / d[1]), n: -2, b: ROOF }; return best;
  }
  function raycast(x0, z0, x1, z1, y) { const dx = x1 - x0, dz = z1 - z0, l = hyp(dx, dz); if (l < 1e-6) return null; const q = ray([x0, y, z0], [dx / l, 0, dz / l], l); return q ? q.t / l : null; }
  const groundY = (x, z) => on.q.floor(x, z);
  /* room to stand here: for people finding their way */
  function free(x, z) { const C = on.q.cells || (on.q.cells = new Map()), k = Math.round(x * 4) * 4096 + Math.round(z * 4); let v = C.get(k); if (v === undefined) C.set(k, v = !on.q.solids.some(b => b.h > .45 && x > b.x0 - .25 && x < b.x1 + .25 && z > b.z0 - .25 && z < b.z1 + .25)); return v; }

  /* ---------- in and out ---------- */
  /* o: kind 'room' or 'lick', q the room, people in it, paint(dt, env, scene, camera), act(x, z) what the button does here, tick(dt), gone() when you are out */
  function open(o) {
    const p = P(), w = o.at || o.q.way; on = Object.assign({ people: [], t: 0, police: -1, came: 0, seen: 0, till: 0, bag: null, back: 0 }, o); on.spot = { x: p.x, z: p.z, h: p.h + PI, y: p.y };
    G.aim && G.aim.reset && G.aim.reset(); G.input.fire = G.input.tapFire = G.input.jump = false; G.player.place(X0 + w[0], w[1], w[2]); p.mode = 'walk'; p.y = 0; if (G.peds.swap) G.peds.swap(on.people); sweep(); G.camJump = true; G.look && (G.look.dx = G.look.dy = 0); body().add('inside');
  }
  /* blood, dropped guns and officers stay behind in the room, not in the next one */
  function sweep() { if (G.marks && G.marks.list) for (let i = G.marks.list.length - 1; i >= 0; i--) if (G.marks.list[i].x < -1500) G.marks.list.splice(i, 1); if (G.combat.sweep) G.combat.sweep(); if (G.boom && G.boom.sweep) G.boom.sweep(); }
  /* back on the street, where you went in */
  function close(at) {
    if (!on) return; const p = P(), s = at || on.spot, was = on; on = null; if (G.peds.swap) G.peds.swap(null); sweep(); body().remove('inside'); G.aim && G.aim.reset && G.aim.reset();
    G.player.place(s.x, s.z, s.h); p.mode = 'walk'; G.camJump = true; G.input.jump = G.input.tapFire = G.input.enterTap = false; G.look && (G.look.dx = G.look.dy = 0); snd('siren', Infinity); if (was.gone) was.gone(was);
  }
  function leave() {
    if (!on) return; const o = on, C = G.combat.st, hot = o.police >= 0 || o.came > 0, late = o.police === 0 || o.came > 0, s = o.spot; snd('door'); close();
    if (hot) { G.combat.report(Math.max(o.kind === 'lick' ? 46 : 40, C.heat), s.x, s.z); if (late) { G.combat.cops(s.x, s.z, 2); toast('They are outside!', 'bad'); } else toast('Get out of here before they show up.', 'bad'); }
  }
  /* street position: where the map, the phone and saved games think you are */
  const spot = () => on ? on.spot : P();

  /* ---------- the camera on foot: behind you, but never through a wall. Close to one it comes in over your shoulder ---------- */
  const low = b => b.h < 1.3, over = b => b.h < 2.2 || b.k === 'pole' || b.k === 'tree' || b.k === 'handrail';   // what it looks over, in here and out on the street
  let len = 2.5;
  function lens(cam, dt) {
    const p = P(), skip = on ? low : over, cast = G.city.ray, y = cam.base + 1.50, rx = -Math.cos(cam.yaw), rz = Math.sin(cam.yaw), near = 1 - sm(.9, 2.0, len), sd = (on ? .10 : 0) + .34 * near, o = [p.x, y, p.z];
    if (sd > .01) { const w = cast(o, [rx, 0, rz], sd + .22, skip), s = w ? Math.max(0, w.t - .22) : sd; for (const k of [0, 2]) { const v = (k ? rz : rx) * s; o[k] += v; cam.eye[k] += v; cam.at[k] += v; } }
    let best = 0, dir = null; for (const up of [0, .28, .55]) { const v = [cam.eye[0] - o[0], cam.eye[1] - o[1] + up * 2, cam.eye[2] - o[2]], L = hyp(...v) || 1, d = v.map(q => q / L), h = cast(o, d, L + .3, skip), f = h ? Math.max(.05, h.t - .24) : L; if (f > best + (up ? .25 : 0)) { best = f; dir = d; } if (!h || f > 1.7) break; }
    len += (best - len) * Math.min(1, dt * (best < len ? 24 : 5)); if (cam.cut || dt > .04) len = best; let k = Math.min(len, best); cam.eye = o.map((v, i) => v + dir[i] * k); if (on) for (const inb = e => on.q.solids.some(b => b.h > 1.6 && e[1] < b.h && e[0] > b.x0 - .02 && e[0] < b.x1 + .02 && e[2] > b.z0 - .02 && e[2] < b.z1 + .02); k > .06 && inb(cam.eye);) { k -= .05; cam.eye = o.map((v, i) => v + dir[i] * k); } if (on) cam.eye[1] = Math.min(cam.eye[1], H - .16); cam.tight = k < .52;
  }

  /* ---------- the people in there ---------- */
  const person = o => Object.assign({ room: true, x: X0, z: 0, y: 0, h: 0, state: 'act', act: 'stand', t: 0, phase: R() * 6, seed: R() * 6, active: true, say: 1 + R() * 3, down: 0, hp: 60, limp: 0, low: 0, cross: null }, o);
  const talk = (o, s, t = 1.9) => { if (o.say > 0) return; G.hud.bubble([o.x, 2.05, o.z], s, t, o); o.say = 3; };
  const pick = a => a[Math.floor(R() * a.length)], up = () => on.people.filter(o => o.active && o.state !== 'out');
  const AIM = ['Okay! Okay!', 'Take it easy, man!', 'Don’t shoot!', 'Please, I got kids!'], BACK = ['Hey! Staff only back here.', 'You can’t be back here.'], OUT = ['You again? Get OUT!', 'I’m calling the cops right now!'];
  function crew(dt) {
    const p = P(), C = G.combat, aim = G.aim.A, armed = C.armed(), e = on.q.exit;
    for (const o of on.people) {
      if (!o.active) continue; o.say -= dt; const d = hyp(o.x - p.x, o.z - p.z), to = Math.atan2(p.x - o.x, p.z - o.z), home = o.home, staff = !!o.staff; o.moving = false;
      if (o.state === 'out') { o.down = Math.min(1, o.down + dt * 4); continue; }
      if (o.rising > G.simT && o.state !== 'down' && o.state !== 'out') continue;
      if (o.state === 'down') { o.down = Math.min(1, o.down + dt * 4); if ((o.t -= dt) <= 0) { o.state = 'flee'; o.t = 9; o.down = 0; } continue; }
      if (o.state === 'hands') {
        o.h += G.angDiff(o.h, to) * Math.min(1, dt * 7); o.low *= Math.exp(-dt * 6); o.t -= dt;
        if (staff && on.tills && !on.bag && !on.till_ && o.t > 0) { on.till += dt / 6.5; if (o.say <= 0 && R() < dt * .5) talk(o, pick(['I’m getting it!', 'That’s all I got in here!', 'Just take the money!'])); if (on.till >= 1) fill(o); }
        if (o.t <= 0) { o.state = 'flee'; o.t = 9; }
      } else if (o.state === 'flee') {   // staff get down behind the counter, everybody else makes for the door
        const t = staff ? [X0 + (home.x - X0 > .4 ? 1.9 : -1.9) * .9, 2.75] : [X0 + e[0], e[1]], v = staff ? 3.6 : 4.4;
        if (staff && hyp(t[0] - o.x, t[1] - o.z) < .3 || o.stuck > 3) { o.state = 'cower'; o.t = 24; o.stuck = 0; } else if (!staff && hyp(t[0] - o.x, t[1] - o.z) < .7) { o.active = false; call(16); } else { const ox = o.x, oz = o.z; C.travel(o, t[0], t[1], v, dt); if (o.goX || o.goZ) o.h += G.angDiff(o.h, Math.atan2(o.goX, o.goZ)) * Math.min(1, dt * 9); o.stuck = hyp(o.x - ox, o.z - oz) < v * dt * .2 ? (o.stuck || 0) + dt : 0; }
      } else if (o.state === 'cower') {
        o.low += (1 - o.low) * Math.min(1, dt * 6); o.h += G.angDiff(o.h, to) * Math.min(1, dt * 4); if (!armed && d > 1.5) o.t -= dt; if (o.t <= 0 && on.police < 0) { o.state = 'act'; }
      } else {
        o.low *= Math.exp(-dt * 6); if (home && hyp(o.x - home.x, o.z - home.z) > .12) { C.travel(o, home.x, home.z, 1.3, dt); if (o.goX || o.goZ) o.h += G.angDiff(o.h, Math.atan2(o.goX, o.goZ)) * Math.min(1, dt * 7); }
        else if (staff) o.h += G.angDiff(o.h, d < 4.5 ? to : home.h) * Math.min(1, dt * 4); else if (o.act !== 'sit' && home) o.h += G.angDiff(o.h, d < 1.6 && o.turns ? to : home.h) * Math.min(1, dt * 3);
        if (staff && on.angry && o.say <= 0 && d < 7) { talk(o, pick(OUT)); if (on.police < 0) call(14); }
        else if (staff && on.kind === 'room' && on.type !== 'home' && p.z > 2.45 && o.say <= 0) { talk(o, pick(BACK)); if (++on.back > 2) { if (on.type === 'desk') C.report(45, on.spot.x, on.spot.z); else call(20); } }
        if (armed && d < 7 && o.say <= 0 && aim.on) talk(o, pick(AIM));
      }
      // nobody stands inside anybody else
      if (d < .55 && o.act !== 'sit' && o.state !== 'cower' && d > .01) { const k = .55 - d; p.x += (p.x - o.x) / d * k; p.z += (p.z - o.z) / d * k; }
    }
  }
  /* they put what was in the register on the counter */
  function fill(o) { on.till_ = true; const [a, b] = on.tills; on.bag = { x: X0 + cl(o.x - X0, -1.6, 1.6), y: 1.06, z: 1.72, t: 1.1, v: Math.round(a + R() * (b - a)) }; talk(o, 'That’s everything!'); snd('cash'); shut[on.key] = G.runnr.st.t + 5 * 3600; toast('It’s on the counter. Take it and go.', 'good'); }
  function take() {
    const b = on.bag, s = G.runnr.st; on.bag = null; s.cash += b.v; s.log.unshift([G.runnr.clock(), on.name + ' register', b.v]); snd('cash'); toast('+$' + b.v, 'good'); G.combat.crime('robbery', 26, P().x, P().z, { loud: true }); call(12); if (G.emit) G.emit('robbery', { v: b.v, name: on.name }); G.tricks && G.tricks.gain && G.tricks.gain('sneak', 6);
  }

  /* ---------- trouble ---------- */
  /* t seconds until the police are here. The earliest call counts */
  function call(t) { if (!on || on.kind !== 'room' || on.quiet) return; if (on.police < 0) { on.police = t; if (on.type === 'desk') on.police = 1.5; else toast('Somebody hit the alarm.', 'bad'); } else on.police = Math.min(on.police, t); }
  /* somebody in here saw what you did, or the whole block heard it. Called by combat.js in place of the witnesses on the street */
  function crime(kind, amt, x, z, o = {}) {
    if (on.kind === 'lick') { if (on.noise) on.noise(kind, o); return false; }
    const C = G.combat.st, who = up().length; if (!who && !o.loud) return false; C.heat = Math.min(100, C.heat + amt); C.seenT = 0;
    if (on.type === 'desk' && kind !== 'threat') { C.heat = Math.max(C.heat, 80); C.wanted = true; } call(o.loud ? 13 : kind === 'threat' ? 24 : 17); return true;
  }
  /* two officers come in through the door, and later two more */
  function raid() {
    const C = G.combat, e = on.q.exit; on.came++; C.st.wanted = true; C.st.heat = Math.max(C.st.heat, 46); C.st.seenT = 0; snd('door'); if (on.came === 1) toast('Police are coming in!', 'bad');
    for (const s of [-.4, .4]) C.cop(X0 + e[0] + (on.type === 'home' ? 0 : s), e[1] - (on.type === 'home' ? s : .1), on.type === 'home' ? PI / 2 : 0);
  }
  function step(dt) {
    const p = P(), C = G.combat.st; p.x = Math.min(X0 + 3.31, Math.max(X0 - 3.31, p.x)); p.z = Math.min(4.12, Math.max(-4.32, p.z));   // squeezed between furniture and a wall you still stay in the room
    on.t += dt; if (on.tick) on.tick(dt); if (!on) return; crew(dt);
    if (on.bag && (on.bag.t -= dt) < 0 && hyp(p.x - on.bag.x, p.z - on.bag.z) < 1.05) take();
    if (on.police > 0) { on.police -= dt; C.seenT = 0; if (on.police < 9) snd('siren', Math.max(5, on.police * 11)); if (on.police <= 0) { on.police = 0; on.next = 0; } }
    if (on.police === 0 && !C.outcome) { const left = G.combat.fighters.filter(f => f.kind === 'cop' && !f.out && !f.gone && f.x < -1500).length; if (left < 1 && on.came < 4 && (on.next -= dt) <= 0) { raid(); on.next = 9; } }
    if (G.night > .3 || on.police === 0) { /* blue and red through the windows once they are here */ }
  }
  /* what the button does where you stand */
  function action() {
    if (!on || G.combat.st.outcome || on.t < .5) return null; const p = P(), x = p.x - X0, z = p.z, e = on.q.exit; if (p.flight || p.fall > 0) return null;
    if (on.act) { const a = on.act(x, z); if (a) return a; } return hyp(x - e[0], z - e[1]) < e[2] && on.kind === 'room' ? { label: 'EXIT', run: leave } : null;
  }

  /* ---------- the picture ---------- */
  const shot = { chunks: [], items: [], chars: [], fx: [], parts: null, marks: null, out: null, hurt: 0, gray: 0, fade: 0, indoor: true, box: [X0, 1.5, -.1, 3.6, 1.5, 4.5] };
  function pose(o) {
    if (o.pose) return o.pose;
    if (o.state === 'down' || o.state === 'out') return { down: o.down, prone: o.prone, air: o.air }; if (o.state === 'flee') return { flee: !o.staff, v: null }; if (o.state === 'cower') return { hands: true, low: o.low };
    if (o.state === 'hands') return on.tills && o.staff && on.till > .12 && !on.till_ ? { ik: { L: { local: true, p: [.13, 1.10 + .03 * Math.sin(G.simT * 7), .40], pole: [1, -.6, 0] }, R: { local: true, p: [-.13 + .07 * Math.sin(G.simT * 5), 1.14, .40], pole: [-1, -.6, 0] } } } : { hands: true };
    const p = P(), d = hyp(o.x - p.x, o.z - p.z), a = o.act === 'sit' ? { sit: true } : o.act === 'phone' ? { phone: 1 } : o.act === 'cross' ? { cross: true } : o.act === 'talk' ? { talk: true } : {}; if (d < 5 && o.act !== 'phone') a.look = [p.x, p.y + 1.55, p.z]; if (o.staff && d < 2.6 && !o.moving && o.chat) a.talk = 1; return a;
  }
  function render(dt, cam, end) {
    const C = on.view && on.view() || cam, env = G.atmos(dt, G.runnr.hour()), it = shot.items = [], ch = shot.chars = [], fx = shot.fx = [], sc = { items: it, chars: ch, fx, cam: C }; C.indoor = true; G.lodK = 1; shot.chunks = [on.q.chunk]; shot.out = null; Object.assign(shot, end);
    on.paint(dt, env, sc, C, shot);
    for (const o of on.people) if (o.active) G.PEOPLE.draw(sc, o, o.x, o.act === 'sit' && o.state === 'act' ? o.sy || 0 : (o.y || 0) + (o.fy || 0), o.z, o.h, o.look, pose(o));
    if (on.bag) it.push({ mesh: bagMesh(), m: G.M4.trs(on.bag.x, on.bag.y, on.bag.z, .4) }), fx.push({ mesh: G.models.fx.glow, m: board(C, [on.bag.x, on.bag.y + .14, on.bag.z], .4), col: [.35, .75, .25], a: .6 + .3 * Math.sin(G.simT * 5) });
    if (G.mission) G.mission.draw(sc); if (!on.alone) G.player.draw(it, null, sc); G.combat.draw(it, null, C, fx, sc); if (G.boom.draw) G.boom.draw(it, shot, C);
    const L = env.lights; G.combat.lights(L); G.boom.lights(L); shot.parts = G.fx.update(dt, env, C); if (G.marks) { G.marks.update(dt); shot.marks = G.marks.data(C); }
    G.R.frame(env, C, shot, Math.max(dt, .001), G.simT); C.indoor = false;
  }
  let bagM = null;
  const bagMesh = () => bagM || (bagM = (() => { const m = new G.MB(256); m.p3 = 1; m.m(G.MAT.fabric, () => { m.bbox(0, 0, 0, .34, .17, .22, G.col('#8a7a58'), .07); }); m.m(G.MAT.plastic, () => { for (let k = 0; k < 3; k++) m.bbox(-.07 + k * .07, .15, .01 * k, .06, .05, .13, G.col('#3f8a4a'), .008, 0, .2 * k); }); return G.R.mesh(m); })());
  function board(cam, p, s) { const f0 = [cam.at[0] - cam.eye[0], cam.at[1] - cam.eye[1], cam.at[2] - cam.eye[2]], l = hyp(...f0), f = f0.map(v => v / l); let r = [f[2], 0, -f[0]]; const k = hyp(...r) || 1; r = r.map(v => v / k); const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]]; return new Float32Array([r[0] * s, r[1] * s, r[2] * s, 0, u[0] * s, u[1] * s, u[2] * s, 0, -f[0], -f[1], -f[2], 0, p[0], p[1], p[2], 1]); }
  return { X0, open, close, leave, step, action, render, lens, person, talk, call, crime, query, ray, raycast, groundY, free, spot, shut, board, get on() { return on; }, save: () => shut, load(d) { for (const k in d || {}) if (d[k] > 0) shut[k] = +d[k]; } };
})();
