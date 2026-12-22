/* Glass exit ribbon (Dec 2026), built to Andy's screen recording: every portfolio picture as a card on a
   diagonal ribbon that flows from the bottom right to the top left. Cards in the middle sit almost flat;
   toward each end they grow, twist and tumble toward you, then break up like glass as they leave: the
   colour channels split, a trail of ghost copies follows them, and they soften.
   Same page parts as the tunnel slider (stage, title under the middle card, accessibility, drag, wheel,
   arrow keys, pause off screen), and the same window.tunnelSlider hooks so the tuning page works with it. */
(function () {
  'use strict';
  var root = document.getElementById('tunnel');
  if (!root) return;
  document.documentElement.classList.add('gl-on');   // lets the page lay out around the ribbon (glass.css)

  var config = {
    // where the ribbon sits: moved from its natural spot, in % of the screen's width (+ right) and height (+ down)
    moveX: 0,
    moveY: 0,
    // shape
    cwW: 0.13,          // card width as a share of the stage width...
    cwH: 0.3,           // ...or of its height, whichever is smaller
    tall: 1.25,         // card height for its width (portrait, like the recording)
    cardWpx: 149,         // card width in px instead (0 = from the stage size)
    cardHpx: 156,         // card height in px instead (0 = width x tall)
    size: 2.02,            // scales the cards, width and height together
    radius: 0,          // corner rounding, as a share of the card width
    gap: 0.92,          // card spacing along the ribbon (1 = touching)
    pathAngle: 32,      // slope of the ribbon, degrees below level (bottom right to top left)
    pathCurve: 0,       // bends the ribbon: + curves the ends down, - curves them up
    grow: 0.6,          // how fast the cards come toward you away from the middle
    depth: 5.5,         // perspective, in card widths (lower = stronger 3D)
    tilt: 2,            // turn of the middle card (degrees)
    twist: 11,          // extra turn per card along the ribbon (degrees)
    tumble: 3.5,        // how much the end cards swing toward you, side to side
    tumbleX: -2,        // ...and top to bottom
    cut: 12,            // safety limit: cards each side ever drawn (they hide once off screen)
    // glass exit
    glassFrom: 1.6,     // cards out from the middle where the glass effect starts
    glassRange: 0.8,    // cards over which it builds to full strength
    chroma: 1,          // colour split
    ghosts: 3,          // ghost copies trailing each leaving card (0 to 6)
    ghostStep: 0.08,    // spacing of the ghost copies, in cards
    ghostAlpha: 0.45,   // how strong the ghost copies are
    blur: 3,            // softening at full strength, px
    flare: 0.4,         // light sheen at full strength
    titleScale: 1.5,   // project title block (number, name, View project): 50% bigger (21 Dec)
    // motion
    autoplaySpeed: 0.53,   // 20% quicker (was 0.44)
    speed: 1,
    smoothing: 0.085,
    friction: 0.94,
    dragSensitivity: 1,
    wheelSensitivity: 0.85,
    // phones: any setting here replaces the one above when the stage is under 600px wide
    phone: { moveX: 0, moveY: 0, cwW: 0.3, cwH: 0.3, pathAngle: 40, ghosts: 3, cardWpx: 0, cardHpx: 0, size: 1.04, glassRange: 1.6, autoplaySpeed: 0.36 }
  };
  var K = config;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var playing = !reduce;

  var clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  function modulo(v, n) { return ((v % n) + n) % n; }
  function wrapDistance(v, n) { return modulo(v + n / 2, n) - n / 2; }

  var pics = [], projects = [];
  function thumb(src) { return src.replace(/(^|\/)assets\/(work|uploads)\//, function (m, a, b) { return a + 'assets/tunnel/' + (b === 'uploads' ? 'uploads/' : ''); }); }

  // the glass split uses three single-colour copies of each photo (red, green, blue; screened together they rebuild it).
  // They are made once per photo in a canvas, so nothing has to be filtered while the ribbon moves.
  var chCache = {}, chQueue = [], chBusy = false;
  function makeChannels(src, done) {
    var c = chCache[src];
    if (c) { if (c.urls) done(c.urls); else c.wait.push(done); return; }
    c = chCache[src] = { urls: null, wait: [done] };
    chQueue.push(src); pumpChannels();
  }
  function pumpChannels() {
    if (chBusy || !chQueue.length) return;
    chBusy = true;
    var src = chQueue.shift(), c = chCache[src], img = new Image();
    var finish = function (urls) {
      c.urls = urls; c.wait.forEach(function (f) { f(urls); }); c.wait = [];
      chBusy = false; (window.requestIdleCallback || setTimeout)(pumpChannels);
    };
    img.onload = function () {
      try {
        var w = Math.min(img.naturalWidth, 512), h = Math.round(img.naturalHeight * w / img.naturalWidth);
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        var cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, w, h);
        var px = cx.getImageData(0, 0, w, h), urls = [], left = 3;
        [0, 1, 2].forEach(function (k) {
          var out = cx.createImageData(w, h), d = px.data, o = out.data;
          for (var i = k; i < d.length; i += 4) { o[i] = d[i]; o[i - k + 3] = 255; }
          var cv2 = document.createElement('canvas'); cv2.width = w; cv2.height = h; cv2.getContext('2d').putImageData(out, 0, 0);
          cv2.toBlob(function (bl) { urls[k] = bl ? URL.createObjectURL(bl) : src; if (--left === 0) finish(urls); }, 'image/jpeg', 0.9);
        });
      } catch (e) { finish(null); }
    };
    img.onerror = function () { finish(null); };
    img.src = src;
  }

  /* ---------- page parts (same as the tunnel slider, so the homepage layout and title work unchanged) */
  var stage = document.createElement('div'); stage.className = 'tn-stage gl-stage';
  stage.tabIndex = 0;
  stage.setAttribute('role', 'region');
  stage.setAttribute('aria-roledescription', 'carousel');
  stage.setAttribute('aria-label', 'Portfolio pictures. Use the left and right arrow keys to move.');
  var viewport = document.createElement('div'); viewport.className = 'tn-viewport'; viewport.setAttribute('aria-hidden', 'true');
  var track = document.createElement('div'); track.className = 'tn-track';
  viewport.appendChild(track); stage.appendChild(viewport);
  var list = document.createElement('ul'); list.className = 'tn-sr';
  var live = document.createElement('p'); live.className = 'tn-sr'; live.setAttribute('aria-live', 'polite');
  var playBtn = document.createElement('button'); playBtn.type = 'button'; playBtn.className = 'tn-play'; playBtn.textContent = 'Pause';
  root.append(stage, list, live, playBtn);
  var titleBox = document.getElementById('tunnel-title');

  var shownProject = -1;
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // the title block grows by titleScale, but never so much that the longest project name runs past the right margin
  function fitTitleScale(want) {
    var logo = document.querySelector('.site-header .brand');
    if (!titleBox || !projects.length || !logo) return want;
    var probe = document.createElement('a'); probe.className = 'tt-name';
    probe.style.cssText = 'position:absolute;visibility:hidden;left:0;top:0;white-space:nowrap';
    titleBox.appendChild(probe);
    var widest = 0;
    projects.forEach(function (p) { probe.textContent = p.title; widest = Math.max(widest, probe.getBoundingClientRect().width); });
    probe.remove();
    var room = window.innerWidth - 2 * logo.getBoundingClientRect().left;
    return widest > 0 ? Math.min(want, Math.floor(room / widest * 100) / 100) : want;
  }
  function setTitle(pi, announce) {
    if (pi === shownProject || !titleBox || !projects[pi]) return;
    shownProject = pi;
    var p = projects[pi];
    titleBox.querySelectorAll('.tt-item').forEach(function (old) {
      old.classList.add('is-out'); old.setAttribute('aria-hidden', 'true');
      old.querySelectorAll('a').forEach(function (a) { a.tabIndex = -1; });
      setTimeout(function () { old.remove(); }, 700);
    });
    var it = document.createElement('div'); it.className = 'tt-item is-in';
    it.innerHTML = '<span class="tt-num">' + String(pi + 1).padStart(2, '0') + '</span>' +
      '<a class="tt-name" href="/work/' + esc(p.slug) + '">' + esc(p.title) + '</a>' +
      '<a class="project-link" href="/work/' + esc(p.slug) + '">View project <span aria-hidden="true">&rarr;</span></a>';
    titleBox.appendChild(it);
    if (window.ResizeObserver) new ResizeObserver(function () { if (it.isConnected && !it.classList.contains('is-out')) document.documentElement.style.setProperty('--hd-tt-h', Math.ceil(it.getBoundingClientRect().height) + 'px'); if (window.hdBalance) setTimeout(window.hdBalance, 900); }).observe(it);
    requestAnimationFrame(function () { requestAnimationFrame(function () { it.classList.remove('is-in'); }); });
    if (announce) live.textContent = p.title;
  }

  /* ---------- the ribbon */
  var slides = [];
  var current = 0, target = 0, velocity = 0, moveDir = 1;
  var dragging = false, pointerId = null, lastX = 0, lastMoveTime = 0, downX = 0, moved = 0;
  var lastFrameTime = 0, resumeAt = 0;
  var width = 0, height = 0, cardWidth = 0, cardHeight = 0, spacing = 0, perspective = 0;

  function makeCard(cls) {
    var el = document.createElement('div'); el.className = cls;
    var base = document.createElement('img'); base.className = 'gl-img'; base.alt = ''; base.draggable = false; base.decoding = 'async';
    el.appendChild(base);
    return { el: el, base: base };
  }
  function build() {
    pics.forEach(function (p, index) {
      var c = makeCard('gl-card');
      c.base.onerror = function () { this.onerror = null; this.src = p.full; };
      var light = document.createElement('div'); light.className = 'gl-light'; c.el.appendChild(light);
      track.appendChild(c.el);
      slides.push({ el: c.el, base: c.base, light: light, ch: null, ghosts: [], index: index, src: '', shown: true });
    });
    resize();
    new ResizeObserver(function () { resize(); queueWeb(); if (window.hdBalance) window.hdBalance(); }).observe(stage);
    if (document.fonts) document.fonts.ready.then(function () { resize(); if (window.hdBalance) window.hdBalance(); });   // re-measure the title once the real font is in
    render();
    schedule();
  }
  // the three colour layers, made the first time a card starts to break up
  function channels(s) {
    if (s.ch) return s.ch;
    s.ch = ['r', 'g', 'b'].map(function (c) {
      var im = document.createElement('img'); im.className = 'gl-ch gl-ch-' + c; im.alt = ''; im.draggable = false;
      s.el.insertBefore(im, s.light); return im;
    });
    fillChannels(s);
    return s.ch;
  }
  function fillChannels(s) {
    s.chReady = false;
    var src = s.src;
    makeChannels(src, function (urls) {
      if (s.src !== src || !urls) return;
      s.ch.forEach(function (im, k) { im.src = urls[k]; });
      s.chReady = true;
    });
  }
  // write a style only when it has actually changed (saves the browser re-checking styles every frame)
  function put(el, prop, v) { var k = '_' + prop; if (el[k] !== v) { el[k] = v; el.style[prop] = v; } }
  function ghost(s, k) {
    while (s.ghosts.length <= k) {
      var g = makeCard('gl-card gl-ghost'); g.base.src = s.src;
      track.insertBefore(g.el, s.el); s.ghosts.push(g);
    }
    return s.ghosts[k];
  }

  // the screen's height with Safari's bars showing, so nothing shifts as they come and go on phones
  function screenH() {
    var probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;visibility:hidden;height:100vh;height:100svh'; document.body.appendChild(probe);
    var h = probe.offsetHeight; probe.remove(); return h;
  }
  var offX = 0, offY = 0;

  function resize() {
    var sw = stage.clientWidth;
    K = Object.assign({}, config, sw < 600 ? config.phone : {});
    document.documentElement.style.setProperty('--hd-tt-scale', fitTitleScale(K.titleScale || 1));
    width = sw; height = stage.clientHeight;
    if (!width || !height) return;
    var baseW = K.cardWpx > 0 ? K.cardWpx : Math.min(width * K.cwW, height * K.cwH);
    cardWidth = baseW * K.size;
    cardHeight = (K.cardHpx > 0 ? K.cardHpx : baseW * K.tall) * K.size;
    spacing = cardWidth * K.gap;
    perspective = cardWidth * K.depth;
    viewport.style.perspective = perspective + 'px';
    offX = K.moveX / 100 * window.innerWidth; offY = K.moveY / 100 * screenH();
    viewport.style.transform = offX || offY ? 'translate(' + offX.toFixed(1) + 'px,' + offY.toFixed(1) + 'px)' : '';
    var rad = Math.round(cardWidth * K.radius) + 'px';
    function size(el) { el.style.width = cardWidth + 'px'; el.style.height = cardHeight + 'px'; el.style.borderRadius = rad; }
    slides.forEach(function (s) { size(s.el); s.ghosts.forEach(function (g) { size(g.el); }); });
    document.documentElement.style.setProperty('--tn-h', height + 'px');
    document.documentElement.style.setProperty('--tn-ch', cardHeight + 'px');
  }

  /* laptops: put the word web in the empty triangle above and to the right of the ribbon's diagonal,
     worked out from the ribbon itself so it lands there at every screen size (only just touching the cards) */
  var webQueued = 0;
  function queueWeb() { if (!webQueued) webQueued = requestAnimationFrame(function () { webQueued = 0; placeWeb(); }); }
  function placeWeb() {
    var root = document.documentElement, web = document.getElementById('word-web'), wrap = stage.closest('.tunnel-wrap');
    var logo = document.querySelector('.site-header .brand'), header = document.querySelector('.site-header');
    if (window.innerWidth < 601) {   // phones use the spacing in glass.css: drop anything left over from a wider window
      if (root.style.getPropertyValue('--hd-overlap')) {
        ['--hd-web-w', '--hd-web-left', '--hd-web-h', '--hd-web-drop', '--hd-overlap'].forEach(function (v) { root.style.removeProperty(v); });
        if (window.hdBalance) window.hdBalance();
      }
      return;
    }
    if (!web || !wrap || !logo || !width || !root.classList.contains('mode-home')) return;
    var px = function (v) { return parseFloat(v) || 0; }, cs = getComputedStyle(root), y0 = window.scrollY;
    var wr = web.getBoundingClientRect(), b = stage.getBoundingClientRect();
    var drop = px(cs.getPropertyValue('--hd-web-drop')), naturalTop = wr.top + y0 - drop;
    var boxLeft = wr.left - px(getComputedStyle(web).marginLeft);
    var T = (px(cs.getPropertyValue('--header-h')) || header.offsetHeight) + 12;   // just under the header
    var R = window.innerWidth - logo.getBoundingClientRect().left;                  // the logo's margin, on the right
    var cx = b.left + b.width / 2 + offX, cy = b.top + y0 + b.height / 2 + offY;
    var a = K.pathAngle * Math.PI / 180, tn = Math.tan(a);
    var lift = 0.6 * Math.max(cardWidth, cardHeight) / Math.cos(a);                 // clear of the cards' upper edges
    var xT = cx + (T - cy + lift) / tn, yR = cy + tn * (R - cx) - lift;           // where that edge meets the top and the right
    var Lx = R - xT, Ly = yR - T;
    if (Lx < 220 || Ly < 160) return;
    var w = Math.min(Lx * 0.74, 820), h = Math.min(Ly * 0.56, 520);               // reaching further left (Andy, 21 Dec), its lower-left corner just past the diagonal
    var hNow = web.offsetHeight, ovNow = px(getComputedStyle(wrap).marginTop);
    root.style.setProperty('--hd-web-w', Math.round(w) + 'px');
    root.style.setProperty('--hd-web-left', Math.round(R - w - boxLeft) + 'px');
    root.style.setProperty('--hd-web-h', Math.round(h) + 'px');
    root.style.setProperty('--hd-web-drop', Math.round(T - naturalTop) + 'px');
    root.style.setProperty('--hd-overlap', Math.round(ovNow - (h - hNow)) + 'px');  // the ribbon stays exactly where it was
  }
  window.addEventListener('resize', queueWeb);
  if (document.fonts) document.fonts.ready.then(queueWeb);

  /* where a card sits at distance d (in cards) from the middle: along the slope, coming toward you, turning */
  function place(d) {
    var a = K.pathAngle * Math.PI / 180, ad = Math.abs(d);
    var s = d * spacing;
    var x = s * Math.cos(a), y = s * Math.sin(a) + K.pathCurve * spacing * d * d * 0.15;
    var z = K.grow * cardWidth * d * d;
    return {
      x: x, y: y, z: z,
      rz: K.tilt + K.twist * d,
      ry: -K.tumble * d * ad,
      rx: K.tumbleX * d * ad
    };
  }
  function css(t) {
    return 'translate(-50%, -50%) translate3d(' + t.x.toFixed(2) + 'px,' + t.y.toFixed(2) + 'px,' + t.z.toFixed(2) + 'px) rotateZ(' + t.rz.toFixed(2) + 'deg) rotateY(' + t.ry.toFixed(2) + 'deg) rotateX(' + t.rx.toFixed(2) + 'deg)';
  }
  // fully off the stage, or past the lens?
  // (measured against the whole window, since the ribbon is not cropped to the slider)
  var sr = { cx: 0, cy: 0 };
  function offScreen(t) {
    if (t.z >= perspective * 0.97) return true;
    var k = perspective / (perspective - t.z), r = 0.62 * Math.hypot(cardWidth, cardHeight) * k;
    var px = sr.cx + t.x * k, py = sr.cy + t.y * k, vw = window.innerWidth, vh = window.innerHeight;
    return px + r < 0 || px - r > vw || py + r < -vh * 0.5 || py - r > vh * 1.5;
  }
  function hide(el) { if (el.style.display !== 'none') el.style.display = 'none'; }
  function show(el) { if (el.style.display === 'none') el.style.display = ''; }

  function render() {
    var n = slides.length, centre = null, centreAbs = 1e9;
    var b = stage.getBoundingClientRect(); sr.cx = b.left + b.width / 2 + offX; sr.cy = b.top + b.height / 2 + offY;
    var nGhosts = Math.round(clamp(K.ghosts, 0, 6));
    slides.forEach(function (s) {
      var d = wrapDistance(s.index - current, n), ad = Math.abs(d);
      if (ad < centreAbs) { centreAbs = ad; centre = s; }
      var t = ad <= K.cut ? place(d) : null;
      if (!t || offScreen(t)) {
        hide(s.el); s.ghosts.forEach(function (g) { hide(g.el); });
        return;
      }
      show(s.el);
      if (!s.src) {
        var pic = pics[s.index]; s.src = pic.thumb;
        // a newly uploaded photo has no small ribbon copy yet: fall back to the full photo instead of an empty card
        s.base.onerror = function () {
          if (s.src === pic.full) return;
          s.src = pic.full; s.base.src = pic.full;
          if (s.ch) fillChannels(s);
          s.ghosts.forEach(function (g) { g.base.src = pic.full; });
        };
        s.base.src = s.src;
        makeChannels(s.src, function () {});   // get its glass copies ready while it's on screen (uses the photo already downloaded)
      }
      put(s.el, 'transform', css(t));
      // glass: nothing in the middle, building toward each end
      var g = clamp((ad - K.glassFrom) / Math.max(0.1, K.glassRange), 0, 1);
      g = g * g * (3 - 2 * g);
      var split = K.chroma * g * cardWidth * 0.07;
      var ch = split > 0.4 ? channels(s) : null;
      if (ch && s.chReady) {
        if (!s.splitOn) { s.splitOn = true; s.el.classList.add('is-split'); }
        put(ch[0], 'transform', 'translateX(' + split.toFixed(1) + 'px)');
        put(ch[2], 'transform', 'translateX(' + (-split).toFixed(1) + 'px)');
        put(ch[1], 'transform', 'translateY(' + (split * 0.35).toFixed(1) + 'px)');
      } else if (s.splitOn) { s.splitOn = false; s.el.classList.remove('is-split'); }
      var bl = Math.round(K.blur * g * g * 4) / 4;
      put(s.el, 'filter', bl > 0 ? 'blur(' + bl + 'px)' : '');
      put(s.light, 'opacity', (K.flare * g).toFixed(2));
      // ghost copies trail where the card has just been
      for (var k = 0; k < 6; k++) {
        if (k >= nGhosts || g < 0.02 || K.ghostAlpha <= 0) { if (s.ghosts[k]) hide(s.ghosts[k].el); continue; }
        var gh = ghost(s, k);
        var gt = place(d + (k + 1) * K.ghostStep * moveDir);
        show(gh.el);
        put(gh.el, 'transform', css(gt));
        put(gh.el, 'opacity', (K.ghostAlpha * g * (1 - k / (nGhosts + 1))).toFixed(2));
        put(gh.el, 'filter', bl > 0 ? 'blur(' + Math.round(bl * 1.4 * 4) / 4 + 'px)' : '');
      }
    });
    if (centre) setTitle(pics[centre.index].project, false);
  }

  /* ---------- animation loop */
  var visible = true, raf = 0;
  function animate(time) {
    raf = 0;
    if (!visible || document.hidden) { lastFrameTime = 0; return; }
    var dt = lastFrameTime ? Math.min((time - lastFrameTime) / 1000, 0.05) : 1 / 60;
    lastFrameTime = time;
    var frames = dt * 60;
    if (!dragging) {
      target += velocity * frames;
      velocity *= Math.pow(K.friction, frames);
      if (Math.abs(velocity) < 0.00001) velocity = 0;
      if (playing && time > resumeAt) target += K.autoplaySpeed * K.speed * dt;
    }
    var before = current;
    current = lerp(current, target, 1 - Math.pow(1 - (dragging ? 0.32 : K.smoothing), frames));
    if (Math.abs(current - before) > 1e-5) moveDir = current > before ? 1 : -1;
    if (Math.abs(current) > 10000) { var off = Math.trunc(current / slides.length) * slides.length; current -= off; target -= off; }
    render();
    if (playing || dragging || Math.abs(target - current) > 0.0005 || velocity) schedule();
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(animate); }
  new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) schedule(); }, { rootMargin: '80px' }).observe(stage);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) schedule(); });

  /* ---------- drag, wheel, keys, tap */
  stage.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    dragging = true; pointerId = e.pointerId; velocity = 0;
    lastX = downX = e.clientX; lastMoveTime = performance.now(); moved = 0;
    stage.classList.add('is-drag');
    stage.setPointerCapture(e.pointerId);
    schedule();
  });
  stage.addEventListener('pointermove', function (e) {
    if (!dragging || e.pointerId !== pointerId) return;
    var now = performance.now(), dx = e.clientX - lastX, dt = Math.max(now - lastMoveTime, 8);
    var movement = -dx / spacing * K.dragSensitivity;
    target += movement;
    velocity = clamp(movement * (16.67 / dt), -0.18, 0.18);
    lastX = e.clientX; lastMoveTime = now; moved = Math.max(moved, Math.abs(e.clientX - downX));
  });
  function endDrag(e) {
    if (!dragging || e.pointerId !== pointerId) return;
    dragging = false;
    if (performance.now() - lastMoveTime > 80) velocity = 0;
    if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
    pointerId = null;
    stage.classList.remove('is-drag');
    resumeAt = performance.now() + 1200;
    if (moved < 6 && e.type === 'pointerup') openAt(e.clientX, e.clientY);
    else setTimeout(function () { if (projects[shownProject]) live.textContent = projects[shownProject].title; }, 700);
    schedule();
  }
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('wheel', function (e) {
    var delta = e.deltaX;
    if (e.shiftKey && !delta) delta = e.deltaY;
    if (Math.abs(delta) < 0.1 || Math.abs(e.deltaX) < Math.abs(e.deltaY) && !e.shiftKey) return;
    e.preventDefault();
    if (e.deltaMode === 1) delta *= 16;
    if (e.deltaMode === 2) delta *= width;
    target += delta / spacing * K.wheelSensitivity;
    velocity = 0;
    resumeAt = performance.now() + 1000;
    schedule();
  }, { passive: false });
  stage.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    target = Math.round(target) + (e.key === 'ArrowRight' ? 1 : -1);
    velocity = 0;
    resumeAt = performance.now() + 1200;
    schedule();
    setTimeout(function () { if (projects[shownProject]) live.textContent = projects[shownProject].title; }, reduce ? 0 : 700);
  });
  playBtn.addEventListener('click', function () {
    playing = !playing; playBtn.textContent = playing ? 'Pause' : 'Play';
    playBtn.setAttribute('aria-pressed', String(!playing)); schedule();
  });
  if (reduce) { playBtn.textContent = 'Play'; playBtn.setAttribute('aria-pressed', 'true'); }
  function openAt(x, y) {
    var hit = null, best = 1e9, n = slides.length;
    slides.forEach(function (s) {
      if (s.el.style.display === 'none') return;
      var r = s.el.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) return;
      var d = Math.abs(wrapDistance(s.index - current, n));
      if (d < best) { best = d; hit = s; }
    });
    if (!hit) return;
    var p = projects[pics[hit.index].project];
    if (!p) return;
    var a = document.createElement('a'); a.href = '/work/' + p.slug; a.hidden = true;
    document.body.appendChild(a); a.click(); a.remove();
  }

  // for the tuning page (same hooks as the tunnel slider)
  window.tunnelSlider = {
    config: config,
    refresh: function () { resize(); render(); schedule(); queueWeb(); if (window.hdBalance) window.hdBalance(); },
    middle: function () { return { x: sr.cx, y: sr.cy, w: cardWidth, h: cardHeight }; },
    play: function () { playing = true; playBtn.textContent = 'Pause'; schedule(); },
    pause: function () { playing = false; playBtn.textContent = 'Play'; },
    isPlaying: function () { return playing; },
    autoCardHeight: function () { return cardWidth / K.size * K.tall; },
    autoCardWidth: function () { return Math.min(width * K.cwW, height * K.cwH); }
  };

  function start() {
    projects = window.PROJECTS || [];
    projects.forEach(function (p, pi) {
      var imgs = (p.images && p.images.length ? p.images : [p.hero]).filter(Boolean);
      imgs.forEach(function (src, n) { pics.push({ project: pi, full: src, thumb: thumb(src), n: n + 1, of: imgs.length }); });
    });
    list.innerHTML = pics.map(function (q) { return '<li>' + esc(projects[q.project].title) + ', picture ' + q.n + ' of ' + q.of + '</li>'; }).join('');
    list.setAttribute('aria-label', 'Portfolio pictures');
    if (!pics.length) return;
    build();
    if (shownProject < 0) setTitle(0);
    placeTitle(); placeSection();
  }
  if (window.whenContent) window.whenContent(start); else start();

  /* ---------- homepage sections: About, Kind words and Contact open one at a time, in the same spot under the pills */
  var SECS = ['about', 'kind-words', 'contact'], quiet = false;
  var isHome = function () { return document.documentElement.classList.contains('mode-home'); };
  var secEl = function (id) { return document.getElementById(id); };
  var isOpen = function (id) { var s = secEl(id); return !!s && s.classList.contains('is-open'); };
  var toggle = function (id) { var b = secEl(id) && secEl(id).querySelector('.sh'); if (b) { quiet = true; b.click(); quiet = false; } };
  // the section being swapped out closes instantly, so the new one opens in place without the page jumping
  var closeNow = function (id) {
    var b = secEl(id) && secEl(id).querySelector('.sec-body'); if (b) b.style.transition = 'none';
    toggle(id);
    if (b) { void b.offsetHeight; b.style.transition = ''; }
  };
  function showOnly(id) { SECS.forEach(function (o) { if (o !== id && isOpen(o)) closeNow(o); }); if (!isOpen(id)) toggle(id); }
  // a pill that opens its section closes the other two
  document.addEventListener('click', function (e) {
    if (quiet || !isHome()) return;
    var b = e.target.closest('.home-secs section .sh'), s = b && b.closest('section');
    if (!s || SECS.indexOf(s.id) < 0 || !s.classList.contains('is-open')) return;
    SECS.forEach(function (o) { if (o !== s.id && isOpen(o)) closeNow(o); });
    placeSection();
  });
  // the open section starts just past the bottom of the first screen, so the homepage opens on the ribbon and project title alone.
  // 100lvh is the tallest the screen gets on a phone (Safari's bars tucked away), so nothing peeks in there either
  function pushBelowFold(headsBottom) {   // headsBottom is measured from the top of the page, so it holds even if the page shortens and the scroll shifts
    var root = document.documentElement, probe = document.createElement('div');
    root.style.removeProperty('--hd-kw-gap');
    var base = parseFloat(getComputedStyle(root).getPropertyValue('--hd-kw-gap')) || 0;
    probe.style.cssText = 'position:absolute;visibility:hidden;height:100vh;height:100lvh'; document.body.appendChild(probe);
    var screen = Math.max(probe.offsetHeight, innerHeight); probe.remove();
    // and far enough under the project title that the title has left the screen once the section is up under the header
    var hdr = parseFloat(getComputedStyle(root).getPropertyValue('--header-h')) || 100;
    var need = Math.max(screen + 48 - headsBottom, hdr + 48);
    if (need > base) root.style.setProperty('--hd-kw-gap', need.toFixed(1) + 'px');
  }
  // About and Contact start exactly as far under the pills as Kind words does
  function placeSection() {
    if (!isHome()) return;
    var heads = [].slice.call(document.querySelectorAll('.home-secs .section-head')).map(function (h) { return h.getBoundingClientRect(); }).filter(function (r) { return r.width; });
    if (!heads.length) return;
    var pb = Math.max.apply(null, heads.map(function (r) { return r.bottom; })) + window.scrollY;
    pushBelowFold(pb);
    var gap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hd-kw-gap')) || 0;
    ['about', 'contact'].forEach(function (id) {
      var body = document.getElementById(id + '-body'); if (!body) return;
      body.style.setProperty('--hd-sec-fix', '0px');
      if (!isOpen(id)) return;
      var top = body.getBoundingClientRect().top, fix = pb + gap - (top + window.scrollY);
      body.style.setProperty('--hd-sec-fix', fix.toFixed(1) + 'px');
    });
  }
  window.addEventListener('resize', placeSection);
  // phones: size the four pills so the row spans from the logo's left edge to the same margin on the right
  function fitPills() {
    var root = document.documentElement, logo = document.querySelector('.site-header .brand');
    root.style.removeProperty('--hd-pill-fit');
    if (!isHome() || innerWidth > 600 || !logo) return;
    for (var i = 0; i < 3; i++) {
      var rs = [].slice.call(document.querySelectorAll('.home-secs .sh')).map(function (e) { return e.getBoundingClientRect(); }).filter(function (r) { return r.width; });
      if (!rs.length) return;
      var w = Math.max.apply(null, rs.map(function (r) { return r.right; })) - Math.min.apply(null, rs.map(function (r) { return r.left; }));
      var fs = parseFloat(getComputedStyle(document.querySelector('.home-secs .sh')).fontSize);
      var want = innerWidth - 2 * logo.getBoundingClientRect().left;
      if (Math.abs(w - want) < .5) break;
      root.style.setProperty('--hd-pill-fit', (fs * want / w).toFixed(3) + 'px');
    }
    placeSection();
  }
  window.addEventListener('resize', fitPills);
  // the bottom of the title block at rest (it slides in and out, so its own movement is left out):
  // the "View project" underline, which hangs just under the link's box
  function titleBottom(it) {
    var link = it.querySelector('.project-link') || it, cs = getComputedStyle(link);
    return titleBox.getBoundingClientRect().top + link.getBoundingClientRect().bottom - it.getBoundingClientRect().top
      + (parseFloat(cs.textUnderlineOffset) || 0) + (parseFloat(cs.textDecorationThickness) || 0) * (parseFloat(getComputedStyle(it).zoom) || 1);
  }
  // the project title sits in the bottom left corner of the first screen, as far from the bottom as it is from the left.
  // 100svh is the screen with Safari's bars showing, so on phones it's never hidden behind them
  function placeTitle() {
    var it = isHome() && titleBox && titleBox.querySelector('.tt-item:not(.is-out)');
    if (!it) return;
    var root = document.documentElement;
    var off = screenH() - titleBox.getBoundingClientRect().left - (titleBottom(it) + window.scrollY);
    if (Math.abs(off) < .5) return;
    root.style.setProperty('--hd-title-gap', ((parseFloat(getComputedStyle(root).getPropertyValue('--hd-title-gap')) || 0) + off).toFixed(1) + 'px');
  }
  // the pills always sit exactly half way between the project title block and the open section's content:
  // the two gaps are evened out (their total stays the same, so the content below doesn't move)
  function balancePills() {
    if (!isHome()) return;
    var root = document.documentElement, cs = getComputedStyle(root), px = function (v) { return parseFloat(v) || 0; };
    var it = document.querySelector('.tunnel-title .tt-item:not(.is-out)');
    var rs = [].slice.call(document.querySelectorAll('.home-secs .sh')).map(function (e) { return e.getBoundingClientRect(); }).filter(function (r) { return r.width; });
    if (!it || !rs.length) return;
    placeTitle();
    var tb = titleBottom(it);
    var above = Math.min.apply(null, rs.map(function (r) { return r.top; })) - tb;
    if (rs.every(function (r) { return r.height < 1; })) {   // pills hidden (top menu does the job): the open section sits one gap under the title
      if (Math.abs(above) >= .5) { root.style.setProperty('--hd-pill-gap', (px(cs.getPropertyValue('--hd-pill-gap')) - above).toFixed(1) + 'px'); placeSection(); }
      return;
    }
    var below = px(cs.getPropertyValue('--hd-kw-gap'));      // pills to the first line of the open section
    var even = (above + below) / 2;
    if (Math.abs(above - even) < .5) return;
    root.style.setProperty('--hd-pill-gap', (px(cs.getPropertyValue('--hd-pill-gap')) + even - above).toFixed(1) + 'px');
    root.style.setProperty('--hd-kw-gap', even.toFixed(1) + 'px');
    placeSection();
  }
  var balQ = 0;
  function queueBalance() { if (!balQ) balQ = requestAnimationFrame(function () { balQ = 0; fitPills(); balancePills(); }); }
  window.hdBalance = queueBalance;
  window.addEventListener('resize', queueBalance);
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { setTimeout(queueBalance, 200); setTimeout(queueBalance, 1600); });   // again once the title has finished sliding in
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(fitPills);
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(placeSection);
  // tall screens (upright tablets, very large monitors): the page can end before the section gets up under the header,
  // which leaves the project title showing above it. Add just enough space under the section for it to get there
  function roomBelow(y) {
    var root = document.documentElement, it = titleBox && titleBox.querySelector('.tt-item:not(.is-out)');
    var sec = SECS.filter(isOpen).map(secEl)[0], body = sec && sec.querySelector('.sec-body');
    if (!it || !body) return;
    var end = root.scrollHeight - innerHeight;
    if (y <= end || titleBottom(it) + window.scrollY <= end) return;
    body.style.setProperty('--hd-kw-after', Math.ceil((parseFloat(getComputedStyle(body).paddingBottom) || 0) + y - end) + 'px');
  }
  function clearRoom() { SECS.forEach(function (id) { var b = secEl(id) && secEl(id).querySelector('.sec-body'); if (b) b.style.removeProperty('--hd-kw-after'); }); }
  var roomW = innerWidth;
  window.addEventListener('resize', function () {   // worked out for one screen width: start again if that changes (a tablet turned on its side)
    if (innerWidth === roomW) return;
    roomW = innerWidth; clearRoom();
  });
  // the top menu, phone menu and footer links: open that section and bring it into view, as on the live site
  function goTo(id, smooth) {
    clearRoom();
    // open it to full height at once (its content still fades in): while it unfolds the page is too short on tall
    // screens to scroll all the way to it, and the project title would be left showing above
    var fold = secEl(id) && secEl(id).querySelector('.sec-body');
    if (fold) fold.style.transition = 'none';
    showOnly(id); placeSection();
    if (fold) { void fold.offsetHeight; fold.style.transition = ''; }
    var pills = document.querySelector('.home-secs .section-head');
    if (!pills) return;
    var hdr = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 100;
    var y = pills.getBoundingClientRect().top + window.scrollY - hdr - 16;
    if (pills.getBoundingClientRect().height < 1) {   // no pill row: the section itself sits just under the header
      y = pills.getBoundingClientRect().bottom + window.scrollY + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hd-kw-gap')) || 0) - hdr - 32;
      if (id === 'about') {   // About has its own space above: go to whichever comes first, its title or the photo
        var ab = [].slice.call(document.querySelectorAll('#about-body .about-title, #about-body .about-photo')).map(function (e) { return e.getBoundingClientRect().top; });
        if (ab.length) y = Math.min.apply(null, ab) + window.scrollY - hdr - 32;
      }
      roomBelow(y);
    }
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
