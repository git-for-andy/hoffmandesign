/* Desktop menu: each word (and the Dark/Light switch) checks what is behind it and
   turns white over dark areas, black over light ones. Works the same in both themes. */
(function () {
  var nav = document.querySelector('.site-nav');
  if (!nav) return;
  var items = [].slice.call(nav.querySelectorAll('a, .theme-toggle'));
  var queued = false;

  function rgba(c) {
    var m = c && c.match(/[\d.]+/g);
    if (!m) return null;
    if (/^color\(/.test(c)) return { r: m[0] * 255, g: m[1] * 255, b: m[2] * 255, a: m.length > 3 ? +m[3] : 1 };   // mixed colours come as 0 to 1
    return { r: +m[0], g: +m[1], b: +m[2], a: m.length > 3 ? +m[3] : 1 };
  }
  function lum(c) { return (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255; }

  // the Work page's photos: each is read once at a tiny size, cropped as it's shown, then looked up
  function photoGrey(img, x, y) {
    var N = 16, M = 22, r = img.getBoundingClientRect();
    if (!img.complete || !img.naturalWidth) return null;
    if (img._greySrc !== img.currentSrc) {
      img._greySrc = img.currentSrc; img._grey = [];
      try {
        var c = document.createElement('canvas'), g = c.getContext('2d'), k = Math.min(img.naturalWidth / r.width, img.naturalHeight / r.height);
        c.width = N; c.height = M; g.imageSmoothingQuality = 'high';
        g.drawImage(img, (img.naturalWidth - r.width * k) / 2, (img.naturalHeight - r.height * k) / 2, r.width * k, r.height * k, 0, 0, N, M);
        var d = g.getImageData(0, 0, N, M).data;
        for (var i = 0; i < d.length; i += 4) img._grey.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
      } catch (e) {}
    }
    var col = Math.floor((x - r.left) / r.width * N), row = Math.floor((y - r.top) / r.height * M);
    return img._grey[Math.max(0, Math.min(M - 1, row)) * N + Math.max(0, Math.min(N - 1, col))];
  }

  // the first solid background under a point, skipping the menu itself and pictures
  function behind(x, y) {
    var els = document.elementsFromPoint(x, y);
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.closest('.site-header')) continue;
      // the homepage photo (js/reel-home.js): how light the picture is right there, unless it has faded away
      var reel = window.reelHome && el.closest('.rl-photo');
      if (reel) {
        if (+getComputedStyle(reel).opacity < .5) continue;
        var v = window.reelHome.greyAt(x, y);
        if (v != null) return { r: v, g: v, b: v, a: 1 };
      }
      var tag = el.tagName;
      if (el.classList.contains('wk-photo')) {
        var w = photoGrey(el.firstElementChild, x, y);
        if (w != null) return { r: w, g: w, b: w, a: 1 };
      }
      if (tag === 'IMG' || tag === 'CANVAS' || tag === 'VIDEO' || tag === 'svg' || tag === 'HTML') continue;
      var c = rgba(getComputedStyle(el).backgroundColor);
      if (c && c.a > 0.5) return c;
    }
    return rgba(getComputedStyle(document.body).backgroundColor);
  }

  // over the footer's floating shapes the whole header inverts whatever is behind it, letter by letter (css: over-footer)
  var header = document.querySelector('.site-header'), foot = document.getElementById('hoffman-footer-canvas');
  function overFooter() {
    var clear = /, 0\)$|transparent/.test(getComputedStyle(header).backgroundColor);
    return document.documentElement.classList.toggle('over-footer', !!foot && clear && foot.getBoundingClientRect().top < header.getBoundingClientRect().bottom);
  }

  function check() {
    queued = false;
    if (overFooter() || getComputedStyle(nav).display === 'none') return;   // phones use the black header bar instead
    items.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (!r.width) return;
      var sum = 0, y = r.top + r.height / 2;
      [.15, .5, .85].forEach(function (f) { var c = behind(r.left + r.width * f, y); sum += c ? lum(c) : 1; });   // start, middle and end of the word
      var dark = sum / 3 < 0.5;
      el.classList.toggle('on-dark', dark);
      el.classList.toggle('on-light', !dark);
    });
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(check); } }

  window.navContrast = queue;   // reel-home.js calls this as its photos change under the menu
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  document.addEventListener('click', function () { setTimeout(queue, 50); setTimeout(queue, 700); });   // sections opening, theme switch
  new MutationObserver(queue).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if (document.readyState === 'complete') queue(); else addEventListener('load', queue);
  queue();
})();
