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
  const TG = { w: 0, h: 0, ms: null, scene: null, bloom: [], ao: null, ao2: null, refl: null, shaft: null, eye: null };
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
#ifdef SKIN
flat out vec4 vG,vH;
#endif
void main(){
 vMat=int(aN.w*127.+.5);vF=vec4(0.);
#ifdef SKIN
 int row=int(aRow+.5),b0=int(aB.x+.5)*3,b1=int(aB.y+.5)*3,rg=vMat;float w=aB.z/255.;
 vec4 r0=mix(texelFetch(uBones,ivec2(b1,row),0),texelFetch(uBones,ivec2(b0,row),0),w),r1=mix(texelFetch(uBones,ivec2(b1+1,row),0),texelFetch(uBones,ivec2(b0+1,row),0),w),r2=mix(texelFetch(uBones,ivec2(b1+2,row),0),texelFetch(uBones,ivec2(b0+2,row),0),w);
 vec4 p=vec4(aP,1.);vW=vec3(dot(r0,p),dot(r1,p),dot(r2,p));vN=vec3(dot(r0.xyz,aN.xyz),dot(r1.xyz,aN.xyz),dot(r2.xyz,aN.xyz));vR=aP;
 if(b0==b1&&rg==0&&(b0==18||b0==27)){int fm=int(texelFetch(uBones,ivec2(57,row),0).z+.5);if((fm&(b0==18?1:2))!=0)vW=vec3(0.,-40.,0.);} /* open hands go away when closed ones are drawn */
 vec3 k=aK.rgb*aK.rgb;vec4 c=rg<8?texelFetch(uBones,ivec2(48+rg,row),0):vec4(k,0.);
 float em=0.;int m=12;
 if(rg==0)m=13;else if(rg==3||rg==4)m=31;else if(rg==5)m=32;else if(rg==8){c.rgb=vec3(.80,.78,.74);m=33;}else if(rg==9){c.rgb=vec3(.010,.008,.008);m=33;}
 else if(rg==10){c=texelFetch(uBones,ivec2(48,row),0);c.rgb=c.rgb*vec3(.78,.44,.42)+vec3(.02,.0,.0);m=13;}else if(rg==12){em=1.;m=27;}else if(rg==13)m=11;else if(rg==14)m=9;
 if(rg<8&&c.a>.5)m=int(c.a+.5);
 vC=vec4(c.rgb,em);vMat=m;vec4 q8=texelFetch(uBones,ivec2(56,row),0),q9=texelFetch(uBones,ivec2(57,row),0);
 vF=vec4(float(rg),q9.x,q9.y,q8.w);vG=vec4(texelFetch(uBones,ivec2(53,row),0).rgb,q8.x);vH=vec4(texelFetch(uBones,ivec2(55,row),0).rgb,q8.y+q8.z*16.);
#else
 vec4 col=aC;vec3 pos=aP,nor=aN.xyz;vR=aP;
#ifdef CAR
 float cy=cos(iP.w),sy=sin(iP.w);
 if(vMat==30){vec3 wc=vec3(sign(aP.x)*uWheel.x,uWheel.y,sign(aP.z)*uWheel.z);vec3 q=pos-wc;float a=iX.z,ca=cos(a),sa=sin(a);q.yz=vec2(ca*q.y-sa*q.z,sa*q.y+ca*q.z);nor.yz=vec2(ca*nor.y-sa*nor.z,sa*nor.y+ca*nor.z);
  if(aP.z>0.){float s=iX.w,cs=cos(s),sn=sin(s);q.xz=vec2(cs*q.x+sn*q.z,-sn*q.x+cs*q.z);nor.xz=vec2(cs*nor.x+sn*nor.z,-sn*nor.x+cs*nor.z);}pos=wc+q;}
 else pos.y+=-pos.z*iX.x+pos.x*iX.y;
 vW=vec3(cy*pos.x+sy*pos.z+iP.x,pos.y+iP.y,-sy*pos.x+cy*pos.z+iP.z);vN=vec3(cy*nor.x+sy*nor.z,nor.y,-sy*nor.x+cy*nor.z);
 if(vMat==29)col.rgb*=iC.rgb;vF=vec4(iC.w,sy,cy,fract(dot(iC.rgb,vec3(13.1,7.7,3.3))));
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
#ifdef SKIN
flat in vec4 vG,vH;uniform vec4 uFace[8];uniform vec4 uPrint[8];
#endif
uniform sampler2DArray uAlb,uNrm;uniform sampler2D uLM,uAtlas,uDet;
uniform vec3 uCam,uSun,uSunC,uSky,uGnd,uHor,uZen,uFog,uHP,uHD,uHC;uniform vec4 uP0,uP1,uP2,uLMx;uniform vec4 uCar[4];
#ifndef REFL
uniform sampler2DShadow uS0,uS1;uniform sampler2D uRefl;uniform mediump samplerCube uEnv;uniform mat4 uL0,uL1;uniform vec4 uLamp[8];uniform vec3 uLampC[8];uniform vec4 uContact[8];uniform vec4 uRes;
#endif
/* uP0 = night, wet, rain, time   uP1 = fog, shadows (or the clip height in mirrors), headlight, post
   uP2 = cloud shadows, street reflections on, haze glow, wind   uRes = 1/w, 1/h, mirror on, storm */
const float TS[32]=float[32](1.,${tileList()});
const float NS[32]=float[32](0.,${bumpList()});
float h11(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 h13(float p){vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
vec3 dec(vec4 t){vec3 c=t.rgb/max(t.a,.02);return c*c*(c*.305+.695);}
vec3 skyEnv(vec3 d){float y=max(d.y,0.);vec3 c=mix(uHor,uZen,sqrt(y));float s=max(dot(d,uSun),0.);c+=uSunC*(pow(s,18.)*.16+pow(s,220.)*1.6)*(1.-uP0.x*.7)*(1.-uP0.z);
 float b=.05+.20*h11(vec2(floor(atan(d.z,d.x)*9.),4.));vec3 g=mix(uFog*.42,uGnd*.8,.35);return mix(mix(g*.55,c*.30+uFog*.18,smoothstep(-.25,.03,d.y)),c,smoothstep(b-.03,b+.03,d.y));}
/* the air: thick near the street, thin above the roofs, glowing toward the sun */
vec3 haze(vec3 c,vec3 w,vec3 d,float dist){
 float h0=max(uCam.y,0.)*.042,h1=max(w.y,0.)*.042,dy=h1-h0;float k=abs(dy)<.004?exp(-h0):(exp(-h0)-exp(-h1))/dy;
 float f=1.-exp(-pow(dist*uP1.x*mix(1.,k,.80),1.42));float s=max(dot(d,uSun),0.);
 vec3 fc=mix(uFog,uHor,smoothstep(0.,.28,d.y));fc+=uSunC*(s*s*s*.050+pow(s,16.)*.17)*uP2.z*(1.-uP0.x*.8);return mix(c,fc,clamp(f,0.,1.));}
/* what a shiny thing sees: the street around you, or a painted skyline when that is switched off */
#ifndef REFL
vec3 envAt(vec3 r,float rough){if(uP2.y>.5)return textureLod(uEnv,vec3(r.x,max(r.y,-.25),r.z),rough*5.5).rgb;return skyEnv(r);}
#endif
/* a room behind the glass. uv in metres along the pane; type 0 home, 1 shop, 2 office, 3 restaurant, 4 scooter showroom */
vec3 goods(vec2 q,float s,float lod){float ry=q.y*2.45,row=floor(ry),fy=fract(ry);if(row<0.||row>4.5)return vec3(-1.);float sx=q.x*2.6;
 vec3 fam=h13(floor(sx*.5)*3.1+row*17.+s*97.),it=h13(floor(sx)*5.3+row*31.+s*71.);vec3 c=mix(vec3(.42,.34,.24),it*it,.62)*mix(.55,1.15,fam.x);c=mix(vec3(dot(c,vec3(.33))),c,.66);
 float w=fract(sx*(2.+floor(fam.y*3.))),top=.42+.44*fam.z,m=step(fy,top)*mix(smoothstep(0.,.10,w)*smoothstep(1.,.90,w),.9,lod);float lab=mix(step(abs(fy/top-.52),.17),.35,lod);
 c=mix(vec3(.055,.050,.045),c*(.62+.40*fy/top)+lab*vec3(.16,.15,.13),m);return mix(c,vec3(.30,.28,.25),smoothstep(.90,.93,fy)*(1.-lod*.6));}
/* a scooter from the side, for the showroom floor: x along it, y up. a says how solid it is there */
vec3 scoot(vec2 p,vec3 c,out float a){float r=min(length(p-vec2(-.48,.125)),length(p-vec2(.50,.125))),w=abs(r-.098)-.027,hub=r-.040;vec2 b=abs(p-vec2(-.04,.175))-vec2(.33,.030);float dk=max(b.x,b.y);
 vec2 q=p-vec2(.47,.17),e=vec2(-.16,.90);float h=clamp(dot(q,e)/dot(e,e),0.,1.),st=length(q-e*h)-.024,br=max(abs(p.x-.295)-.055,abs(p.y-1.075)-.026),fk=length(p-vec2(.50,.125)-clamp(dot(p-vec2(.50,.125),vec2(-.03,.16))/.0265,0.,1.)*vec2(-.03,.16))-.022,ml=max(abs(p.x+.52)-.12,abs(p.y-.262+abs(p.x+.52)*.35)-.012);
 float m=min(min(w,hub),min(min(dk,st),min(min(br,fk),ml)));a=smoothstep(.006,-.004,m);vec3 k=vec3(.018);if(hub<0.)k=c;if(st<0.&&h>.05)k=mix(vec3(.03),c,step(abs(fract(h*1.02)-.5),.42)*step(.0,-st-.008));if(dk<0.)k=mix(vec3(.03),c*.8,step(p.y,.158));return k;}
vec3 room(vec2 uv,vec3 d,vec3 N,float type,float seed,out float lit){
 vec3 Tn=vec3(N.z,0.,-N.x);vec3 r=vec3(dot(d,Tn),d.y,max(-dot(d,N),.03));bool rid=type>3.5,eat=type>2.5&&!rid,shop=eat||rid||type>.5&&type<1.5,off=type>1.5&&!eat&&!rid;
 vec3 R=shop?vec3(5.6,3.1,6.):off?vec3(3.6,2.9,4.6):vec3(3.4,2.65,3.7);vec2 cell=floor(uv/R.xy);vec3 h=h13(dot(cell,vec2(17.3,91.7))+seed*713.+type*31.);float lod=smoothstep(12.,34.,length(vW-uCam));
 vec3 p=vec3(uv-cell*R.xy,0.);if(!shop)p.y=min(p.y+.92,R.y-.02);
 float on=shop?1.:off?step(.42,h.x):step(.46,h.x);lit=on;
 vec3 t3=(step(0.,r)*R-p)/(r+(step(0.,r)*2.-1.)*1e-4);float t=min(t3.x,min(t3.y,t3.z));vec3 q=p+r*t;
 vec3 wall=shop?mix(vec3(.60,.52,.40),vec3(.50,.55,.56),h.y):off?vec3(.60,.61,.60):mix(vec3(.56,.44,.32),vec3(.44,.49,.52),h.y)*(.7+.5*h.z);
 vec3 c;float br=1.;vec3 gl=vec3(0.);
 if(t==t3.y){if(r.y>0.){c=wall*.95;if(shop||off){vec2 g=abs(fract(q.xz*(off?vec2(.42,.42):vec2(.36,.30)))-.5);gl+=vec3(1.,.97,.90)*step(g.x,off?.20:.30)*step(g.y,off?.30:.06)*(off?1.5:2.6);}}
  else{float ck=mod(floor(q.x*2.2)+floor(q.z*2.2),2.);c=eat?mix(vec3(.30,.11,.08),vec3(.46,.42,.36),ck):shop?vec3(.36)*(.85+.25*ck):off?vec3(.12,.13,.15):vec3(.20,.12,.07)*(.8+.3*step(.5,fract(q.x*5.)));br=.8;}}
 else if(t==t3.z){c=wall;
  if(eat){c=q.y<1.25?vec3(.34,.33,.32)*(.7+.4*step(.06,fract(q.x*1.6))):vec3(.42,.40,.37)*(.86+.14*step(.05,fract(q.x*4.))*step(.05,fract(q.y*4.)));gl+=vec3(1.,.55,.22)*.35*smoothstep(.9,0.,length((q.xy-vec2(R.x*.3,1.5))*vec2(.8,1.4)));}
  else if(rid){c=vec3(.10,.11,.13)*(.8+.35*step(.03,fract(q.x*1.25))*step(.03,fract(q.y*1.25)));vec2 e=vec2(fract(q.x*.714)-.5,q.y-1.75);e.x*=1.4;float rr=length(e);c=mix(c,vec3(.02),smoothstep(.012,.0,abs(rr-.27)-.035));c=mix(c,vec3(.7,.95,.2)*.6,smoothstep(.02,.0,abs(rr-.13)-.012));gl+=vec3(.62,1.,.12)*(step(abs(q.y-2.55),.022)*2.2+.16*exp(-abs(q.y-2.55)*5.));}
  else if(shop){vec3 k=goods(q.xy-vec2(0.,.12),h.x,lod);c=k.x<0.?wall:k;}
  else{vec2 e=q.xy-vec2(R.x*(.28+.4*h.z),1.62),f=abs(e)-vec2(.36,.27);if(max(f.x,f.y)<0.){vec3 a1=h13(h.x*50.)*.6+.1,a2=h13(h.y*50.)*.6;c=mix(a1,a2,smoothstep(-.02,.02,e.y+.10*sin(e.x*7.+h.x*9.)));}else if(max(f.x,f.y)<.035)c=vec3(.07,.045,.03);
   if(off){c*=.92;vec2 b=abs(q.xy-vec2(R.x*.75,1.35))-vec2(.30,1.35);if(max(b.x,b.y)<0.)c=vec3(.20,.13,.08);}}br=.85;}
 else{c=wall*.80;if(rid){c=vec3(.10,.11,.13);gl+=vec3(.62,1.,.12)*(step(abs(q.y-2.55),.022)*2.+.14*exp(-abs(q.y-2.55)*5.));}else if(shop&&!eat){vec3 k=goods(q.zy-vec2(0.,.12),h.z,lod);if(k.x>=0.)c=k*.9;}else if(eat){vec2 e=vec2(fract(q.z*.55)-.5,q.y-1.75),f=abs(e*vec2(1.8,1.))-vec2(.42,.34);if(max(f.x,f.y)<0.)c=h13(floor(q.z*.55)+h.x*9.)*.45+.08;c*=q.y<1.1?.62:1.;}br=.9;}
 float zf=eat?3.3:shop?3.4:off?2.0:2.1;vec3 f=p+r*(zf/r.z);
 if(rid){for(int k=1;k>=0;k--){float zz=k>0?4.1:1.75,tt=zz/r.z;if(tt<t){vec3 a=p+r*tt;float bx=a.x/2.8+(k>0?.5:0.),id=floor(bx)+cell.x*2.+float(k)*7.;vec2 e=vec2((fract(bx)-.5)*2.8,a.y);vec3 hc=h13(id*3.7+seed*31.);if(hc.y>.5)e.x=-e.x;
   if(e.y<.34&&abs(e.x)<.92){c=vec3(.52,.53,.55)*(e.y>.325?1.6:.55+.6*e.y);br=.9;gl=vec3(.62,1.,.12)*step(abs(e.y-.30),.010)*1.6;}
   else{float al;vec3 pc=hc.x<.25?vec3(.95,.16,.06):hc.x<.45?vec3(.10,.55,.95):hc.x<.65?vec3(.62,.95,.10):hc.x<.82?vec3(.85,.86,.88):vec3(.90,.10,.55);vec3 sc=scoot(e-vec2(0.,.34),pc,al);c=mix(c,sc*1.5,al);gl*=1.-al;br=mix(br,1.1,al);}}}}
 else if(zf/r.z<t){float x=f.x-R.x*(.25+.5*h.z);
  if(shop){if(f.y<1.04){c=(eat?h13(h.x*13.+3.)*.30+.08:vec3(.20,.13,.085))*(f.y>.97?1.9:.85+.15*step(.04,fract(f.x*1.5)));br=.85;gl=vec3(0.);}
   else if(eat&&f.y>2.02&&f.y<2.62&&abs(f.x-R.x*.5)<R.x*.40){vec2 g=vec2(fract((f.x-R.x*.1)/(R.x*.8)*3.),(f.y-2.02)/.60);float fr=step(.03,g.x)*step(g.x,.97)*step(.06,g.y)*step(g.y,.94);float tx=step(.12,g.x)*step(g.x,.55+.3*h11(vec2(floor(g.y*9.),h.y)))*step(.45,fract(g.y*9.))*step(g.y,.80);vec3 mb=mix(vec3(.13,.11,.10),vec3(1.,.90,.70),max(tx*.75,step(.84,g.y)));c=vec3(.02);gl=mb*fr*1.15;}
   else{float hd=length(vec2(x,(f.y-1.63)*.86))-.108,bd=max(abs(x)-.215+max(f.y-1.38,0.)*1.0,f.y-1.50);if(min(hd,bd)<0.){c=hd<0.?vec3(.17,.10,.07):h13(h.x*31.)*.30+.05;br=.85;gl=vec3(0.);}}}
  else if(off){float wx=fract(f.x*.62)-.5;if(f.y<1.18){c=vec3(.26,.28,.31)*(f.y>1.12?1.3:.9);br=.8;gl=vec3(0.);}else if(f.y<1.52&&abs(wx)<.20&&h.y>.3){c=vec3(.02);gl=vec3(.25,.45,.70)*.8*step(abs(wx),.18)*step(1.20,f.y);}}
  else{float w=abs(x);if(f.y<.74+.14*step(.66,w)&&w<.98){c=h13(h.y*41.)*.30+.05;c=mix(vec3(dot(c,vec3(.33))),c,.6)*(.8+.25*smoothstep(.3,.74,f.y));br=.75;gl=vec3(0.);}
   else if(h.y>.70){float hd=length(vec2(x+.2,(f.y-1.24)*.9))-.105,bd=max(abs(x+.2)-.20,f.y-1.10);if(min(hd,bd)<0.){c=vec3(.10,.065,.05);br=.7;gl=vec3(0.);}}}}
 if(eat){float z1=1.35,t1=z1/r.z;if(t1<min(t,zf/r.z)){vec3 a=p+r*t1;float x=fract(a.x/1.9+h.x)-.5;x*=1.9;if(a.y<.78&&a.y>.73&&abs(x)<.42||a.y<.73&&abs(x)<.03){c=vec3(.24,.15,.09);br=.9;gl=vec3(0.);}else if(a.y<.95&&abs(abs(x)-.62)<.16){c=vec3(.10,.03,.025);br=.9;gl=vec3(0.);}}
  float z2=2.2,t2=z2/r.z;if(t2<t){vec3 a=p+r*t2;vec2 e=vec2(fract(a.x*.72)-.5,(a.y-2.35)*.72);float l=length(e);gl+=vec3(1.,.72,.38)*(smoothstep(.10,.06,l)*2.2+exp(-l*9.)*.35);}}
 if(rid&&t==t3.y&&r.y<0.){c=vec3(.42,.43,.45);gl+=vec3(.62,1.,.12)*.05*exp(-q.z*.5);}
 vec3 lc=eat?vec3(1.,.80,.56):rid?vec3(.94,.98,1.):shop?vec3(1.,.94,.82):off?vec3(.84,.94,1.):mix(vec3(1.,.66,.34),vec3(1.,.82,.60),h.z);
 if(type<.5&&h.y>.80){lc=vec3(.36,.55,1.)*(.7+.5*sin(uP0.w*9.+h.x*40.)*sin(uP0.w*3.7+h.z*9.));}
 /* one lamp in a home, ceiling light everywhere else */
 vec3 pt=zf/r.z<t?f:q;float fall=type<.5?1.5*exp(-length(pt-vec3(R.x*(.2+.6*h.x),1.7,R.z*.7))*.62):exp(-t*.085);
 vec3 inside=c*br*fall*lc*on*mix(.74,1.,uP0.x)+gl*on*lc*mix(.62,.85,uP0.x)+c*uSky*.15*(1.-uP0.x)*exp(-t*.12);
 if(type<.5){float cu=h.x>.72?1.:step(.30+.16*h.y,abs(uv.x/1.3-.5));vec3 cc=mix(vec3(.58,.52,.42),h13(h.z*77.)*.6+.1,.35);float fo=.80+.2*sin(uv.x*46.);inside=mix(inside,cc*fo*(uSky*.38*(1.-uP0.x)+lc*on*.30*mix(.2,1.,uP0.x)),cu);}
 else if(off&&h.z>.55){float y0=R.y-.35-1.3*fract(h.z*7.);if(p.y>y0){float sl=.7+.3*sin(uv.y*78.);inside=mix(inside,vec3(.52,.51,.47)*sl*(uSky*.34*(1.-uP0.x)+lc*on*.26),.92);}}
 return inside;}
#ifdef SKIN
/* clothes and faces: seams, buttons, prints, laces and features, drawn from where the point sits on the body at rest */
void dress(inout vec3 base,inout float rough,inout float spec,inout float refl,float dist){
 int rg=int(vF.x+.5),top=int(vF.y+.5),lg=int(mod(vF.z,8.)+.5);vec3 p=vR;float ax=abs(p.x),px=min(fwidth(p.x)+fwidth(p.y)+fwidth(p.z),.03)+.0003,near=1.-smoothstep(9.,22.,dist);
 if(rg==0){if(p.y>1.562&&p.z>0.){vec2 u=vec2(.5+p.x*5.,(p.y-1.57)*3.84615);if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){int fc=int(vG.w+.5);vec4 r=uFace[fc&7];vec4 f=texture(uDet,mix(r.xy,r.zw,u));float k=smoothstep(.010,.050,p.z),s=(f.r-.502)*2.*k;
   base*=1.+s*(s<0.?.80:.50);base=mix(base,base*vec3(1.02,.56,.54)+vec3(.026,.006,.007),f.b*k);base=mix(base,vG.rgb*.8+.002,min(f.g*1.25,1.)*k*.94);rough=mix(rough,.30,f.b*k);spec+=.03*f.b*k;
   /* short beards, grown from the jaw line up */
   if((fc&24)!=0){float n=h11(floor(p.xy*2100.)),z=smoothstep(-.01,.03,p.z),jaw=0.;float mo=length(vec2(p.x*.78,p.y-1.6215));if((fc&16)!=0){float side=smoothstep(.040,.056,ax)*smoothstep(1.692,1.660,p.y);jaw=max(side,smoothstep(1.632-ax*-.35,1.612-ax*-.35,p.y));jaw=max(jaw,smoothstep(.0035,.0,abs(p.y-1.6385-.004*smoothstep(.02,.0,ax)))*step(ax,.034));}
    else jaw=smoothstep(.0045,.0015,abs(mo-.0240))*step(ax,.030)+smoothstep(.018,.010,length(vec2(p.x,(p.y-1.592)*.9)));
    jaw*=smoothstep(.0148,.0178,length(vec2(p.x*.62,(p.y-1.6215)*1.45)))*z;base=mix(base,vG.rgb*.75+.003,clamp(jaw,0.,1.)*(.80+.20*n));rough=mix(rough,.8,jaw);}}}
  /* a barber's fade: hair thins out down the sides and back */
  if((int(vG.w+.5)&32)!=0&&p.y>1.60&&p.y<1.80&&p.z<.052){float n=h11(floor(vec2(atan(p.x,p.z)*190.,p.y*2300.))),e=smoothstep(1.632,1.712,p.y+(p.z<-.03?.010:0.))*smoothstep(.055,.036,p.z-max(p.y-1.70,0.)*.5)*step(.0,1.-step(ax,.060)*step(0.,p.z));base=mix(base,vG.rgb*.9+.002,e*(.55+.45*step(n,e*1.2)));}return;}
 if(rg==8){if(ax<.056&&p.y>1.66&&p.y<1.706&&p.z>.055){vec2 q=vec2(ax-.0306,p.y-1.6832);float r=length(q);vec3 ir=mix(vec3(.115,.052,.020),vec3(.018,.009,.005),smoothstep(.0044,.0062,r));base=r<.0062?ir:vec3(.50,.47,.44)*(1.-.45*smoothstep(.006,.0145,abs(q.x)));base=mix(base,vec3(.004),smoothstep(.0030,.0025,r));base*=1.-.62*smoothstep(.0005,.0068,q.y);}return;}
 if(top<1||near<=0.)return;
 if(rg==1&&p.y<1.53){
  float ht=top==3?.955:top==2?.930:.887,l=min(abs(p.y-ht-.020),abs(p.y-ht-.027));if(ax<.24&&top!=3)base*=1.-.30*near*smoothstep(.0011+px,.0011,l);
  if(top==1||top==4){float c=smoothstep(1.466,1.472,p.y)*step(ax,.12);base*=1.-.20*c*near;}
  if(top==5&&p.z>0.){base*=1.-.34*near*smoothstep(.0012+px,.0010,abs(ax-.0185))*step(p.y,1.47);float by=mod(p.y-.935,.078)-.039,b=length(vec2(p.x,by));base=mix(base,vec3(.62,.58,.50),near*smoothstep(.0056+px*.5,.0052,b)*step(p.y,1.47));vec2 q=abs(vec2(p.x-.086,p.y-1.292))-vec2(.036,.042);base*=1.-.32*near*smoothstep(.0012+px,.0010,abs(max(q.x,q.y)));}
  if(top==2&&p.z>0.){float y=p.y-.965,e=abs(ax-.062-.052*smoothstep(.155,.02,y));base*=1.-.34*near*step(0.,y)*step(y,.155)*smoothstep(.0016+px,.0012,e);base*=1.-.34*near*step(ax,.066)*smoothstep(.0016+px,.0012,abs(y-.155));}
  float w=vH.w;int pf=int(mod(w,16.)+.5),pb=int(w/16.);vec2 u=vec2(-1.);vec4 r=vec4(0.);if(p.z>.03&&pf>0){u=vec2(.5+p.x/.205,(p.y-1.165)/.205);r=uPrint[(pf-1)&7];}else if(p.z<-.03&&pb>0){u=vec2(.5-p.x/.265,(p.y-1.115)/.265);r=uPrint[(pb-1)&7];}
  if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){vec4 t=texture(uDet,mix(r.xy,r.zw,u));base=mix(base,dec(t)*.92,t.a*.95);}
  if(top==3){rough=.62;spec=.022;}}
 else if(rg==2){
  bool dn=lg==1||lg==3;if(dn){float f=smoothstep(.83,.66,p.y)*smoothstep(.40,.57,p.y)*smoothstep(-.02,.05,p.z)*smoothstep(.075,.0,abs(ax-.10));base=mix(base,base*1.55+.012,f*(lg==1?.85:.45));base*=.93+.14*step(.5,fract((p.x*.8+p.y+p.z*.8)*230.))*(1.-smoothstep(2.5,5.,dist));}
  float sd=abs(p.z+.004);if(ax>.135&&p.y<.92||ax>.115&&p.y<.60)base*=1.-.34*near*smoothstep(.0012+px,.0010,sd);
  if(vF.z>7.5&&ax>.105&&sd<.0135)base=vH.rgb;
  if(p.z>0.&&p.y>.80&&p.y<.945&&ax<.03)base*=1.-.30*near*smoothstep(.0014+px,.0010,abs(p.x-.012*smoothstep(.83,.80,p.y)));
  if(p.z>0.&&dn){float e=abs((ax-.105)*1.25+(p.y-.925)*-.05-pow(max(.932-p.y,0.)*3.1,2.)*.35);if(p.y>.835&&ax>.10)base*=1.-.34*near*smoothstep(.0016+px,.0012,e);}
  if(p.z<-.03&&p.y>.775&&p.y<.915){vec2 q=abs(vec2(ax-.083,p.y-.852))-vec2(.040,.046);float e=max(q.x,q.y+max(ax-.083,0.)*.0-(p.y<.822?(.045-abs(ax-.083))*-.35-.0:0.));base*=1.-.36*near*smoothstep(.0016+px,.0012,abs(e));if(e<0.)base*=1.05;}}
 else if(rg==3){float x=ax-.104;float ln=smoothstep(.020,.017,abs(x))*step(.026,p.z)*step(p.z,.108)*step(.050,p.y);base=mix(base,base*.70,ln);base=mix(base,mix(vec3(.72),base*.35,step(.45,dot(base,vec3(.33)))),ln*near*step(.42,fract(p.z*66.+abs(x)*9.)));
  base*=1.-.30*near*smoothstep(.0016+px,.0012,abs(p.z-.128-x*x*6.));if(abs(x)>.026&&p.y>.036&&p.y<.088){float t=(p.y-.036)/.052,c=t<.45?mix(-.030,.004,t/.45):t<.62?mix(.004,-.016,(t-.45)/.17):mix(-.016,.024,(t-.62)/.38);base=mix(base,vH.rgb,near*step(abs(p.z+.004-c),mix(.0035,.0105,smoothstep(.0,.55,t)*smoothstep(1.15,.75,t))));if(p.z<-.046)base=mix(base,vH.rgb,near);}rough=.5;}
}
#endif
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
 if(vW.y<uP1.y)discard;
#endif
 if(m==17){ // chain link: fades to a thin veil far away
  vec3 a=abs(n);float u=a.x>.5?vW.z:vW.x;vec2 q=vec2(u+vW.y,u-vW.y)*7.;vec2 w=fwidth(q),f=abs(fract(q)-.5);float d=min(f.x,f.y),ww=max(w.x,w.y);
  float cov=mix(smoothstep(.075+ww*.6,.075-ww*.6,d),.20,smoothstep(.25,.8,ww));if(cov<(ww>.45?h11(floor(gl_FragCoord.xy))*.6+.05:.45))discard;rough=.45;spec=.3;base*=.9;}
 else if(m==25){vec4 t=texture(uAtlas,vC.xy);if(t.a<.42||dot(g,V)<0.)discard;base=dec(t)*vC.z;if(em>0.){emis=base*em*mix(.18,1.9,uP0.x);rough=.5;}
#ifndef REFL
  else if(n.y>.9)rough=.85;
#endif
 }
 else if(m==34){vec4 t=texture(uDet,vC.xy);cover=t.a*vC.z;if(cover<.012)discard;base=dec(t);rough=mix(.92,.30,em);em=0.;}
 else if(m==35){vec2 uv=vW.xz;vec4 t=texture(uAlb,vec3(uv*TS[1],1.));float w=texture(uAlb,vec3(uv*.19,0.)).r*.5+texture(uAlb,vec3(uv*1.7,0.)).b*.5;w=smoothstep(.36,.55,w+.07-em*.16);base=mix(vec3(.066,.070,.078)*t.rgb*2.,vC.rgb*(.70+.60*t.r),w*.95);em=0.;
#ifndef REFL
  vec4 b=texture(uNrm,vec3(uv*TS[1],1.));vec2 q=(b.xy*2.-1.)*NS[1]*.7;n=normalize(n+vec3(q.x,0.,q.y));rough=b.z-.12*w;ao*=b.w;
#endif
 }
 else if(m==28){vec4 t=texture(uAtlas,vC.xy);float w=clamp(fwidth(vC.x)*180.,0.,1.);if(t.a<mix(.46,.26,w))discard;base=dec(t)*vF.yzw*1.05;ao=vC.z;rough=.75;spec=.03;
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
  rough=.13;spec=.085;refl=.92;float px=fwidth(p.z)+fwidth(p.y)+.0012;vec3 an=abs(g);
  float up=(p.y-yb)/(yt-yb);bool cab=p.y>yb+.015&&kind<2.5;bool glass=false;
  if(cab){float fz=mix(zc,zr,clamp(up,0.,1.)),bz=mix(ze,zb,clamp(up,0.,1.));
   if(p.z<fz-.07&&p.z>bz+.07&&up<.84&&ax>W*.28&&abs(p.z-d1)>.045&&(d2<-50.||abs(p.z-d2)>.045)&&an.x>.35)glass=true;
   if((p.z>=fz-.10||p.z<=bz+.10)&&up>.04&&up<.90&&ax<W*mix(.44,.335,clamp(up,0.,1.))&&an.x<.72)glass=true;
   if(!glass&&up<.86)base*=.9;}
  if(kind>2.5&&p.z>uCar[0].x&&p.y>yb&&p.y<yt&&((an.z>.35&&ax<W*.42)||(an.x>.5&&p.z<uCar[0].y)))glass=true;
  if(glass){base=vec3(.004,.005,.006);refl=1.;rough=.05;spec=.08;
#ifndef REFL
   if(dist<48.){vec3 w=-V,d=vec3(vF.z*w.x-vF.y*w.z,w.y,vF.y*w.x+vF.z*w.z);vec3 lo=vec3(-W*.41,yb-.55,min(ze,zb)-.02),hi=vec3(W*.41,yt+.02,max(zc,zr)+.02);vec3 tt=(step(0.,d)*(hi-lo)+lo-p)/(d+(step(0.,d)*2.-1.)*1e-4);float te=max(min(min(tt.x,tt.y),tt.z),0.);vec3 q=p+d*te;
    vec3 ic=q.y>yb+.02&&q.y<yt-.05?envAt(w,.24)*.34:uSky*.022+.002;float zh=d1+.12,yh=yb+.17,xh=W*.205,hit=0.;bool drv=(fl&16)>0;
    float t=(zh-p.z)/(abs(d.z)<.03?.03:d.z);vec3 s=p+d*t;if(t>0.&&t<te){float e=abs(abs(s.x)-xh);if(e<.125&&s.y<yh+.10&&s.y>yh-.10||e<.24&&s.y<yh-.08)hit=1.;if(drv&&s.x>0.&&(length((s.xy-vec2(xh,yh+.055))*vec2(1.,.80))<.098||e<.21&&s.y<yh-.045))hit=2.;}
    for(int i=0;i<2;i++){float xx=i==0?xh:-xh;t=(xx-p.x)/(abs(d.x)<.03?.03:d.x);s=p+d*t;if(t>0.&&t<te){vec2 u=vec2(s.z-zh,s.y-yh);if(abs(u.x+.05)<.075&&u.y<.12||abs(u.x+.02)<.13&&u.y<-.12)hit=max(hit,1.);if(drv&&i==0&&(length((u-vec2(.115,.055))*vec2(.92,.80))<.102||abs(u.x-.08)<.16&&u.y<-.045))hit=2.;}}
    if(hit>1.5)ic=(h13(vF.w*51.+3.)*.10+.012)*uSky*.8+vec3(.006,.004,.003);else if(hit>.5)ic=uSky*.028+.002;emis+=ic*.86;}
#endif
  }
  else{float sm=1.;if(p.y<yb&&an.x>.5&&p.y>uCar[2].z-.42){sm=min(sm,smoothstep(.004,.004+px,abs(p.z-d1)));if(d2>-50.)sm=min(sm,smoothstep(.004,.004+px,abs(p.z-d2)));sm=min(sm,smoothstep(.004,.004+px,abs(p.z-uCar[0].x+.18)));}
   if(g.y>.6&&p.z>zc)sm=min(sm,smoothstep(.004,.004+px,abs(ax-W*.40)));base*=mix(.18,1.,sm);
   if(an.x>.6&&abs(p.y-yb+.12)<.014&&(abs(p.z-d1-.16)<.085||(d2>-50.&&abs(p.z-d2-.16)<.085))){base=vec3(.55);spec=.5;}
   if(p.y<uCar[2].z-.36||(p.z>zf-.16&&p.y<hy-.12&&p.y>hy-.34&&ax<W*.36)){base=vec3(.016);refl=.12;rough=.6;}
   if(p.z>zf-.10&&abs(p.y-hy)<.035&&ax<W*.27){base=vec3(.03)+.12*step(.5,fract(p.y*42.));refl=.3;}
   if(kind>.5&&kind<1.5&&an.x>.4&&p.z<d1+.62&&p.z>(d2>-50.?d2:-1.2)-.35&&p.y<yb+.6&&p.y>.3)base=vec3(.72);
   if(kind>1.5&&kind<2.5&&an.x>.5&&abs(p.y-yb+.17)<.05){float ck=mod(floor(p.z*10.)+floor(p.y*20.),2.);base=mix(vec3(.02),vec3(.8),ck);}
   float hl=length(max(abs(vec2(ax-W*.355,p.y-hy))-vec2(W*.075,.040),0.))-.028;if(p.z>zf-.42&&hl<0.&&g.z>.12){vec2 hq=vec2(ax-W*.355,p.y-hy);float rr=min(length(hq-vec2(W*.035,0.)),length(hq+vec2(W*.045,0.)));float bulb=smoothstep(.034,.026,rr),rim=smoothstep(.008,.002,abs(rr-.036));base=mix(vec3(.05),vec3(.62,.66,.70),bulb*.8+rim*.7);refl=1.;rough=.06;spec=.10;emis=vec3(1.,.95,.84)*((fl&2)>0?5.5*(.35+.65*bulb):.03+.10*bulb)*smoothstep(.0,-.012,hl);}
   float tl=length(max(abs(vec2(ax-W*.375,p.y-ty))-vec2(W*.06,.040),0.))-.026;if(p.z<zk+.30&&tl<0.&&g.z<-.1){base=vec3(.22,.010,.008);refl=.5;emis=vec3(1.,.045,.02)*((fl&1)>0?4.6:(fl&2)>0?1.25:.04);}
  }
  float w1=length(vec2(p.z-wz,p.y-wr)),w2=length(vec2(p.z+wz,p.y-wr)),wa=min(w1,w2);if(wa<wr+.075&&ax>W*.30&&p.y<yb){base=vec3(.006);refl=0.;rough=1.;spec=0.;emis=vec3(0.);}
  float dirt=smoothstep(.62,.22,p.y)*.35;base=mix(base,vec3(.10,.09,.075),dirt*(glass?0.:1.));refl*=1.-dirt;}
 else if(m==30){rough=.8;if(base.r>.05){rough=.28;spec=.35;refl=.8;base*=.7;}}
 else if(m==9){rough=.24;spec=.05;refl=.42;}
 else if(m==10){base=min(base,vec3(.03));rough=.05;spec=.06;refl=1.;}
 else if(m==11){rough=.25;spec=.55;refl=1.;base*=.55;}
 else if(m==31){rough=.55;spec=.05;
#if defined(SKIN)&&!defined(REFL)
  dress(base,rough,spec,refl,dist);
#endif
 }
 else if(m==32){rough=.80;spec=.022;vec3 P=vR*330.;float s=h11(floor(P.xz)+floor(P.y*.35)*7.),k=1.-smoothstep(5.,14.,dist);base*=mix(1.,.60+.8*s,k);
#ifndef REFL
  vec4 b=texture(uNrm,vec3(vec2(vR.x+vR.z,vR.y)*5.,2.));n=normalize(n+vec3(b.x-.5,b.y-.5,b.x-.5)*1.1*k);ao*=mix(1.,b.w,.6);
#endif
 }
 else if(m==33){rough=.12;spec=.06;refl=.35;
#if defined(SKIN)&&!defined(REFL)
  dress(base,rough,spec,refl,dist);
#endif
 }
 else if(m>0&&m<25){
#if defined(SKIN)||defined(CAR)||defined(OBJ)
  vec3 P=vR,a=abs(normalize(cross(dFdx(vR),dFdy(vR))));vec3 Tn=vec3(1.,0.,0.),Bn=vec3(0.,1.,0.);vec2 uv;if(a.y>.65)uv=P.xz;else if(a.x>a.z)uv=P.zy;else uv=P.xy;
  float s=TS[m];
#ifdef SKIN
  float turn=0.;vec2 uv2=uv;if(m==12){float ax=abs(P.x),al=(ax-.176)*.613-(P.y-1.425)*.790,sd=(ax-.176)*.790+(P.y-1.425)*.613;if(al>.05&&sd>-.105&&P.y>.80){turn=smoothstep(.05,.14,al);uv2=vec2(al,a.z>a.x?sd:P.z);}else if(P.y<.86){turn=max(smoothstep(.15,.03,abs(P.y-.505)),smoothstep(.30,.15,P.y))*.85;uv2=vec2(P.y,a.z>a.x?P.x:P.z);}uv+=vF.w*vec2(3.7,1.9);uv2+=vF.w*vec2(1.3,2.9);}
#endif
  vec4 t=texture(uAlb,vec3(uv*s,float(m)));
#ifdef SKIN
  if(turn>.01)t=mix(t,texture(uAlb,vec3(uv2*s,float(m))),turn);
#endif
#ifndef REFL
  vec4 b=texture(uNrm,vec3(uv*s,float(m)));
#ifdef SKIN
  if(turn>.01)b=mix(b,texture(uNrm,vec3(uv2*s,float(m))).yxzw,turn);
#endif
  vec3 ta=normalize(cross(vec3(.01,1.,.02),n)),tb=cross(n,ta);vec2 q=(b.xy*2.-1.)*NS[m]*(1.-smoothstep(8.,26.,dist));n=normalize(n+ta*q.x+tb*q.y);rough=b.z;ao*=b.w;
#endif
  base*=t.rgb*2.;if(m==13){spec=.034;refl=.55;base*=1.10;}
#if defined(SKIN)&&!defined(REFL)
  dress(base,rough,spec,refl,dist);
#endif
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
#if defined(SKIN)&&!defined(REFL)
 L+=(uSky*.6+uHor*.5+vec3(.052,.052,.062)*uP0.x)*(.16+.30*max(dot(n,normalize(V+vec3(0.,.35,0.))),0.))*ao;
#endif
#ifdef REFL
 float sh=.75;
#else
 float sh=mix(shadow(vW,g),1.,uRes.w*.62);if(m==28)ndl=ndl*.62+.24;
 if(uP2.x>.01){vec2 q=(vW.xz+uSun.xz/max(uSun.y,.25)*60.)*.0024+uP2.w*vec2(.011,.005);float k=texture(uAlb,vec3(q,0.)).r*.72+texture(uAlb,vec3(q*3.1+.4,0.)).g*.28;sh*=1.-uP2.x*smoothstep(.47,.60,k);}
#endif
 if(m==13){vec3 wr=vec3(.34,.13,.07);float nd=dot(n,uSun);vec3 df=clamp((nd+wr)/(1.+wr),0.,1.);
#ifndef REFL
  df*=vec3(mix(sh,sqrt(sh),.55),sh,sh*(.75+.25*sh));
#endif
  L+=uSunC*df;}else L+=uSunC*ndl*sh;
 L+=uSunC*uSun.y*.055*(1.-n.y)*(.4+.6*sh);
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
 if(refl>0.){vec3 r=reflect(-V,n);vec3 ev=envAt(r,rough);if(uP2.y<.5)ev+=lm*.35*smoothstep(-.1,.6,r.y);float F=clamp(spec+(1.-spec)*fr*(1.-rough*.5),0.,1.);if(m==10||m==26||(m==29&&base.r<.02))F=max(F,.10);if(m==11)F=.62+.38*fr;c=mix(c,ev,F*refl);}
 if(m==12||m==13||m==32||m==14){float rim=pow(1.-nv,3.);c+=base*rim*(uSky*.55+uSunC*sh*.5*max(dot(-V,uSun),0.));}
 if(m==28||m==14)c+=base*uSunC*sh*pow(max(dot(-V,uSun),0.),3.)*.55;
 /* dark soft patches under cars and the player */
 if(vW.y<.45&&g.y>.8&&dist<36.){float oc=0.;for(int j=0;j<8;j++){vec2 d=(vW.xz-uContact[j].xy)*uContact[j].zw;oc=max(oc,1.-smoothstep(.10,1.,dot(d,d)));}c*=1.-oc*.58*(1.-smoothstep(24.,36.,dist));}
 /* wet ground */
 float wet=uP0.y;
 if(wet>.01&&g.y>.88&&vW.y<.4&&(m==1||m==3||m==24||(m==25&&em<=0.)||m==8||m==0||m==34||m==35)){
  vec4 q=texture(uAlb,vec3(vW.xz*.043,0.));float pud=smoothstep(.50,.63,q.r*.62+q.g*.38+(wet-.5)*.16);pud*=m==1?1.:.55;float dmp=clamp(wet*(.42+.75*pud),0.,1.);
  vec3 wn=normalize(mix(n,vec3(0.,1.,0.),.55+.45*pud));
  if(uP0.z>.05){vec2 rp=vW.xz*5.5;vec2 id=floor(rp);vec2 hh=vec2(h11(id),h11(id+7.7));float ph=fract(uP0.w*(1.1+hh.x*.6)+hh.y);vec2 f=fract(rp)-.25-hh*.5;float rd=length(f);float rg=sin((rd-ph*.45)*44.)*smoothstep(.09,.0,abs(rd-ph*.45))*(1.-ph);wn.xz+=f/max(rd,.02)*rg*.16*uP0.z*(1.-smoothstep(9.,20.,dist));}
  wn=normalize(wn);float nvw=max(dot(wn,V),0.);float F=.035+.965*pow(1.-nvw,4.6);vec3 rr=reflect(-V,wn);rr.y=abs(rr.y);vec3 mir;
  if(uRes.z>.5){vec2 su=gl_FragCoord.xy*uRes.xy+wn.xz*vec2(.11,.16)*(.35+1.2*(1.-pud));float lod=mix(3.6,.6,pud);float st=mix(.055,.008,pud);
   mir=textureLod(uRefl,su,lod).rgb*.4+textureLod(uRefl,su+vec2(0.,st*.7),lod).rgb*.25+textureLod(uRefl,su-vec2(0.,st*.7),lod).rgb*.25+textureLod(uRefl,su+vec2(0.,st*1.8),lod+.7).rgb*.10;}
  else mir=envAt(rr,.12)*.85;
  float k=clamp(F*mix(.75,1.35,pud)+.055*N,0.,.92)*dmp;c*=1.-.46*dmp;c=mix(c,mir,k);c+=uSunC*pow(max(dot(rr,uSun),0.),240.)*sh*dmp*1.6;}
#else
 if(refl>0.){float F=.10+.5*pow(1.-nv,4.);c=mix(c,mix(uHor,uZen,.4),F*refl);}
#endif
 c+=emis;
 c=haze(c,vW,-V,dist);
 if(m==34){if(uP1.w<.5)c=pow(c/(1.+c*.8),vec3(1./2.2));o=vec4(min(c,vec3(60.))*cover,cover);return;}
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
 int row=int(aRow+.5),b0=int(aB.x+.5)*3;vec4 q=vec4(p,1.);p=vec3(dot(texelFetch(uBones,ivec2(b0,row),0),q),dot(texelFetch(uBones,ivec2(b0+1,row),0),q),dot(texelFetch(uBones,ivec2(b0+2,row),0),q));if((b0==18||b0==27)&&int(aB.y+.5)*3==b0&&m==0&&(int(texelFetch(uBones,ivec2(57,row),0).z+.5)&(b0==18?1:2))!=0)p=vec3(0.,-40.,0.);vU.z=0.;m=0;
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
vec4 nz(vec2 p){return texture(uAlb,vec3(p,0.));}
vec4 nl(vec2 p){return textureLod(uAlb,vec3(p,0.),.6);}
/* how much cloud there is at a spot on the cloud sheet */
float cden(vec2 p){vec4 a=nz(p*.043+.13),b=nz(p*.171+.51),c=nz(p*.63+.27);return a.r*.46+a.b*.36+a.g*.18+(b.b-.5)*.30+(c.b-.5)*.12;}
void main(){vec4 a=uInv*vec4(vP,1.,1.);vec3 d=normalize(a.xyz/a.w-uCam);float N=uP0.x,day=1.-N;
 float y=max(d.y,0.);vec3 c=mix(uHor,uZen,1.-exp(-y*3.1));vec3 S=uSunV;float s=max(dot(d,S),0.),low=smoothstep(.45,.0,S.y);
 /* the sky glows around the sun, and wide along the horizon when it is low */
 c+=uSunC*(pow(s,5.)*.085+pow(s,28.)*.13+pow(s,260.)*.55)*(1.-N*.92)*(1.-uCloud*.85);
 c+=uSunC*vec3(1.,.55,.30)*low*day*exp(-y*7.)*pow(max(dot(normalize(d.xz+1e-4),normalize(S.xz+1e-4)),0.)*.5+.5,3.)*.30*(1.-uCloud*.8);
 float disc=smoothstep(.99935,.99955,s);c+=uSunC*disc*26.*day*(1.-uCloud);
 vec3 M=normalize(vec3(-S.x,abs(S.y)*.7+.3,-S.z));float m=max(dot(d,M),0.);float md=smoothstep(.99972,.99984,m);vec2 mc=(d-M).xy*90.;c+=vec3(.86,.90,1.)*(md*(2.4+1.3*sin(mc.x*3.)*sin(mc.y*4.+1.))+pow(m,90.)*.06+pow(m,900.)*.22)*N*(1.-uCloud*.8);
 if(N>.55&&d.y>.02){vec3 q=d*150.;vec3 id=floor(q);float st=h3(id);if(st>.988){vec3 f=fract(q)-.5;float b=smoothstep(.20,.02,length(f));c+=vec3(.9,.93,1.)*b*(.35+1.3*fract(st*917.))*smoothstep(.55,1.,N)*smoothstep(.02,.3,d.y)*(1.-uCloud)*(.75+.25*sin(uP0.w*2.+st*900.));}}
 vec3 sunny=uSunC*.40+uHor*.34,shade=mix(uZen*.62+uHor*.36,vec3(.21,.225,.25),uCloud*.55);
 vec3 glow=vec3(1.,.62,.36)*.055*N;                       /* the city lights the clouds from below */
 sunny=mix(sunny,uZen*1.4+vec3(.03,.035,.055)+glow,N);shade=mix(shade,uZen*1.1+glow*1.5,N);
 if(d.y>.004){
  /* thin, high streaks, then a sheet of puffy clouds that is lit from the sun's side */
  float cu=sqrt(d.y*d.y*900.+61.)-d.y*30.;vec2 p=d.xz*cu*1.15,w=vec2(uP0.w*.010,uP0.w*.004);
  float ci=nz(vec2(p.x*.021+p.y*.012,p.y*.085-p.x*.03)*.8+w*.3).r;c=mix(c,mix(shade,sunny,.80),smoothstep(.50,.78,ci)*.34*smoothstep(.02,.25,d.y)*(1.-uCloud*.6));
  p+=w*6.;float th=mix(.600,.335,uCloud),e=cden(p),cov=smoothstep(th,th+.075,e);
  if(cov>.003){vec2 l=normalize(S.xz+1e-4)*mix(.55,1.5,low);float od=max(cden(p+l*.42)-th,0.)+max(cden(p+l*1.15)-th,0.)*1.3,body=max(e-th,0.);
   float lit=exp(-od*mix(6.5,4.2,low))*mix(1.,.72,smoothstep(.05,.30,body));lit=mix(lit,.35,uCloud*.7);
   vec3 cc=mix(shade,sunny,lit);cc+=uSunC*(pow(s,9.)*.75+pow(s,60.)*1.4)*exp(-body*16.)*day*(1.-uCloud*.9);
   float far=smoothstep(.02,.24,d.y);c=mix(c,mix(mix(uHor,uFog,.4),cc,mix(.35,1.,far)),cov*mix(.55,.96,far));}}
 if(d.y>-.02&&d.y<.40){
  /* big banks of cloud standing on the horizon */
  float A=atan(d.z,d.x)/6.283185+uP0.w*.00006,hh=nl(vec2(A*2.,.21)).r*.65+nl(vec2(A*5.,.63)).r*.35;hh=(smoothstep(.40,.64,hh)*.23+.015)*mix(.8,1.25,uCloud);
  vec2 q=vec2(A*3.,y*.95);float n=nl(q).b*.54+nl(q*3.+vec2(0.,.3)).b*.31+nl(q*9.+vec2(0.,.7)).b*.15,ed=hh-y+(n-.55)*.17,al=smoothstep(0.,.024,ed)*smoothstep(-.02,.02,d.y);
  if(al>.003){float sd=sign(sin(atan(S.z,S.x)-atan(d.z,d.x)));vec2 l=vec2(sd*.013,.030);float n2=nl(q+l).b*.54+nl((q+l)*3.+vec2(0.,.3)).b*.31+nl((q+l)*9.+vec2(0.,.7)).b*.15;
   float lit=clamp(.46+(n-n2)*2.6+(y/max(hh,.02)-.55)*.42,0.,1.);vec3 cc=mix(shade,sunny,lit*mix(1.,.5,uCloud));cc+=uSunC*pow(s,8.)*smoothstep(.045,0.,ed)*.8*day;
   c=mix(c,mix(cc,mix(uHor,uFog,.5),.22+.62*exp(-y*13.)),al*.94);}}
 c=mix(c,mix(uFog,uHor,.35),1.-smoothstep(-.03,.10,d.y));
 if(d.y<.30&&d.y>-.02){float an=atan(d.z,d.x);for(int i=0;i<3;i++){float L=float(i),k=(26.+L*13.);float a2=an*k+L*15.,id=floor(a2),f=fract(a2);float r=h11(vec2(id,L)),r2=h11(vec2(id,L+9.));
   float ht=.018+(.185-L*.052)*r*r*(.65+.35*sin(an*2.+L));float w=.40+.08*r2,e=abs(f-.5);if(r2>.72)ht+=.018*step(e,w*.6);if(r2>.9)ht+=.03*step(e,.03);
   if(d.y<ht&&e<w){vec3 b=mix(uFog,uZen,.22+.16*(2.-L))*(.88-.12*(2.-L)+.12*(r-.5))*(e>w*.55?.94:1.);b+=uSunC*.05*day*step(0.,(f-.5)*sin(atan(S.z,S.x)-an));
    if(N>.1){vec2 tl=vec2(f*(9.+floor(r2*5.)),d.y*230.);float on=step(.70,h11(floor(tl)+id*7.))*step(.35,fract(tl.x))*step(.42,fract(tl.y));b+=mix(vec3(1.,.66,.32),vec3(.62,.80,1.),step(.8,h11(floor(tl)+3.)))*on*N*.30;}
    c=mix(c,b,smoothstep(-.02,.03,d.y)*mix(.86,.55,uCloud)*mix(1.,.62,exp(-d.y*22.)));break;}}}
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
 if(uMode<.5){vec3 B=vec3(26.,14.,26.);vec3 v=vec3(1.6,-15.-3.*r.x,.9);vec3 p=r*B+v*uP0.w;p=mod(p-uCam+B*.5,B)-B*.5+uCam;vec3 d=normalize(v),t=normalize(cross(d,p-uCam));p+=d*k.y*.34+t*k.x*.0042;vA=.34*smoothstep(13.,4.,length(p.xz-uCam.xz))*smoothstep(1.2,3.4,length(p-uCam));gl_Position=uVP*vec4(p,1.);if(p.y<0.)gl_Position=vec4(2.);}
 else{float T=uP0.w*2.6+r.z*7.;float e=floor(T),f=fract(T);vec3 s=h(id*3.1+e*17.);vec2 B=vec2(24.);vec2 p=s.xy*B;p=mod(p-uCam.xz+B*.5,B)-B*.5+uCam.xz;float R=.012+.075*f;vec3 w=vec3(p.x+k.x*R,.19-.13*step(.5,s.z),p.y+k.y*R);vA=(1.-f)*.42*smoothstep(13.,5.,length(p-uCam.xz));gl_Position=uVP*vec4(w,1.);}}`;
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
  /* the average brightness of the picture, followed slowly like an eye getting used to the light */
  const FSE = `
precision highp float;uniform sampler2D uTex,uOld;uniform float uK;in vec2 vU;out vec4 o;
void main(){float s=0.,w=0.;for(int y=0;y<7;y++)for(int x=0;x<9;x++){vec2 u=(vec2(x,y)+.5)/vec2(9.,7.);vec3 c=min(texture(uTex,u).rgb,vec3(6.));float k=1.-.75*dot(u-.5,u-.5)*2.;s+=log(max(dot(c,vec3(.2126,.7152,.0722)),.004))*k;w+=k;}
 float l=exp(s/w),b=texture(uOld,vec2(.5)).r;if(!(b>0.)||uK>.99)b=l;float k=l>b?uK*2.2:uK;o=vec4(mix(b,l,min(k,1.)),0.,0.,1.);}`;
  /* sunlight streaming past buildings and trees: the bright sky smeared away from the sun */
  const FSX = `
precision highp float;uniform sampler2D uTex;uniform vec2 uSunP;uniform vec3 uC;in vec2 vU;out vec4 o;
void main(){vec2 d=(uSunP-vU);float L=length(d);d*=min(1.,.62/max(L,.001))/22.;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),s=0.,k=1.,t=0.;vec2 u=vU+d*j;
 for(int i=0;i<22;i++){vec4 c=texture(uTex,u);float sky=step(500.,c.a);s+=sky*min(dot(c.rgb,vec3(.3,.5,.2)),3.)*k;t+=k;k*=.955;u+=d;}
 float f=s/t;f*=f;o=vec4(uC*f*smoothstep(1.25,.05,L),1.);}`;
  const FSC = `
precision highp float;uniform sampler2D uScene,uBloom,uAO,uShaft,uEye;uniform float uBloomK,uExp,uT,uVig,uBlur,uAOk,uSat,uFade,uLens,uGray;uniform vec3 uTint,uTintH;uniform vec2 uTexel;uniform vec4 uFlare;in vec2 vU;out vec4 o;
/* film curve: straight in the middle, soft toe and shoulder */
vec3 film(vec3 x){const float m=.22,l0=.312,S0=.532,S1=.532,C2=2.13675;x=min(x,vec3(40.));vec3 w0=1.-smoothstep(0.,m,x),w2=step(m+l0,x),w1=1.-w0-w2;
 return m*pow(max(x,vec3(1e-5))/m,vec3(1.24))*w0+x*w1+(1.-(1.-S1)*exp(-C2*(x-S0)))*w2;}
float ring(vec2 p,vec2 c,float r,float w){float d=length((p-c)*vec2(uTexel.y/uTexel.x,1.));return smoothstep(r,r-w,d);}
void main(){vec2 q=vU-.5;float r2=dot(q,q);vec2 e=q*r2*(uLens+max(-uBlur,0.)*.05);vec3 c;c.g=texture(uScene,vU).g;if(r2>.05&&uLens>0.||uBlur<-.001){c.r=texture(uScene,vU-e).r;c.b=texture(uScene,vU+e*.6).b;}else c=texture(uScene,vU).rgb;
 if(uBlur>.001){float k=smoothstep(.05,.42,r2)*uBlur;if(k>.002){vec3 s=c;for(int i=1;i<7;i++)s+=texture(uScene,vU-q*k*float(i)*.022).rgb;c=mix(c,s/7.,smoothstep(0.,.03,k));}}
 float ao=uAOk>0.?mix(1.,texture(uAO,vU).r,uAOk):1.;float lum=max(c.r,max(c.g,c.b));c*=mix(ao,1.,smoothstep(1.2,3.,lum));
 c+=texture(uBloom,vU).rgb*uBloomK+texture(uShaft,vU).rgb;
 /* lens: a few faint ghosts and a wide streak when the sun is in the picture */
 if(uFlare.z>.001){vec2 p=uFlare.xy;float vis=0.;for(int i=0;i<5;i++)vis+=step(500.,texture(uScene,p+vec2(cos(float(i)*1.2566),sin(float(i)*1.2566))*vec2(uTexel.x/uTexel.y,1.)*.012).a);vis*=.2*uFlare.z;
  if(vis>.0){vec2 v=.5-p;vec3 f=vec3(0.);f+=vec3(.05,.10,.16)*ring(vU,p+v*.55,.035,.020);f+=vec3(.11,.06,.03)*ring(vU,p+v*1.35,.075,.045);f+=vec3(.03,.08,.07)*ring(vU,p+v*1.72,.028,.015);f+=vec3(.05,.03,.10)*ring(vU,p+v*2.25,.13,.05)*.6;
   vec2 a=(vU-p)*vec2(uTexel.y/uTexel.x,1.);float sl=exp(-abs(a.y)*95.)*exp(-abs(a.x)*2.1);f+=vec3(.75,.62,.50)*sl*.40;float an=atan(a.y,a.x),l=length(a);f+=vec3(1.,.82,.60)*(.5+.5*sin(an*12.+1.))*(.5+.5*sin(an*7.))*exp(-l*6.5)*.55;c+=f*vis;}}
 float eye=texture(uEye,vec2(.5)).r;c*=uExp*clamp(pow(.30/max(eye,.01),.42),.74,1.42);
 c=film(c);
 float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,uSat);c*=mix(uTint,uTintH,smoothstep(.10,.72,l));c=mix(vec3(l),c,1.-uGray);
 c=pow(clamp(c,0.,1.),vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.20);c*=1.-r2*uVig*.55;c+=(fract(sin(dot(gl_FragCoord.xy+uT*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.020*(1.-.5*l);c*=uFade;o=vec4(c,1.);}`;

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
    if (hdr) { PR.bright = program(VSQ, FSB); PR.up = program(VSQ, FSU); PR.comp = program(VSQ, FSC); PR.ao = program(VSQ, FSA); PR.aob = program(VSQ, FSAB); PR.eye = program(VSQ, FSE); PR.shaft = program(VSQ, FSX); }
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
  /* the street around you on the six sides of a small cube: car paint, glass and chrome mirror it. One side is redrawn each frame */
  const CB = { N: 64, fb: [], rb: null, tex: null, k: 0, fresh: true }, FACES = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]], TURN = [0, 4, 1, 5, 2, 0, 4, 1, 5, 3];
  function makeCube() {
    if (!hdr) return; CB.N = quality === 2 ? 96 : 64; const n = CB.N; CB.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, CB.tex); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, Math.floor(Math.log2(n)) + 1, gl.RGBA16F, n, n);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR); CB.rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, CB.rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, n, n);
    for (let i = 0; i < 6; i++) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, CB.tex, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, CB.rb); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); CB.fb.push(f); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); CB.fresh = true;
  }
  function cubePass(env, cam, world) {
    if (!CB.tex) makeCube(); if (!CB.tex) return false; const eye = [cam.focus[0], Math.max(1.4, cam.focus[1] + 1.3), cam.focus[2]], keep = planes.slice(), PM = G.M4.persp(Math.PI / 2, 1, .4, 420), list = CB.fresh ? [0, 1, 2, 3, 4, 5] : [TURN[CB.k++ % TURN.length]]; CB.fresh = false;
    bind(9, gl.TEXTURE_CUBE_MAP, null);
    for (const i of list) {
      const [d, u] = FACES[i], VP = G.M4.mul(PM, G.M4.look(eye, [eye[0] + d[0], eye[1] + d[1], eye[2] + d[2]], u)), c2 = { eye }, S = { st: [], inst: [], obj: [] }; setPlanes(VP); stamp++;
      for (const c of world) { if (Math.hypot(c.cx - eye[0], c.cz - eye[2]) > 130 || !inView(c.cx, 8, c.cz, c.r)) continue; S.st.push(c.mesh); for (const p of c.props) if (p.mirror || p.k === 'oak' || p.k === 'maple' || p.k === 'palm') S.inst.push(p.far); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, CB.fb[i]); gl.viewport(0, 0, CB.N, CB.N); gl.clearColor(env.fog[0], env.fog[1], env.fog[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); drawSet('r_', S, P => uniforms(P, env, c2, VP, ID, ID, -50, false)); gl.depthMask(false); skyPass(env, c2, VP, env.cloud); gl.depthMask(true);
    }
    planes.set(keep); stamp++; bind(9, gl.TEXTURE_CUBE_MAP, CB.tex); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); return true;
  }
  /* the picture atlas (signs, leaves, sprites) */
  let sprites = null;
  function setAtlas(canvas, names) {
    T.atlas = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, T.atlas); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 5); if (aniso) gl.texParameterf(gl.TEXTURE_2D, 0x84FE, aniso);
    sprites = new Float32Array(64); names.forEach((n, i) => sprites.set(G.tex.UV[n].slice(0, 4), i * 4));
  }
  /* the detail sheet: soft wear for streets and walls, faces, prints */
  const faceUV = new Float32Array(32), printUV = new Float32Array(32);
  function setDetail(canvas, D) {
    T.det = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, T.det); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 5); if (aniso) gl.texParameterf(gl.TEXTURE_2D, 0x84FE, aniso);
    for (let i = 0; i < 8; i++) { faceUV.set(D.UV['face' + i].slice(0, 4), i * 4); printUV.set(D.UV[D.PRINTS[i]].slice(0, 4), i * 4); }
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
  function setQuality(q) { if (CB.tex && q !== quality) { gl.deleteTexture(CB.tex); gl.deleteRenderbuffer(CB.rb); CB.fb.forEach(f => gl.deleteFramebuffer(f)); CB.fb = []; CB.tex = null; } scale = 1; frames = span = 0; lite = 0; quality = q; wantTargets = true; far.age = 1e9; }
  function tex(w, h, mip) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl.RGBA16F, w, h); linear(); if (mip) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t; }
  function target(w, h, depth, mip) {
    const t = tex(w, h, mip), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    let rb = null; if (depth) { rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); }
    const good = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null); return good ? { fb, tex: t, w, h, rb } : null;
  }
  function freeTargets() { const del = t => { if (!t) return; gl.deleteFramebuffer(t.fb); if (t.tex) gl.deleteTexture(t.tex); if (t.rb) gl.deleteRenderbuffer(t.rb); if (t.cb) gl.deleteRenderbuffer(t.cb); }; for (const k of ['ms', 'scene', 'ao', 'ao2', 'refl', 'shaft']) { del(TG[k]); TG[k] = null; } TG.bloom.forEach(del); TG.bloom = []; }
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
    TG.shaft = target(Math.max(8, w >> 2), Math.max(8, h >> 2), false); if (!TG.eye) { TG.eye = [target(1, 1, false), target(1, 1, false)]; eyeNew = true; }
    post = true;
  }
  let eyeNew = true, eyeT = 0;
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
    gl.uniform4f(u.uP0, env.night, env.wet || 0, env.rain || 0, env.t); gl.uniform4f(u.uP1, env.fogD, typeof on === 'number' ? on : on ? 1 : 0, env.hl || 0, post ? 1 : 0); if (u.uP2) gl.uniform4f(u.uP2, env.cs || 0, env.cube ? 1 : 0, env.haze == null ? 1 : env.haze, env.t); if (u.uEnv) { bind(9, gl.TEXTURE_CUBE_MAP, CB.tex || blankCube()); gl.uniform1i(u.uEnv, 9); } gl.uniform4f(u.uLMx, LM.x, LM.z, 1 / LM.w, 1 / LM.h);
    bind(2, gl.TEXTURE_2D_ARRAY, T.alb); gl.uniform1i(u.uAlb, 2); bind(5, gl.TEXTURE_2D, T.lm); gl.uniform1i(u.uLM, 5); bind(6, gl.TEXTURE_2D, T.atlas); gl.uniform1i(u.uAtlas, 6); if (u.uBones) { bind(8, gl.TEXTURE_2D, bonesTex); gl.uniform1i(u.uBones, 8); }
    if (u.uDet) { bind(10, gl.TEXTURE_2D, T.det); gl.uniform1i(u.uDet, 10); } if (u.uFace) { gl.uniform4fv(u.uFace, faceUV); gl.uniform4fv(u.uPrint, printUV); }
    if (u.uNrm) { bind(3, gl.TEXTURE_2D_ARRAY, T.nrm); gl.uniform1i(u.uNrm, 3); }
    if (u.uS0) { bind(0, gl.TEXTURE_2D, T.s0); gl.uniform1i(u.uS0, 0); bind(1, gl.TEXTURE_2D, far.tex ? T.s2 : T.s1); gl.uniform1i(u.uS1, 1); gl.uniformMatrix4fv(u.uL0, false, L0); gl.uniformMatrix4fv(u.uL1, false, L1 || L0); }
    if (u.uRefl) { bind(4, gl.TEXTURE_2D, TG.refl ? TG.refl.tex : T.lm); gl.uniform1i(u.uRefl, 4); }
    if (u.uRes) gl.uniform4f(u.uRes, 1 / TG.w, 1 / TG.h, mirror ? 1 : 0, env.cloud || 0);
    if (u.uLamp) { gl.uniform4fv(u.uLamp, env.lamps); gl.uniform3fv(u.uLampC, env.lampC); }
    if (u.uContact) gl.uniform4fv(u.uContact, contacts); if (u.uHP) { gl.uniform3fv(u.uHP, env.hp); gl.uniform3fv(u.uHD, env.hd); gl.uniform3fv(u.uHC, env.hc || [1, .95, .84]); }
    if (u.uMul) gl.uniform4f(u.uMul, 1, 1, 1, 1);
  }
  let blank = null; const blankCube = () => { if (blank) return blank; blank = gl.createTexture(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, blank); for (let i = 0; i < 6; i++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR); return blank; };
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
    const soft = [], mirror = post && TG.refl && !more.indoor && (env.wet || 0) > .05, lodD = quality === 2 ? 74 : 56;
    if (world) {
      const e = cam.eye, L = []; for (const c of world) { const d = Math.hypot(c.cx - e[0], c.cz - e[2]); if (d < 300 && inView(c.cx, 8, c.cz, c.r)) L.push([d, c]); } L.sort((a, b) => a[0] - b[0]);
      for (const [d, c] of L) { set.st.push(c.mesh); if (c.soft && d < 150) soft.push(c.soft); for (const p of c.props) { const near = d - c.r * .55 < lodD; if (!near && p.skipFar) continue; set.inst.push(near ? p.near : p.far); } if (mirror && d < 130) { rset.st.push(c.mesh); for (const p of c.props) if (p.mirror) rset.inst.push(p.far); } }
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
    env.cube = post && quality > 0 && lite < 2 && !more.indoor && !!world && cubePass(env, cam, world);
    if (mirror) {
      // the street seen upside down, for puddles
      const MM = G.M4.I(); MM[5] = -1; MM[13] = .05; const RV = G.M4.mul(VP, MM), q = TG.refl; bind(4, gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, q.fb); gl.viewport(0, 0, q.w, q.h); gl.clearColor(env.fog[0], env.fog[1], env.fog[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      drawSet('r_', rset, P => uniforms(P, env, cam, RV, L0, L1, .10, false)); gl.depthMask(false); skyPass(env, cam, RV, env.cloud);
      if (spr && spr.n) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); spritePass(spr.mirror == null ? spr.n : spr.mirror, RV, cam); gl.disable(gl.BLEND); }
      gl.depthMask(true); bind(4, gl.TEXTURE_2D, q.tex); gl.generateMipmap(gl.TEXTURE_2D); stamp++;
    }
    const sceneT = post ? (TG.ms || TG.scene) : null; gl.bindFramebuffer(gl.FRAMEBUFFER, sceneT ? sceneT.fb : null); gl.viewport(0, 0, w, h); const bg = more.bg || [0, 0, 0]; gl.clearColor(bg[0], bg[1], bg[2], 900); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawSet('m_', set, P => uniforms(P, env, cam, VP, L0, L1, shOn, mirror));
    if (more.soft) soft.push(...more.soft);
    if (soft.length) { // stains, cracks and grime, laid over the finished surfaces
      const P = PR.m_st; uniforms(P, env, cam, VP, L0, L1, shOn, mirror); gl.colorMask(true, true, true, false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1.5, -3); for (const m of soft) { gl.bindVertexArray(m.vao); elements(m); } gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthMask(true); gl.disable(gl.BLEND); gl.colorMask(true, true, true, true);
    }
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
      bloomPass(env);
      // where the sun is in the picture, for light shafts and lens flares
      const sv = env.sunVis, sp = sv && !more.indoor ? G.M4.xf(VP, [cam.eye[0] + sv[0] * 300, cam.eye[1] + sv[1] * 300, cam.eye[2] + sv[2] * 300]) : null, day = (1 - env.night) * (1 - (env.cloud || 0)) * G.smooth(-.02, .06, sv ? sv[1] : -1), su = sp && sp[3] > 0 ? [sp[0] * .5 + .5, sp[1] * .5 + .5] : null;
      const near = su ? G.smooth(1.1, .35, Math.max(Math.abs(su[0] - .5), Math.abs(su[1] - .5))) * day : 0, SH = TG.shaft, sc = env.sunC;
      if (SH) { const P = PR.shaft; gl.useProgram(P.p); bind(0, gl.TEXTURE_2D, TG.scene.tex); gl.uniform1i(P.u.uTex, 0); const k = near * (env.shafts == null ? .10 : env.shafts); gl.uniform2f(P.u.uSunP, su ? su[0] : .5, su ? su[1] : .5); gl.uniform3f(P.u.uC, sc[0] * k, sc[1] * k, sc[2] * k); if (k > .001) quad(SH, SH.w, SH.h); else { gl.bindFramebuffer(gl.FRAMEBUFFER, SH.fb); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); } }
      if (TG.eye) { const P = PR.eye, dt = G.clamp(t - eyeT, 0, .1); eyeT = t; TG.eye.reverse(); gl.useProgram(P.p); bind(0, gl.TEXTURE_2D, TG.scene.tex); gl.uniform1i(P.u.uTex, 0); bind(1, gl.TEXTURE_2D, TG.eye[1].tex); gl.uniform1i(P.u.uOld, 1); gl.uniform1f(P.u.uK, eyeNew ? 1 : 1 - Math.exp(-dt * .9)); eyeNew = false; quad(TG.eye[0], 1, 1); }
      const C = PR.comp; gl.useProgram(C.p); bind(0, gl.TEXTURE_2D, TG.scene.tex); gl.uniform1i(C.u.uScene, 0); bind(1, gl.TEXTURE_2D, TG.bloom[0].tex); gl.uniform1i(C.u.uBloom, 1); bind(4, gl.TEXTURE_2D, TG.ao2 ? TG.ao2.tex : TG.bloom[0].tex); gl.uniform1i(C.u.uAO, 4); bind(5, gl.TEXTURE_2D, SH ? SH.tex : TG.bloom[0].tex); gl.uniform1i(C.u.uShaft, 5); bind(7, gl.TEXTURE_2D, TG.eye[0].tex); gl.uniform1i(C.u.uEye, 7);
      gl.uniform1f(C.u.uAOk, TG.ao2 ? (env.aoK == null ? .85 : env.aoK) : 0); gl.uniform1f(C.u.uBloomK, env.bloom || .09); gl.uniform1f(C.u.uExp, env.exposure || 1); gl.uniform1f(C.u.uT, t % 100); gl.uniform1f(C.u.uVig, env.vig == null ? .62 : env.vig); gl.uniform1f(C.u.uBlur, more.blur || 0); gl.uniform1f(C.u.uSat, env.sat || 1); gl.uniform3fv(C.u.uTint, env.tint || [.96, 1, 1.04]); gl.uniform3fv(C.u.uTintH, env.tintH || [1.03, 1, .96]); gl.uniform1f(C.u.uFade, more.fade == null ? 1 : more.fade); gl.uniform2f(C.u.uTexel, 1 / w, 1 / h);
      gl.uniform1f(C.u.uLens, quality === 2 && lite < 1 ? .0045 : 0); gl.uniform1f(C.u.uGray, more.gray || 0); gl.uniform4f(C.u.uFlare, su ? su[0] : 0, su ? su[1] : 0, su && Math.abs(su[0] - .5) < .56 && Math.abs(su[1] - .5) < .56 ? day * (quality > 0 ? 1 : 0) * (env.flare == null ? 1 : env.flare) : 0, 0);
      quad(null, w, h); gl.enable(gl.DEPTH_TEST);
    }
    gl.bindVertexArray(null);
  }
  /* world point to screen pixels (CSS), or null when behind the camera */
  function project(cam, p) { if (!cam.VP) return null; const r = G.M4.xf(cam.VP, p); if (r[3] <= .1) return null; return [(r[0] * .5 + .5) * cam.w, (1 - (r[1] * .5 + .5)) * cam.h, r[3]]; }
  return { setDetail, init, mesh, instances, instanced, carMesh, skinMesh, setAtlas, bakeLight, frame, project, adjust, setQuality, inView, resetShadows() { far.age = 1e9; far.queue = null; eyeNew = true; CB.fresh = true; }, get gl() { return gl; }, get post() { return post; }, get samples() { return samples; }, get scale() { return scale; }, get lite() { return lite; }, TG };
})();
