"""Builds fonts/hoffman-sans/HoffmanSans-BoldWidth.woff2 for the homepage's photo titles: Hoffman Sans Bold as one font with a width
axis, from Ultra Squeezed (wdth 0) through Extra, Squeezed and Semi (wdth 75) out to the normal width (wdth 100). The family is drawn
in even steps, so the two ends are enough. Also prints SIDES for js/reel-home.js: the space at each side of a letter, at both ends.
Usage: python3 scripts/build-title-font.py BoldUltraSqueezed.woff2 BoldSemiSqueezed.woff2      (needs fonttools, brotli)"""
import json, math, os, sys, tempfile
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.fontBuilder import FontBuilder
from fontTools.cu2qu import curves_to_quadratic
from fontTools.designspaceLib import DesignSpaceDocument, AxisDescriptor, SourceDescriptor
from fontTools import varLib
SRC = [TTFont(p) for p in sys.argv[1:3]]; REACH = 4 / 3
CHARS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&-'.,!?/()+:\u2019\u2018\u2013ÉÈÊËÜÛÙÚÖÔÓÒÄÂÀÁÅÇÑØ"

def shapes(f, ch):          # each contour as a start point and its segments: [end] for a line, [bend, bend, end] for a curve
    pen = DecomposingRecordingPen(f.getGlyphSet()); f.getGlyphSet()[f.getBestCmap()[ord(ch)]].draw(pen); out = []
    for op, a in pen.value:
        if op == 'moveTo': out.append([[a[0]]])
        elif op in ('lineTo', 'curveTo'): out[-1].append(list(a))
    return out
def same(a, b, ch):         # one drawing may have an extra tiny line: give the other one a line of no length in the best place
    while len(a) != len(b):
        s, l = (a, b) if len(a) < len(b) else (b, a); best = None
        def scale(q): xs = [g[-1][0] for g in q]; return min(xs), max(1, max(xs) - min(xs))
        (s0, sw), (l0, lw) = scale(s), scale(l)
        for i in range(1, len(s) + 1):
            t = s[:i] + [[s[i-1][-1]]] + s[i:]; d = 0
            for x, y in zip(t, l): d += math.hypot((x[-1][0]-s0)/sw - (y[-1][0]-l0)/lw, (x[-1][1]-y[-1][1])/700) + (9 if len(x) != len(y) else 0)
            if best is None or d < best[0]: best = (d, t)
        s[:] = best[1]
    assert [len(x) for x in a] == [len(x) for x in b], ch
glyphs, adv, cmap, sides = ({}, {}), ({}, {}), {}, {}
wide = lambda u, s: u + (s - u) * REACH
for ch in CHARS:
    if any(ord(ch) not in f.getBestCmap() for f in SRC): print('missing', ch); continue
    n = 'u%04X' % ord(ch); cmap[ord(ch)] = n; A, B = (shapes(f, ch) for f in SRC); assert len(A) == len(B), ch
    pens = [TTGlyphPen(None), TTGlyphPen(None)]; ink = [[], []]
    for a, b in zip(A, B):
        same(a, b, ch); b = [[tuple(wide(p[k], q[k]) for k in (0, 1)) for p, q in zip(x, y)] for x, y in zip(a, b)]
        for i, (x, y) in enumerate(zip(a, b)):
            if i == 0: segs = [x, y]; [p.moveTo(tuple(map(round, s[0]))) for p, s in zip(pens, segs)]
            elif len(x) == 1: [p.lineTo(tuple(map(round, s[0]))) for p, s in zip(pens, (x, y))]
            else:
                qs = curves_to_quadratic([[a[i-1][-1]] + x, [b[i-1][-1]] + y], [.4, .4])
                [p.qCurveTo(*[tuple(map(round, v)) for v in q[1:]]) for p, q in zip(pens, qs)]
        [p.closePath() for p in pens]
    w = [f['hmtx'][f.getBestCmap()[ord(ch)]][0] for f in SRC]; w[1] = wide(*w)
    for m in (0, 1):
        g = glyphs[m][n] = pens[m].glyph(dropImpliedOnCurves=False); adv[m][n] = round(w[m])
        if A: g.recalcBounds(None); sides.setdefault(ch, []).extend([g.xMin, adv[m][n] - g.xMax])

def kerns(font):            # every kerning value between the characters we use
    out = {}; g = font['GPOS'].table; cm = font.getBestCmap(); rev = {}
    for c, n in cmap.items(): rev.setdefault(cm[c], []).append(n)
    for i in sorted({i for r in g.FeatureList.FeatureRecord if r.FeatureTag == 'kern' for i in r.Feature.LookupListIndex}):
        done = set()
        for st in g.LookupList.Lookup[i].SubTable:
            st = getattr(st, 'ExtSubTable', st)
            if st.LookupType != 2: continue
            for k, l in enumerate(st.Coverage.glyphs):
                if l not in rev: continue
                if st.Format == 1: items = [(p.SecondGlyph, p.Value1) for p in st.PairSet[k].PairValueRecord]
                else:
                    row = st.Class1Record[st.ClassDef1.classDefs.get(l, 0)].Class2Record; items = [(r, row[st.ClassDef2.classDefs.get(r, 0)].Value1) for r in rev]
                for r, v in items:
                    if r in rev and (l, r) not in done:
                        done.add((l, r)); x = getattr(v, 'XAdvance', 0) or 0
                        for a in rev[l]:
                            for b in rev[r]: out[a, b] = out.get((a, b), 0) + x
    return out
K = [kerns(f) if 'GPOS' in f else {} for f in SRC]; pairs = sorted(p for p in set(K[0]) | set(K[1]) if K[0].get(p) or K[1].get(p))
K[1] = {p: round(wide(K[0].get(p, 0), K[1].get(p, 0))) for p in pairs}
names = ['.notdef'] + list(cmap.values()); tmp = tempfile.mkdtemp(); ds = DesignSpaceDocument()
ax = AxisDescriptor(); ax.name = 'Width'; ax.tag = 'wdth'; ax.minimum = ax.default = 0; ax.maximum = 100; ds.addAxis(ax)
for m in (0, 1):
    glyphs[m]['.notdef'] = TTGlyphPen(None).glyph(); adv[m]['.notdef'] = 200
    fb = FontBuilder(1000, isTTF=True); fb.setupGlyphOrder(names); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs[m])
    fb.setupHorizontalMetrics({n: (adv[m][n], getattr(glyphs[m][n], 'xMin', 0)) for n in names}); h, o = SRC[0]['hhea'], SRC[0]['OS/2']
    fb.setupHorizontalHeader(ascent=h.ascent, descent=h.descent, lineGap=h.lineGap)
    fb.setupOS2(sTypoAscender=o.sTypoAscender, sTypoDescender=o.sTypoDescender, sTypoLineGap=o.sTypoLineGap, usWinAscent=o.usWinAscent, usWinDescent=o.usWinDescent, sCapHeight=o.sCapHeight, sxHeight=o.sxHeight, usWeightClass=700, fsSelection=o.fsSelection & ~1)
    fb.setupNameTable({'familyName': 'Hoffman Sans Width', 'styleName': 'Bold'}); fb.setupPost()
    if pairs: fb.addOpenTypeFeatures('feature kern {\n' + '\n'.join('pos %s %s %d;' % (a, b, K[m].get((a, b), 0)) for a, b in pairs) + '\n} kern;')
    f = os.path.join(tmp, 'm%d.ttf' % m); fb.save(f); d = SourceDescriptor(); d.path = f; d.location = {'Width': m * 100}; d.name = 'm%d' % m; ds.addSource(d)
vf, _, _ = varLib.build(ds, optimize=True); vf.flavor = 'woff2'; out = os.path.join(os.path.dirname(__file__), '..', 'fonts', 'hoffman-sans', 'HoffmanSans-BoldWidth.woff2'); vf.save(out)
print(os.path.getsize(out) // 1024, 'KB,', len(cmap), 'characters,', len(pairs), 'kerning pairs,', 'H', [adv[m]['u0048'] for m in (0, 1)]); print('SIDES', json.dumps(sides, separators=(',', ':'), ensure_ascii=False))
