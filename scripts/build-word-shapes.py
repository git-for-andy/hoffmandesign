"""Builds fonts/hoffman-sans/letter-curves.json for js/reel-words.js: capitals, numbers and punctuation from the four squeezed Hoffman
Sans variable fonts, each letter as the font's own lines and curves (L, Q, C) at its thinnest and boldest, so names can change weight and be bent to any shape.
Usage: python3 scripts/build-word-shapes.py Ultra.woff2 Extra.woff2 Squeezed.woff2 Semi.woff2   (needs fonttools, brotli)"""
import json, os, sys
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
CHARS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&-'.,!?/()+:\u2019\u2018\u2013ÉÈÊËÜÛÙÚÖÔÓÒÄÂÀÁÅÇÑØ"
num = lambda v: int(v) if round(v, 2) == int(v) else round(v, 2)
out = []
for p in sys.argv[1:5]:
    f = TTFont(p); cm = f.getBestCmap(); sets = [f.getGlyphSet(location={'wght': w}) for w in (200, 800)]; L = {}
    for ch in CHARS:
        if ord(ch) not in cm: continue
        cs = []
        for gs in sets:
            pen = DecomposingRecordingPen(gs); gs[cm[ord(ch)]].draw(pen); shapes, ops, pts = [], '', []
            for op, a in pen.value:
                if op == 'moveTo': ops, pts = '', [a[0]]
                elif op == 'lineTo': ops += 'L'; pts.append(a[0])
                elif op == 'curveTo': ops += 'C'; pts += a
                elif op == 'qCurveTo':
                    for j in range(len(a) - 1):          # every curve on its own: its bend, then its end
                        ops += 'Q'; pts += [a[j], a[j+1] if j == len(a) - 2 else ((a[j][0]+a[j+1][0])/2, (a[j][1]+a[j+1][1])/2)]
                else: shapes.append((ops, pts))
            cs.append(shapes)
        assert [s[0] for s in cs[0]] == [s[0] for s in cs[1]], ch
        L[ch] = [round(sets[0][cm[ord(ch)]].width), round(sets[1][cm[ord(ch)]].width), [[x[0], [num(v) for a, b in zip(x[1], y[1]) for v in (*a, *b)]] for x, y in zip(*cs)]]
    out.append(L)
f = os.path.join(os.path.dirname(__file__), '..', 'fonts', 'hoffman-sans', 'letter-curves.json')
json.dump(out, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False); print(os.path.getsize(f)//1024, 'KB', [len(l) for l in out], [l['H'][:2] for l in out])
