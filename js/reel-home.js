/* The homepage: a wheel of project names and, beside it, a photo that stretches from one project to the next.
   One number runs both: `pos`, the wheel's place in projects. At a whole number a project's name is at the arrow and its main
   image is showing. Between two whole numbers the wheel is part way round and the photo is exactly that far through the stretch,
   so scrolling, swiping or the timer all look the same, forwards or back.
   The second half places About, Kind words and Contact under it. */
(function () {
  'use strict';
  var root = document.getElementById('reel-home');
  if (!root) return;
  var html = document.documentElement;

  // seconds: each project rests, then stretches into the next; after someone turns the wheel it waits a little longer
  var HOLD = 1, MOVE = 1, WAIT = 2.2;
  var NOTCH = 90;                       // scroll distance that turns the wheel by one project
  var SIZE = .7;                        // the names' size, as a share of the largest that fits the column
  var TIP = 9;                          // the fan: how far its tip is from the names, in type sizes (nearer spreads them wider)
  var PAIR = 15;                        // from the arrow to the photo's left edge, in type sizes
  var ARROW = 'M77 148.9L66.1 138.1L82.6 121.6C84.5 119.7 86.6 117.8 89 115.7C91.4 113.6 94 111.6 96.6 109.5C99.2 107.4 101.6 105.5 104 103.7C106.4 101.9 108.4 100.4 110.2 99.1L108.9 102.5C106.9 102.9 104.7 103.3 102.2 103.8C99.7 104.3 97.2 104.7 94.6 105C92 105.3 89.5 105.5 87.2 105.5L18.8 105.5L18.8 89.7L87.2 89.7C89.5 89.7 92 89.9 94.6 90.2C97.2 90.5 99.7 90.9 102.2 91.4C104.7 91.9 106.9 92.3 108.9 92.7L110.2 96.1C107.9 94.4 105.1 92.2 101.8 89.7C98.5 87.2 95 84.5 91.6 81.7C88.2 78.9 85.2 76.1 82.6 73.6L66.1 57.1L77 46.2L128.3 97.6L77 148.9Z';
  var LOGO = 'M38.5186,77.0391C17.2793,77.0391,0,59.7598,0,38.5195S17.2793,0,38.5186,0s38.5195,17.2793,38.5195,38.5195-17.2793,38.5195-38.5195,38.5195ZM38.5186,6.8027c-17.4883,0-31.7158,14.2285-31.7158,31.7168s14.2275,31.7168,31.7158,31.7168,31.7168-14.2285,31.7168-31.7168S56.0068,6.8027,38.5186,6.8027ZM26.2723,21.9581h7.3088v12.2958h9.8751v-12.2958h7.3088v33.123h-7.3088v-12.8974h-9.8751v12.8974h-7.3088V21.9581Z';
  var NS = 'http://www.w3.org/2000/svg';
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var mod = function (v, n) { return ((v % n) + n) % n; };

  function bezier(x, x1, y1, x2, y2) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    var lo = 0, hi = 1, t = x;
    for (var i = 0; i < 22; i++) { if (3 * x1 * t * (1 - t) * (1 - t) + 3 * x2 * t * t * (1 - t) + t * t * t < x) lo = t; else hi = t; t = (lo + hi) / 2; }
    return 3 * y1 * t * (1 - t) * (1 - t) + 3 * y2 * t * t * (1 - t) + t * t * t;
  }
  var ease = function (x) { return bezier(x, .76, 0, .24, 1); };

  function svg(d, box) {
    var s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    if (box) s.setAttribute('viewBox', box); p.setAttribute('d', d); s.appendChild(p); return s;
  }
  function el(tag, cls, parent) { var e = document.createElement(tag); e.className = cls; if (parent) parent.appendChild(e); return e; }

  /* ---------- page parts */
  var wheel = el('div', 'rl-wheel', root), mid = el('div', 'rl-mid', root), photo = el('a', 'rl-photo', mid);
  wheel.tabIndex = 0; wheel.setAttribute('role', 'group'); wheel.setAttribute('aria-label', 'Projects. Use the up and down arrow keys to change project, and Enter to open it.');
  var ink = el('canvas', 'rl-names', wheel), pen = ink.getContext('2d'), arrow = svg(ARROW);
  ink.setAttribute('aria-hidden', 'true');
  arrow.setAttribute('class', 'rl-arrow'); arrow.setAttribute('width', '1'); arrow.setAttribute('height', '1'); arrow.setAttribute('aria-hidden', 'true'); wheel.appendChild(arrow);
  // the two H circles and VIEW PROJECT are drawn once per photo and clipped to it, black on light photos and white on dark ones
  var marks = [0, 1].map(function () { var m = el('span', 'rl-marks', photo); m.append(svg(LOGO, '0 0 77.0381 77.0391'), svg(LOGO, '0 0 77.0381 77.0391')); var v = el('span', 'rl-view', m); v.textContent = 'View project'; v.appendChild(svg(ARROW, '18.8 46.2 109.5 102.7')); m.setAttribute('aria-hidden', 'true'); return m; });
  var live = el('p', 'tn-sr', root); live.setAttribute('aria-live', 'polite');
  var playBtn = el('button', 'rl-play', root); playBtn.type = 'button';

  /* ---------- photos */
  var projects = [], pics = [];        // pics[project]: its main image
  function load(i) {       // the photo at any place on the wheel, fetched the first time it's asked for
    var p = pics[mod(i, pics.length)]; if (!p || p.img) return p;
    var im = p.img = new Image(); im.alt = ''; im.src = window.reelPhoto(p.src);
    photo.insertBefore(im, marks[0]);
    var done = function () { if (p.ready) return; p.ready = true; p.ink = [light(im, .48, .0295, .04, .04), light(im, .48, .9212, .04, .04), light(im, .8, .93, .17, .03)]; p.shade = patchy(im); if (p.shade) p.ink[2] = false; p.v = 1; dirty = true; wake(); };
    (im.decode ? im.decode() : Promise.reject()).then(done, function () { if (im.complete) done(); else im.onload = im.onerror = done; });
    return p;
  }
  // is this part of the photo light? (left, top, width, height, as shares of the 4:5 frame)
  function light(im, x0, y0, w0, h0) { var v = greys(im, x0, y0, w0, h0); return v[128] > 140; }
  // would part of VIEW PROJECT get lost? (the corner is part light and part dark, so neither black nor white reads all the way along)
  function patchy(im) { var v = greys(im, .8, .93, .17, .03); return v.length > 1 && (v[128] > 140 ? v[38] < 105 : v[217] > 150); }
  // the brightness of 256 spots across that area, darkest first
  function greys(im, x0, y0, w0, h0) {
    try {
      var w = im.naturalWidth, h = im.naturalHeight, cw = Math.min(w, h * .8), ch = cw * 1.25, c = document.createElement('canvas');
      c.width = c.height = 16; var x = c.getContext('2d');
      x.drawImage(im, (w - cw) / 2 + cw * x0, (h - ch) / 2 + ch * y0, cw * w0, ch * h0, 0, 0, 16, 16);
      var d = x.getImageData(0, 0, 16, 16).data, v = [];
      for (var i = 0; i < d.length; i += 4) v.push(.299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]);
      return v.sort(function (a, b) { return a - b; });
    } catch (e) { return [0]; }
  }

  /* ---------- where everything is */
  var pos = 0;             // the wheel, in projects (keeps counting past the end, so it never has to rewind)
  var from = 0, to = 0;    // the wheel turning on its own or being let go: from, to, and how far through (tw)
  var want = null;         // where someone's scroll or swipe is taking the wheel
  var tw = -1;
  var rest = HOLD, playing = !reduce, visible = true, dirty = true;

  // how light the photo on show is at a point on the screen, 0 to 255 (for the menu words that pass over it)
  var pair = [null, null, 0], beat = 0;
  function greyAt(x, y) {
    var r = photo.getBoundingClientRect(), u = (x - r.left) / r.width, v = (y - r.top) / r.height, up = v < 1 - pair[2];
    var q = up ? pair[0] : pair[1]; v = up ? v / (1 - pair[2]) : (v - 1 + pair[2]) / pair[2];
    if (!q || !q.ready || !(u >= 0 && u <= 1 && v >= 0 && v <= 1)) return null;
    if (!q.grid) try {        // a tiny copy of the photo, cropped as it is here, made once
      var im = q.img, w = im.naturalWidth, h = im.naturalHeight, cw = Math.min(w, h * .8), c = document.createElement('canvas'); c.width = 12; c.height = 15;
      var g = c.getContext('2d'); g.drawImage(im, (w - cw) / 2, (h - cw * 1.25) / 2, cw, cw * 1.25, 0, 0, 12, 15); q.grid = g.getImageData(0, 0, 12, 15).data;
    } catch (e) { return null; }
    var i = 4 * (Math.min(14, Math.floor(v * 15)) * 12 + Math.min(11, Math.floor(u * 12)));
    return .299 * q.grid[i] + .587 * q.grid[i + 1] + .114 * q.grid[i + 2];
  }
  function photoPair(i, p) {        // project i's photo squashes up to the top while the next stretches up from the bottom
    var a = load(i), b = p ? load(i + 1) : a;
    [pair[0], pair[1]].forEach(function (q) { if (q && q !== a && q !== b) q.img.style.visibility = 'hidden'; });
    pair = [a, b, p]; if (window.scrollY > 40 && window.navContrast && (!p || ++beat % 6 === 0)) window.navContrast();
    a.img.style.visibility = 'visible'; a.img.style.transform = p ? 'scaleY(' + (1 - p).toFixed(5) + ')' : 'none';
    mark(marks[0], a, 'inset(0 0 ' + (p * 100).toFixed(3) + '% 0)');
    if (!p || a === b) { marks[1].style.clipPath = 'inset(100% 0 0 0)'; return; }
    b.img.style.visibility = 'visible'; b.img.style.transform = 'translateY(' + ((1 - p) * 100).toFixed(3) + '%) scaleY(' + p.toFixed(5) + ')';
    mark(marks[1], b, 'inset(' + ((1 - p) * 100).toFixed(3) + '% 0 0 0)');
  }
  function mark(m, q, clip) {       // the H circles and VIEW PROJECT over photo q: coloured to suit it, once, and clipped to it
    m.style.clipPath = clip;
    if (m._q === q && m._v === q.v) return;
    m._q = q; m._v = q.v;
    [0, 1, 2].forEach(function (i) { m.children[i].classList.toggle('k', !!(q.ink && q.ink[i])); });
    m.classList.toggle('shade', !!q.shade);
  }

  /* ---------- the names: real letter shapes, printed on something round that rolls.
     Beside the photo it's a cone lying on its side, so the names fan out from its tip; under the photo (phones) it's a drum, so
     they stay level. Either way they squash and bend as they roll over the top and bottom edges, and stop dead at the edge. */
  var letters = null, kern = null, CAP = 715;      // each letter's outline, Bold Squeezed and Bold together (scripts/build-letters.py)
  var fs = 40, reach = 300, radius = 900, cy = 300, inset = 40, set = [];   // set[project]: its name's letters, its two widths and how far it can widen
  var below = window.matchMedia('(max-width: 760px), (orientation: portrait)'), under = false, flat = false, mid0 = 0, gap = 1;   // the wheel is under the photo (same rule as home.css), and is a level drum there
  var bend = 1, pad = 0, dpr = 1, colour = '#000';
  function prepare(d) {     // long straight edges are cut into short pieces, so they can curve
    kern = d.kern; letters = {};
    Object.keys(d.letters).forEach(function (c) {
      var L = d.letters[c];
      letters[c] = { a: L[0], b: L[1], shapes: L[2].map(function (q) {
        var o = [], n = q.length;
        for (var i = 0; i < n; i += 4) {
          var k = (i + 4) % n, m = Math.max(1, Math.ceil(Math.max(Math.abs(q[k + 1] - q[i + 1]), Math.abs(q[k] - q[i]) / 3) / 70));
          for (var j = 0; j < m; j++) for (var v = 0; v < 4; v++) o.push(q[i + v] + (q[k + v] - q[i + v]) * j / m);
        }
        return new Float32Array(o);
      }) };
    });
  }
  function spell(title) {   // where each letter sits, at both widths, in type sizes
    var t = title.toUpperCase().normalize('NFC'), a = 0, b = 0, prev = '', out = [];
    Array.from(t).forEach(function (c) {
      if (!letters[c]) c = letters[c.normalize('NFD')[0]] ? c.normalize('NFD')[0] : ' ';
      var k = kern[prev + c]; if (k) { a += k[0]; b += k[1]; }
      out.push({ c: letters[c], a: a, b: b }); a += letters[c].a; b += letters[c].b; prev = c;
    });
    return { l: out, a: a / 1000, b: b / 1000, open: 1 };
  }
  function widthOf(s, wd) { return s.a + (s.b - s.a) * wd; }
  function measure() {
    under = below.matches; flat = under && !root.hasAttribute('data-fan'); if (!under) wheel.style.height = ''; mid0 = wheel.clientWidth / 2;
    var w = wheel.clientWidth, h = wheel.clientHeight, cs = getComputedStyle(root), space = parseFloat(cs.columnGap) || 0;
    // beside the photo: the names' size comes from the room either side of a centred photo, and their column is then just wide enough for them
    if (!under) w = (root.clientWidth - 2 * parseFloat(cs.paddingLeft) - mid.offsetWidth) / 2 - space;
    if (!w || !projects.length || !letters) return;
    set = projects.map(function (p) { return spell(p.title); });
    var longest = Math.max.apply(null, set.map(function (s) { return s.a; }));
    if (under) fs = Math.min(64, w / (longest + (flat ? 2.5 : 1.7)));           // the longest name just fits, with the arrow's space (on both sides if centred)
    else { fs = SIZE * Math.min(54, w / (longest + 1.2 + .3)); w = PAIR * fs - space; }   // and here the little kick to the right too
    gap = flat ? .94 : under ? 1 : 1.25;
    if (flat) reach = Math.min(1.75 * fs, innerHeight * .14);
    else {                    // the fan's far ends stay within the photo's height
      radius = TIP * fs; bend = Math.min(.5, Math.asin((under ? Math.min(3 * fs, innerHeight * .13) : h / 2 - fs * .5) / (radius + longest * fs)));
      reach = radius * Math.sin(bend);
    }
    var tall = flat ? reach : (radius + longest * fs) * Math.sin(bend);
    if (under) { h = Math.ceil(2 * tall); wheel.style.height = h + 'px'; }
    root.style.setProperty('--rl-w', w.toFixed(1) + 'px');
    var room = w / fs - (flat ? 2.5 : under ? 1.7 : 1.35);
    set.forEach(function (s) { s.open = Math.max(0, Math.min(1, (room - s.a) / (s.b - s.a))); });   // a long name only widens as far as there's room
    inset = 1.2 * fs; cy = h / 2;
    // the canvas is a little bigger than the wheel, for the fan's far ends
    pad = flat ? 0 : Math.ceil(fs); dpr = Math.min(3, window.devicePixelRatio || 1);
    var cw = Math.ceil(w + 2 * pad), ch = Math.ceil(h + 2 * pad);
    ink.width = Math.round(cw * dpr); ink.height = Math.round(ch * dpr); ink.style.width = cw + 'px'; ink.style.height = ch + 'px'; ink.style.top = ink.style.left = -pad + 'px';
    colour = getComputedStyle(wheel).color;
    dirty = true; wake();
  }
  document.addEventListener('themechange', function () { colour = getComputedStyle(wheel).color; dirty = true; wake(); });
  // one name: `turn` is how far round it is, in radians of the drum (or of the fan), `wd` how wide it has opened, `x0` where it starts
  function print(s, turn, wd, x0) {
    var k = fs / 1000, HALF = Math.PI / 2, i, j, q, n, x, y, u, v, a, r, z, X, Y;
    for (i = 0; i < s.l.length; i++) {
      var g = s.l[i], ox = g.a + (g.b - g.a) * wd;
      for (j = 0; j < g.c.shapes.length; j++) {
        q = g.c.shapes[j]; n = q.length;
        for (var p = 0; p < n; p += 4) {
          u = (ox + q[p] + (q[p + 2] - q[p]) * wd) * k; v = (CAP / 2 - q[p + 1] - (q[p + 3] - q[p + 1]) * wd) * k;
          if (flat) {         // round the drum: height becomes an angle, and the sides draw in as it turns away
            a = turn + v / reach; a = a < -HALF ? -HALF : a > HALF ? HALF : a; z = Math.cos(a);
            X = mid0 + (x0 + u) * (1 - .1 * (1 - z)); Y = cy + reach * Math.sin(a);
          } else {            // round the cone: the same, but every name points back to the tip
            r = radius + x0 + u; a = (turn + Math.atan2(v, r)) / bend; a = a < -HALF ? -HALF : a > HALF ? HALF : a;
            r = radius + (r - radius) * (1 - .06 * (1 - Math.cos(a))); a = bend * Math.sin(a);
            X = inset - radius + r * Math.cos(a); Y = cy + r * Math.sin(a);
          }
          if (p) pen.lineTo(X, Y); else pen.moveTo(X, Y);
        }
        pen.closePath();
      }
    }
  }

  // the arrow and the arriving name overshoot to the right, then settle: the same bounce as the original animation
  var KICK = [[0, 0], [9, .2574, .806, 0, .499, .618], [11.784, .2876, .325, .653, .683, 1], [16.392, .1175, .631, 0, .605, .592], [21, .0323, .203, .418, .503, .742], [30, 0, .231, .618, .551, 1]];
  function kick(f) {
    if (f <= 0 || f >= 30) return 0;
    var i = 1; while (f > KICK[i][0]) i++;
    var a = KICK[i - 1], b = KICK[i];
    return a[1] + (b[1] - a[1]) * bezier((f - a[0]) / (b[0] - a[0]), b[2], b[3], b[4], b[5]);
  }
  var bounce = -1, bounceAt = 0;       // frames since a name crossed to the arrow, and which name

  function draw() {
    if (!set.length) return;
    var n = projects.length, lo = Math.floor(pos + 1e-6), f = pos - lo; if (f < 1e-4) f = 0;
    photoPair(lo, f);

    var near = Math.round(pos), pitch = fs * gap, as = .78 * fs / 109.5, turn = pitch / (flat ? reach : radius), edge = flat ? Math.PI / 2 : bend * Math.PI / 2;
    var kk = bounce >= 0 ? kick(bounce) * fs : 0, kn = bounce >= 0 ? kick(bounce - 3) * fs : 0;
    // level and centred: the arrow sits just left of the name, gliding as one name's width gives way to the next
    var full = function (i) { var s = set[mod(i, n)]; return widthOf(s, s.open); }, ax = flat ? mid0 - (full(lo) + (full(lo + 1) - full(lo)) * f * f * (3 - 2 * f)) * fs / 2 - (1.2 + .3 * Math.sin(Math.PI * f)) * fs : 0;
    arrow.style.transform = 'translate(' + (ax + kk - 18.8 * as).toFixed(2) + 'px,' + cy + 'px) scale(' + as.toFixed(4) + ') translateY(-97.6px)';
    pen.setTransform(dpr, 0, 0, dpr, pad * dpr, pad * dpr); pen.clearRect(-pad, -pad, ink.width, ink.height); pen.fillStyle = colour; pen.beginPath();
    var far = Math.ceil(edge / turn + .5);
    for (var i = near - far; i <= near + far; i++) {
      var away = i - pos, d = Math.abs(away), s = set[mod(i, n)];
      if ((d - .4) * turn >= edge) continue;
      // the name coming up to the arrow widens from Bold Squeezed towards Bold, and narrows again as it leaves
      var open = d < 1 ? 1 - d : 0, wd = open * open * (3 - 2 * open) * s.open;
      print(s, away * turn, wd, (i === bounceAt ? kn * .5 : 0) - (flat ? widthOf(s, wd) * fs / 2 : 0));
    }
    pen.fill();
    var now = mod(near, n);
    if (now !== shown) {
      shown = now; photo.href = '/work/' + projects[now].slug; photo.setAttribute('aria-label', projects[now].title + ': view project');
      if (near !== bounceAt) { bounceAt = near; bounce = 0; }
    }
  }
  var shown = -1;

  function settle() { [0, 1, -1, 2, -2].forEach(function (d) { load(Math.round(pos) + d); }); }   // the wheel has stopped: fetch the photos either side

  /* ---------- the clock: runs only while something is moving. While a project rests it sleeps until the next change is due, and
     it stops altogether when the photo has scrolled away or faded out, the tab is hidden, or the photos are paused */
  var last = 0, raf = 0, nap = 0, gone = false;       // gone: scrolled far enough that the photo has faded out (see reel-home in home.css)
  function wake() { clearTimeout(nap); nap = 0; if (!raf && visible && !gone && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(t) {
    raf = 0;
    var dt = Math.max(0, Math.min(.05, (t - last) / 1000)), moving = false; last = t;
    if (!projects.length) return;
    if (want !== null) {                       // someone is turning it: follow, with a little weight
      pos += (want - pos) * (1 - Math.exp(-dt * 13)); moving = true;
      if (!held && Math.abs(want - pos) < .0015) { pos = want; want = null; rest = WAIT; settle(); live.textContent = projects[mod(pos, projects.length)].title; }
    } else if (tw >= 0) {                      // on to the next project
      tw += dt / MOVE; pos = from + (to - from) * ease(tw); moving = true;
      if (tw >= 1) { pos = to; tw = -1; rest = HOLD; settle(); }
    } else if (playing && rest <= 0 && load(pos).ready && load(pos + 1).ready) {   // waits for the photo rather than showing a gap (load wakes the clock when it's in)
      from = pos; to = pos + 1; tw = 0; moving = true;
    }
    if (bounce >= 0) { bounce += dt * 60 / 1.6; if (bounce > 34) bounce = -1; moving = true; }
    if (moving || dirty) { dirty = false; draw(); }
    if (moving) { if (want === null && tw < 0) rest -= dt; raf = requestAnimationFrame(tick); }
    else if (playing && rest > 0) { nap = setTimeout(function () { rest = 0; wake(); }, rest * 1000); }
  }
  function look() { var g = !reduce && land > 0 && window.scrollY > land * .7; if (g !== gone) { gone = g; wake(); } }

  /* ---------- turning the wheel by hand */
  var held = false, wheelTimer = 0, base = 0;
  function grab() { wake(); if (want === null) { base = Math.round(tw >= 0 ? to : pos); want = pos; } tw = -1; }
  function snap(push) {                       // lands on a whole project, the way it was heading
    var d = want + (push || 0) - base;
    base = want = base + (Math.abs(d) < .2 ? 0 : d > 0 ? Math.max(1, Math.round(d)) : Math.min(-1, Math.round(d)));
  }
  wheel.addEventListener('wheel', function (e) {
    if (e.ctrlKey || !projects.length) return;
    e.preventDefault(); grab(); held = true;
    var d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (e.deltaMode === 1) d *= 30; else if (e.deltaMode === 2) d *= 300;
    want += Math.max(-1, Math.min(1, d / NOTCH)); want = Math.max(pos - 3, Math.min(pos + 3, want));
    clearTimeout(wheelTimer); wheelTimer = setTimeout(function () { held = false; snap(); wake(); }, 130);
  }, { passive: false });
  var y0 = 0, w0 = 0, moved = 0, vel = 0, ly = 0, lt = 0, pid = null;
  function drag() { return Math.max(44, fs * gap * 1.3); }      // how far a finger travels per project
  wheel.addEventListener('pointerdown', function (e) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || !projects.length) return;
    pid = e.pointerId; y0 = ly = e.clientY; lt = e.timeStamp; moved = vel = 0; clearTimeout(wheelTimer);
    try { wheel.setPointerCapture(pid); } catch (err) {}
  });
  wheel.addEventListener('pointermove', function (e) {
    if (e.pointerId !== pid) return;
    var dy = e.clientY - y0; moved = Math.max(moved, Math.abs(dy));
    if (moved < 6) return;
    if (!held) { grab(); held = true; y0 = e.clientY; dy = 0; w0 = want; }
    want = w0 - dy / drag();
    var dt = Math.max(1, e.timeStamp - lt); vel = .6 * vel + .4 * (ly - e.clientY) / dt; ly = e.clientY; lt = e.timeStamp;
  });
  function drop(e) {
    if (e.pointerId !== pid) return; pid = null;
    if (held) { held = false; wake(); snap(e.timeStamp - lt > 90 ? 0 : vel * 120 / drag()); return; }
    if (e.type !== 'pointerup' || moved >= 6) return;
    // a tap: the name at the arrow opens its project, any other name comes round to the arrow
    var r = wheel.getBoundingClientRect(), y = e.clientY - r.top - r.height / 2;
    y = flat ? y / reach : Math.atan2(y, radius - inset + (e.clientX - r.left) * wheel.offsetWidth / r.width) / bend;
    var i = Math.abs(y) < 1 ? Math.round(pos + Math.asin(y) * (flat ? reach : radius * bend) / (fs * gap)) : Math.round(pos);   // back from the curve to a place on the wheel
    if (i === Math.round(pos) && want === null) openNow(); else turn(i - Math.round(want === null ? pos : want));
  }
  wheel.addEventListener('pointerup', drop); wheel.addEventListener('pointercancel', drop);
  function turn(d) { grab(); base = want = Math.round(want) + d; }
  function openNow() { photo.click(); }
  wheel.addEventListener('keydown', function (e) {
    var d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (d) { e.preventDefault(); turn(d); } else if (e.key === 'Enter') openNow();
  });
  function setPlay(p) { playing = p; playBtn.textContent = p ? 'Pause photos' : 'Play photos'; }
  playBtn.addEventListener('click', function () { setPlay(!playing); wake(); });

  /* ---------- start */
  function start() {
    projects = (window.PROJECTS || []).filter(function (p) { return p.hero || (p.images && p.images[0]); });
    if (!projects.length) return;
    pics = projects.map(function (p) { return { src: p.hero || p.images[0] }; });
    setPlay(playing); measure(); settle(); draw(); bounce = -1; wake(); placeSection();
    if (window.ResizeObserver) new ResizeObserver(measure).observe(wheel);
    if (window.IntersectionObserver) new IntersectionObserver(function (en) { visible = en[en.length - 1].isIntersecting; wake(); }).observe(root);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('scroll', look, { passive: true });
  }
  window.reelHome = { greyAt: greyAt, state: function () { return { pos: pos, project: projects[mod(Math.round(pos), projects.length)].title, want: want, fs: fs, awake: !!raf }; }, pause: function () { setPlay(false); }, play: function () { setPlay(true); wake(); } };
  fetch('/fonts/hoffman-sans/BoldStretch-letters.json').then(function (r) { return r.json(); }).then(function (d) { prepare(d); measure(); })
    .catch(function () { arrow.style.display = 'none'; });
  if (window.whenContent) window.whenContent(start); else start();

  /* ---------- homepage sections: About, Kind words and Contact open one at a time, in the same spot */
  var SECS = ['about', 'kind-words', 'contact'];
  var isHome = function () { return html.classList.contains('mode-home'); };
  var secEl = function (id) { return document.getElementById(id); };
  var isOpen = function (id) { var s = secEl(id); return !!s && s.classList.contains('is-open'); };
  var toggle = function (id) { var b = secEl(id) && secEl(id).querySelector('.sh'); if (b) b.click(); };
  // the section being swapped out closes instantly, so the new one opens in place without the page jumping
  var closeNow = function (id) {
    var b = secEl(id) && secEl(id).querySelector('.sec-body'); if (b) b.style.transition = 'none';
    toggle(id);
    if (b) { void b.offsetHeight; b.style.transition = ''; }
  };
  function showOnly(id) { SECS.forEach(function (o) { if (o !== id && isOpen(o)) closeNow(o); }); if (!isOpen(id)) toggle(id); }
  // the open section starts below the first screen, so the homepage opens on the wheel and photos alone. Whichever section it
  // is, the top of the first thing drawn in it (quote mark, About photo or title, Contact's words) sits the same distance down.
  // 100lvh is the tallest the screen gets on a phone (Safari's bars tucked away), so nothing peeks in there either
  var tall = 0, tallAt = '';
  function sectionTop() {   // from the top of the page (measured once for each window size)
    if (tallAt !== innerWidth + 'x' + innerHeight) {
      var probe = document.createElement('div'); probe.style.cssText = 'position:absolute;visibility:hidden;height:100vh;height:100lvh'; document.body.appendChild(probe);
      tall = Math.max(probe.offsetHeight, innerHeight); tallAt = innerWidth + 'x' + innerHeight; probe.remove();
    }
    return tall + Math.max(48, Math.min(240, innerWidth * .094));
  }
  function inkTop(id) {
    var t = [].slice.call(secEl(id).querySelectorAll('.about-title, .about-photo')).map(function (e) { return e.getBoundingClientRect(); }).filter(function (r) { return r.height; });
    return t.length ? Math.min.apply(null, t.map(function (r) { return r.top; })) : null;
  }
  // measure the page with the zoom effect off (see .rl-still in home.css)
  function still(fn) { html.classList.add('rl-still'); try { return fn(); } finally { html.classList.remove('rl-still'); } }
  function landing() {        // where the page stops for an open section: it sits just under the header (closer on phones, so no project names are left showing above it)
    return sectionTop() - (parseFloat(getComputedStyle(html).getPropertyValue('--header-h')) || 100) - (innerWidth <= 760 ? 0 : 32);
  }
  var land = 0, end = '', native = window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()');
  function setLand() {        // never past the end of the page, so everything always gets to its place
    if (!isHome()) return;
    var max = Math.max(1, html.scrollHeight - innerHeight), y = Math.round(Math.max(1, Math.min(landing(), max))), e = (y / max * 100).toFixed(3) + '%';
    if (y !== land) { land = y; html.style.setProperty('--rl-land', y + 'px'); }
    if (e !== end) { end = e; html.style.setProperty('--rl-end', e); }
    if (!native) follow();
  }
  var fp = -1;
  function follow() { var p = Math.max(0, Math.min(1, window.scrollY / (land || 1))); if (p !== fp) { fp = p; html.style.setProperty('--rl-p', p.toFixed(4)); } }
  if (!native && !reduce) window.addEventListener('scroll', follow, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(setLand).observe(document.body);
  function placeSection() { still(place); setLand(); }
  function place() {
    if (!isHome()) return;
    var id = SECS.filter(isOpen)[0], body = id && secEl(id).querySelector('.sec-body'), ink;
    SECS.forEach(function (o) { var c = o !== id && secEl(o) && secEl(o).querySelector('.sec-body'); if (c) c.style.marginTop = ''; });
    ink = body && inkTop(id);
    if (ink == null) return;
    var kid = body.querySelector('.sec-inner > *'), slide = kid && getComputedStyle(kid).transform;   // it slides up a little as it opens: measure where it will land
    if (slide && slide !== 'none') ink -= new DOMMatrix(slide).m42 * (parseFloat(getComputedStyle(kid.parentNode).zoom) || 1);
    var off = sectionTop() - (ink + window.scrollY);
    if (Math.abs(off) > .3) body.style.marginTop = ((parseFloat(getComputedStyle(body).marginTop) || 0) + off).toFixed(1) + 'px';
  }
  window.addEventListener('resize', placeSection);
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { placeSection(); setTimeout(placeSection, 400); });
  // tall screens (upright tablets, very large monitors): the page can end before the section gets up under the header,
  // which leaves the reel showing above it. Add just enough space under the section for it to get there
  function roomBelow(y) {
    var sec = SECS.filter(isOpen).map(secEl)[0], body = sec && sec.querySelector('.sec-body');
    if (!body) return;
    var end = html.scrollHeight - innerHeight;
    if (y <= end || Math.max(photo.getBoundingClientRect().bottom, wheel.getBoundingClientRect().bottom) + window.scrollY <= end) return;
    body.style.setProperty('--hd-kw-after', Math.ceil((parseFloat(getComputedStyle(body).paddingBottom) || 0) + y - end) + 'px');
  }
  function clearRoom() { SECS.forEach(function (id) { var b = secEl(id) && secEl(id).querySelector('.sec-body'); if (b) b.style.removeProperty('--hd-kw-after'); }); }
  var roomW = innerWidth;
  window.addEventListener('resize', function () {   // worked out for one screen width: start again if that changes (a tablet turned on its side)
    if (innerWidth === roomW) return;
    roomW = innerWidth; clearRoom();
  });
  // the top menu, phone menu and footer links: open that section and bring it into view
  function goTo(id, smooth) {
    clearRoom();
    // open it to full height at once (its content still fades in): while it unfolds the page is too short on tall
    // screens to scroll all the way to it, and the reel would be left showing above
    var fold = secEl(id) && secEl(id).querySelector('.sec-body');
    if (fold) fold.style.transition = 'none';
    showOnly(id); placeSection();
    if (fold) { void fold.offsetHeight; fold.style.transition = ''; }
    var y = landing();
    still(function () { roomBelow(y); }); setLand();
    window.scrollTo({ top: Math.max(0, y), behavior: smooth && !reduce ? 'smooth' : 'auto' });
  }
  document.addEventListener('click', function (e) {
    if (!isHome() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var a = e.target.closest('a[href^="#"]'), id = a && a.getAttribute('href').slice(1);
    var view = document.getElementById('project-view');
    if (!id || SECS.indexOf(id) < 0 || (view && !view.hidden)) return;
    e.preventDefault();
    setTimeout(function () { try { history.replaceState(null, '', '#' + id); } catch (err) {} goTo(id, true); }, 0);
  }, true);
  var startHash = (location.hash || '').slice(1);
  if (SECS.indexOf(startHash) > -1) (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { setTimeout(function () { goTo(startHash, false); }, 300); });
})();
