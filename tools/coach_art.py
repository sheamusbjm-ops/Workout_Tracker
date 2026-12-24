"""Cuts the chosen Coach SHEA drawing into a face crop and a full figure.
Usage: python3 tools/coach_art.py SHEA-Coach-Red.png   (needs Pillow; the original stays out of this repo)"""
import sys
from PIL import Image

OUT = 'src/assets/coach/'
im = Image.open(sys.argv[1]).convert('RGBA')
im.putalpha(im.getchannel('A').point(lambda v: 0 if v < 40 else v))
im.paste((0, 0, 0, 0), (0, 1577, im.width, im.height))  # specks under the shoes
im.crop((290, 15, 690, 415)).resize((200, 200), Image.LANCZOS).save(OUT + 'face.webp', quality=80, method=6)
im.crop((90, 20, 900, 1580)).resize((405, 780), Image.LANCZOS).save(OUT + 'full.webp', quality=75, method=6)
