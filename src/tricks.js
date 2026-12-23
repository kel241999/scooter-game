/* tricks: what you can do on the scooter besides riding it. Flick the trick pad (or keys) to hop, whip the deck, spin the
   bars, grab, ride one wheel and grind edges; the left thumb spins and flips you in the air; brake into a turn to drift.
   Tricks string into combos. A combo pays score and fills your Juice (the boost), people who saw it film you, and doing
   things makes you better at them. Crash and the combo is gone. */
G.tricks = (function () {
  const cl = G.clamp, sm = G.smooth, PI = Math.PI, G0 = 11.5;
  const SK = { pop: ['Pop', 'Hop higher'], spin: ['Spin', 'Spins, whips and bars turn faster'], bal: ['Balance', 'Manuals and grinds stay up longer'], grit: ['Grit', 'Save rough landings, get hurt less'], aim: ['Aim', 'Steadier gun, faster reload'], sneak: ['Sneak', 'Quieter steps, faster hands'] };
  const st = { score: 0, best: 0, bestName: '', tricks: 0, bails: 0, sk: { pop: 0, spin: 0, bal: 0, grit: 0, aim: 0, sneak: 0 }, spots: {}, followers: 0, tips: 0, tipDay: -1 };       // saved
  const need = l => Math.round(140 * Math.pow(l + 1, 1.45)), MAXL = 10;
  const lv = k => { let x = st.sk[k], l = 0; while (l < MAXL && x >= need(l)) { x -= need(l); l++; } return { l, x, n: need(l) }; };
  const L = k => lv(k).l;
  const RANKS = [[0, 'Rookie'], [4000, 'Local'], [15000, 'Known'], [45000, 'Respected'], [120000, 'Block famous'], [300000, 'Legend']];
  const rank = () => RANKS.filter(r => st.score >= r[0]).pop()[1], nextRank = () => RANKS.find(r => st.score < r[0]);
  // the combo in progress
  const c = { list: [], pts: 0, t: 0, on: false, seen: {} };
  // this jump
  const a = { bar: 0, barT: 0, whip: 0, whipT: 0, bars: 0, whips: 0, spin: 0, grab: 0, nof: 0, flip: 0, flipV: 0, flipT: 0, flips: 0, top: 0, from: null, y0: 0, cars: 0 };
  const flicks = [], pad = { x: 0, y: 0, on: false, c: true };   // c: the thumb has been back at the middle since the last hop
  const S = () => G.player.S;
  let load = 0, crouch = 0, manT = 0, grindT = 0, balV = 0, msgT = 0, near = new Map(), holdD = 0, squash = 0;

  function gain(k, v) { const a0 = L(k); st.sk[k] += v; const b0 = L(k); if (b0 > a0) { G.hud && G.hud.level && G.hud.level(SK[k][0], b0, SK[k][1]); G.audio && G.audio.level && G.audio.level(); } }
  /* add something to the combo. the same trick again is worth less */
  function add(name, pts, key = name) {
    const n = c.seen[key] = (c.seen[key] || 0) + 1; pts = Math.round(pts * (n === 1 ? 1 : n === 2 ? .6 : .35)); if (!c.on) { c.on = true; c.list = []; c.pts = 0; c.seen = { [key]: 1 }; }
    c.list.push({ name, pts }); c.pts += pts; c.t = 1.25; st.tricks++; G.hud && G.hud.trick && G.hud.trick(name, pts); return c.list[c.list.length - 1];
  }
  const mult = () => Math.min(12, 1 + Math.floor(Object.keys(c.seen).length * .999 - .001) + (c.list.length > 6 ? 1 : 0));
  function bank() {
    if (!c.on) return; const p = S(), m = mult(), total = Math.round(c.pts) * m; c.on = false; st.score += total; const name = c.list.map(x => x.name).slice(-4).join(' + ');
    const r0 = RANKS.filter(r => st.score - total >= r[0]).length, r1 = RANKS.filter(r => st.score >= r[0]).length;
    let tag = ''; if (total > st.best) { if (st.best > 0) tag = 'BEST COMBO'; st.best = total; st.bestName = name; }
    const sd = q => Math.hypot(q.x - p.x, q.z - p.z), sp = (G.city.places.skate || []).filter(q => sd(q) < (q.r || 28)).sort((x, y) => sd(x) - sd(y))[0]; if (sp && total > (st.spots[sp.name] || 0)) { if (st.spots[sp.name]) tag = tag || 'SPOT RECORD'; st.spots[sp.name] = total; }
    G.hud && G.hud.combo && G.hud.combo(total, m, tag); p.juice = Math.min(1, (p.juice || 0) + total / 2600);
    const seen = G.peds && G.peds.watch ? G.peds.watch(p.x, p.z, total) : 0;
    if (total >= 400) { gain('grit', Math.min(60, total / 60)); const fans = Math.round(total / 60 * (1 + seen * .6) * (G.life && G.life.on('chain') ? 1.25 : 1)), day = G.runnr ? G.runnr.day() : 0; st.followers += fans; if (st.tipDay !== day) { st.tipDay = day; st.tips = 0; }
      const tip = Math.min(25 - st.tips, Math.floor(total / 900) + (seen > 2 ? 1 : 0)); if (tip > 0 && G.runnr) { st.tips += tip; G.runnr.st.cash += tip; G.runnr.st.earned += tip; G.hud && G.hud.toast(`$${tip} in tips · ${fans} new followers`, 'good'); } }
    if (r1 > r0) G.hud && G.hud.toast('Street rep: ' + rank(), 'good'); G.audio && G.audio.score && G.audio.score(total); c.list = []; c.pts = 0; c.seen = {};
  }
  function lose() { if (c.on && c.pts > 0) G.hud && G.hud.combo && G.hud.combo(-1, 0, 'BAIL'); c.on = false; c.list = []; c.pts = 0; c.seen = {}; st.bails++; reset(); }
  const CLEAN = { bar: 0, barT: 0, whip: 0, whipT: 0, bars: 0, whips: 0, spin: 0, spinV: 0, grab: 0, nof: 0, flip: 0, flipV: 0, flipT: 0, flips: 0, cars: 0 };
  function reset() { Object.assign(a, CLEAN, { top: 0 }); manT = grindT = balV = load = holdD = 0; c.manE = c.grE = c.drE = null; flicks.length = 0; const p = S(); p.man = 0; p.rail = null; p.yaw = 0; }

  /* leave the ground. begin() is for any way of getting there, pop() is the hop */
  function begin(p) { Object.assign(a, CLEAN, { y0: p.y, top: p.y, from: [p.x, p.z] }); }
  function pop(p, k) {
    const pw = (4.7 + L('pop') * .18) * k * (p.batt <= 0 ? .9 : 1) * Math.sqrt(G.player.spec().hop || 1); p.vy = Math.max(p.vy || 0, (p.gv || 0) * .9, 0) + pw; p.air = true; p.airT = 0; p.gv = 0; begin(p);
    if (p.man) endMan(p, true); p.rail && offRail(p); load = 0; pad.c = false; squash = -.6; G.audio && G.audio.pop && G.audio.pop(k); if (G.fx && G.fx.dust) G.fx.dust(p.x, p.y, p.z, 5, .5);
  }
  /* seconds until the wheels touch down again */
  const left = p => { const d = Math.max(0, p.y - G.player.support(p.x, p.z, p.y)); return (p.vy + Math.sqrt(Math.max(0, p.vy * p.vy + 2 * G0 * d))) / G0; };
  function endMan(p, keep) { if (manT > .35) { const e = c.manE; if (e) { gain('bal', manT * 6); } } manT = 0; balV = 0; c.manE = null; p.man = 0; if (keep) c.t = Math.max(c.t, 1.0); }
  function offRail(p) { if (grindT > .1) gain('bal', grindT * 9); p.rail = null; grindT = 0; balV = 0; c.grE = null; c.t = Math.max(c.t, 1.2); }
  function driftStep(dt, t) { if (t < .3) return; if (!c.drE) { const l = c.on && c.list[c.list.length - 1]; c.drE = l && l.name === 'Drift' ? l : add('Drift', 40, 'drift'); } const g = dt * 190; c.drE.pts += g; c.pts += g; c.t = 1.25; }
  function driftEnd() { if (c.drE) gain('bal', Math.min(24, c.drE.pts / 28)); c.drE = null; c.t = Math.max(c.t, 1.2); }
  /* came down: name what happened in the air */
  function land(p, drop) {
    const t = p.airT, tol = 38 + L('grit') * 4, sp = Math.abs(a.spin), rest = ((sp % 180) + 180) % 180, off = Math.min(rest, 180 - rest), half = Math.round(sp / 180), left = Math.max(Math.abs(a.barT - a.bar), Math.abs(a.whipT - a.whip)) * 180 / PI;
    const big = t > .3, un = Math.abs(a.flipV) * a.flipT; squash = Math.min(1, drop / 7); if (un > 1) return false; if (a.flipV) { a.flips += Math.sign(a.flipV); a.flipV = 0; a.flip = 0; }
    if (big && (left > 78 + L('grit') * 6 || (sp > 50 && off > tol + 14) || a.nof > .1 && a.nofH)) return false;
    const sk = big && (left > 40 || (sp > 50 && off > tol)), w = a.whips, b = a.bars; let name = [], pts = 0;
    const fl = Math.abs(a.flips); if (fl) { name.push((fl > 1 ? ['', '', 'Double ', 'Triple '][Math.min(3, fl)] : '') + (a.flips < 0 ? 'Backflip' : 'Front flip')); pts += 800 * fl * (fl > 1 ? 1.4 : 1); gain('spin', fl * 14); }
    if (half >= 1) { name.push(half * 180 + ''); pts += [0, 100, 260, 520, 900, 1400][Math.min(5, half)]; gain('spin', half * 9); }
    if (w) { name.push((w > 1 ? ['', '', 'Double ', 'Triple ', 'Quad '][Math.min(4, w)] : '') + 'Tailwhip'); pts += 190 * w + 70 * w * (w - 1); gain('spin', w * 10); }
    if (b) { name.push((b > 1 ? ['', '', 'Double ', 'Triple ', 'Quad '][Math.min(4, b)] : '') + 'Barspin'); pts += 130 * b + 50 * b * (b - 1); gain('spin', b * 7); }
    if (a.grab > .22) { name.push('Deck grab'); pts += 70 + a.grab * 170; } if (a.nof > .22) { name.push('Superman'); pts += 90 + a.nof * 200; }
    if (a.cars) { name.push('Car hop'); pts += 600 * a.cars; }
    const h = a.top - a.y0, dist = a.from ? Math.hypot(p.x - a.from[0], p.z - a.from[1]) : 0;
    if (!name.length && t > .42 && c.on !== null) { if (t > .75) { name.push('Big air'); pts += 90 + h * 60; } else if (c.on) { name.push('Hop'); pts += 25; } }
    if (name.length) { pts *= 1 + Math.max(0, t - .5) * .5; if (sk) { pts *= .5; name[0] = 'Sketchy ' + name[0]; } add(name.join(' '), pts, [half, w, b, a.flips, a.grab > .22, a.nof > .22].join()); if (dist > 9 && t > .6) add('Gap ' + Math.round(dist * 3.28) + ' ft', dist * 14, 'gap'); }
    if (t > .3) gain('pop', Math.min(22, t * 11)); p.yaw = ((a.spin * PI / 180 + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI; a.bar = a.barT = a.whip = a.whipT = a.spin = 0; a.bars = a.whips = a.flips = 0; a.flip = a.flipV = 0; a.grab = a.nof = 0; a.cars = 0;
    // hold the pad down or up through the landing to roll away on one wheel
    if (pad.on && pad.c && Math.abs(pad.y) > .5 && Math.abs(p.v) > 2 && p.batt > 0) { p.man = pad.y < 0 ? 1 : -1; manT = 0; balV = 0; }
    return true;
  }
  /* one step. runs before the scooter moves */
  function update(dt, p, inp) {
    msgT -= dt; squash += (0 - squash) * Math.min(1, dt * 9); let up = false, k = 0;
    if (inp.hopHeld && !p.air) { load = Math.min(1, load + dt * 2.4); } else if (inp.hopRel) { up = true; k = .72 + .28 * load; } inp.hopRel = false;
    if (!p.air && pad.on && pad.y < -.45) { load = Math.min(1, load + dt * 2.6); holdD += dt; } else if (!p.air && !inp.hopHeld) { if (!pad.on || pad.y > -.2) holdD = 0; if (!up) load = Math.max(0, load - dt * 1.6); }
    while (flicks.length) { const f = flicks.shift();
      if (!p.air) { if (f[0] === 'u') { up = true; k = .72 + .28 * load; } }
      else { const g = f.includes('r') ? -1 : 1, fast = p.airT < .9; if (f === 'l' || f === 'r' || f === 'ul' || f === 'ur') { if (Math.abs(a.barT - a.bar) < PI * 1.1 && fast) { a.barT += g * 2 * PI; a.bars++; G.audio && G.audio.whoosh && G.audio.whoosh(.5); } } else if (f === 'dl' || f === 'dr') { if (Math.abs(a.whipT - a.whip) < PI * 1.1 && fast) { a.whipT += g * 2 * PI; a.whips++; G.audio && G.audio.whoosh && G.audio.whoosh(.8); } } } }
    if (up && !p.air && p.fall <= 0) pop(p, k);
    if (p.air) {
      const ms = G.player.spec().turn || 1, r = (1 + L('spin') * .055) * ms, turn = (dt * 2 * PI / .36) * r, tw = (dt * 2 * PI / .43) * r; a.bar += cl(a.barT - a.bar, -turn, turn); a.whip += cl(a.whipT - a.whip, -tw, tw);
      const sx = Math.abs(inp.steer) > .25 ? inp.steer : 0; a.spinV = (a.spinV || 0) + (sx * (300 + L('spin') * 20) * ms - (a.spinV || 0)) * Math.min(1, dt * (sx ? 9 : 5)); a.spin -= a.spinV * dt; p.yaw = a.spin * PI / 180;
      const my = inp.my || 0, sp = 1 + L('spin') * .025, tl = left(p); if (!a.flipV && Math.abs(my) > .6 && Math.abs(my) > Math.abs(inp.steer) && p.airT > .05 && tl * sp > .70) { const T1 = cl(tl - .14, .58, .82) / (tl > .9 ? 1 : 1); a.flipV = Math.sign(my) * 2 * PI / T1; a.flipT = T1; G.audio && G.audio.whoosh && G.audio.whoosh(1); }
      if (a.flipV) { a.flip += a.flipV * dt; if ((a.flipT -= dt) <= 0) { a.flips += Math.sign(a.flipV); a.flip = 0; a.flipV = 0; } }
      const gh = (pad.on && pad.c && pad.y < -.6 && Math.abs(pad.x) < .45) || inp.grab, nh = (pad.on && pad.c && pad.y > .6 && Math.abs(pad.x) < .45) || inp.nofoot; a.gH = gh; a.nofH = nh; if (gh && p.airT > .1) a.grab += dt; else if (nh) a.nof += dt; if (p.y > a.top) a.top = p.y; c.t = Math.max(c.t, .8);
      for (const q of G.traffic.cars) if (q._hop !== p.crashes * 1e6 + st.tricks && Math.abs(q.x - p.x) < 1.1 && Math.abs(q.z - p.z) < 1.1 && p.y > 1.2) { q._hop = p.crashes * 1e6 + st.tricks; a.cars++; }
    } else {
      // one wheel
      const want = (pad.on && pad.y < -.45 && holdD > .42) || inp.man ? 1 : inp.nman ? -1 : 0;
      if (!p.man && want && Math.abs(p.v) > 2.2 && !p.rail) { p.man = want; manT = 0; balV = 0; }
      if (p.man) {
        const hold = p.man > 0 ? (pad.on && pad.y < -.25) || inp.man : (pad.on && pad.y > .25) || inp.nman; manT += dt; const hard = (.55 + manT * .16) * (1 - L('bal') * .06), ctl = inp.man || inp.nman ? (inp.lean || 0) : (Math.abs(pad.y) - .72) * 2.4;
        balV += (balV * 1.5 * hard + (Math.sin(G.simT * 2.3 + 1) * .5 + Math.sin(G.simT * 3.7) * .35) * hard * .8 + ctl * 2.1) * dt;
        if (manT > .35) { if (!c.manE) { const nm = p.man > 0 ? 'Manual' : 'Nose manual', l = c.on && c.list[c.list.length - 1]; c.manE = l && l.name === nm ? l : add(nm, 40, 'man' + p.man); } const g = dt * (70 + manT * 26); c.manE.pts += g; c.pts += g; c.t = 1.25; }
        if (!hold || Math.abs(p.v) < 1.2) endMan(p, true); else if (balV > 1 || balV < -1) { if (balV * p.man > 0 && Math.abs(p.v) > 5.5 && manT > .8) { G.player.crash(2.2, 'trick'); return; } endMan(p, false); squash = .5; G.audio && G.audio.thud(.25); }
      }
      if (p.rail) {
        grindT += dt; const hard = (.6 + grindT * .3) * (1 - L('bal') * .06); balV += (balV * 1.7 * hard + (Math.sin(G.simT * 2.9) * .6 + Math.sin(G.simT * 4.3 + 2) * .4) * hard * .75 - inp.steer * 2.6) * dt;
        if (!c.grE) { const nm = { curb: 'Curb', ledge: 'Ledge', rail: 'Rail', bench: 'Bench' }[p.rail.kind] + (p.slide ? ' slide' : ' grind'), l = c.on && c.list[c.list.length - 1]; c.grE = l && l.name === nm ? l : add(nm, 80, 'gr' + p.rail.kind + (p.slide ? 1 : 0)); } const g = dt * 210; c.grE.pts += g; c.pts += g; c.t = 1.25;
        if (Math.abs(balV) > 1) { if (Math.abs(p.v) > 5 && p.rail.kind !== 'curb') { G.player.crash(2.4, 'trick'); return; } const q = p.rail; offRail(p); const sgn = Math.sign(balV); p.x += Math.cos(p.h) * sgn * .3; p.z -= Math.sin(p.h) * sgn * .3; p.air = true; p.airT = 0; p.vy = 0; begin(p); void q; }
      } else if (!p.man && !p.drift && c.on) { c.t -= dt; if (c.t <= 0) bank(); }
      if (Math.abs(p.yaw) > .002) p.yaw *= Math.pow(.0009, dt); else p.yaw = 0;
      closeCalls(p, dt);
    }
    crouch += ((p.air ? .30 + (a.flipV ? .45 : 0) + .25 * sm(.1, .4, Math.abs(a.barT - a.bar) + Math.abs(a.whipT - a.whip)) : load * .75 + Math.max(0, squash) * .9 + (p.rail ? .35 : 0) + (p.man ? .25 : 0)) - crouch) * Math.min(1, dt * 14);
  }
  /* squeezing past a moving car */
  function closeCalls(p) {
    if (Math.abs(p.v) < 5.5) return; for (const q of G.traffic.cars) { const dx = p.x - q.x, dz = p.z - q.z; if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue; const s = Math.sin(q.h), k = Math.cos(q.h), f = Math.abs(dx * s + dz * k) - q.L / 2, l = Math.abs(dx * k - dz * s) - q.W / 2, d = Math.max(f, l); const o = near.get(q); if (d < .95 && d > .1 && !o && Math.abs(q.v || 0) > 2.5) near.set(q, G.simT); else if (o && d > 2) { near.delete(q); if (G.simT - o < 3 && p.fall <= 0) { add('Close call', 110, 'close'); } } }
  }
  const railY = (r, t) => r.y1 == null ? r.y : r.y + (r.y1 - r.y) * cl(t, 0, 1);
  /* rails, ledges, benches and curbs catch the deck when you come down on them lined up */
  function findRail(p) {
    if (!p.air || p.vy > 1.2 || p.airT < .12 || Math.abs(p.v) < 2.2) return null; const hx = Math.sin(p.h), hz = Math.cos(p.h); let best = null, bd = 9;
    for (const r of G.city.rails) { const dx = r.x1 - r.x0, dz = r.z1 - r.z0, l2 = dx * dx + dz * dz; const t = ((p.x - r.x0) * dx + (p.z - r.z0) * dz) / l2; if (t < -.02 || t > .97) continue; const px = r.x0 + dx * t, pz = r.z0 + dz * t, d = Math.hypot(p.x - px, p.z - pz), curb = r.kind === 'curb', ry = railY(r, t); if (d > (curb ? .26 : .58) || p.y < ry - .16 || p.y > ry + (curb ? .10 : .30)) continue; const len = Math.sqrt(l2), ca = Math.abs(hx * dx / len + hz * dz / len); if (ca < (curb ? .955 : .68)) continue; if (d < bd) { bd = d; best = { r, t, len, sg: Math.sign(hx * dx + hz * dz) || 1 }; } }
    return best;
  }
  function rideRail(p, dt) { const r = p.rail, dx = (r.x1 - r.x0) / r._l, dz = (r.z1 - r.z0) / r._l; p.railT += p.v * p.railS * dt; p.x = r.x0 + dx * p.railT; p.z = r.z0 + dz * p.railT; p.y = railY(r, p.railT / r._l) - (p.slide ? .078 : 0); p.h += G.angDiff(p.h, Math.atan2(dx * p.railS, dz * p.railS)) * Math.min(1, dt * 14); p.v = Math.max(0, p.v - (r.kind === 'rail' ? .5 : 1.1) * dt); if (p.railT < 0 || p.railT > r._l || p.v < .8) { offRail(p); p.air = true; p.airT = 0; p.vy = .9; begin(p); } else if (G.fx && G.fx.spark && r.kind !== 'curb') G.fx.spark(p.x, p.y + .06, p.z, dt); }
  function catchRail(p, q) { if (a.flipV) return false; const off = Math.abs(((Math.abs(a.spin) % 180) + 180) % 180), slide = off > 45 && off < 135; if (Math.max(Math.abs(a.barT - a.bar), Math.abs(a.whipT - a.whip)) > 1.6) return false; const sp = a.spin; land(p, 1); p.slide = slide; p.yaw = slide ? Math.sign(sp || 1) * PI / 2 : p.yaw; q.r._l = q.len; p.rail = q.r; p.railT = q.t * q.len; p.railS = q.sg; p.air = false; p.vy = 0; grindT = 0; balV = 0; p.man = 0; G.audio && G.audio.clank && G.audio.clank(); return true; }
  /* what the rider's body is doing, for drawing */
  const pose = p => { const b = Math.abs(a.barT - a.bar) > .15 ? 1 : 0, w = Math.abs(a.whipT - a.whip) > .15 ? 1 : 0; pose.h = (pose.h || 0) + (b - (pose.h || 0)) * .28; pose.t = (pose.t || 0) + (Math.max(w, 0) - (pose.t || 0)) * .28; pose.g = (pose.g || 0) + ((p.air && a.gH ? 1 : 0) - (pose.g || 0)) * .2; pose.n = (pose.n || 0) + ((p.air && a.nofH ? 1 : 0) - (pose.n || 0)) * .2; return { crouch: cl(crouch + pose.g * .55, 0, 1.15), back: p.man * .5 * (p.man ? 1 : 0), tuck: pose.t, hands: pose.h, grab: pose.g, nof: pose.n, bar: a.bar, whip: a.whip, flip: a.flip }; };
  function save() { return { score: Math.round(st.score), best: Math.round(st.best), bestName: st.bestName, tricks: st.tricks, bails: st.bails, sk: Object.assign({}, st.sk), spots: Object.assign({}, st.spots), followers: st.followers, tips: st.tips, tipDay: st.tipDay }; }
  function load_(d) { if (!d) return; for (const k of ['score', 'best', 'tricks', 'bails', 'followers', 'tips', 'tipDay']) if (d[k] >= 0) st[k] = +d[k]; st.bestName = d.bestName || ''; if (d.sk) for (const k in st.sk) if (d.sk[k] >= 0) st.sk[k] = +d.sk[k]; if (d.spots) Object.assign(st.spots, d.spots); }
  return { st, SK, gain, pad, flicks, combo: c, a, mult, lv, L, rank, nextRank, add, bank, begin, update, land, lose, reset, pop, driftStep, driftEnd, findRail, catchRail, rideRail, pose, save, load: load_, GRAV: G0, get bal() { const p = S(); return p.man && manT > .35 ? { v: balV, kind: p.man > 0 ? 'man' : 'nose' } : p.rail ? { v: balV, kind: 'grind' } : null; }, get loaded() { return load; } };
})();
