/* Street contracts use the same map, clock and cash ledger as Runnr.
   Jobs are session-only. Rep, purchases and rewards persist. */
G.shift = (() => {
  let job = null, rep = 0;
  const offers = [
    ['Harbor sprint', 'Ride through five gates on the boulevard in 95 seconds.', 85],
    ['Sealed cargo', 'Collect a case at the hospital. Shake the patrol and get home clean.', 240],
    ['Clean run', 'Visit three stores without crashing. Stop at each door.', 125],
    ['The Plug', 'Track the weapons dealer. Hop off and tap TALK.', 0]
  ];
  const upgrades = {
    motor: ['Motor', '+1.3 m/s top speed and quicker starts', 85],
    battery: ['Battery', '+35% of stock capacity', 65],
    brakes: ['Brakes', '+1.5 m/s² braking', 40],
    tires: ['Tires', '+15% steering response', 50]
  };
  const distance = (p,q) => Math.hypot(p.x-q.x,p.z-q.z);
  function start(id) {
    const s = G.runnr.st, c = G.city, p = G.player.S;
    if (G.living?.state.favor || job || s.order || G.combat.st.outcome || !offers[id]) return false;
    s.online = false; s.offer = null;
    const gate = (i,j) => ({x:c.xs[i], z:c.zs[j], name:c.NSN[i]});
    const routes = [
      [gate(3,3), gate(4,3), gate(5,3), gate(5,4), gate(4,4)],
      [{...c.places.hospital,name:'Collect case'}, {...c.home,name:'Return home'}],
      c.restaurants.slice().sort((a,b)=>distance(p,a)-distance(p,b)).filter((a,i,l)=>!i || distance(a,l[i-1])>22).slice(0,3),
      [{...c.places.plug,name:'The Plug'}]
    ];
    job = {id, route:routes[id], index:0, time:[95,220,150,Infinity][id], crashes:p.crashes, hold:0};
    G.hud.togglePhone(false);
    G.hud.toast(offers[id][0] + ' · Follow the beacon', 'info');
    return true;
  }
  function cancel() { job = null; }
  function target() {
    if (!job) return null;
    const {route,index,id} = job, pt = route[index];
    const label = id === 0 ? 'Gate '+(index+1)+' / 5' : id === 1 && index && G.combat.st.wanted ? 'Lose the patrol' : pt.name;
    return {x:pt.x,z:pt.z,label,col:[.22,1.15,.95]};
  }
  function status() {
    if (job.id === 3) return 'Hop off nearby';
    return Math.ceil(job.time)+'s · '+(job.id === 0 ? 'Ride through' : 'Stop nearby');
  }
  function step(dt) {
    if (!job) return;
    const p = G.player.S, st = G.combat.st, {id,route,index} = job;
    if (st.outcome || (job.time -= dt) <= 0 || (id === 2 && p.crashes !== job.crashes)) {
      G.hud.toast('Contract lost · Try again in Jobs', 'bad'); cancel(); return;
    }
    if (id === 3) { if (G.combat.plugNear()) { cancel(); G.hud.toast('Tap TALK to shop', 'info'); } return; }
    const near = distance(p,route[index]) < (id === 0 ? 10 : 4);
    if (!near || p.fall > 0 || (id === 0 ? p.mode !== 'ride' : Math.abs(p.v)>1.5)
        || (id === 1 && index && st.wanted)) { job.hold = 0; return; }
    if ((job.hold += dt) < (id === 0 ? 0 : .5)) return;
    job.hold = 0;
    if (++job.index < route.length) {
      if (id === 1) {
        st.heat = Math.max(48,st.heat); st.wanted = true; st.seenT = 0; st.unitT = 0;
        G.hud.toast('Case tracked! Lose the police before returning.', 'bad');
      }
      G.audio.chime(1); return;
    }
    const [name,,base] = offers[id], pay = base + Math.min(rep,10)*5+(G.story?.bonus('solo')||0);
    const s = G.runnr.st;
    s.cash += pay; s.log.unshift([G.runnr.clock(), name, pay]); rep++;
    cancel(); G.audio.cash(); G.hud.toast(name+'  +$'+pay+'  ·  Rep '+rep, 'good'); G.save();
  }
  function price(key) {
    const level = G.player.S.up[key];
    return level >= 3 ? 0 : upgrades[key][2]*(level+1);
  }
  function buy(key) {
    const cost = price(key), s = G.runnr.st;
    if (!cost || cost > s.cash || G.combat.st.outcome) return false;
    G.player.S.up[key]++;
    s.cash -= cost; s.log.unshift([G.runnr.clock(), upgrades[key][0], -cost]);
    G.audio.cash(); G.save(); return true;
  }
  function phone(b) {
    const s = G.runnr.st, c = G.combat;
    let html = '<h3>Street jobs · Rep '+rep+' · '+G.runnr.money(s.cash)+'</h3>';
    if (job) html += '<div class="item">'+offers[job.id][0]+'<button id="quitJob">Cancel</button></div>';
    else if (G.living?.state.favor) html += '<div class="item">Parcel in progress<button id="dropFavor">Cancel parcel</button></div>';
    else if (s.order) html += '<p>Finish your Runnr order first.</p>';
    else html += offers.map(([name,desc,pay],i)=>`<div class="item"><div><b>${name}</b><div class="dim">${desc}</div></div><button data-job="${i}">${pay?'$'+(pay+Math.min(rep,10)*5+(G.story?.bonus('solo')||0)):'GPS'}</button></div>`).join('');
    html += '<div class="item"><div><b>House licks</b><div class="dim">Hit a house you have delivered to. Plan it from your notes, sell what you get at Cash Express.</div></div><button data-notes="1">Notes</button></div>';
    html += '<h3>Garage & gear</h3>';
    for (const [key,[name,desc]] of Object.entries(upgrades)) {
      const cost = price(key), level = G.player.S.up[key]+'/3';
      html += `<div class="item"><div><b>${name} · ${level}</b><div class="dim">${desc}</div></div><button data-up="${key}" ${!cost||s.cash<cost?'disabled':''}>${cost?'$'+cost:'Full'}</button></div>`;
    }
    { const on = c.st.armor > 0, v = c.VESTS[c.st.vest || 'street']; html += `<div class="item"><div><b>${on ? v.name+' · '+Math.ceil(c.st.armor/c.vestMax()*100)+'%' : 'Bullet vest'}</b><div class="dim">${on ? 'On until it is shot through. Ironside Arms fixes it.' : 'Keeps most of a bullet off you. Ironside Arms, from $'+c.VESTS.light.price+'.'}</div></div><button data-arms="1">GPS</button></div>`; }
    if(G.life) html += '<div class="item"><div><b>Another scooter</b><div class="dim">Volt Cycles lets you take one out for a minute. From $'+G.life.CAT.dash.price+'.</div></div><button data-volt="1">GPS</button></div>';
    html += '<h3>Loadout</h3>';
    for (const k of c.ORDER.filter(k=>c.inv.owned[k])) {
      const w = c.W[k];
      html += `<div class="item">${w.name} ${w.mag?c.inv.mag[k]+' / '+c.inv.ammo[k]:''}<button data-equip="${k}">${k===c.inv.cur?'Ready':'Equip'}</button></div>`;
    }
    b.innerHTML = html;
    b.onclick = e => {
      const {job:id,up,equip,notes,volt,arms} = e.target.dataset;
      if(arms){G.places.pinTo('Ironside Arms');G.hud.togglePhone(false);return;}
      if(volt){G.places.pinTo('Volt Cycles');G.hud.togglePhone(false);return;}
      if(notes){G.hud.openApp('notes');return;}
      
      if(e.target.id==="dropFavor"){G.living.state.favor=null;G.save();phone(b);return;}
      if (id != null) start(+id);
      if (e.target.id === 'quitJob') { cancel(); phone(b); }
      if (up) { buy(up); phone(b); }
      if (equip && c.inv.owned[equip]) { c.inv.cur = equip; c.st.reload = 0; G.hud.togglePhone(false); }
    };
  }
  return { price, start, target, cancel, buy, status, step, phone, get rep(){return rep;}, set rep(n){rep=n;} };
})();
