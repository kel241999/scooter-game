/* A bot that plays the story: it goes where the arrow points, presses the button that comes up and fights whoever is against it.
   test/story.js uses it without a screen, tools and picture scripts can use it in the page. */
(function (root) {
  root.BOT = G => {
    const P = G.player.S, B = G.combat, MI = G.mission, C = G.city, hyp = Math.hypot, dt = 1 / 60, idle = () => ({ gas: 0, brake: 0, steer: 0, mx: 0, my: 0, run: false, act: false });
    /* what the button would be */
    const button = () => MI.action() || (!B.st.outcome && G.story.post()) || (G.inside.on ? G.inside.action() : (P.mode === 'walk' && G.lick.here() ? { label: 'LICK', run: G.lick.tap } : null) || (P.mode === 'walk' && G.places.near() ? { label: 'ENTER', run: () => G.places.enter(G.places.near()) } : null));
    const free = (x, z) => { for (let r = 0; r < 8; r += .5) for (let k = 0; k < 12; k++) { const a = k * .5236, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r; if (G.nav.at(X, Z)) return [X, Z]; } return [x, z]; };
    const T = G.tricks.st; let fast = 13, stuck = 0, lastFail = null, fails = 0;
    /* the bot. It moves in a straight line to where the arrow points, through houses if it has to, and stops there */
    let bx = 0, bz = 0;
    function bot() {
      if (hyp(P.x - bx, P.z - bz) < 3) { P.x = bx; P.z = bz; }
      P.inj = Math.min(P.inj, 40); P.batt = 1; if (B.st.wanted && !MI.cur.keepHeat) { if ((bot.w = (bot.w || 0) + dt) > 3) { B.st.wanted = false; B.st.heat = 0; bot.w = 0; } } else bot.w = 0;
      const g = MI.wants, i = G.input; Object.assign(i, idle()); if (!g) { if (P.mode === 'ride') P.v = 0; return; } const o = g.o || g, room = P.x < -1500, inn = o.x < -1500;
      // whoever is against you, one shot every third of a second
      const foe = MI.M.foes.filter(f => !f.out && !f.gone && f.state !== 'idle').sort((a, b) => hyp(a.x - P.x, a.z - P.z) - hyp(b.x - P.x, b.z - P.z))[0]; if (foe && (bot.s = (bot.s || 0) + dt) > .34) { bot.s = 0; B.damage(foe, 34, P, 'body'); }
      // cars that have to go: tires, rockets, fire
      for (const c of G.traffic.cars.concat(C.parked)) if (c.mark && (bot.c = (bot.c || 0) + dt) > .4) { bot.c = 0; if (c.mark === 'van' && c.onHit) c.onHit(30); else if (c.mark === 'burn' && hyp(c.x - P.x, c.z - P.z) < 20) G.boom.hurtCar(c, 500, 'player', true); else if (c.mark === 'van' && MI.cur.def.id === 'record') G.boom.hurtCar(c, 500, 'player', true); }
      if (/tricks/.test(g.label)) { T.score += 4; return; }
      if (room && !inn) { const q = G.inside.on && G.inside.on.q.exit; if (g.x != null && hyp(o.x - G.inside.on.spot.x, o.z - G.inside.on.spot.z) < 5) { P.x += ((G.inside.X0) - P.x) * .05; P.z += (1.2 - P.z) * .05; } else if (q) { P.x += (G.inside.X0 + q[0] - P.x) * .06; P.z += (q[1] - .3 - P.z) * .06; const b = G.inside.action(); if (b && /EXIT/.test(b.label)) b.run(); } return; }
      if (inn) { const L = G.lick, j = L.job; if (j) { const q = j.loot.find(l => l.n === 'Case of watches' && !l.gone); if (q) { P.x = G.inside.X0 + q.at[0] + (q.at[0] > 0 ? -.55 : .55); P.z = q.at[2]; i.act = true; } else { P.x = G.inside.X0 + j.ox; P.z = j.oz; const b = L.action(); if (b && b.label === 'LEAVE') b.run(); } } else { let x = o.x, z = o.z; const X = G.inside.X0; if (z > 2.5 && P.z < .7) { x = P.x; z = .8; } else if (z > 2.5 && P.z < 2.55) { x = X + 3; z = Math.abs(P.x - x) > .12 && P.z < .95 ? P.z : P.z < .95 || Math.abs(P.x - x) < .3 ? 2.8 : .7; } P.x += (x - P.x) * .08; P.z += (z - P.z) * .08; i.act = true; } return; }   // the way behind a counter is round the end of it
      const d = hyp(o.x - P.x, o.z - P.z), near = g.close || (g.o ? 5 : .4); const w = g.door || /back door/.test(g.label) || /foot|walk|lock|drill|hop off/i.test((g.info && typeof g.info === 'function' ? g.info() : g.info) || ''); if (w && d < 24 && P.mode === 'ride') { G.player.hopOff ? G.player.hopOff() : 0; P.mode = 'walk'; }
      if (d > near) { const v = Math.min(d, (g.o && g.o.ride ? Math.max(fast * .7, (g.o.v || 0) + 3) : fast) * dt); P.x += (o.x - P.x) / d * v; P.z += (o.z - P.z) / d * v; P.y = C.groundY(P.x, P.z); P.h = Math.atan2(o.x - P.x, o.z - P.z); G.camYaw = P.h; P.v = 0; } P.fall = 0; P.flight = null; bx = P.x; bz = P.z;
    }
    /* press what is there to press */
    const press = () => { if (!MI.on || MI.busy || B.st.outcome) return; const b = button(), o = G.lick.open; if (!b || !b.run || /HOLD|FINISH|HOP|EXIT|LEAVE/.test(b.label)) return; if (o && o.way === 'back' && !(o.x > o.z.lo + .02 && o.x < o.z.lo + o.z.w - .02)) return; if (G.inside.on && /SELL|SHOP|ORDER/.test(b.label)) return; if (b.label === 'ENTER' && !(MI.wants && MI.wants.door)) return; b.run(); };
    return { bot, button, press };
  };
})(typeof module !== 'undefined' && module.exports || window);
