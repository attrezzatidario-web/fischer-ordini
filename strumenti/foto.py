#!/usr/bin/env python3
"""Crea foto.json: codice articolo Fischer -> foto ufficiale, nome, variante, scheda su fischer.it.
Fonte: il catalogo pubblico Fischer (cat-fischer.json di Centro di Costo, preso da fischer.it).
Niente prezzi: si tengono solo nome, variante, categoria, frase descrittiva, foto e link.
Uso: python3 strumenti/foto.py ../centrodicosto-app/cat-fischer.json"""
import json, sys, os

src = sys.argv[1] if len(sys.argv) > 1 else '../centrodicosto-app/cat-fischer.json'
d = json.load(open(src, encoding='utf-8'))
PRE = 'Product%20Pictures/'
imgs, iix, fams, fix, codes = [], {}, [], {}, {}
for it in d['items']:
    fk = it['id']
    if fk not in fix:
        fix[fk] = len(fams)
        fams.append([it.get('n', ''), it.get('cl', ''), it.get('sc', ''), (it.get('url') or '').replace('https://www.fischer.it/it-it/prodotti/', '')])
    for c in it['c']:
        cod, var, img = c[0], c[1] or '', c[4] or ''
        if not img:
            continue
        img = img[len(PRE):] if img.startswith(PRE) else '/' + img
        if img not in iix:
            iix[img] = len(imgs); imgs.append(img)
        codes[cod.lstrip('0')] = [iix[img], fix[fk], var]
out = {'v': d.get('v', ''), 'img': d['imgPre'] + PRE, 'web': 'https://www.fischer.it/it-it/prodotti/', 'i': imgs, 'f': fams, 'c': codes}
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'foto.json')
json.dump(out, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(f'{len(codes)} codici, {len(imgs)} foto, {len(fams)} prodotti -> foto.json ({os.path.getsize(dst)//1024} KB)')
