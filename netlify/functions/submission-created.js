/* Runs on Netlify each time a form on the site is submitted (Netlify calls a function with this exact name).
   It sends a designed email through Resend:
     - a unique subject, so email apps don't group submissions into one conversation
     - bold questions with answers, only the ones that were filled in
     - reference images attached as real files
     - Reply goes straight to the person who filled in the form
   It also sends the person who filled in the form a short thank-you ("auto-reply") that says what happens next.
   The auto-reply never repeats what they typed (apart from a tidied first name), so the form can't be used
   to send someone else's words from your address.

   Settings (Netlify → Project configuration → Environment variables):
     RESEND_API_KEY   the key from resend.com (keep it secret, never in the code)
     FORM_EMAIL_TO    where submissions go, e.g. andy@hoffmandesign.com.au
     FORM_EMAIL_FROM  a sender on your verified Resend domain,
                      e.g. Hoffman Design <forms@send.hoffmandesign.com.au>

   Netlify still saves every submission under Forms, even if this email fails. */

const BRAND = '#625EFF';

// how soon you usually reply, shown in the thank-you email
const REPLY_TIME = 'within one to two business days';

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
  // logo-badge.png is the white logo on its own black pill, so it still shows when an email app's dark mode turns the header white
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>' +
    '<body style="margin:0;padding:24px 12px;background:#f3f2f7;font-family:Helvetica,Arial,sans-serif;color:#0a0a0a">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">' +
    '<table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e4e1ee">' +
      '<tr><td style="background:#000000;padding:10px 28px 10px 10px">' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
          '<td><img src="' + siteUrl + '/assets/email/logo-badge.png" width="236" height="64" alt="Hoffman Design" style="display:block;border:0"></td>' +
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

/* ---------- thank-you email to the person who filled in the form ---------- */
// a safe first name: letters only, no links, short; otherwise just "there"
function firstName(raw) {
  const first = String(raw || '').trim().split(/\s+/)[0] || '';
  if (!first || first.length > 24 || /[^A-Za-zÀ-ÖØ-öø-ÿ'’-]/.test(first)) return 'there';
  return first.charAt(0).toUpperCase() + first.slice(1);
}
const validEmail = (e) => /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(e) && e.length <= 254;

function thankYou({ siteUrl, kind, first }) {
  const brief = kind === 'design-brief';
  const steps = brief
    ? [['I read your brief', 'I go through every answer and any reference files you sent, ' + REPLY_TIME + '.'],
       ['We have a quick chat', 'I’ll reply with any questions and find a time to talk about your business and what you need.'],
       ['You get a clear quote', 'Scope, timeline and price, all in writing, before any work starts.']]
    : [['I read your message', 'Every message comes straight to me, and I reply ' + REPLY_TIME + '.'],
       ['We work out the next step', 'Whether that’s a quick answer, a chat or a quote, I’ll let you know what makes sense.']];
  const stepHtml = steps.map(([t, d], i) =>
    '<tr><td style="padding:0 0 16px" valign="top">' +
      '<table role="presentation" cellpadding="0" cellspacing="0"><tr>' +
        '<td valign="top" style="padding:0 14px 0 0"><div style="width:30px;height:30px;border-radius:15px;background:' + BRAND + ';color:#ffffff;font-size:14px;font-weight:700;line-height:30px;text-align:center">' + (i + 1) + '</div></td>' +
        '<td valign="top"><div style="font-size:16px;font-weight:700;color:#0a0a0a;margin:4px 0 2px">' + t + '</div>' +
        '<div style="font-size:15px;line-height:1.5;color:#444444">' + d + '</div></td>' +
      '</tr></table>' +
    '</td></tr>'
  ).join('');
  const heading = brief ? 'Thanks, ' + esc(first) + '. Your brief is in.' : 'Thanks, ' + esc(first) + '. Your message is in.';
  const intro = brief
    ? 'Thanks for taking the time to fill in the design brief. It gives me a real head start on your project. Here’s what happens next:'
    : 'Thanks for getting in touch. Here’s what happens next:';
  const button = (href, label, solid) =>
    '<a href="' + href + '" style="display:inline-block;margin:0 8px 8px 0;border-radius:999px;padding:12px 20px;font-size:15px;font-weight:700;text-decoration:none;' +
    (solid ? 'background:' + BRAND + ';color:#ffffff' : 'background:#ffffff;color:#0a0a0a;border:2px solid #0a0a0a') + '">' + label + '</a>';
  const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>' +
    '<body style="margin:0;padding:24px 12px;background:#f3f2f7;font-family:Helvetica,Arial,sans-serif;color:#0a0a0a">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">' +
    '<table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e4e1ee">' +
      '<tr><td style="background:#000000;padding:10px 28px 10px 10px">' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
          '<td><a href="' + siteUrl + '"><img src="' + siteUrl + '/assets/email/logo-badge.png" width="236" height="64" alt="Hoffman Design" style="display:block;border:0"></a></td>' +
          '<td align="right"><span style="display:inline-block;background:' + BRAND + ';color:#ffffff;border-radius:999px;padding:7px 13px;font-size:13px;font-weight:600">' + (brief ? 'Brief received' : 'Message received') + '</span></td>' +
        '</tr></table>' +
      '</td></tr>' +
      '<tr><td style="padding:28px 28px 8px">' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' +
          '<tr><td style="font-size:30px;line-height:1.1;font-weight:800;letter-spacing:-0.5px;padding:0 0 14px">' + heading + '</td></tr>' +
          '<tr><td style="font-size:16px;line-height:1.5;color:#0a0a0a;padding:0 0 22px">' + intro + '</td></tr>' +
          stepHtml +
          '<tr><td style="font-size:16px;line-height:1.5;padding:6px 0 18px">In the meantime, have a look through some recent work.</td></tr>' +
          '<tr><td style="padding:0 0 18px">' + button(siteUrl + '/#work', 'See my work', true) + (brief ? '' : button(siteUrl + '/#contact', 'Fill in a design brief', false)) + '</td></tr>' +
          '<tr><td style="border-top:1px solid #eeeeee;padding:18px 0 22px">' +
            '<table role="presentation" cellpadding="0" cellspacing="0"><tr>' +
              '<td valign="middle" style="padding:0 16px 0 0"><img src="' + siteUrl + '/assets/email/andy.jpg" width="64" height="64" alt="Andy" style="display:block;border:0;border-radius:32px;width:64px;height:64px"></td>' +
              '<td valign="middle" style="font-size:16px;line-height:1.5">Cheers,<br><b>Andy</b><br><span style="color:#666666">Hoffman Design · Mid North Coast, NSW</span></td>' +
            '</tr></table>' +
          '</td></tr>' +
        '</table>' +
      '</td></tr>' +
    '</table>' +
    '<p style="font-size:12px;line-height:1.5;color:#8a8899;margin:14px auto 0;max-width:600px;text-align:center">You’re getting this because you used the form on <a href="' + siteUrl + '" style="color:#8a8899">hoffmandesign.com.au</a>. Need to add something? Just hit Reply.</p>' +
    '</td></tr></table></body></html>';
  const text = (brief ? 'Thanks, ' + first + '. Your brief is in.' : 'Thanks, ' + first + '. Your message is in.') + '\n\n' + intro + '\n\n' +
    steps.map(([t, d], i) => (i + 1) + '. ' + t + '\n   ' + d.replace(/’/g, "'")).join('\n\n') +
    '\n\nIn the meantime, have a look through some recent work: ' + siteUrl + '/#work\n\nCheers,\nAndy\nHoffman Design · Mid North Coast, NSW\n\nNeed to add something? Just hit Reply.';
  return {
    subject: brief ? 'Thanks, ' + first + '. I’ve got your brief' : 'Thanks, ' + first + '. I’ve got your message',
    html, text: text.replace(/’/g, "'")
  };
}

exports.thankYou = thankYou;
exports.firstName = firstName;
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

  // thank-you email to the person who filled in the form (Netlify only runs this for submissions that passed its spam filter)
  let auto = 'skipped';
  if (email && validEmail(email)) {
    try {
      const ty = thankYou({ siteUrl, kind: form, first: firstName(d.name) });
      const r2 = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [email], reply_to: to.split(',')[0].trim(), subject: ty.subject, html: ty.html, text: ty.text })
      });
      auto = String(r2.status);
      console.log('Resend auto-reply', r2.status, await r2.text());
    } catch (e) { console.log('Auto-reply failed', e && e.message); }
  }
  return { statusCode: 200, body: 'sent ' + res.status + ', auto-reply ' + auto };
};
