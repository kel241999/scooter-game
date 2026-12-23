// Deterministic grid test with the real simulation. No GPU required.
const assert=require('node:assert/strict');
const { G } = require('./stubs.js')(['kit', 'city', 'nav', 'tricks', 'player', 'traffic', 'aim', 'boom', 'combat']);
const T=G.traffic,P=G.player.S,C=G.city;
G.models={cars:new Proxy({}, {get:()=>({L:4.6,W:1.9})})};
G.extraSolids=()=>[];G.peds={list:[],witnesses:()=>0};G.TIME_SCALE=15;G.input={};
C.build(); Object.assign(P,C.home); T.spawn(42,5);
let overlaps=0,stops=0,moving=0,longest=0;
const idle=new Map();
for(let n=0;n<3600;n++){
  G.simT=n/30; T.update(1/30);
  if(n%30) continue;
  for(const [i,c] of T.cars.entries()){
    const t=c.v<.3?(idle.get(c)||0)+1:0; idle.set(c,t);longest=Math.max(longest,t);
    if(t>18) stops++;
    if(c.v>1) moving++;
    for(let j=0;j<i;j++) if(Math.hypot(c.x-T.cars[j].x,c.z-T.cars[j].z)<2.5)overlaps++;
  }
}
console.log({movingPercent:Math.round(moving/120/T.cars.length*100),overlaps,stops,longest});
assert.equal(overlaps,0); assert(longest<30); assert(moving>120*T.cars.length*.75);
const dt=1/60;
const rest={gas:0,brake:0,steer:0,mx:0,my:0};
function ticks(n,inp={}){for(let i=0;i<n;i++)G.player.update(dt,G.input={...rest,...inp});}
const w=G.player;
P.mode='walk';ticks(18,{jump:true});assert(P.lift>.6);
const peak=P.flight; ticks(1,{jump:true});assert.equal(P.flight,peak);assert(!w.hopOn());
ticks(40);assert.equal(P.lift,0);
let crossed=0;
for(const b of C.cols.filter(b=>b.k==='fence' && b.x1-b.x0>2)){
  const x=(b.x0+b.x1)/2,z=b.z0-.68; w.place(x,z,0);
  const vault=w.vaultPath(0);
  if(b.h>1.85){assert(!vault);continue;}
  if(!vault) continue;
  const obstacle={x0:x-.2,x1:x+.2,z0:b.z1+.4,z1:b.z1+1,h:2};
  G.extraSolids=()=>[obstacle];assert(!w.vaultPath(0));G.extraSolids=()=>[];
  ticks(1,{jump:true});assert(P.flight.vault);ticks(29);assert(P.lift>b.h);
  ticks(45);assert(!P.flight && P.z>b.z1+.3);crossed++;
}
assert(crossed>50);
const h=C.potholes[0]; P.mode='ride';w.place(h.x,h.z-1.6,0); P.v=8.5;P.y=.02;G.hud={toast(){}};
ticks(1,{jump:true});assert(P.air);ticks(16);assert(!P.fall);ticks(40);assert(!P.air);
w.place(h.x,h.z-.45,0);P.v=8.5;P.y=.02;ticks(2);assert(P.fall>0);
console.log('Ground and scooter jumps, obstacle checks, pothole and',crossed,'residential vault paths passed');
const B=G.combat;P.mode='walk';w.place(0,0,0);G.camYaw=0;
T.cars.length=0;G.peds.list=[{active:true,x:0,z:1.18}];let hits=[];
G.peds.hurt=(o,n)=>{hits.push(n);return false;};G.peds.panic=()=>{};
function fight(n,fire,guard=false){G.input={fire,guard};for(let i=0;i<n;i++)B.update(dt);}
fight(5,true);assert.equal(hits.length,0);fight(116,true);assert(hits.length>=5,hits.join());assert.deepEqual(hits.slice(0,2),[9,12]);assert([11,14,15].includes(hits[2]));assert.equal(hits[4],21);hits.length=3;
fight(50,false,true);assert(B.st.guard);
B.inv.cur='knife';fight(8,true);assert.equal(hits.length,3);fight(8,false);assert.equal(hits[3],38);
fight(35,false);G.city.raycast=()=>.5;fight(23,true);assert.equal(hits.length,4);
console.log('Melee timing, combo, guard, knife and wall checks passed');
