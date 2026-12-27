/* net: co-op Outbreak for two to four players.
   Everybody shares one small state object ("presence", under 4 KB) about eleven times a second and reads the others'.
   The host runs the enemies and the waves. A guest shows the host's enemies as puppets, reports his hits, and decides on
   his own screen whether a blow or a circle hurt him. Things that happen once (a hit, a kill, a shot) go in numbered
   batches: the last few are always in the state, the reader takes the ones above the last number it saw, so a lost or
   merged update costs nothing. Whatever comes in may be nonsense or hostile: every value is checked and clamped here. */
import { Fall } from "./people.js";
const VERSION = 1, SEATS = 4, LIMIT = 4096, EVERY = 85, BEHIND = 130, RING = 14, LETTERS = "ABCDEFGHJKMNPRSTWXYZ";
const COLORS = ["#e0594a", "#5cb4ee", "#e8bf4e", "#86cc72"], HOWS = ["", "blade", "star", "judgment", "ray"], KS = ["torso", "head", "limb"];
const AWAY = 3000, QUIET = 2000, LOST = 25000, HELP = 3, REACH = 1.8;
const { sin, cos, min, max, abs, hypot, round, atan2, PI } = Math;
const num = (v, a, b, d = 0) => (typeof v === "number" && v >= a && v <= b ? v : typeof v === "number" && v === v ? max(a, min(b, v)) : d);
const int = (v, a, b, d) => round(num(v, a, b, d)), arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
const clean = (s) => (typeof s === "string" ? s.slice(0, 40).replace(/[\p{C}\p{Zl}\p{Zp}]/gu, "").trim().slice(0, 12) : "");
const bytes = (o) => new TextEncoder().encode(JSON.stringify(o)).length;

/* ---------- transport ----------
   Both kinds give { join(name) } and a joined room with presence, peers, onPeers, connected, onConnection, leave.
   The claude.ai room is that already. This one does the same between tabs of one browser, for tests and one computer. */
function localRoom({ lag = 0, drop = 0 } = {}) {
  return {
    async join(name) {
      if (!/^[a-z0-9][a-z0-9_.-]{0,47}$/.test(name)) throw new Error("bad room name");
      const id = "t" + Math.random().toString(36).slice(2, 12), ch = new BroadcastChannel("ash-room-" + name), all = new Map(), told = new Set();
      let mine = {}, n = 0, open = true, timer = 0, list = null;
      const post = (kind) => { if (Math.random() < drop && kind !== "bye") return; const m = JSON.stringify({ from: id, n: ++n, kind, p: mine }), go = () => { if (open) ch.postMessage(m); }; if (lag && kind !== "bye") setTimeout(go, lag); else go(); };
      const changed = (joined, left, updated) => { list = null; const peers = room.peers(); for (const f of told) f({ peers, joined, left, updated }); };
      ch.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (!open || !m || typeof m.from !== "string") return; const old = all.get(m.from);
        if (m.kind === "bye") { if (all.delete(m.from)) changed([], [m.from], []); return; }
        if (old && old.n >= m.n) return; all.set(m.from, { n: m.n, at: Date.now(), p: m.p }); if (m.kind === "hello") post("state"); changed(old ? [] : [m.from], [], old ? [m.from] : []);
      };
      const beat = setInterval(() => { post("state"); for (const [k, q] of all) if (Date.now() - q.at > 12000) { all.delete(k); changed([], [k], []); } }, 1000);
      const bye = () => { if (!open) return; post("bye"); open = false; clearInterval(beat); clearTimeout(timer); ch.close(); };
      addEventListener("pagehide", bye);
      const room = {
        presence(patch) { const o = { ...mine, ...patch }; for (const k in o) if (o[k] === null || o[k] === undefined) delete o[k]; if (bytes(o) >= LIMIT) throw new RangeError("presence over 4096 bytes"); mine = o; timer ||= setTimeout(() => { timer = 0; post("state"); }, 5); },
        peers() { return (list ||= Object.freeze([{ peer: id, isMe: true, sameTab: true, kind: "viewer", guest: false, presence: mine, updatedAt: Date.now() }, ...[...all].map(([peer, q]) => ({ peer, isMe: false, sameTab: false, kind: "viewer", guest: false, presence: q.p, updatedAt: q.at }))])); },
        onPeers(f) { told.add(f); return () => told.delete(f); }, connected: () => open, onConnection: () => () => {}, leave: bye,
      };
      post("hello"); await new Promise((r) => setTimeout(r, 60 + lag * 2)); if (!all.size) post("hello"); return room;
    },
  };
}
let found = null;
/* a room to play in, or null. Asks once, and again after a no */
function transport() {
  const q = new URLSearchParams(location.search), L = self.ASH_LOCAL;
  return (found ||= (async () => {
    if (L || q.get("local") === "1") return localRoom(L && typeof L === "object" ? L : { lag: +q.get("lag") || 0, drop: (+q.get("drop") || 0) / 100 });
    try { return (await window.claude?.use?.("room")) || null; } catch { return null; }
  })().then((t) => { if (!t) found = null; return t; }));
}

export function createNet(ctx) {
  const { T, V, $, scene, FX, SND, P, W, co, mates, guns, blades, ROLE, wrap, clampf, damp } = ctx;
  const KINDS = Object.entries(ROLE).flatMap(([r, q]) => (Array.isArray(q.m) ? q.m.map((_, i) => [r, i]) : [[r, 0]])), kindOf = (a) => max(0, KINDS.findIndex(([r, i]) => r === a.role && (!i || a.body.name === a.R.m[i])));
  let room = null, r = null, role = null, code = "", phase = "lobby", rid = 0, lastRid = 0, inRun = false, level = 1, seat = 0, claim = 0, hostId = "", joinN = 0;
  let sentAt = -1e9, seq = 0, ring = [], pending = [], cleared = 0, rev = 0, size = 0, full = false, note = "", busy = false, clean_ = () => {};
  const people = new Map(), hits = new Map(), buried = new Set();
  const api = { role: null, now: () => performance.now() };
  const now = () => api.now(), others = () => [...people.values()].filter((q) => q.here && q.seat >= 0), host = () => people.get(hostId);
  const myName = () => clean(P.net?.name) || "Player";
  const setRole = (x) => (api.role = role = x);

  /* ---------- what we tell the others ---------- */
  const send = (...e) => { if (role && inRun && pending.length < 40) pending.push(e); };
  const cm = (v) => round(v * 100), ang = (v) => round(wrap(v) * 100);
  function myState() {
    const p = ctx.player, s = co.state, f = (p.ready ? 1 : 0) | (p.sneak ? 2 : 0) | (s.dodge > 0 ? 8 : 0) | (s.ray ? 16 : 0) | (p.down ? 32 : 0) | (ctx.over ? 64 : 0);
    return [cm(p.p.x), cm(p.p.z), ang(p.yaw), ang(ctx.yaw), cm(s.pitch), cm(s.lift), round(p.sp * 10), round(p.mx * 10), round(p.mz * 10), f, round(max(0, p.hp)), round(p.max), P.gun, P.blade, round((p.reloadT || 0) * 20), round((rev / HELP) * 100)];
  }
  const flagsOf = (a) => (a.wind > 0 ? 1 : 0) | (a.slamT > 0 ? 2 : 0) | (a.cast > 0 ? 4 : 0) | (a.enraged ? 8 : 0) | (a.rise > 0 ? 16 : 0) | (a.stun > 0 ? 32 : 0);
  const foeRow = (a) => { const l = [a.id, kindOf(a), cm(a.p.x), cm(a.p.z), ang(a.yaw), max(1, round(a.hp)), round(a.max), flagsOf(a)]; if (typeof a.tag === "string" && a.tag) l.push(a.tag.slice(0, 12)); return l; };
  function beat(force) {
    const t = now(); if (!r || (!force && t - sentAt < EVERY)) return; sentAt = t;
    if (hits.size) { pending.push(["h", ...[...hits].slice(0, 20).map(([id, h]) => [id, round(h.n), KS.indexOf(h.k), max(0, HOWS.indexOf(h.how)), ang(h.a), h.i, h.f])]); hits.clear(); }
    if (pending.length) { ring.push([++seq, ...pending]); pending = []; if (ring.length > RING) ring.shift(); }
    const play = inRun && ctx.player, H = role === "host", ev = H && play ? ctx.sys.deeds?.event : null;
    const o = {
      v: VERSION, n: myName(), c: round(t), rid: inRun ? rid : null, s: play ? myState() : null, e: ring, pet: play ? ctx.sys.pets?.active ?? null : null,
      host: H || null, t: H ? claim : null, ph: H ? phase : null, run: H ? rid : null, d: H ? level : null, sl: H ? others().map((q) => [q.id, q.seat]) : null, full: H && others().length > SEATS - 2 ? 1 : null,
      q: H ? others().map((q) => [q.seat, q.seen]) : null, w: H && play ? [ctx.wave, ctx.queue.length, round(ctx.intermission * 10), ctx.kills] : null, f: H && play ? ctx.foes.filter((a) => a.hp > 0).slice(0, 20).map(foeRow) : null,
      dv: ev && typeof ev === "object" ? { id: String(ev.id).slice(0, 24), t: round(num(ev.t, 0, 9999) * 10) / 10 } : null,
    };
    for (const k in o) if (o[k] === undefined) o[k] = null;
    const tight = () => bytes(Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null))); /* oldest news goes first when it gets tight */
    while ((size = tight()) > LIMIT - 150 && o.e.length) o.e = ring = ring.slice(1);
    try { Promise.resolve(r.presence(o)).catch(() => {}); } catch (e) { void e; }
  }

  /* ---------- what the others tell us ---------- */
  function readState(s) {
    if (!Array.isArray(s) || s.length < 16) return null; const E = W.EDGE, f = int(s[9], 0, 127);
    return { x: num(s[0], -E.x * 100, E.x * 100) / 100, z: num(s[1], E.z0 * 100, E.z1 * 100) / 100, yaw: num(s[2], -320, 320) / 100, look: num(s[3], -320, 320) / 100, pitch: num(s[4], -100, 100) / 100, lift: num(s[5], 0, 300) / 100, sp: num(s[6], 0, 90) / 10, mx: num(s[7], -10, 10) / 10, mz: num(s[8], -10, 10, 10) / 10,
      ready: f & 1, sneak: f & 2, dodge: f & 8, ray: f & 16, down: !!(f & 32), over: f & 64, max: num(s[11], 1, 9999, 100), hp: num(s[10], 0, num(s[11], 1, 9999, 100)), gun: guns[s[12]] ? s[12] : 0, blade: blades[s[13]] ? s[13] : 0, reload: num(s[14], 0, 20) / 20, rev: num(s[15], 0, 100) / 100 };
  }
  function readFoes(list) {
    const m = new Map(), E = W.EDGE;
    for (const l of arr(list, 20)) { if (!Array.isArray(l) || !Number.isSafeInteger(l[0]) || !KINDS[l[1]]) continue; const top = int(l[6], 1, 99999, 100); m.set(l[0], { kind: l[1], x: num(l[2], -E.x * 100, E.x * 100) / 100, z: num(l[3], E.z0 * 100, E.z1 * 100) / 100, yaw: num(l[4], -320, 320) / 100, hp: num(l[5], 1, top, 1), max: top, f: int(l[7], 0, 63), tag: typeof l[8] === "string" ? l[8].slice(0, 12) : "" }); }
    return m;
  }
  function meet(id) { if (people.size > 40) for (const [k, q] of people) if (!q.here && !q.body) { people.delete(k); break; } const q = { id, seat: -1, seen: -1, buf: [], snaps: [], at: now(), c: -1, name: "Player", here: true, tokens: 16000, tokAt: now(), n: ++joinN, st: null }; people.set(id, q); return q; }
  function pump() {
    if (!r || busy) return; busy = true;
    try {
      let list; try { list = r.peers(); } catch { return; } if (!Array.isArray(list)) return;
      const t = now(), here = new Set();
      for (const e of list.slice(0, 32)) {
        if (!e || e.isMe || e.sameTab || e.kind !== "viewer" || typeof e.peer !== "string") continue; const p = e.presence; if (!p || typeof p !== "object") continue;
        here.add(e.peer); const q = people.get(e.peer) || meet(e.peer); if (!q.here) { q.here = true; q.goneAt = 0; }
        if (typeof p.c === "number" && isFinite(p.c) && p.c !== q.c) { try { hear(q, p, t); } catch (err) { console.warn("co-op: skipped a message", err); } if (!r) return; }
      }
      for (const q of [...people.values()]) if (q.here && !here.has(q.id) && r.connected?.() !== false) { q.goneAt ||= t; if (q.id !== hostId) leftUs(q); else if (t - q.goneAt > 1500) return over_("The host left the game. You keep the XP you earned."); }
        else if (here.has(q.id)) q.goneAt = 0;
      if (role === "host") seatAll();
    } finally { busy = false; }
  }
  function leftUs(q) { if (q.seat >= 0 && role) { ctx.notify(q.name + " left", 2); } q.here = false; q.seat = -1; bury(q); render(); }
  function seatAll() {
    const free = [1, 2, 3].filter((i) => !others().some((q) => q.seat === i)); let changed = false;
    for (const q of [...people.values()].sort((a, b) => a.n - b.n)) if (q.here && q.seat < 0 && q.v === VERSION && !q.host && free.length) { q.seat = free.shift(); changed = true; if (inRun) ctx.notify(q.name + " joined", 2); }
    if (changed) { render(); beat(true); }
  }
  function hear(q, p, t) {
    /* q.off: their clock against ours at the quickest delivery seen, let go slowly so it can follow */
    const o = t - p.c; q.off = q.off === undefined || o < q.off || o - q.off > 3000 ? o : q.off + (o - q.off) * 0.02; q.c = p.c; q.at = t;
    const nm = clean(p.n) || "Player", fresh = nm !== q.name || q.v !== p.v; q.name = nm; q.v = p.v; q.host = p.host === true; q.rid = typeof p.rid === "number" ? p.rid : 0; q.pet = typeof p.pet === "string" && /^[\w-]{1,24}$/.test(p.pet) ? p.pet : null;
    const st = readState(p.s); if (st) { q.st = st; q.buf.push({ t: p.c, ...st }); if (q.buf.length > 12) q.buf.shift(); }
    if (role === "guest" && q.id === hostId) { hearHost(q, p); if (!r) return; }
    const list = arr(p.e, RING + 4).filter((b) => Array.isArray(b) && Number.isSafeInteger(b[0]) && b[0] >= 0).sort((a, b) => a[0] - b[0]);
    if (q.seen < 0) q.seen = list.length ? list.at(-1)[0] : 0; /* no old news for a newcomer */
    else for (const b of list) { if (b[0] <= q.seen) continue; q.seen = b[0]; for (const e of b.slice(1, 44)) if (Array.isArray(e)) event(q, e); }
    if (role === "guest" && q.id === hostId && inRun && q.run === rid) follow(q, p);
    if (fresh) render();
  }
  function hearHost(q, p) {
    if (p.v !== VERSION) return over_("You and the host have different versions of the game. Both of you, reload the page.");
    const was = seat; seat = -1; for (const q2 of people.values()) q2.seat = -1; q.seat = 0; const me = r.peers().find((e) => e.isMe)?.peer;
    for (const l of arr(p.sl, 3)) if (Array.isArray(l) && Number.isInteger(l[1]) && l[1] > 0 && l[1] < SEATS) { if (l[0] === me) seat = l[1]; else { const o = people.get(l[0]); if (o && o.here && o !== q) o.seat = l[1]; } }
    level = int(p.d, 0, 2, 1); full = p.full === 1; q.run = int(p.run, 0, 1e9); q.ph = p.ph; if (seat !== was) { render(); if (inRun && seat > 0) ctx.scarf.color.set(COLORS[seat]); }
    if (seat < 0) return; const w = arr(p.w, 4);
    if (q.ph === "run" && q.run !== lastRid && q.rid === q.run && w.length === 4) { rid = lastRid = q.run; inRun = true; q.snaps = []; cleared = w[2] > 0 ? int(w[0], 0, 999) : 0; begin({ level, seat, wave: int(w[0], 1, 999, 1), resting: w[2] > 0 }); }
    else if (inRun && q.ph === "over" && q.run === rid) co.lose();
    else if (inRun && !ctx.over && (q.ph === "lobby" || q.run !== rid)) { inRun = false; co.finish(false, "The host ended the run. You keep the XP you earned."); }
  }
  /* a guest keeps step with the host's wave and enemies */
  function follow(q, p) {
    const w = arr(p.w, 4), n = int(w[0], 0, 999), rest = num(w[2], 0, 100) / 10, acks = new Map(arr(p.q, 4).filter(Array.isArray));
    if (!ctx.over && w.length === 4) {
      if (n > ctx.wave) { if (cleared < ctx.wave) { cleared = ctx.wave; co.resupply(); } co.sync({ wave: n - 1, intermission: 0 }); co.beginWave(); }
      else if (rest > 0 && cleared < n) { cleared = n; co.resupply(); }
      co.sync({ left: int(w[1], 0, 200), intermission: rest, kills: int(w[3], 0, 1e6) });
    }
    const m = readFoes(p.f), ack = num(acks.get(seat), 0, 1e12), known = new Map(ctx.foes.map((a) => [a.nid, a])); q.snaps.push({ t: p.c, m }); if (q.snaps.length > 12) q.snaps.shift();
    for (const [id, e] of m) {
      let a = known.get(id);
      if (!a) { if (buried.has(id) || ctx.over) continue; const [kind, look] = KINDS[e.kind]; a = ctx.actor(kind, e.x, e.z, e.max, look); a.nid = id; a.max = e.max; a.yaw = e.yaw; a.owe = []; a.tag = e.tag; a.rise = e.f & 16 ? ctx.rules.rise : 0; co.arrive(a); ctx.run("puppet", a); }
      a.miss = 0; a.owe = a.owe.filter((o) => o[0] > ack); a.hp = a.hp <= 0 ? 0 : max(1, e.hp - a.owe.reduce((s, o) => s + o[1], 0));
    }
    /* gone from the host's list and the news of it was lost */
    for (const a of ctx.foes) if (a.nid !== undefined && a.hp > 0 && !m.has(a.nid) && ++a.miss > 4) { a.theirs = true; buried.add(a.nid); co.fell(a, 40, "torso", {}, V(0, 0, 1), false); }
    const d = p.dv; ctx.sys.deeds?.mirror?.(d && typeof d === "object" && typeof d.id === "string" ? { id: d.id.slice(0, 24), t: num(d.t, 0, 9999) } : null);
  }
  function event(q, e) {
    const [k, ...a] = e, fromHost = q.id === hostId && role === "guest"; if (!inRun || q.rid !== rid || q.seat < 0) return;
    if (k === "h" && role === "host") {
      const t = now(); q.tokens = min(16000, q.tokens + (t - q.tokAt) * 8); q.tokAt = t;
      for (const h of a.slice(0, 20)) { if (!Array.isArray(h)) continue; const f = ctx.foes.find((x) => x.id === h[0] && x.hp > 0), n = num(h[1], 0, 2500); if (!f || !(n > 0) || n > q.tokens) continue; q.tokens -= n;
        const d = num(h[4], -320, 320) / 100, i = int(h[5], 0, 20, 2), fl = int(h[6], 0, 7); ctx.damage(f, n, { by: "mate", seat: q.seat, ally: fl & 4, k: KS[h[2]] || "torso", how: HOWS[h[3]] || undefined, dir: V(-sin(d), 0.08, -cos(d)), i, at: f.body.P[i].clone(), soft: fl & 1, close: !!(fl & 2) }); }
    } else if (k === "k" && fromHost) {
      const f = ctx.foes.find((x) => x.nid === a[0] && x.hp > 0); if (Number.isSafeInteger(a[0])) buried.add(a[0]); if (!f) return; const who = int(a[1], 0, 13), d = num(a[4], -320, 320) / 100, i = int(a[6], 0, 20, 2), fl = int(a[7], 0, 3), mine = who % 10 === seat;
      f.theirs = !mine; co.fell(f, num(a[5], 0, 2500, 40), KS[a[2]] || "torso", { how: HOWS[a[3]] || undefined, i, at: f.body.P[i].clone(), soft: fl & 1, close: !!(fl & 2) }, V(-sin(d), 0.08, -cos(d)), mine && who < 10);
    } else if (k === "u" && fromHost) { if (a[0] === seat) ctx.hurt(num(a[1], 0, 60), V(num(a[2], -3000, 3000) / 100, 0, num(a[3], -3000, 3000) / 100)); }
    else if (k === "z" && fromHost) { if (ctx.hazards.length < 24) ctx.warn(V(num(a[0], -3000, 3000) / 100, 0, num(a[1], -3000, 3000) / 100), num(a[2], 50, 800, 200) / 100, num(a[3], 30, 400, 130) / 100, !!a[4], a[5] === 1 ? "wave" : "strike"); }
    else if (k === "f" && q.body && !q.body.down) fired(q.body, guns[a[0]] || guns[0], arr(a.slice(1), 4).filter(Array.isArray).map((l) => V(num(l[0], -9000, 9000) / 100, num(l[1], 0, 9000) / 100, num(l[2], -9000, 9000) / 100)));
    else if (k === "s" && q.body && !q.body.down) { const b = q.body; b.slash = 0.4; b.combo = int(a[0], 0, 2); b.arc = false; SND.play(blades[b.bi]?.wild ? "star" : "swing", 0.8 * ctx.volOf(b.p), ctx.panOf(b.p)); }
  }

  /* ---------- hooks the rules call ---------- */
  Object.assign(api, {
    crew: () => 1 + others().length,
    hit(a, n, k, o, by) { const h = hits.get(a.nid) || { n: 0, top: 0 }, d = o.dir || V(0, 0, 1); h.n += n; if (n >= h.top) Object.assign(h, { top: n, k, how: o.how || "", a: atan2(-d.x, -d.z), i: o.i ?? 2, f: (o.soft ? 1 : 0) | (o.close ? 2 : 0) | (by ? 0 : 4) }); hits.set(a.nid, h); const last = a.owe.at(-1); if (last?.[0] === seq + 1) last[1] += n; else a.owe.push([seq + 1, n]); },
    fell(a, n, k, o, dir, by) { if (role !== "host") return; const s = o.by === "mate" ? o.seat + (o.ally ? 10 : 0) : by ? 0 : 10; a.theirs = s % 10 !== 0; send("k", a.id, s, KS.indexOf(k), max(0, HOWS.indexOf(o.how || "")), ang(atan2(-dir.x, -dir.z)), min(2500, n), o.i ?? 2, (o.soft ? 1 : 0) | (o.close ? 2 : 0)); },
    hurtMate(t, n, from) { if (role === "host") send("u", t.seat, round(n), cm(from.x), cm(from.z)); },
    warned(p, rad, delay, blue, type) { if (role === "host") send("z", cm(p.x), cm(p.z), cm(rad), cm(delay), blue ? 1 : 0, type === "wave" ? 1 : 0); },
    shot(gun, ends) { send("f", guns.indexOf(gun), ...ends.map((p) => [cm(p.x), cm(p.y), cm(p.z)])); },
    swing(combo) { send("s", combo % 3); },
    puppets, quit,
  });

  /* ---------- drawing the others ---------- */
  /* where something was a moment ago: two samples around it and how far between. Runs on a little when news is late */
  function between(buf, off) { if (!buf.length) return null; const at = now() - off - BEHIND; let i = buf.length - 2; while (i > 0 && buf[i].t > at) i--; if (i < 0) return [buf[0], buf[0], 0]; const a = buf[i], b = buf[i + 1], g = max(1, b.t - a.t); return [a, b, clampf((at - a.t) / g, 0, 1 + 120 / g)]; }
  const mix = (a, b, k) => a + (b - a) * k, turnTo = (a, b, k) => wrap(a + wrap(b - a) * k);
  function puppets(dt) {
    const q = host(), s = q && between(q.snaps, q.off || 0);
    for (const a of ctx.foes) {
      if (a.hp <= 0) continue; if (a.nid === undefined) { a.hp = 0; ctx.gone(a); continue; } /* something spawned here by mistake: only the host makes enemies */
      const A = s?.[0].m.get(a.nid), B = s?.[1].m.get(a.nid), e = B || A, x0 = a.p.x, z0 = a.p.z; a.cd -= dt; a.stun -= dt;
      if (e) { if (A && B) { const k = s[2]; a.p.x = mix(A.x, B.x, k); a.p.z = mix(A.z, B.z, k); a.yaw = turnTo(A.yaw, B.yaw, k); } else { a.p.x = e.x; a.p.z = e.z; a.yaw = e.yaw; } act(a, e.f, dt); }
      a.sp = damp(a.sp, min(8, hypot(a.p.x - x0, a.p.z - z0) / max(dt, 0.001)), 9, dt); if (!ctx.player.down) co.apart(a, ctx.player); ctx.show(a, dt);
    }
  }
  function act(a, f, dt) {
    const was = a.fl || 0; a.fl = f;
    if (f & 1) { if (!(was & 1)) { a.struck = false; a.wind = a.windMax = (a.big ? 0.85 : 0.6) * ctx.rules.wind; } else a.wind = max(0.02, a.wind - dt); } else { if (was & 1 && !(f & 32)) { a.struck = true; a.cd = 0.95; SND.play("swing", 0.5 * ctx.volOf(a.p), ctx.panOf(a.p)); } a.wind = 0; }
    if (f & 2) a.slamT = was & 2 ? max(0.02, a.slamT - dt) : 1.3; else { if (was & 2) a.slamR = 1; a.slamT = 0; }
    a.cast = f & 4 ? 1 : 0; if (f & 8 && !a.enraged) { a.enraged = true; a.body.u.uGlow.value = 2; ctx.notify("It calls for more", 2); SND.play("roar", 1); } if (!(f & 16)) a.rise = 0; if (f & 32) a.stun = max(a.stun, 0.05);
  }
  const collar = new T.TorusGeometry(0.082, 0.024, 6, 14).rotateX(PI / 2);
  function body(q) {
    const s = q.st, b = ctx.actor("scout", s.x, s.z, 100); Object.assign(b, { mate: true, who: q, seat: q.seat, yaw: s.yaw, max: s.max, hp: max(1, s.hp), gi: -1, bi: -1, arms: {}, name: q.name }); b.body.u.uBlood.value = 0;
    const m = new T.MeshStandardMaterial({ roughness: 0.88, side: T.DoubleSide }), tail = new T.Mesh(new T.PlaneGeometry(0.1, 0.6, 1, 6), m), ringM = new T.Mesh(collar, m); tail.frustumCulled = false; tail.castShadow = true; b.scarf = { m, tail, ringM }; scene.add(tail, ringM);
    b.tagEl = document.createElement("div"); $("tags").append(b.tagEl); q.body = b; mates.push(b); paint(q); return b;
  }
  function paint(q) { const b = q.body; if (!b) return; b.seat = q.seat; b.scarf.m.color.set(COLORS[q.seat] || "#fff"); b.tagEl.style.color = COLORS[q.seat] || "#fff"; }
  function bury(q) { const b = q.body; if (!b) return; q.body = null; const i = mates.indexOf(b); if (i >= 0) mates.splice(i, 1); for (const w of Object.values(b.arms)) scene.remove(w); b.gun = null; ctx.gone(b); scene.remove(b.scarf.tail, b.scarf.ringM); b.scarf.tail.geometry.dispose(); b.scarf.m.dispose(); b.tagEl.remove(); unpet(b); }
  function unpet(b) { if (b.pet) { try { b.pet.free?.(); } catch {} b.pet.group?.removeFromParent?.(); } b.pet = null; b.petId = null; }
  function dress(b, s) {
    if (b.gi !== s.gun) { b.gi = s.gun; if (b.gun) b.gun.visible = false; const id = guns[s.gun].id; if (!b.arms[id]) scene.add((b.arms[id] = ctx.weapon(id))); b.gun = b.arms[id]; b.gid = id; }
    if (b.bi !== s.blade) { b.bi = s.blade; if (b.sword) b.sword.visible = false; const id = blades[s.blade].id; if (!b.arms[id]) scene.add((b.arms[id] = ctx.weapon(id))); b.sword = b.arms[id]; b.sword.visible = false; }
    const want = b.who.pet, pets = ctx.sys.pets; if (want !== b.petId && pets?.make) { unpet(b); b.petId = want; const ids = pets.ids; if (want && (!Array.isArray(ids) || ids.some((i) => (i?.id ?? i) === want))) try { b.pet = pets.make(want); if (b.pet?.group && !b.pet.group.parent) scene.add(b.pet.group); } catch (e) { b.pet = null; console.warn("co-op: pet", e); } }
  }
  function friend(q, dt) {
    const s = between(q.buf, q.off || 0); if (!s) return; const b = q.body || body(q), [A, B, k] = s, n = k > 0.5 ? B : A;
    b.away = now() - q.at > AWAY; b.seat = q.seat; b.name = q.name; dress(b, n); b.p.set(mix(A.x, B.x, k), 0, mix(A.z, B.z, k)); b.yaw = turnTo(A.yaw, B.yaw, k); b.max = q.st.max; b.hp = q.st.down ? 0 : max(1, q.st.hp);
    if (q.st.down && !b.down) { b.down = true; b.slash = 0; b.fall = new Fall(b.body, V(sin(b.yaw), 0.5, cos(b.yaw)), W.block); SND.play("hurt", ctx.volOf(b.p)); ctx.notify(q.name + " is down", 2.5); }
    if (!q.st.down && b.down) { b.down = false; b.fall = null; }
    const g = b.gun; g.visible = !b.down;
    if (b.down) { b.fall.step(dt); co.see(b.body, b.p); b.sword.visible = false; }
    else {
      const look = turnTo(A.look, B.look, k); b.lift = max(0, mix(A.lift, B.lift, k)); b.sp = b.away ? 0 : damp(b.sp, n.sp, 14, dt); b.mx = n.mx; b.mz = n.mz; b.ready = !!n.ready && !(b.slash > 0); b.sneak = !!n.sneak; b.reloadT = n.reload; b.aimY = clampf(wrap(look - b.yaw), -0.9, 0.9); b.aimP = mix(A.pitch, B.pitch, k) + 0.02; b.lookY = clampf(wrap(look - b.yaw), -1, 1) * 0.6; b.look = -b.aimP * 0.4;
      if (n.dodge && !b.rolling) b.dodgeT = 0.39; b.rolling = !!n.dodge; b.slash = max(0, b.slash || 0); ctx.show(b, dt);
      const cut = b.slash > 0 && b.bladeD; b.sword.visible = !!cut;
      if (cut) { ctx.wield(b, b.sword); if (blades[b.bi].wild && !b.arc && b.slash < 0.26) { b.arc = true; const c = b.combo; FX.throwArc(V(b.p.x - sin(b.yaw) * 0.9, 1.18, b.p.z - cos(b.yaw) * 0.9), b.yaw, 0, c === 2 ? 1.35 : c ? 0.35 : -0.45, (w) => { const o = w.m.position; if (W.block(o.x, o.z, 0.02, o.y)) w.dead = true; }); } }
      if (n.ray && !b.away && guns[b.gi].beam) { const m = co.muzzle(g), d = V(-sin(look) * cos(b.aimP), sin(b.aimP), -cos(look) * cos(b.aimP)); let l = W.rayWorld(m, d, 40); for (const a of ctx.foes) { const o = a.p.clone().setY(1.1).sub(m), t = o.dot(d); if (t > 0 && t < l && o.lengthSq() - t * t < 0.4) l = t; } const end = m.clone().addScaledVector(d, l); FX.beam(m, end, 0.15, [0.35, 2.6, 0.6], 0.02, true); if (Math.random() < 0.4) { FX.bolt(m, end, [0.3, 2.2, 0.5], 0.045); FX.sparks(end, V(0, 0.6, 0), 2, [1, 7, 1.6], 3); } }
    }
    drape(b); try { b.pet?.update?.(dt, b.p, b.yaw, b.sp); } catch (e) { unpet(b); b.petId = q.pet; console.warn("co-op: pet", e); }
  }
  /* a scarf in the player's colour: round the neck and down the back */
  function drape(b) {
    const { tail, ringM } = b.scarf, B = b.body, at = B.at(2, 0.06, 1.46, -0.125, V()), back = V(0, 0, -1).applyQuaternion(B.Q[2]), side = V(1, 0, 0).applyQuaternion(B.Q[2]), A = tail.geometry.attributes.position, t = ctx.time + b.seed; B.at(3, 0, 1.468, -0.03, ringM.position); ringM.quaternion.copy(B.Q[3]);
    for (let i = 0; i < 7; i++) { const u = i / 6, w = 0.04 + u * 0.035, o = 0.02 + u * (0.05 + min(6, b.sp) * 0.055) + sin(t * 6 - i) * 0.02 * u; for (let j = 0; j < 2; j++) { const s = (j ? w : -w) + sin(t * 3 + i * 0.7) * 0.02 * u; A.setXYZ(i * 2 + j, at.x + back.x * o + side.x * s, max(0.04, at.y - u * 0.52 + back.y * o), at.z + back.z * o + side.z * s); } } A.needsUpdate = true; tail.geometry.computeVertexNormals();
  }
  function fired(b, gun, ends) {
    if (!ends.length || !b.gun) return; const m = co.muzzle(b.gun), dir = ends[0].clone().sub(m).normalize(), v = ctx.volOf(b.p) * 0.85, pan = ctx.panOf(b.p); b.rec = gun.kick; b.ready = true;
    if (gun.charge) { FX.flash(m, dir, [14, 6, 1.4], 1.9); FX.beam(m, ends[0], 0.2, [6, 2.3, 0.45], 0.5); FX.bolt(m, ends[0], [6, 2.3, 0.45], 0.09); FX.sparks(ends[0], V(0, 1, 0), 16, [6, 2.3, 0.45], 5); SND.play("judgment", v, pan); return; }
    FX.flash(m, dir, [10, 5.4, 1.9], gun.pellets ? 1.5 : 1); FX.smoke(m, dir, gun.smoke * 0.7); for (const e of ends) FX.beam(m.clone().addScaledVector(dir, 0.6), e, 0.022, [1.6, 1.2, 0.7], 0.07); SND.play(gun.pellets ? "shotgun" : gun.side ? "pistol" : "musket", v, pan);
  }

  /* ---------- one step ---------- */
  function always(dt) {
    if (!r || !inRun) return; pump(); if (!r || !inRun) return;
    for (const q of people.values()) { const on = q.here && q.seat >= 0 && q.rid === rid && q.st; if (on) friend(q, dt); else if (q.body) bury(q); }
    const p = ctx.player, near = mates.some((m) => ctx.stands(m) && hypot(m.p.x - p.p.x, m.p.z - p.p.z) < REACH);
    if (!p.down || ctx.over) rev = 0; else if (near) { rev += dt; if (rev >= HELP) { rev = 0; co.getUp(0.4); } } else rev = max(0, rev - dt * 0.5);
    if (role === "host" && p.down && !ctx.over && !mates.some(ctx.stands)) { phase = "over"; co.lose(); }
    if (role === "guest" && now() - host().at > LOST) { over_("The host has been gone too long. You keep the XP you earned."); return; }
    beat();
  }
  const quiet = () => role === "guest" && inRun && now() - (host()?.at ?? 0) > QUIET;
  function hud() {
    const box = $("squad"), list = inRun ? others().sort((a, b) => a.seat - b.seat) : []; box.hidden = !list.length;
    while (box.children.length > list.length) box.lastChild.remove(); while (box.children.length < list.length) { const d = document.createElement("div"), n = document.createElement("span"), b = document.createElement("span"); b.className = "bar"; b.append(document.createElement("b")); d.append(n, b); box.append(d); }
    list.forEach((q, i) => { const d = box.children[i], s = q.st, down = s?.down, k = !s || down ? 0 : s.hp / s.max, text = q.name + (!q.body ? " · joining" : down ? " · down" : q.body.away ? " · away" : ""); if (d.firstChild.textContent !== text) d.firstChild.textContent = text; d.className = down ? "down" : ""; d.firstChild.style.color = down ? "" : COLORS[q.seat]; d.lastChild.firstChild.style.width = clampf(k, 0, 1) * 100 + "%"; });
    const p = ctx.player, help = !p.down && mates.find((m) => m.down && hypot(m.p.x - p.p.x, m.p.z - p.p.z) < REACH), e = $("downed"); let t = "", s = "", k = -1;
    if (inRun && !ctx.over) { if (quiet()) { t = "Waiting for the host"; s = "Their game has gone quiet."; } else if (p.down) { t = "You are down"; s = rev > 0 ? "Hold on, help is here." : "A teammate can stand by you for 3 seconds, or you return when the wave is cleared."; k = rev / HELP; } else if (help) { t = "Helping " + help.name; s = "Stay close."; k = help.who.st.rev; } }
    e.hidden = !t; if (t) { const [a, b, c] = e.children; if (a.textContent !== t) a.textContent = t; if (b.textContent !== s) b.textContent = s; c.hidden = k < 0; c.firstChild.style.width = max(0, k) * 100 + "%"; }
  }
  /* names over heads, and a marker that stays on screen for a friend who is down */
  const v3 = V();
  function view() {
    if (!inRun) return; const w = innerWidth, h = innerHeight, cam = ctx.cam;
    for (const b of mates) {
      const e = b.tagEl, d = hypot(b.p.x - ctx.player.p.x, b.p.z - ctx.player.p.z); v3.set(b.p.x, b.down ? 0.9 : 2.0 + (b.lift || 0) - (b.crouch || 0), b.p.z).applyMatrix4(cam.matrixWorldInverse); const front = v3.z < -0.1; v3.applyMatrix4(cam.projectionMatrix);
      let x = (v3.x * 0.5 + 0.5) * w, y = (0.5 - v3.y * 0.5) * h; const off = !front || x < 0 || x > w || y < 0 || y > h, cls = b.down ? "down" : ""; if (e.className !== cls) e.className = cls;
      if (b.down) { if (!front) { x = v3.x > 0 ? 0 : w; y = h * 0.4; } const half = e.offsetWidth / 2 + 8; x = clampf(x, half, w - half); y = clampf(y, h * 0.26, h * 0.56); }
      e.hidden = !b.down && (off || d > 45); if (e.hidden) continue; const t = b.down ? (off && x < w / 2 ? "‹ " : "") + b.name + " is down · " + round(d) + " m" + (off && x >= w / 2 ? " ›" : "") : b.name + (b.away ? " (away)" : ""); if (e.textContent !== t) e.textContent = t; e.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) translate(-50%,-100%)";
    }
  }
  const strip = () => { for (const q of people.values()) bury(q); $("squad").hidden = $("downed").hidden = true; $("tags").replaceChildren(); };
  function begin(party) { co.closeKit(); $("party").hidden = true; co.start("outbreak", party); ctx.scarf.color.set(COLORS[party.seat]); rev = 0; if (role === "guest") ctx.notify("You are in the game with " + (host()?.name || "the host"), 2.5); }
  function end() { if (!inRun) return; inRun = false; if (role === "host") phase = "lobby"; strip(); render(); beat(true); }

  /* ---------- the co-op screen ---------- */
  function quit(text = "") {
    if (r) { try { clean_(); r.leave?.(); } catch {} } r = null; setRole(null); inRun = false; phase = "lobby"; hostId = code = ""; ring = []; pending = []; hits.clear(); strip(); people.clear(); full = false; seat = 0; note = text; ctx.scarf.color.set(0x7a1410); render();
  }
  /* it is over and here is why. Ends a run if there is one */
  function over_(text) { const live = inRun; quit(text); if (live) co.finish(false, text); else if (!$("party").hidden) render(); }
  const say = (t) => { note = t; render(); };
  const NOPE = "Co-op needs the game opened from its Claude page while you are signed in. A friend also needs the owner to share it with them.";
  let working = false;
  async function enter(c) {
    room ||= await transport(); if (!room) throw NOPE; let q; try { q = await room.join("ash-" + c.toLowerCase()); } catch (e) { console.warn("co-op: join", e); throw "Could not open the room. Check your connection and try again."; }
    r = q; people.clear(); ring = []; pending = []; code = c; sentAt = -1e9; const un = r.onPeers?.(() => { if (!inRun) pump(); }, (e) => console.warn("co-op:", e)); clean_ = typeof un === "function" ? un : () => {};
  }
  const pause = (ms) => new Promise((f) => setTimeout(f, ms)), hosts = () => (r ? r.peers() : []).filter((e) => e && !e.isMe && e.kind === "viewer" && e.presence?.host === true).sort((a, b) => num(a.presence.t, 0, 1e15, 1e15) - num(b.presence.t, 0, 1e15, 1e15));
  async function task(f) { if (working) return; working = true; render(); try { await f(); } catch (e) { quit(typeof e === "string" ? e : "Something went wrong. Try again."); if (typeof e !== "string") console.warn("co-op:", e); } working = false; render(); }
  const hostGame = () => task(async () => {
    SND.start(); quit(); note = "Opening a room…"; render();
    for (let i = 0; i < 4; i++) { await enter(Array.from({ length: 4 }, () => LETTERS[(Math.random() * LETTERS.length) | 0]).join("")); await pause(500); if (!hosts().length) { claim = Date.now(); hostId = ""; seat = 0; phase = "lobby"; setRole("host"); note = ""; beat(true); return; } clean_(); r.leave?.(); r = null; }
    throw "Could not find a free code. Try again.";
  });
  const joinGame = (text) => task(async () => {
    const c = String(text).toUpperCase().replace(/[^A-Z]/g, ""); SND.start(); if (c.length !== 4) throw "A code has four letters."; quit(); note = "Looking for " + c + "…"; render(); await enter(c); let h; beat(true);
    for (let i = 0; i < 70 && !(h = hosts()[0]); i++) await pause(100); if (!h) throw "No game with the code " + c + ". Check the letters, and that the host still has it open.";
    if (h.presence.v !== VERSION) throw "You and the host have different versions of the game. Both of you, reload the page.";
    hostId = h.peer; seat = -1; lastRid = 0; meet(hostId); setRole("guest"); note = ""; pump(); for (let i = 0; i < 50 && role && seat < 0; i++) await pause(100); if (role && seat < 0) throw full ? "That game is full. Four can play." : "The host did not answer. Try again.";
  });
  function startGame() { if (role !== "host" || inRun) return; SND.start(); level = [0, 1, 2].includes(P.outbreakDifficulty) ? P.outbreakDifficulty : 1; rid = max(rid + 1, (Date.now() / 1000) % 1e8 | 0); phase = "run"; inRun = true; begin({ level, seat: 0, wave: 1 }); beat(true); }
  function render() {
    const on = !!role, H = role === "host"; $("pdoor").hidden = on; $("plobby").hidden = !on; for (const id of ["phost", "pjoin"]) $(id).disabled = working; $("coop").textContent = on ? "Co-op · " + code : "Co-op"; $("pnote").textContent = note; if (!on) return;
    $("pbig").textContent = code; $("ptell").textContent = H ? (inRun ? "Friends can still join with this code." : "Give this code to your friends. They open the game, tap Co-op and type it in.") : inRun ? "You are in this game." : "Waiting for " + (host()?.name || "the host") + " to start.";
    const rows = [[myName() + "", seat, "you" + (H ? ", host" : "")], ...others().map((q) => [q.name, q.seat, q.seat ? "" : "host"])].sort((a, b) => a[1] - b[1]);
    $("plist").replaceChildren(...rows.map(([n, s, x]) => { const l = document.createElement("li"), t = document.createElement("small"); l.style.borderColor = COLORS[s] || "#888"; t.textContent = x; l.append(n, t); return l; }));
    $("pstart").hidden = $("plevel").hidden = !H || inRun; $("plevel").textContent = "Difficulty: " + $("outbreakDifficulty").textContent; $("pleave").hidden = inRun;
  }
  /* parked: unfinished testing. Open the game with ?coop=1 to work on it */
  $("coop").hidden = !(self.ASH_LOCAL || new URLSearchParams(location.search).has("coop")); $("pname").value = clean(P.net?.name);
  $("coop").onclick = () => { $("party").hidden = false; if (!role) note = ""; render(); if (!role && !room) { note = "Looking for the co-op service…"; render(); transport().then((t) => { room = t; if (!role && !working) say(t ? "" : NOPE); }); } };
  $("pclose").onclick = () => ($("party").hidden = true);
  $("pname").onchange = () => { const n = clean($("pname").value); $("pname").value = n; P.net = { ...(P.net && typeof P.net === "object" ? P.net : {}), name: n }; ctx.save(); };
  $("phost").onclick = hostGame; $("pjoin").onclick = () => joinGame($("pcode").value); $("pstart").onclick = startGame; $("pleave").onclick = () => quit(); $("plevel").onclick = () => { $("outbreakDifficulty").click(); render(); };
  $("party").onkeydown = (e) => { e.stopPropagation(); if (e.key === "Escape") $("pclose").click(); if (e.key === "Enter" && e.target.id === "pcode") $("pjoin").click(); };
  setInterval(() => { if (r && !inRun) { pump(); beat(); if (role === "guest" && now() - (host()?.at ?? now()) > LOST) over_("The host has gone."); } }, 100);

  /* keeps the getters live, which Object.assign would not */
  const live = (o) => Object.defineProperties(api, Object.getOwnPropertyDescriptors(o));
  return live({
    always, hud, view, end, clear() { strip(); buried.clear(); hits.clear(); cleared = role === "guest" ? cleared : 0; },
    get code() { return code; }, get seat() { return seat; }, get bytes() { return size; }, get phase() { return phase; },
    /* for the tests */
    test: { hostGame, joinGame, startGame, people, send, localRoom, get r() { return r; }, get inRun() { return inRun; }, get rev() { return rev; } },
  });
}
