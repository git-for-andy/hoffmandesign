"""Builds fonts/hoffman-sans/HoffmanSans-BoldStretch.woff2: Hoffman Sans Bold Squeezed and Bold as one font with a width
axis (wdth 0 = Bold Squeezed, 100 = Bold), so a name can really widen instead of swapping fonts. Capitals, numbers and
punctuation only. Run again if either bold font changes:  python3 scripts/build-stretch-font.py   (needs fonttools, brotli)"""
import math, os, tempfile
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.designspaceLib import DesignSpaceDocument, AxisDescriptor, SourceDescriptor
from fontTools import varLib
D = os.path.join(os.path.dirname(__file__), '..', 'fonts', 'hoffman-sans')
SRC = [TTFont(os.path.join(D, f)) for f in ('HoffmanSans-BoldSqueezed.woff2', 'HoffmanSans-Bold.woff2')]
CHARS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&-'.,!?/()+:\u2019\u2018\u2013\u00c9"

def contours(font, ch):
    """each contour as dense points; every curve becomes 24 short steps; corners are flagged"""
    pen = DecomposingRecordingPen(font.getGlyphSet()); font.getGlyphSet()[font.getBestCmap()[ord(ch)]].draw(pen)
    out, pts = [], []
    for op, a in pen.value:
        if op == 'moveTo': pts = [a[0]]
        elif op == 'lineTo': pts.append(a[0])
        elif op == 'curveTo':
            p0, (p1, p2, p3) = pts[-1], a
            for i in range(1, 25):
                t = i / 24; u = 1 - t
                pts.append(tuple(u**3 * p0[k] + 3*u*u*t * p1[k] + 3*u*t*t * p2[k] + t**3 * p3[k] for k in (0, 1)))
        else:
            q = []
            for p in pts:
                if not q or math.dist(p, q[-1]) > .01: q.append(p)
            if math.dist(q[0], q[-1]) < .01: q.pop()
            if area(q) < 0: q = q[::-1]
            out.append(q)
    return out
def area(q): return sum(a[0]*b[1] - b[0]*a[1] for a, b in zip(q, q[1:] + q[:1])) / 2
def corners(q):
    n, r = len(q), []
    for i in range(n):
        a, b, c = q[i-1], q[i], q[(i+1) % n]
        t = math.atan2(c[1]-b[1], c[0]-b[0]) - math.atan2(b[1]-a[1], b[0]-a[0])
        if abs((t + math.pi) % (2*math.pi) - math.pi) > math.radians(24): r.append(i)
    return r
def norm(q, i, box): return ((q[i][0]-box[0]) / box[2], (q[i][1]-box[1]) / box[3])
def bounds(cs):
    xs = [p[0] for q in cs for p in q]; ys = [p[1] for q in cs for p in q]
    return min(xs), min(ys), max(1, max(xs)-min(xs)), max(1, max(ys)-min(ys))
def run(q, a, b):
    r = [q[a]]; i = a
    while True:
        i = (i + 1) % len(q); r.append(q[i])
        if i == b: return r
def spread(r, n):
    """n points evenly along a run of points (its end left off)"""
    L = [0]
    for a, b in zip(r, r[1:]): L.append(L[-1] + math.dist(a, b))
    out, j = [], 0
    for k in range(n):
        s = L[-1] * k / n
        while j < len(L) - 2 and L[j+1] < s: j += 1
        d = L[j+1] - L[j]; t = (s - L[j]) / d if d else 0
        out.append((r[j][0] + (r[j+1][0]-r[j][0])*t, r[j][1] + (r[j+1][1]-r[j][1])*t))
    return out
def straight(r): return max(abs((r[-1][0]-r[0][0])*(r[0][1]-p[1]) - (r[0][0]-p[0])*(r[-1][1]-r[0][1])) for p in r) / max(1, math.dist(r[0], r[-1])) < .6
def top(q):   # the middle of the highest edge: a steady starting point for a shape with no corners
    m = max(p[1] for p in q); s = [i for i, p in enumerate(q) if p[1] > m - .5]; mid = (min(q[i][0] for i in s) + max(q[i][0] for i in s)) / 2
    return min(s, key=lambda i: abs(q[i][0] - mid))
def pair(A, B, ba, bb):
    """the same number of points round both contours, corner matched to corner"""
    ca, cb = corners(A), corners(B)
    if len(ca) != len(cb): ca, cb = match(A, B, ca, cb, ba, bb)
    if not ca: ca, cb = [top(A)], [top(B)]
    else:
        best = min(range(len(cb)), key=lambda s: sum(math.dist(norm(A, ca[i], ba), norm(B, cb[(i+s) % len(cb)], bb))**2 for i in range(len(ca))))
        cb = cb[best:] + cb[:best]
    ra, rb = [], []
    for i in range(len(ca)):
        x, y = run(A, ca[i], ca[(i+1) % len(ca)]), run(B, cb[i], cb[(i+1) % len(cb)])
        n = 1 if straight(x) and straight(y) and len(ca) > 1 else 72 if len(ca) > 1 else 144
        ra += spread(x, n); rb += spread(y, n)
    return ra, rb
def match(A, B, ca, cb, ba, bb):
    """a different number of corners: keep the ones that have a clear partner in the same order"""
    if not ca or not cb: return [], []
    best = None
    for s in range(len(cb)):
        r = cb[s:] + cb[:s]; n, m = len(ca), len(r); T = [[(0, [])] * (m+1) for _ in range(n+1)]
        for i in range(1, n+1):
            for j in range(1, m+1):
                d = math.dist(norm(A, ca[i-1], ba), norm(B, r[j-1], bb))
                T[i][j] = max(T[i-1][j], T[i][j-1], (T[i-1][j-1][0] + 1 - 4*d, T[i-1][j-1][1] + [(ca[i-1], r[j-1])]), key=lambda v: v[0])
        if best is None or T[n][m][0] > best[0]: best = T[n][m]
    return [a for a, _ in best[1]], [b for _, b in best[1]]

glyphs = [{'.notdef': []}, {'.notdef': []}]; adv = [{'.notdef': 500}, {'.notdef': 500}]; cmap = {}
for ch in CHARS:
    if any(ord(ch) not in f.getBestCmap() for f in SRC): print('no', ch); continue
    cs = [contours(f, ch) for f in SRC]
    if len(cs[0]) != len(cs[1]): print('skipped', ch, [len(c) for c in cs]); continue
    bx = [bounds(c) if c else None for c in cs]; got = [[], []]; left = list(range(len(cs[1])))
    for A in cs[0]:
        ctr = lambda q, b: ((min(p[0] for p in q) + max(p[0] for p in q))/2 - b[0], (min(p[1] for p in q) + max(p[1] for p in q))/2 - b[1])
        j = min(left, key=lambda j: abs(abs(area(A))/(bx[0][2]*bx[0][3]) - abs(area(cs[1][j]))/(bx[1][2]*bx[1][3])) + math.dist([v/s for v, s in zip(ctr(A, bx[0]), bx[0][2:])], [v/s for v, s in zip(ctr(cs[1][j], bx[1]), bx[1][2:])]))
        left.remove(j); a, b = pair(A, cs[1][j], *bx); got[0].append(a); got[1].append(b)
    # outer shapes run clockwise, holes the other way (each hole sits inside the biggest shape around it)
    order = sorted(range(len(got[0])), key=lambda i: -abs(area(got[0][i])))
    def inside(p, q):
        r = False
        for (x1, y1), (x2, y2) in zip(q, q[1:] + q[:1]):
            if (y1 > p[1]) != (y2 > p[1]) and p[0] < (x2-x1)*(p[1]-y1)/(y2-y1) + x1: r = not r
        return r
    name = 'u%04X' % ord(ch); cmap[ord(ch)] = name
    hole = [sum(inside(got[0][i][0], got[0][j]) for j in order if j != i) % 2 for i in range(len(got[0]))]
    for m in (0, 1):
        glyphs[m][name] = [q if hole[i] else q[::-1] for i, q in enumerate(got[m])]
        adv[m][name] = round(SRC[m]['hmtx'][SRC[m].getBestCmap()[ord(ch)]][0])

def kerns(font):
    """every kerning value between the characters we use"""
    out = {}; g = font['GPOS'].table; cm = font.getBestCmap(); rev = {}
    for c, n in cmap.items(): rev.setdefault(cm[c], []).append(n)
    idx = {i for r in g.FeatureList.FeatureRecord if r.FeatureTag == 'kern' for i in r.Feature.LookupListIndex}
    for i in sorted(idx):
        done = set()
        for st in g.LookupList.Lookup[i].SubTable:
            st = getattr(st, 'ExtSubTable', st)
            if st.LookupType != 2: continue
            for k, l in enumerate(st.Coverage.glyphs):
                if l not in rev: continue
                if st.Format == 1: items = [(p.SecondGlyph, p.Value1) for p in st.PairSet[k].PairValueRecord]
                else:
                    row = st.Class1Record[st.ClassDef1.classDefs.get(l, 0)].Class2Record
                    items = [(r, row[st.ClassDef2.classDefs.get(r, 0)].Value1) for r in rev]
                for r, v in items:
                    if r in rev and (l, r) not in done:
                        done.add((l, r)); x = getattr(v, 'XAdvance', 0) or 0
                        for a in rev[l]:
                            for b in rev[r]: out[a, b] = out.get((a, b), 0) + x
    return out
K = [kerns(f) if 'GPOS' in f else {} for f in SRC]
pairs = sorted(p for p in set(K[0]) | set(K[1]) if K[0].get(p, 0) or K[1].get(p, 0)); print(len(cmap), 'characters,', len(pairs), 'kerning pairs')
names = list(glyphs[0]); tmp = tempfile.mkdtemp(); ds = DesignSpaceDocument()
ax = AxisDescriptor(); ax.name = 'Width'; ax.tag = 'wdth'; ax.minimum = ax.default = 0; ax.maximum = 100; ds.addAxis(ax)
for m in (0, 1):
    fb = FontBuilder(1000, isTTF=True); fb.setupGlyphOrder(names); fb.setupCharacterMap(cmap); G = {}
    for n in names:
        pen = TTGlyphPen(None)
        for q in glyphs[m][n]:
            pen.moveTo(tuple(map(round, q[0])))
            for p in q[1:]: pen.lineTo(tuple(map(round, p)))
            pen.closePath()
        G[n] = pen.glyph(dropImpliedOnCurves=False)
    fb.setupGlyf(G); fb.setupHorizontalMetrics({n: (adv[m][n], G[n].xMin if G[n].numberOfContours else 0) for n in names})
    s = SRC[0]; fb.setupHorizontalHeader(ascent=s['hhea'].ascent, descent=s['hhea'].descent, lineGap=s['hhea'].lineGap)
    o = s['OS/2']; fb.setupOS2(sTypoAscender=o.sTypoAscender, sTypoDescender=o.sTypoDescender, sTypoLineGap=o.sTypoLineGap, usWinAscent=o.usWinAscent, usWinDescent=o.usWinDescent, sCapHeight=o.sCapHeight, sxHeight=o.sxHeight, usWeightClass=700, fsSelection=o.fsSelection & ~1)
    fb.setupNameTable({'familyName': 'Hoffman Sans Stretch', 'styleName': 'Bold'}); fb.setupPost()
    if pairs: fb.addOpenTypeFeatures('feature kern {\n' + '\n'.join('pos %s %s %d;' % (a, b, K[m].get((a, b), 0)) for a, b in pairs) + '\n} kern;')
    f = os.path.join(tmp, 'm%d.ttf' % m); fb.save(f)
    d = SourceDescriptor(); d.path = f; d.location = {'Width': m * 100}; d.name = 'm%d' % m; ds.addSource(d)
vf, _, _ = varLib.build(ds, optimize=True)
vf.flavor = 'woff2'; out = os.path.join(D, 'HoffmanSans-BoldStretch.woff2'); vf.save(out); print(os.path.getsize(out) // 1024, 'KB')
