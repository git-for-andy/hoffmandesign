/* Scroll prompt: a black pill with a white dot, bottom centre of the screen.
   One loop follows Andy's six-stage sketch as a single continuous, slightly organic motion:
     1  short pill, white dot near the top
     2  the pill grows and starts to lean, the dot drops and greys
     3  the dot keeps sinking and dimming, the foot of the pill swells
     4  longer and softer, the dot darker
     5  the pill narrows at the waist, the dot almost gone, "SCROLL" starts to appear
     6  "SCROLL" fully white, the dot at 10% near the foot
   It holds briefly on 6, then springs back to 1 with a little bounce.
   The whole prompt floats gently. Fades away once the page is scrolled. Click to go to the work. */
(function () {
  'use strict';
  var btn = document.getElementById('scroll-prompt');
  if (!btn) return;
  var path = btn.querySelector('.sp-pill');
  var dot = btn.querySelector('.sp-dot');
  var word = btn.querySelector('.sp-word');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // on phones and touch screens the motion runs upward, like a swipe, instead of downward like a scroll
  var swipeQ = window.matchMedia('(max-width: 760px), (hover: none) and (pointer: coarse)');
  var swipe = swipeQ.matches;
  function setSwipe() { swipe = swipeQ.matches; btn.classList.toggle('is-swipe', swipe); }
  setSwipe();
  if (swipeQ.addEventListener) swipeQ.addEventListener('change', setSwipe); else if (swipeQ.addListener) swipeQ.addListener(setSwipe);

  // pill 100 units wide. tw/ww/bw: half-widths at top, waist, foot. lean: top shifts right.
  // cy/op: the dot. tx: opacity of the "SCROLL" word. Measured from the sketch.
  var S = [
    { h: 210, tw: 50, ww: 50, bw: 50, lean: 0,   cy: 50,  op: 1,    tx: 0 },     // 1
    { h: 228, tw: 49, ww: 49, bw: 50, lean: 0.6, cy: 114, op: 0.75, tx: 0 },     // 2
    { h: 246, tw: 46, ww: 46, bw: 50, lean: 1.2, cy: 199, op: 0.5,  tx: 0 },     // 3
    { h: 264, tw: 47, ww: 46, bw: 51, lean: 1.6, cy: 215, op: 0.2,  tx: 0 },     // 4
    { h: 282, tw: 46, ww: 44, bw: 52, lean: 2.2, cy: 236, op: 0.1,  tx: 0.16 },  // 5
    { h: 294, tw: 47, ww: 41, bw: 51, lean: 3.0, cy: 253, op: 0.1,  tx: 1 }      // 6
  ];
  var LOOP = 4.4;                 // seconds
  var DOWN0 = 0.04, DOWN1 = 0.66; // continuous journey 1 → 6
  var HOLD1 = 0.82;               // rest on 6 so "SCROLL" can be read
  var BACK1 = 0.97;               // springy return to 1

  function easeInOut(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  var SPRING_END = 1 - Math.exp(-6) * Math.cos(8);
  function spring(x) { x = Math.max(0, Math.min(1, x)); return (1 - Math.exp(-6 * x) * Math.cos(8 * x)) / SPRING_END; }
  function mix(a, b, t) { var o = {}; for (var k in a) o[k] = a[k] + (b[k] - a[k]) * t; return o; }
  function cr(p0, p1, p2, p3, t) {
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  }
  // smooth curve through all six states, so every value blends continuously
  function through(u) {
    var n = S.length - 1, x = Math.max(0, Math.min(1, u)) * n;
    var i = Math.min(n - 1, Math.floor(x)), f = x - i, o = {};
    var a = S[Math.max(i - 1, 0)], b = S[i], c = S[i + 1], d = S[Math.min(i + 2, n)];
    for (var k in b) o[k] = cr(a[k], b[k], c[k], d[k], f);
    return o;
  }

  function stateAt(p, t) {
    var s;
    if (p < DOWN0) s = mix(S[0], S[0], 0);
    else if (p < DOWN1) {
      var u = easeInOut((p - DOWN0) / (DOWN1 - DOWN0));
      s = through(u);
      // organic: the sides breathe a little while it moves, strongest mid-journey
      var amt = Math.sin(u * Math.PI);
      s.ww += Math.sin(t * 7.0) * 1.4 * amt;
      s.bw += Math.sin(t * 5.3 + 1.1) * 0.9 * amt;
      s.lean += Math.sin(t * 3.1) * 0.8 * amt;
    } else if (p < HOLD1) {
      s = mix(S[5], S[5], 0);
      var settle = (p - DOWN1) / (HOLD1 - DOWN1);
      s.ww += Math.sin(t * 7.0) * 1.0 * (1 - settle);
    } else if (p < BACK1) {
      var k = spring((p - HOLD1) / (BACK1 - HOLD1));
      s = mix(S[5], S[0], k);
      s.cy = 50;                                      // the dot reappears at the top
      s.op = 0.1 + 0.9 * Math.min(1, k);
      s.tx = Math.max(0, 1 - k * 2.2);                // "SCROLL" clears quickly
    } else s = mix(S[0], S[0], 0);
    s.cy = Math.max(50, s.cy);
    return s;
  }

  function draw(s) {
    var x = 50, xt = 50 + s.lean, tw = s.tw, bw = s.bw, ww = s.ww, h = s.h;
    var top = tw, foot = h - bw, L = foot - top, xm = (x + xt) / 2;
    var d =
      'M' + (xt - tw) + ' ' + top +
      'A' + tw + ' ' + tw + ' 0 0 1 ' + (xt + tw) + ' ' + top +
      'C' + (xm + ww) + ' ' + (top + L * 0.45) + ' ' + (x + ww + (bw - ww) * 0.3) + ' ' + (top + L * 0.78) + ' ' + (x + bw) + ' ' + foot +
      'A' + bw + ' ' + (bw * 1.04) + ' 0 0 1 ' + (x - bw) + ' ' + foot +
      'C' + (x - ww - (bw - ww) * 0.3) + ' ' + (top + L * 0.78) + ' ' + (xm - ww) + ' ' + (top + L * 0.45) + ' ' + (xt - tw) + ' ' + top + 'Z';
    path.setAttribute('d', d);
    dot.setAttribute('cx', (50 + s.lean * (1 - s.cy / h)).toFixed(2));
    dot.setAttribute('cy', s.cy.toFixed(2));
    dot.setAttribute('opacity', Math.max(0.1, Math.min(1, s.op)).toFixed(3));
    if (word) {
      word.setAttribute('opacity', Math.max(0, Math.min(1, s.tx)).toFixed(3));
      // when the whole prompt is flipped for swipe, flip the word back so it still reads the right way up
      word.setAttribute('transform', swipe
        ? 'translate(' + (35.7 + s.lean * 0.7).toFixed(2) + ' 200) scale(1.494 -1.494)'
        : 'translate(' + (35.7 + s.lean * 0.7).toFixed(2) + ' 29) scale(1.494)');
    }
  }

  // only animates while it's showing (near the top of the page); once scrolled away it stops
  var t0 = performance.now(), raf = 0, gone = false;
  function frame(now) {
    raf = 0;
    if (gone || document.hidden) return;
    var t = (now - t0) / 1000;
    draw(stateAt((t % LOOP) / LOOP, t));
    btn.style.transform = 'translate(-50%, ' + (Math.sin(t * 1.6) * 5).toFixed(2) + 'px)';   // gentle hover
    raf = requestAnimationFrame(frame);
  }
  function run() { if (!raf && !gone && !reduce) raf = requestAnimationFrame(frame); }

  if (reduce) { var still = mix(S[5], S[5], 0); still.op = 0.1; draw(still); }
  else { draw(S[0]); run(); }
  document.addEventListener('visibilitychange', run);

  function onScroll() {
    gone = window.scrollY > 60;
    btn.classList.toggle('is-gone', gone);
    if (!gone) run();
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  btn.addEventListener('click', function () {
    if (window.openSection) window.openSection('work');
    var work = document.getElementById('work');
    if (work) work.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  });
})();
