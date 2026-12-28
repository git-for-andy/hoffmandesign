/* The site's main script: the Work page grid, projects opened over the page, sections that open and close,
   the purple cursor, the header and the phone menu. The homepage's wheel and photos are in reel-home.js. */
window.whenContent(function () {
  'use strict';

  var projects = window.PROJECTS || [];   // order and content come from content/projects.json (edit them at /admin)
  var BASE_TITLE = document.title;
  var home = document.getElementById('home');
  var view = document.getElementById('project-view');
  var list = document.getElementById('work-list');
  var count = document.getElementById('work-count');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* ---------- Work page: columns of tall photos, each with its project's name above it ---------- */
  // a photo at the width it's shown, from Netlify's image service (webp/avif where the browser takes it)
  function sized(src, w) { var path = src.charAt(0) === '/' ? src : '/' + src; return '/.netlify/images?url=' + encodeURIComponent(path) + '&w=' + w; }
  function isClip(src) { return /\.mp4$/i.test(src || ''); }   // a short video rather than a photo
  function sizedSet(src) { return [400, 800, 1200, 1600, 2200].map(function (w) { return sized(src, w) + ' ' + w + 'w'; }).join(', '); }
  // the rest of an <img>: the sizes to choose from, and the original photo if the image service can't be reached
  function photoAttrs(src, sizes) { return 'src="' + esc(sized(src, 800)) + '" srcset="' + esc(sizedSet(src)) + '" sizes="' + sizes + '" data-full="' + esc(src) + '" decoding="async" onerror="if(this.dataset.full){this.removeAttribute(\'srcset\');this.src=this.dataset.full;this.removeAttribute(\'data-full\')}"'; }
  // a project with a hover clip plays it over its photo while the mouse is there (or the link has keyboard focus)
  function hoverClip(photo) {
    var a = photo.parentNode, v = null;
    function start() {
      if (!v) {
        v = document.createElement('video');
        v.muted = v.loop = v.playsInline = true; v.setAttribute('aria-hidden', 'true'); v.src = photo.getAttribute('data-clip');
        v.addEventListener('playing', function () { if (v._on) photo.classList.add('is-playing'); });
        photo.appendChild(v);
      }
      v._on = true; v.currentTime = 0;
      var p = v.play(); if (p) p.catch(function () {});   // the photo simply stays
    }
    function stop() {
      if (!v || a.matches(':hover')) return;
      v._on = false; photo.classList.remove('is-playing');
      setTimeout(function () { if (!v._on) v.pause(); }, 300);   // once it has faded out
    }
    a.addEventListener('mouseenter', start);
    a.addEventListener('mouseleave', stop);
    a.addEventListener('focus', function () { if (a.matches(':focus-visible')) start(); });
    a.addEventListener('blur', stop);
  }

  function renderWork() {
    list.innerHTML = projects.map(function (p, i) {
      return '<article class="wk-item"><a href="/work/' + esc(p.slug) + '">' +
        '<h3 class="wk-name">' + esc(p.title) + '</h3><p class="wk-caption">' + esc(p.caption || '') + '</p>' +
        '<span class="wk-photo"' + (isClip(p.clip) ? ' data-clip="' + esc(p.clip) + '"' : '') + '><img ' + photoAttrs(p.hero || (p.images && p.images[0]) || '', '(min-width: 900px) 32vw, (min-width: 601px) 48vw, 94vw') + ' alt="' + esc(p.title) + ' branding by Hoffman Design" loading="' + (i < 3 ? 'eager' : 'lazy') + '"></span></a></article>';
    }).join('');
    count.textContent = '(' + projects.length + ' projects)';
    if (!reduce && window.matchMedia('(hover: hover)').matches) [].forEach.call(list.querySelectorAll('[data-clip]'), hoverClip);
    // each project fades in as it comes onto the screen
    if (reduce || !window.IntersectionObserver) return;
    var io = new IntersectionObserver(function (seen) {
      seen.forEach(function (e) { if (e.isIntersecting) { e.target.classList.remove('is-out'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    [].forEach.call(list.children, function (el) { el.classList.add('is-out'); io.observe(el); });
  }

  /* ---------- project page ---------- */
  function renderProject(p, index) {
    var prev = projects[index - 1], next = projects[index + 1];
    var copy = p.paragraphs.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('');
    var meta = p.deliverables.length
      ? '<div class="project-meta"><h3 class="label">What we created</h3><ul class="deliverables">' +
        p.deliverables.map(function (d) { return '<li><span class="pt">' + esc(d) + '</span></li>'; }).join('') + '</ul></div>'
      : '';
    var gallery = p.images.filter(function (s) { return s && s !== p.hero; }).map(function (src, i) {   // the main image is already at the top
      if (isClip(src)) return '<figure><video class="clip" src="' + esc(src) + '" muted loop playsinline preload="none" aria-label="' + esc(p.title) + ' branding by Hoffman Design, video"></video></figure>';
      return '<figure><img ' + photoAttrs(src, '(min-width: 861px) 55vw, 100vw') + ' alt="' + esc(p.title) + ' branding by Hoffman Design, image ' + (i + 1) + '" loading="lazy"></figure>';
    }).join('');
    view.innerHTML =
      '<div class="project-back"><a class="back-link" href="' + (document.documentElement.classList.contains('mode-home') ? '/work' : '#work') + '">&larr; All work</a></div>' +
      '<div class="project-head"><span class="project-index">' + pad(index + 1) + ' / ' + pad(projects.length) + '</span>' +
      '<h2 class="project-title">' + esc(p.title) + '</h2></div>' +
      '<figure class="project-hero"><img ' + photoAttrs(p.hero, '100vw') + ' alt="' + esc(p.title) + ' branding by Hoffman Design"></figure>' +
      '<div class="project-body"><div class="project-copy">' + copy + '</div>' + meta + '</div>' +
      (gallery ? '<div class="project-gallery">' + gallery + '</div>' : '') +
      '<nav class="project-pager" aria-label="Project navigation">' +
      (prev ? '<a href="#' + esc(prev.slug) + '"><span class="dir">&larr; Previous</span><span class="name">' + esc(prev.title) + '</span></a>' : '<span></span>') +
      (next ? '<a class="next" href="#' + esc(next.slug) + '"><span class="dir">Next &rarr;</span><span class="name">' + esc(next.title) + '</span></a>' : '<span></span>') +
      '</nav>';
    if (window.hdClips) window.hdClips(view);
  }

  var returnY = null, returnHash = null, restoreNext = false, cameFromHome = false;
  var lastHash = (window.location.hash || '').slice(1);
  /* ---------- collapsible sections: the title pill opens and closes its section ---------- */
  function setSection(sec, open) {
    var btn = sec.querySelector('.sh'), body = sec.querySelector('.sec-body');
    if (!btn || !body) return;
    btn.setAttribute('aria-expanded', String(open));
    sec.classList.toggle('is-open', open);
    body.inert = !open;
    clearTimeout(body._t);
    body.classList.remove('is-settled');
    if (open) body._t = setTimeout(function () { body.classList.add('is-settled'); }, 650);   // let lifted cards overflow once open
  }
  window.openSection = function (id) {
    var sec = document.getElementById(id);
    if (sec && sec.querySelector('.sec-body') && !sec.classList.contains('is-open')) setSection(sec, true);
  };
  Array.prototype.forEach.call(document.querySelectorAll('section'), function (sec) {
    if (!sec.querySelector('.sec-body')) return;
    setSection(sec, sec.hasAttribute('data-open'));   // closed to start, unless the section is marked data-open (Kind words)
    sec.querySelector('.sh').addEventListener('click', function () { setSection(sec, !sec.classList.contains('is-open')); }); open
  });

  // project links point at the real project pages (/work/<slug>) for Google and for sharing,
  // but on the home page a normal click opens the project here instead, as before
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest('a[href^="/work/"]');
    if (!a) return;
    var slug = a.getAttribute('href').slice(6);
    for (var i = 0; i < projects.length; i++) if (projects[i].slug === slug) {
      e.preventDefault();
      window.location.hash = slug;
      return;
    }
  });

  // any link to a section (nav, menu, footer) opens it, even if the address already points there
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute('href').slice(1);
    if (!id || !document.getElementById(id) || view.hidden === false) return;
    window.openSection(id);
    if (window.location.hash === '#' + id) { e.preventDefault(); document.getElementById(id).scrollIntoView({ behavior: 'smooth' }); }
  });

  function route() {
    var name = (window.location.hash || '').slice(1), index = -1;
    var prevHash = lastHash; lastHash = name;
    for (var i = 0; i < projects.length; i++) if (projects[i].slug === name) { index = i; break; }
    if (index > -1) {
      if (!home.hidden) { returnY = window.scrollY; returnHash = prevHash; cameFromHome = true; }   // remember where they were on the home page
      view.style.transform = ''; view.style.transition = '';
      home.hidden = true; view.hidden = false;
      renderProject(projects[index], index);
      document.title = projects[index].title + ' · ' + BASE_TITLE;
      // Analytics: count a project opened on the home page as a visit to its own page
      try { if (typeof window.gtag === 'function') window.gtag('event', 'page_view', { send_to: 'G-WCEB1FLCP2', page_location: location.origin + '/work/' + projects[index].slug, page_title: document.title }); } catch (e) {}
      window.scrollTo(0, 0);
      return;
    }
    view.hidden = true; view.innerHTML = ''; home.hidden = false;
    document.title = BASE_TITLE;
    // back to the home page the way they left it (swipe, browser back, or the same link): same scroll spot
    if (returnY !== null && (restoreNext || name === returnHash)) {
      // back from a project: return to the same spot (again once the page has laid out)
      restoreNext = false;
      var y = returnY;
      var jump = function () { window.scrollTo({ top: y, behavior: 'instant' }); };   // no smooth-scroll on the way back
      jump();
      requestAnimationFrame(function () { requestAnimationFrame(jump); });
      return;
    }
    restoreNext = false;
    var target = name ? document.getElementById(name) : null;
    if (target) { window.openSection(name); target.scrollIntoView(); } else window.scrollTo(0, 0);
  }

  /* ---------- swipe from the left edge to go back from a project ---------- */
  function goBack() {
    restoreNext = true;
    if (cameFromHome && window.history.length > 1) window.history.back();
    else window.location.hash = 'work';
  }
  (function () {
    var EDGE = 28, sw = null;
    document.addEventListener('touchstart', function (e) {
      if (view.hidden || e.touches.length !== 1) return;
      var t = e.touches[0];
      if (t.clientX > EDGE) return;
      sw = { x0: t.clientX, y0: t.clientY, dx: 0, locked: false, dead: false };
      view.style.transition = 'none';
      // only listen to the finger (in a way that can stop the page scrolling) while this edge swipe is going on;
      // a page-wide blocking touch listener makes iPhone scrolling stall and then jump
      document.addEventListener('touchmove', onMove, { passive: false });
    }, { passive: true });
    function onMove(e) {
      if (!sw || sw.dead) return;
      var t = e.touches[0], dx = t.clientX - sw.x0, dy = t.clientY - sw.y0;
      if (!sw.locked) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw.dead = true; view.style.transform = ''; return; }
        if (dx > 10) sw.locked = true; else return;
      }
      if (e.cancelable) e.preventDefault();             // a sideways swipe: don't scroll the page
      sw.dx = Math.max(0, dx);
      view.style.transform = 'translateX(' + sw.dx + 'px)';
      view.style.boxShadow = '-24px 0 48px rgba(0,0,0,' + Math.min(0.18, sw.dx / 1500).toFixed(3) + ')';
    }
    document.addEventListener('touchcancel', function () { document.removeEventListener('touchmove', onMove, { passive: false }); });
    document.addEventListener('touchend', function () {
      document.removeEventListener('touchmove', onMove, { passive: false });
      if (!sw) return;
      var go = sw.locked && !sw.dead && sw.dx > Math.min(120, window.innerWidth * 0.3);
      view.style.transition = 'transform .32s cubic-bezier(.2, .8, .2, 1), box-shadow .32s ease';
      if (go) {
        view.style.transform = 'translateX(100%)';
        setTimeout(function () { view.style.transition = ''; view.style.transform = ''; view.style.boxShadow = ''; goBack(); }, 300);
      } else {
        view.style.transform = ''; view.style.boxShadow = '';
      }
      sw = null;
    });
  })();

  /* ---------- cursor + heading arrows ---------- */
  var mouse = { x: -1, y: -1, seen: false };
  var dot = document.getElementById('cursor');
  var dx = 0, dy = 0;
  var arrows = [];

  function collectArrows() {
    arrows = Array.prototype.map.call(document.querySelectorAll('.sh-dot svg'), function (svg) {
      return { el: svg, a: 90 };
    });
  }

  /* Runs only while something is changing (the pointer moved, the page scrolled, a section opened),
     then stops until the next change. All positions are read first, then all arrows are turned,
     so the browser lays the page out at most once per frame. */
  var tickRaf = 0, tickUntil = 0;
  function wake() {
    tickUntil = performance.now() + 700;
    if (!tickRaf) tickRaf = requestAnimationFrame(tick);
  }
  function tick(now) {
    tickRaf = 0;
    if (dot && mouse.seen) {
      dx = mouse.x; dy = mouse.y;
      dot.style.transform = 'translate(' + Math.round(dx) + 'px,' + Math.round(dy) + 'px)';   // whole pixels keep the cursor sharp
    }
    var rects = arrows.map(function (ar) { return ar.el.getBoundingClientRect(); });
    var moving = false;
    arrows.forEach(function (ar, i) {
      var r = rects[i];
      if (r.bottom < -100 || r.top > innerHeight + 100) return;
      var target = ar.el.closest('.is-open') ? -90 : 90;
      if (mouse.seen) {
        var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        target = Math.atan2(mouse.y - cy, mouse.x - cx) * 180 / Math.PI;
      }
      var d = ((target - ar.a + 540) % 360) - 180;
      if (Math.abs(d) < 0.05) return;
      moving = true;
      ar.a += reduce ? d : d * 0.18;
      ar.el.style.transform = 'rotate(' + ar.a.toFixed(2) + 'deg)';
    });
    if (moving || now < tickUntil) tickRaf = requestAnimationFrame(tick);
  }
  window.addEventListener('scroll', wake, { passive: true });
  window.addEventListener('resize', wake);
  document.addEventListener('click', wake);
  document.addEventListener('transitionend', wake);

  if (finePointer) {
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      if (!mouse.seen) { dx = e.clientX; dy = e.clientY; document.documentElement.classList.add('has-dot'); }
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.seen = true;
      wake();
      var over = e.target.closest && e.target.closest('a, button');
      dot.classList.toggle('is-link', !!over);
      dot.classList.toggle('is-switch', !!(e.target.closest && e.target.closest('.theme-toggle')));   // over the Dark / Light switch: a nudging triangle
    });
    document.addEventListener('pointerleave', function () { document.documentElement.classList.remove('has-dot'); mouse.seen = false; wake(); });
    document.addEventListener('pointerdown', function () { dot.classList.add('is-down'); });
    document.addEventListener('pointerup', function () { dot.classList.remove('is-down'); });
  }

  /* ---------- header: shrink on scroll, logo folds to the circle H ---------- */
  var header = document.querySelector('.site-header');
  var logoEl = header && header.querySelector('hoffman-logo');
  var scrolled = null, applySolid = function () {};
  function setLogo(open) {
    if (!logoEl || !logoEl.expand) return;
    if (open) { logoEl.setAttribute('open', ''); logoEl.expand(); }
    else { logoEl.removeAttribute('open'); logoEl.collapse(); }
  }
  /* ---------- mobile menu: two-line button that turns into an X ---------- */
  var menuBtn = document.querySelector('.menu-btn');
  var menu = document.getElementById('mobile-menu');
  var menuOpen = false;
  function setMenu(open) {
    if (!menu || open === menuOpen) return;
    menuOpen = open;
    menu.classList.toggle('is-open', open);
    menu.inert = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    document.documentElement.classList.toggle('menu-open', open);
    header.classList.toggle('menu-is-open', open);
    if (open) setLogo(true);                    // the full logo shows while the menu is open
    else { scrolled = null; onScroll(); }       // then it follows the scroll position again
    if (open) { var first = menu.querySelector('a'); if (first) first.focus({ preventScroll: true }); }
  }
  if (menuBtn && menu) {
    menuBtn.addEventListener('click', function () { setMenu(!menuOpen); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menuOpen) { setMenu(false); menuBtn.focus(); } });
    window.addEventListener('resize', function () { if (menuOpen && window.innerWidth > 760) setMenu(false); });
    // swipe the open menu up or down to close it: it follows the finger, and closes once dragged far or flicked
    (function () {
      var t0 = null, y0 = 0, x0 = 0, dy = 0, dragging = false, last = 0, lastT = 0, v = 0;
      var reset = function () { menu.style.transform = ''; menu.style.opacity = ''; menu.style.transition = ''; };
      menu.addEventListener('touchstart', function (e) {
        if (!menuOpen || e.touches.length !== 1) return;
        t0 = e.touches[0]; y0 = t0.clientY; x0 = t0.clientX; dy = 0; dragging = false; last = y0; lastT = performance.now(); v = 0;
      }, { passive: true });
      menu.addEventListener('touchmove', function (e) {
        if (!t0) return;
        var t = e.touches[0], ny = t.clientY - y0, nx = t.clientX - x0;
        if (!dragging) {
          if (Math.abs(ny) < 8 || Math.abs(nx) > Math.abs(ny)) return;   // a tap, or sideways: leave it alone
          dragging = true; menu.style.transition = 'none';
        }
        if (e.cancelable) e.preventDefault();
        var now = performance.now(); v = (t.clientY - last) / Math.max(now - lastT, 1); last = t.clientY; lastT = now;
        dy = ny;
        menu.style.transform = 'translateY(' + dy + 'px)';
        menu.style.opacity = String(Math.max(0.2, 1 - Math.abs(dy) / (window.innerHeight * 0.8)));
      }, { passive: false });
      var end = function () {
        if (!t0) return;
        t0 = null;
        if (!dragging) return;
        dragging = false;
        var go = Math.abs(dy) > window.innerHeight * 0.18 || (Math.abs(v) > 0.5 && Math.sign(v) === Math.sign(dy));
        menu.style.transition = 'transform .3s cubic-bezier(.2, .8, .2, 1), opacity .3s ease';
        if (go) {
          menu.style.transform = 'translateY(' + (dy < 0 ? -1 : 1) * window.innerHeight + 'px)'; menu.style.opacity = '0';
          setTimeout(function () { setMenu(false); setTimeout(reset, 320); }, 260);
        } else {
          menu.style.transform = ''; menu.style.opacity = '';
          setTimeout(reset, 320);
        }
      };
      menu.addEventListener('touchend', end);
      menu.addEventListener('touchcancel', end);
    })();
  }

  function onScroll() {
    if (menuOpen) return;
    var y = window.scrollY;
    var s = scrolled ? y > 24 : y > 96;
    if (s === scrolled) return;
    scrolled = s;
    header.classList.toggle('is-scrolled', s);
    setLogo(!s); applySolid();
  }
  if (header) {
    window.addEventListener('scroll', onScroll, { passive: true });
    var ready = window.customElements ? customElements.whenDefined('hoffman-logo') : Promise.resolve();
    // the logo is see-through. At the top of the homepage it gets a backing in the page's colour, which moves with it, so it reads
    // clearly over the big names; it fades away as the logo folds up
    applySolid = function () {
      if (!logoEl || !logoEl.setSolid) return;
      var dark = document.documentElement.getAttribute('data-theme') === 'dark';
      logoEl.setSolid(!scrolled && document.documentElement.classList.contains('mode-home'), dark ? '#000000' : '#FFFFFF');
    };
    document.addEventListener('themechange', applySolid);
    ready.then(applySolid);
    ready.then(function () {
      // starts as the circle H, then opens out once the page has loaded
      setTimeout(function () { scrolled = null; onScroll(); }, 450);
    });
    header.classList.toggle('is-scrolled', window.scrollY > 96);
    // the header is fixed, so reserve its full (unshrunk) height at the top of the page
    var setOffset = function () {
      if (header.classList.contains('is-scrolled')) return;
      document.documentElement.style.setProperty('--header-h', header.offsetHeight + 'px');
    };
    setOffset();
    window.addEventListener('resize', setOffset);
    header.addEventListener('transitionend', setOffset);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(setOffset);
  }

  if (document.documentElement.classList.contains('mode-work')) renderWork();   // the homepage doesn't show the grid, so it doesn't download it
  // Photo corners match the circle in the logo: radius = half the logo's height at its full (unscrolled) size
  (function logoRadius() {
    var brand = document.querySelector('.site-header .brand'), head = document.querySelector('.site-header');
    var logo = brand && brand.querySelector('hoffman-logo');
    if (!logo) return;
    function set() {
      if (head && head.classList.contains('is-scrolled')) return;   // only measure the logo at rest
      var h = logo.getBoundingClientRect().height;
      if (h > 0) document.documentElement.style.setProperty('--hd-logo-r', (h / 2).toFixed(1) + 'px');
    }
    set(); window.addEventListener('resize', set); window.addEventListener('load', set);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(set);
  })();
  // the logo always goes to the homepage; on the homepage itself it glides back to the top
  var brandLink = document.querySelector('.site-header .brand');
  if (brandLink) brandLink.addEventListener('click', function (e) {
    if (!document.documentElement.classList.contains('mode-home') || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    var inProject = !view.hidden;
    returnY = null; returnHash = null; restoreNext = false;   // a fresh start, not "back to where I was"
    if (window.location.hash) window.history.pushState(null, '', window.location.pathname + window.location.search);
    if (inProject) { route(); wake(); window.scrollTo({ top: 0, behavior: 'instant' }); }   // a project was open over the homepage: close it
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  collectArrows();
  window.addEventListener('hashchange', route);
  window.addEventListener('hashchange', wake);
  route();
  wake();
});
