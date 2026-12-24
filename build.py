"""Joins src/ into one page, index.html, that runs on a phone with no install.
usage: python3 build.py [outfile]"""
import sys, os, base64
ORDER = ['core', 'tex', 'art', 'goods', 'shaders', 'passes', 'marks', 'sky', 'fwd', 'gl', 'kit', 'city', 'nav', 'assets_cars', 'wheels', 'cars', 'assets_people', 'ragdoll', 'vest', 'people', 'assets_dogs', 'dogs', 'scooter', 'models', 'rooms', 'tricks', 'player', 'traffic', 'peds', 'aim', 'boom', 'combat', 'runnr', 'lick', 'life', 'audio', 'music', 'assets_voice', 'voice', 'fx', 'hud', 'shift', 'inside', 'places', 'living', 'mission', 'chapters', 'main']
ART = ['boulevard', 'airborne', 'dealer', 'bluelights']   # pictures on the loading screen; the first is also the phone's wallpaper
FX = ['boom', 'fire']   # simulated explosions, fire and smoke, frame by frame (tools/fx)
here = os.path.dirname(os.path.abspath(__file__))
src = lambda n: open(os.path.join(here, 'src', n), encoding='utf-8').read()
b64 = lambda n: 'data:image/webp;base64,' + base64.b64encode(open(os.path.join(here, 'art', n + '.webp'), 'rb').read()).decode()
page = src('page.html')
js = 'window.FXSHEET={moon:"' + b64('moon') + '",rooms:"' + b64('rooms') + '",' + ','.join(n + ':"' + b64('fx_' + n) + '"' for n in FX) + '};\n' + '\n'.join(src(f + '.js').rstrip() + '\n' for f in ORDER)
art = ':root{' + ''.join('--art%d:url(%s);' % (i, b64(n)) for i, n in enumerate(ART)) + '}'
page = page.replace('/*ART*/', art).replace('/*FONTS*/', src('fonts.css')).replace('/*CSS*/', src('style.css')).replace('/*JS*/', js)
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'index.html')
open(out, 'w', encoding='utf-8').write(page)
print(out, len(page), 'bytes')
