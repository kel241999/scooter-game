// Run with node test/campus.cjs. Isolate dispatch and aim from the WebGL renderer.
const fs=require('node:fs'),assert=require('node:assert/strict');
const code=fs.readFileSync(__dirname+'/../src/combat.js','utf8');
const cars=Array.from({length:5},(_,i)=>({x:3+i,z:9,h:0,police:true}));
const G={rng:()=>()=>.46,pick:(_,xs)=>xs[0],col:()=>[.3,.2,.1],input:{fire:true},
  player:{S:{x:0,z:0,h:0,y:.16,v:0,mode:'walk',fall:0,shake:0}},city:{houses:[],raycast:()=>null},
  traffic:{cars,chase:c=>c.mode='pursue',park:c=>c.mode='parked',release:c=>c.mode='patrol'},
  models:{randomLook:()=>({skin:[.2]})},peds:{list:[],panic(){},witnesses:()=>0},
  viewCam:{w:800,h:400,VP:true,eye:[0,2,-3],at:[0,1,5],dist:3,pitch:0,fov:1},
  R:{project:(cam,[x,y,z])=>[400+x*50,200+(1.31-y)*50]}};
new Function('G',code.replace('return { W, ORDER,','return {dispatch,manageUnits,releaseUnits,pickTarget,fire,W,ORDER,'))(G);
const C=G.combat,{st,inv,fighters}=C;
st.wanted=true;st.seenT=0;
for(let level=1;level<=5;level++){
  st.heat=level*20;C.dispatch();
  const expected=[0,1,2,4,6,8][level];
  assert.equal(C.response(),expected);
  C.manageUnits();C.dispatch();assert.equal(C.response(),expected);
  assert.equal(cars.filter(c=>c.mode==='parked').length,level);
  assert.equal(fighters.filter(f=>f.swat).length,level===5?2:0);
}
fighters[0].out=true;assert.equal(C.response(),7);
st.heat=79;C.dispatch();assert(!fighters.some(f=>f.swat&&f.state==='chase'));
C.releaseUnits();assert.equal(C.response(),0);assert(cars.every(c=>!c.unit&&!c.deployed));
fighters.length=0;st.wanted=false;C.setTest(true);inv.cur='spark';
const foe={kind:'crew',state:'hostile',x:2,z:10,y:.16,hp:900,out:false};
fighters.push(foe);
assert.equal(C.pickTarget(),foe);assert.equal(st.lock.o,foe);
G.input.fire=false;assert.equal(C.pickTarget(),null);assert.equal(st.lock,null);
G.input.fire=true;G.city.raycast=()=>.4;assert.equal(C.pickTarget(),null);G.city.raycast=()=>null;
foe.state='idle';assert.equal(C.pickTarget(),null);foe.state='hostile';
for(const k of ['spark','comet','twin']){
 inv.cur=k;st.cool=0;st.bloom=0;st.target=C.pickTarget();let hp=foe.hp;
 C.fire();assert(foe.hp<hp);assert.equal(inv.mag[k],C.W[k].mag-1);
}
console.log('PASS: escalation, deployment counts, SWAT, stand-down, lock, cover and all three weapons');
