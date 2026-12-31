// Run with Node 22.18+ from any folder. Build real level geometry without a GPU.
import * as T from '../dist/three.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {buildLaboratory} from '../dist/blackglass.js';
import {surroundings,worksLight} from '../dist/setting.js';

const scene=new T.Scene(),U={time:{value:0},cloud:{value:0}};
let roof=new Uint8Array(65536);
const tex=()=>new T.Texture(),hook=m=>m,surface=()=>new T.MeshStandardMaterial();
const engine={T,scene,tex,hook,surface,U,PACKED:null,renderer:{},shelter(){},
 swapRoofMap(a){const prev=roof;roof=a;return prev},water:()=>new T.Group()};
function level(file,ex){
 const code=readFileSync(new URL('../dist/'+file,import.meta.url),'utf8').replace(/^import .*$/gm,'').replaceAll('export ','');
 return new Function(...Object.keys(engine),code+';return {'+ex+'}')( ...Object.values(engine))
}
const W=level('world.js','riverLayout,setYard,buildEstate,EDGE,block,walls,posts,district');
function inspect(name){
 let count=0;scene.updateMatrixWorld();
 scene.traverseVisible(o=>{
  if(!o.geometry)return;
  ++count;
  for(const [k,a] of Object.entries(o.geometry.attributes))assert(a.array.every(Number.isFinite),name+' invalid '+k);
  if(o.isInstancedMesh)assert(o.instanceMatrix.array.every(Number.isFinite));
  assert(o.matrixWorld.elements.every(Number.isFinite))
 });
 assert(count>0);console.log(name,count,'visible scene objects')
}
surroundings(T,W.district,'virginia',hook,tex);
inspect('town');W.setYard(true);inspect('yard');W.setYard(false);
const {buildRiver}=level('newriver.js','buildRiver');
const original=W.walls.slice();
for(const [kind,m] of [['river',buildRiver(T,tex)],['estate',W.buildEstate()],['lab',buildLaboratory(T,hook)]]){
 scene.add(m.root);W.riverLayout(m);
 const solids=JSON.stringify(W.walls);
 surroundings(T,m.root,kind,hook,tex);
 if(kind==='lab'){
  worksLight(T,m);
  for(let q=0;q<3;q++)m.air(10,q);
  for(const type of ['brick','slate','oak']){
   const mesh=m.root.getObjectByName(type);
   assert(mesh.material.bumpMap&&mesh.geometry.index.count>0)
  }
  assert(!W.block(0,17,.3)&&!W.block(12,11,.3))
 }
 inspect(kind);assert.equal(JSON.stringify(W.walls),solids);
 W.riverLayout(null);scene.remove(m.root);assert.deepEqual(W.walls,original)
}
