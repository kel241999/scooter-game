import {skyImage} from "./landscape.js";
/* engine: renderer, sky, fog, surfaces and the film stage (occlusion, bloom, light shafts, tone, grade). */
import * as T from "./three.js";
export { T };
const V = (x, y, z) => new T.Vector3(x, y, z);
export const renderer = new T.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
document.body.append(renderer.domElement);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.info.autoReset = false;
export const scene = new T.Scene(), cam = new T.PerspectiveCamera(56, 1, 0.08, 260);
scene.matrixWorldAutoUpdate = true;

/* ---------- things every shader can see ---------- */
export const U = {
  time: { value: 0 }, sunDir: { value: V(0.29, 0.19, -1).normalize() }, fogSun: { value: new T.Color() }, fogLow: { value: 0.12 }, night: { value: 0 }, wet: { value: 0 }, cloud: { value: 0 }, snow: { value: 0 },
};
scene.fog = new T.FogExp2(0xffffff, 0.02);
/* fog that lies low, thickens with distance and glows toward the sun */
const C = T.ShaderChunk;
C.fog_pars_vertex = "#ifdef USE_FOG\n varying vec3 vFogV;\n#endif";
C.fog_vertex = "#ifdef USE_FOG\n vFogV = transpose(mat3(viewMatrix))*mvPosition.xyz;\n#endif";
C.fog_pars_fragment = `#ifdef USE_FOG
 varying vec3 vFogV; uniform vec3 fogColor; uniform float fogDensity; uniform vec3 uSunDir; uniform vec3 uFogSun; uniform float uFogLow;
 vec4 fogOf(vec3 v){float d=length(v); vec3 n=v/max(d,1e-4); float b=uFogLow, k=n.y*b; float q=abs(k)<1e-4?d:(1.-exp(-d*k))/k; float a=1.-exp(-fogDensity*exp(-max(cameraPosition.y,0.)*b)*q);
  float s=max(dot(n,uSunDir),0.); return vec4(mix(fogColor,uFogSun,s*s*.35+pow(s,14.)*.65),clamp(a,0.,1.));}
#endif`;
C.fog_fragment = "#ifdef USE_FOG\n vec4 fg_=fogOf(vFogV); gl_FragColor.rgb=mix(gl_FragColor.rgb,fg_.rgb,fg_.a);\n#endif";
/* every material goes through here, so it gets the shared values and any extra code */
export function hook(m, key, fn) {
  m.onBeforeCompile = (s) => { s.uniforms.uSunDir = U.sunDir; s.uniforms.uFogSun = U.fogSun; s.uniforms.uFogLow = U.fogLow; s.uniforms.uTime = U.time; s.uniforms.uWet = U.wet; s.uniforms.uSnow = U.snow; s.uniforms.uCloud = U.cloud; fn?.(s); };
  m.customProgramCacheKey = () => key || "plain";
  return m;
}

/* ---------- textures ---------- */
const small = matchMedia("(pointer: coarse)").matches, loader = new T.TextureLoader(), waits = [];
export let got = 0, want = 0;
export function tex(name, srgb = false, wrap = true) {
  want++;
  let t; const p = new Promise((ok) => { t = loader.load("./tex/" + name + ".webp", () => { got++; ok(); }, undefined, () => { got++; ok(); }); });
  waits.push(p);
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  if (wrap) t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = small ? 3 : 8;
  return t;
}
export const ready = () => Promise.all(waits);
/* the _n files hold the slope in red and green and the roughness in blue */
export const PACKED = (s) => {
  s.fragmentShader = "uniform float uSurfaceMoisture;\n"+s.fragmentShader;
  s.uniforms.uSurfaceMoisture=U.wet;
  s.fragmentShader=s.fragmentShader
    .replace("#include <roughnessmap_fragment>", "vec3 pk_=texture2D(normalMap,vNormalMapUv).xyz; float dampness=uSurfaceMoisture*(.25+.65*pk_.z); diffuseColor.rgb*=1.-.19*dampness; float roughnessFactor=mix(roughness*pk_.z,max(.12,roughness*pk_.z*.55),dampness);")
    .replace("#include <normal_fragment_maps>", "vec3 mapN=vec3(pk_.xy*2.-1.,0.); mapN.xy*=normalScale; mapN.z=sqrt(max(0.,1.-dot(mapN.xy,mapN.xy))); normal=normalize(tbn*mapN);")
    /* close up, the same texture again much finer: grain in the wood, grit in the road. Fades out before it can shimmer */
    .replace("#include <map_fragment>", `#include <map_fragment>
      vec2 fu_=vMapUv*6.3+vec2(.37,.11); float near_=1.-smoothstep(.10,.55,length(fwidth(fu_))*14.);
      vec3 fine_=vec3(.5); if(near_>.01){ fine_=texture2D(normalMap,fu_).xyz; float g_=dot(texture2D(map,fu_).rgb,vec3(.333))/max(.04,dot(textureLod(map,fu_,7.).rgb,vec3(.333))); diffuseColor.rgb*=mix(1.,clamp(g_,.55,1.5),.42*near_); }`)
    .replace("mapN.xy*=normalScale;", "mapN.xy=mapN.xy*normalScale*1.2+(fine_.xy*2.-1.)*.55*near_;");
};
export function surface(name, o = {}) {
  const m = new T.MeshStandardMaterial({ map: tex(name, true), normalMap: tex(name + "_n"), roughness: 1, vertexColors: true, ...o });
  return hook(m, "packed", PACKED);
}

/* ---------- sky: also the light that everything shiny reflects ---------- */
const panoramas=[skyImage(false),skyImage(true)];
const skyU = { panorama:{value:panoramas[0]}, uCloud: U.cloud, uSunDir: U.sunDir, night: U.night, uTime: U.time, moon: { value: tex("moon", true, false) }, env: { value: 0 } };
const skyMat = new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: "varying vec3 v; void main(){v=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww;}",
  fragmentShader: `varying vec3 v; uniform vec3 uSunDir; uniform float night,uTime,env,uCloud; uniform sampler2D moon,panorama;
  float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
  float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+vec2(7.1,3.7);a*=.5;}return s;}
  void main(){vec3 d=normalize(v); float y=max(d.y,0.), s=max(dot(d,uSunDir),0.);
   vec3 day=mix(vec3(1.30,.56,.20),vec3(.50,.30,.30),smoothstep(0.,.22,y)); day=mix(day,vec3(.085,.12,.215),smoothstep(.10,.62,y)); day+=vec3(1.5,.62,.18)*pow(s,7.)*.55+vec3(2.6,1.3,.5)*pow(s,60.);
   vec3 ngt=mix(vec3(.060,.088,.120),vec3(.010,.018,.036),smoothstep(0.,.45,y)); ngt+=vec3(.10,.15,.20)*pow(s,10.)*.8+vec3(.35,.45,.55)*pow(s,130.)*.8;
   vec2 uv=vec2(.5+atan(d.z,d.x)/6.283185,.5+asin(clamp(d.y,-1.,1.))/3.141593);
   vec3 c=mix(mix(day,ngt,night),texture2D(panorama,uv).rgb,.47);
   // clouds, lit from below by the low sun or from behind by the moon
   vec2 q=d.xz/(d.y+.16)*1.15; float w=fb(q*.8+uTime*.004), cl=smoothstep(.46,.80,fb(q+w*1.3+vec2(uTime*.007,0.))), th=smoothstep(.5,1.,fb(q*1.9+w*2.+3.)); float fade=smoothstep(.015,.16,d.y);
   vec3 lit=mix(mix(vec3(1.9,.62,.22),vec3(.95,.42,.32),smoothstep(.05,.5,y)),vec3(.055,.075,.10)+vec3(.5,.6,.7)*pow(s,9.),night), dark=mix(vec3(.16,.10,.115),vec3(.008,.012,.02),night);
   c=mix(c,mix(lit,dark,th*.85),cl*fade*.86);
   if(night>.5){vec2 g=d.xz/(1.+d.y)*170.; vec2 i=floor(g); float r=h(i); float st=smoothstep(.42,.0,length(fract(g)-.5))*step(.988,r)*(.4+.6*h(i+3.)); c+=st*(1.-cl)*fade*vec3(.7,.8,1.)*.9*(.75+.25*sin(uTime*2.+r*90.));}
   // the disc
   vec3 rt=normalize(cross(vec3(0,1,0),uSunDir)), up=cross(uSunDir,rt); vec2 m=vec2(dot(d,rt),dot(d,up)); float front=step(0.,dot(d,uSunDir));
   if(night>.5){vec2 t=m/.056; float a=smoothstep(1.,.95,length(t))*front; if(a>0.&&env<.5){vec3 mo=texture2D(moon,vec2(t.x*.25+.25,t.y*.5+.5)).rgb; c=mix(c,(mo*.9+.25)*vec3(1.5,1.62,1.8)*1.6,a*(1.-cl*.75));} else if(env>.5) c+=vec3(1.2,1.4,1.7)*6.*smoothstep(.12,.0,length(m))*front;}
   else c+=vec3(18.,9.5,3.8)*smoothstep(.036,.028,length(m))*front*(1.-cl*.6);
   vec3 overcast = mix(vec3(.37,.39,.45),vec3(.040,.058,.084),night)*(.66+.68*th-.27*y);
   c=mix(c,overcast,uCloud*(1.-env));
   // hills and far woods
   float az=atan(d.x,d.z); float r1=.050+.030*fb(vec2(az*2.2,1.))+.012*fb(vec2(az*9.,4.)), r2=.012+.030*fb(vec2(az*4.,9.))+.010*n(vec2(az*110.,2.));
   vec3 f1=mix(mix(vec3(.46,.23,.17),vec3(1.1,.48,.18),s*s),vec3(.030,.045,.062),night), f2=mix(mix(vec3(.17,.095,.080),vec3(.50,.20,.09),s*s),vec3(.012,.018,.026),night);
   c=mix(c,f1,smoothstep(r1+.002,r1-.002,d.y)); c=mix(c,f2,smoothstep(r2+.0015,r2-.0015,d.y));
   if(d.y<0.&&env>.5) c=mix(vec3(.13,.085,.055),vec3(.012,.013,.013),night);
   gl_FragColor=vec4(c,1.);}`,
});
export const sky = new T.Mesh(new T.SphereGeometry(100, 48, 32), skyMat);
sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
const pm = new T.PMREMGenerator(renderer), envs = {};
function envFor(k) {
  if (envs[k]) return envs[k];
  const s = new T.Scene(), m = new T.Mesh(sky.geometry, skyMat.clone());
  m.material.uniforms = { ...skyU, env: { value: 1 } };
  m.material.vertexShader = "varying vec3 v; void main(){v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}";
  s.add(m); return (envs[k] = pm.fromScene(s, 0.012, 0.1, 300).texture);
}

/* ---------- lights ---------- */
export const sun = new T.DirectionalLight(0xffffff, 1), hemi = new T.HemisphereLight(0xffffff, 0x000000, 1);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 90 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.022; sun.shadow.radius = 2.2;
const bounce=new T.AmbientLight(0xa7bad6,.2);
scene.add(sun, sun.target, hemi,bounce);
const look = { exposure: 1, tint: V(1, 1, 1), lift: V(0, 0, 0), sat: 1, rays: 0, bloom: 0.1 };
export const setLook = (o) => Object.assign(look, o);
export function timeOfDay(k) {
  const night = k === "night"; U.night.value = night ? 1 : 0; U.wet.value = night ? 1 : 0.0;
  U.sunDir.value.set(...(night ? [0.42, 0.40, -0.92] : [0.34, 0.235, -1])).normalize();
  skyU.panorama.value=panoramas[night?1:0];
  scene.environment = envFor(k);
  scene.fog.color.setRGB(...(night ? [0.032, 0.050, 0.066] : [0.62, 0.31, 0.19])); U.fogSun.value.setRGB(...(night ? [0.115, 0.165, 0.205] : [1.75, 0.82, 0.34]));
  dryFog.copy(scene.fog.color); drySunFog.copy(U.fogSun.value);
  scene.fog.density = night ? 0.034 : 0.0105; U.fogLow.value = night ? 0.20 : 0.10;
  bounce.intensity=night?.16:.26;
  sun.color.setRGB(...(night ? [0.62, 0.78, 1] : [1, 0.62, 0.32])); sun.intensity = night ? 1.55 : 5.2;
  hemi.color.setRGB(...(night ? [0.35, 0.48, 0.66] : [0.62, 0.58, 0.72])); hemi.groundColor.setRGB(...(night ? [0.10, 0.10, 0.09] : [0.42, 0.27, 0.16])); hemi.intensity = night ? 0.42 : 0.55;
  setLook(night ? { exposure: 1.75, tint: V(0.97, 1.0, 1.04), lift: V(0.0, 0.004, 0.010), sat: 0.92, rays: 0.32, bloom: 0.085 } : { exposure: 0.98, tint: V(1.04, 1.0, 0.95), lift: V(0.010, 0.004, 0.006), sat: .98, rays: .23, bloom: .045 });
  updateWeather();
}
/* the shadow box walks with the player in whole texels, so edges do not crawl */
const sv = V(0, 0, 0), sx = V(0, 0, 0), sy = V(0, 0, 0);
export function followSun(p) {
  const d = U.sunDir.value, tx = 38 / sun.shadow.mapSize.x; sx.set(0, 1, 0).cross(d).normalize(); sy.copy(d).cross(sx);
  sv.copy(p); const a = sv.dot(sx), b = sv.dot(sy); sv.addScaledVector(sx, Math.round(a / tx) * tx - a).addScaledVector(sy, Math.round(b / tx) * tx - b);
  sun.target.position.copy(sv); sun.position.copy(sv).addScaledVector(d, 45); sun.target.updateMatrixWorld();
}

/* ---------- the film stage ---------- */
const tri = new T.BufferGeometry(); tri.setAttribute("position", new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const quad = new T.Mesh(tri), qs = new T.Scene(), qc = new T.Camera(); quad.frustumCulled = false; qs.add(quad);
const pass = (fs, u) => new T.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: "varying vec2 uv_; void main(){uv_=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.);}", fragmentShader: "precision highp float; varying vec2 uv_;\n" + fs });
const S = (v = null) => ({ value: v });
const down = pass(`uniform sampler2D t; uniform vec2 px; uniform float first; vec3 g(vec2 o){vec3 c=texture2D(t,uv_+o*px).rgb; if(first>.5){ if(!(c.r+c.g+c.b<1e5)) return vec3(0.);float l=max(c.r,max(c.g,c.b)); c=min(c,vec3(24.)); c*=smoothstep(.75,2.2,l); c/=1.+l*.10;} return c;} void main(){gl_FragColor=vec4((g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*.2+g(vec2(0))*.2,1.);}`, { t: S(), px: S(new T.Vector2()), first: S(0) });
const up = pass(`uniform sampler2D t,b; uniform vec2 px; void main(){vec3 c=texture2D(t,uv_).rgb*4.; for(int i=0;i<4;i++){float a=float(i)*1.5708; c+=texture2D(t,uv_+vec2(cos(a),sin(a))*px*1.4).rgb*2.+texture2D(t,uv_+vec2(cos(a+.785),sin(a+.785))*px*1.9).rgb;} gl_FragColor=vec4(texture2D(b,uv_).rgb+c/16.,1.);}`, { t: S(), b: S(), px: S(new T.Vector2()) });
const rays = pass(`uniform sampler2D d,c; uniform vec2 sp; uniform float on; void main(){vec2 s=(sp-uv_)/26.; vec2 p=uv_+s*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); float a=0.,w=1.,k=0.; vec3 o=vec3(0.); for(int i=0;i<26;i++){float z=texture2D(d,p).r; vec3 q=min(texture2D(c,p).rgb,vec3(5.)); o+=(z>.99999?q:vec3(0.))*w; k+=w; w*=.955; p+=s;} float r=length((sp-uv_)*vec2(1.6,1.)); gl_FragColor=vec4(o/k*smoothstep(1.35,.0,r)*on,1.);}`, { d: S(), c: S(), sp: S(new T.Vector2()), on: S(0) });
const soft = pass(`uniform sampler2D t; uniform vec2 px; void main(){vec3 c=vec3(0.); float w=0.; for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){float k=exp(-float(i*i+j*j)*.22); c+=texture2D(t,uv_+vec2(i,j)*px*1.5).rgb*k; w+=k;} gl_FragColor=vec4(c/w,1.);}`, { t: S(), px: S(new T.Vector2()) });
const ao = pass(`uniform sampler2D d; uniform mat4 ip; uniform vec2 pr; uniform vec2 px; vec3 P(vec2 u){float z=texture2D(d,u).r; vec4 q=ip*vec4(u*2.-1.,z*2.-1.,1.); return q.xyz/q.w;}
 void main(){float z0=texture2D(d,uv_).r; if(z0>.99999){gl_FragColor=vec4(1.);return;} vec3 p=P(uv_); vec3 a=P(uv_+vec2(px.x,0.))-p,b=p-P(uv_-vec2(px.x,0.)),e=P(uv_+vec2(0.,px.y))-p,f=p-P(uv_-vec2(0.,px.y)); vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(e.z)<abs(f.z)?e:f));
 float an=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283, o=0.; float R=.55; for(int i=0;i<12;i++){float t=(float(i)+.5)/12., g=an+float(i)*2.39996; vec2 u=uv_+vec2(cos(g),sin(g))*pr*R*t/max(-p.z,.4); vec3 v=P(u)-p; float l=length(v); o+=max(dot(v,n)/max(l,.001)-.12,0.)*smoothstep(R*1.6,R*.35,l);} o=1.-o/12.*2.0; gl_FragColor=vec4(mix(clamp(o,0.,1.),1.,smoothstep(16.,30.,-p.z)),-p.z/64.,0.,1.);}`, { d: S(), ip: S(new T.Matrix4()), pr: S(new T.Vector2()), px: S(new T.Vector2()) });
const blur = pass(`uniform sampler2D t; uniform vec2 px; void main(){vec2 c=texture2D(t,uv_).rg; float s=c.r,w=1.; for(int i=-2;i<=1;i++)for(int j=-2;j<=1;j++){vec2 q=texture2D(t,uv_+(vec2(i,j)+.5)*px).rg; float k=exp(-abs(q.g-c.g)*260.); s+=q.r*k; w+=k;} gl_FragColor=vec4(s/w,c.g,0.,1.);}`, { t: S(), px: S(new T.Vector2()) });
export const film = pass(`uniform sampler2D t,b,r,a; uniform float exposure,sat,bloom,ray,hasAo,time,hurt,charge,fade; uniform vec3 tint,lift; uniform vec2 px,motion;
 vec3 aces(vec3 x){const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=A*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(B*x,0.,1.);}
 void main(){vec2 q=uv_-.5; float e=dot(q,q); vec2 ca=q*e*.0015; vec3 c=vec3(texture2D(t,uv_-ca).r,texture2D(t,uv_).g,texture2D(t,uv_+ca).b);
  if(dot(motion,motion)>.00000001)c=mix(c,(texture2D(t,uv_-motion).rgb+texture2D(t,uv_+motion).rgb)*.5,.29);
  if(!(c.r+c.g+c.b<1e5)) c=vec3(0.);
  vec3 sh=(texture2D(t,uv_+vec2(px.x,0.)).rgb+texture2D(t,uv_-vec2(px.x,0.)).rgb+texture2D(t,uv_+vec2(0.,px.y)).rgb+texture2D(t,uv_-vec2(0.,px.y)).rgb)*.25; vec3 df=c-sh; float lc=dot(c,vec3(.33)),ls=dot(sh,vec3(.33)),ed=smoothstep(.12,.55,abs(lc-ls)/(lc+ls+.03)); c=max(mix(c+clamp(df*.26,-.10*(c+.05),.10*(c+.05)),sh,ed*.5),0.); /* sharpen texture, soften hard edges */
  if(hasAo>.5) c*=mix(vec3(texture2D(a,uv_).r),vec3(1.),smoothstep(.8,3.,max(c.r,c.g))*.8); c+=texture2D(b,uv_).rgb*bloom+texture2D(r,uv_).rgb*ray; c=min(c*exposure*tint*(1.-e*.42),vec3(12.)); c=aces(c*1.25)+lift*(1.-c); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,sat*(1.-hurt*.45)); c=mix(c,c*c*(3.-2.*c),.17); c+=vec3(-.006,.006,.014)*(1.-smoothstep(.04,.44,l))+vec3(.017,.006,-.009)*smoothstep(.5,.92,l);
  c=mix(c,vec3(.42,.012,.008)*(.35+l),smoothstep(.10,.55,e)*hurt); c=mix(c,vec3(1.,.62,.25)*(.3+l),smoothstep(.16,.6,e)*charge*.6); c=pow(max(c,0.),vec3(1./2.2)); c+=(fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.006*(1.-l*.6); gl_FragColor=vec4(c*fade,1.);}`,
  { motion:S(new T.Vector2()), t: S(), b: S(), r: S(), a: S(), exposure: S(1), sat: S(1), bloom: S(0.08), ray: S(0), hasAo: S(0), time: U.time, hurt: S(0), charge: S(0), fade: S(1), tint: S(V(1, 1, 1)), lift: S(V(0, 0, 0)), px: S(new T.Vector2()) });
let main, bl = [], bu = [], rr, r2_, a1, a2;
const half = { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
/* 0 light, 1 good, 2 full */
export const Q = { level: 1, scale: 1 };
export function resize() {
  const cap = [1.0, 1.4, 2][Q.level] * Q.scale, pr = Math.min(devicePixelRatio || 1, cap), w = Math.max(2, Math.round(innerWidth * pr)), h = Math.max(2, Math.round(innerHeight * pr));
  renderer.setPixelRatio(1); renderer.setSize(w, h, false); renderer.domElement.style.width = "100%"; renderer.domElement.style.height = "100%";
  cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
  for (const r of [main, rr, r2_, a1, a2, ...bl, ...bu]) r?.dispose(); main?.depthTexture?.dispose();
  main = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: Q.level ? 4 : 2, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
  main.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType);
  bl = []; bu = []; let x = w, y = h; for (let i = 0; i < 6; i++) { x = Math.max(2, x >> 1); y = Math.max(2, y >> 1); bl.push(new T.WebGLRenderTarget(x, y, half)); if (i < 5) bu.push(new T.WebGLRenderTarget(x, y, half)); }
  rr = new T.WebGLRenderTarget(Math.max(2, w >> 2), Math.max(2, h >> 2), half); r2_ = new T.WebGLRenderTarget(Math.max(2, w >> 2), Math.max(2, h >> 2), half); a1 = new T.WebGLRenderTarget(w >> 1, h >> 1, half); a2 = new T.WebGLRenderTarget(w >> 1, h >> 1, half);
  const s = [1024, 1536, 2048][Q.level]; if (sun.shadow.mapSize.x !== s) { sun.shadow.mapSize.set(s, s); sun.shadow.map?.dispose(); sun.shadow.map = null; }
}
function run(m, to) { quad.material = m; renderer.setRenderTarget(to); renderer.render(qs, qc); }
const sp = V(0, 0, 0); let beat = 0;
const previousView=new T.Vector3(), viewDirection=new T.Vector3(),cameraRight=new T.Vector3(),cameraUp=new T.Vector3();
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
export function draw(sc = scene, c = cam, o = {}) {
  if (sc === scene) { updateWeather(); /* shadows every other frame, except on full */ renderer.shadowMap.autoUpdate = false; if (Q.level === 2 || !(++beat & 1) || beat < 4) renderer.shadowMap.needsUpdate = true; }
  renderer.info.reset(); renderer.autoClear = true;
  renderer.setRenderTarget(main); renderer.render(sc, c);
  const w = main.width, h = main.height;
  const levels = Q.level + 4;
  let src = main; for (let i = 0; i < levels; i++) { down.uniforms.t.value = src.texture; down.uniforms.px.value.set(1 / src.width, 1 / src.height); down.uniforms.first.value = i ? 0 : 1; run(down, bl[i]); src = bl[i]; }
  for (let i = levels - 2; i >= 0; i--) { up.uniforms.t.value = src.texture; up.uniforms.b.value = bl[i].texture; up.uniforms.px.value.set(1 / src.width, 1 / src.height); run(up, bu[i]); src = bu[i]; }
  const f = film.uniforms;
  c.getWorldDirection(viewDirection);f.motion.value.set(0,0);
  if(sc===scene && !reduced.matches && viewDirection.distanceToSquared(previousView)<.055){
    cameraRight.setFromMatrixColumn(c.matrixWorld,0);cameraUp.setFromMatrixColumn(c.matrixWorld,1);
    previousView.sub(viewDirection);
    f.motion.value.set(previousView.dot(cameraRight),previousView.dot(cameraUp)).multiplyScalar(.13).clampLength(0,.003);
  }
  previousView.copy(viewDirection);f.b.value = src.texture;
  sp.copy(U.sunDir.value).multiplyScalar(100).add(c.position).project(c); const ok = Q.level && sc === scene && sp.z < 1 && Math.abs(sp.x) < 1.7 && Math.abs(sp.y) < 1.9;
  f.ray.value = ok ? look.rays * (1-U.cloud.value) : 0; if (ok) { rays.uniforms.d.value = main.depthTexture; rays.uniforms.c.value = bl[2].texture; rays.uniforms.sp.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5); rays.uniforms.on.value = 1; run(rays, rr); soft.uniforms.t.value = rr.texture; soft.uniforms.px.value.set(1 / rr.width, 1 / rr.height); run(soft, r2_); } f.r.value = r2_.texture;
  const useAo = Q.level === 2; f.hasAo.value = useAo ? 1 : 0; if (useAo) { ao.uniforms.d.value = main.depthTexture; ao.uniforms.ip.value.copy(c.projectionMatrixInverse); ao.uniforms.px.value.set(1 / w, 1 / h); ao.uniforms.pr.value.set(c.projectionMatrix.elements[0] * 0.5, c.projectionMatrix.elements[5] * 0.5); run(ao, a1); blur.uniforms.t.value = a1.texture; blur.uniforms.px.value.set(2 / w, 2 / h); run(blur, a2); } f.a.value = a2.texture;
  f.t.value = main.texture; f.px.value.set(1 / w, 1 / h); f.exposure.value = (o.exposure ?? 1) * look.exposure; f.tint.value.copy(look.tint); f.lift.value.copy(look.lift); f.sat.value = look.sat; f.bloom.value = look.bloom; if (o.plain) { f.exposure.value = o.exposure; f.tint.value.set(1, 1, 1); f.lift.value.set(0, 0, 0); f.hurt.value = 0; }
  run(film, null);
}
/* keeps the pace: less picture before fewer frames. When two cuts in a row do not help, the picture is not
   what holds it back (a phone in low power mode runs at 30), so it goes back up and stays */
let slow = 0, avg = 16, before = 0, misses = 0, settled = false;
const cuts = [];
export function pace(ms) {
  if (ms > 250 || settled) return; avg += (ms - avg) * 0.06;
  slow = avg > 19.5 ? slow + 1 : Math.max(0, slow - 1); if (slow < 60) return; slow = 0;
  if (before) misses = avg > before * 0.94 ? misses + 1 : 0;
  if (misses >= 2) { const c = cuts[Math.max(0, cuts.length - 2)]; Q.level = c[0]; Q.scale = c[1]; settled = true; resize(); return true; }
  if (Q.scale <= 0.72 && !Q.level) { settled = true; return; }
  cuts.push([Q.level, Q.scale]); before = avg; if (Q.scale > 0.72) Q.scale -= 0.1; else { Q.level--; Q.scale = 0.95; } avg = 18; resize(); return true;
}

/* Weather follows simulation time so pausing and slow motion also affect the storm.
   One instanced draw, no particle allocation or CPU physics in the frame loop. */
export const weatherModes = ["Auto", "Clear", "Rain", "Snow", "Sleet", "Fog"];
let weather = "Auto", weatherStart = 0;
export const getWeather = () => weather;
export function setWeather(name) {
  if (!weatherModes.includes(name)) return;
  weather = name;
  weatherStart = U.time.value;
  updateWeather();
}

const roofMap = new Uint8Array(256 * 256);
const roofs = new T.DataTexture(roofMap, 256, 256, T.RedFormat);
roofs.needsUpdate = true;
export function swapRoofMap(other) {
  const previous = roofMap.slice();
  roofMap.set(other);
  roofs.needsUpdate = true;
  return previous;
}
export function shelter(x, z, width, depth, height) {
  const left = Math.max(0, Math.floor(128 + 4*x - 2*width));
  const right = Math.min(256, Math.ceil(128 + 4*x + 2*width));
  for (let j = Math.max(0, Math.floor(128 + 4*z - 2*depth)); j < Math.min(256, 128 + 4*z + 2*depth); j++) {
    for (let i = left; i < right; i++) roofMap[j*256+i] = Math.max(roofMap[j*256+i], Math.round(height * 16));
  }
  roofs.needsUpdate = true;
}
const stormGeo = new T.InstancedBufferGeometry();
stormGeo.setAttribute("position", new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0], 3));
stormGeo.setIndex([0,1,2,0,2,3]);
const drops = new Float32Array(2600*4);
for (let i = 0; i < drops.length; i++) drops[i] = Math.random();
stormGeo.setAttribute("seed", new T.InstancedBufferAttribute(drops, 4));
const storm = new T.Mesh(stormGeo, new T.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { clock: U.time, types: { value: V(1,0,0) }, coverMap: { value: roofs }, night: U.night },
  vertexShader: `
    attribute vec4 seed;
    uniform float clock;
    uniform vec3 types;
    uniform sampler2D coverMap;
    varying vec2 st;
    varying float alpha;
    void main() {
      float ice = step(types.x,seed.w);
      float flake = ice*(1.-step(types.x+types.y,seed.w));
      float rate = mix(mix(12.,7.,ice),1.3,flake)*(.77+.45*seed.x);
      float gust = sin(clock*.85+seed.y*6.28);
      vec2 wind = vec2(1.65,.58)*clock + vec2(gust,.5*cos(clock+seed.x*30.))*(.15+.6*flake);
      vec2 xz = mod(seed.xz*24. + wind - cameraPosition.xz + 12., 24.) - 12. + cameraPosition.xz;
      float y = mod(seed.y*11. - clock*rate,11.);
      float roof = texture2D(coverMap,xz/64.+.5).r*15.9375;
      vec4 mv = viewMatrix * vec4(xz.x,y,xz.y,1.);
      float d = length(mv.xyz);
      float size = (.7+.6*seed.z);
      float width = mix(mix(.006,.012,ice),.026,flake)*size;
      float len = mix(mix(.18,.045,ice),.028,flake)*size;
      vec2 along = (mat3(viewMatrix)*vec3(-1.65,rate,-.58)).xy;
      along /= max(length(along),.001);
      mv.xy += along*position.y*len + vec2(along.y,-along.x)*position.x*width;
      st = position.xy;
      alpha = (1.-smoothstep(9.,12.,d))*smoothstep(.5,1.8,d)*smoothstep(roof,roof+.2,y)
        *(1.-smoothstep(9.,11.,y))*mix(.44,.8,ice)*step(seed.w,types.x+types.y+types.z);
      gl_Position = projectionMatrix*mv;
    }`,
  fragmentShader: `
    varying vec2 st;
    varying float alpha;
    uniform float night;
    void main(){
      gl_FragColor = vec4(vec3(.72,.84,1.)*(1.-.6*night),alpha*(1.-smoothstep(.1,1.,dot(st,st))));
    }`
}));
storm.frustumCulled = false;
scene.add(storm);

// rain, snow, sleet, low cloud, extra mist
const fronts = { Clear:[0,0,0,0,0], Rain:[1,0,0,.84,.2], Snow:[0,1,0,.64,.55],
  Sleet:[.32,.12,.56,.92,.35], Fog:[0,0,0,.48,1] };
const route = ["Rain","Sleet","Snow","Fog","Clear"];
function updateWeather() {
  const t = Math.max(0,U.time.value-weatherStart)/75;
  const i = Math.floor(t)%route.length;
  const a = fronts[weather] || fronts[route[i]], b = fronts[weather] || fronts[route[(i+1)%route.length]];
  const f = T.MathUtils.smoothstep(t%1,.84,1);
  const blend = k => a[k]+f*(b[k]-a[k]);
  const rain = blend(0), snow = blend(1), ice = blend(2), cloud = blend(3), fog = blend(4);
  storm.visible = rain+snow+ice > 0;
  storm.material.uniforms.types.value.set(rain,snow,ice);
  stormGeo.instanceCount = [850,1700,2600][Q.level];
  const night = U.night.value;
  U.cloud.value = cloud;
  U.snow.value = snow;
  U.wet.value = Math.min(1, rain+ice+.35*night);
  scene.fog.density = (night ? .034 : .0105) + fog*.043;
  scene.fog.color.copy(dryFog).lerp(night ? nightFog : dayFog,cloud);
  U.fogSun.value.copy(drySunFog).lerp(scene.fog.color,cloud);
  sun.intensity = (night ? 1.55 : 5.2)*(1-.57*cloud);
  hemi.intensity = (night ? .42 : .55)*(1+.55*cloud+.16*snow);
}
const dryFog = new T.Color(), drySunFog = new T.Color();
const dayFog = new T.Color(.36,.39,.46), nightFog = new T.Color(.044,.063,.086);
