// Run with node test/story.js [first] [last] [-v]. A bot plays every story mission from the first line to the last, without pictures:
// it goes where the arrow points, presses the button that comes up, fights whoever is against it and answers the questions.
const assert = require('node:assert/strict');
const args = process.argv.slice(2), loud = args.includes('-v'), nums = args.filter(a => /^\d+$/.test(a)).map(Number);
const { G, document, elements } = require('./stubs.js')(['sky', 'kit', 'city', 'nav', 'rooms', 'tricks', 'player', 'traffic', 'peds', 'aim', 'boom', 'combat', 'runnr', 'lick', 'life', 'shift', 'inside', 'places', 'living', 'mission', 'chapters']);
const P = G.player.S, B = G.combat, R = G.runnr, MI = G.mission, C = G.city, dt = 1 / 60, hyp = Math.hypot, idle = () => ({ gas: 0, brake: 0, steer: 0, mx: 0, my: 0, run: false, act: false });
const on = new Set(); document.body.classList = { add: c => on.add(c), remove: c => on.delete(c), toggle() { } };
const node = () => ({ classList: { add() { }, remove() { }, toggle() { } }, appendChild() { }, append() { }, children: [], style: {}, dataset: {}, firstChild: { style: {} }, querySelector: node, querySelectorAll: () => [], close() { this.open = false; }, showModal() { }, set innerHTML(v) { this.h = v; }, get innerHTML() { return this.h || ''; } }); document.createElement = node; document.getElementById = id => elements[id] ??= node();
G.models = { cars: new Proxy({}, { get: (t, k) => t[k] || (t[k] = { L: 4.6, W: 1.9, wr: .33, zf: 1.4, zr: -1.3, wx: .8, rims: [{ near: {}, far: {}, hub: {} }] }) }), fx: {}, randomLook: () => ({ s: 1, sty: .3, skin: [.1, .1, .1], shirt: [0, 0, 0] }) }; const toasts = []; G.CARS = G.CARS || {};
Object.assign(G, { extraSolids: () => MI.solids.concat(G.boom.solids), input: idle(), look: {}, settings: { lock: 1 }, simT: 0, clockMs: 0, on() { }, emit() { }, cam: { yaw: 0, base: 0, eye: [0, 0, 0] }, hud: { toast: m => toasts.push(m), bubble() { }, outcome() { }, togglePhone() { }, banner() { }, level() { }, trick() { }, combo() { } }, audio: new Proxy({}, { get: () => () => { } }), save: () => true });
C.build(); C.raycast = (...a) => a[0] < -1500 ? G.inside.raycast(...a) : null; B.init(); B.fighters.length = 0; G.traffic.spawn(20, 2); G.slot = 1; R.st.story = 2; R.st.done = 1; MI.auto.on = true;

/* one step of the game, the way main.js does it */
function step() {
  const hour = R.hour(), out = B.st.outcome; if (out) B.overStep(dt); G.simT += dt; if (MI.busy) { MI.tick(dt); return; }
  if (G.inside.on) { if (!out) G.player.update(dt, G.input); if (G.inside.on) { G.inside.step(dt); B.update(dt); G.boom.update(dt); } MI.tick(dt); return; }
  if (!out) { if (!G.lick.open) G.player.update(dt, G.input); G.lick.outside(dt); } G.traffic.update(dt); B.update(dt); G.boom.update(dt); R.update(dt); MI.tick(dt); G.story.tick(dt);
}
const { bot, button, press } = require('./bot.js').BOT(G);
/* everything that is said, to see at the end that all of it has been recorded */
const heard = new Set(); G.voice = { play(id, t) { heard.add(id + '|' + t); return null; }, bark: () => null, of: () => null, has: () => false, hush() { }, stop() { }, clear() { }, want() { }, waiting: () => false };
const LIST = G.story.LIST, D = () => G.story.data();
/* play one from the marker to the end */
function play(i, pick) {
  const q = LIST[i], log = []; MI.auto.pick = pick; toasts.length = 0; let n = 0; const t0 = Date.now(); assert.equal(D().m, i); Object.assign(P, { mode: 'ride', fall: 0, inj: 0, perch: null, pose: null }); B.st.heat = 0; B.st.wanted = false; B.fighters.length = 0;
  { let k = 0; while (D().told !== q.id && k++ < 60 * 40) step(); assert.equal(D().told, q.id, 'the phone rings for ' + q.name); assert(G.runnr.target() && G.runnr.target().label === q.name, 'it is on the map'); }
  const s = q.spot(); if (q.inside) { P.mode = 'walk'; P.x = s.x; P.z = s.z; P.v = 0; G.places.enter(G.places.near()); assert(G.inside.on, 'in'); P.x = G.inside.X0; P.z = 1.2; G.inside.on.t = 9; const b = G.inside.action(); assert(b && /TALK/.test(b.label), JSON.stringify(b)); b.run(); } else { P.mode = q.far ? 'ride' : 'walk'; P.x = s.x; P.z = s.z + 1; P.v = 0; const b = button(); assert(b, 'a button for ' + q.name); if (loud) console.log('  ', b.label); b.run(); }
  assert(MI.on, q.name + ' starts'); let st = -1, tries = 0, at = '';
  for (n = 0; MI.on && n < 60 * 60 * 14; n++) {
    if (MI.cur.i !== st) { st = MI.cur.i; if (loud) console.log('   stage', st, 'at', P.x.toFixed(0), P.z.toFixed(0), 't', (n / 60).toFixed(0)); }
    const g = MI.wants, lab = g ? g.label : '-'; if (lab !== at) { at = lab; if (loud) console.log('     >', lab, (n / 60).toFixed(0) + ' s'); }
    bot(); press();
    step(); if (MI.over) { log.push(MI.over.why); if (loud) console.log('     FAILED:', MI.over.why); if (++tries > 6) throw Error(q.name + ' keeps failing: ' + log.join(' | ') + ' at ' + at); MI.over.go(true); }
  }
  assert(!MI.on, q.name + ' ends (stuck at "' + at + '", stage ' + st + ', ' + P.x.toFixed(0) + ',' + P.z.toFixed(0) + ')'); assert.equal(D().m, i + 1, q.name + ' counts'); assert(!on.has('scene') && !on.has('onjob') && !on.has('dark'), [...on].join()); assert(!P.perch && !P.pose); assert(!G.SKY.W.fixed);
  if (G.inside.on) G.inside.close(); console.log((i + 1 + '. ' + q.name).padEnd(20), (n / 60).toFixed(0).padStart(4) + ' s', log.length ? 'after ' + log.join(' | ') : '', '$' + Math.round(R.st.cash), 'debt', D().debt); return n / 60;
}
module.exports = { G, play, step, bot, press };
if (require.main === module) {
  // nothing before the first delivery, nothing while it is paused, and what the two endings of the old story paid keeps paying
  { const S = G.story; R.st.story = 1; assert.equal(S.target(), null); R.st.story = 0; R.st.done = 0; assert.equal(S.target(), null); R.st.story = 2; R.st.done = 1; G.slot = 0; assert.equal(S.target(), null); G.slot = 1; assert.equal(S.target().label, 'Day One'); S.toggle(); assert.equal(S.target(), null); S.toggle(); assert(S.target());
    G.living.state.campaign = { ending: 'coop' }; assert.deepEqual([S.bonus('coop'), S.bonus('solo')], [3, 0]); G.living.state.campaign = { ending: 'solo' }; assert.deepEqual([S.bonus('coop'), S.bonus('solo')], [0, 10]); delete G.living.state.campaign;
    R.st.order = { stage: 'pickup' }; assert.equal(S.post(), null); R.st.order = null;
    // going wrong: money, guns and the time of day are what they were when that part began. Playing one again changes nothing
    Object.assign(P, { mode: 'walk', x: 94, z: 105, v: 0 }); R.st.cash = 77; B.give('pistol', 30, true); const ammo = B.inv.ammo.pistol; MI.auto.pick = 0; D().m = 1; const due = R.st.bills.map(b => b.due - R.st.t); S.start(1); for (let i = 0; i < 90; i++) step(); R.st.cash = 5; B.inv.ammo.pistol = 0; MI.M.fail('Test.'); step(); assert(MI.over); MI.over.go(true); assert.equal(R.st.cash, 77); assert.equal(B.inv.ammo.pistol, ammo); assert.equal(MI.cur.i, 0);
    MI.M.fail('Test.'); step(); MI.over.go(false); assert(!MI.on && !MI.over); assert.equal(D().m, 1); assert.deepEqual(R.st.bills.map(b => Math.abs(b.due - R.st.t)).map((v, i) => Math.abs(v - due[i]) < 200), R.st.bills.map(() => true));
    const was = JSON.stringify(D()), cash = R.st.cash; Object.assign(P, { x: 230, z: 181 }); MI.auto.pick = 1; assert(S.start(0, true)); assert(S.replaying); for (let n = 0; MI.on && n < 60 * 400; n++) { bot(); press(); step(); if (MI.over) MI.over.go(true); } assert(!MI.on); assert.equal(JSON.stringify(D()), was, 'a replay leaves the story alone'); assert.equal(R.st.cash, cash); assert(!S.replaying); G.living.state.story = null; console.log('Pausing, failing, starting over, playing again and old careers passed'); }
  const a = nums[0] != null ? nums[0] : 0, b = nums[1] != null ? nums[1] : LIST.length - 1, picks = nums[2] != null ? [nums[2]] : [0, 1, 2];
  for (const pick of picks) { G.living.state.story = null; const d = D(); d.m = a; if (a > 0) { d.her = pick === 0; d.end0 = ['legit', 'street', 'both'][pick]; } R.st.cash = 60; console.log('--- answer ' + (pick + 1)); for (let i = a; i <= b; i++) play(i, pick); if (b === LIST.length - 1) { assert.equal(D().end, ['legit', 'street', 'both'][pick]); assert.equal(G.story.target(), null); assert.deepEqual([G.story.bonus('coop'), G.story.bonus('solo')], [[3, 0], [0, 10], [2, 6]][pick]); } }
  { const V = require('node:fs').readFileSync(__dirname + '/../src/assets_voice.js', 'utf8'), all = new Set([...V.matchAll(/(?:"|\\n)([0-9a-z]{4,7}) \d+ /g)].map(m => m[1])), key = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); }, no = [...heard].filter(h => !all.has(key(h))); if (all.size) assert.deepEqual(no, [], 'nobody has recorded this'); console.log(heard.size + ' different lines were said' + (all.size ? ', all of them recorded' : '')); }
  console.log('Every mission can be played to the end');
}
