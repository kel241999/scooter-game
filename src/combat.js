/* combat: weapons (fists, knife, pistol, mini AR, shotgun), auto-aim, tracers and muzzle flashes,
   the two neighborhood crews (some members armed), police officers on foot, heat from witnessed crimes,
   911 calls, police dispatch, arrests, hospital trips, the plug who sells guns, and dropped weapons.
   Nobody bleeds: people who go down just stay down. */
G.combat = (function () {
  const R = G.rng(777);
  const W = {
    fists: { name: 'Fists', melee: true, dmg: 9, range: 1.6, rate: 2.4, icon: '✊' },
    knife: { name: 'Knife', melee: true, dmg: 38, range: 1.8, rate: 1.9, icon: '🔪', price: 40 },
    pistol: { name: 'Pistol', dmg: 30, range: 40, rate: 4, mag: 15, reload: 1.3, acc: .82, pellets: 1, icon: '🔫', price: 350, ammoPrice: 20, ammoPack: 15 },
    ar: { name: 'Mini AR', dmg: 22, range: 50, rate: 10, mag: 30, reload: 2.0, acc: .72, pellets: 1, icon: '▬', price: 1100, ammoPrice: 45, ammoPack: 30, long: true },
    revolver: { name: 'Revolver', dmg: 62, range: 47, rate: 1.75, mag: 6, reload: 2.2, acc: .9, pellets: 1, icon: '◉', price: 460, ammoPrice: 16, ammoPack: 12 },
    smg: { name: 'Micro SMG', dmg: 15, range: 32, rate: 14, mag: 24, reload: 1.45, acc: .66, pellets: 1, icon: '▥', price: 720, ammoPrice: 30, ammoPack: 24 },
    scout: { name: 'Scout', dmg: 87, range: 90, rate: .88, mag: 5, reload: 2.4, acc: .97, pellets: 1, icon: '⊕', price: 1350, ammoPrice: 24, ammoPack: 10, long: true },
    shotgun: { name: 'Shotgun', dmg: 13, range: 20, rate: 1.15, mag: 6, reload: 2.6, acc: .6, pellets: 8, icon: '═', price: 600, ammoPrice: 18, ammoPack: 6, long: true }
  };
  const ORDER = Object.keys(W), guns = ORDER.filter(k => W[k].mag);
  const empty = () => Object.fromEntries(guns.map(k => [k, 0]));
  const inv = { owned: { fists: true, knife: true }, ammo: empty(), mag: empty(), cur: 'fists' };
  const st = { armor: 0, heat: 0, seenT: 99, murder: false, reload: 0, cool: 0, swing: 0, aimT: 0, target: null, lastShot: -99, outcome: null, testMode: false,
    wanted: false, callT: -1, callX: 0, callZ: 0, unitT: 0, brandishSay: 0, now: 0, hurtFlash: 0, killed: 0 };
  const fighters = [], fx = [], flashes = [], drops = [];
  const CREWS = { north: { name: 'Northside', color: '#2f8a4a' }, south: { name: 'Southside', color: '#7a3a9a' } };
  const CHAT = ['What\'s good?', 'You lost?', 'Runnr man!', 'Nice scooter.', 'Keep it moving.', 'You got a dollar?', 'Who you with?', 'It\'s hot out here.'];
  const ANGRY = ['You done now!', 'Get him!', 'Wrong block!', 'Run up then!'];
  const COPS = ['POLICE! Don\'t move!', 'Get on the ground!', 'Drop the weapon!', 'Stop right there!', 'Hands where I can see \'em!'];
  const P = () => G.player.S;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const toast = (m, k) => G.hud && G.hud.toast(m, k);
  const say = (f, text, t = 1.8) => { if (f.say > 0) return; G.hud && G.hud.bubble([f.x, 2.05, f.z], text, t); f.say = 3.5; };

  /* ---------- people ---------- */
  function lookFor(team) {
    const L = G.models.randomLook(R), C = G.col;
    if (team === 'cop') return Object.assign(L, { shirt: C('#22335a'), pants: C('#18203a'), acc: C('#141c30'), acc2: C('#0c0d10'), hat: 'copcap', cap: null, shoes: C('#111111'), sole: C('#111111'), body: L.f ? 'shirtF' : 'shirtM', bag: null, gear: null });
    if (team === 'plug') return Object.assign(L, { f: 0, body: 'puffM', style: 'locs', beard: 'full', shirt: C('#e8e8e8'), pants: C('#1a1a1a'), hat: 'beanie', acc: C('#1a1a1a'), acc2: C('#c8a030'), gear: ['chain', 'shades'], bag: null });
    const cc = C(CREWS[team].color);
    const dark = C(G.pick(R, ['#151515', '#e8e8e8', '#2a2a30'])); if (R() < .5) L.shirt = cc; else { if (R() >= .6) L.shirt = dark; L.acc = cc; L.hat = G.pick(R, ['cap', 'capB', 'beanie']); } L.acc2 = cc; if (R() < .45) (L.gear = L.gear || []).push('chain');
    L.pants = C(G.pick(R, ['#151820', '#2a3550', '#1a1a1a', '#4a4a50']));
    return L;
  }
  function fighter(o) {
    return Object.assign({ x: 0, z: 0, y: .16, h: 0, v: 0, hp: 100, maxHp: 100, state: 'idle', t: 0, cool: R() * 2, say: R() * 3, aimT: 0, phase: R() * 6, out: false, down: 0, outT: 0, gone: false, mag: 0, stagger: 0, swing: 0, arrestT: 0 }, o);
  }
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
    const r = opts.loud ? 45 : 28;
    let seen = G.peds.witnesses(x, z, r);
    for (const f of fighters) if (!f.out && !f.gone && f.kind !== 'cop' && f !== opts.victim && Math.hypot(f.x - x, f.z - z) < r) seen++;
    const cop = policeSees(x, z, 55), cam = G.city.houses.find(h => h.cam && Math.hypot(h.x - x, h.z - z) < 13);
    if (!seen && !cop && !cam) return false;
    st.heat = Math.min(100, st.heat + amt); st.seenT = cop ? 0 : st.seenT;
    if (opts.murder) st.murder = true;
    if (cam && !st.camT) { st.camT = 1; toast('A doorbell camera caught that.', 'bad'); }
    if (cop) { if (!st.wanted) toast('The police saw that!', 'bad'); st.wanted = true; dispatch(); }
    else if (st.callT < 0 && !st.wanted) { st.callT = 7 + R() * 7; st.callX = x; st.callZ = z; }
    return true;
  }
  function units() { return G.traffic.cars.filter(c => c.unit); }
  function dispatch() {
    const want = Math.max(1, Math.ceil(st.heat / 20)), p = P();
    const cops = G.traffic.cars.filter(c => c.police).sort((a, b) => dist(a, p) - dist(b, p));
    for (const c of cops.slice(0, want)) {
      if (!c.unit) { c.unit = true; if (dist(c, p) > 220) G.traffic.respawn(c, 90, 170); }
      G.traffic.chase(c, st.callT > 0 ? st.callX : p.x, st.callT > 0 ? st.callZ : p.z);
    }
  }
  function releaseUnits() {
    for (const c of G.traffic.cars) if (c.unit) { c.unit = false; G.traffic.release(c); }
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
      const d = dist(c, p), crew = fighters.filter(f => f.car === c && !f.gone && !f.out);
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

  /* ---------- outcomes: arrested, hospital ---------- */
  function arrested(at) {
    if (st.outcome) return;
    const fine = Math.round(60 + st.heat * 3), s = G.runnr.st;
    st.outcome = 'arrest';
    if (st.murder) {
      if (st.testMode) {
        G.hud.outcome('LOCKED UP', ['Charged with murder. In the real game this ends your save unless you have $100,000 for a lawyer.', 'Test mode is on, so your save is kept. Your practice gear is restored.'], 'Walk out', () => release('police', fine, true));
      } else if (s.cash >= 100000) {
        s.cash -= 100000;
        G.hud.outcome('ARRESTED', ['Charged with murder.', 'Your lawyer cost $100,000, and got you out.', 'Your guns are gone.'], 'Walk out', () => release('police', 0, true));
      } else {
        G.hud.outcome('LOCKED UP', ['Charged with murder, and you couldn\'t pay the $100,000 for a lawyer.', 'This save is over.'], 'Start over', () => { try { if(G.slot) localStorage.removeItem(G.slotKey(G.slot)); G.slot=0; } catch (e) { } location.reload(); });
      }
      return;
    }
    G.hud.outcome('ARRESTED', [at ? 'Picked up at the hospital.' : 'You got caught.', 'Fine: $' + fine + '. Your guns were taken.', 'Released 12 hours later. Your scooter is where you left it.'], 'Walk out', () => release('police', fine, true));
  }
  function knockedOut() {
    if (st.outcome) return;
    if (st.wanted && st.murder) return arrested(true);
    st.outcome = 'hospital';
    G.hud.outcome('HOSPITAL', ['You went down and woke up at the hospital.', 'Bill: $250 (it\'s fine if you can\'t pay it all, it becomes debt).', 'Your scooter is where you left it.'], 'Leave', () => release('hospital', 250, false));
  }
  function release(where, cost, takeGuns) {
    const p = P(), s = G.runnr.st, pl = G.city.places[where];
    s.cash -= cost; s.log.unshift([G.runnr.clock(), where === 'police' ? 'Fine' : 'Hospital bill', -cost]);
    G.player.ground(); st.strike=null; st.swing=0; st.guard=false; st.reload = 0; st.armor = 0; G.shift.cancel();
    if (takeGuns) { inv.owned = { fists: true }; inv.ammo = empty(); inv.mag = empty(); inv.cur = 'fists'; if(st.testMode) setTest(true); }
    s.t += (where === 'police' ? 12 : 8) * 3600;
    if (p.mode === 'ride') { Object.assign(G.player.SC, { x: p.x, z: p.z, y: p.y, h: p.h }); p.mode = 'walk'; }
    p.x = pl.x; p.z = pl.z + 1.5; p.h = 0; p.v = 0; p.fall = 0; p.inj = where === 'hospital' ? 25 : Math.min(p.inj, 60);
    st.heat = 0; st.wanted = false; st.murder = false; st.callT = -1; st.outcome = null; st.camT = 0;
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
    st.reload = w.reload; G.audio && G.audio.click && G.audio.click();
  }
  /* who you would hit: nearest person close to where the camera looks */
  function pickTarget() {
    const p = P(), w = W[inv.cur], range = w.melee ? 3 : w.range, yaw = G.camYaw != null ? G.camYaw : p.h;
    let best = null, bs = 1e9;
    const consider = (o, hostile) => {
      const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz); if (d > range || d < .3) return;
      const ang = Math.abs(G.angDiff(yaw, Math.atan2(dx, dz))), face = Math.abs(G.angDiff(p.h, Math.atan2(dx, dz)));
      const a = Math.min(ang, face + .15); if (a > (w.melee ? 1.0 : .55)) return;
      if (!w.melee && G.city.raycast(p.x, p.z, o.x, o.z, 1.3) !== null) return;
      const sc = a * 2 + d * .03 - (hostile ? .6 : 0);
      if (sc < bs) { bs = sc; best = o; }
    };
    for (const f of fighters) if (!f.out && !f.gone) consider(f, f.state === 'hostile' || f.kind === 'cop');
    for (const q of G.peds.list) if (q.active && q.state !== 'out') consider(q, false);
    return best;
  }
  function muzzle(o, h) { return [o.x + Math.sin(h) * .72 - Math.cos(h) * .10, (o.y || .16) + 1.42, o.z + Math.cos(h) * .72 + Math.sin(h) * .10]; }
  function tracer(a, b, col = [1, .85, .5]) { fx.push({ k: 'tracer', a, b, t: .06, col }); }
  function flash(pos, h) { fx.push({ k: 'flash', pos, h, t: .05 }); flashes.push({ pos, t: .06 }); }
  function spark(pos) { fx.push({ k: 'spark', pos, t: .12 }); }
  /* damage someone: a fighter or a walker. Returns true if they went down. */
  function damage(o, dmg, from) {
    if (o.out !== undefined) {   // fighter
      if (o.out) return false;
      o.hp -= dmg; o.stagger = .25;
      if (o.hp <= 0) { o.out = true; o.down = 0; o.outT = 0; dropWeapon(o); return true; }
      if (o.kind === 'crew' || o.kind === 'plug') provoke(o, 'hit');
      return false;
    }
    return G.peds.hurt(o, dmg, from.x, from.z);
  }
  function dropWeapon(f) {
    if (!f.weapon || f.kind === 'cop' && R() < .5) return;
    const w = W[f.weapon];
    drops.push({ x: f.x + (R() - .5), z: f.z + (R() - .5), weapon: f.weapon, ammo: w.mag ? Math.floor(w.mag * (.5 + R() * .8)) : 0, r: R() * 6.28, t: 0 });
  }
  function onDown(o, by) {
    const isCop = o.kind === 'cop', isPed = o.out === undefined;
    st.killed++;
    crime(isCop ? 'cop' : 'down', isCop ? 60 : 35, o.x, o.z, { murder: true, loud: true, victim: o });
    if (isCop) { st.heat = Math.max(st.heat, 85); st.wanted = true; dispatch(); }
    if (isPed && by === 'player') G.peds.panic(o.x, o.z, 25);
  }
  function provoke(f, why) {
    if (f.kind === 'cop') return;
    for (const o of fighters) {
      if (o.out || o.gone || o.team !== f.team || dist(o, f) > 35) continue;
      if (o.state === 'hostile') continue;
      o.state = o.weapon || R() < .5 ? 'hostile' : 'flee'; o.t = 0; o.calm = 0;
    }
    say(f, why === 'aimed' ? 'You pointing that at me?!' : G.pick(R, ANGRY), 2);
  }
  // Resolve contact during extension, after the wind-up. A moving target can evade it.
  function contact(p,attack){
    const {k,n,h}=attack, kick=k==='fists' && n===2;
    let hit=null, nearest=W[k].range+(kick?.35:0);
    function consider(o){
      const d=dist(o,p);
      if(d>=nearest || Math.abs(G.angDiff(h,Math.atan2(o.x-p.x,o.z-p.z)))>.85) return;
      if(G.city.raycast(p.x,p.z,o.x,o.z,1.05)!==null) return;
      nearest=d; hit=o;
    }
    for(const f of fighters) if(!f.out && !f.gone) consider(f);
    for(const q of G.peds.list) if(q.active && q.state!=='out') consider(q);
    if(!hit)return;
    const down=damage(hit,kick?21:W[k].dmg+(n===1?3:0),p);
    if(kick && !down && hit.kind) hit.stagger=.68;
    st.hitUntil=st.now+.15;
    p.shake=Math.max(p.shake,kick?.4:.14);
    G.audio && G.audio.thud(kick?.74:.46);
    if(hit.out===undefined && !down) G.peds.panic(hit.x,hit.z,8);
    crime('assault',k==='knife'?18:9,p.x,p.z,{victim:hit});
    if(down)onDown(hit,'player');
  }
  /* punches, the kick and the knife. Hands: + is outward, legs swing forward when negative */
  function meleePose(k,n,t,guard=false){
    const thrust=G.smooth(.16,.46,t)*(1-G.smooth(.51,.94,t));
    const prep=Math.sin(Math.PI*G.clamp(t/.35,0,1));
    const pose={fists:true,armL:-.82,elbowL:-1.75,armLz:-.24,armR:-.76,elbowR:-1.80,armRz:-.24,lean:.07,headPitch:.05};
    if(guard) return {...pose,armL:-1.25,armR:-1.25,elbowL:-1.95,elbowR:-1.95,armLz:-.30,armRz:-.30,lean:.20,drop:-.05};
    if(k==='knife') return {...pose, weapon:k, lean:.04+.22*thrust,twist:-.22*prep+.42*thrust,
        armR:-.45+.36*prep-1.02*thrust,elbowR:-1.04+.93*thrust,armRz:n?.52*prep-.42*thrust:.13-.25*thrust};
    if(n===2) return {...pose,kickLeg:true,legR:-1.48*thrust-.96*prep,kneeR:1.32*prep*(1-thrust)+.10*thrust,armR:.28*thrust-.6,elbowR:-.9,lean:-.24*thrust,twist:.32*thrust};
    const side=n?'R':'L';
    pose['arm'+side]=-.7+.22*prep-.83*thrust; pose['elbow'+side]=-1.6+1.52*thrust; pose['arm'+side+'z']=-.10-.06*thrust;
    pose.twist=(n?1:-1)*(.50*thrust-.26*prep); pose.lean+=.14*thrust; return pose;
  }
  function fire() {
    const p = P(), k = inv.cur, w = W[k];
    if (p.mode !== 'walk' || p.fall > 0 || p.flight || st.guard || st.outcome) return;
    if (st.cool > 0 || st.reload > 0) return;
    const tgt = st.target;
    const yaw = G.camYaw != null ? G.camYaw : p.h;
    const aimH = tgt ? Math.atan2(tgt.x - p.x, tgt.z - p.z) : yaw;
    p.aiming = true; p.aimH = aimH; st.aimT = 1.2;
    if (w.melee) {
      const n=st.now<st.chainUntil && st.lastMelee===k ? (st.combo+1)%(k==='knife'?2:3) : 0;
      const kick=k==='fists' && n===2;
      st.lastMelee=k; st.combo=n; st.chainUntil=st.now+.89;
      st.cool=kick?.64:1/w.rate;
      st.swing=st.duration=kick?.57:k==='knife'?.46:.36;
      st.strike={k,n,h:aimH,at:st.now+st.duration*.42};
      G.audio && G.audio.swing();
      return;
    }
    if (inv.mag[k] <= 0) { startReload(); return; }
    inv.mag[k]--; st.cool = 1 / w.rate; st.lastShot = st.now;
    const m = muzzle(p, aimH);
    flash(m, aimH); G.audio && G.audio.gun && G.audio.gun(k, 0);
    p.shake = Math.max(p.shake, k === 'shotgun' || k === 'scout' || k === 'revolver' ? .6 : .25);
    let downed = null;
    for (let i = 0; i < w.pellets; i++) {
      const spread = (k === 'shotgun' ? .09 : .025) * (R() - .5) * 2;
      let end, hit = false;
      if (tgt) {
        const d = dist(tgt, p), moving = (tgt.moving || Math.abs(tgt.v || 0) > 2) ? .85 : 1;
        const chance = w.acc * (1 - Math.pow(Math.min(1, d / w.range), 2) * .6) * moving;
        if (R() < chance) {
          hit = true; end = [tgt.x + (R() - .5) * .3, 1.0 + R() * .5, tgt.z + (R() - .5) * .3];
          const dmg = w.dmg * (k === 'shotgun' ? Math.max(.25, 1 - d / w.range) : 1);
          st.hitUntil = st.now + .14; if (damage(tgt, dmg, p)) downed = tgt;
        }
      }
      if (!hit) {
        const h = aimH + spread + (tgt ? (R() - .5) * .12 : 0), L = w.range;
        let ex = p.x + Math.sin(h) * L, ez = p.z + Math.cos(h) * L;
        const t = G.city.raycast(p.x, p.z, ex, ez, 1.2);
        if (t !== null) { ex = p.x + (ex - p.x) * t; ez = p.z + (ez - p.z) * t; spark([ex, 1.3, ez]); }
        end = [ex, 1.2 + (R() - .5) * .4, ez];
        // stray rounds hit cars: drivers floor it
        for (const c of G.traffic.cars) if (Math.hypot(c.x - ex, c.z - ez) < 3) { c.flee = 10; spark(end); }
      }
      tracer(m, end);
    }
    if (downed) onDown(downed, 'player');
    flashes.push({ pos: m, t: .06 });
    G.peds.panic(p.x, p.z, 45);
    for (const c of G.traffic.cars) if (!c.police && dist(c, p) < 30) c.flee = 8;
    for (const f of fighters) if (f.kind === 'crew' && !f.out && dist(f, p) < 22 && f.state === 'idle') provoke(f, 'shots');
    crime('shots', downed ? 0 : 12, p.x, p.z, { loud: true });
  }

  /* ---------- NPC fighting ---------- */
  function blocked(x, z) { for (const b of G.city.query(x, z, 1)) if (b.h > .5 && x > b.x0 - .3 && x < b.x1 + .3 && z > b.z0 - .3 && z < b.z1 + .3) return true; return false; }
  function move(f, dx, dz, spd, dt) {
    const l = Math.hypot(dx, dz); if (l < 1e-4) { f.v = 0; return; }
    let nx = f.x + dx / l * spd * dt, nz = f.z + dz / l * spd * dt;
    if (blocked(nx, nz)) { if (!blocked(nx, f.z)) nz = f.z; else if (!blocked(f.x, nz)) nx = f.x; else { nx = f.x + dz / l * spd * dt; nz = f.z - dx / l * spd * dt; if (blocked(nx, nz)) { nx = f.x; nz = f.z; } } }
    f.x = nx; f.z = nz; f.v = spd; f.phase += spd * dt * (G.anim ? G.anim.rate(spd) : 3.2);
    f.y += (G.city.heightOf(G.city.surface(f.x, f.z)) - f.y) * Math.min(1, dt * 10);
  }
  function npcShoot(f, d) {
    const p = P(), w = W[f.weapon];
    if (f.mag <= 0) { f.cool = w.reload * 1.3; f.mag = w.mag; return; }
    f.mag--; f.cool = (1 / w.rate) * (f.weapon === 'ar' ? 1.6 : 2.6) * (f.kind === 'cop' ? .9 : 1) + R() * .3;
    const h = Math.atan2(p.x - f.x, p.z - f.z), m = muzzle(f, h);
    f.shotT = 0; flash(m, h); G.audio && G.audio.gun && G.audio.gun(f.weapon, d);
    let chance = w.acc * .5 * (1 - Math.min(1, d / w.range) * .7) * (f.kind === 'cop' ? 1.1 : 1);
    if (p.mode === 'ride' && Math.abs(p.v) > 5) chance *= .45; else if (Math.abs(p.v) > 3) chance *= .7;
    for (let i = 0; i < w.pellets; i++) {
      if (R() < chance) { const dmg = w.dmg * .5 * (f.weapon === 'shotgun' ? Math.max(.3, 1 - d / w.range) : 1); const block = Math.min(st.armor, dmg * .75); st.armor -= block; p.inj = Math.min(100, p.inj + dmg - block); st.hurtFlash = .4; p.shake = Math.max(p.shake, .35); tracer(m, [p.x, (p.y || .16) + 1.1, p.z], [1, .7, .4]); G.audio && G.audio.thud(.25); }
      else { const hh = h + (R() - .5) * .3; tracer(m, [p.x + Math.sin(hh) * 4, 1 + R(), p.z + Math.cos(hh) * 4], [1, .7, .4]); }
    }
    G.peds.panic(f.x, f.z, 40);
    for (const c of G.traffic.cars) if (!c.police && dist(c, f) < 25) c.flee = 8;
  }
  function updFighter(f, dt) {
    const p = P(), dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz), toP = Math.atan2(dx, dz);
    f.say -= dt; f.cool -= dt; f.shotT = (f.shotT == null ? 1 : f.shotT) + dt; f.stagger = Math.max(0, f.stagger - dt); f.swing = Math.max(0, f.swing - dt);
    if (f.out) { f.down = Math.min(1, f.down + dt * 4); f.outT += dt * G.TIME_SCALE; if (f.kind !== 'cop' && f.outT > 3 * 3600 && d > 120) { f.out = false; f.hp = f.maxHp; f.x = f.home.x; f.z = f.home.z; f.state = 'idle'; f.down = 0; if (f.kind === 'crew' && !f.weapon && R() < .4) f.weapon = 'pistol'; } return; }
    f.moving = false;
    // the scooter runs into someone
    if (d < .75 && p.fall <= 0) {
      if (p.mode === 'ride' && Math.abs(p.v) > 2.5) { G.player.crash(Math.abs(p.v) * .7, 'ped'); f.stagger = 2; if (f.kind === 'cop') { st.heat = Math.min(100, st.heat + 15); st.wanted = true; } else provoke(f, 'hit'); crime('assault', 8, f.x, f.z, { victim: f }); }
      else { const k = (.75 - d) / (d || 1); f.x -= dx * k * .5; f.z -= dz * k * .5; }
    }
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
        f.h += G.angDiff(f.h, toP) * Math.min(1, dt * 8);
        if (ranged) {
          const los = d < w.range && G.city.raycast(f.x, f.z, p.x, p.z, 1.3) === null;
          const want = f.weapon === 'shotgun' ? 7 : 12;
          if (!los || d > want + 4) { move(f, dx, dz, 4.2, dt); f.moving = true; }
          else if (d < want - 4) { move(f, -dx, -dz, 2.5, dt); f.moving = true; }
          else { const s = Math.sin(st.now * .7 + f.phase) > 0 ? 1 : -1; move(f, dz * s, -dx * s, 1.5, dt); f.moving = true; }
          if (los && f.cool <= 0 && p.fall <= 0) npcShoot(f, d);
        } else {
          if (d > 1.4) { move(f, dx, dz, 4.6, dt); f.moving = true; }
          else if (f.cool <= 0 && !p.flight?.vault && G.city.raycast(f.x,f.z,p.x,p.z,1.05)===null) {
            f.cool=1.1; f.swing=.32;
            const guarded=st.guard && Math.abs(G.angDiff(p.h,Math.atan2(f.x-p.x,f.z-p.z)))<1.25;
            if(guarded) { f.stagger=.32; G.audio && G.audio.thud(.25); }
            const dmg=(f.weapon==='knife'?20:7)*(guarded?.2:1); const block = Math.min(st.armor, dmg * .75); st.armor -= block; p.inj = Math.min(100, p.inj + dmg - block); st.hurtFlash = .4; p.shake = .4; G.audio && G.audio.thud(.5); if (p.mode === 'ride' && R() < .3) G.player.crash(4, 'ped'); }
        }
        break;
      }
      case 'flee': { move(f, -dx, -dz, 4.8, dt); f.moving = true; f.h = Math.atan2(-dx, -dz); f.t += dt; if (f.t > 8) { f.state = 'return'; f.t = 0; } break; }
      case 'return': {
        const hx = f.home.x - f.x, hz = f.home.z - f.z;
        if (Math.hypot(hx, hz) < .5) { f.state = 'idle'; break; }
        move(f, hx, hz, 2.2, dt); f.moving = true; f.h = Math.atan2(hx, hz); break;
      }
      case 'chase': {    // police on foot
        if (!st.wanted) { f.state = 'leave'; break; }
        f.h += G.angDiff(f.h, toP) * Math.min(1, dt * 8);
        const shoot = st.heat >= 55 && (armed() || st.now - st.lastShot < 20 || st.heat >= 75);
        const los = d < 30 && G.city.raycast(f.x, f.z, p.x, p.z, 1.3) === null;
        if (shoot && los) {
          if (d > 14) { move(f, dx, dz, 4.4, dt); f.moving = true; } else if (d < 7) { move(f, -dx, -dz, 2, dt); f.moving = true; }
          if (f.cool <= 0 && p.fall <= 0) npcShoot(f, d);
          if (d < 25) say(f, G.pick(R, COPS));
        } else {
          if (d > 1.2) { move(f, dx, dz, p.mode === 'ride' ? 5.6 : 5.1, dt); f.moving = true; }
          if (d < 9) say(f, G.pick(R, COPS));
          const slow = p.mode === 'ride' ? Math.abs(p.v) < 2 : Math.abs(p.v) < 3;
          if (d < 1.7 && slow) { f.arrestT += dt; if (f.arrestT > 1.1) arrested(false); } else f.arrestT = Math.max(0, f.arrestT - dt);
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

  /* ---------- main update ---------- */
  function update(dt) {
    const p = P(); st.now += dt;
    st.cool -= dt; st.swing = Math.max(0, st.swing - dt); st.hurtFlash = Math.max(0, st.hurtFlash - dt); st.aimT = Math.max(0, st.aimT - dt);
    if (st.reload > 0) { st.reload -= dt; if (st.reload <= 0) { const k = inv.cur, w = W[k], take = Math.min(w.mag - inv.mag[k], inv.ammo[k]); inv.mag[k] += take; inv.ammo[k] -= take; } }
    p.aiming = st.aimT > 0 && p.mode === 'walk';
    const ready=p.mode==='walk' && !p.flight && p.fall<=0 && !st.outcome;
    st.guard=!!(ready && G.input.guard && W[inv.cur].melee && !st.swing);
    if(!ready || inv.cur!==st.lastMelee){st.strike=null;st.swing=0;st.chainUntil=0;}
    if(st.strike && st.now>=st.strike.at){ contact(p,st.strike);st.strike=null; }
    // weapon use
    if (p.mode === 'walk' && !st.outcome) {
      st.target = inv.cur !== 'fists' || G.input.fire ? pickTarget() : null;
      if (G.input.fire || G.input.tapFire) fire(); G.input.tapFire=false;
      const w = W[inv.cur]; if (w.mag && inv.mag[inv.cur] === 0 && inv.ammo[inv.cur] > 0 && st.reload <= 0) startReload();
    } else st.target = null;
    // someone called it in
    if (st.callT > 0) { st.callT -= dt; if (st.callT <= 0) { st.callT = -1; if (st.heat >= 12) { st.wanted = true; toast('Somebody called the police.', 'bad'); dispatch(); } } }
    // police eyes on you
    const seen = st.heat > 0 && policeSees(p.x, p.z, 45);
    if (seen) { st.seenT = 0; if (st.heat >= 15 && !st.wanted) { st.wanted = true; dispatch(); } } else st.seenT += dt;
    // walking around with a gun out near the police
    if (p.mode === 'walk' && armed() && policeSees(p.x, p.z, 22)) { st.heat = Math.min(100, Math.max(st.heat, 0) + dt * 5); st.seenT = 0; if (st.heat >= 20 && !st.wanted) { st.wanted = true; dispatch(); } if ((st.brandishSay -= dt) <= 0) { st.brandishSay = 4; const cop = fighters.find(f => f.kind === 'cop' && !f.out && dist(f, p) < 22); if (cop) say(cop, 'Drop the weapon!'); } }
    if (st.seenT > 10) st.heat = Math.max(0, st.heat - dt * 2.5);
    if (st.wanted && st.heat < 8) { st.wanted = false; st.murder = false; releaseUnits(); toast('You lost the police.', 'good'); }
    if (st.heat <= 0) { st.camT = 0; if (!st.wanted) st.murder = false; }
    if ((st.unitT -= dt) <= 0) { st.unitT = .6; if (st.wanted) { dispatch(); manageUnits(); } }
    for (const f of fighters) {
      if (f.gone) continue;
      const far = Math.abs(f.x - p.x) > 140 || Math.abs(f.z - p.z) > 140;
      if (far && f.state === 'idle') continue;
      updFighter(f, dt);
    }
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
  const IDLE = ['crossed', 'pockets', 'talk', 'smoke', 'talk', 'pockets', 'phone'];
  function npcPose(f, t) {
    const A = G.anim, sd = f.phase0 == null ? (f.phase0 = f.phase % 6) : f.phase0, sz = f.look.size || 1; let p = {};
    if (f.out) return A.fallen(f.down, sd, p);
    const w = f.weapon && W[f.weapon], fight = f.state === 'hostile' || f.state === 'chase', gun = w && !w.melee, show = w && (fight || f.showGun || (f.kind === 'plug' && f.state !== 'idle'));
    if (show) p.weapon = f.weapon;
    if (f.stagger > 0) { p.lean = -.35; p.armL = -1.2; p.armR = -1.4; p.elbowL = p.elbowR = -.8; p.headPitch = -.25; return A.stance(f.x, f.y, f.z, f.h, sz, p); }
    if (f.swing > 0) { Object.assign(p, meleePose(w && w.melee ? f.weapon : 'fists', 1, 1 - f.swing / .32)); return A.stance(f.x, f.y, f.z, f.h, sz, p); }
    if (f.moving) A.gait(f.x, f.y, f.z, f.h, f.phase, f.v || 2, sz, p);
    else if (fight) { if (!gun) Object.assign(p, meleePose('fists', 0, 0)); A.stance(f.x, f.y, f.z, f.h, sz, p); }
    else { const k = f.kind === 'plug' ? 'crossed' : show ? 'pockets' : IDLE[Math.floor(sd * 1.17) % IDLE.length]; if (k === 'phone') A.phone(t + sd, p); else A[k](t, sd, p); if (show && !gun) p.armR = -.2; if (st.target === f) p.headYaw = 0; }
    if (gun && fight) A.aim(f.x, f.y, f.z, f.h, !!w.long, Math.max(0, .2 - (f.shotT || 1)) * 5, sz, p); else if (gun && show) { p.armR = -.55; p.elbowR = -.9; p.armRz = -.15; }
    return p;
  }
  /* what the player's arms do: { pose, weapon, hold } */
  function playerPose(run) {
    const k = inv.cur, w = W[k], aim = st.aimT > 0 || G.input.fire, P0 = P(), A = G.anim, still = Math.abs(P0.v) < .15;
    const set = (pose, weapon) => { if (still) A.stance(P0.x, P0.y + P0.air, P0.z, P0.h, 1, pose, pose.kickLeg ? 'R' : null, pose.kickLeg ? .8 : 1); return { pose, weapon, busy: still }; };
    if (st.guard) return set(meleePose(k, 0, 0, true), k === 'knife' ? k : null);
    if (w.melee && st.swing > 0 && st.lastMelee === k) return set(meleePose(k, st.combo, 1 - st.swing / st.duration), k === 'knife' ? k : null);
    if (k === 'fists') return st.chainUntil > st.now ? set(meleePose(k, 0, 0), null) : {};
    if (w.melee) return { pose: { armR: -.34, elbowR: -.7, armRz: .06 }, weapon: k };
    const kick = Math.max(0, 1 - (st.now - st.lastShot) / .15);
    if (aim) { if (st.reload > 0) return { pose: { armR: -.8, elbowR: -1.2, armL: -.95, elbowL: -1.35, armLz: -.45 + Math.sin(st.now * 14) * .1, headPitch: .3 }, weapon: k }; const pose = {}; if (still) A.stance(P0.x, P0.y + P0.air, P0.z, P0.h, 1, pose); return { pose, weapon: k, hold: { long: !!w.long, kick }, busy: still }; }
    if (w.long) return { pose: { armR: -.42, elbowR: -1.05, armRz: -.12, armL: -.75, elbowL: -1.15, armLz: -.38 }, weapon: k };
    return { pose: run ? {} : { armR: -.12, elbowR: -.30 }, weapon: k };
  }
  function draw(out, shadow, cam, fxOut) {
    const fc = cam.focus, t = G.clockMs / 1000, far = G.settings && G.settings.q === 0 ? 55 : 88;
    for (const f of fighters) {
      if (f.gone) continue;
      const dx = f.x - fc[0], dz = f.z - fc[2], d2 = dx * dx + dz * dz; if (d2 > far * far || (d2 > 500 && !G.R.inView(f.x, 1, f.z, 2.5))) continue;
      G.models.drawPerson(out, f.x, f.y, f.z, f.h, f.look, npcPose(f, t), d2 < 1300);
    }
    const T = G.M4;
    for (const dr of drops) {
      const m = T.mul(T.trs(dr.x, .32 + Math.sin(st.now * 2.4) * .05, dr.z, dr.r + st.now * 1.2), T.Rz(.5));
      out.push({ mesh: G.models.weapons[dr.weapon], m });
      fxOut.push({ mesh: G.models.ring, m: T.mul(T.T(dr.x, 0, dr.z), new Float32Array([.25, 0, 0, 0, 0, 1, 0, 0, 0, 0, .25, 0, 0, 0, 0, 1])), col: [1, .8, .2], a: .8 + Math.sin(st.now * 5) * .3 });
    }
    const F = G.models.fx, X = G.fx;
    for (const e of fx) {
      if (e.k === 'tracer') {
        const d = [e.b[0] - e.a[0], e.b[1] - e.a[1], e.b[2] - e.a[2]], L = Math.hypot(...d); if (L < .01) continue;
        const z = d.map(v => v / L), up = Math.abs(z[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
        let x = [up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]]; const lx = Math.hypot(...x); x = x.map(v => v / lx);
        const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
        fxOut.push({ mesh: F.tracer, m: new Float32Array([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0] * L, z[1] * L, z[2] * L, 0, e.a[0], e.a[1], e.a[2], 1]), col: e.col.map(v => v * 3), a: e.t / .06 });
      } else if (e.k === 'flash') {
        fxOut.push({ mesh: F.flash, m: T.mul(T.trs(e.pos[0], e.pos[1], e.pos[2], e.h), T.Rz(R() * 3)), col: [6, 4, 1.7], a: 1 });
        X.glow(e.pos[0], e.pos[1], e.pos[2], .55, [5, 3.2, 1.3], 1, X.ID.star);
      } else if (e.k === 'spark') { X.glow(e.pos[0], e.pos[1], e.pos[2], .22, [5, 4, 2.5], e.t / .12); if (!e.done) { e.done = true; X.sparks(e.pos[0], e.pos[1], e.pos[2], 0, 0, 5, .7); } }
    }
  }
  /* bright, short lights for the renderer: [x, y, z, power, r, g, b] */
  function lights(list) { for (const f of flashes) list.push([f.pos[0], f.pos[1], f.pos[2], 1.3, 1, .75, .4]); }

  /* ---------- the plug ---------- */
  function plugNear() { const p = P(); return fighters.find(f => f.kind === 'plug' && !f.out && f.state === 'idle' && dist(f, p) < 2.6 && p.mode === 'walk'); }
  function buy(item) {
    const s = G.runnr.st;
    if (item.startsWith('ammo:')) {
      const k = item.slice(5), w = W[k]; if (!inv.owned[k]) return 'You need the gun first.';
      if (s.cash < w.ammoPrice) return 'Not enough money.';
      s.cash -= w.ammoPrice; inv.ammo[k] += w.ammoPack; s.log.unshift([G.runnr.clock(), w.name + ' ammo', -w.ammoPrice]); G.save(); return 'Bought ' + w.ammoPack + ' rounds.';
    }
    const w = W[item]; if (inv.owned[item]) return 'You already have one.';
    if (s.cash < w.price) return 'Not enough money.';
    s.cash -= w.price; give(item, w.mag ? w.mag : 0); s.log.unshift([G.runnr.clock(), w.name, -w.price]); G.save(); return 'Bought the ' + w.name + '.';
  }
  function setTest(on) {
    st.testMode = on;
    if (on) { for (const k of ORDER) inv.owned[k] = true; for (const k of guns) { inv.mag[k] = W[k].mag; inv.ammo[k] = Math.max(inv.ammo[k], 240); } toast('Test mode: every weapon with ammo.', 'info'); }
  }
  function save() { return { inv, armor: st.armor, heat: st.heat, wanted: false, test: st.testMode }; }
  function load(d) { if (!d) return; if (d.inv) Object.assign(inv, d.inv, { ammo: {...empty(), ...d.inv.ammo}, mag: {...empty(), ...d.inv.mag} }); st.armor = d.armor || 0; st.testMode = !!d.test; }
  function init() { spawnCrews(); G.on('pedhit', q => crime('hitrun', 6, q.x, q.z)); }
  return { W, ORDER, inv, st, fighters, init, update, draw, lights, playerPose, cycle, startReload, armed, plugNear, buy, give, setTest, knockedOut, arrested, save, load, crime, CREWS };
})();
