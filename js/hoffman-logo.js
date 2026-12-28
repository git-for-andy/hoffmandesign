/* Hoffman Design animated logo: <hoffman-logo>. No dependencies. See README.md. */
var HoffmanLogo = (function () {
  'use strict';

  /* All sizes are in logo units (the logo is 387.38 x 77.04). */
  var MID = 38.52, R = 38.52, RING = 6.8;
  var XN = 70.23;            // where the pill starts in the finished logo
  var XF = 387.0;            // where the pill ends in the finished logo (the real cap is slightly off-round, so this splits the error)
  var K_PK = 22;             // extra blend radius while the neck is stretched
  var N_PK = 92;             // how far the pill's near end is pulled from the circle at the peak
  var K_END = 9.2;           // blend radius that matches the notch in the real logo
  var T_E = 0.067;           // the moment the pill starts to bud out of the circle
  var T_DONE = 0.9;          // from here on the untouched logo is shown
  var W_FULL = 387.38;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function sm(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function f2(n) { return Math.round(n * 100) / 100; }

  // What is left of a spring step: 1 at the start, 0 once settled, below 0 while it overshoots.
  function res(tau, z, w) {
    if (tau <= 0) return 1;
    if (z >= 1) return (1 + w * tau) * Math.exp(-w * tau);
    var wd = w * Math.sqrt(1 - z * z);
    return Math.exp(-z * w * tau) * (Math.cos(wd * tau) + (z * w / wd) * Math.sin(wd * tau));
  }

  var FINAL = {
    aL: MID, aR: MID, rA: R, k: K_END, rB: R, far: XF, n: XN,
    lam: 1, alpha: 1, sigma: 0, hAlpha: 1, hBlur: 0
  };

  /* How far the elastic stretch reaches past the logo's own box at its peak (in logo units).
     When the logo sits in a container that clips, the page measures how much room there is
     and the overshoot is scaled down to fit, so nothing is ever cut off. */
  var OV_R = 32, OV_V = 8;
  var NOLIM = { r: 1e9, l: 1e9, v: 1e9 };

  function params(t, lim) {
    lim = lim || NOLIM;
    var tau = t - T_E, tp = tau > 0 ? tau : 0;
    var p = {};

    // the circle: a small squeeze, a lean toward the pill, then a gentle recoil
    var dx = 5 * sm(t / 0.10) * res(t - 0.10, 0.5, 16);
    var ext = t < T_E ? 9 * sm(t / T_E) : 9 * (1 - sm((t - T_E) / 0.09));
    var dip = 0.05 * sm(t / 0.035) * (1 - sm((t - 0.035) / 0.04));
    p.rA = R * (1 - dip);
    p.aL = MID + dx;
    p.aR = MID + dx + ext;

    // the pill: its far end and its height spring out and overshoot
    p.hasB = tau > -0.04;
    var w = sm((tau + 0.05) / 0.05) * (1 - sm((tau - 0.22) / 0.25));
    p.k = (K_END + K_PK * w) * sm((tau + 0.04) / 0.04);
    p.far = 60 + (XF - 60) * (1 - res(tp, 0.6, 16.5));
    p.rB = R * (1 - 0.55 * res(tp, 0.4, 17.5));

    // the near end is pulled away from the circle, which stretches and pinches the neck, then snaps back
    function nA(x) { return XN + (45 - XN) * res(x, 0.9, 14); }
    if (tp < 0.215) p.n = nA(tp) + (N_PK - nA(0.215)) * sm((tp - 0.07) / 0.145);
    else p.n = XN + (N_PK - XN) * res(tp - 0.215, 0.35, 26);

    // the lettering spreads out with the pill and comes into focus
    p.lam = (p.far - p.n) / (XF - XN);
    p.alpha = tau > 0 ? sm(tau / 0.2) : 0;
    p.sigma = tau > 0 ? 2.6 * (1 - sm(tau / 0.22)) : 2.6;

    // the H blurs out as the circle squeezes and comes back into focus
    var bH = sm(t / 0.06) * (1 - sm((t - 0.09) / 0.16));
    p.hAlpha = 1 - 0.8 * bH;
    p.hBlur = 2 * bH;

    // ease every value onto its exact final value so the hand-over to the real logo is invisible
    var f = sm((t - 0.65) / 0.25);
    if (f > 0) for (var key in FINAL) p[key] = lerp(p[key], FINAL[key], f);

    // fit the stretch to the room available around the logo
    if (p.far > XF) p.far = XF + clamp(lim.r / OV_R, 0, 1) * (p.far - XF);
    if (p.rB > R) p.rB = R + clamp(lim.v / OV_V, 0, 1) * (p.rB - R);
    if (p.aL - p.rA < -lim.l) p.aL = p.rA - lim.l;
    p.lam = (p.far - p.n) / (XF - XN);

    p.bR = p.far - p.rB;
    p.bL = Math.min(p.n + p.rB, p.bR);
    return p;
  }

  /* ---------------- shape ---------------- */
  function capsule(px, py, x1, x2, r) {
    var qx = px < x1 ? x1 : (px > x2 ? x2 : px);
    var dx = px - qx, dy = py - MID;
    return Math.sqrt(dx * dx + dy * dy) - r;
  }

  function outline(p) {
    var hasB = p.hasB && p.k > 0.01;
    function d(x, y) {
      var a = capsule(x, y, p.aL, p.aR, p.rA);
      if (!hasB) return a;
      var b = capsule(x, y, p.bL, p.bR, p.rB);
      var h = Math.max(p.k - Math.abs(a - b), 0) / p.k;
      return Math.min(a, b) - h * h * p.k * 0.25;
    }
    var E = 0.05, gx = 0, gy = 0;
    function grad(x, y) {
      gx = (d(x + E, y) - d(x - E, y)) / (2 * E);
      gy = (d(x, y + E) - d(x, y - E)) / (2 * E);
      var l = Math.sqrt(gx * gx + gy * gy) || 1;
      gx /= l; gy /= l;
    }
    // start on the far left edge of the circle
    var lo = p.aL - p.rA - 10, hi = p.aL;
    for (var i = 0; i < 32; i++) { var m = (lo + hi) / 2; if (d(m, MID) > 0) lo = m; else hi = m; }
    var x0 = (lo + hi) / 2, y0 = MID, x = x0, y = y0, h = 1;
    var pts = [x0, y0];
    for (var s = 0; s < 3000; s++) {
      grad(x, y);
      var tx = gy, ty = -gx, nx, ny, ok = false, tries = 0;
      while (!ok) {
        nx = x + h * tx; ny = y + h * ty;
        for (var j = 0; j < 3; j++) {
          grad(nx, ny);
          var dd = d(nx, ny);
          nx -= dd * gx; ny -= dd * gy;
        }
        grad(nx, ny);
        var c = gy * tx + (-gx) * ty;
        if (c < 0.985 && h > 0.12 && tries < 6) { h *= 0.5; tries++; continue; }
        ok = true;
        if (c > 0.998 && h < 1.2) h = Math.min(h * 1.4, 1.2);
      }
      x = nx; y = ny;
      pts.push(x, y);
      var ex = x - x0, ey = y - y0;
      if (s > 10 && ex * ex + ey * ey < h * h) break;
    }
    var out = 'M';
    for (var q = 0; q < pts.length; q += 2) out += (q ? 'L' : '') + f2(pts[q]) + ' ' + f2(pts[q + 1]);
    return out + 'Z';
  }

  function capsulePath(x1, x2, r) {
    var y0 = MID - r, y1 = MID + r;
    return 'M' + f2(x1) + ' ' + f2(y0) + 'H' + f2(x2) + 'A' + f2(r) + ' ' + f2(r) + ' 0 0 1 ' + f2(x2) + ' ' + f2(y1) +
      'H' + f2(x1) + 'A' + f2(r) + ' ' + f2(r) + ' 0 0 1 ' + f2(x1) + ' ' + f2(y0) + 'Z';
  }

  /* ---------------- drawing ---------------- */
  function build(svg, DATA, uid) {
    var id = function (n) { return 'hd-' + n + '-' + uid; };
    var url = function (n) { return 'url(#' + id(n) + ')'; };
    var REG = 'x="-160" y="-80" width="720" height="240"';
    var LET = DATA.letters;

    var knocks = '', counters = '', fin = '';
    for (var i = 0; i < LET.length; i++) knocks += '<path class="hd-k" d="' + LET[i].d + '"/>';
    for (var c = 0; c < DATA.counters.length; c++) {
      counters += '<path class="hd-c" data-o="' + DATA.counters[c].owner + '" fill="currentColor" d="' + DATA.counters[c].d + '"/>';
    }
    for (var e = 0; e < DATA.final.length; e++) fin += '<path fill="currentColor" d="' + DATA.final[e] + '"/>';

    svg.innerHTML =
      '<defs>' +
        '<filter id="' + id('fl') + '" filterUnits="userSpaceOnUse" ' + REG + '><feGaussianBlur stdDeviation="0"/></filter>' +
        '<filter id="' + id('fh') + '" filterUnits="userSpaceOnUse" ' + REG + '><feGaussianBlur stdDeviation="0"/></filter>' +
        '<mask id="' + id('mask') + '" maskUnits="userSpaceOnUse" ' + REG + '>' +
          '<rect ' + REG + ' fill="#fff"/>' +
          '<path class="hd-hole" fill="#000" d=""/>' +
          '<g class="hd-kn" fill="#000">' + knocks + '</g>' +
        '</mask>' +
        '<clipPath id="' + id('clip') + '"><path class="hd-clip" d=""/></clipPath>' +
      '</defs>' +
      '<g class="hd-stage">' +
        // backing: a rounded bar just inside the pill, behind the knocked-out lettering (filled by setSolid)
        '<path class="hd-back" style="opacity:0" fill-rule="nonzero" d=""/>' +
        '<g class="hd-proc">' +
          '<path class="hd-shape" fill="currentColor" mask="' + url('mask') + '" d=""/>' +
          '<g clip-path="' + url('clip') + '"><g class="hd-cn">' + counters + '</g></g>' +
          '<path class="hd-h" fill="currentColor" d="' + DATA.markH + '"/>' +
        '</g>' +
        '<g class="hd-final" style="display:none">' + fin + '</g>' +
      '</g>';

    var q = function (s) { return svg.querySelector(s); };
    var shape = q('.hd-shape'), clip = q('.hd-clip'), hole = q('.hd-hole'), back = q('.hd-back');
    var BACK_IN = 6;              // how far the backing sits inside the pill's edge, so it never peeks out
    var HOLE_IN = 1;              // the ring's inside, filled a hair under the ring's inner edge
    var BACK_FINAL = capsulePath(MID, MID, R - RING + HOLE_IN) + capsulePath(XN + R, XF - R, R - BACK_IN);
    var proc = q('.hd-proc'), fina = q('.hd-final'), stage = q('.hd-stage');
    var kn = q('.hd-kn'), cn = q('.hd-cn'), hH = q('.hd-h');
    var blurL = svg.querySelector('#' + id('fl') + ' feGaussianBlur');
    var blurH = svg.querySelector('#' + id('fh') + ' feGaussianBlur');
    var ks = Array.prototype.slice.call(svg.querySelectorAll('.hd-k'));
    var cs = Array.prototype.slice.call(svg.querySelectorAll('.hd-c'));
    var T_X = T_DONE - 0.06;      // the animated shape cross-fades into your original vector over the last 60 ms
    var mode = '';                // 'proc' | 'mix' | 'final'
    var lim = { r: 1e9, l: 1e9, v: 1e9 };

    function render(t) {
      if (t >= T_DONE) {
        if (mode !== 'final') { proc.style.display = 'none'; proc.style.opacity = ''; fina.style.display = ''; mode = 'final'; back.setAttribute('d', BACK_FINAL); }
        stage.removeAttribute('transform');
        return { left: 0, right: W_FULL };
      }
      if (t >= T_X) {
        if (mode !== 'mix') { proc.style.display = ''; fina.style.display = ''; mode = 'mix'; }
        proc.style.opacity = f2(1 - sm((t - T_X) / (T_DONE - T_X)));
      } else if (mode !== 'proc') {
        proc.style.display = ''; proc.style.opacity = ''; fina.style.display = 'none'; mode = 'proc';
      }

      var p = params(t, lim);
      var dd = outline(p);
      shape.setAttribute('d', dd);
      clip.setAttribute('d', dd);
      hole.setAttribute('d', capsulePath(p.aL, p.aR, p.rA - RING));
      // the inside of the ring follows the circle as it squeezes and leans; the bar follows the pill
      back.setAttribute('d', capsulePath(p.aL, p.aR, p.rA - RING + HOLE_IN) + (p.hasB && p.rB > BACK_IN ? capsulePath(p.bL, p.bR, p.rB - BACK_IN) : ''));

      // lettering: each glyph keeps its size and moves with the pill as it spreads out
      for (var i = 0; i < LET.length; i++) {
        var tx = p.n + (LET[i].cx - XN) * p.lam - LET[i].cx;
        var tr = 'translate(' + f2(tx) + ' 0)';
        ks[i].setAttribute('transform', tr);
      }
      for (var j = 0; j < cs.length; j++) {
        var o = +cs[j].getAttribute('data-o');
        cs[j].setAttribute('transform', 'translate(' + f2(p.n + (LET[o].cx - XN) * p.lam - LET[o].cx) + ' 0)');
      }
      var a = f2(p.alpha);
      kn.setAttribute('opacity', a);
      cn.setAttribute('opacity', a);
      if (p.sigma > 0.04) {
        blurL.setAttribute('stdDeviation', f2(p.sigma));
        kn.setAttribute('filter', url('fl')); cn.setAttribute('filter', url('fl'));
      } else {
        kn.removeAttribute('filter'); cn.removeAttribute('filter');
      }

      // the H follows the circle
      var hx = p.aL - MID;
      hH.setAttribute('transform', 'translate(' + f2(hx) + ' 0)');
      hH.setAttribute('opacity', f2(p.hAlpha));
      if (p.hBlur > 0.04) { blurH.setAttribute('stdDeviation', f2(p.hBlur)); hH.setAttribute('filter', url('fh')); }
      else hH.removeAttribute('filter');

      var left = p.aL - p.rA, right = Math.max(p.aR + p.rA, p.hasB ? p.far : 0);
      return { left: left, right: right };
    }

    // room around the logo, in logo units: r = to the right, l = to the left, v = above and below
    function setLimits(o) {
      lim.r = Math.max(0, o.r); lim.l = Math.max(0, o.l); lim.v = Math.max(0, o.v);
    }

    return { render: render, setLimits: setLimits, T_DONE: T_DONE, stage: stage, W_FULL: W_FULL };
  }

  return { build: build, params: params, outline: outline, T_DONE: T_DONE, W_FULL: W_FULL };
})();
var HOFFMAN_DATA = {"letters":[{"cx":109.85,"cy":38.52,"d":"M118.0961,55.0819h-4.3086v-13.8975h-7.875v13.8975h-4.3086V21.9589h4.3086v13.2959h7.875v-13.2959h4.3086v33.123Z"},{"cx":130.671,"cy":38.52,"d":"M130.6479,55.5448c-6.1611,0-9.7754-7.2266-9.7754-17.0479s3.6143-17.001,9.7754-17.001,9.8213,7.1807,9.8213,17.001-3.6602,17.0479-9.8213,17.0479Z"},{"cx":150.495,"cy":38.52,"d":"M157.6987,27.8885h-10.0986v8.2461h8.1992v5.9297h-8.1992v13.0176h-4.3086V21.9589h14.4072v5.9297Z"},{"cx":166.851,"cy":38.52,"d":"M174.0541,27.8885h-10.0986v8.2461h8.1992v5.9297h-8.1992v13.0176h-4.3086V21.9589h14.4072v5.9297Z"},{"cx":186.078,"cy":38.52,"d":"M196.1538,55.0819h-4.0762v-22.5146h-.0928l-4.3086,22.5146h-3.1504l-4.3545-22.5146h-.0928v22.5146h-4.0762V21.9589h5.3271l4.7256,22.9316h.0459l4.7256-22.9316h5.3271v33.123Z"},{"cx":207.612,"cy":38.52,"d":"M212.6616,55.0819l-1.3896-7.3193h-7.3662l-1.4355,7.3193h-4.5869l7.5049-33.123h4.4014l7.5508,33.123h-4.6787Z"},{"cx":227.34,"cy":38.52,"d":"M235.6323,55.0819h-4.4473l-7.7832-21.8193h-.0459v21.8193h-4.3086V21.9589h4.4473l7.7822,21.8193h.0469v-21.8193h4.3086v33.123Z"},{"cx":254.39,"cy":38.52,"d":"M254.3432,55.0819h-8.5703V21.9589h8.3389c5.5586,0,8.8945,5.9297,8.8945,16.585s-3.1504,16.5381-8.6631,16.5381Z"},{"cx":273.357,"cy":38.52,"d":"M280.8159,55.0819h-14.917V21.9589h14.6855v5.9297h-10.377v7.1807h9.0332v5.9297h-9.0332v8.1533h10.6084v5.9297Z"},{"cx":290.43,"cy":38.52,"d":"M291.1254,55.5448c-5.1426,0-8.9414-4.3076-9.0342-11.6738h4.4014c.0459,3.8447,1.7607,5.8369,4.54,5.8369,2.3623,0,3.335-1.5752,3.335-3.6133,0-3.335-1.9912-4.0303-5.0488-5.4658-3.3359-1.6221-6.5322-3.6602-6.5322-9.6826,0-6.4854,3.1035-9.4502,7.4121-9.4502,4.5859,0,7.9678,3.8916,8.1533,10.4697h-4.3545c-.2314-2.9648-1.5293-4.6328-3.7988-4.6328-1.8535,0-3.0107,1.0195-3.0107,3.1035,0,2.7803,1.4824,3.5205,4.0303,4.7256,3.752,1.7598,7.5508,3.4277,7.5508,10.3301,0,5.9766-2.6865,10.0527-7.6436,10.0527Z"},{"cx":303.681,"cy":38.52,"d":"M305.8354,55.0819h-4.3086V21.9589h4.3086v33.123Z"},{"cx":317.971,"cy":38.52,"d":"M327.2592,55.0819h-3.0117l-.6016-4.3545h-.0469c-1.1113,2.9648-3.0107,4.8174-5.9756,4.8174-5.6514,0-8.9404-7.1797-8.9404-17.0479,0-9.8203,3.4277-17.001,9.4961-17.001,5.3281,0,8.2461,4.957,8.7559,11.1641h-4.4014c-.417-2.8252-1.6211-5.2344-4.4473-5.2344-3.6592,0-5.0488,5.0029-5.0488,11.0713,0,6.1152,1.2041,11.1182,5.1416,11.1182,2.6406,0,4.6328-2.7793,4.6787-6.6709h-4.54v-5.373h8.9414v17.5107Z"},{"cx":338.959,"cy":38.52,"d":"M347.2514,55.0819h-4.4473l-7.7832-21.8193h-.0459v21.8193h-4.3086V21.9589h4.4473l7.7822,21.8193h.0469v-21.8193h4.3086v33.123Z"},{"cx":353.03,"cy":28.375,"d":"M356.4116,25.5721h-2.1309v9.2188h-2.4551v-9.2188h-2.1777v-3.6133h6.7637v3.6133Z"},{"cx":362.109,"cy":28.375,"d":"M366.7885,34.7909h-2.2705v-8.3379h-.0459l-1.5293,8.3379h-1.7139l-1.4824-8.3379h-.0459v8.3379h-2.2705v-12.832h3.1973l1.4355,7.8291h.0469l1.4824-7.8291h3.1963v12.832Z"}],"counters":[{"owner":5,"d":"M207.5659,28.537L204.9252,42.203L210.2065,42.203L207.6118,28.537L207.5659,28.537Z"},{"owner":7,"d":"M253.6948,27.8885h-3.6133v21.2637h3.6133c3.6592,0,4.9102-4.4473,4.9102-10.6084s-1.251-10.6553-4.9102-10.6553Z"},{"owner":1,"d":"M130.6479,27.4257c-4.0303,0-5.374,5.0957-5.374,11.0713,0,6.0225,1.3438,11.1182,5.374,11.1182s5.4199-5.0957,5.4199-11.1182c0-5.9756-1.3896-11.0713-5.4199-11.0713Z"}],"markH":"M43.4538,34.2547L33.5786,34.2547L33.5786,21.9589L26.2697,21.9589L26.2697,55.0819L33.5786,55.0819L33.5786,42.1845L43.4538,42.1845L43.4538,55.0819L50.7626,55.0819L50.7626,21.9589L43.4538,21.9589L43.4538,34.2547Z","final":["M43.4538,34.2547L33.5786,34.2547L33.5786,21.9589L26.2697,21.9589L26.2697,55.0819L33.5786,55.0819L33.5786,42.1845L43.4538,42.1845L43.4538,55.0819L50.7626,55.0819L50.7626,21.9589L43.4538,21.9589L43.4538,34.2547Z","M253.6948,27.8885h-3.6133v21.2637h3.6133c3.6592,0,4.9102-4.4473,4.9102-10.6084s-1.251-10.6553-4.9102-10.6553Z","M207.5659,28.537L204.9252,42.203L210.2065,42.203L207.6118,28.537L207.5659,28.537Z","M130.6479,27.4257c-4.0303,0-5.374,5.0957-5.374,11.0713,0,6.0225,1.3438,11.1182,5.374,11.1182s5.4199-5.0957,5.4199-11.1182c0-5.9756-1.3896-11.0713-5.4199-11.0713Z","M348.1386,0H108.7487c-12.27,0-23.21,5.77-30.26,14.7301-2.6899,3.4199-6.96,3.5099-9.6401.0898C61.3388,5.2201,49.3786-.74,36.0986.08,16.9987,1.25,1.4487,16.64.0986,35.7301c-1.5898,22.5,16.26,41.3099,38.4202,41.3099,12.26,0,23.2-5.77,30.26-14.7301,2.74-3.48,6.97-3.48,9.71,0,7.0601,8.9601,18,14.7301,30.26,14.7301h240.1199c21.54,0,39.02-17.78,38.5-39.4501-.49-21.03-18.1899-37.59-39.23-37.59ZM38.5187,70.24c-17.49,0-31.72-14.23-31.72-31.72S21.0288,6.8,38.5187,6.8s31.71,14.23,31.71,31.72-14.22,31.72-31.71,31.72ZM118.0961,55.0819h-4.3086v-13.8975h-7.875v13.8975h-4.3086V21.9589h4.3086v13.2959h7.875v-13.2959h4.3086v33.123ZM130.6479,55.5448c-6.1611,0-9.7754-7.2266-9.7754-17.0479s3.6143-17.001,9.7754-17.001,9.8213,7.1807,9.8213,17.001-3.6602,17.0479-9.8213,17.0479ZM157.6987,27.8885h-10.0986v8.2461h8.1992v5.9297h-8.1992v13.0176h-4.3086V21.9589h14.4072v5.9297ZM174.0541,27.8885h-10.0986v8.2461h8.1992v5.9297h-8.1992v13.0176h-4.3086V21.9589h14.4072v5.9297ZM196.1538,55.0819h-4.0762v-22.5146h-.0928l-4.3086,22.5146h-3.1504l-4.3545-22.5146h-.0928v22.5146h-4.0762V21.9589h5.3271l4.7256,22.9316h.0459l4.7256-22.9316h5.3271v33.123ZM212.6616,55.0819l-1.3896-7.3193h-7.3662l-1.4355,7.3193h-4.5869l7.5049-33.123h4.4014l7.5508,33.123h-4.6787ZM235.6323,55.0819h-4.4473l-7.7832-21.8193h-.0459v21.8193h-4.3086V21.9589h4.4473l7.7822,21.8193h.0469v-21.8193h4.3086v33.123ZM254.3432,55.0819h-8.5703V21.9589h8.3389c5.5586,0,8.8945,5.9297,8.8945,16.585s-3.1504,16.5381-8.6631,16.5381ZM280.8159,55.0819h-14.917V21.9589h14.6855v5.9297h-10.377v7.1807h9.0332v5.9297h-9.0332v8.1533h10.6084v5.9297ZM291.1254,55.5448c-5.1426,0-8.9414-4.3076-9.0342-11.6738h4.4014c.0459,3.8447,1.7607,5.8369,4.54,5.8369,2.3623,0,3.335-1.5752,3.335-3.6133,0-3.335-1.9912-4.0303-5.0488-5.4658-3.3359-1.6221-6.5322-3.6602-6.5322-9.6826,0-6.4854,3.1035-9.4502,7.4121-9.4502,4.5859,0,7.9678,3.8916,8.1533,10.4697h-4.3545c-.2314-2.9648-1.5293-4.6328-3.7988-4.6328-1.8535,0-3.0107,1.0195-3.0107,3.1035,0,2.7803,1.4824,3.5205,4.0303,4.7256,3.752,1.7598,7.5508,3.4277,7.5508,10.3301,0,5.9766-2.6865,10.0527-7.6436,10.0527ZM305.8354,55.0819h-4.3086V21.9589h4.3086v33.123ZM327.2592,55.0819h-3.0117l-.6016-4.3545h-.0469c-1.1113,2.9648-3.0107,4.8174-5.9756,4.8174-5.6514,0-8.9404-7.1797-8.9404-17.0479,0-9.8203,3.4277-17.001,9.4961-17.001,5.3281,0,8.2461,4.957,8.7559,11.1641h-4.4014c-.417-2.8252-1.6211-5.2344-4.4473-5.2344-3.6592,0-5.0488,5.0029-5.0488,11.0713,0,6.1152,1.2041,11.1182,5.1416,11.1182,2.6406,0,4.6328-2.7793,4.6787-6.6709h-4.54v-5.373h8.9414v17.5107ZM347.2514,55.0819h-4.4473l-7.7832-21.8193h-.0459v21.8193h-4.3086V21.9589h4.4473l7.7822,21.8193h.0469v-21.8193h4.3086v33.123ZM356.4116,25.5721h-2.1309v9.2188h-2.4551v-9.2188h-2.1777v-3.6133h6.7637v3.6133ZM366.7885,34.7909h-2.2705v-8.3379h-.0459l-1.5293,8.3379h-1.7139l-1.4824-8.3379h-.0459v8.3379h-2.2705v-12.832h3.1973l1.4355,7.8291h.0469l1.4824-7.8291h3.1963v12.832Z"]};
/* <hoffman-logo> custom element.
   Usage:  <hoffman-logo><img src="assets/logo.svg" alt="Hoffman Design"></hoffman-logo>
   The <img> is the no-JavaScript fallback and the accessible name. */
(function () {
  'use strict';
  if (!window.customElements || customElements.get('hoffman-logo')) return;

  var W = HoffmanLogo.W_FULL, H = 77.04, T_DONE = HoffmanLogo.T_DONE, OUT_SPEED = 2.2, seq = 0;

  var CSS =
    ':host{display:inline-block;position:relative;vertical-align:middle;line-height:0;color:inherit;' +
    'height:var(--hoffman-logo-height,44px);width:calc(var(--hoffman-logo-height,44px)*' + (W / H).toFixed(5) + ')}' +
    ':host([reserve="mark"]){width:var(--hoffman-logo-height,44px)}' +
    ':host([hidden]){display:none}' +
    'svg{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none;color:var(--hoffman-logo-color,currentColor)}' +
    ':host([reserve="mark"]) svg{width:calc(var(--hoffman-logo-height,44px)*' + (W / H).toFixed(5) + ')}' +
    '.hd-hit{pointer-events:all;cursor:inherit}' +   // follow the page: hidden where the purple cursor is used, a hand pointer elsewhere
    '.hd-back{transition:opacity .3s ease,fill .4s ease}' +
    '::slotted(*){display:none}';

  function HoffmanLogoEl() { return Reflect.construct(HTMLElement, [], HoffmanLogoEl); }
  HoffmanLogoEl.prototype = Object.create(HTMLElement.prototype);
  HoffmanLogoEl.prototype.constructor = HoffmanLogoEl;
  Object.setPrototypeOf(HoffmanLogoEl, HTMLElement);

  HoffmanLogoEl.prototype.connectedCallback = function () {
    if (this._hd) return;
    var host = this, id = 'e' + (++seq);
    var align = host.getAttribute('align') || 'left';
    var rest = host.getAttribute('rest') || 'mark';
    var img = host.querySelector('img');
    if (!host.hasAttribute('role')) host.setAttribute('role', 'img');
    if (!host.hasAttribute('aria-label')) host.setAttribute('aria-label', (img && img.alt) || 'Hoffman Design');

    var root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<style>' + CSS + '</style><slot></slot>' +
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="' +
      (align === 'center' ? 'xMidYMid meet' : 'xMinYMid meet') + '" aria-hidden="true" focusable="false"></svg>';
    var svg = root.querySelector('svg');
    var logo = HoffmanLogo.build(svg, HOFFMAN_DATA, id);
    logo.stage.insertAdjacentHTML('beforeend', '<rect class="hd-hit" x="0" y="0" width="77.04" height="77.04" fill="transparent"/>');
    var hit = logo.stage.lastElementChild;

    // "solid": fill the knocked-out lettering with a colour. A plain shape behind the pill (drawn by
    // the animation itself) shows through the letters. No SVG filter, so no flashing boxes while it animates.
    host.setSolid = function (on, color) {
      var back = svg.querySelector('.hd-back');
      back.style.opacity = on ? 1 : 0; if (color) back.style.fill = color;
    };
    var st = { t: 0, target: 0, raf: 0, last: 0 };

    // The stretch overshoots the logo's box a little. If a parent clips overflow, shrink the stretch to the room there is.
    function measure() {
      var rect = host.getBoundingClientRect();
      var s = rect.height / H;
      if (!(s > 0)) return;
      var lw = W * s, L = rect.left + (align === 'center' ? (rect.width - lw) / 2 : 0), Rr = L + lw;
      var T = rect.top, B = rect.bottom;
      var room = { r: 1e9, l: 1e9, v: 1e9 };
      for (var el = host.parentElement; el && el !== document.documentElement; el = el.parentElement) {
        var cs = getComputedStyle(el);
        var cx = /hidden|clip|scroll|auto/.test(cs.overflowX), cy = /hidden|clip|scroll|auto/.test(cs.overflowY);
        if (!cx && !cy) continue;
        var r = el.getBoundingClientRect();
        var left = r.left + el.clientLeft, right = left + el.clientWidth;
        var top = r.top + el.clientTop, bottom = top + el.clientHeight;
        if (cx) { room.r = Math.min(room.r, right - Rr); room.l = Math.min(room.l, L - left); }
        if (cy) { room.v = Math.min(room.v, T - top, bottom - B); }
      }
      logo.setLimits({ r: room.r / s, l: room.l / s, v: room.v / s });
    }

    function draw() {
      var b = logo.render(st.t);
      if (align === 'center') {
        var w = b.right - b.left;
        logo.stage.setAttribute('transform', 'translate(' + (((W - w) / 2) - b.left).toFixed(2) + ' 0)');
      }
      var wide = rest === 'full' || st.t > 0.001;
      hit.setAttribute('width', wide ? String(W + 40) : '77.04');
    }
    function tick(ts) {
      var dt = Math.min(0.05, (ts - st.last) / 1000); st.last = ts;
      var dir = st.target > st.t ? 1 : -1;
      st.t += dir * (dir > 0 ? 1 : OUT_SPEED) * dt;
      if ((dir > 0 && st.t >= st.target) || (dir < 0 && st.t <= st.target)) st.t = st.target;
      draw();
      st.raf = st.t !== st.target ? requestAnimationFrame(tick) : 0;
    }
    function go(target) {
      st.target = target;
      if (!st.raf && st.t !== target) { st.last = performance.now(); st.raf = requestAnimationFrame(tick); }
    }
    function open() { measure(); if (rest === 'full' && st.t >= T_DONE) { st.t = 0; draw(); } go(T_DONE); }
    // the page can pin the logo open with the `open` attribute (the header does this at the top of the page)
    function close() { if (rest !== 'full' && !host.hasAttribute('open')) go(0); }

    host._hd = { st: st, draw: draw, measure: measure, logo: logo };
    // lets other code (for example a screenshot or a video renderer) set an exact moment
    host.seek = function (t) { measure(); st.t = st.target = t; draw(); };
    host.play = function () { open(); };
    host.expand = function () { open(); };
    host.collapse = function () { if (rest !== 'full') go(0); };

    var mq = function (q) { return window.matchMedia && window.matchMedia(q).matches; };
    st.t = st.target = rest === 'full' ? T_DONE : 0;
    measure(); draw();
    if (window.ResizeObserver) new ResizeObserver(function () { measure(); }).observe(host);
    window.addEventListener('resize', measure);

    if (mq('(prefers-reduced-motion: reduce)')) { st.t = st.target = T_DONE; draw(); hit.style.display = 'none'; return; }
    if (mq('(hover: none)')) { if (rest !== 'full') setTimeout(function () { open(); }, 600); return; }
    hit.addEventListener('mouseenter', open);
    hit.addEventListener('mouseleave', close);
    // keyboard: when the logo sits inside a link or button, focusing it opens the logo
    var a = host.closest('a,button');
    if (a) { a.addEventListener('focusin', open); a.addEventListener('focusout', close); }
  };

  customElements.define('hoffman-logo', HoffmanLogoEl);
})();
