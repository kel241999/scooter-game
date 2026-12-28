// Four camera moves through the playable yard, with titles between shots.
const shots=[
  ["The peace of 1865","In this history the Confederacy won the war. Its peace treaty left slavery intact. On paper, the fighting was over.",[5,9,23],[-9,4,-8]],
  ["Freeman Yard · Virginia, 1868","At the quarters Ruth kept a key. Eli knew when the watch changed. Catcher knew which boards would creak.",[-16,2.5,17],[-5,1.4,11]],
  ["The name he chose","The night they opened that gate, Catcher walked out under a name he chose for himself. Freeman.",[-1,2.7,2],[-5,1,-3]],
  ["Catcher’s vow","“I’ll go back for whoever wants out. Then I’ll go back again. And I’ll keep on until the South that put us here falls.”",[-8,2.4,1],[-5,1.25,-3]]
];
export function opening({cam,draw,showCast,resume}){
  const overlay=document.querySelector("#opening"),caption=document.querySelector("#openingText"),heading=document.querySelector("#openingTitle");
  let index=0,elapsed=0,stamp=0,frame=0;
  function close(){cancelAnimationFrame(frame);overlay.hidden=true;resume();}
  function next(){if(++index===shots.length)return close();elapsed=0;caption.textContent=shots[index][1];heading.textContent=shots[index][0];}
  function render(now){
    if(overlay.hidden)return;
    elapsed+=Math.min(.1,(now-stamp)/1000);stamp=now;
    if(elapsed>=8){next();if(overlay.hidden)return;}
    const [,,eye,at]=shots[index];cam.position.set(eye[0]+elapsed*.14,eye[1],eye[2]-elapsed*.16);cam.lookAt(...at);cam.updateMatrixWorld();
    draw();frame=requestAnimationFrame(render);
  }
  overlay.hidden=false;heading.textContent=shots[0][0];caption.textContent=shots[0][1];showCast();
  document.querySelector("#openingNext").onclick=next;document.querySelector("#openingSkip").onclick=close;
  stamp=performance.now();frame=requestAnimationFrame(render);
}
