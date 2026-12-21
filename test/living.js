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
for(const f of ['living','shift'])vm.runInContext(fs.readFileSync(__dirname+'/../src/'+f+'.js','utf8'),ctx);
const g=G,l=g.living,s=g.runnr.st,P=g.player.S;
const d=elements.local={querySelector:node,append(b){this.buttons.push(b)},set innerHTML(v){this.buttons=[]},close(){this.open=false},showModal(){this.open=true}};
g.hud.toast=()=>{};g.audio.cash=()=>{};g.runnr.day=()=>1;g.runnr.hour=()=>12;
g.city.places.shops=['market','garage','style'].map((type,i)=>({type,x:40+i*10,z:5,name:type}));
g.peds={list:[{id:0}]};s.cash=200;P.x=P.z=0;
let saved;g.save=()=>saved=JSON.stringify(l.state);g.load=()=>l.load(JSON.parse(saved));
      const tap=label=>{
        const btn=d.buttons.find(b=>b.textContent.startsWith(label));
        if(!btn)throw Error(label+' '+document.querySelector('#local').innerText);
        btn.onclick();
      };
      l.chat(g.peds.list[0]);tap('Catch up');tap('Take parcel');
      const f=l.target();
      function visit(d){
        P.x=d.x;P.z=d.z;g.places.enter(g.places.near());
        if(!g.places.room)throw Error(JSON.stringify(d));
        g.places.room.z=1;m.step(.1);m.draw(.016,{});document.getElementById('service').onclick();
      }
      function leave(){tap('Close');document.getElementById('leave').onclick();}
      visit(f);tap('Hand over');leave();
      if(s.cash!==221||l.target())throw Error('payment');
      const shops=g.city.places.shops;
      for(const [type,label] of [['style','Buy'],['market','Take home'],['garage','motor']]){
        visit(shops.find(x=>x.type===type));tap(label);leave();
      }
      visit(g.city.home);tap('Stash');leave();
      l.state.stash=0;l.state.shirt=0;g.load();
      if(l.state.shirt!==1||l.state.stash!==10||l.state.meals!==2||s.cash!==103)throw Error(JSON.stringify(l.state)+' '+s.cash);
console.log("Parcel, shops, garage, apartment and state restore passed")
