// All destinations are locked before impact. No homing during a rush or a jump.
export function bossMoves({ V, blocked, clear, warn, bite, FX, SND, notify, goTo, wrap }) {
  const { min, max, sin, cos, atan2, PI } = Math;
  const green = [1.2, 5, .45], fire = [6, 1.6, .22], ice = [.48, 2.4, 4.5];
  function path(a, target, limit, extra) {
    const dir = target.clone().sub(a.p).setY(0);
    const length = min(limit, dir.length() + extra);
    dir.normalize();
    let travel = 0;
    // Probe the entire corridor, including the landing, against world collision.
    for (let s = .16; s <= length; s += .16) {
      if (blocked(a.p.x + dir.x*s, a.p.z + dir.z*s, a.r)) break;
      travel = s;
    }
    return { dir, travel, wall: travel + .17 < length, start: a.p.clone(), elapsed: 0 };
  }
  function begin(a, rules) {
    a.wind = a.want = 0;
    const t = a.tgt.p;
    if (a.role === 'oracle') {
      a.chorus = !a.chorus;
      a.move = { type: 'requiem', remaining: a.enraged ? 4 : 3, next: 0 };
      a.orbit = -(a.orbit || 1);
      a.cast = 2.6;
      notify('Choir · Keep moving between notes', 1.7);
      return;
    }
    const rush = a.role === 'warden';
    const m = a.move = path(a, t, rush ? 13 : 7, rush ? 2.4 : 0);
    m.type = rush ? 'charge' : 'leap';
    m.prep = max(.64, (rush ? .94 : .73) * rules.wind);
    m.duration = rush ? m.travel / (a.enraged ? 16 : 13) : .68;
    m.end = m.start.clone().addScaledVector(m.dir, m.travel);
    a.yaw = atan2(-m.dir.x,-m.dir.z);
    if (rush) {
      SND.play('roar', .65);
      notify('Warden · Sidestep the green lane', 1.3);
    } else {
      a.slamT = m.prep + m.duration;
      warn(m.end, 3.15, a.slamT, false);
      notify('Goliath · Evade the landing, then jump', 1.7);
    }
  }
  function advance(a, dt, rules) {
    const m = a.move, target = a.tgt;
    a.want = 0;
    if (m.type === 'requiem') {
      a.cast = max(0,a.cast-dt);
      m.next -= dt;
      if (m.next <= 0 && m.remaining) {
        // Each successive note samples a fresh location and leaves a safe exit.
        const at = target.p.clone();
        warn(at, a.enraged ? 2.05 : 1.75, max(.85,1.14*rules.wind), true);
        FX.bolt(a.p.clone().setY(2.3), at.setY(.12), ice, .05);
        m.remaining--;
        m.next = a.enraged ? .48 : .63;
      }
      if (!m.remaining && m.next <= 0) {
        if (a.chorus) {
          notify('Choir · Jump the last note', 1.0);
          warn(a.p, 10, 1.25, true, 'wave');
        }
        a.cast = 0; a.move = null; a.stun = .62;
      }
      return;
    }
    m.elapsed += dt;
    if (m.type === 'leap') a.slamT = max(.001,m.prep+m.duration-m.elapsed);
    if (m.elapsed < m.prep) {
      if (m.travel > .05 && m.type === 'charge' && (!m.paint || m.elapsed >= m.paint)) {
        for (const sign of [-1,1]) {
          const p = m.start.clone().setY(.11);
          p.x += sign * m.dir.z * 1.05; p.z -= sign * m.dir.x * 1.05;
          FX.beam(p,p.clone().addScaledVector(m.dir,m.travel),.055,green,.23);
        }
        m.paint = m.elapsed+.12;
      }
      return;
    }
    const u = min(1,(m.elapsed-m.prep)/max(.01,m.duration));
    const x = m.start.x + m.dir.x*m.travel*u, z = m.start.z + m.dir.z*m.travel*u;
    if (!blocked(x,z,a.r)) a.p.set(x,0,z);
    if (m.type === 'charge') {
      a.want = 6;
      if (!m.hit && a.p.distanceTo(target.p)<1.18 && clear(a.p,target.p,.9)) {
        bite(target,42,a.p);
        m.hit = true;
      }
      if (m.elapsed >= (m.dust || 0)) { FX.dirtUp(a.p,.26); m.dust = m.elapsed+.09; }
      if (u<1) return;
      FX.sparks(a.p.clone().setY(.72),V(0,1,0),14,green,5);
      SND.play('thud',.9);
      a.stun = m.wall ? 2.2 : .87;
      if (m.wall) notify('Warden staggered · Attack now',1.45);
      else {
        notify('Warden · Back away from the sweep', 1);
        warn(a.p, 2.8, .78, false);
      }
    } else {
      a.lift = 2.1*sin(u*PI);
      if (u<1) return;
      a.lift = a.slamT = 0; a.slamR = 1;
      // The second hit is a moving annulus with a safe center.
      warn(a.p,a.enraged ? 8 : 6.8,.96,false,'wave');
      FX.sparks(a.p,V(0,1,0),18,fire,6);
      if (a.enraged && !m.followup) {
        begin(a, rules);
        a.move.followup = true;
        return;
      }
      a.stun = 1.22;
    }
    a.move = null;
    a.want = 0;
  }
  return function technique(a,d,dt,rules) {
    if (a.move) { advance(a,dt,rules); return true; }
    a.special = (a.special ?? 2.1*rules.specials)-dt;
    if (a.special<=0 && !(a.wind>0)) {
      begin(a,rules);
      a.special = (a.enraged ? 2.8 : 4.1)*rules.specials;
      return true;
    }
    // The Choir retreats and circles instead of closing for the same melee swipe.
    if (a.role !== 'oracle' || d>12 || !clear(a.p,a.tgt.p,1.2)) return false;
    const t = atan2(a.p.x-a.tgt.p.x,a.p.z-a.tgt.p.z);
    a.yaw += wrap(t-a.yaw)*min(1,dt*6);
    const radial = d<6 ? 2 : d>9 ? -1 : 0;
    const side = a.orbit || 1;
    const x = radial*sin(t)+side*cos(t), z = radial*cos(t)-side*sin(t);
    if (blocked(a.p.x+x*.5,a.p.z+z*.5,a.r)) a.orbit = -side;
    else goTo(a,V(a.p.x+x,0,a.p.z+z),rules.speed*(d<6 ? 3.3 : 1.9),dt,false);
    return true;
  };
}
