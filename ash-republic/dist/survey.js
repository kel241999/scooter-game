/* Tolliver's field chart. Only the terrain survives a run. Last sightings are
   a snapshot taken overhead, never a live feed of a hidden enemy. */
export function survey(ctx) {
  const { $, W, P, V } = ctx, {hypot, sin, cos, min, max, PI} = Math;
  const dialog=$("chart"), canvas=$("paper"), ink=canvas.getContext("2d");
  document.body.append(dialog);
  const X=x=>300+x*13, Z=z=>294+z*13;
  let pin, flight, wait=0, contacts=[], center, radius, grid, age=0;
  const ready=()=>!flight && wait<=0;
  const here=()=>ctx.player.p;
  function savePin() {
    if (ctx.inTrial()) return;
    if (pin) P.chartPin = [pin.x, pin.z];
    else delete P.chartPin;
    ctx.save();
  }
  function start() {
    contacts=[]; wait=0; flight=pin=null;
    const saved = P.chartPin;
    if (!ctx.inTrial() && Array.isArray(saved) && saved.length === 2 &&
        saved.every(Number.isFinite) && Math.abs(saved[0]) <= 21 && saved[1] >= -21 && saved[1] <= 22) {
      pin = V(saved[0], 0, saved[1]);
    }
    const old=P.chart;
    grid=typeof old==="string" && /^[01]{484}$/.test(old) ? old.split("") : Array(484).fill("0");
    reveal(here(),4);
    $("report").textContent="";
  }
  function reveal(p,r) {
    for(let i=0;i<484;i++) if(hypot((i%22)*2-21-p.x,Math.floor(i/22)*2-20.5-p.z)<=r) grid[i]="1";
  }
  function dot(p,color,r,box=false) {
    ink.fillStyle=color; ink.beginPath();
    if(box) ink.rect(X(p.x)-r,Z(p.z)-r,2*r,2*r);
    else ink.arc(X(p.x),Z(p.z),r,0,PI*2);
    ink.fill(); ink.strokeStyle="#171912"; ink.lineWidth=2; ink.stroke();
  }
  function paint() {
    ink.fillStyle="#262b29";ink.fillRect(0,0,600,600);
    ink.save();ink.beginPath();
    grid.forEach((v,i)=>{if(v==="1")ink.rect(14+i%22*26,15+Math.floor(i/22)*26,26,26)});
    ink.clip();ink.fillStyle="#cdbb8d";ink.fillRect(0,0,600,600);
    ink.fillStyle="#b59a69";ink.fillRect(X(-2.1),0,54,600);
    for(const [x,z,w,d,h] of W.walls) {
      ink.fillStyle=h>2?"#574a37":"#877045";
      ink.fillRect(X(x-w),Z(z-d),max(3,w*26),max(3,d*26));
    }
    for(const [x,z,r] of W.posts) if(r>.18) dot({x,z},"#7e6845",max(2,r*12));
    ink.restore();
    ink.strokeStyle="#98886565";ink.lineWidth=1;
    for(let i=0;i<=11;i++) {
      const x=14+i*52;
      ink.beginPath();ink.moveTo(x,15);ink.lineTo(x,587);ink.moveTo(14,x+1);ink.lineTo(586,x+1);ink.stroke();
    }
    ink.font="bold 22px Georgia";ink.fillStyle="#ffedbd";ink.fillText("N ↑",26,45);
    if(age<30) for(const p of contacts) dot(p,"#d44230",p.big?12:7);
    for(const c of ctx.sys.loot.chests) if(!c.opened && grid[Math.floor((c.p.z+21.5)/2)*22+Math.floor((c.p.x+22)/2)]==="1") dot(c.p,"#ffcf47",9,true);
    for (const g of ctx.sys.ordnance.posts) dot(g.p,"#84c3fa",9,true);
    const grave=ctx.sys.loot.grave;
    if(grave) dot(grave,"#dcb0ff",10,true);
    if(pin) {
      ink.beginPath();ink.arc(X(pin.x),Z(pin.z),13*range(),0,PI*2);
      ink.strokeStyle="#f5db87";ink.lineWidth=3;ink.setLineDash([8,7]);ink.stroke();ink.setLineDash([]);
      dot(pin,"#fff4d0",8,true);
    }
    const p=here();ink.save();ink.translate(X(p.x),Z(p.z));ink.rotate(-ctx.yaw);
    ink.beginPath();ink.moveTo(0,-17);ink.lineTo(12,12);ink.lineTo(0,7);ink.lineTo(-12,12);ink.closePath();
    ink.fillStyle="#65f4db";ink.fill();ink.strokeStyle="#15251d";ink.stroke();ink.restore();
    $("charted").textContent=Math.round(grid.filter(v=>v==="1").length/4.84)+"% mapped";
    $("sendBird").disabled=!ready() || !pin;
    $("sendBird").textContent=flight?"In flight":wait>0?"Resting · "+Math.ceil(wait)+"s":"Send Tolliver";
    $("pinText").textContent=pin?"Target · "+Math.round(hypot(pin.x-p.x,pin.z-p.z))+" m":"Tap the chart to set a target.";
  }
  function range(){return ctx.sys.pets.active==="raven"?12+ctx.sys.pets.levelOf("raven"):9}
  function close(){if(dialog.open){dialog.close();ctx.chartPause(false)}}
  function open(){
    if(dialog.open)return close();
    if(!ctx.running || ctx.over || ctx.player.down)return;
    if(!ctx.chartPause(true))return;
    dialog.showModal();paint();
  }
  $("radar").onclick=open;
  $("chartClose").onclick=close;
  dialog.oncancel=e=>{e.preventDefault();close()};
  canvas.onclick=e=>{
    const b=canvas.getBoundingClientRect();
    pin=V(max(-21,min(21,((e.clientX-b.left)*600/b.width-300)/13)),0,
      max(-21,min(22,((e.clientY-b.top)*600/b.height-294)/13)));
    savePin();
    paint();
  };
  $("erasePin").onclick=()=>{pin=null;savePin();paint()};
  $("sendBird").onclick=()=>{
    if(!ready() || !pin)return;
    center=pin.clone();radius=range();
    flight={phase:"out",target:center.clone(),elapsed:0,seen:[]};
    close();ctx.notify("Tolliver is scouting your mark.",1.7);
  };
  // Fly to the chosen area, bank over it and return to the moving player.
  function fly(dt,at) {
    const f=flight, p=here();
    f.elapsed+=dt;
    let h=6.8;
    if(f.phase==="out" && hypot(at.x-center.x,at.z-center.z)<.6) {
      f.phase="circle";f.elapsed=0;
    }
    if(f.phase==="circle"){
      const a=min(1,f.elapsed/2.4)*PI*2;
      f.target.set(center.x+3*sin(a),0,center.z+3*(1-cos(a)));
      if(f.elapsed>=2.4){
        f.seen=ctx.foes.filter(q=>q.hp>0 && center.distanceTo(q.p)<radius)
          .map(q=>({x:q.p.x,z:q.p.z,big:q.big||q.R.boss}));
        f.phase="home";
      }
    }
    if(f.phase==="home"){
      f.target.copy(p);
      const dist=hypot(at.x-p.x,at.z-p.z);
      h=min(6.8,2+dist*.7);
      if(dist<1.3 && at.y<3.1){
        reveal(center,radius);contacts=f.seen;age=0;
        if(!ctx.inTrial()){P.chart=grid.join("");ctx.save()}
        flight=null;wait=radius>9?6:12;
        ctx.SND.play("gain",.45);
        ctx.notify("Chart updated · "+contacts.length+" enemies sighted",2.4);
        return false;
      }
    }
    f.target.y=h;
    const speed=radius>9?16:11;
    at.lerp(f.target,min(1,dt*speed/max(.01,at.distanceTo(f.target))));
    return true;
  }
  function tick(dt){wait=max(0,wait-dt);age+=dt}
  function hud(){
    const text=flight?({out:"Flying",circle:"Scanning",home:"Returning"})[flight.phase] :
      pin?Math.round(here().distanceTo(pin))+" m":"Map";
    ctx.setT("report",text);
  }
  return {start,tick,hud,open,fly,get flight(){return flight},get pin(){return pin},get visible(){return dialog.open}};
}
