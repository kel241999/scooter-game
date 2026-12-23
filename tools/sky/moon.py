"""Draws the face of the moon as seen from here: the dark seas where they really are, bright young craters with their rays,
and a few thousand smaller craters. usage: python3 moon.py   -> ../../art/moon.webp
Two grey pictures side by side: how bright the ground is | how high it is (for the shadows along the edge of the night side)."""
import os
import numpy as np
from PIL import Image
N = 352; rg = np.random.default_rng(1969); D = np.pi / 180
y, x = np.mgrid[0:N, 0:N]; x = (x + .5) / N * 2 - 1; y = 1 - (y + .5) / N * 2; r = np.hypot(x, y); z = np.sqrt(np.clip(1 - r * r, 0, 1)); P = np.stack([x, y, z], -1); inside = r < 1
vec = lambda lat, lon: np.array([np.cos(lat * D) * np.sin(lon * D), np.sin(lat * D), np.cos(lat * D) * np.cos(lon * D)])
ang = lambda c: np.arccos(np.clip(P @ c, -1, 1)) / D
def noise(f, seed):   # smooth noise on the sphere: a sum of plane waves in random directions
    q = np.random.default_rng(seed); s = np.zeros((N, N))
    for _ in range(26): k = q.normal(size=3); k = k / np.linalg.norm(k) * f * q.uniform(.6, 1.5); s += np.sin(P @ k + q.uniform(0, 6.28))
    return s / np.sqrt(13)
n1, n2, n3, n4 = noise(7, 1), noise(17, 2), noise(41, 3), noise(95, 4); fb = n1 * .5 + n2 * .28 + n3 * .15 + n4 * .08
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
SEAS = [(33, -16, 19.5), (28, 17.5, 11.5), (8.5, 31, 13.5), (16, 24, 7), (17, 59, 7.5), (-8, 51, 11), (-15, 35, 5.8), (-21, -17, 10.5), (-24, -39, 7), (-10, -23, 7), (18, -57, 20), (40, -58, 13), (0, -45, 14), (13, 3.6, 4.2), (2, 0, 3.4), (7, -31, 9), (-13, -45, 7), (45, -32, 6)]
sea = np.zeros((N, N))
for la, lo, R in SEAS: sea = np.maximum(sea, ss(1.22, .74, ang(vec(la, lo)) / R + fb * .30 + n3 * .05))
lat = np.arcsin(np.clip(y, -1, 1)) / D; lon = np.arctan2(x, z) / D; sea = np.maximum(sea, ss(1.2, .6, np.abs(lat - 56 - fb * 1.6) / 3.4) * ss(52, 40, np.abs(lon)))   # the cold sea, a long thin one
H = (n2 * .012 + n3 * .010) * (1 - sea * .85) + n4 * .0045 * (1 - sea * .8) - sea * .03; bright = np.zeros((N, N))
for i in range(2600):
    c = rg.normal(size=3); c[2] = abs(c[2]); c /= np.linalg.norm(c); R = min(5.2, .55 / np.sqrt(rg.uniform(.012, 1))); a = ang(c)
    k = int(np.clip((1 - c[1]) / 2 * N, 0, N - 1)), int(np.clip((c[0] + 1) / 2 * N, 0, N - 1))
    if sea[k] > .5 and rg.uniform() < .82: continue
    t = a / R; m = t < 2.2; dp = .036 * R ** .62 * rg.uniform(.4, 1); H[m] += (np.where(t < 1, (t * t - 1) * dp, 0) + dp * .5 * np.exp(-((t - 1) / .2) ** 2))[m]; bright += ss(1.5, .2, t) * rg.uniform(0, .05)
for la, lo, R, amp, ln, sd in [(-43, -11, 1.5, .62, 34, 3), (10, -20, 1.5, .5, 15, 5), (8, -38, .8, .42, 10, 7), (24, -47, .8, .6, 7, 9), (-9, 61, 1.4, .3, 9, 11), (16, 47, .7, .42, 7, 13), (62, 40, 1., .3, 13, 15), (-30, 60, 1., .25, 10, 17), (51, -9, 1.6, -.16, 3, 19)]:
    c = vec(la, lo); a = ang(c); u = np.cross(c, [0, 1, .01]); u /= np.linalg.norm(u); w = np.cross(u, c); th = np.arctan2(P @ w, P @ u); q = np.random.default_rng(sd); rays = np.zeros((N, N))
    for _ in range(15): t0 = q.uniform(-np.pi, np.pi); d = np.abs((th - t0 + np.pi) % (2 * np.pi) - np.pi); L = ln * q.uniform(.4, 1.9); rays += np.exp(-(d * np.maximum(a, 1) / (1.0 + a * .06)) ** 2 * 1.2) * np.exp(-a / L) * q.uniform(.4, 1)
    bright += amp * (ss(2.4, .4, a / R) + np.clip(rays, 0, 1.1) * .55 * (1 + n3 * .3)); t = a / R; H += np.where(t < 1, (t * t - 1) * .09, 0) + .045 * np.exp(-((t - 1) / .22) ** 2)
A = (.60 + fb * .05 + n3 * .022 + n4 * .014) * (1 - sea) + (.315 + n1 * .03 + n2 * .025 + n3 * .012) * sea + bright * .30; A = np.clip(A, .1, 1)
H = np.clip((H - H[inside].min()) / (np.percentile(H[inside], 99.9) - H[inside].min()), 0, 1); A[~inside] = .5; H[~inside] = .5
im = (np.concatenate([A, H], 1) * 255 + .5).astype(np.uint8); here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, '..', '..', 'art', 'moon.webp')
Image.fromarray(np.repeat(im[..., None], 3, 2)).save(out, 'WEBP', quality=78, method=6); print(out, im.shape, os.path.getsize(out), 'bytes')
