"""Shared by the tests: serves dist/, opens the game headless at phone size, stops its clock so a test steps it by hand.
One browser at a time on this machine: every test takes a lock."""
import os, sys, json, threading, http.server, functools, fcntl, contextlib
from playwright.sync_api import sync_playwright
DIST = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist'))
OUT = os.environ.get('ASH_OUT', '/tmp/ash'); os.makedirs(OUT, exist_ok=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve():
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=DIST)); threading.Thread(target=s.serve_forever, daemon=True).start(); return s.server_address[1]
fails = []
def check(name, ok, info=''):
    print(('ok   ' if ok else 'FAIL ') + name, '' if info == '' else json.dumps(info)[:400], flush=True)
    if not ok: fails.append(name)
@contextlib.contextmanager
def game(size=(844, 390), pages=1, save=None, touch=True, init=''):
    with open('/tmp/ash.lock', 'w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX); port = serve()
        with sync_playwright() as p:
            b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
            c = b.new_context(viewport={'width': size[0], 'height': size[1]}, has_touch=touch, is_mobile=touch); errors = []
            s = {'gfx': 0, 'sound': False, **(save or {})}
            c.add_init_script("if(!localStorage.getItem('ash.republic.2'))localStorage.setItem('ash.republic.2'," + json.dumps(json.dumps(s)) + ");" + init)
            out = []
            for i in range(pages):
                g = c.new_page(); g.on('console', lambda m: errors.append(m.text) if m.type == 'error' and '404' not in m.text else None); g.on('pageerror', lambda e: errors.append(str(e)))
                g.goto(f'http://127.0.0.1:{port}/index.html'); g.wait_for_function("window.ASH && !document.getElementById('load')", timeout=240000); g.evaluate('ASH.auto=false'); out.append(g)
            try: yield out[0] if pages == 1 else out
            finally:
                check('no errors on the page', not errors, errors[:5]); b.close()
def sim(g, seconds, dt=1 / 30):
    "steps the rules without drawing"
    g.evaluate('([n,d])=>{for(let i=0;i<n&&ASH.s.running;i++)ASH.step(d)}', [round(seconds / dt), dt])
def shot(g, name): g.evaluate('ASH.draw()'); g.screenshot(path=f'{OUT}/{name}.png')
def done(): print('FAILED: ' + ', '.join(fails) if fails else 'all good'); sys.exit(bool(fails))
