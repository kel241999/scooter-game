"""The game itself: outbreak runs, a kill counts, the story starts, movement works, the armory opens."""
from lib import *
with game() as g:
    g.evaluate("ASH.start('outbreak')"); sim(g, 4)
    s = g.evaluate('ASH.s'); check('outbreak spawns', s['foes'] > 0, s['foes'])
    g.evaluate("ASH.damage(ASH.foes[0],9999,{})"); sim(g, .1); check('a kill counts', g.evaluate('ASH.s.kills') == 1)
    p = g.evaluate('ASH.s.pos'); g.evaluate("ASH.set({joy:[0,-1]})"); sim(g, .5); check('walks', g.evaluate('ASH.s.pos') != p)
    g.evaluate("ASH.set({joy:[0,0]});ASH.action('jump')"); sim(g, .15); check('jumps', g.evaluate('ASH.s.lift') > .3)
    shot(g, 'outbreak')
    for _ in range(80):
        if g.evaluate('ASH.s.intermission') > 0: break
        g.evaluate("ASH.set({hp:90});for(const f of ASH.foes)ASH.damage(f,9999,{})"); sim(g, .4)
    check('wave clears', g.evaluate('ASH.s.intermission') > 0)
    g.evaluate("document.getElementById('pause').click();document.getElementById('open').click()"); check('armory opens with tabs', g.evaluate("document.querySelectorAll('#tabs button').length") > 0); g.evaluate("document.getElementById('back').click()")
    g.evaluate("ASH.start('story')"); sim(g, 1); check('escape starts at the lock', g.evaluate('ASH.s.storyStage') == 'escape'); shot(g, 'story')
    g.evaluate("ASH.action('hit')")
    sim(g,.1)
    check('friends escape and both owners fight', g.evaluate("ASH.s.free && ASH.foes.filter(f=>f.ownerName).length===2"))
    g.evaluate("for(const f of ASH.foes.filter(f=>f.ownerName)) ASH.damage(f,9999,{})")
    sim(g,10)
    check('army arrives even after a quick victory', g.evaluate("ASH.s.boss==='vale' && ASH.s.storyStage==='crossing'"))
    g.evaluate("ASH.start('outbreak')")
    sim(g,4)
    check('yard waves run without campaign actors', g.evaluate("document.querySelector('#label').textContent.includes('Freeman Yard') && ASH.foes.some(f=>f.z) && !ASH.s.free"))
    g.evaluate("document.querySelector('#yardMap').click(); ASH.start('outbreak')")
    sim(g,.3)
    check('original map remains selectable', g.evaluate("document.querySelector('#label').textContent.includes('Bell’s Crossing')"))
done()
