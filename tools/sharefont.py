# The letters the server draws a shared result's preview with (server/shareFont.json): the outlines of the game's own two fonts, so the
# server needs no font code. Run again only when fonts/ changes:  pip install fonttools brotli && python tools/sharefont.py
import json, os
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')


def face(name, at=None):
    font = TTFont(os.path.join(ROOT, 'fonts', name + '.woff2'))
    if at:
        font = instantiateVariableFont(font, at)
    glyf, adv, out = font['glyf'], font['hmtx'], {}
    for cp, g in font.getBestCmap().items():
        xy, ends, on = glyf[g].getCoordinates(glyf)
        path, i = [], 0
        for e in ends:  # a contour: x, y, on the line or a control point, one after another
            path.append([v for k in range(i, e + 1) for v in (round(xy[k][0]), round(xy[k][1]), on[k] & 1)])
            i = e + 1
        out[chr(cp)] = [round(adv[g][0]), path]
    return {'em': font['head'].unitsPerEm, 'g': out}


faces = {'lcd': face('jersey15-latin'), 'bold': face('archivo-latin', {'wght': 700, 'wdth': 100}), 'text': face('archivo-latin', {'wght': 600, 'wdth': 90})}
with open(os.path.join(ROOT, 'server', 'shareFont.json'), 'w', encoding='utf-8') as f:
    json.dump(faces, f, ensure_ascii=False, separators=(',', ':'))
