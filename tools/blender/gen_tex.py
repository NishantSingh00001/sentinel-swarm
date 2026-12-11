# Procedural fabric textures for Jason (PIL + numpy, no external assets).
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
random.seed(11); np.random.seed(11)
N = 1024
def noise(scale, amp):
    a = np.random.rand(N // scale + 2, N // scale + 2)
    im = Image.fromarray((a * 255).astype('uint8')).resize((N, N), Image.BICUBIC)
    return (np.asarray(im, dtype=np.float32) / 255 - 0.5) * amp
def fabric(base, amp=0.10, weave=0.04):
    img = np.zeros((N, N, 3), np.float32) + np.array(base, np.float32)
    n = noise(64, amp) + noise(16, amp * 0.6) + noise(4, amp * 0.4)
    yy, xx = np.mgrid[0:N, 0:N]; w = (np.sin(xx * 1.8) * np.sin(yy * 1.8)) * weave
    return np.clip(img + (n + w)[..., None], 0, 1)
def save(a, name): Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).save(name)
def palm(d, x, y, h, col):
    top = (x + random.uniform(-h * .12, h * .12), y - h)
    pts = []
    for t in np.linspace(0, 1, 14):
        pts.append((x + (top[0] - x) * t + math.sin(t * 2.2) * h * 0.05, y + (top[1] - y) * t))
    d.line(pts, fill=col, width=max(3, int(h * 0.035)))
    for k in range(9):
        a = -math.pi / 2 + (k - 4) * 0.52 + random.uniform(-0.1, 0.1); L = h * random.uniform(0.34, 0.46)
        cx, cy = top; poly = []
        for t in np.linspace(0, 1, 10):
            px = cx + math.cos(a) * L * t; py = cy + math.sin(a) * L * t + (t ** 2) * L * 0.55
            poly.append((px, py))
        wid = h * 0.045
        left = [(px, py - wid * math.sin(math.pi * i / 9)) for i, (px, py) in enumerate(poly)]
        right = [(px, py + wid * math.sin(math.pi * i / 9)) for i, (px, py) in reversed(list(enumerate(poly)))]
        d.polygon(left + right, fill=col)
# shirt: charcoal with tan palm trees and a faded sunset glow at the lower edge
sh = fabric((0.085, 0.085, 0.095), 0.05)
pm = Image.new('L', (N, N), 0); d = ImageDraw.Draw(pm)
for _ in range(34):
    palm(d, random.randint(-20, N + 20), random.randint(180, N + 160), random.randint(150, 330), 255)
pm = pm.filter(ImageFilter.GaussianBlur(0.8)); m = np.asarray(pm, np.float32)[..., None] / 255
tan = np.array((0.62, 0.52, 0.40), np.float32)
sh = sh * (1 - m * 0.85) + (tan * (0.75 + 0.25 * np.random.rand(N, N, 1))) * m * 0.85
yy = np.linspace(0, 1, N)[:, None, None]; glow = np.clip((yy - 0.78) * 4, 0, 1) * np.array((0.28, 0.12, 0.2), np.float32); sh = sh + glow * (1 - m) * 0.6
save(sh * (0.9 + noise(8, 0.12)[..., None]), 'tex/shirt_palm.png')
# tank top: dirty off-white
tk = fabric((0.62, 0.58, 0.50), 0.10); save(tk - np.clip(noise(32, 0.25)[..., None], 0, 1) * 0.5, 'tex/tank.png')
# cargo pants: worn olive-brown with scratches
pa = fabric((0.20, 0.17, 0.11), 0.09)
sc = Image.new('L', (N, N), 0); d = ImageDraw.Draw(sc)
for _ in range(260):
    x, y = random.randint(0, N), random.randint(0, N); a = random.uniform(-0.6, 0.6) + math.pi / 2; L = random.randint(20, 90)
    d.line((x, y, x + math.cos(a) * L, y + math.sin(a) * L), fill=random.randint(80, 200), width=1)
sc = np.asarray(sc.filter(ImageFilter.GaussianBlur(0.7)), np.float32)[..., None] / 255
save(pa + sc * np.array((0.18, 0.15, 0.10), np.float32) + noise(64, 0.2)[..., None] * 0.2, 'tex/pants.png')
print('textures ok')
