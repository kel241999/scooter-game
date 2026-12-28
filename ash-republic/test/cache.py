from lib import game, check, done, sim

with game() as g:
    def js(s):
        return g.evaluate("()=>{const c=ASH.ctx,k=ASH.sys.loot.cache;"+s+"}")
    def visit(prop):
        js("ASH.player.p.copy("+prop+".g.position)")
        sim(g,.13)
        g.locator('#cacheUse').click()
    for yard in (True,False):
        if not yard: g.locator('#yardMap').click()
        g.locator('#last').click()
        check("three reachable landmarks",js("return k.stations.length===3&&k.stations.every(s=>!c.W.block(s.g.position.x,s.g.position.z,.35))"))
        check("map-specific clues",("packing" in g.locator('#cacheJournal').text_content())==yard)
        visit('k.containers[1]')
        check("unread safe locked",not g.locator('#safeDial').is_visible())
        visit('k.containers[0]')
        check("chest needs key",js("return !k.containers[0].opened"))
        for i in (2,0,1): visit(f'k.stations[{i}]')
        visit('k.containers[0]')
        check("armory releases loot",js("return k.containers[0].opened&&ASH.sys.loot.pickups.length>0"))
        visit('k.containers[1]')
        order=g.locator('#dialOrder').inner_text().split(' → ')
        digits=js("return Object.fromEntries(k.stations.map(s=>[s.name,s.n]))")
        for n in [1,1,1]: g.get_by_role('button',name=str(n),exact=True).click()
        check("wrong combination retry",g.locator('#safeDial').is_visible() and 'Wrong' in g.locator('#dialEntry').inner_text())
        for name in order: g.get_by_role('button',name=str(digits[name]),exact=True).click()
        check("safe opens just once",js("return k.containers[1].opened&&k.markers.length===0&&c.running"))
        check("guns persist",js("return JSON.parse(localStorage.getItem('ash.republic.2')).found.length>=2"))
        g.locator('#pause').click()
        g.locator('#last').click()
    g.locator('#go').click()
    check("campaign clears puzzle",js("return !k.stations.length&&!k.markers.length"))
done()
