import {speak} from "./voices.js";
import {fieldProp,skinMat} from "./people.js";
// Cedar Ferry is a fictional Native nation in the alternate-history campaign.
export function redBank(c){
  const {V,player,actor,allies,foes,notify,warn,show,gone}=c;
  const book=V(-9,0,12), hall=V(1,0,-14), ferry=V(-12,0,3);
  const props=new c.T.Group(),finish=skinMat(0,true);c.scene.add(props);
  const volumes=[book,hall].map((p,i)=>{
    const model=fieldProp("register",finish);
    model.position.set(p.x+(i?4.65:1.65),.69,p.z+(i?-2.7:-1.2));props.add(model);return model;
  });
  const sealMaterial=new c.T.MeshBasicMaterial({color:new c.T.Color(1.8,.67,2.15)});
  const seal=new c.T.Mesh(new c.T.TorusGeometry(.34,.023,6,4),sealMaterial);
  props.add(seal);seal.visible=false;
  const escapeRoute=[V(1,0,-9),V(1,0,-5),V(-4,0,0),ferry];
  let general=null,clock=0,step=0,people=[];
  const state={stage:"council",target:V(-5,0,16),objective:"Meet the Cedar Ferry delegation",tick,close};
  function line(text){speak(text);const el=document.getElementById("dispatch");el.textContent=text;el.hidden=false;}
  function point(stage,target,objective){Object.assign(state,{stage,target,objective});}
  function leader(name,x,z,hp){
    general=actor("lodge",x,z,hp);general.title=name;general.alert=true;
    general.body.mat.color.setRGB(.66,.52,.86);foes().push(general);c.boss(general);clock=2.8;step=0;seal.visible=true;
    point(name.includes("Pike")?"square":"compass",general.p,"Defeat "+name);
  }
  function strike(dt){
    seal.position.copy(general.p).y=2.35;seal.rotation.y+=dt*1.4;seal.rotation.z+=dt;
    seal.scale.setScalar(1+.15*Math.sin(clock*3));
    if((clock-=dt)>0||general.hp<=0)return;
    const p=player.p.clone();step++;
    if(state.stage==="square"){
      warn(p,2.4,1.55,true);
      if(general.hp<general.max*.55)warn(p.clone().add(V(2.6,0,0)),1.7,2.2,true);
    }else{
      warn(general.p.clone(),Math.min(15,general.p.distanceTo(p)+3),1.8,true,"wave");
      if(step%2===0)warn(p,2.1,2,false);
    }
    clock=general.hp<general.max*.5?4:5.8;
  }
  function tick(dt){
    const near=(p,r=2)=>player.p.distanceTo(p)<r;
    if(state.stage==="council"&&near(state.target,3)){
      line("Mara Reed · Cedar Ferry’s council sent us for our ferry and our kin. The families here picked tonight. We take the landing together.");
      point("book",book,"Enter the south cabin and recover the families’ route book");
    }else if(state.stage==="book"&&near(book)){
      volumes[0].visible=false;c.unlock("shield");line("Isaiah · Their routes are marked. Take the buckler by the door. I’ll bring the families to Mara.");
      leader("General Pike · Square of Ash",-1,0,360);
    }else if(state.stage==="square"||state.stage==="compass"){
      strike(dt);
      if(general.hp<=0){seal.visible=false;
        if(state.stage==="square"){
          line("Mara · Pike carried a Freemason’s square. The officers of the Ash Lodge use theirs to burn whatever land they claim. Their charter is inside.");
          point("charter",hall,"Enter the plantation house and seize the Ash Lodge charter");c.boss(null);
        }else{
          c.unlock("armor");c.boss(null);
          line("Mara · Their seals are broken. Bring everyone to the landing. We have boats enough.");
          people=[actor("ruth",1,-12),actor("eli",1,-13)];
          for(const a of people){a.gun.removeFromParent();a.gun=null;a.routeIndex=0;}
          point("escort",ferry,"Escort both freed residents to Cedar Ferry’s landing");
        }
      }
    }else if(state.stage==="charter"&&near(hall)){
      volumes[1].visible=false;line("General Voss · That charter bears my seal. Look down, Freeman. You’re standing inside my compass.");
      leader("General Voss · Brass Compass",2,-5,470);
    }else if(state.stage==="escort"){
      for(const [i,a] of people.entries()){
        const target=escapeRoute[a.routeIndex];
        if(a.p.distanceTo(target)<.5 && a.routeIndex<escapeRoute.length-1)a.routeIndex++;
        else if(a.p.distanceTo(target)>.45 && a.p.distanceTo(player.p)<22)c.walk(a,target,dt,i);
        show(a,dt);
      }
      if(near(ferry,3)&&people.every(a=>a.p.distanceTo(ferry)<3.4)){point("won",ferry,"Red Bank liberated");c.gain(120,"Cedar Ferry holds the landing");return true;}
    }
    return false;
  }
  function close(){props.removeFromParent();seal.geometry.dispose();sealMaterial.dispose();finish.dispose();for(const a of people)gone(a);document.getElementById("dispatch").hidden=true;}
  player.p.set(0,0,18);
  allies.push(actor("ruth",-5,16),actor("eli",-4,17),actor("guard",-6,15));
  allies[0].body.mat.color.setRGB(.60,.88,.76);
  line("Red Bank plantation · North Carolina, 1868. Three boats wait beyond the trees.");
  return state;
}
