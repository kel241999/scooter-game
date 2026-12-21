/* tex: every surface and sign in the game is made here at start-up, no image files.
   - SURF: a shader that paints tileable materials (asphalt, brick, siding, grass...) with bumps and roughness
   - atlas: one big picture with shop signs, street names, billboards, murals, posters, leaves and light sprites */
G.tex = (function () {
  /* surface size in metres for each material number, and how strong its bumps are */
  const TILE = { 1: 2.4, 2: 2.6, 3: 3, 4: 2, 5: 1.6, 6: 2, 7: 1.6, 8: 3, 12: .95, 13: .4, 14: 1.3, 15: 1.1, 16: 1.4, 18: 4, 19: 2, 20: 1.6, 21: 1.2, 22: 1.6, 23: .8, 24: 3 };
  const BUMP = { 1: .34, 2: .9, 3: .35, 4: .9, 5: .8, 6: .9, 7: .7, 8: .9, 12: .95, 13: .15, 14: 1.0, 15: 1.0, 16: .9, 18: .7, 19: .6, 20: .7, 21: .5, 22: .4, 23: .6, 24: .6 };
  const SURF = `
precision highp float;precision highp int;in vec2 vU;uniform int uL;layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
uvec2 pcg(uvec2 v){v=v*1664525u+1013904223u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;return v;}
vec2 h2(vec2 p){return vec2(pcg(uvec2(ivec2(p)+ivec2(4096))))*(1./4294967295.);}
float vn(vec2 p,vec2 per,float s){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 k=vec2(s*17.,s*31.);
 float a=h2(mod(i,per)+k).x,b=h2(mod(i+vec2(1,0),per)+k).x,c=h2(mod(i+vec2(0,1),per)+k).x,d=h2(mod(i+vec2(1,1),per)+k).x;
 return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
float fb(vec2 u,vec2 f0,int oct,float s){float a=.5,r=0.,n=0.;for(int i=0;i<oct;i++){r+=a*vn(u*f0,f0,s+float(i));n+=a;a*=.5;f0*=2.;}return r/n;}
float fb(vec2 u,float f0,int oct,float s){return fb(u,vec2(f0),oct,s);}
/* nearest cell: distance, second distance, two random numbers for the cell */
vec4 vor(vec2 u,vec2 n,float s){vec2 p=u*n,i=floor(p),f=fract(p);float d1=9.,d2=9.;vec2 id=vec2(0);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,n),o=h2(c+vec2(s*13.,s*7.));float d=length(g+o-f);
  if(d<d1){d2=d1;d1=d;id=c;}else if(d<d2)d2=d;}
 return vec4(d1,d2,h2(id+vec2(s*5.+90.,s*3.)));}
vec3 C;float H,R,A;
/* thin broken lines, like the edges of drying mud */
float crk(vec2 u,float n,float s){vec4 q=vor(u+(vec2(fb(u,6.,4,s+20.),fb(u,6.,4,s+30.))-.5)*.16,vec2(n),s);return smoothstep(.034,.006,q.y-q.x);}
void surf(int L,vec2 u){C=vec3(.5);H=0.;R=.9;A=1.;
 if(L==1){vec4 v=vor(u,vec2(176.),1.),w=vor(u+.31,vec2(64.),3.);float ag=smoothstep(.72,.10,v.x),f=fb(u,4.,5,2.),g=fb(u,34.,3,6.),big=smoothstep(.50,.18,w.x)*step(.62,w.z);
  C=vec3(.42+.18*(v.z-.4)*ag+.15*big*(w.w-.35)+.22*(f-.5)+.15*(g-.5));H=ag*.34+big*.22+g*.30;
  float k=crk(u,5.,14.)*smoothstep(.54,.64,fb(u,3.,3,15.));C*=1.-.34*k;H-=k*.5;R=.94-.15*g;}
 else if(L==2){float t=0.,sh=0.;vec3 tint=vec3(0);
  for(int k=0;k<3;k++){float n=k==0?17.:k==1?29.:43.;vec2 p=u*n;vec4 v=vor(u,vec2(n),30.+float(k));
   vec2 i=floor(p),f=fract(p);vec2 c=vec2(0);float b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=h2(mod(i+g,vec2(n))+vec2((30.+float(k))*13.,(30.+float(k))*7.));vec2 q=f-g-o;float d=length(q);if(d<b){b=d;c=q;}}
   float an=atan(c.y,c.x)+v.z*6.28,bl=pow(.5+.5*sin(an*(7.+floor(v.w*4.))+b*7.*(v.z-.5)),2.);float hh=(1.-smoothstep(.1,.95,b))*(.35+.65*bl);
   t=max(t,hh*(.8+.3*v.w));sh+=hh*.33;tint+=vec3(v.w)*hh;}
  float f=fb(u,3.,4,40.);C=mix(vec3(.17,.20,.15),vec3(.62,.66,.40),t)*(.82+.45*f);C+=(tint-.4)*vec3(.05,.02,-.03);H=t*1.3;R=.95;A=.55+.45*t;}
 else if(L==3||L==24||L==19){float f=fb(u,4.,5,50.),g=fb(u,40.,3,55.);vec4 v=vor(u,vec2(46.),57.);float po=step(.78,v.z)*smoothstep(.2,.09,v.x);
  C=vec3(.5+.20*(f-.5)+.12*(g-.5));H=g*.25+f*.2-po*.35;C*=1.-.28*po;R=.88;
  if(L==19){float s=fb(u,22.,4,60.);H=s*1.1;C=vec3(.5+.10*(s-.5)+.13*(f-.5));}
  float k=crk(u,3.,63.)*smoothstep(.57,.67,fb(u,3.,3,66.))*(L==19?.45:1.);C*=1.-.42*k;H-=k*.6;
  if(L==24){vec2 q=fract(u*2.),id=floor(u*2.),e=min(q,1.-q);float j=min(e.x,e.y);float b=h2(id+70.).x;C*=.90+.2*b;
   float jt=smoothstep(.012,.004,j);H-=jt*1.6;H-=smoothstep(.035,.01,j)*.35;C*=1.-.5*jt;C*=.93+.07*smoothstep(0.,.08,j);
   vec4 w=vor(u,vec2(9.),72.);float gum=step(.62,w.z)*smoothstep(.085,.07,w.x);C=mix(C,vec3(.26),gum*.75);R=mix(R,.6,gum);
   float st=smoothstep(.55,.75,fb(u,2.,4,75.));C*=1.-.16*st;}}
 else if(L==4){float r=u.y*10.,i=floor(r),t=fract(r);float b=h2(vec2(i,81.)).x,g=fb(u+vec2(b,0.),vec2(3.,90.),3,82.);
  H=(1.-t)*1.3+g*.08;H-=smoothstep(.06,.0,t)*1.3;C=vec3(.5*(.93+.13*b)+.06*(g-.5))*(1.-.42*smoothstep(.90,1.,t))*(.95+.05*(1.-t));
  float jx=abs(fract(u.x+b)-.5);C*=1.-.3*smoothstep(.0022,.0008,jx);C*=.92+.16*fb(u,3.,4,85.);R=.62;}
 else if(L==5||L==20){vec2 n=L==5?vec2(7.,22.):vec2(4.,8.);vec2 p=u*n;float r=floor(p.y);p.x+=mod(r,2.)*.5;vec2 i=vec2(mod(floor(p.x),n.x),r),f=fract(p);
  vec2 sz=1./n,e=min(f,1.-f)*sz;float mw=L==5?.0042:.0052;float w=fb(u,30.,3,90.);float j=min(e.x,e.y)+(w-.5)*.0025;float mo=smoothstep(mw*.55,mw*1.25,j);
  vec2 b=h2(i+vec2(91.,L==5?0.:40.));float g=fb(u,38.,3,93.),st=fb(u,3.,4,96.);
  vec3 bc=L==5?mix(vec3(.40,.38,.37),vec3(.62,.56,.52),b.x)*(b.y>.90?.62:1.):vec3(.5+.10*(b.x-.5));bc*=.86+.30*(g-.5)+.14;vec3 mc=L==5?vec3(.62,.72,.78):vec3(.40);
  C=mix(mc*(.85+.3*w),bc,mo)*(.84+.32*st);H=mo*(.9+.25*g+.2*b.x);R=mix(.96,.80,mo);A=mix(.7,1.,mo);}
 else if(L==6){float r=u.y*9.,i=floor(r),t=fract(r);float x=u.x*7.+mod(i,2.)*.5+h2(vec2(i,101.)).x*.3;float id=mod(floor(x),7.),fx=fract(x);vec2 b=h2(vec2(id,i)+102.);
  float g=fb(u,64.,3,104.);float cut=b.y>.5?.06:0.;float ed=smoothstep(.0,.05,t-cut);H=(1.-t)*1.1+g*.35+b.x*.25;float gp=smoothstep(.03,.012,min(fx,1.-fx));
  C=vec3(.32+.34*b.x+.26*(g-.5))*(1.-.45*smoothstep(.12,0.,t-cut))*(1.-.5*gp);H-=gp*.8;R=.95;}
 else if(L==7||L==22){float n=L==7?8.:9.;vec2 q=L==7?u:u.yx;float r=q.x*n,i=floor(r),t=fract(r);vec2 b=h2(vec2(i,111.+float(L)));
  float y=q.y+b.x;float seg=floor(y*(L==7?1.:1.5));float bb=h2(vec2(i,seg+130.)).x;
  float wa=fb(vec2(q.x,q.y+b.y),vec2(6.,2.),3,114.);float gr=fb(vec2(q.x,q.y+b.x),vec2(70.,3.),3,116.);float ring=.5+.5*sin((q.x*n*2.+wa*7.+b.x*9.)*6.283);
  C=vec3(.5)*(.74+.38*bb)*(.80+.26*gr+.14*ring);vec4 kn=vor(u,vec2(5.),118.);if(L==7){float k=step(.8,kn.z)*smoothstep(.16,.05,kn.x);C*=1.-.5*k;}
  float gap=smoothstep(.045,.015,min(t,1.-t));C*=1.-.72*gap;H=.8+gr*.35-gap*1.4;R=L==7?.85:.34+.2*gr;if(L==22){float sj=abs(fract(y*1.5)-.0);C*=1.-.5*smoothstep(.006,.002,min(sj,1.-sj));H*=.5;}}
 else if(L==8){float f=fb(u,4.,5,120.),g=fb(u,28.,3,124.);vec4 v=vor(u,vec2(34.),126.);float pe=step(.7,v.z)*smoothstep(.34,.16,v.x);C=vec3(.42+.42*(f-.5)+.25*(g-.5));C=mix(C,vec3(.62,.62,.60)*(.7+.5*v.w),pe);H=f*.9+g*.5+pe*.7;R=.97;}
 else if(L==12){ /* cotton: long soft drapes running along y, small cross wrinkles, a fine grain */
  vec2 w=vec2(fb(u,3.,3,131.),fb(u,3.,3,133.))-.5,p=u+w*.22;float a=fb(p,vec2(5.,1.),3,135.);a=1.-abs(a*2.-1.)*1.5;a=smoothstep(.25,1.,a);float b=fb(p+.37,vec2(10.,3.),3,138.);b=1.-abs(b*2.-1.)*1.7;b=smoothstep(.35,1.,b);
  float gr=fb(u,120.,2,140.),pt=fb(u,4.,3,144.);C=vec3(.5)*(.84+.16*a+.09*b)*(.97+.06*gr);H=a*2.6+b*1.1*pt+gr*.10;R=.90;}
 else if(L==13){float f=fb(u,30.,3,136.),g=fb(u,4.,3,138.);C=vec3(.5+.05*(f-.5)+.09*(g-.5));H=f*.3;R=.52;}
 else if(L==14){float t=0.;vec3 q=vec3(0);for(int k=0;k<3;k++){vec4 v=vor(u,vec2(9.+float(k)*4.),140.+float(k));float d=(1.-smoothstep(.05,.62,v.x))*(.55+.45*v.z);if(d>t){t=d;q=vec3(v.z,v.w,0);}}
  C=mix(vec3(.16,.19,.14),vec3(.60,.62,.42),t)*(.8+.4*q.x);H=t*1.6;R=.72;A=.4+.6*t;}
 else if(L==15){float w=fb(u,vec2(4.,2.),3,150.);float r=abs(fb(u+vec2(w*.06,0.),vec2(13.,2.),4,152.)-.5)*2.;float rr=smoothstep(.0,.35,r);C=vec3(.30+.30*rr+.16*(w-.5));H=rr*1.4;R=.95;A=.6+.4*rr;}
 else if(L==16){float r=u.x*8.;float w=.5+.5*cos(r*6.28318);float f=fb(u,vec2(3.,2.),4,160.),ru=smoothstep(.60,.80,fb(u,vec2(18.,1.),4,163.))*smoothstep(.35,.7,f);
  C=mix(vec3(.5*(.88+.2*f)),vec3(.50,.30,.17),ru*.75);H=w*1.5;float sc=abs(fract(u.y*2.)-.5);C*=1.-.18*smoothstep(.49,.499,sc);R=mix(.45,.9,ru);}
 else if(L==18){vec4 v=vor(u,vec2(92.),170.);float f=fb(u,3.,4,172.);C=vec3(.34+.30*v.z*smoothstep(.7,.1,v.x)+.26*(f-.5));H=smoothstep(.7,.1,v.x)*.7;vec2 q=fract(u*vec2(1.,4.));float s=min(q.y,1.-q.y);C*=1.-.25*smoothstep(.03,.01,s);
  float po=smoothstep(.62,.70,f);C*=1.-.3*po;R=mix(.95,.5,po);}
 else if(L==21){vec2 p=u*4.,i=floor(p),q=fract(p),e=min(q,1.-q);float j=smoothstep(.012,.03,min(e.x,e.y));float b=h2(i+180.).x,f=fb(u,5.,4,182.);C=mix(vec3(.30),vec3(.5+.07*(b-.5)+.10*(f-.5)),j);H=j*.8;R=mix(.9,.22+.15*f,j);}
 else if(L==23){float f=fb(u,64.,2,190.),g=fb(u,6.,3,192.);C=vec3(.5+.22*(f-.5)+.14*(g-.5));H=f*.9;R=1.;}}
void main(){
 if(uL==0){o0=vec4(fb(vU,4.,6,1.),fb(vU,5.,6,200.),1.-vor(vU,vec2(7.),210.).x*.7-vor(vU,vec2(15.),211.).x*.35,h2(floor(vU*512.)+300.).x);o1=vec4(fb(vU,3.,5,220.),vor(vU,vec2(24.),230.).xz,fb(vU,16.,3,240.));return;}
 float e=1./512.;surf(uL,fract(vU+vec2(e,0.)));float hx=H;surf(uL,fract(vU-vec2(e,0.)));float hx0=H;surf(uL,fract(vU+vec2(0.,e)));float hy=H;surf(uL,fract(vU-vec2(0.,e)));float hy0=H;surf(uL,vU);
 vec2 g=vec2(hx0-hx,hy0-hy)*2.4;vec3 n=normalize(vec3(g,1.));o0=vec4(clamp(C,0.,1.),clamp(H*.5+.25,0.,1.));o1=vec4(n.xy*.5+.5,R,A);}`;

  /* ---------- the picture atlas ---------- */
  const SZ = 2048, UV = {};
  let cv, g, cx = 2, cy = 2, rowH = 0;
  function slot(name, w, h, draw) {
    if (cx + w + 2 > SZ) { cx = 2; cy += rowH + 4; rowH = 0; }
    if (cy + h > SZ) throw new Error('picture atlas is full at ' + name);
    g.save(); g.beginPath(); g.rect(cx, cy, w, h); g.clip(); g.translate(cx, cy); draw(g, w, h); g.restore();
    // v is flipped so that v0 is the bottom edge
    UV[name] = [(cx + .5) / SZ, (cy + h - .5) / SZ, (cx + w - .5) / SZ, (cy + .5) / SZ];
    UV[name].ratio = w / h; cx += w + 4; rowH = Math.max(rowH, h);
  }
  const FAT = '900 ', SANS = 'px "Arial Black",Impact,Arial,sans-serif', PLAIN = 'px Arial,sans-serif';
  function fit(g, text, x, y, maxW, size, face = SANS, weight = FAT) {
    g.font = weight + size + face; let w = g.measureText(text).width; if (w > maxW) { size *= maxW / w; g.font = weight + size + face; }
    g.fillText(text, x, y); return size;
  }
  function mulberry(seed) { return G.rng(seed); }
  function shade(hex, k) { const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
  function sign(name, hex, style) {
    slot('sign:' + name, 404, 73, (g, w, h) => {
      g.scale(w / 508, h / 92); w = 508; h = 92; const st = style % 4; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (st === 0) { g.fillStyle = '#12131a'; g.fillRect(0, 0, w, h); g.strokeStyle = hex; g.lineWidth = 6; g.strokeRect(7, 7, w - 14, h - 14); g.fillStyle = shade(hex, .55); fit(g, name.toUpperCase(), w / 2, h / 2 + 4, w - 60, 56); }
      else if (st === 1) { g.fillStyle = shade(hex, -.25); g.fillRect(0, 0, w, h); g.fillStyle = shade(hex, .1); g.fillRect(0, 0, w, h * .5); g.fillStyle = '#fffaf0'; g.strokeStyle = '#1a1010'; g.lineWidth = 9; g.lineJoin = 'round'; const s = 58; g.font = FAT + s + SANS; const mw = g.measureText(name).width, sz = mw > w - 50 ? s * (w - 50) / mw : s; g.font = FAT + sz + SANS; g.strokeText(name, w / 2, h / 2 + 4); g.fillText(name, w / 2, h / 2 + 4); }
      else if (st === 2) { g.fillStyle = '#f4efe4'; g.fillRect(0, 0, w, h); g.fillStyle = shade(hex, -.35); g.fillRect(0, h - 16, w, 16); g.beginPath(); g.arc(50, h / 2 - 6, 28, 0, 7); g.fill(); g.fillStyle = '#f4efe4'; g.font = FAT + 34 + SANS; g.fillText(name[0], 50, h / 2 - 3); g.fillStyle = '#201a1a'; g.textAlign = 'left'; fit(g, name, 92, h / 2 - 5, w - 110, 48, 'px Georgia,"Times New Roman",serif'); }
      else { g.fillStyle = '#191420'; g.fillRect(0, 0, w, h); g.shadowColor = hex; g.shadowBlur = 16; g.strokeStyle = shade(hex, .35); g.lineWidth = 3; g.lineJoin = 'round'; g.font = 'italic 900 56px "Trebuchet MS",Arial,sans-serif'; const mw = g.measureText(name).width, sz = mw > w - 60 ? 56 * (w - 60) / mw : 56; g.font = 'italic 900 ' + sz + 'px "Trebuchet MS",Arial,sans-serif'; for (let i = 0; i < 3; i++) g.strokeText(name, w / 2, h / 2 + 3); g.shadowBlur = 0; g.strokeStyle = shade(hex, .8); g.lineWidth = 1.5; g.strokeText(name, w / 2, h / 2 + 3); }
    });
  }
  function street(name) {
    slot('st:' + name, 252, 44, (g, w, h) => { g.fillStyle = '#0d5a38'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e8f4ec'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, name, w / 2, h / 2 + 1, w - 30, 27, PLAIN, 'bold '); });
  }
  /* wall painting: big letters with outline, shadow and drips over loose colour shapes */
  function graffiti(id, text, cols, seed, w = 252, h = 188) {
    slot(id, w, h, (g, w, h) => {
      const r = mulberry(seed); g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.globalAlpha = .92; for (let i = 0; i < 7; i++) { g.fillStyle = cols[i % cols.length]; g.beginPath(); g.ellipse(w * (.2 + r() * .6), h * (.35 + r() * .35), w * (.10 + r() * .16), h * (.10 + r() * .16), r() * 3, 0, 7); g.fill(); }
      g.globalAlpha = 1; g.translate(w / 2, h / 2); g.transform(1, -.10, -.16, 1, 0, 0);
      const f = 'px Impact,"Arial Black",sans-serif'; let s = 96; g.font = '900 ' + s + f; const mw = g.measureText(text).width; if (mw > w * .84) s *= w * .84 / mw; g.font = '900 ' + s + f;
      g.fillStyle = '#0c0a12'; g.strokeStyle = '#0c0a12'; g.lineWidth = s * .26; g.strokeText(text, s * .06, s * .08); g.lineWidth = s * .16; g.strokeStyle = '#fbf6ea'; g.strokeText(text, 0, 0); g.strokeStyle = '#15121c'; g.lineWidth = s * .09; g.strokeText(text, 0, 0);
      const gr = g.createLinearGradient(0, -s * .5, 0, s * .5); gr.addColorStop(0, cols[0]); gr.addColorStop(.55, cols[1]); gr.addColorStop(1, cols[2 % cols.length]); g.fillStyle = gr; g.fillText(text, 0, 0);
      g.setTransform(1, 0, 0, 1, cx, cy); for (let i = 0; i < 9; i++) { const x = w * (.12 + r() * .76), y = h * (.55 + r() * .15); g.fillStyle = r() < .5 ? cols[1] : '#15121c'; g.fillRect(x, y, 2 + r() * 2, h * (.08 + r() * .2)); }
      g.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { const x = w * (.2 + r() * .6), y = h * (.25 + r() * .3); g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, q = k % 2 ? 2 : 9; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }
    });
  }
  function leaves(id, seed, base, n, long) {
    slot(id, 252, 252, (g, w, h) => {
      const r = mulberry(seed);
      for (let i = 0; i < n; i++) {
        const a = r() * 6.283, d = Math.pow(r(), .62) * w * .40, x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d, s = (long ? 24 : 19) * (.75 + r() * .55), k = i / n;
        g.save(); g.translate(x, y); g.rotate(a + (r() - .5) * 1.7); const v = .45 + .55 * k + (r() - .5) * .22;
        g.fillStyle = `rgb(${Math.round(base[0] * v)},${Math.round(base[1] * v)},${Math.round(base[2] * v)})`;
        g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(-s * .1, -s * (long ? .30 : .62), s, 0); g.quadraticCurveTo(-s * .1, s * (long ? .30 : .62), -s, 0); g.fill();
        g.strokeStyle = `rgba(${Math.round(base[0] * v * 1.35)},${Math.round(base[1] * v * 1.3)},${Math.round(base[2] * v * 1.2)},.8)`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-s * .9, 0); g.lineTo(s * .8, 0); g.stroke(); g.restore();
      }
    });
  }
  const rad = (g, x, y, r, stops) => { const q = g.createRadialGradient(x, y, 0, x, y, r); for (const [t, c] of stops) q.addColorStop(t, c); return q; };

  function build(shops, streets) {
    cv = document.createElement('canvas'); cv.width = cv.height = SZ; g = cv.getContext('2d'); cx = cy = 2; rowH = 0;
    shops.forEach(([n, hex], i) => sign(n, hex, i * 7 + n.length));
    streets.forEach(street);
    // billboards: made-up brands from the game world
    const board = (id, draw) => slot(id, 508, 236, draw);
    board('bb:runnr', (g, w, h) => { const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#ff7a2e'); q.addColorStop(1, '#e02a5a'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.textBaseline = 'middle'; fit(g, 'RUNNR', 26, 74, 300, 92); g.font = 'bold 27px Arial'; g.fillText('Hot food. Cold streets.', 30, 142); g.fillText('Ride when you want.', 30, 176); g.fillStyle = '#fff3'; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(330 + i * 34, 30); g.lineTo(380 + i * 34, 118); g.lineTo(330 + i * 34, 206); g.lineTo(352 + i * 34, 206); g.lineTo(402 + i * 34, 118); g.lineTo(352 + i * 34, 30); g.fill(); } });
    board('bb:krown', (g, w, h) => { g.fillStyle = '#ffb31a'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8241a'; g.fillRect(0, h - 58, w, 58); const bx = 384, by = 104; g.fillStyle = '#b8642a'; g.beginPath(); g.ellipse(bx, by - 26, 92, 50, 0, Math.PI, 0); g.fill(); g.fillStyle = '#4aa33a'; g.fillRect(bx - 96, by - 28, 192, 12); g.fillStyle = '#ffdf5a'; g.fillRect(bx - 90, by - 17, 180, 10); g.fillStyle = '#5a2c16'; g.fillRect(bx - 92, by - 8, 184, 24); g.fillStyle = '#b8642a'; g.fillRect(bx - 88, by + 16, 176, 24); g.fillStyle = '#5a1410'; g.textBaseline = 'middle'; fit(g, 'THE BIG KROWN', 22, 58, 250, 56); g.font = 'bold 26px Arial'; g.fillText('Two patties. No regrets.', 24, 112); g.fillStyle = '#fff'; fit(g, 'KROWN BURGER · 24 HR DRIVE-THRU', 22, h - 28, w - 44, 30); });
    board('bb:volt', (g, w, h) => { g.fillStyle = '#0c1024'; g.fillRect(0, 0, w, h); g.strokeStyle = '#cbff52'; g.lineWidth = 3; for (let i = 0; i < 9; i++) { g.globalAlpha = 1 - i * .1; g.beginPath(); g.moveTo(240, 236 - i * 26); g.lineTo(508, 200 - i * 34); g.stroke(); } g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(320, 178); g.lineTo(424, 178); g.lineTo(456, 70); g.moveTo(432, 66); g.lineTo(478, 60); g.stroke(); g.fillStyle = '#fff'; for (const x of [312, 440]) { g.beginPath(); g.arc(x, 188, 19, 0, 7); g.fill(); } g.fillStyle = '#cbff52'; g.textBaseline = 'middle'; fit(g, 'VOLT CYCLES', 24, 66, 270, 60); g.fillStyle = '#fff'; g.font = 'bold 26px Arial'; g.fillText('Forty miles an hour.', 26, 126); g.fillText('Zero gas.', 26, 160); });
    board('bb:union', (g, w, h) => { g.fillStyle = '#103c4a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2c14a'; g.beginPath(); g.arc(406, 118, 74, 0, 7); g.fill(); g.fillStyle = '#103c4a'; g.font = '900 96px Georgia,serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 406, 122); g.textAlign = 'left'; g.fillStyle = '#fff'; fit(g, 'Own the block,', 26, 72, 290, 46, 'px Georgia,serif', 'bold '); fit(g, 'not just the corner.', 26, 118, 290, 36, 'px Georgia,serif', 'bold '); g.font = 'bold 21px Arial'; g.fillStyle = '#f2c14a'; g.fillText('HARBOR CREDIT UNION', 26, 184); });
    graffiti('g:harbor', 'HARBOR', ['#ffcf3a', '#ff5a3a', '#c81a6a'], 3); graffiti('g:kings', 'KINGS', ['#6affd2', '#2a8aff', '#6a2aff'], 8);
    graffiti('g:shift', 'NIGHT SHIFT', ['#cbff52', '#3ae0a0', '#1a8a9a'], 12, 372, 188); graffiti('g:ride', 'RIDE OUT', ['#ff9ad2', '#ff4a6a', '#7a1a5a'], 17); graffiti('g:nine', '9TH AVE', ['#ffffff', '#8ad4ff', '#2a5aff'], 23); graffiti('g:hustle', 'HUSTLE', ['#ffb347', '#ff6a2a', '#8a1a1a'], 29);
    // a calmer mural: sun, water and a skyline
    slot('g:mural', 508, 236, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#2a1a5a'); q.addColorStop(.55, '#ff6a5a'); q.addColorStop(.7, '#ffc06a'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(w * .62, h * .56, 58, 0, 7); g.fill(); const r = mulberry(41); g.fillStyle = '#1c1440'; for (let x = 0; x < w;) { const bw = 16 + r() * 30, bh = 34 + r() * 92; g.fillRect(x, h * .68 - bh, bw, bh + 4); x += bw + 1; } g.fillStyle = '#0f3a6a'; g.fillRect(0, h * .68, w, h); g.fillStyle = '#ffd98a'; for (let i = 0; i < 16; i++) g.fillRect(w * .62 - (10 + r() * 60), h * (.71 + i * .018), 30 + r() * 80, 2.4); g.fillStyle = '#fff'; g.font = 'italic 900 34px Georgia,serif'; g.fillText('we still here', 22, h - 20); });
    const poster = (id, bg, fg, a, b, c) => slot(id, 124, 172, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, a, w / 2, 42, w - 16, 40); fit(g, b, w / 2, 86, w - 20, 22, PLAIN, 'bold '); g.fillRect(14, 106, w - 28, 3); fit(g, c, w / 2, 136, w - 20, 17, PLAIN, 'bold '); });
    poster('p1', '#f7e7b0', '#7a1a1a', 'FISH FRY', 'Friday 5-9', 'Church lot · Cedar St'); poster('p2', '#16161e', '#ff4ad2', 'DJ KOLA', 'Live at the Motel', 'Sat · no cover'); poster('p3', '#ffffff', '#1a2a6a', 'LOST DOG', 'Answers to Biscuit', 'Call Ms. Price'); poster('p4', '#cbff52', '#101522', 'WE BUY', 'SCOOTERS', 'any condition'); poster('p5', '#d8402a', '#fff6e0', '3 ON 3', 'Hoops · Sunday', 'Park on 1st Ave'); poster('p6', '#1a4a3a', '#ffe08a', 'ROOMS', '$175 / week', 'no credit check');
    slot('stop', 124, 124, (g, w, h) => { const oct = r => { g.beginPath(); for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4; g.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); } g.closePath(); g.fill(); }; g.fillStyle = '#fff'; oct(62); g.fillStyle = '#b81a1a'; oct(56); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'STOP', w / 2, h / 2 + 2, 92, 44, 'px "Arial Narrow",Arial,sans-serif'); });
    slot('nopark', 76, 108, (g, w, h) => { g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c01a1a'; g.lineWidth = 7; g.beginPath(); g.arc(w / 2, 38, 25, 0, 7); g.moveTo(w / 2 - 17, 20); g.lineTo(w / 2 + 17, 56); g.stroke(); g.fillStyle = '#222'; g.font = '900 34px Arial'; g.textAlign = 'center'; g.fillText('P', w / 2, 50); g.font = 'bold 13px Arial'; g.fillText('ANY TIME', w / 2, 90); });
    slot('arrow', 60, 188, (g, w, h) => { g.fillStyle = '#e8e4d8'; g.fillRect(w / 2 - 5, 62, 10, h - 66); g.beginPath(); g.moveTo(w / 2, 4); g.lineTo(w - 8, 72); g.lineTo(8, 72); g.fill(); });
    slot('bike', 92, 188, (g, w, h) => { g.strokeStyle = '#e8e4d8'; g.fillStyle = '#e8e4d8'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(w / 2 - 28, 26); g.lineTo(w / 2, 4); g.lineTo(w / 2 + 28, 26); g.moveTo(w / 2 - 28, 46); g.lineTo(w / 2, 24); g.lineTo(w / 2 + 28, 46); g.stroke(); g.lineWidth = 5; g.beginPath(); g.arc(20, 150, 13, 0, 7); g.moveTo(85, 150); g.arc(72, 150, 13, 0, 7); g.moveTo(24, 138); g.lineTo(60, 138); g.lineTo(74, 88); g.lineTo(60, 84); g.stroke(); });
    slot('manhole', 124, 124, (g, w, h) => { g.fillStyle = '#5a5d61'; g.beginPath(); g.arc(62, 62, 60, 0, 7); g.fill(); g.fillStyle = '#3a3c40'; g.beginPath(); g.arc(62, 62, 55, 0, 7); g.fill(); g.fillStyle = '#46494d'; g.beginPath(); g.arc(62, 62, 52, 0, 7); g.fill(); g.fillStyle = '#676a6f'; for (let y = 14; y < 112; y += 13) for (let x = 14 + (y % 2) * 6; x < 112; x += 13) if (Math.hypot(x - 62, y - 62) < 48) g.fillRect(x - 4, y - 4, 8, 8); g.fillStyle = '#17181a'; for (const a of [0, 3.14]) { g.beginPath(); g.arc(62 + Math.cos(a) * 34, 62, 5, 0, 7); g.fill(); } });
    for (let k = 0; k < 4; k++) slot('plate' + k, 92, 44, (g, w, h) => { const r = mulberry(700 + k); g.fillStyle = ['#f2f2ee', '#f2f2ee', '#e4ecf6', '#f6eed8'][k]; g.fillRect(0, 0, w, h); g.fillStyle = '#1a3a8a'; g.font = 'bold 9px Arial'; g.textAlign = 'center'; g.fillText('FIRST IN MOTION', w / 2, 10); g.font = '900 23px "Arial Narrow",Arial'; let s = ''; for (let i = 0; i < 3; i++) s += 'ABCDEFGHJKLMNPRSTVWXYZ'[Math.floor(r() * 22)]; g.fillText(s + '-' + (1000 + Math.floor(r() * 8999)), w / 2, 34); });
    slot('open', 124, 60, (g, w, h) => { g.fillStyle = '#0e0e14'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3a8aff'; g.lineWidth = 5; g.strokeRect(6, 6, w - 12, h - 12); g.strokeStyle = '#ff4a3a'; g.lineWidth = 3; g.font = '900 34px Arial'; g.textAlign = 'center'; g.strokeText('OPEN', w / 2, 42); });
    slot('vend', 92, 172, (g, w, h) => { g.fillStyle = '#b81a2a'; g.fillRect(0, 0, w, h); g.fillStyle = '#dfe9f4'; g.fillRect(8, 26, 56, 108); const r = mulberry(5); for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) { g.fillStyle = ['#ff7a2e', '#3ae0ff', '#7ad43a', '#ffcf3a', '#c46bff'][Math.floor(r() * 5)]; g.fillRect(12 + x * 13, 31 + y * 21, 10, 16); } g.fillStyle = '#fff'; g.font = '900 17px Arial'; g.fillText('KOLA', 12, 20); g.fillStyle = '#111'; g.fillRect(70, 44, 15, 34); g.fillRect(8, 142, 56, 22); });
    slot('menu', 188, 124, (g, w, h) => { g.fillStyle = '#17191f'; g.fillRect(0, 0, w, h); const r = mulberry(9); for (let c = 0; c < 3; c++) { g.fillStyle = ['#ffb347', '#ff6a4a', '#7dff9b'][c]; g.fillRect(8 + c * 60, 8, 52, 12); g.fillStyle = '#e8e4d8'; for (let i = 0; i < 8; i++) { g.fillRect(8 + c * 60, 28 + i * 11, 20 + r() * 16, 4); g.fillRect(48 + c * 60, 28 + i * 11, 10, 4); } } });
    slot('police', 252, 60, (g, w, h) => { g.fillStyle = '#10182c'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'POLICE', w / 2, h / 2 + 2, w - 10, 58); });
    slot('policeW', 252, 60, (g, w, h) => { g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'POLICE', w / 2, h / 2 + 2, w - 10, 58); });
    slot('hosp', 380, 60, (g, w, h) => { g.fillStyle = '#c01a1a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'EMERGENCY', w / 2, h / 2 + 2, w - 30, 44); });
    slot('motel', 188, 124, (g, w, h) => { g.fillStyle = '#1a1024'; g.fillRect(0, 0, w, h); g.shadowColor = '#ff3aa8'; g.shadowBlur = 12; g.strokeStyle = '#ff8ad0'; g.lineWidth = 3; g.font = 'italic 900 46px Georgia,serif'; g.textAlign = 'center'; for (let i = 0; i < 3; i++) g.strokeText('Tides', w / 2, 58); g.shadowColor = '#3ae0ff'; g.strokeStyle = '#b0f4ff'; g.font = '900 24px Arial'; for (let i = 0; i < 3; i++) g.strokeText('MOTEL · VACANCY', w / 2, 98, w - 20); });
    slot('garage', 508, 60, (g, w, h) => { g.fillStyle = '#ffcf3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1a1a'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'EASTSIDE GARAGE · WE BUY SCRAP', w / 2, h / 2 + 2, w - 40, 36); });
    slot('church', 316, 92, (g, w, h) => { g.fillStyle = '#16264a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.textAlign = 'center'; fit(g, 'Cedar St Baptist', w / 2, 34, w - 30, 28, 'px Georgia,serif', 'bold '); fit(g, 'Come as you are · Sun 10 AM', w / 2, 68, w - 30, 19, PLAIN, 'bold '); });
    slot('hazard', 188, 28, (g, w, h) => { g.fillStyle = '#f2b81a'; g.fillRect(0, 0, w, h); g.fillStyle = '#17171a'; for (let x = -30; x < w; x += 32) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 16, h); g.lineTo(x + 16 + h, 0); g.lineTo(x + h, 0); g.fill(); } });
    slot('roadwork', 188, 28, (g, w, h) => { g.fillStyle = '#f4f0e8'; g.fillRect(0, 0, w, h); g.fillStyle = '#f0641a'; for (let x = -30; x < w; x += 32) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 16, h); g.lineTo(x + 16 + h, 0); g.lineTo(x + h, 0); g.fill(); } });
    slot('stunt', 188, 92, (g, w, h) => { g.fillStyle = '#12131a'; g.fillRect(0, 0, w, h); g.fillStyle = '#cbff52'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(14 + i * 42, h - 14); g.lineTo(32 + i * 42, 16); g.lineTo(50 + i * 42, h - 14); g.lineTo(38 + i * 42, h - 14); g.lineTo(32 + i * 42, 46); g.lineTo(26 + i * 42, h - 14); g.fill(); } });
    slot('oil', 124, 124, (g, w, h) => { g.fillStyle = rad(g, 62, 62, 60, [[0, 'rgba(8,8,10,.95)'], [.55, 'rgba(10,10,12,.8)'], [1, 'rgba(12,12,14,0)']]); g.fillRect(0, 0, w, h); });
    // leaves with see-through gaps
    leaves('leaf0', 11, [82, 108, 52], 105, false); leaves('leaf1', 19, [98, 114, 50], 95, false); leaves('needle', 27, [56, 82, 52], 120, true); leaves('leaf2', 33, [158, 104, 44], 95, false);
    // one palm frond, stem at the bottom
    slot('frond', 124, 252, (g, w, h) => { const r = mulberry(47), n = 46; g.lineCap = 'round'; for (let i = 0; i < n; i++) { const t = i / (n - 1), y = h - 14 - t * (h - 26), len = 58 * Math.sin(Math.PI * Math.pow(.10 + t * .86, .72)) + 5; for (const s of [-1, 1]) { const k = .58 + r() * .55, dy = 20 + 16 * (1 - t) + r() * 8, c = r() < .10 ? [150, 126, 66] : [88, 116, 52]; g.strokeStyle = `rgb(${c.map(v => Math.round(v * k)).join(',')})`; g.lineWidth = 3.4 - t * 1.2; g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + s * len * .55, y - dy * .75, w / 2 + s * len, y - dy + 9); g.stroke(); } } g.strokeStyle = 'rgb(150,146,78)'; g.lineWidth = 4; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 14); g.stroke(); });
    slot('tuft', 188, 124, (g, w, h) => { const r = mulberry(77); for (let i = 0; i < 60; i++) { const x = w * (.1 + r() * .8), k = .6 + r() * .5, l = h * (.4 + r() * .55), b = (r() - .5) * 46; g.strokeStyle = `rgb(${Math.round(98 * k)},${Math.round(116 * k)},${Math.round(56 * k)})`; g.lineWidth = 2 + r() * 2; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + b * .2, h - l * .6, x + b, h - l); g.stroke(); } });
    // soft light and smoke sprites (white, tinted when drawn)
    slot('s:glow', 124, 124, (g, w, h) => { const st = []; for (let i = 0; i <= 12; i++) { const t = i / 12, k = Math.pow(1 - t, 2.6); st.push([t, `rgba(255,255,255,${k.toFixed(4)})`]); } g.fillStyle = rad(g, 62, 62, 61, st); g.fillRect(0, 0, w, h); });
    slot('s:smoke', 124, 124, (g, w, h) => { const r = mulberry(88); for (let i = 0; i < 34; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 34, x = 62 + Math.cos(a) * d, y = 62 + Math.sin(a) * d, q = 12 + r() * 16; g.fillStyle = rad(g, x, y, q, [[0, 'rgba(255,255,255,.13)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, w, h); } });
    slot('s:spark', 60, 28, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(.75, 'rgba(255,255,255,1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.ellipse(w / 2, h / 2, w / 2 - 1, 5, 0, 0, 7); g.fill(); });
    slot('s:ring', 124, 124, (g, w, h) => { g.fillStyle = rad(g, 62, 62, 60, [[0, 'rgba(255,255,255,0)'], [.62, 'rgba(255,255,255,0)'], [.82, 'rgba(255,255,255,.9)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, w, h); });
    slot('s:star', 124, 124, (g, w, h) => { g.globalCompositeOperation = 'lighter'; g.fillStyle = rad(g, 62, 62, 40, [[0, 'rgba(255,255,255,1)'], [.12, 'rgba(255,255,255,.7)'], [.4, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, w, h); for (const [sx, sy] of [[1, .035], [.035, 1]]) { g.save(); g.translate(62, 62); g.scale(sx, sy); g.fillStyle = rad(g, 0, 0, 60, [[0, 'rgba(255,255,255,.9)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(-62, -62 / .035, 124, 124 / .035); g.restore(); } });
    slot('s:beam', 60, 124, (g, w, h) => { for (let y = 0; y < h; y++) { const t = y / h, wd = 4 + t * 25; const q = g.createLinearGradient(w / 2 - wd, 0, w / 2 + wd, 0), a = Math.pow(1 - t, 1.5) * .8; q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(.5, `rgba(255,255,255,${a.toFixed(3)})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, y, w, 1); } });
    slot('s:pool', 124, 188, (g, w, h) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = 1 - y / h, u = (x - w / 2) / (w / 2), sp = .28 + .72 * v, a = Math.max(0, 1 - Math.pow(Math.abs(u) / sp, 2.2)) * Math.pow(v, .5) * Math.pow(1 - v, 1.15) * 2.0, k = (y * w + x) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = Math.min(255, a * 255); } g.putImageData(im, cx, cy); });
    slot('s:dot', 28, 28, (g, w, h) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(14, 14, 12, 0, 7); g.fill(); });
    slot('s:leaf', 44, 28, (g, w, h) => { g.fillStyle = '#c8923a'; g.beginPath(); g.moveTo(2, 14); g.quadraticCurveTo(20, -4, 42, 14); g.quadraticCurveTo(20, 32, 2, 14); g.fill(); });
    slot('s:note', 28, 44, (g, w, h) => { g.fillStyle = '#7dd48a'; g.fillRect(2, 2, 24, 40); g.fillStyle = '#2a6a3a'; g.font = '900 24px Georgia'; g.textAlign = 'center'; g.fillText('$', 14, 31); });
    slot('s:white', 12, 12, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); });
    return cv;
  }
  return { TILE, BUMP, SURF, UV, SZ, build, get canvas() { return cv; }, get used() { return cy + rowH; } };
})();
