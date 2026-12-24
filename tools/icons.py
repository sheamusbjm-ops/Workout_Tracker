"""Draws the app icons in public/ from the SHEA mark (MARK_PATH in src/components/Logo.tsx). Needs Pillow. Run from the repo root."""
from PIL import Image, ImageDraw

RED, WHITE = '#dc1238', '#ffffff'
PATH = 'M10.3 2h6.4L10 30H3.6zM19.7 6h5.8l-4.8 20h-5.8zM.7 14h4l-.95 4H0zM26.8 14h5.2l-.95 4h-5.2z'
# The same four shapes as corner points, on a 32 by 32 square.
SHAPES = [
    [(10.3, 2), (16.7, 2), (10, 30), (3.6, 30)], [(19.7, 6), (25.5, 6), (20.7, 26), (14.9, 26)],
    [(.7, 14), (4.7, 14), (3.75, 18), (0, 18)], [(26.8, 14), (32, 14), (31.05, 18), (25.85, 18)],
]
SIZE = 0.64  # share of the icon's width; stays inside the circle Android may cut to
OFFSET = (1 - SIZE) / 2

def png(size, path):
    big = size * 4
    image = Image.new('RGB', (big, big), RED)
    draw = ImageDraw.Draw(image)
    for shape in SHAPES:
        draw.polygon([(big * (OFFSET + SIZE * x / 32), big * (OFFSET + SIZE * y / 32)) for x, y in shape], fill=WHITE)
    image.resize((size, size), Image.LANCZOS).quantize(16, dither=Image.Dither.NONE).save(path, optimize=True)

svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="{RED}"/><path fill="{WHITE}" transform="translate({512 * OFFSET:.2f} {512 * OFFSET:.2f}) scale({512 * SIZE / 32:.2f})" d="{PATH}"/></svg>\n'
for name in ('public/icons/icon.svg', 'public/favicon.svg'):
    with open(name, 'w') as f:
        f.write(svg)
png(180, 'public/icons/apple-touch-icon.png')
png(192, 'public/icons/icon-192.png')
png(512, 'public/icons/icon-512.png')
