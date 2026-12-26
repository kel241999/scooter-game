/* shaders: the programs that run on the graphics chip.
   Frame: shadow maps -> surfaces into a G-buffer -> ambient occlusion -> lighting (sun, sky, lamps, reflections, fog)
   -> glass and effects -> temporal anti-aliasing and upscaling -> bloom -> tone and grade. */
G.SH = (function () {
  const COM = `precision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DArray;precision highp sampler2DShadow;precision highp sampler2DArrayShadow;precision highp samplerCube;
#define PI 3.14159265
float sat(float x){return clamp(x,0.,1.);}vec3 sat3(vec3 x){return clamp(x,0.,1.);}float sq(float x){return x*x;}float p5(float x){float y=x*x;return y*y*x;}
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h3(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float ign(vec2 p,float f){p+=5.588238*f;return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec2 octE(vec3 n){n/=abs(n.x)+abs(n.y)+abs(n.z);vec2 e=n.y>=0.?n.xz:(1.-abs(n.zx))*vec2(n.x>=0.?1.:-1.,n.z>=0.?1.:-1.);return e*.5+.5;}
vec3 octD(vec2 e){e=e*2.-1.;vec3 n=vec3(e.x,1.-abs(e.x)-abs(e.y),e.y);float t=max(-n.y,0.);n.x+=n.x>=0.?-t:t;n.z+=n.z>=0.?-t:t;return normalize(n);}
`;
  /* 2D noise from the shared noise texture (value noise, one octave per fetch) */
  const NZ = `uniform sampler2D uNz;
float nz(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return textureLod(uNz,(i+f+.5)/256.,0.).r;}
#ifndef LITE
float nf(vec2 p){return nz(p)*.5+nz(p*2.03+17.)*.25+nz(p*4.01+41.)*.125+nz(p*8.05+7.)*.0625+.03;}
#else
float nf(vec2 p){return nz(p)*.54+nz(p*2.71+17.)*.32+.07;}
#endif
float n3(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);vec2 u=i.xz+vec2(37.,17.)*i.y+f.xz;vec2 r=textureLod(uNz,(u+.5)/256.,0.).rg;return mix(r.x,r.y,f.y);}
`;
  /* ---------- geometry ---------- */
  const ATTR = `layout(location=0)in vec3 aP;layout(location=1)in vec2 aU;layout(location=2)in vec3 aN;layout(location=3)in vec4 aC;layout(location=4)in vec4 aM;layout(location=12)in float aO;
#ifdef INST
layout(location=5)in vec4 iP;layout(location=6)in vec4 iC;
#endif
#ifdef RIGID
layout(location=5)in vec4 r0;layout(location=6)in vec4 r1;layout(location=7)in vec4 r2;layout(location=8)in vec4 iC;layout(location=9)in vec4 q0;layout(location=10)in vec4 q1;layout(location=11)in vec4 q2;
#endif
#ifdef SKIN
layout(location=5)in vec4 aJ;layout(location=6)in vec4 aW;layout(location=7)in float iS;uniform sampler2D uBones;
mat4 bone(int j,int row){int x=j*3;vec4 a=texelFetch(uBones,ivec2(x,row),0),b=texelFetch(uBones,ivec2(x+1,row),0),c=texelFetch(uBones,ivec2(x+2,row),0);return transpose(mat4(a,b,c,vec4(0.,0.,0.,1.)));}
mat4 skinM(int row){return bone(int(aJ.x+.5),row)*aW.x+bone(int(aJ.y+.5),row)*aW.y+bone(int(aJ.z+.5),row)*aW.z+bone(int(aJ.w+.5),row)*aW.w;}
#endif
#ifdef SKIN
/* the jaw hangs from a point below the ears: an open mouth takes the lower lip and the chin with it */
vec3 jaw(vec3 p,int row){if(p.y>1.612||p.y<1.50||p.z<.0||abs(p.x)>.085)return p;float o=texelFetch(uBones,ivec2(67,row),0).x;if(o<.3)return p;float k=smoothstep(1.6115,1.600,p.y)*smoothstep(1.50,1.55,p.y)*smoothstep(.085,.066,abs(p.x))*o*.0027;return p-vec3(0.,k*p.z,k*(1.630-p.y)*.6);}
#endif
uniform float uT;
#ifdef WIND
vec3 wind(vec3 w,float k){float t=uT*1.15,a=sin(t+w.x*.21+w.z*.17)*.6+sin(t*2.3+w.x*.53+w.z*.41)*.25,f=sin(t*5.1+w.x*3.1+w.y*2.7+w.z*2.9)*.35;return vec3(a*.055+f*.018,f*.012,a*.04-f*.018)*k;}
#endif
`;
  const XF = `
#ifdef INST
 float ic=cos(iP.w),is=sin(iP.w),ik=iC.w;mat3 R3=mat3(ic,0.,-is,0.,1.,0.,is,0.,ic);vec3 w=R3*(aP*ik)+iP.xyz;vec3 n=R3*aN;
#elif defined(RIGID)
 vec3 ap=aP;if(iC.a<-.5)ap+=vec3(sin(ap.y*7.3+ap.z*4.1),sin(ap.x*5.1+ap.z*3.7)-.9*smoothstep(.55,1.4,ap.y),sin(ap.x*6.1+ap.y*8.3))*.045;vec4 p4=vec4(ap,1.);vec3 w=vec3(dot(r0,p4),dot(r1,p4),dot(r2,p4)),n=vec3(dot(r0.xyz,aN),dot(r1.xyz,aN),dot(r2.xyz,aN));vec3 pw=vec3(dot(q0,p4),dot(q1,p4),dot(q2,p4));
#elif defined(SKIN)
 int row=int(iS+.5)*2;mat4 B=skinM(row);vec3 ap=jaw(aP,row),w=(B*vec4(ap,1.)).xyz,n=mat3(B)*aN;vec3 pw=(skinM(row+1)*vec4(ap,1.)).xyz;
#else
 vec3 w=aP,n=aN;
#endif
#ifdef WIND
 float wk=aM.y/255.*(1.+aP.y*.12);w+=wind(w,wk);
#endif
`;
  const VS = ATTR + `
uniform mat4 uVP,uVN,uPV;
out vec3 vW,vN;out vec4 vC;out vec2 vU;out vec3 vL;flat out vec4 vM;out float vE;
#ifdef SKIN
flat out float vR;
#endif
#ifdef DYN
out vec4 vA,vB;
#endif
void main(){` + XF + `
 vW=w;vN=n;vU=aU;vM=aM;vE=aC.a;vL=aP;
#ifdef PAINT
 if(abs(aM.x-PAINT)<.5){vec3 q=aN+vec3(aU,(aC.a-.5)*.01);
#ifdef INST
  vN=R3*q;
#elif defined(RIGID)
  vN=vec3(dot(r0.xyz,q),dot(r1.xyz,q),dot(r2.xyz,q));
#elif !defined(SKIN)
  vN=q;
#endif
  vU=abs(aN.y)>.7?aP.xz:abs(aN.x)>.7?aP.zy:aP.xy;vE=0.;}
#endif
vec3 c=aC.rgb*aC.rgb;
#ifdef INST
 if(aM.w<1.5)c*=iC.rgb;
#endif
#ifdef RIGID
 if(aM.w<1.5)c*=iC.rgb;vE=iC.a<-.5?iC.a:vE*iC.a;
#endif
#ifdef SKIN
 int slot=int(aM.y+.5);vec4 pal=texelFetch(uBones,ivec2(72+slot,row),0);c*=pal.rgb;vE*=pal.a;
#endif
 vC=vec4(c,aO);
#ifdef SKIN
 vR=float(row);
#endif
#ifdef DYN
 vA=uVN*vec4(w,1.);vB=uPV*vec4(pw,1.);
#endif
 gl_Position=uVP*vec4(w,1.);
}`;
  const GFS = NZ + `
in vec3 vW,vN;in vec4 vC;in vec2 vU;in vec3 vL;flat in vec4 vM;in float vE;
#ifdef DYN
in vec4 vA,vB;
#endif
layout(location=0)out vec4 g0;layout(location=1)out vec4 g1;layout(location=2)out vec4 g2;
#ifdef VEL
layout(location=3)out vec4 g3;
#endif
#ifdef SKIN
flat in float vR;uniform sampler2D uBones;
#endif
uniform sampler2DArray uTA,uTB,uTC;uniform sampler2D uRo;uniform vec4 uMT[NMAT2];uniform vec3 uCam,uDayC;uniform float uT,uNight,uWet,uRain,uFr,uFar,uMb;
vec2 dgx,dgy;
/* tile with no visible repeat: two offset copies chosen by a slow noise */
void two(vec2 u,float L,out vec4 A,out vec4 B){float l=nz(u*.31)*7.,i=floor(l),f=fract(l);vec2 a=h2(vec2(i,3.)),b=h2(vec2(i+1.,3.));float ms=exp2(uMb);dgx=dFdx(u)*ms;dgy=dFdy(u)*ms;
 vec4 A1=textureGrad(uTA,vec3(u+a,L),dgx,dgy),A2=textureGrad(uTA,vec3(u+b,L),dgx,dgy);
#ifndef LITE
 vec4 B1=textureGrad(uTB,vec3(u+a,L),dgx,dgy),B2=textureGrad(uTB,vec3(u+b,L),dgx,dgy);
 float k=smoothstep(.25,.75,f-.35*(A1.g-A2.g));A=mix(A1,A2,k);B=mix(B1,B2,k);}
#else
 float k=smoothstep(.25,.75,f-.35*(A1.g-A2.g));A=mix(A1,A2,k);B=textureGrad(uTB,vec3(u+(k>.5?b:a),L),dgx,dgy);}
#endif
vec3 roomCol(vec3 ro,vec3 rd,vec2 seed,float lit,out float isL){
 // a furnished room seen through a window: box walls with a few things in it
 vec3 h=h3(seed);float W=3.6+h.x,D=3.2+h.y*1.6,H=2.55;ro.x+=(h.z-.5)*1.6;vec3 bmin=vec3(-W*.5,0.,-D),bmax=vec3(W*.5,H,0.);
 vec3 inv=1./(rd+vec3(1e-5)),t1=(mix(bmin,bmax,step(0.,rd))-ro)*inv;float t=min(t1.x,min(t1.y,t1.z));vec3 p=ro+rd*t;
 vec3 wc=mix(mix(vec3(.62,.55,.44),vec3(.45,.52,.55),step(.4,h.y)),vec3(.6,.42,.34),step(.75,h.z));vec3 c;isL=0.;
 vec3 lp=vec3((h.x-.5)*.8,H-.35,-D*.5);float e=1./(.55+dot(p-lp,p-lp));
 if(t==t1.y){if(rd.y>0.){c=vec3(.72);float d=length(p.xz-lp.xz);isL=smoothstep(.19,.16,d);}else{c=mix(vec3(.2,.12,.07),vec3(.32,.3,.27),step(.5,h.x))*(.8+.2*step(.5,fract(p.x*4.)));}}
 else{c=wc;vec2 q=t==t1.z?p.xy:p.zy;if(t==t1.z){
   vec2 pf=q-vec2((h.x-.5)*1.5,1.55);vec2 b=abs(pf)-vec2(.42,.3);float fr=max(b.x,b.y);if(fr<0.)c=fr>-.05?vec3(.1,.07,.05):mix(vec3(.2,.3,.4),vec3(.6,.45,.3),h1(floor(pf*7.)+seed));
   vec2 so=abs(q-vec2((h.y-.5)*1.2,.42))-vec2(.95,.4);if(max(so.x,so.y)<0.)c=mix(vec3(.14,.12,.16),vec3(.3,.12,.08),h.z)*(.7+.5*sat(q.y));
   vec2 dr=q-vec2(W*.5-.65,1.);if(abs(dr.x)<.42&&abs(dr.y)<1.05)c=vec3(.5,.47,.42)*.55;
   vec2 tv=abs(q-vec2(-W*.5+.7,1.05))-vec2(.5,.3);if(h.x>.62&&max(tv.x,tv.y)<0.){c=vec3(.02);isL=-1.;}}
  c*=.8+.2*smoothstep(0.,.12,p.y);}
 vec3 lc=vec3(1.,.74,.46);if(h.y>.72)lc=vec3(.86,.92,1.);
 vec3 L=lc*lit*(e*1.5+.16)*c+lc*max(isL,0.)*lit*5.;if(isL<0.)L+=vec3(.25,.45,.9)*lit*(.6+.4*nz(vec2(uT*3.,seed.x)))*1.4;
 float dz=-p.z;L+=c*uDayC*(.34*exp(-dz*.55)+.03);return L;}
void main(){
 vec3 Ng=normalize(vN);if(!gl_FrontFacing)Ng=-Ng;int m=int(vM.x+.5);vec4 ma=uMT[m*2],mb=uMT[m*2+1];int k=int(mb.z+.5);
 vec3 V=uCam-vW;float dist=length(V);V/=dist;vec4 A,B;vec3 col=vC.rgb,N=Ng;float em=vE,ao=vC.a,df=1.;
#ifdef CUT
 vec4 X=texture(uTC,vec3(vU,vM.z),uMb*.6);float al=X.a;
 { vec2 ts=vU*1024.;float ml=max(0.,.5*log2(max(dot(dFdx(ts),dFdx(ts)),dot(dFdy(ts),dFdy(ts)))));al*=1.+ml*.05; }
 float ct=.3+.42*ign(gl_FragCoord.xy,uFr);if(k==8){X=texture(uTA,vec3(vU,ma.x));al=X.a;ct=.1+.8*ign(gl_FragCoord.xy,uFr);}
 if(k!=8)al*=smoothstep(.03,.28,abs(dot(normalize(cross(dFdx(vW),dFdy(vW))),V)));
 if(al<ct)discard;
 A=vec4(X.rgb,1.);B=vec4(.5,.5,.62,1.);
#else
 if(k==1||k==2)two(vU,ma.x,A,B);else{A=texture(uTA,vec3(vU,ma.x),uMb);B=texture(uTB,vec3(vU,ma.x),uMb);}
#endif
 vec3 tx=A.rgb*A.rgb;vec3 alb=tx*mix(vec3(1.),2.*col,A.a);
#ifdef CUT
 vec2 lt=vec2(0.);
 if(vM.w>.5&&vM.w<1.5){vec2 g=X.gb*2.-1.;float l=X.r;if(max(g.x,g.y)<-.72)alb=vec3(.150,.112,.078)*(.4+1.6*l);else if(g.x>.80&&g.y<-.72)alb=mix(vec3(.42,.030,.120),vec3(.88,.36,.52),l);else{lt=g;alb=mix(vec3(.008,.018,.0035),mix(vec3(.048,.088,.016),vec3(.120,.168,.036),l),smoothstep(-.05,.75,l));}alb*=2.*col;}
 else alb=tx*2.*col;
#endif
 float rough=B.z*ma.y,metal=ma.z,sh=ma.w,f0=mb.y;ao*=B.w;
 // bend the normal by the texture's bumps, using the way the texture lies on the surface
 vec3 dp1=dFdx(vW),dp2=dFdy(vW);vec2 du1=dFdx(vU),du2=dFdy(vU);vec3 c2=cross(dp2,Ng),c1=cross(Ng,dp1),T=c2*du1.x+c1*du2.x,Bt=c2*du1.y+c1*du2.y;float im=inversesqrt(max(dot(T,T),dot(Bt,Bt))+1e-20);T*=im;Bt*=im;
#ifndef CUT
 vec2 nx=(B.xy*2.-1.)*mb.x;
 // slow, wide colour changes so big surfaces never look flat
#ifndef DYN
 vec2 wp=abs(Ng.y)>.6?vW.xz:vec2(vW.x+vW.z,vW.y*1.6);float mac=nf(wp*.11),mic=nf(wp*.9+9.);
 if(k==1){float tr=nf(vW.xz*vec2(.35,.35)+3.);alb*=mix(.84,1.15,mac)*mix(.94,1.06,mic);rough*=mix(.92,1.05,tr);
  if(vM.y>.5){ // a street
   float W=vM.y*.05,o=(vE*2.-1.)*W,ao=abs(o),q=vM.w<1.?vW.z:vW.x,sg=o<0.?7.:0.;em=0.;
   float lw=W>7.?3.9:W,c=W>7.?(ao<4.6?ao-2.75:ao-6.9):ao-W*.50,fine=nz(vec2(o*9.,q*.35+sg))*.6+nz(vec2(o*23.,q*.9))*.4;
   float oil=exp(-c*c*3.4),whl=exp(-sq((abs(c)-.80)/.30));
   alb*=1.-oil*(.16+.20*fine)*mix(.5,1.,mac);alb*=1.+whl*(.10-.10*fine);rough-=whl*.09+oil*.05;nx*=1.-whl*.45;
   // dust and grit that collects along the kerb
   float ed=smoothstep(1.5,.0,W-ao)*(.45+.55*mic)*smoothstep(.2,.62,tr+.2);alb=mix(alb,vec3(.165,.148,.122),ed*.55);rough=mix(rough,.95,ed*.6);
#if QL>0
   // the seam between two passes of the paver, and cracks across the street every few metres, some of them sealed with tar
   float wb=(nz(vec2(q*.7,sg))-.5)*.10+(nz(vec2(q*3.1,sg+3.))-.5)*.035,sm=abs(o-(W>7.?4.72*sign(o):.32)-wb),px=fwidth(o)*.8;float sl=smoothstep(.022+px,.008,sm)*.75;
   float cl=q/7.3+sg*.37,ci=floor(cl),cr=h1(vec2(ci,sg+floor(vW.x*.013+vW.z*.013*0.)));float cw=(nz(vec2(o*.55,ci*3.7+sg))-.5)*1.5+(nz(vec2(o*2.7,ci*9.1))-.5)*.34,cd=abs(cl-ci-.5-(cr-.5)*.55)*7.3-0.;cd=abs((cl-ci-.5-(cr-.5)*.55)*7.3-cw);float cx=step(.34,cr)*smoothstep(W*mix(.3,1.5,fract(cr*7.)),W*mix(.2,1.2,fract(cr*7.)),abs(ao-W*fract(cr*13.)*.6));
   float py=fwidth(q)*.8,tar=step(.62,fract(cr*31.));float k1=smoothstep(mix(.012,.045,tar)+py,mix(.003,.022,tar),cd)*cx;
   float dk=max(sl*step(.25,mac+.1),k1);alb=mix(alb,mix(vec3(.030),vec3(.024,.024,.026),tar),dk*.86);rough=mix(rough,mix(.9,.42,tar),dk);nx*=1.-dk*.7;
   // where a pipe was dug up: a darker, smoother square with sealed edges
   vec2 pc=vec2(floor(q/23.),o<0.?1.:2.);vec3 pr=h3(pc*3.1+floor(vW.xz/80.));if(pr.x>.52){vec2 pq=vec2(fract(q/23.)*23.-(5.+pr.y*13.),ao-W*(.30+.36*pr.z)),ph=vec2(1.1+pr.z*2.6,.55+pr.y*.75);vec2 pe=abs(pq)-ph;float pd=max(pe.x,pe.y)+(nz(vW.xz*4.)-.5)*.03;float in0=smoothstep(.02,-.02,pd),rg=smoothstep(.035,.012,abs(pd));alb=mix(alb,alb*vec3(.62,.62,.64),in0*.8);alb=mix(alb,vec3(.022),rg*.8);rough=mix(rough,.5,rg*.8);nx*=1.-in0*.35;}
#endif
  }else if(m==OLDA){ // parking lots: bleached, blotched, with long sealed joints
   float b2=nf(vW.xz*.045+11.);alb*=mix(.80,1.22,b2);alb=mix(alb,alb*vec3(1.08,1.02,.92),smoothstep(.45,.7,tr));vec2 jq=vW.xz/vec2(9.3,11.7),jf=abs(fract(jq+.25)-.5)*vec2(9.3,11.7);float jw=(nz(vW.xz*1.7)-.5)*.10+(nz(vW.xz*.31)-.5)*.35;float jd=min(abs(jf.x-4.65+4.65*0.+jw),abs(jf.y-5.85+jw));float jl=smoothstep(.040+fwidth(vW.x+vW.z)*.5,.014,jd)*step(.42,nf(vW.xz*.21+5.));alb=mix(alb,vec3(.024),jl*.8);rough=mix(rough,.5,jl);}
 }
 else if(k==2){alb*=mix(.76,1.20,mac)*mix(.90,1.10,mic);alb=mix(alb,alb*vec3(1.30,1.04,.72),smoothstep(.52,.80,nf(vW.xz*.05+30.))*.45);nx*=.62;}
 else if(k==0||k==3){alb*=mix(.86,1.12,mac);
#if QL>0
  if(abs(Ng.y)<.4&&ma.x>.5&&vC.a>.2&&vW.x>-1500.){float sk=nf(vec2(wp.x*1.7,vW.y*.16+wp.x*.13))*.7+nz(vec2(wp.x*5.3,vW.y*.33))*.3;alb*=1.-.26*smoothstep(.50,.86,sk);} // rain has run down the walls
#endif
  if(k==3){float s1=nf(vW.xz*.55+20.),s2=nz(vW.xz*6.3+vW.zx*1.7);alb*=1.-.22*smoothstep(.50,.78,s1)-.10*smoothstep(.55,.95,s2);alb=mix(alb,alb*vec3(1.05,.97,.84),smoothstep(.35,.7,mic));rough=min(rough*1.02,1.);}
  else if(m==CONC&&vM.y>.5&&Ng.y>.7){ // a poured yard: joints, darkened slabs, drips and tyre marks
   vec2 jq=vW.xz/4.6,ji=floor(jq),jf=(.5-abs(fract(jq)-.5))*4.6;float jd=min(jf.x,jf.y),jp=fwidth(vW.x+vW.z)*.5;alb*=mix(.84,1.10,h1(ji))*mix(.80,1.06,nf(vW.xz*.42+30.));alb=mix(alb,vec3(lum(alb))*vec3(1.03,1.,.95),.45);float jl=smoothstep(.016+jp,.004,jd);alb*=1.-jl*.72;nx*=1.-jl;float os=smoothstep(.60,.82,nf(vW.xz*.85+50.));alb=mix(alb,alb*.42,os*.75);rough=mix(rough,.55,os*.6);}if(abs(Ng.y)<.5){float g=smoothstep(1.1,0.,vW.y-.15+mic*.5);alb*=mix(vec3(1.),vec3(.72,.68,.62),g*.6*step(.5,ma.x));}}
#endif
 float wet=0.;
 if(uWet>.001&&Ng.y>.55&&k!=5&&k!=7){
  // rain: dark damp surfaces, puddles where the ground dips
  float open=smoothstep(.2,.6,vC.a);float pud=0.;if((k==1||k==3||m==3||m==19)&&vW.y<1.){float d=nf(vW.xz*.23+5.)*.7+nz(vW.xz*.9)*.3;pud=smoothstep(.56-.16*uWet,.66-.12*uWet,d)*uWet*open;}
  wet=max(uWet*.75*open,pud);alb*=mix(1.,.52,wet*(1.-metal));rough=mix(rough,mix(.32,.045,pud),wet);nx*=1.-pud;f0=mix(f0,.5,wet);
  if(uRain>.01&&pud>.2){vec2 rp=vW.xz*5.;vec2 ri=floor(rp),rf=fract(rp)-.5;vec2 rr=h2(ri);float t=fract(uT*1.3+rr.x),d=length(rf-(rr-.5)*.4);float w=sin((d-t*.6)*50.)*smoothstep(.1,0.,abs(d-t*.55))*(1.-t);nx+=normalize(rf+1e-4)*w*.35*uRain*pud;}
 }
 if(k==5||k==7){
  // glass with a room behind it
  vec3 rd=-vec3(dot(V,normalize(T)),dot(V,normalize(Bt)),dot(V,Ng));vec2 wq=vU;float rvl=0.;vec3 rvc=vec3(0.);
  if(k==5&&vM.w>9.){vec2 hs=vec2(vM.y,vM.z)*vec2(.01,.02);float dp=(vM.w-10.)*.01,tz=dp/max(-rd.z,.04);wq=vU+rd.xy*tz;vec2 o=vec2(abs(wq.x)-hs.x,max(-wq.y,wq.y-hs.y));if(max(o.x,o.y)>0.){rvl=1.;float side=o.x/max(abs(rd.x),.001),vert=o.y/max(abs(rd.y),.001);bool sd=side>vert;float fr=1.-(sd?side:vert)/tz;rvc=vec3(.40,.385,.355)*(sd?.62:wq.y>0.?.34:.95)*mix(1.,.55,fr);}}
  vec2 seed=k==5?floor(vC.rg*253.)+1.:vec2(vM.y,vM.z);float lit=(k==5?vC.b:vM.w)>.5?uNight:0.,isL;vec3 room;float cur=0.;vec3 cc=vec3(0.);float mir=0.;
  if(k==5){
   float ct=fract(seed.x*.37+seed.y*.11);vec2 q=wq;vec3 hh=h3(seed+3.);cc=mix(vec3(.72,.68,.6),mix(vec3(.4,.2,.18),vec3(.3,.36,.42),hh.y),step(.55,hh.x));
   if(ct<.34){cur=smoothstep(.0,.02,abs(q.x)-(.24+.1*hh.z));cc*=.72+.28*sin(q.x*46.+sin(q.y*2.)*1.2);}
   else if(ct<.72){float dn=ct<.55?.25+.6*hh.z:0.;cur=step(dn*1.3,q.y);float s=fract(q.y*26.);cc=vec3(.7,.68,.62)*(.55+.45*smoothstep(0.,.5,s));cur*=.96;}
   room=roomCol(vec3(wq.x,wq.y+.95,0.),rd,seed,lit,isL);
   vec3 thr=mix(vec3(1.,.72,.44),vec3(1.),step(.72,h3(seed).y)*.6)*lit*.55*cc;room=mix(room,thr,cur);df=cur;alb=mix(vec3(0.),cc*.5,cur);
  }else{
   // shop interiors: a picture of the real room, taken from just outside its front (tools/rooms), folded onto a box, so it moves
   // the right way when you walk past. The picture is squeezed toward its edges to keep the far wall sharp
   float Wb=float(int(vM.z)&15),W=Wb*.5,D=8.2,H=3.;vec3 ro=vec3((fract(vU.x)-.5)*Wb,min(vU.y*3.,2.98),0.);vec3 inv=1./(rd+vec3(1e-5)),t1=(mix(vec3(-W,0.,-D),vec3(W,H,0.),step(0.,rd))-ro)*inv;float t=min(t1.x,min(t1.y,t1.z));vec3 p=ro+rd*t;float dz=-p.z;int ty=int(vM.y+.5);
   vec2 q=vec2(p.x/W*3.6,p.y-1.55)/(dz/D*9.+.45);q=sign(q)*sqrt(min(abs(q)/vec2(2.4,1.5),1.));vec2 uv=(vec2(float(ty&3),float(ty>>2))+clamp(vec2(.5+q.x*.5,.5-q.y*.5),.006,.994))*.25;
   vec3 c=textureLod(uRo,uv,clamp(log2(dist*.10),0.,4.)).rgb;c*=c;float on=mix(.62,1.,uNight)*(vM.w>.5?1.:.10);room=c*on*1.12+c*uDayC*(.34*exp(-dz*.35)+.05);
   alb=vec3(0.);df=0.;
  }
  float mx=max(room.r,max(room.g,max(room.b,1e-4)));alb=df>.5?alb:room/mx;em=df>.5?0.:mx;if(df>.5){float mx2=max(room.r,max(room.g,room.b));if(lit>.05){alb=room/max(mx2,1e-4);em=mx2;df=.5;}}
  rough=.05+cur*.02;metal=0.;f0=.8;nx=vec2(nz(vU*3.1+seed)-.5,nz(vU*2.7+seed+9.)-.5)*.014;ao=1.;sh=0.;
  if(rvl>.5){alb=rvc;em=0.;df=1.;rough=.85;f0=.35;nx=vec2(0.);ao=.8;}
  em=sqrt(clamp(em/32.,0.,1.));g0.rgb=vec3(0.);
 }else{
 if(sh>2.5){ // paint: clear and smooth, dulled by road dust low down; the clear coat ripples very slightly
  vec2 q=abs(Ng.x)>.6?vL.zy:abs(Ng.y)>.6?vL.xz:vL.xy;float d1=nf(q*vec2(1.7,3.1)+vL.z*.3),du=smoothstep(.52,.12,vL.y+(d1-.5)*.45)*(.25+.75*nf(q*9.+3.));du=max(du*.50,smoothstep(.55,.95,Ng.y)*.05*d1);alb=tx*2.*col*(1.+.10*(nz(q*3.)-.5));alb=mix(alb,vec3(.235,.205,.165),du*.6);rough=.04+.55*du*du*1.6;
  float ff=smoothstep(7.,1.5,dist);nx=vec2(nz(q*90.)-.5,nz(q*90.+31.)-.5)*.010*ff+vec2(nz(q*5.)-.5,nz(q*5.+13.)-.5)*.004;}
 if(k==9&&abs(Ng.y)<.5){vec2 g=vU*vec2(.42,.31),i=floor(g),f=fract(g);float wn=step(.16,f.x)*step(f.x,.84)*step(.22,f.y)*step(f.y,.86);float r=h1(i+vM.y*7.);alb=mix(alb,vec3(.03,.045,.06),wn*.85);rough=mix(rough,.12,wn);f0=mix(f0,.8,wn);nx*=1.-wn;float on=step(.62,r)*wn;if(on>.5&&uNight>.02){alb=mix(vec3(1.,.72,.42),vec3(.7,.85,1.),step(.93,r))*(.4+.6*fract(r*37.));em=.34;}}
 if(k==10){vec2 fc=vU*2.,ff=fract(fc)*512.,fw=ff,dUx=dFdx(vU),dUy=dFdy(vU);float gap=0.,lid=1.,opn=0.;
#ifdef SKIN
  {vec4 Fc=texelFetch(uBones,ivec2(67,int(vR+.5)),0); // how far the mouth is open (dots), how far the eyes are shut, how round the lips are, how far the brows are up
   if(Fc.z>.02){float q=Fc.z*exp(-sq((ff.y-378.)/33.))*smoothstep(96.,56.,abs(ff.x-256.));fw.x=256.+(ff.x-256.)*(1.+.34*q);fw.y+=(ff.y-378.)*-.10*q;}
   if(abs(Fc.w)>.02)fw.y+=6.5*Fc.w*exp(-sq((ff.y-186.)/19.));
   float mx=(ff.x-256.)/(51.*(1.-.30*Fc.z));if(Fc.x>.4&&abs(mx)<1.){float o=Fc.x*(1.-mx*mx)*(1.+.18*mx*mx),yt=376.-.24*o,yb=377.+.50*o;opn=o;
    if(ff.y<yt)fw.y+=.24*o*smoothstep(338.,yt,ff.y);else if(ff.y>yb)fw.y-=.50*o*(1.-smoothstep(yb,478.,ff.y));else{gap=smoothstep(0.,1.6,min(ff.y-yt,yb-ff.y));fw.y=377.;lid=(ff.y-yt)/max(yb-yt,1.);}}
   if(Fc.y>.02){float ex=(ff.x>256.?1.:-1.)*(ff.x-256.)-69.6,t=(ex+33.)/67.;if(t>-.04&&t<1.04){float s=clamp(t,0.,1.),q=1.-s,yo=q*q*235.+2.*s*q*207.+s*s*229.,yu=q*q*235.+2.*s*q*250.+s*s*229.,yl=mix(yo,yu,Fc.y);
    if(ff.y>yo-3.5&&ff.y<yl+1.6){fw=vec2(ff.x,286.+(ff.y-yo)*.4);gap=-smoothstep(3.2,1.0,abs(ff.y-yl))*.9-.12;}}}
  }
#endif
  vec2 fu=(floor(fc)+fw/512.)*.5;vec4 X=textureGrad(uTC,vec3(fu,vM.z),dUx,dUy);vec3 Mk=textureGrad(uTC,vec3((fw/512.+vec2(floor(fc.x)+2.*floor(fc.y),0.))*.25,7.),dUx*.5,dUy*.5).rgb;
  alb=mix(X.rgb*X.rgb*4.*col,X.rgb*X.rgb,Mk.g);float nf0=smoothstep(4.5,1.2,dist);vec3 b=texture(uTB,vec3(vL.xy*9.,ma.x)).rgb;nx=(b.xy*2.-1.)*nf0*(1.-Mk.b);float tz=exp(-sq(vL.x/.024))*smoothstep(1.60,1.66,vL.y);rough=.56-.10*tz+.10*(b.z-.5);rough=mix(rough,Mk.g>.5?.07:.36,Mk.b);f0=mix(f0,.55,Mk.g);
  // beard: a smooth map of where it grows, turned into hairs by a noise that lives in space, so it never smears round the jaw
  if(vE>.05){float bt=floor(vE+.01)*.1,ba=fract(vE+.01)/.95,den=smoothstep(bt,bt+.24,Mk.r)*ba;if(den>.005){float hs=1250.,fa=smoothstep(.9,.25,length(fwidth(vL))*hs*.35),hn=n3(vL*vec3(hs,hs*.42,hs))*.62+n3(vL*vec3(hs*2.1,hs*.8,hs*2.1)+7.)*.38;float cv=mix(den*.62,smoothstep(1.-den*.92-.10,1.-den*.92+.20,hn),fa);alb*=1.-.40*den;alb=mix(alb,vec3(.0125,.0095,.0080),cv*.90);rough=mix(rough,.72,cv*.8);nx+=vec2(hn-.5,n3(vL.zyx*vec3(hs,hs*.42,hs)+3.)-.5)*den*fa*.9;}}
  if(gap>0.){float tw=smoothstep(37.,29.,abs(ff.x-256.)),th=smoothstep(.46,.36,lid)*tw*smoothstep(6.,13.,opn),tn=smoothstep(.60,.85,lid)*smoothstep(9.,16.,opn);vec3 mc=mix(vec3(.012,.004,.004),vec3(.085,.022,.020),tn);mc=mix(mc,vec3(.34,.31,.27)*(.45+.55*tw)*(.72+.28*lid),th);alb=mix(alb,mc,gap);rough=mix(rough,.86,gap);f0=mix(f0,.10,gap);ao*=1.-.62*gap*(1.-th*.6);nx*=1.-gap;}else if(gap<0.)alb*=1.+gap;
  em=0.;}
#ifdef SKIN
 if(m==CLOTH||(k==11&&vM.w<.5)){ // sweatshirts and tees: stitches up close, and the soft bright rim that loose fibres give cloth
  float n1=smoothstep(3.6,1.3,dist),fz=1.-abs(dot(V,Ng));if(n1>.01){vec2 ku=k==11?vL.xy*15.6:vU*8.6;vec4 kb=texture(uTB,vec3(ku,KNIT)),ka=texture(uTA,vec3(ku,KNIT));nx+=(kb.xy*2.-1.)*.55*n1;alb*=mix(1.,ka.r*ka.r*2.,n1*.8);ao*=mix(1.,kb.w,n1*.6);}alb*=1.+.55*fz*fz*fz;rough=.95;}
 if(sh>1.5&&sh<2.5&&k!=10){float nf0=smoothstep(4.5,1.2,dist);nx*=nf0;rough=mix(.56,.50,nf0)+.10*(B.z-.5);} // skin away from the face
#endif
 if(k==11){vec4 X=texture(uTC,vec3(vU,vM.z),uMb);vec3 ca=texture(uTA,vec3(vL.xy*1.82,CLOTHL)).rgb;alb=mix(ca*ca*2.*col,X.rgb*X.rgb*.92,X.a);rough=.9;N=Ng;vec3 cb=texture(uTB,vec3(vL.xy*1.82,CLOTHL)).rgb;nx=cb.xy*2.-1.;}
 if(k==6){vec4 X=texture(uTC,vec3(vU,vM.y),uMb);vec3 c=X.rgb*X.rgb;alb=c*col;rough=vM.z/255.;N=Ng;nx=vec2(0.);}
 float on=vM.w>.5&&vM.w<1.5?1.:uNight;em*=on;em=em*em*32.*.4;em=sqrt(clamp(em/32.,0.,1.));}
#ifdef SKIN
 { // blood soaking into clothes and skin around a wound
  int row=int(vR+.5);float bl=0.,co=0.;for(int i=0;i<4;i++){vec4 w=texelFetch(uBones,ivec2(63+i,row),0);if(w.w<=0.)break;vec3 e=vL-w.xyz;float d0=length(e);if(d0>w.w*2.4)continue;e.y*=e.y<0.?.58:1.2;float q=nf(vL.xy*31.+vL.zx*19.+float(i)*7.)*.65+nz(vL.xy*130.+vL.z*95.)*.35;bl=max(bl,smoothstep(w.w,w.w*.40,length(e)+(q-.5)*w.w*1.3));co=max(co,smoothstep(.015,.006,d0));}
  if(bl>0.){alb=mix(alb,mix(vec3(.100,.0045,.004),vec3(.034,.0014,.0014),bl),bl*.95);alb=mix(alb,vec3(.006,.001,.001),co*.85);rough=mix(rough,.26,bl*.75);f0=mix(f0,.5,bl);}
 }
#endif
#ifdef DYN
 if(vE<-.5){ // something that burned out: soot, bare rust, ash on top, and embers while it is still hot
  float q=nf(vL.xz*2.3+vL.y*1.7+3.),q2=nz(vL.zy*13.+vL.x*7.),ht=-vE-1.;alb=mix(vec3(.016,.0145,.0135),vec3(.125,.058,.032),smoothstep(.50,.70,q)*.75);alb=mix(alb,vec3(.21,.20,.19),smoothstep(.62,.86,q2)*.4*sat(Ng.y+.35));rough=.93;metal=0.;sh=0.;f0=.3;df=1.;
  float g=ht*smoothstep(.52,.80,nf(vL.xz*5.+vL.y*4.+vec2(uT*.05,0.)))*(.7+.3*sin(uT*7.+q*40.));alb=mix(alb,vec3(1.,.22,.03),g*.6);em=sqrt(sat(g*g*.12));ao*=.8;nx+=vec2(q-.5,q2-.5)*.5;
 }
#endif
 N=normalize(T*nx.x+Bt*nx.y+Ng*sqrt(max(1.-dot(nx,nx),.05)));
#else
 // leaves: shade as a soft ball of foliage instead of flat cards
 {vec3 q=normalize(vN);if(dot(Ng,q)<0.)Ng=-Ng;N=normalize(Ng*.16+q*.72+(T*lt.x+Bt*lt.y)*.95);}em=0.;
#endif
 // rougher where the normal changes quickly, so highlights do not sparkle
 vec3 dn1=dFdx(N),dn2=dFdy(N);float r2=rough*rough;rough=sqrt(sqrt(clamp(r2*r2+min(.5*(dot(dn1,dn1)+dot(dn2,dn2)),.12),0.,1.)));
 float dt=(ign(gl_FragCoord.xy,uFr)-.5);
 g0=vec4(sqrt(sat3(alb))+dt/255.,df);g1=vec4(octE(N)+dt/1023.,clamp(rough,.03,1.),sh/3.);g2=vec4(metal,em,ao,f0);
#ifdef VEL
#ifdef DYN
 g3=vec4((vA.xy/vA.w-vB.xy/vB.w)*.5,0.,1.);
#else
 g3=vec4(9.,9.,0.,1.);
#endif
#endif
}`;
  /* flat details painted over the ground and walls: lane paint, cracks, stains, posters, graffiti */
  const DFS = NZ + `
in vec3 vW,vN;in vec4 vC;in vec2 vU;in vec3 vL;flat in vec4 vM;in float vE;
layout(location=0)out vec4 g0;layout(location=1)out vec4 g1;layout(location=2)out vec4 g2;
#ifdef VEL
layout(location=3)out vec4 g3;
#endif
uniform sampler2DArray uTC;uniform vec3 uCam;uniform float uWet,uFr,uMb;
void main(){vec4 X;float a,r=vM.w/255.;vec3 c;int k=int(vM.y+.5);
 if(k==255){float w=nf(vW.xz*2.3)*.55+nz(vW.xz*13.)*.25+nz(vW.xz*41.)*.20,g=nf(vW.xz*.45+8.);a=smoothstep(.20+.16*g,.46+.10*g,w)*.86*vC.a;c=vC.rgb*mix(.52,.86,nz(vW.xz*7.)*.4+g*.6);}
 else{X=texture(uTC,vec3(vU,vM.y),uMb);a=X.a*vC.a;c=X.rgb*X.rgb*vC.rgb;}
 if(a<.01)discard;float fade=1.-smoothstep(vM.z*1.,vM.z*1.25,length(vW-uCam));a*=vM.z>.5?fade:1.;
 c*=mix(1.,.6,uWet*.8*step(.5,vN.y));r=mix(r,.25,uWet*.7*step(.5,vN.y));
 g0=vec4(sqrt(sat3(c)),a);g1=vec4(octE(normalize(vN)),r,a*.9);g2=vec4(0.,0.,1.,a*.0);
#ifdef VEL
 g3=vec4(0.,0.,0.,0.);
#endif
}`;
  const SVS = ATTR + `uniform mat4 uVP;out vec2 vU;flat out vec4 vM;void main(){` + XF + `vU=aU;vM=aM;gl_Position=uVP*vec4(w,1.);}`;
  const SFS = `
#ifdef CUT
in vec2 vU;flat in vec4 vM;uniform sampler2DArray uTC,uTA;uniform vec4 uMT[NMAT2];void main(){int m=int(vM.x+.5);float a=int(uMT[m*2+1].z+.5)==8?texture(uTA,vec3(vU,uMT[m*2].x)).a:texture(uTC,vec3(vU,vM.z)).a;if(a<.42)discard;}
#else
void main(){}
#endif`;
  /* ---------- grass blades around the camera ---------- */
  const GVS = `layout(location=0)in vec4 aB;layout(location=1)in vec2 aT;layout(location=2)in vec2 iT;uniform mat4 uVP;uniform vec3 uCam;uniform float uT,uCell,uR,uNr;uniform vec4 uGM;uniform sampler2D uGrass;uniform vec4 uPl;out vec3 vC,vN,vW;out float vH;` + NZ + `
void main(){vec2 g=iT+aT;vec2 r=h2(g+uNr*17.3),r2=h2(g+91.7+uNr*5.1);float an=r2.y*6.283+aB.w*2.4;vec2 dr=vec2(cos(an),sin(an)),sd=vec2(-dr.y,dr.x);vec2 p=(g+r)*uCell;p+=(dr*aB.z+sd*(fract(aB.w*3.7)-.5)*1.6)*uCell*.55;float d=length(p-uCam.xz);
 vec2 gu=(p-uGM.xy)*uGM.zw;float gr=textureLod(uGrass,gu,0.).r;float far=smoothstep(uR,uR*.72,d);float hh=gr*far;
 if(gr<.185||hh<.04||gu.x<0.||gu.y<0.||gu.x>1.||gu.y>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
 float dry=smoothstep(.5,.8,nf(p*.05+30.));float r3=fract(r2.x+aB.w*1.31);float hgt=(.040+.36*gr*gr)*(.55+.85*r3)*far;
 float t=aB.y;float bend=(.35+.5*r.x)*hgt;vec3 w=vec3(p.x,.15,p.y);w.xz+=dr*bend*t*t+sd*aB.x*(.0030+.0045*gr)*(1.-t*.82)*(1.+d*.10);w.y+=hgt*t*(1.-.18*t);
 float ph=uT*1.6+p.x*.35+p.y*.27;w.xz+=vec2(sin(ph),cos(ph*.8))*t*t*hgt*.16;
 vec2 pd=w.xz-uPl.xz;float pl=length(pd);w.xz+=pd/max(pl,.05)*smoothstep(.55,.1,pl)*t*.2;w.y*=1.-smoothstep(.45,.1,pl)*t*.4*step(w.y,uPl.y+.4);
 vec3 c=mix(vec3(.046,.084,.016),vec3(.112,.170,.036),r3);c=mix(c,vec3(.20,.17,.078),step(.92,fract(r.y+aB.w*2.17))*.7);c*=mix(.76,1.20,nf(p*.11))*mix(.90,1.10,nf(p*.9+9.));c=mix(c,c*vec3(1.30,1.04,.72),dry*.45);
 vC=c*mix(.46,1.26,t);vN=normalize(vec3(dr.x*.35,1.,dr.y*.35));vH=t;vW=w;gl_Position=uVP*vec4(w,1.);}`;
  const GRF = `in vec3 vC,vN,vW;in float vH;layout(location=0)out vec4 g0;layout(location=1)out vec4 g1;layout(location=2)out vec4 g2;
#ifdef VEL
layout(location=3)out vec4 g3;
#endif
void main(){g0=vec4(sqrt(vC),1.);g1=vec4(octE(normalize(vN)),.62,1./3.);g2=vec4(0.,0.,mix(.55,1.,vH),.35);
#ifdef VEL
 g3=vec4(9.,9.,0.,1.);
#endif
}`;
  /* ---------- open water around the map: a flat sheet whose waves live in the normal. Waves smaller than a pixel turn into
     roughness, so far water still spreads the sun into a long bright path. Marked as water for the lighting pass by metalness .25 */
  const WTV = `layout(location=0)in vec2 aP;uniform mat4 uVP;uniform float uY;out vec3 vW;void main(){vW=vec3(aP.x,uY,aP.y);gl_Position=uVP*vec4(vW,1.);}`;
  const WTF = NZ + `in vec3 vW;uniform vec3 uCam;uniform vec4 uRc;uniform float uT,uWd,uRain,uFr;layout(location=0)out vec4 g0;layout(location=1)out vec4 g1;layout(location=2)out vec4 g2;
#ifdef VEL
layout(location=3)out vec4 g3;
#endif
vec3 S;float lost;
void wv(vec2 p,float l,vec2 d,float st,float fp){float k=6.2832/l,ph=dot(d,p)*k-uT*sqrt(9.8*k)*.82,w=smoothstep(.50,.10,fp/l);S+=vec3(d*(cos(ph)+.22*cos(2.*ph))*st*w,sin(ph)*st/k*w);lost+=st*st*.5*(1.-w*w);}
vec2 chop(vec2 p){float e=.35,h=nz(p);return vec2(nz(p+vec2(e,0.))-h,nz(p+vec2(0.,e))-h)/e;}
void main(){vec2 p=vW.xz;vec3 V=uCam-vW;float d=length(V);V/=d;float fp=max(length(dFdx(p)),length(dFdy(p)));vec2 q=max(uRc.xy-p,p-uRc.zw);float e=max(q.x,q.y);
 S=vec3(0.);lost=.0009;vec2 b=p+(vec2(nz(p*.043+uT*.02),nz(p*.043+19.-uT*.017))-.5)*7.;float g=.75+.5*nz(p*.011+uT*.013),sh=mix(.45,1.,smoothstep(0.,40.,e))*(1.+uWd*.8);
 wv(b,31.,vec2(.86,.51),.030*sh,fp);wv(b,17.3,vec2(.97,-.24),.034*sh*g,fp);wv(b,9.7,vec2(.55,.835),.040*sh*g,fp);wv(b,5.9,vec2(-.12,.993),.045*g,fp);wv(b,3.7,vec2(.80,-.60),.050*g,fp);wv(b,2.3,vec2(.36,.933),.050*g,fp);
 float c1=smoothstep(.55,.12,fp/1.1),c2=smoothstep(.5,.1,fp/.42);if(c1>.01)S.xy+=(chop(p*.93+vec2(uT*.55,uT*.31))+chop(p*1.27+vec2(-uT*.38,uT*.52)+7.))*.105*g*c1;if(c2>.01)S.xy+=chop(p*2.7+vec2(uT*.9,-uT*.8))*.085*g*c2;lost+=.0052*(1.-c1*c1)*g+.0020*(1.-c2*c2)*g;
 if(uRain>.02&&fp<.12){vec2 rp=p*3.1,ri=floor(rp),rf=fract(rp)-.5,rr=h2(ri);float t=fract(uT*1.4+rr.x),r=length(rf-(rr-.5)*.5);S.xy+=normalize(rf-(rr-.5)*.5+1e-4)*sin((r-t*.5)*42.)*smoothstep(.12,0.,abs(r-t*.45))*(1.-t)*.35*uRain;}lost+=uRain*.004;
 vec3 N=normalize(vec3(-S.x,1.,-S.y));N=normalize(N+vec3(V.x,0.,V.z)*sqrt(lost)*.75*(1.-V.y));float r=pow(clamp(.0011+2.*lost,0.,.2),.25);
 vec3 body=mix(vec3(.018,.060,.056),vec3(.0042,.0185,.0265),smoothstep(0.,30.,e));body+=vec3(.002,.030,.026)*max(S.z,0.)*1.6*smoothstep(80.,10.,d);
 float n1=nf(p*.85+vec2(uT*.10,-uT*.07)),n2=nf(p*2.9+vec2(-uT*.16,uT*.12)),lap=sin(uT*.62+nz(p*.06)*11.)*.5+.5,near=sat(1.-e/(1.3+2.4*lap)),fm=smoothstep(.62,.86,near*.62+n1*.34+n2*.24)*smoothstep(160.,60.,d);fm+=smoothstep(.60,.76,n2)*smoothstep(5.5,1.,e)*.35*smoothstep(60.,20.,d);
 float cap=smoothstep(.735-.10*uWd,.80,nf(vec2(dot(p,vec2(.86,.51))*.085-uT*.09,dot(p,vec2(-.51,.86))*.040)))*smoothstep(.46,.66,n2)*smoothstep(12.,40.,e);fm=sat(max(fm,cap*.55*smoothstep(420.,60.,d)));
 float dt=ign(gl_FragCoord.xy,uFr)-.5;g0=vec4(sqrt(sat3(mix(body,vec3(.66,.72,.74),fm)))+dt/255.,1.);g1=vec4(octE(N)+dt/1023.,clamp(mix(r,.8,fm),.03,1.),0.);g2=vec4(.25,0.,1.,.25);
#ifdef VEL
 g3=vec4(9.,9.,0.,1.);
#endif
}`;
  /* the moon: a disc in the sky with a real face (tools/sky), lit from where the sun is, dimmed by clouds */
  const MOV = `uniform mat4 uVP;uniform vec3 uCam,uMd,uMx,uMy;uniform float uMs;out vec2 vQ;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;q*=1.04;vec3 w=uCam+(uMd+(uMx*q.x+uMy*q.y)*uMs)*600.;gl_Position=uVP*vec4(w,1.);gl_Position.z=gl_Position.w*.99999;vQ=q;}`;
  const MOF = `in vec2 vQ;uniform sampler2D uMt,uCld;uniform vec3 uMc,uPh,uMd;uniform float uCv;out vec4 o;
vec2 hem(vec3 d){d.y=max(d.y,0.);vec2 p=d.xz/(abs(d.x)+abs(d.z)+d.y);return vec2(p.x+p.y,p.x-p.y)*.5+.5;}float tx(vec2 q,float k){return textureLod(uMt,vec2((clamp(q*vec2(.495,-.495)+.5,.004,.996).x+k)*.5,clamp(q.y*-.495+.5,.004,.996)),0.).r;}
void main(){float r=length(vQ),cv=smoothstep(1.,1.-fwidth(r)*1.6,r);if(cv<=0.)discard;float z=sqrt(max(1.-r*r,0.));vec3 n0=vec3(vQ,z);float e=.008;vec2 g=vec2(tx(vQ+vec2(e,0.),1.)-tx(vQ-vec2(e,0.),1.),tx(vQ+vec2(0.,e),1.)-tx(vQ-vec2(0.,e),1.))/(2.*e);
 float l0=dot(n0,uPh),l=max(dot(normalize(n0-vec3(g*.055,0.)),uPh),0.)*smoothstep(-.06,.10,l0),a=tx(vQ,0.);float cl=mix(1.,textureLod(uCld,hem(uMd),0.).a,uCv);o=vec4(uMc*(a*a*1.9*pow(l,.62)+a*.012)*cv*cl,cv*.0);}`;
  /* ---------- sky ---------- */
  const QVS = `const vec2 p[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3));out vec2 vU;void main(){vU=p[gl_VertexID]*.5+.5;gl_Position=vec4(p[gl_VertexID],0.,1.);}`;
  const ATM = `const float RE=6360e3,RA=6440e3;const vec3 BR=vec3(5.802,13.558,33.1)*1e-6,BO=vec3(.65,1.881,.085)*1e-6;
vec2 rsi(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
vec3 od(vec3 p){float h=length(p)-RE;return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25000.)/15000.));}
vec3 ext(vec3 o,float bm){return BR*o.x+vec3(bm*1.11)*o.y+BO*o.z;}
vec3 trans(vec3 p,vec3 s,float bm){float t=rsi(p,s,RA).y,g=rsi(p,s,RE).x;if(g>0.&&g<1e8)return vec3(0.);vec3 o=vec3(0.);float pr=0.;for(int i=0;i<8;i++){float x=float(i+1)/8.;x*=x;float a=x*t;o+=od(p+s*(a+pr)*.5)*(a-pr);pr=a;}return exp(-ext(o,bm));}
vec3 atmo(vec3 d,vec3 s,float bm,vec3 E){vec3 o=vec3(0.,RE+80.,0.);d.y=max(d.y,.0015);d=normalize(d);float t=rsi(o,d,RA).y,mu=dot(d,s);float pr=3./(16.*PI)*(1.+mu*mu),g=.78,pm=3./(8.*PI)*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
 vec3 L=vec3(0.),O=vec3(0.);float q=0.;for(int i=0;i<18;i++){float x=float(i+1)/18.;x*=x;float a=x*t,ds=a-q;vec3 p=o+d*(a+q)*.5;vec3 k=od(p);O+=k*ds;vec3 T=exp(-ext(O,bm));vec3 S=trans(p,s,bm);
  vec3 ms=(BR*k.x+bm*k.y)*.075*(S*.6+.4*smoothstep(-.12,.2,s.y));L+=T*ds*(S*(BR*k.x*pr+bm*k.y*pm)+ms*(1./(4.*PI))*6.);q=a;}return L*E;}
`;
  const SKYL = ATM + `in vec2 vU;uniform vec3 uSv,uSE,uNg;uniform float uHaze,uNight;out vec4 o;
void main(){float az=vU.x*2.*PI,v=vU.y*2.-1.;float el=sign(v)*v*v*PI*.5;vec3 d=vec3(cos(el)*sin(az),sin(el),cos(el)*cos(az));vec3 c=atmo(vec3(d.x,abs(d.y),d.z),uSv,uHaze,uSE);
 float hz=exp(-abs(d.y)*5.);c+=(vec3(.0020,.0038,.0085)*(1.1-.35*abs(d.y))+uNg*(.2+2.*hz))*uNight;if(d.y<0.)c*=mix(1.,.35,smoothstep(0.,-.5,d.y));o=vec4(c,1.);}`;
  const SKYF = `uniform sampler2D uSky,uCld;vec3 skyL(vec3 d){float el=asin(clamp(d.y,-1.,1.)),v=sign(el)*sqrt(abs(el)/(PI*.5));return textureLod(uSky,vec2(fract(atan(d.x,d.z)/(2.*PI)),v*.5+.5),0.).rgb;}
vec2 hem(vec3 d){d.y=max(d.y,0.);vec2 p=d.xz/(abs(d.x)+abs(d.z)+d.y);return vec2(p.x+p.y,p.x-p.y)*.5+.5;}
vec3 hemI(vec2 u){u=u*2.-1.;vec2 p=vec2(u.x+u.y,u.x-u.y)*.5;return normalize(vec3(p.x,1.-abs(p.x)-abs(p.y),p.y));}
`;
  /* clouds, drawn a tile at a time into a dome map: a ray march through a slab with light marched toward the sun */
  const CLD = NZ + SKYF + `in vec2 vU;uniform vec3 uLd,uLc,uAmb;uniform float uCov,uT;out vec4 o;
float dens(vec3 p,bool hi){vec3 q=p*vec3(.00042,.0011,.00042)+vec3(uT*.0016,0.,uT*.0007);float h=(p.y-1500.)/1300.;float c=nf(q.xz*.62+4.)*.65+nf(q.xz*1.9+11.)*.35;float cv=smoothstep(1.-uCov,1.-uCov+.34,c);float s=smoothstep(0.,.16,h)*smoothstep(1.,.35+.5*cv,h);float d=cv*s;if(d<.01)return 0.;
 float n=n3(q*6.)*.5+n3(q*13.)*.27;if(hi)n+=n3(q*29.)*.15+n3(q*61.)*.08;else n+=.115;return sat(d*1.25-(1.-n)*.95+.12)*smoothstep(0.,.25,d);}
void main(){vec3 d=hemI(vU);float t0=1500./max(d.y,.03),t1=2800./max(d.y,.03);vec3 bg=skyL(d);if(d.y<.035){o=vec4(0.,0.,0.,1.);return;}
 const int N=40;float dt=(t1-t0)/float(N),t=t0+dt*h1(gl_FragCoord.xy);vec3 L=vec3(0.);float T=1.;float mu=dot(d,uLd);float g1=.72,g2=-.18;float ph=mix((1.-g1*g1)/pow(1.+g1*g1-2.*g1*mu,1.5),(1.-g2*g2)/pow(1.+g2*g2-2.*g2*mu,1.5),.42)*.25;
 for(int i=0;i<N;i++){vec3 p=d*t;float k=dens(p,true);if(k>.004){float od=0.;for(int j=1;j<=5;j++){float s=float(j*j)*17.;od+=dens(p+uLd*s,false)*float(2*j-1)*17.;}
   float bt=exp(-od*.03)*.72+exp(-od*.008)*.28;float pw=1.-exp(-k*9.);float h=(p.y-1500.)/1300.;vec3 S=uLc*bt*ph*mix(1.,pw,.55)*2.+uAmb*(.42+.7*h);float a=exp(-k*dt*.021);L+=T*(1.-a)*S;T*=a;if(T<.015)break;}t+=dt;}
 float fd=smoothstep(.035,.17,d.y);L=mix(bg*(1.-T),L,mix(.35,1.,fd));o=vec4(L*fd,mix(1.,T,fd));}`;
  /* ---------- shared lighting pieces ---------- */
  const BR = `
vec3 brdf(vec3 N,vec3 V,vec3 L,vec3 df,vec3 F0,float r){vec3 H=normalize(V+L);float nl=dot(N,L);if(nl<=0.)return vec3(0.);float nv=max(dot(N,V),1e-3),nh=sat(dot(N,H)),vh=sat(dot(V,H)),a=max(r*r,.006),a2=a*a,d=nh*nh*(a2-1.)+1.;float D=a2/(PI*d*d),vs=.5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2)+1e-5);return (df+PI*D*vs*(F0+(1.-F0)*p5(1.-vh)))*nl;}
vec3 envB(vec3 F0,float r,float nv){vec4 q=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y;vec2 ab=vec2(-1.04,1.04)*a+q.zw;return F0*ab.x+ab.y;}
uniform vec3 uSh[9];vec3 shE(vec3 n){return max(uSh[0]+uSh[1]*n.y+uSh[2]*n.z+uSh[3]*n.x+uSh[4]*(n.x*n.y)+uSh[5]*(n.y*n.z)+uSh[6]*(3.*n.z*n.z-1.)+uSh[7]*(n.x*n.z)+uSh[8]*(n.x*n.x-n.y*n.y),vec3(0.));}
`;
  const SHADOW = `uniform sampler2DArrayShadow uSA;uniform mat4 uL0,uL1,uL2;uniform vec4 uSt,uSb;
const vec2 PD[12]=vec2[12](vec2(-.326,-.406),vec2(-.840,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.480),vec2(.519,.767),vec2(.185,-.893),vec2(.507,.064),vec2(.896,.412),vec2(-.322,-.933),vec2(-.792,-.598));
float sm1(float l,vec2 u,float z){return texture(uSA,vec4(u,l,z));}
float pcf(float l,vec3 p,float r,mat2 R){float a=0.;for(int i=0;i<NTAP;i++)a+=sm1(l,p.xy+R*PD[i]*r,p.z);return a/float(NTAP);}
#ifdef SOFT
/* sharp where something touches what it shades, soft where it is high above, like the real sun. How high is found by asking again
   a little closer to the sun. ex: metres the map covers. Returns the lit share */
float pcss(float l,vec3 p,mat2 R,float ex,float mn,float ta){float w=.15/ex,n=0.;vec4 a=vec4(0.);for(int i=0;i<4;i++){vec2 u=p.xy+R*PD[i*3]*w;float b=1.-sm1(l,u,p.z);n+=b;if(b>.01)a+=b*(1.-vec4(sm1(l,u,p.z-1./280.),sm1(l,u,p.z-2.5/280.),sm1(l,u,p.z-6./280.),sm1(l,u,p.z-12./280.)));}
 if(n<.01)return 1.;a/=n;float h=.4+a.x*1.2+a.y*2.4+a.z*4.5+a.w*6.,r=clamp(.006+.0080*h,mn,.15);return pcf(l,vec3(p.xy,p.z-r*min(ta,2.5)/280.),r/ex,R);}
#endif
float shadow(vec3 P,vec3 N,float nl,float z,float nse){if(uSt.w<.5)return 1.;float an=nse*6.2832;mat2 R=mat2(cos(an),sin(an),-sin(an),cos(an));float sl=sqrt(sat(1.-nl*nl))+.25;
 vec3 q=(uL0*vec4(P+N*uSt.x*1.6*sl,1.)).xyz*.5+.5;vec2 e=abs(q.xy-.5);if(max(e.x,e.y)<.485&&q.z<1.){
#ifdef SOFT
  float s=pcss(0.,vec3(q.xy,q.z-uSb.x),R,18.,.014,sl/max(abs(nl),.2));
#else
  float s=pcf(0.,vec3(q.xy,q.z-uSb.x),uSb.w*.0014,R);
#endif
  float b=smoothstep(.42,.485,max(e.x,e.y));if(b>0.){vec3 q1=(uL1*vec4(P+N*uSt.y*1.6*sl,1.)).xyz*.5+.5;s=mix(s,pcf(1.,vec3(q1.xy,q1.z-uSb.y),.0011,R),b);}return s;}
 q=(uL1*vec4(P+N*uSt.y*1.6*sl,1.)).xyz*.5+.5;e=abs(q.xy-.5);if(max(e.x,e.y)<.485&&q.z<1.)return pcf(1.,vec3(q.xy,q.z-uSb.y),.0011,R);
 q=(uL2*vec4(P+N*uSt.z*1.4*sl,1.)).xyz*.5+.5;e=abs(q.xy-.5);if(max(e.x,e.y)<.49&&q.z<1.)return mix(pcf(2.,vec3(q.xy,q.z-uSb.z),.0009,R),1.,smoothstep(.44,.49,max(e.x,e.y)));return 1.;}
`;
  /* ---------- the lighting pass ---------- */
  const LVS = `const vec2 p[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3));out vec2 vU;out vec3 vR;uniform vec3 uF0,uFx,uFy;void main(){vec2 q=p[gl_VertexID];vU=q*.5+.5;vR=uF0+q.x*uFx+q.y*uFy;gl_Position=vec4(q,0.,1.);}`;
  const LFS = NZ + SKYF + BR + SHADOW + `
in vec2 vU;in vec3 vR;out vec4 o;
uniform sampler2D uG0,uG1,uG2,uD,uA,uGi,uCity,uHist;uniform samplerCube uEnv;uniform sampler2DShadow uLS;
uniform vec4 uPr;uniform vec3 uCam,uSun,uSunC,uSv,uSdC,uGndC,uFogT;uniform float uNight,uFr,uT,uFogD,uAoOn,uSsr,uWet,uExp,uStar,uVol,uSr,uMoon,uPk,uShf,uGk;uniform vec4 uCM;uniform mat4 uPVP,uVN;uniform vec2 uPx;
uniform vec3 uFoc;uniform int uNL;uniform vec4 uLp[NLIGHT],uLc[NLIGHT],uLd[NLIGHT];uniform mat4 uLSM[2];uniform vec4 uLSi;
float lz(float d){return uPr.w/(d*2.-1.+uPr.z);}
vec3 stars(vec3 d){if(uStar<.01||d.y<.02)return vec3(0.);vec3 q=d*190.;vec3 i=floor(q);float r=h1(i.xy+i.z*37.);vec3 f=fract(q)-.5;float s=smoothstep(.12,.0,length(f-.3*(h3(i.xy+i.z*11.)-.5)))*step(.985,r);return mix(vec3(.7,.8,1.),vec3(1.,.85,.7),h1(i.yz))*s*uStar*(r-.985)*70.*smoothstep(.02,.25,d.y);}
vec3 sky(vec3 d){vec3 c=skyL(d);float an=acos(min(dot(d,uSv),1.));float x=an/uSr;c+=uSdC*smoothstep(1.,.86,x)*(1.-.45*x*x)*smoothstep(-.004,.001,d.y);c+=min(uSdC,vec3(90.))*(exp(-an*26.)*.060+exp(-an*9.)*.010+exp(-an*3.5)*.0016);   // the disc, and the glow around it
 if(uMoon>.001){float mm=acos(min(dot(d,uSun),1.));c+=vec3(.30,.36,.50)*uMoon*(exp(-mm*24.)*.10+exp(-mm*5.)*.016);}
 c+=stars(d);vec4 cl=textureLod(uCld,hem(d),0.);return d.y>0.?c*cl.a+cl.rgb:c;}
vec3 skyM(vec3 d){vec3 c=skyL(d);vec4 cl=textureLod(uCld,hem(d),0.);return c*cl.a+cl.rgb;}
/* the street around the player, already blurred for this roughness (see PFE in passes.js) */
vec3 envm(vec3 R,float r){return textureLod(uEnv,R,r<.5?r*4.:min(2.+(r-.5)*2.857,3.)).rgb;}
/* in a room the mirror stands in the middle of a box, so what you see in it can be put exactly where it belongs. uBs: half the size of the room, 0 on the street */
uniform vec3 uBp,uBs;vec3 boxed(vec3 P,vec3 R){if(uBs.x<=0.)return R;vec3 q=P-uBp,r=R+vec3(1e-5),t=(sign(r)*uBs-q)/r;return q+r*max(min(min(t.x,t.y),t.z),0.);}
/* where things meet: walk a short way toward the light through the depth picture and see if something is in the way */
#if NCT>0
float contact(vec3 P,vec3 N,vec3 l,float L,float z,float nse){vec4 a=uVN*vec4(P+N*(.004+.0011*z),1.),b=uVN*vec4(l*L,0.);for(int i=0;i<NCT;i++){float t=(float(i)+.25+.75*nse)/float(NCT);vec4 q=a+b*(t*(.3+.7*t));vec2 u=q.xy/q.w*.5+.5;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)break;float dz=q.w-lz(textureLod(uD,u,0.).r);if(dz>.003+.0016*z&&dz<L*.5+.012*z)return smoothstep(.5,1.,t);}return 1.;}
#endif
/* what a smooth surface mirrors: a ray through the depth picture, read from the last frame. What is not on screen comes from the
   street mirror instead */
float ssr(vec3 P,vec3 N,vec3 R,float z,float nse,float r,out vec3 hc){float st=.22+z*.032;vec3 q=P+N*(.02+.002*z);float t=st*(.25+nse);hc=vec3(0.);for(int i=0;i<NSSR;i++){vec4 h=uVN*vec4(q+R*t,1.);if(h.w<.1)return 0.;vec2 u=h.xy/h.w*.5+.5;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)return 0.;float dz=h.w-lz(textureLod(uD,u,0.).r);
  if(dz>0.&&dz<st*1.5+t*.10){float lo=max(t-st,0.),hi=t;vec2 hu=u;float gz=dz;for(int j=0;j<5;j++){float m=(lo+hi)*.5;vec4 g=uVN*vec4(q+R*m,1.);vec2 gu=g.xy/g.w*.5+.5;float e=g.w-lz(textureLod(uD,gu,0.).r);if(e>0.){hi=m;hu=gu;gz=e;}else lo=m;}
   if(gz>.10+hi*.05+z*.01)return 0.;vec4 k=uPVP*vec4(q+R*hi,1.);vec2 v=k.xy/k.w*.5+.5;vec2 ed=smoothstep(vec2(0.),vec2(.09),v)*smoothstep(vec2(0.),vec2(.09),1.-v);hc=min(textureLod(uHist,v,r*6.).rgb,vec3(24.));return ed.x*ed.y;}t+=st;st*=1.2;}return 0.;}
float airl(vec3 ro,vec3 rd,vec3 lp,float tm){vec3 q=ro-lp;float b=dot(rd,q),c=dot(q,q),s=1./sqrt(max(c-b*b,.02));return s*(atan((tm+b)*s)-atan(b*s));}
void main(){
 float d=textureLod(uD,vU,0.).r;vec3 rd=normalize(vR);float nse=ign(gl_FragCoord.xy,uFr);
 vec3 c;float tm,sha=1.;
 if(d>=1.){c=sky(rd);tm=400.;if(uAoOn>.5)sha=textureLod(uA,vU,0.).z;}
 else{
 float z=lz(d);vec3 P=uCam+vR*z;tm=length(P-uCam);vec4 a0=textureLod(uG0,vU,0.),a1=textureLod(uG1,vU,0.),a2=textureLod(uG2,vU,0.);
 vec3 N=octD(a1.xy),V=-rd,alb=a0.rgb*a0.rgb;float r=a1.z,metal=a2.r,ao=a2.b,f0=a2.a*.08;int sm=int(a1.w*3.+.5);float em=a2.g*a2.g*32.;bool wt=abs(metal-.25)<.05;if(wt)metal=0.;
 float aos=1.;vec3 gi=vec3(0.);if(uAoOn>.5){vec2 uh=vU/uPx*.5-.5,fi=floor(uh),ff=uh-fi;vec2 hp=uPx*2.;float w=0.;aos=0.;sha=0.;for(int i=0;i<4;i++){vec2 of=vec2(float(i&1),float(i>>1));vec2 au=(fi+of+.5)*hp;vec3 q=textureLod(uA,au,0.).xyz;float k=(of.x>.5?ff.x:1.-ff.x)*(of.y>.5?ff.y:1.-ff.y)*(1./(.0006+abs(q.y*200.-z)/(z+1.)))+1e-5;aos+=q.x*k;sha+=q.z*k;w+=k;
#if NGI>0
  gi+=textureLod(uGi,au,0.).rgb*k;
#endif
 }aos/=w;sha/=w;gi/=w;}
 // how much sky this spot can see (streets between buildings, under trees)
 vec2 cu=(P.xz+N.xz*.7-uCM.xy)*uCM.zw;vec4 cm=textureLod(uCity,cu,0.);float sv=mix(cm.a,1.,smoothstep(1.,11.,P.y));if(cu.x<0.||cu.y<0.||cu.x>1.||cu.y>1.){sv=1.;cm.rgb=vec3(0.);}
 float occ=min(ao,aos)*mix(1.,ao,.35);
 vec3 dfc=alb*(1.-metal)*a0.a,F0=mix(vec3(f0),alb,metal);float nl=dot(N,uSun),nv=max(dot(N,V),1e-3);
 float shd=0.;if(nl>-.25||sm==1)shd=shadow(P,N,nl,z,nse);
#if NCT>0
 if(shd>.02&&z<70.&&(nl>0.||sm==1)&&!wt)shd*=contact(P,sm==1?normalize(N+uSun):N,uSun,mix(.16,1.6,sat(z/40.)),z,nse);
#endif
 vec3 sun=uSunC*shd;vec3 L=vec3(0.);
 vec3 E0=shE(N),E=E0*sv;float up=sat(-N.y*.5+.5);E+=uGndC*(up*sv*.9+(1.-sv)*(.34-.12*N.y));   // light bounced off the ground, also in under roofs
 // close to the player the light comes from the real picture of the street around them: which sky is open, which walls glow
 float wp=uPk*exp(-dot(P-uFoc,P-uFoc)*.012);if(wp>.01){vec4 q=textureLod(uEnv,N,4.);E=mix(E,E0*q.a+q.rgb,wp);}
 vec3 am=dfc*E*occ;am*=mix(vec3(1.),1.+.35*alb,1.-occ);am+=dfc*gi*uGk*mix(1.,ao,.5);
 if(sm==1){float w=.35;L+=sun*dfc*max((nl+w)/(1.+w),0.)*mix(1.,occ,.7);float bk=pow(sat(dot(rd,uSun)*.5+.5),4.)*1.3+.3;L+=sun*dfc*vec3(1.35,1.2,.3)*bk*.5*sat(.6-nl)*occ;L+=brdf(N,V,uSun,vec3(0.),F0*.5,max(r,.45))*sun*.6;am*=1.08;}
 else if(sm==2){vec3 w=vec3(.32,.14,.08);vec3 q=max((vec3(nl)+w)/((1.+w)*(1.+w)),0.);L+=sun*(dfc*q+brdf(N,V,uSun,vec3(0.),vec3(.028),r)*.9);}
 else L+=brdf(N,V,uSun,dfc,F0,r)*sun;
 // reflections
 vec3 R=reflect(rd,N);R=normalize(mix(R,N,r*r*.6));vec3 sp=vec3(0.);float so=sat(pow(nv+occ,exp2(-14.*r-1.))-1.+occ);
 float svr=mix(mix(1.,sv,.6*(1.-abs(R.y)*.5)),1.,wp);vec3 Rb=boxed(P,R);vec3 ev=envm(Rb,r)*svr;float hor=sat(1.+1.2*dot(R,N));ev*=hor*hor;
 vec3 mir;float mk=0.;if(uSsr>.5&&((r<.40&&metal<.95)||sm==3||wt)&&z<90.)mk=ssr(f0>.058&&sm==0?P+N*.07:P,N,wt?normalize(vec3(R.x,abs(R.y)+.004,R.z)):R,z,nse,sm==3?.06:r,mir)*(sm==3?1.:1.-smoothstep(.24,.40,r));
 if(wt)ev=skyM(normalize(vec3(R.x,abs(R.y)+.012+r*.16,R.z)));ev=mix(ev,mir,sm==3?0.:mk);
 if(sm==3){ // car paint: colour and metal flakes under a clear coat
  float cl=1.-.75*smoothstep(.08,.45,r);vec3 B=envm(Rb,.42)*envB(mix(vec3(.05),alb,.55),.5,nv)*so*svr;float cf=(.045+.955*p5(1.-nv))*cl;vec3 cc=mix(textureLod(uEnv,Rb,.35+r*5.).rgb*hor*hor*svr,mir,mk);sp=B*(1.-cf)+cc*cf*so;L+=brdf(N,V,uSun,vec3(0.),vec3(.045)*cl,max(r,.075))*sun;am*=.92;}
 else sp=ev*envB(F0,r,nv)*so;
 // lamps, headlights, police lights, muzzle flashes
 vec3 lm=vec3(0.);
 for(int i=0;i<uNL;i++){vec3 q=uLp[i].xyz-P;float d2=dot(q,q),rr=uLp[i].w;if(d2>rr*rr)continue;float dl=sqrt(d2);vec3 l=q/dl;float w=sq(sat(1.-sq(d2/(rr*rr))));float k=w/(d2+.6+uLc[i].w*uLc[i].w*3.);float cn=uLd[i].w;if(cn>-1.){float ca=dot(-l,uLd[i].xyz);k*=smoothstep(cn,cn+(1.-cn)*.55,ca);}if(k<1e-5)continue;
  float ls=1.;if(i<2&&uLSi.x>.5){vec4 h=uLSM[i]*vec4(P+N*.03,1.);if(h.w>0.){vec3 u=h.xyz/h.w*.5+.5;if(u.x>.01&&u.y>.01&&u.x<.99&&u.y<.99&&u.z<1.){vec2 bs=vec2(.5*float(i),0.);float a=0.;float an=nse*6.283;mat2 M=mat2(cos(an),sin(an),-sin(an),cos(an));for(int j=0;j<5;j++)a+=texture(uLS,vec3(clamp(u.xy+M*PD[j]*.0055,.004,.996)*vec2(.5,1.)+bs,u.z-.0012));ls=mix(1.,a*.2,uLSi[1+i]);}}}
  vec3 b=sm==1?dfc*(sat(dot(N,l)*.6+.4)):brdf(N,V,l,dfc,sm==3?vec3(.05):F0,max(r,max(.12,uLc[i].w)));lm+=uLc[i].rgb*b*k*ls;}
 // far lamps come from a map of the whole city's street lighting
 lm+=dfc*cm.rgb*cm.rgb*uNight*UCITY*(.6+.4*N.y)*smoothstep(9.,1.,P.y)*smoothstep(20.,36.,length(P.xz-uFoc.xz));
 c=am+L+sp+lm*mix(1.,occ,.6)+alb*em;
 }
 // haze: colour of the sky low in that direction, thicker near the ground
 {float y=max(rd.y,-.2);vec3 fc=skyL(normalize(vec3(rd.x,.06+max(rd.y,0.)*.5,rd.z)));fc=mix(fc,vec3(lum(fc)),.15)*uFogT;float hf=exp(-max(uCam.y-1.,0.)*.02);float f=d>=1.?0.:1.-exp(-uFogD*hf*max(tm-12.,0.)*(abs(rd.y)>.001?(1.-exp(-rd.y*tm*.016))/(rd.y*tm*.016+1e-5):1.));c=mix(c,fc,sat(f));}
 // sunlight hanging in the air: shafts between buildings and under trees, a glow toward a low sun
 if(uShf>0.){float mu=dot(rd,uSun),g=.62;c+=uSunC*uShf*((1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.0796*.85+.005)*(1.-exp(-min(tm,130.)*.012))*sha*sha;}
 // glow of lamps in damp air
 if(uNight>.02&&uVol>0.){vec3 g=vec3(0.);for(int i=0;i<uNL;i++){if(uLd[i].w>.55)continue;float t=min(tm,60.);vec3 q=uLp[i].xyz-uCam;if(dot(q,q)>3000.)continue;float ag=airl(uCam,rd,uLp[i].xyz,t);ag*=.16+.84*pow(sat(dot(rd,q)/max(length(q),.1)*.5+.5),7.);g+=uLc[i].rgb*ag*ag/(ag+.9);}c+=g*uVol*uNight;}
 o=vec4(min(c,vec3(200.)),0.);
}`;
  /* small mirror of the street around the player, used for reflections in paint, glass and metal */
  const EVS = `layout(location=0)in vec3 aP;layout(location=2)in vec3 aN;layout(location=3)in vec4 aC;layout(location=4)in vec4 aM;layout(location=12)in float aO;uniform mat4 uVP;out vec3 vN,vC,vW;out float vE;flat out vec4 vM;void main(){vN=aN;vC=aC.rgb*aC.rgb;vE=abs(aM.x-PAINT)<.5?0.:aC.a;vM=aM;vW=aP;gl_Position=uVP*vec4(aP,1.);}`;
  const EFS = SKYF + BR + `uniform sampler2DArrayShadow uSA;uniform mat4 uL2;uniform vec4 uMT[NMAT2];uniform sampler2DArray uTA,uTC;uniform vec3 uSun,uSunC,uCam,uGndC,uFogT;uniform float uNight,uFogD,uShOn;uniform sampler2D uCity;uniform vec4 uCM;in vec3 vN,vC,vW;in float vE;flat in vec4 vM;out vec4 o;
void main(){vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;int m=int(vM.x+.5),k=int(uMT[m*2+1].z+.5);vec4 A=textureLod(uTA,vec3(.5,.5,uMT[m*2].x),9.);vec3 a=A.rgb*A.rgb*mix(vec3(1.),2.*vC,A.a);float s=1.;if(uShOn>.5){vec3 q=(uL2*vec4(vW+N*.25,1.)).xyz*.5+.5;if(max(abs(q.x-.5),abs(q.y-.5))<.49)s=texture(uSA,vec4(q.xy,2.,q.z-.001));}
 vec4 cm=textureLod(uCity,(vW.xz+N.xz*.7-uCM.xy)*uCM.zw,0.);vec3 c=a*(uSunC*max(dot(N,uSun),0.)*s+(shE(N)+uGndC*sat(.5-N.y*.5))*mix(cm.a,1.,smoothstep(1.,11.,vW.y)));
 c+=a*cm.rgb*cm.rgb*uNight*UCITY*smoothstep(9.,1.,vW.y);if(k==5||k==7)c=vec3(.02)+(vM.w>.5?vec3(1.,.8,.55)*uNight*.8:vec3(0.));float on=vM.w>.5?1.:uNight;if(k!=5&&k!=7)c+=vC*vE*vE*on*12.;
 vec3 d=vW-uCam;float t=length(d);c=mix(c,skyL(normalize(vec3(d.x,abs(d.y)*.3+.06*t,d.z)))*uFogT,1.-exp(-uFogD*max(t-12.,0.)));o=vec4(min(c,vec3(60.)),0.);}`;
  /* the same small mirror inside a room: lit by its lamps, by what the windows let in, and by the light already bouncing around in it (uFb) */
  const EFI = BR + `uniform vec4 uMT[NMAT2];uniform sampler2DArray uTA;uniform samplerCube uEnv;uniform sampler2DArrayShadow uSA;uniform mat4 uL1;uniform vec3 uSun,uSunC;uniform float uFb,uShOn;uniform int uNL;uniform vec4 uLp[10],uLc[10],uLd[10];in vec3 vN,vC,vW;in float vE;flat in vec4 vM;out vec4 o;
void main(){vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;int m=int(vM.x+.5);vec4 A=textureLod(uTA,vec3(.5,.5,uMT[m*2].x),9.);vec3 a=A.rgb*A.rgb*mix(vec3(1.),2.*vC,A.a),c=shE(N)*.6+textureLod(uEnv,N,4.).rgb*uFb;
 for(int i=0;i<uNL;i++){vec3 q=uLp[i].xyz-vW;float d2=dot(q,q),rr=uLp[i].w;if(d2>rr*rr)continue;vec3 l=q/sqrt(d2);float w=1.-(d2/(rr*rr))*(d2/(rr*rr)),k=w*w/(d2+.6),cn=uLd[i].w;if(cn>-1.)k*=smoothstep(cn,cn+(1.-cn)*.55,dot(-l,uLd[i].xyz));c+=uLc[i].rgb*k*max(dot(N,l),0.);}
 if(uShOn>.5){vec3 q=(uL1*vec4(vW+N*.12,1.)).xyz*.5+.5;c+=uSunC*texture(uSA,vec4(q.xy,1.,q.z-.0012))*max(dot(N,uSun),0.);}
 o=vec4(min(a*c+vC*vE*vE*6.,vec3(30.)),0.);}`;
  const ESK = SKYF + `in vec2 vU;uniform vec3 uF0,uFx,uFy,uGc,uSun;uniform float uNight;out vec4 o;void main(){vec2 q=vU*2.-1.;vec3 d=normalize(uF0+q.x*uFx+q.y*uFy);vec3 c=skyL(d);if(d.y>0.){vec4 cl=textureLod(uCld,hem(d),0.);c=c*cl.a+cl.rgb;}else c=mix(c,uGc,smoothstep(0.,-.06,d.y));o=vec4(min(c,vec3(40.)),smoothstep(-.06,0.,d.y));}`;
  /* glass: car windows and lamp covers, drawn over the finished picture */
  const WFS = `in vec3 vW,vN;in vec4 vC;in vec2 vU;in vec3 vL;flat in vec4 vM;in float vE;
#ifdef DYN
in vec4 vA,vB;
#endif
uniform samplerCube uEnv;uniform vec3 uCam,uSun,uSunC;uniform float uNight;out vec4 o;` + BR + `
void main(){vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 V=normalize(uCam-vW);float nv=sat(dot(N,V)),f=.05+.95*p5(1.-nv);vec3 R=reflect(-V,N);vec3 e=textureLod(uEnv,R,.4).rgb;vec3 s=brdf(N,V,uSun,vec3(0.),vec3(.05),.1)*uSunC*.6;float a=mix(vC.a,1.,f);o=vec4(e*f+s+vC.rgb*.02*shE(N),a);}`;
  /* light and smoke: soft sprites, beams, tracers */
  const FVS = `layout(location=0)in vec3 aP;layout(location=1)in vec2 aU;layout(location=3)in vec4 aC;uniform mat4 uVP,uM;out vec3 vC;out vec2 vU;out float vY;void main(){vC=aC.rgb*aC.rgb;vU=aU;vY=aP.y;gl_Position=uVP*uM*vec4(aP,1.);}`;
  const FFS = `in vec3 vC;in vec2 vU;in float vY;uniform vec3 uCol;uniform float uA,uBeam,uT;out vec4 o;void main(){float f=uA;if(uBeam>.5)f*=pow(max(1.-vY/30.,0.),1.6)*(.65+.35*sin(uT*5.-vY*.5));o=vec4(vC*uCol*f,0.);}`;
  const PVS = `layout(location=0)in vec2 aQ;layout(location=1)in vec4 iP;layout(location=2)in vec4 iC;layout(location=3)in vec4 iX;uniform mat4 uVP;uniform vec3 uCr,uCu;out vec2 vQ;out vec4 vC;flat out float vK;void main(){float c=cos(iX.x),s=sin(iX.x);vec2 q=vec2(aQ.x*c-aQ.y*s,aQ.x*s+aQ.y*c);vec3 w=iX.w>2.5?iP.xyz+(vec3(c,0.,-s)*aQ.x*iX.y+vec3(s,0.,c)*aQ.y*iX.z)*iP.w:iP.xyz+(uCr*q.x*iX.y+uCu*q.y*iX.z)*iP.w;vQ=aQ;vC=iC;vK=iX.w;gl_Position=uVP*vec4(w,1.);}`;
  const PFS = NZ + `in vec2 vQ;in vec4 vC;flat in float vK;uniform vec3 uAmb;out vec4 o;void main(){float d=length(vQ);if(vK<.5){float a=sat(1.-d);a*=a;if(vK>.1&&vK<.3)a*=.045/(.045+d*d);else if(vK>.3){vec2 q=abs(vQ),r=abs(vec2(vQ.x+vQ.y,vQ.x-vQ.y))*.7071;a=exp(-d*d*150.)+exp(-d*9.5)*.20+a*a*(.016+.10*exp(-q.y*42.)+.05*exp(-min(r.x,r.y)*60.));}o=vec4(vC.rgb*a*vC.a,0.);}else if(vK<1.5){float n=nf(vQ*2.2+vC.xy*30.);float a=smoothstep(1.,.15,d+(.5-n)*.9)*vC.a;o=vec4(vC.rgb*uAmb*a,a);}else if(vK>3.5){vec2 q=vQ*2.6+vC.xy*0.+vK*7.;float n=nf(q+floor(vC.r*999.))*.7+nf(q*4.)*.3,a=smoothstep(1.02,.30,d+(n-.5)*.95)*(.55+.45*smoothstep(.9,.1,d))*vC.a;o=vec4(vC.rgb*uAmb*a,a);}else if(vK>2.5){float n=nf(gl_FragCoord.xy*.35);float a=smoothstep(1.,.55,abs(vQ.x))*vC.a*(.75+.5*n);o=vec4(vC.rgb*uAmb*a,a);}else{float a=sat(1.-abs(vQ.x))*sat(1.-abs(vQ.y));o=vec4(vC.rgb*uAmb*a*vC.a,a*vC.a*.6);}}`;
  /* fire and smoke cut out of simulated explosions (tools/fx). A frame holds heat, light from above, light from the side and
     cover, so the same smoke is lit by this moment's sun. iP: x y z half-width (minus: mirrored) | iF: frame, sheet (0 blast,
     1 flames, 2 puff), turn, alpha | iX: heat, soot (0 black .. 1 dusty), height / width, how much of it is left */
  const UNP = `uniform sampler2D uC;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy),s=textureSize(uC,0)/2;o=vec4(texelFetch(uC,p,0).g,texelFetch(uC,p+ivec2(s.x,0),0).g,texelFetch(uC,p+ivec2(0,s.y),0).g,texelFetch(uC,p+s,0).g);}`;
  const BVS = `layout(location=0)in vec2 aQ;layout(location=1)in vec4 iP;layout(location=2)in vec4 iF;layout(location=3)in vec4 iX;uniform mat4 uVP;uniform vec3 uCr,uCu,uCam,uSunS;out vec2 vQ;out float vZ;flat out vec4 vF,vX;flat out vec3 vS;
void main(){int k=int(iF.y+.5);float c=cos(iF.z),s=sin(iF.z),hw=abs(iP.w);vec3 rt=k<2?normalize(vec3(uCr.x,0.,uCr.z)):uCr,up=k<2?normalize(mix(vec3(0.,1.,0.),uCu,.3)):uCu;vec2 q=k<2?vec2(aQ.x,(aQ.y+.93)*iX.z):aQ*vec2(1.,iX.z);vec2 r=vec2(q.x*c-q.y*s,q.x*s+q.y*c);
 vec3 w=iP.xyz+(rt*r.x+up*r.y)*hw,e=uCam-w;float l=length(e);w+=e/l*min(hw*(k==0?.30:k==1?.45:.2),l*.4);vQ=vec2(aQ.x*sign(iP.w),aQ.y);vF=iF;vX=iX;vS=vec3((uSunS.x*c+uSunS.y*s)*sign(iP.w),uSunS.y*c-uSunS.x*s,uSunS.z);gl_Position=uVP*vec4(w,1.);vZ=gl_Position.w;}`;
  const BFS = NZ + `in vec2 vQ;in float vZ;flat in vec4 vF,vX;flat in vec3 vS;uniform sampler2D uB0,uB1,uD;uniform vec4 uPr;uniform vec3 uSunC,uAmb,uGnd,uFogC;uniform float uHeat,uT,uFogD;out vec4 o;
float lz(float d){return uPr.w/(d*2.-1.+uPr.z);}
vec4 cell(int k,float i,vec2 u,float l){if(k==0){i=clamp(i,0.,48.);return textureLod(uB0,(vec2(mod(i,7.),floor(i/7.))+u)/7.,l);}if(k==1){i=mod(i,32.);return textureLod(uB1,(vec2(mod(i,8.),floor(i/8.))+u)*vec2(.125,.1875),l);}i=clamp(i,0.,15.);return textureLod(uB1,vec2(0.,.75)+(vec2(mod(i,8.),floor(i/8.))+u)*.125,l);}
vec3 burn(float s,float h){s=min(s*h,1.);return vec3(9.5*pow(s,1.42),7.4*pow(s,2.12),6.*pow(s,4.));}   // red, orange, yellow, white as it gets hotter
void main(){float zs=lz(texelFetch(uD,ivec2(gl_FragCoord.xy),0).r);int k=int(vF.y+.5);float soft=sat((zs-vZ)/(k==0?1.3:.6))*sat((vZ-.35)/1.1);if(soft<=0.)discard;float f=vF.x,i=floor(f);vec2 u=vec2(vQ.x,-vQ.y)*.5+.5,nq=vQ*(k==0?3.4:1.7)+vec2(vF.z*3.+vX.y*9.,-uT*(k==1?1.6:.5));float n1=nf(nq),n2=nf(nq+31.);
 u=clamp(u+(vec2(n1,n2)-.5)*(k==0?.018:.03),.006,.994);float l=max(log2(max(fwidth(vQ.x)*.5*(k==0?192.:128.),1e-3)),0.);vec4 a=mix(cell(k,i,u,l),cell(k,i+1.,u,l),f-i);
 a*=k<2?smoothstep(1.,k==0?.90:.95,u.y):1.;float left=vX.w,A=a.a*smoothstep(0.,.5,left*1.35-n1*.62*step(left,.999))*min(vF.w,1.)*soft,side=a.b*2.-1.,top=a.g;vec3 as=abs(vS);float lit=(as.y*(vS.y>0.?top:(1.-top)*.6)+as.x*sat(.40+.95*side*sign(vS.x))+max(vS.z,0.)*.5)/(as.x+as.y+as.z+.01);
 vec3 alb=vX.y<1.?mix(vec3(.018,.017,.0165),vec3(.36,.32,.275),vX.y):vec3(.36,.32,.275)*vX.y,g=cell(k,i,u,4.5).rrr,L=mix(uGnd,uAmb,.3+.7*top)*(.45+.55*top)+uSunC*lit*1.15;
 float ht=k==2?vX.x*.5:a.r*a.r;vec3 fire=k==2?burn(ht,1.)*a.a*(.35+.65*top)*uHeat:burn(ht,vX.x)*uHeat;L=L*mix(1.,.06,smoothstep(.0,.14,ht))+(k==2?vec3(0.):burn(g.r*g.r,vX.x)*uHeat*.35);vec3 c=alb*L;c=mix(c,uFogC,1.-exp(-uFogD*max(vZ-12.,0.)));o=vec4(c*A+min(fire,vec3(60.))*vF.w*soft*smoothstep(0.,.35,left),A);}`;
  /* ---------- after the picture is lit ---------- */
  const TAA = `in vec2 vU;uniform sampler2D uC,uH,uD,uVl;uniform vec2 uIR,uOR,uJ;uniform mat4 uIV,uPVP;uniform float uRst,uHasV;uniform vec4 uTn;out vec4 o;
vec3 tm(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));}vec3 it(vec3 c){return c/max(1.-max(c.r,max(c.g,c.b)),1e-3);}
vec3 yc(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}vec3 cy(vec3 c){float t=c.x-c.z;return vec3(t+c.y,c.x+c.z,t-c.y);}
vec3 hist(vec2 u){vec2 p=u*uOR,c=floor(p-.5)+.5,f=p-c;float C=uTn.z;vec2 w0=C*f*(-1.+f*(2.-f)),w1=1.+f*f*(C-3.+(2.-C)*f),w2=f*(C+f*(3.-2.*C+(C-2.)*f)),w3=C*f*f*(f-1.),w12=w1+w2,o12=w2/w12;vec2 a=(c-1.)/uOR,b=(c+o12)/uOR,d=(c+2.)/uOR;
 vec3 r=textureLod(uH,vec2(b.x,a.y),0.).rgb*w12.x*w0.y+textureLod(uH,vec2(a.x,b.y),0.).rgb*w0.x*w12.y+textureLod(uH,b,0.).rgb*w12.x*w12.y+textureLod(uH,vec2(d.x,b.y),0.).rgb*w3.x*w12.y+textureLod(uH,vec2(b.x,d.y),0.).rgb*w12.x*w3.y;float w=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y;return max(r/w,0.);}
void main(){vec2 q=vU*uIR;ivec2 ip=ivec2(floor(q+uJ)),mx=ivec2(uIR)-1;vec3 s=vec3(0.),m1=vec3(0.),m2=vec3(0.),mn=vec3(9.),mxx=vec3(-9.);float w=0.,wm=0.,cd=2.,rx=0.;ivec2 cp=ip;
#ifndef LITE
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
#define TAPS 9.
#else
 for(int j=0;j<5;j++){int x=j==1?1:j==2?-1:0,y=j==3?1:j==4?-1:0;
#define TAPS 5.
#endif
  ivec2 i=clamp(ip+ivec2(x,y),ivec2(0),mx);vec4 tx=texelFetch(uC,i,0);rx=max(rx,tx.a);vec3 c=yc(tm(tx.rgb));vec2 e=vec2(ip+ivec2(x,y))+.5-uJ-q;float k=exp(-2.2*dot(e,e));s+=c*k;w+=k;wm=max(wm,k);m1+=c;m2+=c*c;mn=min(mn,c);mxx=max(mxx,c);float dd=texelFetch(uD,i,0).r;if(dd<cd){cd=dd;cp=i;}}
 vec3 cur=s/w;vec2 pu;vec2 vl=uHasV>.5?texelFetch(uVl,cp,0).xy:vec2(9.);if(vl.x<8.)pu=vU-vl;else{vec4 h=uIV*vec4(vU*2.-1.,cd*2.-1.,1.);h=uPVP*vec4(h.xyz/h.w,1.);pu=h.xy/h.w*.5+.5;}
 if(uRst>.5||pu.x<0.||pu.y<0.||pu.x>1.||pu.y>1.){o=vec4(it(cy(cur)),1.);return;}
 vec3 h=yc(tm(hist(pu)));m1/=TAPS;m2/=TAPS;vec3 sd=sqrt(max(m2-m1*m1,0.));float vv=length((pu-vU)*uOR);float g=mix(1.6,uTn.w,sat(vv*.08));vec3 lo=max(mn,m1-g*sd),hi=min(mxx,m1+g*sd);
 vec3 ce=(lo+hi)*.5,ex=(hi-lo)*.5+1e-4,dv=h-ce,ts=abs(dv/ex);float mt=max(ts.x,max(ts.y,ts.z));if(mt>1.)h=ce+dv/mt;
 float al=mix(uTn.x,uTn.y,sat(vv*.12))*clamp(wm*1.25,.35,1.);al=max(al,rx*.30);al=max(al,min((mt-1.)*.12,.25)*sat(vv*.3));o=vec4(it(cy(mix(h,cur,al))),1.);}`;   // where something new comes into view while you move, the picture so far is no help: take more of the new one
  const BDN = `in vec2 vU;uniform sampler2D uC;uniform vec2 uPx;uniform float uThr;out vec4 o;vec3 S(float x,float y){return min(textureLod(uC,vU+vec2(x,y)*uPx,0.).rgb,vec3(80.));}float kw(vec3 c){return 1./(1.+lum(c)*.25);}
void main(){vec3 a=S(-2.,2.),b=S(0.,2.),c=S(2.,2.),d=S(-2.,0.),e=S(0.,0.),f=S(2.,0.),g=S(-2.,-2.),h=S(0.,-2.),i=S(2.,-2.),j=S(-1.,1.),k=S(1.,1.),l=S(-1.,-1.),m=S(1.,-1.);
 if(uThr>.5){vec3 q=(j+k+l+m)*.25,r1=(a+b+d+e)*.25,r2=(b+c+e+f)*.25,r3=(d+e+g+h)*.25,r4=(e+f+h+i)*.25;float w0=kw(q)*.5,w1=kw(r1)*.125,w2=kw(r2)*.125,w3=kw(r3)*.125,w4=kw(r4)*.125;o=vec4((q*w0+r1*w1+r2*w2+r3*w3+r4*w4)/(w0+w1+w2+w3+w4),1.);}
 else o=vec4(e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125,1.);}`;
  /* straight to a quarter of the size with four reads, each of them four pixels. Single very bright pixels count less */
  const BD4 = `in vec2 vU;uniform sampler2D uC;uniform vec2 uPx;out vec4 o;void main(){vec3 s=vec3(0.);float w=0.;for(int i=0;i<4;i++){vec3 c=min(textureLod(uC,vU+(vec2(i&1,i>>1)*2.-1.)*uPx,0.).rgb,vec3(80.));float k=1./(1.+lum(c)*.25);s+=c*k;w+=k;}o=vec4(s/w,1.);}`;
  const BUP = `in vec2 vU;uniform sampler2D uC,uB;uniform vec2 uPx;uniform float uK;out vec4 o;void main(){vec3 s=vec3(0.);s+=textureLod(uC,vU,0.).rgb*4.;for(int i=0;i<4;i++){vec2 d=vec2(i==0?1.:i==1?-1.:0.,i==2?1.:i==3?-1.:0.);s+=textureLod(uC,vU+d*uPx,0.).rgb*2.;}s+=textureLod(uC,vU+uPx,0.).rgb+textureLod(uC,vU-uPx,0.).rgb+textureLod(uC,vU+vec2(uPx.x,-uPx.y),0.).rgb+textureLod(uC,vU+vec2(-uPx.x,uPx.y),0.).rgb;o=vec4(mix(textureLod(uB,vU,0.).rgb,s/16.,uK),1.);}`;
  const EXPO = `uniform sampler2D uC,uP;uniform float uDt,uRst,uLo,uHi,uKey;out vec4 o;void main(){float l=0.;for(int y=0;y<4;y++)for(int x=0;x<4;x++)l+=log2(max(lum(textureLod(uC,(vec2(x,y)+.5)/4.*vec2(1.,.8),0.).rgb),1e-4));l=exp2(l/16.);float e=clamp(uKey/pow(l,.82),uLo,uHi);float p=texelFetch(uP,ivec2(0),0).r;o=vec4(uRst>.5?e:mix(p,e,1.-exp(-uDt*1.6)),0.,0.,1.);}`;
  const FIN = `in vec2 vU;uniform sampler2D uC,uB,uE,uLe;uniform vec2 uPx;uniform float uAg,uLoc,uBl,uT,uVig,uShp,uDirt,uHurt,uGray,uFade,uSat,uRf;uniform vec3 uTint,uShad,uHigh;uniform float uCon;out vec4 o;
/* film: AgX. Bright colours lose their colour on the way to white like they do on film, instead of clipping, so fire goes red, orange, yellow, white.
   Then a small grade: a bit more contrast and colour than the flat base */
vec3 agx(vec3 v){v=mat3(.842479062,.0423282423,.0423756549,.0784336,.878468636,.0784336,.0792237451,.0791661275,.879142974)*v;v=clamp((log2(max(v,1e-10))+12.47393)/16.5,0.,1.);vec3 x=v*v,y=x*x;v=15.5*y*x-40.14*y*v+31.96*y-6.868*x*v+.4298*x+.1191*v-.00232;
 float l=dot(v,vec3(.2126,.7152,.0722));v=pow(max(v,0.),vec3(1.42));l=pow(max(l,0.),1.42);v=l+(v-l)*1.15;v=mat3(1.196879005,-.0528968518,-.0529716355,-.0980208811,1.15190313,-.0980434501,-.0990297441,-.0989611768,1.151073673)*v;return sat3(v);}
vec3 aces(vec3 c){c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c;vec3 a=c*(c+.0245786)-.000090537,b=c*(.983729*c+.4329510)+.238081;return sat3(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b));}
void main(){float ex=texelFetch(uE,ivec2(0),0).r;vec2 cq=vU-.5;
#ifndef LITE
 vec2 ca=cq*dot(cq,cq)*.0045;vec3 c;c.r=textureLod(uC,vU+ca,0.).r;c.g=textureLod(uC,vU,0.).g;c.b=textureLod(uC,vU-ca,0.).b;
#else
 vec3 c=textureLod(uC,vU,0.).rgb;
#endif
 if(uShp>0.){float l=lum(c),a=lum(textureLod(uC,vU+vec2(uPx.x,0.),0.).rgb),b=lum(textureLod(uC,vU-vec2(uPx.x,0.),0.).rgb),d=lum(textureLod(uC,vU+vec2(0.,uPx.y),0.).rgb),e=lum(textureLod(uC,vU-vec2(0.,uPx.y),0.).rgb),mn=min(l,min(min(a,b),min(d,e))),mx=max(l,max(max(a,b),max(d,e)));float k=sqrt(sat(min(mn,1./ex*2.-mx)/max(mx,1e-3)))*uShp;c*=max(l*(1.+4.*k)-(a+b+d+e)*k,mn*.7)/max(l,1e-5);}   // sharpen brightness only, or strong colours turn grey
 vec3 bl=textureLod(uB,vU,0.).rgb;c=mix(c,bl,uBl);c*=ex;
 if(uLoc>0.){float la=max(lum(textureLod(uLe,vU,0.).rgb)*ex,1e-3)/.20;c*=clamp(pow(la,la<1.?-uLoc:-uLoc*.55),.70,1.9);}   // the eye adapts a little to each part of the picture: shade opens up, bright sky keeps its colour

#ifdef ACES
 c=aces(c*1.05*uTint);float l=lum(c);c=mix(vec3(l),c,uSat);c+=uShad*sq(1.-l)*.06;c=pow(c,vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.12);
#else
 c=agx(c*uTint*uAg);float l=lum(c);c=mix(vec3(l),c,uSat);c+=uShad*sq(1.-l)*.018;
 c=mix(c,c*c*(3.-2.*c),uCon);c*=mix(vec3(1.),uHigh,smoothstep(.25,.9,l));   // deeper shade, and light that has a temperature
#endif
 vec2 q=vU-.5;c*=1.-dot(q,q)*uVig;
 if(uHurt>0.){float e=smoothstep(.2,.75,length(q*vec2(1.,.9)));c=mix(c,vec3(.45,.02,.01),e*uHurt);}
 c=mix(c,vec3(lum(c))*vec3(1.02,1.,.97),uGray);c*=1.-uFade;
 c+=(h1(gl_FragCoord.xy+fract(uT)*61.)-.5)*.016;o=vec4(c,1.);}`;
  /* city map: how much sky each spot on the ground can see, worked out once from a top view of the buildings */
  const VIS = `in vec2 vU;uniform sampler2D uD,uLm;uniform vec2 uSz;uniform float uTop;out vec4 o;float ht(vec2 u){return (1.-textureLod(uD,u,0.).r)*uTop;}void main(){float s=0.;for(int i=0;i<16;i++){float a=float(i)*.3927+h1(gl_FragCoord.xy)*.39;vec2 d=vec2(cos(a),sin(a));float mx=0.;for(int j=1;j<=14;j++){float r=float(j*j)*.17+.25;float h=ht(vU+d*r/uSz)-.6;mx=max(mx,h/r);}s+=1.-mx/sqrt(1.+mx*mx);}s/=16.;o=vec4(textureLod(uLm,vU,0.).rgb,s);}`;
  /* the street outside a window: a picture taken from the door a moment before you went in, put up 12 m behind the glass so it
     moves the right way when you walk past. uE: where it was taken from, uN: which way is out, uT: how much it covers, how far, how bright */
  const ONV = `uniform mat4 uVP;uniform vec3 uO,uX,uY;out vec3 vW;out vec2 vQ;void main(){vQ=vec2(gl_VertexID&1,gl_VertexID>>1);vW=uO+uX*vQ.x+uY*vQ.y;gl_Position=uVP*vec4(vW,1.);}`;
  const ONF = `in vec3 vW;in vec2 vQ;uniform sampler2D uC;uniform vec3 uCam,uE,uN;uniform vec4 uT;uniform float uB;out vec4 o;void main(){vec3 d=vW-uCam;float t=(uT.z-dot(uCam-uE,uN))/max(dot(d,uN),1e-3);vec3 h=uCam+d*t-uE;vec2 q=vec2(dot(h,vec3(-uN.z,0.,uN.x)),h.y)/uT.z/uT.xy;q.x+=uB;q.x=1.-abs(mod(q.x+3.,4.)-2.);q.y=clamp(q.y,-.97,.97);vec3 c=textureLod(uC,q*.5+.5,1.1).rgb;o=vec4(min(c,vec3(30.))*uT.w,1.);}`;
  const CPY = `in vec2 vU;uniform sampler2D uC;out vec4 o;void main(){o=textureLod(uC,vU,0.);}`;
  const BLR = `in vec2 vU;uniform sampler2D uC;uniform vec2 uPx;out vec4 o;void main(){vec4 s=vec4(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)s+=textureLod(uC,vU+vec2(x,y)*uPx,0.);o=s/9.;}`;
  return { COM, NZ, VS, GFS, DFS, SVS, SFS, GVS, GRF, QVS, SKYL, CLD, LVS, LFS, EVS, EFS, EFI, ESK, WFS, FVS, FFS, PVS, PFS, TAA, BDN, BD4, BUP, EXPO, FIN, VIS, CPY, ONV, ONF, BLR, UNP, BVS, BFS, WTV, WTF, MOV, MOF };
})();
