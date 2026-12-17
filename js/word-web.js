/* Word web: the steps of a project as pill labels on gooey strands, drifting through random abstract shapes (homepage, under the hero) */
(function () {
  // the steps of a project, in chain order: each word is joined to the next by a strand
  const WORDS = ['LISTEN', 'EXPLORE', 'CONCEPT', 'FEEDBACK', 'REFINE', 'FINALISE', 'LAUNCH'];

  const NS = 'http://www.w3.org/2000/svg';
  const stage = document.getElementById('word-web');
  if (!stage) return;
  const home = document.getElementById('home'), sub = document.querySelector('.hero-sub'), workBtn = document.querySelector('#work .sh');
  // fit the web into the gap between the hero text and the Work button
  function place() {
    if (!home || !sub || !workBtn) return;
    const h0 = home.getBoundingClientRect().top, gap = innerWidth < 700 ? 14 : 24;
    const top = sub.getBoundingClientRect().bottom - h0 + gap, bottom = workBtn.getBoundingClientRect().top - h0 - gap;
    stage.style.top = Math.round(top) + 'px'; stage.style.height = Math.max(120, Math.round(bottom - top)) + 'px';
    boxVersion++; obDirty = true;
  }
  const goo = stage.querySelector('.ww-web'), labels = stage.querySelector('.ww-labels'), blur = stage.querySelector('.ww-blur');

  // one strand between each pair of neighbouring words, drawn under the pills
  const lines = WORDS.slice(1).map(() => {
    const l = document.createElementNS(NS, 'path');   // a filled shape, so its thickness can change along its length
    l.setAttribute('stroke', 'none');
    goo.appendChild(l); return l;
  });
  const nodes = WORDS.map(w => {
    const r = document.createElementNS(NS, 'rect'); goo.appendChild(r);
    const t = document.createElementNS(NS, 'text'); t.setAttribute('class', 'ww-label'); t.textContent = w; labels.appendChild(t);
    return { rect: r, text: t, w: 0, h: 0, x: 0, y: 0 };
  });

  let W = 0, H = 0, boxVersion = 0, font = '', spacing = '0px';
  const gooFilter = stage.querySelector('#ww-goo');
  function size() {
    W = stage.clientWidth; H = stage.clientHeight;
    nodes.forEach(n => {
      const b = n.text.getBBox();
      const small = W < 500;                     // phones: slimmer pills so the short band doesn't crowd
      n.h = Math.round(b.height + (small ? 9 : 14)); n.w = Math.round(b.width + (small ? 15 : 22));
      n.rect.setAttribute('width', n.w); n.rect.setAttribute('height', n.h);
      n.rect.setAttribute('rx', n.h / 2); n.rect.setAttribute('stroke', 'none');
    });
    // The goo scales with the pills, so the curves where strands meet pills look the same at every size
    // (tuned on phones, where the blur is about 11% of the pill height).
    // Strands come out at the reference's weight, about 13% of the pill height (measured, 17 Dec);
    // laptops a smidge heavier, as Andy asked.
    const sd = nodes[0].h * .109;
    blur.setAttribute('stdDeviation', sd.toFixed(2));
    sw = nodes[0].h * (W < 500 ? .134 : .14);
    // the goo filter only works on the stage plus enough margin for the blur, not a percentage of whatever
    // shape the web makes, so its cost stays small and fixed
    const pad = Math.ceil(sd * 3 + nodes[0].h);
    gooFilter.setAttribute('x', -pad); gooFilter.setAttribute('y', -pad); gooFilter.setAttribute('width', W + pad * 2); gooFilter.setAttribute('height', H + pad * 2);
    // the font for the glass copy, read once here rather than on every draw
    const st = getComputedStyle(nodes[0].text);
    font = '500 ' + st.fontSize + " 'Hoffman Sans Squeezed', sans-serif"; spacing = st.letterSpacing;
    boxVersion++; obDirty = true;
  }

  // Motion, like the reference: never stops. Every word glides along a smooth curve through a
  // string of random shapes (a Catmull-Rom spline), so it is always on its way to the next shape
  // and arrives without braking. SEG is how long each shape-to-shape glide takes.
  const SEG = 1100;   // ms
  let t0 = 0, queue = [];   // queue: four shapes in a row; the words travel between the 2nd and 3rd
  const spline = (a, b, c, d, t) => {
    const t2 = t * t, t3 = t2 * t;
    return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
  };

  // a new abstract shape, grown like the reference: start somewhere, then each next word either
  // stacks right next to the last one (forming a clump) or shoots off on a long strand.
  // Shapes where pills overlap, or strands cross more than twice, are thrown away and re-rolled.
  function cross(a, b, c, d) {
    const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
  }
  // the scroll prompt (bottom centre of the screen until the first scroll) is kept clear of pills and strands
  const prompt = document.getElementById('scroll-prompt');
  // measured only when the page scrolls or resizes, not every frame (the prompt is pinned to the screen)
  let obCache = null, obDirty = true;
  addEventListener('scroll', () => { obDirty = true; }, { passive: true });
  addEventListener('resize', () => { obDirty = true; });
  function obstacle() {
    if (!obDirty) return obCache;
    obDirty = false; obCache = measureObstacle(); return obCache;
  }
  function measureObstacle() {
    if (!prompt || prompt.classList.contains('is-gone')) return null;
    const p = prompt.getBoundingClientRect(), s = stage.getBoundingClientRect();
    if (!p.width) return null;
    const m = 14;
    return { l: p.left - s.left - m, t: p.top - s.top - m, r: p.right - s.left + m, b: p.bottom - s.top + m };
  }
  const hitsBox = (o, x, y, hw, hh) => o && x + hw > o.l && x - hw < o.r && y + hh > o.t && y - hh < o.b;
  const segHits = (o, a, b) => { if (!o) return false; for (let k = 0; k <= 16; k++) { const t = k / 16, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; if (x > o.l && x < o.r && y > o.t && y < o.b) return true; } return false; };
  function randomPose() {
    const ob = obstacle();
    const half = Math.max(...nodes.map(n => n.w)) / 2 + 4;
    const my = 6, h = H - 2 * my, w = Math.min(W - 2 * half, h * (W < 700 ? 2.4 : 4)), x0 = (W - w) / 2, sx = w / h * .8;   // a wide, short area (laptops: wider again on Andy's ask, measured; phones unchanged)
    const inside = p => p[0] >= x0 && p[0] <= x0 + w && p[1] >= my && p[1] <= my + h;
    const apart = (p, i, q, j) => Math.abs(p[0] - q[0]) > (nodes[i].w + nodes[j].w) / 2 + 3 || Math.abs(p[1] - q[1]) > (nodes[i].h + nodes[j].h) / 2 + 3;
    for (let tries = 0; tries < 400; tries++) {
      const pts = [[x0 + Math.random() * w, my + Math.random() * h]];
      let ok = true, run = 0;   // run: how many pills in a row have stacked
      for (let i = 1; i < nodes.length && ok; i++) {
        const prev = pts[i - 1];
        let p = null;
        for (let k = 0; k < 30 && !p; k++) {
          let q;
          if (run < 2 && Math.random() < .28) {      // stack: straight above or below, nudged sideways (never more than 3 in a clump)
            const dy = (nodes[i].h + nodes[i - 1].h) / 2 + 4;
            q = [prev[0] + (Math.random() - .5) * nodes[i - 1].w * .8, prev[1] + (Math.random() < .5 ? -dy : dy)];
          } else {                                   // a long strand
            const ang = Math.random() * Math.PI * 2, len = h * (.35 + Math.random() * .6);
            q = [prev[0] + Math.cos(ang) * len * sx, prev[1] + Math.sin(ang) * len];
          }
          if (inside(q) && pts.every((r, j) => apart(q, i, r, j)) && !hitsBox(ob, q[0], q[1], nodes[i].w / 2, nodes[i].h / 2) && !segHits(ob, prev, q)) p = q;
        }
        if (p) { run = Math.abs(p[1] - prev[1]) < (nodes[i].h + nodes[i - 1].h) / 2 + 6 ? run + 1 : 0; pts.push(p); } else ok = false;
      }
      if (!ok) continue;
      let crossings = 0;
      for (let i = 0; i < pts.length - 1; i++) for (let j = i + 2; j < pts.length - 1; j++) if (cross(pts[i], pts[i + 1], pts[j], pts[j + 1])) crossings++;
      // the shape must fill most of the stage, not huddle in a corner
      const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
      const spread = (Math.max(...xs) - Math.min(...xs)) / w > .55 && (Math.max(...ys) - Math.min(...ys)) / h > .7;
      if (crossings <= 2 && spread) return pts;
    }
    return nodes.map(n => [n.x, n.y]);
  }
  // the next shape: of a few random candidates, the one the words can reach with the least travel,
  // so they drift into it rather than criss-crossing the stage (fewer words sliding over each other)
  function nextPose(from) {
    let best = null, bestD = Infinity;
    for (let i = 0; i < 6; i++) {
      const c = randomPose(), d = c.reduce((s, q, k) => s + Math.hypot(q[0] - from[k][0], q[1] - from[k][1]), 0);
      if (d < bestD) { best = c; bestD = d; }
    }
    return best;
  }
  // start a fresh string of shapes from wherever the words are now
  function reseed(now) {
    const here = nodes.map(n => [n.x, n.y]);
    const p1 = nextPose(here);
    queue = [here, here, p1, nextPose(p1)];
    t0 = now;
  }

  // pills that drift into each other are nudged apart (just touching, so the goo still joins them)
  // so one word never covers another
  let ob0 = null;
  function separate() {
    for (let pass = 0; pass < 4; pass++) {
      const ob = pass === 0 ? obstacle() : ob0;
      ob0 = ob;
      if (ob) nodes.forEach(n => {           // push any pill drifting over the scroll prompt back out of its way
        if (!hitsBox(ob, n.x, n.y, n.w / 2, n.h / 2)) return;
        const dl = n.x + n.w / 2 - ob.l, dr = ob.r - (n.x - n.w / 2), du = n.y + n.h / 2 - ob.t, dd = ob.b - (n.y - n.h / 2);
        const m = Math.min(dl, dr, du, dd);
        if (m === dl) n.x -= dl; else if (m === dr) n.x += dr; else if (m === du) n.y -= du; else n.y += dd;
      });
      for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        const ox = (a.w + b.w) / 2 + 1 - Math.abs(a.x - b.x), oy = (a.h + b.h) / 2 + 1 - Math.abs(a.y - b.y);
        if (ox <= 0 || oy <= 0) continue;
        if (ox < oy) { const d = (a.x < b.x ? -1 : 1) * ox / 2; a.x += d; b.x -= d; }
        else { const d = (a.y < b.y ? -1 : 1) * oy / 2; a.y += d; b.y -= d; }
      }
    }
  }
  // strands keep one weight (sw) along their length and swell very slightly where they meet a pill
  let sw = 3;
  const SAMPLES = 14;
  function strand(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    const left = [], right = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const t = i / SAMPLES, ends = Math.pow(1 - Math.sin(Math.PI * t), 3);  // 1 at the pills, 0 for most of the length
      const half = sw / 2 * (1 + ends * .3);   // the full original weight all the way along, swelling very slightly at each end
      const x = a.x + dx * t, y = a.y + dy * t;
      left.push((x + nx * half).toFixed(1) + ' ' + (y + ny * half).toFixed(1));
      right.push((x - nx * half).toFixed(1) + ' ' + (y - ny * half).toFixed(1));
    }
    return 'M' + left.join('L') + 'L' + right.reverse().join('L') + 'Z';
  }
  // the 3D glass shape above bends a copy of the web, so the hero script can ask for one (see hero-torus.js)
  let version = 0;
  window.hdWordWeb = {
    el: stage,
    get version() { return version; },          // goes up whenever the pills move
    get boxVersion() { return boxVersion; },    // goes up whenever the web's box moves or resizes
    // paint the web (no goo, which can't be seen through the glass anyway) into a 2D canvas at scale k
    draw(ctx, k, dark) {
      const ink = dark ? '#FFFFFF' : '#0A0A0A', paper = dark ? '#000000' : '#FFFFFF';
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = ink;
      lines.forEach(l => { const d = l.getAttribute('d'); if (d) ctx.fill(new Path2D(d)); });
      nodes.forEach(n => {
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(n.x - n.w / 2, n.y - n.h / 2, n.w, n.h, n.h / 2); else ctx.rect(n.x - n.w / 2, n.y - n.h / 2, n.w, n.h);
        ctx.fill();
      });
      ctx.font = font;
      if ('letterSpacing' in ctx) ctx.letterSpacing = spacing;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = paper;
      nodes.forEach(n => ctx.fillText(n.text.textContent, n.x, n.y + .5));
    }
  };
  function render() {
    version++;
    nodes.forEach(n => {
      n.rect.setAttribute('x', n.x - n.w / 2); n.rect.setAttribute('y', n.y - n.h / 2);
      n.text.setAttribute('x', n.x); n.text.setAttribute('y', n.y + .5);
    });
    lines.forEach((l, i) => {
      const a = nodes[i], b = nodes[i + 1];
      l.setAttribute('d', strand(a, b));
    });
  }

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let running = false, visible = false, rafId = 0, pausedAt = 0;
  function frame(now) {
    if (!running) return;
    while (now - t0 >= SEG) { queue.shift(); queue.push(nextPose(queue[2])); t0 += SEG; }
    const t = (now - t0) / SEG, [a, b, c, d] = queue;
    nodes.forEach((n, k) => {
      n.x = Math.min(W - n.w / 2, Math.max(n.w / 2, spline(a[k][0], b[k][0], c[k][0], d[k][0], t)));
      n.y = Math.min(H - n.h / 2, Math.max(n.h / 2, spline(a[k][1], b[k][1], c[k][1], d[k][1], t)));
    });
    separate();
    render();
    rafId = requestAnimationFrame(frame);
  }
  // only animate while the web is on screen and the tab is showing; resume exactly where it left off
  function play() {
    if (still || running || !visible || document.hidden) return;
    running = true;
    const now = performance.now();
    if (pausedAt) t0 += now - pausedAt;
    rafId = requestAnimationFrame(frame);
  }
  function pause() {
    if (!running) return;
    running = false; cancelAnimationFrame(rafId); pausedAt = performance.now();
  }

  function start() {
    size();
    randomPose().forEach((p, k) => { [nodes[k].x, nodes[k].y] = p; });
    render();
    if (!still) { reseed(performance.now()); pausedAt = 0; }
  }
  function refresh() {
    size();
    if (still) randomPose().forEach((p, k) => { [nodes[k].x, nodes[k].y] = p; });
    else reseed(performance.now());
    render();
  }
  let lastW = 0;
  const ro = new ResizeObserver(() => {
    const oldH = stage.clientHeight; place();
    if (stage.clientWidth !== lastW || stage.clientHeight !== oldH) { lastW = stage.clientWidth; refresh(); pausedAt = running ? 0 : performance.now(); }
  });
  const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; visible ? play() : pause(); });
  document.addEventListener('visibilitychange', () => { document.hidden ? pause() : play(); });
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { place(); start(); lastW = stage.clientWidth; ro.observe(document.querySelector('.hero') || stage); io.observe(stage); });
})();
