// Grid navigation. Attach both ends to the closest street and compare
// the possible junction pairs on the connected rectangular street grid.
G.places=(()=>{
  const el=id=>document.getElementById(id), dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  let pin=null,line=[],room=null,stamp=-1,lastTarget;
  const rooms={};let entries;
  function doors(){
    const c=G.city;
    return entries ||= [{...c.home,name:'Apartment',type:'home'},{...c.places.hospital,name:'Hospital',type:'clinic'},
      {...c.places.police,name:'Police station',type:'desk'},...(c.places.shops||[]),...c.restaurants.map(r=>({...r,type:'cafe'}))];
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
  function build(type){
    let m=new G.MB();const box=(x,y,z,w,h,d,color,e=0)=>m.box(x,y,z,w,h,d,G.col(color),e);
    const accent={home:'#bd7042',clinic:'#198778',desk:'#325184',cafe:'#e05232',market:'#418754',style:'#985278',garage:'#cd872a'}[type];
    // floor and walls run past the edges of the picture, and cast no shadow into the room
    box(0,-.15,-3.5,10,.15,16,'#ae987d');
    for(let i=-4;i<=4;i++)box(i,0,-3.5,.012,.005,16,'#6f6257');
    box(0,0,4.4,10,9,.2,'#ded7c9');box(0,1,4.25,10,.33,.1,accent);
    for(const x of [-4.9,4.9])box(x,0,-3.5,.2,9,16,'#998e80');
    const shell=G.R.mesh(m);m=new G.MB();
    for(const x of [-3,3]){
      box(x,1.55,4.21,2.6,1.9,.12,'#93cbee',.55);
      box(x,1.55,4.1,.08,1.9,.12,'#353345');box(x,1.5,4.08,2.8,.09,.3,'#393e45');
      box(x,0,-1,1,.62,3,accent);box(x,0,-1.1,1.05,.7,.06,'#282734');
    }
    box(0,0,1.95,4.7,1,.84,accent);box(0,1,1.95,4.95,.09,1,'#332f35');
    if(type==='home'){
      box(0,.55,1.43,4.6,.55,1.25,'#aa6041');box(0,1,2,4.6,.76,.35,'#84462d');
      box(0,.01,-.75,3.6,.02,2.4,'#53556c');
      box(0,1.65,4.13,2.6,1.65,.15,'#191e29');
    }else{
      box(1,1.1,1.84,.76,.5,.16,'#1c222c');
      if(type==='clinic'){box(0,1.8,4.08,.4,1.5,.1,accent);box(0,2.35,4,1.5,.4,.1,accent);}
      else for(let i=-1;i<=1;i++){box(i,2,4.1,.89,1.3,.12,'#253341');for(let j=0;j<5;j++)box(i,2.2+j*.2,4,.56,.04,.07,j? '#ece8db':accent);}
    }
    if(['market','style','garage'].includes(type)){
      for(const x of [-3.6,3.6])for(let j=0;j<3;j++){
        box(x,.5+j*.64,3.3,2,.07,.68,'#352c31');
        for(let i=0;i<5;i++)box(x-.76+i*.38,.57+j*.64,3.25,.3,.24+.09*(i%3),.35,['#e3b04b','#419697','#892f34','#305080'][(i+j)%4]);
      }
    }
    return {shell,stuff:G.R.mesh(m)};
  }
  function enter(d){
    if(G.combat.st.wanted||G.combat.st.heat>0)return G.hud.toast('Lose the heat first.','bad');
    if(!near()||!d)return;
    room={...d,xDoor:d.x,zDoor:d.z,x:0,z:-2,h:0,phase:0};G.player.S.v=0;
    document.body.classList.add('inside');el('venue').textContent=d.name+' · Walk to the counter';
    el('service').onclick=()=>G.story?.here(room)?G.story.talk(room,service):service();
    el('leave').onclick=()=>{room=null;document.body.classList.remove('inside');stamp=-1;G.input.jump=G.input.tapFire=false;G.look.dx=G.look.dy=0;};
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
    const i=G.input,r=room,v=Math.hypot(i.mx,i.my);
    if(v>.1){
      const k=dt*3/Math.max(1,v);r.x=G.clamp(r.x-i.mx*k,-2.13,2.13);r.z=G.clamp(r.z+i.my*k,-3.1,r.type==='home'?.38:1.1);
      r.h=Math.atan2(-i.mx,i.my);r.phase+=dt*9;
    }
    const b=el('service');b.hidden=r.z<0;
    b.textContent=G.story?.here(r)?'Story • Talk':{garage:'Parts',style:'Clothing',market:'Shop',home:'Apartment',desk:'Records',clinic:'Treatment $35',cafe:'Counter'}[r.type];
  }
  function draw(dt,env){
    const r=room,q=rooms[r.type] ||= build(r.type),items=[{mesh:q.shell},{mesh:q.stuff}],A=G.anim,t=G.clockMs/1000,moving=r.phase!==r.lastPhase;r.lastPhase=r.phase;
    const view={eye:[r.x*.3,4.1,-7.0],at:[r.x*.4,1.05,.3],focus:[0,0,0],yaw:0,fov:innerHeight>innerWidth?1.5:.98};
    G.fleet?.begin();G.body?.begin(view.eye,2);G.fx?.begin();
    const pose={};if(A){if(moving)A.gait(r.x,0,r.z,r.h,r.phase,1.9,1,pose);else A.idle(t,0,pose);}
    G.models.drawPerson(items,r.x,0,r.z,r.h,G.player.look,pose);
    if(r.type!=='home'||G.story?.here(r))G.models.drawPerson(items,0,0,2.97,Math.PI,r.clerk ||= clerk(r),A?A.idle(t,2,{}):{});
    env.lamps=new Float32Array(32);env.lampC=new Float32Array(24);env.lamps.set([0,3,0,.65]);env.lampC.set([1,.9,.75]);
    Object.assign(env,{hp:[0,0,0],hd:[0,0,1],hl:0,rain:0,cloud:0,cs:0,wet:0,haze:0,shafts:0});
    G.R.frame(env,view,items,items.slice(1),[],G.simT,{indoor:true});G.hud.update(dt,view);
    G.audio.ride(0,0,'walk');
  }
  /* whoever works the counter: the same face every time you come back */
  function clerk(r){const look=G.models.randomLook(G.rng(Math.round(r.xDoor*7+r.zDoor*13)));look.bag=null;look.hi=true;return look;}
  return {clearPin(){pin=null;stamp=-1;},route,refresh,trace,maps,near,enter,step,draw,get room(){return room;}};
})();
