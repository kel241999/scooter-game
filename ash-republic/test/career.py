"""Legacy save migration and a pending boss relic with a full inventory."""
from lib import *
with game(save={'xp':700,'gun':3,'items':{'scrap':111,'bench':{'henry':2}}}) as g:
    def js(src):
        return g.evaluate('()=>{const {ctx:c,sys:{items:i}}=ASH;'+src+'}')
    check('old guns retained',js("return c.guns.every(c.owns) && c.P.gun===3"))
    check('old upgrades retained',js("return i.balance.scrap===111 && i.level('henry')===2"))
    js("""ASH.start('outbreak');
        for(let k=0;k<i.size;k++)i.add(i.roll({rarity:0}));
        const f=ASH.spawn('warden');ASH.damage(f,99999,{});
        document.getElementById('pause').click();c.openKit('gear')""")
    check('full bag leaves trophy pending',js("return c.P.trophies.warden===1 && document.querySelector('[data-ig=claim-ironskin]').disabled"))
    js("i.salvage(i.bag[0].id);c.openPanel('gear');document.querySelector('[data-ig=claim-ironskin]').click()")
    check('claim after making room',js("return i.bag.some(q=>q.unique==='ironskin') && i.bag.length===i.size"))
done()
