"""Shots: a limb shot takes the limb at range, a head shot bursts, walking speed, warm-up leaves nothing. Prints frame cost."""
from lib import *
with game(save={'gfx': 1}) as g:
    check('warm-up is cleared', g.evaluate('ASH.sys.loot.pickups.length+ASH.sys.loot.chests.length') == 0)
    g.evaluate("ASH.start('range');ASH.set({joy:[0,-1]})"); sim(g, 1.5); v = g.evaluate('ASH.player.sp'); check('walks slower', 3.8 < v < 4.4, v); g.evaluate("ASH.set({joy:[0,0]})"); sim(g, 2)
    R = "(k,i,n)=>{const p=ASH.player.p,f=ASH.foes.find(f=>f.hp>0&&!f.big);f.p.set(p.x,0,p.z-(k==='limb'?7:3.4));f.rise=0;f.stun=9;ASH.set({yaw:0,pitch:-.03});ASH.step(.03);ASH.damage(f,n,{k,i,at:f.body.P[i].clone(),dir:ASH.ctx.V(0,0,-1),force:7});return [f.hp,f.body.piece?.first??null,f.body.head]}"
    r = g.evaluate('()=>(' + R + ")('limb',6,120)"); check('limb comes off at 7 m', r[0] <= 0 and r[1] == 5, r); sim(g, .12); shot(g, 'feel-limb')
    r = g.evaluate('()=>(' + R + ")('head',4,60)"); check('head bursts', r[2] < .1, r); sim(g, .1); shot(g, 'feel-head')
    g.evaluate("ASH.step(.03);ASH.set({yaw:1.1,pitch:-.12,fire:true})"); sim(g, .07); shot(g, 'feel-shot'); g.evaluate("ASH.set({fire:false})"); sim(g, .5)
    print('draw ms', g.evaluate("(()=>{const c=document.querySelector('canvas').getContext('webgl2'),p=new Uint8Array(4),t=performance.now();for(let i=0;i<12;i++){ASH.draw();c.readPixels(0,0,1,1,6408,5121,p)}return Math.round((performance.now()-t)/12)})()"))
done()
