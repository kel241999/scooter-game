// Grid navigation. Attach both ends to the closest street and compare
// the possible junction pairs on the connected rectangular street grid.
G.places=(()=>{
  const el=id=>document.getElementById(id), dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  let pin=null,line=[],room=null,stamp=-1,lastTarget;
  let entries;
  function doors(){
    const c=G.city;
    return entries ||= [{...c.home,name:'Apartment',type:'home'},{...c.places.hospital,name:'Hospital',type:'clinic'},
      {...c.places.police,name:'Police station',type:'desk'},...(c.places.dealer?[c.places.dealer]:[]),...(c.places.shops||[]),...c.restaurants.map(r=>({...r,type:'cafe'}))];
  }
  /* signs on both maps: [picture, colour, what it is]. Stores, stations and what you need; nothing that drives or walks past */
  const SIGN={home:['home','#7dffa8','Home'],guns:['gun','#ffffff','Guns and vests'],desk:['badge','#7fb0ff','Police'],clinic:['plus','#ffffff','Hospital'],charge:['bolt','#58c8ff','Charging'],gas:['pump','#ff9d5c','Gas'],
    dealer:['wheel','#cbff52','Scooters'],garage:['wrench','#c3ccd8','Garage'],cafe:['food','#ffc27a','Food'],market:['bag','#ffe27a','Corner store'],pawn:['$','#8fe89a','Pawn shop'],style:['shirt','#ff9ad2','Clothes and hair'],plug:['gun','#d8a0ff','The Plug']};
  let marks;
  /* every one of them: {x, z, name, type, sign} */
  function spots(){
    if(marks)return marks; const c=G.city,all=doors().map(d=>({...d,sign:SIGN[d.type==='cafe'&&/Mart|Quick/.test(d.name)?'market':d.type]})),near=(l,q,r)=>l.find(o=>dist(o,q)<r);
    if(c.places.plug)all.push({...c.places.plug,name:'The Plug',type:'plug',sign:SIGN.plug});
    const gas=[],plugs=[]; for(const q of c.places.pumps||[]){const o=near(gas,q,20);if(o){o.x=(o.x+q.x)/2;o.z=(o.z+q.z)/2;}else gas.push({x:q.x,z:q.z,name:'Fuel Up',type:'gas',sign:SIGN.gas});}
    for(const q of c.chargers)if(q.price){const o=near(plugs,q,12);if(o){o.x=(o.x+q.x)/2;o.z=(o.z+q.z)/2;}else plugs.push({x:q.x,z:q.z,name:q.name,price:q.price,type:'charge',sign:SIGN.charge});}
    return marks=all.concat(gas,plugs).filter(o=>o.sign);
  }
  function snap(p){
    const {xs,zs}=G.city, near=(l,v)=>l.reduce((a,b)=>Math.abs(a-v)<Math.abs(b-v)?a:b);
    const x=near(xs,p.x),z=near(zs,p.z);
    return Math.abs(x-p.x)<Math.abs(z-p.z)?{x,z:p.z,vertical:true}:{x:p.x,z,vertical:false};
  }
  const length=l=>l.slice(1).reduce((s,p,i)=>s+dist(l[i],p),0);
  function route(p,q){
    const a=snap(p),b=snap(q),{xs,zs}=G.city;
    const ends=r=>{
      const list=r.vertical?zs:xs,v=r.vertical?r.z:r.x;
      return [list.filter(n=>n<=v).pop()??list[0],list.find(n=>n>=v)??list.at(-1)]
        .map(n=>r.vertical?{x:r.x,z:n}:{x:n,z:r.z});
    };
    let best=null;
    if(a.vertical===b.vertical && (a.vertical?a.x===b.x:a.z===b.z))best=[a,b];
    else for(const u of ends(a))for(const v of ends(b)){
      const path=[a,u,{x:v.x,z:u.z},v,b];
      if(!best || length(path)<length(best))best=path;
    }
    return [{x:p.x,z:p.z},...best,q].filter((r,i,l)=>!i||dist(r,l[i-1])>.01);
  }
  const at=()=>G.inside&&G.inside.on?G.inside.on.spot:G.player.S;   // on the street, even while you are in a building
  function refresh(force=false){
    const p=at();
    if(pin && dist(pin,p)<4){G.hud.toast('Arrived · '+pin.name,'good');pin=null;}
    const q=pin||G.runnr.target(),key=q&&q.x+','+q.z;
    if(!force && key===lastTarget && G.simT-stamp<.45)return;
    stamp=G.simT;lastTarget=key;line=q?route(p,q):[];
    const bar=el('gps');bar.hidden=!pin||!!room;
    if(q){
      const next=line.slice(1).find(r=>dist(r,p)>10)||q;
      const angle=G.angDiff(G.camYaw||0,Math.atan2(next.x-p.x,next.z-p.z));
      bar.textContent=(Math.abs(angle)>2.45?'↶':angle>.6?'←':angle<-.6?'→':'↑')+' '+Math.ceil(length(line))+' m · '+(q.name||q.label);
    }
  }
  function trace(g,x,z,s,w){
    if(!line.length)return;
    g.save();g.lineJoin=g.lineCap='round';g.beginPath();
    line.forEach(p=>g.lineTo((p.x-x)*s,(p.z-z)*s));
    for(const [color,width] of [['#0b0e15',w+5],['#cbff52',w]]){g.strokeStyle=color;g.lineWidth=width;g.stroke();}
    g.restore();
  }
  function maps(b,mb){
    const c=G.city,p=at();
    const all=spots(),list=[...all.slice().sort((a,b)=>dist(a,p)-dist(b,p)),{...G.player.SC,name:'Parked scooter'}];
    const target=G.runnr.target();
    if(target)list.unshift({...target,name:target.label});
    b.innerHTML='<canvas id="atlas"></canvas><div id="dest"><b id="trip"></b><p>Tap a street or choose a stop. Blue is you. Yellow is your scooter.</p><div id="key"></div><button id="drive">Start route</button><button id="clear">Clear pin</button></div>';
    const cv=el('atlas'),g=cv.getContext('2d'),{S,o}=mb;
    cv.width=mb.cv.width;cv.height=mb.cv.height;
    function paint(){
      refresh(true);g.drawImage(mb.cv,0,0);trace(g,-o,-o,S,10);
      const dot=(a,color,r)=>{g.beginPath();g.arc((a.x+o)*S,(a.z+o)*S,r,0,7);g.fillStyle=color;g.fill();g.strokeStyle='white';g.lineWidth=3;g.stroke();};
      const big=a=>/guns|desk|clinic|dealer|home|plug|garage/.test(a.type);for(const w of [false,true])for(const a of all)if(big(a)===w)G.hud.blip(g,(a.x+o)*S,(a.z+o)*S,a.sign[0],a.sign[1],w?18:13.5);
      dot(G.player.SC,'#ffc83e',18);dot(p,'#008aff',15);
      const q=pin||target;if(q)dot(q,'#ff426b',19);
      el('trip').textContent=q?(q.name||q.label)+' · '+Math.ceil(length(line))+' m':c.streetAt(p.x,p.z);
      el('drive').disabled=!q;
    }
    cv.onclick=e=>{
      const r=cv.getBoundingClientRect(),v={x:(e.clientX-r.left)/r.width*cv.width/S-o,z:(e.clientY-r.top)/r.height*cv.height/S-o};
      const closest=list.reduce((a,b)=>dist(a,v)<dist(b,v)?a:b);
      pin=dist(closest,v)<14?closest:{...snap(v),name:c.streetAt(v.x,v.z)};paint();
    };
    for(const a of list){
      const btn=document.createElement('button');if(a.sign)btn.append(G.hud.icon(a.sign[0],a.sign[1]));btn.append(a.name+' · '+Math.round(dist(p,a))+' m');
      btn.onclick=()=>{pin=a;paint();el('dest').scrollTop=0;};el('dest').append(btn);
    }
    for(const k in SIGN)if(k!=='plug'&&all.some(a=>a.sign===SIGN[k])){const e=document.createElement('span');e.append(G.hud.icon(SIGN[k][0],SIGN[k][1]),SIGN[k][2]);el('key').append(e);}
    el('clear').onclick=()=>{pin=null;paint();};
    el('drive').onclick=()=>G.hud.togglePhone(false);paint();
  }
  function near(){
    const p=G.player.S;
    if(p.mode!=='walk'||p.flight||p.fall>0)return null;
    return doors().find(d=>dist(p,d)<3.5);
  }
  /* ---------- going in ---------- */
  const TILL={guns:[240,520],market:[80,190],cafe:[60,160],garage:[90,220],style:[90,210],pawn:[180,420],dealer:[150,340]};   // what is in the register, for anybody who asks with a gun
  const LABEL={garage:'PARTS',style:'CLOTHES',market:'SHOP',desk:'RECORDS',clinic:'TREATMENT · $35',cafe:'ORDER',pawn:'SELL',dealer:'SCOOTERS',guns:'GUNS · VESTS'};
  const keyOf=d=>Math.round(d.x)+','+Math.round(d.z);
  function enter(d){
    if(G.combat.st.wanted||G.combat.st.heat>0)return G.hud.toast('Lose the heat first.','bad');
    if(!near()||!d)return; const t=d.type,key=keyOf(d),I=G.inside;
    room={...d,xDoor:d.x,zDoor:d.z}; const story=!!G.story?.here(room),angry=I.shut[key]>G.runnr.st.t&&!story;
    if(G.peek)G.peek(d);
    const q=G.ROOMS.get(t,d.name,d.color); G.combat.st.seenT=99;
    I.open({kind:'room',type:t,name:d.name,key,q,room,angry,tills:!angry&&TILL[t]||null,people:folk(room,q),paint,act:(x,z)=>button(x,z),view:()=>G.life?.show?view:null,get alone(){return !!G.life?.show;},gone(){G.life?.hide();room=null;stamp=-1;}});
    el('venue').textContent=d.name; if(G.audio&&G.audio.door)G.audio.door();
  }
  /* the people in a room: whoever works there, whoever is sitting down, and one or two others, the same ones for the same hour */
  function folk(r,q){
    const I=G.inside,X=I.X0,out=[],rnd=G.rng(Math.round(r.xDoor*7+r.zDoor*13)+Math.floor(G.runnr.hour()/3)*17+G.runnr.day()*5),busy=G.runnr.hour()>6&&G.runnr.hour()<23;
    if(r.type!=='home'){const h={x:X,z:2.97,h:Math.PI};out.push(I.person({staff:true,x:h.x,z:h.z,h:h.h,home:h,look:clerk(r),chat:true,hp:80}));}
    for(const f of q.fans)if(f.sit&&(busy||rnd()<.4)){const L=G.PEOPLE.randomLook(G.rng(f.s*77+Math.round(r.xDoor)));if(L.bot==='shor')L.bot='jean';out.push(I.person({act:'sit',x:X+f.x,z:f.z,sy:f.y||0,h:f.h,home:{x:X+f.x,z:f.z,h:f.h},look:L}));}
    for(const [x,z,h,act,p] of STAND[r.type]||[])if(busy&&rnd()<p){const L=G.PEOPLE.randomLook(G.rng(Math.floor(rnd()*1e6)));if(r.type==='desk')Object.assign(L,cop());out.push(I.person({act,x:X+x,z,h,home:{x:X+x,z,h},look:L,turns:act!=='phone'}));}
    return out;
  }
  const HP=Math.PI/2,STAND={guns:[[-2.25,-2.5,-HP,'look',.7],[1.5,-.35,-.5,'cross',.45]],market:[[2.35,-1.9,HP,'look',.55],[-2.45,-2.4,-HP,'phone',.45]],cafe:[[-1.55,.85,.35,'cross',.5]],style:[[1.55,-2.75,HP,'talk',.8],[-1.9,-1.1,-HP,'look',.35]],garage:[[-1.75,-.4,-.7,'cross',.55]],dealer:[[1.2,-2.2,.9,'cross',.6]],clinic:[[-1.75,-1.6,-HP,'look',.7],[1.9,.4,.2,'phone',.35]],desk:[[2.0,-.35,-.4,'talk',.8],[1.25,.05,2.6,'cross',.8]]};
  const cop=()=>({fem:false,head:1,s:1.02,top:'cop',bot:'slac',boots:true,print:null,chain:false,bag:null,shirt:G.col('#1b2744'),pants:G.col('#12182a'),accent:G.col('#101216'),shoes:G.col('#0d0d0e'),sole:G.col('#0a0a0a'),hs:'h_fade',cap:null});
  /* what you do at the counter */
  function service(){
    const s=G.runnr.st,t=room.type,p=G.player.S,say=(m,k='info')=>G.hud.toast(m,k);
    if(t==='desk')return say('Records · '+G.combat.st.killed+' downed · '+s.strikes+' strikes');
    if(t==='clinic'){ if(!p.inj)return say('You are already healthy.'); if(s.cash<35)return say('Treatment is $35. You do not have it.','bad'); p.inj=0;s.cash-=35;s.log.unshift([G.runnr.clock(),room.name,-35]);G.audio&&G.audio.cash&&G.audio.cash();say('Patched up.','good');G.save();return; }
    G.living.counter(room);
  }
  const speak=()=>G.story?.here(room)?G.story.talk(room,service):service();
  /* the ACT button in a room, by where you stand. At home every corner has its own */
  function button(x,z){
    const t=room.type,clerk=G.inside.on.people.find(o=>o.staff); if(t==='home'){
      if(clerk&&Math.hypot(x-(clerk.x-G.inside.X0),z-clerk.z)<1.7)return{label:'TALK',run:speak};
      for(const [X,Z,r,label,part] of HOME)if(Math.hypot(x-X,z-Z)<r)return{label:part==='bed'&&(G.runnr.hour()>=18||G.runnr.hour()<5)?'SLEEP':label,run:()=>part==='bed'&&(G.runnr.hour()>=18||G.runnr.hour()<5)?G.runnr.sleep():G.living.counter(room,part)};
      return null;
    }
    if(G.inside.on.angry||!clerk||clerk.state!=='act'||Math.abs(x)>2.5||z<.35||z>1.75)return null; return{label:G.story?.here(room)?'TALK TO VANCE':LABEL[t],run:speak};
  }
  const HOME=[[-2.05,1.7,1.0,'BED','bed'],[2.3,3.1,1.15,'KITCHEN','food'],[2.4,-3.55,1.0,'WARDROBE','wear'],[-.1,.55,.95,'APARTMENT','all'],[-1.5,-3.2,.8,'SCOOTERS','ride']];

  /* ---------- what it looks like: rooms.js builds the place, this lights it ---------- */
  const view={eye:[0,0,0],at:[0,0,0],focus:[0,0,0],fov:1,yaw:0,up:[0,1,0],indoor:true};   // only for looking at the scooter on the turntable
  const sized=(m,w,h)=>G.M4.mul(m,new Float32Array([w,0,0,0,0,h,0,0,0,0,1,0,0,0,0,1]));
  function paint(dt,env,sc,cam,shot){
    const r=room,q=G.inside.on.q,X=G.ROOMS.X0,T=G.M4,day=env.day,p=G.player.S,items=sc.items; daylight(env,q,r.type==='dealer'?.016:.026);
    env.lights.sort((a,b)=>b.shadow-a.shadow||Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z));
    G.night=1;furnish(items,q,day,shot);
    if(r.type==='dealer'&&G.life)G.life.frame(view,items,X,dt);
  }
  /* the sun comes in where the windows are; the lamps do the rest */
  function daylight(env,q,k){
    const X=G.ROOMS.X0,day=env.day,s=env.sun,up=env.up,sun=env.sunC,col=[0,0,0]; for(const l of q.lamps)for(let i=0;i<3;i++)col[i]+=l.k*l.c[i];
    const amb=col.map((v,i)=>v*k*.22+.018+up[i]*day*.03);env.sh=new Float32Array(27);for(let i=0;i<3;i++){env.sh[i]=amb[i];env.sh[3+i]=amb[i]*.10;}
    Object.assign(env,{sun:[-s[0],s[1],-s[2]],sunC:sun.map(v=>v*(day>.02?.85:0)),gndC:amb.map(v=>v*.42),night:1,fogD:0,air:0,wet:0,rain:0,star:0,expo:.66,key:.29,bloom:.05,tint:[1.01,1,.985],sat:1.12});
    env.lights=q.lamps.map(l=>({x:X+l.x,y:l.y,z:l.z,r:l.r,cr:l.c[0]*l.k,cg:l.c[1]*l.k,cb:l.c[2]*l.k,dx:l.dx||0,dy:l.dy||0,dz:l.dz||0,cone:l.cone==null?null:l.cone,shadow:l.sh?1:0}));
  }
  /* windows with the street in them, sheets of glass, scooters on show */
  function furnish(items,q,day,shot){
    const X=G.ROOMS.X0,T=G.M4; shot.out={x:X,k:G.lerp(1,.62,day),list:q.view||(q.view=q.panes.map(([x,...r])=>[X+x,...r]))};
    for(const f of q.fans){
      if(f.scooter)G.SCOOT.draw(items,T.mul(T.trs(X+f.x,f.y||.02,f.z,f.h),T.Rz(.15)),{steer:.42,off:true,kind:f.kind},f);
      if(f.gun)items.push({mesh:G.models.weapons[f.gun],m:f.m||(f.m=f.flat?T.mul(T.trs(X+f.x,f.y,f.z,f.h),T.Rz(Math.PI/2)):T.trs(X+f.x,f.y,f.z,f.h)),ns:true});
      if(f.glass)for(const [a,b] of f.glass)items.push({mesh:G.ROOMS.glass,m:sized(T.trs(X+(a+b)/2,1.08,1.8,0),b-a,1.12)});
      if(f.sheet)items.push({mesh:G.ROOMS.glass,m:f.m||(f.m=sized(T.trs(X+f.sheet[0],f.sheet[1],f.sheet[2],f.sheet[5]),f.sheet[3],f.sheet[4]))});
    }
  }
  /* whoever works the counter: the same face every time you come back, dressed for the job */
  function clerk(r){
    const cast=G.story?.face(r); if(cast)return cast; const L=G.PEOPLE.randomLook(G.rng(Math.round(r.xDoor*7+r.zDoor*13))),C=G.col;L.bag=null;L.print=null;L.cap=null;if(L.hs==='h_cap'||L.hs==='h_bean')L.hs=L.fem?'h_puff':'h_fade';if(L.bot==='shor')L.bot='slac';
    if(r.type==='desk')Object.assign(L,{fem:false,head:1,s:1,top:'cop',shirt:C('#1b2744'),pants:C('#12182a'),accent:C('#101216'),hs:'h_fade'});
    else if(r.type==='clinic'){L.top='tee';L.shirt=C('#1c7f86');L.pants=C('#1c7f86');L.bot='slac';}
    else if(r.type==='garage'){L.top='hood';L.shirt=C('#24406a');L.pants=C('#1c2a40');}
    else if(r.type==='cafe'){L.top='tee';L.shirt=G.col(r.color||'#17181b').map(v=>v*.6+.01);}
    else if(r.type==='market'){L.top='tee';L.shirt=C('#c8a020');}
    else if(r.type==='style')L.shirt=C('#17181b');
    else if(r.type==='guns')Object.assign(L,{fem:false,head:3,s:1.03,top:'tee',bot:'slac',shirt:C('#24262a'),pants:C('#3a3a32'),hs:'h_cap',cap:C('#1b1e17'),vest:'light',beard:6.8});
    else if(r.type==='dealer')Object.assign(L,{fem:true,head:7,s:.95,top:'tee',shirt:C('#9fd42a'),hs:'h_locs',hair:C('#0d0a09'),skin:[.115,.068,.046],bot:'slac',pants:C('#17181b')});
    return L;
  }
  return {clearPin(){pin=null;stamp=-1;},pinTo(n){const p=at(),d=doors().filter(d=>d.name===n).sort((a,b)=>dist(a,p)-dist(b,p))[0];if(d){pin=d;stamp=-1;}},leave(){if(room)G.inside.close();},route,refresh,trace,maps,spots,near,enter,speak,service,button,daylight,furnish,get room(){return room;}};
})();
