/* every line somebody says, with every way a condition in the script can turn out. Read from the source, not from a list.
   node --expose-internals tools/voice/lines.js > lines.json
   Story lines come from src/chapters.js and belong to a mission, what is shouted on the street comes from the speech bubbles. */
const { parse } = require('internal/deps/acorn/acorn/dist/acorn'), fs = require('fs'), SRC = require('path').join(__dirname, '../../src/');
let src, ast, FILE; const open = f => { FILE = f; src = fs.readFileSync(SRC + f + '.js', 'utf8'); ast = parse(src, { ecmaVersion: 'latest', locations: true }); }; open('chapters');
const text = n => src.slice(n.start, n.end), odd = [], out = new Map();
let HER = null;
/* all strings an expression can be. her(): only the side we are on */
function all(n) {
  if (!n) return [];
  switch (n.type) {
    case 'Literal': return typeof n.value === 'string' ? [n.value] : typeof n.value === 'number' ? [String(n.value)] : [];
    case 'TemplateLiteral': { let r = ['']; n.quasis.forEach((q, i) => { r = r.map(s => s + q.value.cooked); if (n.expressions[i]) { const e = all(n.expressions[i]); if (!e.length) odd.push([n.loc.start.line, text(n)]); r = r.flatMap(s => (e.length ? e : ['{?}']).map(x => s + x)); } }); return r; }
    case 'ConditionalExpression': { const t = text(n.test); if (t === 'her()') return all(HER ? n.consequent : n.alternate); if (t === '!her()') return all(HER ? n.alternate : n.consequent); return [...all(n.consequent), ...all(n.alternate)]; }
    case 'BinaryExpression': if (n.operator === '+') { const a = all(n.left), b = all(n.right); if (!a.length || !b.length) odd.push([n.loc.start.line, text(n)]); return (a.length ? a : ['{?}']).flatMap(x => (b.length ? b : ['{?}']).map(y => x + y)); } return [];
    case 'LogicalExpression': return [...all(n.left), ...all(n.right)];
    case 'CallExpression': { const t = text(n); if (t === 'he()') return [HER ? 'she' : 'he']; if (t === 'him()') return [HER ? 'her' : 'him']; if (t === 'He()') return [HER ? 'She' : 'He']; return []; }
    case 'ParenthesizedExpression': return all(n.expression);
    case 'MemberExpression': { if (!n.computed) return []; let a = n.object; if (a.type === 'Identifier') { const c = VARS.filter(v => v.name === a.name && v.at < n.start).pop(); a = c && c.init; } return a && a.type === 'ArrayExpression' ? a.elements.flatMap(all) : []; }
  } return [];
}
const VARS = [], vars = n => (function v(n) { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) return n.forEach(v); if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && n.init) VARS.push({ name: n.id.name, init: n.init, at: n.start }); for (const k in n) if (k !== 'loc') v(n[k]); })(n); vars(ast.body);
const NOT = /^(KID|R1|R2|G1|G2)$/;   // names in a list, not something that is said
const WHO = /^@?(ME|RIOS|VANCE|MINA|TRE|KASH|DEE|BELL|PIKE|KID|BARBER|PASTOR|CLERK|HALL|JUNE|OLD|[A-Z][A-Z0-9_]{1,9})$/;
function add(who, e, line, far) {
  if (/^R\d$/.test(who)) return; const v = all(e); if (!v.length) { odd.push([line, who + ': ' + text(e).slice(0, 160)]); return; }
  for (const s of v) { if (!s || NOT.test(s)) continue; let w = who.replace('@', ''); if (w === 'RIOS') w = HER ? 'RIOSF' : 'RIOSM'; const k = w + '|' + s; const o = out.get(k) || { v: w, text: s, line, far: false, near: false, file: FILE }; if (far) o.far = true; else o.near = true; out.set(k, o); }
}
function walk(n) {
  if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { n.forEach(walk); return; } if (!n.type) return;
  if (n.type === 'ConditionalExpression' && /^!?her\(\)$/.test(text(n.test))) { const pos = text(n.test) === 'her()'; walk(HER === pos ? n.consequent : n.alternate); return; }
  if (n.type === 'ArrayExpression' && n.elements.length >= 2 && n.elements[0] && n.elements[0].type === 'Literal' && typeof n.elements[0].value === 'string' && WHO.test(n.elements[0].value) && n.elements[1] && !(n.elements[1].type === 'Literal' && typeof n.elements[1].value !== 'string')) add(n.elements[0].value, n.elements[1], n.loc.start.line, n.elements[0].value[0] === '@');
  if (n.type === 'ArrayExpression' && n.elements.length >= 4 && n.elements[1] && n.elements[1].type === 'Literal' && typeof n.elements[1].value === 'string' && WHO.test(n.elements[1].value) && n.elements[3] && n.elements[3].type === 'Literal' && typeof n.elements[3].value === 'string') add(n.elements[1].value, n.elements[3], n.loc.start.line, false);   // [where, who, name, what they say at the door]
  if (n.type === 'CallExpression' && /(\.line|\.say|^say|^line)$/.test(text(n.callee)) && n.arguments.length >= 2 && n.arguments[0].type === 'Literal') add(n.arguments[0].value, n.arguments[1], n.loc.start.line, false);
  if (n.type === 'CallExpression' && text(n.callee) === 'snap' && n.arguments[1] && n.arguments[1].type === 'ArrayExpression') for (const e of n.arguments[1].elements) if (e && e.elements && e.elements[4]) add('RIOS', e.elements[4], n.loc.start.line, false);
  for (const k in n) if (k !== 'loc' && k !== 'start' && k !== 'end') walk(n[k]);
}
for (HER of [true, false]) walk(ast.body);
const MIS = []; (function f(n) { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) return n.forEach(f); if (n.type === 'VariableDeclarator' && n.id.name === 'LIST') for (const e of n.init.elements) { const id = e.properties.find(q => q.key.name === 'id').value.value; MIS.push([e.loc.start.line, e.loc.end.line, id]); } for (const k in n) if (k !== 'loc') f(n[k]); })(ast.body);
const last = MIS[MIS.length - 1][2], where = l => { const m = MIS.find(m => l >= m[0] && l <= m[1]); return m ? m[2] : l < 460 && l > 440 ? 'record' : l >= 460 && l <= 465 ? 'record' : last; };
for (const o of out.values()) o.pack = where(o.line);
/* races, the kid, Dee and the corner: all in one pack. What the story already has is not said again there, but recorded again: packs are loaded one at a time */
if (fs.existsSync(SRC + 'side.js')) { const story = new Map(out); out.clear(); VARS.length = 0; open('side'); vars(ast.body); for (HER of [true, false]) walk(ast.body); for (const [k, o] of out) { o.pack = 'side'; o.line += 1e5; story.set('side' + k, o); } out.clear(); for (const [k, o] of story) out.set(k, o); }
const L = [...out.values()].sort((a, b) => a.line - b.line); process.stderr.write(L.length + ' lines, ' + L.reduce((s, o) => s + o.text.length, 0) + ' letters\nodd:\n' + [...new Set(odd.map(o => o.join(': ')))].join('\n') + '\n');
const by = {}; for (const o of L) by[o.v] = (by[o.v] || 0) + 1; process.stderr.write(JSON.stringify(by) + '\n'); 
/* the street: who can say it depends on where it is said. The police have two voices, everybody else five */
const said = [];
for (const f of ['side', 'combat', 'inside', 'peds', 'boom', 'lick', 'traffic', 'places', 'runnr', 'living', 'shift', 'player', 'main'].filter(f => fs.existsSync(SRC + f + '.js'))) {
  const src = fs.readFileSync(SRC + f + '.js', 'utf8'), ast = parse(src, { ecmaVersion: 'latest', locations: true }), text = n => src.slice(n.start, n.end), V = [];
  (function v(n) { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) return n.forEach(v); if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && n.init) V.push([n.id.name, n.init, n.start]); for (const k in n) if (k !== 'loc') v(n[k]); })(ast.body);
  const all = (n, d = 0) => { if (!n || d > 6) return []; switch (n.type) { case 'Literal': return typeof n.value === 'string' ? [n.value] : []; case 'ConditionalExpression': return [...all(n.consequent, d + 1), ...all(n.alternate, d + 1)]; case 'ArrayExpression': return n.elements.flatMap(e => all(e, d + 1)); case 'Identifier': { const c = V.filter(v => v[0] === n.name && v[2] < n.start).pop(); return c ? all(c[1], d + 1) : []; } case 'CallExpression': if (/pick$/.test(text(n.callee))) return all(n.arguments[n.arguments.length - 1], d + 1); return []; case 'LogicalExpression': return [...all(n.left, d + 1), ...all(n.right, d + 1)]; } return []; };
  if (f === 'peds') for (const [name, init] of V) if (name === 'TALK' || name === 'CALL') for (const t of all(init)) said.push({ f: name, line: 0, by: '', text: t });
  (function w(n) { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) return n.forEach(w); if (n.type === 'CallExpression') { const c = text(n.callee), i = /bubble$/.test(c) ? 1 : /^(say|talk)$/.test(c) ? 1 : -1; if (i > 0 && n.arguments.length > 1) { const L = all(n.arguments[i]); for (const t of L) said.push({ f, line: n.loc.start.line, by: text(n.arguments[0]).slice(0, 30), text: t }); } } for (const k in n) if (k !== 'loc') w(n[k]); })(ast.body);
}

const at = new Map(); for (const o of said) at.set(o.text, [...(at.get(o.text) || []), o]);
const SKIP = new Set(['yip yip!', 'WOOF!', '*HONK*', 'bad', 'good', 'AAAH!']), COP = new Set(['POLICE! Don\'t move!', 'Get on the ground!', 'Drop the weapon!', 'Stop right there!', 'Hands where I can see \'em!']); let k = 0;
for (const [t, q] of at) {
  if (SKIP.has(t)) continue; let v; if (q.some(o => o.f === 'TALK' || o.f === 'CALL')) { v = [['M1', 'M2', 'M3'][k % 3], ['F1', 'F2'][k % 2]]; k++; } else if (COP.has(t)) v = ['C1', 'C2']; else if (q.every(o => o.f === 'combat')) v = ['M1', 'M2', 'M3', 'F1']; else v = ['M1', 'M2', 'M3', 'F1', 'F2'];
  for (const w of v) L.push({ v: w, text: t, pack: 'street' });
}
console.log('[' + L.map(o => JSON.stringify({ v: o.v, text: o.text, pack: o.pack })).join(',\n') + ']');
