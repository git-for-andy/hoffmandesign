/* Client emails: the screen at /admin/mail/.
   Uses the editor's login, previews with the same template that sends (template.js),
   and talks to netlify/functions/mail.js, which sends through Resend. */
(function () {
  'use strict';
  var TOKEN_KEY = 'hd-editor-token', DRAFT_KEY = 'hd-mail-draft';
  var REPO = 'git-for-andy/hoffmandesign', SITE = 'https://hoffmandesign.com.au';
  var API = '/.netlify/functions/mail';
  var M = window.HDMail;
  var $ = function (id) { return document.getElementById(id); };

  var token = null;
  try { token = localStorage.getItem(TOKEN_KEY); } catch (e) {}
  if (!token) { $('gate').hidden = false; return; }
  $('app').hidden = false;

  var FIELDS = { subject: 'f-subject', preheader: 'f-preheader', heading: 'f-heading', imageAlt: 'f-imagealt', body: 'f-body', buttonLabel: 'f-btnlabel', buttonUrl: 'f-btnurl', signoff: 'f-signoff' };
  var state = { image: '', photo: true };
  var picPreview = '';          // the picture as it looks right now (shown before it's live on the website)
  var picLive = true;           // false while a new picture is still on its way to the website
  var contacts = null, sending = false;

  // ---------- small helpers
  var toastT;
  function toast(msg, bad) {
    var t = $('toast'); t.textContent = msg; t.classList.toggle('bad', !!bad); t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, bad ? 7000 : 4000);
  }
  async function call(action, data) {
    var res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(Object.assign({ action: action }, data || {})) });
    var j = {}; try { j = await res.json(); } catch (e) {}
    if (!res.ok) throw new Error(j.error || 'Something went wrong (' + res.status + ').');
    return j;
  }
  function content() {
    var c = { image: state.image, photo: $('f-photo').checked };
    Object.keys(FIELDS).forEach(function (k) { c[k] = $(FIELDS[k]).value; });
    return c;
  }
  function fill(c) {
    Object.keys(FIELDS).forEach(function (k) { $(FIELDS[k]).value = c[k] || ''; });
    $('f-photo').checked = c.photo !== false;
    state.image = c.image || ''; picPreview = state.image; picLive = true;
    showPic();
  }
  function save() { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(content())); } catch (e) {} }

  // ---------- preview
  var drawT;
  function draw() {
    var c = content();
    if (picPreview) c.image = picPreview;
    var out = M.render(c, { first: 'Sarah', firstText: 'Sarah', unsubscribe: '#' });
    $('preview').srcdoc = out.html;
    var subj = (c.subject || '').replace(M.FIRST, 'Sarah');
    $('meta').innerHTML = '';
    var b = document.createElement('b'); b.textContent = subj || '(no subject yet)';
    $('meta').append('Subject: ', b, c.preheader ? ' · ' + c.preheader : '', ' · shown here for a client called Sarah');
    checkReady();
  }
  // the preview grows to the email's own height, so there's no empty space under it
  $('preview').addEventListener('load', function () {
    try { var d = $('preview').contentDocument; $('preview').style.height = Math.max(400, d.documentElement.scrollHeight) + 'px'; } catch (e) {}
  });
  document.querySelectorAll('[data-size]').forEach(function (b) { b.addEventListener('click', function () { setTimeout(function () { $('preview').dispatchEvent(new Event('load')); }, 350); }); });
  function later() { clearTimeout(drawT); drawT = setTimeout(function () { draw(); save(); }, 200); }
  Object.keys(FIELDS).forEach(function (k) { $(FIELDS[k]).addEventListener('input', later); });
  $('f-photo').addEventListener('change', later);
  document.querySelectorAll('[data-size]').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('[data-size]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      $('frame').classList.toggle('phone', b.dataset.size === 'phone');
    });
  });
  document.querySelectorAll('[data-tpl]').forEach(function (b) {
    b.addEventListener('click', function () {
      var c = content();
      var hasWork = (c.body.trim() || c.subject.trim() || c.heading.trim());
      if (hasWork) {
        confirmBox('Start again?', 'This replaces what you’ve written with the ' + b.textContent + ' template.', 'Replace it', function () { fill(M.TEMPLATES[b.dataset.tpl]); draw(); save(); });
        return;
      }
      fill(M.TEMPLATES[b.dataset.tpl]); draw(); save();
    });
  });

  // ---------- picture: shrunk in the browser, then saved to the website so every inbox can load it
  function showPic() {
    $('pic-thumb').hidden = !picPreview; if (picPreview) $('pic-thumb').src = picPreview;
    $('pic-remove').hidden = !picPreview;
    $('pic-label').textContent = picPreview ? 'Change picture' : 'Add a picture';
    $('alt-label').hidden = $('f-imagealt').hidden = !picPreview;
    if (!picPreview) $('pic-status').textContent = '';
  }
  function shrink(file) {
    return new Promise(function (ok, no) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var w = Math.min(1200, img.naturalWidth), h = Math.round(img.naturalHeight * w / img.naturalWidth);
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url); ok(cv.toDataURL('image/jpeg', .85));
      };
      img.onerror = function () { URL.revokeObjectURL(url); no(new Error('That file isn’t a picture I can read.')); };
      img.src = url;
    });
  }
  $('f-image').addEventListener('change', async function () {
    var f = this.files && this.files[0]; this.value = '';
    if (!f) return;
    try {
      var data = await shrink(f);
      picPreview = data; picLive = false; showPic(); draw();
      $('pic-status').textContent = 'Saving to your website…';
      var d = new Date(), stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      var path = 'assets/email/campaigns/' + stamp + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
      var res = await fetch('https://api.github.com/repos/' + REPO + '/contents/' + path, {
        method: 'PUT',
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Email picture ' + path.split('/').pop(), content: data.split(',')[1], branch: 'main' })
      });
      if (!res.ok) throw new Error(res.status === 401 ? 'Your login has expired. Log in to the editor again.' : 'Couldn’t save the picture (' + res.status + ').');
      state.image = SITE + '/' + path; save();
      waitLive('/' + path);
    } catch (e) { picPreview = state.image; picLive = true; showPic(); draw(); toast(e.message, true); }
  });
  $('pic-remove').addEventListener('click', function () { state.image = ''; picPreview = ''; picLive = true; $('f-imagealt').value = ''; showPic(); draw(); save(); });
  // the website takes a minute to publish the picture; sending waits until it's there
  function waitLive(path) {
    var tries = 0;
    $('pic-status').textContent = 'Going live on your website (about a minute)…';
    checkReady();
    (function poll() {
      fetch(path + '?x=' + Date.now(), { method: 'HEAD', cache: 'no-store' }).then(function (r) {
        if (r.ok && SITE + path === state.image) { picLive = true; $('pic-status').textContent = 'Ready'; checkReady(); return; }
        if (SITE + path !== state.image) return;
        if (++tries > 40) { $('pic-status').textContent = 'Still not live. Try again in a few minutes.'; return; }
        setTimeout(poll, 8000);
      }).catch(function () { setTimeout(poll, 8000); });
    })();
  }

  // ---------- client list
  function renderPeople() {
    var ul = $('people'); ul.textContent = '';
    if (!contacts) return;
    if (!contacts.length) { var e = document.createElement('li'); e.className = 'empty'; e.textContent = 'No clients yet. Add some below.'; ul.append(e); $('add').open = true; }
    contacts.forEach(function (p) {
      var li = document.createElement('li'); if (p.unsubscribed) li.className = 'unsub';
      var nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = p.firstName || '—';
      var em = document.createElement('span'); em.className = 'em'; em.textContent = p.email;
      li.append(nm, em);
      if (p.unsubscribed) { var o = document.createElement('span'); o.className = 'off'; o.textContent = 'Unsubscribed'; li.append(o); }
      var x = document.createElement('button'); x.className = 'x'; x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Remove ' + p.email);
      x.addEventListener('click', function () {
        confirmBox('Remove ' + (p.firstName || p.email) + '?', p.email + ' won’t get your emails any more.', 'Remove', async function () {
          try { await call('remove', { id: p.id }); contacts = contacts.filter(function (q) { return q.id !== p.id; }); renderPeople(); }
          catch (err) { toast(err.message, true); }
        });
      });
      li.append(x); ul.append(li);
    });
    var live = contacts.filter(function (p) { return !p.unsubscribed; }).length, off = contacts.length - live;
    $('count').innerHTML = '';
    var b = document.createElement('b'); b.textContent = live + (live === 1 ? ' client' : ' clients');
    $('count').append(b, ' will get this email' + (off ? ' · ' + off + ' unsubscribed' : ''));
    checkReady();
  }
  async function loadPeople() {
    try {
      var j = await call('contacts');
      contacts = j.contacts || [];
      if (j.from) $('send-note').textContent = 'Sends from ' + j.from + '. Replies come to your inbox.';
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
    btn.disabled = false;
    $('add-status').textContent = '';
    $('f-add').value = failed.map(function (f) { return f.split(':')[0]; }).concat(p.bad).join('\n');
    var skipped = p.out.length - todo.length;
    toast((done ? 'Added ' + done + '.' : '') + (skipped ? ' ' + skipped + ' already on the list.' : '') + (failed.length ? ' ' + failed.length + ' didn’t work: ' + failed[0] : '') + (p.bad.length ? ' Some lines had no email.' : ''), !!(failed.length || p.bad.length));
    loadPeople();
  });

  // ---------- sending
  function problem() {
    var c = content();
    if (!c.subject.trim()) return 'Add a subject.';
    if (!c.body.trim() && !c.heading.trim()) return 'Write your message.';
    if (c.buttonLabel.trim() && !M.safeUrl(c.buttonUrl)) return 'Add a link for the button.';
    if (!picLive) return 'Waiting for the picture to go live…';
    return '';
  }
  function checkReady() {
    var p = problem(), live = contacts ? contacts.filter(function (q) { return !q.unsubscribed; }).length : 0;
    $('test-btn').disabled = sending || !!p;
    $('send-btn').disabled = sending || !!p || !live;
    $('send-label').textContent = live ? 'Send to ' + live + (live === 1 ? ' client' : ' clients') : 'Send to clients';
    $('send-btn').title = p || (live ? '' : 'Add some clients first');
  }
  $('test-btn').addEventListener('click', async function () {
    if (problem()) return toast(problem(), true);
    sending = true; checkReady();
    try { var j = await call('test', { email: content() }); toast('Test sent to ' + j.to + '. Check your inbox.'); }
    catch (e) { toast(e.message, true); }
    sending = false; checkReady();
  });
  $('send-btn').addEventListener('click', function () {
    if (problem()) return toast(problem(), true);
    var live = contacts.filter(function (q) { return !q.unsubscribed; }).length;
    confirmBox('Send to ' + live + (live === 1 ? ' client?' : ' clients?'), '“' + content().subject.replace(M.FIRST, 'their name') + '” goes out now, to everyone on your list who hasn’t unsubscribed. This can’t be undone.', 'Send it', async function () {
      sending = true; checkReady();
      try { await call('send', { email: content() }); toast('Sent! It’s on its way to ' + live + (live === 1 ? ' client.' : ' clients.')); }
      catch (e) { toast(e.message, true); }
      sending = false; checkReady();
    });
  });

  // ---------- confirm box
  var onYes = null;
  function confirmBox(title, text, yes, fn) {
    $('c-title').textContent = title; $('c-text').textContent = text;
    $('c-yes').querySelector('.pt').textContent = yes; onYes = fn;
    $('confirm').showModal();
  }
  $('c-no').addEventListener('click', function () { $('confirm').close(); });
  $('c-yes').addEventListener('click', function () { $('confirm').close(); if (onYes) onYes(); onYes = null; });

  // ---------- start: last draft, or the Christmas template
  var draft = null;
  try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) {}
  fill(draft || M.TEMPLATES.christmas);
  draw();
  loadPeople();
})();
