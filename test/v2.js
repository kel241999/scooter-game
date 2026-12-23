// Run with node test/v2.js. Exercise simulation logic without a GPU.
const assert = require('node:assert/strict');
const { G, store: storage } = require('./stubs.js')(['nav', 'tricks', 'player', 'aim', 'boom', 'combat', 'runnr', 'shift']);
const P=G.player.S, C=G.combat, S=G.shift, R=G.runnr;
const grid=[0,75,150,225,300,375];
G.city={xs:grid,zs:grid,NSN:grid,places:{hospital:{x:60,z:30},plug:{x:10,z:10}},home:{x:0,z:0},
  restaurants:grid.map(x=>({x,z:5,name:'Shop '+x})),raycast:()=>null,ray:()=>null,slab:()=>null,GLASS:1.2,WX:375,WZ:375,houses:[],rails:[],ramps:[],groundY:()=>.16,surface:()=>'road',heightOf:()=>.02,query:()=>[]};
G.traffic={cars:[]}; G.peds={list:[],panic(){},witnesses:()=>0}; G.input={fire:false};
G.hud={togglePhone(){},toast(){}}; G.audio=new Proxy({},{get:()=>()=>{}});
function arrive(){const {x,z}=R.target();Object.assign(P,{x,z}); S.step(.6);}
assert(S.start(0)); for(let i=0;i<5;i++) arrive();
assert.equal(R.st.cash,108);assert.equal(S.rep,1);assert(!S.target());
assert(S.buy('motor')); assert(/Not enough/.test(C.buy('vest:street')));assert.equal(C.st.armor,0);assert.equal(P.up.motor,1);
assert(S.start(1));arrive();assert(C.st.wanted);arrive();assert(S.target());
C.st.wanted=false;C.st.heat=0;arrive();assert.equal(S.rep,2);C.buy('vest:street');assert.equal(C.st.armor,100);
assert(S.start(2));P.crashes++;S.step(.1);assert(!S.target());assert.equal(S.rep,2);
assert(S.start(2));arrive();arrive();arrive();assert.equal(S.rep,3);
assert(S.start(0));S.step(96);assert(!S.target());
R.st.order={};assert(!S.start(0));R.st.order=null;
C.load({inv:{ammo:{pistol:9},mag:{pistol:1}},armor:77});assert.equal(C.inv.ammo.smg,0);
C.setTest(true);P.mode='walk';assert.equal(C.ORDER.length,11);
for (const k of C.ORDER.filter(k=>C.W[k].mag)) {
  C.inv.cur=k;C.st.cool=0;G.input.tapFire=true;for(let i=0;i<60;i++)C.update(.01);   // the gun comes up, then one shot goes off
  assert.equal(C.inv.mag[k],C.W[k].mag-1);
  G.input.fire=false;C.startReload();C.update(3);assert.equal(C.inv.mag[k],C.W[k].mag);
}
C.setTest(false); G.save(); S.rep=0;C.st.armor=0;assert(G.load());assert.equal(S.rep,3);assert.equal(C.st.armor,77);
console.log('V2 contracts, garage, old inventory, firing, reloads and save/load passed');
for(const n of [1,2,3]){G.slot=n;R.st.cash=n*100;assert(G.save());}
const before=JSON.stringify([...storage]);
G.slot=0;C.setTest(true);R.st.cash=1;assert(!G.save());assert(!G.load());
assert.equal(JSON.stringify([...storage]),before);
C.setTest(false);
for(const n of [1,2,3]){G.slot=n;assert(G.load());assert.equal(R.st.cash,n*100);}
G.city.houses=[{x:180,z:5,addr:'Oak St'}];G.city.restaurants=[{x:0,z:5,name:'Cafe'}];
R.firstDrop();assert.equal(R.st.order.stage,'pickup');assert(G.save());R.st.order=null;assert(G.load());assert.equal(R.target().label,'Pick up · Cafe');
console.log('Three slots, test isolation and opening order resume passed');
