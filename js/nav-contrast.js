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
      if (tag === 'IMG' || tag === 'CANVAS' || tag === 'VIDEO' || tag === 'svg' || tag === 'HTML') continue;
      var c = rgba(getComputedStyle(el).backgroundColor);
      if (c && c.a > 0.5) return c;
    }
    return rgba(getComputedStyle(document.body).backgroundColor);
  }

  function check() {
    queued = false;
    if (getComputedStyle(nav).display === 'none') return;   // phones use the black header bar instead
    items.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (!r.width) return;
      var c = behind(r.left + r.width / 2, r.top + r.height / 2);
      var dark = c ? lum(c) < 0.5 : false;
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
