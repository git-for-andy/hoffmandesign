/* Scroll prompt: a mouse outline, bottom centre of the screen. A wheel line slides down
   through it on a loop, growing in at the top and shrinking away at the bottom (from Andy's reference).
   On phones and touch screens the whole thing is flipped so the line travels upward, like a swipe.
   It sits above the word web, which passes underneath it. Fades away once the page is scrolled.
   Click to go to the work. */
(function () {
  'use strict';
  var btn = document.getElementById('scroll-prompt');
  if (!btn) return;
  var wheel = btn.querySelector('.sp-wheel');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var swipeQ = window.matchMedia('(max-width: 760px), (hover: none) and (pointer: coarse)');
  function setSwipe() { btn.classList.toggle('is-swipe', swipeQ.matches); }
  setSwipe();
  if (swipeQ.addEventListener) swipeQ.addEventListener('change', setSwipe); else if (swipeQ.addListener) swipeQ.addListener(setSwipe);

  // measured from the reference: the line is about a fifth of the mouse's height, travels at a steady speed
  // from just inside the top to just inside the bottom, then there's a short gap before the next one
  var TOP = 36, BOT = 146, LEN = 34;   // in the 0 0 100 170 drawing
  var LOOP = 1.7, MOVE = 0.8;          // seconds per loop; share of it spent travelling
  function draw(p) {
    var u = Math.min(1, p / MOVE);
    var head = TOP + (BOT - TOP + LEN) * u;                    // leading end, moving down
    var y2 = Math.min(BOT, head), y1 = Math.max(TOP, head - LEN);
    var on = p < MOVE && y2 > y1 + 0.5;
    wheel.setAttribute('y1', y1.toFixed(2));
    wheel.setAttribute('y2', y2.toFixed(2));
    wheel.style.visibility = on ? '' : 'hidden';
  }

  var t0 = performance.now(), raf = 0, gone = false;
  function frame(now) {
    raf = 0;
    if (gone || document.hidden) return;
    draw((((now - t0) / 1000) % LOOP) / LOOP);
    raf = requestAnimationFrame(frame);
  }
  function run() { if (!raf && !gone && !reduce) raf = requestAnimationFrame(frame); }

  if (reduce) { wheel.setAttribute('y1', '40'); wheel.setAttribute('y2', '74'); }
  else run();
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
