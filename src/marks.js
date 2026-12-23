/* marks: what stays behind. Blood on the ground, on walls and on whoever was hit, bullet holes, scorched asphalt. They are painted
   into the surfaces themselves (see MKV/MKF below), so they catch the light and shine while they are wet like the rest of the
   street. Blood can be turned off in Settings. */
G.marks = (function () {
  const N = 230, L = [], R = Math.random, A = new Float32Array(N * 12), wait = [], SPLAT = 0, POOL = 1, RUN = 2, HOLE = 3, BURN = 4, LIFE = [110, 170, 110, 90, 170];
  const on = () => !(G.settings && G.settings.blood === 0), rnd = (a, b) => a + R() * (b - a);
  function add(k, p, n, s, o = {}) { if (L.length >= N) { let i = 0; for (let j = 1; j < L.length; j++) if (L[j].t / LIFE[L[j].k] > L[i].t / LIFE[L[i].k]) i = j; L.splice(i, 1); } const m = Object.assign({ k, x: p[0], y: p[1], z: p[2], nx: n[0], ny: n[1], nz: n[2], s, r: R() * 6.28, e: R(), a: 1, w: 1, t: 0, g: 0 }, o); L.push(m); return m; }
  const ground = (x, z) => G.city.groundY(x, z), room = () => G.places && G.places.room || G.lick && G.lick.inside;
  /* somebody bleeds. p: where, d: the way it was pushed, k: how much, who: them, part: head, face, body, legs */
  function blood(p, d, k = 1, who = null, part = 'body') {
    if (!on()) return; const l = Math.hypot(d[0], d[1], d[2]) || 1, u = [d[0] / l, d[1] / l, d[2] / l]; if (G.fx) G.fx.gore(p, u, k); if (who && G.PEOPLE && G.PEOPLE.wound) G.PEOPLE.wound(who, p, part === 'face' ? .035 : .045 + .05 * Math.min(k, 1.2), part); if (room()) return;
    // drops on the ground behind them
    const n = part === 'face' ? (R() < .6 ? 1 : 0) : 1 + Math.round(k * 2.2); for (let i = 0; i < n; i++) { const q = rnd(.15, 1.5) * Math.sqrt(k), a = Math.atan2(u[0], u[2]) + rnd(-.5, .5), x = p[0] + Math.sin(a) * q, z = p[2] + Math.cos(a) * q; add(SPLAT, [x, ground(x, z), z], [0, 1, 0], rnd(.07, .20) * Math.sqrt(k) * (part === 'face' ? .6 : 1), { r: a, w: rnd(1, 1.7), wait: rnd(.12, .4) }); }
    // and on a wall right behind them
    if (part !== 'face' && G.aim && G.aim.world) { const b = G.aim.world(p, u, 2.6); if (b && b.k !== 'ground' && b.k !== 'water' && b.k !== 'car' && b.n && Math.abs(b.n) !== 2) { const q = [0, 1, 2].map(i => p[i] + u[i] * b.t), nn = side(b.n); if (q[1] > ground(q[0], q[2]) + .2) add(R() < .6 ? RUN : SPLAT, q, nn, rnd(.22, .42) * Math.sqrt(k) * (1 - b.t / 4), { r: 0, wait: b.t * .05 }); } }
  }
  /* they are not getting up: a pool under them once they lie still */
  function down(o, k = 1) { if (on()) wait.push({ o, t: 1.15, k }); }
  /* which way a wall looks: rays say 1, 2, 3 for x, y, z, minus when it faces the other way */
  const side = n => { const q = [0, 0, 0]; q[Math.abs(n) - 1] = Math.sign(n); return q; };
  /* a bullet went into something hard */
  function hole(p, n) { if (!n || room()) return; add(HOLE, p, side(n), rnd(.045, .075)); }
  function burn(x, y, z, r) { add(BURN, [x, y, z], [0, 1, 0], r); }
  function update(dt) {
    for (let i = wait.length - 1; i >= 0; i--) { const w = wait[i], o = w.o; if ((w.t -= dt) > 0) continue; wait.splice(i, 1); const still = o.out === true || o.state === 'out'; if (!still || room() && o !== null) continue; const c = o._a && o._a.w0 ? o._a.w0 : [o.x, 0, o.z], h = o._a && o._a.nk ? o._a.nk : c, x = c[0] * .35 + h[0] * .65, z = c[2] * .35 + h[2] * .65; if (Math.hypot(x - o.x, z - o.z) < 2) add(POOL, [x, ground(x, z), z], [0, 1, 0], rnd(.46, .72) * Math.min(1.3, w.k), { g: rnd(7, 12) }); }
    for (let i = L.length - 1; i >= 0; i--) { const m = L[i]; if (m.wait > 0) { m.wait -= dt; continue; } if ((m.t += dt) > LIFE[m.k]) L.splice(i, 1); }
  }
  /* the ones near the camera, ready for the renderer: x y z size | normal, turn | kind + how dry, seed, alpha, stretch */
  function data(cam) {
    let n = 0; const e = cam.eye, bl = on(); for (const m of L) { if (m.wait > 0 || (!bl && m.k < 3)) continue; const d = Math.hypot(m.x - e[0], m.z - e[2]) / (G.lodK || 1); if (d > (m.k === HOLE ? 26 : m.k === BURN ? 80 : 45) || !G.R.inView(m.x, m.y, m.z, m.s * 2)) continue;
      const o = n++ * 12, life = LIFE[m.k], s = m.g ? m.s * (.16 + .84 * (1 - Math.pow(1 - Math.min(1, m.t / m.g), 2.2))) : m.s; A[o] = m.x; A[o + 1] = m.y; A[o + 2] = m.z; A[o + 3] = s; A[o + 4] = m.nx; A[o + 5] = m.ny; A[o + 6] = m.nz; A[o + 7] = m.r; A[o + 8] = m.k + Math.min(.9, m.t / (m.k === POOL ? 160 : 45)); A[o + 9] = m.e; A[o + 10] = m.a * Math.min(1, (life - m.t) / 12) * Math.min(1, m.t * 14); A[o + 11] = m.w; }
    return n ? { a: A, n } : null;
  }
  function clear() { L.length = 0; wait.length = 0; }
  return { blood, down, hole, burn, update, data, clear, list: L };
})();
(function () {
  const MKV = `layout(location=0)in vec2 aQ;layout(location=1)in vec4 iP;layout(location=2)in vec4 iN;layout(location=3)in vec4 iK;uniform mat4 uVP;uniform vec3 uCam;out vec2 vQ;flat out vec3 vN,vT,vB;flat out vec4 vK;
void main(){vec3 N=normalize(iN.xyz),u=abs(N.y)<.9?vec3(0.,1.,0.):vec3(0.,0.,1.),X=normalize(cross(u,N)),Y=cross(N,X);float c=cos(iN.w),s=sin(iN.w);vT=X*c+Y*s;vB=Y*c-X*s;vN=N;vK=iK;vQ=aQ;vec3 w=iP.xyz+(vT*aQ.x+vB*aQ.y*iK.w)*iP.w;w+=N*(.003+.0011*length(w-uCam));gl_Position=uVP*vec4(w,1.);}`;
  const MKF = G.SH.NZ + `in vec2 vQ;flat in vec3 vN,vT,vB;flat in vec4 vK;layout(location=0)out vec4 g0;layout(location=1)out vec4 g1;layout(location=2)out vec4 g2;
#ifdef VEL
layout(location=3)out vec4 g3;
#endif
/* drops that hit the ground: a few uneven blots, short runs away from the middle, and specks thrown farther */
float speck(vec2 q,float s){float r=length(q),m=0.;for(int o=0;o<2;o++){float K=o==0?7.:13.;vec2 u=q*K+s*7.+(vec2(nz(q*5.+s*9.),nz(q*5.+s*19.))-.5)*.5,g=floor(u),f=fract(u)-.5;vec3 h=h3(g+s*53.+float(o)*19.);float rr=(.05+.20*h.x*h.x)*smoothstep(1.,.25,r);if(rr>.02&&h.z>(o==0?.66:.60))m=max(m,smoothstep(rr*1.05,rr*.6,length((f-(h.xy-.5)*.42)*vec2(1.,.75+.5*h.y))));}return m;}
float splat(vec2 q,float s){float r=length(q);vec2 d0=q/max(r,1e-3);vec2 w=vec2(nf(q*3.1+s*23.),nf(q*3.1+s*23.+9.))-.5;vec2 p=q+w*.16;float m=smoothstep(.04,-.04,length(p)-(.11+.36*sq(nf(d0*1.6+s*37.))));
 for(int i=0;i<6;i++){vec2 h=h2(vec2(float(i)+3.,s*91.)),g=h2(vec2(float(i)+11.,s*57.));float an=h.x*6.2832,L=.14+.52*h.y*h.y;vec2 c=vec2(cos(an),sin(an));float rr=.030+.085*g.x*g.x*(1.-L*.6),t=dot(p,c),e=abs(dot(p,vec2(-c.y,c.x)));m=max(m,smoothstep(.018,-.018,length(p-c*L)-rr));if(g.y>.45&&t>0.&&t<L)m=max(m,smoothstep(rr*.5,rr*.1,e)*smoothstep(L*.2,L,t));}
 return max(m,speck(q,s));}
void main(){int k=int(vK.x);float dry=fract(vK.x)/.9,s=vK.y,r=length(vQ),a=0.,rg=.5;vec3 c=vec3(0.);vec2 nq=vec2(0.);vec2 d0=vQ/max(r,1e-3);vec3 wet=mix(vec3(.088,.0028,.0024),vec3(.030,.0065,.0042),smoothstep(.1,.9,dry));
 if(k==0){a=splat(vQ,s);c=wet*(.75+.5*nz(vQ*9.+s*7.));rg=mix(.16,.62,dry);}
 else if(k==1){float R0=.84+.24*(nf(d0*1.15+s*41.)-.5)+.10*(nf(d0*3.1+s*17.)-.5);a=smoothstep(R0,R0-.035,r);float e=smoothstep(R0-.13,R0,r);nq=d0*e*.55;c=mix(vec3(.040,.0012,.0011),wet,e*.7)*mix(1.,.6,dry);rg=mix(.055,.34,dry*dry);a=max(a,speck(vQ*1.02,s)*step(R0,r));}
 else if(k==2){vec2 q=vQ+vec2(0.,-.38);a=splat(q*1.35,s);float x=vQ.x*9.+s*5.,id=floor(x),hx=h1(vec2(id,s*17.)),f=abs(fract(x)-.5-(hx-.5)*.4),L=.30+1.05*hx*hx;float t=.45-vQ.y;float w=mix(.16,.07,sat(t/L));a=max(a,step(abs(id+.5),4.)*smoothstep(w,w*.4,f)*step(0.,t)*smoothstep(L,L-.05,t)*step(.35,hx));a=max(a,smoothstep(.21,.10,length(vec2(fract(x)-.5-(hx-.5)*.4,(t-L)*3.2)))*step(.35,hx)*step(abs(id+.5),4.));c=wet;rg=mix(.14,.55,dry);}
 else if(k==3){float n=nf(d0*2.3+s*29.),h=.20+.07*(n-.5),ring=.50+.55*(n-.4);float in1=smoothstep(h+.05,h-.02,r),ch=smoothstep(ring,ring-.12,r);a=max(in1,ch*.85);c=mix(vec3(.40,.385,.36)*(.7+.6*nz(vQ*7.+s*9.)),vec3(.008),in1);rg=.92;nq=-d0*ch*(1.-in1)*.7;float cr=smoothstep(.025,.0,abs(sin(atan(vQ.y,vQ.x)*2.5+n*5.))*r)*smoothstep(1.,.4,r);a=max(a,cr*.7);c=mix(c,vec3(.03),cr*(1.-ch));}
 else{float n=nf(vQ*2.6+s*70.)*.7+nf(vQ*9.+s*31.)*.3;a=smoothstep(1.02,.30,r+(n-.5)*.95)*(.55+.45*smoothstep(.9,.1,r))*.95;c=vec3(.0105,.0098,.0092)*(1.+n);rg=.96;}
 a*=vK.z;if(a<.01)discard;vec3 N=normalize(vN+(vT*nq.x+vB*nq.y));g0=vec4(sqrt(sat3(c)),a);g1=vec4(octE(N),rg,a);g2=vec4(0.,0.,1.,0.);
#ifdef VEL
 g3=vec4(0.);
#endif
}`;
  Object.assign(G.SH, { MKV, MKF });
})();
