"""Original procedural pixel art for the Create Bedrock add-on.

All textures in this project are generated from scratch by the code below.
They are NOT copied from the Create mod (whose art assets are All Rights Reserved).
Palette is inspired by the general "industrial brass & andesite" look.
"""
from __future__ import annotations

import math
import random
from PIL import Image, ImageDraw

S = 16
FRAMES = 8


def rgba(c, a=255):
    return (c[0], c[1], c[2], a)


def new(bg=None):
    return Image.new("RGBA", (S, S), rgba(bg) if bg else (0, 0, 0, 0))


def px(img, x, y, c):
    if 0 <= x < S and 0 <= y < S:
        img.putpixel((x, y), rgba(c))


def rect(img, x0, y0, x1, y1, c):
    for y in range(max(0, y0), min(S - 1, y1) + 1):
        for x in range(max(0, x0), min(S - 1, x1) + 1):
            px(img, x, y, c)


def shade(im, c, n=0.22):
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, S - 1, S - 1], outline=rgba(c))


# ------------------------------------------------------------------ palettes
PAL = {
    "andesite": ((134, 136, 136), (94, 96, 98), (170, 172, 170)),
    "deepslate": ((78, 80, 86), (50, 52, 58), (108, 110, 118)),
    "zinc": ((168, 186, 178), (108, 128, 122), (214, 228, 220)),
    "brass": ((212, 162, 68), (146, 100, 34), (246, 212, 124)),
    "copper": ((194, 106, 68), (128, 62, 38), (238, 154, 110)),
    "iron": ((206, 208, 212), (132, 136, 142), (240, 242, 244)),
    "gold": ((248, 202, 72), (176, 126, 26), (255, 236, 152)),
    "wood": ((156, 114, 70), (96, 66, 36), (194, 152, 100)),
    "darkwood": ((112, 80, 50), (66, 44, 26), (148, 112, 74)),
    "gunmetal": ((64, 68, 76), (36, 38, 44), (102, 108, 120)),
    "redstone": ((176, 36, 34), (110, 18, 20), (236, 86, 70)),
    "sail": ((236, 232, 216), (190, 186, 172), (252, 250, 240)),
    "stone": ((126, 126, 126), (88, 88, 88), (160, 160, 160)),
}

OUTLINE = (28, 24, 22)


# --------------------------------------------------------------- base plates
def stone_field(pal, rng, fleck_cols=None):
    base, dark, light = pal
    im = new(base)
    fleck_cols = fleck_cols or [dark, light, dark]
    for _ in range(46):
        x, y = rng.randrange(S), rng.randrange(S)
        c = fleck_cols[rng.randrange(len(fleck_cols))]
        px(im, x, y, c)
        if rng.random() < 0.45:
            px(im, x + 1, y, c)
    # bevel
    for i in range(S):
        px(im, i, 0, light)
        px(im, 0, i, light)
        px(im, i, S - 1, dark)
        px(im, S - 1, i, dark)
    return im


def casing_tex(pal, rng, center=None, seam=True):
    """Metal casing with rivets and inset panel. Used for casings & machine shells."""
    base, dark, light = pal
    im = stone_field(pal, rng, [dark, base, base, light])
    # inset panel
    for i in range(2, 14):
        px(im, i, 2, light)
        px(im, 2, i, light)
        px(im, i, 13, dark)
        px(im, 13, i, dark)
    # rivets
    for (x, y) in [(3, 3), (12, 3), (3, 12), (12, 12)]:
        px(im, x, y, light)
        px(im, x + 1, y + 1, (36, 32, 30))
        px(im, x, y + 1, dark)
    if seam:
        for x in range(2, 14):
            px(im, x, 8, dark)
            px(im, x, 9, light)
    if center == "gear":
        gear_small(im, 8, 8, 3, dark, light, OUTLINE)
    elif center == "bolt":
        px(im, 7, 7, OUTLINE)
        px(im, 8, 7, OUTLINE)
        px(im, 7, 8, OUTLINE)
        px(im, 8, 8, light)
    elif center == "gem":
        for (x, y) in [(7, 6), (8, 6), (7, 7), (8, 7), (6, 7), (9, 7), (7, 8), (8, 8)]:
            px(im, x, y, light)
        px(im, 7, 6, (255, 246, 210))
        px(im, 8, 8, dark)
    elif center == "hex":
        for (x, y) in [(7, 6), (8, 6), (6, 7), (9, 7), (6, 8), (9, 8), (7, 9), (8, 9)]:
            px(im, x, y, OUTLINE)
        px(im, 7, 7, base)
        px(im, 8, 8, base)
    return im


def gear_small(im, cx, cy, r, dark, light, outline):
    for y in range(S):
        for x in range(S):
            dx, dy = x - cx, y - cy
            d = math.hypot(dx, dy)
            if abs(d - r) < 1.0:
                px(im, x, y, dark)
            elif d < r:
                px(im, x, y, light)
    px(im, cx, cy, outline)


def gear_tex(pal, teeth, hub_pal, rng):
    base, dark, light = pal
    hb, hd, hl = hub_pal
    im = new(dark)
    # dark plate with subtle grain
    for _ in range(30):
        px(im, rng.randrange(S), rng.randrange(S), (dark[0] + 8, dark[1] + 8, dark[2] + 8))
    d = ImageDraw.Draw(im)
    cx = cy = 7.5
    # teeth as squares around ring
    for k in range(teeth):
        a = 2 * math.pi * k / teeth
        x = int(round(cx + math.cos(a) * 6.6))
        y = int(round(cy + math.sin(a) * 6.6))
        d.rectangle([x - 1, y - 1, x + 1, y + 1], fill=rgba(base), outline=rgba(OUTLINE))
    # body disc
    d.ellipse([1, 1, 14, 14], fill=rgba(base), outline=rgba(OUTLINE))
    d.ellipse([2, 2, 13, 13], outline=rgba(light))
    d.ellipse([3, 3, 12, 12], fill=rgba(pal[0]), outline=rgba(dark))
    # spokes / holes
    for k in range(4):
        a = math.pi / 2 * k + math.pi / 4
        x = int(round(cx + math.cos(a) * 4.2))
        y = int(round(cy + math.sin(a) * 4.2))
        px(im, x, y, OUTLINE)
        px(im, x + 1, y, dark)
        px(im, x, y + 1, dark)
    # hub
    d.ellipse([5, 5, 10, 10], fill=rgba(hb), outline=rgba(OUTLINE))
    d.ellipse([6, 6, 9, 9], fill=rgba(hd), outline=rgba(hb))
    px(im, 7, 7, hl)
    px(im, 8, 8, hl)
    px(im, 7, 8, OUTLINE)
    px(im, 8, 7, OUTLINE)
    return im


def shaft_side_tex(pal, band_pal):
    base, dark, light = pal
    b, bd, bl = band_pal
    im = new(base)
    for x in (2, 6, 10, 14):
        for y in range(S):
            px(im, x, y, dark)
            if x + 1 < S:
                px(im, x + 1, y, light)
    # cropped ends
    for x in range(S):
        px(im, x, 0, bd)
        px(im, x, 1, bl)
        px(im, x, 2, b)
        px(im, x, 13, b)
        px(im, x, 14, bd)
        px(im, x, 15, OUTLINE)
    # vertical sheen
    for y in range(3, 13):
        px(im, 4, y, light)
        px(im, 12, y, dark)
    return im


def shaft_end_tex(pal, band_pal):
    base, dark, light = pal
    b, bd, bl = band_pal
    im = new(bd)
    for y in range(S):
        for x in range(S):
            d = max(abs(x - 7.5), abs(y - 7.5))
            if d > 6.6:
                px(im, x, y, OUTLINE)
            elif d > 4.6:
                px(im, x, y, bl if (x + y) < 14 else b)
            elif d > 3.6:
                px(im, x, y, bd)
            elif d > 1.6:
                px(im, x, y, base if (x + y) < 15 else dark)
            else:
                px(im, x, y, OUTLINE)
    px(im, 6, 5, light)
    px(im, 5, 6, light)
    return im


def water_wheel_side_tex(pal, rim_pal, large=False):
    base, dark, light = pal
    rb, rd, rl = rim_pal
    im = new(dark)
    # central drum (axis horizontal => top/bottom/left/right are the wheel rim)
    for y in range(S):
        for x in range(S):
            band = (y // 4 if not large else y // 3) % 2
            c = base if band == 0 else pal[0]
            px(im, x, y, c)
    # paddles: horizontal paddle boards
    step = 5 if not large else 4
    for y in range(1, S, step):
        for x in range(S):
            px(im, x, y, rb)
            px(im, x, y + 1, rl)
            px(im, x, min(S - 1, y + 2), rd)
    for y in range(S):
        px(im, 0, y, OUTLINE)
        px(im, S - 1, y, OUTLINE)
    if large:
        for y in range(2, S, 4):
            px(im, 7, y, rd)
            px(im, 8, y, rb)
    return im


def water_wheel_end_tex(pal, rim_pal, large=False):
    base, dark, light = pal
    rb, rd, rl = rim_pal
    im = new(dark)
    d = ImageDraw.Draw(im)
    # outer squarish rim
    ring = 6.6 if not large else 7.4
    wide = 1.8 if not large else 1.5
    for y in range(S):
        for x in range(S):
            dx, dy = x - 7.5, y - 7.5
            dist = math.hypot(dx, dy)
            edge = max(abs(dx), abs(dy))
            if edge > 7.2:
                px(im, x, y, OUTLINE)
            elif dist > ring - wide and dist <= ring + 0.6:
                px(im, x, y, rl if (dx + dy) < 0 else rb)
            elif edge < 2.2:
                px(im, x, y, rb if (dx + dy) < 0 else rd)
    # spokes
    for k in range(8 if not large else 12):
        a = 2 * math.pi * k / (8 if not large else 12)
        for r in range(2, 7):
            x = int(round(7.5 + math.cos(a) * r))
            y = int(round(7.5 + math.sin(a) * r))
            if 0 <= x < S and 0 <= y < S and im.getpixel((x, y))[3] and im.getpixel((x, y))[:3] == dark:
                px(im, x, y, base if (k % 2) else light)
    px(im, 7, 7, OUTLINE)
    px(im, 8, 8, OUTLINE)
    return im


# --------------------------------------------------------------- spin strips
def accent_spin(im, angle, pal, kind):
    """Overlay a rotating accent over a static texture to build a flipbook frame."""
    base, dark, light = pal
    d = ImageDraw.Draw(im)
    cx = cy = 7.5
    if kind in ("gear", "water_end", "large_water_end"):
        n = 8
        for k in range(n):
            a = angle + 2 * math.pi * k / n
            r = 7.0 if kind == "gear" else 6.6
            x = int(round(cx + math.cos(a) * r))
            y = int(round(cy + math.sin(a) * r))
            d.rectangle([x - 1, y - 1, x + 1, y + 1], fill=rgba(light))
            x2 = int(round(cx + math.cos(a) * 4.0))
            y2 = int(round(cy + math.sin(a) * 4.0))
            px(im, x2, y2, light)
    elif kind in ("water_side", "shaft_side", "crusher"):
        off = int(round(angle / (2 * math.pi) * 8)) % 8
        for x in range(1, 15):
            y = (x + off) % 14 + 1
            px(im, x, y, light)
            px(im, x, (y + 7) % 14 + 1, dark)
    elif kind in ("crank", "saw", "drill", "pump", "fan", "gear_side"):
        for k in range(3):
            a = angle + 2 * math.pi * k / 3
            for r in range(3, 7):
                x = int(round(cx + math.cos(a) * r))
                y = int(round(cy + math.sin(a) * r))
                px(im, x, y, light)
            x = int(round(cx + math.cos(a) * 6))
            y = int(round(cy + math.sin(a) * 6))
            px(im, x, y, base)
    elif kind == "bolt":
        for (bx, by) in [(3, 3), (12, 3), (12, 12), (3, 12)]:
            a = angle
            x = int(round(bx + 0.5 + math.cos(a) * 1.2 - 0.5))
            y = int(round(by + 0.5 + math.sin(a) * 1.2 - 0.5))
            px(im, x, y, light)
    elif kind == "motor":
        off = int(round(angle / (2 * math.pi) * 16)) % 16
        for i in range(3):
            x = (off + i * 5) % 14 + 1
            px(im, x, 11, light)
            px(im, x + 1, 11, base)
    elif kind == "press":
        for y in range(3, 13):
            if (y + int(round(angle / (2 * math.pi) * 8))) % 3 == 0:
                px(im, 10, y, light)
                px(im, 11, y, base)
    elif kind == "mixer":
        for r in (3, 5):
            for k in range(6):
                a = angle + 2 * math.pi * k / 6
                x = int(round(cx + math.cos(a) * r))
                y = int(round(cy + math.sin(a) * r))
                px(im, x, y, light)
    elif kind == "millstone":
        off = int(round(angle / (2 * math.pi) * 16)) % 16
        for y in (4, 8, 12):
            for i in range(3):
                px(im, (off + i * 6) % 16, y, light)
    elif kind == "deployer":
        for k in range(4):
            a = angle + 2 * math.pi * k / 4
            x = int(round(cx + math.cos(a) * 5))
            y = int(round(cy + math.sin(a) * 5))
            px(im, x, y, light)
    else:
        for k in range(4):
            a = angle + 2 * math.pi * k / 4
            px(im, int(round(cx + math.cos(a) * 5)), int(round(cy + math.sin(a) * 5)), light)
    return im


def flipbook(base_img, pal, kind):
    # accept either a (base, dark, light) palette or a single accent colour
    if isinstance(pal[0], int):
        c = tuple(pal[:3])
        pal = (c, tuple(max(0, v - 55) for v in c), tuple(min(255, v + 45) for v in c))
    strip = Image.new("RGBA", (S, S * FRAMES), (0, 0, 0, 0))
    for i in range(FRAMES):
        frame = base_img.copy()
        accent_spin(frame, 2 * math.pi * i / FRAMES, pal, kind)
        strip.paste(frame, (0, i * S))
    return strip


# -------------------------------------------------------------- block textures
def tex_burner(lit=False):
    pal = PAL["gunmetal"]
    rng = random.Random(41 if not lit else 42)
    if not lit:
        im = casing_tex(pal, rng, center="hex", seam=False)
        # top fire vents painted as dark openings with embers
        for (x, y) in [(5, 5), (6, 5), (9, 6), (10, 6), (5, 10), (6, 10), (9, 10), (10, 9)]:
            px(im, x, y, (26, 20, 18))
        for (x, y) in [(6, 6), (9, 7), (6, 11), (10, 10)]:
            px(im, x, y, (150, 60, 24))
        return im
    im = casing_tex(pal, rng, center=None, seam=False)
    fire = [(230, 76, 24), (252, 150, 36), (255, 216, 90), (255, 244, 190)]
    for y in range(2, 14):
        for x in range(2, 14):
            if (x + y) % 2 == 0 and rng.random() < 0.9:
                px(im, x, y, fire[min(3, int(rng.random() * 4))])
    for x in range(S):
        px(im, x, 0, OUTLINE)
        px(im, x, 15, OUTLINE)
    for y in range(S):
        px(im, 0, y, OUTLINE)
        px(im, 15, y, OUTLINE)
    # glowing eyes of the blaze
    for (x, y) in [(5, 6), (10, 6)]:
        px(im, x, y, (255, 250, 200))
        px(im, x, y + 1, (255, 200, 80))
    for x in range(5, 11):
        px(im, x, 10, (255, 240, 180))
    px(im, 7, 11, (180, 50, 20))
    px(im, 8, 11, (180, 50, 20))
    return im


def tex_cog_pal():
    return PAL["darkwood"], PAL["andesite"]


def build_block_textures():
    """Return dict: texture shortname -> PIL Image (static or flipbook strip)."""
    T = {}

    def add(name, fn):
        T[name] = fn()

    # ---- simple blocks
    T["create_andesite_casing"] = casing_tex(PAL["andesite"], random.Random(1), center="gear", seam=False)
    T["create_brass_casing"] = casing_tex(PAL["brass"], random.Random(2), center="bolt", seam=False)
    T["create_copper_casing"] = casing_tex(PAL["copper"], random.Random(3), center="gem", seam=False)
    T["create_zinc_block"] = casing_tex(PAL["zinc"], random.Random(4), center="hex", seam=True)
    T["create_brass_block"] = casing_tex(PAL["brass"], random.Random(5), center="hex", seam=True)
    T["create_zinc_ore"] = stone_field(PAL["stone"], random.Random(6), [PAL["zinc"][0], PAL["zinc"][1], PAL["zinc"][2], (150, 190, 120)])
    T["create_deepslate_zinc_ore"] = stone_field(PAL["deepslate"], random.Random(7), [PAL["zinc"][0], PAL["zinc"][1], PAL["zinc"][2], (140, 190, 160)])
    # add shiny chunks to ores
    for name, seed in (("create_zinc_ore", 16), ("create_deepslate_zinc_ore", 17)):
        rng = random.Random(seed)
        for _ in range(5):
            x, y = rng.randrange(1, 13), rng.randrange(1, 13)
            px(T[name], x, y, PAL["zinc"][2])
            px(T[name], x + 1, y, PAL["zinc"][0])
            px(T[name], x, y + 1, PAL["zinc"][1])
            px(T[name], x + 1, y + 1, PAL["zinc"][1])

    # ---- shafts & cogwheels
    s_side = shaft_side_tex(PAL["wood"], PAL["iron"])
    s_end = shaft_end_tex(PAL["wood"], PAL["iron"])
    T["create_shaft_side"] = s_side
    T["create_shaft_end"] = s_end
    T["create_shaft_side_running"] = flipbook(s_side, PAL["wood"], "shaft_side")
    T["create_shaft_end_running"] = flipbook(s_end, PAL["iron"], "gear")

    cog = gear_tex(PAL["wood"], 8, PAL["andesite"], random.Random(11))
    lcog = gear_tex(PAL["darkwood"], 12, PAL["brass"], random.Random(12))
    T["create_cogwheel"] = cog
    T["create_cogwheel_running"] = flipbook(cog, PAL["wood"], "gear")
    T["create_large_cogwheel"] = lcog
    T["create_large_cogwheel_running"] = flipbook(lcog, PAL["brass"], "gear")

    gbx = casing_tex(PAL["andesite"], random.Random(13), center="gear", seam=True)
    T["create_gearbox"] = gbx
    T["create_gearbox_running"] = flipbook(gbx, PAL["andesite"], "bolt")

    clu = casing_tex(PAL["andesite"], random.Random(14), center=None, seam=True)
    # clutch centre: redstone ring
    ImageDraw.Draw(clu).ellipse([5, 5, 10, 10], fill=rgba(PAL["redstone"][0]), outline=rgba(OUTLINE))
    px(clu, 7, 7, PAL["redstone"][2])
    px(clu, 8, 8, PAL["redstone"][1])
    T["create_clutch"] = clu
    T["create_clutch_running"] = flipbook(clu, PAL["redstone"], "bolt")

    gs = casing_tex(PAL["gunmetal"], random.Random(15), center=None, seam=True)
    for (x, y) in [(5, 5), (6, 5), (9, 5), (10, 5), (5, 6), (6, 6), (9, 6), (10, 6)]:
        px(gs, x, y, PAL["redstone"][0] if x < 8 else PAL["gunmetal"][2])
    px(gs, 7, 7, OUTLINE); px(gs, 8, 8, OUTLINE)
    T["create_gearshift"] = gs
    T["create_gearshift_running"] = flipbook(gs, PAL["redstone"], "bolt")

    ch = casing_tex(PAL["gunmetal"], random.Random(16), center="hex", seam=False)
    for y in range(2, 14, 3):
        for x in range(2, 14, 3):
            px(ch, x, y, PAL["iron"][2] if (x + y) % 2 else PAL["iron"][1])
            px(ch, x + 1, y + 1, PAL["gunmetal"][0])
    T["create_encased_chain_drive"] = ch
    T["create_encased_chain_drive_running"] = flipbook(ch, PAL["iron"], "crusher")

    # ---- motor & crank
    mot_side = casing_tex(PAL["brass"], random.Random(18), center=None, seam=True)
    for y in range(4, 12):
        for x in range(5, 11):
            px(mot_side, x, y, (40, 70, 90) if y < 9 else (70, 120, 150))
    for i, x in enumerate(range(5, 11)):
        px(mot_side, x, 4 + (i % 2), PAL["brass"][2])
        px(mot_side, x, 11 - (i % 2), PAL["brass"][1])
    for x in range(6, 10):
        px(mot_side, x, 7, (200, 236, 250))
    mot_end = casing_tex(PAL["brass"], random.Random(19), center="bolt", seam=False)
    T["create_creative_motor_side"] = mot_side
    T["create_creative_motor_end"] = mot_end
    T["create_creative_motor_side_running"] = flipbook(mot_side, (120, 190, 220), "motor")
    T["create_creative_motor_end_running"] = flipbook(mot_end, PAL["brass"], "gear")

    crank_side = shaft_side_tex(PAL["wood"], PAL["iron"])
    for y in range(4, 12):
        px(crank_side, 12, y, PAL["iron"][0])
        px(crank_side, 13, y, PAL["iron"][2])
    crank_end = shaft_end_tex(PAL["wood"], PAL["iron"])
    for (x, y) in [(9, 3), (10, 3), (9, 4), (10, 4), (11, 4), (10, 5), (11, 5)]:
        px(crank_end, x, y, PAL["darkwood"][1] if (x + y) % 2 else PAL["wood"][0])
    T["create_hand_crank_side"] = crank_side
    T["create_hand_crank_end"] = crank_end
    T["create_hand_crank_side_running"] = flipbook(crank_side, PAL["iron"], "crank")
    T["create_hand_crank_end_running"] = flipbook(crank_end, PAL["iron"], "crank")

    # ---- water wheels
    wheel_pal = (PAL["wood"][0], PAL["wood"][1], PAL["wood"][2])
    w_side = water_wheel_side_tex(PAL["wood"], PAL["andesite"], False)
    w_end = water_wheel_end_tex(PAL["wood"], PAL["andesite"], False)
    lw_side = water_wheel_side_tex(PAL["darkwood"], PAL["brass"], True)
    lw_end = water_wheel_end_tex(PAL["darkwood"], PAL["brass"], True)
    T["create_water_wheel_side"] = w_side
    T["create_water_wheel_end"] = w_end
    T["create_water_wheel_side_running"] = flipbook(w_side, PAL["wood"], "water_side")
    T["create_water_wheel_end_running"] = flipbook(w_end, PAL["iron"], "water_end")
    T["create_large_water_wheel_side"] = lw_side
    T["create_large_water_wheel_end"] = lw_end
    T["create_large_water_wheel_side_running"] = flipbook(lw_side, PAL["brass"], "water_side")
    T["create_large_water_wheel_end_running"] = flipbook(lw_end, PAL["brass"], "large_water_end")

    # ---- windmill bearing & sail
    wb_side = casing_tex(PAL["wood"], random.Random(23), center=None, seam=True)
    wb_end = casing_tex(PAL["andesite"], random.Random(24), center="gear", seam=False)
    T["create_windmill_bearing_side"] = wb_side
    T["create_windmill_bearing_end"] = wb_end
    T["create_windmill_bearing_side_running"] = flipbook(wb_side, PAL["wood"], "gear_side")
    T["create_windmill_bearing_end_running"] = flipbook(wb_end, PAL["brass"], "gear")

    sail = new(PAL["sail"][0])
    for y in range(S):
        for x in range(S):
            if (x // 4 + y // 4) % 2 == 0:
                px(sail, x, y, PAL["sail"][0])
            else:
                px(sail, x, y, (226, 220, 200))
    for x in range(S):
        px(sail, x, 0, PAL["wood"][1]); px(sail, x, 15, PAL["wood"][1])
        px(sail, x, 1, PAL["wood"][0]); px(sail, x, 14, PAL["wood"][0])
    for y in range(S):
        px(sail, 0, y, PAL["wood"][1]); px(sail, 15, y, PAL["wood"][1])
        px(sail, 1, y, PAL["wood"][0]); px(sail, 14, y, PAL["wood"][0])
    px(sail, 7, 7, PAL["wood"][1]); px(sail, 8, 8, PAL["wood"][1])
    px(sail, 8, 7, PAL["wood"][0]); px(sail, 7, 8, PAL["wood"][0])
    T["create_sail"] = sail

    # ---- press / mixer / millstone / crusher (full cubes)
    press = casing_tex(PAL["andesite"], random.Random(30), center=None, seam=False)
    ImageDraw.Draw(press).rectangle([3, 2, 12, 5], fill=rgba(PAL["iron"][0]), outline=rgba(OUTLINE))
    ImageDraw.Draw(press).rectangle([5, 6, 10, 12], fill=rgba(PAL["gunmetal"][0]), outline=rgba(PAL["gunmetal"][2]))
    for y in (8, 10, 12):
        px(press, 7, y, PAL["iron"][2]); px(press, 8, y, PAL["iron"][1])
    for x in range(3, 13):
        px(press, x, 13, PAL["darkwood"][1])
        px(press, x, 14, PAL["darkwood"][0])
    T["create_mechanical_press"] = press
    T["create_mechanical_press_running"] = flipbook(press, PAL["iron"], "press")

    mixer = casing_tex(PAL["andesite"], random.Random(31), center=None, seam=False)
    ImageDraw.Draw(mixer).rectangle([4, 3, 11, 9], fill=rgba(PAL["iron"][1]), outline=rgba(OUTLINE))
    for (x, y) in [(5, 5), (7, 4), (10, 5), (6, 7), (9, 7), (8, 6)]:
        px(mixer, x, y, PAL["iron"][2] if (x + y) % 2 else PAL["gunmetal"][0])
    ImageDraw.Draw(mixer).rectangle([7, 10, 8, 13], fill=rgba(PAL["gunmetal"][0]), outline=rgba(OUTLINE))
    px(mixer, 7, 13, PAL["iron"][2]); px(mixer, 8, 13, PAL["iron"][2])
    T["create_mechanical_mixer"] = mixer
    T["create_mechanical_mixer_running"] = flipbook(mixer, PAL["iron"], "mixer")

    mill = stone_field(PAL["stone"], random.Random(32))
    ImageDraw.Draw(mill).ellipse([2, 2, 13, 13], fill=rgba((112, 112, 116)), outline=rgba(OUTLINE))
    ImageDraw.Draw(mill).ellipse([4, 4, 11, 11], outline=rgba((150, 150, 156)))
    ImageDraw.Draw(mill).rectangle([7, 7, 8, 8], fill=rgba(OUTLINE))
    for k in range(8):
        a = 2 * math.pi * k / 8
        x, y = int(round(7.5 + math.cos(a) * 5.4)), int(round(7.5 + math.sin(a) * 5.4))
        px(mill, x, y, PAL["darkwood"][1])
    T["create_millstone"] = mill
    T["create_millstone_running"] = flipbook(mill, (190, 190, 196), "millstone")

    crush_side = gear_tex(PAL["gunmetal"], 10, PAL["iron"], random.Random(33))
    crush_end = new(PAL["gunmetal"][0])
    for y in range(S):
        for x in range(S):
            dx, dy = x - 7.5, y - 7.5
            dist = math.hypot(dx, dy)
            if dist > 7.0:
                px(crush_end, x, y, OUTLINE)
            elif dist > 5.0:
                # teeth
                ang = math.atan2(dy, dx)
                tooth = int((ang + math.pi) / (2 * math.pi) * 10) % 2
                px(crush_end, x, y, PAL["iron"][0] if tooth else PAL["gunmetal"][0])
            elif dist > 2.4:
                px(crush_end, x, y, PAL["iron"][1] if (dx + dy) < 0 else PAL["gunmetal"][0])
            else:
                px(crush_end, x, y, PAL["iron"][2] if dx + dy < 0 else OUTLINE)
    T["create_crushing_wheels_side"] = crush_side
    T["create_crushing_wheels_end"] = crush_end
    T["create_crushing_wheels_side_running"] = flipbook(crush_side, PAL["iron"], "gear")
    T["create_crushing_wheels_end_running"] = flipbook(crush_end, PAL["iron"], "crusher")

    # ---- directional machines (side + front)
    def side_panel(seed, center=None):
        return casing_tex(PAL["andesite"], random.Random(seed), center=center, seam=True)

    drill_side = side_panel(40)
    drill_front = new(PAL["gunmetal"][0])
    for y in range(S):
        for x in range(S):
            dx, dy = x - 7.5, y - 7.5
            dist = math.hypot(dx, dy)
            if dist > 7.2:
                px(drill_front, x, y, OUTLINE)
            elif dist > 5.6:
                px(drill_front, x, y, PAL["andesite"][0] if (x + y) % 2 else PAL["andesite"][1])
            elif dist > 2.0:
                band = int((math.atan2(dy, dx) + math.pi) / (2 * math.pi) * 8 + dist * 0.6) % 2
                px(drill_front, x, y, PAL["iron"][2] if band else PAL["gunmetal"][0])
            else:
                px(drill_front, x, y, PAL["iron"][2] if dist < 1.0 else PAL["gunmetal"][2])
    T["create_mechanical_drill_side"] = drill_side
    T["create_mechanical_drill_front"] = drill_front
    T["create_mechanical_drill_side_running"] = flipbook(drill_side, PAL["iron"], "drill")
    T["create_mechanical_drill_front_running"] = flipbook(drill_front, PAL["iron"], "crank")

    saw_side = side_panel(41)
    saw_front = new(PAL["iron"][1])
    for y in range(S):
        for x in range(S):
            if x < 1 or x > 14 or y < 1 or y > 14:
                px(saw_front, x, y, OUTLINE)
    d = ImageDraw.Draw(saw_front)
    d.ellipse([1, 1, 14, 14], fill=rgba(PAL["iron"][0]), outline=rgba(OUTLINE))
    for k in range(12):
        a = 2 * math.pi * k / 12
        x, y = int(round(7.5 + math.cos(a) * 7.2)), int(round(7.5 + math.sin(a) * 7.2))
        px(saw_front, min(15, max(0, x)), min(15, max(0, y)), PAL["iron"][2] if k % 2 else OUTLINE)
        x2, y2 = int(round(7.5 + math.cos(a + 0.26) * 6.0)), int(round(7.5 + math.sin(a + 0.26) * 6.0))
        px(saw_front, x2, y2, PAL["iron"][2])
    d.ellipse([5, 5, 10, 10], fill=rgba(PAL["brass"][0]), outline=rgba(OUTLINE))
    px(saw_front, 7, 7, OUTLINE); px(saw_front, 8, 8, OUTLINE)
    T["create_mechanical_saw_side"] = saw_side
    T["create_mechanical_saw_front"] = saw_front
    T["create_mechanical_saw_side_running"] = flipbook(saw_side, PAL["iron"], "crank")
    T["create_mechanical_saw_front_running"] = flipbook(saw_front, PAL["iron"], "crank")

    fan_side = side_panel(42)
    fan_front = new(PAL["gunmetal"][1])
    d = ImageDraw.Draw(fan_front)
    d.rectangle([0, 0, 15, 15], fill=rgba(PAL["gunmetal"][1]), outline=rgba(OUTLINE))
    d.ellipse([1, 1, 14, 14], outline=rgba(PAL["iron"][1]))
    d.ellipse([2, 2, 13, 13], fill=rgba((26, 30, 36)), outline=rgba(OUTLINE))
    for k in range(4):
        a = math.pi / 2 * k + math.pi / 4
        x0, y0 = 7.5 + math.cos(a) * 1.2, 7.5 + math.sin(a) * 1.2
        x1, y1 = 7.5 + math.cos(a) * 5.2, 7.5 + math.sin(a) * 5.2
        d.line([x0, y0, x1, y1], fill=rgba(PAL["iron"][2]), width=2)
        px(fan_front, int(round(x1)), int(round(y1)), PAL["brass"][1])
    px(fan_front, 7, 7, PAL["brass"][2]); px(fan_front, 8, 8, PAL["brass"][0])
    T["create_encased_fan_side"] = fan_side
    T["create_encased_fan_front"] = fan_front
    T["create_encased_fan_side_running"] = flipbook(fan_side, PAL["iron"], "crank")
    T["create_encased_fan_front_running"] = flipbook(fan_front, PAL["brass"], "fan")

    dep_side = side_panel(43, center="bolt")
    dep_front = new(PAL["brass"][1])
    d = ImageDraw.Draw(dep_front)
    d.rectangle([0, 0, 15, 15], fill=rgba(PAL["gunmetal"][0]), outline=rgba(OUTLINE))
    d.rectangle([2, 2, 13, 13], fill=rgba(PAL["brass"][0]), outline=rgba(OUTLINE))
    # stylised brass hand / piston
    d.rectangle([6, 3, 9, 12], fill=rgba(PAL["brass"][2]), outline=rgba(PAL["brass"][1]))
    for y in (5, 7, 9):
        d.line([4, y, 5, y], fill=rgba(PAL["brass"][2]), width=1)
        d.line([10, y, 11, y], fill=rgba(PAL["brass"][2]), width=1)
    px(dep_front, 7, 2, OUTLINE); px(dep_front, 8, 2, OUTLINE)
    T["create_deployer_side"] = dep_side
    T["create_deployer_front"] = dep_front
    T["create_deployer_side_running"] = flipbook(dep_side, PAL["brass"], "deployer")
    T["create_deployer_front_running"] = flipbook(dep_front, PAL["brass"], "deployer")

    pump_side = side_panel(44)
    pump_front = new(PAL["copper"][1])
    d = ImageDraw.Draw(pump_front)
    d.rectangle([0, 0, 15, 15], fill=rgba(PAL["gunmetal"][0]), outline=rgba(OUTLINE))
    d.ellipse([2, 2, 13, 13], fill=rgba(PAL["copper"][0]), outline=rgba(OUTLINE))
    d.ellipse([4, 4, 11, 11], fill=rgba(PAL["gunmetal"][1]), outline=rgba(PAL["copper"][1]))
    d.ellipse([6, 6, 9, 9], fill=rgba((40, 110, 190)), outline=rgba((20, 60, 120)))
    px(pump_front, 6, 6, (170, 220, 255))
    for k in range(4):
        a = math.pi / 2 * k
        x, y = int(round(7.5 + math.cos(a) * 5)), int(round(7.5 + math.sin(a) * 5))
        px(pump_front, x, y, PAL["copper"][2])
    T["create_mechanical_pump_side"] = pump_side
    T["create_mechanical_pump_front"] = pump_front
    T["create_mechanical_pump_side_running"] = flipbook(pump_side, PAL["copper"], "pump")
    T["create_mechanical_pump_front_running"] = flipbook(pump_front, PAL["copper"], "pump")

    # ---- storage blocks
    depot = casing_tex(PAL["andesite"], random.Random(50), center="gear", seam=False)
    for x in range(S):
        px(depot, x, 0, PAL["andesite"][2]); px(depot, x, 15, OUTLINE)
    T["create_depot"] = depot

    basin = casing_tex(PAL["andesite"], random.Random(51), center=None, seam=False)
    # inner basin feel: metallic rim at top rows, darker hollow at lower middle
    for y in range(4, 13):
        for x in range(4, 12):
            px(basin, x, y, (74, 78, 84) if (x + y) % 3 else (96, 100, 108))
    for x in range(4, 12):
        px(basin, x, 4, (40, 42, 46))
    px(basin, 3, 0, PAL["zinc"][2]); px(basin, 12, 15, PAL["zinc"][1])
    T["create_basin"] = basin

    chute = casing_tex(PAL["iron"], random.Random(52), center=None, seam=False)
    for y in range(2, 14):
        for x in range(2, 14):
            if 5 <= x <= 10 and 3 <= y <= 12:
                px(chute, x, y, (48, 50, 54) if x in (5, 10) or y in (3, 12) else (72, 76, 82))
    for y in range(3, 13):
        px(chute, 6, y, (100, 104, 112))
        px(chute, 9, y, (30, 32, 36))
    T["create_chute"] = chute

    funnel = casing_tex(PAL["andesite"], random.Random(53), center=None, seam=False)
    T["create_andesite_funnel"] = funnel
    ff = new(PAL["gunmetal"][0])
    d = ImageDraw.Draw(ff)
    d.rectangle([0, 0, 15, 15], fill=rgba(PAL["andesite"][0]), outline=rgba(OUTLINE))
    d.rectangle([3, 3, 12, 12], fill=rgba(PAL["gunmetal"][0]), outline=rgba(OUTLINE))
    d.polygon([(5, 5), (10, 5), (8, 8), (8, 11), (7, 11), (7, 8)], fill=rgba(PAL["iron"][2]))
    px(ff, 6, 6, OUTLINE); px(ff, 9, 6, OUTLINE)
    T["create_andesite_funnel_front"] = ff

    # ---- blaze burner
    T["create_blaze_burner"] = tex_burner(False)
    T["create_blaze_burner_lit"] = tex_burner(True)

    return T


# ------------------------------------------------------------------ item icons
def ic_ingot(c, light, dark):
    im = new()
    d = ImageDraw.Draw(im)
    d.polygon([(2, 8), (5, 4), (14, 4), (13, 7), (11, 11), (3, 11)], fill=rgba(OUTLINE))
    d.polygon([(3, 8), (5, 5), (13, 5), (12, 7), (10, 10), (4, 10)], fill=rgba(c))
    d.polygon([(5, 5), (13, 5), (12, 7), (5, 7), (4, 8), (3, 8)], fill=rgba(light))
    d.polygon([(5, 8), (12, 8), (10, 10), (4, 10)], fill=rgba(dark))
    px(im, 6, 6, (255, 255, 255))
    return im


def ic_nugget(c, light, dark):
    im = new()
    d = ImageDraw.Draw(im)
    pts = [(5, 4), (9, 3), (12, 6), (11, 10), (7, 12), (4, 9), (3, 6)]
    d.polygon([(x + (1 if x < 8 else -1) if False else x, y) for x, y in pts], fill=rgba(OUTLINE))
    d.polygon([(5, 5), (9, 4), (11, 6), (10, 10), (7, 11), (5, 9), (4, 6)], fill=rgba(c))
    d.polygon([(5, 5), (9, 4), (11, 6), (7, 6), (6, 8), (4, 6)], fill=rgba(light))
    px(im, 7, 8, rgba(light))
    px(im, 9, 9, rgba(dark))
    px(im, 8, 10, rgba(dark))
    return im


def ic_sheet(c, light, dark):
    im = new()
    d = ImageDraw.Draw(im)
    d.polygon([(2, 9), (6, 3), (14, 6), (10, 12)], fill=rgba(OUTLINE))
    d.polygon([(3, 9), (6, 4), (13, 6), (10, 11)], fill=rgba(c))
    d.polygon([(6, 4), (13, 6), (12, 7), (5, 5)], fill=rgba(light))
    d.line([(5, 10), (11, 7)] if False else [(6, 10), (11, 8)], fill=rgba(dark))
    d.line([(5, 8), (10, 6)], fill=rgba(light))
    px(im, 7, 9, (255, 255, 255))
    return im


def ic_raw(c, light, dark):
    im = new()
    d = ImageDraw.Draw(im)
    d.polygon([(3, 7), (5, 4), (9, 2), (12, 5), (13, 9), (10, 13), (6, 13), (3, 10)], fill=rgba(OUTLINE))
    d.polygon([(4, 7), (6, 5), (9, 3), (11, 6), (12, 9), (9, 12), (6, 12), (4, 9)], fill=rgba((116, 114, 108)))
    d.polygon([(6, 5), (9, 3), (11, 6), (8, 7), (5, 8)], fill=rgba((150, 148, 140)))
    for (x, y) in [(9, 5), (10, 7), (7, 9), (8, 10), (5, 10)]:
        px(im, x, y, c)
        px(im, x + 1, y, light if (x + y) % 2 else dark)
    return im


def ic_pile(c, light, dark):
    im = new()
    d = ImageDraw.Draw(im)
    d.polygon([(2, 12), (4, 8), (6, 5), (8, 3), (10, 5), (12, 8), (14, 12)], fill=rgba(OUTLINE))
    d.polygon([(3, 12), (5, 8), (7, 6), (8, 5), (10, 7), (12, 9), (13, 12)], fill=rgba(c))
    d.polygon([(8, 5), (10, 7), (12, 9), (9, 9), (7, 7)], fill=rgba(light))
    for (x, y) in [(5, 11), (8, 11), (10, 11), (6, 9), (9, 8)]:
        px(im, x, y, dark if (x + y) % 2 else light)
    return im


def ic_dough():
    im = new()
    d = ImageDraw.Draw(im)
    d.ellipse([2, 5, 13, 13], fill=rgba(OUTLINE))
    d.ellipse([3, 6, 12, 12], fill=rgba((226, 198, 150)))
    d.ellipse([5, 7, 9, 10], fill=rgba((244, 224, 184)))
    px(im, 6, 8, (255, 244, 220))
    px(im, 10, 11, (190, 156, 108))
    return im


def ic_whisk():
    im = new()
    d = ImageDraw.Draw(im)
    d.line([(3, 14), (8, 9)], fill=rgba(OUTLINE), width=3)
    d.line([(3, 13), (8, 8)], fill=rgba(PAL["wood"][0]), width=1)
    for dx in (-2, 0, 2):
        d.ellipse([6 + dx, 1, 11 + dx, 9], outline=rgba(OUTLINE), width=2)
        d.ellipse([6 + dx, 1, 11 + dx, 9], outline=rgba(PAL["iron"][1]), width=1)
    px(im, 8, 4, PAL["iron"][2])
    return im


def ic_propeller():
    im = new()
    d = ImageDraw.Draw(im)
    # blades
    for pts in ([(7, 1), (9, 1), (9, 6), (7, 6)], [(7, 10), (9, 10), (9, 15), (7, 15)],
                [(1, 7), (1, 9), (6, 9), (6, 7)], [(10, 7), (10, 9), (15, 9), (15, 7)]):
        d.polygon([(pts[0][0] - 1, pts[0][1] - 1), (pts[1][0] + 1, pts[1][1] - 1),
                   (pts[2][0] + 1, pts[2][1] + 1), (pts[3][0] - 1, pts[3][1] + 1)], fill=rgba(OUTLINE))
    for (x0, y0, x1, y1) in [(7, 1, 9, 6), (7, 10, 9, 15), (1, 7, 6, 9), (10, 7, 15, 9)]:
        d.rectangle([x0, y0, x1, y1], fill=rgba(PAL["iron"][0]))
        px(im, x0, y0, PAL["iron"][2])
    d.rectangle([5, 5, 10, 10], fill=rgba(OUTLINE))
    d.rectangle([6, 6, 9, 9], fill=rgba(PAL["andesite"][0]))
    px(im, 7, 7, PAL["zinc"][2])
    px(im, 8, 8, PAL["andesite"][1])
    return im


def ic_tube():
    im = new()
    d = ImageDraw.Draw(im)
    d.rectangle([5, 2, 10, 11], fill=rgba(OUTLINE))
    d.rectangle([6, 3, 9, 10], fill=rgba((140, 200, 220)))
    d.rectangle([7, 4, 8, 9], fill=rgba((210, 240, 250)))
    d.line([(7, 5), (8, 8), (7, 9)], fill=rgba((255, 170, 60)))
    px(im, 7, 4, (255, 255, 255))
    d.rectangle([4, 10, 11, 14], fill=rgba(OUTLINE))
    d.rectangle([5, 11, 10, 13], fill=rgba(PAL["iron"][1]))
    for x in (6, 8, 10):
        px(im, x, 12, PAL["iron"][2])
    return im


def ic_hand():
    im = new()
    d = ImageDraw.Draw(im)
    c, light, dark = PAL["brass"]
    d.ellipse([4, 7, 12, 14], fill=rgba(OUTLINE))
    d.ellipse([5, 8, 11, 13], fill=rgba(c))
    for i, x in enumerate((4, 7, 10)):
        d.rectangle([x - 1, 3 - (i % 2), x + 1, 8], fill=rgba(OUTLINE))
        d.rectangle([x, 4 - (i % 2), x, 7], fill=rgba(light if i == 1 else c))
    d.rectangle([2, 6, 4, 9], fill=rgba(OUTLINE))
    px(im, 3, 7, c); px(im, 3, 8, c)
    d.rectangle([2, 12, 13, 14], fill=rgba(OUTLINE))
    d.rectangle([3, 12, 12, 13], fill=rgba(dark))
    px(im, 7, 10, (255, 236, 170))
    return im


def ic_wrench():
    im = new()
    d = ImageDraw.Draw(im)
    g, gl, gd = PAL["gold"]
    d.line([(3, 13), (11, 5)], fill=rgba(OUTLINE), width=5)
    d.line([(3, 13), (11, 5)], fill=rgba(g), width=3)
    d.line([(4, 12), (8, 8)], fill=rgba(gl), width=1)
    # jaw
    d.pieslice([8, 1, 15, 8], 200, 110, fill=rgba(OUTLINE))
    d.line([(11, 3), (13, 5)], fill=rgba(OUTLINE), width=3)
    d.pieslice([9, 2, 14, 7], 200, 110, fill=rgba(g))
    d.ellipse([11, 4, 12, 5], fill=rgba((0, 0, 0, 0)))
    px(im, 13, 2, gl)
    # wooden grip
    d.line([(2, 14), (5, 11)], fill=rgba(PAL["wood"][1]), width=3)
    px(im, 3, 12, PAL["wood"][2])
    return im


def ic_goggles():
    im = new()
    d = ImageDraw.Draw(im)
    # strap
    d.line([(1, 7), (14, 7)], fill=rgba(OUTLINE), width=2)
    d.line([(1, 7), (14, 7)], fill=rgba(PAL["darkwood"][0]), width=1)
    # lenses
    for cx in (5, 11):
        d.ellipse([cx - 4, 4, cx + 4, 12], fill=rgba(OUTLINE))
        d.ellipse([cx - 3, 5, cx + 3, 11], fill=rgba(PAL["gold"][0]))
        d.ellipse([cx - 2, 6, cx + 2, 10], fill=rgba((150, 208, 224)))
        px(im, cx - 1, 7, (240, 252, 255))
        px(im, cx, 7, (200, 236, 246))
        px(im, cx + 1, 8, (96, 150, 174))
    px(im, 8, 8, OUTLINE)
    px(im, 7, 8, PAL["gold"][1])
    return im


def ic_andesite_alloy():
    im = new()
    d = ImageDraw.Draw(im)
    d.ellipse([2, 3, 13, 13], fill=rgba(OUTLINE))
    d.ellipse([3, 4, 12, 12], fill=rgba(PAL["andesite"][0]))
    d.ellipse([4, 5, 9, 9], fill=rgba(PAL["zinc"][0]))
    d.ellipse([6, 7, 10, 11], fill=rgba(PAL["andesite"][0]))
    px(im, 5, 5, PAL["zinc"][2]); px(im, 6, 5, PAL["zinc"][2])
    px(im, 9, 10, PAL["andesite"][1]); px(im, 10, 9, PAL["andesite"][1])
    # gear notch overlay
    for (x, y) in [(7, 2), (8, 2), (2, 8), (13, 8), (7, 13), (8, 13)]:
        px(im, x, y, PAL["iron"][0])
    return im


def build_item_textures():
    T = {}
    T["create_andesite_alloy"] = ic_andesite_alloy()
    T["create_zinc_ingot"] = ic_ingot(*PAL["zinc"])
    T["create_zinc_nugget"] = ic_nugget(*PAL["zinc"])
    T["create_raw_zinc"] = ic_raw(PAL["zinc"][0], PAL["zinc"][2], PAL["zinc"][1])
    T["create_crushed_raw_zinc"] = ic_pile(PAL["zinc"][0], PAL["zinc"][2], PAL["zinc"][1])
    T["create_brass_ingot"] = ic_ingot(*PAL["brass"])
    T["create_brass_nugget"] = ic_nugget(*PAL["brass"])
    T["create_brass_sheet"] = ic_sheet(*PAL["brass"])
    T["create_copper_sheet"] = ic_sheet(*PAL["copper"])
    T["create_iron_sheet"] = ic_sheet(*PAL["iron"])
    T["create_golden_sheet"] = ic_sheet(*PAL["gold"])
    T["create_wheat_flour"] = ic_pile((232, 224, 204), (250, 246, 234), (194, 184, 162))
    T["create_dough"] = ic_dough()
    T["create_whisk"] = ic_whisk()
    T["create_electron_tube"] = ic_tube()
    T["create_propeller"] = ic_propeller()
    T["create_brass_hand"] = ic_hand()
    T["create_wrench"] = ic_wrench()
    T["create_goggles"] = ic_goggles()
    return T


def build_pack_icon(title="C", accent=(212, 162, 68)):
    """128x128 icon for the packs."""
    W = 128
    im = Image.new("RGBA", (W, W), (34, 36, 42, 255))
    d = ImageDraw.Draw(im)
    for i in range(0, W, 16):
        d.line([(i, 0), (i, W)], fill=(44, 46, 54, 255))
        d.line([(0, i), (W, i)], fill=(44, 46, 54, 255))
    d.rectangle([8, 8, W - 9, W - 9], outline=accent + (255,), width=4)
    # big cog
    cx = cy = W // 2
    import math as _m
    for k in range(8):
        a = 2 * _m.pi * k / 8
        x = cx + _m.cos(a) * 48
        y = cy + _m.sin(a) * 48
        d.rectangle([x - 9, y - 9, x + 9, y + 9], fill=accent + (255,), outline=(28, 24, 22, 255))
    d.ellipse([cx - 42, cy - 42, cx + 42, cy + 42], fill=(134, 136, 136, 255), outline=(28, 24, 22, 255), width=4)
    d.ellipse([cx - 28, cy - 28, cx + 28, cy + 28], fill=(70, 74, 82, 255), outline=(28, 24, 22, 255), width=3)
    d.ellipse([cx - 10, cy - 10, cx + 10, cy + 10], fill=accent + (255,), outline=(28, 24, 22, 255), width=3)
    return im
