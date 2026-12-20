/* gl: WebGL2 renderer. Sun shadows, sky, street lamps, scooter headlight, fog, filmic tone. */
G.R = (function () {
  let gl, cv, prog, sprog, skyProg, beamProg, U = {}, SU = {}, KU = {}, BU = {}, smTex, smFB, SM = 2048, skyVao, ok = false;
  const VS = `#version 300 es
layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec3 aC;layout(location=3)in float aE;layout(location=4)in float aM;
uniform mat4 uVP,uM,uL;uniform vec3 uMul;
out vec3 vW,vN,vC;out float vE,vM;out vec4 vL;
void main(){vec4 w=uM*vec4(aP,1.);vW=w.xyz;vN=mat3(uM)*aN;vC=aC*uMul;vE=aE;vM=aM;vL=uL*w;gl_Position=uVP*w;}`;
  const FS = `#version 300 es
precision highp float;precision highp sampler2DShadow;
in vec3 vW,vN,vC;in float vE,vM;in vec4 vL;
uniform vec3 uSun,uSunC,uSky,uGnd,uFog,uCam,uHP,uHD,uHor;uniform float uFogD,uNight,uSh,uHL,uEmi,uWet;
uniform vec4 uLamp[12];uniform sampler2DShadow uSM;
out vec4 o;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.5+vn(p*2.13)*.3+vn(p*4.41)*.2;}
vec3 detail(vec3 c,float m,vec3 w,vec3 n){
 float u=abs(n.x)>.5?w.z:w.x;
 if(m<.5)return c;
 if(m<1.5)return c*(.8+fbm(w.xz*.3)*.28+hs(floor(w.xz*30.))*.1);
 if(m<2.5){float g=fbm(w.xz*.15);return mix(c*.78,c*vec3(1.3,1.18,.72),g)*(.88+hs(floor(w.xz*18.))*.22);}
 if(m<3.5)return c*(.88+fbm(w.xz*1.2+w.y*2.)*.2);
 if(m<4.5){float l=fract(w.y*4.3);return c*(.84+.16*smoothstep(0.,.18,l))*(.96+hs(vec2(floor(w.y*4.3),floor(u*.3)))*.06);}
 if(m<5.5){float r=floor(w.y*7.5),b=fract(u*3.4+.5*mod(r,2.)),v=fract(w.y*7.5);float mo=step(.07,b)*step(.12,v);
   vec3 bc=c*(.8+hs(vec2(floor(u*3.4+.5*mod(r,2.)),r))*.35);return mix(c*.55+.06,bc,mo);}
 if(m<6.5){float r=floor(w.y*8.),t=fract(w.y*8.);float tl=hs(vec2(floor(u*3.+r*.5),r));return c*(.72+.36*tl)*(.78+.22*smoothstep(0.,.35,t));}
 if(m<7.5){float pl=fract(u*5.5);return c*(.82+.25*hs(vec2(floor(u*5.5),0.)))*(.7+.3*smoothstep(0.,.07,pl))*(.88+fbm(vec2(u*3.,w.y*16.))*.2);}
 if(m<8.5)return c*(.7+fbm(w.xz*.7)*.55);
 if(m>11.5&&m<12.5)return c*(.9+vn(w.xy*40.+w.z*40.)*.15);
 if(m>13.5&&m<14.5)return c*(.8+vn((w.xz+w.y)*3.)*.4);
 if(m>14.5)return c*(.75+vn(vec2(u*20.,w.y*3.))*.4);
 return c;}
float shd(){if(uSh<.5)return 1.;vec3 p=vL.xyz/vL.w*.5+.5;
 if(p.x<0.||p.y<0.||p.x>1.||p.y>1.||p.z>1.)return 1.;
 vec2 t=1./vec2(textureSize(uSM,0));float s=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture(uSM,vec3(p.xy+vec2(i,j)*t*1.3,p.z-.0009));
 float f=s/9.;vec2 e=abs(p.xy-.5)*2.;return mix(f,1.,smoothstep(.8,1.,max(e.x,e.y)));}
void main(){vec3 n=normalize(vN);float sh=shd();
 float dist=length(vW-uCam);vec3 V=(uCam-vW)/dist;
 vec3 base=mix(detail(vC,vM,vW,n),vC,smoothstep(30.,80.,dist));
 // contact darkening near the ground on upright surfaces
 float ao=mix(1.,mix(.5,1.,smoothstep(.0,1.3,vW.y)),1.-abs(n.y));
 vec3 l=mix(uGnd,uSky,n.y*.5+.5)*ao;
 float sd=dot(n,uSun);l+=uSunC*max(sd,0.)*sh;
 vec3 lamp=vec3(0.);
 for(int i=0;i<12;i++){vec3 L=uLamp[i].xyz-vW;float d2=dot(L,L);lamp+=uLamp[i].w*max(dot(n,L*inversesqrt(d2))*.75+.25,0.)*58./(d2+10.);}
 l+=vec3(1.,.66,.36)*lamp;
 vec3 H=vW-uHP;float hd=length(H)+.001;vec3 hn=H/hd;
 l+=vec3(1.,.95,.84)*uHL*smoothstep(.84,.97,dot(hn,uHD))*max(-dot(n,hn)*.8+.2,0.)*70./(hd*hd+3.);
 vec3 c=base*l;
 // shiny things: car paint, glass, chrome
 if(vM>8.5&&vM<11.5){float k=vM<9.5?.35:vM<10.5?.9:.7,pw=vM<9.5?60.:vM<10.5?120.:30.;
  vec3 r=reflect(-uSun,n);float sp=pow(max(dot(r,V),0.),pw)*sh;
  float fr=pow(1.-max(dot(n,V),0.),3.)*k;vec3 env=mix(uHor,uSky*1.4,clamp(reflect(-V,n).y,0.,1.));
  c=mix(c,env,fr*(1.-uNight*.6))+uSunC*sp*k*1.6+lamp*.15*k;}
 if(vE>1.)c+=vec3(1.,.72,.38)*(vE-1.)*uNight*1.7;
 else c+=vC*vE*mix(.12,2.4,uNight)*uEmi;
 float f=1.-exp(-dist*dist*uFogD*uFogD);
 c=mix(c,uFog,clamp(f,0.,1.));
 c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
 c=mix(vec3(dot(c,vec3(.299,.587,.114))),c,1.12);
 o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}`;
  const SVS = `#version 300 es
layout(location=0)in vec3 aP;uniform mat4 uL,uM;void main(){gl_Position=uL*uM*vec4(aP,1.);}`;
  const SFS = `#version 300 es
precision mediump float;void main(){}`;
  const KVS = `#version 300 es
const vec2 p[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3));out vec2 vP;
void main(){vP=p[gl_VertexID];gl_Position=vec4(vP,.99999,1.);}`;
  const KFS = `#version 300 es
precision highp float;in vec2 vP;uniform mat4 uInv;uniform vec3 uCam,uSun,uSunC,uHor,uZen,uFog;uniform float uNight;out vec4 o;
float h(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,45.164)))*43758.5453);}
void main(){vec4 a=uInv*vec4(vP,1.,1.);vec3 d=normalize(a.xyz/a.w-uCam);
 float y=max(d.y,0.);vec3 c=mix(uHor,uZen,pow(y,.45));
 float s=max(dot(d,uSun),0.);c+=uSunC*(pow(s,900.)*14.+pow(s,10.)*.25)*(1.-uNight*.9);
 float m=max(dot(d,-uSun),0.);c+=vec3(.75,.8,.95)*(pow(m,1800.)*6.+pow(m,30.)*.04)*uNight;
 vec3 q=floor(d*260.);float st=h(q);c+=vec3(step(.9975,st)*uNight*smoothstep(.05,.3,d.y)*(.5+.5*h(q+1.)));
 c=mix(c,uFog,1.-smoothstep(-.02,.22,d.y));
 c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}`;
  const BVS = `#version 300 es
layout(location=0)in vec3 aP;uniform mat4 uVP,uM;out float vY;void main(){vY=aP.y;gl_Position=uVP*uM*vec4(aP,1.);}`;
  const BFS = `#version 300 es
precision mediump float;in float vY;uniform vec3 uCol;uniform float uT;out vec4 o;
void main(){float f=pow(max(1.-vY/30.,0.),1.6)*(.65+.35*sin(uT*5.-vY*.5));o=vec4(uCol*f,1.);}`;

  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function program(vs, fs, names, store) {
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    for (const n of names) store[n] = gl.getUniformLocation(p, n); return p;
  }
  function init(canvas) {
    cv = canvas;
    gl = cv.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
    if (!gl) return false;
    prog = program(VS, FS, ['uVP', 'uM', 'uL', 'uMul', 'uSun', 'uSunC', 'uSky', 'uGnd', 'uFog', 'uCam', 'uHP', 'uHD', 'uFogD', 'uNight', 'uSh', 'uHL', 'uEmi', 'uWet', 'uLamp', 'uSM', 'uHor'], U);
    sprog = program(SVS, SFS, ['uL', 'uM'], SU);
    skyProg = program(KVS, KFS, ['uInv', 'uCam', 'uSun', 'uSunC', 'uHor', 'uZen', 'uFog', 'uNight'], KU);
    beamProg = program(BVS, BFS, ['uVP', 'uM', 'uCol', 'uT'], BU);
    smTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, smTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    smFB = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, smFB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, smTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    skyVao = gl.createVertexArray();
    ok = true; return true;
  }
  function mesh(arr) {
    const data = arr instanceof Float32Array ? arr : arr.data();
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const S = 44;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, S, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, S, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, S, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, S, 36);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, S, 40);
    gl.bindVertexArray(null);
    return { vao, n: data.length / 11 };
  }
  const ID = G.M4.I(), ONE = [1, 1, 1];
  let quality = 2; // 0 low, 1 medium, 2 high
  function setQuality(q) { quality = q; }
  /* light-space matrix centred on the player, snapped to texels so shadows do not shimmer */
  function lightMatrix(env, center) {
    const L = env.sun, ext = 46;
    const up = Math.abs(L[1]) > .98 ? [0, 0, 1] : [0, 1, 0];
    const V0 = G.M4.look([L[0] * 100, L[1] * 100, L[2] * 100], [0, 0, 0], up);
    const ax = [V0[0], V0[4], V0[8]], ay = [V0[1], V0[5], V0[9]];
    const tex = ext * 2 / SM;
    const px = center[0] * ax[0] + center[1] * ax[1] + center[2] * ax[2], py = center[0] * ay[0] + center[1] * ay[1] + center[2] * ay[2];
    const dx = px - Math.round(px / tex) * tex, dy = py - Math.round(py / tex) * tex;
    const c = [center[0] - dx * ax[0] - dy * ay[0], center[1] - dx * ax[1] - dy * ay[1], center[2] - dx * ax[2] - dy * ay[2]];
    const V = G.M4.look([c[0] + L[0] * 100, c[1] + L[1] * 100, c[2] + L[2] * 100], c, up);
    return G.M4.mul(G.M4.ortho(-ext, ext, -ext, ext, 20, 220), V);
  }
  function draw(list, isShadow) {
    for (const it of list) {
      const m = it.m || ID;
      gl.bindVertexArray(it.mesh.vao);
      if (isShadow) gl.uniformMatrix4fv(SU.uM, false, m);
      else { gl.uniformMatrix4fv(U.uM, false, m); gl.uniform3fv(U.uMul, it.mul || ONE); gl.uniform1f(U.uEmi, it.emi == null ? 1 : it.emi); }
      gl.drawArrays(gl.TRIANGLES, 0, it.mesh.n);
    }
  }
  function frame(env, cam, items, shadowItems, beams, t) {
    if (!ok) return;
    const dpr = Math.min(window.devicePixelRatio || 1, quality === 2 ? 2 : quality === 1 ? 1.5 : 1);
    const w = Math.floor(cv.clientWidth * dpr), h = Math.floor(cv.clientHeight * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const shadowsOn = quality > 0 && env.sun[1] > 0.04;
    let LM = ID;
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    if (shadowsOn) {
      LM = lightMatrix(env, cam.focus);
      gl.bindFramebuffer(gl.FRAMEBUFFER, smFB); gl.viewport(0, 0, SM, SM);
      gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(sprog); gl.uniformMatrix4fv(SU.uL, false, LM);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
      draw(shadowItems, true);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const P = G.M4.persp(cam.fov, w / h, 0.15, 340);
    const V = G.M4.look(cam.eye, cam.at, [0, 1, 0]);
    const VP = G.M4.mul(P, V);
    cam.VP = VP; cam.w = w / dpr; cam.h = h / dpr;
    // sky
    gl.depthMask(false); gl.useProgram(skyProg); gl.bindVertexArray(skyVao);
    gl.uniformMatrix4fv(KU.uInv, false, G.M4.inv(VP)); gl.uniform3fv(KU.uCam, cam.eye); gl.uniform3fv(KU.uSun, env.sunVis);
    gl.uniform3fv(KU.uSunC, env.sunC); gl.uniform3fv(KU.uHor, env.hor); gl.uniform3fv(KU.uZen, env.zen); gl.uniform3fv(KU.uFog, env.fog); gl.uniform1f(KU.uNight, env.night);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);
    // world
    gl.useProgram(prog);
    gl.uniformMatrix4fv(U.uVP, false, VP); gl.uniformMatrix4fv(U.uL, false, LM);
    gl.uniform3fv(U.uSun, env.sun); gl.uniform3fv(U.uSunC, env.sunC); gl.uniform3fv(U.uSky, env.sky); gl.uniform3fv(U.uGnd, env.gnd);
    gl.uniform3fv(U.uFog, env.fog); gl.uniform3fv(U.uCam, cam.eye); gl.uniform1f(U.uFogD, env.fogD); gl.uniform1f(U.uNight, env.night);
    gl.uniform1f(U.uSh, shadowsOn ? 1 : 0); gl.uniform3fv(U.uHP, env.hp); gl.uniform3fv(U.uHD, env.hd); gl.uniform1f(U.uHL, env.hl);
    gl.uniform4fv(U.uLamp, env.lamps); gl.uniform1f(U.uWet, 0); gl.uniform3fv(U.uHor, env.hor);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, smTex); gl.uniform1i(U.uSM, 0);
    draw(items, false);
    // light beams over targets
    if (beams.length) {
      gl.useProgram(beamProg); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      gl.uniformMatrix4fv(BU.uVP, false, VP); gl.uniform1f(BU.uT, t);
      for (const b of beams) { gl.uniformMatrix4fv(BU.uM, false, b.m); gl.uniform3fv(BU.uCol, b.col); gl.bindVertexArray(b.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, b.mesh.n); }
      gl.disable(gl.BLEND); gl.depthMask(true);
    }
    gl.bindVertexArray(null);
  }
  /* world point to screen pixels (CSS), or null when behind the camera */
  function project(cam, p) {
    if (!cam.VP) return null;
    const r = G.M4.xf(cam.VP, p); if (r[3] <= 0.1) return null;
    return [(r[0] * .5 + .5) * cam.w, (1 - (r[1] * .5 + .5)) * cam.h];
  }
  return { init, mesh, frame, project, setQuality, get gl() { return gl; } };
})();
