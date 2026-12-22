/* Hoffman Design · Draft D
   - Work: one fan of project images per project, each fan varied by a seeded random from its slug
   - Fan gallery: springs, hover lift + straighten, sides part so the hovered card is clear
   - Section headings: arrow inside the circle turns to follow the cursor
   - Red dot cursor on fine pointers */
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

  /* ---------- seeded random per project ---------- */
  function seed(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () {
      h += 0x6D2B79F5;
      var t = h;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function range(rnd, a, b) { return a + (b - a) * rnd(); }

  /* ---------- Fan gallery ---------- */
  var DEFAULTS = {
    cardWidth: 162, aspectRatio: 0.8, spacing: 0.62, curve: 0, tilt: 14.5, lift: 52, spread: 0.2,
    stackFrom: 'left', speed: 0.9, stagger: 0.07, bounce: 0.75, hoverSpeed: 0.28, radius: 22,
    entrance: 'stack', viewportStart: 75, once: true, scale: 1
  };

  function Fan(root, items, options) {
    var o = {};
    for (var k in DEFAULTS) o[k] = DEFAULTS[k];
    for (k in options) o[k] = options[k];

    root.classList.add('fan');
    var stage = document.createElement('div');
    stage.className = 'fan-stage';
    root.appendChild(stage);
    root.style.setProperty('--fan-radius', o.radius + 'px');

    var n = items.length;
    var cards = items.map(function (it, i) {
      var a = document.createElement(it.href ? 'a' : 'div');
      a.className = 'fan-card';
      if (it.href) a.href = it.href; else a.tabIndex = 0;
      a.setAttribute('aria-label', it.alt);
      a.innerHTML = '<img src="' + esc(it.src) + '" alt="" loading="lazy" decoding="async" draggable="false">';
      stage.appendChild(a);
      return { el: a, i: i, x: 0, y: 0, r: 0, s: 1, vx: 0, vy: 0, vr: 0, vs: 0, tx: 0, ty: 0, tr: 0, ts: 1, z: 0, start: 0, entering: false };
    });

    var sp = o.spacing, w = o.cardWidth, h = w / o.aspectRatio, hovered = -1, started = false, running = false, last = 0, t0 = 0;
    var TAP_SCALE = 1.2, tapped = false;
    var tightQ = window.matchMedia ? window.matchMedia('(max-width: 860px)') : null;   // touch: the first tap lifts a card and enlarges it 20%

    function rest(i) {
      var c = (n - 1) / 2;
      var t = n > 1 ? (i - c) / c : 0;
      return {
        x: (i - c) * sp * w,
        y: o.curve * t * t * w,
        r: t * o.tilt,
        z: o.stackFrom === 'left' ? n - i : i + 1
      };
    }
    function halfBox(r) {
      var a = Math.abs(r) * Math.PI / 180;
      return (w * Math.cos(a) + h * Math.sin(a)) / 2;
    }
    function targets() {
      var dl = 0, dr = 0;
      if (hovered > -1) {
        var need = function (j) {
          if (j < 0 || j >= n) return 0;
          var gap = Math.abs(rest(j).x - rest(hovered).x);
          return Math.max(0, (w / 2) * (tapped ? TAP_SCALE : 1) + halfBox(rest(j).r) + o.spread * w - gap);
        };
        // part the sides, but never past the fan's own box (keeps clear of the text column)
        var half = (root.clientWidth || 0) / 2;
        var edgeL = rest(0).x - halfBox(rest(0).r), edgeR = rest(n - 1).x + halfBox(rest(n - 1).r);
        dl = Math.min(need(hovered - 1), Math.max(0, half + edgeL));
        dr = Math.min(need(hovered + 1), Math.max(0, half - edgeR));
      }
      cards.forEach(function (c, i) {
        var p = rest(i);
        c.tx = p.x; c.ty = p.y; c.tr = p.r; c.ts = 1; c.z = p.z;
        if (hovered > -1) {
          if (i === hovered) { c.ty = p.y - o.lift; c.tr = 0; c.ts = tapped ? TAP_SCALE : 1; c.z = n + 10; }
          else if (i < hovered) c.tx = p.x - dl;
          else c.tx = p.x + dr;
        }
      });
    }

    function layout() {
      if (!root.clientWidth) return;                    // hidden (e.g. while a project page is open): keep the last layout
      var W = root.clientWidth;
      // base size fitted to the column, then scaled up; tighten spacing so the bigger cards still fit
      // one tile size for every fan: the size that lets the widest fan (4 cards, tightest spacing) fit
      w = o.uniform ? Math.min(o.cardWidth, W / (1 + 3 * 0.5 + 0.55))
                    : Math.min(o.cardWidth, W / (1 + (n - 1) * o.spacing + 0.7)) * o.scale;
      // fans with more cards overlap more so they still fit the column
      sp = n > 1 ? Math.min(o.spacing, Math.max(n > 4 ? 0.22 : 0.5, (W / w - 1 - 0.55) / (n - 1))) : o.spacing;
      h = w / o.aspectRatio;
      root.style.setProperty('--fan-w', w + 'px');
      root.style.setProperty('--fan-h', h + 'px');
      if (tightQ && root.classList.contains('project-fan') && tightQ.matches) {
        // stacked rows (tablets and phones): the box hugs the cards at rest, so the space above and below them
        // comes only from the row's margins and is the same on both sides
        // corners of every card at rest, then the row's slight lean (it turns the whole box about its centre)
        var pts = [];
        for (var i = 0; i < n; i++) {
          var p = rest(i), ra = p.r * Math.PI / 180, ca = Math.cos(ra), sa = Math.sin(ra);
          [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (k) {
            var dx = k[0] * w / 2, dy = k[1] * h / 2;
            pts.push([p.x + dx * ca - dy * sa, h / 2 + p.y + dx * sa + dy * ca]);
          });
        }
        var lean = parseFloat(getComputedStyle(root).getPropertyValue('--lean')) || 0;
        var la = lean * Math.PI / 180, cl = Math.cos(la), sl = Math.sin(la), m = 1e9, M = -1e9;
        pts.forEach(function (q) { var v = q[0] * sl + q[1] * cl; m = Math.min(m, v); M = Math.max(M, v); });
        var cy = (m + M) / (2 * cl), lo = cy - (M - m) / 2, hi = cy + (M - m) / 2;   // box whose turned contents just touch top and bottom
        stage.style.top = (-lo).toFixed(2) + 'px';
        root.style.height = (hi - lo).toFixed(2) + 'px';
      } else {
        stage.style.top = '';
        root.style.height = (h + o.lift + o.curve * w + h * 0.22) + 'px';
      }
      targets();
      if (!started || reduce) snap();
      kick();
    }

    function snap() {
      cards.forEach(function (c) { c.x = c.tx; c.y = c.ty; c.r = c.tr; c.s = c.ts; c.vx = c.vy = c.vr = c.vs = 0; });
      if (!started && !reduce) cards.forEach(entranceStart);
      paint();
    }

    function entranceStart(c) {
      if (o.entrance === 'deal') {
        c.x = -root.clientWidth * 0.6; c.y = h * 0.3; c.r = -28;
      } else { // stack: a closed swatch book on the front side
        c.x = (o.stackFrom === 'left' ? -1 : 1) * sp * w * 0.3; c.y = 0; c.r = 0;
      }
    }

    function paint() {
      cards.forEach(function (c) {
        c.el.style.transform = 'translate(' + c.x.toFixed(2) + 'px,' + c.y.toFixed(2) + 'px) rotate(' + c.r.toFixed(3) + 'deg) scale(' + c.s.toFixed(4) + ')';
        c.el.style.zIndex = c.z;
        c.el.classList.toggle('is-hover', c.i === hovered);
      });
    }

    function step(dt, now) {
      var moving = false;
      cards.forEach(function (c) {
        var k, zeta;
        var age = (now - t0) / 1000 - c.start;
        if (c.entering && age < 0) { moving = true; return; }
        if (c.entering && age > 1.6 / o.speed) c.entering = false;
        if (c.entering) {
          k = 140 * o.speed * o.speed; zeta = 1 - o.bounce * 0.72;
        } else {
          k = Math.pow(4.8 / o.hoverSpeed, 2) * 1.2; zeta = 0.72;
        }
        var cdmp = 2 * zeta * Math.sqrt(k);
        c.vx += (-k * (c.x - c.tx) - cdmp * c.vx) * dt; c.x += c.vx * dt;
        c.vy += (-k * (c.y - c.ty) - cdmp * c.vy) * dt; c.y += c.vy * dt;
        c.vr += (-k * (c.r - c.tr) - cdmp * c.vr) * dt; c.r += c.vr * dt;
        c.vs += (-k * (c.s - c.ts) - cdmp * c.vs) * dt; c.s += c.vs * dt;
        if (Math.abs(c.x - c.tx) + Math.abs(c.y - c.ty) + Math.abs(c.r - c.tr) + Math.abs(c.s - c.ts) * 100 > 0.05 ||
            Math.abs(c.vx) + Math.abs(c.vy) + Math.abs(c.vr) + Math.abs(c.vs) * 100 > 0.05) moving = true;
      });
      return moving;
    }

    function frame(now) {
      var dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      var moving = false, sub = 4;
      for (var s = 0; s < sub; s++) moving = step(dt / sub, now) || moving;
      paint();
      if (moving) requestAnimationFrame(frame); else { running = false; root.classList.remove('is-moving'); }
    }
    function kick() {
      if (reduce) { snap(); return; }
      if (!started || running) return;
      running = true; last = performance.now();
      root.classList.add('is-moving');   // the cards get their own layers only while they move
      requestAnimationFrame(frame);
    }

    function start() {
      if (started) return;
      started = true;
      t0 = performance.now();
      cards.forEach(function (c, i) {
        var order = o.stackFrom === 'left' ? i : n - 1 - i;
        c.start = order * o.stagger / o.speed;
        c.entering = true;
      });
      targets();
      kick();
    }

    function setHover(i) {
      if (i === hovered) return;
      hovered = i;
      targets();
      if (reduce) snap(); else kick();
    }

    root.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var rect = root.getBoundingClientRect();
      var x = e.clientX - rect.left - rect.width / 2, best = -1, bd = Infinity;
      cards.forEach(function (c, i) {
        var d = Math.abs(rest(i).x - x);
        if (d < bd) { bd = d; best = i; }
      });
      if (bd > w * 0.9) best = -1;
      setHover(best);
    });
    root.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && !root.contains(document.activeElement)) setHover(-1); });

    /* touch: first tap on a card lifts it, enlarges it 20% and parts the stack; a second tap opens the project.
       Tapping anywhere outside the fan settles it again. */
    var lastPointer = 'mouse';
    root.addEventListener('pointerdown', function (e) { lastPointer = e.pointerType; });

    /* touch: drag a finger across the stack and whichever card is under it comes to the front,
       like cover flow. Lifting the finger keeps that card in front; a tap on it then opens the project. */
    function slotAt(clientX) {
      var rect = root.getBoundingClientRect(), x = clientX - rect.left - rect.width / 2, best = 0, bd = Infinity;
      cards.forEach(function (c, i) { var d = Math.abs(rest(i).x - x); if (d < bd) { bd = d; best = i; } });
      return best;
    }
    var drag = null, swallowClick = false;
    root.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse') return;
      drag = { x0: e.clientX, y0: e.clientY, active: false };
    });
    root.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerType === 'mouse') return;
      if (!drag.active) {
        if (Math.abs(e.clientX - drag.x0) < 8) return;
        if (Math.abs(e.clientY - drag.y0) > Math.abs(e.clientX - drag.x0)) { drag = null; return; }   // it's a scroll
        drag.active = true;
      }
      var i = slotAt(e.clientX);
      if (!tapped || hovered !== i) { tapped = true; hovered = -1; setHover(i); }
    });
    function endDrag() { if (drag && drag.active) swallowClick = true; drag = null; }
    root.addEventListener('pointerup', endDrag);
    root.addEventListener('pointercancel', function () { drag = null; });

    cards.forEach(function (c, i) {
      c.el.addEventListener('click', function (e) {
        if (swallowClick) { e.preventDefault(); swallowClick = false; return; }   // the end of a drag isn't a tap
        if (lastPointer === 'mouse') return;
        if (tapped && hovered === i) return;            // second tap: follow the link
        e.preventDefault();
        tapped = true;
        hovered = -1;                                   // force a fresh layout with the enlarged card
        setHover(i);
      });
    });
    document.addEventListener('pointerdown', function (e) {
      if (tapped && !root.contains(e.target)) { tapped = false; hovered = -2; setHover(-1); }
    });
    cards.forEach(function (c, i) {
      c.el.addEventListener('focus', function () { if (lastPointer === 'mouse') setHover(i); });
      c.el.addEventListener('blur', function () {
        setTimeout(function () { if (!tapped && !root.contains(document.activeElement)) setHover(-1); }, 0);
      });
      c.el.addEventListener('keydown', function (e) {
        var j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -9;
        if (j >= 0 && j < n) { e.preventDefault(); cards[j].el.focus(); }
      });
    });

    if ('ResizeObserver' in window) new ResizeObserver(layout).observe(root);
    else window.addEventListener('resize', layout);
    layout();

    if (reduce || !('IntersectionObserver' in window)) {
      started = true; snap();
    } else {
      var io = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) { start(); if (o.once) io.disconnect(); }
      }, { rootMargin: '0px 0px -' + (100 - o.viewportStart) + '% 0px' });
      io.observe(root);
    }
  }

  /* ---------- work list ---------- */
  function fanOptions(slug, index) {
    var rnd = seed(slug);
    return {
      cardWidth: 560,
      uniform: true,
      spacing: range(rnd, 0.62, 0.8),
      curve: rnd() < 0.5 ? 0 : range(rnd, 0.04, 0.16),
      tilt: range(rnd, 6, 13),
      lift: Math.round(range(rnd, 44, 64)),
      stackFrom: rnd() < 0.5 ? 'left' : 'right',
      entrance: rnd() < 0.7 ? 'stack' : 'deal',
      bounce: range(rnd, 0.6, 0.8),
      radius: 22,
      shift: range(rnd, 0, 4),          // % nudge of the fan sideways
      drop: Math.round(range(rnd, 0, 64)), // px nudge down
      lean: range(rnd, -3, 3)              // deg tilt of the whole fan
    };
  }

  /* ---------- Work page: a bento grid. Projects switched to "Highlight" in the editor get a big tile ---------- */
  // a photo at the width it's shown, from Netlify's image service (webp/avif where the browser takes it)
  function sized(src, w) { var path = src.charAt(0) === '/' ? src : '/' + src; return '/.netlify/images?url=' + encodeURIComponent(path) + '&w=' + w; }
  function sizedSet(src) { return [400, 800, 1200, 1600].map(function (w) { return sized(src, w) + ' ' + w + 'w'; }).join(', '); }
  window.hdSized = sized;
  function renderWork() {
    list.innerHTML = '';
    list.classList.add('bento');
    var cols = function () { return window.innerWidth >= 1000 ? 4 : 2; };
    projects.forEach(function (p, i) {
      var big = !!p.highlight;
      var img = p.hero || (p.images && p.images[0]) || '';
      var tile = document.createElement('article');
      tile.className = 'bento-tile' + (big ? ' is-big' : '');
      tile.innerHTML =
        '<a class="bento-link" href="/work/' + esc(p.slug) + '" aria-label="' + esc(p.title) + ': view project">' +
        '<img src="' + esc(sized(img, 800)) + '" srcset="' + esc(sizedSet(img)) + '" sizes="' + (big ? '(min-width: 1000px) 50vw, 100vw' : '(min-width: 1000px) 25vw, 50vw') + '" data-full="' + esc(img) + '" alt="' + esc(p.title) + ' branding by Hoffman Design" loading="' + (i < 4 ? 'eager' : 'lazy') + '" decoding="async" onerror="if(this.dataset.full){this.removeAttribute(\'srcset\');this.src=this.dataset.full;this.removeAttribute(\'data-full\')}"></a>' +
        '<div class="bento-text"><span class="project-index">' + pad(i + 1) + '</span>' +
        '<h3 class="project-name"><a href="/work/' + esc(p.slug) + '"><span class="pt">' + esc(p.title) + '</span></a></h3>' +
        '<a class="project-link" href="/work/' + esc(p.slug) + '">View project <span aria-hidden="true">&rarr;</span></a></div>';
      list.appendChild(tile);
    });
    // pack the tiles so the grid never has holes: each big tile takes two rows on one side (alternating
    // left and right) with four ordinary tiles beside it; a short last row stretches to fill
    var fill = function () {
      var c = cols(), queue = [].slice.call(list.children), r = 1, side = 0, order = [];
      if (c === 4) {   // a big tile needs four ordinary tiles after it: move it up a few places if it sits too near the end
        for (var q = queue.length - 1; q >= 0; q--) {
          if (!queue[q].classList.contains('is-big')) continue;
          var after = function (i) { return queue.slice(i + 1).filter(function (t) { return !t.classList.contains('is-big'); }).length; };
          var i = q; while (i > 0 && after(i) < 4) { var tmp = queue[i - 1]; queue[i - 1] = queue[i]; queue[i] = tmp; i--; }
        }
      }
      var put = function (t, col, row, w, h) { t.style.gridColumn = col + ' / span ' + w; t.style.gridRow = row + ' / span ' + h; order.push(t); };
      var takeNormals = function (n) { var got = []; for (var k = 0; k < queue.length && got.length < n; ) { if (!queue[k].classList.contains('is-big')) got.push(queue.splice(k, 1)[0]); else k++; } return got; };
      var normalsLeft = function () { return queue.filter(function (t) { return !t.classList.contains('is-big'); }).length; };
      while (queue.length) {
        var t = queue.shift(), big = t.classList.contains('is-big');
        if (big && c === 4 && normalsLeft() < 4) { t.classList.remove('is-big'); big = false; t.dataset.wasBig = '1'; }
        if (big && c === 4) {
          var beside = takeNormals(4), bc = side ? 3 : 1, nc = side ? 1 : 3;
          put(t, bc, r, 2, 2); beside.forEach(function (n, k) { put(n, nc + k % 2, r + (k > 1 ? 1 : 0), 1, 1); });
          r += 2; side = 1 - side;
        } else if (big) { put(t, 1, r, 2, 2); r += 2; }
        else {
          var row = [t].concat(takeNormals(c - 1)), w = c / row.length;
          row.forEach(function (n, k) { var span = (row.length === 3 && k === 2) ? 2 : (row.length === 3 ? 1 : w); put(n, row.length === 3 ? [1, 2, 3][k] : 1 + k * w, r, span, 1); });
          r += 1;
        }
      }
      order.forEach(function (t, k) { t.querySelector('.project-index').textContent = pad(k + 1); });
    };
    fill();
    if (!renderWork.bound) { renderWork.bound = true; var lc = cols(); window.addEventListener('resize', function () { if (cols() !== lc) { lc = cols(); [].slice.call(list.children).forEach(function (t) { if (t.dataset.wasBig) { t.classList.add('is-big'); delete t.dataset.wasBig; } }); fill(); } }); }
    count.textContent = projects.length + ' projects';
  }
  function measureWorkLead() {}

  /* ---------- project page ---------- */
  function renderProject(p, index) {
    var prev = projects[index - 1], next = projects[index + 1];
    var copy = p.paragraphs.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('');
    var meta = p.deliverables.length
      ? '<div class="project-meta"><h3 class="label">What we created</h3><ul class="deliverables">' +
        p.deliverables.map(function (d) { return '<li><span class="pt">' + esc(d) + '</span></li>'; }).join('') + '</ul></div>'
      : '';
    var gallery = p.images.filter(function (s) { return s && s !== p.hero; }).map(function (src, i) {   // the main image is already at the top
      return '<figure><img src="' + esc(src) + '" alt="' + esc(p.title) + ' branding by Hoffman Design, image ' + (i + 1) + '" loading="lazy" decoding="async"></figure>';
    }).join('');
    view.innerHTML =
      '<div class="project-back"><a class="back-link" href="' + (document.documentElement.classList.contains('mode-home') ? '/work' : '#work') + '">&larr; All work</a></div>' +
      '<div class="project-head"><span class="project-index">' + pad(index + 1) + ' / ' + pad(projects.length) + '</span>' +
      '<h2 class="project-title">' + esc(p.title) + '</h2></div>' +
      '<figure class="project-hero"><img src="' + esc(p.hero) + '" alt="' + esc(p.title) + ' branding by Hoffman Design"></figure>' +
      '<div class="project-body"><div class="project-copy">' + copy + '</div>' + meta + '</div>' +
      (gallery ? '<div class="project-gallery">' + gallery + '</div>' : '') +
      '<nav class="project-pager" aria-label="Project navigation">' +
      (prev ? '<a href="#' + esc(prev.slug) + '"><span class="dir">&larr; Previous</span><span class="name">' + esc(prev.title) + '</span></a>' : '<span></span>') +
      (next ? '<a class="next" href="#' + esc(next.slug) + '"><span class="dir">Next &rarr;</span><span class="name">' + esc(next.title) + '</span></a>' : '<span></span>') +
      '</nav>';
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
    setSection(sec, sec.hasAttribute('data-open') || (sec.id === 'work' && document.documentElement.classList.contains('mode-work')));   // closed to start, unless the section is marked data-open (Kind words)
    sec.querySelector('.sh').addEventListener('click', function () { if (sec.id === 'work' && document.documentElement.classList.contains('mode-work')) return; setSection(sec, !sec.classList.contains('is-open')); });   // on the Work page the list always stays open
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
      // back from a project: return to the same spot (again after the fans have re-measured)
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

  /* ---------- big wordmark: fill the width ---------- */
  function fitWordmark() {
    var el = document.getElementById('wordmark');
    if (!el) return;
    var box = el.parentElement;
    el.style.fontSize = '100px';
    var avail = box.clientWidth;
    var size = 100 * avail / el.scrollWidth;
    el.style.fontSize = size.toFixed(2) + 'px';
  }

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
      var over = e.target.closest && e.target.closest('a, button, .fan-card');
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
  var scrolled = null;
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
    setLogo(!s);
  }
  if (header) {
    window.addEventListener('scroll', onScroll, { passive: true });
    var ready = window.customElements ? customElements.whenDefined('hoffman-logo') : Promise.resolve();
    // desktop: the logo is solid (white behind the lettering) the whole time, so it reads over photos.
    // phones keep the knocked-out letters, which show the black header bar through them.
    var solidQ = window.matchMedia('(min-width: 761px)');
    var applySolid = function () {
      if (!logoEl || !logoEl.setSolid) return;
      var dark = document.documentElement.getAttribute('data-theme') === 'dark';
      logoEl.setSolid(false, dark ? '#000000' : '#FFFFFF');   // knocked-out lettering everywhere again (Andy, 21 Dec): whatever is behind the logo, like the glass ribbon, shows through
    };
    document.addEventListener('themechange', applySolid);
    ready.then(applySolid);
    if (solidQ.addEventListener) solidQ.addEventListener('change', applySolid);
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

  if (document.documentElement.classList.contains('mode-work')) renderWork();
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
  });   // the homepage doesn't show the grid, so it doesn't download it
  collectArrows();
  fitWordmark();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitWordmark);
  window.addEventListener('resize', fitWordmark);
  window.addEventListener('hashchange', route);
  window.addEventListener('hashchange', wake);
  route();
  wake();

  // About portraits share the fan
  var pf = document.getElementById('portrait-fan');
  if (pf) {
    Fan(pf, [
      { src: 'assets/profile/blue.jpg', alt: 'Portrait on blue' },
      { src: 'assets/profile/yellow.jpg', alt: 'Portrait on yellow' },
      { src: 'assets/profile/red.jpg', alt: 'Portrait on red' },
      { src: 'assets/profile/pink.jpg', alt: 'Portrait on pink' }
    ], { cardWidth: 360, spacing: 0.62, tilt: 9, lift: 52, stackFrom: 'right', curve: 0.06, radius: 22 });
  }
});
