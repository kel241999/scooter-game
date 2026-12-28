// A quartermaster hid his combination in three inventory tallies.
// Landmarks stay familiar, but the tallies and safe's reading order change each run.
const sites = {
  yard: [
    ["Quill","where the hands slept", -5,10],
    ["Sheaf","under the packing-shed eaves",5,-4.5],
    ["Wheel","beside the drying barn",10,-9],
  ],
  estate: [
    ["Quill","inside the plantation house where the charter was kept",1,-14],
    ["Sheaf","inside the southern cabin by the harvest rows",-9,12],
    ["Wheel","on the planks at Cedar Ferry’s landing",-12,4],
  ],
  crossing: [
    ["Quill","beside the field telegraph",2,-12],
    ["Sheaf","outside the western barn",-7,-10],
    ["Wheel","by the town well",-3,8],
  ]
};
const seals=["✒","≋","⊕"];
function shuffled(values){
  const copy=[...values];
  for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}
  return copy;
}
function tally(n){return "||||/".slice(0,Math.min(5,n))+(n>5?" "+"|".repeat(n-5):"");}

export function createCache(ctx,{spot,chestShape,hinge,material,drop,unlockGun}){
  const {T,$,scene}=ctx, root=new T.Group(), plaques=[], cacheProps=[];
  const dialog=$("safeDial"), action=$("cacheUse"), journal=$("cacheJournal");
  let order=[],entry="",focus=null,active=false,dialPaused=false,arm, safe, keyIndex;
  const block=new T.BoxGeometry(), dial=new T.CylinderGeometry(.17,.17,.08,16);
  const iron=new T.MeshStandardMaterial({color:0x394846,roughness:.72});
  const brass=new T.MeshStandardMaterial({color:0xc19652,metalness:.4,roughness:.52});
  function mesh(parent,geometry,mat,x,y,z,w=1,h=1,d=1){
    const m=new T.Mesh(geometry,mat);m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=true;parent.add(m);return m;
  }
  function place(x,z){
    const [u,v]=spot(x,z,.7),group=new T.Group();group.position.set(u,0,v);root.add(group);return group;
  }
  function sign(parent,word,marks,clue=false){
    const canvas=document.createElement("canvas");canvas.width=384;canvas.height=192;
    const ink=canvas.getContext("2d");ink.fillStyle="#29271f";ink.fillRect(0,0,384,192);
    ink.strokeStyle="#ba9959";ink.lineWidth=6;ink.strokeRect(8,8,368,176);
    ink.fillStyle="#ffe6b1";ink.textAlign="center";ink.font="bold 44px Georgia";ink.fillText(word,192,76);
    ink.font="bold 46px monospace";ink.fillText(marks,192,148);
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    const mat=new T.SpriteMaterial({map:texture});const sprite=new T.Sprite(mat);sprite.scale.set(1.4,.7,1);sprite.position.y=clue?1.5:1.85;parent.add(sprite);
  }
  function start(map){
    clear();active=true;scene.add(root);
    const digits=shuffled([1,2,3,4,5,6,7,8,9]);order=shuffled([0,1,2]);keyIndex=order[0];
    sites[map].forEach(([name,hint,x,z],i)=>{
      const g=place(x,z);mesh(g,block,brass,0,.63,0,.08,1.26,.08);
      sign(g,seals[i]+" "+name,tally(digits[i]),true);
      plaques.push({g,name,hint,n:digits[i],read:false});
    });
    const locations={yard:[[-5,16],[-8,-15]],crossing:[[5,7],[2,-18]],estate:[[11,7],[-17,3]]};
    const [chestAt,safeAt]=locations[map];
    const chest=place(...chestAt),vault=place(...safeAt);
    mesh(chest,chestShape.body,material,0,0,0);
    const lid=mesh(chest,chestShape.lid,material,...hinge);
    arm={g:chest,part:lid,opened:false};sign(chest,"ARMORY","BRASS KEY");
    mesh(vault,block,iron,0,.62,0,1.14,1.24,.85);
    const door=new T.Group();door.position.set(-.53,.62,.45);vault.add(door);
    mesh(door,block,iron,.53,0,0,1.06,1.12,.09);
    mesh(door,dial,brass,.55,0,.08).rotation.x=Math.PI/2;
    safe={g:vault,part:door,opened:false};sign(vault,"PAY SAFE",order.map(i=>seals[i]).join("  "));
    cacheProps.push(arm,safe);notes();
    ctx.notify("Quartermaster’s trail · Open the radar chart for three landmark riddles.",5);
  }
  function notes(){
    journal.hidden=!active;if(!active)return;
    journal.textContent=plaques.map((p,i)=>p.name+" · "+(p.read?tally(p.n):p.hint)+(i===keyIndex?" [brass key]":"")).join("  /  ")+
      ". Teal squares mark the caches. Brass key opens the armory. Read the safe’s stamps from left to right.";
  }
  function clear(){
    if(dialog.open)dialog.close();dialPaused=false;
    root.traverse(o=>{if(o.isSprite){o.material.map.dispose();o.material.dispose();}});
    root.clear();root.removeFromParent();plaques.length=cacheProps.length=0;
    active=false;focus=null;arm=safe=null;action.hidden=journal.hidden=true;
  }
  function reward(box){
    if(box.opened)return;
    box.opened=true;
    const high=box===safe;
    if(high)box.part.rotation.y=-1.65;else box.part.rotation.x=-1.9;
    const pool=high?["henry","spencer","shotgun","colt","judgment","raygun"]:["shotgun","spencer","colt","henry"];
    const gun=pool.map(id=>ctx.guns.find(g=>g.id===id)).find(g=>g&&!ctx.owns(g));
    if(gun)unlockGun(gun);else{ctx.refill();ctx.notify("Quartermaster’s reserve · Ammunition replenished",3);}
    const pos=box.g.position;
    for(const kind of high?["ember","item","item","powder","scrap"]:["item","tonic","scrap"])
      drop(kind,pos,{from:.7,near:.8,far:1.45,luck:high?1.2:.55,n:kind==="scrap"?10:1});
    ctx.SND.play("gain",.65);ctx.run("loot","chest",{p:pos,tier:high?3:2,opened:true});
  }
  function nearby(){
    if(!active||ctx.over||ctx.player.down||ctx.player.hp<=0)return null;
    const p=ctx.player.p;
    return [...plaques,...cacheProps].filter(o=>!o.opened&&p.distanceTo(o.g.position)<=2.2&&ctx.W.clear(p,o.g.position,.85))
      .sort((a,b)=>p.distanceToSquared(a.g.position)-p.distanceToSquared(b.g.position))[0]||null;
  }
  function hud(){
    focus=nearby();action.hidden=!focus;
    if(focus)action.textContent=(focus===safe?"Inspect safe":focus===arm?"Open armory":"Rub "+focus.name)+" · H";
  }
  function leave(){
    if(!dialog.open)return;dialog.close();
    if(dialPaused){dialPaused=false;ctx.chartPause(false);}
  }
  function press(d){
    if(!dialog.open)return;
    if(ctx.over||ctx.player.down||ctx.player.hp<=0||nearby()!==safe){leave();return;}
    entry+=d;$("dialEntry").textContent=entry.padEnd(3,"·");
    if(entry.length<3)return;
    if(entry===order.map(i=>plaques[i].n).join("")){
      leave();reward(safe);hud();
    }else{entry="";$("dialEntry").textContent="Wrong combination · Try again";}
  }
  function use(){
    if(!ctx.running||dialog.open)return;
    const f=nearby();if(!f)return;
    if(f===arm){
      if(plaques[keyIndex].read)reward(arm);
      else ctx.notify("Key tied behind the "+plaques[keyIndex].name+" tally. Check the radar chart.",4);
    }else if(f===safe){
      if(plaques.some(p=>!p.read)){ctx.notify("Three tally rubbings fit the safe. Check the radar chart for the missing marks.",4);return;}
      if(!ctx.sys.net?.role){dialPaused=ctx.chartPause(true);if(!dialPaused)return;}
      entry="";$("dialEntry").textContent="···";
      $("dialOrder").textContent=order.map(i=>plaques[i].name).join(" → ");
      $("dialNotes").textContent=plaques.map(p=>p.name+"  "+tally(p.n)).join("   /   ");
      dialog.showModal();
    }else{
      f.read=true;notes();ctx.SND.play("click",.65);
      ctx.notify(f.name+" rubbing · "+tally(f.n)+(f===plaques[keyIndex]?" · Brass armory key recovered":""),4);
    }
    hud();
  }
  action.onclick=use;$("dialBack").onclick=leave;
  dialog.oncancel=e=>{e.preventDefault();leave();};
  for(let i=1;i<=9;i++){
    const b=document.createElement("button");b.textContent=i;b.onclick=()=>press(String(i));$("dialKeys").append(b);
  }
  dialog.onkeydown=e=>{e.stopPropagation();if(/^[1-9]$/.test(e.key)&&!e.repeat){e.preventDefault();press(e.key);}};
  return {start,clear,hud,use,get dialOpen(){return dialog.open;},get markers(){return active?cacheProps.filter(b=>!b.opened).map(b=>b.g.position):[];},
    get stations(){return plaques;},get containers(){return cacheProps;}};
}
