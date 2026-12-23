const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const {G,ctx,document,elements,node}=require('./stubs.js')(['kit','city','nav','rooms','tricks','player','peds','combat','hud','inside','places']);
const p=G.player.S,m=G.places;
document.body.classList={add(){},remove(){},toggle(){}};G.models={randomLook:()=>({s:1,sty:.3,skin:[.1,.1,.1]}),fx:{}};G.PEOPLE.randomLook=()=>({s:1,sty:.3});
Object.assign(G,{on(){},input:{mx:0,my:1},look:{},simT:0,cam:{yaw:0,base:0},SKY:{W:{rain:0}},audio:new Proxy({},{get:()=>()=>{}}),aim:{A:{on:false},reset(){}},boom:{solids:[]},extraSolids:()=>[],save(){}});
G.runnr={money:String,st:{t:12*3600,cash:60,log:[]},clock:()=>'',hour:()=>12,day:()=>1};
p.mode='walk';
for(const f of ['living','shift'])vm.runInContext(fs.readFileSync(__dirname+'/../src/'+f+'.js','utf8'),ctx);
const g=G,l=g.living,s=g.runnr.st,P=g.player.S;
const d=elements.local={querySelector:node,append(b){this.buttons.push(b)},set innerHTML(v){this.buttons=[]},close(){this.open=false},showModal(){this.open=true}};
g.hud.toast=()=>{};g.runnr.day=()=>1;g.runnr.hour=()=>12;
g.city.xs=[0,70,120];g.city.zs=[0,50,110];g.city.houses.length=0;
/* a tiny town: one of everything */
{const q=g.city.places,near=g.city.restaurants;g.city.places.shops.splice(0,99,...['market','garage','style'].map((type,i)=>({type,x:40+i*10,z:5,name:type})));q.dealer=null;q.hospital={x:77,z:40};q.police={x:88,z:60};near.splice(0,99,{id:0,x:25,z:100,name:'Diner'});}
Object.defineProperty(g.city,'home',{value:{x:20,z:5}});g.city.raycast=(...a)=>a[0]<-1500?g.inside.raycast(...a):null;
g.peds.list.splice(0,999,{id:0});s.cash=200;P.x=P.z=0;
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
        P.x=g.inside.X0-.1;P.z=g.places.room.type!=='home'?1.0:g.story&&g.story.here(g.places.room)?1.9:.6;g.inside.on.t=9;const b=g.inside.action();if(!b||!b.run||b.label==='EXIT')throw Error('no button '+JSON.stringify(b));label=b.label;b.run();
      }
      let label='';
      function leave(){tap('Close');g.inside.leave();}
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
