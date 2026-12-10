/* Contact: a quick-message form and a 9-step design brief questionnaire.

   Delivery: both forms post to a form service that emails andy@hoffmandesign.com.au.
   Paste the service's endpoint URL (Formspree, Basin, Getform, Netlify Forms…) below.
   The recipient address is set in that service's dashboard. Until an endpoint is set,
   the forms run end to end but nothing is sent, and the success screen says so. */
window.whenContent(function () {
  'use strict';

  // Netlify Forms: submissions post to the site itself; Netlify stores them and emails a notification.
  // On any other host (or opened from a file) the forms run as a preview and send nothing.
  var ON_NETLIFY = location.protocol.indexOf('http') === 0 && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var MESSAGE_ENDPOINT = ON_NETLIFY ? '/' : '';
  var BRIEF_ENDPOINT = ON_NETLIFY ? '/' : '';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function $(sel, root) { return (root || document).querySelector(sel); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* text boxes grow with what's typed (no drag-to-resize corner) */
  function grow(ta) {
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
  }
  document.addEventListener('input', function (e) {
    if (e.target.matches('.cc-field textarea, textarea.bq-area')) grow(e.target);
  });

  function send(endpoint, formData) {
    if (!endpoint) return Promise.resolve({ preview: true });
    return fetch(endpoint, { method: 'POST', body: formData, headers: { Accept: 'application/json' } })
      .then(function (r) {
        if (!r.ok) throw new Error('status ' + r.status);
        adsConversion(formData.get && formData.get('form-name'));
        return { preview: false };
      });
  }
  // Google Ads: count one 'Website enquiry' conversion, only after a form has really been sent
  function adsConversion(form) {
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', 'conversion', { send_to: 'AW-18623823182/3L8wCO2ZiMkdEM76w7BF' });
        window.gtag('event', 'generate_lead', { send_to: 'G-WCEB1FLCP2', form_name: form || 'enquiry' });   // GA4 key event
      }
    } catch (e) {}
  }
  // a different subject line for every submission, so Gmail and others don't group them into one conversation
  function stamp() {
    var d = new Date();
    return d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) + ', ' +
      d.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' });
  }
  function previewNote(res) {
    return res && res.preview ? '<p class="preview-note">Preview only: this form isn’t connected to email yet, so nothing was sent.</p>' : '';
  }

  /* ---------------- quick message ---------------- */
  var msg = $('#msg-form');
  if (msg) {
    var blankForm = msg.innerHTML, resetTimer = 0;
    // after "thanks", the empty form comes back (straight away with the button, or on its own after a moment)
    function resetMsg() {
      clearTimeout(resetTimer);
      msg.innerHTML = blankForm;
      var f = $('#msg-name', msg);
      if (f) f.focus({ preventScroll: true });
    }
    msg.addEventListener('click', function (e) { if (e.target.closest('[data-act="msg-again"]')) resetMsg(); });
    msg.addEventListener('submit', function (e) {
      e.preventDefault();
      var mErr = $('.cc-error', msg);
      var name = $('#msg-name').value.trim(), email = $('#msg-email').value.trim(), body = $('#msg-body').value.trim();
      var problem = !name ? ['#msg-name', 'Add your name so I know who’s writing.']
        : !EMAIL_RE.test(email) ? ['#msg-email', 'Check your email address. It looks incomplete.']
        : !body ? ['#msg-body', 'Write a short message first.'] : null;
      if (problem) { mErr.textContent = problem[1]; mErr.hidden = false; $(problem[0]).focus(); return; }
      mErr.hidden = true;
      var btn = $('button[type=submit]', msg);
      btn.disabled = true; $('.pt', btn).textContent = 'Sending';
      var fd = new FormData();
      fd.append('form-name', 'quick-message');
      fd.append('subject', 'Message from ' + name + ' \u00b7 ' + stamp());
      fd.append('name', name); fd.append('email', email); fd.append('message', body);
      send(MESSAGE_ENDPOINT, fd).then(function (res) {
        msg.innerHTML = '<div class="cc-done" tabindex="-1"><h3 class="cc-title">Thanks, ' + esc(name) + '.</h3>' +
          '<p class="cc-done-text">Your message is on its way. I’ll reply to ' + esc(email) + ' soon.</p>' + previewNote(res) +
          '<div class="cc-actions"><button class="go" type="button" data-act="msg-again"><span class="pt">Send another</span><span class="go-dot">' + ARROW + '</span></button></div></div>';
        $('.cc-done', msg).focus();
        resetTimer = setTimeout(resetMsg, 10000);
      }).catch(function () {
        btn.disabled = false; $('.pt', btn).textContent = 'Send';
        mErr.textContent = 'That didn’t send. Check your connection and try again.'; mErr.hidden = false;
      });
    });
  }

  /* ---------------- design brief questionnaire ---------------- */
  var brief = $('#brief');
  if (!brief) return;
  var grid = $('#contact-grid');
  var intro = $('.brief-intro', brief);
  var flow = $('.brief-flow', brief);
  var ringArc = $('.ring-arc', brief);
  var C = 2 * Math.PI * 44;
  ringArc.style.strokeDasharray = C.toFixed(2);

  var STEPS = [
    { key: 'name', tag: 'About you', q: 'First, what should we call you?', help: 'Just your first name is fine.',
      type: 'text', ph: 'Your name', ac: 'given-name', required: 'Add your name to continue.' },
    { key: 'email', tag: 'About you', q: 'Where can we reach you?', help: 'Your proposal will be sent here.',
      type: 'email', ph: 'you@example.com', ac: 'email', required: 'Add an email address so we can reply.' },
    { key: 'project', tag: 'The project', q: 'What do you need designed?', help: 'Choose as many as you need. You can add detail later.',
      type: 'check', other: 'Something else', otherPh: 'Tell us what you need designed', options: ['Logo & brand identity', 'Website or app design', 'Print & packaging', 'Social & digital campaign', 'Something else'],
      wide: [4], required: 'Choose at least one to continue.' },
    { key: 'business', tag: 'The project', q: 'Tell us a little about your business.',
      help: 'The more detail the better: what you do, who it is for and what makes you different.', type: 'textarea', ph: 'We help…' },
    { key: 'style', tag: 'The project', q: 'Which words feel right for the look?', help: 'Choose as many as you like.',
      type: 'check', options: ['Bold', 'Minimal', 'Playful', 'Classic', 'Technical', 'Warm'], half: [4, 5] },
    { key: 'files', tag: 'Most helpful step', q: 'Show us what you love.',
      help: 'Reference images are the best thing you can send us. Add logos, colours, websites, packaging, photos or a rough sketch of anything that feels right, or even feels wrong.',
      type: 'files' },
    { key: 'timing', tag: 'Timing & budget', q: 'When do you need it?', help: 'A rough idea helps us plan.',
      type: 'radio', options: ['As soon as possible', 'Within a month', 'In 2–3 months', 'I am flexible'] },
    { key: 'budget', tag: 'Timing & budget', q: 'What budget range are you working with?', help: 'This helps us suggest the right scope. A ballpark is fine.',
      type: 'radio', options: ['Under $2k', '$2k – $5k', '$5k – $10k', '$10k +', 'Not sure yet'], wide: [4] },
    { key: 'notes', tag: 'Last one', q: 'Anything else we should know?', help: 'Links, deadlines, must-haves, things to avoid. Optional, but more detail always helps.',
      type: 'textarea', ph: 'Optional', last: true }
  ];
  // wording comes from content/brief.json (edit it at /admin); the question types stay as built here
  var FILES_CALLOUT = { title: 'More images, faster results.', text: 'Words only go so far. Every example you add means fewer follow-up questions, less guesswork and a quicker path to your first concepts.' };
  (function () {
    var b = window.BRIEF && window.BRIEF.steps;
    if (!b) return;
    b.forEach(function (c) {
      var s = STEPS.filter(function (x) { return x.key === c.key; })[0];
      if (!s) return;
      if (c.label) s.tag = c.label;
      if (c.question) s.q = c.question;
      if (c.help != null) s.help = c.help;
      if (c.placeholder) s.ph = c.placeholder;
      if (c.options && c.options.length && s.options) {
        s.options = c.options.slice();
        if (s.other) s.other = s.options[s.options.length - 1];   // the last option opens the "tell us more" field
        if (s.wide) s.wide = s.options.length % 4 === 1 ? [s.options.length - 1] : [];
        if (s.half) s.half = s.options.length % 4 === 2 ? [s.options.length - 2, s.options.length - 1] : [];
      }
      if (c.key === 'files') { if (c.callout_title) FILES_CALLOUT.title = c.callout_title; if (c.callout_text) FILES_CALLOUT.text = c.callout_text; }
    });
  })();
  var ACCEPT = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf'];
  var MAX_FILES = 10;

  var answers, files, step;
  function reset() { answers = { style: [], project: [], projectOther: '' }; files = []; step = 0; }
  reset();

  var count = $('.brief-count', brief);
  function setCount(n) { count.hidden = !n; count.textContent = n ? 'Question ' + n : ''; }
  function setProgress(p) {
    ringArc.style.strokeDashoffset = (C * (1 - Math.max(0, Math.min(1, p)))).toFixed(2);
    brief.querySelector('.brief-ring').setAttribute('aria-label', Math.round(p * 100) + '% of the brief complete');
  }
  setProgress(0);

  function optionHTML(s, kind) {
    return '<div class="opts" role="' + (kind === 'radio' ? 'radiogroup' : 'group') + '" aria-labelledby="bq-title">' +
      s.options.map(function (o, i) {
        var checked = kind === 'radio' ? answers[s.key] === o : answers[s.key].indexOf(o) > -1;
        var isOther = s.other === o;
        var cls = 'opt' + ((s.wide || []).indexOf(i) > -1 ? ' is-wide' : '') + ((s.half || []).indexOf(i) > -1 ? ' is-half' : '') + (isOther ? ' opt-else' : '');
        var extra = isOther ? '<input class="bq-input opt-other" id="bq-other" type="text" placeholder="' + esc(s.otherPh) + '" aria-label="' + esc(s.otherPh) + '" value="' + esc(answers[s.key + 'Other'] || '') + '">' : '';
        return '<label class="' + cls + '"><input type="' + kind + '" name="bq-' + s.key + '" value="' + esc(o) + '"' + (checked ? ' checked' : '') + '>' +
          '<span class="opt-mark ' + (kind === 'radio' ? 'is-round' : 'is-square') + '" aria-hidden="true"></span>' +
          '<span class="opt-label">' + esc(o) + '</span></label>' + extra;
      }).join('') + '</div>';
  }

  function fieldHTML(s) {
    if (s.type === 'text' || s.type === 'email') {
      return '<input class="bq-input" id="bq-field" type="' + s.type + '" placeholder="' + esc(s.ph) + '" autocomplete="' + s.ac + '" value="' + esc(answers[s.key] || '') + '" aria-labelledby="bq-title">';
    }
    if (s.type === 'textarea') {
      return '<textarea class="bq-input bq-area" id="bq-field" rows="5" placeholder="' + esc(s.ph) + '" aria-labelledby="bq-title">' + esc(answers[s.key] || '') + '</textarea>';
    }
    if (s.type === 'radio') { if (answers[s.key] === undefined) answers[s.key] = ''; return optionHTML(s, 'radio'); }
    if (s.type === 'check') return optionHTML(s, 'checkbox');
    if (s.type === 'files') {
      return '<div class="bq-callout"><p class="bq-callout-title">' + esc(FILES_CALLOUT.title) + '</p>' +
        '<p>' + esc(FILES_CALLOUT.text) + '</p></div>' +
        '<label class="drop" id="bq-drop"><input type="file" id="bq-files" multiple accept="' + ACCEPT.join(',') + ',.pdf">' +
        '<span class="drop-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 16V5M7 10l5-5 5 5M6 19h12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
        '<span class="drop-title">Drop images here, or click to browse</span>' +
        '<span class="drop-sub">JPG, PNG, GIF, WebP or PDF, up to 10 files</span></label>' +
        '<ul class="file-list" id="bq-list"></ul>';
    }
    return '';
  }

  function render(dir) {
    var s = STEPS[step];
    setProgress(step / STEPS.length);
    setCount(step + 1);
    flow.innerHTML =
      '<div class="bq-page' + (dir ? ' enter-' + dir : '') + '">' +
      '<p class="bq-tag"><span class="pt">' + esc(s.tag) + '</span></p>' +
      '<h3 class="bq-q" id="bq-title" tabindex="-1">' + esc(s.q) + '</h3>' +
      '<p class="bq-help">' + esc(s.help) + '</p>' +
      fieldHTML(s) +
      '<p class="bq-error" role="alert" hidden></p>' +
      '<div class="bq-nav"><div class="bq-links">' +
      '<button type="button" class="bq-link" data-act="back">Back</button>' +
      (s.last ? '<button type="button" class="bq-link" data-act="skip">Skip this one</button>' : '') +
      '</div><button type="button" class="go" data-act="next"><span class="pt">' + (s.last ? 'Send brief' : 'Continue') + '</span><span class="go-dot">' + ARROW + '</span></button></div>' +
      '</div>';
    if (s.type === 'files') wireFiles();
    var area = $('textarea', flow);
    if (area) grow(area);
    var focusEl = $('#bq-field', flow) || $('#bq-title', flow);
    if (dir) focusEl.focus({ preventScroll: true });
  }

  function collect() {
    var s = STEPS[step];
    if (s.type === 'text' || s.type === 'email' || s.type === 'textarea') answers[s.key] = $('#bq-field', flow).value.trim();
    if (s.type === 'radio') { var r = $('input:checked', flow); answers[s.key] = r ? r.value : ''; }
    if (s.type === 'check') answers[s.key] = Array.prototype.map.call(flow.querySelectorAll('.opt input:checked'), function (i) { return i.value; });
    if (s.other) answers[s.key + 'Other'] = ($('#bq-other', flow) || { value: '' }).value.trim();
  }
  function problem() {
    var s = STEPS[step], v = answers[s.key];
    if (s.required && (!v || (Array.isArray(v) && !v.length))) return s.required;
    if (s.type === 'email' && !EMAIL_RE.test(v)) return 'Check your email address. It looks incomplete.';
    if (s.other && v.indexOf(s.other) > -1 && !answers[s.key + 'Other']) return 'Tell us a little about what else you need.';
    return '';
  }

  function go(to, dir) {
    step = to;
    render(dir);
    if (!reduce) brief.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function next(skip) {
    collect();
    if (skip) answers[STEPS[step].key] = '';
    var p = skip ? '' : problem();
    if (p) { var e = $('.bq-error', flow); e.textContent = p; e.hidden = false; ($('#bq-field', flow) || $('input', flow) || $('#bq-title', flow)).focus(); return; }
    if (step < STEPS.length - 1) go(step + 1, 'next');
    else submit();
  }
  function back() {
    collect();
    if (step === 0) { close(); return; }
    go(step - 1, 'back');
  }

  function open() {
    grid.classList.add('is-brief');
    intro.hidden = true; flow.hidden = false;
    render('next');
  }
  function close() {
    grid.classList.remove('is-brief');
    flow.hidden = true; flow.innerHTML = ''; intro.hidden = false;
    setProgress(0); setCount(0);
    $('.brief-start', brief).focus();
  }

  function submit() {
    var btn = $('[data-act=next]', flow);
    btn.disabled = true; $('.pt', btn).textContent = 'Sending';
    var fd = new FormData();
    fd.append('form-name', 'design-brief');
    fd.append('subject', 'Design brief from ' + answers.name + ' \u00b7 ' + stamp());
    STEPS.forEach(function (s) {
      if (s.type === 'files') return;
      var v = answers[s.key];
      fd.append(s.key, Array.isArray(v) ? (v.join(', ') || '—') : (v || '—'));
      if (s.other) fd.append(s.key + '_other', answers[s.key + 'Other'] || '');
    });
    files.forEach(function (f, i) { fd.append('reference' + (i + 1), f, f.name); });
    send(BRIEF_ENDPOINT, fd).then(function (res) {
      setProgress(1);
      setCount(0);
      var chips = [];
      if (answers.project.length) chips.push('Project: ' + answers.project.map(function (p) {
        return p === STEPS[2].other && answers.projectOther ? answers.projectOther : p;
      }).join(', '));
      if (answers.style.length) chips.push('Style: ' + answers.style.join(', '));
      if (answers.timing) chips.push('Timing: ' + answers.timing);
      if (answers.budget) chips.push('Budget: ' + answers.budget);
      if (files.length) chips.push(files.length + (files.length === 1 ? ' reference file' : ' reference files'));
      flow.innerHTML =
        '<div class="bq-page enter-next">' +
        '<p class="bq-tag"><span class="pt">Brief sent</span></p>' +
        '<h3 class="bq-q" id="bq-title" tabindex="-1">Thanks, ' + esc(answers.name) + '. We have your brief.</h3>' +
        '<p class="bq-help">We will read through your answers and write back to ' + esc(answers.email) + '.</p>' +
        (chips.length ? '<ul class="bq-chips">' + chips.map(function (c) { return '<li><span class="pt">' + esc(c) + '</span></li>'; }).join('') + '</ul>' : '') +
        previewNote(res) +
        '<div class="bq-nav"><div class="bq-links"></div><button type="button" class="go" data-act="again"><span class="pt">Start again</span><span class="go-dot">' + ARROW + '</span></button></div>' +
        '</div>';
      $('#bq-title', flow).focus({ preventScroll: true });
    }).catch(function () {
      btn.disabled = false; $('.pt', btn).textContent = 'Send brief';
      var e = $('.bq-error', flow); e.textContent = 'That didn’t send. Check your connection and try again.'; e.hidden = false;
    });
  }

  /* files */
  function wireFiles() {
    var input = $('#bq-files', flow), drop = $('#bq-drop', flow);
    function add(list) {
      var err = '';
      Array.prototype.forEach.call(list, function (f) {
        var ok = ACCEPT.indexOf(f.type) > -1 || /\.pdf$/i.test(f.name);
        if (!ok) { err = f.name + ' isn’t a JPG, PNG, GIF, WebP or PDF.'; return; }
        if (files.length >= MAX_FILES) { err = 'That’s the limit of 10 files.'; return; }
        files.push(f);
      });
      var e = $('.bq-error', flow); e.textContent = err; e.hidden = !err;
      listFiles();
    }
    input.addEventListener('change', function () { add(input.files); input.value = ''; });
    ['dragenter', 'dragover'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('is-over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove('is-over'); }); });
    drop.addEventListener('drop', function (e) { if (e.dataTransfer) add(e.dataTransfer.files); });
    listFiles();
  }
  function listFiles() {
    var ul = $('#bq-list', flow);
    if (!ul) return;
    ul.innerHTML = files.map(function (f, i) {
      return '<li><span class="pt">' + esc(f.name) + '</span><button type="button" data-rm="' + i + '" aria-label="Remove ' + esc(f.name) + '">×</button></li>';
    }).join('');
  }

  /* events */
  brief.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act],[data-rm],.brief-start');
    if (!t) return;
    if (t.classList.contains('brief-start')) return open();
    if (t.hasAttribute('data-rm')) { files.splice(+t.getAttribute('data-rm'), 1); listFiles(); return; }
    var a = t.getAttribute('data-act');
    if (a === 'next') next(false);
    else if (a === 'skip') next(true);
    else if (a === 'back') back();
    else if (a === 'again') { reset(); render('next'); }
  });
  flow.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.matches('input.bq-input:not(.opt-other)')) { e.preventDefault(); next(false); }
  });
  flow.addEventListener('change', function (e) {
    if (e.target.matches('.opt input')) { var er = $('.bq-error', flow); if (er) er.hidden = true; }
  });
});
