/* sound: everything is made here, no recordings. */
let ac, out, wet, noise;
export let on = true; export const mute = (m) => { on = !m; if (out) out.gain.value = m ? 0 : 0.9; };
export function start() { if (!window.AudioContext) return; if (!ac) { ac = new AudioContext(); const c = ac.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 7; c.attack.value = 0.002; c.release.value = 0.18; out = ac.createGain(); out.gain.value = on ? 0.9 : 0; c.connect(out).connect(ac.destination); out.in = c; noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const ir = ac.createBuffer(2, ac.sampleRate * 2.2, ac.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); let v = 0; for (let i = 0; i < q.length; i++) { const t = i / ac.sampleRate; v += (Math.random() * 2 - 1 - v) * (0.5 - 0.18 * t); q[i] = v * Math.exp(-t * 3.1) * (t < 0.03 ? t / 0.03 : 1) * (1 + 1.6 * Math.exp(-(((t - 0.21) / 0.03) ** 2)) + 1.1 * Math.exp(-(((t - 0.43) / 0.04) ** 2))); } } wet = ac.createConvolver(); wet.buffer = ir; const g = ac.createGain(); g.gain.value = 0.5; wet.connect(g).connect(c); wind(); } ac.resume?.(); }
export const stop = () => ac?.suspend?.();
function voice(node, g0, t, a = 0.001, pan = 0, send = 0.3) { const g = ac.createGain(), n = ac.currentTime; g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, g0), n + a); g.gain.exponentialRampToValueAtTime(0.0001, n + a + t); let l = node.connect(g); if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); l = l.connect(p); } l.connect(out.in); if (send) { const s = ac.createGain(); s.gain.value = send; l.connect(s).connect(wet); } return g; }
function hiss(f0, f1, q, g, t, o = {}) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), n = ac.currentTime + (o.at || 0); s.buffer = noise; s.loop = true; f.type = o.type || "lowpass"; f.Q.value = q; f.frequency.setValueAtTime(f0, n); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), n + t); s.connect(f); const go = () => voice(f, g, t, o.a, o.pan, o.send); if (o.at) setTimeout(() => ac && go(), o.at * 1000); else go(); s.start(n, Math.random()); s.stop(n + t + 0.1); }
function tone(type, f0, f1, g, t, o = {}) { const s = ac.createOscillator(), n = ac.currentTime; s.type = type; s.frequency.setValueAtTime(f0, n); s.frequency.exponentialRampToValueAtTime(Math.max(10, f1), n + t); voice(s, g, t, o.a, o.pan, o.send); s.start(n); s.stop(n + t + 0.1); return s; }
function wind() { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); s.buffer = noise; s.loop = true; f.type = "bandpass"; f.frequency.value = 260; f.Q.value = 0.6; g.gain.value = 0.055; l.frequency.value = 0.09; lg.gain.value = 120; l.connect(lg).connect(f.frequency); s.connect(f).connect(g).connect(out.in); s.start(); l.start(); }
let ray;
export function rayOn(on) { if (!ac) return; if (on && !ray) { const a = ac.createOscillator(), b = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(); a.type = "sawtooth"; b.type = "square"; a.frequency.value = 116; b.frequency.value = 233.6; f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 2.2; g.gain.value = 0.0001; g.gain.exponentialRampToValueAtTime(0.17, ac.currentTime + 0.06); a.connect(f); b.connect(f); f.connect(g).connect(out.in); const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 27; lg.gain.value = 420; l.connect(lg).connect(f.frequency); a.start(); b.start(); l.start(); ray = [a, b, l, g]; } if (!on && ray) { const [a, b, l, g] = ray; g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.04); for (const o of [a, b, l]) o.stop(ac.currentTime + 0.25); ray = null; } }
export function play(k, v = 1, pan = 0) {
  if (!ac || !on || ac.state !== "running") return; const p = { pan }, r = 0.94 + Math.random() * 0.12;
  if (k === "cannon") {
    hiss(3600,100,.45,1.6*v,.64,{...p,send:1});
    tone("sine",107,24,1.75*v,.72,p);
    hiss(760,90,.55,.75*v,.8,{...p,at:.17,send:.8});
  }
  else if (k === "lever") {
    hiss(4300,1800,2,.23*v,.065,p);
    hiss(3100,920,2,.33*v,.055,{...p,at:.095});
  }
  else if (k === "musket") { hiss(9000, 240, 0.4, 1.5 * v, 0.34, { ...p, send: 0.9 }); hiss(900, 60, 0.6, 1.3 * v, 0.6, { ...p, send: 0.6 }); tone("sine", 150 * r, 34, 1.3 * v, 0.28, p); }
  else if (k === "pistol") { hiss(11000, 420, 0.5, 1.05 * v, 0.20, { ...p, send: 0.75 }); tone("sine", 210 * r, 52, 0.8 * v, 0.16, p); }
  else if (k === "shotgun") { hiss(7000, 160, 0.4, 1.8 * v, 0.45, { ...p, send: 1 }); tone("sine", 120 * r, 26, 1.6 * v, 0.4, p); }
  else if (k === "judgment") { hiss(12000, 180, 0.5, 1.6 * v, 0.6, { ...p, send: 1.2 }); tone("sine", 190, 24, 1.7 * v, 0.75, p); tone("sawtooth", 1400, 70, 0.22 * v, 0.55, { ...p, send: 1 }); tone("triangle", 523, 520, 0.16 * v, 1.3, { ...p, send: 1.4 }); tone("triangle", 784, 780, 0.12 * v, 1.5, { ...p, send: 1.4 }); }
  else if (k === "click") { hiss(6000, 1800, 3, 0.35 * v, 0.03, { type: "bandpass", ...p, send: 0.1 }); tone("square", 1900 * r, 700, 0.05 * v, 0.03, p); }
  else if (k === "ram") hiss(2600, 900, 2, 0.20 * v, 0.20, { type: "bandpass", a: 0.05, ...p, send: 0.1 });
  else if (k === "swing") hiss(700 * r, 2600, 1.4, 0.55 * v, 0.17, { type: "bandpass", a: 0.05, ...p });
  else if (k === "star") { hiss(900, 5200, 1.2, 0.5 * v, 0.3, { type: "bandpass", a: 0.05, ...p, send: 0.8 }); for (const f of [659, 988, 1319]) tone("sine", f * r, f, 0.11 * v, 0.9, { ...p, send: 1.4 }); }
  else if (k === "flesh") { hiss(1500 * r, 180, 1, 0.75 * v, 0.10, { ...p, send: 0.1 }); tone("sine", 130 * r, 48, 0.55 * v, 0.10, p); }
  else if (k === "skull") { hiss(4800, 300, 1.4, 1.0 * v, 0.13, p); tone("triangle", 330 * r, 60, 0.6 * v, 0.12, p); }
  else if (k === "thud") { hiss(420, 70, 0.8, 0.6 * v, 0.2, p); tone("sine", 80, 34, 0.7 * v, 0.2, p); }
  else if (k === "slam") { hiss(1200, 40, 0.6, 1.5 * v, 0.9, { ...p, send: 1 }); tone("sine", 70, 20, 1.8 * v, 0.8, p); }
  else if (k === "groan") { const f = 72 + Math.random() * 40, s = tone("sawtooth", f, f * 0.7, 0.0001, 1.1, p); const b = ac.createBiquadFilter(); b.type = "bandpass"; b.frequency.setValueAtTime(420, ac.currentTime); b.frequency.linearRampToValueAtTime(760, ac.currentTime + 0.5); b.Q.value = 3.5; s.disconnect(); s.connect(b); voice(b, 0.30 * v, 0.9, 0.22, pan, 0.5); }
  else if (k === "roar") { for (const f of [48, 63, 91]) { const s = tone("sawtooth", f * r, f * 0.55, 0.0001, 1.9, p), b = ac.createBiquadFilter(); b.type = "bandpass"; b.frequency.value = 300 + f * 4; b.Q.value = 1.4; s.disconnect(); s.connect(b); voice(b, 0.75 * v, 1.6, 0.16, pan, 1.1); } hiss(900, 120, 1.2, 0.6 * v, 1.5, { a: 0.1, ...p, send: 1 }); }
  else if (k === "hurt") { tone("sine", 95, 40, 0.9 * v, 0.24, p); hiss(700, 120, 0.8, 0.5 * v, 0.16, p); }
  else if (k === "warn") tone("triangle", 340, 180, 0.22 * v, 0.5, { ...p, send: 0.8 });
  else if (k === "gain") { tone("triangle", 660, 662, 0.10 * v, 0.22, { send: 0.5 }); setTimeout(() => ac && tone("triangle", 990, 992, 0.10 * v, 0.4, { send: 0.6 }), 90); }
  else if (k === "step") hiss(520 * r, 140, 0.8, 0.10 * v, 0.07, { ...p, send: 0.05 });
  else if (k === "burn") { hiss(5200, 700, 2, 0.4 * v, 0.9, { type: "bandpass", ...p, send: 0.8 }); tone("sine", 900, 140, 0.16 * v, 0.7, p); }
}
