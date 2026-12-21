/* tricks: style points. Spins, flips, whips, manuals, grinds, drifts, near misses and big air chain into a combo.
   Landing the combo banks it: it fills your Juice (the boost), earns followers, and people who saw it film you.
   Crash and you lose the lot. */
G.tricks = (function () {
  const st = { list: [], pts: 0, mult: 0, t: 0, holdName: '', holdPts: 0, best: 0, total: 0, followers: 0, landed: 0, show: 0, last: null, day: -1, tips: 0 };
  const LEVELS = [[0, 'Nobody'], [500, 'Local'], [2000, 'Known'], [6000, 'Hood famous'], [15000, 'City wide'], [40000, 'Legend']];
  const P = () => G.player.S;
  /* a trick that is done: joins the combo */
  function add(name, pts) { st.list.push(name); if (st.list.length > 24) st.list.shift(); st.pts += pts; st.mult = Math.min(10, new Set(st.list).size + Math.floor(st.list.length / 5)); st.t = 1.7; G.audio && G.audio.tick && G.audio.tick(st.mult); G.hud && G.hud.trick && G.hud.trick(name, pts); }
  /* something you keep up, like a manual or a grind. Call every frame while it lasts */
  function hold(name, rate, dt) { if (st.holdName !== name) { close(); st.holdName = name; st.holdPts = 0; st.holdT = 0; } st.holdPts += rate * dt; st.holdT += dt; st.t = Math.max(st.t, 1.0); }
  function close() { if (st.holdName && st.holdT > .35) add(st.holdName, Math.round(st.holdPts / 5) * 5); st.holdName = ''; st.holdPts = 0; st.holdT = 0; }
  function level(n = st.followers) { let k = 0; while (k < LEVELS.length - 1 && n >= LEVELS[k + 1][0]) k++; return k; }
  function bank() {
    const total = Math.round(st.pts * Math.max(1, st.mult)); if (!total) return clear();
    const p = P(), seen = G.peds && G.peds.watch ? G.peds.watch(p.x, p.z, total) : 0; st.total += total; st.landed++; st.best = Math.max(st.best, total); p.juice = Math.min(1, (p.juice || 0) + total / 2600);
    st.last = { total, mult: st.mult, list: st.list.slice(-6), seen }; st.show = 2.6;
    if (total >= 400) {
      const before = level(), gain = Math.round(total / 60 * (1 + seen * .6)); st.followers += gain; const day = G.runnr ? G.runnr.day() : 0; if (st.day !== day) { st.day = day; st.tips = 0; }
      const tip = Math.min(25 - st.tips, Math.floor(total / 900) + (seen > 2 ? 1 : 0)); if (tip > 0 && G.runnr) { st.tips += tip; G.runnr.st.cash += tip; G.runnr.st.earned += tip; }
      if (G.hud && G.hud.toast) G.hud.toast(`+${gain} followers${tip > 0 ? ' · $' + tip + ' in tips' : ''}`, 'good');
      if (level() > before && G.life) G.life.fame(level(), LEVELS[level()][1]); G.audio && G.audio.bank && G.audio.bank();
    }
    clear();
  }
  function bail() { if (st.pts > 200 && G.hud) G.hud.toast('Combo lost · ' + Math.round(st.pts * Math.max(1, st.mult)).toLocaleString('en-US'), 'bad'); clear(); }
  function clear() { st.list = []; st.pts = 0; st.mult = 0; st.t = 0; st.holdName = ''; st.holdPts = 0; }
  function update(dt) {
    st.show = Math.max(0, st.show - dt); if (!st.list.length && !st.holdName) return; const p = P(); if (p.fall > 0) return bail();
    const busy = p.flight || p.grind || p.drift || (p.man || 0) > .12; if (!busy) { if (st.holdName) close(); if ((st.t -= dt) <= 0) bank(); }
  }
  const save = () => ({ total: st.total, best: st.best, followers: st.followers, landed: st.landed }), load = d => { if (d) Object.assign(st, d); };
  return { st, add, hold, close, bank, bail, update, level, LEVELS, save, load, get live() { return st.list.length > 0 || !!st.holdName; }, get score() { return Math.round((st.pts + st.holdPts) * Math.max(1, st.mult)); } };
})();
