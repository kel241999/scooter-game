import { createCache } from "./outbreak-cache.js";
import { artillery } from "./ordnance.js";
/* loot: what the dead leave behind, strongboxes, and the small list of what you just picked up.
   Shapes and materials are made once and shared. Each kind of pickup is one instanced draw. */
import { hook } from "./engine.js";
import { roundedBox } from "./lib/rounded-box.js";

/* every number that decides how much, how often and how long */
const N = {
  // chances per kill. "extra" is one roll: at most one of the four per body
  scrap: { chance: 0.62, runner: 0.76, n: [2, 4] },
  extra: { powder: 0.07, tonic: 0.07, item: 0.045, ember: 0.018 },
  runner: 1.25, head: 1.35, headLuck: 0.15, // runners and headshots multiply the extra chances
  boss: { piles: 5, scrap: 5, ember: 1, items: 1, luck: 1 },
  wave: 10, // scrap for a cleared wave
  tonic: 25, tonicStamina: 60,
  noItem: 6, // scrap in place of gear when there is no item system
  // chests by tier 1, 2, 3
  chest: [
    { piles: 4, scrap: 3, ember: 0, items: 1, luck: 0.4, extra: "tonic" },
    { piles: 5, scrap: 4, ember: 1, items: 1, luck: 0.8, extra: "powder" },
    { piles: 6, scrap: 6, ember: 2, items: 2, luck: 1.2, extra: "tonic" },
  ],
  every: 3, near: 7, far: 16, openAt: 1.4, openFor: 0.5, chests: 4,
  life: 40, blink: 6, cap: 40, pull: 2.2, touch: 0.7, room: 0.38,
  feed: 4, feedFor: 3,
};
/* campaign strongboxes, all off the road: behind the cabin, behind the store, behind the barn. x, z, turn, tier */
const SPOTS = [[-17.3, 15.4, 1.3, 1], [17.0, 10.8, -1.7, 2], [-17.4, -12.6, 1.6, 2]];
/* the raised porches and their steps. You can walk there, but the boards would hide what lies on the ground. x0, x1, z0, z1 */
const PORCH = [[-8.6, -5.9, -0.8, 7.2], [5.9, 8.6, 4.4, 12.8], [6.1, 8.8, -13.0, -4.2], [-8.4, 8.4, -23, -20.2]];
const RARITY = ["#cfc6b4", "#8fbf86", "#7fabd8", "#b98ad6", "#e8a552"];
const NAMES = { scrap: "scrap", ember: "ember" };
const HALO = { scrap: [0.20, 0.13, 0.055], powder: [0.24, 0.15, 0.06], tonic: [0.045, 0.16, 0.095], ember: [0.60, 0.20, 0.04] };
const SIZE = { scrap: 1.15, ember: 1.15, powder: 1.2, tonic: 1.15, item: 1.05 };

const CSS = `
  .loot-line { transition: opacity 0.35s; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #f3dfb9; }
  .loot-line.ember { color: #ffab66; } .loot-line.tonic { color: #a5dcb6; } .loot-line.item { font-family: Georgia, serif; font-size: 14px; }
  #hud > .loot-radar { right: calc(74px + var(--r)); top: calc(10px + var(--t)); width: 78px; height: 78px; border-radius: 50%; overflow: hidden; }
  .loot-radar s { position: absolute; width: 7px; height: 7px; margin: -3.5px; background: #f3cf86; border: 1px solid #2a1c0c; transform: rotate(45deg); }
  @media (orientation: portrait) { #hud > .loot-radar { top: calc(66px + var(--t)); right: calc(14px + var(--r)); } }`;

/* ---------- shapes ----------
   one function for each model, each gives one geometry in metres, standing on y = 0. A mesh made in Blender can take the
   place of any of them: it needs position, normal, color and aS (metal, roughness, own light, stuff: 0 plain, 1 dyed cloth, 2 wood) */
function shapes(T) {
  const { PI, sin, cos } = Math, m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), nm = new T.Matrix3();
  const IRON = [[0.30, 0.285, 0.27], 1, 0.52, 0, 0], DARK = [[0.15, 0.142, 0.135], 1, 0.6, 0, 0], BRASS = [[0.72, 0.46, 0.17], 1, 0.36, 0, 0], LEAD = [[0.36, 0.355, 0.36], 1, 0.62, 0, 0], STRAP = [[0.13, 0.062, 0.03], 0, 0.7, 0, 0], ROPE = [[0.46, 0.33, 0.17], 0, 0.9, 0, 0];
  const wood = (k) => [[0.34 * k, 0.205 * k, 0.105 * k], 0, 0.82, 0, 2];
  function build() {
    const P = [], NO = [], C = [], S = [];
    const add = (g, [c, metal, rough, glow, stuff], at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1]) => {
      q.setFromEuler(e.set(...turn, "YXZ")); m4.compose(v.set(...at), q, new T.Vector3(...(size.length ? size : [size, size, size])));
      nm.getNormalMatrix(m4); const p = g.attributes.position, n = g.attributes.normal, I = g.index, count = I ? I.count : p.count;
      for (let k = 0; k < count; k++) { const i = I ? I.getX(k) : k; v.fromBufferAttribute(p, i).applyMatrix4(m4); P.push(v.x, v.y, v.z); const shade = typeof c === "function" ? c(v) : c; C.push(...shade); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); NO.push(v.x, v.y, v.z); S.push(metal, rough, glow, stuff); }
      g.dispose();
    };
    const box = (s, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) => add(new T.BoxGeometry(1, 1, 1), s, [x, y, z], [rx, ry, rz], [w, h, d]);
    const board = (s, x, y, z, w, h, d, rx = 0, soft = 0.009) => add(roundedBox(w, h, d, 1, soft), s, [x, y, z], [rx, 0, 0]);
    const rod = (s, r0, r1, l, at, turn, n = 10) => add(new T.CylinderGeometry(r1, r0, l, n), s, at, turn);
    const done = () => { const g = new T.BufferGeometry(); for (const [k, a, n] of [["position", P, 3], ["normal", NO, 3], ["color", C, 3], ["aS", S, 4]]) g.setAttribute(k, new T.Float32BufferAttribute(a, n)); return g; };
    return { add, box, board, rod, done };
  }
  /* a tube whose width follows r(t) along path(t), with a closed seam so the light runs round it */
  function tube(path, r, n, k) {
    const P = [], I = [], a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3(), s = new T.Vector3(), z = new T.Vector3(0, 0, 1);
    for (let i = 0; i <= n; i++) { const t = i / n; path(t, a); path(Math.min(1, t + 0.01), b); path(Math.max(0, t - 0.01), d); d.subVectors(b, d).normalize(); s.crossVectors(d, z).normalize(); const w = r(t); for (let j = 0; j < k; j++) { const u = (j / k) * 2 * PI; P.push(a.x + s.x * cos(u) * w, a.y + s.y * cos(u) * w, a.z + sin(u) * w); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const o = i * k + j, p = i * k + ((j + 1) % k); I.push(o, p, o + k, p, p + k, o + k); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }

  /* scrap: a cog, a few cartridges, a bent plate */
  function scrap() {
    const b = build(), round = (x, y, z, ry, rz = PI / 2) => { const c = cos(ry), s = sin(ry), l = 0.075, dx = -sin(rz) * c * l, dy = cos(rz) * l, dz = sin(rz) * s * l; b.rod(BRASS, 0.030, 0.028, 0.15, [x, y, z], [0, ry, rz], 9); b.rod(BRASS, 0.035, 0.035, 0.012, [x - dx, y - dy, z - dz], [0, ry, rz], 9); b.rod(LEAD, 0.026, 0.007, 0.055, [x + dx * 1.36, y + dy * 1.36, z + dz * 1.36], [0, ry, rz], 9); };
    b.add(new T.TorusGeometry(0.105, 0.030, 6, 18), IRON, [0.03, 0.085, -0.03], [1.12, 0.3, 0]); for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * PI, g = new T.BoxGeometry(0.036, 0.04, 0.05); g.translate(0, 0.146, 0).rotateZ(a); b.add(g, IRON, [0.03, 0.085, -0.03], [1.12, 0.3, 0]); }
    { const g = new T.BoxGeometry(0.2, 0.026, 0.03); b.add(g, IRON, [0.03, 0.085, -0.03], [1.12, 0.3, 0]); }
    round(-0.10, 0.034, 0.10, 0.35); round(0.09, 0.034, 0.13, -0.5); round(-0.02, 0.092, 0.10, 1.35, PI / 2 - 0.12); round(-0.13, 0.036, -0.06, 1.9); round(0.17, 0.036, 0.03, 1.2);
    b.box(IRON, -0.03, 0.018, 0.0, 0.26, 0.016, 0.16, 0.05, 0.6, 0.06); b.rod(DARK, 0.036, 0.036, 0.03, [0.0, 0.03, 0.20], [0.1, 0.4, 0], 6);
    return b.done();
  }
  /* ember: a hot shard broken out of black stone */
  function ember() {
    const b = build(), hot = (p) => { const k = Math.min(1, Math.max(0, (p.y - 0.05) / 0.36)); return [1, 0.11 + 0.20 * k, 0.012 + 0.04 * k]; };
    const shard = (w, h, at, turn) => { const g = new T.CylinderGeometry(w * 0.62, w, h, 5, 1).toNonIndexed(), t = new T.ConeGeometry(w * 0.62, h * 0.5, 5, 1).toNonIndexed(); g.computeVertexNormals(); t.translate(0, h * 0.75, 0); t.computeVertexNormals(); b.add(g, [hot, 0, 0.35, 1.25, 0], at, turn); b.add(t, [hot, 0, 0.35, 1.7, 0], at, turn); };
    shard(0.070, 0.20, [0, 0.16, 0], [0.08, 0.3, -0.10]); shard(0.042, 0.13, [0.075, 0.12, 0.03], [0.2, 0.9, -0.55]); shard(0.036, 0.11, [-0.065, 0.11, 0.035], [0.3, 0.2, 0.60]); shard(0.03, 0.09, [-0.01, 0.10, -0.075], [-0.6, 0.2, 0.1]);
    for (const [x, y, z, s] of [[0, 0.045, 0, 0.095], [0.08, 0.035, 0.03, 0.06], [-0.075, 0.035, 0.035, 0.065], [0, 0.035, -0.08, 0.06], [0.02, 0.03, 0.085, 0.05]]) { const g = new T.IcosahedronGeometry(s, 0); g.computeVertexNormals(); b.add(g, [[0.05, 0.042, 0.04], 0.1, 0.7, 0, 0], [x, y, z], [x * 30, y * 60, z * 20], [1.15, 0.72, 1]); }
    return b.done();
  }
  /* powder horn: a cow horn, brass at both ends, on a strap */
  function powder() {
    const b = build(), path = (t, o) => { const a = -0.55 + t * 2.0; return o.set(-0.17 * cos(a) * (1 + t * 0.15) + 0.06, 0.19 + 0.17 * sin(a), 0); };
    const bone = (p) => { const k = Math.min(1, Math.max(0, (p.y - 0.10) / 0.24)); return [0.72 - 0.52 * k, 0.56 - 0.46 * k, 0.36 - 0.31 * k]; };
    b.add(tube(path, (t) => 0.074 * (1 - t) ** 0.75 + 0.014, 16, 12), [bone, 0, 0.38, 0.03, 0]);
    const end = (t, r, l) => { const a = path(t, new T.Vector3()), d = path(t + 0.02, new T.Vector3()).sub(path(t - 0.02, new T.Vector3())); b.rod(BRASS, r, r, l, a.toArray(), [0, 0, Math.atan2(-d.x, d.y)], 14); };
    end(0, 0.081, 0.03); end(0.10, 0.076, 0.014); end(0.80, 0.036, 0.014); end(1, 0.022, 0.05);
    b.add(tube((t, o) => o.set(-0.09 + 0.27 * t + 0.02 * sin(t * PI), 0.10 + 0.24 * t - 0.17 * sin(t * PI), 0.055 * sin(t * PI)), () => 0.0085, 14, 6), STRAP);
    return b.done();
  }
  /* tonic: green glass, paper label, cork and wax */
  function tonic() {
    const b = build(), pts = [[0.001, 0], [0.072, 0], [0.082, 0.012], [0.082, 0.185], [0.076, 0.215], [0.034, 0.255], [0.029, 0.27], [0.029, 0.315], [0.037, 0.318], [0.037, 0.338], [0.026, 0.34]].map((p) => new T.Vector2(...p));
    b.add(new T.LatheGeometry(pts, 16), [(p) => { const k = p.y < 0.2 ? 1 : 0.6; return [0.015 * k, 0.15 * k, 0.075 * k]; }, 0, 0.12, 0.35, 0]);
    b.add(new T.CylinderGeometry(0.0835, 0.0835, 0.10, 16, 1, true), [[0.78, 0.68, 0.48], 0, 0.85, 0.10, 0], [0, 0.10, 0]); b.add(new T.CylinderGeometry(0.0842, 0.0842, 0.022, 16, 1, true), [[0.42, 0.06, 0.035], 0, 0.8, 0.10, 0], [0, 0.112, 0]);
    b.rod([[0.42, 0.26, 0.13], 0, 0.9, 0.05, 0], 0.024, 0.028, 0.05, [0, 0.355, 0], [0, 0, 0]); b.add(new T.TorusGeometry(0.031, 0.006, 5, 12), ROPE, [0, 0.292, 0], [PI / 2, 0, 0]);
    return b.done();
  }
  /* gear: a bedroll of dyed cloth, tied twice, with a knot */
  function gear() {
    const b = build(), CLOTH = [[0.62, 0.57, 0.50], 0, 0.85, 0.10, 1], fold = (p) => { const k = 0.8 + 0.2 * sin(p.x * 60 + p.y * 9); return [0.62 * k, 0.57 * k, 0.50 * k]; };
    b.add(tube((t, o) => o.set(-0.27 + 0.54 * t, 0.145, 0), (t) => { const x = Math.abs(t - 0.5) * 2, cord = Math.exp(-(((x - 0.56) / 0.09) ** 2)); return 0.142 * (1 - x ** 9 * 0.35) - 0.022 * cord + 0.004 * sin(t * 37); }, 34, 16), [fold, 0, 0.85, 0.10, 1]);
    for (const s of [-1, 1]) { b.add(new T.CircleGeometry(0.094, 16), [[0.22, 0.19, 0.16], 0, 0.9, 0.05, 1], [s * 0.2702, 0.145, 0], [0, (s * PI) / 2, 0]); for (const r of [0.032, 0.063, 0.091]) b.add(new T.TorusGeometry(r, 0.0135, 5, 16), CLOTH, [s * 0.272, 0.145, 0], [0, PI / 2, 0]); b.add(new T.TorusGeometry(0.128, 0.0125, 6, 20), STRAP, [s * 0.151, 0.145, 0], [0, PI / 2, 0]); b.box(BRASS, s * 0.151, 0.17, 0.13, 0.045, 0.042, 0.012, -0.2); }
    b.box(STRAP, 0, 0.288, 0, 0.29, 0.013, 0.028); b.add(new T.SphereGeometry(0.03, 8, 6), STRAP, [0, 0.30, 0]);
    return b.done();
  }
  /* a strongbox. The lid is its own piece and turns about the back edge */
  const W = 0.98, D = 0.58, H = 0.40, HI = [0, H, -D / 2];
  function strongbox(tier) {
    const M = tier === 3 ? BRASS : IRON, w = tier === 3 ? 0.62 : tier === 2 ? 0.86 : 1.05, a = build(), l = build(), tone = (i) => wood(w * [1, 0.82, 1.12, 0.9, 1.04][i % 5]);
    for (let i = 0; i < 3; i++) { const h = (H - 0.05) / 3, y = 0.05 + h * (i + 0.5); for (const s of [-1, 1]) { a.board(tone(i + (s > 0 ? 0 : 2)), 0, y, s * (D / 2 - 0.02), W - 0.02, h - 0.007, 0.04); a.board(tone(i + 1), s * (W / 2 - 0.02), y, 0, 0.04, h - 0.007, D - 0.08); } }
    a.box(wood(0.4), 0, 0.055, 0, W - 0.06, 0.03, D - 0.06); for (const s of [-1, 1]) a.box(wood(0.6), s * 0.34, 0.02, 0, 0.09, 0.045, D + 0.03);
    a.box([[1, 0.42, 0.10], 0, 0.9, 0.55, 0], 0, 0.16, 0, W - 0.1, 0.012, D - 0.1); // what glows inside
    for (const s of [-1, 1]) for (const t of [-1, 1]) { a.box(M, s * (W / 2 - 0.028), H / 2 + 0.02, t * (D / 2 + 0.004), 0.075, H - 0.03, 0.014); a.box(M, s * (W / 2 + 0.004), H / 2 + 0.02, t * (D / 2 - 0.028), 0.014, H - 0.03, 0.075); a.box(M, s * 0.23, H / 2 + 0.02, t * (D / 2 + 0.004), 0.055, H - 0.03, 0.012); for (const y of [0.09, H - 0.07]) { a.add(new T.SphereGeometry(0.0135, 6, 4), BRASS, [s * 0.23, y, t * (D / 2 + 0.011)]); a.add(new T.SphereGeometry(0.0135, 6, 4), BRASS, [s * (W / 2 - 0.028), y, t * (D / 2 + 0.012)]); } }
    for (const t of [-1, 1]) { a.board(M, 0, H - 0.012, t * (D / 2 - 0.01), W + 0.012, 0.03, 0.048); a.board(M, t * (W / 2 - 0.01), H - 0.012, 0, 0.048, 0.03, D); }
    for (const s of [-1, 1]) { a.add(new T.TorusGeometry(0.068, 0.013, 6, 12, PI), DARK, [s * (W / 2 + 0.022), 0.25, 0], [0, PI / 2, PI]); for (const t of [-1, 1]) a.box(DARK, s * (W / 2 + 0.014), 0.26, t * 0.068, 0.03, 0.045, 0.035); }
    a.board(BRASS, 0, H - 0.085, D / 2 + 0.012, 0.13, 0.15, 0.022); a.box(DARK, 0, H - 0.10, D / 2 + 0.022, 0.018, 0.05, 0.008);
    /* lid: five boards bent over an arch, measured from the hinge */
    const R = 0.42, half = Math.asin(D / 2 / R), arch = (u) => [R * cos(u) - R * cos(half) + 0.022, D / 2 + R * sin(u)];
    for (let i = 0; i < 5; i++) { const u = ((i - 2) / 2.5) * half, [y, z] = arch(u); l.board(tone(i + 1), 0, y, z, W, 0.038, ((2 * half * R) / 5) * 0.985, u); for (const x of [-W / 2 + 0.028, -0.23, 0.23, W / 2 - 0.028]) l.box(M, x, y + 0.022 * cos(u), z + 0.022 * sin(u), Math.abs(x) < 0.3 ? 0.055 : 0.075, 0.012, ((2 * half * R) / 5) * 1.05, u); }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const u = ((i - 2.5) / 3) * half, [y, z] = arch(u); l.box(wood(w * 0.7), s * (W / 2 - 0.02), y / 2, z, 0.036, y, ((2 * half * R) / 6) * 1.0); }
    for (const z of [0.012, D - 0.012]) l.board(M, 0, 0.016, z, W + 0.012, 0.03, 0.03); l.board(BRASS, 0, 0.0, D + 0.014, 0.07, 0.13, 0.022); l.add(new T.TorusGeometry(0.02, 0.007, 5, 10), DARK, [0, -0.045, D + 0.026]);
    return { body: a.done(), lid: l.done() };
  }
  return { G: { ...artillery(T,build,IRON,BRASS,wood,DARK), scrap: scrap(), ember: ember(), powder: powder(), tonic: tonic(), item: gear(), chest: [1, 2, 3].map(strongbox) }, HI };
}

/* one material for all of it: vertex colour, a little grain, and a thin rim so shapes read at night */
function skin(T, U) {
  return hook(new T.MeshStandardMaterial({ vertexColors: true }), "loot", (s) => {
    s.uniforms.uNight = U.night;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aS; attribute vec3 aTint; varying vec4 vS; varying vec3 vO,vTint;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvS=aS; vO=position; vTint=aTint;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec4 vS; varying vec3 vO,vTint; uniform float uNight,uTime;
      float lh(vec3 p){p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float ln(vec3 p){vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(lh(i),lh(i+vec3(1,0,0)),f.x),mix(lh(i+vec3(0,1,0)),lh(i+vec3(1,1,0)),f.x),f.y),mix(mix(lh(i+vec3(0,0,1)),lh(i+vec3(1,0,1)),f.x),mix(lh(i+vec3(0,1,1)),lh(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      float wear=ln(vO*vec3(34.)+7.)*.7+ln(vO*vec3(9.)+2.)*.3; float fine=smoothstep(.014,.004,length(fwidth(vO))); if(vS.w>1.5) diffuseColor.rgb*=.55+.75*mix(.5,ln(vO*vec3(7.,95.,95.)+3.),fine)*(.7+.6*ln(vO*vec3(3.,14.,14.)));
      else if(vS.w>.5) diffuseColor.rgb*=vTint*(.72+.5*wear); else diffuseColor.rgb*=.72+.5*wear;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=clamp(vS.y+(wear-.5)*.45*(.4+vS.y),.05,1.);").replace("#include <metalnessmap_fragment>", "float metalnessFactor=vS.x;")
      .replace("#include <emissivemap_fragment>", "{float f=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.4); totalEmissiveRadiance+=diffuseColor.rgb*(vS.z*(.92+.08*sin(uTime*2.6))+(.05+.08*uNight)*(1.-.2*vS.x))+(diffuseColor.rgb*.8+vec3(.05,.045,.035))*f*(.08+.17*uNight);}");
  });
}
/* the soft light under a pickup and the column over gear: one draw. aP: place and size, aC: colour and height, no height lies flat */
function halos(T, n) {
  const g = new T.InstancedBufferGeometry(), b = new T.PlaneGeometry(1, 1); g.index = b.index; g.setAttribute("position", b.attributes.position);
  const at = (k) => { const a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a; }, P = at("aP"), C = at("aC");
  const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    vertexShader: "attribute vec4 aP,aC; varying vec2 u; varying vec4 c; void main(){u=position.xy*2.; c=aC; vec3 p=aP.xyz; vec3 e=cameraPosition-p; float d=length(e); if(aC.a>0.){vec2 s=normalize(vec2(e.z,-e.x)); p.xz+=s*position.x*aP.w; p.y+=(position.y+.5)*aC.a;} else p.xz+=position.xy*aP.w; c.rgb*=smoothstep(.6,2.,d)*smoothstep(44.,16.,d); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}",
    fragmentShader: "varying vec2 u; varying vec4 c; void main(){float a; if(c.a>0.){float h=u.y*.5+.5; a=(exp(-u.x*u.x*6.)*.42+exp(-u.x*u.x*40.)*.22)*(1.-u.x*u.x)*pow(1.-h,1.6)*smoothstep(0.,.07,h);} else a=pow(max(0.,1.-length(u)),1.7); gl_FragColor=vec4(c.rgb*a,1.);}" }));
  m.frustumCulled = false; m.renderOrder = 4; let i = 0;
  return { m, begin() { i = 0; }, put(x, y, z, size, c, k, height = 0) { if (i >= n) return; P.setXYZW(i, x, y, z, size); C.setXYZW(i++, c[0] * k, c[1] * k, c[2] * k, height); }, end() { g.instanceCount = i; m.visible = i > 0; P.needsUpdate = C.needsUpdate = true; } };
}

export function createLoot(ctx) {
  const { T, scene, FX, SND, U, W, sys, r2, damp, clampf } = ctx, { sin, cos, hypot, min, max, abs, random, PI } = Math, V = ctx.V;
  const KINDS = ["scrap", "ember", "powder", "tonic", "item"], { G, HI } = shapes(T), mat = skin(T, U), root = new T.Group();
  const spare = 8, meshes = {}, halo = halos(T, (N.cap + spare + N.chests) * 2);
  for (const k of KINDS) { const m = new T.InstancedMesh(G[k], mat, N.cap + spare); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; root.add(m); meshes[k] = m; }
  const tints = new T.InstancedBufferAttribute(new Float32Array((N.cap + spare) * 3), 3); tints.setUsage(T.DynamicDrawUsage); G.item.setAttribute("aTint", tints);
  root.add(halo.m);
  const list = [], chests = [], inRange = () => ctx.mode === "range" || ctx.inTrial();
  document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));

  /* ---------- where things may lie ----------
     a grid of what can be walked to from where the player stands, made again when a wall goes away */
  const E = W.EDGE, C = 0.6, GX = Math.floor((E.x * 2) / C) + 1, GZ = Math.floor((E.z1 - E.z0) / C) + 1, open = new Uint8Array(GX * GZ), stack = new Int32Array(GX * GZ); let gridOf = "", cells = 0;
  const cell = (x, z) => clampf(Math.round((z - E.z0) / C), 0, GZ - 1) * GX + clampf(Math.round((x + E.x) / C), 0, GX - 1), cellX = (k) => (k % GX) * C - E.x, cellZ = (k) => ((k / GX) | 0) * C + E.z0;
  const porch = (x, z) => PORCH.some(([a, b, c, d]) => x > a && x < b && z > c && z < d);
  function flood() {
    const p = ctx.player.p, key = W.walls.length + "/" + W.posts.length; if (key === gridOf && (open[cell(p.x, p.z)] === 2 || W.block(p.x, p.z, N.room))) return;
    gridOf = key; for (let k = 0; k < open.length; k++) open[k] = W.block(cellX(k), cellZ(k), N.room) ? 0 : 1;
    let from = -1, best = 1e9; for (let k = 0; k < open.length; k++) if (open[k]) { const d = hypot(cellX(k) - p.x, cellZ(k) - p.z); if (d < best) { best = d; from = k; } }
    cells = 0; if (from < 0) return; open[from] = 2; stack[cells++] = from;
    for (let h = 0; h < cells; h++) { const k = stack[h], i = k % GX; if (i > 0 && open[k - 1] === 1) { open[k - 1] = 2; stack[cells++] = k - 1; } if (i < GX - 1 && open[k + 1] === 1) { open[k + 1] = 2; stack[cells++] = k + 1; } if (k >= GX && open[k - GX] === 1) { open[k - GX] = 2; stack[cells++] = k - GX; } if (k + GX < open.length && open[k + GX] === 1) { open[k + GX] = 2; stack[cells++] = k + GX; } }
  }
  const free = (x, z, r = N.room) => !W.block(x, z, r) && open[cell(x, z)] === 2 && !porch(x, z);
  /* the free place nearest to x, z */
  function spot(x, z, r = N.room) {
    flood(); if (free(x, z, r)) return [x, z]; let best = 1e9, at = null;
    for (let h = 0; h < cells; h++) { const u = cellX(stack[h]), v = cellZ(stack[h]), d = (u - x) ** 2 + (v - z) ** 2; if (d < best && free(u, v, r)) { best = d; at = [u, v]; } }
    return at || [ctx.player.p.x, ctx.player.p.z];
  }
  const pa = V(), pb = V();
  function landing(x, z, near, far) {
    flood(); let any = null;
    for (let i = 0; i < 14; i++) { const a = random() * PI * 2, d = r2(near, far), u = x + cos(a) * d, v = z + sin(a) * d; if (!free(u, v) || !W.clear(pa.set(x, 0, z), pb.set(u, 0, v), 0.4)) continue; any ||= [u, v]; if (!list.some((p) => (p.tx - u) ** 2 + (p.tz - v) ** 2 < 0.27)) return [u, v]; }
    return any || spot(x, z);
  }

  /* ---------- pickups ---------- */
  const tintOf = (rarity) => { let css; try { css = sys.items?.color?.(rarity); } catch { /* fall back */ } return new T.Color(css || RARITY[clampf(rarity | 0, 0, 4)]); };
  const cssOf = (rarity) => sys.items?.color?.(rarity) || RARITY[clampf(rarity | 0, 0, 4)];
  const total = (p) => (p.n > 1 && p.kind === "scrap" ? min(1.35, 0.92 + p.n * 0.03) : 1);
  function remove(p) { p.live = false; const i = list.indexOf(p); if (i >= 0) list.splice(i, 1); }
  /* over the cap: scrap joins other scrap, supplies go first, gear goes straight to the player. Nothing of value is lost */
  function makeRoom(kind, pos, n) {
    if (list.length < N.cap) return null;
    let near = null, d = 1e9; for (const p of list) if (p.kind === "scrap" && !p.pulled) { const q = p.p.distanceToSquared(pos); if (q < d) { d = q; near = p; } }
    if (kind === "scrap" && near) { near.n += n; near.t = max(near.t, N.life * 0.6); return near; }
    const old = list.filter((p) => p.kind === "scrap" && p !== near)[0]; if (old && near) { near.n += old.n; remove(old); return null; }
    const supply = list.find((p) => p.kind === "powder" || p.kind === "tonic"); if (supply) remove(supply); else take(list[0]);
    return null;
  }
  /* opts: n how many, item or luck for gear, from the height it starts at, near and far how wide it lands, wait seconds before it shows */
  function drop(kind, pos, o = {}) {
    if (inRange() || !KINDS.includes(kind) || !ctx.player || !pos) return null;
    let item = null, n = max(1, Math.round(o.n ?? 1));
    if (kind === "item") { item = o.item || sys.items?.roll?.({ luck: o.luck || 0, slot: o.slot }) || null; if (!item) { kind = "scrap"; n = N.noItem; } }
    const merged = makeRoom(kind, pos, n); if (merged) return merged;
    const [tx, tz] = landing(pos.x, pos.z, o.near ?? 0.5, o.far ?? 1.1), rarity = item?.rarity | 0, color = item ? tintOf(rarity) : null;
    const p = { kind, n, item, live: true, landed: false, pulled: false, p: V(pos.x, o.from ?? 0.9, pos.z), sx: pos.x, sz: pos.z, sy: o.from ?? 0.9, tx, tz, up: r2(0.55, 0.95), age: -(o.wait || 0), t: N.life, spin: random() * 6.28, seed: random() * 9, look: 0, seen: true, near: false, speed: 0, rarity, color, halo: color ? [color.r * 0.36 + 0.04, color.g * 0.36 + 0.035, color.b * 0.36 + 0.03] : HALO[kind] };
    list.push(p); return p;
  }
  function give(kind, n, item) {
    const items = sys.items;
    if (kind === "scrap" && doubleScrap > 0) n *= 2;
    if (kind === "scrap" || kind === "ember") { items?.give?.({ [kind]: n }); feed(kind, NAMES[kind], n); if (kind === "ember") SND.play("star", 0.2); else tick_("click", 0.35); }
    else if (kind === "powder") { ctx.refill(); feed(kind, "Powder horn, guns loaded"); SND.play("ram", 0.8); }
    else if (kind === "tonic") { const was = ctx.player.hp; ctx.heal(N.tonic); ctx.stamina(N.tonicStamina); const got = Math.round(ctx.player.hp - was); feed(kind, got > 0 ? "Tonic, +" + got + " health" : "Tonic, second wind"); SND.play("gain", 0.4); }
    else { const kept = items?.add?.(item); feed("item", (item.name || "Gear") + (kept === false ? ", bag full: scrapped" : ""), 0, cssOf(item.rarity)); SND.play("gain", 0.7); if (item.rarity > 2) SND.play("star", 0.25); }
    ctx.run("loot", kind, item || { n });
  }
  let clickT = 0; const tick_ = (k, v) => { if (clickT <= 0) { clickT = 0.05; SND.play(k, v); } };
  function take(p) { if (!p?.live || !ctx.player) return false; remove(p); give(p.kind, p.n, p.item); return true; }
  function collectAll() { for (const p of list) { p.pulled = true; p.age = max(p.age, 0); } }
  function nearest(pos, maxDist = Infinity) { let b = null, d = maxDist; for (const p of list) if (p.landed && !p.pulled) { const q = hypot(p.p.x - pos.x, p.p.z - pos.z); if (q <= d) { d = q; b = p; } } return b; }
  const AIR = 0.50, HOP = 0.26, SKIP = 0.16;
  function move(p, dt) {
    p.age += dt; if (p.age < 0) return; const me = ctx.player.p;
    if (p.pulled) { /* flies to the player, faster and faster, so nothing takes long however far it lay */
      p.speed += dt * 24; const x = me.x - p.p.x, z = me.z - p.p.z, d = hypot(x, z), s = min(d, (4 + p.speed) * dt); if (d > 0.001) { p.p.x += (x / d) * s; p.p.z += (z / d) * s; } p.p.y = damp(p.p.y, 0.85, 7, dt); if (d < 0.45) take(p); return; }
    if (!p.landed) { /* one arc and two small bounces, always ending on the chosen spot */
      const t = p.age, u = min(1, t / (AIR + HOP + SKIP)), k = 1 - (1 - u) ** 1.8; p.p.x = p.sx + (p.tx - p.sx) * k; p.p.z = p.sz + (p.tz - p.sz) * k;
      if (t < AIR) { const q = t / AIR; p.p.y = p.sy * (1 - q * q) + 4 * p.up * q * (1 - q); } else if (t < AIR + HOP) { const q = (t - AIR) / HOP; p.p.y = 0.62 * q * (1 - q); if (!p.hit) { p.hit = true; if (p.kind !== "tonic") tick_("click", 0.16 * ctx.volOf(p.p)); FX.puff({ x: p.p.x, y: 0.05, z: p.p.z, s: 0.10, gs: 0.5, a: 0.13, life: 0.6, vy: 0.2, c: [0.42, 0.33, 0.25] }); } } else { const q = min(1, (t - AIR - HOP) / SKIP); p.p.y = 0.2 * q * (1 - q); }
      if (u >= 1) { p.landed = true; p.p.set(p.tx, 0, p.tz); } return; }
    if ((p.t -= dt) <= 0) { remove(p); return; }
    const d = hypot(me.x - p.p.x, me.z - p.p.z); if (d < N.touch) { take(p); return; }
    if (d < N.pull) { if ((p.look -= dt) <= 0) { p.look = 0.15; if (W.clear(p.p, me, 0.5)) p.pulled = true; } }
    if ((p.kind === "ember" || p.rarity > 2) && random() < dt * 2.5) FX.puff({ x: p.p.x + r2(-0.15, 0.15), y: r2(0.1, 0.4), z: p.p.z + r2(-0.15, 0.15), kind: 1, c: p.color ? [p.color.r * 2, p.color.g * 2, p.color.b * 2] : [3, 1.1, 0.2], s: r2(0.012, 0.028), vy: r2(0.2, 0.6), vx: r2(-0.1, 0.1), vz: r2(-0.1, 0.1), life: r2(0.6, 1.3), g: -0.1 });
  }

  /* ---------- strongboxes ---------- */
  function chest(pos, tier = 1, yaw) {
    if (inRange() || !ctx.player || !pos) return null; tier = clampf(Math.round(tier), 1, 3);
    while (chests.length >= N.chests) { const i = max(0, chests.findIndex((c) => c.opened)); chests.splice(i, 1)[0].g.removeFromParent(); }
    const [x, z] = spot(pos.x, pos.z, 0.6), g = new T.Group(), k = G.chest[tier - 1], body = new T.Mesh(k.body, mat), lid = new T.Mesh(k.lid, mat); lid.position.set(...HI); for (const m of [body, lid]) { m.castShadow = m.receiveShadow = true; g.add(m); }
    g.position.set(x, 0, z); g.rotation.y = yaw ?? Math.atan2(ctx.player.p.x - x, ctx.player.p.z - z) + r2(-0.3, 0.3); root.add(g); scene.add(root);
    const c = { p: V(x, 0, z), tier, g, lid, stay: 0, opened: false, a: 0, v: 0 }; chests.push(c); return c;
  }
  let doubleScrap = 0, bank=0, grave=null;
  function leaveScrap() {
    if(inRange() || !sys.items?.balance) return;
    const loss=Math.floor((sys.items.balance.scrap-bank)/2);
    if(loss<=0)return;
    const p=ctx.player.p, old=grave?.n||0;
    const records=ctx.P.graves ||= {};
    records[ctx.mode]={x:p.x,z:p.z,n:loss+old};
    ctx.P.items.scrap-=loss;
    ctx.save();
    ctx.notify(loss+" scrap left behind · Return to the violet mark",3);
  }
  function recover() {
    if(!grave || ctx.player.hp<=0 || hypot(ctx.player.p.x-grave.x,ctx.player.p.z-grave.z)>1.8)return;
    const n=grave.n;
    grave=null;delete ctx.P.graves[ctx.mode];
    sys.items.give({scrap:n});bank+=n;
    ctx.notify("Recovered "+n+" lost scrap",2.5);SND.play("star",.62);
    FX.sparks(ctx.player.p,V(0,1,0),16,[2,1,4],3);
  }
  function unlockGun(g) {
    if (!g || !ctx.find(g.id)) return false;
    ctx.reserve(ctx.guns.indexOf(g)); ctx.save();
    feed("item", g.name + " · Tap Swap", 0, "#ffe294");
    ctx.notify(g.name + " unlocked. Tap Swap to draw it.", 3);
    return true;
  }
  function bonus(c) {
    const eligible = ctx.guns.filter(g => !g.from && !ctx.owns(g) &&
      (["colt","spencer","shotgun"].includes(g.id) || (g.id === "henry" && c.tier >= 2)));
    const roll = random();
    // Guarantee a second gun for a new scout. Never roll a duplicate.
    if (eligible.length && (ctx.guns.filter(ctx.owns).length === 1 || roll < .45)) {
      unlockGun(eligible[Math.floor(random()*eligible.length)]);
    } else if (roll < .73 && (eligible.length || roll >= .36)) {
      ctx.refill(); ctx.sys.ordnance?.supply();
      feed("powder", "All guns loaded");
      ctx.notify("Ammo cache · All guns loaded", 2);
    } else if (roll >= .73) {
      doubleScrap = 45;
      ctx.notify("Salvager · Double scrap for 45 seconds", 2.4);
    } else {
      give("scrap", 12*c.tier);
      ctx.notify("Found " + 12*c.tier + " extra scrap", 2);
    }
    FX.sparks(c.p.clone().setY(.45), V(0,1,0), ctx.coarse ? 10 : 18, [6,3.5,.8], 3);
  }
  function openChest(c) {
    bonus(c);
    const t = N.chest[c.tier - 1], o = (i) => ({ from: 0.45, near: 0.95, far: 1.8, wait: 0.12 + i * 0.055 }); let i = 0; c.opened = true; c.v = 5;
    for (let k = 0; k < t.piles; k++) drop("scrap", c.p, { ...o(i++), n: t.scrap }); if (t.ember) drop("ember", c.p, { ...o(i++), n: t.ember }); drop(t.extra, c.p, o(i++)); for (let k = 0; k < t.items; k++) drop("item", c.p, { ...o(i++), luck: t.luck });
    SND.play("thud", 0.7, ctx.panOf(c.p)); SND.play("gain", 0.6); FX.smoke(pa.set(c.p.x, 0.5, c.p.z), pb.set(0, 0.5, 0), 0.4, [0.42, 0.33, 0.25]); FX.sparks(pa, pb.set(0, 0.6, 0), 8, [3, 1.5, 0.5], 2);
    ctx.run("loot", "chest", c);
  }
  function tend(c, dt) {
    if (!c.opened) { /* the lid creeps up while you stand there, dips just before it flies, and drops back if you leave */
      const here = hypot(ctx.player.p.x - c.p.x, ctx.player.p.z - c.p.z) < N.openAt && ctx.player.hp > 0; if (here && !c.stay) SND.play("click", 0.8); c.stay = here ? c.stay + dt : max(0, c.stay - dt * 2);
      const u = min(1, c.stay / N.openFor); c.a = 0.20 * (u < 0.78 ? sin((u / 0.78) * PI * 0.5) : max(0, 1 - (u - 0.78) / 0.16)) + (c.stay && u < 0.78 ? sin(c.stay * 70) * 0.006 : 0); if (c.stay >= N.openFor) openChest(c);
    } else { c.v += ((1.9 - c.a) * 60 - c.v * 9) * min(dt, 0.033); c.a += c.v * min(dt, 0.033); if (c.a > 2.0) { c.a = 2.0; c.v *= -0.3; } }
    c.lid.rotation.x = -c.a;
  }
  /* somewhere open, in reach, not too close and not too far */
  function chestSpot() {
    flood(); const me = ctx.player.p; let any = null;
    for (let i = 0; i < 400 && cells; i++) { const k = stack[(random() * cells) | 0], x = cellX(k), z = cellZ(k), d = hypot(x - me.x, z - me.z); if (d < N.near || d > N.far || !free(x, z, 0.62)) continue; any = [x, z]; if (free(x, z, 1.0) && !chests.some((c) => hypot(c.p.x - x, c.p.z - z) < 3)) break; }
    return any;
  }
  let say = 0;
  function newChest(n) { const at = chestSpot(); if (!at) return; if (chest(pa.set(at[0], 0, at[1]), n / N.every)) say = n % 2 ? 0.01 : 3.6; }

  /* ---------- the list of what you picked up ---------- */
  const lines = [], box = ctx.$("feed");
  function feed(kind, text, n = 0, color = "") {
    if (!box) return; const key = kind + text; let l = lines.find((q) => q.key === key && q.t > 0);
    if (l) { l.n += n || 1; l.t = N.feedFor; } else { if (lines.length >= N.feed) lines.shift().el.remove(); l = { key, n: n || 1, t: N.feedFor, el: document.createElement("div") }; l.el.className = "loot-line " + kind; l.el.style.color = color; box.append(l.el); lines.push(l); }
    l.el.style.opacity = 1; l.el.textContent = n ? "+" + l.n + " " + text : text + (l.n > 1 ? " ×" + l.n : "");
  }
  function fade(dt) { for (let i = lines.length - 1; i >= 0; i--) { const l = lines[i]; l.t -= dt; if (l.t <= 0 && l.el.style.opacity !== "0") l.el.style.opacity = 0; if (l.t < -0.4) { l.el.remove(); lines.splice(i, 1); } } }

  /* strongboxes on the radar, on a disc of our own over the real one */
  const radar = document.createElement("div"); radar.className = "loot-radar"; radar.setAttribute("aria-hidden", "true"); ctx.$("radar")?.after(radar); const dots = Array.from({ length: N.chests }, () => { const d = document.createElement("s"); d.hidden = true; radar.append(d); return d; });
  function hud() {
    cache.hud();
    const badge = ctx.$("salvager");
    if (badge) {
      badge.hidden = doubleScrap <= 0;
      if (!badge.hidden) ctx.setT("salvager", "2× scrap · " + Math.ceil(doubleScrap) + "s");
    }
    const a = ctx.yaw, me = ctx.player.p; for (let i = 0; i < dots.length; i++) { const c = chests[i], d = dots[i], on = !!c && !c.opened; if (d.hidden === on) d.hidden = !on; if (!on) continue; const x = c.p.x - me.x, z = c.p.z - me.z, s = min(1.7, 33 / max(0.1, hypot(x, z))); d.style.left = 38 + s * (x * cos(a) - z * sin(a)) + "px"; d.style.top = 38 + s * (z * cos(a) + x * sin(a)) + "px"; } }

  /* ---------- put it all on screen ---------- */
  const m4 = new T.Matrix4(), q4 = new T.Quaternion(), eu = new T.Euler(), sc = V(), at = V(), GOLD = [0.42, 0.25, 0.09], count = { scrap: 0, ember: 0, powder: 0, tonic: 0, item: 0 };
  function show() {
    if ((grave || list.length || chests.length) && !root.parent) scene.add(root); if (!root.parent) return;
    for (const k of KINDS) count[k] = 0; halo.begin(); const t = U.time.value;
    for (const p of list) {
      if (p.age < 0) continue; if (p.landed && !p.pulled && p.t < N.blink && sin((N.blink - p.t) * (5 + (N.blink - p.t) * 1.6)) < -0.25) continue;
      const m = meshes[p.kind], i = count[p.kind]; if (i >= N.cap + spare) continue; count[p.kind]++; const air = !p.landed && !p.pulled ? max(0, 1 - p.age / (AIR + HOP)) : 0, s = SIZE[p.kind] * total(p) * (p.pulled ? max(0.45, 1 - p.speed * 0.05) : min(1, 0.5 + p.age * 3));
      const lie = p.kind === "scrap" ? 0.01 : 0.075 + 0.025 * sin(t * 1.9 + p.seed); at.set(p.p.x, p.p.y + lie, p.p.z);
      /* a bundle gives when it lands, hard things rock, and both come to rest */
      const since = p.age - AIR, ring = since > 0 && since < 1.2 && !p.pulled ? 0.26 * Math.exp(-since * 5) * cos(since * 19) : 0, soft = p.kind === "item" ? ring : 0;
      m.setMatrixAt(i, m4.compose(at, q4.setFromEuler(eu.set(air * 5 + (p.kind === "tonic" ? 0.16 : 0) + (soft ? 0 : ring * 0.9), p.spin + t * 0.8, air * 3 - (soft ? 0 : ring * 0.6), "YXZ")), sc.set(s * (1 + soft * 0.5), s * (1 - soft), s * (1 + soft * 0.5)))); if (p.color) tints.setXYZ(i, p.color.r * 1.05 + 0.05, p.color.g * 1.05 + 0.045, p.color.b * 1.05 + 0.04);
      const k = p.landed || p.pulled ? 1 : 0.5; halo.put(p.p.x, 0.035, p.p.z, p.kind === "item" ? 1.45 : p.kind === "ember" ? 1.4 : 1.0, p.halo, k); if (p.landed && !p.pulled && (p.kind === "item" || p.kind === "ember")) halo.put(p.p.x, 0.05, p.p.z, p.kind === "item" ? 0.55 : 0.4, p.halo, min(1, (p.age - 0.9) * 2), p.kind === "item" ? 2.1 + p.rarity * 0.15 : 1.1);
    }
    if(grave) halo.put(grave.x,.04,grave.z,1.9,[.84,.27,1.7],.8+.18*sin(t*3),2.25);
    for (const c of chests) if (!c.opened) halo.put(c.p.x, 0.035, c.p.z, 2.6, GOLD, 0.5 + 0.08 * sin(t * 1.7)); else halo.put(c.p.x, 0.30, c.p.z, 1.0, GOLD, 1.0);
    for (const k of KINDS) { const m = meshes[k]; m.count = count[k]; m.visible = count[k] > 0; if (m.visible) m.instanceMatrix.needsUpdate = true; } if (count.item) tints.needsUpdate = true; halo.end();
  }
  /* drawn once, far below ground, while the game loads, so the first drop does not stall. The first clear() takes it away */
  for (const k of KINDS) { meshes[k].setMatrixAt(0, m4.makeTranslation(0, -60, 0)); meshes[k].count = 1; } halo.put(0, -60, 0, 1, GOLD, 1); halo.end(); { const g = new T.Mesh(G.chest[0].body, mat); g.position.y = -60; g.castShadow = g.receiveShadow = true; g.frustumCulled = false; g.name = "warm"; root.add(g); } scene.add(root);

  function clear() {
    cache.clear();
    doubleScrap = 0; grave=null;
    for (const p of list) p.live = false; list.length = 0; for (const c of chests) c.g.removeFromParent(); chests.length = 0; root.getObjectByName("warm")?.removeFromParent();
    for (const k of KINDS) meshes[k].count = 0; root.removeFromParent(); for (const l of lines) l.el.remove(); lines.length = 0; for (const d of dots) d.hidden = true; say = 0; gridOf = "";
  }
  function kill(a, o = {}) {
    if (inRange() || !a?.p) return; const at = a.p;
    if (a.big || a.R?.boss) {
      const reward = { warden:"raygun", oracle:"judgment", titan:"judgment", vale:"henry" }[a.role];
      if (reward) unlockGun(ctx.guns.find(g => g.id === reward));
      const b = N.boss, w = { from: 1.3, near: 0.9, far: 2.3 }; let i = 0; for (; i < b.piles; i++) drop("scrap", at, { ...w, n: b.scrap, wait: i * 0.05 }); drop("ember", at, { ...w, n: b.ember, wait: i++ * 0.05 }); for (let k = 0; k < b.items; k++) drop("item", at, { ...w, luck: b.luck, wait: i++ * 0.05 }); return; }
    const run = a.role === "runner", head = o.k === "head", s = N.scrap; if (random() < (run ? s.runner : s.chance)) drop("scrap", at, { n: s.n[0] + ((random() * (s.n[1] - s.n[0] + 1)) | 0) });
    const k = (run ? N.runner : 1) * (head ? N.head : 1), hurt = ctx.player.hp / ctx.player.max; let r = random();
    for (const kind in N.extra) { const c = N.extra[kind] * k * (kind === "tonic" ? (hurt < 0.5 ? 1.6 : hurt > 0.95 ? 0.5 : 1) : 1); if (r < c) { drop(kind, at, { luck: head ? N.headLuck : 0 }); break; } r -= c; }
  }
  const cache=createCache(ctx,{spot,chestShape:G.chest[2],hinge:HI,material:mat,drop,unlockGun});
  return {
    cache, artillery:{cannon:G.cannon,ball:G.ball,mat},
    drop, chest, collectAll, nearest, take, clear, kill, hud,
    get pickups() { return list; }, get chests() { return chests; },
    leaveScrap,get grave(){return grave},
    start(mode) {
      if (mode==="outbreak") cache.start(ctx.estateBattle ? "estate" : ctx.yardMap ? "yard" : "crossing");
      bank=sys.items?.balance?.scrap||0;
      const old=ctx.P.graves?.[mode];
      grave=old && Number.isFinite(old.x+old.z) && old.n>0 && !inRange() ? old : null;
      if (mode === "story") for (const [x, z, yaw, tier] of SPOTS) chest(pa.set(x, 0, z), tier, yaw); },
    waveStart(n) { if (n === 1 || n % N.every === 0) newChest(n); },
    waveClear() { if (inRange()) return; give("scrap", N.wave); collectAll(); },
    tick(dt) {
      recover();
      doubleScrap = max(0, doubleScrap-dt);
      clickT -= dt; for (let i = list.length - 1; i >= 0; i--) if (list[i]) move(list[i], dt); for (const c of chests) tend(c, dt); if (say > 0 && (say -= dt) <= 0) ctx.notify((ctx.wave % 2 ? "Wave " + ctx.wave + "\n" : "") + "An army strongbox lies nearby.\nFollow the gold mark on the radar.", 4.5);
      if (ctx.over && ctx.player.hp > 0) collectAll(); // the story is won: what still lies there comes along
    },
    always(dt) { fade(dt); show(); },
    end(win) { if (win) while (list.length) take(list[0]); },
  };
}
