# Editor styles

`admin/editor.css` is built from these files with Tailwind CSS 3 and daisyUI 4 (theme "hoffman" in `tailwind.config.js`).
Netlify doesn't build it; the built file is committed. After changing classes in `admin/app.js` or `admin/index.html`, rebuild:

    cd admin/src
    npm install
    npm run build
