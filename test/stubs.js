/* Loads the game's modules without a screen: every drawing call is a stand-in, everything else is the real code. */
const fs = require('fs'), vm = require('vm');
module.exports = files => {
  const elements = {}, node = () => ({ classList: { add() { }, remove() { }, toggle() { } }, appendChild() { }, children: [], style: {} });
  const document = { body: node(), getElementById: id => elements[id] ??= node(), createElement: node };
  const ctx = vm.createContext({ document, window: {}, setTimeout() { }, clearTimeout() { }, performance, console, innerWidth: 844, innerHeight: 390, localStorage: { getItem() { return null; }, setItem() { } } });
  const run = f => vm.runInContext(fs.readFileSync(__dirname + '/../src/' + f + '.js', 'utf8'), ctx, { filename: f + '.js' });
  run('core'); const G = ctx.window.G, uv = Object.assign([0, 0, 1, 1], { ratio: 1 });
  G.tex = { UV: new Proxy({}, { get: () => uv }) }; G.detail = { UV: new Proxy({}, { get: () => uv }) };
  files.forEach(run); return { G, ctx, document, elements, node, run };
};
