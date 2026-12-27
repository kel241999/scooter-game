"""Survey flight, moving return point, persistent chart, paused map and pet handoff."""
from lib import *
with game() as g:
    g.evaluate("ASH.start('outbreak')")
    for pet in ['hound','raven']:
        g.evaluate("""id=>{const c=ASH.ctx;c.sys.pets.unlock(id);c.P.pets.active=id;ASH.start('outbreak')}""",pet)
        sim(g,.3)
        g.locator('#radar').tap()
        check('map pauses solo play',not g.evaluate("ASH.s.running"))
        g.locator('#paper').tap(position={'x':90 if pet=='hound' else 220,'y':95})
        g.locator('#sendBird').tap()
        sim(g,.6)
        check('raven launched',g.evaluate("!!ASH.sys.pets.chart.flight"))
        g.evaluate("()=>{ASH.player.p.set(-2,0,6)}")
        for t in range(24):
            sim(g,.5)
            if g.evaluate('!ASH.sys.pets.chart.flight'): break
        check('returned with terrain',g.evaluate("!ASH.sys.pets.chart.flight && ASH.ctx.P.chart.includes('1')"))
        g.locator('#radar').tap()
        g.screenshot(path=f'{OUT}/survey-{pet}.png')
        g.locator('#chartClose').tap()
        check('companion restored',g.evaluate("ASH.scene.children.filter(q=>q.name==='pet-raven').length")==int(pet=='raven'))
    check('terrain persisted',g.evaluate("JSON.parse(localStorage.getItem('ash.republic.2')).chart===ASH.ctx.P.chart"))
done()
