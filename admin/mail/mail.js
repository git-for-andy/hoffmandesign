/* Emailer: the block builder at /admin/mail/ for emails to clients.
   Uses the editor's login, previews with the same template that sends (template.js),
   and talks to netlify/functions/mail.js, which sends through Resend.
   Pictures stay in the browser while you work; when you send (or send a test) they're saved to the
   website in one go, and sending waits the minute it takes for them to go live. */
(function () {
  'use strict';
  var TOKEN_KEY = 'hd-editor-token', DRAFT_KEY = 'hd-mail-draft', UP_KEY = 'hd-mail-uploaded';
  var REPO = 'git-for-andy/hoffmandesign', BRANCH = 'main', GH = 'https://api.github.com';
  var API = '/.netlify/functions/mail';
  var M = window.HDMail, SITE = M.SITE;
  var $ = function (id) { return document.getElementById(id); };
  var E = M.esc;

  var token = null;
  try { token = localStorage.getItem(TOKEN_KEY); } catch (e) {}
  if (!token) { $('gate').hidden = false; return; }
  $('app').hidden = false;

  var mail = { subject: '', preheader: '', blocks: [] };
  var sel = -1, tab = 'content', cropOpen = false;
  var originals = {};        // the full picture behind each crop, so a different crop can be picked later
  var shown = {};            // website address → the picture as it looked here, while it's on its way to the website
  var contacts = null, busy = false;
  var uid = function () { return Math.random().toString(36).slice(2, 10); };

  /* ---------- icons */
  var I = {
    heading: '<path d="M5 5v14M15 5v14M5 12h10M18 9l2-1v11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    text: '<path d="M4 6h16M4 10.5h16M4 15h16M4 19.5h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    image: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3.5 17l5-5 4 4 3-3 5 5"/><circle cx="15.5" cy="8.5" r="1.6"/></g>',
    button: '<g fill="none" stroke="currentColor" stroke-width="2"><rect x="2.5" y="7" width="19" height="10" rx="5"/></g><path d="M8 12h7M13 9.5l2.5 2.5-2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    columns: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="4" width="7.5" height="16" rx="2"/><rect x="13.5" y="4" width="7.5" height="16" rx="2"/></g>',
    divider: '<path d="M3 12h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M8 6h8M8 18h8" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".35"/>',
    spacer: '<path d="M12 4v16M8.5 7.5L12 4l3.5 3.5M8.5 16.5L12 20l3.5-3.5M4 4h16M4 20h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    social: '<g fill="none" stroke="currentColor" stroke-width="2"><circle cx="6" cy="12" r="2.8"/><circle cx="18" cy="6" r="2.8"/><circle cx="18" cy="18" r="2.8"/><path d="M8.5 10.7l7-3.4M8.5 13.3l7 3.4"/></g>',
    signoff: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="8" cy="9" r="3.5"/><path d="M2.5 19.5c.7-3.2 2.9-5 5.5-5s4.8 1.8 5.5 5"/><path d="M15 10h6M15 14h4"/></g>',
    grip: '<g fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></g>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    copy: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/></g>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    crop: '<path d="M6 2v14a2 2 0 002 2h14M2 6h14a2 2 0 012 2v14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
  };
  var svg = function (k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + I[k] + '</svg>'; };
  var NAMES = { heading: 'Heading', text: 'Text', image: 'Image', button: 'Button', columns: 'Columns', divider: 'Divider', spacer: 'Spacer', social: 'Social', signoff: 'Sign-off' };

  /* ---------- small helpers */
  var toastT;
  function toast(msg, bad) {
    var t = $('toast'); t.textContent = msg; t.classList.toggle('bad', !!bad); t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, bad ? 7000 : 4000);
  }
  function status(msg) { $('status').hidden = !msg; $('status').textContent = msg || ''; }
  async function call(action, data) {
    var res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(Object.assign({ action: action }, data || {})) });
    var j = {}; try { j = await res.json(); } catch (e) {}
    if (!res.ok) throw new Error(j.error || 'Something went wrong (' + res.status + ').');
    return j;
  }
  function getPath(o, path) { return path.split('.').reduce(function (a, k) { return a == null ? a : a[k]; }, o); }
  function setPath(o, path, v) {
    var ks = path.split('.'), last = ks.pop();
    ks.forEach(function (k) { if (o[k] == null || typeof o[k] !== 'object') o[k] = {}; o = o[k]; });
    o[last] = v;
  }
  var kb = function (dataUrl) { var n = Math.round(dataUrl.length * 3 / 4 / 1024); return n > 1024 ? (n / 1024).toFixed(1) + ' MB' : n + ' KB'; };

  /* ---------- saving the draft in this browser */
  var saveT;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(function () {
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify(mail)); }
      catch (e) { toast('This email is too big to keep as a draft in this browser. It will still send.', true); }
    }, 300);
  }

  /* ---------- preview */
  var drawT;
  function forPreview() {
    var c = JSON.parse(JSON.stringify(mail));
    c.blocks.forEach(function (b) {
      if (b.src && shown[b.src]) b.src = shown[b.src];
      ['left', 'right'].forEach(function (s) { if (b[s] && b[s].src && shown[b[s].src]) b[s].src = shown[b[s].src]; });
    });
    return c;
  }
  function draw() {
    var out = M.render(forPreview(), { first: 'Sarah', firstText: 'Sarah', unsubscribe: '#', preview: true });
    var fr = $('preview'), y = 0;
    try { y = fr.contentWindow.scrollY; } catch (e) {}
    fr.srcdoc = out.html;
    fr.dataset.y = y;
    var m = $('meta'); m.textContent = '';
    var b = document.createElement('b'); b.textContent = (mail.subject || '').replace(M.FIRST, 'Sarah') || '(no subject yet)';
    m.append(b); if (mail.preheader) m.append(' · ' + mail.preheader);
    checkReady();
  }
  function later() { clearTimeout(drawT); drawT = setTimeout(draw, 150); save(); }
  $('preview').addEventListener('load', function () {
    var fr = this, d;
    try { d = fr.contentDocument; } catch (e) { return; }
    if (!d) return;
    fr.style.height = Math.max(420, d.documentElement.scrollHeight) + 'px';
    d.querySelectorAll('[data-b]').forEach(function (el) {
      if (+el.dataset.b === sel) el.classList.add('on');
      el.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); openBlock(+el.dataset.b); if (innerWidth < 1000) $('panel').scrollIntoView({ behavior: 'smooth' }); });
    });
    d.addEventListener('click', function (ev) { ev.preventDefault(); }, true);   // links in the preview don't open
  });
  document.querySelectorAll('[data-size]').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('[data-size]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      $('frame').classList.toggle('phone', b.dataset.size === 'phone');
      setTimeout(function () { $('preview').dispatchEvent(new Event('load')); }, 350);
    });
  });

  /* ---------- panes */
  function showPane(name) {
    ['blocks', 'details', 'clients', 'edit'].forEach(function (p) { $('pane-' + p).hidden = p !== name; });
    document.querySelectorAll('[data-pane]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.pane === (name === 'edit' ? 'blocks' : name))); });
    $('panel').scrollTop = 0;
  }
  document.querySelectorAll('[data-pane]').forEach(function (b) {
    b.addEventListener('click', function () { if (b.dataset.pane === 'blocks') { sel = -1; renderOrder(); draw(); } showPane(b.dataset.pane); });
  });

  /* ---------- block tiles and the order list */
  $('tiles').innerHTML = ['heading', 'text', 'image', 'button', 'columns', 'divider', 'spacer', 'social', 'signoff'].map(function (t) {
    return '<button type="button" class="tile" data-add="' + t + '">' + svg(t) + NAMES[t] + '</button>';
  }).join('');
  $('tiles').addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-add]'); if (!t) return;
    var b = M.NEW[t.dataset.add](); b.id = uid();
    // new blocks go before the sign-off, so it stays at the end
    var at = mail.blocks.length;
    for (var i = mail.blocks.length - 1; i >= 0; i--) if (mail.blocks[i].type === 'signoff') { at = i; break; }
    if (t.dataset.add === 'signoff') at = mail.blocks.length;
    mail.blocks.splice(at, 0, b);
    later(); openBlock(at);
  });
  function describe(b) {
    var x = '';
    if (b.type === 'heading' || b.type === 'text') x = b.text;
    if (b.type === 'image') x = b.name || (b.src ? 'Picture' : 'No picture yet');
    if (b.type === 'button') x = b.label;
    if (b.type === 'columns') x = b.layout + ' · ' + [b.left, b.right].map(function (s) { return s.kind === 'image' ? 'picture' : 'text'; }).join(' and ');
    if (b.type === 'spacer') x = b.height + 'px';
    if (b.type === 'social') x = 'Instagram, Facebook';
    if (b.type === 'signoff') x = (b.text || '') + ' Andy';
    return String(x || '').replace(/\s+/g, ' ').trim();
  }
  function renderOrder() {
    $('order').innerHTML = mail.blocks.map(function (b, i) {
      return '<li data-i="' + i + '"' + (i === sel ? ' class="on"' : '') + '><span class="grip" title="Drag to move">' + svg('grip') + '</span><span class="ic">' + svg(b.type) + '</span><span class="nm">' + NAMES[b.type] + '</span><span class="ds">' + E(describe(b)) + '</span></li>';
    }).join('') || '<li style="justify-content:center;color:var(--muted);cursor:default">Your email is empty. Add a block above.</li>';
  }
  $('order').addEventListener('click', function (ev) { var li = ev.target.closest('[data-i]'); if (li && !ev.target.closest('.grip')) openBlock(+li.dataset.i); });
  if (window.Sortable) Sortable.create($('order'), {
    handle: '.grip', animation: 150, ghostClass: 'ghost',
    onEnd: function (e) { if (e.oldIndex === e.newIndex) return; var b = mail.blocks.splice(e.oldIndex, 1)[0]; mail.blocks.splice(e.newIndex, 0, b); renderOrder(); later(); }
  });

  /* ---------- form pieces */
  function seg(k, opts, v) {
    return '<div class="seg" data-seg="' + k + '">' + opts.map(function (o) { return '<button type="button" data-v="' + o[0] + '" aria-pressed="' + (String(v) === String(o[0])) + '">' + o[1] + '</button>'; }).join('') + '</div>';
  }
  function range(k, min, max, v, unit) {
    return '<div class="range"><input type="range" data-k="' + k + '" data-t="num" min="' + min + '" max="' + max + '" value="' + v + '" aria-label="' + k + '"><output>' + v + (unit || '') + '</output></div>';
  }
  function field(k, label, v, opts) {
    opts = opts || {};
    var id = 'x-' + k.replace(/\./g, '-');
    var inp = opts.area
      ? '<textarea id="' + id + '" data-k="' + k + '" rows="' + (opts.rows || 6) + '" style="min-height:' + (opts.min || 150) + 'px">' + E(v) + '</textarea>'
      : '<input type="' + (opts.type || 'text') + '" id="' + id + '" data-k="' + k + '" value="' + E(v) + '"' + (opts.ph ? ' placeholder="' + E(opts.ph) + '"' : '') + (opts.type === 'number' ? ' data-t="num" inputmode="numeric" min="0" max="96"' : '') + '>';
    return '<label for="' + id + '">' + label + '</label>' + inp + (opts.tip ? '<p class="tip">' + opts.tip + '</p>' : '');
  }
  function toggle(k, label, v) { return '<label class="switch">' + label + '<input type="checkbox" data-k="' + k + '" data-t="bool"' + (v ? ' checked' : '') + '></label>'; }
  var SWATCHES = ['#625EFF', '#0A0A0A', '#FFFFFF', '#EEEDFB', '#F3F2F7', '#CBF432'];
  function colour(k, v, none) {
    v = v || '';
    return '<div class="colour" data-colour="' + k + '">' +
      (none ? '<button type="button" class="sw none" data-c="" aria-pressed="' + !v + '" title="None"></button>' : '') +
      SWATCHES.map(function (c) { return '<button type="button" class="sw" data-c="' + c + '" style="background:' + c + '" aria-pressed="' + (v.toUpperCase() === c) + '" title="' + c + '"></button>'; }).join('') +
      '<span class="pick" title="Pick any colour"><input type="color" value="' + (v || '#625EFF') + '" aria-label="Pick a colour"></span>' +
      '<input type="text" class="hex" maxlength="7" value="' + E(v) + '" placeholder="#hex" aria-label="Colour code"></div>';
  }
  var TEXT_TIP = 'Blank line = new paragraph. <code>**bold**</code> · <code>[words](hoffmandesign.com.au)</code> for a link · <code>[first name]</code>';

  /* Styles tab, the same for every block that holds something: like Mailchimp's block styles */
  function boxForm(b) {
    var x = b.box || {};
    var pads = [x.pt, x.pr, x.pb, x.pl];
    var same = pads.every(function (p) { return p === pads[0]; });
    var dflt = (x.bg || x.border) ? '20' : '0';
    var pv = function (p) { return p == null ? '' : p; };
    return '<h3>Block background</h3>' + colour('box.bg', x.bg, true) +
      '<h3>Text colour</h3>' + colour('box.color', x.color, true) +
      '<h3>Border</h3>' + seg('box.border', [[0, 'None'], [1, 'Thin'], [2, 'Medium'], [4, 'Thick']], x.border || 0) +
      (x.border ? '<div style="margin-top:10px">' + colour('box.borderColor', x.borderColor || '#0A0A0A') + '</div>' : '') +
      '<h3>Rounded corners</h3>' + range('box.radius', 0, 40, x.radius || 0, 'px') +
      '<h3>Padding <small style="font-weight:400;color:var(--muted)">(space inside the block)</small></h3>' +
      (same && !x.padSides
        ? '<div class="two"><div><label for="p-all">All sides</label><input type="number" id="p-all" data-pad="all" inputmode="numeric" min="0" max="80" value="' + pv(pads[0]) + '" placeholder="' + dflt + '"></div></div>'
        : '<div class="two">' + [['pt', 'Top'], ['pb', 'Bottom'], ['pl', 'Left'], ['pr', 'Right']].map(function (p) {
          return '<div><label for="p-' + p[0] + '">' + p[1] + '</label><input type="number" id="p-' + p[0] + '" data-k="box.' + p[0] + '" data-t="num" inputmode="numeric" min="0" max="80" value="' + pv(x[p[0]]) + '" placeholder="' + dflt + '"></div>';
        }).join('') + '</div>') +
      '<label class="check"><input type="checkbox" data-sides' + (same && !x.padSides ? ' checked' : '') + '> Apply to all sides</label>' +
      '<h3>Spacing <small style="font-weight:400;color:var(--muted)">(space outside the block)</small></h3>' +
      '<div class="two"><div><label for="m-t">Above</label><input type="number" id="m-t" data-k="box.mt" data-t="num" inputmode="numeric" min="0" max="96" value="' + pv(x.mt) + '" placeholder="Normal"></div>' +
      '<div><label for="m-b">Below</label><input type="number" id="m-b" data-k="box.mb" data-t="num" inputmode="numeric" min="0" max="96" value="' + pv(x.mb) + '" placeholder="Normal"></div></div>' +
      '<div class="actions"><button type="button" class="linkbtn" data-reset-box>Reset styles</button></div>';
  }

  /* a picture slot: the picture with Replace, its details, crop and delete; or a drop zone */
  function picture(prefix, o) {
    var src = o.src ? (shown[o.src] || o.src) : '';
    if (!src) return '<div class="drop" data-drop="' + prefix + '"><strong>Add a picture</strong>Tap to choose, or drop one here<input type="file" accept="image/*" data-file="' + prefix + '" aria-label="Choose a picture"></div>';
    return '<div class="picbox"><div class="im"><img src="' + E(src) + '" alt=""><span class="rep">Replace<input type="file" accept="image/*" data-file="' + prefix + '" aria-label="Replace picture"></span></div>' +
      '<div class="info"><div><div class="fn">' + E(o.name || 'Picture') + '</div><div class="fm">' + (o.nw ? o.nw + ' × ' + o.nh + ' px' : '') + (o.bytes ? ' · ' + o.bytes : '') + '</div></div>' +
      '<button type="button" class="ib" data-crop="' + prefix + '" title="Crop" aria-label="Crop">' + svg('crop') + '</button>' +
      '<button type="button" class="ib del" data-unpic="' + prefix + '" title="Remove picture" aria-label="Remove picture">' + svg('trash') + '</button></div></div>' +
      (cropOpen === prefix ? '<div class="crops"><span class="lbl" style="margin-top:4px">Crop to</span>' + seg('crop:' + prefix, [['orig', 'Original'], ['1', 'Square'], ['0.8', '4:5'], ['1.5', '3:2'], ['1.778', '16:9']], o.crop || 'orig') + '</div>' : '');
  }
  function sideForm(name, s) {
    var p = name + '.';
    return '<h3>' + (name === 'left' ? 'Left' : 'Right') + ' side</h3>' + seg(p + 'kind', [['image', 'Picture'], ['text', 'Text']], s.kind) +
      (s.kind === 'image'
        ? '<div style="margin-top:12px">' + picture(name, s) + '</div>' + field(p + 'link', 'Link <small>(optional)</small>', s.link, { ph: 'https://' }) + field(p + 'alt', 'Alt text', s.alt, { ph: 'Describe what you see in the picture' }) +
          '<span class="lbl">Rounded corners</span>' + range(p + 'radius', 0, 40, s.radius, 'px')
        : field(p + 'heading', 'Heading <small>(optional)</small>', s.heading) + field(p + 'text', 'Text', s.text, { area: true, min: 110, tip: TEXT_TIP }));
  }

  /* ---------- the settings for one block */
  function openBlock(i) {
    if (i < 0 || i >= mail.blocks.length) return;
    if (i !== sel) { tab = 'content'; cropOpen = false; }
    sel = i; renderEdit(); renderOrder(); showPane('edit');
    try { $('preview').contentDocument.querySelectorAll('[data-b]').forEach(function (el) { el.classList.toggle('on', +el.dataset.b === sel); }); } catch (e) {}
  }
  function renderEdit() {
    var b = mail.blocks[sel]; if (!b) return;
    var hasStyles = b.type !== 'divider' && b.type !== 'spacer';
    var h = '<div class="ehead"><button type="button" class="ib" data-act="back" aria-label="Back to blocks">' + svg('back') + '</button><h2>' + NAMES[b.type] + '</h2><span class="ghostbtn"></span></div>' +
      '<div class="eacts"><button type="button" class="ib" data-act="up" title="Move up" aria-label="Move up"' + (sel === 0 ? ' disabled' : '') + '>' + svg('up') + '</button>' +
      '<button type="button" class="ib" data-act="down" title="Move down" aria-label="Move down"' + (sel === mail.blocks.length - 1 ? ' disabled' : '') + '>' + svg('down') + '</button>' +
      '<button type="button" class="ib" data-act="copy" title="Duplicate" aria-label="Duplicate">' + svg('copy') + '</button>' +
      '<button type="button" class="ib del" data-act="delete" title="Delete block" aria-label="Delete block">' + svg('trash') + '</button></div>' +
      (hasStyles ? '<div class="tabs" role="tablist"><button type="button" role="tab" data-tab="content" aria-selected="' + (tab === 'content') + '">Content</button><button type="button" role="tab" data-tab="styles" aria-selected="' + (tab === 'styles') + '">Styles</button></div>' : '');
    var body = '';
    if (tab === 'styles' && hasStyles) {
      if (b.type === 'image') {
        body += '<h3>Rounded corners</h3>' + seg('radius', [[0, 'None'], [8, 'Small'], [16, 'Medium'], [28, 'Large']], b.radius) + '<div style="margin-top:10px">' + range('radius', 0, 40, b.radius, 'px') + '</div>' +
          (b.size !== 'fill' ? '<h3>Alignment</h3>' + seg('align', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']], b.align) : '') +
          toggle('bleed', 'Edge to edge (full width, no corners)', b.bleed) + '<hr>';
      }
      if (b.type === 'heading') body += '<h3>Size</h3>' + seg('size', [['l', 'Large'], ['m', 'Medium'], ['s', 'Small']], b.size);
      if (b.type === 'button') body += '<h3>Button colour</h3>' + seg('color', [['purple', 'Purple'], ['black', 'Black']], b.color);
      if (['heading', 'text', 'button', 'social'].indexOf(b.type) > -1) body += '<h3>Alignment</h3>' + seg('align', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']], b.align) + '<hr>';
      body += boxForm(b);
    } else {
      if (b.type === 'heading') body += field('text', 'Heading', b.text, { area: true, rows: 2, min: 70, tip: 'Type <code>[first name]</code> to use each client’s name.' });
      if (b.type === 'text') body += field('text', 'Text', b.text, { area: true, min: 220, tip: TEXT_TIP });
      if (b.type === 'image') {
        body += '<div style="margin-top:14px">' + picture('', b) + '</div>' +
          '<h3>Size</h3>' + seg('size', [['original', 'Original'], ['fill', 'Fill'], ['scale', 'Scale']], b.size || 'fill') +
          (b.size === 'scale' ? '<div style="margin-top:10px">' + range('width', 20, 100, b.width, '%') + '</div>' : '') +
          '<p class="tip">' + ({ original: 'Its own size, up to the width of the email.', fill: 'The full width of the email’s content.', scale: 'Pick a width.' })[b.size || 'fill'] + '</p>' +
          '<h3>Link</h3>' + '<input type="url" data-k="link" value="' + E(b.link || '') + '" placeholder="https://example.com" aria-label="Link">' +
          '<p class="tip">Optional. Tapping the picture opens this.</p>' +
          '<h3>Alt text</h3><input type="text" data-k="alt" value="' + E(b.alt || '') + '" placeholder="Describe what you see in the picture" aria-label="Alt text">' +
          '<p class="tip">Shown when pictures are switched off, and read out by screen readers.</p>';
      }
      if (b.type === 'button') body += field('label', 'Button text', b.label) + field('url', 'Link', b.url, { type: 'url', ph: 'hoffmandesign.com.au' });
      if (b.type === 'columns') body += '<h3>Layout</h3>' + seg('layout', [['1:1', 'Half and half'], ['1:2', 'Narrow · wide'], ['2:1', 'Wide · narrow']], b.layout) +
        '<p class="tip">Side by side on laptops, one under the other on phones.</p>' + sideForm('left', b.left) + sideForm('right', b.right);
      if (b.type === 'divider') body += '<p class="sub" style="margin-top:16px">A thin line across the email. Nothing to set.</p>';
      if (b.type === 'spacer') body += '<h3>Height</h3>' + range('height', 8, 96, b.height, 'px');
      if (b.type === 'social') body += '<p class="sub" style="margin-top:16px">Your Instagram and Facebook icons, linking to your pages. Change the alignment under Styles.</p>';
      if (b.type === 'signoff') body += field('text', 'Sign-off', b.text, { ph: 'Cheers,', tip: 'Your name and “Hoffman Design · Mid North Coast, NSW” go under it.' }) + toggle('photo', 'Show my photo', b.photo !== false);
    }
    $('pane-edit').innerHTML = h + body;
  }

  /* ---------- changes in the settings */
  var pane = $('pane-edit');
  pane.addEventListener('input', function (ev) {
    var t = ev.target, b = mail.blocks[sel]; if (!b) return;
    if (t.dataset.k) {
      var v = t.dataset.t === 'num' ? (t.value === '' ? null : Number(t.value)) : t.dataset.t === 'bool' ? t.checked : t.value;
      setPath(b, t.dataset.k, v);
      if (t.type === 'range' && t.nextElementSibling) t.nextElementSibling.textContent = t.value + (/width/.test(t.dataset.k) ? '%' : 'px');
      if (t.dataset.k === 'radius') pane.querySelectorAll('[data-seg="radius"] button').forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.v === t.value)); });
      if (t.dataset.t === 'bool') renderEdit();
      renderOrder(); later();
    }
    if (t.dataset.pad === 'all') { var n = t.value === '' ? null : Number(t.value); b.box = b.box || {}; ['pt', 'pr', 'pb', 'pl'].forEach(function (k) { b.box[k] = n; }); later(); }
    var col = t.closest('[data-colour]');
    if (col && (t.type === 'color' || t.classList.contains('hex'))) {
      var c = t.value.trim(); if (c && c[0] !== '#') c = '#' + c;
      if (c === '' || /^#[0-9a-f]{6}$/i.test(c)) { setPath(b, col.dataset.colour, c.toUpperCase()); later(); if (t.type === 'color') { col.querySelector('.hex').value = c.toUpperCase(); } }
    }
  });
  pane.addEventListener('change', function (ev) {
    var t = ev.target, b = mail.blocks[sel]; if (!b) return;
    if (t.dataset.file != null && t.files && t.files[0]) { addPicture(t.files[0], t.dataset.file); t.value = ''; }
    if (t.matches('[data-sides]')) {
      b.box = b.box || {};
      if (t.checked) { var v = b.box.pt == null ? null : b.box.pt; ['pt', 'pr', 'pb', 'pl'].forEach(function (k) { b.box[k] = v; }); delete b.box.padSides; }
      else b.box.padSides = true;
      renderEdit(); later();
    }
    if (t.type === 'color') renderEdit();
  });
  pane.addEventListener('click', function (ev) {
    var b = mail.blocks[sel]; if (!b) return;
    var t = ev.target.closest('button'); if (!t) return;
    if (t.dataset.tab) { tab = t.dataset.tab; renderEdit(); return; }
    var sg = t.closest('[data-seg]');
    if (sg) {
      var k = sg.dataset.seg, v = t.dataset.v;
      if (k.indexOf('crop:') === 0) { applyCrop(k.slice(5), v); return; }
      setPath(b, k, /^(radius|box\.border)$/.test(k) ? Number(v) : v);
      if (k === 'size' && b.type === 'image' && v === 'scale' && !b.width) b.width = 100;
      renderEdit(); renderOrder(); later(); return;
    }
    var col = t.closest('[data-colour]');
    if (col && t.dataset.c != null) { setPath(b, col.dataset.colour, t.dataset.c); renderEdit(); later(); return; }
    if (t.dataset.crop != null) { cropOpen = cropOpen === t.dataset.crop ? false : t.dataset.crop; renderEdit(); return; }
    if (t.dataset.unpic != null) { var o = t.dataset.unpic ? b[t.dataset.unpic] : b; ['src', 'name', 'nw', 'nh', 'bytes', 'crop'].forEach(function (k) { delete o[k]; }); o.src = ''; cropOpen = false; renderEdit(); renderOrder(); later(); return; }
    if (t.hasAttribute('data-reset-box')) { delete b.box; renderEdit(); later(); return; }
    var a = t.dataset.act;
    if (a === 'back') { sel = -1; renderOrder(); draw(); showPane('blocks'); }
    if (a === 'up' && sel > 0) { mail.blocks.splice(sel - 1, 0, mail.blocks.splice(sel, 1)[0]); sel--; renderEdit(); renderOrder(); later(); }
    if (a === 'down' && sel < mail.blocks.length - 1) { mail.blocks.splice(sel + 1, 0, mail.blocks.splice(sel, 1)[0]); sel++; renderEdit(); renderOrder(); later(); }
    if (a === 'copy') { var cp = JSON.parse(JSON.stringify(b)); cp.id = uid(); if (originals[b.id]) originals[cp.id] = originals[b.id]; mail.blocks.splice(sel + 1, 0, cp); later(); openBlock(sel + 1); }
    if (a === 'delete') { mail.blocks.splice(sel, 1); sel = -1; renderOrder(); later(); showPane('blocks'); }
  });
  // drag a picture onto the drop zone
  pane.addEventListener('dragover', function (ev) { var d = ev.target.closest('.drop'); if (d) { ev.preventDefault(); d.classList.add('over'); } });
  pane.addEventListener('dragleave', function (ev) { var d = ev.target.closest('.drop'); if (d) d.classList.remove('over'); });
  pane.addEventListener('drop', function (ev) {
    var d = ev.target.closest('.drop'); if (!d) return; ev.preventDefault();
    var f = ev.dataTransfer.files && ev.dataTransfer.files[0]; if (f) addPicture(f, d.dataset.drop);
  });

  /* ---------- pictures: shrunk here, kept in the browser until you send */
  function load(src) {
    return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = function () { no(new Error('That file isn’t a picture I can read.')); }; im.src = src; });
  }
  function draw2(im, sx, sy, sw, sh, maxW, png) {
    var w = Math.min(maxW, sw), h = Math.round(sh * w / sw);
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var g = cv.getContext('2d');
    if (!png) { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }
    g.drawImage(im, sx, sy, sw, sh, 0, 0, w, h);
    return { data: cv.toDataURL(png ? 'image/png' : 'image/jpeg', .86), w: w, h: h };
  }
  async function addPicture(file, prefix) {
    var b = mail.blocks[sel]; if (!b) return;
    if (!/^image\//.test(file.type)) return toast('That file isn’t a picture.', true);
    try {
      var url = URL.createObjectURL(file), im = await load(url);
      var png = file.type === 'image/png' || file.type === 'image/gif';
      var big = draw2(im, 0, 0, im.naturalWidth, im.naturalHeight, 1600, png);   // kept for re-cropping
      URL.revokeObjectURL(url);
      var o = prefix ? b[prefix] : b;
      originals[b.id + prefix] = { data: big.data, png: png };
      var pic = draw2(await load(big.data), 0, 0, big.w, big.h, 1200, png);
      Object.assign(o, { src: pic.data, name: file.name, nw: pic.w, nh: pic.h, bytes: kb(pic.data), crop: 'orig' });
      if (!prefix && !b.alt) b.alt = '';
      renderEdit(); renderOrder(); later();
    } catch (e) { toast(e.message, true); }
  }
  async function applyCrop(prefix, ratio) {
    var b = mail.blocks[sel]; if (!b) return;
    var o = prefix ? b[prefix] : b;
    var orig = originals[b.id + prefix] || { data: shown[o.src] || o.src, png: /^data:image\/png/.test(o.src) };
    try {
      var im = await load(orig.data), W = im.naturalWidth, H = im.naturalHeight, sx = 0, sy = 0, sw = W, sh = H;
      if (ratio !== 'orig') { var r = Number(ratio); if (W / H > r) { sw = Math.round(H * r); sx = Math.round((W - sw) / 2); } else { sh = Math.round(W / r); sy = Math.round((H - sh) / 2); } }
      var pic = draw2(im, sx, sy, sw, sh, 1200, orig.png);
      if (!originals[b.id + prefix]) originals[b.id + prefix] = orig;
      Object.assign(o, { src: pic.data, nw: pic.w, nh: pic.h, bytes: kb(pic.data), crop: ratio });
      renderEdit(); later();
    } catch (e) { toast('Couldn’t crop that picture. Try adding it again.', true); }
  }

  /* ---------- putting pictures on the website: one save for all of them, then wait until they're live */
  async function gh(path, opts) {
    var r = await fetch(GH + path, Object.assign({}, opts, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' }, cache: 'no-store' }));
    if (!r.ok) throw new Error(r.status === 401 ? 'Your login has expired. Log in to the editor again.' : 'Couldn’t save the pictures to your website (' + r.status + ').');
    return r.json();
  }
  async function hash(s) {
    var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return Array.from(new Uint8Array(buf)).slice(0, 6).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
  }
  function slots() {
    var out = [];
    mail.blocks.forEach(function (b) { if (b.type === 'image') out.push(b); if (b.type === 'columns') out.push(b.left, b.right); });
    return out.filter(function (o) { return o && o.src; });
  }
  async function putPictures() {
    var up = {}; try { up = JSON.parse(localStorage.getItem(UP_KEY) || '{}'); } catch (e) {}
    var pending = slots().filter(function (o) { return /^data:/.test(o.src); });
    if (pending.length) {
      var files = [];
      for (var i = 0; i < pending.length; i++) {
        var o = pending[i], h = await hash(o.src);
        var d = new Date(), day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        var url = up[h] || SITE + '/assets/email/campaigns/' + day + '-' + h + (/^data:image\/png/.test(o.src) ? '.png' : '.jpg');
        if (!up[h] && !files.some(function (f) { return f.url === url; })) files.push({ url: url, data: o.src, h: h });
        shown[url] = o.src; o.src = url;
      }
      if (files.length) {
        status('Saving ' + files.length + (files.length === 1 ? ' picture' : ' pictures') + ' to your website…');
        var head = (await gh('/repos/' + REPO + '/git/ref/heads/' + BRANCH)).object.sha;
        var base = (await gh('/repos/' + REPO + '/git/commits/' + head)).tree.sha;
        var tree = [];
        for (var j = 0; j < files.length; j++) {
          var blob = await gh('/repos/' + REPO + '/git/blobs', { method: 'POST', body: JSON.stringify({ content: files[j].data.split(',')[1], encoding: 'base64' }) });
          tree.push({ path: files[j].url.replace(SITE + '/', ''), mode: '100644', type: 'blob', sha: blob.sha });
        }
        var t = await gh('/repos/' + REPO + '/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: base, tree: tree }) });
        var c = await gh('/repos/' + REPO + '/git/commits', { method: 'POST', body: JSON.stringify({ message: 'Email pictures (' + files.length + ')', tree: t.sha, parents: [head] }) });
        await gh('/repos/' + REPO + '/git/refs/heads/' + BRANCH, { method: 'PATCH', body: JSON.stringify({ sha: c.sha }) });
        files.forEach(function (f) { up[f.h] = f.url; });
        try { localStorage.setItem(UP_KEY, JSON.stringify(up)); } catch (e) {}
      }
      save();
    }
    // every picture must load from the website before an email can point at it
    var urls = slots().map(function (o) { return o.src; }).filter(function (u, k, a) { return a.indexOf(u) === k; });
    for (var tries = 0; tries < 45; tries++) {
      var left = [];
      for (var k = 0; k < urls.length; k++) {
        try { var r = await fetch(urls[k].replace(SITE, '') + '?x=' + Date.now(), { method: 'HEAD', cache: 'no-store' }); if (!r.ok) left.push(urls[k]); }
        catch (e) { left.push(urls[k]); }
      }
      if (!left.length) { status(''); return; }
      status('Your pictures are going live on your website. This takes about a minute…');
      await new Promise(function (r) { setTimeout(r, 8000); });
    }
    status('');
    throw new Error('Your pictures still aren’t live on the website. Try again in a few minutes.');
  }

  /* ---------- subject */
  $('f-subject').addEventListener('input', function () { mail.subject = this.value; later(); });
  $('f-preheader').addEventListener('input', function () { mail.preheader = this.value; later(); });
  document.querySelectorAll('[data-tpl]').forEach(function (b) {
    b.addEventListener('click', function () {
      confirmBox('Start again from ' + b.textContent + '?', 'This replaces everything in your email, including any pictures.', 'Replace it', function () { start(M.TEMPLATES[b.dataset.tpl]); toast('Started from the ' + b.textContent + ' template.'); });
    });
  });
  function start(c) {
    mail = JSON.parse(JSON.stringify(M.normalize(c, true)));
    mail.blocks.forEach(function (b) { b.id = b.id || uid(); });
    // keep picture details the template doesn't need
    (c.blocks || []).forEach(function (b, i) { if (mail.blocks[i]) ['name', 'nh', 'bytes', 'crop'].forEach(function (k) { if (b[k] != null) mail.blocks[i][k] = b[k]; }); });
    $('f-subject').value = mail.subject; $('f-preheader').value = mail.preheader;
    sel = -1; renderOrder(); draw(); save();
  }

  /* ---------- client list */
  function renderPeople() {
    var ul = $('people'); ul.textContent = '';
    if (!contacts) return;
    if (!contacts.length) { var e = document.createElement('li'); e.className = 'empty'; e.textContent = 'No clients yet. Add some below.'; ul.append(e); }
    contacts.forEach(function (p) {
      var li = document.createElement('li'); if (p.unsubscribed) li.className = 'unsub';
      var nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = p.firstName || '—';
      var em = document.createElement('span'); em.className = 'em'; em.textContent = p.email;
      li.append(nm, em);
      if (p.unsubscribed) { var o = document.createElement('span'); o.className = 'off'; o.textContent = 'Unsubscribed'; li.append(o); }
      var x = document.createElement('button'); x.className = 'ib del'; x.type = 'button'; x.innerHTML = svg('trash'); x.setAttribute('aria-label', 'Remove ' + p.email);
      x.addEventListener('click', function () {
        confirmBox('Remove ' + (p.firstName || p.email) + '?', p.email + ' won’t get your emails any more.', 'Remove', async function () {
          try { await call('remove', { id: p.id }); contacts = contacts.filter(function (q) { return q.id !== p.id; }); renderPeople(); }
          catch (err) { toast(err.message, true); }
        });
      });
      li.append(x); ul.append(li);
    });
    var live = contacts.filter(function (p) { return !p.unsubscribed; }).length, off = contacts.length - live;
    $('count').textContent = '';
    var b = document.createElement('b'); b.textContent = live + (live === 1 ? ' client' : ' clients');
    $('count').append(b, ' will get your emails' + (off ? ' · ' + off + ' unsubscribed' : ''));
    checkReady();
  }
  async function loadPeople() {
    try {
      var j = await call('contacts');
      contacts = j.contacts || [];
      if (j.from) $('send-note').textContent = 'From ' + j.from.replace(/\s*<.*$/, '') + ' · replies come to you';
      renderPeople();
    } catch (e) {
      $('count').textContent = e.message;
      if (/log in/i.test(e.message)) { try { localStorage.removeItem(TOKEN_KEY); } catch (x) {} }
    }
  }
  function parseLines(text) {
    var out = [], bad = [];
    text.split(/\n/).map(function (l) { return l.trim(); }).filter(Boolean).forEach(function (l) {
      var m = l.match(/[^\s<>,;"]+@[^\s<>,;"]+\.[^\s<>,;"]+/);
      if (!m) { bad.push(l); return; }
      var name = l.replace(m[0], '').replace(/[<>,;"()]/g, ' ').trim().split(/\s+/)[0] || '';
      out.push({ email: m[0].toLowerCase(), firstName: name });
    });
    return { out: out, bad: bad };
  }
  $('add-btn').addEventListener('click', async function () {
    var p = parseLines($('f-add').value);
    if (!p.out.length) { toast(p.bad.length ? 'I couldn’t find an email address on those lines.' : 'Type a name and email first.', true); return; }
    var btn = this; btn.disabled = true;
    var known = {}; (contacts || []).forEach(function (c) { known[c.email] = 1; });
    var todo = p.out.filter(function (c) { return !known[c.email]; }), done = 0, failed = [];
    for (var i = 0; i < todo.length; i++) {
      $('add-status').textContent = 'Adding ' + (i + 1) + ' of ' + todo.length + '…';
      try { await call('add', todo[i]); done++; } catch (e) { failed.push(todo[i].email + ': ' + e.message); }
      await new Promise(function (r) { setTimeout(r, 600); });   // Resend allows about two requests a second
    }
    btn.disabled = false; $('add-status').textContent = '';
    $('f-add').value = failed.map(function (f) { return f.split(':')[0]; }).concat(p.bad).join('\n');
    var skipped = p.out.length - todo.length;
    toast(((done ? 'Added ' + done + '.' : '') + (skipped ? ' ' + skipped + ' already on the list.' : '') + (failed.length ? ' ' + failed.length + ' didn’t work: ' + failed[0] : '') + (p.bad.length ? ' Some lines had no email.' : '')).trim(), !!(failed.length || p.bad.length));
    loadPeople();
  });

  /* ---------- sending */
  function problem() {
    if (!mail.subject.trim()) return 'Add a subject line (under Subject).';
    var real = M.normalize(forPreview(), true).blocks.filter(function (b) {
      return (b.type === 'heading' || b.type === 'text') ? b.text.trim() : b.type === 'image' ? b.src : b.type === 'columns' || b.type === 'button' || b.type === 'social';
    });
    if (!real.length) return 'Your email is empty.';
    var btn = mail.blocks.find(function (b) { return b.type === 'button' && (!String(b.label || '').trim() || !M.safeUrl(b.url)); });
    if (btn) return 'A button needs text and a link.';
    return '';
  }
  function checkReady() {
    var p = problem(), live = contacts ? contacts.filter(function (q) { return !q.unsubscribed; }).length : 0;
    $('test-btn').disabled = busy || !!p;
    $('send-btn').disabled = busy || !!p || !live;
    $('send-label').textContent = live ? 'Send to ' + live + (live === 1 ? ' client' : ' clients') : 'Send to clients';
    $('test-btn').title = $('send-btn').title = p || (live ? '' : 'Add some clients first');
  }
  async function deliver(action, done) {
    busy = true; checkReady();
    try {
      await putPictures();
      var j = await call(action, { email: mail });
      done(j);
    } catch (e) { status(''); toast(e.message, true); }
    busy = false; checkReady(); draw();
  }
  $('test-btn').addEventListener('click', function () {
    if (problem()) return toast(problem(), true);
    deliver('test', function (j) { toast('Test sent to ' + j.to + '. Check your inbox.'); });
  });
  $('send-btn').addEventListener('click', function () {
    if (problem()) return toast(problem(), true);
    var live = contacts.filter(function (q) { return !q.unsubscribed; }).length;
    confirmBox('Send to ' + live + (live === 1 ? ' client?' : ' clients?'), '“' + mail.subject.replace(M.FIRST, 'their name') + '” goes out now, to everyone on your list who hasn’t unsubscribed. This can’t be undone.', 'Send it', function () {
      deliver('send', function () { toast('Sent! It’s on its way to ' + live + (live === 1 ? ' client.' : ' clients.')); });
    });
  });

  /* ---------- confirm box */
  var onYes = null;
  function confirmBox(title, text, yes, fn) {
    $('c-title').textContent = title; $('c-text').textContent = text;
    $('c-yes').querySelector('.pt').textContent = yes; onYes = fn;
    $('confirm').showModal();
  }
  $('c-no').addEventListener('click', function () { $('confirm').close(); });
  $('c-yes').addEventListener('click', function () { $('confirm').close(); if (onYes) onYes(); onYes = null; });

  /* ---------- start: the last draft, or the Christmas template */
  var draft = null;
  try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) {}
  start(draft || M.TEMPLATES.christmas);
  loadPeople();
})();
