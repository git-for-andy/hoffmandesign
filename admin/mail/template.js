/* Hoffman Design client emails: the one branded template, built from blocks.
   Used in two places so what Andy previews is exactly what gets sent:
     - the email tool's live preview (admin/mail/, in the browser)
     - the sending function (netlify/functions/mail.js, on Netlify)
   The black header with the logo and the footer with the unsubscribe link are always there.
   Everything between them is a list of blocks Andy adds, orders and styles in the tool. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HDMail = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var BRAND = '#625EFF';
  var SITE = 'https://hoffmandesign.com.au';
  var ASSETS = SITE + '/assets/email/';
  var SOCIAL = { instagram: 'https://www.instagram.com/hoffmandesign_/', facebook: 'https://www.facebook.com/andyhoffmandesign/' };
  var FIRST = /\[\s*first\s*name\s*\]/gi;   // what Andy types to use each client's first name
  var PAD = 28;                              // space either side of the content inside the white card
  var INNER = 600 - PAD * 2;                 // content width: 544px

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
  var num = function (v, lo, hi, d) { v = Number(v); return isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d; };
  var pick = function (v, list, d) { return list.indexOf(v) > -1 ? v : d; };
  var str = function (v, max) { return String(v == null ? '' : v).slice(0, max); };

  /* Tidy a picture address. In the tool's preview a picture can be shown before it's on the website (data:);
     in a real email only pictures already on hoffmandesign.com.au are allowed. */
  function imgUrl(u, allowData) {
    u = String(u || '');
    if (allowData && /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(u)) return u;
    return /^https:\/\/hoffmandesign\.com\.au\/assets\/[a-z0-9._\/-]+$/i.test(u) ? u : '';
  }

  var hex = function (v) { return /^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v) : ''; };
  var opt = function (v, lo, hi) { return v === '' || v == null ? null : num(v, lo, hi, null); };
  /* Box styles a block can have (like Mailchimp's Styles tab): background, text colour, border,
     rounded corners, padding inside and space above and below. Empty means "the normal look". */
  function boxStyle(x) {
    x = x || {};
    return { bg: hex(x.bg), color: hex(x.color), border: num(x.border, 0, 8, 0), borderColor: hex(x.borderColor) || '#0a0a0a',
      radius: num(x.radius, 0, 40, 0), pt: opt(x.pt, 0, 80), pr: opt(x.pr, 0, 80), pb: opt(x.pb, 0, 80), pl: opt(x.pl, 0, 80),
      mt: opt(x.mt, 0, 96), mb: opt(x.mb, 0, 96) };
  }

  /* Every block, checked and limited, so nothing odd can reach an email. */
  function side(s, allowData) {
    s = s || {};
    return { kind: pick(s.kind, ['image', 'text'], 'text'), src: imgUrl(s.src, allowData), alt: str(s.alt, 200),
      radius: num(s.radius, 0, 40, 12), link: str(s.link, 500), heading: str(s.heading, 200), text: str(s.text, 3000) };
  }
  function block(b, allowData) {
    b = b || {};
    var out = blockFields(b, allowData);
    if (out && out.type !== 'spacer' && out.type !== 'divider') out.box = boxStyle(b.box);
    if (out && b.id) out.id = str(b.id, 20);
    return out;
  }
  function blockFields(b, allowData) {
    var align = pick(b.align, ['left', 'center', 'right'], 'left');
    switch (b.type) {
      case 'heading': return { type: 'heading', text: str(b.text, 300), size: pick(b.size, ['l', 'm', 's'], 'l'), align: align };
      case 'text': return { type: 'text', text: str(b.text, 8000), align: align };
      case 'image': return { type: 'image', src: imgUrl(b.src, allowData), alt: str(b.alt, 200), width: num(b.width, 20, 100, 100),
        radius: num(b.radius, 0, 40, 0), align: pick(b.align, ['left', 'center', 'right'], 'center'), link: str(b.link, 500), bleed: !!b.bleed,
        size: pick(b.size, ['original', 'fill', 'scale'], 'fill'), nw: num(b.nw, 0, 20000, 0) };
      case 'button': return { type: 'button', label: str(b.label, 60), url: str(b.url, 500), align: align, color: pick(b.color, ['purple', 'black'], 'purple') };
      case 'divider': return { type: 'divider' };
      case 'spacer': return { type: 'spacer', height: num(b.height, 8, 96, 24) };
      case 'columns': return { type: 'columns', layout: pick(b.layout, ['1:1', '1:2', '2:1'], '1:1'), left: side(b.left, allowData), right: side(b.right, allowData) };
      case 'social': return { type: 'social', align: align };
      case 'signoff': return { type: 'signoff', text: str(b.text, 120), photo: b.photo !== false };
    }
    return null;
  }
  // an email from before blocks existed (heading, picture, message, button, sign-off) becomes blocks
  function fromLegacy(c) {
    var out = [];
    if (c.image) out.push({ type: 'image', src: c.image, alt: c.imageAlt, width: 100, radius: 0, align: 'center', bleed: true });
    if (c.heading) out.push({ type: 'heading', text: c.heading, size: 'l' });
    if (String(c.body || '').trim()) out.push({ type: 'text', text: c.body });
    if (c.buttonLabel && c.buttonUrl) out.push({ type: 'button', label: c.buttonLabel, url: c.buttonUrl });
    out.push({ type: 'signoff', text: c.signoff || '', photo: c.photo !== false });
    return out;
  }
  function normalize(c, allowData) {
    c = c || {};
    var blocks = Array.isArray(c.blocks) ? c.blocks : fromLegacy(c);
    return {
      subject: str(c.subject, 200).trim(), preheader: str(c.preheader, 200),
      blocks: blocks.slice(0, 60).map(function (b) { return block(b, allowData); }).filter(Boolean)
    };
  }

  // a run of text: escaped; **bold**, [words](link) and web addresses become links; [first name] filled in; line breaks kept
  var A = function (u, label) { return '<a href="' + u + '" style="color:' + BRAND + ';text-decoration:underline">' + label + '</a>'; };
  function inline(text, first) {
    var h = esc(text).replace(FIRST, '\u0001');
    h = h.replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
    var links = [];
    h = h.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, function (m, label, url) {
      var u = safeUrl(url.replace(/&amp;/g, '&')); if (!u) return m;
      links.push(A(esc(u), label)); return '\u0002' + (links.length - 1) + '\u0002';
    });
    h = h.replace(/(^|[\s(])(https?:\/\/[^\s<\u0002]+[^\s<.,;:!?)\u0002])/g, function (m, pre, u) { return pre + A(u, u.replace(/^https?:\/\//, '')); });
    h = h.replace(/\u0002(\d+)\u0002/g, function (m, i) { return links[i]; });
    return h.replace(/\u0001/g, first).replace(/\n/g, '<br>');
  }
  function plain(text, first) {
    return String(text || '').replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, '$1 ($2)').replace(FIRST, first);
  }
  var paras = function (t) { return String(t || '').replace(/\r/g, '').split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean); };
  var SIZES = { l: [30, 800, 1.1], m: [24, 800, 1.15], s: [19, 700, 1.25] };

  function img(src, alt, w, radius, link) {
    var tag = '<img src="' + esc(src) + '" width="' + w + '" alt="' + esc(alt) + '" style="display:block;width:100%;max-width:' + w + 'px;height:auto;border:0;' +
      (radius ? 'border-radius:' + radius + 'px;' : '') + '">';
    var u = safeUrl(link);
    return u ? '<a href="' + esc(u) + '" style="display:block">' + tag + '</a>' : tag;
  }
  function sideHtml(s, w, first, preview) {
    if (s.kind === 'image') return s.src ? img(s.src, s.alt, w, s.radius, s.link) : (preview ? '<div style="border:2px dashed #cfcbe0;border-radius:12px;padding:40px 10px;text-align:center;color:#8a8899;font-size:14px">Picture goes here</div>' : '');
    return (s.heading ? '<div style="font-size:19px;line-height:1.25;font-weight:700;padding:0 0 8px">' + inline(s.heading, first) + '</div>' : '') +
      paras(s.text).map(function (p) { return '<div style="font-size:16px;line-height:1.6;padding:0 0 12px">' + inline(p, first) + '</div>'; }).join('');
  }

  /* c: { subject, preheader, blocks }
     o: { first: what replaces [first name] (already safe HTML), firstText (plain), unsubscribe: footer link,
          preview: true in the tool (pictures not yet on the website can show; each block is tagged so a click can find it) } */
  function render(c, o) {
    o = o || {};
    c = normalize(c, !!o.preview);
    var first = o.first == null ? 'there' : o.first;
    var plainFirst = o.firstText == null ? 'there' : o.firstText;
    var unsub = o.unsubscribe || '#';
    var text = [];

    var rows = c.blocks.map(function (b, i) {
      var tag = o.preview ? ' data-b="' + i + '"' : '';
      var bx = b.box || boxStyle();
      /* the block's row: space above and below, the card's side gutter, then (if styled) a box with its own
         background, border, corners and padding. dflt = [space above, space below] for the normal look. */
      var wrap = function (inner, dflt, al, side) {
        al = al || 'left'; side = side == null ? PAD : side;
        var mt = bx.mt == null ? dflt[0] : bx.mt, mb = bx.mb == null ? dflt[1] : bx.mb;
        var filled = bx.bg || bx.border, padd = function (v) { return v == null ? (filled ? 20 : 0) : v; };
        var pads = [padd(bx.pt), padd(bx.pr), padd(bx.pb), padd(bx.pl)];
        var styled = filled || bx.radius || pads.some(Boolean) || bx.color;
        var colour = bx.color || '#0a0a0a';
        var body = styled
          ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate"><tr><td align="' + al + '" style="padding:' + pads.join('px ') + 'px;text-align:' + al + ';color:' + colour + ';' +
            (bx.bg ? 'background:' + bx.bg + ';' : '') + (bx.border ? 'border:' + bx.border + 'px solid ' + bx.borderColor + ';' : '') + (bx.radius ? 'border-radius:' + bx.radius + 'px;' : '') + '">' + inner + '</td></tr></table>'
          : inner;
        return '<tr><td' + tag + ' align="' + al + '" style="padding:' + mt + 'px ' + side + 'px ' + mb + 'px;text-align:' + al + ';color:' + colour + '">' + body + '</td></tr>';
      };
      var hint = function (msg, dflt) { return o.preview ? wrap('<div style="border:2px dashed #cfcbe0;border-radius:12px;padding:18px 12px;text-align:center;color:#8a8899;font-size:14px">' + msg + '</div>', dflt || [0, 16]) : ''; };
      if (b.type === 'heading') {
        if (!b.text.trim()) return hint('Heading', [4, 16]);
        var z = SIZES[b.size]; text.push(plain(b.text, plainFirst));
        return wrap('<div style="font-size:' + z[0] + 'px;line-height:' + z[2] + ';font-weight:' + z[1] + ';letter-spacing:' + (b.size === 's' ? 0 : -0.5) + 'px">' + inline(b.text, first) + '</div>', [4, 16], b.align);
      }
      if (b.type === 'text') {
        var ps = paras(b.text); if (!ps.length) return hint('Text');
        text.push(ps.map(function (p) { return plain(p, plainFirst); }).join('\n\n'));
        return wrap(ps.map(function (p, k) { return '<div style="font-size:16px;line-height:1.6;' + (k ? 'padding-top:16px' : '') + '">' + inline(p, first) + '</div>'; }).join(''), [0, 16], b.align);
      }
      if (b.type === 'image') {
        if (!b.src) return hint('Picture goes here', [0, 20]);
        if (b.alt) text.push('[' + b.alt + ']');
        if (b.bleed) return '<tr><td' + tag + ' style="padding:0 0 ' + (bx.mb == null ? 24 : bx.mb) + 'px">' + img(b.src, b.alt, 600, 0, b.link) + '</td></tr>';
        var pct = b.size === 'fill' ? 100 : b.size === 'original' && b.nw ? Math.min(100, Math.round(b.nw / INNER * 100)) : b.width;
        var w = Math.round(INNER * pct / 100);
        var m = b.align === 'center' ? 'margin:0 auto;' : b.align === 'right' ? 'margin:0 0 0 auto;' : '';
        return wrap('<table role="presentation" cellpadding="0" cellspacing="0" width="' + w + '" align="' + b.align + '" style="width:' + pct + '%;max-width:' + w + 'px;' + m + '"><tr><td>' +
          img(b.src, b.alt, w, b.radius, b.link) + '</td></tr></table>', [0, 20], b.align);
      }
      if (b.type === 'button') {
        var u = safeUrl(b.url);
        if (!b.label.trim() || !u) return hint((esc(b.label) || 'Button') + ' (needs text and a link)', [6, 22]);
        text.push(plain(b.label, plainFirst) + ': ' + u);
        return wrap('<a href="' + esc(u) + '" style="display:inline-block;border-radius:999px;padding:13px 22px;font-size:15px;font-weight:700;text-decoration:none;background:' +
          (b.color === 'black' ? '#0a0a0a' : BRAND) + ';color:#ffffff">' + inline(b.label, first) + ' &rarr;</a>', [6, 22], b.align);
      }
      if (b.type === 'divider') return '<tr><td' + tag + ' style="padding:6px ' + PAD + 'px 22px"><div style="border-top:1px solid #e6e3ef;font-size:0;line-height:0">&nbsp;</div></td></tr>';
      if (b.type === 'spacer') return '<tr><td' + tag + ' style="height:' + b.height + 'px;font-size:0;line-height:0">&nbsp;</td></tr>';
      if (b.type === 'columns') {
        var styledCols = bx.bg || bx.border;
        var total = 598 - 40 - 4 - (styledCols ? 40 + 2 * bx.border : 0), gap = 8;   // 598: inside the card's 1px border; 4px spare so they never wrap early   // fluid columns: side by side on wide screens, stacked on phones
        var split = b.layout === '1:2' ? [1 / 3, 2 / 3] : b.layout === '2:1' ? [2 / 3, 1 / 3] : [.5, .5];
        var ws = split.map(function (f) { return Math.round(total * f); });
        var col = function (s, cw) {
          return '<div style="display:inline-block;width:100%;max-width:' + cw + 'px;vertical-align:top;font-size:16px;text-align:left"><div style="padding:0 ' + gap + 'px 16px">' + sideHtml(s, cw - gap * 2, first, o.preview) + '</div></div>';
        };
        [b.left, b.right].forEach(function (s) {
          if (s.kind === 'text') { var t = [s.heading, s.text].filter(Boolean).map(function (x) { return plain(x, plainFirst); }).join('\n'); if (t) text.push(t); }
          else if (s.alt) text.push('[' + s.alt + ']');
        });
        return wrap('<div style="font-size:0">' +
          '<!--[if mso]><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td width="' + ws[0] + '" valign="top"><![endif]-->' + col(b.left, ws[0]) +
          '<!--[if mso]></td><td width="' + ws[1] + '" valign="top"><![endif]-->' + col(b.right, ws[1]) +
          '<!--[if mso]></td></tr></table><![endif]--></div>', [0, 8], 'left', 20);
      }
      if (b.type === 'social') {
        text.push('Instagram: ' + SOCIAL.instagram + '\nFacebook: ' + SOCIAL.facebook);
        var icon = function (k, label) { return '<a href="' + SOCIAL[k] + '" style="display:inline-block;margin:0 6px"><img src="' + ASSETS + k + '.png" width="36" height="36" alt="' + label + '" style="display:block;border:0;width:36px;height:36px"></a>'; };
        return wrap(icon('instagram', 'Instagram') + icon('facebook', 'Facebook'), [4, 22], b.align, PAD - 6);
      }
      if (b.type === 'signoff') {
        text.push((b.text ? plain(b.text, plainFirst) + '\n' : '') + 'Andy\nHoffman Design · Mid North Coast, NSW\n' + SITE);
        var line = !(bx.bg || bx.border);
        return wrap('<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="' + (line ? 'border-top:1px solid #eeeeee;padding:18px 0 0' : '') + '">' +
          '<table role="presentation" cellpadding="0" cellspacing="0"><tr>' +
          (b.photo ? '<td valign="middle" style="padding:0 16px 0 0"><img src="' + ASSETS + 'andy.jpg" width="64" height="64" alt="Andy" style="display:block;border:0;border-radius:32px;width:64px;height:64px"></td>' : '') +
          '<td valign="middle" style="font-size:16px;line-height:1.5">' + (b.text ? inline(b.text, first) + '<br>' : '') + '<b>Andy</b><br><span style="opacity:.7">Hoffman Design · Mid North Coast, NSW</span></td>' +
          '</tr></table></td></tr></table>', [0, 24]);
      }
      return '';
    }).join('');

    var b0 = c.blocks[0], startsBleed = b0 && b0.type === 'image' && b0.bleed && b0.src;
    var html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
      '<meta name="color-scheme" content="light"><title>' + esc(c.subject || 'Hoffman Design') + '</title>' +
      (o.preview ? '<style>[data-b]{cursor:pointer}[data-b]:hover{outline:2px dashed #b9b6ff;outline-offset:-2px}[data-b].on{outline:2px solid ' + BRAND + ';outline-offset:-2px}</style>' : '') +
      '</head>' +
      '<body style="margin:0;padding:24px 12px;background:#f3f2f7;font-family:Helvetica,Arial,sans-serif;color:#0a0a0a">' +
      (c.preheader ? '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">' + esc(c.preheader) + '&#8199;&#65279;&#847;'.repeat(40) + '</div>' : '') +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">' +
      '<table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e4e1ee">' +
        '<tr><td style="background:#000000;padding:10px 28px 10px 10px">' +
          '<a href="' + SITE + '"><img src="' + ASSETS + 'logo-badge.png" width="236" height="64" alt="Hoffman Design" style="display:block;border:0"></a>' +
        '</td></tr>' +
        (startsBleed ? '' : '<tr><td style="height:26px;font-size:0;line-height:0">&nbsp;</td></tr>') +
        rows +
        '<tr><td style="height:4px;font-size:0;line-height:0">&nbsp;</td></tr>' +
      '</table>' +
      '<p style="font-size:12px;line-height:1.6;color:#8a8899;margin:14px auto 0;max-width:600px;text-align:center">' +
        'You’re getting this because we’ve worked together. Just hit Reply to get in touch.<br>' +
        'Hoffman Design · Mid North Coast, NSW · <a href="' + SITE + '" style="color:#8a8899">hoffmandesign.com.au</a> · ' +
        '<a href="' + esc(unsub) + '" style="color:#8a8899">Unsubscribe</a></p>' +
      '</td></tr></table></body></html>';

    return { html: html, text: text.join('\n\n') + '\n\nYou’re getting this because we’ve worked together. Unsubscribe: ' + unsub };
  }

  // starting points in the tool
  var TEMPLATES = {
    christmas: {
      subject: 'Merry Christmas, [first name]',
      preheader: 'A quick thank you before the year wraps up.',
      blocks: [
        { type: 'heading', text: 'Merry Christmas, [first name]', size: 'l', align: 'left' },
        { type: 'text', align: 'left', text: 'Just a quick note to say thank you for working with me this year. It’s been a pleasure.\n\n' +
          'I hope you get a proper break over Christmas, with good food, good company and a bit of time off your feet.\n\n' +
          'I’m closed over the holidays and back in January, ready for whatever 2027 brings.' },
        { type: 'signoff', text: 'Merry Christmas,', photo: true }
      ]
    },
    blank: { subject: '', preheader: '', blocks: [{ type: 'heading', text: '', size: 'l', align: 'left' }, { type: 'text', text: '', align: 'left' }, { type: 'signoff', text: 'Cheers,', photo: true }] }
  };
  // a new block of each kind, as it first appears
  var NEW = {
    heading: function () { return { type: 'heading', text: 'New heading', size: 'm', align: 'left' }; },
    text: function () { return { type: 'text', text: '', align: 'left' }; },
    image: function () { return { type: 'image', src: '', alt: '', width: 100, radius: 16, align: 'center', link: '', bleed: false }; },
    button: function () { return { type: 'button', label: 'See my latest work', url: 'hoffmandesign.com.au', align: 'left', color: 'purple' }; },
    columns: function () { return { type: 'columns', layout: '1:1', left: { kind: 'image', src: '', alt: '', radius: 12, link: '', heading: '', text: '' }, right: { kind: 'text', src: '', alt: '', radius: 12, link: '', heading: 'A heading', text: 'A few words beside the picture.' } }; },
    divider: function () { return { type: 'divider' }; },
    spacer: function () { return { type: 'spacer', height: 24 }; },
    social: function () { return { type: 'social', align: 'center' }; },
    signoff: function () { return { type: 'signoff', text: 'Cheers,', photo: true }; }
  };

  return { render: render, normalize: normalize, TEMPLATES: TEMPLATES, NEW: NEW, FIRST: FIRST, esc: esc, safeUrl: safeUrl, SITE: SITE };
});
