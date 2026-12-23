"""Packs the raw sheets from blast.cpp into the two pictures the game loads.
usage: python3 pack.py boom.rgba fire.rgba puff.rgba     -> ../../art/fx_boom.webp and fx_fire.webp

A frame holds four numbers per pixel: heat, light from above, light from the side, and how much it covers. Colour
compression would smear them into each other, so each one is stored as its own grey picture, two by two:
heat | light from above
side | cover
and the renderer puts them back together once, at start-up (sheets() in src/gl.js)."""
import os, sys
import numpy as np
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__)); art = os.path.join(here, '..', '..', 'art')
def sheet(f, cols, rows, w, h):
    a = np.fromfile(f, dtype=np.uint8).reshape(rows * cols, h, w, 4); im = np.zeros((rows * h, cols * w, 4), np.uint8)
    for i in range(rows * cols): im[(i // cols) * h:(i // cols + 1) * h, (i % cols) * w:(i % cols + 1) * w] = a[i]
    return im
def save(im, name, q):
    H, W = im.shape[:2]; g = np.zeros((2 * H, 2 * W), np.uint8)
    g[:H, :W] = im[..., 0]; g[:H, W:] = im[..., 1]; g[H:, :W] = im[..., 2]; g[H:, W:] = im[..., 3]
    out = os.path.join(art, name + '.webp'); Image.fromarray(np.repeat(g[..., None], 3, 2)).save(out, 'WEBP', quality=q, method=6); print(out, g.shape, os.path.getsize(out), 'bytes')
boom, fire, puff = sys.argv[1:4]
save(sheet(boom, 7, 7, 192, 192), 'fx_boom', 70)
save(np.concatenate([sheet(fire, 8, 4, 128, 192), sheet(puff, 8, 2, 128, 128)]), 'fx_fire', 72)
