// Residents, favors and purchases belong to the selected career.
G.living=(()=>{
  const colors=['#26282c','#cb442e','#30869c','#6a418c','#eadca7'];
  const styles=['Charcoal','Cayenne','Ocean','Grape','Sand'];
  const first=['Imani','Andre','Jules','Keisha','Cam','Toni','Dion','Luis','Sam','Kai'];
  const last=['Banks','Reyes','Price','Sims','Tran','Lee','Grant','Perry','Green'];
  const name=i=>first[i%10]+' '+last[Math.floor(i/10)%9];
  const jobs=['Line cook','Student','Mechanic','Courier','Nurse'];
  const greetings=['I’m due back at the grill in ten.','I’ve got class across town.','Been fixing flats since sunrise.','My battery quit halfway through a run.','I just worked a double.'];
  const state={friends:{},owned:[0],shirt:0,stash:0,meals:0,favor:null};
  const dialog=()=>document.getElementById('local');
  const cash=()=>G.runnr.st;
  function wear(i){state.shirt=i;G.player.look.shirt=G.col(colors[i]);delete G.player.look._c;}  // _c: colours worked out for the last jacket
  function load(d){if(d){Object.assign(state,d);wear(state.shirt);}}
  function panel(title,msg,buttons){
    const d=dialog();
    d.innerHTML='<small>NIGHT SHIFT　 /　 '+G.runnr.money(cash().cash)+'</small><h2></h2><p></p>';
    d.querySelector('h2').textContent=title;d.querySelector('p').textContent=msg;
    for(const [label,fn] of [...buttons,['Close',()=>d.close()]]){
      const b=document.createElement('button');b.textContent=label;b.onclick=fn;d.append(b);
    }
    if(!d.open)d.showModal();
  }
  function pay(cost,label,apply){
    const s=cash();
    if(cost>0 && cost>s.cash)return panel(label,'Not enough cash.',[]);
    s.cash-=cost;if(cost)s.log.unshift([G.runnr.clock(),label,-cost]);apply();G.save();
  }
  function nearby(){
    const p=G.player.S;
    if(p.mode!=='walk'||G.combat.armed()||G.combat.st.wanted)return;
    return G.peds.list.find(o=>o.active && ['idle','walk','act','gawk'].includes(o.state) && Math.hypot(p.x-o.x,p.z-o.z)<2.6 && G.city.raycast(p.x,p.z,o.x,o.z,1)===null);
  }
  function chat(o){
    const i=o.id,s=cash(),day=G.runnr.day(),friend=state.friends[i] ||= {level:0,day:-1};
    const title=name(i)+' · '+jobs[i%5];
    const buttons=[],p=G.player.S;
    o.h=Math.atan2(p.x-o.x,p.z-o.z);o.state='idle';o.t=3;o.phone=false;
    let text=friend.level?'Good to see you again. ':greetings[i%5]+' ';
    if(friend.day!==day)buttons.push(['Catch up',()=>{
      friend.day=day;friend.level++;G.save();chat(o);
    }]);
    else text+=['The apartment charger is free.','The garage is on the east side.','Hop over potholes before your front wheel hits.','You can stash rent money at home.','Dinner heals you faster than waiting.'][i%5]+' ';
    if(state.favor)text+='Your parcel goes to '+state.favor.name+'.';
    else if(!s.order && !G.shift.target() && friend.finished!==day){
      const choices=G.city.restaurants.filter(r=>Math.hypot(r.x-p.x,r.z-p.z)>85);
      if(choices.length){
        const dest=choices[(i+day)%choices.length],fee=18+Math.min(12,friend.level*3);
        text+='Can you take a parcel to '+dest.name+'?';
        buttons.push(['Take parcel · $'+fee,()=>{
          state.favor={x:dest.x,z:dest.z,name:dest.name,i,fee};s.online=false;s.offer=null;
          G.places.clearPin();G.save();dialog().close();G.hud.toast('Enter '+dest.name+' and speak to the clerk.','info');
        }]);
      }
    }
    panel(title,text+'   •   Trust '+friend.level,buttons);
  }
  function target(){
    const f=state.favor;
    return f && {...f,label:'Parcel · '+f.name,col:[.24,1,.9]};
  }
  /* part: at home, the corner you are standing in (bed, food, wear, ride or all) */
  function counter(r,part='all'){
    const t=r.type,f=state.favor,buttons=[],here=k=>part==='all'||part===k;
    if(t==='pawn')return G.lick.sell(r);
    if(t==='dealer')return G.life.deal(r);
    if(t==='guns')return G.hud.openShop(r);
    let msg='What do you need?';
    const again=()=>counter(r,part);
    if(f && Math.hypot(f.x-r.xDoor,f.z-r.zDoor)<.1){
      buttons.push(['Hand over parcel · +$'+f.fee,()=>pay(-f.fee,'Favor for '+name(f.i),()=>{
        const friend=state.friends[f.i];friend.finished=G.runnr.day();friend.level++;state.favor=null;
        panel(r.name,'Delivered. '+name(f.i)+' sent you $'+f.fee+'.',[]);
      })]);
    }
    if(t==='home'){
      msg={food:state.meals?state.meals+' meals in the fridge.':'The fridge is empty. Corner stores and restaurants sell meals to take home.',wear:'What are you wearing today?',ride:'',bed:'Shoebox under the bed: $'+state.stash+'.'}[part]??'Stash $'+state.stash+' · '+state.meals+' meals in the fridge. Withdraw cash before bills come due.';
      if(here('bed'))buttons.push(['Save game',()=>panel(r.name,G.slot&&G.save()?'Career saved.':'No save written.',[])],
        ['Stash $10',()=>pay(10,'Home deposit',()=>{state.stash+=10;again();})]);
      if(here('bed')&&state.stash)buttons.push(['Withdraw $10',()=>pay(-10,'Home withdrawal',()=>{state.stash-=10;again();})]);
      if(here('food')&&state.meals)buttons.push(['Eat a meal · heal 18',()=>{
        if(!G.player.S.inj)return panel(r.name,'Already healthy.',[]);
        state.meals--;G.player.S.inj=Math.max(0,G.player.S.inj-18);G.save();again();
      }]);
      if(here('bed')){if(G.runnr.hour()>=18||G.runnr.hour()<5)buttons.push(['Sleep until morning',()=>{G.runnr.sleep();dialog().close();}]);
      else msg+=' Sleep after 6 PM.';}
    }
    if(t==='home'&&here('wear')||t==='style')styles.forEach((label,i)=>{
      const own=state.owned.includes(i);
      if(!own && t==='home')return;
      buttons.push([(own?'Wear ':'Buy $14 · ')+label+(state.shirt===i?' ✓':''),()=>pay(own?0:14,label+' jacket',()=>{
        if(!own)state.owned.push(i);wear(i);again();
      })]);
    });
    if(G.life&&(t==='style'||t==='market'))buttons.push(...G.life.goods(t,again));
    if(t==='home'&&part==='wear'&&G.life&&G.life.worn)buttons.push(...G.life.worn(again));
    if(t==='home'&&here('ride')&&G.life){if(G.life.owned().length>1){if(part==='ride')return G.life.swap(r,()=>dialog().close());buttons.splice(1,0,['Your scooters · '+G.life.owned().length,()=>G.life.swap(r,again)]);}else if(part==='ride')msg='You have one scooter. Volt Cycles sells five more, and the ones you are not riding charge right here.';}
    if(t==='garage'){
      msg='Parts and installation included.';
      for(const key of ['motor','battery','tires','brakes']){
        const cost=G.shift.price(key);
        if(cost)buttons.push([key+' · $'+cost,()=>{if(G.shift.buy(key))again();else panel(r.name,'Not enough cash.',[]);}]);
      }
      if(!buttons.length)msg='All parts fully upgraded.';
    }
    if(t==='cafe'||t==='market'){
      buttons.push(['Take home two meals · $9',()=>pay(9,'Groceries',()=>{state.meals+=2;panel(r.name,'Two meals stocked at your apartment.',[]);})]);
      if(G.player.S.inj)buttons.push(['Eat here · $6',()=>pay(6,'Hot meal',()=>{G.player.S.inj=Math.max(0,G.player.S.inj-12);again();})]);
    }
    panel(r.name,msg,buttons);
  }
  return {panel,state,load,nearby,chat,target,counter,get paused(){return dialog().open;}};
})();
