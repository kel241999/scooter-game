import * as T from './three.js'
const $=id=>document.getElementById(id), scene=new T.Scene(),cam=new T.PerspectiveCamera(56,1,.05,145)
const renderer=new T.WebGLRenderer({antialias:true})
document.body.append(renderer.domElement)
onresize=()=>{cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight)}
onresize()
const {sin,cos,abs,hypot,min,max,atan2}=Math
let seed=83
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
scene.fog=new T.FogExp2(0xf1a575,.034)
scene.add(new T.HemisphereLight(0xffe5dd,0xab7986,1.7))
let sun=new T.DirectionalLight(0xffcf8a,2.5)
sun.position.set(10,8,-15);scene.add(sun)
const box=new T.BoxGeometry(),rock=new T.DodecahedronGeometry(),pole=new T.CylinderGeometry(.5,.5,1,10),mats={}
function mesh(parent,color,x,y,z,w,h,d,geo=box){
 let material=mats[color]??=color[0]==='!'?new T.MeshBasicMaterial({color:color.slice(1)}):new T.MeshLambertMaterial({color,flatShading:true})
 let m=new T.Mesh(geo,material);m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m
}
const world=(...args)=>mesh(scene,...args)
const sky=new T.Mesh(new T.SphereGeometry(110,32,24),new T.ShaderMaterial({side:T.BackSide,vertexShader:'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 v; void main(){vec3 n=normalize(v);float r=distance(n,normalize(vec3(.29,.19,-1.)));vec3 c=mix(vec3(1.,.65,.39),vec3(.18,.22,.35),smoothstep(.02,.68,n.y));gl_FragColor=vec4(c+vec3(1.,.76,.44)*(.06/(r+.04)+1.-smoothstep(.067,.07,r)),1.);}' }))
scene.add(sky)
world('#75603d',0,-.12,0,180,.2,180)
world('#ad764a',0,0,0,5,.02,65)
const walls=[]
function house(x,z,w,h){
 walls.push([x,z,w/2+.32,2.8])
 world('#714134',x,h/2,z,w,h,5)
 for(let s of [-1,1]){
 world('#35292b',x,h+.58,z+s*1.4,w+.6,.24,3.3).rotation.x=s*.42
 for(let j of [-1,1]){world('#32282a',x+j*w*.3,1.6,z+s*2.51,1.15,1.48,.1);world('!#ffbb60',x+j*w*.3,1.6,z+s*2.58,.85,1.18,.06)}
 world('#372421',x,1,z+s*2.55,1.2,2,.12)
 }
 world('#412d2b',x+w*.32,h+.8,z,.66,3,.7)
}
house(-9,2,6,3);house(9,7,6,3);house(9,-9,7,4);house(-10,-16,6,3);house(0,-24,12,5)
for(let j=-4;j<=4;j+=2)world('#d8be92',j,2.5,-20.9,.38,5,.38,pole)
for(let i=0;i<82;i++){
 let x=(rand()>.5?1:-1)*(14+rand()*29),z=rand()*65-38,h=4+rand()*8
 world('#372625',x,h/2,z,.46,h,.45,pole)
 world(['#8c3c20','#b75821','#503b26'][i%3],x,h,z,3,3.8,3,rock)
}
for(let i=0;i<26;i++)world('#795058',rand()*130-65,0,-50-rand()*20,17,6+rand()*10,16,rock)
for(let s of [-1,1])for(let z=10;z<21;z+=2){
 world('#543521',s*3.7,.53,z,.16,1.06,.18)
 for(let y of [.38,.85])world('#5a392b',s*3.7,y,z,.12,.11,2.1)
}
const grass=new T.InstancedMesh(new T.ConeGeometry(.05,1,3),new T.MeshLambertMaterial(),7600),dummy=new T.Object3D()
for(let i=0;i<grass.count;i++){
 let x=rand()*32-16,h=rand()*.52+.09
 dummy.position.set(x,h*.38,rand()*43-22);dummy.scale.set(1,abs(x)<2.4?.001:h,1);dummy.rotation.z=rand()-.5;dummy.updateMatrix();grass.setMatrixAt(i,dummy.matrix);grass.setColorAt(i,new T.Color(['#bc863c','#80672c','#e4ae5d'][i%3]))
}
scene.add(grass)
const motes=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(Array.from({length:1100},(_,i)=>i%3===1?rand()*9:rand()*48-24),3)),new T.PointsMaterial({color:0xffdc89,size:.052}));scene.add(motes)
// Rig faces local -Z. All actors share the same joints.
function actor(x,z,coat,role){
 let root=new T.Group();scene.add(root);root.position.set(x,0,z)
 let part=(...a)=>mesh(root,...a),ink='#201c22',gold='#d39646',hero=role==='scout',skin=hero||role==='ally'?'#74402d':'#c38460'
 part(coat,0,1.13,0,.54,.75,.35)
 part(coat,0,.76,0,.72,.48,.54,new T.CylinderGeometry(.36,.55,1,8))
 part(skin,0,1.66,0,.36,.42,.35)
 part(ink,0,1.84,0,hero?.94:.58,.055,.68,pole);part(ink,0,1.94,0,.47,.21,.47,pole)
 part(gold,0,1.88,0,.48,.045,.48,pole)
 part('#46271d',0,.98,0,.59,.12,.39)
 part('#b28652',0,1.24,0,.095,.78,.395).rotation.z=-.73
 part(hero?'#ae2019':gold,0,1.5,0,.56,.14,.44)
 if(hero){part('#ad1f15',-.22,1.05,.27,.21,1,.07).rotation.z=-.32;part('#503125',.24,.91,.21,.28,.32,.14)}
 let joints=[]
 for(let s of [-1,1])for(let arm of [false,true]){
 let joint=new T.Group();root.add(joint);joint.position.set(s*(arm?.345:.15),arm?1.43:.82,0);joints.push(joint)
 mesh(joint,arm?coat:ink,0,-.34,0,.18,.66,.23)
 mesh(joint,arm?skin:ink,0,-.69,-.04,.18,.21,.28)
 if(arm&&role==='boss')mesh(joint,gold,0,0,0,.24,.12,.32)
 if(arm&&s===1){
 mesh(joint,gold,0,-.68,-.21,.08,.25,.05)
 mesh(joint,'!#e1dcd3',0,-.53,-.75,.045,.08,1.1).rotation.x=.28
 }}
 part('#443025',0,.022,0,1.04,.016,.73,pole)
 let warning=part('!#ff3821',0,2.45,0,.12,.36,.12);warning.visible=false
 return {root,p:root.position,role,joints,warning,hp:role==='boss'?160:role==='guard'?60:100,wind:0,cd:0,alert:false}
}
const player=actor(0,15,'#1f3346','scout'),boss=actor(0,-15,'#482d39','boss')
const foes=[actor(0,5,'#777577','guard'),actor(3,-6,'#777577','guard'),boss],allies=[actor(-5,-4,'#237069','ally'),actor(-4,-4,'#237069','ally')]
const gate=new T.Group();scene.add(gate)
for(let x=-6;x<=-3;x+=.3)mesh(gate,'#43302b',x,1,-3,.09,2,.09)
for(let y of [.35,1.75])mesh(gate,'#513325',-4.5,y,-3,3.4,.18,.15)
const lock=new T.Vector3(-4.5,0,-2.6),marker=world('!#ffe98a',0,0,0,.25,.41,.25,new T.OctahedronGeometry())
let running=false,free=false,yaw=0,energy=100,sneak=false,dodge=0,dx=0,dz=0,time=0,joyX=0,joyY=0,keys={},look=null
const dist=(a,b)=>a.p.distanceTo(b.p),face=(a,b)=>a.root.rotation.y=atan2(a.p.x-b.p.x,a.p.z-b.p.z)
function move(a,x,z){
 const valid=(x,z)=>abs(x)<13&&z>-20&&z<19&&!walls.some(([u,v,w,d])=>abs(x-u)<w&&abs(z-v)<d)
 if(valid(a.p.x+x,a.p.z))a.p.x+=x
 if(valid(a.p.x,a.p.z+z))a.p.z+=z
}
function target(){return foes.filter(a=>a.hp>0).sort((a,b)=>dist(player,a)-dist(player,b))[0]}
function backstab(a){return sneak&&a&&!a.alert&&((player.p.z-a.p.z)*cos(a.root.rotation.y)+(player.p.x-a.p.x)*sin(a.root.rotation.y)>0)}
function action(k){
 if(!running)return
 if(k==='hide'){sneak=!sneak;$('hide').textContent=sneak?'Stand':'Sneak'}
 if(k==='roll'&&energy>=25&&dodge<=0){energy-=25;dodge=.36;dx=-sin(player.root.rotation.y);dz=-cos(player.root.rotation.y)}
 if(k!=='hit'||player.cd>0||dodge>0)return
 if(!free&&player.p.distanceTo(lock)<2.7){free=true;gate.visible=false;player.hp=100;return}
 if(energy<18)return
 energy-=18;player.cd=.42
 let a=target()
 if(a&&dist(player,a)<2.65){face(player,a);a.hp-=backstab(a)?200:30;a.alert=true;a.root.visible=a.hp>0}
}
function stop(title,msg,label){
 running=false;$('menu').style.display='flex';$('hud').hidden=true;document.querySelector('h1').innerHTML=title;document.querySelector('p').textContent=msg;$('go').textContent=label
}
$('go').onclick=()=>{if(player.hp<=0||free&&boss.hp<=0)return location.reload();running=true;$('menu').style.display='none';$('hud').hidden=false}
$('pause').onclick=()=>stop('Paused','Drag to turn. Sneak behind a sentry for a silent strike. Dodge when the red warning appears.','Resume')
for(let k of ['hit','hide','roll'])$(k).onpointerdown=()=>action(k)
onkeydown=e=>{keys[e.code]=1;if(!e.repeat)action(({Space:'roll',KeyC:'hide',KeyJ:'hit'})[e.code])}
onkeyup=e=>keys[e.code]=0
const pad=$('pad')
function stick(e){
 let r=pad.getBoundingClientRect(),x=e.clientX-r.left-58,y=e.clientY-r.top-58,l=max(40,hypot(x,y));joyX=x/l;joyY=y/l;$('nub').style.transform='translate('+40*joyX+'px,'+40*joyY+'px)'
}
pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);stick(e)}
pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))stick(e)}
pad.onlostpointercapture=()=>{joyX=joyY=0;$('nub').style.transform='none'}
$('hud').onpointerdown=e=>{if(!e.target.closest('button,#pad')){look=e.clientX;$('hud').setPointerCapture(e.pointerId)}}
$('hud').onpointermove=e=>{if(look!==null&&$('hud').hasPointerCapture(e.pointerId)){yaw-=(e.clientX-look)*.007;look=e.clientX}}
$('hud').onlostpointercapture=e=>{if(e.target===$('hud'))look=null}
onblur=()=>{keys={};if(running)$('pause').click()}
function animate(a,walking){
 let swing=walking?sin(time*11)*.55:0
 a.joints.forEach((j,i)=>j.rotation.x=[swing,-swing,-swing,swing][i])
 if(a.wind>0)a.joints[3].rotation.x=2.3
 else if(a.cd>0)a.joints[3].rotation.x=1.5*min(1,a.cd*3)
 a.warning.visible=a.wind>0
}
function advance(a,b,n){face(a,b);move(a,-sin(a.root.rotation.y)*n,-cos(a.root.rotation.y)*n)}
function tick(dt){
 let x=joyX+(keys.KeyD||0)-(keys.KeyA||0),z=joyY+(keys.KeyS||0)-(keys.KeyW||0),n=hypot(x,z)
 player.cd-=dt;dodge-=dt
 if(player.cd<.1&&dodge<0)energy=min(100,energy+dt*29)
 if(dodge>0)move(player,dx*dt*9,dz*dt*9)
 else if(n>.1){
 let angle=yaw+atan2(-x,-z),speed=dt*(sneak?2.5:5.5)
 move(player,-sin(angle)*speed,-cos(angle)*speed);player.root.rotation.y=angle
 }
 player.root.scale.y=dodge>0?.48:sneak?.73:1
 animate(player,n>.1)
 for(let a of foes){
 if(a.hp<=0)continue
 let d=dist(a,player),walk=false
 a.cd-=dt
 if(d<(sneak?(backstab(a)?1:4):7))a.alert=true
 if(a.wind>0){
 a.wind-=dt
 if(a.wind<=0){if(d<2.5&&dodge<=0)player.hp-=a===boss?35:19;a.cd=.86}
 }else if(a.alert){
 if(d>1.65){advance(a,player,dt*(a===boss?2.9:2.25));walk=true}
 else if(a.cd<0){face(a,player);a.wind=a===boss?.64:.83}
 }
 animate(a,walk)
 }
 if(free)for(let a of allies){
 let b=target();if(!b)break
 a.cd-=dt
 let walk=dist(a,b)>1.8
 if(walk)advance(a,b,dt*3.3)
 else if(a.cd<0){b.hp-=7;b.root.visible=b.hp>0;a.cd=1.6}
 animate(a,walk)
 }
 let goal=free?boss.p:lock,d=player.p.distanceTo(goal),a=target(),near=a&&dist(player,a)<2.65
 marker.position.copy(goal);marker.position.y=3+.14*sin(time*3);marker.rotation.y=time*2
 let dir=atan2(player.p.x-goal.x,player.p.z-goal.z)-yaw
 $('goal').textContent=(free?'Defeat General Vale':'Free the captives')+' · '+Math.ceil(d)+' m '+(cos(dir)>.9?'↑':sin(dir)>0?'←':'→')
 $('hit').textContent=!free&&d<2.7?'Free':near&&backstab(a)?'Ambush':'Strike'
 $('hp').style.width=max(0,player.hp)+'%';$('st').style.width=energy+'%'
 $('tip').textContent=foes.some(f=>f.hp>0&&f.wind>0)?'Dodge now':a&&dist(player,a)<6?(a===boss?'Vale':'Sentry')+' · '+a.hp+' HP':time<7?'Drag to look · Sneak behind the sentry':''
 if(player.hp<=0)stop('Fallen','Vale still holds the crossing. Stay low and approach from behind.','Retry chapter')
 else if(free&&boss.hp<=0)stop('Crossing<br>freed','Ruth and Eli carry the news upriver. The uprising has begun. In Vale’s dispatch case lies a letter bearing President Grant’s seal. End of Chapter I.','Play again')
}
const clock=new T.Clock()
function frame(){
 let dt=min(.05,clock.getDelta());motes.position.y=sin(clock.elapsedTime*.5)
 if(running){time+=dt;tick(dt)}
 let p=player.p
 if(!running&&time===0){
 cam.position.set(1.3,1.5,17.7);cam.lookAt(cam.aspect>1?-1.6:0,cam.aspect>1?1.13:1.95,15)
 }else{
 let length=4.6
 for(let i=.5;i<4.6;i+=.15)if(walls.some(([x,z,w,d])=>abs(p.x+i*sin(yaw)-x)<w&&abs(p.z+i*cos(yaw)-z)<d)){length=i;break}
 cam.position.set(p.x+length*sin(yaw),2+length*.31,p.z+length*cos(yaw));cam.lookAt(p.x-sin(yaw)*2,1.04,p.z-cos(yaw)*2)
 }
 sky.position.copy(cam.position);renderer.render(scene,cam);requestAnimationFrame(frame)
}
frame()
