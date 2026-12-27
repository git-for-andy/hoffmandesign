/* Builds a page for each project at /work/<slug> (work/<slug>.html), plus sitemap.xml.
   Netlify runs this on every publish (see netlify.toml), so edits made in /admin update the pages too.
   Run it locally with:  node scripts/build-pages.js
   No packages needed. The generated files are not kept in git (see .gitignore). */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://hoffmandesign.com.au';
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
// a photo at the width it's shown, from Netlify's image service (webp/avif where the browser takes it)
const isClip = (src) => /\.mp4$/i.test(src || '');   // a short video rather than a photo
const sized = (src, w) => '/.netlify/images?url=' + encodeURIComponent(src.startsWith('/') ? src : '/' + src) + '&w=' + w;
const srcset = (src) => [600, 1000, 1600, 2200].map((w) => sized(src, w) + ' ' + w + 'w').join(', ');
const fallback = `onerror="if(this.dataset.full){this.removeAttribute('srcset');this.src=this.dataset.full;this.removeAttribute('data-full')}"`;
const abs = (src) => (/^https?:/.test(src) ? src : SITE + (src.startsWith('/') ? '' : '/') + src);
const slugOk = (s) => /^[a-z0-9-]+$/.test(s || '');

// a search-friendly description: the summary, trimmed to about 155 characters at a word break
function describe(p) {
  const text = String(p.summary || (p.paragraphs || [])[0] || '').replace(/\s+/g, ' ').trim();
  if (text.length <= 155) return text;
  return text.slice(0, 152).replace(/\s+\S*$/, '') + '…';
}

const template = read('templates/project.html');
const site = JSON.parse(read('content/site.json'));
const projects = (JSON.parse(read('content/projects.json')).projects || []).filter((p) => slugOk(p.slug));

const outDir = path.join(ROOT, 'work');
fs.mkdirSync(outDir, { recursive: true });
// clear pages from an earlier run (e.g. a project that has since been removed)
for (const f of fs.readdirSync(outDir)) if (f.endsWith('.html')) fs.unlinkSync(path.join(outDir, f));

projects.forEach((p, i) => {
  const prev = projects[i - 1], next = projects[i + 1];
  const url = `${SITE}/work/${p.slug}`;
  const images = (p.images || []).filter((s) => s && s !== p.hero);   // the main image is already at the top
  const paragraphs = (p.paragraphs || []).filter(Boolean);
  const deliverables = (p.deliverables || []).filter(Boolean);
  const alt = (k) => `${esc(p.title)} branding by Hoffman Design${k ? ', image ' + k : ''}`;

  const content = [
    `    <div class="p-head"><span class="p-index">${pad(i + 1)} / ${pad(projects.length)}</span>`,
    `    <h1 class="p-title">${esc(p.title)}</h1></div>`,
    p.hero ? `    <figure class="p-hero"><img src="${esc(sized(p.hero, 1600))}" srcset="${esc(srcset(p.hero))}" sizes="100vw" data-full="${esc(p.hero)}" alt="${alt(0)}" decoding="async" fetchpriority="high" ${fallback}></figure>` : '',
    `    <div class="p-body"><div class="p-copy">${paragraphs.map((t) => `<p>${esc(t)}</p>`).join('')}</div>`,
    deliverables.length
      ? `    <div class="p-meta"><h2>What we created</h2><ul class="deliverables">${deliverables.map((d) => `<li>${esc(d)}</li>`).join('')}</ul></div>`
      : '',
    '    </div>',
    images.length
      ? `    <div class="p-gallery">${images.map((src, k) => isClip(src) ? `<figure><video class="clip" src="${esc(src)}" muted loop playsinline preload="none" aria-label="${esc(p.title)} branding by Hoffman Design, video"></video></figure>` : `<figure><img src="${esc(sized(src, 1000))}" srcset="${esc(srcset(src))}" sizes="(min-width: 900px) 60vw, 100vw" data-full="${esc(src)}" alt="${alt(k + 1)}" loading="lazy" decoding="async" ${fallback}></figure>`).join('')}</div>`
      : '',
    '    <aside class="p-cta"><h2>Got a project in mind?</h2><a href="/#contact">Start a project <span aria-hidden="true">&rarr;</span></a></aside>',
    '    <nav class="p-pager" aria-label="Project navigation">' +
      (prev ? `<a href="/work/${prev.slug}"><span class="dir">&larr; Previous</span><span class="name">${esc(prev.title)}</span></a>` : '<span></span>') +
      (next ? `<a class="next" href="/work/${next.slug}"><span class="dir">Next &rarr;</span><span class="name">${esc(next.title)}</span></a>` : '<span></span>') +
      '</nav>'
  ].filter(Boolean).join('\n');

  const jsonld = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: p.title,
    headline: `${p.title}: branding by Hoffman Design`,
    description: describe(p),
    url,
    image: [p.hero].concat(images).filter((s) => s && !isClip(s)).map(abs),
    creator: { '@type': 'Organization', name: 'Hoffman Design', url: SITE + '/' },
    keywords: deliverables.join(', ')
  }).replace(/</g, '\\u003c');

  const fill = {
    title: esc(`${p.title} · Branding by Hoffman Design`),
    og_title: esc(`${p.title} · Hoffman Design`),
    description: esc(describe(p)),
    url,
    image: esc(abs(p.hero || '/assets/social/share.jpg')),
    jsonld,
    content,
    copyright: esc(site.copyright || ''),
    acknowledgement: esc(site.acknowledgement || '')
  };
  const html = template.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in fill ? fill[k] : m));
  fs.writeFileSync(path.join(outDir, p.slug + '.html'), html);
});

// sitemap: home, terms and every project page
const urls = [[SITE + '/', 'monthly'], [SITE + '/terms', 'yearly']]
  .concat(projects.map((p) => [`${SITE}/work/${p.slug}`, 'monthly']));
if (!process.env.SKIP_SITEMAP) fs.writeFileSync(path.join(ROOT, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map(([loc, f]) => `  <url>\n    <loc>${loc}</loc>\n    <changefreq>${f}</changefreq>\n  </url>`).join('\n') +
  '\n</urlset>\n');

console.log(`Built ${projects.length} project pages and sitemap.xml`);

// On Netlify only (so the copy in the repository stays as it is): the homepage starts fetching its first photo and the
// names' letters straight away, instead of after the scripts and content have loaded
const first = projects.find((p) => p.hero);
if (process.env.NETLIFY && first) {
  const file = path.join(ROOT, 'index.html'), mark = /<!-- first-photo:[^>]*-->/;
  const src = JSON.stringify(first.hero).replace(/</g, '\\u003c');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(mark, () => `<script>
    if (document.documentElement.classList.contains('mode-home') && !location.hash) [['image', reelPhoto(${src})], ['font', '/fonts/hoffman-sans/HoffmanSans-BoldUltraSqueezed.woff2'], ['fetch', '/fonts/hoffman-sans/letter-curves.json']].forEach(function (f) {
      var l = document.createElement('link'); l.rel = 'preload'; l.as = f[0]; if (f[0] === 'image') l.fetchPriority = 'high'; else { l.crossOrigin = ''; if (f[0] === 'font') l.type = 'font/woff2'; } l.href = f[1]; document.head.appendChild(l);
    });
  </script>`));
}
