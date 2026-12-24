/* Loads the editable content (content/*.json, managed in the editor at /admin) and puts it on the page.
   The other scripts wait for it with window.whenContent(fn).
   If the files can't be loaded, the text already written in index.html stays as a fallback. */
(function () {
  'use strict';

  function getJSON(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(url + ' ' + r.status);
      return r.json();
    });
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(sel) { return document.querySelector(sel); }
  function setText(sel, text) { var el = $(sel); if (el && text != null && text !== '') el.textContent = text; }
  function setHTML(sel, html) { var el = $(sel); if (el && html) el.innerHTML = html; }

  function applySite(s) {
    if (!s) return;
    // line breaks in the headline become <br>; **word** in the About quote becomes bold
    if (s.hero_title) setHTML('#hero-title', String(s.hero_title).split(/\r?\n/).map(esc).join('<br>'));
    setText('.hero-sub', s.hero_intro);
    // a blank line in the About text starts a new paragraph
    if (s.about_quote) setHTML('.about blockquote', String(s.about_quote).trim().split(/\r?\n[^\S\n]*\r?\n\s*/).map(function (t) {
      return '<p>' + esc(t.trim()).replace(/\*\*(.+?)\*\*/g, '<em class="hl">$1</em>')
        .replace(/\[([^\]]+)\]\(((?:#|\/|https:\/\/)[^\s)]*)\)/g, '<a href="$2">$1</a>')   // [word](#contact) becomes a link
        .replace(/\r?\n/g, '<br>') + '</p>';
    }).join(''));
    var img = $('.about-photo img');
    if (img && s.about_photo) img.src = s.about_photo;
    if (img && s.about_photo_alt) img.alt = s.about_photo_alt;
    setText('.contact-lede', s.contact_intro);
    setText('.cc-msg .cc-title', s.message_title);
    setText('.brief-intro .cc-title', s.brief_title);
    setText('.brief-text', s.brief_text);
    setText('.brief-note', s.brief_note);
    if (s.brief_chips && s.brief_chips.length) {
      setHTML('.brief-chips', s.brief_chips.map(function (c) { return '<li><span class="pt">' + esc(c) + '</span></li>'; }).join(''));
    }
    setText('.hf-copy', s.copyright);
    setText('.hf-ack', s.acknowledgement);
    function links(match, url) {
      if (!url) return;
      Array.prototype.forEach.call(document.querySelectorAll('a[href*="' + match + '"]'), function (a) { a.href = url; });
    }
    links('instagram.com', s.instagram_url);
    links('facebook.com', s.facebook_url);
  }

  var ready = Promise.all([
    getJSON('content/site.json').catch(function () { return null; }),
    getJSON('content/projects.json').catch(function () { return { projects: [] }; }),
    getJSON('content/brief.json').catch(function () { return null; }),
    getJSON('content/testimonials.json').catch(function () { return null; })
  ]).then(function (r) {
    applySite(r[0]);
    window.PROJECTS = (r[1] && r[1].projects || []).filter(function (p) { return p && p.slug && p.title; }).map(function (p) {
      p.paragraphs = p.paragraphs || []; p.deliverables = p.deliverables || []; p.images = p.images || [];
      p.hero = p.hero || p.images.filter(function (s) { return !/\.mp4$/i.test(s || ''); })[0] || '';   // a clip can't be the main image
      return p;
    });
    window.BRIEF = r[2];
    window.TESTIMONIALS = r[3];
  });

  window.whenContent = function (fn) {
    ready.then(function () {
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
      else fn();
    });
  };
})();
