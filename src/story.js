// First Shift is the opening Runnr order. Store subsequent beats in the slot's living data.
G.story=(()=>{
  const titles=['First Shift','Short Change','Paper Trail','On the Record','Sunday Morning'];
  const data=()=>G.living.state.campaign ||= {beat:0,choices:[],paused:false};
  const ready=()=>G.slot && (G.runnr.st.story>=2 || (!G.runnr.st.story && G.runnr.st.done>0));
  const chapter=b=>[2,2,3,3,4,4,5,5][b];
  function scene(){
    const c=G.city,a=data(),[share,source,publicity]=a.choices;
    const home={...c.home,name:'Apartment'},garage=c.places.shops.find(x=>x.type==='garage');
    const diner=c.restaurants[0],market=c.places.shops.find(x=>x.type==='market');
    const hospital={...c.places.hospital,name:'Hospital'},station={...c.places.police,name:'Police station'};
    // Destination, speaker, line and [reply, payout] pairs. Choice zero builds solidarity.
    switch(a.beat){
      case 0:return [home,'Rios','Check the receipt under your door. The customer left me twelve bucks. Runnr paid me two. Mina kept the kitchen copy. Will you get it?',['I’ll go ask Mina',0]];
      case 1:return [diner,'Mina','Same missing ten on every night order. I’ve got $40 in the riders’ jar for whoever sorts this out. Rios needs a new tire before tonight.',['Split with Rios · +$20',20],['Keep the fee · +$40',40]];
      case 2:return [garage,'Rios',(share?'I walked here. Tire’s still flat.':'That twenty got me rolling again. Thanks.')+' We need a second receipt. Nurse Dee kept hers. The market manager also offered cash for a private audit.',['Visit Dee at the hospital',0],['Take the market contract',0]];
      case 3:return source?[market,'Leon','I signed off on the deductions. They called it a service fee. Here’s the whole ledger and what I owe you. Keep my name out of it.',['Copy the ledger · +$55',55]]:[hospital,'Dee','My whole ward tipped after that storm. We still have the receipts. Take them, and take this for the ride.',['Collect signed receipts · +$30',30]];
      case 4:return [diner,'Mina',(source?'Leon’s ledger shows six months of deductions.':'Twelve signatures from one ward. That’ll get their attention.')+' We can file together or take a settlement. Runnr wants an answer tonight.',['File a public report',0],['Negotiate privately',0]];
      case 5:return publicity?[garage,'Rios','They agreed to a refund. They want one rider to sign for all of us. Take the advance and read the terms at home.',['Collect advance · +$55',55]]:[station,'Officer Bell','Your report is on file. The riders raised money for your time. Take this stamped copy to the garage.',['Take the stamped copy · +$35',35]];
      case 6:return [publicity?home:garage,'Rios',(publicity?'There’s a catch. Sign alone and the rest of us lose our claim.':'The report worked. They’re releasing the money, but we need someone to run dispatch.')+' Mina’s waiting at the kitchen. You get the last word.',['Meet Mina',0]];
      case 7:return [diner,'Mina',(share?'Rios still remembers that tire.':'Rios vouched for you.')+' We can run our own night shift, or you can take the solo contract. Which key do you want?',['Rider co-op · +$'+coopPay()+' and $3 per delivery',coopPay()],['Solo contract · +$110 and $10 per street job',110]];
    }
  }
  function coopPay(){return 40+data().choices.filter(x=>x===0).length*15;}
  function bonus(kind){return data().ending===kind?(kind==='coop'?3:10):0;}
  function target(){
    if(!ready()||data().paused||data().ending)return null;
    const [d]=scene();
    return {x:d.x,z:d.z,label:'Ch. '+chapter(data().beat)+' · '+d.name,col:[1,.69,.18],campaign:true};
  }
  function here(r){
    const t=target();
    return t && Math.hypot(t.x-r.xDoor,t.z-r.zDoor)<.1 && !G.runnr.st.order && !G.shift.target() && !G.living.state.favor;
  }
  function ending(){
    return data().ending==='coop'?'Our Shift · Mina handles dispatch. Rios takes the first run. Every Runnr delivery now pays $3 extra.':'Own Lane · Your name is on the contract. Rios starts his own route. Every paid street job now earns $10 extra.';
  }
  function talk(r,service){
    const a=data(),beat=a.beat,n=chapter(beat),[,speaker,line,...opts]=scene();
    const buttons=opts.map(([label,pay],i)=>[label,()=>{
      if(a.beat!==beat)return;
      if(opts.length>1)a.choices.push(i);
      const s=G.runnr.st;
      if(pay){s.cash+=pay;s.earned+=pay;s.log.unshift([G.runnr.clock(),titles[n-1],pay]);G.audio.cash();}
      a.beat++;
      if(a.beat===8)a.ending=i?'solo':'coop';
      G.places.clearPin();G.save();
      G.living.panel(a.ending?'Credits · Night Shift':titles[n-1],a.ending?ending():'Next stop · '+target().label+'. Go inside and walk to the counter.',[['Use counter',service]]);
    }]);
    buttons.push(['Use counter instead',service]);
    G.living.panel('0'+n+' / '+titles[n-1],speaker+' — “'+line+'”',buttons);
  }
  function card(){
    if(!G.slot)return '';
    if(!ready())return '<h3>01 · First Shift</h3><p>Complete your first Runnr delivery to hear from Rios.</p>';
    const a=data();
    if(a.ending)return '<h3>Story complete</h3><p>'+ending()+'</p>';
    const n=chapter(a.beat),[d,speaker]=scene();
    return '<h3>Story · 0'+n+' / 05 · '+titles[n-1]+'</h3><div class="item"><div>'+speaker+' · '+d.name+'<div class="dim">Enter and visit the counter. Active jobs take priority.</div></div><button id="trackStory">'+(a.paused?'Resume':'Pause')+'</button></div>';
  }
  function toggle(){const a=data();a.paused=!a.paused;if(!a.paused)G.places.clearPin();G.save();}
  return {card,toggle,here,talk,target,bonus};
})();
