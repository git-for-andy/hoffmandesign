/* Tunnel fold slider: every portfolio picture as a square card riding a closed ellipse seen from inside.
   Cards come in beside the lens on the left, shrink into the distance, cross the middle small and flat,
   then grow and turn side-on as they come back towards the lens on the right and leave the stage.
   As a card leaves, the track ahead of it stretches: the picture smears into horizontal streaks, picks up a
   thin spectral fringe and bleeds a haze tinted with its own colour.
   Drag, a sideways wheel/trackpad swipe or the arrow keys add momentum: the cards fold about their leading
   edge like a door in the wind, and a critically damped spring lays them flat again as the track settles
   back to its cruise. The project of the picture in the middle is named underneath, with View project.
   Accessibility: a list of the pictures for screen readers, a live region when you move it, a play/pause
   button that appears on keyboard focus, reduced motion holds the track still, drawing pauses off screen
   and in hidden tabs, and a browser without WebGL sees a still picture instead of a hole.
   Needs js/vendor/three.min.js (r147). */
(function () {
  'use strict';
  var root = document.getElementById('tunnel');
  if (!root) return;

  /* ---------- settings (all in one place to tweak) */
  var CFG = {
    slots: 28,          // cards on the ellipse at once (the pictures cycle through them)
    a: 2.0,             // half-width of the ellipse
    b: 8,             // half-depth of the ellipse
    zc: -5.6,           // centre of the ellipse, in front of the lens (the near end is behind the lens)
    card: 1.08,         // card size
    fov: 58,            // camera lens
    edge: 32,           // gap between the pictures and the screen edge (px); the glow shows in it
    edgePhone: 16,
    nearGrow: 0.14,
    slotsPhone: 14,     // phones: half as many pictures in view, each one bigger
    round: 3,           // how square the oval is (2 = a plain ellipse)
    flatMid: 0.35,      // how far from the middle the cards stay facing the lens
    aPhone: 0.8,       // phones: walls closer, so the outer pictures stand about 50% taller
    cardPhone: 1.15,    // phones: bigger cards, smaller gaps
    hazeColour: '#2D4BFF', // the glow at the outer edges, the blue from the reference
    fovPhone: 20,      // camera lens on phones: zoomed right in, with a short stage, so the pictures read clearly
    cruise: 0.55,       // cards per second when left alone
    drag: 1,            // how far a drag moves the track
    wheelAxis: 'x',     // sideways wheel / trackpad only, so the page still scrolls normally
    fold: 0.95,         // (drives the swing below)
    foldMax: 1.42,      // how far the trailing cards fold while swiping (nearly edge-on, like the recording)
    skew: 0.42,         // how far the narrow middle slides while swiping
    exitStretch: 0.55,  // how much the track ahead stretches as a card leaves
    smear: 0.34,        // how long the streaks get
    fringe: 0.014,      // spectral fringe width
    haze: 0.8,          // haze strength
    spring: 3.2         // spring stiffness (higher settles quicker)
  };
  try { (new URLSearchParams(location.search).get('tn') || '').split(',').forEach(function (kv) { var q = kv.split(':'); if (q[0] in CFG) CFG[q[0]] = isNaN(+q[1]) ? q[1] : +q[1]; }); } catch (e) {}   // live tuning: ?tn=card:1,a:3
  var phone = window.innerWidth < 600;
  if (phone) { CFG.a = CFG.aPhone; CFG.card = CFG.cardPhone; CFG.slots = CFG.slotsPhone; }
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- pictures, in project order */
  var pics = [], projects = [];
  function thumb(src) { return src.replace(/(^|\/)assets\/(work|uploads)\//, function (m, a, b) { return a + 'assets/tunnel/' + (b === 'uploads' ? 'uploads/' : ''); }); }

  /* ---------- page parts: stage, accessible list, live region, play/pause, title */
  var stage = document.createElement('div'); stage.className = 'tn-stage';
  stage.tabIndex = 0;
  stage.setAttribute('role', 'region');
  stage.setAttribute('aria-roledescription', 'carousel');
  stage.setAttribute('aria-label', 'Portfolio pictures. Use the left and right arrow keys to move.');
  var list = document.createElement('ul'); list.className = 'tn-sr';
  var live = document.createElement('p'); live.className = 'tn-sr'; live.setAttribute('aria-live', 'polite');
  var playBtn = document.createElement('button'); playBtn.type = 'button'; playBtn.className = 'tn-play'; playBtn.textContent = 'Pause';
  root.append(stage, list, live, playBtn);
  var titleBox = document.getElementById('tunnel-title');

  /* ---------- the title under the middle card: the old name fades down, the next fades in moving down */
  var shownProject = -1;
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function setTitle(pi, announce) {
    if (pi === shownProject || !titleBox || !projects[pi]) return;
    shownProject = pi;
    var p = projects[pi];
    titleBox.querySelectorAll('.tt-item').forEach(function (old) {
      old.classList.add('is-out'); old.setAttribute('aria-hidden', 'true');
      old.querySelectorAll('a').forEach(function (a) { a.tabIndex = -1; });
      setTimeout(function () { old.remove(); }, 700);
    });
    var it = document.createElement('div'); it.className = 'tt-item is-in';
    it.innerHTML = '<span class="tt-num">' + String(pi + 1).padStart(2, '0') + '</span>' +
      '<a class="tt-name" href="/work/' + esc(p.slug) + '">' + esc(p.title) + '</a>' +
      '<a class="project-link" href="/work/' + esc(p.slug) + '">View project <span aria-hidden="true">&rarr;</span></a>';
    titleBox.appendChild(it);
    requestAnimationFrame(function () { requestAnimationFrame(function () { it.classList.remove('is-in'); }); });
    if (announce) live.textContent = p.title;
  }

  /* ---------- no WebGL: a still picture instead of a hole */
  function still() {
    root.classList.add('is-still');
    var img = document.createElement('img');
    img.className = 'tn-still'; img.alt = ''; img.decoding = 'async';
    img.src = pics.length ? pics[0].full : '';
    stage.appendChild(img);
    setTitle(0);
  }

  function webglOK() {
    try { var c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'))); }
    catch (e) { return false; }
  }

  /* ---------- shaders */
  var VERT = [
    'uniform float uStretch; uniform float uFold; uniform float uPivot; uniform float uGrow;',
    'varying vec2 vUv;',
    'void main(){',
    '  vUv = uv;',
    '  vec3 p = position;',                                   // unit square, -0.5..0.5
    '  p.xy *= uGrow;',                                       // the haze is a little bigger than its card
    '  p.x = (p.x + 0.5) * (1.0 + uStretch) - 0.5;',          // the track ahead stretches: the card reaches forward from its trailing edge
    '  float px = uPivot > 0.0 ? 0.5 + uStretch : -0.5;',     // the leading edge: front when moving forward, back when moving back
    '  float dx = p.x - px;',
    '  float c = cos(uFold), s = sin(uFold);',
    '  p = vec3(px + dx * c, p.y, p.z - dx * s);',            // fold about the leading edge, like a door
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
    '}'].join('\n');
  var clipU = { value: null };   // set once three.js is ready
  var FRAG_CARD = [
    'uniform sampler2D map; uniform float uSmear; uniform float uFringe; uniform float uLoaded; uniform vec3 uTint; uniform float uStretch; uniform vec2 uClip;',
    'varying vec2 vUv;',
    'void main(){',
    '  if (gl_FragCoord.x < uClip.x || gl_FragCoord.x > uClip.y) discard;',   // pictures stop a little in from the screen edge; their glow carries on past it
    '  vec2 uv = vUv;',
    '  vec3 col = vec3(0.0);',
    '  for (int i = 0; i < 14; i++) {',                       // smear: average along the track, so detail turns into horizontal streaks
    '    float t = float(i) / 13.0;',
    '    float x = clamp(uv.x - t * uSmear, 0.002, 0.998);',
    '    col.r += texture2D(map, vec2(clamp(x - uFringe, 0.002, 0.998), uv.y)).r;',
    '    col.g += texture2D(map, vec2(x, uv.y)).g;',
    '    col.b += texture2D(map, vec2(clamp(x + uFringe, 0.002, 0.998), uv.y)).b;',
    '  }',
    '  col /= 14.0;',
    '  col = mix(uTint, col, uLoaded);',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'].join('\n');
  var FRAG_HAZE = [
    'uniform vec3 uTint; uniform float uAlpha; uniform float uGrow;',
    'varying vec2 vUv;',
    'void main(){',
    '  vec2 d = abs(vUv - 0.5) * 2.0 * uGrow;',                // 0 at the middle, 1 at the card edge, uGrow at the haze edge
    '  vec2 q = max(d - 1.0, 0.0) / (uGrow - 1.0);',
    '  float f = 1.0 - smoothstep(0.0, 1.0, length(q));',
    '  gl_FragColor = vec4(uTint, f * f * uAlpha);',
    '}'].join('\n');

  /* ---------- the slider */
  function build() {
    if (!window.THREE || !webglOK() || !pics.length) { still(); return; }
    var T = window.THREE;
    clipU.value = new T.Vector2(0, 1e5);
    var renderer;
    try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); }
    catch (e) { still(); return; }
    renderer.setClearColor(0x000000, 0);
    stage.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('aria-hidden', 'true');

    var scene = new T.Scene();
    var camera = new T.PerspectiveCamera(CFG.fov, 1, 0.05, 60);
    var geo = new T.PlaneGeometry(1, 1, 24, 1);
    var loader = {};            // picture index → { tex, tint, ready }
    var blank = new T.DataTexture(new Uint8Array([224, 222, 230, 255]), 1, 1); blank.needsUpdate = true;

    function getTex(i) {
      if (loader[i]) return loader[i];
      var rec = loader[i] = { tex: blank, tint: new T.Color(0xe0dee6), ready: false };
      var img = new Image(); img.decoding = 'async';
      var tried = false;
      img.onload = function () {
        var cv = document.createElement('canvas'); cv.width = cv.height = 512;
        var g = cv.getContext('2d');
        var s = Math.min(img.naturalWidth, img.naturalHeight);
        g.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 512, 512);
        var px = document.createElement('canvas'); px.width = px.height = 1;
        var pg = px.getContext('2d'); pg.drawImage(cv, 0, 0, 1, 1);
        var d = pg.getImageData(0, 0, 1, 1).data;
        rec.tint.setRGB(d[0] / 255, d[1] / 255, d[2] / 255);
        var tex = new T.CanvasTexture(cv);
        tex.minFilter = T.LinearMipmapLinearFilter; tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        rec.tex = tex; rec.ready = true;
      };
      img.onerror = function () { if (!tried) { tried = true; img.src = pics[i].full; } };   // no small copy yet: use the full picture
      img.src = pics[i].thumb;
      return rec;
    }

    var cards = [];
    for (var k = 0; k < CFG.slots; k++) {
      var cu = { uClip: clipU, map: { value: blank }, uSmear: { value: 0 }, uFringe: { value: 0 }, uLoaded: { value: 0 }, uTint: { value: new T.Color() },
        uStretch: { value: 0 }, uFold: { value: 0 }, uPivot: { value: 1 }, uGrow: { value: 1 } };
      var hu = { uTint: cu.uTint, uAlpha: { value: 0 }, uStretch: cu.uStretch, uFold: cu.uFold, uPivot: cu.uPivot, uGrow: { value: 1.55 } };
      var card = new T.Mesh(geo, new T.ShaderMaterial({ uniforms: cu, vertexShader: VERT, fragmentShader: FRAG_CARD, side: T.DoubleSide }));
      var haze = new T.Mesh(geo, new T.ShaderMaterial({ uniforms: hu, vertexShader: VERT, fragmentShader: FRAG_HAZE, transparent: true, depthWrite: false, side: T.DoubleSide }));
      haze.renderOrder = 1;
      haze.position.z = -0.002;
      var grp = new T.Group(); grp.add(haze); grp.add(card);
      grp.scale.setScalar(CFG.card);
      scene.add(grp);
      cards.push({ grp: grp, card: card, cu: cu, hu: hu, pic: -1 });
    }

    /* ---------- motion: cruise + momentum, with a critically damped spring back to cruise */
    var P = 0;                 // track position, in cards
    var boost = 0, boostV = 0; // extra speed from drag / wheel / keys
    var fold = 0, foldV = 0;   // the fold follows the momentum through its own spring
    var playing = !reduce;
    var dragging = false, lastX = 0, lastT = 0, dragVel = 0, downX = 0, moved = 0;

    function size() {
      var w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      var pr = renderer.getPixelRatio(), gut = w < 600 ? CFG.edgePhone : CFG.edge;
      clipU.value.set(gut * pr, (w - gut) * pr);
      camera.aspect = w / h;
      // phones: a tighter lens, zoomed in so the pictures read clearly (the near cards run off the sides)
      camera.fov = w < 600 ? CFG.fovPhone : CFG.fov;
      camera.updateProjectionMatrix();
    }
    var ro = new ResizeObserver(size); ro.observe(stage);

    // equal spacing along the ellipse (not equal angles), so far cards keep their gaps like the near ones
    var arcT = null;
    // the track: a rounded rectangle-ish oval (a superellipse), so the far end is a flat wall facing the lens,
    // like the recording, instead of a tight hairpin that splays the middle cards apart
    function pos(th, out) {
      var e = 2 / CFG.round, sn = Math.sin(th), cs = Math.cos(th);
      out[0] = CFG.a * (sn < 0 ? -1 : 1) * Math.pow(Math.abs(sn), e);
      out[1] = CFG.zc - CFG.b * (cs < 0 ? -1 : 1) * Math.pow(Math.abs(cs), e);
      return out;
    }
    function buildArc() {
      var n = 1440, acc = [0], q = [0, 0], px = 0, pz = CFG.zc - CFG.b, L = 0;
      for (var i = 1; i <= n; i++) { pos(Math.PI * i / n, q); L += Math.hypot(q[0] - px, q[1] - pz); acc.push(L); px = q[0]; pz = q[1]; }
      arcT = { acc: acc, L: L, n: n };
    }
    function thetaAt(f) {                       // f 0..1 from the far middle to the lens, returns the angle
      var t = f * arcT.L, acc = arcT.acc, lo = 0, hi = arcT.n;
      while (hi - lo > 1) { var m = (lo + hi) >> 1; if (acc[m] < t) lo = m; else hi = m; }
      var g = (t - acc[lo]) / Math.max(1e-6, acc[hi] - acc[lo]);
      return Math.PI * (lo + g) / arcT.n;
    }
    buildArc();
    var P0 = [0, 0], P1 = [0, 0];
    function place() {
      var N = CFG.slots, fl = Math.floor(P), frac = P - fl;
      var centreDist = 9, centrePic = 0;
      var foldSign = fold >= 0 ? 1 : -1;
      // swiping (like Andy's recording): the narrow middle slides across, and the cards on the side they're
      // coming from spread apart and fold edge-on like doors; the spring brings it all back
      var swing = Math.max(-1, Math.min(1, fold / CFG.fold));   // -1..1, follows the drag and springs back
      var sk = -CFG.skew * swing;
      for (var k = 0; k < N; k++) {
        var c = cards[k];
        var s = (k + frac) / N;                 // 0 = beside the lens on the left, 0.5 = far middle, 1 = beside the lens on the right
        var u0 = 2 * s - 1;
        var u = u0 - sk * (1 - u0 * u0);       // spreads one side, squeezes the other, keeps both ends in place
        var au = Math.abs(u);
        var w = au;                             // even gaps all the way round, like the recording
        var th = (u < 0 ? -1 : 1) * thetaAt(w);
        pos(th, P0); pos(th + 0.002, P1);
        var tx = P1[0] - P0[0], tz = P1[1] - P0[1];                          // along the track
        c.grp.position.set(P0[0], 0, P0[1]);
        c.grp.scale.setScalar(CFG.card * (1 + CFG.nearGrow * au * au));   // near cards a touch bigger, so the gaps stay small close to the lens
        var turn = Math.min(1, au / CFG.flatMid); turn = turn * turn * (3 - 2 * turn);   // the middle cards face the lens, then turn side-on toward the edges
        c.grp.rotation.y = Math.atan2(-tz, tx) * turn;
        // which picture this card carries
        var pic = ((fl - k + Math.floor(N / 2)) % pics.length + pics.length) % pics.length;   // as the track steps, each card takes the picture of the card it replaces
        if (pic !== c.pic) { c.pic = pic; c.rec = getTex(pic); c.cu.uLoaded.value = c.rec.ready ? 1 : 0; if (c.rec.ready) { c.cu.map.value = c.rec.tex; c.cu.uTint.value.copy(c.rec.tint); } }
        if (c.rec.ready && c.cu.map.value !== c.rec.tex) { c.cu.map.value = c.rec.tex; c.cu.uTint.value.copy(c.rec.tint); }
        c.cu.uLoaded.value = Math.min(1, c.cu.uLoaded.value + (c.rec.ready ? 0.08 : 0));
        if (!c.rec.ready) c.cu.uTint.value.copy(c.rec.tint);
        // leaving: stretch, streaks, fringe and haze grow as the card nears the lens (more when moving fast)
        var e = Math.pow(Math.max(0, (au - 0.66) / 0.34), 2);   // only the last stretch before the lens
        var speed = 1 + Math.min(2.5, Math.abs(boost) * 0.25);
        c.cu.uStretch.value = CFG.exitStretch * e * 1.6 * speed;
        c.cu.uSmear.value = CFG.smear * e * speed;
        c.cu.uFringe.value = CFG.fringe * e * speed;
        var edge = Math.min(1, Math.max(0, (au - (phone ? 0.62 : 0.55)) / 0.3));   // a soft glow, in each picture's own colour, on the outermost cards only
        c.hu.uAlpha.value = CFG.haze * Math.min(1, edge * edge + e * 1.4) * speed * 0.6;
        // fold about the leading edge (the edge in the direction of travel)
        var trail = Math.max(0, (sk < 0 ? -u0 : u0)) * Math.abs(swing);          // 0 on the leading side, up to 1 at the trailing edge
        c.cu.uFold.value = foldSign * CFG.foldMax * Math.pow(Math.min(1, trail * 1.6), 0.8);
        c.cu.uPivot.value = foldSign;
        if (Math.abs(u) < centreDist) { centreDist = Math.abs(u); centrePic = pic; }
      }
      return centrePic;
    }

    var visible = true, raf = 0, last = 0;
    function frame(now) {
      raf = 0;
      if (!visible || document.hidden) return;
      var dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
      var k = CFG.spring * CFG.spring;
      if (dragging) { boost += (dragVel - boost) * Math.min(1, dt * 18); boostV = 0; }
      else { boostV += (-k * boost - 2 * CFG.spring * boostV) * dt; boost += boostV * dt; }
      var target = CFG.fold * Math.tanh(boost / 6);
      var fk = 14;
      foldV += (-fk * fk * (fold - target) - 2 * fk * foldV) * dt; fold += foldV * dt;
      P += ((playing ? CFG.cruise : 0) + boost) * dt;
      var cp = place();
      setTitle(pics[cp].project, false);
      renderer.render(scene, camera);
      schedule();
    }
    function schedule() { if (!raf) raf = requestAnimationFrame(frame); }
    // drawing pauses off screen and in hidden tabs
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; last = 0; if (visible) schedule(); }, { rootMargin: '80px' }).observe(stage);
    document.addEventListener('visibilitychange', function () { last = 0; if (!document.hidden) schedule(); });
    size(); place(); renderer.render(scene, camera); schedule();

    /* ---------- drag, sideways wheel, arrow keys */
    stage.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      dragging = true; lastX = downX = e.clientX; lastT = performance.now(); dragVel = 0; moved = 0;
      stage.setPointerCapture(e.pointerId); stage.classList.add('is-drag'); schedule();
    });
    stage.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var t = performance.now(), dx = e.clientX - lastX, dtm = Math.max(1, t - lastT) / 1000;
      var cardsPer = dx / (stage.clientWidth / 14) * CFG.drag;   // a drag across the stage moves about 14 cards
      P += cardsPer;
      dragVel = dragVel * 0.6 + (cardsPer / dtm) * 0.4;
      lastX = e.clientX; lastT = t; moved = Math.max(moved, Math.abs(e.clientX - downX));
    });
    function endDrag(e) {
      if (!dragging) return;
      dragging = false; stage.classList.remove('is-drag');
      if (performance.now() - lastT > 90) dragVel = 0;
      boost = dragVel; boostV = 0;
      if (moved < 6 && e && e.type === 'pointerup') openAt(e);
      if (moved > 6) live.textContent = projects[shownProject] ? projects[shownProject].title : '';
    }
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
    stage.addEventListener('wheel', function (e) {
      var d = CFG.wheelAxis === 'x' ? e.deltaX : e.deltaY;
      if (CFG.wheelAxis === 'x' && Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;   // up/down still scrolls the page
      e.preventDefault();
      boost += d * 0.06 * CFG.drag; schedule();
    }, { passive: false });
    stage.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      var dir = e.key === 'ArrowRight' ? 1 : -1;
      if (reduce) { P = Math.round(P) + dir; } else { boost += dir * 7; }
      schedule();
      setTimeout(function () { if (projects[shownProject]) live.textContent = projects[shownProject].title; }, reduce ? 0 : 700);
    });
    playBtn.addEventListener('click', function () {
      playing = !playing; playBtn.textContent = playing ? 'Pause' : 'Play';
      playBtn.setAttribute('aria-pressed', String(!playing)); schedule();
    });
    if (reduce) { playBtn.textContent = 'Play'; playBtn.setAttribute('aria-pressed', 'true'); }

    // a tap on a card opens its project
    var ray = new T.Raycaster(), v2 = new T.Vector2();
    function openAt(e) {
      var r = stage.getBoundingClientRect();
      v2.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(v2, camera);
      var hit = ray.intersectObjects(cards.map(function (c) { return c.card; }), false)[0];
      if (!hit) return;
      var c = cards.find(function (x) { return x.card === hit.object; });
      var p = projects[pics[c.pic].project];
      if (!p) return;
      var a = document.createElement('a'); a.href = '/work/' + p.slug; a.hidden = true;
      document.body.appendChild(a); a.click(); a.remove();
    }
  }

  function start() {
    projects = window.PROJECTS || [];
    projects.forEach(function (p, pi) {
      var imgs = (p.images && p.images.length ? p.images : [p.hero]).filter(Boolean);
      imgs.forEach(function (src, n) { pics.push({ project: pi, full: src, thumb: thumb(src), n: n + 1, of: imgs.length }); });
    });
    list.innerHTML = pics.map(function (q) { return '<li>' + esc(projects[q.project].title) + ', picture ' + q.n + ' of ' + q.of + '</li>'; }).join('');
    list.setAttribute('aria-label', 'Portfolio pictures');
    build();
    if (shownProject < 0) setTitle(0);
  }
  if (window.whenContent) window.whenContent(start); else start();
})();
