/* gl: WebGL2 renderer.
   - indexed meshes, and instanced meshes for repeated props (trees, windows, poles)
   - sun shadows, sky with clouds, 16 coloured point lights (lamps, police lights, muzzle flashes), scooter headlight
   - procedural surface detail with bump lighting
   - HDR scene with MSAA, bloom, filmic tone, colour grade, vignette and grain (Medium and High) */
G.R = (function () {
  let gl, cv, ok = false, quality = 2, post = false, hdr = false, samples = 0, wantTargets = true;
  const PR = {};
  let smTex, smFB, emptyVao;
  const SM = 2048, ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), ONE = [1, 1, 1];
  const TG = { w: 0, h: 0, ms: null, scene: null, bloom: [] };

  const NOISE = `
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.5+vn(p*2.13)*.3+vn(p*4.41)*.2;}`;
  const VSW = `
layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec3 aC;layout(location=3)in float aE;layout(location=4)in float aM;
#ifdef INST
layout(location=5)in vec4 iP;layout(location=6)in vec4 iC;
#endif
uniform mat4 uVP,uM,uL;uniform vec3 uMul;
out vec3 vW,vN,vC;out float vE,vM;out vec4 vL;
void main(){
#ifdef INST
 float c=cos(iP.w),s=sin(iP.w),k=iC.w;mat4 M=mat4(c*k,0.,-s*k,0.,0.,k,0.,0.,s*k,0.,c*k,0.,iP.x,iP.y,iP.z,1.);vec3 mul=iC.rgb;
#else
 mat4 M=uM;vec3 mul=uMul;
#endif
 vec4 w=M*vec4(aP,1.);vW=w.xyz;vN=mat3(M)*aN;vC=aC*mul;vE=aE;vM=aM;vL=uL*w;gl_Position=uVP*w;}`;
  const FSW = `
precision highp float;precision highp sampler2DShadow;
in vec3 vW,vN,vC;in float vE,vM;in vec4 vL;
uniform vec3 uSun,uSunC,uSky,uGnd,uFog,uCam,uHP,uHD,uHor;uniform vec4 uContact[10];uniform float uStorm,uWet,uFogD,uNight,uSh,uHL,uEmi,uPost;
uniform vec4 uLamp[16];uniform vec3 uLampC[16];uniform sampler2DShadow uSM;
out vec4 o;` + NOISE + `
vec3 detail(vec3 c,float m,vec3 w,vec3 n){
 float u=abs(n.x)>.5?w.z:w.x;
 if(m>16.5)return c;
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
 if(m>14.5&&m<15.5)return c*(.75+vn(vec2(u*20.,w.y*3.))*.4);
 if(m>15.5){float r=fract(u*7.);return c*(.8+.25*smoothstep(.0,.5,abs(r-.5)*2.))*(.9+vn(vec2(u,w.y)*2.)*.15);}
 return c;}
/* small surface heights in metres, used to tilt the normal */
float bumpH(float m,vec3 w,vec3 n){
 float u=abs(n.x)>.5?w.z:w.x;
 if(m>16.5 || m<.5)return 0.;
 if(m<1.5)return (vn(w.xz*7.)*.6+hs(floor(w.xz*40.))*.4)*.004;
 if(m<2.5)return vn(w.xz*5.)*.012;
 if(m<3.5)return vn(w.xz*5.+w.y*3.)*.003;
 if(m<4.5)return smoothstep(0.,.25,fract(w.y*4.3))*.012;
 if(m<5.5){float r=floor(w.y*7.5),b=fract(u*3.4+.5*mod(r,2.)),v=fract(w.y*7.5);return step(.07,b)*step(.12,v)*.01;}
 if(m<6.5)return smoothstep(0.,.4,fract(w.y*8.))*.015;
 if(m<7.5)return smoothstep(0.,.07,fract(u*5.5))*.008;
 if(m<8.5)return vn(w.xz*4.)*.02;
 if(m>14.5&&m<15.5)return vn(vec2(u*20.,w.y*3.))*.02;
 if(m>15.5)return abs(fract(u*7.)-.5)*.02;
 return 0.;}
float shd(){if(uSh<.5)return 1.;vec3 p=vL.xyz/vL.w*.5+.5;
 if(p.x<0.||p.y<0.||p.x>1.||p.y>1.||p.z>1.)return 1.;
 vec2 t=1./vec2(textureSize(uSM,0));float s=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture(uSM,vec3(p.xy+vec2(i,j)*t*1.3,p.z-.0009));
 float f=s/9.;vec2 e=abs(p.xy-.5)*2.;return mix(f,1.,smoothstep(.8,1.,max(e.x,e.y)));}
void main(){vec3 n=normalize(vN);
 if(vM>16.5){
   float lateral=abs(n.x)>.5?vW.z:vW.x;
   vec2 mesh=abs(fract(vec2(lateral+vW.y,lateral-vW.y)*5.)-.5);
   if(min(mesh.x,mesh.y)>.058)discard;
 }
 float dist=length(vW-uCam);vec3 V=(uCam-vW)/dist;
 float h=bumpH(vM,vW,n);vec3 dpx=dFdx(vW),dpy=dFdy(vW);float hx=dFdx(h),hy=dFdy(h);
 vec3 r1=cross(dpy,n),r2=cross(n,dpx);float det=dot(dpx,r1);
 if(abs(det)>1e-10){vec3 bn=normalize(abs(det)*n-sign(det)*(hx*r1+hy*r2));n=normalize(mix(n,bn,1.-smoothstep(10.,35.,dist)));}
 float sh=mix(shd(),1.,uStorm*.62);
 vec3 base=mix(detail(vC,vM,vW,n),vC,smoothstep(30.,80.,dist));
 float ao=mix(1.,mix(.5,1.,smoothstep(.0,1.3,vW.y)),1.-abs(n.y));
 vec3 l=mix(uGnd,uSky,n.y*.5+.5)*ao;
 l+=uSunC*max(dot(n,uSun),0.)*sh;
 // Patchy wet pavement. Reflect the active local lights in the road plane.
 float wet=0.;
 if(uWet>0. && vM>.5 && vM<1.5 && n.y>.88){
   wet=uWet*(.22+.78*smoothstep(.34,.66,fbm(vW.xz*vec2(.48,.23))));
 }
 vec3 lamp=vec3(0.), shine=vec3(0.);
 vec3 mirror=reflect(-V,normalize(mix(vec3(0.,1.,0.),n,.32)));
 for(int i=0;i<16;i++){vec3 L=uLamp[i].xyz-vW;float d2=dot(L,L)+.001;
 if(wet>0. && uLamp[i].w>0.){
   vec3 diff=L*inversesqrt(d2)-mirror;
   float a=dot(diff.xz,diff.xz)*155.+diff.y*diff.y*11.;
   shine+=uLampC[i]*uLamp[i].w*35./((d2+5.)*(1.+a*a));
 }
 lamp+=uLampC[i]*(uLamp[i].w*max(dot(n,L*inversesqrt(d2))*.75+.25,0.)*58./(d2+10.));}
 l+=lamp;
 vec3 H=vW-uHP;float hd=length(H)+.001;vec3 hn=H/hd;
 l+=vec3(1.,.95,.84)*uHL*smoothstep(.84,.97,dot(hn,uHD))*max(-dot(n,hn)*.8+.2,0.)*70./(hd*hd+3.);
 vec3 c=base*l;
 if(vW.y<.25 && n.y>.85 && dist<32.){
   float occlusion=0.;
   for(int j=0;j<10;j++){
     vec2 d=(vW.xz-uContact[j].xy)*uContact[j].zw;
     occlusion=max(occlusion,1.-smoothstep(.08,1.,dot(d,d)));
   }
   c*=1.-occlusion*.54*(1.-smoothstep(22.,32.,dist));
 }
 if(wet>0.){
   float fres=pow(1.-clamp(V.y,0.,1.),3.);
   float spec=pow(max(dot(mirror,uSun),0.),85.)*sh;
   c=c*(1.-.32*wet)+wet*(shine*1.8+uSunC*spec*.65+mix(uHor,uSky,mirror.y)*fres*.26);
 }
 // Backlighting on foliage, fabric and skin.
 if(vM>11.5 && vM<14.5){
   float rim=pow(1.-abs(dot(n,V)),3.);
   c+=rim*(uSky*.22+uSunC*sh*.37*max(dot(-V,uSun),0.));
 }
 if(vM>8.5&&vM<11.5){float k=vM<9.5?.35:vM<10.5?.9:.7,pw=vM<9.5?60.:vM<10.5?120.:30.;
  vec3 r=reflect(-uSun,n);float sp=pow(max(dot(r,V),0.),pw)*sh;
  float fr=pow(1.-max(dot(n,V),0.),3.)*k;vec3 env=mix(uHor,uSky*1.4,clamp(reflect(-V,n).y,0.,1.));
  vec3 rv=reflect(-V,n);
  float strip=floor(atan(rv.z,rv.x)*17.);
  float skyline=.08+hs(vec2(strip,4.))*.29;
  env*=.24+.76*smoothstep(skyline-.035,skyline+.025,rv.y);
  if(vM>9.5 && vM<10.5) fr=max(fr,.36);
  c=mix(c,env,fr*(1.-uNight*.6))+uSunC*sp*k*1.6+lamp*.15*k;}
 if(vE>1.)c+=vec3(1.,.72,.38)*(vE-1.)*uNight*1.7;
 else c+=vC*vE*mix(.12,2.4,uNight)*uEmi;
 float f=1.-exp(-dist*dist*uFogD*uFogD);
 vec3 fogc=uFog+uSunC*.05*pow(max(dot(-V,uSun),0.),8.);
 c=mix(c,fogc,clamp(f,0.,1.));
 if(uPost>.5){o=vec4(c,1.);return;}
 c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
 c=mix(vec3(dot(c,vec3(.299,.587,.114))),c,1.12);
 o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}`;
  const VSS = `
layout(location=0)in vec3 aP;layout(location=4)in float aM;
#ifdef INST
layout(location=5)in vec4 iP;layout(location=6)in vec4 iC;
#endif
uniform mat4 uL,uM;
void main(){
#ifdef INST
 float c=cos(iP.w),s=sin(iP.w),k=iC.w;mat4 M=mat4(c*k,0.,-s*k,0.,0.,k,0.,0.,s*k,0.,c*k,0.,iP.x,iP.y,iP.z,1.);
#else
 mat4 M=uM;
#endif
 gl_Position=aM>16.5?vec4(2.,2.,2.,1.):uL*M*vec4(aP,1.);}`;
  const FSS = `precision mediump float;void main(){}`;
  const VSQ = `const vec2 p[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3));out vec2 vU;out vec2 vP;
void main(){vP=p[gl_VertexID];vU=vP*.5+.5;gl_Position=vec4(vP,.99999,1.);}`;
  const FSK = `
precision highp float;in vec2 vU;in vec2 vP;uniform mat4 uInv;uniform vec3 uCam,uSun,uSunC,uHor,uZen,uFog;uniform float uNight,uT,uPost;out vec4 o;` + NOISE + `
float h3(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,45.164)))*43758.5453);}
void main(){vec4 a=uInv*vec4(vP,1.,1.);vec3 d=normalize(a.xyz/a.w-uCam);
 float y=max(d.y,0.);vec3 c=mix(uHor,uZen,pow(y,.45));
 float s=max(dot(d,uSun),0.);c+=uSunC*(pow(s,900.)*14.+pow(s,10.)*.25)*(1.-uNight*.9);
 float m=max(dot(d,-uSun),0.);c+=vec3(.75,.8,.95)*(pow(m,1800.)*6.+pow(m,30.)*.04)*uNight;
 vec3 q=floor(d*260.);float st=h3(q);c+=vec3(step(.9975,st)*uNight*smoothstep(.05,.3,d.y)*(.5+.5*h3(q+1.)));
 if(d.y>0.){vec2 p=d.xz/(d.y+.12)*1.3+vec2(uT*.004,uT*.0016);
  float cl=fbm(p)*.6+fbm(p*2.7+3.)*.4;cl=smoothstep(.48,.82,cl)*smoothstep(.0,.22,d.y);
  vec3 cc=mix((uZen+uHor)*.65,vec3(1.05),.55)*(1.-uNight*.85)+uSunC*.22*pow(s,3.)*(1.-uNight);
  cc=mix(cc,vec3(.06,.07,.1),uNight*.8);
  float shade=fbm(p*3.3+vec2(.16,.2));
  cc*=.74+.47*shade;
  cc+=uSunC*(1.-uNight)*pow(s,5.)*smoothstep(.04,.26,cl)*(1.-cl)*.55;
  c=mix(c,cc,cl*.92);}
 c=mix(c,uFog,1.-smoothstep(-.035,.22,d.y));
 // Two layers of distant high-rises beyond the playable grid.
 if(d.y>0. && d.y<.25){
   for(int i=0;i<2;i++){
     float layer=float(i), a=atan(d.z,d.x)*(31.+layer*14.)+layer*15.;
     float r=hs(vec2(floor(a),layer));
     float ht=.04+(.16-layer*.07)*r*r;
     float edge=abs(fract(a)-.5);
     ht+=.016*step(edge,.27)+.027*step(edge,.018)*step(.83,r);
     if(d.y<ht && edge<.478){
       vec3 b=mix(uFog,uZen,.44)*(.64-.2*layer+.1*r);
       vec2 tile=vec2(a*7.,d.y*205.);
       float light=step(.78,hs(floor(tile)))*step(.4,fract(tile.x))*step(.5,fract(tile.y));
       b+=vec3(.72,.42,.21)*light*uNight*.32;
       c=mix(c,b,smoothstep(.01,.07,d.y)*.86);
     }
   }
 }
 c+=uSunC*pow(s,35.)*.19*(1.-uNight);
 if(uPost>.5){o=vec4(c,1.);return;}
 c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}`;
  const VSF = `
layout(location=0)in vec3 aP;layout(location=2)in vec3 aC;uniform mat4 uVP,uM;out vec3 vC;out float vY;
void main(){vC=aC;vY=aP.y;gl_Position=uVP*uM*vec4(aP,1.);}`;
  const FSF = `
precision mediump float;in vec3 vC;in float vY;uniform vec3 uCol;uniform float uA,uBeam,uT,uPost;out vec4 o;
void main(){float f=uA;if(uBeam>.5)f*=pow(max(1.-vY/30.,0.),1.6)*(.65+.35*sin(uT*5.-vY*.5));vec3 c=vC*uCol*f;if(uPost<.5)c=c/(1.+c);o=vec4(c,1.);}`;
  const FSB = `
precision highp float;uniform sampler2D uTex;uniform vec2 uTexel;uniform float uThr;in vec2 vU;out vec4 o;
void main(){vec3 c=(texture(uTex,vU+uTexel*vec2(-1,-1)).rgb+texture(uTex,vU+uTexel*vec2(1,-1)).rgb+texture(uTex,vU+uTexel*vec2(-1,1)).rgb+texture(uTex,vU+uTexel*vec2(1,1)).rgb)*.25;
 if(uThr>0.){float b=max(c.r,max(c.g,c.b));c*=max(b-uThr,0.)/max(b,1e-4);}o=vec4(min(c,vec3(60.)),1.);}`;
  const FSU = `
precision highp float;uniform sampler2D uTex;uniform vec2 uTexel;in vec2 vU;out vec4 o;
void main(){vec2 t=uTexel;vec3 c=texture(uTex,vU).rgb*4.;
 c+=(texture(uTex,vU+vec2(t.x,0)).rgb+texture(uTex,vU-vec2(t.x,0)).rgb+texture(uTex,vU+vec2(0,t.y)).rgb+texture(uTex,vU-vec2(0,t.y)).rgb)*2.;
 c+=texture(uTex,vU+t).rgb+texture(uTex,vU-t).rgb+texture(uTex,vU+vec2(t.x,-t.y)).rgb+texture(uTex,vU+vec2(-t.x,t.y)).rgb;o=vec4(c/16.,1.);}`;
  const FSC = `
precision highp float;uniform sampler2D uScene,uBloom;uniform float uBloomK,uExp,uT,uVig;in vec2 vU;out vec4 o;
void main(){vec3 c=texture(uScene,vU).rgb+texture(uBloom,vU).rgb*uBloomK;c*=uExp;
 c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
 float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,1.18); c=smoothstep(vec3(-.065),vec3(1.12),c)*.42+c*.58;
 c=mix(c*vec3(.95,1.,1.05),c*vec3(1.05,1.,.94),smoothstep(.15,.85,l));
 vec2 q=vU-.5;c*=1.-dot(q,q)*uVig;
 c=pow(clamp(c,0.,1.),vec3(1./2.2));
 c+=(fract(sin(dot(vU*1000.+uT,vec2(12.9898,78.233)))*43758.5453)-.5)*.012;
 o=vec4(c,1.);}`;

  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.slice(0, 200)); return s; }
  function program(vs, fs, defs = '') {
    const head = '#version 300 es\n' + defs;
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, head + vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, head + fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[nm] = gl.getUniformLocation(p, nm); }
    return { p, u };
  }
  function init(canvas) {
    cv = canvas;
    gl = cv.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
    if (!gl) return false;
    PR.world = program(VSW, FSW); PR.inst = program(VSW, FSW, '#define INST\n');
    PR.shadow = program(VSS, FSS); PR.shadowI = program(VSS, FSS, '#define INST\n');
    PR.sky = program(VSQ, FSK); PR.fx = program(VSF, FSF);
    hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    if (hdr) { PR.bright = program(VSQ, FSB); PR.up = program(VSQ, FSU); PR.comp = program(VSQ, FSC); }
    gl.getExtension('OES_texture_float_linear');
    smTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, smTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    smFB = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, smFB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, smTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    emptyVao = gl.createVertexArray();
    ok = true; return true;
  }
  function attribs(vb) {
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); const S = 44;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, S, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, S, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, S, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, S, 36);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, S, 40);
  }
  function mesh(src) {
    const d = src instanceof G.MB ? src.data() : src;
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, d.v, gl.STATIC_DRAW);
    attribs(vb);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.i, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, vb, ib, n: d.i.length, verts: d.v.length / 11 };
  }
  /* many copies of one mesh: inst holds 8 floats each (x, y, z, turn, r, g, b, scale) */
  function instanced(m, inst) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    attribs(m.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, inst, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(5, 1);
    gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(6, 1);
    gl.bindVertexArray(null);
    return { vao, n: m.n, count: inst.length / 8, inst: true };
  }
  let scale = 1, frames = 0, span = 0;
  function adjust(dt) {
    span += dt;
    if (++frames < 36) return;
    const avg = span / frames;
    if (avg > .042) scale = Math.max(.65, scale - .15);
    else if (avg < .021) scale = Math.min(1, scale + .05);
    frames = span = 0;
  }
  function setQuality(q) { scale = 1; frames = span = 0; quality = q; wantTargets = true; }
  /* ---------- post-processing targets ---------- */
  function tex(w, h) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function target(w, h, depth) {
    const t = tex(w, h), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    let rb = null; if (depth) { rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); }
    const good = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return good ? { fb, tex: t, w, h, rb } : null;
  }
  function freeTargets() {
    const del = t => { if (!t) return; gl.deleteFramebuffer(t.fb); if (t.tex) gl.deleteTexture(t.tex); if (t.rb) gl.deleteRenderbuffer(t.rb); if (t.cb) gl.deleteRenderbuffer(t.cb); };
    del(TG.ms); del(TG.scene); TG.bloom.forEach(del); TG.ms = TG.scene = null; TG.bloom = [];
  }
  function makeTargets(w, h) {
    freeTargets(); TG.w = w; TG.h = h; post = false; samples = 0;
    if (!hdr || quality === 0) return;
    TG.scene = target(w, h, true); if (!TG.scene) return;
    const want = quality === 2 ? 4 : 2, maxS = gl.getParameter(gl.MAX_SAMPLES);
    if (maxS > 1) {
      const fb = gl.createFramebuffer(), cb = gl.createRenderbuffer(), rb = gl.createRenderbuffer(), s = Math.min(want, maxS);
      gl.bindRenderbuffer(gl.RENDERBUFFER, cb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.RGBA16F, w, h);
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.DEPTH_COMPONENT24, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, cb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) { TG.ms = { fb, cb, rb }; samples = s; }
      else { gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(cb); gl.deleteRenderbuffer(rb); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.getError();
    }
    let bw = w, bh = h;
    for (let i = 0; i < 5; i++) { bw = Math.max(1, bw >> 1); bh = Math.max(1, bh >> 1); const t = target(bw, bh, false); if (!t) { freeTargets(); return; } TG.bloom.push(t); }
    post = true;
  }
  function quad(t, w, h) { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, w, h); gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  function bloomPass(env) {
    const B = TG.bloom, use = (P, src, texel) => { gl.useProgram(P.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform1i(P.u.uTex, 0); gl.uniform2fv(P.u.uTexel, texel); };
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    use(PR.bright, TG.scene.tex, [1 / TG.w, 1 / TG.h]); gl.uniform1f(PR.bright.u.uThr, env.bloomThr || 1.1); quad(B[0], B[0].w, B[0].h);
    for (let i = 1; i < B.length; i++) { use(PR.bright, B[i - 1].tex, [1 / B[i - 1].w, 1 / B[i - 1].h]); gl.uniform1f(PR.bright.u.uThr, 0); quad(B[i], B[i].w, B[i].h); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = B.length - 1; i > 0; i--) { use(PR.up, B[i].tex, [1 / B[i].w, 1 / B[i].h]); quad(B[i - 1], B[i - 1].w, B[i - 1].h); }
    gl.disable(gl.BLEND);
  }
  /* light-space matrix centred on the player, snapped to texels so shadows do not shimmer */
  function lightMatrix(env, center) {
    const L = env.sun, ext = 50;
    const up = Math.abs(L[1]) > .98 ? [0, 0, 1] : [0, 1, 0];
    const V0 = G.M4.look([L[0] * 100, L[1] * 100, L[2] * 100], [0, 0, 0], up);
    const ax = [V0[0], V0[4], V0[8]], ay = [V0[1], V0[5], V0[9]], texl = ext * 2 / SM;
    const px = center[0] * ax[0] + center[1] * ax[1] + center[2] * ax[2], py = center[0] * ay[0] + center[1] * ay[1] + center[2] * ay[2];
    const dx = px - Math.round(px / texl) * texl, dy = py - Math.round(py / texl) * texl;
    const c = [center[0] - dx * ax[0] - dy * ay[0], center[1] - dx * ax[1] - dy * ay[1], center[2] - dx * ax[2] - dy * ay[2]];
    const V = G.M4.look([c[0] + L[0] * 100, c[1] + L[1] * 100, c[2] + L[2] * 100], c, up);
    return G.M4.mul(G.M4.ortho(-ext, ext, -ext, ext, 20, 240), V);
  }
  function drawList(list, P, shadow) {
    for (const it of list) {
      const m = it.mesh; gl.bindVertexArray(m.vao);
      if (m.inst) { gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, m.count); continue; }
      gl.uniformMatrix4fv(P.u.uM, false, it.m || ID);
      if (!shadow) { gl.uniform3fv(P.u.uMul, it.mul || ONE); gl.uniform1f(P.u.uEmi, it.emi == null ? 1 : it.emi); }
      gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
    }
  }
  const contacts=new Float32Array(40);
  function contactShadows(){
    const p=G.player.S;
    contacts.fill(0);
    for(let i=0;i<10;i++)contacts.set([1e5,1e5,1,1],i*4);
    contacts.set([p.x,p.z,1.49+p.air,1.18+p.air]);
    const nearby=[];
    for(const c of G.traffic.cars){
      const d=(p.x-c.x)**2+(p.z-c.z)**2;
      if(d<1156)nearby.push({c,d});
    }
    nearby.sort((a,b)=>a.d-b.d);
    for(let i=0;i<Math.min(9,nearby.length);i++){
      const c=nearby[i].c,s=Math.abs(Math.sin(c.h));
      contacts.set([c.x,c.z,1/(1.33+s*1.28),1/(2.61-s*1.28)],4*i+4);
    }
  }
  function worldUniforms(P, env, cam, VP, LM, shadowsOn) {
    const u = P.u; gl.useProgram(P.p);
    gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uL, false, LM);
    gl.uniform3fv(u.uSun, env.sun); gl.uniform3fv(u.uSunC, env.sunC); gl.uniform3fv(u.uSky, env.sky); gl.uniform3fv(u.uGnd, env.gnd);
    gl.uniform3fv(u.uFog, env.fog); gl.uniform3fv(u.uCam, cam.eye); gl.uniform1f(u.uFogD, env.fogD); gl.uniform1f(u.uNight, env.night);
    gl.uniform4fv(u.uContact,contacts); gl.uniform1f(u.uStorm,env.rain); gl.uniform1f(u.uWet, quality ? .22+.52*env.night+.55*env.rain : 0); gl.uniform1f(u.uSh, shadowsOn ? 1 : 0); gl.uniform3fv(u.uHP, env.hp); gl.uniform3fv(u.uHD, env.hd); gl.uniform1f(u.uHL, env.hl);
    gl.uniform4fv(u.uLamp, env.lamps); gl.uniform3fv(u.uLampC, env.lampC); gl.uniform3fv(u.uHor, env.hor); gl.uniform1f(u.uPost, post ? 1 : 0);
    gl.uniform1f(u.uEmi, 1); gl.uniform3fv(u.uMul, ONE);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, smTex); gl.uniform1i(u.uSM, 0);
  }
  const plain = [], inst = [];
  function frame(env, cam, items, shadowItems, fx, t) {
    if (!ok) return;
    const dpr = scale * Math.min(Math.sqrt(2400000 / Math.max(1,cv.clientWidth * cv.clientHeight)),window.devicePixelRatio || 1, quality === 2 ? 2 : quality === 1 ? 1.5 : 1);
    const w = Math.max(1, Math.floor(cv.clientWidth * dpr)), h = Math.max(1, Math.floor(cv.clientHeight * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; wantTargets = true; }
    if (wantTargets) { wantTargets = false; makeTargets(w, h); }
    const shadowsOn = quality > 0 && env.sun[1] > 0.04;
    let LM = ID;
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    if (shadowsOn) {
      LM = lightMatrix(env, cam.focus);
      gl.bindFramebuffer(gl.FRAMEBUFFER, smFB); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
      plain.length = 0; inst.length = 0; for (const it of shadowItems) (it.mesh.inst ? inst : plain).push(it);
      gl.useProgram(PR.shadow.p); gl.uniformMatrix4fv(PR.shadow.u.uL, false, LM); drawList(plain, PR.shadow, true);
      if (inst.length) { gl.useProgram(PR.shadowI.p); gl.uniformMatrix4fv(PR.shadowI.u.uL, false, LM); drawList(inst, PR.shadowI, true); }
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    const sceneT = post ? (TG.ms ? TG.ms : TG.scene) : null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneT ? sceneT.fb : null); gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const P = G.M4.persp(cam.fov, w / h, 0.15, 360), V = G.M4.look(cam.eye, cam.at, [0, 1, 0]), VP = G.M4.mul(P, V);
    cam.VP = VP; cam.w = w / dpr; cam.h = h / dpr;
    // sky
    gl.depthMask(false); const K = PR.sky; gl.useProgram(K.p); gl.bindVertexArray(emptyVao);
    gl.uniformMatrix4fv(K.u.uInv, false, G.M4.inv(VP)); gl.uniform3fv(K.u.uCam, cam.eye); gl.uniform3fv(K.u.uSun, env.sunVis);
    gl.uniform3fv(K.u.uSunC, env.sunC); gl.uniform3fv(K.u.uHor, env.hor); gl.uniform3fv(K.u.uZen, env.zen); gl.uniform3fv(K.u.uFog, env.fog);
    gl.uniform1f(K.u.uNight, env.night); gl.uniform1f(K.u.uT, t); gl.uniform1f(K.u.uPost, post ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);
    // world
    plain.length = 0; inst.length = 0; for (const it of items) (it.mesh.inst ? inst : plain).push(it);
    contactShadows();
    worldUniforms(PR.world, env, cam, VP, LM, shadowsOn); drawList(plain, PR.world, false);
    if (inst.length) { worldUniforms(PR.inst, env, cam, VP, LM, shadowsOn); drawList(inst, PR.inst, false); }
    // additive effects: beams, tracers, flashes, glows
    if (fx.length) {
      const F = PR.fx; gl.useProgram(F.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      gl.uniformMatrix4fv(F.u.uVP, false, VP); gl.uniform1f(F.u.uT, t); gl.uniform1f(F.u.uPost, post ? 1 : 0);
      for (const b of fx) { gl.uniformMatrix4fv(F.u.uM, false, b.m); gl.uniform3fv(F.u.uCol, b.col); gl.uniform1f(F.u.uA, b.a == null ? 1 : b.a); gl.uniform1f(F.u.uBeam, b.beam ? 1 : 0);
        gl.bindVertexArray(b.mesh.vao); gl.drawElements(gl.TRIANGLES, b.mesh.n, gl.UNSIGNED_INT, 0); }
      gl.disable(gl.BLEND); gl.depthMask(true);
    }
    if (post) {
      if (TG.ms) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, TG.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, TG.scene.fb); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); }
      bloomPass(env);
      const C = PR.comp; gl.useProgram(C.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, TG.scene.tex); gl.uniform1i(C.u.uScene, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, TG.bloom[0].tex); gl.uniform1i(C.u.uBloom, 1);
      gl.uniform1f(C.u.uBloomK, env.bloom || .09); gl.uniform1f(C.u.uExp, env.exposure || 1); gl.uniform1f(C.u.uT, t % 100); gl.uniform1f(C.u.uVig, .55);
      quad(null, w, h); gl.activeTexture(gl.TEXTURE0); gl.enable(gl.DEPTH_TEST);
    }
    gl.bindVertexArray(null);
  }
  /* world point to screen pixels (CSS), or null when behind the camera */
  function project(cam, p) {
    if (!cam.VP) return null;
    const r = G.M4.xf(cam.VP, p); if (r[3] <= 0.1) return null;
    return [(r[0] * .5 + .5) * cam.w, (1 - (r[1] * .5 + .5)) * cam.h];
  }
  return { init, mesh, instanced, frame, project, adjust, setQuality, get gl() { return gl; }, get post() { return post; }, get samples() { return samples; } };
})();
