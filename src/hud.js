/* hud: controls (touch and keyboard), the trick pad, the map, meters, the combo counter, messages, the phone and its apps,
   the plug's trunk, and the WASTED and BUSTED screens. */
G.input = { gas: 0, brake: 0, steer: 0, mx: 0, my: 0, run: false, fire: false, act: false, mount: false, boost: false, jump: false, hopHeld: false, hopRel: false, grab: false, nofoot: false, man: false, nman: false, lean: 0 };
G.look = { dx: 0, dy: 0, active: false, t: 0 };
G.hud = (function () {
  const $ = id => document.getElementById(id), inp = G.input, keys = {}, esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let stickId = null, sx0 = 0, sy0 = 0, tab = 'home', phoneOpen = false, lookId = null, lookX = 0, lookY = 0, gasHeld = false, brakeHeld = false, fireHeld = false, boostHeld = false;
  const bubbles = [], seen = {};
  /* only touch the page when something changed */
  const txt = (id, v) => { if (seen[id] !== v) { seen[id] = v; $(id).textContent = v; } };
  const wide = (id, v) => { const k = id + 'w', q = Math.round(v); if (seen[k] !== q) { seen[k] = q; $(id).firstElementChild.style.width = q + '%'; } };
  const cls = (id, c, on) => { const k = id + '.' + c; on = !!on; if (seen[k] !== on) { seen[k] = on; $(id).classList.toggle(c, on); } };
  const icon = (id, name) => { const k = id + 'i'; if (seen[k] !== name) { seen[k] = name; $(id).querySelector('use').setAttribute('href', '#i-' + name); } };
  const label = (id, t) => { const k = id + 'l'; if (seen[k] !== t) { seen[k] = t; $(id).querySelector('em').textContent = t; } };

  /* ---------- controls ---------- */
  function initControls() {
    const stick = $('stick'), knob = $('knob'), ring = $('ring'), LIM = 42;
    const home = () => { for (const e of [knob, ring]) { e.style.left = e.style.top = e.style.bottom = ''; } stick.classList.remove('on'); };
    stick.addEventListener('pointerdown', e => { stickId = e.pointerId; sx0 = e.clientX; sy0 = e.clientY; stick.setPointerCapture(e.pointerId); stick.classList.add('on'); const r = stick.getBoundingClientRect(); for (const q of [knob, ring]) { q.style.left = (sx0 - r.left) + 'px'; q.style.top = (sy0 - r.top) + 'px'; q.style.bottom = 'auto'; } ring.style.margin = '-58px 0 0 -58px'; knob.style.margin = '-27px 0 0 -27px'; G.audio.start(); });
    stick.addEventListener('pointermove', e => {
      if (e.pointerId !== stickId) return; const dx = G.clamp((e.clientX - sx0) / 52, -1, 1), dy = G.clamp((e.clientY - sy0) / 52, -1, 1);
      inp.mx = dx; inp.my = -dy; inp.steer = Math.sign(dx) * Math.pow(Math.abs(dx), 1.3); const r = stick.getBoundingClientRect(); knob.style.left = (sx0 - r.left + dx * LIM) + 'px'; knob.style.top = (sy0 - r.top + dy * LIM) + 'px';
    });
    const end = e => { if (e.pointerId !== stickId) return; stickId = null; inp.steer = 0; inp.mx = 0; inp.my = 0; ring.style.margin = knob.style.margin = ''; home(); };
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    const look = $('look');
    look.addEventListener('pointerdown', e => { lookId = e.pointerId; lookX = e.clientX; lookY = e.clientY; look.setPointerCapture(e.pointerId); G.look.active = true; G.audio.start(); });
    look.addEventListener('pointermove', e => { if (e.pointerId !== lookId) return; G.look.dx += e.clientX - lookX; G.look.dy += e.clientY - lookY; lookX = e.clientX; lookY = e.clientY; });
    const lend = e => { if (e.pointerId !== lookId) return; lookId = null; G.look.active = false; G.look.t = 0; };
    look.addEventListener('pointerup', lend); look.addEventListener('pointercancel', lend);
    // trick pad: pull down to load, flick up to hop; in the air flick sideways for bars, down and to a side for whips
    const pad = $('pad'), pk = pad.querySelector('i'), T = G.tricks; let pid = null, px0 = 0, py0 = 0, last = '', pt = 0, pm = 0;
    const DIR = ['r', 'ur', 'u', 'ul', 'l', 'dl', 'd', 'dr'], rest = () => { pk.style.transform = ''; pad.classList.remove('on'); T.pad.on = false; T.pad.x = T.pad.y = 0; last = ''; };
    pad.addEventListener('pointerdown', e => { pid = e.pointerId; px0 = e.clientX; py0 = e.clientY; pad.setPointerCapture(pid); pad.classList.add('on'); T.pad.on = true; T.pad.x = T.pad.y = 0; T.pad.c = true; last = ''; pt = performance.now(); pm = 0; G.audio.start(); e.preventDefault(); });
    pad.addEventListener('pointermove', e => { if (e.pointerId !== pid) return; const R = 40; let x = (e.clientX - px0) / R, y = -(e.clientY - py0) / R; const m = Math.hypot(x, y); if (m > 1.25) { px0 += (x - x / m * 1.25) * R; py0 -= (y - y / m * 1.25) * R; x *= 1.25 / m; y *= 1.25 / m; }
      T.pad.x = G.clamp(x, -1, 1); T.pad.y = G.clamp(y, -1, 1); pk.style.transform = `translate(${T.pad.x * 34}px,${-T.pad.y * 34}px)`; pm = Math.max(pm, m); if (m < .42) { last = ''; T.pad.c = true; } else if (m > .72) { const d = DIR[(Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8]; if (d !== last && !(last && last !== 'd' && last !== 'u' && d.length > 1 && d.includes(last))) { last = d; T.flicks.push(d); } } });
    const pend = e => { if (e.pointerId === pid) { pid = null; if (e.type === 'pointerup' && performance.now() - pt < 220 && pm < .35 && !G.player.S.air) T.flicks.push('u'); rest(); T.pad.c = true; } }; pad.addEventListener('pointerup', pend); pad.addEventListener('pointercancel', pend);
    const hold = (id, on, off) => { const b = $(id); b.addEventListener('pointerdown', e => { on(); b.classList.add('on'); b.setPointerCapture(e.pointerId); G.audio.start(); e.preventDefault(); }); const up = () => { off(); b.classList.remove('on'); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); };
    hold('gas', () => gasHeld = true, () => gasHeld = false); hold('brake', () => brakeHeld = true, () => brakeHeld = false); hold('boost', () => boostHeld = true, () => boostHeld = false);
    $('jump').addEventListener('pointerdown', e => { inp.jump = true; G.audio.start(); e.preventDefault(); });
    hold('guard', () => { inp.guardTouch = true; }, () => { inp.guardTouch = false; }); hold('fire', () => { fireHeld = true; inp.tapFire = true; }, () => fireHeld = false);
    const wheel=$('moveWheel');
    $('moves').onclick=()=>{
      G.combat.st.pose=null;
      wheel.classList.toggle('hide');
    };
    wheel.onclick=e=>{
      const pose=e.target.closest('button')?.dataset.pose, st=G.combat.st;
      wheel.classList.add('hide');
      if(!pose)return;
      if(Math.abs(G.player.S.v)>.3||st.reload>0||st.swing>0){toast('Stand still to emote.','info');return;}
      st.pose=pose;st.poseEnd=st.now+6;st.aimT=0;
    };
    // Keep tracking under the firing thumb even with pointer capture.
    for(const id of ['fire','guard']){
      const el=$(id);let last;
      el.addEventListener('pointerdown',e=>{last=e;});
      el.addEventListener('pointermove',e=>{
        if(!last||!el.hasPointerCapture(e.pointerId)||!G.combat.armed())return;
        G.look.dx+=e.clientX-last.clientX;G.look.dy+=e.clientY-last.clientY;last=e;
      });
    }
    $('wpn').addEventListener('click', () => G.combat.cycle());
    $('act').addEventListener('pointerdown', e => { inp.act = true; inp.enterTap = true; e.preventDefault(); }); for (const k of ['pointerup', 'pointercancel']) $('act').addEventListener(k, () => { inp.act = false; });
    $('mount').addEventListener('pointerdown', e => { inp.mount = inp.mountTap = true; e.preventDefault(); }); for (const k of ['pointerup', 'pointercancel']) $('mount').addEventListener(k, () => { inp.mount = false; });
    $('phoneBtn').addEventListener('click', () => togglePhone()); $('phClose').addEventListener('click', () => togglePhone(false)); $('phBack').addEventListener('click', () => openApp('home')); $('shopClose').addEventListener('click', () => $('shop').classList.add('hide'));
    addEventListener('keydown', e => {
      const ride = G.player.S.mode === 'ride';
      if (e.code === 'Space' && $('title').classList.contains('hide') && !phoneOpen && !G.combat.st.outcome) { e.preventDefault(); if (!e.repeat && !ride) inp.jump = true; }
      if (G.living.paused) return; keys[e.code] = true; G.audio.start(); if (e.repeat) return;
      if (ride && G.player.S.air) { const F = { KeyJ: 'l', KeyL: 'r', KeyX: 'r', KeyU: 'dl', KeyO: 'dr' }[e.code]; if (F) G.tricks.flicks.push(F); }
      if (e.code === 'KeyP') togglePhone(); if (e.code === 'KeyE') { inp.act = true; inp.enterTap = true; } if (e.code === 'KeyF') inp.mount = inp.mountTap = true;
      if(e.code==='KeyB'&&!ride&&!phoneOpen)$('moves').click();
      if(e.code==='Escape')wheel.classList.add('hide');
      if (e.code === 'KeyQ') G.combat.cycle(); if (e.code === 'KeyR') G.combat.startReload(); if (e.code === 'Enter' && G.runnr.st.offer) G.runnr.accept();
    });
    addEventListener('keyup', e => { if (e.code === 'Space' && keys.Space && G.player.S.mode === 'ride') inp.hopRel = true; keys[e.code] = false; if (e.code === 'KeyE') inp.act = false; if (e.code === 'KeyF') inp.mount = false; });
    addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
    document.addEventListener('gesturestart', e => e.preventDefault()); addEventListener('contextmenu', e => e.preventDefault());
  }
  /* turn buttons and keys into inputs */
  function poll() {
    const k = keys, P = G.player.S, walk = P.mode === 'walk', air = !walk && P.air, sh = !!k.ShiftLeft || !!k.ShiftRight;
    const kU = k.KeyW || k.ArrowUp, kD = k.KeyS || k.ArrowDown, kL = k.KeyA || k.ArrowLeft, kR = k.KeyD || k.ArrowRight; if (inp.auto && !Object.values(k).some(Boolean) && stickId === null && !gasHeld && !brakeHeld && !boostHeld && !fireHeld) return;
    inp.guard = walk && (!!k.KeyK || !!inp.guardTouch);
    if (walk) {
      if (stickId === null) { inp.mx = (kR ? 1 : 0) - (kL ? 1 : 0); inp.my = (kU ? 1 : 0) - (kD ? 1 : 0); }
      inp.run = gasHeld || sh; inp.gas = 0; inp.brake = 0; inp.boost = false; inp.fire = fireHeld || !!k.KeyJ; inp.hopHeld = inp.grab = inp.nofoot = inp.man = inp.nman = false; inp.lean = 0;
    } else {
      const K = !!k.KeyK || !!k.KeyC, I = !!k.KeyI, on = P.man || K || I;   // on one wheel, W and S balance instead of driving
      inp.gas = gasHeld || (kU && !air && !on) ? 1 : 0; inp.brake = brakeHeld || (kD && !air && !on) ? 1 : 0; inp.run = false; inp.fire = false; inp.boost = boostHeld || sh;
      inp.hopHeld = !!k.Space; inp.grab = air && K; inp.nofoot = air && I; inp.man = !air && K; inp.nman = !air && I; inp.lean = on ? (kD ? 1 : 0) - (kU ? 1 : 0) : 0;
      if (stickId === null) { inp.steer = (kR ? 1 : 0) - (kL ? 1 : 0); inp.my = air ? (kU ? 1 : 0) - (kD ? 1 : 0) : 0; inp.mx = inp.steer; }
    }
  }

  /* ---------- messages ---------- */
  function toast(msg, kind = 'info') { const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = msg; const box = $('toasts'); box.appendChild(el); while (box.children.length > 3) box.firstChild.remove(); setTimeout(() => el.remove(), kind === 'scout' ? 5200 : 3400); }
  function bubble(pos, text, dur) { const el = document.createElement('div'); el.className = 'bub'; el.textContent = text; $('bubbles').appendChild(el); bubbles.push({ pos, el, t: dur }); }
  /* big moment across the middle of the screen */
  function banner(title, sub = '', hot = false) { const b = $('banner'); b.innerHTML = `<div class="${hot ? 'hot' : ''}"><b>${esc(title)}</b><span>${esc(sub)}</span></div>`; clearTimeout(banner.t); banner.t = setTimeout(() => { b.innerHTML = ''; }, 3500); }
  function tune(a, b) { $('tune').innerHTML = `${esc(a)}<small>${esc(b)}</small>`; $('tune').classList.add('on'); clearTimeout(tune.t); tune.t = setTimeout(() => $('tune').classList.remove('on'), 4200); }
  /* tricks on screen: what you just did, the running combo, the total when it lands, levels gained */
  let comboT = 0;
  function trick() { comboT = 0; }
  function combo(total, m, tag) { const el = $('combo'); el.classList.remove('hide', 'done', 'bail'); void el.offsetWidth; el.classList.add(total < 0 ? 'bail' : 'done'); $('cpts').innerHTML = total < 0 ? 'BAIL' : '+' + total.toLocaleString('en-US') + (tag ? `<b>${tag}</b>` : ''); $('ctime').style.visibility = 'hidden'; comboT = total < 0 ? 1.1 : 1.9; }
  function level(name, l, what) { const el = $('lvl'); el.querySelector('b').textContent = name + ' ' + l; el.querySelector('span').textContent = what; el.classList.add('on'); clearTimeout(level.t); level.t = setTimeout(() => el.classList.remove('on'), 2400); }
  function drawTricks(dt, P) {
    const T = G.tricks, c = T.combo, ride = P.mode === 'ride', el = $('combo');
    if (c.on && c.pts > 0) { el.classList.remove('hide', 'done', 'bail'); const n = c.list.slice(-5).map(x => x.name).join(' + '), v = Math.round(c.pts).toLocaleString('en-US') + `<b>×${T.mult()}</b>`; if (seen.cn !== n) { seen.cn = n; $('cnames').textContent = n; } if (seen.cp !== v || comboT !== .01) { seen.cp = v; $('cpts').innerHTML = v; } $('ctime').style.visibility = ''; $('ctime').firstChild.style.width = G.clamp(c.t / 1.25, 0, 1) * 100 + '%'; comboT = .01; }
    else if (comboT > 0 && (comboT -= dt) <= 0) { el.classList.add('hide'); $('cnames').textContent = ''; seen.cn = ''; }
    const b = T.bal, be = $('bal'); cls('bal', 'hide', !b); if (b) { const v = b.kind !== 'grind'; cls('bal', 'v', v); const q = G.clamp(b.v, -1, 1) * 48; be.firstChild.style.transform = v ? `translateY(${q * 1.3}px)` : `translateX(${q * 1.5}px)`; }
    cls('pad', 'hide', !ride); if (!ride) return; const air = P.air, pad = $('pad'), l = T.loaded.toFixed(2); cls('pad', 'air', air); if (seen.pl !== l) { seen.pl = l; pad.style.setProperty('--l', l); }
    if (seen.pa !== air) { seen.pa = air; const t = air ? ['SUPERMAN', 'GRAB', 'BARS', 'BARS', 'WHIP', 'WHIP'] : ['HOP', 'MANUAL', '', '', '', '']; ['u', 'd', 'l', 'r', 'dl', 'dr'].forEach((k, i) => pad.querySelector('.' + k).textContent = t[i]); }
  }

  /* ---------- the phone ---------- */
  const APPS = [['runnr', 'Runnr', '#ff8a3c,#e8364f', 'R'], ['maps', 'Map', '#3ddc84,#128a5a', '<svg viewBox="0 0 24 24"><path d="M12 21s7-6.6 7-11.5A7 7 0 0 0 5 9.5C5 14.4 12 21 12 21zM12 7.2a2.4 2.4 0 1 0 .01 0"/></svg>'], ['jobs', 'Street', '#3a3f55,#14161f', '<svg viewBox="0 0 24 24"><path d="M4 8h16v11H4zM9 8V5h6v3M4 13h16"/></svg>'], ['notes', 'Notes', '#ffe08a,#f0b429', '<svg viewBox="0 0 24 24" style="color:#3a2a08"><path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h4"/></svg>'],
    ['bank', 'Bank', '#2a8a5a,#0f4030', '$'], ['gear', 'My stuff', '#6ab8ff,#2a56c8', '<svg viewBox="0 0 24 24"><path d="M7 8a5 5 0 0 1 10 0v12H7zM7 13h10M10 13v3h4v-3"/></svg>'], ['tricks', 'Tricks', '#cbff52,#4f9a1c', '<svg viewBox="0 0 24 24" style="color:#12200a"><path d="M4 16.500h9.500l4-10.500h3M6.500 19.500a1.500 1.500 0 1 0 .01 0M17.500 19.500a1.500 1.500 0 1 0 .01 0M5 5.500l2.500 2.500L11 4"/></svg>'], ['camera', 'Camera', '#dfe5ee,#8f9bae', '<svg viewBox="0 0 24 24" style="color:#1a2130"><path d="M3 8h4l2-3h6l2 3h4v11H3zM12 10a3.5 3.5 0 1 0 .01 0"/></svg>'], ['settings', 'Settings', '#8a93a5,#454d5c', '<svg viewBox="0 0 24 24"><path d="M4 7h9M17 7h3M15 5v4M4 12h3M11 12h9M9 10v4M4 17h11M19 17h1M17 15v4"/></svg>']];
  function togglePhone(v) {
    if (v !== false && (G.player.S.mode === 'ride' || G.places.room || (G.lick && G.lick.active))) { toast(G.places.room ? 'Exit first.' : G.player.S.mode === 'ride' ? 'Hop off to open your phone.' : 'Not now.', 'info'); return; }
    phoneOpen = v == null ? !phoneOpen : v; $('phone').classList.toggle('hide', !phoneOpen); if (phoneOpen) openApp(G.runnr.st.offer ? 'runnr' : 'home');
  }
  function openApp(t) { tab = t; $('phBody').scrollTop = 0; renderPhone(); }
  function renderPhone() {
    const s = G.runnr.st, r = G.runnr, P = G.player.S, b = $('phBody'), box = $('phone');
    b.onclick = null; $('phTime').textContent = r.clock(); box.classList.toggle('atlasOpen', tab === 'maps'); box.classList.toggle('home', tab === 'home'); $('phName').textContent = tab === 'home' ? '' : (APPS.find(a => a[0] === tab) || ['', ''])[1];
    if (tab === 'home') {
      const badge = { runnr: s.offer ? 1 : 0, notes: Object.keys(s.notes).length, bank: s.bills.filter(q => q.due - s.t < 86400).length };
      b.innerHTML = '<div class="apps">' + APPS.filter(a => a[0] !== 'gear' || G.life).map(([id, n, c, g]) => `<button data-app="${id}"><i style="background:linear-gradient(160deg,${c})">${g}${badge[id] ? `<u${id === 'notes' ? ' style="background:#3a4254"' : ''}>${badge[id]}</u>` : ''}</i>${n}</button>`).join('') + '</div>';
      b.querySelectorAll('[data-app]').forEach(x => x.onclick = () => { if (x.dataset.app === 'camera') { togglePhone(false); photo(true); } else openApp(x.dataset.app); }); return;
    }
    if (tab === 'maps') { G.places.maps(b, mapBase); return; }
    if (tab === 'runnr') {
      let h = `<h3>Runnr <span class="dim">courier</span></h3>`;
      if (s.deactivated > 0) h += `<div class="card"><b class="neg">Account deactivated</b><div class="dim">Your rating fell below 4.0. Appeal decision in ${Math.max(1, Math.ceil((s.deactivated - s.t) / 86400))} day(s).</div></div>`;
      else h += `<button class="toggle ${s.online ? '' : 'off'}" id="onl">${s.online ? 'ONLINE · tap to stop' : 'GO ONLINE'}</button>`;
      h += `<div class="card"><div class="k">Rating</div><b style="color:#ffd35a;font-size:20px">★ ${r.rating().toFixed(2)}</b> <span class="dim">${s.done} deliveries · ${r.money(s.earned)} earned</span></div>`;
      if (s.order) { const o = s.order; h += `<div class="card"><div class="k">${o.stage === 'pickup' ? 'Pick up' : 'Drop off'}</div><b>${o.stage === 'pickup' ? o.rest.name : o.house.addr}</b><div class="dim">${r.money(o.base)} + ${r.money(o.tip)} tip (estimated) · ${o.miles.toFixed(1)} mi</div></div>`; }
      else if (s.online) h += `<div class="card dim">Waiting for orders. Stay near restaurants for more.</div>`;
      h += `<p class="dim">Below 4.0 you get deactivated. Cold food, late drops, spilled bags and customers who recognize you from the news cost stars.</p>`; b.innerHTML = h;
      if ($('onl')) $('onl').onclick = () => { if (G.shift.target() || G.living.state.favor || (G.race && G.race.busy)) { toast('Finish or cancel your job first.', 'info'); return; } s.online = !s.online; s.nextOffer = 3; renderPhone(); };
    } else if (tab === 'jobs') { G.shift.phone(b); }
    else if (tab === 'notes') {
      const ns = Object.entries(s.notes); let h = `<h3>Houses you've seen</h3><div class="dim">Every drop tells you something about the house and who lives there.</div>`;
      if (!ns.length) h += `<div class="card dim">Nothing yet. Make some deliveries.</div>`;
      for (const [id, n] of ns) { const extra = G.lick ? G.lick.note(+id) : ''; h += `<div class="card"><b>${esc(n.addr)}</b><div>${n.cam ? 'Doorbell camera' : 'No camera'}${n.dog ? ' · ' + n.dog : ''}${n.car ? ' · ' + n.car : ''}</div><div class="dim">${n.seen.join('<br>')}</div>${extra}</div>`; }
      b.innerHTML = h; if (G.lick) G.lick.bind(b);
    } else if (tab === 'bank') {
      let h = `<div class="big">${r.money(s.cash)}</div><h3>Coming up</h3>`;
      for (const bl of s.bills) { const left = bl.due - s.t; h += `<div class="line"><span>${bl.name}${bl.late ? ' <b class="neg">OVERDUE</b>' : ''}</span><span>${r.money(bl.amt)} · ${left > 86400 ? Math.floor(left / 86400) + 'd ' : ''}${Math.max(0, Math.floor(left % 86400 / 3600))}h</span></div>`; }
      h += `<div class="line"><span>Food (daily)</span><span>$9.00</span></div><h3>Recent</h3>`; for (const [t, what, amt] of s.log.slice(0, 18)) h += `<div class="line"><span>${esc(what)}<br><span class="dim">${t}</span></span><span class="${amt < 0 ? 'neg' : 'pos'}">${r.money(amt)}</span></div>`; b.innerHTML = h;
    }
    else if (tab === 'gear') { G.life.phone(b); }
    else if (tab === 'tricks') tricksApp(b);
    else {
      const S = G.settings, seg = (key, list, cur) => `<div class="seg">${list.map(([v, n]) => `<button data-set="${key}:${v}" class="${String(cur) === String(v) ? 'on' : ''}">${n}</button>`).join('')}</div>`;
      b.innerHTML = `<div class="card"><div class="k">Graphics</div>${seg('gfx', [[0, 'Low'], [1, 'Medium'], [2, 'High']], S.gfx)}<div class="dim" style="margin-top:6px">Try Low if the game feels slow or your phone runs hot.</div></div>
      <div class="card"><div class="k">Weather</div>${seg('weather', [['auto', 'auto'], ['clear', 'clear'], ['rain', 'rain']], S.weather || 'auto')}</div>
      <div class="card"><div class="k">Sounds</div>${seg('vol', [[0, 'Off'], [.4, 'Low'], [.8, 'Loud']], S.vol > .6 ? .8 : S.vol > 0 ? .4 : 0)}</div>
      <div class="card"><div class="k">Speed readout</div>${seg('fps', [[0, 'Off'], [1, 'Show frames per second']], S.fps || 0)}</div>
      <div class="card"><b>${G.slot ? 'Career · Slot ' + G.slot : 'Test Mode · Unsaved'}</b><button class="toggle" id="exitGame">${G.slot ? 'Save & return to title' : 'Exit Test Mode'}</button></div>
      <div class="card dim">Rode ${(P.odo / 1609).toFixed(1)} mi · crashed ${P.crashes} times · best combo ${G.tricks.st.best.toLocaleString('en-US')} · longest jump ${P.best.jump.toFixed(1)} m</div>`;
      b.querySelectorAll('[data-set]').forEach(x => x.onclick = () => { const [k, v] = x.dataset.set.split(':'); S[k] = k === 'weather' ? v : +v; if (k === 'gfx') { S.own = true; G.R.setQuality(S.gfx); } if (k === 'vol') G.audio.setVol(S.vol); G.saveSettings(); renderPhone(); });
      $('exitGame').onclick = () => { if (!G.slot || G.save()) location.reload(); else toast('Save failed. This browser may be blocking storage.', 'bad'); };
    }
  }
  /* score, skills and how to do everything */
  function tricksApp(b) {
    const T = G.tricks, st = T.st, nx = T.nextRank(), n = v => Math.round(v).toLocaleString('en-US'), touch = matchMedia('(pointer:coarse)').matches; let h = `<div class="big">${n(st.score)}</div><b>${T.rank()}</b> <span class="dim">${nx ? '· ' + n(nx[0] - st.score) + ' more to ' + nx[1] : '· top rank'}</span>`;
    if (st.best > 0) h += `<div class="card"><div class="k">Best combo</div><b>${n(st.best)}</b><div class="dim">${esc(st.bestName)}</div></div>`;
    if (st.followers > 0) h += `<div class="line"><span>Followers</span><span>${n(st.followers)}</span></div>`;
    h += `<h3>Skills</h3>`; for (const k in T.SK) { const l = T.lv(k); h += `<div class="sk"><div><span>${T.SK[k][0]}</span><span>${l.l === 10 ? 'Max' : 'Level ' + l.l}</span></div><p>${T.SK[k][1]}</p><u><i style="width:${l.l === 10 ? 100 : l.x / l.n * 100}%"></i></u></div>`; }
    const M = touch ? [['Hop', 'tap the pad or flick up. Pull down first to load it, then flick up for height'], ['180, 360…', 'in the air, left thumb left or right'], ['Flips', 'big air only, left thumb up or down'], ['Barspin', 'in the air, flick the pad left or right'], ['Tailwhip', 'in the air, flick down and to a side'], ['Deck grab', 'in the air, hold down'], ['Superman', 'in the air, hold up, let go before you land'], ['Manual', 'hold down while rolling, slide your thumb to balance'], ['Grind', 'hop onto a rail, ledge, bench or curb, lined up with it. Balance with your left thumb'], ['Drift', 'hold BRAKE and steer hard at speed. Let go to shoot out']]
      : [['Hop', 'Space. Hold it longer to go higher'], ['180, 360…', 'in the air, A or D'], ['Flips', 'big air only, W or S'], ['Barspin', 'in the air, J or L'], ['Tailwhip', 'in the air, U or O'], ['Deck grab', 'in the air, hold K'], ['Superman', 'in the air, hold I, let go before you land'], ['Manual', 'hold K while rolling, balance with W and S'], ['Nose manual', 'hold I while rolling'], ['Grind', 'hop onto a rail, ledge, bench or curb, lined up with it. Balance with A and D'], ['Drift', 'hold S and steer hard at speed. Let go to shoot out']];
    h += `<h3>How to</h3>`; for (const [a, t] of M) h += `<div class="line" style="display:block"><b>${a}</b> <span class="dim">${t}</span></div>`; const sp = Object.entries(st.spots); if (sp.length) { h += `<h3>Spot records</h3>`; for (const [a, v] of sp) h += `<div class="line"><span>${esc(a)}</span><span>${n(v)}</span></div>`; }
    b.innerHTML = h + `<p class="dim">Link tricks before the bar runs out. Different tricks raise the multiplier. Landing a combo fills your Juice, which is what BOOST burns. A crash loses the combo.</p>`;
  }
  /* camera app: everything off the screen, drag to walk around the shot, tap to leave */
  function photo(on) { G.photo = on ? { t: 0 } : null; $('hud').classList.toggle('hide', on); if (!on) return; const c = $('cv'); let px = 0, py = 0, moved = 0; const down = e => { px = e.clientX; py = e.clientY; moved = 0; }, move = e => { if (!e.buttons && e.pointerType === 'mouse') return; const dx = e.clientX - px, dy = e.clientY - py; moved += Math.abs(dx) + Math.abs(dy); G.look.dx += dx; G.look.dy += dy; px = e.clientX; py = e.clientY; }, up = () => { if (moved < 6 && G.photo && G.photo.t > .4) { for (const [k, f] of L) c.removeEventListener(k, f); photo(false); } }, L = [['pointerdown', down], ['pointermove', move], ['pointerup', up]]; for (const [k, f] of L) c.addEventListener(k, f); }

  /* the plug's trunk */
  function openShop() {
    const C = G.combat, W = C.W, inv = C.inv, s = G.runnr.st, body = $('shopBody');
    const render = (msg) => {
      let h = `<div class="dim" style="margin:6px 0">${msg || 'One long gun at a time. That\'s all the bag holds.'} · You have ${G.runnr.money(s.cash)}</div>`;
      for (const k of C.ORDER.slice(1)) {
        const w = W[k], own = inv.owned[k];
        h += `<div class="item"><div><b>${w.name}</b><div class="dim">${w.melee ? 'Close range' : (w.pellets > 1 ? 'Spread, close range' : w.rate > 6 ? 'Full auto' : 'Semi-auto') + ' · ' + w.mag + '-round mag'}</div></div><button data-b="${k}" ${own ? 'disabled' : ''}>${own ? 'Owned' : '$' + w.price}</button></div>`;
        if (w.mag) h += `<div class="item"><div><b>${w.name} ammo</b><div class="dim">${w.ammoPack} rounds · you carry ${inv.ammo[k] + inv.mag[k]}</div></div><button data-b="ammo:${k}" ${own ? '' : 'disabled'}>$${w.ammoPrice}</button></div>`;
      }
      body.innerHTML = h; body.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { render(C.buy(b.dataset.b)); });
    };
    render(); $('shop').classList.remove('hide');
  }
/* the big word when you go down or get caught. null takes it away */
  function outcome(kind, line) {
    comboT = 0; $('combo').classList.add('hide'); const el = $('outcome'); $('hud').classList.toggle('out', !!kind); if (!kind) { el.className = 'hide'; return; }
    if (phoneOpen) togglePhone(false); el.className = kind; $('ocTitle').textContent = kind === 'busted' ? 'BUSTED' : 'WASTED'; $('ocLines').textContent = line; $('ocTitle').style.animation = 'none'; void el.offsetWidth; $('ocTitle').style.animation = '';
  }

  /* ---------- maps ---------- */
  let mapBase = null;
  const TINT = { H: '#1c2620', h: '#1c2620', S: '#262430', C: '#2a2430', A: '#222638', B: '#20242f', J: '#2c2228', G: '#1e2836', P: '#1f3a26', L: '#28261f', X: '#1a2440', M: '#331f28', T: '#33203a', R: '#26282c', W: '#24262b', K: '#28261f', F: '#33281a' };
  function buildMap() {
    const C = G.city, o = 24, S = 2, W = C.WX + o * 2, H = C.WZ + o * 2, make = () => { const c = document.createElement('canvas'); c.width = W * S; c.height = H * S; return c; }, cv = make(), g = cv.getContext('2d'), R = (x0, z0, x1, z1) => g.fillRect((x0 + o) * S, (z0 + o) * S, (x1 - x0) * S, (z1 - z0) * S);
    g.fillStyle = '#12161d'; g.fillRect(0, 0, cv.width, cv.height); for (const b of C.blocks) { g.fillStyle = '#39414f'; R(b.x0 - .8, b.z0 - .8, b.x1 + .8, b.z1 + .8); g.fillStyle = TINT[b.t] || '#222'; R(b.x0, b.z0, b.x1, b.z1); }
    g.fillStyle = '#7d8796'; for (let i = 0; i < C.xs.length; i++) R(C.xs[i] - C.XW[i], -8, C.xs[i] + C.XW[i], C.WZ + 8); for (let j = 0; j < C.zs.length; j++) R(-8, C.zs[j] - C.ZW[j], C.WX + 8, C.zs[j] + C.ZW[j]);
    g.fillStyle = '#a9b3c2'; for (let i = 0; i < C.xs.length; i++) if (C.XW[i] > 7) R(C.xs[i] - .8, -8, C.xs[i] + .8, C.WZ + 8); for (let j = 0; j < C.zs.length; j++) if (C.ZW[j] > 7) R(-8, C.zs[j] - .8, C.WX + 8, C.zs[j] + .8);
    g.fillStyle = '#4b5462'; for (const b of C.blocks) if (b.t === 'H' || b.t === 'h') R(b.x0 + 3, (b.z0 + b.z1) / 2 - 2.5, b.x1 - 3, (b.z0 + b.z1) / 2 + 2.5);
    for (const b of C.query(C.WX / 2, C.WZ / 2, Math.max(C.WX, C.WZ))) if (b.h > 2.6 && (b.k === 'building' || b.k === 'house' || b.k === 'container')) { g.fillStyle = b.k === 'house' ? '#56605a' : '#5a6476'; R(b.x0, b.z0, b.x1, b.z1); g.fillStyle = '#ffffff14'; R(b.x0, b.z0, b.x1, b.z0 + 1); }
    for (const q of C.places.skate) { const r = q.r || 12, w = Math.min(15, r * .9), d = Math.min(11, r * .7); g.fillStyle = '#6a7076'; R(q.x - w, q.z - d, q.x + w, q.z + d); }
    // the big map gets names on it
    const big = make(), q = big.getContext('2d'); q.drawImage(cv, 0, 0); q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineJoin = 'round'; const name = (t, x, z, size, col, a = 0) => { q.save(); q.translate((x + o) * S, (z + o) * S); q.rotate(a); q.font = `800 ${size}px "Avenir Next Condensed","Arial Narrow",Arial,sans-serif`; q.lineWidth = size * .28; q.strokeStyle = '#10141c'; q.strokeText(t, 0, 0); q.fillStyle = col; q.fillText(t, 0, 0); q.restore(); };
    (C.NSN || []).forEach((n, i) => { name(n, C.xs[i], C.WZ * (i % 2 ? .335 : .785), 31, '#ffffff', -Math.PI / 2); }); (C.EWN || []).forEach((n, j) => { name(n, C.WX * (j % 2 ? .19 : .69), C.zs[j], 31, '#ffffff'); });
    const lab = (p, t, c) => p && name(t, G.clamp(p.x, 62, C.WX - 62), p.z - 12, 40, c); lab(C.places.campus,'COLLEGE','#ffc44b'); lab(C.places.police, 'POLICE', '#8ab0ff'); lab(C.places.hospital, 'HOSPITAL', '#ff8a8a'); for (const q of C.places.skate) lab(q, q.name.toUpperCase(), '#ffd98a');
    mapBase = { cv: big, mini: cv, S, o };
  }
  /* small upright signs on the map */
  function blip(g, x, y, kind, col, r) {
    g.beginPath(); g.arc(x, y, r + 2.5, 0, 7); g.fillStyle = '#0a0d14'; g.fill(); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = col; g.fill(); g.fillStyle = '#0c1018';
    if (kind === 'home') { g.beginPath(); g.moveTo(x, y - r * .62); g.lineTo(x + r * .62, y - r * .02); g.lineTo(x + r * .42, y - r * .02); g.lineTo(x + r * .42, y + r * .5); g.lineTo(x - r * .42, y + r * .5); g.lineTo(x - r * .42, y - r * .02); g.lineTo(x - r * .62, y - r * .02); g.fill(); }
    else if (kind === 'bolt') { g.beginPath(); g.moveTo(x + r * .15, y - r * .7); g.lineTo(x - r * .45, y + r * .12); g.lineTo(x - r * .02, y + r * .12); g.lineTo(x - r * .15, y + r * .7); g.lineTo(x + r * .45, y - r * .15); g.lineTo(x + r * .02, y - r * .15); g.fill(); }
    else if (kind === 'plus') { g.fillRect(x - r * .18, y - r * .58, r * .36, r * 1.16); g.fillRect(x - r * .58, y - r * .18, r * 1.16, r * .36); }
    else if (kind === 'trick') { g.beginPath(); g.moveTo(x, y - r * .62); g.lineTo(x + r * .62, y); g.lineTo(x, y + r * .62); g.lineTo(x - r * .62, y); g.fill(); }
    else if (kind) { g.font = `900 ${Math.round(r * 1.35)}px Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(kind, x, y + r * .06); }
  }
  let zoom = 150, mapT = 0;
  function drawMap(heading, dt) {
    if ((mapT += dt) < 1 / 32) return; mapT = 0; const m = $('map'), g = m.getContext('2d'), P = G.player.S, W = m.width, H = m.height, mb = mapBase, cx = W / 2, cy = H * .62; zoom += ((P.mode === 'walk' ? 110 : 135 + Math.min(1, Math.abs(P.v) / 15) * 75) - zoom) * .05; const k = W / zoom;
    g.save(); g.fillStyle = '#12161d'; g.fillRect(0, 0, W, H); g.translate(cx, cy); g.rotate(heading); g.scale(k / mb.S, k / mb.S); g.drawImage(mb.mini, -(P.x + mb.o) * mb.S, -(P.z + mb.o) * mb.S); G.places.trace(g, P.x, P.z, mb.S, 8); g.restore();
    const c0 = Math.cos(heading), s0 = Math.sin(heading), pt = (x, z) => { const dx = (x - P.x) * k, dz = (z - P.z) * k; return [cx + dx * c0 - dz * s0, cy + dx * s0 + dz * c0]; };
    const put = (x, z, kind, col, r, edge) => { let [mx, my] = pt(x, z); const pad = r + 5; if (mx < pad || mx > W - pad || my < pad || my > H - pad) { if (!edge) return; const dx = mx - cx, dy = my - cy, q = Math.min(dx > 0 ? (W - pad - cx) / dx : dx < 0 ? (pad - cx) / dx : 1e9, dy > 0 ? (H - pad - cy) / dy : dy < 0 ? (pad - cy) / dy : 1e9); mx = cx + dx * q; my = cy + dy * q; } blip(g, mx, my, kind, col, r); };
    const dot = (x, z, col, r) => { const [mx, my] = pt(x, z); if (mx < 0 || mx > W || my < 0 || my > H) return; g.beginPath(); g.arc(mx, my, r, 0, 7); g.fillStyle = col; g.fill(); };
    const L = G.city.places, blink = (G.clockMs / 250 | 0) % 2; for (const c of G.traffic.cars) if (!c.lights) dot(c.x, c.z, c.police ? '#7da2ff' : '#ffffff66', c.police ? 6 : 4.5);
    put(L.campus.x,L.campus.z,'U','#ffc44b',12);
    if (P.batt < .5 || P.mode === 'walk') for (const c of G.city.chargers) put(c.x, c.z, 'bolt', '#58c8ff', 10); put(L.police && L.police.x, L.police && L.police.z, 'P', '#8ab0ff', 11); if (L.hospital) put(L.hospital.x, L.hospital.z, 'plus', '#ff8a8a', 11, P.inj > 60); if (L.plug) put(L.plug.x, L.plug.z, '?', '#d8a0ff', 11); for (const q of L.skate) put(q.x, q.z, 'trick', '#ffb04a', 10);
    if (G.race) for (const q of G.race.blips()) put(q.x, q.z, q.kind, q.col, q.r || 11, q.edge); const Hm = G.city.home; if (Hm) put(Hm.x, Hm.z, 'home', '#7dffa8', 12, true);
    for (const c of G.traffic.cars) if (c.lights) put(c.x, c.z, '', blink ? '#ff3a3a' : '#3a7dff', 9, true); for (const f of G.combat.fighters) if (!f.out && !f.gone && (f.state === 'hostile' || f.kind === 'cop')) dot(f.x, f.z, f.swat?'#ef94ff':f.kind === 'cop' ? '#3a7dff' : '#ff3a3a', f.swat?10:7);
    if (P.mode === 'walk' && !G.player.SC.gone) put(G.player.SC.x, G.player.SC.z, 'S', '#ffd24a', 12, true); const tg = G.runnr.target(); if (tg) put(tg.x, tg.z, '', tg.col[1] > .9 ? '#5dff8a' : '#ff8a3c', 11 + Math.sin(G.clockMs / 160) * 2, true);
    g.save(); g.translate(cx, cy); g.rotate(heading - P.h + Math.PI); g.beginPath(); g.moveTo(0, -17); g.lineTo(12, 13); g.lineTo(0, 7); g.lineTo(-12, 13); g.closePath(); g.lineWidth = 5; g.strokeStyle = '#0a0d14'; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.restore();
  }

  /* ---------- every frame ---------- */
  let lastPhone = 0, offerKey = null, lastCash = null, road = '', roadT = 0, hint = false, fpsN = 0, fpsT = 0;
  const ZONE = (x, z) => { const C = G.city, b = C.blocks.find(q => x > q.x0 - 12 && x < q.x1 + 12 && z > q.z0 - 12 && z < q.z1 + 12), n = b && { U:'East Bay College', J: 'The Projects', M: 'Hospital Row', X: 'Precinct 9', W: 'The Yards', K: 'The Yards', T: 'Motel Strip', F: 'Krown Corner' }[b.t]; return n || (z < C.zs[4] ? 'Northside' : 'Southside'); };
  function update(dt, cam) {
    poll(); if (G.photo) { G.photo.t += dt; return; } cls('hud', 'ride', G.player.S.mode === 'ride'); if (phoneOpen && (G.player.S.mode === 'ride' || G.places.room)) togglePhone(false); G.places.refresh();
    const s = G.runnr.st, r = G.runnr, P = G.player.S, CB = G.combat, walk = P.mode === 'walk', air = !walk && P.air;
    if (!hint && innerHeight > innerWidth) { hint = true; toast('Turn your phone sideways for a wider view.', 'info'); }
    txt('clock', (G.slot ? '' : 'TEST · ') + r.clock()); if (lastCash !== null && Math.abs(s.cash - lastCash) > .5) { const up = s.cash > lastCash; $('cash').className = ''; void $('cash').offsetWidth; $('cash').className = up ? 'up' : 'down'; setTimeout(() => { $('cash').className = ''; }, 700); } lastCash = s.cash; txt('cash', r.money(s.cash)); txt('rate', '★ ' + r.rating().toFixed(2));
    cls('speedo', 'hide', walk && !P.charging); txt('mph', Math.round(G.player.mph())); cls('speedo', 'boost', P.boosting); const bp = Math.round(P.batt * 100); if (seen.bp !== bp) { seen.bp = bp; $('batt').querySelector('i').style.width = bp + '%'; $('batt').querySelector('span').textContent = bp <= 0 ? 'DEAD · push it' : bp + '%'; $('batt').className = bp < 15 ? 'low' : bp < 35 ? 'mid' : ''; }
    wide('hp', Math.max(0, 100 - P.inj)); cls('hp', 'low', P.inj > 65); wide('armor', CB.st.armor); wide('juice', P.juice * 100); cls('inj', 'hide', P.inj < 8); txt('inj', P.inj > 50 ? 'Badly hurt · slower' : 'Hurt · healing');
    const hf = P.fall > 0 ? .25 : Math.min(.6, CB.st.hurtFlash), hq = Math.round(hf * 20) / 20; if (seen.hf !== hq) { seen.hf = hq; $('hurtfx').style.opacity = hq; } cls('ret', 'hit', CB.st.hitUntil > CB.st.now);
    const heat=CB.st.heat,hot=heat<=0&&!CB.st.wanted?0:Math.max(1,Math.ceil(heat/20));
    cls('heat','hide',!hot);cls('heat','wanted',CB.st.wanted);cls('heat','high',hot>=4);
    if(seen.hot!==hot){seen.hot=hot;[...$('heat').querySelectorAll('b')].forEach((q,i)=>q.classList.toggle('on',i<hot));}
    if(hot){
      const n=CB.response(),title=CB.st.seenT>2?'SEARCH':['','PATROL','CHASE','BACKUP','HEAVY','SWAT'][hot];
      txt('response',CB.st.wanted?title+' · '+n+(n===1?' COP':' COPS'):CB.st.callT>0?'REPORTED':'HEAT');
    }
    label('gas', walk ? 'RUN' : 'GAS'); icon('gas', walk ? 'run' : 'gas'); cls('brake', 'hide', walk); cls('boost', 'hide', walk); const j = Math.round(P.juice * 60) / 60; if (seen.j !== j) { seen.j = j; $('boost').style.setProperty('--j', j); } cls('boost', 'empty', P.juice < .03); cls('boost', 'full', P.juice > .995);
    cls('jump', 'hide', !walk); const w = CB.W[CB.inv.cur], vault = walk && !P.flight && G.player.vaultPath(P.h); if (walk) label('jump', vault ? 'VAULT' : 'JUMP'); const jd = (walk && !!P.flight) || P.fall > 0 || !!P.charging; if (seen.jd !== jd) { seen.jd = jd; $('jump').disabled = jd; }
    cls('moves','hide',!walk);
    if(!walk||phoneOpen||CB.st.outcome||P.flight||P.fall>0||G.input.fire||G.input.guard)cls('moveWheel','hide',true);
    cls('guard','hide',!walk);label('guard',w.melee?'GUARD':CB.st.lock?'LOCK':'AIM');icon('guard',w.melee?'guard':'aim');
    const showGun=walk&&!w.melee&&!CB.st.pose&&!CB.st.outcome;
    cls('sight','hide',!showGun);
    if(showGun){
      const sight=$('sight'),st=CB.st,score=sight.querySelector('strong'),age=st.scoreUntil-st.now;
      sight.style.setProperty('--gap',Math.round(4+CB.spreadPx(P,CB.inv.cur))+'px');
      sight.style.transform=st.lock?'translate('+Math.round(st.lock.xAim??st.lock.x)+'px,'+Math.round(st.lock.yAim??st.lock.center)+'px)':'';
      sight.classList.toggle('locked',!!st.lock);
      sight.style.color=st.lock?'#ffe957':st.target?'#ff795a':'white';
      sight.classList.toggle('hit',st.hitUntil>st.now);
      score.textContent=age>0?st.score:'';
      score.style.color=st.crit?'#ffdf48':'white';
      if(age>0)score.style.transform='translateY('+Math.round((age-.56)*46)+'px)';
    }
     cls('fire', 'hide', !walk); label('fire', w.melee ? (CB.inv.cur === 'knife' ? 'STAB' : 'PUNCH') : CB.st.reload > 0 ? 'WAIT' : 'FIRE'); icon('fire', CB.inv.cur); icon('wpnIcon', CB.inv.cur); txt('wpnAmmo', w.mag ? CB.inv.mag[CB.inv.cur] + ' | ' + CB.inv.ammo[CB.inv.cur] : '');
    const mo = !P.flight && !P.rail && !P.air && ((!walk && Math.abs(P.v) < 1.6 && P.fall <= 0) || G.player.nearScooter()); cls('mount', 'hide', !mo); if (mo) txt('mount', walk ? 'HOP ON' : 'HOP OFF');
    const t = CB.st.target, ret = $('ret'); let vis = false; if (t && walk && w.melee) { const p = G.R.project(cam, [t.x, (t.y || .16) + 1.25, t.z]); if (p) { vis = true; ret.style.left = p[0] + 'px'; ret.style.top = p[1] + 'px'; ret.classList.toggle('friendly', !(t.state === 'hostile' || t.kind === 'cop')); } } cls('ret', 'hide', !vis);
    // where to go next
    const tg = r.target(); let show = !!tg;
    if (tg) {
      const d = Math.hypot(tg.x - P.x, tg.z - P.z), ang = Math.atan2(tg.x - P.x, tg.z - P.z); $('arrow').style.transform = `rotate(${-(ang - cam.yaw)}rad)`; cls('task', 'go', tg.col[1] > .9); txt('tlabel', tg.label); const o = s.order; let info = d > 400 ? (d / 1609).toFixed(2) + ' mi' : Math.round(d) + ' m'; if (!o && tg.info) info += '  ·  ' + tg.info; else if (!o) info += '  ·  ' + ((tg.campaign || G.living.state.favor) ? 'Go in and visit the counter' : G.shift.status());
      if (o && o.stage === 'dropoff') { const left = o.eta - (s.t - o.t0); info += left > 0 ? ' · due in ' + Math.ceil(left / 60) + ' min' : ' · LATE ' + Math.ceil(-left / 60) + ' min'; } if (o && s.hold > 0) info = (o.stage === 'pickup' ? 'Picking up' : 'Dropping off') + '…'; txt('tinfo', info); cls('temp', 'hide', !o || o.stage !== 'dropoff'); wide('temp', o ? o.temp : 0); cls('arrow', 'hide', false);
    } else if (!s.offer && G.slot && s.story === 2 && s.t < 7 * 86400) { show = true; cls('arrow', 'hide', true); cls('task', 'go', s.cash >= 175); txt('tlabel', s.cash >= 175 ? 'Rent covered · Keep $175' : 'Sunday rent · $' + Math.max(0, Math.ceil(175 - s.cash)) + ' to go'); txt('tinfo', 'Phone → Runnr or Street'); cls('temp', 'hide', true); }
    cls('task', 'hide', !show);
    const of = G.places.room ? null : s.offer; cls('phoneBtn', 'ping', of);
    if (of) { const k = of.rest.id + '-' + of.house.id; if (offerKey !== k) { offerKey = k; const el = $('offer'); el.classList.remove('hide'); el.innerHTML = `<div class="pay">${r.money(of.base + of.tip)}<small>${of.miles.toFixed(1)} mi total</small></div><div class="row"><b>${esc(of.rest.name)}</b> → ${esc(of.house.addr)}</div><div class="row dim">includes ${r.money(of.tip)} tip</div><div class="btns"><button id="dec">Decline</button><button class="ok" id="acc">Accept</button></div><div class="bar" id="obar"></div>`; $('acc').onclick = () => { r.accept(); }; $('dec').onclick = () => { r.decline(); }; } $('obar').style.width = (of.ttl / 18 * 100) + '%'; }
    else if (offerKey) { offerKey = null; $('offer').classList.add('hide'); }
    const a = G.actionHere(); cls('act', 'hide', !a); if (a) txt('act', a.label);
    drawTricks(dt, P);
    // street names come up as you turn onto them
    if ((roadT -= dt) <= 0) { roadT = .4; const nm = G.city.streetAt(P.x, P.z); if (nm && nm !== road) { road = nm; $('street').innerHTML = `${esc(nm)}<small>${esc(ZONE(P.x, P.z))}</small>`; $('street').classList.add('on'); clearTimeout(update.t); update.t = setTimeout(() => $('street').classList.remove('on'), 3800); } }
    if (G.settings.fps) { fpsN++; if ((fpsT += dt) > .5) { $('street').classList.add('on'); $('street').innerHTML = Math.round(fpsN / fpsT) + ' fps · ' + Math.round(G.R.scaleK * 100) + '%'; fpsN = fpsT = 0; } }
    for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i]; b.t -= dt; const p = G.R.project(cam, b.pos); if (b.t <= 0) { b.el.remove(); bubbles.splice(i, 1); continue; } if (!p || Math.hypot(b.pos[0] - P.x, b.pos[2] - P.z) > 45) { b.el.style.display = 'none'; continue; } b.el.style.display = ''; b.el.style.left = p[0] + 'px'; b.el.style.top = p[1] + 'px'; }
    drawMap(cam.yaw + Math.PI, dt); if (phoneOpen && (lastPhone += dt) > 1) { lastPhone = 0; if (tab === 'runnr' || tab === 'bank') renderPhone(); else $('phTime').textContent = r.clock(); }
  }
  return { get phoneOpen() { return phoneOpen; }, get tab() { return tab; }, initControls, toast, bubble, banner, tune, trick, combo, level, update, buildMap, togglePhone, renderPhone, openApp, openShop, outcome, photo, get mapBase() { return mapBase; } };
})();
