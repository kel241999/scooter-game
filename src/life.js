/* life: what you own. Scooters from Volt Cycles (six kinds, each keeps its own parts and battery), the showroom where you walk
   around them, take one out for a minute and buy it, and the small things you wear and carry. */
G.life = (function () {
  const $ = id => document.getElementById(id), P = () => G.player.S, cash = () => G.runnr.st, money = v => '$' + Math.round(v).toLocaleString('en-US'), toast = (t, k) => G.hud && G.hud.toast(t, k), snd = (k, a) => G.audio && G.audio[k] && G.audio[k](a);
  /* top and accel in m/s, cap: battery, air: drag at speed, hop: how high it jumps, turn: how fast it spins,
     soft: fat tires that roll over holes and curbs, hot: food cools half as fast, room: more to carry from a lick */
  const CAT = {
    one: { n: 'Volt One', price: 0, d: 'Where everybody starts. Slow, but it never quits on you.', s: { top: 10.6, accel: 4.4, brake: 6.0, grip: 1, cap: 1, air: .012, hop: 1, turn: 1 } },
    dash: { n: 'Dash', price: 280, d: 'Light, and quick off the line. Made for short orders. Smaller battery.', s: { top: 11.8, accel: 5.7, brake: 6.6, grip: 1.04, cap: .85, air: .0112, hop: 1.08, turn: 1.06 } },
    street: { n: 'Street 2', price: 560, d: 'Fat tires and springs. Potholes and curbs can’t throw you.', s: { top: 14, accel: 5.2, brake: 7.6, grip: 1.12, cap: 1.35, air: .0105, hop: .95, turn: .95, soft: true } },
    trick: { n: 'Trick Pro', price: 640, d: 'Built for the plaza. Hops higher and spins faster than anything here. Small battery.', s: { top: 12.6, accel: 5.6, brake: 7, grip: 1.1, cap: .75, air: .0115, hop: 1.28, turn: 1.28 } },
    haul: { n: 'Hauler', price: 790, d: 'Rides all day. Food stays hot twice as long, and the box fits 4 more from a lick.', s: { top: 12, accel: 4.7, brake: 7.8, grip: 1.05, cap: 2.3, air: .0122, hop: .82, turn: .85, soft: true, hot: true, room: 4 } },
    storm: { n: 'Storm GT', price: 1900, d: 'A motor in each wheel. The fastest thing on the block, and it eats potholes.', s: { top: 18.5, accel: 6.6, brake: 9, grip: 1.16, cap: 1.7, air: .0085, hop: .9, turn: .92, soft: true } }
  }, LIST = Object.keys(CAT);
  /* at: which counter sells it. wear: can go on and off */
  const GOODS = {
    cap: { n: 'Cap', price: 18, at: 'style', wear: 'head', d: 'Harder to recognize when people are looking for you.' },
    bean: { n: 'Beanie', price: 15, at: 'style', wear: 'head', d: 'Harder to recognize when people are looking for you.' },
    shades: { n: 'Shades', price: 25, at: 'style', wear: 'eyes', d: 'Harder to recognize when people are looking for you.' },
    chain: { n: 'Gold chain', price: 160, at: 'pawn', wear: 'neck', d: 'Tricks bring in a quarter more followers.' },
    buds: { n: 'Earbuds', price: 45, at: 'market', d: 'Your music comes with you when you leave the scooter.' },
    duffel: { n: 'Duffel bag', price: 90, at: 'market', d: 'Holds 12 instead of 8 when you hit a house.' }
  };
  const fresh = () => ({ battery: 0, motor: 0, tires: 0, brakes: 0 });
  const st = { own: { one: { up: null, batt: 1 } }, cur: 'one', items: {}, on: {}, hint: 0 };
  let trial = null, show = null;
  const kind = () => trial ? trial.k : st.cur, spec = () => CAT[kind()].s, owned = () => LIST.filter(k => st.own[k]), has = k => !!st.items[k], on = (...l) => l.some(k => st.on[k]);
  /* more than the 8 your backpack takes */
  const room = () => (has('duffel') ? 4 : 0) + (CAT[st.cur].s.room || 0);
  /* where the push of the motor and the air even out on a flat street, and how far a full battery goes */
  function cruise(s) { const b = s.accel / s.top; return (-b + Math.sqrt(b * b + 4 * s.air * (s.accel - .22))) / (2 * s.air); }
  const mph = s => Math.round(cruise(s) * 2.23694), miles = s => Math.round(cruise(s) * s.cap / (.00004 + .00015 * cruise(s)) / 1609);
  const withParts = (s, u) => Object.assign({}, s, { top: s.top + u.motor * 1.3, accel: s.accel + u.motor * .6, brake: s.brake + u.brakes * 1.5, cap: s.cap + u.battery * .35 });
  /* the parts and charge of the scooter that is yours, for saving while you are out on somebody else's */
  const mine = () => trial ? { up: trial.up, batt: trial.batt, sc: trial.sc } : { up: P().up, batt: P().batt, sc: G.player.SC };

  /* ---------- swapping ---------- */
  /* a free spot on the pavement next to a door */
  function spot(d) {
    const C = G.city, bad = (x, z) => [...C.query(x, z, .75)].some(b => b.h > .3 && x > b.x0 - .6 && x < b.x1 + .6 && z > b.z0 - .6 && z < b.z1 + .6) || C.surface(x, z) === 'road';
    for (const [a, b] of [[1.7, .5], [-1.7, .5], [2.3, 0], [-2.3, 0], [1.2, 1.5], [-1.2, 1.5], [0, 1.8], [3, .4], [-3, .4], [1.8, -1], [-1.8, -1], [0, -1.8]]) if (!bad(d.x + a, d.z + b)) return { x: d.x + a, z: d.z + b };
    return { x: d.x + 1.5, z: d.z };
  }
  function park(d) { const q = spot(d), SC = G.player.SC; Object.assign(SC, { x: q.x, z: q.z, y: G.city.groundY(q.x, q.z), h: Math.PI / 2 }); }
  /* take another one of yours. The one you were on goes home and gets charged */
  function use(k, d) {
    const o = st.own[k], p = P(); if (!o || trial) return false; if (k !== st.cur) { const old = st.own[st.cur]; old.up = p.up; old.batt = 1; st.cur = k; p.up = o.up = o.up || fresh(); p.batt = o.batt == null ? 1 : o.batt; }
    if (d) park(d); G.save(); return true;
  }
  function buy(k, d) {
    const c = CAT[k], s = cash(); if (!c || st.own[k] || s.cash < c.price) return false; s.cash -= c.price; s.log.unshift([G.runnr.clock(), c.n, -c.price]); st.own[k] = { up: fresh(), batt: 1 }; use(k, d); snd('cash'); return true;
  }

  /* ---------- a minute on one that is not yours ---------- */
  const door = () => G.city.places.dealer;
  function testRide(k) {
    const p = P(), d = door(), q = spot(d); if (trial || !CAT[k]) return; hide(); G.places.leave(); trial = { k, t: 75, up: p.up, batt: p.batt, sc: Object.assign({}, G.player.SC) }; p.up = fresh(); p.batt = 1;
    G.player.place(q.x, q.z, Math.PI / 2); p.mode = 'ride'; G.camJump = true; snd('thud', .15); if (G.hud.phoneOpen) G.hud.togglePhone(false); toast(CAT[k].n + ' for a minute. Bring it back in one piece.', 'info');
  }
  function endTrial(quiet) {
    if (!trial) return; const p = P(), t = trial, d = door(); trial = null; p.up = t.up; p.batt = t.batt; Object.assign(G.player.SC, t.sc); if (quiet) return;
    G.player.place(d.x, d.z, Math.PI); p.mode = 'walk'; G.camJump = true; snd('chime', 1); if (G.aim) G.aim.lower(); const r = G.combat.st.wanted || G.combat.st.heat > 0 ? null : G.places.near(); if (r) { G.places.enter(r); deal(r, t.k); } else toast('Test ride over.', 'info');
  }
  function target() { const d = door(); return trial ? { x: d.x, z: d.z, label: 'Test ride · ' + CAT[trial.k].n, info: Math.ceil(trial.t) + ' seconds left', col: [.75, 1, .15] } : null; }
  function tick(dt) {
    const p = P(), s = cash();
    if (trial) { if (G.combat.st.outcome) endTrial(true); else { trial.t -= dt; if (trial.t <= 0 && !p.air && !p.rail && p.fall <= 0 && !p.flight) endTrial(false); } return; }
    if (!st.hint && G.slot && s.cash >= CAT.dash.price + 60 && owned().length < 2 && !s.order) { st.hint = 1; toast('You can afford a better scooter. Volt Cycles is on your map.', 'good'); }
  }

  /* ---------- the showroom ---------- */
  /* the turntable: x is to your right as you walk in */
  const T0 = [-2.05, .15, -.80];
  function deal(r, k) { show = { d: r, i: Math.max(0, LIST.indexOf(k || (st.cur === 'one' && owned().length < 2 ? 'dash' : st.cur))), yaw: 2.5, spin: 1, k: 0 }; document.body.classList.add('dealing'); $('deal').classList.remove('hide'); paint(); }
  function hide() { if (!show) return; show = null; document.body.classList.remove('dealing'); $('deal').classList.add('hide'); }
  function turn(n) { show.i = (show.i + n + LIST.length) % LIST.length; show.k = 0; show.yaw = 2.5; snd('swing'); paint(); }
  const bar = (n, v, t) => `<div class="st"><span>${n}</span><u><i style="width:${Math.round(G.clamp(v, .04, 1) * 100)}%"></i></u><b>${t || ''}</b></div>`;
  function paint(msg) {
    const k = LIST[show.i], c = CAT[k], o = st.own[k], s = o ? withParts(c.s, (k === st.cur ? P().up : o.up) || fresh()) : c.s, have = cash().cash, el = $('deal'), parts = o ? Object.values((k === st.cur ? P().up : o.up) || {}).reduce((a, b) => a + b, 0) : 0;
    el.querySelector('.dc').innerHTML = `<small>${show.i + 1} / ${LIST.length} · ${o ? k === st.cur ? 'YOU RIDE THIS ONE' : 'AT YOUR APARTMENT' : 'VOLT CYCLES'}</small><h2><span>${c.n}</span>${o ? '' : `<b>${money(c.price)}</b>`}</h2><p>${msg || c.d}</p>` +
      bar('Speed', mph(s) / 38, mph(s) + ' mph') + bar('Pickup', s.accel / 7.6) + bar('Brakes', s.brake / 11) + bar('Range', s.cap / 2.4, miles(s) + ' mi') + bar('Tricks', (s.hop * s.turn - .5) / 1.2) + (parts ? `<em>${parts} part${parts > 1 ? 's' : ''} from the garage on it</em>` : '') +
      `<div class="row">${o ? `<button id="dlUse" ${k === st.cur ? 'disabled' : ''}>${k === st.cur ? 'Riding it' : 'Ride this one'}</button>` : `<button id="dlTry">Test ride</button><button id="dlBuy" ${have < c.price ? 'disabled' : ''}>${have < c.price ? 'Need ' + money(Math.ceil(c.price - have)) + ' more' : 'Buy it'}</button>`}</div>`;
    if ($('dlTry')) $('dlTry').onclick = () => testRide(k);
    if ($('dlBuy')) $('dlBuy').onclick = () => { const was = CAT[st.cur].n; if (buy(k, show.d.xDoor != null ? { x: show.d.xDoor, z: show.d.zDoor } : door())) { paint('It’s yours, and it’s outside. Your ' + was + ' is at your apartment.'); } };
    if ($('dlUse')) $('dlUse').onclick = () => { if (use(k, { x: show.d.xDoor, z: show.d.zDoor })) paint('It’s outside, charged up.'); };
  }
  function init() {
    const el = $('deal'); if (!el) return; el.innerHTML = '<div class="dc"></div><button class="ar l" aria-label="Previous">‹</button><button class="ar r" aria-label="Next">›</button><button class="x" aria-label="Close">✕</button>';
    el.querySelector('.l').onclick = () => turn(-1); el.querySelector('.r').onclick = () => turn(1); el.querySelector('.x').onclick = hide; let px = null;
    el.addEventListener('pointerdown', e => { if (e.target === el) { px = e.clientX; show.spin = 0; } }); el.addEventListener('pointermove', e => { if (px != null && show) { show.yaw += (e.clientX - px) * .011; px = e.clientX; } }); for (const q of ['pointerup', 'pointercancel']) el.addEventListener(q, () => { px = null; });
  }
  /* the camera and the machine on the turntable. X: where the rooms are */
  function frame(view, items, X, dt) {
    const M = G.M4; if (!show) { if (view.deal) { view.deal = false; view.cut = true; } } else { if (!view.deal) view.cut = true; view.deal = true; show.k = Math.min(1, show.k + dt * 3); if (show.spin) show.yaw += dt * .42; }
    const k = show ? LIST[show.i] : 'storm', yaw = show ? show.yaw : 2.2, y = T0[1] + (show ? (1 - G.smooth(0, 1, show.k)) * .05 : 0);
    G.SCOOT.draw(items, M.trs(X + T0[0], y, T0[2], yaw), { kind: k, steer: -.10 }, T0);
    if (!show) return; const tall = innerHeight > innerWidth, a = .86, d = tall ? 3.05 : 2.3, s = tall ? 0 : .50, h = tall ? 1.2 : 1.1, r = [-Math.cos(a), -Math.sin(a)];   // s: to the side, so the card does not cover it
    view.eye = [X + T0[0] + Math.sin(a) * d - r[0] * s, h, T0[2] - Math.cos(a) * d - r[1] * s]; view.at = [X + T0[0] - r[0] * s, tall ? .32 : .60, T0[2] - r[1] * s]; view.focus = [X + T0[0], 0, T0[2]]; view.fov = tall ? .92 : .78;
  }

  /* ---------- things to wear and carry ---------- */
  function dress() {
    const L = G.player.look, C = G.col; L.hs = st.on.cap ? 'h_cap' : st.on.bean ? 'h_bean' : 'h_fade'; L.cap = st.on.cap ? C('#16181c') : st.on.bean ? C('#7a1c18') : null; L.rope = !!st.on.chain; L.shades = !!st.on.shades; L.v = (L.v || 0) + 1; delete L._c; delete L._p;
  }
  function wear(k, v) { const g = GOODS[k]; if (!g || !g.wear || !has(k)) return; if (v) for (const q in GOODS) if (GOODS[q].wear === g.wear) st.on[q] = false; st.on[k] = v; dress(); G.save(); }
  /* the things you own, to put on or take off at the wardrobe */
  function worn(again) { return Object.entries(GOODS).filter(([k, g]) => g.wear && has(k)).map(([k, g]) => [(st.on[k] ? 'Take off ' : 'Put on ') + g.n.toLowerCase(), () => { wear(k, !st.on[k]); again(); }]); }
  /* buttons for a shop counter: [label, what it does] */
  function goods(at, again) {
    return Object.entries(GOODS).filter(([, g]) => g.at === at).map(([k, g]) => has(k) ? g.wear ? [(st.on[k] ? 'Take off ' : 'Put on ') + g.n.toLowerCase(), () => { wear(k, !st.on[k]); again(); }] : null : [`${g.n} · ${money(g.price)}`, () => {
      const s = cash(); if (s.cash < g.price) return G.living.panel(g.n, 'Not enough cash. ' + g.d, [['Back', again]]); s.cash -= g.price; s.log.unshift([G.runnr.clock(), g.n, -g.price]); st.items[k] = 1; snd('cash'); if (g.wear) wear(k, true); else G.save(); G.living.panel(g.n, g.d, [['Back', again]]);
    }]).filter(Boolean);
  }
  /* at home: which one to take today */
  function swap(r, again) {
    G.living.panel('Your scooters', 'They charge while they are here. The one you take will be outside.', [...owned().map(k => [(k === st.cur ? '✓ ' : 'Ride ') + CAT[k].n + ' · ' + mph(withParts(CAT[k].s, (k === st.cur ? P().up : st.own[k].up) || fresh())) + ' mph', () => { use(k, { x: r.xDoor, z: r.zDoor }); swap(r, again); }]), ['Back', again]]);
  }
  /* My stuff, on the phone */
  function phone(b) {
    const p = P(), at = G.inside ? G.inside.spot() : p, near = [G.city.home, door()].some(d => Math.hypot(d.x - at.x, d.z - at.z) < 14), u = p.up, c = CAT[st.cur], s = withParts(c.s, u);
    let h = `<h3>Your scooter</h3><div class="card"><b style="font-size:19px">${c.n}</b><div class="dim">${mph(s)} mph · ${miles(s)} mi on a full battery · ${Math.round(p.batt * 100)}% now</div><div class="dim">Motor ${u.motor}/3 · Battery ${u.battery}/3 · Tires ${u.tires}/3 · Brakes ${u.brakes}/3</div></div>`;
    const rest = owned().filter(k => k !== st.cur); if (rest.length) { h += '<h3>At your apartment</h3>'; for (const k of rest) h += `<div class="item"><div><b>${CAT[k].n}</b><div class="dim">${mph(withParts(CAT[k].s, st.own[k].up || fresh()))} mph</div></div><button data-ride="${k}" ${near ? '' : 'disabled'}>${near ? 'Ride it' : 'At home'}</button></div>`; }
    if (rest.length < LIST.length - 1) h += `<div class="item"><div><b>Volt Cycles</b><div class="dim">${LIST.length - 1 - rest.length - (st.cur === 'one' ? 0 : 0)} more to try. From ${money(CAT.dash.price)}.</div></div><button data-gps="1">GPS</button></div>`;
    const L = Object.keys(GOODS); h += '<h3>Wear and carry</h3>'; for (const k of L) { const g = GOODS[k]; h += `<div class="item"><div><b>${g.n}</b><div class="dim">${has(k) ? g.d : { style: 'Barbershops and Beauty Supply', pawn: 'Cash Express', market: 'Corner stores' }[g.at] + ' · ' + money(g.price)}</div></div>${has(k) ? g.wear ? `<button data-wear="${k}">${st.on[k] ? 'Take off' : 'Put on'}</button>` : '<button disabled>Got it</button>' : ''}</div>`; }
    b.innerHTML = h; b.onclick = e => { const d = e.target.dataset; if (d.wear) { wear(d.wear, !st.on[d.wear]); phone(b); } if (d.ride) { const q = [G.city.home, door()].find(d => Math.hypot(d.x - at.x, d.z - at.z) < 14); if (q && use(d.ride, q)) { toast(CAT[d.ride].n + ' is outside.', 'good'); phone(b); } } if (d.gps) { G.places.pinTo('Volt Cycles'); G.hud.togglePhone(false); } };
  }

  function save() { const own = {}, m = mine(); for (const k of owned()) own[k] = { up: k === st.cur ? m.up : st.own[k].up || fresh(), batt: k === st.cur ? m.batt : st.own[k].batt }; return { own, cur: st.cur, items: st.items, on: st.on, hint: st.hint }; }
  function load(d) { if (d && d.own && CAT[d.cur] && d.own[d.cur]) { for (const k in d.own) if (CAT[k]) st.own[k] = d.own[k]; st.cur = d.cur; Object.assign(st.items, d.items); Object.assign(st.on, d.on); st.hint = d.hint || 0; } st.own[st.cur].up = P().up; dress(); }
  return { CAT, LIST, GOODS, st, spec, cruise, mph, miles, room, has, on, owned, use, buy, spot, park, mine, testRide, endTrial, target, tick, deal, hide, frame, init, goods, worn, swap, phone, wear, dress, save, load, T0, get kind() { return kind(); }, get trial() { return trial; }, get show() { return show; } };
})();
