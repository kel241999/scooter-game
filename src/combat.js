/* combat: weapons, what a shot does to whoever it hits, tracers and muzzle flashes, the two neighborhood crews (some members
   armed) and police officers who shoot from behind cover, heat from witnessed crimes, 911 calls, police dispatch, arrests,
   hospital trips, the plug who sells guns, and dropped weapons. Pointing the gun and the lock are in aim.js.
   Nobody bleeds: people who go down just stay down. */
G.combat = (function () {
  const R = G.rng(777);
  /* sp: how far shots spread, kick: how hard it jumps, bl: what each shot adds to the spread (degrees). zoom: the view while aiming */
  const W = {
    fists: { name: 'Fists', melee: true, dmg: 9, range: 1.6, rate: 2.4, icon: '✊' },
    knife: { name: 'Knife', melee: true, dmg: 38, range: 1.8, rate: 1.9, icon: '🔪', price: 40 },
    pistol: { name: 'Pistol', dmg: 30, range: 40, rate: 4, mag: 15, reload: 1.3, acc: .82, pellets: 1, sp: .8, kick: 1.2, bl: .8, zoom: 44, icon: '🔫', price: 350, ammoPrice: 20, ammoPack: 15 },
    ar: { name: 'Mini AR', dmg: 22, range: 50, rate: 10, mag: 30, reload: 2.0, acc: .72, pellets: 1, sp: 1, kick: .55, bl: .42, zoom: 40, icon: '▬', price: 1100, ammoPrice: 45, ammoPack: 30, long: true },
    revolver: { name: 'Revolver', dmg: 62, range: 47, rate: 1.75, mag: 6, reload: 2.2, acc: .9, pellets: 1, sp: .5, kick: 2.8, bl: 1.8, zoom: 42, icon: '◉', price: 460, ammoPrice: 16, ammoPack: 12 },
    smg: { name: 'Micro SMG', dmg: 15, range: 32, rate: 14, mag: 24, reload: 1.45, acc: .66, pellets: 1, sp: 1.7, kick: .42, bl: .36, zoom: 46, icon: '▥', price: 720, ammoPrice: 30, ammoPack: 24 },
    scout: { name: 'Scout', dmg: 87, range: 90, rate: .88, mag: 5, reload: 2.4, acc: .97, pellets: 1, sp: .05, kick: 3.4, bl: 1.2, zoom: 38, scope: true, icon: '⊕', price: 1350, ammoPrice: 24, ammoPack: 10, long: true },
    shotgun: { name: 'Shotgun', dmg: 13, range: 20, rate: 1.15, mag: 6, reload: 2.6, acc: .6, pellets: 8, sp: 3.2, kick: 3.2, bl: .5, zoom: 46, icon: '═', price: 600, ammoPrice: 18, ammoPack: 6, long: true },
    sniper: { name: 'Sniper rifle', dmg: 240, range: 190, rate: .72, mag: 5, reload: 3.0, acc: .99, pellets: 1, sp: .02, kick: 5.2, bl: 1.6, zoom: 36, scope: true, zooms: [11, 4.2], heavy: 1, icon: '⌖', price: 2600, ammoPrice: 45, ammoPack: 5, long: true, info: 'One shot drops anybody. Two stop a car. Zoom scope' },
    grenade: { name: 'Grenades', dmg: 0, range: 27, rate: 1.5, mag: 1, reload: .5, acc: 1, pellets: 1, sp: .1, kick: .2, bl: 0, zoom: 50, icon: '●', price: 120, ammoPrice: 110, ammoPack: 3, first: 3, thrown: true, info: 'Boom two seconds after it leaves your hand. Works from the scooter' },
    rpg: { name: 'RPG', dmg: 0, range: 110, rate: 1, mag: 1, reload: 2.5, acc: 1, pellets: 1, sp: .12, kick: 3.6, bl: 1, zoom: 42, icon: '➤', price: 1800, ammoPrice: 95, ammoPack: 1, first: 2, long: true, rocket: true, info: 'One rocket at a time. Locks on to cars' }
  };
  const PART = { head: 2.4, body: 1, legs: .65 };
  /* fists. d: seconds, dmg, k: how hard it shakes them, z: where it lands, side: which way it pushes (a left hook sends the head to the right) */
  const FIST = { jab: { d: .34, dmg: 9, k: .7, z: 'head', side: 0 }, cross: { d: .40, dmg: 12, k: 1.0, z: 'head', side: .2 }, hook: { d: .45, dmg: 14, k: 1.15, z: 'head', side: -1.1 }, upper: { d: .48, dmg: 15, k: 1.2, z: 'head', side: .15 }, body: { d: .45, dmg: 11, k: 1.0, z: 'body', side: -.8 }, over: { d: .50, dmg: 16, k: 1.3, z: 'head', side: .5 }, kick: { d: .58, dmg: 21, k: 1.5, z: 'body', side: 0 } }, LAND = .46;
  const CHAIN = [['jab'], ['cross'], ['hook', 'body', 'upper'], ['over', 'cross'], ['kick']];
  const jolt = (o, a, k, z) => { if (G.PEOPLE && G.PEOPLE.jolt) G.PEOPLE.jolt(o, a, k, z); };
  const ORDER = Object.keys(W), guns = ORDER.filter(k => W[k].mag);
  /* bullet vests. armor: how much one takes before it is done. It keeps three quarters of a bullet, a blade or a fist off you, and wears
     out by as much as it stops. What they look like is in vest.js */
  const VESTS = {
    light: { name: 'Light vest', price: 40, armor: 50, info: 'Thin and cheap. Good for a few shots' },
    street: { name: 'Bullet vest', price: 75, armor: 100, info: 'Kevlar with pouches. The one most people wear' },
    plate: { name: 'Plate carrier', price: 190, armor: 200, info: 'Steel plates front and back. Lasts twice as long' }
  };
  /* what the store sells over the counter. The plug has everything, and the big stuff only he has */
  const LEGAL = ['pistol', 'revolver', 'shotgun', 'ar', 'scout'];
  const empty = () => Object.fromEntries(guns.map(k => [k, 0]));
  const inv = { owned: { fists: true, knife: true }, ammo: empty(), mag: empty(), cur: 'fists' };
  const st = { armor: 0, vest: null, vestT: 0, heat: 0, seenT: 99, reload: 0, cool: 0, swing: 0, aimT: 0, target: null, lastShot: -99, outcome: null, testMode: false,
    wanted: false, callT: -1, callX: 0, callZ: 0, unitT: 0, brandishSay: 0, now: 0, hurtFlash: 0, killed: 0, mark: null, markN: 0, hurtA: 0, hurtT: 0, dryT: 0 };
  const fighters = [], fx = [], flashes = [], drops = [];
  const CREWS = { north: { name: 'Northside', color: '#2f8a4a' }, south: { name: 'Southside', color: '#7a3a9a' } };
  const CHAT = ['What\'s good?', 'You lost?', 'Runnr man!', 'Nice scooter.', 'Keep it moving.', 'You got a dollar?', 'Who you with?', 'It\'s hot out here.'];
  const ANGRY = ['You done now!', 'Get him!', 'Wrong block!', 'Run up then!'];
  const COPS = ['POLICE! Don\'t move!', 'Get on the ground!', 'Drop the weapon!', 'Stop right there!', 'Hands where I can see \'em!'];
  const P = () => G.player.S;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const toast = (m, k) => G.hud && G.hud.toast(m, k);
  const say = (f, text, t = 1.8) => { if (f.say > 0) return; G.hud && G.hud.bubble([f.x, 2.05, f.z], text, t, f); f.say = 3.5; };

  /* ---------- people ---------- */
  function lookFor(team) {
    const L = G.models.randomLook(R), C = G.col; delete L._c; delete L._p;
    if (team === 'cop') return Object.assign(L, { fem: false, head: L.fem ? 1 : L.head, top: 'cop', bot: 'slac', boots: true, print: null, chain: false, hs: R() < .4 ? 'h_cap' : L.skin[0] > .3 ? 'h_short' : 'h_fade', shirt: C('#1b2744'), pants: C('#12182a'), cap: C('#10182e'), accent: C('#101216'), shoes: C('#0d0d0e'), sole: C('#0a0a0a'), s: 1.02 });
    if (team === 'plug') return Object.assign(L, { fem: false, head: 5, top: 'puff', bot: 'slac', hs: 'h_bean', shirt: C('#202226'), pants: C('#1a1a1a'), cap: C('#121214'), chain: true, s: 1.03 });
    const cc = C(CREWS[team].color).map(v => v * .55); if (L.fem) Object.assign(L, { fem: false, head: Math.floor(R() * 6), hs: 'h_fade', top: 'hood' }); if (L.top === 'tank') L.top = 'tee';
    if (R() < .5) L.shirt = cc; else { L.hs = R() < .6 ? 'h_cap' : 'h_bean'; L.cap = cc; if (R() < .5) L.shirt = C(G.pick(R, ['#151515', '#d8d8d6', '#2a2a30'])); }
    L.pants = C(G.pick(R, ['#151820', '#2a3550', '#1a1a1a', '#4a4a50']));
    return L;
  }
  function fighter(o) {
    return Object.assign({ x: 0, z: 0, y: .16, h: 0, v: 0, hp: 100, maxHp: 100, state: 'idle', t: 0, cool: R() * 2, say: R() * 3, aimT: 0, phase: R() * 6, out: false, down: 0, outT: 0, gone: false, mag: 0, stagger: 0, swing: 0, arrestT: 0, low: 0, limp: 0, tough: 0, relT: 0, tac: null }, o);
  }
  /* somebody a mission puts there. crew: whose colours they wear, or plain dark clothes */
  function spawn(o) { const f = fighter(Object.assign({ kind: 'crew', team: 'story', y: G.city.groundY(o.x, o.z), home: { x: o.x, z: o.z, h: o.h || 0 } }, o)); if (!o.look) f.look = lookFor(CREWS[o.crew] ? o.crew : 'plug'); if (f.weapon && W[f.weapon].mag) f.mag = W[f.weapon].mag; f.maxHp = f.hp; fighters.push(f); return f; }
  /* a shot from somebody on your side: only what you see and hear, mission.js decides whether it hit */
  function shotAt(a, t, k, hit) { const h = Math.atan2(t.x - a.x, t.z - a.z), m = [a.x + Math.sin(h) * .55, a.y + 1.42, a.z + Math.cos(h) * .55], q = [t.x + (hit ? 0 : R() - .5), (t.y || .16) + 1.15 + (R() - .5) * .3, t.z + (hit ? 0 : R() - .5)]; flash(m, h); tracer(m, q, [1, .8, .5]); G.audio && G.audio.gun && G.audio.gun(k, dist(a, P())); if (hit && G.marks) { const v = [q[0] - m[0], q[1] - m[1], q[2] - m[2]], l = Math.hypot(...v) || 1; G.marks.blood(q, v.map(c => c / l), .5, t, 'body'); } }
  /* call everybody off */
  function calm() { releaseUnits(); for (const f of fighters) if (f.kind === 'cop') f.gone = true; for (const f of fighters) if (f.kind !== 'cop' && !f.out && f.state !== 'idle') { f.state = 'return'; f.tac = null; } }
  function spawnCrews() {
    for (const hg of G.city.hangouts) {
      const n = 2 + Math.floor(R() * 3);
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2 + R() * .4, r = 1.3 + R() * .5, x = hg.x + Math.cos(a) * r, z = hg.z + Math.sin(a) * r;
        const roll = R(), weapon = roll < .38 ? 'pistol' : roll < .52 ? 'knife' : roll < .57 ? 'shotgun' : roll < .6 && hg.kind === 'projects' ? 'ar' : null;
        fighters.push(fighter({ kind: 'crew', team: hg.crew, x, z, h: Math.atan2(hg.x - x, hg.z - z), home: { x, z, h: Math.atan2(hg.x - x, hg.z - z) }, look: lookFor(hg.crew), weapon, showGun: weapon && weapon !== 'knife' && R() < .4, mag: weapon && W[weapon].mag || 0, hp: 100, maxHp: 100 }));
      }
    }
    const pl = G.city.places.plug;
    if (pl) fighters.push(fighter({ kind: 'plug', team: 'plug', x: pl.x, z: pl.z, h: pl.h, home: { x: pl.x, z: pl.z, h: pl.h }, look: lookFor('plug'), weapon: 'ar', mag: 30, hp: 160, maxHp: 160 }));
  }

  /* ---------- witnesses, heat and the police ---------- */
  function policeSees(x, z, r) {
    for (const c of G.traffic.cars) if (c.police && Math.hypot(c.x - x, c.z - z) < r && G.city.raycast(c.x, c.z, x, z, 1.4) === null) return true;
    for (const f of fighters) if (f.kind === 'cop' && !f.out && !f.gone && Math.hypot(f.x - x, f.z - z) < r && G.city.raycast(f.x, f.z, x, z, 1.4) === null) return true;
    return false;
  }
  function crime(kind, amt, x, z, opts = {}) {
    if (st.calm) return false;   // a mission where nobody calls the police
    if (x < -1500) return !!(G.inside && G.inside.on) && G.inside.crime(kind, amt, x, z, opts);
    const r = opts.loud ? 45 : 28;
    let seen = G.peds.witnesses(x, z, r);
    for (const f of fighters) if (!f.out && !f.gone && f.kind !== 'cop' && f !== opts.victim && Math.hypot(f.x - x, f.z - z) < r) seen++;
    const cop = policeSees(x, z, 55), cam = G.city.houses.find(h => h.cam && Math.hypot(h.x - x, h.z - z) < 13);
    if (!seen && !cop && !cam) return false;
    st.heat = Math.min(100, st.heat + amt); st.seenT = cop ? 0 : st.seenT;
    if (cam && !st.camT) { st.camT = 1; toast('A doorbell camera caught that.', 'bad'); }
    if (cop) { if (!st.wanted) toast('The police saw that!', 'bad'); st.wanted = true; dispatch(); }
    else if (st.callT < 0 && !st.wanted) { st.callT = 7 + R() * 7; st.callX = x; st.callZ = z; }
    return true;
  }
  /* somebody told the police exactly where you are */
  function report(amt, x, z) { st.heat = Math.min(100, Math.max(st.heat, amt)); st.wanted = true; st.seenT = 0; st.callX = x; st.callZ = z; st.callT = -1; st.unitT = 0; dispatch(); }
  /* officers already on foot around a spot */
  function cop(x, z, h) { const f = fighter({ kind: 'cop', team: 'cop', x, z, y: G.city.groundY(x, z), h, home: { x, z, h }, look: lookFor('cop'), weapon: 'pistol', mag: 15, hp: 110, maxHp: 110, state: 'chase', cool: .7 + R() * .6 }); fighters.push(f); say(f, G.pick(R, COPS), 2); return f; }
  function cops(x, z, n) { for (let k = 0, t = 0; k < n && t < 40; t++) { const a = R() * 6.28, d = 6 + R() * 4, X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d; if (!G.nav.at(X, Z)) continue; k++; cop(X, Z, a + Math.PI); } }
  /* leaving a building: whoever was in there is gone, and so is what they dropped */
  function sweep() { for (let i = fighters.length - 1; i >= 0; i--) if (fighters[i].x < -1500) fighters.splice(i, 1); for (let i = drops.length - 1; i >= 0; i--) if (drops[i].x < -1500) drops.splice(i, 1); fx.length = flashes.length = 0; st.strike = null; st.target = null; }
  function units() { return G.traffic.cars.filter(c => c.unit); }
  function dispatch() {
    if (P().x < -1500) return;   // you are in a building: they wait until you come out, or walk in after you (inside.js)
    const want = Math.max(1, Math.ceil(st.heat / 20)), p = P();
    const cops = G.traffic.cars.filter(c => c.police && !c.flat).sort((a, b) => dist(a, p) - dist(b, p));
    for (const c of cops.slice(0, want)) {
      if (!c.unit) { c.unit = true; c.hp = c.maxHp = 210; if (dist(c, p) > 220) G.traffic.respawn(c, 90, 170); }
      G.traffic.chase(c, st.callT > 0 ? st.callX : p.x, st.callT > 0 ? st.callZ : p.z);
    }
  }
  function releaseUnits() {
    for (const c of G.traffic.cars) if (c.unit && !c.flat) { c.unit = false; G.traffic.release(c); }
    for (const f of fighters) if (f.kind === 'cop') f.state = 'leave';
  }
  function deploy(c) {
    if (c.deployed) return; c.deployed = true;
    const n = st.heat >= 50 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const side = k ? 1 : -1, x = c.x + Math.cos(c.h) * side * 1.4, z = c.z - Math.sin(c.h) * side * 1.4;
      const heavy = st.heat > 80 && k === 1;
      const f = fighter({ kind: 'cop', team: 'cop', x, z, h: c.h, home: { x, z, h: c.h }, look: lookFor('cop'), weapon: heavy ? 'smg' : 'pistol', mag: heavy ? 24 : 15, hp: heavy ? 145 : 110, maxHp: heavy ? 145 : 110, state: 'chase', car: c });
      fighters.push(f); say(f, G.pick(R, COPS), 2);
    }
    G.audio && G.audio.radio && G.audio.radio();
  }
  function manageUnits() {
    const p = P();
    for (const c of units()) {
      if (c.flat) continue; const d = dist(c, p), crew = fighters.filter(f => f.car === c && !f.gone && !f.out);
      if (c.mode === 'pursue') {
        G.traffic.chase(c, p.x, p.z);
        if (d < 30 && !c.deployed) { G.traffic.park(c); deploy(c); }
      } else if (c.mode === 'parked') {
        // officers left behind: get back in and keep chasing
        if (d > 55 && crew.every(f => dist(f, c) < 3 || dist(f, p) > 50)) { for (const f of crew) f.gone = true; c.deployed = false; G.traffic.chase(c, p.x, p.z); c.mode = 'pursue'; }
        else if (!crew.length && c.deployed && d > 20) { c.deployed = false; G.traffic.chase(c, p.x, p.z); c.mode = 'pursue'; }
      }
    }
  }

  /* ---------- going down or getting caught: a slow few seconds, then you are back outside, a bit poorer ---------- */
  function over(kind) {
    if (st.outcome) return; const p = P(), s = G.runnr.st, bad = kind === 'busted', cash = Math.max(0, s.cash), cost = G.mission && G.mission.lost(kind) ? 0 : Math.round(Math.min(cash, bad ? Math.max(75, cash * .2) : Math.max(50, cash * .1)));
    st.outcome = kind; st.outT = 0; st.outCost = cost; st.aimT = 0; G.aim.reset(); G.lick && G.lick.lost(); p.v *= .4; p.charging = false;
    if (bad) { p.v = 0; if (p.mode === 'walk') p.cuffed = true; } else if (p.fall <= 0) { p.fall = p.mode === 'walk' ? 2 : 2.4; p.fallDir = 1; p.fallSpeed = p.v; if (p.mode === 'ride') G.player.off(p.v, .6); if (G.tricks) G.tricks.lose(); }
    G.hud.outcome(kind, cost > 0 ? (bad ? 'Bail' : 'Hospital bill') + ': −$' + cost : 'Nothing on you to take.'); G.audio && G.audio.over && G.audio.over(bad);
  }
  const arrested = () => over('busted'), knockedOut = () => over('wasted');
  /* moves the ending along. called by main with real time */
  function overStep(dt) { st.outT += dt; if (st.outT > 4.1) release(st.outcome === 'busted' ? 'police' : 'hospital', st.outCost); }
  function release(where, cost) {
    if (G.inside && G.inside.on) G.inside.close(); const p = P(), s = G.runnr.st, pl = G.city.places[where], SC = G.player.SC;
    if (cost > 0) { s.cash -= cost; s.log.unshift([G.runnr.clock(), where === 'police' ? 'Bail' : 'Hospital bill', -cost]); }
    G.player.ground(); G.aim.reset(); st.strike = null; st.swing = 0; st.guard = false; st.reload = 0; st.armor = 0; st.vest = null; G.shift && G.shift.cancel(); p.mode = 'walk'; p.cuffed = false; p.x = pl.x; p.z = pl.z + 1.5; p.h = 0; p.v = 0; p.fall = 0; p.inj = where === 'hospital' ? 0 : Math.min(p.inj, 40); p._w = null; p.air = false; p.vy = 0; p.y = G.city.groundY(p.x, p.z); if (G.tricks) G.tricks.reset();
    Object.assign(SC, { x: pl.x + 1.3, z: pl.z + 2.1, h: 0 }); SC.y = G.city.groundY(SC.x, SC.z); if (p.batt < .15) p.batt = .15;
    st.heat = 0; st.wanted = false; st.callT = -1; st.outcome = null; st.camT = 0; G.hud.outcome(null); G.camJump = true;
    releaseUnits(); for (const f of fighters) if (f.kind === 'cop') f.gone = true;
    for (const f of fighters) if (f.kind !== 'cop' && f.state !== 'idle') { f.state = 'return'; }
    G.save();
  }

  /* ---------- weapons ---------- */
  const longOwned = () => guns.find(k => W[k].long && inv.owned[k]);
  function give(k, ammo = 0, quiet = false) {
    const w = W[k];
    if (w.long && !st.testMode) { const old = longOwned(); if (old && old !== k) { inv.owned[old] = false; if (inv.cur === old) inv.cur = k; if (!quiet) toast('No room for two long guns. You left the ' + W[old].name + '.', 'info'); } }
    const had = inv.owned[k]; inv.owned[k] = true;
    if (w.mag) { inv.ammo[k] += ammo; if (!had) { const take = Math.min(w.mag, inv.ammo[k]); inv.mag[k] = take; inv.ammo[k] -= take; } }
    if (!had) { inv.cur = k; st.reload = 0; }
  }
  function cycle() {
    const own = ORDER.filter(k => inv.owned[k]), i = own.indexOf(inv.cur);
    inv.cur = own[(i + 1) % own.length]; st.reload = 0; st.cool = .25;
    G.audio && G.audio.click && G.audio.click();
  }
  function armed() { return inv.cur !== 'fists' && inv.cur !== 'knife'; }
  function startReload() {
    const k = inv.cur, w = W[k]; if (!w.mag || st.reload > 0 || inv.ammo[k] <= 0 || inv.mag[k] >= w.mag) return;
    st.reload = st.reloadN = w.reload * (1 - G.aim.skill() * .03); G.audio && (G.audio.reload || G.audio.click)(st.reload);
  }
  /* ---------- the lock for fists and the knife ----------
     On foot, whoever is fighting you up close is locked by himself: you face him, the camera stays on him, the stick circles him and punches go to him.
     Drag sideways for the next one, tap on somebody to pick him, RUN lets go. When he is down it goes on to the next one. */
  const LOCK = { near: 5, far: 7.5 };
  const lockable = o => !o.out && !o.gone && (o.state === 'hostile' || (o.kind === 'cop' && o.state === 'chase' && st.wanted && st.aimT > 0));
  function setFoe(o, picked) { if (o && o !== st.foe && G.audio && G.audio.lock) G.audio.lock(); st.foe = o || null; st.foeX = 0; st.pickT = picked ? 2.5 : 0; }
  /* the closest of them, with no wall in between. side: the next one to the right (1) or left (-1) of whoever is locked */
  function findFoe(range, side) {
    const p = P(), old = st.foe, from = old && Math.atan2(old.x - p.x, old.z - p.z); let best = null, bs = 1e9;
    for (const f of fighters) {
      if (!lockable(f) || (side && f === old)) continue; const d = dist(f, p); if (d > range || d < .05) continue; let s = d + (f.knock > 0 ? 2 : 0);
      if (side) { const a = G.angDiff(from, Math.atan2(f.x - p.x, f.z - p.z)) * -side; s = a >= 0 ? a : a + Math.PI * 2; }
      if (s < bs && G.city.raycast(p.x, p.z, f.x, f.z, 1.05) === null) { bs = s; best = f; }
    }
    return best;
  }
  function lockStep(dt, ready) {
    const p = P(), f = st.foe; st.pickT = Math.max(0, (st.pickT || 0) - dt);
    if (p.mode !== 'walk' || p.fall > 0 || st.outcome || !W[inv.cur].melee || (G.settings && G.settings.fistlock === 1) || (G.input.run && !st.swing)) { st.foe = null; return; }
    if (f && (!fighters.includes(f) || !lockable(f) || dist(f, p) > LOCK.far)) setFoe(findFoe(LOCK.far));
    else if (!f) { const n = findFoe(LOCK.near); if (n) setFoe(n); }
    else if (f.knock > .25 && !st.swing) { const n = findFoe(3.2); if (n && n !== f && !(n.knock > 0)) setFoe(n); }   // he is on the ground: the ones still standing first
    else if (!st.pickT && !st.swing && dist(f, p) > 2.25) { const n = findFoe(1.8); if (n && n !== f) setFoe(n); }   // somebody else is in your face
    if (st.foe && ready) { p.aiming = true; p.aimH = Math.atan2(st.foe.x - p.x, st.foe.z - p.z); }
  }
  /* a sideways drag while locked: on to the next one. dx in pixels */
  function lookFoe(dx) { st.foeX = (st.foeX || 0) * .97 + dx; if (Math.abs(st.foeX) > 56) { const n = findFoe(LOCK.far, Math.sign(st.foeX)); st.foeX = 0; if (n) setFoe(n, true); } }
  /* a tap on the screen on somebody who is after you */
  function tapFoe(x, y, cam) {
    if (G.settings && G.settings.fistlock === 1) return; let best = null, bd = 64;
    for (const f of fighters) { if (!lockable(f) || dist(f, P()) > LOCK.far) continue; const q = G.R.project(cam, [f.x, (f.y || .16) + 1.1, f.z]); if (!q) continue; const d = Math.hypot(q[0] - x, (q[1] - y) * .6); if (d < bd) { bd = d; best = f; } }
    if (best) setFoe(best, true);
  }
  /* ---------- timing ----------
     slow: time stands still for a blink when something heavy lands, and runs slower for a moment after a perfect block or the last one going down */
  function slow(t, k) { if (st.slowT > 0 && st.slowK < k) return; st.slowT = t; st.slowK = k; }
  function pace(dt) { if (!(st.slowT > 0)) return 1; st.slowT -= dt; return st.slowK; }
  const cue = (text, kind) => { st.cue = { n: (st.cue ? st.cue.n : 0) + 1, text, kind }; };
  /* how much of what they throw at you counts: Settings, Fights */
  const HURT = [1, .62, 1.4], rough = () => HURT[G.settings && G.settings.fights || 0] || 1;
  /* DODGE: a quick step to where the stick points, or straight back. Nothing touches you while you are in it. True if the button was used for that */
  function dodge(inp) {
    const p = P(); if (!st.foe || p.mode !== 'walk' || p.flight || p.fall > 0 || st.outcome) return false; if (st.dodgeC > 0) return true;
    const mx = inp.mx || 0, my = inp.my || 0, m = Math.hypot(mx, my), yaw = G.camYaw != null ? G.camYaw : p.h, to = Math.atan2(st.foe.x - p.x, st.foe.z - p.z); let dx = -Math.sin(to), dz = -Math.cos(to);
    if (m > .3) { dx = (Math.sin(yaw) * my - Math.cos(yaw) * mx) / m; dz = (Math.cos(yaw) * my + Math.sin(yaw) * mx) / m; }
    st.dodge = { dx, dz, t: .24 }; st.dodgeT = .36; st.dodgeC = .62; st.strike = null; st.swing = 0; st.guard = false; G.audio && G.audio.swing && G.audio.swing(); return true;
  }
  function dodgeStep(dt) {
    st.dodgeT = Math.max(0, (st.dodgeT || 0) - dt); st.dodgeC = Math.max(0, (st.dodgeC || 0) - dt); st.counterT = Math.max(0, (st.counterT || 0) - dt); const q = st.dodge, p = P(); if (!q) return; if (p.mode !== 'walk' || p.fall > 0) { st.dodge = null; return; }
    const v = 7.6 * Math.min(1, q.t / .12 + .3), x = p.x + q.dx * v * dt, z = p.z + q.dz * v * dt; if (!blocked(x, z)) { p.x = x; p.z = z; } if ((q.t -= dt) <= 0) st.dodge = null;
  }
  /* you slipped or caught a punch at the last moment: he is open, and the next one you throw is a counter */
  function opening(f, text) { f.stagger = Math.max(f.stagger, 1.0); f.hurt = 1; f.swing = f.wind = 0; f.hitAt = 0; if (f.brawl) { f.brawl.st = 'out'; f.brawl.t = 1.6; } st.counterT = 1.25; st.counterO = f; setFoe(f, true); slow(.30, .35); cue(text, 'good'); G.audio && G.audio.parry && G.audio.parry(); }
  /* catching your breath: nobody has hit you for a while, so you get back to a bit over half */
  function breathe(dt) { const p = P(); if (p.inj > (st.injWas || 0) + .02) st.calmT = 0; else st.calmT = (st.calmT || 0) + dt; if (st.calmT > 4.5 && p.inj > 42 && !st.outcome && p.fall <= 0) p.inj = Math.max(42, p.inj - 7 * dt); st.injWas = p.inj; }
  /* people do not stand in cars or in each other */
  function apart(dt) {
    { const p = P(), still = p.mode === 'walk' && Math.abs(p.v) < 1 && (p.low || 0) < .4 && !(st.dodgeT > 0); st.openT = still ? Math.min(6, (st.openT || 0) + dt) : Math.max(0, (st.openT || 0) - dt * 3); }   // standing still in the open: they get their aim in
    const p = P(), L = fighters.filter(f => !f.out && !f.gone && f.state !== 'idle' && !(f.knock > 0) && Math.abs(f.x - p.x) < 34 && Math.abs(f.z - p.z) < 34);
    for (let i = 0; i < L.length; i++) {
      const f = L[i]; for (let j = i + 1; j < L.length; j++) { const o = L[j], x = o.x - f.x, z = o.z - f.z, d = Math.hypot(x, z); if (d >= .72 || d < 1e-3) continue; const k = (.72 - d) / d * Math.min(.5, dt * 7); if (!blocked(o.x + x * k, o.z + z * k)) { o.x += x * k; o.z += z * k; } if (!blocked(f.x - x * k, f.z - z * k)) { f.x -= x * k; f.z -= z * k; } }
      if (f.x > -1500) for (const c of G.traffic.cars) { const X = f.x - c.x, Z = f.z - c.z; if (X * X + Z * Z > 14) continue; const s = Math.sin(c.h), k = Math.cos(c.h), l = X * k - Z * s, a = X * s + Z * k, ow = c.W / 2 + .28 - Math.abs(l), ol = c.L / 2 + .28 - Math.abs(a); if (ow <= 0 || ol <= 0) continue; const e = Math.min(1, dt * 10); if (ow < ol) { const q = (l < 0 ? -1 : 1) * ow * e; f.x += k * q; f.z -= s * q; } else { const q = (a < 0 ? -1 : 1) * ol * e; f.x += s * q; f.z += k * q; } }
    }
  }
  /* fists and knife: who you would hit, the nearest person close to where the camera looks */
  function pickTarget() {
    if (st.foe) return st.foe;
    const p = P(), range = 3, yaw = G.camYaw != null ? G.camYaw : p.h;
    let best = null, bs = 1e9;
    const consider = (o, hostile) => {
      const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz); if (d > range || d < .3) return;
      const ang = Math.abs(G.angDiff(yaw, Math.atan2(dx, dz))), face = Math.abs(G.angDiff(p.h, Math.atan2(dx, dz)));
      const a = Math.min(ang, face + .15); if (a > 1.0) return;
      const sc = a * 2 + d * .03 - (hostile ? .6 : 0);
      if (sc < bs) { bs = sc; best = o; }
    };
    for (const f of fighters) if (!f.out && !f.gone) consider(f, f.state === 'hostile' || f.kind === 'cop');
    for (const q of G.peds.list) if (q.active && q.state !== 'out') consider(q, false);
    return best;
  }
  const BAR = { sniper: 1.10, rpg: .92, pistol: .16, revolver: .20, smg: .22, ar: .50, scout: .80, shotgun: .69 };
  /* end of the barrel of the gun they are holding */
  function muzzle(o, h) { const a = o._a, k = o === P() ? inv.cur : o.weapon; if (a && a.wm && a.aim > .7 && BAR[k]) { const p = G.M4.xf(a.wm, [0, .05, BAR[k]]); if (Math.hypot(p[0] - o.x, p[2] - o.z) < 1.6) return [p[0], p[1], p[2]]; } return [o.x + Math.sin(h) * .55 - Math.cos(h) * .18, (o.y || .16) + 1.4 - .55 * (o.low || 0), o.z + Math.cos(h) * .55 + Math.sin(h) * .18]; }
  function tracer(a, b, col = [1, .85, .5]) { fx.push({ k: 'tracer', a, b, t: .06, col }); }
  function flash(pos, h) { if (G.fx) G.fx.smoke(pos, 2, .7); fx.push({ k: 'flash', pos, h, t: .05 }); flashes.push({ pos, t: .06 }); }
  function spark(pos) { fx.push({ k: 'spark', pos, t: .12 }); if (G.fx) G.fx.hit(pos); }
  /* damage someone: a fighter or a walker. Where it lands decides how they take it. Returns true if they went down. */
  function damage(o, dmg, from, part = 'body', how) {
    { const a = Math.atan2(o.x - from.x, o.z - from.z) + (how ? how.side : (R() - .5) * .5); jolt(o, a, how ? how.k : G.clamp(dmg / 42, .45, 1.6), part); if (o.kind) { const q = how ? how.k * 1.5 : Math.min(1.5, dmg / 45); o.px = (o.px || 0) + Math.sin(a) * q; o.pz = (o.pz || 0) + Math.cos(a) * q; } }
    o.prone = Math.cos(o.h - Math.atan2(o.x - from.x, o.z - from.z)) > 0;   // shot from behind they fall on their face, from the front on their back
    if (o.out !== undefined) {   // fighter
      if (o.out) return false; if (o.boss) dmg *= part === 'head' ? .8 : .5;   // plates under the coat. The head is the way through
      o.hp -= dmg; if (part === 'legs') o.limp = 6;
      if (st.now > o.tough) { o.stagger = part === 'head' ? .5 : part === 'legs' ? .42 : .25; o.hurt = part === 'head' ? 1 : part === 'legs' ? 3 : 2; o.tough = st.now + o.stagger + .75; }   // no pinning somebody down with one long burst
      if (o.hp <= 0) { o.out = true; o.down = 0; o.outT = 0; o.low = 0; dropWeapon(o); return true; }
      if (o.kind === 'crew' || o.kind === 'plug') { if (!(o.fair && how)) provoke(o, 'hit'); if (o.kind === 'crew' && !o.story && o.hp < 38 && o.state === 'hostile' && R() < .3) { o.state = 'flee'; o.t = 0; o.tac = null; } }
      return false;
    }
    return G.peds.hurt(o, dmg, from.x, from.z);
  }
  function dropWeapon(f) {
    rearm(f);
    if (!f.weapon || f.kind === 'cop' && R() < .5) return;
    const w = W[f.weapon];
    drops.push({ x: f.x + (R() - .5), z: f.z + (R() - .5), weapon: f.weapon, ammo: w.mag ? Math.floor(w.mag * (.5 + R() * .8)) : 0, r: R() * 6.28, t: 0 });
  }
  function onDown(o, by, fair) {
    const isCop = o.kind === 'cop', isPed = o.out === undefined;
    st.killed++;
    crime(isCop ? 'cop' : 'down', isCop ? 60 : fair ? 10 : 35, o.x, o.z, { loud: true, victim: o });
    if (isCop && !st.calm) { st.heat = Math.max(st.heat, 85); st.wanted = true; dispatch(); }
    if (isPed && by === 'player') G.peds.panic(o.x, o.z, 25);
  }
  function provoke(f, why) {
    if (f.kind === 'cop') return;
    for (const o of fighters) {
      if (o.out || o.gone || o.team !== f.team || dist(o, f) > 35) continue;
      if (o.state === 'hostile') { rearm(o); continue; }
      o.state = o.weapon || R() < .5 ? 'hostile' : 'flee'; o.t = 0; o.calm = 0; o.tac = null; o.cool = Math.max(o.cool, .5 + R() * .5);
    }
    say(f, why === 'aimed' ? 'You pointing that at me?!' : G.pick(R, ANGRY), 2);
  }
  /* ---------- running into people with the scooter. An accident is not an attack: it depends on how hard and on what you do next ---------- */
  const SOFT = 4.5, SCENE = 18;   // m/s (10 mph) under which it is a bump. How far you get before you have left
  const hard = [], crewHit = {};
  /* true if they go down. Under 10 mph they stumble and tell you about it, and you stay up */
  function ranInto(o) {
    const p = P(), v = Math.abs(p.v), ped = o.out === undefined, foe = !ped && (o.state === 'hostile' || o.story); o.bumpT = st.now + 1.2;
    jolt(o, p.h + (R() - .5) * .5, Math.min(3, v * .32), 'body');
    if (v < SOFT) {
      p.v *= .3; p.shake = Math.max(p.shake, .3); G.audio && G.audio.thud && G.audio.thud(.35); if (ped) return false;
      o.stagger = Math.max(o.stagger, .5); o.px = (o.px || 0) + Math.sin(p.h) * 1.6; o.pz = (o.pz || 0) + Math.cos(p.h) * 1.6;
      if (foe || o.kind === 'cop') return false;
      o.nudge = st.now - (o.nudgeT || -99) < 20 ? o.nudge + 1 : 1; o.nudgeT = st.now;
      if (o.nudge > 2) { o.nudge = 0; squareUp(o); } else say(o, 'Keep it moving.'); return false;
    }
    o.prone = Math.cos(o.h - p.h) > 0; G.player.crash(v * .7, 'ped');
    if (!ped) {
      if (o.kind === 'cop') { o.stagger = 2; if (!st.calm) { st.heat = Math.min(100, st.heat + 15); st.wanted = true; } return true; }
      if (foe) { o.stagger = 2; provoke(o, 'hit'); crime('assault', 8, o.x, o.z, { victim: o }); return true; }
      o.knock = 2; const again = st.now - (crewHit[o.team] ?? -99) < 40; crewHit[o.team] = st.now; if (again) provoke(o, 'hit'); else squareUp(o); return true;   // the first time is between you and him. Twice is no accident
    }
    while (hard.length && st.now - hard[0] > 90) hard.shift(); hard.push(st.now);
    if (st.calm) return true;
    if (hard.length > 1) { st.bump = null; leftThem(o.x, o.z); } else { st.bump = { x: o.x, z: o.z, t: 0 }; toast('Stay a moment. Leave now and it is a hit and run.', 'info'); }
    return true;
  }
  /* whoever saw it remembers you until the call is made, and the police look for you a while */
  function leftThem(x, z) { if (!crime('hitrun', 24, x, z)) return false; st.seenT = Math.min(st.seenT, -6); st.firm = true; return true; }
  /* you knocked somebody over: wait until they are up and it is forgotten, ride off and whoever saw it calls it in */
  function atScene(dt) {
    const b = st.bump, p = P(); if (!b) return; if (st.outcome || st.calm) { st.bump = null; return; } b.t += dt; if (p.fall > 0) return;
    const d = Math.hypot(p.x - b.x, p.z - b.z);
    if (d > SCENE) { st.bump = null; if (leftThem(b.x, b.z)) toast('You left. That is a hit and run.', 'bad'); }
    else if (b.t > 5 && Math.abs(p.v) < 2) { st.bump = null; toast('They are alright. You are good to go.', 'good'); }
  }
  /* somebody wants to settle it with his fists. The gun stays put away unless you bring a weapon into it */
  function squareUp(f) { if (f.state === 'hostile') return; f.fair = true; f.fairT = 0; f.stash = f.weapon; f.weapon = null; f.brawl = null; f.state = 'hostile'; f.t = 0; f.calm = 0; f.tac = null; f.cool = Math.max(f.cool, .6); f.say = 0; say(f, 'Run up then!', 2); }
  function rearm(f) { if (!f.fair) return; f.fair = false; f.weapon = f.stash || null; f.stash = null; f.brawl = null; f.tac = null; }
  /* a walker you ran over who will not let it go. He leaves the crowd and fights you */
  function hothead(q) { if (st.calm || st.outcome || dist(q, P()) > 14) return false; const f = spawn({ team: 'walker' + st.now, x: q.x, z: q.z, h: q.h, look: q.look, hp: 60, bye: true }); squareUp(f); return true; }

  // Resolve contact during extension, after the wind-up. A moving target can evade it.
  function contact(p,attack){
    const {k,n,h}=attack, F=FIST[attack.m], kick=attack.m==='kick';
    let hit=null, nearest=W[k].range+(kick?.25:0);
    function consider(o){
      const d=dist(o,p);
      if(d>=nearest || Math.abs(G.angDiff(h,Math.atan2(o.x-p.x,o.z-p.z)))>.85) return;
      if(G.city.raycast(p.x,p.z,o.x,o.z,1.05)!==null) return;
      nearest=d; hit=o;
    }
    if(st.foe && attack.o===st.foe && !st.foe.out) consider(st.foe);   // locked: it goes to him, not to whoever is a little closer
    if(!hit) for(const f of fighters) if(!f.out && !f.gone) consider(f);
    if(!hit) for(const q of G.peds.list) if(q.active && q.state!=='out') consider(q);
    if(!hit)return;
    if(F && hit.kind && hit.blk>st.now && !attack.back) { hit.blk=0; hit.read=0; hit.stagger=0; hit.hitAt=0; hit.swing=0; hit.mv='cross'; if(hit.brawl){ hit.brawl.st='in'; hit.brawl.n=1+Math.floor(R()*2); hit.brawl.c=1; } windUp(hit,.24); st.cool=Math.max(st.cool,.34); jolt(hit,h,F.k*.4,'body'); hit.px=(hit.px||0)+Math.sin(h)*.8; hit.pz=(hit.pz||0)+Math.cos(h)*.8; G.audio && G.audio.thud(.2); return; }   // it lands on their arms
    const fair=!!(F && hit.fair);   // he came at you, and nobody pulled anything
    const back=attack.back && hit===attack.o, down=damage(hit,(F?F.dmg:W[k].dmg+(n===1?3:0))*(back?2.3:1),p,F?F.z:'body',F);
    if(back && !down && hit.kind) { hit.knock=1.5; hit.prone=false; } if(back) cue('COUNTER','good');
    { const last=down && !fighters.some(f=>!f.out && !f.gone && f.state==='hostile' && dist(f,p)<30); if(last && hit.kind) slow(.55,.3); else slow(back?.11:kick||down?.075:F&&F.k<1?.028:.045,.08); }
    if(down && hit.kind) p.inj=Math.max(Math.min(p.inj,20),p.inj-6);   // that felt good
    if(F && !down && hit.kind) { if(st.now-(hit.readT||-9)>1.6) hit.read=0; hit.read=back?0:(hit.read||0)+1; hit.readT=st.now; hit.stagger=back?.9:kick?.62:hit.read>3?.10:F.k>1?.34:.22; if((kick||F.k>1.1) && hit.hp<62 && R()<.45){ hit.knock=1.5; hit.prone=false; } }
    if(G.marks){ if(F){ if(F.z==='head' && R()<.6) G.marks.blood([hit.x-Math.sin(h)*.1,(hit.y||.16)+1.55,hit.z-Math.cos(h)*.1],[Math.sin(h+F.side),.35,Math.cos(h+F.side)],.30,hit,'face'); } else G.marks.blood([hit.x-Math.sin(h)*.12,(hit.y||.16)+1.18+R()*.2,hit.z-Math.cos(h)*.12],[Math.sin(h),.2,Math.cos(h)],.7,hit,'body'); }
    st.hitUntil=st.now+.15;
    p.shake=Math.max(p.shake,back?.75:kick?.5:F?.12+F.k*.14:.2);
    G.audio && (G.audio.punch ? G.audio.punch(back?1.5:F?F.k:.8,F?F.z:'body') : G.audio.thud(kick?.74:.46));
    if(hit.out===undefined && !down) G.peds.panic(hit.x,hit.z,8);
    if(!fair) crime('assault',k==='knife'?18:9,p.x,p.z,{victim:hit});
    if(down){ if(!F && G.marks) G.marks.down(hit); onDown(hit,'player',fair); }
  }
  function fire() {
    const p = P(), k = inv.cur, w = W[k];
    if (p.fall > 0 || p.flight || st.guard || st.dodge || st.outcome || (p.mode === 'ride' && !oneHand())) return;
    if (!w.melee) { pull(p, k, w); return; }
    if (st.cool > 0) return;
    const tgt = st.target, aimH = tgt ? Math.atan2(tgt.x - p.x, tgt.z - p.z) : G.camYaw != null ? G.camYaw : p.h;
    p.aiming = true; p.aimH = aimH; st.aimT = 1.2;
    const n=st.now<st.chainUntil && st.lastMelee===k ? (st.combo+1)%(k==='knife'?2:CHAIN.length) : 0;
    const back=st.counterT>0 && tgt && tgt===st.counterO && !tgt.out; if(back) st.counterT=0;
    const m=k==='fists' ? st.move=back?G.pick(R,['upper','over']):G.pick(R,CHAIN[n]) : null, F=FIST[m];
    st.lastMelee=k; st.combo=n; st.chainUntil=st.now+.89;
    st.swing=st.duration=F?F.d:.46;
    st.cool=F?F.d*.92:1/w.rate; st.chainUntil=Math.max(st.chainUntil,st.now+st.duration+.45);
    st.strike={k,n,m,back,h:aimH,o:tgt,at:st.now+st.duration*(F?LAND:.42)};
    G.audio && G.audio.swing();
  }
  /* guns you can use with the other hand on the bars */
  const oneHand = () => { const w = W[inv.cur]; return !!w.mag && !w.long; };
  /* a police car takes a beating, then its engine quits and whoever is inside gets out */
  function hitCar(c, dmg) {
    if (c.onHit) { c.onHit(dmg, 'player'); return false; }
    if (c.flat || c.gone) return false; if (c.hp == null) c.hp = c.maxHp = 210; c.hp -= dmg; c.hold = Math.max(c.hold, .12); crime('shots', 8, P().x, P().z, { loud: true }); if (c.hp > 0) return false;
    c.flat = true; G.traffic.park(c); if (!c.deployed) deploy(c); st.heat = Math.max(st.heat, 62); toast('Police car is done.', 'good'); G.audio && G.audio.crash && G.audio.crash(.6); return true;
  }
  /* wrecks are towed once you are far away, and the car is back on patrol somewhere else */
  function tow() { const p = P(); for (const c of G.traffic.cars) if (c.flat && dist(c, p) > 125) { for (const f of fighters) if (f.car === c) f.gone = true; Object.assign(c, { flat: false, unit: false, deployed: false, hp: null }); G.traffic.respawn(c, 150, 280); G.traffic.release(c); } }
  /* the trigger. A press while the gun is still coming up, or between two shots, is kept and goes off as soon as it can */
  function pull(p, k, w) {
    const A = G.aim.A; if (!A.on && !G.aim.hip()) { A.pend = false; return; }   // gun down: from the hip
    if (st.reload > 0) { A.pend = false; return; }
    if (A.on && (A.tuck || A.pop > 0)) { A.pop = .6; if (A.low > .1) { if (G.input.tapFire) A.pend = true; return; } }   // behind cover: up, shoot, and back down
    if ((A.on ? A.up : A.hu) < .9 || st.cool > 0 || (A.auto && A.lock && A.lockT < .34 && A.who !== A.lock)) { if (G.input.tapFire) A.pend = true; return; }
    A.pend = false;
    if (inv.mag[k] <= 0) { if (inv.ammo[k] > 0) startReload(); else if (st.now > st.dryT) { st.dryT = st.now + .4; G.audio && (G.audio.dry || G.audio.click)(); if (G.input.tapFire) toast('Out of ammo.', 'bad'); } return; }
    if (w.thrown) { if (st.throwT > 0) return; st.throwT = THROW; st.cool = 1 / w.rate; G.audio && G.audio.swing(); return; }   // the arm has to come around first (see letGo)
    inv.mag[k]--; st.cool = 1 / w.rate; st.lastShot = st.now; if (w.rocket) { launch(p, k, w); return; }
    const m = muzzle(p, p.aimH), hits = G.aim.shoot(w), who = new Map(); let downed = false;
    flash(m, p.aimH); flashes.push({ pos: m, t: .06 }); G.audio && G.audio.gun && G.audio.gun(k, 0); if (G.fx && G.fx.shell && k !== 'revolver') G.fx.shell([p.x + (m[0] - p.x) * .55, m[1] + .02, p.z + (m[2] - p.z) * .55], p.aimH);
    p.shake = Math.max(p.shake, k === 'sniper' ? .9 : k === 'shotgun' || k === 'scout' || k === 'revolver' ? .6 : .25);
    for (const h of hits) {
      tracer(m, h.p); if (!h.who || h.who.pts) impact(h, h.who ? 0 : w.dmg * (w.heavy ? .62 : 1), 'player'); if (!h.who) continue;
      const far = h.dist / w.range, e = who.get(h.who) || who.set(h.who, { dmg: 0, part: 'legs' }).get(h.who); if (!h.who.pts) { if (G.fx && G.fx.puff) G.fx.puff(h.p); if (G.marks) G.marks.blood(h.p, h.d, w.pellets > 1 ? .38 : G.clamp(w.dmg / 34, .5, 1.35), h.who, h.part); }
      e.dmg += w.dmg * PART[h.part] * (w.pellets > 1 ? Math.max(.25, 1 - far) : far < .55 ? 1 : G.lerp(1, .5, Math.min(1, (far - .55) / .45))); if (h.part === 'head' || (h.part === 'body' && e.part === 'legs')) e.part = h.part;
    }
    if (w.heavy && hits[0].who && !hits[0].who.pts) { const h = hits[0], q = G.aim.trace(h.p.map((v, i) => v + h.d[i] * .5), h.d, 60, h.who); if (q.who && !who.has(q.who)) who.set(q.who, { dmg: w.dmg * .7 * PART[q.part], part: q.part }); tracer(h.p, q.p); }   // goes through, and into whoever is behind
    for (const [o, e] of who) {
      if (o.pts) { const down = hitCar(o, e.dmg); st.mark = { n: ++st.markN, kind: down ? 'down' : 'hit', head: false }; G.audio && G.audio.mark && G.audio.mark(down ? 2 : 0); if (G.tricks && G.tricks.gain) G.tricks.gain('aim', down ? 14 : 1.5); continue; }
      const down = damage(o, e.dmg, p, e.part), head = e.part === 'head'; downed = downed || down;
      st.hitUntil = st.now + .14; st.mark = { n: ++st.markN, kind: down ? 'down' : head ? 'head' : 'hit', head }; G.audio && G.audio.mark && G.audio.mark(down ? 2 : head ? 1 : 0);
      if (o.kind && G.tricks && G.tricks.gain) G.tricks.gain('aim', (head ? 7 : 3) + (down ? 8 : 0));
      if (down) { if (G.marks) G.marks.down(o, e.dmg > 80 ? 1.2 : 1); onDown(o, 'player'); }
    }
    G.peds.panic(p.x, p.z, 45);
    for (const c of G.traffic.cars) if (!c.police && dist(c, p) < 30) c.flee = 8;
    for (const f of fighters) if (f.kind === 'crew' && !f.out && dist(f, p) < 22 && f.state === 'idle') provoke(f, 'shots');
    crime('shots', downed ? 0 : 12, p.x, p.z, { loud: true });
  }
  const THROW = .42;
  function launch(p, k, w) {
    const m = muzzle(p, p.aimH), h = G.aim.shoot(w)[0], v = [h.p[0] - m[0], h.p[1] - m[1], h.p[2] - m[2]], l = Math.hypot(...v), A = G.aim.A, near = l < 1.2, y = A.yaw, c = Math.cos(A.pitch), d = near ? [Math.sin(y) * c, Math.sin(A.pitch), Math.cos(y) * c] : v.map(q => q / l);
    flash(m, p.aimH); flashes.push({ pos: m, t: .10 }); p.shake = Math.max(p.shake, .8); G.boom.rocket(near ? [p.x, p.y + 1.45, p.z] : m, d, 'player', A.lock); G.peds.panic(p.x, p.z, 45); for (const f of fighters) if (f.kind === 'crew' && !f.out && dist(f, p) < 22 && f.state === 'idle') provoke(f, 'shots'); crime('shots', 14, p.x, p.z, { loud: true });
  }
  /* where the grenade leaves the hand, and how hard: right onto whoever is locked (a little ahead of them if they are moving), or where the crosshair is */
  function throwLine() {
    const p = P(), A = G.aim.A, a = p.mode === 'ride' ? p.h : A.yaw, o = [p.x - Math.cos(a) * .24 + Math.sin(a) * .3, p.y + (p.lift || 0) + 1.62 - .4 * (p.low || 0), p.z + Math.sin(a) * .24 + Math.cos(a) * .3], L = A.lock; let t = A.point;
    if (L) { const v = L.pts ? L.v : 0, q = Math.min(1.5, dist(L, p) / 15.5) * v * .9; t = [L.x + Math.sin(L.h) * q, L.y != null ? L.y + .1 : .2, L.z + Math.cos(L.h) * q]; } else if (A.far > 26) { const c = Math.max(.35, Math.cos(A.pitch)), r = 15 + 14 * G.clamp(A.pitch + .25, 0, .8); t = [o[0] + Math.sin(A.yaw) * r * c, p.y, o[2] + Math.cos(A.yaw) * r * c]; }
    return { o, v: G.boom.arc(o, t) };
  }
  function letGo() { const p = P(), q = throwLine(); if (p.mode === 'ride') { q.v[0] += Math.sin(p.h) * p.v * .15; q.v[2] += Math.cos(p.h) * p.v * .15; } inv.mag.grenade--; st.lastShot = st.now; G.boom.lob(q.o, q.v, 'player'); G.audio && G.audio.pin && G.audio.pin(); }
  /* a bullet that hit something other than a person */
  function impact(h, dmg = 0, by = null) {
    if (!h.k) return; if (dmg && h.ref) G.boom.hit(h.ref, dmg, by); const c = h.k === 'car' && h.ref; if (h.k === 'water') { if (G.fx && G.fx.splash) G.fx.splash(h.p[0], h.p[1], h.p[2], .5); G.audio && G.audio.splash && G.audio.splash(dist(P(), { x: h.p[0], z: h.p[2] }), .5); return; } if (h.k === 'ground') { if (G.fx && G.fx.dust) G.fx.dust(h.p[0], h.p[1], h.p[2], 3, .8); return; }
    spark(h.p); if (G.fx && G.fx.puff) G.fx.puff(h.p, 1); if (G.marks && h.k !== "car" && h.n) G.marks.hole(h.p, h.n); if (c && c.pts) c.flee = 10;   // drivers floor it
    if (h.k === 'car' && G.audio && G.audio.clank && st.now > (st.clankT || 0)) { st.clankT = st.now + .1; G.audio.clank(); }
  }

  /* ---------- NPC fighting ---------- */
  function blocked(x, z) { for (const b of G.city.query(x, z, 1)) if (b.h > .5 && x > b.x0 - .3 && x < b.x1 + .3 && z > b.z0 - .3 && z < b.z1 + .3) return true; return false; }
  function move(f, dx, dz, spd, dt) {
    const l = Math.hypot(dx, dz); if (l < 1e-4) { f.v = 0; return; } if (f.mt == null || st.now - f.mt > .12) f.vs = 0; f.mt = st.now; f.vs = f.vs + G.clamp(spd - f.vs, -12 * dt, 7.5 * dt); spd = Math.max(f.vs, Math.min(spd, .5));
    let nx = f.x + dx / l * spd * dt, nz = f.z + dz / l * spd * dt;
    if (blocked(nx, nz)) { if (!blocked(nx, f.z)) nz = f.z; else if (!blocked(f.x, nz)) nx = f.x; else { nx = f.x + dz / l * spd * dt; nz = f.z - dx / l * spd * dt; if (blocked(nx, nz)) { nx = f.x; nz = f.z; } } }
    f.x = nx; f.z = nz; f.v = spd; f.phase += spd * dt * 3.2;
    f.y += (G.city.groundY(f.x, f.z) - f.y) * Math.min(1, dt * 10);
  }
  /* walk or run to a place, around whatever is in the way. True once they are there */
  function travel(f, x, z, v, dt) {
    const dx = x - f.x, dz = z - f.z, l = Math.hypot(dx, dz); if (l < .18) { f.way = null; return true; } if (f.limp > 0) v *= .5; f.moving = true;
    if (!f.way || Math.hypot(f.way.x - x, f.way.z - z) > 1.6 || (f.way.t -= dt) <= 0) { if (G.nav.direct(f.x, f.z, x, z)) f.way = { x, z, t: .5 + R() * .3, p: [[x, z]] }; else { const p = G.nav.find(f.x, f.z, x, z); if (p) f.way = { x, z, t: 1.3 + R() * .6, p }; else if (!f.way) f.way = { x, z, t: .1, p: [[x, z]] }; } }
    const p = f.way.p; while (p.length > 1 && Math.hypot(p[0][0] - f.x, p[0][1] - f.z) < .4) p.shift(); const q = p[0] || [x, z], ax = q[0] - f.x, az = q[1] - f.z, m = Math.hypot(ax, az); f.goX = ax; f.goZ = az; if (m < .02) return p.length < 2; move(f, ax, az, Math.min(v, m / dt), dt); return false;
  }
  const SHOT = .50;   // how good they are
  function npcShoot(f, d) {
    const p = P(), w = W[f.weapon];
    if (f.mag <= 0) { reload(f); return; }
    f.mag--; f.cool = (1 / w.rate) * (f.weapon === 'ar' || f.weapon === 'smg' ? 1.7 : f.weapon === 'shotgun' ? 1.5 : 2.1) * (f.kind === 'cop' ? .9 : 1) + R() * .22;
    const h = Math.atan2(p.x - f.x, p.z - f.z), m = muzzle(f, h), low = p.low || 0;
    f.shotT = st.now; flash(m, h); G.audio && G.audio.gun && G.audio.gun(f.weapon, d);
    let chance = w.acc * SHOT * (1 + .75 * G.smooth(1.2, 4.5, st.openT || 0)) * (1 - Math.min(1, d / w.range) * .7) * (f.kind === 'cop' ? 1.1 : 1) * (1 - .3 * low);
    if (p.mode === 'ride' && Math.abs(p.v) > 5) chance *= .45; else if (Math.abs(p.v) > 3) chance *= .6; else if (Math.abs(p.v) > 1.2) chance *= .85; if (st.dodgeT > 0) chance *= .25;
    for (let i = 0; i < w.pellets; i++) {
      const hit = R() < chance, off = hit ? (R() - .5) * .3 : (R() < .5 ? -1 : 1) * (.45 + R() * .9), at = [p.x + Math.cos(h) * off, p.y + G.lerp(1.15, .62, low) + (R() - .5) * (hit ? .4 : .9), p.z - Math.sin(h) * off];
      const v = [at[0] - m[0], at[1] - m[1], at[2] - m[2]], l = Math.hypot(...v) || 1, u = v.map(q => q / l), L = hit ? l : l + 14, b = G.aim.world(m, u, L - (hit ? .25 : 0));
      if (b) { const q = u.map((c, k) => m[k] + c * b.t); tracer(m, q, [1, .7, .4]); impact({ k: b.k, ref: b.ref, p: q, n: b.n, d: u }, w.dmg * .4); if (!i && dist(p, { x: q[0], z: q[2] }) < 4 && G.audio && G.audio.zip) G.audio.zip(); continue; }   // your cover took it
      tracer(m, u.map((c, k) => m[k] + c * Math.max(1, l - 1.6)), [1, .7, .4]); if (!hit) { if (!i && G.audio && G.audio.zip) G.audio.zip(); continue; }
      const dmg = w.dmg * .5 * rough() * (f.weapon === 'shotgun' ? Math.max(.3, 1 - d / w.range) : 1), through = soak(dmg); p.inj = Math.min(100, p.inj + through); st.hurtFlash = .4; st.hurtA = h + Math.PI; st.hurtT = 1.1; p.shake = Math.max(p.shake, .35); G.audio && G.audio.thud(.25); jolt(p, h, .6, 'body'); if (G.marks) G.marks.blood([at[0] - u[0] * .1, at[1], at[2] - u[2] * .1], u, .6, p, 'body');
    }
    G.peds.panic(f.x, f.z, 40);
    for (const c of G.traffic.cars) if (!c.police && dist(c, f) < 25) c.flee = 8;
  }
  function reload(f) { const w = W[f.weapon]; if (f.relT > 0) return; f.relT = w.reload * 1.3; f.cool = Math.max(f.cool, f.relT); f.mag = w.mag; }

  /* ---------- shooting back: get behind something, lean out, fire a few rounds, duck again ---------- */
  const NOCOVER = { pole: 1, handrail: 1, charger: 1, ramp: 1, deck: 1 };
  const chest = p => [p.x, p.y + G.lerp(1.28, .72, p.low || 0), p.z];
  /* a spot near them that stops your bullets while they duck, and that they can shoot from */
  function cover(f) {
    const p = P(), IN = f.x < -1500, eye = [p.x, p.y + 1.45, p.z], w = W[f.weapon], want = IN ? 4.5 : f.weapon === 'shotgun' ? 8 : 14, clear = G.aim.clear, list = [...G.city.query(f.x, f.z, 14), ...G.extraSolids()]; let best = null, bs = 17;
    for (const c of G.traffic.cars) if (c.mode === 'parked' && dist(c, f) < 14) { const side = Math.abs(Math.sin(c.h)) > .7, a = side ? c.L / 2 : c.W / 2, b = side ? c.W / 2 : c.L / 2; list.push({ x0: c.x - a, x1: c.x + a, z0: c.z - b, z1: c.z + b, h: 1.5, k: 'car' }); }
    for (const b of list) {
      const h = b.k === 'car' ? G.city.GLASS : b.h; if (h < .85 || NOCOVER[b.k]) continue; const low = h < 1.5, thin = b.x1 - b.x0 < .7 && b.z1 - b.z0 < .7, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, S = [], q = .58;
      const line = (x, z, X, Z) => { S.push([x, z, X, Z]); };   // where to duck, where to shoot from
      for (const g of [-1, 1]) {
        const x = g < 0 ? b.x0 - q : b.x1 + q, z = g < 0 ? b.z0 - q : b.z1 + q;
        if (g < 0 ? p.x > b.x1 : p.x < b.x0) { if (low) { const t = G.clamp(f.z, Math.min(b.z0 + .5, cz), Math.max(b.z1 - .5, cz)); line(x, t, x, t); if (Math.abs(t - cz) > .6) line(x, cz, x, cz); } else { line(x, b.z0 + .3, x, b.z0 - .5); line(x, b.z1 - .3, x, b.z1 + .5); } }
        if (g < 0 ? p.z > b.z1 : p.z < b.z0) { if (low) { const t = G.clamp(f.x, Math.min(b.x0 + .5, cx), Math.max(b.x1 - .5, cx)); line(t, z, t, z); if (Math.abs(t - cx) > .6) line(cx, z, cx, z); } else { line(b.x0 + .3, z, b.x0 - .5, z); line(b.x1 - .3, z, b.x1 + .5, z); } }
      }
      for (const [x, z, X, Z] of S) {
        const df = Math.hypot(x - f.x, z - f.z), dp = Math.hypot(x - p.x, z - p.z); if (df > 14 || dp < (IN ? 2.4 : 4.5) || dp > w.range * .85) continue;
        let sc = df + Math.abs(dp - want) * .45 + (low ? 0 : thin ? 4 : 1.5); for (const o of fighters) if (o !== f && !o.out && o.tac && o.tac.c && Math.hypot(o.tac.c.x - x, o.tac.c.z - z) < 1.3) sc += 9;
        if (sc >= bs || !G.nav.at(x, z) || (!low && !G.nav.at(X, Z)) || clear(eye, [x, .16 + (low ? .75 : 1.3), z], 0) || !clear([X, 1.55, Z], chest(p))) continue; bs = sc; best = { x, z, X, Z, low };
      }
    }
    return best;
  }
  function gunfight(f, dt, d, toP) {
    const p = P(), w = W[f.weapon], T = f.tac || (f.tac = { m: '', t: 0, n: 0, k: 0, blind: 0, c: null }), sp = f.limp > 0 ? 2.0 : 3.9, want = f.x < -1500 ? 3.4 : f.weapon === 'shotgun' ? 7 : 12, los = d < w.range && G.aim.clear([f.x, f.y + 1.5 - .6 * f.low, f.z], chest(p)); let duck = 0;
    const face = a => { f.h += G.angDiff(f.h, a) * Math.min(1, dt * 9); }, go = (x, z, v) => travel(f, x, z, v, dt);
    const shots = () => f.weapon === 'ar' || f.weapon === 'smg' ? 5 + Math.floor(R() * 5) : f.weapon === 'shotgun' ? 1 + Math.floor(R() * 2) : 2 + Math.floor(R() * 3), can = p.fall <= 0 && !st.outcome;
    const busy = fighters.filter(o => o !== f && !o.out && o.tac && !o.tac.blind && (o.tac.m === 'peek' || o.tac.m === 'kneel' || o.tac.m === 'open')).length > (fighters.length > 4 && f.story ? 2 : 1);   // two at a time shoot at you, the rest wait for their turn
    T.t -= dt; T.blind = los ? 0 : T.blind + dt; if (!T.m) { const c = los && R() < .92 ? cover(f) : null; Object.assign(T, c ? { m: 'run', t: 5, c, k: 0 } : { m: 'open', t: 2.2 + R() * 2, c: null }); }
    const c = T.c; if (T.m === 'run') { if (go(c.x, c.z, sp)) { T.m = 'hide'; T.t = .3 + R() * .8; } else { face(Math.atan2(f.goX, f.goZ)); if (T.t <= 0) T.m = ''; } }
    else if (T.m === 'hide') { duck = c.low ? 1 : 0; go(c.x, c.z, 2.6); face(toP); if (f.mag <= w.mag * .3 && f.relT <= 0) { reload(f); T.t = Math.max(T.t, f.relT + .2); }
      if (T.t <= 0) { if (T.k > 3 || d > w.range * .85 || G.aim.clear([p.x, p.y + 1.45, p.z], [f.x, f.y + (c.low ? .75 : 1.3), f.z], 0)) { T.m = ''; T.c = null; } else if (busy) T.t = .3 + R() * .5; else { T.m = 'peek'; T.t = 1.8 + R() * .8; T.n = shots(); f.cool = Math.max(f.cool, .36 + R() * .3); T.k++; } } }
    else if (T.m === 'peek') { if (!c.low) go(c.X, c.Z, 2.8); face(toP); if (los && f.cool <= 0 && f.low < .25 && T.n > 0 && can) { npcShoot(f, d); T.n--; } if (T.n <= 0 || T.t <= 0) { T.m = 'hide'; T.t = .7 + R() * 1.2; } }
    else if (T.m === 'kneel') { duck = 1; face(toP); if (los && f.cool <= 0 && f.low > .8 && can) { npcShoot(f, d); T.n--; } if (T.n <= 0 || T.t <= 0 || !los) T.m = ''; }
    else {   // nothing to hide behind: keep a distance, keep moving, drop to a knee now and then. No sight of you: come and look
      if (!los) { go(p.x, p.z, sp * .88); face(Math.atan2(f.goX, f.goZ)); } else face(toP); if (!los) { } else if (d > want + 4) go(p.x, p.z, sp * .88); else if (d < (want < 5 ? 1.8 : want - 5)) { move(f, f.x - p.x, f.z - p.z, 2.5, dt); f.moving = true; } else { const g = Math.sin(st.now * .7 + f.phase) > 0 ? 1 : -1; move(f, (p.z - f.z) * g, -(p.x - f.x) * g, 1.7, dt); f.moving = true; }
      if (los && f.cool <= 0 && can) { npcShoot(f, d); if (busy) f.cool *= 1.7; } if (T.t <= 0) { if (los && T.last !== 'kneel' && R() < .55) { T.m = T.last = 'kneel'; T.t = 2.6; T.n = shots(); f.cool = Math.max(f.cool, .45); } else { T.m = ''; T.last = ''; } }
    }
    f.low += (duck - f.low) * Math.min(1, dt * 9);
  }
  /* a fist fight. One or two of them step in, throw a few in a row and step back out; the rest circle with their hands up until it is
     their turn. A punch hurts when it lands, not when it starts, so you can step away from it or block it */
  function land(f) {
    const p = P(), F = f.weapon === 'knife' ? STAB : FIST[f.mv], d = dist(f, p), a = Math.atan2(p.x - f.x, p.z - f.z); if (st.dodgeT > 0 && d < 3 && p.fall <= 0) { if (!(st.counterT > 0)) opening(f, 'SLIPPED IT'); return; } if (d > 1.62 || p.fall > 0 || st.outcome || p.flight && p.flight.vault) return;
    const guarded = st.guard && Math.abs(G.angDiff(p.h, a + Math.PI)) < 1.25; if (guarded && st.now - st.guardAt < .27) { opening(f, 'PERFECT BLOCK'); jolt(f, a + Math.PI, .7, 'body'); return; } if (guarded) { f.stagger = .30; jolt(p, a, F.k * .3, 'body'); G.audio && G.audio.thud(.25); }
    const dmg = F.dmg * .50 * (guarded ? .2 : 1) * (heavy(f) ? 1.3 : 1) * rough(), through = soak(dmg); p.inj = Math.min(100, p.inj + through); st.hurtFlash = .4; st.hurtA = a + Math.PI; st.hurtT = .8; p.shake = Math.max(p.shake, .22 + F.k * .16); G.audio && G.audio.thud(.4 + F.k * .15);
    if (!guarded) { jolt(p, a + F.side, F.k * .9, F.z); if (G.marks && F.z === 'head' && R() < .5) G.marks.blood([p.x - Math.sin(a) * .1, p.y + 1.55, p.z - Math.cos(a) * .1], [Math.sin(a + F.side), .3, Math.cos(a + F.side)], .28, p, 'face'); } if (p.mode === 'ride' && R() < .3) G.player.crash(4, 'ped');
  }
  const STAB = { d: .46, dmg: 34, k: 1.1, z: 'body', side: 0 };
  /* a big one: slower to get going, and it hurts more */
  const heavy = f => f.maxHp >= 88;
  /* he winds up first, so you can see it coming (hud.js puts a mark over him) */
  function windUp(f, t) { f.wind = f.windN = t * (heavy(f) ? 1.35 : 1); }
  function brawl(f, dt, d, toP) {
    const p = P(), B = f.brawl || (f.brawl = { n: 0, t: R() * .6, side: R() < .5 ? -1 : 1, st: 'out' }); B.t -= dt; f.h += G.angDiff(f.h, toP) * Math.min(1, dt * 9);
    const near = d < 5 ? fighters.filter(o => o !== f && !o.out && o.state === 'hostile' && !o.weapon && o.brawl && o.brawl.st === 'in').length : 0, can = p.fall <= 0 && !st.outcome;
    if (d > 4.2) { B.st = 'out'; travel(f, p.x, p.z, 4.1, dt); return; }
    if (st.strike && st.strike.o === f && !(f.blk > st.now) && f.swing <= 0 && !st.strike.seen) { st.strike.seen = 1; if (!st.strike.back && R() < Math.min(.66, .14 + .13 * (f.read || 0))) f.blk = st.now + .55; }   // sees it coming, and the more so the longer you do nothing but punch
    if (f.wind > 0) { if (d > 1.12) go(f, p, 2.2, dt); if ((f.wind -= dt) > 0) return; if (d > 1.75) { B.st = 'out'; B.t = .5; return; } swingAt(f, d); return; }
    if (f.swing > 0) { if (B.st === 'in' && d > 1.02) go(f, p, Math.min(2.6, (d - .98) / dt), dt); return; }
    if (B.st === 'out') { // wait your turn, a little out of reach, moving around
      const want = near >= 2 ? 2.9 : 1.75; if (d > want + .35) go(f, p, 2.3, dt); else if (d < want - .35) go(f, p, -1.5, dt); else if (sinT(f) > -.2) { move(f, (p.z - f.z) * B.side, -(p.x - f.x) * B.side, .85, dt); f.moving = true; if (R() < dt * .5) B.side = -B.side; }
      if (B.t <= 0 && near < 2 && can) { B.st = 'in'; B.n = 1 + Math.floor(R() * 3.4); B.c = 0; } return; }
    if (d > 1.18) { go(f, p, 3.0, dt); if (B.t < -2.5) { B.st = 'out'; B.t = .4 + R(); } return; }
    if (f.cool <= 0 && can && G.city.raycast(f.x, f.z, p.x, p.z, 1.05) === null) {
      if (B.n <= 0) { B.st = 'out'; B.t = .8 + R() * 1.5; return; }
      f.mv = B.c === 0 ? G.pick(R, ['jab', 'jab', 'cross', 'over']) : B.n === 1 && R() < .22 ? 'kick' : G.pick(R, f.mv === 'jab' ? ['cross', 'cross', 'hook', 'body'] : f.mv === 'cross' ? ['hook', 'body', 'jab'] : ['cross', 'upper', 'over']); B.n--; B.c++; if (B.c === 1) { windUp(f, .30 + R() * .1); return; } swingAt(f, d); }
  }
  function swingAt(f, d) { f.wind = 0; f.swing = f.swingD = FIST[f.mv].d * (1.12 + R() * .12); f.hitAt = st.now + f.swingD * LAND; f.cool = f.swingD + .04 + R() * .16; G.audio && G.audio.swing && d < 14 && G.audio.swing(); }
  const sinT = f => Math.sin(st.now * .9 + f.phase * .2), go = (f, p, v, dt) => { const s = Math.sign(v); move(f, (p.x - f.x) * s, (p.z - f.z) * s, Math.abs(v), dt); f.moving = true; };
  function updFighter(f, dt) {
    const p = P(), dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz), toP = Math.atan2(dx, dz);
    f.say -= dt; f.cool -= dt; f.stagger = Math.max(0, f.stagger - dt); f.swing = Math.max(0, f.swing - dt); f.limp = Math.max(0, f.limp - dt); if (f.stagger > 0 || f.knock > 0 || f.state !== 'hostile') f.wind = 0; f.relT = Math.max(0, f.relT - dt); if (f.state !== 'hostile' && f.state !== 'chase') { f.tac = null; f.low *= Math.exp(-dt * 8); }
    if (f.px || f.pz) { const k = Math.exp(-dt * 6.5), nx = f.x + f.px * dt, nz = f.z + f.pz * dt; if (!blocked(nx, nz) && !f.out) { f.x = nx; f.z = nz; } f.px *= k; f.pz *= k; if (Math.abs(f.px) + Math.abs(f.pz) < .04) f.px = f.pz = 0; }   // knocked back a step
    if (f.hitAt && st.now >= f.hitAt) { f.hitAt = 0; if (!f.out && f.stagger <= 0) land(f); }
    if (f.out) { f.down = Math.min(1, f.down + dt * 4); f.outT += dt * G.TIME_SCALE; if (f.kind !== 'cop' && f.outT > 3 * 3600 && d > 120) { f.out = false; f.hp = f.maxHp; f.x = f.home.x; f.z = f.home.z; f.state = 'idle'; f.down = 0; f._w = null; if (f.kind === 'crew' && !f.weapon && R() < .4) f.weapon = 'pistol'; } return; }
    f.moving = false; if (f.fair && f.state !== 'hostile') rearm(f);
    // the scooter runs into someone
    if (d < .75 && p.fall <= 0) {
      if (p.mode === 'ride' && Math.abs(p.v) > 2.5 && !(f.bumpT > st.now)) ranInto(f);
      else { const k = (.75 - d) / (d || 1); f.x -= dx * k * .5; f.z -= dz * k * .5; }
    }
    if (f.rising > G.simT && !(f.knock > 0)) { f.v = 0; return; }   // on the way back up
    if (f.knock > 0) { f.knock -= dt; if (f.knock <= 0) { f.stagger = .3; f.hurt = 3; } return; }
    if (f.scare > 0) { f.scare -= dt; const x = f.x - f.scareX, z = f.z - f.scareZ; move(f, x, z, f.limp > 0 ? 2.6 : 4.8, dt); f.moving = true; f.low *= Math.exp(-dt * 10); f.h += G.angDiff(f.h, Math.atan2(x, z)) * Math.min(1, dt * 12); return; }
    if (f.stagger > 0) return;
    const w = f.weapon && W[f.weapon], ranged = w && !w.melee;
    switch (f.state) {
      case 'idle': {
        f.h += G.angDiff(f.h, d < 6 ? toP : f.home.h) * Math.min(1, dt * 2);
        if (d < 7 && R() < dt * .35 && f.kind === 'crew') say(f, G.pick(R, CHAT));
        if (st.target === f && armed() && d < 15 && p.mode === 'walk') { f.aimT += dt; if (f.aimT > 1.6) provoke(f, 'aimed'); } else f.aimT = Math.max(0, f.aimT - dt);
        if (f.kind === 'crew' && armed() && d < 6 && p.mode === 'walk' && R() < dt * .5) say(f, 'Put that away.');
        if (dist(f, f.home) > .5) { move(f, f.home.x - f.x, f.home.z - f.z, 1.3, dt); f.moving = true; }
        break;
      }
      case 'hostile': {
        f.calm = d > 60 ? (f.calm || 0) + dt : 0;
        if (f.calm > 15 || st.outcome) { f.state = 'return'; break; }
        if (f.fair && ((f.fairT += dt) > 30 || (f.fairT > 3 && d > 16))) { f.state = 'return'; break; }   // you left, or he made his point
        if (!ranged) f.h += G.angDiff(f.h, toP) * Math.min(1, dt * 8);
        if (ranged) gunfight(f, dt, d, toP);
        else {
          if (!f.weapon) { brawl(f, dt, d, toP); break; }
          if (f.swing > 0) { if (d > 1.05) go(f, p, 2.4, dt); }
          else if (f.wind > 0) { if (d > 1.2) go(f, p, 3.0, dt); if ((f.wind -= dt) <= 0) { f.wind = 0; f.swing = f.swingD = STAB.d; f.hitAt = st.now + .16; f.cool = 1.1 + R() * .6; G.audio && G.audio.swing && G.audio.swing(); } }
          else if (d > 1.5) travel(f, p.x, p.z, 4.1, dt);
          else if (f.cool <= 0 && !p.flight?.vault && p.fall <= 0 && !st.outcome && G.city.raycast(f.x, f.z, p.x, p.z, 1.05) === null) windUp(f, .36);
          else if (f.cool > .25) { if (d < 1.9) go(f, p, -1.6, dt); }
        }
        break;
      }
      case 'flee': { move(f, -dx, -dz, f.limp > 0 ? 2.3 : 4.6, dt); f.moving = true; f.h = Math.atan2(-dx, -dz); f.t += dt; if (f.t > 8) { f.state = 'return'; f.t = 0; } break; }
      case 'return': {
        const hx = f.home.x - f.x, hz = f.home.z - f.z;
        if (Math.hypot(hx, hz) < .5) { f.state = 'idle'; break; }
        travel(f, f.home.x, f.home.z, 2.2, dt); f.h += G.angDiff(f.h, Math.atan2(f.goX || hx, f.goZ || hz)) * Math.min(1, dt * 8); break;
      }
      case 'chase': {    // police on foot
        if (!st.wanted) { f.state = 'leave'; break; }
        const shoot = st.heat >= 55 && (armed() || st.now - st.lastShot < 20 || st.heat >= 75);
        if (shoot && ranged && d < 32 && (!f.tac || f.tac.blind < 4.5)) { gunfight(f, dt, d, toP); if (d < 25) say(f, G.pick(R, COPS)); }
        else {
          if (f.tac && f.tac.blind > 4.4 && d < 32) { f.tac.blind += dt; if (f.tac.blind > 8) f.tac = null; } else f.tac = null;
          f.low *= Math.exp(-dt * 8); f.h += G.angDiff(f.h, toP) * Math.min(1, dt * 8);
          f.wind = d > 6 ? Math.min(30, (f.wind || 0) + dt) : Math.max(0, (f.wind || 0) - dt * 2);   // they get out of breath
          if (d > 1.2) { travel(f, p.x, p.z, (p.mode === 'ride' ? 4.3 : 3.9) * (1 - .22 * G.smooth(8, 22, f.wind)), dt); if (d > 3) f.h += G.angDiff(f.h, Math.atan2(f.goX, f.goZ)) * Math.min(1, dt * 6); }
          if (d < 9) say(f, G.pick(R, COPS));
          const slow = p.mode === 'ride' ? Math.abs(p.v) < 2 : Math.abs(p.v) < 3;
          if (d < 1.7 && slow) { f.arrestT += dt; if (f.arrestT > 1.1) arrested(); } else f.arrestT = Math.max(0, f.arrestT - dt);
        }
        break;
      }
      case 'leave': {
        const c = f.car; if (!c) { f.gone = true; break; }
        const cx = c.x - f.x, cz = c.z - f.z; if (Math.hypot(cx, cz) < 2.2 || d > 90) { f.gone = true; break; }
        move(f, cx, cz, 2.6, dt); f.moving = true; f.h = Math.atan2(cx, cz); break;
      }
    }
  }

  /* holding a gun on somebody. Walkers put their hands up and then run, officers answer in kind, the crews get about a second and a half */
  function threaten(o, p) {
    if (o.pts) return; const d = dist(o, p); if (o.kind) { if (o.kind === 'cop' && d < 30 && st.heat < 58) { st.heat = 58; st.wanted = true; say(o, 'Drop the weapon!'); dispatch(); } return; }
    if (d > 13 || !G.peds.holdUp) return; if (!o.threat || st.now - o.threat > 12) { o.threat = st.now; crime('threat', 7, o.x, o.z, { victim: o }); } G.peds.holdUp(o);
  }

  /* ---------- main update ---------- */
  function update(dt) {
    const p = P(); st.now += dt; if (G.input.guard && !st.guardHeld) st.guardAt = st.now; st.guardHeld = !!G.input.guard; dodgeStep(dt); breathe(dt); st.vestT = Math.max(0, st.vestT - dt); dressed(); G.nav.step(); if (p._w && p.inj < 4 && !st.outcome) p._w = null;
    st.cool -= dt; st.swing = Math.max(0, st.swing - dt); st.hurtFlash = Math.max(0, st.hurtFlash - dt); st.aimT = Math.max(0, st.aimT - dt);
    if (st.reload > 0) { st.reload -= dt; if (st.reload <= 0) { const k = inv.cur, w = W[k], take = Math.min(w.mag - inv.mag[k], inv.ammo[k]); inv.mag[k] += take; inv.ammo[k] -= take; } }
    if (st.throwT > 0) { const t = st.throwT; st.throwT -= dt; if (t > THROW * .5 && st.throwT <= THROW * .5) { if (inv.cur === 'grenade' && inv.mag.grenade > 0 && p.fall <= 0 && !st.outcome) letGo(); } }
    st.hurtT = Math.max(0, st.hurtT - dt); G.aim.update(dt); const A = G.aim.A;
    p.aiming = p.mode === 'walk' && (A.on || (st.aimT > 0 && W[inv.cur].melee));
    const ready=p.mode==='walk' && !p.flight && p.fall<=0 && !st.outcome;
    lockStep(dt,ready);
    st.guard=!!(ready && G.input.guard && W[inv.cur].melee && !st.swing && !(st.dodgeT > 0));
    if(!ready || inv.cur!==st.lastMelee){st.strike=null;st.swing=0;st.chainUntil=0;}
    if(st.strike){ const s=st.strike, o=s.o;   // step in so it lands
      if(o && !o.out){ const dx=o.x-p.x, dz=o.z-p.z, d=Math.hypot(dx,dz), want=s.k==='knife'?1.05:s.m==='kick'?1.12:.98, lk=o===st.foe, q=Math.min(d-want,(lk?6.2:3.4)*dt), go=lk?3:2.5; if(d<go && q>0 && !blocked(p.x+dx/d*q,p.z+dz/d*q)){ p.x+=dx/d*q; p.z+=dz/d*q; } if(d<go) p.aimH=s.h=Math.atan2(dx,dz); st.at=[o.x,(o.y||.16)+(s.m && FIST[s.m].z==='body'?1.12:1.50),o.z]; } else st.at=null;
      if(st.now>=s.at){ contact(p,s);st.strike=null; } }
    // weapon use
    if ((p.mode === 'walk' || oneHand()) && !st.outcome) {
      const gun = !W[inv.cur].melee; st.target = gun ? (A.on && A.up > .7 ? A.who : null) : inv.cur !== 'fists' || G.input.fire ? pickTarget() : null;
      if (G.input.fire || G.input.tapFire || (gun && A.pend)) fire(); G.input.tapFire=false;
      if (gun && st.target && A.aimed > .4) threaten(st.target, p);
      const w = W[inv.cur]; if (w.mag && inv.mag[inv.cur] === 0 && inv.ammo[inv.cur] > 0 && st.reload <= 0) startReload();
    } else st.target = null;
    atScene(dt);
    // someone called it in
    if (st.callT > 0) { st.callT -= dt; if (st.callT <= 0) { st.callT = -1; if (st.firm) { st.firm = false; st.seenT = Math.min(st.seenT, 0); } if (st.heat >= 12) { st.wanted = true; toast('Somebody called the police.', 'bad'); dispatch(); } } }
    // police eyes on you
    const seen = st.heat > 0 && policeSees(p.x, p.z, 45);
    if (seen) { st.seenT = 0; if (st.heat >= 15 && !st.wanted) { st.wanted = true; dispatch(); } } else st.seenT += dt;
    // walking around with a gun out near the police
    if (!st.calm && (p.mode === 'walk' ? armed() : A.on) && policeSees(p.x, p.z, 22)) { st.heat = Math.min(100, Math.max(st.heat, 0) + dt * 5); st.seenT = 0; if (st.heat >= 20 && !st.wanted) { st.wanted = true; dispatch(); } if ((st.brandishSay -= dt) <= 0) { st.brandishSay = 4; const cop = fighters.find(f => f.kind === 'cop' && !f.out && dist(f, p) < 22); if (cop) say(cop, 'Drop the weapon!'); } }
    if (st.seenT > 10 || (!st.wanted && st.heat < 15 && st.callT < 0)) st.heat = Math.max(0, st.heat - dt * 2.5);   // a little that nobody called in is forgotten, even with the police around
    if (st.wanted && st.heat < 8) { st.wanted = false; releaseUnits(); toast('You lost the police.', 'good'); }
    if (st.heat <= 0) st.camT = 0;
    for (const c of G.traffic.cars) if (c.flat && (c.fume = (c.fume || 0) - dt) < 0 && dist(c, p) < 70) { c.fume = .1; G.fx && G.fx.fume && G.fx.fume(c.x + Math.sin(c.h) * c.L * .4, .95, c.z + Math.cos(c.h) * c.L * .4); }
    const IN = p.x < -1500; if ((st.unitT -= dt) <= 0) { st.unitT = .6; if (!IN) { tow(); if (st.wanted) { dispatch(); manageUnits(); } } }
    for (const f of fighters) {
      if (f.gone || (IN && f.x > -1500)) continue; if (f.bye && dist(f, p) > 48) { f.gone = true; continue; }
      const far = Math.abs(f.x - p.x) > 140 || Math.abs(f.z - p.z) > 140;
      if (far && f.state === 'idle') continue;
      updFighter(f, dt);
    }
    apart(dt);
    for (let i = fighters.length - 1; i >= 0; i--) if (fighters[i].gone) fighters.splice(i, 1);
    for (let i = fx.length - 1; i >= 0; i--) { fx[i].t -= dt; if (fx[i].t <= 0) fx.splice(i, 1); }
    for (let i = flashes.length - 1; i >= 0; i--) { flashes[i].t -= dt; if (flashes[i].t <= 0) flashes.splice(i, 1); }
    // pick up dropped weapons on foot
    for (let i = drops.length - 1; i >= 0; i--) {
      const dr = drops[i]; dr.t += dt;
      if (p.mode === 'walk' && Math.hypot(dr.x - p.x, dr.z - p.z) < 1.3) { give(dr.weapon, dr.ammo, false); toast('Picked up: ' + W[dr.weapon].name + (dr.ammo ? ' (+' + dr.ammo + ' rounds)' : ''), 'good'); drops.splice(i, 1); }
      else if (dr.t > 600) drops.splice(i, 1);
    }
  }

  /* ---------- drawing ---------- */
  /* what somebody is doing, for the character system */
  function npcAct(f) {
    if (f.out || f.knock > 0) return { down: f.out ? f.down : 1, prone: f.prone != null ? f.prone : f.look.sty > .5, air: f.air };
    const w = f.weapon && W[f.weapon], hot = f.state === 'hostile' || f.state === 'chase' || f.state === 'hunt', a = {}, p = f.state === 'hunt' && f.hunt || P();
    if (f.stagger > 0) { if (!f.weapon && hot) return { guard: true }; a.hurt = f.hurt || 1; a.low = f.low; a.tuck = 1; return a; }
    if (w && (hot || f.showGun || (f.kind === 'plug' && f.state !== 'idle'))) { a.weapon = f.weapon; if (!w.melee) { const T = f.tac; a.aim = hot && !(T && (T.m === 'run' || (T.m === 'hide' && f.low > .3))); a.kick = Math.max(0, 1 - (st.now - (f.shotT || -9)) / .16); a.reload = f.relT > 0 ? Math.sin(Math.PI * G.clamp(1 - f.relT / (w.reload * 1.3), 0, 1)) : 0; a.low = f.low; a.tuck = !a.aim; if (a.aim) a.pitch = Math.atan2((p.y || 0) + 1.2 - .5 * (p.low || 0) - f.y - 1.42, Math.max(1, dist(f, p))); } else if (f.swing > 0) a.swing = 1 - f.swing / .46; else if (f.wind > 0) a.swing = .14 * (1 - f.wind / f.windN); else if (hot && dist(f, p) < 5) a.guard = true; }
    else if (f.wind > 0) { a.punch = .17 * (1 - f.wind / f.windN); a.fist = f.mv === 'jab' ? 'cross' : f.mv; a.at = [p.x, p.y + 1.5, p.z]; }
    else if (f.swing > 0) { const t = 1 - f.swing / f.swingD; if (f.mv === 'kick') a.boot = t; else { a.punch = t; a.fist = f.mv; } a.at = [p.x, p.y + (FIST[f.mv].z === 'body' ? 1.12 : 1.5), p.z]; } else if (hot && dist(f, p) < 5) { if (f.blk > st.now) a.block = true; else a.guard = true; }
    if (!hot && !f.moving && f.kind !== 'cop' && !a.weapon) { const q = (f.look.sty * 10 + st.now * .04) % 3; if (f.kind === 'plug') a.pocket = true; else if (q < 1) a.talk = true; else if (q < 2) a.pocket = true; else a.cross = true; }
    if (!hot && Math.hypot(f.x - p.x, f.z - p.z) < 8 || hot) a.look = [p.x, p.y + 1.45, p.z];
    return a;
  }
  /* punch, punch, kick; the knife goes across and then straight in; GUARD puts both arms up */
  function playerAct() {
    const k = inv.cur, w = W[k], on = st.swing > 0 && st.lastMelee === k, t = on ? 1 - st.swing / st.duration : 0;
    if (st.dodgeT > .1) return { dodge: true };
    if (st.guard) return k === 'knife' ? { block: true, blade: true } : { block: true };
    if (k === 'fists') return on ? (st.move === 'kick' ? { boot: t, at: st.at } : { punch: t, fist: st.move, at: st.at }) : st.chainUntil > st.now || rivals() ? { guard: true } : {};
    if (w.melee) return { weapon: k, swing: on ? t : undefined, stab: on && st.combo === 1 };
    const A = G.aim.A, hide = A.tuck && A.pop <= 0, bare = w.mag && inv.mag[k] <= 0 && (w.thrown || w.rocket); return { bare, toss: w.thrown && st.throwT > 0 ? 1 - st.throwT / THROW : undefined, weapon: k, aim: A.on && !hide || A.hip > 0, hip: A.hip > 0 && !A.on, low: A.low, tuck: hide, kick: Math.max(0, 1 - (st.now - st.lastShot) / .16), reload: st.reload > 0 ? Math.sin(Math.PI * G.clamp(1 - st.reload / (st.reloadN || w.reload), 0, 1)) : 0 };
  }
  /* on the scooter: the gun hand comes off the bars while aiming */
  const rivals = () => { const p = P(); for (const f of fighters) if (!f.out && !f.gone && f.state === 'hostile' && !f.weapon && dist(f, p) < 3.6) return true; return false; };
  /* in a fight, or just out of one: the bag comes off */
  const brawling = () => st.guard || st.swing > 0 || st.chainUntil > st.now || rivals();
  function rideAct() { if (!oneHand()) return null; const A = G.aim.A, p = P(), w = W[inv.cur]; return { bare: w.thrown && inv.mag[inv.cur] <= 0, weapon: inv.cur, aim: (A.on || A.hip > 0) && A.ride && st.reload <= 0, yaw: p.aimH, pitch: p.aimP || 0, kick: Math.max(0, 1 - (st.now - st.lastShot) / .16) }; }
  function draw(out, shadow, cam, fxOut, sc) { shadow = [];
    const fc = cam.focus;
    for (const f of fighters) {
      if (f.gone) continue;
      const dx = f.x - fc[0], dz = f.z - fc[2], d2 = dx * dx + dz * dz; if (d2 > 8100 * Math.min(6, (G.lodK || 1) ** 2) || (d2 > 700 && !G.R.inView(f.x, 1, f.z, 2.6))) continue;
      G.PEOPLE.draw(sc, f, f.x, f.y, f.z, f.h, f.look, npcAct(f));
    }
    const T = G.M4;
    for (const dr of drops) {
      const m = T.mul(T.trs(dr.x, .2, dr.z, dr.r), T.Rz(Math.PI / 2));
      out.push({ mesh: G.models.weapons[dr.weapon], m });
      fxOut.push({ mesh: G.models.ring, m: T.mul(T.T(dr.x, 0, dr.z), new Float32Array([.25, 0, 0, 0, 0, 1, 0, 0, 0, 0, .25, 0, 0, 0, 0, 1])), col: [1, .8, .2], a: .8 + Math.sin(st.now * 5) * .3 });
    }
    const F = G.models.fx, A = G.aim.A;
    // about to throw: where it would fly, and where it would land
    if (inv.cur === 'grenade' && A.on && A.up > .7 && inv.mag.grenade > 0 && !(st.throwT > 0) && !st.outcome) { const q = throwLine(), pts = G.boom.path(q.o, q.v), k = G.lerp(5.5, .55, G.night || 0), e = pts[pts.length - 1]; for (let i = 1; i < pts.length - 1; i++) fxOut.push({ mesh: F.glow, m: billboard(cam, pts[i], .075 + .05 * i / pts.length), col: [k, k * .92, k * .7], a: .45 + .55 * i / pts.length }); if (e) fxOut.push({ mesh: G.models.ring, m: T.mul(T.T(e[0], G.city.groundY(e[0], e[2]) - .17, e[2]), new Float32Array([.30, 0, 0, 0, 0, 1, 0, 0, 0, 0, .30, 0, 0, 0, 0, 1])), col: [k, k * .35, k * .12], a: 1 }); }
    for (const e of fx) {
      if (e.k === 'tracer') {
        const d = [e.b[0] - e.a[0], e.b[1] - e.a[1], e.b[2] - e.a[2]], L = Math.hypot(...d); if (L < .01) continue;
        const z = d.map(v => v / L), up = Math.abs(z[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
        let x = [up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]]; const lx = Math.hypot(...x); x = x.map(v => v / lx);
        const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
        fxOut.push({ mesh: F.tracer, m: new Float32Array([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0] * L, z[1] * L, z[2] * L, 0, e.a[0], e.a[1], e.a[2], 1]), col: e.col.map(v => v * 2), a: e.t / .06 });
      } else if (e.k === 'flash') {
        const m = T.mul(T.trs(e.pos[0], e.pos[1], e.pos[2], e.h), T.Rz(R() * 3));
        fxOut.push({ mesh: F.flash, m, col: [2.4, 1.7, .7], a: 1 });
        fxOut.push({ mesh: F.glow, m: billboard(cam, e.pos, .3), col: [1.1, .75, .3], a: 1 });
      } else if (e.k === 'spark') fxOut.push({ mesh: F.glow, m: billboard(cam, e.pos, .18), col: [5, 4, 2.5], a: e.t / .12 });
    }
  }
  function billboard(cam, p, s) {
    const fwd = [cam.at[0] - cam.eye[0], cam.at[1] - cam.eye[1], cam.at[2] - cam.eye[2]], l = Math.hypot(...fwd), f = fwd.map(v => v / l);
    let r = [f[2], 0, -f[0]]; const rl = Math.hypot(...r) || 1; r = r.map(v => v / rl);
    const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
    return new Float32Array([r[0] * s, r[1] * s, r[2] * s, 0, u[0] * s, u[1] * s, u[2] * s, 0, -f[0], -f[1], -f[2], 0, p[0], p[1], p[2], 1]);
  }
  /* bright, short lights for the renderer: [x, y, z, power, r, g, b] */
  function lights(list) { const k = G.lerp(.22, 1, G.night || 0); for (const f of flashes) list.push({ x: f.pos[0], y: f.pos[1], z: f.pos[2], r: 12, cr: 34 * k, cg: 23 * k, cb: 10 * k, soft: .55, pri: 20 }); }

  /* ---------- bullet vests ---------- */
  const vestMax = () => (VESTS[st.vest] || VESTS.street).armor;
  /* what gets through to you. k: how much of it the vest stops, as long as it lasts */
  function soak(dmg, k = .75) {
    const b = Math.min(st.armor, dmg * k); if (!(b > 0)) return dmg; st.armor -= b; st.vestT = .35; G.audio && G.audio.vest && G.audio.vest(Math.min(1, b / 14));
    if (st.armor < .5) { st.armor = 0; st.vest = null; toast('Your vest is done. Ironside Arms sells new ones.', 'bad'); } return dmg - b;
  }
  /* put one on. Never trades a good one for less */
  function wear(kind, armor = VESTS[kind].armor) { if (armor <= st.armor) return false; if (!st.vest || vestMax() < armor) st.vest = kind; st.armor = armor; return true; }
  /* you can see it on you for as long as it lasts */
  function dressed() { const L = G.player.look, k = st.armor > 0 ? st.vest || 'street' : null; if (L && (L.vest || null) !== k) { L.vest = k; L.v = (L.v || 0) + 1; delete L._p; } }
  /* the price of one, or of new plates for the one you have on. 0: nothing to buy */
  function vestPrice(k) { const v = VESTS[k], same = st.armor > 0 && (st.vest || 'street') === k; if (st.armor >= v.armor - (same ? .5 : 0)) return 0; return same ? Math.max(5, Math.ceil(v.price * (1 - st.armor / v.armor) / 5) * 5) : v.price; }

  /* ---------- the plug and the gun store ---------- */
  const cost = n => st.testMode ? 0 : n;   // Test Mode: on the house
  function plugNear() { const p = P(); return fighters.find(f => f.kind === 'plug' && !f.out && f.state === 'idle' && dist(f, p) < 2.6 && p.mode === 'walk'); }
  function buy(item) {
    const s = G.runnr.st;
    if (item.startsWith('vest:')) {
      const k = item.slice(5), v = VESTS[k], n = vestPrice(k), pay = cost(n), fix = st.armor > 0 && (st.vest || 'street') === k; if (!n) return fix ? 'That one is still good.' : 'The one you have on is better.';
      if (s.cash < pay) return 'Not enough money.';
      s.cash -= pay; st.vest = k; st.armor = v.armor; dressed(); if (pay) s.log.unshift([G.runnr.clock(), fix ? 'New plates' : v.name, -pay]); G.save(); return fix ? 'Good as new.' : v.name + ' on. It stays on until it is shot through.';
    }
    if (item.startsWith('ammo:')) {
      const k = item.slice(5), w = W[k]; if (!inv.owned[k]) return 'You need the gun first.';
      const n = cost(w.ammoPrice); if (s.cash < n) return 'Not enough money.';
      s.cash -= n; inv.ammo[k] += w.ammoPack; if (n) s.log.unshift([G.runnr.clock(), w.name + ' ammo', -n]); G.save(); return 'Bought ' + w.ammoPack + ' rounds.';
    }
    const w = W[item]; if (inv.owned[item]) return 'You already have one.';
    const n = cost(w.price); if (s.cash < n) return 'Not enough money.';
    s.cash -= n; give(item, w.first || w.mag || 0); if (n) s.log.unshift([G.runnr.clock(), w.name, -n]); G.save(); return 'Bought the ' + w.name + '.';
  }
  function setTest(on) {
    st.testMode = on;
    if (on) { for (const k of ORDER) inv.owned[k] = true; for (const k of guns) { inv.mag[k] = W[k].mag; inv.ammo[k] = Math.max(inv.ammo[k], W[k].mag < 2 ? 30 : 240); } toast('Test mode: every weapon with ammo.', 'info'); }
  }
  function save() { return { inv, armor: st.armor, vest: st.vest, heat: st.heat, wanted: false, test: st.testMode }; }
  function load(d) { if (!d) return; if (d.inv) Object.assign(inv, d.inv, { ammo: {...empty(), ...d.inv.ammo}, mag: {...empty(), ...d.inv.mag} }); st.armor = d.armor || 0; st.vest = VESTS[d.vest] ? d.vest : null; if (st.armor > vestMax()) st.armor = vestMax(); st.testMode = !!d.test; dressed(); }
  function init() { spawnCrews(); G.boom.init(); }
  return { lookFoe, tapFoe, dodge, pace, W, ORDER, LEGAL, VESTS, PART, inv, st, soak, wear, vestMax, vestPrice, cost, fighters, spawn, shotAt, calm, travel, cover, damage, onDown, provoke, ranInto, hothead, throwLine, init, update, draw, lights, playerAct, brawling, rideAct, oneHand, hitCar, cycle, startReload, armed, plugNear, buy, give, setTest, knockedOut, arrested, overStep, save, load, crime, report, cops, cop, sweep, travel, CREWS };
})();
