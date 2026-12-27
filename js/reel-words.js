/* The project's name, as big as the screen, round all four sides of the photo. The photo stays still in the middle; as it changes,
   the next name grows out from its edges, going from thin to bold, and squashes the old one against the edge of the screen, the
   same way one photo stretches over the other. The outside follows the border text: same corners, an even gap all the way round. */
(function () {
  'use strict';
  var root = document.getElementById('reel-home');
  if (!root) return;
  var photo = root.querySelector('.rl-photo'), cv = document.createElement('canvas'), pen = cv.getContext('2d');
  cv.className = 'rl-words'; cv.setAttribute('aria-hidden', 'true'); root.insertBefore(cv, root.firstChild);
  var fonts = null, projects = [], CAP = 715, W = 0, H = 0, near = null, far = null, room = null, dpr = 1, colour = '#625EFF', cache = {}, dirty = true;
  var TRACK = 24, bx = new Float32Array(4000), by = new Float32Array(4000);
  var mod = function (v, n) { return ((v % n) + n) % n; }, clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };

  // a rounded rectangle as four sides, each a list of points from the middle of one corner to the middle of the next, going round
  // anticlockwise from the bottom left
  var N = 320;
  function track(l, t, r, b, rad) {
    var c = [[l + rad, b - rad], [r - rad, b - rad], [r - rad, t + rad], [l + rad, t + rad]], out = [];
    for (var w = 0; w < 4; w++) {
      var A = c[w], B = c[(w + 1) % 4], mid = Math.PI / 2 * (1 - w), arc = rad * Math.PI / 4, flat = Math.hypot(B[0] - A[0], B[1] - A[1]), side = new Float32Array(2 * N + 4);
      for (var i = 0; i <= N; i++) {
        var s = (2 * arc + flat) * i / N, a = mid, o = A;
        if (s < arc) a = mid + Math.PI / 4 - s / rad; else if (s > arc + flat) { a = mid - (s - arc - flat) / rad; o = B; }
        else o = [A[0] + (B[0] - A[0]) * (s - arc) / flat, A[1] + (B[1] - A[1]) * (s - arc) / flat];
        side[2 * i] = o[0] + rad * Math.cos(a); side[2 * i + 1] = o[1] + rad * Math.sin(a);
      }
      side[2 * N + 2] = side[2 * N]; side[2 * N + 3] = side[2 * N + 1]; side.len = 2 * arc + flat; out.push(side);
    }
    return out;
  }
  // a letter's outline as points along the font's own lines and curves
  function trace(ops, p) {
    var o = p.slice(0, 4), at = 4, v, j, n, t, u;
    for (var i = 0; i < ops.length; i++) {
      var k = ops[i], a = o.slice(-4);
      if (k === 'L') { for (v = 0; v < 4; v++) o.push(p[at + v]); at += 4; continue; }
      for (j = 1, n = k === 'Q' ? 6 : 10; j <= n; j++) for (t = j / n, u = 1 - t, v = 0; v < 4; v++)
        o.push(k === 'Q' ? u * u * a[v] + 2 * u * t * p[at + v] + t * t * p[at + 4 + v] : u * u * u * a[v] + 3 * u * u * t * p[at + v] + 3 * u * t * t * p[at + 4 + v] + t * t * t * p[at + 8 + v]);
      at += k === 'Q' ? 8 : 12;
    }
    n = o.length;                               // drop the end if it's the start again
    if (Math.abs(o[0] - o[n - 4]) + Math.abs(o[1] - o[n - 3]) < .5) o.length = n - 4;
    return o;
  }
  function prepare(d) {      // long sides are cut into pieces, so letters bend smoothly into the corners
    fonts = d.map(function (F) {
      var o = {};
      Object.keys(F).forEach(function (c) {
        var lo = 0, hi = CAP;     // how far it reaches past the feet and tops of the capitals (round letters do a little, accents a lot)
        o[c] = { a: F[c][0], b: F[c][1], shapes: F[c][2].map(function (s) {
          var q = trace(s[0], s[1]);
          var r = [], n = q.length;
          for (var i = 0; i < n; i += 4) {
            var k = (i + 4) % n, dx = Math.abs(q[k] - q[i]), dy = Math.abs(q[k + 1] - q[i + 1]), m = Math.max(1, Math.ceil(dx / 45), dx > 12 ? Math.ceil(dy / 70) : 1);
            for (var j = 0; j < m; j++) for (var v = 0; v < 4; v++) r.push(q[i + v] + (q[k + v] - q[i + v]) * j / m);
          }
          // which points are real corners (kept sharp) and which are just along a curve (drawn as one smooth line)
          var P = new Float32Array(r), m2 = P.length, turn = new Uint8Array(m2 / 4);
          for (i = 0; i < m2; i += 4) {
            var b0 = (i - 4 + m2) % m2, b1 = (i + 4) % m2, d = Math.atan2(P[b1 + 3] - P[i + 3], P[b1 + 2] - P[i + 2]) - Math.atan2(P[i + 3] - P[b0 + 3], P[i + 2] - P[b0 + 2]);
            turn[i / 4] = Math.abs(mod(d + Math.PI, 2 * Math.PI) - Math.PI) > .5 ? 1 : 0;
          }
          P.turn = turn; for (i = 1; i < m2; i += 2) { lo = Math.min(lo, P[i]); hi = Math.max(hi, P[i]); } return P;
        }) };
        // a letter that reaches past is fitted back in as a whole, so its curves keep their shape; round ones still poke out a touch
        o[c].lo = lo; o[c].hi = hi; o[c].t0 = -Math.min(.006, (hi - CAP) / CAP * .3); o[c].t1 = 1 + Math.min(.006, -lo / CAP * .3);
      });
      return o;
    });
  }
  function spell(title, f) {
    var F = fonts[f], a = 0, b = 0, l = [];
    Array.from(title.toUpperCase().normalize('NFC')).forEach(function (c) {
      if (!F[c]) c = F[c.normalize('NFD')[0]] ? c.normalize('NFD')[0] : ' ';
      l.push({ g: F[c], a: a, b: b }); a += F[c].a + TRACK; b += F[c].b + TRACK;
    });
    // no space at either end, so the names meet neatly at the corners
    var ends = function (o, k) { var v = o.g.shapes.map(function (q) { var m = k < 0 ? 1e9 : -1e9; for (var i = 0; i < q.length; i += 4) m = k < 0 ? Math.min(m, q[i], q[i + 2]) : Math.max(m, q[i + 2]); return m; }); return k < 0 ? Math.min.apply(null, v) : Math.max.apply(null, v); };
    var first = l[0], last = l[l.length - 1], s0 = ends(first, -1) || 0, s1 = last.g.b + TRACK - ends(last, 1);
    l.forEach(function (o) { o.a -= s0; o.b -= s0; });
    return { l: l, a: a - s0 - s1, b: b - s0 - s1 };
  }
  // which width of Hoffman Sans suits this name on this wall: the one that needs the least stretching sideways
  function pick(i, wall, shape) {
    var key = i + '|' + wall + '|' + shape.toFixed(1); if (cache[key]) return cache[key];
    var best = 0, off = 1e9;
    for (var f = 0; f < fonts.length; f++) { var s = spell(projects[i].title, f), d = Math.abs(Math.log(s.b / CAP / shape / 1.15));   // leaning towards the wider, rounder ones
      if (d < off) { off = d; best = s; } }
    return (cache[key] = best);
  }
  var centre = 40;
  var space = 6;
  function measure() {
    var r = root.getBoundingClientRect(), p = getComputedStyle(photo), w = parseFloat(p.width), h = parseFloat(p.height), x = (r.width - w) / 2, y = (r.height - h) / 2;     // the photo's exact place (it's centred), whatever the scroll is doing to it
    W = root.clientWidth; H = Math.min(root.clientHeight, window.innerHeight);
    if (!W || !w) return;
    dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    // the same corners as the border text (js/border-text.js): their centre is the centre of the logo's circle
    var small = W <= 760, gap = small ? 15 : 21, g = small ? gap - 7 - 9 * .36 : gap - 9 - 11 * .36,   // g: round the photo, the same space as from the names to the border text (its centre line is 7 or 9 in from the edge, its letters 9 or 11 in size)
      logo = document.querySelector('.site-header hoffman-logo'), b = logo && logo.getBoundingClientRect();
    if (window.scrollY < 4 || !far) centre = b && b.height ? (b.left + b.top + b.height) / 2 : 40;
    space = g; var q = gap, r2 = Math.min(w / 2, parseFloat(p.borderTopLeftRadius) || 0) + g;
    near = track(x - g, y - g, x + w + g, y + h + g, r2);
    far = track(q, q, W - q, H - q, Math.max(8, centre - q));
    room = [H - q - (y + h + g), W - q - (x + w + g), y - g - q, x - g - q];
    cache = {}; clearings(); dirty = true; show();
  }

  // a clear space behind the logo (it's see-through), so it stays easy to read
  var holes = [];
  function clearings() {
    holes = []; if (!pen.roundRect || window.scrollY > 4) return;
    var top = cv.getBoundingClientRect(), add = function (x, y, w, h) { if (w > 0) holes.push([x - top.left, y - top.top, w, h, h / 2]); };
    var logo = document.querySelector('.site-header hoffman-logo'), r = logo && logo.getBoundingClientRect();
    if (r && r.width) { add(r.left + 2, r.top + 2, r.height - 4, r.height - 4); if (r.width > r.height * 2) add(r.left + r.height + 2, r.top + 2, r.width - r.height - 4, r.height - 4); }
  }

  /* one name round all four sides, between two depths: 0 is the photo's edge, 1 the edge of the screen. The letters' feet are always
     towards the outside, and each side reads on into the next */
  var GROW = 1.7;
  function ring(i, d0, d1, wght) {
    if (d1 - d0 < .004 || !projects.length) return;
    i = mod(i, projects.length);
    var w = clamp((wght - 200) / 600), gap = Math.min(.01, (d1 - d0) * .1), mid = (d0 + d1) / 2;
    if (d0 > 0) d0 += gap; if (d1 < 1) d1 -= gap;
    pen.beginPath();
    for (var wall = 0; wall < 4; wall++) {
      var A = near[wall], B = far[wall], across = A.len + (B.len - A.len) * mid, deep = (d1 - d0) * room[wall]; if (deep < .6) continue;
      var s = pick(i, wall, Math.max(.6, Math.min(12, across / deep))), full = s.a + (s.b - s.a) * w;
      for (var n = 0; n < s.l.length; n++) {
        var L = s.l[n], G = L.g, tall = (G.t1 - G.t0) / (G.hi - G.lo), ox = L.a + (L.b - L.a) * w, sh = L.g.shapes;
        for (var j = 0; j < sh.length; j++) {
          var q = sh[j];
          for (var k = 0; k < q.length; k += 4) {
            var u = .006 + .988 * (ox + q[k] + (q[k + 2] - q[k]) * w) / full, t = G.t0 + (G.hi - q[k + 1] - (q[k + 3] - q[k + 1]) * w) * tall;    // t: 0 at the top of the capitals, 1 at their feet
            t = d0 + (d1 - d0) * t * (1 + (GROW - 1) * Math.max(0, t)) / GROW;     // nearer parts look longer
            u = clamp(u) * N; var m = u | 0, f = u - m; m *= 2;
            var ax = A[m] + (A[m + 2] - A[m]) * f, ay = A[m + 1] + (A[m + 3] - A[m + 1]) * f;
            bx[k / 4] = ax + (B[m] + (B[m + 2] - B[m]) * f - ax) * t; by[k / 4] = ay + (B[m + 1] + (B[m + 3] - B[m + 1]) * f - ay) * t;
          }
          // through the middle of every piece, bending at each point: smooth curves, and corners left sharp
          var c = q.length / 4, turn = q.turn;
          for (k = 0; k < c; k++) {
            var g = k ? k - 1 : c - 1, h = k + 1 < c ? k + 1 : 0, X = bx[k], Y = by[k];
            if (turn[k]) { if (k) pen.lineTo(X, Y); else pen.moveTo(X, Y); continue; }
            if (k) pen.lineTo((X + bx[g]) / 2, (Y + by[g]) / 2); else pen.moveTo((X + bx[g]) / 2, (Y + by[g]) / 2);
            pen.quadraticCurveTo(X, Y, (X + bx[h]) / 2, (Y + by[h]) / 2);
          }
          pen.closePath();
        }
      }
    }
    pen.fill();
  }

  function draw(pos) {
    var lo = Math.floor(pos + 1e-6), p = Math.max(0, pos - lo);
    pen.setTransform(dpr, 0, 0, dpr, 0, 0); pen.clearRect(0, 0, W, H); pen.fillStyle = colour;
    var bold = function (i) { return 580 - 150 * clamp((projects[mod(i, projects.length)].title.length - 6) / 16); };      // long names stay lighter, so there's air between the letters
    ring(lo, p, 1, 200 + bold(lo) * Math.pow(1 - p, 1.3)); ring(lo + 1, 0, p, 200 + bold(lo + 1) * Math.pow(p, 1.3));
    if (holes.length) { pen.globalCompositeOperation = 'destination-out'; pen.beginPath(); holes.forEach(function (h) { pen.roundRect(h[0], h[1], h[2], h[3], h[4]); }); pen.fill(); pen.globalCompositeOperation = 'source-over'; }
  }
  // js/reel-home.js asks for each frame while something is moving, so nothing runs while a project rests
  var at = 0;
  function show(pos) { if (pos !== undefined) { if (pos === at && !dirty) return; at = pos; } dirty = !fonts || !far; if (!dirty) draw(at); }

  // swipe or scroll sideways, or use the arrow keys, to change project; up and down still scrolls the page
  var x0 = null, id = null, swiped = false, wait = 0;
  root.addEventListener('pointerdown', function (e) { if (!e.button) { x0 = e.clientX; id = e.pointerId; swiped = false; } });
  window.addEventListener('pointermove', function (e) { if (x0 !== null && e.pointerId === id && Math.abs(e.clientX - x0) > 36) { window.reelHome.turn(e.clientX < x0 ? 1 : -1); x0 = null; swiped = true; } });
  window.addEventListener('pointerup', function () { x0 = null; }); window.addEventListener('pointercancel', function () { x0 = null; });
  root.addEventListener('click', function (e) { if (swiped) { e.preventDefault(); e.stopPropagation(); swiped = false; } }, true);
  root.addEventListener('dragstart', function (e) { e.preventDefault(); });
  root.addEventListener('wheel', function (e) { if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; e.preventDefault(); var n = Date.now(); if (Math.abs(e.deltaX) > 12 && n > wait) { wait = n + 700; window.reelHome.turn(e.deltaX > 0 ? 1 : -1); } }, { passive: false });
  document.addEventListener('keydown', function (e) { var d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d && !/input|textarea|select/i.test(e.target.tagName) && window.scrollY < 80) window.reelHome.turn(d); });

  function start() {
    projects = (window.PROJECTS || []).filter(function (p) { return p.hero || (p.images && p.images[0]); });
    fetch('/fonts/hoffman-sans/letter-curves.json').then(function (r) { return r.json(); }).then(function (d) { prepare(d); measure(); });
    if (window.ResizeObserver) { var o = new ResizeObserver(measure); o.observe(root); o.observe(photo); }
  }
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { setTimeout(measure, 1200); });   // once the logo and menu have settled
  window.reelWords = { draw: show, gap: function () { return space; } };      // gap: the space round the photo (px)
  if (window.whenContent) window.whenContent(start); else start();
})();
