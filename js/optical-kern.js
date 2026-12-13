/* Optical kerning for the homepage headline.
   Browsers only offer the font's own (metrics) kerning. This does what "Optical" does in
   InDesign/Illustrator: it looks at the actual shapes of each pair of letters and spaces them so
   the white area between them is even, whatever the letters are.

   How: each letter is drawn once on a hidden canvas. For every pair in a word we measure the
   horizontal gap between the two shapes row by row (from cap height to the baseline), cap very
   open rows so they don't dominate, and average. Each pair is then nudged towards the average gap
   of plain pairs like "nn" and "oo". The result is applied as a small margin on each letter, so it
   works whatever the headline says (it can be edited in /admin), and the 3D glass shape, which
   copies each letter's position, follows it too. */
(function () {
  var S = 200;                 // measuring size in px
  var CLIP = 0.22;             // open rows count as at most this gap (em)
  var STRENGTH = 0.75;         // how far to move towards the even gap (1 = all the way)
  var LIMIT = 0.09;            // largest change for any pair (em)
  var cache = {};

  function profile(ch, font) {
    var key = font + '|' + ch;
    if (cache[key]) return cache[key];
    var c = document.createElement('canvas'), w = S * 2, h = S * 1.6;
    c.width = w; c.height = h;
    var x = c.getContext('2d', { willReadFrequently: true });
    x.font = font; x.textBaseline = 'alphabetic'; x.fillStyle = '#000';
    var base = Math.round(S * 1.2), x0 = Math.round(S * 0.4);
    x.fillText(ch, x0, base);
    var adv = x.measureText(ch).width;
    var data = x.getImageData(0, 0, w, h).data;
    var capTop = base - Math.round(x.measureText('H').actualBoundingBoxAscent);
    var left = [], right = [];
    for (var y = capTop; y <= base; y++) {
      var l = -1, r = -1;
      for (var i = 0; i < w; i++) if (data[(y * w + i) * 4 + 3] > 110) { if (l < 0) l = i; r = i; }
      left.push(l < 0 ? null : l - x0);              // space before the ink, from the letter's start
      right.push(r < 0 ? null : x0 + adv - (r + 1)); // space after the ink, to the letter's end
    }
    return (cache[key] = { left: left, right: right });
  }

  function gap(a, b, font) {
    var A = profile(a, font), B = profile(b, font), sum = 0, n = 0, clip = CLIP * S;
    for (var y = 0; y < A.right.length; y++) {
      var g = (A.right[y] === null || B.left[y] === null) ? clip : Math.min(clip, A.right[y] + B.left[y]);
      sum += g; n++;
    }
    return sum / n / S;   // in em
  }

  function kern(el) {
    if (!el || !window.CanvasRenderingContext2D) return;
    var st = getComputedStyle(el);
    var font = st.fontStyle + ' ' + st.fontWeight + ' ' + S + 'px ' + st.fontFamily;
    var target = (gap('n', 'n', font) + gap('o', 'o', font) + gap('n', 'o', font) + gap('o', 'n', font)) / 4;
    // rebuild from the plain text, keeping line breaks
    var lines = [], cur = '';
    Array.prototype.forEach.call(el.childNodes, function (n) {
      if (n.nodeName === 'BR') { lines.push(cur); cur = ''; } else cur += n.textContent;
    });
    lines.push(cur);
    el.setAttribute('aria-label', lines.join(' ').replace(/\s+/g, ' ').trim());
    el.innerHTML = lines.map(function (line) {
      var out = '', prev = null;
      for (var i = 0; i < line.length; i++) {
        var ch = line[i];
        if (/\s/.test(ch)) { out += ch === ' ' ? ' ' : ' '; prev = null; continue; }
        var m = 0;
        if (prev) m = Math.max(-LIMIT, Math.min(LIMIT, (target - gap(prev, ch, font)) * STRENGTH));
        out += '<span class="ok" aria-hidden="true"' + (m ? ' style="margin-left:' + m.toFixed(4) + 'em"' : '') + '>' +
          (ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch) + '</span>';
        prev = ch;
      }
      return out;
    }).join('<br>');
    el.style.fontKerning = 'none';   // the optical values replace the font's own pair kerning
    document.dispatchEvent(new CustomEvent('herotextchange'));
  }

  window.opticalKern = function (el) {
    var st = getComputedStyle(el);
    var f = st.fontWeight + ' 100px ' + st.fontFamily;
    if (document.fonts && document.fonts.load) document.fonts.load(f).then(function () { kern(el); }, function () { kern(el); });
    else kern(el);
  };
})();
