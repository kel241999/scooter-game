import {speak} from "./voices.js";
import {water} from "./landscape.js";
// New River, North Carolina, in the game's alternate 1868 campaign.
export function buildRiver(T,tex) {
  const root = new T.Group(), walls = [], batches = new Map();
  const box = new T.BoxGeometry(), cone = new T.ConeGeometry(1,1,8);
  const orb = new T.SphereGeometry(1,10,8), wheel = new T.TorusGeometry(.53,.055,6,20);
  const surface = new T.MeshStandardMaterial({roughness:.87, flatShading:true});
  const dummy = new T.Object3D();
  function part(parent, geo, color, x,y,z, w,h,d, rx=0,ry=0,rz=0) {
    let group = batches.get(parent);
    if (!group) batches.set(parent, group = new Map());
    let parts = group.get(geo);
    if (!parts) group.set(geo, parts = []);
    dummy.position.set(x,y,z); dummy.scale.set(w,h,d); dummy.rotation.set(rx,ry,rz); dummy.updateMatrix();
    parts.push([dummy.matrix.clone(),new T.Color(color)]);
  }
  const plank = (...args) => part(root,box,...args);
  function barrier(x,z,w,d,h,color) {
    plank(color,x,h/2,z,w,h,d);
    walls.push([x,z,w/2,d/2,h]);
  }
  function terrain(texture,width,length,y,repeatX,repeatZ) {
    const map=tex(texture,true); map.repeat.set(repeatX,repeatZ);
    const mesh=new T.Mesh(new T.PlaneGeometry(width,length), new T.MeshStandardMaterial({map,roughness:1}));
    mesh.rotation.x=-Math.PI/2; mesh.position.y=y; mesh.receiveShadow=true;root.add(mesh);
  }
  terrain("turf",153,167,-.025,33,36);
  terrain("dirt",8,125,.008,2,27);
  // Leave the bridge and a broad eastern ford passable.
  root.add(water(153,11,0,.046,-9));
  for (const [x,w] of [[-31.75,56.5],[15.25,23.5],[50,20]]) walls.push([x,-9,w/2,5.5,.07]);
  plank(0x928363,33,.06,-9,13,.08,11);
  for (let i=0;i<25;i++) plank(i%3 ? 0x826348 : 0x927658,0,.08,-16+i*.58,7,.15,.56);
  for (const x of [-3.7,3.7]) barrier(x,-9,.22,14,1.05,0x594534);
  // Wedge tents flank the camp road, with openings under the ridge at each end.
  for (const x of [-20,-11,15,24]) for (const z of [23,34,45]) {
    for (const s of [-1,1]) plank(0xc6b899,x+s*.98,1.13,z,.12,3,5.4,0,0,s*.70);
    for(const side of [-1,1]) walls.push([x+side*1.45,z,.37,2.65,2.15]);
  }
  for (const [x,z] of [[-24,10],[25,10],[-15,-31],[19,-39],[-30,-44]]) {
    barrier(x,z,9,1.4,1.04,0x796447);
    for (let i=-4;i<=4;i++) plank(0x9f8965,x+i,1.15,z,.91,.38,1.35);
  }
  for(const x of [-32,32]) for(const z of [18,35]) barrier(x,z,.5,15,2,0x65523c);
  for(const x of [-20,20]) barrier(x,51,23,.55,2,0x65523c);
  for(const [x,z] of [[6,26],[12,-42]]) {
    plank(0x715438,x,3,z,.14,6,.14);
    plank(0x364d6c,x+1.2,5.44,z,2.4,1,.06);
    for(let i=0;i<3;i++) plank(0xd5ba89,x+1.2,5.1+i*.14,z+.04,2.4,.06,.03);
  }
  for(let i=0;i<118;i++) {
    const side=i%2 ? -1:1, x=side*(48+10*Math.sin(i*2.78)), z=-67+(i*17.31)%132;
    if(Math.abs(z+9)<8) continue;
    plank(0x564634,x,2,z,.48,4,.5);
    part(root,cone,i%3 ? 0x3e573d:0x536844,x,5,z,2,6+i%4,2);
  }
  const vehicles = [];
  function wagon(name,x,z,covered) {
    const body=new T.Group(), legs=[], wheels=[];
    root.add(body);
    const brown=covered ? 0x645137:0x704535;
    const beam=(...args)=>part(body,box,...args);
    beam(brown,0,.85,.45,1.55,.24,2.8);
    for(const s of [-1,1]) {
      beam(brown,s*.75,1.15,.7,.12,.54,2.3);
      beam(0x705539,s*.57,.77,-1.6,.09,.11,2.8);
    }
    beam(0x433421,0,1.1,-.65,1.49,.18,.45);
    if(covered) {
      part(body,orb,0xcbbda1,0,1.6,.8,.85,.68,1.17);
      beam(0xb5aa8e,0,1.45,.8,1.66,.56,2.25);
    } else for(const z of [.4,1.2]) beam(0x8a6743,0,1.35,z,1.18,.69,.68);
    for(const s of [-1,1]) for(const az of [-.47,1.35]) {
      const hub=new T.Group(); body.add(hub); wheels.push(hub); hub.position.set(s*.92,.59,az);
      part(hub,wheel,0x433a30,0,0,0,1,1,1,0,Math.PI/2);
      for(let i=0;i<6;i++) part(hub,box,0x836244,0,0,0,.08,.96,.045,i*Math.PI/6);
    }
    // Harnessed draft horse, facing local -Z.
    const coat=covered ? 0x5c4032:0x835442;
    part(body,orb,coat,0,1.12,-2.5,.39,.51,.83);
    part(body,orb,coat,0,1.6,-3.06,.24,.61,.31,-.45);
    part(body,orb,coat,0,1.88,-3.4,.2,.23,.38);
    for(const s of [-1,1]) part(body,cone,coat,s*.13,2.18,-3.26,.08,.29,.08);
    part(body,orb,0x302b26,0,1,-1.77,.11,.45,.13,-.25);
    for(const s of [-1,1]) for(const z of [-2.06,-2.93]) {
      const leg=new T.Group(); body.add(leg); leg.position.set(.23*s,.89,z); legs.push(leg);
      part(leg,box,coat,0,-.4,0,.13,.80,.14);
      part(leg,box,0x302b26,0,-.8,-.03,.16,.13,.21);
    }
    vehicles.push({name,body,wheels,legs,x,z,speed:covered ? 7.4:8.6});
  }
  wagon("ambulance wagon",-5,25,true); wagon("supply wagon",6,35,false);
  for(const [parent,group] of batches) for(const [geo,parts] of group) {
    const mesh=new T.InstancedMesh(geo,surface,parts.length);
    parts.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
    mesh.castShadow=mesh.receiveShadow=true; parent.add(mesh);
  }
  const marker=new T.Mesh(new T.RingGeometry(1.54,1.65,40),new T.MeshBasicMaterial({color:0xe6bb73}));
  marker.rotation.x=-Math.PI/2;root.add(marker);
  return {root,walls,vehicles,marker};
}

const reunion = [
  "Eli · Hear that? Three taps on a tin cup. Only one man I know drinks his coffee that loud.",
  "Catcher · Isaiah. He used to tap like that through the wall so I’d know he was still there.",
  "Ruth · A laundry woman heard him at the Bellamy plantation. Their commander has a wagon going that way. Come on."
];
const bargain = [
  "Major Ward · My orders are to hold that bridge for the Union. Help us hold it, and I’ll send my men to bring Isaiah out of Bellamy’s plantation.",
  "Catcher · Send a wagon with them. His left knee never healed. And when he gets here, he chooses where he goes.",
  "Major Ward · Agreed. Ruth, ride with my escort. Catcher, Eli, the bridge is yours."
];

export function riverMission(ctx, map) {
  const {V,player,allies,actor,foes,show,blocked,gain}=ctx;
  let stage="friends", line=-1, riding=null, step=0, patrol=0;
  const dispatch=document.getElementById("dispatch"), button=document.getElementById("riverAction");
  const friends=V(-4,0,43), major=V(5,0,26), bridge=V(0,0,-1), ridge=V(10,0,-42), landing=V(5,0,28);
  const state={target:friends,objective:"Meet Ruth and Eli by the camp gate",get stage(){return stage;},
    get riding(){return riding;}, tick, interact, drive, close};
  function say(text){speak(text);dispatch.textContent=text;dispatch.hidden=!text;}
  function point(s,p,text){stage=s;state.target=p;state.objective=text;map.marker.position.copy(p).y=.19;}
  function label(){
    if (stage==="friends" || stage==="major") {
      if(player.p.distanceTo(state.target)<4) return line<0 ? "Talk" : "Continue";
    }
    if(stage==="rescue" && player.p.distanceTo(landing)<4) return "Greet Isaiah";
    if(riding) return "Dismount";
    const v=nearby(); return v ? "Board "+v.name : "";
  }
  function nearby(){return map.vehicles.find(v=>v.body.position.distanceTo(player.p)<3);}
  function updateButton(){const l=label();button.hidden=!l;button.textContent=l+" · H";}
  function squad(n,x,z){
    for(let i=0;i<n;i++) {
      const a=actor("guard",x+(i%3-1)*3,z+Math.floor(i/3)*2.8);
      a.alert=true;foes().push(a);
    }
  }
  function interact(){
    const l=label();
    if(l==="Talk" || l==="Continue"){
      const lines=stage==="friends" ? reunion:bargain;
      if(++line<lines.length) say(lines[line]);
      else if(stage==="friends"){line=-1;say("");point("major",major,"Speak with Major Ward at the Union colors");}
      else {
        say("Eli · I’ll take the road with you.");point("approach",bridge,"Reach the New River bridge");
        for(const [x,z] of [[-3,6],[4,9],[-6,-1]]) {
          const ally=actor("guard",x,z); ally.body.mat.color.setRGB(.48,.66,1.15);
          allies.push(ally);
        }
        squad(4,-1,-19); line=-1;
      }
    } else if(l==="Greet Isaiah"){
      say("Isaiah · Heard your wagon a mile away, Cricket. Give me that cup. I owe you three knocks.");
      gain(90,"Isaiah reunited with Catcher");point("won",landing,"Isaiah is free");
    } else if(riding){
      const p=riding.body.position;
      for(let i=0;i<8;i++){
        const a=riding.body.rotation.y+i*Math.PI/4,x=p.x+2.4*Math.cos(a),z=p.z+2.4*Math.sin(a);
        if(!blocked(x,z,.4)){player.p.set(x,0,z);riding=null;break;}
      }
    } else if(nearby()) {riding=nearby();player.p.copy(riding.body.position);}
    updateButton();
  }
  function drive(dt,moving,ang,n){
    if(!riding)return;
    const v=riding,b=v.body;
    if(moving){
      const delta=ang-b.rotation.y, heading=b.rotation.y+Math.atan2(Math.sin(delta),Math.cos(delta))*Math.min(1,dt*3.6);
      const dist=v.speed*n*dt, sx=Math.sin(heading),sz=Math.cos(heading);
      const x=b.position.x-sx*dist,z=b.position.z-sz*dist;
      if([-1.4,0,1.5,3.4].every(k=>!blocked(x-k*sx,z-k*sz,.93))){
        b.rotation.y=heading;b.position.set(x,0,z);step+=dist*2.4;
        for(const w of v.wheels)w.rotation.x-=dist/.53;
        v.legs.forEach((leg,i)=>leg.rotation.x=Math.sin(step+(i===0||i===3?0:Math.PI))*.48);
      }
    }
    player.p.set(b.position.x-.69*Math.sin(b.rotation.y),0,b.position.z-.69*Math.cos(b.rotation.y));
  }
  let distantShot=1.2, volley=0;
  function tick(dt){
    show(ward,dt);
    if ((stage==="friends" || stage==="major") && (distantShot-=dt)<=0) {
      // The fighting on the river is already audible while the friends speak.
      const bank=volley++%2 ? -1 : 1;
      const from=V(bank*(9+volley%6),1.55,bank>0 ? 6 : -25);
      const dir=V(-bank*.65,.02,-bank*.76);
      ctx.FX.flash(from,dir);ctx.FX.smoke(from,dir,1.2);
      ctx.SND.play("musket",.16,bank*.48);
      distantShot=volley%3 ? .55 : 3.3;
    }
    if(stage==="approach" && player.p.distanceTo(bridge)<7) point("bridge",bridge,"Hold the bridge with Eli");
    if(stage==="bridge" && foes().every(a=>a.hp<=0)){
      if(patrol===0){patrol++;squad(5,4,-23);say("Eli · Another company coming out of the pines!");}
      else {point("advance",ridge,"Take the fieldworks beyond the river");squad(6,4,-47);say("Major Ward · The escort is away. Take the far bank!");}
    }
    if(stage==="advance" && player.p.distanceTo(ridge)<9 && foes().every(a=>a.hp<=0)){
      point("rescue",landing,"Return to camp and meet Isaiah");say("Ruth · Catcher! He’s here. Come down to the flag!");
      allies[0].p.set(6,0,29);
      isaiah=actor("eli",5,28);isaiah.gun.removeFromParent();isaiah.gun=null;isaiah.body.mat.color.setRGB(.73,.82,.64);
    }
    if(stage==="advance" && player.p.distanceTo(ridge)<9 && foes().some(a=>a.hp>0)){
      const enemy=foes().find(a=>a.hp>0);
      state.target=enemy.p;
      state.objective="Clear the far bank · "+foes().filter(a=>a.hp>0).length+" left";
    } else if(stage==="advance"){state.target=ridge;state.objective="Take the fieldworks beyond the river";}
    if(isaiah)show(isaiah,dt);
    updateButton(); return stage==="won";
  }
  function close(){ctx.gone(ward);if(isaiah)ctx.gone(isaiah);button.hidden=true;say("");}
  let isaiah=null;
  const ward=actor("guard",5,26);ward.body.mat.color.setRGB(.48,.66,1.15);
  map.vehicles.forEach(v=>{v.body.position.set(v.x,0,v.z);v.body.rotation.y=0;});
  player.p.set(0,0,46);allies[0].p.set(-4.7,0,43);allies[1].p.set(-3.1,0,43);
  map.marker.position.copy(friends).y=.19;updateButton();return state;
}
