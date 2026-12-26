/* audio: everything is synthesised, no sound files. Motor whine, tyre hiss, bumps, horns, barks, app chimes. */
G.audio = (function () {
  let ac = null, master, motor, motorG, hissG, sirenO, sirenG, vol = .7, dk = 1, scrT = 0;
  function start() {
    if (ac) { if (ac.state !== 'running') ac.resume(); return; }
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
  let grindG = null, rainG = null, fireG = null;
  /* a filtered loop of the noise, silent until its gain is raised */
  function loop(type, f, q) { const n = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = G.audio.noise; n.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; n.connect(b); b.connect(g); g.connect(master); n.start(); return g; }
  function ride(v, thr, surf) {
    if (!ac) return; const S = G.player.S, on = S.mode === 'ride' && surf !== 'walk', off = on && S.air; if (off) thr = 0;
    if (!grindG) grindG = loop('bandpass', 2900, 2.2);
    const t = ac.currentTime;
    motor.frequency.setTargetAtTime(120 + Math.abs(v) * 55 + thr * 40, t, .08);
    motorG.gain.setTargetAtTime(thr > 0 && v > .2 ? .035 + thr * .03 : Math.abs(v) > .5 ? .012 : 0, t, .1);
    grindG.gain.setTargetAtTime(on && S.rail ? (S.rail.kind === 'curb' ? .10 : .22) * Math.min(1, .35 + Math.abs(v) / 9) : 0, t, .03);
    hissG.gain.setTargetAtTime(off || (on && S.rail) ? 0 : Math.min(Math.abs(v) / 10, 1) * (surf === 'grass' ? .05 : .025) * (1 + (G.wet || 0)), t, .1);
  }
  function tone(f0, f1, dur, type = 'sine', g = .2, delay = 0) {
    if (!ac) return; const t = ac.currentTime + delay, o = ac.createOscillator(), gg = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    gg.gain.setValueAtTime(g, t); gg.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(gg); gg.connect(master); o.start(t); o.stop(t + dur + .02);
  }
  function burst(dur, f, g, type = 'lowpass') {
    if (!ac) return; const t = ac.currentTime, s = ac.createBufferSource(), bp = ac.createBiquadFilter(), gg = ac.createGain();
    s.buffer = G.audio.noise; s.loop = true; bp.type = type; bp.frequency.value = f; gg.gain.setValueAtTime(g, t); gg.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(bp); bp.connect(gg); gg.connect(master); s.start(t, Math.random() * 1.5); s.stop(t + dur);
  }
  /* what comes back off the buildings after a shot */
  function echo(dur, g, k) { if (!ac) return; const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), a = ac.createGain(); s.buffer = G.audio.noise; s.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(240, t + dur); a.gain.setValueAtTime(.0001, t); a.gain.linearRampToValueAtTime(g * k, t + .05); a.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(f); f.connect(a); a.connect(master); s.start(t, Math.random() * 1.2); s.stop(t + dur + .02); }
  /* something blows up d metres away: the crack, a deep thump that drops, a long rolling tail and bits coming down. The sound needs time to get here */
  function boom(d, k = 1) {
    if (!ac) return; const t = ac.currentTime + Math.min(1.2, d / 343), g = Math.min(1.25, .35 + k) / (1 + d / 28), dull = Math.max(260, 7000 / (1 + d / 16)), bus = ac.createGain(), lp = ac.createBiquadFilter(), sh = ac.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) cv[i] = Math.tanh((i - 128) / 128 * 2.6); sh.curve = cv;
    lp.type = 'lowpass'; lp.frequency.value = dull; bus.gain.value = Math.min(1, g * 1.1); lp.connect(sh); sh.connect(bus); bus.connect(master);
    const noiseAt = (at, dur, f0, f1, a, type = 'lowpass') => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), e = ac.createGain(); s.buffer = G.audio.noise; s.loop = true; f.type = type; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + dur); e.gain.setValueAtTime(.0001, at); e.gain.linearRampToValueAtTime(a, at + .006); e.gain.exponentialRampToValueAtTime(.0008, at + dur); s.connect(f); f.connect(e); e.connect(lp); s.start(at, Math.random() * 1.4); s.stop(at + dur + .02); };
    const sub = (at, f0, f1, dur, a) => { const o = ac.createOscillator(), e = ac.createGain(); o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + dur * .7); e.gain.setValueAtTime(.0001, at); e.gain.linearRampToValueAtTime(a, at + .008); e.gain.exponentialRampToValueAtTime(.0008, at + dur); o.connect(e); e.connect(lp); o.start(at); o.stop(at + dur + .02); };
    noiseAt(t, .07, 8000, 2500, .9, 'highpass'); noiseAt(t, .55, 5200, 240, 1.3); sub(t, 118, 27, 1.05, 1.25); sub(t + .012, 62, 24, 1.6, .7); noiseAt(t + .05, 2.6 + k, 900, 70, .55); noiseAt(t + .22, 3.4, 380, 60, .30);
    for (let i = 0; i < 9; i++) { const at = t + .45 + Math.random() * 1.7; noiseAt(at, .05 + Math.random() * .08, 2600 + Math.random() * 3000, 900, .10 + Math.random() * .12, 'bandpass'); }
  }
  return {
    start, ride, boom,
    /* a burning wreck: a low roar with crackles. d Infinity: none */
    fire(d) { if (!ac || (d === Infinity && !fireG)) return; if (!fireG) { fireG = loop('lowpass', 420, .5); } const k = d === Infinity ? 0 : .20 / (1 + d / 7); fireG.gain.setTargetAtTime(k, ac.currentTime, .25); if (k > .012 && Math.random() < .10) burst(.02 + Math.random() * .03, 1800 + Math.random() * 3800, k * (.3 + Math.random() * .9), 'bandpass'); },
    ignite(d) { const g = 1 / (1 + d / 14); burst(.7, 700, .34 * g); tone(90, 46, .5, 'sine', .22 * g); },
    alarm(d) { const g = .10 / (1 + d / 12); tone(980, 980, .13, 'square', g); tone(740, 740, .13, 'square', g, .15); },
    rocket() { burst(.10, 5200, .5, 'highpass'); burst(.85, 1500, .55, 'bandpass'); tone(140, 48, .35, 'sine', .6); tone(420, 1150, .9, 'sawtooth', .035); echo(.8, .16, 1); },
    tink(d) { const g = 1 / (1 + d / 9); tone(2300, 2050, .05, 'triangle', .12 * g); tone(3900, 3600, .07, 'sine', .05 * g); burst(.03, 4200, .10 * g, 'bandpass'); },
    splash(d, k = 1) { const g = k / (1 + d / 12); burst(.35 + .3 * k, 1500, .22 * g, 'bandpass'); burst(.8 * k, 600, .16 * g); tone(190, 70, .22, 'sine', .10 * g); },
    pin() { tone(3100, 2600, .03, 'square', .035); tone(4200, 4000, .09, 'sine', .035, .02); },
    /* ears ringing after one goes off right next to you */
    ring() { tone(3650, 3600, 2.6, 'sine', .035, .15); tone(5230, 5200, 1.8, 'sine', .014, .15); }, get ctx() { return ac; }, get out() { return master; },
    static() { burst(.34, 2600, .10, 'bandpass'); },
    rain(k) { if (!ac) return; if (!rainG) rainG = loop('lowpass', 1500, .4); rainG.gain.setTargetAtTime(k * .075, ac.currentTime, .6); },
    pop(k) { burst(.07, 1700, .22 * k, 'bandpass'); tone(210, 90, .09, 'triangle', .18 * k); },
    whoosh(k) { burst(.22, 1100, .10 * k, 'bandpass'); },
    score(n) { const k = Math.min(3, Math.floor(Math.log10(Math.max(n, 100))) - 1); for (let i = 0; i <= k; i++) tone(520 * Math.pow(1.26, i), 520 * Math.pow(1.26, i), .13, 'triangle', .09, i * .07); },
    level() { [392, 523, 659, 784].forEach((f, i) => tone(f, f, .22, 'triangle', .10, i * .09)); },
    drill() { burst(.14, 3100, .10, 'bandpass'); tone(176 + Math.random() * 14, 168, .14, 'sawtooth', .05); },
    passed() { [[207.65, 311.13, 415.3], [233.08, 349.23, 466.16], [130.81, 261.63, 392, 523.25, 783.99]].forEach((c, i) => c.forEach(f => tone(f, f, i < 2 ? .36 : 2.1, 'sawtooth', i < 2 ? .042 : .036, i * .31))); [1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone(f, f, .7, 'triangle', .055, .66 + i * .10)); tone(65.4, 65.4, 1.9, 'sine', .30, .62); tone(103.8, 103.8, .4, 'sine', .22); tone(116.5, 116.5, .4, 'sine', .22, .31); },
    over(b) { tone(b ? 150 : 98, b ? 74 : 40, 1.7, 'sawtooth', .16); tone(b ? 75 : 49, b ? 60 : 36, 2.3, 'sine', .34); burst(1.1, 260, .3); },
    vest(k) { tone(230, 80, .08, 'triangle', .22 * k); burst(.045, 1900, .13 * k); },
    thud(k) { tone(90, 40, .18, 'sine', .25 * Math.min(k, 1.5)); burst(.12, 500, .2 * Math.min(k, 1.5)); },
    honk(d) { const g = .18 / (1 + d / 15); tone(392, 390, .45, 'square', g); tone(330, 328, .45, 'square', g * .8); },
    bark(d, s) { const g = .25 / (1 + d / 6), f = s < .6 ? 900 : 380; tone(f, f * .6, .12, 'sawtooth', g); tone(f, f * .55, .14, 'sawtooth', g, .2); },
    chime(k) { tone(k ? 880 : 660, k ? 880 : 660, .12, 'sine', .15); tone(k ? 1320 : 990, k ? 1320 : 990, .2, 'sine', .12, .12); },
    cash() { tone(1200, 1200, .08, 'square', .06); tone(1600, 1600, .15, 'square', .06, .08); },
    setVol(v) { vol = v; if (master) master.gain.value = v * dk; },
    /* everything but the voices, quieter for a moment */
    duck(k) { dk = k; if (master) master.gain.setTargetAtTime(vol * k, ac.currentTime, k < 1 ? .07 : .35); },
    gun(type, d) {
      const g = 1 / (1 + d / 14), far = Math.min(1, d / 45), big = type === 'shotgun' || type === 'revolver' || type === 'scout' || type === 'sniper'; echo(big ? .95 : type === 'smg' ? .28 : .55, big ? .20 : type === 'smg' ? .05 : .10, 1 / (1 + d / 40)); if (far < .5) burst(.018, 6200, .30 * g, 'highpass');
      if (type === 'shotgun') { burst(.32, 1300, .7 * g); tone(95, 32, .3, 'sine', .6 * g); }
      else if (type === 'sniper') { burst(.05, 7000, .7 * g, 'highpass'); burst(.42, 1500, .95 * g); burst(1.1, 420, .34 * g); tone(118, 26, .42, 'sine', .9 * g); echo(1.9, .30, 1 / (1 + d / 70)); }
      else if (type === 'revolver' || type === 'scout') { burst(.21,1900,.63*g); tone(112,38,.22,'sine',.65*g); tone(82,30,.13,'sine',.2*g,.14); }
      else if (type === 'smg') { burst(.055,3700,.35*g); tone(185,76,.055,'triangle',.36*g); }
      else if (type === 'ar') { burst(.08, 3200, .45 * g); tone(140, 60, .07, 'sine', .4 * g); }
      else { burst(.13, 2600, .55 * g); tone(160, 50, .1, 'sine', .45 * g); }
    },
    click() { tone(2200, 1800, .03, 'square', .05); tone(1500, 1200, .04, 'square', .05, .08); },
    /* aiming: the gun comes up, the lock takes hold, a round lands (0 body, 1 head, 2 down), an empty gun, a reload, a near miss */
    raise() { burst(.09, 2600, .05, 'bandpass'); tone(420, 300, .05, 'square', .018); },
    lock() { tone(1250, 1250, .035, 'square', .035); tone(1700, 1700, .05, 'square', .03, .045); },
    mark(k) { if (k === 1) { tone(2350, 2350, .10, 'triangle', .16); tone(3520, 3500, .16, 'sine', .08, .015); } else if (k === 2) { tone(980, 960, .07, 'triangle', .15); tone(620, 600, .16, 'triangle', .13, .07); } else tone(1550, 1420, .045, 'triangle', .12); },
    dry() { tone(1900, 1500, .025, 'square', .06); burst(.03, 3800, .05, 'bandpass'); },
    reload(t) { const n = (at, f, g) => { if (!ac) return; setTimeout(() => { burst(.05, f, g, 'bandpass'); tone(f * .5, f * .32, .04, 'square', g * .35); }, at * 1000); }; n(.10, 2300, .13); n(t * .55, 1700, .16); n(t * .86, 3000, .17); },
    zip() { if (!ac) return; burst(.09, 4200 + Math.random() * 2200, .10, 'bandpass'); tone(2600, 700, .10, 'sine', .035); },
    glass() { burst(.05, 7000, .32, 'highpass'); burst(.30, 5200, .16, 'highpass'); for (let k = 0; k < 6; k++) tone(2600 + Math.random() * 3600, 2200 + Math.random() * 2600, .10 + Math.random() * .12, 'sine', .035, .03 + k * .045); },
    door() { burst(.05, 1500, .10, 'bandpass'); tone(130, 70, .14, 'sine', .20, .03); burst(.10, 420, .16); },
    /* a fist that lands: the weight of it, the slap of skin or the dull knock on a jacket, and a little crack on top */
    punch(k, z) { const v = .9 + Math.random() * .2; tone(150 * v, 42, .13, 'sine', .42 * Math.min(1.4, k)); burst(.055, (z === 'head' ? 1900 : 900) * v, .42 * k, 'bandpass'); burst(.022, 3600 * v, .20 * k, 'highpass'); if (k > 1.05) { tone(74, 31, .26, 'sine', .34 * k); burst(.16, 320, .26 * k); } },
    parry() { burst(.03, 2600, .4, 'bandpass'); tone(240, 90, .10, 'triangle', .25); tone(660, 990, .22, 'sine', .07, .02); },
    swing() { burst(.16, 900, .12, 'bandpass'); },
    /* riding and tricks */
    land(k) { tone(120, 48, .16, 'sine', .24 * k); burst(.10, 700, .22 * k); },
    clank() { tone(1900, 1500, .10, 'triangle', .09); tone(2700, 2300, .16, 'sine', .05, .01); burst(.05, 5200, .09, 'highpass'); },
    crash(k) { burst(.38, 900, .42 * k); tone(150, 38, .30, 'sine', .34 * k); tone(620, 240, .16, 'square', .04 * k, .05); burst(.12, 4200, .12 * k, 'highpass'); },
    boost(k = 1) { burst(.50, 1700, .13 * k, 'bandpass'); tone(220, 640, .42, 'sawtooth', .05 * k); },
    skid() { burst(.34, 2600, .11, 'bandpass'); },
    step(v) { burst(.045, 520, .04 + Math.min(Math.abs(v), 6) * .012); },
    scrape(metal) { if (!ac || ac.currentTime < scrT) return; scrT = ac.currentTime + .07; burst(.10, metal ? 4600 : 2200, metal ? .055 : .035, 'bandpass'); },
    tick(m) { tone(600 + m * 70, 720 + m * 84, .07, 'triangle', .07); },
    bank() { tone(660, 660, .10, 'triangle', .09); tone(880, 880, .10, 'triangle', .09, .07); tone(1320, 1320, .22, 'triangle', .09, .14); },
    thunder(d) { burst(1.9, 170, .34 / (1 + d * .25)); tone(55, 28, 1.5, 'sine', .20 / (1 + d * .25)); },
    radio() { burst(.25, 2400, .06, 'bandpass'); tone(1000, 1000, .06, 'square', .03, .3); },
    siren(d) {
      if (!ac) return; const t = ac.currentTime;
      if (d === Infinity) { sirenG.gain.setTargetAtTime(0, t, .2); return; }
      sirenO.frequency.setTargetAtTime(950 + 380 * Math.sin(t * Math.PI * .9), t, .03);
      sirenG.gain.setTargetAtTime(.07 / (1 + d / 35), t, .1);
    }
  };
})();
