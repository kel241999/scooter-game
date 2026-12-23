/* runnr: the delivery app (a made-up brand), money, bills on a clock, ratings and the scouting notebook.
   Game time runs 15x real time: a 1.5 minute ride is about 20 game minutes. */
G.TIME_SCALE = 15;
G.runnr = (function () {
  const R = G.rng(Date.now() & 0xffff);
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const st = {
    t: 8.5 * 3600, cash: 23, online: false, offer: null, offerT: 0, nextOffer: 4, order: null, hold: 0,
    ratings: [5, 5, 4, 5, 5, 5, 4, 5, 5, 5, 5, 5, 4, 5, 5, 5, 5, 5, 4, 5], done: 0, earned: 0, notes: {}, log: [],
    bills: [{ name: 'Phone', amt: 55, due: 3 * 86400 - 60, every: 30 * 86400, late: 0 }, { name: 'Room rent', amt: 175, due: 7 * 86400 - 60, every: 7 * 86400, late: 0 }],
    lastDay: 0, strikes: 0, chargeCost: 0, deactivated: 0
  };
  const rating = () => st.ratings.reduce((a, b) => a + b, 0) / st.ratings.length;
  const hour = () => (st.t / 3600) % 24;
  const day = () => Math.floor(st.t / 86400);
  function clock(t = st.t) { const h = Math.floor(t / 3600) % 24, m = Math.floor(t / 60) % 60; return DAYS[Math.floor(t / 86400) % 7] + ' ' + ((h + 11) % 12 + 1) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); }
  function money(v) { return (v < 0 ? '-$' : '$') + Math.abs(v).toFixed(2); }
  function dist(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.z - b.z); }
  function makeOffer() {
    const C = G.city, P = G.player.S;
    const near = C.restaurants.slice().sort((a, b) => dist(a, P) - dist(b, P)).slice(0, 6);
    const rest = G.pick(R, near), house = G.pick(R, C.houses.filter(h => dist(h, rest) > 90 && dist(h, rest) < 420));
    if (!house) return null;
    const meters = dist(P, rest) + dist(rest, house), miles = meters / 1609;
    // pay like the real apps: small base, a little per mile, the tip does the heavy lifting
    const base = 2 + Math.max(0, miles - 1) * .6 + R() * .75, tip = Math.round((R() < .18 ? 0 : 1.5 + R() * 5.5) * 4) / 4;
    const eta = (dist(rest, house) / 5.8 + 35) * G.TIME_SCALE;  // game seconds to drop after pickup
    return { rest, house, base: Math.round(base * 100) / 100, tip, miles, eta, ttl: 18 };
  }
  function accept() {
    if (!st.offer) return;
    st.order = { ...st.offer, stage: 'pickup', temp: 100, spill: 0, t0: null };
    st.offer = null; G.audio && G.audio.chime(1);
    G.hud.toast('Head to ' + st.order.rest.name, 'info');
  }
  function decline() { st.offer = null; st.nextOffer = 6 + R() * 10; }
  function target() {
    const m = G.mission && G.mission.target(); if (m) return m.none ? null : m;
    if (G.life && G.life.trial) return G.life.target();
    if (!st.order) return G.shift.target() || G.lick?.target() || G.living?.target() || G.story?.target() || null;
    const o = st.order, p = o.stage === 'pickup' ? o.rest : o.house;
    return { x: p.x, z: p.z, label: o.stage === 'pickup' ? 'Pick up · ' + o.rest.name : 'Drop off · ' + o.house.addr, col: o.stage === 'pickup' ? [1, .55, .15] : [.15, 1, .55] };
  }
  function onCrash(sev) { if (st.order && st.order.stage === 'dropoff') { st.order.spill += sev > 7 ? 2 : 1; G.hud.toast(sev > 7 ? 'The food is all over the street.' : 'The bag took a hit.', 'bad'); } }
  function update(dt) {
    const P = G.player.S;
    st.t += dt * G.TIME_SCALE;
    // bills come due on the clock
    for (const b of st.bills) if (st.t >= b.due) {
      if (st.cash >= b.amt) { st.cash -= b.amt; st.log.unshift([clock(), b.name + ' paid', -b.amt]); G.hud.toast(b.name + ' paid: ' + money(b.amt), 'info'); b.late = 0; }
      else { b.late++; st.strikes++; const fee = b.name === 'Room rent' ? 25 : 10; st.cash -= fee; st.log.unshift([clock(), b.name + ' late fee', -fee]); G.hud.toast(b.name + ' is overdue! Late fee ' + money(fee), 'bad'); b.amt += 0; b.due = st.t + 86400; continue; }
      b.due += b.every;
    }
    // food money each day at midnight
    if (day() > st.lastDay) { st.lastDay = day(); st.cash -= 9; st.log.unshift([clock(), 'Food', -9]); }
    if (st.deactivated && st.t >= st.deactivated) { st.deactivated = 0; st.ratings = st.ratings.map(() => 4.4); G.hud.toast('Runnr approved your appeal. You can go online again.', 'good'); }
    if (st.deactivated) { st.online = false; st.order = null; }
    if (!st.online) { st.offer = null; return; }
    if (!st.order) {
      if (st.offer) { st.offer.ttl -= dt; if (st.offer.ttl <= 0) { st.offer = null; st.nextOffer = 8 + R() * 10; } }
      else { st.nextOffer -= dt; if (st.nextOffer <= 0) { st.offer = makeOffer(); st.nextOffer = 10; if (st.offer) { G.audio && G.audio.chime(0); } } }
      return;
    }
    const o = st.order, tg = target(), d = Math.hypot(P.x - tg.x, P.z - tg.z);
    if (o.stage === 'dropoff') o.temp = Math.max(0, o.temp - dt * (100 / 210) * (G.player.spec().hot ? .5 : 1));
    if (d < 3.2 && Math.abs(P.v) < 1.2 && P.fall <= 0) {
      st.hold += dt;
      if (st.hold > 1.3) {
        st.hold = 0;
        if (o.stage === 'pickup') { o.stage = 'dropoff'; o.t0 = st.t; G.audio && G.audio.chime(1); G.hud.toast('Picked up. Drop at ' + o.house.addr, 'info'); }
        else complete();
      }
    } else st.hold = 0;
  }
  function complete() {
    const o = st.order, late = (st.t - o.t0) - o.eta;    // game seconds late
    let k = late <= 0 ? 1.15 : late < 600 ? 1 : late < 1500 ? .6 : .25;
    if (o.temp < 35) k *= .5; if (o.spill) k *= o.spill > 1 ? .1 : .5;
    const tip = Math.round(o.tip * k * 4) / 4, pay = o.base + tip + (G.story?.bonus('coop')||0);
    let stars = 5; if (late > 600) stars--; if (late > 1500) stars--; if (o.temp < 35) stars--; if (o.spill) stars -= o.spill > 1 ? 3 : 1;
    if (stars === 5 && R() < .08) stars = 4;
    const recognized = G.combat && G.combat.st.heat > 40 && R() < (G.life && G.life.on('cap', 'bean', 'shades') ? .3 : .6);
    if (recognized) stars--;
    stars = G.clamp(stars, 1, 5);
    st.ratings.push(stars); if (st.ratings.length > 40) st.ratings.shift();
    st.cash += pay; st.done++; st.earned += pay; st.log.unshift([clock(), 'Delivery ' + o.house.addr, pay]);
    const note = scout(o.house);
    if(st.story===1){
      st.story=2; st.online=false;   // chapters.js takes it from here
    }
    st.order = null; st.nextOffer = 5 + R() * 8;
    G.audio && G.audio.cash();
    G.hud.toast(`Delivered! ${money(pay)} (tip ${money(tip)}) · ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}`, 'good');
    setTimeout(() => G.hud.toast('Noticed: ' + note, 'scout'), 1400);
    if (recognized) setTimeout(() => G.hud.toast('The customer recognized you from the news.', 'bad'), 2800);
    if (rating() < 4.0) { st.deactivated = st.t + 3 * 86400; st.online = false; G.hud.toast('Runnr deactivated your account. Your appeal takes 3 days.', 'bad'); }
    else if (rating() < 4.2) G.hud.toast('Runnr: your rating is low. Below 4.0 you get deactivated.', 'bad');
    G.save();
  }
  /* every drop is a look at the house: camera, dog, the car, who is home */
  function scout(h) {
    const homeNow = isHome(h), n = st.notes[h.id] || (st.notes[h.id] = { addr: h.addr, seen: [] });
    n.cam = h.cam; n.dog = h.dog; n.car = h.car ? h.car.name : null;
    n.seen.unshift(clock() + (homeNow ? ': somebody home' : ': looked empty')); n.seen = n.seen.slice(0, 6);
    const bits = [];
    bits.push(h.cam ? 'doorbell camera' : 'no camera');
    if (h.dog) bits.push(h.dog + ' in the back');
    if (h.car && homeNow) bits.push(h.car.name + ' in the driveway'); else if (h.car) bits.push('driveway empty');
    bits.push(homeNow ? 'lights on' : 'nobody home');
    return h.addr + ' · ' + bits.join(', ');
  }
  function isHome(h) { const hr = hour(); if (h.night) return hr > 5.5 && hr < 20.5; if (!h.sched) return true; return !(hr > h.sched.out && hr < h.sched.back); }
  function sleep() {
    const P = G.player.S, now = st.t, next = (day() + (hour() >= 7 ? 1 : 0)) * 86400 + 7 * 3600;
    const slept = (next - now) / 3600;
    st.t = next; P.batt = 1; P.inj = Math.max(0, P.inj - slept * 9);
    G.hud.toast('You slept ' + slept.toFixed(1) + ' hours. Battery full.', 'info'); G.save();
  }
  function firstDrop(){
    st.story=1;st.online=true;
    st.offer=makeOffer();
    if(st.offer) accept(); else st.nextOffer=0;
  }
  return { firstDrop, st, update, accept, decline, target, onCrash, rating, hour, day, clock, money, isHome, sleep, scout };
})();

/* save to this browser */
G.slot=1;
G.slotKey=n=>'scoot.save'+n;
G.save = function () {
  if (!G.slot || G.combat?.st.testMode || G.mission?.on) return false;   // a mission is all or nothing
  try {
    const P = G.player.S, at = G.inside && G.inside.on ? G.inside.on.spot : P.flight?.vault ? P.flight : P, s = G.runnr.st, my = G.life ? G.life.mine() : { up: P.up, batt: P.batt, sc: G.player.SC };
    localStorage.setItem(G.slotKey(G.slot), JSON.stringify({ v: 1, living:G.living?.state, story: s.story, order: s.order, rep: G.shift.rep, t: s.t, cash: s.cash, ratings: s.ratings, done: s.done, earned: s.earned, notes: s.notes, log: s.log.slice(0, 40), bills: s.bills, lastDay: s.lastDay, strikes: s.strikes,
      deactivated: s.deactivated, combat: G.combat ? G.combat.save() : null, tricks: G.tricks ? G.tricks.save() : null, lick: G.lick ? G.lick.save() : null, life: G.life ? G.life.save() : null,
      shut: G.inside ? G.inside.save() : null, p: { x: at.x, z: at.z, h: P.h, batt: my.batt, inj: P.inj, up: my.up, odo: P.odo, mode: P.mode, sc: my.sc } }));
    return true;
  } catch (e) { return false; }
};
G.load = function () {
  if(!G.slot) return false;
  try {
    const raw = localStorage.getItem(G.slotKey(G.slot)), d = JSON.parse(raw || 'null'); if (!d || d.v !== 1) return false;
    if (!d.living && !localStorage.getItem('scoot.before4.' + G.slot)) try { localStorage.setItem('scoot.before4.' + G.slot, raw); } catch (e) { } // keep a copy of saves made before V4
    const s = G.runnr.st, P = G.player.S; if (G.inside) G.inside.load(d.shut);
    Object.assign(s, { t: d.t, cash: d.cash, ratings: d.ratings, done: d.done, earned: d.earned, notes: d.notes || {}, log: d.log || [], bills: d.bills, lastDay: d.lastDay, strikes: d.strikes || 0 });
    Object.assign(P, { x: d.p.x, z: d.p.z, h: d.p.h, batt: d.p.batt, inj: Math.min(d.p.inj, 90), up: d.p.up, odo: d.p.odo || 0 });
    if (d.p.mode === 'walk' && d.p.sc) { P.mode = 'walk'; Object.assign(G.player.SC, d.p.sc); }
    G.shift.rep = d.rep || 0; s.deactivated = d.deactivated || 0;
    G.living?.load(d.living); G.tricks?.load(d.tricks); G.lick?.load(d.lick); G.life?.load(d.life);
    s.story=d.story || 0;
    if(d.order){s.order=d.order;s.online=true;}
    if (G.combat) G.combat.load(d.combat?.test ? {armor:d.combat.armor, vest:d.combat.vest} : d.combat);
    if(d.combat?.test && !localStorage.getItem('scoot.legacyTest')) localStorage.setItem('scoot.legacyTest',JSON.stringify(d));
    // a save from the old, smaller map: start at home
    if (d.v === 1 && !d.combat) { const H = G.city.home; Object.assign(P, { x: H.x + 3.2, z: H.z + 1.2, h: 0, mode: 'ride' }); }
    return true;
  } catch (e) { return false; }
};
