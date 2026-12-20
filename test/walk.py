"""Headless check of walk mode plus close-up shots of the models. usage: python3 test/walk.py [outdir]"""
import sys, os
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'test', 'out')
os.makedirs(out, exist_ok=True); errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 844, 'height': 390}, has_touch=True, is_mobile=True)
    pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.goto('file://' + os.path.join(here, 'index.html')); pg.wait_for_timeout(1200)
    pg.evaluate('GAME.start(); GAME.G.settings.q=2; GAME.G.R.setQuality(2)')
    r = pg.evaluate('''(()=>{const G=GAME.G,P=G.player.S;GAME.run(1,{gas:1});const fast=G.player.hopOff();GAME.run(1.5,{gas:0,brake:1});
      const off=G.player.hopOff();GAME.run(2,{gas:1,brake:0,steer:.3});const walked={mode:P.mode,v:P.v,d:Math.hypot(P.x-G.player.SC.x,P.z-G.player.SC.z)};
      return {fastRefused:!fast,off,walked}})()''')
    print('hop off', r)
    pg.evaluate('GAME.run(.5,{gas:0,brake:0,steer:0})'); pg.screenshot(path=f'{out}/w1-walking.png')
    r = pg.evaluate('''(()=>{const G=GAME.G,P=G.player.S,SC=G.player.SC;P.x=SC.x+1;P.z=SC.z;const on=G.player.hopOn();return {on,mode:P.mode}})()''')
    print('hop on', r)
    # close-up of a parked car and the rider
    pg.evaluate('''(()=>{const G=GAME.G,P=G.player.S,c=G.city.parked[3];G.player.hopOff();P.x=c.x+3.2;P.z=c.z+2.5;P.h=Math.atan2(c.x-P.x,c.z-P.z)+.5;GAME.cam.yaw=P.h;GAME.run(.6,{gas:0,brake:0,steer:0})})()''')
    pg.screenshot(path=f'{out}/w2-car-close.png')
    pg.evaluate('''(()=>{const G=GAME.G,cam=GAME.cam,P=G.player.S;GAME.run(.05,{});cam.eye=[P.x+Math.sin(P.h)*2.4,P.y+1.5,P.z+Math.cos(P.h)*2.4];cam.at=[P.x,P.y+1.1,P.z];GAME.frame()})()''')
    pg.screenshot(path=f'{out}/w3-person.png')
    b.close()
print('errors:', errors or 'none')
