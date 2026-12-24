/* Short silent clips in the project galleries: they load just before they come onto the screen, play while they're
   visible and rest when they aren't. Click (or press Space) to pause. With reduced motion on, or if the phone
   blocks autoplay (low power mode), the clip waits with ordinary play controls instead. */
(function () {
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function play(v) { var p = v.play(); if (p) p.catch(function (e) { if (e.name === 'NotAllowedError') v.controls = true; }); }
  window.hdClips = function (root) {
    var clips = [].slice.call(root.querySelectorAll('video.clip'));
    if (!clips.length) return;
    clips.forEach(function (v) {
      v.muted = true;
      if (still || !window.IntersectionObserver) { v.controls = true; v.preload = 'metadata'; return; }
      v.tabIndex = 0;
      function toggle() { if (v.controls) return; v._held = !v.paused; if (v._held) v.pause(); else play(v); }
      v.addEventListener('click', toggle);
      v.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); } });
    });
    if (still || !window.IntersectionObserver) return;
    var near = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.preload = 'auto'; near.unobserve(e.target); } }); }, { rootMargin: '400px 0px' });
    var seen = new IntersectionObserver(function (es) { es.forEach(function (e) { var v = e.target; if (!e.isIntersecting) v.pause(); else if (!v._held && !v.controls) play(v); }); }, { threshold: .15 });
    clips.forEach(function (v) { near.observe(v); seen.observe(v); });
  };
  window.hdClips(document);
})();
