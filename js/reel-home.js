/* The homepage: a photo that stretches from one project to the next, its title bouncing in over it.
   One number runs everything, `pos`: the place in the list of projects. At a whole number that project's main image is showing;
   between two whole numbers the photo is exactly that far through the stretch, so swiping, the arrow keys and the timer all look
   the same, forwards or back. js/reel-words.js draws the big names round the photo from the same number, and handles swipes.
   The second half places About, Kind words and Contact under it. */
(function () {
  'use strict';
  var root = document.getElementById('reel-home');
  if (!root) return;
  var html = document.documentElement;

  // seconds: each project rests, then stretches into the next; after someone changes it, it waits a little longer
  var HOLD = 1.7, MOVE = 1.3, WAIT = 2.2;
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
  var photo = el('a', 'rl-photo', el('div', 'rl-mid', root));
  // the two H circles and VIEW PROJECT are drawn once per photo and clipped to it, black on light photos and white on dark ones
  var marks = [0, 1].map(function () { var m = el('span', 'rl-marks', photo); m.append(svg(LOGO, '0 0 77.0381 77.0391'), svg(LOGO, '0 0 77.0381 77.0391')); var v = el('span', 'rl-view', m); v.textContent = 'View project'; v.appendChild(svg(ARROW, '18.8 46.2 109.5 102.7')); m.setAttribute('aria-hidden', 'true'); m._t = el('span', 'rl-title', m); el('span', '', m._t); return m; });
  var live = el('p', 'tn-sr', root); live.setAttribute('aria-live', 'polite');
  var playBtn = el('button', 'rl-play', root); playBtn.type = 'button';

  /* ---------- photos */
  var projects = [], pics = [];        // pics[project]: its main image
  function load(i) {       // any project's photo, fetched the first time it's asked for
    var p = pics[mod(i, pics.length)]; if (!p || p.img) return p;
    var im = p.img = new Image(); im.alt = ''; im.src = window.reelPhoto(p.src);
    photo.insertBefore(im, marks[0]);
    var done = function () { if (p.ready) return; p.ready = true; p.ink = [light(im, .48, .0295, .04, .04), light(im, .48, .9212, .04, .04), light(im, .8, .93, .17, .03)]; p.look = titleLook(im, p.title); p.shade = patchy(im); if (p.shade) p.ink[2] = false; p.v = (p.v || 0) + 1; dirty = true; wake(); };
    (im.decode ? im.decode() : Promise.reject()).then(done, function () { if (im.complete) done(); else im.onload = im.onerror = done; });
    return p;
  }
  // is this part of the photo light? (left, top, width, height, as shares of the 4:5 frame)
  function light(im, x0, y0, w0, h0) { var v = greys(im, x0, y0, w0, h0); return v[128] > 140; }
  // would part of VIEW PROJECT get lost? (the corner is part light and part dark, so neither black nor white reads all the way along)
  function patchy(im) { var v = greys(im, .8, .93, .17, .03); return v.length > 1 && (v[128] > 140 ? v[38] < 105 : v[217] > 150); }
  // the title: black or white, whichever is easier to read over the part of the photo it covers. Where the photo is busy there, a soft
  // patch in the photo's own colour goes behind the words (`patch`: its colour and strength)
  function titleLook(im, title) {
    ruler.font = "700 100px '" + FACES[face][0] + "'"; var tall = Math.min(FACES[face][1], 8400 / ruler.measureText(title.toUpperCase()).width) * .0062, d = spots(im, .08, .5 - Math.max(.1, tall) / 2, .84, Math.max(.1, tall)), ok = [[0, 0, 0, 0], [0, 0, 0, 0]], sum = 0;       // spots that read well under black, and under white
    for (var i = 0; i < d.length; i += 4) { var g = grey(d, i); sum += g; [10, 255].forEach(function (ink, k) { if (Math.abs(g - ink) >= 110) { ok[k][0]++; for (var c = 0; c < 3; c++) ok[k][c + 1] += d[i + c]; } }); }
    var n = d.length / 4 || 1, black = Math.abs(ok[0][0] - ok[1][0]) > n * .05 ? ok[0][0] > ok[1][0] : sum / n > 140, o = ok[black ? 0 : 1], lost = 1 - o[0] / n, to = black ? 255 : 0;
    var rgb = [1, 2, 3].map(function (c) { return Math.round((o[0] ? o[c] / o[0] : to) * .8 + to * .2); });
    return { black: black, patch: 'rgba(' + rgb + ',' + (Math.min(.9, .5 + lost) * FACES[face][3]).toFixed(2) + ')' };
  }
  // the brightness of 256 spots across that area, darkest first
  function greys(im, x0, y0, w0, h0) {
    var d = spots(im, x0, y0, w0, h0), v = []; if (!d.length) return [0];
    for (var i = 0; i < d.length; i += 4) v.push(grey(d, i));
    return v.sort(function (a, b) { return a - b; });
  }
  function grey(d, i) { return .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]; }
  function spots(im, x0, y0, w0, h0) {
    try {
      var w = im.naturalWidth, h = im.naturalHeight, cw = Math.min(w, h * .8), ch = cw * 1.25, c = document.createElement('canvas');
      c.width = c.height = 16; var x = c.getContext('2d');
      x.drawImage(im, (w - cw) / 2 + cw * x0, (h - ch) / 2 + ch * y0, cw * w0, ch * h0, 0, 0, 16, 16);
      return x.getImageData(0, 0, 16, 16).data;
    } catch (e) { return []; }
  }

  /* ---------- where everything is */
  var pos = 0;             // in projects (keeps counting past the end, so it never has to rewind)
  var from = 0, to = 0;    // changing on its own: from, to, and how far through (tw)
  var want = null;         // where someone's swipe is taking it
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
    var t = p ? bezier(p, 0, .76, 1, .24) : 0;      // back to even time: the stretch speeds up and slows down on its own
    titleAt(marks[0]._t, 1 - t / .52, -1);
    if (!p || a === b) { marks[1].style.clipPath = 'inset(100% 0 0 0)'; return; }
    b.img.style.visibility = 'visible'; b.img.style.transform = 'translateY(' + ((1 - p) * 100).toFixed(3) + '%) scaleY(' + p.toFixed(5) + ')';
    mark(marks[1], b, 'inset(' + ((1 - p) * 100).toFixed(3) + '% 0 0 0)');
    titleAt(marks[1]._t, (t - .44) / .56, 1);
  }
  /* ---------- the title in the middle of the photo: its letters drop in from above and jump up from below, one after another, and
     settle into line with a small bounce. Always one line, in Bold Squeezed */
  var ruler = document.createElement('canvas').getContext('2d');
  // draft: the title's font, how tall it may get (cqw), extra space between words (em) and how strong the patch behind it is
  var FACES = { squeezed: ['Hoffman Sans Squeezed', 17, 0, 1], ultra: ['Hoffman Sans Ultra Squeezed', 30, .09, .6], tall: ['Hoffman Sans Ultra Squeezed', 62, .09, .3] }, face = 'squeezed';
  function setTitle(t, title) {       // each letter is its own piece, spaced with the font's own kerning
    var box = t.firstChild, cs = Array.from(title.toUpperCase()), so = ''; box.textContent = '';
    ruler.font = "700 100px '" + FACES[face][0] + "'"; t.style.fontFamily = "'" + FACES[face][0] + "', sans-serif"; var wide = function (s) { return ruler.measureText(s).width; };
    t.style.fontSize = Math.min(FACES[face][1], 8400 / (wide(cs.join('')) + (cs.join('').split(' ').length - 1) * FACES[face][2] * 100)).toFixed(3) + 'cqw';      // as wide as the photo allows (8% clear at each side), but never too tall
    t._was = null; t._c = cs.map(function (c, i) {
      var e = el('span', 'rl-tc', box), kern = so ? wide(so + c) - wide(so) - wide(c) : 0; so += c;
      e.textContent = c === ' ' ? '\u00a0' : c; if (Math.abs(kern) > .2) e.style.marginLeft = (kern / 100).toFixed(3) + 'em';
      if (c === ' ') e.style.marginRight = FACES[face][2] + 'em'; e._at = cs.length > 1 ? i / (cs.length - 1) : .5; return e;
    });
  }
  function titleAt(t, q, way) {      // q: 0 gone, 1 in place; way: 1 arriving, -1 leaving
    q = Math.max(0, Math.min(1, q)); var key = way + q.toFixed(4); if (!t._c || t._was === key) return;
    t._was = key; t.style.setProperty('--show', Math.min(1, q * 1.6).toFixed(3));
    WAYS[style](t, q, way);
  }
  // draft: ways for the title to come and go. soft: quick then gentle; stagger: how far letter e has got, when they follow one another
  var style = 'bounce', soft = function (x) { return 1 - Math.pow(1 - x, 3); };
  function stagger(e, q, way, by) { return Math.max(0, Math.min(1, q * (1 + by) - by * (way > 0 ? e._at : 1 - e._at))); }
  function put(e, x, move, blur) { e.style.opacity = x < 1 ? Math.min(1, x * 1.25).toFixed(3) : ''; e.style.transform = x < 1 ? move : ''; e.style.filter = x < 1 && blur ? 'blur(' + blur + ')' : ''; }
  var WAYS = {
    bounce: function (t, q, way) { t._c.forEach(function (e, i) {
      var x = stagger(e, q, way, .6), y = way > 0 ? 2.9 * Math.pow(x - 1, 3) + 1.9 * Math.pow(x - 1, 2) : -Math.pow(1 - x, 3);
      e.style.transform = x < 1 ? 'translateY(' + (y * (i % 2 ? -82 : 82)).toFixed(2) + 'cqw)' : '';
    }); },
    // the same up and down letters, but only a small hop
    hop: function (t, q, way) { t._c.forEach(function (e, i) {
      var x = stagger(e, q, way, .6), y = way > 0 ? 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2) : -Math.pow(1 - x, 2);
      put(e, x, 'translateY(' + (y * (i % 2 ? -.42 : .42)).toFixed(3) + 'em)');
    }); },
    // the whole title rises a little into place, and keeps rising as it leaves
    lift: function (t, q, way) { put(t.firstChild, q, 'translateY(' + ((1 - soft(q)) * .4 * way).toFixed(3) + 'em)'); },
    // the letters fade in one after another, standing still
    wave: function (t, q, way) { t._c.forEach(function (e) { put(e, stagger(e, q, way, 1.4), ''); }); },
    // it comes into focus
    focus: function (t, q) { put(t.firstChild, q, '', ((1 - soft(q)) * .16).toFixed(3) + 'em'); },
    // the letters start a touch apart and draw together
    settle: function (t, q) { var k = 1 - soft(q); t._c.forEach(function (e) { put(e, q, 'translateX(' + ((e._at - .5) * k * 1.1).toFixed(3) + 'em)'); }); }
  };
  function mark(m, q, clip) {       // the H circles and VIEW PROJECT over photo q: coloured to suit it, once, and clipped to it
    m.style.clipPath = clip;
    if (m._q === q && m._v === q.v) return;
    m._q = q; m._v = q.v;
    [0, 1, 2].forEach(function (i) { m.children[i].classList.toggle('k', !!(q.ink && q.ink[i])); });
    m.classList.toggle('shade', !!q.shade);
    setTitle(m._t, q.title); m._t.classList.toggle('k', !!(q.look && q.look.black)); m._t.style.setProperty('--patch', q.look ? q.look.patch : 'transparent');
  }

  var shown = -1;
  function draw() {
    var lo = Math.floor(pos + 1e-6), f = pos - lo, now = mod(Math.round(pos), projects.length); if (f < 1e-4) f = 0;
    photoPair(lo, f); if (window.reelWords) window.reelWords.draw(lo + f);
    if (now !== shown) { shown = now; photo.href = '/work/' + projects[now].slug; photo.setAttribute('aria-label', projects[now].title + ': view project'); }
  }

  function settle() { [0, 1, -1, 2, -2].forEach(function (d) { load(Math.round(pos) + d); }); }   // it has stopped: fetch the photos either side

  /* ---------- the clock: runs only while something is moving. While a project rests it sleeps until the next change is due, and
     it stops altogether when the photo has scrolled away or faded out, the tab is hidden, or the photos are paused */
  var last = 0, raf = 0, nap = 0, gone = false;       // gone: scrolled far enough that the photo has faded out (see reel-home in home.css)
  function wake() { clearTimeout(nap); nap = 0; if (!raf && visible && !gone && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(t) {
    raf = 0;
    var dt = Math.max(0, Math.min(.05, (t - last) / 1000)), moving = false; last = t;
    if (!projects.length) return;
    if (want !== null) {                       // someone is changing it: follow, with a little weight
      pos += (want - pos) * (1 - Math.exp(-dt * 13)); moving = true;
      if (Math.abs(want - pos) < .0015) { pos = want; want = null; rest = WAIT; settle(); live.textContent = projects[mod(pos, projects.length)].title; }
    } else if (tw >= 0) {                      // on to the next project
      tw += dt / MOVE; pos = from + (to - from) * ease(tw); moving = true;
      if (tw >= 1) { pos = to; tw = -1; rest = HOLD; settle(); }
    } else if (playing && rest <= 0 && load(pos).ready && load(pos + 1).ready) {   // waits for the photo rather than showing a gap (load wakes the clock when it's in)
      from = pos; to = pos + 1; tw = 0; moving = true;
    }
    if (moving || dirty) { dirty = false; draw(); }
    if (moving) { if (want === null && tw < 0) rest -= dt; raf = requestAnimationFrame(tick); }
    else if (playing && rest > 0) { nap = setTimeout(function () { rest = 0; wake(); }, rest * 1000); }
  }
  function look() { var g = !reduce && land > 0 && window.scrollY > land * .7; if (g !== gone) { gone = g; wake(); } }

  // on (1) or back (-1) by hand
  function turn(d) { wake(); want = Math.round(want !== null ? want : tw >= 0 ? to : pos) + d; tw = -1; }
  function setPlay(p) { playing = p; playBtn.textContent = p ? 'Pause photos' : 'Play photos'; }
  playBtn.addEventListener('click', function () { setPlay(!playing); wake(); });

  /* ---------- start */
  function start() {
    projects = (window.PROJECTS || []).filter(function (p) { return p.hero || (p.images && p.images[0]); });
    if (!projects.length) return;
    pics = projects.map(function (p) { return { src: p.hero || p.images[0], title: p.title }; });
    if (document.fonts) document.fonts.load("700 20px 'Hoffman Sans Squeezed'").then(function () { pics.forEach(function (q) { q.v = (q.v || 0) + 1; }); dirty = true; wake(); }, function () {});     // kerning needs the font
    setPlay(playing); settle(); draw(); wake(); placeSection();
    if (window.IntersectionObserver) new IntersectionObserver(function (en) { visible = en[en.length - 1].isIntersecting; wake(); }).observe(root);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('scroll', look, { passive: true });
  }
  window.reelHome = { face: function (n) { face = n; pics.forEach(function (q) { if (q.ready) { q.look = titleLook(q.img, q.title); } q.v = (q.v || 0) + 1; }); draw(); }, look: function (n) { style = n; marks.forEach(function (m) { var t = m._t; t._was = null; [t.firstChild].concat(t._c || []).forEach(function (e) { e.style.opacity = e.style.transform = e.style.filter = ''; }); }); draw(); }, greyAt: greyAt, turn: turn, state: function () { return { pos: pos, project: projects[mod(Math.round(pos), projects.length)].title, want: want, awake: !!raf }; }, pause: function () { setPlay(false); }, play: function () { setPlay(true); wake(); } };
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
  // the open section starts below the first screen, so the homepage opens on the photos alone. Whichever section it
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
    if (y <= end || photo.getBoundingClientRect().bottom + window.scrollY <= end) return;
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
