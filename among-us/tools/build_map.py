#!/usr/bin/env python3
"""Reconstrói o mapa The Skeld com os gráficos reais das salas.

Cada sala é recortada do atlas original e posicionada na geometria correta do
minimapa (Gui/map-sharedassets0.assets-125.png), com escala uniforme (cover) e
recorte pela forma da sala — sem distorção. A colisão (walkmask.png) vem da
mesma geometria do minimapa, então gráficos e colisão ficam alinhados.

Uso: python3 build_map.py /caminho/among-us-assets-main ../assets
Requer: pillow, numpy, scipy.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

SCALE = 3
W, H = 980, 561
MR = "Maps/Storage/Admin_Comms_Elec_Engine_Halls_Shields_Storage-sharedassets0.assets-150.png"

ROOM_CENTERS = {
    "Reactor": (38, 265), "Upper Engine": (148, 130), "Lower Engine": (148, 415),
    "Security": (240, 262), "MedBay": (350, 220), "Electrical": (360, 372),
    "Cafeteria": (525, 128), "Weapons": (755, 112), "Admin": (675, 230),
    "Navigation": (935, 252), "Shields": (755, 432), "Communications": (630, 505),
    "Storage": (490, 445), "O2": (642, 342),
}
SRC = {
    "Cafeteria": ("Maps/Cafeteria/Cafeteria-sharedassets0.assets-210.png", (75, 75, 950, 950)),
    "MedBay": ("Maps/MedBay-sharedassets0.assets-110.png", (5, 5, 295, 515)),
    "Navigation": (MR, (1650, 1450, 1930, 1730)),
    "Weapons": ("Maps/Weapons-sharedassets0.assets-201.png", (150, 75, 585, 535)),
    "Upper Engine": ("Maps/Engine-sharedassets0.assets-147.png", (10, 30, 420, 490)),
    "Lower Engine": (MR, (255, 1180, 640, 1560)),
    "Reactor": (MR, (55, 780, 235, 1290)),
    "Security": (MR, (185, 880, 330, 1120)),
    "Electrical": (MR, (388, 30, 716, 536)),
    "Admin": (MR, (905, 1185, 1285, 1560)),
    "Storage": (MR, (1300, 1060, 1700, 1450)),
    "Shields": (MR, (30, 1560, 500, 1872)),
    "Communications": (MR, (1285, 1555, 1620, 1810)),
}


def up(mask):
    return np.kron(mask.astype(np.uint8), np.ones((SCALE, SCALE), np.uint8))


def metal_tile(size=96):
    """Textura procedural de piso metálico para corredores."""
    t = np.zeros((size, size, 3), np.float32)
    t[:] = (74, 82, 100)
    noise = np.random.default_rng(7).normal(0, 4, (size, size, 1))
    t += noise
    # painéis
    for i in range(0, size, 32):
        t[i:i+1, :] += 14
        t[:, i:i+1] += 14
    return np.clip(t, 0, 255).astype(np.uint8)


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else "/tmp/auassets/among-us-assets-main"
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), "..", "assets")
    os.makedirs(out, exist_ok=True)
    cache = {}

    def getimg(p):
        if p not in cache:
            cache[p] = Image.open(os.path.join(src, p)).convert("RGBA")
        return cache[p]

    m = np.array(getimg("Gui/map-sharedassets0.assets-125.png")).astype(int)
    r, g, b, a = m[:, :, 0], m[:, :, 1], m[:, :, 2], m[:, :, 3]
    room = (a > 0) & (r > 150) & (g < 110) & (b < 110)
    corr = (a > 0) & (r > 150) & (g >= 110)
    wall = (a > 0) & (r > 180) & (g > 180) & (b > 180)
    other = (a > 0) & ~room & ~corr & ~wall
    lab, n = ndimage.label(room)

    WW, WH = W * SCALE, H * SCALE
    base = np.zeros((WH, WW, 4), np.uint8)
    base[up(corr) > 0] = [74, 82, 100, 255]
    base[up(room) > 0] = [40, 46, 60, 255]
    base[up(wall) > 0] = [156, 168, 190, 255]
    base[up(other) > 0] = [110, 120, 140, 255]
    world = Image.fromarray(base)

    # textura de corredor
    tile = Image.fromarray(metal_tile()).convert("RGBA")
    corr_mask = Image.fromarray(up(corr) * 255)
    tex = Image.new("RGBA", (WW, WH), (0, 0, 0, 0))
    for x in range(0, WW, tile.width):
        for y in range(0, WH, tile.height):
            tex.alpha_composite(tile, (x, y))
    ta = np.array(tex)
    ta[:, :, 3] = np.minimum(ta[:, :, 3], np.array(corr_mask))
    world = Image.alpha_composite(world, Image.fromarray(ta))

    # luzes suaves nos corredores
    glow = Image.new("RGBA", (WW, WH), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    cm = up(corr)
    for gy in range(40, WH, 150):
        for gx in range(40, WW, 150):
            if cm[gy, gx]:
                gd.ellipse([gx-46, gy-20, gx+46, gy+20], fill=(255, 244, 200, 40))
    glow = glow.filter(ImageFilter.GaussianBlur(18))
    ga = np.array(glow)
    ga[:, :, 3] = np.minimum(ga[:, :, 3], np.array(corr_mask))
    world = Image.alpha_composite(world, Image.fromarray(ga))

    # decals das salas
    for name, (cx, cy) in ROOM_CENTERS.items():
        lid = lab[cy, cx]
        if lid == 0:
            continue
        region = (lab == lid)
        ys, xs = np.where(region)
        x0, x1, y0, y1 = xs.min(), xs.max()+1, ys.min(), ys.max()+1
        bw, bh = (x1-x0)*SCALE, (y1-y0)*SCALE
        fullreg = up(region) * 255
        if name == "O2":
            # piso metálico + console O2
            layer = Image.new("RGBA", (WW, WH), (0, 0, 0, 0))
            fl = Image.fromarray(np.tile(metal_tile(), (WH//96+1, WW//96+1, 1))[:WH, :WW]).convert("RGBA")
            la = np.array(fl); la[:, :, 3] = fullreg
            world = Image.alpha_composite(world, Image.fromarray(la))
            console = getimg(MR).crop((1782, 1700, 2010, 1800))
            cw = int(bw * 0.8); ch = int(console.height * cw / console.width)
            console = console.resize((cw, ch), Image.LANCZOS)
            cl = Image.new("RGBA", (WW, WH), (0, 0, 0, 0))
            cl.alpha_composite(console, (x0*SCALE+(bw-cw)//2, y0*SCALE+(bh-ch)//2))
            ca = np.array(cl); ca[:, :, 3] = np.minimum(ca[:, :, 3], fullreg)
            world = Image.alpha_composite(world, Image.fromarray(ca))
            continue
        p, box = SRC[name]
        spr = getimg(p).crop(box)
        sw, sh = spr.size
        s = max(bw/sw, bh/sh)
        nw, nh = int(sw*s), int(sh*s)
        spr = spr.resize((nw, nh), Image.LANCZOS)
        px = x0*SCALE + (bw-nw)//2
        py = y0*SCALE + (bh-nh)//2
        layer = Image.new("RGBA", (WW, WH), (0, 0, 0, 0))
        layer.alpha_composite(spr, (px, py))
        la = np.array(layer)
        la[:, :, 3] = np.minimum(la[:, :, 3], fullreg)
        world = Image.alpha_composite(world, Image.fromarray(la))

    world.save(os.path.join(out, "world.png"))

    # colisão (erode para os personagens não.cliparem paredes)
    opaque = a > 0
    dist = ndimage.distance_transform_edt(opaque)
    walk = (dist >= 7).astype(np.uint8) * 255
    Image.fromarray(walk).save(os.path.join(out, "walkmask.png"))
    print("mapa reconstruído:", world.size)


if __name__ == "__main__":
    main()
