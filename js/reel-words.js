/* DRAFT: the project's name, screen size, on the four walls of a tunnel whose far end is the photo. The photo stays still in the
   middle; the names stretch out from its edges as it changes. <section data-words="1|2|3"> picks the version:
   1 Tunnel   the project on show is biggest, with the next ones nested inside it; everything moves out one place
   2 Stretch  one name fills the screen; the next grows out of the photo and squashes it against the edge (as the photos do)
   3 Echo     the name repeats in rings that ripple; the next name comes out of the photo ring by ring */
(function () {
  'use strict';
  var root = document.getElementById('reel-home');
  if (!root || !root.dataset.words) return;
  var photo = root.querySelector('.rl-photo'), cv = document.createElement('canvas'), pen = cv.getContext('2d');
  cv.className = 'rl-words'; cv.setAttribute('aria-hidden', 'true'); root.insertBefore(cv, root.firstChild);
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fonts = null, projects = [], CAP = 715, W = 0, H = 0, P = null, S = null, edge = 0, R0 = 0, dpr = 1, colour = '#625EFF', cache = {}, dirty = true;
  var mod = function (v, n) { return ((v % n) + n) % n; }, clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };

  function prepare(d) {      // long sides are cut into pieces, so slanted strokes bend properly into the corners
    fonts = d.map(function (F) {
      var o = {};
      Object.keys(F).forEach(function (c) {
        o[c] = { a: F[c][0], b: F[c][1], shapes: F[c][2].map(function (q) {
          var r = [], n = q.length;
          for (var i = 0; i < n; i += 4) {
            var k = (i + 4) % n, dx = Math.abs(q[k] - q[i]), dy = Math.abs(q[k + 1] - q[i + 1]), m = dx > 12 && dy > 12 ? Math.ceil(Math.max(dx, dy) / 110) : 1;
            for (var j = 0; j < m; j++) for (var v = 0; v < 4; v++) r.push(q[i + v] + (q[k + v] - q[i + v]) * j / m);
          }
          return new Float32Array(r);
        }) };
      });
      return o;
    });
  }
  function spell(title, f) {
    var F = fonts[f], a = 0, b = 0, l = [];
    Array.from(title.toUpperCase().normalize('NFC')).forEach(function (c) {
      if (!F[c]) c = F[c.normalize('NFD')[0]] ? c.normalize('NFD')[0] : ' ';
      l.push({ g: F[c], a: a, b: b }); a += F[c].a; b += F[c].b;
    });
    return { l: l, a: a, b: b };
  }
  // which width of Hoffman Sans suits this name on this wall: the one that needs the least stretching sideways
  function pick(i, wall, shape) {
    var key = i + '|' + wall + '|' + shape.toFixed(1); if (cache[key]) return cache[key];
    var best = 0, off = 1e9;
    for (var f = 0; f < fonts.length; f++) { var s = spell(projects[i].title, f), d = Math.abs(Math.log(s.b / CAP / shape)); if (d < off) { off = d; best = s; } }
    return (cache[key] = best);
  }
  function measure() {
    var r = root.getBoundingClientRect(), p = photo, x = 0, y = 0;
    for (var e = p; e && e !== root; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
    W = root.clientWidth; H = Math.min(root.clientHeight, window.innerHeight);
    if (!W || !p.offsetWidth) return;
    dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    edge = W <= 760 ? 21 : 25; R0 = W <= 760 ? 44 : 64;
    var g = Math.max(5, W * .006);
    P = [x - g, y - g, x + p.offsetWidth + g, y + p.offsetHeight + g]; S = [edge, edge, W - edge, H - edge];
    cache = {}; clearings(); dirty = true; wake();
  }

  // clear spaces behind the logo and the menu, so they stay easy to read
  var holes = [];
  function clearings() {
    holes = []; if (!pen.roundRect || window.scrollY > 4) return;
    var top = cv.getBoundingClientRect(), add = function (r, px, py) { if (r.width) holes.push([r.left - top.left - px, r.top - top.top - py, r.width + 2 * px, r.height + 2 * py, (r.height + 2 * py) / 2]); };
    var logo = document.querySelector('.site-header hoffman-logo'), r = logo && logo.getBoundingClientRect();
    if (r && r.width) { add({ left: r.left, top: r.top, width: r.height, height: r.height }, -2, -2); if (r.width > r.height * 2) add({ left: r.left + r.height, top: r.top, width: r.width - r.height, height: r.height }, -2, -2); }
    document.querySelectorAll('.site-header .site-nav a, .site-header button').forEach(function (e) {
      var g = document.createRange(); g.selectNodeContents(e); var b = e.tagName === 'A' ? g.getBoundingClientRect() : e.getBoundingClientRect(); add(b, 10, e.tagName === 'A' ? -b.height * .06 : 6);
    });
  }

  /* one name round all four walls, between two depths: 0 is the photo's edge, 1 the edge of the screen. The letters' feet are always
     towards you, and each wall reads on into the next, going round anticlockwise from the bottom */
  var GROW = 1.7;
  function ring(i, d0, d1, wght) {
    if (d1 - d0 < .004 || d0 > 1.02 || !projects.length) return;
    i = mod(i, projects.length);
    var w = clamp((wght - 200) / 600), gap = Math.min(.012, (d1 - d0) * .1), mid = (d0 + d1) / 2;
    d0 += gap; d1 -= gap;
    for (var wall = 0; wall < 4; wall++) {
      var across = wall % 2 ? (P[3] - P[1]) + ((S[3] - S[1]) - (P[3] - P[1])) * mid : (P[2] - P[0]) + ((S[2] - S[0]) - (P[2] - P[0])) * mid;
      var deep = (d1 - d0) * [S[3] - P[3], S[2] - P[2], P[1] - S[1], P[0] - S[0]][wall]; if (deep < .6) continue;
      var s = pick(i, wall, Math.max(.6, Math.min(12, across / deep))), full = s.a + (s.b - s.a) * w;
      for (var n = 0; n < s.l.length; n++) {
        var L = s.l[n], ox = L.a + (L.b - L.a) * w, sh = L.g.shapes;
        for (var j = 0; j < sh.length; j++) {
          var q = sh[j];
          for (var k = 0; k < q.length; k += 4) {
            var u = .012 + .976 * (ox + q[k] + (q[k + 2] - q[k]) * w) / full, t = 1 - (q[k + 1] + (q[k + 3] - q[k + 1]) * w) / CAP;    // t: 0 at the top of the capitals, 1 at their feet
            t = d0 + (d1 - d0) * (t > 0 && t < 1 ? t * (1 + (GROW - 1) * t) / GROW : t);     // nearer parts look longer
            var x0 = P[0] + (S[0] - P[0]) * t, y0 = P[1] + (S[1] - P[1]) * t, x1 = P[2] + (S[2] - P[2]) * t, y1 = P[3] + (S[3] - P[3]) * t, X, Y;
            if (wall === 0) { X = x0 + (x1 - x0) * u; Y = y1; } else if (wall === 1) { X = x1; Y = y1 + (y0 - y1) * u; }
            else if (wall === 2) { X = x1 + (x0 - x1) * u; Y = y0; } else { X = x0; Y = y0 + (y1 - y0) * u; }
            if (k) pen.lineTo(X, Y); else pen.moveTo(X, Y);
          }
          pen.closePath();
        }
      }
    }
  }
  // ring edges: 0 is the screen's edge, 1, 2, 3 closer and closer to the photo, which they reach at `n`
  function step(x, n, r) { return x >= n ? 0 : (Math.pow(r, -x) - Math.pow(r, -n)) / (1 - Math.pow(r, -n)); }

  function draw(pos, time) {
    var v = root.dataset.words, lo = Math.floor(pos + 1e-6), p = Math.max(0, pos - lo), k;
    pen.setTransform(dpr, 0, 0, dpr, 0, 0); pen.clearRect(0, 0, W, H); pen.save(); pen.beginPath();
    if (pen.roundRect) pen.roundRect(edge, edge, W - 2 * edge, H - 2 * edge, R0); else pen.rect(edge, edge, W - 2 * edge, H - 2 * edge);
    pen.clip(); pen.beginPath(); pen.fillStyle = colour;
    if (v === '1') {
      for (k = lo; k < lo + 5; k++) { var d = k - pos; ring(k, step(d + 1, 4, 2.7), step(d, 4, 2.7), 800 - 170 * Math.max(0, d)); }
    } else if (v === '2') {
      ring(lo, p, 1, 200 + 600 * Math.pow(1 - p, 1.3)); ring(lo + 1, 0, p, 200 + 600 * Math.pow(p, 1.3));
    } else {
      var N = 4, f = pos * N, a = reduce ? 0 : .2, wave = function (x) { return x + a * Math.sin(2 * Math.PI * (x / N + time / 3.6)) * Math.min(1, Math.max(0, x) * 1.5) * Math.min(1, Math.max(0, N - x) * 1.5); };
      for (k = Math.floor(f); k < f + N; k++) {
        var x = k - f, out = step(wave(x), N, 1.75), inn = step(wave(x + 1), N, 1.75), swell = reduce ? .5 : .5 - .5 * Math.sin(2 * Math.PI * (x / N + time / 3.6));
        ring(Math.floor(k / N), inn, out, 260 + 540 * swell);
      }
    }
    pen.fill(); pen.restore();
    if (holes.length) { pen.globalCompositeOperation = 'destination-out'; pen.beginPath(); holes.forEach(function (h) { pen.roundRect(h[0], h[1], h[2], h[3], h[4]); }); pen.fill(); pen.globalCompositeOperation = 'source-over'; }
  }
  var raf = 0, was = null, seen = true;
  function wake() { if (!raf && seen && !document.hidden) raf = requestAnimationFrame(tick); }
  function tick(t) {
    raf = 0; if (!fonts || !P) return;
    var pos = window.reelHome.state().pos;
    if (pos !== was || dirty || (root.dataset.words === '3' && !reduce)) { was = pos; dirty = false; draw(pos, t / 1000); }
    raf = seen && !document.hidden ? requestAnimationFrame(tick) : 0;
  }
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; wake(); }).observe(photo);
  document.addEventListener('visibilitychange', wake);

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
    fetch('/fonts/hoffman-sans/word-shapes.json').then(function (r) { return r.json(); }).then(function (d) { prepare(d); measure(); });
    if (window.ResizeObserver) { var o = new ResizeObserver(measure); o.observe(root); o.observe(photo); }
  }
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { setTimeout(measure, 1200); });   // once the logo and menu have settled
  window.reelWords = { redraw: function () { dirty = true; wake(); } };
  if (window.whenContent) window.whenContent(start); else start();
})();
