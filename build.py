"""Joins src/ into one page, index.html, that runs on a phone with no install.
usage: python3 build.py [outfile]"""
import sys, os
ORDER = ['core', 'tex', 'detail', 'gl', 'city', 'body', 'models', 'anim', 'fx', 'tricks', 'player', 'traffic', 'peds', 'combat', 'runnr', 'audio', 'hud', 'shift', 'places', 'living', 'story', 'main']
here = os.path.dirname(os.path.abspath(__file__))
src = lambda n: open(os.path.join(here, 'src', n), encoding='utf-8').read()
page = src('page.html')
js = '\n'.join(src(f + '.js').rstrip() + '\n' for f in ORDER)
page = page.replace('/*CSS*/', src('style.css')).replace('/*JS*/', js)
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'index.html')
open(out, 'w', encoding='utf-8').write(page)
print(out, len(page), 'bytes')
