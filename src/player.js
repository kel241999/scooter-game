/* player: the scooter and its rider.
   Riding: throttle, brakes, leaning turns, power slides, boost, hops, ramps, spins, flips, whips, manuals and grinds,
   battery, curbs, potholes, crashes and injuries. On foot: walking, running, jumping and vaulting fences. */
G.player = (function () {
  const GR = 12.5, PI = Math.PI, clamp = G.clamp, lerp = G.lerp;
  const S = {
    x: 0, z: 0, y: .16, h: 0, v: 0, steer: 0, lean: 0, pitch: 0, batt: 1, inj: 0, fall: 0, fallDir: 1, fallSpin: 0,
    surf: 'walk', bump: 0, shake: 0, kick: 0, wheel: 0, braking: false, charging: false, msg: null,
    up: { battery: 0, motor: 0, tires: 0, brakes: 0 }, air: 0, flight: null, land: 0, crashes: 0, odo: 0, mode: 'ride', phase: 0,
    // new handling: py is the height of the wheels, vy up and down speed, slip the angle between nose and travel
    py: .16, vy: 0, climb: 0, slip: 0, drift: null, juice: .35, boosting: false, man: 0, grind: null, foot: 0, crouch: 0, look: 0, airT: 0, best: { air: 0, jump: 0 }
  };
  // where the scooter is while you are on foot
  const SC = { x: 0, z: 0, y: .16, h: 0 };
  const look = { skin: G.col('#4a2c1e'), shirt: G.col('#34373d'), pants: G.col('#2c374c'), hair: G.col('#0c0a09'), shoes: G.col('#e8e8e8'), bag: true, body: 'hoodM', style: 'fade', hi: true, acc: G.col('#1a1b1f'), acc2: G.col('#1c1d21'), sole: [.8, .8, .78] };
  /* the machine you ride: each scooter from the dealer changes these */
  const STOCK = { top: 10.6, accel: 4.4, brake: 6.0, grip: 1, cap: 1, rough: 0, pop: 1, big: 0 };
  const spec = () => (G.life && G.life.spec()) || STOCK;
  const stats = () => {
    const u = S.up, m = spec();
    return { top: m.top + u.motor * 1.3, accel: m.accel + u.motor * .6, brake: m.brake + u.brakes * 1.5, grip: m.grip + u.tires * .15, cap: m.cap + u.battery * .35, rough: m.rough, pop: m.pop, big: m.big };
  };
  const MPS_TO_MPH = 2.23694, sound = (k, a) => G.audio && G.audio[k] && G.audio[k](a), T = () => G.tricks;
  function place(x, z, h) { S.x = x; S.z = z; S.h = h; S.v = 0; S.fall = 0; S.slip = 0; S.drift = null; S.grind = null; S.man = 0; S.vy = 0; if (G.city && G.city.surface) S.py = S.y; ground(); }
  const riding = () => S.mode === 'ride';
  function hopOff() {
    if (S.flight || !riding() || S.fall > 0 || Math.abs(S.v) > 1.6) return false;
    Object.assign(SC, { x: S.x, z: S.z, y: S.y, h: S.h }); S.mode = 'walk'; S.v = 0; S.lean = 0; S.charging = false; S.boosting = false; S.drift = null; S.man = 0;
    const rx = -Math.cos(S.h), rz = Math.sin(S.h); S.x += rx * .65; S.z += rz * .65; sound('thud', .15); G.emit && G.emit('hopoff'); return true;
  }
  function nearScooter() { return !riding() && !SC.gone && Math.hypot(S.x - SC.x, S.z - SC.z) < 1.9; }
  function hopOn() {
    if (S.flight || !nearScooter() || S.fall > 0) return false;
    S.mode = 'ride'; S.x = SC.x; S.z = SC.z; S.y = SC.y; S.py = SC.y; S.h = SC.h; S.v = 0; S.slip = 0; S.charging = false; sound('thud', .15); G.emit && G.emit('hopon'); return true;
  }
  function scooterPos() { return riding() ? S : SC; }
  const heightAt = (x, z) => G.city.groundAt ? G.city.groundAt(x, z) : G.city.heightOf(G.city.surface(x, z));

  // Check a narrow corridor through a single residential fence. Walls,
  // security fencing, parked vehicles and obstructed landings stay solid.
  function vaultPath(h) {
    const dx=Math.sin(h), dz=Math.cos(h);
    const boxes=[...G.city.query(S.x,S.z,3),...G.extraSolids()];
    const touches=(b,x,z,r)=>x>b.x0-r && x<b.x1+r && z>b.z0-r && z<b.z1+r;
    for (const b of boxes) {
      if(b.k!=='fence' || b.h>1.85) continue;
      const alongX=b.x1-b.x0>b.z1-b.z0;
      const normal=alongX?dz:dx;
      if(Math.abs(normal)<.7) continue;
      const t=(alongX?(b.z0+b.z1)/2-S.z:(b.x0+b.x1)/2-S.x)/normal;
      if(t<.1 || t>1.45 || !touches(b,S.x+dx*t,S.z+dz*t,.02)) continue;
      const len=t+.85/Math.abs(normal);
      for(let i=1;i<=16;i++){
        const x=S.x+dx*len*i/16,z=S.z+dz*len*i/16;
        if(boxes.some(o=>o!==b && o.h>.32 && touches(o,x,z,.31))) return null;
      }
      return {dx:dx*len,dz:dz*len,height:b.h,contact:t/len};
    }
    return null;
  }
  function ground() { S.flight=null; S.air=0; S.land=0; S.vy=0; S.spin=0; S.flip=0; S.whip=0; S.bar=0; S.py=S.y; }
  function jump(inp) {
    if(S.fall>0 || S.charging || G.combat?.st.outcome) return;
    if(riding()) return hop(inp);
    if(S.flight || S.land>.04) return;
    const moving=Math.hypot(inp.mx||0,inp.my||0)>.12;
    const h=moving?(G.camYaw??S.h)+Math.atan2(-inp.mx,inp.my):S.h;
    const vault=vaultPath(h);
    if(vault){ S.h=h; S.v=0; S.aiming=false; }
    S.flight={vault,x:S.x,z:S.z,t:0,duration:vault?.height? .76+vault.height*.12 : .74};
  }
  /* jumping and vaulting on foot */
  function flight(dt){
    S.land=Math.max(0,S.land-dt);
    const a=S.flight;
    if(!a || a.ride) return false;
    const u=Math.min(1,(a.t+=dt)/a.duration), v=a.vault;
    if(v) {
      const t=u<.5 ? v.contact*G.smooth(0,.5,u) : v.contact+(1-v.contact)*G.smooth(.5,1,u);
      S.x=a.x+v.dx*t; S.z=a.z+v.dz*t;
      S.y=G.city.heightOf(G.city.surface(S.x,S.z));
    }
    S.air=(v?v.height+.02:4.905*(a.duration/2)**2)*4*u*(1-u);
    if(u>=1) {
      ground(); S.land=.16; S.shake=Math.max(S.shake,.12);
      sound('thud',v?.28:.16);
    }
    return !!v;
  }

  /* ---------- hops, air and tricks on the scooter ---------- */
  function hop() {
    const st = stats();
    if (S.flight) { // already in the air: kick the deck around
      if (S.flight.ride && !S.whipV && S.flight.t > .06 && timeLeft() > .44) { S.whipV = (S.steer < -.2 ? -1 : 1) * 2 * PI / .42; S.whipT = .42; sound('swing'); } return;
    }
    if (S.grind) { const g = S.grind; S.grind = null; launch(3.6 * st.pop, 'ollie'); S.x += -Math.cos(S.h) * .0; g.done = true; return; }
    if (S.land > .10) return;
    launch(3.72 * st.pop + Math.max(0, S.climb) * .92, 'ollie'); sound('thud', .12);
  }
  /* seconds until the wheels touch down again */
  const timeLeft = () => { const d = Math.max(0, S.py - heightAt(S.x, S.z)); return (S.vy + Math.sqrt(Math.max(0, S.vy * S.vy + 2 * GR * d))) / GR; };
  function launch(vy, why) { S.vy = vy; S.flight = { ride: true, t: 0, why, x: S.x, z: S.z, h: S.h, top: S.py, from: S.py }; S.py += .001; S.spin = 0; S.flip = 0; S.whip = 0; S.bar = 0; S.spinV = 0; S.flipV = 0; S.whipV = 0; S.barV = 0; S.whips = 0; S.bars = 0; S.land = 0; if (S.drift) endDrift(false); }
  function airborne(dt, inp) {
    const f = S.flight; f.t += dt; S.vy -= GR * dt; S.py += S.vy * dt; f.top = Math.max(f.top, S.py); S.airT = f.t;
    S.steer += (clamp(inp.steer, -1, 1) - S.steer) * Math.min(1, dt * 10); const my = inp.my || 0, left = timeLeft();
    // left and right spin you half a turn at a time, up and down flip you all the way round. A trick only starts if there is time to finish it.
    if (!S.spinV && Math.abs(S.steer) > .6 && f.t > .05 && left > .38) { S.spinV = Math.sign(S.steer) * PI / .35; S.spinT = .35; }
    if (S.spinV) { S.spin += S.spinV * dt; if ((S.spinT -= dt) <= 0) { S.spin = Math.round(S.spin / PI) * PI; S.spinV = 0; } } else if (Math.abs(S.steer) <= .6) S.h -= S.steer * 1.1 * dt;
    if (!S.flipV && Math.abs(my) > .55 && f.t > .06 && left > .74) { const T1 = clamp(left - .16, .62, .80); S.flipV = Math.sign(my) * 2 * PI / T1; S.flipT = T1; sound('swing'); }
    if (S.flipV) { S.flip += S.flipV * dt; if ((S.flipT -= dt) <= 0) { S.flip = Math.round(S.flip / (2 * PI)) * 2 * PI; S.flipV = 0; } }
    if (S.whipV) { S.whip += S.whipV * dt; if ((S.whipT -= dt) <= 0) { S.whips++; S.whip = 0; S.whipV = 0; } }
    if (inp.brake > .5 && !S.brakeWas && !S.barV && f.t > .08 && left > .36) { S.barV = 2 * PI / .34; S.barT = .34; sound('swing'); } S.brakeWas = inp.brake > .5; if (S.barV) { S.bar += S.barV * dt; if ((S.barT -= dt) <= 0) { S.bars++; S.bar = 0; S.barV = 0; } }
    S.lean += (S.steer * .25 - S.lean) * Math.min(1, dt * 4); S.wheel += S.v * dt / .13;
    S.x += Math.sin(S.h) * S.v * dt; S.z += Math.cos(S.h) * S.v * dt; S.odo += Math.abs(S.v) * dt;
    if (S.vy < 1.5 && catchRail()) return;
    const g = heightAt(S.x, S.z); S.y = g; S.air = Math.max(0, S.py - g);
    if (S.py <= g) touchdown(g); else collide(false);
  }
  function touchdown(g) {
    const f = S.flight, hit = -S.vy, spinN = Math.round(S.spin / PI), offS = Math.abs(S.spin - spinN * PI), flipN = Math.round(S.flip / (2 * PI)), offF = Math.abs(S.flip - flipN * 2 * PI), t = f.t, dist = Math.hypot(S.x - f.x, S.z - f.z);
    // slope under the wheels soaks up part of the drop
    const ah = heightAt(S.x + Math.sin(S.h) * .5, S.z + Math.cos(S.h) * .5), soak = clamp((g - ah) / .5 * S.v * .8, 0, 6), force = hit - soak;
    ground(); S.y = S.py = g; S.climb = 0; S.airT = 0;
    const late = (S.whipV && S.whipT > .10) || (S.barV && S.barT > .10); S.whipV = S.barV = 0; if (offF > 1.0 || (offS > 1.15 && S.v > 3) || late) return crash(Math.max(6, S.v * .8), 'land');
    if (force > 13.5) return crash(force * .7, 'land');
    S.land = .16; S.crouch = clamp(force / 9, .25, 1); S.shake = Math.max(S.shake, clamp(force / 16, .08, .6)); sound('land', clamp(force / 9, .2, 1.2)); G.fx && G.fx.dust(S.x, g + .05, S.z, 3 + Math.round(force * .6), S.surf === 'grass' ? [.35, .33, .2] : [.45, .45, .46], .7);
    if (force > 8) S.v *= .9;
    const tk = T(); if (!tk) return; const deg = Math.abs(spinN) * 180;
    if (deg) tk.add(deg + (deg % 360 ? ' spin' : ''), deg * 1.25 + (deg > 360 ? 150 : 0)); if (flipN) tk.add((Math.abs(flipN) > 1 ? 'Double ' : '') + (flipN < 0 ? 'Backflip' : 'Front flip'), 800 * Math.abs(flipN) * (Math.abs(flipN) > 1 ? 1.4 : 1)); if (S.whips) tk.add((S.whips > 1 ? S.whips + 'x ' : '') + 'Tailwhip', 260 * S.whips); if (S.bars) tk.add((S.bars > 1 ? S.bars + 'x ' : '') + 'Barspin', 210 * S.bars);
    S.whips = S.bars = 0; if (t > .95) { tk.add(t > 1.9 ? 'Massive air' : t > 1.4 ? 'Huge air' : 'Big air', Math.round(t * 260 / 10) * 10); S.best.air = Math.max(S.best.air, t); S.best.jump = Math.max(S.best.jump, dist); } G.emit && G.emit('landed', { t, dist, top: f.top });
  }
  /* rails and ledges: come down on one while moving along it */
  function catchRail() {
    for (const r of G.city.rails || []) {
      if (r === S.lastRail && G.simT - S.lastRailT < .5) continue; const dx = r.b[0] - r.a[0], dz = r.b[2] - r.a[2], t = ((S.x - r.a[0]) * dx + (S.z - r.a[2]) * dz) / (r.L * r.L); if (t < -.02 || t > .97) continue;
      const px = r.a[0] + dx * t, pz = r.a[2] + dz * t, off = Math.hypot(S.x - px, S.z - pz), y = lerp(r.a[1], r.b[1], t); if (off > .62 || S.py < y - .22 || S.py > y + .34) continue;
      const dir = Math.sin(S.h) * dx / r.L + Math.cos(S.h) * dz / r.L; if (Math.abs(dir) < .62 || S.v < 2) continue;
      if (Math.abs(S.flip % (2 * PI)) > 1 && Math.abs(S.flip % (2 * PI)) < 5.2) return false;
      const n = Math.round(S.spin / PI), tk = T(); if (tk && n) tk.add(Math.abs(n) * 180 + ' to rail', Math.abs(n) * 200); S.flight = null; S.spin = S.flip = S.whip = S.bar = 0; S.whipV = S.barV = 0;
      S.grind = { r, t: clamp(t, 0, 1), d: Math.sign(dir), v: Math.max(4.5, S.v * Math.abs(dir)), time: 0 }; S.lastRail = r; S.lastRailT = G.simT; sound('clank'); if (tk) tk.add('Grind', 120); return true;
    } return false;
  }
  function grinding(dt) {
    const g = S.grind, r = g.r; g.time += dt; g.v = Math.max(3, g.v - .5 * dt); g.t += g.d * g.v * dt / r.L; const t = clamp(g.t, 0, 1); S.x = lerp(r.a[0], r.b[0], t); S.z = lerp(r.a[2], r.b[2], t); S.py = lerp(r.a[1], r.b[1], t) + .03; S.y = heightAt(S.x, S.z); S.air = Math.max(0, S.py - S.y); S.v = g.v; S.h += G.angDiff(S.h, Math.atan2((r.b[0] - r.a[0]) * g.d, (r.b[2] - r.a[2]) * g.d)) * Math.min(1, dt * 16);
    S.lean = Math.sin(G.simT * 9) * .06; S.steer *= .9; T() && T().hold('Grind', 420, dt); if (G.fx && Math.random() < .8) G.fx.sparks(S.x, S.py, S.z, -Math.sin(S.h) * 3, -Math.cos(S.h) * 3, 2, .6); G.audio && G.audio.scrape && G.audio.scrape(1);
    if (g.t <= 0 || g.t >= 1) { S.grind = null; S.lastRailT = G.simT; launch(1.3, 'rail'); }
  }

  function crash(sev, why) {
    const hx = S.py; S.grind = null; S.boosting = false; const spd = S.v, wasAir = S.air;
    ground();
    if (S.fall > 0) return;
    if (!riding()) { S.fall = 2.0; S.v = 0; S.inj = clamp(S.inj + clamp(sev * 2.5, 5, 40), 0, 100); S.shake = 1; sound('thud', 1);
      G.hud && G.hud.toast(why === 'car' ? 'You got hit by a car!' : 'You went down!', 'bad'); G.emit && G.emit('crash', { sev, why }); return; }
    S.fall = 2.4; S.fallDir = Math.random() < .5 ? -1 : 1; S.fallSpeed = S.v; S.drift = null; S.slip = 0; S.man = 0;
    const s = Math.sin(S.h), c = Math.cos(S.h), up = clamp(spd * .22, 1, 3.4);
    S.rag = { x: S.x, y: Math.max(hx, S.y) + .25 + wasAir * .2, z: S.z, vx: s * spd * .80 + c * S.fallDir * 1.2, vy: up, vz: c * spd * .80 - s * S.fallDir * 1.2, a: 0, av: clamp(spd * .75, 2, 8), yaw: S.h, yv: S.fallDir * (1 + Math.random() * 2), t: 0 };
    S.sled = { roll: 0, yaw: 0, yv: S.fallDir * (1.5 + spd * .28) };
    const guard = G.life ? G.life.armor() : 1, hurt = clamp(sev * 3.2, 6, 45) * guard;
    S.inj = clamp(S.inj + hurt, 0, 100); S.crashes++; S.shake = 1; sound('crash', clamp(sev / 10, .4, 1.3)); G.fx && G.fx.dust(S.x, S.y + .1, S.z, 9, undefined, 1); G.fx && G.fx.sparks(S.x, S.y + .1, S.z, s * spd * .4, c * spd * .4, 14);
    G.hud && G.hud.toast(why === 'pothole' ? 'Pothole! You ate it.' : why === 'car' ? 'Hit by a car!' : why === 'ped' ? 'You hit somebody!' : why === 'land' ? 'Bad landing!' : 'Wiped out!', 'bad');
    T() && T().bail(); G.runnr && G.runnr.onCrash(sev); G.emit && G.emit('crash', { sev, why });
  }
  function tumble(dt) {
    const r = S.rag, d = S.sled; if (!r) return; r.t += dt; r.vy -= 13 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; r.yaw += r.yv * dt; const g = heightAt(r.x, r.z) + .06; r.a = Math.min(r.a + r.av * dt, PI / 2 + (r.av > 5 ? 2 * PI : 0));
    if (r.y < g) { r.y = g; if (r.vy < -1.6) { r.vy *= -.28; sound('thud', .35); G.fx && G.fx.dust(r.x, g, r.z, 3, undefined, .6); } else r.vy = 0; const k = Math.exp(-4.2 * dt); r.vx *= k; r.vz *= k; r.yv *= k; }
    for (const b of [...G.city.query(r.x, r.z, 1), ...G.extraSolids()]) if (b.h > .5 && r.y < b.h && r.x > b.x0 - .3 && r.x < b.x1 + .3 && r.z > b.z0 - .3 && r.z < b.z1 + .3) { r.vx *= -.25; r.vz *= -.25; r.x += r.vx * dt * 2; r.z += r.vz * dt * 2; }
    d.roll += (1.42 * S.fallDir - d.roll) * Math.min(1, dt * 9); d.yaw += d.yv * dt; d.yv *= Math.exp(-2.6 * dt); if (S.v > 2 && G.fx && Math.random() < .5) G.fx.sparks(S.x, S.y + .08, S.z, -Math.sin(S.h) * S.v * .3, -Math.cos(S.h) * S.v * .3, 2, .5);
  }
  function endDrift(reward) {
    const d = S.drift; if (!d) return; S.drift = null; S.h += 0; const tk = T(); if (tk) tk.close();
    if (reward && d.t > .55 && S.fall <= 0) { const k = d.t > 1.7 ? 2 : d.t > .95 ? 1 : 0; S.v = Math.min(S.v + [1.4, 2.8, 4.4][k], stats().top * 1.4); S.juice = Math.min(1, S.juice + [.05, .11, .2][k]); S.kickT = [.25, .45, .7][k]; sound('boost', k); }
  }

  function update(dt, inp) {
    if (S.inj >= 99.5 && G.combat) G.combat.knockedOut();
    const st = stats(), city = G.city;
    // healing: 8 points per game hour
    S.inj = Math.max(0, S.inj - dt * G.TIME_SCALE / 3600 * 8);
    if(inp.jump){ inp.jump=false; jump(inp); }
    if(flight(dt)) return;
    if (!riding()) return walk(dt, inp);
    if (S.fall > 0) {
      S.fall -= dt; S.v *= Math.pow(.10, dt); S.x += Math.sin(S.h) * S.v * dt; S.z += Math.cos(S.h) * S.v * dt; S.y = S.py = heightAt(S.x, S.z); collide(true); tumble(dt);
      if (S.fall <= 0) { S.v = 0; S.lean = 0; S.rag = null; S.h += S.sled ? S.sled.yaw : 0; S.sled = null; } return finish();
    }
    S.crouch = Math.max(0, S.crouch - dt * 3.4); S.kickT = Math.max(0, (S.kickT || 0) - dt);
    if (S.grind) { grinding(dt); return finish(); }
    if (S.flight && S.flight.ride) { airborne(dt, inp); return finish(); }
    const injK = 1 - S.inj / 260, surf = city.surface(S.x, S.z), wet = G.wet || 0; S.surf = surf;
    let top = st.top * injK, acc = st.accel * injK;
    if (surf === 'grass') { const k = lerp(.5, .92, st.rough); top *= k; acc *= lerp(.6, .95, st.rough); }
    if (S.batt <= 0) { top = 1.7; acc = .8; } else if (S.batt < .12) top *= .72;      // limp mode on a low battery
    const thr = clamp(inp.gas, 0, 1), brk = clamp(inp.brake, 0, 1);
    // boost burns Juice and battery
    const wants = !!inp.boost && S.juice > .01 && S.batt > .02 && S.v > .5; if (wants && !S.boosting) sound('boost', 1); S.boosting = wants; if (S.boosting) { top *= 1.48; acc *= 2.3; S.juice = Math.max(0, S.juice - dt / 3.4); } else S.juice = Math.min(1, S.juice + dt * .006 * (S.v > 4 ? 1 : 0));
    if (S.kickT > 0) top *= 1.25;
    S.steer += (clamp(inp.steer, -1, 1) - S.steer) * Math.min(1, dt * 10); S.braking = brk > .05;
    // power slide: brake and steer at speed
    if (!S.drift && brk > .4 && Math.abs(S.steer) > .42 && S.v > 5.0 && surf !== 'grass' && !(S.man > .1)) { S.drift = { dir: Math.sign(S.steer), t: 0 }; S.th = S.h; sound('skid'); }
    if (S.drift && (brk < .2 || S.v < 3.4 || S.steer * S.drift.dir < -.75)) endDrift(brk < .2);
    const go = thr > 0 || (S.boosting && brk < .1) ? Math.max(thr, S.boosting ? 1 : 0) : 0;
    if (go > 0 && S.v >= -.1) S.v += acc * go * (1 - Math.max(S.v, 0) / top) * dt * (S.v < 0 ? 3 : 1);
    if (brk > 0 && !S.drift) { if (S.v > .3) S.v -= st.brake * brk * (1 - wet * .25) * dt; else if (thr === 0) S.v = Math.max(S.v - 1.6 * dt, -1.1); } // walk it back
    const drag = (surf === 'grass' ? lerp(1.2, .35, st.rough) : .22) + .012 * S.v * S.v * (S.boosting ? .5 : 1);
    if (S.v > 0) S.v = Math.max(0, S.v - drag * dt); else if (S.v < 0) S.v = Math.min(0, S.v + drag * dt * 2); if (S.v > top) S.v -= (S.v - top) * 1.6 * dt;
    let turn;
    if (S.drift) {
      const d = S.drift; d.t += dt; const into = S.steer * d.dir; turn = d.dir * (1.02 + .85 * clamp(into, -.6, 1)) * clamp(S.v / 6.5, .55, 1.15); S.v = Math.max(3.3, S.v - (thr > 0 ? .9 : 2.4) * dt); S.th -= turn * dt; S.slip += (d.dir * (.44 + .20 * into) - S.slip) * Math.min(1, dt * 6); S.h = S.th - S.slip;
      T() && d.t > .3 && T().hold('Drift', 190, dt); if (G.fx) { const bx = S.x - Math.sin(S.h) * .5, bz = S.z - Math.cos(S.h) * .5; if (wet > .5) G.fx.splash(bx, bz, 2, .9); else if (Math.random() < .75) G.fx.smoke(bx, S.y + .05, bz, .8); if (d.t > .95) G.fx.part({ x: bx, y: S.y + .1, z: bz, vx: (Math.random() - .5) * 2, vy: 1 + Math.random() * 1.6, vz: (Math.random() - .5) * 2, life: .3, s: .035, g: 8, add: true, spr: G.fx.ID.dot, c: d.t > 1.7 ? [7, 2.4, .5] : [.8, 2.6, 7] }); }
      G.audio && G.audio.scrape && G.audio.scrape(0);
    } else {
      // steering: tight at walking pace, gentle at speed, limited by grip
      const maxA = lerp(.55, .15, clamp(Math.abs(S.v) / 12, 0, 1)) * st.grip, ang = S.steer * maxA; turn = (S.v / 1.05) * Math.tan(ang); const lim = 8.8 * st.grip * (1 - wet * .22) * (surf === 'grass' ? .7 : 1) / Math.max(Math.abs(S.v), .8); turn = clamp(turn, -lim, lim) * (1 - S.man * 1.1);
      S.h -= turn * dt; if (S.slip) { const k = Math.exp(-dt * 7); const was = S.slip; S.slip *= k; if (Math.abs(S.slip) < .004) S.slip = 0; S.h += 0; S.th = S.h + S.slip; void was; } else S.th = S.h;
    }
    const leanT = clamp(Math.atan(S.v * turn / 9.8) * .92 + (S.drift ? S.drift.dir * .12 : 0), -.66, .66); S.lean += (leanT - S.lean) * Math.min(1, dt * 8); S.look += (S.steer - S.look) * Math.min(1, dt * 6);
    // manual: pull the stick back and ride on the rear wheel
    const pull = (inp.my || 0) < -.62 || inp.manual, wantM = pull && S.v > 2.4 && !S.drift && surf !== 'grass' ? .40 : 0; S.man += (wantM - S.man) * Math.min(1, dt * (wantM ? 6 : 10)); if (S.man < .004) S.man = 0; if (S.man > .2 && T()) T().hold('Manual', 150, dt);
    // battery: about 11 minutes of full throttle on the stock pack
    const use = (.00004 + thr * Math.max(S.v, 1) * .00015 * (surf === 'grass' ? 1.4 : 1) * (S.boosting ? 2.6 : 1)) / st.cap; S.batt = Math.max(0, S.batt - use * dt);
    // move along the travel direction
    const ox = S.x, oz = S.z, mh = S.th == null ? S.h : S.th, nx = S.x + Math.sin(mh) * S.v * dt, nz = S.z + Math.cos(mh) * S.v * dt, g0 = heightAt(ox, oz), g1 = heightAt(nx, nz), ramp = !!city.rampHeight && (city.rampHeight(nx, nz) > 0 || city.rampHeight(ox, oz) > 0);
    if (ramp && g1 - S.py > .30) { // riding into the side of a ramp
      const into = Math.abs(S.v); S.v *= -.25; if (into > 7) crash(into * .7, 'wall'); else { S.shake = .3; sound('thud', .5); } return finish();
    }
    S.x = nx; S.z = nz; S.odo += Math.hypot(S.x - ox, S.z - oz); S.wheel += S.v * dt / .13;
    // the ground dropped away faster than gravity: you are flying
    const free = S.py + S.climb * dt - .5 * GR * dt * dt;
    if (ramp && !S.flight && S.v > 1.5 && g1 < free - .025) { const up = S.climb; S.y = g1; launch(Math.max(0, up), 'ramp'); return finish(); }
    if (ramp || Math.abs(g1 - S.py) < .012) { S.climb = lerp(S.climb, (g1 - S.py) / dt, ramp ? .65 : 1); S.py = g1; S.y = g1; }
    else {
      // curbs bump
      if (!S.flight && S.land <= 0 && Math.abs(g1 - S.y) > .05) {
        if (S.v > 4 && g1 > S.y) { S.bump = .5; S.shake = Math.max(S.shake, .35); sound('thud', .3); if (S.v > 9.5 && S.v > 10.2 + st.big * 3 && Math.random() < .10) { crash(S.v * .6, 'curb'); return finish(); } }
        else if (S.v > 2) S.bump = .25;
      }
      S.y += (g1 - S.y) * Math.min(1, dt * 18); S.py = S.y; S.climb = 0;
    }
    S.bump = Math.max(0, S.bump - dt * 2); S.pitch = Math.sin(S.bump * 20) * S.bump * .12;
    // rain on the road
    if (wet > .45 && S.v > 5 && G.fx && Math.random() < S.v * .05) G.fx.splash(S.x - Math.sin(S.h) * .5, S.z - Math.cos(S.h) * .5, 1, .8); if (surf === 'grass' && S.v > 3 && G.fx && Math.random() < .35) G.fx.dust(S.x - Math.sin(S.h) * .5, S.y + .04, S.z - Math.cos(S.h) * .5, 1, [.38, .33, .22], .6);
    if (S.drift || (S.braking && S.v > 6 && !S.drift && brk > .9)) { S.markD = (S.markD || 0) + S.v * dt; if (S.markD > .28 && G.fx && wet < .6 && surf !== 'grass') { G.fx.mark(S.x - Math.sin(S.h) * .5, S.z - Math.cos(S.h) * .5, mh, .17, .032, S.drift ? .55 : .3, S.y + .016); S.markD = 0; } }
    // potholes under the front wheel
    const fx = S.x + Math.sin(S.h) * .45, fz = S.z + Math.cos(S.h) * .45;
    for (const p of city.potholes) {
      const dx = fx - p.x, dz = fz - p.z;
      if (S.air < .055 && dx * dx + dz * dz < p.r * p.r) {
        if (!S.inHole) {
          S.inHole = true;
          if (S.man > .2) T() && T().add('Pothole dodge', 90); else if (S.v > 6.2 + st.grip * .8 + st.big * 9) crash(S.v * .9, 'pothole');
          else if (S.v > 1.5) { S.bump = .6; S.shake = .5; sound('thud', .4); S.v *= .85; }
        }
        collide(false); return finish();
      }
    }
    S.inHole = false; collide(false); return finish();
  }
  function finish() { S.shake = Math.max(0, S.shake - .03); if (S.land > 0 && !S.flight) S.land = Math.max(0, S.land); if (T()) T().update(1 / 60); }
  /* on foot: the stick walks you where you push it (relative to the camera), RUN sprints */
  function walk(dt, inp) {
    S.shake = Math.max(0, S.shake - .03);
    if (S.fall > 0) { S.fall -= dt; return; }
    const injK = 1 - S.inj / 300, mx = inp.mx || 0, my = inp.my || 0, m = Math.min(1, Math.hypot(mx, my)), yaw = G.camYaw != null ? G.camYaw : S.h;
    let dx = 0, dz = 0;
    if (m > .12) { dx = Math.sin(yaw) * my - Math.cos(yaw) * mx; dz = Math.cos(yaw) * my + Math.sin(yaw) * mx; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    const run = !!inp.run && m > .12;
    const want = m > .12 ? (run ? 5.6 : 1.1 + 1.0 * m) * injK : 0;
    S.v += clamp(want - S.v, -14 * dt, (run ? 7 : 5) * dt);
    if (S.aiming) S.h += G.angDiff(S.h, S.aimH) * Math.min(1, dt * 18);
    else if (m > .12) S.h += G.angDiff(S.h, Math.atan2(dx, dz)) * Math.min(1, dt * 11);
    if (m > .12) { S.mvx = dx; S.mvz = dz; }
    const mvx = S.mvx != null ? S.mvx : Math.sin(S.h), mvz = S.mvz != null ? S.mvz : Math.cos(S.h), ox = S.x, oz = S.z;
    S.x += mvx * S.v * dt; S.z += mvz * S.v * dt;
    if (city0().rampHeight && city0().rampHeight(S.x, S.z) - Math.max(0, S.y - .16) > .55) { S.x = ox; S.z = oz; }
    const was = S.phase; S.phase += Math.abs(S.v) * dt * (G.anim ? G.anim.rate(S.v) : 3.2);
    if (S.v > .5 && !S.flight && Math.floor(was / PI) !== Math.floor(S.phase / PI)) sound('step', S.v);
    S.surf = G.city.surface(S.x, S.z);
    S.y += (heightAt(S.x, S.z) - S.y) * Math.min(1, dt * 12); if (!S.flight) S.py = S.y;
    const r = .3;
    for (const b of G.city.query(S.x, S.z, 1.5)) {
      if (b.h < .45) continue;
      const nx = clamp(S.x, b.x0, b.x1), nz = clamp(S.z, b.z0, b.z1), ddx = S.x - nx, ddz = S.z - nz, d = Math.hypot(ddx, ddz);
      if (d < r) { if (d < 1e-4) { S.x += r; continue; } S.x += ddx / d * (r - d); S.z += ddz / d * (r - d); }
    }
    for (const b of G.extraSolids()) { const nx = clamp(S.x, b.x0, b.x1), nz = clamp(S.z, b.z0, b.z1), ddx = S.x - nx, ddz = S.z - nz, d = Math.hypot(ddx, ddz); if (d < r && d > 1e-4) { S.x += ddx / d * (r - d); S.z += ddz / d * (r - d); } }
    S.odo += Math.abs(S.v) * dt;
  }
  const city0 = () => G.city;
  /* circle vs boxes and parked or driveway cars */
  function collide(falling) { const r = .42, boxes = G.city.query(S.x, S.z, 2); for (const b of boxes) push(b, r, falling); for (const b of G.extraSolids()) push(b, r, falling); }
  function push(b, r, falling) {
    if (b.h < Math.max(.22, S.flight && S.flight.ride ? S.py + .02 : .22)) return;   // sail over anything lower than the wheels
    const nx = clamp(S.x, b.x0, b.x1), nz = clamp(S.z, b.z0, b.z1);
    let dx = S.x - nx, dz = S.z - nz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) return;
    let d = Math.sqrt(d2);
    if (d < 1e-4) { // centre inside the box: push out the short way
      const opts = [[S.x - b.x0, -1, 0], [b.x1 - S.x, 1, 0], [S.z - b.z0, 0, -1], [b.z1 - S.z, 0, 1]].sort((a, c) => a[0] - c[0])[0];
      dx = opts[1]; dz = opts[2]; d = 0; S.x += dx * (opts[0] + r); S.z += dz * (opts[0] + r);
    } else { dx /= d; dz /= d; S.x += dx * (r - d); S.z += dz * (r - d); }
    if (falling) return;
    const mh = S.th == null || !S.drift ? S.h : S.th, vx = Math.sin(mh) * S.v, vz = Math.cos(mh) * S.v, into = -(vx * dx + vz * dz);
    if (into > 5.4) crash(into, b.k);
    else if (into > .6) { // glance off: turn along the wall and keep some speed
      const tx = -dz, tz = dx, s = Math.sign(tx * vx + tz * vz) || 1; if (into < 4 && S.v > 2 && !S.flight) S.h += G.angDiff(S.h, Math.atan2(tx * s, tz * s)) * .35; S.v *= clamp(1 - into / 7, .3, .92); S.shake = Math.max(S.shake, into / 10); sound('thud', into / 8); if (S.drift) endDrift(false);
    }
  }

  function charge(dt, rate) { S.batt = Math.min(1, S.batt + dt * rate); }
  function mph() { return Math.abs(S.v) * MPS_TO_MPH; }

  /* ---------- drawing ---------- */
  const at = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]], dirOf = (m, x, y, z) => { const v = [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z], l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const ride = () => (G.life && G.life.ride()) || { kind: 'commuter' };
  /* someone standing on a scooter, hands on the grips and feet on the deck. base is where the scooter is */
  function riderPose(base, parts, o = {}) {
    const M4 = G.M4, m = parts.m, d = m.deckY, zc = m.zc, c = o.crouch || 0, gx = m.grip[0], col = o.col || parts.col, root = M4.mul(base, M4.T((o.shift || 0), d, zc - .10 - c * .06)), p = { M: root, ik: {} };
    const ga = .42 - c * .25, da = dirOf(col, 0, -Math.sin(ga), Math.cos(ga)), di = dirOf(col, 0, -Math.cos(ga), -Math.sin(ga)); p.ik.gripL = { c: at(col, gx, m.grip[1], m.grip[2]), a: da, i: di }; p.ik.gripR = { c: at(col, -gx, m.grip[1], m.grip[2]), a: da, i: di }; p.ik.up = dirOf(base, 0, 1, 0);
    const down = o.foot || 0, fy = d + .086, sw = m.spec.deck[1] * .16;
    p.ik.footL = at(base, sw + down * .24, lerp(fy, .095 - (o.sink || 0), down), zc + .16 + down * .02); p.ik.footR = at(base, -sw, fy, zc - .17); p.ik.toeL = dirOf(base, .18 + down * .1, -.02, 1); p.ik.toeR = dirOf(base, -.72, 0, .72);
    if (o.tuck) { const k = o.tuck; p.ik.footL = at(base, .10, fy + .16 * k, zc + .13); p.ik.footR = at(base, -.10, fy + .13 * k, zc - .16); }
    p.drop = -.055 - c * .26 - (o.fast || 0) * .06; const slow = Math.max(0, 1 - (o.fast || 0) * 2); p.hipYaw = -.42; p.twist = .42 - .14 * slow + (o.steer || 0) * .8; p.lean = .10 + .06 * slow + (o.fast || 0) * .20 + c * .42; p.bend = c * .12; p.swayX = -(o.lean || 0) * .10; p.side = -(o.lean || 0) * .22; p.headYaw = -(o.look || 0) * .5; p.headPitch = -.05 - (o.fast || 0) * .06; p.headRoll = (o.lean || 0) * .5; p.wristL = p.wristR = -.7;
    if (o.free) { p.ik.gripL = null; p.ik.gripR = null; p.armL = -1.5; p.armR = -1.5; p.armLz = p.armRz = .55; p.elbowL = p.elbowR = -.5; }
    return p;
  }
  function drawParked(out, shadow) {
    if (SC.gone) return; const M4 = G.M4, r = ride(), base = M4.mul(M4.trs(SC.x, SC.y, SC.z, SC.h), M4.Rz(-.13)); G.models.drawScooter(out, shadow, r.kind, base, { steer: .5, mul: r.paint, glow: r.glow, off: !(G.env && G.env.night > .3) });
  }
  function draw(out, shadow) {
    const M4 = G.M4, M = G.models, A = G.anim, t = G.clockMs / 1000;
    if (!riding()) {
      drawParked(out, shadow); const run = Math.abs(S.v) > 2.5; let p = {};
      if (S.fall > 0) A.fallen(clamp((2 - S.fall) * 3, 0, 1), 2, p);
      else if (S.flight) { const k = Math.sin(PI * S.flight.t / S.flight.duration); if (S.flight.vault) Object.assign(p, { lean: .65 * k, roll: -.24 * k, legL: -2.2 * k, legR: -1.8 * k, kneeL: 1.5 * k, kneeR: 1.6 * k, hipL: .46 * k, hipR: .32 * k, armL: -.3 * k, armR: -.35 * k, armLz: .3 * k, armRz: .3 * k, elbowL: -.2, elbowR: -.2 }); else Object.assign(p, { legL: -1.2 * k, kneeL: 1.3 * k, legR: -.35 * k, kneeR: 1.3 * k, armL: .4 * k, armR: -1.1 * k, elbowL: -.8, elbowR: -.9, lean: .12 }); }
      else {
        const cp = G.combat ? G.combat.playerPose(run) : {}; const hold = cp.hold; if (cp.pose) Object.assign(p, cp.pose);
        if (Math.abs(S.v) > .15) A.gait(S.x, S.y, S.z, S.h, S.phase, S.v, 1, p); else if (!cp.busy) A.idle(t, 0, p); if (S.land > 0) p.drop = (p.drop || 0) - S.land * .8;
        if (hold) A.aim(S.x, S.y + S.air, S.z, S.h, hold.long, hold.kick, 1, p); if (cp.weapon) p.weapon = cp.weapon; if (S.land > 0) S.land = Math.max(0, S.land - 1 / 60);
      }
      M.drawPerson(out, S.x, S.y + S.air, S.z, S.h, look, p); return;
    }
    if (S.land > 0) S.land = Math.max(0, S.land - 1 / 60);
    const r = ride(), fast = clamp(S.v / 14, 0, 1.2), o = { steer: -S.steer * lerp(.55, .12, clamp(Math.abs(S.v) / 9, 0, 1)) + (S.drift ? S.slip * .8 : 0), spin: S.wheel, mul: r.paint, glow: r.glow, brake: S.braking, whip: S.whip || 0, bar: S.bar || 0 };
    if (S.fall > 0 && S.rag) {
      const d = S.sled, base = M4.mul(M4.trs(S.x, S.y + .06, S.z, S.h + d.yaw), M4.Rz(d.roll)); M.drawScooter(out, shadow, r.kind, base, { ...o, whip: 0, bar: 0, steer: .5 });
      const g = S.rag, up = G.smooth(.75, 0, S.fall); if (up > 0) { // back on your feet, walking to the scooter
        const sx = lerp(g.x, S.x - Math.cos(S.h) * .5, up), sz = lerp(g.z, S.z + Math.sin(S.h) * .5, up), p = {}; if (up < .5) { p.lean = .9 * (1 - up * 2); p.drop = -.42 * (1 - up * 2); p.legL = -1.3 * (1 - up * 2); p.kneeL = 1.9 * (1 - up * 2); p.legR = -.5 * (1 - up * 2); p.kneeR = 1.5 * (1 - up * 2); p.armL = -.8; p.armR = -.8; p.elbowL = p.elbowR = -.6; } else A.gait(sx, S.y, sz, S.h, up * 14, 2, 1, p); M.drawPerson(out, sx, S.y, sz, S.h, look, p); }
      else { const k = clamp(g.t * 3.5, 0, 1), spin = Math.min(g.a, PI / 2 + (g.av > 5 ? 2 * PI : 0)), p = A.fallen(k, S.fallDir * 2, {}); p.down = 0; const lift = .15 + .55 * Math.max(0, Math.cos(spin)); p.M = M4.mul(M4.trs(g.x, g.y + lift * .25, g.z, g.yaw), M4.mul(M4.T(0, .16, 0), M4.mul(M4.Rx(spin), M4.T(0, -.55 * (1 - Math.min(1, g.t)), 0)))); M.drawPerson(out, g.x, g.y, g.z, g.yaw, look, p); }
      return;
    }
    // stand the whole machine on its contact patch, then tilt it
    const air = S.flight && S.flight.ride, man = S.man, wb = .52, y = S.py; let base = M4.trs(S.x, y, S.z, S.h - (S.spin || 0));
    if (S.flip) base = M4.mul(base, M4.mul(M4.T(0, .85, 0), M4.mul(M4.Rx(S.flip), M4.T(0, -.85, 0))));
    if (man) base = M4.mul(base, M4.mul(M4.T(0, .12, -wb), M4.mul(M4.Rx(-man), M4.T(0, -.12, wb))));
    const slope = air || S.grind ? clamp(-S.vy * .035, -.35, .35) : S.climb && S.v > .5 ? -Math.atan2(S.climb, Math.max(S.v, 1)) : 0; S.tilt = lerp(S.tilt || 0, slope, .25); base = M4.mul(base, M4.mul(M4.Rx(S.tilt - S.pitch), M4.Rz(S.lean + (S.grind ? 0 : 0))));
    S.foot += ((!air && !S.grind && S.v < .35 && S.v > -.2 && !S.boosting ? 1 : 0) - S.foot) * .16; const kick = S.batt <= 0 && S.v > .3 ? .5 + .5 * Math.sin(S.kick += .22) : 0; if (S.foot > .02) base = M4.mul(base, M4.Rz(-.09 * S.foot));
    const parts = M.drawScooter(out, shadow, r.kind, base, o), whip = S.whipV ? Math.sin(PI * clamp(1 - S.whipT / .42, 0, 1)) : 0, bars = S.barV ? 1 : 0, col0 = M4.mul(base, M4.mul(M4.T(...parts.m.axis), M4.mul(M4.Rx(parts.m.spec.rake), M4.Ry(o.steer))));
    const p = riderPose(base, parts, { steer: o.steer, crouch: Math.max(S.crouch * .8, air ? .30 + .25 * Math.max(0, 1 - S.airT * 6) : 0, S.boosting ? .30 : 0, S.grind ? .45 : 0, S.drift ? .25 : 0, man * .3), fast, lean: S.lean, look: S.look, foot: Math.max(S.foot, kick), sink: 0, tuck: whip, free: bars, col: col0 });
    if (kick) { p.ik.footL = at(base, .22, .10 + Math.max(0, Math.cos(S.kick)) * .10, parts.m.zc + .1 - Math.sin(S.kick) * .35); } if (man) { p.lean = -.05; p.swayZ = -.10 * man * 2.5; p.drop -= .06; }
    if (S.emote && G.simT < S.emote) { p.ik.gripL = null; p.armL = -2.7 + Math.sin(t * 8) * .3; p.elbowL = -.4; p.armLz = .3; }
    M.drawPerson(out, S.x, y, S.z, S.h, look, p);
  }
  return { S, SC, ground, vaultPath, update, crash, charge, mph, draw, place, stats, look, hopOff, hopOn, nearScooter, scooterPos, riding, riderPose, spec, STOCK, GR };
})();
