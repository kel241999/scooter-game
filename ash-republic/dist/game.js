import {buildLaboratory, support, hunt, mantle, position, leap} from "./blackglass.js";
import { redBank } from "./redbank.js";
import { opening } from "./prologue.js?film=4";
import { fieldKit } from "./fieldkit.js";
import { createOrdnance } from "./ordnance.js";
import { bossMoves } from "./bosses.js";
/* Catcher Freeman. Rules, enemies, controls and camera. Metres, y up, forward is -z when yaw is 0. */
import { names as levels, selection, tuning } from "./difficulty.js";
import { buildRiver, riverMission } from "./newriver.js";
import { createStory, intro, ending } from "./story.js";
import { setWeather, weatherModes, getWeather } from "./engine.js";
import { T, scene, cam, sun, renderer, draw, resize, film, followSun, timeOfDay, ready, tex, got, want, sky, pace, Q as GFX, U } from "./engine.js";
import { unpack, loadModel, names, Body, Fall, stride, setE, ss } from "./people.js";
import { weapon } from "./arms.js";
import * as FX from "./fx.js";
import * as SND from "./sound.js";
import { createItems } from "./items.js";
import { createLoot } from "./loot.js";
import {relay} from "./relay.js";
import { survey } from "./survey.js";
import {speak,speaking,silence} from "./voices.js";
let respawns=0, settlementPaid=false;
import { createDeeds } from "./deeds.js";
import { createStealth } from "./stealth.js";
import { createNet } from "./net.js";
import { profile as P, guns, blades, stats, save, armory, owns, find, spare, reserve, proving, inTrial } from "./profile.js";
const $ = (id) => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { sin, cos, abs, hypot, min, max, atan2, PI, random, exp } = Math;
const clampf = (x, a, b) => max(a, min(b, x)), r2 = (a, b) => a + (b - a) * random(), damp = (a, b, k, dt) => a + (b - a) * (1 - exp(-k * dt)), wrap = (a) => atan2(sin(a), cos(a));
await unpack();
const W = await import("./world.js?blackglass=4");
const { lamps, fires, walls, posts, block: blocked, rayWorld, clear, EDGE, LOCK, PEN, setGate, grassU } = W;

const story = createStory({ T, scene, spawn, notify, gain, timeOfDay, sound: SND.play, callArmy, confrontOwners, reachCrossing });
let estate=null, estateMap=null, redMap=null, labMap=null;
let river = null, riverMap = null;
const outbreakMaps=["Freeman Yard","Bell’s Crossing","Red Bank"];
let selectedOutbreak=0, activeYard=false, activeEstate=false;
let difficulty = 1, rules = tuning("range", 1);
let endDelay = 0;
let runNumber = 0;
function afterInRun(ms, action) {
  const run = runNumber;
  setTimeout(() => { if (run === runNumber && !over) action(); }, ms);
}

/* ---------- systems ----------
   items, loot, pets, deeds and net plug in here. run() tells every system that something happened,
   filt() lets each of them adjust a number. See SYSTEMS.md for the list. */
const mods = [], sys = {}, panels = [];
function run(name, ...a) { for (const m of mods) m[name]?.(...a); }
function filt(name, v, ...a) { for (const m of mods) if (m.filters?.[name]) v = m.filters[name](v, ...a); return v; }
const capOf = (g = gun) => g.beam || g.charge ? g.cap : max(1, Math.round(filt("cap", g.cap, g)));
const reloadOf = () => filt("reload", gun.reload * (has(0) ? 0.7 : 1), gun);
const maxHp = () => Math.round(filt("maxHp", stats().hp));

/* ---------- co-op ----------
   net.js knows who else is here, the rules ask these. Alone there are no mates and every answer is the player. */
const mates = []; /* the other players' bodies, kept by net.js */
const online = () => !!sys.net?.role, guest = () => sys.net?.role === "guest", ghost = () => paused && online();
const crowdK = () => (online() ? 1 + 0.6 * (sys.net.crew() - 1) : 1); /* more players, more dead and tougher bosses */
const stands = (q) => q.hp > 0 && !q.down && !q.away;
const standing = () => { if (!mates.length) return [player]; const l = [player, ...mates].filter(stands); return l.length ? l : [player]; };
/* whom an enemy goes for: the nearest one standing, and no second thoughts in the middle of a blow */
function prey(a) { if (!mates.length) return player; const l = standing(); if (a.wind > 0 && l.includes(a.tgt)) return a.tgt; let b = l[0], d = 1e9; for (const q of l) { const e = a.p.distanceTo(q.p) - (q === a.tgt ? 0.8 : 0); if (e < d) { d = e; b = q; } } return b; }
/* a blow lands. Teammates decide on their own screen whether they dodged it */
const bite = (t, n, from) => (t === player ? hurt(n, from) : sys.net?.hurtMate?.(t, n, from));

/* ---------- state ---------- */
let mode = "story", running = false, paused = false, over = false, time = 0, yaw = 0, pitch = 0, energy = 100, sneak = false, aiming = false, dodge = 0, dx = 0, dz = 0, joyX = 0, joyY = 0, keys = {}, firing = false, coarse = matchMedia("(pointer: coarse)").matches;
let free = false, wave = 0, queue = [], next = 0, intermission = 0, kills = 0, boss = null, ammo = 1, reload = 0, cool = 0, inv = 0, notice = 0, hurtT = 0, shake = 0, punch = 0, slowmo = 0, stop = 0, combo = 0, charge = 5, heat = 0, lastShot = 9, rayLive = null, hitT = 0, camD = 3, camS = 0.5, fov = 56, starBoost = 0, clipEmptyT = 0;
let foes = [], allies = [], dead = [], hazards = [], player, held = {}, gun = guns[0], blade = blades[0], gunMesh, bladeMesh;
const has = (i) => P.skills.includes(i), outbreak = () => mode !== "story";
const flash = new T.PointLight(0xffa050, 0, 14, 1.6), flick = [0, 1, 2, 3].map(() => new T.PointLight(0xff8a3c, 0, 13, 1.7)); scene.add(flash, ...flick);
const F = (y, p = 0, o = V()) => o.set(-sin(y) * cos(p), sin(p), -cos(y) * cos(p));

/* ---------- people ---------- */
const ROLE = {
  scout: { m: "hero", r: 0.3 }, guard: { m: "guard", hp: 70, r: 0.32, gun: "springfield", speed: 2.5 }, vale: { m: "vale", hp: 420, r: 0.33, gun: "colt", speed: 2.7, boss: 1 }, eli: { m: "eli", r: 0.3, gun: "springfield" }, ruth: { m: "ruth", r: 0.3, gun: "colt" },
  dead: { m: ["dead0", "dead1"], r: 0.32, z: 1 }, runner: { m: "dead2", r: 0.3, z: 1, scale: 0.97 }, warden: { m: "warden", r: 0.7, z: 1, big: 1, scale: 1.42 }, oracle: { m: "oracle", r: 0.55, z: 1, big: 1, scale: 1.38 }, titan: { m: "titan", r: 0.9, z: 1, big: 1, scale: 1.72 },
};
ROLE.lodge={...ROLE.vale};
const BOSS = { warden: "X-01, the Warden", oracle: "X-02, the Choir", titan: "X-03, Goliath", vale: "General Vale" };
let uid = 0;
function actor(role, x, z, hp, look) {
  const R = ROLE[role], m = Array.isArray(R.m) ? R.m[look ?? (random() * R.m.length) | 0] : R.m, size = (R.scale || 1) * (R.z && !R.big ? r2(0.95, 1.05) : 1);
  const a = { id: uid++, role, R, body: new Body(m, size), p: V(x, 0, z), yaw: 0, hp: hp ?? R.hp ?? 100, r: R.r, size, big: !!R.big, z: !!R.z, phase: random(), sp: 0, mx: 0, mz: 1, wind: 0, cd: r2(0, 0.6), alert: !!R.z, hitR: V(), stun: 0, seed: random() * 9, rise: 0, vx: 0, vz: 0, tilt: r2(-0.25, 0.25) };
  if (R.big || R.boss) a.hp = Math.round(a.hp * rules.boss * (a.big ? 1.25 : 1.12) * crowdK());
  a.max = a.hp; a.body.u.uDirt.value = R.z ? 0.7 : role === "vale" ? 0.12 : 0.35; a.body.u.uBlood.value = R.z ? r2(0.35, 0.75) : 0;
  if (R.gun) { a.gun = weapon(R.gun); scene.add(a.gun); a.gid = R.gun; } return a;
}
function gone(a) { a.body.free(); if (a.gun) scene.remove(a.gun); }
const loc = (a, x, y, z, o) => o.set(x, y, z).applyAxisAngle(UPV, a.yaw + PI).add(a.p), UPV = V(0, 1, 0);
const g1 = V(), g2 = V(), g3 = V(), gm = new T.Matrix4(), gq = new T.Quaternion(), gx = V(), gy = V();
/* put a gun in both hands. gp and gd are in body space (z ahead, x left) */
function hold(a, gunObj, gp, gd, o = {}) {
  const p = a.body.pose, one = o.side; gd.normalize(); gy.set(o.roll || 0, 1, 0).addScaledVector(gd, -gd.y).normalize(); gx.crossVectors(gy, gd).normalize(); gy.crossVectors(gd, gx); gm.makeBasis(gx, gy, gd); gq.setFromRotationMatrix(gm);
  const put = (v, x, y, z) => v.set(x, y, z).applyQuaternion(gq); const s = a.size;
  put(p.hand[1], -0.022, one ? -0.052 : -0.040, one ? -0.078 : -0.080).add(gp); put(p.fd[1], 0.30, one ? 0.05 : -0.18, 0.95); put(p.td[1], 0.12, 1, 0.1); p.curl[1] = 1.15; p.pole[1].set(-0.75, -0.85, -0.25);
  if (o.left !== false) { const e = o.g2 || gunObj.userData.grip2; if (one) { put(p.hand[0], 0.055, -0.075, -0.070).add(gp); put(p.fd[0], -0.55, 0.12, 0.82); put(p.td[0], 0.1, 0.95, 0.3); p.curl[0] = 1.0; } else { put(p.hand[0], 0.050, e.y - 0.075, e.z - 0.055).add(gp); put(p.fd[0], -0.42, 0.42, 0.80); put(p.td[0], 0.85, 0.45, 0.1); p.curl[0] = 0.95; } p.pole[0].set(0.55, -1, 0.05); }
  a.gunAt = (g) => { g.quaternion.setFromAxisAngle(UPV, a.yaw + PI).multiply(gq0.copy(a.gq)); loc(a, a.gp.x * s, a.gp.y * s, a.gp.z * s, g.position); }; a.gq = (a.gq || new T.Quaternion()).copy(gq); a.gp = (a.gp || V()).copy(gp);
}
const gq0 = new T.Quaternion();
/* everybody's stance: legs, spine, head, then arms by job */
function poseActor(a, dt) {
  const b = a.body, p = b.pose, me = a === player; a.phase += dt * a.sp / (a.sp > 3.4 ? 2.55 : 1.45) / a.size * (a.sp > 3.4 ? 1.25 : 1); a.hitR.multiplyScalar(exp(-dt * 9)); const t = time + a.seed, h = a.hitR, br = sin(t * 1.6) * 0.012;
  const cr = a.crouch = damp(a.crouch || 0, a.dodgeT > 0 ? 0.30 : a.sneak ? (me && sys.stealth.peeking ? .04 : me && sys.stealth.covered ? .39 : .26) : 0, 12, dt); const run = stride(p, a.phase, a.sp, a.mx, a.mz, { crouch: cr + (a.big ? 0.03 : a.z ? 0.035 : 0.012), limp: a.z && !a.big && a.role === "dead" ? 0.55 : 0, wide: a.big ? 0.17 : 0.115, toe: a.z ? 0.22 : 0.14, back: a.sp < 0.3 && !a.z ? -0.10 : 0 }); if (a.sp < 0.3 && !a.z) p.foot[1].z -= 0.0;
  if (me && river?.riding) {
    p.hy=-.47;
    for (let i=0;i<2;i++) p.foot[i].set(i ? -.20:.20,.06,.38);
  }
  const air = me ? (estate?.lab&&!vertical&&!climb?0:lift) : a.labBoss&&!a.flying?0:a.lift;
  if (air) {
    const k = Math.min(1, air * 1.7);
    p.foot[0].y += .25 * k;
    p.foot[1].y += .13 * k;
    p.foot[1].z -= .18 * k;
  }
  if (a.dodgeT > 0) a.dodgeT -= dt; const roll = a.dodgeT > 0 ? sin(clampf(a.dodgeT / 0.39, 0, 1) * PI) : 0, tw = sin(a.phase * PI * 2) * 0.10 * min(1, a.sp / 2);
  if (a.z) return poseDead(a, p, t, dt, tw);
  const lean = (0.05 + run * 0.16) * a.mz + cr * 0.9 + roll * 0.7, side = -a.mx * run * 0.12 + (me ? sys.stealth.lean : 0);
  setE(p.hq, lean * 0.35 + h.x * 0.2, tw * 0.6, side * 0.5); const ay = a.aimY || 0, ap = a.aimP || 0, w = a.up = damp(a.up || 0, a.ready ? 1 : 0, 13, dt);
  setE(p.sq, lean * 0.6 + h.x * 0.5, -tw * 0.4 + ay * 0.4 * w - 0.10 * w, side + h.z * 0.3); setE(p.cq, lean * 0.72 + br - ap * 0.45 * w + h.x, -tw + ay * 0.85 * w - 0.28 * w, side + h.z * 0.6); setE(p.nq, -ap * 0.85 * w + lean * 0.1 + 0.07 * w + h.x * 1.3 + (a.look || 0), ay * w + (a.lookY || 0) * (1 - w), 0.10 * w + h.z);
  const side1 = a.gid === "colt" || a.gid === "raygun", rec = a.shoulder = damp(a.shoulder || 0, a.rec || 0, 32, dt), g = a.gun;
  a.rec = (a.rec || 0) * exp(-dt * 13);
  if (a.slash > 0) { slashPose(a, p, dt); return; }
  if (!g) { for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, q = sin(a.phase * PI * 2 + (i ? PI : 0)) * min(1, a.sp / 2) * (0.20 + run * 0.12); if (a.captive) { p.hand[i].set(s * 0.13, 1.02, 0.26); p.pole[i].set(s, -0.5, -0.4); p.fd[i].set(-s * 0.7, 0.3, 0.6); p.td[i].set(0, 1, 0); } else { p.hand[i].set(s * 0.29, 0.93 - cr, q + 0.05); p.pole[i].set(s * 0.4, 0, -1); p.fd[i].set(s * 0.05, -1, 0.2 + q); p.td[i].set(-s * 0.2, 0, 1); } p.curl[i] = 0.4; } return; }
  const ad = g1.set(sin(ay) * cos(ap), sin(ap), cos(ay) * cos(ap)); let gp, gd;
  const rl = a.reloadT || 0, sway = sin(a.phase * PI * 4) * 0.012 * min(1, a.sp);
  if (side1) { gp = g2.set(-0.085 + ay * 0.3, 1.40 + ap * 0.42 - cr, 0.50 - abs(ap) * 0.1).lerp(g3.set(-0.19, 1.02 - cr + sway, 0.30), 1 - w); gd = ad.clone().lerp(V(0.25, -0.35, 0.8), 1 - w); }
  else { gp = g2.set(-0.150 + ay * 0.12, 1.395 + ap * 0.10 - cr + sway * 0.3, 0.275).lerp(g3.set(-0.150, 1.075 - cr + sway, 0.185), 1 - w); gd = ad.clone().lerp(V(0.52, 0.18 - run * 0.1, 0.72), 1 - w); }
  // Short muzzle climb, stock compression and a second, smaller lever stroke.
  gp.addScaledVector(gd, -rec * (side1 ? 0.95 : 1.42));
  gd.y += rec * (side1 ? 3.7 : 2.35);
  if (me && !rl && (gun.id === "henry" || gun.id === "spencer")) {
    const cycle = sin(PI * clampf((lastShot - 0.065) / (gun.delay - 0.065), 0, 1)) ** 2;
    gp.y -= cycle * 0.046;
    gd.y -= cycle * 0.12;
  }
  if (rl > 0) { const k = sin(clampf(rl, 0, 1) * PI); if (side1) { gd.lerp(V(0.15, 0.9, 0.5), k * 0.75); gp.lerp(V(-0.10, 1.22 - cr, 0.33), k); } else { gd.lerp(V(0.28, 0.62, 0.66), k * 0.8); gp.lerp(V(-0.13, 1.10 - cr, 0.24), k); } }
  if (me && rl>0) {
    const work=ss(.03,.22,rl)*(1-ss(.77,.98,rl));
    if(gun.id==="springfield"){
      // Drop the butt, turn the barrel upright, then settle the stock back into the shoulder.
      gd.lerp(V(.12,.98,.14),work);
      gp.lerp(V(-.05,.81-cr,.35),work);
    } else if(gun.pellets) {
      gd.lerp(V(.45,-.42,.69),work);
      gp.lerp(V(-.11,1.19-cr,.32),work);
    } else if(gun.id==="spencer") gd.lerp(V(.3,-.55,.6),work);
  }
  hold(a, g, gp, gd, { side: side1 });
  if (rl > 0) {
    const reach = ss(0.04, 0.23, rl) * (1 - ss(0.78, 0.98, rl));
    const cycles = a.gid === "shotgun" ? 2 : side1 ? 6 : 4;
    const stroke = a.gid==="springfield" ? sin(PI*clampf((rl-.35)/.37,0,1))**2 : sin(rl * cycles * PI) ** 2;
    if (side1) p.hand[0].addScaledVector(V(0.03 - stroke * 0.02, 0.1 + stroke * 0.03, 0.02), reach);
    else {
      const musket = a.gid === "springfield";
      const m = V(0, 0.08, musket ? .72-stroke*.31 : a.gid==="spencer" ? -.18 : .16).applyQuaternion(gq).add(gp);
      p.hand[0].lerp(m.add(V(0.05, 0.05 + stroke * 0.12, 0)), reach * 0.9);
      p.pole[0].lerp(V(1, -0.6, 0.1), reach);
    }
  }
  if (me && a.toss > 0) {
    const u = 1-a.toss/.4;
    p.hand[0].lerp(V(.31,1.47+.31*sin(u*PI),-.17+.9*u),sin(u*PI));
    a.toss = max(0,a.toss-dt);
  }
  /* idle: weight on one leg */
}
function slashPose(a, p, dt) {
  const D = 0.40; a.slash -= dt; const u = 1 - clampf(a.slash / D, 0, 1), k = a.combo % 3, e = ss(0.12, 0.62, u), s = V(-0.17, 1.40 - (a.crouch || 0), 0.02); let yw, el;
  if (k === 0) { yw = -1.9 + e * 3.1; el = 0.75 - e * 1.15; } else if (k === 1) { yw = 1.35 - e * 3.0; el = 0.15 - sin(e * PI) * 0.12 + (e - 0.5) * 0.3; } else { yw = -0.45 + e * 0.6; el = 1.65 - e * 2.35; }
  const d = V(sin(yw) * cos(el), sin(el), cos(yw) * cos(el)); setE(p.cq, 0.12 + (k === 2 ? (e - 0.3) * 0.5 : 0.1), yw * 0.36, 0); setE(p.sq, 0.08, yw * 0.2, 0); setE(p.nq, 0, (a.aimY || 0) * 0.8, 0); p.hand[1].copy(s).addScaledVector(d, 0.50); p.pole[1].set(-1, -0.5, -0.4);
  const lag = k === 1 ? -1 : 1, T_ = k === 2 ? V(0, -cos(el), sin(el)) : V(cos(yw) * lag, -0.25, -sin(yw) * lag); const bd = d.clone().multiplyScalar(0.92).addScaledVector(T_, (e - 0.35) * 0.9).normalize(); const pal = T_.clone(); a.bladeD = bd; a.bladeU = pal;
  p.fd[1].copy(pal).addScaledVector(bd, 0.25); p.td[1].copy(bd); p.curl[1] = 1.3; const g = a.gun; if (g) { const s0 = side0(a.gid); hold2(a, g, V(0.24, 1.02 - (a.crouch || 0), 0.10), s0 ? V(0.1, -0.8, 0.5) : V(0.25, 0.75, 0.55)); } if (a.slash <= 0) a.bladeD = null;
}
const side0 = (id) => id === "colt" || id === "raygun";
function hold2(a, g, gp, gd) { const p = a.body.pose, r0 = p.hand[1].clone(), r1 = p.fd[1].clone(), r3 = p.td[1].clone(), r4 = p.pole[1].clone(); hold(a, g, gp, gd, { left: false }); p.hand[1].copy(r0); p.fd[1].copy(r1); p.td[1].copy(r3); p.pole[1].copy(r4); p.curl[1] = 1.3; const e = side0(a.gid) ? V(0, -0.05, 0) : V(0.02, -0.03, 0.16); p.hand[0].copy(e.applyQuaternion(gq).add(gp)); p.hand[0].x += 0.05; p.hand[0].z -= 0.05; p.fd[0].set(-0.3, -0.1, 0.9); p.td[0].set(0.2, 1, 0); p.curl[0] = 1.1; p.pole[0].set(1, -0.5, -0.5); }
function poseDead(a, p, t, dt, tw) {
  const h = a.hitR, big = a.big, W_ = a.wind > 0 ? 1 - a.wind / a.windMax : 0, hitK = a.cd > 0 && a.struck ? clampf((a.cd - 0.45) * 2.2, 0, 1) : 0, s1 = sin(t * 1.1), s2 = sin(t * 1.7 + 2), st = a.stun > 0 ? 1 : 0;
  if (a.role === "oracle") { const hov = 0.16 + sin(t * 1.3) * 0.05, c = a.cast > 0 ? 1 : 0; a.cu = damp(a.cu || 0, c, 6, dt); p.hy = hov; for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; p.foot[i].set(s * 0.09, 0.09 + hov, -0.12); p.pitch[i] = 0.7; p.hand[i].set(s * (0.62 - a.cu * 0.12), 1.12 + a.cu * 0.65 + sin(t * 1.4 + i) * 0.05, 0.22 + W_ * 0.25); p.pole[i].set(s, -1, -0.5); p.fd[i].set(s * 0.6, 0.3 + a.cu, 0.6); p.td[i].set(-s * 0.3, 1, 0); p.curl[i] = -0.1; } setE(p.hq, 0.08 + a.sp * 0.05, 0, 0); setE(p.sq, 0.10 - a.cu * 0.2 + h.x * 0.3, 0, h.z * 0.3); setE(p.cq, 0.08 - a.cu * 0.3 + h.x * 0.4, s1 * 0.06, h.z * 0.4); setE(p.nq, -0.05 - a.cu * 0.4, s2 * 0.14, s1 * 0.22); return; }
  if (big) { const lift = a.slamT > 0 ? ss(1.3, 0.35, a.slamT) : 0, drop = a.slamT > 0 ? ss(0.16, 0, a.slamT) : a.slamR > 0 ? a.slamR : 0; if (a.slamR > 0) a.slamR = max(0, a.slamR - dt * 1.4); const L = lift * (1 - drop); setE(p.hq, 0.12 + drop * 0.35, tw, 0); setE(p.sq, 0.16 + drop * 0.4 - L * 0.2 - W_ * 0.1 + h.x * 0.2, -tw - W_ * 0.5 + hitK * 0.5, h.z * 0.2); setE(p.cq, 0.18 + drop * 0.45 - L * 0.3 + h.x * 0.25, -tw * 1.6 - W_ * 0.6 + hitK * 0.8, h.z * 0.25); setE(p.nq, 0.05 - L * 0.4, sin(t * 0.9) * 0.12, s1 * 0.07); p.hy -= drop * 0.12;
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, q = sin(a.phase * PI * 2 + (i ? PI : 0)) * 0.20 * min(1, a.sp); p.hand[i].set(s * 0.52, 0.86, 0.24 + q); if (i) p.hand[i].lerp(V(-0.62, 1.62, -0.1), W_).lerp(V(0.25, 0.95, 0.85), hitK); p.hand[i].lerp(V(s * 0.24, 2.02, 0.10), L).lerp(V(s * 0.22, 0.42, 0.72), drop); if (a.move?.type === "charge") {
      p.hand[i].set(.37*s, i ? 1.38 : 1.02, i ? .58 : .35);
      setE(p.cq,.54,.31,-.12);
    }
    p.pole[i].set(s, -0.4, -0.8); p.fd[i].set(s * 0.05, -1, 0.4 + L); p.td[i].set(-s * 0.7, 0.1, 0.8); p.curl[i] = 1.0; } return; }
  const run = a.role === "runner" && a.sp > 1.5 ? 1 : 0, lean = 0.22 + run * 0.26; setE(p.hq, lean * 0.4, tw * 1.2, a.tilt * 0.35); setE(p.sq, lean + h.x * 0.8 + s1 * 0.03 - st * 0.2, -tw, a.tilt * 0.5 + h.z * 0.6 + s2 * 0.04); setE(p.cq, lean * 1.35 + h.x * 1.2 - W_ * 0.3 + hitK * 0.35 - st * 0.3, -tw * 2 - W_ * 0.4 + hitK * 0.5, a.tilt * 0.8 + h.z); setE(p.nq, -0.12 + h.x * 1.6 - W_ * 0.3 + s2 * 0.05, s1 * 0.16 + h.z, a.tilt * 1.4 + sin(t * 2.3) * 0.09);
  for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, j = sin(t * 2.1 + i * 2) * 0.05, up = i ? a.tilt : -a.tilt; if (run) { const q = sin(a.phase * PI * 2 + (i ? PI : 0)); p.hand[i].set(s * 0.30, 1.22 + j + q * 0.14, 0.42 + q * 0.16); } else p.hand[i].set(s * (0.17 + j), 1.24 + up * 0.8 + j, 0.52 + j * 0.8 - abs(up) * 0.3); p.hand[i].lerp(V(s * 0.34, 1.66, 0.12), W_).lerp(V(s * 0.03, 1.05, 0.74), hitK); if (st) p.hand[i].lerp(V(s * 0.5, 1.2, -0.05), 0.6); p.hand[i].y -= 0.05; p.pole[i].set(s * 0.8, -1, -0.1); p.fd[i].set(s * -0.1, -0.25 + j * 3, 1); p.td[i].set(-s * 0.9, 0.5, 0); p.curl[i] = 0.45 + j * 3; }
}
/* solve, place the gun, pick the level of detail */
const fr = new T.Frustum(), fmx = new T.Matrix4(), sph = new T.Sphere(V(), 1.7);
function show(a, dt) { poseActor(a, dt); let y = a === player ? lift + (river?.riding ? .70 : 0) : a.lift || 0; if (a.rise > 0) { a.rise -= dt; const k = clampf(a.rise / rules.rise, 0, 1); y = -1.75 * a.size * k * k; if (random() < 0.5) FX.dirtUp(a.p, 0.25); } const q = V(a.p.x, W.floorAt(a.p.x,a.p.z) + y, a.p.z); a.body.solve(q, a.yaw); if (a.gun && a.gunAt) { a.gunAt(a.gun); a.gun.position.y += y; a.gun.updateMatrixWorld(true); } see(a.body, a.p, y); if (a.body.u.uHit.value > 0) a.body.u.uHit.value = max(0, a.body.u.uHit.value - dt * 9); }
function see(b, p, y=0) { const d = cam.position.distanceTo(p); sph.center.set(p.x, 1+y, p.z); sph.radius = 2 * b.scale + 0.6; b.detail((d / b.scale) * (coarse ? 1.25 : 1) * (56 / cam.fov) ** -1 * (GFX.level ? 1 : 1.5), (fr.intersectsSphere(sph) || d < 6) && (b === player?.body || camD < 0.5 || hypot(cam.position.x - p.x, cam.position.z - p.z) > 0.62 * b.scale)); }

/* ---------- the player's hands ---------- */
function equip() { gun = guns[P.gun]; blade = blades[P.blade]; if (gunMesh) scene.remove(gunMesh); if (bladeMesh) scene.remove(bladeMesh); gunMesh = held[gun.id] ??= weapon(gun.id); bladeMesh = held[blade.id] ??= weapon(blade.id); scene.add(gunMesh, bladeMesh); bladeMesh.visible = false; player.gun = gunMesh; player.gid = gun.id; reload = 0; cool = 0.25; ammo = gun.charge ? charge : gun.beam ? 100 - heat : (clip[gun.id] ??= capOf()); $("ammo").className = gun.wild ? "wild" : ""; }
let clip = {};
function swapGun(i) { if (player.down) return; if (i === undefined) { i = inTrial() ? (P.gun + 1) % guns.length : spare();
    if (i < 0) return notify("Find a gold strongbox to add a second gun.", 2); } if (i === P.gun || !guns[i] || !owns(guns[i])) return; if (!gun.charge && !gun.beam) clip[gun.id] = ammo; const previous = P.gun; P.gun = i; reserve(previous); P.peak = max(P.peak || 2, stats().rating); save(); equip(); SND.play("click"); notify(gun.name, 1.1); }
function notify(m, t = 2) { $("notice").textContent = m; notice = t; }
function gain(n, why = "") { if (inTrial()) { if (why) notify(why, 1.2); return; } n = Math.round(filt("xp", n, why)); const o = P.xp; const oldLevel=stats().level; P.xp += n; const newLevel=stats().level;if(newLevel>oldLevel){why+=(why?" · ":"")+"Level "+newLevel;if(player)ctx.refit();} const un = [...guns, ...blades].filter((g) => !g.unlock && o < g.xp && P.xp >= g.xp && !P.found.includes(g.id)).map((g) => g.name); save(); notify((why ? why + "  " : "") + "+" + n + " XP" + (un.length ? "\nUnlocked: " + un.join(", ") + ". Check your armory." : ""), un.length ? 4.5 : 1.6); if (un.length) SND.play("gain"); }

/* ---------- hitting things ---------- */
const HB = [["head", 4, 0, 1.70, 0.012, 0.125], ["torso", 2, 0, 1.34, 0, 0.20], ["torso", 1, 0, 1.12, 0, 0.175], ["torso", 0, 0, 0.94, 0, 0.175], ["limb", 13, 0.098, 0.74, 0, 0.095], ["limb", 17, -0.098, 0.74, 0, 0.095], ["limb", 14, 0.105, 0.34, 0, 0.075], ["limb", 18, -0.105, 0.34, 0, 0.075], ["limb", 5, 0.29, 1.32, 0, 0.065], ["limb", 9, -0.29, 1.32, 0, 0.065], ["limb", 6, 0.48, 1.13, 0, 0.06], ["limb", 10, -0.48, 1.13, 0, 0.06]];
const hc = V(), hd = V();
/* nearest thing of a body on a ray. slack widens it for the aim help */
function hitBody(a, o, d, far, slack = 0) { hc.set(a.p.x, W.floorAt(a.p.x,a.p.z) + (a.lift || 0) + a.size, a.p.z).sub(o); const along = hc.dot(d); if (along < -1 || along > far + 1.5 || hc.lengthSq() - along * along > (1.65 * a.size + slack * along) ** 2) return null; let best = null; for (const [k, i, x, y, z, r] of HB) { const R = r * (a.big && k !== "head" ? 1.55 : a.big ? 1.15 : 1) * a.size + slack * max(0, along) + (slack && along < camD + 3.4 ? 0.30 : 0); a.body.at(i, x, y, z, hc); hd.subVectors(hc, o); const t = hd.dot(d); if (t < 0.1 || t > far) continue; const m = hd.lengthSq() - t * t; if (m > R * R) continue; const q = slack ? Math.sqrt(m) / t + (k === "limb" ? 0.03 : k === "head" ? 0.004 : 0) : t - Math.sqrt(R * R - m); if (!best || q < best.q) best = { q, t: slack ? t : q, k, i, c: hc.clone(), a }; } return best; }
function sight(slack) { const o = cam.position, d = cam.getWorldDirection(V()), wall = rayWorld(o, d, 90); let b = null; for (const a of foes) { if (a.hp <= 0 || a.rise > 0.5) continue; const h = hitBody(a, o, d, wall, slack); if (h && h.t > camD * 0.7 && (!b || (slack ? h.q < b.q : h.t < b.t))) b = h; } return { o, d, wall, b }; }
let target = null;
function look() { const s = sight(0); let b = s.b; if (!b && P.assist) { b = sight(coarse ? (aiming ? 0.030 : 0.055) : 0.014).b; if (b && !estate?.lab && !clear(player.p, b.a.p, 1.35)) b = null; } if (b && b.t > (gun.range || 60) + 4) b = null; target = b; return { point: b ? b.c.clone() : s.o.clone().addScaledVector(s.d, min(s.wall, 70)), b, s }; }
const bm = V();
function muzzle(g = gunMesh) { return g.localToWorld(bm.copy(g.userData.muzzle)).clone(); }
function die(a, dir, force, how, k, by = true) {
  a.hp = 0; kills++; const v = dir.clone().multiplyScalar(force * 0.42); v.x += -sin(a.yaw) * a.sp * 0.7; v.z += -cos(a.yaw) * a.sp * 0.7; v.y += force * 0.10;
  a.fall = new Fall(a.body, v, blocked); const pt = { head: 3, torso: 1, limb: 0 }[k] ?? 1; a.fall.kick(pt, dir.clone().multiplyScalar(force * (k === "head" ? 1.6 : 1.3))); if (pt === 3) a.fall.kick(2, dir.clone().multiplyScalar(force * 0.6)); a.fall.kick(random() < 0.5 ? 4 : 7, V(r2(-1, 1), r2(0, 0.6), r2(-1, 1)).multiplyScalar(force * 0.35)); a.deadT = 0; dead.push(a);
  if (a.gun) { a.drop = { v: V(dir.x * 1.5 + r2(-1, 1), 2.2, dir.z * 1.5 + r2(-1, 1)), w: V(r2(-5, 5), r2(-3, 3), r2(-5, 5)) }; }
  if (how === "ray") { a.burn = 0.0001; a.body.u.uBurnC.value.setRGB(0.25, 2.4, 0.5); SND.play("burn", 0.8); } else if (how === "judgment") { a.body.u.uBurnC.value.setRGB(2.6, 0.9, 0.15); if (a.z && !a.big) a.burn = 0.0001; } else if (how === "star") a.body.u.uBurnC.value.setRGB(0.4, 1.2, 3.2); else a.body.u.uBurnC.value.setRGB(1.6, 0.55, 0.12);
  if (a.big || a === boss) { slowmo = 1.1; SND.play("roar", 1); shake = 0.6; } else if (k === "head") slowmo = max(slowmo, 0.12);
  const mine = !a.theirs; /* a teammate's kill gives XP, not health or charge */
  if (has(3) && mine) player.hp = min(player.max, player.hp + 12); if (mine && (how === "star" || how === "blade")) player.hp = min(player.max, player.hp + (blade.wild ? 8 : 0)); if (how !== "judgment" && mine) charge = min(5, charge + 1); if (gun.charge) ammo = charge;
  gain(a.big ? 100 : a === boss ? 80 : k === "head" ? 30 : 20, k === "head" && !a.big ? "Headshot" : a.big || a === boss ? (a.title || BOSS[a.role]) + " is down" : "");
  run("kill", a, { how, k, by, dir });
}
// Fatal hits detach the closest posed limb. Ignore bosses and distant sword arcs.
function finishLimb(a, o, dir) {
  const sword = o.how === "blade" || o.how === "star";
  if (!FX.S.blood || a.big || a === boss || (!sword && !o.close && o.k !== "limb") || o.how === "ray" || !o.at) return;
  if (player.p.distanceTo(a.p) > (sword ? 3.2 : o.k === "limb" ? 45 : 6)) return;
  let first = 5, closest = Infinity;
  for (const i of [5, 9, 13, 17]) {
    const d = min(a.body.P[i].distanceToSquared(o.at), a.body.P[i+1].distanceToSquared(o.at));
    if (d < closest) { first = i; closest = d; }
  }
  const push = a.body.P[first].clone().sub(a.p).setY(0).normalize().multiplyScalar(1.7);
  push.addScaledVector(dir, sword ? 1.6 : 3.8).setY(r2(1.8, 3.1));
  a.body.sever(first, push);
  const way = push.clone().normalize(), root = a.body.P[first];
  FX.blood(root, way, 2.3);
  FX.splat(root, way, sword ? 1 : 1.8);
  FX.mark(root.x + way.x * 0.8, root.z + way.z * 0.8, r2(0.5, 0.9));
  SND.play("skull", 0.7 * volOf(a.p), panOf(a.p));
}
function damage(a, n, o = {}) {
  if (a.hp <= 0) return; const dir = o.dir || V(0, 0, 1), k = o.k || "torso", mult = o.flat ? 1 : k === "head" ? (a.big ? 1.6 : 2.6) : k === "limb" ? 0.95 : 1; const by = o.by !== "ally" && o.by !== "mate"; if (o.by !== "mate") n = n * mult * (supply === "powder" && by ? 1.25 : 1); if (by) n = filt("dealt", n, a, { ...o, k }); n = Math.round(n);
  if (by && (o.how==="blade" || o.how==="star") && time<a.openUntil) {
    n *= 3; a.openUntil=0; stop=.095; SND.play("thud",1.1);
    notify("Riposte · Triple damage",1.1);
  } else if ((a.big || a.R?.boss) && by && !a.move && !(a.stun>0) && !o.silent && n<a.hp) {
    const melee=o.how==="blade" || o.how==="star";
    const pressure=melee ? .36:Math.min(.34,n/420)*(k==="head"?1.55:1);
    a.posture=(a.posture||0)+pressure;
    a.lastPressure=time;
    if(a.posture>=1)stagger(a);
  }
  const last = a.hp <= n; if (a.nid === undefined) a.hp -= n; else { sys.net?.hit?.(a, n, k, o, by); a.hp = max(1, a.hp - n); } /* a guest only reports the hit, the host decides who dies */
  a.alert = true; a.body.u.uHit.value = min(1, 0.35 + n / 160);
  const c = cos(a.yaw), s = sin(a.yaw), fz = -(dir.x * -s + dir.z * -c), sx = dir.x * c - dir.z * s, pw = min(0.75, n / 130) / (a.big ? 5 : 1); a.hitR.x -= -fz * pw * -1; a.hitR.z += sx * pw; if (!a.big && a !== boss && n > 26) { a.stun = max(a.stun, min(0.55, n / 170)); a.wind = 0; a.vx += dir.x * n * 0.016; a.vz += dir.z * n * 0.016; }
  if (o.at) { if (o.how !== "ray" || random() < 0.15) FX.blood(o.at, dir, o.how === "ray" ? 0.3 : min(1.6, 0.5 + n / 110)); if (FX.S.blood && o.i !== undefined && o.how !== "ray") a.body.wound(o.i, o.at, k === "head" ? 0.075 : clampf(n / 900, 0.05, 0.15)); } if (by && o.at && !o.how && n > 30) FX.splat(o.at, dir, 0.35);
  if (by && !o.silent) { hitT = 0.16; $("hitm").style.color = last ? "#ff5a3c" : "#fff"; if (o.how !== "ray") { SND.play(k === "head" ? "skull" : "flesh", 0.9); } }
  if (a.hp <= 0) { sys.net?.fell?.(a, n, k, o, dir, by); fell(a, n, k, o, dir, by); }
}
/* the end of an enemy. In co-op every screen plays it */
function fell(a, n, k, o, dir, by) {
  if (FX.S.blood && k === "head" && a.z && !a.big && n > 60 && o.how !== "ray") { a.body.head = 0.001; FX.splat(a.body.P[4], V(dir.x, 0.6, dir.z), 2); FX.blood(o.at || a.body.P[4], V(dir.x, 0.8, dir.z), 2.6); } else finishLimb(a, { ...o, k }, dir); if (FX.S.blood && o.how !== "ray") FX.mark(a.p.x + dir.x * 0.6, a.p.z + dir.z * 0.6, r2(0.5, 0.9)); die(a, dir, (o.force ?? min(7, 2.2 + n / 38)) / (a.big ? 2 : 1), o.how, k, by); if (by && !o.soft) stop = a.big ? 0.12 : k === "head" ? 0.055 : 0.025;
}
function hurt(n, from) { if (inv > 0 || dodge > 0 || over || player.down) return; if (inTrial()) n *= 0.35; if (supply === "plate") n *= 0.7; n = filt("taken", n * rules.damage, from); if (n <= 0) return; player.hp -= n; run("hurt", n, from); inv = 0.5; hurtT = 1; shake = max(shake, 0.35); SND.play("hurt"); player.hitR.x += 0.25; if (from) { const a = wrap(atan2(from.x - player.p.x, from.z - player.p.z) + PI - yaw); $("arc").style.transform = "rotate(" + -a + "rad)"; $("arc").style.opacity = 1; } if (random() < 0.7) FX.blood(player.body.P[2], V(r2(-1, 1), 0, r2(-1, 1)), 0.4); }
function backstab(a) { return sys.stealth.ambush(a); }
const nearest = (a = player) => { let b, d = 1e9; for (const f of foes) if (f.hp > 0) { const q = a.p.distanceTo(f.p); if (q < d) { d = q; b = f; } } return b; };
function loadGun() { if (gun.charge || gun.beam) return; if (ammo < capOf() && !reload) { reload = player.reloadMax = reloadOf(); SND.play("click"); player.clicks = 0; } }
const DIRT = [0.42, 0.33, 0.25];
function impact(p, d, big) { FX.sparks(p, d.clone().negate(), 6, [8, 4, 1.3], 6); if (p.y < 0.06) { FX.dirtUp(p, 0.6); FX.smoke(p, V(0, 0.6, 0), 0.4, DIRT); } else { FX.sparks(p, d.clone().negate(), 7); FX.smoke(p, d.clone().multiplyScalar(-0.5), 0.35, DIRT); for (let i = 0; i < 5; i++) FX.puff({ x: p.x, y: p.y, z: p.z, kind: 2, c: [0.13, 0.09, 0.055], s: r2(0.015, 0.04), vx: -d.x * 2 + r2(-1, 1), vy: r2(0, 2), vz: -d.z * 2 + r2(-1, 1), g: 9, life: 0.7 }); } void big; }
function shoot() {
  if (cool > 0 || dodge > 0 || player.slash > 0) return false; if (gun.beam) return true; if (reload) return false;
  if (ammo <= 0) { if (gun.charge) { if (clipEmptyT <= 0) { SND.play("click"); notify("Judgment is empty. Kills with anything else feed it.", 1.8); clipEmptyT = 1.2; } return false; } loadGun(); return false; }
  const L = look(), m = muzzle(), dir = L.point.clone().sub(m).normalize(), dm = has(4) ? 1.3 : 1; lastShot = 0; cool = gun.delay; ammo--; if (gun.charge) charge = ammo; player.rec = (gun.kick*(1-.12*(P.attachments?.[gun.id]?.grip||0))) * (aiming ? 0.8 : 1); punch += (gun.kick*(1-.12*(P.attachments?.[gun.id]?.grip||0))) * (gun.pellets ? 0.72 : 0.58); shake = max(shake, (gun.kick*(1-.12*(P.attachments?.[gun.id]?.grip||0))) * 3.9); yaw += r2(-1, 1) * (gun.kick*(1-.12*(P.attachments?.[gun.id]?.grip||0))) * 0.10;
  if (gun.id === "judgment") { judgment(m, L, dm); }
  else {
    FX.flash(m, dir, [10, 5.4, 1.9], gun.pellets ? 2.3 : 1.6); FX.smoke(m, dir, gun.smoke * 1.12);
    FX.puff({x:m.x,y:m.y,z:m.z,vx:dir.x*.7+.22,vy:.41,vz:dir.z*.7,gs:.71,s:.32,life:1.42,
      a:.39,spin:.54,c:FX.lightOf.smoke}); FX.sparks(m, dir, gun.pellets ? 22 : 12, [9, 4.4, 1.3], 9); if (m.y < 2 && !gun.side) FX.dirtUp(V(m.x + dir.x * 0.7, 0, m.z + dir.z * 0.7), 0.5); flash.color.setRGB(1, 0.58, 0.25); flash.position.copy(m).addScaledVector(dir, 0.3); flash.intensity = 135; SND.play(gun.pellets ? "shotgun" : gun.side ? "pistol" : "musket");
    const ends = [], sum = new Map(), cd = L.b ? L.b.c.clone().sub(cam.position).normalize() : L.s.d.clone(), sp = gun.spread * (1-.12*(P.attachments?.[gun.id]?.sight||0)) * (aiming ? 0.45 : 1) * (1 + player.sp * 0.25);
    for (let i = 0; i < (gun.pellets || 1); i++) { const d = cd.clone().add(V(r2(-1, 1), r2(-1, 1), r2(-1, 1)).multiplyScalar(L.b && !gun.pellets ? 0 : sp)).normalize(), wall = rayWorld(cam.position, d, 90); let b = null; for (const a of foes) { if (a.hp <= 0) continue; const h = hitBody(a, cam.position, d, wall); if (h && h.t > camD * 0.7 && (!b || h.t < b.t)) b = h; } const end = cam.position.clone().addScaledVector(d, b ? b.t : wall); if (b) { const e = sum.get(b.a) || { n: 0, k: b.k, i: b.i, at: end }; e.n += gun.damage * (b.t > gun.range ? 0.45 : 1) * (gun.pellets && b.t > 9 ? 0.6 : 1) * (gun.pellets && b.k === "head" ? 0.7 : 1); if (b.k === "head") e.k = "head"; sum.set(b.a, e); } else if (wall < 88 && (!gun.pellets || i < (GFX.level ? 4 : 2))) impact(end, d); if (i < 4) ends.push(end); if (i < 2) FX.beam(m.clone().addScaledVector(dir, .36),end,.012,[.76,.47,.21],.043); }
    run("shot", gun, ends);
    for (const [a, e] of sum) damage(a, e.n * dm, { k: e.k, i: e.i, at: e.at, dir: V(dir.x, 0.05, dir.z).normalize(), close: !!gun.pellets || e.k === "limb" && gun.damage >= 75, force: gun.pellets ? 9 : min(9, 4 + gun.damage / 24) });
  }
  if (!outbreak()) for (const a of foes) if (player.p.distanceTo(a.p) < 15) a.alert = true;  return true;
}
/* Catcher's own: straight through everyone, then it jumps */
function judgment(m, L, dm) {
  const o = cam.position, d = L.b ? L.b.c.clone().sub(o).normalize() : L.s.d.clone(), wall = rayWorld(o, d, 90), end = o.clone().addScaledVector(d, wall), C = [6, 2.3, 0.45]; run("shot", gun, [end]); const dir = end.clone().sub(m).normalize(); SND.play("judgment"); FX.flash(m, dir, [14, 6, 1.4], 1.9); FX.smoke(m, dir, 0.8, [0.75, 0.42, 0.24]); flash.color.setRGB(1, 0.45, 0.12); flash.position.copy(m).addScaledVector(dir, 0.6); flash.intensity = 190; FX.beam(m, end, 0.20, C, 0.55); FX.beam(m, end, 0.05, [12, 8, 4], 0.35); FX.bolt(m, end, C, 0.09); const l = m.distanceTo(end); for (let i = 0; i < min(46, l * 2.4); i++) { const q = m.clone().lerp(end, random()); FX.puff({ x: q.x, y: q.y, z: q.z, kind: 1, c: [6, 2.2, 0.4], s: r2(0.02, 0.055), vx: r2(-0.6, 0.6), vy: r2(-0.2, 0.9), vz: r2(-0.6, 0.6), g: -0.5, life: r2(0.4, 1.3) }); }
  const hits = []; for (const a of foes) { if (a.hp <= 0) continue; const h = hitBody(a, o, d, wall, 0.004); if (h && h.t > camD * 0.7) hits.push(h); } hits.sort((a, b) => a.t - b.t); const seen = new Set(hits.map((h) => h.a)); for (const h of hits) damage(h.a, gun.damage * dm, { k: h.k, i: h.i, at: h.c, dir: V(dir.x, 0.1, dir.z), force: 7, how: "judgment", soft: 1 });
  const center = hits[0]?.c || (wall < 88 ? end.clone().addScaledVector(d, -0.08) : null);
  if (center) {
    FX.sparks(center, V(0, 1, 0), 24, C, 6);
    FX.smoke(center, V(0, 1, 0), 1.5, [0.6, 0.36, 0.2]);
    SND.play("thud", volOf(center), panOf(center));
    for (const a of foes) {
      if (a.hp <= 0 || seen.has(a) || a.rise > 0.5) continue;
      const at = a.body.P[2], delta = at.clone().sub(center), distance = delta.length();
      if (distance >= gun.blast || distance < 0.01) continue;
      delta.normalize();
      if (rayWorld(center, delta, distance) < distance - 0.02) continue;
      const strength = 1 - distance / gun.blast;
      damage(a, 85 * strength * dm, { flat: 1, at, i: 2, dir: delta, force: 7 * strength, how: "judgment", soft: 1 });
    }
  }
  let from = hits[0]?.c, left = 3; while (from && left--) { let b = null, bd = 6; for (const a of foes) if (a.hp > 0 && !seen.has(a)) { const q = a.body.P[2].distanceTo(from); if (q < bd && clear(from, a.p, from.y)) { bd = q; b = a; } } if (!b) break; seen.add(b); const c = b.body.P[2].clone(); FX.bolt(from, c, C, 0.12); damage(b, gun.damage * 0.45 * dm, { flat: 1, at: c, i: 2, dir: c.clone().sub(from).setY(0).normalize(), how: "judgment", soft: 1 }); from = c; }
  if (wall < 88) { impact(end, d); FX.mark(end.x, end.z, 1.0, 1); FX.sparks(end, d.clone().negate(), 20, [9, 4, 1]); } stop = 0.045;
}
function burnRay(dt) {
  const L = look(), m = muzzle(), wall = rayWorld(L.s.o, L.s.d, gun.range), end = L.b ? L.b.c : L.s.o.clone().addScaledVector(L.s.d, wall); FX.beam(m, end, 0.15, [0.35, 2.6, 0.6], 0.02, true); FX.bolt(m, end, [0.3, 2.2, 0.5], 0.045); flash.color.setRGB(0.25, 1, 0.35); flash.position.copy(end).lerp(m, 0.12); flash.position.y += 0.15; flash.intensity = (20 + random() * 8) * min(1, end.distanceTo(m) / 3); lastShot = 0; player.rec = 0.008; shake = max(shake, 0.05); FX.sparks(end, V(0, 0.6, 0), 2, [1, 7, 1.6], 3); FX.puff({ x: m.x, y: m.y, z: m.z, kind: 1, c: [1, 8, 2], s: 0.22, life: 0.04 });
  if (L.b) { const d = end.clone().sub(m).setY(0).normalize(); damage(L.b.a, gun.damage * dt * (has(4) ? 1.3 : 1) + random(), { k: L.b.k === "head" ? "torso" : L.b.k, i: L.b.i, at: end, dir: d, how: "ray", force: 1.2 }); if (random() < 0.5) FX.ash(end, 0.6); } else if (wall < gun.range) { if (random() < 0.1) FX.mark(end.x, end.z, 0.35, 1); FX.smoke(end, V(0, 0.6, 0), 0.12, [0.2, 0.3, 0.2]); } heat += dt * 27; if (heat >= 100) { heat = 100; reload = player.reloadMax = reloadOf(); notify("Too hot. Let it cool.", 1.5); SND.play("burn", 0.6); FX.smoke(m, V(0, 1, 0), 1, [0.4, 0.55, 0.42]); }
}
// Only a committed melee swing can be parried. Spells, charges and bullets need a dodge.
function parryable(a) {
  return a.hp>0 && a.tgt===player && (a.z || a.melee) && a.wind>0 && a.wind<=.24 &&
    !a.move && a.p.distanceTo(player.p)<(a.big?3.15:2.2) && clear(a.p,player.p,.95);
}
function stagger(a) {
  a.wind=0; a.melee=false; a.struck=false; a.posture=0;
  a.stun=1.65; a.cd=1; a.openUntil=time+1.65;
  FX.sparks(a.body.P[2],UPV,12,[6,3,.7],4);
  SND.play("lever",1); stop=.06;
  notify("Guard broken · Close in and tap Blade",1.4);
}
function strike() {
  if (player.slash > 0.12 || dodge > 0) return; if (!free && mode === "story" && player.p.distanceTo(LOCK) < 2.4) return freeThem(); if (energy < 16) return; energy -= 16; reload = 0;
  player.silent = false;
  if (sneak) {
    const victim = nearest();
    if ((!estate?.lab||abs(lift-(victim?.lift||0))<1.45)&&backstab(victim)) { cool=.42; return sys.stealth.execute(victim); }
  }
  const counter=foes.find(parryable);
  if(counter) {
    stagger(counter); energy=min(100,energy+24); inv=.31;
    player.yaw=atan2(player.p.x-counter.p.x,player.p.z-counter.p.z);
    player.slash=.4; player.combo=1; player.cut=new Set(foes); cool=.36;
    SND.play("swing",.8);
    return;
  }
  combo = time - (player.lastHit || 0) < 0.95 ? combo + 1 : 0; player.lastHit = time; player.slash = 0.40; player.combo = combo; run("swing", combo, blade); player.cut = new Set(); cool = 0.42; SND.play(blade.wild ? "star" : "swing", blade.wild ? 0.7 : 0.9); let a = nearest(); if (a && a.p.distanceTo(player.p) < blade.reach + 1.2 && clear(player.p, a.p)) { const t = atan2(player.p.x - a.p.x, player.p.z - a.p.z); player.yaw = t; const d = a.p.distanceTo(player.p) - a.r - 1.0; if (d > 0) { player.vx += -sin(t) * d * 7; player.vz += -cos(t) * d * 7; } } else player.yaw = yaw;
}
function cutting() { /* the middle of the swing */
  if (player.silent) return;
  const u = 1 - player.slash / 0.40; if (u < 0.2 || u > 0.72) return; for (const a of foes) { if (a.hp <= 0 || player.cut.has(a) || a.rise > 0.6) continue; const x = a.p.x - player.p.x, z = a.p.z - player.p.z, d = hypot(x, z) || 1; if ((estate?.lab && abs((a.lift||0)-lift)>1.55) || d > blade.reach + a.r * 0.6 || (-x * sin(player.yaw) - z * cos(player.yaw)) / d < 0.25 || !clear(player.p, a.p,1.2+lift)) continue; player.cut.add(a); const bs = backstab(a), dir = V(x / d, 0.1, z / d); damage(a, bs ? 260 : blade.damage * (has(2) ? 1.4 : 1) * (combo % 3 === 2 ? 1.5 : 1), { k: bs ? "torso" : random() < 0.2 ? "head" : "torso", flat: 1, i: 2, at: a.body.at(2, r2(-0.1, 0.1), r2(1.2, 1.4), 0.14, V()), dir, force: combo % 3 === 2 ? 6 : 4, how: blade.wild ? "star" : "blade" }); if (bs) notify("Silent", 1.2); shake = max(shake, 0.16); }
  if (blade.wild && !player.thrown && u > 0.34) { player.thrown = true; const k = combo % 3; FX.throwArc(V(player.p.x - sin(player.yaw) * 0.9, 1.18, player.p.z - cos(player.yaw) * 0.9), player.yaw, P.assist && target ? clampf(atan2(target.c.y - 1.2, target.a.p.distanceTo(player.p)), -0.4, 0.5) : 0, k === 2 ? 1.35 : k ? 0.35 : -0.45, (w) => { const q = w.m.position; if (blocked(q.x, q.z, 0.02, q.y)) { w.dead = true; FX.sparks(q, w.d.clone().negate(), 12, [1.2, 3, 8]); } for (const a of foes) if (a.hp > 0 && !w.seen.has(a) && hypot(a.p.x - q.x, a.p.z - q.z) < 1.15 + a.r) { w.seen.add(a); damage(a, 60 * (has(2) ? 1.4 : 1), { flat: 1, i: 2, at: a.body.P[2].clone(), dir: V(w.d.x, 0.15, w.d.z), force: 5, how: "star", soft: 1 }); FX.sparks(a.body.P[2], w.d, 12, [1.5, 4, 9]); } flash.color.setRGB(0.35, 0.65, 1); flash.position.copy(q); flash.intensity = 34; }); }
}
function callArmy() {
  boss = actor("vale", 0, -17.5);
  foes.push(boss, actor("guard", -2.4, -12), actor("guard", 3, -6.2));
  foes.forEach(a => a.alert = true);
}
function reachCrossing() {
  W.setYard(false); activeYard = false; resetGrid(.6);
  player.p.set(0,0,16);
  allies.forEach((a,i) => a.p.set(i ? 1 : -1,0,17));
}
function confrontOwners() {
  for (const [name, x, z] of [["Silas Mercer", 1, -12], ["Amos Mercer", 2, 6]]) {
    const owner = actor("guard", x, z, 95);
    owner.ownerName = name;
    owner.body.mat.color.setRGB(.8, .62, .46);
    foes.push(owner);
  }
}
function freeThem() {
  free = true; story.openGate(); run("freed"); setGate(false); FX.dirtUp(V(PEN[0], 0, PEN[1] + 1.4), 2); SND.play("thud", 1.4); player.hp = player.max; allies.forEach((a, i) => { a.captive = false; a.gid = a.R.gun; a.gun = weapon(a.gid); scene.add(a.gun); a.cd = 1 + i; }); foes.forEach((f) => (f.alert = true)); gain(45, "Ruth and Eli are free."); if (find("northstar")) afterInRun(1700, () => notify("Ruth hands you the North Star.\nPick your blade in the armory.", 5)); }

/* ---------- enemies ---------- */
// Keep ground coordinates for pathfinding. Only the feet, weapon, camera
// and collision height follow the jump arc. Remember a safe landing spot.
let climb=null;
let lift = 0, vertical = 0, sprint = false, tired = false, stickSprint = false;
const landing = V();
function ledge(){
  if(!estate?.lab||climb||vertical)return null;
  const x=joyX+(keys.KeyD||0)-(keys.KeyA||0),z=joyY+(keys.KeyS||0)-(keys.KeyW||0);
  const angle=yaw+(hypot(x,z)>.12?atan2(-x,-z):0);
  return mantle(labMap,{x:player.p.x,z:player.p.z,h:lift},-sin(angle),-cos(angle));
}
function jump() {
  if (climb || vertical || (lift&&!estate?.lab) || dodge > 0 || energy < 20 || player.slash > .1) return;
  landing.copy(player.p);
  energy -= 20;
  climb=ledge();
  vertical = climb?0:7.6;
  SND.play("hurt",.17);
  SND.play("step", .7);
}
function airborne(dt) {
  if(estate?.lab){
    if(climb){
      const u=min(1,(climb.t+=dt)/climb.duration),p=position(climb,u);
      player.p.set(p.x,0,p.z);lift=p.h;
      if(u===1){lift=climb.b.h;climb=null;SND.play("step",1.2)}
      return
    }
    const floor=support(labMap,player.p.x,player.p.z,lift,player.r);
    if(!vertical&&lift===floor)return;
    const y=lift+vertical*dt-10*dt*dt;
    vertical-=20*dt;
    lift=max(floor,y);
    if(y<=floor){vertical=0;SND.play("step",1.15)}
    return
  }
  if (!vertical && !lift) return;
  if (!blocked(player.p.x, player.p.z, player.r)) landing.copy(player.p);
  lift += vertical * dt - 10 * dt * dt;
  vertical -= 20 * dt;
  if (lift <= 0 || (vertical < 0 && blocked(player.p.x, player.p.z, player.r, lift))) {
    if (blocked(player.p.x, player.p.z, player.r)) player.p.copy(landing);
    lift = vertical = 0;
    SND.play("step", 1.4);
    FX.dirtUp(player.p, .35);
  }
}
function solidMove(a, x, z) { if((a===player&&climb)||a.labBoss)return; const r = min(a.r, 0.34); if (blocked(a.p.x, a.p.z, r, a === player ? lift : 0)) { /* pushed into something: step to the nearest free spot */ for (let q = 0.1; q < 2; q += 0.1) { let hit = false; for (let k = 0; k < 8 && !hit; k++) { const X = a.p.x + cos(k * 0.785) * q, Z = a.p.z + sin(k * 0.785) * q; if (!blocked(X, Z, r, a === player ? lift : 0)) { a.p.x += (X - a.p.x) * 0.5; a.p.z += (Z - a.p.z) * 0.5; hit = true; } } if (hit) break; } } if (!blocked(a.p.x + x, a.p.z, r, a === player ? lift : 0)) a.p.x += x; else if (abs(z) < abs(x) * 0.35 && !blocked(a.p.x, a.p.z + abs(x) * 0.7 * (a.slide ||= random() < 0.5 ? -1 : 1), r, a === player ? lift : 0)) a.p.z += abs(x) * 0.7 * a.slide; if (!blocked(a.p.x, a.p.z + z, r, a === player ? lift : 0)) a.p.z += z; else if (abs(x) < abs(z) * 0.35 && !blocked(a.p.x + abs(z) * 0.7 * (a.slide ||= random() < 0.5 ? -1 : 1), a.p.z, r, a === player ? lift : 0)) a.p.x += abs(z) * 0.7 * a.slide; }
/* the way to the player: distances spread out from him (and his teammates) over a grid, everybody walks downhill */
let GC, GX, GZ, wallG, flow, fq, flowT, gridFor;
function resetGrid(cell) {
  GC = cell; GX = Math.ceil(EDGE.x*2/GC)+2; GZ = Math.ceil((EDGE.z1-EDGE.z0)/GC)+2;
  wallG = new Uint8Array(GX*GZ); flow = new Int16Array(GX*GZ); fq = new Int32Array(GX*GZ);
  flowT = 0; gridFor = -1;
}
resetGrid(.6);
const cx = (x) => clampf(Math.round((x + EDGE.x) / GC), 0, GX - 1), cz = (z) => clampf(Math.round((z - EDGE.z0) / GC), 0, GZ - 1), wx = (i) => i * GC - EDGE.x, wz = (j) => j * GC + EDGE.z0;
function spread(dt) { if ((flowT -= dt) > 0) return; flowT = 0.35; if (gridFor !== walls.length) { gridFor = walls.length; for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) wallG[j * GX + i] = blocked(wx(i), wz(j), 0.36) ? 1 : 0; } flow.fill(-1); let h = 0, t = 0; for (const { p } of standing()) { let i0=cx(p.x),j0=cz(p.z);
  if(estate?.lab&&wallG[j0*GX+i0]){
    let best=Infinity;
    for(let k=0;k<wallG.length;k++)if(!wallG[k]){
      const d=(wx(k%GX)-p.x)**2+(wz(Math.floor(k/GX))-p.z)**2;
      if(d<best){best=d;i0=k%GX;j0=Math.floor(k/GX)}
    }
  } for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = (j0 + j) * GX + i0 + i; if (i0 + i >= 0 && i0 + i < GX && j0 + j >= 0 && j0 + j < GZ && flow[k] < 0) { flow[k] = 0; fq[t++] = k; } } } while (h < t) { const k = fq[h++], i = k % GX, j = (k / GX) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, z = j + b, n = z * GX + x; if (x < 0 || z < 0 || x >= GX || z >= GZ || flow[n] >= 0 || wallG[n]) continue; flow[n] = flow[k] + 1; fq[t++] = n; } } }
const offA = V(), offB = V();
function way(a, b) { const x = b.p.x - a.p.x, z = b.p.z - a.p.z, l = hypot(x, z) || 1, w = 0.3; let ok = true; for (const s of [-w, w]) { offA.set(a.p.x - (z / l) * s, 0, a.p.z + (x / l) * s); offB.set(b.p.x - (z / l) * s, 0, b.p.z + (x / l) * s); if (!clear(offA, offB, 0.5)) { ok = false; break; } } if (ok) return b.p;
  let i = cx(a.p.x), j = cz(a.p.z), best = flow[j * GX + i]; if (best < 0) best = 1e4; a.way ||= V(); for (let n = 0; n < 3; n++) { let bi = i, bj = j; for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) { const X = i + u, Z = j + v; if (X < 0 || Z < 0 || X >= GX || Z >= GZ) continue; const f = flow[Z * GX + X]; if (f < 0 || (u && v && (wallG[j * GX + X] || wallG[Z * GX + i]))) continue; if (f < best) { best = f; bi = X; bj = Z; } } if (bi === i && bj === j) break; i = bi; j = bj; } return best < 1e4 ? a.way.set(wx(i), 0, wz(j)) : b.p; }
function goTo(a, t, v, dt, face = true) { const d = atan2(a.p.x - t.x, a.p.z - t.z); if (face) a.yaw += wrap(d - a.yaw) * min(1, dt * (a.big ? 3 : 6)); a.want = v; const ang = face ? a.yaw : d; solidMove(a, -sin(ang) * a.sp * dt, -cos(ang) * a.sp * dt); const r = wrap(d - a.yaw); a.mx = face ? 0 : sin(r); a.mz = face ? 1 : cos(r); }
function spawn(role) { const pts = [], near = standing(); for (let i = 0; i < 60; i++) { const x = r2(-13, 13), z = r2(-19, 19), d = min(...near.map((q) => hypot(x - q.p.x, z - q.p.z))); if (!blocked(x, z, ROLE[role].r + 0.2) && d > 8 && d < 22 && (abs(x) < 6.5 || i > 40)) pts.push([x, z, d]); } const [x, z] = pts[0] || [0, player.p.z > 0 ? -12 : 14]; const a = actor(role, x, z, BOSS[role] ? 420 + wave * 85 : role === "runner" ? 34 + wave * 3 : 54 + wave * 5); const t = prey(a).p; a.yaw = atan2(x - t.x, z - t.z); a.rise = rules.rise; return arrive(a); }
function arrive(a) { const { x, z } = a.p, role = a.role; foes.push(a); const pan = panOf(a.p); FX.dirtUp(a.p, 1.4); FX.mark(x, z, 1.1, 1); if (a.big) { boss = a; notify(BOSS[role], 3); SND.play("roar", 1.1, pan); shake = 0.4; } else if (random() < 0.5) SND.play("groan", 0.8, pan); return a; }
const panOf = (p) => clampf(((p.x - player.p.x) * cos(yaw) - (p.z - player.p.z) * sin(yaw)) / 9, -0.9, 0.9), volOf = (p) => clampf(1.15 - player.p.distanceTo(p) / 24, 0.08, 1);
const supplyKeys = { KeyZ: "powder", KeyX: "plate", KeyB: "tonic" };
const supplyNames = { powder: "Powder", plate: "Plate", tonic: "Tonic" };
let supply = null;
const waveBoss = n => n % 2 ? null : ["warden", "oracle", "titan"][(n / 2 - 1) % 3];

function selectSupply(id) {
  if (!running || over || mode !== "outbreak" || intermission <= 0) return;
  supply = id;
  for (const option of Object.values(supplyKeys)) {
    $(option).setAttribute("aria-pressed", String(option === id));
  }
}
for (const id of Object.values(supplyKeys)) $(id).onclick = () => selectSupply(id);

function resupply() {
  P.best = max(P.best, wave);
  run("waveClear", wave);
  gain(wave * 15, "Wave " + wave + " cleared.");
  if (player.down) getUp();
  player.hp = min(player.max, player.hp + rules.heal);
  clip = {};
  if (!gun.charge && !gun.beam) ammo = capOf();
  reload = 0;
  slowmo = max(slowmo, 0.7);
  intermission = 6;
  offer();
}
function offer() {
  const incoming = waveBoss(wave + 1);
  setT("forecast", "Wave " + (wave + 1) + " · " + (BOSS[incoming] || "Undead patrol"));
  $("supplies").hidden = false;
  selectSupply("powder");
}

function beginWave() {
  $("supplies").hidden = true;
  wave++;
  next = 0.4;
  queue = guest() ? [] : Array.from({ length: Math.round(min(4 + wave * 2 + rules.count, 26 + rules.count) * crowdK()) }, () => (wave > 1 || difficulty === 2) && random() < rules.runners ? "runner" : "dead");
  const incoming = waveBoss(wave);
  if (incoming && !guest()) queue.unshift(incoming);
  notify("Wave " + wave, 2.2);
  run("waveStart", wave);
  SND.play("roar", 0.4);
}
function waves(dt) {
  if (mode === "range") { if (foes.length < 5 && (next -= dt) <= 0) { spawn(random() < 0.2 ? "runner" : "dead"); next = 1.1; } return; }
  if (queue.length) { next -= dt; if (next <= 0 && foes.length < min(14, (GFX.level ? 11 : 8) + mates.length * 2)) { spawn(queue.shift()); next = rules.delay * (0.45 + random() * max(0.7, 2 - wave * 0.12)); } }
  else if (!foes.length && !hazards.length && !over && (player.hp > 0 || player.down)) {
    // Let the last boss attack resolve before offering supplies.
    if (!intermission) resupply();
    intermission = max(0, intermission - dt);
    setT("countdown", Math.ceil(intermission) + "s");
    if (!intermission) beginWave();
  }
}
const RG = new T.RingGeometry(0.955, 1, 72).rotateX(-PI / 2), DG = new T.CircleGeometry(1, 60).rotateX(-PI / 2);
const ringPool = [];
function releaseRing(g) {
  scene.remove(g);
  if (ringPool.length < 12 && g.children[0]?.geometry === RG) ringPool.push(g);
  else for (const mesh of g.children) mesh.material.dispose();
}
function warn(pos, radius, delay, blue, type = "strike") {
  sys.net?.warned?.(pos, radius, delay, blue, type);
  const g = ringPool.pop() || new T.Group();
  if (!g.children.length) for (const geo of [RG,DG]) {
    const mesh = new T.Mesh(geo,new T.MeshBasicMaterial({ transparent:true, blending:T.AdditiveBlending, depthWrite:false, fog:false }));
    mesh.renderOrder = 4;
    g.add(mesh);
  }
  const [ring,disc] = g.children;
  ring.material.color.setRGB(...(blue ? [.4,2.4,3.4] : [4,.85,.18]));
  disc.material.color.copy(ring.material.color).multiplyScalar(.14);
  ring.material.opacity = disc.material.opacity = 1;
  disc.visible = type !== "wave";
  disc.scale.setScalar(.01);
  ring.scale.setScalar(disc.visible ? radius : .1);
  g.position.set(pos.x,W.floorAt(pos.x,pos.z)+.075,pos.z);
  scene.add(g);
  hazards.push({g,radius,t:delay,delay,blue,type});
  SND.play("warn",blue ? .8 : .65,panOf(pos));
}
const technique = bossMoves({ V, blocked, clear, warn, bite, FX, SND, notify, goTo, wrap });
function enrage(a) {
  a.enraged = true;
  a.special = Math.min(a.special ?? 1, .6);
  a.body.u.uGlow.value = 2;
  // Campaign has no wave queue. Spawn after crowd movement so new actors
  // don't start attacking during the frame in which they are created.
  if (mode === "story") pendingRunners += rules.adds;
  else if (mode === "outbreak") queue.unshift(...Array(rules.adds).fill("runner"));
  notify("It calls for more", 2);
  SND.play("roar", 1);
}
let pendingRunners = 0;
function enemyShoot(a, tgt, dmg) { const m = muzzle(a.gun), aim = tgt.p.clone().setY(W.floorAt(tgt.p.x,tgt.p.z)+1.2), miss = tgt === player && (dodge > 0 || random() < rules.miss * (0.10 + player.sp * 0.075 + (sneak ? 0.15 : 0) + max(0, a.p.distanceTo(tgt.p) - 12) * 0.03)); if (miss) aim.add(V(r2(-1, 1), r2(-0.3, 0.9), r2(-1, 1))); const d = aim.clone().sub(m).normalize(), w = rayWorld(m, d, 60), l = m.distanceTo(aim), end = m.clone().addScaledVector(d, miss || w < l - 0.4 ? w : l); FX.flash(m, d); FX.smoke(m, d, a.gid === "colt" ? 0.5 : 1.2); FX.beam(m, end, 0.022, [1.6, 1.2, 0.7], 0.08); flash.color.setRGB(1, 0.58, 0.25); flash.position.copy(m); flash.intensity = 44; a.rec = 0.06; SND.play(a.gid === "colt" ? "pistol" : "musket", volOf(a.p) * 0.8, panOf(a.p)); if (w < l - 0.4 || miss) { impact(end, d); return; } if (tgt === player || tgt.mate) bite(tgt, dmg, a.p); else damage(tgt, dmg, { by: "ally", at: aim, i: 2, dir: V(d.x, 0, d.z) }); }
function soldier(a, d, dt) {
  const q0 = a.tgt, see = d < 26 && sys.stealth.canSee(a,q0); a.aimY = clampf(wrap(atan2(a.p.x - q0.p.x, a.p.z - q0.p.z) - a.yaw), -0.5, 0.5) ; a.aimP = clampf(atan2(-0.1, max(d, 1)), -0.3, 0.3);
  if (!a.alert) { a.want = 0; a.ready = false; a.lookY = sin(time * 0.5 + a.seed) * 0.5; return; }
  a.lookY = 0; if (a.wind > 0) { a.want = 0; a.ready = true; a.yaw += wrap(atan2(a.p.x - q0.p.x, a.p.z - q0.p.z) - a.yaw) * min(1, dt * 7); a.wind -= dt; if (a.wind <= 0) { if (a.melee) { a.melee = false; if (d < 2.2 && sys.stealth.canSee(a,q0)) bite(q0, a.R.boss ? 30 : 20, a.p); a.cd = 1.0; } else if (see) { enemyShoot(a, q0, a.R.boss ? 15 : 22); a.burst = (a.burst || 0) - 1; if (a.R.boss && a.burst > 0) { a.wind = a.windMax = 0.38; } else { a.cd = (a.R.boss ? 2.0 : 3.6) * rules.reload; a.rl = a.cd; } } else a.cd = 0.5; } return; }
  a.reloadT = a.cd > 0 && a.rl ? 1 - a.cd / a.rl : 0; if (a.cd <= 0) a.rl = 0;
  if (d < 1.9 && a.cd < 1.2) { a.melee = true; a.wind = a.windMax = 0.55 * rules.wind; return; }
  const keep = a.R.boss ? 7 : 10; if (!see || d > keep + 3 + rules.range) { a.ready = see; goTo(a, way(a, q0), a.R.speed * rules.speed, dt); } else { a.ready = a.cd < 1; const s = (a.strafe ||= random() < 0.5 ? 1 : -1), t = atan2(a.p.x - q0.p.x, a.p.z - q0.p.z); a.yaw += wrap(t - a.yaw) * min(1, dt * 6); if (random() < dt * 0.4) a.strafe *= -1; const q = V(a.p.x + cos(t) * s * 2 + sin(t) * (d < keep - 3 ? 2 : 0), 0, a.p.z - sin(t) * s * 2 + cos(t) * (d < keep - 3 ? 2 : 0)); goTo(a, q, a.cd > 0 ? 1.35 : 0.5, dt, false); if (a.cd <= 0) { a.wind = a.windMax = (a.R.boss ? 0.75 : 1.15) * rules.wind; a.burst = rules.burst; } }
}
function walker(a, d, dt) {
  const q0 = a.tgt, reach = a.big ? 1.7 + a.r : 1.45; if (a.big) { if (!a.enraged && a.hp <= a.max * .5) enrage(a); if (technique(a,d,dt,rules)) return; }
  if (a.wind > 0) { a.want = 0; a.wind -= dt; a.yaw += wrap(atan2(a.p.x - q0.p.x, a.p.z - q0.p.z) - a.yaw) * min(1, dt * 3); if (a.wind <= 0) { if ((!estate?.lab||lift<1.5) && d < reach + 0.55 && clear(a.p, q0.p, 0.9)) bite(q0, a.big ? 40 : a.role === "runner" ? 23 : 28, a.p); a.cd = 0.95; a.struck = true; SND.play("swing", 0.5 * volOf(a.p), panOf(a.p)); } return; }
  if (d > reach) goTo(a, way(a, q0), rules.speed * (a.big ? (a.role === "titan" ? 1.9 : 2.3) : a.role === "runner" ? 4.35 : min(2.9, 1.25 + wave * 0.12) * (0.85 + a.seed * 0.035)), dt); else { a.want = 0; a.yaw += wrap(atan2(a.p.x - q0.p.x, a.p.z - q0.p.z) - a.yaw) * min(1, dt * 5); if (a.cd < 0) { a.struck = false; a.wind = a.windMax = (a.big ? 0.85 : 0.60) * rules.wind; } }
  if (random() < dt * 0.09) SND.play("groan", 0.75 * volOf(a.p), panOf(a.p));
}
/* nobody stands inside anybody. The big ones push, the others give way; a teammate is pushed on his own screen */
function apart(a, q, d = a.p.distanceTo(q.p)) { const x = a.p.x - q.p.x, z = a.p.z - q.p.z, m = a.r + 0.36; if (d < m && d > 0.01 && a.rise < 0.4 && !(a.lift > .25) && a.move?.type !== "charge") { const w = (m - d) / d; if (a.big) { if (q === player) solidMove(player, -x * w, -z * w); } else if (a.nid === undefined) { a.p.x += x * w; a.p.z += z * w; } } }
function crowd(dt) {
  if (guest()) return sys.net.puppets?.(dt);
  for (const a of foes) { const t = a.tgt = prey(a), d = a.p.distanceTo(t.p); a.cd -= dt; a.stun -= dt;
    if(a.posture>0 && time-a.lastPressure>2.5)a.posture=max(0,a.posture-dt*.18);
    const searching = sys.stealth.watch(a,t,d,dt);
    if (a.labBoss || searching || a.rise > 0 || a.stun > 0) a.want = 0; else if (a.z) walker(a, d, dt); else soldier(a, d, dt); a.sp = damp(a.sp, a.want || 0, 7, dt); const f = exp(-dt * 7); if (abs(a.vx) + abs(a.vz) > 0.02) { solidMove(a, a.vx * dt, a.vz * dt); a.vx *= f; a.vz *= f; }
    for (const b of foes) if (a.id < b.id && !(a.lift > .25 || b.lift > .25)) { const x = a.p.x - b.p.x, z = a.p.z - b.p.z, m = (a.r + b.r) * 1.15, r2 = x*x + z*z; if (r2 < m*m) { const q = Math.sqrt(r2) || .01; const w = ((m - q) / q) * 0.5, u = a.big ? 0.1 : b.big ? 1.9 : 1; if (!blocked(a.p.x + x * w * u, a.p.z + z * w * u, 0.2)) { a.p.x += x * w * u; a.p.z += z * w * u; } if (!blocked(b.p.x - x * w * (2 - u), b.p.z - z * w * (2 - u), 0.2)) { b.p.x -= x * w * (2 - u); b.p.z -= z * w * (2 - u); } } }
    if (!player.down && (!estate?.lab||lift<.4)) apart(a, player, t === player && !a.big ? d : undefined); for (const q of mates) if (stands(q)) apart(a, q);
    if(!a.labBoss||over||player.hp<=0)show(a, dt); }
  allies.forEach((a, i) => { a.cd -= dt; if (!free || estate?.stage==="council" || (river && (river.stage==="friends" || river.stage==="major" || (i===0 && river.stage!=="rescue")))) { a.want = 0; a.yaw = atan2(a.p.x - player.p.x, a.p.z - player.p.z); a.sp = 0; show(a, dt); return; } const b = nearest(a), d = b ? a.p.distanceTo(b.p) : 99; const wing = (river || estate) && i>1 ? (i%2 ? -1:1)*(i+1) : (i ? 1.9 : -1.9); const home = V(player.p.x + sin(yaw) * 2.2 + cos(yaw) * wing, 0, player.p.z + cos(yaw) * 2.2 - sin(yaw) * wing); a.reloadT = a.cd > 0.5 ? 1 - a.cd / 3 : 0;
    if (b && d < 24 && clear(a.p, b.p, 1.3)) { a.want = 0; a.yaw += wrap(atan2(a.p.x - b.p.x, a.p.z - b.p.z) - a.yaw) * min(1, dt * 7); a.ready = a.cd < 0.7; if (a.cd <= 0) { enemyShoot(a, b, 24); a.cd = 2.8 + random(); } } else { a.ready = false; if (a.p.distanceTo(home) > 1.6) goTo(a, clear(a.p, home, 0.6) && !blocked(home.x, home.z, 0.3) ? home : way(a, player), a.p.distanceTo(home) > 5 ? 4.6 : 2.2, dt); else a.want = 0; } a.sp = damp(a.sp, a.want || 0, 7, dt); show(a, dt); });
}
function corpses(dt) {
  const cap = GFX.level ? 11 : 7; for (let i = dead.length - 1; i >= 0; i--) { const a = dead[i]; a.deadT += dt; a.fall.step(dt); a.body.stepPiece(dt, blocked); if (a.fall.done && !a.pooled) { a.pooled = true; if (FX.S.blood && !a.burn) FX.mark(a.fall.p[1].x, a.fall.p[1].z, r2(1.0, 1.5) * a.size, 0, 5); } if (!a.thud && a.fall.p[0].y < 0.3 * a.size) { a.thud = 1; SND.play("thud", volOf(a.p) * (a.big ? 1.5 : 0.7), panOf(a.p)); if (a.big) shake = 0.4; }
    if (a.drop) { const g = a.gun, q = a.drop; q.v.y -= 9.8 * dt; g.position.addScaledVector(q.v, dt); g.rotateX(q.w.x * dt); g.rotateY(q.w.y * dt); g.rotateZ(q.w.z * dt); if (g.position.y < 0.05) { g.position.y = 0.05; a.drop = null; g.rotation.set(0, random() * 6.28, PI / 2, "YXZ"); } g.updateMatrixWorld(true); }
    if (!a.burn && a.z && (a.deadT > 9 || dead.length - i > cap)) a.burn = 0.0001; if (a.burn) { a.burn += dt * (a.deadT < 3 ? 0.62 : 0.4); a.body.u.uBurn.value = a.burn; if (random() < 0.8 && a.burn < 0.8) { const q = a.fall.p[(random() * 16) | 0], c = a.body.u.uBurnC.value; FX.ash(V(q.x, q.y + 0.2, q.z), 0.4, [c.r * 2, c.g * 2, c.b * 2]); } if (a.burn > 1) { gone(a); dead.splice(i, 1); continue; } }
    if (!a.z && dead.length > 14) { gone(a); dead.splice(i, 1); continue; } see(a.body, a.fall.p[0]); }
}
function danger(dt) {
  for (let i=hazards.length-1; i>=0; i--) {
    const h=hazards[i], [ring,disc]=h.g.children, p=h.g.position;
    h.t -= dt;
    const u = min(1,1-h.t/h.delay), distance = hypot(p.x-player.p.x,p.z-player.p.z);
    if (h.type === "wave") {
      const front = u*h.radius;
      ring.scale.setScalar(front);
      if (!h.hit && abs(distance-front)<.55) {
        h.hit = true;
        if (lift<.28 && clear(p,player.p,.45)) hurt(22,p);
      }
    } else if (h.t>0) {
      disc.scale.setScalar(h.radius*u);
      ring.material.opacity = .72+.28*cos(u*u*22);
    } else if (!h.hit) {
      h.hit = true;
      if (distance<h.radius) hurt(h.blue ? 24 : 36,p);
      SND.play("slam",volOf(p),panOf(p));
      shake=max(shake,.48*volOf(p));
      FX.mark(p.x,p.z,h.radius*1.3,1);
      FX.eruption(p,h.radius,h.blue,GFX.level);
      flash.color.setRGB(...(h.blue ? [.4,.9,1] : [1,.5,.2]));
      flash.position.set(p.x,1,p.z);
      flash.intensity=90;
    }
    if (h.t<=0) {
      ring.material.opacity=disc.material.opacity=max(0,1+h.t*3);
      if (h.t<-.34) { releaseRing(h.g); hazards.splice(i,1); }
    }
  }
}

/* ---------- one step ---------- */
function tick(dt) {
  if (ghost()) { keys = {}; joyX = joyY = 0; firing = stickSprint = false; } /* paused in co-op: he stands there, the others play on */
  if (player.down) { lying(dt); world(dt); return; }
  time += dt; const x = joyX + (keys.KeyD || 0) - (keys.KeyA || 0), z = joyY + (keys.KeyS || 0) - (keys.KeyW || 0), n = min(1, hypot(x, z)), moving = n > 0.12; for (const k of [0]) void k; dodge -= dt; inv -= dt; cool -= dt; notice -= dt; lastShot += dt; clipEmptyT -= dt; hitT = max(0, hitT - dt); hurtT = max(0, hurtT - dt * 1.6);
  // Simulation time respects pauses, weapon changes and slow motion.
  if (!ammo && !gun.charge && !gun.beam && lastShot>=.26 && !reload && dodge<=0 && !(player.slash>0)) loadGun();
  if (lastShot>=.08 && lastShot-dt<.08 && (gun.id==="spencer" || gun.id==="henry")) {
    SND.play("lever",.78);
    const p=gunMesh.localToWorld(V(.033,.05,.04));
    FX.puff({x:p.x,y:p.y,z:p.z,vx:cos(yaw)*1.8,vy:1.5,vz:-sin(yaw)*1.8,
      g:9.8,drag:.32,s:.026,kind:1,c:[1.4,.81,.26],spin:12,stretch:1.8,life:.74});
  }
  if (reload) { reload = max(0, reload - dt); const u = 1 - reload / player.reloadMax; player.reloadT = u; const c = Math.floor(u * (gun.id === "shotgun" ? 2 : gun.side ? 6 : gun.id==="springfield" ? 3 : 4)); if (c > player.clicks) { player.clicks = c; SND.play(gun.id === "springfield" && c===2 ? "ram" : "click", 0.9); } if (!reload) { player.reloadT = 0; if (gun.beam) heat = 0; else { ammo = capOf(); clip[gun.id] = ammo; } SND.play("click", 1.2); } } else player.reloadT = 0;
  airborne(dt);
  if (energy >= 25) tired = false;
  sprint = !!(moving && (stickSprint || keys.ShiftLeft || keys.ShiftRight) && !tired &&
    !sneak && !aiming && !firing && !keys.fire && !keys.KeyF && dodge <= 0 && !(player.slash > 0));
  if (sprint) {
    energy = max(0, energy - 17 * dt);
    if (!energy) tired = true;
  }
  heat = max(0, heat - dt * (rayLive ? 0 : 24)); if (gun.beam) ammo = Math.ceil(100 - heat); if (!sprint && !vertical && !climb && !(player.slash > 0.1) && dodge < 0) energy = min(100, energy + dt * (supply === "tonic" ? 58 : 29) * filt("regen", 1));
  const wantFire = !sys.fieldkit.guarding && (firing || keys.KeyF || keys.fire), act = aiming || wantFire || lastShot < 1.4; let ang = yaw + atan2(-x, -z), sp = 0;
  if (river?.riding) { river.drive(dt,moving,ang,n); player.sp=0; } else if (dodge > 0) { sp = filt("rollSpeed",8.6); solidMove(player, dx * dt * sp, dz * dt * sp); } else if (moving && !(player.slash > 0.12)) { sp = n * (sprint ? 6.1 : sneak ? (has(1) ? 3.0 : 1.9) * (sys.stealth.rank() ? 1.1 : 1) : aiming ? 2.0 : act ? 3.1 : 4.2) * filt("speed", 1); }
  player.sp = damp(player.sp, sp, 12, dt); if (dodge <= 0 && player.sp > 0.05) { if (moving) player.dir = ang; solidMove(player, -sin(player.dir || 0) * player.sp * dt, -cos(player.dir || 0) * player.sp * dt); }
  const f = exp(-dt * 9); if (abs(player.vx) + abs(player.vz) > 0.03) { solidMove(player, player.vx * dt, player.vz * dt); player.vx *= f; player.vz *= f; }
  sys.stealth.move(dt,sneak && !vertical && !climb && dodge <= 0 && !player.slash,aiming || wantFire || lastShot < .4,moving);
  const face = river?.riding && !act ? river.riding.body.rotation.y : player.slash > 0 ? player.yaw : !moving && sys.stealth.facing !== null ? sys.stealth.facing : act || !moving ? yaw : ang; player.yaw += wrap(face - player.yaw) * min(1, dt * (act ? 20 : 11)); const rel = wrap((dodge > 0 ? atan2(-dx, -dz) : player.dir || 0) - player.yaw); player.mx = sin(rel); player.mz = cos(rel); player.ready = act && !player.slash; player.sneak = sneak; player.aimY = clampf(wrap(yaw - player.yaw), -0.9, 0.9); player.aimP = pitch + 0.02; player.lookY = clampf(wrap(yaw - player.yaw), -1, 1) * 0.6; player.look = -pitch * 0.4;
  if (player.phase % 0.5 < 0.06 && player.sp > 1.5 && time - (player.stepT || 0) > 0.2) { player.stepT = time; SND.play("step", sneak ? (sys.stealth.rank() ? .12 : .32) : 1.2); if (player.sp > 3.5) FX.puff({ x: player.p.x, y: 0.05, z: player.p.z, s: 0.15, gs: 0.6, a: 0.10, life: 0.8, vy: 0.2, c: DIRT }); }
  player.slash = max(0, player.slash || 0); if (player.slash > 0) { cutting(); } else player.thrown = false;
  /* the beam needs the pose first */
  show(player, dt); player.body.detail(GFX.level === 2 ? 0 : 2, camD > 0.55); const swing = player.slash > 0 && player.bladeD; bladeMesh.visible = !!swing; if (swing) { wield(player, bladeMesh); const L = bladeMesh.userData.len; FX.trail(bladeMesh.localToWorld(V(0, 0, L * 0.25)), bladeMesh.localToWorld(V(0, 0, L)), blade.wild ? [0.5, 1.5, 4.5] : [0.30, 0.29, 0.27]); if (blade.wild) { flash.color.setRGB(0.35, 0.65, 1); flash.position.copy(bladeMesh.localToWorld(V(0, 0, L * 0.6))); flash.intensity = 16; } } else FX.trail(null);
  scarf(dt); const live = gun.beam && wantFire && !reload && cool <= 0 && dodge <= 0 && !swing; if (wantFire && !gun.beam) shoot(); if (live && lastShot > 0.1 && !rayLive) player.up = max(player.up, 0.8); if (live) burnRay(dt); if (!!live !== !!rayLive) { rayLive = live; SND.rayOn(live); }
  if (gun.id === "judgment" || gun.beam) gunMesh.userData.u.uGlow.value = gun.beam ? 0.5 + (live ? 2.2 : 0) + heat * 0.012 : 0.15 + charge * 0.32 + (lastShot < 0.4 ? 2 : 0);
  world(dt);
}
/* everything around the player */
function world(dt) {
  foes = foes.filter((a) => a.hp > 0); if (!guest()) { spread(dt); if (outbreak()) waves(dt); } crowd(dt);
  run("tick", dt);
  while (pendingRunners > 0) { spawn("runner"); pendingRunners--; }
  corpses(dt); danger(dt); if (mode === "story" && !over && player.hp > 0 && (estate ? estate.tick(dt) : river ? river.tick(dt) : story.tick(dt, player, free, boss, foes, hazards))) {
    over = true;
    endDelay = 2.6;
  }
  if (player.hp <= 0 && !over && online()) { if (!player.down) goDown(); }
  else if(player.hp<=0 && !over && mode==="story" && respawns>0){
    respawns--;player.hp=player.max;energy=100;inv=4;climb=null;if(estate?.lab)player.p.set(0,0,17);lift=vertical=0;ctx.refill();player.body.u.uBlood.value=0;
    notify("Back on your feet · "+respawns+" respawns left",3);
  }
  else if (player.hp <= 0 && !over) { sys.loot.leaveScrap(); over = true; hurtT = 1; slowmo = 1.5; const b = player; b.fall = new Fall(b.body, V(-sin(b.yaw) * -1, 0.5, -cos(b.yaw) * -1), blocked); endDelay = 2.3; }
}
/* the blade in the right hand of whoever swings it */
function wield(a, m) { const h = a.body.at(12, -0.600, 1.008, 0.012, V()), d = a.bladeD.clone().applyAxisAngle(UPV, a.yaw + PI), u = a.bladeU.clone().applyAxisAngle(UPV, a.yaw + PI); gx.crossVectors(u, d).normalize(); gy.crossVectors(d, gx); gm.makeBasis(gx, gy, d); m.quaternion.setFromRotationMatrix(gm); m.position.copy(h); m.updateMatrixWorld(true); }
/* co-op: at no health he goes down. A teammate or the end of the wave brings him back, net.js counts */
function goDown() {
  if (lift && blocked(player.p.x, player.p.z, player.r)) player.p.copy(landing);
  lift = vertical = reload = player.reloadT = player.slash = 0; sprint = stickSprint = false; player.down = true; player.hp = 0; hurtT = 1; bladeMesh.visible = false; FX.trail(null);
  if (rayLive) { rayLive = null; SND.rayOn(false); }
  player.fall = new Fall(player.body, V(sin(player.yaw), 0.5, cos(player.yaw)), blocked);
}
function getUp(k = 0.4) { player.down = false; player.fall = null; player.hp = max(1, Math.round(player.max * k)); inv = 2; dodge = -1; cool = 0.4; SND.play("gain"); notify("Back on your feet", 2); }
function lying(dt) {
  time += dt; notice -= dt; hitT = max(0, hitT - dt); hurtT = max(0.35, hurtT - dt * 0.6); player.hp = 0; player.sp = 0;
  player.fall.step(dt); scarf(dt); FX.trail(null); see(player.body, player.p);
  if (gunMesh.position.y > 0.06) { gunMesh.position.y -= dt * 1.5; gunMesh.rotateX(dt * 2); }
}
function lose() { if (over) return; over = true; endDelay = 2.3; }
/* the red scarf: a strip of cloth hung from the collar */
const SN = 9, SGeo = new T.PlaneGeometry(0.2, 1, 3, SN - 1), SP = Array.from({ length: SN }, () => [V(), V()]), scarfM = new T.Mesh(SGeo, new T.MeshStandardMaterial({ color: 0x7a1410, roughness: 0.88, side: T.DoubleSide })); scarfM.castShadow = true; scarfM.frustumCulled = false; scene.add(scarfM); let scarfOn = false;
function scarf(dt) { const b = player.body, a = b.at(2, 0.075, 1.51, -0.105, V()), back = V(0, 0, -1).applyQuaternion(b.Q[2]), lx = V(1, 0, 0).applyQuaternion(b.Q[2]), h = min(dt, 0.033); if (!scarfOn) { SP.forEach(([p, o], i) => { p.copy(a).addScaledVector(UPV, -i * 0.07); o.copy(p); }); scarfOn = true; } const w = 1.1 + sin(time * 1.3) * 0.7 + sin(time * 3.7) * 0.5; SP.forEach(([p, o], i) => { if (!i) return; const v = p.clone().sub(o).multiplyScalar(0.955); o.copy(p); p.add(v); p.y -= 7 * h * h; p.x += (w * 0.9 + sin(time * 5 + i * 0.9) * 0.8) * h * h; p.z += (0.4 + cos(time * 4.1 + i) * 0.7) * h * h; }); // Guide the first folds over the blanket and keep loose cloth outside the pack.
  const c = b.at(1, 0, 1.1, 0.0, V());
  const folds = [a, b.at(2,.102,1.522,-.174,V()), b.at(2,.121,1.518,-.247,V()), b.at(2,.132,1.467,-.305,V())];
  const delta = V();
  for (let k = 0; k < 5; k++) { for (let i = 0; i < folds.length; i++) SP[i][0].copy(folds[i]);
    for (let i = folds.length; i < SN; i++) { const p = SP[i][0], q = SP[i - 1][0], d = p.clone().sub(q), l = d.length() || 1e-4; p.addScaledVector(d, (0.074 - l) / l); const e = p.clone().sub(c); e.y = 0; const m = e.length(); if (m < 0.175 && p.y > c.y - 0.6) p.addScaledVector(m > 0.02 ? e.divideScalar(m) : back, 0.175 - m);
      const depth = delta.subVectors(p,a).dot(back);
      if (depth < .198 && abs(delta.dot(lx)) < .22) p.addScaledVector(back, .198-depth);
    }
  }
  const A = SGeo.attributes.position; for (let i = 0; i < SN; i++) { const p = SP[i][0], u = i / (SN - 1), wd = 0.030 + 0.022 * Math.sin(u * 2.6); for (let j = 0; j < 4; j++) { const s = j / 3 - 0.5, r = sin(s * 9 + i * 0.8 + time * 2) * 0.012 * u; A.setXYZ(i * 4 + j, p.x + lx.x * s * wd * 2 + back.x * r, p.y + lx.y * s * wd * 2 + (i === SN - 1 ? (j % 2) * 0.03 : 0), p.z + lx.z * s * wd * 2 + back.z * r); } } A.needsUpdate = true; SGeo.computeVertexNormals(); }

/* ---------- camera ---------- */
const cp = V(), cr = V();
function camera(dt) {
  const tall = cam.aspect < 1; const D = river?.riding && !aiming ? 5.8 : aiming ? (tall ? 2.3 : 1.55) : tall ? 3.7 : 2.85, S = aiming ? 0.56 : tall ? 0.42 : 0.84; fov = damp(fov, (aiming ? (gun.side ? 44 : 36) : 56) + (tall ? 12 : 0) + (dodge > 0 ? 4 : 0), 12, dt); if (abs(cam.fov - fov) > 0.02) { cam.fov = fov; cam.updateProjectionMatrix(); } punch = damp(punch, 0, 9, dt); const pp = clampf(pitch + punch, -1, 0.8), d = F(yaw, pp, cp); cr.set(cos(yaw), 0, -sin(yaw)); camS = damp(camS, sys.stealth.peeking && sys.stealth.lean < -.06 ? -S : S, 10, dt); const o = V(player.p.x, 1.60 + W.floorAt(player.p.x,player.p.z) + (river?.riding ? .70 : 0) + lift * (estate?.lab?1:.8) - (player.crouch || 0) * 0.8, player.p.z); if (player.fall) o.lerp(player.fall.p[1], 0.5).setY(1.1);
  let s = abs(camS); if (camS < 0) cr.negate(); const rs = rayWorld(o, cr, s + 0.2); s = min(s, rs - 0.18); o.addScaledVector(cr, s); const back = d.clone().negate(), hit = rayWorld(o, back, D + 0.25); const w = max(0.25, min(D, hit - 0.22)); camD = w < camD ? w : damp(camD, w, 6, dt); o.addScaledVector(back, camD); if (o.y < 0.25) o.y = 0.25; shake = max(0, shake - dt * 1.5); const k = shake * shake * 0.16, t = time * 38; cam.position.copy(o).add(V(sin(t) * k, cos(t * 1.3) * k, sin(t * 0.7) * k)); cam.lookAt(V().copy(cam.position).add(d)); cam.rotateZ(sin(t * 0.9) * k * 0.5); cam.updateMatrixWorld(); fmx.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert()); fr.setFromProjectionMatrix(fmx);
}
function lights(dt) { const near = [...lamps.map((p) => [p, 7]), ...fires.map((p) => [p, 17])].sort((a, b) => a[0].distanceToSquared(player.p) - b[0].distanceToSquared(player.p)); const n = U.night.value; flick.forEach((l, i) => { const q = near[i]; if (!q) { l.intensity = 0; return; } l.position.copy(q[0]); if (q[1] > 9) l.position.y += 0.5; l.intensity = q[1] * (n ? 1.25 : 0.55) * (0.86 + 0.09 * sin(time * 11 + i * 5) + 0.07 * sin(time * 23 + i)) * ss(24, 15, q[0].distanceTo(player.p)); }); flash.intensity = max(0, flash.intensity * exp(-dt * 17)); for (const p of fires) if (random() < 0.7) { FX.puff({ x: p.x + r2(-0.16, 0.16), y: p.y + 0.1, z: p.z + r2(-0.16, 0.16), kind: 1, c: [5, 1.9, 0.4], s: r2(0.16, 0.34), vy: r2(0.7, 1.5), life: r2(0.25, 0.6), g: -0.5, drag: 0.5, stretch: 1.5 }); if (random() < 0.12) FX.puff({ x: p.x, y: p.y + 0.8, z: p.z, s: 0.3, gs: 0.9, vy: 0.9, a: 0.16, life: 3, drag: 0.2, c: [0.15, 0.14, 0.14] }); if (random() < 0.12) FX.sparks(p, V(0, 1.2, 0), 1, [8, 3, 0.6], 2); }
  if (random() < 0.25) { const a = random() * 6.28, r = r2(3, 13); FX.puff({ x: player.p.x + cos(a) * r, y: r2(0.4, 4), z: player.p.z + sin(a) * r, kind: 1, c: n ? [0.18, 0.26, 0.32] : [1.4, 0.8, 0.32], s: r2(0.008, 0.02), vx: r2(0.1, 0.6), vy: r2(-0.15, 0.1), vz: r2(-0.1, 0.3), drag: 0, life: r2(2, 5) }); } if (n && random() < 0.10) { const a = random() * 6.28, r = r2(5, 15); FX.puff({ x: player.p.x + cos(a) * r, y: r2(0.15, 0.6), z: player.p.z + sin(a) * r, s: r2(1.6, 3), gs: 0.2, a: 0.055, life: r2(4, 8), vx: 0.35, drag: 0, c: [0.16, 0.21, 0.25], stretch: 0.4 }); } }

/* ---------- on screen ---------- */
const setT = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; }, wid = (id, k) => { $(id).style.width = clampf(k, 0, 1) * 100 + "%"; };
let hudT = 0;
function hud(dt) {
  const r = $("ret"), sp = 1 + player.sp * 0.10 + (lastShot < 0.2 ? 0.5 : 0) + (gun.pellets ? 0.6 : 0) - (aiming ? 0.35 : 0); r.style.transform = "scale(" + sp.toFixed(2) + ")"; r.className = target ? "on" : ""; $("hitm").style.opacity = hitT * 7; $("arc").style.opacity = hurtT * 0.9; film.uniforms.hurt.value = max(hurtT * 0.85, player.hp < player.max * 0.3 ? 0.35 + sin(time * 5) * 0.12 : 0); $("notice").hidden = notice <= 0; $("bossbar").hidden = !boss || boss.hp <= 0; if (boss) { wid("life", boss.hp / boss.max); wid("posture",boss.posture||0); } wid("hp", player.hp / player.max); wid("st", energy / 100);
  if ((hudT -= dt) > 0) return; hudT = 0.09; setT("jump",ledge()?"Climb":"Jump"); run("hud"); look(); const lv = stats(); setT("label", (mode === "range" ? "Proving ground" : outbreak() ? (activeEstate ? "Red Bank" : activeYard ? "Freeman Yard" : "Bell’s Crossing") + " · Wave " + wave : estate?.lab ? "Blackglass Laboratory" : estate ? "Red Bank · Cedar Ferry" : river ? "New River · Jacksonville" : activeYard ? "Freeman Yard" : "Bell’s Crossing") + (inTrial() ? "" : " · " + levels[difficulty] + " · Lv " + lv.level+(mode==="story"?" · Respawns "+respawns:""))); wid("xp", (P.xp % 100) / 100); const goal = (estate || river || story).target || (free ? boss?.p : LOCK) || player.p;
  if (mode === "story") { const d = wrap(atan2(player.p.x - goal.x, player.p.z - goal.z) - yaw); setT("goal", over ? "" : ((estate || river || story).objective || (free ? "Defeat General Vale" : "Free Ruth and Eli")) + ", " + Math.ceil(player.p.distanceTo(goal)) + " m " + (cos(d) > 0.9 ? "↑" : cos(d) < -0.7 ? "↓" : d > 0 ? "←" : "→")); } else setT("goal", mode === "range" ? "Nothing here is saved" : intermission ? "Wave cleared · " + kills + " kills" : foes.length + queue.length + " left · " + kills + " kills" + (supply ? " · " + supplyNames[supply] : ""));
  const n = nearest(), near = n && player.p.distanceTo(n.p) < 3; setT("hit", mode === "story" && !free && player.p.distanceTo(LOCK) < 2.4 ? "Unlock" : near && backstab(n) ? "Ambush" : foes.some(parryable) ? "Parry" : near && time<n.openUntil ? "Riposte" : "Blade"); setT("tip", hazards.some(h => h.type === "wave" && h.t > 0) ? "Jump over the ring" : hazards.some((h) => h.t > 0 && hypot(h.g.position.x - player.p.x, h.g.position.z - player.p.z) < h.radius) ? "Get out of the circle" : foes.some((q) => q.wind > 0 && q.wind < 0.5 && (q.z ? q.p.distanceTo(player.p) < 3.2 : q.p.distanceTo(player.p) < 24)) ? "Dodge" : time < 6 ? (coarse ? "Push past the stick to sprint. Slide Fire to aim." : "Click to take the mouse") : "");
  if (boss) setT("bossname", (boss.title||BOSS[boss.role])+(time<boss.openUntil ? " · Staggered" : "")); const am = gun.beam ? (reload ? "cooling" : ammo + "%") : reload ? (gun.id==="springfield" ? (player.reloadT<.34?"Loading":player.reloadT<.73?"Ramming":"Capping") : "reloading") : ammo + " / " + capOf(); if ($("ammo").dataset.k !== gun.name + am) { $("ammo").dataset.k = gun.name + am; $("ammo").replaceChildren(gun.name, Object.assign(document.createElement("b"), { textContent: am })); }
  const ra = $("radar"), dots = [...foes.map((v) => [v.p, v.big || v.R.boss ? "big" : ""]), ...mates.map((v) => [v.p, v.down ? "mate down" : "mate"])];
  for (const pos of sys.loot.cache.markers) dots.push([pos,"cache"]);
  for (const gun of sys.ordnance.posts) dots.push([gun.p,"artillery"]);
  if (sys.survey.pin) dots.push([sys.survey.pin,"pin"]);
  if (sys.loot.grave) dots.push([sys.loot.grave,"grave"]);
  while (ra.children.length < dots.length) ra.append(document.createElement("u"));
  for (let i = 0; i < ra.children.length; i++) { const e = ra.children[i], v = dots[i]; e.hidden = !v; if (!v) continue; const x = v[0].x - player.p.x, z = v[0].z - player.p.z, s = min(1.7, 35 / max(0.1, hypot(x, z))); e.className = v[1]; e.style.left = 38 + s * (x * cos(yaw) - z * sin(yaw)) + "px"; e.style.top = 38 + s * (z * cos(yaw) + x * sin(yaw)) + "px"; }
}
function rank() { $("rank").textContent = "Level " + stats().level + ", " + P.xp + " XP, best wave " + P.best; }
for (const [id, label] of [["story", "Campaign"], ["outbreak", "Outbreak"]]) {
  const button = $(id + "Difficulty");
  const refresh = () => {
    const level = levels[selection(P, id)];
    button.textContent = level;
    button.setAttribute("aria-label", label + " difficulty, " + level + ". Press to change.");
  };
  button.hidden = false;
  refresh();
  button.onclick = () => {
    if (running || paused) return;
    P[id + "Difficulty"] = (selection(P, id) + 1) % levels.length;
    save();
    refresh();
  };
}
if (weatherModes.includes(P.weather)) setWeather(P.weather);
$("oWeather").hidden = false;
$("oWeather").onclick = () => {
  const index = (weatherModes.indexOf(getWeather()) + 1) % weatherModes.length;
  setWeather(weatherModes[index]);
  P.weather = getWeather();
  save();
  opts();
};
function opts() {
  $("oWeather").textContent = "Weather: " + getWeather();
  $("oAim").textContent = "Aim help: " + (P.assist ? "on" : "off"); $("oBlood").textContent = "Blood: " + (P.blood ? "on" : "off"); $("oSound").textContent = "Sound: " + (P.sound ? "on" : "off"); $("oGfx").textContent = "Graphics: " + ["light", "good", "full"][GFX.level]; FX.S.blood = P.blood; SND.mute(!P.sound); }
$("oAim").onclick = () => { P.assist = !P.assist; save(); opts(); }; $("oBlood").onclick = () => { P.blood = !P.blood; save(); opts(); }; $("oSound").onclick = () => { P.sound = !P.sound; save(); opts(); }; $("oGfx").onclick = () => { GFX.level = (GFX.level + 1) % 3; GFX.scale = 1; P.gfx = GFX.level; save(); resize(); opts(); };
function menu(t, m, pause) { silence(); sys.fieldkit?.guard(false); running = false; keys = {}; stickSprint = false; joyX = joyY = 0; firing = false; SND.rayOn(false); rayLive = null; $("hud").hidden = true; $("menu").style.display = "flex"; $("menu").classList.toggle("paused", !!pause); $("title").innerHTML = t; $("story").textContent = m; document.exitPointerLock?.(); rank(); opts(); $("laboratory").hidden=!!pause;$("redBank").hidden=!!pause; $("newRiver").hidden = !!pause; $("yardMap").hidden = !!pause; $("range").hidden = !!pause; $("coop").hidden = !!pause && !online(); }
let continuation=null;
const labels = () => { continuation=null; $("go").textContent = "Campaign"; $("last").textContent = "Outbreak"; $("range").textContent = "Try every weapon"; };
function finish(win, note) {
 const bonus=settlementPaid||mode==="range"?0:win?100:Math.min(60,kills*3);
 settlementPaid=true;if(bonus)gain(bonus,"After-action award");
 paused = false; run("end", !!win, mode); const m = mode; proving(false); menu(win ? (estate?.lab ? "Blackglass<span>silenced</span>" : estate ? "Red Bank<span>liberated</span>" : river ? "New River<span>held</span>" : "Crossing<span>freed</span>") : m === "range" ? "Catcher <span>Freeman</span>" : "Fallen", note || (m === "range" ? "The story and Outbreak keep what you earn. Look for gold marks on the radar." : m === "outbreak" ? "Wave " + wave + ", " + kills + " dead. Your weapons and XP carry over. Visit the armory before your next run." : estate?.lab ? (win ? "The vats go dark. Catcher leaves with the ledger naming every regiment supplied by Blackglass." : "Return to Blackglass Laboratory.") : estate ? (win ? "At the reclaimed landing Mara calls the families by name. This time it is a passenger list. The last boat waits for Catcher." : "Regroup with the Cedar Ferry delegation at Red Bank.") : river ? (win ? "Isaiah taps three times on Catcher’s cup. For the first time in years, Catcher can reach over and tap back." : "Rally with Ruth and Eli at New River to try the battle again.") : win ? ending : "Try sneaking up behind the sentry. Your guns are loud enough to bring the patrol.")); if(bonus)$("story").textContent+=" After-action award: +"+bonus+" XP."; labels();
 if(win&&m==="story"&&!estate?.lab){
   continuation=estate?"laboratory":river?"redbank":"newriver";
   $("go").textContent="Continue · "+(estate?"IV":river?"III":"II");
 }
}
function resume() { SND.start(); running = true; paused = false; $("menu").style.display = "none"; $("hud").hidden = false; last = performance.now(); }
function clearAll() { run("clear"); for (const a of [player, ...foes, ...allies, ...dead]) if (a) { if (a === player) a.gun = null; gone(a); } for (const h of hazards) releaseRing(h.g); foes = []; allies = []; dead = []; hazards = []; queue = []; boss = null; FX.wipe(); }
/* party, only from net.js: { level, seat, wave, resting } */
function start(m, party) {
  continuation=null;
  const lab=m==="laboratory", takeover=lab || m==="redbank", newRiver = m === "newriver";
  if(activeEstate){estate?.close();estate=null;activeEstate=false;estateMap.root.visible=false;W.riverLayout(null);}
  if (newRiver || takeover) m = "story";
  if (river) { river.close(); river=null; riverMap.root.visible=false; W.riverLayout(null); }
  if (!party) sys.net?.quit?.();
  climb=null;lift = vertical = 0; sprint = tired = stickSprint = false;
  slowmo = stop = 0; pendingRunners = 0; difficulty = party ? party.level : selection(P, m); rules = tuning(m, difficulty);
  respawns=m==="story"?3:0;settlementPaid=false;runNumber++; endDelay = 0; story.reset();
  supply = null; $("supplies").hidden = true;
  proving(m === "range"); clearAll(); mode = m; free = over = sneak = aiming = false; wave = kills = intermission = time = yaw = pitch = cool = reload = notice = hurtT = shake = punch = slowmo = stop = heat = combo = 0; dodge = -1; next = 0; energy = 100; inv = 1; charge = 5; clip = {}; lastShot = 9; $("hide").textContent = "Sneak"; $("aim").classList.remove("on"); scarfOn = false;
  activeYard = (m === "story" && !newRiver && !takeover) || (m === "outbreak" && !party && selectedOutbreak===0);
  activeEstate=takeover || (m==="outbreak" && !party && selectedOutbreak===2);
  W.setYard(activeYard);
  if (newRiver) {
    if (!riverMap) { riverMap=buildRiver(T,tex); scene.add(riverMap.root); }
    W.riverLayout(riverMap); riverMap.root.visible=true;
  }
  if(activeEstate){
    if(lab){if(!labMap){labMap=buildLaboratory(T);scene.add(labMap.root);}estateMap=labMap;}
    else {if(!redMap){redMap=W.buildEstate();scene.add(redMap.root);}estateMap=redMap;}
    W.riverLayout(estateMap);estateMap.root.visible=true;
  }
  resetGrid(newRiver ? 1 : .6);
  player = actor("scout", m === "story" ? PEN[0] : party ? [0, 1.3, -1.3, 2.6][party.seat] : 0, m === "story" ? PEN[1] : activeEstate ? 18 : activeYard ? 16 : 3); player.max = player.hp = maxHp(); const tint = [[1, 1, 1], [1.1, 1.05, 1], [0.8, 0.85, 1], [0.62, 0.6, 0.62]][P.coat]; player.body.mat.color.setRGB(...tint); player.body.u.uBlood.value = 0; equip(); if (m === "range") notify("Every weapon is unlocked here. Tap Swap to try them.", 4); timeOfDay(m === "story" ? "dusk" : "night"); setGate(m === "story" && !newRiver && !takeover);
  if (m === "outbreak") { if (party) wave = max(0, party.wave - 1); beginWave(); if (party?.resting) offer(); } if (m === "range") wave = 3; if(takeover){
    free=true;
    estate=lab ? laboratoryMission() : redBank({T,scene,V,player,actor,allies,foes:()=>foes,notify,warn,show,gone,gain,boss:a=>boss=a,
      unlock:k=>sys.fieldkit.unlock(k),walk(a,t,dt){a.sp=3.4;a.yaw=atan2(a.p.x-t.x,a.p.z-t.z);goTo(a,t,3.4,dt);}});
  }else if (newRiver) {
    free=true;
    allies=[actor("ruth",-5,43),actor("eli",-3,43)];
    river=riverMission({V,player,allies,FX,SND,actor,foes:()=>foes,show,blocked,gain,gone},riverMap);
  } else if (m === "story") { story.beginEscape(LOCK); foes = [actor("guard", .6, 5.5)]; allies = [actor("ruth", PEN[0] - 0.6, PEN[1]), actor("eli", PEN[0] + 0.6, PEN[1] - 0.3)]; for (const a of allies) { a.captive = true; scene.remove(a.gun); a.gun = null; } } W.outbreakMist(m==="outbreak"); run("start", m); resume();
}
function chapter(name){
  start(name);running=false;$("hud").hidden=true;
  opening({name,cam,draw,showCast(dt){
    U.time.value+=dt;lights(dt);followSun(player.p);
    const saved=time;time=U.time.value;
    for(const a of [player,...allies,...foes]){show(a,dt);a.body.detail(GFX.level===2?0:1,true)}
    time=saved;
  },resume(){keys={};firing=false;camera(.016);resume()}});
}
$("laboratory").onclick=()=>chapter("laboratory");
$("redBank").onclick=()=>chapter("redbank");
$("newRiver").onclick=()=>chapter("newriver");
$("riverAction").onclick=()=>{if(running && !over) river?.interact();};
$("yardMap").onclick = () => {
  selectedOutbreak=(selectedOutbreak+1)%outbreakMaps.length;
  $("yardMap").textContent = "Outbreak map · " + outbreakMaps[selectedOutbreak];
};
$("go").onclick = () => {
  if(paused)return resume();
  chapter(continuation||"story");
}; $("last").onclick = () => { if (paused) { if (guest()) sys.net.quit(); finish(false); } else start("outbreak"); }; $("range").onclick = () => start("range");
$("pause").onclick = () => { paused = true; menu("Paused", coarse ? "Tap radar to scout. Sneak near cover and Aim to peek. Tap Blade as a melee hit lands to parry, then strike again." : "WASD move · Click fire · Right click aim · C sneak · J blade or parry · Space dodge · Q swap · T grenade or cannon · M map", true); $("go").textContent = "Resume"; $("last").textContent = "End run"; };

/* ---------- armory: the weapon turns on the stand while you read ---------- */
const stand = new T.Scene(), sc = new T.PerspectiveCamera(30, 1, 0.05, 20); let onStand = null, kitOpen = false; { const k = new T.DirectionalLight(0xffe2bd, 9), b = new T.DirectionalLight(0x9cc6ff, 7); k.position.set(1.5, 2, 2); b.position.set(-2, 0.6, -1.5); stand.add(k, b); stand.background = new T.Color(0x0d1113); }
function showArm(id) { if (onStand) stand.remove(onStand); onStand = weapon(id); onStand.userData.u.uGlow.value = 1.3; stand.add(onStand); $("vname").textContent = [...guns, ...blades].find((g) => g.id === id).name; }
/* anything else on the stand. userData.mid is its middle, userData.size its longest side, userData.tick(dt) moves it */
function showObj(o, name = "") { if (onStand) stand.remove(onStand); onStand = o; if (o) stand.add(o); $("vname").textContent = name; }
let panel = "arms";
panels.push({ id: "arms", label: "Weapons", render() { armory(showArm); showArm(guns[P.gun].id); } });
function openPanel(id = panel) {
  panel = panels.some((q) => q.id === id) ? id : "arms";
  $("tabs").replaceChildren(...panels.map((q) => { const b = document.createElement("button"); b.textContent = q.label; b.setAttribute("aria-pressed", String(q.id === panel)); b.onclick = () => { openPanel(q.id); $("shelf").scrollTop = 0; }; return b; }));
  if (panel !== "arms") { $("level").textContent = $("progress").textContent = ""; $("list").replaceChildren(); showObj(null); }
  panels.find((q) => q.id === panel).render($("list"));
}
function openKit(id) { stand.environment = scene.environment; $("kit").hidden = false; $("shelf").scrollTop = 0; kitOpen = true; $("menu").style.visibility = "hidden"; openPanel(id); }
$("open").onclick = () => openKit("arms");
$("back").onclick = () => { $("kit").hidden = true; kitOpen = false; $("menu").style.visibility = ""; rank(); if (paused && player) { const keep = player.hp; if (gun.id !== guns[P.gun].id || blade.id !== blades[P.blade].id) { if (!gun.charge && !gun.beam) clip[gun.id] = ammo; equip(); } player.max = maxHp(); player.hp = min(keep, player.max); } };

/* ---------- hands on ---------- */
function action(k) { if (!running || over || player.down) return; if (k === "reload") loadGun(); if (k === "swap") swapGun(); if (k === "hit") strike(); if (k === "aim") { aiming = !aiming; $("aim").classList.toggle("on", aiming); } if (k === "hide") { sneak = !sneak; $("hide").textContent = sneak ? "Stand" : "Sneak"; } if (k === "jump" && !river?.riding) jump(); if (k === "roll" && !river?.riding && !climb && !vertical && energy >= (has(1) ? 12.5 : 25) && dodge <= 0) { energy -= has(1) ? 12.5 : 25; dodge = 0.39; player.dodgeT = 0.39; player.slash = 0; const m = hypot(joyX, joyY) > 0.12 || keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD, a = m ? yaw + atan2(-(joyX + (keys.KeyD || 0) - (keys.KeyA || 0)), -(joyY + (keys.KeyS || 0) - (keys.KeyW || 0))) : yaw + PI; dx = -sin(a); dz = -cos(a); SND.play("swing", 0.4); } }
const turn = (x, y, k) => { const s = (aiming ? 0.55 : 1) * (coarse && P.assist && target ? 0.62 : 1); yaw = wrap(yaw - x * k * s); pitch = clampf(pitch - y * k * 0.8 * s, -0.75, 0.62); };
for (const k of ["hit", "hide", "roll", "aim", "swap", "jump"]) $(k).onpointerdown = (e) => { e.preventDefault(); action(k); }; $("load2").onpointerdown = () => action("reload");
{ const f = $("fire"); let q = null; f.onpointerdown = (e) => { e.preventDefault(); f.setPointerCapture(e.pointerId); firing = true; q = [e.clientX, e.clientY]; }; f.onpointermove = (e) => { if (q) { turn(e.clientX - q[0], e.clientY - q[1], 0.0062); q = [e.clientX, e.clientY]; } }; f.onlostpointercapture = f.onpointerup = f.onpointercancel = () => { firing = false; q = null; }; }
onkeydown = (e) => { if (e.repeat) return;
  if(!$("opening").hidden){
    if(["Escape","Enter","Space"].includes(e.code)){e.preventDefault();if(!e.repeat)$(e.code==="Escape"?"openingSkip":"openingNext").click()}
    return
  }
  if(e.code==="KeyL" && running){sys.fieldkit.guard(true);return;}
  if (sys.loot.cache.dialOpen) return;
  if (e.code==="KeyH" && mode==="outbreak") return sys.loot.cache.use();
  if (e.code==="KeyH" && running && !over && river) return river.interact();
  if (e.code==="KeyT") return sys.ordnance.fire();
  if (e.code==="KeyM") return sys.survey.open();
  if (sys.survey.visible) return; keys[e.code] = 1; if (intermission && supplyKeys[e.code]) selectSupply(supplyKeys[e.code]); if (e.code === "Escape") { if (kitOpen) $("back").click(); else if (running) $("pause").click(); else if (paused) resume(); return; } if (running && ["Space", "Tab"].includes(e.code)) e.preventDefault(); if (running && /^Digit[1-9]$/.test(e.code)) swapGun(+e.code[5] - 1); action({ KeyG: "jump", Space: "roll", KeyC: "hide", KeyJ: "hit", KeyV: "hit", KeyR: "reload", KeyQ: "swap", KeyE: "aim" }[e.code]); };
onkeyup = (e) => {keys[e.code]=0;if(e.code==="KeyL")sys.fieldkit.guard(false);};
const pad = $("pad"); const stick = (e) => { const r = pad.getBoundingClientRect(), x = e.clientX - r.left - 60, y = e.clientY - r.top - 60, l = max(42, hypot(x, y)); stickSprint = hypot(x,y) >= 66; joyX = x / l; joyY = y / l; $("nub").style.transform = "translate(" + 40 * joyX + "px," + 40 * joyY + "px)"; }; pad.onpointerdown = (e) => { e.preventDefault(); pad.setPointerCapture(e.pointerId); stick(e); }; pad.onpointermove = (e) => { if (pad.hasPointerCapture(e.pointerId)) stick(e); }; pad.onlostpointercapture = () => { stickSprint = false; joyX = joyY = 0; $("nub").style.transform = "none"; };
const cv = renderer.domElement; let lk = null; cv.onpointerdown = (e) => { if (!running) return; if (e.pointerType === "mouse") { if (document.pointerLockElement === cv) { if (e.button === 2) { if (!aiming) action("aim"); } else keys.fire = 1; return; } try { const r = cv.requestPointerLock?.(); r?.catch?.(() => {}); } catch {} if (e.button === 2) { if (!aiming) action("aim"); } } lk = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); };
cv.onpointermove = (e) => { if (document.pointerLockElement === cv) return; if (lk && cv.hasPointerCapture(e.pointerId)) { turn(e.clientX - lk[0], e.clientY - lk[1], 0.0062); lk = [e.clientX, e.clientY]; } }; cv.onlostpointercapture = () => (lk = null); addEventListener("mousemove", (e) => { if (document.pointerLockElement === cv && running) turn(e.movementX, e.movementY, 0.0022); }); addEventListener("mouseup", (e) => { keys.fire = 0; if (e.button === 2 && aiming && running) action("aim"); }); addEventListener("contextmenu", (e) => e.preventDefault()); addEventListener("wheel", (e) => { if (running) swapGun(); void e; }, { passive: true });
onblur = () => { keys = {}; if (running) $("pause").click(); }; document.addEventListener("visibilitychange", () => { if (document.hidden && running) $("pause").click(); }); addEventListener("resize", () => resize());

/* ---------- plug the systems in ---------- */
const ctx = {
  select:swapGun, look, T, V, $, scene, cam, FX, SND, U, W, P, save, stats, guns, blades, owns, find, reserve, inTrial, weapon, Body, BOSS, ROLE, sys, panels, run, filt, setT, wid,
  notify, gain, spawn, actor, gone, damage, hurt, warn, panOf, volOf, nearest, show, showObj, showArm, openPanel, openKit, maxHp, capOf, afterInRun, r2, damp, wrap, clampf,
  chartPause(on) {
    if (on && online()) { notify("Field chart available in solo play",2); return false; }
    if (on) {
      running=false; keys={}; firing=stickSprint=false; joyX=joyY=0;
      SND.rayOn(false); rayLive=null; document.exitPointerLock?.();
    } else resume();
    return true;
  },
  mates, wield, solidMove, scarf: scarfM.material, stands,
  /* for net.js: what a co-op run needs from the rules */
  co: { start, finish, resume, resupply, beginWave, offer, goDown, getUp, lose, fell, arrive, apart, muzzle, see, sync(o) { wave = o.wave ?? wave; if ("left" in o) queue = Array(o.left).fill("dead"); intermission = o.intermission ?? intermission; kills = o.kills ?? kills; setT("countdown", Math.ceil(intermission) + "s"); }, closeKit() { if (kitOpen) $("back").click(); }, get state() { return { pitch, lift, aiming, dodge, ray: !!rayLive }; } },
  heal(n) { if (!player.down) player.hp = min(player.max, player.hp + n); }, stamina(n) { energy = clampf(energy + n, 0, 100); },
  refill() { clip = {}; charge = 5; heat = 0; reload = 0; ammo = gun.beam ? 100 : gun.charge ? charge : capOf(); }, shakeBy(n) { shake = max(shake, n); }, slow(t) { slowmo = max(slowmo, t); },
  refit() { if (!player) return; const k = player.hp / player.max; player.max = maxHp(); player.hp = player.max * k; ammo = min(ammo, capOf()); },
  get player() { return player; }, get foes() { return foes; }, get allies() { return allies; }, get dead() { return dead; }, get queue() { return queue; }, get hazards() { return hazards; },
  get energy(){return energy;},get estateBattle(){return activeEstate;},get yardMap(){return activeYard;}, get riverBattle() { return !!river; }, get mode() { return mode; }, get wave() { return wave; }, get kills() { return kills; }, get intermission() { return intermission; }, get running() { return running; }, get over() { return over; }, get paused() { return paused; }, get time() { return time; }, get yaw() { return yaw; }, get gun() { return gun; }, get blade() { return blade; }, get boss() { return boss; }, get free() { return free; }, get sneak() { return sneak; }, get difficulty() { return difficulty; }, get rules() { return rules; }, get coarse() { return coarse; }, get night() { return U.night.value > 0.5; },
};
for (const [name, make] of [["exchange",fieldExchange], ["items", createItems], ["fieldkit",fieldKit], ["stealth", createStealth], ["loot", createLoot], ["ordnance",createOrdnance], ["survey", survey], ["relay",relay], ["deeds", createDeeds], ["net", createNet]]) { const m = make(ctx); if (m) { sys[name] = m; mods.push(m); if (m.panel) panels.push(...[m.panel].flat()); } }

/* ---------- run ---------- */
let last = performance.now(), auto = true, even = 16.7; /* even: frame time with the jitter taken out */
function step(dt) {
  if (online()) stop = slowmo = 0; /* one clock for everybody */
  // Count only active play time so a pause cannot swallow the results screen.
  if (endDelay > 0 && (endDelay -= dt) <= 0) {
    finish(player.hp > 0 && !online());
    return;
  }
  if (stop > 0) { stop -= dt; dt *= 0.06; } if (slowmo > 0) { slowmo -= dt; dt *= 0.38; } U.time.value += dt; if (over && player.fall) { time += dt; player.fall.step(dt); scarf(dt); if (gunMesh.position.y > 0.06) { gunMesh.position.y -= dt * 1.5; gunMesh.rotateX(dt * 2); } FX.trail(null); crowd(dt); corpses(dt); danger(dt); see(player.body, player.p); hurtT = max(0.6, hurtT - dt * 0.3); notice -= dt; } else tick(dt); run("always", dt); camera(dt); run("view", dt); lights(dt); FX.update(dt); grassU.uFoot.value.copy(player.p); if ((grassT -= dt) <= 0) { grassT = 0.25; W.tendGrass(cam.position, [12, 19, 34][GFX.level]); fewerLights(); } sky.position.copy(cam.position); followSun(player.p); hud(dt); }
function frame(now) { requestAnimationFrame(frame); if (!auto) return; const ms = now - last; last = now; if (running || ghost()) { even = ms > 90 ? 16.7 : even + (ms - even) * 0.3; step(min(0.05, max(0.001, even / 1000))); if (!kitOpen) { draw(); if (pace(ms)) opts(); } } if (!running && kitOpen) { U.time.value += ms / 1000; const a = onStand; a?.userData.tick?.(ms / 1000); if (a) { sc.aspect = innerWidth / innerHeight; const L = a.userData.len || 1, t = now / 1000, long = L > 0.5; a.rotation.set(0, PI / 2 + sin(t * 0.5) * 0.7, 0); a.position.set(0, 0, 0); const mid = a.localToWorld(a.userData.mid?.clone() || V(0, 0, (L - (long ? 0.38 : 0.05)) / 2)); a.position.sub(mid); const w = ((a.userData.size || L + (long ? 0.55 : 0.2)) * 0.62) / (innerWidth > innerHeight ? 0.44 : 1), dist = max(w / (Math.tan((sc.fov * PI) / 360) * sc.aspect), long ? 1.5 : 0.9); const wide = innerWidth > innerHeight, X = wide ? 0.22 : 0.5, Y = wide ? 0.46 : 0.20; sc.position.set(0, dist * 0.06, dist); sc.lookAt(0, 0, 0); sc.setViewOffset(innerWidth, innerHeight, (0.5 - X) * innerWidth, (0.5 - Y) * innerHeight, innerWidth, innerHeight); } draw(stand, sc, { exposure: 1.5, plain: 1 }); } }
self.ASH = { sys, ctx, step, draw, start, swapGun, strike, spawn, action, damage, get s() { return { hp: player.hp, lift, sprint, difficulty, storyStage: (estate || river || story).stage, weather: getWeather(), wave, supply, intermission, energy, kills, foes: foes.length, q: queue.length, ammo, xp: P.xp, time, boss: boss?.role, bhp: boss?.hp, free, over, running, yaw, pitch, dead: dead.length, down: !!player.down, mates: mates.length, pos: player.p.toArray().map((v) => +v.toFixed(2)), info: { ...renderer.info.render } }; }, get foes() { return foes; }, get player() { return player; }, set auto(v) { auto = v; }, set(o) { if ("yaw" in o) yaw = o.yaw; if ("pitch" in o) pitch = o.pitch; if ("fire" in o) firing = o.fire; if ("aim" in o) aiming = o.aim; if ("hp" in o) player.hp = o.hp; if ("joy" in o) [joyX, joyY] = o.joy; if ("charge" in o) charge = ammo = o.charge; if ("heat" in o) heat = o.heat; if ("wave" in o) wave = o.wave; }, cam, scene, GFX, resize, posts, show: showArm, sun };
/* every lamp in reach costs something on every pixel, so phones get the two nearest */
let grassT = 0;
function fewerLights() { W.thinWoods([0.31, 0.55, 1][GFX.level]); flick.forEach((l, i) => (l.visible = i < (GFX.level === 2 ? 4 : 2))); }
/* one of every pickup in view while loading, so the first drop does not make the game stop to prepare it */
function warm() { const p = V(player.p.x, 0, player.p.z - 3); try { for (const k of ["scrap", "ember", "powder", "tonic"]) sys.loot.drop(k, p); sys.loot.drop("item", p, { item: sys.items.roll({}) }); sys.loot.chest(p, 1); FX.splat(p, V(0, 1, 0), 0.2); } catch (e) { console.warn("warm up", e); } }
{ GFX.level = P.gfx ?? (coarse ? 1 : 2); const bar = $("lb"), iv = setInterval(() => (bar.style.width = (15 + 60 * (got / max(1, want))) + "%"), 60); await new Promise((r) => setTimeout(r, 0)); for (const n of names) { loadModel(n); bar.style.width = "80%"; } for (const g of [...guns, ...blades]) held[g.id] ??= weapon(g.id); await ready(); clearInterval(iv); bar.style.width = "90%"; await new Promise((r) => setTimeout(r, 0)); resize(); fewerLights(); timeOfDay("night"); timeOfDay("dusk"); player = actor("scout", 0, 17); player.max = 100; equip(); camera(0.016); poseActor(player, 0.016); player.body.solve(player.p, 0); held.raygun && scene.add(held.raygun); FX.puff({ s: 0.01, x: 0, y: 1, z: 10 }); followSun(player.p); warm(); draw(); sys.loot.clear(); scene.remove(held.raygun); if (gunMesh) scene.add(gunMesh); }
$("story").textContent = intro; rank(); opts(); $("load").remove(); requestAnimationFrame(frame);

function laboratoryMission(){
  player.p.set(0,0,17);
  const total=[36,48,60][difficulty],pools=[],root=new T.Group();
  const disc=new T.CylinderGeometry(1,1,.06,24),glob=new T.SphereGeometry(.35,10,8);
  const acid=new T.MeshBasicMaterial({color:0xa7ed39,transparent:true,opacity:.76});
  scene.add(root);
  let released=0,clock=1,brute=null,flight=null,cool=.9,burn=0,pulse=0;
  const graph=labMap.graph??=hunt(labMap);
  let pad=0,returnJump=null,lastTop=null,attack=true,landingHit=false;
  const state={lab:true,stage:"breach",target:V(0,0,6),objective:"Inspect the green-lit containment hall",close,tick};
  notify("Follow the green lights · Face a ledge and jump to climb",4);
  function close(){root.removeFromParent();disc.dispose();glob.dispose();acid.dispose();}
  function tick(dt){
    if(state.stage==="breach"){
      if(lift>1.5||player.p.distanceTo(state.target)>3)return false;
      state.stage="siege";notify("The Confederate ledger lists the dead as army property. The wards are opening.",5);
    }
    if(state.stage==="siege"){
      clock-=dt;
      if(released<total && foes.length<11 && clock<=0){
        spawn(++released%4===0?"runner":"dead");clock=.48;
        if(released%12===0)ctx.refill();
      }
      state.objective="Survive containment · "+(total-released+foes.filter(a=>a.hp>0).length)+" undead left";
      if(released<total || foes.some(a=>a.hp>0))return false;
      brute=actor("titan",0,10,950);brute.title="The Crucible";brute.labBoss=brute.alert=true;boss=brute;foes.push(brute);ctx.refill();
      state.stage="crucible";state.target=brute.p;state.objective="Defeat the Crucible · avoid its acid";notify("The Crucible has broken containment",3);
    }
    if(brute.hp<=0)return true;
    cool-=dt;
    if(!flight&&cool<=0){
      if(returnJump){
        flight=returnJump;returnJump=null;attack=false;
      }else{
        const next=graph.next(pad,{x:player.p.x,z:player.p.z,h:lift},lastTop,attack);
        flight=next.f;pad=next.i;
        if(flight.b.h){
          lastTop=flight.b;
          returnJump={...flight,a:flight.b,b:flight.a,t:0}
        }else attack=true;
      }
      brute.flying=true;landingHit=flight.b.h===0;
      if(abs(flight.b.h-lift)<1&&hypot(flight.b.x-player.p.x,flight.b.z-player.p.z)<5)notify("Crucible landing · dodge or jump",1);
    }
    if(flight){
      const u=min(1,(flight.t+=dt)/flight.duration),p=position(flight,u);
      brute.p.set(p.x,0,p.z);brute.lift=p.h;
      if(u===1){
        brute.lift=flight.b.h;brute.flying=false;flight=null;cool=brute.lift?1.9:1.25;
        SND.play("thud",1.35);
        if(landingHit)FX.dirtUp(brute.p,1.4);
        if(abs(lift-brute.lift)<.48&&player.p.distanceTo(brute.p)<3.25&&clear(brute.p,player.p,brute.lift+.55))hurt(28,brute.p);
        const at=player.p.clone(),start=brute.p.clone().setY(brute.lift+2);
        const h=support(labMap,at.x,at.z,lift);
        at.y=h+.06;
        const path=leap(labMap,{x:start.x,z:start.z,h:start.y},{x:at.x,z:at.z,h:at.y},.05,.12);
        if(path){
          const puddle=new T.Mesh(disc,acid),shot=new T.Mesh(glob,acid);
          puddle.position.copy(at);puddle.scale.set(2.3,.45,2.3);shot.position.copy(start);root.add(puddle,shot);
          pools.push({at,start,puddle,shot,t:0,arc:path.arc});notify("Acid volley · leave the green circle",1.4);
        }
      }
    }
    brute.yaw=Math.atan2(brute.p.x-player.p.x,brute.p.z-player.p.z);
    show(brute,dt);
    for(let i=pools.length-1;i>=0;i--){
      const p=pools[i];p.t+=dt;const u=Math.min(1,p.t/1.2);
      p.shot.position.lerpVectors(p.start,p.at,u*u*(3-2*u));p.shot.position.y+=p.arc*4*u*(1-u);
      p.shot.visible=u<1;p.puddle.scale.y=u<1?.45:1.8;
      if(u===1 && hypot(player.p.x-p.at.x,player.p.z-p.at.z)<2.3 && abs(lift-p.at.y)<.45)burn=3.2;
      if(p.t>7){root.remove(p.shot,p.puddle);pools.splice(i,1);}
    }
    pulse-=dt;if(burn>0){burn-=dt;if(pulse<=0){hurt(6,brute.p);pulse=.8;}}
    return false;
  }
  return state;
}

// Field tokens are earned on foot. Wall guns join the existing career armory.
function fieldExchange(c){
  const {T,scene}=c;
  const racks=[],drops=[],root=new T.Group(), ui=$("tokenShop"),btn=$("wallBuy");
  const board=new T.BoxGeometry(2.3,1.45,.16),coin=new T.CylinderGeometry(.14,.14,.04,12);
  const wood=new T.MeshStandardMaterial({color:0x554638}),gold=new T.MeshStandardMaterial({color:0xe8b958,emissive:0x48300a});
  scene.add(root);
  let active=false,near=null,breath=0,callout=0;
  function reset(){root.clear();racks.length=drops.length=0;near=null;active=false;ui.hidden=btn.hidden=true;}
  function buy(){
    if(!near||!active||!c.running||c.over||c.paused||c.player.p.distanceTo(near.p)>2.6)return;
    const gun=c.guns.find(g=>g.id===near.id);
    if(c.owns(gun)){c.select(c.guns.indexOf(gun));return;}
    if((P.tokens||0)<near.cost){notify("Need "+(near.cost-(P.tokens||0))+" more tokens",1.4);return;}
    P.tokens-=near.cost;c.find(gun.id);c.select(c.guns.indexOf(gun));save();notify(gun.name+" added to your armory",2);
  }
  btn.onclick=buy;
  window.addEventListener("keydown",e=>{if(e.code==="KeyY"&&!e.repeat)buy();});
  return {
    start(mode){
      reset();if(inTrial()||online())return;
      active=true;ui.hidden=false;breath=5;callout=12;
      const offers=[["spencer",50],["henry",90],...guns.filter(g=>g.price).map(g=>[g.id,g.price])];
      for(const [i,[id,cost]] of offers.entries()){
        const origin=c.player.p,angle=i*2*Math.PI/offers.length;
        for(let j=0;j<32;j++){
          const a=angle+j*.47,r=4+Math.floor(j/10),x=origin.x+r*Math.cos(a),z=origin.z+r*Math.sin(a);
          if(blocked(x,z,1.25)||!clear(origin,V(x,0,z))||racks.some(b=>Math.hypot(b.p.x-x,b.p.z-z)<3))continue;
          const rack=new T.Group(),panel=new T.Mesh(board,wood);panel.position.y=1.23;rack.add(panel);
          const display=held["wall-"+id]??=weapon(id);display.rotation.y=Math.PI/2;display.position.set(-.3,1.28,.16);rack.add(display);
          rack.position.set(x,0,z);rack.rotation.y=Math.atan2(origin.x-x,origin.z-z);root.add(rack);
          racks.push({p:rack.position,id,cost});break;
        }
      }
    },
    kill(a,o){
      if(!active||!o.by||a.theirs)return;
      const token=new T.Mesh(coin,gold);token.rotation.x=Math.PI/2;
      token.position.copy(a.p);if(blocked(token.position.x,token.position.z,.22))token.position.copy(c.player.p);
      token.position.y=W.floorAt(token.position.x,token.position.z)+.45;
      token.userData.value=a.big?25:10;root.add(token);drops.push(token);
      if(a.z)SND.play("groan",.38*volOf(a.p),panOf(a.p));
    },
    tick(dt){
      if(!active)return;
      for(let i=drops.length-1;i>=0;i--){
        const t=drops[i];t.rotation.z+=dt*2;
        if(c.player.p.distanceTo(t.position)<2.5){
          P.tokens=(P.tokens||0)+t.userData.value;save();root.remove(t);drops.splice(i,1);SND.play("click",.35);
        }
      }
      near=racks.find(r=>c.player.p.distanceTo(r.p)<2.6);btn.hidden=!near;
      $("balance").textContent=(P.tokens||0)+" tokens";
      if(near){const g=c.guns.find(g=>g.id===near.id);btn.textContent=(c.owns(g)?"Equip ":"Buy ")+g.name+(c.owns(g)?"":" · "+near.cost+" tokens")+" [Y]";}
      breath-=dt;callout-=dt;
      const closeFoe=c.foes.find(f=>f.z&&f.hp>0&&f.p.distanceTo(c.player.p)<6);
      if(closeFoe&&breath<=0){SND.play("groan",.55,panOf(closeFoe.p));breath=5+random()*4;}
      if(closeFoe&&callout<=0&&!speaking()){
        const ally=c.allies.find(a=>!a.captive&&a.hp>0&&a.p.distanceTo(c.player.p)<9);
        const lines=ally?.role==="ruth"?["Ruth","I see them, Catcher."]:ally?.role==="eli"?["Eli","Behind you!"]:["Catcher","I hear them coming."];
        speak(lines[1],lines[0]);callout=30+random()*12;
      }
    },end:reset
  };
}
