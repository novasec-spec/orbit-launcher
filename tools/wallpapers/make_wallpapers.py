"""Renders Orbit's scenic wallpapers into assets/wallpapers/.

Everything is drawn from code (no photos), so the images are Orbit's own.
Run:  python3 tools/wallpapers/make_wallpapers.py
Needs numpy and Pillow. Output is 1296 x 2400 (wider than a phone so the
home screen can slide the wallpaper a little as you change pages), plus
small thumbnails for the settings picker.
"""
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 1296, 2400
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'wallpapers')


# ---------- helpers ----------

def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], dtype=np.float32)


def vgrad(stops, h=H, w=W):
    """Vertical gradient. stops = [(pos 0..1, '#hex'), ...]."""
    ys = np.linspace(0, 1, h, dtype=np.float32)
    out = np.zeros((h, 3), np.float32)
    pos = [p for p, _ in stops]
    cols = [hexc(c) for _, c in stops]
    for ch in range(3):
        out[:, ch] = np.interp(ys, pos, [c[ch] for c in cols])
    return np.repeat(out[:, None, :], w, axis=1)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def noise1d(n, scale, rng, octaves=5, persistence=0.5):
    """Fractal value noise, n samples, base feature size `scale` samples."""
    out = np.zeros(n, np.float32)
    amp, total = 1.0, 0.0
    s = scale
    for _ in range(octaves):
        pts = rng.random(int(n / s) + 3).astype(np.float32)
        x = np.arange(n) / s
        i = np.floor(x).astype(int)
        f = x - i
        f = f * f * (3 - 2 * f)
        out += amp * (pts[i] * (1 - f) + pts[i + 1] * f)
        total += amp
        amp *= persistence
        s = max(1.5, s / 2)
    return out / total


def noise2d(h, w, scale, rng, octaves=5, persistence=0.5):
    """Fractal value noise image in 0..1 using bicubic upsampling."""
    out = np.zeros((h, w), np.float32)
    amp, total = 1.0, 0.0
    s = scale
    for _ in range(octaves):
        gh, gw = max(2, int(h / s) + 2), max(2, int(w / s) + 2)
        g = (rng.random((gh, gw)) * 255).astype(np.uint8)
        im = Image.fromarray(g).resize((w, h), Image.BICUBIC)
        out += amp * np.asarray(im, np.float32) / 255
        total += amp
        amp *= persistence
        s = max(2, s / 2)
    return out / total


def blend(img, color, mask):
    m = mask[..., None] if mask.ndim == 2 else mask
    return img * (1 - m) + color * m


def add(img, color, mask):
    m = mask[..., None] if mask.ndim == 2 else mask
    return img + color * m


def profile_mask(top, h=H, soft=1.2):
    """Mask that is 1 below the curve top[x] (pixel rows), antialiased."""
    ys = np.arange(h, dtype=np.float32)[:, None]
    return smoothstep(-soft, soft, ys - top[None, :])


def radial(cx, cy, r, h=H, w=W, power=2.0):
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt((xs - cx) ** 2 + (ys - cy) ** 2) / r
    return np.clip(1 - d, 0, 1) ** power


def glow(cx, cy, r, h=H, w=W):
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    d2 = ((xs - cx) ** 2 + (ys - cy) ** 2) / (r * r)
    return np.exp(-d2)


def stars(rng, count, y_max=H, h=H, w=W, big=0.02):
    layer = np.zeros((h, w), np.float32)
    ys = (rng.random(count) ** 1.6 * y_max).astype(int)
    xs = (rng.random(count) * w).astype(int)
    b = rng.random(count) ** 3
    layer[np.clip(ys, 0, h - 1), np.clip(xs, 0, w - 1)] = 0.35 + 0.65 * b
    im = Image.fromarray((layer * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
    soft = np.asarray(im, np.float32) / 255 * 2.2
    out = np.maximum(layer, soft)
    nb = int(count * big)
    for i in range(nb):
        x, y = rng.random() * w, rng.random() ** 1.5 * y_max
        out += glow(x, y, 2.5 + rng.random() * 3, h, w) * 0.8
    return np.clip(out, 0, 1.2)


def ridge(rng, base, amp, scale, octaves=6, w=W, sharp=False):
    n = noise1d(w, scale, rng, octaves)
    if sharp:
        n = 1 - np.abs(n * 2 - 1)  # ridged peaks
    return base - amp * n


def finish(img, rng, grain=0.012, vignette=0.22):
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.sqrt(((xs - W / 2) / (W * 0.75)) ** 2 + ((ys - H / 2) / (H * 0.62)) ** 2)
    img = img * (1 - vignette * smoothstep(0.55, 1.25, d))[..., None]
    img = img + (rng.random((H, W, 1)).astype(np.float32) - 0.5) * grain * 2
    return np.clip(img, 0, 1)


def save(name, img):
    os.makedirs(OUT, exist_ok=True)
    im = Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8))
    im.save(os.path.join(OUT, f'{name}.jpg'), quality=86, optimize=True, progressive=True)
    th = im.resize((174, 322), Image.LANCZOS)
    th.save(os.path.join(OUT, f'{name}-thumb.jpg'), quality=84, optimize=True)
    print('wrote', name)


# ---------- scenes ----------

def savanna():
    rng = np.random.default_rng(11)
    hz = H * 0.66
    img = vgrad([(0, '#1B1340'), (0.22, '#4A2367'), (0.42, '#B8406B'), (0.56, '#F2814A'), (0.64, '#FFC46B'), (0.66, '#FFE3A1'), (1, '#FFE3A1')])
    sun_x, sun_y = W * 0.38, hz - 70
    img = add(img, hexc('#FFB36B'), glow(sun_x, sun_y, 520) * 0.55)
    img = add(img, hexc('#FFF2C8'), glow(sun_x, sun_y, 160) * 0.8)
    disc = smoothstep(1.0, 0.96, np.sqrt(((np.mgrid[0:H, 0:W][1] - sun_x) ** 2 + (np.mgrid[0:H, 0:W][0] - sun_y) ** 2)) / 120)
    img = blend(img, hexc('#FFF6DC'), disc * 0.95)
    # thin clouds across the sun
    cl = noise2d(H, W, 260, rng, 5)
    band = smoothstep(0.52, 0.7, cl) * np.exp(-((np.arange(H)[:, None] - H * 0.5) / 180) ** 2)
    img = blend(img, hexc('#6A2457'), band * 0.55)
    # distant mountain
    xs = np.arange(W, dtype=np.float32)
    mtn = hz - 230 * np.clip(1 - np.abs(xs - W * 0.78) / 520, 0, 1) ** 1.4 - noise1d(W, 90, rng, 4) * 30
    img = blend(img, hexc('#B0506A'), profile_mask(mtn) * 0.55)
    snow = profile_mask(mtn) * (np.arange(H)[:, None] < hz - 175) * 0.5
    img = blend(img, hexc('#F7B79A'), snow)
    # far tree line
    far = hz - 12 - noise1d(W, 18, rng, 4) * 26
    img = blend(img, hexc('#5A2A3C'), profile_mask(far))
    # ground
    ground = vgrad([(0, '#2A1220'), (0.66, '#2A1220'), (0.8, '#1A0B15'), (1, '#0B0509')])
    grass = hz + 8 - noise1d(W, 6, rng, 3) * 14
    img = blend(img, ground, profile_mask(grass))
    # acacia tree, drawn at 2x for smooth edges
    S = 2
    m = Image.new('L', (W * S, H * S), 0)
    d = ImageDraw.Draw(m)
    tx, ty = W * 0.7 * S, hz * S + 20
    d.polygon([(tx - 26, ty), (tx + 26, ty), (tx + 10, ty - 420), (tx - 8, ty - 420)], fill=255)
    for (dx, dy, wdt) in [(-260, -640, 22), (220, -660, 22), (-60, -720, 18), (90, -700, 16), (-380, -600, 14), (330, -610, 14)]:
        d.line([(tx, ty - 380), (tx + dx, ty + dy)], fill=255, width=wdt)
    for _ in range(170):
        cx = tx + (rng.random() - 0.5) * 900
        spread = 1 - abs(cx - tx) / 520
        cy = ty - 690 + (rng.random() - 0.5) * 90 * max(0.3, spread) + (1 - spread) * 60
        rx, ry = 60 + rng.random() * 90, 18 + rng.random() * 26
        d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)
    m = m.resize((W, H), Image.LANCZOS)
    img = blend(img, hexc('#12060C'), np.asarray(m, np.float32) / 255)
    # birds
    d2 = Image.new('L', (W, H), 0)
    dd = ImageDraw.Draw(d2)
    for (bx, by, s) in [(300, 980, 16), (345, 1010, 12), (380, 965, 10), (240, 1040, 9)]:
        dd.line([(bx - s, by - s * 0.4), (bx, by), (bx + s, by - s * 0.5)], fill=255, width=3)
    img = blend(img, hexc('#2A1020'), np.asarray(d2, np.float32) / 255 * 0.85)
    save('savanna', finish(img, rng))


def peaks():
    rng = np.random.default_rng(4)
    img = vgrad([(0, '#1C2B5A'), (0.3, '#4B5C9A'), (0.5, '#C98AA8'), (0.62, '#F6B69A'), (0.7, '#FFD6B0'), (1, '#FFD6B0')])
    img = add(img, hexc('#FFC9A0'), glow(W * 0.62, H * 0.6, 640) * 0.45)
    st = stars(rng, 260, y_max=H * 0.35) * (1 - smoothstep(0, H * 0.4, np.arange(H)[:, None]))
    img = add(img, hexc('#FFFFFF'), st * 0.8)
    layers = [
        (H * 0.60, 420, 700, '#7D6A9C', True),
        (H * 0.66, 320, 560, '#5E4E86', True),
        (H * 0.73, 260, 420, '#43386B', False),
        (H * 0.81, 220, 240, '#2C2550', False),
        (H * 0.90, 160, 200, '#1A1634', False),
    ]
    haze = hexc('#F2B7A6')
    for i, (base, amp, scale, col, sharp) in enumerate(layers):
        top = ridge(rng, base, amp, scale, 5, sharp=sharp)
        m = profile_mask(top)
        ys = np.arange(H, dtype=np.float32)[:, None]
        depth = 1 - i / len(layers)
        c = hexc(col)
        shade = np.repeat((c[None, None, :] * (1 - 0.25 * smoothstep(base - amp, base + 700, ys))[..., None]), W, axis=1)
        mix = np.repeat(((0.55 * depth) * (1 - smoothstep(base - amp, base + 420, ys)))[..., None], W, axis=1)
        fill = shade * (1 - mix) + haze * mix
        img = blend(img, fill, m)
        # mist band above the next layer
        mist = noise2d(H, W, 220, rng, 4)
        band = np.exp(-((ys - (base + 40)) / 70) ** 2) * smoothstep(0.35, 0.75, mist)
        img = blend(img, haze, band * 0.35 * depth)
    save('peaks', finish(img, rng))


def aurora_lake():
    rng = np.random.default_rng(23)
    hz = int(H * 0.62)
    img = vgrad([(0, '#030714'), (0.4, '#06142A'), (0.62, '#0C2A3A'), (1, '#020509')])
    img = add(img, hexc('#FFFFFF'), stars(rng, 900, y_max=hz) * 0.9)
    ys = np.arange(H, dtype=np.float32)[:, None]
    xs = np.arange(W, dtype=np.float32)
    aur = np.zeros((H, W), np.float32)
    hue = np.zeros((H, W), np.float32)
    for k, (base, amp, strength) in enumerate([(H * 0.36, 260, 1.0), (H * 0.26, 200, 0.55)]):
        curve = base + (noise1d(W, 380, rng, 4) - 0.5) * amp * 2 + np.sin(xs / W * math.pi * 2.2 + k) * 90
        streak = 0.55 + 0.45 * noise1d(W, 14, rng, 3) ** 1.2
        d = ys - curve[None, :]
        below = np.exp(-(np.maximum(d, 0) / 26) ** 2)
        above = np.exp(-(np.maximum(-d, 0) / 170) ** 1.3) * (d < 0)
        a = (below * (d >= 0) + above) * streak[None, :] * strength
        aur += a
        hue = np.maximum(hue, np.clip(-d / 520, 0, 1) * (a > 0.05))
    aur = np.clip(aur, 0, 1.4) * (1 - smoothstep(hz - 260, hz, ys))
    green, violet = hexc('#3DFFA8'), hexc('#B45CFF')
    col = green[None, None, :] * (1 - hue[..., None]) + violet[None, None, :] * hue[..., None]
    img = img + col * aur[..., None] * 0.5
    img = add(img, hexc('#3DFFA8'), glow(W * 0.5, H * 0.38, 700) * 0.06)
    # mountains on the far shore
    top = ridge(rng, hz, 330, 420, 7, sharp=True)
    top = np.minimum(top, hz)
    m = profile_mask(top)
    img = blend(img, vgrad([(0, '#050B14'), (0.5, '#0A1622'), (1, '#050B14')]), m * (ys < hz))
    # snow rim catching the aurora
    rim = np.exp(-((ys - top[None, :] - 6) / 7) ** 2) * (ys < hz)
    img = add(img, hexc('#5FE0B8'), rim * 0.18)
    # lake: reflect everything above the horizon, rippled and darker
    above = img[: hz][::-1]
    n = H - hz
    refl = np.zeros((n, W, 3), np.float32)
    rip = noise2d(n, W, 40, rng, 3)
    for y in range(n):
        shift = int((rip[y, 0] - 0.5) * 18 * (1 + y / n * 2))
        row = above[min(y, hz - 1)]
        refl[y] = np.roll(row, shift, axis=0)
    fade = np.linspace(0.62, 0.25, n, dtype=np.float32)[:, None, None]
    streaks = (0.85 + 0.3 * noise2d(n, W, 3, rng, 2)[..., None])
    img[hz:] = refl * fade * streaks + hexc('#020509') * (1 - fade)
    img[hz - 1: hz + 2] *= 0.6
    save('aurora-lake', finish(img, rng, vignette=0.3))


def lagoon():
    rng = np.random.default_rng(5)
    hz = int(H * 0.5)
    img = vgrad([(0, '#2C7BD6'), (0.3, '#5BA8EC'), (0.5, '#BFE4FA'), (1, '#BFE4FA')])
    ys = np.arange(H, dtype=np.float32)[:, None]
    sun_x, sun_y = W * 0.7, H * 0.2
    img = add(img, hexc('#FFF7DA'), glow(sun_x, sun_y, 300) * 0.55)
    img = blend(img, hexc('#FFFDF2'), smoothstep(110, 100, np.sqrt((np.mgrid[0:H, 0:W][1] - sun_x) ** 2 + (np.mgrid[0:H, 0:W][0] - sun_y) ** 2)))
    c = noise2d(H, W, 300, rng, 6)
    stretch = Image.fromarray((c * 255).astype(np.uint8)).resize((W, H // 2)).resize((W, H))
    c = np.asarray(stretch, np.float32) / 255
    cloud = smoothstep(0.5, 0.72, c) * smoothstep(hz, hz - 500, ys) * (ys < hz)
    shade = smoothstep(0.55, 0.85, c)
    img = blend(img, hexc('#FFFFFF') * (1 - 0.14 * shade[..., None]), cloud * 0.92)
    # sea
    sea = vgrad([(0, '#0B4F8C'), (0.5, '#0B4F8C'), (0.6, '#0E78A8'), (0.8, '#14B3C4'), (1, '#5FE3D6')])
    wav = noise2d(H, W, 30, rng, 4)
    wav = np.asarray(Image.fromarray((wav * 255).astype(np.uint8)).resize((W, H // 4)).resize((W, H)), np.float32) / 255
    sea = sea * (0.9 + 0.2 * wav[..., None])
    img = np.where((ys >= hz)[..., None], sea, img)
    # sun glitter
    glit = (rng.random((H, W)) > 0.993).astype(np.float32) * np.exp(-((np.arange(W)[None, :] - sun_x) / (60 + (ys - hz) * 0.35)) ** 2)
    glit = np.asarray(Image.fromarray((glit * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255 * 3
    img = add(img, hexc('#FFFFFF'), glit * (ys > hz))
    img = add(img, hexc('#FFFFFF'), np.exp(-((ys - hz) / 6) ** 2) * 0.25)
    # sand bar at the bottom
    xs = np.arange(W, dtype=np.float32)
    shore = H * 0.86 + np.sin(xs / W * math.pi * 1.4 + 0.6) * 90 + noise1d(W, 60, rng, 4) * 30
    foam = np.exp(-((ys - shore[None, :] + 8) / 10) ** 2) * (0.6 + 0.4 * noise2d(H, W, 8, rng, 2))
    img = add(img, hexc('#FFFFFF'), foam * 0.7)
    sand = vgrad([(0, '#F3E2BF'), (0.9, '#F3E2BF'), (1, '#D9BF93')])
    img = blend(img, sand * (0.94 + 0.08 * noise2d(H, W, 4, rng, 2)[..., None]), profile_mask(shore, soft=3))
    save('lagoon', finish(img, rng, vignette=0.15))


def dunes():
    rng = np.random.default_rng(9)
    img = vgrad([(0, '#5E8FB5'), (0.3, '#A9C6D6'), (0.45, '#F1D6B8'), (1, '#F1D6B8')])
    img = add(img, hexc('#FFE7C2'), glow(W * 0.2, H * 0.42, 600) * 0.5)
    ys = np.arange(H, dtype=np.float32)[:, None]
    xs = np.arange(W, dtype=np.float32)
    layers = [
        (H * 0.47, 120, '#E8B98A', '#B9805A'),
        (H * 0.56, 200, '#E7A872', '#A5643E'),
        (H * 0.68, 260, '#DE9258', '#8C4C2B'),
        (H * 0.82, 320, '#CF7A42', '#6E361C'),
    ]
    for i, (base, amp, lit, dark) in enumerate(layers):
        ph = rng.random() * 6
        crest_x = W * (0.25 + 0.5 * rng.random())
        top = base - amp * (0.55 + 0.45 * np.cos((xs - crest_x) / W * math.pi * (1.1 + i * 0.3) + ph)) - noise1d(W, 200, rng, 4) * 40
        m = profile_mask(top)
        smooth = np.convolve(np.pad(top, 60, mode='edge'), np.ones(121) / 121, mode='same')[60:-60]
        slope = np.gradient(smooth)
        lit_side = smoothstep(0.9, -0.9, slope)  # rising toward the left sun
        L, D = hexc(lit), hexc(dark)
        shade = L[None, :] * lit_side[:, None] + D[None, :] * (1 - lit_side[:, None])
        fill = np.repeat(shade[None, :, :], H, axis=0)
        depth = smoothstep(0, 700, ys - top[None, :])[..., None]
        fill = fill * (1 - 0.25 * depth)
        ripples = 0.985 + 0.025 * np.sin(ys * 0.18 + xs[None, :] * 0.02 + noise2d(H, W, 400, rng, 2) * 12)
        fill = fill * ripples[..., None]
        crest = np.exp(-((ys - top[None, :]) / 3) ** 2) * lit_side[None, :]
        img = blend(img, fill, m)
        img = add(img, hexc('#FFE3C0'), crest * 0.35)
        haze = (1 - i / len(layers)) * 0.35
        img = blend(img, hexc('#F1D6B8'), m * haze * (1 - smoothstep(0, 300, ys - top[None, :])))
    save('dunes', finish(img, rng, vignette=0.18))


def nebula():
    rng = np.random.default_rng(31)
    img = vgrad([(0, '#05030F'), (0.5, '#0A0620'), (1, '#04020B')])
    n1 = noise2d(H, W, 520, rng, 7, 0.55)
    n2 = noise2d(H, W, 300, rng, 6, 0.55)
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
    band = np.exp(-(((xs - W * 0.5) * 0.8 + (ys - H * 0.48) * 0.55) / 520) ** 2)
    dens = smoothstep(0.42, 0.78, n1) * band
    img = add(img, hexc('#C2309A'), dens * 0.75)
    img = add(img, hexc('#2D6BFF'), smoothstep(0.45, 0.8, n2) * band * 0.6)
    img = add(img, hexc('#FF9E5E'), smoothstep(0.66, 0.85, n1 * n2 * 1.6) * band * 0.5)
    dust = smoothstep(0.55, 0.7, noise2d(H, W, 90, rng, 5)) * band
    img = img * (1 - dust[..., None] * 0.55)
    img = add(img, hexc('#FFFFFF'), stars(rng, 2200, y_max=H, big=0.01) * 0.85)
    for (x, y) in [(W * 0.66, H * 0.4), (W * 0.3, H * 0.62)]:
        img = add(img, hexc('#E9F0FF'), glow(x, y, 7) * 1.0 + glow(x, y, 40) * 0.25)
        spike = np.exp(-((ys - y) / 1.6) ** 2) * np.exp(-np.abs(xs - x) / 90) + np.exp(-((xs - x) / 1.6) ** 2) * np.exp(-np.abs(ys - y) / 90)
        img = add(img, hexc('#E9F0FF'), spike * 0.5)
    save('nebula', finish(img, rng, vignette=0.28))


def liquid():
    rng = np.random.default_rng(42)
    img = vgrad([(0, '#0A0B1E'), (1, '#05050E')])
    blobs = [
        (0.2, 0.18, 620, '#FF4D8D'), (0.85, 0.28, 560, '#7A5CFF'), (0.45, 0.5, 700, '#00C2FF'),
        (0.1, 0.75, 600, '#FF8A3D'), (0.8, 0.82, 640, '#2EE6A6'), (0.55, 0.95, 520, '#B03CFF'),
    ]
    for (x, y, r, c) in blobs:
        img = add(img, hexc(c), glow(W * x, H * y, r) * 0.85)
    # wrap colours in flowing glossy ribbons
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
    warp = noise2d(H, W, 600, rng, 3)
    for k in range(3):
        phase = (xs / W * 2.4 + ys / H * 1.3 + warp * 2.2 + k * 0.7) * math.pi
        rib = (0.5 + 0.5 * np.sin(phase)) ** 18
        img = add(img, hexc('#FFFFFF'), rib * (0.12 - k * 0.03))
        img = img * (1 - 0.18 * ((0.5 + 0.5 * np.sin(phase + 0.4)) ** 10))[..., None]
    img = np.clip(img, 0, 1)
    img = 1 - (1 - img) ** 1.15  # a little richer
    save('liquid', finish(img, rng, grain=0.016, vignette=0.2))


def pines():
    rng = np.random.default_rng(17)
    img = vgrad([(0, '#9DB7C9'), (0.35, '#D5DFE2'), (0.55, '#EDE6D6'), (1, '#EDE6D6')])
    sun_x, sun_y = W * 0.78, H * 0.22
    img = add(img, hexc('#FFE9B8'), glow(sun_x, sun_y, 420) * 0.2)
    img = add(img, hexc('#FFFBEA'), glow(sun_x, sun_y, 70) * 0.5)
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
    ang = np.arctan2(ys - sun_y, xs - sun_x)
    rays = noise1d(2048, 40, rng, 3)[((ang + math.pi) / (2 * math.pi) * 2047).astype(int)]
    rays = smoothstep(0.55, 0.8, rays) * np.exp(-np.sqrt((xs - sun_x) ** 2 + (ys - sun_y) ** 2) / 1300)
    img = add(img, hexc('#FFF2D0'), rays * 0.07)
    layers = [(H * 0.5, '#8FA6A8', 90, 150), (H * 0.58, '#6E8A88', 110, 170), (H * 0.67, '#4C6A66', 140, 190), (H * 0.78, '#2E4844', 170, 220), (H * 0.9, '#14261F', 230, 260)]
    col_x = np.arange(W, dtype=np.float32)
    for i, (base, col, th, spacing) in enumerate(layers):
        ground = base - noise1d(W, 400, rng, 5) * 120
        top = ground.copy()
        x = -rng.random() * spacing * 0.5
        sc = 0.6 + i * 0.35
        while x < W + 60:
            tw = (34 + rng.random() * 30) * sc
            h = th * (0.7 + rng.random() * 0.6) * sc
            gx = int(np.clip(x, 0, W - 1))
            lo, hi = int(max(0, x - tw)), int(min(W, x + tw))
            if hi > lo:
                seg = col_x[lo:hi]
                rel = np.abs(seg - x) / tw
                # jagged pine edge: zig-zag tiers
                tiers = 1 - rel - 0.12 * (np.sin(rel * 40) > 0)
                t = ground[gx] - h * np.clip(tiers, 0, 1)
                top[lo:hi] = np.minimum(top[lo:hi], np.where(tiers > 0, t, top[lo:hi]))
            x += spacing * (0.35 + rng.random() * 0.5) * sc
        m = profile_mask(top)
        img = blend(img, hexc(col), m)
        fog = np.exp(-((ys - (ground[None, :] + 30)) / 90) ** 2)
        img = blend(img, hexc('#EDE6D6'), fog * (0.55 - i * 0.08))
    save('pines', finish(img, rng, vignette=0.2))


SCENES = {
    'savanna': savanna,
    'peaks': peaks,
    'aurora-lake': aurora_lake,
    'lagoon': lagoon,
    'dunes': dunes,
    'nebula': nebula,
    'liquid': liquid,
    'pines': pines,
}

if __name__ == '__main__':
    names = sys.argv[1:] or list(SCENES)
    for n in names:
        SCENES[n]()
