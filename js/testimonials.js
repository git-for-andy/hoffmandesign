/* Kind words (testimonials). Content and the chosen layout come from content/testimonials.json,
   which is edited at /admin on the "Kind words" tab. Layouts: a = big quote,
   b = speech bubbles, c = ticker. window.setTestimonialStyle('a'|'b'|'c') switches on the fly. */
(function () {
  'use strict';
  var root = document.getElementById('tm');
  if (!root) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var data = null, style = 'a', cleanup = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  // **words** become a purple highlight; a blank line starts a new paragraph
  function rich(s) {
    return esc(s).replace(/\*\*(.+?)\*\*/g, '<em class="hl">$1</em>')
      .replace(/\s*\n\s*\n\s*/g, '<span class="tm-pb"></span>').replace(/\s*\n\s*/g, ' ');
  }
  function plain(s) { return String(s || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim(); }
  function initials(n) {
    var w = String(n || '').replace(/&/g, ' ').split(/\s+/).filter(Boolean);
    return ((w[0] || '?').charAt(0) + (w.length > 1 ? w[w.length - 1].charAt(0) : '')).toUpperCase();
  }
  function link(t) {
    if (!t.project) return '';
    var p = (window.PROJECTS || []).find(function (x) { return x.slug === t.project; });
    return p ? '<a class="tm-link" href="#' + esc(p.slug) + '">See the project</a>' : '';
  }
  // if any quote is long, every quote steps down to the smaller size, so they all match
  var anyLong = false;
  function isLong() { return anyLong; }
  function sample(t) { return t.sample ? '<span class="tm-sample">Sample quote</span>' : ''; }
  var ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ARROW_L = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function sectionOpen() { var s = root.closest('section'); return !s || s.classList.contains('is-open'); }

  /* ---------- a: Big quote ---------- */
  function bigQuote(items) {
    // how long each quote stays up, set in the editor (0 to 30 seconds; 0 = it only moves when the arrows are used)
    var secs = Number(data.seconds); if (!isFinite(secs) || data.seconds === '' || data.seconds == null) secs = 15;
    var HOLD = Math.max(0, Math.min(30, secs)) * 1000, auto = HOLD > 0 && !reduce;
    var i = 0, paused = false, poll = 0, io = null;
    root.innerHTML = '<div class="tm-a">' +
      (data.intro ? '<p class="tm-intro">' + esc(data.intro) + '</p>' : '') +
      '<div class="tm-a-stage"><span class="tm-a-mark" aria-hidden="true">“</span>' +
      '<div class="tm-a-bar"><button class="tm-arrow prev" type="button" aria-label="Previous quote">' + ARROW_L + '</button>' +
      '<span class="tm-count"></span><button class="tm-arrow next" type="button" aria-label="Next quote">' + ARROW + '</button>' +
      (auto ? '<span class="tm-a-time" aria-hidden="true"><i></i></span>' : '') + '</div>' +
      '<div aria-live="polite"><blockquote class="tm-a-quote"></blockquote><div class="tm-a-who"></div></div></div></div>';
    var stage = root.querySelector('.tm-a-stage'), q = root.querySelector('.tm-a-quote'), who = root.querySelector('.tm-a-who');
    var count = root.querySelector('.tm-count'), time = root.querySelector('.tm-a-time'), bar = time && time.querySelector('i');
    if (time) time.style.setProperty('--hold', HOLD + 'ms');

    function words(html) {
      // wrap each word so it can rise in on its own beat; highlighted words keep their colour
      // pieces with no space between them (a highlight and the full stop after it) stay together on one line
      var box = document.createElement('div'); box.innerHTML = html; var n = 0, out = '', run = [];
      var close = function () { if (run.length) out += run.length > 1 ? '<span class="w-run" style="display:inline-block;white-space:nowrap">' + run.join('') + '</span>' : run[0]; run = []; };
      Array.prototype.forEach.call(box.childNodes, function (node) {
        if (node.nodeType === 1 && node.classList.contains('tm-pb')) { close(); out += '<span class="tm-pb"></span>'; return; }
        var isHl = node.nodeType === 1, text = node.textContent;
        text.split(/(\s+)/).forEach(function (w) {
          if (!w) return;
          if (/^\s+$/.test(w)) { close(); out += ' '; return; }
          var span = '<span class="w" style="transition-delay:' + (n++ * 28) + 'ms">' + esc(w) + '</span>';
          run.push(isHl ? '<em class="hl">' + span + '</em>' : span);
        });
      });
      close();
      return out;
    }
    function show(n, instant) {
      i = (n + items.length) % items.length;
      var t = items[i];
      var put = function () {
        // the section's height glides to the new quote's height instead of jumping, so nothing below it lurches mid-scroll
        var h0 = instant || reduce ? 0 : stage.offsetHeight;
        q.innerHTML = words(rich(t.quote)); q.className = 'tm-a-quote' + (isLong(t) ? ' is-long' : '');
        who.innerHTML = '<span class="tm-name">' + esc(t.name) + '</span>' + (t.business ? '<span class="tm-biz">' + esc(t.business) + '</span>' : '') + link(t) + sample(t);
        who.classList.remove('is-out');
        count.textContent = String(i + 1).padStart(2, '0') + ' / ' + String(items.length).padStart(2, '0');
        void q.offsetWidth; q.classList.add('is-in');
        if (h0) {
          stage.style.height = ''; var h1 = stage.offsetHeight;
          if (Math.abs(h1 - h0) > 2) {
            stage.style.height = h0 + 'px'; stage.style.clipPath = 'inset(-300px -100vw 0 -100vw)';   // trims the bottom only: the quote mark and arrows stick out above the top
            void stage.offsetHeight;
            stage.style.transition = 'height .6s cubic-bezier(.4, 0, .2, 1)'; stage.style.height = h1 + 'px';
            clearTimeout(stage._hT);
            stage._hT = setTimeout(function () { stage.style.height = ''; stage.style.clipPath = ''; stage.style.transition = ''; }, 650);
          }
        }
      };
      if (instant || reduce) { put(); if (reduce) q.classList.add('is-in'); }
      else { q.classList.add('is-out'); who.classList.add('is-out'); setTimeout(put, 320); }
      if (bar) { bar.classList.remove('is-run'); void bar.offsetWidth; bar.classList.add('is-run'); }   // the bar starts filling again
    }
    // The timer bar is a CSS animation, so it fills smoothly even while the rest of the page is busy;
    // when it finishes, the next quote comes in. It rests while the quotes are off screen, the section is closed,
    // the tab is hidden, or someone is reading (pointer over the quote, or keyboard focus inside).
    var onScreen = true;
    function state() {
      if (!time) return;
      var run = onScreen && !paused && !document.hidden && sectionOpen();
      time.classList.toggle('is-paused', !run);
    }
    var lastScroll = 0;
    addEventListener('scroll', function () { lastScroll = Date.now(); }, { passive: true });
    addEventListener('touchmove', function () { lastScroll = Date.now(); }, { passive: true });
    function autoNext() {   // never change the quote (and its height) while the page is moving under a finger
      if (Date.now() - lastScroll < 900) { setTimeout(autoNext, 300); return; }
      show(i + 1);
    }
    if (bar) bar.addEventListener('animationend', autoNext);
    if (auto && 'IntersectionObserver' in window) { io = new IntersectionObserver(function (e) { onScreen = e[e.length - 1].isIntersecting; state(); }); io.observe(root); }
    if (auto) poll = setInterval(state, 300);   // picks up the section opening or closing
    root.querySelector('.prev').addEventListener('click', function () { show(i - 1); });
    root.querySelector('.next').addEventListener('click', function () { show(i + 1); });
    var reading = root.querySelector('[aria-live]');
    reading.addEventListener('mouseenter', function () { paused = true; state(); });
    reading.addEventListener('mouseleave', function () { paused = false; state(); });
    // only keyboard focus pauses it; clicking an arrow just moves on and keeps the timer going
    root.addEventListener('focusin', function (e) { var fv = false; try { fv = e.target.matches(':focus-visible'); } catch (er) {} if (fv) { paused = true; state(); } });
    root.addEventListener('focusout', function () { paused = false; state(); });
    document.addEventListener('visibilitychange', state);
    // swipe on phones
    var sx = null;
    stage.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
    stage.addEventListener('touchend', function (e) {
      if (sx == null) return; var dx = e.changedTouches[0].clientX - sx; sx = null;
      if (Math.abs(dx) > 40) show(i + (dx < 0 ? 1 : -1));
    });
    show(0, true);
    state();
    // the quote area grows and shrinks with each quote (the arrows sit up beside the quote mark, so nothing below needs to stay put)
    return function () { clearInterval(poll); if (io) io.disconnect(); document.removeEventListener('visibilitychange', state); };
  }

  /* ---------- b: Speech bubbles ---------- */
  function bubbles(items) {
    // a gentle scatter, the same every visit, like the project fans
    var R = [-3.2, 2.4, -1.6, 2.8, -2.4, 1.8], Y = [0, 46, 14, 30, 0, 52];
    root.innerHTML = (data.intro ? '<p class="tm-intro">' + esc(data.intro) + '</p>' : '') +
      '<div class="tm-b' + (items.length < 3 ? ' is-few' : '') + '" tabindex="-1">' + items.map(function (t, k) {
        return '<figure class="tm-b-item' + (k % 3 === 1 ? ' is-purple' : '') + (isLong(t) ? ' is-long' : '') + '" style="--r:' + R[k % R.length] + 'deg;--y:' + Y[k % Y.length] + 'px"><div class="tm-b-move">' +
          '<blockquote class="tm-b-bubble">' + rich(t.quote) + '</blockquote>' +
          '<figcaption class="tm-b-who"><span class="tm-b-face" aria-hidden="true">' + esc(initials(t.name)) + '</span>' +
          '<span class="tm-b-txt"><b>' + esc(t.name) + '</b>' + (t.business ? '<span>' + esc(t.business) + '</span>' : '') + '</span>' + sample(t) + '</figcaption>' +
          (link(t) ? '<div style="padding-left:clamp(14px,1.4vw,24px)">' + link(t) + '</div>' : '') +
          '</div></figure>';
      }).join('') + '</div>' +
      '<div class="tm-b-nav"><button class="tm-arrow prev" type="button" aria-label="Previous quote">' + ARROW_L + '</button><button class="tm-arrow next" type="button" aria-label="Next quote">' + ARROW + '</button></div>';
    var row = root.querySelector('.tm-b'), cards = root.querySelectorAll('.tm-b-item');
    // tap a bubble to bring it to the front
    row.addEventListener('click', function (e) {
      var it = e.target.closest('.tm-b-item'); if (!it || e.target.closest('a')) return;
      Array.prototype.forEach.call(cards, function (c) { c.classList.toggle('is-front', c === it && !c.classList.contains('is-front')); });
    });
    // phones: arrows scroll the row one bubble at a time
    function step(d) {
      var mid = row.scrollLeft + row.clientWidth / 2, best = 0, bd = 1e9;
      Array.prototype.forEach.call(cards, function (c, k) { var cm = c.offsetLeft + c.offsetWidth / 2, dd = Math.abs(cm - mid); if (dd < bd) { bd = dd; best = k; } });
      var next = cards[Math.max(0, Math.min(cards.length - 1, best + d))];
      row.scrollTo({ left: next.offsetLeft - (row.clientWidth - next.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' });
    }
    root.querySelector('.tm-b-nav .prev').addEventListener('click', function () { step(-1); });
    root.querySelector('.tm-b-nav .next').addEventListener('click', function () { step(1); });
    row.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });
    return null;
  }

  /* ---------- c: Ticker ---------- */
  function ticker(items) {
    var half = Math.ceil(items.length / 2);
    var rowA = items.slice(0, half), rowB = items.slice(half).concat(items.slice(0, Math.max(0, half - (items.length - half))));
    function chips(list, offset, hidden) {
      return list.map(function (t) {
        var k = items.indexOf(t);
        return '<button class="tm-c-chip" type="button" data-k="' + k + '"' + (hidden ? ' tabindex="-1"' : '') + '>' +
          '<span class="pt">“' + esc(plain(t.short || t.quote)) + '”</span><span class="who" aria-hidden="true">' + esc(initials(t.name)) + '</span></button>';
      }).join('');
    }
    function row(list, cls, dur) {
      // the row is doubled so it loops without a seam; the copy is hidden from screen readers
      var once = chips(list, 0, false), twice = chips(list, 0, true);
      // short lists are repeated so a row is always wider than the screen
      var reps = Math.max(1, Math.ceil(6 / list.length));
      var a = '', b = '';
      for (var r = 0; r < reps; r++) { a += r ? twice : once; b += twice; }
      return '<div class="tm-c-row ' + cls + '" style="--dur:' + dur + 's">' + a + '<span style="display:contents" aria-hidden="true">' + b + '</span></div>';
    }
    root.innerHTML = '<div class="tm-c">' + (data.intro ? '<p class="tm-intro">' + esc(data.intro) + '</p>' : '') +
      '<div class="tm-c-rows">' + row(rowA, '', 70) + row(rowB, 'rev', 80) + '</div>' +
      '<div class="tm-c-detail" aria-live="polite"><div><blockquote></blockquote><div class="tm-c-who"></div></div><span class="tm-c-big" aria-hidden="true">“</span></div></div>';
    var detail = root.querySelector('.tm-c-detail');
    function show(k) {
      var t = items[k];
      var bq = detail.querySelector('blockquote'); bq.innerHTML = rich(t.quote); bq.classList.toggle('is-long', isLong(t));
      detail.querySelector('.tm-c-who').innerHTML = '<span class="tm-name">' + esc(t.name) + '</span>' + (t.business ? '<span class="tm-biz">' + esc(t.business) + '</span>' : '') + link(t) + sample(t);
      Array.prototype.forEach.call(root.querySelectorAll('.tm-c-chip'), function (c) { c.classList.toggle('is-on', +c.dataset.k === k); });
      detail.classList.remove('is-swap'); void detail.offsetWidth; detail.classList.add('is-swap');
    }
    root.querySelector('.tm-c-rows').addEventListener('click', function (e) { var c = e.target.closest('.tm-c-chip'); if (c) show(+c.dataset.k); });
    show(0);
    return null;
  }

  var LAYOUTS = { a: bigQuote, b: bubbles, c: ticker };
  function render() {
    if (cleanup) { cleanup(); cleanup = null; }
    var items = (data && data.items || []).filter(function (t) { return t && t.quote && t.name; });
    var section = root.closest('section');
    if (!items.length) { if (section) section.hidden = true; return; }
    anyLong = items.some(function (t) { return plain(t.quote).length > 200; });
    if (section) { section.hidden = false; section.setAttribute('data-style', style); }
    var title = document.querySelector('#kind-title .sh-text');
    if (title && data.title) title.textContent = data.title;
    cleanup = (LAYOUTS[style] || bigQuote)(items) || null;
  }
  window.setTestimonialStyle = function (s) { if (LAYOUTS[s]) { style = s; render(); } };

  (window.whenContent || function (f) { f(); })(function () {
    data = window.TESTIMONIALS || { items: [] };
    style = LAYOUTS[data.style] ? data.style : 'a';
    render();
  });
})();
