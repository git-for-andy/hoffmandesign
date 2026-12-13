/* Border text: a line of tiny text that runs slowly round the edge of the screen,
   "HOFFMAN DESIGN + HOFFMAN DESIGN + …", in Hoffman Sans Semi Squeezed Bold.

   It is one SVG fixed over the page (it never catches clicks). The text sits on a rounded
   rectangle just inside the screen edge. On phones the corners follow the circle in the logo:
   each corner is a quarter circle with the same centre as the logo's circle, so the text wraps
   round the H at top left and the other three corners match it.

   To loop without a jump, the text is scaled a hair so a whole number of repeats fits the
   border exactly, and the path goes round twice so the text can slide along it seamlessly. */
(function () {
  var WORDS = 'HOFFMAN\u00a0DESIGN\u00a0+\u00a0';   // non-breaking spaces so the last one isn't dropped
  var WHOLE = true;                     // draft: the border runs round the whole page (scrolls away) instead of the screen
  var SPEED = 16;                       // px per second
  var SCROLL = 1;                       // while scrolling, the text moves 1px along the border per 1px scrolled (back when scrolling up)
  var REST = 0.15, EASE = 0.6;          // after scrolling stops: wait 0.15s, then ease back to SPEED over 0.6s
  var NS = 'http://www.w3.org/2000/svg';
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Its own styles, so it works on pages that don't load site.css (project pages, Terms).
     Footer floaters drift over it; while the phone menu is open they drop back under the menu. */
  var css = document.createElement('style');
  css.textContent =
    '.border-text{position:fixed;left:0;top:0;z-index:2147483001;pointer-events:none;overflow:visible}' +
    ".border-text text{fill:var(--brand,#625EFF);font-family:'Hoffman Sans Semi Squeezed','Hoffman Sans',sans-serif;font-weight:700;text-transform:uppercase}" +
    '@media print{.border-text{display:none}}' +
    '#hoffman-footer #hoffman-footer-canvas{z-index:2147483002}' +
    '#hoffman-footer #social-link-ig,#hoffman-footer #social-link-fb{z-index:2147483003}' +
    '#hoffman-footer .hf-content{z-index:2147483004}' +
    'html.menu-open #hoffman-footer #hoffman-footer-canvas,html.menu-open #hoffman-footer #social-link-ig,html.menu-open #hoffman-footer #social-link-fb,html.menu-open #hoffman-footer .hf-content{z-index:auto}' +
    '.scroll-progress{display:none!important}' +
    (WHOLE ? 'body{position:relative}.border-text{position:absolute}' : '');   // anchored to the page itself, whichever element scrolls it
  document.head.appendChild(css);

  var svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'border-text');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  var path = document.createElementNS(NS, 'path');
  path.setAttribute('id', 'border-text-path');
  path.setAttribute('fill', 'none');
  var text = document.createElementNS(NS, 'text');
  var tp = document.createElementNS(NS, 'textPath');
  tp.setAttribute('href', '#border-text-path');
  tp.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', '#border-text-path');
  text.appendChild(tp);
  svg.appendChild(path);
  svg.appendChild(text);
  document.body.appendChild(svg);

  var unit = 0, offset = 0, last = 0, perim = 0;

  function phone() { return window.matchMedia('(max-width: 760px)').matches; }

  // Phones: each corner is concentric with the logo's circle (centre = the circle's centre),
  // measured live so it follows the logo as it shrinks on scroll, frame by frame.
  var logo = document.querySelector('.site-header hoffman-logo'), lastR = 0;
  function logoRadius(d) {
    var b = logo && logo.getBoundingClientRect();
    if (!b || !b.height) return 22;
    var cx = b.left + b.height / 2, cy = b.top + b.height / 2;   // the circle sits at the left of the logo
    return Math.max(12, (cx + cy) / 2 - d);
  }
  function follow() {
    if (WHOLE || !phone()) return;   // whole-page border: the corner is set once, from the logo at the top of the page
    if (Math.abs(logoRadius(7) - lastR) > 0.05) build();
  }
  if (logo && 'ResizeObserver' in window) new ResizeObserver(follow).observe(logo);
  window.addEventListener('scroll', follow, { passive: true });

  var topR = 0;
  function pageSize() {
    svg.setAttribute('height', 0);                 // so the border itself doesn't stretch the page
    var de = document.documentElement, b = document.body;
    return [b.clientWidth || de.clientWidth, Math.max(de.scrollHeight, b.scrollHeight, window.innerHeight)];
  }
  function build() {
    var w = window.innerWidth, h = window.innerHeight;
    if (WHOLE) { var ps = pageSize(); w = ps[0]; h = ps[1]; }
    var fs = phone() ? 9 : 11;                  // tiny text
    var d = phone() ? 7 : 9;                    // distance of the text's centre line from the edge
    var r = phone() ? logoRadius(d) : 22;      // desktop corners: slightly rounded
    if (WHOLE && phone()) { if (!topR || pageY() < 5) topR = logoRadius(d); r = topR; }
    lastR = r;
    r = Math.min(r, (w - 2 * d) / 2, (h - 2 * d) / 2);
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    svg.setAttribute('width', w); svg.setAttribute('height', h);
    text.setAttribute('font-size', fs);
    text.setAttribute('dy', (fs * 0.36).toFixed(2));   // centre the capitals on the line
    // clockwise from the middle of the top edge
    var L = d, T = d, R = w - d, B = h - d, mx = w / 2;
    var lap =
      ' H' + (R - r) + ' A' + r + ' ' + r + ' 0 0 1 ' + R + ' ' + (T + r) +
      ' V' + (B - r) + ' A' + r + ' ' + r + ' 0 0 1 ' + (R - r) + ' ' + B +
      ' H' + (L + r) + ' A' + r + ' ' + r + ' 0 0 1 ' + L + ' ' + (B - r) +
      ' V' + (T + r) + ' A' + r + ' ' + r + ' 0 0 1 ' + (L + r) + ' ' + T + ' H' + mx;
    // measure one lap, then draw the path as two laps: the text is exactly one lap long and slides
    // along it, so wherever it starts, its end meets its beginning with no gap and no overlap
    path.setAttribute('d', 'M' + mx + ' ' + T + lap);
    perim = path.getTotalLength();
    path.setAttribute('d', 'M' + mx + ' ' + T + lap + lap);
    // measure one repeat, then scale the text a hair (under 3%) so a whole number of repeats fills one lap
    text.removeAttribute('textLength');
    tp.textContent = WORDS;
    var u = text.getComputedTextLength();
    var k = Math.max(1, Math.round(perim / u));
    var fs2 = fs * (perim / k) / u;
    text.setAttribute('font-size', fs2.toFixed(4));
    text.setAttribute('dy', (fs2 * 0.36).toFixed(2));
    tp.textContent = new Array(k + 1).join(WORDS);
    var frac = unit ? (offset % unit) / unit : 0;
    unit = perim / k;
    offset = frac * unit;
    // and pin the total length to exactly one lap, so the join has no gap from rounding
    text.setAttribute('textLength', perim.toFixed(3));
    text.setAttribute('lengthAdjust', 'spacing');
    place();
  }

  // the text moves anticlockwise (leftwards along the top), one repeat per cycle
  function place() { var o = ((offset % unit) + unit) % unit; tp.setAttribute('startOffset', (unit - o).toFixed(2)); }

  /* Scrolling or swiping drives the text directly, forwards or backwards with the page;
     once the page stops moving (finger lifted and any glide finished) it eases back to its own pace. */
  function pageY() { return Math.max(window.scrollY || 0, document.documentElement.scrollTop || 0, document.body.scrollTop || 0); }
  var lastY = pageY(), lastScroll = -1e9;
  function onScroll() {
    var y = pageY(), dy = y - lastY; lastY = y;
    if (!unit || reduce || !dy) return;
    offset += dy * SCROLL; lastScroll = performance.now();
    place();
  }
  document.addEventListener('scroll', onScroll, { passive: true, capture: true });   // capture: also hears a scrolling body

  /* Footer floaters sit above the border text but must stay under the phone's black header bar.
     The bar is opaque, so trimming them at its bottom edge looks exactly like passing underneath it,
     and the trimmed part can't catch taps meant for the menu button. */
  var header = document.querySelector('.site-header');
  var floaters = ['hoffman-footer-canvas', 'social-link-ig', 'social-link-fb'].map(function (id) { return document.getElementById(id); })
    .concat([document.querySelector('#hoffman-footer .hf-content')]).filter(Boolean);
  function tuckUnderHeader() {
    var hb = phone() && header && !document.documentElement.classList.contains('menu-open') ? header.getBoundingClientRect().bottom : -1;
    floaters.forEach(function (el) {
      var cut = hb < 0 ? 0 : hb - el.getBoundingClientRect().top;
      var v = cut > 0 ? 'inset(' + cut.toFixed(1) + 'px 0 0 0)' : '';
      if (el.style.clipPath !== v) el.style.clipPath = v;
    });
  }

  function frame(t) {
    if (!last) last = t;
    var dt = Math.min(0.1, (t - last) / 1000); last = t;
    follow();
    tuckUnderHeader();
    if (unit) {
      var idle = (t - lastScroll) / 1000 - REST;                // seconds since the page stopped moving
      var k = idle <= 0 ? 0 : idle >= EASE ? 1 : (1 - Math.cos(Math.PI * idle / EASE)) / 2;
      offset = (offset + SPEED * k * dt) % unit;
      place();
    }
    requestAnimationFrame(frame);
  }

  function ready() {
    build();
    if (!reduce) requestAnimationFrame(frame);
    else { tuckUnderHeader(); addEventListener('scroll', tuckUnderHeader, { passive: true }); addEventListener('resize', tuckUnderHeader); }
  }
  var timer;
  window.addEventListener('resize', function () { clearTimeout(timer); timer = setTimeout(build, 120); });
  // whole-page border: redraw when the page grows or shrinks (sections opening, images loading)
  if (WHOLE && 'ResizeObserver' in window) {
    var lastPH = 0;
    var ro = new ResizeObserver(function () {
      var ph = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
      if (Math.abs(ph - lastPH) < 1) return; lastPH = ph;
      clearTimeout(timer); timer = setTimeout(build, 150);
    });
    // watch the page and each of its main parts: where the body itself scrolls, its own size never changes
    ro.observe(document.body);
    Array.prototype.forEach.call(document.body.children, function (el) { if (el !== svg) ro.observe(el); });
  }
  if (document.fonts && document.fonts.load) {
    document.fonts.load('700 11px "Hoffman Sans Semi Squeezed"').then(ready, ready);
  } else ready();
})();
