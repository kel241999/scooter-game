"""Headless check: loads index.html on a phone-size screen, rides, walks, runs a delivery, tests weapons,
the crews, the police, arrests and the hospital, and saves screenshots.  usage: python3 test/shots.py [outdir]"""
import sys, os, json
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'test', 'out')
os.makedirs(out, exist_ok=True)
errors = []
def J(x): return json.dumps(x)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 844, 'height': 390}, device_scale_factor=1, has_touch=True, is_mobile=True)
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto('file://' + os.path.join(here, 'index.html'))
    pg.wait_for_timeout(2000)
    pg.screenshot(path=f'{out}/0-title.png')
    pg.evaluate('GAME.start(); GAME.pause(); GAME.G.settings.q=2; GAME.G.R.setQuality(2)')
    ev = lambda js: pg.evaluate(js)
    def run(sec, **inp):
        base = dict(gas=0, brake=0, steer=0, mx=0, my=0, run=False, fire=False, mount=False, act=False); base.update(inp)
        return ev(f'(()=>{{const s=GAME.run({sec},{J(base)});return {{x:+s.x.toFixed(1),z:+s.z.toFixed(1),v:+s.v.toFixed(2),mode:s.mode,inj:+s.inj.toFixed(1),batt:+s.batt.toFixed(3)}}}})()')
    print('start', run(.1))
    print('gas 4s', run(4, gas=1))
    pg.screenshot(path=f'{out}/1-riding.png')
    print('turn', run(1.0, gas=1, steer=1)); print('straight', run(3, gas=1))
    pg.screenshot(path=f'{out}/2-street.png')
    # walking: hop off, the stick walks you, RUN sprints
    run(2, brake=1)
    print('hop off', run(.1, mount=True)); run(.1)
    print('walk 2s (stick up)', run(2, my=1))
    print('run 2s', run(2, my=1, run=True))
    print('walk sideways', run(1.5, mx=1))
    pg.screenshot(path=f'{out}/3-walking.png')
    # weapons in test mode, at a crew hangout
    r = ev('''(()=>{const G=GAME.G,C=G.combat,P=G.player.S;C.setTest(true);
      const f=C.fighters.find(o=>o.kind==='crew'&&o.weapon==='pistol');const hg=f.home;
      P.x=hg.x+9;P.z=hg.z;P.h=Math.atan2(hg.x-P.x,hg.z-P.z);GAME.cam.yaw=P.h;G.camYaw=P.h;C.inv.cur='pistol';
      GAME.run(.5,{mx:0,my:0,fire:false});
      return {target:!!C.st.target, tkind:C.st.target&&C.st.target.kind, owned:Object.keys(C.inv.owned).filter(k=>C.inv.owned[k]), crewNear:C.fighters.filter(o=>Math.hypot(o.x-P.x,o.z-P.z)<15).length}})()''')
    print('aim at crew', r)
    pg.screenshot(path=f'{out}/4-aiming.png')
    r = ev('''(()=>{const G=GAME.G,C=G.combat,P=G.player.S;GAME.run(.6,{fire:true});
      const near=C.fighters.filter(o=>Math.hypot(o.x-P.x,o.z-P.z)<20);
      return {mag:C.inv.mag.pistol, heat:+C.st.heat.toFixed(1), wanted:C.st.wanted, hostile:near.filter(o=>o.state==='hostile').length, out:near.filter(o=>o.out).length, inj:+P.inj.toFixed(1)}})()''')
    print('fire pistol', r)
    pg.screenshot(path=f'{out}/5-firefight.png')
    print('fight 4s', ev('''(()=>{const G=GAME.G,C=G.combat,P=G.player.S;GAME.run(4,{fire:true});const near=C.fighters.filter(o=>Math.hypot(o.x-P.x,o.z-P.z)<30);
      return {inj:+P.inj.toFixed(1), out:near.filter(o=>o.out).length, hostile:near.filter(o=>o.state==='hostile'&&!o.out).length, heat:+C.st.heat.toFixed(1), wanted:C.st.wanted, drops:G.combat.fighters.length}})()'''))
    for w in ['ar', 'shotgun', 'knife']:
        print(w, ev(f'''(()=>{{const C=GAME.G.combat;C.inv.cur='{w}';C.st.cool=0;GAME.run(.5,{{fire:true}});return {{cur:C.inv.cur,mag:C.inv.mag['{w}'],reload:+C.st.reload.toFixed(2)}}}})()'''))
    pg.screenshot(path=f'{out}/6-weapons.png')
    # police: units heading this way
    print('police 8s', ev('''(()=>{const G=GAME.G,C=G.combat,P=G.player.S;C.inv.cur='fists';GAME.run(8,{});const u=G.traffic.cars.filter(c=>c.unit);
      return {wanted:C.st.wanted,heat:+C.st.heat.toFixed(1),units:u.length,modes:u.map(c=>c.mode),dist:u.map(c=>Math.round(Math.hypot(c.x-P.x,c.z-P.z))),cops:C.fighters.filter(f=>f.kind==='cop').length,outcome:C.st.outcome,inj:+P.inj.toFixed(1)}})()'''))
    print('police 15s', ev('''(()=>{const G=GAME.G,C=G.combat,P=G.player.S;GAME.run(15,{});const u=G.traffic.cars.filter(c=>c.unit);
      return {wanted:C.st.wanted,heat:+C.st.heat.toFixed(1),units:u.length,modes:u.map(c=>c.mode),dist:u.map(c=>Math.round(Math.hypot(c.x-P.x,c.z-P.z))),cops:C.fighters.filter(f=>f.kind==='cop').map(f=>[f.state,Math.round(Math.hypot(f.x-P.x,f.z-P.z))]),outcome:C.st.outcome,inj:+P.inj.toFixed(1)}})()'''))
    pg.screenshot(path=f'{out}/7-police.png')
    print('outcome shown', ev('''!document.getElementById('outcome').classList.contains('hide') ? document.getElementById('ocTitle').textContent : 'none' '''))
    # force an arrest to test the flow
    r = ev('''(()=>{const G=GAME.G,C=G.combat,P=G.player.S;C.st.outcome=null;document.getElementById('outcome').classList.add('hide');C.st.murder=false;C.arrested(false);const t=document.getElementById('ocTitle').textContent;document.getElementById('ocBtn').click();
      return {title:t, at:[Math.round(P.x),Math.round(P.z)], police:[Math.round(G.city.places.police.x),Math.round(G.city.places.police.z)], owned:Object.keys(C.inv.owned).filter(k=>C.inv.owned[k]), heat:C.st.heat}})()''')
    print('arrest', r)
    r = ev('''(()=>{const G=GAME.G,C=G.combat,P=G.player.S;P.inj=100;GAME.run(.1,{});const t=document.getElementById('ocTitle').textContent;document.getElementById('ocBtn').click();
      return {title:t, at:[Math.round(P.x),Math.round(P.z)], hosp:[Math.round(G.city.places.hospital.x),Math.round(G.city.places.hospital.z)], inj:P.inj}})()''')
    print('hospital', r)
    run(1)
    pg.screenshot(path=f'{out}/8-hospital.png')
    # plug shop
    r = ev('''(()=>{const G=GAME.G,P=G.player.S,pl=G.city.places.plug;G.runnr.st.cash=2000;P.x=pl.x+1.5;P.z=pl.z;GAME.run(.2,{});const a=G.actionHere();G.hud.openShop();
      return {action:a&&a.label, buy:G.combat.buy('pistol'), buy2:G.combat.buy('ar'), buy3:G.combat.buy('shotgun'), owned:Object.keys(G.combat.inv.owned).filter(k=>G.combat.inv.owned[k]), cash:G.runnr.st.cash}})()''')
    print('plug', r)
    pg.screenshot(path=f'{out}/9-shop.png')
    ev("document.getElementById('shop').classList.add('hide')")
    # traffic lights and a delivery
    ev('GAME.setHour(11)')
    r = ev('''(()=>{const R=GAME.G.runnr,s=R.st,P=GAME.G.player.S;GAME.G.player.hopOn();P.mode='ride';s.deactivated=0;s.online=true;s.nextOffer=0;GAME.run(.2,{});
       if(!s.offer)return 'no offer';R.accept();const t=R.target();P.x=t.x;P.z=t.z;P.v=0;GAME.run(2,{});
       const t2=R.target();P.x=t2.x;P.z=t2.z;P.v=0;GAME.run(2,{});return {cash:+s.cash.toFixed(2),done:s.done}})()''')
    print('delivery', r)
    print('traffic', ev('''(()=>{const T=GAME.G.traffic.cars;return {n:T.length, police:T.filter(c=>c.police).length, moving:T.filter(c=>c.v>1).length}})()'''))
    # looks at different times of day near the boulevard
    ev('''(()=>{const G=GAME.G,P=G.player.S;P.x=G.city.xs[4]+14;P.z=G.city.zs[3]+16;P.h=Math.PI;P.mode='ride';GAME.cam.yaw=Math.PI;GAME.run(1,{})})()''')
    for h, name in [(9.5, 'a-morning'), (13, 'b-noon'), (18.3, 'c-sunset'), (22, 'd-night')]:
        ev(f'GAME.setHour({h}); GAME.run(.3,{{}})'); pg.wait_for_timeout(100)
        pg.screenshot(path=f'{out}/{name}.png')
    t = ev('''(()=>{const t0=performance.now();for(let i=0;i<10;i++)GAME.frame();return (performance.now()-t0)/10})()''')
    print('ms per frame (software renderer)', round(t, 1))
    b.close()
print('errors:', errors if errors else 'none')
sys.exit(1 if errors else 0)
