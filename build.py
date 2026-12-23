"""Joins src/ into one page, index.html, that runs on a phone with no install.
usage: python3 build.py [outfile]"""
import sys, os, base64
ORDER = ['core', 'tex', 'art', 'shaders', 'sky', 'gl', 'kit', 'city', 'nav', 'assets_cars', 'cars', 'assets_people', 'people', 'assets_dogs', 'dogs', 'scooter', 'models', 'rooms', 'tricks', 'player', 'traffic', 'peds', 'aim', 'combat', 'runnr', 'lick', 'life', 'audio', 'music', 'fx', 'hud', 'shift', 'places', 'living', 'story', 'main']
ART = ['boulevard', 'airborne', 'dealer', 'bluelights']   # pictures on the loading screen; the first is also the phone's wallpaper
here = os.path.dirname(os.path.abspath(__file__))
src = lambda n: open(os.path.join(here, 'src', n), encoding='utf-8').read()
page = src('page.html')
js = '\n'.join(src(f + '.js').rstrip() + '\n' for f in ORDER)
art = ':root{' + ''.join('--art%d:url(data:image/webp;base64,%s);' % (i, base64.b64encode(open(os.path.join(here, 'art', n + '.webp'), 'rb').read()).decode()) for i, n in enumerate(ART)) + '}'
page = page.replace('/*ART*/', art).replace('/*FONTS*/', src('fonts.css')).replace('/*CSS*/', src('style.css')).replace('/*JS*/', js)
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'index.html')
open(out, 'w', encoding='utf-8').write(page)
print(out, len(page), 'bytes')
