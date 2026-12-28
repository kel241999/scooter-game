import {hook} from "./engine.js";
// A brass receiving cabinet delivers a later firearm to the field.
export function relay(ctx){
  const {T,scene}=ctx, cabinet=new T.Group();
  const iron=new T.MeshStandardMaterial({color:0x343638,metalness:.75,roughness:.42});
  const brass=new T.MeshStandardMaterial({color:0x977348,metalness:.8,roughness:.3});
  const glass=new T.MeshStandardMaterial({color:0x8be7dd,emissive:0x328c84});
  for(const material of [iron,brass,glass])hook(material,"relay-cabinet");
  function part(geo,mat,x,y,z){
    const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;cabinet.add(m);return m;
  }
  part(new T.BoxGeometry(1.25,.85,.68),iron,0,.43,0);
  for(const x of [-.48,.48])part(new T.CylinderGeometry(.065,.085,.8,12),brass,x,1.18,0);
  const ring=part(new T.TorusGeometry(.37,.048,10,36),glass,0,1.33,0);
  const output=new T.Group();output.position.y=1.17;cabinet.add(output);
  scene.add(cabinet);cabinet.visible=false;
  const button=document.createElement("button");button.id="relayUse";button.style.cssText="position:absolute;left:50%;top:24%;transform:translateX(-50%);pointer-events:auto;z-index:5;min-height:44px;max-width:86vw;white-space:pre-line;text-align:center;line-height:1.3;background:#173635;color:#fff;border:1px solid #81d8ca;padding:7px 14px";
  document.querySelector("#hud").append(button);button.hidden=true;
  let result=null;
  function eligible(){return ctx.guns.find(g=>g.from===ctx.gun.id)}
  function near(){return cabinet.visible && ctx.running && !ctx.over && ctx.player.p.distanceTo(cabinet.position)<3.8}
  function use(){
    if(!near())return;
    const gun=eligible();
    if(!gun){
      if(!ctx.gun.from)ctx.select(0);
      hud();return;
    }
    if(!ctx.owns(gun)&&!ctx.inTrial()&&!ctx.sys.items.spend(25))return ctx.notify("The relay needs 25 scrap.",2);
    if(!ctx.owns(gun))ctx.find(gun.id);
    ctx.select(ctx.guns.indexOf(gun));ctx.refill();
    output.clear();result=ctx.weapon(gun.id);result.rotation.y=Math.PI/2;output.add(result);
    hud();ctx.SND.play("gain");ctx.notify(gun.name+" delivered and equipped",3);
  }
  function hud(){
    button.hidden=!near();if(button.hidden)return;
    const gun=eligible(),scrap=ctx.sys.items.balance.scrap;
    button.disabled=false;
    if(ctx.gun.from){
      button.textContent="Equipped: "+ctx.gun.name;button.disabled=true;
    }else if(!gun){
      button.textContent="Time relay · Tap to equip Springfield";
    }else if(ctx.owns(gun)||ctx.inTrial()){
      button.textContent="Tap to equip "+gun.name+" · Free";
    }else if(scrap<25){
      button.textContent="Collect "+(25-scrap)+" more scrap ("+scrap+"/25)\nPick up enemy loot or salvage spare gear";
      button.disabled=true;
    }else{
      button.textContent="Tap to upgrade · 25 scrap\n"+ctx.gun.name+" → "+gun.name;
    }
  }
  button.onclick=use;
  return {start(){
    cabinet.visible=true;output.clear();result=null;
    const p=ctx.player.p;
    for(const [x,z] of [[2,0],[-2,0],[0,2],[0,-2],[1,1]]){
      cabinet.position.set(p.x+x,0,p.z+z);if(!ctx.W.block(p.x+x,p.z+z,.65))break;
    }
  },clear(){cabinet.visible=false;button.hidden=true},tick(dt){ring.rotation.z+=dt;if(result)output.rotation.y+=dt*.65},
  hud,use};
}
