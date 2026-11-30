#!/usr/bin/env python3
"""Crea le icone dell'app da un logo PNG trasparente.
Uso:  python3 icone.py logo.png  [colore_fondo_alto colore_fondo_basso]   (es. 2e261f 15110f)
Produce in ./icone/: icona-192/512 (normali), icona-maskable-192/512 (con margine per Android), apple-touch-icon.png (180)."""
import sys, os
from PIL import Image, ImageDraw, ImageFilter
src = Image.open(sys.argv[1]).convert('RGBA'); src = src.crop(src.getbbox())
c1 = tuple(int(sys.argv[2][i:i + 2], 16) for i in (0, 2, 4)) if len(sys.argv) > 2 else (46, 38, 33)
c2 = tuple(int(sys.argv[3][i:i + 2], 16) for i in (0, 2, 4)) if len(sys.argv) > 3 else (16, 13, 12)
os.makedirs('icone', exist_ok=True)
def icon(S, scale):
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for y in range(S):
        t = y / S; d.line([(0, y), (S, y)], fill=tuple(int(c1[k] + (c2[k] - c1[k]) * t) for k in range(3)) + (255,))
    glow = Image.new('RGBA', (S, S), (0, 0, 0, 0)); ImageDraw.Draw(glow).ellipse([0, -S * .3, S, S * .35], fill=(255, 240, 225, 38)); im = Image.alpha_composite(im, glow.filter(ImageFilter.GaussianBlur(S * .1)))
    w = int(S * scale); h = int(src.height * w / src.width)
    if h > S * scale: h = int(S * scale); w = int(src.width * h / src.height)
    im.alpha_composite(src.resize((w, h), Image.LANCZOS), ((S - w) // 2, (S - h) // 2)); return im
icon(512, .70).save('icone/icona-512.png', optimize=True); icon(192, .70).save('icone/icona-192.png', optimize=True)
icon(512, .56).save('icone/icona-maskable-512.png', optimize=True); icon(192, .56).save('icone/icona-maskable-192.png', optimize=True)
icon(180, .68).convert('RGB').save('icone/apple-touch-icon.png', optimize=True)
print('icone create in ./icone')
