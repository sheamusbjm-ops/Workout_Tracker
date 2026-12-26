"""STAND-IN art for the walkable My Gym preview, until ChatGPT's room arrives.
Cuts pieces out of pictures the app already has and draws the rest. Run from the project folder:
python3 tools/gym_world_art.py"""
import random
from PIL import Image, ImageDraw

OUT = 'src/preview/stations/art'
DARK = '#1a1424'

# ---- the room, drawn at twice its size on screen (576 x 440) ----
random.seed(7)
S = 2
room = Image.new('RGB', (576 * S, 440 * S), '#2c262b')
d = ImageDraw.Draw(room)
WALL = 122 * S
P = 4  # one drawn pixel


def box(x0, y0, x1, y1, c):
    d.rectangle((x0, y0, x1 - 1, y1 - 1), fill=c)


BRICKS = ['#6d352f', '#753a32', '#65302c', '#7c4036', '#5e2c2a']
for row, y in enumerate(range(0, WALL - 24, 16)):
    for x in range(-(row % 2) * 20, 576 * S, 40):
        c = random.choice(BRICKS)
        box(x, y, x + 40, y + 16, '#3c2226')
        box(x, y, x + 36, y + 12, c)
        box(x, y, x + 36, y + P, '#8a4c3f' if random.random() < 0.5 else c)
box(0, 0, 576 * S, 16, '#231d24'); box(0, 16, 576 * S, 20, '#48404a')
box(0, WALL - 24, 576 * S, WALL, '#4b454b'); box(0, WALL - 24, 576 * S, WALL - 20, '#6b646a'); box(0, WALL - 4, 576 * S, WALL, '#1b171c')
# Rubber floor tiles, lighter toward the window.
for ty, y in enumerate(range(WALL, 440 * S, 64)):
    for tx, x in enumerate(range(-64, 576 * S, 64)):
        base = 66 - ty * 1 + (4 if (tx + ty) % 2 else 0)
        box(x, y, x + 64, y + 64, (base - 14, base - 20, base - 14))
        box(x, y, x + 60, y + 60, (base, base - 7, base - 1))
        box(x, y, x + 60, y + P, (base + 10, base + 2, base + 8))
        for _ in range(7):
            sx, sy = x + random.randrange(1, 14) * P, y + random.randrange(2, 14) * P
            box(sx, sy, sx + P, sy + P, (base + 14, base + 4, base + 9))

old = Image.open('src/assets/gym/room.webp').convert('RGBA')
glass = old.crop((190, 97, 502, 280))
room.paste(glass.resize((288, 168), Image.LANCZOS), (192 * S - 144, 26))
banner = old.crop((96, 74, 180, 184)).resize((108, 141), Image.LANCZOS)
room.paste(banner, (384 * S - 54, 24))
# Mats that show where each machine stands.
for cx, by in ((192, 190), (384, 190), (192, 332), (384, 332)):
    x0, x1, y0, y1 = (cx - 76) * S, (cx + 76) * S, (by - 44) * S, (by + 28) * S
    box(x0, y0, x1, y1, '#8f1a30'); box(x0 + P, y0 + P, x1 - P, y1 - P, '#1d191e'); box(x0 + 2 * P, y0 + 2 * P, x1 - 2 * P, y1 - 2 * P, '#262127')
# Evening light down the aisle.
light = Image.new('RGBA', room.size)
l = ImageDraw.Draw(light)
for i in range(3):
    for j in range(2):
        x, y = (262 + i * 18) * S, (130 + j * 26) * S
        l.polygon([(x, y), (x + 30, y), (x + 24, y + 42), (x - 6, y + 42)], fill=(255, 176, 96, 46))
room.paste(light, (0, 0), light)
# The SHEA slashes on the floor.
for i in (0, 1):
    x, y = (276 + i * 14) * S, 392 * S
    d.polygon([(x + 16, y), (x + 34, y), (x + 18, y + 48), (x, y + 48)], fill='#8f1a30')
# Way in.
box(258 * S, 430 * S, 318 * S, 440 * S, '#5a4a3a'); box(262 * S, 432 * S, 314 * S, 440 * S, '#79634a')
room.save(f'{OUT}/world.webp', quality=90, method=6)


def rest_bench():
    b = Image.new('RGBA', (64, 36))
    p = ImageDraw.Draw(b)
    p.rectangle((4, 12, 59, 21), fill=DARK); p.rectangle((5, 13, 58, 17), fill='#a8683c'); p.rectangle((5, 13, 58, 13), fill='#d2915a'); p.rectangle((5, 18, 58, 20), fill='#6f3f22')
    for x in (9, 50):
        p.rectangle((x, 21, x + 5, 34), fill=DARK); p.rectangle((x + 1, 21, x + 4, 33), fill='#555776')
    p.rectangle((9, 5, 25, 13), fill=DARK); p.rectangle((10, 6, 24, 12), fill='#fff2ce'); p.rectangle((10, 9, 24, 9), fill='#cac6c4')
    p.rectangle((38, 1, 44, 13), fill=DARK); p.rectangle((39, 4, 43, 12), fill='#42c9ea'); p.rectangle((40, 2, 42, 3), fill='#fff9ec')
    b.save(f'{OUT}/rest.png', optimize=True)


def radio():
    b = Image.new('RGBA', (52, 50))
    p = ImageDraw.Draw(b)
    p.line((35, 12, 46, 1), fill=DARK, width=3); p.line((35, 12, 46, 1), fill='#cac6c4')
    p.rectangle((6, 11, 45, 29), fill=DARK); p.rectangle((7, 12, 44, 28), fill='#c21c34'); p.rectangle((7, 12, 44, 13), fill='#ef5a5f'); p.rectangle((7, 26, 44, 28), fill='#7c1427')
    p.rectangle((10, 16, 25, 25), fill=DARK)
    for y in (17, 19, 21, 23):
        p.line((11, y, 24, y), fill='#8f8f9b')
    p.rectangle((28, 16, 41, 19), fill='#fff2ce'); p.rectangle((33, 16, 33, 19), fill='#c21c34')
    p.ellipse((29, 21, 34, 26), fill=DARK); p.ellipse((36, 21, 41, 26), fill=DARK); p.point((31, 23), fill='#fff9ec'); p.point((38, 23), fill='#fff9ec')
    p.rectangle((2, 30, 49, 48), fill=DARK); p.rectangle((3, 31, 48, 35), fill='#b8804c'); p.rectangle((3, 31, 48, 31), fill='#e0ab70'); p.rectangle((3, 37, 48, 41), fill='#8f5e36'); p.rectangle((3, 43, 48, 47), fill='#75492a')
    for x in (6, 43):
        p.rectangle((x, 33, x + 2, 46), fill='#5a3820')
    b.save(f'{OUT}/radio.png', optimize=True)


def locker():
    b = Image.new('RGBA', (40, 84))
    p = ImageDraw.Draw(b)
    p.rectangle((1, 1, 38, 82), fill=DARK)
    for x in (2, 20):
        p.rectangle((x, 2, x + 17, 80), fill='#4b526e'); p.rectangle((x, 2, x + 17, 3), fill='#7d86a8'); p.rectangle((x, 2, x, 80), fill='#69718f'); p.rectangle((x + 17, 2, x + 17, 80), fill='#2f334b')
        for y in (9, 12, 15, 66, 69, 72):
            p.rectangle((x + 4, y, x + 13, y), fill='#262a40')
        p.rectangle((x + 12, 36, x + 14, 43), fill='#cac6c4'); p.rectangle((x + 12, 43, x + 14, 43), fill=DARK)
    p.rectangle((6, 22, 14, 30), fill='#c21c34')
    b.save(f'{OUT}/locker.png', optimize=True)


rest_bench(); radio(); locker()
