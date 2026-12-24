/* Hoffman Design editor.
   - Logs in with GitHub through Netlify (the same login the old Decap editor used).
   - Reads content/projects.json, content/site.json, content/brief.json and content/testimonials.json from the repository.
   - Publish = one commit with every changed file and new photo, straight to the main branch.
     Netlify then rebuilds the site (project pages and sitemap included) in about a minute.
   Plain JavaScript, no build step except the stylesheet (admin/src). */
{
  const REPO = 'git-for-andy/hoffmandesign';
  const BRANCH = 'main';
  const SITE_ID = 'hoffmandesign.com.au';       // Netlify site that holds the GitHub login app
  const AUTH_URL = 'https://api.netlify.com/auth';
  const AUTH_ORIGIN = 'https://api.netlify.com';
  const GH = 'https://api.github.com';
  const TOKEN_KEY = 'hd-editor-token';
  const FILES = { projects: 'content/projects.json', site: 'content/site.json', brief: 'content/brief.json', testimonials: 'content/testimonials.json' };
  const UPLOAD_DIR = 'assets/uploads';
  const MAX_CLIP = 12e6;                         // biggest clip the editor accepts
  const MAX_EDGE = 2400;                         // new photos are resized to this many pixels on the long edge

  const app = document.getElementById('app');
  const modal = document.getElementById('modal');
  const modalBox = document.getElementById('modal-box');

  let token = null, user = null;
  let data = null;            // { projects: {projects:[...]}, site: {...}, brief: {steps:[...]}, testimonials: {title, intro, style, items:[...]} }
  let orig = null;            // JSON text of each part as last loaded or published
  let origText = {};          // JSON text of each whole file as last loaded or published
  let fileSha = {};           // content file -> blob sha it was loaded at (to spot edits made elsewhere)
  let existingUploads = new Set();
  const origProject = new WeakMap();
  let origOrder = [];
  const uploads = {};         // '/assets/uploads/x.jpg' -> { dataUrl, base64 }
  const fresh = new WeakSet();
  let view = { tab: 'portfolio', project: null, step: null, quote: null };
  let busy = false;

  /* ---------- helpers ---------- */
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const src = (p) => (p && uploads[p] ? uploads[p].dataUrl : String(p || ''));
  const isClip = (p) => /\.mp4$/i.test(p || '');   // a short video rather than a photo
  const thumb = (p) => isClip(p) ? '<video src="' + esc(src(p)) + '#t=0.1" muted playsinline preload="metadata" class="pointer-events-none"></video>' : '<img src="' + esc(src(p)) + '" alt="" draggable="false" loading="lazy">';
  const get = (path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), data);
  const set = (path, val) => { const ks = path.split('.'); const last = ks.pop(); const o = ks.reduce((a, k) => a[k], data); o[last] = val; };
  const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));
  const pretty = (obj) => JSON.stringify(obj, null, 2) + '\n';   // same format as the files in the repository
  const b64ToText = (b64) => new TextDecoder('utf-8').decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
  const icon = {
    back: '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    plus: '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    x: '<svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    grid: '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/></svg>',
    text: '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
    ask: '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.4"/></svg>',
    photo: '<svg viewBox="0 0 24 24" class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 8"/></svg>',
    chev: '<svg viewBox="0 0 24 24" class="w-5 h-5 opacity-40" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
    quote: '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="currentColor"><path d="M10 6.5C6.6 7.4 4.5 10 4.5 13.6V18h5.3v-5.3H7.2c.2-2 1.4-3.4 3.3-4zM19.5 6.5c-3.4.9-5.5 3.5-5.5 7.1V18h5.3v-5.3h-2.6c.2-2 1.4-3.4 3.3-4z"/></svg>',
    up: '<svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
    user: '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5c1.4-3 4-4.5 7-4.5s5.6 1.5 7 4.5"/></svg>'
  };

  /* ---------- the Page text screen, grouped like the website ---------- */
  const SITE = [
    { title: 'Top of the home page', fields: [
      { k: 'hero_title', label: 'Headline', type: 'text', rows: 2, hint: 'Press Enter for a new line.' },
      { k: 'hero_intro', label: 'Intro', type: 'text' } ] },
    { title: 'About', fields: [
      { k: 'about_quote', label: 'Quote', type: 'text', hint: 'Wrap a word in **double stars** to make it bold, e.g. **simple**. Make a link with [word](#contact) or [word](/work). Leave a blank line to start a new paragraph.' },
      { k: 'about_photo', label: 'Photo', type: 'image' },
      { k: 'about_photo_alt', label: 'Photo description', type: 'string', hint: 'Read out by screen readers.' } ] },
    { title: 'Contact', fields: [
      { k: 'contact_intro', label: 'Intro', type: 'text' },
      { k: 'message_title', label: 'Message card heading', type: 'string' },
      { k: 'brief_title', label: 'Brief card heading', type: 'string' },
      { k: 'brief_text', label: 'Brief card text', type: 'text' },
      { k: 'brief_note', label: 'Brief card note (black box)', type: 'text' },
      { k: 'brief_chips', label: 'Brief card chips', type: 'list', one: 'chip' } ] },
    { title: 'Footer', fields: [
      { k: 'instagram_url', label: 'Instagram link', type: 'string' },
      { k: 'facebook_url', label: 'Facebook link', type: 'string' },
      { k: 'copyright', label: 'Copyright line', type: 'string' },
      { k: 'acknowledgement', label: 'Acknowledgement of Country', type: 'text' } ] }
  ];

  /* ---------- GitHub ---------- */
  class GhError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
  async function gh(path, opts) {
    const res = await fetch(GH + path, Object.assign({}, opts, {
      headers: Object.assign({ Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
        opts && opts.body ? { 'Content-Type': 'application/json' } : {}),
      cache: 'no-store'
    }));
    if (!res.ok) {
      let msg = res.statusText; try { msg = (await res.json()).message || msg; } catch (e) {}
      if (res.status === 401) { signOut(); throw new GhError(401, 'Your login has expired. Please log in again.'); }
      throw new GhError(res.status, msg);
    }
    return res.status === 204 ? null : res.json();
  }
  const headCommit = async () => (await gh('/repos/' + REPO + '/git/ref/heads/' + BRANCH)).object.sha;
  const readFile = async (path, ref) => {
    const f = await gh('/repos/' + REPO + '/contents/' + path + '?ref=' + ref);
    return { text: b64ToText(f.content), sha: f.sha };
  };

  async function load() {
    const ref = await headCommit();
    const names = Object.keys(FILES);
    const files = await Promise.all(names.map((n) => readFile(FILES[n], ref)));
    data = {}; fileSha = {};
    names.forEach((n, i) => { data[n] = JSON.parse(files[i].text); fileSha[n] = files[i].sha; });
    try {
      const list = await gh('/repos/' + REPO + '/contents/' + UPLOAD_DIR + '?ref=' + ref);
      existingUploads = new Set(list.map((f) => '/' + f.path));
    } catch (e) { existingUploads = new Set(); }
    baseline();
  }
  function baseline() {
    orig = { projects: JSON.stringify(data.projects), site: JSON.stringify(data.site), brief: data.brief.steps.map((s) => JSON.stringify(s)), testimonials: JSON.stringify(data.testimonials) };
    origText = { projects: orig.projects, site: orig.site, brief: JSON.stringify(data.brief), testimonials: orig.testimonials };
    data.projects.projects.forEach((p) => origProject.set(p, JSON.stringify(p)));
    origOrder = data.projects.projects.slice();
  }

  /* lists are tidied before saving: empty boxes are dropped */
  function cleaned() {
    const out = JSON.parse(JSON.stringify(data));
    const trim = (a) => (Array.isArray(a) ? a.filter((v) => String(v || '').trim() !== '') : a);
    out.projects.projects.forEach((p) => { ['paragraphs', 'deliverables', 'images'].forEach((k) => { p[k] = trim(p[k]) || []; }); p.title = String(p.title || '').trim(); p.slug = String(p.slug || '').trim(); });
    out.site.brief_chips = trim(out.site.brief_chips);
    out.brief.steps.forEach((s) => { if ('options' in s) s.options = trim(s.options); });
    // kind words: tidy spaces, keep blank lines between paragraphs, drop quotes left completely empty
    const tidy = (v) => String(v || '').replace(/\r/g, '').split(/\n\s*\n/).map((par) => par.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n\n');
    out.testimonials.items = (out.testimonials.items || []).map((t) => Object.assign(t, { quote: tidy(t.quote), short: tidy(t.short), name: String(t.name || '').trim(), business: String(t.business || '').trim() }))
      .filter((t) => t.quote || t.name || t.short || t.business);
    return out;
  }

  async function publish(message) {
    const head = await headCommit();
    const clean = cleaned();
    const changedFiles = Object.keys(FILES).filter((k) => JSON.stringify(clean[k]) !== origText[k]);
    // stop if someone changed the same files since the editor loaded them (e.g. from another device)
    for (const n of changedFiles) {
      const now = await gh('/repos/' + REPO + '/contents/' + FILES[n] + '?ref=' + head);
      if (now.sha !== fileSha[n]) throw new GhError(409, 'conflict');
    }
    const baseTree = (await gh('/repos/' + REPO + '/git/commits/' + head)).tree.sha;
    const entries = [];
    const usedUploads = new Set(JSON.stringify(clean).match(/\/assets\/uploads\/[^"]+/g) || []);
    for (const path of Object.keys(uploads)) {
      if (!usedUploads.has(path)) continue;   // photo added then removed again: don't upload it
      const blob = await gh('/repos/' + REPO + '/git/blobs', { method: 'POST', body: JSON.stringify({ content: uploads[path].base64, encoding: 'base64' }) });
      entries.push({ path: path.replace(/^\//, ''), mode: '100644', type: 'blob', sha: blob.sha });
    }
    const newSha = {};
    for (const n of changedFiles) {
      const blob = await gh('/repos/' + REPO + '/git/blobs', { method: 'POST', body: JSON.stringify({ content: pretty(clean[n]), encoding: 'utf-8' }) });
      entries.push({ path: FILES[n], mode: '100644', type: 'blob', sha: blob.sha });
      newSha[n] = blob.sha;
    }
    if (!entries.length) return;
    const tree = await gh('/repos/' + REPO + '/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: baseTree, tree: entries }) });
    const commit = await gh('/repos/' + REPO + '/git/commits', { method: 'POST', body: JSON.stringify({ message: message, tree: tree.sha, parents: [head] }) });
    await gh('/repos/' + REPO + '/git/refs/heads/' + BRANCH, { method: 'PATCH', body: JSON.stringify({ sha: commit.sha, force: false }) });
    Object.assign(fileSha, newSha);
    Object.keys(uploads).forEach((p) => { if (usedUploads.has(p)) existingUploads.add(p); });
    data = clean;
  }

  /* ---------- login ---------- */
  function signIn() {
    return new Promise((resolve, reject) => {
      const w = 960, h = 600;
      const url = AUTH_URL + '?provider=github&site_id=' + encodeURIComponent(SITE_ID) + '&scope=repo';
      const win = window.open(url, 'Netlify Authorization', 'width=' + w + ',height=' + h + ',top=' + (screen.height / 2 - h / 2) + ',left=' + (screen.width / 2 - w / 2));
      if (!win) { reject(new Error('popup')); return; }
      let done = false;
      const onAuth = (e) => {
        if (e.origin !== AUTH_ORIGIN || typeof e.data !== 'string') return;
        const ok = e.data.match(/^authorization:github:success:(.+)$/);
        const bad = e.data.match(/^authorization:github:error:(.+)$/);
        if (!ok && !bad) return;
        done = true; window.removeEventListener('message', onAuth); try { win.close(); } catch (er) {}
        if (ok) resolve(JSON.parse(ok[1]).token); else reject(new Error('denied'));
      };
      const onHandshake = (e) => {
        if (e.origin !== AUTH_ORIGIN || e.data !== 'authorizing:github') return;
        window.removeEventListener('message', onHandshake);
        window.addEventListener('message', onAuth);
        win.postMessage(e.data, e.origin);
      };
      window.addEventListener('message', onHandshake);
      const timer = setInterval(() => { if (win.closed) { clearInterval(timer); if (!done) { window.removeEventListener('message', onHandshake); window.removeEventListener('message', onAuth); reject(new Error('closed')); } } }, 600);
    });
  }
  function signOut() {
    token = null; user = null;
    try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
  }
  async function checkAccess() {
    user = await gh('/user');
    const repo = await gh('/repos/' + REPO);
    if (!repo.permissions || !repo.permissions.push) throw new GhError(403, 'noaccess');
  }

  function loginScreen(msg) {
    app.innerHTML = '<div class="min-h-screen bg-neutral text-neutral-content flex flex-col items-center justify-center gutter py-12">' +
      '<img src="/admin/logo-white.svg" alt="Hoffman Design" class="h-8 w-auto mb-10">' +
      '<div class="card bg-base-100 text-base-content w-full max-w-sm rounded-3xl shadow-xl"><div class="card-body p-7 gap-4 items-center text-center">' +
      '<h1 class="text-2xl font-extrabold tracking-tight">Website editor</h1>' +
      '<p class="text-[15px] text-base-content/65">Log in with the GitHub account that looks after hoffmandesign.com.au.</p>' +
      (msg ? '<div class="alert alert-error text-sm py-2.5 text-left">' + esc(msg) + '</div>' : '') +
      '<button class="btn btn-primary btn-block h-12 mt-1" data-act="login">Log in with GitHub</button>' +
      '<a class="link link-hover text-sm text-base-content/55" href="/">Back to the website</a></div></div></div>';
  }
  function loadingScreen(text) {
    app.innerHTML = '<div class="min-h-screen flex flex-col items-center justify-center gap-4"><span class="loading loading-spinner loading-lg text-primary"></span><p class="font-semibold text-base-content/70">' + esc(text) + '</p></div>';
  }
  async function start() {
    loadingScreen('Opening your content…');
    try {
      await checkAccess();
      await load();
      render();
    } catch (e) {
      if (e.status === 403 && e.message === 'noaccess') { signOut(); loginScreen('This GitHub account can’t edit the website. Log in with the account that owns it.'); }
      else if (e.status === 401) loginScreen(e.message);
      else app.innerHTML = '<div class="min-h-screen flex items-center justify-center gutter"><div class="card bg-base-100 max-w-sm w-full rounded-3xl"><div class="card-body gap-4 text-center items-center"><h1 class="text-xl font-bold">Couldn’t open your content</h1><p class="text-[15px] text-base-content/65">Check your internet connection and try again.</p><button class="btn btn-primary" data-act="retry">Try again</button></div></div></div>';
    }
  }

  /* ---------- what has changed ---------- */
  function changes() {
    const out = [];
    const list = data.projects.projects;
    list.forEach((p) => {
      if (!origProject.has(p)) out.push('New project: ' + (p.title || 'Untitled'));
      else if (origProject.get(p) !== JSON.stringify(p)) out.push((p.title || 'Untitled') + ' edited');
    });
    origOrder.forEach((p) => { if (!list.includes(p)) out.push('Deleted: ' + (JSON.parse(origProject.get(p)).title || 'project')); });
    const kept = list.filter((p) => origOrder.includes(p));
    const was = origOrder.filter((p) => list.includes(p));
    if (kept.some((p, i) => p !== was[i])) out.push('Project order changed');
    if (JSON.stringify(data.site) !== orig.site) out.push('Page text edited');
    data.brief.steps.forEach((s, i) => { if (JSON.stringify(s) !== orig.brief[i]) out.push('Brief question ' + (i + 1) + ' edited'); });
    if (JSON.stringify(data.testimonials) !== orig.testimonials) out.push('Kind words edited');
    const added = Object.keys(uploads).filter((p) => !existingUploads.has(p)), clips = added.filter(isClip).length;
    if (added.length > clips) out.push(plural(added.length - clips, 'new photo') + ' to upload');
    if (clips) out.push(plural(clips, 'new clip') + ' to upload');
    return out;
  }
  const projectEdited = (p) => !origProject.has(p) || origProject.get(p) !== JSON.stringify(p);

  function problems() {
    const out = []; const seen = {};
    data.projects.projects.forEach((p) => {
      const name = String(p.title || '').trim() || 'A project';
      if (!String(p.title || '').trim()) out.push('A project has no name.');
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(p.slug || '').trim())) out.push(name + ': the web address can only use lowercase letters, numbers and hyphens.');
      if (seen[p.slug]) out.push(name + ': another project already uses the web address “' + p.slug + '”.');
      seen[p.slug] = 1;
      if (!p.hero) out.push(name + ': add a main image.');
    });
    if (!data.site.about_photo) out.push('Page text: add an About photo.');
    data.testimonials.items.forEach((t, i) => {
      const empty = !String(t.quote || '').trim() && !String(t.name || '').trim() && !String(t.short || '').trim() && !String(t.business || '').trim();
      if (empty) return;   // an untouched new quote is simply left out
      const who = String(t.name || '').trim() || 'Quote ' + (i + 1);
      if (!String(t.quote || '').trim()) out.push('Kind words: ' + who + ' has no quote.');
      if (!String(t.name || '').trim()) out.push('Kind words: quote ' + (i + 1) + ' needs a name.');
      if ((String(t.quote || '').match(/\*\*/g) || []).length % 2) out.push('Kind words: ' + who + ' has an unpaired ** in the quote.');
    });
    return out;
  }

  /* ---------- small pieces ---------- */
  const field = (label, inner, hint) =>
    '<div class="form-control w-full"><div class="label pb-1.5 pt-0"><span class="label-text font-semibold text-[15px]">' + esc(label) + '</span></div>' + inner +
    (hint ? '<div class="label pt-1.5 pb-0"><span class="label-text-alt text-base-content/60 text-[13px] leading-snug">' + hint + '</span></div>' : '') + '</div>';
  const input = (path, ph) => '<input class="input input-bordered w-full bg-base-100 focus:input-primary" data-path="' + path + '" value="' + esc(get(path)) + '" placeholder="' + esc(ph || '') + '">';
  const area = (path, rows) => '<textarea class="textarea textarea-bordered w-full bg-base-100 focus:textarea-primary" rows="' + (rows || 3) + '" data-path="' + path + '">' + esc(get(path)) + '</textarea>';
  const card = (title, body, sub) =>
    '<section class="card bg-base-100 shadow-sm rounded-box"><div class="card-body p-5 sm:p-6 gap-4">' +
    '<div><h2 class="text-lg font-bold leading-tight">' + esc(title) + '</h2>' + (sub ? '<p class="text-sm text-base-content/60 mt-1">' + sub + '</p>' : '') + '</div>' + body + '</div></section>';

  function imageField(path, aspect) {
    const v = get(path);
    if (!v) return '<button type="button" class="tile w-full max-w-xs ' + (aspect || 'aspect-[4/3]') + ' rounded-2xl border-2 border-dashed border-base-300 flex flex-col items-center justify-center gap-2 text-base-content/60 hover:border-primary hover:text-primary" data-act="img-pick" data-path="' + path + '">' + icon.photo + '<span class="font-semibold text-sm">Choose a photo</span></button>';
    return '<div class="flex flex-col sm:flex-row sm:items-end gap-3"><button type="button" class="tile w-full max-w-xs ' + (aspect || 'aspect-[4/3]') + ' rounded-2xl overflow-hidden bg-base-200" data-act="img-pick" data-path="' + path + '" aria-label="Change photo"><img src="' + esc(src(v)) + '" alt=""></button>' +
      '<div class="flex gap-2"><button type="button" class="btn btn-sm btn-secondary" data-act="img-pick" data-path="' + path + '">Change</button><button type="button" class="btn btn-sm btn-ghost" data-act="img-clear" data-path="' + path + '">Remove</button></div></div>';
  }

  function clipField(path) {
    const v = get(path);
    if (!v) return '<button type="button" class="btn btn-sm btn-secondary self-start" data-act="clip-pick" data-path="' + path + '">Choose a clip</button>';
    return '<div class="flex flex-col sm:flex-row sm:items-end gap-3"><button type="button" class="tile w-full aspect-[4/5] max-w-[220px] rounded-2xl overflow-hidden bg-base-200" data-act="clip-pick" data-path="' + path + '" aria-label="Change clip">' + thumb(v) + '</button>' +
      '<div class="flex gap-2"><button type="button" class="btn btn-sm btn-secondary" data-act="clip-pick" data-path="' + path + '">Change</button><button type="button" class="btn btn-sm btn-ghost" data-act="img-clear" data-path="' + path + '">Remove</button></div></div>';
  }

  function textList(path, one, multiline) {
    const arr = get(path) || [];
    const rows = arr.map((_, i) => {
      const p = path + '.' + i;
      return '<div class="flex items-start gap-2">' + (multiline ? area(p, 5) : input(p)) + '<button type="button" class="btn btn-ghost btn-sm btn-circle mt-2 shrink-0 text-base-content/50 hover:text-error" data-act="list-remove" data-path="' + path + '" data-i="' + i + '" aria-label="Remove ' + one + '">' + icon.x + '</button></div>';
    }).join('');
    return '<div class="flex flex-col gap-2">' + rows + '<button type="button" class="btn btn-ghost btn-sm self-start text-primary px-2" data-act="list-add" data-path="' + path + '">' + icon.plus + 'Add ' + one + '</button></div>';
  }

  /* ---------- screens ---------- */
  function topBar() {
    const n = changes().length;
    let left;
    if (view.project != null) left = '<button class="btn btn-ghost btn-sm text-white px-2 -ml-2 gap-1" data-act="back">' + icon.back + 'Portfolio</button>';
    else if (view.step != null) left = '<button class="btn btn-ghost btn-sm text-white px-2 -ml-2 gap-1" data-act="back">' + icon.back + 'Questions</button>';
    else if (view.quote != null) left = '<button class="btn btn-ghost btn-sm text-white px-2 -ml-2 gap-1" data-act="back">' + icon.back + 'Kind words</button>';
    else left = '<img src="/admin/logo-white.svg" alt="Hoffman Design" class="h-6 w-auto">';
    const tabs = [['portfolio', 'Portfolio'], ['site', 'Page text'], ['kind', 'Kind words'], ['brief', 'Brief questions']].map(([k, l]) =>
      '<button class="tab h-9 text-[15px] font-semibold ' + (view.tab === k ? 'tab-active !bg-white !text-black' : 'text-white/70') + '" data-act="tab" data-tab="' + k + '">' + l + '</button>').join('');
    const menu = '<div class="dropdown dropdown-end"><div tabindex="0" role="button" class="btn btn-ghost btn-circle btn-sm text-white" aria-label="Account">' +
      (user && user.avatar_url ? '<img src="' + esc(user.avatar_url) + '" alt="" class="w-8 h-8 rounded-full">' : icon.user) + '</div>' +
      '<ul tabindex="0" class="dropdown-content menu bg-base-100 text-base-content rounded-2xl z-40 mt-3 w-56 p-2 shadow-lg">' +
      '<li><a href="/" target="_blank" rel="noopener">View website</a></li>' +
      '<li><a href="/admin/mail/">Emailer</a></li>' +
      '<li><a href="/admin-old/">Old editor (backup)</a></li>' +
      '<li><button data-act="logout">Log out</button></li></ul></div>';
    return '<header class="sticky top-0 z-30 bg-neutral text-neutral-content safe-top"><div class="navbar min-h-0 h-16 gutter max-w-5xl mx-auto gap-3">' +
      '<div class="flex-1 min-w-0">' + left + '</div>' +
      '<div role="tablist" class="tabs tabs-boxed bg-white/10 p-1 hidden md:flex">' + tabs + '</div>' +
      '<div class="flex-1 flex justify-end items-center gap-2"><button class="btn btn-primary btn-sm h-10 min-h-0 px-5 gap-2" data-act="publish"' + (n ? '' : ' disabled') + '>Update' + (n ? '<span class="badge badge-sm bg-white text-primary border-0 font-bold">' + n + '</span>' : '') + '</button>' + menu + '</div></div></header>';
  }

  function bottomNav() {
    const items = [['portfolio', 'Portfolio', icon.grid], ['site', 'Page text', icon.text], ['kind', 'Kind words', icon.quote], ['brief', 'Questions', icon.ask]];
    return '<nav class="btm-nav btm-nav-md md:hidden bg-base-100 border-t border-base-300 safe-bottom h-auto pt-2 z-30">' + items.map(([k, l, ic]) =>
      '<button class="' + (view.tab === k ? 'text-primary' : 'text-base-content/50') + ' bg-transparent border-0" data-act="tab" data-tab="' + k + '">' + ic + '<span class="btm-nav-label text-xs font-semibold mt-0.5">' + l + '</span></button>').join('') + '</nav>';
  }

  function portfolio() {
    const list = data.projects.projects;
    const cards = list.map((p, i) =>
      '<div class="group" data-i="' + i + '"><button type="button" class="block w-full text-left" data-act="open-project" data-i="' + i + '">' +
      '<div class="tile relative aspect-[4/5] rounded-2xl overflow-hidden bg-base-300 shadow-sm group-hover:shadow-md transition">' + (p.hero ? '<img src="' + esc(src(p.hero)) + '" alt="" draggable="false" loading="lazy">' : '<div class="w-full h-full flex items-center justify-center text-base-content/40">' + icon.photo + '</div>') +
      (projectEdited(p) ? '<span class="badge badge-primary badge-sm absolute top-2.5 left-2.5 font-semibold">Edited</span>' : '') + '</div>' +
      '<div class="pt-2.5 px-0.5"><div class="font-bold text-[15px] leading-tight truncate">' + esc(p.title || 'Untitled project') + '</div><div class="text-[13px] text-base-content/55 mt-0.5">' + plural(new Set((p.images || []).concat(p.hero || []).filter(Boolean)).size, 'photo') + '</div></div></button></div>').join('');
    return '<div class="flex items-end justify-between gap-3 mb-5"><div><h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight">Portfolio</h1>' +
      '<p class="text-[15px] text-base-content/60 mt-1">' + plural(list.length, 'project') + ' · drag to change the order</p></div>' +
      '<button class="btn btn-primary gap-1.5 shrink-0" data-act="add-project">' + icon.plus + '<span class="hidden sm:inline">Add project</span><span class="sm:hidden">Add</span></button></div>' +
      '<div id="sort-projects" class="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-5">' + cards + '</div>';
  }

  function project(i) {
    const p = data.projects.projects[i];
    const base = 'projects.projects.' + i;
    const gallery = (p.images || []).map((img, j) =>
      '<div class="relative" data-j="' + j + '"><button type="button" class="tile block w-full aspect-square rounded-2xl overflow-hidden bg-base-200" data-act="img-pick" data-path="' + base + '.images.' + j + '" aria-label="Change ' + (isClip(img) ? 'clip ' : 'photo ') + (j + 1) + '">' + thumb(img) + '</button>' +
      (isClip(img) ? '<span class="badge badge-primary badge-sm absolute bottom-2 left-2 shadow pointer-events-none">Clip</span>' : '') +
      (img && img === p.hero ? '<span class="badge badge-primary badge-sm absolute bottom-2 left-2 shadow pointer-events-none">Main image</span>' : '') +
      '<button type="button" class="btn btn-circle btn-xs absolute top-2 right-2 bg-white/95 border-0 shadow hover:bg-white hover:text-error" data-act="list-remove" data-path="' + base + '.images" data-i="' + j + '" aria-label="Remove ' + (isClip(img) ? 'clip ' : 'photo ') + (j + 1) + '">' + icon.x + '</button></div>').join('');
    const addTile = '<button type="button" class="aspect-square rounded-2xl border-2 border-dashed border-base-300 flex flex-col items-center justify-center gap-1.5 text-base-content/55 hover:border-primary hover:text-primary" data-act="img-add" data-path="' + base + '.images">' + icon.plus + '<span class="text-sm font-semibold">Add photos or clips</span></button>';
    return '<h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight mb-5 break-words">' + esc(p.title || 'New project') + '</h1><div class="flex flex-col gap-4">' +
      card('Details',
        field('Project name', input(base + '.title', 'e.g. Studio 3 Espresso')) +
        field('Web address', '<label class="input input-bordered flex items-center gap-0 bg-base-100 focus-within:input-primary pr-3"><span class="text-base-content/45 text-[15px] whitespace-nowrap">…/work/</span><input class="grow min-w-0 bg-transparent" autocapitalize="off" autocorrect="off" spellcheck="false" data-path="' + base + '.slug" value="' + esc(p.slug) + '"></label>',
          'Lowercase words joined by hyphens. It becomes the project’s link, so avoid changing it once the project is live.') +
        field('Short summary', area(base + '.summary', 3), 'Shown on the home page.') +
        field('Work page caption', input(base + '.caption', 'e.g. Visual identity / Packaging'), 'The small line under the project’s name on the Work page. Two or three words works best.')) +
      card('Photos and clips',
        field('Main image', imageField(base + '.hero'), 'Shown at the top of the project page. To swap it, drag a photo up from the gallery and drop it here.') +
        field('Hover clip', clipField(base + '.clip'), 'Optional. A short silent video that plays when someone points at this project on the Work page. Phones show the main image instead.') +
        '<div><div class="label pb-1.5 pt-0"><span class="label-text font-semibold text-[15px]">Gallery</span><span class="label-text-alt text-base-content/55">' + plural((p.images || []).length, 'item') + '</span></div>' +
        '<div id="sort-gallery" class="grid grid-cols-2 sm:grid-cols-3 gap-3">' + gallery + addTile + '</div>' +
        '<p class="text-[13px] text-base-content/60 mt-2.5">Clips are silent MP4 videos. Aim for 5 to 15 seconds and under 5 MB. Tap a photo or clip to change it. Drag to reorder, or drag a photo up onto the main image to use it there. The project page shows the gallery in this order, below the main image.</p></div>') +
      card('Project page text', textList(base + '.paragraphs', 'paragraph', true), 'Each box is one paragraph.') +
      card('What we created', textList(base + '.deliverables', 'item', false), 'Optional. Shown as a list on the project page.') +
      '<div class="flex justify-center pt-2 pb-4"><button class="btn btn-ghost text-error" data-act="delete-project" data-i="' + i + '">Delete this project</button></div></div>';
  }

  function sitePage() {
    return '<h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight mb-1">Page text</h1><p class="text-[15px] text-base-content/60 mb-5">The words and photo around your website.</p><div class="flex flex-col gap-4">' +
      SITE.map((g) => card(g.title, g.fields.map((f) => {
        const path = 'site.' + f.k;
        if (f.type === 'image') return field(f.label, imageField(path, 'aspect-square max-w-[220px]'), f.hint);
        if (f.type === 'list') return field(f.label, textList(path, f.one, false), f.hint);
        return field(f.label, f.type === 'text' ? area(path, f.rows || 3) : input(path), f.hint);
      }).join(''))).join('') + '</div>';
  }

  function briefList() {
    const rows = data.brief.steps.map((s, i) =>
      '<button type="button" class="w-full text-left flex items-center gap-4 px-5 py-4 hover:bg-base-200/60 ' + (i ? 'border-t border-base-200' : '') + '" data-act="open-step" data-i="' + i + '">' +
      '<span class="w-8 h-8 rounded-full bg-secondary text-secondary-content font-bold text-sm flex items-center justify-center shrink-0"><span class="pt">' + (i + 1) + '</span></span>' +
      '<span class="min-w-0 flex-1"><span class="block text-[13px] text-base-content/55 font-semibold">' + esc(s.label) + (JSON.stringify(s) !== orig.brief[i] ? ' · <span class="text-primary">Edited</span>' : '') + '</span><span class="block font-semibold text-[15px] leading-snug mt-0.5">' + esc(s.question) + '</span></span>' + icon.chev + '</button>').join('');
    return '<h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight mb-1">Brief questions</h1><p class="text-[15px] text-base-content/60 mb-5">Change the wording of the 9 questions. Their order and answer types stay the same.</p>' +
      '<section class="card bg-base-100 shadow-sm rounded-box overflow-hidden">' + rows + '</section>';
  }

  function step(i) {
    const s = data.brief.steps[i]; const base = 'brief.steps.' + i;
    let body = field('Small label', input(base + '.label')) + field('Question', input(base + '.question')) + field('Helper line', area(base + '.help', 2));
    if ('placeholder' in s) body += field('Placeholder text', input(base + '.placeholder'), 'The faint example text inside the answer box.');
    if ('options' in s) body += field('Answer options', textList(base + '.options', 'option', false), s.key === 'services' || i === 2 ? 'The last option opens a “tell us more” box.' : '');
    if ('callout_title' in s) body += field('Tip box heading', input(base + '.callout_title')) + field('Tip box text', area(base + '.callout_text', 3));
    return '<p class="text-sm font-semibold text-primary mb-1">Question ' + (i + 1) + ' of ' + data.brief.steps.length + '</p><h1 class="text-2xl sm:text-3xl font-extrabold tracking-tight mb-5 break-words">' + esc(s.question) + '</h1>' + card('Wording', body);
  }

  /* ---------- Kind words (testimonials) ---------- */
  const LAYOUTS = [['a', 'Big quote', 'One quote at a time, in big type. Moves on by itself.'],
    ['b', 'Speech bubbles', 'Tilted chat bubbles you can see all at once.'],
    ['c', 'Ticker', 'Short lines slide past; click one to read it in full.']];
  const tmEdited = (t, i) => { try { return JSON.stringify(t) !== JSON.stringify(JSON.parse(orig.testimonials).items[i]); } catch (e) { return true; } };
  const preview = (s) => String(s || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
  // how long each quote stays up in the Big quote layout: 0 to 30 seconds, 0 = only the arrows move it
  const tmSecs = () => { const n = Number(data.testimonials.seconds); return data.testimonials.seconds == null || !isFinite(n) ? 15 : Math.max(0, Math.min(30, Math.round(n))); };
  const secsLabel = (n) => n ? plural(n, 'second') : 'Off';
  const secsHint = (n) => n ? 'Each quote stays up for ' + plural(n, 'second') + ' before the next one comes in.' : 'Quotes don’t move on by themselves. Visitors use the arrows.';
  function timing() {
    const n = tmSecs();
    return '<div class="form-control w-full"><div class="label pb-1.5 pt-0"><span class="label-text font-semibold text-[15px]">Time on each quote</span>' +
      '<span class="badge badge-primary font-bold" id="tm-secs-val">' + secsLabel(n) + '</span></div>' +
      '<input type="range" min="0" max="30" step="1" value="' + n + '" class="range range-primary" data-path="testimonials.seconds" aria-label="Seconds on each quote">' +
      '<div class="flex justify-between text-[12px] text-base-content/50 font-semibold px-0.5 mt-1.5"><span>Off</span><span>10s</span><span>20s</span><span>30s</span></div>' +
      '<div class="label pt-1.5 pb-0"><span class="label-text-alt text-base-content/60 text-[13px] leading-snug" id="tm-secs-hint">' + secsHint(n) + '</span></div></div>';
  }
  function kindList() {
    const T = data.testimonials; const items = T.items;
    const rows = items.map((t, i) =>
      '<div class="flex items-center ' + (i ? 'border-t border-base-200' : '') + '">' +
      '<button type="button" class="min-w-0 flex-1 text-left flex items-center gap-4 pl-5 pr-2 py-4 hover:bg-base-200/60" data-act="open-quote" data-i="' + i + '">' +
      '<span class="w-10 h-10 rounded-full bg-secondary text-secondary-content font-bold text-sm flex items-center justify-center shrink-0"><span class="pt">' + esc((String(t.name || '?').trim()[0] || '?').toUpperCase()) + '</span></span>' +
      '<span class="min-w-0 flex-1"><span class="block font-bold text-[15px] leading-snug">' + esc(t.name || 'New quote') + (tmEdited(t, i) ? ' · <span class="text-primary font-semibold">Edited</span>' : '') + '</span>' +
      '<span class="block text-[13px] text-base-content/55 font-semibold truncate">' + esc(t.business || '') + '</span>' +
      '<span class="text-[14px] text-base-content/75 leading-snug mt-1 line-clamp-2">“' + esc(preview(t.quote) || '…') + '”</span></span>' + icon.chev + '</button>' +
      '<div class="flex flex-col gap-1 pr-3 shrink-0"><button type="button" class="btn btn-ghost btn-xs btn-circle" data-act="tm-move" data-i="' + i + '" data-d="-1" aria-label="Move up"' + (i ? '' : ' disabled') + '>' + icon.up + '</button>' +
      '<button type="button" class="btn btn-ghost btn-xs btn-circle" data-act="tm-move" data-i="' + i + '" data-d="1" aria-label="Move down"' + (i < items.length - 1 ? '' : ' disabled') + '>' + icon.down + '</button></div></div>').join('');
    const layout = '<div class="grid sm:grid-cols-3 gap-2.5">' + LAYOUTS.map(([k, l, d]) =>
      '<button type="button" class="text-left rounded-2xl border-2 p-4 ' + (T.style === k ? 'border-primary bg-secondary' : 'border-base-300 hover:border-primary/50') + '" data-act="tm-style" data-style="' + k + '" aria-pressed="' + (T.style === k) + '">' +
      '<span class="block font-bold text-[15px]">' + l + '</span><span class="block text-[13px] text-base-content/60 leading-snug mt-1">' + d + '</span></button>').join('') + '</div>';
    return '<div class="flex items-end justify-between gap-3 mb-5"><div><h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight">Kind words</h1>' +
      '<p class="text-[15px] text-base-content/60 mt-1">' + plural(items.length, 'quote') + ' · shown in this order</p></div>' +
      '<button class="btn btn-primary gap-1.5 shrink-0" data-act="add-quote">' + icon.plus + '<span class="hidden sm:inline">Add quote</span><span class="sm:hidden">Add</span></button></div>' +
      '<div class="flex flex-col gap-4">' +
      (items.length ? '<section class="card bg-base-100 shadow-sm rounded-box overflow-hidden">' + rows + '</section>'
        : '<section class="card bg-base-100 shadow-sm rounded-box"><div class="card-body p-6 text-center text-base-content/60">No quotes yet. The section stays hidden on the website until you add one.</div></section>') +
      card('Layout', layout + (T.style === 'a' ? timing() : ''), 'How the quotes are shown on the website.') +
      card('Section text', field('Heading', input('testimonials.title')) + field('Intro', area('testimonials.intro', 2))) + '</div>';
  }
  function quote(i) {
    const t = data.testimonials.items[i]; const base = 'testimonials.items.' + i;
    const projects = data.projects.projects.filter((p) => p.slug);
    const sel = '<select class="select select-bordered w-full bg-base-100 focus:select-primary" data-path="' + base + '.project"><option value="">No project</option>' +
      projects.map((p) => '<option value="' + esc(p.slug) + '"' + (t.project === p.slug ? ' selected' : '') + '>' + esc(p.title || p.slug) + '</option>').join('') + '</select>';
    return '<p class="text-sm font-semibold text-primary mb-1">Quote ' + (i + 1) + ' of ' + data.testimonials.items.length + '</p><h1 class="text-2xl sm:text-3xl font-extrabold tracking-tight mb-5 break-words">' + esc(t.name || 'New quote') + '</h1><div class="flex flex-col gap-4">' +
      card('Their words',
        field('Quote', area(base + '.quote', 8), 'Paste it exactly as the client wrote it. Wrap words in <b>**double stars**</b> to highlight them in purple, e.g. **great communicator**. Leave a blank line to start a new paragraph.') +
        field('Short version', input(base + '.short', 'e.g. He always delivers on time and within budget.'), 'One line taken from the quote, used by the Ticker layout.')) +
      card('Who said it',
        field('Name', input(base + '.name', 'e.g. Maree')) +
        field('Business and town', input(base + '.business', 'e.g. The Highwire Group, Port Macquarie')) +
        field('Linked project', sel, 'Optional. Adds a “See the project” link under the quote.')) +
      '<div class="flex justify-center pt-2 pb-4"><button class="btn btn-ghost text-error" data-act="delete-quote" data-i="' + i + '">Delete this quote</button></div></div>';
  }

  /* ---------- render ---------- */
  function centreText(root) {   // optically centred words on buttons, tabs and badges (same rule as the website)
    root.querySelectorAll('.btn, .tab, .badge').forEach((el) => {
      Array.from(el.childNodes).forEach((nd) => {
        if (nd.nodeType === 3 && nd.textContent.trim()) { const s = document.createElement('span'); s.className = 'pt'; s.textContent = nd.textContent; nd.replaceWith(s); }
        else if (nd.nodeType === 1 && nd.tagName === 'SPAN' && !nd.querySelector('svg') && !nd.classList.contains('badge') && !nd.classList.contains('pt') && !nd.classList.contains('loading')) nd.classList.add('pt');
      });
    });
  }
  new MutationObserver(() => { centreText(app); centreText(modalBox); }).observe(document.body, { childList: true, subtree: true });

  let sorters = [];
  function render(keepScroll) {
    const y = window.scrollY;
    let main;
    if (view.project != null) main = project(view.project);
    else if (view.step != null) main = step(view.step);
    else if (view.quote != null) main = quote(view.quote);
    else if (view.tab === 'site') main = sitePage();
    else if (view.tab === 'kind') main = kindList();
    else if (view.tab === 'brief') main = briefList();
    else main = portfolio();
    app.innerHTML = topBar() + '<main class="max-w-3xl mx-auto gutter pt-6 pb-28 md:pb-12">' + main + '</main>' + bottomNav();
    window.scrollTo(0, keepScroll ? y : 0);
    sorters.forEach((s) => s.destroy()); sorters = [];
    if (!window.Sortable) return;
    const opts = { animation: 180, delay: 180, delayOnTouchOnly: true, touchStartThreshold: 6, ghostClass: 'sortable-ghost', chosenClass: 'sortable-chosen' };
    const grid = document.getElementById('sort-projects');
    if (grid) sorters.push(Sortable.create(grid, Object.assign({}, opts, { onEnd: (e) => { move(data.projects.projects, e.oldIndex, e.newIndex); render(true); } })));
    const gal = document.getElementById('sort-gallery');
    if (gal) sorters.push(Sortable.create(gal, Object.assign({}, opts, { filter: '[data-act="img-add"]', preventOnFilter: false,
      // the photo follows the pointer itself (not the browser's own drag), so we always know what it's over, on phones too
      forceFallback: true, fallbackOnBody: true, fallbackTolerance: 5, scrollSensitivity: 110, scrollSpeed: 14, bubbleScroll: true,
      onStart: () => mainDrop.start(), onMove: (e) => !mainDrop.over && !e.related.matches('[data-act="img-add"]'),
      onEnd: (e) => {
        const p = data.projects.projects[view.project], imgs = p.images;
        if (mainDrop.end()) makeMain(p, imgs[e.oldIndex]);
        else if (e.newIndex < imgs.length) move(imgs, e.oldIndex, e.newIndex);
        render(true);
      } })));
  }
  // dropping a gallery photo on the main image: the box lights up while a photo is being dragged
  const mainDrop = {
    el: null, over: false,
    track(e) {
      const t = e.touches ? e.touches[0] : e; if (!t || !mainDrop.el) return;
      const r = mainDrop.el.getBoundingClientRect();
      mainDrop.over = t.clientX >= r.left && t.clientX <= r.right && t.clientY >= r.top && t.clientY <= r.bottom;
      mainDrop.el.classList.toggle('is-over', mainDrop.over);
    },
    start() {
      mainDrop.el = app.querySelector('.tile[data-path="projects.projects.' + view.project + '.hero"]'); mainDrop.over = false;
      if (mainDrop.el) mainDrop.el.classList.add('is-target');
      ['pointermove', 'touchmove', 'mousemove'].forEach((n) => document.addEventListener(n, mainDrop.track, { passive: true, capture: true }));
    },
    end() {
      ['pointermove', 'touchmove', 'mousemove'].forEach((n) => document.removeEventListener(n, mainDrop.track, { capture: true }));
      if (mainDrop.el) mainDrop.el.classList.remove('is-target', 'is-over');
      const hit = mainDrop.over; mainDrop.el = null; mainDrop.over = false; return hit;
    }
  };
  // the photo keeps its place in the gallery, and so does the old main image (it's added there if it wasn't)
  function makeMain(p, img) {
    if (!img || img === p.hero) return;
    if (isClip(img)) return toast('The main image needs to be a photo', 'error');
    if (p.hero && p.images.indexOf(p.hero) < 0) p.images.unshift(p.hero);
    p.hero = img; toast('Main image changed');
  }
  const move = (arr, a, b) => { if (a === b) return; arr.splice(b, 0, arr.splice(a, 1)[0]); };
  function refreshBar() { const bar = app.querySelector('header'); if (bar) bar.outerHTML = topBar(); }

  /* ---------- photos: resized in the browser before upload ---------- */
  function freePath(file, ext, fallback) {
    const name = slugify(file.name.replace(/\.[^.]+$/, '')) || fallback;
    let path = '/' + UPLOAD_DIR + '/' + name + ext; let n = 2;
    while (uploads[path] || existingUploads.has(path)) path = '/' + UPLOAD_DIR + '/' + name + '-' + (n++) + ext;
    return path;
  }
  const readUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
  // clips go up as they are, so they need to be a size and type every browser can play
  async function prepareClip(file) {
    if (file.size > MAX_CLIP) throw new Error(file.name + ' is ' + Math.round(file.size / 1e6) + ' MB. Keep clips under ' + MAX_CLIP / 1e6 + ' MB');
    const text = new TextDecoder('latin1').decode(await file.arrayBuffer());
    if (!/\.mp4$/i.test(file.name) || text.indexOf('avc1') < 0) throw new Error('Export ' + file.name + ' as an MP4 (H.264) and try again');
    const path = freePath(file, '.mp4', 'clip');
    uploads[path] = { dataUrl: URL.createObjectURL(file), base64: (await readUrl(file)).split(',')[1] };
    return path;
  }
  async function prepare(file) {
    if (/^video\//.test(file.type) || /\.(mp4|mov|m4v|webm)$/i.test(file.name)) return prepareClip(file);
    const type = /png|gif|webp/i.test(file.type) ? file.type : 'image/jpeg';
    let blob = file;
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
      if (scale < 1 || type === 'image/jpeg' && !/jpe?g/i.test(file.type) || file.size > 1500000) {
        const c = document.createElement('canvas');
        c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        blob = await new Promise((res) => c.toBlob(res, type, 0.86)) || file;
      }
      bmp.close && bmp.close();
    } catch (e) { blob = file; }
    const dataUrl = await readUrl(blob);
    const ext = { 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp' }[blob.type] || '.jpg';
    const path = freePath(file, ext, 'photo');
    uploads[path] = { dataUrl, base64: dataUrl.split(',')[1] };
    return path;
  }
  // the main image also sits in the gallery, so its place in the home page stack can be chosen:
  // setting a new main image swaps it in where the old one was (or adds it first),
  // and changing the gallery photo that is the main image changes the main image too
  function linkMain(path, oldV, newV) {
    const m = path.match(/^projects\.projects\.(\d+)\.(hero|images\.(\d+))$/);
    if (!m || !newV) return;
    const p = data.projects.projects[+m[1]];
    p.images = p.images || [];
    if (m[2] === 'hero') {
      const at = oldV ? p.images.indexOf(oldV) : -1;
      if (at >= 0) p.images[at] = newV;
      else if (p.images.indexOf(newV) < 0) p.images.unshift(newV);
    } else if (oldV && oldV === p.hero && !isClip(newV)) p.hero = newV;
  }

  function pickFiles(multiple, accept, done) {
    const f = document.createElement('input');
    f.type = 'file'; f.accept = accept; f.multiple = !!multiple;
    f.addEventListener('change', async () => {
      const files = Array.from(f.files || []);
      if (!files.length) return;
      if (files.length > 1) toast('Preparing ' + plural(files.length, 'file') + '…');
      const paths = [];
      for (const file of files) { try { paths.push(await prepare(file)); } catch (e) { toast(/MP4|MB/.test(e.message) ? e.message : 'Couldn’t read ' + file.name, 'error'); } }
      if (paths.length) done(paths);
    });
    f.click();
  }

  /* ---------- modals and toasts ---------- */
  function openModal(html) { modalBox.innerHTML = html; if (!modal.open) modal.showModal(); }
  function closeModal() { if (modal.open && !busy) modal.close(); }
  function toast(msg, kind) {
    const t = document.createElement('div');
    t.className = 'alert ' + (kind === 'error' ? 'alert-error' : 'bg-neutral text-neutral-content border-0') + ' py-3 px-5 rounded-full shadow-lg text-sm font-semibold w-auto';
    t.textContent = msg;
    document.getElementById('toasts').appendChild(t);
    setTimeout(() => t.remove(), kind === 'error' ? 6000 : 2800);
  }
  function publishSheet() {
    const list = changes(); const bad = problems();
    if (bad.length) {
      openModal('<h3 class="text-xl font-bold">A few things to fix first</h3><ul class="mt-4 flex flex-col gap-2">' + bad.map((b) => '<li class="alert alert-error py-2.5 px-4 text-sm">' + esc(b) + '</li>').join('') + '</ul><div class="modal-action"><button class="btn btn-primary" data-act="close-modal">OK</button></div>');
      return;
    }
    openModal('<h3 class="text-xl font-bold">Update ' + plural(list.length, 'change') + '?</h3><p class="text-[15px] text-base-content/65 mt-1">Your website updates in about a minute.</p>' +
      '<ul class="mt-4 flex flex-col gap-1.5">' + list.map((c) => '<li class="flex gap-2.5 items-start text-[15px]"><span class="mt-2 w-1.5 h-1.5 rounded-full bg-primary shrink-0"></span><span>' + esc(c) + '</span></li>').join('') + '</ul>' +
      '<div class="modal-action flex-wrap gap-2 justify-between"><button class="btn btn-ghost text-error" data-act="discard">Discard all</button><div class="flex gap-2"><button class="btn btn-ghost" data-act="close-modal">Keep editing</button><button class="btn btn-primary px-6" data-act="do-publish">Update</button></div></div>');
  }
  async function doPublish() {
    const list = changes();
    busy = true;
    modalBox.innerHTML = '<div class="flex flex-col items-center text-center py-6 gap-4"><span class="loading loading-spinner loading-lg text-primary"></span><p class="font-semibold">Updating…</p><p class="text-sm text-base-content/60">Keep this page open until it’s done.</p></div>';
    try {
      await publish('Editor: ' + list.join('; ').slice(0, 200));
      busy = false;
      Object.keys(uploads).forEach((k) => { if (!existingUploads.has(k)) delete uploads[k]; });
      baseline();
      openModal('<div class="flex flex-col items-center text-center py-4 gap-3"><div class="w-14 h-14 rounded-full bg-success text-success-content flex items-center justify-center"><svg viewBox="0 0 24 24" class="w-7 h-7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h3 class="text-xl font-bold">Updated</h3><p class="text-[15px] text-base-content/65">Your website updates in about a minute.</p><div class="flex gap-2 mt-2"><a class="btn btn-ghost" href="/" target="_blank" rel="noopener">View website</a><button class="btn btn-primary px-8" data-act="close-modal">Done</button></div></div>');
      render(true);
    } catch (e) {
      busy = false;
      if (e.status === 409 || e.status === 422) {
        openModal('<h3 class="text-xl font-bold">Your content changed somewhere else</h3><p class="text-[15px] text-base-content/65 mt-2">Someone (maybe you, on another device or in the other editor) updated the website after you opened this page. Reload to get the latest content, then make your edits again.</p><div class="modal-action"><button class="btn btn-ghost" data-act="close-modal">Not now</button><button class="btn btn-primary" data-act="reload">Reload</button></div>');
      } else if (e.status === 401) {
        closeModal(); toast(e.message, 'error'); loginScreen(e.message);
      } else {
        openModal('<h3 class="text-xl font-bold">Couldn’t update</h3><p class="text-[15px] text-base-content/65 mt-2">Nothing was changed on your website. Check your internet connection and try again. Your edits are still here.</p><p class="text-xs text-base-content/45 mt-3">' + esc(e.message) + '</p><div class="modal-action"><button class="btn btn-ghost" data-act="close-modal">Close</button><button class="btn btn-primary" data-act="do-publish">Try again</button></div>');
      }
    }
  }

  /* ---------- events ---------- */
  let barTimer = 0;
  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-path]');
    if (!el || !('value' in el) || !data) return;
    const path = el.dataset.path;
    if (el.type === 'checkbox') { set(path, el.checked); clearTimeout(barTimer); barTimer = setTimeout(refreshBar, 250); return; }
    if (path === 'testimonials.seconds') {   // the slider: keep it a number and update its label as it moves
      const n = Math.max(0, Math.min(30, Math.round(Number(el.value) || 0)));
      data.testimonials.seconds = n;
      const v = document.getElementById('tm-secs-val'); if (v) v.textContent = secsLabel(n);
      const h = document.getElementById('tm-secs-hint'); if (h) h.textContent = secsHint(n);
      clearTimeout(barTimer); barTimer = setTimeout(refreshBar, 250);
      return;
    }
    set(path, el.value);
    const m = path.match(/^projects\.projects\.(\d+)\.title$/);
    if (m) {
      const p = data.projects.projects[+m[1]];
      if (fresh.has(p)) { p.slug = slugify(el.value); const s = app.querySelector('[data-path="projects.projects.' + m[1] + '.slug"]'); if (s) s.value = p.slug; }
      const h = app.querySelector('main h1'); if (h) h.textContent = el.value || 'New project';
    }
    if (path.endsWith('.slug')) fresh.delete(get(path.replace(/\.slug$/, '')));
    if (/^testimonials\.items\.\d+\.name$/.test(path)) { const h = app.querySelector('main h1'); if (h) h.textContent = el.value || 'New quote'; }
    clearTimeout(barTimer); barTimer = setTimeout(refreshBar, 250);
  });

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act; const path = b.dataset.path; const i = b.dataset.i != null ? +b.dataset.i : null;
    if (act === 'login') {
      try { token = await signIn(); try { localStorage.setItem(TOKEN_KEY, token); } catch (er) {} start(); }
      catch (er) { loginScreen(er.message === 'popup' ? 'Your browser blocked the login window. Allow pop-ups for this site and try again.' : er.message === 'closed' ? '' : 'The login didn’t go through. Please try again.'); }
    }
    else if (act === 'retry') start();
    else if (act === 'reload') location.reload();
    else if (act === 'logout') {
      if (changes().length) openModal('<h3 class="text-xl font-bold">Log out without updating?</h3><p class="text-[15px] text-base-content/65 mt-2">Changes you haven’t updated will be lost.</p><div class="modal-action"><button class="btn btn-ghost" data-act="close-modal">Cancel</button><button class="btn btn-error" data-act="do-logout">Log out</button></div>');
      else { signOut(); loginScreen(); }
    }
    else if (act === 'do-logout') { closeModal(); Object.keys(uploads).forEach((k) => delete uploads[k]); data = null; signOut(); loginScreen(); }
    else if (act === 'tab') { view = { tab: b.dataset.tab, project: null, step: null, quote: null }; render(); }
    else if (act === 'open-quote') { view.quote = i; render(); }
    else if (act === 'add-quote') {
      data.testimonials.items.unshift({ quote: '', short: '', name: '', business: '', project: '', sample: false }); view.quote = 0; render();
      const q = app.querySelector('[data-path="testimonials.items.0.quote"]'); if (q) q.focus();
    }
    else if (act === 'tm-move') { const d = +b.dataset.d; const arr = data.testimonials.items; if (arr[i + d]) { move(arr, i, i + d); render(true); } }
    else if (act === 'tm-style') { data.testimonials.style = b.dataset.style; render(true); }
    else if (act === 'delete-quote') openModal('<h3 class="text-xl font-bold">Delete ' + esc(data.testimonials.items[i].name ? data.testimonials.items[i].name + '’s quote' : 'this quote') + '?</h3><p class="text-[15px] text-base-content/65 mt-2">It comes off the website when you update. Until then you can discard the change.</p><div class="modal-action"><button class="btn btn-ghost" data-act="close-modal">Cancel</button><button class="btn btn-error" data-act="confirm-delete-quote" data-i="' + i + '">Delete</button></div>');
    else if (act === 'confirm-delete-quote') { data.testimonials.items.splice(i, 1); closeModal(); view.quote = null; render(); toast('Quote deleted. Update to make it final.'); }
    else if (act === 'open-project') { view.project = i; render(); }
    else if (act === 'open-step') { view.step = i; render(); }
    else if (act === 'back') { view.project = null; view.step = null; view.quote = null; render(); }
    else if (act === 'add-project') {
      const p = { title: '', slug: '', summary: '', paragraphs: [''], deliverables: [], hero: '', images: [] };
      fresh.add(p); data.projects.projects.unshift(p); view.project = 0; render();
      const t = app.querySelector('[data-path="projects.projects.0.title"]'); if (t) t.focus();
    }
    else if (act === 'delete-project') openModal('<h3 class="text-xl font-bold">Delete ' + esc(data.projects.projects[i].title || 'this project') + '?</h3><p class="text-[15px] text-base-content/65 mt-2">It comes off the website when you update. Until then you can discard the change.</p><div class="modal-action"><button class="btn btn-ghost" data-act="close-modal">Cancel</button><button class="btn btn-error" data-act="confirm-delete" data-i="' + i + '">Delete</button></div>');
    else if (act === 'confirm-delete') { data.projects.projects.splice(i, 1); closeModal(); view.project = null; render(); toast('Project deleted. Update to make it final.'); }
    else if (act === 'list-add') { const arr = get(path) || []; arr.push(''); set(path, arr); render(true); const boxes = app.querySelectorAll('[data-path^="' + path + '."]'); const last = boxes[boxes.length - 1]; if (last) last.focus(); }
    else if (act === 'list-remove') { get(path).splice(i, 1); render(true); }
    else if (act === 'clip-pick') pickFiles(false, 'video/mp4', (ps) => { if (!isClip(ps[0])) { delete uploads[ps[0]]; return toast('Choose an MP4 clip', 'error'); } set(path, ps[0]); render(true); });
    else if (act === 'img-pick') pickFiles(false, /\.images\.\d+$/.test(path) ? 'image/*,video/mp4' : 'image/*', (ps) => { if (isClip(ps[0]) && !/\.images\.\d+$/.test(path)) { delete uploads[ps[0]]; return toast('This one needs to be a photo', 'error'); } const old = get(path); set(path, ps[0]); linkMain(path, old, ps[0]); render(true); });
    else if (act === 'img-clear') { set(path, ''); render(true); }
    else if (act === 'img-add') pickFiles(true, 'image/*,video/mp4', (ps) => { const arr = get(path) || []; arr.push(...ps); set(path, arr); render(true); toast(plural(ps.length, ps.some(isClip) ? 'file' : 'photo') + ' added'); });
    else if (act === 'publish') publishSheet();
    else if (act === 'close-modal') closeModal();
    else if (act === 'discard') openModal('<h3 class="text-xl font-bold">Discard all changes?</h3><p class="text-[15px] text-base-content/65 mt-2">Everything goes back to how it is on your website now.</p><div class="modal-action"><button class="btn btn-ghost" data-act="close-modal">Cancel</button><button class="btn btn-error" data-act="do-discard">Discard</button></div>');
    else if (act === 'do-discard') {
      data.projects = JSON.parse(orig.projects); data.site = JSON.parse(orig.site); data.brief.steps = orig.brief.map((s) => JSON.parse(s)); data.testimonials = JSON.parse(orig.testimonials);
      Object.keys(uploads).forEach((k) => { if (!existingUploads.has(k)) delete uploads[k]; }); baseline(); closeModal(); view.project = null; view.step = null; view.quote = null; render(); toast('Changes discarded');
    }
    else if (act === 'do-publish') doPublish();
  });

  // warn before leaving with unpublished changes
  window.addEventListener('beforeunload', (e) => { if (data && changes().length) { e.preventDefault(); e.returnValue = ''; } });
  modal.addEventListener('cancel', (e) => { if (busy) e.preventDefault(); });

  try { token = localStorage.getItem(TOKEN_KEY); } catch (e) { token = null; }
  if (token) start(); else loginScreen();
}
