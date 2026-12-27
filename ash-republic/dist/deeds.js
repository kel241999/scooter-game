/* deeds: challenges (daily, weekly, lifetime) and the events that break up an Outbreak run.
   Progress lives in P.deeds:
   { n: { metric: count }, got: { lifetimeId: steps claimed }, days: { "2026-12-26": { n, got } }, weeks: { monday: { n, got } }, pet: 1 while one is owed }
   Targets are never saved. They follow from the date, so a damaged save cannot change them. */
import { T, hook, sun, Q } from "./engine.js";
const { PI, min, max, hypot, atan2, cos, sin, random } = Math;

/* ---------- what can be asked ----------
   group: two challenges on the same day never share one. best: keeps the highest value, not a sum. */
const POOL = [
  { id: "kills", group: "undead", name: "Night watch", text: "Put down # undead", day: [25, 35, 45], week: 250 },
  { id: "runner", group: "undead", name: "Quick feet", text: "Put down # runners", day: [6, 9, 12], week: 70 },
  { id: "head", group: "aim", name: "Steady hand", text: "Land # headshot kills", day: [10, 14, 18], week: 100 },
  { id: "far", group: "aim", name: "Long view", text: "Put down # enemies from over 12 m away", day: [6, 9, 12], week: 60 },
  { id: "iron", group: "aim", name: "Plain iron", text: "Put down # enemies with ordinary guns", day: [15, 20, 25], week: 140 },
  { id: "blade", group: "blade", name: "Cold steel", text: "Put down # enemies with a blade", day: [8, 11, 14], week: 80 },
  { id: "close", group: "blade", name: "Arm’s length", text: "Put down # enemies within 4 m", day: [10, 14, 18], week: 100 },
  { id: "judgment", group: "strange", name: "Ember rifle", text: "Put down # enemies with Judgment", day: [8, 11, 14], week: 80 },
  { id: "boss", group: "boss", name: "Big game", text: "Bring down # bosses", one: "Bring down a boss", day: [1, 2], week: 7 },
  { id: "waves", group: "waves", name: "Hold till dawn", text: "Clear # waves", day: [4, 5, 6], week: 28 },
  { id: "wave", group: "waves", name: "One long night", text: "Clear wave # in one run", day: [3, 4, 5], week: 7, best: 1 },
  { id: "clean", group: "clean", name: "Untouched", text: "Clear # waves without being hit", one: "Clear a wave without being hit", day: [1, 2], week: 6 },
  { id: "streak", group: "clean", name: "Clear head", text: "Put down # enemies in a row without being hit", day: [8, 12, 15], week: 25, best: 1 },
  { id: "found", group: "finds", name: "Waste nothing", text: "Pick up # things", day: [8, 12, 15], week: 80 },
  { id: "events", group: "events", name: "Answer the call", text: "See # Outbreak events through", one: "See an Outbreak event through", day: [1, 2], week: 7 },
  { id: "freed", group: "campaign", name: "Open the gate", text: "Free Ruth and Eli # times", one: "Free Ruth and Eli", day: [1], week: 3 },
  { id: "guards", group: "campaign", name: "Off the road", text: "Put down # of Vale’s men", day: [3, 4, 6], week: 18 },
  { id: "quiet", group: "quiet", name: "Soft step", text: "Put down # enemies while sneaking", day: [3, 5, 7], week: 30 },
];
const DAY_PAY = { xp: 60, scrap: 15 }, WEEK_PAY = { xp: 200, ember: 3, item: 1 };
const STEPS = ["Bronze", "Silver", "Gold"], STEP_PAY = [{ xp: 50, scrap: 20 }, { xp: 125, scrap: 50, ember: 1 }, { xp: 300, scrap: 100, ember: 3 }];
const LIFE = [
  { id: "kills", name: "The long night", text: "Put down # undead", steps: [100, 500, 2000] },
  { id: "head", name: "Marksman", text: "Land # headshot kills", steps: [50, 250, 1000] },
  { id: "blade", name: "Bladework", text: "Put down # enemies with a blade", steps: [40, 200, 800] },
  { id: "judgment", name: "Judgment", text: "Put down # enemies with Judgment", steps: [40, 200, 800] },
  { id: "ray", name: "Lazarus ray", text: "Turn # enemies to ash with the ray", steps: [25, 150, 600] },
  { id: "star", name: "North Star", text: "Put down # enemies with the North Star", steps: [25, 150, 600] },
  { id: "wave", name: "Deep in the night", text: "Clear wave # in Outbreak", steps: [5, 10, 15], best: 1 },
  { id: "boss", name: "Giant killer", text: "Bring down # bosses", steps: [3, 15, 50] },
  { id: "clean", name: "Not a scratch", text: "Clear # waves without being hit", steps: [3, 12, 40] },
  { id: "events", name: "First to answer", text: "See # Outbreak events through", steps: [3, 20, 75] },
  { id: "chest", name: "Lock and lid", text: "Open # chests", steps: [5, 25, 80] },
  { id: "gear", name: "Well equipped", text: "Find # pieces of gear", steps: [5, 25, 100] },
  { id: "upgrade", name: "Gunsmith", text: "Upgrade your guns # times", steps: [3, 10, 25] },
  { id: "won", name: "Every name", text: "Finish the campaign # times", one: "Finish the campaign", steps: [1, 5, 15] },
  { id: "hard", name: "No easy road", text: "Finish the campaign on Hard # times", one: "Finish the campaign on Hard", steps: [1, 3, 6], pet: 0 },
];
const PET = "raven";
const METRICS = [...new Set([...POOL, ...LIFE].map((q) => q.id))], BEST = new Set([...POOL, ...LIFE].filter((q) => q.best).map((q) => q.id));
const say = (q, n) => n === 1 && q.one ? q.one : q.text.replace("#", n.toLocaleString("en-US"));

/* ---------- dates: local days, weeks start on Monday ---------- */
const two = (n) => String(n).padStart(2, "0"), keyOf = (d) => d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
const dateOf = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); };
const monday = (key) => { const d = dateOf(key); return keyOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7)); };
const realDay = (key) => /^\d{4}-\d\d-\d\d$/.test(key) && keyOf(dateOf(key)) === key;
/* the same text always gives the same numbers */
function dice(text) {
  let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const weekPicks = {}, dayPicks = {};
function pickWeek(key) { return weekPicks[key] ??= ((r) => { const q = POOL[(r() * POOL.length) | 0]; return [{ q, goal: q.week }]; })(dice("week " + key)); }
function pickDay(key) {
  return dayPicks[key] ??= ((r) => {
    const used = new Set([pickWeek(monday(key))[0].q.group]), out = [];
    while (out.length < 3) { const q = POOL[(r() * POOL.length) | 0]; if (used.has(q.group)) continue; used.add(q.group); out.push({ q, goal: q.day[(r() * q.day.length) | 0] }); }
    return out;
  })(dice("day " + key));
}

/* ---------- events ---------- */
const EVENTS = {
  supply: { name: "Supply drop", text: "Hold by the crate", time: 35, hold: 5, radius: 3, color: [2.2, 1.5, 0.6] },
  bloodmoon: { name: "Blood moon", text: "More runners, double XP", time: 40 },
  bounty: { name: "Bounty", text: "Put down the marked one", time: 40 },
  stand: { name: "Hold the ground", text: "Stay in the circle", time: 35, hold: 12, radius: 3.6, color: [0.9, 1.7, 1.5] },
  fog: { name: "Dead air", text: "They slow down. Aim for the head", time: 35 },
};
const OPEN = 3600; /* the campaign bounty has no limit: it starts here and shows no clock */

const CSS = `
  #open { position: relative; }
  #open.dd-ready::after { content: attr(data-deeds); position: absolute; right: 8px; top: 50%; transform: translateY(-50%); min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px; background: var(--gold); color: #221410; font: 700 12px/20px system-ui, Arial, sans-serif; text-align: center; pointer-events: none; }
  #hud #event { padding: 4px 11px 5px; line-height: 1.32; max-width: 92vw; }
  #event .dd-name { color: #fff3d8; font-weight: 700; } #event .dd-time { margin-left: 7px; font-variant-numeric: tabular-nums; } #event .dd-far { margin-left: 7px; }
  #event .dd-hold { display: block; height: 3px; margin-top: 4px; background: #000a; } #event .dd-hold b { display: block; height: 100%; width: 0; background: var(--gold); }
  @media (orientation: portrait) { #hud:has(#squad:not([hidden])) #event { left: calc(20px + var(--l)); transform: none; max-width: calc(100vw - 184px); white-space: normal; text-align: left; } }
  #list .dd-card { display: flex; flex-direction: column; gap: 5px; padding: 12px 14px; background: #10191cea; border: 1px solid #eed6a340; border-radius: 3px; }
  #list .dd-card.dd-now { border-color: var(--gold); background: #2a2117; } #list .dd-card.dd-old { opacity: 0.6; }
  #list .dd-top { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; } #list .dd-card span { margin-top: 0; }
  #list .dd-bar { height: 5px; background: #000a; box-shadow: 0 0 0 1px #eed6a333; } #list .dd-bar b { display: block; height: 100%; background: var(--gold); }
  #list .dd-num { font: 500 12.5px system-ui, Arial, sans-serif; color: #ded5c7; white-space: nowrap; } #list .dd-pay { font: 500 12.5px system-ui, Arial, sans-serif; }
  #list button.dd-claim { margin-top: 4px; padding: 10px 14px; min-height: 44px; display: block; text-align: center; font: 600 14px system-ui, Arial, sans-serif; background: #e9c898; color: #221410; } #list button.dd-claim[disabled] { opacity: 0.5; }
`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export function createDeeds(ctx) {
  const { scene, V, $, W, FX, SND, U } = ctx;
  document.head.append(el("style", "", CSS));

  /* ---------- saved progress ---------- */
  let clock = () => new Date(), good = null, dirty = 0;
  const obj = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {}, whole = (v, top = 1e8) => typeof v === "number" && v > 0 ? min(top, Math.floor(v)) : 0;
  const today = () => { let d; try { d = clock(); } catch {} return keyOf(d instanceof Date && d.getTime() === d.getTime() ? d : new Date()); };
  const counts = () => !ctx.inTrial() && ctx.mode !== "range";
  function record(raw, picks) { const r = { n: {}, got: {} }, a = obj(raw); for (const { q } of picks) { r.n[q.id] = whole(obj(a.n)[q.id]); if (obj(a.got)[q.id] === 1) r.got[q.id] = 1; } return r; }
  /* read fresh each time. Only rebuilt when the saved object is not the one checked last */
  function state() {
    if (good && ctx.P.deeds === good) return good;
    const raw = obj(ctx.P.deeds), s = { n: {}, got: {}, days: {}, weeks: {}, pet: raw.pet === 1 ? 1 : 0 };
    for (const m of METRICS) s.n[m] = whole(obj(raw.n)[m]);
    s.n.wave = max(s.n.wave, whole(ctx.P.best));
    for (const q of LIFE) s.got[q.id] = whole(obj(raw.got)[q.id], 3);
    for (const key of Object.keys(obj(raw.days))) if (realDay(key)) s.days[key] = record(raw.days[key], pickDay(key));
    for (const key of Object.keys(obj(raw.weeks))) if (realDay(key) && monday(key) === key) s.weeks[key] = record(raw.weeks[key], pickWeek(key));
    return (ctx.P.deeds = good = s);
  }
  const owed = (r, picks) => picks.some(({ q, goal }) => r.n[q.id] >= goal && !r.got[q.id]);
  /* days are kept by date, so a clock set back finds the old day as it was left, already claimed or not */
  function open(all, key, picks, keep) {
    if (!all[key]) { all[key] = record(null, picks(key)); const old = Object.keys(all).filter((k) => k !== key).sort().reverse(), dull = old.filter((k) => !owed(all[k], picks(k))); for (const k of [...dull.slice(keep), ...old.slice(60)]) delete all[k]; }
    return all[key];
  }
  const dayNow = (s, key = today()) => open(s.days, key, pickDay, 14), weekNow = (s, key = monday(today())) => open(s.weeks, key, pickWeek, 6);
  function store() { dirty = 0; ctx.save(); }

  /* ---------- counting ---------- */
  let notes = [], noteT = 0;
  function count(m, v = 1) {
    if (!counts() || !(v > 0)) return;
    const s = state(), key = today(), add = (o) => { const was = o.n[m]; o.n[m] = BEST.has(m) ? max(was, v) : was + v; return was; };
    dirty ||= 5;
    const was = add(s), q = LIFE.find((g) => g.id === m);
    if (q) q.steps.forEach((goal, i) => { if (was < goal && s.n[m] >= goal) done(STEPS[i] + ", " + q.name); });
    for (const [r, picks] of [[dayNow(s, key), pickDay(key)], [weekNow(s, monday(key)), pickWeek(monday(key))]])
      for (const p of picks) if (p.q.id === m) { const o = add(r); if (o < p.goal && r.n[m] >= p.goal) done(p.q.name); }
  }
  function done(name) { notes.push(name); noteT = max(noteT, 0.9); dirty = 0.01; badge(); }
  function tellNotes(dt) { if (!notes.length || (noteT -= dt) > 0) return; ctx.notify("Challenge done: " + notes.splice(0, 2).join("; ") + "\nYour reward is in the armory.", 2.8); SND.play("gain"); noteT = 3; }

  /* ---------- rewards ---------- */
  const petId = () => { const ids = ctx.sys.pets?.ids; return !Array.isArray(ids) || ids.includes(PET) ? PET : ids.at(-1); };
  function payText(p) {
    const kit = ctx.sys.items, out = [p.xp + " XP"]; if (p.scrap && kit?.give) out.push(p.scrap + " scrap"); if (p.ember && kit?.give) out.push(p.ember + (p.ember === 1 ? " ember" : " embers")); if (p.item && kit?.roll) out.push("a piece of gear"); if (p.pet) out.push("a companion"); return out.join(", ");
  }
  /* every reward that is waiting: today, this week, earlier days, lifetime steps */
  function ready() {
    const s = state(), key = today(), wk = monday(key), out = [];
    for (const [kind, all, picks, now, pay] of [["day", s.days, pickDay, key, DAY_PAY], ["week", s.weeks, pickWeek, wk, WEEK_PAY]])
      for (const k of Object.keys(all).sort().reverse()) for (const { q, goal } of picks(k)) if (all[k].n[q.id] >= goal && !all[k].got[q.id]) out.push({ ref: kind + "|" + k + "|" + q.id, q, goal, n: all[k].n[q.id], pay, tag: k === now ? (kind === "day" ? "Today" : "This week") : (kind === "day" ? "From " : "Week of ") + dateOf(k).toLocaleDateString("en-US", { month: "short", day: "numeric" }) });
    for (const q of LIFE) for (let i = s.got[q.id]; i < 3 && s.n[q.id] >= q.steps[i]; i++) out.push({ ref: "life|" + i + "|" + q.id, q, goal: q.steps[i], n: s.n[q.id], pay: lifePay(q, i), tag: STEPS[i] });
    return out;
  }
  const lifePay = (q, i) => q.pet === i ? { ...STEP_PAY[i], pet: 1 } : STEP_PAY[i];
  let claiming = false;
  /* marked as claimed and saved before anything is handed out, so a second tap finds nothing */
  function claim(ref) {
    if (ctx.inTrial()) return null;
    const hit = ready().find((r) => r.ref === ref); if (!hit) return null;
    const s = state(), [kind, k, id] = ref.split("|");
    if (kind === "life") { if (s.got[id] !== +k) return null; s.got[id]++; } else s[kind + "s"][k].got[id] = 1;
    const p = hit.pay, kit = ctx.sys.items; if (p.pet) s.pet = 1; store();
    claiming = true; try { ctx.gain(p.xp, hit.q.name); } finally { claiming = false; }
    if (p.scrap || p.ember) kit?.give?.({ scrap: p.scrap || 0, ember: p.ember || 0 });
    if (p.item) { const it = kit?.roll?.({ luck: 1 }); if (it) kit.add?.(it); }
    if (p.pet) givePet(); store(); badge(); return payText(p);
  }
  /* waits in the save until there is a kennel to put it in */
  function givePet() { const s = state(); if (!s.pet || ctx.inTrial() || !ctx.sys.pets?.unlock) return; s.pet = 0; if (!ctx.sys.pets.unlock(petId())) ctx.sys.items?.give?.({ scrap: 0, ember: 5 }); store(); }
  function badge() {
    const b = $("open"), n = ctx.inTrial() ? 0 : ready().length; if (!b) return; b.classList.toggle("dd-ready", n > 0);
    if (n) { b.dataset.deeds = n > 9 ? "9+" : n; b.setAttribute("aria-label", "Armory, " + owing(n)); } else { delete b.dataset.deeds; b.removeAttribute("aria-label"); }
  }
  const owing = (n) => n + (n === 1 ? " reward to claim" : " rewards to claim");

  /* ---------- the panel ---------- */
  let thanks = "", medal = null;
  function card(q, goal, n, pay, o = {}) {
    const c = el("div", "dd-card" + (o.ref ? " dd-now" : "") + (o.old ? " dd-old" : "")), top = el("div", "dd-top"), bar = el("div", "dd-bar"), fill = el("b");
    top.append(el("strong", "", q.name), el("span", "dd-num", o.old ? "Claimed" : min(n, goal).toLocaleString("en-US") + " of " + goal.toLocaleString("en-US")));
    fill.style.width = min(1, n / goal) * 100 + "%"; bar.append(fill); c.append(top, el("em", "", say(q, goal)), bar, el("span", "dd-pay", (o.tag ? o.tag + " · " : "") + payText(pay)));
    if (o.ref) { const b = el("button", "dd-claim", ctx.inTrial() ? "Leave the proving ground to claim" : "Claim"); b.disabled = ctx.inTrial(); b.setAttribute("aria-label", "Claim " + q.name + ", " + payText(pay)); b.onclick = () => { const got = claim(o.ref); if (got) { SND.play("gain"); thanks = "Claimed " + got + ". "; } ctx.openPanel("deeds"); }; c.append(b); }
    return c;
  }
  function render(box) {
    givePet(); const s = state(), key = today(), wk = monday(key), d = dayNow(s, key), w = weekNow(s, wk), due = ready(), refs = new Set(due.map((r) => r.ref));
    const part = (title, cards) => { if (!cards.length) return; const g = el("div"); g.append(...cards); box.append(el("h3", "", title), g); };
    box.replaceChildren();
    part("Ready to claim", due.map((r) => card(r.q, r.goal, r.n, r.pay, r)));
    const list = (kind, k, r, picks, pay) => picks.filter(({ q }) => !refs.has(kind + "|" + k + "|" + q.id)).map(({ q, goal }) => card(q, goal, r.n[q.id], pay, { old: r.got[q.id] }));
    part("Today", list("day", key, d, pickDay(key), DAY_PAY)); part("This week", list("week", wk, w, pickWeek(wk), WEEK_PAY));
    part("Lifetime", LIFE.filter((q) => !refs.has("life|" + s.got[q.id] + "|" + q.id)).map((q) => { const i = min(2, s.got[q.id]), all = s.got[q.id] > 2; return card(q, q.steps[i], s.n[q.id], lifePay(q, i), { tag: STEPS[i], old: all }); }));
    const steps = LIFE.reduce((a, q) => a + s.got[q.id], 0);
    ctx.setT("level", "Lifetime steps " + steps + " of " + LIFE.length * 3);
    ctx.setT("progress", thanks + (due.length ? owing(due.length) : "Nothing to claim right now.") + (ctx.inTrial() ? " The proving ground does not count." : "")); thanks = "";
    ctx.showObj(medal ??= makeMedal(), "Challenges"); badge();
  }
  /* a brass medal with an eight-point star, on a strip of the red scarf */
  function makeMedal() {
    const g = new T.Group(), m = new T.Group(), brass = new T.MeshStandardMaterial({ color: 0xb98a45, metalness: 0.9, roughness: 0.34 }), dark = new T.MeshStandardMaterial({ color: 0x4a3318, metalness: 0.8, roughness: 0.55 }), red = new T.MeshStandardMaterial({ color: 0x7a1410, roughness: 0.9 });
    const add = (geo, mat, y, z) => { const o = new T.Mesh(geo, mat); o.position.set(0, y, z); m.add(o); return o; };
    add(new T.CylinderGeometry(0.1, 0.1, 0.012, 56), dark, 0, 0).rotation.x = PI / 2; add(new T.TorusGeometry(0.1, 0.009, 12, 64), brass, 0, 0);
    const star = new T.Shape(); for (let i = 0; i < 16; i++) { const a = i * PI / 8, r = i % 2 ? 0.026 : i % 4 ? 0.05 : 0.082; star[i ? "lineTo" : "moveTo"](sin(a) * r, cos(a) * r); }
    add(new T.ExtrudeGeometry(star, { depth: 0.006, bevelSize: 0.004, bevelThickness: 0.006, bevelSegments: 2 }), brass, 0, 0.006);
    add(new T.TorusGeometry(0.018, 0.004, 8, 24), brass, 0.122, 0); add(new T.BoxGeometry(0.075, 0.13, 0.005), red, 0.195, 0); add(new T.BoxGeometry(0.092, 0.016, 0.012), brass, 0.264, 0);
    m.rotation.y = -PI / 2; g.add(m); g.userData = { mid: V(0, 0.08, 0), size: 0.36 }; return g;
  }

  /* ---------- sky and fog ----------
     The engine sets the weather again before every frame. The tint goes on just before the scene is drawn and
     comes off right after, so what everybody else reads is never changed and there is nothing to put back. */
  const hemi = scene.children.find((o) => o.isHemisphereLight), air = { kind: null, k: 0, on: false }, kept = { fog: new T.Color(), far: new T.Color(), sun: new T.Color(), hemi: new T.Color(), density: 0, power: 0 };
  const TINT = {
    bloodmoon: { fog: new T.Color(0.105, 0.017, 0.013), far: new T.Color(0.46, 0.075, 0.05), sun: new T.Color(1, 0.30, 0.22), hemi: new T.Color(0.62, 0.20, 0.17), density: 0, power: 1.2 },
    fog: { fog: new T.Color(0.090, 0.104, 0.104), far: new T.Color(0.135, 0.155, 0.150), sun: new T.Color(0.75, 0.86, 0.9), hemi: new T.Color(0.42, 0.5, 0.52), density: 0.15, power: 0.55 },
  };
  const dome = (fs, o) => { const m = new T.Mesh(new T.SphereGeometry(1, 24, 16), new T.ShaderMaterial({ side: T.BackSide, transparent: true, depthWrite: false, fog: false, uniforms: { k: { value: 0 } }, vertexShader: "varying float y; void main(){y=normalize(position).y; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww;}", fragmentShader: "varying float y; uniform float k; void main(){" + fs + "}", ...o })); m.frustumCulled = false; m.renderOrder = -9; m.visible = false; scene.add(m); return m; };
  const domes = {
    bloodmoon: dome("gl_FragColor=vec4(mix(vec3(1.),vec3(2.3,.30,.20),k),1.);", { blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor }),
    fog: dome("gl_FragColor=vec4(.090,.104,.104,k*mix(1.,.86,smoothstep(.1,.9,y)));", {}),
  };
  const before = scene.onBeforeRender, after = scene.onAfterRender; let tinted = false;
  scene.onBeforeRender = function (...a) {
    before.apply(this, a); if (!air.kind || air.k <= 0) return; const t = TINT[air.kind], k = air.k, f = scene.fog;
    kept.fog.copy(f.color); kept.far.copy(U.fogSun.value); kept.sun.copy(sun.color); kept.hemi.copy(hemi.color); kept.density = f.density; kept.power = sun.intensity; tinted = true;
    f.color.lerp(t.fog, k); U.fogSun.value.lerp(t.far, k); sun.color.lerp(t.sun, k); hemi.color.lerp(t.hemi, k); f.density += max(0, t.density - f.density) * k; sun.intensity *= 1 + (t.power - 1) * k;
  };
  scene.onAfterRender = function (...a) {
    if (tinted) { tinted = false; scene.fog.color.copy(kept.fog); U.fogSun.value.copy(kept.far); sun.color.copy(kept.sun); hemi.color.copy(kept.hemi); scene.fog.density = kept.density; sun.intensity = kept.power; }
    after.apply(this, a);
  };
  function setAir(k) { air.k = k; for (const id in domes) { domes[id].visible = id === air.kind && k > 0; domes[id].material.uniforms.k.value = k; } if (k <= 0) air.kind = null; }
  function breathe(dt) {
    const want = air.on ? 1 : 0; if (!air.kind || air.k === want) return; const k = max(0, min(1, air.k + (want ? dt / 2 : -dt / 1.4))); setAir(k);
  }
  function airOn(id) { if (!TINT[id]) { air.on = false; return; } if (air.kind !== id) { air.kind = id; air.k = 0; } air.on = true; }
  function airOff(now) { air.on = false; if (now) setAir(0); }

  /* ---------- things in the world ---------- */
  let spotM = null, markM = null, crate = null;
  const glow = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b), transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false });
  /* a circle to stand in: ring, floor that fills up, and a low wall of light so it can be found from afar */
  function makeSpot() {
    const g = new T.Group(), ring = new T.Mesh(new T.RingGeometry(0.97, 1, 72).rotateX(-PI / 2), glow(1, 1, 1)), floor = new T.Mesh(new T.CircleGeometry(1, 60).rotateX(-PI / 2), glow(1, 1, 1));
    const wall = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 60, 1, true).translate(0, 0.5, 0), new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { c: { value: new T.Color() }, uTime: U.time }, vertexShader: "varying float y,a; void main(){y=position.y; a=atan(position.z,position.x); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying float y,a; uniform vec3 c; uniform float uTime; void main(){float k=pow(1.-y,2.5)*(.8+.2*sin(a*12.+uTime*1.5)); gl_FragColor=vec4(c*k*.34,1.);}" }));
    ring.position.y = 0.05; floor.position.y = 0.045; wall.scale.y = 1.5; g.add(ring, floor, wall); g.traverse((o) => (o.renderOrder = 4));
    g.userData.set = (e, x, z) => { g.position.set(x, 0, z); const c = new T.Color(...e.color); ring.material.color.copy(c); floor.material.color.copy(c).multiplyScalar(0.13); wall.material.uniforms.c.value.copy(c); ring.scale.setScalar(e.radius); wall.scale.set(e.radius, 1.5, e.radius); };
    g.userData.fill = (k) => floor.scale.setScalar(max(0.001, g.userData.radius * k)); return g;
  }
  /* over the marked one: a gold diamond and a ring at the feet */
  function makeMark() {
    const g = new T.Group(), gem = new T.Mesh(new T.OctahedronGeometry(0.13), new T.MeshBasicMaterial({ color: new T.Color(3, 1.7, 0.4), fog: false })), ring = new T.Mesh(new T.RingGeometry(0.52, 0.58, 48).rotateX(-PI / 2), glow(2.6, 1.4, 0.35)); gem.scale.y = 1.5; ring.position.y = 0.05; ring.renderOrder = 4; g.add(gem, ring); g.userData = { gem, ring }; return g;
  }
  function makeCrate() {
    const g = new T.Group(), wood = hook(new T.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.85 })), slat = hook(new T.MeshStandardMaterial({ color: 0x8a6237, roughness: 0.8 })), iron = hook(new T.MeshStandardMaterial({ color: 0x2c2b2a, metalness: 0.7, roughness: 0.5 })), box = new T.BoxGeometry();
    const add = (m, x, y, z, w, h, d) => { const o = new T.Mesh(box, m); o.position.set(x, y, z); o.scale.set(w, h, d); o.castShadow = o.receiveShadow = true; g.add(o); };
    add(wood, 0, 0.36, 0, 0.92, 0.68, 0.66); for (const y of [0.13, 0.36, 0.59]) { add(slat, 0, y, 0.335, 0.94, 0.19, 0.02); add(slat, 0, y, -0.335, 0.94, 0.19, 0.02); add(slat, 0.465, y, 0, 0.02, 0.19, 0.66); add(slat, -0.465, y, 0, 0.02, 0.19, 0.66); }
    add(slat, 0, 0.71, 0, 0.98, 0.04, 0.72); for (const x of [-0.3, 0.3]) { add(iron, x, 0.37, 0, 0.06, 0.73, 0.71); add(iron, x, 0.735, 0, 0.06, 0.02, 0.73); } return g;
  }

  /* an open place that can be walked to: spread out over a one metre grid from the player's feet */
  function findSpot(near, far) {
    const p = ctx.player.p, seen = new Set(), todo = [[0, 0]], fit = []; seen.add("0,0");
    for (let i = 0; i < todo.length && i < 1800; i++) {
      const [a, b] = todo[i], x = p.x + a, z = p.z + b, d = hypot(a, b); if (d >= near && d <= far && !W.block(x, z, 1.1)) fit.push([x, z]);
      for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = a + u + "," + (b + v); if (seen.has(k) || hypot(a + u, b + v) > far + 3) continue; seen.add(k); if (!W.block(p.x + a + u, p.z + b + v, 0.4) && !W.block(x + u / 2, z + v / 2, 0.4)) todo.push([a + u, b + v]); }
    }
    return fit.length ? fit[(random() * fit.length) | 0] : null;
  }

  /* ---------- running an event ----------
     ev: { id, t, x, z, k seconds held, a the marked one, fall, mirror } */
  let ev = null, plan = null, lastId = "", held = null;
  const guest = () => ctx.sys.net?.role === "guest", room = () => ctx.foes.length < (Q.level ? 11 : 8);
  /* deeds.event is a value, not a hook, so tell the others directly */
  function tell(id, phase) { for (const name in ctx.sys) { const m = ctx.sys[name]; if (m !== api && typeof m?.event === "function") m.event(id, phase); } }
  /* slower dead: keep the rules object it was done to, a new run brings its own */
  function slowDown() { if (held || ev?.id !== "fog" || ev.mirror) return; held = { rules: ctx.rules, speed: ctx.rules.speed }; held.rules.speed *= 0.85; }
  function speedBack() { if (held) held.rules.speed = held.speed; held = null; }
  function mark(a, hp) { a.max = a.hp = hp; ev.a = a; markM ??= makeMark(); scene.add(markM); follow(0); }
  function follow(dt) {
    const a = ev?.a; if (!a || !markM) return; const { gem, ring } = markM.userData, up = a.rise > 0 ? 0.6 : 1; ev.x = a.p.x; ev.z = a.p.z; markM.position.set(a.p.x, 0, a.p.z); gem.position.y = (2.25 + sin(ctx.time * 3) * 0.06) * a.size * up; gem.rotation.y += dt * 2; ring.scale.setScalar(1 + sin(ctx.time * 4) * 0.06);
    a.body.u.uGlow.value = 3; a.body.u.uHit.value = max(a.body.u.uHit.value, 0.6 + sin(ctx.time * 5) * 0.2);
  }
  function place(e, x, z) { ev.x = x; ev.z = z; ev.k = 0; spotM ??= makeSpot(); spotM.userData.radius = e.radius; spotM.userData.set(e, x, z); spotM.userData.fill(0); scene.add(spotM); }
  function more(n) { for (let i = 0; i < n; i++) ctx.queue.push(random() < 0.4 ? "runner" : "dead"); }
  function begin(id) {
    const e = Object.hasOwn(EVENTS, id) && EVENTS[id]; if (!e || ev || guest() || ctx.over || ctx.mode !== "outbreak" || ctx.intermission > 0 || !ctx.player) return false;
    let at = null; if (e.radius) { at = findSpot(id === "supply" ? 6 : 4, id === "supply" ? 13 : 10); if (!at) return false; } if (id === "bounty" && !room()) return false;
    ev = { id, t: e.time, x: 0, z: 0, k: 0, a: null, fall: 0, mirror: false }; plan = null; lastId = id;
    if (at) { place(e, ...at); more(3); }
    if (id === "supply") { crate ??= makeCrate(); ev.fall = 2; crate.position.set(ev.x, 30, ev.z); crate.rotation.set(0.25, random() * 6, 0.2); scene.add(crate); }
    if (id === "bloodmoon") { const q = ctx.queue; for (let i = 0; i < q.length; i++) if (q[i] === "dead" && random() < 0.6) q[i] = "runner"; q.push("runner", "runner", "runner"); }
    if (id === "bounty") mark(ctx.spawn(ctx.wave > 3 && random() < 0.5 ? "runner" : "dead"), 170 + ctx.wave * 24);
    airOn(id); slowDown(); ctx.notify(e.name, 2); SND.play("warn", 1); tell(id, "start"); banner(); return true;
  }
  /* takes the event out of the world. now: no fading, the scene is about to go away */
  function stop(now) {
    speedBack(); if (now) airOff(true); if (!ev) return; const { id, a, mirror } = ev;
    if (a?.body?.u) { a.body.u.uGlow.value = 1; } for (const o of [spotM, markM, crate]) if (o) scene.remove(o);
    ev = null; airOff(now); banner(); if (!mirror) tell(id, "end");
  }
  const good2 = { supply: "Supplies are down", stand: "Ground held", bounty: "Bounty collected", bloodmoon: "The moon clears", fog: "The fog lifts" };
  function win() {
    const { id, x, z } = ev, spot = V(x, 0, z), S = ctx.sys, story = ctx.mode === "story"; stop();
    if (id === "supply") {
      FX.dirtUp(spot, 1.5); FX.smoke(V(x, 0.4, z), V(0, 1, 0), 0.7); SND.play("thud", 1);
      if (S.loot?.chest) { S.loot.chest(spot, ctx.wave > 7 ? 2 : 1); ctx.gain(30, good2.supply); } else { ctx.heal(60); ctx.refill(); ctx.gain(50, good2.supply); }
    } else if (id === "stand") { ctx.heal(25); S.items?.give?.({ scrap: 12, ember: 1 }); ctx.gain(70, good2.stand); }
    else if (id === "bounty") {
      if (S.loot?.drop) { S.loot.drop("item", spot, { luck: 1 }); S.loot.drop("ember", spot, {}); S.loot.drop("scrap", spot, {}); } else ctx.heal(40);
      ctx.gain(story ? 40 : 60, good2.bounty);
    } else if (ctx.intermission <= 0) ctx.notify(good2[id], 1.8);
    if (!story) count("events");
  }
  function lose() {
    const { id, a } = ev; if (a) { a.max = min(a.max, 54 + ctx.wave * 5); a.hp = min(a.hp, a.max); } stop(); ctx.notify(id === "supply" ? "The crate is lost" : id === "bounty" ? "The bounty has lapsed" : "The ground is lost", 1.8);
  }
  function step(dt) {
    const e = EVENTS[ev.id], p = ctx.player.p; ev.t = max(0, ev.t - dt);
    if (ev.a) { if (ev.a.hp <= 0) return win(); if (!ctx.foes.includes(ev.a)) return stop(); follow(dt); }
    if (ev.fall > 0) {
      ev.fall = max(0, ev.fall - dt); crate.position.y = 30 * (1 - (1 - ev.fall / 2) ** 2); if (random() < 0.7) FX.smoke(crate.position, V(0, 1, 0), 0.15);
      if (!ev.fall) { crate.position.y = 0; crate.rotation.x = crate.rotation.z = 0; FX.dirtUp(crate.position, 2.5); FX.mark(ev.x, ev.z, 1.2, 1); SND.play("slam", ctx.volOf(crate.position) * 0.7, ctx.panOf(crate.position)); ctx.shakeBy(0.4 * ctx.volOf(crate.position)); }
    }
    if (e.hold) { if (!ev.fall && hypot(p.x - ev.x, p.z - ev.z) <= e.radius) ev.k += dt; spotM.userData.fill(min(1, ev.k / e.hold)); if (ev.k >= e.hold) return win(); }
    if (ev.t <= 0) { if (e.hold || ev.a) lose(); else win(); }
  }
  /* one try per wave, a little way in. On a boss wave the boss gets its entrance first */
  function choose(n) { const ids = Object.keys(EVENTS).filter((id) => id !== lastId); plan = n >= 2 && ctx.mode === "outbreak" && random() < 0.8 ? { id: ids[(random() * ids.length) | 0], t: n % 2 ? 5 + random() * 6 : 25, age: 0, boss: n % 2 === 0 } : null; }
  function tryPlan(dt) {
    plan.t -= dt; plan.age += dt; if (plan.boss && plan.age > 6 && ctx.boss?.hp <= 0) plan.t = 0; if (plan.t > 0) return;
    if (guest() || ctx.intermission > 0 || ctx.foes.length + ctx.queue.length < 4) { plan = null; return; }
    if (!begin(plan.id) && plan && plan.age > 45) plan = null;
  }

  /* ---------- banner ---------- */
  const box = $("event"), bar = el("span", "dd-hold"), parts = { name: el("span", "dd-name"), time: el("span", "dd-time"), text: el("span"), far: el("span", "dd-far"), fill: el("b") }, put = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  { const a = el("div"), b = el("div"); a.append(parts.name, parts.time); b.append(parts.text, parts.far); bar.append(parts.fill); parts.time.setAttribute("aria-hidden", "true"); parts.far.setAttribute("aria-hidden", "true"); box.replaceChildren(a, b, bar); }
  function banner() {
    const e = ev && EVENTS[ev.id], endless = ev && ev.t > 90; box.hidden = !e || ctx.over || (endless && ev.t < OPEN - 9); if (box.hidden) return;
    put(parts.name, e.name); put(parts.time, endless ? "" : Math.ceil(ev.t) + "s"); put(parts.text, endless ? "The marked guard carries something" : ev.fall ? "Get to the landing spot" : e.text); bar.hidden = !e.hold || ev.mirror; if (e.hold) parts.fill.style.width = min(1, ev.k / e.hold) * 100 + "%";
    let far = ""; if (e.hold || ev.id === "bounty") { const p = ctx.player.p, d = hypot(p.x - ev.x, p.z - ev.z), c = cos(ctx.wrap(atan2(p.x - ev.x, p.z - ev.z) - ctx.yaw)), s = sin(atan2(p.x - ev.x, p.z - ev.z) - ctx.yaw); if (d > (e.radius || 1)) far = Math.ceil(d) + " m " + (c > 0.9 ? "↑" : c < -0.7 ? "↓" : s > 0 ? "←" : "→"); }
    put(parts.far, far);
  }

  /* ---------- hooks ---------- */
  let hit = false, streak = 0;
  /* a pause puts sky and speed back too. tick() brings them on again when play goes on */
  $("pause").addEventListener("click", () => { speedBack(); if (dirty) store(); badge(); });
  addEventListener("pagehide", () => { if (dirty) store(); });
  const api = {
    start(mode) {
      state(); givePet(); badge(); if (mode !== "story" || guest()) return;
      const men = ctx.foes.filter((a) => a.role === "guard").slice(1), a = men[(random() * men.length) | 0]; if (!a) return;
      ev = { id: "bounty", t: OPEN, x: a.p.x, z: a.p.z, k: 0, a: null, fall: 0, mirror: false }; mark(a, Math.round(a.hp * 1.6)); tell("bounty", "start"); banner();
    },
    clear() { stop(true); plan = null; hit = false; streak = 0; notes = []; noteT = 0; },
    tick(dt) {
      if (dirty && (dirty -= dt) <= 0) store();
      tellNotes(dt); if (ctx.player.hp <= 0) return;
      if (ev) { slowDown(); if (ev.mirror) { ev.t -= dt; if (ev.t <= 0) stop(); } else step(dt); } else if (plan) tryPlan(dt);
    },
    always(dt) { if (ctx.over && (ev || held)) stop(); breathe(dt); },
    hud() { if (ev) banner(); },
    kill(a, o = {}) {
      if (o.by === false || !counts()) return; const { how, k } = o, d = a.p.distanceTo(ctx.player.p);
      if (a.z) count("kills"); if (a.role === "runner") count("runner"); if (a.role === "guard") count("guards"); if (a.big || a.role === "vale") count("boss");
      if (how === "blade" || how === "star") count("blade"); else if (how === "judgment") count("judgment"); else if (how === "ray") count("ray"); else count("iron");
      if (how === "star") count("star"); if (k === "head" && how !== "blade" && how !== "star") count("head"); if (d > 12) count("far"); if (d <= 4) count("close"); if (ctx.sneak) count("quiet"); count("streak", ++streak);
    },
    hurt() { hit = true; streak = 0; },
    waveStart(n) { hit = false; choose(n); },
    /* clearing the field is holding it, so nobody loses a reward for being quick */
    waveClear(n) { plan = null; if (ev) { if (ev.mirror || ev.a) stop(); else win(); } count("waves"); count("wave", n); if (!hit) count("clean"); noteT = max(noteT, 1.8); store(); },
    loot(kind) { if (kind === "chest") count("chest"); else count("found"); if (kind === "item") count("gear"); },
    upgrade() { count("upgrade"); },
    freed() { count("freed"); },
    end(won, mode) { if (won && mode === "story") { count("won"); if (ctx.difficulty === 2) count("hard"); } stop(true); plan = null; notes = []; if (dirty) store(); badge(); if (ctx.inTrial()) setTimeout(badge); },
    filters: {
      xp: (n) => ev?.id === "bloodmoon" && !ev.mirror && !claiming ? n * 2 : n,
      dealt: (n, a, o) => ev?.id === "fog" && !ev.mirror && o?.k === "head" ? n * 1.5 : n,
    },
    panel: { id: "deeds", label: "Challenges", render },
    /* only an event this player runs, never a mirrored one, as plain numbers that can be sent */
    get event() { return ev && !ev.mirror ? { id: ev.id, t: +ev.t.toFixed(2), x: +ev.x.toFixed(2), z: +ev.z.toFixed(2) } : null; },
    /* a guest shows the host's event: banner and sky. Call it with each update, null when it is over */
    mirror(m) {
      if (ev && !ev.mirror) { if (!guest()) return; stop(); }
      const num = (v) => Number.isFinite(v) ? v : 0, e = m && typeof m.id === "string" && Object.hasOwn(EVENTS, m.id), t = min(OPEN, num(m?.t)); if (!e || t <= 0 || !ctx.player || ctx.over || ctx.mode === "range") { if (ev) stop(); return; }
      if (ev && ev.id !== m.id) stop(); ev ??= { id: m.id, k: 0, a: null, fall: 0, mirror: true }; plan = null; ev.t = t; ev.x = num(m.x); ev.z = num(m.z); airOn(m.id); banner();
    },
    /* also used by the tests */
    begin, claim, ready: () => ready().map(({ ref, n, goal }) => ({ ref, n, goal })), count,
    picks: (date) => { const key = keyOf(date), show = ({ q, goal }) => ({ id: q.id, group: q.group, goal }); return { day: key, today: pickDay(key).map(show), monday: monday(key), week: pickWeek(monday(key)).map(show) }; },
    set now(fn) { clock = typeof fn === "function" ? fn : () => new Date(); },
  };
  state(); badge();
  return api;
}
