/* chapters: the story, "Rent Due". Fifteen missions in five chapters with choices and three endings, written with the tools in
   mission.js. This also puts whoever has work for you on the map, keeps what you owe Vance, and draws the Story part of the phone. */
G.story = (function () {
  const PI = Math.PI, HP = PI / 2, hyp = Math.hypot, C = () => G.city, P = () => G.player.S, col = h => G.col(h), MI = () => G.mission;
  const DEBT = 2500;
  /* saved with the career. m: how many missions are behind you, her: Rios is your girl (true) or your day one (false), debt: what Vance says you owe,
     north: you ride with Tre's people, wire: you talked to Bell, out: you promised Rios you would quit, end: legit, street or both */
  const data = () => G.living.state.story ||= { m: 0, debt: DEBT, her: null, north: null, wire: null, out: null, end: null, best: {}, told: 0, paused: false };
  const her = () => data().her !== false, he = () => her() ? 'she' : 'he', him = () => her() ? 'her' : 'him', He = () => her() ? 'She' : 'He';

  /* ---------- the cast ---------- */
  const skin = [[.068, .040, .028], [.088, .052, .036], [.115, .068, .046], [.150, .090, .060], [.205, .128, .087], [.300, .195, .137]];
  const LOOK = {
    RIOS_F: { fem: true, head: 7, s: .97, hs: 'h_locs', hair: '#120c0a', skin: skin[2], top: 'hood', shirt: '#b8541c', bot: 'jean', pants: '#1c2438', shoes: '#e8e6e0', accent: '#17181b', sty: .62 },
    RIOS_M: { fem: false, head: 0, s: 1, hs: 'h_locs', hair: '#0d0a09', skin: skin[2], top: 'puff', shirt: '#b8541c', bot: 'jean', pants: '#1c2438', shoes: '#e8e6e0', accent: '#17181b', sty: .33, beard: 1.4 },
    VANCE: { fem: false, head: 4, s: 1.02, hs: 'h_short', hair: '#8c8a86', skin: skin[3], top: 'tee', shirt: '#4a1018', bot: 'slac', pants: '#17181b', shoes: '#18120e', sole: '#0c0a09', accent: '#17181b', sty: .81, beard: 3.6, glasses: true, rope: true },
    MINA: { fem: true, head: 6, s: .94, hs: 'h_puff', hair: '#0d0a09', skin: skin[1], top: 'tee', shirt: '#7a1410', bot: 'slac', pants: '#17181b', shoes: '#18181a', accent: '#e8e2d2', sty: .2 },
    TRE: { fem: false, head: 2, s: 1.04, hs: 'h_cap', cap: '#123a22', hair: '#0b0908', skin: skin[1], top: 'hood', shirt: '#123a22', bot: 'jean', pants: '#15161a', shoes: '#e4e4e2', accent: '#123a22', sty: .47, beard: 2.7, rope: true },
    KASH: { fem: false, head: 5, s: 1.05, hs: 'h_bean', cap: '#2c1048', hair: '#0b0908', skin: skin[4], top: 'puff', shirt: '#3a1660', bot: 'slac', pants: '#15161a', shoes: '#e4e4e2', accent: '#2c1048', sty: .9, beard: 3.1, shades: true },
    DEE: { fem: true, head: 6, s: .95, hs: 'h_long', hair: '#1c120c', skin: skin[4], top: 'tee', shirt: '#17706e', bot: 'slac', pants: '#17706e', shoes: '#e4e4e2', accent: '#17706e', sty: .7 },
    BELL: { fem: false, head: 1, s: 1.03, hs: 'h_short', hair: '#3a2a1c', skin: skin[5], top: 'cop', boots: true, shirt: '#1b2744', pants: '#12182a', cap: '#10182e', shoes: '#0d0d0e', sole: '#0a0a0a', accent: '#101216', sty: .5, beard: 1.2 },
    PIKE: { fem: false, head: 3, s: .98, hs: 'h_cap', cap: '#8a6a14', hair: '#1c120c', skin: skin[3], top: 'hood', shirt: '#8a6a14', bot: 'jean', pants: '#2b2c30', shoes: '#9a9a98', accent: '#8a6a14', sty: .1 },
    KID: { fem: false, head: 0, s: .86, hs: 'h_bean', cap: '#7a1414', hair: '#0b0908', skin: skin[2], top: 'hood', shirt: '#2a2c32', bot: 'jean', pants: '#1a2338', shoes: '#7a1414', accent: '#7a1414', sty: .3 },
    BARBER: { fem: false, head: 5, s: 1, hs: 'h_fade', hair: '#0b0908', skin: skin[0], top: 'tee', shirt: '#17181b', bot: 'slac', pants: '#26282c', shoes: '#18181a', accent: '#c8a050', sty: .55, beard: 3.4, glasses: true },
    PASTOR: { fem: false, head: 1, s: 1, hs: 'bald', hair: '#0b0908', skin: skin[1], top: 'tee', shirt: '#17181b', bot: 'slac', pants: '#17181b', shoes: '#0d0d0e', accent: '#d9d9d6', sty: .72, beard: 3.8, glasses: true },
    CLERK: { fem: true, head: 7, s: .95, hs: 'h_long', hair: '#3a2414', skin: skin[5], top: 'hood', shirt: '#7a1414', bot: 'jean', pants: '#22304e', shoes: '#e4e4e2', accent: '#7a1414', sty: .4 },
    HALL: { fem: false, head: 1, s: 1, hs: 'bald', hair: '#5a5650', skin: skin[2], top: 'tee', shirt: '#5a5040', bot: 'slac', pants: '#26282c', shoes: '#18120e', accent: '#d9d9d6', sty: .35, beard: 3.2 },
    JUNE: { fem: true, head: 7, s: .92, hs: 'h_puff', hair: '#16100c', skin: skin[4], top: 'hood', shirt: '#5a6a8a', bot: 'jean', pants: '#1c2438', shoes: '#e4e4e2', accent: '#5a6a8a', sty: .6 },
    OLD: { fem: true, head: 6, s: .92, hs: 'h_short', hair: '#8c8a86', skin: skin[3], top: 'tee', shirt: '#4a1f4e', bot: 'slac', pants: '#26282c', shoes: '#18181a', accent: '#d9d9d6', sty: .15, glasses: true }
  }, made = {};
  const cast = k => made[k] || (made[k] = (() => { const L = Object.assign({}, LOOK[k]); for (const q of ['hair', 'shirt', 'pants', 'shoes', 'sole', 'accent', 'cap']) if (typeof L[q] === 'string') L[q] = col(L[q]); return L; })());
  function people() {
    const M = MI(); for (const k in LOOK) M.LOOKS[k] = () => cast(k); M.LOOKS.RIOS = () => cast(her() ? 'RIOS_F' : 'RIOS_M');
    M.SAID.of = id => id === 'RIOS' ? her() ? 'RIOSF' : 'RIOSM' : id;
    Object.assign(M.NAMES, { RIOS: 'Rios', VANCE: 'Vance', MINA: 'Mina', TRE: 'Tre', KASH: 'Kash', DEE: 'Nurse Dee', BELL: 'Officer Bell', PIKE: 'Pike', KID: 'Kid', BARBER: 'Marcus', PASTOR: 'Pastor Reed', CLERK: 'Night clerk', HALL: 'Mr. Hall', JUNE: 'June', OLD: 'Mrs. Odom' });
    Object.assign(M.TINT, { ME: '#cbff52', RIOS: '#ffa24a', VANCE: '#ff6a5a', MINA: '#ffd24a', TRE: '#5ee08a', KASH: '#c08aff', DEE: '#6ad8e0', BELL: '#8ab4ff', PIKE: '#e8e07a', KID: '#ff9a9a', BARBER: '#ffd9a0', PASTOR: '#e0d0ff', CLERK: '#ffb8b8', HALL: '#ffd9a0', JUNE: '#b8d4ff', OLD: '#e0b8ff' });
  }

  /* ---------- places ---------- */
  const shop = (type, x = 181, z = 222) => C().places.shops.filter(s => s.type === type).sort((a, b) => hyp(a.x - x, a.z - z) - hyp(b.x - x, b.z - z))[0];
  const pawn = () => { const s = shop('pawn', 167, 221); return s; }, mama = () => C().restaurants.find(r => /Mama/.test(r.name)) || C().restaurants[1], home = () => C().home, house = () => { const h = C().houses.find(h => /517 Ash/.test(h.addr)) || C().houses[0]; if (data().m > 3) h.night = true; return h; };

  /* ---------- bigger tools ---------- */
  /* ride through gates before the other one does. Returns true if you were first */
  function* race(M, a, gates, label) {
    let i = 0, won = null; a.ride.mine = () => { let s = 0; const r = a.ride; for (let k = 0; k < gates.length; k++) { if (k < i) continue; const g = gates[k], p = k === i ? P() : { x: gates[k - 1][0], z: gates[k - 1][1] }; s += hyp(g[0] - p.x, g[1] - p.z); } return r.L[r.L.length - 1] - s; };
    while (i < gates.length) { const g = gates[i]; yield* M.until(() => hyp(P().x - g[0], P().z - g[1]) < (i === gates.length - 1 ? 7 : 13), { x: g[0], z: g[1], label: label + ' · ' + (i + 1) + ' / ' + gates.length, info: () => a.ride.mine() > a.ride.s ? 'You are ahead' : Math.round(a.ride.s - a.ride.mine()) + ' m behind', each: () => { if (a.done && won == null) won = false; } }); i++; M.snd('chime', 1); } if (won == null) won = true; return won;
  }
  /* stay on somebody's tail until they stop: too close and they notice, too far and they are gone */
  function* tail(M, c, label, o = {}) {
    let seen = 0, gone = 0; yield* M.until(() => c.story.arrived, Object.assign({ o: c, label, close: 28, col: [.35, .75, 1], info: () => { const d = hyp(c.x - P().x, c.z - P().z); return d < (o.near || 13) ? 'Too close. Drop back' : d > (o.far || 72) ? 'Losing them!' : 'Good distance'; },
      each: dt => { const d = hyp(c.x - P().x, c.z - P().z); seen = Math.max(0, seen + (d < 8 ? .40 : d < (o.near || 13) ? .20 : -.10) * dt); gone = Math.max(0, d > (o.far || 72) ? gone + dt / 9 : gone - dt / 4); M.bar('seen', 'SUSPICION', seen, seen > .6 ? 'bad' : 'blue'); }, bad: () => seen >= 1 ? 'They noticed you.' : gone >= 1 ? 'You lost them.' : null }, o.goal)); M.bar('seen');
  }
  /* stay right behind a rider until you get a hand on them */
  function* grab(M, a, label, o = {}) {
    let g = 0, gone = 0; const need = o.sec || 2.4; yield* M.until(() => g >= 1, { o: a, label, close: 3, col: [1, .55, .15], info: () => { const d = hyp(a.x - P().x, a.z - P().z); return d < 5.5 ? 'Got ' + (o.him || 'him') + '! Stay there' : d > 80 ? 'Getting away!' : a.ride && a.ride.t > 45 ? 'His battery is dying. Go!' : 'Get right behind him'; },
      each: dt => { const d = hyp(a.x - P().x, a.z - P().z); g = Math.max(0, g + (d < 5.5 && P().fall <= 0 ? dt / need : -dt * .16)); gone = d > 115 ? gone + dt / 9 : Math.max(0, gone - dt / 3); M.bar('grab', 'GRAB', g); }, bad: () => gone >= 1 ? 'He got away.' : null }); M.bar('grab');
  }
  /* on foot after somebody who runs. They tire */
  function* chase(M, a, way, label) {
    let i = 0, t = 0, gone = 0; M.still(a); yield* M.until(() => hyp(a.x - P().x, a.z - P().z) < 1.7 && P().mode === 'walk', { o: a, label, close: 1, col: [1, .55, .15], info: () => P().mode === 'ride' ? 'Hop off to grab him' : hyp(a.x - P().x, a.z - P().z) > 55 ? 'Getting away!' : 'He’s getting tired',
      each: dt => { t += dt; const q = way[i % way.length], d = hyp(a.x - P().x, a.z - P().z); a.act = { flee: true }; a.to = { x: q[0], z: q[1], v: (t < 11 ? 5.1 : t < 20 ? 4.5 : 3.7) * (d > 26 ? .72 : 1) }; if (hyp(q[0] - a.x, q[1] - a.z) < 1.6) i++; gone = d > 80 ? gone + dt / 8 : 0; }, bad: () => gone >= 1 ? 'You lost him.' : null }); M.still(a); a.act = {};
  }
  /* pictures of things: near enough, nothing in the way, and looking at them */
  function* snap(M, list, o = {}) {
    for (const [x, y, z, label, line] of list) { const ok = () => { const p = P(), d = hyp(x - p.x, z - p.z); if (d > (o.d || 26) || Math.abs(p.v) > 3) return false; const yaw = G.camYaw != null ? G.camYaw : p.h; return M.auto || Math.abs(G.angDiff(yaw, Math.atan2(x - p.x, z - p.z))) < .38; };
      M.goal({ x, z, label, ring: false, col: [.35, .75, 1], info: () => ok() ? 'Take it' : hyp(x - P().x, z - P().z) > (o.d || 26) ? 'Get closer' : 'Point the camera at it' }); yield* M.press('TAKE THE PICTURE', { when: ok, each: o.each }); M.snd('click'); flash(); if (line) M.line('RIOS', line); M.goal(null); yield* M.wait(.5); }
  }
  function flash() { const e = document.getElementById('hurtfx'); if (!e || !e.animate) return; const f = document.createElement('div'); f.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:8;pointer-events:none'; document.body.appendChild(f); f.animate([{ opacity: .85 }, { opacity: 0 }], 320).onfinish = () => f.remove(); }
  /* the nearest place somebody can stand, on the street and in a room */
  const free = (x, z) => { for (let r = 0; r < 10; r += .6) for (let k = 0; k < 12; k++) { const a = k * .5236 + r, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r; if (G.nav.at(X, Z)) return { x: X, z: Z }; } return { x, z }; };
  const spotIn = (x, z) => { const q = free(x, z); return [q.x, q.z]; };
  /* [x, z, weapon, health, facing] for each of them. purple: Kash's people, black: Vance's */
  const gang = (M, L, look, hp, state) => L.map(([x, z, weapon, h, a], i) => { const q = free(x, z); return M.foe(Object.assign({ x: q.x, z: q.z, h: a || 0, hp: h || hp || 80, weapon: weapon || null, state: state || 'hostile' }, look(i, x, z))); });
  const purple = (M, L, state) => gang(M, L, () => ({ crew: 'south' }), 80, state);
  const black = (M, L, hp, state) => gang(M, L, (i, x, z) => ({ look: Object.assign(G.PEOPLE.randomLook(G.rng(Math.round(x * 3 + z * 7)), { fem: false }), { top: i % 2 ? 'puff' : 'hood', shirt: col('#17181b'), bag: null, hs: i % 3 ? 'h_bean' : 'h_short', cap: col('#101113') }) }), hp, state);
  /* make sure there is something to shoot with. Somebody who already carries a long gun gets rounds for that one */
  function need(M, k, n) { const I = G.combat.inv, W = G.combat.W, old = W[k].long && G.combat.ORDER.find(q => q !== k && I.owned[q] && W[q].long && !W[q].rocket); if (old) { k = old; n = Math.min(n, W[k].mag * 5); } const have = (I.ammo[k] || 0) + (I.mag[k] || 0); if (!I.owned[k] || have < n) G.combat.give(k, Math.max(0, n - have), true); if (!I.owned[I.cur] || W[I.cur].melee) I.cur = k; }
  /* a long gun for one job: what you carried before comes back afterwards */
  function lend(M, k, n) { const I = G.combat.inv, W = G.combat.W; if (M.kit.had === undefined) M.kit.had = G.combat.ORDER.find(q => q !== k && I.owned[q] && W[q].long) || null; G.combat.give(k, Math.max(0, n - (I.ammo[k] || 0) - (I.mag[k] || 0)), true); I.cur = k; }
  const vest = () => { const c = G.combat.st; c.armor = Math.max(c.armor, 80); };
  function back(M, k) { const I = G.combat.inv, h = M.kit.had; if (!h) return false; I.owned[k] = false; I.owned[h] = true; if (I.cur === k) I.cur = h; return true; }

  const owe = v => { const d = data(); d.debt = Math.max(0, d.debt - v); return 'Debt: $' + d.debt.toLocaleString('en-US'); };
  const rios = (M, o) => M.cast.RIOS || M.actor('RIOS', Object.assign({ kind: 'dash' }, o));

  /* ---------- the missions ----------
     who: whoever has the job, spot: where they wait, inside: in which kind of building instead, call: what you hear on the phone
     when it comes up, brief: what the phone says about it. Stages are where a new try begins */
  const LIST = [
    /* =============== chapter one: rent due =============== */
    { id: 'dayone', name: 'Day One', chapter: 'ONE · RENT DUE', label: 'READ THE NOTE', spot: () => ({ x: home().x + 1.5, z: home().z + 1.9, h: 0 }), pay: 40, call: [['RIOS', 'Hey, it’s Rios. Go by your place when you can. Somebody left a note under your door.']], brief: 'There is a note under your door.', stages: [
      function* (M) {
        M.at(home().x + 3.6, home().z + 3.2);
        yield* M.card('<h4>A NOTE UNDER YOUR DOOR</h4><p>“You owe me $2,500. The deposit, the scooter, my patience. I want it by Sunday.”</p><p><em>Vance · Cash Express, Harbor Boulevard</em></p>', null, null, ['VANCE', 'You owe me twenty-five hundred dollars. The deposit, the scooter, my patience. I want it by Sunday.']);
        data().her = (yield* M.card('<h4>RIOS IS CALLING</h4><p>“Come outside. I’m downstairs.”</p><p><em>Who is Rios to you?</em></p>', ['She’s my girl', 'He’s my day one'])) === 0;
        M.spot(233.4, 185.6, HP - .3); const r = M.actor('RIOS', { x: 235.3, z: 186.1, h: -HP, kind: 'dash', bike: [236.8, 185.2, 2.6] });
        yield* M.talk([
          ['RIOS', her() ? 'There you are. I’ve been out here ten minutes, baby.' : 'There he is. I’ve been out here ten minutes, bro.', 'wide'],
          ['ME', 'You see what Vance slid under my door?'],
          ['RIOS', 'Twenty-five hundred by Sunday? He slid one just like it under half this building.'],
          ['ME', 'I’ve got a scooter. That’s about it.', 'close'],
          ['RIOS', 'Then it’s a good thing you’ve got me.' + (her() ? '' : ' Day one, remember?')],
          ['RIOS', 'Days, you deliver. Nights, we’ll figure something out. But you ride like you’re scared of that thing.'],
          ['RIOS', 'Come on. I’ll show you how people get around out here. Keep up.', 'close']
        ], { now: true, remount: true });
        r.bike = null; P().mode = 'ride'; G.camJump = true; M.send(r, M.road([[3, 3], [1, 3]], [[236, 188], [240, 204], [240, 219], [232, 228]], [[77.4, 220], [77.4, 209], [69, 203.6], [58, 203], [51, 202.4]]), { how: 'lead', top: 7.5 });
        M.line('RIOS', 'Boulevard first. Stay off the sidewalk, people get mad.'); let n = 0;
        yield* M.until(() => r.done && M.near(r, 10), { o: r, label: 'Follow Rios', info: () => M.near(r, 46) ? 'Stay close' : He() + ' is waiting for you', each: () => {
          if (n === 0 && r.ride.s > 95) { n = 1; M.line('RIOS', 'See the cameras on those doors? Every drop you make, remember what you see.'); } if (n === 1 && r.ride.s > 190) { n = 2; M.line('RIOS', 'Through the park. A police car can’t follow you in here.'); } } });
      },
      function* (M) {
        M.at(57, 203, -HP, 'ride'); const r = rios(M, { x: 50, z: 202.4, h: -HP }), T = G.tricks.st; M.still(r);
        yield* M.talk([['RIOS', 'This is where I learned. Go ahead, show me something.', 'wide'], ['ME', 'Here? People are looking.'], ['RIOS', 'So give them something to look at.', 'close']]);
        r.bike = [r.x + 1, r.z - .4, 1]; const s0 = T.score; M.clock(100, 'Rios got bored and left.'); yield* M.until(() => T.score - s0 >= 200, { x: 38, z: 202, label: 'Land tricks worth 200', info: () => Math.max(0, Math.round(T.score - s0)) + ' / 200 · flick the trick pad' }); M.clock(null);
        yield* M.talk([['RIOS', 'Okay. Okay! I see you.'], ['RIOS', 'Race you to Big Mama’s. The long way, around by the water. Loser buys.', 'close'], ['ME', 'You’re about to be broke too.']]);
      },
      function* (M) {
        M.at(63, 204.6, HP, 'ride', true); const r = rios(M); r.bike = null; M.send(r, M.road([[1, 2], [0, 2], [0, 0], [1, 0]], [[63, 202.4], [70, 202.6], [77.4, 194]], [[74.6, 112], [81, 122], [95, 110.4]]), { how: 'race', top: 9, hard: .98, hold: true });
        for (const q of ['3', '2', '1']) { G.hud.banner && G.hud.banner(q, ''); M.snd('tick', 6); const p = P(); for (let t = 0; t < .8; t += M.dt) { p.v = 0; if (M.auto) break; yield; } } G.hud.banner && G.hud.banner('GO', '', true); M.snd('chime', 1); r.ride.hold = false;
        const won = yield* race(M, r, [[77, 160], [2, 152], [1, 3], [75, 2], [93, 110]], 'Beat Rios'); M.kit.won = won;
        { let t = 0; yield* M.until(() => r.done || !won || (t += M.dt) > 4, { o: r, label: 'Big Mama’s Wings', info: 'You won. Wait for ' + him() }); }
        M.still(r); M.actor('MINA', { x: mama().x + .2, z: mama().z + 1.7, h: 0, act: { cross: 1 } }); if (hyp(P().x - mama().x, P().z - mama().z) > 14 || hyp(P().x - mama().x, P().z - mama().z) < 3.4) { P().x = mama().x + 1.4; P().z = mama().z + 7.4; } if (hyp(r.x - P().x, r.z - P().z) > 5) { const q = free(P().x + 1.7, P().z + .4); r.x = q.x; r.z = q.z; }
        yield* M.talk([['RIOS', won ? 'You cheated. I don’t know how, but you cheated.' : 'And that’s lunch on you. Again.', 'two'], ['RIOS', 'This is Mina’s place. She hates the app more than I do. She’ll have work for you.'], ['RIOS', her() ? 'I’ve got a double tonight. Don’t do anything stupid without me.' : 'I’ve got a double tonight. Don’t do anything dumb without me.', 'close'], ['ME', 'No promises.']], { remount: true });
        if (won) { M.pay(40); M.note('Beat Rios'); } M.send(r, M.road([[1, 1], [2, 1]], [[r.x, r.z], [86, 122], [77.4, 112]]), { how: 'cruise', top: 8, stop: false });
      }
    ] },

    { id: 'hotplate', name: 'Hot Plate', chapter: 'ONE · RENT DUE', who: 'MINA', spot: () => ({ x: mama().x + .2, z: mama().z + 1.7, h: 0 }), pay: 95, call: [['MINA', 'This is Mina, from Big Mama’s. Rios says you’re not useless. Come by.']], brief: 'Mina at Big Mama’s Wings has three orders and no driver.', stages: [
      function* (M, k) {
        const s = this.spot(); M.at(s.x, s.z + 2.6, PI); M.actor('MINA', { x: s.x, z: s.z, h: 0, face: true });
        yield* M.talk([
          ['MINA', 'You’re the one Rios talks about. You ever on time?', 'two'], ['ME', 'Every time.'],
          ['MINA', 'Good. Three orders and no driver. The app takes thirty percent and sends me whoever’s asleep.'],
          ['MINA', 'Marcus at the barbershop. The night clerk at the gas station on Cedar. And the church. Pastor’s feeding forty people today.'],
          ['MINA', 'It’s hot right now. It gets there hot. And don’t wear it.', 'close']
        ], { me: [s.x, s.z + 1.7, PI] });
        M.actor('BARBER', { x: 190.6, z: 71.6, h: 0, face: true }); M.actor('CLERK', { x: 333, z: 101.6, h: 0, face: true }); M.actor('PASTOR', { x: 398.6, z: 51.4, h: 0, face: true });
        let hot = 1, cr = P().crashes; const each = dt => { hot -= dt / 180; if (P().crashes !== cr) { cr = P().crashes; hot -= .2; M.line('ME', 'Come on, stay on the thing...'); } M.bar('food', 'FOOD', hot, hot < .3 ? 'bad' : 'hot'); }, bad = () => hot <= 0 ? 'The food is ruined.' : null, info = () => hot > .6 ? 'Still hot' : hot > .3 ? 'Getting cold' : 'Hurry!';
        M.line('MINA', 'If you fall with my chicken, keep riding. I don’t want to see you.');
        yield* M.go(190.6, 73.4, 'Marcus · Fresh Cutz', { r: 5, info, each, bad }); M.line('BARBER', 'That’s what I’m talking about. You need a line-up, by the way.'); M.snd('pop', .6);
        yield* M.go(333, 104, 'Night clerk · Gas station', { r: 5, info, each, bad }); M.line('CLERK', 'I have been smelling this since you turned the corner.'); M.snd('pop', .6);
        yield* M.go(398.6, 54.5, 'Pastor Reed · The church', { r: 5, info, each, bad }); M.bar('food'); k.hot = hot; if (hot > .55) M.pay(35);
      },
      function* (M, k) {
        M.at(398.6, 55, PI, 'ride'); const pa = M.cast.PASTOR || M.actor('PASTOR', { x: 398.6, z: 51.4, h: 0 }), kid = M.actor('KID', { x: 391, z: 58, h: HP });
        yield* M.talk([['PASTOR', 'Bless you, son. Set the last tray right there on the, uh...', 'two'], { run: () => { kid.x = 396.2; kid.z = 57.2; kid.h = -HP; } }, ['PASTOR', 'Hey! Young man! Those are for the...', 'close'], ['ME', 'He’s got the tray. I’ll get it back.', 'close']]);
        kid.x = 386; kid.z = 61.6; kid.h = -HP; yield* chase(M, kid, [[380, 64], [375, 66], [373, 82], [362, 90], [350, 124], [324, 132], [306, 120], [306, 92], [340, 90], [362, 100]], 'Catch the kid');
        const c = yield* M.talk([['KID', 'Okay! Okay. You ride like a crazy person, you know that?', 'over'], ['ME', 'That’s church food, man.'], ['KID', 'My little sister hasn’t eaten since school. I was gonna bring the tray back.', 'close'], { choice: ['“Hand it over.”', '“Keep it. Take her two.”'], key: 'kid' }, a => ['KID', a ? 'For real? ...What’s your name?' : 'Whatever, man.'], a => a ? ['ME', 'Doesn’t matter. Get her home.', 'close'] : null]);
        kid.act = {}; M.walk(kid, kid.x + 14, kid.z + 6, c ? 3.4 : 2); if (c) { data().kid = true; M.note('Somebody will remember that'); }
        yield* M.go(398.6, 55.5, 'Back to the church', { r: 6 }); void pa;
        yield* M.talk([['PASTOR', c ? 'Where’s the tray?' : 'You got it back. In one piece, even.', 'two'], ['ME', c ? 'It went to somebody who needed it.' : 'Mostly.'], ['PASTOR', c ? 'Then it got where it was going. Tell Mina I said so.' : 'Tell Mina you’re hired. That’s not me asking.', 'close']]);
      }
    ] },

    { id: 'latefee', name: 'Late Fee', chapter: 'ONE · RENT DUE', who: 'VANCE', inside: 'pawn', spot: () => pawn(), pay: 0, call: [['VANCE', 'It’s Vance. I heard you’ve got legs under you now. Come see me. Bring the scooter.']], brief: 'Vance wants to see you at Cash Express. It’s about what you owe.', stages: [
      function* (M) {
        const d = pawn(); M.at(d.x, d.z + 1.6, PI);
        yield* M.talk([
          ['VANCE', 'So you can read.', 'over'], ['ME', 'You said Sunday.'],
          ['VANCE', 'I did. Did I say you couldn’t work some of it off early?', 'over'],
          ['VANCE', 'There’s a rider. Pike. Yellow hoodie, big mouth. He borrowed a case from me and he thinks I forgot.', 'close'],
          ['VANCE', 'He sits at the gas station on Oak every day like it’s his job. Bring me my case and I take five hundred off.'],
          ['ME', 'And if he doesn’t want to give it up?'], ['VANCE', 'Then I guess you find out how fast that thing goes.', 'close']
        ]);
      },
      function* (M, k) {
        const d = pawn(); M.at(d.x + 4, d.z - .4, HP, 'walk'); if (G.inside.on) yield* M.until(() => !G.inside.on, { x: 127.5, z: 264.6, label: 'Find Pike', info: 'The gas station on Oak' });
        const pk = M.actor('PIKE', { x: 127.5, z: 264.6, h: .4, kind: 'street', bike: [128.8, 264, 1.2], act: { phone: 1 } });
        yield* M.until(() => M.near(pk, 11), { o: pk, label: 'Find Pike', info: 'The gas station on Oak' });
        yield* M.talk([['PIKE', 'Vance sent YOU? Tell him I’m on a break!', 'low'], ['PIKE', 'A long one!', 'close']], { now: true, remount: true });
      },
      function* (M, k) {
        M.at(118, 280, .8, 'ride'); let pk = M.cast.PIKE || M.actor('PIKE', { x: 127.5, z: 264.6, h: .4, kind: 'street' }); pk.bike = null; pk.act = {}; P().mode = 'ride'; k.pp = P().crashes;
        { const lap = [[2, 4], [2, 5], [1, 5], [1, 6], [0, 6], [0, 4], [1, 4]]; M.send(pk, M.road([...lap, ...lap, ...lap], [[128, 266], [139, 276], [150.6, 285]]), { how: 'flee', top: 10 }); } pk.v = 4; M.line('PIKE', 'You’re not gonna catch me on THAT!');
        yield* grab(M, pk, 'Catch Pike'); M.still(pk); pk.down = true; pk.prone = true; pk.dn = 0; M.snd('crash', .7); if (G.fx) G.fx.dust(pk.x, pk.y, pk.z, 14, 1.4); const X = pk.x, Z = pk.z; pk.bike = [X + 1.4, Z + .6, 1.9]; k.x = X; k.z = Z;
      },
      function* (M, k) {
        const X = k.x || 150, Z = k.z || 330; M.at(X + 3, Z + 3, 0, 'ride'); if (!M.cast.PIKE) { const pk = M.actor('PIKE', { x: X, z: Z, down: true, prone: true, dn: 1 }); pk.bike = [X + 1.4, Z + .6, 1.9]; } const it = M.item({ x: X + .4, z: Z + 1.5, mesh: 'case' }); M.line('PIKE', 'Ow. Ow! ...COUSINS! He’s right here!');
        for (let i = 0; i < 3; i++) { const a = i * 2.1 + .5, q = free(X + Math.sin(a) * 15, Z + Math.cos(a) * 15); M.foe({ x: q.x, z: q.z, h: a + PI, hp: 74 + i * 8, weapon: null, look: Object.assign({}, G.PEOPLE.randomLook(G.rng(91 + i * 7), { fem: false }), { top: 'hood', shirt: col('#8a6a14') }) }); }
        yield* M.clear('Pike’s cousins', { info: () => M.up().length + ' left · hop off and fight' }); M.line('PIKE', 'Take it! Take the case. It’s ugly anyway.'); yield* M.take(it, 'Grab the case'); M.snd('pop', .7);
      },
      function* (M) {
        const d = pawn(); M.at(d.x + 4, d.z - .4, -HP, 'ride'); yield* M.enter(d, 'Bring it to Vance'); yield* M.counter('Give Vance the case', d);
        yield* M.talk([['VANCE', 'There she is. He scratch it?', 'over'], ['ME', 'He scratched himself.'], ['VANCE', 'Ha. Five hundred off. Look at that, we’re doing business.', 'close'], ['VANCE', 'You’re quick, and you don’t ask what’s in the case. I like both of those. Two thousand to go.']]);
        M.note(owe(500));
      }
    ] },

    /* =============== chapter two: the side door =============== */
    { id: 'eyeson', name: 'Eyes On', chapter: 'TWO · THE SIDE DOOR', who: 'RIOS', spot: () => ({ x: 45.5, z: 283.5, h: 0 }), hour: 17, pay: 60, call: [['RIOS', 'I heard about Vance. Two thousand is a lot of chicken. I’ve got an idea, meet me at Krown Burger.']], brief: 'Rios has an idea that pays better than chicken. Krown Burger, on Oak.', stages: [
      function* (M) {
        const s = this.spot(); M.at(s.x, s.z + 2.4, PI); M.hour(17); M.actor('RIOS', { x: s.x, z: s.z, h: 0, kind: 'dash', bike: [s.x + 1.8, s.z - .4, 2.7] });
        yield* M.talk([
          ['RIOS', 'You know what I like about this job? Nobody looks at a delivery rider.', 'two'], ['ME', 'You’ve been thinking again.'],
          ['RIOS', 'There’s a man who sells watches out of his house. Big ones. No store, no receipts. He leaves his shift right about now.'],
          ['ME', 'And how do you know about a man like that?'], ['RIOS', 'Somebody told me. Does it matter?', 'close'],
          ['RIOS', 'White SUV. Follow it home, and stay far enough back that you’re just some guy on a scooter.']
        ], { me: [s.x, s.z + 1.7, PI] });
      },
      function* (M, k) {
        M.at(36, 298, HP, 'ride'); const c = M.car({ type: 'suv', color: '#e9e9e6', from: [0, 4], to: [1, 4], t: 58, speed: 7, mark: 'tail', route: [[1, 4], [1, 5], [2, 5], [2, 6], [3, 6], [3, 7], [4, 7], [5, 7]], stop: [house().x, C().zs[7]] }); c.onHit = () => M.fail('You were supposed to follow him, not fight him.');
        M.line('RIOS', 'That’s him, turning onto Oak. Go.'); yield* tail(M, c, 'Follow the white SUV', { near: 12, far: 74 }); k.car = c; M.line('RIOS', 'He’s parking. Fifth block of Ash. That’s the one.');
      },
      function* (M, k) {
        const h = house(), w = h.ways.back, q = k.car; M.at(h.x - 24, C().zs[7] + 8, 0, 'ride'); M.line('RIOS', 'Now take some pictures. The front, the back, and that car.');
        yield* snap(M, [[q ? q.x : h.x, .9, q ? q.z : C().zs[7], 'The car', 'Got it. Same plate every time, then we know when he’s out.'], [h.ways.front.x + .9, 1.5, h.ways.front.z, 'The front door', 'Camera on the doorbell. So, not the front.'], [w.x, 1.3, w.z, 'The back door', 'An old lock and no light. I love this man.', 15]]);
        const f = M.foe({ x: w.x, z: w.z, h: PI, hp: 90, weapon: null, look: Object.assign(G.PEOPLE.randomLook(G.rng(517), { fem: false }), { top: 'tee', shirt: col('#d9d6cc'), bag: null }) }); f.say = 0; M.line('RIOS', 'He’s coming out! Go, go, go!');
        yield* M.until(() => hyp(P().x - h.x, P().z - h.z) > 62 || f.out, { x: h.x, z: h.z - 80, label: 'Get away from the house', bare: true, info: () => Math.round(hyp(P().x - h.x, P().z - h.z)) + ' of 62 m away', col: [1, .3, .2] });
        M.line('RIOS', 'Did he see your face?'); M.line('ME', 'He saw a delivery rider.'); M.line('RIOS', 'Ha! Tonight, then. Half past one.'); yield* M.wait(7);
      }
    ] },

    { id: 'backdoor', name: 'Back Door', chapter: 'TWO · THE SIDE DOOR', who: 'RIOS', spot: () => ({ x: 247.4, z: 339.6, h: 0 }), hour: 1.5, pay: 0, call: [['RIOS', 'Half past one. The court behind the projects. Wear something dark.']], brief: 'The house on Ash, at night. Rios keeps watch, you go in.', stages: [
      function* (M, k) {
        const s = this.spot(); M.at(s.x, s.z + 2.4, PI); M.hour(1.5); const r = M.actor('RIOS', { x: s.x, z: s.z, h: 0, kind: 'dash', bike: [s.x + 1.7, s.z - .5, 2.8] });
        yield* M.talk([
          ['RIOS', 'He works nights this week. Nobody home till six.', 'two'], ['ME', 'And if somebody is home?'], ['RIOS', 'Then we’re two people who got the wrong address.'],
          ['RIOS', 'The watches are in a case in the bedroom. Quiet hands. If you hear me, you leave.', 'close'], ['ME', 'And if I don’t hear you?'], ['RIOS', 'Then it’s going great.', 'close']
        ], { me: [s.x, s.z + 1.7, PI], remount: true });
        const h = house(); r.bike = null; M.trail(r, 3.4, .8); P().mode = 'ride'; k.bag = G.lick.st.bag.slice(); G.lick.st.bag = [];
        yield* M.go(h.x + 13, C().zs[7] - 8, '517 Ash Street', { r: 9, info: 'Quietly' });
        M.still(r); r.face = { x: h.x, z: C().zs[7] }; M.line('RIOS', 'I’m staying out here. Go around the back.');
      },
      function* (M, k) {
        const h = house(), w = h.ways.back, L = G.lick; M.at(h.x + 13, C().zs[7] - 8, PI); if (!M.cast.RIOS) M.actor('RIOS', { x: h.x + 14, z: C().zs[7] - 9, h: HP, kind: 'dash', bike: [h.x + 15.4, C().zs[7] - 9.4, 1.4] }); L.st.bag = []; const out = L.st.done[h.id]; delete L.st.done[h.id]; void out; k.top = 0;
        const plan = () => { if (!L.plan && !L.inside) L.start({ id: h.id, way: 'back', eyes: true }); }; plan(); if (M.auto) k.skip = true;
        yield* M.until(() => L.inside, { x: w.x, z: w.z, label: 'The back door', info: 'On foot · pick the lock', each: plan, bad: () => G.combat.st.wanted ? 'The police showed up before you got in.' : null });
        const j = L.job, CASE = 'Case of watches'; j.who = false; j.bed = null; j.loot = j.loot.filter(q => q.id !== 'watch' && q.id !== 'jewels'); j.loot.push(Object.assign({}, L.LOOT.watch, { id: 'watch', n: CASE, v: 900, s: 2, t: 1.7, noise: 7, gone: 0, gold: true })); M.toast('The case of watches is on the dresser in the bedroom. It glows gold.', 'info'); M.line('RIOS', 'Talk to me. Actually, don’t.'); let n = 0;
        yield* M.until(() => !L.inside, { x: G.inside.X0 + L.LOOT.watch.at[0], z: L.LOOT.watch.at[2], label: 'Take the case of watches', info: () => L.st.bag.some(q => q.n === CASE) ? 'Got it. Get out' : 'In the bedroom', each() { const o = L.job; if (!o) return; k.top = Math.max(k.top, o.noise); const got = L.st.bag.some(q => q.n === CASE); if (n === 0 && o.t > 14) { n = 1; M.line('RIOS', 'Car. Stay still... okay, it kept going.'); } if (n < 2 && got) { n = 2; M.line('ME', 'There’s a photo in here. It’s Vance, with some guy in purple.'); M.line('RIOS', 'What? ...Just get out of there.'); const g = M.goal(); void g; } if (n < 3 && o.alarm) { n = 3; M.line('RIOS', 'Everybody heard that. Get out, get out!'); } } });
        if (!L.st.bag.some(q => q.n === CASE)) { M.fail('You left without the watches.'); yield; }
      },
      function* (M, k) {
        const d = pawn(), h = house(); M.at(h.x + 13, C().zs[7] - 6, HP, 'ride'); const r = rios(M, { x: h.x + 14, z: C().zs[7] - 9 }); r.face = null; if (hyp(r.x - P().x, r.z - P().z) < 60) M.trail(r, 3.4, .8); else M.off('RIOS'); M.line('RIOS', k.top < 60 ? 'You’re a ghost. Vance never sleeps, take it to him now.' : 'Next time, maybe don’t use a drum kit. Vance never sleeps, take it to him.');
        yield* M.go(d.x + 2, d.z + .5, 'Cash Express · Harbor', { r: 9, clean: true, info: 'Vance is always open' }); yield* M.enter(d, 'Show Vance the watches'); yield* M.counter('Show Vance the watches', d);
        yield* M.talk([['VANCE', 'Two in the morning. I like a man who can’t sleep.', 'over'], ['ME', 'I don’t have the paperwork for these.'], ['VANCE', 'Neither did he.', 'close'], ['ME', 'You know him?'], ['VANCE', 'I know everybody. Eight hundred off what you owe. You’re almost a free man.'], ['VANCE', 'And stay off the south side for a few days. Just a feeling I have.', 'close']]);
        const L = G.lick.st; L.bag = (k.bag || []).concat(L.bag.filter(q => q.n !== 'Case of watches')); M.note(owe(800)); if (k.top < 60) { M.pay(120); M.note('Nobody heard a thing'); }
      }
    ] },

    { id: 'wrongblock', name: 'Wrong Block', chapter: 'TWO · THE SIDE DOOR', who: 'RIOS', label: 'HELP RIOS', far: true, spot: () => ({ x: 38, z: 428, h: 0 }), pay: 150, call: [['RIOS', 'Hey. HEY. They’re all around me. The Slab, on Elm. Don’t call anybody, just...'], ['ME', 'Rios? Rios!']], brief: 'Rios is in trouble at The Slab, on Elm Street.', stages: [
      function* (M) {
        M.at(38, 431, PI); M.calm(); const r = M.actor('RIOS', { x: 38, z: 416.4, h: 0 }), ka = M.actor('KASH', { x: 40.2, z: 417.4, h: -.5 }); purple(M, [[35.2, 416.6, null, 78], [37.2, 413.8, null, 84], [41.4, 414.6, 'knife', 74]], 'idle');
        yield* M.talk([
          ['KASH', 'You know what a watch is for? It tells you how much time you’ve got left.', 'wide'], ['RIOS', 'I don’t know anything about any watches.', 'close', 'KASH'], ['ME', 'Let ' + him() + ' go. It was me.', 'over', 'KASH'],
          ['KASH', 'Look at this. He just says it.', 'close'], ['KASH', 'Who told you about that house? ...Never mind. I already know who.'], ['KASH', 'Break the scooter. Then break him.', 'close']
        ], { me: [38, 421.6, PI], main: 'KASH', remount: false });
        r.act = {}; M.walk(r, 28, 408, 4.6); M.walk(ka, 52, 419, 2.6); M.wake(); M.line('RIOS', 'Watch the one with the knife!'); yield* M.clear('Kash’s people', { info: () => M.up().length + ' left · punch, guard, repeat' });
      },
      function* (M) {
        M.at(38, 424, PI); M.calm(); const r = rios(M, { x: 28, z: 408, kind: 'dash' }), ka = M.cast.KASH || M.actor('KASH', { x: 52, z: 419, h: -HP });
        yield* M.talk([['KASH', 'Okay. That was the polite version.', 'low'], { run: () => purple(M, [[48, 399, 'pistol', 80], [52, 408, 'pistol', 80], [24, 397, 'pistol', 80], [51, 425, 'smg', 74], [38, 394, 'pistol', 84]], 'idle') }, ['KASH', 'Kill them both. I’ve got dinner.', 'close']], { me: [38, 421.6, HP], main: 'KASH' });
        ka.to = null; M.walk(ka, 58, 434, 5); r.act = { crouch: 1 }; const t = M.actor('TRE', { x: 40, z: 452, h: PI, kind: 'street', gun: null }); M.send(t, [[40, 452], [39, 440], [36, 431], [33.6, 425.4]], { how: 'cruise', top: 11 }); M.line('TRE', 'Hey! New guy! Catch!'); vest(); M.give('pistol', 60); M.toast('Tre threw you a pistol. AIM locks on, FIRE shoots, DUCK hides you behind cars and walls.', 'info'); M.wake(); let on = false;
        yield* M.clear('Kash’s people', { info: () => M.up().length + ' left · stay behind something', each() { if (t.done && !on) { on = true; M.still(t); t.gun = 'pistol'; t.bike = [t.x + 1.1, t.z + .3, 2.2]; t.skill = .4; } if (hyp(ka.x - 58, ka.z - 434) < 2) M.off('KASH'); } });
      },
      function* (M) {
        M.at(36, 422, PI); M.calm(); M.off('KASH'); const t = M.cast.TRE || M.actor('TRE', { x: 33.6, z: 425.4, h: PI }), r = rios(M, { x: 28, z: 408 }); M.still(t); M.still(r); t.gun = null; r.act = {}; Object.assign(r, { x: 35.2, z: 418.2 }); Object.assign(t, { x: 38, z: 417.6 });
        yield* M.talk([['TRE', 'You’re welcome.', 'two'], ['ME', 'Who are you?'], ['TRE', 'Tre. Northside. I’ve been watching him buy up the south end one corner at a time.'], ['RIOS', 'He knew, didn’t he? About the house.', 'close', 'TRE'], ['TRE', 'Kash? Somebody handed him your name. Ask yourself who got paid twice.', 'close'], ['TRE', 'Keep the pistol. Come find me at the court on Pine when you’re done shaking.', 'close']], { me: [37, 420.2, PI] }); M.note('You keep the pistol');
      }
    ] },

    /* =============== chapter three: colors =============== */
    { id: 'work', name: 'Put In Work', chapter: 'THREE · COLORS', who: 'TRE', spot: () => ({ x: 49.6, z: 200.6, h: HP }), hour: 21, pay: 300, call: [['TRE', 'It’s Tre. The court on Pine. Bring that pistol I gave you.']], brief: 'Tre wants to answer Kash. The court on Pine.', stages: [
      function* (M) {
        const s = this.spot(); M.at(s.x + 2.4, s.z, -HP); M.hour(21); M.actor('TRE', { x: s.x, z: s.z, h: HP, kind: 'street', bike: [s.x - 1.2, s.z + 1.4, .6] });
        yield* M.talk([
          ['TRE', 'Kash keeps his cars in a yard on Maple, out past Eighth. Purple. Every one of them.', 'two'], ['ME', 'So?'], ['TRE', 'So tonight they’re going to be black.', 'close'],
          ['TRE', 'Here’s the other thing. I’ve got room for one more. You ride with us, you’re never alone at three in the morning again.'],
          { choice: ['“I’m in.”', '“I ride for myself.”'], key: 'join' }, a => ['TRE', a ? 'Respect. Then I pay you like a stranger, up front.' : 'Then stand up straight. You’re Northside now.', 'close'],
          ['TRE', 'Six of these. Count to two and be somewhere else.']
        ], { me: [s.x + 1.8, s.z, -HP] });
        data().north = M.kit.join === 0; if (!data().north) M.pay(150); M.give('grenade', 6); M.toast('Grenades: AIM shows where it lands, THROW lets go. Two seconds.', 'info');
        yield* M.go(543, 74.5, 'The yard on Maple', { r: 13, stop: false, info: 'Kash’s cars are there' });
      },
      function* (M, k) {
        M.at(543, 80, PI, 'ride'); M.calm(); vest(); const cars = [[552.4, 47.6, .1], [563.2, 58.4, 1.5], [530, 46.4, 1.45]].map(([x, z, ry]) => M.parked({ type: 'suv', color: '#4a1a7a', x, z, ry, mark: 'burn' })); M.give('grenade', Math.max(0, 5 - (G.combat.inv.ammo.grenade || 0) - (G.combat.inv.mag.grenade || 0)));
        purple(M, [[547, 60, 'pistol', 74, 0], [558, 51, 'pistol', 74, 2], [536, 48, 'smg', 74, 1.2], [566, 63.5, 'pistol', 74, -.4]], 'idle'); let seen = false; const left_ = () => cars.filter(c => !c.gone);
        yield* M.until(() => !left_().length, { x: 552, z: 50, label: 'Burn the purple cars', ring: false, col: [1, .4, .1], info: () => (3 - left_().length) + ' / 3', each() { const n = left_().sort((a, b) => hyp(a.x - P().x, a.z - P().z) - hyp(b.x - P().x, b.z - P().z))[0], g = M.goal(); if (n && g) { g.x = n.x; g.z = n.z; } if (!seen && (left_().length < 3 || M.foes.some(f => f.out || f.state === 'hostile') || M.foes.some(f => hyp(f.x - P().x, f.z - P().z) < 12))) { seen = true; M.wake(); M.line('TRE', 'They see you. Make it quick!'); } const I = G.combat.inv; if (!(I.ammo.grenade > 0) && !(I.mag.grenade > 0) && !G.boom.nades.length && left_().length) { M.give('grenade', 2); } } });
        M.calm(false); M.line('TRE', 'Hahaha! I can see that from HERE!'); M.heat(62);
      },
      function* (M) {
        M.at(543, 78, 0, 'ride'); if (!M.hot && !G.combat.st.wanted) M.heat(50); yield* M.shake('Lose the police'); M.line('TRE', data().north ? 'That’s how you say hello. Welcome to the family.' : 'That’s how you say hello. Your money’s good with me any time.'); yield* M.wait(3.5); if (data().north) M.note('You ride with Northside');
      }
    ] },

    { id: 'overwatch', name: 'Overwatch', chapter: 'THREE · COLORS', who: 'TRE', spot: () => ({ x: 508.6, z: 500, h: -HP }), hour: 16.6, pay: 450, call: [['TRE', 'Kash wants to talk. I don’t trust anybody who wants to talk. The yard on Ash, bring your eyes.']], brief: 'Kash asked Tre for a meeting. Tre wants somebody on the roof.', stages: [
      function* (M) {
        const s = this.spot(); M.at(s.x - 2.2, s.z, HP); M.hour(16.6); M.actor('TRE', { x: s.x, z: s.z, h: -HP });
        yield* M.talk([
          ['TRE', 'He wants to talk. Down there, in the open lot. Just him and me.', 'two'], ['ME', 'And you believe that?'], ['TRE', 'I believe he’s going to bring everybody he knows.', 'close'],
          ['TRE', 'You’ve got good hands. How are your eyes?'], ['TRE', 'It kicks. Breathe out first. If it goes bad, I need you to be the reason I get old.', 'close'], ['ME', 'No pressure.']
        ], { me: [s.x - 1.8, s.z, HP] });
      },
      function* (M) {
        M.at(506.4, 500, HP); M.calm(); M.hour(17); const T0 = [466, 486]; const t = M.cast.TRE || M.actor('TRE', { x: T0[0], z: T0[1] }); Object.assign(t, { x: T0[0], z: T0[1], h: -HP, hp: 100, gun: null, skill: .22, way: null }); M.still(t); lend(M, 'sniper', 65);
        yield* M.dark(() => { Object.assign(P(), { mode: 'walk', v: 0 }); P().perch = { x: 519.3, y: 10.62, z: 473 }; P().h = -HP; P().x = 519.3; P().z = 473; P().y = 10.62; G.camJump = true; }); M.toast('AIM to look through the scope, ZOOM to get closer, breathe, FIRE.', 'info'); M.line('TRE', 'Can you see me?'); M.line('ME', 'I can see what you had for lunch.');
        const wave = (L, w, hp) => { for (const [x, z, k] of L) { const f = M.foe({ x, z, h: 0, hp: hp || 90, weapon: k || w || 'pistol', crew: 'south', state: 'hunt' }); f.hunt = t; f.cool = 1.6 + Math.random() * 1.4; } }, bad = () => t.hp <= 0 ? 'Tre didn’t make it.' : null, each = () => { M.bar('tre', 'TRE', t.hp / 100, t.hp < 35 ? 'bad' : ''); if (t.hp > 0 && t.hp < 100) t.hp = Math.min(100, t.hp + M.dt * 1.5); }, clear = label => M.clear(label, { each, bad, info: () => M.up().length + ' left · keep Tre alive' });
        const ka = M.actor('KASH', { x: 447, z: 488, h: HP }); M.walk(ka, 456, 487, 1.4, HP); yield* M.until(() => !ka.to, { o: ka, label: 'Watch Kash', info: 'Do not shoot first', each, bad: () => null }); M.line('KASH', 'You came alone. That’s either brave or stupid.', 3); M.line('TRE', 'I was going to say the same thing.', 2.6); yield* M.wait(6); M.line('KASH', 'You burned my cars, Tre.', 2.4); yield* M.wait(2.6); M.line('KASH', 'Now!', 1.4);
        M.walk(ka, 440, 512, 5.2); t.gun = 'pistol'; t.act = {}; M.walk(t, 470.5, 482.6, 4); wave([[442, 470], [444, 500], [452, 511]]); yield* clear('Protect Tre'); M.off('KASH'); t.hp = Math.min(100, t.hp + 25); M.line('TRE', 'More of them, by the gate!');
        wave([[441, 462], [478, 512], [462, 460], [440, 505, 'smg']]); yield* clear('Protect Tre'); t.hp = Math.min(100, t.hp + 25); M.line('TRE', 'Who ARE these people?!'); wave([[441, 480, 'ar'], [443, 510], [490, 511], [466, 512], [445, 459, 'smg']], null, 110); yield* clear('Last ones'); M.bar('tre'); M.kit.tre = t.hp; if (t.hp > 60) { M.pay(100); M.note('Tre barely got touched'); }
        yield* M.dark(() => { P().perch = null; M.spot(475, 487.4, -HP, 'walk'); Object.assign(t, { x: 472.6, z: 487.2, h: HP, gun: null }); M.still(t); });
      },
      function* (M) {
        M.at(475, 487.4, -HP); M.calm(); const t = M.cast.TRE || M.actor('TRE', { x: 472.6, z: 487.2, h: HP }); t.gun = null; P().perch = null;
        yield* M.talk([['TRE', 'I counted twelve. TWELVE.', 'two'], ['ME', 'I wasn’t counting. I was busy.'], ['TRE', data().north ? 'You’re Northside till the sun burns out, you hear me?' : 'For a man who rides alone, you’re pretty good company.', 'close'], ['TRE', 'Kash had new guns. All of them, same crate. Somebody’s selling to him, and it’s the same somebody who sells to me.', 'close'], ['ME', 'Vance.'], ['TRE', 'You’ve got good eyes. Use them in that shop.']], { me: [475, 487.4, -HP] }); M.note(back(M, 'sniper') ? 'Tre kept the rifle, you kept yours' : 'You keep the rifle');
      }
    ] },

    { id: 'stormrun', name: 'Storm Run', chapter: 'THREE · COLORS', who: 'DEE', spot: () => ({ x: 338.4, z: 272.4, h: 0 }), hour: 22, pay: 220, call: [['DEE', 'Hi, this is Dee, a nurse at the hospital on Oak. Mina gave me your number. Please hurry.']], brief: 'Nurse Dee needs a rider who doesn’t mind the weather. The hospital, on Oak.', stages: [
      function* (M, k) {
        const s = this.spot(); M.at(s.x, s.z + 2.4, PI); M.hour(22); M.sky({ cover: 1, rain: 1, wet: 1 }); M.actor('DEE', { x: s.x, z: s.z, h: 0 });
        yield* M.talk([
          ['DEE', 'You’re Mina’s rider? Thank God. The ambulances can’t get down Birch, there’s a tree across the road.', 'two'], ['ME', 'What do you need?'],
          ['DEE', 'Three patients at home. This is their medication, and it has to stay cold. One of them is eighty-one and she lives alone.'], ['DEE', 'I can’t pay you what this is worth.', 'close'], ['ME', 'Pay me what it costs. Who’s first?']
        ], { me: [s.x, s.z + 1.7, PI] });
      },
      function* (M, k) {
        const H = a => C().houses.find(h => h.addr.startsWith(a)) || C().houses[3], L = [[H('226 Elm'), 'HALL', 'Mr. Hall', 'My wife is asleep. Tell the nurse she’s okay. Tell her thank you.'], [H('117 Birch'), 'JUNE', 'June', 'You came on THAT? In this?'], [H('110 Maple'), 'OLD', 'Mrs. Odom', null]]; M.at(338, 291, 0, 'ride'); M.sky({ cover: 1, rain: 1, wet: 1 }); M.clock(95, 'The medication got warm.'); M.line('DEE', 'Mr. Hall first, on Elm. Watch the wet paint on the road.');
        for (let i = 0; i < 3; i++) { const [h, id, n, say] = L[i], w = h.ways.front, fx = h.x - Math.sin(w.h) * 1.6, fz = h.z - Math.cos(w.h) * 1.6; M.actor(id, { x: w.x, z: w.z, y: w.y, fixed: true, h: w.h + PI }); if (i === 2) break; yield* M.go(fx, fz, n + ' · ' + h.addr, { r: 6.5, info: () => 'Rain. Brake early' }); M.line(id, say); M.snd('pop', .7); M.more(i === 0 ? 48 : 78); if (i === 1) M.line('DEE', 'Last one. Mrs. Odom, all the way up on Maple. Please.'); }
        const h = L[2][0], w = h.ways.front, fx = h.x, fz = h.z; yield* M.go(fx, fz, 'Mrs. Odom · ' + h.addr, { r: 6, info: 'Hurry' }); M.clock(null); k.h = h;
        yield* M.talk([['OLD', 'Oh, you’re soaked. Come under here before you wash away.', 'two'], ['ME', 'I’m okay, ma’am. This is from the hospital.'], ['OLD', 'My son used to ride like that. No jacket, no sense. He’s got a shop on Harbor now. He never comes by.', 'close'], ['ME', 'A shop?'], ['OLD', 'He was such a careful boy. Wrote everything down in a little red book. Who owed him a marble.', 'close'], ['OLD', 'If you ever see my Vance, tell him his mother keeps a plate warm.', 'close'], ['ME', '...Yes, ma’am.', 'close']], { me: [h.x, h.z, w.h], hold: true });
        data().mother = true; M.sky({ cover: .8, rain: .25, wet: 1 });
      }
    ] },

    /* =============== chapter four: on the record =============== */
    { id: 'record', name: 'On the Record', chapter: 'FOUR · ON THE RECORD', who: 'BELL', spot: () => ({ x: 256, z: 268, h: 0 }), hour: 14, pay: 0, call: [['BELL', 'This is Officer Bell, Harbor precinct. You’re not in trouble. Come by anyway.']], brief: 'Officer Bell would like a word. The police station, on Oak.', stages: [
      function* (M, k) {
        const s = this.spot(); M.at(s.x, s.z + 2.6, PI); M.calm(); M.hour(14); M.actor('BELL', { x: s.x, z: s.z, h: 0 });
        yield* M.talk([
          ['BELL', 'You ride past this building eleven times a day. I counted.', 'two'], ['ME', 'Is that a crime?'], ['BELL', 'No. Three burning cars is a crime. A man on a roof with a rifle is a crime. You want to see the pictures?', 'close'],
          ['BELL', 'It’s called RICO. It means I don’t have to catch you doing anything. I just have to catch you standing next to them.'], ['ME', 'What do you want?', 'close'],
          ['BELL', 'Not you. Vance. He keeps a red book. Everybody who owes him, everybody he sells to. Wear this for one night, and your folder gets lost.'],
          { choice: ['“Give me the wire.”', '“I just deliver food.”'], key: 'wire' }, a => ['BELL', a ? 'Then your folder goes to the courthouse tonight, in a van, with everybody else’s. Drive safe.' : 'Nine o’clock, the yard on Birch, past Eighth. He’s meeting Kash. Get close, and don’t get seen.', 'close']
        ], { me: [s.x, s.z + 1.8, PI] }); data().wire = k.wire === 0;
      },
      function* (M, k) {
        if (data().wire) yield* wire(M, k); else yield* evidence(M, k);
      },
      function* (M, k) {
        if (data().wire) { M.at(543, 446, PI, 'ride'); M.line('BELL', 'I got every word. Go home. And watch who you call a friend.'); yield* M.go(505 + 1.5, 420, 'Get out of there', { r: 12, stop: false, info: 'Quietly' }); M.pay(150); M.note('Your folder got lost'); yield* M.wait(3); }
        else { const p = P(); M.at(p.x > -1500 ? p.x : 330, p.x > -1500 ? p.z : 240, p.h, 'ride'); if (!G.combat.st.wanted) M.heat(88); yield* M.shake('Lose the police'); M.line('TRE', 'I can see the smoke from Pine. You’re out of your mind. I love it.'); M.note('No folder, no case'); M.pay(100); yield* M.wait(4); }
      }
    ] },

    { id: 'sunset', name: 'Sunset', chapter: 'FOUR · ON THE RECORD', who: 'RIOS', spot: () => ({ x: -11.6, z: 64, h: HP }), hour: 17.6, pay: 0, quiet: true, call: [['RIOS', 'Put everything down for an hour. I want to show you something. The water, end of Cedar.']], brief: 'Rios wants an hour of your time, with nothing in it. The promenade at the end of Cedar.', stages: [
      function* (M) {
        const s = this.spot(); M.at(s.x + 2.4, s.z, -HP); M.calm(); M.hour(17.62); M.sky({ cover: .34, rain: 0 }); const r = M.actor('RIOS', { x: s.x, z: s.z, h: HP, kind: 'dash', bike: [s.x + .4, s.z + 1.8, .2] });
        yield* M.talk([['RIOS', 'You came. I thought you’d be busy.', 'two'], ['ME', 'I am busy. I’m here.'], ['RIOS', 'No phones, no orders. Just ride next to me until the road ends.', 'close']], { me: [s.x + 1.8, s.z, -HP], remount: true });
        P().mode = 'ride'; r.bike = null; M.send(r, [[-13.2, 68], [-13.2, 180], [-13.2, 300], [-13.2, 330]], { how: 'lead', top: 5.6 }); let n = 0; const say = ['When I moved here I rode this every night. I didn’t know anybody.', 'I used to count the boats and guess where they were going.', 'You know what’s funny? I never once saw one come back.', 'Okay. This is it. Stop here.'];
        yield* M.until(() => r.done && M.near(r, 8), { o: r, label: 'Ride with Rios', info: () => M.near(r, 30) ? '' : He() + ' is waiting for you', each() { if (n < 3 && r.ride.s > 24 + n * 74 && M.near(r, 34)) M.line('RIOS', say[n++]); } }); M.line('RIOS', say[3]);
      },
      function* (M, k) {
        M.at(-11.4, 328.6, -HP); M.calm(); const r = M.cast.RIOS || M.actor('RIOS', { x: -13.6, z: 331, h: -HP, kind: 'dash' }); M.still(r); Object.assign(r, { x: -14.6, z: 330.8, h: -HP + .3 }); r.bike = [-12.6, 333.6, .5];
        const sea = { eye: [-8.9, 2.0, 326.9], at: [-16.2, 1.45, 331.1], fov: .74 }, far = { eye: [-6.4, 2.5, 325.2], at: [-17, 1.6, 331.4], fov: .62 };
        yield* M.talk([
          { wait: 3.2, shot: far, who: 'RIOS' }, ['RIOS', 'My cousin’s got a place two hours up the coast. Real quiet. She says there’s work.', sea], { hold: false }, ['ME', 'You’re leaving?', 'close'],
          ['RIOS', 'I’m saying there’s a place. Every time my phone rings I think it’s about you. That’s not a way to live.', 'close'],
          ['RIOS', 'So tell me. When Vance is done, are you done? No more houses, no more Tre.', 'over'],
          { choice: ['“When it’s over, I’m out.”', '“I can’t promise you that.”'], key: 'out', shot: 'close' }, a => ['RIOS', a ? '...At least you didn’t lie to me.' : 'Okay. I’m going to hold you to that. I mean it.', 'close'],
          { hold: true }, { run() { r.h = -HP + .5; P().h = -HP + .5; } }, ['RIOS', her() ? 'Now shut up and look at the water with me.' : 'Now shut up and look at the water. It’s free.', sea], { wait: 4.6, shot: far, who: 'RIOS' }
        ], { me: [-14.8, 329.2, -HP + .5], open: far, hold: true }); data().out = k.out === 0; M.sky(null);
      }
    ] },

    { id: 'taken', name: 'Taken', chapter: 'FOUR · ON THE RECORD', who: 'PHONE', label: 'ANSWER THE PHONE', spot: () => ({ x: 236, z: 206, h: 0 }), hour: 20.5, pay: 300, call: [['ME', 'Rios isn’t picking up.'], ['ME', 'That’s the fifth time. Something’s wrong.']], brief: 'Rios isn’t answering. Go home and call again.', stages: [
      function* (M) {
        M.at(236, 208, 0); M.hour(20.5); M.calm();
        yield* M.talk([['@KASH', 'Is this the delivery guy? I picked something up for you.'], ['ME', 'Where is ' + (her() ? 'she' : 'he') + '?', 'close'], ['@KASH', 'In the back of my van, being very rude to me.'], ['@KASH', 'Vance says you’d do anything for this one. He gave me the address and everything. Two hundred dollars.'], ['ME', 'Kash. Listen to me very carefully.', 'low'], ['@KASH', 'Look up. I’m going past your building right now.', 'close']], { phone: true, main: 'ME' });
      },
      function* (M, k) {
        M.at(240, 222, HP, 'ride', true); M.calm(); need(M, 'pistol', 60); G.combat.inv.cur = 'pistol'; const c = M.car({ type: 'van', color: '#3a1660', from: [3, 3], to: [4, 3], t: 44, speed: 5, mark: 'van', route: [[4, 3], [5, 3], [5, 1], [3, 1], [3, 4], [1, 4], [1, 6], [4, 6], [4, 4], [6, 4], [6, 6], [2, 6], [2, 2], [6, 2], [6, 5]] }); let hp = 1, gone = 0, said = 0;
        c.onHit = dmg => { if (dmg > 120) return M.fail('Rios was in that van.'); hp = Math.max(0, hp - dmg / 250); c.fume = 3; if (said < 1 && hp < .62) { said = 1; M.line('RIOS', 'HEY! I’m IN here!'); } if (said < 2 && hp < .3) { said = 2; M.line('RIOS', 'Keep going! The tire’s gone!'); } };
        M.line('ME', 'I see it. Purple van.'); M.toast('Shoot the tires: tap AIM twice to lock on while you ride, FIRE shoots.', 'info');
        yield* M.until(() => hp <= 0 && c.v < 9, { o: c, label: 'Stop the van', col: [1, .4, .2], info: () => hyp(c.x - P().x, c.z - P().z) > 75 ? 'Getting away!' : 'Shoot the tires', bad: () => gone >= 1 ? 'The van got away.' : null, each(dt) { const d = hyp(c.x - P().x, c.z - P().z), my = M.pace(); c.flee = 5; c.max = my * (d < 12 ? 1.02 : d < 26 ? .95 : d < 48 ? .82 : .62) * (.55 + .45 * hp) / 1.384; gone = d > 120 ? gone + dt / 8 : Math.max(0, gone - dt / 3); M.bar('van', 'TIRES', hp, 'hot'); if (c.story.arrived) { c.story.arrived = false; c.story.at = 0; c.mode = 'patrol'; G.traffic.send(c, c.story.route[0]); } } });
        M.bar('van'); c.flee = 0; c.mode = 'parked'; c.onHit = d => { if (d > 120) M.fail('Rios was in that van.'); }; c.mark = null; k.van = c; M.snd('crash', 1); yield* M.wait(.8);
      },
      function* (M, k) {
        let c = k.van; if (!c || c.gone || G.traffic.cars.indexOf(c) < 0 || !c.story) { c = k.van = M.car({ type: 'van', color: '#3a1660', from: [4, 6], to: [5, 6], t: 40, route: [[5, 6]] }); c.mode = 'parked'; c.onHit = d => { if (d > 120) M.fail('Rios was in that van.'); }; } const s = Math.sin(c.h), q = Math.cos(c.h), at = (l, f) => [c.x + q * l + s * f, c.z - s * l + q * f], back = free(...at(0, -17)); M.at(back.x, back.z, c.h, 'walk'); M.calm(); vest(); need(M, 'pistol', 60);
        const L = [[2.4, 1.2, 'pistol', 84], [-2.4, 1.6, 'pistol', 84], [2.6, -2.8, 'smg', 84], [-2.6, 4.2, 'shotgun', 84]].map(([l, f, w, hp]) => [...at(l, f), w, hp]); purple(M, L); const K0 = free(...at(0, 5.4)), ka = M.foe({ x: K0.x, z: K0.z, h: c.h + PI, hp: 250, weapon: 'ar', look: cast('KASH'), name: 'KASH' }); M.line('KASH', 'You shot my TIRES?!');
        yield* M.clear('Kash and his people', { info: () => ka.out ? M.up().length + ' left' : 'Kash is wearing a vest', each() { if (!ka.out) M.bar('kash', 'KASH', ka.hp / 250, 'bad'); else M.bar('kash'); } }); k.ka = [ka.x, ka.z, ka.h];
        const b = at(0, -3.6), door = free(...b); yield* M.press('OPEN THE VAN', { when: () => hyp(P().x - door.x, P().z - door.z) < 3.2 && P().mode === 'walk', each: () => { M.goal({ x: door.x, z: door.z, label: 'Open the van', info: 'On foot' }); } }); M.goal(null); M.snd('door');
      },
      function* (M, k) {
        const c = k.van, s = c ? Math.sin(c.h) : 0, q = c ? Math.cos(c.h) : 1, p0 = c ? free(c.x - s * 5.2 + q * 1.2, c.z - q * 5.2 - s * 1.2) : free(P().x, P().z), p1 = free(p0.x + q * 1.5, p0.z - s * 1.5); M.at(p0.x, p0.z, 0); M.calm(); M.actor('RIOS', { x: p1.x, z: p1.z, h: 0 }); const ka = free(p0.x - s * 3.4, p0.z - q * 3.4); M.actor('KASH', { x: ka.x, z: ka.z, h: 0, down: true, dn: 1 });
        yield* M.talk([['RIOS', 'I’m fine. I’m fine. I bit one of them.', 'two'], ['ME', 'You bit one of them?'], ['RIOS', 'Hard.', 'close'], ['KASH', 'Two hundred dollars... He sold you for two hundred dollars. You’re on page forty-one.', 'close'], ['ME', 'Vance.', 'low'], ['RIOS', data().out ? 'You said when it’s over. So let’s go end it.' : 'I don’t care what you promise. I want that man out of business.', 'close'], ['ME', 'We need that book.', 'close']], { me: [p0.x, p0.z, 0], main: 'RIOS' });
      }
    ] },

    /* =============== chapter five: last payment =============== */
    { id: 'bag', name: 'The Bag', chapter: 'FIVE · LAST PAYMENT', who: 'MINA', spot: () => ({ x: mama().x + .2, z: mama().z + 1.7, h: 0 }), hour: 23, pay: 0, call: [['MINA', 'I heard what he did. Everybody’s here. Come to the kitchen, use the front.']], brief: 'Mina is closing early. Everybody Vance ever wrote down is at Big Mama’s.', stages: [
      function* (M) {
        const s = this.spot(); M.at(s.x, s.z + 3, PI); M.hour(23); M.actor('MINA', { x: s.x, z: s.z, h: 0 }); M.actor('RIOS', { x: s.x - 1.5, z: s.z + .5, h: .4 }); M.actor('TRE', { x: s.x + 1.5, z: s.z + .6, h: -.4 });
        yield* M.talk([
          ['MINA', 'He charged me for my own oven. Eleven years I’ve been paying for that oven.', 'two'], ['TRE', 'There’s a safe in the back room. That’s where the book sleeps.', 'close'], ['RIOS', 'And two men with it. They change at midnight.', 'close'], ['ME', 'So I’ve got an hour.'],
          ['MINA', 'Here. It goes through frozen lamb. It’ll go through his door.', 'close'], ['ME', 'Why do you know that?'], ['MINA', 'I had a life before chicken.', 'close'], ['TRE', 'Bring it to the garage on Pine. I’ll have the gate open.', 'close', 'ME']
        ], { me: [s.x, s.z + 2.2, PI], main: 'MINA' });
        const d = pawn(); yield* M.go(d.x + 1, d.z + .5, 'Cash Express · Harbor', { r: 9, info: 'Two men inside' });
      },
      function* (M, k) {
        const d = pawn(), X = G.inside.X0, R = Math.random; M.at(d.x + 2.4, d.z - .3, -HP); M.calm(); vest(); need(M, 'pistol', 75); yield* M.until(() => G.inside.on && G.inside.on.type === 'pawn', { x: d.x, z: d.z, label: 'Go in', door: true, info: 'Two men inside' }); const on = G.inside.on; for (let i = on.people.length - 1; i >= 0; i--) on.people.splice(i, 1);
        const inn = (x, z, w, hp, st) => { const q = spotIn(X + x, z); return M.foe({ x: q[0], z: q[1], y: 0, h: PI, hp, weapon: w, state: st || 'hostile', look: Object.assign(G.PEOPLE.randomLook(G.rng(Math.round(x * 31 + z * 77 + R() * 999)), { fem: false }), { top: 'puff', shirt: col('#1c1d20'), bag: null }) }); };
        inn(-1.6, 1.4, 'pistol', 80); inn(1.8, -1.2, null, 90); M.line('ME', 'Evening. I’m here about a book.'); yield* M.clear('Vance’s men', {}); let t = 0, w = 0, dz = 0; const S0 = [X + 2.85, 3.2], box = M.item({ x: X + 2.98, z: 4.05, y: 0, h: PI, mesh: 'safe', glow: false });
        M.line('RIOS', 'The safe’s behind the counter, go around on the left. Hold the drill on it, I’ll watch the door.');
        yield* M.press('HOLD · DRILL', { sec: 13, when: () => G.inside.on && hyp(P().x - S0[0], P().z - S0[1]) < 1.7 && !M.up().some(f => hyp(f.x - P().x, f.z - P().z) < 2.4), tick: q => { M.bar('safe', 'SAFE', q, 'hot'); t = q; if ((dz -= M.dt) < 0) { dz = .13; M.snd('drill'); } if (G.fx) G.fx.spark(X + 3.2, .62, 3.72, M.dt * .35); P().h = 0; if (w < 1 && q > .22) { w = 1; M.line('RIOS', 'Two of them, front door!'); inn(-.6, -3.9, 'pistol', 72); inn(.7, -3.9, null, 80); M.snd('door'); } if (w < 2 && q > .64) { w = 2; M.line('RIOS', 'More! One’s got a shotgun!'); inn(-.6, -3.9, 'shotgun', 76); inn(.7, -3.9, null, 80); M.snd('door'); } }, each: () => M.goal({ x: S0[0], z: S0[1], label: 'Drill the safe', info: M.up().length ? M.up().length + ' in here with you' : Math.round(t * 100) + '%', ring: true }) });
        M.bar('safe'); M.goal(null); M.snd('clank'); box.open = true; yield* M.clear('Finish them', { info: () => M.up().length + ' left' }); M.line('ME', 'A red book. That’s it? That’s everything?'); M.line('ME', 'And eleven hundred dollars. For Mina’s oven.'); M.pay(1100); yield* M.until(() => !G.inside.on, { x: d.x, z: d.z + 40, label: 'Get out', info: 'Somebody called the police' });
      },
      function* (M) {
        const d = pawn(); M.at(d.x + 4, d.z - .3, HP, 'ride'); M.calm(false); M.heat(82); M.line('RIOS', 'Every light on Harbor is blue. Go!'); const q = { x: 535, z: 192.6 }; yield* M.go(q.x, q.z, 'The garage on Pine', { r: 9, clean: true, stop: false, info: 'Tre has the gate open' });
        const p1 = { x: q.x + 1.7, z: q.z + .5 }, p2 = { x: q.x - .5, z: q.z + 2 }, p3 = { x: q.x + 2.5, z: q.z + 2.1 }; M.calm(); M.actor('RIOS', { x: p1.x, z: p1.z, h: 0 }); M.actor('TRE', { x: p2.x, z: p2.z, h: 0 }); M.actor('MINA', { x: p3.x, z: p3.z, h: 0 });
        yield* M.talk([['RIOS', 'Open it. Come on, open it.', 'two'], ['ME', 'Marcus. The night clerk. The church?', 'close'], ['MINA', 'There’s my oven.', 'close', 'ME'], ['TRE', 'There’s me. There’s KASH. He was writing us both down on the same page.', 'close', 'ME'], ['RIOS', 'Forty-one. That’s you. He wrote “fast, honest, will do anything for Rios.”', 'close'], ['ME', 'He got that right.', 'close'], { run: () => M.snd('chime', 0) }, ['ME', 'He’s calling.'], ['@VANCE', 'Page one, line one. That’s where I put the people who steal from me. The yard on Ash. Bring my book.']], { me: [q.x, q.z, .5], main: 'RIOS' });
      }
    ] },

    { id: 'last', name: 'Last Payment', chapter: 'FIVE · LAST PAYMENT', who: 'VANCE', label: 'MEET VANCE', spot: () => ({ x: 543, z: 519.6, h: 0 }), hour: 23.9, pay: 0, call: [['VANCE', 'Midnight. The yard on Ash. Come alone, and bring what’s mine.']], brief: 'Vance wants his book back. The yard on Ash, past Eighth.', stages: [
      function* (M, k) {
        M.at(543, 517.5, PI); M.hour(23.9); M.calm(); vest(); need(M, 'pistol', 90); const va = M.actor('VANCE', { x: 552, z: 497, h: 0 });
        yield* M.talk([['VANCE', 'There he is. Page forty-one.', 'wide'], ['ME', 'You sold Rios for two hundred dollars.'], ['VANCE', 'I sell everything. That’s what a shop is.', 'close'], ['VANCE', 'You know what that book is? It’s the only thing holding this neighborhood together. People behave when they owe.'], ['ME', data().mother ? 'Your mother keeps a plate warm for you.' : 'Then I guess they’re about to stop behaving.', 'close'], data().mother ? ['VANCE', '...You don’t talk about my mother.', 'close'] : null, ['VANCE', 'Take it off him.', 'low']].filter(Boolean), { me: [551, 502.6, PI + .2], main: 'VANCE', remount: false });
        va.off = true; M.off('VANCE'); black(M, [[556, 494, 'pistol'], [548, 493, 'pistol'], [563, 500, 'smg'], [530.5, 498, 'pistol'], [566, 510, 'pistol']], 80);
        const t = M.actor('TRE', { x: 543, z: 522, h: PI, gun: 'ar', skill: .3, hp: 999 }), list = [t]; if (data().north) for (const [i, x] of [[0, 541], [1, 545]]) list.push(M.actor('N' + i, { x, z: 523, h: PI, gun: 'pistol', skill: .26, look: Object.assign({}, cast('TRE'), G.PEOPLE.randomLook(G.rng(61 + i), { fem: false }), { top: 'hood', shirt: col('#123a22'), hs: 'h_bean', cap: col('#123a22') }) })); M.line('TRE', data().north ? 'Northside! Spread out!' : 'I told you I owe you one.');
        const posts = [[537, 511.5], [530, 511.6], [549, 511]]; list.forEach((a, i) => M.walk(a, posts[i][0], posts[i][1], 4.4)); yield* M.clear('Vance’s people', { info: () => M.up().length + ' left' });
        M.line('VANCE', 'All of you! Get OUT here!'); black(M, [[522, 490.5, 'pistol'], [560, 490.5, 'shotgun'], [569, 493, 'ar'], [553, 490.5, 'pistol'], [516, 500, 'smg'], [545, 494, 'pistol']], 84); yield* M.clear('Vance’s people', { info: () => M.up().length + ' left · red barrels blow up' }); k.ok = 1;
      },
      function* (M, k) {
        M.at(543, 508, PI); M.calm(); vest(); need(M, 'pistol', 60); if (!M.cast.TRE) M.actor('TRE', { x: 537, z: 511.5, h: PI, gun: 'ar', skill: .3, hp: 999 }); const q = free(562, 491.5), v = M.foe({ x: q.x, z: q.z, h: 0, hp: 300, weapon: 'revolver', look: cast('VANCE'), name: 'VANCE' }); black(M, [[556, 491, 'pistol'], [568, 496, 'pistol']], 80); M.line('VANCE', 'Forty years. FORTY YEARS I built this!');
        yield* M.until(() => v.out || v.hp <= 45, { o: v, label: 'Vance', col: [1, .2, .15], info: 'End it', each() { M.bar('vance', 'VANCE', (v.hp - 45) / 255, 'bad'); v.calm = 0; if (v.state === 'return' || v.state === 'flee') v.state = 'hostile'; } }); M.bar('vance'); v.gone = true; k.v = [v.x, v.z]; for (const f of M.up()) { f.state = 'flee'; f.bad = false; f.bye = true; } M.foes.length = 0;
      },
      function* (M, k) {
        const q = free(...(k.v || [558, 495])), me = free(q.x - .2, q.z + 2.1), r1 = free(me.x + 1.4, me.z + .7), t1 = free(me.x - 1.6, me.z + .6), D = data(); M.at(me.x, me.z, PI); M.calm(); M.actor('VANCE', { x: q.x, z: q.z, h: 0, act: { squat: 1 } }); M.actor('RIOS', { x: r1.x, z: r1.z, h: PI }); const t = M.cast.TRE || M.actor('TRE', {}); M.still(t); Object.assign(t, { x: t1.x, z: t1.z, h: PI, gun: null });
        const a = yield* M.talk([['VANCE', 'Go on, then. Do it. You’d be doing me a favor.', 'low'], ['ME', 'No. You’re going to sit there and watch.', 'over'], ['RIOS', 'It’s one book. All of that, for one book.', 'close'], ['TRE', 'Everybody in it has to answer to whoever’s holding it. That’s all I’m going to say.', 'close', 'ME'], ['RIOS', D.out ? 'You remember what you told me at the water.' : 'It’s your call. It always was.', 'close'],
          { choice: ['Burn the book', 'Keep the book', 'Burn the names, keep his contacts'], key: 'end' },
          a => ['ME', ['Page one. Page two. There goes Mina’s oven.', 'Nobody’s getting a letter under the door again. They’ll come to me.', 'The neighborhood’s free. His people aren’t.'][a], 'close'], a => ['VANCE', ['You just burned a million dollars.', 'Then you’ll need a bigger chair.', 'You think you can live in two houses at once?'][a], 'close'],
          a => a === 0 ? ['RIOS', D.out ? 'You did it. You actually did it.' : 'I didn’t think you would. Come here.', 'close'] : a === 1 ? ['RIOS', D.out ? 'You promised me. You stood there, and you promised me.' : 'At least you never lied to me about it.', 'close'] : ['RIOS', 'I don’t know if that’s smart or if that’s the dumbest thing I ever heard.', 'close'],
          D.wire ? ['ME', 'And that’s Bell. Right on time, for once.', 'close'] : ['TRE', 'Sirens. Walk, don’t run.', 'close']], { me: [me.x, me.z, PI], main: 'VANCE' });
        D.end0 = ['legit', 'street', 'both'][a]; D.debt = 0; M.note('You owe nobody'); M.pay([400, 900, 650][a]);
      }
    ] },

    { id: 'ending', get name() { return { legit: 'Our Shift', street: 'Kings', both: 'Two Phones' }[data().end0] || 'Our Shift'; }, chapter: 'THE LAST ONE', get who() { return data().end0 === 'street' ? 'TRE' : 'RIOS'; }, spot: () => data().end0 === 'street' ? { x: pawn().x + 3.8, z: pawn().z - .6, h: HP } : { x: 235, z: 188, h: 0 }, pay: 500, get call() { return data().end0 === 'street' ? [['TRE', 'Boss. You should come down to Harbor. Bring whatever you’ve got.']] : [['RIOS', 'It’s so quiet today. Come outside, I want to show you something.']]; }, get brief() { return data().end0 === 'street' ? 'Tre is waiting outside your shop.' : 'Rios is waiting outside.'; }, stages: [
      function* (M, k) { const e = data().end0; if (e === 'street') yield* kings(M, k); else if (e === 'both') yield* phones(M, k); else yield* shift(M, k); data().end = e || 'legit'; }
    ] }
  ];

  /* ---------- the long ones ---------- */
  /* get close enough to hear them, and stay out of their sight */
  function* wire(M, k) {
    M.at(507, 440, 0, 'ride'); M.calm(); M.hour(21); yield* M.go(508, 432, 'The yard on Birch', { r: 9, info: 'Leave the scooter outside' }); M.at(508, 434, HP);
    const va = M.actor('VANCE', { x: 557, z: 422.4, h: 0 }), ka = M.actor('KASH', { x: 557.4, z: 424.4, h: PI }), g1 = M.actor('G1', { x: 552, z: 428, h: -HP, look: Object.assign({}, G.PEOPLE.randomLook(G.rng(5), { fem: false }), { top: 'puff', shirt: col('#1c1d20'), bag: null }) }), g2 = M.actor('G2', { x: 562, z: 418, h: PI, look: Object.assign({}, G.PEOPLE.randomLook(G.rng(9), { fem: false }), { top: 'puff', shirt: col('#3a1660'), bag: null }) });
    const loop = [[549, 431.5], [544.6, 434.6], [544.6, 424], [551, 419.6], [553, 427]], walk = [[544.6, 436], [537.5, 436], [537.5, 424.4], [544.8, 423.4]]; let i = 0, wait = 1.2, heard = 0, seen = 0, n = 0, look = -1; const say = [['KASH', 'You said they’d never know it was you.'], ['VANCE', 'They don’t. The kid thinks I’m helping him.'], ['KASH', 'I want the rider who was in that house.'], ['VANCE', 'Then don’t go after the rider. Go after Rios. That one would do anything for Rios.'], ['KASH', 'How much?'], ['VANCE', 'For the address? Two hundred. I’ll put it in the book.']];
    M.line('BELL', 'Get in between those containers. All I’m getting is wind.'); const eye = a => [a.x, .16 + 1.5, a.z], g = { x: 538, z: 429.6, label: 'Listen to Vance and Kash', bare: true, info: () => { const d = hyp(P().x - 557, P().z - 423); return seen > .25 ? 'Hide!' : g.x < 535 ? 'Somebody is coming. Move to the next gap' : d < 21 ? d < 12 ? 'You hear every word' : 'You can hear them. Closer is faster' : 'Get between the containers'; }, bad: () => seen >= 1 ? 'They saw you.' : null };
    /* the guard goes around, and once he comes to look between the containers */
    g.each = dt => {
      const p = P(), d = hyp(p.x - 557, p.z - 423); if (d < 21) { heard += dt / (d < 10 ? 18 : d < 15 ? 27 : 38); if (n < say.length && heard > n / say.length) { const [w, q] = say[n++]; M.line(w, q); } }
      if (look < 0 && heard > .42) { look = 0; g.x = 530.5; M.still(g1); wait = 4.5; M.line('BELL', 'One of them is coming to look. Next gap over. Go.'); }
      if (!g1.to && (wait -= dt) < 0) { let q; if (look >= 0 && look < walk.length) { q = walk[look++]; wait = look === 3 ? 1.6 : .2; } else { if (look === walk.length) { look = 9; g.x = 538; } q = loop[i++ % loop.length]; wait = 1.6 + Math.random(); } M.walk(g1, q[0], q[1], 1.45); }
      let up = 0; for (const a of [g1, g2, va, ka]) { const D = hyp(p.x - a.x, p.z - a.z), f = Math.abs(G.angDiff(a.h, Math.atan2(p.x - a.x, p.z - a.z))), far = (a === g1 ? 16 : 12) * (p.low > .3 ? .62 : Math.abs(p.v) > 3 ? 1.25 : 1); if (D < far && (f < 1.05 || D < 2.2) && G.aim.clear(eye(a), [p.x, p.y + 1.35 - .6 * (p.low || 0), p.z])) up = Math.max(up, 1.1 - D / far * .7); } seen = Math.max(0, seen + (up ? up * .8 : -.34) * dt); M.bar('heard', 'HEARD', heard); M.bar('seen', 'SEEN', seen, seen > .55 ? 'bad' : 'blue');
    };
    yield* M.until(() => heard >= 1, g);
    M.bar('heard'); M.bar('seen'); M.line('BELL', 'Got it. Get out of there.');
  }
  /* the folder never gets to the courthouse */
  function* evidence(M, k) {
    M.at(262, 280, PI, 'ride'); M.calm(); M.hour(21); M.line('TRE', 'I heard. There’s a long box behind the station, by the fence. You’re welcome.'); const q = free(222, 268), it = M.item({ x: q.x, z: q.z, mesh: 'bag' }); yield* M.take(it, 'The long box'); lend(M, 'rpg', 3); M.toast('RPG: tap AIM twice to lock on to the van, FIRE sends it. Stand back.', 'info');
    let hit = false; const c = M.car({ type: 'van', color: '#e6e6e2', from: [3, 4], to: [4, 4], t: 30, speed: 6.4, mark: 'van', route: [[4, 4], [4, 3], [5, 3], [6, 3], [6, 1], [7, 1], [7, 0]] }); c.onBoom = () => { hit = true; }; M.line('TRE', 'White van, just pulled out onto Oak. Everything they have on us is in the back.');
    yield* M.until(() => hit || c.gone, { o: c, label: 'Blow up the evidence van', col: [1, .4, .1], info: () => Math.max(0, c.story ? c.story.route.length - c.story.at : 0) + ' corners to the courthouse', bad: () => c.story && c.story.arrived ? 'The van made it to the courthouse.' : null, each() { const I = G.combat.inv; if (!(I.ammo.rpg > 0) && !(I.mag.rpg > 0) && !G.boom.rockets.length) M.give('rpg', 1); } }); yield* M.wait(1.4); back(M, 'rpg'); M.calm(false); M.heat(92);
  }
  /* ending one: everybody you ever rode for, riding with you */
  function* shift(M, k) {
    const D = data(); M.at(235, 191, PI); M.hour(6.38); M.calm(); M.sky({ cover: .3, rain: 0 }); const r = M.actor('RIOS', { x: 235, z: 188, h: 0, kind: 'dash', bike: [236.6, 187.4, .2] });
    yield* M.talk([['RIOS', 'Listen. You hear that?', 'two'], ['ME', 'No.'], ['RIOS', 'Exactly. No letters. No sirens. Not one single phone.', 'close'], ['RIOS', 'Mina took the sign down. The app’s sign. She wants to run her own dispatch, and she wants us on it.'], ['ME', 'Us?'], ['RIOS', 'You, me, and everybody else who’s sick of thirty percent. They’re waiting outside.', 'close']], { me: [235, 190, PI], remount: true });
    P().mode = 'ride'; const ids = ['RIOS', 'KID', 'R1', 'R2']; r.bike = null; ids.forEach((id, i) => { const a = M.cast[id] || M.actor(id, { x: 236 + i * 2, z: 206, h: 0, kind: ['dash', 'one', 'street', 'one'][i], look: LOOK[id] ? cast(id) : G.PEOPLE.randomLook(G.rng(300 + i * 13), {}) }); M.trail(a, 3.2 + i * 2.6, i % 2 ? 1.1 : -1.1); });
    const G_ = [[240, 226], [300, 230], [366, 226], [376, 160], [376, 82], [300, 73], [216, 73], [146, 73], [82, 76], [79.5, 118], [98, 112]], T = ['There’s the sun.', 'Look behind you. LOOK at that.', 'Dee said to tell you Mr. Hall’s wife is feeling better.', 'Forty orders already. FORTY.', 'Pastor wants trays every Sunday.', 'Morning, Marcus!', 'Don’t cry, you’ll crash.', 'Can you smell that? She’s already frying.', 'Last corner. All together.'];
    for (let i = 0; i < G_.length; i++) { yield* M.until(() => hyp(P().x - G_[i][0], P().z - G_[i][1]) < (i === G_.length - 1 ? 6 : 14), { x: G_[i][0], z: G_[i][1], label: i === G_.length - 1 ? 'Big Mama’s' : 'Lead the way', info: () => 'Everybody’s behind you', ring: true }); if (T[i]) M.line('RIOS', T[i]); if (i < G_.length - 1) M.snd('chime', 1); }
    M.actor('MINA', { x: mama().x + .2, z: mama().z + 1.7, h: 0 }); ids.forEach(id => { const a = M.cast[id]; if (a) { M.still(a); a.bike = [a.x + .9, a.z, a.h]; } }); const s = { x: mama().x + .1, z: mama().z + 3.7 }; Object.assign(r, { x: s.x + 1.5, z: s.z + .1, h: PI });
    yield* M.talk([['MINA', 'You’re late.', 'two'], ['ME', 'We don’t open for ten minutes.'], ['MINA', 'I know. I’m practicing.', 'close'], ['MINA', 'I kept the oven. I put your name on the door, small, so the health inspector doesn’t ask.', 'close'], ['RIOS', her() ? 'So. First order’s up. You taking it, or am I, baby?' : 'So. First order’s up. You taking it, or am I?', 'close'], ['ME', 'Race you for it.', 'close'], { wait: 2.4, shot: 'wide', who: 'MINA' }], { me: [s.x, s.z, PI], main: 'MINA' });
    yield* M.card('<h4>OUR SHIFT</h4><p>Nobody on Harbor Boulevard ever got another letter under the door.</p><p>Mina runs dispatch. Rios took the first order. You were four seconds behind.</p><p><em>Every Runnr delivery now pays $3 extra.</em></p>'); void D;
  }
  /* ending two: the chair behind the counter */
  function* kings(M, k) {
    const D = data(), d = pawn(); M.at(d.x + 5.8, d.z - .6, -HP); M.hour(21.5); M.calm(); vest(); need(M, 'ar', 120); need(M, 'pistol', 60); M.give('grenade', 3); const t = M.actor('TRE', { x: d.x + 3.8, z: d.z - .6, h: HP, skill: .34, hp: 999 }), w = [M.actor('N0', { x: d.x - 4, z: d.z - .3, h: 0, skill: .26, hp: 999, look: Object.assign({}, G.PEOPLE.randomLook(G.rng(61), { fem: false }), { top: 'hood', shirt: col('#123a22'), hs: 'h_bean', cap: col('#123a22') }) }), t];
    yield* M.talk([['TRE', 'So how’s the chair?', 'two'], ['ME', 'It squeaks.'], ['TRE', 'Kash’s people heard Vance is gone. They think that means this place is empty.', 'close'], ['ME', 'Rios?', 'close'], ['TRE', D.out ? 'Went up the coast this morning. Didn’t leave a number.' : 'Watching the back door, eating your chips.', 'close'], ['TRE', 'They’re coming up Harbor. You want to call somebody?'], ['ME', 'Who would I call? I’m who they call.', 'low']], { me: [d.x + 5.6, d.z - .6, -HP] });
    for (const a of w) a.gun = a.id === 'TRE' ? 'ar' : 'pistol'; const inv = [[[128, 229], [134, 236], [140, 228]], [[208, 229], [214, 236], [220, 230], [204, 240]], [[130, 230], [136, 237], [212, 231], [218, 238], [150, 243], [196, 243]]], K = [['pistol', 'pistol', 'smg'], ['pistol', 'shotgun', 'pistol', 'smg'], ['ar', 'pistol', 'pistol', 'shotgun', 'smg', 'pistol']];
    for (let i = 0; i < 3; i++) { M.line('TRE', ['Left side, coming up the sidewalk!', 'Other side! They split up!', 'That’s all of them. EVERYBODY, RIGHT NOW!'][i]); purple(M, inv[i].map(([x, z], j) => [x, z, K[i][j], 84 + i * 8])); yield* M.clear('Hold Cash Express', { info: () => 'Wave ' + (i + 1) + ' of 3 · ' + M.up().length + ' left' }); if (i < 2) { P().inj = Math.max(0, P().inj - 35); vest(); yield* M.wait(2); } }
    for (const a of w) a.gun = null; yield* M.enter(d, 'Go behind your counter', { info: 'It’s yours now' }); yield* M.wait(.4); const o = M.clerk(), old = M.actor('KID', { x: G.inside.X0, z: 1.3, h: 0 }); if (o) { const on = G.inside.on; on.people.splice(on.people.indexOf(o), 1); } Object.assign(P(), { x: G.inside.X0, z: 2.95, h: PI }); void old;
    yield* M.talk([['KID', 'They told me you can help people. When they’re short.', 'over'], ['ME', 'How short?', 'over'], ['KID', 'It’s just till Sunday.', 'close'], { wait: 2.6, shot: 'close', who: 'ME' }, ['ME', '...Sit down. Let me get the book.', 'low']], { me: [G.inside.X0, 2.95, PI], main: 'KID', hold: true });
    yield* M.card('<h4>KINGS</h4><p>The sign on Harbor Boulevard stayed the same. The letters under the doors have better handwriting.</p><p>' + (D.out ? 'Rios never called. There’s a plate kept warm for you, two hours up the coast.' : 'Rios keeps the back door. Mina still pays for her oven.') + '</p><p><em>Every paid street job now earns $10 extra.</em></p>');
  }
  /* ending three: food in one hand, everything else in the other */
  function* phones(M, k) {
    M.at(235, 191, PI); M.hour(19); M.calm(); const r = M.actor('RIOS', { x: 235, z: 188, h: 0, kind: 'dash', bike: [236.6, 187.4, .2] });
    yield* M.talk([['RIOS', 'Why do you have two phones?', 'two'], ['ME', 'One’s for food.'], ['RIOS', 'And the other one?', 'close'], ['ME', 'Also food.'], ['RIOS', data().out ? 'You told me you were out. This is what out looks like?' : 'You’re the worst liar I ever met.', 'close'], { run: () => M.snd('chime', 0) }, ['@MINA', 'Two trays for the church, and they’re getting cold!'], { run: () => M.snd('chime', 1) }, ['@TRE', 'Vance’s man from the port, he’s at the lot on Ash. He leaves in four minutes.'], ['RIOS', 'Which one are you going to pick up?', 'close'], ['ME', 'Both.', 'low']], { me: [235, 190, PI], remount: true });
    P().mode = 'ride'; r.bike = null; M.trail(r, 3.6, 1.1); const m = mama(); yield* M.go(m.x + 1, m.z + 6, 'Phone one · Pick up the trays', { r: 7, info: 'Big Mama’s' }); M.clock(240, 'One of them got tired of waiting.'); M.line('MINA', 'What’s in the other bag? ...I didn’t ask that.'); let hot = 1; const food = dt => { hot -= dt / 190; M.bar('food', 'FOOD', hot, hot < .3 ? 'bad' : 'hot'); }, bad = () => hot <= 0 ? 'The food is ruined.' : null;
    const b = free(248, 142); const it = M.item({ x: b.x, z: b.z, mesh: 'bag' }); yield* M.take(it, 'Phone two · Grab the bag', { each: food, bad, r: 3.4, info: 'By the lot on Cedar' }); M.calm(false); M.heat(64); M.line('RIOS', 'There’s a police car. There’s a police car RIGHT there!');
    M.actor('PASTOR', { x: 398.6, z: 51.4, h: 0 }); yield* M.go(398.6, 54.5, 'Phone one · The church', { r: 6, each: food, bad, info: 'Do not bring the police to church' }); M.bar('food'); M.line('PASTOR', 'Bless you, son. Is that siren for you?'); M.line('ME', 'It’s for the other guy.'); if (hot > .4) M.pay(60); M.more(45);
    const e = free(467, 498); M.actor('G1', { x: e.x, z: e.z, h: 0, look: Object.assign({}, G.PEOPLE.randomLook(G.rng(77), { fem: false }), { top: 'puff', shirt: col('#1c1d20') }) }); yield* M.go(e.x + 1.4, e.z + 2.6, 'Phone two · The lot on Ash', { r: 7, clean: true, info: 'He’s waiting' }); M.clock(null); M.calm(); const p = P(); M.still(r); Object.assign(p, { x: 476, z: 500.4 }); Object.assign(r, { x: 474.2, z: 500.8, h: HP });
    yield* M.talk([['RIOS', 'Church, then a gun runner. In one trip.', 'two'], ['ME', 'He’s a supplier.'], ['RIOS', 'You smell like chicken and gasoline.', 'close'], { run: () => M.snd('chime', 0) }, { run: () => M.snd('chime', 1) }, ['RIOS', 'They’re both ringing.', 'close'], { wait: 1.6, shot: 'close', who: 'ME' }, ['ME', 'Hello?', 'low']], { me: [476, 500.4, -HP], main: 'RIOS' });
    yield* M.card('<h4>TWO PHONES</h4><p>By day, nobody on Harbor Boulevard gets their food faster. By night, nobody asks what else is in the bag.</p><p>Rios bets you’ll drop one of them before spring.</p><p><em>Deliveries pay $2 extra, and paid street jobs $6 extra.</em></p>');
  }

  /* ---------- what is next, and who has it ---------- */
  const BAG = LIST.findIndex(q => q.id === 'bag'), pick = () => G.runnr.st;
  const ready = () => !!G.slot && (pick().story >= 2 || (!pick().story && pick().done > 0));
  const next = () => ready() && !data().paused && LIST[data().m] || null;
  const busy = () => !!(pick().order || (G.shift && G.shift.target()) || G.living.state.favor || (G.lick && (G.lick.plan || G.lick.active)) || (G.life && G.life.trial) || G.combat.st.outcome);
  let callT = 3, ring = null, again = null, heard = '';
  /* somebody who has work for you stands there and waits. The first one is a note under your door */
  function tick(dt) {
    const q = next(), mi = MI(), key = q ? q.id : null, p = P(), vo = (mi.cur ? mi.cur.def.id : '') + '|' + key; if (G.voice && vo !== heard) { heard = vo; G.voice.want(mi.cur && mi.cur.def.id, key); } for (const a of mi.extras().slice()) if (a.giver && a.giver !== key) mi.extra(a.id, null); if (!q || mi.on) return;
    if (!q.inside && q.who && q.who !== 'PHONE' && mi.LOOKS[q.who] && !q.far) { const s = q.spot(); if (hyp(s.x - p.x, s.z - p.z) < 130) mi.extra(q.who, { x: s.x, z: s.z, h: s.h, giver: key }); else if (mi.extras().some(a => a.giver)) mi.extra(q.who, null); }
    if (data().told !== q.id && !busy() && mi.ready() && !G.combat.st.wanted && !(G.inside.on && G.inside.on.kind === 'lick')) { if ((callT -= dt) < 0) { data().told = q.id; callT = 3; G.audio && G.audio.chime && G.audio.chime(0); for (const [w, l] of q.call || []) mi.say(w, l); } }
  }
  /* the action button when you stand next to them */
  function post() {
    const q = next(); if (!q || q.inside || !MI().ready() || G.inside.on || busy()) return null; const s = q.spot(), p = P(); if (hyp(p.x - s.x, p.z - s.z) > (q.far ? 7 : 3.3) || Math.abs(p.v) > 4 || p.fall > 0 || p.flight || p.air) return null; const d = G.places.near && G.places.near(); if (d && hyp(p.x - d.x, p.z - d.z) < hyp(p.x - s.x, p.z - s.z)) return null;   // right at a door: you can still go in
    if (G.combat.st.wanted) return { label: 'LOSE THE POLICE FIRST', run() { G.hud.toast('Not with the police looking for you.', 'bad'); } }; return { label: q.label || (q.who === 'PHONE' ? 'ANSWER' : 'TALK TO ' + MI().name(q.who).toUpperCase()), run: () => start(data().m) };
  }
  function target() { const q = next(); if (!q) return null; const s = q.spot(); return { x: s.x, z: s.z, label: q.name, info: q.who && q.who !== 'PHONE' ? MI().name(q.who) : q.first ? 'Your door' : 'Story', col: [1, .69, .18], campaign: true, tale: true }; }
  /* somebody behind a counter */
  const here = r => { const q = next(); if (!q || !q.inside || q.inside !== r.type || busy() || MI().on) return false; const s = q.spot(); return hyp(s.x - r.xDoor, s.z - r.zDoor) < 1; };
  const talk = () => start(data().m);
  const face = r => r.type === 'pawn' && data().m <= BAG && hyp(pawn().x - r.xDoor, pawn().z - r.zDoor) < 1 ? cast('VANCE') : null;
  /* i: which one. over: you have done it before, and it changes nothing in your story */
  function start(i, over) { const q = LIST[i]; if (!q || !MI().ready()) return false; if (G.voice) { heard = ''; G.voice.want(q.id, next() && next().id); } again = over ? JSON.stringify(data()) : null; if (q.who) MI().extra(q.who, null); if (over && data().end0 == null) data().end0 = 'legit'; MI().begin(q, 0, over ? { pay: 0, again: true } : null); return true; }
  const restore = () => { if (again) { G.living.state.story = JSON.parse(again); again = null; } };
  function passed(q) { if (again) { restore(); return; } const D = data(), i = LIST.indexOf(q); if (i === D.m) D.m++; callT = 7.5; }
  function left() { restore(); callT = 9; }
  /* what the two old endings paid keeps paying until this story has one */
  function bonus(kind) { const e = data().end, o = G.living.state.campaign; if (!e) return o && o.ending === kind ? (kind === 'coop' ? 3 : 10) : 0; return kind === 'coop' ? { legit: 3, both: 2 }[e] || 0 : { street: 10, both: 6 }[e] || 0; }

  const CH = () => { const L = []; LIST.forEach((q, i) => { const c = L[L.length - 1]; if (c && c.n === q.chapter) c.q.push(i); else L.push({ n: q.chapter, q: [i] }); }); return L; };
  /* ---------- the Story app on the phone ---------- */
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  /* what you decided so far, in a line each */
  function sofar() {
    const D = data(), L = [], me = her() ? 'your girl' : 'your day one'; if (D.her != null && D.m > 0) L.push('Rios is ' + me + '.'); if (D.m > 1) L.push(D.kid ? 'You let the kid keep the tray. He has a sister.' : 'You took the church’s tray back from the kid.');
    if (D.m > 6 && D.north != null) L.push(D.north ? 'You ride with Tre and Northside.' : 'You turned Tre down. You ride for yourself.'); if (D.m > 9 && D.wire != null) L.push(D.wire ? 'You wore a wire for Officer Bell.' : 'You told Bell nothing, and the van never made it to the courthouse.'); if (D.m > 10 && D.out != null) L.push(D.out ? 'You promised Rios you would be done after this.' : 'You told Rios you could not promise.'); if (D.end0 && D.m > 13) L.push({ legit: 'You burned the book.', street: 'You kept the book.', both: 'You burned the names and kept his contacts.' }[D.end0]); return L;
  }
  function phone(b) {
    const D = data(), q = LIST[D.m], test = !G.slot, row = i => `<button class="play" data-play="${i}"><span>${String(i + 1).padStart(2, '0')}</span>${esc(LIST[i].name)}</button>`; let h = '<div class="tale"><small>STORY</small><b>Rent Due</b></div>';
    if (test) h += '<p class="dim">Test Mode: play any mission you like. Nothing here is saved.</p>' + CH().map(c => `<h3>${c.n}</h3><div class="plays">${c.q.map(row).join('')}</div>`).join('');
    else if (!ready()) h += '<div class="card">Finish your first Runnr delivery and somebody will be in touch.</div>';
    else {
      if (q) h += `<div class="card now"><div class="k">${q.chapter} · mission ${D.m + 1} of ${LIST.length}</div><b>${esc(q.name)}</b><div>${esc(q.brief)}</div><button class="toggle ${D.paused ? 'off' : ''}" id="stGo">${D.paused ? 'PAUSED · tap to go on' : 'ON THE MAP · tap to pause'}</button></div>`;
      else h += `<div class="card now"><div class="k">Finished</div><b>${{ legit: 'Our Shift', street: 'Kings', both: 'Two Phones' }[D.end] || 'The end'}</b><div>${{ legit: 'Mina runs dispatch. Every Runnr delivery pays $3 extra.', street: 'The chair behind the counter is yours. Every paid street job earns $10 extra.', both: 'Deliveries pay $2 extra, and paid street jobs $6 extra.' }[D.end] || ''}</div></div>`;
      if (D.m > 0 && D.debt > 0) h += `<div class="card"><div class="k">You owe Vance</div><b class="neg" style="font-size:20px">$${D.debt.toLocaleString('en-US')}</b><div class="owe"><i style="width:${Math.round((1 - D.debt / DEBT) * 100)}%"></i></div></div>`;
      const L = sofar(); if (L.length) h += '<h3>So far</h3><div class="card dim">' + L.map(esc).join('<br>') + '</div>'; if (D.m) h += `<h3>Play one again</h3><div class="plays">${LIST.slice(0, D.m).map((_, i) => row(i)).join('')}</div><p class="dim">Playing one again pays nothing and changes nothing in your story.</p>`;
    }
    b.innerHTML = h; const g = document.getElementById('stGo'); if (g) g.onclick = () => { toggle(); phone(b); }; b.querySelectorAll('[data-play]').forEach(x => x.onclick = () => replay(+x.dataset.play));
  }
  function toggle() { const D = data(); D.paused = !D.paused; if (!D.paused) G.places.clearPin(); G.save(); }
  function replay(i) { if (MI().on || busy() || G.combat.st.wanted || G.inside.on) { G.hud.toast(G.combat.st.wanted ? 'Not with the police looking for you.' : G.inside.on ? 'Go outside first.' : 'Finish or cancel what you are doing first.', 'info'); return; } G.hud.togglePhone(false); start(i, true); }
  people();
  return { data, LIST, phone, toggle, replay, here, talk, face, target, bonus, post, tick, start, passed, left, next, get replaying() { return !!again; } };
})();
