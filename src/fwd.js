/* fwd: the "Smooth" picture. Every surface is lit while it is drawn, straight into one sharp picture with four samples a pixel, the way the
   basketball game does it. No picture is put together from earlier ones, so nothing smears or shimmers while you ride, and the phone reads and writes
   far less memory. The materials, the sun, the lamps, the sky and the mirror of the street are the same ones the other levels use: this file cuts their
   shaders apart (shaders.js) and puts them together again so that they end in shade() and not in a G-buffer.
   The picture is kept as brightness in the eye's own scale (enc), so 10 bits are enough and edges against a bright sky come out even. */
(function () {
  const S = G.SH, cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) throw new Error('fwd: ' + a); return s.slice(i, j); };
  const sub = (s, a, b) => { if (!s.includes(a)) throw new Error('fwd: ' + a.slice(0, 40)); return s.split(a).join(b); };
  /* the sky map is read by which way and how high you look. The chip's own atan and asin are far more exact than a picture of 256 dots needs */
  const SKYF = sub(cut(S.CLD, 'uniform sampler2D uSky', 'in vec2 vU'), 'vec3 skyL(vec3 d){float el=asin(clamp(d.y,-1.,1.)),v=sign(el)*sqrt(abs(el)/(PI*.5));return textureLod(uSky,vec2(fract(atan(d.x,d.z)/(2.*PI)),v*.5+.5),0.).rgb;}',
    `float at2(float y,float x){float a=abs(x),b=abs(y),m=min(a,b)/max(max(a,b),1e-6),s=m*m,r=((-.0464964749*s+.15931422)*s-.327622764)*s*m+m;r=b>a?1.57079637-r:r;r=x<0.?PI-r:r;return y<0.?-r:r;}
vec3 skyL(vec3 d){float y=min(abs(d.y),1.),e=1.57079637-sqrt(1.-y)*(1.5707288+y*(-.2121144+y*(.074261-.0187293*y))),v=sqrt(max(e,0.)/(PI*.5));return textureLod(uSky,vec2(fract(at2(d.x,d.z)/(2.*PI)),(d.y<0.?-v:v)*.5+.5),0.).rgb;}`), BR = cut(S.LFS, '\nvec3 brdf(', 'uniform sampler2DArrayShadow');
  const M3 = 'float mx3(vec3 c){return max(c.r,max(c.g,c.b));}';
  const ENC = `uniform float uExpo;${M3}
vec3 encC(vec3 c){c=max(c,vec3(0.))*uExpo;return sqrt(c/(1.+mx3(c)));}
/* something see-through over the picture. Smoke and glass cover it, light is added to it (on this scale
   a faint glow over a dark street is what matters, so the sum is right for that) */
vec4 encP(vec4 q){vec3 s=max(q.rgb,vec3(0.))*uExpo;s=sqrt(s/(1.+mx3(s))+.012)-.1095;vec4 l=vec4(s,1.-sqrt(1.-clamp(q.a,0.,1.))*(1.-mx3(s)));if(q.a<.004)return l;return mix(vec4(encC(q.rgb/q.a)*q.a,q.a),l,smoothstep(1.,6.,mx3(q.rgb)*uExpo/q.a));}
`;
  const DEC = `uniform float uIx;${M3}vec4 dec(sampler2D s,vec2 u,float l){vec3 x=textureLod(s,u,l).rgb;x*=x;return vec4(min(x/max(1.-mx3(x),.004),vec3(120.))*uIx,1.);}
`;
  /* four soft taps at fixed places: no noise, because no later step would clean it up */
  const SHF = `uniform sampler2DArrayShadow uSA;uniform mat4 uL0,uL1,uL2;uniform vec4 uSt,uSb;
float s4(float l,vec3 p,float r){return .25*(texture(uSA,vec4(p.xy+vec2(-.45,-1.05)*r,l,p.z))+texture(uSA,vec4(p.xy+vec2(1.05,-.45)*r,l,p.z))+texture(uSA,vec4(p.xy+vec2(.45,1.05)*r,l,p.z))+texture(uSA,vec4(p.xy+vec2(-1.05,.45)*r,l,p.z)));}
float shadow(vec3 P,vec3 N,float nl){if(uSt.w<.5)return 1.;float sl=sqrt(sat(1.-nl*nl))+.25;
 vec3 q=(uL0*vec4(P+N*uSt.x*1.8*sl,1.)).xyz*.5+.5;vec2 e=abs(q.xy-.5);float m=max(e.x,e.y);if(m<.485&&q.z<1.){float s=s4(0.,vec3(q.xy,q.z-uSb.x),uSb.w*1.35);float b=smoothstep(.42,.485,m);if(b>0.){q=(uL1*vec4(P+N*uSt.y*1.6*sl,1.)).xyz*.5+.5;s=mix(s,s4(1.,vec3(q.xy,q.z-uSb.y),uSb.w),b);}return s;}
 q=(uL1*vec4(P+N*uSt.y*1.6*sl,1.)).xyz*.5+.5;e=abs(q.xy-.5);if(max(e.x,e.y)<.485&&q.z<1.)return s4(1.,vec3(q.xy,q.z-uSb.y),uSb.w);
 q=(uL2*vec4(P+N*uSt.z*1.4*sl,1.)).xyz*.5+.5;e=abs(q.xy-.5);m=max(e.x,e.y);if(m<.49&&q.z<1.)return mix(texture(uSA,vec4(q.xy,2.,q.z-uSb.z)),1.,smoothstep(.44,.49,m));return 1.;}
`;
  /* light on one point: the same sums as the lighting pass (LFS in shaders.js), without what needs a finished picture (mirrors of the screen, bounced light) */
  const LIT = SKYF + BR + SHF + ENC + `
uniform sampler2D uCity;uniform samplerCube uEnv;uniform vec3 uSun,uSunC,uGndC,uFogT,uFoc,uBp,uBs;uniform float uFogD,uPk;uniform vec4 uCM;uniform int uNL;uniform vec4 uLp[NLIGHT],uLc[NLIGHT],uLd[NLIGHT];
${cut(S.LFS, 'vec3 envm(', '/* in a room')}
vec3 boxed(vec3 P,vec3 R){if(uBs.x<=0.)return R;vec3 q=P-uBp,r=R+vec3(1e-5),t=(sign(r)*uBs-q)/r;return q+r*max(min(min(t.x,t.y),t.z),0.);}
vec3 skyM(vec3 d){vec3 c=skyL(d);vec4 cl=textureLod(uCld,hem(d),0.);return c*cl.a+cl.rgb;}
vec3 haze(vec3 c,vec3 rd,float tm){float f=1.-exp(-uFogD*exp(-max(uCam.y-1.,0.)*.02)*max(tm-12.,0.)*(abs(rd.y)>.001?(1.-exp(-rd.y*tm*.016))/(rd.y*tm*.016+1e-5):1.));if(f<.004)return c;vec3 fc=skyL(normalize(vec3(rd.x,.06+max(rd.y,0.)*.5,rd.z)));fc=mix(fc,vec3(lum(fc)),.15)*uFogT;return mix(c,fc,sat(f));}
/* leaves and grass lie over each other many times, so their light is kept simple: sky, sun from the front and through the leaf, lamps */
vec3 leaf(vec3 P,vec3 N,vec3 rd,float tm,vec3 alb,float ao){
 alb=sat3(alb);alb=mix(vec3(lum(alb)),alb,.84)*vec3(1.04,.97,1.);vec4 cm=textureLod(uCity,(P.xz+N.xz*.7-uCM.xy)*uCM.zw,0.);float sv=mix(cm.a,1.,smoothstep(1.,11.,P.y)),occ=ao*mix(1.,ao,.35),nl=dot(N,uSun),shd=1.;
 if(uSt.w>.5){vec3 q=(uL0*vec4(P,1.)).xyz*.5+.5;vec2 e=abs(q.xy-.5);if(max(e.x,e.y)<.485&&q.z<1.)shd=texture(uSA,vec4(q.xy,0.,q.z-uSb.x*2.));else{q=(uL1*vec4(P,1.)).xyz*.5+.5;e=abs(q.xy-.5);if(max(e.x,e.y)<.485&&q.z<1.)shd=texture(uSA,vec4(q.xy,1.,q.z-uSb.y*2.));else{q=(uL2*vec4(P,1.)).xyz*.5+.5;e=abs(q.xy-.5);if(max(e.x,e.y)<.485&&q.z<1.)shd=texture(uSA,vec4(q.xy,2.,q.z-uSb.z*2.));}}}
 vec3 E=shE(N)*sv+uGndC*(sat(-N.y*.5+.5)*sv*.9+(1.-sv)*(.34-.12*N.y)),am=alb*E*occ;am*=(1.+.35*alb*(1.-occ))*1.08;float bk=pow(sat(dot(rd,uSun)*.5+.5),4.)*1.3+.3;
 vec3 L=uSunC*shd*alb*(max((nl+.35)/1.35,0.)*mix(1.,occ,.7)+vec3(1.35,1.2,.3)*bk*.5*sat(.6-nl)*occ),lm=vec3(0.);
 for(int i=0;i<uNL;i++){vec3 q=uLp[i].xyz-P;float d2=dot(q,q),rr=uLp[i].w;if(d2>rr*rr)continue;vec3 l=q*inversesqrt(d2);float w=sq(sat(1.-sq(d2/(rr*rr)))),k=w/(d2+.6+uLc[i].w*uLc[i].w*3.),cn=uLd[i].w;if(cn>-1.)k*=smoothstep(cn,cn+(1.-cn)*.55,dot(-l,uLd[i].xyz));lm+=uLc[i].rgb*alb*(sat(dot(N,l)*.6+.4))*k;}
 lm+=alb*cm.rgb*cm.rgb*uNight*UCITY*(.6+.4*N.y)*smoothstep(9.,1.,P.y)*smoothstep(20.,36.,length(P.xz-uFoc.xz));
 return haze(am+L+lm*mix(1.,occ,.6)+alb*.012*E,rd,tm);}
#ifdef STREET
/* a damp street is a mirror. The reflected ray walks through the picture before this one until it is behind something there, and takes its colour.
   uPc: how that picture's depth reads, how long the damp makes the streaks, on or off */
uniform sampler2D uPv,uPd;uniform mat4 uPM;uniform vec4 uPc;
vec4 mirror(vec3 P,vec3 R,float r){
 float nse=ign(gl_FragCoord.xy,0.),t=.12+.16*nse,st=.34;vec2 hit=vec2(-1.);float th=0.;
 for(int i=0;i<13;i++){t+=st;st*=1.34;vec4 q=uPM*vec4(P+R*t,1.);if(q.w<.1)break;vec2 u=q.xy/q.w*.5+.5;if(u.x<.002||u.x>.998||u.y>.998||u.y<0.)break;
  float w=uPc.y/(textureLod(uPd,u,0.).r*2.-1.+uPc.x),d=q.w-w;if(d>.02&&d<st*1.1+.25){float a=t-st/1.34,b=t;for(int k=0;k<4;k++){float m=.5*(a+b);vec4 z=uPM*vec4(P+R*m,1.);vec2 v=z.xy/z.w*.5+.5;if(z.w>uPc.y/(textureLod(uPd,v,0.).r*2.-1.+uPc.x))b=m;else a=m;u=v;}hit=u;th=b;break;}}
 if(hit.x<0.)return vec4(0.);
 float bl=(.0016+.012*r)*min(th,9.)*(.6+.4*nse);vec3 c=vec3(0.);for(int k=-2;k<=2;k++){vec3 x=textureLod(uPv,hit+vec2(float(k&1)*.25,float(k))*bl*vec2(.35,1.),0.).rgb;x*=x;c+=min(x/max(1.-mx3(x),.02),vec3(24.))/uExpo;}
 vec2 e=min(hit,1.-hit);return vec4(c*.2,smoothstep(0.,.07,min(e.x,e.y))*(1.-smoothstep(14.,34.,th)));}
#endif
vec3 shade(vec3 P,vec3 N,vec3 rd,float tm,vec3 alb,float df,float r,float metal,float e,float ao,float f0,int sm){
 alb=sat3(alb);f0*=.08;r=clamp(r,.03,1.);vec3 V=-rd;
 vec2 cu=(P.xz+N.xz*.7-uCM.xy)*uCM.zw;vec4 cm=textureLod(uCity,cu,0.);float sv=mix(cm.a,1.,smoothstep(1.,11.,P.y));if(cu.x<0.||cu.y<0.||cu.x>1.||cu.y>1.){sv=1.;cm.rgb=vec3(0.);}
 float occ=ao*mix(1.,ao,.8);sv*=mix(1.,sv,.45);vec3 dfc=alb*(1.-metal)*df,F0=mix(vec3(f0),alb,metal);float nl=dot(N,uSun),nv=max(dot(N,V),1e-3),shd=0.;if(nl>(sm==2?-.3:0.)||sm==1)shd=shadow(P,N,nl);
 vec3 sun=uSunC*shd,L=vec3(0.),E0=shE(N),E=E0*sv;E+=uGndC*(sat(-N.y*.5+.5)*sv*.9+(1.-sv)*(.34-.12*N.y));
 float wp=uPk*exp(-dot(P-uFoc,P-uFoc)*.012);if(wp>.01){vec4 q=textureLod(uEnv,N,4.);E=mix(E,E0*q.a+q.rgb,wp);}
 vec3 am=dfc*E*occ;am*=mix(vec3(1.),1.+.35*alb,1.-occ);
#ifdef DYN
 /* people and cars stand out from what is behind them: an edge of light from the sky, from the sun behind them and from the street at night */
 if(sm!=3){float e=1.-nv;e*=e*e;float up=.45+.55*N.y;vec3 rl=E0*sv*up*.62+sun*sat(dot(rd,uSun))*.42+cm.rgb*cm.rgb*uNight*UCITY*.9;L+=rl*e*(alb*.65+.05)*occ;}
#endif
 if(sm==1){float w=.35;L+=sun*dfc*max((nl+w)/(1.+w),0.)*mix(1.,occ,.7);float bk=pow(sat(dot(rd,uSun)*.5+.5),4.)*1.3+.3;L+=sun*dfc*vec3(1.35,1.2,.3)*bk*.5*sat(.6-nl)*occ;L+=brdf(N,V,uSun,vec3(0.),F0*.5,max(r,.45))*sun*.6;am*=1.08;}
 else if(sm==2){vec3 w=vec3(.32,.14,.08);L+=sun*(dfc*max((vec3(nl)+w)/((1.+w)*(1.+w)),0.)+brdf(N,V,uSun,vec3(0.),vec3(.028),r)*.9);}
 else L+=brdf(N,V,uSun,dfc,F0,r)*sun;
 vec3 R=reflect(rd,N);R=normalize(mix(R,N,r*r*.6));float so=sat(pow(nv+occ,exp2(-14.*r-1.))-1.+occ),svr=mix(mix(1.,sv,.6*(1.-abs(R.y)*.5)),1.,wp);vec3 Rb=boxed(P,R);float hor=sat(1.+1.2*dot(R,N));hor*=hor*svr;vec3 sp;
#ifdef WATER
 sp=skyM(normalize(vec3(R.x,abs(R.y)+.012+r*.16,R.z)))*envB(F0,r,nv);
#else
 if(sm==3){float cl=1.-.75*smoothstep(.08,.45,r);vec3 B=envm(Rb,.42)*envB(mix(vec3(.05),alb,.55),.5,nv)*so*svr;float cf=(.045+.955*p5(1.-nv))*cl;sp=B*(1.-cf)+textureLod(uEnv,Rb,.35+r*5.).rgb*hor*cf*so;L+=brdf(N,V,uSun,vec3(0.),vec3(.045)*cl,max(r,.075))*sun;am*=.92;}
 else{vec3 ev=envm(Rb,r)*hor;
#ifdef STREET
  if(uPc.w>.5&&N.y>.8&&r<.66&&tm<70.&&P.y<1.){vec4 q=mirror(P+vec3(0.,.02,0.),R,r);ev=mix(ev,q.rgb,q.a*smoothstep(.66,.42,r)*smoothstep(70.,45.,tm));}
#endif
  sp=ev*envB(F0,r,nv)*so;}
#endif
 vec3 lm=vec3(0.);
 for(int i=0;i<uNL;i++){vec3 q=uLp[i].xyz-P;float d2=dot(q,q),rr=uLp[i].w;if(d2>rr*rr)continue;float dl=sqrt(d2);vec3 l=q/dl;float w=sq(sat(1.-sq(d2/(rr*rr)))),k=w/(d2+.6+uLc[i].w*uLc[i].w*3.),cn=uLd[i].w;if(cn>-1.)k*=smoothstep(cn,cn+(1.-cn)*.55,dot(-l,uLd[i].xyz));if(k<1e-5)continue;
  lm+=uLc[i].rgb*(sm==1?dfc*(sat(dot(N,l)*.6+.4)):brdf(N,V,l,dfc,sm==3?vec3(.05):F0,max(r,max(.12,uLc[i].w))))*k;}
 lm+=dfc*cm.rgb*cm.rgb*uNight*UCITY*(.6+.4*N.y)*smoothstep(9.,1.,P.y)*smoothstep(20.,36.,length(P.xz-uFoc.xz));
 return haze(am+L+sp+lm*mix(1.,occ,.6)+alb*e*e*32.,rd,tm);}
vec4 done(vec3 c,float a){return vec4(encC(min(c,vec3(200.)))+(ign(gl_FragCoord.xy,0.)-.5)/1023.,a);}
`;
  const MV = '#ifdef DYN\nout vec4 vA,vB;\n#endif', MW = '#ifdef DYN\n vA=uVN*vec4(w,1.);vB=uPV*vec4(pw,1.);\n#endif', MI = '#ifdef DYN\nin vec4 vA,vB;\n#endif';
  const VS = sub(sub(S.VS, MV, ''), MW, ''), OUT = 'layout(location=0)out vec4 g0;layout(location=1)out vec4 g1;layout(location=2)out vec4 g2;', O1 = 'layout(location=0)out vec4 o;vec4 g0,g1,g2;';
  /* the material shader. Leaves and wires are not cut out hard: how much of a pixel they cover decides how many of its samples they get */
  let m = S.GFS; m = sub(m, OUT, O1); m = sub(m, MI, '');
  m = sub(m, 'void main(){\n vec3 Ng=', LIT + 'void main(){float cvr=1.;\n vec3 Ng=');
  m = sub(m, 'float ct=.3+.42*ign(gl_FragCoord.xy,uFr);', 'float ct=.5;'); m = sub(m, 'ct=.1+.8*ign(gl_FragCoord.xy,uFr);', ''); m = sub(m, 'if(al<ct)discard;', 'cvr=sat((al-ct)/max(fwidth(al),.02)+.5);if(cvr<.03)discard;');
  m = sub(m, 'nx+=normalize(rf+1e-4)*w*.35*uRain*pud;', 'nx+=normalize(rf+1e-4)*w*.24*smoothstep(17.,5.,dist)*uRain*pud;');   // rings from raindrops: only where they are big enough to see
  m = m.slice(0, m.indexOf(' float dt=(ign(gl_FragCoord.xy,uFr)-.5);')) + '\n#ifdef CUT\n if(int(sh+.5)==1){o=done(leaf(vW,N,-V,dist,alb,ao),cvr);return;}\n#endif\n o=done(shade(vW,N,-V,dist,alb,df,rough,metal,em,ao,f0,int(sh+.5)),cvr);\n}';
  const NIGHT = 'uniform float uNight;\n';
  let d = S.DFS; d = sub(d, OUT, O1 + NIGHT); d = sub(d, 'void main(){vec4 X;', LIT + 'void main(){vec4 X;'); d = d.slice(0, d.indexOf(' g0=vec4(sqrt(sat3(c)),a);')) + ' vec3 rd=vW-uCam;float tm=length(rd);o=done(shade(vW,normalize(vN),rd/tm,tm,c,1.,r,0.,0.,1.,0.,0),a);\n}';
  let k = S.MKF; k = sub(k, OUT, O1 + 'in vec3 vW;uniform vec3 uCam;' + NIGHT); k = sub(k, '/* drops that hit', LIT + '/* drops that hit'); k = k.slice(0, k.indexOf('g0=vec4(sqrt(sat3(c)),a);')) + 'vec3 rd=vW-uCam;float tm=length(rd);o=done(shade(vW,N,rd/tm,tm,c,1.,rg,0.,0.,1.,.4,0),a);\n}';
  const MKV = sub(sub(S.MKV, 'flat out vec4 vK;', 'flat out vec4 vK;out vec3 vW;'), 'gl_Position=uVP*vec4(w,1.);', 'vW=w;gl_Position=uVP*vec4(w,1.);');
  let g = S.GRF; g = sub(g, OUT, O1 + 'uniform vec3 uCam;' + NIGHT + LIT); g = g.slice(0, g.indexOf('void main(){')) + 'void main(){vec3 rd=vW-uCam;float tm=length(rd);o=done(leaf(vW,normalize(vN),rd/tm,tm,vC,mix(.55,1.,vH)),1.);}';
  let w = S.WTF; w = sub(w, OUT, O1 + NIGHT); w = sub(w, 'void main(){vec2 p=vW.xz;', '#define WATER\n' + LIT + 'void main(){vec2 p=vW.xz;'); w = w.slice(0, w.indexOf(' float dt=ign(gl_FragCoord.xy,uFr)-.5;')) + ' o=done(shade(vW,N,-V,d,mix(body,vec3(.66,.72,.74),fm),1.,mix(r,.8,fm),0.,0.,1.,.25,0),1.);\n}';
  /* things you see through: whatever they were going to add goes into the same scale first */
  const thru = s => sub(sub(s, 'out vec4 o;', 'layout(location=0)out vec4 oo;vec4 o;'), 'void main(){', ENC + 'void main_(){') + 'void main(){main_();oo=encP(o);}';
  /* the sky behind everything: a net of 48 by 36 squares over the screen. Its colour is smooth, so the corners are enough; clouds, stars and the glow round the sun are per pixel */
  const SKV = SKYF + `out vec3 vR,vC;uniform vec3 uF0,uFx,uFy;void main(){int i=gl_VertexID/6,k=gl_VertexID%6;vec2 c=vec2(float(i%48),float(i/48))+vec2(k==1||k==3||k==4?1.:0.,k==2||k==4||k==5?1.:0.),q=c/vec2(24.,18.)-1.;vR=uF0+q.x*uFx+q.y*uFy;vC=skyL(normalize(vR));gl_Position=vec4(q,1.,1.);}`;
  const SKD = SKYF + ENC + `in vec3 vR,vC;layout(location=0)out vec4 o;uniform vec3 uSun,uSv,uSdC;uniform float uStar,uSr,uMoon;
${cut(S.LFS, 'vec3 stars(', 'vec3 sky(')}
void main(){vec3 d=normalize(vR),c=vC;float m=dot(d,uSv);
 if(m>.2){float an=acos(min(m,1.)),x=an/uSr;c+=uSdC*smoothstep(1.,.86,x)*(1.-.45*x*x)*smoothstep(-.004,.001,d.y);c+=min(uSdC,vec3(90.))*(exp(-an*26.)*.060+exp(-an*9.)*.010+exp(-an*3.5)*.0016);}
 if(uMoon>.001){float mm=acos(min(dot(d,uSun),1.));c+=vec3(.30,.36,.50)*uMoon*(exp(-mm*24.)*.10+exp(-mm*5.)*.016);}
 c+=stars(d);if(d.y>0.){vec4 cl=textureLod(uCld,hem(d),0.);c=c*cl.a+cl.rgb;}
 o=vec4(encC(min(c,vec3(200.)))+(ign(gl_FragCoord.xy,0.)-.5)/1023.,1.);}`;
  /* the soft dark patch under cars and people, where little of the sky gets to */
  const BLF = `in vec2 vQ;flat in vec4 vK;layout(location=0)out vec4 o;void main(){vec2 q=abs(vQ);float d=vK.x>.5?length(max(q-.46,0.))/.54:length(q);float a=sat(1.-d);o=vec4(0.,0.,0.,a*a*(3.-2.*a)*vK.z);}`;
  const pic = s => sub(s, 'textureLod(uC,', 'dec(uC,');
  G.FW = { VS, GFS: m, DFS: d, MKV, MKF: k, GRF: g, WTF: w, SKV, SKD, BLF, thru, MKB: S.MKV,
    FIN: pic(sub(S.FIN, 'void main(){float ex=', DEC + 'void main(){float ex=')), BD4: pic(sub(S.BD4, 'void main(){', DEC + 'void main(){')), CPY: pic(sub(S.CPY, 'void main(){', DEC + 'void main(){')) };
})();
