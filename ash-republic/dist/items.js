/* items: scrap and embers, the gear Isaiah wears, and the workbench that improves his weapons.
   Everything saved lives in P.items. See SYSTEMS.md for how this plugs in. */
import { T, hook, tex } from "./engine.js";
import { toCreasedNormals } from "./lib/creased-normals.js";

/* ---------- what gear can be ---------- */
const SLOTS = { hat: "Hat", gloves: "Gloves", boots: "Boots", belt: "Belt", charm: "Charm" };
const RARITY = ["Worn", "Sturdy", "Fine", "Rare", "Ember-touched"];
const COLORS = ["#b9b0a0", "#93c47d", "#74b4ec", "#cda2f5", "#ff8a4c"];
const WORTH = [3, 6, 14, 30, 60]; /* scrap for salvage. Ember-touched also gives one ember */
const BAG = 24, MAXED = 999999;
/* main = size of the main stat for each rarity. cap = the most that all worn gear may add up to */
const STATS = {
  hp: { name: "Max health", unit: "", main: [8, 12, 18, 25, 34], cap: 80, who: "Drover’s" },
  gun: { name: "Gun damage", unit: "%", main: [3, 5, 7, 10, 13], cap: 30, who: "Marksman’s" },
  head: { name: "Headshot damage", unit: "%", main: [5, 8, 12, 16, 22], cap: 45, who: "Sharpshooter’s" },
  blade: { name: "Blade damage", unit: "%", main: [5, 8, 12, 17, 23], cap: 45, who: "Trooper’s" },
  reload: { name: "Faster reload", unit: "%", main: [4, 6, 9, 12, 16], cap: 35, who: "Gunsmith’s" },
  guard: { name: "Less damage taken", unit: "%", main: [3, 4, 6, 8, 10], cap: 35, who: "Sentry’s" },
  speed: { name: "Move speed", unit: "%", main: [2, 3, 4, 6, 8], cap: 16, who: "Courier’s" },
  regen: { name: "Stamina recovery", unit: "%", main: [6, 10, 14, 19, 25], cap: 50, who: "Marcher’s" },
  xp: { name: "XP earned", unit: "%", main: [4, 6, 9, 12, 16], cap: 35, who: "Teacher’s" },
  clip: { name: "Shots in repeaters", unit: "%", main: [6, 9, 12, 16, 22], cap: 40, who: "Quartermaster’s" },
  steal: { name: "Health per kill", unit: "", main: [1, 2, 3, 4, 6], cap: 12, who: "Surgeon’s" },
};
const EXTRAS = [0, 0, 1, 2, 3]; /* affixes besides the main stat */
const KINDS = {
  hat: { names: ["Slouch hat", "Forage cap", "Straw field hat", "Wool campaign hat", "Kepi"], main: ["head", "guard", "xp"] },
  gloves: { names: ["Buckskin gloves", "Teamster gloves", "Cavalry gauntlets", "Riding gloves"], main: ["reload", "gun", "blade"] },
  boots: { names: ["Brogans", "Jefferson boots", "Riding boots", "Hobnail boots"], main: ["speed", "regen"] },
  belt: { names: ["Cartridge belt", "Saddler belt", "Harness leather belt", "Canvas ammunition belt"], main: ["clip", "hp", "guard"] },
  charm: { names: ["Brass compass", "Carved bone charm", "Silver locket", "Freedman’s token"], main: ["steal", "xp", "gun", "blade"] },
};
/* named pieces, always ember-touched, each with one thing nothing else does */
const UNIQUES = {
  ironskin: { boss:"warden", slot:"belt", name:"Jailer’s Chain", main:"guard", text:"Take 25% less damage below 35% health." },
  hymn: { boss:"oracle", slot:"charm", name:"Silent Hymn", main:"steal", text:"Blade kills restore 30 stamina." },
  breaker: { boss:"titan", slot:"gloves", name:"Foundry Fists", main:"blade", text:"Deal 20% more blade damage to staggered foes." },
  marksman: { boss:"vale", slot:"hat", name:"Vale’s Kepi", main:"head", text:"Headshot kills restore 8 health." },
  sunrise: { slot: "hat", name: "Second Sunrise", main: "guard", text: "Once a wave, a killing blow leaves you at a quarter of your health instead. In the campaign, once a mission." },
  quickash: { slot: "gloves", name: "Quick Ash", main: "reload", text: "A headshot kill makes you reload 40% faster for 5 seconds." },
  longroad: { slot: "boots", name: "The Long Road", main: "regen", text: "When you are hit, you move 20% faster for 3 seconds." },
  bottomless: { slot: "belt", name: "Bottomless Belt", main: "clip", text: "Every 12th kill fills all your guns." },
  lantern: { slot: "charm", name: "Lantern Heart", main: "steal", text: "Every 4th kill bursts and burns every enemy within 3 meters." },
  lastletter: { slot: "charm", name: "The Last Letter", main: "gun", text: "Below 35% health, your guns and blades hit 25% harder." },
};

/* ---------- the workbench ---------- */
const COST = [20, 50, 100, 180, 250], EMBERS = [0, 0, 0, 2, 4], TOP = 5;
/* damage and reload are added per level. shots = extra shots at each level 0..5 */
const BENCH = {
  springfield: { damage: 0.07, reload: 0.05 }, colt: { damage: 0.06, reload: 0.05, shots: [0, 0, 0, 1, 1, 2] }, spencer: { damage: 0.06, reload: 0.05, shots: [0, 0, 0, 1, 1, 2] },
  henry: { damage: 0.06, reload: 0.05, shots: [0, 0, 0, 2, 2, 4] }, shotgun: { damage: 0.06, reload: 0.05 }, judgment: { damage: 0.07 }, raygun: { damage: 0.07, reload: 0.05 },
  saber: { damage: 0.08 }, northstar: { damage: 0.08 },
};

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const num = (v, lo, hi, or = lo) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
const whole = (v, lo, hi, or) => Math.floor(num(v, lo, hi, or));
const plain = (o) => !!o && typeof o === "object" && !Array.isArray(o);
const most = (key, rarity) => Math.ceil(STATS[key].main[rarity] * 1.15);
const pick = (a) => a[(Math.random() * a.length) | 0];

/* a trustworthy copy of an item from a save or another system, or null */
function clean(it) {
  if (!plain(it) || !has(SLOTS, it.slot) || !Number.isInteger(it.rarity) || !RARITY[it.rarity] || !Array.isArray(it.stats)) return null;
  const stats = [], seen = new Set();
  for (const s of it.stats) {
    if (!Array.isArray(s) || typeof s[0] !== "string" || !has(STATS, s[0]) || seen.has(s[0]) || stats.length > EXTRAS[it.rarity]) continue;
    const n = whole(s[1], 0, most(s[0], it.rarity)); if (n < 1) continue; seen.add(s[0]); stats.push([s[0], n]);
  }
  if (!stats.length) return null;
  const unique = typeof it.unique === "string" && has(UNIQUES, it.unique) && UNIQUES[it.unique].slot === it.slot && it.rarity === 4 ? it.unique : null;
  const name = unique ? UNIQUES[unique].name : typeof it.name === "string" && it.name.trim() ? it.name.trim().slice(0, 48) : SLOTS[it.slot];
  return { id: typeof it.id === "string" && it.id.length < 40 ? it.id : "", slot: it.slot, rarity: it.rarity, name, stats, ...(unique && { unique }) };
}
/* the whole of P.items, whatever was there before */
function load(raw) {
  const o = plain(raw) ? raw : {}, s = { scrap: whole(o.scrap, 0, MAXED), ember: whole(o.ember, 0, MAXED), next: whole(o.next, 1, 1e12), on: {}, bag: [], bench: {} }, ids = new Set();
  const own = (it) => { while (!it.id || ids.has(it.id)) it.id = "g" + (s.next++).toString(36); ids.add(it.id); return it; };
  if (plain(o.on)) for (const slot in SLOTS) { const it = clean(o.on[slot]); if (it && it.slot === slot) s.on[slot] = own(it); }
  if (Array.isArray(o.bag)) for (const q of o.bag) { if (s.bag.length >= BAG) break; const it = clean(q); if (it) s.bag.push(own(it)); }
  if (plain(o.bench)) for (const id in BENCH) { const n = whole(o.bench[id], 0, TOP); if (n) s.bench[id] = n; }
  return s;
}

/* ---------- how gear looks on the stand ----------
   One function per slot returns parts: [geometry, material name]. A mesh made elsewhere can take a function's place.
   Metres, y up, front towards +z. */
const TINT = [0x8a8172, 0x4f7a43, 0x3873b4, 0x8a4fc0, 0xe8571c];
const hides = {}, shapes = {};
/* leather and cloth: grain projected from three sides, and the same grain in the roughness */
function hide(key, color, rough, scale, metal = 0, glow = 0) {
  return (hides[key] ??= (() => {
    const m = new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal, side: T.DoubleSide }), map = { value: tex(metal ? "d_metal" : key.startsWith("cloth") ? "d_cloth" : "d_leather") };
    if (glow) m.emissive = new T.Color(color).multiplyScalar(glow);
    return hook(m, "gear" + scale, (s) => {
      s.uniforms.tGrain = map;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vO; varying vec3 vON;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvO=position; vON=normal;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vO; varying vec3 vON; uniform sampler2D tGrain;")
        .replace("#include <color_fragment>", `#include <color_fragment>
          vec3 gw=pow(abs(normalize(vON)),vec3(4.)); gw/=gw.x+gw.y+gw.z; vec3 gp=vO*${scale.toFixed(1)};
          vec3 grain=texture2D(tGrain,gp.zy).xyz*gw.x+texture2D(tGrain,gp.xz).xyz*gw.y+texture2D(tGrain,gp.xy).xyz*gw.z; diffuseColor.rgb*=.62+.8*grain.z;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor=clamp(roughness+(.5-grain.z)*.4,.08,1.);")
        .replace("#include <normal_fragment_maps>", "normal=normalize(normal+vec3((grain.xy*2.-1.)*.35,0.));");
    });
  })());
}
function skin(name, rarity) {
  if (name === "trim") return hide("trim" + rarity, TINT[rarity], 0.5, 6, 0, rarity === 4 ? 0.9 : 0);
  if (name === "metal") return rarity > 2 ? hide("metalgold", 0xc79a4a, 0.28, 5, 1) : hide("metalbrass", 0x9c7a45, 0.42, 5, 1);
  if (name === "dark") return hide("dark", 0x1d1611, 0.62, 7);
  if (name === "felt") return hide("cloth" + rarity, [0x5d5345, 0x4a4534, 0x2f3b4c, 0x37303f, 0x2a2422][rarity], 0.92, 7);
  return hide("leather" + rarity, [0x6a4c33, 0x71472a, 0x5e351f, 0x4a2a1c, 0x33211a][rarity], 0.58, 6);
}
/* skin through rows of rings, closed all round, so the shading stays smooth */
function wrapRings(rows, caps = false) {
  const P = [], I = [], n = rows[0].length;
  for (const r of rows) for (const p of r) P.push(...p);
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < n; k++) { const a = i * n + k, b = i * n + ((k + 1) % n); I.push(a, b, a + n, b, b + n, a + n); }
  if (caps) for (const [i, flip] of [[0, 1], [rows.length - 1, 0]]) { const c = P.length / 3; P.push(...[0, 1, 2].map((q) => rows[i].reduce((s, p) => s + p[q], 0) / n)); for (let k = 0; k < n; k++) { const a = i * n + k, b = i * n + ((k + 1) % n); flip ? I.push(c, b, a) : I.push(c, a, b); } }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const circle = (n, fn) => Array.from({ length: n }, (_, k) => fn((k / n) * Math.PI * 2, k));
const curve = (pts, r, closed = false, n = 40) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)), closed), n, r, 8, closed);
const put = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
/* a finger or any other soft rod: between two points, round at both ends */
function rod(a, b, r) { const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), g = new T.CapsuleGeometry(r, d.length(), 6, 14); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())); const m = A.add(B).multiplyScalar(0.5); return g.translate(m.x, m.y, m.z); }
/* a metal frame with rounded corners */
function buckle(w, h, t) { const box = (q, W, H, r) => { q.moveTo(-W + r, -H); q.lineTo(W - r, -H); q.quadraticCurveTo(W, -H, W, -H + r); q.lineTo(W, H - r); q.quadraticCurveTo(W, H, W - r, H); q.lineTo(-W + r, H); q.quadraticCurveTo(-W, H, -W, H - r); q.lineTo(-W, -H + r); q.quadraticCurveTo(-W, -H, -W + r, -H); return q; }; const s = box(new T.Shape(), w, h, h * 0.35); s.holes.push(box(new T.Path(), w - t, h - t, h * 0.2)); return new T.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 3, curveSegments: 6 }); }

function hatParts() {
  const at = (a, r, y) => { const x = Math.cos(a) * r, z = Math.sin(a) * r * 1.12; return [x, y, z]; };
  const brim = (r, lift) => circle(64, (a) => { const p = at(a, r, 0), k = Math.max(0, (r - 0.092) / 0.08); p[1] = lift + k * k * (0.038 * Math.cos(a) ** 2 - 0.018 * Math.sin(a) ** 2) + Math.sin(a * 3 + 1) * 0.003 * k; return p; });
  const crown = (r, y, dent = 0) => circle(64, (a) => { const p = at(a, r, y), pinch = Math.max(0, Math.sin(a)) ** 6; p[1] -= dent * (0.6 + 0.4 * Math.sin(a) ** 2); const q = 1 - 0.10 * pinch * Math.max(0, (y - 0.05) / 0.07); p[2] *= q; return p; });
  const felt = wrapRings([brim(0.090, -0.004), brim(0.12, -0.005), brim(0.15, -0.004), brim(0.172, -0.003), brim(0.175, 0), brim(0.172, 0.003), brim(0.15, 0.002), brim(0.12, 0.002), brim(0.098, 0.003), crown(0.092, 0.012), crown(0.090, 0.04), crown(0.086, 0.075), crown(0.080, 0.103), crown(0.071, 0.118), crown(0.058, 0.121), crown(0.040, 0.117, 0.008), crown(0.020, 0.112, 0.012), crown(0.004, 0.110, 0.013)]);
  const band = wrapRings([[0.093, 0.010], [0.0955, 0.013], [0.0945, 0.034], [0.0915, 0.037]].map(([r, y]) => crown(r, y))), edge = curve(circle(40, (a) => { const p = at(a, 0.175, 0); p[1] = 1.07 * (0.038 * Math.cos(a) ** 2 - 0.018 * Math.sin(a) ** 2) + Math.sin(a * 3 + 1) * 0.003; return p; }), 0.0028, true, 90);
  return [[felt, "felt"], [band, "trim"], [edge, "trim"], [put(buckle(0.013, 0.015, 0.004), 0.0, 0.024, 0.105), "metal"]];
}
function glovesParts() {
  const oval = (y, w, d, z = 0) => circle(36, (a) => { const c = Math.cos(a), s = Math.sin(a), e = 0.82; return [Math.sign(c) * Math.abs(c) ** e * w, y, Math.sign(s) * Math.abs(s) ** e * d + z]; });
  const parts = [[wrapRings([oval(-0.150, 0.068, 0.050), oval(-0.147, 0.071, 0.053), oval(-0.10, 0.058, 0.044), oval(-0.055, 0.043, 0.034), oval(-0.030, 0.036, 0.026), oval(-0.008, 0.039, 0.022), oval(0.025, 0.045, 0.020), oval(0.058, 0.045, 0.017), oval(0.074, 0.038, 0.012), oval(0.080, 0.022, 0.006)], false), "leather"]];
  /* little finger to index, each bent at the knuckle */
  for (const [x, l, r, lean] of [[-0.034, 0.040, 0.0094, -0.010], [-0.0115, 0.055, 0.0104, -0.003], [0.0115, 0.060, 0.0106, 0.003], [0.034, 0.050, 0.0102, 0.010]]) { const k = [x + lean * 0.6, 0.066 + l * 0.55, 0.003], t = [x + lean * 1.2, 0.066 + l * 1.02, -0.011]; parts.push([rod([x, 0.055, 0], k, r), "leather"], [rod(k, t, r * 0.94), "leather"]); }
  parts.push([rod([0.034, -0.004, -0.002], [0.062, 0.030, -0.008], 0.0135), "leather"], [rod([0.062, 0.030, -0.008], [0.071, 0.060, -0.014], 0.0112), "leather"]);
  for (const x of [-0.021, 0, 0.021]) parts.push([curve([[x * 0.85, -0.012, 0.0215], [x, 0.022, 0.0207], [x * 1.05, 0.055, 0.0175]], 0.0017, false, 16), "trim"]);
  parts.push([curve(oval(-0.149, 0.0705, 0.0525), 0.0036, true, 70), "trim"], [wrapRings([oval(-0.042, 0.040, 0.031), oval(-0.041, 0.0425, 0.0335), oval(-0.027, 0.0395, 0.0295), oval(-0.026, 0.037, 0.027)]), "dark"], [put(buckle(0.010, 0.010, 0.003), 0.008, -0.034, 0.030), "metal"]);
  return parts;
}
function bootsParts() {
  /* rings run down the shaft, turn at the ankle and carry on to the toe */
  const ring = (y, z, w, d, turn, flat = 0) => circle(36, (a) => { const u = Math.cos(a) * w, v = Math.sin(a) * d, Y = y + v * Math.sin(turn), Z = z + v * Math.cos(turn); return [u, Math.max(flat ? 0.021 : -9, Y), Z]; });
  const upper = wrapRings([ring(0.300, -0.030, 0.050, 0.056, 0.12), ring(0.303, -0.030, 0.054, 0.060, 0.12), ring(0.25, -0.032, 0.053, 0.058, 0.03), ring(0.19, -0.036, 0.047, 0.052, 0), ring(0.135, -0.036, 0.040, 0.046, 0.05), ring(0.105, -0.030, 0.038, 0.050, 0.25), ring(0.082, -0.016, 0.0385, 0.061, 0.62, 1), ring(0.066, 0.010, 0.039, 0.060, 0.98, 1), ring(0.054, 0.045, 0.043, 0.045, 1.32, 1), ring(0.046, 0.085, 0.047, 0.034, 1.5, 1), ring(0.041, 0.125, 0.043, 0.026, 1.57, 1), ring(0.037, 0.152, 0.031, 0.019, 1.57, 1), ring(0.033, 0.166, 0.013, 0.009, 1.57, 1)], false);
  const heelCup = wrapRings([ring(0.105, -0.034, 0.0385, 0.044, 0), ring(0.075, -0.040, 0.039, 0.043, 0), ring(0.045, -0.042, 0.039, 0.041, 0), ring(0.020, -0.042, 0.038, 0.040, 0)]);
  const outline = (k) => { const s = new T.Shape(); s.moveTo(0, -0.086 * k); s.bezierCurveTo(0.05 * k, -0.086 * k, 0.040 * k, -0.02, 0.040 * k, 0.02); s.bezierCurveTo(0.052 * k, 0.07, 0.056 * k, 0.12, 0.032 * k, 0.155 * k); s.bezierCurveTo(0.018 * k, 0.176 * k, -0.018 * k, 0.176 * k, -0.032 * k, 0.155 * k); s.bezierCurveTo(-0.056 * k, 0.12, -0.052 * k, 0.07, -0.040 * k, 0.02); s.bezierCurveTo(-0.040 * k, -0.02, -0.05 * k, -0.086 * k, 0, -0.086 * k); return s; };
  const sole = new T.ExtrudeGeometry(outline(1.03), { depth: 0.008, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2, curveSegments: 14 }).rotateX(Math.PI / 2).translate(0, 0.022, 0);
  const heel = wrapRings([[0.012, 0.040], [-0.006, 0.038], [-0.022, 0.0365], [-0.024, 0.034]].map(([y, r]) => circle(28, (a) => [Math.cos(a) * r, y, -0.046 + Math.sin(a) * r * (Math.sin(a) > 0 ? 0.75 : 1)])), true);
  const strap = (y, z, w, d, t, h) => wrapRings([[-h, 0], [-h, 0.0035], [h, 0.0035], [h, 0]].map(([o, e]) => ring(y + o, z, w + e, d + e, t)));
  return [[upper, "leather"], [heelCup, "dark"], [sole, "dark"], [heel, "dark"], [strap(0.150, -0.036, 0.0425, 0.0485, 0.04, 0.009), "trim"], [strap(0.291, -0.030, 0.0525, 0.0585, 0.12, 0.007), "trim"], [put(buckle(0.011, 0.013, 0.0035), 0.0465, 0.150, -0.030, 0, Math.PI / 2), "metal"], [curve([[0.047, 0.30, -0.052], [0.066, 0.325, -0.044], [0.070, 0.325, -0.020], [0.052, 0.30, -0.012]], 0.0035, false, 20), "trim"]];
}
function beltParts() {
  const W = 0.165, D = 0.125, at = (a, e, y) => [Math.cos(a) * (W + e), y + Math.sin(a * 2 + 0.5) * 0.004, Math.sin(a) * (D + e)];
  const strap = wrapRings([[0, -0.024], [0.004, -0.025], [0.0055, -0.022], [0.0055, 0.022], [0.004, 0.025], [0, 0.024], [0, -0.024]].map(([e, y]) => circle(90, (a) => at(a, e, y)))), parts = [[strap, "leather"]];
  for (const y of [-0.0195, 0.0195]) parts.push([curve(circle(48, (a) => at(a, 0.0055, y)), 0.0013, true, 100), "trim"]);
  /* cartridges in their loops, both sides of the buckle */
  for (const side of [0, 1]) for (let i = 0; i < 9; i++) { const a = side ? Math.PI / 2 + 0.36 + i * 0.105 : Math.PI / 2 - 0.36 - i * 0.105, p = at(a, 0.0125, 0); const shell = new T.LatheGeometry([[0, -0.027], [0.0072, -0.027], [0.0072, -0.0245], [0.0062, -0.0235], [0.0062, 0.017]].map((q) => new T.Vector2(...q)), 12), lead = new T.LatheGeometry([[0.0056, 0.017], [0.0054, 0.024], [0.0038, 0.031], [0, 0.034]].map((q) => new T.Vector2(...q)), 12); parts.push([shell.translate(...p), "metal"], [lead.translate(...p), "dark"], [new T.CylinderGeometry(0.0080, 0.0080, 0.021, 12, 1, true).translate(p[0], p[1] - 0.004, p[2]), "leather"]); }
  parts.push([put(buckle(0.031, 0.031, 0.006), 0, 0, D + 0.007), "metal"], [put(new T.SphereGeometry(0.0145, 20, 12).scale(1, 1, 0.45), 0, 0, D + 0.009), "trim"], [rod([-0.026, 0, D + 0.010], [0.026, 0, D + 0.010], 0.0026), "metal"]);
  /* a soft pouch at the side */
  parts.push([put(new T.SphereGeometry(1, 28, 20).scale(0.034, 0.042, 0.020), W * 0.93, -0.034, D * -0.42, 0, 1.95), "leather"], [put(new T.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.036, 0.036, 0.0225), W * 0.93, -0.024, D * -0.42, 0, 1.95), "dark"]);
  return parts;
}
function charmParts() {
  /* made large, it would be a speck on the stand otherwise */
  const parts = [[new T.LatheGeometry([[0, -0.012], [0.050, -0.012], [0.062, -0.009], [0.066, 0], [0.062, 0.009], [0.054, 0.012], [0.050, 0.008], [0, 0.008]].map((q) => new T.Vector2(...q)), 56).rotateX(Math.PI / 2), "metal"], [new T.TorusGeometry(0.0485, 0.0022, 10, 56).translate(0, 0, 0.010), "trim"]];
  /* the north star: long points and short ones */
  const s = new T.Shape(); for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.011 : i % 4 ? 0.024 : 0.041; s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
  parts.push([new T.ExtrudeGeometry(s, { depth: 0.002, bevelEnabled: true, bevelSize: 0.0022, bevelThickness: 0.004, bevelSegments: 2 }).translate(0, 0, 0.0085), "trim"], [new T.SphereGeometry(0.0085, 20, 14).scale(1, 1, 0.7).translate(0, 0, 0.016), "metal"]);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; parts.push([new T.SphereGeometry(0.0021, 8, 6).translate(Math.cos(a) * 0.0578, Math.sin(a) * 0.0578, 0.0105), "metal"]); }
  parts.push([new T.TorusGeometry(0.0125, 0.0028, 10, 28).rotateY(Math.PI / 2).translate(0, 0.077, 0), "metal"], [curve([[0, 0.086, 0.003], [0.030, 0.118, 0.006], [0.058, 0.165, 0], [0.036, 0.205, -0.012], [-0.028, 0.208, -0.014], [-0.060, 0.170, -0.004], [-0.028, 0.116, 0.002]], 0.0034, true, 90), "leather"], [new T.SphereGeometry(0.0075, 16, 12).translate(0.030, 0.118, 0.006), "trim"], [new T.SphereGeometry(0.0075, 16, 12).translate(-0.028, 0.116, 0.002), "trim"]);
  return parts;
}
const LOOK = { hat: { parts: hatParts, size: 0.42, tip: 0.30, yaw: -0.45 }, gloves: { parts: glovesParts, size: 0.36, tip: 0, yaw: 0.35 }, boots: { parts: bootsParts, size: 0.46, tip: 0.16, yaw: 0.85 }, belt: { parts: beltParts, size: 0.42, tip: 0.42, yaw: 0.2 }, charm: { parts: charmParts, size: 0.36, tip: 0, yaw: 0.15 } };
/* everything of one material becomes one mesh, so a piece costs four or five draws */
function join(list) {
  const P = [], N = []; for (const g of list) { const q = toCreasedNormals(g, 0.85); P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); return g;
}
/* a new group each time, geometry and materials shared. Used on the stand, and free for loot to use */
export function gearModel(slot, rarity = 0) {
  if (!has(LOOK, slot)) slot = "hat"; rarity = whole(rarity, 0, 4); const L = LOOK[slot];
  const geo = (shapes[slot] ??= (() => { const by = {}; for (const [g, m] of L.parts()) (by[m] ??= []).push(g); return Object.entries(by).map(([m, l]) => [m, join(l)]); })());
  const body = new T.Group(), turn = new T.Group(), g = new T.Group(), box = new T.Box3();
  for (const [m, q] of geo) { const mesh = new T.Mesh(q, skin(m, rarity)); mesh.castShadow = true; body.add(mesh); q.computeBoundingBox(); box.union(q.boundingBox); }
  const mid = box.getCenter(new T.Vector3()); body.position.copy(mid).negate(); body.updateMatrix();
  /* the stand looks at the side of things, so turn the front to it */
  const face = new T.Group(); face.add(body); face.rotation.y = L.yaw; turn.add(face); turn.rotation.x = L.tip; g.add(turn); g.rotation.order = "YXZ"; const hold = new T.Group(); hold.rotation.y = -Math.PI / 2; hold.add(g); const out = new T.Group(); out.add(hold);
  out.userData = { mid: new T.Vector3(), size: L.size, len: 0.3 }; return out;
}

/* ---------- small things for the panels ---------- */
const ICONS = {
  hat: "M1.500 16.500c4 3 17 3 21 0-2.200-.1-3.700-.8-4.600-2L16.500 7.200c-.6-2-2.600-1.300-4.500-.5-1.900-.8-3.900-1.500-4.500.5l-1.400 7.300c-.9 1.200-2.400 1.900-4.600 2z",
  gloves: "M7 22v-5.500l-3-4.300c-.9-1.500 1-2.700 2.100-1.400L8 13V5.300c0-1.500 2.200-1.500 2.200 0V10h.4V3.700c0-1.600 2.200-1.600 2.200 0V10h.4V4.600c0-1.500 2.200-1.500 2.200 0V11h.4V7.300c0-1.500 2.100-1.500 2.100 0V14l-1.400 3v5z",
  boots: "M6 2h8.500v10.500l5.500 2.700c1.300.7 2 1.700 2 3.800H6zM6 20h16v2H12.500l-1-.8V22H6z",
  belt: "M1 9h6v6H1zM17 9h6v6h-6zM8 6.500h8v11H8zM10 8.500v7h4v-7z",
  charm: "M5.500 1c0 5 2.300 7.200 5.600 8.600h1.800C16.200 8.200 18.500 6 18.500 1H17c0 4-1.900 5.900-5 7.200C8.900 6.900 7 5 7 1zM12 10.500l1.900 4 4.300.6-3.100 3 .8 4.400-3.900-2.100-3.900 2.100.8-4.400-3.100-3 4.300-.6z",
};
const CSS = `
#list .ig-worn { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
#list .ig-worn .ig-tile { align-items: center; text-align: center; padding: 8px 2px 7px; gap: 3px; }
#list .ig-tile { border-color: color-mix(in srgb, var(--c) 45%, transparent); border-bottom: 3px solid var(--c); min-width: 0; }
#list .ig-tile svg { width: 26px; height: 26px; fill: var(--c); display: block; flex: none; }
#list .ig-tile.ig-none { opacity: 0.6; border-style: dashed; }
#list .ig-tile[aria-pressed=true] { background: #3a2c1b; border-color: var(--c); color: var(--ink); opacity: 1; }
#list .ig-worn .ig-tile span { margin: 0; font-size: 12px; color: inherit; }
#list .ig-bag { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(150px, 47%), 1fr)); grid-auto-flow: row dense; gap: 6px; }
#list .ig-bag .ig-tile { display: grid; grid-template-columns: 26px minmax(0, 1fr); column-gap: 9px; row-gap: 1px; padding: 9px 10px; align-content: center; }
#list .ig-bag .ig-tile svg { grid-row: 1 / 3; align-self: center; }
#list .ig-bag .ig-tile strong { font-size: 15px; line-height: 1.2; }
#list .ig-bag .ig-tile span, #list .ig-bag .ig-tile[aria-pressed=true] span { margin: 0; color: var(--c) !important; }
#list .ig-card { grid-column: 1 / -1; padding: 12px 14px 13px; background: #161e20; border: 1px solid #eed6a35e; border-left: 3px solid var(--c, var(--gold)); border-radius: 3px; margin-top: 6px; }
#list .ig-bag .ig-card { margin: 0; }
#list .ig-card h4 { font: normal 19px/1.2 Georgia, serif; margin: 0; }
#list .ig-kind { font: 600 12.5px/1.4 system-ui, Arial, sans-serif; color: var(--c, var(--gold)); }
#list .ig-text { font: 14px/1.4 Georgia, serif; margin: 7px 0 0; max-width: none; color: #ffcfae; text-shadow: none; }
#list .ig-note { font: 13px/1.4 system-ui, Arial, sans-serif; margin: 7px 0 0; max-width: none; color: #c9bfae; text-shadow: none; }
#list .ig-rows { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 4px 14px; margin: 9px 0 0; font: 14px/1.35 system-ui, Arial, sans-serif; font-variant-numeric: tabular-nums; }
#list .ig-rows > * { display: contents; }
#list .ig-rows b { font-weight: 600; text-align: right; }
#list .ig-up { color: #9bd48c; text-align: right; } #list .ig-down { color: #ff9c86; text-align: right; } #list .ig-same { color: #a89f90; text-align: right; }
#list .ig-acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
#list .ig-acts button, #list .ig-all { flex: 1 1 130px; align-items: center; justify-content: center; text-align: center; font-weight: 600; font-size: 14px; padding: 10px 12px; }
#list .ig-all { display: block; width: 100%; margin-top: 10px; }
#list .ig-go { background: #e9c898; color: #221410; }
#list button.ig-sure { background: #7c2d1f; border-color: #ff9c86; color: #fff; }
#list button:disabled { background: #10191c; color: #b3a99a; border-color: #eed6a333; cursor: default; }
#list .ig-pips { display: flex; gap: 4px; margin-top: 6px; } #list .ig-pips i { width: 26px; height: 5px; border-radius: 1px; background: #3a3a35; } #list .ig-pips i.on { background: var(--gold); }
#list .ig-arms { display: grid; grid-template-columns: 1fr; gap: 6px; }
#list .ig-arm { flex-direction: row !important; justify-content: space-between !important; align-items: center; gap: 12px !important; padding: 9px 13px !important; } #list .ig-arm strong { font-size: 16px; } #list .ig-arm span { margin: 0; flex: none; }
`;
const el = (tag, cls = "", text = "") => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== "") e.textContent = text; return e; };
const s2 = (n, one, many = one + "s") => n + " " + (n === 1 ? one : many);
const price = (scrap, ember) => scrap + " scrap" + (ember ? " and " + s2(ember, "ember") : "");
function icon(slot) { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS("http://www.w3.org/2000/svg", "path"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", ICONS[slot]); p.setAttribute("fill-rule", "evenodd"); s.append(p); return s; }

export function createItems(ctx) {
  const { P } = ctx, arms = [...ctx.guns, ...ctx.blades];
  for(const g of ctx.guns)if(g.from)BENCH[g.id]=BENCH[g.from];
  const show = (key, n) => "+" + n + STATS[key].unit;

  /* ---------- state. Read P.items each time: the proving ground swaps it ---------- */
  const good = new WeakSet(); let sums = null, sumsOf = null;
  function state() { if (!good.has(P.items)) { P.items = load(P.items); good.add(P.items); sums = null; } return P.items; }
  try { state(); } catch { P.items = load(null); good.add(P.items); }
  function worth(it) { return { scrap: WORTH[it.rarity], ember: it.rarity === 4 ? 1 : 0 }; }
  function deposit(o = {}) { const S = state(); S.scrap = Math.min(MAXED, S.scrap + whole(o?.scrap, 0, MAXED)); S.ember = Math.min(MAXED, S.ember + whole(o?.ember, 0, MAXED)); }
  function give(o) { deposit(o); ctx.save(); const S = state(); return { scrap: S.scrap, ember: S.ember }; }

  /* ---------- items ---------- */
  function roll(o = {}) {
    o = plain(o) ? o : {}; const S = state(), luck = num(o.luck, 0, 3), slot = has(SLOTS, o.slot) ? o.slot : pick(Object.keys(SLOTS));
    let rarity = 0; if (Number.isInteger(o.rarity) && RARITY[o.rarity]) rarity = o.rarity;
    else { const w = [46, 30, 16, 7, 1].map((n, i) => n * (1 + luck) ** i); let r = Math.random() * w.reduce((a, b) => a + b); while (rarity < 4 && (r -= w[rarity]) > 0) rarity++; }
    let unique = typeof o.unique === "string" && has(UNIQUES, o.unique) ? o.unique : null;
    if (!unique && rarity === 4 && Math.random() < 0.5) unique = pick(Object.keys(UNIQUES).filter((k) => !UNIQUES[k].boss && UNIQUES[k].slot === slot));
    const U = unique && UNIQUES[unique], where = U ? U.slot : slot, kind = KINDS[where], main = U ? U.main : pick(kind.main); if (U) rarity = 4;
    const size = (k, part) => Math.max(1, Math.round(STATS[k].main[rarity] * part * ctx.r2(0.85, 1.15))), stats = [[main, size(main, 1)]], pool = Object.keys(STATS).filter((k) => k !== main);
    for (let i = 0; i < EXTRAS[rarity]; i++) { const k = pool.splice((Math.random() * pool.length) | 0, 1)[0]; stats.push([k, size(k, 0.5)]); }
    const base = pick(kind.names), name = U ? U.name : rarity < 2 ? base : STATS[main].who + " " + base[0].toLowerCase() + base.slice(1);
    return { id: "g" + (S.next++).toString(36), slot: where, rarity, name, stats, ...(unique && { unique }) };
  }
  const all = (S = state()) => [...Object.values(S.on), ...S.bag];
  function add(item) {
    const it = clean(item); if (!it) return false; const S = state();
    if (S.bag.length >= BAG) { give(worth(it)); return false; }
    while (!it.id || all(S).some((q) => q.id === it.id)) it.id = "g" + (S.next++).toString(36);
    S.bag.push(it); ctx.save(); return true;
  }
  function changed() { sums = null; ctx.save(); ctx.refit(); }
  function equip(id) { const S = state(), i = S.bag.findIndex((q) => q.id === id); if (i < 0) return false; const it = S.bag[i], old = S.on[it.slot]; S.bag.splice(i, 1, ...(old ? [old] : [])); S.on[it.slot] = it; changed(); return true; }
  function unequip(slot) { const S = state(); if (!has(S.on, slot) || S.bag.length >= BAG) return false; S.bag.push(S.on[slot]); delete S.on[slot]; changed(); return true; }
  /* only the bag is searched, so nothing worn can be lost */
  function salvage(id) { const S = state(), i = S.bag.findIndex((q) => q.id === id); if (i < 0) return null; const got = worth(S.bag.splice(i, 1)[0]); give(got); return got; }
  function salvageLow() { const S = state(), low = S.bag.filter((q) => q.rarity < 2), scrap = low.reduce((n, q) => n + WORTH[q.rarity], 0); S.bag = S.bag.filter((q) => q.rarity > 1); give({ scrap }); return { count: low.length, scrap }; }
  /* what changes if a takes the place of b (what is worn, unless given) */
  function compare(a, b = state().on[a?.slot]) { const A = new Map(a?.stats), B = new Map(b?.stats); return [...new Set([...A.keys(), ...B.keys()])].map((key) => { const to = A.get(key) || 0, from = B.get(key) || 0; return { key, name: STATS[key].name, unit: STATS[key].unit, from, to, diff: to - from }; }); }

  /* what all worn gear adds up to, never above the caps */
  function total() {
    const S = state(); if (sums && sumsOf === S) return sums; sumsOf = S; sums = { uniques: new Set() }; for (const k in STATS) sums[k] = 0;
    for (const it of Object.values(S.on)) { for (const [k, n] of it.stats) sums[k] += n; if (it.unique) sums.uniques.add(it.unique); }
    for (const k in STATS) sums[k] = Math.min(STATS[k].cap, sums[k]); return sums;
  }
  const wears = (u) => total().uniques.has(u);

  /* ---------- workbench ---------- */
  const level = (id) => state().bench[id] || 0;
  const cost = (n) => (n >= 0 && n < TOP ? { scrap: COST[n], ember: EMBERS[n] } : null);
  /* a weapon's own numbers at some level, before gear and skills */
  function numbers(id, n = level(id)) {
    const g = arms.find((q) => q.id === id), B = BENCH[id]; if (!g || !B) return null; const o = { damage: Math.round(g.damage * (g.pellets || 1) * (1 + B.damage * n)) };
    if (B.reload) o.reload = +(g.reload * (1 - B.reload * n)).toFixed(2); if (B.shots) o.cap = g.cap + B.shots[n]; return o;
  }
  function upgrade(id) {
    const g = arms.find((q) => q.id === id); if (!g || !has(BENCH, id) || !ctx.owns(g)) return false; const S = state(), n = level(id), c = cost(n);
    if (!c || S.scrap < c.scrap || S.ember < c.ember) return false;
    S.scrap -= c.scrap; S.ember -= c.ember; S.bench[id] = n + 1; changed(); ctx.run("upgrade", id, n + 1); return true;
  }

  /* ---------- in play ---------- */
  let saved = false, grace = 0, quick = 0, hurry = 0, belt = 0, lamp = 0, bursts = [];
  const reset = () => { saved = false; grace = quick = hurry = belt = lamp = 0; bursts = []; };
  const low = () => ctx.player && ctx.player.hp < ctx.player.max * 0.35;
  /* the weapon behind a hit. Anything else, such as a pet or a burst, gets nothing from gear */
  function source(how) { return how === "blade" || how === "star" ? ctx.blade?.id : how === "judgment" ? "judgment" : how === "ray" ? "raygun" : how === undefined ? ctx.gun?.id : null; }
  const filters = {
    dealt(n, a, o = {}) {
      const id = source(o.how); if (!id) return n; const t = total(), B = BENCH[id], sword = o.how === "blade" || o.how === "star";
      n *= (1 + (B ? B.damage * level(id) : 0)) * (1 + (sword ? t.blade : t.gun) / 100); if (!sword && o.k === "head") n *= 1 + t.head / 100;
      if (sword && a?.stun > 0 && wears("breaker")) n *= 1.2;
      return wears("lastletter") && low() ? n * 1.25 : n;
    },
    taken: (n) => (grace > 0 ? 0 : n * (1 - total().guard / 100) * (wears("ironskin") && low() ? .75 : 1)),
    maxHp: (n) => n + total().hp,
    xp: (n) => n * (1 + total().xp / 100),
    regen: (n) => n * (1 + total().regen / 100),
    speed: (n) => n * (1 + total().speed / 100) * (hurry > 0 ? 1.2 : 1),
    reload: (n, g) => n * (1 - (BENCH[g?.id]?.reload || 0) * level(g?.id)) * (1 - total().reload / 100) * (quick > 0 ? 0.6 : 1),
    /* a musket has one shot and a coach gun two, whatever you wear */
    cap(n, g) { const s = BENCH[g?.id]?.shots; return s ? Math.round((n + s[level(g.id)]) * (1 + total().clip / 100)) : n; },
  };
  function burst(p) {
    const at = p.clone().setY(1); ctx.FX.sparks(at, new T.Vector3(0, 1, 0), 26, [8, 3, 0.6], 6); ctx.FX.smoke(at, new T.Vector3(0, 1, 0), 0.8, [0.6, 0.36, 0.2]); ctx.SND.play("thud", ctx.volOf(p), ctx.panOf(p));
    for (const f of [...ctx.foes]) { const d = f.p.clone().sub(p).setY(0); if (f.hp <= 0 || d.length() > 3) continue; ctx.damage(f, 60 + ctx.wave * 6, { flat: 1, how: "ember", soft: 1, force: 5, i: 2, at: f.body.P[2].clone(), dir: d.lengthSq() > 1e-4 ? d.normalize() : new T.Vector3(0, 0, 1) }); }
  }

  /* ---------- panels ---------- */
  let chosen = null, sure = null, sureT = 0, arm = null;
  if (!document.getElementById("ig-css")) { const s = el("style"); s.id = "ig-css"; s.textContent = CSS; document.head.append(s); }
  const balance = () => { const S = state(); ctx.$("level").textContent = S.scrap + " scrap · " + s2(S.ember, "ember"); };
  /* redraw in place: keep the scroll and the keyboard focus where they were */
  function redraw(fn) { const box = ctx.$("list"), shelf = ctx.$("shelf"), y = shelf.scrollTop, key = document.activeElement?.dataset?.ig; fn(box); shelf.scrollTop = y; if (key) [...box.querySelectorAll("[data-ig]")].find((b) => b.dataset.ig === key)?.focus({ preventScroll: true }); }
  function button(cls, key, fn) { const b = el("button", cls); b.type = "button"; b.dataset.ig = key; b.onclick = fn; return b; }
  /* first tap asks, second tap within four seconds does it */
  function twoTap(key, label, ask, fn, draw) {
    const on = sure === key, b = button(on ? "ig-sure" : "", key, () => { clearTimeout(sureT); if (sure === key) { sure = null; fn(); } else { sure = key; sureT = setTimeout(() => { if (sure !== key) return; sure = null; if (b2()?.isConnected) redraw(draw); }, 4000); redraw(draw); } });
    const b2 = () => [...ctx.$("list").querySelectorAll("[data-ig]")].find((q) => q.dataset.ig === key); b.textContent = on ? ask : label; return b;
  }
  function rows(list) { const r = el("div", "ig-rows"); for (const [name, value, cls, diff] of list) { const line = el("div"); line.append(el("div", "", name), el("b", "", value), el("div", cls, diff)); r.append(line); } return r; }
  const change = (d, unit = "") => (d > 0 ? ["ig-up", "▲ " + d + unit] : d < 0 ? ["ig-down", "▼ " + -d + unit] : ["ig-same", "same"]);
  const stand = (slot, rarity, name) => ctx.showObj(gearModel(slot, rarity), name);

  function card(it, worn) {
    const c = el("div", "ig-card"), S = state(), old = S.on[it.slot], acts = el("div", "ig-acts"); c.style.setProperty("--c", COLORS[it.rarity]);
    c.append(el("h4", "", it.name), el("div", "ig-kind", RARITY[it.rarity] + " " + SLOTS[it.slot].toLowerCase() + (worn ? ", wearing" : "")));
    if (it.unique) c.append(el("p", "ig-text", UNIQUES[it.unique].text));
    if (worn) c.append(rows(it.stats.map(([k, n]) => [STATS[k].name, show(k, n), "", ""])));
    else {
      c.append(rows(compare(it).map((q) => [q.name, q.to ? "+" + q.to + q.unit : "none", ...change(q.diff, q.unit)])));
      c.append(el("p", "ig-note", old ? "Arrows compare it with your " + old.name + "." + (old.unique ? " You would lose: " + UNIQUES[old.unique].text : "") : "You wear nothing in this slot."));
    }
    if (worn) { const b = button("", "off", () => { if (unequip(it.slot)) { ctx.SND.play("click"); redraw(gear); } }); b.textContent = S.bag.length >= BAG ? "Bag is full" : "Take off"; b.disabled = S.bag.length >= BAG; acts.append(b); }
    else {
      const b = button("ig-go", "on", () => { if (equip(it.id)) { ctx.SND.play("click"); redraw(gear); } }), w = worth(it), what = "Salvage for " + price(w.scrap, w.ember), go = () => { salvage(it.id); chosen = null; ctx.SND.play("ram"); redraw(gear); }; b.textContent = "Equip"; acts.append(b);
      if (it.rarity > 2) acts.append(twoTap("salvage", what, "Tap again to salvage", go, gear)); else { const q = button("", "salvage", go); q.textContent = what; acts.append(q); }
    }
    c.append(acts); return c;
  }
  // Boss trophies are account unlocks. A full bag leaves a claim pending.
  const trophies = Object.entries(UNIQUES).filter(([,u]) => u.boss);
  function earn(role) {
    if (ctx.inTrial() || !trophies.some(([,u]) => u.boss === role)) return;
    if (!plain(P.trophies)) P.trophies = {};
    if (P.trophies[role]) return;
    P.trophies[role] = 1;
    ctx.save();
    ctx.afterInRun(1700, () => ctx.notify("Boss relic unlocked · Claim it in Gear", 2.6));
  }
  function relics(box) {
    box.append(el("h3", "", "Boss relics"));
    for (const [key,u] of trophies) {
      const status = P.trophies?.[u.boss], full = state().bag.length >= BAG;
      const buttonText = !status ? "Defeat " + ctx.BOSS[u.boss] : status === 2 ? "Claimed" : full ? "Make room in your bag" : "Claim relic";
      const b = button("ig-arm", "claim-"+key, () => {
        if (ctx.inTrial() || P.trophies?.[u.boss] !== 1 || state().bag.length >= BAG) return;
        const it = roll({unique:key});
        P.trophies[u.boss] = 2;
        add(it); chosen = it.id; ctx.SND.play("gain"); redraw(gear);
      });
      b.disabled = ctx.inTrial() || status !== 1 || full;
      b.append(el("strong","",u.name),el("span","",buttonText));
      box.append(b,el("p","ig-note",u.text));
    }
  }
  function gear(box) {
    const S = state(), sorted = [...S.bag].sort((a, b) => b.rarity - a.rarity || Object.keys(SLOTS).indexOf(a.slot) - Object.keys(SLOTS).indexOf(b.slot) || b.stats[0][1] - a.stats[0][1]);
    if (!has(SLOTS, chosen) && !all(S).some((q) => q.id === chosen)) chosen = Object.values(S.on)[0]?.id || sorted[0]?.id || "hat";
    if (has(SLOTS, chosen) && S.on[chosen]) chosen = S.on[chosen].id;
    const it = all(S).find((q) => q.id === chosen), tap = (id) => () => { chosen = id; sure = null; redraw(gear); };
    balance(); ctx.$("progress").textContent = "Wear one piece in each slot. Claim boss relics below your bag."; box.replaceChildren();
    const worn = el("div", "ig-worn"); box.append(el("h3", "", "Wearing"), worn);
    for (const slot in SLOTS) { const q = S.on[slot], b = button("ig-tile" + (q ? "" : " ig-none"), "slot-" + slot, tap(q ? q.id : slot)); b.style.setProperty("--c", q ? COLORS[q.rarity] : "#a89f90"); b.setAttribute("aria-pressed", String(chosen === (q ? q.id : slot))); b.setAttribute("aria-label", SLOTS[slot] + ", " + (q ? q.name + ", " + RARITY[q.rarity] : "empty")); b.append(icon(slot), el("span", "", SLOTS[slot])); worn.append(b); }
    if (it && S.on[it.slot] === it) box.append(card(it, true));
    else if (!it) { const c = el("div", "ig-card"); c.append(el("h4", "", "No " + SLOTS[chosen].toLowerCase()), el("p", "ig-note", S.bag.some((q) => q.slot === chosen) ? "Pick one from your bag below." : "Enemies and chests drop gear. What you find goes in your bag.")); box.append(c); }
    const t = total(), sum = Object.keys(STATS).filter((k) => t[k]).map((k) => STATS[k].name.toLowerCase() + " " + show(k, t[k]) + (t[k] >= STATS[k].cap ? " (the most)" : "")); if (sum.length) box.append(el("p", "ig-note", "All worn gear: " + sum.join(", ") + "."));
    const bag = el("div", "ig-bag"); box.append(el("h3", "", "Bag, " + S.bag.length + " of " + BAG), bag);
    for (const q of sorted) { const b = button("ig-tile", "bag-" + q.id, tap(q.id)); b.style.setProperty("--c", COLORS[q.rarity]); b.setAttribute("aria-pressed", String(q.id === chosen)); b.setAttribute("aria-label", q.name + ", " + RARITY[q.rarity] + " " + SLOTS[q.slot].toLowerCase()); b.append(icon(q.slot), el("strong", "", q.name), el("span", "", RARITY[q.rarity])); bag.append(b); if (q === it) bag.append(card(q, false)); }
    if (!sorted.length) box.append(el("p", "ig-note", "Your bag is empty.")); else if (S.bag.length >= BAG) box.append(el("p", "ig-note", "Your bag is full. New finds turn into scrap."));
    const junk = sorted.filter((q) => q.rarity < 2);
    if (junk.length) { const b = twoTap("low", "Salvage all Worn and Sturdy", "Tap again: " + s2(junk.length, "piece") + " for " + junk.reduce((n, q) => n + WORTH[q.rarity], 0) + " scrap", () => { salvageLow(); ctx.SND.play("ram"); redraw(gear); }, gear); b.classList.add("ig-all"); box.append(b); }
    relics(box);
    if (it) stand(it.slot, it.rarity, it.name); else stand(chosen, 0, SLOTS[chosen]);
  }

  function bench(box) {
    const S = state(), own = arms.filter((g) => ctx.owns(g)), rest = arms.filter((g) => !ctx.owns(g)); if (!own.some((g) => g.id === arm)) arm = ctx.guns[P.gun]?.id; if (!own.some((g) => g.id === arm)) arm = own[0].id;
    balance(); ctx.$("progress").textContent = "Spend scrap to improve a weapon for good. The last two levels also need embers."; box.replaceChildren();
    const list = el("div", "ig-arms"); box.append(el("h3", "", "Your weapons"), list);
    for (const g of own) {
      const n = level(g.id);
      if (g.id !== arm) { const b = button("ig-arm", "arm-" + g.id, () => { arm = g.id; redraw(bench); }); b.append(el("strong", "", g.name), el("span", "", n ? n === TOP ? "Level 5, finished" : "Level " + n + " of " + TOP : "Not improved")); list.append(b); continue; }
      const c = el("div", "ig-card"), a = numbers(g.id, n), z = n < TOP ? numbers(g.id, n + 1) : null, pips = el("div", "ig-pips"), unit = g.beam ? "Damage a second" : g.pellets ? "Damage, all " + g.pellets + " pellets" : "Damage";
      for (let i = 0; i < TOP; i++) pips.append(el("i", i < n ? "on" : "")); pips.setAttribute("aria-hidden", "true");
      const row = (name, k, u = "") => [name, z ? a[k] + u + " → " + z[k] + u : a[k] + u, ...(z ? (k === "reload" ? ["ig-up", "▼ " + +(a[k] - z[k]).toFixed(2) + u] : change(z[k] - a[k], u)) : ["", ""])];
      c.append(el("h4", "", g.name), el("div", "ig-kind", "Level " + n + " of " + TOP), pips, rows([row(unit, "damage"), ...(a.cap ? [row("Shots", "cap")] : []), ...(a.reload ? [row(g.beam ? "Cooling when too hot" : "Reload", "reload", "s")] : [])]), el("p", "ig-note", (z ? "Now, and after level " + (n + 1) + ". " : "Fully improved. ") + "Gear and skills add to this."));
      if (z) { const p = cost(n), b = button("ig-go", "up", () => { if (upgrade(g.id)) { ctx.SND.play("gain"); redraw(bench); } }), acts = el("div", "ig-acts"), miss = [Math.max(0, p.scrap - S.scrap), Math.max(0, p.ember - S.ember)]; b.disabled = !!(miss[0] || miss[1]); b.textContent = "Improve for " + price(p.scrap, p.ember); acts.append(b); c.append(acts); if (b.disabled) c.append(el("p", "ig-note", "You need " + [miss[0] && miss[0] + " more scrap", miss[1] && s2(miss[1], "more ember")].filter(Boolean).join(" and ") + ".")); }
      if(ctx.guns.includes(g)){
        const fittings=(P.attachments??={})[g.id]??={};
        for(const [key,label] of [["sight","Sight · tighter grouping"],["grip","Grip · reduced recoil"]]){
          const rank=fittings[key]||0,price=8*(rank+1);
          const b=button("ig-go",key,()=>{if(rank>=3||S.scrap<price)return;S.scrap-=price;fittings[key]=rank+1;changed();redraw(bench)});
          b.textContent=label+" · "+rank+"/3"+(rank<3?" · "+price+" scrap":"");b.disabled=rank>=3||S.scrap<price;c.append(b);
        }
      }
      list.append(c);
    }
    if (rest.length) { const l = el("div", "ig-arms"); box.append(el("h3", "", "Not yours yet"), l); for (const g of rest) { const b = button("ig-arm", "", null); b.disabled = true; b.append(el("strong", "", g.name), el("span", "", g.unlock || "Unlocks at " + g.xp + " XP")); l.append(b); } }
    const o = ctx.weapon(arm); o.userData.u.uGlow.value = 1.3; ctx.showObj(o, arms.find((g) => g.id === arm).name);
  }

  return {
    spend(n){const s=state();if(s.scrap<n)return false;s.scrap-=n;ctx.save();return true},
    give, roll, add, equip, unequip, salvage, salvageLow, compare, improve: upgrade, level, cost, numbers, total, worth,
    color: (r) => COLORS[r] || COLORS[0], label: (r) => RARITY[r] || RARITY[0], model: gearModel, slots: { ...SLOTS }, uniques: Object.keys(UNIQUES), size: BAG,
    get balance() { const S = state(); return { scrap: S.scrap, ember: S.ember }; }, get bag() { return state().bag; }, get worn() { return state().on; },
    filters,
    start: reset, clear: reset, waveStart() { saved = false; },
    tick(dt) { grace = Math.max(0, grace - dt); quick = Math.max(0, quick - dt); hurry = Math.max(0, hurry - dt); if (bursts.length) { const l = bursts; bursts = []; l.forEach(burst); } },
    hurt() {
      const p = ctx.player; if (wears("longroad")) hurry = 3;
      if (p.hp <= 0 && !saved && wears("sunrise")) { saved = true; grace = 1.5; p.hp = p.max * 0.25; ctx.notify("Second Sunrise\nNot today.", 2.5); ctx.FX.sparks(p.p.clone().setY(1.6), new T.Vector3(0, 1, 0), 30, [9, 4, 1], 5); }
    },
    kill(a, { how, k, by } = {}) {
      if (a.big || a.R?.boss) earn(a.role);
      if (!by || how === "ember" || !ctx.player) return; const t = total(); if (t.steal && ctx.player.hp > 0) ctx.heal(t.steal);
      if (k === "head" && wears("marksman") && ctx.player.hp > 0) ctx.heal(8);
      if ((how === "blade" || how === "star") && wears("hymn")) ctx.stamina(30);
      if (k === "head" && source(how) && how !== "blade" && how !== "star" && wears("quickash")) quick = 5;
      if (wears("bottomless") && ++belt % 12 === 0) { ctx.refill(); ctx.notify("The Bottomless Belt fills your guns.", 1.6); }
      if (wears("lantern") && ++lamp % 4 === 0) bursts.push(a.p.clone());
    },
    panel: [{ id: "gear", label: "Gear", render: (box) => { sure = null; gear(box); } }, { id: "bench", label: "Workbench", render: bench }],
  };
}
