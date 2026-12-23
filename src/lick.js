/* lick: hitting a house. Every delivery fills the notebook; a house you know can be planned (which way in, somebody to keep
   watch). Then you go there, get in quietly or loudly, take what fits in the bag, get away on the scooter and sell it at
   Cash Express. Noise is what gives you away: quiet hands get a bonus and no police, loud ones get everything fast and a chase. */
G.lick = (function () {
  const cl = G.clamp, sm = G.smooth, R = Math.random, P = () => G.player.S, $ = id => document.getElementById(id), CAP = 8, cap = () => CAP + (G.life ? G.life.room() : 0), REST = 4;   // CAP: what your backpack holds, cap(): with a bigger bag or a box on the scooter. REST: days a house is left alone after a hit
  const st = { done: {}, cams: {}, bag: [], deals: 0, jobs: 0, ghosts: 0, best: 0, seen: {}, told: 0, hint: 0 };   // saved
  let plan = null, open = null, job = null;   // where you are going, the way in you are working on, the house you are inside
  const toast = (m, k) => G.hud && G.hud.toast(m, k), snd = (k, ...a) => G.audio && G.audio[k] && G.audio[k](...a), H = id => G.city.houses[id], day = () => G.runnr.day(), money = v => '$' + Math.round(v).toLocaleString('en-US');
  const skill = () => G.tricks && G.tricks.st.sk.sneak != null ? G.tricks.L('sneak') : 0, used = () => st.bag.reduce((a, q) => a + q.s, 0), worth = () => st.bag.reduce((a, q) => a + q.v, 0);

  /* ---------- what is worth taking: price range on the street, room it needs in the bag, seconds, noise, where it stands ---------- */
  const LOOT = {
    tv: { n: 'TV', v: [190, 340], s: 5, t: 2.6, noise: 30, at: [-3.33, .48, -2.4, Math.PI / 2] },
    console: { n: 'Game console', v: [110, 190], s: 2, t: 1.3, noise: 13, at: [-3.3, .48, -1.68, Math.PI / 2] },
    laptop: { n: 'Laptop', v: [140, 280], s: 2, t: .8, noise: 6, at: [-1.2, .41, -2.5, 1.9] },
    tablet: { n: 'Tablet', v: [80, 160], s: 1, t: .7, noise: 4, at: [.5, .5, -1.9, -1.3] },
    jar: { n: 'Cookie jar cash', v: [40, 150], s: 0, t: .9, noise: 9, at: [3.28, .92, -3.55, -1.6] },
    purse: { n: 'Wallet', v: [30, 120], s: 0, t: .6, noise: 3, at: [3.2, .92, -1.72, -1.2] },
    jewels: { n: 'Jewelry box', v: [150, 380], s: 1, t: 1.2, noise: 9, at: [3.3, .935, 1.62, -1.57] },
    watch: { n: 'Watch', v: [70, 210], s: 1, t: .6, noise: 3, at: [3.25, .935, 2.45, -1.4] },
    camera: { n: 'Camera', v: [120, 240], s: 1, t: .7, noise: 4, at: [-1.24, .5, 4.02, 2.7] },
    shoes: { n: 'Fresh sneakers', v: [70, 180], s: 2, t: .7, noise: 4, at: [1.5, .13, 4.08, 3.14] },
    safe: { n: 'Small safe', v: [420, 950], s: 6, t: 4.2, noise: 46, at: [.3, 0, 4.08, 3.14] }
  };
  /* the same house holds the same things until it has been hit; richer houses hold more */
  function stock(h) {
    const r = G.rng(h.id * 977 + (st.done[h.id] != null ? st.done[h.id] * 31 + 7 : 0) + 5), k = h.tier > 1 ? 1.4 : 1, out = [], want = { tv: .85, console: .55, laptop: .7, tablet: .45, jar: .7, purse: .8, jewels: h.tier > 1 ? .85 : .45, watch: .5, camera: .4, shoes: .55, safe: h.tier > 1 ? .55 : .16 };
    for (const id in LOOT) if (r() < want[id]) out.push({ id, v: Math.round(G.lerp(...LOOT[id].v, r()) * k / 5) * 5 }); return out;
  }
  /* the most a bag can hold from there */
  function haul(h, room = cap()) { const best = new Array(room + 1).fill(0); for (const q of stock(h)) for (let s = room; s >= LOOT[q.id].s; s--) best[s] = Math.max(best[s], best[s - LOOT[q.id].s] + q.v); return best[room]; }

  /* ---------- who is in ---------- */
  const inside_ = h => G.runnr.isHome(h), asleep = h => { const t = G.runnr.hour(); return h.night ? t > 7.5 && t < 15 : t >= 23 || t < 6; };
  const awake = h => inside_(h) && !asleep(h);
  function whoText(h, known) {
    const t = v => { const q = Math.round(v) % 24; return ((q + 11) % 12 + 1) + (q < 12 ? ' AM' : ' PM'); }; if (!known) return 'You have not seen enough to know when they are out. One more drop would tell you.';
    if (h.night) return 'Works nights. Out from about 8 PM to 6 AM.'; if (!h.sched) return 'Somebody is always home. Asleep from 11 PM to 6 AM.'; return `Out from about ${t(h.sched.out)} to ${t(h.sched.back)}. Asleep from 11 PM.`;
  }
  const looks = id => { const n = G.runnr.st.notes[id]; return (n ? n.seen.length : 0) + (st.seen[id] || 0); };
  const cam = h => h.cam || !!st.cams[h.id], rest = h => st.done[h.id] == null ? 0 : Math.max(0, st.done[h.id] + REST - day());

  /* ---------- planning, on the phone ---------- */
  const WAYS = { back: ['Back door', 'Quiet. Work the lock without slipping.'], window: ['Back window', 'Quick, but the glass makes noise.'], front: ['Front door', 'Three kicks and you are in. Everybody hears it.'] };
  function note(id) {
    const h = H(id); if (!h) return ''; if (rest(h)) return `<div class="lk"><span class="dim">You hit this one. Let it cool down for ${rest(h)} more day${rest(h) > 1 ? 's' : ''}.</span></div>`; if (plan && plan.id === id) return '<div class="lk"><span>This is the one.</span><button data-lk="' + id + '">Change plan</button></div>';
    const top = haul(h); return `<div class="lk"><span>${looks(id) > 1 ? 'Looks like ' + money(Math.round(top * .45 / 10) * 10) + ' to ' + money(top) : 'Worth another look'}</span><button data-lk="${id}">Plan a lick</button></div>`;
  }
  function bind(b) { b.querySelectorAll('[data-lk]').forEach(x => x.onclick = () => draft(b, +x.dataset.lk)); }
  let pick = null;
  function draft(b, id) {
    const h = H(id), known = looks(id) > 1, eyes = G.runnr.st.story >= 2 || !G.slot, seg = (key, list, cur) => `<div class="seg">${list.map(([v, n]) => `<button data-p="${key}:${v}" class="${cur === v ? 'on' : ''}">${n}</button>`).join('')}</div>`; if (!pick || pick.id !== id) pick = { id, way: 'back', eyes: false };
    b.innerHTML = `<h3>${h.addr}</h3><div class="card"><div class="k">Who is home</div>${whoText(h, known)}<div class="dim">Right now: ${!known ? 'you cannot tell' : awake(h) ? 'somebody is up' : inside_(h) ? 'asleep' : 'nobody home'}</div></div>
      <div class="card"><div class="k">What to look out for</div>${cam(h) ? 'A doorbell camera at the front' : 'No camera'}${h.dog ? '. ' + h.dog[0].toUpperCase() + h.dog.slice(1) + ' in the back yard, and it barks' : ''}.</div>
      <div class="card"><div class="k">Way in</div>${seg('way', Object.entries(WAYS).map(([k, w]) => [k, w[0]]), pick.way)}<div class="dim" style="margin-top:6px">${WAYS[pick.way][1]}</div></div>
      <div class="card"><div class="k">Lookout</div>${eyes ? seg('eyes', [['0', 'Nobody'], ['1', 'Rios · takes 20%']], pick.eyes ? '1' : '0') + `<div class="dim" style="margin-top:6px">${pick.eyes ? 'Rios talks to the neighbors. You have longer before anybody gets suspicious, and longer before the police show up.' : 'Nobody to split with, nobody to warn you.'}</div>` : '<span class="dim">You do not know anybody you would trust with this yet.</span>'}</div>
      <div class="card dim">Your bag holds ${cap()}${used() ? ', and ' + used() + ' of it is full. Sell that first at Cash Express.' : '. Big things take most of it.'} Park the scooter close and pointed the right way.</div>
      <button class="toggle" id="lkGo">Go to the house</button><button class="toggle off" id="lkNo">${plan && plan.id === id ? 'Drop the plan' : 'Back'}</button>`;
    b.querySelectorAll('[data-p]').forEach(x => x.onclick = () => { const [k, v] = x.dataset.p.split(':'); pick[k] = k === 'eyes' ? v === '1' : v; draft(b, id); });
    $('lkGo').onclick = () => { const s = G.runnr.st; if (s.order || G.shift.target()) { toast('Finish or cancel your job first.', 'info'); return; } start(pick); G.hud.togglePhone(false); }; $('lkNo').onclick = () => { if (plan && plan.id === id) plan = null; pick = null; G.hud.openApp('notes'); };
  }
  function start(q) { plan = { ...q }; pick = null; const s = G.runnr.st; s.online = false; s.offer = null; G.places.clearPin && G.places.clearPin(); toast(WAYS[plan.way][0] + ' · ' + H(plan.id).addr + '. Go on foot for the last bit.', 'info'); }
  /* the marker: the house while there is a plan, the pawn shop while the bag has something in it */
  function target() {
    if (plan) { const h = H(plan.id), w = h.ways[plan.way]; return { x: w.x, z: w.z, label: h.addr + ' · ' + WAYS[plan.way][0], info: awake(h) ? 'Somebody is up' : inside_(h) ? 'Asleep' : 'Nobody home', col: [.72, .35, 1] }; }
    if (st.bag.length && !G.living?.state.favor) { const p = P(), q = G.city.places.shops.filter(s => s.type === 'pawn').sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; if (q) return { x: q.x, z: q.z, label: 'Sell it · ' + q.name, info: 'Bag ' + used() + ' / ' + CAP + ' · about ' + money(worth() * rate()), col: [.72, .35, 1] }; } return null;
  }

  /* ---------- getting in ---------- */
  function here() {   // out on the street
    const p = P(); if (open) return open.way === 'window' ? null : { lick: true, label: open.way === 'back' ? 'NOW' : 'KICK' }; if (!plan || p.mode !== 'walk' || p.flight || p.fall > 0) return null; const w = H(plan.id).ways[plan.way]; if (Math.hypot(p.x - w.x, p.z - w.z) > (plan.way === 'front' ? 3.1 : 1.7)) return null;
    return { lick: true, label: { back: 'PICK THE LOCK', window: 'BREAK THE WINDOW', front: 'KICK IT IN' }[plan.way] };
  }
  const zone = n => { const w = Math.max(.13, .25 - n * .035 + skill() * .012); return { lo: .12 + R() * (.76 - w), w }; };
  function tap() {
    const p = P(), c = G.combat.st; if (!open) {
      const h = H(plan.id), w = h.ways[plan.way]; if (c.wanted || c.heat > 25) return toast('Not with the police looking for you.', 'bad'); if (awake(h)) return toast('Somebody is up in there. Come back when they are out or asleep.', 'bad');
      Object.assign(p, { x: w.x, z: w.z, h: w.h, v: 0 }); open = { way: plan.way, h, n: 0, need: plan.way === 'window' ? 1 : 3, noise: 0, x: 0, v: .85, bad: 0, z: zone(0), t: 0, act: 0, out: 0 }; if (plan.way === 'back') { snd('click'); return; }
    }
    if (open.act > 0) return;
    if (open.way === 'back') { const z = open.z; if (open.x > z.lo && open.x < z.lo + z.w) { open.n++; open.v += .2; open.z = zone(open.n); snd('tick', open.n * 3); } else { open.bad++; open.noise += 11; open.miss = .3; snd('clank'); if (open.bad === 3) G.combat.crime('prowl', 6, p.x, p.z); } }
    else { open.act = open.way === 'front' ? .62 : .5; open.n++; }
    if (open.way === 'back' && open.n >= open.need) enter();
  }
  /* working on the door: runs every step while you are outside */
  function outside(dt) {
    const p = P(); if (plan && plan.t == null && Math.hypot(p.x - H(plan.id).x, p.z - H(plan.id).z) < 16) { plan.t = 0; const h = H(plan.id); if (!st.seen[h.id]) { st.seen[h.id] = 1; toast('Cased it: ' + (awake(h) ? 'somebody is up' : inside_(h) ? 'they are asleep' : 'nobody home') + (cam(h) ? ', camera at the front' : '') + (h.dog ? ', ' + h.dog + ' in the back' : '') + '.', 'scout'); } }
    if (!st.hint && !st.jobs && !plan && G.slot && G.runnr.st.story >= 2 && !G.runnr.st.order && !G.combat.st.wanted && Object.keys(G.runnr.st.notes).length > 1) { st.hint = 1; toast('Rios · You see a lot of houses on this job. Look through the Notes on your phone.', 'scout'); }
    if (!open) return; const i = G.input; open.t += dt; open.miss = Math.max(0, (open.miss || 0) - dt); if (G.combat.st.wanted || p.fall > 0 || p.mode !== 'walk') { open = null; return; }
    if (Math.hypot(i.mx || 0, i.my || 0) > .6 && open.act <= 0) { if ((open.out += dt) > .3) { open = null; return; } } else open.out = 0;   // walk away from it
    if (open.way === 'back') { const q = open.t * open.v; open.x = 1 - Math.abs((q % 2) - 1); }
    if (open.act > 0) { const a0 = open.act; open.act -= dt; if (a0 > .28 && open.act <= .28) { p.shake = open.way === 'front' ? .9 : .4; snd(open.way === 'front' ? 'thud' : 'glass', 1.4); if (open.way === 'front') snd('crash', .5); G.combat.crime(open.way === 'front' ? 'break' : 'prowl', open.way === 'front' ? 11 : 5, p.x, p.z, { loud: open.way === 'front' }); G.peds.panic && open.way === 'front' && G.peds.panic(p.x, p.z, 14); } if (open.act <= 0 && open.n >= open.need) enter(); }
  }

  /* ---------- inside ---------- */
  const DOOR = { front: [1.55, -4.05, 0], back: [3.0, 3.85, Math.PI], window: [2.5, 3.7, Math.PI] };
  function enter() {
    const h = open.h, d = DOOR[open.way], who = inside_(h), n = open.way === 'front' ? 100 : (open.way === 'window' ? 42 : 6) + open.noise * .6 + (h.dog && open.way !== 'front' ? 14 : 0);
    job = { h, way: open.way, eyes: plan.eyes, x: d[0], z: d[1], a: d[2], v: 0, ox: d[0], oz: d[1], loot: stock(h).map(q => ({ ...LOOT[q.id], id: q.id, v: q.v, gone: 0 })), took: [], noise: Math.min(n, 100), floor: 0, top: 0, who, wake: 0, alarm: false, eta: 0, t: 0, hold: 0, near: null, flash: 0, bed: who ? { look: G.PEOPLE.randomLook(G.rng(h.id * 13 + 1)), x: -2.35, z: 3.05, up: 0 } : null };
    open = null; G.aim && G.aim.reset(); P().v = 0; view.cut = true; fade = 1; seen = {}; camX = job.x; camZ = job.z; document.body.classList.add('inlick'); snd('door'); if (job.way === 'front') alarm();
    if (st.told < 3) { st.told++; toast(who ? 'They are asleep. Push the stick a little to sneak. Hold the button to take something.' : 'Nobody home. Hold the button to take something. RUN is loud.', 'info'); }
  }
  function alarm() {
    if (job.alarm) return; job.alarm = true; job.eta = (job.way === 'front' ? 46 : 32) + (job.eyes ? 16 : 0) + skill(); snd('chime', 0); if (job.bed) { job.bed.awake = true; toast('WHO IS THERE?! They are calling the police.', 'bad'); } else toast(job.way === 'front' ? 'The whole street heard that. Grab and go.' : 'A neighbor heard you. The police are on the way.', 'bad');
  }
  const blocked = (x, z) => { if (x < -3.32 || x > 3.32 || z < -4.32 || z > 4.12) return true; for (const b of G.ROOMS.BOXES) if (x > b[0] - .24 && x < b[1] + .24 && z > b[2] - .24 && z < b[3] + .24) return true; return false; };
  function step(dt) {
    const j = job, i = G.input, p = P(), m = Math.min(1, Math.hypot(i.mx || 0, i.my || 0)), run = !!i.run && m > .15, load = used() / cap(), tapped = !!i.enterTap; G.runnr.st.t += dt * G.TIME_SCALE; j.t += dt; i.jump = i.tapFire = i.mountTap = i.enterTap = false;
    const want = m < .12 || j.hold > 0 ? 0 : (run ? 4.1 : m < .62 ? 1.05 : 2.1) * (1 - .22 * load); j.v += cl(want - j.v, -14 * dt, 9 * dt);
    if (m > .12 && j.hold <= 0) { j.dx = -i.mx / Math.hypot(i.mx, i.my); j.dz = i.my / Math.hypot(i.mx, i.my); j.a += G.angDiff(j.a, Math.atan2(j.dx, j.dz)) * Math.min(1, dt * 12); }
    if (j.v > .02) { const nx = j.x + (j.dx || 0) * j.v * dt, nz = j.z + (j.dz || 0) * j.v * dt; if (!blocked(nx, j.z)) j.x = nx; if (!blocked(j.x, nz)) j.z = nz; j.step = (j.step || 0) + j.v * dt; if (j.step > (run ? 1.1 : .75)) { j.step = 0; if (j.v > 1.4) snd('step', j.v); } }
    // how much of a racket you are making. Standing still lets it settle, but the longer you stay the less it takes
    const hush = (1 - skill() * .055) * (j.eyes && !j.who ? .8 : 1), n0 = j.noise; j.floor = Math.min(62, j.floor + dt * (j.eyes ? .28 : .5)); j.noise += (j.v > 3 ? 30 : j.v > 1.4 ? 7.5 : 0) * hush * dt; if (j.v < 1.4 && j.hold <= 0) j.noise -= 11 * dt; j.noise = Math.max(j.floor, j.noise);
    // the closest thing you can take, or the way out
    let near = null, bd = 1.12; for (const q of j.loot) if (!q.gone) { const d = Math.hypot(q.at[0] - j.x, q.at[2] - j.z); if (d < bd) { bd = d; near = q; } } if (near !== j.near) { j.near = near; j.hold = 0; } j.exit = Math.hypot(j.x - j.ox, j.z - j.oz) < .95 && (!near || j.t < 1.2 || bd > .8);
    if (near && !j.exit && i.act) { if (near.s + used() > cap()) { if (!j.full) { j.full = true; toast('No room for the ' + near.n.toLowerCase() + '. The bag holds ' + cap() + '.', 'bad'); snd('dry'); } j.hold = 0; } else { j.hold += dt * (1 + skill() * .05) * (j.alarm ? 1.35 : 1); j.noise += near.noise / near.t * hush * dt; if (j.hold >= near.t) take(near); } } else { j.hold = 0; j.full = false; }
    if (j.exit && (tapped || (i.act && !j.latch)) && j.t > .8) { leave(); return; }   // a tap shorter than a frame counts too j.latch = !!i.act;
    j.top = Math.max(j.top, j.noise); if (!j.alarm) { if (j.noise >= 100) alarm(); else if (j.who && j.noise > 66 && n0 <= 66) toast('They are stirring. Stop moving.', 'bad'); else if (!j.who && j.noise > 80 && n0 <= 80) toast('Too loud. Slow down.', 'bad'); }
    else { j.noise = 100; j.eta -= dt; if (j.bed) j.bed.up = Math.min(1, j.bed.up + dt * 1.4); if (j.eta < 10 && !j.siren) { j.siren = true; toast('Sirens. Get out!', 'bad'); } if (j.eta <= 0) { leave(); return; } }
    snd('siren', j.alarm ? Math.max(6, j.eta * 9) : Infinity); p.v = 0;
  }
  function take(q) { q.gone = 1; job.hold = 0; job.near = null; const e = { id: q.id, n: q.n, v: q.v, s: q.s }; st.bag.push(e); job.took.push(e); snd('cash'); G.audio && G.audio.pop && G.audio.pop(.5); if (G.tricks && G.tricks.gain) G.tricks.gain('sneak', 4 + q.s); }
  function leave() {
    const j = job, h = j.h, w = h.ways[j.way], p = P(), c = G.combat.st, late = j.alarm && j.eta <= 0, got = j.took.reduce((a, q) => a + q.v, 0), out = j.way === 'front' ? { x: h.x, z: h.z } : w; job = null; plan = null; document.body.classList.remove('inlick'); snd('siren', Infinity); snd('door');
    Object.assign(p, { mode: 'walk', x: out.x, z: out.z, h: w.h + Math.PI, v: 0, fall: 0, y: G.city.groundY(out.x, out.z) }); G.camJump = true; G.look.dx = G.look.dy = 0; G.input.act = G.input.jump = G.input.tapFire = G.input.enterTap = false; st.jobs++; if (got) st.done[h.id] = day(); if (got > st.best) st.best = got;
    if (j.eyes && got) { let cut = got * .2; toast('Rios takes 20% when you sell.', 'info'); st.cut = (st.cut || 0) + cut; }
    if (j.alarm) { if (!cam(h)) st.cams[h.id] = 1; G.combat.report(late ? 72 : j.way === 'front' ? 58 : 46, out.x, out.z); if (late) { G.combat.cops(out.x, out.z, 2); toast('They are already outside!', 'bad'); } else toast('Get to the scooter and lose them. ' + (got ? 'You are carrying ' + money(got) + '.' : ''), 'bad'); }
    else if (got) { const ghost = j.top < 60; if (ghost) st.ghosts++; const x = ghost ? Math.round(got * .15) : 0; if (x) st.bag[st.bag.length - 1].v += x; if (G.tricks && G.tricks.gain) G.tricks.gain('sneak', ghost ? 45 : 18); if (G.hud.banner) G.hud.banner(ghost ? 'GHOST' : 'CLEAN', ghost ? 'Nobody heard a thing. Worth ' + money(got + x) + ' on the street.' : money(got) + ' in the bag. Sell it at Cash Express.', false); snd('level'); }
    else toast('You left with nothing.', 'info'); G.save && G.save();
  }
  /* going down or getting caught: they keep what you were carrying */
  function lost() { open = null; plan = null; if (job) { job = null; document.body.classList.remove('inlick'); snd('siren', Infinity); } if (st.bag.length) { toast('They took everything in the bag.', 'bad'); st.bag = []; st.cut = 0; } }

  /* ---------- selling ---------- */
  const rate = () => .5 + Math.min(.15, st.deals * .015);
  function sell(room) {
    const back = () => sell(room), total = Math.round(worth() * rate()), cut = Math.min(total, Math.round((st.cut || 0) * rate())), pay = total - cut, B = [];
    if (st.bag.length) B.push(['Sell everything · +' + money(pay), () => { const s = G.runnr.st; s.cash += pay; s.earned += 0; s.log.unshift([G.runnr.clock(), 'Cash Express', pay]); st.bag = []; st.cut = 0; st.deals++; snd('cash'); G.save(); G.living.panel(room.name, 'Counted it twice. ' + money(pay) + ' in your pocket' + (cut ? ', ' + money(cut) + ' sent to Rios' : '') + '. Come back with more and the price gets better.', []); }]);
    G.living.panel(room.name, st.bag.length ? 'No receipts, no questions. ' + st.bag.map(q => q.n + ' ' + money(q.v * rate())).join(', ') + '. I pay ' + Math.round(rate() * 100) + '% of what it is worth.' : 'I buy things. No receipts, no questions. You have nothing for me yet: look through the notes on your phone and find a house.', B); void back;
  }

  /* ---------- what you see: the house from above, dark, with your light on it ---------- */
  const view = { eye: [0, 5, -6], at: [0, 0, 0], focus: [0, 0, 0], fov: .9, yaw: 0, up: [0, 1, 0], indoor: true }, shot = { chunks: [], items: [], chars: [], fx: [], parts: null, hurt: 0, gray: 0, fade: 0, indoor: true }, M = {};
  let fade = 0, camX = 0, camZ = 0, seen = {};
  function meshes() {
    const MB = G.MB, MT = G.MAT, C = G.col, L = v => [v, v, v], mk = fn => { const m = new MB(256); m.p3 = 1; fn(m); return G.R.mesh(m); }, blk = C('#111214');
    M.tv = mk(m => { m.m(MT.plastic, () => { m.bbox(0, 0, .12, .5, .015, .2, blk, .005); m.box(0, .01, .1, .08, .09, .03, blk); m.bbox(0, .08, .12, 1.25, .73, .04, blk, .01); }); m.m(MT.gloss, () => m.box(0, .1, .1425, 1.2, .68, .002, C('#0a0f18'))); });
    M.console = mk(m => { m.m(MT.plastic, () => { m.bbox(0, 0, 0, .32, .07, .26, C('#e8e8ea'), .02); m.bbox(.05, .07, .02, .15, .035, .09, C('#1c1d20'), .016); }); m.m(MT.lens, () => m.box(0, .035, .131, .2, .006, .002, C('#4aa8ff'), .6)); });
    M.laptop = mk(m => { m.m(MT.steel, () => { m.bbox(0, 0, 0, .34, .016, .23, L(.55), .006); m.xform(G.M4.mul(G.M4.trs(0, .012, -.115, 0), G.M4.Rx(-.32)), () => m.bbox(0, 0, 0, .34, .22, .01, L(.5), .004)); }); m.m(MT.lens, () => m.xform(G.M4.mul(G.M4.trs(0, .022, -.108, 0), G.M4.Rx(-.32)), () => m.box(0, 0, 0, .31, .19, .002, C('#8ab8e8'), .35))); });
    M.tablet = mk(m => { m.m(MT.gloss, () => m.bbox(0, 0, 0, .19, .01, .26, blk, .005)); m.m(MT.lens, () => m.box(0, .0105, 0, .165, .001, .235, C('#7aa8d8'), .3)); });
    M.jar = mk(m => { m.m(MT.gloss, () => { m.lathe([[.07, 0], [.095, .04], [.095, .15], [.07, .18]], C('#c8582a'), 18); m.at(0, .18, 0, 0, () => m.lathe([[.075, 0], [.075, .012], [.02, .04], [.022, .06], [0, .065]], C('#e8dcc0'), 18)); }); });
    M.purse = mk(m => { m.m(MT.plastic, () => { m.bbox(0, 0, 0, .13, .025, .1, C('#5a3420'), .01); m.box(.02, .026, .01, .09, .002, .05, C('#3f8a4a')); }); });
    M.jewels = mk(m => { m.m(MT.wood, () => { m.bbox(0, 0, 0, .26, .11, .17, C('#6a2a24'), .01); m.xform(G.M4.mul(G.M4.trs(0, .11, -.085, 0), G.M4.Rx(-1.1)), () => m.bbox(0, 0, .085, .26, .03, .17, C('#6a2a24'), .008)); }); m.m(MT.chrome, () => { for (let k = 0; k < 7; k++) m.sphere(-.09 + k * .03, .115, .01 + (k % 3) * .025, .013, .013, .013, C(k % 2 ? '#e8c25a' : '#dfe6ee'), 8, 6); }); });
    M.watch = mk(m => { m.m(MT.chrome, () => { m.at(0, .035, 0, 0, () => m.xform(G.M4.Rx(.4), () => m.lathe([[.026, 0], [.028, .008], [.0, .009]], C('#e0b050'), 16))); const Q = []; for (let k = 0; k <= 14; k++) { const a = k / 14 * 6.283; Q.push([0, .03 + Math.sin(a) * .028, Math.cos(a) * .036]); } m.tube(Q, .008, C('#e0b050'), 5); }); });
    M.camera = mk(m => { m.m(MT.plastic, () => { m.bbox(0, 0, 0, .14, .09, .06, blk, .012); m.bbox(0, .09, 0, .05, .025, .05, blk, .008); }); m.m(MT.gloss, () => m.xform(G.M4.mul(G.M4.trs(0, .045, .03, 0), G.M4.Rx(Math.PI / 2)), () => m.lathe([[.034, 0], [.034, .06], [.028, .062], [0, .05]], C('#16171a'), 18))); });
    M.shoes = mk(m => { m.m(MT.fabric, () => m.bbox(0, 0, 0, .34, .13, .22, C('#d8301c'), .008)); m.m(MT.plastic, () => { for (const s of [-1, 1]) { m.bbox(s * .055, .13, .01, .08, .035, .25, L(.8), .015); m.bbox(s * .055, .16, -.03, .075, .06, .15, C('#e8e8ea'), .025); } }); });
    M.safe = mk(m => { m.m(MT.gloss, () => { m.bbox(0, 0, 0, .46, .5, .42, C('#3a4048'), .015); m.bbox(0, .04, .212, .39, .42, .02, C('#4a525c'), .008); }); m.m(MT.chrome, () => { m.xform(G.M4.mul(G.M4.trs(-.06, .28, .222, 0), G.M4.Rx(Math.PI / 2)), () => m.lathe([[.05, 0], [.05, .02], [.03, .03], [0, .032]], L(.75), 20)); m.rod([.1, .22, .23], [.1, .34, .23], .012, L(.7), 8); }); });
  }
  function draw(dt) {
    if (!M.tv) meshes(); const j = job, Q = G.ROOMS.get('crib', '' + j.h.id % 5), X = G.ROOMS.X0, T = G.M4, tall = innerHeight > innerWidth, env = G.atmos(dt, G.runnr.hour()), day_ = env.day, lampOn = j.bed && j.bed.awake, bright = day_ > .3;
    fade = Math.max(0, fade - dt * 2.2); const e = Math.min(1, dt * 5); camX += (cl(j.x, -2.4, 2.4) - camX) * e; camZ += (cl(j.z, -3.4, 3.2) - camZ) * e;
    view.eye = [X + camX * .72, tall ? 7.0 : 5.3, camZ - (tall ? 4.7 : 4.0)]; view.at = [X + camX * .86, .35, camZ + (tall ? .35 : .45)]; view.focus = [X + j.x, 0, j.z]; view.fov = tall ? .98 : .84;
    // night comes in blue at the windows, day comes in white; the rest is your torch, or their lamps once they are up
    const amb = lampOn ? .20 : G.lerp(.092, .46, day_), tint = lampOn ? [1, .86, .68] : [G.lerp(.62, 1, day_), G.lerp(.78, 1, day_), G.lerp(1.25, 1.02, day_)]; env.sh = new Float32Array(27); for (let i = 0; i < 3; i++) { env.sh[i] = amb * tint[i]; env.sh[3 + i] = amb * tint[i] * .22; }
    const flick = j.alarm && j.eta < 16 ? Math.floor(G.clockMs / 190) % 4 : -1, pol = flick === 0 ? [1, .06, .04] : flick === 2 ? [.08, .2, 1] : null, win = pol ? pol.map(v => v * 16) : bright ? [17, 16.4, 15] : [1.7, 2.5, 4.6];
    Object.assign(env, { sun: [.4, .8, -.45], sunC: [0, 0, 0], gndC: tint.map(v => v * amb * .5), night: 1, fogD: 0, air: 0, wet: 0, rain: 0, star: 0, expo: .66, key: .27, bloom: .05, tint: [1, 1, 1], sat: 1.08 }); const L = [], fx = Math.sin(j.a), fz = Math.cos(j.a), hx = X + j.x + fx * .3, hz = j.z + fz * .3;
    if (!bright && !lampOn) L.push({ x: hx, y: 1.35, z: hz, r: 8.5, cr: 21, cg: 19.5, cb: 16, dx: fx * .93, dy: -.36, dz: fz * .93, cone: .80, shadow: 0 }, { x: X + j.x, y: 1.9, z: j.z, r: 3.0, cr: 1.1, cg: 1.2, cb: 1.5, dx: 0, dy: -1, dz: 0, cone: null }); if (lampOn) for (const l of Q.lamps) L.push({ x: X + l.x, y: l.y, z: l.z, r: l.r, cr: l.c[0] * l.k, cg: l.c[1] * l.k, cb: l.c[2] * l.k, dx: 0, dy: -1, dz: 0, cone: l.cone, shadow: l.sh ? 1 : 0 });
    if (!lampOn && !bright) L.push({ x: X - 1.35, y: .95, z: 4.0, r: 2.4, cr: .9, cg: .5, cb: .22, dx: 0, dy: 0, dz: 0, cone: null });   // the clock by the bed
    for (const [x, y, z, s] of [[3.3, 1.75, -2.7, -1], [-3.3, 1.65, 1.35, 1]]) L.push({ x: X + x, y, z, r: 6, cr: win[0], cg: win[1], cb: win[2], dx: s * .86, dy: -.5, dz: 0, cone: .25 }); L.sort((a, b) => (b.shadow || 0) - (a.shadow || 0)); env.lights = L; G.night = 1; G.flashK = 1;
    const items = shot.items = [], chars = shot.chars = [], glow = shot.fx = [], sc = { items, chars, fx: glow, cam: view }; shot.chunks = [Q.chunk]; shot.fade = fade; shot.hurt = j.alarm ? .10 + .06 * Math.sin(G.clockMs / 130) : 0;
    for (const [x, y, z, w, h, ry] of Q.panes) items.push({ mesh: bright ? G.ROOMS.day : G.ROOMS.night, m: T.mul(T.trs(X + x, y, z, ry), new Float32Array([w, 0, 0, 0, 0, h, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])), emi: bright ? .10 + .62 * day_ : .2, ns: true });
    const pulse = .55 + .35 * Math.sin(G.clockMs / 230), ring = (x, z, s, c, a) => glow.push({ mesh: G.models.ring, m: new Float32Array([s, 0, 0, 0, 0, 1, 0, 0, 0, 0, s, 0, X + x, .02, z, 1]), col: c, a });
    for (const q of j.loot) if (!q.gone) { const [x, y, z, a] = q.at, on = q === j.near, up = on && j.hold > 0 ? Math.min(.16, j.hold / q.t * .16) : 0; items.push({ mesh: M[q.id], m: T.trs(X + x, y + up, z, a), emi: 1 }); glow.push({ mesh: G.models.fx.glow, m: board([X + x, y + .16, z], on ? .42 : .24), col: on ? [.75, .42, 1.2] : [.34, .2, .55], a: on ? .9 : pulse * .55 }); }
    ring(j.ox, j.oz, .36, j.alarm ? [1.5, .3, .2] : [.4, 1.2, .5], .5 + .4 * pulse); const act = { v: j.v }; if (j.hold > 0) act.squat = .75; else if (j.v < 1.5 && !j.alarm) act.low = j.v > .2 ? .5 : .28; G.PEOPLE.draw(sc, P(), X + j.x, 0, j.z, j.a, G.player.look, act);
    if (j.bed) { const b = j.bed, u = sm(.1, 1, b.up); if (u < .02) G.PEOPLE.draw(sc, b, X + b.x, .47, b.z, Math.PI, b.look, { down: 1, prone: false }); else G.PEOPLE.draw(sc, b, X + G.lerp(b.x, -1.35, u), 0, G.lerp(b.z, 2.6, u), Math.atan2(j.x + 1.35, j.z - 2.6), b.look, { phone: 2, look: [X + j.x, 1.5, j.z] }); }
    G.R.frame(env, view, shot, Math.max(dt, .001), G.simT); display();
  }
  function board(p, s) { const f0 = [view.at[0] - view.eye[0], view.at[1] - view.eye[1], view.at[2] - view.eye[2]], l = Math.hypot(...f0), f = f0.map(v => v / l); let r = [f[2], 0, -f[0]]; const k = Math.hypot(...r) || 1; r = r.map(v => v / k); const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]]; return new Float32Array([r[0] * s, r[1] * s, r[2] * s, 0, u[0] * s, u[1] * s, u[2] * s, 0, -f[0], -f[1], -f[2], 0, p[0], p[1], p[2], 1]); }

  /* ---------- on the screen: how loud you are, the bag, the time until the police, the lock ---------- */
  const put = (id, v) => { if (seen[id] !== v) { seen[id] = v; $(id).textContent = v; } };
  function display() {
    const j = job, n = Math.round(j.noise); if (seen.n !== n) { seen.n = n; $('lkNoise').firstElementChild.style.width = n + '%'; } const c = j.alarm ? 'bad' : n > 66 ? 'warn' : ''; if (seen.c !== c) { seen.c = c; $('lickbar').className = c; }
    put('lkBag', 'BAG ' + used() + ' / ' + cap()); put('lkVal', money(j.took.reduce((a, q) => a + q.v, 0))); put('lkTime', j.alarm ? 'POLICE ' + Math.max(0, Math.ceil(j.eta)) : j.who ? 'ASLEEP' : 'QUIET');
  }
  function action() { const j = job; if (j.exit && j.t > .8) return { lick: true, label: 'LEAVE' }; const q = j.near; if (!q) return null; return { lick: true, label: (used() + q.s > cap() ? 'NO ROOM · ' : 'HOLD · ') + q.n + ' ' + money(q.v), p: j.hold / q.t }; }
  /* the lock, drawn over the street. called by hud every frame */
  function overlay() {
    const el = $('pick'), on = open && open.way === 'back'; if (seen.pk !== !!on) { seen.pk = !!on; el.classList.toggle('hide', !on); } if (!on) return; const k = open; el.style.setProperty('--x', (k.x * 100).toFixed(1) + '%'); el.style.setProperty('--lo', (k.z.lo * 100).toFixed(1) + '%'); el.style.setProperty('--w', (k.z.w * 100).toFixed(1) + '%');
    const d = '●'.repeat(k.n) + '○'.repeat(k.need - k.n); if (seen.pd !== d) { seen.pd = d; el.querySelector('span').textContent = d; } const m = k.miss > 0; if (seen.pm !== m) { seen.pm = m; el.classList.toggle('miss', m); }
  }
  /* how the player stands while working on a door */
  const pose = () => !open ? null : open.way === 'back' ? { low: .62 } : open.act > 0 ? open.way === 'front' ? { boot: cl(1 - open.act / .62, 0, 1) } : { punch: cl(1 - open.act / .5, 0, 1), fist: 'R' } : { v: 0 };

  /* Test Mode starts with a few houses in the notebook */
  function sample() { const m = G.city.home, by = G.city.houses.slice().sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z)); for (const h of [by[0], by[1], by.find(h => h.night), by.find(h => h.tier > 1), by.find(h => h.dog)]) if (h) { G.runnr.scout(h); G.runnr.scout(h); } }

  function save() { return { done: st.done, cams: st.cams, bag: st.bag, deals: st.deals, jobs: st.jobs, ghosts: st.ghosts, best: st.best, seen: st.seen, told: st.told, hint: st.hint, cut: st.cut || 0 }; }
  function load(d) { if (!d) return; for (const k of ['deals', 'jobs', 'ghosts', 'best', 'told', 'hint', 'cut']) if (d[k] >= 0) st[k] = +d[k]; for (const k of ['done', 'cams', 'seen']) if (d[k]) st[k] = d[k]; if (Array.isArray(d.bag)) st.bag = d.bag.filter(q => q && q.v >= 0 && q.s >= 0); }
  return { st, note, bind, sample, draft, start, target, here, tap, outside, enter, step, draw, action, overlay, pose, lost, sell, stock, haul, awake, rate, save, load, used, LOOT, CAP, blocked, DOOR, get plan() { return plan; }, get open() { return open; }, get job() { return job; }, get inside() { return !!job; }, get active() { return !!job || !!open; }, get cam() { return view; } };
})();
