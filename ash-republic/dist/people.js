/* people: unpacks the sculpted bodies and weapons, dresses them, moves them and lets them fall. */
import { T, scene, tex, hook, U, Q as GFX } from "./engine.js";
import { TABLE, BLOB } from "./models.js";
import { offsets, field } from "./field.js";
import { ImprovedNoise } from "./lib/field-noise.js";
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { sin, cos, abs, max, min, PI, atan2 } = Math;
export const ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- unpack ---------- */
let D, fieldStart;
const grain = new ImprovedNoise();
async function inflate(blob) {
  const s = atob(blob), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}
export async function unpack() {
  const [base, extra] = await Promise.all([inflate(BLOB), inflate(field)]);
  fieldStart = base.length;
  const bytes = new Uint8Array(fieldStart + extra.length);
  bytes.set(base);
  bytes.set(extra, fieldStart);
  D = new DataView(bytes.buffer);
}
const mirrorJ = (j) => (j >= 5 && j <= 8) || (j >= 13 && j <= 16) ? j + 4 : j;
/* record: pos 3xi16, normal 3xi8, ao, rgb, rough, metal, kind, uv 2xi16, joints 4, weights 4 = 28 bytes */
function build(chunks, gun) {
  const H = chunks.map(([o]) => ({ o, n: D.getUint16(o, true), m: D.getUint16(o + 2, true), i: D.getUint32(o + 4, true) }));
  let nv = 0, ni = 0; for (const h of H) { const k = h.m ? 2 : 1; nv += h.n * k; ni += h.i * k; }
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), CO = new Uint8Array(nv * 4), M = new Uint8Array(nv * 4), UV = new Float32Array(nv * 2), J = new Uint8Array(gun ? 0 : nv * 4), W = new Uint8Array(gun ? 0 : nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, q = 0;
  for (const h of H) for (let k = 0; k < (h.m ? 2 : 1); k++) {
    const s = k ? -1 : 1, v0 = v; let o = h.o + 8;
    for (let i = 0; i < h.n; i++, v++, o += 28) {
      for (let c = 0; c < 3; c++) { P[v * 3 + c] = (D.getInt16(o + c * 2, true) / 32767) * 2.2 * (c ? 1 : s); N[v * 4 + c] = D.getInt8(o + 6 + c) * (c ? 1 : s); CO[v * 4 + c] = D.getUint8(o + 10 + c); }
      // Bake wear once per shared geometry. Match across split normals and UV seams.
      if (h.o >= fieldStart && D.getUint8(o + 15) !== 6) {
        const x = P[v*3], y = P[v*3+1], z = P[v*3+2];
        const wear = 0.95 + 0.23 * grain.noise(19*x, 12*y, 20*z) + 0.1 * grain.noise(72*x, 83*y, 51*z);
        for (let c = 0; c < 3; c++) CO[v*4+c] = min(255, CO[v*4+c] * wear);
      }
      CO[v * 4 + 3] = 255; M[v * 4] = D.getUint8(o + 13); M[v * 4 + 1] = D.getUint8(o + 14); M[v * 4 + 2] = D.getUint8(o + 15); M[v * 4 + 3] = D.getUint8(o + 9);
      UV[v * 2] = (D.getInt16(o + 16, true) / 32767) * 4 * (M[v * 4 + 2] === 3 ? s : 1); UV[v * 2 + 1] = (D.getInt16(o + 18, true) / 32767) * 4;
      if (!gun) for (let c = 0; c < 4; c++) { const j = D.getUint8(o + 20 + c); J[v * 4 + c] = k ? mirrorJ(j) : j; W[v * 4 + c] = D.getUint8(o + 24 + c); }
    }
    o = h.o + 8 + h.n * 28;
    for (let i = 0; i < h.i; i += 3, q += 3) { const a = D.getUint16(o + i * 2, true), b = D.getUint16(o + i * 2 + 2, true), c = D.getUint16(o + i * 2 + 4, true); I[q] = v0 + a; I[q + 1] = v0 + (k ? c : b); I[q + 2] = v0 + (k ? b : c); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(P, 3)); g.setAttribute("normal", new T.BufferAttribute(N, 4, true)); g.setAttribute("color", new T.BufferAttribute(CO, 4, true)); g.setAttribute("aM", new T.BufferAttribute(M, 4)); g.setAttribute("uv", new T.BufferAttribute(UV, 2));
  if (!gun) { g.setAttribute("skinIndex", new T.BufferAttribute(J, 4)); g.setAttribute("skinWeight", new T.BufferAttribute(W, 4, true)); }
  g.setIndex(new T.BufferAttribute(I, 1)); g.boundingSphere = new T.Sphere(V(0, 1, 0), 3); return g;
}

/* ---------- one material for cloth, leather, skin, metal, wood and light ---------- */
const TX = {};
function maps() { if (TX.dCloth) return TX; for (const n of ["cloth", "leather", "skin", "flesh", "wood", "metal"]) TX["d" + n[0].toUpperCase() + n.slice(1)] = { value: tex("d_" + n) }; TX.tGrime = { value: tex("grime") }; TX.tFace = { value: tex("faces", true, false) }; return TX; }
export const kit = {}; /* geometry per model */
export function skinMat(face = 0, gun = false) {
  const own = { uNight: U.night, uPortrait: { value: 0 }, uBurn: { value: 0 }, uBurnC: { value: new T.Color(0.3, 2.2, 0.5) }, uBlood: { value: 0 }, uDirt: { value: 0.35 }, uFace: { value: face }, uGlow: { value: 1 }, uSeed: { value: Math.random() * 7 }, uHit: { value: 0 }, uW: { value: [0, 1, 2, 3].map(() => new T.Vector4(0, -9, 0, 0)) } };
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  hook(m, gun ? "gun" : "body", (s) => {
    Object.assign(s.uniforms, own, maps());
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aM; varying vec4 vM; varying vec2 vU; varying vec3 vB;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvM=aM; vU=uv; vB=position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
     varying vec4 vM; varying vec2 vU; varying vec3 vB; uniform float uNight,uPortrait,uBurn,uBlood,uDirt,uFace,uGlow,uSeed,uHit,uTime,uWet; uniform vec3 uBurnC; uniform vec4 uW[4]; uniform sampler2D dCloth,dLeather,dSkin,dFlesh,dWood,dMetal,tGrime,tFace; vec3 det_; float rough_; float edge_;`)
      .replace("#include <map_fragment>", "")
      .replace("#include <color_fragment>", `
      int K=int(vM.z+.5); vec3 alb=pow(vColor.rgb,vec3(2.2)); float ao_=vM.w/255.; rough_=vM.x/255.; edge_=0.; vec2 su=vU;
      vec4 gr=texture2D(tGrime,vB.xy*vec2(.9,.8)+vec2(vB.z*.7+uSeed,uSeed*.37)); vec4 gf=texture2D(tGrime,vB.zy*2.7+uSeed);
      if(uBurn>0.){float b=gf.r*.55+gr.r*.45+(vB.y-1.)*.16; float e=uBurn*1.5-.25; if(b<e) discard; edge_=smoothstep(.12,.0,b-e);}
      if(K==0){det_=texture2D(dCloth,su*vec2(9.)).xyz; float w=texture2D(dCloth,su*1.3+.3).z; alb*=.62+.42*det_.z+.34*w; }
      else if(K==1){det_=texture2D(dLeather,su*7.).xyz; alb*=.45+1.05*det_.z; rough_=clamp(rough_+(.5-det_.z)*.5,.12,1.); }
      else if(K==2||K==3){det_=texture2D(dSkin,(K==3?vU:su)*11.).xyz; if(K==3){vec2 q=vec2(vU.x/.24+.5,(vU.y-1.55)/.24); float a=smoothstep(.054,.040,abs(vU.x))*smoothstep(1.560,1.580,vU.y)*smoothstep(1.785,1.760,vU.y); vec2 t=vec2(mod(uFace,2.),1.-floor(uFace*.5+.01)); alb=mix(alb,texture2D(tFace,(clamp(q,.002,.998)+t)*.5).rgb,a);
         float eye=smoothstep(.0150,.0110,length(vec2(abs(vU.x)-.0318,(vU.y-1.6757)*1.8)))*a; float lip=smoothstep(.026,.018,length(vec2(vU.x,(vU.y-1.609)*2.4)))*a; rough_=mix(rough_,.12,eye); rough_=mix(rough_,.34,lip*.7); det_.xy=mix(det_.xy,vec2(.5),eye);} alb*=.80+.40*det_.z; rough_*=.86+.28*det_.z; }
      else if(K==4){det_=texture2D(dMetal,su*3.1).xyz; float w=1.-det_.z; rough_=clamp(rough_*(.62+w*1.0),.10,1.); alb*=.62+.70*det_.z; alb=mix(alb,vec3(.10,.045,.02),smoothstep(.62,.85,w+gr.r*.30-.12)*(1.-step(.9,rough_))*.55); }
      else if(K==5){det_=texture2D(dWood,su*vec2(1.6,5.5)).xyz; alb*=.28+1.35*det_.z; rough_=clamp(rough_+(.5-det_.z)*.35,.16,1.); }
      else if(K==7){det_=texture2D(dWood,vec2(vB.y*7.,atan(vB.x,vB.z+.02)*4.)).xyz; alb*=.4+1.1*det_.z; }
      else if(K==8){det_=texture2D(dFlesh,vB.xy*2.6+vB.z*1.7).xyz; float d=det_.z; alb*=mix(vec3(.55,.42,.40),vec3(1.22,1.18,1.05),smoothstep(.2,.75,d)); alb=mix(alb,vec3(.13,.028,.020),smoothstep(.62,.80,gf.b*.55+gr.r*.55)*.75); rough_=clamp(rough_+.12-gf.b*.30,.15,1.); }
      else det_=vec3(.5);
      /* mud from the ground up, sweat and soot, wounds */
      if(K!=6&&K!=9){float mud=smoothstep(.62,.0,vB.y+(gr.r-.5)*.5)*uDirt*1.3+smoothstep(.55,.9,gr.r)*uDirt*.55; mud=clamp(mud,0.,.85)*(K==3?.25:1.)*(K==4?.35:1.); alb=mix(alb,vec3(.115,.078,.048),mud); rough_=mix(rough_,.92,mud*.8);
       float bl=smoothstep(.50,.72,gf.r*.52+gr.r*.40+gr.g*.10+gf.b*.12+uBlood*.34-.22)*step(.01,uBlood); for(int i=0;i<4;i++){float r=uW[i].w; if(r>0.){vec3 e=vB-uW[i].xyz; e.y*=e.y<0.?.55:1.; bl=max(bl,smoothstep(1.,.55,length(e)/r+(gf.r-.5)*.8));}} alb=mix(alb,vec3(.115,.006,.004),bl*.92); rough_=mix(rough_,.18,bl*.8);
       float up=ao_; alb*=mix(.42,1.,up);}
      diffuseColor.rgb=alb;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=clamp(rough_,.05,1.);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=(K==4)?vM.y/255.:0.;")
      .replace("#include <normal_fragment_maps>", `{vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 s0=dFdx(vU),s1=dFdy(vU); vec3 t=q0*s1.t-q1*s0.t,b=q1*s0.s-q0*s1.s; float il=max(dot(t,t),dot(b,b)); if(il>1e-20&&K!=6){float k=inversesqrt(il); vec2 dn=(det_.xy*2.-1.)*(K==0?.75:K==8?.9:K==4?.35:K==3?.35:.6)*smoothstep(9.,2.,length(vViewPosition)); normal=normalize(normal+t*k*dn.x+b*k*dn.y);}}`)
      .replace("#include <emissivemap_fragment>", `if(K==6){totalEmissiveRadiance+=alb*(3.2+.8*sin(uTime*5.+vB.y*9.))*uGlow; diffuseColor.rgb*=.1;} if(K==9) totalEmissiveRadiance+=alb*.3*uGlow; totalEmissiveRadiance+=uBurnC*edge_*6.+vec3(1.,.55,.3)*uHit*.35*alb;`)
      .replace("#include <aomap_fragment>", `{float a=ao_; reflectedLight.indirectDiffuse*=a; reflectedLight.indirectSpecular*=clamp(pow(clamp(dot(normal,normalize(vViewPosition)),0.,1.)+a,2.)-1.+a,0.,1.);
        // Sky reflection on upward-facing edges. Scale with ambient light at night.
        vec3 viewDir=normalize(vViewPosition);
        float grazing=1.-clamp(dot(normal,viewDir),0.,1.);
        float skyEdge=grazing*grazing*smoothstep(-.45,.85,normal.y);
        vec3 skyFill=irradiance*vec3(.52,.72,1.);
        // Backlit dust at dusk and blue moonlight at night, strongest on the upper silhouette.
        float edgeLight = max(0.,dot(normal,vec3(.72,.63,-.29))) * grazing;
        vec3 bounce = mix(vec3(.68,.37,.15),vec3(.095,.175,.29),uNight);
        float shoulder = smoothstep(.35,1.42,vB.y);
        reflectedLight.indirectSpecular += bounce*uPortrait*shoulder*ao_*edgeLight*(.28+.72*grazing);
        reflectedLight.indirectDiffuse += (diffuseColor.rgb+.012)*uPortrait*shoulder*mix(vec3(.37,.43,.55),vec3(.12,.20,.32),uNight);
        if(K==4) reflectedLight.indirectSpecular+=skyFill*mix(vec3(.04),diffuseColor.rgb,metalnessFactor)*(.16+.54*skyEdge);
        if(K==0||K==1||K==7) reflectedLight.indirectSpecular+=skyFill*(.014+.095*skyEdge)*(1.-roughnessFactor*.55);
        if(K==2||K==3||K==8){vec3 vd=normalize(vViewPosition); float f=pow(1.-clamp(dot(normal,vd),0.,1.),3.); reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.35,.22)*f*.18;}
        if(K==0||K==7){vec3 vd=normalize(vViewPosition); float f=pow(1.-clamp(dot(normal,vd),0.,1.),4.); reflectedLight.indirectDiffuse+=(diffuseColor.rgb+.02)*f*.7*irradiance;}}`);
  });
  m.userData = own; return m;
}
const burnDepth = (own) => { const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uBurn: own.uBurn, uSeed: own.uSeed, tGrime: maps().tGrime }); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vB;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvB=position;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vB; uniform float uBurn,uSeed; uniform sampler2D tGrime;").replace("#include <map_fragment>", "if(uBurn>0.){float b=texture2D(tGrime,vB.zy*2.7+uSeed).r*.55+texture2D(tGrime,vB.xy*vec2(.9,.8)+vec2(vB.z*.7+uSeed,uSeed*.37)).r*.45+(vB.y-1.)*.16; if(b<uBurn*1.5-.25) discard;}"); }; m.customProgramCacheKey = () => "burn"; return m; };
export function loadModel(n) {
  if (kit[n]) return kit[n];
  const t = TABLE[n];
  // Keep the mobile LOD and the existing draw count. Omit distant enemy trim.
  const geo = t.lod.map((chunks, i) => {
    const attach = offsets[n] !== undefined && (i < 2 || n === "hero");
    return build(attach ? [...chunks, [fieldStart + offsets[n]]] : chunks, t.gun);
  });
  return kit[n] = { ...t, geo };
}
export function fieldProp(name, mat) {
  const mesh = new T.Mesh(build([[fieldStart + offsets[name]]], true), mat);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
export const names = Object.keys(TABLE);

/* ---------- skeleton ----------
 0 hips 1 spine 2 chest 3 neck 4 head | 5 upper arm 6 forearm 7 hand 8 fingers (left), 9-12 right | 13 thigh 14 shin 15 foot 16 toes (left), 17-20 right */
const HIP = [0.094, 0.925, -0.004], KN = [0.103, 0.505, 0.01], AN = [0.107, 0.09, -0.024], BA = [0.113, 0.03, 0.112];
const flip = (a) => [-a[0], a[1], a[2]], v3 = (a) => V(a[0], a[1], a[2]);
function skeletonOf(j) {
  const B = [[0, 0.93, 0], [0, 1.03, -0.01], [0, 1.19, -0.015], [0, 1.455, -0.028], [0, 1.585, -0.008], j.sh, j.el, j.wr, j.kn, flip(j.sh), flip(j.el), flip(j.wr), flip(j.kn), HIP, KN, AN, BA, flip(HIP), flip(KN), flip(AN), flip(BA)].map(v3);
  const inv = B.map((p) => new T.Matrix4().makeTranslation(-p.x, -p.y, -p.z)), side = [5, 9].map((k, s) => {
    const d1 = B[k + 1].clone().sub(B[k]), d2 = B[k + 2].clone().sub(B[k + 1]), l1 = d1.length(), l2 = d2.length(), hd = B[k + 3].clone().sub(B[k + 2]).normalize(), th = v3(s ? flip(j.ht) : j.ht);
    return { l1, l2, q1: frame(d1, V(0, 0, 1), new T.Quaternion()).invert(), q2: frame(d2, V(0, 0, 1), new T.Quaternion()).invert(), qh: frame(hd, th, new T.Quaternion()).invert(), hd, th };
  });
  const l1 = B[13].distanceTo(B[14]), l2 = B[14].distanceTo(B[15]);
  return { B, inv, side, l1, l2, t: frame(B[14].clone().sub(B[13]), V(0, 0, 1), new T.Quaternion()).invert(), s: frame(B[15].clone().sub(B[14]), V(0, 0, 1), new T.Quaternion()).invert() };
}
const fx = V(), fy = V(), fz = V(), fm = new T.Matrix4();
/* a turn whose y runs along dir and whose z leans toward hint */
function frame(dir, hint, q) { fy.copy(dir).normalize(); fz.copy(hint).addScaledVector(fy, -hint.dot(fy)); if (fz.lengthSq() < 1e-6) fz.set(1, 0, 0).addScaledVector(fy, -fy.x); fz.normalize(); fx.crossVectors(fy, fz); fm.makeBasis(fx, fy, fz); return q.setFromRotationMatrix(fm); }
const ta = V(), tb = V(), tc = V(), td = V(), qa = new T.Quaternion(), qb = new T.Quaternion(), UP = V(0, 1, 0), eu = new T.Euler();
/* two bones reaching from a to c, bending toward pole. gives the middle joint in out, may pull c in */
function reach(a, c, l1, l2, pole, out) { ta.subVectors(c, a); let d = ta.length(); const m = (l1 + l2) * 0.9985; if (d > m) { c.copy(a).addScaledVector(ta, m / d); ta.subVectors(c, a); d = m; } d = max(d, abs(l1 - l2) + 0.01); ta.normalize(); const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(max(0, l1 * l1 - x * x)); tb.copy(pole).addScaledVector(ta, -pole.dot(ta)).normalize(); return out.copy(a).addScaledVector(ta, x).addScaledVector(tb, h); }
const geoCache = {};
// Bake one posed limb from the lowest detail mesh. The source geometry is shared.
const pieceMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: T.DoubleSide });
function limbMesh(mesh, first) {
  const { attributes: a, index } = mesh.geometry;
  const ids = new Int32Array(a.position.count).fill(-1);
  const positions = [], colors = [], triangles = [], pt = V();
  for (let v = 0; v < ids.length; v++) {
    let weight = 0;
    for (let k = 4 * v; k < 4 * v + 4; k++) {
      const j = a.skinIndex.array[k];
      if (j >= first && j < first + 4) weight += a.skinWeight.array[k];
    }
    if (weight < 128) continue;
    ids[v] = positions.length / 3;
    mesh.applyBoneTransform(v, pt.fromBufferAttribute(a.position, v));
    positions.push(pt.x, pt.y, pt.z);
    colors.push(a.color.getX(v), a.color.getY(v), a.color.getZ(v));
  }
  for (let k = 0; k < index.count; k += 3) {
    const x = ids[index.array[k]], y = ids[index.array[k+1]], z = ids[index.array[k+2]];
    if (x >= 0 && y >= 0 && z >= 0) triangles.push(x, y, z);
  }
  if (!triangles.length) return null;
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setIndex(triangles);
  g.computeVertexNormals();
  g.computeBoundingBox();
  const piece = new T.Mesh(g, pieceMat);
  g.boundingBox.getCenter(piece.position);
  g.center();
  piece.castShadow = true;
  return piece;
}

export class Body {
  constructor(name, scale = 1) {
    const K = loadModel(name); this.K = K; this.name = name; this.S = geoCache[name] ??= skeletonOf(K.J); this.scale = scale;
    this.mat = skinMat(K.face === 4 ? 3 : K.face === 3 ? 2 : K.face === 2 ? 0 : K.face); this.u = this.mat.userData; this.root = new T.Group(); this.root.matrixAutoUpdate = false;
    this.u.uPortrait.value = name === "hero" ? 1 : ["vale","warden","oracle","titan"].includes(name) ? 0.85 : 0.3;
    this.bones = this.S.B.map(() => { const b = new T.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; }); this.sk = new T.Skeleton(this.bones, this.S.inv);
    this.P = this.S.B.map((p) => p.clone()); this.Q = this.S.B.map(() => new T.Quaternion()); const dm = burnDepth(this.u);
    this.lod = K.geo.map((g, i) => { const m = new T.SkinnedMesh(g, this.mat); m.bindMode = "detached"; m.bind(this.sk, new T.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = dm; m.visible = !i; this.root.add(m); return m; });
    scene.add(this.root); this.n = 0; this.wounds = 0; this.head = 1;
    /* what the pose wants, in the body's own space: z ahead, x left */
    this.pose = { hy: 0, hq: new T.Quaternion(), sq: new T.Quaternion(), cq: new T.Quaternion(), nq: new T.Quaternion(), hx: 0, hz: 0, hand: [V(0.3, 1, 0.2), V(-0.3, 1, 0.2)], pole: [V(0.6, -0.8, -0.4), V(-0.6, -0.8, -0.4)], fd: [V(0.2, -1, 0.2), V(-0.2, -1, 0.2)], td: [V(0, 0, 1), V(0, 0, 1)], curl: [0.3, 0.3], foot: [V(0.11, 0.09, 0), V(-0.11, 0.09, 0)], pitch: [0, 0], toe: [0.12, -0.12] };
  }
  /* turn a pose into 21 bones at a place in the world */
  solve(pos, yaw) {
    const S = this.S, B = S.B, P = this.P, Q = this.Q, p = this.pose, s = this.scale, Y = qa.setFromAxisAngle(UP, yaw + PI);
    P[0].set(p.hx, B[0].y + p.hy, p.hz); Q[0].copy(p.hq); Q[1].copy(p.sq); Q[2].copy(p.cq); Q[4].copy(p.nq); Q[3].copy(p.cq).slerp(p.nq, 0.5);
    const off = (i, k) => P[i].subVectors(B[i], B[k]).applyQuaternion(Q[k]).add(P[k]); off(1, 0); off(2, 1); off(3, 2); off(4, 3);
    for (let i = 0; i < 2; i++) {
      const k = i ? 9 : 5, A = S.side[i]; off(k, 2); const w = P[k + 2].copy(p.hand[i]); reach(P[k], w, A.l1, A.l2, p.pole[i], P[k + 1]);
      td.copy(p.pole[i]).negate(); frame(tc.subVectors(P[k + 1], P[k]), td, Q[k]).multiply(A.q1); frame(p.fd[i], p.td[i], Q[k + 2]).multiply(A.qh);
      tb.copy(p.td[i]).multiplyScalar(0.8).addScaledVector(td.normalize(), 0.5); frame(tc.subVectors(w, P[k + 1]), tb, Q[k + 1]).multiply(A.q2); P[k + 3].subVectors(B[k + 3], B[k + 2]).applyQuaternion(Q[k + 2]).add(w);
      qb.setFromAxisAngle(A.th, (i ? 1 : -1) * p.curl[i]); Q[k + 3].copy(Q[k + 2]).multiply(qb);
      const l = i ? 17 : 13; off(l, 0); const f = P[l + 2].copy(p.foot[i]); td.set(sin(p.toe[i]), 0, cos(p.toe[i])).multiplyScalar(1); reach(P[l], f, S.l1, S.l2, td, P[l + 1]); frame(tc.subVectors(P[l + 1], P[l]), td, Q[l]).multiply(S.t); frame(tc.subVectors(f, P[l + 1]), td, Q[l + 1]).multiply(S.s);
      Q[l + 2].setFromEuler(eu.set(p.pitch[i], p.toe[i], 0, "YXZ")); P[l + 3].subVectors(B[l + 3], B[l + 2]).applyQuaternion(Q[l + 2]).add(f); Q[l + 3].setFromEuler(eu.set(min(0, p.pitch[i]) * 0 + max(0, p.pitch[i]) * 0.1, p.toe[i], 0, "YXZ"));
    }
    for (let i = 0; i < 21; i++) { P[i].multiplyScalar(s).applyQuaternion(Y).add(pos); Q[i].premultiply(Y); }
    this.write();
  }
  sever(first, velocity) {
    if (this.piece) return;
    const mesh = limbMesh(this.lod[2], first);
    if (!mesh) return;
    this.piece = { first, mesh, velocity, axis: this.P[first + 2].clone().sub(this.P[first]).normalize(), spin: V(6, 4, -8), landed: false };
    this.root.add(mesh);
    this.wound(first, this.P[first], 0.18);
    this.write();
  }
  stepPiece(dt, block) {
    const p = this.piece;
    if (!p || p.landed) return;
    const { mesh, velocity, spin } = p, pos = mesh.position;
    velocity.y -= 9.8 * dt;
    if (block(pos.x + velocity.x * dt, pos.z + velocity.z * dt, 0.08, pos.y)) {
      velocity.x *= -0.3;
      velocity.z *= -0.3;
    }
    pos.addScaledVector(velocity, dt);
    mesh.rotateX(spin.x * dt).rotateY(spin.y * dt).rotateZ(spin.z * dt);
    if (pos.y < 0.09) {
      pos.y = 0.09;
      velocity.multiplyScalar(0.32);
      velocity.y *= -1;
      spin.multiplyScalar(0.4);
      if (velocity.y < 0.55) {
        p.landed = true;
        const axis = p.axis;
        mesh.quaternion.setFromUnitVectors(axis.normalize(), V(0, 0, 1));
        mesh.rotateOnWorldAxis(V(0, 1, 0), Math.atan2(velocity.x, velocity.z));
      }
    }
  }
  write() {
    const s = this.scale, first = this.piece?.first;
    for (let i = 0; i < 21; i++) {
      const cut = first !== undefined && i >= first && i < first + 4;
      const k = cut ? 0.001 : i === 4 ? s * this.head : s;
      this.bones[i].matrixWorld.compose(this.P[cut ? first : i], this.Q[i], td.set(k, k, k));
    }
  }
  /* a point given in the standing body, carried by one bone */
  at(i, x, y, z, out) { return out.set(x, y, z).sub(this.S.B[i]).multiplyScalar(this.scale).applyQuaternion(this.Q[i]).add(this.P[i]); }
  detail(d, seen) { /* the finest body has 30 000 triangles: on a phone only for what fills the screen */ const k = d < [0.5, 1.8, 7.5][GFX.level] ? 0 : d < [7, 13, 17][GFX.level] ? 1 : 2; for (let i = 0; i < 3; i++) this.lod[i].visible = seen && i === k; }
  wound(i, p, r) { /* world point -> standing body */ const q = qb.copy(this.Q[i]).invert(), w = this.u.uW.value[this.wounds++ % 4]; ta.copy(p).sub(this.P[i]).applyQuaternion(q).divideScalar(this.scale).add(this.S.B[i]); w.set(ta.x, ta.y, ta.z, r); }
  free() { this.piece?.mesh.geometry.dispose(); scene.remove(this.root); this.mat.dispose(); this.sk.dispose(); }
}

/* ---------- poses ---------- */
const E = (q, x, y, z) => q.setFromEuler(eu.set(x, y, z, "YXZ"));
/* legs: phase f, speed v, direction (mx,mz) in body space */
export function stride(p, f, v, mx, mz, o = {}) {
  const run = ss(2.6, 5, v), T_ = lerp(0.62, 0.40, run), L = min(v * T_ * 0.62, 0.62), lift = lerp(0.075, 0.24, run) * min(1, v), h = o.crouch || 0, st = lerp(0.60, 0.42, run), limp = o.limp || 0;
  for (let i = 0; i < 2; i++) { let t = (f + i * 0.5) % 1; if (t < 0) t += 1; let d, y = 0, pt = 0; const lame = i && limp ? limp : 0;
    if (t < st) { const u = t / st; d = lerp(1, -1, u); pt = lerp(-0.28, 0.34, u * u) * min(1, v * 0.6) + (u > 0.75 ? (u - 0.75) * 1.3 * run : 0); y = pt > 0 ? pt * 0.09 : 0; } else { const u = (t - st) / (1 - st); d = lerp(-1, 1, ss(0, 1, u)); y = sin(PI * u) * lift * (1 - lame) + (1 - u) * 0.03; pt = lerp(0.75 * run + 0.4, -0.3, ss(0, 0.9, u)) * min(1, v * 0.6); }
    const a = d * L * (1 - lame * 0.55), w = (i ? -1 : 1) * lerp(o.wide ?? 0.115, 0.075, run); p.foot[i].set(w + a * mx, 0.09 + y, a * mz + (o.back || 0) * (i ? -1 : 1)); p.pitch[i] = pt * (mz < -0.3 ? -0.5 : 1); p.toe[i] = (i ? -1 : 1) * (o.toe ?? 0.14) * (1 - run * 0.6); }
  const bob = -abs(cos(f * PI * 2)) * lerp(0.022, 0.05, run) * min(1, v); p.hy = bob - 0.012 - h - run * 0.035; p.hx = sin(f * PI * 2) * -0.022 * min(1, v) * (1 - run * 0.5); p.hz = 0; return run;
}
export const setE = E;

/* ---------- falling ---------- */
const PT = [0, 2, 3, 4, 5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18, 19], RAD = [0.12, 0.13, 0.07, 0.11, 0.09, 0.05, 0.045, 0.09, 0.05, 0.045, 0.10, 0.07, 0.055, 0.10, 0.07, 0.055];
const LIMB = [[4, 5], [5, 6], [7, 8], [8, 9], [10, 11], [11, 12], [13, 14], [14, 15]], CORE = [0, 1, 2, 4, 7, 10, 13];
export class Fall {
  constructor(b, vel, block, floor = 0) {
    this.b = b; this.block = block; this.rest = 0; this.acc = 0; this.life = 0; const s = b.scale;
    this.p = PT.map((i) => b.P[i].clone()); b.at(4, 0, 1.76, 0.01, this.p[3]); this.o = this.p.map((q) => q.clone().addScaledVector(vel, -1 / 90)); this.r = RAD.map((r) => r * s);
    const B = b.S.B, bp = PT.map((i) => B[i]); bp[3] = V(0, 1.76, 0.01); this.c = []; const add = (i, j, k = 1, lo = false) => this.c.push([i, j, bp[i].distanceTo(bp[j]) * s, k, lo]);
    for (let i = 0; i < CORE.length; i++) for (let j = i + 1; j < CORE.length; j++) add(CORE[i], CORE[j], CORE[i] === 0 || CORE[j] === 0 || (i < 5) !== (j < 5) ? 0.75 : 1); LIMB.forEach(([i, j]) => add(i, j)); add(2, 3); add(1, 3, 0.25); add(3, 4, 0.12); add(3, 7, 0.12);
    /* joints that must not fold through: never closer than this */
    for (const [i, j, d] of [[10, 12, 0.42], [13, 15, 0.42], [4, 6, 0.2], [7, 9, 0.2], [11, 14, 0.16], [12, 15, 0.16], [5, 0, 0.22], [8, 0, 0.22], [11, 1, 0.42], [14, 1, 0.42]]) this.c.push([i, j, d * s, 1, true]);
    const inv = new T.Quaternion(); this.hq = b.Q.map((q) => q.clone()); this.flex = [0, 1].map((i) => b.pose.pole[i].clone().negate()); this.done = false; void inv;
  }
  kick(k, v) { this.o[k].addScaledVector(v, -1 / 90); }
  step(dt) {
    if (this.done) return; this.life += dt; this.acc = min(this.acc + dt, 0.05); const h = 1 / 90; let go = 0;
    while (this.acc >= h) { this.acc -= h; go = 0;
      for (let i = 0; i < 16; i++) { const p = this.p[i], o = this.o[i], vx = (p.x - o.x) * 0.994, vy = (p.y - o.y) * 0.997, vz = (p.z - o.z) * 0.994; o.copy(p); p.x += vx; p.y += vy - 9.8 * h * h; p.z += vz; go = max(go, abs(vx) + abs(vy) + abs(vz)); }
      for (let n = 0; n < 7; n++) { for (const [i, j, l, k, lo] of this.c) { const a = this.p[i], b = this.p[j], x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, d = Math.sqrt(x * x + y * y + z * z) || 1e-5; if (lo && d > l) continue; const q = ((d - l) / d) * 0.5 * k; a.x += x * q; a.y += y * q; a.z += z * q; b.x -= x * q; b.y -= y * q; b.z -= z * q; }
        for (let i = 0; i < 16; i++) { const p = this.p[i], r = this.r[i]; if (p.y < r) { p.y = r; const o = this.o[i]; o.x += (p.x - o.x) * 0.16; o.z += (p.z - o.z) * 0.16; if (n === 6 && o.y > p.y) o.y = p.y + (o.y - p.y) * 0.75; } } }
      for (let i = 0; i < 16; i += 1) { const p = this.p[i], o = this.o[i]; if (this.block(p.x, p.z, 0.05, p.y)) { if (!this.block(o.x, p.z, 0.05, p.y)) { p.x = o.x; } else if (!this.block(p.x, o.z, 0.05, p.y)) { p.z = o.z; } else { p.x = o.x; p.z = o.z; } } }
    }
    this.rest = go < 0.0016 ? this.rest + dt : 0; if (this.rest > 0.7 || this.life > 9) this.done = true; this.bones();
  }
  bones() {
    const b = this.b, S = b.S, B = S.B, P = b.P, Q = b.Q, p = this.p, s = b.scale; const mid = (i, j, o) => o.addVectors(p[i], p[j]).multiplyScalar(0.5);
    const basis = (l, r, up, q) => { fx.subVectors(l, r).normalize(); fy.copy(up).addScaledVector(fx, -up.dot(fx)).normalize(); fz.crossVectors(fx, fy); fm.makeBasis(fx, fy, fz); return q.setFromRotationMatrix(fm); };
    const hm = mid(10, 13, V()), sm = mid(4, 7, V()), up = V().subVectors(sm, hm); basis(p[10], p[13], up, Q[0]); basis(p[4], p[7], up, Q[2]); Q[1].copy(Q[0]).slerp(Q[2], 0.5);
    P[0].set(0, B[0].y - HIP[1], 0.004).multiplyScalar(s).applyQuaternion(Q[0]).add(hm); P[2].set(0, B[2].y - B[5].y, B[2].z - B[5].z).multiplyScalar(s).applyQuaternion(Q[2]).add(sm); P[1].lerpVectors(P[0], P[2], 0.4); P[3].subVectors(B[3], B[2]).multiplyScalar(s).applyQuaternion(Q[2]).add(P[2]);
    ta.subVectors(p[3], P[3]); tb.set(0, 0, 1).applyQuaternion(Q[2]); frame(ta, tb, Q[4]); Q[3].copy(Q[2]).slerp(Q[4], 0.5); P[4].subVectors(B[4], B[3]).multiplyScalar(s).applyQuaternion(Q[3]).add(P[3]);
    for (let i = 0; i < 2; i++) { const k = i ? 9 : 5, a = i ? 7 : 4, A = S.side[i]; P[k].copy(p[a]); P[k + 1].copy(p[a + 1]); P[k + 2].copy(p[a + 2]); const f = V().subVectors(p[a + 2], p[a + 1]).normalize(), u = V().subVectors(p[a + 1], p[a]).normalize(); const hint = f.clone().sub(u); if (hint.length() < 0.25) hint.set(0, 0, 1).applyQuaternion(Q[2]);
      frame(u, hint, Q[k]).multiply(A.q1); frame(f, hint, Q[k + 1]).multiply(A.q2); frame(f, hint, Q[k + 2]).multiply(A.qh); P[k + 3].subVectors(B[k + 3], B[k + 2]).multiplyScalar(s).applyQuaternion(Q[k + 2]).add(P[k + 2]); qb.setFromAxisAngle(A.th, (i ? 1 : -1) * 0.5); Q[k + 3].copy(Q[k + 2]).multiply(qb);
      const l = i ? 17 : 13, c = i ? 13 : 10; P[l].copy(p[c]); P[l + 1].copy(p[c + 1]); P[l + 2].copy(p[c + 2]); const t = V().subVectors(p[c + 1], p[c]).normalize(), n = V().subVectors(p[c + 2], p[c + 1]).normalize(); const kh = t.clone().sub(n); tb.set(0, 0, 1).applyQuaternion(Q[0]); if (kh.length() < 0.2 || kh.dot(tb) < -0.1) kh.copy(tb); frame(t, kh, Q[l]).multiply(S.t); frame(n, kh, Q[l + 1]).multiply(S.s); Q[l + 2].copy(Q[l + 1]); P[l + 3].subVectors(B[l + 3], B[l + 2]).multiplyScalar(s).applyQuaternion(Q[l + 2]).add(P[l + 2]); if (P[l + 3].y < 0.03 * s) P[l + 3].y = 0.03 * s; Q[l + 3].copy(Q[l + 2]); }
    b.write();
  }
}
