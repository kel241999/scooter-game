"""Co-op: host and join, shared enemies, damage both ways, down and revive, leaving, late join, bad data, the claude.ai room API (faked).
Pages are stepped by hand on a made-up clock, with short real waits so that messages arrive."""
from lib import *
CLOCK = "self.ASH_LOCAL={};"
# a stand-in for window.claude.use("room"), built on the game's own local room but reached only through the published API
FAKE = """window.claude={use:async(n)=>{while(!self.ASH)await new Promise(r=>setTimeout(r,50));return n==='room'?ASH.sys.net.test.localRoom({lag:20,drop:.1}):null}};"""
def clock(g): g.evaluate("(()=>{const b=performance.now();self.CK=0;ASH.sys.net.now=()=>b+self.CK})()")
def go(ps, seconds, wait=12):
    "three steps of 1/30 on every page, then time for the messages"
    for _ in range(round(seconds * 10)):
        for g in ps: g.evaluate("()=>{for(let i=0;i<3;i++){self.CK+=1000/30;if(ASH.s.running||ASH.ctx.paused)ASH.step(1/30)}}")
        ps[0].wait_for_timeout(wait)
def lobby(ps, names=('Ann', 'Bo', 'Cy', 'Di')):
    for g, n in zip(ps, names): g.click('#coop'); g.fill('#pname', n)
    ps[0].click('#phost'); ps[0].wait_for_function("ASH.sys.net.code&&ASH.sys.net.role==='host'", polling=100, timeout=60000); code = ps[0].evaluate("ASH.sys.net.code")
    for g in ps[1:]: join(g, code)
    return code
def join(g, code): g.fill('#pcode', code); g.click('#pjoin'); g.wait_for_function("ASH.sys.net.role==='guest'&&ASH.sys.net.seat>0", polling=100, timeout=60000)
def begin(ps):
    ps[0].wait_for_function(f"document.querySelectorAll('#plist li').length==={len(ps)}", polling=100, timeout=20000); ps[0].click('#pstart')
    for g in ps[1:]: g.wait_for_function("ASH.s.running", polling=100, timeout=20000)
    for g in ps: clock(g)
    go(ps, .8)
S = lambda g, e='ASH.s': g.evaluate(e)
SAFE = "ASH.set({hp:100})"
QUIET = "for(const f of ASH.foes){f.stun=9}"   # nobody attacks while something else is tested
PUT = "([i,x,z])=>{const f=ASH.foes[i];f.p.set(x,0,z);f.rise=0;f.stun=9}"
def core(ps, name):
    h, g = ps[0], ps[1]
    check(name + 'both see each other', S(h, 'ASH.ctx.mates.length') == len(ps) - 1 and S(g, 'ASH.ctx.mates.length') == len(ps) - 1, [S(p, 'ASH.ctx.mates.length') for p in ps])
    g.evaluate("ASH.set({joy:[1,0]})"); go(ps, .8); g.evaluate("ASH.set({joy:[0,0]})"); go(ps, .5)
    a, b = S(g, 'ASH.s.pos'), S(h, "(()=>{const m=ASH.ctx.mates.find(m=>m.seat===1);return [m.p.x,0,m.p.z]})()"); check(name + 'movement arrives', abs(a[0] - b[0]) < .3 and abs(a[2] - b[2]) < .3 and a[0] > 2, [a, b])
    for _ in range(30):
        if S(h)['foes'] > 1: break
        go(ps, .3)
    h.evaluate(QUIET); go(ps, .5); ids = "ASH.foes.filter(a=>a.hp>0).map(a=>a.nid??a.id).sort()"; check(name + 'same enemies', S(h, ids) == S(g, ids) and len(S(g, ids)) > 0, [S(h, ids), S(g, ids)])
with game(pages=2, init=CLOCK) as ps:
    h, g = ps
    g.click('#coop'); g.fill('#pcode', 'ab'); g.click('#pjoin'); g.wait_for_function("document.getElementById('pnote').textContent.includes('four letters')"); check('bad code refused', True); g.click('#pclose')
    code = lobby(ps); shot(h, 'lobby-wide'); begin(ps); core(ps, '')
    # a guest's kill counts once, everybody gets XP, the credit is his
    for p in ps: p.evaluate("self.K=[];{const o=ASH.sys.net.kill;ASH.sys.net.kill=(a,i)=>{K.push(i.by)}}")
    k, x = S(h, 'ASH.s.kills'), [S(p, 'ASH.s.xp') for p in ps]; g.evaluate("ASH.damage(ASH.foes[0],9999,{})"); check('guest only predicts', S(g, 'ASH.foes[0].hp') == 1); go(ps, .8)
    check('guest kill counts once', S(h, 'ASH.s.kills') == k + 1 and S(g, 'ASH.s.kills') == k + 1 and S(h, 'K') == [False] and S(g, 'K') == [True], [S(h, 'K'), S(g, 'K')]); check('XP for both', all(S(p, 'ASH.s.xp') > q for p, q in zip(ps, x)))
    h.evaluate(QUIET + "ASH.damage(ASH.foes[0],9999,{})"); go(ps, .8); check('host kill counts once', S(h, 'ASH.s.kills') == k + 2 == S(g, 'ASH.s.kills') and S(g, 'K') == [True, False], S(g, 'K'))
    # enemies go for the nearer player and hurt him on his own screen
    for _ in range(30):
        if S(h, "ASH.foes.filter(a=>a.rise<=0).length"): break
        go(ps, .3)
    h.evaluate("ASH.ctx.player.p.set(0,0,12);ASH.foes.forEach((f,i)=>{f.stun=i?9:0;f.rise=0});const m=ASH.ctx.mates[0].p;ASH.foes[0].p.set(m.x+1.6,0,m.z)"); g.evaluate("ASH.set({hp:100})"); go(ps, 2.2)
    check('enemy chases and hurts the guest', S(h, 'ASH.foes[0].tgt.mate===true') and S(g, 'ASH.s.hp') < 100, S(g, 'ASH.s.hp'))
    h.evaluate(QUIET); g.evaluate("ASH.ctx.player.hp=100"); go(ps, .6); hp = S(g, 'ASH.s.hp'); h.evaluate("ASH.ctx.warn(ASH.ctx.mates[0].p,3,1.2,true)"); go(ps, 1.9); check('hazard hurts the guest', S(g, 'ASH.s.hp') < hp and S(h, 'ASH.s.hp') > 0, [hp, S(g, 'ASH.s.hp')])
    # paused is not stopped
    h.evaluate("document.getElementById('pause').click()"); t = S(h, 'ASH.s.time'); go(ps, .5); check('pause does not stop the others', S(h, 'ASH.s.time') > t + .3); h.evaluate("document.getElementById('go').click()")
    # down and up
    h.evaluate(QUIET + "ASH.ctx.player.p.set(0,0,12)"); g.evaluate("ASH.ctx.player.p.set(0,0,6);ASH.set({hp:0})"); h.evaluate(QUIET); go(ps, 1); check('guest is down, run goes on', S(g)['down'] and S(h, 'ASH.ctx.mates[0].down') and not S(h)['over'] and not S(g)['over'])
    h.evaluate("ASH.set({yaw:0,pitch:-.1})"); go(ps, .3); shot(h, 'friend-down'); shot(g, 'down')
    h.evaluate(QUIET + "ASH.ctx.player.p.set(1,0,6)"); go(ps, 1.5); g.evaluate("ASH.draw()"); shot(h, 'reviving'); check('not up too early', S(g)['down']); h.evaluate(QUIET); go(ps, 2); mx = S(g, 'ASH.ctx.player.max'); check('revived at 40%', not S(g)['down'] and abs(S(g)['hp'] - mx * .4) < 2 and not S(h, 'ASH.ctx.mates[0].down'), S(g)['hp'])
    h.evaluate(QUIET + "ASH.ctx.player.p.set(1.2,0,8);ASH.set({yaw:.35,pitch:-.05})"); g.evaluate("ASH.ctx.player.p.set(0,0,4);ASH.set({yaw:.5,fire:true})"); go(ps, .6); shot(h, 'play-wide'); g.evaluate("ASH.set({fire:false})")
    for p in ps: p.set_viewport_size({'width': 390, 'height': 844})
    h.evaluate(QUIET + "ASH.resize()"); g.evaluate("ASH.resize()"); go(ps, .3); shot(h, 'play-tall'); 
    # wave end brings a fallen player back
    g.evaluate("ASH.set({hp:0})")
    for _ in range(90):
        if S(g, 'ASH.s.intermission') > 0: break
        h.evaluate("ASH.set({hp:90});ASH.ctx.player.p.set(8,0,15);for(const f of ASH.foes)ASH.damage(f,9999,{})"); go(ps, .3)
    check('next wave: supplies, and the fallen return', S(g, 'ASH.s.intermission') > 0 and not S(g)['down'], S(g, 'ASH.s.intermission')); g.evaluate("document.getElementById('tonic').click()"); check('each picks his own supply', S(g, 'ASH.s.supply') == 'tonic' and S(h, 'ASH.s.supply') == 'powder')
    go(ps, 7); check('wave 2 on both, with a boss', S(h, 'ASH.s.wave') == 2 == S(g, 'ASH.s.wave') and S(g, 'ASH.s.boss') == S(h, 'ASH.s.boss') is not None, [S(h, 'ASH.s.boss'), S(g, 'ASH.s.boss')])
    # nonsense from a peer
    g.evaluate("""()=>{const r=ASH.sys.net.test.r,bad=[null,1e999,-1,'x',{},[],[[[]]],[[1e9,['h',[0,1e99,9,9,9,99,9]],['k',{}],['u',9,'a'],['f',99,[1]],['s'],null]],'a'.repeat(500)];let i=0;
      for(const k of ['s','e','n','pet','v','c','sl','w','f','rid','dv','q'])r.presence({[k]:bad[i++%bad.length]});for(const b of bad)for(const k of ['s','e','n'])r.presence({c:Math.random()*1e6,[k]:b??0})}""")
    h.wait_for_timeout(60); go([h], .4); check('nonsense is survived', S(h)['running'])
    g.evaluate("ASH.sys.net.test.r.presence({rid:ASH.sys.net.test.r.peers()[0].presence.rid})"); go(ps, .6)
    # host leaves
    x = S(g, 'ASH.s.xp'); h.evaluate("ASH.sys.net.quit()"); h.wait_for_timeout(100); go([g], 2.5); check('host leaving ends it, XP kept', not S(g)['running'] and S(g, 'ASH.s.xp') >= x and 'host left' in g.inner_text('#story'), g.inner_text('#story'))
    g.evaluate("document.getElementById('coop').click()"); shot(g, 'door-tall'); g.click('#pclose')
    g.evaluate("ASH.start('outbreak')"); sim(g, 2); check('solo after co-op', S(g, 'ASH.sys.net.role') is None and S(g)['foes'] > 0); g.evaluate("ASH.set({hp:0})"); sim(g, .2); check('solo death ends the run', S(g)['over'] and not S(g)['down'])
# four players through the claude.ai room API, one late, with delay and lost messages
with game(pages=4, init=FAKE) as ps:
    code = lobby(ps[:3]); begin(ps[:3]); core(ps[:3], 'room, three: '); four = ps[3]; four.click('#coop')
    def ready(p):
        for _ in range(100):
            if S(p, "ASH.s.running"): return
            ps[0].evaluate(QUIET); go(ps[:3], .1, 60)
    four.fill('#pname', 'Di'); four.fill('#pcode', code); four.click('#pjoin'); ready(four); clock(four); ps[0].evaluate(QUIET); go(ps, 1, 40); check('late join', [S(p, 'ASH.ctx.mates.length') for p in ps] == [3] * 4, [S(p, 'ASH.ctx.mates.length') for p in ps])
    ps[0].evaluate("while(ASH.foes.length<14)ASH.spawn('runner');" + QUIET); go(ps, .5, 40); n = S(ps[0], 'ASH.sys.net.bytes'); check('14 enemies, 4 players fit', 500 < n < 4096 and S(four)['foes'] == 14, [n, S(four)['foes']])
    k = S(ps[0], 'ASH.s.kills'); 
    for i, p in enumerate(ps[1:]): p.evaluate("i=>{const a=ASH.foes.filter(f=>f.hp>0).sort((a,b)=>a.nid-b.nid)[i];ASH.damage(a,9999,{})}", i)
    ps[0].evaluate(QUIET); go(ps, 1.5, 60); check('kills through lost messages, once each', [S(p, 'ASH.s.kills') for p in ps] == [k + 3] * 4, [k] + [S(p, 'ASH.s.kills') for p in ps])
    ps[2].evaluate("ASH.sys.net.quit()"); ps[0].wait_for_timeout(100); ps[0].evaluate(QUIET); rest = [ps[0], ps[1], four]; go(rest, .5, 40); check('guest leaving just disappears', [S(p, 'ASH.ctx.mates.length') for p in rest] == [2] * 3 and all(S(p)['running'] for p in rest))
    for p in rest: p.evaluate("ASH.set({hp:0})")
    go(rest, 4, 40); check('all down ends the run', not any(S(p)['running'] for p in rest) and S(rest[0], 'ASH.sys.net.phase') == 'lobby')
    ps[2].evaluate("ASH.sys.net.test.joinGame('" + code + "')"); ps[2].wait_for_function("ASH.sys.net.seat>0", polling=100, timeout=20000); ps[0].evaluate("ASH.sys.net.quit()")
with game(pages=2, init=CLOCK) as ps:
    ps[0].click('#coop'); ps[0].click('#phost'); ps[0].wait_for_function("ASH.sys.net.role==='host'"); code = S(ps[0], 'ASH.sys.net.code')
    ps[0].evaluate("()=>{const r=ASH.sys.net.test.r,o=r.presence;r.presence=(p)=>o({...p,v:99})}"); ps[0].wait_for_timeout(400); ps[1].click('#coop'); ps[1].fill('#pcode', code); ps[1].click('#pjoin'); ps[1].wait_for_function("document.getElementById('pnote').textContent.includes('versions')", polling=100, timeout=15000); check('wrong version is explained', True)
done()
