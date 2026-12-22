"""Joins src/ into one page, index.html, that runs on a phone with no install.
usage: python3 build.py [outfile]"""
import sys, os
ORDER = ['core', 'tex', 'art', 'shaders', 'sky', 'gl', 'kit', 'city', 'assets_cars', 'cars', 'assets_people', 'people', 'assets_dogs', 'dogs', 'scooter', 'models', 'tricks', 'player', 'traffic', 'peds', 'combat', 'runnr', 'audio', 'fx', 'hud', 'main']
here = os.path.dirname(os.path.abspath(__file__))
src = lambda n: open(os.path.join(here, 'src', n), encoding='utf-8').read()
page = src('page.html')
js = '\n'.join(src(f + '.js').rstrip() + '\n' for f in ORDER)
page = page.replace('/*FONTS*/', src('fonts.css')).replace('/*CSS*/', src('style.css')).replace('/*JS*/', js)
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'index.html')
open(out, 'w', encoding='utf-8').write(page)
print(out, len(page), 'bytes')
