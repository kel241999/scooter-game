/* gl: the renderer (WebGL2).
   - real surface materials with bumps and roughness, painted on the graphics card at start-up (tex.js)
   - two sets of sun shadows: sharp ones near you, a cached set for the rest of the neighborhood
   - every street lamp and shop sign lights the ground around it (a baked light map), plus 8 moving lights
   - wet streets with true mirror reflections, rain that hits the ground, windows with rooms behind them
   - people and cars drawn in batches (body.js, models.js), light and smoke sprites (fx.js)
   - HDR with anti-aliasing, corner shading (SSAO), bloom, speed blur, colour grade */
G.R = (function () {
  let gl, cv, ok = false, quality = 2, post = false, hdr = false, samples = 0, wantTargets = true, aniso = 0;
  const PR = {}, T = {}, SM = 2048, LMS = 1024;
  const TG = { w: 0, h: 0, ms: null, scene: null, bloom: [], ao: null, ao2: null, refl: null };
  const ID = G.M4.I(), ONE = [1, 1, 1];

  /* ---------- shaders ---------- */
  const VS = `
layout(location=0)in vec3 aP;layout(location=1)in vec4 aN;
#ifdef SKIN
layout(location=2)in vec4 aB;layout(location=3)in vec4 aK;layout(location=5)in float aRow;uniform highp sampler2D uBones;
#else
layout(location=2)in vec4 aC;
#endif
#if defined(INST)||defined(CAR)
layout(location=5)in vec4 iP;layout(location=6)in vec4 iC;
#endif
#ifdef CAR
layout(location=7)in vec4 iX;uniform vec4 uWheel;
#endif
uniform mat4 uVP,uM;uniform vec4 uMul;uniform vec4 uP0;
out vec3 vW,vN,vR;out vec4 vC;flat out int vMat;flat out vec4 vF;
void main(){
 vMat=int(aN.w*127.+.5);vF=vec4(0.);
#ifdef SKIN
 int row=int(aRow+.5),b0=int(aB.x+.5)*3,b1=int(aB.y+.5)*3,rg=vMat;float w=aB.z/255.;
 vec4 r0=mix(texelFetch(uBones,ivec2(b1,row),0),texelFetch(uBones,ivec2(b0,row),0),w),r1=mix(texelFetch(uBones,ivec2(b1+1,row),0),texelFetch(uBones,ivec2(b0+1,row),0),w),r2=mix(texelFetch(uBones,ivec2(b1+2,row),0),texelFetch(uBones,ivec2(b0+2,row),0),w);
 vec4 p=vec4(aP,1.);vW=vec3(dot(r0,p),dot(r1,p),dot(r2,p));vN=vec3(dot(r0.xyz,aN.xyz),dot(r1.xyz,aN.xyz),dot(r2.xyz,aN.xyz));vR=aP;
 vec3 k=aK.rgb*aK.rgb;vec4 c=rg<8?texelFetch(uBones,ivec2(48+rg,row),0):vec4(k,0.);
 float em=0.;int m=12;
 if(rg==0)m=13;else if(rg==3||rg==4)m=31;else if(rg==5)m=32;else if(rg==8){c.rgb=vec3(.80,.78,.74);m=33;}else if(rg==9){c.rgb=vec3(.010,.008,.008);m=33;}
 else if(rg==10){c=texelFetch(uBones,ivec2(48,row),0);c.rgb=c.rgb*vec3(.78,.44,.42)+vec3(.02,.0,.0);m=13;}else if(rg==12){em=1.;m=27;}else if(rg==13)m=11;else if(rg==14)m=9;
 if(rg<8&&c.a>.5)m=int(c.a+.5);
 vC=vec4(c.rgb,em);vMat=m;
#else
 vec4 col=aC;vec3 pos=aP,nor=aN.xyz;vR=aP;
#ifdef CAR
 float cy=cos(iP.w),sy=sin(iP.w);
 if(vMat==30){vec3 wc=vec3(sign(aP.x)*uWheel.x,uWheel.y,sign(aP.z)*uWheel.z);vec3 q=pos-wc;float a=iX.z,ca=cos(a),sa=sin(a);q.yz=vec2(ca*q.y-sa*q.z,sa*q.y+ca*q.z);nor.yz=vec2(ca*nor.y-sa*nor.z,sa*nor.y+ca*nor.z);
  if(aP.z>0.){float s=iX.w,cs=cos(s),sn=sin(s);q.xz=vec2(cs*q.x+sn*q.z,-sn*q.x+cs*q.z);nor.xz=vec2(cs*nor.x+sn*nor.z,-sn*nor.x+cs*nor.z);}pos=wc+q;}
 else pos.y+=-pos.z*iX.x+pos.x*iX.y;
 vW=vec3(cy*pos.x+sy*pos.z+iP.x,pos.y+iP.y,-sy*pos.x+cy*pos.z+iP.z);vN=vec3(cy*nor.x+sy*nor.z,nor.y,-sy*nor.x+cy*nor.z);
 if(vMat==29)col.rgb*=iC.rgb;vF=vec4(iC.w,iC.rgb);
#elif defined(INST)
 float cy=cos(iP.w),sy=sin(iP.w),k=iC.w;pos*=k;
 if(vMat==28||vMat==14){float a=uP0.w*1.5+iP.x*.7+iP.z*.5+pos.x;pos.xz+=vec2(sin(a),cos(a*.83))*.035*pos.y*(.35+uP0.z);}
 vW=vec3(cy*pos.x+sy*pos.z+iP.x,pos.y+iP.y,-sy*pos.x+cy*pos.z+iP.z);vN=vec3(cy*nor.x+sy*nor.z,nor.y,-sy*nor.x+cy*nor.z);
 vF=vec4(fract(sin(dot(iP.xyz,vec3(12.98,37.7,78.23)))*4375.85),iC.rgb);if(vMat!=28&&vMat!=26&&vMat!=25)col.rgb*=iC.rgb;
#elif defined(OBJ)
 vec4 q=uM*vec4(pos,1.);vW=q.xyz;vN=mat3(uM)*nor;if(vMat!=25&&vMat!=26)col.rgb*=uMul.rgb;col.a*=uMul.a;vF.x=.37;
#else
 vW=pos;vN=nor;
#endif
 vC=col;
#endif
 gl_Position=uVP*vec4(vW,1.);}`;
  const FS = () => `
precision highp float;precision highp int;precision highp sampler2DShadow;precision mediump sampler2DArray;
in vec3 vW,vN,vR;in vec4 vC;flat in int vMat;flat in vec4 vF;layout(location=0)out vec4 o;
uniform sampler2DArray uAlb,uNrm;uniform sampler2D uLM,uAtlas;
uniform vec3 uCam,uSun,uSunC,uSky,uGnd,uHor,uZen,uFog,uHP,uHD,uHC;uniform vec4 uP0,uP1,uLMx;uniform vec4 uCar[4];
#ifndef REFL
uniform sampler2DShadow uS0,uS1;uniform sampler2D uRefl;uniform mat4 uL0,uL1;uniform vec4 uLamp[8];uniform vec3 uLampC[8];uniform vec4 uContact[8];uniform vec4 uRes;
#endif
/* uP0 = night, wet, rain, time   uP1 = fog, shadows, headlight, post   uRes = 1/w, 1/h, mirror on, storm */
const float TS[32]=float[32](1.,${tileList()});
const float NS[32]=float[32](0.,${bumpList()});
float h11(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 h13(float p){vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
vec3 dec(vec4 t){vec3 c=t.rgb/max(t.a,.02);return c*c*(c*.305+.695);}
vec3 skyEnv(vec3 d){float y=max(d.y,0.);vec3 c=mix(uHor,uZen,sqrt(y));float s=max(dot(d,uSun),0.);c+=uSunC*(pow(s,18.)*.16+pow(s,220.)*1.6)*(1.-uP0.x*.7)*(1.-uP0.z);
 float b=.05+.20*h11(vec2(floor(atan(d.z,d.x)*9.),4.));vec3 g=mix(uFog*.42,uGnd*.8,.35);return mix(mix(g*.55,c*.30+uFog*.18,smoothstep(-.25,.03,d.y)),c,smoothstep(b-.03,b+.03,d.y));}
/* a room behind the glass: walls, floor, furniture, someone at the counter. uv in metres along the pane */
vec3 room(vec2 uv,vec3 d,vec3 N,float type,float seed,out float lit){
 vec3 Tn=vec3(N.z,0.,-N.x);vec3 r=vec3(dot(d,Tn),d.y,max(-dot(d,N),.03));bool shop=type>.5&&type<1.5;
 vec3 R=shop?vec3(4.8,3.1,6.):type>1.5?vec3(3.6,2.9,4.6):vec3(3.4,2.65,3.7);vec2 cell=floor(uv/R.xy);vec3 h=h13(dot(cell,vec2(17.3,91.7))+seed*713.+type*31.);
 vec3 p=vec3(uv-cell*R.xy,0.);if(!shop)p.y=min(p.y+.92,R.y-.02);
 float on=shop?1.:type>1.5?step(.35,h.x):step(.46,h.x);lit=on;
 vec3 t3=(step(0.,r)*R-p)/(r+(step(0.,r)*2.-1.)*1e-4);float t=min(t3.x,min(t3.y,t3.z));vec3 q=p+r*t;vec3 wall=shop?mix(vec3(.72,.66,.55),vec3(.62,.70,.72),h.y):mix(vec3(.62,.50,.36),vec3(.50,.56,.60),h.y)*(.7+.5*h.z);
 vec3 c;float br=1.;
 if(t==t3.y){if(r.y>0.){c=wall*1.05;vec2 g=abs(fract(q.xz*vec2(.42,.42))-.5);br=1.+(shop?3.4:type>1.5?2.6:0.)*step(g.x,.17)*step(g.y,.30);}else{c=shop?vec3(.34)*(.8+.4*mod(floor(q.x*2.)+floor(q.z*2.),2.)):vec3(.24,.15,.09);br=.8;}}
 else if(t==t3.z){c=wall;if(shop){vec2 s=q.xy*vec2(6.5,2.6);float row=floor(s.y);vec3 pr=h13(floor(s.x)+row*57.+h.x*99.);if(row>0.&&row<7.&&fract(s.y)<.74&&fract(s.x)<.86)c=mix(pr*pr,vec3(.9,.5,.2),.25)*.95;else c*=.42;}
  else{vec2 f=abs(q.xy-vec2(R.x*(.3+.4*h.z),1.65))-vec2(.34,.26);if(max(f.x,f.y)<0.)c=mix(h13(h.x*50.+floor(q.x*9.)),vec3(.8,.7,.5),.4);else if(max(f.x,f.y)<.04)c=vec3(.08,.05,.03);if(type>1.5){vec2 g=fract(q.xy*vec2(1.1,.9));c*=.75+.25*step(.06,g.x)*step(.06,g.y);}}br=.82;}
 else{c=wall*.82;if(shop&&q.y<2.3&&fract(q.z*.8)<.8){float row=floor(q.y*2.6);c=h13(floor(q.z*7.)+row*31.+h.z*77.);c*=c*.8;}br=.9;}
 float zf=shop?3.1:2.1;vec3 f=p+r*(zf/r.z);if(zf/r.z<t){float x=f.x-R.x*(.25+.5*h.z);
  if(shop){if(f.y<1.02){c=vec3(.23,.15,.10)*(f.y>.94?2.4:1.);br=.8;}else{float hd=length(vec2(x,(f.y-1.66)*.86))-.115,bd=max(abs(x)-.235+max(f.y-1.38,0.)*1.1,f.y-1.52);if(min(hd,bd)<0.){c=hd<0.?vec3(.20,.12,.08):h13(h.x*31.)*.45;br=.85;}}}
  else{float w=abs(x);if(f.y<.78+.12*step(.62,w)&&w<.95){c=h13(h.y*41.)*.36+.04;br=.7;}else if(h.y>.55){float hd=length(vec2(x+.2,(f.y-1.28)*.9))-.115,bd=max(abs(x+.2)-.21,f.y-1.12);if(min(hd,bd)<0.){c=vec3(.10,.07,.06);br=.6;}}}}
 float fall=exp(-t*.10);vec3 lc=shop?vec3(1.,.90,.74):type>1.5?vec3(.86,.95,1.):mix(vec3(1.,.64,.32),vec3(1.,.82,.60),h.z);
 if(type<.5&&h.y>.80){lc=vec3(.36,.55,1.)*(.7+.5*sin(uP0.w*9.+h.x*40.)*sin(uP0.w*3.7+h.z*9.));}
 vec3 inside=c*br*fall*lc*on*(shop?1.15:.95)*mix(.62,1.,uP0.x)+c*uSky*.17*(1.-uP0.x)*fall;
 if(type<.5){float cu=h.x>.72?1.:step(abs(p.x/R.x-.5),.5)*step(.30+.16*h.y,abs(uv.x/1.3-.5)*1.);cu=clamp(cu,0.,1.);vec3 cc=mix(vec3(.62,.55,.44),h13(h.z*77.),.35);float fo=.8+.2*sin(uv.x*46.);inside=mix(inside,cc*fo*(uSky*.35*(1.-uP0.x)+lc*on*.34*mix(.2,1.,uP0.x)),cu);}
 return inside;}
#ifndef REFL
float tap(sampler2DShadow s,vec2 p,float z){return texture(s,vec3(p,z));}
float shadow(vec3 w,vec3 n){
 if(uP1.y<.5)return 1.;
 vec3 a=(uL0*vec4(w+n*.045,1.)).xyz*.5+.5;vec2 e=abs(a.xy-.5)*2.;float k=max(e.x,e.y),f=1.;
 if(k>.80){vec3 b=(uL1*vec4(w+n*.22,1.)).xyz*.5+.5;if(max(abs(b.x-.5),abs(b.y-.5))<.497&&b.z<1.){float t=1.1/${SM}.;f=(tap(uS1,b.xy+vec2(-t,-.4*t),b.z)+tap(uS1,b.xy+vec2(.4*t,-t),b.z)+tap(uS1,b.xy+vec2(t,.4*t),b.z)+tap(uS1,b.xy+vec2(-.4*t,t),b.z))*.25;}}
 if(k<1.){float t=1.35/${SM}.,s=0.;s=tap(uS0,a.xy,a.z)*2.;s+=tap(uS0,a.xy+vec2(t,0.),a.z)+tap(uS0,a.xy-vec2(t,0.),a.z)+tap(uS0,a.xy+vec2(0.,t),a.z)+tap(uS0,a.xy-vec2(0.,t),a.z);t*=1.4;s+=tap(uS0,a.xy+vec2(t,t),a.z)+tap(uS0,a.xy-vec2(t,t),a.z)+tap(uS0,a.xy+vec2(-t,t),a.z)+tap(uS0,a.xy+vec2(t,-t),a.z);s*=.1;f=mix(s,f,smoothstep(.80,.98,k));}
 return f;}
#endif
void main(){
 int m=vMat;vec3 n=normalize(vN),g=n,base=vC.rgb,emis=vec3(0.);float em=vC.a,rough=.86,spec=.04,ao=1.,refl=0.,cover=1.;
 vec3 toC=uCam-vW;float dist=length(toC);vec3 V=toC/dist;
#ifdef REFL
 if(vW.y<.10)discard;
#endif
 if(m==17){ // chain link: fades to a thin veil far away
  vec3 a=abs(n);float u=a.x>.5?vW.z:vW.x;vec2 q=vec2(u+vW.y,u-vW.y)*7.;vec2 w=fwidth(q),f=abs(fract(q)-.5);float d=min(f.x,f.y),ww=max(w.x,w.y);
  float cov=mix(smoothstep(.075+ww*.6,.075-ww*.6,d),.20,smoothstep(.25,.8,ww));if(cov<(ww>.45?h11(floor(gl_FragCoord.xy))*.6+.05:.45))discard;rough=.45;spec=.3;base*=.9;}
 else if(m==25){vec4 t=texture(uAtlas,vC.xy);if(t.a<.42||dot(g,V)<0.)discard;base=dec(t)*vC.z;if(em>0.){emis=base*em*mix(.18,1.9,uP0.x);rough=.5;}
#ifndef REFL
  else if(n.y>.9)rough=.85;
#endif
 }
 else if(m==28){vec4 t=texture(uAtlas,vC.xy);float w=clamp(fwidth(vC.x)*180.,0.,1.);if(t.a<mix(.46,.26,w))discard;base=dec(t)*vF.yzw*1.25;ao=vC.z;rough=.75;spec=.03;
#ifdef REFL
  ao*=.8;
#endif
 }
 else if(m==26){ // window
  vec3 d=-V;float zz=floor(vC.z*50.+.5)*.02,ty=floor(zz+.001),lit;float sd=floor((zz-ty)*50.+.5)*.02+floor(vF.x*64.)*.137;
#ifdef REFL
  vec3 h=h13(floor(vC.x/3.4)*17.3+sd*713.+ty*31.);emis=vec3(1.,.76,.48)*(ty>.5?1.:step(.46,h.x))*mix(.15,.62,uP0.x);base=vec3(.02);
#else
  emis=room(vC.xy,d,g,ty,sd,lit);base=vec3(0.);
#endif
  rough=.06;spec=.05;refl=1.;}
 else if(m==27){float k=em*mix(.55,3.6,uP0.x);
#ifdef CAR
  int fg0=int(vF.x+.5);if(em>3.5)k=mix(.25,1.7,uP0.x);else if(em>2.5)k=(fg0&8)>0?mix(5.,9.,uP0.x):.03;else if(em>1.5)k=(fg0&4)>0?mix(5.,9.,uP0.x):.03;
#endif
  emis=base*k;base*=.6;rough=.4;}
 else if(m==29){ // car body: glass, lamps, seams and trim are drawn from the position on the car
  vec3 p=vR;float ax=abs(p.x);int fl=int(vF.x+.5);float zc=uCar[0].x,zr=uCar[0].y,zb=uCar[0].z,ze=uCar[0].w,yb=uCar[1].x,yt=uCar[1].y,d1=uCar[1].z,d2=uCar[1].w,zf=uCar[2].x,zk=uCar[2].y,hy=uCar[2].z,ty=uCar[2].w,wz=uCar[3].x,wr=uCar[3].y,W=uCar[3].z,kind=uCar[3].w;
  rough=.22;spec=.06;refl=.55;float px=fwidth(p.z)+fwidth(p.y)+.0012;vec3 an=abs(g);
  float up=(p.y-yb)/(yt-yb);bool cab=p.y>yb+.015&&kind<2.5;bool glass=false;
  if(cab){float fz=mix(zc,zr,clamp(up,0.,1.)),bz=mix(ze,zb,clamp(up,0.,1.));
   if(p.z<fz-.07&&p.z>bz+.07&&up<.84&&ax>W*.28&&abs(p.z-d1)>.045&&(d2<-50.||abs(p.z-d2)>.045)&&an.x>.35)glass=true;
   if((p.z>=fz-.10||p.z<=bz+.10)&&up>.04&&up<.90&&ax<W*mix(.44,.335,clamp(up,0.,1.))&&an.x<.72)glass=true;
   if(!glass&&up<.86)base*=.9;}
  if(kind>2.5&&p.z>uCar[0].x&&p.y>yb&&p.y<yt&&((an.z>.35&&ax<W*.42)||(an.x>.5&&p.z<uCar[0].y)))glass=true;
  if(glass){base=vec3(.012,.016,.02);refl=1.;rough=.05;spec=.08;}
  else{float sm=1.;if(p.y<yb&&an.x>.5&&p.y>uCar[2].z-.42){sm=min(sm,smoothstep(.004,.004+px,abs(p.z-d1)));if(d2>-50.)sm=min(sm,smoothstep(.004,.004+px,abs(p.z-d2)));sm=min(sm,smoothstep(.004,.004+px,abs(p.z-uCar[0].x+.18)));}
   if(g.y>.6&&p.z>zc)sm=min(sm,smoothstep(.004,.004+px,abs(ax-W*.40)));base*=mix(.18,1.,sm);
   if(an.x>.6&&abs(p.y-yb+.12)<.014&&(abs(p.z-d1-.16)<.085||(d2>-50.&&abs(p.z-d2-.16)<.085))){base=vec3(.55);spec=.5;}
   if(p.y<uCar[2].z-.36||(p.z>zf-.16&&p.y<hy-.12&&p.y>hy-.34&&ax<W*.36)){base=vec3(.016);refl=.12;rough=.6;}
   if(p.z>zf-.10&&abs(p.y-hy)<.035&&ax<W*.27){base=vec3(.03)+.12*step(.5,fract(p.y*42.));refl=.3;}
   if(kind>.5&&kind<1.5&&an.x>.4&&p.z<d1+.62&&p.z>(d2>-50.?d2:-1.2)-.35&&p.y<yb+.6&&p.y>.3)base=vec3(.72);
   if(kind>1.5&&kind<2.5&&an.x>.5&&abs(p.y-yb+.17)<.05){float ck=mod(floor(p.z*10.)+floor(p.y*20.),2.);base=mix(vec3(.02),vec3(.8),ck);}
   float hl=length(max(abs(vec2(ax-W*.355,p.y-hy))-vec2(W*.075,.040),0.))-.028;if(p.z>zf-.42&&hl<0.&&g.z>.12){base=vec3(.55,.58,.62);refl=.8;rough=.08;emis=vec3(1.,.95,.84)*((fl&2)>0?5.5:.12)*smoothstep(.0,-.02,hl);}
   float tl=length(max(abs(vec2(ax-W*.375,p.y-ty))-vec2(W*.06,.040),0.))-.026;if(p.z<zk+.30&&tl<0.&&g.z<-.1){base=vec3(.22,.010,.008);refl=.5;emis=vec3(1.,.045,.02)*((fl&1)>0?4.6:(fl&2)>0?1.25:.04);}
  }
  float w1=length(vec2(p.z-wz,p.y-wr)),w2=length(vec2(p.z+wz,p.y-wr)),wa=min(w1,w2);if(wa<wr+.075&&ax>W*.30&&p.y<yb){base=vec3(.006);refl=0.;rough=1.;spec=0.;emis=vec3(0.);}
  float dirt=smoothstep(.62,.22,p.y)*.35;base=mix(base,vec3(.10,.09,.075),dirt*(glass?0.:1.));refl*=1.-dirt;}
 else if(m==30){rough=.7;}
 else if(m==9){rough=.24;spec=.05;refl=.42;}
 else if(m==10){base=min(base,vec3(.03));rough=.05;spec=.06;refl=1.;}
 else if(m==11){rough=.25;spec=.55;refl=1.;base*=.55;}
 else if(m==31){rough=.55;spec=.05;}
 else if(m==32){rough=.62;spec=.05;float s=h11(floor(vR.xz*420.)+floor(vR.y*60.));base*=.72+.6*s;}
 else if(m==33){rough=.12;spec=.06;refl=.35;}
 else if(m>0&&m<25){
#if defined(SKIN)||defined(CAR)||defined(OBJ)
  vec3 P=vR,a=abs(normalize(cross(dFdx(vR),dFdy(vR))));vec3 Tn=vec3(1.,0.,0.),Bn=vec3(0.,1.,0.);vec2 uv;if(a.y>.65)uv=P.xz;else if(a.x>a.z)uv=P.zy;else uv=P.xy;
  float s=TS[m];vec4 t=texture(uAlb,vec3(uv*s,float(m)));
#ifndef REFL
  vec4 b=texture(uNrm,vec3(uv*s,float(m)));vec3 ta=normalize(cross(vec3(.01,1.,.02),n)),tb=cross(n,ta);vec2 q=(b.xy*2.-1.)*NS[m]*(1.-smoothstep(8.,26.,dist));n=normalize(n+ta*q.x+tb*q.y);rough=b.z;ao*=b.w;
#endif
  base*=t.rgb*2.;if(m==13){spec=.035;base*=1.08;}
#else
  vec3 P=vW,a=abs(g),Tn,Bn;vec2 uv;
  if(m==6){Tn=normalize(cross(vec3(0.,1.,0.),g)+vec3(1e-5,0.,0.));Bn=cross(g,Tn);uv=vec2(dot(P,Tn),dot(P,Bn));}
  else if(a.y>.65){Tn=vec3(1.,0.,0.);Bn=vec3(0.,0.,1.);uv=P.xz;}else if(a.x>a.z){Tn=vec3(0.,0.,1.);Bn=vec3(0.,1.,0.);uv=P.zy;}else{Tn=vec3(1.,0.,0.);Bn=vec3(0.,1.,0.);uv=P.xy;}
  float s=TS[m];vec4 t=texture(uAlb,vec3(uv*s,float(m)));vec4 mv=texture(uAlb,vec3(P.xz*.017+P.y*.011,0.));
  base*=t.rgb*2.*(.80+.40*mv.r);
#ifndef REFL
  vec4 b=texture(uNrm,vec3(uv*s,float(m)));vec2 q=(b.xy*2.-1.)*NS[m];n=normalize(n+Tn*q.x+Bn*q.y);rough=b.z;ao*=b.w;
#endif
  if(m==2){float dr=smoothstep(.46,.72,mv.g);base=mix(base,base*vec3(1.55,1.22,.62),dr*.75)*(.85+.3*mv.b);}
  if(a.y<.5&&m!=2){float st=texture(uAlb,vec3(vec2(uv.x*.11,uv.y*.013),0.)).g;base*=1.-.34*smoothstep(.50,.74,st)*smoothstep(12.,2.,P.y);}
#endif
 }
 if(m!=25&&m!=26&&m!=27&&m!=29&&em>0.)emis+=base*em*mix(.10,2.4,uP0.x);
#if !defined(SKIN)&&!defined(CAR)
 if(abs(g.y)<.5&&m!=28)ao*=mix(.50,1.,smoothstep(-.05,1.1,vW.y));
#endif
 float nv=max(dot(n,V),.001);
 /* light */
 vec3 amb=mix(uGnd,uSky,n.y*.5+.5)+uHor*.16*(1.-abs(n.y));vec3 L=amb*ao;float ndl=max(dot(n,uSun),0.);
#ifdef REFL
 float sh=.75;
#else
 float sh=mix(shadow(vW,g),1.,uRes.w*.62);if(m==28)ndl=ndl*.65+.30;
#endif
 L+=uSunC*ndl*sh+uSunC*uSun.y*.055*(1.-n.y)*(.4+.6*sh);
 float N=uP0.x;vec3 lm=vec3(0.);
 if(N>.01){vec2 u=(vW.xz+g.xz*1.3-uLMx.xy)*uLMx.zw;lm=texture(uLM,u).rgb*N*(1.-smoothstep(4.2,8.5,vW.y))*mix(.55,1.,smoothstep(-.3,.9,g.y));L+=lm*(.72+.28*ao);}
#ifndef REFL
 vec3 sp=vec3(0.);
 for(int i=0;i<8;i++){float w=uLamp[i].w;if(w<=0.)continue;vec3 l=uLamp[i].xyz-vW;float d2=dot(l,l)+.02;l*=inversesqrt(d2);vec3 lc=uLampC[i]*(w*52./(d2+7.));L+=lc*max(dot(n,l)*.72+.28,0.);vec3 hh=normalize(l+V);sp+=lc*pow(max(dot(n,hh),0.),mix(90.,8.,rough))*(1.-rough)*.6;}
 if(uP1.z>0.){vec3 H=vW-uHP;float hd=length(H)+.001;vec3 hn=H/hd;float c=dot(hn,uHD);float cone=smoothstep(.80,.975,c)*(.55+.45*smoothstep(.965,.995,c));L+=uHC*uP1.z*cone*max(-dot(n,hn)*.78+.22,0.)*78./(hd*hd+4.);}
#endif
 vec3 c=base*L;
#ifndef REFL
 vec3 Hn=normalize(V+uSun);float pw=exp2(10.5*(1.-rough)+1.);float hl=pow(max(dot(n,Hn),0.),pw)*(pw+8.)*.0398*max(ndl,.0);
 float fr=pow(1.-nv,5.);c+=uSunC*hl*sh*(spec+(1.-spec)*pow(1.-max(dot(V,Hn),0.),5.));c+=sp*(spec*4.);
 if(refl>0.){vec3 r=reflect(-V,n);vec3 ev=skyEnv(r);ev+=lm*.35*smoothstep(-.1,.6,r.y);float F=clamp(spec+(1.-spec)*fr*(1.-rough*.5),0.,1.);if(m==10||m==26||(m==29&&base.r<.02))F=max(F,.10);if(m==11)F=.62+.38*fr;c=mix(c,ev,F*refl);}
 if(m==12||m==13||m==32||m==14){float rim=pow(1.-nv,3.);c+=base*rim*(uSky*.55+uSunC*sh*.5*max(dot(-V,uSun),0.));}
 if(m==28||m==14)c+=base*uSunC*sh*pow(max(dot(-V,uSun),0.),3.)*.55;
 /* dark soft patches under cars and the player */
 if(vW.y<.45&&g.y>.8&&dist<36.){float oc=0.;for(int j=0;j<8;j++){vec2 d=(vW.xz-uContact[j].xy)*uContact[j].zw;oc=max(oc,1.-smoothstep(.10,1.,dot(d,d)));}c*=1.-oc*.58*(1.-smoothstep(24.,36.,dist));}
 /* wet ground */
 float wet=uP0.y;
 if(wet>.01&&g.y>.88&&vW.y<.4&&(m==1||m==3||m==24||(m==25&&em<=0.)||m==8||m==0)){
  vec4 q=texture(uAlb,vec3(vW.xz*.043,0.));float pud=smoothstep(.50,.63,q.r*.62+q.g*.38+(wet-.5)*.16);pud*=m==1?1.:.55;float dmp=clamp(wet*(.42+.75*pud),0.,1.);
  vec3 wn=normalize(mix(n,vec3(0.,1.,0.),.55+.45*pud));
  if(uP0.z>.05){vec2 rp=vW.xz*5.5;vec2 id=floor(rp);vec2 hh=vec2(h11(id),h11(id+7.7));float ph=fract(uP0.w*(1.1+hh.x*.6)+hh.y);vec2 f=fract(rp)-.25-hh*.5;float rd=length(f);float rg=sin((rd-ph*.45)*44.)*smoothstep(.09,.0,abs(rd-ph*.45))*(1.-ph);wn.xz+=f/max(rd,.02)*rg*.16*uP0.z*(1.-smoothstep(9.,20.,dist));}
  wn=normalize(wn);float nvw=max(dot(wn,V),0.);float F=.035+.965*pow(1.-nvw,4.6);vec3 rr=reflect(-V,wn);rr.y=abs(rr.y);vec3 mir;
  if(uRes.z>.5){vec2 su=gl_FragCoord.xy*uRes.xy+wn.xz*vec2(.11,.16)*(.35+1.2*(1.-pud));float lod=mix(3.6,.6,pud);float st=mix(.055,.008,pud);
   mir=textureLod(uRefl,su,lod).rgb*.4+textureLod(uRefl,su+vec2(0.,st*.7),lod).rgb*.25+textureLod(uRefl,su-vec2(0.,st*.7),lod).rgb*.25+textureLod(uRefl,su+vec2(0.,st*1.8),lod+.7).rgb*.10;}
  else mir=skyEnv(rr)*.8;
  float k=clamp(F*mix(.75,1.35,pud)+.055*N,0.,.92)*dmp;c*=1.-.46*dmp;c=mix(c,mir,k);c+=uSunC*pow(max(dot(rr,uSun),0.),240.)*sh*dmp*1.6;}
#else
 if(refl>0.){float F=.10+.5*pow(1.-nv,4.);c=mix(c,mix(uHor,uZen,.4),F*refl);}
#endif
 c+=emis;
 float fg=1.-exp(-pow(dist*uP1.x,1.6));vec3 fc=mix(uFog,uHor,smoothstep(0.,.3,-V.y))+uSunC*.055*pow(max(dot(-V,uSun),0.),8.);c=mix(c,fc,clamp(fg,0.,1.));
#ifndef REFL
 if(uP1.w<.5){c*=c;c=sqrt(c);c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);return;}
#endif
 o=vec4(min(c,vec3(90.)),dist);}`;
  const VSH = `
layout(location=0)in vec3 aP;layout(location=1)in vec4 aN;
#ifdef SKIN
layout(location=2)in vec4 aB;layout(location=5)in float aRow;uniform highp sampler2D uBones;
#else
layout(location=2)in vec4 aC;
#endif
#if defined(INST)||defined(CAR)
layout(location=5)in vec4 iP;layout(location=6)in vec4 iC;
#endif
uniform mat4 uVP,uM;out vec3 vU;
void main(){vec3 p=aP;int m=int(aN.w*127.+.5);vU=vec3(0.,0.,m==28||m==25?1.:0.);
#ifdef SKIN
 int row=int(aRow+.5),b0=int(aB.x+.5)*3;vec4 q=vec4(p,1.);p=vec3(dot(texelFetch(uBones,ivec2(b0,row),0),q),dot(texelFetch(uBones,ivec2(b0+1,row),0),q),dot(texelFetch(uBones,ivec2(b0+2,row),0),q));vU.z=0.;m=0;
#else
 vU.xy=aC.xy;
#if defined(INST)||defined(CAR)
 float c=cos(iP.w),s=sin(iP.w);
#ifdef INST
 p*=iC.w;
#endif
 p=vec3(c*p.x+s*p.z+iP.x,p.y+iP.y,-s*p.x+c*p.z+iP.z);
#elif defined(OBJ)
 p=(uM*vec4(p,1.)).xyz;
#endif
#endif
 gl_Position=m==17?vec4(2.,2.,2.,1.):uVP*vec4(p,1.);}`;
  const FSH = `precision mediump float;in vec3 vU;uniform sampler2D uAtlas;void main(){if(vU.z>.5&&texture(uAtlas,vU.xy).a<.4)discard;}`;
  const VSQ = `const vec2 p[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3));out vec2 vU;out vec2 vP;
void main(){vP=p[gl_VertexID];vU=vP*.5+.5;gl_Position=vec4(vP,.99999,1.);}`;
  const FSK = `
precision highp float;precision mediump sampler2DArray;in vec2 vU;in vec2 vP;uniform mat4 uInv;uniform vec3 uCam,uSunV,uSunC,uHor,uZen,uFog;uniform vec4 uP0,uP1;uniform float uCloud;uniform sampler2DArray uAlb;out vec4 o;
float h11(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
void main(){vec4 a=uInv*vec4(vP,1.,1.);vec3 d=normalize(a.xyz/a.w-uCam);float N=uP0.x;
 float y=max(d.y,0.);vec3 c=mix(uHor,uZen,pow(y,.42));vec3 S=uSunV;float s=max(dot(d,S),0.);
 c+=uSunC*(pow(s,6.)*.10+pow(s,40.)*.16)*(1.-N*.9);float disc=smoothstep(.99930,.99955,s);c+=uSunC*disc*22.*(1.-N)*(1.-uCloud);
 vec3 M=normalize(vec3(-S.x,abs(S.y)*.7+.3,-S.z));float m=max(dot(d,M),0.);float md=smoothstep(.99972,.99984,m);vec2 mc=(d-M).xy*90.;c+=vec3(.86,.90,1.)*(md*(2.2+1.3*sin(mc.x*3.)*sin(mc.y*4.+1.))+pow(m,90.)*.06+pow(m,900.)*.22)*N*(1.-uCloud*.8);
 if(N>.55&&d.y>.02){vec3 q=d*150.;vec3 id=floor(q);float st=h3(id);if(st>.988){vec3 f=fract(q)-.5;float b=smoothstep(.20,.02,length(f));c+=vec3(.9,.93,1.)*b*(.35+1.3*fract(st*917.))*smoothstep(.55,1.,N)*smoothstep(.02,.3,d.y)*(1.-uCloud)*(.75+.25*sin(uP0.w*2.+st*900.));}}
 if(d.y>0.){vec2 p=d.xz/(d.y+.10);vec2 w=vec2(uP0.w*.0011,uP0.w*.0005);vec2 q1=p*.115+w;
  float n1=texture(uAlb,vec3(q1,0.)).r,n2=texture(uAlb,vec3(q1*2.7+.3+w,0.)).g,n3=texture(uAlb,vec3(q1*7.1-w*2.,0.)).b;
  float den=n1*.62+n2*.27+n3*.11;float lo=mix(.52,.30,uCloud),cl=smoothstep(lo,lo+.22,den)*smoothstep(.015,.20,d.y);
  vec2 sd=normalize(S.xz+1e-4)*.012;float n4=texture(uAlb,vec3(q1+sd,0.)).r*.62+texture(uAlb,vec3((q1+sd)*2.7+.3+w,0.)).g*.27;float lit=clamp(.55+(den-.11*n3-n4)*7.,0.,1.);
  vec3 dk=mix(uZen*.55+uHor*.32,vec3(.20,.22,.25),uCloud*.6)*(1.-N*.80),br=mix(uHor*.5+vec3(.42),uSunC*.34+uHor*.42,.55)*(1.-N*.86);
  vec3 cc=mix(dk,br,lit*(1.-uCloud*.65));cc+=uSunC*pow(s,7.)*(1.-cl)*.5*(1.-N);cc+=uHor*N*.35;
  c=mix(c,cc,cl*mix(.86,.97,uCloud));}
 c=mix(c,uFog,1.-smoothstep(-.03,.16,d.y));
 if(d.y<.30&&d.y>-.02){float an=atan(d.z,d.x);for(int i=0;i<3;i++){float L=float(i),k=(26.+L*13.);float a2=an*k+L*15.,id=floor(a2),f=fract(a2);float r=h11(vec2(id,L)),r2=h11(vec2(id,L+9.));
   float ht=.018+(.185-L*.052)*r*r*(.65+.35*sin(an*2.+L));float w=.40+.08*r2,e=abs(f-.5);if(r2>.72)ht+=.018*step(e,w*.6);if(r2>.9)ht+=.03*step(e,.03);
   if(d.y<ht&&e<w){vec3 b=mix(uFog,uZen,.30+.18*(2.-L))*(.86-.13*(2.-L)+.12*(r-.5))*(e>w*.55?.93:1.);
    if(N>.1){vec2 tl=vec2(f*(9.+floor(r2*5.)),d.y*230.);float on=step(.70,h11(floor(tl)+id*7.))*step(.35,fract(tl.x))*step(.42,fract(tl.y));b+=mix(vec3(1.,.66,.32),vec3(.62,.80,1.),step(.8,h11(floor(tl)+3.)))*on*N*.30;}
    c=mix(c,b,smoothstep(-.02,.012,d.y)*mix(.92,.62,uCloud));break;}}}
 if(uP1.w<.5){c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);return;}o=vec4(min(c,vec3(60.)),900.);}`;
  const VSF = `
layout(location=0)in vec3 aP;layout(location=2)in vec4 aC;uniform mat4 uVP,uM;out vec3 vC;out float vY;
void main(){vC=aC.rgb;vY=aP.y;gl_Position=uVP*uM*vec4(aP,1.);}`;
  const FSF = `
precision mediump float;in vec3 vC;in float vY;uniform vec3 uCol;uniform float uA,uBeam,uT,uPost;out vec4 o;
void main(){float f=uA;if(uBeam>.5)f*=pow(max(1.-vY/30.,0.),1.8)*(.60+.40*sin(uT*4.-vY*.7));vec3 c=vC*uCol*f;if(uPost<.5)c=c/(1.+c);o=vec4(c,0.);}`;
  /* sprites: glow, smoke, sparks, tyre marks, light pools */
  const VSP = `
layout(location=0)in vec4 iA;layout(location=1)in vec4 iB;layout(location=2)in vec4 iD;uniform mat4 uVP;uniform vec3 uCam,uRight,uUp;uniform vec4 uSpr[16];out vec2 vU;out vec4 vC;
const vec2 q[6]=vec2[6](vec2(-1,-1),vec2(1,-1),vec2(1,1),vec2(-1,-1),vec2(1,1),vec2(-1,1));
void main(){vec2 k=q[gl_VertexID];int m=int(iD.w+.5),s=int(iD.z+.5);vec4 r=uSpr[s];vU=mix(r.xy,r.zw,k*.5+.5);vC=iB;float c=cos(iD.y),n=sin(iD.y);vec3 p=iA.xyz;
 if(m==1){vec3 f=vec3(n,0.,c),x=vec3(-c,0.,n);p+=x*k.x*iA.w+f*k.y*iD.x;}
 else if(m==2){vec3 t=p-uCam;vec3 x=normalize(vec3(-t.z,0.,t.x));p+=x*k.x*iA.w+vec3(0.,k.y*iD.x,0.);}
 else{vec2 e=vec2(k.x*iA.w,k.y*iD.x);e=vec2(c*e.x-n*e.y,n*e.x+c*e.y);p+=uRight*e.x+uUp*e.y;}
 gl_Position=uVP*vec4(p,1.);}`;
  const FSP = `
precision mediump float;in vec2 vU;in vec4 vC;uniform sampler2D uAtlas;uniform float uPost;out vec4 o;
void main(){vec4 t=texture(uAtlas,vU);vec3 c=t.rgb*vC.rgb;if(uPost<.5)c=c/(1.+c*.6);o=vec4(c,t.a*vC.a);}`;
  /* rain: streaks around the camera and rings where drops land */
  const VSR = `
uniform mat4 uVP;uniform vec3 uCam;uniform vec4 uP0;uniform float uMode;out vec2 vQ;out float vA;
const vec2 q[6]=vec2[6](vec2(-1,-1),vec2(1,-1),vec2(1,1),vec2(-1,-1),vec2(1,1),vec2(-1,1));
vec3 h(float p){vec3 a=fract(vec3(p)*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);return fract((a.xxy+a.yzz)*a.zyx);}
void main(){vec2 k=q[gl_VertexID];vQ=k;float id=float(gl_InstanceID);vec3 r=h(id+1.);
 if(uMode<.5){vec3 B=vec3(26.,14.,26.);vec3 v=vec3(1.6,-15.-3.*r.x,.9);vec3 p=r*B+v*uP0.w;p=mod(p-uCam+B*.5,B)-B*.5+uCam;vec3 d=normalize(v),t=normalize(cross(d,p-uCam));p+=d*k.y*.34+t*k.x*.006;vA=.55*smoothstep(13.,3.,length(p.xz-uCam.xz));gl_Position=uVP*vec4(p,1.);if(p.y<0.)gl_Position=vec4(2.);}
 else{float T=uP0.w*2.6+r.z*7.;float e=floor(T),f=fract(T);vec3 s=h(id*3.1+e*17.);vec2 B=vec2(24.);vec2 p=s.xy*B;p=mod(p-uCam.xz+B*.5,B)-B*.5+uCam.xz;float R=.02+.13*f;vec3 w=vec3(p.x+k.x*R,.19-.13*step(.5,s.z),p.y+k.y*R);vA=(1.-f)*.8*smoothstep(12.,4.,length(p-uCam.xz));gl_Position=uVP*vec4(w,1.);}}`;
  const FSR = `precision highp float;in vec2 vQ;in float vA;uniform float uMode;uniform vec3 uCol;out vec4 o;
void main(){float a;if(uMode<.5)a=(1.-abs(vQ.x))*(1.-vQ.y*vQ.y);else{float r=length(vQ);a=smoothstep(.55,.82,r)*smoothstep(1.,.86,r);}a*=vA;o=vec4(uCol*a,a*.25);}`;
  const FSB = `
precision highp float;uniform sampler2D uTex;uniform vec2 uTexel;uniform float uThr;in vec2 vU;out vec4 o;
void main(){vec2 t=uTexel;vec3 a=texture(uTex,vU+t*vec2(-1,-1)).rgb,b=texture(uTex,vU+t*vec2(1,-1)).rgb,c=texture(uTex,vU+t*vec2(-1,1)).rgb,d=texture(uTex,vU+t*vec2(1,1)).rgb,r;
 if(uThr>0.){float wa=1./(1.+max(a.r,max(a.g,a.b))),wb=1./(1.+max(b.r,max(b.g,b.b))),wc=1./(1.+max(c.r,max(c.g,c.b))),wd=1./(1.+max(d.r,max(d.g,d.b)));r=(a*wa+b*wb+c*wc+d*wd)/(wa+wb+wc+wd);float l=max(r.r,max(r.g,r.b));float s=clamp(l-uThr+.4,0.,.8);s=s*s*.625;r*=max(s,l-uThr)/max(l,1e-4);r=min(r,vec3(26.));}
 else r=(a+b+c+d)*.25;o=vec4(r,1.);}`;
  const FSU = `
precision highp float;uniform sampler2D uTex;uniform vec2 uTexel;uniform float uK;in vec2 vU;out vec4 o;
void main(){vec2 t=uTexel;vec3 c=texture(uTex,vU).rgb*4.;
 c+=(texture(uTex,vU+vec2(t.x,0)).rgb+texture(uTex,vU-vec2(t.x,0)).rgb+texture(uTex,vU+vec2(0,t.y)).rgb+texture(uTex,vU-vec2(0,t.y)).rgb)*2.;
 c+=texture(uTex,vU+t).rgb+texture(uTex,vU-t).rgb+texture(uTex,vU+vec2(t.x,-t.y)).rgb+texture(uTex,vU+vec2(-t.x,t.y)).rgb;o=vec4(c/16.*uK,1.);}`;
  /* corner shading from the distance stored in the picture */
  const FSA = `
precision highp float;uniform sampler2D uTex;uniform vec2 uTexel,uTan;uniform float uN;in vec2 vU;out vec4 o;
vec3 pos(vec2 u){float d=texture(uTex,u).a;return normalize(vec3((u*2.-1.)*uTan,-1.))*d;}
void main(){vec3 p=pos(vU);float D=length(p);if(D>85.){o=vec4(1.,D,0.,1.);return;}
 vec2 t=uTexel;vec3 r=pos(vU+vec2(t.x,0.)),l=pos(vU-vec2(t.x,0.)),u=pos(vU+vec2(0.,t.y)),d=pos(vU-vec2(0.,t.y));
 vec3 dx=abs(length(r)-D)<abs(length(l)-D)?r-p:p-l,dy=abs(length(u)-D)<abs(length(d)-D)?u-p:p-d;vec3 n=normalize(cross(dx,dy));
 float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832;float R=min(.75/(-p.z*uTan.y)*.5,.16),s=0.;
 for(float i=0.;i<uN;i++){float k=(i+.5)/uN,an=a+i*2.39996;vec2 q=vU+vec2(cos(an)*t.x/t.y,sin(an))*R*k;vec3 v=pos(q)-p;float vv=dot(v,v);s+=max(dot(v,n)-.012*D*.12-.008,0.)/(vv+.035)*step(vv,1.6);}
 float ao=max(0.,1.-s*1.15/uN);o=vec4(mix(ao,1.,smoothstep(45.,85.,D)),D,0.,1.);}`;
  const FSAB = `
precision highp float;uniform sampler2D uTex;uniform vec2 uTexel;in vec2 vU;out vec4 o;
void main(){vec4 c=texture(uTex,vU);float s=c.r*1.,w=1.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec4 q=texture(uTex,vU+(vec2(x,y)*1.5+.5)*uTexel);float k=max(0.,1.-abs(q.g-c.g)/(c.g*.03+.05));s+=q.r*k;w+=k;}o=vec4(s/w,c.g,0.,1.);}`;
  const FSC = `
precision highp float;uniform sampler2D uScene,uBloom,uAO;uniform float uBloomK,uExp,uT,uVig,uBlur,uAOk,uSat,uFade;uniform vec3 uTint;uniform vec2 uTexel;in vec2 vU;out vec4 o;
void main(){vec2 q=vU-.5;float r2=dot(q,q);vec3 c=texture(uScene,vU).rgb;
 if(uBlur>.001){float k=smoothstep(.05,.42,r2)*uBlur;if(k>.002){vec3 s=c;for(int i=1;i<7;i++)s+=texture(uScene,vU-q*k*float(i)*.022).rgb;c=mix(c,s/7.,smoothstep(0.,.03,k));}}
 else if(uBlur<-.001){/* hurt or slow motion: split colours at the edges */vec2 e=q*r2*-uBlur*.05;c=vec3(texture(uScene,vU-e).r,c.g,texture(uScene,vU+e).b);}
 float ao=uAOk>0.?mix(1.,texture(uAO,vU).r,uAOk):1.;float lum=max(c.r,max(c.g,c.b));c*=mix(ao,1.,smoothstep(1.2,3.,lum));
 c+=texture(uBloom,vU).rgb*uBloomK;c*=uExp;
 c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);c=clamp(c,0.,1.);
 float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,uSat);c=mix(c*uTint,c*(vec3(2.)-uTint),smoothstep(.12,.80,l));c=mix(c,c*c*(3.-2.*c),.22);
 c*=1.-r2*uVig;c=pow(clamp(c,0.,1.),vec3(1./2.2));c+=(fract(sin(dot(gl_FragCoord.xy+uT*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.016;c*=uFade;o=vec4(c,1.);}`;

  function tileList() { const t = G.tex.TILE; return Array.from({ length: 31 }, (_, i) => (1 / (t[i + 1] || 1)).toFixed(5)).join(','); }
  function bumpList() { const t = G.tex.BUMP; return Array.from({ length: 31 }, (_, i) => (t[i + 1] || 0).toFixed(3)).join(','); }

  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  const pend = [];
  function program(vs, fs, defs = '') {
    const head = '#version 300 es\n' + defs, p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, head + vs), b = sh(gl.FRAGMENT_SHADER, head + fs);
    gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); const o = { p, u: null, a, b }; pend.push(o); return o;
  }
  function finish(o) {
    if (o.u) return o;
    if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) throw new Error('shader: ' + (gl.getShaderInfoLog(o.a) || '') + (gl.getShaderInfoLog(o.b) || '') + (gl.getProgramInfoLog(o.p) || ''));
    const u = {}, n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(o.p, i).name.replace('[0]', ''); u[nm] = gl.getUniformLocation(o.p, nm); }
    o.u = u; return o;
  }
  const VAR = { st: '', inst: '#define INST\n', car: '#define CAR\n', skin: '#define SKIN\n', obj: '#define OBJ\n' };

  let bonesTex, rowBuf, carBuf, sprBuf, sprVao, emptyVao, smFB0, smFB1, smFB2;
  function init(canvas) {
    cv = canvas; gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); if (!gl) return false;
    const fs = FS();
    for (const k in VAR) { PR['m_' + k] = program(VS, fs, VAR[k]); PR['r_' + k] = program(VS, fs, VAR[k] + '#define REFL\n'); PR['s_' + k] = program(VSH, FSH, VAR[k]); }
    PR.sky = program(VSQ, FSK); PR.fx = program(VSF, FSF); PR.spr = program(VSP, FSP); PR.rain = program(VSR, FSR); PR.surf = program(VSQ, G.tex.SURF);
    hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    if (hdr) { PR.bright = program(VSQ, FSB); PR.up = program(VSQ, FSU); PR.comp = program(VSQ, FSC); PR.ao = program(VSQ, FSA); PR.aob = program(VSQ, FSAB); }
    gl.getExtension('OES_texture_float_linear'); const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) aniso = Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
    emptyVao = gl.createVertexArray();
    T.s0 = depthTex(gl.DEPTH_COMPONENT24); T.s1 = depthTex(gl.DEPTH_COMPONENT16); T.s2 = depthTex(gl.DEPTH_COMPONENT16);
    smFB0 = depthFB(T.s0); smFB1 = depthFB(T.s1); smFB2 = depthFB(T.s2);
    pend.forEach(finish); pend.length = 0;
    surfaces();
    bonesTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, bonesTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, G.body.ROW, G.body.MAXROWS); nearest();
    rowBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, rowBuf); gl.bufferData(gl.ARRAY_BUFFER, 4 * 8192, gl.DYNAMIC_DRAW);
    carBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, carBuf); gl.bufferData(gl.ARRAY_BUFFER, 48 * 1024, gl.DYNAMIC_DRAW);
    sprBuf = gl.createBuffer(); sprVao = gl.createVertexArray(); gl.bindVertexArray(sprVao); gl.bindBuffer(gl.ARRAY_BUFFER, sprBuf); gl.bufferData(gl.ARRAY_BUFFER, 48 * 2600, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);
    ok = true; return true;
  }
  function nearest() { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
  function depthTex(fmt) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, SM, SM);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); return t;
  }
  function depthFB(t) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return f; }
  /* paint every material once into two texture arrays */
  function surfaces() {
    const N = window.SURF || (quality === 0 ? 256 : 512), L = 25, lv = Math.log2(N) + 1, make = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, lv, gl.RGBA8, N, N, L); return t; };
    T.alb = make(); T.nrm = make(); const fb = gl.createFramebuffer(), P = PR.surf; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, N, N); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(P.p); gl.bindVertexArray(emptyVao);
    for (let l = 0; l < L; l++) { if (l && !G.tex.TILE[l]) continue; gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T.alb, 0, l); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, T.nrm, 0, l); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.uniform1i(P.u.uL, l); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb);
    for (const t of [T.alb, T.nrm]) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, 0x84FE, aniso); }
  }
  /* the picture atlas (signs, leaves, sprites) */
  let sprites = null;
  function setAtlas(canvas, names) {
    T.atlas = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, T.atlas); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 5); if (aniso) gl.texParameterf(gl.TEXTURE_2D, 0x84FE, aniso);
    sprites = new Float32Array(64); names.forEach((n, i) => sprites.set(G.tex.UV[n].slice(0, 4), i * 4));
  }
  /* light that street lamps, signs and shop windows throw on the ground, painted once for the whole map.
     lamps: [x, z, radius, r, g, b]; solid(x, z) says whether a wall is there */
  const LM = { x: 0, z: 0, w: 1, h: 1 };
  function bakeLight(lamps, x0, z0, x1, z1, solid) {
    const N = LMS, w = x1 - x0, h = z1 - z0, sx = N / w, sz = N / h, A = new Float32Array(N * N * 4); Object.assign(LM, { x: x0, z: z0, w, h });
    const occ = new Uint8Array(N * N); if (solid) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) occ[j * N + i] = solid(x0 + (i + .5) / sx, z0 + (j + .5) / sz) ? 1 : 0;
    for (const [x, z, R, r, g, b] of lamps) {
      const cx = (x - x0) * sx, cz = (z - z0) * sz, rx = R * sx, rz = R * sz;
      for (let j = Math.max(0, Math.floor(cz - rz)); j <= Math.min(N - 1, cz + rz); j++) for (let i = Math.max(0, Math.floor(cx - rx)); i <= Math.min(N - 1, cx + rx); i++) {
        const dx = (i + .5 - cx) / sx, dz = (j + .5 - cz) / sz, d = Math.hypot(dx, dz); if (d >= R) continue;
        const f = 1 - d / R; let k = f * f * (1.15 / (1 + d * d * 14 / (R * R)) + .08);
        if (solid && d > 1.5) { const n = Math.ceil(d / 1.1); for (let s = 1; s < n; s++) { const q = Math.floor(cz + (j + .5 - cz) * s / n) * N + Math.floor(cx + (i + .5 - cx) * s / n); if (occ[q]) { k *= .22; if (k < .01) break; } } }
        const o = (j * N + i) * 4; A[o] += r * k; A[o + 1] += g * k; A[o + 2] += b * k;
      }
    }
    T.lm = T.lm || gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, T.lm); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, N, N, 0, gl.RGBA, gl.FLOAT, A); linear();
  }
  function linear() { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }

  /* ---------- meshes ---------- */
  function buffers(d) { const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, d.vb, gl.STATIC_DRAW); const ib = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.i, gl.STATIC_DRAW); return { vb, ib, n: d.i.length, it: d.i.BYTES_PER_ELEMENT === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, verts: d.nv, box: d.box }; }
  function attribs(b) { gl.bindBuffer(gl.ARRAY_BUFFER, b.vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 24, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.HALF_FLOAT, false, 24, 16); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.ib); }
  function mesh(src) { const b = buffers(src instanceof G.MB ? src.data() : src); b.vao = gl.createVertexArray(); gl.bindVertexArray(b.vao); attribs(b); gl.bindVertexArray(null); return b; }
  /* many copies of one mesh: inst holds 8 floats each (x, y, z, turn, r, g, b, scale) */
  function instances(data) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return { b, count: data.length / 8 }; }
  function instanced(m, inst) { if (inst instanceof Float32Array) inst = instances(inst); const vao = gl.createVertexArray(); gl.bindVertexArray(vao); attribs(m); gl.bindBuffer(gl.ARRAY_BUFFER, inst.b); for (const k of [0, 1]) { gl.enableVertexAttribArray(5 + k); gl.vertexAttribPointer(5 + k, 4, gl.FLOAT, false, 32, k * 16); gl.vertexAttribDivisor(5 + k, 1); } gl.bindVertexArray(null); return { vao, n: m.n, it: m.it, count: inst.count, inst: true }; }
  function carMesh(src) { const b = buffers(src.data()); b.vao = gl.createVertexArray(); gl.bindVertexArray(b.vao); attribs(b); gl.bindBuffer(gl.ARRAY_BUFFER, carBuf); for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(5 + k); gl.vertexAttribPointer(5 + k, 4, gl.FLOAT, false, 48, k * 16); gl.vertexAttribDivisor(5 + k, 1); } gl.bindVertexArray(null); return b; }
  function skinMesh(d) { const b = buffers(d); b.vao = gl.createVertexArray(); gl.bindVertexArray(b.vao); gl.bindBuffer(gl.ARRAY_BUFFER, b.vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 24, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, false, 24, 16); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 24, 20); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.ib); gl.bindBuffer(gl.ARRAY_BUFFER, rowBuf); gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 1, gl.FLOAT, false, 4, 0); gl.vertexAttribDivisor(5, 1); gl.bindVertexArray(null); return b; }

  /* ---------- picture size follows the frame rate ---------- */
  let scale = 1, frames = 0, span = 0, lite = 0;
  function adjust(dt) {
    span += dt; if (++frames < 40) return; const avg = span / frames; frames = span = 0;
    if (avg > .0245) { if (scale > .55) scale = Math.max(.5, scale - (avg > .034 ? .16 : .08)); else if (lite < 2) { lite++; wantTargets = true; } }
    else if (avg < .0182 && scale < 1) scale = Math.min(1, scale + .04);
  }
  function setQuality(q) { scale = 1; frames = span = 0; lite = 0; quality = q; wantTargets = true; far.age = 1e9; }
  function tex(w, h, mip) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl.RGBA16F, w, h); linear(); if (mip) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t; }
  function target(w, h, depth, mip) {
    const t = tex(w, h, mip), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    let rb = null; if (depth) { rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); }
    const good = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null); return good ? { fb, tex: t, w, h, rb } : null;
  }
  function freeTargets() { const del = t => { if (!t) return; gl.deleteFramebuffer(t.fb); if (t.tex) gl.deleteTexture(t.tex); if (t.rb) gl.deleteRenderbuffer(t.rb); if (t.cb) gl.deleteRenderbuffer(t.cb); }; for (const k of ['ms', 'scene', 'ao', 'ao2', 'refl']) { del(TG[k]); TG[k] = null; } TG.bloom.forEach(del); TG.bloom = []; }
  function makeTargets(w, h) {
    freeTargets(); TG.w = w; TG.h = h; post = false; samples = 0; if (!hdr || quality === 0) return;
    TG.scene = target(w, h, true); if (!TG.scene) return;
    const want = quality === 2 ? 4 : 2, maxS = gl.getParameter(gl.MAX_SAMPLES);
    if (maxS > 1) {
      const fb = gl.createFramebuffer(), cb = gl.createRenderbuffer(), rb = gl.createRenderbuffer(), s = Math.min(want, maxS);
      gl.bindRenderbuffer(gl.RENDERBUFFER, cb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.RGBA16F, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.DEPTH_COMPONENT24, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, cb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) { TG.ms = { fb, cb, rb }; samples = s; } else { gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(cb); gl.deleteRenderbuffer(rb); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.getError();
    }
    let bw = w, bh = h; for (let i = 0; i < 6; i++) { bw = Math.max(1, bw >> 1); bh = Math.max(1, bh >> 1); const t = target(bw, bh, false); if (!t) { freeTargets(); return; } TG.bloom.push(t); }
    if (lite < 1) { TG.ao = target(w >> 1, h >> 1, false); TG.ao2 = target(w >> 1, h >> 1, false); }
    if (lite < 2) { const k = quality === 2 ? 2 : 3; TG.refl = target(Math.max(8, Math.floor(w / k)), Math.max(8, Math.floor(h / k)), true, true); }
    post = true;
  }
  function quad(t, w, h) { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, w, h); gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  const bind = (unit, target, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); };
  function bloomPass(env) {
    const B = TG.bloom, use = (P, src, texel) => { gl.useProgram(P.p); bind(0, gl.TEXTURE_2D, src); gl.uniform1i(P.u.uTex, 0); gl.uniform2fv(P.u.uTexel, texel); };
    use(PR.bright, TG.scene.tex, [.5 / TG.w, .5 / TG.h]); gl.uniform1f(PR.bright.u.uThr, env.bloomThr || 1.1); quad(B[0], B[0].w, B[0].h);
    for (let i = 1; i < B.length; i++) { use(PR.bright, B[i - 1].tex, [1 / B[i - 1].w, 1 / B[i - 1].h]); gl.uniform1f(PR.bright.u.uThr, 0); quad(B[i], B[i].w, B[i].h); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = B.length - 1; i > 0; i--) { use(PR.up, B[i].tex, [1 / B[i].w, 1 / B[i].h]); gl.uniform1f(PR.up.u.uK, .86); quad(B[i - 1], B[i - 1].w, B[i - 1].h); }
    gl.disable(gl.BLEND);
  }
  /* light-space matrix centred on a point, snapped to texels so shadows do not shimmer */
  function lightMatrix(sun, c, ext, depth) {
    const L = sun, up = Math.abs(L[1]) > .98 ? [0, 0, 1] : [0, 1, 0], V0 = G.M4.look([L[0] * 100, L[1] * 100, L[2] * 100], [0, 0, 0], up), ax = [V0[0], V0[4], V0[8]], ay = [V0[1], V0[5], V0[9]], tl = ext * 2 / SM;
    const px = c[0] * ax[0] + c[1] * ax[1] + c[2] * ax[2], py = c[0] * ay[0] + c[1] * ay[1] + c[2] * ay[2], dx = px - Math.round(px / tl) * tl, dy = py - Math.round(py / tl) * tl, q = [c[0] - dx * ax[0] - dy * ay[0], c[1] - dx * ax[1] - dy * ay[1], c[2] - dx * ax[2] - dy * ay[2]];
    return G.M4.mul(G.M4.ortho(-ext, ext, -ext, ext, 1, depth * 2), G.M4.look([q[0] + L[0] * depth, q[1] + L[1] * depth, q[2] + L[2] * depth], q, up));
  }
  /* view frustum test for a ball */
  const planes = new Float32Array(20);
  function setPlanes(m) { for (let i = 0; i < 5; i++) { const s = i & 1 ? -1 : 1, r = i >> 1, o = i * 4; for (let k = 0; k < 4; k++) planes[o + k] = i === 4 ? m[k * 4 + 3] + m[k * 4 + 2] : m[k * 4 + 3] + s * m[k * 4 + r]; const l = Math.hypot(planes[o], planes[o + 1], planes[o + 2]); for (let k = 0; k < 4; k++) planes[o + k] /= l; } }
  const inView = (x, y, z, r) => { for (let o = 0; o < 20; o += 4) if (planes[o] * x + planes[o + 1] * y + planes[o + 2] * z + planes[o + 3] < -r) return false; return true; };

  function elements(m, n) { if (n) gl.drawElementsInstanced(gl.TRIANGLES, m.n, m.it, 0, n); else gl.drawElements(gl.TRIANGLES, m.n, m.it, 0); }
  /* draw one set of things with a family of programs: pre = 'm_' main, 'r_' mirror, 's_' shadow */
  function drawSet(pre, set, setup) {
    if (set.st && set.st.length) { setup(PR[pre + 'st']); for (const m of set.st) { gl.bindVertexArray(m.vao); elements(m); } }
    if (set.inst && set.inst.length) { setup(PR[pre + 'inst']); for (const m of set.inst) { gl.bindVertexArray(m.vao); elements(m, m.count); } }
    if (set.obj && set.obj.length) { const P = PR[pre + 'obj']; setup(P); for (const it of set.obj) { gl.bindVertexArray(it.mesh.vao); gl.uniformMatrix4fv(P.u.uM, false, it.m || ID); if (P.u.uMul) { const c = it.mul || ONE; gl.uniform4f(P.u.uMul, c[0], c[1], c[2], it.emi == null ? 1 : it.emi); } elements(it.mesh); } }
    if (set.cars) { const P = PR[pre + 'car']; let on = false; for (const c of set.cars) { if (!c.n) continue; if (!on) { setup(P); on = true; } const m = c.mesh; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, carBuf); for (let k = 0; k < 3; k++) gl.vertexAttribPointer(5 + k, 4, gl.FLOAT, false, 48, c.at * 48 + k * 16); if (P.u.uWheel) gl.uniform4fv(P.u.uWheel, c.kind.wheel); if (P.u.uCar) gl.uniform4fv(P.u.uCar, c.kind.shape); elements(m, c.n); } }
    if (set.skin) { let on = false; for (const s of set.skin) { if (!s.n) continue; if (!on) { setup(PR[pre + 'skin']); on = true; } gl.bindVertexArray(s.mesh.vao); gl.bindBuffer(gl.ARRAY_BUFFER, rowBuf); gl.vertexAttribPointer(5, 1, gl.FLOAT, false, 4, s.at * 4); elements(s.mesh, s.n); } }
  }
  const contacts = new Float32Array(32), rowsArr = new Float32Array(8192);
  let stamp = 0;
  const far = { m: null, back: null, c: [1e9, 0], sun: [0, 0, 0], age: 1e9, queue: null, tex: 0 };
  /* the wide shadow map only holds things that never move; it is redrawn a little at a time as you travel */
  function farShadows(env, cam, world) {
    if (!world) return null; const f = cam.focus, moved = Math.hypot(f[0] - far.c[0], f[2] - far.c[1]), turned = Math.abs(env.sun[0] - far.sun[0]) + Math.abs(env.sun[1] - far.sun[1]) + Math.abs(env.sun[2] - far.sun[2]);
    const first = far.age > 1e8;
    if (!far.queue && (moved > 26 || turned > .03 || first)) { far.next = { c: [f[0], f[2]], sun: env.sun.slice(), m: lightMatrix(env.sun, [f[0], 0, f[2]], 165, 260) }; far.queue = world.filter(w => Math.hypot(w.cx - f[0], w.cz - f[2]) < 215).slice(); gl.bindFramebuffer(gl.FRAMEBUFFER, far.tex ? smFB1 : smFB2); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT); far.age = 0; }
    if (far.queue) {
      const n = first || turned > .4 ? far.queue.length : 5, part = far.queue.splice(0, n); gl.bindFramebuffer(gl.FRAMEBUFFER, far.tex ? smFB1 : smFB2); gl.viewport(0, 0, SM, SM); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
      drawSet('s_', { st: part.map(w => w.mesh), inst: part.flatMap(w => w.props.filter(p => p.shade).map(p => p.far)) }, P => { gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uVP, false, far.next.m); bind(6, gl.TEXTURE_2D, T.atlas); gl.uniform1i(P.u.uAtlas, 6); }); gl.disable(gl.POLYGON_OFFSET_FILL);
      if (!far.queue.length) { far.queue = null; far.tex ^= 1; far.m = far.next.m; far.c = far.next.c; far.sun = far.next.sun; }
    }
    return far.m;
  }
  function uniforms(P, env, cam, VP, L0, L1, on, mirror) {
    const u = P.u; gl.useProgram(P.p); if (P.stamp === stamp) return; P.stamp = stamp;
    gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uCam, cam.eye); gl.uniform3fv(u.uSun, env.sun); gl.uniform3fv(u.uSunC, env.sunC); gl.uniform3fv(u.uSky, env.sky); gl.uniform3fv(u.uGnd, env.gnd); gl.uniform3fv(u.uHor, env.hor); gl.uniform3fv(u.uZen, env.zen); gl.uniform3fv(u.uFog, env.fog);
    gl.uniform4f(u.uP0, env.night, env.wet || 0, env.rain || 0, env.t); gl.uniform4f(u.uP1, env.fogD, on ? 1 : 0, env.hl || 0, post ? 1 : 0); gl.uniform4f(u.uLMx, LM.x, LM.z, 1 / LM.w, 1 / LM.h);
    bind(2, gl.TEXTURE_2D_ARRAY, T.alb); gl.uniform1i(u.uAlb, 2); bind(5, gl.TEXTURE_2D, T.lm); gl.uniform1i(u.uLM, 5); bind(6, gl.TEXTURE_2D, T.atlas); gl.uniform1i(u.uAtlas, 6); if (u.uBones) { bind(8, gl.TEXTURE_2D, bonesTex); gl.uniform1i(u.uBones, 8); }
    if (u.uNrm) { bind(3, gl.TEXTURE_2D_ARRAY, T.nrm); gl.uniform1i(u.uNrm, 3); }
    if (u.uS0) { bind(0, gl.TEXTURE_2D, T.s0); gl.uniform1i(u.uS0, 0); bind(1, gl.TEXTURE_2D, far.tex ? T.s2 : T.s1); gl.uniform1i(u.uS1, 1); gl.uniformMatrix4fv(u.uL0, false, L0); gl.uniformMatrix4fv(u.uL1, false, L1 || L0); }
    if (u.uRefl) { bind(4, gl.TEXTURE_2D, TG.refl ? TG.refl.tex : T.lm); gl.uniform1i(u.uRefl, 4); }
    if (u.uRes) gl.uniform4f(u.uRes, 1 / TG.w, 1 / TG.h, mirror ? 1 : 0, env.cloud || 0);
    if (u.uLamp) { gl.uniform4fv(u.uLamp, env.lamps); gl.uniform3fv(u.uLampC, env.lampC); }
    if (u.uContact) gl.uniform4fv(u.uContact, contacts); if (u.uHP) { gl.uniform3fv(u.uHP, env.hp); gl.uniform3fv(u.uHD, env.hd); gl.uniform3fv(u.uHC, env.hc || [1, .95, .84]); }
    if (u.uMul) gl.uniform4f(u.uMul, 1, 1, 1, 1);
  }
  function skyPass(env, cam, VP, cloud) {
    const K = PR.sky; gl.useProgram(K.p); gl.bindVertexArray(emptyVao); gl.uniformMatrix4fv(K.u.uInv, false, G.M4.inv(VP)); gl.uniform3fv(K.u.uCam, cam.eye); gl.uniform3fv(K.u.uSunV, env.sunVis); gl.uniform3fv(K.u.uSunC, env.sunC); gl.uniform3fv(K.u.uHor, env.hor); gl.uniform3fv(K.u.uZen, env.zen); gl.uniform3fv(K.u.uFog, env.fog);
    gl.uniform4f(K.u.uP0, env.night, 0, env.rain || 0, env.t); gl.uniform4f(K.u.uP1, 0, 0, 0, post ? 1 : 0); gl.uniform1f(K.u.uCloud, cloud || 0); bind(2, gl.TEXTURE_2D_ARRAY, T.alb); gl.uniform1i(K.u.uAlb, 2); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function spritePass(n, VP, cam) {
    if (!n) return; const P = PR.spr; gl.useProgram(P.p); gl.bindVertexArray(sprVao); gl.uniformMatrix4fv(P.u.uVP, false, VP); gl.uniform3fv(P.u.uCam, cam.eye); gl.uniform3fv(P.u.uRight, cam.right); gl.uniform3fv(P.u.uUp, cam.upv); gl.uniform4fv(P.u.uSpr, sprites); gl.uniform1f(P.u.uPost, post ? 1 : 0); bind(6, gl.TEXTURE_2D, T.atlas); gl.uniform1i(P.u.uAtlas, 6); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
  }
  let missing = { fxaa: 0 };
  /* env = light and weather, cam = camera, items = one-off objects, shadowItems = those that cast, fx = glowing shapes, t = time,
     more = { world: city chunks, sprites, contact: [[x, z, half width, half length]], blur, indoor } */
  function frame(env, cam, items, shadowItems, fx, t, more = {}) {
    if (!ok) return; env.t = t; stamp++;
    const dpr = scale * Math.min(Math.sqrt(2600000 / Math.max(1, cv.clientWidth * cv.clientHeight)), window.devicePixelRatio || 1, quality === 2 ? 2 : quality === 1 ? 1.6 : 1);
    const w = Math.max(2, Math.floor(cv.clientWidth * dpr)), h = Math.max(2, Math.floor(cv.clientHeight * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; wantTargets = true; }
    if (wantTargets) { wantTargets = false; makeTargets(w, h); } TG.w = w; TG.h = h;
    // camera
    const PM = G.M4.persp(cam.fov, w / h, .12, 420), VM = G.M4.look(cam.eye, cam.at, cam.up || [0, 1, 0]), VP = G.M4.mul(PM, VM); cam.VP = VP; cam.w = w / dpr; cam.h = h / dpr; cam.right = [VM[0], VM[4], VM[8]]; cam.upv = [VM[1], VM[5], VM[9]]; setPlanes(VP);
    // pick what the camera can see, near things first
    const world = more.world || null, set = { st: [], inst: [], obj: items, cars: null, skin: null }, rset = { st: [], inst: [], obj: [], cars: null, skin: null }, sset = { st: [], inst: [], obj: shadowItems, cars: null, skin: null };
    const mirror = post && TG.refl && !more.indoor && (env.wet || 0) > .05, lodD = quality === 2 ? 74 : 56;
    if (world) {
      const e = cam.eye, L = []; for (const c of world) { const d = Math.hypot(c.cx - e[0], c.cz - e[2]); if (d < 300 && inView(c.cx, 8, c.cz, c.r)) L.push([d, c]); } L.sort((a, b) => a[0] - b[0]);
      for (const [d, c] of L) { set.st.push(c.mesh); for (const p of c.props) { const near = d - c.r * .55 < lodD; if (!near && p.skipFar) continue; set.inst.push(near ? p.near : p.far); } if (mirror && d < 130) { rset.st.push(c.mesh); for (const p of c.props) if (p.mirror) rset.inst.push(p.far); } }
      const f = cam.focus; for (const c of world) if (Math.hypot(c.cx - f[0], c.cz - f[2]) < c.r + 46) { sset.st.push(c.mesh); for (const p of c.props) if (p.shade) sset.inst.push(p.near); }
    }
    // people: upload bones and row lists
    const lists = G.body.list, nP = G.body.count; if (nP) { bind(8, gl.TEXTURE_2D, bonesTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, G.body.ROW, nP, gl.RGBA, gl.FLOAT, G.body.rows, 0); }
    let at = 0; const pack = L => { const out = []; for (const k in L) { const a = L[k]; if (!a.length) continue; const [nm, lod] = k.split('|'), m = G.body.mesh[nm][+lod]; if (!m || at + a.length > rowsArr.length) continue; rowsArr.set(a, at); out.push({ mesh: m, at, n: a.length }); at += a.length; } return out; };
    set.skin = pack(lists.main); sset.skin = pack(lists.shadow); if (at) { gl.bindBuffer(gl.ARRAY_BUFFER, rowBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, rowsArr, 0, at); }
    const fl = G.fleet ? G.fleet.pack() : null; if (fl && fl.n) { gl.bindBuffer(gl.ARRAY_BUFFER, carBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, fl.data, 0, fl.n * 12); set.cars = fl.main; sset.cars = fl.shadow; }
    if (mirror) { rset.cars = set.cars; rset.obj = items; rset.skin = sset.skin; }
    contacts.fill(0); for (let i = 0; i < 8; i++) contacts.set([1e5, 1e5, 1, 1], i * 4); if (more.contact) more.contact.slice(0, 8).forEach((c, i) => contacts.set([c[0], c[1], 1 / c[2], 1 / c[3]], i * 4));
    const spr = more.sprites; if (spr && spr.n) { gl.bindBuffer(gl.ARRAY_BUFFER, sprBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, spr.data, 0, spr.n * 12); }

    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthMask(true); gl.colorMask(true, true, true, true);
    const shOn = quality > 0 && env.sun[1] > .03 && !more.noShadow; let L0 = ID, L1 = null;
    if (shOn) {
      // never leave a shadow map bound for reading while it is being drawn
      bind(0, gl.TEXTURE_2D, null); bind(1, gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE7);
      L1 = farShadows(env, cam, world);
      const y = cam.yaw || 0, c = more.indoor ? cam.focus : [cam.focus[0] + Math.sin(y) * 15, cam.focus[1], cam.focus[2] + Math.cos(y) * 15]; L0 = lightMatrix(env.sun, c, more.indoor ? 14 : 34, 120);
      gl.bindFramebuffer(gl.FRAMEBUFFER, smFB0); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.4, 2.5);
      drawSet('s_', sset, P => { gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uVP, false, L0); if (P.u.uAtlas) { bind(6, gl.TEXTURE_2D, T.atlas); gl.uniform1i(P.u.uAtlas, 6); } if (P.u.uBones) { bind(8, gl.TEXTURE_2D, bonesTex); gl.uniform1i(P.u.uBones, 8); } }); gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    if (mirror) {
      // the street seen upside down, for puddles
      const MM = G.M4.I(); MM[5] = -1; MM[13] = .05; const RV = G.M4.mul(VP, MM), q = TG.refl; bind(4, gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, q.fb); gl.viewport(0, 0, q.w, q.h); gl.clearColor(env.fog[0], env.fog[1], env.fog[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      drawSet('r_', rset, P => uniforms(P, env, cam, RV, L0, L1, false, false)); gl.depthMask(false); skyPass(env, cam, RV, env.cloud);
      if (spr && spr.n) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); spritePass(spr.mirror == null ? spr.n : spr.mirror, RV, cam); gl.disable(gl.BLEND); }
      gl.depthMask(true); bind(4, gl.TEXTURE_2D, q.tex); gl.generateMipmap(gl.TEXTURE_2D); stamp++;
    }
    const sceneT = post ? (TG.ms || TG.scene) : null; gl.bindFramebuffer(gl.FRAMEBUFFER, sceneT ? sceneT.fb : null); gl.viewport(0, 0, w, h); const bg = more.bg || [0, 0, 0]; gl.clearColor(bg[0], bg[1], bg[2], 900); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawSet('m_', set, P => uniforms(P, env, cam, VP, L0, L1, shOn, mirror));
    if (!more.indoor) { gl.depthMask(false); skyPass(env, cam, VP, env.cloud); gl.depthMask(true); }
    // glows, smoke, rain. The picture's fourth channel holds distance, so blending must not touch it.
    gl.colorMask(true, true, true, false); gl.enable(gl.BLEND); gl.depthMask(false);
    if (spr && spr.n) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); spritePass(spr.n, VP, cam); }
    if (fx && fx.length) { const F = PR.fx; gl.useProgram(F.p); gl.blendFunc(gl.ONE, gl.ONE); gl.uniformMatrix4fv(F.u.uVP, false, VP); gl.uniform1f(F.u.uT, t); gl.uniform1f(F.u.uPost, post ? 1 : 0); for (const b of fx) { gl.uniformMatrix4fv(F.u.uM, false, b.m); gl.uniform3fv(F.u.uCol, b.col); gl.uniform1f(F.u.uA, b.a == null ? 1 : b.a); gl.uniform1f(F.u.uBeam, b.beam ? 1 : 0); gl.bindVertexArray(b.mesh.vao); elements(b.mesh); } }
    if (env.rain > .02 && !more.indoor) { const P = PR.rain; gl.useProgram(P.p); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(emptyVao); gl.uniformMatrix4fv(P.u.uVP, false, VP); gl.uniform3fv(P.u.uCam, cam.eye); gl.uniform4f(P.u.uP0, env.night, 0, env.rain, t % 600); const k = .22 + env.night * .10; gl.uniform3f(P.u.uCol, env.hor[0] * .5 + k, env.hor[1] * .5 + k, env.hor[2] * .5 + k * 1.15); const cnt = Math.floor(env.rain * (quality === 0 ? 500 : quality === 1 ? 1500 : 2600)); gl.uniform1f(P.u.uMode, 0); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, cnt); gl.uniform1f(P.u.uMode, 1); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, cnt >> 1); }
    gl.disable(gl.BLEND); gl.depthMask(true); gl.colorMask(true, true, true, true);
    if (post) {
      if (TG.ms) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, TG.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, TG.scene.fb); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); }
      gl.disable(gl.DEPTH_TEST);
      if (TG.ao && TG.ao2) {
        const P = PR.ao, ty = Math.tan(cam.fov / 2); gl.useProgram(P.p); bind(0, gl.TEXTURE_2D, TG.scene.tex); gl.uniform1i(P.u.uTex, 0); gl.uniform2f(P.u.uTexel, 2 / w, 2 / h); gl.uniform2f(P.u.uTan, ty * w / h, ty); gl.uniform1f(P.u.uN, quality === 2 ? 11 : 7); quad(TG.ao, TG.ao.w, TG.ao.h);
        const B = PR.aob; gl.useProgram(B.p); bind(0, gl.TEXTURE_2D, TG.ao.tex); gl.uniform1i(B.u.uTex, 0); gl.uniform2f(B.u.uTexel, 1 / TG.ao.w, 1 / TG.ao.h); quad(TG.ao2, TG.ao2.w, TG.ao2.h);
      }
      bloomPass(env); const C = PR.comp; gl.useProgram(C.p); bind(0, gl.TEXTURE_2D, TG.scene.tex); gl.uniform1i(C.u.uScene, 0); bind(1, gl.TEXTURE_2D, TG.bloom[0].tex); gl.uniform1i(C.u.uBloom, 1); bind(4, gl.TEXTURE_2D, TG.ao2 ? TG.ao2.tex : TG.bloom[0].tex); gl.uniform1i(C.u.uAO, 4);
      gl.uniform1f(C.u.uAOk, TG.ao2 ? (env.aoK == null ? .85 : env.aoK) : 0); gl.uniform1f(C.u.uBloomK, env.bloom || .09); gl.uniform1f(C.u.uExp, env.exposure || 1); gl.uniform1f(C.u.uT, t % 100); gl.uniform1f(C.u.uVig, env.vig == null ? .62 : env.vig); gl.uniform1f(C.u.uBlur, more.blur || 0); gl.uniform1f(C.u.uSat, env.sat || 1.12); gl.uniform3fv(C.u.uTint, env.tint || [.96, 1, 1.04]); gl.uniform1f(C.u.uFade, more.fade == null ? 1 : more.fade); gl.uniform2f(C.u.uTexel, 1 / w, 1 / h);
      quad(null, w, h); gl.enable(gl.DEPTH_TEST);
    }
    gl.bindVertexArray(null);
  }
  /* world point to screen pixels (CSS), or null when behind the camera */
  function project(cam, p) { if (!cam.VP) return null; const r = G.M4.xf(cam.VP, p); if (r[3] <= .1) return null; return [(r[0] * .5 + .5) * cam.w, (1 - (r[1] * .5 + .5)) * cam.h, r[3]]; }
  return { init, mesh, instances, instanced, carMesh, skinMesh, setAtlas, bakeLight, frame, project, adjust, setQuality, inView, resetShadows() { far.age = 1e9; far.queue = null; }, get gl() { return gl; }, get post() { return post; }, get samples() { return samples; }, get scale() { return scale; }, get lite() { return lite; }, TG };
})();
