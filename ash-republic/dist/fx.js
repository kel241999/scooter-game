/* fx: powder smoke, sparks, blood, ash, beams, blade trails and marks on the ground. */
import { T, scene, cam, tex, hook, U } from "./engine.js";
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { random, min, max, PI } = Math, r2 = (a, b) => a + (b - a) * random();
export const S = { blood: true };
/* ---------- one draw for every puff. kind 0 smoke (lit), 1 light, 2 blood drops ---------- */
const N = 520, base = new T.PlaneGeometry(1, 1), pg = new T.InstancedBufferGeometry(); pg.index = base.index; pg.setAttribute("position", base.attributes.position); pg.setAttribute("uv", base.attributes.uv);
const at = (n, k) => { const a = new T.InstancedBufferAttribute(new Float32Array(N * k), k); a.setUsage(T.DynamicDrawUsage); pg.setAttribute(n, a); return a; }, aP = at("aP", 4), aC = at("aC", 4), aX = at("aX", 4);
const pm = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { t: { value: tex("smoke", false, false) }, b: { value: tex("blood", false, false) } },
  vertexShader: `attribute vec4 aP,aC,aX; varying vec2 u; varying vec4 c; varying float k,fr; void main(){float s=sin(aX.x),q=cos(aX.x); vec2 p=mat2(q,s,-s,q)*position.xy*aP.w; p.y*=aX.w; vec4 m=viewMatrix*vec4(aP.xyz,1.); m.xy+=p; gl_Position=projectionMatrix*m; u=uv; c=aC; k=aX.y; fr=aX.z; c.a*=smoothstep(.25,1.1,-m.z);}`,
  fragmentShader: `varying vec2 u; varying vec4 c; varying float k,fr; uniform sampler2D t,b; void main(){ if(k<.5){vec2 q=(vec2(mod(fr,4.),floor(fr/4.))+clamp(u,.01,.99))*.25; vec4 s=texture2D(t,q); float a=s.a*c.a; gl_FragColor=vec4(c.rgb*(.35+s.r*1.1)*a,a);} else if(k<1.5){float d=length(u-.5)*2.; float a=pow(max(0.,1.-d),2.2); gl_FragColor=vec4(c.rgb*a*c.a,0.);} else {float d=length(u-.5)*2.; float a=smoothstep(1.,.5,d)*c.a; gl_FragColor=vec4(c.rgb*a*(.5+.8*(1.-d)),a);} }` });
const pts = new T.Mesh(pg, pm); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
const pool = Array.from({ length: N }, () => ({ t: 0 })); let next = 0;
export const lightOf = { smoke: [0.5, 0.42, 0.38] };
export function puff(o) { const p = pool[(next = (next + 1) % N)]; Object.assign(p, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0.3, gs: 0, drag: 1.5, g: 0, kind: 0, c: lightOf.smoke, a: 1, life: 1, rot: random() * 6.28, spin: 0, fr: (random() * 16) | 0, stretch: 1, land: null }, o); p.t = p.life; return p; }
export function smoke(p, d, n = 1, c = lightOf.smoke) { for (let i = 0; i < 9 * n; i++) { const v = r2(0.5, 4.6) * n; puff({ x: p.x, y: p.y, z: p.z, vx: d.x * v + r2(-0.4, 0.4), vy: d.y * v + r2(-0.15, 0.45), vz: d.z * v + r2(-0.4, 0.4), s: r2(0.10, 0.22), gs: r2(0.5, 1.0), drag: 3.6, g: -0.12, a: r2(0.24, 0.44), life: r2(1.4, 3.2), spin: r2(-0.4, 0.4), c }); } }
export function flash(p, d, c = [9, 5, 1.8], n = 1) { for (let i = 0; i < 7; i++) puff({ x: p.x + d.x * i * 0.06 * n, y: p.y + d.y * i * 0.06 * n, z: p.z + d.z * i * 0.06 * n, kind: 1, c, a: 1, s: r2(0.16, 0.34) * n * (1 - i * 0.09), life: 0.055 + random() * 0.03, vx: d.x * 3, vy: d.y * 3, vz: d.z * 3 }); sparks(p, d, 9, c, 6); }
export function sparks(p, d, n = 8, c = [8, 4.2, 1.4], v = 4) { for (let i = 0; i < n; i++) puff({ x: p.x, y: p.y, z: p.z, kind: 1, c, a: 1, s: r2(0.018, 0.045), vx: d.x * v * random() + r2(-1.6, 1.6), vy: d.y * v * random() + r2(-0.4, 2.2), vz: d.z * v * random() + r2(-1.6, 1.6), g: 7, drag: 1, life: r2(0.25, 0.75) }); }
export function blood(p, d, n = 1, ash) { if (!S.blood) { smoke(p, d, 0.35, [0.4, 0.35, 0.3]); return; } const c = ash || [0.16, 0.008, 0.006]; for (let i = 0; i < 5 * n; i++) puff({ x: p.x, y: p.y, z: p.z, vx: d.x * r2(0.3, 2.2) + r2(-0.5, 0.5), vy: r2(-0.2, 0.9), vz: d.z * r2(0.3, 2.2) + r2(-0.5, 0.5), s: r2(0.07, 0.17), gs: 0.8, drag: 4, g: 1.8, a: r2(0.4, 0.75), life: r2(0.25, 0.55), c: c.map((q) => q * 0.9) }); for (let i = 0; i < 12 * n; i++) puff({ x: p.x, y: p.y, z: p.z, kind: 2, c, a: 0.95, s: r2(0.012, 0.045), vx: d.x * r2(0.5, 4) + r2(-1.2, 1.2), vy: r2(0.2, 2.8), vz: d.z * r2(0.5, 4) + r2(-1.2, 1.2), g: 9.8, drag: 0.4, life: 1.1, land: i % 4 ? null : 1 }); }
/* wet pieces that fly, fall and leave a stain where they land */
export function splat(p, d, n = 1) {
  if (!S.blood) return smoke(p, d, 0.5, [0.4, 0.35, 0.3]);
  for (let i = 0; i < 16 * n; i++) puff({ x: p.x + r2(-0.07, 0.07), y: p.y + r2(-0.07, 0.07), z: p.z + r2(-0.07, 0.07), kind: 2, c: i % 5 ? [0.20, 0.012, 0.009] : [0.34, 0.20, 0.15], s: r2(0.018, i % 4 ? 0.04 : 0.075), vx: d.x * r2(1, 6) + r2(-2, 2), vy: r2(0.6, 4.2), vz: d.z * r2(1, 6) + r2(-2, 2), g: 10, drag: 0.4, spin: r2(-9, 9), life: r2(0.9, 1.5), land: i % 3 === 0 });
  for (let i = 0; i < 5 * n; i++) puff({ x: p.x, y: p.y, z: p.z, vx: d.x * r2(1, 4) + r2(-1, 1), vy: r2(0, 1.4), vz: d.z * r2(1, 4) + r2(-1, 1), s: r2(0.12, 0.26), gs: 1.3, drag: 4.5, g: 1.2, a: r2(0.5, 0.8), life: r2(0.3, 0.65), c: [0.17, 0.008, 0.006] });
}
export function ash(p, n = 1, c = [0.5, 3.4, 0.8]) { for (let i = 0; i < 4 * n; i++) { puff({ x: p.x + r2(-0.25, 0.25), y: p.y + r2(-0.7, 0.5), z: p.z + r2(-0.25, 0.25), vx: r2(-0.3, 0.6), vy: r2(0.3, 1.4), vz: r2(-0.3, 0.3), kind: i % 2, c: i % 2 ? c : [0.10, 0.10, 0.09], a: i % 2 ? 1 : 0.4, s: i % 2 ? r2(0.015, 0.045) : r2(0.05, 0.2), gs: i % 2 ? 0 : 0.2, g: -0.6, drag: 1, life: r2(0.5, 1.5) }); } }
export function dirtUp(p, n = 1) { for (let i = 0; i < 9 * n; i++) puff({ x: p.x + r2(-0.35, 0.35), y: 0.05, z: p.z + r2(-0.35, 0.35), vx: r2(-0.8, 0.8), vy: r2(0.8, 2.6), vz: r2(-0.8, 0.8), kind: i % 3 ? 2 : 0, c: i % 3 ? [0.10, 0.065, 0.04] : lightOf.smoke.map((q) => q * 0.55), a: i % 3 ? 1 : 0.35, s: i % 3 ? r2(0.03, 0.08) : r2(0.2, 0.4), gs: i % 3 ? 0 : 0.6, g: i % 3 ? 9 : 0, life: i % 3 ? 0.8 : 1.5, drag: 1 }); }
/* ---------- marks on the ground ---------- */
const MN = 70, mg = new T.InstancedBufferGeometry(), mb = new T.PlaneGeometry(1, 1).rotateX(-PI / 2); mg.index = mb.index; mg.setAttribute("position", mb.attributes.position); mg.setAttribute("uv", mb.attributes.uv); mg.setAttribute("normal", mb.attributes.normal);
const mA = new T.InstancedBufferAttribute(new Float32Array(MN * 4), 4), mBf = new T.InstancedBufferAttribute(new Float32Array(MN * 4), 4); mg.setAttribute("aA", mA); mg.setAttribute("aB", mBf); let mi = 0; const grow = [];
const mm = hook(new T.MeshStandardMaterial({ map: tex("blood", true, false), transparent: true, depthWrite: false, roughness: 0.16, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), "mark", (s) => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aA,aB; varying vec2 vMk;").replace("#include <begin_vertex>", "float q=aB.x; vec3 transformed=vec3(position.x*cos(q)-position.z*sin(q),0.,position.x*sin(q)+position.z*cos(q))*aA.w+aA.xyz; vMk=aB.yz;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vMk;").replace("#include <map_fragment>", "vec2 cell=vec2(mod(vMk.x,2.),floor(vMk.x*.5)); vec4 tx=texture2D(map,(cell+clamp(vMapUv,.01,.99))*.5); diffuseColor=vMk.y>.5?vec4(.012,.011,.010,tx.a*.8):vec4(tx.rgb*.55,tx.a);").replace("#include <roughnessmap_fragment>", "float roughnessFactor=vMk.y>.5?.95:.14;"); });
const marks = new T.Mesh(mg, mm); marks.frustumCulled = false; marks.receiveShadow = true; marks.renderOrder = 1; scene.add(marks);
export function mark(x, z, s, burnt = 0, slow = 0) { if (!S.blood && !burnt) return; const i = (mi = (mi + 1) % MN); mA.setXYZW(i, x, 0.012 + i * 0.00012, z, slow ? 0.05 : s); mBf.setXYZW(i, random() * 6.28, (random() * 4) | 0, burnt, 0); mA.needsUpdate = mBf.needsUpdate = true; for (let k = grow.length - 1; k >= 0; k--) if (grow[k].i === i) grow.splice(k, 1); if (slow) grow.push({ i, s, t: 0, d: slow }); }
export function wipe() { mA.array.fill(0); mA.needsUpdate = true; grow.length = 0; for (const p of pool) p.t = 0; for (const b of beams) b.t = 0; waves.forEach((w) => scene.remove(w.m)); waves.length = 0; }
/* ---------- beams: camera-facing strips from a to b ---------- */
const BN = 60, bg = new T.InstancedBufferGeometry(), bb = new T.PlaneGeometry(1, 1); bg.index = bb.index; bg.setAttribute("position", bb.attributes.position); const ba = new T.InstancedBufferAttribute(new Float32Array(BN * 4), 4), be = new T.InstancedBufferAttribute(new Float32Array(BN * 4), 4), bc = new T.InstancedBufferAttribute(new Float32Array(BN * 4), 4); bg.setAttribute("aA", ba); bg.setAttribute("aE", be); bg.setAttribute("aC", bc);
const bm = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uTime: U.time }, vertexShader: `attribute vec4 aA,aE,aC; varying vec4 c; varying vec2 p; varying float l; void main(){vec4 a=viewMatrix*vec4(aA.xyz,1.),b=viewMatrix*vec4(aE.xyz,1.); vec4 m=mix(a,b,position.y+.5); vec3 d=normalize(b.xyz-a.xyz); vec3 s=normalize(cross(d,m.xyz)); m.xyz+=s*position.x*aA.w; p=vec2(position.x*2.,(position.y+.5)); l=length(b.xyz-a.xyz); c=aC; gl_Position=projectionMatrix*m;}`, fragmentShader: `varying vec4 c; varying vec2 p; varying float l; uniform float uTime; void main(){float x=abs(p.x); float a=pow(1.-x,2.2)+exp(-x*x*60.)*2.2; float w=c.a>1.5?.75+.35*sin(p.y*l*14.-uTime*60.)*exp(-x*3.):1.; float k=c.a>1.5?1.:c.a; gl_FragColor=vec4(c.rgb*a*w*k+vec3(1.)*exp(-x*x*160.)*k*2.,1.);}` });
const bmesh = new T.Mesh(bg, bm); bmesh.frustumCulled = false; bmesh.renderOrder = 6; scene.add(bmesh); const beams = [];
export function beam(a, b, w, c, life = 0.2, live = false) { const o = beams.find((q) => q.t <= 0) || (beams.length < BN && (beams.push({}), beams.at(-1))); if (o) Object.assign(o, { a: a.clone(), b: b.clone(), w, c, t: life, life, live }); return o; }
export function bolt(a, b, c, w = 0.12) { let p = a.clone(); const n = 7, d = b.clone().sub(a), l = d.length() * 0.07; for (let i = 1; i <= n; i++) { const q = a.clone().addScaledVector(d, i / n); if (i < n) q.add(V(r2(-l, l), r2(-l, l), r2(-l, l))); beam(p, q, w, c, 0.22 + random() * 0.1); p = q; } }
/* ---------- the blade: a ribbon behind it, and the arc it throws ---------- */
const TN = 22, tg = new T.BufferGeometry(), tp = new T.BufferAttribute(new Float32Array(TN * 6), 3), ta = new T.BufferAttribute(new Float32Array(TN * 4), 2); tg.setAttribute("position", tp); tg.setAttribute("uv", ta); { const I = []; for (let i = 0; i < TN - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); tg.setIndex(I); }
const tm = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { c: { value: new T.Color() } }, vertexShader: "varying vec2 u; void main(){u=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}", fragmentShader: "varying vec2 u; uniform vec3 c; void main(){float a=u.x*u.x*smoothstep(0.,.9,u.y)*(1.+2.5*pow(u.y,14.)); gl_FragColor=vec4(c*a*.55,1.);}" });
const ribbon = new T.Mesh(tg, tm); ribbon.frustumCulled = false; ribbon.renderOrder = 6; scene.add(ribbon); const hist = [];
export function trail(a, b, c) { if (a) { hist.unshift([a.clone(), b.clone()]); if (hist.length > TN) hist.pop(); if (c) tm.uniforms.c.value.setRGB(...c); } else { hist.pop(); hist.pop(); } }
const waves = []; const wg = (() => { const g = new T.RingGeometry(0.75, 1.35, 40, 1, PI * 0.14, PI * 0.72); g.rotateX(-PI / 2); return g; })();
const wm = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { k: { value: 1 }, uTime: U.time }, vertexShader: "varying vec3 p; void main(){p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying vec3 p; uniform float k,uTime; void main(){float r=length(p.xz), a=atan(p.x,-p.z); float e=smoothstep(.75,1.28,r)*smoothstep(1.35,1.28,r); float t=smoothstep(1.13,.5,abs(a)); float f=e*t*(.8+.3*sin(a*30.+uTime*40.)); gl_FragColor=vec4((vec3(.35,1.1,3.2)*f*2.+vec3(3.,4.,5.)*pow(f,5.))*k,1.);}" });
export function throwArc(p, yaw, pitch, tilt, hit) { const m = new T.Mesh(wg, wm.clone()); m.material.uniforms.uTime = U.time; m.position.copy(p); m.rotation.set(pitch, yaw, tilt, "YXZ"); m.renderOrder = 6; scene.add(m); waves.push({ m, d: V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), t: 0, hit, seen: new Set() }); }
export const arcs = waves;
/* ---------- every frame ---------- */
// Only upload the live prefix. Multiple simulation steps may precede a draw.
const puffStreams=[aP,aC,aX], beamStreams=[ba,be,bc];
function upload(mesh,streams,n) {
  mesh.geometry.instanceCount=n;
  mesh.visible=n>0;
  if (!n) return;
  for(const attr of streams) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0,n*4);
    attr.needsUpdate=true;
  }
}
export function update(dt) {
  let n = 0; for (const p of pool) { if (p.t <= 0) continue; p.t -= dt; const k = max(0, p.t / p.life), q = Math.exp(-p.drag * dt); p.vx *= q; p.vy = p.vy * q - p.g * dt; p.vz *= q; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.s += p.gs * dt * (p.kind ? 1 : k + 0.2); p.rot += p.spin * dt; if (p.kind === 2 && p.y < 0.02) { if (p.land) mark(p.x, p.z, r2(0.14, 0.34)); p.t = 0; continue; } if (p.kind === 1 && p.g > 0 && p.y < 0.02) { p.y = 0.02; p.vy *= -0.4; }
    aP.setXYZW(n, p.x, p.y, p.z, p.s); aC.setXYZW(n, p.c[0], p.c[1], p.c[2], p.a * (p.kind ? min(1, k * 2.5) : k * min(1, (p.life - p.t) * 14 + 0.25))); aX.setXYZW(n, p.rot, p.kind, p.fr, p.stretch); n++; }
  upload(pts,puffStreams,n);
  for (let i = grow.length - 1; i >= 0; i--) { const g = grow[i]; g.t += dt; const k = min(1, g.t / g.d); mA.setW(g.i, g.s * (0.12 + 0.88 * Math.sqrt(k))); mA.needsUpdate = true; if (k >= 1) grow.splice(i, 1); }
  n = 0; for (const b of beams) { if (b.t <= 0) continue; const k = b.live ? 2 : b.t / b.life; ba.setXYZW(n, b.a.x, b.a.y, b.a.z, b.w * (b.live ? r2(0.85, 1.15) : 0.4 + 0.6 * k)); be.setXYZW(n, b.b.x, b.b.y, b.b.z, 0); bc.setXYZW(n, b.c[0], b.c[1], b.c[2], b.live ? 2 : k * k); n++; b.t -= dt; } upload(bmesh,beamStreams,n);
  ribbon.visible = hist.length > 2; if (ribbon.visible) { for (let i = 0; i < TN; i++) { const [a, b] = hist[min(i, hist.length - 1)], k = max(0, 1 - i / (hist.length - 1)); tp.setXYZ(i * 2, a.x, a.y, a.z); tp.setXYZ(i * 2 + 1, b.x, b.y, b.z); ta.setXY(i * 2, k, 0); ta.setXY(i * 2 + 1, k, 1); } tp.needsUpdate = ta.needsUpdate = true; }
  for (let i = waves.length - 1; i >= 0; i--) { const w = waves[i]; w.t += dt; w.m.position.addScaledVector(w.d, dt * 15); const s = 1 + w.t * 0.9; w.m.scale.set(s, s, s); w.m.material.uniforms.k.value = min(1, (0.85 - w.t) * 4); w.hit(w); if (random() < 0.6) puff({ x: w.m.position.x + r2(-1, 1), y: w.m.position.y + r2(-0.3, 0.3), z: w.m.position.z + r2(-1, 1), kind: 1, c: [1, 2.4, 6], s: r2(0.02, 0.06), life: 0.6, a: 1, g: -0.2 }); if (w.t > 0.85 || w.dead) { scene.remove(w.m); w.m.material.dispose(); waves.splice(i, 1); } }
  void cam;
}

// Reuse the existing particle and beam batches, including for overlapping notes.
export function eruption(p, radius, blue, level) {
  const count = [9,14,22][level], color = blue ? [.55,3.2,5] : [5,1.48,.24];
  for (let i=0; i<count; i++) {
    const a=2*PI*(i+random()*.4)/count, x=Math.cos(a), z=Math.sin(a);
    const r=radius*r2(.46,.98), speed=blue ? -2.3 : 3.8;
    puff({x:p.x+x*r,y:.14,z:p.z+z*r,vx:x*speed,vz:z*speed,vy:r2(2,6),
      kind:1,c:color,s:r2(.06,.17),stretch:blue ? 3.4 : 1.6,life:r2(.25,.65),g:blue ? 1 : 11});
    if (!blue && i%2===0) puff({x:p.x+x*r,y:.14,z:p.z+z*r,vx:x*3,vz:z*3,
      vy:.8,c:[.42,.28,.16],s:.45,gs:1.4,a:.7,life:.65});
  }
  if (blue) for (let i=0;i<1+level;i++) bolt(V(p.x+r2(-1,1),6,p.z+r2(-1,1)),p,color,.14);
  else flash(p,V(0,1,0),color,.85);
}
