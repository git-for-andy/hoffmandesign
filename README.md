# Hoffman Design website

A static website with a built-in content editor (Decap CMS). There's no build step: Netlify publishes this folder as it is.

## Where things live

| What | File |
| --- | --- |
| Portfolio projects and their order | `content/projects.json` |
| Page text (hero, About, Contact, footer) | `content/site.json` |
| Design brief questions | `content/brief.json` |
| Project images | `assets/work/<project>/` |
| Images uploaded in the editor | `assets/uploads/` |
| Editor (Hoffman Design's own) | `admin/` (styles: `admin/src`) |
| Backup editor (Decap CMS) and its settings | `admin-old/`, `admin-old/config.yml` |
| Design and behaviour | `css/`, `js/`, `index.html` |

You don't need to touch the content files by hand. Edit them at `/admin` once the site is live.

## Setting up the editor

These steps happen during deployment.

1. Put this folder in a GitHub repository.
2. `admin/app.js` (and the backup `admin-old/config.yml`) point at `git-for-andy/hoffmandesign`. Change it there if the repository moves.
3. Connect the repository to Netlify (Add new site → Import from Git). The publish directory is `.`, which `netlify.toml` already sets.
4. Let Netlify handle the GitHub login for the editor:
   - Create a GitHub OAuth app whose callback URL is `https://api.netlify.com/auth/done`.
   - Add its client ID and secret in Netlify under the site's access settings (OAuth → GitHub).
5. Go to `https://your-site/admin` and log in with GitHub.

When you save in the editor, the change is committed to GitHub and Netlify republishes the site, usually within a minute.

## Trying it on your own computer

```bash
npx decap-server
```

```bash
npx serve .
```

Then open the address `serve` prints, and add `/admin` for the editor. The page has to be served this way rather than opened as a file, because it loads its content from `content/`.

## Contact forms

Both forms use Netlify Forms (`quick-message` and `design-brief`). Netlify finds them automatically when the site is published.

To get emailed:
1. In Netlify, open the site and go to Forms. Turn on form detection if Netlify asks.
2. Add an email notification to andy@hoffmandesign.com.au for each form.

Reference images uploaded in the brief arrive as attachments on the submission. Netlify limits the size of uploads, so very large files may be refused.

Opened from a file or on another host, the forms run as a preview, send nothing, and say so.

## Designed form emails (Resend)

`netlify/functions/submission-created.js` sends a formatted email for each submission through Resend: bold questions, a unique subject, reference images attached, and Reply going to the sender. It needs three environment variables in Netlify:

- `RESEND_API_KEY`
- `FORM_EMAIL_TO`, e.g. `andy@hoffmandesign.com.au`
- `FORM_EMAIL_FROM`, e.g. `Hoffman Design <forms@send.hoffmandesign.com.au>` (must be on the domain verified in Resend)

Until those are set it does nothing. Once it works, turn off Netlify's own form email notification so you don't get two.

