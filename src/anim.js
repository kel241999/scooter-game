/* anim: how people move. Every function fills in a pose for body.js. Feet are planted on the ground and the
   legs are solved to reach them, so nobody slides. */
G.anim = (function () {
  const PI = Math.PI, clamp = G.clamp, lerp = G.lerp, smooth = G.smooth, sin = Math.sin, cos = Math.cos;
  /* one foot over a full stride, u from 0 to 1: returns [forward, height, toe pitch] */
  function foot(u, k, amp) {
    u -= Math.floor(u); const st = lerp(.61, .33, k), a = lerp(.33, .52, k) * amp;
    if (u < st) { const t = u / st, heel = smooth(.52, 1, t); return [a * (1 - 2 * t), .092 + heel * heel * lerp(.075, .10, k) * amp, (heel * .95 - (1 - smooth(0, .2, t)) * .34) * amp]; }
    const t = (u - st) / (1 - st), h0 = lerp(.075, .10, k); return [-a * cos(PI * t), .092 + (sin(PI * Math.pow(t, .82)) * lerp(.10, .36, k) + h0 * (1 - t) * (1 - t)) * amp, lerp(.95, -.34, smooth(0, .75, t)) * amp];
  }
  const runK = v => smooth(2.1, 3.9, Math.abs(v)), amps = v => clamp(Math.abs(v) / .75, 0, 1);
  /* how fast the stride turns over, in radians per metre walked */
  const rate = v => { const k = runK(v), a = lerp(.33, .52, k) * Math.max(.35, amps(v)), st = lerp(.61, .33, k); return 2 * PI / (2 * a / st); };
  /* walking and running on the spot at (x, y, z) facing h; ph is the stride so far */
  function gait(x, y, z, h, ph, v, s = 1, p = {}) {
    const k = runK(v), am = amps(v), u = ph / (2 * PI), L = foot(u, k, am), R = foot(u + .5, k, am), a = lerp(.33, .52, k), c = cos(h), q = sin(h), back = v < 0 ? -1 : 1;
    const w = lerp(.085, .055, k), at = (lx, f) => [x + (c * lx + q * f[0] * back) * s, y + f[1] * s, z + (-q * lx + c * f[0] * back) * s], toe = f => { const n = cos(f[2]); return [q * n, -sin(f[2]), c * n]; };
    p.ik = Object.assign(p.ik || {}, { footL: at(w, L), footR: at(-w, R), toeL: toe(L), toeR: toe(R) });
    const fl = am ? L[0] / a : 0, fr = am ? R[0] / a : 0, bob = cos(4 * PI * u + lerp(.4, 2.2, k));
    p.drop = (p.drop || 0) - lerp(.030, .085, k) * am + bob * lerp(.013, .042, k) * am; p.lean = (p.lean || 0) + lerp(.035, .20, k) * am; p.swayX = sin(2 * PI * u + .5) * .016 * am * (1 - k);
    p.hipYaw = -(fl - fr) * lerp(.06, .13, k); p.twist = (p.twist || 0) + (fl - fr) * lerp(.05, .13, k); p.hipRoll = sin(2 * PI * u) * .035 * am;
    const A = lerp(.40, .80, k); if (p.armL == null) { p.armL = -A * fr - .06 * k; p.elbowL = lerp(-.24 - .18 * Math.max(0, fr), -1.55 - .25 * fr, k); p.armLz = lerp(.02, .06, k); } if (p.armR == null) { p.armR = -A * fl - .06 * k; p.elbowR = lerp(-.24 - .18 * Math.max(0, fl), -1.55 - .25 * fl, k); p.armRz = lerp(.02, .06, k); }
    return p;
  }
  /* standing still: breathing, shifting weight, looking around. t is time, s0 makes everyone different */
  function idle(t, s0 = 0, p = {}) { const b = sin(t * 1.5 + s0), w = sin(t * .37 + s0 * 2); p.breath = b * .012; p.swayX = w * .022; p.hipRoll = -w * .05; p.side = w * .03; if (p.headYaw == null) p.headYaw = sin(t * .43 + s0 * 3) * .35 * smooth(-.2, .8, sin(t * .21 + s0)); if (p.armL == null) { p.armL = .03 + b * .015; p.elbowL = -.22; } if (p.armR == null) { p.armR = .03 - b * .015; p.elbowR = -.22; } p.hipL = .035; p.hipR = .035; p.kneeL = .05 + Math.max(0, w) * .10; p.legL = -Math.max(0, w) * .06; p.kneeR = .05 + Math.max(0, -w) * .10; p.legR = -Math.max(0, -w) * .06; return p; }
  const A = {
    phone: (t, p = {}) => { idle(t, 1, p); p.armR = -.62; p.elbowR = -1.75; p.armRz = -.18; p.headPitch = .42; p.headYaw = 0; p.phone = true; return p; },
    call: (t, p = {}) => { idle(t, 2, p); p.armR = -.75; p.elbowR = -2.35; p.armRz = .25; p.phone = true; return p; },
    talk: (t, s0, p = {}) => { idle(t, s0, p); const k = sin(t * 2.3 + s0) * .5 + .5, m = sin(t * 3.7 + s0 * 2); p.armR = -.35 - k * .45; p.elbowR = -1.15 - m * .3; p.armRz = .05 + m * .1; p.armL = -.15 - (1 - k) * .3; p.elbowL = -.9 + m * .2; p.headYaw = m * .1; p.headPitch = sin(t * 4 + s0) * .05; return p; },
    crossed: (t, s0, p = {}) => { idle(t, s0, p); p.chL = [-.115, 1.215, .172]; p.chR = [.120, 1.175, .148]; p.elF = .25; p.wristL = -.15; p.wristR = .25; return p; },
    pockets: (t, s0, p = {}) => { idle(t, s0, p); p.armL = .10; p.elbowL = -.55; p.armLz = .10; p.armR = .10; p.elbowR = -.55; p.armRz = .10; return p; },
    sit: (t, s0, p = {}) => { const b = sin(t * 1.4 + s0); p.drop = -.42; p.legL = -1.45; p.legR = -1.42; p.kneeL = 1.42; p.kneeR = 1.45; p.hipL = .10; p.hipR = .12; p.lean = .10 + b * .01; p.armL = -.55; p.elbowL = -.75; p.armR = -.55; p.elbowR = -.75; p.headYaw = sin(t * .4 + s0) * .5; p.swayZ = -.04; return p; },
    cheer: (t, s0, p = {}) => { const j = Math.abs(sin(t * 6 + s0)); p.drop = -.06 + j * .05; p.kneeL = p.kneeR = .25 * (1 - j); p.legL = p.legR = -.12 * (1 - j); p.armL = -2.75 + sin(t * 9 + s0) * .25; p.armR = -2.75 - sin(t * 9 + s0) * .25; p.elbowL = p.elbowR = -.35; p.armLz = p.armRz = .30; p.headPitch = -.15; return p; },
    film: (t, s0, p = {}) => { idle(t, s0, p); p.armR = -1.32; p.elbowR = -.62; p.armRz = -.10; p.armL = -1.18; p.elbowL = -.85; p.armLz = -.32; p.phone = true; p.headYaw = 0; return p; },
    handsUp: (t, p = {}) => { idle(t, 0, p); p.armL = -2.7; p.armR = -2.7; p.elbowL = p.elbowR = -.55; p.armLz = p.armRz = .22; return p; },
    cower: (t, p = {}) => { p.drop = -.40; p.legL = -1.35; p.kneeL = 1.95; p.legR = -.75; p.kneeR = 1.85; p.lean = .75; p.armL = p.armR = -2.3; p.elbowL = p.elbowR = -2.0; p.armLz = p.armRz = -.05; p.headPitch = .3; p.swayZ = -.1; p.side = sin(t * 22) * .015; return p; },
    dance: (t, s0, p = {}) => { const st = Math.floor(s0 * 7) % 3, b = t * 7.4, s = sin(b), c = cos(b), h = sin(b * .5); p.drop = -.07 - Math.abs(s) * .05; p.kneeL = .35 + s * .2; p.kneeR = .35 - s * .2; p.legL = -.2 - s * .12; p.legR = -.2 + s * .12; p.hipL = p.hipR = .10; p.swayX = h * .07; p.hipYaw = h * .3; p.twist = -h * .35; p.side = h * .10; p.headPitch = Math.abs(s) * .12;
      if (st === 0) { p.armL = -1.1 + s * .4; p.armR = -1.1 - s * .4; p.elbowL = p.elbowR = -1.5; } else if (st === 1) { p.armL = -2.5 + c * .3; p.armR = -.7; p.elbowL = -.7; p.elbowR = -1.6 + s * .3; } else { p.armL = -.4 + s * .5; p.armR = -.4 - s * .5; p.elbowL = p.elbowR = -.9; p.armLz = p.armRz = .4 + Math.abs(c) * .3; } return p; },
    lean: (t, s0, p = {}) => { idle(t, s0, p); p.lean = -.14; p.legL = -.16; p.kneeL = .10; p.legR = -.85; p.kneeR = 1.45; p.armL = .1; p.elbowL = -.5; p.headPitch = .08; p.hipRoll = 0; p.swayX = 0; return p; },
    smoke: (t, s0, p = {}) => { idle(t, s0, p); const k = smooth(.3, .8, sin(t * .7 + s0)); p.armR = lerp(-.2, -.8, k); p.elbowR = lerp(-.6, -2.25, k); return p; }
  };
  /* holding a weapon up: one or two hands, with kick from the last shot */
  function aim(x, y, z, h, long, kick, s = 1, p = {}) {
    const c = cos(h), q = sin(h), at = (lx, ly, lz) => [x + (c * lx + q * lz) * s, y + ly * s, z + (-q * lx + c * lz) * s], b = kick * .07; p.ik = p.ik || {};
    if (long) { p.ik.handR = at(-.13, 1.30 + (p.drop || 0) + kick * .02, .26 - b); p.ik.handL = at(-.07, 1.34 + (p.drop || 0) + kick * .02, .52 - b); p.fistL = true; p.twist = -.30; p.headYaw = .22; p.headRoll = -.10; }
    else { p.ik.handR = at(-.10, 1.43 + (p.drop || 0) + kick * .05, .53 - b); p.ik.handL = at(-.045, 1.39 + (p.drop || 0) + kick * .04, .47 - b); p.fistL = true; p.twist = -.08; }
    p.lean = (p.lean || 0) + .07 - kick * .06; return p;
  }
  /* feet apart, knees bent, ready to move. free = 'R' or 'L' leaves that leg to the pose (for kicks) */
  function stance(x, y, z, h, s = 1, p = {}, free = null, wide = 1) {
    const c = cos(h), q = sin(h), at = (lx, lz) => [x + (c * lx + q * lz) * s, y + .092 * s, z + (-q * lx + c * lz) * s]; p.ik = p.ik || {}; p.drop = (p.drop || 0) - .07 * wide; p.hipYaw = (p.hipYaw || 0) - .25;
    if (free !== 'L') { p.ik.footL = at(.12 * wide, .20 * wide); p.ik.toeL = [q, 0, c]; } if (free !== 'R') { p.ik.footR = at(-.13 * wide, -.19 * wide); p.ik.toeR = [q * .8 - c * .6, 0, c * .8 + q * .6]; } return p;
  }
  /* a person knocked down: tumbles, then lies still. k goes from 0 to 1 */
  function fallen(k, s0 = 0, p = {}) { const e = smooth(0, 1, k); p.down = e; p.armL = lerp(-1.8, -2.5 + sin(s0) * .4, e); p.armR = lerp(-1.4, -.5 + cos(s0) * .4, e); p.elbowL = -.5; p.elbowR = -.8; p.armLz = .5; p.armRz = .6; p.legL = lerp(-.9, -.1, e); p.kneeL = lerp(1.2, .35, e); p.legR = lerp(-.4, -.35, e); p.kneeR = lerp(.9, .75, e); p.headYaw = sin(s0 * 5) * .6; return p; }
  return Object.assign({ gait, idle, aim, stance, fallen, rate, runK }, A);
})();
