/* profile: what Isaiah owns and has learned. Kept in this browser. */
import { guns, blades } from "./arms.js";
export { guns, blades };
export const coats = [["Scout jacket", 0, 100], ["Cavalry coat", 100, 135], ["Officer’s frock", 390, 175], ["Veteran’s mantle", 800, 210]];
export const skills = [
  ["Quick hands", "Reload 30% faster."], ["Ghost step", "Halve dodge cost. Move faster while sneaking."], ["Riposte", "Blade strikes hit 40% harder."], ["Field medicine", "Recover 12 health per kill."], ["Sharpshooter", "Deal 30% more firearm damage."],
];
const key = "ash.republic.2";
export const profile = { xp: 0, best: 0, gun: 0, coat: 0, skills: [], blade: 0, found: [], assist: true, blood: true, sound: true };
let trial = null; /* while the proving ground is open, nothing is written down */
try { Object.assign(profile, JSON.parse(localStorage.getItem(key))); } catch {}
if (!guns[profile.gun]) profile.gun = 0; if (!blades[profile.blade]) profile.blade = 0; if (!Array.isArray(profile.found)) profile.found = [];
// Migrate only once. Keep the old catalog for established careers, even if
// those guns now require a boss kill or strongbox on a fresh save.
if (!profile.fieldKit) {
  if (profile.xp > 0 || profile.best || profile.gun || profile.found.length || profile.items?.bench?.judgment) {
    for (const g of guns) if ((g.xp <= profile.xp || profile.items?.bench?.[g.id] || g === guns[profile.gun]) && !profile.found.includes(g.id)) profile.found.push(g.id);
  }
  profile.fieldKit = 1;
}
export function save() { if (trial) return; try { localStorage.setItem(key, JSON.stringify(profile)); } catch { document.querySelector("#save").textContent = "Storage unavailable. Progress is temporary."; } }
export function proving(on) { if (on && !trial) { trial = JSON.stringify(profile); profile.found = [...guns, ...blades].map((g) => g.id); } else if (!on && trial) { const o = JSON.parse(trial); o.assist = profile.assist; o.blood = profile.blood; o.sound = profile.sound; for (const k in profile) if (!(k in o)) delete profile[k]; Object.assign(profile, o); trial = null; save(); } }
export const inTrial = () => !!trial;
export const owns = (g) => (!g.unlock && profile.xp >= g.xp) || profile.found.includes(g.id);
if (!owns(guns[profile.gun])) profile.gun = 0;
export function reserve(i) {
  if (guns[i] && owns(guns[i]) && i !== profile.gun) profile.spare = i;
}
export function spare() {
  const i = profile.spare;
  return guns[i] && owns(guns[i]) && i !== profile.gun ? i : guns.findIndex((g,j) => j !== profile.gun && owns(g));
}
export function find(id) { if (trial || profile.found.includes(id)) return false; const g = [...guns, ...blades].find((q) => q.id === id), had = owns(g); profile.found.push(id); save(); return !had; }
export function stats() {
  const own = Math.max(0, ...guns.filter(owns).map((g) => g.tier)), rating = Math.max(profile.peak || 2, 2 + Math.min(own, Math.max(guns[profile.gun].tier, 0)) + profile.coat), level = Math.min(1 + Math.floor(profile.xp / 100), rating, 8);
  return { level, rating, points: Math.max(0, level - 1 - profile.skills.length), hp: coats[profile.coat][2] + (level - 1) * 5, gun: guns[profile.gun] };
}
export function armory(show) {
  const $ = (q) => document.querySelector(q), { level, rating, points, hp } = stats(), P = profile;
  $("#level").textContent = "Level " + level + " of 8, gear " + rating + ", " + P.xp + " XP, " + points + (points === 1 ? " skill point" : " skill points");
  $("#progress").textContent = hp + " health. Equip two guns in turn to set your Swap pair. " + (level === 8 ? "Maximum level." : "Level " + (level + 1) + " needs " + level * 100 + " XP and gear " + (level + 1) + ". Better guns and coats raise your gear.");
  const list = $("#list"); list.replaceChildren(); let box;
  const head = (t) => { const h = document.createElement("h3"); h.textContent = t; box = document.createElement("div"); list.append(h, box); };
  const card = (name, desc, line, label, active, off, wild, fn) => { const b = document.createElement("button"), s = document.createElement("strong"), e = document.createElement("em"), l = document.createElement("span"); s.textContent = name; e.textContent = desc; l.textContent = (line ? line + ". " : "") + label; b.append(s, e, l); b.className = (active ? "active " : "") + (off ? "locked " : "") + (wild ? "wild" : ""); b.onclick = fn; box.append(b); };
  const arm = (type, arr, wild) => arr.forEach((g, i) => { if (!!g.wild !== wild) return; const have = owns(g), on = P[type] === i; const line = type === "blade" ? g.damage + " damage" : g.beam ? g.damage + " damage a second" : (g.pellets ? g.pellets + " × " : "") + g.damage + " damage, " + g.cap + (g.cap === 1 ? " shot" : " shots") + (g.reload ? ", " + g.reload + "s reload" : ""); card(g.name, g.desc, line, !have ? g.unlock || ("Unlocks at " + g.xp + " XP" + (g.how ? " " + g.how : "")) : on ? "In hand" : type === "gun" && i === spare() ? "Reserve · Equip" : "Equip", on, !have, wild, () => { show(g.id); if (have) { const previous = P.gun; P[type] = i; if (type === "gun") reserve(previous); P.peak = Math.max(P.peak || 2, stats().rating); save(); armory(show); } }); });
  head("Real guns"); arm("gun", guns, false); arm("blade", blades, false); head("Not of this world"); arm("gun", guns, true); arm("blade", blades, true);
  head("Coats"); coats.forEach(([n, xp, h], i) => { const lock = P.xp < xp; card(n, h + " base health", "", lock ? "Unlocks at " + xp + " XP" : P.coat === i ? "Wearing" : "Wear", P.coat === i, lock, false, () => { if (lock) return; P.coat = i; P.peak = Math.max(P.peak || 2, stats().rating); save(); armory(show); }); });
  head("Skills"); skills.forEach(([n, d], i) => { const own = P.skills.includes(i); card(n, d, "", own ? "Learned" : points ? "Learn for 1 point" : "Needs a skill point", own, !own && points < 1, false, () => { if (!own && points > 0) { P.skills.push(i); save(); armory(show); } }); });
}
