const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const {G,ctx,document,elements,node}=require('./stubs.js')(['kit','rooms','tricks','player','hud','places']);
const p=G.player.S,m=G.places;
G.city={xs:[0,70,120],zs:[0,50,110],home:{x:20,z:5},places:{hospital:{x:77,z:40},police:{x:88,z:60},skate:[]},restaurants:[{x:25,z:100,name:'Diner'}]};
G.combat={st:{}};G.hud.togglePhone();assert(!G.hud.phoneOpen);
G.atmos=()=>({sun:[0,1,0],sunC:[1,1,1],up:[1,1,1],day:1});G.R.frame=(e,c,sc)=>{assert(sc.chunks.length===1&&e.lights.length>0,'the room is lit');assert(G.PEOPLE.n>0,'someone is in the room');};
G.audio={ride(){}};G.hud={update(){}};G.runnr={money:String,st:{cash:60,log:[]},clock:()=>'',hour:()=>12,day:()=>1};G.save=()=>{};
p.mode='walk';G.input={mx:0,my:1};
for(const q of [G.city.home,...Object.values(G.city.places),...G.city.restaurants]){
 const path=m.route({x:4,z:25},q);
 assert(path.length>=2);
 for(let i=2;i<path.length-1;i++)assert(path[i].x===path[i-1].x||path[i].z===path[i-1].z);
 Object.assign(p,q);m.enter(m.near());assert(m.room);m.step(1);m.draw(.016);assert(!elements.service.hidden);
 if(m.room.type==='clinic'){p.inj=42;elements.service.onclick();assert.equal(p.inj,0);assert.equal(G.runnr.st.cash,25);}
 elements.leave.onclick();assert(!m.room);
}
console.log('Phone lock, street routes, four room types, treatment and exit passed');
