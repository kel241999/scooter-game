// Grid navigation. Attach both ends to the closest street and compare
// the possible junction pairs on the connected rectangular street grid.
G.places=(()=>{
  const el=id=>document.getElementById(id), dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  let pin=null,line=[],room=null,stamp=-1,lastTarget;
  const rooms={};let entries;
  function doors(){
    const c=G.city;
    return entries ||= [{...c.home,name:'Apartment',type:'home'},{...c.places.hospital,name:'Hospital',type:'clinic'},
      {...c.places.police,name:'Police station',type:'desk'},...(c.places.dealer?[c.places.dealer]:[]),...(c.places.shops||[]),...c.restaurants.map(r=>({...r,type:'cafe'}))];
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
  function refresh(force=false){
    const p=G.player.S;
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
    const c=G.city,p=G.player.S;
    const list=[...doors(),{...G.player.SC,name:'Parked scooter'},{...c.places.plug,name:'The Plug'},...c.chargers.filter(r=>r.price)];
    const target=G.runnr.target();
    if(target)list.unshift({...target,name:target.label});
    b.innerHTML='<canvas id="atlas"></canvas><div id="dest"><b id="trip"></b><p>Tap a street or choose a stop. Blue is you. Yellow is your scooter.</p><button id="drive">Start route</button><button id="clear">Clear pin</button></div>';
    const cv=el('atlas'),g=cv.getContext('2d'),{S,o}=mb;
    cv.width=mb.cv.width;cv.height=mb.cv.height;
    function paint(){
      refresh(true);g.drawImage(mb.cv,0,0);trace(g,-o,-o,S,10);
      const dot=(a,color,r)=>{g.beginPath();g.arc((a.x+o)*S,(a.z+o)*S,r,0,7);g.fillStyle=color;g.fill();g.strokeStyle='white';g.lineWidth=3;g.stroke();};
      list.forEach(a=>dot(a,a.type==='cafe'?'#ff9b5e':'#83db98',10));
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
      const btn=document.createElement('button');btn.textContent=a.name+' · '+Math.round(dist(p,a))+' m';
      btn.onclick=()=>{pin=a;paint();el('dest').scrollTop=0;};el('dest').append(btn);
    }
    el('clear').onclick=()=>{pin=null;paint();};
    el('drive').onclick=()=>G.hud.togglePhone(false);paint();
  }
  function near(){
    const p=G.player.S;
    if(p.mode!=='walk'||p.flight||p.fall>0)return null;
    return doors().find(d=>dist(p,d)<3.5);
  }
  function enter(d){
    if(G.combat.st.wanted||G.combat.st.heat>0)return G.hud.toast('Lose the heat first.','bad');
    if(!near()||!d)return;
    room={...d,xDoor:d.x,zDoor:d.z,x:0,z:-2,h:0};G.player.S.v=0;G.input.fire=G.input.tapFire=false;
    document.body.classList.add('inside');el('venue').textContent=d.name+' · Walk to the counter';
    el('service').onclick=()=>G.story?.here(room)?G.story.talk(room,service):service();
    el('leave').onclick=()=>{G.life?.hide();room=null;G.camJump=true;document.body.classList.remove('inside');stamp=-1;G.input.jump=G.input.tapFire=false;G.look.dx=G.look.dy=0;};
    const service=()=>{
      const s=G.runnr.st,t=room.type,p=G.player.S;
      if(G.living && !['desk','clinic'].includes(t))return G.living.counter(room);
      if(t==='home'){
        if(G.runnr.hour()>=18||G.runnr.hour()<5)G.runnr.sleep();
        else {G.save();el('venue').textContent='Home · Sleep after 6 PM';return;}
      }else if(t==='desk'){el('venue').textContent='Records · '+G.combat.st.killed+' downed · '+s.strikes+' strikes';return;}
      else{
        const cost=t==='clinic'?35:6;
        if(s.cash<cost||!p.inj){el('venue').textContent=!p.inj?'Already healthy':'Not enough cash';return;}
        p.inj=Math.max(0,p.inj-(t==='clinic'?100:12));s.cash-=cost;s.log.unshift([G.runnr.clock(),room.name,-cost]);G.save();
      }
      el('venue').textContent=room.name+' · '+G.runnr.money(s.cash);
    };
  }
  function step(dt){
    if(G.life?.show)return;
    const i=G.input,r=room,v=Math.hypot(i.mx,i.my);
    if(v>.1){
      const k=dt*3/Math.max(1,v);r.x=G.clamp(r.x-i.mx*k,r.type==='dealer'?-.72:-2.13,2.13);r.z=G.clamp(r.z+i.my*k,-3.1,r.type==='home'?.38:1.1);
      r.h=Math.atan2(-i.mx,i.my);
    }
    const b=el('service');b.hidden=r.z<0;
    b.textContent=G.story?.here(r)?'Story • Talk':{garage:'Parts',style:'Clothing',market:'Shop',home:'Apartment',desk:'Records',clinic:'Treatment $35',cafe:'Counter',pawn:'Cash Express',dealer:'Scooters'}[r.type];
  }
  /* what you see inside: rooms.js builds the place, this lights it and puts the people in */
  const SITTER=new Map(),view={eye:[0,0,0],at:[0,0,0],focus:[0,0,0],fov:1,yaw:0,up:[0,1,0],indoor:true};
  const shot={chunks:[],items:[],chars:[],fx:[],parts:null,hurt:0,gray:0,fade:0,indoor:true};
  let seenRoom=null,fade=0,camX=0,camZ=0;
  const sized=(m,w,h)=>G.M4.mul(m,new Float32Array([w,0,0,0,0,h,0,0,0,0,1,0,0,0,0,1]));
  function draw(dt){
    const r=room,q=G.ROOMS.get(r.type,r.name,r.color),X=G.ROOMS.X0,T=G.M4,tall=innerHeight>innerWidth,env=G.atmos(dt,G.runnr.hour()),day=env.day,sun=env.sunC;
    if(seenRoom!==r){seenRoom=r;view.cut=true;fade=1;camX=r.x*.55;camZ=r.z;}
    fade=Math.max(0,fade-dt*2.6);const e=Math.min(1,dt*6);camX+=(r.x*.55-camX)*e;camZ+=(r.z-camZ)*e;
    // a step to the right of you, so you do not stand in front of whoever is behind the counter
    view.eye=[X+camX-(tall?.5:.78),tall?2.2:2.0,camZ-(tall?4.3:3.2)];view.at=[X+camX*1.1-(tall?.26:.42),tall?1.2:1.15,camZ+(tall?1.6:2.2)];view.focus=[X+r.x,0,r.z];view.fov=tall?1.16:.96;
    // daylight always comes in from the left, over your shoulder; the lamps do the rest
    const el=G.clamp(Math.asin(G.clamp(env.sun[1],0,1)),.42,.92),c=Math.cos(el),on=day>.06?1:0;let k=0;const col=[0,0,0];
    for(const l of q.lamps){k+=l.k;for(let i=0;i<3;i++)col[i]+=l.k*l.c[i];}
    const amb=col.map((v,i)=>v*(r.type==='dealer'?.016:.026)+.10+env.up[i]*day*.30);env.sh=new Float32Array(27);for(let i=0;i<3;i++){env.sh[i]=amb[i];env.sh[3+i]=amb[i]*.10;}
    Object.assign(env,{sun:[c*.84,Math.sin(el),-c*.54],sunC:sun.map(v=>v*on*.9),gndC:amb.map(v=>v*.42),night:1,fogD:0,air:0,wet:0,rain:0,star:0,expo:.66,key:.29,bloom:.05,tint:[1.01,1,.985],sat:1.12});
    env.lights=q.lamps.map(l=>({x:X+l.x,y:l.y,z:l.z,r:l.r,cr:l.c[0]*l.k,cg:l.c[1]*l.k,cb:l.c[2]*l.k,dx:0,dy:l.dy||0,dz:0,cone:l.cone==null?null:l.cone,shadow:l.sh?1:0})).sort((a,b)=>b.shadow-a.shadow||Math.hypot(a.x-X-r.x,a.z-r.z)-Math.hypot(b.x-X-r.x,b.z-r.z));
    G.night=1;G.flashK=1;const items=shot.items=[],chars=shot.chars=[],sc={items,chars,fx:shot.fx,cam:view},bright=day>.3;
    shot.chunks=[q.chunk];shot.fade=fade;
    for(const [x,y,z,w,h,ry] of q.panes)items.push({mesh:bright?G.ROOMS.day:G.ROOMS.night,m:sized(T.trs(X+x,y,z,ry),w,h),emi:bright?.10+.62*day:.16,ns:true});
    for(const f of q.fans){
      if(f.sit){let who=SITTER.get(f);if(!who){who={look:G.PEOPLE.randomLook(G.rng(f.s*77+Math.round(r.xDoor)))};if(who.look.bot==='shor')who.look.bot='jean';SITTER.set(f,who);}G.PEOPLE.draw(sc,who,X+f.x,f.y||0,f.z,f.h,who.look,{sit:true});}
      if(f.scooter)G.SCOOT.draw(items,T.mul(T.trs(X+f.x,f.y||.02,f.z,f.h),T.Rz(.15)),{steer:.42,off:true,kind:f.kind},f);
      if(f.glass)for(const [a,b] of f.glass)items.push({mesh:G.ROOMS.glass,m:sized(T.trs(X+(a+b)/2,1.08,1.8,0),b-a,1.12)});
    }
    if(r.type==='dealer')G.life.frame(view,items,X,dt);
    const look=G.player.look;if(!G.life?.show)G.PEOPLE.draw(sc,G.player.S,X+r.x,0,r.z,r.h,look,{v:0});
    if(r.type!=='home'||G.story?.here(r))G.PEOPLE.draw(sc,r.who||={},X,0,2.97,Math.PI,r.clerk||=clerk(r),{look:[X+r.x,1.6,r.z],talk:r.z>.2&&r.type!=='home'?1:0});
    G.R.frame(env,view,shot,Math.max(dt,.001),G.simT);
  }
  /* whoever works the counter: the same face every time you come back, dressed for the job */
  function clerk(r){
    const story=G.story?.here(r),L=G.PEOPLE.randomLook(G.rng(Math.round(r.xDoor*7+r.zDoor*13))),C=G.col;L.bag=null;L.print=null;L.cap=null;if(L.hs==='h_cap'||L.hs==='h_bean')L.hs=L.fem?'h_puff':'h_fade';if(L.bot==='shor')L.bot='slac';
    if(r.type==='desk')Object.assign(L,{fem:false,head:1,s:1,top:'cop',shirt:C('#1b2744'),pants:C('#12182a'),accent:C('#101216'),hs:'h_fade'});
    else if(r.type==='clinic'){L.top='tee';L.shirt=C('#1c7f86');L.pants=C('#1c7f86');L.bot='slac';}
    else if(r.type==='garage'){L.top='hood';L.shirt=C('#24406a');L.pants=C('#1c2a40');}
    else if(r.type==='cafe'){L.top='tee';L.shirt=G.col(r.color||'#17181b').map(v=>v*.6+.01);}
    else if(r.type==='market'){L.top='tee';L.shirt=C('#c8a020');}
    else if(r.type==='style')L.shirt=C('#17181b');
    else if(r.type==='dealer')Object.assign(L,{fem:true,head:7,s:.95,top:'tee',shirt:C('#9fd42a'),hs:'h_locs',hair:C('#0d0a09'),skin:[.115,.068,.046],bot:'slac',pants:C('#17181b')});
    if(story&&r.type==='home')Object.assign(L,{fem:false,head:0,s:1,top:'puff',shirt:C('#a8501c'),hs:'h_locs'});
    return L;
  }
  return {clearPin(){pin=null;stamp=-1;},pinTo(n){const d=doors().find(d=>d.name===n);if(d){pin=d;stamp=-1;}},leave(){if(room)el('leave').onclick();},route,refresh,trace,maps,near,enter,step,draw,get cam(){return view;},get room(){return room;}};
})();
