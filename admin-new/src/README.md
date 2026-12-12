# Editor styles

`admin-new/editor.css` is built from these files with Tailwind CSS 3 and daisyUI 4 (theme "hoffman" in `tailwind.config.js`).
Netlify doesn't build it; the built file is committed. After changing classes in `admin-new/app.js` or `admin-new/index.html`, rebuild:

    cd admin-new/src
    npm install
    npm run build
