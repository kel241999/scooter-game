"""Challenges and Outbreak events: picks by date, progress, claims, saving, each event from start to end, sky and speed put back."""
from lib import *
ALL = ['supply', 'bloodmoon', 'bounty', 'stand', 'fog']
D = 'ASH.sys.deeds'
# what the scene really looks like while it is drawn, and what is left after
LOOK = """()=>{const s=ASH.scene,h=s.children.find(o=>o.isHemisphereLight),r=()=>[...s.fog.color.toArray(),s.fog.density,...ASH.ctx.U.fogSun.value.toArray(),...ASH.sun.color.toArray(),ASH.sun.intensity,...h.color.toArray()];
 const sky=s.children.find(o=>o.renderOrder===-10),old=sky.onBeforeRender;let during;sky.onBeforeRender=()=>{during=r()};ASH.draw();sky.onBeforeRender=old;return {during,after:r(),domes:s.children.filter(o=>o.renderOrder===-9&&o.visible).length}}"""
def same(a, b): return all(abs(x - y) < 1e-9 for x, y in zip(a, b))
def fresh(g, wave=3, at=2.5):
    "an outbreak run with no event planned"
    g.evaluate("ASH.ctx.SND.mute(true);ASH.start('outbreak')"); g.evaluate(f"ASH.set({{wave:{wave}}})"); sim(g, at)
def calm(g, seconds):
    "play on without dying and without shooting"
    for _ in range(round(seconds / .5)): g.evaluate('ASH.set({hp:90})'); sim(g, .5)
def shut(g): return g.evaluate(f"({{ev:{D}.event,hidden:document.getElementById('event').hidden}})")

with game() as g:
    # ---------- the calendar ----------
    r = g.evaluate("""()=>{const p=(y,m,d,h=12)=>ASH.sys.deeds.picks(new Date(y,m-1,d,h)),j=JSON.stringify,o={};
      o.same=j(p(2026,12,26,0))===j(p(2026,12,26,23));o.next=j(p(2026,12,26).today)!==j(p(2026,12,27).today);
      o.keys=[p(2026,12,31).day,p(2027,1,1).day,p(2027,1,1).monday,p(2028,2,29).day,p(2028,3,1).day,p(2026,12,27).monday,p(2026,12,28).monday];
      let twice=0,clash=0,bad=0;const seen=new Set();for(let i=0;i<1500;i++){const a=p(2026,1,1+i),b=p(2026,1,2+i),g=[...a.today,...a.week].map(q=>q.group);if(j(a.today)===j(b.today))twice++;if(new Set(g).size!==4)clash++;for(const q of [...a.today,...a.week]){seen.add(q.id);if(!(q.goal>0))bad++}}
      return {...o,twice,clash,bad,kinds:seen.size}}""")
    check('same picks all day', r['same']); check('other picks next day', r['next'] and r['twice'] == 0, r['twice'])
    check('month, year and leap day turns, weeks from Monday', r['keys'] == ['2026-12-31', '2027-01-01', '2026-12-28', '2028-02-29', '2028-03-01', '2026-12-21', '2026-12-28'], r['keys'])
    check('never two of a kind, all 18 come up', r['clash'] == 0 and r['bad'] == 0 and r['kinds'] == 18, r)

    # ---------- progress and claims ----------
    g.evaluate(f"{D}.now=()=>new Date(2026,11,26,12);"); fresh(g, 1, 4)
    g.evaluate("ASH.damage(ASH.foes[0],9999,{k:'head'})"); sim(g, .1)
    n = g.evaluate("ASH.ctx.P.deeds.n"); check('a headshot counts', n['kills'] == 1 and n['head'] == 1 and n['iron'] == 1 and n['streak'] == 1, n)
    g.evaluate("ASH.damage(ASH.foes[0],9999,{by:'ally'})"); sim(g, .1); check('an ally’s kill does not', g.evaluate("ASH.ctx.P.deeds.n.kills") == 1)
    g.evaluate("ASH.ctx.hurt(5)"); sim(g, .1); 
    if g.evaluate('ASH.foes.length') == 0: sim(g, 3)
    g.evaluate("ASH.damage(ASH.foes[0],9999,{how:'star'})"); n = g.evaluate("ASH.ctx.P.deeds.n"); check('blade kill counts for blade and North Star, a hit ends the row', n['blade'] == 1 and n['star'] == 1 and n['streak'] == 1, n)
    pick = g.evaluate(f"{D}.picks(new Date(2026,11,26))"); q = pick['today'][0]
    g.evaluate(f"{D}.count('{q['id']}',{q['goal']})"); ready = g.evaluate(f"{D}.ready()"); ref = f"day|2026-12-26|{q['id']}"
    check('a finished daily can be claimed', any(x['ref'] == ref for x in ready), [pick, ready])
    sim(g, 2.2); check('a short notice in play', 'Challenge done' in g.evaluate("document.getElementById('notice').textContent"), g.evaluate("document.getElementById('notice').textContent")); shot(g, 'notice')
    xp = g.evaluate('ASH.s.xp'); a = g.evaluate(f"{D}.claim('{ref}')"); x1 = g.evaluate('ASH.s.xp'); b = g.evaluate(f"{D}.claim('{ref}')"); x2 = g.evaluate('ASH.s.xp')
    check('claimed exactly once', a and b is None and x1 - xp == 60 and x2 == x1, [a, b, xp, x1, x2])
    check('nonsense cannot be claimed', g.evaluate(f"['','day','day|2026-12-26|nope','life|2|kills','week|x|kills','life|__proto__|kills'].every(r=>{D}.claim(r)===null)"))
    # next day, clock back, earlier rewards
    q2 = pick['today'][1]; g.evaluate(f"{D}.count('{q2['id']}',{q2['goal']})"); g.evaluate(f"{D}.now=()=>new Date(2026,11,27,0,0,1)"); g.evaluate(f"{D}.count('kills')")
    s = g.evaluate("ASH.ctx.P.deeds"); check('midnight opens a new day', '2026-12-27' in s['days'] and sum(s['days']['2026-12-27']['n'].values()) <= 1, s['days'])
    check('yesterday’s finished one can still be claimed', any(x['ref'] == f"day|2026-12-26|{q2['id']}" for x in g.evaluate(f"{D}.ready()")))
    g.evaluate(f"{D}.now=()=>new Date(2026,11,26,9)"); g.evaluate(f"{D}.count('kills')"); check('clock back: the claim stays claimed', g.evaluate(f"{D}.claim('{ref}')") is None)
    check('a broken clock does no harm', g.evaluate(f"(()=>{{{D}.now=()=>new Date(NaN);{D}.count('kills');{D}.now=()=>{{throw 1}};{D}.count('kills');{D}.now=()=>new Date(2026,11,26,12);return true}})()"))
    # step by step through a lifetime one, and the companion waits when there is nowhere to put it
    g.evaluate(f"{D}.count('hard',3)"); c = g.evaluate(f"[{D}.claim('life|1|hard'),{D}.claim('life|0|hard'),{D}.claim('life|1|hard'),{D}.claim('life|1|hard'),ASH.ctx.P.deeds.got.hard]"); check('lifetime steps in order, once each', c[0] is None and c[1] and c[2] and c[3] is None and c[4] == 2, c)
    pet = g.evaluate("(()=>{const had=ASH.sys.pets,got=[],owed=ASH.ctx.P.deeds.pet;if(!had?.unlock){ASH.sys.pets={ids:['raven'],unlock:i=>(got.push(i),true)};ASH.start('outbreak');ASH.start('outbreak');ASH.sys.pets=had}return [owed,got,ASH.ctx.P.deeds.pet,!!had?.unlock]})()"); check('the companion is handed over once', pet[2] == 0 and (pet[3] or (pet[0] == 1 and pet[1] == ['raven'])), pet)

    # ---------- reload, old and broken saves ----------
    g.evaluate("ASH.start('outbreak');document.getElementById('pause').click()"); keep = g.evaluate("ASH.ctx.P.deeds"); g.reload(); g.wait_for_function("window.ASH && !document.getElementById('load')", timeout=240000); g.evaluate('ASH.auto=false')
    now = g.evaluate("ASH.ctx.P.deeds"); check('a reload keeps progress and claims', now['n'] == keep['n'] and now['got'] == keep['got'] and now['days'] == keep['days'], [keep['n'], now['n']])
    dot = g.evaluate("(()=>{const b=document.getElementById('open');return [b.textContent,b.dataset.deeds,b.classList.contains('dd-ready'),ASH.sys.deeds.ready().length]})()"); check('the armory button shows a count, text unchanged', dot[0] == 'Armory' and dot[2] and dot[1] == str(dot[3]), dot)
    bad = g.evaluate("""()=>{const out=[],P=ASH.ctx.P;for(const v of [undefined,null,5,'x',[],[1],{n:5,got:[],days:7,weeks:'q'},{n:{kills:-4,head:'9',blade:1e99,__proto__:{ray:5}},got:{kills:9,head:null,wave:-1,blade:1.5},days:{'2026-12-26':null,'2026-99-99':{},x:1,'2026-12-20':{n:null,got:{kills:'1'}}},weeks:{'2026-12-22':{},'2026-12-21':[]},pet:'yes'}]){try{P.deeds=v;ASH.sys.deeds.count('kills');ASH.sys.deeds.ready();const s=P.deeds;if(!Object.values(s.n).every(n=>Number.isInteger(n)&&n>=0)||!Object.values(s.got).every(n=>n>=0&&n<=3)||s.days['2026-99-99']||s.weeks['2026-12-22'])out.push(JSON.stringify(s))}catch(e){out.push(String(e))}}P.deeds=undefined;return out}""")
    check('broken saves are repaired, never thrown on', bad == [], bad)

    # ---------- the proving ground ----------
    g.evaluate(f"{D}.count('head',50)"); was = g.evaluate("JSON.stringify(ASH.ctx.P.deeds)"); g.evaluate("ASH.start('range')"); sim(g, 4)
    g.evaluate(f"for(const f of ASH.foes)ASH.damage(f,9999,{{k:'head'}});ASH.ctx.run('loot','chest');ASH.ctx.run('upgrade','colt',1);window.r1={D}.claim('life|0|head');window.r2={D}.begin('fog')"); sim(g, 1)
    check('nothing counts, starts or pays in the proving ground', g.evaluate("JSON.stringify(ASH.ctx.P.deeds)") == was and g.evaluate("r1===null&&r2===false"))
    g.evaluate("document.getElementById('pause').click();document.getElementById('last').click()"); check('and it is all there afterwards', g.evaluate("JSON.stringify(ASH.ctx.P.deeds)") == was and g.evaluate(f"{D}.ready().length") == 1)

    # ---------- each event ----------
    for id in ALL:
        fresh(g); base = g.evaluate(LOOK); speed = g.evaluate('ASH.ctx.rules.speed'); q0 = g.evaluate('ASH.ctx.queue.slice()'); foes = g.evaluate('ASH.foes.length')
        g.evaluate("window.seen=[];ASH.sys.pets||={};window.oldEvent=ASH.sys.pets.event;ASH.sys.pets.event=(i,p)=>seen.push([i,p]);0")
        if id == 'bounty': check('a second one is refused while one runs', g.evaluate(f"[{D}.begin('bounty'),{D}.begin('fog'),{D}.begin('nope')]") == [True, False, False])
        else: check(id + ' starts', g.evaluate(f"{D}.begin('{id}')"))
        e = g.evaluate(f"{D}.event"); check(id + ' can be sent', sorted(e) == ['id', 't', 'x', 'z'] and e['id'] == id and 25 <= e['t'] <= 45 and all(isinstance(e[k], (int, float)) for k in 'txz'), e)
        calm(g, 2.5); check(id + ' banner', not shut(g)['hidden'], g.evaluate("document.getElementById('event').innerText")); look = g.evaluate(LOOK)
        if id in ('bloodmoon', 'fog'):
            check(id + ' changes sky and fog', not same(look['during'], base['during']) and look['domes'] == 1); check(id + ' leaves shared values alone between frames', same(look['after'][7:10] + look['after'][11:], base['after'][7:10] + base['after'][11:]))
        else: check(id + ' leaves the sky alone', look['domes'] == 0)
        if id == 'bloodmoon':
            check('more runners', g.evaluate("ASH.ctx.queue.filter(q=>q==='runner').length+ASH.foes.filter(a=>a.role==='runner').length") > q0.count('runner'), q0); x = g.evaluate("(()=>{const a=ASH.s.xp;ASH.ctx.gain(10);return ASH.s.xp-a})()"); check('double XP', x == 20, x)
        if id == 'fog':
            check('enemies 15% slower', abs(g.evaluate('ASH.ctx.rules.speed') - speed * .85) < 1e-9); check('headshots +50%', g.evaluate("ASH.sys.deeds.filters.dealt(100,null,{k:'head'})+ASH.sys.deeds.filters.dealt(100,null,{k:'torso'})") == 250)
        if id == 'bounty': check('one marked enemy with more health', g.evaluate("ASH.foes.filter(a=>a.body.u.uGlow.value===3&&a.max>200).length") == 1 and g.evaluate('ASH.foes.length') >= foes)
        # face it for the picture
        g.evaluate(f"(()=>{{const e={D}.event,p=ASH.player.p;if(e.x||e.z)ASH.set({{yaw:Math.atan2(p.x-e.x,p.z-e.z)}});ASH.set({{pitch:-.05,hp:90}})}})()"); sim(g, .3); shot(g, 'event-' + id)
        # pause in the middle: sky and speed back, then on again
        left = g.evaluate(f"{D}.event.t"); g.evaluate("document.getElementById('pause').click()"); check(id + ' pause puts the speed back', g.evaluate('ASH.ctx.rules.speed') == speed); g.evaluate("document.getElementById('go').click()"); check(id + ' goes on after a pause', g.evaluate(f"{D}.event?.t") == left)
        sim(g, .1)
        if id == 'fog': check('slow again after the pause', g.evaluate('ASH.ctx.rules.speed') < speed)
        # finish it
        before = g.evaluate("ASH.ctx.P.deeds.n.events"); xp = g.evaluate('ASH.s.xp')
        if id == 'bounty': g.evaluate("ASH.damage(ASH.foes.find(a=>a.body.u.uGlow.value===3),9999,{})"); sim(g, .2)
        elif id in ('supply', 'stand'):
            for _ in range(60):
                if not g.evaluate(f"{D}.event"): break
                g.evaluate(f"(()=>{{const e={D}.event;ASH.player.p.set(e.x,0,e.z);ASH.set({{hp:90}})}})()"); sim(g, .4)
                if _ == 8 and g.evaluate(f"!!{D}.event"): shot(g, 'hold-' + id)
        else: calm(g, 45)
        check(id + ' ends and counts', shut(g) == {'ev': None, 'hidden': True} and g.evaluate("ASH.ctx.P.deeds.n.events") == before + 1, shut(g)); check(id + ' pays', id in ('bloodmoon', 'fog') or g.evaluate('ASH.s.xp') > xp)
        check(id + ' tells the others', g.evaluate('seen') == [[id, 'start'], [id, 'end']], g.evaluate('seen')); g.evaluate("oldEvent?ASH.sys.pets.event=oldEvent:delete ASH.sys.pets.event")
        sim(g, 2); look = g.evaluate(LOOK); check(id + ' puts the sky and speed back exactly', look['domes'] == 0 and same(look['during'], look['after']) and same(look['during'][7:10] + look['during'][11:], base['during'][7:10] + base['during'][11:]) and g.evaluate('ASH.ctx.rules.speed') == speed)
        check(id + ' leaves nothing in the world', g.evaluate("ASH.scene.children.filter(o=>o.userData.gem||o.userData.fill).length") == 0)
    # time runs out
    fresh(g); g.evaluate(f"{D}.begin('stand');ASH.player.p.set(0,0,3)"); before = g.evaluate("ASH.ctx.P.deeds.n.events"); far = g.evaluate(f"(()=>{{const e={D}.event;return Math.hypot(e.x,e.z-3)}})()")
    for _ in range(80): g.evaluate("ASH.set({hp:90});ASH.player.p.set(0,0,3)"); sim(g, .5)
    check('missed when the time is up', shut(g)['ev'] is None and (g.evaluate("ASH.ctx.P.deeds.n.events") == before or far < 3.7), far)
    # clearing the wave in the middle, no event during supplies
    fresh(g); g.evaluate(f"{D}.begin('bloodmoon')")
    for _ in range(90):
        if g.evaluate('ASH.s.intermission') > 0: break
        g.evaluate("ASH.set({hp:90});for(const f of ASH.foes)ASH.damage(f,9999,{})"); sim(g, .4)
    check('over when the wave is cleared, none during supplies', g.evaluate('ASH.s.intermission') > 0 and shut(g)['ev'] is None and not g.evaluate(f"{D}.begin('fog')"))
    # death, end of run and a new run in the middle
    for id in ALL:
        fresh(g); g.evaluate(f"{D}.begin('{id}')"); sim(g, 1.5); g.evaluate('ASH.set({hp:0})'); sim(g, .2); check(id + ' ends with the player', shut(g) == {'ev': None, 'hidden': True} and g.evaluate("ASH.scene.children.filter(o=>o.userData.gem||o.userData.fill).length") == 0, shut(g))
        fresh(g); speed = g.evaluate('ASH.ctx.rules.speed'); g.evaluate(f"{D}.begin('{id}')"); sim(g, 2); g.evaluate("ASH.start('outbreak')"); look = g.evaluate(LOOK); check(id + ' is gone in a new run', shut(g)['ev'] is None and look['domes'] == 0 and same(look['during'], look['after']) and g.evaluate('ASH.ctx.rules.speed') == speed)
    g.evaluate(f"{D}.begin('fog')"); sim(g, 2); g.evaluate("document.getElementById('pause').click();document.getElementById('last').click()"); check('ending the run ends it', shut(g)['ev'] is None and g.evaluate(LOOK)['domes'] == 0)

    # ---------- left to itself ----------
    g.evaluate("window.log=[];ASH.sys.pets.event=(i,p)=>{if(p==='start')log.push([ASH.s.wave,i,ASH.ctx.intermission,ASH.ctx.boss?.hp>0?1:0,ASH.ctx.kills])};ASH.start('outbreak')")
    for _ in range(420):
        if g.evaluate('ASH.s.wave') > 6: break
        g.evaluate("(()=>{ASH.set({hp:90});const f=ASH.foes.find(a=>a.rise<=0);if(f&&Math.random()<.6)ASH.damage(f,9999,{})})()"); sim(g, .5)
    log = g.evaluate('log'); waves = [x[0] for x in log]; ids = [x[1] for x in log]; check('comes by itself, once a wave at most, never twice the same', len(log) > 0 and min(waves) > 1 and len(set(waves)) == len(waves) and all(a != b for a, b in zip(ids, ids[1:])) and all(x[2] == 0 for x in log), log)

    # ---------- guest ----------
    fresh(g); base = g.evaluate(LOOK); net = "ASH.sys.net=window.hadNet"; g.evaluate("window.hadNet=ASH.sys.net;ASH.sys.net={role:'guest'}"); n0 = g.evaluate('ASH.foes.length+ASH.ctx.queue.length'); speed = g.evaluate('ASH.ctx.rules.speed')
    check('a guest starts none', not g.evaluate(f"{D}.begin('fog')")); g.evaluate(f"for(let i=0;i<9;i++){D}.mirror({{id:'bloodmoon',t:30-i,x:0,z:0}})"); sim(g, 2.2); look = g.evaluate(LOOK)
    check('a guest sees banner and sky, nothing else', look['domes'] == 1 and not shut(g)['hidden'] and shut(g)['ev'] is None and g.evaluate("ASH.sys.deeds.filters.xp(10)") == 10 and g.evaluate('ASH.ctx.rules.speed') == speed)
    g.evaluate(f"{D}.mirror({{id:'fog',t:20,x:0,z:0}})"); sim(g, 2.2); check('it follows the host to another', 'Dead air' in g.evaluate("document.getElementById('event').textContent") and g.evaluate('ASH.ctx.rules.speed') == speed)
    g.evaluate(f"{D}.mirror(null)"); sim(g, 2); look = g.evaluate(LOOK); check('and it ends with it', look['domes'] == 0 and shut(g)['hidden'])
    check('junk from the wire is ignored', g.evaluate(f"(()=>{{for(const m of [5,'x',{{}},{{id:'__proto__',t:5}},{{id:'constructor',t:9}},{{id:'fog'}},{{id:'fog',t:NaN}},{{id:'fog',t:-1}},{{id:['fog'],t:4}}]){D}.mirror(m);return document.getElementById('event').hidden}})()")); g.evaluate(f"{D}.mirror({{id:'stand',t:2,x:'a',z:null}})"); calm(g, 2.5); check('no word from the host: it runs out', shut(g)['hidden']); g.evaluate(net)

    # ---------- campaign ----------
    g.evaluate("ASH.start('story')"); sim(g, 1); e = g.evaluate(f"{D}.event"); check('one guard carries something', e and e['id'] == 'bounty' and g.evaluate("ASH.foes.filter(a=>a.body.u.uGlow.value===3&&a.role==='guard').length") == 1, e); shot(g, 'event-story')
    n = g.evaluate("ASH.ctx.P.deeds.n.guards"); g.evaluate("ASH.damage(ASH.foes.find(a=>a.body.u.uGlow.value===3),9999,{})"); sim(g, .2); check('and drops it', g.evaluate(f"{D}.event") is None and g.evaluate("ASH.ctx.P.deeds.n.guards") == n + 1)

FILL = f"""()=>{{const d={D};d.now=()=>new Date(2026,11,26,12);ASH.ctx.P.deeds=undefined;const p=d.picks(new Date(2026,11,26));d.count(p.today[0].id,p.today[0].goal);d.count(p.today[1].id,1);d.count(p.week[0].id,Math.ceil(p.week[0].goal/3));d.count('kills',137);d.count('wave',4);d.count('ray',9)}}"""
def panel(g, name):
    # d.count does nothing in the range, and the menu starts in "story"
    g.evaluate(FILL); g.evaluate("document.getElementById('open').click();[...document.querySelectorAll('#tabs button')].find(b=>b.textContent==='Challenges').click();ASH.auto=true"); g.wait_for_timeout(500); g.screenshot(path=f'{OUT}/{name}.png')
    top = g.evaluate("document.querySelector('#list h3').textContent"); check(name + ': claimable first', top == 'Ready to claim', top); check(name + ': progress line', 'to claim' in g.evaluate("document.getElementById('progress').textContent"), g.evaluate("document.getElementById('progress').textContent"))
    check(name + ': nothing runs over the side', g.evaluate("(()=>{const s=document.getElementById('shelf');return s.scrollWidth<=s.clientWidth&&[...document.querySelectorAll('.dd-card')].every(c=>c.scrollWidth<=c.clientWidth+1)})()"))
    n = g.evaluate(f"{D}.ready().length"); xp = g.evaluate('ASH.s.xp'); g.locator('.dd-claim').first.tap(); check(name + ': a tap claims it', g.evaluate(f"{D}.ready().length") == n - 1 and g.evaluate('ASH.s.xp') > xp, g.evaluate("document.getElementById('progress').textContent"))
    g.evaluate("document.getElementById('shelf').scrollTop=520"); g.wait_for_timeout(300); g.screenshot(path=f'{OUT}/{name}-down.png'); g.evaluate("ASH.auto=false;document.getElementById('back').click()"); g.wait_for_timeout(200); g.screenshot(path=f'{OUT}/{name}-menu.png')
with game() as g: panel(g, 'panel-wide')
with game((390, 844)) as g:
    panel(g, 'panel-tall')
    for id in ALL:
        fresh(g); g.evaluate(f"{D}.begin('{id}')"); calm(g, 2.5); g.evaluate(f"(()=>{{const e={D}.event,p=ASH.player.p;if(e.x||e.z)ASH.set({{yaw:Math.atan2(p.x-e.x,p.z-e.z)}})}})()"); sim(g, .3); shot(g, 'tall-' + id)
done()
