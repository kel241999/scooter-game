/* mission: what story missions are made of. chapters.js writes each one as a short script (a generator) with the tools at the bottom
   of this file: scenes with cameras and lines, people who walk, ride and shoot beside you, cars to follow, things to pick up,
   timers, meters, police. A mission is a list of stages. When it goes wrong you start again at the stage you were in, with what
   you had when you got there. */
G.mission = (function () {
  const cl = G.clamp, lerp = G.lerp, sm = G.smooth, R = Math.random, PI = Math.PI, hyp = Math.hypot, $ = id => document.getElementById(id);
  const P = () => G.player.S, C = () => G.city, S = () => G.runnr.st, snd = (k, ...a) => G.audio && G.audio[k] && G.audio[k](...a), toast = (m, k) => G.hud && G.hud.toast(m, k), money = v => '$' + Math.round(Math.abs(v)).toLocaleString('en-US');
  const SAID = { of: id => id };   // whose recordings a name uses (Rios has two)
  const LOOKS = {}, NAMES = {}, TINT = {};   // the cast: chapters.js fills these in
  let cur = null, scene = null, over = null, extras = [], fader = { v: 0, to: 0, k: 4 }, seen = {}, hist = [], histS = 0;
  const talk_ = { t: 0, q: [], who: null };   // lines that go by while you play
  const auto = { on: false, pick: 0 };   // tests: talk goes by at once, and this is the answer you give
  const name = id => id === 'ME' ? 'You' : typeof NAMES[id] === 'function' ? NAMES[id]() : NAMES[id] || id, look = id => { const L = LOOKS[id]; return typeof L === 'function' ? L() : L; };

  /* ---------- starting, going wrong, starting over, passing ---------- */
  const copy = o => JSON.parse(JSON.stringify(o));
  function pack() { const c = G.combat, p = P(); return { cash: S().cash, inv: copy(c.inv), armor: c.st.armor, vest: c.st.vest, inj: p.inj, batt: p.batt, t: S().t, bag: copy(G.lick ? G.lick.st.bag : []), log: S().log.slice() }; }
  function unpack(s) { const c = G.combat, p = P(); S().cash = s.cash; S().log = s.log.slice(); Object.assign(c.inv, copy(s.inv)); c.st.armor = s.armor; c.st.vest = s.vest || null; p.inj = Math.min(s.inj, 12); p.batt = Math.max(s.batt, .35); if (G.lick) G.lick.st.bag = copy(s.bag); }
  function begin(def, i = 0, kit = null) {
    if (cur) clear(); if (i === 0) { P()._w = null; P().inj = Math.min(P().inj, 15); P().batt = Math.max(P().batt, .45); fetch_(); if (G.combat.calm) G.combat.calm(); } extras = extras.filter(a => a.keep); const s = S(); s.online = false; s.offer = null; G.shift && G.shift.cancel(); G.places && G.places.clearPin && G.places.clearPin();
    cur = { def, i: -1, t: 0, st: 0, cast: {}, foes: [], cars: [], items: [], props: [], bars: {}, timer: null, goal: null, button: null, dt: 0, snap: pack(), quiet: !!def.quiet, got: 0, kit: kit || {} }; cur.first = cur.snap; hush(); if (!auto.on) { fader.v = 1; fader.to = 0; fader.k = 2.4; } document.body.classList.add('onjob'); stage(i);
    if (!auto.on && i === 0) cur.title = .5;
  }
  /* your scooter is never left behind on the other side of town */
  function fetch_() { const p = P(), sc = G.player.SC; if (p.mode === 'ride' && !G.inside.on) return; const q = G.inside.on ? G.inside.on.spot : p; if (hyp(sc.x - q.x, sc.z - q.z) < 14) return; for (let r = 2; r < 7; r += .7) for (let k = 0; k < 12; k++) { const a = k * .5236 + r, x = q.x + Math.sin(a) * r, z = q.z + Math.cos(a) * r; if (G.nav.at(x, z) && C().surface(x, z) !== 'road') { sc.x = x; sc.z = z; sc.y = C().groundY(x, z); sc.h = a; return; } } }
  function stage(i) { tidy(false); const p = G.inside.on ? G.inside.on.spot : P(); cur.at = { x: p.x, z: p.z, h: p.h, mode: G.inside.on ? 'walk' : P().mode }; cur.i = i; cur.st = 0; cur.snap = pack(); cur.quiet = !!cur.def.quiet; cur.gen = cur.def.stages[i].call(cur.def, M, cur.kit); }
  /* what belongs to one stage goes away with it. Keep: people and cars the next stage carries on with */
  function tidy(all) {
    if (!cur) return; endScene(); cur.timer = null; cur.goal = null; cur.button = null; cur.bars = {}; cur.keep = null; for (const it of cur.items) it.gone = true; cur.items.length = 0;
    if (all) { for (const f of cur.foes) { const d = hyp(f.x - P().x, f.z - P().z); f.bad = false; f.bye = true; if (d > 70 || f.x < -1500) f.gone = true; else if (!f.out) f.state = 'flee'; } cur.foes.length = 0; for (const c of cur.cars) release(c); cur.cars.length = 0; solids = []; for (const q of cur.props) q.off && q.off(); cur.props.length = 0; cur.cast = {}; }
  }
  function release(c) { c.mark = null; c.onHit = null; c.story = null; if (c.parkedOne) { const i = C().parked.indexOf(c); if (i >= 0) C().parked.splice(i, 1); return; } c.goal = null; c.mode = 'patrol'; if (c.max0) c.max = c.max0; }
  /* people you were with do not vanish: they stay where they are until you have gone, or ride off */
  function clear() { for (const id in cur.cast) { const a = cur.cast[id]; if (a.off || a.down || a.x < -1500 || hyp(a.x - P().x, a.z - P().z) > 60) continue; a.trail = null; a.to = null; a.gun = null; a.pose = null; a.talk = 0; if (a.riding && !a.ride) { a.riding = false; a.bike = [a.x + Math.cos(a.h) * .8, a.z - Math.sin(a.h) * .8, a.h]; } extras.push(a); } tidy(true); G.combat.st.calm = false; const p = P(); p.pose = null; if (p.perch) { p.perch = null; if (cur.at) spot(cur.at.x, cur.at.z, cur.at.h, 'walk'); } G.SKY && (G.SKY.W.force = null, G.SKY.W.fixed = false); cur = null; document.body.classList.remove('onjob'); put('mbars', ''); hush(); put('mclock', ''); fader.to = 0; snd('siren', Infinity); }
  function lose(why) { if (cur && !cur.why) cur.why = why || 'That did not work out.'; }
  function failed() {
    const def = cur.def, i = cur.i, snap = cur.snap, why = cur.why, st = cur.at; cur.why = null; tidy(true); over = { def, i, snap, why, kit: cur.kit }; P().pose = null; snd('over', true); clearTimeout(begin.t); put('mtitle', '');
    const go = again => { over = null; put('mfail', ''); document.body.classList.remove('failed'); const c = G.combat.st; c.heat = 0; c.wanted = false; c.callT = -1; G.combat.calm && G.combat.calm(); if (G.inside.on) G.inside.close(); if (!again) { const k = cur.kit, f = cur.first; clear(); if (k.again) unpack(f); if (G.story) G.story.left(def); G.save(); return; } unpack(snap); const p = P(); G.player.ground(); p.fall = 0; p.rag = null; p.perch = null; if (st) spot(st.x, st.z, st.h, st.mode); const kit = cur.kit; delete kit.pay; delete kit.lines; cur = null; begin(def, i, kit); };
    over.go = go; if (auto.on) return; document.body.classList.add('failed'); put('mfail', '<b>MISSION FAILED</b><p>' + esc(why) + '</p><div><button id="mAgain">Try again</button><button id="mLeave" class="ghost">Walk away</button></div>'); $('mAgain').onclick = () => go(true); $('mLeave').onclick = () => go(false);
  }
  /* knocked out or arrested on a job: no bill, the mission is what you lose */
  function lost(kind) { if (!cur) return false; cur.why = null; lose(kind === 'busted' ? 'You got arrested.' : 'You went down.'); cur.dead = true; return true; }
  function passed() {
    const def = cur.def, k = cur.kit, pay = k.again ? 0 : Math.round(k.pay != null ? k.pay : def.pay || 0), lines = [], first = cur.first; const s = S(); if (pay) { s.cash += pay; s.earned += Math.max(0, pay); s.log.unshift([G.runnr.clock(), def.name, pay]); lines.push('+' + money(pay)); } if (!k.again) for (const q of k.lines || []) lines.push(q);
    G.combat.st.calm = false; clear(); if (k.again) { const t = S().t, i = P().inj; unpack(first); S().t = t; P().inj = i; } if (def.after) def.after(k); if (G.story) G.story.passed(def, k); snd('passed'); clearTimeout(begin.t); put('mtitle', ''); document.body.classList.remove('onjob');
    if (!auto.on) { put('mpass', '<b>MISSION PASSED</b><i>' + esc(def.name) + '</i>' + lines.map(q => '<span>' + esc(q) + '</span>').join('')); clearTimeout(passed.t); passed.t = setTimeout(() => put('mpass', ''), 6500); } G.save();
  }
  /* put the player somewhere: on foot with the scooter next to them, or on it */
  function spot(x, z, h = 0, mode) {
    const p = P(), sc = G.player.SC; if (G.inside.on) G.inside.close(); G.player.place(x, z, h); p.mode = mode || 'walk'; p.v = 0; if (p.mode === 'walk') { const a = [[1.5, .4], [-1.5, .4], [1.6, -1.2], [-1.6, -1.2], [0, -2]].map(([l, f]) => [x + Math.cos(h) * l + Math.sin(h) * f, z - Math.sin(h) * l + Math.cos(h) * f]).find(q => G.nav.at(q[0], q[1])) || [x + 1, z]; sc.x = a[0]; sc.z = a[1]; sc.h = h; sc.y = C().groundY(sc.x, sc.z); }
    G.camJump = true;
  }

  /* ---------- every step ---------- */
  function tick(dt) {
    if (talk_.t > 0 && !scene) { talk_.t -= dt; if (talk_.t <= 0) next(); }
    fader.v += cl(fader.to - fader.v, -dt * fader.k, dt * fader.k); for (let i = extras.length - 1; i >= 0; i--) { const a = extras[i], d = hyp(a.x - P().x, a.z - P().z); if (d > 75 && P().x > -1500 && !a.keep) extras.splice(i, 1); else if (d < 60) move(a, dt); } if (!cur || over) return; cur.t += dt; cur.st += dt; cur.dt = dt; crumbs(); const p = P();
    if (cur.title && !scene && fader.v < .3 && (cur.title -= dt) <= 0) { cur.title = 0; put('mtitle', '<small>' + esc(cur.def.chapter || '') + '</small><b>' + esc(cur.def.name) + '</b>'); clearTimeout(begin.t); begin.t = setTimeout(() => put('mtitle', ''), 4200); }
    if (cur.dead) { if (!G.combat.st.outcome) { cur.dead = false; failed(); } return; }
    for (const id in cur.cast) move(cur.cast[id], dt); for (const c of cur.cars) if (c.story) drive(c, dt); for (const it of cur.items) it.t += dt; if (solids.some(q => q.car.gone)) box(); hunts(dt);
    if (cur.timer && !scene) { cur.timer.t -= dt; if (cur.timer.t <= 0) lose(cur.timer.why); }
    if (scene) sceneTick(dt); let r = null; if (!cur.why) try { r = cur.gen.next(dt); } catch (e) { console.error(e); if (window.HOLD) throw e; lose('Something broke. Try that again.'); }
    if (cur.why) { failed(); return; } if (r && r.done) { if (cur.i + 1 < cur.def.stages.length) stage(cur.i + 1); else passed(); } void p;
  }
  /* nothing else moves you while people talk, or while you look at how it ended */
  const busy = () => !!(scene || over);

  /* ---------- the people in it ---------- */
  function actor(id, o = {}) {
    const a = Object.assign({ id, x: 0, z: 0, h: 0, v: 0, phase: 0, limp: 0, act: {}, say: 0, hp: 100, low: 0, hold: null }, o); a.look = o.look || look(id) || G.PEOPLE.randomLook(G.rng(id.length * 77 + (id.charCodeAt(0) || 1))); if (a.y == null) a.y = C().groundY(a.x, a.z); cur.cast[id] = a; return a;
  }
  /* on foot, on a scooter, behind you, or shooting at whoever shoots at you */
  function move(a, dt) {
    if (a.off) return; if (a.say > 0) a.say -= dt; const p = P(); a.moving = false;
    if (a.down) { a.dn = Math.min(1, (a.dn || 0) + dt * 4); return; }
    if (a.ride) { rider(a, dt); return; } if (a.trail) { follow(a, dt); return; }
    if (a.to) { if (G.combat.travel(a, a.to.x, a.to.z, a.to.v || 1.5, dt)) { if (a.to.h != null) a.h += G.angDiff(a.h, a.to.h) * Math.min(1, dt * 8); if (!a.to.stay) a.to = null; } else a.h += G.angDiff(a.h, Math.atan2(a.goX, a.goZ)) * Math.min(1, dt * 8); }
    if (a.gun) shooter(a, dt); else if (!a.moving && a.face) { const q = a.face === true ? p : a.face, d = hyp(q.x - a.x, q.z - a.z); if (d < 14 && d > .3) a.h += G.angDiff(a.h, Math.atan2(q.x - a.x, q.z - a.z)) * Math.min(1, dt * 4); } if (!a.moving) a.v = 0;
    const g = C().groundY(a.x, a.z); if (!a.fixed) a.y += (g - a.y) * Math.min(1, dt * 10);
  }
  /* somebody on your side with a gun: picks the nearest one who is after you, shoots every second or so, hits now and then */
  function shooter(a, dt) {
    let t = null, bd = 42; for (const f of cur.foes) if (!f.out && !f.gone && f.state !== 'idle') { const d = hyp(f.x - a.x, f.z - a.z); if (d < bd && G.aim.clear([a.x, a.y + 1.45, a.z], [f.x, (f.y || .16) + 1.2, f.z])) { bd = d; t = f; } } a.aimAt = t; a.cool = (a.cool || 0) - dt; if (!t) { a.shot = 9; return; }
    if (!a.moving) a.h += G.angDiff(a.h, Math.atan2(t.x - a.x, t.z - a.z)) * Math.min(1, dt * 9); a.shot = (a.shot == null ? 9 : a.shot) + dt; if (a.cool > 0) return; const W = G.combat.W[a.gun]; a.cool = (W.rate > 6 ? .22 : .75) + R() * (a.burst > 0 ? .1 : 1.1); a.burst = a.burst > 0 ? a.burst - 1 : W.rate > 6 ? 5 : 0; a.shot = 0;
    const hit = R() < (a.skill || .34); G.combat.shotAt(a, t, a.gun, hit); if (hit) G.combat.damage(t, W.dmg * .55, a, 'body');
  }

  /* ---------- riding ---------- */
  /* rounds the corners of a line of points */
  function round(pts, r = 5) {
    const out = [pts[0]]; for (let i = 1; i < pts.length - 1; i++) { const a = pts[i - 1], b = pts[i], c = pts[i + 1], u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = hyp(...u) || 1, lv = hyp(...v) || 1, q = Math.min(r, lu * .48, lv * .48), s = [b[0] + u[0] / lu * q, b[1] + u[1] / lu * q], e = [b[0] + v[0] / lv * q, b[1] + v[1] / lv * q]; for (let k = 0; k <= 5; k++) { const t = k / 5, w = 1 - t; out.push([w * w * s[0] + 2 * w * t * b[0] + t * t * e[0], w * w * s[1] + 2 * w * t * b[1] + t * t * e[1]]); } } out.push(pts[pts.length - 1]); return out;
  }
  /* along the streets from corner to corner (street numbers), on the right, between the lanes and the yellow line */
  function road(nodes, from, to) {
    const c = C(), N = nodes.map(n => [c.xs[n[0]], c.zs[n[1]]]), off = (a, b) => (nodes[a][0] === nodes[b][0] ? c.XW[nodes[a][0]] : c.ZW[nodes[a][1]]) > 7 ? 4.5 : 1.45, dir = (a, b) => { const x = N[b][0] - N[a][0], z = N[b][1] - N[a][1], l = hyp(x, z) || 1; return [x / l, z / l]; }, many = q => !q ? [] : Array.isArray(q[0]) ? q : [q], pts = many(from).slice();
    for (let i = 0; i < N.length; i++) { let x = N[i][0], z = N[i][1]; const A = i > 0 ? dir(i - 1, i) : null, B = i < N.length - 1 ? dir(i, i + 1) : null; if (A) { const o = off(i - 1, i); x += -A[1] * o; z += A[0] * o; } if (B && (!A || Math.abs(A[0] * B[0] + A[1] * B[1]) < .5)) { const o = off(i, i + 1); x += -B[1] * o; z += B[0] * o; } pts.push([x, z]); } pts.push(...many(to)); return round(pts, 6);
  }
  /* sends somebody off on a scooter. how: lead (waits for you), flee, race, cruise */
  function send(a, pts, o = {}) { const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); a.ride = Object.assign({ pts, L, s: 0, how: 'lead', top: 8.5, k: 0 }, o); a.v = a.v || 0; a.wheel = a.wheel || 0; a.done = false; a.trail = null; a.to = null; if (o.s == null) { a.x = pts[0][0]; a.z = pts[0][1]; } return a; }
  const along = (r, s) => { s = cl(s, 0, r.L[r.L.length - 1]); let i = 0, j = r.L.length - 1; while (j - i > 1) { const m = i + j >> 1; if (r.L[m] <= s) i = m; else j = m; } const t = (s - r.L[i]) / Math.max(1e-6, r.L[j] - r.L[i]), a = r.pts[i], b = r.pts[j]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), Math.atan2(b[0] - a[0], b[1] - a[1])]; };
  /* how fast you really go, flat out, on what you ride */
  const pace = () => Math.max(7, G.life && G.life.cruise ? G.life.cruise(G.player.stats()) : 8);
  const left = a => a.ride ? a.ride.L[a.ride.L.length - 1] - a.ride.s : 0;
  function rider(a, dt) {
    const r = a.ride, p = P(), d = hyp(p.x - a.x, p.z - a.z), end = r.L[r.L.length - 1], my = pace(), here = along(r, r.s), far = along(r, r.s + 5 + a.v * .7), bend = Math.abs(G.angDiff(here[2], far[2])); let want = r.top;
    if (r.how === 'lead') want = d > 48 ? 0 : d > 30 ? r.top * .45 : d < 9 ? Math.max(r.top, my * .98) : r.top; else if (r.how === 'flee') want = my * (d < 7 ? .97 : d < 16 ? .93 : d < 34 ? .84 : .64) * (r.hard || 1) * (1 - cl(((r.t = (r.t || 0) + dt) - 45) * .010, 0, .42));   // his battery does not last forever
     else if (r.how === 'race') { const g = (r.mine ? r.mine() : 0) - r.s; want = my * cl(.93 + g * .006, .74, 1.06) * (r.hard || 1); }
    want = Math.min(want, 3.6 + 9 * sm(1.25, .12, bend)); if (r.stop !== false) want = Math.min(want, Math.sqrt(2 * 3.4 * Math.max(0, end - r.s)) + .25); if (r.hold) want = 0;
    const w0 = want; if (a.slip > 0) a.slip -= dt; else for (const c of G.traffic.cars) { const x = c.x - a.x, z = c.z - a.z; if (Math.abs(x) > 9 || Math.abs(z) > 9) continue; const f = x * Math.sin(a.h) + z * Math.cos(a.h), l = x * Math.cos(a.h) - z * Math.sin(a.h); if (f > 0 && f < 7 + a.v * .3 && Math.abs(l) < 1.75) want = Math.min(want, Math.max(0, f - 4.4) * 1.6); }   // a car across the way: wait a moment, then squeeze past
    a.held = want < 1 && w0 > 2 ? (a.held || 0) + dt : 0; if (a.held > .9) { a.slip = 2.6; a.held = 0; }
    a.v += cl(want - a.v, -8 * dt, 3.4 * dt); r.s = Math.min(end, r.s + a.v * dt); const q = along(r, r.s), h0 = a.h; a.x = q[0]; a.z = q[1]; a.h += G.angDiff(a.h, along(r, r.s + .8)[2]) * Math.min(1, dt * 9); const yr = G.angDiff(h0, a.h) / dt; a.lean = (a.lean || 0) + (cl(-yr * a.v * .10, -.5, .5) - (a.lean || 0)) * Math.min(1, dt * 7); a.turn = (a.turn || 0) + (cl(-yr * .8, -1, 1) - (a.turn || 0)) * Math.min(1, dt * 7); a.wheel += a.v * dt / .127; a.y += (C().groundY(a.x, a.z) - a.y) * Math.min(1, dt * 14);
    if (end - r.s < .3 && r.stop !== false || r.s >= end) { a.done = true; if (r.stop === false) return; a.v = 0; }
  }
  /* where you have been, for whoever rides behind you */
  function crumbs() { const p = P(), l = hist[hist.length - 1]; if (p.x < -1500) return; if (l && hyp(p.x - l[0], p.z - l[1]) > 25) { hist = []; } const q = hist[hist.length - 1]; if (!q || hyp(p.x - q[0], p.z - q[1]) > .4) { histS = q ? q[2] + hyp(p.x - q[0], p.z - q[1]) : 0; hist.push([p.x, p.z, histS]); if (hist.length > 260) hist.shift(); } }
  function follow(a, dt) {
    const p = P(), q = hist[hist.length - 1]; a.v = a.v || 0; a.wheel = a.wheel || 0; if (!q) return; const tot = q[2] + hyp(p.x - q[0], p.z - q[1]); if (a.fs == null || a.fs < hist[0][2]) { a.fs = Math.max(hist[0][2], tot - a.trail - 3); } const gap = tot - a.fs, want = cl((gap - a.trail) * 1.6 + Math.max(0, p.v), 0, 16); a.v += cl(want - a.v, -10 * dt, 6 * dt); if (gap <= a.trail) a.v = Math.max(0, a.v - 9 * dt); a.fs = Math.min(tot, a.fs + a.v * dt);
    let i = hist.length - 1; while (i > 0 && hist[i][2] > a.fs) i--; const A = hist[i], B = hist[i + 1] || [p.x, p.z, tot], t = cl((a.fs - A[2]) / Math.max(1e-4, B[2] - A[2]), 0, 1), x = lerp(A[0], B[0], t) + (a.side || 0) * Math.cos(a.h), z = lerp(A[1], B[1], t) - (a.side || 0) * Math.sin(a.h), h0 = a.h; if (a.v > .3) a.h += G.angDiff(a.h, Math.atan2(B[0] - A[0], B[1] - A[1])) * Math.min(1, dt * 7); a.x += (x - a.x) * Math.min(1, dt * 9); a.z += (z - a.z) * Math.min(1, dt * 9);
    const yr = G.angDiff(h0, a.h) / dt; a.lean = (a.lean || 0) + (cl(-yr * a.v * .09, -.45, .45) - (a.lean || 0)) * Math.min(1, dt * 6); a.turn = cl(-yr * .7, -1, 1); a.wheel += a.v * dt / .127; a.y += (C().groundY(a.x, a.z) - a.y) * Math.min(1, dt * 14); a.riding = true;
  }

  /* ---------- cars ---------- */
  /* one that drives where the mission wants. o: type, color, from [i, j], to [i, j], speed */
  function car(o) { const c = G.traffic.add(o.type || 'suv', o.color || '#e9e9e6', o.from, o.to, o.t || 26); c.max0 = c.max; c.max = o.speed || 9; c.story = { route: (o.route || []).slice(), at: 0, arrived: false, stop: o.stop || null }; c.mark = o.mark || null; cur.cars.push(c); if (c.story.route.length) G.traffic.send(c, c.story.route[0]); return c; }
  function drive(c, dt) { const q = c.story, n = q.route && q.route[q.at]; if (!n || q.arrived) return; q.idle = c.v < .3 ? (q.idle || 0) + dt : 0; if (q.idle > 8) c.flee = Math.max(c.flee, 2);   // held up too long: go
     if (q.stop && q.at >= q.route.length - 1 && hyp(c.x - q.stop[0], c.z - q.stop[1]) < 7) { q.arrived = true; c.mode = 'parked'; return; } const x = C().xs[n[0]], z = C().zs[n[1]]; if (hyp(c.x - x, c.z - z) < (q.at < q.route.length - 1 ? 34 : 13)) { q.at++; if (q.route[q.at]) G.traffic.send(c, q.route[q.at]); else { q.arrived = true; if (q.park !== false) c.mode = 'parked'; } } }
  let solids = [];
  const box = () => { solids = []; if (cur) for (const c of cur.cars) if (c.parkedOne && !c.gone) { const k = G.models.cars[c.type], q = Math.abs(Math.sin(c.ry)) > .7, a = q ? k.L / 2 : k.W / 2, b = q ? k.W / 2 : k.L / 2; solids.push({ car: c, x0: c.x - a, x1: c.x + a, z0: c.z - b, z1: c.z + b, h: 1.55, k: 'car' }); } };
  /* one that stands there */
  function parked(o) { const c = Object.assign({ type: 'suv', color: '#5a2a8a', x: 0, z: 0, ry: 0, y: C().groundY(o.x, o.z), parkedOne: true, story: {} }, o); C().parked.push(c); cur.cars.push(c); box(); return c; }

  /* ---------- scenes: people talk, the camera cuts between them ---------- */
  const who = id => id === 'ME' ? P() : cur.cast[id] || (G.inside.on && G.inside.on.people.find(o => o.staff)) || P();
  const eyes = o => [o.x, (o.y != null ? o.y : .16) + 1.60 * ((o.look && o.look.s) || 1) - (o.seat ? .46 : o.act && o.act.squat ? .52 * o.act.squat : 0), o.z];
  const IN = () => !!G.inside.on, free = (a, b) => { const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hyp(...v); if (l < .3) return true; if (C().ray(a, v.map(q => q / l), l - .25)) return false; if (IN()) return true;
    for (let t = .5; t <= l + .3; t += .22) { const x = a[0] + v[0] / l * t, y = a[1] + v[1] / l * t, z = a[2] + v[2] / l * t; for (const s of C().query(x, z, .3)) if (y < (s.h || 0) + .25 && x > s.x0 - .22 && x < s.x1 + .22 && z > s.z0 - .22 && z < s.z1 + .22) return false; } return true; };   // nothing in front of the lens: walls, parked cars, fences, poles
  /* a camera for somebody who is talking. over: past the shoulder of whoever listens, close: just the face, two: both of them, wide: from farther off */
  function frame(kind, A, B, side) {
    const a = eyes(A), b = B && B !== A ? eyes(B) : null, h = b ? Math.atan2(b[0] - a[0], b[2] - a[2]) : A.h, d = b ? hyp(b[0] - a[0], b[2] - a[2]) : 1.5, f = [Math.sin(h), 0, Math.cos(h)], r = [Math.cos(h) * side, 0, -Math.sin(h) * side], at = (o, x, y, z) => [o[0] + r[0] * x + f[0] * z, o[1] + y, o[2] + r[2] * x + f[2] * z];
    if (kind === 'over' && b && d < 4) return { eye: at(a, .62, .06, d + .62), at: at(a, -.08, -.08, 0), fov: cl(1.04 / (d + .62), .28, .50) }; if (kind === 'two' && b) { const m = [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2]; return { eye: at(m, 1.7 + d * .75, -.12, -.25), at: at(m, 0, -.24, 0), fov: .84 }; }
    if (kind === 'wide') return { eye: at(a, 3.4, .55, d * .6 + 3.6), at: at(a, -.2, -.5, d * .4), fov: .82 }; if (kind === 'low') return { eye: at(a, .7, -.95, 1.9), at: at(a, 0, -.12, 0), fov: .72 }; return { eye: at(a, .40, -.03, 1.34), at: at(a, -.035, -.045, 0), fov: .40 };
  }
  function clip(q) { if (!IN()) { q.eye[1] = Math.max(q.eye[1], C().groundY(q.eye[0], q.eye[2]) + .35); return q; } const X = G.inside.X0; q.eye[0] = cl(q.eye[0], X - 3.4, X + 3.4); q.eye[2] = cl(q.eye[2], -4.4, 4.2); q.eye[1] = cl(q.eye[1], .35, 2.8); return q; }
  const turn = (a, b) => { if (!a || !b || a === b || a.down || a.ride || a.onBike || (a.act && a.act.sit) || hyp(b.x - a.x, b.z - a.z) > 12) return; a.h = Math.atan2(b.x - a.x, b.z - a.z); };
  function shoot(kind, id, to) {
    if (!kind) kind = scene.last === id + 'over' ? 'close' : 'over'; scene.last = id + kind;   // the same person twice in a row: go nearer
    const A = who(id), B = to ? who(to) : id === 'ME' ? who(scene.main) : P(); if (!scene.hold) { turn(A, B); if (B !== P() || to) turn(B, A); } const list = [kind || 'over', 'over', 'close', 'two']; if (!scene.side) scene.side = 1; let q = null;
    if (kind && kind.eye) q = kind; else if (A.down) { const a = [A.x, (A.y || .16) + .22, A.z], b = eyes(B === A ? P() : B), l = hyp(a[0] - b[0], a[2] - b[2]) || 1, s = [(a[2] - b[2]) / l, (b[0] - a[0]) / l]; q = { eye: [b[0] + (a[0] - b[0]) * .25 + s[0] * .35, b[1] - .12, b[2] + (a[2] - b[2]) * .25 + s[1] * .35], at: a, fov: .62 }; }
    if (!q) for (const k of list) { for (const s of [scene.side * (id === 'ME' ? -1 : 1), scene.side * (id === 'ME' ? 1 : -1)]) { const c = clip(frame(k, A, B, s)); if (free(eyes(A), c.eye) && !crowd(c, A, B, k)) { q = c; break; } } if (q) break; } q = q || clip(frame('close', A, B, 1));
    if (innerHeight > innerWidth && (kind === 'wide' || kind === 'two' || (kind && kind.eye))) q.fov = Math.min(1.25, q.fov * 1.5);   // a phone held upright sees less to the sides
    /* the lens is in focus on whoever talks: the nearer the shot, the softer what is behind them */
    const e = eyes(A), D = hyp(e[0] - q.eye[0], e[1] - q.eye[1], e[2] - q.eye[2]), soft = cl(5.2 * (.46 / q.fov) * (1.5 / Math.max(D, .9)), .6, 7.5);
    scene.cam = { eye: q.eye, at: q.at, fov: q.fov, dof: [D, .14 + D * .07, soft, soft * 1.15], yaw: 0, up: [0, 1, 0], focus: [A.x, A.y || 0, A.z], cut: true, mb: 0 }; scene.ct = 0; scene.drift = (R() < .5 ? -1 : 1) * .035;
  }
  /* somebody standing between the lens and whoever talks, or right where the lens is. Whoever stands behind the camera is not in the way */
  function crowd(c, A, B, k) {
    const e = c.eye, f = [c.at[0] - e[0], c.at[2] - e[2]], l = hyp(...f) || 1, far = hyp(A.x - e[0], A.z - e[2]);
    for (const o of [P(), ...Object.values(cur.cast)]) { if (o.off || o === A || o.down) continue; const x = o.x - e[0], z = o.z - e[2], on = (x * f[0] + z * f[1]) / l, side = Math.abs(x * f[1] - z * f[0]) / l; if (hyp(x, z) < .30) return true; if (o === B && k === 'over') continue; if (on > .05 && on < far - .25 && side < .34 + on * .10) return true; } return false;
  }
  /* list: [who, 'line', shot, to] | { choice: [...], key, who } | { run: fn } | { wait: seconds, shot, who } */
  function* talk(list, o = {}) {
    const p = P(), back = p.mode === 'ride'; if (!o.now) { fader.to = 1; fader.k = 4.5; for (let t = 0; (t < .28 || (t < 2.5 && G.voice && G.voice.waiting(cur.def.id))) && !auto.on; t += cur.dt || .016) yield; }
    if (p.mode === 'ride') { G.player.ground(); p.mode = 'walk'; const sc = G.player.SC; sc.x = p.x + Math.cos(p.h) * .9; sc.z = p.z - Math.sin(p.h) * .9; sc.h = p.h; sc.y = p.y; } p.v = 0; p.charging = false; G.aim.reset && G.aim.reset(); if (o.me) { p.x = o.me[0]; p.z = o.me[1]; p.y = C().groundY(p.x, p.z); if (o.me[2] != null) p.h = o.me[2]; }
    const first = list.find(q => Array.isArray(q) && q[0] !== 'ME' && q[0][0] !== '@'); scene = { main: o.main || (first ? first[0] : 'ME'), side: o.side || 1, t: 0, cam: null, line: null, go: false, skip: false, opts: null, ans: null, back, hold: !!o.hold }; if (IN()) G.inside.on.view = view; for (const id in cur.cast) { const a = cur.cast[id]; a.v = 0; if (!o.moving && a.to && !a.off) { a.to = null; a.way = null; } if ((a.ride || a.riding) && !a.onBike) a.sb = [a.x + Math.cos(a.h) * .85, a.z - Math.sin(a.h) * .85, a.h]; } const m = who(scene.main); if (m !== p && !o.me) p.h = Math.atan2(m.x - p.x, m.z - p.z); if (m !== p && m.id && !m.ride && !o.hold) m.h = Math.atan2(p.x - m.x, p.z - m.z); document.body.classList.add('scene'); G.input.tapFire = G.input.jump = G.input.enterTap = false; let answer = null;
    shoot(o.open || 'two', scene.main); fader.to = 0; fader.k = 3.2;
    for (const q of list) {
      if (q.run) { q.run(); continue; } if (q.hold != null) { scene.hold = q.hold; continue; } if (q.wait) { if (q.shot) shoot(q.shot, q.who || scene.main, q.to); say(null); scene.t = 0; while (scene.t < q.wait && !scene.skip && !auto.on) yield; continue; }
      if (q.choice) { scene.skip = false; shoot(q.shot || 'over', q.who || scene.main); scene.ans = null; ask(q); if (auto.on) scene.ans = cl(auto.pick, 0, q.choice.length - 1); while (scene.ans == null) { pose(null); yield; } answer = scene.ans; put('mask', ''); snd('chime', 1); if (q.key) cur.kit[q.key] = answer; continue; }
      const [id, text, shot, to] = typeof q === 'function' ? q(answer) || [] : q; if (!text || scene.skip) continue; const line = typeof text === 'function' ? text(answer) : text; if (!line) continue;
      const far = id[0] === '@', on = () => { pose(far ? 'ME' : id, to); if (far || o.phone) { p.pose = { phone: 2 }; p.talk = far ? 0 : 1; } }, long = Math.max(1.7, .9 + line.length * .058), gap = /\.\.\.$/.test(line) ? .55 : /\?$/.test(line) ? .20 : .27;
      shoot(far ? shot || 'close' : shot, far ? 'ME' : id, to); say(far ? id.slice(1) : id, line, far); on(); scene.t = 0; scene.go = false;
      let V = speak(id, line, { scene: true, phone: far, who: far ? null : who(id) }), T = V ? V.dur + 2.5 : long, k = 0, rest = 0, cut = 0; if (!far) who(id).lips = V ? V.lips : lips(line, T);
      // a long line: half way through you see how the other one takes it
      const D = V ? V.dur : long - .9, ear = far || o.phone || scene.hold || (shot && shot.eye) ? null : to || (id === 'ME' ? scene.main : 'ME'), other = ear && ear !== id && D > 5 && who(ear) && !who(ear).down && !who(ear).off && !who(id).down;
      while (!scene.go && !scene.skip && scene.t < T && !auto.on) {
        if (++k % 40 === 0) on();
        if (other && cut === 0 && scene.t > D * .5) { cut = scene.t; shoot('close', ear, id); } else if (cut > 0 && scene.t > cut + 1.7 && D - scene.t > 1.1) { cut = -1; shoot('close', id, to); }
        if (V && V.over) { if (V.t0 == null) { V = null; T = scene.t + long; if (!far) who(id).lips = lips(line, long); } else if ((rest += cur.dt || .016) > gap) break; }   // somebody has finished talking when their recording has
        yield;
      }
      if (V) G.voice.stop(V);
    }
    say(null); pose(null); if (!o.stay) { fader.to = 1; fader.k = 4.5; for (let t = 0; t < .26 && !auto.on; t += cur.dt || .016) yield; } endScene(); fader.to = 0; fader.k = 3; G.camJump = true; if (back && o.remount !== false) { G.player.SC.x = p.x; G.player.SC.z = p.z; p.mode = 'ride'; p.v = 0; } return answer;
  }
  /* words on black, and an answer: a note, a phone screen, what happened in between. Leaves the screen dark: a scene or M.light() opens it again */
  function* card(html, choice, key, read) {
    fader.to = 1; fader.k = 3.5; for (let t = 0; (t < .32 || (read && t < 2.5 && G.voice && G.voice.waiting(cur.def.id))) && !auto.on; t += cur.dt || .016) yield; P().v = 0; scene = { main: 'ME', cam: null, t: 0, go: false, skip: false, ans: null }; document.body.classList.add('scene', 'dark'); put('msub', html); if (choice) ask({ choice, keep: true }); if (auto.on) scene.ans = cl(auto.pick, 0, (choice || [0]).length - 1);
    let V = read ? speak(read[0], read[1], { scene: true }) : null, rest = 0;   // somebody reads it to you
    while (choice ? scene.ans == null : !scene.go && !scene.skip && scene.t < (V ? 20 : 9) && !auto.on) { if (V && V.over) { if (V.t0 == null) V = null; else if ((rest += cur.dt || .016) > 1.1) break; } yield; } if (V) G.voice.stop(V); const a = scene.ans; document.body.classList.remove('dark'); if (key) cur.kit[key] = a; endScene(); fader.v = fader.to = 1; return a;
  }
  function endScene() { if (!scene) return; scene = null; document.body.classList.remove('scene'); put('msub', ''); put('mask', ''); P().pose = null; if (cur) for (const id in cur.cast) { cur.cast[id].pose = cur.cast[id].sb = null; cur.cast[id].talk = 0; } if (G.inside.on) { G.inside.on.view = null; for (const o of G.inside.on.people) o.talk = 0; } }
  /* the shape of the mouth for every letter: how far open, how round. p, b and m close it, a comma is a short breath */
  const LIP = { a: [1, 0], e: [.58, 0], i: [.46, 0], o: [.86, .85], u: [.5, 1], y: [.36, 0], w: [.22, 1], r: [.30, .35], l: [.38, 0], h: [.42, 0], k: [.34, 0], g: [.34, 0], c: [.30, .1], x: [.3, 0], q: [.25, .8], j: [.3, .5], f: [.10, 0], v: [.12, 0], m: [0, .1], b: [0, .1], p: [0, .1] };
  function lips(text, time) {
    const K = [], q = String(text).toLowerCase(); let t = .06; for (let i = 0; i < q.length; i++) { const c = q[i], v = LIP[c]; if (v) K.push([t += c === q[i - 1] ? .02 : 'aeiou'.includes(c) ? .080 : .052, v[0], v[1]]); else if (/[a-z0-9]/.test(c)) K.push([t += .050, .20, 0]); else if (c === ' ') K.push([t += .040, .14, 0]); else if (/[.!?…:]/.test(c)) K.push([t += .07, 0, 0], [t += .22, 0, 0]); else if (c === ',') K.push([t += .05, 0, 0], [t += .11, 0, 0]); }
    const s = Math.min(1.15, Math.max(.6, (time - .3) / Math.max(.3, t))), t0 = G.simT, up = /\?/.test(q) ? .75 : /!/.test(q) ? .55 : .15, loud = /[A-Z]{3}|!/.test(text) ? 1.2 : 1; let n = 0;
    return now => { const u = (now - t0) / s; if (u < 0 || u > t + .1) return [0, 0, 0]; if (n >= K.length || K[Math.max(0, n - 1)][0] > u) n = 0; while (n < K.length - 1 && K[n][0] < u) n++; const k = K[n] || [0, 0, 0]; return [Math.min(1, k[1] * loud), k[2], up * (.5 + .5 * Math.sin(u * 2.3))]; };
  }
  function say(id, line, far) { put('msub', id ? '<b style="color:' + (TINT[id] || '#cbff52') + '"' + (far ? ' class="far"' : '') + '>' + esc(name(id)) + '</b><span>' + esc(line) + '</span>' : ''); }
  /* who talks and who listens */
  function pose(id, to) { const p = P(), A = id ? who(id) : null, B = id ? (to ? who(to) : id === 'ME' ? who(scene.main) : p) : null, all = [p, ...Object.values(cur.cast), ...(G.inside.on ? G.inside.on.people.filter(o => o.staff) : [])]; for (const o of all) { o.talk = o === A ? 1 : 0; if (o === A) o.pose = Object.assign({}, o.act || {}, o.act && (o.act.sit || o.act.squat) ? {} : { talk: true }, { look: eyes(B === A ? p : B) }); else if (A && hyp(o.x - A.x, o.z - A.z) < 7) o.pose = Object.assign({}, o.act || {}, { look: eyes(A), hear: true }); else o.pose = o === p ? {} : null; } }
  function ask(q) { if (auto.on) return; put('mask', q.choice.map((c, i) => '<button data-i="' + i + '">' + esc(c) + '</button>').join('')); $('mask').querySelectorAll('button').forEach(b => b.onclick = () => { if (scene) scene.ans = +b.dataset.i; }); if (q.keep) return; if (q.line) say(q.who || scene.main, q.line); else say(null); }
  function sceneTick(dt) { scene.t += dt; scene.ct += dt; if (G.input.tapFire || G.input.enterTap || G.input.jump) { scene.go = true; G.input.tapFire = G.input.enterTap = G.input.jump = false; } }
  /* the camera of the moment, for main.js (street) and inside.js (rooms) */
  function view() {
    if (!scene || !scene.cam) { if (fader.v > .002) return null; return null; } const c = scene.cam, t = scene.ct, r = [Math.cos(Math.atan2(c.at[0] - c.eye[0], c.at[2] - c.eye[2])), -Math.sin(Math.atan2(c.at[0] - c.eye[0], c.at[2] - c.eye[2]))], k = scene.drift * t, v = scene.v || (scene.v = {}); Object.assign(v, c, { eye: [c.eye[0] + r[0] * k, c.eye[1] + Math.sin(t * .7) * .004, c.eye[2] + r[1] * k], cut: c.cut }); c.cut = false; v.yaw = Math.atan2(v.at[0] - v.eye[0], v.at[2] - v.eye[2]);
    const n = G.night || 0, q = (1 - n) * (1 - n) * 6.5; v.light = !IN() ? [{ x: v.eye[0] + r[0] * 1.3, y: v.at[1] + 1.0, z: v.eye[2] + r[1] * 1.3, r: 8, cr: 6 * n + q, cg: 4.7 * n + q * .94, cb: 3.5 * n + q * .84, dx: 0, dy: 0, dz: 0, cone: null }] : null; return v;   // a soft light next to the camera: faces never disappear in the shade
  }

  /* ---------- on the screen ---------- */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), put = (id, h) => { if (seen[id] !== h) { seen[id] = h; const e = $(id); if (e) { e.innerHTML = h; e.classList.toggle('on', !!h); } } };
  /* a line while you keep playing. They wait for each other */
  function line(id, text, t) { const q = { id, text, t: t || Math.max(2.2, 1 + text.length * .062) }; if (talk_.t > 0) { talk_.q.push(q); return; } show(q); }
  const speak = (id, text, o) => G.voice ? G.voice.play(SAID.of(id.replace('@', '')), text, o) : null;
  function show(q) {
    // next to you: from where they are. Anybody else is on the phone
    const p = P(), a = q.id === 'ME' ? p : cur ? cur.cast[q.id] : null, by = a && (a === p || (!a.off && hyp(a.x - p.x, a.z - p.z) < 60 && (a.x < -1500) === (p.x < -1500))), V = speak(q.id, q.text, { story: true, who: by ? a : null, phone: !by }); if (V) { q.V = V; q.t = V.dur + .45; } talk_.t = q.t; talk_.who = q.id; put('mline', '<b style="color:' + (TINT[q.id] || '#cbff52') + '">' + esc(name(q.id)) + '</b> ' + esc(q.text)); mouth(q.id, 1, q); }
  const mouth = (id, v, q) => { const a = id === 'ME' ? P() : cur && cur.cast[id]; if (a) { a.talk = v; if (q) a.lips = q.V ? q.V.lips : lips(q.text, q.t); } };
  function next() { put('mline', ''); mouth(talk_.who, 0); const q = talk_.q.shift(); if (q) show(q); }
  function hush() { if (G.voice) G.voice.hush(); talk_.t = 0; talk_.q.length = 0; put('mline', ''); }
  function hud() {
    if (!cur) return; const b = Object.values(cur.bars), t = cur.timer; put('mclock', t && !scene ? (t.t < 10.5 ? '<b class="low">' : '<b>') + Math.floor(Math.max(0, t.t) / 60) + ':' + String(Math.floor(Math.max(0, t.t) % 60)).padStart(2, '0') + '</b>' : ''); put('mbars', scene ? '' : b.map(q => '<div class="' + (q.c || '') + '"><span>' + esc(q.n) + '</span><u><i style="width:' + Math.round(cl(q.v, 0, 1) * 50) * 2 + '%"></i></u></div>').join(''));
  }
  /* what the arrow points at */
  function target() { if (!cur) return null; const g = cur.goal; if (!g || scene) return { x: P().x, z: P().z, none: true }; const o = g.o || g; return { x: o.x, z: o.z, label: g.label || cur.def.name, info: typeof g.info === 'function' ? g.info() : g.info, col: g.col || [1, .69, .18], bare: g.bare, ring: g.ring !== false && !g.o, story: true }; }
  function blips() { const L = []; if (cur) { for (const f of cur.foes) if (!f.out && !f.gone) L.push({ x: f.x, z: f.z, kind: '', col: '#ff3a3a', r: 7 }); for (const id in cur.cast) { const a = cur.cast[id]; if (!a.off && !a.extra) L.push({ x: a.x, z: a.z, kind: '', col: TINT[id] || '#7ad0ff', r: 8 }); } for (const c of cur.cars) if (c.mark && !c.gone) L.push({ x: c.x, z: c.z, kind: '', col: '#ff8a3c', r: 10, edge: true }); } return L; }
  function action() { if (!cur || scene || over) return null; const b = cur.button; return b ? { label: b.label, run: b.run || (() => { b.hit = true; }), p: b.p } : null; }

  /* ---------- what you see in the world ---------- */
  const mesh = {};
  function things() {
    const MB = G.MB, MT = G.MAT, K = G.col, L = v => [v, v, v], mk = fn => { const m = new MB(256); m.p3 = 1; fn(m); return G.R.mesh(m); };
    mesh.case = mk(m => { m.m(MT.leather, () => m.bbox(0, 0, 0, .46, .34, .12, K('#2a1a12'), .03)); m.m(MT.chrome, () => { for (const s of [-1, 1]) m.bbox(s * .14, .24, .062, .05, .035, .012, K('#c8a050'), .004); m.tube([[-.07, .34, 0], [-.06, .39, 0], [.06, .39, 0], [.07, .34, 0]], .011, L(.2), 6); }); });
    mesh.bag = mk(m => { m.m(MT.fabric, () => { m.bbox(0, 0, 0, .56, .28, .28, K('#1c1d20'), .10); m.bbox(0, .26, 0, .48, .015, .03, K('#5a5a60'), .005); }); m.m(MT.fabric, () => { for (const s of [-1, 1]) m.tube([[s * .15, .08, .14], [s * .13, .34, .10], [-s * .02, .40, .06]], .012, K('#101113'), 5); }); });
    mesh.box = mk(m => { m.m(MT.fabric, () => { m.bbox(0, 0, 0, .42, .30, .32, K('#a87a4c'), .008); m.box(0, .301, 0, .08, .002, .32, K('#c8a878')); }); });
    mesh.cooler = mk(m => { m.m(MT.gloss, () => { m.bbox(0, 0, 0, .44, .26, .28, K('#d8201a'), .03); m.bbox(0, .26, 0, .46, .07, .30, L(.85), .03); m.bbox(0, .10, .142, .12, .035, .004, L(.9), .001); m.bbox(0, .058, .142, .035, .12, .004, L(.9), .001); }); m.m(MT.plastic, () => m.tube([[-.2, .2, 0], [-.2, .42, 0], [.2, .42, 0], [.2, .2, 0]], .012, L(.8), 6)); });
    mesh.safe = mk(m => { m.m(MT.steel, () => { for (const [x, y, z, w, h, d] of [[0, 0, -.27, .74, .92, .05], [-.35, 0, 0, .05, .92, .56], [.35, 0, 0, .05, .92, .56], [0, 0, 0, .70, .05, .56], [0, .87, 0, .74, .05, .56], [0, .45, -.02, .66, .02, .48]]) m.bbox(x, y, z, w, h, d, K('#39404a'), .008); }); m.m(MT.fabric, () => { m.bbox(-.12, .05, -.02, .30, .16, .22, K('#3f8a4a'), .01); m.bbox(.18, .05, 0, .2, .10, .2, K('#8a5a2c'), .01); m.bbox(.02, .47, .02, .22, .05, .30, K('#a01418'), .008); }); });
    mesh.safedoor = mk(m => { m.m(MT.steel, () => { m.bbox(-.35, 0, .03, .70, .86, .06, K('#4a525e'), .012); m.bbox(-.35, .04, .062, .62, .78, .012, K('#565f6c'), .006); }); m.m(MT.chrome, () => { m.xform(G.M4.mul(G.M4.trs(-.42, .54, .07, 0), G.M4.Rx(PI / 2)), () => m.lathe([[.066, 0], [.066, .02], [.04, .034], [.036, .06], [0, .062]], L(.78), 22)); m.rod([-.58, .34, .10], [-.58, .50, .10], .013, L(.72), 8); for (const y of [.12, .72]) m.rod([.0, y, .045], [.0, y + .08, .045], .02, L(.6), 8); }); });
    mesh.paper = mk(m => { m.m(MT.gloss, () => m.bbox(0, 0, 0, .24, .012, .32, K('#c8a868'), .003)); m.m(MT.gloss, () => m.box(.03, .0125, .05, .1, .001, .05, L(.9))); });
    mesh.food = mk(m => { m.m(MT.fabric, () => { m.bbox(0, 0, 0, .26, .32, .17, K('#b08a5c'), .012); m.box(0, .10, .086, .15, .10, .002, K('#c8201a')); }); });
  }
  /* sc: { items, chars, fx, cam } like everything else that draws */
  function draw(sc) {
    if (!cur && !extras.length) return; if (!mesh.case) things(); const T = G.M4, e = sc.cam.eye, inn = IN();
    for (const a of cur ? [...Object.values(cur.cast), ...extras] : extras) { if (a.off || (a.x < -1500) !== inn) continue; const d = hyp(a.x - e[0], a.z - e[2]); if (d > 130 || (d > 30 && !inn && !G.R.inView(a.x, 1, a.z, 2.6))) continue; person(sc, a); }
    if (!cur) return;
    for (const it of cur.items) if (!it.gone && (it.x < -1500) === inn) { const y = it.y != null ? it.y : C().groundY(it.x, it.z), q = .55 + .35 * Math.sin(it.t * 4); sc.items.push({ mesh: mesh[it.mesh || 'bag'], m: T.trs(it.x, y, it.z, it.h == null ? .4 : it.h) }); if (it.mesh === 'safe') { const h = it.h || 0, a = it.a = (it.a || 0) + ((it.open ? -1.95 : 0) - (it.a || 0)) * .08; sc.items.push({ mesh: mesh.safedoor, m: T.trs(it.x + Math.cos(h) * .35 + Math.sin(h) * .28, y + .03, it.z - Math.sin(h) * .35 + Math.cos(h) * .28, h + a) }); } if (it.glow !== false) sc.fx.push({ mesh: G.models.fx.glow, m: G.inside.board(sc.cam, [it.x, y + .2, it.z], .5), col: [.75, .5, .12], a: q }); }
  }
  function person(sc, a) {
    const T = G.M4, act = a.down ? { down: a.dn || 0, prone: a.prone } : a.pose || (a.gun ? { weapon: a.gun, aim: !!a.aimAt, pitch: a.aimAt ? Math.atan2((a.aimAt.y || .16) + 1.2 - a.y - 1.42, Math.max(1, hyp(a.aimAt.x - a.x, a.aimAt.z - a.z))) : 0, kick: Math.max(0, 1 - (a.shot || 9) / .16), low: a.low, v: a.v } : Object.assign({ v: a.v }, a.moving ? {} : a.act));
    if ((a.ride || a.riding) && !a.down && !scene || a.onBike) {
      const S2 = G.SCOOT, kind = a.kind || 'one', K = S2.of(kind), ft = a.v < .5 ? 1 : 0; a.foot = (a.foot || 0) + (ft - (a.foot || 0)) * .15; const base = T.mul(T.trs(a.x, a.y, a.z, a.h), T.Rz((a.lean || 0) - .085 * a.foot)), sco = S2.draw(sc.items, base, { steer: (a.turn || 0) * -.2, spin: a.wheel || 0, brake: false, kind }, a.sco || (a.sco = {}));
      const r = S2.rider(sco, { crouch: a.v > 9 ? .2 : 0, back: 0, tuck: 0, hands: 0, grab: 0, turn: (a.turn || 0) * .7, lean: cl(a.v / 11, 0, 1) * .6, push: 0, foot: a.foot, sink: -.02, flat: T.trs(a.x, a.y, a.z, a.h), body: sco.base }, a.look.s || 1); G.PEOPLE.draw(sc, a, a.x, a.y, a.z, a.h, a.look, r); void K; return;
    }
    const bk = a.sb || a.bike; if (bk) G.SCOOT.draw(sc.items, T.mul(T.trs(bk[0], C().groundY(bk[0], bk[1]), bk[1], bk[2] || 0), T.Rz(.15)), { steer: .42, off: true, kind: a.kind || 'one' }, a.sco2 || (a.sco2 = {}));
    G.PEOPLE.draw(sc, a, a.x, a.y, a.z, a.h, a.look, act);
  }

  /* ---------- the tools a mission is written with. Those with a * are waited for: yield* M.go(...) ---------- */
  const near = (o, r) => { const p = P(); return hyp(p.x - o.x, p.z - o.z) < r; };
  /* foes who are after somebody you look after: they walk up to him and shoot. mission scripts give them o.hunt */
  function hunts(dt) {
    for (const f of cur.foes) { const a = f.hunt; if (!a || f.out || f.gone || f.stagger > 0 || a.down) continue; const d = hyp(a.x - f.x, a.z - f.z), W = G.combat.W[f.weapon]; f.state = 'hunt'; f.bad = true; f.moving = false; f.cool -= dt; const see = d < 16 && G.aim.clear([f.x, f.y + 1.45, f.z], [a.x, a.y + 1.2, a.z]);
      if (!see) { G.combat.travel(f, a.x, a.z, f.pace || 3.4, dt); f.h += G.angDiff(f.h, Math.atan2(f.goX || 0, f.goZ || 1)) * Math.min(1, dt * 8); } else { f.h += G.angDiff(f.h, Math.atan2(a.x - f.x, a.z - f.z)) * Math.min(1, dt * 8); f.v = 0; if (f.cool <= 0) { f.cool = .7 + R() * .9; f.shotT = G.combat.st.now; const hit = R() < .45; G.combat.shotAt(f, a, f.weapon || 'pistol', hit); if (hit) a.hp -= Math.min(4.5, (W ? W.dmg : 20) * .10); } } }
  }
  const M = {
    get p() { return P(); }, get c() { return C(); }, get dt() { return cur.dt; }, get t() { return cur.t; }, get kit() { return cur.kit; }, get cast() { return cur.cast; }, get foes() { return cur.foes; }, get auto() { return auto.on; }, st: S, near, road, round, send, left, actor, car, parked, line, name, look, snd, toast, spot,
    /* where a new try of this stage begins */
    at(x, z, h = 0, mode = 'walk', go = false) { cur.at = { x, z, h, mode }; if (go) spot(x, z, h, mode); },
    fail: lose, *wait(t) { for (let a = 0; a < t; a += cur.dt) yield; },
    /* wait until fn() is true. o: label and x, z (or o: somebody) for the arrow, info, each(dt), bad() -> why it failed */
    *until(fn, o = {}) { if (o.label) cur.goal = o; while (!fn()) { if (o.each) o.each(cur.dt); const w = o.bad && o.bad(); if (w) { lose(w); yield; } yield; } if (cur.goal === o) cur.goal = null; },
    /* get to a place. o.r how near, o.stop have to stop, o.foot on foot, o.clean without police behind you */
    *go(x, z, label, o = {}) { const g = Object.assign({ x, z, label }, o, { info: () => o.clean && G.combat.st.wanted ? 'Lose the police first' : typeof o.info === 'function' ? o.info() : o.info }); yield* M.until(() => near(g, o.r || 4.5) && P().x > -1500 && P().fall <= 0 && !G.combat.st.outcome && (o.stop === false || Math.abs(P().v) < 2.6) && (!o.foot || P().mode === 'walk') && !(o.clean && G.combat.st.wanted), g); },
    pace, talk, card, *light() { fader.to = 0; fader.k = 2.5; yield; }, goal(o) { if (o === undefined) return cur.goal; return cur.goal = o; }, bar(id, n, v, c) { if (n == null) delete cur.bars[id]; else cur.bars[id] = { n, v, c }; }, clock(t, why) { cur.timer = t == null ? null : { t, why: why || 'You ran out of time.' }; }, more(t) { if (cur.timer) cur.timer.t += t; },
    /* people */
    walk(a, x, z, v = 1.5, h) { a.to = { x, z, v, h }; a.ride = null; a.trail = null; a.riding = false; return a; }, off(id) { const a = cur.cast[id]; if (a) delete cur.cast[id]; }, trail(a, d, side) { a.ride = null; a.to = null; a.trail = d; a.side = side || 0; a.fs = null; return a; }, still(a) { a.ride = null; a.trail = null; a.to = null; a.riding = false; a.v = 0; return a; },
    /* somebody who is against you. state: 'hostile' right away, 'idle' until they notice */
    foe(o) { const f = G.combat.spawn(Object.assign({ state: 'hostile', story: true, boss: !!o.name }, o)); f.bad = f.state !== 'idle'; cur.foes.push(f); return f; },
    wake() { for (const f of cur.foes) if (!f.out && f.state === 'idle') { f.state = 'hostile'; f.bad = true; f.t = 0; f.calm = 0; } }, up: () => cur.foes.filter(f => !f.out && !f.gone),
    *clear(label, o = {}) { const U = () => M.up(); yield* M.until(() => { const u = U(), p = P(); for (const f of u) { f.calm = 0; if (f.state === 'return') f.state = 'hostile'; } let b = null, bd = 1e9; for (const f of u) { const d = hyp(f.x - p.x, f.z - p.z); if (d < bd) { bd = d; b = f; } } if (b && cur.goal) { cur.goal.x = b.x; cur.goal.z = b.z; } return !u.length || (o.done && o.done()); }, Object.assign({ label, x: P().x, z: P().z, ring: false, info: () => U().length + ' left', col: [1, .22, .16] }, o)); },
    /* things */
    item(o) { const it = Object.assign({ t: 0, r: 1.5 }, o); cur.items.push(it); return it; }, *take(it, label, o = {}) { yield* M.go(it.x, it.z, label, Object.assign({ r: 1.7, ring: false }, o)); it.gone = true; snd('pop', .6); },
    /* a button here. sec: hold it that long */
    *press(label, o = {}) { const b = cur.button = { label, p: 0 }; let t = 0; for (;;) { const ok = !o.when || o.when(); if (cur.button !== b && ok) cur.button = b; if (!ok) cur.button = null; if (o.each) o.each(cur.dt); if (o.sec) { if (ok && (G.input.act || auto.on)) { t += cur.dt; if (o.tick) o.tick(t / o.sec); } else t = Math.max(0, t - cur.dt * 2); b.p = t / o.sec; b.run = () => { }; if (t >= o.sec) break; } else if (b.hit || (auto.on && ok)) break; yield; } cur.button = null; },
    /* police */
    heat(v) { const p = P(); G.combat.report(v, p.x, p.z); }, *shake(label = 'Lose the police', o = {}) { const p = P(); yield* M.until(() => !G.combat.st.wanted && G.combat.st.heat < 8, Object.assign({ label, o: p, ring: false, info: 'Stay out of their sight', col: [.35, .6, 1] }, o)); }, calm(on = true) { G.combat.st.calm = on; }, get hot() { return G.combat.st.wanted; },
    /* world */
    hour(h) { const s = S(), d = Math.floor(s.t / 86400); let t = d * 86400 + h * 3600; if (t < s.t - 1800) t += 86400; if (Math.abs(t - s.t) > 1800) { for (const b of s.bills || []) b.due += t - s.t; s.t = t; } }, sky(f) { G.SKY.W.force = f; G.SKY.W.fixed = !!f; if (f) G.SKY.weather(G.runnr.day(), G.runnr.hour(), 99); }, *dark(fn) { fader.to = 1; fader.k = 3; while (fader.v < .98 && !auto.on) yield; fn && fn(); fader.to = 0; fader.k = 2; },
    give(k, n) { G.combat.give(k, n, true); G.combat.inv.cur = k; }, pay(v) { cur.kit.pay = (cur.kit.pay != null ? cur.kit.pay : cur.def.pay || 0) + v; }, note(q) { (cur.kit.lines || (cur.kit.lines = [])).push(q); }, prop(q) { cur.props.push(q); return q; },
    /* into a building and up to the counter */
    *enter(d, label, o = {}) { yield* M.until(() => G.inside.on && Math.abs(G.inside.on.spot.x - d.x) < 6 && Math.abs(G.inside.on.spot.z - d.z) < 8, Object.assign({ x: d.x, z: d.z, label, door: true, info: () => G.combat.st.wanted || G.combat.st.heat > 0 ? 'Lose the police first' : 'Go inside' }, o)); }, *counter(label, d) { yield* M.until(() => { const p = P(); return G.inside.on && Math.abs(p.x - G.inside.X0) < 2.6 && p.z > .1 && p.z < 1.9 && p.v < 2; }, { x: d.x, z: d.z, label, info: 'At the counter' }); }, clerk: () => G.inside.on && G.inside.on.people.find(o => o.staff)
  };
  /* somebody who stands around between missions. keep: until told otherwise */
  function extra(id, o) { let a = extras.find(q => q.id === id && q.keep); if (!o) { if (a) extras.splice(extras.indexOf(a), 1); return null; } if (a) return a; const i = extras.findIndex(q => q.id === id && !q.keep), was = extras[i], pd = was ? hyp(was.x - P().x, was.z - P().z) : 0;
    if (was && hyp(was.x - o.x, was.z - o.z) < 3) return Object.assign(was, o, { keep: true, face: true }); if (was && pd < 45) return null; if (was) extras.splice(i, 1); const e = G.cam && G.cam.eye; if (o.giver && e && hyp(o.x - P().x, o.z - P().z) < 26 && !o.now) return null;   // never out of thin air right in front of you
    a = Object.assign({ id, x: 0, z: 0, h: 0, v: 0, phase: 0, limp: 0, act: {}, say: 0, low: 0, keep: true, face: true }, o); a.look = o.look || look(id); a.y = C().groundY(a.x, a.z); extras.push(a); return a; }
  /* a mission can only start when nothing else is going on */
  const ready = () => !cur && !over && !scene;
  function init() { document.addEventListener && document.addEventListener('pointerdown', e => { if (scene && !(e.target && e.target.closest && e.target.closest('button'))) scene.go = true; }); const b = $('mskip'); if (b) b.onclick = () => { if (scene) scene.skip = true; };
    if (window.addEventListener) window.addEventListener('keydown', e => { if (over && over.go) { if (e.code === 'Enter') { const q = $('mAgain'); if (q) q.click(); } return; } if (!scene) return; const n = '123'.indexOf(e.key), q = $('mask').querySelectorAll ? $('mask').querySelectorAll('button')[n] : null; if (n >= 0 && q) q.click(); else if (e.code === 'Escape') scene.skip = true; }); }
  return { begin, tick, draw, view, hud, lips, SAID, say: line, name, extra, extras: () => extras, target, blips, action, lost, clear, init, ready, M, LOOKS, NAMES, TINT, auto, round, road, get on() { return !!cur; }, get shot() { return scene ? scene.v : null; }, get solids() { return solids; }, get cur() { return cur; }, get scene() { return scene; }, get over() { return over; }, get busy() { return busy(); }, get fade() { return fader.v; }, get wants() { return cur && !scene && cur.goal ? cur.goal : null; } };
})();
