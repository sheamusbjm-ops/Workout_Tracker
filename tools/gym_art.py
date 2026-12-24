"""Cuts the My Gym room into layers. Usage: python tools/gym_art.py SHEA-Gym-Equipment.png SHEA-Gym-Progression.png

The two sheets are flat pictures by ChatGPT with an example character painted in. This removes the character and the
rack, lifts out the rack levels and the milestone decor, recolors the Elite rack and draws a front desk, because the
player's own coach is drawn from the waist up. Clean layers from the artist should replace all of it.
Writes src/assets/gym/*.webp, all 595 by 516 pixels so they stack without offsets. Needs numpy and Pillow.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).parent.parent / 'src/assets/gym'
equipment, progression = (Image.open(p).convert('RGB') for p in sys.argv[1:3])
L, R = equipment.crop((22, 147, 617, 663)), equipment.crop((637, 147, 1232, 663))  # before, after
P = [progression.crop(b) for b in ((4, 50, 764, 508), (773, 50, 1533, 508), (4, 561, 764, 1019), (773, 561, 1533, 1019))]
P0 = P[0]
c=L.copy()
def cp(src,box,at): c.paste(src.crop(box),at)
def tile(src,box,x0,x1,y):
    t=src.crop(box);w=t.width;x=x0;f=False
    while x<x1:
        s=t.transpose(Image.FLIP_LEFT_RIGHT) if f else t
        c.paste(s.crop((0,0,min(w,x1-x),t.height)),(x,y));x+=w;f=not f
# --- example character out: window panes from further right, then brick, concrete, floor
cp(L,(361,150,487,276),(194+0,150))
c.paste(L.crop((186,150,200,276)),(186,150))
tile(L,(316,276,357,331),186,320,276)      # brick under the sill
tile(L,(314,330,357,387),186,320,330)       # concrete
tile(L,(316,387,358,441),205,318,387); [tile(L,(316,390,357,430),200,332,y) for y in (430,470)];tile(L,(316,390,357,396),200,332,510)
# --- rack out
tile(L,(316,284,357,331),350,531,284)
tile(L,(314,330,357,387),350,531,330)
tile(L,(316,387,358,443),350,595,387)
cp(P0,(700,232,749,356),(546,286))
for y in range(280,388,40): c.paste(L.crop((529,230,547,230+min(40,388-y))),(529,y))
# mat back on top
mat=[(328,443),(557,443),(586,497),(586,503),(360,503),(330,452)]
m=Image.new('L',L.size,0);ImageDraw.Draw(m).polygon(mat,fill=255);c.paste(L,(0,0),m)

hull2=[(369,266),(378,252),(556,248),(566,262),(566,274),(584,275),(589,433),(576,438),(574,446),(551,466),(521,463),(516,452),(336,444),(318,444),(315,433),(322,428),(354,280),(369,277)]
hull1=[(395,302),(405,291),(556,294),(559,314),(577,317),(579,438),(556,442),(531,444),(527,428),(384,420),(383,434),(359,434),(358,424),(374,318),(397,317)]
def cut(src,h):
    m=Image.new('L',L.size,0);ImageDraw.Draw(m).polygon(h,fill=255);o=Image.new('RGBA',L.size,(0,0,0,0));o.paste(src,(0,0),m);return o
r1=cut(L,hull1);r2=cut(R,hull2)
a=np.array(r2).astype(float);r,g,b,al=[a[...,i] for i in range(4)]
red=(r>60)&(r>g*2.6)&(r>b*2.0)&(al>0)
v=r.copy()
gold=np.stack([np.clip(v*1.12+20,0,255),np.clip(v*0.80+12,0,255),np.clip(v*0.26,0,255)],-1);dark=np.stack([v*0.27,v*0.25,v*0.27],-1)
yy,xx=np.mgrid[0:516,0:595]
# uprights turn black with gold edges, shelves gold
vb=np.array(Image.fromarray(np.where(red,v,0).astype('uint8')).filter(ImageFilter.MedianFilter(5))).astype(float);hi=(vb>128)
out=np.where(hi[...,None],gold,dark)
a[...,:3]=np.where(red[...,None],out,a[...,:3]);r3=Image.fromarray(a.astype('uint8'),'RGBA')

def lift(img,box,test,grow,size=None):
    k=img.crop(box);z=np.array(k).astype(int);m=Image.fromarray((test(z[...,0],z[...,1],z[...,2])*255).astype('uint8'))
    if grow:m=m.filter(ImageFilter.MaxFilter(grow))
    o=k.convert('RGBA');o.putalpha(m);return o.resize(size,0) if size else o
def layer(*items):
    o=Image.new('RGBA',L.size,(0,0,0,0))
    for im,at in items:o.alpha_composite(im,at)
    return o
white=lambda r,g,b:(r>140)&(g>125)&(b>105)
gold_=lambda r,g,b:(r>110)&(g>70)&(r-b>62)&(g*1.75>r)
neon=lambda r,g,b:(r>175)&(r-g>70)
t1=lift(P[1],(588,118,636,186),white,0);t2=lift(P[2],(675,98,732,200),white,0);t3=lift(P[3],(675,88,742,210),white,0)
s1=(int(t1.width*.75),int(t1.height*.75))
tr=lift(P[2],(58,60,142,117),gold_,5)
ne=lift(P[3],(298,44,466,99),neon,3)
d1=layer((t1.resize(s1,0),(552,130)));d2=layer((t2.resize((43,77),0),(549,130)),(tr,(8,95)));d3=layer((t3.resize((45,84),0),(548,130)),(tr,(8,95)),(ne,(322,104)))
# a front desk: the coach is drawn from the waist up
desk=Image.new('RGBA',(80,72),(0,0,0,0));g=ImageDraw.Draw(desk);K=(20,14,14,255)
g.rectangle((0,0,79,9),fill=K);g.rectangle((1,1,78,3),fill=(205,133,69,255));g.rectangle((1,4,78,8),fill=(150,86,42,255))
for x in (9,30,52,70):g.line((x,1,x+3,3),fill=(174,106,54,255))
g.rectangle((3,10,76,71),fill=K)
for i,x in enumerate(range(4,76,12)):
    g.rectangle((x,10,min(x+10,75),70),fill=[(116,67,35,255),(106,60,32,255),(124,73,38,255)][i%3]);g.line((x,10,x,70),fill=(146,88,48,255))
    for y in range(17+i%3*5,68,19):g.line((x+4,y,x+7,y),fill=(88,49,27,255))
g.rectangle((4,10,75,12),fill=(74,42,25,255));g.rectangle((3,66,76,71),fill=K);g.rectangle((4,67,75,70),fill=(62,58,62,255))
desk=desk.resize((160,144),0);sh=Image.new('RGBA',L.size,(0,0,0,0));ImageDraw.Draw(sh).polygon([(178,489),(350,489),(362,497),(190,497)],fill=(20,12,14,120))
dk=layer((sh,(0,0)),(desk,(185,350)))

OUT.mkdir(parents=True, exist_ok=True)
layers = dict(room=c, rack1=r1, rack2=r2, rack3=r3, decor1=d1, decor2=d2, decor3=d3, desk=dk)
for name, img in layers.items():
    img.save(OUT / f'{name}.webp', lossless=False, quality=88, method=6, alpha_quality=100, exact=False)
coin = equipment.crop((486, 69, 534, 119)).convert('RGBA')
z = np.array(coin).astype(int)
z[..., 3] = np.where(np.asarray(Image.fromarray(((z[..., 0] > 70) * 255).astype('uint8')).filter(ImageFilter.MaxFilter(3))) > 0, 255, 0)
Image.fromarray(z.astype('uint8'), 'RGBA').save(OUT / 'coin.webp', lossless=True)
