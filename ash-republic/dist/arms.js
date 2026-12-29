/* arms: what every weapon is, and how it looks in the hand. */
import { T, hook, U } from "./engine.js";
import { loadModel, skinMat } from "./people.js";
/* slot = order in the armory. The first four keep their old numbers so old saves still fit. tier feeds the gear rating */
export const guns = [
  { id: "springfield", name: "Springfield 1861", desc: "Rifled musket. One shot, and it settles things.", damage: 110, cap: 1, reload: 3.1, delay: 0.5, range: 70, spread: 0.0025, kick: 0.062, xp: 0, tier: 0, smoke: 1.5 },
  { id: "colt", name: "Colt Army 1860", desc: "Six-shot cap and ball revolver.", damage: 42, cap: 6, reload: 3.4, delay: 0.27, range: 34, spread: 0.010, kick: 0.034, xp: 65, tier: 1, smoke: 0.6, side: 1 },
  { id: "spencer", unlock: "Find in a strongbox", name: "Spencer carbine", desc: "Seven shots from a tube in the stock.", damage: 78, cap: 7, reload: 3.7, delay: 0.52, range: 56, spread: 0.005, kick: 0.045, xp: 260, tier: 2, smoke: 0.9 },
  { id: "henry", unlock: "Defeat Vale or open a tier II–III box", name: "Henry 1860", desc: "Fifteen shots, brass frame, lever action.", damage: 58, cap: 15, reload: 4.6, delay: 0.30, range: 52, spread: 0.006, kick: 0.034, xp: 650, tier: 3, smoke: 0.7 },
  { id: "shotgun", unlock: "Find in a strongbox", name: "Coach gun, 10 gauge", desc: "Two barrels of buckshot. Devastating inside 5 m.", damage: 21, pellets: 9, cap: 2, reload: 2.7, delay: 0.34, range: 20, spread: 0.055, kick: 0.085, xp: 420, tier: 3, smoke: 1.7 },
  { id: "judgment", unlock: "Defeat the Choir or Goliath, or recover from an Outbreak safe", name: "Judgment", desc: "A rifle rebuilt around an ember from the Lazarus vault. Goes through everyone in line, then jumps to whoever stands near. First impact blasts a 3.5 m radius. Other kills feed it.", blast: 3.5, damage: 190, cap: 5, reload: 0, delay: 0.62, range: 90, spread: 0, kick: 0.075, xp: 0, tier: 1, wild: 1, charge: 1 },
  { id: "raygun", unlock: "Defeat the Warden or recover from an Outbreak safe", name: "Lazarus ray", desc: "Brass, glass and something green. Hold to burn. Whoever it finishes turns to ash. Let it cool before it chokes.", damage: 165, cap: 100, reload: 2.4, delay: 0, range: 40, spread: 0, kick: 0, xp: 300, tier: 3, wild: 1, beam: 1, side: 1 },
];
const future=[
 ["springfield","Ridgeline precision rifle",140,5,1.85,.46],
 ["colt","Courier service pistol",50,15,1.35,.17],
 ["spencer","Trail compact carbine",84,20,1.8,.19],
 ["henry","Meridian patrol rifle",72,30,2,.15],
 ["shotgun","Landing pump shotgun",26,7,2.35,.28]
];
for(const [from,name,damage,cap,reload,delay] of future){
 const base=guns.find(g=>g.id===from);
 guns.push({...base,from,id:"relay-"+from,name,desc:"Delivered through the time relay.",unlock:"Use the field time relay",damage,cap,reload,delay,smoke:.25,tier:4});
}
for(const variant of [
  {id:"rook", model:"colt", name:"Rook pocket revolver", desc:"A quick five-shot sidearm with a short reach.", cap:5, damage:35, delay:.18, reload:1.85, range:24, price:35},
  {id:"cinder", model:"shotgun", name:"Cinder scattergun", desc:"A single-shot ward gun that spreads ember shot across a doorway.", cap:1, damage:19, pellets:11, spread:.072, reload:1.65, range:17, price:70},
  {id:"vesper", model:"springfield", name:"Vesper long rifle", desc:"A heavy single-shot rifle for enemies on distant rooftops.", cap:1, damage:148, spread:.0015, reload:3.6, range:84, price:110}
]){
  guns.push({...guns.find(g=>g.id===variant.model),...variant,unlock:"Field rack · "+variant.price+" tokens"});
}
export const blades = [
  { id: "saber", name: "Cavalry saber", desc: "Model 1860. Quick and quiet.", damage: 41, reach: 2.5, xp: 0 },
  { id: "northstar", name: "North Star", desc: "A sword with a light in it that points the way out. Each swing throws an arc of starlight, and each kill gives a little life back.", damage: 78, reach: 3.0, xp: 150, wild: 1, how: "or free the captives" },
];
/* a blade is a row of cross-sections: z along it, y across, x thick */
function loft(rows, tint) {
  const P = [], N = [], C = [], M = [], UV = [], I = [], n = rows[0].ring.length; const a = new T.Vector3(), b = new T.Vector3();
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < n; k++) { const q = (r, j) => { const p = r.ring[j % n]; return [p[0], p[1] + r.y, r.z]; }; const A = q(rows[i], k), B = q(rows[i], k + 1), D = q(rows[i + 1], k + 1), E = q(rows[i + 1], k); a.set(D[0] - A[0], D[1] - A[1], D[2] - A[2]); b.set(E[0] - B[0], E[1] - B[1], E[2] - B[2]); a.cross(b); if (a.lengthSq() < 1e-16) a.set(A[0] < 0 || (!A[0] && B[0] < 0) ? -1 : 1, 0, 0); a.normalize(); if (a.x * (A[0] + B[0] || A[0] + D[0]) < 0) a.negate(); const o = P.length / 3; for (const p of [A, B, D, E]) { P.push(...p); N.push(a.x, a.y, a.z); C.push(...tint, 1); M.push(38, 255, 4, 255); UV.push(p[2], p[1]); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); g.setAttribute("color", new T.Float32BufferAttribute(C, 4)); g.setAttribute("aM", new T.Float32BufferAttribute(M, 4)); g.setAttribute("uv", new T.Float32BufferAttribute(UV, 2)); g.setIndex(I); return g;
}
const ring = (h, t, f = 0) => f ? [[0, h], [t, h * 0.45], [t * 0.35, f], [t * 0.35, -f], [t, -h * 0.45], [0, -h], [-t, -h * 0.45], [-t * 0.35, -f], [-t * 0.35, f], [-t, h * 0.45]] : [[0, h], [t * 0.75, h * 0.35], [t, -h * 0.7], [0, -h], [-t, -h * 0.7], [-t * 0.75, h * 0.35]];
export function bladeGeo(id) {
  const rows = []; if (id === "saber") for (let i = 0; i <= 26; i++) { const t = i / 26, z = 0.072 + t * 0.89; rows.push({ z, y: 0.004 + 0.030 * Math.sin(t * 2.3) - 0.085 * t ** 3.2, ring: ring(Math.max(0.0008, 0.0148 * (1 - 0.35 * t) * Math.min(1, (1 - t) * 9)), 0.0036 * (1 - 0.45 * t) * Math.min(1, (1 - t) * 14 + 0.1)) }); }
  else for (let i = 0; i <= 30; i++) { const t = i / 30, z = 0.066 + t * 1.05; rows.push({ z, y: 0, ring: ring(Math.max(0.0008, (0.0285 - 0.007 * t + 0.008 * Math.exp(-(((t - 0.05) / 0.035) ** 2))) * Math.min(1, (1 - t) * 6.5)), 0.0060 * Math.min(1, (1 - t) * 9 + 0.05), t < 0.86 ? 0.0055 : 0.0015) }); }
  return loft(rows, id === "saber" ? [0.80, 0.81, 0.82] : [0.80, 0.88, 0.97]);
}
const mats = {}, bg = {};
let band, brass;
export function weapon(id) {
  const spec=guns.find(g=>g.id===id), modern=spec?.from;
  const K = loadModel(modern||spec?.model||id), m = (mats[id] ??= skinMat(0, true)), g = new T.Group(), hi = new T.Mesh(K.geo[0], m); m.userData.uDirt.value = 0.05; hi.castShadow = true; hi.receiveShadow = true; hi.frustumCulled = false; g.add(hi);
  if(spec?.model || ["spencer","henry","springfield","shotgun"].includes(id)){
    band ??= new T.TorusGeometry(.025,.003,5,12);
    brass ??= new T.MeshStandardMaterial({color:0xb19765,metalness:.68,roughness:.4});
    for(const fraction of [.48,.72]){
      const trim=new T.Mesh(band,brass);trim.position.set(0,K.muzzle?.[1]||0,(K.muzzle?.[2]||.8)*fraction);g.add(trim);
    }
  }
  if(modern){
    const steel=new T.MeshStandardMaterial({color:0x252a2d,metalness:.78,roughness:.38});
    hook(steel,"relay-firearm");
    const compact=modern==="colt",z=compact?.08:.25;
    const housing=new T.Mesh(new T.BoxGeometry(.07,.084,compact?.19:.39),steel);
    housing.position.set(0,.045,z);g.add(housing);
    const magazine=new T.Mesh(new T.BoxGeometry(.047,compact?.09:.15,.075),steel);
    magazine.position.set(0,-.055,compact?0:.15);magazine.rotation.x=-.13;g.add(magazine);
  }
  if (id === "saber" || id === "northstar") { const b = new T.Mesh((bg[id] ??= bladeGeo(id)), m); b.castShadow = true; b.frustumCulled = false; g.add(b); if (id === "northstar") { const gl = new T.Mesh(new T.PlaneGeometry(0.0105, 0.90).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), hook(new T.MeshBasicMaterial({ color: new T.Color(1.2, 3.4, 9), side: T.DoubleSide }), "glow")); gl.position.z = 0.52; const g2 = gl.clone(); gl.position.x = 0.0026; g2.position.x = -0.0026; g.add(gl, g2); } }
  g.userData = { muzzle: new T.Vector3(...(K.muzzle || [0, 0, 0.9])), grip2: K.grip2 && new T.Vector3(...K.grip2), len: K.len, u: m.userData }; return g;
}
