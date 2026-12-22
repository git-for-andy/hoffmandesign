/* Runs the site on this computer, for apps like Gui: `npm run dev`, then open the address it prints.
   Nothing to install. The page reloads by itself when a file changes. Visits here don't count in Analytics
   or Google Ads, and the contact forms don't send. (The live site doesn't use this file.) */
const http = require('http'), fs = require('fs'), path = require('path');
const { spawnSync } = require('child_process');
const ROOT = fs.realpathSync(path.join(__dirname, '..'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webmanifest': 'application/manifest+json' };
const TEXT = new Set(['.html', '.js', '.css', '.json', '.svg', '.xml', '.txt', '.webmanifest']);
const RELOAD = '<script>new EventSource("/__reload").onmessage=function(){location.reload()}</script>';

// the project pages (/work/<name>), made from content/projects.json just as Netlify makes them
function build() {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'build-pages.js')], { env: { ...process.env, NETLIFY: '', SKIP_SITEMAP: '1' }, encoding: 'utf8' });
  if (r.status) console.error('The project pages could not be built:\n' + r.stderr);
}

// a web address as a file inside the site, or null
function find(url) {
  let p; try { p = decodeURIComponent(url); } catch { return null; }
  if (/(^|\/)(\.|node_modules)/.test(p) || p.includes('\0')) return null;
  if (/^\/work\/?$/.test(p)) p = '/index.html';           // the same rule as netlify.toml: one file is both pages
  const base = path.join(ROOT, p);
  if (base !== ROOT && !base.startsWith(ROOT + path.sep)) return null;
  return [base, base.replace(/[\\/]$/, '') + '.html', path.join(base, 'index.html')].find((f) => { try { return fs.statSync(f).isFile(); } catch { return false; } }) || null;
}

const open = new Set();
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end('Forms only send from the live site.'); }
  if (url.pathname === '/__reload') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' }); res.write(':\n\n');
    open.add(res); return req.on('close', () => open.delete(res));
  }
  // Netlify's photo resizer: here the original photo is used
  let file = find(url.pathname === '/.netlify/images' ? url.searchParams.get('url') || '' : url.pathname), code = 200;
  if (!file) { file = path.join(ROOT, '404.html'); code = 404; }
  const dir = path.dirname(file) !== ROOT && path.basename(file) === 'index.html' && !url.pathname.endsWith('/') && !path.extname(url.pathname);
  if (dir) { res.writeHead(302, { Location: url.pathname + '/' + url.search }); return res.end(); }
  const ext = path.extname(file).toLowerCase(), head = { 'Content-Type': (TYPES[ext] || 'application/octet-stream') + (TEXT.has(ext) ? '; charset=utf-8' : ''), 'Cache-Control': 'no-store' };
  if (ext === '.html') {
    const html = fs.readFileSync(file, 'utf8').replace(/<script[^>]*googletagmanager[^>]*><\/script>/g, '');
    res.writeHead(code, head);
    return res.end(req.method === 'HEAD' ? '' : /<\/body>/i.test(html) ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, () => RELOAD + '</body>') : html + RELOAD);
  }
  const size = fs.statSync(file).size, r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');   // videos ask for parts of the file
  if (r && +r[1] < size) {
    const from = +r[1], to = Math.min(r[2] ? +r[2] : size - 1, size - 1);
    res.writeHead(206, { ...head, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${from}-${to}/${size}`, 'Content-Length': Math.max(0, to - from + 1) });
    return req.method === 'HEAD' ? res.end() : fs.createReadStream(file, { start: from, end: Math.max(from, to) }).on('error', () => res.destroy()).pipe(res);
  }
  res.writeHead(code, { ...head, 'Accept-Ranges': 'bytes', 'Content-Length': size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
});

// reload open pages when a file is saved (the pages the build makes don't count)
let timer = 0, rebuild = false;
function changed(name) {
  const f = String(name || '').split(path.sep).join('/');
  if (!f || /(^|\/)(\.|node_modules)/.test(f) || /^work(\/|$)/.test(f) || f.endsWith('~')) return;
  if (/^(content|templates)(\/|$)|^scripts\/build-pages\.js$/.test(f)) rebuild = true;
  clearTimeout(timer);
  timer = setTimeout(() => { if (rebuild) { rebuild = false; build(); } open.forEach((res) => res.write('data: 1\n\n')); }, 150);
}

build();
let port = +process.env.PORT || 4400, tries = 0;
server.on('error', (e) => { if (e.code === 'EADDRINUSE' && tries++ < 20) server.listen(++port, '127.0.0.1'); else throw e; });
server.on('listening', () => {
  console.log(`Hoffman Design is running at http://localhost:${port}/`);
  try { fs.watch(ROOT, { recursive: true }, (e, name) => changed(name)); } catch { console.log('Refresh the page yourself to see changes (this version of Node can\'t watch the folder).'); }
});
server.listen(port, '127.0.0.1');
