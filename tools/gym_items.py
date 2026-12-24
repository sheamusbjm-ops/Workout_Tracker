"""Cuts the bench and the power rack out of ChatGPT's progression sheet. Usage: python3 -I tools/gym_items.py SHEA-Gym-Progression.png

The sheet is one flat picture, so the outlines below were traced by hand. The red paint is the Steel level; Basic and Elite
are the same drawing recolored. Clean art from the artist should replace this.
Writes src/assets/gym/{bench,power}{1,2,3}.webp, cropped tight: src/components/GymRoom.tsx says where they stand. Needs numpy and Pillow.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

OUT = Path(__file__).parent.parent / 'src/assets/gym'
sheet = Image.open(sys.argv[1]).convert('RGB')
S = 3  # outlines are in thirds of a pixel


def cut(origin, size, shapes, ellipses=(), rounded=()):
    """The part of the sheet inside the shapes. A shape is a box (x0, y0, x1, y1) or a list of points."""
    mask = Image.new('L', (size[0] * S, size[1] * S), 0)
    pen = ImageDraw.Draw(mask)
    for s in shapes:
        pen.polygon(s, fill=255) if isinstance(s, list) else pen.rectangle(s, fill=255)
    for e in ellipses:
        pen.ellipse(e, fill=255)
    for r in rounded:
        pen.rounded_rectangle(r, 26, fill=255)
    out = sheet.crop((*origin, origin[0] + size[0], origin[1] + size[1])).convert('RGBA')
    out.putalpha(mask.resize(size, Image.BOX).point(lambda v: 255 if v >= 128 else 0))
    return out


power = cut((420, 640), (260, 290), [
    (157, 42, 213, 790), (154, 776, 222, 831), (545, 44, 602, 790), (543, 776, 618, 831), (205, 70, 550, 124),  # front frame
    [(104, 92), (150, 84), (160, 100), (160, 745), (104, 745)], (50, 734, 130, 792), [(120, 748), (160, 755), (160, 805), (120, 785)],  # back left
    (476, 118, 524, 785), [(456, 734), (500, 734), (550, 752), (550, 802), (456, 785)],  # back right
    (210, 622, 486, 666), [(495, 625), (550, 632), (550, 692), (495, 668)], (212, 152, 480, 170),  # crossbars
    [(210, 120), (252, 120), (214, 158)], [(434, 120), (478, 120), (478, 205), (455, 180)], [(520, 120), (548, 120), (548, 166)],  # braces
    (12, 390, 58, 424), (140, 396, 550, 421), (172, 386, 216, 428), (540, 386, 606, 430), (686, 388, 712, 424), (28, 624, 60, 658),  # bar
], rounded=[(46, 311, 147, 498), (50, 542, 147, 733), (596, 314, 692, 498)])

PAD = [(338, 446), (500, 404), (650, 384), (788, 384), (797, 398), (797, 438), (735, 458), (480, 502), (340, 494)]
bench = cut((1195, 220), (338, 260), [
    (468, 50, 528, 575), (520, 538, 578, 568), (810, 36, 882, 622), [(780, 618), (880, 594), (947, 596), (947, 642), (832, 671), (780, 664)],  # posts
    (325, 208, 375, 243), (455, 212, 840, 242), (458, 204, 500, 252), (790, 212, 835, 262), (932, 214, 1008, 252),  # bar
    PAD, [(393, 490), (468, 500), (448, 650), (383, 650)], [(338, 650), (478, 646), (482, 694), (440, 707), (338, 698)],
    [(455, 580), (692, 543), (692, 592), (455, 634)], (668, 455, 730, 590), [(716, 528), (815, 540), (815, 610), (716, 590)], (735, 435, 745, 460),
], ellipses=[(364, 135, 478, 323), (830, 123, 976, 346)])
pad = Image.new('L', (338 * S, 260 * S), 0)
ImageDraw.Draw(pad).polygon(PAD, fill=255)
pad = np.array(pad.resize((338, 260), Image.BOX)) >= 128


def levels(img, padding=None):
    a = np.array(img).astype(float)
    r, g, b, alpha = (a[..., i] for i in range(4))
    red = (r > 55) & (r > g * 2) & (r > b * 1.8) & (alpha > 0)
    worn = np.stack([r * .62 + 18, r * .55 + 14, r * .50 + 12], -1)
    spots = np.random.default_rng(4).random((r.shape[0] // 2 + 1, r.shape[1] // 2 + 1)) > .93
    rust = np.kron(spots, np.ones((2, 2)))[:r.shape[0], :r.shape[1]] > 0
    worn = np.where(rust[..., None], np.stack([r * .66, r * .38, r * .22], -1), worn)
    gold = np.stack([r * 1.05 + 15, r * .76 + 8, r * .24], -1)
    if padding is not None:  # a black cushion on the gold frame
        gold = np.where(padding[..., None], np.stack([r * .30, r * .27, r * .29], -1), gold)
    for paint in (worn, None, gold):
        c = a.copy()
        if paint is not None:
            c[..., :3] = np.where(red[..., None], np.clip(paint, 0, 255), c[..., :3])
        yield Image.fromarray(c.astype('uint8'), 'RGBA')


for name, img, padding, scale in (('bench', bench, pad, .80), ('power', power, None, .86)):
    box = img.getbbox()
    for i, level in enumerate(levels(img, padding), 1):
        level = level.crop(box)
        level = level.resize((round(level.width * scale), round(level.height * scale)), Image.BOX)
        level.save(OUT / f'{name}{i}.webp', quality=88, method=6)
        print(name, i, level.size, (OUT / f'{name}{i}.webp').stat().st_size)
