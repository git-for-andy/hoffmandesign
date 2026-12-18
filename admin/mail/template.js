/* Hoffman Design client emails: the one branded template.
   Used in two places so what Andy previews is exactly what gets sent:
     - the email tool's live preview (admin/mail/index.html, in the browser)
     - the sending function (netlify/functions/mail.js, on Netlify)
   Same look as the form emails: black header with the logo badge, white card, purple button, Andy's photo. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HDMail = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var BRAND = '#625EFF';
  var SITE = 'https://hoffmandesign.com.au';
  var FIRST = /\[\s*first\s*name\s*\]/gi;   // what Andy types to use each client's first name

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeUrl(u) {
    u = String(u || '').trim();
    if (/^mailto:[^\s"'<>]+$/i.test(u)) return u;
    if (/^https?:\/\/[^\s"'<>]+$/i.test(u)) return u;
    if (/^[a-z0-9.-]+\.[a-z]{2,}(\/[^\s"'<>]*)?$/i.test(u)) return 'https://' + u;
    return '';
  }
  // a paragraph of plain text: escaped, line breaks kept, web addresses turned into links, [first name] filled in
  function para(text, first) {
    var h = esc(text).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, function (u) {
      return '<a href="' + u + '" style="color:' + BRAND + ';text-decoration:underline">' + u.replace(/^https?:\/\//, '') + '</a>';
    });
    return h.replace(FIRST, first).replace(/\n/g, '<br>');
  }
  function paragraphs(body) {
    return String(body || '').replace(/\r/g, '').split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean);
  }

  /* c: { subject, preheader, heading, image, imageAlt, body, buttonLabel, buttonUrl, signoff, photo }
     o: { first: what replaces [first name] (already safe HTML), unsubscribe: link for the footer } */
  function render(c, o) {
    c = c || {}; o = o || {};
    var first = o.first == null ? 'there' : o.first;
    var unsub = o.unsubscribe || '#';
    var heading = String(c.heading || '').trim();
    var paras = paragraphs(c.body);
    var btnUrl = safeUrl(c.buttonUrl), btnLabel = String(c.buttonLabel || '').trim();
    var img = safeUrl(c.image) || (/^data:image\//.test(c.image || '') ? c.image : '');
    var signoff = String(c.signoff || '').trim();

    var html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
      '<meta name="color-scheme" content="light"><title>' + esc(c.subject || 'Hoffman Design') + '</title></head>' +
      '<body style="margin:0;padding:24px 12px;background:#f3f2f7;font-family:Helvetica,Arial,sans-serif;color:#0a0a0a">' +
      (c.preheader ? '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">' + esc(c.preheader) + '&#8199;&#65279;&#847;'.repeat(40) + '</div>' : '') +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">' +
      '<table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e4e1ee">' +
        '<tr><td style="background:#000000;padding:10px 28px 10px 10px">' +
          '<a href="' + SITE + '"><img src="' + SITE + '/assets/email/logo-badge.png" width="236" height="64" alt="Hoffman Design" style="display:block;border:0"></a>' +
        '</td></tr>' +
        (img ? '<tr><td style="padding:0"><img src="' + esc(img) + '" width="600" alt="' + esc(c.imageAlt || '') + '" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr>' : '') +
        '<tr><td style="padding:30px 28px 8px">' +
          '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' +
            (heading ? '<tr><td style="font-size:30px;line-height:1.1;font-weight:800;letter-spacing:-0.5px;padding:0 0 18px">' + para(heading, first) + '</td></tr>' : '') +
            paras.map(function (p) { return '<tr><td style="font-size:16px;line-height:1.6;color:#0a0a0a;padding:0 0 16px">' + para(p, first) + '</td></tr>'; }).join('') +
            (btnUrl && btnLabel ? '<tr><td style="padding:6px 0 22px"><a href="' + esc(btnUrl) + '" style="display:inline-block;border-radius:999px;padding:13px 22px;font-size:15px;font-weight:700;text-decoration:none;background:' + BRAND + ';color:#ffffff">' + esc(btnLabel) + ' &rarr;</a></td></tr>' : '') +
            '<tr><td style="border-top:1px solid #eeeeee;padding:18px 0 24px">' +
              '<table role="presentation" cellpadding="0" cellspacing="0"><tr>' +
                (c.photo === false ? '' : '<td valign="middle" style="padding:0 16px 0 0"><img src="' + SITE + '/assets/email/andy.jpg" width="64" height="64" alt="Andy" style="display:block;border:0;border-radius:32px;width:64px;height:64px"></td>') +
                '<td valign="middle" style="font-size:16px;line-height:1.5">' + (signoff ? para(signoff, first) + '<br>' : '') + '<b>Andy</b><br><span style="color:#666666">Hoffman Design · Mid North Coast, NSW</span></td>' +
              '</tr></table>' +
            '</td></tr>' +
          '</table>' +
        '</td></tr>' +
      '</table>' +
      '<p style="font-size:12px;line-height:1.6;color:#8a8899;margin:14px auto 0;max-width:600px;text-align:center">' +
        'You’re getting this because we’ve worked together. Just hit Reply to get in touch.<br>' +
        'Hoffman Design · Mid North Coast, NSW · <a href="' + SITE + '" style="color:#8a8899">hoffmandesign.com.au</a> · ' +
        '<a href="' + unsub + '" style="color:#8a8899">Unsubscribe</a></p>' +
      '</td></tr></table></body></html>';

    var plainFirst = o.firstText == null ? 'there' : o.firstText;
    var fill = function (s) { return String(s).replace(FIRST, plainFirst); };
    var text = (heading ? fill(heading) + '\n\n' : '') +
      paras.map(fill).join('\n\n') +
      (btnUrl && btnLabel ? '\n\n' + btnLabel + ': ' + btnUrl : '') +
      '\n\n' + (signoff ? fill(signoff) + '\n' : '') + 'Andy\nHoffman Design · Mid North Coast, NSW\n' + SITE +
      '\n\nYou’re getting this because we’ve worked together. Unsubscribe: ' + unsub;
    return { html: html, text: text };
  }

  // starting points in the tool
  var TEMPLATES = {
    christmas: {
      subject: 'Merry Christmas, [first name]',
      preheader: 'A quick thank you before the year wraps up.',
      heading: 'Merry Christmas, [first name]',
      image: '', imageAlt: '',
      body: 'Just a quick note to say thank you for working with me this year. It’s been a pleasure.\n\n' +
        'I hope you get a proper break over Christmas, with good food, good company and a bit of time off your feet.\n\n' +
        'I’m closed over the holidays and back in January, ready for whatever 2027 brings.',
      buttonLabel: '', buttonUrl: '',
      signoff: 'Merry Christmas,', photo: true
    },
    blank: { subject: '', preheader: '', heading: '', image: '', imageAlt: '', body: '', buttonLabel: '', buttonUrl: '', signoff: 'Cheers,', photo: true }
  };

  return { render: render, TEMPLATES: TEMPLATES, FIRST: FIRST, esc: esc, safeUrl: safeUrl };
});
