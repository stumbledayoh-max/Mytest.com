#!/usr/bin/env python3
"""Extrai e recoloriza os sprites de Among Us a partir do repositório
AlvajoyAsante/among-us-assets (os assets originais usam vermelho/azul como
máscaras de cor; o jogo aplica a cor de cada jogador via shader).

Uso:
    python3 extract_assets.py /caminho/para/among-us-assets-main ../assets

Requer: pillow, numpy, scipy.
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

# Cores oficiais (principal, sombra)
COLORS = {
    "red":    ((197, 17, 17),  (122, 8, 56)),
    "blue":   ((19, 46, 209),  (9, 21, 142)),
    "green":  ((17, 127, 45),  (10, 77, 46)),
    "pink":   ((237, 84, 186), (171, 43, 173)),
    "orange": ((239, 125, 13), (180, 62, 21)),
    "yellow": ((245, 245, 87), (195, 136, 34)),
    "black":  ((63, 71, 78),   (30, 31, 38)),
    "white":  ((214, 224, 240),(131, 148, 191)),
    "purple": ((107, 47, 187), (59, 23, 124)),
    "brown":  ((113, 73, 30),  (94, 38, 21)),
    "cyan":   ((56, 254, 219), (36, 168, 190)),
    "lime":   ((80, 239, 57),  (21, 167, 45)),
}

CELL_W, CELL_H = 100, 112


def recolor(arr, main, shadow):
    """arr: HxWx4 uint8. Vermelho -> main, azul -> shadow, resto preservado."""
    a = arr.astype(np.float32)
    r, g, b = a[:, :, 0], a[:, :, 1], a[:, :, 2]
    out = a.copy()
    main = np.array(main, dtype=np.float32)
    shadow = np.array(shadow, dtype=np.float32)
    # mistura vermelho/azul (anti-aliasing entre as duas máscaras)
    blend = (r > 20) & (b > 20) & (g < np.minimum(r, b) * 0.7)
    # vermelho puro
    red = (r > g * 1.4) & (r > b * 1.4) & (r > 20) & ~blend
    blue = (b > r * 1.4) & (b > g * 1.4) & (b > 20) & ~blend
    for ch in range(3):
        out[:, :, ch] = np.where(red, main[ch] * (r / 255.0), out[:, :, ch])
        out[:, :, ch] = np.where(blue, shadow[ch] * (b / 255.0), out[:, :, ch])
        out[:, :, ch] = np.where(
            blend, main[ch] * (r / 255.0) + shadow[ch] * (b / 255.0), out[:, :, ch]
        )
    return np.clip(out, 0, 255).astype(np.uint8)


def fit(sprite, cw=CELL_W, ch=CELL_H, pad=6):
    """Ajusta o sprite numa célula, centralizado em X, alinhado embaixo."""
    w, h = sprite.size
    s = min((cw - pad) / w, (ch - pad) / h)
    nw, nh = max(1, int(w * s)), max(1, int(h * s))
    sp = sprite.resize((nw, nh), Image.LANCZOS)
    cell = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cell.alpha_composite(sp, ((cw - nw) // 2, ch - pad - nh))
    return cell


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else "/tmp/auassets/among-us-assets-main"
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), "..", "assets")
    os.makedirs(out, exist_ok=True)

    sheet = Image.open(os.path.join(src, "Players/Player-sharedassets0.assets-55.png")).convert("RGBA")
    arr = np.array(sheet)
    lab, n = ndimage.label(arr[:, :, 3] > 10)
    objs = ndimage.find_objects(lab)
    boxes = {}
    for i, sl in enumerate(objs):
        ys, xs = sl
        area = int((lab[sl] == i + 1).sum())
        if area < 80:
            continue
        boxes[i + 1] = (xs.start, ys.start, xs.stop, ys.stop)

    def sprite(cid):
        return sheet.crop(boxes[cid])

    idle = sprite(1)
    # frames eretos da caminhada original (corpo na vertical, pernas alternando)
    walk_ids = [87, 90, 96, 103, 104]
    ghost_idle = sprite(6)
    ghost_walk_ids = [13, 17, 18, 20, 21, 22, 23, 26]
    dead = sprite(4)

    frames = [idle] + [sprite(i) for i in walk_ids] + [ghost_idle] + \
             [sprite(i) for i in ghost_walk_ids] + [dead]
    # layout dinâmico: 0 idle | walk | ghost idle | ghost walk | dead
    wc = len(walk_ids)
    gwc = len(ghost_walk_ids)
    gi_idx = 1 + wc
    gws_idx = gi_idx + 1
    dead_idx = gws_idx + gwc
    meta = {"cell_w": CELL_W, "cell_h": CELL_H, "idle": 0, "walk_start": 1,
            "walk_count": wc, "ghost_idle": gi_idx, "ghost_walk_start": gws_idx,
            "ghost_walk_count": gwc, "dead": dead_idx,
            "colors": {k: v[0] for k, v in COLORS.items()}}

    for name, (main_c, shadow_c) in COLORS.items():
        atlas = Image.new("RGBA", (CELL_W * len(frames), CELL_H), (0, 0, 0, 0))
        for idx, sp in enumerate(frames):
            rec = Image.fromarray(recolor(np.array(sp), main_c, shadow_c))
            atlas.alpha_composite(fit(rec), (idx * CELL_W, 0))
        atlas.save(os.path.join(out, f"crew_{name}.png"))
        # avatares individuais (UI de votação)
        fit(Image.fromarray(recolor(np.array(idle), main_c, shadow_c)), 80, 92, 4).save(
            os.path.join(out, f"avatar_{name}.png"))
        fit(Image.fromarray(recolor(np.array(dead), main_c, shadow_c)), 80, 92, 4).save(
            os.path.join(out, f"dead_{name}.png"))

    with open(os.path.join(out, "sprites.json"), "w") as f:
        json.dump(meta, f, indent=2)
    print("atlases gerados:", len(COLORS))


if __name__ == "__main__":
    main()
