/* Tunnel fold slider, built from the code Andy supplied (Dec 2026): every portfolio picture as a card on a
   curved track. The middle card stays flat; cards further out bend toward the lens, so the stage reads as the
   inside of a tunnel. Cards get a soft haze, a light flare and a thin chromatic fringe with distance.
   Drag, a sideways wheel/trackpad swipe or the arrow keys move it, with inertia, then it cruises again.
   The project of the picture in the middle is named underneath, with View project.
   Accessibility: a list of the pictures for screen readers, a live region when you move it, a play/pause
   button that appears on keyboard focus, reduced motion holds the track still, and animation pauses off
   screen and in hidden tabs. */
(function () {
  'use strict';
  var root = document.getElementById('tunnel');
  if (!root) return;

  /* ---------- settings: as supplied */
  var config = {
    gap: 1.06,
    speed: 1,
    fold: 1,
    // tuned to Andy's mockup (Dec 2026): many small, tall cards in the middle that sweep out to huge cards at the edges
    maxAngle: 85,       // how far the outer cards turn toward the lens (degrees)
    bend: 0.8,          // how quickly the track bends from flat to side-on
    depth: 8,           // perspective, in card widths
    tall: 1.85,         // card height for its width
    cardHpx: 0,         // card height in px instead (0 = width × tall); the width stays the same
    cardWpx: 0,         // card width in px instead (0 = from the stage size)
    size: 1,            // scales the cards, width and height together
    cut: 14,            // safety limit: cards each side ever drawn (they hide once off screen)
    cwW: 0.06,          // card width as a share of the stage width...
    cwH: 0.126,         // ...or of its height, whichever is smaller
    radius: 0.06,       // corner rounding, as a share of the card width
    // phones: any setting here replaces the one above when the stage is under 600px wide
    phone: { cwW: 0.12, cwH: 0.19 },
    flare: 0.5,
    fringe: 1,
    blur: 6,            // added: blur on the outer cards (px at the very edge), like the reference
    slit: 0.04,         // the slits: how far in from each side of the stage (share of its width)
    slitShadow: 0.12,   // darkness of the soft shadow at each slit
    slitSoft: 60,       // how far the shadow reaches in from the slit, px
    titleScale: 1,      // size of the title block (number, name and View project together)
    slitFade: 0.18,     // how much of the top and bottom the shadow fades out over (share of the slider height)
    blurFrom: 4,        // how many cards out from the middle the blur starts
    haze: 0.3,          // supplied at 1; lowered so the outer cards stay full colour like the mockup
    autoplaySpeed: 0.23,
    smoothing: 0.085,
    friction: 0.94,
    dragSensitivity: 1,
    wheelSensitivity: 0.85
  };
  var K = config;   // the settings in use: config, with the phone ones on top on small screens
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var playing = !reduce;

  var clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  function modulo(v, n) { return ((v % n) + n) % n; }
  function wrapDistance(v, n) { return modulo(v + n / 2, n) - n / 2; }

  /* ---------- pictures, in project order */
  var pics = [], projects = [];
  function thumb(src) { return src.replace(/(^|\/)assets\/(work|uploads)\//, function (m, a, b) { return a + 'assets/tunnel/' + (b === 'uploads' ? 'uploads/' : ''); }); }

  /* ---------- page parts: stage, accessible list, live region, play/pause, title */
  var stage = document.createElement('div'); stage.className = 'tn-stage';
  stage.tabIndex = 0;
  stage.setAttribute('role', 'region');
  stage.setAttribute('aria-roledescription', 'carousel');
  stage.setAttribute('aria-label', 'Portfolio pictures. Use the left and right arrow keys to move.');
  var viewport = document.createElement('div'); viewport.className = 'tn-viewport'; viewport.setAttribute('aria-hidden', 'true');
  var track = document.createElement('div'); track.className = 'tn-track';
  var slitL = document.createElement('div'); slitL.className = 'tn-slit is-l'; slitL.setAttribute('aria-hidden', 'true');
  var slitR = document.createElement('div'); slitR.className = 'tn-slit is-r'; slitR.setAttribute('aria-hidden', 'true');
  viewport.appendChild(track); stage.append(viewport, slitL, slitR);
  var list = document.createElement('ul'); list.className = 'tn-sr';
  var live = document.createElement('p'); live.className = 'tn-sr'; live.setAttribute('aria-live', 'polite');
  var playBtn = document.createElement('button'); playBtn.type = 'button'; playBtn.className = 'tn-play'; playBtn.textContent = 'Pause';
  root.append(stage, list, live, playBtn);
  var titleBox = document.getElementById('tunnel-title');

  /* ---------- the title under the middle card: the old name fades down, the next fades in moving down */
  var shownProject = -1;
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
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
    if (window.ResizeObserver) new ResizeObserver(function () { if (it.isConnected && !it.classList.contains('is-out')) document.documentElement.style.setProperty('--hd-tt-h', Math.ceil(it.getBoundingClientRect().height) + 'px'); }).observe(it);
    requestAnimationFrame(function () { requestAnimationFrame(function () { it.classList.remove('is-in'); }); });
    if (announce) live.textContent = p.title;
  }

  /* ---------- the slider */
  var slides = [];
  var current = 0, target = 0, velocity = 0;
  var dragging = false, pointerId = null, lastX = 0, lastMoveTime = 0, downX = 0, moved = 0;
  var lastFrameTime = 0, resumeAt = 0;
  var width = 0, height = 0, cardWidth = 0, cardHeight = 0, spacing = 0, perspective = 0;

  function build() {
    pics.forEach(function (p, index) {
      var el = document.createElement('div'); el.className = 'tn-slide';
      var img = document.createElement('img'); img.alt = ''; img.draggable = false; img.decoding = 'async';
      img.onerror = function () { this.onerror = null; this.src = p.full; };   // no small copy yet: use the full picture
      var light = document.createElement('div'); light.className = 'tn-light';
      var haze = document.createElement('div'); haze.className = 'tn-haze';
      var fringe = document.createElement('div'); fringe.className = 'tn-fringe';
      el.append(img, light, haze, fringe);
      track.appendChild(el);
      slides.push({ element: el, image: img, light: light, haze: haze, fringe: fringe, index: index, loaded: false, shown: true });
    });
    resize();
    new ResizeObserver(resize).observe(stage);
    render();
    schedule();
  }

  /* ---------- sizing */
  function resize() {
    var sw = stage.clientWidth;
    K = Object.assign({}, config, sw < 600 ? config.phone : {});
    var inset = Math.round(sw * (K.slit || 0));
    viewport.style.left = viewport.style.right = inset + 'px';
    slitL.style.left = slitR.style.right = inset + 'px';
    slitL.style.width = slitR.style.width = (K.slitSoft || 0) + 'px';
    document.documentElement.style.setProperty('--hd-tt-scale', K.titleScale || 1);
    stage.style.setProperty('--tn-slit-a', K.slitShadow || 0);
    stage.style.setProperty('--tn-slit-fade', ((K.slitFade || 0) * 100) + '%');
    slitL.hidden = slitR.hidden = !(K.slitShadow > 0 && K.slitSoft > 0);
    width = sw - 2 * inset; height = stage.clientHeight;
    if (!width || !height) return;
    var mobile = sw < 600;
    var baseW = K.cardWpx > 0 ? K.cardWpx : Math.min(width * K.cwW, height * K.cwH);
    cardWidth = baseW * K.size;
    cardHeight = (K.cardHpx > 0 ? K.cardHpx : baseW * K.tall) * K.size;
    spacing = cardWidth * K.gap;
    perspective = cardWidth * K.depth;
    viewport.style.perspective = perspective + 'px';
    var rad = Math.round(cardWidth * K.radius) + 'px';
    slides.forEach(function (s) { s.element.style.width = cardWidth + 'px'; s.element.style.height = cardHeight + 'px'; s.element.style.borderRadius = rad; });
    // the title and section pills sit just under the middle cards
    document.documentElement.style.setProperty('--tn-h', height + 'px');
    document.documentElement.style.setProperty('--tn-ch', cardHeight + 'px');
  }

  /* ---------- 3D tunnel geometry */
  function getTunnelTransform(distance) {
    var sign = Math.sign(distance), abs = Math.abs(distance);
    // the middle card stays mostly flat; outer cards bend toward the camera
    var maxAngle = clamp(K.maxAngle * K.fold, 0, 88);
    var angle = maxAngle * Math.tanh(abs * K.bend);
    var rotationY = -sign * angle;
    // integrate the curved path, so the panels all move along the same tunnel surface
    var steps = 24, x = 0, z = 0, step = abs / steps;
    for (var i = 0; i < steps; i++) {
      var position = (i + 0.5) * step;
      var localAngle = maxAngle * Math.tanh(position * K.bend) * Math.PI / 180;
      x += Math.cos(localAngle) * step * spacing;
      z += Math.sin(localAngle) * step * spacing;
    }
    x *= sign;
    return { x: x, z: z, rotationY: rotationY };
  }

  /* is every part of the card outside the screen (or behind the camera)? */
  function offScreen(t) {
    var phi = t.rotationY * Math.PI / 180, half = cardWidth / 2, lim = width / 2 + 2, near = 1e9;
    for (var u = -half; u <= half + 0.01; u += half / 4) {
      var px = t.x + u * Math.cos(phi), pz = t.z - u * Math.sin(phi);
      if (pz >= perspective - 1) continue;          // this part has passed the lens
      near = Math.min(near, Math.abs(px * perspective / (perspective - pz)));
    }
    return near > lim;
  }

  /* ---------- render */
  function render() {
    var n = slides.length, centre = null, centreAbs = 1e9;
    slides.forEach(function (s) {
      var distance = wrapDistance(s.index - current, n);
      var abs = Math.abs(distance);
      if (abs < centreAbs) { centreAbs = abs; centre = s; }
      // cards keep travelling along the curve; a card is hidden only once it has fully left the screen
      var t = abs <= K.cut ? getTunnelTransform(distance) : null;
      if (!t || offScreen(t)) {
        if (s.shown) { s.element.style.display = 'none'; s.shown = false; }
        return;
      }
      if (!s.shown) { s.element.style.display = 'block'; s.shown = true; }
      if (!s.loaded) { s.loaded = true; s.image.src = pics[s.index].thumb; }   // load each picture when it first comes into view
      var depth = clamp(abs / 3, 0, 1);
      s.element.style.transform = 'translate(-50%, -50%) translate3d(' + t.x + 'px, 0px, ' + t.z + 'px) rotateY(' + t.rotationY + 'deg)';
      // blur: none in the middle, building up toward the outer edges
      var bf = K.blur > 0 ? clamp((abs - K.blurFrom) / 3, 0, 1) : 0;
      s.element.style.filter = bf > 0.01 ? 'blur(' + (K.blur * bf * bf).toFixed(2) + 'px)' : 'none';
      // haze
      s.haze.style.opacity = clamp(Math.pow(depth, 1.7) * 0.34 * K.haze, 0, 1);
      // flare
      var flareAmount = depth * 0.28 * K.flare;
      s.light.style.background = 'linear-gradient(' + (distance < 0 ? 'to left' : 'to right') + ', rgba(255,255,255,0), rgba(255,255,255,' + flareAmount + '))';
      // chromatic fringe
      var fa = depth * 2.5 * K.fringe, fo = depth * 0.2;
      s.fringe.style.boxShadow = 'inset ' + fa + 'px 0 rgba(255,60,60,' + fo + '), inset ' + (-fa) + 'px 0 rgba(50,120,255,' + fo + ')';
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
      target += velocity * frames;   // inertia
      velocity *= Math.pow(K.friction, frames);
      if (Math.abs(velocity) < 0.00001) velocity = 0;
      if (playing && time > resumeAt) target += K.autoplaySpeed * K.speed * dt;   // cruise
    }
    var smoothing = dragging ? 0.32 : K.smoothing;
    current = lerp(current, target, 1 - Math.pow(1 - smoothing, frames));
    if (Math.abs(current) > 10000) { var off = Math.trunc(current / slides.length) * slides.length; current -= off; target -= off; }
    render();
    // keep going while it moves; rest when it has settled and is paused
    if (playing || dragging || Math.abs(target - current) > 0.0005 || velocity) schedule();
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(animate); }
  // animation pauses off screen and in hidden tabs
  new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) schedule(); }, { rootMargin: '80px' }).observe(stage);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) schedule(); });

  /* ---------- pointer dragging */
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

  /* ---------- sideways wheel / trackpad (up and down still scroll the page) */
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

  /* ---------- arrow keys, while the slider has focus */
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

  /* ---------- a tap on a card opens its project (the nearest-to-middle card under the finger) */
  function openAt(x, y) {
    var hit = null, best = 1e9, n = slides.length;
    slides.forEach(function (s) {
      if (!s.shown) return;
      var r = s.element.getBoundingClientRect();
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

  // for the tuning page: change any setting live
  window.tunnelSlider = {
    config: config,
    refresh: function () { resize(); render(); schedule(); },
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
  }
  if (window.whenContent) window.whenContent(start); else start();
})();
