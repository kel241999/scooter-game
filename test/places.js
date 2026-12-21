const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const elements={},node=()=>({classList:{add(){},remove(){},toggle(){}},appendChild(){},children:[]});
const document={body:node(),getElementById:id=>elements[id]??=node(),createElement:node};
const ctx=vm.createContext({document,window:{},setTimeout(){}});
for(const f of ['core','models','player','hud','places'])vm.runInContext(fs.readFileSync(__dirname+'/../src/'+f+'.js','utf8'),ctx);
const G=ctx.window.G,p=G.player.S,m=G.places;
G.city={xs:[0,70,120],zs:[0,50,110],home:{x:20,z:5},places:{hospital:{x:77,z:40},police:{x:88,z:60}},restaurants:[{x:25,z:100,name:'Diner'}]};
G.combat={st:{}};G.hud.togglePhone();assert(!G.hud.phoneOpen);
G.R={mesh:b=>b,frame(e,c,items){assert(items.length>8);assert(items.every(i=>i.mesh));}};G.models.init();
G.audio={ride(){}};G.hud={update(){}};G.runnr={money:String,st:{cash:60,log:[]},clock:()=>''};G.save=()=>{};
p.mode='walk';G.input={mx:0,my:1};
for(const q of [G.city.home,...Object.values(G.city.places),...G.city.restaurants]){
 const path=m.route({x:4,z:25},q);
 assert(path.length>=2);
 for(let i=2;i<path.length-1;i++)assert(path[i].x===path[i-1].x||path[i].z===path[i-1].z);
 Object.assign(p,q);m.enter(m.near());assert(m.room);m.step(1);m.draw(.016,{});assert(!elements.service.hidden);
 if(m.room.type==='clinic'){p.inj=42;elements.service.onclick();assert.equal(p.inj,0);assert.equal(G.runnr.st.cash,25);}
 elements.leave.onclick();assert(!m.room);
}
console.log('Phone lock, street routes, four room types, treatment and exit passed');
