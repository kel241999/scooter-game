"""Exercise unlocks and each boss with the game's fixed-step clock."""
from lib import *
with game() as g:
    def js(src):
        return g.evaluate('()=>{const {ctx:c,sys:{loot:l,items:i}}=ASH;'+src+'}')
    check('fresh career', js("return c.guns.filter(c.owns).map(x=>x.id)") == ['springfield'])
    js("ASH.start('outbreak'); const b=l.chests[0]; ASH.player.p.copy(b.p)")
    sim(g,.7)
    check('opening box gives first reserve', js("return l.chests[0].opened && c.guns.filter(c.owns).length===2"))
    js("ASH.swapGun()")
    check('can draw prize', js("return c.gun.id!=='springfield'"))
    js("ASH.swapGun(); c.gain(2000);")
    check('XP cannot bypass boss locks',js("return !c.owns(c.guns[5]) && !c.owns(c.guns[6])"))
    for name,move in [('warden','charge'),('oracle','requiem'),('titan','leap')]:
        js(f"""ASH.start('outbreak'); c.queue.length=0;
          const f=window.foe=ASH.spawn('{name}'); f.p.set(0,0,-3);
          f.rise=0; f.special=0; ASH.player.p.set(0,0,3);""")
        sim(g,.2)
        check(name+' attack',js("return foe.move?.type") == move)
        if name=='warden':
            js('ASH.player.p.x=3')
            sim(g,1.55)
            check('locked rush can miss',js('return Math.abs(foe.p.x)<.2 && foe.p.z>2 && ASH.player.hp===ASH.player.max'))
        if name=='oracle':
            js("ASH.player.p.x=3")
            sim(g,.67)
            check('successive notes retarget',js("return c.hazards.length>=2 && c.hazards[1].g.position.x>2"))
        if name=='titan':
            sim(g,.8)
            check('leaves ground',js('return foe.lift>.8'))
            sim(g,.6)
            check('moving shockwave',js("return c.hazards.some(h=>h.type==='wave') && !foe.lift"))
        js("ASH.damage(foe,99999,{})")
        check(name+' unlock',js("return c.P.trophies[foe.role]===1"))
    js("ASH.start('story'); ASH.damage(ASH.foes.find(f=>f.role==='vale'),99999,{})")
    check('Vale and boss gun rewards',js("return c.P.trophies.vale===1 && ['henry','judgment','raygun'].every(id=>c.P.found.includes(id))"))
    js("document.getElementById('pause').click();c.openKit('gear');document.querySelector('[data-ig=claim-ironskin]').click()")
    check('claim once',js("return c.P.trophies.warden===2 && i.bag.some(q=>q.unique==='ironskin') && document.querySelector('[data-ig=claim-ironskin]').disabled"))
    js("document.getElementById('back').click();document.getElementById('last').click(); i.give({scrap:20}); c.openKit('bench')")
    check('permanent workbench',js("return i.improve('judgment') && JSON.parse(localStorage.getItem('ash.republic.2')).items.bench.judgment===1"))
    js("document.getElementById('back').click();ASH.start('range');ASH.swapGun()")
    check('range sandbox',js("return c.guns.every(c.owns) && !l.chests.length"))
    js("ASH.start('outbreak')")
    check('range restores career',js("return c.P.trophies.warden===2 && i.level('judgment')===1 && c.guns.some(g=>!c.owns(g))"))
done()
