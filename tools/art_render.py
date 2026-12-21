"""renders posed scenes from the game and saves colour + distance, for turning into illustrations"""
import sys, os, json, time, base64
from playwright.sync_api import sync_playwright
page, out, scen = sys.argv[1:4]; os.makedirs(out, exist_ok=True)
W=int(os.environ.get('W',844)); H=int(os.environ.get('H',474)); DPR=float(os.environ.get('DPR',2))
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    ctx=b.new_context(viewport={'width':W,'height':H},device_scale_factor=DPR); ctx.add_init_script('window.SURF=512'); pg=ctx.new_page()
    pg.on('pageerror',lambda e:errs.append(str(e)+(e.stack or '')[:500])); pg.goto('file://'+os.path.abspath(page)); t0=time.time()
    while time.time()-t0<90 and not pg.evaluate('()=>!!window.GAME') and not errs: time.sleep(.2)
    pg.evaluate("""()=>{window.__q=[];window.GRAB=(name)=>new Promise(r=>{const G=GAME.G,gl=G.R.gl,T=G.R.TG,w=T.w,h=T.h,a=new Float32Array(w*h*4);gl.bindFramebuffer(gl.FRAMEBUFFER,T.scene.fb);gl.readPixels(0,0,w,h,gl.RGBA,gl.FLOAT,a);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d'),im=g.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const s=((h-1-y)*w+x)*4,o=(y*w+x)*4,d=Math.min(65535,Math.round(Math.log2(1+Math.max(0,a[s+3]))*6000));im.data[o]=d>>8;im.data[o+1]=d&255;im.data[o+2]=0;im.data[o+3]=255;}g.putImageData(im,0,0);window.__want={name,depth:c.toDataURL('image/png')};window.__got=()=>{window.__want=null;r();};});}""")
    js=open(scen).read()
    pg.evaluate('()=>{window.__want=null;window.__done=null;(async()=>{const G=GAME.G,P=G.player.S,cam=GAME.cam,shot=window.GRAB;const Q=2;'+js+'})().then(r=>{window.__done={ok:1};},e=>{window.__done={err:String(e)+" "+e.stack};});}')
    while time.time()-t0<560:
        s=pg.evaluate('()=>({w:window.__want,d:window.__done})')
        if s['w']:
            n=s['w']['name']; open(f'{out}/{n}-d.png','wb').write(base64.b64decode(s['w']['depth'].split(',')[1])); pg.wait_for_timeout(60); pg.screenshot(path=f'{out}/{n}-c.png'); print('got',n,round(time.time()-t0),flush=True); pg.evaluate('()=>window.__got()')
        elif s['d']: print(s['d']); break
        else: time.sleep(.05)
    b.close()
print('errors',errs[:3])
