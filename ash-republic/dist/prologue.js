import {speak,silence,narrate,speaking} from "./voices.js";
// Four camera moves through the playable yard, with titles between shots.
const shots=[
  ["The peace of 1865","Folks said the war was done. Well now, the Confederacy won its treaty, and we still heard that yard gate lock come sundown.",[5,9,23],[-9,4,-8]],
  ["Freeman Yard · Virginia, 1868","Ruth had that key tucked away. Eli could tell the watch by its footfall. Catcher? He knew every board that tattled.",[-16,2.5,17],[-5,1.4,11]],
  ["The name he chose","Come morning, he aimed to answer to a name of his own choosing. Freeman. I reckon he’d carried it awhile already.",[-1,2.7,2],[-5,1,-3]],
  ["Catcher’s vow","“I’ll go back for whoever wants out. Then I’ll go back again. And I’ll keep on until the South that put us here falls.”",[-8,2.4,1],[-5,1.25,-3]]
];
// The camera travels through the destination map while the mission clock is stopped.
const films={
 story:shots,
 newriver:[
  ["II · The thirteenth reply","Ruth · Twelve families answered. That last wire called you by your childhood name. Look at the date. Tomorrow.",[-9,6,49],[0,1.2,42],[-5,3,48]],
  ["Jacksonville, North Carolina","Catcher · Only Isaiah ever called me that. He used to tap three times through the floorboards.",[-2,1.8,41],[0,1.42,46],[1,1.65,42]],
  ["New River","Eli · A woman out of Bellamy’s place heard those taps. Major Ward can get a wagon through, if we hold that bridge.",[10,8,12],[0,1,-1],[5,4,8]],
  ["The bargain","Ruth · Then let him name it to our faces. Come on, Catcher.",[-6,1.8,39],[-4,1.4,43],[-4,1.6,40]]
 ],
 redbank:[
  ["III · A place on the boat","Isaiah · There was a woman at the crossing. She put her boy on the boat and stayed behind to count the others.",[-17,6,10],[-12,1,3],[-14,3,8]],
  ["Red Bank","Ruth · Mara Reed. She sent word from Cedar Ferry. The lodge keeps a book of every family still on this land.",[-2,2,12],[-5,1.4,16],[-4,1.7,12]],
  ["The lodge","Mara · That book tells us where to find them. The charter upstairs tells us who’s been selling them.",[6,5,-6],[1,2,-14],[4,3,-8]],
  ["Three boats waiting","Catcher · Keep a lantern lit at the landing. We’re bringing everybody.",[2,1.7,14],[0,1.45,18],[.4,1.6,15]]
 ],
 laboratory:[
  ["IV · The false manifest","Mara · Catcher, look at these names. I put six of these people on a boat myself. The army’s got ’em buried two weeks ago.",[-5,11,-17],[0,4,4],[4,8,-13]],
  ["Blackglass Laboratory","Ruth · Every page has the same stamp. Blackglass. And beside each name, a number.",[1,3.4,-6],[0,2.5,7],[0,2,-1]],
  ["Ward IV","Eli · I counted the tanks twice. One’s empty. And that iron door’s bent out toward us.",[5,2,9],[8,1.8,5],[6.5,1.75,8]],
  ["The ledger","Catcher · Take the book outside. If you hear three knocks, it’s me. Anything else, keep moving.",[-2,1.8,13.8],[0,1.4,17],[.2,1.6,14.3]]
 ]
};
export function opening({name='story',cam,draw,showCast,resume}){
 const film=films[name],overlay=document.querySelector('#opening'),caption=document.querySelector('#openingText'),heading=document.querySelector('#openingTitle');
 const skip=document.querySelector('#openingSkip'),advance=document.querySelector('#openingNext');
 let i=-1,t=0,frame=0,stamp=performance.now(),closed=false;
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function close(){
  if(closed)return;
  closed=true;cancelAnimationFrame(frame);silence();overlay.hidden=true;
  skip.onclick=advance.onclick=null;resume()
 }
 function next(){
  if(closed)return;
  if(++i===film.length)return close();
  silence();t=0;
  const [title,line]=film[i];
  heading.textContent=title;caption.textContent=line;
  advance.textContent=i===film.length-1?'Play chapter':'Next';
  if(name==='story'&&i<3)narrate(i,line);else speak(line,'Catcher')
 }
 function render(now){
  if(closed)return;
  const dt=Math.max(0,Math.min(.08,(now-stamp)/1000));stamp=now;
  if(!document.hidden){
   t+=dt;
   if(t>=7.5&&(!speaking()||t>22))next();
   if(closed)return;
   const [,,eye,at,end]=film[i],p=still?0:Math.min(1,t/8),u=p*p*(3-2*p);
   const to=end||[eye[0]+1.1,eye[1],eye[2]-1.25];
   cam.position.set(...eye.map((v,k)=>v+(to[k]-v)*u));cam.lookAt(...at);cam.updateMatrixWorld();
   showCast(dt);draw()
  }
  frame=requestAnimationFrame(render)
 }
 overlay.hidden=false;advance.onclick=next;skip.onclick=close;next();frame=requestAnimationFrame(render)
}
