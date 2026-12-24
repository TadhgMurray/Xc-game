#!/usr/bin/env python3
"""The small .webp copies of the photographs that the game loads first (the .jpg is its fallback):
  python3 tools/lidar/webp.py <id>...      img/<id>-aerial.jpg, longest side 768; img/thumb/<id>.jpg, 480 wide
  <id>:<pixels a map unit> makes a wide map picture as sharp as asked instead (PHOTO_MAPS gives its width in map units)"""
import json, math, os, sys
from PIL import Image
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
s = open(os.path.join(R, 'js/data/photoMaps.js')).read(); MAPS = json.loads(s[s.index('({') + 1:s.rindex('})') + 1])
for id in sys.argv[1:]:
    id, _, ppu = id.partition(':'); tw = math.ceil(float(ppu) * MAPS[id][0]) if ppu else 480
    for f, fit in ((f'img/{id}-aerial', lambda w, h: 768 / max(w, h)), (f'img/thumb/{id}', lambda w, h: tw / w)):
        p = os.path.join(R, f)
        if not os.path.exists(p + '.jpg'): continue
        im = Image.open(p + '.jpg').convert('RGB'); s = min(1, fit(*im.size))
        im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS).save(p + '.webp', quality=72, method=6)
        print(f, im.size, os.path.getsize(p + '.jpg'), '->', os.path.getsize(p + '.webp'))
