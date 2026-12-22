"""Plays with real touches on a phone-size screen, with the game's own loop running (tiny picture, so it keeps up without a
graphics card): gas, steer, load and hop, whip, boost, hop off, jump, phone, map, Tricks app, a shop door.
usage: python3 test/touch.py"""
import os, sys
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); fails = []
def check(name, ok, info=''):
    print(('ok   ' if ok else 'FAIL ') + name, info, flush=True)
    if not ok: fails.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    c = b.new_context(viewport={'width': 844, 'height': 390}, device_scale_factor=1, has_touch=True, is_mobile=True); pg = c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:500])); pg.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' else None)
    pg.add_init_script("window.TEXSIZE=64;window.FORCEDPR=.12;localStorage.setItem('scoot.settings',JSON.stringify({gfx:0,vol:0,weather:'clear'}))")
    pg.goto('file://' + os.path.join(here, 'index.html')); pg.wait_for_function('window.GAME', timeout=180000); pg.wait_for_timeout(1200)
    pg.tap('#practice'); pg.wait_for_timeout(1500); pg.evaluate("GAME.G.R.frame=()=>{}")   # controls only: skip the drawing so the loop runs at full speed
    cdp = c.new_cdp_session(pg)
    box = lambda s: pg.evaluate("(s)=>{const r=document.querySelector(s).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}", s)
    def touch(kind, pts): cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, x, y in pts]})
    st = lambda: pg.evaluate("(()=>{const P=GAME.G.player.S,T=GAME.G.tricks;return {x:+P.x.toFixed(1),z:+P.z.toFixed(1),v:+P.v.toFixed(2),h:+P.h.toFixed(2),air:P.air,mode:P.mode,lift:+(P.lift||0).toFixed(2),fall:+P.fall.toFixed(1),load:+T.loaded.toFixed(2),whip:+T.a.whipT.toFixed(1),boost:P.boosting,juice:+P.juice.toFixed(2),steer:+GAME.G.input.steer.toFixed(2),combo:T.combo.list.map(x=>x.name),score:Math.round(T.st.score)}})()")
    pg.evaluate("GAME.G.player.place(150,130.5,0);GAME.G.traffic.cars.length=0")
    gx, gy = box('#gas'); sx, sy = box('#pad'); kx, ky = box('#knob'); bx, by = box('#boost')
    touch('touchStart', [(0, gx, gy)]); pg.wait_for_timeout(2500); r = st(); check('gas', r['v'] > 4, r)
    touch('touchStart', [(0, gx, gy), (1, kx, ky)]); touch('touchMove', [(0, gx, gy), (1, kx + 30, ky)]); pg.wait_for_timeout(500); r2 = st(); check('steer right', r2['steer'] > .3 and r2['h'] < r['h'], r2)
    touch('touchEnd', [(0, gx, gy)]); touch('touchStart', [(0, gx, gy), (3, bx, by)]); pg.wait_for_timeout(500); r = st(); check('boost', r['boost'], r); touch('touchEnd', [(0, gx, gy)]); touch('touchEnd', []); pg.wait_for_timeout(200)
    pg.evaluate("GAME.G.player.place(150,130.5,0);GAME.G.player.S.v=6")
    # pull down, then flick up, then flick down-left in the air
    touch('touchStart', [(2, sx, sy)])
    for k in range(1, 5): touch('touchMove', [(2, sx, sy + k * 11)]); pg.wait_for_timeout(16)
    pg.wait_for_timeout(420); r = st(); check('pull down loads', r['load'] > .4, r)
    for k in range(1, 9): touch('touchMove', [(2, sx, sy + 44 - k * 11)]); pg.wait_for_timeout(8)
    pg.wait_for_timeout(60); r = st(); check('flick up hops', r['air'], r)
    for k in range(1, 6): touch('touchMove', [(2, sx - k * 8, sy - 44 + k * 16)]); pg.wait_for_timeout(8)
    pg.wait_for_timeout(60); r = st(); check('flick down and left whips', r['whip'] != 0, r)
    touch('touchEnd', []); pg.wait_for_timeout(3500); r = st(); check('landed and paid', r['score'] > 0 and not r['air'], r)
    # on foot
    pg.evaluate("GAME.G.player.place(150,130.5,0);GAME.G.player.S.v=0"); pg.wait_for_timeout(400); pg.tap('#mount'); pg.wait_for_timeout(400); r = st(); check('hop off', r['mode'] == 'walk', r)
    jx, jy = box('#jump'); touch('touchStart', [(0, jx, jy)]); pg.wait_for_timeout(260); r = st(); touch('touchEnd', []); check('jump', r['lift'] > .1, r); pg.wait_for_timeout(900)
    pg.tap('#phoneBtn'); pg.wait_for_timeout(500); check('phone opens', pg.evaluate("!document.getElementById('phone').classList.contains('hide')")); pg.tap('[data-app=tricks]'); pg.wait_for_timeout(200); t = pg.evaluate("document.getElementById('phBody').innerText.slice(0,120)"); check('Tricks app', 'Rookie' in t or 'Local' in t, repr(t))
    pg.tap('#phBack'); pg.tap('[data-app=maps]'); pg.wait_for_timeout(300); check('map', pg.evaluate("!!document.getElementById('atlas')")); pg.tap('#phClose')
    pg.evaluate("const G=GAME.G,s=G.city.places.shops.find(s=>s.type==='garage');G.player.S.mode='walk';G.player.S.x=s.x;G.player.S.z=s.z"); pg.wait_for_timeout(500); pg.tap('#act'); pg.wait_for_timeout(900); check('through a shop door', pg.evaluate("!!GAME.G.places.room")); kx, ky = box('#knob')
    touch('touchStart', [(1, kx, ky)]); touch('touchMove', [(1, kx, ky - 45)]); pg.wait_for_timeout(1400); touch('touchEnd', []); check('walk to the counter', pg.evaluate("GAME.G.places.room.z") > .3, pg.evaluate("[GAME.G.places.room.x,GAME.G.places.room.z]")); pg.tap('#service'); pg.wait_for_timeout(300); check('counter talks', pg.evaluate("document.getElementById('local').open"))
    pg.evaluate("document.getElementById('local').close()"); pg.tap('#leave'); pg.wait_for_timeout(600); check('back outside', not pg.evaluate("!!GAME.G.places.room"))
    pg.tap('#mount') if pg.evaluate("!document.getElementById('mount').classList.contains('hide')") else None
    print('frames a second here:', pg.evaluate("new Promise(r=>{let n=0,t=performance.now();const f=()=>{n++;if(performance.now()-t>2000)r(n/2);else requestAnimationFrame(f)};f()})"))
    b.close()
print('errors:', errs or 'none'); print('failed:', fails or 'none'); sys.exit(1 if errs or fails else 0)
