"""Cuts ChatGPT's animated player sheets into recolorable pictures for src/assets/player.
Usage: python3 -I tools/player_art.py <art pack folder> src/assets/player   (needs numpy and Pillow; the art pack stays out of this repo)
Shirt, number and accent (headband, socks, shoes) pixels get key colors that src/logic/playerSheet.ts swaps for the player's choices.
Only what the app can really know about is taken: Train, Eat, Check-in and Idle, and the three workout badges."""
import sys
import numpy as np
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
h = lambda s: tuple(int(s[i:i+2], 16) for i in (0, 2, 4))
HAIR = ['4b2927', '6d3c31', '955035', 'b16740', '965137', '854333']
STEEL = [h('393747'), h('8b92ac'), h('646778'), h('232133')]
KEY = dict(shirt=[(250,1,0),(250,2,0),(250,3,0)], accent=[(250,1,9),(250,2,9),(250,3,9)])
REDS = [h('ff4c45'), h('cc1836'), h('841c35')]
eq = lambda f, c: (f[..., :3] == c).all(-1) & (f[..., 3] > 0)
def near(m):
    r = m.copy(); r[1:] |= m[:-1]; r[:-1] |= m[1:]; r[:, 1:] |= m[:, :-1]; r[:, :-1] |= m[:, 1:]; return r
def parts(m):
    seen = np.zeros_like(m); 
    for y, x in zip(*np.where(m)):
        if seen[y, x]: continue
        st, p = [(y, x)], []; seen[y, x] = True
        while st:
            a, b = st.pop(); p.append((a, b))
            for c, d in ((a+1,b),(a-1,b),(a,b+1),(a,b-1)):
                if 0 <= c < 80 and 0 <= d < 160 and m[c, d] and not seen[c, d]: seen[c, d] = True; st.append((c, d))
        yield p
for name in ['Train', 'Eat', 'Idle', 'Check-in']:
    a = np.array(Image.open(f'{src}/{name}.png').convert('RGBA'))
    for r in range(6):
        for c in range(8):
            f = a[r*80:r*80+80, c*160:c*160+160]
            hair = np.zeros(f.shape[:2], bool)
            for col in HAIR[1:]: hair |= eq(f, h(col))
            top = np.where(hair)[0].min() - 1
            # The mouth shares the hair's brown. Give it its own brown so it never turns pink or blond.
            for p in parts(eq(f, h(HAIR[0]))):
                if len(p) < 14 and min(y for y, _ in p) > top + 18:
                    for y, x in p: f[y, x, :3] = h('4b2928')
            steel = np.zeros_like(hair)
            for s in STEEL: steel |= eq(f, s)
            red = eq(f, REDS[0]) | eq(f, REDS[1]) | eq(f, REDS[2])
            for p in parts(red):
                m = np.zeros_like(red); m[tuple(zip(*p))] = True
                ys = [y for y, _ in p]
                if name == 'Train' and (near(m) & steel).any(): continue        # stripe on a dumbbell
                if min(ys) >= 62: part = 'accent'
                elif max(ys) <= top + 16: part = 'accent'
                elif name == 'Eat' and min(ys) >= 48 and (near(m) & (eq(f, h('7fc65e')) | eq(f, h('fff2ce')) | eq(f, h('ffb62e')))).any() and len(p) < 12: continue   # food
                elif name == 'Check-in' and min(ys) >= 58: continue             # bookmark
                else: part = 'shirt'
                for i, col in enumerate(REDS):
                    f[m & eq(f, col)] = (*KEY[part][i], 255)
            if name == 'Eat': f[48:62][eq(f[48:62], KEY['shirt'][0])] = (*REDS[0], 255)   # tomato in the bowl
            shirt = eq(f, KEY['shirt'][0]) | eq(f, KEY['shirt'][1]) | eq(f, KEY['shirt'][2])
            for p in parts(eq(f, h('fff2ce'))):                                  # number and collar
                if len(p) < 30 and min(y for y, _ in p) > top + 18:
                    m = np.zeros_like(red); m[tuple(zip(*p))] = True
                    if (near(m) & shirt).any(): f[m] = (250, 4, 0, 255)
    Image.fromarray(a).save(f'{out}/{name.lower()}.png', optimize=True)
Image.open(f'{src}/Badges.png').convert('RGBA').crop((0, 0, 96, 768)).save(f'{out}/badges.png', optimize=True)
# The middle of the kitchen, in the same shape as the gym room.
kitchen = Image.open(f'{src}/Rooms.png').convert('RGB').crop((0, 512, 1024, 1024)).crop((217, 0, 807, 512))
kitchen.save(f'{out}/kitchen.webp', quality=90, method=6)
