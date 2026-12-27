"""Builds fonts/hoffman-sans/word-shapes.json for js/reel-words.js: capitals, numbers and punctuation from the four squeezed Hoffman
Sans variable fonts, each letter as points at its thinnest and boldest, so names can change weight and be bent to any shape.
Usage: python3 scripts/build-word-shapes.py Ultra.woff2 Extra.woff2 Squeezed.woff2 Semi.woff2   (needs fonttools, brotli)"""
import json, os, sys
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
CHARS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&-'.,!?/()+:\u2019\u2018\u2013ÉÈÊËÜÛÙÚÖÔÓÒÄÂÀÁÅÇÑØ"
out = []
for p in sys.argv[1:5]:
    f = TTFont(p); cm = f.getBestCmap(); sets = [f.getGlyphSet(location={'wght': w}) for w in (200, 800)]; L = {}
    for ch in CHARS:
        if ord(ch) not in cm: continue
        cs = []
        for gs in sets:
            pen = DecomposingRecordingPen(gs); gs[cm[ord(ch)]].draw(pen); shapes, pts = [], []
            for op, a in pen.value:
                if op == 'moveTo': pts = [a[0]]
                elif op == 'lineTo': pts.append(a[0])
                elif op == 'curveTo':
                    q = pts[-1]
                    for i in range(1, 15):
                        t = i / 14; u = 1 - t; pts.append(tuple(u**3*q[k] + 3*u*u*t*a[0][k] + 3*u*t*t*a[1][k] + t**3*a[2][k] for k in (0, 1)))
                elif op == 'qCurveTo':
                    on = list(a)
                    for j in range(len(on) - 1):
                        c = on[j]; e = on[j+1] if j == len(on) - 2 else ((on[j][0]+on[j+1][0])/2, (on[j][1]+on[j+1][1])/2); q = pts[-1]
                        for i in range(1, 11):
                            t = i / 10; u = 1 - t; pts.append(tuple(u*u*q[k] + 2*u*t*c[k] + t*t*e[k] for k in (0, 1)))
                else: shapes.append(pts); pts = []
            cs.append(shapes)
        assert [len(s) for s in cs[0]] == [len(s) for s in cs[1]], ch
        L[ch] = [round(sets[0][cm[ord(ch)]].width), round(sets[1][cm[ord(ch)]].width), [[round(v) for a, b in zip(x, y) for v in (*a, *b)] for x, y in zip(*cs)]]
    out.append(L)
f = os.path.join(os.path.dirname(__file__), '..', 'fonts', 'hoffman-sans', 'word-shapes.json')
json.dump(out, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False); print(os.path.getsize(f)//1024, 'KB', [len(l) for l in out], [l['H'][:2] for l in out])
