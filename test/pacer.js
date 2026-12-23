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
