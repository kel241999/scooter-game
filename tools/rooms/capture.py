"""Takes a picture of every kind of room from just outside its front, for the shop windows on the street, and packs them into
art/rooms.webp (4 x 4). Run it again after changing rooms.js, goods.js or the lighting.
usage: python3 tools/rooms/capture.py [page.html]      page: a build of the game, index.html if left out"""
import sys, os, io, json, base64
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
page = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(here, 'index.html')
# window type (kit.js INT) -> room, name, accent colour. '*': no name on the wall, because several shops share the picture
ROOMS = [('cafe', '*', '#c8401a'), ('lobby', 'Lobby', ''), ('cafe', '*', '#1a7a4a'), ('market', '*', ''), ('laundry', 'Suds Laundry', ''), ('style', 'Fresh Cutz', ''),
         ('phones', 'Phone Fix', ''), ('style', 'Beauty Supply', ''), ('market', 'Smoke & More', ''), ('pawn', 'Cash Express', ''), ('guns', 'Ironside Arms', ''), ('clinic', 'Hospital', ''),
         ('desk', 'Police station', ''), ('garage', 'Eastside Garage', ''), ('dealer', 'Volt Cycles', ''), ('market', '**', '')]
only = [int(x) for x in os.environ.get('ONLY', '').split(',') if x]
VW, VH, TX, TY, CW, CH = 1280, 800, 2.4, 1.5, 512, 384   # picture size, tangents it covers, size of a cell in the atlas
out = os.path.join(here, 'art', 'rooms.webp')
atlas = Image.open(out).convert('RGB') if only and os.path.exists(out) else Image.new('RGB', (CW * 4, CH * 4))
def fold(im):
    """square root toward the edges, with four samples per dot"""
    a = np.asarray(im, np.float32); a = a * a; acc = 0
    for oy in (.25, .75):
        for ox in (.25, .75):
            u = (np.arange(CW) + ox) / CW * 2 - 1; v = (np.arange(CH) + oy) / CH * 2 - 1
            x = (np.sign(u) * u * u * .5 + .5) * VW - .5; y = (np.sign(v) * v * v * .5 + .5) * VH - .5
            x0 = np.clip(np.floor(x).astype(int), 0, VW - 2); y0 = np.clip(np.floor(y).astype(int), 0, VH - 2); fx = np.clip(x - x0, 0, 1)[None, :, None]; fy = np.clip(y - y0, 0, 1)[:, None, None]
            g = lambda j, i: a[np.ix_(y0 + j, x0 + i)]
            acc = acc + (g(0, 0) * (1 - fx) + g(0, 1) * fx) * (1 - fy) + (g(1, 0) * (1 - fx) + g(1, 1) * fx) * fy
    return Image.fromarray(np.uint8(np.clip(np.sqrt(acc / 4) + .5, 0, 255)))
LIB = """window.HOLD=1;window.KEEP=1;window.NOVIG=1;window.TEXSIZE=512;window.FORCEDPR=1;window.FORCESCALE=1;try{localStorage.setItem('scoot.settings',JSON.stringify({gfx:2,vol:0}))}catch(e){}"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': VW, 'height': VH}, device_scale_factor=1); pg.on('pageerror', lambda e: print('ERR', str(e)[:500]))
    pg.add_init_script(LIB); pg.goto('file://' + page); pg.wait_for_function('window.GAME', timeout=240000); pg.evaluate('GAME.launch(0,false)')
    pg.evaluate("""()=>{const G=window.G=GAME.G;[...document.body.children].forEach(e=>{if(e.tagName!=='CANVAS')e.style.visibility='hidden'});GAME.setHour(21.4);G.SKY.W.force={cover:.3,rain:0,wet:0};
      window.CAP=(type,name,color)=>{const P=G.player.S,d=G.city.places.shops[0],I=G.inside;if(I.on)I.close();G.combat.st.heat=0;G.combat.st.wanted=false;P.mode='walk';G.player.place(d.x,d.z,0);P.mode='walk';GAME.snap&&GAME.snap();
        G.places.enter({x:d.x,z:d.z,type,name,color:color||null});if(!I.on)return 'not in';const X=I.X0;I.on.alone=true;GAME.sim(1.2,{gas:0,brake:0,steer:0,mx:0,my:0});P.x=X;P.z=-4.2;
        const cam={eye:[X,1.55,-5.05],at:[X,1.55,0],fov:2*Math.atan(1.5),near:.66,cut:true,focus:[X,1.2,0],yaw:0};I.on.view=()=>cam;return 'ok '+I.on.people.length;};void 0}""")
    for i, (t, n, c) in enumerate(ROOMS):
        if only and i not in only: continue
        print(i, t, n, pg.evaluate('([a,b,c])=>CAP(a,b,c)', [t, n, c]), flush=True); pg.evaluate('GAME.still(3)'); pg.wait_for_timeout(80); pg.evaluate('G.inside.on.view().cut=true;GAME.still(16)'); pg.wait_for_timeout(80)
        im = Image.open(io.BytesIO(pg.screenshot(timeout=600000))).convert('RGB'); os.environ.get('RAW') and im.save(os.path.join(os.environ['RAW'], 'cap%d.png' % i)); atlas.paste(fold(im), ((i % 4) * CW, (i // 4) * CH))
    b.close()
atlas.save(out, 'WEBP', quality=84, method=6); os.environ.get('RAW') and atlas.save(os.path.join(os.environ['RAW'], 'atlas.png')); print(out, os.path.getsize(out), 'bytes')
