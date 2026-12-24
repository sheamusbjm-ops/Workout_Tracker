"""Draws the coach's swappable parts and writes src/components/coachParts.ts.

Run from the repository root:  python3 tools/coach_parts.py   (needs numpy and Pillow)
The jacked body is tools/coach_body.txt, one letter per pixel. Everything else is drawn here in the same style.
Every pixel is saved as a color role (skin, hair, shirt), so the app can recolor any part.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw

N = 79
Y, X = np.mgrid[0:N, 0:N]
X, Y = X + .5, Y + .5
# a outline | b c d skin: light, base, shade | e f g hair: light, base, dark | i j shirt: base, shade | k letters | l white | m iris | n glasses | D lips
EMPTY = '.'


def spline(p, n=24):
    p = np.array(p, float)
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    o = []
    for i in range(1, len(q) - 2):
        a, b, c, d = q[i - 1:i + 3]
        for t in np.linspace(0, 1, n, endpoint=False):
            o.append(.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    return np.array(o + [p[-1]])


def limb(*p):
    """A tube through (x, y, radius) points; one point is a circle."""
    m = np.zeros((N, N), bool)
    for x, y, r in (spline(p) if len(p) > 1 else p):
        m |= (X - x) ** 2 + (Y - y) ** 2 <= max(r, .55) ** 2
    return m


def poly(*p):
    im = Image.new('L', (N * 8, N * 8))
    ImageDraw.Draw(im).polygon([(x * 8, y * 8) for x, y in p], fill=255)
    return np.array(im.resize((N, N), Image.BOX)) > 127


def blob(*p):
    """A smooth closed shape through (x, y) points."""
    p = list(p)
    return poly(*spline(p[-2:] + p + p[:2])[24:-24])


def sh(m, dx, dy):
    o = np.zeros_like(m)
    o[max(dy, 0):N + min(dy, 0), max(dx, 0):N + min(dx, 0)] = m[max(-dy, 0):N + min(-dy, 0), max(-dx, 0):N + min(-dx, 0)]
    return o


grow = lambda m: m | sh(m, 1, 0) | sh(m, -1, 0) | sh(m, 0, 1) | sh(m, 0, -1)


class Art:
    def __init__(s, rows=None): s.a = np.full((N, N), EMPTY) if rows is None else np.array([list(r) for r in rows])
    def put(s, m, c): s.a[m] = c; return s
    def form(s, m, c, line='a'): s.put(grow(m), line); return s.put(m, c)
    def path(s, p, c, w=.55, clip=None): m = limb(*[(x, y, w) for x, y in p]); return s.put(m if clip is None else m & clip, c)
    def text(s, x, y, rows):
        """Pixels typed out as letters; '.' leaves what is there."""
        for j, r in enumerate(rows):
            for i, c in enumerate(r):
                if c != '.': s.a[y + j, x + i] = c
        return s
    def rows(s): return [''.join(r) for r in s.a]


LETTERS = {'S': ['.kkkkk', 'kkkkkk', 'kk....', 'kkkkk.', '.kkkkk', '....kk', 'kkkkkk', 'kkkkk.'], 'H': ['kk..kk'] * 3 + ['kkkkkk'] * 2 + ['kk..kk'] * 3,
           'E': ['kkkkk', 'kkkkk', 'kk...', 'kkkk.', 'kkkk.', 'kk...', 'kkkkk', 'kkkkk'], 'A': ['.kkkk.', 'kkkkkk', 'kk..kk', 'kk..kk', 'kkkkkk', 'kkkkkk', 'kk..kk', 'kk..kk']}


def jacked():
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'coach_body.txt')) as f: return Art(f.read().split())


def lean():
    A, big = Art(), jacked()
    # hanging arm
    arm = limb((14.5, 55, 4.4), (12, 61, 4.4), (10, 70, 4), (10.5, 80, 3.6))
    A.form(arm, 'c'); A.put(arm & ~sh(arm, -2, 0), 'd'); A.path([(9, 66), (10, 71), (9, 76)], 'd', clip=arm); A.path([(11, 58), (11, 60)], 'b', clip=arm)
    # flexed arm: the same fist on a slimmer forearm
    fore = limb((59.5, 53, 4), (62.5, 44, 4.2), (62, 35, 3.4), (60.5, 26, 3))
    A.form(fore, 'c'); A.put(fore & ~sh(fore, -1, 0) & (Y > 30), 'd'); A.path([(60, 30), (60.5, 34)], 'd', clip=fore)
    f = sh(big.a != EMPTY, -5, 0) & (blob((49, 26), (50, 19), (55, 14), (61.5, 14.6), (65, 19), (64.6, 25), (61, 29.5), (52, 29)))
    moved = np.full((N, N), EMPTY); moved[:, :-5] = big.a[:, 5:]
    A.put(grow(f) & ~f & ~fore, 'a'); A.a[f] = moved[f]; A.put(f & grow(~f & ~fore) & ~fore, 'a')
    up = limb((48, 47, 5.6), (54, 52, 4.8), (60, 53.5, 4.4)) | limb((55, 48.5, 3.6), (57, 49, 3.4))
    A.form(up, 'c'); A.put(up & ~sh(up, 0, -2), 'd'); A.path([(61, 49.5), (59.5, 51.5), (57, 51.5)], 'd', clip=up); A.path([(54, 46.5), (56, 46.3)], 'b', clip=up)
    # shirt
    body = poly((26, 39.5), (43.5, 39.5), (49, 42), (51.5, 47), (50, 56), (46.5, 66), (46.5, 80), (22.5, 80), (22, 66), (18.5, 56), (17, 47), (19.5, 42))
    left = limb((20, 46, 5.4), (16, 51, 5), (14.5, 56, 4.6)) & (Y < 58 + (X - 14) * .3)
    right = limb((48, 46.5, 5.4), (51, 49.5, 5.2)) & (X < 53 + (Y - 48) * .15)
    for s in (left, right): A.form(s, 'i')
    A.put(left & ~sh(left, 0, -2), 'j'); A.put(right & ~sh(right, 0, -3), 'j')
    A.form(body, 'i'); A.put(body & ~sh(body, -3, 0), 'j')
    for p in ([(20, 60), (23, 68), (24, 78)], [(28, 66), (35, 65)], [(31, 71), (37, 70)], [(40, 74), (42, 67)], [(27, 60.5), (31, 61.5)], [(38, 61.5), (42, 60.5)]): A.path(p, 'j', clip=body)
    A.path([(18, 47), (19.5, 54)], 'a', clip=body)
    # neck and collar, straight from the big body
    neck = np.zeros((N, N), bool); neck[38:47, 21:48] = True
    A.a[neck & (big.a != EMPTY)] = big.a[neck & (big.a != EMPTY)]
    A.put(poly((0, 39), (N, 39), (N, 0), (0, 0)) & (X < 50), EMPTY)
    x = 21
    for ch in 'SHEA': A.text(x, 50, LETTERS[ch]); x += len(LETTERS[ch][0]) + 1
    A.put(np.isin(A.a, ['k']) & ~body, 'i')
    return A


STRONG = poly((26, 12), (30, 9), (39.5, 9), (43.5, 12), (43.5, 29), (42, 32), (38.5, 36), (31, 36), (27.5, 32), (26, 29))
SOFT = poly((26.3, 12), (30, 9), (39.5, 9), (43.2, 12), (43.2, 26.5), (41.5, 30.5), (37, 35.5), (32.5, 35.5), (28, 30.5), (26.3, 26.5))


def face(kind):
    A = Art()
    F = STRONG if kind == 'strong' else SOFT
    neck = poly((29, 28), (41, 28), (41.6, 40), (28.4, 40)) if kind == 'soft' else poly((27, 28), (43, 28), (43, 40), (27, 40))
    A.form(neck, 'c'); A.put(neck & (sh(F, 0, 3) | sh(F, 1, 2)), 'd'); A.put(Y > 39, EMPTY)
    for x, s in ((24.4, 1), (45.1, -1)):
        ear = limb((x, 23.5, 2.2), (x + .4 * s, 26.5, 1.8)); A.form(ear, 'c'); A.path([(x, 23.5), (x + .3 * s, 26)], 'd', .6)
    A.form(F, 'c'); A.put(F & ~sh(F, -2, -1), 'd'); A.put(F & (Y < 13) & (X > 29) & (X < 35), 'b')
    if kind == 'strong':
        A.text(28, 18, ['.ggggg...ggggg.', 'gggggg...gggggg', '...............', '.aaaaa...aaaaa.', 'a.lmal...lmal.a', '..lmal...lmal..', '...dd.....dd...'])
        A.text(33, 22, ['d...', 'd...', 'dbc.', '.bcd', 'dddd'])
        A.text(29, 28, ['a...........a', '.aaaaaaaaaaa.', '.dlllllllllad', '..dlllllllad.', '...ddddddd...'])
        A.text(33, 34, ['.ddd.'])
    else:
        A.text(28, 18, ['..gggg...gggg..', '.g....... ....g.'.replace(' ', ''), 'aaaaaa...aaaaaa', 'a.lmal...lmal.a', '..lmal...lmal..', '..lmml...lmml..', '...dd.....dd...'])
        A.text(34, 24, ['b..', 'bc.', 'ddd'])
        A.text(30, 29, ['a.........a', '.aaaaaaaaa.', '..lllllll..', '...DDDDD...'])
    return A


# Hair is laid out on a wide 58 by 40 pattern and squeezed onto the head.
hx = lambda x: 34.8 + (x - 39) * .64
hy = lambda y: y * .96 + .6
hl = lambda *p: limb(*[(hx(x), hy(y), r * .78 if r > 1 else r) for x, y, r in p])
hb = lambda *p: blob(*[(hx(x), hy(y)) for x, y in p])
ANYFACE = STRONG | SOFT


def mass(A, al, behind=False):
    """Hair in the picture's style: black edge, near-black shade on the far side, a shadow on the forehead."""
    A.put(grow(al) & ~al & (~ANYFACE if not behind else True), 'a')
    if not behind: A.put((sh(al, 0, 1) | sh(al, 1, 1)) & ~al & ANYFACE, 'd')
    A.put(al, 'f'); A.put(al & ~sh(al, -2, -1) & (X > 34), 'g')


def strokes(A, al, dark, light=()):
    for p in dark: A.path([(hx(x), hy(y)) for x, y in p], 'g', .8, al)
    for p in light: A.path([(hx(x), hy(y)) for x, y in p], 'e', .6, al)


def hair(style):
    """Returns (behind the head, in front of it)."""
    B, A = Art(), Art()
    if style == 'short':
        al = hb((23, 23), (22.5, 12), (28, 5.5), (39, 3), (50, 5.5), (55.5, 12), (55, 23), (52.5, 17), (47, 14.5), (31, 14.5), (25.5, 17))
        mass(A, al); strokes(A, al, [[(28, 13), (31, 9)], [(34, 13), (36, 8)], [(41, 13), (43, 8)], [(47, 13), (49, 9)], [(24, 20), (24.5, 14)]], [[(29, 8), (33, 5.5)], [(37, 5), (41, 5)]])
    elif style == 'messy':
        base = hb((22, 22), (20, 13), (26, 6), (39, 3), (52, 6), (58, 13), (56, 22), (52, 14), (39, 12), (26, 14))
        ms = [hl(*l) for l in (((25, 12, 5), (20, 17, 4), (19, 25, .6)), ((53, 12, 5), (58, 17, 4), (59, 24, .6)), ((28, 8, 5), (22, 7, 3.4), (15, 10, .6)), ((50, 8, 5), (57, 7, 3.4), (63, 8, .6)),
              ((38, 7, 5), (40, 4, 3), (47, 1, .6)), ((33, 7, 5), (30, 4, 3), (25, 2, .6)), ((46, 9, 5), (52, 13, 4), (52, 20, .6)), ((43, 10, 5), (46, 14, 3.6), (45, 19, .6)), ((37, 10, 5), (38, 14, 3.6), (36, 19, .6)), ((32, 10, 5), (29, 14, 4), (26, 20, .6)))]
        al = base | np.any(ms, 0); mass(A, al)
        for m in ms: A.put((sh(m, 1, 1) | sh(m, 1, 0)) & al & ~m, 'g'); A.put(m & al, 'f')
        A.put(al & ~sh(al, -2, -1) & (X > 38), 'g'); strokes(A, al, [], [[(27, 9), (31, 6)], [(35, 8), (39, 6)], [(43, 11), (45, 14)]])
    elif style == 'curly':
        pts = [(24, 21), (54, 21), (21, 16), (57, 16), (22, 11), (56, 11), (27, 7), (51, 7), (33, 4), (45, 4), (39, 3), (29, 13), (49, 13), (35, 9), (43, 9), (39, 14), (33, 15), (45, 15)]
        ms = [hl((x, y, 4.6)) for x, y in pts]; al = np.any(ms, 0); mass(A, al)
        for (x, y), m in zip(pts, ms):
            A.put((sh(m, 1, 1) | sh(m, 0, 1) | sh(m, 1, 0)) & al & ~m, 'g'); A.put(m, 'f')
            A.path([(hx(x) - 1.2, hy(y) + .6), (hx(x) - .6, hy(y) - 1), (hx(x) + .8, hy(y) - 1)], 'e' if x < 44 else 'f', .55, m); A.path([(hx(x), hy(y) + .8), (hx(x) + .9, hy(y) + .4)], 'g', .55, m)
    elif style == 'afro':
        ring = [(39 + 23 * np.cos(t), 15 + 14 * np.sin(t)) for t in np.linspace(np.pi * .84, np.pi * 2.16, 15)]
        al = hb((19, 25), (15, 15), (22, 4), (39, 1), (56, 4), (63, 15), (59, 25), (39, 22)) | np.any([hl((x, max(y, 3.2), 4)) for x, y in ring], 0)
        mass(B, al, True)
        f = al & ~blob((25.8, 32), (25.8, 20), (28.5, 16), (34.8, 14.6), (41, 16), (43.8, 20), (43.8, 32)) & (Y < 23)
        A.put(sh(f, 0, 1) & ~f & ANYFACE, 'd'); A.put(f, 'f'); A.put(f & ~sh(f, -3, -1) & (X > 38), 'g')
        for y in range(2, 22, 3):
            for x in range(17 + (y % 2) * 2, 54, 4): A.text(x, y, ['gg', '.g']); A.a[~f] = np.where(np.isin(A.a[~f], ['g']), EMPTY, A.a[~f])
        for x, y in ((25, 5), (29, 3), (22, 9), (33, 5), (27, 9), (21, 14)): A.text(x, y, ['ee', 'e.'])
    else:
        cap = hb((22, 25), (20.5, 13), (25, 6), (33, 3), (45, 3), (53, 6), (57.5, 13), (56, 25), (53, 20), (48, 15), (40, 11), (30, 16), (25, 21))
        if style == 'long':
            back = hb((20, 14), (39, 4), (58, 14), (62, 28), (61, 40), (57, 47.5), (39, 48), (21, 47.5), (17, 40), (16, 28))
            back &= ~poly((27.5, 33), (42, 33), (43, 40), (45, 50), (24.5, 50), (26.5, 40))
            mass(B, back, True); B.put(back & (Y > 12), 'g')
            side = [hl((26, 14, 5), (20, 25, 4.6), (18.5, 36, 4.4), (22, 46, 1.4)), hl((52, 14, 5), (58, 25, 4.6), (59.5, 36, 4.4), (56, 46, 1.4))]
            al = cap | side[0] | side[1]; mass(A, al)
            strokes(A, al, [[(39, 5), (31, 11), (25, 21), (22, 32)], [(41, 5), (48, 11), (53, 20)], [(19, 26), (19, 36), (22, 43)], [(60, 24), (60, 36), (57, 44)], [(55, 22), (56, 32), (56, 40)]], [[(33, 5), (26, 10), (22, 18)], [(21, 24), (20, 31)], [(45, 6), (51, 11)]])
        elif style == 'braids':
            mass(A, cap); strokes(A, cap, [[(27, 17), (33, 9), (38, 4)], [(33, 14), (37, 8), (39, 4)], [(45, 13), (42, 8), (40, 4)], [(51, 17), (46, 9), (41, 4)], [(23, 21), (26, 12), (33, 5)], [(55, 21), (52, 12), (45, 5)]])
            for x0, x1, front in ((26, 24, 0), (52, 54, 0), (21, 17, 1), (57, 61, 1)):
                C = A if front else B
                for k, y in enumerate(np.arange(20, 46 if front else 43, 3.1)):
                    x = x0 + (x1 - x0) * min(1, (y - 20) / 14); m = hl((x, y + .3, 2.9)); C.put(grow(m) & ~m & ((C.a == EMPTY) | (C.a == 'a')), 'a'); C.put(m, 'f'); C.put(m & ~sh(m, -1, -1), 'g'); C.a[int(hy(y)) - 1, int(hx(x)) - 1] = 'e'
        else:
            bun = hl((39, 4.6, 6)); low = sh(cap, 0, 2); A.form(bun, 'f'); A.put(bun & ~sh(bun, -1, -1), 'g'); A.path([(33.5, 3), (35, 1.6)], 'e'); mass(A, low)
            strokes(A, low, [[(37, 8), (31, 12), (25, 21)], [(41, 8), (48, 12), (53, 21)], [(39, 8), (39, 12)]], [[(33, 8.5), (28, 12), (24.5, 18)]])
    return B, A


def beard(style):
    A = Art()
    jaw = STRONG & (Y > 24)
    mouth = poly((29.5, 27.5), (41.5, 27.5), (41, 31), (38.5, 33), (31.5, 33), (29.5, 31))
    if style == 'full':
        m = (jaw & ~poly((27.6, 20), (42, 20), (41.8, 26), (39.5, 27.6), (30.2, 27.6), (27.8, 26))) | poly((27, 30), (42.5, 30), (40.5, 36.5), (37.5, 38.4), (32, 38.4), (29, 36.5))
        A.put(grow(m) & ~m & ~STRONG, 'a'); m &= ~mouth
        A.put(m, 'f'); A.put(m & ~sh(m, -1, -1) & (X > 36), 'g'); A.put(m & (Y.astype(int) % 3 == 0) & (X.astype(int) % 3 == 0), 'g'); A.text(32, 34, ['ggggg'])
    elif style == 'mustache':
        A.text(30, 26, ['...ff.ff...', '.fffffffff.', 'fffggfggfff', 'gg.......gg'])
    elif style == 'stubble':
        m = jaw & ~poly((27.6, 20), (42, 20), (41.6, 28), (28, 28)) & ~mouth
        A.put(m & ((X.astype(int) + Y.astype(int)) % 2 == 0), 'd'); A.put(m & (Y > 34) & ((X.astype(int) + 2 * Y.astype(int)) % 4 == 0), 'g')
    return A


def glasses():
    A = Art()
    for x in (27, 36): A.text(x, 20, ['nnnnnnn', 'n.....n', 'n.....n', 'n.....n', 'n.....n', '.nnnnn.'])
    A.text(34, 21, ['nn']); A.text(24, 21, ['nnn']); A.text(43, 21, ['nnn'])
    return A


BUILDS, FACES = {'jacked': jacked, 'lean': lean}, ('strong', 'soft')
HAIRS, BEARDS = ('short', 'messy', 'curly', 'afro', 'long', 'braids', 'bun'), ('stubble', 'mustache', 'full')


def layers():
    hs = {h: hair(h) for h in HAIRS}
    return {**{f'body_{k}': f() for k, f in BUILDS.items()}, **{f'back_{h}': b for h, (b, _) in hs.items() if (b.a != EMPTY).any()},
            **{f'face_{f}': face(f) for f in FACES}, **{f'beard_{b}': beard(b) for b in BEARDS}, **{f'hair_{h}': f for h, (_, f) in hs.items()}, 'glasses': glasses()}


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'src/components/coachParts.ts'
    with open(out, 'w') as f:
        f.write('// Generated by tools/coach_parts.py. Edit the drawing there, not here.\n')
        f.write(f'/** The coach in layers, {N} by {N} pixels, one color role letter per pixel (see coachColors). Blank ends are cut off. */\n')
        f.write('export const COACH_PARTS: Record<string, readonly string[]> = {\n')
        for name, art in layers().items():
            rows = [r.rstrip(EMPTY) for r in art.rows()]
            while not rows[-1]: rows.pop()
            f.write(f'  {name}: [\n' + ''.join(f"    '{r}',\n" for r in rows) + '  ],\n')
        f.write('}\n')
