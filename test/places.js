// Run with node test/places.js. Routes on the street grid, the phone lock, and going into buildings and out again.
const assert=require('node:assert/strict');
const {G,document,elements}=require('./stubs.js')(['kit','city','nav','rooms','tricks','player','peds','combat','hud','inside','places']);
const p=G.player.S,m=G.places,said=[];
document.body.classList={add(){},remove(){},toggle(){}};G.models={randomLook:()=>({s:1,sty:.3,skin:[.1,.1,.1]}),fx:{},weapons:new Proxy({},{get:()=>({r:1})})};G.PEOPLE.randomLook=()=>({s:1,sty:.3});
Object.assign(G,{on(){},input:{mx:0,my:1},look:{},simT:0,cam:{yaw:0,base:0},SKY:{W:{rain:0}},audio:new Proxy({},{get:()=>()=>{}}),aim:{A:{on:false},reset(){}},boom:{draw(){},lights(){},solids:[]},fx:{update:()=>null},extraSolids:()=>[],living:{counter(){}},save(){}});
G.runnr={money:v=>'$'+v,st:{t:12*3600,cash:60,log:[],strikes:0,notes:{},bills:[],offer:null},clock:()=>'',hour:()=>12,day:()=>1,target:()=>null};
G.city.build();G.hud.toast=t=>said.push(t);
p.mode='ride';G.hud.togglePhone();assert(!G.hud.phoneOpen,'no phone while riding');p.mode='walk';
const c=G.city,doors=[c.home,c.places.hospital,c.places.police,c.places.dealer,...c.places.shops,...c.restaurants];
let lit=0;G.atmos=()=>({sun:[0,1,.3],sunC:[1,1,1],up:[1,1,1],day:1,night:0});G.R.frame=(e,cam,sc)=>{lit++;assert(sc.chunks.length===1&&e.lights.length>0,'the room is lit');assert(sc.out&&sc.out.list.length>0,'and it has windows');assert(G.PEOPLE.n>0,'someone is in the room');};
for(const q of doors){
 const path=m.route({x:4,z:25},q);assert(path.length>=2);for(let i=2;i<path.length-1;i++)assert(path[i].x===path[i-1].x||path[i].z===path[i-1].z);
 Object.assign(p,{x:q.x,z:q.z,h:Math.PI});m.enter(m.near());assert(m.room&&G.inside.on);
 const at=m.route(p.x<-1500?G.inside.on.spot:p,q);assert(Math.hypot(at[0].x-q.x,at[0].z-q.z)<.01,'the map still knows where you are');
 G.inside.render(.016,{yaw:0,eye:[p.x,1.7,p.z-2],at:[p.x,1.2,p.z+4]},{hurt:0,gray:0,fade:0});
 if(m.room.type==='clinic'){p.inj=42;p.x=G.inside.X0;p.z=1;const a=(G.inside.on.t=9,G.inside.action());assert(/TREATMENT/.test(a.label));a.run();assert.equal(p.inj,0);assert.equal(G.runnr.st.cash,25);a.run();assert(/healthy/.test(said.at(-1)));}
 if(m.room.type==='desk'){m.speak();assert(/Records/.test(said.at(-1)));}
 G.inside.leave();assert(!m.room&&!G.inside.on&&p.x===q.x&&p.z===q.z);
}
G.combat.st.heat=5;Object.assign(p,{x:c.home.x,z:c.home.z});m.enter(m.near());assert(!m.room&&/heat/.test(said.at(-1)),'not with the police after you');
console.log('Phone lock, routes, '+doors.length+' doors in and out, '+lit+' rooms lit, treatment and records passed');
