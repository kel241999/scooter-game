/* ragdoll: people who go down fall the way a body falls. Eighteen points with weight (hips, chest, head, elbows, knees ...) are held
   together by bones that keep their length and joints that only bend as far as they do, and gravity, the ground, walls and cars do
   the rest. The points start from the pose somebody is in and the speed they have, so no two falls are the same. people.js turns the
   points back into a skeleton (pose). */
G.RAG = (function () {
  const N = 18, PEL = 0, HL = 1, HR = 2, CH = 3, NK = 4, SL = 5, SR = 6, HD = 7, EL = 8, WL = 9, ER = 10, WR = 11, KL = 12, AL = 13, TL = 14, KR = 15, AR = 16, TR = 17;
  const JOINT = [0, 13, 17, 2, 3, 5, 9, -1, 6, 7, 10, 11, 14, 15, 16, 18, 19, 20];   // which joint of the skeleton a point is. The top of the head has none
  const INV = [.09, .16, .16, .09, .20, .20, .20, .22, .55, .9, .55, .9, .28, .55, 1.1, .28, .55, 1.1];   // one over the weight
  const RAD = [.105, .095, .095, .115, .075, .075, .075, .085, .045, .038, .045, .038, .058, .050, .032, .058, .050, .032];
  const hyp = Math.hypot, cl = (v, a, b) => v < a ? a : v > b ? b : v;
  /* the bones and what the joints allow, worked out once for each skeleton: [a, b, shortest, longest] */
  const kits = new Map();
  function kit(sk) {
    let K = kits.get(sk); if (K) return K; const J = sk.J, top = [J[4][0], J[4][1] + .17, J[4][2] + .01], at = i => JOINT[i] < 0 ? top : J[JOINT[i]], D = (a, b) => hyp(at(a)[0] - at(b)[0], at(a)[1] - at(b)[1], at(a)[2] - at(b)[2]), L = [], same = (a, b) => L.push([a, b, D(a, b), D(a, b)]), from = (a, b, lo, hi, d = D(a, b)) => L.push([a, b, d * lo, d * hi]);
    same(PEL, HL); same(PEL, HR); same(HL, HR); same(CH, NK); same(CH, SL); same(CH, SR); same(NK, SL); same(NK, SR); same(SL, SR); from(PEL, CH, .95, 1.02); from(PEL, NK, .82, 1.02);
    from(HL, SL, .72, 1.07); from(HR, SR, .72, 1.07); from(HL, SR, .78, 1.05); from(HR, SL, .78, 1.05);   // the back bends and twists, but only so far
    same(NK, HD); from(HD, CH, .84, 1.03); from(HD, SL, .70, 1.28); from(HD, SR, .70, 1.28);
    for (const [s, e, w] of [[SL, EL, WL], [SR, ER, WR]]) { same(s, e); same(e, w); const l = D(s, e) + D(e, w); L.push([s, w, l * .34, l * .985]); L.push([e, CH, .17, 9]); L.push([w, PEL, .16, 9]); L.push([w, CH, .15, 9]); }
    const leg = []; for (const [h, k, a, t] of [[HL, KL, AL, TL], [HR, KR, AR, TR]]) { same(h, k); same(k, a); same(a, t); const l = D(h, k) + D(k, a); leg.push(L.length); L.push([h, a, l * .40, l * .992]); const q = D(k, t); L.push([k, t, q * .93, q * 1.13]); L.push([k, CH, .34, 9]); { const o = h === HL ? HR : HL, w = D(h, o), t = D(h, k), m = w * w + t * t; L.push([k, o, Math.sqrt(m - 2 * w * t * .42), Math.sqrt(m + 2 * w * t * .74)]); } }   // legs part up to 48 degrees and cross up to 25
    L.push([KL, KR, .11, 9]); L.push([AL, AR, .10, 9]); L.push([KL, AR, .11, 9]); L.push([KR, AL, .11, 9]); const reach = [0, 1].map(i => L[leg[i]][3] / .992);
    kits.set(sk, K = { L, leg, reach }); return K;
  }
  /* pos(i) and vel(i): where point i is and how fast it goes. o: limp, how many seconds the legs still hold */
  function make(sk, s, pos, vel, o = {}) {
    const p = new Float32Array(N * 3), v = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const a = pos(i), b = vel(i); for (let c = 0; c < 3; c++) { p[i * 3 + c] = a[c]; v[i * 3 + c] = b[c]; } }
    return { p, v, o: new Float32Array(N * 3), s, K: kit(sk), t: 0, still: 0, asleep: false, limp: o.limp == null ? .55 : o.limp, bag: o.bag || 0, low: 0, ext: [.78 + Math.random() * .19, .78 + Math.random() * .19], part: [Math.random() * .42, Math.random() * .42], boxes: null, bt: 0 };
  }
  /* a push: dir (x, y, z) in metres a second for the point that is hit, less for everything further away from it */
  const NEAR = { head: [HD, 1, NK, .45, CH, .22, SL, .2, SR, .2, PEL, .06], body: [CH, 1, NK, .85, SL, .9, SR, .9, HD, .55, PEL, .55, HL, .4, HR, .4, EL, .4, ER, .4], legs: [KL, 1, KR, 1, AL, .7, AR, .7, PEL, .22, HL, .4, HR, .4] };
  function push(r, d, zone) { const L = NEAR[zone] || NEAR.body; for (let k = 0; k < L.length; k += 2) { const i = L[k] * 3, w = L[k + 1]; r.v[i] += d[0] * w; r.v[i + 1] += d[1] * w; r.v[i + 2] += d[2] * w; } r.asleep = false; r.still = 0; }
  function throw_(r, d, spin) { const c = [r.p[0], r.p[1], r.p[2]]; for (let i = 0; i < N; i++) { const k = i * 3, x = r.p[k] - c[0], y = r.p[k + 1] - c[1], z = r.p[k + 2] - c[2]; r.v[k] += d[0] + (spin[1] * z - spin[2] * y); r.v[k + 1] += d[1] + (spin[2] * x - spin[0] * z); r.v[k + 2] += d[2] + (spin[0] * y - spin[1] * x); } r.limp = 0; r.asleep = false; r.still = 0; }
  /* one short step. env.ground(x, z) height of the ground, env.walls(x, z) boxes {x0,x1,z0,z1,h}, env.cars [{x,z,h,L,W}] */
  /* move a point without giving it speed: joints that are bent too far go back without kicking */
  const shift = (r, k, x, y, z) => { const p = r.p, o = r.o; p[k] += x; p[k + 1] += y; p[k + 2] += z; o[k] += x * .92; o[k + 1] += y * .92; o[k + 2] += z * .92; };
  const APART = [[KL, KR, .42], [AL, AR, .62]];
  const H = 1 / 120, BACK = [[HL, KL, -.34], [HR, KR, -.34], [SL, EL, -.78], [SR, ER, -.78]], HIPS = [PEL * 3, HL * 3, HR * 3], TOP = [CH * 3, NK * 3, SL * 3, SR * 3];
  function sub(r, env, T, u) {
    const { p, v, o, s, K } = r, damp = r.t < .2 ? .999 : .9965; o.set(p); r.t += H;
    for (let i = 0; i < N; i++) { const k = i * 3; if (T) { const e = i > 11 ? 130 : 46 + 220 * u * u, d = 1.8 * Math.sqrt(e); for (let c = 0; c < 3; c++) v[k + c] += ((T[i][c] - p[k + c]) * e - v[k + c] * d) * H; } else v[k + 1] -= 9.81 * H; v[k] *= damp; v[k + 1] *= damp; v[k + 2] *= damp; p[k] += v[k] * H; p[k + 1] += v[k + 1] * H; p[k + 2] += v[k + 2] * H; }
    // the legs give way: at first they still hold, then they fold
    const g = T ? 1 : cl(r.t / Math.max(.01, r.limp), 0, 1), fold = .985 - .585 * g * g; if (!T && p[1] < env.ground(p[0], p[2]) + .36 * s) r.low += H; const ease = cl(r.low / .55, 0, 1), out = ease * ease * (3 - 2 * ease);   // once they are down the legs slide out
    for (let n = 0; n < 7; n++) {
      for (let q = 0; q < K.L.length; q++) {
        const c = K.L[q], a = c[0] * 3, b = c[1] * 3; let lo = c[2] * s, hi = c[3] * s; if (q === K.leg[0] || q === K.leg[1]) lo = Math.max(lo * (g >= 1 ? 1 : 0), K.reach[q === K.leg[0] ? 0 : 1] * s * Math.max(.40, fold, .40 + (r.ext[q === K.leg[0] ? 0 : 1] - .40) * out));
        const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], l = hyp(x, y, z) || 1e-4, w = l < lo ? lo : l > hi ? hi : l; if (w === l) continue; const ia = INV[c[0]], ib = INV[c[1]], k = (l - w) / l / (ia + ib); p[a] += x * k * ia; p[a + 1] += y * k * ia; p[a + 2] += z * k * ia; p[b] -= x * k * ib; p[b + 1] -= y * k * ib; p[b + 2] -= z * k * ib;
      }
      // knees only bend one way
      let lx = p[HL * 3] - p[HR * 3], ly = p[HL * 3 + 1] - p[HR * 3 + 1], lz = p[HL * 3 + 2] - p[HR * 3 + 2]; const ll = hyp(lx, ly, lz) || 1; lx /= ll; ly /= ll; lz /= ll;
      // ... and hips do not go far back, shoulders neither. fw: where the belly points
      let ux = p[CH * 3] - p[PEL * 3], uy = p[CH * 3 + 1] - p[PEL * 3 + 1], uz = p[CH * 3 + 2] - p[PEL * 3 + 2], wx = ly * uz - lz * uy, wy = lz * ux - lx * uz, wz = lx * uy - ly * ux; const wl = hyp(wx, wy, wz) || 1; wx /= wl; wy /= wl; wz /= wl;
      for (let q = 0; q < 4; q++) { const h = BACK[q][0] * 3, k = BACK[q][1] * 3, x = p[k] - p[h], y = p[k + 1] - p[h + 1], z = p[k + 2] - p[h + 2], l = hyp(x, y, z) || 1, e = (x * wx + y * wy + z * wz) / l, m = BACK[q][2] - e; if (m <= 0) continue; const t = Math.min(.03, m * l * .5); shift(r, k, wx * t * .72, wy * t * .72, wz * t * .72); for (const i of q < 2 ? HIPS : TOP) shift(r, i, -wx * t * .16, -wy * t * .16, -wz * t * .16); }
      const e = n || T ? 0 : (.010 * g + .032 * out) * (1 - cl((r.low - .75) / .45, 0, 1)); if (e > 0) for (let q = 0; q < 2; q++) { // a hip at rest lets the leg lie in line with the back, a little apart
        const h = (q ? HR : HL) * 3, k = (q ? KR : KL) * 3, a = (q ? AR : AL) * 3, t = (q ? TR : TL) * 3, sp = r.part[q] * (q ? -1 : 1), ul = hyp(ux, uy, uz) || 1; let dx = -ux / ul + lx * sp, dy = -uy / ul + ly * sp, dz = -uz / ul + lz * sp; const dl = hyp(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
        const th = hyp(p[k] - p[h], p[k + 1] - p[h + 1], p[k + 2] - p[h + 2]), sh = hyp(p[a] - p[k], p[a + 1] - p[k + 1], p[a + 2] - p[k + 2]); shift(r, k, (p[h] + dx * th - p[k]) * e, 0, (p[h + 2] + dz * th - p[k + 2]) * e); const X = (p[k] + dx * sh - p[a]) * e * .8, Z = (p[k + 2] + dz * sh - p[a + 2]) * e * .8; shift(r, a, X, 0, Z); shift(r, t, X, 0, Z); }
      if (g > .3 && !T) for (const [a, b, m] of APART) { const i = a * 3, j = b * 3, x = p[j] - p[i], z = p[j + 2] - p[i + 2], l = hyp(x, p[j + 1] - p[i + 1], z); if (l > m * s) { const k = (l - m * s) / l * .10; shift(r, i, x * k, 0, z * k); shift(r, j, -x * k, 0, -z * k); } }   // knees and feet stay near each other
      for (const [h, k, a] of [[HL, KL, AL], [HR, KR, AR]]) {
        const hk = h * 3, kk = k * 3, ak = a * 3, tx = p[kk] - p[hk], ty = p[kk + 1] - p[hk + 1], tz = p[kk + 2] - p[hk + 2], tl = hyp(tx, ty, tz) || 1, sx = p[ak] - p[kk], sy = p[ak + 1] - p[kk + 1], sz = p[ak + 2] - p[kk + 2], sl = hyp(sx, sy, sz) || 1;
        const cx = (ty * sz - tz * sy) / (tl * sl), cy = (tz * sx - tx * sz) / (tl * sl), cz = (tx * sy - ty * sx) / (tl * sl), b = cx * lx + cy * ly + cz * lz; if (b > -.02) continue;
        const fx = (ty * lz - tz * ly) / tl, fy = (tz * lx - tx * lz) / tl, fz = (tx * ly - ty * lx) / tl, m = Math.min(.03, -b * .14) * s; shift(r, kk, fx * m, fy * m, fz * m); shift(r, ak, -fx * m * .7, -fy * m * .7, -fz * m * .7); shift(r, hk, -fx * m * .2, -fy * m * .2, -fz * m * .2);
      }
      // the ground. A delivery bag on the back keeps the chest off it
      const hump = r.bag ? r.bag * Math.max(0, wy) : 0; for (let i = 0; i < N; i++) { const k = i * 3, y = env.ground(p[k], p[k + 2]) + (RAD[i] + (hump && (i === CH || i === NK) ? hump : 0)) * s; if (p[k + 1] < y) p[k + 1] += Math.min(y - p[k + 1], .045); }
      if (n % 3 === 0) solid(r, env);
    }
    // speed is what really happened. Whatever touches the ground is held back by it
    const calm = r.touch > 5 && !T ? 1 - cl((r.t - 1.3) / 1.2, 0, 1) * .16 : 1; let fast = 0, down = 0; for (let i = 0; i < N; i++) {
      const k = i * 3; for (let c = 0; c < 3; c++) v[k + c] = (p[k + c] - o[k + c]) / H * calm; const y = env.ground(p[k], p[k + 2]) + RAD[i] * s, on = p[k + 1] < y + .006;
      if (on && !T) { const f = i === TL || i === TR || i === WL || i === WR ? .90 : .84; v[k] *= f; v[k + 2] *= f; if (v[k + 1] > 0) v[k + 1] *= .25; down++; } const q = hyp(v[k], v[k + 1], v[k + 2]); if (q > 14) for (let c = 0; c < 3; c++) v[k + c] *= 14 / q; fast = Math.max(fast, q);
    }
    soft(r); r.touch = down; if (T) return; if (r.low > 1.0 && fast < (r.low > 1.5 ? .6 : .22) && down > 5) { if ((r.still += H) > .22) r.asleep = true; } else r.still = 0; if (r.t > 6) r.asleep = true;
  }
  /* flesh: neighbours pull each other's speed closer, so limbs do not whip or shiver */
  const LINK = [[PEL, CH], [CH, NK], [NK, HD], [SL, EL], [EL, WL], [SR, ER], [ER, WR], [HL, KL], [KL, AL], [AL, TL], [HR, KR], [KR, AR], [AR, TR], [PEL, HL], [PEL, HR], [CH, SL], [CH, SR]];
  function soft(r) { const v = r.v; for (const [a, b] of LINK) { const i = a * 3, j = b * 3, wa = INV[a], wb = INV[b], w = .055 / (wa + wb); for (let c = 0; c < 3; c++) { const d = v[j + c] - v[i + c]; v[i + c] += d * wa * w; v[j + c] -= d * wb * w; } } }
  /* walls, parked cars and everything else that is in the way */
  const TOUCH = [PEL, CH, HD, KL, KR, AL, AR, WL, WR, EL, ER];
  function solid(r, env) {
    const p = r.p, s = r.s; if (!r.boxes || (r.bt -= 1) < 0) { r.boxes = env.walls ? env.walls(p[0], p[2]) : []; r.cars = env.cars ? env.cars(p[0], p[2]) : []; r.bt = 40; } if (!r.boxes.length && !r.cars.length) return;
    for (const i of TOUCH) {
      const k = i * 3, R = RAD[i] * s; for (const b of r.boxes) { if (p[k + 1] > b.h || p[k] < b.x0 - R || p[k] > b.x1 + R || p[k + 2] < b.z0 - R || p[k + 2] > b.z1 + R) continue; const l = p[k] - b.x0 + R, q = b.x1 + R - p[k], u = p[k + 2] - b.z0 + R, w = b.z1 + R - p[k + 2], t = b.h - p[k + 1], m = Math.min(l, q, u, w, t < .35 ? t : 9); if (m > .6) continue; if (m === l) p[k] -= l; else if (m === q) p[k] += q; else if (m === u) p[k + 2] -= u; else if (m === w) p[k + 2] += w; else p[k + 1] += t; }
      for (const c of r.cars) { const S = Math.sin(c.h), C = Math.cos(c.h), dx = p[k] - c.x, dz = p[k + 2] - c.z, f = dx * S + dz * C, x = dx * C - dz * S, a = c.L / 2 + R - Math.abs(f), b = c.W / 2 + R - Math.abs(x), top = Math.abs(f) < c.L * .24 ? 1.42 : .95; if (a <= 0 || b <= 0 || p[k + 1] > top + .2) continue; const y = p[k + 1], up = top + R - y; if (up < a && up < b && up < .5) p[k + 1] += up; else if (b < a) { const m = Math.sign(x) * b; p[k] += C * m; p[k + 2] -= S * m; } else { const m = Math.sign(f) * a; p[k] += S * m; p[k + 2] += C * m; } }
    }
  }
  function step(r, dt, env) { if (r.asleep) return r; r.acc = Math.min(.1, (r.acc || 0) + dt); while (r.acc >= H) { r.acc -= H; sub(r, env); if (r.asleep) break; } return r; }
  /* getting up again: every point is drawn to where it is in the pose they are getting into (T), feet first. u: 0..1 */
  function pull(r, T, u, dt, env) { r.asleep = false; r.still = 0; r.acc = Math.min(.1, (r.acc || 0) + dt); while (r.acc >= H) { r.acc -= H; sub(r, env, T, u); } r.t = 0; }
  const pt = (r, i) => [r.p[i * 3], r.p[i * 3 + 1], r.p[i * 3 + 2]];
  return { N, JOINT, make, push, throw: throw_, step, pull, kit, pt, PEL, HL, HR, CH, NK, SL, SR, HD, EL, WL, ER, WR, KL, AL, TL, KR, AR, TR };
})();
