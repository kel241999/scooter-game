"""Headless check: loads index.html on a phone-size screen, rides, hops, does tricks, grinds, walks, fires every weapon,
gets wasted and busted, buys from the plug, runs a delivery, saves and loads, and saves screenshots.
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
    print(('ok   ' if ok else 'FAIL ') + name, info if not isinstance(info, (dict, list)) else J(info))
    if not ok: fails.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 844, 'height': 390}, device_scale_factor=1, has_touch=True, is_mobile=True)
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    # an old save from before tricks and respawning existed has to keep working
    old = {'v': 1, 't': 86400 * 2 + 36000, 'cash': 412.5, 'ratings': [5, 5, 4], 'done': 9, 'earned': 96, 'notes': {}, 'log': [], 'bills': [{'name': 'Rent', 'amt': 325, 'due': 86400 * 6}], 'lastDay': 2, 'strikes': 0, 'deactivated': 0,
           'combat': {'inv': {'owned': {'fists': True, 'knife': True, 'pistol': True}, 'ammo': {'pistol': 30, 'ar': 0, 'shotgun': 0}, 'mag': {'pistol': 15, 'ar': 0, 'shotgun': 0}, 'cur': 'pistol'}, 'heat': 0, 'wanted': False, 'test': False},
           'p': {'x': 44, 'z': 2.6, 'h': 1.57, 'batt': .9, 'inj': 0, 'up': {'battery': 0, 'motor': 0, 'tires': 0, 'brakes': 0}, 'odo': 3000, 'mode': 'ride', 'sc': {'x': 0, 'z': 0, 'y': .16, 'h': 0}}}
    pg.add_init_script(f"window.TEXSIZE=256;window.FORCEDPR=1;window.KEEP=1;if(!sessionStorage.t){{sessionStorage.t=1;localStorage.setItem('scoot.save1',{J(J(old))});localStorage.setItem('scoot.settings',{J(J({'gfx': q, 'vol': 0}))})}}")
    pg.goto('file://' + os.path.join(here, 'index.html'))
    pg.wait_for_function('window.GAME', timeout=180000)
    pg.screenshot(path=f'{out}/0-title.png')
    ev = lambda js: pg.evaluate('(()=>{const G=GAME.G,P=G.player.S,C=G.combat,T=G.tricks;const idle={gas:0,brake:0,steer:0,mx:0,my:0,run:false,fire:false,mount:false,act:false};' + js + '})()')
    shot = lambda n: (pg.evaluate('GAME.still(6)'), pg.screenshot(path=f'{out}/{n}.png'))
    pg.evaluate('GAME.start(); GAME.pause()')
    check('old save loads', ev('return G.runnr.st.cash===412.5&&C.inv.owned.pistol&&T.st.score===0'))
    r = ev('GAME.sim(4,{...idle,gas:1});return {x:P.x,v:P.v,y:P.y,mode:P.mode,fall:P.fall}'); check('rides', r['v'] > 5 and r['fall'] <= 0, r); shot('1-riding')
    # hop, tricks
    r = ev("P.x=20;P.z=2.6;P.h=Math.PI/2;P.v=7;P.fall=0;G.traffic.cars.length=0;T.flicks.push('u');GAME.sim(.1,{...idle});const y0=P.air;let top=0;for(let i=0;i<60&&P.air;i++){GAME.sim(1/60,{...idle});top=Math.max(top,P.y)}return {air:y0,top,fall:P.fall}"); check('hops', r['air'] and r['top'] > .3 and r['fall'] <= 0, r)
    r = ev("T.pad.on=true;T.pad.y=-1;GAME.sim(.4,{...idle,gas:1});T.pad.y=0;T.pad.on=false;T.flicks.push('u');GAME.sim(.08,{...idle});T.flicks.push('dl');GAME.sim(.06,{...idle});T.flicks.push('l');GAME.sim(.02,{...idle})"); shot('2-tailwhip')
    r = ev("GAME.sim(.9,{...idle});return {list:T.combo.list,fall:P.fall,pts:T.combo.pts}"); check('tailwhip and barspin land', any('Tailwhip' in x['name'] for x in r['list']) and r['fall'] <= 0, r)
    r = ev("GAME.sim(1.6,{...idle});return {score:T.st.score,sk:T.st.sk}"); check('combo pays score and skill', r['score'] > 200 and r['sk']['spin'] > 0 and r['sk']['pop'] > 0, r)
    r = ev("P.v=7;P.x=20;T.pad.on=true;T.pad.y=-1;GAME.sim(.45,{...idle,gas:1});T.pad.on=false;T.pad.y=0;T.flicks.push('u');GAME.sim(.62,{...idle,steer:-1});let n=0;while(P.air&&n++<90)GAME.sim(1/60,{...idle});return {l:T.combo.list,fall:P.fall,spin:T.a.spin}"); check('spin counted or bailed cleanly', len(r['l']) > 0 or r['fall'] > 0, r)
    r = ev("GAME.sim(3,{...idle});P.fall=0;P.v=6;P.x=20;P.z=2.6;P.h=Math.PI/2;T.pad.on=true;T.pad.y=-.72;GAME.sim(1.5,{...idle,gas:1});const m=P.man;"); shot('3-manual')
    r = ev("const l=T.combo.list.slice();T.pad.on=false;T.pad.y=0;GAME.sim(1.6,{...idle});return {l,fall:P.fall,score:T.st.score,bal:T.st.sk.bal}"); check('manual scores', any(x['name'] == 'Manual' for x in r['l']), r)
    r = ev("const R=G.city.rails.filter(r=>r.kind==='rail').sort((a,b)=>Math.hypot(b.x1-b.x0,b.z1-b.z0)-Math.hypot(a.x1-a.x0,a.z1-a.z0))[0];const h=Math.atan2(R.x1-R.x0,R.z1-R.z0);P.fall=0;P.h=h;P.x=R.x0-Math.sin(h)*2.2;P.z=R.z0-Math.cos(h)*2.2;P.y=.16;P.v=6.5;P.air=false;GAME.cam.yaw=h;T.flicks.push('u');let n=0;while(!P.rail&&n++<70)GAME.sim(1/60,{...idle});const on=!!P.rail;GAME.sim(.35,{...idle});return {on,y:P.y,ry:R.y,still:!!P.rail}"); check('grinds a rail', r['on'], r); shot('4-grind')
    ev("GAME.sim(2.5,{...idle})")
    r = ev("const R=G.city.ramps.filter(r=>r.h>.8)[0];const h=Math.atan2(R.s,R.c);P.fall=0;P.h=h;P.x=R.x-R.s*5;P.z=R.z-R.c*5;P.y=.16;P.v=8;P.air=false;P.rail=null;let top=0,air=0;for(let i=0;i<100;i++){GAME.sim(1/60,{...idle,gas:1});top=Math.max(top,P.y);air+=P.air?1:0}return {top,air,h:R.h,fall:P.fall}"); check('ramps launch', r['top'] > .6 and r['air'] > 5, r)
    # on foot
    r = ev("P.fall=0;P.air=false;G.player.place(44,-4.2,Math.PI/2);G.player.hopOff();GAME.sim(.1,{...idle});const x=P.x,z=P.z;GAME.sim(2,{...idle,my:1,run:true});return {mode:P.mode,d:Math.hypot(P.x-x,P.z-z)}"); check('hop off and run', r['mode'] == 'walk' and r['d'] > 4, r); shot('5-running')
    r = ev("C.setTest(true);const f=C.fighters.find(o=>o.kind==='crew'&&o.weapon==='pistol');P.x=f.home.x+7;P.z=f.home.z;P.h=Math.atan2(f.home.x-P.x,f.home.z-P.z);GAME.cam.yaw=P.h;G.camYaw=P.h;C.inv.cur='pistol';GAME.run(.5,{...idle});GAME.run(.5,{...idle,fire:true});return {mag:C.inv.mag.pistol,heat:C.st.heat,target:!!C.st.target}"); check('shoots', r['mag'] < 15 and r['heat'] > 0, r); shot('6-firefight')
    for w in ['ar', 'shotgun', 'knife', 'fists']: r = ev(f"C.inv.cur='{w}';C.st.cool=0;P.inj=0;P.fall=0;GAME.run(.4,{{...idle,fire:true}});return {{cur:C.inv.cur,mag:C.inv.mag['{w}']}}"); check('uses ' + w, r['cur'] == w, r)
    # wasted: a short slow ending, then outside the hospital with less money and everything else kept
    r = ev("G.runnr.st.cash=1000;C.st.outcome=null;P.inj=100;const t0=G.runnr.st.t;GAME.sim(.1,{...idle});const k=C.st.outcome,title=document.getElementById('ocTitle').textContent;return {k,title,t0}"); check('goes down as WASTED', r['k'] == 'wasted' and r['title'] == 'WASTED', r); t0 = r['t0']; ev('C.overStep(1.4)'); shot('7-wasted')
    r = ev("C.overStep(3);const h=G.city.places.hospital;return {cash:G.runnr.st.cash,d:Math.hypot(P.x-h.x,P.z-h.z),inj:P.inj,out:C.st.outcome,guns:Object.keys(C.inv.owned).filter(k=>C.inv.owned[k]).length,t:G.runnr.st.t,sc:Math.hypot(G.player.SC.x-P.x,G.player.SC.z-P.z),hid:document.getElementById('outcome').classList.contains('hide')}")
    check('respawns at the hospital, 10% poorer, guns kept', r['cash'] == 900 and r['d'] < 3 and r['inj'] == 0 and r['out'] is None and r['guns'] == 5 and r['hid'] and abs(r['t'] - t0) < 600 and r['sc'] < 3, r); shot('8-hospital')
    r = ev("C.arrested();const k=document.getElementById('ocTitle').textContent;C.overStep(5);const h=G.city.places.police;return {k,cash:G.runnr.st.cash,d:Math.hypot(P.x-h.x,P.z-h.z)}"); check('BUSTED costs 20%', r['k'] == 'BUSTED' and r['cash'] == 720 and r['d'] < 3, r)
    r = ev("G.runnr.st.cash=20;P.inj=100;GAME.sim(.1,{...idle});C.overStep(5);return G.runnr.st.cash"); check('never below zero', r == 0, r)
    r = ev("G.runnr.st.cash=600;C.st.heat=95;C.st.wanted=true;for(const f of C.fighters)if(f.kind==='cop')f.gone=true;P.inj=100;GAME.sim(.1,{...idle});C.overStep(5);return {cash:G.runnr.st.cash,save:!!localStorage.getItem('scoot.save1'),heat:C.st.heat}"); check('full heat still just respawns', r['cash'] == 540 and r['save'] and r['heat'] == 0, r)
    # plug, delivery
    r = ev("const pl=G.city.places.plug;C.setTest(false);C.inv.owned={fists:true};G.runnr.st.cash=2000;P.mode='walk';P.x=pl.x+1.5;P.z=pl.z;GAME.sim(.2,{...idle});const a=G.actionHere();G.hud.openShop();return {a:a&&a.label,buy:C.buy('pistol'),cash:G.runnr.st.cash}"); check('plug sells', r['cash'] == 1650, r); shot('9-shop'); ev("document.getElementById('shop').classList.add('hide')")
    ev('GAME.setHour(11)')
    r = ev("const R=G.runnr,s=R.st;P.mode='ride';P.fall=0;s.deactivated=0;s.online=true;s.offer=null;s.order=null;s.nextOffer=0;GAME.sim(.3,{...idle});if(!s.offer)return 'no offer';const d0=s.done;R.accept();let t=R.target();G.player.place(t.x,t.z,0);GAME.sim(2,{...idle});t=R.target();G.player.place(t.x,t.z,0);GAME.sim(2,{...idle});return {done:s.done-d0}"); check('delivery', r != 'no offer' and r['done'] == 1, r)
    # phone, night, rain
    ev("G.hud.togglePhone(true);document.querySelector('[data-t=tricks]').click()"); shot('10-tricks-tab'); ev('G.hud.togglePhone(false)')
    ev("G.SKY.W.force={cover:.9,rain:.8,wet:.9};GAME.setHour(21.5);G.traffic.spawn(30,3);G.player.place(44,2.6,Math.PI/2);GAME.run(1.2,{...idle,gas:1})"); shot('11-night-rain')
    # save and load
    ev('G.save()'); s0 = ev('return Math.round(T.st.score)'); pg.reload(); pg.wait_for_function('window.GAME', timeout=180000)
    check('score survives a reload', ev('return Math.round(T.st.score)') == s0 and s0 > 0, s0)
    r = ev("GAME.start();GAME.pause();GAME.sim(60,{...idle});return {x:isFinite(P.x),cars:G.traffic.cars.length}"); check('a minute standing still', r['x'], r)
    b.close()
print('errors:', errors[:8] or 'none'); print('failed:', fails or 'none'); sys.exit(1 if errors or fails else 0)
