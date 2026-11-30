#!/usr/bin/env python3
"""Ricostruisce pan.js da strumenti/pan.src.js inserendo i confini (strumenti/regioni.json).
Uso (dalla cartella del repository):  python3 strumenti/build-pan.py
Poi aumentare ?v= di pan.js in index.html."""
import pathlib
r = pathlib.Path(__file__).resolve().parent
src = (r / 'pan.src.js').read_text(encoding='utf-8')
reg = (r / 'regioni.json').read_text(encoding='utf-8')
assert '__REGIONS__' in src
(r.parent / 'pan.js').write_text(src.replace('__REGIONS__', reg), encoding='utf-8')
print('pan.js ricostruito')
