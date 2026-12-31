import * as T from '../dist/three.js';
import {buildLaboratory,hunt,mantle,leap,position,support} from '../dist/blackglass.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const read=n=>readFileSync(new URL('../dist/'+n,import.meta.url),'utf8');
const labMap=buildLaboratory(T), graph=hunt(labMap);
const V=(...args)=>new T.Vector3(...args);
const world=read('world.js');
const {block,rayWorld,clear}=new Function('walls','EDGE','V',
 'const {abs,min,max}=Math,posts=[];'+world.slice(world.indexOf('export function block'),world.indexOf('/* ---------- a builder')).replaceAll('export ','')+';return {block,rayWorld,clear}')(labMap.walls,labMap.edge,V);
for(let z=-13;z<19;z+=.12)assert(!block(0,z,.34));
for(let x=-19;x<19;x+=.12)assert(!block(x,11,.34));
assert(block(6,2,.34));assert(!block(0,10,.34,8.3));assert.equal(rayWorld(V(0,1,10),V(0,1,0)),7);
assert(Math.abs(rayWorld(V(0,10,10),V(0,-1,0))-1.7)<1e-6);
const covered=new Set();
function testFlight(f,r,head){
 for(let k=0;k<=100;k++){
  let p=position(f,k/100);
  for(let [x,z,w,d,h,base=0] of labMap.walls)
   assert(!(p.h<h-.00001&&p.h+head>base+.00001&&Math.abs(p.x-x)<w+r-.00001&&Math.abs(p.z-z)<d+r-.00001))
 }
}
for(const list of graph.perches)for(const f of list){
 testFlight(f,.9,3.35);testFlight({...f,a:f.b,b:f.a},.9,3.35);covered.add(f.b)
}
for(const list of graph.routes){assert(list.length);for(const {f} of list)testFlight(f,.9,3.35)}
assert.equal(covered.size,labMap.tops.length);
for(const t of labMap.tops){
 let reached=false;
 for(const [x,z] of [[1,0],[-1,0],[0,1],[0,-1]]){
  const a={x:t.x+x*(t.w+.65),z:t.z+z*(t.d+.65),h:0};
  if(block(a.x,a.z,.34))continue;
  const f=mantle(labMap,a,-x,-z);if(f?.b.h!==t.h)continue;
  testFlight(f,.30,1.85);
  assert.equal(support(labMap,f.b.x,f.b.z,f.b.h),t.h);reached=true
 }
 assert(reached,t.kind)
}
const game=read('game.js'),seg=game.slice(game.indexOf('function laboratoryMission()'),game.indexOf('// Field tokens'));
const noop=()=>{};
for(const difficulty of [0,1,2]){
 const player={p:V()},foes=[],scene=new T.Scene(),ctx={refill:noop},actor=(role,x,z,hp)=>({role,p:V(x,0,z),hp});
 let lift=0,boss=null,spawn=role=>foes.push(actor(role,0,0,1));
 const mission=eval('('+seg+')')();
 function notify(){}function show(){}function hurt(){}
 const SND={play:noop},FX={dirtUp:noop},{abs,min,hypot}=Math;
 assert.equal(mission.stage,'breach');player.p.z=6;
 for(let i=0;i<1200&&!boss;i++){foes.length=0;mission.tick(.05)}
 assert(boss);let landings=0,roof=false,high=0;
 for(let i=0;i<3000;i++){
  if(i===500)player.p.set(0,0,-11);
  if(i===1200){player.p.set(0,0,11);lift=8.3}
  if(i===2200){player.p.set(0,0,11);lift=0}
  const was=boss.flying;mission.tick(.05);
  if(was&&!boss.flying){if(boss.lift===0)landings++;if(boss.lift===8.3)roof=true}
  high=boss.lift>0&&!boss.flying?high+1:0;assert(high<43);
 }
 assert(landings>10&&roof);boss.hp=0;assert(mission.tick(.05));mission.close();assert.equal(scene.children.length,0)
}
console.log('Pass: all three doors, '+covered.size+' surfaces, jump clearance, ground returns, three siege difficulties and victory.');
// Exercise cinematic controls without WebGL, audio devices or browser storage.
const film=read('prologue.js').replace(/^import .*$/m,'').replace('export function opening','function opening');
const els={},document={querySelector:k=>els[k]??={}},matchMedia=()=>({matches:false});
let nextFrame;
const opening=new Function('document','matchMedia','requestAnimationFrame','cancelAnimationFrame','speak','narrate','silence','speaking',film+';return opening')(
 document,matchMedia,f=>{nextFrame=f;return 1},()=>nextFrame=null,noop,noop,noop,()=>false);
for(const name of ['story','newriver','redbank','laboratory']){
 for(const action of ['skip','advance','wait']){
  const cam=new T.PerspectiveCamera(),titles=new Set();let resumed=0,now=performance.now();
  opening({name,cam,draw(){titles.add(els['#openingTitle'].textContent);assert(cam.matrixWorld.elements.every(Number.isFinite))},showCast:noop,resume(){resumed++}});
  for(let i=0;i<500&&nextFrame;i++){
   nextFrame(now+=80);
   if(nextFrame&&action!=='wait')els[action==='skip'?'#openingSkip':'#openingNext'].onclick()
  }
  assert.equal(resumed,1);assert(els['#opening'].hidden);assert.equal(titles.size,action==='skip'?1:4);
 }
}
console.log('Pass: all four films on skip, next and automatic playback.');
