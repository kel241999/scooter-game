/* audio: everything is synthesised, no sound files. Motor whine, tyre hiss, bumps, horns, barks, app chimes. */
G.audio = (function () {
  let ac = null, master, motor, motorG, hissG, sirenO, sirenG, vol = .7;
  function start() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    master = ac.createGain(); master.gain.value = vol; master.connect(ac.destination);
    motor = ac.createOscillator(); motor.type = 'sawtooth';
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    motorG = ac.createGain(); motorG.gain.value = 0; motor.connect(lp); lp.connect(motorG); motorG.connect(master); motor.start();
    const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const n = ac.createBufferSource(); n.buffer = buf; n.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = .6;
    hissG = ac.createGain(); hissG.gain.value = 0; n.connect(bp); bp.connect(hissG); hissG.connect(master); n.start();
    G.audio.noise = buf;
    sirenO = ac.createOscillator(); sirenO.type = 'sawtooth';
    const slp = ac.createBiquadFilter(); slp.type = 'lowpass'; slp.frequency.value = 1800;
    sirenG = ac.createGain(); sirenG.gain.value = 0; sirenO.connect(slp); slp.connect(sirenG); sirenG.connect(master); sirenO.start();
  }
  let grindG = null;
  function ride(v, thr, surf) {
    if (!ac) return; const S = G.player.S, off = S.mode === 'ride' && S.air; if (off) thr = 0;
    if (!grindG) { const n = ac.createBufferSource(), f = ac.createBiquadFilter(); n.buffer = G.audio.noise; n.loop = true; f.type = 'bandpass'; f.frequency.value = 2900; f.Q.value = 2.2; grindG = ac.createGain(); grindG.gain.value = 0; n.connect(f); f.connect(grindG); grindG.connect(master); n.start(); }
    grindG.gain.setTargetAtTime(S.mode === 'ride' && S.rail ? (S.rail.kind === 'curb' ? .10 : .22) : 0, ac.currentTime, .03);
    const t = ac.currentTime;
    motor.frequency.setTargetAtTime(120 + Math.abs(v) * 55 + thr * 40, t, .08);
    motorG.gain.setTargetAtTime(thr > 0 && v > .2 ? .035 + thr * .03 : Math.abs(v) > .5 ? .012 : 0, t, .1);
    hissG.gain.setTargetAtTime(off || S.rail ? 0 : Math.min(Math.abs(v) / 10, 1) * (surf === 'grass' ? .05 : .025), t, .1);
  }
  function tone(f0, f1, dur, type = 'sine', g = .2, delay = 0) {
    if (!ac) return; const t = ac.currentTime + delay, o = ac.createOscillator(), gg = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    gg.gain.setValueAtTime(g, t); gg.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(gg); gg.connect(master); o.start(t); o.stop(t + dur + .02);
  }
  function burst(dur, f, g, type = 'lowpass') {
    if (!ac) return; const t = ac.currentTime, s = ac.createBufferSource(), bp = ac.createBiquadFilter(), gg = ac.createGain();
    s.buffer = G.audio.noise; s.loopStart = Math.random(); bp.type = type; bp.frequency.value = f; gg.gain.setValueAtTime(g, t); gg.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(bp); bp.connect(gg); gg.connect(master); s.start(t, Math.random() * 1.5); s.stop(t + dur);
  }
  return {
    start, ride,
    thud(k) { tone(90, 40, .18, 'sine', .25 * Math.min(k, 1.5)); burst(.12, 500, .2 * Math.min(k, 1.5)); },
    honk(d) { const g = .18 / (1 + d / 15); tone(392, 390, .45, 'square', g); tone(330, 328, .45, 'square', g * .8); },
    bark(d, s) { const g = .25 / (1 + d / 6), f = s < .6 ? 900 : 380; tone(f, f * .6, .12, 'sawtooth', g); tone(f, f * .55, .14, 'sawtooth', g, .2); },
    chime(k) { tone(k ? 880 : 660, k ? 880 : 660, .12, 'sine', .15); tone(k ? 1320 : 990, k ? 1320 : 990, .2, 'sine', .12, .12); },
    cash() { tone(1200, 1200, .08, 'square', .06); tone(1600, 1600, .15, 'square', .06, .08); },
    setVol(v) { vol = v; if (master) master.gain.value = v; },
    gun(type, d) {
      const g = 1 / (1 + d / 14);
      if (type === 'shotgun') { burst(.32, 1300, .7 * g); tone(95, 32, .3, 'sine', .6 * g); }
      else if (type === 'ar') { burst(.08, 3200, .45 * g); tone(140, 60, .07, 'sine', .4 * g); }
      else { burst(.13, 2600, .55 * g); tone(160, 50, .1, 'sine', .45 * g); }
    },
    pop(k) { burst(.07, 1700, .22 * k, 'bandpass'); tone(210, 90, .09, 'triangle', .18 * k); },
    whoosh(k) { burst(.22, 1100, .10 * k, 'bandpass'); },
    clank() { tone(1850, 1500, .13, 'triangle', .10); tone(2630, 2300, .09, 'triangle', .06); burst(.09, 3400, .16, 'bandpass'); },
    score(n) { const k = Math.min(3, Math.floor(Math.log10(Math.max(n, 100))) - 1); for (let i = 0; i <= k; i++) tone(520 * Math.pow(1.26, i), 520 * Math.pow(1.26, i), .13, 'triangle', .09, i * .07); },
    level() { [392, 523, 659, 784].forEach((f, i) => tone(f, f, .22, 'triangle', .10, i * .09)); },
    over(b) { tone(b ? 150 : 98, b ? 74 : 40, 1.7, 'sawtooth', .16); tone(b ? 75 : 49, b ? 60 : 36, 2.3, 'sine', .34); burst(1.1, 260, .3); },
    click() { tone(2200, 1800, .03, 'square', .05); tone(1500, 1200, .04, 'square', .05, .08); },
    swing() { burst(.16, 900, .12, 'bandpass'); },
    radio() { burst(.25, 2400, .06, 'bandpass'); tone(1000, 1000, .06, 'square', .03, .3); },
    siren(d) {
      if (!ac) return; const t = ac.currentTime;
      if (d === Infinity) { sirenG.gain.setTargetAtTime(0, t, .2); return; }
      sirenO.frequency.setTargetAtTime(950 + 380 * Math.sin(t * Math.PI * .9), t, .03);
      sirenG.gain.setTargetAtTime(.07 / (1 + d / 35), t, .1);
    }
  };
})();
