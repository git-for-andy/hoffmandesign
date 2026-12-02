/* Runs on Netlify each time a form on the site is submitted (Netlify calls a function with this exact name).
   It sends a designed email through Resend:
     - a unique subject, so email apps don't group submissions into one conversation
     - bold questions with answers, only the ones that were filled in
     - reference images attached as real files
     - Reply goes straight to the person who filled in the form

   Settings (Netlify → Project configuration → Environment variables):
     RESEND_API_KEY   the key from resend.com (keep it secret, never in the code)
     FORM_EMAIL_TO    where submissions go, e.g. andy@hoffmandesign.com.au
     FORM_EMAIL_FROM  a sender on your verified Resend domain,
                      e.g. Hoffman Design <forms@send.hoffmandesign.com.au>

   Netlify still saves every submission under Forms, even if this email fails. */

const BRAND = '#6D4AFF';

// question wording, in brief order (kept in step with content/brief.json, which can override it)
const QUESTIONS = [
  ['project', 'What do you need designed?'],
  ['business', 'Tell us a little about your business.'],
  ['style', 'Which words feel right for the look?'],
  ['timing', 'When do you need it?'],
  ['budget', 'What budget range are you working with?'],
  ['notes', 'Anything else we should know?']
];

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function clean(v) {
  const s = String(v == null ? '' : v).trim();
  return s === '—' ? '' : s;
}
function sentAt(iso) {
  const d = iso ? new Date(iso) : new Date();
  return d.toLocaleString('en-AU', { timeZone: 'Australia/Sydney', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}
function shortStamp(iso) {
  const d = iso ? new Date(iso) : new Date();
  return d.toLocaleString('en-AU', { timeZone: 'Australia/Sydney', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

// file fields arrive as { url, filename, type, size } (or just a URL on older setups)
function fileFrom(v) {
  if (!v) return null;
  if (typeof v === 'string') {
    if (!/^https?:\/\//.test(v)) return null;
    return { url: v, filename: decodeURIComponent(v.split('/').pop().split('?')[0]) || 'reference' };
  }
  if (v.url) return { url: v.url, filename: v.filename || decodeURIComponent(v.url.split('/').pop().split('?')[0]), size: v.size };
  return null;
}

async function briefWording(siteUrl) {
  const map = new Map(QUESTIONS);
  try {
    const r = await fetch(siteUrl + '/content/brief.json');
    if (r.ok) {
      const j = await r.json();
      (j.steps || []).forEach((s) => { if (map.has(s.key) && s.question) map.set(s.key, s.question); });
    }
  } catch (e) { /* use the built-in wording */ }
  return map;
}

function layout({ siteUrl, tag, heading, meta, chips, rows, replyTo, replyName }) {
  const chipHtml = chips.length
    ? '<tr><td style="padding:0 0 8px">' + chips.map((c) =>
        '<span style="display:inline-block;background:' + BRAND + ';color:#ffffff;border-radius:999px;padding:6px 12px;margin:0 6px 6px 0;font-size:13px;font-weight:600;line-height:1.2">' + esc(c) + '</span>'
      ).join('') + '</td></tr>'
    : '';
  const rowHtml = rows.map(([q, a]) =>
    '<tr><td style="border-top:1px solid #eeeeee;padding:14px 0">' +
      '<div style="font-size:14px;font-weight:700;color:#0a0a0a;margin:0 0 4px">' + esc(q) + '</div>' +
      '<div style="font-size:15px;line-height:1.5;color:#0a0a0a;white-space:pre-wrap">' + esc(a) + '</div>' +
    '</td></tr>'
  ).join('');
  // no reply button: a link can only open a new email, but your mail app's own Reply
  // keeps the conversation together and goes straight to the sender (reply-to is set to them)
  const reply = replyTo
    ? '<tr><td style="padding:18px 0 6px;font-size:14px;color:#666666">Hit <b style="color:#0a0a0a">Reply</b> to answer ' + esc(replyName) + ' directly at ' + esc(replyTo) + '.</td></tr>'
    : '';
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>' +
    '<body style="margin:0;padding:24px 12px;background:#f3f2f7;font-family:Helvetica,Arial,sans-serif;color:#0a0a0a">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">' +
    '<table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e4e1ee">' +
      '<tr><td style="background:#000000;padding:22px 28px">' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
          '<td><img src="' + siteUrl + '/assets/email/logo-white.png" width="200" height="40" alt="Hoffman Design" style="display:block;border:0"></td>' +
          '<td align="right"><span style="display:inline-block;background:' + BRAND + ';color:#ffffff;border-radius:999px;padding:7px 13px;font-size:13px;font-weight:600">' + esc(tag) + '</span></td>' +
        '</tr></table>' +
      '</td></tr>' +
      '<tr><td style="padding:26px 28px 22px">' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' +
          '<tr><td style="font-size:28px;line-height:1.1;font-weight:800;letter-spacing:-0.5px;padding:0 0 6px">' + esc(heading) + '</td></tr>' +
          '<tr><td style="font-size:14px;color:#666666;padding:0 0 16px">' + esc(meta) + '</td></tr>' +
          chipHtml + rowHtml + reply +
        '</table>' +
      '</td></tr>' +
    '</table>' +
    '<p style="font-size:12px;color:#8a8899;margin:14px auto 0;max-width:600px;text-align:center">Sent from the form on <a href="' + siteUrl + '" style="color:#8a8899">hoffmandesign.com.au</a>. Also saved in Netlify under Forms.</p>' +
    '</td></tr></table></body></html>';
}

exports.handler = async (event) => {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.FORM_EMAIL_TO;
  const from = process.env.FORM_EMAIL_FROM;
  if (!key || !to || !from) {
    console.log('Form email skipped: RESEND_API_KEY, FORM_EMAIL_TO or FORM_EMAIL_FROM is not set.');
    return { statusCode: 200, body: 'not configured' };
  }

  let payload;
  try { payload = JSON.parse(event.body).payload; } catch (e) { return { statusCode: 400, body: 'bad payload' }; }
  const form = payload.form_name;
  const d = payload.data || {};
  const siteUrl = (process.env.URL || 'https://hoffmandesign.com.au').replace(/\/$/, '');
  const name = clean(d.name) || 'Someone';
  const email = clean(d.email);
  const when = sentAt(payload.created_at);
  const meta = (email ? email + ' · ' : '') + 'Sent ' + when;
  const stamp = shortStamp(payload.created_at);

  let message;
  if (form === 'quick-message') {
    message = {
      subject: 'Message from ' + name + ' · ' + stamp,
      html: layout({ siteUrl, tag: 'New message', heading: name + ' sent you a message.', meta, chips: [], rows: [['Message', clean(d.message)]], replyTo: email, replyName: name }),
      text: 'New message from ' + name + (email ? ' <' + email + '>' : '') + '\nSent ' + when + '\n\n' + clean(d.message)
    };
  } else if (form === 'design-brief') {
    const wording = await briefWording(siteUrl);
    const other = clean(d.project_other);
    const projects = clean(d.project).split(',').map((s) => s.trim()).filter(Boolean)
      .map((p) => (p === 'Something else' && other ? 'Something else: ' + other : p));
    const answers = {
      project: projects.join(', '),
      business: clean(d.business), style: clean(d.style), timing: clean(d.timing),
      budget: clean(d.budget), notes: clean(d.notes)
    };
    const rows = QUESTIONS.filter(([k]) => answers[k]).map(([k]) => [wording.get(k), answers[k]]);
    const chips = projects.map((p) => p.replace(/^Something else: /, ''))
      .concat([answers.timing, answers.budget].filter(Boolean));

    const files = [];
    for (let i = 1; i <= 10; i++) { const f = fileFrom(d['reference' + i]); if (f) files.push(f); }
    // attach files up to about 25 MB in total; anything beyond that is listed as a link instead
    const attachments = [], links = [];
    let total = 0;
    files.forEach((f) => {
      if (f.size && total + f.size > 25e6) { links.push(f); return; }
      total += f.size || 0;
      attachments.push({ filename: f.filename, path: f.url });
    });
    if (links.length) rows.push(['Reference files too large to attach', links.map((f) => f.filename + ': ' + f.url).join('\n')]);
    if (files.length) chips.push(files.length + (files.length === 1 ? ' reference file' : ' reference files'));

    message = {
      subject: 'Design brief from ' + name + ' · ' + stamp,
      html: layout({ siteUrl, tag: 'New design brief', heading: name + ' wants to work with you.', meta, chips, rows, replyTo: email, replyName: name }),
      text: 'New design brief from ' + name + (email ? ' <' + email + '>' : '') + '\nSent ' + when + '\n\n' +
        rows.map(([q, a]) => q + '\n' + a).join('\n\n'),
      attachments
    };
  } else {
    return { statusCode: 200, body: 'ignored form ' + form };
  }

  const body = { from, to: to.split(',').map((s) => s.trim()), subject: message.subject, html: message.html, text: message.text };
  if (email) body.reply_to = email;
  if (message.attachments && message.attachments.length) body.attachments = message.attachments;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const out = await res.text();
  console.log('Resend', res.status, out);
  return { statusCode: 200, body: 'sent ' + res.status };
};
