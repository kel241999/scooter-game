/* Tolliver's field chart. Only the terrain survives a run. Last sightings are
   a snapshot taken overhead, never a live feed of a hidden enemy. */
export function survey(ctx) {
  const { $, W, P, V } = ctx, {hypot, sin, cos, min, max, PI} = Math;
  const dialog=$("chart"), canvas=$("paper"), ink=canvas.getContext("2d");
  document.body.append(dialog);
  let scale=13, originZ=294, chartKey="chart", pinKey="chartPin";
  const X=x=>300+x*scale, Z=z=>originZ+z*scale;
  const worldX=pixel=>(pixel-300)/scale, worldZ=pixel=>(pixel-originZ)/scale;
  const surveyPoint=V();
  let pin, flight, wait=0, contacts=[], center, radius, grid, age=0;
  const ready=()=>!flight && wait<=0;
  const here=()=>ctx.player.p;
  function savePin() {
    if (ctx.inTrial()) return;
    if (pin) P[pinKey] = [pin.x, pin.z];
    else delete P[pinKey];
    ctx.save();
  }
  function start() {
    contacts=[]; wait=0; flight=pin=null;
    const river=ctx.riverBattle;
    scale=river ? 572/(W.EDGE.z1-W.EDGE.z0+4) : 13;
    originZ=river ? 301-(W.EDGE.z1+W.EDGE.z0)*scale/2 : 294;
    chartKey=river ? "riverChart":ctx.estateBattle ? "estateChart":"chart";pinKey=river ? "riverPin":ctx.estateBattle ? "estatePin":"chartPin";
    dialog.querySelector("h2").textContent=ctx.estateBattle ? "Red Bank" : river ? "New River" : ctx.yardMap ? "Freeman Yard" : "Bell’s Crossing";
    const saved = P[pinKey];
    if (!ctx.inTrial() && Array.isArray(saved) && saved.length === 2 &&
        saved.every(Number.isFinite) && Math.abs(saved[0]) <= W.EDGE.x && saved[1] >= W.EDGE.z0 && saved[1] <= W.EDGE.z1) {
      pin = V(saved[0], 0, saved[1]);
    }
    const old=P[chartKey];
    grid=typeof old==="string" && /^[01]{484}$/.test(old) ? old.split("") : Array(484).fill("0");
    reveal(here(),4);
    $("report").textContent="";
  }
  function reveal(p,r) {
    for(let i=0;i<484;i++) if(hypot(worldX(27+i%22*26)-p.x,worldZ(28+Math.floor(i/22)*26)-p.z)<=r) grid[i]="1";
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
    ink.fillStyle="#b59a69";ink.fillRect(X(-2.1),0,4.2*scale,600);
    for(const [x,z,w,d,h] of W.walls) {
      ink.fillStyle=h<.1?"#60858a":h>2?"#574a37":"#877045";
      ink.fillRect(X(x-w),Z(z-d),max(3,w*2*scale),max(3,d*2*scale));
    }
    for(const [x,z,r] of W.posts) if(r>.18) dot({x,z},"#7e6845",max(2,r*scale));
    ink.restore();
    ink.strokeStyle="#98886565";ink.lineWidth=1;
    for(let i=0;i<=11;i++) {
      const x=14+i*52;
      ink.beginPath();ink.moveTo(x,15);ink.lineTo(x,587);ink.moveTo(14,x+1);ink.lineTo(586,x+1);ink.stroke();
    }
    ink.font="bold 22px Georgia";ink.fillStyle="#ffedbd";ink.fillText("N ↑",26,45);
    if(age<30) for(const p of contacts) dot(p,"#d44230",p.big?12:7);
    for(const c of ctx.sys.loot.chests) if(!c.opened && grid[Math.floor((Z(c.p.z)-15)/26)*22+Math.floor((X(c.p.x)-14)/26)]==="1") dot(c.p,"#ffcf47",9,true);
    for(const pos of ctx.sys.loot.cache.markers) dot(pos,"#66e6cb",9,true);
    for (const g of ctx.sys.ordnance.posts) dot(g.p,"#84c3fa",9,true);
    const grave=ctx.sys.loot.grave;
    if(grave) dot(grave,"#dcb0ff",10,true);
    if(pin) {
      ink.beginPath();ink.arc(X(pin.x),Z(pin.z),scale*range(),0,PI*2);
      ink.strokeStyle="#f5db87";ink.lineWidth=3;ink.setLineDash([8,7]);ink.stroke();ink.setLineDash([]);
      dot(pin,"#fff4d0",8,true);
    }
    const p=here();ink.save();ink.translate(X(p.x),Z(p.z));ink.rotate(-ctx.yaw);
    ink.beginPath();ink.moveTo(0,-17);ink.lineTo(12,12);ink.lineTo(0,7);ink.lineTo(-12,12);ink.closePath();
    ink.fillStyle="#65f4db";ink.fill();ink.strokeStyle="#15251d";ink.stroke();ink.restore();
    $("charted").textContent=Math.round(grid.filter(v=>v==="1").length/4.84)+"% mapped";
    $("sendBird").disabled=!ready() || !pin;
    $("sendBird").textContent=flight?"In flight":wait>0?"Resting · "+Math.ceil(wait)+"s":"Survey sector";
    $("pinText").textContent=pin?"Target · "+Math.round(hypot(pin.x-p.x,pin.z-p.z))+" m":"Tap the chart to set a target.";
  }
  function range(){return 9}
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
    pin=V(max(-W.EDGE.x,min(W.EDGE.x,worldX((e.clientX-b.left)*600/b.width))),0,
      max(W.EDGE.z0,min(W.EDGE.z1,worldZ((e.clientY-b.top)*600/b.height))));
    savePin();
    paint();
  };
  $("erasePin").onclick=()=>{pin=null;savePin();paint()};
  $("sendBird").onclick=()=>{
    if(!ready() || !pin)return;
    center=pin.clone();radius=range();
    surveyPoint.copy(here());flight={phase:"out",target:center.clone(),elapsed:0,seen:[]};
    close();ctx.notify("Surveying the marked sector.",1.7);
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
        if(!ctx.inTrial()){P[chartKey]=grid.join("");ctx.save()}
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
  function tick(dt){if(flight)fly(dt,surveyPoint);wait=max(0,wait-dt);age+=dt}
  function hud(){
    const text=flight?({out:"Flying",circle:"Scanning",home:"Returning"})[flight.phase] :
      pin?Math.round(here().distanceTo(pin))+" m":"Map";
    ctx.setT("report",text);
  }
  return {start,tick,hud,open,fly,get flight(){return flight},get pin(){return pin},get visible(){return dialog.open}};
}
