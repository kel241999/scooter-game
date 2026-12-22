/* hud: controls (touch and keyboard), on-screen readouts, minimap, the phone, the plug's shop,
   arrest and hospital screens, toasts and speech bubbles. */
G.input = { gas: 0, brake: 0, steer: 0, mx: 0, my: 0, run: false, fire: false, act: false, mount: false, hopHeld: false, hopRel: false, grab: false, nofoot: false, man: false, nman: false, lean: 0 };
G.look = { dx: 0, dy: 0, active: false, t: 0 };
G.hud = (function () {
  const $ = id => document.getElementById(id);
  const inp = G.input, keys = {};
  let stickId = null, stickX0 = 0, stickY0 = 0, tab = 'runnr', phoneOpen = false, lookId = null, lookX = 0, lookY = 0, gasHeld = false, brakeHeld = false, fireHeld = false;
  const bubbles = [];
  function initControls() {
    const stick = $('stick'), knob = $('knob');
    const knobHome = () => { knob.style.left = ''; knob.style.top = ''; knob.style.bottom = ''; knob.classList.remove('on'); };
    stick.addEventListener('pointerdown', e => { stickId = e.pointerId; stickX0 = e.clientX; stickY0 = e.clientY; stick.setPointerCapture(e.pointerId); knob.classList.add('on');
      const r = stick.getBoundingClientRect(); knob.style.left = (e.clientX - r.left) + 'px'; knob.style.top = (e.clientY - r.top) + 'px'; knob.style.bottom = 'auto'; G.audio.start(); });
    stick.addEventListener('pointermove', e => {
      if (e.pointerId !== stickId) return;
      const dx = G.clamp((e.clientX - stickX0) / 55, -1, 1), dy = G.clamp((e.clientY - stickY0) / 55, -1, 1);
      inp.mx = dx; inp.my = -dy; inp.steer = Math.sign(dx) * Math.pow(Math.abs(dx), 1.3);
      const r = stick.getBoundingClientRect(); knob.style.left = (stickX0 - r.left + dx * 40) + 'px'; knob.style.top = (stickY0 - r.top + dy * 40) + 'px';
    });
    const end = e => { if (e.pointerId !== stickId) return; stickId = null; inp.steer = 0; inp.mx = 0; inp.my = 0; knobHome(); };
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    // drag anywhere else to look around
    const look = $('look');
    look.addEventListener('pointerdown', e => { lookId = e.pointerId; lookX = e.clientX; lookY = e.clientY; look.setPointerCapture(e.pointerId); G.look.active = true; G.audio.start(); });
    look.addEventListener('pointermove', e => { if (e.pointerId !== lookId) return; G.look.dx += e.clientX - lookX; G.look.dy += e.clientY - lookY; lookX = e.clientX; lookY = e.clientY; });
    const lend = e => { if (e.pointerId !== lookId) return; lookId = null; G.look.active = false; G.look.t = 0; };
    look.addEventListener('pointerup', lend); look.addEventListener('pointercancel', lend);
    // trick pad: pull down to load, flick up to hop; in the air flick sideways for bars, down and to a side for whips
    const pad = $('pad'), pk = pad.querySelector('i'), T = G.tricks; let pid = null, px0 = 0, py0 = 0, last = '', pt = 0, pm = 0;
    const DIR = ['r', 'ur', 'u', 'ul', 'l', 'dl', 'd', 'dr'], home = () => { pk.style.transform = ''; pad.classList.remove('on'); T.pad.on = false; T.pad.x = T.pad.y = 0; last = ''; };
    pad.addEventListener('pointerdown', e => { pid = e.pointerId; px0 = e.clientX; py0 = e.clientY; pad.setPointerCapture(pid); pad.classList.add('on'); T.pad.on = true; T.pad.x = T.pad.y = 0; T.pad.c = true; last = ''; pt = performance.now(); pm = 0; G.audio.start(); e.preventDefault(); });
    pad.addEventListener('pointermove', e => { if (e.pointerId !== pid) return; const R = 40; let x = (e.clientX - px0) / R, y = -(e.clientY - py0) / R; const m = Math.hypot(x, y); if (m > 1.25) { px0 += (x - x / m * 1.25) * R; py0 -= (y - y / m * 1.25) * R; x *= 1.25 / m; y *= 1.25 / m; }
      T.pad.x = G.clamp(x, -1, 1); T.pad.y = G.clamp(y, -1, 1); pk.style.transform = `translate(${T.pad.x * 34}px,${-T.pad.y * 34}px)`; pm = Math.max(pm, m); if (m < .42) { last = ''; T.pad.c = true; } else if (m > .72) { const d = DIR[(Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8]; if (d !== last && !(last && last !== 'd' && last !== 'u' && d.length > 1 && d.includes(last))) { last = d; T.flicks.push(d); } } });
    const pend = e => { if (e.pointerId === pid) { pid = null; if (performance.now() - pt < 220 && pm < .35 && !G.player.S.air) T.flicks.push('u'); home(); T.pad.c = true; } }; pad.addEventListener('pointerup', pend); pad.addEventListener('pointercancel', pend);
    const hold = (id, on, off) => { const b = $(id);
      b.addEventListener('pointerdown', e => { on(); b.classList.add('on'); b.setPointerCapture(e.pointerId); G.audio.start(); e.preventDefault(); });
      const up = () => { off(); b.classList.remove('on'); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); };
    hold('gas', () => gasHeld = true, () => gasHeld = false);
    hold('brake', () => brakeHeld = true, () => brakeHeld = false);
    hold('fire', () => fireHeld = true, () => fireHeld = false);
    $('wpn').addEventListener('click', () => G.combat.cycle());
    $('act').addEventListener('pointerdown', e => { inp.act = true; e.preventDefault(); });
    $('act').addEventListener('pointerup', () => { inp.act = false; });
    $('mount').addEventListener('pointerdown', e => { inp.mount = true; e.preventDefault(); });
    $('mount').addEventListener('pointerup', () => { inp.mount = false; }); $('mount').addEventListener('pointercancel', () => { inp.mount = false; });
    $('phoneBtn').addEventListener('click', () => togglePhone());
    $('phClose').addEventListener('click', () => togglePhone(false));
    $('shopClose').addEventListener('click', () => $('shop').classList.add('hide'));
    document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => { tab = b.dataset.t; document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b)); renderPhone(); }));
    addEventListener('keydown', e => {
      keys[e.code] = true; G.audio.start();
      if (!e.repeat && G.player.S.mode === 'ride') { const F = { KeyJ: 'l', KeyL: 'r', KeyU: 'dl', KeyO: 'dr' }[e.code]; if (F && G.player.S.air) G.tricks.flicks.push(F); }
      if (e.code === 'Space') e.preventDefault(); if (e.code === 'KeyP') togglePhone(); if (e.code === 'KeyE') inp.act = true; if (e.code === 'KeyF') inp.mount = true;
      if (e.code === 'KeyQ') G.combat.cycle(); if (e.code === 'KeyR') G.combat.startReload();
      if (e.code === 'Enter' && G.runnr.st.offer) G.runnr.accept();
    });
    addEventListener('keyup', e => { if (e.code === 'Space' && keys.Space && G.player.S.mode === 'ride') inp.hopRel = true; keys[e.code] = false; if (e.code === 'KeyE') inp.act = false; if (e.code === 'KeyF') inp.mount = false; });
    document.addEventListener('gesturestart', e => e.preventDefault());
    addEventListener('contextmenu', e => e.preventDefault());
  }
  /* turn buttons and keys into inputs */
  function poll() {
    const k = keys, walk = G.player.S.mode === 'walk';
    const kU = k.KeyW || k.ArrowUp, kD = k.KeyS || k.ArrowDown, kL = k.KeyA || k.ArrowLeft, kR = k.KeyD || k.ArrowRight;
    if (walk) {
      if (stickId === null) { inp.mx = (kR ? 1 : 0) - (kL ? 1 : 0); inp.my = (kU ? 1 : 0) - (kD ? 1 : 0); }
      inp.run = gasHeld || !!k.ShiftLeft || !!k.ShiftRight; inp.gas = 0; inp.brake = 0;
      inp.fire = fireHeld || !!k.KeyJ;
    } else {
      inp.gas = gasHeld || kU ? 1 : 0; inp.brake = brakeHeld || (kD && !k.KeyK && !k.KeyI) ? 1 : 0; inp.run = false; inp.fire = false; const air = G.player.S.air; inp.hopHeld = !!k.Space; inp.grab = air && !!k.KeyK; inp.nofoot = air && !!k.KeyI; inp.man = !air && !!k.KeyK; inp.nman = !air && !!k.KeyI; inp.lean = (kD ? 1 : 0) - (kU ? 1 : 0); if (inp.man || inp.nman) inp.gas = gasHeld ? 1 : 0;
      if (stickId === null) inp.steer = (kR ? 1 : 0) - (kL ? 1 : 0);
    }
  }
  function toast(msg, kind = 'info') {
    const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = msg; $('toasts').appendChild(el);
    while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
    setTimeout(() => el.remove(), kind === 'scout' ? 5200 : 3200);
  }
  function bubble(pos, text, dur) { const el = document.createElement('div'); el.className = 'bub'; el.textContent = text; $('bubbles').appendChild(el); bubbles.push({ pos, el, t: dur }); }
  /* tricks on screen: what you just did, the running combo, the total when it lands, levels gained */
  let comboT = 0;
  function trick() { comboT = 0; }
  function combo(total, m, tag) { const el = $('combo'); el.classList.remove('hide', 'done', 'bail'); void el.offsetWidth; el.classList.add(total < 0 ? 'bail' : 'done'); $('cpts').innerHTML = total < 0 ? 'Bail' : '+' + total.toLocaleString('en-US') + (tag ? `<b>${tag[0] + tag.slice(1).toLowerCase()}</b>` : ''); $('ctime').style.visibility = 'hidden'; comboT = total < 0 ? 1.1 : 1.9; }
  function level(name, l, what) { const el = $('lvl'); el.querySelector('b').textContent = name + ' ' + l; el.querySelector('span').textContent = what; el.classList.add('on'); clearTimeout(level.t); level.t = setTimeout(() => el.classList.remove('on'), 2400); }
  function drawTricks(dt, P) {
    const T = G.tricks, c = T.combo, ride = P.mode === 'ride', el = $('combo');
    if (c.on && c.pts > 0) { el.classList.remove('hide', 'done', 'bail'); $('cnames').textContent = c.list.slice(-5).map(x => x.name).join(' + '); $('cpts').innerHTML = Math.round(c.pts).toLocaleString('en-US') + `<b>× ${T.mult()}</b>`; $('ctime').style.visibility = ''; $('ctime').firstChild.style.width = G.clamp(c.t / 1.25, 0, 1) * 100 + '%'; comboT = .01; }
    else if (comboT > 0 && (comboT -= dt) <= 0) { el.classList.add('hide'); $('cnames').textContent = ''; }
    const b = T.bal, be = $('bal'); be.classList.toggle('hide', !b); if (b) { const v = b.kind !== 'grind'; be.classList.toggle('v', v); const q = G.clamp(b.v, -1, 1) * 48; be.firstChild.style.transform = v ? `translateY(${q * 1.3}px)` : `translateX(${q * 1.5}px)`; }
    const pad = $('pad'); pad.classList.toggle('hide', !ride); if (ride) { const air = P.air; pad.classList.toggle('air', air); pad.style.setProperty('--l', T.loaded.toFixed(2)); if (pad.dataset.a !== String(air)) { pad.dataset.a = air; const t = air ? ['Superman', 'Grab', 'Bar', 'Bar', 'Whip', 'Whip'] : ['Hop', 'Manual', '', '', '', '']; ['u', 'd', 'l', 'r', 'dl', 'dr'].forEach((k, i) => pad.querySelector('.' + k).textContent = t[i]); } }
    const rp = $('rep'); rp.classList.toggle('hide', T.st.score <= 0); if (T.st.score > 0) { const t = Math.round(T.st.score).toLocaleString('en-US'); if (rp.dataset.v !== t) { rp.dataset.v = t; rp.innerHTML = t + `<small>${T.rank()}</small>`; } }
  }
  function togglePhone(v) { phoneOpen = v == null ? !phoneOpen : v; $('phone').classList.toggle('hide', !phoneOpen); if (phoneOpen) renderPhone(); }
  function renderPhone() {
    const s = G.runnr.st, r = G.runnr, P = G.player.S, b = $('phBody');
    $('phTime').textContent = r.clock();
    if (tab === 'runnr') {
      let h = `<h3>Runnr <span class="dim">· courier</span></h3>`;
      if (s.deactivated > 0) h += `<div class="card"><b style="color:#ff7a6a">Account deactivated</b><div class="dim">Your rating fell below 4.0. Appeal decision in ${Math.max(1, Math.ceil((s.deactivated - s.t) / 86400))} day(s).</div></div>`;
      else h += `<button class="toggle ${s.online ? '' : 'off'}" id="onl">${s.online ? 'ONLINE · tap to go offline' : 'GO ONLINE'}</button>`;
      h += `<div class="card"><div class="k">Rating</div><b style="color:#ffd75a">★ ${r.rating().toFixed(2)}</b> <span class="dim">· ${s.done} deliveries · ${r.money(s.earned)} earned</span></div>`;
      if (s.order) { const o = s.order; h += `<div class="card"><div class="k">${o.stage === 'pickup' ? 'PICK UP' : 'DROP OFF'}</div><b>${o.stage === 'pickup' ? o.rest.name : o.house.addr}</b><div class="dim">${r.money(o.base)} + ${r.money(o.tip)} tip (estimated) · ${o.miles.toFixed(1)} mi</div></div>`; }
      else if (s.online) h += `<div class="card dim">Waiting for orders… Stay near restaurants for more.</div>`;
      h += `<div class="dim" style="margin-top:10px">Ratings below 4.0 get you deactivated. Cold food, late drops, spilled bags, and customers who recognize you from the news cost stars.</div>`;
      b.innerHTML = h; if ($('onl')) $('onl').onclick = () => { s.online = !s.online; s.nextOffer = 3; renderPhone(); };
    } else if (tab === 'notes') {
      const ns = Object.values(s.notes);
      let h = `<h3>Notes</h3><div class="dim">What you've noticed on drops.</div>`;
      if (!ns.length) h += `<div class="card dim">Nothing yet. Every drop-off tells you something about the house.</div>`;
      for (const n of ns) h += `<div class="card"><b>${n.addr}</b><div>${n.cam ? '📷 doorbell cam' : '— no camera'}${n.dog ? ' · 🐕 ' + n.dog : ''}${n.car ? ' · 🚗 ' + n.car : ''}</div><div class="dim">${n.seen.join('<br>')}</div></div>`;
      b.innerHTML = h;
    } else if (tab === 'bank') {
      let h = `<h3>Bank</h3><div class="big">${r.money(s.cash)}</div><h3>Coming up</h3>`;
      for (const bl of s.bills) { const left = bl.due - s.t; h += `<div class="line"><span>${bl.name}${bl.late ? ' <b class="neg">OVERDUE</b>' : ''}</span><span>${r.money(bl.amt)} · ${left > 86400 ? Math.floor(left / 86400) + 'd ' : ''}${Math.max(0, Math.floor(left % 86400 / 3600))}h</span></div>`; }
      h += `<div class="line"><span>Food (daily)</span><span>$9.00</span></div><h3>Recent</h3>`;
      for (const [t, what, amt] of s.log.slice(0, 15)) h += `<div class="line"><span>${what}<br><span class="dim">${t}</span></span><span class="${amt < 0 ? 'neg' : 'pos'}">${r.money(amt)}</span></div>`;
      b.innerHTML = h;
    } else if (tab === 'tricks') {
      const T = G.tricks, st = T.st, nx = T.nextRank(), touch = matchMedia('(pointer:coarse)').matches; let h = `<h3>${T.rank()}</h3><div class="big">${Math.round(st.score).toLocaleString('en-US')}</div><div class="dim">${nx ? Math.round(nx[0] - st.score).toLocaleString('en-US') + ' more to ' + nx[1] : 'Top rank'}</div>`;
      if (st.best > 0) h += `<div class="card"><div class="k">Best combo</div><b>${Math.round(st.best).toLocaleString('en-US')}</b><div class="dim">${st.bestName}</div></div>`;
      h += `<h3>Skills</h3>`; for (const k in T.SK) { const l = T.lv(k); h += `<div class="sk"><div><span>${T.SK[k][0]}</span><span>${l.l === 10 ? 'Max' : 'Level ' + l.l}</span></div><p>${T.SK[k][1]}</p><u><i style="width:${l.l === 10 ? 100 : l.x / l.n * 100}%"></i></u></div>`; }
      const M = touch ? [['Hop', 'tap the pad or flick up. Pull down first to load it, then flick up for height'], ['180, 360…', 'in the air, left thumb left or right'], ['Barspin', 'in the air, flick left or right'], ['Tailwhip', 'in the air, flick down and to a side'], ['Deck grab', 'in the air, hold down'], ['Superman', 'in the air, hold up, let go before you land'], ['Manual', 'hold down while rolling, slide your thumb to balance'], ['Grind', 'hop onto a rail, ledge, bench or curb, lined up with it. Balance with your left thumb']] : [['Hop', 'Space. Hold it longer to go higher'], ['180, 360…', 'in the air, A or D'], ['Barspin', 'in the air, J or L'], ['Tailwhip', 'in the air, U or O'], ['Deck grab', 'in the air, hold K'], ['Superman', 'in the air, hold I, let go before you land'], ['Manual', 'hold K while rolling, balance with W and S'], ['Nose manual', 'hold I while rolling'], ['Grind', 'hop onto a rail, ledge, bench or curb, lined up with it. Balance with A and D']];
      h += `<h3>How to</h3>`; for (const [n, t] of M) h += `<div class="line" style="display:block"><b>${n}</b> <span class="dim">${t}</span></div>`; const sp = Object.entries(st.spots); if (sp.length) { h += `<h3>Spot records</h3>`; for (const [n, v] of sp) h += `<div class="line"><span>${n}</span><span>${v.toLocaleString('en-US')}</span></div>`; }
      h += `<div class="dim" style="margin-top:10px">Link tricks before the bar runs out. Different tricks raise the multiplier. Bailing loses the combo.</div>`; b.innerHTML = h;
    } else {
      const q = G.settings.gfx, cs = G.combat.st;
      b.innerHTML = `<h3>Settings</h3><div class="card"><div class="k">Graphics</div>${['Low', 'Medium', 'High'].map((n, i) => `<button class="toggle ${q === i ? '' : 'off'}" data-q="${i}" style="padding:8px;font-size:13px">${n}</button>`).join('')}</div>
      <div class="card"><div class="k">Sound</div><button class="toggle ${G.settings.vol ? '' : 'off'}" id="snd">${G.settings.vol ? 'On' : 'Off'}</button></div>
      <div class="card"><div class="k">Test mode</div><div class="dim">Gives you every weapon with ammo, to try them out.</div><button class="toggle ${cs.testMode ? '' : 'off'}" id="tst">${cs.testMode ? 'On' : 'Off'}</button></div>
      <div class="card dim">Odometer ${(P.odo / 1609).toFixed(1)} mi · crashes ${P.crashes}</div>`;
      b.querySelectorAll('[data-q]').forEach(x => x.onclick = () => { G.settings.gfx = +x.dataset.q; G.R.setQuality(G.settings.gfx); G.saveSettings(); renderPhone(); });
      $('snd').onclick = () => { G.settings.vol = G.settings.vol ? 0 : .7; G.audio.setVol(G.settings.vol); G.saveSettings(); renderPhone(); };
      $('tst').onclick = () => { G.combat.setTest(!cs.testMode); renderPhone(); };
    }
  }
  /* the plug's trunk */
  function openShop() {
    const C = G.combat, W = C.W, inv = C.inv, s = G.runnr.st, body = $('shopBody');
    const render = (msg) => {
      let h = `<div class="dim" style="margin:6px 0">${msg || 'One long gun at a time. That\'s all the bag holds.'} · You have ${G.runnr.money(s.cash)}</div>`;
      for (const k of ['knife', 'pistol', 'shotgun', 'ar']) {
        const w = W[k], own = inv.owned[k];
        h += `<div class="item"><div><b>${w.name}</b><div class="dim">${w.melee ? 'Close range' : (w.pellets > 1 ? 'Spread, close range' : w.rate > 6 ? 'Full auto' : 'Semi-auto') + ' · ' + w.mag + '-round mag'}</div></div><button data-b="${k}" ${own ? 'disabled' : ''}>${own ? 'Owned' : '$' + w.price}</button></div>`;
        if (w.mag) h += `<div class="item"><div><b>${w.name} ammo</b><div class="dim">${w.ammoPack} rounds · you carry ${inv.ammo[k] + inv.mag[k]}</div></div><button data-b="ammo:${k}" ${own ? '' : 'disabled'}>$${w.ammoPrice}</button></div>`;
      }
      body.innerHTML = h;
      body.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { render(C.buy(b.dataset.b)); });
    };
    render(); $('shop').classList.remove('hide');
  }
  /* the big word when you go down or get caught. null takes it away */
  function outcome(kind, line) {
    comboT = 0; $('combo').classList.add('hide'); const el = $('outcome'); if (!kind) { el.classList.add('hide'); return; }
    el.className = kind; $('ocTitle').textContent = kind === 'busted' ? 'BUSTED' : 'WASTED'; $('ocLines').textContent = line; $('ocTitle').style.animation = 'none'; void el.offsetWidth; $('ocTitle').style.animation = '';
  }
  /* minimap: heading up, 170 m across */
  let mapBase = null;
  function buildMap() {
    const C = G.city, o = 24, S = 2, W = C.WX + o * 2, H = C.WZ + o * 2, cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S;
    const g = cv.getContext('2d'), col = { H: '#22301f', h: '#22301f', S: '#3a2a1a', C: '#3a2c22', A: '#2a2440', B: '#262236', J: '#3a2622', G: '#1a2a3a', P: '#1c3a1c', L: '#2c2620', X: '#1a2240', M: '#3a1a1a', T: '#3a1a30', R: '#2a2a2a', W: '#2a2a2e', K: '#2c2a22', F: '#3a2a10' };
    g.fillStyle = '#10140f'; g.fillRect(0, 0, cv.width, cv.height);
    for (const b of C.blocks) { g.fillStyle = col[b.t] || '#222'; g.fillRect((b.x0 + o) * S, (b.z0 + o) * S, (b.x1 - b.x0) * S, (b.z1 - b.z0) * S); }
    g.fillStyle = '#5a5e66';
    for (let i = 0; i < C.xs.length; i++) g.fillRect((C.xs[i] - C.XW[i] + o) * S, (o - 8) * S, C.XW[i] * 2 * S, (C.WZ + 16) * S);
    for (let j = 0; j < C.zs.length; j++) g.fillRect((o - 8) * S, (C.zs[j] - C.ZW[j] + o) * S, (C.WX + 16) * S, C.ZW[j] * 2 * S);
    g.fillStyle = '#3e4148'; for (const b of C.blocks) if (b.t === 'H' || b.t === 'h') g.fillRect((b.x0 + 3 + o) * S, ((b.z0 + b.z1) / 2 - 2.5 + o) * S, (b.x1 - b.x0 - 6) * S, 5 * S);
    for (const r of C.restaurants) { g.fillStyle = r.color; g.fillRect((r.x - 2 + o) * S, (r.z - 4 + o) * S, 4 * S, 3 * S); }
    mapBase = { cv, S, o };
  }
  function drawMap(heading) {
    const m = $('map'), g = m.getContext('2d'), P = G.player.S, W = m.width, mb = mapBase, view = 170, k = W / view;
    g.save(); g.clearRect(0, 0, W, W); g.beginPath(); g.arc(W / 2, W / 2, W / 2, 0, 7); g.clip();
    g.translate(W / 2, W / 2); g.rotate(heading); g.scale(k / mb.S, k / mb.S);
    g.drawImage(mb.cv, -(P.x + mb.o) * mb.S, -(P.z + mb.o) * mb.S);
    g.restore();
    const toMap = (x, z) => { const dx = (x - P.x) * k, dz = (z - P.z) * k, c = Math.cos(heading), s = Math.sin(heading); return [W / 2 + dx * c - dz * s, W / 2 + dx * s + dz * c]; };
    const dot = (x, z, c, r, edge) => { let [mx, my] = toMap(x, z); const dx = mx - W / 2, dy = my - W / 2, d = Math.hypot(dx, dy), lim = W / 2 - r - 3; if (d > lim) { if (!edge) return; mx = W / 2 + dx / d * lim; my = W / 2 + dy / d * lim; } g.fillStyle = c; g.beginPath(); g.arc(mx, my, r, 0, 7); g.fill(); };
    // places, always the right way up
    const icon = (x, z, t, c) => { const [mx, my] = toMap(x, z); if (Math.hypot(mx - W / 2, my - W / 2) > W / 2 - 12) return; g.fillStyle = c; if (t) { g.beginPath(); g.arc(mx, my, 14, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '800 19px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, mx, my + 1); } else { g.save(); g.translate(mx, my); g.rotate(Math.PI / 4); g.fillRect(-9, -9, 18, 18); g.fillStyle = '#fff'; g.fillRect(-3.5, -3.5, 7, 7); g.restore(); } };
    const pl = G.city.places; for (const q of pl.skate) icon(q.x, q.z, '', '#ff6b2c'); if (pl.police) icon(pl.police.x, pl.police.z - 8, 'P', '#3f6fe0'); if (pl.hospital) icon(pl.hospital.x, pl.hospital.z - 8, '+', '#d8382a'); if (pl.plug) icon(pl.plug.x, pl.plug.z, '$', '#b98a1c');
    for (const c of G.city.chargers) dot(c.x, c.z, '#3ab4ff', 6, false);
    const H = G.city.home; if (H) dot(H.x, H.z, '#3aff8a', 8, true);
    const blink = (G.clockMs / 250 | 0) % 2;
    for (const c of G.traffic.cars) dot(c.x, c.z, c.lights ? (blink ? '#ff3a3a' : '#3a7aff') : c.police ? '#8aa8ff' : '#ffffff88', c.lights ? 7 : 4, !!c.lights);
    for (const f of G.combat.fighters) if (!f.out && (f.state === 'hostile' || f.kind === 'cop')) dot(f.x, f.z, f.kind === 'cop' ? '#3a7aff' : '#ff3a3a', 5, false);
    if (P.mode === 'walk') dot(G.player.SC.x, G.player.SC.z, '#f1c40f', 8, true);
    const tg = G.runnr.target(); if (tg) dot(tg.x, tg.z, tg.col[1] > .9 ? '#3aff8a' : '#ff9d2e', 10, true);
    g.save(); g.translate(W / 2, W / 2); g.rotate(heading - P.h + Math.PI); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -16); g.lineTo(11, 12); g.lineTo(0, 6); g.lineTo(-11, 12); g.closePath(); g.fill(); g.restore();
  }
  let lastPhone = 0, offerKey = null;
  function update(dt, cam) {
    poll();
    const s = G.runnr.st, r = G.runnr, P = G.player.S, CB = G.combat, walk = P.mode === 'walk';
    $('clock').textContent = r.clock(); $('cash').textContent = r.money(s.cash); $('rate').textContent = '★ ' + r.rating().toFixed(2);
    $('mph').textContent = Math.round(G.player.mph());
    const bp = Math.round(P.batt * 100); $('batt').querySelector('i').style.width = bp + '%'; $('batt').querySelector('span').textContent = bp <= 0 ? 'Dead. Push it' : bp + '%';
    $('batt').className = bp < 15 ? 'low' : bp < 35 ? 'mid' : '';
    $('hp').querySelector('i').style.width = Math.max(0, 100 - P.inj) + '%';
    $('inj').classList.toggle('hide', P.inj < 8); $('inj').textContent = P.inj > 50 ? 'Badly hurt · slower' : 'Hurt · healing';
    $('hurtfx').style.opacity = P.fall > 0 ? .22 : Math.max(CB.st.hurtFlash * 1.6, Math.min(.5, P.inj / 120));
    $('hp').classList.toggle('low', P.inj > 60);
    const heat = CB.st.heat; $('heat').classList.toggle('hide', heat <= 0 && !CB.st.wanted); $('heat').classList.toggle('wanted', CB.st.wanted); $('heat').querySelector('i').style.width = heat + '%';
    if ($('gasT').textContent !== (walk ? 'Run' : 'Gas')) $('gasT').textContent = walk ? 'Run' : 'Gas'; $('brake').classList.toggle('hide', walk); $('wpn').classList.toggle('hide', !walk); drawTricks(dt, P);
    const w = CB.W[CB.inv.cur];
    $('fire').classList.toggle('hide', !walk); $('fire').textContent = w.melee ? (CB.inv.cur === 'knife' ? 'Stab' : 'Punch') : CB.st.reload > 0 ? 'Reload…' : 'Fire';
    $('wpnName').textContent = w.name; $('wpnAmmo').textContent = w.mag ? CB.inv.mag[CB.inv.cur] + ' | ' + CB.inv.ammo[CB.inv.cur] : '';
    const ride = !walk, mo = (ride && Math.abs(P.v) < 1.6 && P.fall <= 0 && !P.air && !P.rail) || G.player.nearScooter();
    $('mount').classList.toggle('hide', !mo); if (mo) $('mount').textContent = ride ? 'Hop off' : 'Hop on';
    const t = CB.st.target, ret = $('ret');
    if (t && walk) { const p = G.R.project(cam, [t.x, (t.y || .16) + 1.25, t.z]); if (p) { ret.classList.remove('hide'); ret.style.left = p[0] + 'px'; ret.style.top = p[1] + 'px'; ret.classList.toggle('friendly', !(t.state === 'hostile' || t.kind === 'cop')); } else ret.classList.add('hide'); }
    else ret.classList.add('hide');
    const tg = r.target();
    $('task').classList.toggle('hide', !tg);
    if (tg) {
      const d = Math.hypot(tg.x - P.x, tg.z - P.z), ang = Math.atan2(tg.x - P.x, tg.z - P.z);
      $('arrow').style.transform = `rotate(${-(ang - cam.yaw)}rad)`;
      $('arrow').style.color = tg.col[1] > .9 ? '#4cff7a' : '#ffb347';
      $('tlabel').textContent = tg.label;
      const o = s.order; let info = (d / 1609).toFixed(2) + ' mi';
      if (o.stage === 'dropoff') { const left = o.eta - (s.t - o.t0); info += left > 0 ? ' · due in ' + Math.ceil(left / 60) + ' min' : ' · LATE ' + Math.ceil(-left / 60) + ' min'; }
      if (s.hold > 0) info = (o.stage === 'pickup' ? 'Picking up' : 'Dropping off') + '…';
      $('tinfo').textContent = info;
      $('temp').classList.toggle('hide', o.stage !== 'dropoff'); $('temp').querySelector('i').style.width = o.temp + '%';
    }
    const of = s.offer;
    $('phoneBtn').classList.toggle('ping', !!of);
    if (of) {
      const k = of.rest.id + '-' + of.house.id;
      if (offerKey !== k) {
        offerKey = k; const el = $('offer'); el.classList.remove('hide');
        el.innerHTML = `<div class="pay">${r.money(of.base + of.tip)}</div><div class="row"><b>${of.rest.name}</b> → ${of.house.addr}</div><div class="row">${of.miles.toFixed(1)} mi total · includes ${r.money(of.tip)} tip</div><div class="btns"><button id="dec">Decline</button><button class="ok" id="acc">Accept</button></div><div class="bar" id="obar"></div>`;
        $('acc').onclick = () => { r.accept(); }; $('dec').onclick = () => { r.decline(); };
      }
      $('obar').style.width = (of.ttl / 18 * 100) + '%';
    } else if (offerKey) { offerKey = null; $('offer').classList.add('hide'); }
    const a = G.actionHere();
    $('act').classList.toggle('hide', !a); if (a) $('act').textContent = a.label[0] + a.label.slice(1).toLowerCase();
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i]; b.t -= dt; const p = G.R.project(cam, b.pos);
      if (b.t <= 0) { b.el.remove(); bubbles.splice(i, 1); continue; }
      if (!p || Math.hypot(b.pos[0] - P.x, b.pos[2] - P.z) > 45) { b.el.style.display = 'none'; continue; }
      b.el.style.display = ''; b.el.style.left = p[0] + 'px'; b.el.style.top = p[1] + 'px';
    }
    drawMap(cam.yaw + Math.PI);
    if (phoneOpen && (lastPhone += dt) > 1) { lastPhone = 0; if (tab !== 'settings') renderPhone(); }
  }
  return { initControls, toast, bubble, update, buildMap, togglePhone, renderPhone, openShop, outcome, trick, combo, level };
})();
