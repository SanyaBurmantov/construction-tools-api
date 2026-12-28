#!/usr/bin/env python3
"""Крупная резьба названа мелкой или наоборот: pitchcheck.py b097 … Смотрит слово прямо перед обозначением или сразу после."""
import json, re, sys
COARSE = {1:.25,1.2:.25,1.4:.3,1.6:.35,2:.4,2.5:.45,3:.5,4:.7,5:.8,6:1,7:1,8:1.25,9:1.25,10:1.5,11:1.5,12:1.75,14:2,16:2,18:2.5,20:2.5,22:2.5,24:3,27:3,30:3.5,33:3.5,36:4,39:4,42:4.5,45:4.5,48:5}
f = lambda s: float(s.replace(',', '.'))
T = r'[МM](\d+(?:,\d+)?)\s?[х×x]\s?(\d+(?:,\d+)?)'
FINE = r'мелк(?:ая|ой|ую|ого|им|ий|ом)'
BIG = r'(?:крупн|основн)(?:ая|ой|ую|ого|ым|ый|ом)'
for b in sys.argv[1:]:
    for x in json.load(open(f'claude/out-{b}.json')):
        for k in ('descriptionShort', 'descriptionFull', 'seoTitle', 'seoDescription'):
            for kind, w in ((True, FINE), (False, BIG)):
                for p in (rf'{w}(?: (?:правая|левая|метрическая|наружная|внутренняя|резьба|резьбы|резьбу|резьбой|нитка))* {T}', rf'{T}\s*(?:—|–|-|:)?\s*(?:это )?(?:с )?{w}\b'):
                    for m in re.finditer(p, x[k], re.I):
                        d, t = f(m[1]), f(m[2])
                        if d in COARSE and (abs(COARSE[d] - t) < .001) == kind: print(b, x['slug'][:60], k, '::', x[k][max(0, m.start()-20):m.end()+40])
