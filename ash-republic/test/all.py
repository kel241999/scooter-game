"""Everything together: three waves and the campaign start with loot, gear, a pet and events on, from an old save."""
from lib import *
with game(save={'xp': 700, 'best': 3, 'coat': 1}) as g:
    check('co-op stays hidden', g.evaluate("document.getElementById('coop').hidden"))
    g.evaluate("ASH.start('outbreak')")
    for k in range(260):
        g.evaluate("ASH.set({hp:100});if(ASH.foes[0]&&!(ASH.foes[0].rise>0))ASH.damage(ASH.foes[0],9999,{})"); sim(g, .4)
        if k == 14: shot(g, 'all-play')
        if g.evaluate('ASH.s.wave') > 3: break
    check('reaches wave 4', g.evaluate('ASH.s.wave') > 3, g.evaluate('ASH.s.wave')); check('scrap was earned', g.evaluate('ASH.ctx.P.items.scrap') > 20, g.evaluate('ASH.ctx.P.items'))
    g.evaluate("ASH.set({hp:0})"); sim(g, 5); check('the run ends', not g.evaluate('ASH.s.running')); g.evaluate("ASH.start('story')"); sim(g, 3); check('campaign starts after', g.evaluate('ASH.s.running'))
    g.evaluate("document.getElementById('pause').click();ASH.auto=true")
    for t in ('gear', 'bench', 'deeds'): g.evaluate(f"ASH.ctx.openKit('{t}')"); g.wait_for_timeout(500); g.screenshot(path=f'{OUT}/kit-{t}.png')
done()
