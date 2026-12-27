"""Gear, scrap and the workbench: rolls, the numbers a fight really uses, caps, prices, salvage, a full bag, old and broken saves."""
from lib import *
AMMO = "document.getElementById('ammo').textContent"
def look_at(g, name):
    "the kit screen draws itself, so let its clock run for a moment"
    g.evaluate('ASH.auto=true'); g.wait_for_timeout(1500); g.screenshot(path=f'{OUT}/{name}.png'); g.evaluate('ASH.auto=false')
def tap(g, key): g.evaluate("k=>[...document.querySelectorAll('#list [data-ig]')].find(b=>b.dataset.ig===k).click()", key)
WEAR = """window.wear=(slot,stats,unique)=>{const I=ASH.sys.items,it={id:'t'+Math.random(),slot,rarity:4,name:'Test',stats,unique};if(!I.add(it))throw Error('not kept');I.equip(it.id);return it.id};
window.bare=()=>{const I=ASH.sys.items;for(const s in I.slots)I.unequip(s);const p=ASH.ctx.P.items;p.bag.length=0};
window.hit=(o={})=>{const a=ASH.foes[0];a.hp=a.max=1e6;ASH.damage(a,100,{flat:1,...o});return 1e6-a.hp};0"""
SAVED = "JSON.parse(localStorage.getItem('ash.republic.2')).items"

# an old save has no items at all
with game(save={'xp': 700, 'gun': 1}) as g:
    g.evaluate(WEAR); I = 'ASH.sys.items'
    check('old save starts empty', g.evaluate(f'({I}.balance.scrap===0)&&({I}.balance.ember===0)&&{I}.bag.length===0'))
    r = g.evaluate("""()=>{const I=ASH.sys.items,out={n:0,bad:[],by:[0,0,0,0,0],lucky:[0,0,0,0,0]},ids=new Set(),x=[0,0,1,2,3];
      for(let i=0;i<4000;i++){const it=I.roll({luck:i<2000?0:2});if(ids.has(it.id))out.bad.push('id');ids.add(it.id);(i<2000?out.by:out.lucky)[it.rarity]++;
        if(!I.slots[it.slot]||!it.name||it.stats.length!==1+x[it.rarity]||new Set(it.stats.map(s=>s[0])).size!==it.stats.length||it.stats.some(s=>!(s[1]>=1&&Number.isInteger(s[1])))||it.unique&&it.rarity!==4)out.bad.push(it)}
      out.kept=I.bag.length;out.slot=[...Array(50)].every(()=>I.roll({slot:'boots'}).slot==='boots');out.odd=!!I.roll({luck:NaN,slot:'constructor'}).id&&!!I.roll(null).id;out.all=I.uniques.every(u=>I.roll({unique:u}).unique===u);return out}""")
    check('rolls are sound and ids differ', not r['bad'], r['bad'][:2]); check('rolling keeps nothing', r['kept'] == 0); check('slot is honoured, odd input is safe', r['slot'] and r['odd'] and r['all'])
    check('luck helps', r['lucky'][4] > r['by'][4] and r['lucky'][0] < r['by'][0], [r['by'], r['lucky']])
    check('give counts, ignores nonsense', g.evaluate(f"({I}.give({{scrap:30,ember:1}}),{I}.give({{scrap:-99,ember:'x'}}),{I}.give(),{I}.balance)") == {'scrap': 30, 'ember': 1})
    check('give is saved', g.evaluate(SAVED)['scrap'] == 30)

    # the numbers a fight uses
    g.evaluate("ASH.start('outbreak')"); sim(g, 4); g.evaluate("for(const f of ASH.foes)f.stun=999")
    hp = g.evaluate('ASH.player.max'); base = g.evaluate('hit()'); g.evaluate("wear('belt',[['hp',30]])")
    check('health from gear', g.evaluate('ASH.player.max') == hp + 30, [hp, g.evaluate('ASH.player.max')])
    g.evaluate("wear('gloves',[['gun',10]])"); check('gun damage', round(g.evaluate('hit()') / base, 2) == 1.1, [base, g.evaluate('hit()')]); check('blades do not use gun damage', g.evaluate("hit({how:'blade'})") == base); check('pets get nothing', g.evaluate("hit({how:'pet'})") == base); check('allies get nothing', g.evaluate("hit({by:'ally'})") == base)
    g.evaluate("bare();wear('gloves',[['blade',20]])"); check('blade damage', g.evaluate("hit({how:'star'})") == base * 1.2 and g.evaluate('hit()') == base)
    g.evaluate("bare();wear('hat',[['head',20]])"); check('headshots', g.evaluate("hit({k:'head'})") == base * 1.2 and g.evaluate('hit()') == base)
    g.evaluate("bare();wear('belt',[['clip',20]])"); check('clip', g.evaluate('ASH.ctx.capOf()') == 7); g.evaluate('ASH.ctx.refill()'); check('clip fills', g.evaluate('ASH.s.ammo') == 7)
    check('a coach gun keeps two barrels', g.evaluate("ASH.ctx.capOf(ASH.ctx.guns[4])") == 2 and g.evaluate("ASH.ctx.capOf(ASH.ctx.guns[0])") == 1)
    g.evaluate('bare()'); check('taking the belt off shrinks the load', g.evaluate('ASH.s.ammo') == 6)
    RL = "(()=>{ASH.ctx.refill();ASH.set({fire:true});for(let i=0;i<3;i++)ASH.step(.03);ASH.set({fire:false});for(const f of ASH.foes)f.stun=999;ASH.set({hp:9e9});ASH.ctx.player.clicks=0;for(let i=0;i<30;i++)ASH.step(.03);ASH.action('reload');return ASH.player.reloadMax})()"
    a = g.evaluate(RL); g.evaluate("wear('gloves',[['reload',16]])"); sim(g, 5); b = g.evaluate(RL); check('reload', abs(b / a - .84) < .001, [a, b]); g.evaluate('bare()')
    t = g.evaluate("""()=>{const I=ASH.sys.items,F=I.filters,s={hat:['guard',9],gloves:['guard',9],boots:['guard',9],belt:['guard',9],charm:['guard',9]};for(const k in s)wear(k,[['guard',11],['speed',9],['gun',14],['steal',6]]);return{t:I.total(),taken:F.taken(100),speed:F.speed(1),gun:I.filters.dealt(100,null,{})}}""")
    check('caps hold', t['taken'] >= 60 and t['t']['guard'] == 35 and t['speed'] <= 1.2 and t['gun'] <= 130.01, [t['taken'], t['speed'], t['gun']])
    check('health per kill', g.evaluate("(()=>{ASH.set({hp:50});ASH.damage(ASH.foes[0],1e7,{how:'pet'});return ASH.s.hp})()") == 62)
    g.evaluate('bare()')

    # the named pieces
    g.evaluate("ASH.start('outbreak');wear('hat',[['guard',1]],'sunrise')"); sim(g, 1.2)
    D = "(()=>{for(let i=0;i<20;i++)ASH.step(.05);ASH.ctx.hurt(9999,null);return[ASH.s.hp,ASH.player.max]})()"
    h = g.evaluate(D); check('Second Sunrise saves him once', h[0] == h[1] * .25, h); g.evaluate("for(let i=0;i<40;i++)ASH.step(.05)"); g.evaluate("ASH.ctx.hurt(9999,null)"); check('and only once a wave', g.evaluate('ASH.s.hp') <= 0)
    g.evaluate("bare();ASH.start('outbreak');wear('charm',[['steal',1]],'lantern')"); sim(g, 9)
    b = g.evaluate("(()=>{while(ASH.foes.length<6)ASH.spawn('dead');const f=ASH.foes,v=f[5];v.hp=v.max=1e6;for(let i=0;i<4;i++)ASH.damage(f[i],9e9,{});v.p.copy(f[3].p);v.p.x+=1;ASH.step(.03);return 1e6-v.hp})()"); check('Lantern Heart bursts on the fourth kill', b >= 60, b)
    g.evaluate("bare();wear('gloves',[['reload',1]],'quickash')"); check('Quick Ash', g.evaluate("(()=>{const f=ASH.sys.items.filters.reload,a=f(1);ASH.sys.items.kill({},{by:true,k:'head'});return f(1)/a})()") == .6)
    g.evaluate("bare();wear('boots',[['regen',5]],'longroad')"); check('The Long Road', g.evaluate("(()=>{const f=ASH.sys.items.filters.speed,a=f(1);ASH.sys.items.hurt(1);return f(1)/a})()") == 1.2)
    g.evaluate("bare();wear('belt',[['hp',1]],'bottomless')"); check('Bottomless Belt', g.evaluate("(()=>{ASH.set({charge:0});ASH.ctx.refill();ASH.set({charge:1});for(let i=0;i<12;i++)ASH.sys.items.kill({},{by:true});return ASH.s.ammo})()") == 6)
    g.evaluate("bare();wear('charm',[['steal',1]],'lastletter');while(ASH.foes.length<1)ASH.spawn('dead')"); check('The Last Letter', g.evaluate("(()=>{ASH.set({hp:9});const a=hit();ASH.set({hp:ASH.player.max});return a/hit()})()") == 1.25); g.evaluate('bare()')

    # the workbench
    g.evaluate("ASH.ctx.P.items.scrap=599;ASH.ctx.P.items.ember=6;window.ups=[];const r=ASH.sys.pets.upgrade;ASH.sys.pets.upgrade=(...a)=>ups.push(a)")
    dmg, rl, cap = g.evaluate('hit()'), g.evaluate(f"{I}.filters.reload(10,ASH.ctx.guns[1])"), g.evaluate("ASH.ctx.capOf(ASH.ctx.guns[1])")
    ok = g.evaluate(f"[1,2,3,4,5].map(()=>{I}.improve('colt'))"); check('one scrap short stops at level 4', ok == [True] * 4 + [False] and g.evaluate(f"{I}.level('colt')") == 4, ok)
    g.evaluate(f"{I}.give({{scrap:1}})"); check('600 scrap and 6 embers finish a gun', g.evaluate(f"{I}.improve('colt')") and g.evaluate(f"{I}.balance") == {'scrap': 0, 'ember': 0} and not g.evaluate(f"{I}.improve('colt')"))
    check('others hear of it', [u for u in g.evaluate('ups') if u[0]] == [['colt', n] for n in range(1, 6)], g.evaluate('ups'))
    check('upgrades reach the fight', abs(g.evaluate('hit()') / dmg - 1.3) < .011 and abs(g.evaluate(f"{I}.filters.reload(10,ASH.ctx.guns[1])") / rl - .75) < .001 and g.evaluate("ASH.ctx.capOf(ASH.ctx.guns[1])") == cap + 2)
    check('other guns stay as they were', g.evaluate(f"{I}.level('henry')") == 0 and g.evaluate("hit({how:'judgment'})") == dmg)
    g.evaluate(f"{I}.give({{scrap:900,ember:9}});ASH.ctx.P.xp=0"); check('only weapons he owns', not g.evaluate(f"{I}.improve('henry')") and not g.evaluate(f"{I}.improve('nonsense')") and g.evaluate(f"{I}.improve('saber')")); g.evaluate('ASH.ctx.P.xp=700')

    # salvage and the bag
    g.evaluate("bare();ASH.ctx.P.items.scrap=0;ASH.ctx.P.items.ember=0")
    worn = g.evaluate("wear('hat',[['head',5]])"); check('worn gear cannot be salvaged', g.evaluate(f"{I}.salvage('{worn}')") is None and g.evaluate(f"!!{I}.worn.hat"))
    n = g.evaluate(f"(()=>{{const I={I};let n=0;for(let i=0;i<30;i++)n+=I.add(I.roll({{rarity:i%3}}));return[n,I.bag.length,I.balance.scrap]}})()"); check('a full bag turns finds into scrap', n[0] == 24 and n[1] == 24 and n[2] == 46, n)
    s = g.evaluate(f"(()=>{{const I={I},b=I.balance.scrap,r=I.salvageLow();return[r,I.balance.scrap-b,I.bag.length]}})()"); check('salvage all low', s == [{'count': 16, 'scrap': 72}, 72, 8], s)
    d = g.evaluate(f"(()=>{{const I={I},a=I.roll({{rarity:1}}),b=a.id;I.add(a);I.add(a);I.add({{...a}});return I.bag.filter(q=>q.id===b).length}})()"); check('no two items share an id', d == 1)
    check('junk is refused', not any(g.evaluate(f"[null,5,{{}},{{slot:'hat',rarity:9,stats:[]}},{{slot:'toString',rarity:1,stats:[['hp',1]]}}].map(q=>{I}.add(q))")))

    # the proving ground writes nothing
    before = g.evaluate(SAVED); g.evaluate("ASH.start('range')"); g.evaluate(f"{I}.give({{scrap:500,ember:50}});{I}.improve('henry');{I}.add({I}.roll());ASH.sys.items.salvageLow()"); check('proving ground does not save', g.evaluate(SAVED) == before)
    g.evaluate("document.getElementById('pause').click();document.getElementById('last').click()"); check('and gives everything back', g.evaluate('ASH.ctx.P.items') == before and g.evaluate(SAVED) == before)

# broken saves of several kinds
for k, bad in enumerate([5, 'x', [1, 2], None, {'scrap': 'many', 'ember': -4, 'next': None, 'on': {'hat': {'slot': 'boots', 'rarity': 2, 'stats': [['hp', 5]]}, 'boots': 7, 'cape': {}}, 'bag': [None, 3, {'slot': 'hat', 'rarity': 7}, {'id': 'a', 'slot': 'hat', 'rarity': 0, 'name': 9, 'stats': [['hp', 99999], ['nope', 5], ['__proto__', 5]], 'unique': 'sunrise'}, {'id': 'a', 'slot': 'belt', 'rarity': 1, 'name': 'Belt', 'stats': [['clip', 5]]}], 'bench': {'colt': 99, 'henry': 'x', 'gone': 3}}]):
    with game(save={'items': bad}) as g:
        S = g.evaluate('ASH.ctx.P.items'); check(f'broken save {k} loads', S['scrap'] == 0 and S['ember'] == 0 and S['on'] == {}, S)
        if isinstance(bad, dict): check('good parts survive, clamped', len(S['bag']) == 2 and S['bag'][0]['stats'] == [['hp', 10]] and S['bag'][0]['id'] != S['bag'][1]['id'] and 'unique' not in S['bag'][0] and S['bench'] == {'colt': 5}, S)
        g.evaluate("ASH.start('outbreak')"); sim(g, 1)

# the two panels, on a phone held both ways
for tag, size in (('wide', (844, 390)), ('tall', (390, 844))):
    with game(size, save={'xp': 300, 'gun': 1}) as g:
        I = 'ASH.sys.items'; g.evaluate("document.getElementById('open').click()")
        tabs = g.evaluate("[...document.querySelectorAll('#tabs button')].map(b=>b.textContent)"); check('both tabs', 'Gear' in tabs and 'Workbench' in tabs, tabs)
        g.evaluate("ASH.ctx.openPanel('gear')"); look_at(g, f'gear-empty-{tag}')
        g.evaluate(f"""()=>{{const I={I};I.give({{scrap:64,ember:1}});for(const [slot,rarity] of [['hat',2],['gloves',1],['boots',3]]){{const q=I.roll({{slot,rarity}});I.add(q);I.equip(q.id)}}
          for(const u of ['sunrise','lantern'])I.add(I.roll({{unique:u}}));for(let i=0;i<9;i++)I.add(I.roll({{rarity:[0,1,2,3][i%4],slot:Object.keys(I.slots)[i%5]}}));ASH.ctx.openPanel('gear')}}"""); look_at(g, f'gear-{tag}')
        key = g.evaluate(f"'bag-'+{I}.bag.find(q=>q.unique==='sunrise').id"); tap(g, key); g.evaluate("document.querySelector('.ig-bag .ig-card').scrollIntoView({block:'center'})"); look_at(g, f'gear-compare-{tag}')
        check('nothing wider than the shelf', g.evaluate("(()=>{const s=document.getElementById('shelf');return s.scrollWidth<=s.clientWidth})()"))
        n = g.evaluate(f'{I}.bag.length'); tap(g, 'salvage'); check('one tap only asks', g.evaluate(f'{I}.bag.length') == n); tap(g, 'on'); check('equip from the card', g.evaluate(f"{I}.worn.hat.unique") == 'sunrise')
        tap(g, 'low'); check('salvage all asks first', g.evaluate(f'{I}.bag.length') == n); g.evaluate("document.getElementById('shelf').scrollTop=99999"); look_at(g, f'gear-sure-{tag}'); tap(g, 'low'); check('then does it', g.evaluate(f"{I}.bag.every(q=>q.rarity>1)"))
        for s in ('gloves', 'boots', 'belt', 'charm'): g.evaluate(f"s=>{{const I={I},q=I.roll({{slot:s,rarity:3}});I.add(q);I.equip(q.id);ASH.ctx.openPanel('gear');document.querySelector('[data-ig=slot-'+s+']').click();document.getElementById('shelf').scrollTop=0}}", s); look_at(g, f'stand-{s}-{tag}')
        g.evaluate("ASH.ctx.openPanel('bench')"); g.evaluate("document.getElementById('shelf').scrollTop=0"); tap(g, 'up'); check('one tap improves', g.evaluate(f"{I}.level('colt')") == 1); look_at(g, f'bench-{tag}')
        g.evaluate(f"{I}.give({{scrap:900,ember:1}});for(let i=0;i<4;i++){I}.improve('raygun');ASH.ctx.openPanel('bench')"); tap(g, 'arm-raygun'); look_at(g, f'bench-ray-{tag}'); check('bench fits', g.evaluate("(()=>{const s=document.getElementById('shelf');return s.scrollWidth<=s.clientWidth})()"))
done()
