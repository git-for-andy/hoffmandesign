/* Light / dark switch.
   - Everyone starts in light mode; a visitor's own choice is remembered on that device.
   - Switching cross-fades the colours over 0.4s.
   - The switch is a pill with a small "Dark ◀▶ Light" caption; the arrow points at the current mode. */
(function () {
  'use strict';
  var root = document.documentElement;
  var KEY = 'hd-theme';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode: just don't remember */ } }

  function current() { return root.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }

  var fadeTimer = 0;
  function apply(theme, animate) {
    if (animate && !reduce) {
      root.classList.add('theme-anim');
      clearTimeout(fadeTimer);
      fadeTimer = setTimeout(function () { root.classList.remove('theme-anim'); }, 450);
    }
    root.setAttribute('data-theme', theme);
    var tc = document.querySelector('meta[name="theme-color"]');   // phone browser bar matches the page
    if (tc) tc.setAttribute('content', theme === 'dark' ? '#000000' : '#FFFFFF');
    Array.prototype.forEach.call(document.querySelectorAll('.theme-toggle'), function (b) {
      b.setAttribute('aria-checked', String(theme === 'dark'));
      b.setAttribute('aria-label', theme === 'dark' ? 'Dark mode on. Switch to light mode' : 'Light mode on. Switch to dark mode');
    });
    document.dispatchEvent(new Event('themechange'));
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('.theme-toggle');
    if (!b) return;
    var next = current() === 'dark' ? 'light' : 'dark';
    save(KEY, next);
    apply(next, true);
  });

  apply(current(), false);
})();
