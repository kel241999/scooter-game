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
    lastDay: 0, strikes: 0, chargeCost: 0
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
    if (!st.order) return null;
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
    if (!st.online) { st.offer = null; return; }
    if (!st.order) {
      if (st.offer) { st.offer.ttl -= dt; if (st.offer.ttl <= 0) { st.offer = null; st.nextOffer = 8 + R() * 10; } }
      else { st.nextOffer -= dt; if (st.nextOffer <= 0) { st.offer = makeOffer(); st.nextOffer = 10; if (st.offer) { G.audio && G.audio.chime(0); } } }
      return;
    }
    const o = st.order, tg = target(), d = Math.hypot(P.x - tg.x, P.z - tg.z);
    if (o.stage === 'dropoff') o.temp = Math.max(0, o.temp - dt * (100 / 210));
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
    const tip = Math.round(o.tip * k * 4) / 4, pay = o.base + tip;
    let stars = 5; if (late > 600) stars--; if (late > 1500) stars--; if (o.temp < 35) stars--; if (o.spill) stars -= o.spill > 1 ? 3 : 1;
    if (stars === 5 && R() < .08) stars = 4; stars = G.clamp(stars, 1, 5);
    st.ratings.push(stars); if (st.ratings.length > 40) st.ratings.shift();
    st.cash += pay; st.done++; st.earned += pay; st.log.unshift([clock(), 'Delivery ' + o.house.addr, pay]);
    const note = scout(o.house);
    st.order = null; st.nextOffer = 5 + R() * 8;
    G.audio && G.audio.cash();
    G.hud.toast(`Delivered! ${money(pay)} (tip ${money(tip)}) · ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}`, 'good');
    setTimeout(() => G.hud.toast('Noticed: ' + note, 'scout'), 1400);
    if (rating() < 4.2) G.hud.toast('Runnr: your rating is low. Below 4.0 you can be deactivated.', 'bad');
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
  function isHome(h) { if (!h.sched) return true; const hr = hour(); return !(hr > h.sched.out && hr < h.sched.back); }
  function sleep() {
    const P = G.player.S, now = st.t, next = (day() + (hour() >= 7 ? 1 : 0)) * 86400 + 7 * 3600;
    const slept = (next - now) / 3600;
    st.t = next; P.batt = 1; P.inj = Math.max(0, P.inj - slept * 9);
    G.hud.toast('You slept ' + slept.toFixed(1) + ' hours. Battery full.', 'info'); G.save();
  }
  return { st, update, accept, decline, target, onCrash, rating, hour, day, clock, money, isHome, sleep, scout };
})();

/* save to this browser */
G.save = function () {
  try {
    const P = G.player.S, s = G.runnr.st;
    localStorage.setItem('scoot.save1', JSON.stringify({ v: 1, t: s.t, cash: s.cash, ratings: s.ratings, done: s.done, earned: s.earned, notes: s.notes, log: s.log.slice(0, 40), bills: s.bills, lastDay: s.lastDay, strikes: s.strikes,
      p: { x: P.x, z: P.z, h: P.h, batt: P.batt, inj: P.inj, up: P.up, odo: P.odo } }));
  } catch (e) { }
};
G.load = function () {
  try {
    const d = JSON.parse(localStorage.getItem('scoot.save1') || 'null'); if (!d || d.v !== 1) return false;
    const s = G.runnr.st, P = G.player.S;
    Object.assign(s, { t: d.t, cash: d.cash, ratings: d.ratings, done: d.done, earned: d.earned, notes: d.notes || {}, log: d.log || [], bills: d.bills, lastDay: d.lastDay, strikes: d.strikes || 0 });
    Object.assign(P, { x: d.p.x, z: d.p.z, h: d.p.h, batt: d.p.batt, inj: d.p.inj, up: d.p.up, odo: d.p.odo || 0 });
    return true;
  } catch (e) { return false; }
};
