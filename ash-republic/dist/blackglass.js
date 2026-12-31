import {cladding} from "./setting.js";
// A wall is [x,z,half width,half depth,top,optional bottom].
// The same solids support feet, block shots and constrain jump arcs.
export function buildLaboratory(T,hook=m=>m){
 const root=new T.Group(),walls=[],tops=[],lamps=[],roofMap=new Uint8Array(65536);
 const boxes=[],round=[],glow=[],V=(...v)=>new T.Vector3(...v);
 const iron=0x313c40,brick=0x784838,copper=0xb07847,wood=0x84583a,stone=0x696a61;
 const part=(x,y,z,w,h,d,c,list=boxes)=>list.push([x,y,z,w,h,d,c]);
 function solid(x,z,w,d,h,c,kind,base=0){
  part(x,(h+base)/2,z,w,h-base,d,c);
  const box=[x,z,w/2,d/2,h,base];walls.push(box);
  if(kind)tops.push({x,z,h,w:w/2,d:d/2,kind});
 }
 function lamp(x,z,y=4.4){
  part(x,y+.15,z,1.5,.14,.48,iron);part(x,y,z,1.26,.15,.34,0xffcc78,glow);
  const source=V(x,y-.32,z);source.exam=z===5||z===16;if(source.exam)source.y=4.2;lamps.push(source)
 }
 // A roofed operating theatre with a broad loading door and two side exits.
 part(0,-.2,0,46,.36,46,0x584e41);
 part(0,-.08,11,24,.16,18,stone);
 solid(0,20,24,.42,8,brick);
 for(const s of [-1,1]){
  solid(s*7.5,2,9,.42,8,brick);
  for(const z of [5.25,16.75])solid(s*12,z,.42,6.5,8,brick);
  solid(s*12,11,.42,5,8,brick,null,5.6);
  for(const x of [3.3,6.8,11.6]){
   part(s*x,4,2,.38,8,.62,iron);
   part(s*x,4,19.71,.36,8,.36,iron)
  }
  for(const z of [4,6,16,18]){
   part(s*11.76,3.9,z,.08,3,1.55,0x66918e);
   part(s*11.68,3.9,z,.12,.15,1.65,iron);
   part(s*11.68,3.9,z,.12,3,.11,iron)
  }
  for(const z of [5,16]){
   const x=s*8;
   walls.push([x,z,1.28,1.28,2.65]);tops.push({x,z,h:2.65,w:1.28,d:1.28,kind:'vat'});
   part(x,1.3,z,2.42,2.52,2.42,0x43877a,round);
   for(const y of [.11,1.25,2.56])part(x,y,z,2.56,.18,2.56,iron,round);
   for(const dx of [-.48,0,.48])part(x+dx,1.92,z+1.16,.12,.89,.08,0x83ffb0,glow);
   part(x,.75,z+1.22,.5,.42,.12,copper);
   part(x,.78,z+1.3,.3,.05,.06,iron);
   lamp(x,z,7.78)
  }
  for(const z of [7.5,13.5]){
   solid(s*4,z,3,2.1,1.16,wood,'bench');
   part(s*4,1.12,z,3.04,.12,2.12,iron);
   for(let i=-1;i<=1;i++)part(s*4+i,.65,z+1.06,.65,.09,.06,copper);
   part(s*4,1.205,z,1,.04,.72,0xe4cd9d)
  }
  part(s*2.77,2.3,2.27,.14,4.6,.14,0x8dffb0,glow);
  part(s*1.9,.012,11,.08,.02,17,0xe3b564);
  // Outer ward blocks, cargo stacks and two raised unloading platforms.
  for(const [x,z,w,d,h,kind] of [[10,-8,7,6,4.5,'ward'],[16,4,4,4,2,'platform'],[5,-3,2.4,2.4,1.45,'crate'],[16,-14,3,3,2.4,'crate'],[16,16,3,3,1.5,'crate']]){
   solid(s*x,z,w,d,h,kind==='ward'?brick:wood,kind);
   for(const y of [.12,h-.12])part(s*x,y,z,w+.04,.18,d+.04,iron);
   if(kind==='ward')for(const dx of [-2,0,2]){
    part(s*x+dx,2,z+d/2+.02,1.18,1.65,.1,0xa5c2aa);
    part(s*x+dx,2,z+d/2+.1,.1,1.68,.1,iron)
   }
  }
  part(s*9.8,7.26,11,.3,.3,17,copper);
  if(s===1)for(const z of [3,11,19]){
   part(0,7.55,z,23.9,.32,.36,iron);
  }
  lamp(s*3.65,1.5);lamp(s*10,-4.6,3.5)
 }
 solid(0,2,6,.42,8,brick,null,5.6);
 solid(0,11,24.5,18.5,8.3,iron,'lab roof',8);
 solid(0,-17,8,5,5.5,stone,'archive');
 for(let i=-3;i<=3;i++)part(i,2.7,-14.42,.25,5.4,.16,iron);
 for(let z=2;z<=20;z+=2)part(0,.007,z,23.9,.01,.026,iron);
 // Bolted entry canopy, tiled walk, operating instruments and perimeter fence.
 for(const sign of [-1,1]){
  for(let i=0;i<22;i++){
   const u=-21+i*2;
   part(sign*21,.95,u,.24,1.9,.24,wood);
   part(u,.95,sign*22,.24,1.9,.24,wood)
  }
  for(const y of [.45,1.45]){
   part(sign*21,y,0,.1,.16,44,wood);
   part(0,y,sign*22,42,.16,.1,wood)
  }
  for(const z of [7.5,13.5]){
   for(let j=0;j<4;j++){
    const x=sign*4-.72+j*.45;
    part(x,1.205,z-.6,.28,.06,.14,j%2?copper:stone)
   }
  }
  for(let i=0;i<4;i++){
   const x=sign*(4.55+i*1.8);
   part(x,3.4,2.24,1.2,2.4,.12,0x567779);
   part(x,3.4,2.32,.09,2.45,.1,iron);
   part(x,3.4,2.32,1.3,.12,.11,iron)
  }
  part(sign*1.9,.025,-8,.14,.04,19,0x8f8268);
  for(const y of [1.25,1.6,1.95])part(sign*11.5,y,5.3,.14,.14,6.4,copper)
 }
 for(let j=0;j<15;j++)part(0,.01,-12+j,.06,.02,.6,0xaaa185);
 part(0,6.8,1.74,5.6,1.6,.26,iron);
 for(const x of [-.68,0,.68])part(x,6.8,1.56,.27,1.07,.2,0xabe7ac,glow);
 for(let i=-2;i<=2;i++)part(i*4.4,8.32,11,.12,.04,18.4,0x526064);
 for(const t of tops)for(let j=Math.floor(128+4*(t.z-t.d));j<128+4*(t.z+t.d);j++)
  for(let i=Math.floor(128+4*(t.x-t.w));i<128+4*(t.x+t.w);i++)
   roofMap[j*256+i]=Math.max(roofMap[j*256+i],Math.round(t.h*16));
 cladding(T,root,boxes,hook);
 for(const [list,geo,mat] of [[boxes,new T.BoxGeometry(),new T.MeshStandardMaterial()],[round,new T.CylinderGeometry(.5,.5,1,20),new T.MeshStandardMaterial()],[glow,new T.BoxGeometry(),new T.MeshBasicMaterial()]]){
  const mesh=new T.InstancedMesh(geo,hook(mat,"lab-fit"),list.length);
  list.forEach(([x,y,z,w,h,d,c],i)=>{mesh.setMatrixAt(i,new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z));mesh.setColorAt(i,new T.Color(c))});
  if(list===glow)mat.color.setRGB(2.3,2.65,2.3);
  else {mat.roughness=list===round?.34:.7;mat.metalness=list===round?.35:.16}
  mesh.receiveShadow=mesh.castShadow=list!==glow;root.add(mesh)
 }
 return {root,walls,tops,roofMap,lists:[walls,[],lamps,[],[]],edge:{x:20,z0:-21,z1:21}}
}
export function support(map,x,z,y,r=.31){
 let top=0;
 for(const t of map.tops)if(t.h<=y+.001&&Math.abs(x-t.x)<t.w+r&&Math.abs(z-t.z)<t.d+r)top=Math.max(top,t.h);
 return top
}
// Rise before travelling and slow horizontally on approach to the landing.
export function position(f,u){
 const {a,b,arc,delay=0}=f;
 const k=Math.max(0,(u-delay)/(1-delay)),v=k*k*(3-2*k);
 return {x:a.x+(b.x-a.x)*v,z:a.z+(b.z-a.z)*v,h:a.h+(b.h-a.h)*u+4*arc*u*(1-u)}
}
export function leap(map,a,b,r=.9,head=3.35,mount=false){
 const dist=Math.hypot(a.x-b.x,a.z-b.z);
 if(dist>19||dist<.4||Math.abs(b.x)>20||Math.abs(b.z)>21)return null;
 // Intersect the horizontal sweep with each box once. Invert smoothstep
 // to get its entry/exit times, then test the exact extrema of the arc.
 const delay=mount?Math.min(.68,.18+Math.abs(b.h-a.h)*.061):0;
 const at=v=>delay+(1-delay)*(.5-Math.sin(Math.asin(1-2*v)/3));
 const boxes=[];
 for(const [x,z,w,d,h,base=0] of map.walls){
  let lo=0,hi=1;
  for(const [p,v,c,k] of [[a.x,b.x-a.x,x,w+r],[a.z,b.z-a.z,z,d+r]]){
   if(Math.abs(v)<1e-8){if(Math.abs(p-c)>=k){hi=-1;break}continue}
   const l=(c-k-p)/v,u=(c+k-p)/v;
   lo=Math.max(lo,Math.min(l,u));hi=Math.min(hi,Math.max(l,u))
  }
  if(lo<hi)boxes.push([lo?at(lo):0,hi===1?1:at(hi),h,base])
 }
 const dh=b.h-a.h;
 for(const arc of [Math.max(1.1,dist*.35+Math.abs(dh)*.63),3.4,2.1,1.25,.6,5.5,8]){
  const peak=.5+dh/(8*arc),height=u=>a.h+dh*u+4*arc*u*(1-u);
  if(boxes.every(([l,u,h,base])=>Math.min(height(l),height(u))>=h-1e-6||
    height(Math.max(l,Math.min(u,peak)))+head<=base)){
   return {a,b,arc,delay,t:0,duration:Math.max(.62,Math.sqrt(arc*.4))}
  }
 }
 return null
}
export function mantle(map,a,dx,dz){
 const candidates=[];
 for(const t of map.tops){
  if(t.h<=a.h+.01)continue;
  const x=Math.max(t.x-t.w+.58,Math.min(t.x+t.w-.58,a.x+dx*1.75));
  const z=Math.max(t.z-t.d+.58,Math.min(t.z+t.d-.58,a.z+dz*1.75));
  const d=Math.hypot(x-a.x,z-a.z);
  if(d<3.35&&dx*(x-a.x)+dz*(z-a.z)>d*.65)candidates.push({x,z,h:t.h,d})
 }
 for(const b of candidates.sort((a,b)=>a.d-b.d)){
  const f=leap(map,a,b,.30,1.85,true);if(f)return f
 }
}
// Perches are entered only from a tested takeoff and use the same clear path back.
// The fallback pads are also waypoints through the three open doors.
export function hunt(map){
 const pads=[[0,10],[0,5],[0,-2],[0,-9],[0,-13],[0,16],[-9,11],[9,11],[-15,11],[15,11],[-16,-6],[16,-6],[-8,-15],[8,-15]];
 const nodes=pads.map(([x,z])=>({x,z,h:0})),routes=nodes.map(()=>[]);
 for(const [i,a] of nodes.entries())for(const [j,b] of nodes.entries()){
  if(i===j)continue;
  const f=leap(map,a,b);if(f)routes[i].push({j,f})
 }
 // Compute first hops once so pursuit also works around a blind corner.
 const hops=nodes.map((_,source)=>{
  const first=[],q=[source];first[source]=-1;
  for(const k of q)for(const {j} of routes[k])if(first[j]===undefined){
   first[j]=k===source?j:first[k];q.push(j)
  }
  return first
 });
 const perches=nodes.map(a=>map.tops.map(t=>leap(map,a,t)).filter(Boolean));
 return {nodes,routes,perches,next(i,p,last,attack){
  const dist=b=>Math.hypot(p.x-b.x,p.z-b.z);
  const goal=p.h>=8?map.tops.find(t=>t.kind==='lab roof'):null;
  if(goal){
   const up=perches[i].find(f=>f.b===goal);
   if(up&&attack)return {i,f:{...up}};
   if(!up){
    const from=perches.map((r,k)=>r.some(f=>f.b===goal)?k:-1).filter(k=>k>=0)
     .sort((a,b)=>dist(nodes[a])-dist(nodes[b]))[0];
    const step=routes[i].find(r=>r.j===hops[i][from]);
    if(step)return {i:step.j,f:{...step.f}}
   }
  }
  const opt=perches[i].filter(f=>f.b!==last&&dist(f.b)<16);
  if(attack&&opt.length){
   opt.sort((a,b)=>dist(a.b)-dist(b.b));
   return {i,f:{...opt[Math.floor(Math.random()*Math.min(3,opt.length))]}}
  }
  const nearest=nodes.reduce((j,n,k)=>dist(n)<dist(nodes[j])?k:j,0);
  const move=routes[i].find(r=>r.j===hops[i][nearest])||
    routes[i].reduce((a,b)=>dist(nodes[a.j])<dist(nodes[b.j])?a:b);
  return {i:move.j,f:{...move.f}}
 }}
}
