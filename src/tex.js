/* tex: surfaces. Every texture in the game is made here when it starts, nothing is downloaded.
   - bake(): tileable materials (asphalt, brick, siding, grass, denim...) computed on the graphics chip into two
     texture arrays: TA = colour + tint mask, TB = normal (xy) + roughness + occlusion.
   - G.MATS: how each material id is drawn: texture layer, tile size in metres, roughness, metalness, shading model. */
G.TEX = (function () {
  const LAYERS = ['plain', 'asphalt', 'grass', 'concrete', 'siding', 'brick', 'shingle', 'wood', 'dirt', 'stucco', 'corr', 'roof', 'bark', 'cloth', 'denim', 'skin', 'curl', 'strand', 'block', 'rust', 'chain', 'hedge', 'oldasph', 'sidewalk', 'gravel', 'tile', 'tread', 'timber', 'knit', 'weave', 'leather', 'brushed', 'grain'];
  /* metres covered by one tile of each layer, and height range in metres */
  const TILE = { plain: 1, asphalt: 2, grass: 2, concrete: 2, siding: 2.16, brick: 1.8, shingle: 2, wood: 1.2, dirt: 2, stucco: 1.5, corr: 1.2, roof: 3, bark: .8, cloth: .55, denim: .55, skin: .16, curl: .16, strand: .3, block: 1.6, rust: 1.5, chain: .4, hedge: 1.2, oldasph: 2.5, sidewalk: 3, gravel: 1.2, tile: 1.2, tread: .39269908, timber: .9, knit: .064, weave: .05, leather: .09, brushed: .30, grain: .06 };
  const HR = { plain: .001, asphalt: .006, grass: .03, concrete: .003, siding: .016, brick: .014, shingle: .016, wood: .012, dirt: .03, stucco: .008, corr: .05, roof: .008, bark: .04, cloth: .02, denim: .02, skin: .0008, curl: .006, strand: .003, block: .012, rust: .006, chain: .006, hedge: .06, oldasph: .008, sidewalk: .012, gravel: .03, tile: .003, tread: .03, timber: .010, knit: .0012, weave: .0009, leather: .0007, brushed: .0003, grain: .0004 };
  /* material table. L layer, r roughness scale, m metal, s shading (0 standard, 1 leaf, 2 skin, 3 car paint), n normal strength, f reflectance (.5 = 4%) */
  const MATS = [];
  const def = (name, L, o = {}) => { const id = MATS.length; G.MAT[name] = id; const t = Object.assign({ name, L: LAYERS.indexOf(L), r: 1, m: 0, s: 0, n: 1, f: .5, k: 0 }, o); MATS.push(t); G.TILE[id] = t.tile || TILE[L]; return id; };
  def('plain', 'plain', { r: 1 }); def('asphalt', 'asphalt', { k: 1 }); def('grass', 'grass', { k: 2, f: .3 }); def('concrete', 'concrete'); def('siding', 'siding', { r: .85 }); def('brick', 'brick');
  def('shingle', 'shingle'); def('wood', 'wood'); def('dirt', 'dirt', { k: 2 }); def('paint', 'plain', { r: .55, s: 3 }); def('glass', 'plain', { r: .06, f: .75 }); def('chrome', 'plain', { r: .28, m: 1 });
  def('cloth', 'cloth', { f: .35 }); def('skin', 'skin', { s: 2, r: 1 }); def('leaf', 'hedge', { s: 1 }); def('bark', 'bark'); def('metal', 'corr'); def('stucco', 'stucco'); def('sidewalk', 'sidewalk', { k: 3 });
  def('roof', 'roof'); def('block', 'block'); def('denim', 'denim', { f: .35 }); def('rubber', 'grain', { r: 1.15, f: .4 }); def('window', 'plain', { r: .1, f: .8, k: 5 }); def('atlas', 'plain', { k: 6, tile: 1 });
  def('gloss', 'plain', { r: .5 }); def('waxed', 'plain', { r: .24 }); def('hedge', 'hedge', { s: 1 }); def('oldasph', 'oldasph', { k: 1 }); def('gravel', 'gravel', { k: 2 }); def('rust', 'rust'); def('chain', 'chain', { m: .4, k: 8 }); def('curl', 'curl', { f: .3 });
  def('strand', 'strand', { f: .4, r: 1.05 }); def('steel', 'brushed', { r: 1, m: .9 }); def('room', 'plain', { k: 7, r: .1, f: .8, tile: 1 }); def('tile', 'tile', { r: .6 }); def('fabric', 'weave', { r: 1, f: .3 }); def('lens', 'plain', { r: .15, f: .8 });
  def('plastic', 'grain', { r: .85 }); def('curb', 'concrete', { k: 3 }); def('tower', 'plain', { k: 9 }); def('metalrim', 'brushed', { r: .72, m: 1 }); def('face', 'skin', { k: 10, s: 2, r: 1, tile: 1 }); def('print', 'plain', { k: 11, f: .35, tile: 1 }); def('tread', 'tread', { f: .4 }); def('timber', 'timber', { f: .35 }); def('leather', 'leather', { r: .95, f: .45 }); def('knit', 'knit', { f: .3 });

  const LIB = `
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h3(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
vec2 wr(vec2 p,vec2 n){return p-n*floor(p/n);}
float gn(vec2 p,vec2 n,float s){vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);
#define GG(o) dot(normalize(h2(wr(i+o,n)+s)*2.-.999),f-o)
return 1.5*mix(mix(GG(vec2(0)),GG(vec2(1,0)),u.x),mix(GG(vec2(0,1)),GG(vec2(1,1)),u.x),u.y);}
float fb(vec2 p,vec2 n,int o,float s){float a=.5,r=0.;for(int i=0;i<o;i++){r+=a*gn(p,n,s+float(i)*19.);p*=2.;n*=2.;a*=.5;}return r;}
/* x: distance to the nearest point, y: second nearest, zw: random id */
vec4 vor(vec2 p,vec2 n,float s,float j){vec2 i=floor(p),f=p-i;vec4 r=vec4(9.,9.,0.,0.);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=wr(i+g,n)+s,o=g+.5+(h2(c)-.5)*j-f;float d=dot(o,o);if(d<r.x){r.y=r.x;r.x=d;r.zw=h2(c+7.7);}else if(d<r.y)r.y=d;}
 r.xy=sqrt(r.xy);return r;}
/* distance to the cell border */
float vb(vec2 p,vec2 n,float s,float j){vec2 i=floor(p),f=p-i,mg,mr;float md=9.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),r=g+.5+(h2(wr(i+g,n)+s)-.5)*j-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
 md=9.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 g=mg+vec2(x,y),r=g+.5+(h2(wr(i+g,n)+s)-.5)*j-f;if(dot(mr-r,mr-r)>1e-5)md=min(md,dot(.5*(mr+r),normalize(r-mr)));}
 return md;}
float ss(float a,float b,float x){return smoothstep(a,b,x);}`;
  const FS1 = `precision highp float;precision highp int;in vec2 vU;uniform int uL;uniform float uH;layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;` + LIB + `
vec3 A;float K,H,Q;
void plain(vec2 u){float n=fb(u*6.,vec2(6.),5,1.);A=vec3(.5+n*.07+(h1(floor(u*256.))-.5)*.03);K=1.;H=n*.0004;Q=.62+n*.16;}
void asphalt(vec2 u,float old){
 float big=fb(u*3.,vec2(3.),4,3.),wear=ss(-.35,.45,big);
 vec4 a=vor(u*150.,vec2(150.),5.,.95),b=vor(u*88.,vec2(88.),31.,.9);
 float sa=ss(.62,.22,a.x),sb=ss(.5,.2,b.x)*step(.55,b.z);
 vec3 bit=vec3(.030,.030,.032)*(1.+old*.8);
 vec3 st=mix(vec3(.080),vec3(.165,.158,.146),a.z*a.z);st=mix(st,vec3(.17,.135,.105),step(.86,a.w)*.7);
 vec3 s2=mix(vec3(.09),vec3(.225,.218,.203),b.w);
 A=mix(bit,st,sa*(.62+.22*wear));A=mix(A,s2,sb*(.5+.2*wear));A*=.96+.12*big;
 H=sa*.0022*(.5+a.w)+sb*.0032+big*.0006;Q=mix(.72,.9,sa)-.08*wear;
 float pit=ss(.16,.05,vor(u*26.,vec2(26.),77.,1.).x)*step(.72,h1(floor(u*26.)));H-=pit*.003;A*=1.-pit*.35;
 if(old>.5){vec2 w=u+.02*vec2(gn(u*9.,vec2(9.),4.),gn(u*9.,vec2(9.),8.));float c=vb(w*5.,vec2(5.),41.,.95),c2=vb(w*13.,vec2(13.),52.,.9);
  float ck=ss(.02,.004,c)*ss(-.2,.25,gn(u*4.,vec2(4.),90.)),ck2=ss(.028,.006,c2)*ss(.12,.4,gn(u*3.,vec2(3.),60.));float k=max(ck,ck2*.8);A=mix(A,vec3(.018,.017,.016),k);H-=k*.004;Q=mix(Q,.95,k);A*=1.12;}
 A*=1.3;K=1.;}
void grass(vec2 u){
 float big=fb(u*3.,vec2(3.),4,2.);A=mix(vec3(.026,.030,.012),vec3(.044,.048,.020),.5+big);H=.0;float best=0.;Q=.95;
 for(int L=0;L<15;L++){float sc=25.+float(L%4)*4.,fl=float(L);vec2 q=u*sc+vec2(fl*.37,fl*.61),i=floor(q);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=i+vec2(x,y),id=wr(c,vec2(sc))+fl*41.;vec3 r=h3(id);vec2 r2=h2(id+3.3);
   float an=r.x*6.2832;vec2 d=vec2(cos(an),sin(an)),e=q-(c+r2);float t=dot(e,d),ln=.8+r.y*.55;if(t<0.||t>ln)continue;
   float k=t/ln,sd=e.x*d.y-e.y*d.x+(r.z-.5)*.5*k*k,w=mix(.070,.014,k);float ad=abs(sd);if(ad>w)continue;
   float hh=(fl*.050+.25+k*.4)*(1.-.12*ad/w);if(hh>best){best=hh;
    vec3 g=mix(vec3(.040,.074,.014),vec3(.094,.146,.030),r.y);g=mix(g,vec3(.17,.145,.066),step(.93,r.z)*.7);A=g*(.52+.72*k)*(.88+.24*ss(w,0.,ad))*(1.+big*.30);H=hh*.024;Q=.74;}}}
 K=1.;}
void concrete(vec2 u,out float crack){
 float a=fb(u*3.,vec2(3.),6,1.),b=fb(u*24.,vec2(24.),4,8.),c=gn(u*170.,vec2(170.),3.);
 vec4 p=vor(u*46.,vec2(46.),9.,1.);float pit=ss(.17,.06,p.x)*step(.7,p.z);
 vec2 w=u+.03*vec2(gn(u*7.,vec2(7.),14.),gn(u*7.,vec2(7.),18.));crack=ss(.012,.003,vb(w*3.,vec2(3.),61.,.95))*ss(.05,.35,gn(u*3.,vec2(3.),33.));
 A=vec3(.5)*(1.+a*.32+b*.12+c*.07);A=mix(A,A*vec3(1.05,.98,.86),ss(-.1,.5,fb(u*2.,vec2(2.),3,50.)));A*=1.-pit*.35;A*=1.-crack*.6;
 H=a*.0006+b*.0005+c*.0002-pit*.0016-crack*.002;Q=.82+b*.1-a*.1;K=1.;}
void sidewalk(vec2 u){float ck;concrete(u*1.,ck);vec2 g=u*2.,i=floor(g),f=fract(g);vec2 e=min(f,1.-f)*1.5;float d=min(e.x,e.y);
 float r=h1(i+3.);A*=.9+r*.2;A*=mix(vec3(1.),vec3(1.03,1.,.94),h1(i+9.));float j=ss(.0085,.004,d),bd=ss(.07,.05,d);A=mix(A,A*1.06,bd*.6);A*=1.-ss(.03,.0,d)*.2;
 vec4 gum=vor(u*17.,vec2(17.),71.,1.);float gm=ss(.17,.12,gum.x+.05*gn(u*60.,vec2(60.),5.))*step(.95,gum.z);A*=1.-gm*.34;
 A=mix(A,vec3(.12,.11,.09),j*.85);H=H*(1.-bd*.6)-j*.009-ss(.016,.0,d)*.002+(r-.5)*.001;Q=mix(Q,.95,j);}
void siding(vec2 u){float n=12.,v=u.y*n,r=floor(v),f=fract(v);float bo=h1(vec2(r,4.));float jx=fract(u.x*.75+0.);
 float gr=fb(vec2(u.x*7.,u.y*150.+r*13.),vec2(7.,150.),4,2.),dirt=fb(u*3.,vec2(3.),4,6.);
 A=vec3(.5)*(1.+(bo-.5)*.07+gr*.06+dirt*.1);A*=mix(.62,1.,ss(1.,.86,f));A*=mix(.88,1.,ss(0.,.06,f));
 float jt=abs(u.x-fract(h1(vec2(r,9.))+.13));jt=min(jt,1.-jt);float j=ss(.0012,.0004,jt);A*=1.-j*.5;
 H=.013*(1.-f)+gr*.0004-j*.004;H*=ss(0.,.045,f)*.25+.75;Q=.62+gr*.12+dirt*.1;K=1.;}
void brick(vec2 u){float n=24.,m=8.,v=u.y*n,r=floor(v);float x=u.x*m+.5*mod(r,2.);float c=floor(x);vec2 id=vec2(wr(vec2(c,0.),vec2(m,1.)).x,r),f=vec2(fract(x)*.225,fract(v)*.075);
 vec2 wob=.0016*vec2(gn(u*60.,vec2(60.),1.),gn(u*60.,vec2(60.),2.));vec2 e=min(f,vec2(.225,.075)-f)+wob;float d=min(e.x,e.y);
 float bk=ss(.0042,.0075,d);vec3 r3=h3(id+5.);float gr=fb(u*vec2(40.,70.),vec2(40.,70.),4,3.),big=fb(u*3.,vec2(3.),4,9.);
 vec3 b=vec3(.5)*(.78+r3.x*.44);b=mix(b,b*vec3(1.12,.98,.86),r3.y);b=mix(b,b*vec3(.55,.5,.56),step(.88,r3.z)*.8);b*=1.+gr*.28+big*.22;
 float chip=ss(.3,.42,gn(u*34.,vec2(34.),21.)+.25*gr)*ss(.02,.006,d);
 vec3 mo=vec3(.33,.31,.28)*(1.+.25*fb(u*90.,vec2(90.),3,40.)+big*.2);A=mix(mo,b,bk);K=bk;
 H=bk*(.0085+(r3.x-.5)*.002+gr*.0012-chip*.004)+(1.-bk)*(.0012*gr);Q=mix(.95,.8,bk);}
void shingle(vec2 u){float n=14.,v=u.y*n,r=floor(v),f=fract(v),m=10.;float x=u.x*m+h1(vec2(r,2.))*m;float c=floor(x),fx=fract(x);
 float j0=(h1(vec2(wr(vec2(c,0.),vec2(m,1.)).x,r)+1.)-.5)*.5;if(fx<.5+j0-.25&&false)c-=1.;
 vec2 id=vec2(wr(vec2(c,0.),vec2(m,1.)).x,r);vec3 q=h3(id+11.);float gran=h1(floor(u*512.)),g2=gn(u*120.,vec2(120.),2.),big=fb(u*2.,vec2(2.),4,5.);
 float slot=ss(.03,.012,min(fx,1.-fx)*.2)*step(.45,q.y);float lam=step(.5,q.z);
 A=vec3(.5)*(.62+q.x*.62)*(.84+gran*.34)*(1.+g2*.16+big*.24);A=mix(A,A*vec3(1.1,.98,.88),q.y*.6);A*=mix(.5,1.,ss(1.,.8,f));A*=1.-slot*.6;
 H=(1.-f)*.006+lam*.004*(1.-ss(.8,1.,f))+g2*.0006+gran*.0005-slot*.004;H+=ss(0.,.05,f)*.001;Q=.93;K=1.;}
void wood(vec2 u){float n=8.,x=u.x*n,c=floor(x),f=fract(x);vec3 r=h3(vec2(c,3.));vec2 p=vec2(u.x*n*5.,u.y*3.+r.x*3.);
 float kn=0.;vec2 kc=vec2((c+.3+.4*r.y)/n,r.z);vec2 kd=(u-kc);kd.y-=round(kd.y);kd*=vec2(1.,.42);float kr=length(kd)*60.;kn=ss(1.3,.4,kr);
 float warp=1.6*fb(vec2(u.x*n*1.5,u.y*3.),vec2(n*1.5,3.),3,c*7.+2.)+3.*exp(-kr*.6);
 float gr=sin((p.x+warp)*6.2832*.8)*.5+.5,fi=fb(vec2(u.x*160.,u.y*6.),vec2(160.,6.),4,8.),wz=fb(vec2(u.x*n,u.y*4.),vec2(n,4.),4,c+20.);
 A=vec3(.5)*(.82+r.x*.34)*(.86+.22*gr)*(1.+fi*.34+wz*.26);A=mix(A,A*vec3(.92,.98,1.08),ss(0.,.5,wz));A=mix(A,vec3(.16,.12,.09),kn*.75);
 float gap=ss(.035,.012,min(f,1.-f));A*=1.-gap*.82;float nx=min(abs(fract(u.y*2.+.25*0.)-.12),1.);float na=ss(.004,.002,length(vec2((f-.5)/n,(fract(u.y*2.)-.12)*.5)));A=mix(A,vec3(.08),na*.8);
 H=(gr*.0006+fi*.001)*(1.-kn)-gap*.009+(r.z-.5)*.002-pow(abs(f-.5)*2.,8.)*.0015;Q=.78+fi*.15;K=1.;}
void dirt(vec2 u){float a=fb(u*3.,vec2(3.),6,1.),b=fb(u*16.,vec2(16.),5,4.);vec4 p=vor(u*38.,vec2(38.),3.,1.),p2=vor(u*90.,vec2(90.),13.,1.);
 float s=ss(.34,.2,p.x)*step(.66,p.z),s2=ss(.4,.2,p2.x)*step(.5,p2.z);A=mix(vec3(.105,.074,.046),vec3(.2,.15,.1),.5+a*.9+b*.4);A=mix(A,mix(vec3(.16),vec3(.32,.28,.23),p.w),s*.85);A=mix(A,mix(vec3(.12),vec3(.27,.23,.18),p2.w),s2*.6);
 H=a*.008+b*.006+s*.006*(1.-p.x)+s2*.0025+.012;Q=.95;K=1.;A*=1.1;}
void stucco(vec2 u){float a=gn(u*46.,vec2(46.),1.),b=fb(u*90.,vec2(90.),4,4.),c=fb(u*2.,vec2(2.),5,7.);float l=ss(-.05,.35,a+b*.5);
 A=vec3(.5)*(1.+c*.22+b*.08)*(.92+.1*l);A=mix(A,A*vec3(.94,.92,.86),ss(.0,.5,fb(vec2(u.x*9.,u.y*2.),vec2(9.,2.),4,30.)));H=.0022*l+b*.0009+c*.0006+.002;Q=.88;K=1.;}
void corr(vec2 u){float n=6.,f=fract(u.x*n);float t=ss(.12,.26,f)*ss(.88,.74,f);float d=fb(vec2(u.x*14.,u.y*2.),vec2(14.,2.),5,2.),b=fb(u*5.,vec2(5.),5,9.);
 A=vec3(.5)*(1.+b*.14)*(.9+.12*t);float rs=ss(.22,.5,d+b*.35);vec3 rc=mix(vec3(.17,.07,.03),vec3(.27,.13,.06),.5+b);A=mix(A,rc,rs*.65);K=1.-rs*.65;
 vec2 bp=vec2(fract(u.x*n+.5)-.5,fract(u.y*2.)-.5);float bl=ss(.045,.03,length(bp*vec2(.2,.6)*1.6));H=t*.026+bl*.004+b*.0008;A*=1.-.35*ss(.06,.035,length(bp*vec2(.2,.6)*1.6))*(1.-bl);Q=mix(.45,.85,rs)+b*.1;}
void roofm(vec2 u){float a=fb(u*3.,vec2(3.),5,1.),b=fb(u*30.,vec2(30.),4,3.);float s=min(abs(fract(u.y*2.)-.5),.5);float sm=ss(.006,.002,s);
 float pd=ss(.12,.3,fb(u*2.,vec2(2.),4,33.));A=vec3(.5)*(1.+a*.3+b*.14);A*=1.-pd*.25;A=mix(A,A*vec3(1.04,.98,.88),pd);A*=1.-sm*.35;H=b*.001+a*.0015-sm*.002+ss(.02,.0,s)*.002+.002;Q=.88-pd*.12;K=1.;}
void bark(vec2 u){vec2 w=u+vec2(.030*fb(u*vec2(5.,3.),vec2(5.,3.),3,1.)+.010*gn(u*vec2(24.,10.),vec2(24.,10.),6.),.05*gn(u*vec2(9.,3.),vec2(9.,3.),5.));float d1=vb(w*vec2(13.,4.),vec2(13.,4.),4.,.95),d2=vb(w*vec2(29.,11.),vec2(29.,11.),14.,.95),c=fb(u*vec2(40.,18.),vec2(40.,18.),4,8.);vec4 id=vor(w*vec2(13.,4.),vec2(13.,4.),4.,.95);
 float f1=ss(.24,.02,d1),f2=ss(.13,.0,d2)*.45,fl=max(f1,f2),pl=sqrt(clamp(d1*2.4,0.,1.));
 A=mix(vec3(.150,.126,.103),vec3(.060,.048,.039),fl)*(1.+c*.42+(id.z-.5)*.22);A=mix(A,vec3(.120,.134,.094),ss(.2,.5,fb(u*3.,vec2(3.),4,40.))*.32);H=pl*.016+(1.-f2)*.003+c*.004+.002;Q=.94;K=1.;}
float wrk(vec2 u,float s){vec2 w=u+.07*vec2(fb(u*3.,vec2(3.),3,s),fb(u*3.,vec2(3.),3,s+5.));float a=1.-abs(gn(w*vec2(3.,5.),vec2(3.,5.),s+9.))*2.,b=1.-abs(gn(w*vec2(5.,8.),vec2(5.,8.),s+14.))*2.;return max(a,0.)*max(a,0.)*.65+max(b,0.)*.35;}
void cloth(vec2 u){float w=wrk(u,1.),f=fb(u*60.,vec2(60.),3,3.),y=h1(floor(u*vec2(256.,128.)));A=vec3(.5)*(1.+f*.08+(y-.5)*.1)*(.97+.05*w);H=w*.0026+f*.0005+y*.0002;Q=.92;K=1.;}
void denim(vec2 u){float w=wrk(u,7.),t=sin((u.x*170.+u.y*170.)*6.2832)*.5+.5,vs=fb(vec2(u.x*150.,u.y*8.),vec2(150.,8.),3,3.),f=fb(u*4.,vec2(4.),4,6.);
 A=vec3(.5)*(1.+vs*.35+f*.3)*(.84+.2*t)*(.86+.3*w);A=mix(A,A*vec3(1.18,1.14,1.06),ss(.1,.5,f+w*.4));H=w*.0026+t*.0003;Q=.88;K=1.;}
void skin(vec2 u){float a=fb(u*5.,vec2(5.),5,1.);vec2 w=u+.006*vec2(gn(u*30.,vec2(30.),5.),gn(u*30.,vec2(30.),6.));vec4 v=vor(w*84.,vec2(84.),3.,1.);float cr=vb(w*62.,vec2(62.),13.,1.),p=ss(.30,.08,v.x)*step(.35,v.z);A=vec3(.5)*(1.+a*.10-p*.10);A*=mix(vec3(1.),vec3(1.05,.97,.95),.5+a);H=.00036-p*.00020-ss(.10,.0,cr)*.00007+a*.00006;Q=.5+a*.22+p*.1;K=1.;}
void curl(vec2 u){vec2 w=u+.03*vec2(gn(u*12.,vec2(12.),1.),gn(u*12.,vec2(12.),2.));vec4 v=vor(w*52.,vec2(52.),1.,1.),b=vor(w*96.,vec2(96.),9.,1.);float ri=.5+.5*sin(v.x*17.+v.z*6.),h=ss(.8,.1,v.x)*.45+ri*.20+ss(.7,.1,b.x)*.35;A=vec3(.5)*(.40+1.0*h);H=h*.0026;Q=.84;K=1.;}
void strand(vec2 u){float a=fb(vec2(u.x*90.,u.y*3.),vec2(90.,3.),4,1.),b=fb(vec2(u.x*24.,u.y*2.),vec2(24.,2.),3,5.);A=vec3(.5)*(1.+a*.8+b*.5);H=a*.0014+b*.0018+.0015;Q=.5+a*.2;K=1.;}
void block(vec2 u){float n=8.,m=4.,v=u.y*n,r=floor(v),x=u.x*m+.5*mod(r,2.);vec2 id=vec2(wr(vec2(floor(x),0.),vec2(m,1.)).x,r),f=vec2(fract(x)*.4,fract(v)*.2),e=min(f,vec2(.4,.2)-f);float d=min(e.x,e.y),bk=ss(.004,.008,d);
 float g=fb(u*60.,vec2(60.),4,3.),p=ss(.2,.08,vor(u*70.,vec2(70.),5.,1.).x)*step(.6,h1(floor(u*70.))),big=fb(u*2.,vec2(2.),5,9.);A=vec3(.5)*(1.+(h1(id)-.5)*.14+g*.16+big*.24)*mix(.84,1.,bk);A*=1.-p*.25*bk;H=bk*.006+g*.0012-p*.002+.002;Q=.9;K=1.;}
void rust(vec2 u){float a=fb(u*4.,vec2(4.),6,1.),b=fb(u*22.,vec2(22.),4,5.),s=fb(vec2(u.x*16.,u.y*2.),vec2(16.,2.),4,8.);float r=ss(.34,.46,a*.8+s*.55+b*.20);
 vec3 rc=mix(vec3(.1,.04,.02),vec3(.3,.14,.06),.5+b*1.2+a*.4);vec3 p=vec3(.5)*(1.+a*.16+b*.06);p*=1.-ss(.05,.2,a+s*.4)*.25;A=mix(p,rc,r);K=1.-r;float sc=ss(.004,.001,abs(fract(u.y*3.+u.x*.7+h1(vec2(floor(u.x*3.),1.)))-.5))*step(.7,h1(floor(u*vec2(3.,2.))+4.));H=(1.-r)*.0008+b*.0009*r-sc*.0004;Q=mix(.5,.92,r)+b*.06;}
void chain(vec2 u){vec2 q=u*8.;float a=abs(fract(q.x+q.y)-.5),b=abs(fract(q.x-q.y)-.5);float w=.5-.062;float la=ss(w-.02,w+.02,a),lb=ss(w-.02,w+.02,b);float o=mod(floor(q.x+q.y+.5)+floor(q.x-q.y+.5),2.);float k=max(la,lb);A=vec3(.42)*(.8+.3*gn(u*40.,vec2(40.),1.));H=(o>.5?la*.004+lb*.002:lb*.004+la*.002);Q=.5;K=k;}
void hedge(vec2 u){A=vec3(.02,.028,.01);H=0.;Q=.9;float best=0.;for(int L=0;L<9;L++){float sc=11.+float(L%3)*2.,fl=float(L);vec2 q=u*sc+vec2(fl*.43,fl*.27),i=floor(q);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=i+vec2(x,y),id=wr(c,vec2(sc))+fl*37.;vec3 r=h3(id);vec2 r2=h2(id+2.2);float an=r.x*6.2832;vec2 d=vec2(cos(an),sin(an)),e=q-(c+r2);float t=dot(e,d)/(.42+.2*r.y),s=(e.x*d.y-e.y*d.x)/(.2+.08*r.z);
  float w=1.-t*t;if(w<=0.)continue;float ad=abs(s)/w;if(ad>1.)continue;float hh=(fl+1.)*.09+(1.-ad)*.05*w+r.y*.05;if(hh>best){best=hh;vec3 g=mix(vec3(.035,.075,.018),vec3(.1,.17,.04),r.y);A=g*(.55+fl*.075)*(.8+.3*(1.-ad))*(s>0.?1.:.86);A*=1.-.2*ss(.08,.0,abs(s));H=hh*.055;Q=.5;}}}A*=1.1;K=1.;}
void gravel(vec2 u){A=vec3(.07,.06,.05);H=0.;Q=.95;for(int L=0;L<3;L++){float n=L==0?16.:L==1?26.:44.;vec4 v=vor(u*n+float(L)*.3,vec2(n),float(L)*9.,.9);float s=ss(.52,.3,v.x);float hh=(.3+float(2-L)*.2+v.z*.3)*s*(1.-.5*v.x*v.x);if(hh*.02>H){H=hh*.02;A=mix(vec3(.13,.12,.11),vec3(.42,.39,.35),v.w)*(.8+.3*gn(u*90.,vec2(90.),2.));}}K=1.;}
void tilef(vec2 u){vec2 q=u*4.,i=floor(q),f=fract(q);vec2 e=min(f,1.-f)*.3;float d=min(e.x,e.y),t=ss(.002,.005,d);float c=mod(i.x+i.y,2.);A=mix(vec3(.3),vec3(.5)*(c>.5?1.15:.75)*(.95+.1*h1(i)),t);H=t*.002;Q=mix(.9,.35,t);K=1.;}
void tread(vec2 u){vec2 q=u*vec2(4.,2.);float r=floor(q.y),f=fract(q.y);q.x+=r*.5+.22*sin((f-.5)*3.1416)+.12*(f-.5);float d=abs(fract(q.x)-.5);float s=ss(.075,.045,d),thin=ss(.03,.012,abs(fract(q.x*2.+.5)-.5))*ss(.1,.2,f)*ss(.9,.8,f)*.7,g=ss(.06,.03,min(f,1.-f));
 float n=fb(u*40.,vec2(40.),3,2.);A=vec3(.5)*(1.+n*.12)*(1.-.62*max(s,max(g,thin*.7)));A+=vec3(.05,.045,.035)*ss(.0,.5,fb(u*5.,vec2(5.),3,7.));H=.024*(1.-max(max(s,g),thin))+n*.0006;Q=.86+n*.08;K=1.;}
void timber(vec2 u){vec2 w=u+vec2(.012*fb(vec2(u.x*3.,u.y*4.),vec2(3.,4.),3,5.),0.);float gr=fb(vec2(w.x*70.,w.y*3.),vec2(70.,3.),4,1.),big=fb(vec2(u.x*5.,u.y*2.),vec2(5.,2.),4,9.);
 float c1=abs(gn(vec2(w.x*13.,w.y*1.),vec2(13.,1.),21.)),c2=abs(gn(vec2(w.x*27.,w.y*2.),vec2(27.,2.),33.));float ck=max(ss(.045,.0,c1)*ss(-.1,.25,gn(u*vec2(4.,3.),vec2(4.,3.),7.)),ss(.03,.0,c2)*ss(.05,.3,gn(u*vec2(6.,4.),vec2(6.,4.),17.))*.7);
 A=vec3(.5)*(1.+gr*.42+big*.30);A=mix(A,A*vec3(.93,.98,1.06),ss(-.1,.4,big));A*=1.-ck*.72;H=.007+gr*.0012-ck*.0065;Q=.88+gr*.06;K=1.;}
/* close-up surfaces. knit: rows of small V stitches with fuzz; weave: over and under; leather: pebbles; brushed: metal with fine
   scratches and smudges; grain: moulded plastic and rubber */
void knit(vec2 u){vec2 q=u*vec2(40.,34.);float c=floor(q.x);float fx=fract(q.x)-.5;float y=q.y+abs(fx)*1.35;float fy=fract(y)-.5;float s=ss(.52,.18,abs(fy))*ss(.5,.36,abs(fx));float tw=.5+.5*sin((fx*sign(fx)*3.+fy)*18.);float fz=gn(u*90.,vec2(90.),3.);H=.0007*s*(.8+.2*tw)+.00016*fz;A=vec3(.5)*(.74+.34*s)*(1.+.12*fz+.10*(h1(vec2(c,floor(y)))-.5));Q=.95;K=1.;}
void weave(vec2 u){vec2 q=u*44.,i=floor(q),f=fract(q)-.5;float o=mod(i.x+i.y,2.);vec2 g=o>.5?f:f.yx;float t=cos(g.x*3.1416)*ss(.52,.38,abs(g.y)),st=.5+.5*sin(g.y*36.);H=.0006*t*(.85+.15*st);A=vec3(.5)*(.70+.40*t)*(1.+.10*(h1(i)-.5)+.06*gn(u*70.,vec2(70.),2.));Q=.86-.1*t;K=1.;}
void leatherm(vec2 u){vec2 w=u+.010*vec2(gn(u*12.,vec2(12.),1.),gn(u*12.,vec2(12.),2.));float a=vb(w*38.,vec2(38.),5.,.95),b=vb(w*70.,vec2(70.),15.,.95),big=fb(u*4.,vec2(4.),4,8.);float s=ss(.0,.16,a),s2=ss(.0,.14,b);H=.00042*s+.00012*s2+big*.00006;A=vec3(.5)*(.90+.12*s)*(1.+big*.10);Q=.52+.16*(1.-s)+big*.10;K=1.;}
void brushed(vec2 u){float a=fb(vec2(u.x*3.,u.y*150.),vec2(3.,150.),3,1.),b=fb(u*4.,vec2(4.),5,7.),c=fb(u*30.,vec2(30.),4,3.);vec2 k=u*vec2(5.,7.);float sc=0.;for(int i=0;i<3;i++){float t=h1(vec2(float(i),3.))*3.14;vec2 d=vec2(cos(t),sin(t));float l=abs(gn(vec2(dot(u,d)*0.+u.x*14.*float(i+1),u.y*3.),vec2(14.*float(i+1),3.),float(i)*11.+30.));sc=max(sc,ss(.018,.0,l)*ss(.1,.4,gn(u*5.,vec2(5.),float(i)*7.+50.)));}
 A=vec3(.5)*(1.+a*.10+b*.12)*(1.-sc*.14);H=a*.00003-sc*.00008+c*.00001;Q=.56+a*.14+b*.30+c*.06+sc*.10;K=1.;}
void grain(vec2 u){vec4 v=vor(u*64.,vec2(64.),2.,1.);float n=fb(u*5.,vec2(5.),4,9.),g=ss(.5,.1,v.x);H=.00022*g*(.6+.4*v.z);A=vec3(.5)*(1.+n*.10+.06*(g-.5));Q=.70+n*.16-.05*g;K=1.;}
void main(){vec2 u=vU;float ck;A=vec3(.5);K=1.;H=0.;Q=.8;
 if(uL==0)plain(u);else if(uL==1)asphalt(u,0.);else if(uL==2)grass(u);else if(uL==3)concrete(u,ck);else if(uL==4)siding(u);else if(uL==5)brick(u);else if(uL==6)shingle(u);else if(uL==7)wood(u);else if(uL==8)dirt(u);
 else if(uL==9)stucco(u);else if(uL==10)corr(u);else if(uL==11)roofm(u);else if(uL==12)bark(u);else if(uL==13)cloth(u);else if(uL==14)denim(u);else if(uL==15)skin(u);else if(uL==16)curl(u);else if(uL==17)strand(u);
 else if(uL==18)block(u);else if(uL==19)rust(u);else if(uL==20)chain(u);else if(uL==21)hedge(u);else if(uL==22)asphalt(u,1.);else if(uL==23)sidewalk(u);else if(uL==24)gravel(u);else if(uL==25)tilef(u);else if(uL==26)tread(u);else if(uL==27)timber(u);else if(uL==28)knit(u);else if(uL==29)weave(u);else if(uL==30)leatherm(u);else if(uL==31)brushed(u);else grain(u);
 float hh=clamp(H/uH*.8+.15,0.,1.)*65535.;o0=vec4(sqrt(clamp(A,0.,1.)),K);o1=vec4(floor(hh/256.)/255.,mod(floor(hh),256.)/255.,clamp(Q,0.,1.),1.);}`;
  /* second pass: normals and small-scale occlusion from the heights */
  const FS2 = `precision highp float;precision highp int;uniform sampler2D uT;uniform float uH,uTile;uniform int uN;out vec4 o;
float ht(ivec2 p){p=(p%uN+uN)%uN;vec4 t=texelFetch(uT,p,0);return (floor(t.r*255.+.5)*256.+floor(t.g*255.+.5))/65535.*uH/.8;}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);float px=uTile/float(uN);
 float l=ht(p-ivec2(1,0)),r=ht(p+ivec2(1,0)),d=ht(p-ivec2(0,1)),u=ht(p+ivec2(0,1)),h=ht(p);
 float ld=ht(p+ivec2(-1,-1)),lu=ht(p+ivec2(-1,1)),rd=ht(p+ivec2(1,-1)),ru=ht(p+ivec2(1,1));
 vec2 g=vec2((r-l)*2.+(rd-ld)+(ru-lu),(u-d)*2.+(lu-ld)+(ru-rd))/(8.*px);vec3 n=normalize(vec3(-g,1.));
 float ao=0.;for(int k=1;k<=3;k++){int s=k==1?2:k==2?5:11;float w=float(s)*px,a=0.;for(int i=0;i<8;i++){float t=float(i)*.7854;ivec2 q=p+ivec2(round(vec2(cos(t),sin(t))*float(s)));a+=clamp((ht(q)-h)/w,0.,1.2);}ao+=a/8.;}
 o=vec4(n.xy*.5+.5,texelFetch(uT,p,0).b,clamp(1.-ao*.75,0.,1.));}`;

  function array(gl, size, layers, aniso) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(size)) + 1, gl.RGBA8, size, size, layers);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const ex = gl.getExtension('EXT_texture_filter_anisotropic'); if (ex && aniso > 1) gl.texParameterf(gl.TEXTURE_2D_ARRAY, ex.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, gl.getParameter(ex.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return t;
  }
  function bake(gl, program, size, aniso) {
    const VS = `const vec2 p[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3));out vec2 vU;void main(){vU=p[gl_VertexID]*.5+.5;gl_Position=vec4(p[gl_VertexID],0.,1.);}`;
    const P1 = program(VS, FS1), P2 = program(VS, FS2), n = LAYERS.length, vao = gl.createVertexArray();
    const TA = array(gl, size, n, aniso), TB = array(gl, size, n, aniso), tmp = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tmp); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, size, size);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f1 = gl.createFramebuffer(), f2 = gl.createFramebuffer();
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.bindVertexArray(vao); gl.viewport(0, 0, size, size); gl.activeTexture(gl.TEXTURE0);
    LAYERS.forEach((L, i) => {
      gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, f1);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, TA, 0, i); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, tmp, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      gl.useProgram(P1.p); gl.uniform1i(P1.u.uL, i); gl.uniform1f(P1.u.uH, HR[L]); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f2); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, TB, 0, i); gl.bindTexture(gl.TEXTURE_2D, tmp);
      gl.useProgram(P2.p); gl.uniform1i(P2.u.uT, 0); gl.uniform1i(P2.u.uN, size); gl.uniform1f(P2.u.uH, HR[L]); gl.uniform1f(P2.u.uTile, TILE[L]); gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f1); gl.deleteFramebuffer(f2); gl.deleteTexture(tmp); gl.deleteVertexArray(vao); gl.deleteProgram(P1.p); gl.deleteProgram(P2.p);
    for (const t of [TA, TB]) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
    return { TA, TB, size };
  }
  /* material table for the shaders: two vec4 per material */
  function table() { const a = new Float32Array(MATS.length * 8); MATS.forEach((m, i) => a.set([m.L, m.r, m.m, m.s, m.n, m.f, m.k, 0], i * 8)); return a; }
  return { LAYERS, TILE, MATS, bake, table, array };
})();
