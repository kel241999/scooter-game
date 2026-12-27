// Close cover is a face of an existing solid. No invisible collision geometry.
const { min, max, abs, hypot, atan2, sin, cos } = Math;
const prices = [20, 45, 80];
const training = [
  ["Soft soles", "Move 10% faster while sneaking. Guards hear you only at close range."],
  ["Still breath", "Slow enemy recognition by 30% and break pursuit sooner."],
  ["Veil of ash", "Ambush from up to 2.6 m away and recover 20 stamina on a silent kill."],
];
export function createStealth(ctx) {
  const { P, W, $, SND } = ctx;
  const rank = () => Number.isInteger(P.stealth) ? max(0,min(3,P.stealth)) : 0;
  let face = null, peek = false, lean = 0, suspicion = 0, seen = false;
  const readout = document.createElement("div");
  readout.id = "concealment";
  readout.style.cssText = "font:600 11px system-ui;letter-spacing:.04em;color:#bbdcca;margin-top:4px";
  $("left").append(readout);
  function reset() {
    face=null; peek=seen=false; lean=suspicion=0; if (!readout.hidden) readout.hidden=true;
  }
  function attach(p) {
    let closest=.7, chosen=null;
    for(const wall of W.walls) {
      const [x,z,w,d,h]=wall;
      if (h<.7 || (w<.27 && d<.27)) continue;
      const dx=p.x-x, dz=p.z-z, gx=abs(dx)-w, gz=abs(dz)-d;
      if (gx>closest || gz>closest) continue;
      const alongX=gx>gz, gap=alongX?gx:gz, edge=alongX?gz:gx;
      if (gap<0 || gap>=closest || edge>.07) continue;
      closest=gap;
      const nx=alongX?Math.sign(dx):0, nz=alongX?0:Math.sign(dz);
      chosen={wall,nx,nz,low:h<=1.38};
    }
    return chosen;
  }
  // Aim over a crate or step out physically at a corner. The gun, player's
  // collision center, and enemy sight checks move together.
  function move(dt, active, aim, moving) {
    seen=false; suspicion=0;
    if (!active) {reset();return}
    const a=ctx.player,p=a.p;
    if (!face || moving || !W.walls.includes(face.wall)) face=attach(p);
    if (!face) {peek=false;lean=0;return}
    const {wall,nx,nz,low}=face, [x,z,w,d]=wall;
    const gap=nx?(p.x-x)*nx-w:(p.z-z)*nz-d;
    const u=nx?p.z-z:p.x-x, extent=nx?d:w;
    if (gap>.78 || gap<0 || abs(u)>extent+.56) {face=null;peek=false;lean=0;return}
    const edge=abs(u)>extent-.52, side=u<0?-1:1;
    peek=aim && (low || edge);
    const travel=dt*4.8;
    let step=0;
    if (!moving) {
      if (edge && !low && peek && face.anchor===undefined) face.anchor=u;
      if (face.anchor!==undefined) {
        const to=peek ? side*(extent+.4) : face.anchor;
        step=max(-travel,min(travel,to-u));
        if (!peek && abs(step)<.01) delete face.anchor;
      }
      const snap=max(-travel,min(travel,.38-gap));
      ctx.solidMove(a,nx*snap+(nz?step:0),nz*snap+(nx?step:0));
    }
    const right=nx?(-sin(ctx.yaw)*side):(cos(ctx.yaw)*side);
    lean=ctx.damp(lean,low ? 0 : peek ? .21*right : -.11,13,dt);
  }
  function ambush(a) {
    if (!ctx.sneak || !a || a.hp<=0 || a.alert || a.big || a.R.boss || a.rise>0) return false;
    const p=ctx.player.p, x=p.x-a.p.x,z=p.z-a.p.z,d=hypot(x,z);
    return d<=(rank()>=3?2.6:2.05) && x*sin(a.yaw)+z*cos(a.yaw)>.36*d && W.clear(p,a.p,.62);
  }
  const covered = () => !!face && !peek;
  const canSee = (a,t) => W.clear(a.p,t.p,t===ctx.player && covered() ? .62 : 1.3);
  function watch(a,t,d,dt) {
    if (a.big && ctx.sneak && t===ctx.player) seen=true;
    if (a.big || t!==ctx.player || !ctx.sneak || ctx.player.down) {
      if (!a.alert && (a.z || (d<ctx.rules.detection && W.clear(a.p,t.p,1.3)))) a.alert=true;
      a.unseen=0; a.aware=a.alert?1:0;
      return false;
    }
    const level=rank(), range=(a.z?8:ctx.rules.detection*.63)*(level>=1 ? .83 : 1);
    const rear=(t.p.x-a.p.x)*sin(a.yaw)+(t.p.z-a.p.z)*cos(a.yaw);
    const hears=d<(level>=1 ? .66 : .92);
    const visible=d<range && (hears || rear<-.08*d) && canSee(a,t);
    if (visible) {
      a.unseen=0;
      a.aware=min(1,(a.aware||0)+dt*(hears?4:2.1)*(level>=2 ? .7 : 1));
      if (a.aware>=1) a.alert=true;
    } else {
      a.unseen=(a.unseen||0)+dt;
      a.aware=max(0,(a.aware||0)-dt*1.3);
      if (a.alert && !a.R.boss && a.unseen>(level>=2?1.25:2.1) && !a.wind) {
        a.alert=false; a.melee=false; a.search=2.8;
      }
    }
    if (a.alert && d<range+3) seen=true;
    else suspicion=max(suspicion,a.aware);
    // Give the player a short opportunity to slip behind a searching walker.
    // It then turns to investigate instead of freezing the wave.
    if (a.z && !a.alert) {
      a.search=(a.search??2.8)-dt;
      if (a.search<=0) {a.alert=true;return false}
      a.want=0;return true;
    }
    return false;
  }
  function execute(a) {
    const p=ctx.player;
    p.slash=.4; p.combo=0; p.cut=new Set(); p.thrown=true; p.silent=true;
    p.yaw=atan2(p.p.x-a.p.x,p.p.z-a.p.z);
    const at=a.body.P[2].clone(), dir=a.p.clone().sub(p.p).normalize();
    ctx.damage(a,a.hp+50,{flat:true,soft:true,how:"blade",i:2,at,dir,force:1.2,silent:true});
    if(rank()>=3)ctx.stamina(20);
    SND.play("swing",.18); ctx.notify("Silent takedown",1.15);
  }
  function hud() {
    if (readout.hidden===ctx.sneak) readout.hidden=!ctx.sneak;
    if (readout.hidden)return;
    const state=seen?"Spotted":suspicion>0?"Suspicion "+Math.ceil(suspicion*100)+"%":"Hidden";
    const hint=!face?"":peek?" · Exposed":face.low?" · Aim over cover":" · Wall cover";
    if (readout.textContent===state+hint) return;
    readout.textContent=state+hint;
    readout.style.color=seen?"#ff987c":suspicion?"#ffda89":"#bbdcca";
  }
  function render(box) {
    const n=rank(), scrap=ctx.sys.items.balance.scrap;
    $("level").textContent="Stealth "+n+" / 3 · "+scrap+" scrap";
    $("progress").textContent="Sneak near a wall or crate. Aim to peek over a barrier or around a corner. Approach from behind and tap Ambush.";
    ctx.showArm(ctx.blades[P.blade].id);
    const cards=document.createElement("div"); box.replaceChildren(cards);
    training.forEach(([title,text],i)=>{
      const b=document.createElement("button");
      const cost=prices[i], own=i<n;
      b.disabled=i!==n || scrap<cost || ctx.inTrial();
      b.className=own?"active":b.disabled?"locked":"";
      for(const [tag,value] of [["strong",title],["em",text],["span",own?"Learned":i>n?"Requires "+training[i-1][0]:ctx.inTrial()?"Leave the proving ground":(scrap<cost?"Needs ":"Train · ")+cost+" scrap"]]){
        const el=document.createElement(tag); el.textContent=value;b.append(el);
      }
      b.onclick=()=>{
        if (ctx.inTrial() || rank()!==i || ctx.sys.items.balance.scrap<cost) return;
        P.items.scrap-=cost;P.stealth=n+1;ctx.save();SND.play("gain");render(box);
      };
      cards.append(b);
    });
  }
  return {start:reset,clear:reset,move,watch,ambush,execute,canSee,hud,rank,
    get lean(){return lean},get covered(){return covered()},get peeking(){return peek},
    get facing(){return face && !peek?atan2(-face.nx,-face.nz):null},
    panel:{id:"stealth",label:"Stealth",render}};
}
