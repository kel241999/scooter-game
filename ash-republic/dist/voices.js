// Keep the printed dialogue and spoken performance on the same cue.
import {profile} from "./profile.js";
let track=null;
export function narrate(index,words){
 silence();if(!profile.sound)return;
 track=new Audio(new URL("./voice/yard-"+index+".mp3",import.meta.url));
 const current=track;track.play().catch(()=>{if(track===current)speak(words)});
}
export function speaking(){return !!track&&!track.paused&&!track.ended || !!globalThis.speechSynthesis?.speaking}
export function silence(){if(track){track.pause();track=null;}globalThis.speechSynthesis?.cancel()}
export function speak(text, speaker="Narrator"){
  const synth=globalThis.speechSynthesis;
  if(!synth || !profile.sound)return;
  silence();
  for(const part of text.split(/\n(?=[^\n·]+ · )/)){
    const match=part.match(/^([^·\n]+) · ([\s\S]*)$/);
    const role=match?match[1]:speaker, words=match?match[2]:part;
    if(!words.trim())continue;
    const female=/Narrator|Ruth|Mara|Richmond|plantation/i.test(role);
    const candidates=synth.getVoices().filter(v=>/^en-US/i.test(v.lang));
    const preferred=female?/southern|jenny|samantha|joanna|aria|zira/i:/aaron|david|guy|alex|tom/i;
    const line=new SpeechSynthesisUtterance(words);
    line.voice=candidates.find(v=>preferred.test(v.name))||candidates[0]||null;
    line.lang="en-US";line.rate=role==="Narrator"?.88:role==="Eli"?1.04:.96;
    line.pitch=female?(role==="Ruth"?1.09:1):role.includes("General")?.78:.91;
    synth.speak(line);
  }
}
