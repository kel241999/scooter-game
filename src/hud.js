/* hud: controls (touch and keyboard), the trick pad, the map, meters, the combo counter, messages, the phone and its apps,
   the plug's trunk, and the WASTED and BUSTED screens. */
G.input = { gas: 0, brake: 0, steer: 0, mx: 0, my: 0, run: false, fire: false, act: false, mount: false, boost: false, jump: false, hopHeld: false, hopRel: false, grab: false, nofoot: false, man: false, nman: false, lean: 0 };
G.look = { dx: 0, dy: 0, active: false, t: 0 };
G.hud = (function () {
  const $ = id => document.getElementById(id), inp = G.input, keys = {}, esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let tapN = [-1e9, 0, 0]; const tapped = e => { const t = performance.now(), two = t - tapN[0] < 340 && Math.hypot(e.clientX - tapN[1], e.clientY - tapN[2]) < 60; tapN = two ? [-1e9, 0, 0] : [t, e.clientX, e.clientY]; inp.tapAt = [e.clientX, e.clientY, two]; };
  let stickId = null, sx0 = 0, sy0 = 0, tab = 'home', phoneOpen = false, lookId = null, lookX = 0, lookY = 0, gasHeld = false, brakeHeld = false, fireHeld = false, boostHeld = false;
  const bubbles = [], seen = {};
  /* only touch the page when something changed */
  const txt = (id, v) => { if (seen[id] !== v) { seen[id] = v; $(id).textContent = v; } };
  const wide = (id, v) => { const k = id + 'w', q = Math.round(v); if (seen[k] !== q) { seen[k] = q; $(id).firstElementChild.style.width = q + '%'; } };
  /* numbers that never stand still: a few times a second is as fast as anybody reads, and every change is a repaint */
  const due = {}, now_ = () => G.clockMs || 0, calm = (id, v, ms) => { if (seen[id] !== v && !(now_() - (due[id] || -1e9) < ms)) { due[id] = now_(); txt(id, v); } };
  /* moved by the graphics chip instead of being laid out again */
  const move = (e, x, y, more = '') => { const t = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)` + more; if (e.tf !== t) { e.tf = t; e.style.transform = t; } }, bar = (e, k) => { const q = Math.round(k * 200) / 200; if (e.bk !== q) { e.bk = q; e.style.transform = `scaleX(${q})`; } };
  const cls = (id, c, on) => { const k = id + '.' + c; on = !!on; if (seen[k] !== on) { seen[k] = on; $(id).classList.toggle(c, on); } };
  const icon = (id, name) => { const k = id + 'i'; if (seen[k] !== name) { seen[k] = name; $(id).querySelector('use').setAttribute('href', '#i-' + name); } };
  const label = (id, t) => { const k = id + 'l'; if (seen[k] !== t) { seen[k] = t; $(id).querySelector('em').textContent = t; } };

  /* ---------- controls ---------- */
  function initControls() {
    const stick = $('stick'), knob = $('knob'), ring = $('ring'), LIM = 42;
    let st0 = 0, hx = 0, hy = 0; const home = () => { knob.style.transform = ring.style.transform = ''; stick.classList.remove('on'); }, put = (e, x, y) => { e.style.transform = `translate3d(${x}px,${y}px,0)`; };
    stick.addEventListener('pointerdown', e => { stickId = e.pointerId; st0 = performance.now(); sx0 = e.clientX; sy0 = e.clientY; stick.setPointerCapture(e.pointerId); stick.classList.add('on'); ring.style.transform = ''; const r = ring.getBoundingClientRect(); hx = sx0 - (r.left + r.right) / 2; hy = sy0 - (r.top + r.bottom) / 2; put(ring, hx, hy); put(knob, hx, hy); G.audio.start(); });
    stick.addEventListener('pointermove', e => {
      if (e.pointerId !== stickId) return; const dx = G.clamp((e.clientX - sx0) / 52, -1, 1), dy = G.clamp((e.clientY - sy0) / 52, -1, 1);
      inp.mx = dx; inp.my = -dy; inp.steer = Math.sign(dx) * Math.pow(Math.abs(dx), 1.3); put(knob, hx + dx * LIM, hy + dy * LIM);
    });
    const end = e => { if (e.pointerId !== stickId) return; if (e.type === 'pointerup' && performance.now() - st0 < 220 && Math.hypot(e.clientX - sx0, e.clientY - sy0) < 10) tapped(e); stickId = null; inp.steer = 0; inp.mx = 0; inp.my = 0; home(); };
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    const look = $('look'), gun = () => G.player.S.mode === 'walk' ? !G.combat.W[G.combat.inv.cur].melee : G.combat.oneHand(); let lt = 0, lm = 0, lb = 0, kind = '', mouseAim = false;
    look.addEventListener('pointerdown', e => { kind = e.pointerType; lookId = e.pointerId; lookX = e.clientX; lookY = e.clientY; lt = performance.now(); lm = 0; lb = e.button; look.setPointerCapture(e.pointerId); G.look.active = true; G.audio.start(); });
    look.addEventListener('pointermove', e => {
      const lock = document.pointerLockElement; if (e.pointerId !== lookId) { if (e.pointerType === 'mouse' && G.aim.A.on) { G.look.dx += e.movementX || 0; G.look.dy += e.movementY || 0; } return; }
      const dx = lock ? e.movementX : e.clientX - lookX, dy = lock ? e.movementY : e.clientY - lookY; G.look.dx += dx; G.look.dy += dy; lm += Math.abs(dx) + Math.abs(dy); lookX = e.clientX; lookY = e.clientY; });
    const lend = e => { if (e.pointerId !== lookId) return; lookId = null; G.look.active = false; G.look.t = 0; if (e.type === 'pointerup' && performance.now() - lt < 240 && lm < 12) { if (kind !== 'mouse') tapped(e); else if (lb === 0 && gun() && !G.aim.A.on) inp.tapFire = true; } };   // a quick click without aiming is a shot from the hip
    // a mouse: right button held aims (press it twice, and hold, for auto aim), left button shoots
    look.addEventListener('mousedown', e => { if (kind !== 'mouse' || !gun()) return; if (e.button === 2 && !G.aim.A.on) { inp.aimTap = mouseAim = true; inp.aimDrag = inp.aimHeld = false; try { const q = look.requestPointerLock && look.requestPointerLock(); if (q && q.catch) q.catch(() => { }); } catch (x) { } } else if (e.button === 0 && G.aim.A.on) { fireHeld = true; inp.tapFire = true; } });
    addEventListener('mouseup', e => { if (kind !== 'mouse') return; if (e.button === 0) fireHeld = false; else if (e.button === 2 && mouseAim) { mouseAim = false; inp.aimDrop = true; if (document.exitPointerLock) document.exitPointerLock(); } });
    look.addEventListener('pointerup', lend); look.addEventListener('pointercancel', lend);
    // trick pad: pull down to load, flick up to hop; in the air flick sideways for bars, down and to a side for whips
    const pad = $('pad'), pk = pad.querySelector('i'), T = G.tricks; let pid = null, px0 = 0, py0 = 0, last = '', pt = 0, pm = 0;
    const DIR = ['r', 'ur', 'u', 'ul', 'l', 'dl', 'd', 'dr'], rest = () => { pk.style.transform = ''; pad.classList.remove('on'); T.pad.on = false; T.pad.x = T.pad.y = 0; last = ''; };
    pad.addEventListener('pointerdown', e => { pid = e.pointerId; px0 = e.clientX; py0 = e.clientY; pad.setPointerCapture(pid); pad.classList.add('on'); T.pad.on = true; T.pad.x = T.pad.y = 0; T.pad.c = true; last = ''; pt = performance.now(); pm = 0; G.audio.start(); e.preventDefault(); });
    pad.addEventListener('pointermove', e => { if (e.pointerId !== pid) return; const R = 40; let x = (e.clientX - px0) / R, y = -(e.clientY - py0) / R; const m = Math.hypot(x, y); if (m > 1.25) { px0 += (x - x / m * 1.25) * R; py0 -= (y - y / m * 1.25) * R; x *= 1.25 / m; y *= 1.25 / m; }
      T.pad.x = G.clamp(x, -1, 1); T.pad.y = G.clamp(y, -1, 1); pk.style.transform = `translate(${T.pad.x * 34}px,${-T.pad.y * 34}px)`; pm = Math.max(pm, m); if (m < .42) { last = ''; T.pad.c = true; } else if (m > .72) { const d = DIR[(Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8]; if (d !== last && !(last && last !== 'd' && last !== 'u' && d.length > 1 && d.includes(last))) { last = d; T.flicks.push(d); } } });
    const pend = e => { if (e.pointerId === pid) { pid = null; if (e.type === 'pointerup' && performance.now() - pt < 220 && pm < .35 && !G.player.S.air) T.flicks.push('u'); rest(); T.pad.c = true; } }; pad.addEventListener('pointerup', pend); pad.addEventListener('pointercancel', pend);
    const held = [], hold = (id, on, off, drag) => { const b = $(id); let id0 = null, bx = 0, by = 0; b.addEventListener('pointerdown', e => { on(); b.classList.add('on'); b.setPointerCapture(e.pointerId); id0 = e.pointerId; bx = e.clientX; by = e.clientY; G.audio.start(); e.preventDefault(); }); const up = () => { id0 = null; off(); b.classList.remove('on'); if (drag && lookId === null) G.look.active = false; }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); held.push(up);
      if (drag) b.addEventListener('pointermove', e => { if (e.pointerId !== id0 || !(G.aim.A.on || G.aim.A.hip > 0)) return; const dx = e.clientX - bx, dy = e.clientY - by; if (!G.look.active && Math.abs(dx) + Math.abs(dy) < 7) return; G.look.active = true; if (id === 'guard') inp.aimDrag = true; G.look.dx += dx; G.look.dy += dy; bx = e.clientX; by = e.clientY; }); };   // slide off AIM or FIRE to keep aiming with the same thumb
    hold('gas', () => gasHeld = true, () => gasHeld = false); hold('brake', () => brakeHeld = true, () => brakeHeld = false); hold('boost', () => boostHeld = true, () => boostHeld = false);
    $('jump').addEventListener('pointerdown', e => { if (G.aim.A.on) inp.duckTap = true; else if (G.lick.inside) G.lick.sneak(); else inp.jump = true; G.audio.start(); e.preventDefault(); });
    $('reload').addEventListener('pointerdown', e => { G.combat.startReload(); e.preventDefault(); }); $('zoom').addEventListener('pointerdown', e => { G.aim.zoom(); e.preventDefault(); });
    hold('guard', () => { if (gun()) { inp.aimTap = inp.aimHeld = true; inp.aimDrag = false; } else inp.guardTouch = true; }, () => { inp.guardTouch = inp.aimHeld = false; }, true); hold('fire', () => { fireHeld = true; inp.tapFire = true; }, () => fireHeld = false, true);
    $('wpn').addEventListener('click', () => G.combat.cycle()); $('radioBtn').addEventListener('click', () => G.music.next());
    let actId = null; $('act').addEventListener('pointerdown', e => { inp.act = true; inp.enterTap = true; actId = e.pointerId; G.audio.start(); e.preventDefault(); }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { if (e.pointerId === actId) { actId = null; inp.act = false; } });   // on the window: the button can disappear under your thumb
    $('mount').addEventListener('pointerdown', e => { inp.mount = inp.mountTap = true; e.preventDefault(); }); for (const k of ['pointerup', 'pointercancel']) $('mount').addEventListener(k, () => { inp.mount = false; });
    // leaving the game in the middle of a touch: phones do not always say that the fingers went up, so nothing stays pressed
    const letGo = () => { const c = id => ({ pointerId: id, type: 'pointercancel' }); for (const f of held) f(); if (stickId !== null) end(c(stickId)); if (lookId !== null) lend(c(lookId)); if (pid !== null) pend(c(pid)); actId = null; inp.act = inp.mount = false; };
    addEventListener('blur', letGo); addEventListener('pagehide', letGo); document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });
    $('phoneBtn').addEventListener('click', () => togglePhone()); $('phClose').addEventListener('click', () => togglePhone(false)); $('phBack').addEventListener('click', () => openApp('home')); $('shopClose').addEventListener('click', () => $('shop').classList.add('hide'));
    addEventListener('keydown', e => {
      const ride = G.player.S.mode === 'ride';
      if (e.code === 'Space' && $('title').classList.contains('hide') && !phoneOpen && !G.combat.st.outcome) { e.preventDefault(); if (!e.repeat && !ride) { if (G.aim.A.on) inp.duckTap = true; else if (G.lick.inside) G.lick.sneak(); else inp.jump = true; } }
      if (G.living.paused) return; keys[e.code] = true; G.audio.start(); if (e.repeat) return;
      if (ride && G.player.S.air) { const F = { KeyJ: 'l', KeyL: 'r', KeyX: 'r', KeyU: 'dl', KeyO: 'dr' }[e.code]; if (F) G.tricks.flicks.push(F); }
      if (e.code === 'KeyP') togglePhone(); if (e.code === 'KeyE') { inp.act = true; inp.enterTap = true; } if (e.code === 'KeyF') inp.mount = inp.mountTap = true;
      if (e.code === (ride ? 'KeyT' : 'KeyK') && gun()) { inp.aimTap = true; inp.aimDrag = inp.aimHeld = false; } if (e.code === 'KeyC' && G.aim.A.on) inp.duckTap = true; if (e.code === 'KeyJ' && (!ride || !G.player.S.air)) inp.tapFire = true;
      if (e.code === 'KeyM') G.music.next(); if (e.code === 'KeyQ') G.combat.cycle(); if (e.code === 'KeyR') G.combat.startReload(); if (e.code === 'KeyZ') G.aim.zoom(); if (e.code === 'Enter' && G.runnr.st.offer) G.runnr.accept();
    });
    addEventListener('keyup', e => { if (e.code === 'Space' && keys.Space && G.player.S.mode === 'ride') inp.hopRel = true; keys[e.code] = false; if (e.code === 'KeyE') inp.act = false; if (e.code === 'KeyF') inp.mount = false; });
    addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
    // iPhones: two quick taps with the second one held bring up the magnifying glass, even where there is nothing to select. None of these needs a click
    for (const b of document.querySelectorAll('#look,#stick,#pad,.pad,#act,#mount')) b.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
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
      inp.gas = gasHeld || (kU && !air && !on) ? 1 : 0; inp.brake = brakeHeld || (kD && !air && !on) ? 1 : 0; inp.run = false; inp.fire = !air && G.combat.oneHand() && (fireHeld || !!k.KeyJ); inp.boost = boostHeld || sh;
      inp.hopHeld = !!k.Space; inp.grab = air && K; inp.nofoot = air && I; inp.man = !air && K; inp.nman = !air && I; inp.lean = on ? (kD ? 1 : 0) - (kU ? 1 : 0) : 0;
      if (stickId === null) { inp.steer = (kR ? 1 : 0) - (kL ? 1 : 0); inp.my = air ? (kU ? 1 : 0) - (kD ? 1 : 0) : 0; inp.mx = inp.steer; }
    }
  }

  /* ---------- messages ---------- */
  function toast(msg, kind = 'info') { const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = msg; const box = $('toasts'); box.appendChild(el); while (box.children.length > 3) box.firstChild.remove(); setTimeout(() => el.remove(), kind === 'scout' ? 5200 : 3400); }
  /* what somebody on the street says. With who it stays over their head, and their mouth says it */
  function bubble(pos, text, dur, who) { if (who) { const V = G.voice.bark(who, text); if (V) dur = Math.max(dur, V.dur + .15); who.lips = V ? V.lips : G.mission.lips(text, dur); who.tt = G.simT + dur; } for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i]; if (Math.hypot(b.pos[0] - pos[0], b.pos[2] - pos[2]) < .6) { b.el.remove(); bubbles.splice(i, 1); } } const el = document.createElement('div'); el.className = 'bub'; el.textContent = text; $('bubbles').appendChild(el); bubbles.push({ pos, el, t: dur, who }); }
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
    if (c.on && c.pts > 0) { el.classList.remove('hide', 'done', 'bail'); const fresh = comboT !== .01; comboT = .01; bar($('ctime').firstChild, G.clamp(c.t / 1.25, 0, 1)); if (fresh || now_() - (due.combo || 0) > 90) { due.combo = now_(); const n = c.list.slice(-5).map(x => x.name).join(' + '), v = Math.round(c.pts).toLocaleString('en-US') + `<b>×${T.mult()}</b>`; if (seen.cn !== n) { seen.cn = n; $('cnames').textContent = n; } if (seen.cp !== v || fresh) { seen.cp = v; $('cpts').innerHTML = v; } } if (fresh) $('ctime').style.visibility = ''; }
    else if (comboT > 0 && (comboT -= dt) <= 0) { el.classList.add('hide'); $('cnames').textContent = ''; seen.cn = ''; }
    const b = T.bal, be = $('bal'); cls('bal', 'hide', !b); if (b) { const v = b.kind !== 'grind'; cls('bal', 'v', v); const q = G.clamp(b.v, -1, 1) * 48; be.firstChild.style.transform = v ? `translateY(${q * 1.3}px)` : `translateX(${q * 1.5}px)`; }
    cls('pad', 'hide', !ride); if (!ride) return; const air = P.air, pad = $('pad'), l = (Math.round(T.loaded * 25) / 25).toFixed(2); cls('pad', 'air', air); if (seen.pl !== l) { seen.pl = l; pad.style.setProperty('--l', l); }
    if (seen.pa !== air) { seen.pa = air; const t = air ? ['SUPERMAN', 'GRAB', 'BARS', 'BARS', 'WHIP', 'WHIP'] : ['HOP', 'MANUAL', '', '', '', '']; ['u', 'd', 'l', 'r', 'dl', 'dr'].forEach((k, i) => pad.querySelector('.' + k).textContent = t[i]); }
  }

  /* ---------- the phone ---------- */
  const APPS = [['runnr', 'Runnr', '#ff8a3c,#e8364f', 'R'], ['maps', 'Map', '#3ddc84,#128a5a', '<svg viewBox="0 0 24 24"><path d="M12 21s7-6.6 7-11.5A7 7 0 0 0 5 9.5C5 14.4 12 21 12 21zM12 7.2a2.4 2.4 0 1 0 .01 0"/></svg>'], ['story', 'Story', '#ffc23a,#d8481c', '<svg viewBox="0 0 24 24"><path d="M6.500 3.500h11v17l-5.500-4.200-5.500 4.200zM12 6.800l1.100 2.300 2.500.3-1.850 1.700.5 2.500-2.250-1.250-2.250 1.250.5-2.500-1.850-1.700 2.500-.3z"/></svg>'], ['jobs', 'Street', '#3a3f55,#14161f', '<svg viewBox="0 0 24 24"><path d="M4 8h16v11H4zM9 8V5h6v3M4 13h16"/></svg>'], ['notes', 'Notes', '#ffe08a,#f0b429', '<svg viewBox="0 0 24 24" style="color:#3a2a08"><path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h4"/></svg>'],
    ['bank', 'Bank', '#2a8a5a,#0f4030', '$'], ['gear', 'My stuff', '#6ab8ff,#2a56c8', '<svg viewBox="0 0 24 24"><path d="M7 8a5 5 0 0 1 10 0v12H7zM7 13h10M10 13v3h4v-3"/></svg>'], ['music', 'Music', '#ff6fb0,#7a2be8', '<svg viewBox="0 0 24 24"><path d="M9 17.500V5.500l10-2v11.500M6.300 14.800a2.900 2.700 0 1 0 .01 0zM16.300 12.300a2.900 2.700 0 1 0 .01 0z"/></svg>'], ['tricks', 'Tricks', '#cbff52,#4f9a1c', '<svg viewBox="0 0 24 24" style="color:#12200a"><path d="M4 16.500h9.500l4-10.500h3M6.500 19.500a1.500 1.500 0 1 0 .01 0M17.500 19.500a1.500 1.500 0 1 0 .01 0M5 5.500l2.500 2.500L11 4"/></svg>'], ['camera', 'Camera', '#dfe5ee,#8f9bae', '<svg viewBox="0 0 24 24" style="color:#1a2130"><path d="M3 8h4l2-3h6l2 3h4v11H3zM12 10a3.5 3.5 0 1 0 .01 0"/></svg>'], ['settings', 'Settings', '#8a93a5,#454d5c', '<svg viewBox="0 0 24 24"><path d="M4 7h9M17 7h3M15 5v4M4 12h3M11 12h9M9 10v4M4 17h11M19 17h1M17 15v4"/></svg>']];
  function togglePhone(v) {
    if (v !== false && (G.player.S.mode === 'ride' || (G.lick && G.lick.active))) { toast(G.player.S.mode === 'ride' ? 'Hop off to open your phone.' : 'Not now.', 'info'); return; }
    phoneOpen = v == null ? !phoneOpen : v; $('phone').classList.toggle('hide', !phoneOpen); if (phoneOpen) openApp(G.runnr.st.offer ? 'runnr' : 'home');
  }
  function openApp(t) { tab = t; $('phBody').scrollTop = 0; renderPhone(); }
  function renderPhone() {
    const s = G.runnr.st, r = G.runnr, P = G.player.S, b = $('phBody'), box = $('phone');
    b.onclick = null; $('phTime').textContent = r.clock(); box.classList.toggle('atlasOpen', tab === 'maps'); box.classList.toggle('home', tab === 'home'); $('phName').textContent = tab === 'home' ? '' : (APPS.find(a => a[0] === tab) || ['', ''])[1];
    if (tab === 'home') {
      const badge = { story: G.slot && G.story.next() && !G.mission.on ? 1 : 0, runnr: s.offer ? 1 : 0, notes: Object.keys(s.notes).length, bank: s.bills.filter(q => q.due - s.t < 86400).length };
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
    else if (tab === 'story') G.story.phone(b);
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
    else if (tab === 'music') G.music.phone(b);
    else if (tab === 'tricks') tricksApp(b);
    else {
      const S = G.settings, seg = (key, list, cur) => `<div class="seg">${list.map(([v, n]) => `<button data-set="${key}:${v}" class="${String(cur) === String(v) ? 'on' : ''}">${n}</button>`).join('')}</div>`;
      b.innerHTML = `<div class="card"><div class="k">Graphics</div>${seg('gfx', [[0, 'Smooth'], [1, 'Medium'], [2, 'High']], S.gfx)}<div class="dim" style="margin-top:6px">Smooth is the fastest and the sharpest while you ride. Medium and High add mirror reflections and softer light, and ask a lot more of your phone.</div></div>
      <div class="card"><div class="k">Motion blur</div>${seg('smear', [[0, 'Off'], [1, 'On']], S.smear ? 1 : 0)}<div class="dim" style="margin-top:6px">Off keeps the street sharp while you ride.</div></div>
      <div class="card"><div class="k">Weather</div>${seg('weather', [['auto', 'auto'], ['clear', 'clear'], ['rain', 'rain']], S.weather || 'auto')}</div>
      <div class="card"><div class="k">Blood</div>${seg('blood', [[1, 'On'], [0, 'Off']], S.blood === 0 ? 0 : 1)}</div>
      ${G.slot ? '' : `<div class="card"><div class="k">Time of day (Test Mode)</div>${seg('time', [[5.8, 'Sunrise'], [12, 'Noon'], [17.6, 'Sunset'], [21.5, 'Night']], -1)}</div>`}
      <div class="card"><div class="k">Sounds</div>${seg('vol', [[0, 'Off'], [.4, 'Low'], [.8, 'Loud']], S.vol > .6 ? .8 : S.vol > 0 ? .4 : 0)}</div>
      ${G.voice.clips.size ? `<div class="card"><div class="k">Voices</div>${seg('voice', [[0, 'Off'], [.5, 'Low'], [.9, 'Loud']], S.voice == null ? .9 : S.voice)}<div class="dim" style="margin-top:6px">Sounds has to be on.</div></div>` : ''}
      <div class="card"><div class="k">Auto aim</div>${seg('autoaim', [[0, 'Double tap'], [1, 'Always'], [2, 'Never']], S.autoaim || 0)}<div class="dim" style="margin:6px 0">AIM is free aim. Tap it twice for auto aim. FIRE by itself shoots from the hip.</div><div class="k">Fights</div>${seg('fights', [[1, 'Easy'], [0, 'Normal'], [2, 'Hard']], S.fights || 0)}<div class="dim" style="margin:6px 0">How hard they hit. A yellow mark means a punch is coming: GUARD right then, or DODGE, and he is open for a counter.</div><div class="k">Fist lock</div>${seg('fistlock', [[0, 'On'], [1, 'Off']], S.fistlock || 0)}<div class="dim" style="margin:6px 0">Locks on to whoever is fighting you. Drag sideways for the next one, RUN lets go.</div><div class="k">Aim speed</div>${seg('aimSpeed', [[.65, 'Slow'], [1, 'Normal'], [1.5, 'Fast']], S.aimSpeed || 1)}</div>
      <div class="card"><div class="k">Speed readout</div>${seg('fps', [[0, 'Off'], [1, 'Show frames per second']], S.fps || 0)}</div>
      <div class="card"><b>${G.slot ? 'Career · Slot ' + G.slot : 'Test Mode · Unsaved'}</b><button class="toggle" id="exitGame">${G.slot ? 'Save & return to title' : 'Exit Test Mode'}</button></div>
      <div class="card dim">Rode ${(P.odo / 1609).toFixed(1)} mi · crashed ${P.crashes} times · best combo ${G.tricks.st.best.toLocaleString('en-US')} · longest jump ${P.best.jump.toFixed(1)} m</div>`;
      b.querySelectorAll('[data-set]').forEach(x => x.onclick = () => { const [k, v] = x.dataset.set.split(':'); if (k === 'time') { s.t = Math.floor(s.t / 86400) * 86400 + v * 3600; s.lastDay = r.day(); G.R.reset(); x.parentNode.querySelectorAll('button').forEach(q => q.classList.toggle('on', q === x)); $('phTime').textContent = r.clock(); return; } S[k] = k === 'weather' ? v : +v; if (k === 'gfx') { S.own = true; G.R.setQuality(S.gfx); } if (k === 'vol') { G.audio.setVol(S.vol); G.music.mark(); } if (k === 'voice' && !S.voice) G.voice.clear(); G.saveSettings(); renderPhone(); });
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

  /* buying guns and vests: from the plug's trunk, or over the counter of the gun store (store: its door) */
  function openShop(store) {
    const C = G.combat, W = C.W, inv = C.inv, s = G.runnr.st, body = $('shopBody'), $$ = n => { const v = C.cost(n); return v ? '$' + v : 'Free'; }, list = C.ORDER.slice(1).filter(k => !store || C.LEGAL.includes(k) || inv.owned[k] && W[k].mag && !W[k].thrown && !W[k].rocket);
    $('shopName').textContent = store ? store.name : 'The Plug';
    const render = msg => {
      const have = s.cash, row = (id, name, info, label, off, x = '') => `<div class="item"><div><b>${name}</b><div class="dim">${info}</div>${x}</div><button data-b="${id}" ${off ? 'disabled' : ''}>${label}</button></div>`;
      let h = `<div class="dim" style="margin:6px 0">${msg || (C.st.testMode ? 'Test Mode: everything is free.' : store ? 'Vests by the door, long guns on the wall.' : 'One long gun at a time. That’s all the bag holds.')} · You have ${G.runnr.money(have)}</div><h3>Bullet vests</h3>`;
      for (const [k, v] of Object.entries(C.VESTS)) { const p = C.vestPrice(k), on = C.st.armor > 0 && (C.st.vest || 'street') === k; h += row('vest:' + k, v.name + (on ? ' · on you' : ''), v.info, p ? (on ? 'Fix ' : '') + $$(p) : on ? 'Like new' : 'Yours is better', !p, `<u class="vb"><i style="width:${v.armor / 2}%"></i>${on ? `<i style="width:${C.st.armor / 2}%"></i>` : ''}</u>`); }
      h += '<h3>Guns</h3>';
      for (const k of list) { const w = W[k], own = inv.owned[k]; if (own) continue; h += row(k, w.name, w.info ? w.info : w.melee ? 'Close range' : (w.pellets > 1 ? 'Spread, close range' : w.rate > 6 ? 'Full auto' : 'Semi-auto') + ' · ' + w.mag + '-round mag', $$(w.price)); }
      const ammo = list.filter(k => inv.owned[k] && W[k].mag); if (list.every(k => inv.owned[k])) h += '<div class="dim" style="margin:6px 0">You own everything here.</div>'; if (ammo.length) h += '<h3>Ammo</h3>';
      for (const k of ammo) { const w = W[k]; h += row('ammo:' + k, w.thrown ? 'More grenades' : w.rocket ? 'Rocket' : w.name + ' ammo', `${w.thrown ? w.ammoPack + ' of them' : w.rocket ? 'One' : w.ammoPack + ' rounds'} · you carry ${inv.ammo[k] + inv.mag[k]}`, $$(w.ammoPrice)); }
      const y = body.parentNode.scrollTop; body.innerHTML = h; body.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { const r = C.buy(b.dataset.b); if (!/^(Not|You )/.test(r) && G.audio.cash) G.audio.cash(); render(r); }); body.parentNode.scrollTop = y;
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
    g.fillStyle = '#1d4a63'; g.fillRect(0, 0, cv.width, cv.height); { const c = C.coast; if (c && c.x1) { g.fillStyle = '#2f6b86'; R(c.x0 - 3, c.z0 - 3, c.x1 + 3, c.z1 + 3); g.fillStyle = '#6d675c'; R(c.x0, c.z0, c.x1, c.z1); g.fillStyle = '#39414f'; R(-C.XW[0] - 3, -C.ZW[0] - 3, C.WX + C.XW[C.NX] + 3, C.WZ + C.ZW[C.NZ] + 3); } } for (const b of C.blocks) { g.fillStyle = '#39414f'; R(b.x0 - .8, b.z0 - .8, b.x1 + .8, b.z1 + .8); g.fillStyle = TINT[b.t] || '#222'; R(b.x0, b.z0, b.x1, b.z1); }
    g.fillStyle = '#7d8796'; for (let i = 0; i < C.xs.length; i++) R(C.xs[i] - C.XW[i], -8, C.xs[i] + C.XW[i], C.WZ + 8); for (let j = 0; j < C.zs.length; j++) R(-8, C.zs[j] - C.ZW[j], C.WX + 8, C.zs[j] + C.ZW[j]);
    g.fillStyle = '#a9b3c2'; for (let i = 0; i < C.xs.length; i++) if (C.XW[i] > 7) R(C.xs[i] - .8, -8, C.xs[i] + .8, C.WZ + 8); for (let j = 0; j < C.zs.length; j++) if (C.ZW[j] > 7) R(-8, C.zs[j] - .8, C.WX + 8, C.zs[j] + .8);
    g.fillStyle = '#4b5462'; for (const b of C.blocks) if (b.t === 'H' || b.t === 'h') R(b.x0 + 3, (b.z0 + b.z1) / 2 - 2.5, b.x1 - 3, (b.z0 + b.z1) / 2 + 2.5);
    for (const b of C.query(C.WX / 2, C.WZ / 2, Math.max(C.WX, C.WZ))) if (b.h > 2.6 && (b.k === 'building' || b.k === 'house' || b.k === 'container')) { g.fillStyle = b.k === 'house' ? '#56605a' : '#5a6476'; R(b.x0, b.z0, b.x1, b.z1); g.fillStyle = '#ffffff14'; R(b.x0, b.z0, b.x1, b.z0 + 1); }
    for (const q of C.places.skate) { const r = q.r || 12, w = Math.min(15, r * .9), d = Math.min(11, r * .7); g.fillStyle = '#6a7076'; R(q.x - w, q.z - d, q.x + w, q.z + d); }
    // the big map gets names on it
    const big = make(), q = big.getContext('2d'); q.drawImage(cv, 0, 0); q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineJoin = 'round'; const name = (t, x, z, size, col, a = 0) => { q.save(); q.translate((x + o) * S, (z + o) * S); q.rotate(a); q.font = `800 ${size}px "Avenir Next Condensed","Arial Narrow",Arial,sans-serif`; q.lineWidth = size * .28; q.strokeStyle = '#10141c'; q.strokeText(t, 0, 0); q.fillStyle = col; q.fillText(t, 0, 0); q.restore(); };
    (C.NSN || []).forEach((n, i) => { name(n, C.xs[i], C.WZ * (i % 2 ? .335 : .785), 31, '#ffffff', -Math.PI / 2); }); (C.EWN || []).forEach((n, j) => { name(n, C.WX * (j % 2 ? .19 : .69), C.zs[j], 31, '#ffffff'); });
    const lab = (p, t, c) => p && name(t, G.clamp(p.x, 62, C.WX - 62), p.z - 12, 40, c); lab(C.places.police, 'POLICE', '#8ab0ff'); lab(C.places.hospital, 'HOSPITAL', '#ff8a8a'); lab(C.places.dealer, 'VOLT CYCLES', '#cbff52'); for (const q of C.places.skate) lab(q, q.name.toUpperCase(), '#ffd98a');
    mapBase = { cv: big, mini: cv, S, o };
  }
  /* small upright signs on the map: a coloured disc with a picture on it, or a letter */
  const PIC = {
    home(g, r) { g.moveTo(0, -.62); g.lineTo(.62, -.02); g.lineTo(.42, -.02); g.lineTo(.42, .5); g.lineTo(-.42, .5); g.lineTo(-.42, -.02); g.lineTo(-.62, -.02); },
    bolt(g) { g.moveTo(.15, -.7); g.lineTo(-.45, .12); g.lineTo(-.02, .12); g.lineTo(-.15, .7); g.lineTo(.45, -.15); g.lineTo(.02, -.15); },
    trick(g) { g.moveTo(0, -.62); g.lineTo(.62, 0); g.lineTo(0, .62); g.lineTo(-.62, 0); },
    plus(g) { g.fillStyle = '#e0281e'; g.rect(-.2, -.6, .4, 1.2); g.rect(-.6, -.2, 1.2, .4); },
    gun(g) { g.moveTo(-.66, -.36); g.lineTo(.62, -.36); g.lineTo(.62, -.04); g.lineTo(.02, -.04); g.lineTo(-.04, .16); g.lineTo(-.20, .16); g.lineTo(-.28, .56); g.lineTo(-.64, .56); g.lineTo(-.50, -.04); g.lineTo(-.66, -.04); },
    badge(g) { g.moveTo(0, -.68); g.quadraticCurveTo(.3, -.46, .58, -.46); g.quadraticCurveTo(.6, .34, 0, .70); g.quadraticCurveTo(-.6, .34, -.58, -.46); g.quadraticCurveTo(-.3, -.46, 0, -.68); },
    pump(g) { g.rect(-.48, -.58, .62, 1.14); g.rect(.22, -.34, .12, .62); g.rect(.22, .18, .34, .12); g.rect(.46, -.40, .12, .70); },
    wheel(g) { g.arc(-.34, .30, .24, 0, 7); g.moveTo(.62, .30); g.arc(.38, .30, .24, 0, 7); g.rect(-.34, .20, .56, .13); g.moveTo(.14, .26); g.lineTo(.02, -.62); g.lineTo(-.24, -.62); g.lineTo(-.24, -.48); g.lineTo(-.10, -.48); g.lineTo(.02, .26); },
    wrench(g) { for (const [x, y] of [[-.60, .44], [-.44, .60], [.14, .02], [.36, .10], [.62, -.18], [.40, -.14], [.22, -.32], [.26, -.56], [.0, -.32], [.0, -.12]]) g.lineTo(x, y); },
    food(g) { for (const x of [-.46, -.32, -.18]) g.rect(x, -.62, .07, .40); g.rect(-.46, -.28, .35, .12); g.rect(-.345, -.2, .12, .82); g.moveTo(.18, .62); g.lineTo(.18, -.62); g.quadraticCurveTo(.50, -.44, .46, .06); g.lineTo(.31, .10); g.lineTo(.31, .62); },
    bag(g) { g.rect(-.50, -.20, 1.0, .76); g.moveTo(-.30, -.18); g.lineTo(-.30, -.36); g.quadraticCurveTo(0, -.86, .30, -.36); g.lineTo(.30, -.18); g.lineTo(.18, -.18); g.lineTo(.18, -.34); g.quadraticCurveTo(0, -.62, -.18, -.34); g.lineTo(-.18, -.18); },
    shirt(g) { for (const [x, y] of [[-.22, -.52], [0, -.40], [.22, -.52], [.66, -.24], [.48, .04], [.34, -.04], [.34, .56], [-.34, .56], [-.34, -.04], [-.48, .04], [-.66, -.24]]) g.lineTo(x, y); }
  };
  const drawn = new Map();
  function blip(g, x, y, kind, col, r) {
    const R = Math.round(r * 2) / 2, k = kind + col + R; let c = drawn.get(k);   // each sign is drawn once and then copied
    if (!c) { const n = Math.ceil(R + 3) * 2, q = (c = document.createElement('canvas')).getContext('2d'); c.width = c.height = n; q.translate(n / 2, n / 2); q.beginPath(); q.arc(0, 0, R + 2.5, 0, 7); q.fillStyle = '#0a0d14'; q.fill(); q.beginPath(); q.arc(0, 0, R, 0, 7); q.fillStyle = col; q.fill(); q.fillStyle = '#0c1018'; if (PIC[kind]) { q.scale(R, R); q.beginPath(); PIC[kind](q); q.fill(); } else if (kind) { q.font = `900 ${Math.round(R * 1.35)}px Arial,sans-serif`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(kind, 0, R * .06); } drawn.set(k, c); }
    g.drawImage(c, x - c.width / 2, y - c.height / 2);
  }
  /* the same sign for a list or a button */
  function icon2(kind, col) { const c = document.createElement('canvas'); c.width = c.height = 48; c.className = 'mk'; blip(c.getContext('2d'), 24, 24, kind, col, 20); return c; }
  let zoom = 150, mapT = 1;
  function drawMap(heading, dt) {
    if ((mapT += dt) < (G.settings.gfx ? 1 / 32 : 1 / 20)) return; mapT = 0; const m = $('map'), g = m.getContext('2d'), P = G.player.S, W = m.width, H = m.height, mb = mapBase, cx = W / 2, cy = H * .62; zoom += ((P.mode === 'walk' ? 110 : 135 + Math.min(1, Math.abs(P.v) / 15) * 75) - zoom) * .05; const k = W / zoom;
    g.save(); g.fillStyle = '#1d4a63'; g.fillRect(0, 0, W, H); g.translate(cx, cy); g.rotate(heading); g.scale(k / mb.S, k / mb.S); g.drawImage(mb.mini, -(P.x + mb.o) * mb.S, -(P.z + mb.o) * mb.S); G.places.trace(g, P.x, P.z, mb.S, 8); g.restore();
    const c0 = Math.cos(heading), s0 = Math.sin(heading), pt = (x, z) => { const dx = (x - P.x) * k, dz = (z - P.z) * k; return [cx + dx * c0 - dz * s0, cy + dx * s0 + dz * c0]; };
    const put = (x, z, kind, col, r, edge) => { let [mx, my] = pt(x, z); const pad = r + 5; if (mx < pad || mx > W - pad || my < pad || my > H - pad) { if (!edge) return; const dx = mx - cx, dy = my - cy, q = Math.min(dx > 0 ? (W - pad - cx) / dx : dx < 0 ? (pad - cx) / dx : 1e9, dy > 0 ? (H - pad - cy) / dy : dy < 0 ? (pad - cy) / dy : 1e9); mx = cx + dx * q; my = cy + dy * q; } blip(g, mx, my, kind, col, r); };
    // stores, stations and places to go. Traffic and people on the street are not on it, only whoever is after you
    const L = G.city.places, blink = (G.clockMs / 250 | 0) % 2; for (const q of L.skate) put(q.x, q.z, 'trick', '#ffb04a', 9); for (const q of G.places.spots()) if (q.type !== 'home' && q.type !== 'clinic') put(q.x, q.z, q.sign[0], q.sign[1], 10.5); if (L.hospital) put(L.hospital.x, L.hospital.z, 'plus', '#ffffff', 11, P.inj > 60);
    if (G.race) for (const q of G.race.blips()) put(q.x, q.z, q.kind, q.col, q.r || 11, q.edge); const Hm = G.city.home; if (Hm) put(Hm.x, Hm.z, 'home', '#7dffa8', 12, true);
    for (const c of G.traffic.cars) if (c.lights) put(c.x, c.z, '', blink ? '#ff3a3a' : '#3a7dff', 9, true); for (const f of G.combat.fighters) if (!f.out && !f.gone && (f.state === 'hostile' || f.kind === 'cop')) put(f.x, f.z, '', f.kind === 'cop' ? '#3a7dff' : '#ff2f2f', 7.5, Math.abs(f.x - P.x) + Math.abs(f.z - P.z) < 130);
    if (P.mode === 'walk' && !G.player.SC.gone) put(G.player.SC.x, G.player.SC.z, 'S', '#ffd24a', 12, true); const tg = G.runnr.target(); for (const q of G.mission.blips()) put(q.x, q.z, q.kind, q.col, q.r, q.edge); if (tg && !tg.none) put(tg.x, tg.z, tg.tale ? tg.info === 'Your door' ? '!' : tg.info[0] === 'S' ? '!' : tg.info[0] : '', tg.col[1] > .9 ? '#5dff8a' : '#ff8a3c', (tg.tale ? 13 : 11) + Math.sin(G.clockMs / 160) * 2, true); if (!tg || !tg.tale) { const n = G.story.target(); if (n && !G.mission.on) put(n.x, n.z, '!', '#ffb02e', 11); }
    g.save(); g.translate(cx, cy); g.rotate(heading - P.h + Math.PI); g.beginPath(); g.moveTo(0, -17); g.lineTo(12, 13); g.lineTo(0, 7); g.lineTo(-12, 13); g.closePath(); g.lineWidth = 5; g.strokeStyle = '#0a0d14'; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.restore();
  }

  /* the crosshair sits in the middle of the screen, brackets and health on whoever you are locked on to, a mark for every hit */
  let markN = 0, tipT = 0, cueN = 0;
  function drawAim(gun, up, w, cam) {
    const CB = G.combat, A = G.aim.A, st = CB.st, live = q => q && G.aim.live(q), low = gun && !A.on && A.hip > 0 && A.hu > .5, see = low || (up && (A.ride ? A.up > .6 : A.k > .55)), who = A.who; cls('aim', 'hide', !see); cls('aim', 'low', low); { const sc = gun && A.scope > .5; cls('scope', 'hide', !sc); cls('hud', 'scoped', sc); cls('zoom', 'hide', !sc || !w.zooms); cls('zoom', 'lit', !!A.z2); if (sc) { const t = Math.round(46 / (A.fov * 57.3)) + '×  ·  ' + (A.far > 230 ? '—' : Math.round(A.far) + ' m'); if (seen.sct !== t) { seen.sct = t; $('scope').querySelector('span').textContent = t; } } }
    // the crosshair is the middle of the picture. Locked on from the scooter, or shooting from the hip, it sits where the gun points
    if (see) { const q = A.mid ? null : G.R.project(cam, A.point), e = $('aim'); move(e, q ? q[0] - cam.w / 2 : 0, q ? q[1] - cam.h / 2 : 0); if (!A.mid && !q) cls('aim', 'hide', true); const g = Math.round(G.clamp(G.aim.gap(cam), 4, 90)); if (seen.gap !== g) { seen.gap = g; $('aim').style.setProperty('--g', g + 'px'); } cls('aim', 'shot', w.pellets > 1); cls('aim', 'foe', live(who) && G.aim.foe(who)); cls('aim', 'head', live(who) && A.part === 'head'); cls('aim', 'stop', A.blocked || st.reload > 0); }
    if (st.mark && st.mark.n !== markN) { markN = st.mark.n; const x = $('aim').querySelector('s'); x.className = st.mark.kind; void x.offsetWidth; x.classList.add('on'); if (st.mark.head) { const e = $('aim').querySelector('em'); e.textContent = 'HEADSHOT'; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); } }
    let q = null; const on = up ? A.lock : gun ? null : st.foe; if (live(on)) { const B = G.aim.body(on), a = G.R.project(cam, [B.head[0], B.head[1] + .16, B.head[2]]), b = G.R.project(cam, B.hip); if (a && b) q = { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, h: Math.max(26, Math.abs(b[1] - a[1]) + 6) }; }
    cls('lock', 'hide', !q || A.scope > .5); if (q) { const e = $('lock'), W = Math.max(26, q.h * .78), o = on; e.style.transform = `translate(${(q.x - W / 2).toFixed(1)}px,${(q.y - q.h / 2).toFixed(1)}px)`; e.style.width = W.toFixed(0) + 'px'; e.style.height = q.h.toFixed(0) + 'px'; cls('lock', 'foe', G.aim.foe(o)); const v = Math.round(G.clamp((o.hp == null ? 1 : o.hp / (o.maxHp || 60)), 0, 1) * 100); if (seen.lh !== v) { seen.lh = v; e.querySelector('u i').style.width = v + '%'; } }
    // somebody winds up: a mark over his head, or at the edge of the picture if he stands behind you
    { const P = G.player.S; let w = null, wd = 3.2; for (const f of CB.fighters) if (f.wind > 0 && !f.out) { const d = Math.hypot(f.x - P.x, f.z - P.z); if (d < wd) { wd = d; w = f; } } cls('warn', 'hide', !w); if (w) { const B = G.aim.body(w), p = G.R.project(cam, [B.head[0], B.head[1] + .42, B.head[2]]), a = G.angDiff(cam.yaw, Math.atan2(w.x - P.x, w.z - P.z)), off = !p || p[0] < 30 || p[0] > cam.w - 30 || Math.abs(a) > 1.3; move($('warn'), off ? (a > 0 ? 40 : cam.w - 40) : p[0], off ? cam.h * .46 : Math.max(34, p[1])); } }
    if (st.cue && st.cue.n !== cueN) { cueN = st.cue.n; const e = $('cue'); e.textContent = st.cue.text; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
    const d = Math.round(Math.min(1, st.hurtT) * 20) / 20; if (seen.dm !== d) { seen.dm = d; $('dmg').style.opacity = d; } if (d) $('dmg').style.transform = `rotate(${-(G.angDiff(cam.yaw, st.hurtA))}rad)`;
    if (gun && G.player.S.mode === 'walk' && !tipT) { tipT = 1; let k = 0; try { k = +localStorage.getItem('scoot.tipaim2') || 0; localStorage.setItem('scoot.tipaim2', k + 1); } catch (e) { } if (k < 3) toast('AIM: free aim. Tap AIM twice: auto aim. FIRE by itself: from the hip.', 'scout'); }
  }

  /* ---------- every frame ---------- */
  let lastPhone = 0, offerKey = null, lastCash = null, road = '', roadT = 0, hint = false, fpsN = 0, fpsT = 0;
  const ZONE = (x, z) => { const C = G.city, b = C.blocks.find(q => x > q.x0 - 12 && x < q.x1 + 12 && z > q.z0 - 12 && z < q.z1 + 12), n = b && { J: 'The Projects', M: 'Hospital Row', X: 'Precinct 9', W: 'The Yards', K: 'The Yards', T: 'Motel Strip', F: 'Krown Corner' }[b.t]; return n || (z < C.zs[4] ? 'Northside' : 'Southside'); };
  function update(dt, cam) {
    poll(); if (G.photo) { G.photo.t += dt; return; } cls('hud', 'ride', G.player.S.mode === 'ride'); if (phoneOpen && G.player.S.mode === 'ride') togglePhone(false); G.places.refresh(); const IN = G.inside && G.inside.on;
    const s = G.runnr.st, r = G.runnr, P = G.player.S, CB = G.combat, walk = P.mode === 'walk', air = !walk && P.air;
    if (!hint && innerHeight > innerWidth) { hint = true; toast('Turn your phone sideways for a wider view.', 'info'); }
    txt('clock', (G.slot ? '' : 'TEST · ') + r.clock()); if (lastCash !== null && Math.abs(s.cash - lastCash) > .5) { const up = s.cash > lastCash; $('cash').className = ''; void $('cash').offsetWidth; $('cash').className = up ? 'up' : 'down'; setTimeout(() => { $('cash').className = ''; }, 700); } lastCash = s.cash; txt('cash', r.money(s.cash)); txt('rate', '★ ' + r.rating().toFixed(2));
    cls('speedo', 'hide', walk && !P.charging); calm('mph', Math.round(G.player.mph()), 90); cls('speedo', 'boost', P.boosting); const bp = Math.round(P.batt * 100); if (seen.bp !== bp) { seen.bp = bp; $('batt').querySelector('i').style.width = bp + '%'; $('batt').querySelector('span').textContent = bp <= 0 ? 'DEAD · push it' : bp + '%'; $('batt').className = bp < 15 ? 'low' : bp < 35 ? 'mid' : ''; }
    wide('hp', Math.max(0, 100 - P.inj)); cls('hp', 'low', P.inj > 65); cls('armor', 'hide', !(CB.st.armor > 0)); wide('armor', CB.st.armor / CB.vestMax() * 100); cls('armor', 'two', CB.vestMax() > 100); cls('armor', 'hit', CB.st.vestT > 0); wide('juice', P.juice * 100); cls('inj', 'hide', P.inj < 8); txt('inj', P.inj > 50 ? P.mode === 'walk' ? 'Badly hurt · slower' : 'Badly hurt' : 'Hurt · healing');
    const hf = P.fall > 0 && !(P.rag && P.rag.ph) ? .25 : Math.min(.6, CB.st.hurtFlash), hq = Math.round(hf * 20) / 20; if (seen.hf !== hq) { seen.hf = hq; $('hurtfx').style.opacity = hq; } cls('ret', 'hit', CB.st.hitUntil > CB.st.now);
    const heat = CB.st.heat, hot = heat <= 0 && !CB.st.wanted ? 0 : Math.max(1, Math.ceil(heat / 20)); cls('heat', 'hide', !hot); cls('heat', 'wanted', CB.st.wanted); if (seen.hot !== hot) { seen.hot = hot; [...$('heat').children].forEach((q, i) => q.classList.toggle('on', i >= 5 - hot)); }
    label('gas', walk ? 'RUN' : 'GAS'); icon('gas', walk ? 'run' : 'gas'); cls('brake', 'hide', walk); cls('boost', 'hide', walk); const j = Math.round(P.juice * 60) / 60; if (seen.j !== j) { seen.j = j; $('boost').style.setProperty('--j', j); } cls('boost', 'empty', P.juice < .03); cls('boost', 'full', P.juice > .995);
    const w = CB.W[CB.inv.cur], gun = !w.melee && (walk || !w.long), A = G.aim.A, up = gun && A.on; if (inp.tapAt) { if (gun && (walk || up)) G.aim.tap(inp.tapAt[0], inp.tapAt[1], cam, inp.tapAt[2]); else if (walk && !gun) CB.tapFoe(inp.tapAt[0], inp.tapAt[1], cam); inp.tapAt = null; } if (!gun) inp.aimTap = inp.duckTap = false; cls('hud', 'gun', gun);
    cls('jump', 'hide', !walk); const vault = walk && !up && !P.flight && G.player.vaultPath(P.h); const lk = G.lick.job; if (walk) { label('jump', up ? (A.duck ? 'STAND' : 'DUCK') : lk ? (lk.sneak ? 'STAND' : 'SNEAK') : CB.st.foe ? 'DODGE' : vault ? 'VAULT' : 'JUMP'); icon('jump', up || lk ? 'duck' : 'jump'); cls('jump', 'lit', up ? A.duck : !!lk && lk.sneak); } const jd = (walk && !!P.flight) || P.fall > 0 || !!P.charging; if (seen.jd !== jd) { seen.jd = jd; $('jump').disabled = jd; }
    cls('guard', 'hide', !walk && !gun); cls('guard', 'gun', gun); label('guard', gun ? up && A.auto ? 'AUTO' : 'AIM' : 'GUARD'); cls('guard', 'auto', up && A.auto); icon('guard', gun ? 'aim' : 'guard'); cls('guard', 'lit', up); cls('fire', 'hide', !walk && !gun); label('fire', w.melee ? (CB.inv.cur === 'knife' ? 'STAB' : 'PUNCH') : CB.st.reload > 0 ? 'WAIT' : w.thrown ? 'THROW' : 'FIRE'); icon('fire', CB.inv.cur); icon('wpnIcon', CB.inv.cur); txt('wpnAmmo', w.mag ? CB.inv.mag[CB.inv.cur] + ' | ' + CB.inv.ammo[CB.inv.cur] : '');
    { const n = CB.inv.mag[CB.inv.cur], few = gun && w.mag > 1 && n <= Math.ceil(w.mag * .27); cls('reload', 'hide', !gun || !walk || !(up || few) || n >= w.mag || CB.inv.ammo[CB.inv.cur] <= 0 || CB.st.reload > 0); cls('reload', 'low', few); cls('wpnAmmo', 'low', few); }
    drawAim(gun, up, w, cam); const mo = !up && !P.flight && !P.rail && !P.air && ((!walk && Math.abs(P.v) < 1.6 && P.fall <= 0) || G.player.nearScooter()); cls('mount', 'hide', !mo); if (mo) txt('mount', walk ? 'HOP ON' : 'HOP OFF');
    const t = gun || CB.st.foe ? null : CB.st.target, ret = $('ret'); let vis = false; if (t && walk) { const p = G.R.project(cam, [t.x, (t.y || .16) + 1.25, t.z]); if (p) { vis = true; move(ret, p[0], p[1]); ret.classList.toggle('friendly', !(t.state === 'hostile' || t.kind === 'cop')); } } cls('ret', 'hide', !vis);
    // where to go next
    const tg = r.target(); let show = !!tg;
    if (tg && IN && IN.kind === 'lick') show = false; else if (tg) {
      const at = IN ? IN.spot : P, in1 = IN && Math.hypot(tg.x - at.x, tg.z - at.z) < 4.5, go = IN ? in1 ? [G.inside.X0, 2.6] : [G.inside.X0 + IN.q.exit[0], IN.q.exit[1] - .5] : [tg.x, tg.z], d = Math.hypot(tg.x - at.x, tg.z - at.z), ang = Math.atan2(go[0] - P.x, go[1] - P.z);   // in a building it points at the counter or at the way out
      { const q = Math.round((cam.yaw - ang) * 80) / 80; if (seen.arrow !== q) { seen.arrow = q; $('arrow').style.transform = `rotate(${q}rad)`; } } cls('task', 'go', tg.col[1] > .9); txt('tlabel', tg.label); const o = s.order; let info = in1 ? 'At the counter' : d > 400 ? (d / 1609).toFixed(2) + ' mi' : Math.round(d) + ' m'; if (tg.story) info = tg.info == null || tg.info === '' ? info : IN || tg.bare ? tg.info : info + '  ·  ' + tg.info; else if (tg.tale) info += '  ·  ' + tg.info; else if (!o && tg.info) info += '  ·  ' + tg.info; else if (!o) info += '  ·  ' + ((tg.campaign || G.living.state.favor) ? in1 ? '' : 'Go in and visit the counter' : G.shift.status());
      if (o && o.stage === 'dropoff') { const left = o.eta - (s.t - o.t0); info += left > 0 ? ' · due in ' + Math.ceil(left / 60) + ' min' : ' · LATE ' + Math.ceil(-left / 60) + ' min'; } if (o && s.hold > 0) info = (o.stage === 'pickup' ? 'Picking up' : 'Dropping off') + '…'; calm('tinfo', info, 180); cls('temp', 'hide', !o || o.stage !== 'dropoff'); wide('temp', o ? o.temp : 0); cls('arrow', 'hide', false);
    } else if (!s.offer && G.slot && !G.mission.on && s.story === 2 && s.t < 7 * 86400) { show = true; cls('arrow', 'hide', true); cls('task', 'go', s.cash >= 175); txt('tlabel', s.cash >= 175 ? 'Rent covered · Keep $175' : 'Sunday rent · $' + Math.max(0, Math.ceil(175 - s.cash)) + ' to go'); txt('tinfo', 'Phone → Runnr or Street'); cls('temp', 'hide', true); }
    cls('task', 'hide', !show);
    const of = IN ? null : s.offer; cls('phoneBtn', 'ping', of);
    if (of) { const k = of.rest.id + '-' + of.house.id; if (offerKey !== k) { offerKey = k; const el = $('offer'); el.classList.remove('hide'); el.innerHTML = `<div class="pay">${r.money(of.base + of.tip)}<small>${of.miles.toFixed(1)} mi total</small></div><div class="row"><b>${esc(of.rest.name)}</b> → ${esc(of.house.addr)}</div><div class="row dim">includes ${r.money(of.tip)} tip</div><div class="btns"><button id="dec">Decline</button><button class="ok" id="acc">Accept</button></div><div class="bar" id="obar"></div>`; $('acc').onclick = () => { r.accept(); }; $('dec').onclick = () => { r.decline(); }; } bar($('obar'), Math.round(of.ttl / 18 * 60) / 60); }
    else if (offerKey) { offerKey = null; $('offer').classList.add('hide'); }
    const a = up && !IN ? null : G.actionHere(); cls('act', 'hide', !a); if (a) txt('act', a.label); const ap = a && a.p ? Math.round(a.p * 50) * 2 : 0; if (seen.ap !== ap) { seen.ap = ap; $('act').style.setProperty('--p', ap + '%'); } G.lick.overlay();
    drawTricks(dt, P);
    // street names come up as you turn onto them
    if (IN) { road = ''; const h = IN.police >= 0 ? IN.police > 0 ? 'POLICE IN ' + Math.ceil(IN.police) : 'POLICE' : ''; cls('venue', 'bad', !!h); txt('venue', h || IN.name || ''); }
    if (!IN && (roadT -= dt) <= 0) { roadT = .4; const nm = G.city.streetAt(P.x, P.z); if (nm && nm !== road) { road = nm; $('street').innerHTML = `${esc(nm)}<small>${esc(ZONE(P.x, P.z))}</small>`; $('street').classList.add('on'); clearTimeout(update.t); update.t = setTimeout(() => $('street').classList.remove('on'), 3800); } }
    if (G.settings.fps) { fpsN++; if ((fpsT += dt) > .5) { $('street').classList.add('on'); $('street').innerHTML = Math.round(fpsN / fpsT) + ' fps · ' + Math.round(G.R.scaleK * 100) + '%'; fpsN = fpsT = 0; } }
    for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i]; b.t -= dt; if (b.who) { b.pos[0] = b.who.x; b.pos[2] = b.who.z; } const p = G.R.project(cam, b.pos); if (b.t <= 0) { b.el.remove(); bubbles.splice(i, 1); continue; } if (!p || Math.hypot(b.pos[0] - P.x, b.pos[2] - P.z) > 45) { b.el.style.display = 'none'; continue; } b.el.style.display = ''; move(b.el, p[0], p[1], ' translate(-50%,-100%)'); }
    if (!IN) drawMap(cam.yaw + Math.PI, dt); if (phoneOpen && (lastPhone += dt) > 1) { lastPhone = 0; if (tab === 'runnr' || tab === 'bank') renderPhone(); else $('phTime').textContent = r.clock(); }
  }
  return { get phoneOpen() { return phoneOpen; }, get tab() { return tab; }, initControls, toast, bubble, banner, tune, trick, combo, level, update, buildMap, blip, icon: icon2, togglePhone, renderPhone, openApp, openShop, outcome, photo, get mapBase() { return mapBase; } };
})();
