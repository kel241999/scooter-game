// A single shared mesh for both field guns, including the carriage and wheels.
export function artillery(T, build, iron, brass, wood, dark) {
  const {PI,cos,sin}=Math, b=build(), tube=[-PI/2,0,0], axle=[0,0,PI/2];
  b.rod(iron,.074,.074,1.9,[0,.63,0],axle);
  for(const s of [-1,1]) {
    const x=.78*s;
    b.add(new T.TorusGeometry(.575,.064,6,28),wood(.83),[x,.64,0],[0,PI/2,0]);
    b.add(new T.TorusGeometry(.635,.024,4,28),iron,[x,.64,0],[0,PI/2,0]);
    b.rod(wood(1.2),.125,.125,.24,[x,.64,0],axle);
    b.rod(brass,.061,.061,.045,[s*.927,.64,0],axle);
    for(let i=0;i<12;i++){
      const a=i*PI/6;
      b.box(wood(.96),x,.64+.338*cos(a),.338*sin(a),.048,.5,.046,a);
    }
    b.board(wood(.72),s*.23,.54,.69,.16,.25,2.06,.39);
    b.box(iron,s*.23,.88,0,.17,.16,.29);
    b.rod(brass,.082,.082,.08,[s*.325,.91,0],axle);
    for(const z of [.55,1.24])b.box(iron,s*.23,.83-z*.41,z,.173,.26,.067,.39);
  }
  b.box(wood(.85),0,.15,1.58,.6,.18,.31,.39);
  b.rod(brass,.203,.129,1.93,[0,.945,-.38],tube,20);
  for(const [z,r] of [[.51,.222],[.32,.21],[-.41,.176],[-1.28,.158]])
    b.rod(brass,r,r,.085,[0,.945,z],tube,20);
  b.rod(dark,.102,.102,.02,[0,.945,-1.35],tube,20);
  b.rod(brass,.068,.071,.16,[0,.945,.63],tube);
  const ball=build();
  ball.add(new T.IcosahedronGeometry(.106,1),iron);
  ball.rod(brass,.045,.034,.07,[0,.11,0],[0,0,0]);
  return { cannon:b.done(), ball:ball.done() };
}

export function createOrdnance(ctx) {
  const {T,V,FX,SND,scene,W,sys}=ctx, {min,max,sin,cos,PI}=Math;
  const {cannon,ball,mat}=sys.loot.artillery;
  const posts=[[-3.35,2.25],[3.4,14.2]].map(([x,z])=>{
    const mesh=new T.Mesh(cannon,mat);
    mesh.castShadow=mesh.receiveShadow=true;
    W.posts.push([x,z,.78]);
    return {p:V(x,0,z),mesh,cool:0};
  });
  const shots=Array.from({length:4},()=>new T.Mesh(ball,mat));
  const button=document.createElement("button");
  button.id="ordnance";button.setAttribute("aria-label","Throw grenade or fire nearby cannon");
  ctx.$("hud").append(button);
  const style=document.createElement("style");
  style.textContent=`
  #radar u.artillery{background:#84c3fa;border-radius:0;width:6px;height:6px}
  #hud #ordnance{right:calc(12px + var(--r));top:calc(82px + var(--t));width:56px;height:55px;
    padding:0;white-space:pre-line;border-radius:50%;font:700 10px/1.35 system-ui;color:#ffe2ae;border:1px solid #f8cf8880}
  #hud #ordnance.ready{border-color:#ffd382;box-shadow:inset 0 0 17px #d6772345}
  @media(orientation:portrait){#hud #ordnance{top:calc(172px + var(--t))}}`;
  document.head.append(style);
  let count=2,delay=0;
  const nearby=()=>posts.find(g=>g.p.distanceTo(ctx.player.p)<2.45);
  function supply(n=1){ count=min(4,count+n); }
  function fire(){
    if(!ctx.running||ctx.over||ctx.player.down||delay>0)return;
    const gun=nearby(), shot=shots.find(q=>!q.parent);
    if(!shot || gun?.cool>0)return;
    if(!gun && !count)return ctx.notify("Look for powder or clear a wave for grenades.",2);
    const aim=ctx.look(), origin=(gun?gun.p:ctx.player.p).clone().setY(gun ? .945 : 1.5);
    let end=aim.point.clone();
    if(!aim.b && aim.s.wall>23) end=origin.clone().addScaledVector(aim.s.d,gun?29:12);
    const d=end.clone().sub(origin).setY(0);
    if(d.length()<.2)d.set(-sin(ctx.yaw),0,-cos(ctx.yaw));
    const dist=min(gun?34:16,max(2,d.length()));
    d.normalize();
    if(gun){
      gun.mesh.rotation.y=Math.atan2(-d.x,-d.z);gun.cool=8;
      const muzzle=origin.clone().addScaledVector(d,1.4);
      FX.flash(muzzle,d,[10,5,1],2.7);FX.smoke(muzzle,d,2.1);
      SND.play("cannon",1);ctx.shakeBy(.54);
    }else{
      count--;ctx.player.toss=.4;SND.play("swing",.6);
    }
    delay=1.15;
    for (const a of ctx.foes) if(gun || a.p.distanceTo(origin)<5)a.alert=true;
    shot.position.copy(origin);shot.scale.setScalar(gun?1.18:1);
    shot.userData={start:origin,end:origin.clone().addScaledVector(d,dist).setY(gun ? .89 : .13),
      life:gun?dist/37:.69+dist*.032,age:0,heavy:!!gun,trail:0};
    scene.add(shot);
  }
  button.onpointerdown=e=>{e.preventDefault();fire()};
  function burst(mesh) {
    const p=mesh.position.clone(), heavy=mesh.userData.heavy, radius=heavy?5.1:3.85;
    mesh.removeFromParent();
    FX.eruption(p,radius*.62,false,ctx.coarse?0:1);
    FX.smoke(p,V(0,1,0),1.14,[.24,.21,.18]);FX.mark(p.x,p.z,radius,1);
    SND.play("cannon",ctx.volOf(p),ctx.panOf(p));ctx.shakeBy(.54*ctx.volOf(p));
    for(const a of ctx.foes){
      if(a.hp<=0) continue;
      const dir=a.p.clone().sub(p).setY(0), dist=dir.length();
      if(dist<14)a.alert=true;
      if(dist>radius || !W.clear(p,a.p,.85))continue;
      ctx.damage(a,(heavy?355:182)*(1-.75*dist/radius),{
        how:heavy?"cannon":"grenade",flat:1,force:8,dir:dir.normalize(),at:a.body.P[2].clone(),i:2});
    }
    if(ctx.player.p.distanceTo(p)<2.1 && W.clear(p,ctx.player.p,.85)) ctx.hurt(24,p);
  }
  const point=V(),dir=V();
  function tick(dt){
    delay=max(0,delay-dt);
    for (const g of posts) if(g.cool>0) {
      g.cool=max(0,g.cool-dt);
      const kick=.23*sin(PI*min(1,(8-g.cool)*2.4));
      g.mesh.position.copy(g.p).addScaledVector(dir.set(sin(g.mesh.rotation.y),0,cos(g.mesh.rotation.y)),kick);
    }
    for(const m of shots)if(m.parent){
      const q=m.userData,u=min(1,(q.age+=dt)/q.life);
      point.lerpVectors(q.start,q.end,u);
      point.y+=4*u*(1-u)*(q.heavy ? .14:2.6);
      dir.subVectors(point,m.position);
      const l=dir.length(), wall=W.rayWorld(m.position,dir.normalize(),l);
      if(wall<l-.001){
        m.position.addScaledVector(dir,max(0,wall-.08));burst(m);continue;
      }
      if(q.heavy && ctx.foes.some(a=>a.hp>0 && Math.hypot(point.x-a.p.x,point.z-a.p.z)<a.r+.42)){
        m.position.copy(point);burst(m);continue;
      }
      m.position.copy(point);m.rotation.x+=dt*9;
      if((q.trail-=dt)<=0){ q.trail=.055; FX.sparks(point,V(0,1,0),2,[5,2,.45],1); }
      if(u>=1)burst(m);
    }
  }
  return {
    fire,supply,tick,posts,get count(){return count},
    start(){count=2;delay=0;for(const g of posts){g.cool=0;g.mesh.position.copy(g.p);g.mesh.rotation.y=0;scene.add(g.mesh)}},
    clear(){for(const m of shots)m.removeFromParent();for(const g of posts)g.mesh.removeFromParent()},
    loot(kind){if(kind==="powder")supply()},
    waveClear(){supply()},
    hud(){
      const gun=nearby();
      button.classList.toggle("ready",!!gun && !gun.cool);
      ctx.setT("ordnance",gun ? "Cannon\n"+(gun.cool?Math.ceil(gun.cool)+"s":"Fire") : "Grenade\n"+count);
    }
  };
}
