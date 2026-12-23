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
    for k in range(1, 5): touch('touchMove', [(2, sx, sy + 44 - k * 22)])   # every move waits for the page, so a few big ones: about as quick as a thumb
    pg.wait_for_timeout(50); r = st(); check('flick up hops', r['air'], r)
    for k in range(1, 4): touch('touchMove', [(2, sx - k * 13, sy - 44 + k * 27)])
    pg.wait_for_timeout(50); r = st(); check('flick down and left whips', r['whip'] != 0, r)
    touch('touchEnd', []); pg.wait_for_timeout(3500); r = st(); check('landed and paid', r['score'] > 0 and not r['air'], r)
    # an iPhone shows its magnifying glass on a tap and a half unless the page keeps the touch to itself. The buttons that wait for a click must not
    keeps = pg.evaluate("(l=>Object.fromEntries(l.map(i=>{const e=new Event('touchstart',{bubbles:true,cancelable:true});document.getElementById(i).dispatchEvent(e);return [i,e.defaultPrevented]})))(['look','stick','pad','gas','guard','fire','jump','act','mount','wpn','phoneBtn','radioBtn'])")
    check('double taps stay in the game', all(v == (k not in ('wpn', 'phoneBtn', 'radioBtn')) for k, v in keeps.items()), keeps)
    # on foot
    pg.evaluate("GAME.G.player.place(150,130.5,0);GAME.G.player.S.v=0"); pg.wait_for_timeout(400); pg.tap('#mount'); pg.wait_for_timeout(400); r = st(); check('hop off', r['mode'] == 'walk', r)
    jx, jy = box('#jump'); touch('touchStart', [(0, jx, jy)]); pg.wait_for_timeout(260); r = st(); touch('touchEnd', []); check('jump', r['lift'] > .1, r); pg.wait_for_timeout(900)
    # aiming: AIM is free aim, two taps on it are auto aim, FIRE by itself shoots from the hip. Then FIRE is one shot a tap, a drag goes up to the head, DUCK, RELOAD, a tap on somebody, RUN
    pg.evaluate("(()=>{const G=GAME.G,C=G.combat,P=G.player.S;C.setTest(true);C.inv.cur='pistol';const m=C.fighters.find(f=>f.kind==='crew');window.KEEPF=C.fighters.splice(0);const a=Object.assign({},m,{state:'hostile',weapon:'knife',hp:1e6,maxHp:1e6,_a:null}),b=Object.assign({},m,{state:'hostile',weapon:'knife',hp:1e6,maxHp:1e6,_a:null});C.fighters.push(a,b);window.PIN=setInterval(()=>{a.x=P.x;a.z=P.z+13;b.x=P.x-4;b.z=P.z+13;a.cool=b.cool=99;a.state=b.state='hostile';P.inj=0;C.st.wanted=false;C.st.heat=0;const c=GAME.cam,M=G.M4;c.w=innerWidth;c.h=innerHeight;c.VP=M.mul(M.persp(c.fov,c.w/c.h,.1,700),M.look(c.eye,c.at,[0,1,0]))},8);P.h=0;GAME.cam.yaw=0;window.FA=a;window.FB=b})()")
    am = lambda: pg.evaluate("(()=>{const A=GAME.G.aim.A,C=GAME.G.combat;return {on:A.on,auto:A.auto,hip:A.hip>0,yaw:+A.yaw.toFixed(2),pitch:+A.pitch.toFixed(2),cam:+GAME.cam.yaw.toFixed(3),lock:A.lock===FA?'a':A.lock===FB?'b':A.lock?'?':'',part:A.part,mag:C.inv.mag.pistol,duck:A.duck,low:+A.low.toFixed(2),txt:document.querySelector('#guard em').textContent}})()")
    pg.wait_for_timeout(300); ax, ay = box('#guard'); fx, fy = box('#fire'); lx, ly = 600, 130
    def tap(x, y, ms=60): touch('touchStart', [(0, x, y)]); pg.wait_for_timeout(ms); touch('touchEnd', [])
    c0 = am()['cam']; tap(fx, fy); pg.wait_for_timeout(350); r = am(); check('FIRE by itself shoots from the hip', not r['on'] and not r['lock'] and r['hip'] and r['mag'] == 14 and abs(r['cam'] - c0) < .01, r); pg.wait_for_timeout(1300); r = am(); check('and the gun goes down again', not r['on'] and not r['hip'] and r['mag'] == 14, r); pg.evaluate("GAME.G.combat.inv.mag.pistol=15")
    tap(ax, ay); pg.wait_for_timeout(900); r = am(); check('AIM is free aim: no lock, no shot', r['on'] and not r['auto'] and not r['lock'] and r['mag'] == 15 and r['txt'] == 'AIM', r); y0 = r
    touch('touchStart', [(0, lx, ly)])
    for k in range(1, 9): touch('touchMove', [(0, lx - k * 9, ly - k * 4)]); pg.wait_for_timeout(12)
    touch('touchEnd', []); pg.wait_for_timeout(500); r = am(); check('a drag points the gun, and it stays there', r['yaw'] > y0['yaw'] + .1 and r['pitch'] > y0['pitch'] + .03 and not r['lock'], [y0, r]); y0 = r
    touch('touchStart', [(0, ax, ay)])
    for k in range(1, 9): touch('touchMove', [(0, ax + k * 9, ay)]); pg.wait_for_timeout(12)
    touch('touchEnd', []); pg.wait_for_timeout(600); r = am(); check('a drag that starts on AIM turns, the gun stays up', r['on'] and r['yaw'] < y0['yaw'] - .1, [y0, r])
    tap(ax, ay); pg.wait_for_timeout(700); r = am(); check('AIM again puts the gun down', not r['on'], r)
    tap(ax, ay); pg.wait_for_timeout(90); tap(ax, ay); pg.wait_for_timeout(1200); r = am(); check('two taps on AIM: auto aim', r['on'] and r['auto'] and r['lock'] and r['lock'] in 'ab' and r['mag'] == 15 and r['part'] == 'body' and r['txt'] == 'AUTO', r); first = r['lock']
    touch('touchStart', [(0, fx, fy)]); pg.wait_for_timeout(60); touch('touchEnd', []); pg.wait_for_timeout(700); r = am(); check('one tap on FIRE, one shot', r['mag'] == 14, r)
    touch('touchStart', [(0, fx, fy)]); pg.wait_for_timeout(1000); touch('touchEnd', []); pg.wait_for_timeout(400); r = am(); check('holding FIRE keeps shooting', 8 <= r['mag'] <= 11, r); m = r['mag']; pg.wait_for_timeout(500); check('and stops when let go', am()['mag'] == m)
    touch('touchStart', [(0, lx, ly)])
    for k in range(1, 9): touch('touchMove', [(0, lx, ly - k * 8)]); pg.wait_for_timeout(16)
    touch('touchEnd', []); pg.wait_for_timeout(500); r = am(); check('drag up aims at the head', r['part'] == 'head', r)
    side = 1 if first == 'a' else -1; touch('touchStart', [(0, lx, ly)])
    for k in range(1, 9): touch('touchMove', [(0, lx + side * k * 9, ly)]); pg.wait_for_timeout(12)
    touch('touchEnd', []); pg.wait_for_timeout(400); r = am(); check('pull sideways takes the next one', r['lock'] and r['lock'] != first, r)
    touch('touchStart', [(0, jx, jy)]); pg.wait_for_timeout(60); touch('touchEnd', []); pg.wait_for_timeout(600); r = am(); check('DUCK', r['duck'] and r['low'] > .9, r); touch('touchStart', [(0, jx, jy)]); touch('touchEnd', []); pg.wait_for_timeout(300)
    pg.tap('#reload'); pg.wait_for_timeout(1700); check('RELOAD', am()['mag'] == 15, am())
    t = pg.evaluate("(()=>{const G=GAME.G,q=G.aim.A.lock===FA?FB:FA,B=G.aim.body(q);return G.R.project(GAME.cam,B.neck)})()"); was = am()['lock']; touch('touchStart', [(0, t[0], t[1])]); pg.wait_for_timeout(50); touch('touchEnd', []); pg.wait_for_timeout(400); r = am(); check('tap somebody to lock on to them', r['lock'] and r['lock'] != was, [was, r, t])
    touch('touchStart', [(0, gx, gy)]); pg.wait_for_timeout(250); r = am(); touch('touchEnd', []); check('RUN puts the gun down', not r['on'], r)
    # from the scooter: AIM locks on while GAS is held, FIRE shoots, the stick still steers, AIM again puts the gun down
    pg.evaluate("(()=>{const G=GAME.G,C=G.combat,P=G.player.S;clearInterval(PIN);C.inv.mag.pistol=15;C.st.reload=0;G.aim.lower();G.player.place(150,130.5,0);P.mode='ride';P.v=5;FB.x=FB.z=-900;window.PIN=setInterval(()=>{const P=G.player.S;FA.x=P.x+Math.sin(P.h)*13-Math.cos(P.h)*3;FA.z=P.z+Math.cos(P.h)*13+Math.sin(P.h)*3;FA.state='hostile';FA.hp=1e6;P.hp=100;C.st.heat=0;C.st.wanted=false},30);C.setTest(true);C.inv.cur='pistol'})()"); pg.wait_for_timeout(500)
    vis = pg.evaluate("['#guard','#fire','#gas','#boost'].map(s=>{const e=document.querySelector(s),r=e.getBoundingClientRect();return [s,getComputedStyle(e).display!=='none',r.x,r.y,r.width]})"); check('AIM and FIRE show on the scooter', all(v[1] for v in vis), vis)
    ax, ay = box('#guard'); fx, fy = box('#fire'); gx, gy = box('#gas'); kx, ky = box('#knob')
    touch('touchStart', [(0, gx, gy)]); pg.wait_for_timeout(300); touch('touchStart', [(0, gx, gy), (1, ax, ay)]); pg.wait_for_timeout(70); touch('touchEnd', [(1, ax, ay)]); pg.wait_for_timeout(700); r = am(); check('AIM while riding: free aim', r['on'] and not r['lock'] and r['mag'] == 15, [r, st()])
    for i in (0, 1): touch('touchStart', [(0, gx, gy), (1, ax, ay)]); pg.wait_for_timeout(60); touch('touchEnd', [(1, ax, ay)]); pg.wait_for_timeout(80)
    pg.wait_for_timeout(600); r = am(); check('two taps while riding lock on, no shot', r['on'] and r['lock'] == 'a' and r['mag'] == 15, [r, st()])
    touch('touchStart', [(0, gx, gy), (1, fx, fy)]); pg.wait_for_timeout(60); touch('touchEnd', [(1, fx, fy)]); pg.wait_for_timeout(500); r = am(); check('FIRE while riding, one shot a tap', r['mag'] == 14 and st()['v'] > 3, [r, st()])
    h0 = st()['h']; touch('touchStart', [(0, gx, gy), (1, kx, ky)]); touch('touchMove', [(0, gx, gy), (1, kx - 30, ky)]); pg.wait_for_timeout(500); r = st(); touch('touchEnd', [(1, kx - 30, ky)]); check('still steers with the gun up', r['h'] != h0 and am()['on'], [h0, r])
    touch('touchStart', [(0, gx, gy), (1, ax, ay)]); pg.wait_for_timeout(70); touch('touchEnd', [(1, ax, ay)]); pg.wait_for_timeout(600); r = am(); check('AIM again puts it away', not r['on'] and r['mag'] == 14, r)
    touch('touchStart', [(0, gx, gy), (1, fx, fy)]); pg.wait_for_timeout(60); touch('touchEnd', [(1, fx, fy)]); pg.wait_for_timeout(350); r = am(); touch('touchEnd', []); check('FIRE by itself while riding: from the hip', not r['on'] and r['hip'] and r['mag'] == 13 and st()['v'] > 3, [r, st()])
    pg.evaluate("clearInterval(PIN);GAME.G.combat.fighters.length=0;GAME.G.combat.fighters.push(...KEEPF);GAME.G.combat.setTest(false);GAME.G.combat.inv.cur='fists';GAME.G.combat.st.heat=0;GAME.G.player.S.v=0"); pg.wait_for_timeout(300); pg.tap('#mount'); pg.wait_for_timeout(400)
    pg.tap('#phoneBtn'); pg.wait_for_timeout(500); check('phone opens', pg.evaluate("!document.getElementById('phone').classList.contains('hide')")); pg.tap('[data-app=tricks]'); pg.wait_for_timeout(200); t = pg.evaluate("document.getElementById('phBody').innerText.slice(0,120)"); check('Tricks app', 'Rookie' in t or 'Local' in t, repr(t))
    pg.tap('#phBack'); pg.tap('[data-app=maps]'); pg.wait_for_timeout(300); check('map', pg.evaluate("!!document.getElementById('atlas')")); pg.tap('#phClose')
    pg.evaluate("const G=GAME.G,s=G.city.places.shops.find(s=>s.type==='garage');G.player.S.mode='walk';G.player.S.x=s.x;G.player.S.z=s.z"); pg.wait_for_timeout(500); pg.tap('#act'); pg.wait_for_timeout(900); check('through a shop door', pg.evaluate("!!GAME.G.places.room")); kx, ky = box('#knob')
    # the same stick and buttons in there: walk to the counter, look around, jump, use it, walk out
    at = lambda: pg.evaluate("(()=>{const P=GAME.G.player.S;return [+(P.x+3000).toFixed(2),+P.z.toFixed(2),+P.y.toFixed(2)]})()"); label = lambda: pg.evaluate("document.getElementById('act').classList.contains('hide')?'':document.getElementById('act').textContent")
    def counter():
        touch('touchStart', [(1, kx, ky)]); touch('touchMove', [(1, kx, ky - 45)])
        for _ in range(60):
            pg.wait_for_timeout(250)
            if at()[1] > .85: break
        touch('touchEnd', []); pg.wait_for_timeout(500)
    def door(): pg.evaluate("(()=>{const G=GAME.G,P=G.player.S;P.x=-3000;P.z=-3.7;P.v=0;P.h=0;GAME.snap()})()"); pg.wait_for_timeout(500); t = label(); pg.tap('#act'); pg.wait_for_timeout(900); return t
    vis = pg.evaluate("['#stick','#gas','#jump','#fire','#guard','#wpn','#phoneBtn'].filter(s=>getComputedStyle(document.querySelector(s)).display==='none')"); check('every button is there in a building', vis == [], vis)
    counter(); check('walk to the counter', at()[1] > .85 and label() == 'PARTS', [at(), label()]); y0 = pg.evaluate("GAME.cam.yaw"); touch('touchStart', [(2, 500, 150)]); touch('touchMove', [(2, 400, 150)]); pg.wait_for_timeout(300); touch('touchEnd', []); check('drag looks around', abs(pg.evaluate("GAME.cam.yaw") - y0) > .3, y0)
    pg.evaluate("window.TOP=0;window.TI=setInterval(()=>{TOP=Math.max(TOP,GAME.G.player.S.lift||0)},20)"); pg.tap('#jump'); pg.wait_for_timeout(1000); up = pg.evaluate("clearInterval(TI);TOP"); check('jump works', up > .1, up); pg.wait_for_timeout(900); pg.tap('#act'); pg.wait_for_timeout(400); check('counter talks', pg.evaluate("document.getElementById('local').open"))
    pg.evaluate("document.getElementById('local').close()"); pg.wait_for_timeout(200); t = door(); check('back outside', t == 'EXIT' and not pg.evaluate("!!GAME.G.places.room"), t)
    # Volt Cycles: walk to the counter, flip through, turn it with a finger, take one out, come back, buy it
    pg.evaluate("(()=>{const G=GAME.G,P=G.player.S,d=G.city.places.dealer;G.runnr.st.cash=600;G.combat.st.heat=0;G.combat.st.wanted=false;P.mode='walk';P.x=d.x;P.z=d.z;P.v=0})()"); pg.wait_for_timeout(500); pg.tap('#act'); pg.wait_for_timeout(900); counter(); pg.tap('#act'); pg.wait_for_timeout(500)
    L = lambda: pg.evaluate("(()=>{const L=GAME.G.life;return {k:L.kind,show:L.show&&L.LIST[L.show.i],yaw:L.show&&+L.show.yaw.toFixed(2),trial:!!L.trial,cash:GAME.G.runnr.st.cash,mode:GAME.G.player.S.mode,room:!!GAME.G.places.room}})()"); r = L(); check('showroom opens', r['show'] == 'dash', r); pg.tap('#deal .r'); r = L(); check('next one', r['show'] == 'street', r)
    touch('touchStart', [(0, 560, 200)]); y = L()['yaw']; touch('touchMove', [(0, 620, 200)]); pg.wait_for_timeout(60); touch('touchMove', [(0, 680, 200)]); pg.wait_for_timeout(120); r = L(); touch('touchEnd', []); pg.wait_for_timeout(400); check('drag turns it', abs(r['yaw'] - y) > .3, [y, r])
    pg.tap('#dlTry'); pg.wait_for_timeout(700); r = L(); check('test ride', r['trial'] and r['k'] == 'street' and r['mode'] == 'ride' and not r['room'], r); touch('touchStart', [(0, gx, gy)]); pg.wait_for_timeout(1200); touch('touchEnd', []); check('and it goes', st()['v'] > 2, st())
    pg.evaluate("GAME.G.life.trial.t=.2"); pg.wait_for_timeout(1500); r = L(); check('back in the shop after it', not r['trial'] and r['k'] == 'one' and r['room'] and r['show'] == 'street', r); pg.tap('#dlBuy'); pg.wait_for_timeout(300); r = L(); check('buy it', r['k'] == 'street' and r['cash'] == 40, r); pg.tap('#deal .x'); pg.wait_for_timeout(200); door(); r = L(); check('and leave', not r['room'] and not r['show'], r)
    pg.tap('#phoneBtn'); pg.wait_for_timeout(300); pg.tap('[data-app=gear]'); pg.wait_for_timeout(200); t = pg.evaluate("document.getElementById('phBody').innerText.slice(0,200)"); check('My stuff app', 'Street 2' in t and 'Volt One' in t, repr(t)); pg.tap('#phClose')
    # the radio: the note changes the station while riding, the app shows it
    m = lambda: pg.evaluate("({on:GAME.G.music.on,off:document.getElementById('radioBtn').classList.contains('off'),t:document.getElementById('tune').innerText})"); pg.evaluate("GAME.G.settings.vol=.7;GAME.G.music.mark()"); a = m(); pg.tap('#radioBtn'); pg.wait_for_timeout(200); r = m(); check('the note changes the station', r['on'] == a['on'] + 1 and len(r['t']) > 5 and not r['off'], [a, r]); [pg.tap('#radioBtn') for _ in range(3)]; pg.wait_for_timeout(200); r = m(); check('and turns it off', r['on'] == 0 and r['off'], r)
    pg.tap('#phoneBtn'); pg.wait_for_timeout(300); pg.tap('[data-app=music]'); pg.wait_for_timeout(200); pg.tap('[data-m="3"]'); pg.wait_for_timeout(1500); r = pg.evaluate("[GAME.G.music.on,GAME.G.audio.ctx&&GAME.G.audio.ctx.state,GAME.G.music.cur&&GAME.G.music.cur.s.n,document.getElementById('phBody').innerText.slice(0,60)]"); check('Music app plays a station', r[0] == 3 and (r[1] != 'running' or r[2]), r); pg.tap('#phClose'); pg.evaluate("GAME.G.settings.vol=0")
    # inside a house: hold the button to take something, let go, tap to leave
    pg.evaluate("(()=>{const G=GAME.G,L=G.lick,C=G.combat;C.st.heat=0;C.st.wanted=false;GAME.setHour(1.5);const h=G.city.houses.find(h=>h.sched&&!h.dog&&!h.night);L.start({id:h.id,way:'window',eyes:false});const w=h.ways.window;Object.assign(G.player.S,{mode:'walk',x:w.x,z:w.z,h:w.h,v:0})})()"); pg.wait_for_timeout(400); pg.tap('#act'); pg.wait_for_timeout(1500); check('through the window', pg.evaluate("GAME.G.lick.inside"))
    pg.evaluate("(()=>{const L=GAME.G.lick,j=L.job,P=GAME.G.player.S;j.loot=[{...L.LOOT.jewels,id:'jewels',v:300,gone:0},{...L.LOOT.watch,id:'watch',v:90,gone:0}];P.x=-3000+2.72;P.z=1.9;P.v=0})()"); pg.wait_for_timeout(300); ax, ay = box('#act'); touch('touchStart', [(5, ax, ay)]); pg.wait_for_timeout(1900); held = pg.evaluate("GAME.G.input.act"); touch('touchEnd', []); pg.wait_for_timeout(200); r = pg.evaluate("({bag:GAME.G.lick.st.bag.length,act:GAME.G.input.act})"); check('hold to take, let go to stop', held and r['bag'] >= 1 and not r['act'], r)
    kx, ky = box('#knob'); touch('touchStart', [(1, kx, ky)]); touch('touchMove', [(1, kx - 20, ky)]); z0 = at(); pg.wait_for_timeout(1500); r = at() + [pg.evaluate("GAME.G.lick.job.noise"), pg.evaluate("GAME.G.player.S.v")]; touch('touchEnd', []); check('sneaking is slow and quiet', ((r[0] - z0[0]) ** 2 + (r[1] - z0[1]) ** 2) ** .5 > .15 and r[4] < 1.3 and r[3] < 70, [z0, r]); pg.tap('#jump'); pg.wait_for_timeout(250); check('STAND and SNEAK switch', pg.evaluate("GAME.G.lick.job.sneak") is False and pg.evaluate("document.querySelector('#jump em').textContent") == 'SNEAK')
    pg.evaluate("(()=>{const j=GAME.G.lick.job,P=GAME.G.player.S;P.x=-3000+j.ox;P.z=j.oz;P.v=0})()"); pg.wait_for_timeout(300); pg.tap('#act'); pg.wait_for_timeout(500); check('out again', not pg.evaluate("GAME.G.lick.inside") and pg.evaluate("GAME.G.player.S.mode") == 'walk')
    pg.tap('#mount') if pg.evaluate("!document.getElementById('mount').classList.contains('hide')") else None
    print('frames a second here:', pg.evaluate("new Promise(r=>{let n=0,t=performance.now();const f=()=>{n++;if(performance.now()-t>2000)r(n/2);else requestAnimationFrame(f)};f()})"))
    b.close()
print('errors:', errs or 'none'); print('failed:', fails or 'none'); sys.exit(1 if errs or fails else 0)
