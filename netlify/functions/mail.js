/* Client emails, sent from the email tool at /admin/mail/ through Resend.
   Only someone logged in to the editor with the GitHub account that can edit the website can use it:
   every request carries that login and is checked with GitHub first.

   What it does (POST, JSON { action, ... }):
     contacts  list the client list (a Resend audience called "Hoffman Design clients", made the first time)
     add       add one client { email, firstName }
     remove    remove one client { id }
     test      send the email to Andy only, to check it { email: content }
     send      send the email to everyone on the list who hasn't unsubscribed { email: content }
   Resend adds each person's unsubscribe link and stops sending to anyone who has unsubscribed.

   Settings (Netlify → Project configuration → Environment variables), the same ones the form emails use:
     RESEND_API_KEY   needs "Full access" in Resend (a "Sending access" key can't manage the client list)
     FORM_EMAIL_TO    Andy's inbox: test emails go here, and replies to client emails come back here
     FORM_EMAIL_FROM  a sender on the verified Resend domain; client emails go from andy@ that same domain
   Optional: MAIL_FROM to choose the sender exactly, e.g. Andy at Hoffman Design <andy@send.hoffmandesign.com.au> */

const { render } = require('../../admin/mail/template.js');

const REPO = 'git-for-andy/hoffmandesign';
const AUDIENCE = 'Hoffman Design clients';
const RESEND = 'https://api.resend.com';

const json = (status, body) => ({ statusCode: status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
const validEmail = (e) => /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(e) && e.length <= 254;

async function canEdit(token) {
  if (!token) return false;
  const r = await fetch('https://api.github.com/repos/' + REPO, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'User-Agent': 'hoffman-design-mail' }
  });
  if (!r.ok) return false;
  const j = await r.json();
  return !!(j.permissions && j.permissions.push);
}

function resend(key) {
  return async function call(path, method, body) {
    const r = await fetch(RESEND + path, {
      method: method || 'GET',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
    const text = await r.text();
    let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) { data = { message: text }; }
    if (!r.ok) {
      const msg = (data && (data.message || data.error)) || ('Resend said ' + r.status);
      const err = new Error(msg); err.status = r.status; err.resend = true; throw err;
    }
    return data;
  };
}

async function audienceId(call) {
  if (process.env.RESEND_AUDIENCE_ID) return process.env.RESEND_AUDIENCE_ID;
  const list = await call('/audiences');
  const found = (list.data || []).find((a) => a.name === AUDIENCE);
  if (found) return found.id;
  const made = await call('/audiences', 'POST', { name: AUDIENCE });
  return made.id;
}

// only the fields the template uses, as plain strings; pictures must already be on the website
function content(c) {
  c = c || {};
  const s = (k, max) => String(c[k] == null ? '' : c[k]).slice(0, max);
  const out = {
    subject: s('subject', 200).trim(), preheader: s('preheader', 200), heading: s('heading', 300), image: s('image', 500),
    imageAlt: s('imageAlt', 200), body: s('body', 20000), buttonLabel: s('buttonLabel', 60), buttonUrl: s('buttonUrl', 500),
    signoff: s('signoff', 120), photo: c.photo !== false
  };
  if (out.image && !/^https:\/\/hoffmandesign\.com\.au\/assets\//.test(out.image)) out.image = '';
  return out;
}
const fillSubject = (subject, first) => subject.replace(/\[\s*first\s*name\s*\]/gi, first);

function senders() {
  const formFrom = process.env.FORM_EMAIL_FROM || '';
  const m = formFrom.match(/@([^>\s]+)/);
  const from = process.env.MAIL_FROM || (m ? 'Andy at Hoffman Design <andy@' + m[1] + '>' : '');
  const replyTo = (process.env.FORM_EMAIL_TO || '').split(',')[0].trim();
  return { from, replyTo };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Use POST.' });
  const key = process.env.RESEND_API_KEY;
  const { from, replyTo } = senders();
  if (!key || !from || !replyTo) return json(500, { error: 'The email settings aren’t set up in Netlify yet (RESEND_API_KEY, FORM_EMAIL_FROM, FORM_EMAIL_TO).' });

  const token = String((event.headers && (event.headers.authorization || event.headers.Authorization)) || '').replace(/^Bearer\s+/i, '');
  try { if (!(await canEdit(token))) return json(401, { error: 'Please log in to your editor again.' }); }
  catch (e) { return json(502, { error: 'Couldn’t check your login with GitHub. Try again in a moment.' }); }

  let req;
  try { req = JSON.parse(event.body || '{}'); } catch (e) { return json(400, { error: 'Bad request.' }); }
  const call = resend(key);

  try {
    if (req.action === 'contacts') {
      const id = await audienceId(call);
      const list = await call('/audiences/' + id + '/contacts');
      const contacts = (list.data || []).map((c) => ({ id: c.id, email: c.email, firstName: c.first_name || '', unsubscribed: !!c.unsubscribed }))
        .sort((a, b) => (a.firstName || a.email).localeCompare(b.firstName || b.email));
      return json(200, { contacts, from, replyTo });
    }
    if (req.action === 'add') {
      const email = String(req.email || '').trim().toLowerCase();
      const firstName = String(req.firstName || '').trim().slice(0, 40);
      if (!validEmail(email)) return json(400, { error: email + ' doesn’t look like an email address.' });
      const id = await audienceId(call);
      const made = await call('/audiences/' + id + '/contacts', 'POST', { email, first_name: firstName, unsubscribed: false });
      return json(200, { id: made.id });
    }
    if (req.action === 'remove') {
      if (!req.id) return json(400, { error: 'Which client?' });
      const id = await audienceId(call);
      await call('/audiences/' + id + '/contacts/' + encodeURIComponent(req.id), 'DELETE');
      return json(200, { ok: true });
    }
    if (req.action === 'test' || req.action === 'send') {
      const c = content(req.email);
      if (!c.subject) return json(400, { error: 'Add a subject first.' });
      if (!c.body.trim() && !c.heading.trim()) return json(400, { error: 'The email is empty.' });
      if (req.action === 'test') {
        const out = render(c, { first: 'Andy', firstText: 'Andy', unsubscribe: 'https://hoffmandesign.com.au/' });
        const sent = await call('/emails', 'POST', { from, to: [replyTo], reply_to: replyTo, subject: '[Test] ' + fillSubject(c.subject, 'Andy'), html: out.html, text: out.text });
        return json(200, { ok: true, id: sent.id, to: replyTo });
      }
      // the real send: Resend fills in each first name and unsubscribe link, and skips anyone who unsubscribed
      const id = await audienceId(call);
      const out = render(c, { first: '{{{FIRST_NAME|there}}}', firstText: '{{{FIRST_NAME|there}}}', unsubscribe: '{{{RESEND_UNSUBSCRIBE_URL}}}' });
      const b = await call('/broadcasts', 'POST', {
        audience_id: id, from, reply_to: replyTo, name: c.subject.replace(/\[\s*first\s*name\s*\]/gi, '').slice(0, 80) || 'Client email',
        subject: fillSubject(c.subject, '{{{FIRST_NAME|there}}}'), html: out.html, text: out.text
      });
      await call('/broadcasts/' + b.id + '/send', 'POST', {});
      return json(200, { ok: true, id: b.id });
    }
    return json(400, { error: 'Unknown action.' });
  } catch (e) {
    console.log('mail', req.action, e.status, e.message);
    if (e.resend && (e.status === 401 || e.status === 403) && /restricted|send/i.test(e.message)) {
      return json(502, { error: 'Your Resend key can only send single emails. In Resend, make a key with Full access and put it in Netlify as RESEND_API_KEY.' });
    }
    return json(502, { error: e.resend ? 'Resend: ' + e.message : 'Something went wrong. Try again in a moment.' });
  }
};
