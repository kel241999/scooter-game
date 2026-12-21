/* player: the scooter and its rider. Handling, battery, surfaces, curbs, potholes, crashes and injuries. */
G.player = (function () {
  const S = {
    x: 0, z: 0, y: .16, h: 0, v: 0, steer: 0, lean: 0, pitch: 0, batt: 1, inj: 0, fall: 0, fallDir: 1, fallSpin: 0,
    surf: 'walk', bump: 0, shake: 0, kick: 0, wheel: 0, braking: false, charging: false, msg: null,
    // upgrade levels 0..3 (shop comes in a later milestone)
    up: { battery: 0, motor: 0, tires: 0, brakes: 0 }, air: 0, flight: null, land: 0, crashes: 0, odo: 0, mode: 'ride', phase: 0
  };
  // where the scooter is while you are on foot
  const SC = { x: 0, z: 0, y: .16, h: 0 };
  const look = { skin: G.col('#4a2c1e'), shirt: G.col('#26282c'), pants: G.col('#2a3550'), hair: G.col('#0c0a09'), shoes: G.col('#e8e8e8'), bag: true };
  const stats = () => {
    const u = S.up;
    return {
      top: 10.6 + u.motor * 1.3,                        // m/s (about 24 mph stock)
      accel: 4.4 + u.motor * .6,
      brake: 6.0 + u.brakes * 1.5,
      grip: 1 + u.tires * .15,
      cap: 1 + u.battery * .35                          // battery capacity multiplier
    };
  };
  const MPS_TO_MPH = 2.23694;
  function place(x, z, h) { S.x = x; S.z = z; S.h = h; S.v = 0; S.fall = 0; }
  const riding = () => S.mode === 'ride';
  /* hop off: the scooter stays where it is and you stand beside it */
  function hopOff() {
    if (S.flight || !riding() || S.fall > 0 || Math.abs(S.v) > 1.6) return false;
    Object.assign(SC, { x: S.x, z: S.z, y: S.y, h: S.h });
    S.mode = 'walk'; S.v = 0; S.lean = 0; S.charging = false;
    const rx = -Math.cos(S.h), rz = Math.sin(S.h);   // step off to the right
    S.x += rx * .65; S.z += rz * .65;
    G.audio && G.audio.thud(.15); return true;
  }
  function nearScooter() { return !riding() && Math.hypot(S.x - SC.x, S.z - SC.z) < 1.9; }
  function hopOn() {
    if (S.flight || !nearScooter() || S.fall > 0) return false;
    S.mode = 'ride'; S.x = SC.x; S.z = SC.z; S.y = SC.y; S.h = SC.h; S.v = 0; S.charging = false;
    G.audio && G.audio.thud(.15); return true;
  }
  /* the scooter's spot, wherever it is */
  function scooterPos() { return riding() ? S : SC; }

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
  function ground() { S.flight=null; S.air=0; S.land=0; }
  function jump(inp) {
    if(S.flight || S.fall>0 || S.land>.04 || S.charging || G.combat?.st.outcome) return;
    const moving=Math.hypot(inp.mx||0,inp.my||0)>.12;
    const h=moving?(G.camYaw??S.h)+Math.atan2(-inp.mx,inp.my):S.h;
    const vault=!riding() && vaultPath(h);
    if(vault){ S.h=h; S.v=0; S.aiming=false; }
    S.flight={vault,x:S.x,z:S.z,t:0,duration:vault?.height? .76+vault.height*.12 : riding()?.54:.74};
  }
  function flight(dt){
    S.land=Math.max(0,S.land-dt);
    const a=S.flight;
    if(!a) return false;
    const u=Math.min(1,(a.t+=dt)/a.duration), v=a.vault;
    if(v) {
      const t=u<.5 ? v.contact*G.smooth(0,.5,u) : v.contact+(1-v.contact)*G.smooth(.5,1,u);
      S.x=a.x+v.dx*t; S.z=a.z+v.dz*t;
      S.y=G.city.heightOf(G.city.surface(S.x,S.z));
    }
    S.air=(v?v.height+.02:4.905*(a.duration/2)**2)*4*u*(1-u);
    if(u>=1) {
      ground(); S.land=.16; S.shake=Math.max(S.shake,.12);
      G.audio && G.audio.thud(v?.28:.16);
    }
    return !!v;
  }

  function crash(sev, why) {
    ground();
    if (S.fall > 0) return;
    if (!riding()) { S.fall = 2.0; S.v = 0; S.inj = G.clamp(S.inj + G.clamp(sev * 2.5, 5, 40), 0, 100); S.shake = 1; G.audio && G.audio.thud(1);
      G.hud && G.hud.toast(why === 'car' ? 'You got hit by a car!' : 'You went down!', 'bad'); G.emit && G.emit('crash', { sev, why }); return; }
    S.fall = 2.4; S.fallDir = Math.random() < .5 ? -1 : 1; S.fallSpeed = S.v;
    const hurt = G.clamp(sev * 3.2, 6, 45);
    S.inj = G.clamp(S.inj + hurt, 0, 100); S.crashes++; S.shake = 1;
    G.audio && G.audio.thud(1);
    G.hud && G.hud.toast(why === 'pothole' ? 'Pothole! You ate it.' : why === 'car' ? 'Hit by a car!' : why === 'ped' ? 'You hit somebody!' : 'Wiped out!', 'bad');
    G.runnr && G.runnr.onCrash(sev);
    G.emit && G.emit('crash', { sev, why });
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
      S.fall -= dt;
      S.v *= Math.pow(.06, dt);
      S.x += Math.sin(S.h) * S.v * dt; S.z += Math.cos(S.h) * S.v * dt;
      collide(true);
      if (S.fall <= 0) { S.v = 0; S.lean = 0; }
      return;
    }
    const injK = 1 - S.inj / 260;
    const surf = city.surface(S.x, S.z); S.surf = surf;
    let top = st.top * injK, acc = st.accel * injK;
    if (surf === 'grass') { top *= .5; acc *= .6; }
    if (S.batt <= 0) { top = 1.7; acc = .8; }
    else if (S.batt < .12) { top *= .72; }      // limp mode on a low battery
    const thr = G.clamp(inp.gas, 0, 1), brk = G.clamp(inp.brake, 0, 1);
    S.braking = brk > .05;
    if (thr > 0 && S.v >= -.1) S.v += acc * thr * (1 - Math.max(S.v, 0) / top) * dt * (S.v < 0 ? 3 : 1);
    if (brk > 0) {
      if (S.v > .3) S.v -= st.brake * brk * dt;
      else if (thr === 0) S.v = Math.max(S.v - 1.6 * dt, -1.1); // walk it back
    }
    // rolling resistance and air
    const drag = (surf === 'grass' ? 1.2 : .22) + .012 * S.v * S.v;
    if (S.v > 0) S.v = Math.max(0, S.v - drag * dt); else if (S.v < 0) S.v = Math.min(0, S.v + drag * dt * 2);
    if (S.v > top) S.v -= (S.v - top) * 2 * dt;
    // steering: tight at walking pace, gentle at speed
    S.steer += (G.clamp(inp.steer, -1, 1) - S.steer) * Math.min(1, dt * 9);
    const maxA = G.lerp(.55, .13, G.clamp(Math.abs(S.v) / 11, 0, 1)) * st.grip;
    const ang = S.steer * maxA;
    S.h -= (S.v / 1.05) * Math.tan(ang) * dt;
    const leanT = G.clamp(ang * Math.abs(S.v) * .2, -.5, .5);
    S.lean += (leanT - S.lean) * Math.min(1, dt * 6);
    // battery: about 11 minutes of full throttle on the stock pack
    const use = (.00004 + thr * Math.max(S.v, 1) * .00015 * (surf === 'grass' ? 1.4 : 1)) / st.cap;
    S.batt = Math.max(0, S.batt - use * dt);
    // move
    const ox = S.x, oz = S.z;
    S.x += Math.sin(S.h) * S.v * dt; S.z += Math.cos(S.h) * S.v * dt;
    S.odo += Math.hypot(S.x - ox, S.z - oz);
    S.wheel += S.v * dt / .11;
    // ride height: roads are lower than sidewalks, so curbs bump
    const ty = city.heightOf(city.surface(S.x, S.z));
    if (!S.flight && S.land<=0 && Math.abs(ty - S.y) > .05) {
      if (S.v > 4 && ty > S.y) { S.bump = .5; S.shake = Math.max(S.shake, .35); G.audio && G.audio.thud(.3); if (S.v > 9.5 && Math.random() < .25) { crash(S.v * .6, 'curb'); } }
      else if (S.v > 2) S.bump = .25;
    }
    S.y += (ty - S.y) * Math.min(1, dt * 18);
    S.bump = Math.max(0, S.bump - dt * 2);
    S.pitch = Math.sin(S.bump * 20) * S.bump * .12;
    // potholes under the front wheel
    const fx = S.x + Math.sin(S.h) * .45, fz = S.z + Math.cos(S.h) * .45;
    for (const p of city.potholes) {
      const dx = fx - p.x, dz = fz - p.z;
      if (S.air<.055 && dx * dx + dz * dz < p.r * p.r) {
        if (!S.inHole) {
          S.inHole = true;
          if (S.v > 6.2 + st.grip * .8) crash(S.v * .9, 'pothole');
          else if (S.v > 1.5) { S.bump = .6; S.shake = .5; G.audio && G.audio.thud(.4); S.v *= .85; }
        }
        collide(false); return finish();
      }
    }
    S.inHole = false;
    collide(false);
    return finish();
  }
  function finish() { S.shake = Math.max(0, S.shake - .03); }
  /* on foot: the stick walks you where you push it (relative to the camera), RUN sprints */
  function walk(dt, inp) {
    S.shake = Math.max(0, S.shake - .03);
    if (S.fall > 0) { S.fall -= dt; return; }
    const injK = 1 - S.inj / 300, mx = inp.mx || 0, my = inp.my || 0, m = Math.min(1, Math.hypot(mx, my)), yaw = G.camYaw != null ? G.camYaw : S.h;
    let dx = 0, dz = 0;
    if (m > .12) { dx = Math.sin(yaw) * my - Math.cos(yaw) * mx; dz = Math.cos(yaw) * my + Math.sin(yaw) * mx; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    const run = !!inp.run && m > .12;
    const want = m > .12 ? (run ? 5.6 : 1.1 + 1.0 * m) * injK : 0;
    S.v += G.clamp(want - S.v, -14 * dt, (run ? 7 : 5) * dt);
    if (S.aiming) S.h += G.angDiff(S.h, S.aimH) * Math.min(1, dt * 18);
    else if (m > .12) S.h += G.angDiff(S.h, Math.atan2(dx, dz)) * Math.min(1, dt * 11);
    if (m > .12) { S.mvx = dx; S.mvz = dz; }
    const mvx = S.mvx != null ? S.mvx : Math.sin(S.h), mvz = S.mvz != null ? S.mvz : Math.cos(S.h);
    S.x += mvx * S.v * dt; S.z += mvz * S.v * dt;
    S.phase += Math.abs(S.v) * dt * 3.2;
    S.surf = G.city.surface(S.x, S.z);
    S.y += (G.city.heightOf(S.surf) - S.y) * Math.min(1, dt * 12);
    const r = .3;
    for (const b of G.city.query(S.x, S.z, 1.5)) {
      if (b.h < .45) continue;
      const nx = G.clamp(S.x, b.x0, b.x1), nz = G.clamp(S.z, b.z0, b.z1), ddx = S.x - nx, ddz = S.z - nz, d = Math.hypot(ddx, ddz);
      if (d < r) { if (d < 1e-4) { S.x += r; continue; } S.x += ddx / d * (r - d); S.z += ddz / d * (r - d); }
    }
    for (const b of G.extraSolids()) { const nx = G.clamp(S.x, b.x0, b.x1), nz = G.clamp(S.z, b.z0, b.z1), ddx = S.x - nx, ddz = S.z - nz, d = Math.hypot(ddx, ddz); if (d < r && d > 1e-4) { S.x += ddx / d * (r - d); S.z += ddz / d * (r - d); } }
    S.odo += Math.abs(S.v) * dt;
  }
  /* circle vs boxes and parked or driveway cars */
  function collide(falling) {
    const r = .42, boxes = G.city.query(S.x, S.z, 2);
    for (const b of boxes) push(b, r, falling);
    for (const b of G.extraSolids()) push(b, r, falling);
  }
  function push(b, r, falling) {
    if (b.h < .22) return;
    const nx = G.clamp(S.x, b.x0, b.x1), nz = G.clamp(S.z, b.z0, b.z1);
    let dx = S.x - nx, dz = S.z - nz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) return;
    let d = Math.sqrt(d2);
    if (d < 1e-4) { // centre inside the box: push out the short way
      const opts = [[S.x - b.x0, -1, 0], [b.x1 - S.x, 1, 0], [S.z - b.z0, 0, -1], [b.z1 - S.z, 0, 1]].sort((a, c) => a[0] - c[0])[0];
      dx = opts[1]; dz = opts[2]; d = 0; S.x += dx * (opts[0] + r); S.z += dz * (opts[0] + r);
    } else { dx /= d; dz /= d; S.x += dx * (r - d); S.z += dz * (r - d); }
    if (falling) return;
    const vx = Math.sin(S.h) * S.v, vz = Math.cos(S.h) * S.v, into = -(vx * dx + vz * dz);
    if (into > 4.8) crash(into, b.k);
    else if (into > .6) { S.v *= G.clamp(1 - into / 6, .2, .9); S.shake = Math.max(S.shake, into / 10); G.audio && G.audio.thud(into / 8); }
  }

  function charge(dt, rate) { S.batt = Math.min(1, S.batt + dt * rate); }

  function mph() { return Math.abs(S.v) * MPS_TO_MPH; }

  /* draw the scooter and rider */
  function drawParked(out, shadow) {
    const T = G.M4, M = G.models, base = T.mul(T.trs(SC.x, SC.y, SC.z, SC.h), T.Rz(.14));
    const stemM = T.mul(base, T.mul(T.T(0, .16, .42), T.Rx(-.18))), barM = T.mul(base, T.T(0, 1.12, .6));
    out.push({ mesh: M.scooter.base, m: base }, { mesh: M.scooter.stem, m: stemM }, { mesh: M.scooter.bar, m: barM });
    shadow.push({ mesh: M.scooter.base, m: base }, { mesh: M.scooter.stem, m: stemM });
  }
  function draw(out, shadow) {
    const T = G.M4, M = G.models;
    if (!riding()) {
      drawParked(out, shadow);
      const n0 = out.length, sw = Math.sin(S.phase) * Math.min(Math.abs(S.v) / 3, 1) * .7, run = Math.abs(S.v) > 2.5;
      let pose = S.fall > 0 ? { down: G.clamp((2 - S.fall) * 3, 0, 1), armL: -2.6, armR: -.5 }
        : { legL: sw, legR: -sw, armL: -sw * (run ? 1.1 : .7) - (run ? .3 : 0), armR: sw * (run ? 1.1 : .7) - (run ? .3 : 0), lean: run ? .12 : 0 };
      if (S.fall <= 0 && G.combat) Object.assign(pose, G.combat.playerPose(run));
      if(S.flight) {
        const tuck=Math.sin(Math.PI*S.flight.t/S.flight.duration);
        Object.assign(pose,{legL:-1.12*tuck,kneeL:1.15*tuck,legR:-.3*tuck,kneeR:1.28*tuck});
        if(S.flight.vault) pose={...pose,weapon:null,lean:.65*tuck,roll:.24*tuck,legL:-2.29*tuck,legR:-1.86*tuck,kneeL:1.51*tuck,kneeR:1.64*tuck,hipL:-.46*tuck,hipR:.32*tuck,
          armL:-.25*tuck,armR:-.32*tuck,armLz:-.48*tuck,armRz:.51*tuck,elbowL:0,elbowR:0};
        else if(!S.aiming) Object.assign(pose,{armL:.47*tuck,armR:-1*tuck,elbowR:-.6*tuck});
      }
      G.models.drawPerson(out, S.x, S.y + S.air - .09*S.land/.16 + (run ? Math.abs(Math.cos(S.phase)) * .05 : 0), S.z, S.h, look, pose);
      for (let i = n0; i < out.length; i++) shadow.push({ mesh: out[i].mesh, m: out[i].m });
      return;
    }
    let fallA = 0, slide = 0;
    if (S.fall > 0) { const t = 2.4 - S.fall; fallA = G.clamp(t * 5, 0, 1) * 1.45 * S.fallDir; slide = Math.min(t, 1); }
    const roll = S.fall > 0 ? fallA : S.lean;
    const hop=S.flight?Math.sin(2*Math.PI*S.flight.t/S.flight.duration)*.13:0;
    const base = T.mul(T.trs(S.x, S.y+S.air, S.z, S.h), T.mul(T.Rx(-S.pitch-hop), T.Rz(roll)));
    out.push({ mesh: M.scooter.base, m: base });
    const stemM = T.mul(base, T.mul(T.T(0, .16, .42), T.Rx(-.18)));
    out.push({ mesh: M.scooter.stem, m: stemM });
    const barM = T.mul(base, T.mul(T.T(0, 1.12, .6), T.Ry(-S.steer * .35)));
    out.push({ mesh: M.scooter.bar, m: barM });
    shadow.push({ mesh: M.scooter.base, m: base }, { mesh: M.scooter.stem, m: stemM });
    // rider stands on the deck; thrown off sideways in a crash
    const n0 = out.length;
    if (S.fall > 0) {
      const t = 2.4 - S.fall, off = G.clamp(t * 3, 0, 1);
      const rx = S.x + Math.cos(S.h) * -S.fallDir * 1.1 * off + Math.sin(S.h) * slide * .8, rz = S.z - Math.sin(S.h) * -S.fallDir * 1.1 * off + Math.cos(S.h) * slide * .8;
      G.models.drawPerson(out, rx, S.y, rz, S.h, look, { down: G.clamp(t * 3, 0, 1), armL: -2.6, armR: -.6, legL: .4, legR: -.3 });
    } else {
      const kick = S.batt <= 0 && S.v > .3 ? Math.sin(S.kick += .25) * .5 : 0;
      const p = { lean: .12 + Math.min(S.v, 10) * .012, roll: S.lean * .6, armL: -1.05, armR: -1.05, legL: .05, legR: -.18 + kick };
      const bend=Math.min(1,S.air*2+S.land*4);
      Object.assign(p,{legL:p.legL-.4*bend,legR:p.legR-.4*bend,kneeL:.8*bend,kneeR:.8*bend,lean:p.lean+.17*bend});
      G.models.drawPerson(out, S.x - Math.sin(S.h) * .05, S.y + S.air + .2-.07*bend, S.z - Math.cos(S.h) * .05, S.h, look, p);
    }
    for (let i = n0; i < out.length; i++) shadow.push({ mesh: out[i].mesh, m: out[i].m });
  }
  return { S, SC, ground, vaultPath, update, crash, charge, mph, draw, place, stats, look, hopOff, hopOn, nearScooter, scooterPos, riding };
})();
