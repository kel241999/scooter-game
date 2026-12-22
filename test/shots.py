"""Headless check of the whole game on a phone-size screen: loads a save from before the new graphics, rides, hops, does tricks,
drifts, boosts, grinds, walks, vaults, fires every weapon, gets wasted and busted, visits every kind of room, plays the first
order and a story beat, saves and loads, and keeps screenshots.
usage: python3 test/shots.py [outdir] [quality 0-2]"""
import sys, os, json
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'test', 'out')
q = int(sys.argv[2]) if len(sys.argv) > 2 else 0
os.makedirs(out, exist_ok=True)
errors, fails = [], []
J = json.dumps
def check(name, ok, info=''):
    print(('ok   ' if ok else 'FAIL ') + name, info if not isinstance(info, (dict, list)) else J(info)[:400], flush=True)
    if not ok: fails.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 844, 'height': 390}, device_scale_factor=1, has_touch=True, is_mobile=True)
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    # a career saved by V4 has to keep working
    old = {'v': 1, 't': 86400 * 2 + 36000, 'cash': 412.5, 'ratings': [5, 5, 4], 'done': 9, 'earned': 96, 'notes': {}, 'log': [], 'bills': [{'name': 'Room rent', 'amt': 175, 'due': 86400 * 7 - 60, 'every': 86400 * 7, 'late': 0}], 'lastDay': 2, 'strikes': 0, 'deactivated': 0, 'story': 2, 'rep': 3, 'order': None,
           'living': {'friends': {}, 'owned': [0, 2], 'shirt': 2, 'stash': 40, 'meals': 1, 'favor': None, 'campaign': {'beat': 2, 'choices': [0], 'paused': False}},
           'combat': {'inv': {'owned': {'fists': True, 'knife': True, 'pistol': True, 'smg': True}, 'ammo': {'pistol': 30, 'smg': 60}, 'mag': {'pistol': 15, 'smg': 24}, 'cur': 'pistol'}, 'heat': 0, 'wanted': False, 'test': False, 'armor': 55},
           'p': {'x': 44, 'z': 2.6, 'h': 1.57, 'batt': .9, 'inj': 0, 'up': {'battery': 1, 'motor': 2, 'tires': 0, 'brakes': 0}, 'odo': 3000, 'mode': 'ride', 'sc': {'x': 0, 'z': 0, 'y': .16, 'h': 0}}}
    pg.add_init_script(f"window.HOLD=1;window.TEXSIZE=256;window.FORCEDPR=1;window.KEEP=1;if(location.search==='?seed'){{localStorage.setItem('scoot.save1',{J(J(old))});localStorage.setItem('scoot.settings',{J(J({'gfx': q, 'vol': 0}))})}}")
    def load():
        # only the first visit starts from the prepared save. The pause gives the browser time to write the last one down
        pg.wait_for_timeout(400); pg.goto('file://' + os.path.join(here, 'index.html') + ('' if getattr(load, 'done', 0) else '?seed')); load.done = 1
        pg.wait_for_function('window.GAME', timeout=240000)
    load(); pg.evaluate('for(let i=0;i<8;i++)GAME.drawTitle(.02)'); pg.screenshot(path=f'{out}/00-title.png')
    ev = lambda js: pg.evaluate('(()=>{const G=GAME.G,P=G.player.S,C=G.combat,T=G.tricks,R=G.runnr;const idle={gas:0,brake:0,steer:0,mx:0,my:0,run:false,fire:false,mount:false,act:false,boost:false,jump:false,hopHeld:false,hopRel:false,grab:false,nofoot:false,man:false,nman:false,lean:0};const ride=(x,z,h,v)=>{Object.assign(P,{mode:"ride",x,z,h,v,vy:0,air:false,rail:null,man:0,drift:null,slip:0,fall:0,rag:null,flight:null,lift:0,yaw:0});P.y=G.city.groundY(x,z);T.reset();GAME.cam.yaw=h;};const foot=(x,z,h)=>{Object.assign(P,{mode:"walk",x,z,h,v:0,vy:0,air:false,rail:null,man:0,drift:null,fall:0,rag:null,flight:null,lift:0,inj:0});P.y=G.city.groundY(x,z);GAME.cam.yaw=h;G.camYaw=h;};' + js + '})()')
    shot = lambda n: (pg.evaluate('GAME.frame();GAME.still(6)'), pg.screenshot(path=f'{out}/{n}.png'))
    # title, slots, V4 save
    pg.evaluate("document.getElementById('play').click()"); check('three slots, first one in use', pg.evaluate("[...document.querySelectorAll('#slots button')].map(b=>b.textContent)")[:3] == ['01   /   Day 3  ·  $412.50  ·  9 drops', '02   /   New career   +', '03   /   New career   +'], pg.evaluate("[...document.querySelectorAll('#slots button')].map(b=>b.textContent)"))
    pg.evaluate("document.querySelector('#slots button').click()")
    r = ev("return {cash:R.st.cash,smg:!!C.inv.owned.smg,armor:C.st.armor,rep:G.shift.rep,beat:G.living.state.campaign.beat,stash:G.living.state.stash,up:P.up.motor,score:T.st.score,slot:G.slot}"); check('a V4 career loads', r == {'cash': 412.5, 'smg': True, 'armor': 55, 'rep': 3, 'beat': 2, 'stash': 40, 'up': 2, 'score': 0, 'slot': 1}, r)
    r = ev('GAME.sim(4,{...idle,gas:1});return {v:P.v,mode:P.mode,fall:P.fall}'); check('rides', r['v'] > 5 and r['fall'] <= 0, r); shot('01-riding')
    ev("G.traffic.cars.length=0;C.setTest(false)")
    # tricks
    r = ev("ride(20,2.6,Math.PI/2,7);T.flicks.push('u');GAME.sim(.1,idle);const y0=P.air;let top=0;for(let i=0;i<60&&P.air;i++){GAME.sim(1/60,idle);top=Math.max(top,P.y)}return {air:y0,top,fall:P.fall}"); check('hops', r['air'] and r['top'] > .3 and r['fall'] <= 0, r)
    ev("ride(20,2.6,Math.PI/2,7);T.pad.on=true;T.pad.y=-1;GAME.sim(.4,{...idle,gas:1});T.pad.y=0;T.pad.on=false;T.flicks.push('u');GAME.sim(.08,idle);T.flicks.push('dl');GAME.sim(.06,idle);T.flicks.push('l');GAME.sim(.02,idle)"); shot('02-tailwhip')
    r = ev("GAME.sim(.9,idle);return {list:T.combo.list,fall:P.fall}"); check('tailwhip and barspin land', any('Tailwhip' in x['name'] for x in r['list']) and r['fall'] <= 0, r)
    r = ev("const j=P.juice;GAME.sim(1.6,idle);return {score:T.st.score,sk:T.st.sk,juice:P.juice,j}"); check('combo pays score, skill and Juice', r['score'] > 200 and r['sk']['spin'] > 0 and r['sk']['pop'] > 0 and r['juice'] > r['j'], r)
    r = ev("ride(20,2.6,Math.PI/2,7);T.pad.on=true;T.pad.y=-1;GAME.sim(.45,{...idle,gas:1});T.pad.on=false;T.pad.y=0;T.flicks.push('u');GAME.sim(.62,{...idle,steer:-1});let n=0;while(P.air&&n++<90)GAME.sim(1/60,idle);return {l:T.combo.list,fall:P.fall,spin:T.a.spin}"); check('spin counted or bailed cleanly', len(r['l']) > 0 or r['fall'] > 0, r)
    ev("GAME.sim(3,idle);ride(20,2.6,Math.PI/2,6);T.pad.on=true;T.pad.y=-.72;GAME.sim(1.5,{...idle,gas:1})"); shot('03-manual')
    r = ev("const l=T.combo.list.slice();T.pad.on=false;T.pad.y=0;GAME.sim(1.6,idle);return {l,fall:P.fall,bal:T.st.sk.bal}"); check('manual scores', any(x['name'] == 'Manual' for x in r['l']), r)
    r = ev("const L=G.city.rails.filter(r=>r.kind==='rail'&&r.y===r.y1).sort((a,b)=>Math.hypot(b.x1-b.x0,b.z1-b.z0)-Math.hypot(a.x1-a.x0,a.z1-a.z0))[0];const h=Math.atan2(L.x1-L.x0,L.z1-L.z0);ride(L.x0-Math.sin(h)*2.2,L.z0-Math.cos(h)*2.2,h,6.5);T.flicks.push('u');let n=0;while(!P.rail&&n++<70)GAME.sim(1/60,idle);const on=!!P.rail;GAME.sim(.35,idle);return {on,y:P.y,ry:L.y}"); check('grinds a rail', r['on'], r); shot('04-grind')
    r = ev("GAME.sim(2.5,idle);const L=G.city.rails.find(r=>r.y1<r.y-.2);const h=Math.atan2(L.x1-L.x0,L.z1-L.z0);ride(L.x0+Math.sin(h)*.1,L.z0+Math.cos(h)*.1,h,4);P.y=L.y+.12;P.air=true;P.vy=-.2;T.begin(P);let n=0;while(!P.rail&&n++<40)GAME.sim(1/60,idle);const y0=P.y,on=!!P.rail;GAME.sim(.3,idle);return {on,y0,y:P.y}"); check('grinds down a handrail', r['on'] and r['y'] < r['y0'] - .05, r)
    r = ev("const L=G.city.ramps.filter(r=>r.h>1.4)[0];const h=Math.atan2(L.s,L.c);GAME.sim(2.5,idle);ride(L.x-L.s*7,L.z-L.c*7,h,10);let top=0,air=0;for(let i=0;i<120;i++){GAME.sim(1/60,{...idle,gas:1,boost:1,my:P.air?-1:0});top=Math.max(top,P.y);air+=P.air?1:0}return {top,air,flips:T.combo.list.map(x=>x.name),fall:P.fall}"); check('ramps launch', r['top'] > 1.6 and r['air'] > 30, r)
    r = ev("GAME.sim(3,idle);ride(20,2.6,Math.PI/2,11);const j=P.juice=1;GAME.sim(1.2,{...idle,gas:1,boost:true});return {v:P.v,b:P.boosting,juice:P.juice}"); check('boost burns Juice and is fast', r['b'] and r['juice'] < .95 and r['v'] > 11, r)
    r = ev("ride(20,3.2,Math.PI/2,12);let m=0,d=0;for(let i=0;i<70;i++){GAME.sim(1/60,{...idle,gas:1,brake:1,steer:.8});if(P.drift){d++;m=Math.max(m,Math.abs(P.slip))}}return {d,m,v:P.v,fall:P.fall}"); check('brake into a turn drifts', r['d'] > 25 and r['m'] > .2, r); shot('05-drift')
    # on foot: run, jump, vault, every weapon
    r = ev("GAME.sim(2,idle);G.player.place(44,-4.2,Math.PI/2);G.player.hopOff();GAME.sim(.1,idle);const x=P.x,z=P.z;GAME.sim(2,{...idle,my:1,run:true});return {mode:P.mode,d:Math.hypot(P.x-x,P.z-z)}"); check('hop off and run', r['mode'] == 'walk' and r['d'] > 4, r); shot('06-running')
    r = ev("GAME.sim(.3,{...idle,jump:true});return {lift:P.lift}"); check('jumps on foot', r['lift'] > .5, r); shot('07-jump')
    r = ev("const b=G.city.cols.find(b=>{if(b.k!=='fence'||b.x1-b.x0<2)return false;const x=(b.x0+b.x1)/2,z=b.z0-.68;foot(x,z,0);return !!G.player.vaultPath(0)});GAME.sim(.4,{...idle,jump:true});return {lift:P.lift,h:b.h,z:b.z1}"); check('vaults a fence', r['lift'] > r['h'] * .8, r); shot('08-vault')
    r = ev(f"GAME.sim(.8,idle);return {{over:P.z>{r['z']},lift:P.lift}}"); check('lands on the other side', r['over'] and r['lift'] == 0, r)
    r = ev("C.setTest(true);const f=C.fighters.find(o=>o.kind==='crew'&&o.weapon==='pistol');foot(f.home.x+7,f.home.z,0);P.h=Math.atan2(f.home.x-P.x,f.home.z-P.z);GAME.cam.yaw=P.h;G.camYaw=P.h;C.inv.cur='pistol';GAME.run(.5,idle);GAME.run(.5,{...idle,fire:true});return {mag:C.inv.mag.pistol,heat:C.st.heat,target:!!C.st.target}"); check('shoots', r['mag'] < 15 and r['heat'] > 0, r); shot('09-firefight')
    for w in ['revolver', 'smg', 'ar', 'shotgun', 'scout', 'knife', 'fists']:
        r = ev(f"C.inv.cur='{w}';C.st.cool=0;P.inj=0;P.fall=0;const m=C.inv.mag['{w}'];GAME.run(.4,{{...idle,fire:true}});return {{cur:C.inv.cur,before:m,mag:C.inv.mag['{w}']}}"); check('uses ' + w, r['cur'] == w and (r.get('mag') is None or r['mag'] < r['before']), r)
        if w in ('revolver', 'smg', 'scout'): shot('10-' + w)
    # wasted: a short slow ending, then outside the hospital with less money and everything else kept
    r = ev("R.st.cash=1000;C.st.outcome=null;P.fall=0;P.inj=100;const t0=R.st.t;GAME.sim(.1,idle);return {k:C.st.outcome,title:document.getElementById('ocTitle').textContent,t0}"); check('goes down as WASTED', r['k'] == 'wasted' and r['title'] == 'WASTED', r); t0 = r['t0']; ev('C.overStep(1.4)'); shot('11-wasted')
    r = ev("C.overStep(3);const h=G.city.places.hospital;return {cash:R.st.cash,d:Math.hypot(P.x-h.x,P.z-h.z),inj:P.inj,out:C.st.outcome,guns:Object.keys(C.inv.owned).filter(k=>C.inv.owned[k]).length,t:R.st.t,sc:Math.hypot(G.player.SC.x-P.x,G.player.SC.z-P.z),hid:document.getElementById('outcome').classList.contains('hide')}")
    check('respawns at the hospital, 10% poorer, guns kept', r['cash'] == 900 and r['d'] < 3 and r['inj'] == 0 and r['out'] is None and r['guns'] == 8 and r['hid'] and abs(r['t'] - t0) < 600 and r['sc'] < 3, r); shot('12-hospital')
    r = ev("C.arrested();const k=document.getElementById('ocTitle').textContent;C.overStep(1.4);return {k}"); shot('13-busted'); r2 = ev("C.overStep(5);const h=G.city.places.police;return {cash:R.st.cash,d:Math.hypot(P.x-h.x,P.z-h.z)}"); check('BUSTED costs 20%', r['k'] == 'BUSTED' and r2['cash'] == 720 and r2['d'] < 3, r2)
    r = ev("R.st.cash=20;P.inj=100;GAME.sim(.1,idle);C.overStep(5);return R.st.cash"); check('never below zero', r == 0, r)
    r = ev("R.st.cash=600;C.st.heat=95;C.st.wanted=true;for(const f of C.fighters)if(f.kind==='cop')f.gone=true;P.inj=100;GAME.sim(.1,idle);C.overStep(5);return {cash:R.st.cash,save:!!localStorage.getItem('scoot.save1'),heat:C.st.heat}"); check('full heat still just respawns', r['cash'] == 540 and r['save'] and r['heat'] == 0, r)
    # every kind of room, through its own door
    ev('C.setTest(false);GAME.setHour(14)')
    r = ev("const c=G.city,D=[{...c.home,k:'home'},{...c.places.hospital,k:'clinic'},{...c.places.police,k:'desk'},{...c.restaurants[2],k:'cafe'},...['market','style','garage'].map(k=>({...c.places.shops.find(s=>s.type===k),k}))],o=[];for(const d of D){foot(d.x,d.z,0);const a=G.actionHere();if(!a||a.label!=='ENTER'){o.push(d.k+' no door');continue}G.places.enter(a.door);GAME.frame();GAME.sim(1.2,{...idle,my:1});GAME.frame();const s=document.getElementById('service');o.push(G.places.room&&G.places.room.type===d.k&&!s.hidden?d.k+': '+s.textContent:d.k+' broken');document.getElementById('leave').onclick();}return o"); check('seven rooms open and serve', len(r) == 7 and not any('no door' in x or 'broken' in x for x in r), r)
    ev("const d=G.city.restaurants[2];foot(d.x,d.z,0);G.places.enter(G.places.near());GAME.frame();GAME.sim(.9,{...idle,my:1});for(let i=0;i<30;i++)GAME.frame()"); shot('14-room'); ev("document.getElementById('leave').onclick()")
    # story: chapter three at the garage, with both choices offered
    r = ev("P.inj=0;const t=G.story.target();foot(t.x,t.z,0);G.places.enter(G.places.near());GAME.sim(1.2,{...idle,my:1});document.getElementById('service').onclick();const d=document.getElementById('local');const o={label:t.label,open:d.open,text:d.querySelector('p').textContent.slice(0,40),n:d.querySelectorAll('button').length};d.querySelector('button').click();const b=G.living.state.campaign.beat;d.close();document.getElementById('leave').onclick();return {...o,b}"); check('story carries on', r['open'] and r['b'] == 3 and r['n'] == 4, r)
    # plug, delivery
    r = ev("const pl=G.city.places.plug;C.inv.owned={fists:true};R.st.cash=2000;foot(pl.x+1.5,pl.z,0);GAME.sim(.2,idle);const a=G.actionHere();G.hud.openShop();return {a:a&&a.label,buy:C.buy('pistol'),cash:R.st.cash}"); check('plug sells', r['a'] == 'TALK' and r['cash'] == 1650, r); shot('15-shop'); ev("document.getElementById('shop').classList.add('hide')")
    r = ev("const s=R.st;P.mode='ride';P.fall=0;s.deactivated=0;s.online=true;s.offer=null;s.order=null;s.nextOffer=0;GAME.setHour(11);GAME.sim(.3,idle);if(!s.offer)return 'no offer';const d0=s.done;R.accept();let t=R.target();G.player.place(t.x,t.z,0);GAME.sim(2,idle);t=R.target();G.player.place(t.x,t.z,0);GAME.sim(2,idle);return {done:s.done-d0}"); check('delivery', r != 'no offer' and r['done'] == 1, r)
    # a lick: planned from the notes, in through the back, something in the bag, out again, sold
    r = ev("const L=G.lick,h=G.city.houses.find(h=>h.sched&&!h.dog&&!h.night&&L.stock(h).length>3);R.scout(h);R.scout(h);C.st.heat=0;C.st.wanted=false;GAME.setHour(1.5);const w=h.ways.back;foot(w.x,w.z+1,w.h);G.hud.togglePhone(true);G.hud.openApp('notes');document.querySelector('[data-lk=\"'+h.id+'\"]').click();const plan=document.getElementById('phBody').textContent.length;document.getElementById('lkGo').click();foot(w.x,w.z,w.h);GAME.sim(.1,idle);const a=G.actionHere();G.input.enterTap=true;GAME.sim(.1,idle);let n=0;while(L.open&&n++<4000){const o=L.open;if(o.x>o.z.lo+.02&&o.x<o.z.lo+o.z.w-.02)G.input.enterTap=true;GAME.sim(1/60,idle)}for(let i=0;i<30;i++){GAME.sim(1/60,{...idle,my:-.5});GAME.frame()}return {plan,a:a&&a.label,inside:L.inside,quiet:L.job&&!L.job.alarm,phone:G.hud.phoneOpen}"); check('gets into a house', r['a'] == 'PICK THE LOCK' and r['inside'] and r['quiet'] and r['plan'] > 200 and not r['phone'], r); shot('22-lick')
    r = ev("const L=G.lick,j=L.job;j.loot.length=1;j.loot[0]={...L.LOOT.jewels,id:'jewels',v:300,gone:0};j.x=2.75;j.z=1.62;GAME.sim(.1,idle);const a=G.actionHere();GAME.sim(1.6,{...idle,act:true});GAME.frame();const bag=L.st.bag.length;j.x=j.ox;j.z=j.oz;GAME.sim(.2,{...idle,act:false});GAME.sim(.1,{...idle,act:true});GAME.sim(.1,{...idle,act:false});return {a:a&&a.label,bag,out:!L.inside,t:R.target()&&R.target().label,cls:document.body.className}"); check('takes something and leaves', 'HOLD' in r['a'] and r['bag'] == 1 and r['out'] and 'Cash Express' in r['t'] and 'inlick' not in r['cls'], r)
    r = ev("C.st.heat=0;C.st.wanted=false;const s=G.city.places.shops.find(s=>s.type==='pawn');foot(s.x,s.z,0);G.places.enter(G.places.near());GAME.sim(1.2,{...idle,my:1});const c=R.st.cash;document.getElementById('service').onclick();document.querySelector('#local button').click();document.getElementById('local').close();document.getElementById('leave').onclick();P.mode='ride';return {paid:R.st.cash-c,bag:G.lick.st.bag.length}"); check('sells it at the pawn shop', r['paid'] > 100 and r['bag'] == 0, r)
    # phone: only on foot, every app opens
    r = ev("G.hud.togglePhone(true);const no=G.hud.phoneOpen;const h=G.city.home;foot(h.x+3,h.z+1,0);G.hud.togglePhone(true);const o=[];for(const t of ['runnr','maps','jobs','notes','bank','tricks','settings'])try{G.hud.openApp(t);o.push(t+' '+document.getElementById('phBody').textContent.length)}catch(e){o.push(t+' '+e.message)}return {no,yes:G.hud.phoneOpen,o}"); check('phone opens on foot, all apps work', not r['no'] and r['yes'] and all(x.split(' ')[1].isdigit() for x in r['o']), r)
    ev("G.hud.openApp('tricks')"); shot('16-tricks-app'); ev("G.hud.openApp('maps')"); shot('17-map'); ev("G.hud.openApp('home')"); shot('18-phone'); ev('G.hud.togglePhone(false)')
    # night, rain
    ev("G.settings.weather='rain';GAME.setHour(21.5);G.traffic.spawn(30,3);G.player.place(44,2.6,Math.PI/2);P.mode='ride';for(let i=0;i<30;i++)GAME.frame();G.SKY.weather(1,21.5,99);G.SKY.W.wet=1;GAME.run(1.2,{...idle,gas:1})"); shot('19-night-rain'); ev("G.settings.weather='auto'")
    # save, load, second slot stays its own
    ev('G.save()'); s0 = ev('return [Math.round(T.st.score),R.st.cash,G.living.state.campaign.beat]'); load(); pg.evaluate('GAME.launch(1,false)')
    r = ev('return [Math.round(T.st.score),R.st.cash,G.living.state.campaign.beat]'); check('score, money and story survive a reload', r == s0 and s0[0] > 0, r)
    load(); r = ev("GAME.launch(2,true);GAME.sim(1,idle);return {cash:R.st.cash,order:R.st.order&&R.st.order.stage,score:T.st.score,one:JSON.parse(localStorage.getItem('scoot.save1')).cash}"); check('a new career starts with the first order', r['cash'] == 23 and r['order'] == 'pickup' and r['score'] == 0 and abs(r['one'] - s0[1]) < .01, r); shot('20-first-shift')
    r = ev("GAME.sim(60,idle);return {x:isFinite(P.x),cars:G.traffic.cars.length,peds:G.peds.list.length}"); check('a minute standing still', r['x'] and r['cars'] > 20, r)
    pg.set_viewport_size({'width': 390, 'height': 844}); ev("GAME.setHour(17.5);G.player.place(44,2.6,Math.PI/2);GAME.run(2,{...idle,gas:1})"); shot('21-upright')
    b.close()
print('errors:', errors[:8] or 'none'); print('failed:', fails or 'none'); sys.exit(1 if errors or fails else 0)
