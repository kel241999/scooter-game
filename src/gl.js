/* gl: the renderer (WebGL2, no libraries).
   Every frame: shadow maps (three rings around the player, plus the two nearest street lamps at night), surfaces into
   a G-buffer, ambient occlusion, one lighting pass for sun, sky, lamps, reflections and haze, then glass and effects,
   temporal anti-aliasing that also scales the picture up, bloom, eye adaptation and the final colour grade.
   The picture is drawn smaller than the screen and rebuilt sharp from several frames; how much smaller adapts to the
   phone's speed (see adapt()). */
/* What the phone keeps up with, and how the game stays there. Frame times are averaged about once a second, without the odd hiccup. Too slow: first a
   little less is drawn far away and behind the scenes (thin, 0..3), then the picture inside is drawn smaller (k); the finished picture keeps its
   size, so nothing jumps. A screen shows a picture every beat, every other beat and so on, so a phone that needs just over one beat looks half as
   fast as it is: then both go down at once, to see what it can do. That big step is for the first seconds only, while it is still looking. After
   that it moves in small steps, and it remembers: a level that turned out too much is not tried again for a minute, then for four, then for ten, and
   the level that worked is kept for the next time the game starts (see from()). Whatever gains nothing is taken back. If nothing helps, either a
   battery saver holds the phone at 30 frames a second (then everything comes back and stays), or this is more than the phone can do (the answer is
   'low': turn the graphics setting down). */
G.pacer = function () {
  const MIN = .62, FAST = 19.5, THIN = 3; let ft = [], sum = 0, skip = 30, lim = FAST, trial = null, dead = {}, won = false, good = 0, wait = 9, since = 99, look = 25, calm = 0, high = null, fails = 0;
  const o = { k: 1, thin: 0, steady: false,
    reset(k = 1, thin = 0) { o.k = k; o.thin = thin; o.steady = false; ft = []; sum = 0; skip = 30; lim = FAST; trial = null; dead = {}; won = false; good = 0; wait = k < 1 || thin ? 75 : 9; since = 99; look = k < 1 || thin ? 0 : 25; calm = 0; high = null; fails = 0; },
    step(ms) {
      if (ms > 700) return ''; if (skip > 0) { skip--; return ''; }
      ft.push(ms); sum += ms; if (ft.length < 20 || sum < 800) return '';
      ft.sort((a, b) => a - b); const n = Math.ceil(ft.length * .9); let avg = 0; for (let i = 0; i < n; i++) avg += ft[i] / n; ft = []; sum = 0; since++; if (look > 0) look--;
      const set = (k, thin) => { const size = k !== o.k; o.k = k; o.thin = thin; skip = 6; calm = 0; o.steady = false; return size ? 'size' : 'thin'; }; let back = '';
      if (trial) { const t = trial; trial = null; if (avg < t.ms * .94) won = true; else { dead[t.what] = true; if (t.what === 'both') dead.k = dead.thin = true; if (avg > lim) back = set(t.k, t.thin); } }
      if (avg > lim) {
        good = 0;
        if (high && since < 14) { /* the last step up was too much: straight back, and leave it alone for a good while */ const h = high; high = null; since = 99; wait = [60, 240, 600][Math.min(2, fails++)]; return set(h.k, h.thin); }
        high = null; since = 99;
        const what = avg > 28 && !dead.both && (o.k > MIN || o.thin < THIN) ? 'both' : !dead.thin && o.thin < THIN && (o.thin < 1 || o.k <= .82 || dead.k) ? 'thin' : !dead.k && o.k > MIN ? 'k' : !dead.thin && o.thin < THIN ? 'thin' : '';
        if (what) { trial = { what, k: o.k, thin: o.thin, ms: avg }; const f = look > 0 ? .72 : .84, r = what === 'both' ? set(Math.max(MIN, o.k * f), Math.min(THIN, o.thin + (look > 0 ? 2 : 1))) : what === 'thin' ? set(o.k, o.thin + 1) : set(Math.max(MIN, o.k * .92), o.thin); wait = Math.max(wait, look > 0 ? 9 : 45); return back || r; }
        if (avg > 37 || (won && avg > 24)) { lim = Math.max(lim, avg * 1.15); return 'low'; }
        lim = Math.max(lim, avg * 1.15); return back;
      }
      if (++calm >= 20) o.steady = true;
      if ((o.k < 1 || o.thin) && avg < lim * .9) { if (++good >= wait) { good = 0; since = 0; dead = {}; high = { k: o.k, thin: o.thin }; return o.k < 1 ? set(Math.min(1, o.k * 1.07), o.thin) : set(1, o.thin - 1); } } else good = 0;
      return back;
    } };
  return o;
};
G.R = (function () {
  const SH = G.SH, M4 = G.M4, NONE = null;
  let gl, cv, ok = false, hf = false, q = 2, cfg = null, fno = 0, rst = 2, TX = null, TC = null, needT = true; const pace = G.pacer();
  const PR = {};
  /* every picture a shader reads has a place of its own, the same in all programs, so one that is still there is not put there again.
     Place 0 is for setting things up. Two names in one place are never read by the same program */
  const UNIT = {}, BOUND = []; ' uNz uBones uTA uTB uTC uRo uGrass uMt uCld uSky uSA uG0,uPv uG1,uPd uG2 uD uA uGi uCity uHist uEnv uLS uC uH uVl uB uE uLe uB0,uP uB1,uV uLm,uN'.split(' ').forEach((n, i) => { for (const q of n.split(',')) UNIT[q] = i; });
  /* picture settings: Smooth, Medium, High. fwd: surfaces are lit while they are drawn, into a picture with four samples a pixel (fwd.js). every: how many frames between two drawings of each shadow ring, face: the same for a side of the
     street mirror, tiles: the clouds are drawn in this many by this many pieces, one a frame, det: how far small details of a block show,
     mir: how far the street mirror sees, an: how sharp surfaces stay when you look along them */
  const CFG = [
    { fwd: 1, dpr: 2, scale: 1, sm: 2048, tap: 5, soft: 0, ct: 0, ao: 0, gi: 0, dir: 2, stp: 4, shf: 0, ssr: 0, mb: 0, vol: .6, grass: 72, gr: 15, gn: 60, gq: 4.4, nl: 8, env: 128, far: .75, tex: 512, lamps: 0, cld: 384, every: [1, 3, 16], face: 2, tiles: 8, det: 62, mir: 95, an: 4 },
    { dpr: 1.7, scale: .72, sm: 1536, tap: 8, soft: 1, ct: 7, ao: 1, gi: 1, dir: 2, stp: 5, shf: 7, ssr: 12, mb: 6, vol: 1, grass: 100, gr: 18, gn: 82, gq: 5.6, nl: 12, env: 128, far: .85, tex: 512, lamps: 1, cld: 384, every: [1, 2, 9], face: 1, tiles: 6, det: 80, mir: 130, an: 4 },
    { dpr: 2, scale: .77, sm: 2048, tap: 12, soft: 1, ct: 10, ao: 1, gi: 1, dir: 3, stp: 6, shf: 12, ssr: 18, mb: 10, vol: 1, grass: 144, gr: 26, gn: 124, gq: 7.6, nl: 16, env: 256, far: 1, tex: 512, lamps: 1, cld: 512, every: [1, 2, 9], face: 1, tiles: 4, det: 110, mir: 170, an: 8 }
  ];
  const HALF = [9, 32, 112], RANGE = 280, UCITY = 1.0;

  /* ---------- small helpers ---------- */
  function shader(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  function raw(vs, fs) {
    const p = gl.createProgram(), a = shader(gl.VERTEX_SHADER, '#version 300 es\n' + vs), b = shader(gl.FRAGMENT_SHADER, '#version 300 es\n' + fs);
    gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); return { p, a, b };
  }
  function finish(o) {
    const { p, a, b } = o; let own = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) < 32 ? 1 : 0;   // a chip with fewer places: every program counts from 1
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const l = gl.getShaderInfoLog(a) || gl.getShaderInfoLog(b) || gl.getProgramInfoLog(p); throw new Error('shader: ' + l); }
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); gl.useProgram(p); const samp = {};
    for (let i = 0; i < n; i++) { const f = gl.getActiveUniform(p, i), nm = f.name.replace('[0]', ''), loc = gl.getUniformLocation(p, f.name); u[nm] = loc;
      if ([gl.SAMPLER_2D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_CUBE, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_2D_ARRAY_SHADOW].includes(f.type)) { const k = own && nm !== 'uT' ? own++ : UNIT[nm]; if (k) { samp[nm] = k; gl.uniform1i(loc, k); } else if (nm !== 'uT') throw new Error('no place for ' + nm); } }
    gl.deleteShader(a); gl.deleteShader(b); o.a = o.b = null; o.u = u; o.samp = samp; cur = null; return o;
  }
  const done = o => o.u ? o : finish(o);
  const program = (vs, fs, defs = '', ql = q) => { const h = defs + `#define NMAT2 ${G.TEX.MATS.length * 2}\n#define PAINT ${G.MAT.paint}.\n#define QL ${ql}\n#define OLDA ${G.MAT.oldasph}\n#define CONC ${G.MAT.concrete}\n#define CLOTH ${G.MAT.cloth}\n#define KNIT ${G.TEX.MATS[G.MAT.knit].L}.\n#define CLOTHL ${G.TEX.MATS[G.MAT.cloth].L}.\n#define UCITY ${UCITY.toFixed(1)}\n` + SH.COM; return raw(h + vs, h + fs); };
  let cur = null;
  const use = P => { if (cur !== P) { if (!P.u) finish(P); gl.useProgram(P.p); cur = P; } return P; };
  /* a program keeps what it was told last, so telling it the same again is skipped: on a phone every one of these calls travels to another process */
  const same = (n, v, k) => { const c = cur.c || (cur.c = {}), o = c[n]; if (!o) { const q = c[n] = new Array(k); for (let i = 0; i < k; i++) q[i] = v[i]; return false; } let y = true; for (let i = 0; i < k; i++) if (o[i] !== v[i]) { o[i] = v[i]; y = false; } return y; };
  const is = (n, v) => { const c = cur.c || (cur.c = {}); if (c[n] === v) return true; c[n] = v; return false; };
  const T2V = [0, 0], u1 = (n, v) => { const l = cur.u[n]; if (l && !is(n, v)) gl.uniform1f(l, v); }, ui = (n, v) => { const l = cur.u[n]; if (l && !is(n, v)) gl.uniform1i(l, v); };
  const u2 = (n, a, b) => { const l = cur.u[n]; if (!l) return; T2V[0] = a; T2V[1] = b; if (!same(n, T2V, 2)) gl.uniform2f(l, a, b); }, u3 = (n, v) => { const l = cur.u[n]; if (l && !same(n, v, 3)) gl.uniform3fv(l, v); }, u4 = (n, v) => { const l = cur.u[n]; if (l && !(v.length > 4 ? v === matTab && is(n, v) : same(n, v, 4))) gl.uniform4fv(l, v); };
  const um = (n, v) => { const l = cur.u[n]; if (l && !same(n, v, 16)) gl.uniformMatrix4fv(l, false, v); };
  const T2 = () => gl.TEXTURE_2D;
  function tex(n, t, kind) { const k = cur.samp[n]; if (k === undefined || BOUND[k] === t) return; BOUND[k] = t; gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(kind || gl.TEXTURE_2D, t); }
  function mkTex(w, h, ifmt, fmt, type, filt, wrap, levels = 1) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, levels, ifmt, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap || gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap || gl.CLAMP_TO_EDGE);
    t.w = w; t.h = h; return t;
  }
  function fbo(cols, depth) {
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); cols.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    if (cols.length) gl.drawBuffers(cols.map((t, i) => gl.COLOR_ATTACHMENT0 + i)); else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
    const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (s !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer ' + s); return f;
  }
  const depthTex = (w, h, cmp) => { const t = mkTex(w, h, gl.DEPTH_COMPONENT24, 0, 0, cmp ? gl.LINEAR : gl.NEAREST); if (cmp) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); } return t; };
  /* the three shadow rings are layers of one picture */
  function shadowTex(n) {
    const t = gl.createTexture(), T = gl.TEXTURE_2D_ARRAY; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(T, t); gl.texStorage3D(T, 1, gl.DEPTH_COMPONENT24, n, n, 3); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(T, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(T, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(T, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(T, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); return t;
  }
  const hdrTex = (w, h, filt) => hf ? mkTex(w, h, gl.RGBA16F, 0, 0, filt || gl.LINEAR) : mkTex(w, h, gl.RGBA8, 0, 0, filt || gl.LINEAR);
  let vao0;
  function full(f, w, h) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.bindVertexArray(vao0); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  /* ---------- geometry ---------- */
  function mesh(src, o = {}) {
    const d = src instanceof G.MB ? src.data() : src, vb = gl.createBuffer(), ib = gl.createBuffer(), st = d.stride || 32;
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, d.buf, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.idx, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
    const b = d.bb || [-1, -1, -1, 1, 1, 1];
    return Object.assign({ vb, ib, st, n: d.idx.length, it: d.idx.BYTES_PER_ELEMENT === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, verts: (d.buf.byteLength || d.buf.length) / st, bb: b, r: Math.hypot(Math.max(Math.abs(b[0]), Math.abs(b[3])), Math.max(Math.abs(b[1]), Math.abs(b[4])), Math.max(Math.abs(b[2]), Math.abs(b[5]))), va: null, vi: null }, o);
  }
  /* a big mesh sorted into square cells, so only the ones in view are drawn. The corners stay as they are and only the order of the triangles
     changes: neighbouring cells are still one drawing call. Triangles that reach across several cells come first, on their own. Every cell starts
     on a whole number of four bytes (an empty triangle fills the gap), which is how phone chips want it */
  function tiled(src, size) {
    const d = src.data(), F = new Float32Array(d.buf), I = d.idx, n = I.length / 3, key = new Int32Array(n), box = new Map();
    for (let t = 0; t < n; t++) {
      const a = I[t * 3] * 8, b = I[t * 3 + 1] * 8, c = I[t * 3 + 2] * 8, x0 = Math.min(F[a], F[b], F[c]), x1 = Math.max(F[a], F[b], F[c]), y0 = Math.min(F[a + 1], F[b + 1], F[c + 1]), y1 = Math.max(F[a + 1], F[b + 1], F[c + 1]), z0 = Math.min(F[a + 2], F[b + 2], F[c + 2]), z1 = Math.max(F[a + 2], F[b + 2], F[c + 2]);
      const cx = Math.floor((x0 + x1) / 2 / size) + 200, cz = Math.floor((z0 + z1) / 2 / size) + 200, k = key[t] = Math.max(x1 - x0, z1 - z0) > size * 1.15 ? -1 : cx * 1000 + (cx & 1 ? 999 - cz : cz); let q = box.get(k);
      if (!q) box.set(k, q = { bb: [x0, y0, z0, x1, y1, z1], n: 0, o: 0 }); else { const g = q.bb; if (x0 < g[0]) g[0] = x0; if (y0 < g[1]) g[1] = y0; if (z0 < g[2]) g[2] = z0; if (x1 > g[3]) g[3] = x1; if (y1 > g[4]) g[4] = y1; if (z1 > g[5]) g[5] = z1; } q.n += 3;
    }
    const L = [...box.keys()].sort((a, b) => a - b).map(k => box.get(k)); let o = 0; for (const q of L) { q.o = o; q.w = q.n; if (I.BYTES_PER_ELEMENT === 2 && q.n / 3 & 1) q.n += 3; o += q.n; } const J = new I.constructor(o), at = new Map([...box].map(([k, q]) => [k, q.o]));
    for (let t = 0; t < n; t++) { const w = at.get(key[t]); J[w] = I[t * 3]; J[w + 1] = I[t * 3 + 1]; J[w + 2] = I[t * 3 + 2]; at.set(key[t], w + 3); } for (const q of L) for (let k = q.w; k < q.n; k++) J[q.o + k] = J[q.o]; d.idx = J; return mesh(d, { cells: L });
  }
  /* mode 0 plain, 1 instanced prop, 2 moving object, 3 skinned person */
  function setup(m, mode) {
    const v = gl.createVertexArray(), S = m.st; gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
    const A = (l, n, t, nm, o) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, nm, S, o); };
    A(0, 3, gl.FLOAT, false, 0); A(1, 2, gl.FLOAT, false, 12); A(2, 3, gl.BYTE, true, 20); A(12, 1, gl.UNSIGNED_BYTE, true, 23); A(3, 4, gl.UNSIGNED_BYTE, true, 24); A(4, 4, gl.UNSIGNED_BYTE, false, 28);
    if (mode === 3) { A(5, 4, gl.UNSIGNED_BYTE, false, 32); A(6, 4, gl.UNSIGNED_BYTE, true, 36); gl.enableVertexAttribArray(7); gl.vertexAttribDivisor(7, 1); }
    if (mode === 1) for (const l of [5, 6]) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); }
    if (mode === 2) for (let l = 5; l < 12; l++) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); return v;
  }
  const bind = m => { if (m.va) gl.bindVertexArray(m.va); else m.va = setup(m, 0); };
  /* what differs from one copy of a mesh to the next goes through a few buffers used in turn. A mesh keeps its place in them from frame to
     frame for as long as it fits (room), so the chip does not have to be told again where to look */
  let sid = 0;
  class Stream {
    constructor() { this.b = [0, 1, 2].map(() => ({ b: gl.createBuffer(), n: 0, id: sid++ })); this.i = 0; this.a = new Float32Array(1 << 14); this.n = 0; this.at = [null, new Map(), new Map(), new Map()]; this.top = this.live = 0; this.cur = null; }
    begin() { if (this.top > 3e4 && this.top > this.live * 4) { for (const q of this.at) if (q) q.clear(); this.top = 0; } this.n = this.live = 0; this.i = (this.i + 1) % 3; }
    grow(n) { if (n > this.a.length) { const g = new Float32Array(Math.max(this.a.length * 2, n)); g.set(this.a); this.a = g; } }
    push(src, len) { this.grow(len); this.a.set(len === src.length ? src : src.subarray(0, len)); this.n = len; }
    /* the place for len numbers of k, which is drawn as mode */
    room(mode, k, len) { let q = this.at[mode].get(k); if (!q || q.n < len) { this.at[mode].set(k, q = { o: this.top, n: len + (len >> 1) + 28 & ~3 }); this.top += q.n; this.grow(this.top); } this.live += len; if (q.o + len > this.n) this.n = q.o + len; return q.o; }
    end() { const s = this.cur = this.b[this.i]; gl.bindBuffer(gl.ARRAY_BUFFER, s.b); if (s.n < this.n) { s.n = Math.max(this.n * 1.5 | 0, 4096); gl.bufferData(gl.ARRAY_BUFFER, s.n * 4, gl.DYNAMIC_DRAW); } if (this.n) gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.a, 0, this.n); }
  }
  let ST = [];
  function drawI(m, mode, at, cnt, s) {
    const k = s.id * 4 + mode, V = m.vi || (m.vi = new Map()); let v = V.get(k); if (v) gl.bindVertexArray(v); else { V.set(k, v = setup(m, mode)); v.o = -1; }
    if (v.o !== at) {
      v.o = at; const off = at * 4; gl.bindBuffer(gl.ARRAY_BUFFER, s.b);
      if (mode === 1) { gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 32, off); gl.vertexAttribPointer(6, 4, gl.FLOAT, false, 32, off + 16); }
      else if (mode === 2) for (let l = 0; l < 7; l++) gl.vertexAttribPointer(5 + l, 4, gl.FLOAT, false, 112, off + l * 16);
      else gl.vertexAttribPointer(7, 1, gl.FLOAT, false, 4, off);
    }
    gl.drawElementsInstanced(gl.TRIANGLES, m.n, m.it, 0, cnt); stat.draws++; stat.tris += m.n / 3 * cnt;
  }
  const drawS = m => { bind(m); gl.drawElements(gl.TRIANGLES, m.n, m.it, 0); stat.draws++; stat.tris += m.n / 3; };
  /* the cells of m that P can see, no farther than max from e. A small gap is drawn along: cheaper than stopping for it */
  function drawC(m, P, e, max) {
    if (!m.cells) { drawS(m); return; } const by = m.it === gl.UNSIGNED_INT ? 4 : 2, m2 = max ? max * max : 0; let o = 0, n = 0, gap = 0; bind(m);
    const go = () => { if (n) { gl.drawElements(gl.TRIANGLES, n, m.it, o * by); stat.draws++; stat.tris += n / 3; n = 0; } gap = 0; };
    for (const c of m.cells) {
      const b = c.bb; let in_ = true; if (m2) { const x = e[0] < b[0] ? b[0] - e[0] : e[0] > b[3] ? e[0] - b[3] : 0, z = e[2] < b[2] ? b[2] - e[2] : e[2] > b[5] ? e[2] - b[5] : 0; in_ = x * x + z * z < m2; }
      if (in_ && boxIn(P, b)) { if (n) n += gap + c.n; else { o = c.o; n = c.n; } gap = 0; } else if (n && (gap += c.n) > 450) go();
    } go();
  }
  const stat = { draws: 0, tris: 0, iw: 0, ih: 0, ow: 0, oh: 0 };

  /* ---------- culling ---------- */
  const PLN = [...Array(12)].map(() => [...Array(6)].map(() => [0, 0, 0, 0])), PLS = []; let pln = 0;
  /* the six sides of what m shows. near false: without the near and the far one. The same few lists are used in turn, so keep one no longer than a frame */
  function planes(m, near = true) {
    const src = PLN[pln = (pln + 1) % 12], out = PLS[pln] || (PLS[pln] = []); let n = 0;
    for (let e = 0; e < 6; e++) { const i = e >> 1, k = e === 1 || e === 3 || e === 4 ? -1 : 1; if (!near && e > 3) continue; const p = src[e]; for (let c = 0; c < 4; c++) p[c] = m[3 + c * 4] + k * m[i + c * 4]; const l = Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]); for (let c = 0; c < 4; c++) p[c] /= l; out[n++] = p; }
    out.length = n; return out;
  }
  function boxIn(P, b) { for (const p of P) if (p[0] * (p[0] > 0 ? b[3] : b[0]) + p[1] * (p[1] > 0 ? b[4] : b[1]) + p[2] * (p[2] > 0 ? b[5] : b[2]) + p[3] < 0) return false; return true; }
  /* 0 outside, 1 partly in, 2 all of it in */
  function boxSide(P, b) { let r = 2; for (const p of P) { const x = p[0] > 0, y = p[1] > 0, z = p[2] > 0; if (p[0] * (x ? b[3] : b[0]) + p[1] * (y ? b[4] : b[1]) + p[2] * (z ? b[5] : b[2]) + p[3] < 0) return 0; if (p[0] * (x ? b[0] : b[3]) + p[1] * (y ? b[1] : b[4]) + p[2] * (z ? b[2] : b[5]) + p[3] < 0) r = 1; } return r; }
  /* could the last picture see a ball here? Things drawn from code ask this before they bother */
  let LPV = null; const LPS = [...Array(6)].map(() => [0, 0, 0, 0]), keepP = P => { for (let i = 0; i < 6; i++) for (let c = 0; c < 4; c++) LPS[i][c] = P[i][c]; return LPS; };
  const inView = (x, y, z, r) => !LPV || sphIn(LPV, x, y, z, r);
  function sphIn(P, x, y, z, r) { for (let i = 0; i < P.length; i++) { const p = P[i]; if (p[0] * x + p[1] * y + p[2] * z + p[3] < -r) return false; } return true; }

  /* ---------- repeated props: trees, windows, poles... sorted into cells and culled every frame ---------- */
  const kinds = {}, cells = new Map(), CS = 36; let KL = null, CL = null;
  /* lods: [[mesh, up to this distance], ...]; sh: farthest shadow ring they fall in (0..2), -1 none */
  function kind(name, lods, o = {}) { const m = lods[0][0]; KL = null; kinds[name] = Object.assign({ name, lods: lods.map(([m, d]) => ({ m, d, a: new Float32Array(256), n: 0 })), cut: false, wind: false, sh: 1, r: m ? m.r : 1, max: lods[lods.length - 1][1] }, o); }
  function setProps(list) {
    cells.clear(); CL = null;
    for (const k in list) { const a = list[k], K = kinds[k]; if (!K) { console.warn('prop', k); continue; }
      for (let i = 0; i < a.length; i += 8) { const cx = Math.floor(a[i] / CS), cz = Math.floor(a[i + 2] / CS), key = cx * 1000 + cz; let c = cells.get(key); if (!c) { c = { bb: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], it: {}, x: (cx + .5) * CS, z: (cz + .5) * CS }; cells.set(key, c); }
        (c.it[k] || (c.it[k] = [])).push(...a.slice(i, i + 8)); const r = K.r * a[i + 7]; for (let j = 0; j < 3; j++) { c.bb[j] = Math.min(c.bb[j], a[i + j] - r); c.bb[j + 3] = Math.max(c.bb[j + 3], a[i + j] + r); } } }
    for (const c of cells.values()) { c.list = Object.keys(c.it).map(k => ({ K: kinds[k], a: new Float32Array(c.it[k]), n: c.it[k].length / 8 })); c.it = null; }
  }
  function cullProps(S, P, eye, ring, maxD) {
    if (!KL) KL = Object.values(kinds); for (const K of KL) for (const l of K.lods) l.n = 0;
    const far = cfg.far * (ring < 0 ? (G.lodK || 1) * (1 - .10 * pace.thin) : 1);
    // nearest first, so what is hidden behind them is not coloured in for nothing
    if (ring < 0 && (!CL || CL.length !== cells.size || fno % 16 === 0)) { CL = [...cells.values()]; for (const c of CL) c.q = sq(c.x - eye[0]) + sq(c.z - eye[2]); CL.sort((a, b) => a.q - b.q); }
    for (const c of CL || cells.values()) {
      const cd = Math.sqrt(sq(c.x - eye[0]) + sq(c.z - eye[2])) - CS * .71; if (cd > maxD) continue; const side = boxSide(P, c.bb); if (!side) continue;
      for (const e of c.list) {
        const K = e.K, mx = Math.min(K.max * far, maxD); if (cd > mx || (ring >= 0 && ring > K.sh)) continue; const a = e.a, L = K.lods;
        for (let i = 0, o = 0; i < e.n; i++, o += 8) {
          const x = a[o], y = a[o + 1], z = a[o + 2], dx = x - eye[0], dz = z - eye[2], d = Math.sqrt(dx * dx + dz * dz); if (d > mx || (side < 2 && !sphIn(P, x, y, z, K.r * a[o + 7]))) continue;
          let j = ring >= (q ? 1 : 0) && L.length > 1 ? 1 : 0; if (ring < 0) while (j < L.length - 1 && d > L[j].d * far) j++; if (ring === 2) j = L.length - 1;
          const l = L[j]; if (l.n + 8 > l.a.length) { const g = new Float32Array(l.a.length * 2); g.set(l.a); l.a = g; }
          for (let q = 0; q < 8; q++) l.a[l.n + q] = a[o + q]; l.n += 8;
        }
      }
    }
    const out = []; for (const K of KL) for (const l of K.lods) if (l.n && l.m) { const o = S.room(1, l, l.n), a = S.a, b = l.a; for (let i = 0; i < l.n; i++) a[o + i] = b[i]; out.push({ m: l.m, off: o, n: l.n / 8, cut: K.cut, wind: K.wind }); }
    return out;
  }
  /* ---------- moving things, grouped by mesh ---------- */
  const used = [];
  function groupRigid(S, items, P, filt) {
    for (const it of items) { if (filt && !filt(it)) continue; const m = it.m, me = it.mesh; if (P && !sphIn(P, m[12], m[13], m[14], me.r * (it.s || 1) + .3)) continue; const l = me.li || (me.li = []); if (!l.length) used.push(me); l.push(it); }
    const out = [];
    for (const me of used) {
      const l = me.li, n = l.length, at = S.room(2, me, n * 28), a = S.a; let o = at; me.li = [];
      for (const it of l) {
        const m = it.m, p = it.pm || m, c = it.mul; a[o] = m[0]; a[o + 1] = m[4]; a[o + 2] = m[8]; a[o + 3] = m[12]; a[o + 4] = m[1]; a[o + 5] = m[5]; a[o + 6] = m[9]; a[o + 7] = m[13]; a[o + 8] = m[2]; a[o + 9] = m[6]; a[o + 10] = m[10]; a[o + 11] = m[14];
        a[o + 12] = c ? c[0] : 1; a[o + 13] = c ? c[1] : 1; a[o + 14] = c ? c[2] : 1; a[o + 15] = it.emi == null ? 1 : it.emi; a[o + 16] = p[0]; a[o + 17] = p[4]; a[o + 18] = p[8]; a[o + 19] = p[12]; a[o + 20] = p[1]; a[o + 21] = p[5]; a[o + 22] = p[9]; a[o + 23] = p[13]; a[o + 24] = p[2]; a[o + 25] = p[6]; a[o + 26] = p[10]; a[o + 27] = p[14]; o += 28;
      }
      out.push({ m: me, off: at, n });
    }
    used.length = 0; return out;
  }
  /* ---------- people: bone matrices live in a texture ---------- */
  const BW = 80, MAXC = 96; let boneT, boneA = new Float32Array(BW * MAXC * 2 * 4);
  function groupSkin(S, chars, P, ring, c, rad) {
    for (let i = 0; i < chars.length; i++) { const h = chars[i]; if (P && !sphIn(P, h.x, h.y + .9, h.z, 1.4)) continue; if (ring >= 0 && Math.hypot(h.x - c[0], h.z - c[2]) > rad) continue; for (const m of (ring < 0 ? h.parts : h.sparts || h.parts)) { const l = m.li || (m.li = []); if (!l.length) used.push(m); l.push(i); } }
    const out = []; for (const m of used) { const l = m.li, n = l.length, at = S.room(3, m, n), a = S.a; for (let i = 0; i < n; i++) a[at + i] = l[i]; l.length = 0; out.push({ m, off: at, n }); } used.length = 0; return out;
  }

  /* ---------- setup ---------- */
  function init(canvas) {
    cv = canvas; gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.KEEP });
    if (!gl) return false;
    hf = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); gl.getExtension('OES_texture_float_linear');
    vao0 = gl.createVertexArray(); ST = [0, 1, 2, 3, 4].map(() => new Stream());
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ok = false; try { G.save(); } catch (er) { } G.emit('gfxlost'); setTimeout(() => location.reload(), 400); });
    ok = true; return true;
  }
  /* slow start-up work, one step at a time so the page can show progress */
  function* load() {
    cfg = CFG[q];
    yield 'Mixing asphalt and brick'; TX = G.TEX.bake(gl, (v, f) => done(raw(v, f)), window.TEXSIZE || cfg.tex, cfg.an); cur = null;
    yield 'Painting signs'; TC = G.ART.build(gl); cur = null;
    yield 'Building lights'; compile();
    noise(); sheets(); cur = null;
    boneT = mkTex(BW, MAXC * 2, gl.RGBA32F, 0, 0, gl.NEAREST);
    // sky and clouds
    fixed.sky = hdrTex(256, 128); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); fixed.skyF = fbo([fixed.sky]);
    fixed.exp = [0, 1].map(() => { const t = mkTex(1, 1, hf ? gl.R16F : gl.RGBA8, 0, 0, gl.NEAREST); return { t, f: fbo([t]) }; });
    fixed.city = mkTex(2, 2, gl.RGBA8, 0, 0, gl.LINEAR); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 2, 2, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(16).fill(255)); fixed.cm = [0, 0, 1, 1];
    for (const k in PR) done(PR[k]); perQuality();
  }
  const fixed = {};
  function noise() {
    const r = G.rng(1234), n = 256, a = new Uint8Array(n * n * 4), v = new Uint8Array(n * n); for (let i = 0; i < n * n; i++) v[i] = r() * 256;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4; a[o] = v[y * n + x]; a[o + 1] = v[((y + 17) & 255) * n + ((x + 37) & 255)]; a[o + 2] = r() * 256; a[o + 3] = r() * 256; }
    fixed.nz = mkTex(n, n, gl.RGBA8, 0, 0, gl.LINEAR, gl.REPEAT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, a);
  }
  /* the simulated explosions, fire and smoke (tools/fx). Each picture is four grey ones; put back together here as soon as it has loaded */
  function sheets() {
    // what you see through the shop windows. A dim grey until it has loaded
    fixed.ro = mkTex(1, 1, gl.RGBA8, 0, 0, gl.LINEAR); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([70, 64, 56, 255])); { const im = new Image(); im.onload = () => { if (!ok || gl.isContextLost()) return; let s = im, w = im.width, h = im.height; if (G.settings.gfx < 1) { s = document.createElement('canvas'); s.width = w >>= 1; s.height = h >>= 1; s.getContext('2d').drawImage(im, 0, 0, w, h); } const t = mkTex(w, h, gl.RGBA8, 0, 0, gl.LINEAR, null, 6); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, s); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D); gl.deleteTexture(fixed.ro); fixed.ro = t; cur = null; }; im.src = (window.FXSHEET || {}).rooms || ''; }
    fixed.moon = null; { const im = new Image(); im.onload = () => { if (!ok || gl.isContextLost()) return; const t = mkTex(im.width, im.height, gl.RGBA8, 0, 0, gl.LINEAR); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, im); fixed.moon = t; cur = null; }; im.src = (window.FXSHEET || {}).moon; }
    fixed.fs = ['boom', 'fire'].map(n => { const o = { t: null }, im = new Image(); im.onload = () => {
      if (!ok || gl.isContextLost()) return; const W = im.width >> 1, H = im.height >> 1, a = mkTex(im.width, im.height, gl.RGBA8, 0, 0, gl.NEAREST);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
      const t = mkTex(W, H, gl.RGBA8, 0, 0, gl.LINEAR, null, 6), f = fbo([t]); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true); cur = null; use(PR.unp); tex('uC', a); full(f, W, H);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D); gl.deleteTexture(a); gl.deleteFramebuffer(f); gl.bindFramebuffer(gl.FRAMEBUFFER, null); cur = null; o.t = t; }; im.src = (window.FXSHEET || {})[n]; return o; });
  }
  /* the ones that differ between the levels. QL 0 leaves out what a small picture does not show */
  function graded(n, from) {
    const c = CFG[n], lite = n ? '' : '#define LITE\n', V = lite + (hf && !c.fwd ? '#define VEL\n' : ''), S = SH, W = G.FW, fw = c.fwd, o = {}, tier = from == null || !n !== !from, gi = hf ? c.gi : 0, D = `#define NTAP ${c.tap}\n#define NLIGHT ${c.nl}\n#define NSSR ${c.ssr || 1}\n#define NCT ${c.ct}\n#define NGI ${gi}\n#define NSH ${c.shf}\n#define NDIR ${c.dir}\n#define NSTP ${c.stp}\n#define NMB ${c.mb || 1}\n${c.soft ? '#define SOFT\n' : ''}`;
    if (tier) {
      const g = d => program(fw ? W.VS : S.VS, fw ? W.GFS : S.GFS, V + D + d, n), thru = fw ? W.thru : s => s;
      o.gs = g(fw ? '#define STREET\n' : ''); o.gi = g('#define INST\n'); o.gsc = g('#define CUT\n'); o.gic = g('#define INST\n#define CUT\n'); o.giw = g('#define INST\n#define CUT\n#define WIND\n'); o.gr = g('#define RIGID\n#define DYN\n'); o.gk = g('#define SKIN\n#define DYN\n');
      o.dec = program(fw ? W.VS : S.VS, fw ? W.DFS : S.DFS, V + D, n); o.mk = program(fw ? W.MKV : S.MKV, fw ? W.MKF : S.MKF, V + D, n); o.wt = program(S.WTV, fw ? W.WTF : S.WTF, V + D, n); o.gg = program(S.GVS, fw ? W.GRF : S.GRF, V + D, n);
      o.gl = program(fw ? W.VS : S.VS, thru(fw ? S.WFS.replace('#ifdef DYN\nin vec4 vA,vB;\n#endif', '') : S.WFS), '#define RIGID\n#define DYN\n', n); o.fx = program(S.FVS, thru(S.FFS), '', n); o.pt = program(S.PVS, thru(S.PFS), '', n); o.bl = program(S.BVS, thru(S.BFS), '', n); o.mo = program(S.MOV, thru(S.MOF), '', n); o.on = program(S.ONV, thru(S.ONF), '', n);
      o.bd4 = program(S.QVS, fw ? W.BD4 : S.BD4, '', n); o.cpy = program(S.QVS, fw ? W.CPY : S.CPY, '', n); if (fw) { o.skd = program(W.SKV, W.SKD, '', n); o.blb = program(W.MKB, W.BLF, '', n); }
      if (!fw) o.taa = program(S.QVS, S.TAA, lite, n); o.fin = program(S.QVS, fw ? W.FIN : S.FIN, lite + (window.ACES ? '#define ACES\n' : ''), n);
    }
    if (!fw) o.lit = program(S.LVS, S.LFS, D, n); if (c.ao) { o.ao = program(S.QVS, S.AOF, D, n); o.aob = program(S.QVS, S.AOB, D, n); } if (c.mb) o.mbf = program(S.QVS, S.MBF, D, n); return o;
  }
  function compile() {
    const S = SH;
    Object.assign(PR, graded(q));
    const s = d => program(S.SVS, S.SFS, d);
    PR.ss = s(''); PR.si = s('#define INST\n'); PR.ssc = s('#define CUT\n'); PR.sic = s('#define INST\n#define CUT\n'); PR.siw = s('#define INST\n#define CUT\n#define WIND\n'); PR.sr = s('#define RIGID\n'); PR.sk = s('#define SKIN\n');
    PR.sky = program(S.QVS, S.SKYL); PR.cld = program(S.QVS, S.CLD); PR.ev = program(S.EVS, S.EFS); PR.evi = program(S.EVS, S.EFI); PR.esk = program(S.QVS, S.ESK);
    PR.unp = program(S.QVS, S.UNP);
    PR.bdn = program(S.QVS, S.BDN); PR.bup = program(S.QVS, S.BUP); PR.exp = program(S.QVS, S.EXPO);
    PR.vis = program(S.QVS, S.VIS); PR.blr = program(S.QVS, S.BLR); PR.pf = program(S.QVS, S.PFE, `#define NPF ${NPF}\n`); PR.vel = program(S.QVS, S.VEL); PR.tmx = program(S.QVS, S.TMX); PR.nmx = program(S.QVS, S.NMX); PR.dof = program(S.QVS, S.DOF);
    cur = null;
  }
  function perQuality() {
    cfg = CFG[q]; cur = null; TG.iw = TG.ow = 0; { const ex = gl.getExtension('EXT_texture_filter_anisotropic'); if (ex && TX) for (const t of [TX.TA, TX.TB]) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texParameterf(gl.TEXTURE_2D_ARRAY, ex.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(cfg.an, gl.getParameter(ex.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); } }
    if (fixed.sm) { gl.deleteTexture(fixed.sm); fixed.smF.forEach(f => gl.deleteFramebuffer(f)); }
    fixed.sm = shadowTex(cfg.sm); fixed.smF = [0, 1, 2].map(i => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, fixed.sm, 0, i); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return f; }); fixed.smL = [M4.I(), M4.I(), M4.I()]; fixed.smAge = [99, 99, 99];
    if (fixed.ls) { gl.deleteTexture(fixed.ls); gl.deleteFramebuffer(fixed.lsF); } fixed.ls = depthTex(1024, 512, true); fixed.lsF = fbo([], fixed.ls);
    if (fixed.cld) { gl.deleteTexture(fixed.cld); gl.deleteFramebuffer(fixed.cldF); } fixed.cld = hdrTex(cfg.cld, cfg.cld); fixed.cldF = fbo([fixed.cld]); fixed.cldI = -1;
    // reflection cube
    if (fixed.env) { gl.deleteTexture(fixed.env); gl.deleteTexture(fixed.raw); fixed.envF.concat(fixed.pfF.flat()).forEach(f => gl.deleteFramebuffer(f)); }
    const n = cfg.env, cube = lv => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, lv, hf ? gl.RGBA16F : gl.RGBA8, n, n); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t; }, t = fixed.raw = cube(Math.floor(Math.log2(n)) + 1);
    fixed.env = cube(5); fixed.pfF = [0, 1, 2, 3, 4, 5].map(i => [0, 1, 2, 3, 4].map(l => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, fixed.env, l); return f; })); fixed.pfS = lobes(n);
    const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, n, n);
    fixed.envF = [0, 1, 2, 3, 4, 5].map(i => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); return f; }); fixed.envI = -1;
    grassMesh(); needT = true; rst = 3; warm = true; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /* sample directions for blurring the street mirror: around the normal, spread like a surface of that roughness spreads light (GGX),
     and evenly weighted by the cosine for the last step. w: which smaller copy to read, so a few samples cover the whole lobe */
  const NPF = 24;
  function lobes(n) {
    return [0, .25, .5, .85, 2].map((r, l) => { const a = new Float32Array(NPF * 4), al = r * r, px = 4 * Math.PI / (6 * n * n); for (let i = 0; i < NPF; i++) {
      const u = (i + .5) / NPF, ph = 2 * Math.PI * hal(i + 1, 2); let x, y, z, pdf;
      if (l === 4) { const s = Math.sqrt(u); x = s * Math.cos(ph); y = s * Math.sin(ph); z = Math.sqrt(1 - u); pdf = z / Math.PI; }
      else { const c = Math.sqrt((1 - u) / (1 + (al * al - 1) * u)), s = Math.sqrt(1 - c * c), d = c * c * (al * al - 1) + 1; pdf = al * al / (Math.PI * d * d) / 4; x = 2 * c * s * Math.cos(ph); y = 2 * c * s * Math.sin(ph); z = Math.max(2 * c * c - 1, 0); }
      a.set([x, y, z, Math.max(0, .5 * Math.log2(1 / (NPF * Math.max(pdf, 1e-4)) / px) + .7)], i * 4); } return a; });
  }
  /* another level: its programs are prepared while the game goes on with the old ones, and take over once the chip has them ready */
  let next = null, KP = null;
  /* the level this phone settled on last time, kept for each graphics setting, so the next ride starts smooth instead of looking for it again */
  let kept = {}; try { kept = JSON.parse(localStorage.getItem('scoot.pace2') || '{}') || {}; } catch (e) { }
  const from = () => { const a = kept[q]; pace.reset(...(Array.isArray(a) && a[0] >= .5 && a[0] <= 1 && a[1] >= 0 && a[1] <= 3 ? a : [])); needT = true; };
  const remember = () => { const a = kept[q]; if (a && a[0] === pace.k && a[1] === pace.thin) return; kept[q] = [pace.k, pace.thin]; try { localStorage.setItem('scoot.pace2', JSON.stringify(kept)); } catch (e) { } };
  function setQuality(n) {
    n = G.clamp(n | 0, 0, 2); if (next) { for (const k in next.P) gl.deleteProgram(next.P[k].p); next = null; } if (q === n && cfg) return; if (!PR.gs) { q = n; from(); return; }
    next = { n, P: graded(n, q), t: 0 }; KP = KP || gl.getExtension('KHR_parallel_shader_compile'); if (!KP || window.HOLD) takeOver();
  }
  function takeOver() { const { n, P } = next; next = null; for (const k in P) { if (PR[k]) gl.deleteProgram(PR[k].p); PR[k] = done(P[k]); } q = n; from(); perQuality(); }
  function ready() { if (++next.t > 600) return true; if (next.t & 3) return false; for (const k in next.P) if (!gl.getProgramParameter(next.P[k].p, KP.COMPLETION_STATUS_KHR)) return false; return true; }

  /* ---------- pictures the size of the screen ---------- */
  const TG = {}, smears = () => !!(hf && cfg.mb && G.settings && G.settings.smear);   // motion blur, only if it is switched on
  function targets(ow, oh, iw, ih) {
    const del = o => { if (!o) return; if (Array.isArray(o)) return o.forEach(del); if (o.f) { gl.deleteFramebuffer(o.f); gl.deleteTexture(o.t); if (o.b) gl.deleteTexture(o.b); } else if (o instanceof WebGLTexture) gl.deleteTexture(o); else if (o instanceof WebGLFramebuffer) gl.deleteFramebuffer(o); };
    const inp = TG.iw !== iw || TG.ih !== ih, outp = TG.ow !== ow || TG.oh !== oh, N = gl.NEAREST;
    if (inp) { for (const k of ['pic', 'picF', 'dd', 'ddF']) { del(TG[k]); TG[k] = null; } if (TG.ms) { gl.deleteFramebuffer(TG.ms.f); gl.deleteRenderbuffer(TG.ms.c); gl.deleteRenderbuffer(TG.ms.d); TG.ms = null; } }
    if (cfg.fwd) {
      if (inp) for (const k of ['g', 'gF', 'd', 'h', 'hF', 'hdF', 'ao', 'vel', 'tm']) { del(TG[k]); TG[k] = null; }
      if (inp) for (const F of [gl.RGB10_A2, gl.RGBA8]) {
        const n = Math.min(4, (gl.getInternalformatParameter(gl.RENDERBUFFER, F, gl.SAMPLES) || [0])[0] || 0, (gl.getInternalformatParameter(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, gl.SAMPLES) || [0])[0] || 0), rb = f => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, iw, ih); return b; }, f = gl.createFramebuffer(), c = rb(F), d = rb(gl.DEPTH_COMPONENT24);
        gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); TG.ms = { f, c, d, n };
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE || F === gl.RGBA8) { TG.pic = mkTex(iw, ih, F, 0, 0, gl.LINEAR); TG.picF = fbo([TG.pic]); break; } gl.deleteFramebuffer(f); gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d);
      }
      if (outp || inp) { del(TG.hist); TG.hist = null; del(TG.pp); TG.pp = null; del(TG.dn); del(TG.up); TG.dn = []; TG.up = []; let w = ow >> 1, h = oh >> 1; for (let i = 0; i < 4; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); const a = hdrTex(w, h), b = hdrTex(w, h); TG.dn.push({ t: a, f: fbo([a]), w, h }); TG.up.push({ t: b, f: fbo([b]), w, h }); } }
      TG.iw = iw; TG.ih = ih; TG.ow = ow; TG.oh = oh; gl.bindFramebuffer(gl.FRAMEBUFFER, null); return;
    }
    if (inp) {
      for (const k of ['g', 'gF', 'd', 'h', 'hF', 'hdF', 'ao', 'vel', 'tm']) { del(TG[k]); TG[k] = null; }
      TG.g = [mkTex(iw, ih, gl.RGBA8, 0, 0, N), mkTex(iw, ih, gl.RGB10_A2, 0, 0, N), mkTex(iw, ih, gl.RGBA8, 0, 0, N)]; if (hf) TG.g.push(mkTex(iw, ih, gl.RG16F, 0, 0, N));
      TG.d = depthTex(iw, ih, false); TG.gF = fbo(TG.g, TG.d); TG.h = hdrTex(iw, ih, N); TG.hF = fbo([TG.h]); TG.hdF = fbo([TG.h], TG.d);
      TG.aw = Math.max(1, iw >> 1); TG.ah = Math.max(1, ih >> 1); TG.ao = [0, 1].map(() => { const t = hdrTex(TG.aw, TG.ah, N), b = hf && cfg.gi ? hdrTex(TG.aw, TG.ah, N) : null; return { t, b, f: fbo(b ? [t, b] : [t]) }; });
      if (smears()) { TG.ts = Math.max(8, Math.round(iw / 48)); TG.tw = Math.ceil(iw / TG.ts); TG.th = Math.ceil(ih / TG.ts); const v = hdrTex(iw, ih, N); TG.vel = { t: v, f: fbo([v]) }; TG.tm = [0, 1].map(() => { const t = mkTex(TG.tw, TG.th, gl.RG16F, 0, 0, N); return { t, f: fbo([t]) }; }); } TG.iw = iw; TG.ih = ih;
    }
    if (outp) {
      const was = TG.hist, W0 = TG.ow, H0 = TG.oh; del(TG.dn); del(TG.up); del(TG.pp); TG.pp = null; TG.hist = [0, 1].map(() => { const t = hdrTex(ow, oh); return { t, f: fbo([t]) }; }); TG.dn = []; TG.up = [];
      // the picture so far goes over to the new size, so nothing flickers. Not when the phone was turned
      const same = was && rst < 1 && Math.abs(ow / oh - W0 / H0) < .02; if (same) { for (const i of [0, 1]) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was[i].f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, TG.hist[i].f); gl.blitFramebuffer(0, 0, W0, H0, 0, 0, ow, oh, gl.COLOR_BUFFER_BIT, gl.LINEAR); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); } del(was);
      let w = q ? ow : ow >> 1, h = q ? oh : oh >> 1; for (let i = 0; i < (q ? 6 : 4); i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); const a = hdrTex(w, h), b = hdrTex(w, h); TG.dn.push({ t: a, f: fbo([a]), w, h }); TG.up.push({ t: b, f: fbo([b]), w, h }); } TG.ow = ow; TG.oh = oh; if (!same) rst = 2;
    }
  }
  /* called every frame with the time since the last one, in ms. True means the phone needs a lower graphics setting */
  function adapt(ms) { if (!cfg) return false; const r = pace.step(ms); if (r) needT = true; else if (pace.steady) remember(); return r === 'low'; }

  /* ---------- the city seen from above: how open the sky is, and street lighting ---------- */
  function bakeCity(chunks, o, lamp, grass) {
    const W = o.x1 - o.x0, H = o.z1 - o.z0, n = 1536, top = 34, d = depthTex(n, n, false), f = fbo([], d);
    // looking straight down: x to the right, z up the picture
    const L = new Float32Array([2 / W, 0, 0, 0, 0, 0, -2 / top, 0, 0, 2 / H, 0, 0, -(o.x1 + o.x0) / W, -(o.z1 + o.z0) / H, 1, 1]);
    gl.viewport(0, 0, n, n); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
    use(PR.ss); um('uVP', L); for (const c of chunks) if (c.big) drawS(c.big);
    gl.disable(gl.DEPTH_TEST); const m = 768, A = mkTex(m, m, gl.RGBA8, 0, 0, gl.LINEAR), B = mkTex(m, m, gl.RGBA8, 0, 0, gl.LINEAR), fA = fbo([A]), fB = fbo([B]);
    const lt = mkTex(lamp.n, lamp.n, gl.RGBA8, 0, 0, gl.LINEAR); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, lamp.n, lamp.n, gl.RGBA, gl.UNSIGNED_BYTE, lamp.a);
    use(PR.vis); tex('uD', d); tex('uLm', lt); u2('uSz', W, H); u1('uTop', top); full(fA, m, m);
    use(PR.blr); tex('uC', A); u2('uPx', 1 / m, 1 / m); full(fB, m, m);
    gl.deleteTexture(fixed.city); gl.deleteTexture(A); gl.deleteTexture(d); gl.deleteTexture(lt); gl.deleteFramebuffer(f); gl.deleteFramebuffer(fA); gl.deleteFramebuffer(fB);
    fixed.city = B; fixed.cm = [o.x0, o.z0, 1 / W, 1 / H];
    lawns(grass); if (fixed.grass) gl.deleteTexture(fixed.grass); fixed.grass = mkTex(grass.w, grass.h, gl.R8, 0, 0, gl.LINEAR); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, grass.w, grass.h, gl.RED, gl.UNSIGNED_BYTE, grass.a); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); cur = null;
  }
  /* the sheet of water outside the sea wall: a ring from the wall to past the horizon */
  let SEA = null;
  function sea(c) { const i = .3, f = 2600, a = [c.x0 + i, c.z0 + i, c.x1 - i, c.z1 - i], P = [[a[0], a[1]], [a[0] - f, a[1] - f], [a[2], a[1]], [a[2] + f, a[1] - f], [a[2], a[3]], [a[2] + f, a[3] + f], [a[0], a[3]], [a[0] - f, a[3] + f], [a[0], a[1]], [a[0] - f, a[1] - f]]; const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(P.flat()), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null); SEA = { vao, rc: [c.x0, c.z0, c.x1, c.z1], y: c.y }; }
  let GM = null;
  function grassMesh() {
    if (GM) return; const v = [], ix = [], nb = 7;
    for (let b = 0; b < nb; b++) { const o = v.length / 4, a = b * .618 % 1 * 2.6, z = b * .382 % 1 * 2 - 1; for (const [x, t] of [[-1, 0], [1, 0], [-1, .5], [1, .5], [0, 1]]) v.push(x, t, z, a); ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3, o + 2, o + 3, o + 4); }
    // four by four tufts make a square; one copy of it for every square that has grass and is in view
    const N4 = v.length / 4, V = [], X = []; for (let y = 0; y < GT; y++) for (let x = 0; x < GT; x++) { const o = V.length / 6; for (let i = 0; i < N4; i++) V.push(v[i * 4], v[i * 4 + 1], v[i * 4 + 2], v[i * 4 + 3], x, y); for (const k of ix) X.push(k + o); }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16); gl.enableVertexAttribArray(2); gl.vertexAttribDivisor(2, 1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(X), gl.STATIC_DRAW); gl.bindVertexArray(null); GM = { vao, n: X.length, s: new Stream() };
  }
  /* where grass grows, in squares of four by four dots of the grass map, one square wider on every side. Most of what is in view is street */
  const GT = 4; let GL_ = null;
  function lawns(g) { const w = Math.ceil(g.w / 4), h = Math.ceil(g.h / 4), a = new Uint8Array(w * h); for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.a[y * g.w + x] > 40) { const cx = x >> 2, cy = y >> 2; for (let j = Math.max(0, cy - 1); j <= Math.min(h - 1, cy + 1); j++) for (let i = Math.max(0, cx - 1); i <= Math.min(w - 1, cx + 1); i++) a[j * w + i] = 1; } GL_ = { a, w, h, kx: g.w / 4, kz: g.h / 4 }; }
  function drawGrass(P, cam, VP, F, t, lit) {
    const fw = Math.hypot(F[0], F[2]) || 1, S = GM.s, m = fixed.cm, k = 1 - .2 * pace.thin; use(PR.gg); lit(); um('uVP', VP); u3('uCam', cam.eye); u1('uT', t); u4('uGM', fixed.cm); u4('uPl', [cam.focus[0], cam.focus[1], cam.focus[2], 0]); tex('uGrass', fixed.grass); tex('uNz', fixed.nz);
    // twice: sparse blades far out, and a dense short-range lawn round the camera
    for (let nr = 0; nr < 2; nr++) {
      const n = nr ? cfg.gn : cfg.grass, gr = nr ? cfg.gq : cfg.gr, cell = gr * 2 / n * .82, r = gr * k, sz = cell * GT, cx = cam.eye[0] + F[0] / fw * gr * .62, cz = cam.eye[2] + F[2] / fw * gr * .62, i0 = Math.floor((cx - r * .82) / sz), i1 = Math.floor((cx + r * .82) / sz), j0 = Math.floor((cz - r * .82) / sz), j1 = Math.floor((cz + r * .82) / sz); S.begin(); S.grow((i1 - i0 + 1) * (j1 - j0 + 1) * 2); const A = S.a; let o = 0;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = (i + .5) * sz, z = (j + .5) * sz, u = (x - m[0]) * m[2] * GL_.kx | 0, v = (z - m[1]) * m[3] * GL_.kz | 0, dx = x - cam.eye[0], dz = z - cam.eye[2]; if (u < 0 || v < 0 || u >= GL_.w || v >= GL_.h || !GL_.a[v * GL_.w + u] || dx * dx + dz * dz > (r + sz) * (r + sz) || !sphIn(P, x, .25, z, sz * .75 + .3)) continue; A[o++] = i * GT; A[o++] = j * GT; }
      if (!o) continue; S.n = o; S.end(); gl.bindVertexArray(GM.vao); gl.bindBuffer(gl.ARRAY_BUFFER, S.cur.b); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0); u1('uCell', cell); u1('uNr', nr); u1('uR', r); gl.drawElementsInstanced(gl.TRIANGLES, GM.n, gl.UNSIGNED_SHORT, 0, o / 2); stat.draws++; stat.tris += GM.n / 3 * o / 2;
    } gl.bindVertexArray(null);
  }

  /* ---------- light matrices ---------- */
  function sunMatrix(sun, c, half, n) {
    const up = Math.abs(sun[1]) > .985 ? [0, 0, 1] : [0, 1, 0], V0 = M4.look([sun[0], sun[1], sun[2]], [0, 0, 0], up), ax = [V0[0], V0[4], V0[8]], ay = [V0[1], V0[5], V0[9]], tx = half * 2 / n;
    const px = c[0] * ax[0] + c[1] * ax[1] + c[2] * ax[2], py = c[0] * ay[0] + c[1] * ay[1] + c[2] * ay[2], dx = px - Math.round(px / tx) * tx, dy = py - Math.round(py / tx) * tx, k = [0, 1, 2].map(i => c[i] - dx * ax[i] - dy * ay[i]);
    return M4.mul(M4.ortho(-half, half, -half, half, 0, RANGE), M4.look(k.map((v, i) => v + sun[i] * RANGE * .55), k, up));
  }
  function shadowRing(i, env, cam, sc) {
    const n = cfg.sm, c = [cam.focus[0], cam.focus[1], cam.focus[2]], off = i === 0 ? 2.5 : i === 1 ? 14 : 40; c[0] += cam.fwd[0] * off; c[2] += cam.fwd[2] * off;
    const L = fixed.smL[i] = sunMatrix(env.sun, c, HALF[i], n), P = planes(L, false), S = ST[1 + i]; S.begin();
    const pr = sc.indoor ? [] : cullProps(S, P, c, i, HALF[i] * 1.8), r2 = sq(HALF[i] * 1.5), rg = groupRigid(S, sc.items, P, it => !it.ns && !it.mesh.glass && sq(it.m[12] - c[0]) + sq(it.m[14] - c[2]) < r2), sk = i < 2 ? groupSkin(S, sc.chars, P, i, c, HALF[i] * 1.5) : []; S.end();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fixed.smF[i]); gl.viewport(0, 0, n, n); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, i === 0 ? 2 : 3);
    gl.disable(gl.CULL_FACE);
    use(PR.ss); um('uVP', L); for (const ch of sc.chunks) { if (!boxIn(P, ch.bb)) continue; if (ch.big) drawC(ch.big, P); if (i < (q ? 2 : 1) && ch.det) drawC(ch.det, P); if (ch.sh) drawS(ch.sh); }
    if (i < 2) { use(PR.ssc); um('uVP', L); tex('uTC', TC, gl.TEXTURE_2D_ARRAY); tex('uTA', TX.TA, gl.TEXTURE_2D_ARRAY); u4('uMT', matTab); for (const ch of sc.chunks) if (ch.cut && boxIn(P, ch.bb)) drawS(ch.cut); }
    casters(L, S, pr, rg, sk, sc);
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  const sq = x => x * x;
  function casters(L, S, pr, rg, sk, sc) {
    if (rg.length) { use(PR.sr); um('uVP', L); for (const d of rg) drawI(d.m, 2, d.off, d.n, S.cur); }
    if (sk.length) { use(PR.sk); um('uVP', L); tex('uBones', boneT); for (const d of sk) drawI(d.m, 3, d.off, d.n, S.cur); }
    if (pr.some(d => !d.cut)) { use(PR.si); um('uVP', L); for (const d of pr) if (!d.cut) drawI(d.m, 1, d.off, d.n, S.cur); }
    for (const w of [false, true]) { if (!pr.some(d => d.cut && d.wind === w)) continue; use(w ? PR.siw : PR.sic); um('uVP', L); u1('uT', sc.t); tex('uTC', TC, gl.TEXTURE_2D_ARRAY); tex('uTA', TX.TA, gl.TEXTURE_2D_ARRAY); u4('uMT', matTab); for (const d of pr) if (d.cut && d.wind === w) drawI(d.m, 1, d.off, d.n, S.cur); }
  }
  let matTab;
  /* ---------- small street mirror: one side of the cube each frame ---------- */
  const FACES = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]];
  function envFace(i, env, cam, sc) {
    const n = cfg.env, e = sc.box ? sc.box.slice(0, 3) : [cam.focus[0], cam.focus[1] + 1.6, cam.focus[2]], [f, u] = FACES[i], r = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]];
    const V = M4.look(e, [e[0] + f[0], e[1] + f[1], e[2] + f[2]], u), VP = M4.mul(M4.persp(Math.PI / 2, 1, .3, 260), V), P = planes(VP);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fixed.envF[i]); gl.viewport(0, 0, n, n); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    if (sc.box) {   // a room: everything in it, lit by its lamps. The windows show the street
      gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); gl.enable(gl.DEPTH_TEST); use(PR.evi); um('uVP', VP); tex('uTA', TX.TA, gl.TEXTURE_2D_ARRAY); tex('uSA', fixed.sm, gl.TEXTURE_2D_ARRAY); tex('uEnv', fixed.env, gl.TEXTURE_CUBE_MAP); um('uL1', fixed.smL[1]); u4('uMT', matTab); u3('uSun', env.sun); u3('uSunC', env.sunC); u1('uShOn', env.sunC[0] + env.sunC[1] + env.sunC[2] > .004 ? 1 : 0); u1('uFb', rst > 1 && !sc.warm ? 0 : .92); if (cur.u.uSh) gl.uniform3fv(cur.u.uSh, env.sh);
      const l = env.lights.slice(0, 10), a = new Float32Array(40), b = new Float32Array(40), c = new Float32Array(40); l.forEach((q, k) => { a.set([q.x, q.y, q.z, q.r], k * 4); b.set([q.cr, q.cg, q.cb, 0], k * 4); c.set([q.dx || 0, q.dy || 0, q.dz || 0, q.cone == null ? -2 : q.cone], k * 4); }); ui('uNL', l.length); if (cur.u.uLp) { gl.uniform4fv(cur.u.uLp, a); gl.uniform4fv(cur.u.uLc, b); gl.uniform4fv(cur.u.uLd, c); }
      for (const ch of sc.chunks) { if (ch.big) drawS(ch.big); if (ch.det) drawS(ch.det); } if (sc.out && fixed.outT) windows(sc.out, VP, { eye: e }, 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_CUBE_MAP, fixed.raw); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); return;
    }
    use(PR.esk); tex('uSky', fixed.sky); tex('uCld', fixed.cld); u3('uF0', f); u3('uFx', r); u3('uFy', u); u3('uGc', env.gndC); u3('uSun', env.sun); u1('uNight', env.night); gl.bindVertexArray(vao0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); use(PR.ev); um('uVP', VP); tex('uSky', fixed.sky); tex('uSA', fixed.sm, gl.TEXTURE_2D_ARRAY); tex('uCity', fixed.city); tex('uTA', TX.TA, gl.TEXTURE_2D_ARRAY); um('uL2', fixed.smL[2]); u4('uMT', matTab); u3('uSun', env.sun); u3('uSunC', env.sunC); u3('uCam', e); u3('uGndC', env.gndC); u3('uFogT', env.fogT); u1('uNight', env.night); u1('uFogD', env.fogD); u1('uShOn', 1); u4('uCM', fixed.cm); if (cur.u.uSh) gl.uniform3fv(cur.u.uSh, env.sh);
    for (const ch of sc.chunks) if (ch.big && boxIn(P, ch.bb) && Math.hypot(ch.cx - e[0], ch.cz - e[2]) < 170) drawC(ch.big, P, e, cfg.mir);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_CUBE_MAP, fixed.raw); gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
  }
  let roomy = false;
  function envBlur(i) {
    const [f, u] = FACES[i], r = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]]; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); use(PR.pf); u1('uCl', roomy ? 1.6 : 1e3); tex('uC', fixed.raw, gl.TEXTURE_CUBE_MAP); u3('uF0', f); u3('uFx', r); u3('uFy', u);
    for (let l = 0; l < 5; l++) { u1('uMode', l === 0 ? 0 : l === 4 ? 2 : 1); if (cur.u.uH) gl.uniform4fv(cur.u.uH, fixed.pfS[l]); const s = Math.max(1, cfg.env >> l); full(fixed.pfF[i][l], s, s); }
  }
  function skyMaps(env, t) {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(false);
    const n = cfg.cld, K = cfg.tiles, all = fixed.cldI < 0 || rst > 1;   // the air changes slowly: a new sky a few times a second is plenty
    if (all || ++fixed.skyN >= 10) { fixed.skyN = 0; use(PR.sky); u3('uSv', env.sunVis); u3('uSE', env.sunE); u3('uNg', env.glow); u1('uHaze', env.haze); u1('uNight', env.night); full(fixed.skyF, 256, 128); }
    use(PR.cld); tex('uNz', fixed.nz); tex('uSky', fixed.sky); u3('uLd', env.cldL); u3('uLc', env.cldC); u3('uAmb', env.cldA); u1('uCov', env.cover); u1('uT', t);
    if (all) { fixed.cldI = 0; full(fixed.cldF, n, n); return; }
    gl.enable(gl.SCISSOR_TEST); for (let b = env.bolt ? Math.ceil(K * K / 12) : 1; b > 0; b--) { fixed.cldI = (fixed.cldI + 1) % (K * K); const i = fixed.cldI * (K === 8 ? 27 : 7) % (K * K); gl.scissor((i % K) * n / K, Math.floor(i / K) * n / K, n / K, n / K); full(fixed.cldF, n, n); } gl.disable(gl.SCISSOR_TEST);   // lightning: all of it at once
  }

  /* keep the picture that was just drawn: it is what the windows of the next room look out on */
  function keep(cam) {
    const s = cfg.fwd ? TG.pic && { t: TG.pic } : TG.hist && TG.hist[fno & 1]; if (!s) return; if (!fixed.outF) { fixed.outT = mkTex(1024, 512, hf ? gl.RGBA16F : gl.RGBA8, 0, 0, gl.LINEAR, null, 5); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); fixed.outF = fbo([fixed.outT]); }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); use(PR.cpy); tex('uC', s.t); u1('uIx', 1 / lastExpo); full(fixed.outF, 1024, 512); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fixed.outT); gl.generateMipmap(gl.TEXTURE_2D); cur = null; const t = Math.tan(cam.fov / 2); fixed.outK = [t * TG.ow / TG.oh, t];
  }
  /* sc.out: { k how bright, list: [[x, y, z, w, h, turn], ...] } windows of a room, seen from inside */
  function windows(out, VP, cam) {
    use(PR.on); u1('uExpo', lastExpo); um('uVP', VP); u3('uCam', cam.eye); tex('uC', fixed.outT); u4('uT', [fixed.outK[0], fixed.outK[1], 12, out.k]); gl.bindVertexArray(vao0); out.list.forEach(([x, y, z, w, h, r], i) => { const c = Math.cos(r), s = Math.sin(r), f = Math.abs(c) > .5; u3('uO', [x - c * w / 2, y, z + s * w / 2]); u3('uX', [c * w, 0, -s * w]); u3('uY', [0, h, 0]); u3('uN', [-s, 0, -c]); u3('uE', f ? [out.x, 1.5, z - .18] : [x, 1.5, z]); u1('uB', f ? 0 : .55 * (s > 0 ? 1 : -1)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); });
  }

  /* ---------- one frame ---------- */
  const hal = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  /* mip: how much finer the textures are read than the small picture inside asks for. taa: how much of each new picture goes in, standing still and
     moving, how crisp the picture so far is read back (.5 soft), how far it may differ from the new one. shpm: extra sharpening while everything moves */
  const TUNE = { probe: .85, bounce: 1, blur: 1, local: .10, mip: 1.75, taa: [.05, .06, .75, 1.25], shp: .11, shpm: .08 };
  /* The chip gets each shader ready the first time it is used, and that takes long enough to feel. So everything that is not on screen at the start (fire,
     smoke, blood, sparks) is drawn once behind the title, too small to see */
  let warm = true; const TINY = { a: new Float32Array(12), n: 1 };
  function warmUp(sc) { if (!fixed.fs[0].t || !fixed.fs[1].t) return; warm = false; if (!sc.boom || !sc.boom.n) sc.boom = TINY; if (!sc.marks || !sc.marks.n) sc.marks = TINY; if (!sc.parts || !sc.parts.n) sc.parts = TINY; if (!sc.fx.length && G.models.fx) sc.fx.push({ mesh: G.models.fx.glow, m: new Float32Array(16), col: [0, 0, 0], a: 0 }); }
  let lastExpo = 1, noDepth = false, PVP = null, partV = null, CW = 0, CH = 0, outK = 1; if (window.addEventListener) addEventListener('resize', () => { CW = 0; });
  const lp = new Float32Array(64), lc = new Float32Array(64), ld = new Float32Array(64), LSM = [M4.I(), M4.I()], lsm = new Float32Array(32);
  function frame(env, cam, sc, dt, t) {
    if (!ok) return; if (next && ready()) takeOver(); stat.draws = 0; stat.tris = 0; matTab = matTab || G.TEX.table(); sc.t = t; if (warm) warmUp(sc);
    // sizes. The finished picture keeps its size while the one inside gets smaller or bigger. Only a phone that is far too slow gets a slightly smaller finished one too
    if (!CW || fno % 20 === 0 || window.HOLD) { CW = cv.clientWidth; CH = cv.clientHeight; }
    const dpr = window.FORCEDPR || Math.min(window.devicePixelRatio || 1, cfg.dpr) * (outK = pace.k < .68 ? .9 : pace.k > .8 ? 1 : outK), ow = Math.max(8, Math.round(CW * dpr)), oh = Math.max(8, Math.round(CH * dpr));
    if (cv.width !== ow || cv.height !== oh) { cv.width = ow; cv.height = oh; needT = true; }
    if (!cfg.fwd && !!TG.vel !== smears()) { TG.iw = 0; needT = true; }
    if (needT) { needT = false; const k = window.FORCESCALE || cfg.scale * pace.k, full1 = cfg.fwd && k === 1, iw = full1 ? ow : Math.max(8, Math.round(ow * k / 2) * 2), ih = full1 ? oh : Math.max(8, Math.round(oh * k / 2) * 2); targets(ow, oh, iw, ih); }
    const { iw, ih } = TG; stat.iw = iw; stat.ih = ih; stat.ow = ow; stat.oh = oh; fno++;
    if (cam.cut) { rst = 2; cam.cut = false; LPV = null; fixed.smAge = [99, 99, 99]; }
    // camera
    const near = cam.near || .1, farZ = 2700, asp = ow / oh, ty = Math.tan(cam.fov / 2), tx = ty * asp, P = M4.persp(cam.fov, asp, near, farZ), up = cam.up || [0, 1, 0], V = M4.look(cam.eye, cam.at, up), VN = M4.mul(P, V);
    const ns = Math.max(8, Math.ceil(8 * sq(ow / iw))), jx = cfg.fwd ? 0 : hal(fno % ns + 1, 2) - .5, jy = cfg.fwd ? 0 : hal(fno % ns + 1, 3) - .5, PJ = P.slice(); PJ[8] -= 2 * jx / iw; PJ[9] -= 2 * jy / ih; const VP = M4.mul(PJ, V), IV = M4.inv(VN);
    if (!PVP) PVP = VN; cam.VP = VN; cam.w = CW; cam.h = CH;
    const R = [V[0], V[4], V[8]], U = [V[1], V[5], V[9]], F = [-V[2], -V[6], -V[10]]; cam.fwd = F; const fr = cfg.fwd ? 0 : fno % 64;
    const mipB = cfg.fwd ? -.15 : Math.min(0, Math.log2(iw / ow) * TUNE.mip); lastExpo = env.expo;
    // how fast the picture moves, 0 standing still .. 1 riding: an average over what is 9 m in front of the camera, in pixels of the finished picture
    let moving = 0; if (PVP && rst < 1) { const a = M4.xf(VN, [cam.eye[0] + F[0] * 9 + R[0] * 3, cam.eye[1] + F[1] * 9 + R[1] * 3, cam.eye[2] + F[2] * 9 + R[2] * 3]), b = M4.xf(PVP, [cam.eye[0] + F[0] * 9 + R[0] * 3, cam.eye[1] + F[1] * 9 + R[1] * 3, cam.eye[2] + F[2] * 9 + R[2] * 3]); moving = G.smooth(.3, 4, Math.hypot((a[0] / a[3] - b[0] / b[3]) * ow / 2, (a[1] / a[3] - b[1] / b[3]) * oh / 2)); }
    const uPr = [tx, ty, -(farZ + near) / (farZ - near), -2 * farZ * near / (farZ - near)], jn = [2 * jx / iw, 2 * jy / ih];
    // people
    const nc = Math.min(sc.chars.length, MAXC); if (sc.chars.length > MAXC) sc.chars.length = MAXC;
    if (nc) { for (let i = 0; i < nc; i++) sc.chars[i].write(boneA, i * 2 * BW * 4, (i * 2 + 1) * BW * 4); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, boneT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, BW, nc * 2, gl.RGBA, gl.FLOAT, boneA); }
    gl.colorMask(true, true, true, true);
    skyMaps(env, t);
    // shadows: the near ring every frame, the wider ones less often
    const shOn = env.sunC[0] + env.sunC[1] + env.sunC[2] > .004; gl.depthMask(true);
    if (shOn) { const A = fixed.smAge, E = cfg.every, x = pace.thin; let wide = false; for (let i = 0; i < 3; i++) { ++A[i]; if (rst > 1 || (A[i] >= E[i] + (i ? x * i : 0) && !(i && wide))) { shadowRing(i, env, cam, sc); A[i] = 0; if (i) wide = true; } } }   // never both wide ones in the same frame
    // the street mirror
    roomy = !!sc.box; const nf = rst > 1 || fixed.envI < 0 ? 6 : fno % (cfg.face + (pace.thin > 1 ? 1 : 0)) ? 0 : 1; for (let k = 0, m = nf > 1 && roomy ? 3 : 1; k < m; k++) { sc.warm = k > 0; for (let i = 0; i < nf; i++) { fixed.envI = (fixed.envI + 1) % 6; envFace(fixed.envI, env, cam, sc); if (nf === 1) envBlur(fixed.envI); } if (nf > 1) for (let i = 0; i < 6; i++) envBlur(i); }   // a room is filled three times over, so its light has bounced around before you see it
    // lights
    const L = env.lights.slice(0, cfg.nl); let nls = 0; lp.fill(0); lc.fill(0); ld.fill(0);
    L.forEach((l, i) => { lp.set([l.x, l.y, l.z, l.r], i * 4); lc.set([l.cr, l.cg, l.cb, l.soft || 0], i * 4); ld.set([l.dx || 0, l.dy || 0, l.dz || 0, l.cone == null ? -2 : l.cone], i * 4); });
    const lsi = [0, 0, 0, 0];
    if (cfg.lamps && env.night > .1) for (let i = 0; i < 2 && i < L.length; i++) if (L[i].shadow > .02) nls = i + 1;
    if (nls) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fixed.lsF); gl.viewport(0, 0, 1024, 512); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4); lsi[0] = 1;
      for (let i = 0; i < nls; i++) { const l = L[i]; if (!(l.shadow > .02)) continue; const LV = M4.look([l.x, l.y, l.z], [l.x + (l.dx || 0) * .999, l.y + (l.dy || -1), l.z + (l.dz || 0) + .001], [0, 0, 1]), LM = M4.mul(M4.persp(2.25, 1, .35, 16), LV); lsm.set(LM, i * 16); lsi[1 + i] = l.shadow;
        const c = [l.x, 0, l.z], S = ST[4]; S.begin(); const Q = planes(LM), pr = sc.indoor ? [] : cullProps(S, Q, c, 0, 13), rg = groupRigid(S, sc.items, Q, it => !it.ns && !it.mesh.glass && sq(it.m[12] - l.x) + sq(it.m[14] - l.z) < 200), sk = groupSkin(S, sc.chars, Q, 0, c, 13); S.end(); gl.viewport(i * 512, 0, 512, 512); if (sc.indoor) { use(PR.ss); um('uVP', LM); for (const ch of sc.chunks) if (ch.det) drawS(ch.det); } casters(LM, S, pr, rg, sk, sc); }
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    // surfaces
    const Pl = planes(VP), S0 = ST[0]; S0.begin(); const pr = sc.indoor ? [] : cullProps(S0, Pl, cam.eye, -1, 330), rg = groupRigid(S0, sc.items, Pl, it => !it.mesh.glass && !it.so), gls = groupRigid(S0, sc.items, Pl, it => it.mesh.glass), sk = groupSkin(S0, sc.chars, Pl, -1); S0.end();
    const fwd = cfg.fwd, F0 = [0, 1, 2].map(i => F[i] - jn[0] * tx * R[i] - jn[1] * ty * U[i]), FX = R.map(v => v * tx), FY = U.map(v => v * ty);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fwd ? TG.ms.f : TG.gF); gl.viewport(0, 0, iw, ih); gl.depthMask(true); gl.clearDepth(1);
    if (fwd) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); } else { gl.clearBufferfv(gl.DEPTH, 0, [1]); for (let i = 0; i < 3; i++) gl.clearBufferfv(gl.COLOR, i, [0, 0, 0, 0]); if (hf) gl.clearBufferfv(gl.COLOR, 3, [9, 9, 0, 1]); }
    /* what every lit surface needs to know, once per program and frame (only when surfaces are lit while they are drawn) */
    const lit = () => {
      if (!fwd || cur.lf === fno) return; cur.lf = fno;
      tex('uSky', fixed.sky); tex('uCld', fixed.cld); tex('uSA', fixed.sm, gl.TEXTURE_2D_ARRAY); tex('uCity', fixed.city); tex('uEnv', fixed.env, gl.TEXTURE_CUBE_MAP); tex('uNz', fixed.nz);
      u3('uSun', env.sun); u3('uSunC', env.sunC); u3('uGndC', env.gndC); u3('uFogT', env.fogT); u3('uFoc', [cam.focus[0], cam.focus[1] + 1.2, cam.focus[2]]); u3('uBp', sc.box ? sc.box.slice(0, 3) : [0, 0, 0]); u3('uBs', sc.box ? sc.box.slice(3, 6) : [0, 0, 0]); u1('uFogD', env.fogD); u1('uPk', sc.box ? 1 : sc.indoor ? 0 : TUNE.probe); u1('uNight', env.night); u1('uExpo', env.expo); u4('uCM', fixed.cm);
      if (cur.u.uSh && !same('uSh', env.sh, 27)) gl.uniform3fv(cur.u.uSh, env.sh); um('uL0', fixed.smL[0]); um('uL1', fixed.smL[1]); um('uL2', fixed.smL[2]); u4('uSt', [HALF[0] * 2 / cfg.sm, HALF[1] * 2 / cfg.sm, HALF[2] * 2 / cfg.sm, shOn ? 1 : 0]); u4('uSb', [.012 / RANGE, .035 / RANGE, .12 / RANGE, 1 / cfg.sm]);
      ui('uNL', L.length); if (cur.u.uLp && L.length) { gl.uniform4fv(cur.u.uLp, lp.subarray(0, cfg.nl * 4)); gl.uniform4fv(cur.u.uLc, lc.subarray(0, cfg.nl * 4)); gl.uniform4fv(cur.u.uLd, ld.subarray(0, cfg.nl * 4)); }
    };
    LPV = keepP(Pl); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    const G0 = p => { use(p); um('uVP', VP); um('uVN', VN); um('uPV', PVP); u3('uCam', cam.eye); u1('uT', t); u1('uNight', env.night); u1('uWet', env.wet || 0); u1('uRain', env.rain || 0); u1('uFr', fr); u3('uDayC', env.dayC); u4('uMT', matTab); u1('uMb', mipB); tex('uRo', fixed.ro); tex('uTA', TX.TA, gl.TEXTURE_2D_ARRAY); tex('uTB', TX.TB, gl.TEXTURE_2D_ARRAY); tex('uTC', TC, gl.TEXTURE_2D_ARRAY); tex('uNz', fixed.nz); lit(); };
    if (sk.length) { G0(PR.gk); tex('uBones', boneT); for (const d of sk) drawI(d.m, 3, d.off, d.n, S0.cur); }
    if (rg.length) { G0(PR.gr); for (const d of rg) drawI(d.m, 2, d.off, d.n, S0.cur); }
    const wide = Math.min(G.lodK || 1, 1.7), thin = 1 - .13 * pace.thin, vis = sc.chunks.filter(c => boxIn(Pl, c.bb)).map(c => ({ c, d: Math.max(0, Math.hypot(Math.max(c.bb[0] - cam.eye[0], 0, cam.eye[0] - c.bb[3]), Math.max(c.bb[2] - cam.eye[2], 0, cam.eye[2] - c.bb[5]))) })).filter(v => v.d < 420 * cfg.far * wide).sort((a, b) => a.d - b.d), det = cfg.det * thin * (G.lodK || 1);
    G0(PR.gs); if (fwd) { const m = rst < 1 && TG.mir; u4('uPc', [m ? m.a : 0, m ? m.b : 0, 0, m ? 1 : 0]); if (m) { um('uPM', m.m); tex('uPv', TG.pic); tex('uPd', TG.dd); } } for (const v of vis) { if (v.c.big) drawC(v.c.big, Pl, cam.eye, 420 * cfg.far * wide); if (v.c.det && v.d < det) drawC(v.c.det, Pl, cam.eye, det); }
    G0(PR.gi); for (const d of pr) if (!d.cut) drawI(d.m, 1, d.off, d.n, S0.cur);
    gl.disable(gl.CULL_FACE); if (fwd) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);   // leaves cover part of a pixel
    { const fc = 120 * (G.lodK || 1); if (vis.some(v => v.c.cut && v.d < fc)) { G0(PR.gsc); for (const v of vis) if (v.c.cut && v.d < fc) drawS(v.c.cut); } }
    for (const w of [false, true]) if (pr.some(d => d.cut && d.wind === w)) { G0(w ? PR.giw : PR.gic); for (const d of pr) if (d.cut && d.wind === w) drawI(d.m, 1, d.off, d.n, S0.cur); }
    if (fwd) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    if (SEA && !sc.indoor) { use(PR.wt); lit(); um('uVP', VP); u3('uCam', cam.eye); u4('uRc', SEA.rc); u1('uY', SEA.y); u1('uT', t); u1('uFr', fr); u1('uWd', env.rain || 0); u1('uRain', env.rain || 0); tex('uNz', fixed.nz); gl.bindVertexArray(SEA.vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 10); stat.draws++; }
    if (cfg.grass && fixed.grass && !sc.indoor) drawGrass(Pl, cam, VP, F, t, lit);
    if (fwd && !sc.indoor) { use(PR.skd); u3('uF0', F0); u3('uFx', FX); u3('uFy', FY); tex('uSky', fixed.sky); tex('uCld', fixed.cld); u3('uSun', env.sun); u3('uSv', env.sunVis); u3('uSdC', env.disc); u1('uStar', env.star); u1('uSr', env.sunR); u1('uMoon', env.moonK); u1('uExpo', env.expo); gl.bindVertexArray(vao0); gl.drawArrays(gl.TRIANGLES, 0, 48 * 36 * 6); }
    // paint, cracks, stains and posters on top of the surfaces
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -6);
    G0(PR.dec); for (const v of vis) if (v.c.dec && v.d < 170 * (G.lodK || 1)) drawS(v.c.dec);
    if (sc.marks && sc.marks.n) drawMarks(sc.marks, VP, cam, lit);
    gl.disable(gl.POLYGON_OFFSET_FILL); if (fwd) { finishFwd(env, cam, sc, dt, t, VP, VN, R, U, F, gls, S0, uPr, ow, oh, iw, ih, moving); PVP = VN; if (rst > 0) rst--; return; } gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    // ambient occlusion
    const hp = TG.hist[(fno + 1) & 1], hn = TG.hist[fno & 1], shf = cfg.shf && shOn && !sc.indoor ? env.shaft || 0 : 0;
    if (cfg.ao) {
      use(PR.ao); tex('uD', TG.d); tex('uG1', TG.g[1]); tex('uHist', hp.t); tex('uSA', fixed.sm, gl.TEXTURE_2D_ARRAY); u4('uPr', uPr); um('uV', V); um('uVPP', M4.mul(PVP, M4.inv(V))); um('uL1', fixed.smL[1]); um('uL2', fixed.smL[2]); u3('uCam', cam.eye); u3('uF0', F0); u3('uFx', FX); u3('uFy', FY); u1('uShO', shf > 0 ? 1 : 0);
      u2('uPx', 1 / iw, 1 / ih); u1('uFr', fr); u1('uRad', .85); u1('uRg', 5.5); u1('uGm', 5 / env.expo); full(TG.ao[0].f, TG.aw, TG.ah);
      use(PR.aob); tex('uA', TG.ao[0].t); if (TG.ao[0].b) tex('uGi', TG.ao[0].b); u2('uPx', 1 / TG.aw, 1 / TG.ah); full(TG.ao[1].f, TG.aw, TG.ah);
    }
    // lighting
    use(PR.lit); tex('uNz', fixed.nz); tex('uSky', fixed.sky); tex('uCld', fixed.cld); tex('uSA', fixed.sm, gl.TEXTURE_2D_ARRAY); tex('uGi', TG.ao[1].b || TG.ao[1].t); tex('uG0', TG.g[0]); tex('uG1', TG.g[1]); tex('uG2', TG.g[2]); tex('uD', TG.d); tex('uA', TG.ao[1].t); tex('uCity', fixed.city); tex('uHist', hp.t); tex('uEnv', fixed.env, gl.TEXTURE_CUBE_MAP); tex('uLS', fixed.ls);
    u3('uF0', F0); u3('uFx', FX); u3('uFy', FY); u4('uPr', uPr); u3('uCam', cam.eye); u3('uSun', env.sun); u1('uPk', sc.box ? 1 : sc.indoor ? 0 : TUNE.probe); u3('uBp', sc.box ? sc.box.slice(0, 3) : [0, 0, 0]); u3('uBs', sc.box ? sc.box.slice(3, 6) : [0, 0, 0]); u1('uGk', cfg.gi && rst < 1 ? TUNE.bounce : 0); u1('uShf', shf); u3('uSunC', env.sunC); u3('uSv', env.sunVis); u3('uSdC', env.disc); u3('uGndC', env.gndC); u3('uFogT', env.fogT);
    u1('uNight', env.night); u1('uFr', fr); u1('uT', t); u1('uFogD', env.fogD); u1('uAoOn', cfg.ao); u1('uSsr', cfg.ssr && rst < 1 ? 1 : 0); u1('uWet', env.wet || 0); u1('uStar', env.star); u1('uSr', env.sunR); u1('uMoon', env.moonK); u1('uVol', cfg.vol * env.air); u4('uCM', fixed.cm); um('uPVP', PVP); um('uVN', VN); u2('uPx', 1 / iw, 1 / ih); u3('uFoc', [cam.focus[0], cam.focus[1] + 1.2, cam.focus[2]]);
    if (cur.u.uSh) gl.uniform3fv(cur.u.uSh, env.sh); um('uL0', fixed.smL[0]); um('uL1', fixed.smL[1]); um('uL2', fixed.smL[2]); u4('uSt', [HALF[0] * 2 / cfg.sm, HALF[1] * 2 / cfg.sm, HALF[2] * 2 / cfg.sm, shOn ? 1 : 0]); u4('uSb', [.012 / RANGE, .035 / RANGE, .12 / RANGE, 1]);
    ui('uNL', L.length); if (cur.u.uLp) { gl.uniform4fv(cur.u.uLp, lp.subarray(0, cfg.nl * 4)); gl.uniform4fv(cur.u.uLc, lc.subarray(0, cfg.nl * 4)); gl.uniform4fv(cur.u.uLd, ld.subarray(0, cfg.nl * 4)); } if (cur.u.uLSM) gl.uniformMatrix4fv(cur.u.uLSM, false, lsm); u4('uLSi', lsi);
    full(TG.hF, iw, ih);
    // glass, light and smoke. Only big smoke and fire write alpha (see TAA)
    gl.colorMask(true, true, true, false); gl.bindFramebuffer(gl.FRAMEBUFFER, TG.hdF); gl.viewport(0, 0, iw, ih); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    through(env, cam, sc, t, VP, VN, R, U, F, gls, S0, uPr, true);
    gl.colorMask(true, true, true, true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    // several frames become one clean, larger picture
    use(PR.taa); tex('uC', TG.h); tex('uH', hp.t); tex('uD', TG.d); if (hf) tex('uVl', TG.g[3]); u1('uHasV', hf ? 1 : 0); u2('uIR', iw, ih); u2('uOR', ow, oh); u2('uJ', jx, jy); um('uIV', IV); um('uPVP', PVP); u1('uRst', rst > 0 ? 1 : 0); u4('uTn', TUNE.taa); full(hn.f, ow, oh);
    // the lens and the shutter: focus on one distance (photos, the title), and motion blur
    let pic = hn.t; const post = f => { if (!TG.pp) TG.pp = []; if (!TG.pp[f]) { const t = hdrTex(ow, oh); TG.pp[f] = { t, f: fbo([t]) }; cur = null; } return TG.pp[f]; };
    if (cam.dof && hf && q > 0) { const o = post(0); use(PR.dof); tex('uC', pic); tex('uD', TG.d); u4('uPr', uPr); const k = oh / 390; u4('uFd', [cam.dof[0], cam.dof[1], cam.dof[2] * k, cam.dof[3] * k]); u2('uOR', ow, oh); u1('uFr', fr); full(o.f, ow, oh); pic = o.t; }
    const mbk = TG.vel && rst < 1 && dt > .004 && G.settings && G.settings.smear ? Math.min(1, 1 / 85 / dt) * (cam.mb == null ? 1 : cam.mb) * .5 * TUNE.blur : 0;
    if (mbk > .02) {
      const o = post(1); use(PR.vel); tex('uD', TG.d); tex('uVl', TG.g[3]); u1('uHasV', 1); um('uIV', IV); um('uPVP', PVP); u1('uK', mbk); u1('uMx', ow * .022); u4('uPr', uPr); u2('uOR', ow, oh); full(TG.vel.f, iw, ih);
      use(PR.tmx); tex('uC', TG.vel.t); u1('uTs', TG.ts); full(TG.tm[0].f, TG.tw, TG.th); use(PR.nmx); tex('uC', TG.tm[0].t); full(TG.tm[1].f, TG.tw, TG.th);
      use(PR.mbf); tex('uC', pic); tex('uV', TG.vel.t); tex('uN', TG.tm[1].t); u2('uOR', ow, oh); u2('uTc', TG.ts / iw, TG.ts / ih); u1('uFr', fr); full(o.f, ow, oh); pic = o.t;
    }
    finishing(env, sc, dt, t, pic, ow, oh, moving);
    PVP = VN; if (rst > 0) rst--; gl.bindVertexArray(null); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
  }
  /* glass, light and smoke over the finished surfaces. blasts: the big fire and smoke too */
  function through(env, cam, sc, t, VP, VN, R, U, F, gls, S0, uPr, blasts) {
    if (sc.out && fixed.outT) { gl.disable(gl.CULL_FACE); windows(sc.out, VP, cam); }
    if (gls.length) { use(PR.gl); u1('uExpo', env.expo); um('uVP', VP); um('uVN', VN); um('uPV', PVP); tex('uEnv', fixed.env, gl.TEXTURE_CUBE_MAP); u3('uCam', cam.eye); u3('uSun', env.sun); u3('uSunC', env.sunC); u1('uNight', env.night); if (cur.u.uSh) gl.uniform3fv(cur.u.uSh, env.sh); gl.enable(gl.CULL_FACE); for (const d of gls) drawI(d.m, 2, d.off, d.n, S0.cur); gl.disable(gl.CULL_FACE); }
    if (fixed.moon && !sc.indoor && env.moonV > .003) { const d = env.moon, x = [d[2], 0, -d[0]], l = Math.hypot(x[0], x[2]) || 1, mx = [-x[0] / l, 0, -x[2] / l], my = [mx[2] * d[1] - mx[1] * d[2], mx[0] * d[2] - mx[2] * d[0], mx[1] * d[0] - mx[0] * d[1]].map(v => -v), s = env.moonS; use(PR.mo); u1('uExpo', env.expo); um('uVP', VP); u3('uCam', cam.eye); u3('uMd', d); u3('uMx', mx); u3('uMy', my); u1('uMs', s); u3('uMc', env.moonC); u3('uPh', env.moonP); u1('uCv', 1); tex('uMt', fixed.moon); tex('uCld', fixed.cld); gl.bindVertexArray(vao0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    if (blasts && sc.boom && sc.boom.n && fixed.fs[0].t && fixed.fs[1].t) { drawBlasts(sc.boom, VP, R, U, F, env, cam, uPr, t); gl.bindFramebuffer(gl.FRAMEBUFFER, TG.hdF); gl.enable(gl.DEPTH_TEST); gl.colorMask(true, true, true, false); }
    if (sc.fx.length) { use(PR.fx); u1('uExpo', env.expo); um('uVP', VP); u1('uT', t); for (const b of sc.fx) { um('uM', b.m); u3('uCol', b.col); u1('uA', b.a == null ? 1 : b.a); u1('uBeam', b.beam ? 1 : 0); bind(b.mesh); gl.drawElements(gl.TRIANGLES, b.mesh.n, b.mesh.it, 0); } }
    if (sc.parts && sc.parts.n) drawParts(sc.parts, VP, R, U, env); if (cfg.fwd && sc.halo && sc.halo.n) drawParts(sc.halo, VP, R, U, env);
  }
  /* the glow around bright things, how bright the eye settles, colour. pic is ow by oh, or smaller */
  function finishing(env, sc, dt, t, pic, ow, oh, moving) {
    // bloom
    const D = TG.dn, Up = TG.up; for (let i = 0; i < D.length; i++) { use(!i && !q ? PR.bd4 : PR.bdn); const sT = i ? D[i - 1].t : pic, w = i ? D[i - 1].w : ow, h = i ? D[i - 1].h : oh; tex('uC', sT); u2('uPx', 1 / w, 1 / h); u1('uThr', i ? 0 : 1); u1('uIx', 1 / env.expo); full(D[i].f, D[i].w, D[i].h); }
    use(PR.bup); let last = D[D.length - 1]; for (let i = D.length - 2; i >= 0; i--) { tex('uC', last.t); tex('uB', D[i].t); u2('uPx', 1 / last.w, 1 / last.h); u1('uK', env.spread || .68); full(Up[i].f, D[i].w, D[i].h); last = Up[i]; }
    // how bright the eye settles
    const en = fixed.exp[fno & 1], ep = fixed.exp[(fno + 1) & 1]; use(PR.exp); tex('uC', D[D.length - 1].t); tex('uP', ep.t); u1('uDt', dt); u1('uRst', rst > 0 ? 1 : 0); u1('uLo', env.expo * .55); u1('uHi', env.expo * 1.7); u1('uKey', env.key); full(en.f, 1, 1);
    // finish
    use(PR.fin); u1('uIx', 1 / env.expo); tex('uC', pic); tex('uB', last.t); tex('uLe', Up[q ? 2 : 1].t); u1('uLoc', TUNE.local); tex('uE', en.t); u2('uPx', 1 / ow, 1 / oh); u1('uBl', env.bloom); u1('uT', t % 97); u1('uVig', window.NOVIG ? 0 : .52); u1('uAg', window.AGX || 1.95); u1('uShp', cfg.fwd ? (TG.iw < ow * .94 ? .09 : 0) : TUNE.shp + TUNE.shpm * moving); u3('uTint', env.tint); u3('uShad', env.shad); u3('uHigh', env.high); u1('uCon', env.con); u1('uSat', env.sat); u1('uHurt', sc.hurt || 0); u1('uGray', sc.gray || 0); u1('uFade', sc.fade || 0); full(null, ow, oh);
  }
  /* does the damp street mirror what stands around it? Only while the phone has room to spare */
  const mirrors = (env, sc) => !window.NOMIR && !sc.indoor && (env.wet || 0) > .12 && pace.thin < 1 && pace.k > .84;
  /* the rest of a picture whose surfaces are already lit (fwd.js) */
  function finishFwd(env, cam, sc, dt, t, VP, VN, R, U, F, gls, S0, uPr, ow, oh, iw, ih, moving) {
    if (BLOB.n) drawBlobs(BLOB, VP, cam); BLOB.n = 0;
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const big = sc.boom && sc.boom.n && fixed.fs[0].t && fixed.fs[1].t; through(env, cam, sc, t, VP, VN, R, U, F, gls, S0, uPr, false);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, TG.ms.f);
    const mir = mirrors(env, sc); TG.mir = null; if (big || mir) {   // smoke melts into whatever it touches, so it has to know how far away everything is
      const first = !TG.dd; if (first) { TG.dd = depthTex(iw, ih, false); TG.ddF = fbo([], TG.dd); cur = null; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, TG.ms.f); while (gl.getError()); }
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, TG.ddF); if (!noDepth) gl.blitFramebuffer(0, 0, iw, ih, 0, 0, iw, ih, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      if (first && !noDepth && gl.getError()) noDepth = true; if (noDepth) { gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); }   // a chip that cannot hand it over: the smoke is drawn on top instead of not at all
      if (mir && !noDepth) TG.mir = { m: VN, a: uPr[2], b: uPr[3] };
    }
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, TG.picF); gl.blitFramebuffer(0, 0, iw, ih, 0, 0, iw, ih, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    if (big) { gl.viewport(0, 0, iw, ih); drawBlasts(sc.boom, VP, R, U, F, env, cam, uPr, t); }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true); finishing(env, sc, dt, t, TG.pic, ow, oh, moving); gl.bindVertexArray(null); gl.enable(gl.DEPTH_TEST);
  }
  /* soft sprites: x y z size | r g b a | turn, stretch x, stretch y, kind (0 light, 1 smoke, 2 streak) */
  function drawParts(p, VP, R, U, env) {
    if (!partV) { partV = gl.createVertexArray(); gl.bindVertexArray(partV); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); for (const l of [1, 2, 3]) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); } partV.s = new Stream(); }
    const S = partV.s; S.begin(); S.push(p.a, p.n * 12); S.end(); gl.bindVertexArray(partV); gl.bindBuffer(gl.ARRAY_BUFFER, S.cur.b); for (const l of [1, 2, 3]) gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 48, (l - 1) * 16);
    use(PR.pt); u1('uExpo', env.expo); um('uVP', VP); u3('uCr', R); u3('uCu', U); u3('uAmb', env.partC); tex('uNz', fixed.nz); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, p.n);
  }
  /* blood, bullet holes, burns: flat pictures laid on a surface, written into the surface itself */
  let markV = null;
  function drawMarks(p, VP, cam, lit) {
    if (!markV) { markV = gl.createVertexArray(); gl.bindVertexArray(markV); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); for (const l of [1, 2, 3]) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); } markV.s = new Stream(); }
    const S = markV.s; S.begin(); S.push(p.a, p.n * 12); S.end(); gl.bindVertexArray(markV); gl.bindBuffer(gl.ARRAY_BUFFER, S.cur.b); for (const l of [1, 2, 3]) gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 48, (l - 1) * 16);
    use(PR.mk); if (lit) lit(); um('uVP', VP); u3('uCam', cam.eye); tex('uNz', fixed.nz); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, p.n); stat.draws++; gl.bindVertexArray(null);
  }
  let blobV = null; const BLOB = { a: new Float32Array(12 * 160), n: 0 };
  /* a soft dark patch on the ground: under a car (box 1, half its width and length, which way it points) or a person (box 0) */
  function blob(x, y, z, turn, w, l, k, box) { if (!cfg || !cfg.fwd || BLOB.n >= 160) return; const A = BLOB.a, o = BLOB.n++ * 12; A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = w; A[o + 4] = 0; A[o + 5] = 1; A[o + 6] = 0; A[o + 7] = turn; A[o + 8] = box; A[o + 9] = 0; A[o + 10] = k; A[o + 11] = l / w; }
  function drawBlobs(p, VP, cam) {
    if (!blobV) { blobV = gl.createVertexArray(); gl.bindVertexArray(blobV); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); for (const l of [1, 2, 3]) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); } blobV.s = new Stream(); }
    const S = blobV.s; S.begin(); S.push(p.a, p.n * 12); S.end(); gl.bindVertexArray(blobV); gl.bindBuffer(gl.ARRAY_BUFFER, S.cur.b); for (const l of [1, 2, 3]) gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 48, (l - 1) * 16);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); use(PR.blb); um('uVP', VP); u3('uCam', cam.eye); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, p.n); stat.draws++; gl.bindVertexArray(null);
  }
  /* fire and smoke. They read the depth of the scene to melt into it, so they are drawn without a depth buffer attached */
  let blastV = null;
  function drawBlasts(p, VP, R, U, F, env, cam, uPr, t) {
    if (!blastV) { blastV = gl.createVertexArray(); gl.bindVertexArray(blastV); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); for (const l of [1, 2, 3]) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); } blastV.s = new Stream(); }
    const S = blastV.s, d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], up = env.up, n = env.night; S.begin(); S.push(p.a, p.n * 12); S.end(); gl.bindVertexArray(blastV); gl.bindBuffer(gl.ARRAY_BUFFER, S.cur.b); for (const l of [1, 2, 3]) gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 48, (l - 1) * 16);
    gl.bindFramebuffer(gl.FRAMEBUFFER, cfg.fwd ? TG.picF : TG.hF); gl.disable(gl.DEPTH_TEST); gl.colorMask(true, true, true, true); use(PR.bl); u1('uExpo', env.expo); um('uVP', VP); u3('uCr', R); u3('uCu', U); u3('uCam', cam.eye); u3('uSunS', [d(env.sun, R), d(env.sun, U), -d(env.sun, F)]); u4('uPr', uPr); u3('uSunC', env.sunC); u3('uAmb', up.map((v, i) => v * 2 + n * [.034, .028, .024][i])); u3('uGnd', env.gndC.map((v, i) => v * .9 + n * [.030, .021, .013][i])); u3('uFogC', env.dayC.map((v, i) => v * env.fogT[i])); u1('uFogD', env.fogD); u1('uHeat', G.lerp(.70, 1.7, n) / env.expo); u1('uT', t); tex('uB0', fixed.fs[0].t); tex('uB1', fixed.fs[1].t); tex('uD', cfg.fwd ? TG.dd : TG.d); tex('uNz', fixed.nz);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, p.n); stat.draws++; gl.bindVertexArray(null);
  }
  /* world point to screen pixels (CSS), or null when behind the camera */
  function project(cam, p) { if (!cam.VP) return null; const r = M4.xf(cam.VP, p); if (r[3] <= 0.1) return null; return [(r[0] * .5 + .5) * cam.w, (1 - (r[1] * .5 + .5)) * cam.h]; }
  const kindMesh = n => kinds[n] && kinds[n].lods[0].m;
  return { init, load, sea, blob, blobs0() { BLOB.n = 0; }, mesh, tiled, kind, kindMesh, setProps, bakeCity, frame, keep, project, inView, setQuality, adapt, stat, BW, get gl() { return gl; }, get q() { return q; }, get cfg() { return cfg; }, get scaleK() { return pace.k; }, get thin() { return pace.thin; }, reset() { rst = 2; }, get tex() { return TX; }, TUNE, get buf() { return { TG, fixed }; } };
})();
