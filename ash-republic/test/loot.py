"""Loot: drops, pickups, strongboxes, the feed. Items are faked here, so this runs with or without items.js."""
from lib import *
FAKE = """()=>{ window.got={scrap:0,ember:0,items:[],luck:[]}; window.seen=[]; let id=0;
 const it={ roll:({luck=0}={})=>{got.luck.push(luck);const r=Math.min(4,(id++)%5);return {id:'t'+id,slot:'hands',rarity:r,name:['Worn','Fine','Rare','Grand','Fabled'][r]+' riding gloves'}},
  give:o=>{for(const k in o)got[k]+=o[k]}, add:i=>{got.items.push(i);return true} };
 ASH.sys.items=it; if(!window.realRun){window.realRun=1;} }"""
CLEAR = "()=>{for(const f of ASH.foes)f.hp=0; ASH.ctx.queue.length=0}"
def quiet(g):
    "an outbreak with nobody in it, and no next wave"
    g.evaluate("ASH.start('outbreak')"); g.evaluate("()=>{ASH.sys.loot.clear(); ASH.ctx.queue.length=0; ASH.ctx.hazards.push({g:new ASH.ctx.T.Group().add(new ASH.ctx.T.Mesh(),new ASH.ctx.T.Mesh()),radius:0,t:1e9,delay:1e9})}")
L = 'ASH.sys.loot'
BAD = """()=>ASH.sys.loot.pickups.filter(p=>p.landed&&!p.pulled&&ASH.ctx.W.block(p.p.x,p.p.z,.34)).length"""

with game() as g:
    # nobody home: the item system is not there
    g.evaluate("()=>{ASH.sys.items=undefined}"); quiet(g)
    g.evaluate("()=>{const l=ASH.sys.loot,p={x:0,y:0,z:-3};l.drop('item',p,{luck:1});l.drop('ember',p);l.drop('scrap',p,{n:3});l.collectAll()}"); sim(g, 2)
    check('works with items missing', g.evaluate(L + '.pickups.length') == 0)
    g.evaluate(FAKE); quiet(g)

    # kills
    kills = """(n)=>{let k=0;for(let i=0;i<n;i++){const x=-20+Math.random()*40,z=-20+Math.random()*41;ASH.ctx.run('kill',{p:{x,y:0,z},role:i%4?'dead':'runner',R:{},z:true},{k:i%3?'torso':'head',by:true,dir:{x:0,y:0,z:1}});k=Math.max(k,ASH.sys.loot.pickups.length)}return k}"""
    g.evaluate(kills, 25); n = g.evaluate(L + '.pickups.length'); check('the dead drop things', n > 5, n)
    bad = 0; most = 0
    for _ in range(12):
        most = max(most, g.evaluate(kills, 25)); sim(g, 1.1); bad += g.evaluate(BAD)
    check('300 kills stay under the cap', most <= 40, most); check('nothing lands in a wall', bad == 0, bad)
    far = g.evaluate("()=>{const l=ASH.sys.loot,W=ASH.ctx.W;let b=[];const spots=[...W.walls.map(w=>[w[0],w[1]]),...W.posts.map(w=>[w[0],w[1]]),[60,60],[-60,0],[0,-40]];for(const [x,z] of spots){l.clear();const p=l.drop('scrap',{x,y:0,z});if(W.block(p.tx,p.tz,.34)||Math.abs(p.tx)>21||p.tz<-21||p.tz>22)b.push([x,z,p.tx,p.tz])}l.clear();return [spots.length,b]}")
    check('drops inside every wall and post come out on free ground', not far[1], far)
    # walk to each: the game's own walkers use the same grid idea, so test with a flood of our own at 0.3 m
    walk = """()=>{const l=ASH.sys.loot,W=ASH.ctx.W,S=.3,seen=new Set(),me=ASH.player.p,key=(i,j)=>i+','+j,q=[[Math.round(me.x/S),Math.round(me.z/S)]];seen.add(key(...q[0]));while(q.length){const [i,j]=q.pop();for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const k=key(i+a,j+b);if(seen.has(k)||W.block((i+a)*S,(j+b)*S,.31))continue;seen.add(k);q.push([i+a,j+b])}}
      return (x,z)=>{for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)if(seen.has(key(Math.round(x/S)+a,Math.round(z/S)+b)))return true;return false}}"""
    g.evaluate("(k)=>{ASH.sys.loot.clear();for(let i=0;i<200;i++)ASH.sys.loot.drop('ember',{x:-20+Math.random()*40,y:0,z:-20+Math.random()*41})}", 0)
    check('everything can be walked to', g.evaluate("()=>{const can=(" + walk + ")();return ASH.sys.loot.pickups.filter(p=>!can(p.tx,p.tz)).length}") == 0)

    # collecting by walking
    g.evaluate(FAKE); quiet(g); g.evaluate("()=>{ASH.sys.loot.drop('scrap',{x:0,y:0,z:-1},{n:3});ASH.set({yaw:0})}"); sim(g, 1.2)
    check('it waits on the ground', g.evaluate(L + '.pickups.length') == 1); check('nearest finds it', g.evaluate(L + ".nearest({x:0,z:-1},3)?.kind") == 'scrap'); check('nearest keeps to its distance', g.evaluate(L + ".nearest({x:0,z:15},3)") is None)
    g.evaluate("()=>{const p=ASH.sys.loot.pickups[0].p,m=ASH.player.p;ASH.set({yaw:Math.atan2(m.x-p.x,m.z-p.z),joy:[0,-1]})}"); sim(g, 1.2); g.evaluate("ASH.set({joy:[0,0]})")
    check('walking up collects it', g.evaluate('got.scrap') == 3, g.evaluate('got')); check('the feed says so', '+3 scrap' in g.evaluate("document.getElementById('feed').textContent"))
    g.evaluate("()=>{for(let i=0;i<3;i++)" + L + ".take(" + L + ".drop('scrap',{x:3,y:0,z:0},{n:2}))}"); check('same lines stack', g.evaluate("[...document.querySelectorAll('#feed .loot-line')].map(e=>e.textContent)") == ['+9 scrap'])
    g.evaluate("()=>{for(let i=0;i<7;i++)" + L + ".take(" + L + ".drop('item',{x:3,y:0,z:0}))}"); check('four lines at most', g.evaluate("document.querySelectorAll('#feed .loot-line').length") <= 4)
    sim(g, 4); check('the feed fades', g.evaluate("document.querySelectorAll('#feed .loot-line').length") == 0)
    check('take works once', g.evaluate("()=>{const l=ASH.sys.loot,p=l.drop('ember',{x:3,y:0,z:0});return [l.take(p),l.take(p),l.take(null)]}") == [True, False, False])
    g.evaluate("()=>{const l=ASH.sys.loot;l.clear();l.drop('scrap',{x:0,y:0,z:-12})}"); sim(g, 36); a = g.evaluate(L + '.pickups.length'); sim(g, 7); check('it vanishes after about 40 s', a == 1 and g.evaluate(L + '.pickups.length') == 0)

    # powder and tonic
    g.evaluate("()=>{ASH.set({hp:50})}"); g.evaluate(L + ".take(" + L + ".drop('tonic',{x:0,y:0,z:0}))"); check('tonic heals 25', abs(g.evaluate('ASH.player.hp') - 75) < 1, g.evaluate('ASH.player.hp'))
    g.evaluate("()=>{ASH.set({hp:ASH.player.max-5})}"); g.evaluate(L + ".take(" + L + ".drop('tonic',{x:0,y:0,z:0}))"); check('never over the maximum', g.evaluate('ASH.player.hp<=ASH.player.max'))
    g.evaluate("()=>{ASH.start('outbreak');ASH.set({fire:true})}"); sim(g, .6); g.evaluate("ASH.set({fire:false})"); a = g.evaluate('ASH.s.ammo'); g.evaluate(L + ".take(" + L + ".drop('powder',{x:0,y:0,z:0}))"); check('powder refills the gun', a == 0 and g.evaluate('ASH.s.ammo') == 1, a)

    # a boss, by the real road
    g.evaluate(FAKE); quiet(g); g.evaluate("()=>{const a=ASH.spawn('warden');a.p.set(0,0,-6);a.rise=0;ASH.damage(a,99999,{flat:1})}")
    b = g.evaluate("()=>{const l=ASH.sys.loot.pickups;return {scrap:l.filter(p=>p.kind=='scrap').reduce((s,p)=>s+p.n,0),ember:l.filter(p=>p.kind=='ember').length,item:l.filter(p=>p.kind=='item').length,luck:got.luck}}"); check('a boss bursts', b['scrap'] == 25 and b['ember'] == 1 and b['item'] == 1 and b['luck'][-1] > 0, b)
    g.evaluate("ASH.ctx.run('waveClear',2)"); sim(g, 4); c = g.evaluate('got'); check('wave clear pays 10 and brings everything', c['scrap'] == 35 and c['ember'] == 1 and len(c['items']) == 1 and g.evaluate(L + '.pickups.length') == 0, c)

    # strongboxes
    g.evaluate(FAKE); quiet(g); g.evaluate("()=>{ASH.player.p.set(0,0,3)}"); g.evaluate(L + ".chest({x:0,y:0,z:-3},2)"); sim(g, 1); check('a chest waits', not g.evaluate(L + '.chests[0].opened')); check('and shows on the radar', g.evaluate("document.querySelectorAll('.loot-radar s:not([hidden])').length") == 1)
    g.evaluate("()=>{const c=ASH.sys.loot.chests[0].p;ASH.player.p.set(c.x,0,c.z+1.2)}"); sim(g, .3); a = g.evaluate(L + '.chests[0].opened'); g.evaluate("()=>{window.oldRoll=Math.random; Math.random=()=>.59}"); sim(g, .5); g.evaluate("()=>{Math.random=oldRoll}"); check('it opens after half a second', not a and g.evaluate(L + '.chests[0].opened'))
    sim(g, 6); one = g.evaluate('got'); left = g.evaluate(L + ".pickups.reduce((s,p)=>s+(p.kind=='scrap'?p.n:0),0)"); sim(g, 5); check('and pays once', one['scrap'] + left == 20 and g.evaluate('got.luck.length') == 1, [one, left]); check('off the radar', g.evaluate("document.querySelectorAll('.loot-radar s:not([hidden])').length") == 0)
    res = g.evaluate("()=>{const l=ASH.sys.loot,can=(" + walk + ")();const out=[];for(let i=1;i<=40;i++){l.clear();const xs=[[0,3],[0,17],[-4,-10],[3,-17]][i%4];ASH.player.p.set(xs[0],0,xs[1]);ASH.ctx.run('waveStart',i*3);const c=l.chests[0];if(!c){out.push('none');continue}const d=c.p.distanceTo(ASH.player.p);if(d<6.9||d>16.1||ASH.ctx.W.block(c.p.x,c.p.z,.5)||!can(c.p.x,c.p.z)||c.tier!==Math.min(3,i))out.push([c.p.x,c.p.z,d,c.tier])}l.clear();ASH.ctx.run('waveStart',4);return [out,l.chests.length]}")
    check('every third wave brings one, 7 to 16 m off, in reach', res == [[], 0], res)
    g.evaluate("()=>{ASH.set({wave:3});ASH.ctx.run('waveStart',3)}"); sim(g, .2); check('the player is told', 'strongbox' in g.evaluate("document.getElementById('notice').textContent"))

    # campaign
    g.evaluate("ASH.start('story')"); sim(g, .2)
    s = g.evaluate("()=>{const can=(" + walk + ")(),W=ASH.ctx.W;return ASH.sys.loot.chests.map(c=>[+c.p.x.toFixed(2),+c.p.z.toFixed(2),!W.block(c.p.x,c.p.z,.5)&&can(c.p.x,c.p.z)])}"); check('three campaign chests, free and in reach', len(s) == 3 and all(q[2] for q in s), s)
    check('they stand where the table says', [q[:2] for q in s] == [[-17.3, 15.4], [17, 10.8], [-17.4, -12.6]], s)

    # clean up, and the proving ground
    g.evaluate("()=>{ASH.sys.loot.drop('item',{x:0,y:0,z:10})}"); sim(g, .2)
    kids = "()=>{let n=0;ASH.scene.traverse(o=>{if(o.material?.customProgramCacheKey?.()==='loot')n++});return n}"
    a = g.evaluate(kids); g.evaluate(L + '.clear()'); check('clear leaves nothing in the scene', a > 0 and g.evaluate(kids) == 0 and g.evaluate("document.querySelectorAll('#feed *').length") == 0, a)
    g.evaluate("ASH.start('range')"); sim(g, 2); g.evaluate("()=>{for(const f of [...ASH.foes])ASH.damage(f,9999,{})}"); g.evaluate("()=>{ASH.sys.loot.drop('scrap',{x:0,y:0,z:0});ASH.sys.loot.chest({x:0,y:0,z:0},1)}"); sim(g, 1)
    check('nothing in the proving ground', g.evaluate('ASH.s.kills') > 0 and g.evaluate(kids) == 0 and g.evaluate(L + '.pickups.length') == 0)

def look(size, tag):
    with game(size) as g:
        g.evaluate(FAKE); quiet(g); g.evaluate("()=>{ASH.ctx.gone; document.getElementById('oWeather')}")
        stage = """(z)=>{const l=ASH.sys.loot,me=ASH.player.p;l.clear();me.set(0,0,3);const K=['scrap','powder','ember','tonic','item','item','scrap'];K.forEach((k,i)=>{const p=l.drop(k,{x:0,y:0,z},{n:k=='scrap'?3:1,item:k=='item'?{id:i,rarity:i==4?1:4,name:'Fine riding gloves',slot:'hands'}:undefined});p.tx=(i-3)*(z>-1?.42:.75)+.3;p.tz=z+(i%2)*.35})}"""
        g.evaluate("ASH.set({yaw:0,pitch:-.32})"); g.evaluate(stage, .4); sim(g, 1.4, 1 / 60); shot(g, 'close-' + tag)
        g.evaluate("ASH.set({yaw:0,pitch:-.1})"); g.evaluate(stage, -3); sim(g, 1.6); shot(g, 'six-' + tag)
        g.evaluate("()=>{ASH.sys.loot.clear();ASH.player.p.set(0,0,3);const l=ASH.sys.loot;[0,1,2,3,4].forEach(r=>{const p=l.drop('item',{x:0,y:0,z:-2},{item:{id:r,rarity:r,name:'x',slot:'hands'}});p.tx=(r-2)*1.1+.4;p.tz=-2.2})}"); sim(g, 1.8); shot(g, 'gear-' + tag)
        g.evaluate("()=>{const l=ASH.sys.loot;l.clear();ASH.player.p.set(0,0,3);l.chest({x:.6,y:0,z:.4},1,.35);l.chest({x:-1.1,y:0,z:-1.2},2,.1);l.chest({x:2.4,y:0,z:-1.0},3,-.4);ASH.set({pitch:-.22})}"); sim(g, .8); shot(g, 'chest-' + tag)
        g.evaluate("()=>{ASH.player.p.set(.5,0,1.7)}"); sim(g, .85, 1 / 60); g.evaluate("ASH.player.p.set(0.2,0,3.4)"); sim(g, .35, 1 / 60); shot(g, 'burst-' + tag); sim(g, 1.2); shot(g, 'open-' + tag)
        # the camera right up to them, to judge the work itself
        near = "([x,y,z,u,v,w])=>{document.getElementById('hud').style.opacity=0;ASH.player.body;ASH.cam.position.set(x,y,z);ASH.cam.lookAt(u,v,w);ASH.cam.updateMatrixWorld()}"
        if tag == 'wide':
            g.evaluate("ASH.player.p.set(6,0,8)"); sim(g, .1); g.evaluate(near, [.9, 1.15, 2.3, .7, .3, .2]); shot(g, 'near-open'); g.evaluate(near, [-.4, .9, .6, -1.1, .3, -1.3]); shot(g, 'near-chest2'); g.evaluate(near, [1.9, .8, .8, 2.4, .3, -1.1]); shot(g, 'near-chest3')
            g.evaluate(stage, .4); g.evaluate("()=>{ASH.player.p.set(0,0,12)}"); sim(g, 2.6); g.evaluate("()=>{ASH.sys.loot.pickups.forEach((p,i)=>p.p.set((i-3)*.55,0,.4))}"); sim(g, .1); g.evaluate(near, [-.75, .75, 1.75, -.75, .15, .3]); shot(g, 'near-a'); g.evaluate(near, [.85, .75, 1.75, .85, .15, .3]); shot(g, 'near-b'); g.evaluate("document.getElementById('hud').style.opacity=1")
        if tag == 'wide':
            g.evaluate("()=>{ASH.start('story');ASH.player.p.set(-17.2,0,18.6);ASH.set({yaw:0,pitch:-.15})}"); sim(g, .6); shot(g, 'story-chest')
if os.environ.get('LOOK', '1') != '0': look((844, 390), 'wide'); look((390, 844), 'tall')
done()
