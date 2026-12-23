// Run with node test/voice.js. The recordings next to the page and the list of them in src/assets_voice.js belong together:
// every file is as long as its list says, every recording is an MP3 of its own, the mouth moves as long as it lasts, nobody is missing.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), here = path.join(__dirname, '..');
const G = globalThis.G = { settings: { vol: .7 } }; globalThis.location = { protocol: 'http:' }; globalThis.performance = globalThis.performance || { now: () => Date.now() };
for (const f of ['assets_voice', 'voice']) (0, eval)(fs.readFileSync(path.join(here, 'src', f + '.js'), 'utf8'));
let n = 0, secs = 0; const seen = new Set();
for (const p in G.VOICES.packs) {
  const b = fs.readFileSync(path.join(here, 'voice', p + '.mp3')), L = G.VOICES.packs[p].split('\n').map(l => l.split(' ')); let at = 0; const rate = (G.VOICES.rates || {})[p] || G.VOICES.rate;
  for (const [k, len, m] of L) {
    assert(!seen.has(p + k), 'twice: ' + k); seen.add(p + k); assert(b[at] === 0xff && (b[at + 1] & 0xe0) === 0xe0, p + ' ' + k + ' begins with an MP3 frame'); at += +len; n++; secs += m.length / 25;
    assert(Math.abs(len / rate - m.length / 25) < .16, p + ' ' + k + ' mouth ' + m.length / 25 + ' s, sound ' + len / rate + ' s'); assert(/[1-9:-o]/.test(m), k + ' moves the mouth');
    const c = G.voice.clips.get(k); assert(c && c.n > 0);
  }
  assert.equal(at, b.length, p + '.mp3 is as long as its list says');
}
// one voice for every kind of person, and a story line in each of the two versions of Rios
for (const [id, t] of [['ME', 'Every time.'], ['RIOSF', 'Then it’s a good thing you’ve got me.'], ['RIOSM', 'Then it’s a good thing you’ve got me. Day one, remember?'], ['VANCE', 'So you can read.'], ['C1', 'Drop the weapon!'], ['M1', 'Watch out!'], ['F1', 'Watch out!']]) assert(G.voice.has(id, t), id + ': ' + t);
assert(G.voice.on); G.settings.voice = 0; assert(!G.voice.on); assert.equal(G.voice.play('ME', 'Every time.'), null);
console.log(n + ' recordings, ' + Math.round(secs / 60) + ' minutes of talking, all where the list says');
