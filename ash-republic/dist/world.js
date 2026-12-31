import {water} from "./landscape.js";
/* world: Bell's Crossing, Virginia. Houses, road, woods, grass, and what stands in the way. */
import { T, scene, tex, surface, hook, PACKED, U, renderer, shelter, swapRoofMap } from "./engine.js";
const { sin, cos, abs, max, min, PI, hypot } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const preWorld = new Set(scene.children);
let seed = 83; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + (b - a) * R();
/* solid boxes: x, z, half width, half depth, height. soft: things you walk around, bullets may still hit them */
export const walls = [], posts = [];
export const EDGE = { x: 21, z0: -21, z1: 22 };
export function block(x, z, r = 0.32, y = 0) { for (const [u, v, w, d, h, base=0] of walls) if (y+1.85 > base && y < h && abs(x - u) < w + r && abs(z - v) < d + r) return true; if (r > 0.1) { if (abs(x) > EDGE.x || z < EDGE.z0 || z > EDGE.z1) return true; for (const [u, v, q] of posts) if ((x - u) ** 2 + (z - v) ** 2 < (q + r) ** 2) return true; } return false; }
/* how far a ray gets before wood stops it */
export function rayWorld(o, d, far = 90) { let t = d.y < -1e-4 ? min(far, -o.y / d.y) : far; for (const [u, v, w, l, h, base=-1] of walls) { let a = 0, b = t, ok = true; for (const [p, q, lo, hi] of [[o.x, d.x, u - w, u + w], [o.z, d.z, v - l, v + l], [o.y, d.y, base, h]]) { if (abs(q) < 1e-7) { if (p < lo || p > hi) { ok = false; break; } continue; } let e = (lo - p) / q, f = (hi - p) / q; if (e > f) [e, f] = [f, e]; a = max(a, e); b = min(b, f); if (a > b) { ok = false; break; } } if (ok && a > 0.01) t = min(t, a); } return t; }
export function clear(a, b, y = 1.2) { const d = V(b.x - a.x, 0, b.z - a.z), l = d.length(); if (l < 0.01) return true; d.divideScalar(l); return rayWorld(V(a.x, y, a.z), d, l) >= l - 0.02; }

/* ---------- a builder that gathers everything of one surface into one mesh ---------- */
const bins = {}, SC = { clap: 2.0, barn: 2.0, shingle: 2.4, stone: 2.2, plank: 1.2, bark: 0.8, beam: 1.0, iron: 1, glass: 1, pane: 1, flame: 1, dark: 1, hay: 1 };
const em = new T.Matrix4(), eq = new T.Quaternion(), ev = V(), en = V(), nm = new T.Matrix3();
function put(mat, geo, m, tint = [1, 1, 1], uvs = 0, shade = null) {
  const b = (bins[mat] ??= { p: [], n: [], u: [], c: [], i: [] }), P = geo.attributes.position, N = geo.attributes.normal, UV = geo.attributes.uv, o = b.p.length / 3, s = uvs || SC[mat]; nm.getNormalMatrix(m);
  for (let i = 0; i < P.count; i++) { ev.fromBufferAttribute(P, i); const lx = ev.x, ly = ev.y, lz = ev.z; en.fromBufferAttribute(N, i); const ax = abs(en.x), ay = abs(en.y), az = abs(en.z); const sx = geo.userData.s || [1, 1, 1]; ev.applyMatrix4(m); en.applyMatrix3(nm).normalize(); b.p.push(ev.x, ev.y, ev.z); b.n.push(en.x, en.y, en.z);
    if (geo.userData.round) b.u.push(UV.getX(i) * geo.userData.round[0] / s, UV.getY(i) * geo.userData.round[1] / s); else { const off = geo.userData.off || 0; const X = lx * sx[0], Y = ly * sx[1], Z = lz * sx[2]; if (geo.userData.along) { const [A, B] = ax > ay && ax > az ? [sx[1] > sx[2] ? Y : Z, sx[1] > sx[2] ? Z : Y] : ay > az ? [sx[0] > sx[2] ? X : Z, sx[0] > sx[2] ? Z : X] : [sx[0] > sx[1] ? X : Y, sx[0] > sx[1] ? Y : X]; b.u.push(A / s + off, B / s + off * 0.37); } else b.u.push((ax > ay && ax > az ? Z : X) / s + off, (ay > ax && ay > az ? Z : Y) / s + off * 0.37); }
    const g = shade ? shade(ev.x, ev.y, ev.z) : 1; b.c.push(tint[0] * g, tint[1] * g, tint[2] * g); }
  const I = geo.index; if (I) for (let i = 0; i < I.count; i++) b.i.push(o + I.getX(i)); else for (let i = 0; i < P.count; i++) b.i.push(o + i);
}
const unit = new T.BoxGeometry(1, 1, 1);
function box(mat, x, y, z, w, h, d, o = {}) { const g = unit; g.userData = { s: [w, h, d], along: o.along ?? (mat === "beam" || mat === "plank"), off: o.off ?? R() }; eq.setFromEuler(new T.Euler(o.rx || 0, o.ry || 0, o.rz || 0, "YXZ")); em.compose(V(x, y, z), eq, V(w, h, d)); if (o.m) em.premultiply(o.m); const c = o.c ?? 1; put(mat, g, em, Array.isArray(c) ? c : [c, c, c], o.uv, o.shade); }
function pole(mat, a, b, r0, r1, o = {}) { const l = a.distanceTo(b), g = new T.CylinderGeometry(r1, r0, l, o.n || 9, o.h || 1); g.userData = { round: [2 * PI * max(r0, r1), l] }; eq.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); em.compose(a.clone().add(b).multiplyScalar(0.5), eq, V(1, 1, 1)); if (o.m) em.premultiply(o.m); const c = o.c ?? 1; put(mat, g, em, Array.isArray(c) ? c : [c, c, c], o.uv, o.shade); }
function solid(mat, pts, o = {}) { /* flat polygon fan with the right winding, any plane */ const g = new T.BufferGeometry(), p = [], n = V().subVectors(pts[1], pts[0]).cross(V().subVectors(pts[2], pts[0])).normalize(), N = [], u = []; for (let i = 1; i < pts.length - 1; i++) for (const q of [pts[0], pts[i], pts[i + 1]]) { p.push(q.x, q.y, q.z); N.push(n.x, n.y, n.z); u.push(0, 0); } g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(u, 2)); g.userData = { s: [1, 1, 1], off: R() }; em.identity(); if (o.m) em.copy(o.m); const c = o.c ?? 1; put(mat, g, em, Array.isArray(c) ? c : [c, c, c], o.uv, o.shade); }
const foot = (x, y) => 0.45 + 0.55 * min(1, max(0, y / 0.9)); /* dirt and shade near the ground */
const wallShade = (H) => (x, y) => (0.50 + 0.50 * min(1, y / 0.8)) * (0.62 + 0.38 * min(1, max(0, (H - y) / 0.7)));

/* ---------- a house ----------  front looks along +z of its own frame, turned by ry */
export const lamps = [], fires = [];
// Interior heights use the same layout swap as walls and lamps.
const galleries = [];
export function floorAt(x, z) {
  for (const g of galleries) {
    const dx=x-g.x, dz=z-g.z;
    const u=dx*g.cos-dz*g.sin, v=dx*g.sin+dz*g.cos;
    if (Math.abs(u)>=g.width/2 || v < -g.depth/2 || v >= g.start) continue;
    if (v <= g.landing) return g.height;
    if (Math.abs(u)<g.stairWidth/2)
      return Math.min(g.steps,Math.ceil((g.start-v)/g.tread))*g.rise;
  }
  return 0;
}
function house(x, z, ry, W, D, H, o = {}) {
  const m = new T.Matrix4().makeRotationY(ry).setPosition(x, 0, z), wall = o.wall || "clap", q = { m }, B = (mat, a, b, c, w, h, d, e = {}) => box(mat, a, b, c, w, h, d, { m, ...e }); const tint = o.tint || 1, base = 0.035, ws = wallShade(H + base);
  B("plank",0,-.006,0,W,.062,D,{c:.78});
  const top=H+base, g=o.gable ?? D*.36, opening=o.barn?2.8:1.64;
  const lintel=Math.min(top,2.16), sideWidth=(W-opening)/2;
  // Build shells in local coordinates, including the same doorway in the collision map.
  function partition(px,pz,w,d,h,y=h/2){
    B(wall,px,y,pz,w,h,d,{c:tint,shade:ws});
    if(y-h/2>.4)return;
    const pos=V(px,0,pz).applyMatrix4(m), rotated=abs(sin(ry))>.5;
    walls.push([pos.x,pos.z,(rotated?d:w)/2,(rotated?w:d)/2,h]);
  }
  partition(0,-D/2,W,.14,top);
  for(const side of [-1,1]){
    partition(side*W/2,0,.14,D,top);
    partition(side*(opening+sideWidth)/2,D/2,sideWidth,.14,top);
    B("beam",side*(opening/2+.05),lintel/2,D/2,.12,lintel,.24);
  }
  if(top>lintel)partition(0,D/2,opening,.14,top-lintel,(top+lintel)/2);
  B("beam",0,lintel,D/2,opening+.2,.13,.26);
  // An open door rests against the inside wall. Furnishings leave a central aisle.
  B("plank",-opening/2+.04,.99,D/2-.49,.09,1.95,.94,{c:.58});
  const bx=W/2-.85,bz=-D/2+.8;
  let furnishingY=0;
  if (o.gallery) {
    const steps=8, rise=.18, tread=.31, stairWidth=1.9, height=steps*rise;
    const landing=-D/2+1.9, start=landing+steps*tread;
    galleries.push({x,z,cos:cos(ry),sin:sin(ry),width:W,depth:D,start,landing,steps,rise,tread,height,stairWidth});
    B("plank",0,height/2,-D/2+.95,W-.12,height,1.9);
    for(let i=0;i<steps;i++){
      const h=(i+1)*rise;
      B("plank",0,h/2,start-(i+.5)*tread,stairWidth,h,tread);
    }
    const wing=(W-stairWidth)/2;
    for(const side of [-1,1]){
      const railX=side*(stairWidth+wing)/2;
      // The balcony face and handrail block walking off the high edge.
      const rail=V(railX,0,landing).applyMatrix4(m), turned=abs(sin(ry))>.5;
      walls.push([rail.x,rail.z,turned ? .06:wing/2,turned?wing/2:.06,height+.85]);
      for(let i=0;i<=4;i++)
        B("beam",railX-wing/2+.05+(wing-.10)*i/4,height+.4,landing,.07,.8,.07);
      B("beam",railX,height+.80,landing,wing,.09,.17);
      for(let i=0;i<steps;i++){
        const h=(i+1)*rise+.48;
        partition(side*(stairWidth/2+.045),start-(i+.5)*tread,.09,tread,h);
      }
    }
    furnishingY=height;
  }
  B("plank",bx,furnishingY+.63,bz,1.1,.10,.72);
  for(const dx of [-.43,.43])for(const dz of [-.24,.24])B("beam",bx+dx,furnishingY+.31,bz+dz,.08,.62,.08);
  B(o.barn?"hay":"plank",-W/2+.6,.25,-.22,.83,.5,1.54,{c:.83});
  // Shelved bottles, folded linen and bound ledgers along the work wall.
  for(const y of [.93,1.54]){
    B("plank",W/2-.31,y,.34,.49,.075,1.56);
    for(let i=0;i<4;i++){
      const z=.86-i*.34;
      if(i%2){B("glass",W/2-.32,y+.18,z,.13,.27,.14);B("beam",W/2-.32,y+.34,z,.08,.06,.08);}
      else B(o.barn?"hay":"plank",W/2-.31,y+.105,z,.30,.13,.25,{c:i?.58:.86});
    }
  }
  B("plank",bx,furnishingY+.72,bz,.42,.085,.30,{c:.48});
  // Keep the sill, framed print and bedroll against solid faces. Explicit UV offsets
  // keep the landscape random stream and collision layout identical.
  const trim=(mat,x,y,z,w,h,d,c=1,rz=0)=>B(mat,x,y,z,w,h,d,{c,rz,off:.29});
  const rear=-D/2+.105;
  if(!o.barn){
    const fy=furnishingY+1.31;
    trim("dark",bx,fy,rear,.72,.9,.05);
    trim("plank",bx,fy,rear+.035,.62,.79,.05,[1.45,1.28,1]);
    for(const s of [-1,1]){
      trim("beam",bx+s*.35,fy,rear+.07,.065,.92,.05,.61);
      trim("beam",bx,fy+s*.435,rear+.07,.72,.065,.05,.61);
    }
    for(let i=0;i<5;i++)trim("dark",bx,fy+.19-i*.089,rear+.064,i===4?.21:.42,.018,.015);
    // Folded quilt with stitched bands and a rolled pillow.
    trim("plank",-W/2+.6,.532,-.22,.84,.08,1.5,[.36,.55,.67]);
    for(const z of [.04,.14,.34])trim("plank",-W/2+.6,.577,z,.84,.017,.04,[1.8,1.43,1]);
    trim("plank",-W/2+.6,.636,-.78,.7,.16,.3,[1.8,1.62,1.4]);
    trim("iron",bx+.33,furnishingY+.72,bz,.12,.08,.12);
    trim("plank",bx+.33,furnishingY+.855,bz,.042,.21,.042,[2,1.85,1.4]);
    trim("flame",bx+.33,furnishingY+.986,bz,.025,.061,.025);
  }else{
    for(const s of [-1,1])trim("beam",-W/2+.18,1.21,s*.81,.12,2.3,.11,.72);
    for(const y of [.63,.98,1.33,1.68,2.03])trim("beam",-W/2+.22,y,0,.08,.1,1.66,.79);
  }
  /* gable ends left and right, ridge along x */
  solid(wall, [V(W / 2, top, D / 2), V(W / 2, top, -D / 2), V(W / 2, top + g, 0)], { m, c: tint * 0.8, off: 0.13 }); solid(wall, [V(-W / 2, top, -D / 2), V(-W / 2, top, D / 2), V(-W / 2, top + g, 0)], { m, c: tint * 0.8, off: 0.13 });
  const a = Math.atan2(g, D / 2), L = hypot(g, D / 2) + 0.42; for (const s of [-1, 1]) { const cy = top + g + 0.05 - (sin(a) * L) / 2, cz = s * ((cos(a) * L) / 2 - 0.0); B("shingle", 0, cy, cz, W + 0.75, 0.09, L, { rx: s * a, c: 0.95 }); B("beam", 0, cy - 0.10, cz, W + 0.55, 0.07, L - 0.05, { rx: s * a, c: 0.45 }); for (const e of [-1, 1]) B("beam", e * (W / 2 + 0.36), cy - 0.03, cz, 0.045, 0.20, L + 0.01, { rx: s * a, c: tint * 0.85 }); for (let i = 0; i <= W / 0.62; i++) B("beam", -W / 2 + 0.1 + i * 0.62, top - 0.03, s * (D / 2 + 0.17), 0.06, 0.11, 0.42, { rx: s * a, c: 0.5 }); }
  B("shingle", 0, top + g + 0.075, 0, W + 0.77, 0.06, 0.26, { c: 0.7 });
  for (const s of [-1, 1]) for (const t of [-1, 1]) B("beam", (s * W) / 2, base + H / 2, (t * D) / 2, 0.17, H, 0.17, { c: tint * 0.92, shade: ws });
  B("beam", 0, top - 0.09, D / 2 + 0.012, W, 0.20, 0.05, { c: tint * 0.75 }); B("beam", 0, top - 0.09, -D / 2 - 0.012, W, 0.20, 0.05, { c: tint * 0.75 }); B("beam", 0, base + 0.05, D / 2 + 0.02, W + 0.06, 0.14, 0.06, { c: 0.6 });
  /* windows: glass set back, sash, sill, shutters */
  const win = (px, py, side, lit = true, sw = 0.92, h = 1.35) => { const e = new T.Matrix4(); if (side === "f") e.makeTranslation(px, py, D / 2); if (side === "b") e.makeRotationY(PI).setPosition(px, py, -D / 2); if (side === "r") e.makeRotationY(PI / 2).setPosition(W / 2, py, px); if (side === "l") e.makeRotationY(-PI / 2).setPosition(-W / 2, py, px); e.premultiply(m); const Q = (mat, a, b, c, w, h2, d, z = {}) => box(mat, a, b, c, w, h2, d, { m: e, ...z });
    Q(lit ? "glass" : "pane", 0, 0, 0.012, sw, h, 0.02, { uv: 1, off: 0 }); for (const s of [-1, 1]) { Q("beam", s * (sw / 2 + 0.045), 0, 0.045, 0.10, h + 0.2, 0.09, { c: tint }); Q("beam", s * (sw / 2 + 0.36), 0, 0.045, 0.46, h + 0.06, 0.035, { c: o.shut || [0.26, 0.31, 0.25], rz: s > 0 && R() < 0.25 ? 0.07 : 0 }); for (let i = 0; i < 9; i++) Q("beam", s * (sw / 2 + 0.36), -h / 2 + 0.13 + i * (h - 0.2) / 8.4, 0.066, 0.36, 0.035, 0.012, { rx: 0.5, c: (o.shut || [0.26, 0.31, 0.25]).map((c) => c * 0.75) }); }
    Q("beam", 0, h / 2 + 0.07, 0.055, sw + 0.32, 0.15, 0.11, { c: tint }); Q("beam", 0, -h / 2 - 0.05, 0.075, sw + 0.34, 0.075, 0.17, { c: tint * 0.9 }); Q("beam", 0, 0, 0.035, sw, 0.055, 0.045, { c: tint * 0.85 }); for (const s of [-1, 1]) { Q("beam", 0, (s * h) / 4, 0.028, 0.028, h / 2, 0.028, { c: tint * 0.85 }); Q("beam", 0, s * h * 0.25, 0.028, sw, 0.026, 0.028, { c: tint * 0.85 }); } };
  if (!o.barn) { const n = o.win ?? 2; for (const s of [-1, 1]) for (let i = 0; i < n / 2; i++) win(s * (W * (n > 2 ? 0.20 + i * 0.19 : 0.31)) + (o.doorX ? 0 : 0), base + 1.42, "f", R() < 0.8); if (o.two) for (const s of [-1, 0, 1]) win(s * W * 0.31, base + 1.42 + 2.35, "f", R() < 0.6); for (const s of ["l", "r"]) for (const t of D > 5 ? [-1, 1] : [0]) { win(t * D * 0.24, base + 1.42, s, R() < 0.6); if (o.two) win(t * D * 0.24, base + 1.42 + 2.35, s, R() < 0.4); } for (const s of [-1, 1]) win(s * W * 0.27, base + 1.42, "b", R() < 0.5); }
  if (o.porch) { const pd = 1.75, py = base - 0.03, ph = o.two ? 2.62 : min(H - 0.15, 2.62), pw = o.porchW || W; B("plank", 0, py, D / 2 + pd / 2, pw, 0.09, pd, { c: 0.85 }); B("beam", 0, py - 0.15, D / 2 + pd - 0.03, pw, 0.22, 0.05, { c: 0.55 }); B("dark", 0, py - 0.24, D / 2 + pd / 2, pw - 0.1, 0.3, pd - 0.12);
    const n = Math.round(pw / 2.0), big = o.columns; for (let i = 0; i <= n; i++) { const px = -pw / 2 + 0.12 + (i * (pw - 0.24)) / n, pz = D / 2 + pd - 0.13; if(abs(px)<.7)continue; if (big) { pole("beam", V(px, py, pz), V(px, base + H - 0.1, pz), 0.21, 0.175, { m, n: 18, c: 1.25, shade: foot }); B("beam", px, py + 0.09, pz, 0.54, 0.18, 0.54, { c: 1.2 }); B("beam", px, base + H - 0.16, pz, 0.52, 0.16, 0.52, { c: 1.2 }); } else { B("beam", px, py + ph / 2, pz, 0.13, ph, 0.13, { c: tint }); B("beam", px, py + ph - 0.15, pz, 0.21, 0.07, 0.21, { c: tint }); for (const s of [-1, 1]) if ((i > 0 || s > 0) && (i < n || s < 0)) B("beam", px + s * 0.21, py + ph - 0.27, pz, 0.055, 0.52, 0.06, { rz: s * -0.8, c: tint }); }
      const wc = new T.Vector3(px, 0, pz).applyMatrix4(m); posts.push([wc.x, wc.z, big ? 0.24 : 0.1]); if (i < n && !big && abs(px + (pw - 0.24) / n / 2 - (o.doorX || 0)) > 0.9) { const cx = px + (pw - 0.24) / n / 2, l = (pw - 0.24) / n; B("beam", cx, py + 0.82, pz, l, 0.06, 0.08, { c: tint }); B("beam", cx, py + 0.18, pz, l, 0.05, 0.05, { c: tint }); for (let k = 1; k < l / 0.17; k++) B("beam", cx - l / 2 + k * 0.17, py + 0.5, pz, 0.032, 0.62, 0.032, { c: tint * 0.9 }); const a = new T.Vector3(cx, 0, pz).applyMatrix4(m), dir = abs(cos(ry)) > 0.5; walls.push([a.x, a.z, dir ? l / 2 : 0.06, dir ? 0.06 : l / 2, 0.85 + base]); } }
    const rh = big ? base + H + 0.05 : py + ph + 0.12, ra = big ? 0.05 : 0.24; B(big ? "beam" : "shingle", 0, rh + (big ? 0.08 : 0.12), D / 2 + pd / 2, pw + 0.4, big ? 0.24 : 0.08, pd + 0.45, { rx: ra, c: big ? 1.1 : 0.95 }); B("beam", 0, py + (big ? H : ph) + 0.0, D / 2 + pd - 0.13, pw, 0.18, 0.13, { c: tint * 0.9 });
    for (let i = 0; i < 2; i++) B("plank", o.doorX || 0, 0.10 + i * 0.13, D / 2 + pd + 0.36 - i * 0.24, 1.7, 0.07, 0.32, { c: 0.8 }); const l = new T.Vector3((o.doorX || 0) + 0.95, py + ph - 0.55, D / 2 + pd - 0.35).applyMatrix4(m); if (o.lamp) lamp(l.x, l.y, l.z, true); }
  if (o.chim) { const cx = o.chim * (W / 2 + 0.28); B("stone", cx, (top + g + 1.0) / 2, 0, 0.72, top + g + 1.0, 1.05, { shade: foot }); B("stone", cx, 0.9, 0, 0.86, 1.8, 1.6, { shade: foot }); B("stone", cx, top + g + 1.02, 0, 0.86, 0.16, 1.2, { c: 0.8 }); }
  const s = abs(sin(ry)) > 0.5;
  shelter(x, z, (s ? D : W)+.6, (s ? W : D)+.6, top);
  if (o.porch) {
    const center = V(0,0,D/2+.875).applyMatrix4(m), span = (o.porchW || W)+.4;
    shelter(center.x,center.z,s ? 2.2 : span,s ? span : 2.2,o.columns ? top : 3.1);
  }
  return m;
}
/* a lantern: iron cage, glass, flame */
function lamp(x, y, z, hang) { box("iron", x, y - 0.13, z, 0.17, 0.03, 0.17); box("iron", x, y + 0.13, z, 0.19, 0.03, 0.19); box("iron", x, y + 0.17, z, 0.11, 0.06, 0.11); for (const s of [-1, 1]) for (const t of [-1, 1]) box("iron", x + s * 0.07, y, z + t * 0.07, 0.012, 0.25, 0.012); box("flame", x, y - 0.02, z, 0.035, 0.11, 0.035, { uv: 1 }); if (hang) pole("iron", V(x, y + 0.18, z), V(x, y + 0.42, z), 0.006, 0.006, { n: 5 }); lamps.push(V(x, y, z)); }

/* ---------- the place ---------- */
house(-11.2, 3.2, PI / 2, 7.4, 5.6, 2.9, { porch: 1, chim: -1, win: 2, lamp: 1, tint: 1.0 });
house(11.4, 8.6, -PI / 2, 7.8, 6.0, 3.0, { porch: 1, chim: 1, win: 4, dbl: 1, lamp: 1, tint: 0.92, shut: [0.30, 0.17, 0.14], door: [0.22, 0.27, 0.26] });
house(11.8, -8.6, -PI / 2, 8.2, 6.4, 5.1, { porch: 1, two: 1, chim: -1, win: 2, tint: 1.08, shut: [0.19, 0.24, 0.30] });
house(-12.0, -11.8, PI / 2, 8.0, 6.6, 4.2, { wall: "barn", barn: 1, tint: 0.9, gable: 2.9 });
house(0, -26.5, 0, 16, 7.5, 5.4, { porch: 1, columns: 1, two: 1, win: 4, dbl: 1, tint: 1.18, shut: [0.15, 0.20, 0.17], lamp: 1, chim: 1, gable: 2.2 });
house(-13.5, 16.2, PI / 2 - 0.0, 5.2, 4.4, 2.5, { wall: "barn", win: 2, chim: 1, tint: 0.8, shut: [0.22, 0.17, 0.13] });
house(14,17,PI,6.2,5.8,4.4,{gallery:true,wall:"clap",win:2});
/* split-rail fence, zigzag, the Virginia way */
function snake(x0, z0, x1, z1, solidIt = true) { const L = hypot(x1 - x0, z1 - z0), n = Math.round(L / 2.3), ux = (x1 - x0) / L, uz = (z1 - z0) / L; let p = null; for (let i = 0; i <= n; i++) { const o = (i % 2 ? 1 : -1) * 0.34, q = V(x0 + ux * (i * L) / n - uz * o, 0, z0 + uz * (i * L) / n + ux * o); if (p) for (let k = 0; k < 5; k++) { const y = 0.12 + k * 0.235 + (i % 2 ? 0.1 : 0), j = () => rr(-0.05, 0.05), d = q.clone().sub(p).normalize().multiplyScalar(0.28); pole("bark", V(p.x - d.x + j(), y + j(), p.z - d.z + j()), V(q.x + d.x + j(), y + j(), q.z + d.z + j()), rr(0.05, 0.075), rr(0.045, 0.065), { n: 6, c: rr(1.0, 1.5) }); } p = q; } if (solidIt) { const a = abs(ux) > 0.5; walls.push([(x0 + x1) / 2, (z0 + z1) / 2, a ? L / 2 : 0.35, a ? 0.35 : L / 2, 1.2]); } }
snake(-5.4, 11.5, -5.4, 20.5); snake(5.4, 14.6, 5.4, 21.5); snake(-21.6, -20, -21.6, 21, false); snake(21.6, -20, 21.6, 21, false); snake(-20, 22.6, -4, 22.6, false); snake(4, 22.6, 20, 22.6, false);
/* dry stone wall */
function rubble(x0, z0, x1, z1) { const L = hypot(x1 - x0, z1 - z0), a = abs(x1 - x0) > abs(z1 - z0), g = new T.DodecahedronGeometry(1, 1); for (let i = 0; i < L * 9; i++) { const t = R(), y = R() * 0.68, s = rr(0.11, 0.21), o = rr(-0.17, 0.17) * (1 - y * 0.7); g.userData = { round: [2, 1] }; eq.setFromEuler(new T.Euler(R() * 6, R() * 6, R() * 6)); em.compose(V(x0 + (x1 - x0) * t + (a ? 0 : o), y + 0.05, z0 + (z1 - z0) * t + (a ? o : 0)), eq, V(s * rr(1, 1.5), s * 0.75, s)); const c = rr(0.5, 1.2) * (0.55 + y * 0.6); put("stone", g, em, [c, c, c * 0.96]); } walls.push([(x0 + x1) / 2, (z0 + z1) / 2, a ? L / 2 : 0.26, a ? 0.26 : L / 2, 0.72]); }
rubble(5.6, 0.2, 9.2, 0.2); rubble(-8.6, -5.4, -5.4, -5.4); rubble(5.2, -15.6, 5.2, -12.8);
/* wagon */
{ const m = new T.Matrix4().makeRotationY(0.5).setPosition(4.6, 0, 4.1), B = (mat, a, b, c, w, h, d, e = {}) => box(mat, a, b, c, w, h, d, { m, ...e }); B("plank", 0, 0.78, 0, 1.25, 0.07, 2.9, { c: 0.9 }); for (const s of [-1, 1]) { for (let k = 0; k < 2; k++) B("plank", s * 0.64, 0.95 + k * 0.23, 0, 0.045, 0.21, 2.9, { rz: s * -0.12, c: 0.85 }); for (let k = -1; k < 2; k++) B("beam", s * 0.68, 0.98, k * 1.2, 0.05, 0.6, 0.07, { c: 0.6 }); } for (const s of [-1, 1]) B("plank", 0, 1.03, s * 1.45, 1.25, 0.4, 0.05, { c: 0.8 }); for (const z of [-0.95, 0.95]) { const r = z > 0 ? 0.52 : 0.62; pole("beam", V(-0.85, r, z), V(0.85, r, z), 0.05, 0.05, { m, c: 0.5 }); for (const s of [-1, 1]) { const t = new T.TorusGeometry(r - 0.03, 0.035, 8, 30); t.rotateY(PI / 2); t.userData = { round: [3, 0.2] }; em.makeTranslation(s * 0.80, r, z).premultiply(m); put("beam", t, em, [0.6, 0.55, 0.5]); const t2 = new T.TorusGeometry(r, 0.018, 6, 30); t2.rotateY(PI / 2); t2.userData = { round: [3, 0.2] }; put("iron", t2, em); pole("beam", V(s * 0.70, r, z), V(s * 0.90, r, z), 0.085, 0.07, { m, c: 0.5 }); for (let k = 0; k < 12; k++) { const a = (k * PI) / 6; pole("beam", V(s * 0.80, r, z), V(s * 0.80, r + sin(a) * (r - 0.05), z + cos(a) * (r - 0.05)), 0.018, 0.014, { m, n: 5, c: 0.6 }); } } } pole("beam", V(0, 0.55, 1.4), V(0, 0.12, 4.0), 0.05, 0.035, { m, c: 0.6 }); walls.push([4.6, 4.1, 1.35, 1.6, 1.3]);
  for (let i = 0; i < 5; i++) { const t = new T.SphereGeometry(0.27, 9, 7); t.userData = { round: [1.6, 0.8] }; em.compose(V(rr(-0.3, 0.3), 1.0 + (i > 2 ? 0.26 : 0), -1.0 + i * 0.42), new T.Quaternion(), V(1.2, 0.62, 0.9)).premultiply(m); put("hay", t, em, [0.75, 0.68, 0.55]); } }
/* barrels, crates, trough, well, hitching rails, hay */
function barrel(x, z, y = 0, s = 1) { const pr = [[0, 0.24], [0.12, 0.275], [0.4, 0.31], [0.68, 0.275], [0.8, 0.24]]; for (let i = 0; i < 4; i++) pole("plank", V(x, y + pr[i][0] * s, z), V(x, y + pr[i + 1][0] * s, z), pr[i][1] * s, pr[i + 1][1] * s, { n: 18, c: 0.8, shade: foot }); for (const k of [0.13, 0.28, 0.52, 0.67]) { const r = (0.31 - ((k - 0.4) ** 2) * 0.43 + 0.004) * s; pole("iron", V(x, y + (k - 0.02) * s, z), V(x, y + (k + 0.02) * s, z), r, r, { n: 18 }); } if (!y) posts.push([x, z, 0.3 * s]); }
function crate(x, y, z, s, ry) { box("plank", x, y + s / 2, z, s, s, s, { ry, c: 0.8, along: false, shade: foot }); const m = new T.Matrix4().makeRotationY(ry).setPosition(x, y, z); for (const a of [-1, 1]) for (const b of [-1, 1]) { box("beam", (a * s) / 2, s / 2, (b * s) / 2, 0.07, s + 0.02, 0.07, { m, c: 0.65 }); box("beam", 0, a > 0 ? s - 0.03 : 0.04, (b * s) / 2, s, 0.07, 0.05, { m, c: 0.65 }); box("beam", (b * s) / 2, a > 0 ? s - 0.03 : 0.04, 0, 0.05, 0.07, s, { m, c: 0.65 }); } if (!y) walls.push([x, z, s / 2 + 0.03, s / 2 + 0.03, s]); }
for (const [x, z] of [[-7.2, 7.4], [-7.7, 6.9], [7.2, 12.9], [7.3, 4.2], [7.6, -13.1], [-7.9, -16.4], [-7.2, -16.8], [4.6, -18.6]]) barrel(x, z); barrel(-7.45, 7.15, 0.8, 0.92);
crate(6.9, 0, 3.3, 0.72, 0.2); crate(6.8, 0.72, 3.35, 0.5, 0.7); crate(-6.7, 0, -8.2, 0.85, 0.1); crate(-6.9, 0, -9.2, 0.7, 0.5); crate(-6.75, 0.85, -8.3, 0.55, 0.9); crate(2.9, 0, -13.5, 0.8, 0.3); crate(3.9, 0, -13.7, 0.65, 0.8);
{ const [x, z] = [-3.8, 8.0]; for (let i = 0; i < 3; i++) { const g = new T.TorusGeometry(0.68, 0.15, 8, 22); g.rotateX(PI / 2); g.userData = { round: [4.2, 0.9] }; em.makeTranslation(x, 0.14 + i * 0.27, z); put("stone", g, em, [0.6 + i * 0.2, 0.6 + i * 0.2, 0.58 + i * 0.2]); } pole("dark", V(x, 0.5, z), V(x, 0.52, z), 0.6, 0.6, { n: 20 }); for (const s of [-1, 1]) box("beam", x + s * 0.76, 1.15, z, 0.12, 2.3, 0.12, { c: 0.7 }); pole("beam", V(x - 0.85, 1.72, z), V(x + 0.95, 1.72, z), 0.065, 0.065, { c: 0.6 }); for (const s of [-1, 1]) box("shingle", x, 2.42, z + s * 0.36, 2.1, 0.06, 0.95, { rx: s * 0.62 }); pole("hay", V(x, 1.7, z), V(x, 1.02, z), 0.014, 0.014, { n: 5 }); pole("plank", V(x, 0.78, z), V(x, 1.04, z), 0.11, 0.14, { n: 12, c: 0.7 }); posts.push([x, z, 0.85]); walls.push([x, z, 0.6, 0.6, 0.8]); }
for (const [x, z] of [[-6.6, 0.6], [6.9, 6.8]]) { box("beam", x, 0.55, z, 0.11, 1.1, 0.11, { c: 0.7 }); box("beam", x, 0.55, z + 1.7, 0.11, 1.1, 0.11, { c: 0.7 }); pole("bark", V(x, 1.02, z - 0.2), V(x, 1.02, z + 1.9), 0.05, 0.05, { c: 1.3 }); posts.push([x, z, 0.1], [x, z + 1.7, 0.1]); }
for (const [x, z, r] of [[-8.2, -7.3, 0.2], [-16.6, -4.6, 1.1], [16.2, 1.6, 0.4]]) for (let i = 0; i < 2; i++) { const g = new T.CylinderGeometry(0.62, 0.62, 1.1, 20); g.rotateZ(PI / 2); g.userData = { round: [2.4, 1] }; eq.setFromEuler(new T.Euler(0, r + i * 0.3, 0)); em.compose(V(x + i * 0.5, 0.6, z + i * 1.35), eq, V(1, 1, 1)); put("hay", g, em, [0.8, 0.68, 0.42], 0, foot); posts.push([x + i * 0.5, z + i * 1.35, 0.7]); }
/* lamp posts along the road */
for (const [x, z] of [[-3.3, 1.8], [3.3, -5.6], [-3.3, -14.4], [3.4, 11.6]]) { box("beam", x, 1.3, z, 0.12, 2.6, 0.12, { c: 0.55, shade: foot }); const s = x > 0 ? -1 : 1; box("beam", x + s * 0.24, 2.5, z, 0.62, 0.08, 0.08, { c: 0.55 }); box("beam", x + s * 0.18, 2.32, z, 0.05, 0.42, 0.05, { rz: s * -0.8, c: 0.5 }); lamp(x + s * 0.47, 2.12, z, true); posts.push([x, z, 0.1]); }
// The meeting-house bell is the landmark at the end of the main street.
{
  const z = -26.5;
  const trim = { c: [1.25, 1.12, .89], off: 0 };
  box("clap", 0, 7.97, z, 2.32, 1.46, 2.32, trim);
  box("beam", 0, 8.67, z, 2.60, .19, 2.60, trim);
  for (const x of [-.93,.93]) for (const side of [-.93,.93]) {
    box("beam", x, 9.35, z+side, .19, 1.4, .19, trim);
    box("beam", x, 9.99, z+side, .31, .18, .31, trim);
  }
  box("beam", 0, 9.91, z, 2.14, .14, .19, {c:.62,off:0});
  const bell = new T.LatheGeometry([
    new T.Vector2(.09,0),new T.Vector2(.29,-.07),new T.Vector2(.34,-.31),
    new T.Vector2(.40,-.49),new T.Vector2(.59,-.63),new T.Vector2(.60,-.69),
    new T.Vector2(.51,-.68),new T.Vector2(.33,-.43)
  ].reverse(),20);
  put("iron",bell,new T.Matrix4().makeTranslation(0,9.83,z),[1.55,1.05,.57]);
  pole("iron",V(0,9.04,z),V(0,9.68,z),.09,.055,{n:8});
  box("beam",0,10.1,z,2.65,.18,2.65,trim);
  pole("shingle",V(0,10.18,z),V(0,11.57,z),1.86,.09,{n:4});
  pole("iron",V(0,11.55,z),V(0,12.14,z),.047,.021,{n:6});
  box("iron",.13,11.92,z,.71,.065,.05,{off:0});
}
// Sagged telegraph lines follow the east shoulder down to the field station.
{
  const x = 5.2, stops = [18,5,-7,-18.5];
  for (const z of stops) {
    pole("bark",V(x,0,z),V(x,5.8,z),.115,.079,{n:7,shade:foot});
    posts.push([x,z,.13]);
    box("beam",x,5.48,z,1.62,.13,.12,{c:.73,off:0});
    for (const side of [-.62,.62])
      pole("pane",V(x+side,5.54,z),V(x+side,5.72,z),.068,.052,{n:7});
  }
  for (let i=1;i<stops.length;i++) for(const side of [-.62,.62]) {
    let prev=V(x+side,5.69,stops[i-1]);
    for(let j=1;j<=8;j++){
      const u=j/8, next=V(x+side,5.69-1.58*u*(1-u),stops[i-1]+u*(stops[i]-stops[i-1]));
      pole("dark",prev,next,.016,.016,{n:4}); prev=next;
    }
  }
}
/* campfire by the barn */
{ const [x, z] = [-5.6, -13.2]; for (let i = 0; i < 9; i++) { const a = i * 0.7, g = new T.DodecahedronGeometry(0.13, 1); g.userData = { round: [1, 0.5] }; em.makeTranslation(x + cos(a) * 0.5, 0.06, z + sin(a) * 0.5); put("stone", g, em, [0.5, 0.48, 0.46]); } for (let i = 0; i < 5; i++) { const a = i * 1.26; pole("bark", V(x + cos(a) * 0.4, 0.05, z + sin(a) * 0.4), V(x - cos(a) * 0.05, 0.38, z - sin(a) * 0.05), 0.05, 0.04, { n: 6, c: 0.35 }); } fires.push(V(x, 0.15, z)); posts.push([x, z, 0.5]); }
/* the pen */
export const gate = new T.Group(), LOCK = V(-5.0, 0, -1.6); export const PEN = [-5.0, -3.0];
const penBins = {}; { const keep = { ...bins }; for (const k in bins) delete bins[k]; for (let i = 0; i <= 13; i++) for (const s of [-1, 1]) pole("bark", V(-6.5 + i * 0.235, 0, -3.0 + s * 1.3), V(-6.5 + i * 0.235, rr(2.15, 2.4), -3.0 + s * 1.3), 0.055, 0.045, { n: 6, c: rr(0.9, 1.4), shade: foot }); for (let i = 1; i < 11; i++) for (const s of [-1, 1]) pole("bark", V(-5.0 + s * 1.53, 0, -4.3 + i * 0.236), V(-5.0 + s * 1.53, rr(2.15, 2.4), -4.3 + i * 0.236), 0.055, 0.045, { n: 6, c: rr(0.9, 1.4), shade: foot }); for (const y of [0.5, 1.75]) { for (const s of [-1, 1]) { box("beam", -5.0, y, -3.0 + s * 1.36, 3.2, 0.11, 0.07, { c: 0.6 }); box("beam", -5.0 + s * 1.59, y, -3.0, 0.07, 0.11, 2.8, { c: 0.6 }); } } box("iron", -5.0, 1.15, -1.62, 0.18, 0.24, 0.07, { c: [0.9, 0.75, 0.5] }); for (const k in bins) penBins[k] = bins[k]; for (const k in bins) delete bins[k]; Object.assign(bins, keep); }
const penWall = [-5.0, -3.0, 1.6, 1.4, 2.2]; export function setGate(on) { gate.visible = on; const i = walls.indexOf(penWall); if (on && i < 0) walls.push(penWall); if (!on && i >= 0) walls.splice(i, 1); }

/* ---------- surfaces ---------- */
const flat = (o, k = "flat") => hook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...o }), k);
const M = { clap: surface("clap"), barn: surface("barn"), shingle: surface("shingle"), stone: surface("stone"), plank: surface("plank"), bark: surface("bark"), iron: flat({ color: 0x3a3836, metalness: 0.9, roughness: 0.5 }), dark: flat({ color: 0x0b0908, roughness: 1 }) };
M.beam = M.plank.clone(); M.beam.color.set(0xd8cdbd); hook(M.beam, "packed", PACKED); M.hay = surface("turf"); M.hay.color.setRGB(1.9, 1.55, 0.95);
M.flame = hook(new T.MeshBasicMaterial({ color: new T.Color(9, 4.6, 1.5) }), "basic");
/* lit windows: a room behind the glass, drawn by the angle you look in at */
const pane = (lit) => hook(new T.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.08, metalness: 0, envMapIntensity: 1.6 }), "pane" + lit, (s) => {
  s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 color; varying vec2 vP; varying vec3 vW,vNw;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP=uv; vW=position; vNw=normal;");
  s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vP; varying vec3 vW,vNw; uniform float uTime; float h1(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}").replace("#include <emissivemap_fragment>", lit ? `{vec3 n=normalize(vNw), v=normalize(vW-cameraPosition), t=normalize(cross(vec3(0,1,0),n)); float id=h1(floor(vW.xz*.5)); vec2 p=vP; float z=-dot(v,n); vec2 q=p+vec2(dot(v,t),v.y)/max(z,.15)*vec2(.9); float back=smoothstep(.9,.0,length(q-vec2(.15+id*.3,.1))); float cur=smoothstep(.17,.30,abs(p.x)+.05*sin(p.y*9.+id*6.)+.07*(p.y+.5)); float fold=.75+.25*sin(p.x*95.+sin(p.y*4.)*2.); float fl=.90+.07*sin(uTime*9.+id*40.)+.05*sin(uTime*23.+id*11.); vec3 room=vec3(1.,.46,.15)*(.18+1.6*back)*fl; room*=.55+.45*step(.06,abs(q.x+.35)); vec3 cu=vec3(1.,.55,.24)*.55*fold*fl; totalEmissiveRadiance+=mix(room,cu,cur*.85)*1.05;}` : "");
});
M.glass = pane(1); M.pane = pane(0);
function flush(from, into) { for (const k in from) { const b = from[k], g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(b.p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(b.n, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(b.u, 2)); g.setAttribute("color", new T.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i); const m = new T.Mesh(g, M[k]); m.castShadow = !["glass", "pane", "flame"].includes(k); m.receiveShadow = true; into.add(m); } }
const town = new T.Group(); scene.add(town); flush(bins, town); flush(penBins, gate); scene.add(gate);

// Stacked tobacco hogsheads divide the loading yard into two fighting lanes.
const yard = new T.Group();
const layoutLists = [walls, posts, lamps, fires, galleries];
const townLayout = layoutLists.map(list => list.splice(0));
const townRoof = swapRoofMap(new Uint8Array(256 * 256));
for (const k in bins) delete bins[k];

// Quarters and cookhouse face a common green. Across the fields stands the drying barn.
for (const x of [-14, -7, 0]) {
  house(x, 12, PI, 4.4, 3.6, 2.1, { wall: "barn", chim: 1, tint: .72, win: 2 });
}
house(-13, -8, PI/2, 6, 4, 2.7, { wall: "barn", chim: 1, tint: .65 });
house(12, -13, 0, 9, 5, 4.8, { wall: "barn", barn: 1, gable: 3.4 });
house(-10, -19, 0, 10, 5, 4.5, { porch: 1, two: 1, win: 4, lamp: 1 });
for (const x of [5, 7, 9, 11, 13]) {
  for (let z=0; z<=12; z+=1.1) {
    box("beam", x, .46, z, .055, .92, .055);
    for (const side of [-1, 1]) {
      box("hay", x+side*.22, .53, z, .55, .06, .32, {rz:side*.37,c:[.28,.47,.19]});
    }
  }
}
house(16,16,PI,6.4,5.8,4.5,{gallery:true,wall:"barn",barn:1});
// Open-sided packing shed where Ruth stashes the friends’ supplies.
for (const x of [3, 7]) for (const z of [-6, -3]) {
  box("beam", x, 1.4, z, .22, 2.8, .22);
  posts.push([x,z,.16]);
}
box("shingle",5,2.85,-4.5,5.1,.16,4.2,{rx:.12});
shelter(5,-4.5,5.1,4.2,2.85);
crate(6,0,-5,1,0);
for (const [x,z] of [[4,-3],[-6,9],[12,-10],[-12,-6]]) {
  box("beam",x,1.15,z,.14,2.3,.14);
  lamp(x,2.2,z,true);
  posts.push([x,z,.12]);
}
for (const [x, z, count] of [[-1.9, 3.4, 3], [2.4, -8.5, 3], [2, 10, 2]]) {
  for (let i = 0; i < count; i++) {
    const cz = z + i * 1.04;
    pole("plank", V(x, 0, cz), V(x, 1.22, cz), .51, .50, { n: 12 });
    for (const y of [.15, .96]) pole("iron", V(x, y, cz), V(x, y+.055, cz), .52, .52, { n: 12 });
  }
  walls.push([x, z+(count-1)*.52, .52, count*.52, 1.22]);
}
flush(bins, yard);
scene.add(yard);
yard.visible = false;
const yardRoof = swapRoofMap(townRoof);
const yardLayout = layoutLists.map((list,i) => list.splice(0,list.length,...townLayout[i]));
export function setYard(active) {
  EDGE.z0=active?-21:-31;
  if (yard.visible === active) return;
  setGate(false);
  const old = active ? townLayout : yardLayout;
  const next = active ? yardLayout : townLayout;
  layoutLists.forEach((list,i) => {
    const shared = list.filter(item => !old[i].includes(item));
    list.splice(0,list.length,...next[i],...shared);
  });
  yard.visible = active;
  town.visible = !active;
  swapRoofMap(active ? yardRoof : townRoof);
}

/* ---------- ground ---------- */
{ const g = new T.PlaneGeometry(150, 150, 110, 110); g.rotateX(-PI / 2); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), d = max(0, max(abs(x) - 24, max(z - 25, -z - 32))); P.setY(i, d ? min(1, d / 12) * (0.5 + sin(x * 0.21) * 0.6 + cos(z * 0.17 + 1) * 0.6) : 0); } g.computeVertexNormals();
  const m = new T.MeshStandardMaterial({ map: tex("dirt", true), normalMap: tex("dirt_n"), roughness: 1 }), T2 = { t2: { value: tex("turf", true) }, n2: { value: tex("turf_n") }, gr: { value: tex("grime") } };
  hook(m, "ground", (s) => { Object.assign(s.uniforms, T2); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW=position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vW; uniform sampler2D t2,n2,gr; uniform float uWet,uTime,uSnow; float mk_,wet_; vec4 pk_;")
      .replace("#include <map_fragment>", `vec2 p=vW.xz; vec4 g0=texture2D(gr,p*.031), g1=texture2D(gr,p*.13+.4); float w=g0.r*.6+g1.r*.4-.5; float road=abs(p.x+sin(p.y*.16)*.35); float a=smoothstep(2.1,3.7,road+w*2.6); float yard=smoothstep(6.5,3.,length((p-vec2(-7.2,-11.8))*vec2(.8,1.)))+smoothstep(4.5,2.,length(p-vec2(7.,8.4)))+smoothstep(4.,1.5,length(p-vec2(-6.6,3.2)))+smoothstep(3.6,1.6,length(p-vec2(-5.,-2.4)))+smoothstep(8.5,5.,length((p-vec2(0.,-21.))*vec2(.7,1.))); mk_=a*(1.-clamp(yard*(.75+w),0.,1.));
       vec3 d0=texture2D(map,p*.36).rgb, d1=texture2D(map,p*.117+.3).rgb; vec3 dd=mix(d0,d1,.42); float rut=smoothstep(.34,.10,abs(abs(road)-.92))*.8+0.; dd*=1.-.26*rut; vec3 gg=mix(texture2D(t2,p*.42).rgb,texture2D(t2,p*.143+.6).rgb,.40)*(.80+.50*g1.b); mk_=smoothstep(.30,.70,mk_+(g1.b-.5)*.5); vec3 al=mix(dd,gg*vec3(.95,.92,.85),mk_);
       wet_=uWet*(1.-mk_)*smoothstep(.50,.66,g0.r*.55+g1.b*.25+rut*.34); al*=mix(1.,.62,uWet*(1.-mk_*.6)); al*=mix(1.,.50,wet_); float frost = uSnow*smoothstep(.15,.8,g0.r*.48+g1.b*.5+mk_*.24-rut*.36);
       al=mix(al,vec3(.63,.69,.74),frost*.83); diffuseColor.rgb*=al*(.85+.3*g0.b);
       pk_=mix(texture2D(normalMap,p*.36),texture2D(n2,p*.42),mk_);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(pk_.z,.60,uWet*(1.-mk_)*.7); roughnessFactor=mix(roughnessFactor,.035,wet_);")
      .replace("#include <normal_fragment_maps>", "{vec2 e=(pk_.xy*2.-1.)*(1.-wet_)*mix(1.,.8,mk_); vec3 nw=normalize(vec3(e.x,sqrt(max(0.,1.-dot(e,e))),-e.y)); normal=normalize((viewMatrix*vec4(nw,0.)).xyz);}"); });
  const gm = new T.Mesh(g, m); gm.receiveShadow = true; gm.renderOrder = 1; /* the dearest surface goes last, so nothing hidden is painted */ scene.add(gm); }

/* ---------- grass: clumps of bent blades that lean with the wind and part near the player ---------- */
export const grassU = { uFoot: { value: V() }, uFar: { value: 34 } };
/* grass grows as far as the graphics level can carry it. Patches past that are not drawn at all */
const patches = [], ring = [];
/* the far woods thin out on a phone */
export function thinWoods(k) { for (const [im, n] of ring) im.count = Math.ceil(n * k); }
export function tendGrass(p, far) { if(!virginia.visible)return; grassU.uFar.value = far; for (const im of patches) { const s = im.boundingSphere, c = s.center; im.visible = hypot(c.x - p.x, c.z - p.z) - s.radius < far; } }
const grassMat = hook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: T.DoubleSide }), "grass", (s) => { s.uniforms.uFoot = grassU.uFoot; s.uniforms.uFar = grassU.uFar; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime,uCloud; uniform vec3 uFoot; uniform float uFar; varying float vH;").replace("#include <begin_vertex>", `vec3 transformed=position; vec4 iw=instanceMatrix*vec4(0.,0.,0.,1.); float hh=position.y; vH=clamp(hh*2.2,0.,1.); float fd=distance(iw.xyz,cameraPosition); transformed*=smoothstep(uFar,uFar*.68,fd);`).replace("#include <project_vertex>", `vec4 mvPosition=instanceMatrix*vec4(transformed,1.); float wv=sin(uTime*1.3-mvPosition.x*.45-mvPosition.z*.30)*(.52+.32*sin(uTime*.52-mvPosition.x*.13-mvPosition.z*.07))+sin(uTime*2.9+mvPosition.x*1.7+mvPosition.z*1.1)*.22+.35; mvPosition.xz+=vec2(.9,.35)*wv*hh*hh*(.60+.56*uCloud); vec2 aw=mvPosition.xz-uFoot.xz; float al=length(aw); mvPosition.xz+=aw/max(al,.05)*smoothstep(.75,.0,al)*hh*.7; mvPosition.y-=smoothstep(.7,.0,al)*hh*.5; mvPosition=viewMatrix*mvPosition; gl_Position=projectionMatrix*mvPosition;`).replace("#include <defaultnormal_vertex>", "vec3 transformedNormal=normalize((viewMatrix*vec4(normalize(vec3(objectNormal.x*.35,1.,objectNormal.z*.35)),0.)).xyz);");
  s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vH;").replace("#include <normal_fragment_begin>", "vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;").replace("#include <color_fragment>", "diffuseColor.rgb*=vColor.rgb*(.22+.95*vH);").replace("#include <aomap_fragment>", "{\n#if NUM_DIR_LIGHTS>0\n float tr=pow(max(dot(-normalize(vViewPosition),directionalLights[0].direction),0.),3.); reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*tr*vH*.55;\n#endif\n}"); });
{ const mk = (n, h0) => { const p = [], N = [], c = [], I = []; for (let i = 0; i < n; i++) { const a = R() * 6.28, r = R() * 0.16, x = cos(a) * r, z = sin(a) * r, h = h0 * rr(0.55, 1.1), w = rr(0.006, 0.011), b = R() * 6.28, l = rr(0.10, 0.34) * h0 * 2, dx = cos(b), dz = sin(b), t = rr(0.7, 1.15), o = p.length / 3; for (const [u, q] of [[0, 1], [0.5, 0.8], [1, 0]]) { const bx = x + dx * l * u * u, bz = z + dz * l * u * u; if (q) { p.push(bx - dz * w * q, h * u, bz + dx * w * q, bx + dz * w * q, h * u, bz - dx * w * q); N.push(dx, 1, dz, dx, 1, dz); c.push(t, t, t, t, t, t); } else { p.push(bx, h * (1 - l * 0.3), bz); N.push(dx, 1, dz); c.push(t, t, t); } } I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); } const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); g.setAttribute("color", new T.Float32BufferAttribute(c, 3)); g.setIndex(I); return g; };
  const G = [mk(13, 0.26), mk(15, 0.52)], cells = {}; const road = (x, z) => abs(x + sin(z * 0.16) * 0.35);
  const bare = (x, z) => (hypot((x + 7.2) * 0.8, z + 11.8) < 5.2) || hypot(x - 7, z - 8.4) < 3.2 || hypot(x + 6.6, z - 3.2) < 2.4 || hypot(x + 5, z + 2.4) < 2.4 || hypot(x * 0.7, z + 21) < 6.2 || walls.some(([a, b, w, d, h]) => h > 1.25 && abs(x - a) < w + 0.1 && abs(z - b) < d + 0.1);
  for (let i = 0; i < 17000; i++) { const x = rr(-34, 34), z = rr(-34, 34), q = road(x, z); if (q < 2.5 + R() * 1.3 || bare(x, z)) continue; const tall = R() < (q > 5 ? 0.42 : 0.12) || walls.some(([a, b, w, d]) => abs(x - a) < w + 0.55 && abs(z - b) < d + 0.55), k = (tall ? 1 : 0) + "," + Math.floor(x / 9) + "," + Math.floor(z / 9); (cells[k] ??= []).push([x, z]); }
  const m = new T.Matrix4(), c = new T.Color(), pal = [[0.46, 0.38, 0.17], [0.34, 0.32, 0.13], [0.55, 0.44, 0.22], [0.27, 0.29, 0.11], [0.60, 0.46, 0.24]]; for (const k in cells) { const L = cells[k], im = new T.InstancedMesh(G[+k[0]], grassMat, L.length); L.forEach(([x, z], i) => { const s = rr(0.7, 1.3); m.compose(V(x, 0, z), eq.setFromAxisAngle(V(0, 1, 0), R() * 6.28), V(s * 1.15, s, s * 1.15)); im.setMatrixAt(i, m); const p = pal[(R() * 5) | 0], t = rr(0.55, 1.0); im.setColorAt(i, c.setRGB(p[0] * t, p[1] * t, p[2] * t)); }); im.computeBoundingSphere(); im.boundingSphere.radius += 1; im.receiveShadow = true; patches.push(im); scene.add(im); } }

/* ---------- trees ---------- */
const leafMat = (name) => {
  const m = new T.MeshStandardMaterial({ map: tex(name, true, false), alphaTest: .42,
    side: T.DoubleSide, roughness: .8, vertexColors: true });
  return hook(m, "leaf", (s) => {
    // World-space gusts keep adjacent crowns moving together regardless of trunk rotation.
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
      uniform float uTime,uCloud,uSnow;`)
      .replace("#include <begin_vertex>", `
        vec3 transformed=position;
        vec3 wp=(instanceMatrix*vec4(position,1.)).xyz;
        float bend=max(position.y-1.5,0.);
        float gust=sin(uTime*1.3-wp.x*.45-wp.z*.30)*(.85+.45*sin(uTime*.52-wp.x*.13-wp.z*.07));
        float flit=sin(uTime*3.7+wp.y*2.+wp.z*1.7);
        vec3 offset=vec3(.9,0.,.35)*bend*(.023+.028*uCloud)*(.48+gust+.28*flit);
        transformed+=transpose(mat3(instanceMatrix))*offset;
        transformed.y-=uSnow*bend*.012;
      `);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      uniform float uSnow;`).replace("#include <color_fragment>", `#include <color_fragment>
        float dust=smoothstep(.42,.98,(vNormal*mat3(viewMatrix)).y);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58,.66,.72),dust*uSnow*.65);`)
      .replace("#include <normal_fragment_begin>", "vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;")
      .replace("#include <aomap_fragment>", `{
        #if NUM_DIR_LIGHTS>0
          float tr=pow(max(dot(-normalize(vViewPosition),directionalLights[0].direction),0.),2.);
          reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*tr*.45;
        #endif
      }`);
  });
};
function tree(kind) { const save = {}; for (const k in bins) { save[k] = bins[k]; delete bins[k]; } const lp = [], ln = [], lu = [], lc = [], li = []; const card = (p, dir, s, c0) => { const up = dir.clone().normalize(), a = V(R() - 0.5, R() - 0.5, R() - 0.5).cross(up).normalize(), o = lp.length / 3, n = p.clone().sub(c0).normalize(); for (const [x, y, u, v] of [[-0.5, 0, 0, 0], [0.5, 0, 1, 0], [0.5, 1, 1, 1], [-0.5, 1, 0, 1]]) { lp.push(p.x + (a.x * x + up.x * y) * s, p.y + (a.y * x + up.y * y) * s, p.z + (a.z * x + up.z * y) * s); ln.push(n.x, n.y * 0.7 + 0.45, n.z); lu.push(u, v); const t = rr(0.55, 1.1); lc.push(t, t, t); } li.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  if (kind === "pine") { const H = rr(9, 12); pole("bark", V(0, -0.3, 0), V(0, H, 0), 0.20, 0.03, { n: 9, h: 5 }); for (let y = 1.7; y < H; y += 0.40) { const l = (1 - y / H) * 2.9 + 0.35, n = 6; for (let i = 0; i < n; i++) { const a = i * (6.283 / n) + y * 2.3 + rr(-0.2, 0.2); card(V(cos(a) * 0.1, y, sin(a) * 0.1), V(cos(a), rr(-0.30, 0.02), sin(a)), l * rr(0.8, 1.15), V(0, y - 1.5, 0)); } } card(V(0, H - 0.8, 0), V(0, 1, 0), 1.3, V(0, H - 2, 0)); }
  else { const H = rr(2.2, 3.0), bare = kind === "bare", tips = []; const grow = (p, d, l, r, n) => { const bend = 3; let q = p.clone(), e = d.clone(); for (let i = 0; i < bend; i++) { const t = q.clone().addScaledVector(e, l / bend); pole("bark", q, t, r * (1 - (i / bend) * 0.35), r * (1 - ((i + 1) / bend) * 0.35), { n: n > 2 ? 9 : 5 }); q = t; e.add(V(rr(-0.22, 0.22), rr(-0.05, 0.22), rr(-0.22, 0.22))).normalize(); } if (!n) { tips.push([q, e]); return; } const k = n > 2 ? 4 : 3; for (let i = 0; i < k; i++) { const a = i * (6.283 / k) + R() * 1.4, s = rr(0.55, 1.0), x = V(cos(a) * s, rr(0.25, 0.75), sin(a) * s).normalize(); grow(q, e.clone().multiplyScalar(0.55).add(x).normalize(), l * rr(0.58, 0.76), r * 0.58, n - 1); } if (n < 3) tips.push([q, e]); }; pole("bark", V(0.0, -0.3, 0), V(0, 0.55, 0), 0.42, 0.27, { n: 10 }); grow(V(0, 0.4, 0), V(rr(-0.1, 0.1), 1, rr(-0.1, 0.1)).normalize(), H, 0.27, 3); const c0 = V(0, H + 1.3, 0); if (!bare) for (const [p, d] of tips) for (let i = 0; i < 3; i++) card(p, d.clone().add(V(rr(-0.9, 0.9), rr(-0.5, 0.6), rr(-0.9, 0.9))), rr(0.95, 1.6), c0); }
  // Flared buttresses tie the trunk into the dirt without affecting the seeded layout.
  for (let i = 0; i < 6; i++) {
    const a = i * PI/3 + .19*sin(7*i), r = kind === "pine" ? .57 : .82+.19*cos(3*i);
    pole("bark", V(.11*cos(a),.42+.13*sin(4*i),.11*sin(a)), V(r*cos(a),-.06,r*sin(a)),
      kind === "pine" ? .095 : .155, .036, { n: 5, shade: foot });
  }
  const b = bins.bark, g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(b.p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(b.n, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(b.u, 2)); g.setAttribute("color", new T.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i); for (const k in bins) delete bins[k]; Object.assign(bins, save);
  let l = null; if (lp.length) { l = new T.BufferGeometry(); l.setAttribute("position", new T.Float32BufferAttribute(lp, 3)); l.setAttribute("normal", new T.Float32BufferAttribute(ln, 3)); l.setAttribute("uv", new T.Float32BufferAttribute(lu, 2)); l.setAttribute("color", new T.Float32BufferAttribute(lc, 3)); l.setIndex(li); } return [g, l]; }
{ const kinds = [["oak", tree("oak")], ["oak", tree("oak")], ["bare", tree("bare")], ["pine", tree("pine")], ["pine", tree("pine")]], spots = kinds.map(() => []), oakM = leafMat("oak"), pineM = leafMat("pine"); const near = [[-7.6, 11.8, 0], [7.8, 17.6, 1], [15.8, 1.0, 2], [-17.5, 8.8, 1], [17.6, -16.4, 0], [-18.4, -4.0, 2], [8.6, -17.8, 2], [-8.8, 19.6, 0], [17.4, 16.6, 0], [-19.2, -18.6, 1]]; for (const [x, z, k] of near) { spots[k].push([x, z, rr(0.85, 1.05)]); posts.push([x, z, 0.36]); walls.push([x, z, 0.24, 0.24, 3]); }
  for (let i = 0; i < 190; i++) { const a = R() * 6.283, r = rr(27, 58), x = cos(a) * r, z = sin(a) * r * 1.05; if (max(abs(x) - 22.6, max(z - 23.8, -z - 33)) < 0 || (abs(x) < 3.5 && z > 0)) continue; const k = [0, 1, 2, 3, 3, 4, 4][(R() * 7) | 0]; spots[k].push([x, z, rr(0.8, 1.35)]); }
  const m = new T.Matrix4(); kinds.forEach(([n, [g, l]], i) => { const L = spots[i]; for (const [geo, mat] of [[g, M.bark], [l, n === "pine" ? pineM : oakM]]) { if (!geo) continue; /* only trees that can throw a shadow into town are drawn into the shadow map, and the ring is cut in eighths so what is behind you is skipped */
    const parts = {}; for (const q of L) { const near = hypot(q[0], q[1]) < 27; (parts[near ? "n" : ((Math.atan2(q[1], q[0]) + PI) / PI) * 4 | 0] ??= []).push(q); } for (const k in parts) { const A = parts[k], im = new T.InstancedMesh(geo, mat, A.length); A.forEach(([x, z, s], j) => { m.compose(V(x, 0, z), eq.setFromAxisAngle(V(0, 1, 0), x * 3.1 + z), V(s, s, s)); im.setMatrixAt(j, m);
      if (geo === l) {
        const hue = .5+.5*sin(x*4.56+z*2.37);
        im.setColorAt(j, n === "pine" ? new T.Color(.72+hue*.23,.85+hue*.14,.80+.22*hue)
          : new T.Color(.83+.53*hue,1.02-.24*hue,.94-.32*hue));
      } }); im.castShadow = k === "n"; im.receiveShadow = k === "n"; im.computeBoundingSphere(); im.boundingSphere.radius += 3; if (k !== "n") ring.push([im, A.length]); scene.add(im); } } }); }
void renderer; void U;

// Keep Virginia scenery together so its grass and woodland LOD can update off screen.
const virginia = new T.Group();
for (const child of [...scene.children]) if (!preWorld.has(child)) virginia.add(child);
scene.add(virginia);
export const district=virginia;
let savedLayout, savedRoof;
export function riverLayout(map) {
  if (map) {
    savedLayout = layoutLists.map(list => list.splice(0));
    savedRoof = swapRoofMap(map.roofMap || new Uint8Array(256*256));
    if(map.lists) layoutLists.forEach((l,i)=>l.push(...map.lists[i]));
    else walls.push(...map.walls);
    if(!map.lists) lamps.push(V(6,3,26),V(12,3,-42),V(-11,2,34),V(15,2,23));
    Object.assign(EDGE,map.edge || {x:52,z0:-60,z1:57});
    virginia.visible = false;
  } else if (savedLayout) {
    layoutLists.forEach((list,i)=>list.splice(0,list.length,...savedLayout[i]));
    savedLayout = null;
    swapRoofMap(savedRoof);
    Object.assign(EDGE,{x:21,z0:-21,z1:22});
    virginia.visible = true;
  }
}

export function buildEstate(){
  const root=new T.Group(), old=layoutLists.map(l=>l.splice(0));
  const roof=swapRoofMap(new Uint8Array(256*256));
  for(const k in bins)delete bins[k];
  house(-9,12,0,5,4,2.6,{wall:"barn"});
  house(-17,3,PI/2,5.8,4.4,2.7,{wall:"barn"});
  house(11,7,PI,7,5,3.1,{barn:1,wall:"barn"});
  house(1,-14,0,11,7,4.8,{two:1,porch:1,win:4});
  house(15,-15,0,6.6,6,4.5,{gallery:true,wall:"clap",win:4});
  snake(-19,-6,-7,-6);snake(8,-6,19,-6);
  for(const [x,z] of [[-7,7],[5,8],[-6,-10],[7,-12]]){box("beam",x,1.2,z,.14,2.4,.14);lamp(x,2.32,z,true);}
  for(const [x,z] of [[-14,10],[-13,12],[12,-1],[13,-1]])crate(x,0,z,.86,0);
  // Harvest rows, a fieldstone boundary and pine breaks give the new estate its own silhouette.
  for(let row=0;row<6;row++)for(let i=0;i<13;i++){
    const x=7+row*1.65,z=11+i*.70;
    box("beam",x,.46,z,.052,.92,.052);
    for(const side of [-1,1])box("hay",x+side*.16,.48,z,.42,.045,.22,{rz:side*.37,c:[.42,.46,.18]});
  }
  for(let i=0;i<74;i++){
    const x=i<42?(i%2?1:-1)*(23+(i*7)%9):-27+(i*5)%54;
    const z=i<42?-31+(i*11)%62:(i%2?1:-1)*(26+(i*3)%8);
    const height=5+(i%5)*.65;
    pole("bark",V(x,0,z),V(x,height,z),.24,.10,{n:6});
    for(let j=0;j<3;j++)pole("hay",V(x,height*.4+j*1.25,z),V(x,height*.4+j*1.25+3.2,z),1.65-j*.33,.045,{n:8,c:[.17,.30,.19]});
  }
  for(let i=0;i<11;i++)box("plank",-12,.08,2.4+i*.33,2.2,.15,.31);
  for(const x of [-14.5,-9.5]){
    box("plank",x,.14,4,1.05,.16,3.4);
    for(const side of [-1,1])box("barn",x+side*.53,.37,4,.12,.45,3.35);
    box("plank",x,.35,4,1.0,.12,.29);
  }
  flush(bins,root);root.add(water(10,5,-12,.055,4));
  const lists=layoutLists.map((l,i)=>l.splice(0,l.length,...old[i]));
  const roofMap=swapRoofMap(roof);
  const turf=tex("turf",true);turf.repeat.set(23,23);
  const dirt=tex("dirt",true);dirt.repeat.set(2,16);
  for(const [w,d,y,texture] of [[100,100,-.036,turf],[5,44,-.018,dirt]]){
    const floor=new T.Mesh(new T.PlaneGeometry(w,d),hook(new T.MeshStandardMaterial({map:texture}),"estate-ground"));
    floor.rotation.x=-PI/2;floor.position.y=y;floor.receiveShadow=true;root.add(floor);
  }
  return {root,walls:lists[0],lists,roofMap,edge:{x:21,z0:-21,z1:22}};
}

// Two staggered veils start outside the collision boundary on every side.
let mistBank;
export function outbreakMist(on){
  if(!on){if(mistBank)mistBank.visible=false;return;}
  if(!mistBank){
    mistBank=new T.Group();scene.add(mistBank);
    const quad=new T.PlaneGeometry(1,1);
    const fog=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
      uniforms:{clock:U.time},
      vertexShader:`varying vec3 field; varying float altitude;
      void main(){vec4 w=modelMatrix*vec4(position,1.);field=w.xyz;altitude=uv.y;
      gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader:`uniform float clock;varying vec3 field;varying float altitude;
      void main(){float x=dot(field.xz,vec2(.27,.19))-clock*.24;
      float wisps=.5+.24*sin(x+sin(x*.43+field.y*.73))+.16*sin(x*2.1-field.y*.84);
      float a=(1.-smoothstep(.07,.98,altitude))*wisps;
      gl_FragColor=vec4(mix(vec3(.12,.17,.17),vec3(.32,.38,.37),wisps),a*.68);
      #include <colorspace_fragment>
      }`});
    for(let i=0;i<8;i++)mistBank.add(new T.Mesh(quad,fog));
  }
  mistBank.visible=true;
  mistBank.children.forEach((mesh,i)=>{
    const side=i%4,pad=i<4?3:9,h=i<4?4.8:8;
    const alongX=side<2,zMid=(EDGE.z1+EDGE.z0)/2;
    mesh.rotation.y=alongX?0:Math.PI/2;
    mesh.scale.set((alongX?2*EDGE.x:EDGE.z1-EDGE.z0)+pad*2,h,1);
    mesh.position.set(alongX?0:(side===2?-1:1)*(EDGE.x+pad),h/2-.35,
      alongX?(side===0?EDGE.z0-pad:EDGE.z1+pad):zMid);
  });
}
