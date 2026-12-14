/* Border text: a line of tiny text that runs slowly round the edge of the screen,
   "HOFFMAN DESIGN + HOFFMAN DESIGN + …", in Hoffman Sans Semi Squeezed Bold.

   It is drawn on one canvas fixed over the page (it never catches clicks). The text sits on a
   rounded rectangle just inside the screen edge. On phones the corners follow the circle in the
   logo: each corner is a quarter circle with the same centre as the logo's circle, so the text
   wraps round the H at top left and the other three corners match it.

   Speed: each letter is drawn once into a small image when the page loads; every frame only
   stamps those images at their new spots along the border. Nothing on the page is measured or
   laid out while it runs, so it costs well under a millisecond a frame, even in Safari.

   To loop without a jump, the text is scaled a hair so a whole number of repeats fits the
   border exactly. */
(function () {
  var WORDS = 'HOFFMAN DESIGN + ';
  var SPEED = 16;                       // px per second
  var SCROLL = 1;                       // while scrolling, the text moves 1px along the border per 1px scrolled (back when scrolling up)
  var REST = 0.15, EASE = 0.6;          // after scrolling stops: wait 0.15s, then ease back to SPEED over 0.6s
  var FONT = "700 {s}px 'Hoffman Sans Semi Squeezed', 'Hoffman Sans', sans-serif";
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var phoneMQ = window.matchMedia('(max-width: 760px)');
  function phone() { return phoneMQ.matches; }

  /* Its own styles, so it works on pages that don't load site.css (project pages, Terms).
     Footer floaters drift over it; while the phone menu is open they drop back under the menu. */
  var css = document.createElement('style');
  css.textContent =
    '.border-text{position:fixed;left:0;top:0;z-index:2147483001;pointer-events:none}' +
    '@media print{.border-text{display:none}}' +
    '#hoffman-footer #hoffman-footer-canvas{z-index:2147483002}' +
    '#hoffman-footer #social-link-ig,#hoffman-footer #social-link-fb{z-index:2147483003}' +
    '#hoffman-footer .hf-content{z-index:2147483004}' +
    'html.menu-open #hoffman-footer #hoffman-footer-canvas,html.menu-open #hoffman-footer #social-link-ig,html.menu-open #hoffman-footer #social-link-fb,html.menu-open #hoffman-footer .hf-content{z-index:auto}';
  document.head.appendChild(css);

  var cv = document.createElement('canvas');
  cv.className = 'border-text';
  cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  var ctx = cv.getContext('2d');
  if (!ctx) return;

  var W = 0, H = 0, dpr = 1;            // screen size in CSS px, pixel density
  var segs = [], perim = 0, band = 0, corner = 0;
  var glyphs = [];                       // one repeat: { img, at (centre, px along the repeat), w, h, ox, oy }
  var unit = 0, offset = 0, last = 0, k = 1, built = false;

  /* ---------- the path: a rounded rectangle, clockwise from the middle of the top edge ---------- */
  function line(x0, y0, x1, y1) {
    var len = Math.hypot(x1 - x0, y1 - y0);
    return { len: len, at: function (t, o) { o.x = x0 + (x1 - x0) * t / len; o.y = y0 + (y1 - y0) * t / len; o.a = Math.atan2(y1 - y0, x1 - x0); } };
  }
  function arc(cx, cy, r, a0) {          // a quarter turn clockwise starting at angle a0
    return { len: Math.PI / 2 * r, at: function (t, o) { var a = a0 + t / r; o.x = cx + r * Math.cos(a); o.y = cy + r * Math.sin(a); o.a = a + Math.PI / 2; } };
  }
  function pointAt(s, o) {
    s = ((s % perim) + perim) % perim;
    for (var i = 0; i < segs.length; i++) {
      if (s <= segs[i].len || i === segs.length - 1) { segs[i].at(Math.min(s, segs[i].len), o); return; }
      s -= segs[i].len;
    }
  }

  // Phones: each corner is concentric with the logo's circle (centre = the circle's centre),
  // measured when the logo changes size, so it follows the logo as it shrinks on scroll.
  var logo = document.querySelector('.site-header hoffman-logo'), lastR = 0;
  function logoRadius(d) {
    var b = logo && logo.getBoundingClientRect();
    if (!b || !b.height) return 22;
    var cx = b.left + b.height / 2, cy = b.top + b.height / 2;   // the circle sits at the left of the logo
    return Math.max(12, (cx + cy) / 2 - d);
  }

  function build() {
    W = window.innerWidth; H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    var fs = phone() ? 9 : 22;                  // phones: tiny text; desktop: twice that (Andy, 15 Dec)
    var d = phone() ? 7 : 18;                   // distance of the text's centre line from the edge
    var r = phone() ? logoRadius(d) : 44;       // desktop corners: slightly rounded
    lastR = r;
    r = Math.min(r, (W - 2 * d) / 2, (H - 2 * d) / 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';

    var L = d, T = d, R = W - d, B = H - d, mx = W / 2;
    segs = [
      line(mx, T, R - r, T), arc(R - r, T + r, r, -Math.PI / 2),
      line(R, T + r, R, B - r), arc(R - r, B - r, r, 0),
      line(R - r, B, L + r, B), arc(L + r, B - r, r, Math.PI / 2),
      line(L, B - r, L, T + r), arc(L + r, T + r, r, Math.PI),
      line(L + r, T, mx, T)
    ];
    perim = 0; segs.forEach(function (sg) { perim += sg.len; });

    // measure one repeat, then scale the text a hair (under 3%) so a whole number of repeats fills one lap
    ctx.font = FONT.replace('{s}', fs);
    var u = ctx.measureText(WORDS).width;
    k = Math.max(1, Math.round(perim / u));
    var fs2 = fs * (perim / k) / u;
    var frac = unit ? (offset % unit) / unit : 0;
    unit = perim / k;
    offset = frac * unit;

    // each letter drawn once into its own little image, at the screen's pixel density
    var font = FONT.replace('{s}', fs2.toFixed(3));
    ctx.font = font;
    var scale = unit / ctx.measureText(WORDS).width;      // pins one repeat to exactly unit px
    var color = getComputedStyle(document.documentElement).getPropertyValue('--brand').trim() || '#625EFF';
    var cache = {}, gh = Math.ceil(fs2 * 1.6), base = Math.round(fs2 * 1.1), dy = fs2 * 0.36;
    glyphs = [];
    for (var i = 0; i < WORDS.length; i++) {
      var ch = WORDS[i];
      var x0 = ctx.measureText(WORDS.slice(0, i)).width * scale, x1 = ctx.measureText(WORDS.slice(0, i + 1)).width * scale;
      if (ch === ' ') continue;
      if (!cache[ch]) {
        var gw = Math.ceil(ctx.measureText(ch).width) + 4, c = document.createElement('canvas');
        c.width = Math.ceil(gw * dpr); c.height = Math.ceil(gh * dpr);
        var g = c.getContext('2d'); g.scale(dpr, dpr); g.font = font; g.fillStyle = color; g.textBaseline = 'alphabetic';
        g.fillText(ch, 2, base);
        cache[ch] = { img: c, w: gw, h: gh, ox: -(ctx.measureText(ch).width / 2) - 2, oy: -base + dy };
      }
      glyphs.push({ g: cache[ch], at: (x0 + x1) / 2 });
    }
    // what to clear each frame: the strips along the edges, plus the corner squares the curves sweep through
    band = Math.ceil(d + fs2 * 1.4);
    corner = Math.ceil(d + r + fs2 * 1.4);
    built = true;
    draw();
  }

  var P = { x: 0, y: 0, a: 0 };
  function draw() {
    if (!built) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, band); ctx.clearRect(0, H - band, W, band);
    ctx.clearRect(0, 0, band, H); ctx.clearRect(W - band, 0, band, H);
    ctx.clearRect(0, 0, corner, corner); ctx.clearRect(W - corner, 0, corner, corner);
    ctx.clearRect(0, H - corner, corner, corner); ctx.clearRect(W - corner, H - corner, corner, corner);
    // the text moves anticlockwise (leftwards along the top), one repeat per cycle
    var start = unit - (((offset % unit) + unit) % unit);
    for (var rep = -1; rep < k; rep++) {
      var base = start + rep * unit;
      for (var i = 0; i < glyphs.length; i++) {
        var s = base + glyphs[i].at;
        if (s < 0 || s >= perim) continue;
        pointAt(s, P);
        var c = Math.cos(P.a), sn = Math.sin(P.a), g = glyphs[i].g;
        ctx.setTransform(c * dpr, sn * dpr, -sn * dpr, c * dpr, P.x * dpr, P.y * dpr);
        ctx.drawImage(g.img, g.ox, g.oy, g.w, g.h);
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /* Scrolling or swiping drives the text directly, forwards or backwards with the page;
     once the page stops moving (finger lifted and any glide finished) it eases back to its own pace. */
  var lastY = window.scrollY, lastScroll = -1e9;
  function onScroll() {
    var y = window.scrollY, dy = y - lastY; lastY = y;
    tuckUnderHeader();
    if (!unit || reduce || !dy) return;
    offset += dy * SCROLL; lastScroll = performance.now();
  }
  window.addEventListener('scroll', onScroll, { passive: true });

  /* Footer floaters sit above the border text but must stay under the phone's black header bar.
     The bar is opaque, so trimming them at its bottom edge looks exactly like passing underneath it,
     and the trimmed part can't catch taps meant for the menu button. Only ever needed on phones,
     and only checked when something moves (a scroll, a resize, the menu opening). */
  var header = document.querySelector('.site-header');
  var floaters = ['hoffman-footer-canvas', 'social-link-ig', 'social-link-fb'].map(function (id) { return document.getElementById(id); })
    .concat([document.querySelector('#hoffman-footer .hf-content')]).filter(Boolean);
  var tucked = false;
  function tuckUnderHeader() {
    if (!floaters.length) return;
    var on = phone() && header && !document.documentElement.classList.contains('menu-open');
    if (!on) {
      if (tucked) { floaters.forEach(function (el) { el.style.clipPath = ''; }); tucked = false; }
      return;
    }
    var hb = header.getBoundingClientRect().bottom;
    var tops = floaters.map(function (el) { return el.getBoundingClientRect().top; });   // read everything first, then write
    floaters.forEach(function (el, i) {
      var cut = hb - tops[i];
      var v = cut > 0 ? 'inset(' + cut.toFixed(1) + 'px 0 0 0)' : '';
      if (el.style.clipPath !== v) el.style.clipPath = v;
    });
    tucked = true;
  }
  new MutationObserver(tuckUnderHeader).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(function () { if (built) build(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  function frame(t) {
    if (!last) last = t;
    var dt = Math.min(0.1, (t - last) / 1000); last = t;
    if (unit) {
      var idle = (t - lastScroll) / 1000 - REST;                // seconds since the page stopped moving
      var e = idle <= 0 ? 0 : idle >= EASE ? 1 : (1 - Math.cos(Math.PI * idle / EASE)) / 2;
      offset = (offset + SPEED * e * dt) % unit;
      draw();
    }
    requestAnimationFrame(frame);
  }

  function follow() {
    if (!phone() || !built) return;
    if (Math.abs(logoRadius(7) - lastR) > 0.05) build();
  }

  function ready() {
    build();
    tuckUnderHeader();
    if (logo && 'ResizeObserver' in window) new ResizeObserver(follow).observe(logo);
    if (!reduce) requestAnimationFrame(frame);
  }
  var timer;
  window.addEventListener('resize', function () { tuckUnderHeader(); clearTimeout(timer); timer = setTimeout(build, 120); });
  if (document.fonts && document.fonts.load) {
    document.fonts.load('700 11px "Hoffman Sans Semi Squeezed"').then(ready, ready);
  } else ready();
})();
