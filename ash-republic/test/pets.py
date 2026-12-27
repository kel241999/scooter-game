"""Pets: each follows, stays out of walls, does its job, unlocks, survives a bad save."""
from lib import *
with game(save={'pets': {'own': 7, 'active': 'x', 'xp': None}}) as g:
    check('bad save is mended', g.evaluate("ASH.sys.pets.active") is None)
    for id in ['hound', 'raven', 'fox', 'mule', 'lantern']:
        g.evaluate(f"ASH.sys.pets.unlock('{id}');ASH.ctx.P.pets.active='{id}';ASH.start('outbreak')"); bad = 0
        for k in range(12):
            g.evaluate(f"ASH.set({{hp:100,joy:[{[0,1,0,-1][k%4]},{[-1,0,1,0][k%4]}]}})"); sim(g, .7)
            bad += g.evaluate("ASH.ctx.W.block(ASH.sys.pets.pos.x,ASH.sys.pets.pos.z,.1)") if id not in ('raven', 'lantern') else 0
        check(id + ' keeps up', g.evaluate("ASH.sys.pets.pos.distanceTo(ASH.player.p)") < 14 and not bad, bad)
        g.evaluate("ASH.set({joy:[0,0],hp:100});ASH.ctx.weather;for(const f of ASH.foes)f.stun=9"); sim(g, 1.2)
        g.evaluate("(()=>{const p=ASH.sys.pets.pos,q=ASH.player.p;ASH.set({yaw:Math.atan2(q.x-p.x,q.z-p.z),pitch:-.25,aim:false})})()"); sim(g, .1); shot(g, 'pet-' + id)
    g.evaluate("ASH.ctx.P.pets.active='lantern';ASH.start('outbreak');ASH.step(.03);ASH.player.hp=5"); sim(g, 1.5); g.evaluate("ASH.player.hp=5;ASH.ctx.hurt(60)"); check('lantern saves once', 0 < g.evaluate('ASH.s.hp') < 9, g.evaluate('ASH.s.hp'))
    g.evaluate("ASH.ctx.P.pets.active='hound';ASH.start('outbreak')"); sim(g, 2); n = g.evaluate("ASH.foes.map(f=>f.hp/f.max)")
    g.evaluate("ASH.foes[0].p.copy(ASH.player.p).x+=3"); sim(g, 5); check('hound bites', g.evaluate("ASH.foes.some(f=>f.hp<f.max)||ASH.s.kills>0"))
    g.evaluate("document.getElementById('pause').click();ASH.ctx.openKit('pets');ASH.auto=true"); g.wait_for_timeout(700); g.screenshot(path=OUT + '/pets-panel.png')
done()
