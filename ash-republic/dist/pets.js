import { survey } from "./survey.js";
/* pets: who comes along, what they do, and how they grow. The bodies are in petmodels.js. */
import { make, ids } from "./petmodels.js";
const { hypot, atan2, sin, cos, min, max } = Math;
const INFO = {
  hound: { name: "Juno, scout hound", how: "With you from the start", text: (l) => "Bites the nearest enemy for " + (30 + l * 14) + " and stuns it." },
  raven: { name: "Tolliver, raven", how: "Clear wave 5", fly: 1.95, text: (l) => "Wider, faster surveys. Marks the most dangerous enemy: you deal " + (11 + l * 4) + "% more to it. Fetches loot." },
  fox: { name: "Ember fox", how: "Beat Goliath once", text: (l) => "Staggers lesser foes and burns nearby enemies for " + (14 + l * 7) + " a second." },
  mule: { name: "Sixpence, pack mule", how: "Pick up loot 40 times", text: (l) => "Every " + (50 - l * 5) + " seconds brings a grenade plus powder or a tonic." },
  lantern: { name: "Lantern spirit", how: "Finish the campaign", fly: 1.12, text: (l) => "Below half health recover 5 stamina and heal " + (1 + l) + " a second. Once a wave it stops a killing blow." },
};
const NEED = [0, 25, 75, 160, 300]; /* kills together for each level */

export function createPets(ctx) {
  const { P, V, W, scene, FX, SND } = ctx;
  const chart=survey(ctx), scoutAt=V();
  let messenger=null, scoutYaw=0;
  function dismiss(){messenger?.free();messenger=null}
  function send(dt){
    if (!chart.flight) return false;
    const own=id==="raven";
    if(own && messenger)dismiss();
    if(!own && !messenger){ messenger=make("raven");scene.add(messenger.group); }
    const bird=own?pet:messenger;
    if(!chart.flight.started){
      scoutAt.copy(own?at:ctx.player.p).setY(1.95);
      scoutYaw=ctx.yaw;chart.flight.started=true;bird.act("caw");
    }
    const x=scoutAt.x,z=scoutAt.z;
    if(!chart.fly(dt,scoutAt)){dismiss();return false}
    scoutYaw+=ctx.wrap(atan2(x-scoutAt.x,z-scoutAt.z)-scoutYaw)*min(1,dt*9);
    bird.update(dt,scoutAt,scoutYaw,11);
    if(own){at.copy(scoutAt);at.y=0;yaw=scoutYaw}
    return own;
  }
  let pet = null, id = null, preview = null, picked = null, act = 0, still = 0, saved = true, mark = null, goal = null, heal = 0;
  const at = V(), want = V(); let yaw = 0, speed = 0;
  let checked;
  const st = () => {
    const s = P.pets && typeof P.pets === "object" && !Array.isArray(P.pets) ? P.pets : (P.pets = { active: "hound" });
    if (checked===s) return s;
    checked=s;
    if (!Array.isArray(s.own)) s.own = []; s.own = s.own.filter((q) => ids.includes(q)); if (!s.own.includes("hound")) s.own.unshift("hound");
    if (!s.xp || typeof s.xp !== "object") s.xp = {}; if (!s.own.includes(s.active)) s.active = null; if (!(s.picks >= 0)) s.picks = 0; return s;
  };
  const xpOf = (q) => { const n = +st().xp[q]; return n > 0 ? n : 0; }, levelOf = (q) => {
    const xp=xpOf(q);
    let level=1;
    while(level<NEED.length && xp>=NEED[level]) level++;
    return level;
  };
  function unlock(q) { const s = st(); if (!ids.includes(q) || s.own.includes(q) || ctx.inTrial()) return false; s.own.push(q); ctx.save(); ctx.afterInRun(1600, () => ctx.notify(INFO[q].name + " will come with you now.\nSee Pets in the armory.", 4)); return true; }
  function drop() { dismiss(); pet?.free(); pet = null; id = null; mark = goal = null; }
  const behind = () => { const p = ctx.player.p, y = ctx.yaw; for (const [s, b] of [[1.2, 0.6], [-1.2, 0.6], [0.9, 1.6], [-0.9, 1.6], [0, 1.8], [0, -1.5]]) { want.set(p.x + cos(y) * s + sin(y) * b, 0, p.z - sin(y) * s + cos(y) * b); if (!W.block(want.x, want.z, 0.3) && W.clear(p, want, 0.6)) return want; } return want.copy(p); };
  function bring() { drop(); id = st().active; if (!id || !ctx.player) return; pet = make(id); scene.add(pet.group); at.copy(behind()); yaw = ctx.player.yaw; act = 3; }
  /* one step on the ground, sliding along whatever is in the way */
  function walk(to, v, dt) {
    const d = hypot(to.x - at.x, to.z - at.z), s = min(d, v * dt); if (d < 0.02) return 0; const t = atan2(at.x - to.x, at.z - to.z); yaw += ctx.wrap(t - yaw) * min(1, dt * 8);
    const x = (to.x - at.x) / d * s, z = (to.z - at.z) / d * s, ox = at.x, oz = at.z, fly = INFO[id].fly;
    if (fly || !W.block(at.x + x, at.z, 0.22)) at.x += x; if (fly || !W.block(at.x, at.z + z, 0.22)) at.z += z; return hypot(at.x - ox, at.z - oz) / dt;
  }
  const near = (from, r) => { let b = null, m = r; for (const a of ctx.foes) if (a.hp > 0 && !(a.rise > 0.3) && (a.alert || a.z)) { const d = hypot(a.p.x - from.x, a.p.z - from.z); if (d < m && W.clear(from, a.p, 0.8)) { m = d; b = a; } } return b; };
  const hit = (a, n) => ctx.damage(a, n, { by: "ally", flat: 1, i: 2, at: a.body.P[2].clone(), dir: V(a.p.x - at.x, 0, a.p.z - at.z).normalize() });
  const does = {
    hound(l, dt) { if (ctx.sneak) { goal=null; return null; } if (goal && (goal.hp <= 0 || goal.p.distanceTo(ctx.player.p) > 12)) goal = null; if (act <= 0 && !goal) goal = near(ctx.player.p, 9); if (!goal) return null; if (hypot(goal.p.x - at.x, goal.p.z - at.z) < goal.r + 0.75) { pet.act("bite"); hit(goal, 30 + l * 14); if (!goal.big) { goal.wind=0; goal.stun = max(goal.stun, .75+l*.08); } SND.play("flesh", 0.5); act = 3.4 - l * 0.3; goal = null; return null; } return goal.p; },
    raven(l) {
      if (act <= 0) { act = 2; let b = null; for (const a of ctx.foes) if (a.hp > 0 && (!b || a.max > b.max)) b = a; if (b && b !== mark) pet.act("caw"); mark = b; }
      if (mark?.hp > 0 && Math.random() < 0.25) FX.puff({ x: mark.p.x, y: 2.15 * mark.size, z: mark.p.z, kind: 1, c: [2.6, 1.5, 0.4], s: 0.06, life: 0.4, vy: 0.2 });
      const loot = ctx.sys.loot?.nearest?.(ctx.player.p, 11); if (!loot) return null; const p = loot.p || loot.pos; if (!p) return null; if (hypot(p.x - at.x, p.z - at.z) < 0.6) { ctx.sys.loot.take(loot); return null; } return p;
    },
    fox(l, dt) { if (ctx.sneak) return null; for (const a of ctx.foes) if (a.hp > 0 && hypot(a.p.x - at.x, a.p.z - at.z) < 1.7 + a.r) { a.scorch = (a.scorch || 0) + dt; if (a.scorch > 0.5) { a.scorch = 0; if (!a.big) a.stun=max(a.stun,.19); hit(a, (14 + l * 7) / 2); FX.sparks(a.body.P[1], V(0, 1, 0), 5, [6, 2.2, 0.5], 2); } } if (speed > 1 && Math.random() < 0.3) FX.puff({ x: at.x, y: 0.15, z: at.z, kind: 1, c: [5, 1.8, 0.4], s: 0.03, life: 0.7, g: -0.5 }); const a = near(ctx.player.p, 6); return a ? a.p : null; },
    mule(l) { if (act <= 0) { act = 50 - l * 5; ctx.sys.ordnance?.supply(1); const hurt = ctx.player.hp < ctx.player.max * 0.6; if (hurt) ctx.heal(25); else ctx.refill(); ctx.notify(hurt ? "Sixpence brought a tonic" : "Sixpence brought powder", 1.6); SND.play("gain", 0.6); } return null; },
    lantern(l, dt) { const p = ctx.player; if (p.hp < p.max / 2) { ctx.heal((1 + l) * dt); ctx.stamina(5*dt); if ((heal -= dt) < 0) { heal = 1.2; pet.act("heal"); } } return null; },
  };
  function redraw() { ctx.openPanel("pets"); }
  function show(q) { preview?.free(); preview = make(q); const o = preview.group, zero = V(); o.userData.mid = preview.mid.clone(); o.userData.size = preview.size * 1.5; const keep = preview;
    /* the stand turns whatever it holds, so the model sits inside a holder */
    const h = new ctx.T.Group(); h.add(o); h.userData = { mid: preview.mid.clone(), size: preview.size * 1.5, tick(dt) { if (preview === keep) keep.update(dt, zero, 0, 0); } }; ctx.showObj(h, INFO[q].name); }

  return {
    chart, hud:chart.hud, unlock, make, ids, levelOf, get active() { return st().active; }, get pos() { return at; }, get marked() { return mark; },
    start() { chart.start(); saved = false; still = 0; bring(); }, clear: drop, waveStart() { saved = false; }, waveClear(n) { if (n >= 5) unlock("raven"); }, end(win, mode) { if (win && mode === "story") unlock("lantern"); },
    loot(kind) { if (kind === "chest" || ctx.inTrial()) return; const s = st(); if (s.picks < 40 && ++s.picks >= 40) unlock("mule"); },
    kill(a) { if (a.role === "titan") unlock("fox"); if (!id || ctx.inTrial()) return; const s = st(), was = levelOf(id); s.xp[id] = xpOf(id) + (a.big ? 5 : 1); if (levelOf(id) > was) ctx.notify(INFO[id].name + " reached level " + levelOf(id), 2.5); },
    always(dt) {
      if (!ctx.player) return;
      chart.tick(dt);
      if (!ctx.over && send(dt)) return;
      if (!pet) return; const p = ctx.player.p, fly = INFO[id].fly; act -= dt; let to = null; if (!ctx.over && !ctx.player.down) to = does[id](levelOf(id), dt);
      const home = !to, h = to || behind(), far = hypot(p.x - at.x, p.z - at.z); if (home && hypot(h.x - at.x, h.z - at.z) < (speed > 0.3 ? 0.25 : 1.1)) speed = ctx.damp(speed, 0, 10, dt);
      else { const v = walk(h, home ? min(7.6, 1.4 + hypot(h.x - at.x, h.z - at.z) * 1.7) : 6.4, dt); speed = ctx.damp(speed, v, 10, dt); still = v < 0.3 ? still + dt : 0; }
      if (far > 14 || still > 1.5) { at.copy(behind()); still = 0; goal = null; }
      if (pet.mood && "low" in pet.mood) pet.mood.low = goal ? 1 : 0; want.set(at.x, fly || 0, at.z); pet.update(dt, want, yaw, speed);
    },
    filters: {
      dealt: (n, a) => (id === "raven" && a === mark ? n * (1.11 + levelOf("raven") * 0.04) : n),
      taken(n) { const p = ctx.player; if (id !== "lantern" || saved || !p || n < p.hp || ctx.over) return n; saved = true; pet?.act("save"); ctx.notify("The lantern held you up", 2); SND.play("star", 0.8); return max(0, p.hp - 1); },
    },
    panel: { id: "pets", label: "Pets", render(box) {
      const s = st(), H = document.createElement("h3"), list = document.createElement("div"); H.textContent = "Companions"; picked = ids.includes(picked) ? picked : s.active || "hound"; show(picked); document.getElementById("progress").textContent = "Tap the radar to scout with Tolliver. Equip him for faster, wider scans. Companions level up from kills.";
      for (const q of ids) { const own = s.own.includes(q), on = s.active === q, l = levelOf(q), b = document.createElement("button"), [n, e, f] = ["strong", "em", "span"].map((t) => document.createElement(t)); n.textContent = INFO[q].name; e.textContent = INFO[q].text(l);
        f.textContent = own ? "Level " + l + (l < 5 ? ", " + xpOf(q) + " of " + NEED[l] + " kills. " : ". ") + (on ? "Coming with you. Tap to leave at home." : "Tap to bring along.") : INFO[q].how + (q === "mule" ? " (" + s.picks + " so far)" : ""); b.className = (on ? "active " : "") + (own ? "" : "locked"); b.append(n, e, f);
        b.onclick = () => { picked = q; if (own) { s.active = on ? null : q; ctx.save(); if (ctx.paused) bring(); } redraw(); }; list.append(b); }
      box.append(H, list);
    } },
  };
}
