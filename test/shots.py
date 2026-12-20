"""Headless check: loads index.html on a phone-size screen, rides around, and saves screenshots.
usage: python3 test/shots.py [outdir]"""
import sys, os, json
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'test', 'out')
os.makedirs(out, exist_ok=True)
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 844, 'height': 390}, device_scale_factor=1, has_touch=True, is_mobile=True)
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto('file://' + os.path.join(here, 'index.html'))
    pg.wait_for_timeout(1500)
    pg.screenshot(path=f'{out}/0-title.png')
    pg.evaluate('GAME.start()')
    pg.evaluate('GAME.G.settings.q=2; GAME.G.R.setQuality(2)')
    def ride(sec, gas=0, brake=0, steer=0):
        return pg.evaluate(f'(()=>{{const s=GAME.run({sec},{{gas:{gas},brake:{brake},steer:{steer}}});return {{x:s.x,z:s.z,v:s.v,batt:s.batt,fall:s.fall,inj:s.inj,surf:s.surf}}}})()')
    pg.wait_for_timeout(300)
    pg.screenshot(path=f'{out}/1-start.png')
    print('start', ride(0.1))
    print('gas 4s', ride(4, gas=1))
    pg.screenshot(path=f'{out}/2-riding.png')
    print('turn', ride(1.2, gas=1, steer=1))
    print('straight', ride(3, gas=1))
    pg.screenshot(path=f'{out}/3-street.png')
    state = pg.evaluate('({cars:GAME.G.traffic.cars.map(c=>[+c.x.toFixed(1),+c.z.toFixed(1),+c.v.toFixed(1)]).slice(0,5), peds:GAME.G.peds.list.filter(p=>p.active).length})')
    print('traffic', json.dumps(state))
    print('sim 30s traffic', pg.evaluate('(()=>{GAME.run(30,{gas:0,brake:1,steer:0});return GAME.G.traffic.cars.map(c=>+c.v.toFixed(1))})()'))
    pg.evaluate('GAME.setHour(19)'); pg.evaluate('GAME.frame()')
    pg.screenshot(path=f'{out}/4-dusk.png')
    pg.evaluate('GAME.setHour(22.5)'); pg.evaluate('GAME.frame()')
    pg.screenshot(path=f'{out}/5-night.png')
    # delivery flow
    pg.evaluate('GAME.setHour(11)')
    r = pg.evaluate('''(()=>{const R=GAME.G.runnr,s=R.st;s.online=true;s.nextOffer=0;GAME.run(.2,{gas:0,brake:0,steer:0});
       if(!s.offer)return 'no offer';R.accept();const t=R.target();const P=GAME.G.player.S;P.x=t.x;P.z=t.z;P.v=0;GAME.run(2,{gas:0,brake:0});
       const t2=R.target();P.x=t2.x;P.z=t2.z;P.v=0;GAME.run(2,{});return {cash:s.cash,done:s.done,notes:Object.keys(s.notes).length,stage:s.order&&s.order.stage}})()''')
    print('delivery', r)
    pg.evaluate('GAME.frame()'); pg.wait_for_timeout(200)
    pg.screenshot(path=f'{out}/6-delivered.png')
    # pothole crash
    r = pg.evaluate('''(()=>{const ph=GAME.G.city.potholes[0],P=GAME.G.player.S;P.x=ph.x;P.z=ph.z-6;P.h=0;P.v=8;P.fall=0;P.inHole=false;GAME.run(.9,{gas:1});return {fall:P.fall,inj:P.inj,crashes:P.crashes}})()''')
    print('pothole', r)
    pg.screenshot(path=f'{out}/7-crash.png')
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.evaluate('GAME.run(3,{gas:0,brake:0})')
    pg.screenshot(path=f'{out}/8-portrait.png')
    b.close()
print('errors:', errors if errors else 'none')
sys.exit(1 if errors else 0)
