/* Plays the picture-size control against made-up phones: node test/pacer.js */
const { G } = require('./stubs.js')(['gl']);
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
/* a phone: cpu = ms of game code, tri = ms that do not depend on the picture size (a tenth less for every step of thin), pix = ms at full size, cap = slowest screen beat */
function phone(name, { cpu = 5, tri = 3, pix = 6, cap = 16.67, low = .45, secs = 60, hiccup = 0 }, want) {
  const p = G.pacer(); let t = 0, lv = 1, drops = 0, sizes = 0; const last = [];
  while (t < secs * 1000) {
    const f = lv ? 1 : low, gpu = tri * f * (1 - .1 * p.thin) + pix * f * p.k * p.k, ms0 = Math.max(cpu, gpu) * (.94 + rnd() * .12);
    let ms = Math.ceil(ms0 / 16.67 - .02) * 16.67; if (ms0 > 16.67 && ms - ms0 > 4 && rnd() < .5) ms -= 16.67 * (rnd() < (ms - ms0) / 16.67 ? 1 : 0); ms = Math.max(cap, ms); if (hiccup && rnd() < hiccup) ms += 180;
    t += ms; const r = p.step(ms); if (r === 'size') sizes++; if (r === 'low' && lv) { lv = 0; drops++; p.reset(); } last.push(ms); if (last.length > 120) last.shift();
  }
  const avg = last.reduce((a, b) => a + b) / last.length, got = { k: +p.k.toFixed(2), thin: p.thin, level: lv ? 'Medium' : 'Low', fps: Math.round(1000 / avg), changes: sizes }, ok = want(got);
  console.log(ok ? 'ok  ' : 'FAIL', name, JSON.stringify(got)); if (!ok) process.exitCode = 1;
}
phone('fast phone', {}, r => r.k === 1 && r.level === 'Medium' && r.changes === 0);
phone('battery saver, 30 a second', { cap: 33.34 }, r => r.k === 1 && r.thin === 0 && r.level === 'Medium' && r.changes <= 3);
phone('a little too slow', { pix: 19 }, r => r.k < 1 && r.level === 'Medium' && r.fps >= 49);
phone('half as fast as it should be', { pix: 34, tri: 6 }, r => r.fps >= 40);
phone('just over one beat of the screen', { pix: 14, tri: 5 }, r => r.level === 'Medium' && r.k >= .8 && r.fps >= 55);
phone('very slow', { pix: 95, tri: 25 }, r => r.level === 'Low' && r.fps > 25);
phone('far too slow for anything', { pix: 260, tri: 80 }, r => r.level === 'Low');
phone('too much to draw, size is not the problem', { tri: 46, pix: 3 }, r => r.level === 'Low' && r.k >= .8 && r.fps >= 50);
phone('slow processor', { cpu: 30 }, r => r.level === 'Medium' && r.k === 1);
phone('fast with hiccups', { hiccup: .01 }, r => r.level === 'Medium' && r.k > .8);
/* it keeps what it found: started from a remembered level it does not go looking again, and a step up that was too much is left alone for a good while */
{ const ms = (p, pix, tri = 4) => { const g = Math.max(5, (tri * (1 - .1 * p.thin) + pix * p.k * p.k) * (.97 + rnd() * .06)); return Math.max(16.67, Math.ceil(g / 16.67 - .02) * 16.67); };
  const run = (p, secs, pix) => { let t = 0, ch = 0, late = 0, n = 0, big = 0; while (t < secs * 1000) { const k = p.k, d = ms(p, pix); p.step(d); t += d; n++; if (d > 20) late++; if (p.k !== k) { ch++; big = Math.max(big, Math.abs(p.k - k)); } } return { ch, late: 100 * late / n, big }; };
  const p = G.pacer(), first = run(p, 90, 17), k = p.k, thin = p.thin, q = G.pacer(); q.reset(k, thin); const again = run(q, 90, 17), ok1 = q.k >= .8 && again.ch <= 2 && again.big <= .09 && again.late < 1.5;
  console.log(ok1 ? 'ok  ' : 'FAIL', 'the second ride starts where the first one ended', JSON.stringify({ k: +k.toFixed(2), thin, first, again })); if (!ok1) process.exitCode = 1;
  const r = G.pacer(); run(r, 30, 17); const long = run(r, 600, 17), ok2 = long.ch <= 12 && long.big <= .09 && long.late < 1.5; console.log(ok2 ? 'ok  ' : 'FAIL', 'ten minutes on the same phone: it stays put', JSON.stringify(long)); if (!ok2) process.exitCode = 1; }
