/* hud: controls (touch and keyboard), on-screen readouts, minimap, the phone, toasts and speech bubbles. */
G.input = { gas: 0, brake: 0, steer: 0, act: false, mount: false };
G.hud = (function () {
  const $ = id => document.getElementById(id);
  const inp = G.input, keys = {};
  let stickId = null, stickX0 = 0, stickY0 = 0, tab = 'runnr', phoneOpen = false;
  const bubbles = [];
  function initControls() {
    const stick = $('stick'), knob = $('knob');
    const knobHome = () => { knob.style.left = ''; knob.style.top = ''; knob.style.bottom = ''; knob.classList.remove('on'); };
    stick.addEventListener('pointerdown', e => { stickId = e.pointerId; stickX0 = e.clientX; stickY0 = e.clientY; stick.setPointerCapture(e.pointerId); knob.classList.add('on');
      const r = stick.getBoundingClientRect(); knob.style.left = (e.clientX - r.left) + 'px'; knob.style.top = (e.clientY - r.top) + 'px'; knob.style.bottom = 'auto'; G.audio.start(); });
    stick.addEventListener('pointermove', e => { if (e.pointerId !== stickId) return; const dx = G.clamp((e.clientX - stickX0) / 55, -1, 1); inp.steer = Math.sign(dx) * Math.pow(Math.abs(dx), 1.3);
      const r = stick.getBoundingClientRect(); knob.style.left = (stickX0 - r.left + dx * 40) + 'px'; });
    const end = e => { if (e.pointerId !== stickId) return; stickId = null; inp.steer = 0; knobHome(); };
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    const hold = (id, k) => { const b = $(id);
      b.addEventListener('pointerdown', e => { inp[k] = 1; b.classList.add('on'); b.setPointerCapture(e.pointerId); G.audio.start(); e.preventDefault(); });
      const up = () => { inp[k] = 0; b.classList.remove('on'); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); };
    hold('gas', 'gas'); hold('brake', 'brake');
    $('act').addEventListener('pointerdown', e => { inp.act = true; e.preventDefault(); });
    $('act').addEventListener('pointerup', () => { inp.act = false; });
    $('mount').addEventListener('pointerdown', e => { inp.mount = true; e.preventDefault(); });
    $('mount').addEventListener('pointerup', () => { inp.mount = false; }); $('mount').addEventListener('pointercancel', () => { inp.mount = false; });
    $('phoneBtn').addEventListener('click', () => togglePhone());
    $('phClose').addEventListener('click', () => togglePhone(false));
    document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => { tab = b.dataset.t; document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b)); renderPhone(); }));
    addEventListener('keydown', e => { keys[e.code] = true; G.audio.start(); if (e.code === 'KeyP') togglePhone(); if (e.code === 'KeyE') inp.act = true; if (e.code === 'KeyF') inp.mount = true; if (e.code === 'Enter' && G.runnr.st.offer) G.runnr.accept(); });
    addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyE') inp.act = false; if (e.code === 'KeyF') inp.mount = false; });
    document.addEventListener('gesturestart', e => e.preventDefault());
    addEventListener('contextmenu', e => e.preventDefault());
  }
  /* keyboard adds on top of touch */
  function poll() {
    const k = keys;
    if (k.KeyW || k.ArrowUp) inp.gas = 1; else if (!$('gas').classList.contains('on')) inp.gas = 0;
    if (k.KeyS || k.ArrowDown || k.Space) inp.brake = 1; else if (!$('brake').classList.contains('on')) inp.brake = 0;
    if (stickId === null) inp.steer = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
  }
  function toast(msg, kind = 'info') {
    const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = msg; $('toasts').appendChild(el);
    while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
    setTimeout(() => el.remove(), kind === 'scout' ? 5200 : 3200);
  }
  function bubble(pos, text, dur) { const el = document.createElement('div'); el.className = 'bub'; el.textContent = text; $('bubbles').appendChild(el); bubbles.push({ pos, el, t: dur }); }
  function togglePhone(v) { phoneOpen = v == null ? !phoneOpen : v; $('phone').classList.toggle('hide', !phoneOpen); if (phoneOpen) renderPhone(); }
  function renderPhone() {
    const s = G.runnr.st, r = G.runnr, P = G.player.S, b = $('phBody');
    $('phTime').textContent = r.clock();
    if (tab === 'runnr') {
      let h = `<h3>Runnr <span class="dim">· courier</span></h3>`;
      h += `<button class="toggle ${s.online ? '' : 'off'}" id="onl">${s.online ? 'ONLINE · tap to go offline' : 'GO ONLINE'}</button>`;
      h += `<div class="card"><div class="k">Rating</div><b style="color:#ffd75a">★ ${r.rating().toFixed(2)}</b> <span class="dim">· ${s.done} deliveries · ${r.money(s.earned)} earned</span></div>`;
      if (s.order) { const o = s.order; h += `<div class="card"><div class="k">${o.stage === 'pickup' ? 'PICK UP' : 'DROP OFF'}</div><b>${o.stage === 'pickup' ? o.rest.name : o.house.addr}</b><div class="dim">${r.money(o.base)} + ${r.money(o.tip)} tip (estimated) · ${o.miles.toFixed(1)} mi</div></div>`; }
      else if (s.online) h += `<div class="card dim">Waiting for orders… Stay near restaurants for more.</div>`;
      h += `<div class="dim" style="margin-top:10px">Ratings below 4.0 can get you deactivated. Cold food, late drops and spilled bags cost stars.</div>`;
      b.innerHTML = h; $('onl').onclick = () => { s.online = !s.online; s.nextOffer = 3; renderPhone(); };
    } else if (tab === 'notes') {
      const ns = Object.values(s.notes);
      let h = `<h3>Notes</h3><div class="dim">What you've noticed on drops.</div>`;
      if (!ns.length) h += `<div class="card dim">Nothing yet. Every drop-off tells you something about the house.</div>`;
      for (const n of ns) h += `<div class="card"><b>${n.addr}</b><div>${n.cam ? '📷 doorbell cam' : '— no camera'}${n.dog ? ' · 🐕 ' + n.dog : ''}${n.car ? ' · 🚗 ' + n.car : ''}</div><div class="dim">${n.seen.join('<br>')}</div></div>`;
      b.innerHTML = h;
    } else if (tab === 'bank') {
      let h = `<h3>Bank</h3><div class="big">${r.money(s.cash)}</div><h3>Coming up</h3>`;
      for (const bl of s.bills) { const left = bl.due - s.t; h += `<div class="line"><span>${bl.name}${bl.late ? ' <b class="neg">OVERDUE</b>' : ''}</span><span>${r.money(bl.amt)} · ${left > 86400 ? Math.floor(left / 86400) + 'd ' : ''}${Math.floor(left % 86400 / 3600)}h</span></div>`; }
      h += `<div class="line"><span>Food (daily)</span><span>$9.00</span></div><h3>Recent</h3>`;
      for (const [t, what, amt] of s.log.slice(0, 15)) h += `<div class="line"><span>${what}<br><span class="dim">${t}</span></span><span class="${amt < 0 ? 'neg' : 'pos'}">${r.money(amt)}</span></div>`;
      b.innerHTML = h;
    } else {
      const q = G.settings.q;
      b.innerHTML = `<h3>Settings</h3><div class="card"><div class="k">Graphics</div>${['Low', 'Medium', 'High'].map((n, i) => `<button class="toggle ${q === i ? '' : 'off'}" data-q="${i}" style="padding:8px;font-size:13px">${n}</button>`).join('')}</div>
      <div class="card"><div class="k">Sound</div><button class="toggle ${G.settings.vol ? '' : 'off'}" id="snd">${G.settings.vol ? 'On' : 'Off'}</button></div>
      <div class="card dim">Odometer ${(P.odo / 1609).toFixed(1)} mi · crashes ${P.crashes}</div>`;
      b.querySelectorAll('[data-q]').forEach(x => x.onclick = () => { G.settings.q = +x.dataset.q; G.R.setQuality(G.settings.q); G.saveSettings(); renderPhone(); });
      $('snd').onclick = () => { G.settings.vol = G.settings.vol ? 0 : .7; G.audio.setVol(G.settings.vol); G.saveSettings(); renderPhone(); };
    }
  }
  /* minimap: north up, 180 m across */
  let mapBase = null;
  function buildMap() {
    const C = G.city, cv = document.createElement('canvas'), S = 2, o = 20; cv.width = cv.height = (C.W + o * 2) * S;
    const g = cv.getContext('2d'), col = { H: '#22301f', S: '#3a2a1a', A: '#2a2440', B: '#262236', G: '#1a2a3a', P: '#1c3a1c', L: '#2c2620' };
    g.fillStyle = '#10140f'; g.fillRect(0, 0, cv.width, cv.height);
    for (const b of C.blocks) { g.fillStyle = col[b.t]; g.fillRect((b.x0 + o) * S, (b.z0 + o) * S, (b.x1 - b.x0) * S, (b.z1 - b.z0) * S); }
    g.fillStyle = '#5a5e66';
    for (let i = 0; i <= C.NB; i++) { g.fillRect((i * C.P - 6 + o) * S, (o - 6) * S, 12 * S, (C.W + 12) * S); g.fillRect((o - 6) * S, (i * C.P - 6 + o) * S, (C.W + 12) * S, 12 * S); }
    g.fillStyle = '#3e4148'; for (const b of C.blocks) if (b.t === 'H') g.fillRect((b.x0 + 3 + o) * S, ((b.z0 + b.z1) / 2 - 2.5 + o) * S, (b.x1 - b.x0 - 6) * S, 5 * S);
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
    for (const c of G.city.chargers) dot(c.x, c.z, '#3ab4ff', 6, false);
    const H = G.city.home; if (H) dot(H.x, H.z, '#3aff8a', 8, true);
    if (P.mode === 'walk') dot(G.player.SC.x, G.player.SC.z, '#f1c40f', 8, true);
    for (const c of G.traffic.cars) dot(c.x, c.z, '#ffffff88', 4, false);
    const tg = G.runnr.target(); if (tg) dot(tg.x, tg.z, tg.col[1] > .9 ? '#3aff8a' : '#ff9d2e', 10, true);
    g.save(); g.translate(W / 2, W / 2); g.rotate(heading - P.h + Math.PI); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -16); g.lineTo(11, 12); g.lineTo(0, 6); g.lineTo(-11, 12); g.closePath(); g.fill(); g.restore();
  }
  let lastPhone = 0, offerKey = null;
  function update(dt, cam) {
    poll();
    const s = G.runnr.st, r = G.runnr, P = G.player.S;
    $('clock').textContent = r.clock(); $('cash').textContent = r.money(s.cash); $('rate').textContent = '★ ' + r.rating().toFixed(2);
    $('mph').textContent = Math.round(G.player.mph());
    const bp = Math.round(P.batt * 100); $('batt').querySelector('i').style.width = bp + '%'; $('batt').querySelector('span').textContent = bp <= 0 ? 'DEAD · push it' : bp + '%';
    $('batt').className = bp < 15 ? 'low' : bp < 35 ? 'mid' : '';
    $('inj').classList.toggle('hide', P.inj < 8); $('inj').textContent = P.inj > 50 ? 'Badly hurt · slower' : 'Hurt · healing';
    $('hurtfx').style.opacity = P.fall > 0 ? .45 : Math.min(.5, P.inj / 120);
    // task bar and arrow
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
    // incoming order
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
    // action button: charge or sleep
    const ride = P.mode === 'ride', mo = (ride && Math.abs(P.v) < 1.6 && P.fall <= 0) || G.player.nearScooter();
    $('mount').classList.toggle('hide', !mo); if (mo) $('mount').textContent = ride ? 'HOP OFF' : 'HOP ON';
    $('gas').textContent = ride ? 'GAS' : 'WALK';
    const a = G.actionHere();
    $('act').classList.toggle('hide', !a); if (a) $('act').textContent = a.label;
    // speech bubbles follow the world
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i]; b.t -= dt; const p = G.R.project(cam, b.pos);
      if (b.t <= 0) { b.el.remove(); bubbles.splice(i, 1); continue; }
      if (!p || Math.hypot(b.pos[0] - P.x, b.pos[2] - P.z) > 45) { b.el.style.display = 'none'; continue; }
      b.el.style.display = ''; b.el.style.left = p[0] + 'px'; b.el.style.top = p[1] + 'px';
    }
    drawMap(cam.yaw + Math.PI);
    if (phoneOpen && (lastPhone += dt) > 1) { lastPhone = 0; if (tab !== 'settings') renderPhone(); }
  }
  return { initControls, toast, bubble, update, buildMap, togglePhone, renderPhone };
})();
