/* Loads the game's modules without a screen: every drawing call is a stand-in, everything else is the real code. */
const fs = require('fs'), vm = require('vm');
module.exports = files => {
  const elements = {}, node = () => ({ classList: { add() { }, remove() { }, toggle() { } }, appendChild() { }, children: [], style: {}, firstChild: { style: {} } });
  const store = new Map(), document = { body: node(), getElementById: id => elements[id] ??= node(), createElement: node };
  const ctx = vm.createContext({ document, window: {}, setTimeout() { }, clearTimeout() { }, performance, console, innerWidth: 844, innerHeight: 390, localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } });
  const run = f => vm.runInContext(fs.readFileSync(__dirname + '/../src/' + f + '.js', 'utf8'), ctx, { filename: f + '.js' });
  run('core'); const G = ctx.window.G; run('tex');
  G.ART = { uv: () => ({ p: 0, a: 1, uv: [0, 0, 1, 1] }), reg: {} }; G.GOODS = { side: () => '#888888' }; G.PEOPLE = { n: 0, draw() { this.n++; return { hand: [0, 1, 0] }; }, randomLook: () => ({}) }; G.SCOOT = { draw() { } };
  G.R = { mesh: b => ({ r: 1 }), inView: () => true, frame() { } };
  const plain = { on: false, busy: false, scene: null, fade: 0, solids: [], target: () => null, action: () => null, tick() { }, draw() { }, hud() { }, lost: () => false, blips: () => [], view: () => null, say() { }, extras: () => [] }; G.mission = plain;
  files.forEach(run); return { G, ctx, document, elements, node, run, store };
};
