import {speak,silence,narrate,speaking} from "./voices.js";
// Four camera moves through the playable yard, with titles between shots.
const shots=[
  ["The peace of 1865","Folks said the war was done. Well now, the Confederacy won its treaty, and we still heard that yard gate lock come sundown.",[5,9,23],[-9,4,-8]],
  ["Freeman Yard · Virginia, 1868","Ruth had that key tucked away. Eli could tell the watch by its footfall. Catcher? He knew every board that tattled.",[-16,2.5,17],[-5,1.4,11]],
  ["The name he chose","Come morning, he aimed to answer to a name of his own choosing. Freeman. I reckon he’d carried it awhile already.",[-1,2.7,2],[-5,1,-3]],
  ["Catcher’s vow","“I’ll go back for whoever wants out. Then I’ll go back again. And I’ll keep on until the South that put us here falls.”",[-8,2.4,1],[-5,1.25,-3]]
];
export function opening({cam,draw,showCast,resume}){
  const overlay=document.querySelector("#opening"),caption=document.querySelector("#openingText"),heading=document.querySelector("#openingTitle");
  let index=0,elapsed=0,stamp=0,frame=0;
  function close(){silence();cancelAnimationFrame(frame);overlay.hidden=true;resume();}
  function next(){if(++index===shots.length)return close();elapsed=0;caption.textContent=shots[index][1];heading.textContent=shots[index][0];if(index===3)speak(shots[index][1],"Catcher");else narrate(index,shots[index][1]);}
  function render(now){
    if(overlay.hidden)return;
    elapsed+=Math.min(.1,(now-stamp)/1000);stamp=now;
    if(elapsed>=8 && (!speaking() || elapsed>=22)){next();if(overlay.hidden)return;}
    const [,,eye,at]=shots[index];cam.position.set(eye[0]+elapsed*.14,eye[1],eye[2]-elapsed*.16);cam.lookAt(...at);cam.updateMatrixWorld();
    draw();frame=requestAnimationFrame(render);
  }
  overlay.hidden=false;heading.textContent=shots[0][0];caption.textContent=shots[0][1];showCast();narrate(0,shots[0][1]);
  document.querySelector("#openingNext").onclick=next;document.querySelector("#openingSkip").onclick=close;
  stamp=performance.now();frame=requestAnimationFrame(render);
}
