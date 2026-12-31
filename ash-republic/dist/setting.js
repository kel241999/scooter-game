// All scenery uses its own seed. Props outside the playable edge never enter the navigation grid.
function sequence(seed){
 return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
}
const textures=new Map();
// Seamless albedo and relief from one mortar/grain field. One copy per material.
function finish(T,type){
 if(textures.has(type))return textures.get(type);
 const N=256,bytes=new Uint8Array(N*N*4),rng=sequence(1847);
 const brick=type==='brick',wood=type==='oak',nx=brick?6:wood?2:4,ny=brick?14:wood?10:4;
 const shades=Array.from({length:nx*ny},()=>rng()*32);
 for(let y=0,i=0;y<N;y++)for(let x=0;x<N;x++,i+=4){
  const r=y*ny/N,c=x*nx/N+(brick&&Math.floor(r)%2?.5:0);
  const u=c%1,v=r%1,k=Math.floor(r)*nx+Math.floor(c)%nx;
  const seam=Math.min(Math.min(u,1-u)*N/nx,Math.min(v,1-v)*N/ny);
  const grain=wood?Math.sin(y*2.6+2*Math.sin(x*Math.PI/32+y*.16))*19:7*Math.sin((x+y)*Math.PI/32);
  const chip=seam<.75+rng()*.9;
  const value=chip?(brick?130:65)+rng()*24:Math.min(255,185+shades[k]+grain+36*rng());
  bytes[i]=value;bytes[i+1]=value*(brick&&!chip?.89:1);bytes[i+2]=value*(brick&&!chip?.82:1);bytes[i+3]=255;
 }
 const map=new T.DataTexture(bytes,N,N);map.wrapS=map.wrapT=T.RepeatWrapping;
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;
 textures.set(type,map);return map
}
// World scale UVs keep the masonry courses aligned across the door lintels.
export function cladding(T,root,boxes,hook){
 for(const [type,color,scale] of [['brick',0x784838,2.8],['oak',0x84583a,2.2],['slate',0x696a61,3.4]]){
  const unit=new T.BoxGeometry(),p=[],n=[],uv=[],rgb=[],ix=[];
  for(let j=boxes.length-1;j>=0;j--){
   const [x,y,z,w,h,d,c]=boxes[j];if(c!==color)continue;
   boxes.splice(j,1);
   const a=unit.attributes,base=p.length/3;
   for(let i=0;i<a.position.count;i++){
    const X=x+w*a.position.getX(i),Y=y+h*a.position.getY(i),Z=z+d*a.position.getZ(i);
    const A=a.normal.getX(i),B=a.normal.getY(i),C=a.normal.getZ(i);
    p.push(X,Y,Z);n.push(A,B,C);uv.push((A?Z:X)/scale,(B?Z:Y)/scale);
    const light=B<0?.45:B>0?1.15:Y<.1?.53:1;
    rgb.push(light,light,light)
   }
   for(const i of unit.index.array)ix.push(base+i)
  }
  const g=new T.BufferGeometry();
  for(const [key,values,size] of [['position',p,3],['normal',n,3],['uv',uv,2],['color',rgb,3]])g.setAttribute(key,new T.Float32BufferAttribute(values,size));
  g.setIndex(ix);const map=finish(T,type);
  const mat=new T.MeshStandardMaterial({color:type==='brick'?0xa76550:type==='oak'?0xa17a53:0x838883,map,bumpMap:map,bumpScale:type==='oak'?.011:.027,roughness:type==='slate'?.58:.87,vertexColors:true});
  const m=new T.Mesh(g,hook(mat,'works-'+type));m.name=type;m.receiveShadow=m.castShadow=true;root.add(m)
 }
}
function plaque(T,root,hook,text,x,y,z,width,angle=0){
 if(typeof document==='undefined')return;
 const c=document.createElement('canvas');c.width=768;c.height=160;
 const g=c.getContext('2d');g.fillStyle='#192924';g.fillRect(0,0,768,160);
 g.strokeStyle='#d5ad69';g.lineWidth=5;g.strokeRect(8,8,752,144);g.lineWidth=2;g.strokeRect(17,17,734,126);
 g.fillStyle='#ffdfa2';g.font='bold 75px Georgia,serif';g.textAlign='center';g.textBaseline='middle';g.fillText(text,384,85,690);
 for(const i of [32,736])for(const j of [32,128]){g.beginPath();g.arc(i,j,6,0,Math.PI*2);g.fill()}
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
 const m=new T.Mesh(new T.PlaneGeometry(width,width*160/768),hook(new T.MeshBasicMaterial({map}),'lettering'));
 m.position.set(x,y,z);m.rotation.y=angle;root.add(m)
}
export function surroundings(T,root,kind,hook,tex){
 const rng=sequence(904+kind.length),lab=kind==='lab',river=kind==='river',estate=kind==='estate';
 const batches=new Map(),iron=0x303b3c,rail=0x60412b,brass=0xb38145,lit=0xffc164;
 function add(type,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
  const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz));
  m.scale(new T.Vector3(w,h,d));m.setPosition(x,y,z);
  if(!batches.has(type))batches.set(type,[]);
  batches.get(type).push([m,new T.Color(color)])
 }
 const box=(...a)=>add('box',...a),post=(...a)=>add('round',...a),lamp=(...a)=>add('lamp',...a);
 // A continuous horizon, including the view from the highest rooftop.
 if(lab||river||estate){
  const turf=tex('turf',true);turf.repeat.set(42,42);
  const land=new T.Mesh(new T.PlaneGeometry(216,216),hook(new T.MeshStandardMaterial({map:turf,color:0x958567}),'distance-ground'));
  land.rotation.x=-Math.PI/2;land.position.y=-.19;root.add(land);
  for(let i=0;i<95;i++){
   const a=i*2.4,r=(river?83:46)+rng()*21,x=Math.sin(a)*r,z=Math.cos(a)*r,h=4+rng()*10;
   if(i<22)add('rock',i%2?0x434c42:0x363f39,x,-3,z,20+rng()*12,6+rng()*7,16,0,a);
   box(rail,x,h*.26,z,.3,h*.61,.3);
   for(let j=0;j<3;j++)add('pine',[0x24372c,0x344231,0x42523c][j],x,h*(.5+j*.16),z,h*(.29-.04*j),h*.47,h*(.29-.04*j),0,a+j)
  }
 }
 // Along the approach road, telegraph lines sag between ceramic insulators.
 const X=river?56:lab?24:24.5,span=river?22:14;
 for(let i=-3;i<=3;i++){
  const z=i*span;
  box(rail,X,3.9,z,.24,8.2,.24);box(rail,X,7.4,z,3.5,.16,.18);
  for(const side of [-1,1]){
   const x=X+side*1.33;box(0x96afa5,x,7.61,z,.17,.3,.17);
   if(i<3)for(let k=0;k<6;k++){
    const sag=t=>7.65-2.4*t*(1-t),a=sag(k/6),b=sag((k+1)/6);
    box(iron,x,(a+b)/2,z+(k+.5)*span/6,.034,.034,Math.hypot(span/6,b-a),Math.atan2(a-b,span/6))
   }
  }
 }
 if(lab){
  const dirt=tex('dirt',true);dirt.repeat.set(13,13);
  const soil=new T.Mesh(new T.PlaneGeometry(46,46),hook(new T.MeshStandardMaterial({map:dirt,roughness:.76,color:0xb8a694}),'lab-yard'));
  soil.rotation.x=-Math.PI/2;soil.position.y=-.015;soil.receiveShadow=true;root.add(soil);
  // Recessed inspection lights, overhead steam mains, flanges and brick footings.
  for(const s of [-1,1]){
   for(const z of [5.25,16.75]){
    box(iron,s*11.74,.33,z,.14,.66,6.46);
    for(let j=0;j<4;j++){
     const Z=z-1.98+j*1.32;
     box(brass,s*11.62,.52,Z,.09,.09,.09)
    }
   }
   for(const x of [5.8,9.85]){
    post(0x865232,x*s,7.13,11,.29,17.5,.29,Math.PI/2);
    for(let z=3;z<20;z+=2)post(brass,x*s,7.13,z,.39,.125,.39,Math.PI/2)
   }
   for(const z of [5,16]){
    const x=s*8;
    for(let i=0;i<12;i++){
     const a=i*Math.PI/6;
     for(const y of [.16,1.25,2.54])post(brass,x+1.26*Math.sin(a),y,z+1.26*Math.cos(a),.097,.11,.097)
    }
    for(const side of [-1,1]){
     box(iron,x+side*.92,1.32,z+.82,.11,2.44,.1);
     lamp(0x65ffd0,x+side*.74,1.81,z+.98,.09,.92,.09)
    }
   }
   for(const z of [3.1,10.9,18.6]){
    box(iron,s*3.8,7.1,z,7.8,.23,.23,0,0,s*.11);
    for(const x of [1,2.8,4.6,6.4])box(brass,s*x,7.1+.11*(x-3.8),z+.13,.09,.09,.05)
   }
   box(iron,s*7.4,1,2.3,8.1,.3,.22);box(iron,s*7.4,5.65,2.3,8.1,.23,.22);
   for(let i=0;i<4;i++){
    const x=s*(4.55+i*1.8);
    box(0x579285,x,3.45,2.24,1.28,2.72,.13);
    for(const y of [2.1,3.45,4.8])box(iron,x,y,2.35,1.46,.1,.12);
    box(iron,x,3.45,2.35,.085,2.8,.12)
   }
   for(let i=0;i<3;i++){
    const z=-27-i*6,x=s*(9+6*i),h=12+i*3;
    box(0x583e36,x,3,z,11,6.4,7);
    post(0x633e30,x,h/2,z,2.4,h,2.4);
    for(const y of [7,h-1.8,h-.25])post(iron,x,y,z,2.66,.36,2.66);
    for(let j=-2;j<=2;j++)lamp(lit,x+1.65*j,4.1,z+3.53,.73,1.35,.1)
   }
   for(let j=0;j<20;j++)box(rail,s*15,.005,-20+j,3,.045,.23);
   for(const dx of [-.86,.86])box(iron,s*15+dx,.04,-10.5,.08,.1,20)
  }
  plaque(T,root,hook,'BLACKGLASS',0,6.73,1.45,5.4,Math.PI);
  plaque(T,root,hook,'CONTAINMENT   •   IV',0,6.62,2.31,5.55);
  plaque(T,root,hook,'RECORDS',0,4.1,-14.22,3.8);
  for(const side of [-1,1])plaque(T,root,hook,'SERVICE   EXIT',side*11.72,6.53,11,3.6,-side*Math.PI/2)
 }else if(river){
  // Bridge trusses and field lanterns stay over existing barriers.
  for(const s of [-1,1]){
   for(let i=0;i<8;i++){
    const z=-16+i*2;
    box(rail,s*3.7,.75,z,.3,1.6,.32);
    if(i<7)box(rail,s*3.7,.57,z+1,.12,.14,2.21,i%2?.43:-.43);
    if(!i||i===7)lamp(lit,s*3.7,1.68,z,.24,.34,.24)
   }
  }
  for(const x of [-20,-11,15,24])for(const z of [23,34,45]){
   box(rail,x,2.22,z,.12,.11,5.54);
   for(const s of [-1,1])for(const dz of [-2.69,2.69])box(rail,x+s*.97,1.15,z+dz,.09,3,.09,0,0,s*.70);
   lamp(lit,x,1.95,z+2.55,.17,.26,.17)
  }
 }else if(estate){
  for(const x of [-14.5,-9.5]){
   for(const s of [-1,1])box(rail,x+s*.51,.63,4,.08,.09,3.3);
   for(const z of [3.1,4,4.9])box(0xa68655,x,.49,z,1.06,.11,.26)
  }
  for(const s of [-1,1])for(const z of [2.5,5.6]){
   post(rail,-12+s*1.12,.46,z,.23,1.35,.23);
   post(brass,-12+s*1.12,.86,z,.26,.12,.26);
   lamp(lit,-12+s*1.12,1.27,z,.2,.26,.2)
  }
 }else{
  // Split-rail fences and a distant water tower behind the play space.
  for(let i=-8;i<=8;i++){
   box(rail,i*3,1,26,.2,2.4,.21);
   for(const y of [.63,1.37])box(rail,i*3,y,26,3.15,.14,.14)
  }
  for(const a of [-1,1])for(const b of [-1,1])box(rail,-23+1.45*a,3.7,-26+1.45*b,.26,7.8,.26);
  post(0x774936,-23,8.9,-26,5,3.5,5);add('pine',iron,-23,11.45,-26,6,1.8,6);
  for(const y of [7.4,8.9,10.4])post(iron,-23,y,-26,5.1,.19,5.1)
 }
 const basic=hook(new T.MeshBasicMaterial({color:new T.Color(2.5,2.25,2)}),'lit-trim');
 const mat=hook(new T.MeshStandardMaterial({roughness:.85,flatShading:true}),'heritage');
 for(const [type,list] of batches){
  const g=type==='pine'?new T.ConeGeometry(.5,1,7):type==='round'?new T.CylinderGeometry(.5,.5,1,12):type==='rock'?new T.DodecahedronGeometry(.5):new T.BoxGeometry();
  const m=new T.InstancedMesh(g,type==='lamp'?basic:mat,list.length);
  list.forEach(([matrix,color],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,color)});
  m.receiveShadow=type==='box'||type==='round';m.name='Scenery '+type;root.add(m)
 }
}

// Shared soft alpha for contact shade, gaslight halos and drifts of steam.
function soft(T){
 if(textures.has('soft'))return textures.get('soft');
 const data=new Uint8Array(64*64*4);
 for(let j=0;j<64;j++)for(let i=0;i<64;i++){
  const a=(i+j*64)*4,r=Math.hypot(i-31.5,j-31.5)/32;
  data[a]=data[a+1]=data[a+2]=255;data[a+3]=Math.round(255*Math.max(0,1-r*r)**3)
 }
 const t=new T.DataTexture(data,64,64);t.magFilter=t.minFilter=T.LinearFilter;t.needsUpdate=true;
 textures.set('soft',t);return t
}
export function worksLight(T,map){
 const {root,tops}=map,shape=soft(T);
 const inst=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({color:0x0b1215,transparent:true,map:shape,opacity:.76,fog:false,depthWrite:false}),tops.length-1);
 let n=0;
 for(const t of tops)if(t.kind!=='lab roof'){
  const inside=Math.abs(t.x)<12&&t.z>2;
  inst.setMatrixAt(n++,new T.Matrix4().makeRotationX(-Math.PI/2).scale(new T.Vector3(t.w*4.3,t.d*4.3,1)).setPosition(t.x,inside?.016:-.013,t.z))
 }
 root.add(inst);
 const patches=[];
 for(const s of [-1,1]){
  for(const z of [5,16]){
   patches.push([8*s,.03,z,7,6,0x37efb3]);
   patches.push([8*s,2.69,z,2.5,2.5,0x42e4bc]);
  }
  for(const z of [6,15])patches.push([s*4,.026,z,5,5,0xff954e])
 }
 const pools=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({map:shape,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.28,fog:false}),patches.length);
 patches.forEach(([x,y,z,w,d,c],i)=>{
  pools.setMatrixAt(i,new T.Matrix4().makeRotationX(-Math.PI/2).scale(new T.Vector3(w,d,1)).setPosition(x,y,z));pools.setColorAt(i,new T.Color(c))
 });
 root.add(pools);
 const count=64,p=new Float32Array(count*3),g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(p,3));
 const plume=new T.Points(g,new T.PointsMaterial({map:shape,transparent:true,opacity:.26,depthWrite:false,fog:false,color:0xb0d2c4,size:1.3}));
 plume.frustumCulled=false;root.add(plume);
 map.air=(t,quality)=>{
  plume.visible=quality>0;if(!quality)return;
  pools.material.opacity=.235+.025*Math.sin(t*2.1);
  const size=quality===1?32:count;g.setDrawRange(0,size);
  for(let i=0;i<size;i++){
   const u=(i*.618+t*.31)%1,k=i*3;
   p[k]=(i%2?8:-8)+u*Math.sin(t+i)*.55+u*u*.7;
   p[k+1]=2.72+3*u;
   p[k+2]=(i%4<2?5:16)+u*Math.cos(t*.8+i*7)*.56
  }
  g.attributes.position.needsUpdate=true
 }
}
