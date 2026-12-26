/* voice: what people say, out loud. The recordings are MP3 files next to the page (voice/), one for every mission and one for the
   street. assets_voice.js says which bytes belong to which line and what the mouth does meanwhile (made by tools/voice).
   A line without a recording is simply there to read, and so is everything when sound or voices are off. */
G.voice = (function () {
  const D = G.VOICES || { packs: {} }, FPS = 25, LEAD = D.lead || .05, FILE = location.protocol === 'file:', clips = new Map(), packs = {}, live = new Set();
  let bus = null, wet = null, big = null, small = null, bad = 0, ducked = 1;
  const key = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
  for (const p in D.packs) { let at = 0; for (const l of D.packs[p].split('\n')) { const [k, n, m] = l.split(' '); if (!m) continue; clips.set(k, { p, at, n: +n, m }); at += +n; } }
  const S = () => G.settings, level = () => S().vol > 0 ? S().voice == null ? .9 : S().voice : 0, ac = () => G.audio && G.audio.ctx, on = () => clips.size > 0 && level() > 0;

  /* ---------- the files. Only what is needed soon is kept ---------- */
  function load(p) {
    if (!D.packs[p] || packs[p]) return; const q = packs[p] = { b: null, el: null, t: performance.now() };
    if (FILE) { q.el = new Audio('voice/' + p + '.mp3'); q.el.preload = 'auto'; q.el.onerror = () => { q.el = null; q.no = true; }; return; }   // the page was opened from a folder
    /* the list says where in the file every line starts, so an older file from the phone's memory would play scraps: ask for the one of this build */
    fetch('voice/' + p + '.mp3?' + (window.BUILD || '')).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => { q.b = b; bad = 0; }).catch(() => { q.no = true; if (bad++ < 6) setTimeout(() => { if (packs[p] === q) { delete packs[p]; load(p); } }, 4000 * bad); });
  }
  let needs = [], look = 0;
  function want(...L) { needs = L.filter(Boolean); look = 0; }
  function fetch_() { if (!on()) return; for (const p in packs) if (!needs.includes(p) && p !== 'street') delete packs[p]; needs.forEach(load); if (needs.every(p => !waiting(p))) load('street'); }
  const waiting = p => { const q = packs[p]; return !!(on() && q && !q.b && !q.el && !q.no && performance.now() - q.t < 6000); };

  /* ---------- how it sounds: close by, across the street, in a room, on the phone ---------- */
  function echo(len, dull) { const c = ac(), n = Math.round(c.sampleRate * len), b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate; y += ((Math.random() * 2 - 1) * Math.exp(-t * 6.9 / len) * (t < .004 ? 0 : 1) - y) * dull; d[i] = y; } for (const [t, g] of [[.007, .5], [.013, .36], [.021, .28], [.034, .2]]) d[Math.round((t + ch * .0017) * c.sampleRate)] += g; } return b; }
  function nodes() {
    const c = ac(); if (bus && bus.context === c) return; bus = c.createGain(); bus.connect(c.destination); wet = c.createGain(); small = c.createConvolver(); small.buffer = echo(.42, .42); big = c.createConvolver(); big.buffer = echo(.9, .20); const a = c.createGain(), b = c.createGain(); nodes.a = a; nodes.b = b;
    wet.connect(a); wet.connect(b); a.connect(small); b.connect(big); small.connect(bus); big.connect(bus);
  }
  const decode = (c, b) => new Promise((yes, no) => { const p = c.decodeAudioData(b, yes, no); if (p && p.then) p.then(yes, no); });
  let curve = null; const squash = () => { if (!curve) { curve = new Float32Array(513); for (let i = 0; i < 513; i++) curve[i] = Math.tanh((i - 256) / 256 * 3.2) * .72; } return curve; };
  /* tone: your own voice was recorded sharper and thinner than everybody else's, which is what makes it sound like a machine.
     Less hiss, more chest: [kind, Hz, dB, Q] */
  const TONE = { ME: [['highshelf', 3600, -5, 0], ['peaking', 1700, 2.6, .7], ['peaking', 210, 1.6, .8], ['peaking', 6900, -2.5, 1.4]] };
  /* nobody says two lines at exactly the same pitch and pace: a little up when they are loud, a little slower when they think, and a bit of chance.
     Small enough that the mouth and the length still fit */
  const pace = (id, text) => { let r = 1 + (Math.random() - .5) * (id === 'ME' ? .034 : .024); if (/!/.test(text)) r += .012; if (/\.\.\./.test(text)) r -= .022; if (/\?/.test(text)) r += .006; return G.clamp(r, .955, 1.045); };
  function begin(v, buf) {
    const c = ac(), s = v.s = c.createBufferSource(), g = v.g = c.createGain(), send = v.w = c.createGain(); s.buffer = buf; s.playbackRate.value = v.rate; g.gain.value = 0; send.gain.value = 0; let out = s;
    for (const [kind, f, db, Q] of TONE[v.id] || []) { const q = c.createBiquadFilter(); q.type = kind; q.frequency.value = f; q.gain.value = db; if (Q) q.Q.value = Q; out.connect(q); out = q; }
    if (v.phone) { const hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), pk = c.createBiquadFilter(), sh = c.createWaveShaper(); hp.type = 'highpass'; hp.frequency.value = 380; hp.Q.value = .8; lp.type = 'lowpass'; lp.frequency.value = 3100; lp.Q.value = .9; pk.type = 'peaking'; pk.frequency.value = 1700; pk.gain.value = 5; pk.Q.value = .8; sh.curve = squash(); out.connect(hp); hp.connect(pk); pk.connect(sh); sh.connect(lp); out = lp; }
    else { const f = v.f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 18000; f.Q.value = .4; out.connect(f); out = f; }
    if (c.createStereoPanner && v.at) { const p = v.p = c.createStereoPanner(); out.connect(p); out = p; } out.connect(g); g.connect(bus); out.connect(send); send.connect(wet); place(v, true); v.t0 = c.currentTime + .01; s.start(v.t0); s.onended = () => end(v);
  }
  /* where the voice comes from. In a scene you are right there, on the street it gets quieter and duller with every step */
  function place(v, now) {
    const c = ac(), t = c.currentTime, P = G.player.S, cam = G.cam, a = v.at, inn = !!(G.inside && G.inside.on), T = now ? .001 : .08; let g = 1, w = inn ? .20 : .05, pan = 0, f = 18000;
    if (v.phone) { g = .62; w = .02; } else if (v.scene) { w = inn ? .19 : v.id === 'ME' ? .085 : .06; }
    else if (a && a !== P) { const x = a.x - P.x, z = a.z - P.z, d = Math.hypot(x, z), e = cam && cam.yaw != null ? cam.yaw : P.h; g = v.story ? Math.max(.42, 1 / (1 + Math.pow(d / 13, 1.6))) : 1.15 / (1 + Math.pow(d / 5.5, 1.7)); w = (inn ? .22 : .07 + Math.min(.16, d * .006)) * (v.story ? .8 : 1); f = 18000 / (1 + Math.pow(d / 22, 1.5)); pan = d < .5 ? 0 : -(x * Math.cos(e) - z * Math.sin(e)) / d * Math.min(1, d / 4) * .62; }
    if (v.f) v.f.frequency.setTargetAtTime(f, t, T); if (v.p) v.p.pan.setTargetAtTime(pan, t, T); v.g.gain.setTargetAtTime(v.off ? 0 : g, t, v.off ? .02 : T); v.w.gain.setTargetAtTime(v.off ? 0 : w * g, t, T);
  }
  const spent = v => v.t0 == null ? 0 : v.el ? v.el.currentTime - v.t0 : (ac().currentTime - v.t0) * v.rate;
  function end(v) { if (v.over) return; v.over = true; live.delete(v); if (v.el) { try { v.el.pause(); } catch (e) { } } }
  function stop(v) { if (!v || v.over || v.off) return; v.off = true; if (v.g) { place(v); try { v.s.stop(ac().currentTime + .09); } catch (e) { } } else end(v); }

  /* what the mouth does at this very moment of the recording: [how open, how round, eyebrows] */
  const code = (m, i) => { const c = i < 0 || i >= m.length ? 0 : m.charCodeAt(i) - 48; return [(c & 7) / 7, (c >> 3) / 7]; };
  function mouth(v) { if (v.t0 == null || v.over || v.off) return [0, 0, 0]; const u = (spent(v) - LEAD + .02) * FPS, i = Math.floor(u), f = u - i, a = code(v.c.m, i), b = code(v.c.m, i + 1); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, v.up * (.5 + .5 * Math.sin(u * .09))]; }

  /* say it. Gives back { dur, lips }, or null if there is no recording. o: who (the person), scene, story, phone */
  function play(id, text, o = {}) {
    const c = on() ? clips.get(key(id + '|' + text)) : null; if (!c) return null; const q = packs[c.p]; if (!q || !(q.b || q.el)) { load(c.p); return null; } const a = ac(); if (!q.el && (!a || a.state !== 'running')) return null;
    const rate = q.el ? 1 : pace(id, text), v = { c, id, rate, at: o.who || null, scene: !!o.scene, story: !!(o.story || o.scene), phone: !!o.phone, dur: (c.m.length / FPS + LEAD) / rate, t0: null, up: /\?/.test(text) ? .75 : /!/.test(text) ? .55 : .15 }; v.lips = () => mouth(v); if (v.story) hush(); live.add(v);
    if (q.el) { v.el = q.el; v.t0 = c.at / ((D.rates || {})[c.p] || D.rate); try { q.el.currentTime = v.t0; q.el.volume = Math.min(1, level() * (v.story ? 1 : .5)); const p = q.el.play(); if (p && p.catch) p.catch(() => end(v)); } catch (e) { end(v); return null; } setTimeout(() => end(v), v.dur * 1000); return v; }
    nodes(); decode(a, q.b.slice(c.at, c.at + c.n)).then(b => { if (!v.off && !v.over) begin(v, b); }, () => end(v)); setTimeout(() => { if (v.t0 == null) end(v); }, 3000); return v;
  }
  /* somebody on the street or behind a counter: which voice they have depends on who they are */
  const POOL = { m: ['M1', 'M2', 'M3'], f: ['F1', 'F2'], cop: ['C1', 'C2'] };
  const pool = who => [who.kind === 'cop' ? POOL.cop : (who.look && who.look.fem) ? POOL.f : POOL.m, Math.floor(Math.abs((who.seed || 0) * 97 + (who.look && who.look.sty || 0) * 61))], of = who => { const [L, n] = pool(who); return L[n % L.length]; };
  function bark(who, text) {
    if (!who || !on()) return null; if (live.size > 5) return null; const [L, n] = pool(who); for (let i = 0; i < L.length; i++) { const v = play(L[(n + i) % L.length], text, { who }); if (v) return v; } return null;
  }
  function hush() { for (const v of [...live]) if (v.story) stop(v); }
  function clear() { for (const v of [...live]) stop(v); }
  /* every frame: people move, and everything else gets a little quieter while somebody talks to you */
  function tick(dt) {
    if ((look -= dt) < 0) { look = 1; fetch_(); } if (!bus) return; const c = ac(); if (!c) return; let k = 1; for (const v of live) { if (v.g && !v.off) place(v); if (v.story && v.t0 != null && !v.off) k = Math.min(k, v.scene ? .42 : .55); if (v.t0 != null && !v.el && spent(v) > v.dur + 1) end(v); }
    bus.gain.setTargetAtTime(level() * 1.15, c.currentTime, .05); const inn = !!(G.inside && G.inside.on); nodes.a.gain.setTargetAtTime(inn ? 1 : .35, c.currentTime, .1); nodes.b.gain.setTargetAtTime(inn ? .12 : .75, c.currentTime, .1);
    if (k !== ducked) { ducked = k; G.audio.duck(k); }
  }
  return { play, bark, of, stop, hush, clear, tick, want, load, waiting, key, clips, packs, live, get on() { return on(); }, get out() { return bus; }, has: (id, text) => clips.has(key(id + '|' + text)) };
})();
