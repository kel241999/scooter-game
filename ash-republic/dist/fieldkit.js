// Campaign relics share the career save and the existing weapon workbench.
export function fieldKit(c){
  const {T,scene,$,P}=c;
  const metal=new T.MeshStandardMaterial({color:0x655e54,metalness:.75,roughness:.45});
  const brass=new T.MeshStandardMaterial({color:0xa4804a,metalness:.6,roughness:.42});
  const shield=new T.Group(), plate=new T.Group();
  function piece(group,geo,mat,x,y,z){
    const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);mesh.castShadow=true;group.add(mesh);return mesh;
  }
  const face=piece(shield,new T.CylinderGeometry(.36,.31,.075,12),metal,0,0,0);face.rotation.x=Math.PI/2;
  piece(shield,new T.SphereGeometry(.105,12,8),brass,0,0,.047).scale.z=.52;
  for(let i=0;i<8;i++)piece(shield,new T.SphereGeometry(.018,6,4),brass,.30*Math.cos(i*Math.PI/4),.30*Math.sin(i*Math.PI/4),.04);
  const shell=piece(plate,new T.SphereGeometry(1,12,8),metal,0,0,0);shell.scale.set(.235,.27,.145);
  for(const x of [-.15,.15])piece(plate,new T.BoxGeometry(.045,.36,.035),brass,x,.04,.105);
  scene.add(shield,plate);shield.visible=plate.visible=false;
  let guarding=false;
  const state=()=>P.fieldRelics ||= {};
  const active=k=>c.inTrial() || !!state()[k];
  const worn=k=>active(k)&&state()[k+"On"]!==false;
  const heavy=()=>["shotgun","springfield","judgment"].includes(c.gun.id);
  const load=()=> (heavy()?3:1)+(worn("shield")?3:0)+(worn("armor")?4:0);
  const weight=()=>load()>=9?"Heavy":load()>=5?"Medium":"Light";
  function unlock(k){
    if(!state()[k]){state()[k]=true;c.save();c.notify(k==="shield"?"Foundry buckler unlocked · Hold Guard / L":"Riveted cuirass unlocked · Equipped",4);}
  }
  function guard(on){guarding=!!on&&c.running&&!c.over&&worn("shield")&&c.energy>=12;}
  const button=$("guard");
  button.onpointerdown=e=>{e.preventDefault();button.setPointerCapture(e.pointerId);guard(true);};
  button.onpointerup=button.onpointercancel=button.onlostpointercapture=()=>guard(false);
  function update(){
    const body=c.player.body;
    shield.visible=worn("shield")&&!c.over;plate.visible=worn("armor")&&!c.over;
    plate.position.copy(body.P[2]);plate.quaternion.copy(body.Q[2]);
    body.at(2,guarding?.06:.32,guarding?1.4:1.03,guarding?.44:.14,shield.position);shield.quaternion.copy(body.Q[2]);
    button.hidden=!worn("shield");button.classList.toggle("on",guarding);
  }
  return {guard,unlock,get guarding(){return guarding;},start(){guard(false);},clear(){guard(false);shield.visible=plate.visible=false;button.hidden=true;},
    view:update,filters:{
      taken(n,from){
        if(worn("armor"))n*=.78;
        if(guarding&&from&&c.energy>=12){
          const p=c.player.p,angle=Math.atan2(p.x-from.x,p.z-from.z);
          if(Math.cos(angle-c.yaw)>.32){c.stamina(-12);c.SND.play("thud",.54);return n*.22;}
        }return n;
      },
      rollSpeed(n){return n*(weight()==="Heavy"?.79:weight()==="Medium"?.93:1);},
      speed(n){return n*(guarding?.54:weight()==="Heavy"?.86:weight()==="Medium"?.96:1);},
      regen(n){return n*(guarding?.45:weight()==="Heavy"?.83:1);},
      dealt(n,a,o){const force=o?.how==="blade"||o?.how==="star"||heavy();return n*(1+((state().focus==="force"&&force)||(state().focus==="finesse"&&!force)?Math.min(8,c.stats().level)*.045:0));}
    },panel:{id:"relics",label:"Loadout",render(box){
      const add=(name,detail,label,fn)=>{const b=document.createElement("button");for(const [tag,value] of [["strong",name],["em",detail],["span",label]]){const e=document.createElement(tag);e.textContent=value;b.append(e);}b.onclick=fn;box.append(b);};
      box.replaceChildren();$("level").textContent=weight()+" load · "+load()+" weight";
      $("progress").textContent="Heavier kits shorten rolls and slow movement and stamina recovery. Reinforce weapons at the Workbench.";
      for(const [key,name,desc,how] of [["shield","Foundry buckler","Guard a frontal hit for 12 stamina.","Recover the route book at Red Bank."],["armor","Riveted cuirass","Absorbs 22% of incoming damage.","Defeat the second lodge general at Red Bank."]])
        add(name,desc,active(key)?(worn(key)?"Unequip":"Equip"):how,()=>{if(active(key)){state()[key+"On"]=!worn(key);guard(false);c.save();c.openPanel("relics");}});
      for(const [key,name,desc] of [["force","Force","Blades, muskets, coach guns and Judgment"],["finesse","Finesse","Revolvers, carbines, Henry and Lazarus"]])
        add(name,desc+" gain 4.5% damage per career level.",state().focus===key?"Selected":"Choose focus",()=>{state().focus=key;c.save();c.openPanel("relics");});
    }}};
}
