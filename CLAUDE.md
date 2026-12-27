# Hoffman Design website

Andy's logo and brand design studio site, hoffmandesign.com.au. Andy is a designer, not a developer: explain things in plain words.

## Publishing
- Netlify publishes every push to `main` straight to the live site. Work on a new branch, show Andy, and merge or push to `main` only when he says to publish.
- Andy also edits content at /admin, which commits to `main`. Pull `main` before starting and again before publishing.
- Before every publish, clean up first: remove dead code and unused files, and check nothing added slows the page down.
- This repository is public and its files are served on the site: no client lists, private details, passwords or keys.

## Running it
- `npm run dev` (nothing to install). Plain HTML, CSS and JavaScript, no framework. Contact forms and photo resizing only work on the live site.
- `scripts/build-pages.js` makes `work/<slug>.html` from `templates/project.html` and `content/projects.json`. Don't edit the files in `work/`.

## Where things are
- `index.html` is both the homepage (`mode-home`) and /work (`mode-work`).
- `css/site.css` shared styles, `css/hoffman-sans.css` the typeface, `css/home.css` homepage and /work, `css/testimonials.css` Kind words, `css/footer.css`.
- `js/reel-home.js` names wheel, photo and homepage sections; `js/app.js` header, menu, cursor, Work grid; `js/border-text.js` moving border text; `js/contact.js` forms.
- `content/*.json` words, projects and testimonials. The editor writes these: keep their structure.
- `admin/` the editor, `studio/` the quotes and invoices app. Leave both alone unless asked. Keep `admin-old/`, `assets/email*` (sent emails link to them) and `studio/`.

## Design rules
- Andy's own typeface, Hoffman Sans. Brand purple `#625EFF`, with black and white. Check light and dark mode, laptop and phone.
- Everything lines up with the logo's left edge (`--hd-logo-x`), on every page.
- Text in pill buttons is optically centred: centre the capitals, not the line box (the `.pt` class).
- Buttons: purple pill, Hoffman Sans Bold, black disc with a white arrow, the disc the same distance from the top, bottom and side.
- Respect reduced motion. Animations stop when they're off screen.
- Testimonials are clients' real words: never write or change one.
