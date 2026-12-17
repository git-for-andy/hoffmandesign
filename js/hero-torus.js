/* Hero shape: a glossy, purple-tinted glass shape turning over the hero text. Each visit picks the torus,
   a half sphere, or a rounded tetrahedron, cuboid or cylinder at random (see SHAPES below).
   The hero text is painted into the WebGL scene from its exact on-page layout, and a custom
   shader bends that text through the torus (screen-space refraction), tints it with the brand
   colour and adds sharp studio highlights. The HTML text stays in place for screen readers and
   selection. Needs THREE (r147). Without WebGL the plain text shows and there's no torus. */
window.whenContent(function () {
  'use strict';
  var hero = document.querySelector('.hero');
  if (!hero || !window.THREE) return;
  var THREE = window.THREE;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var sources = hero.querySelectorAll('[data-glass]');
  var title = hero.querySelector('h1');

  var renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: true }); } catch (e) { return; }
  if (!renderer.getContext()) return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputEncoding = THREE.LinearEncoding;   // everything here is authored in sRGB already
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 0);              // transparent: only the torus is drawn, the page text shows through
  var canvas = renderer.domElement;
  canvas.className = 'hero-gl';
  // Where the browser can move the canvas itself as part of scrolling (CSS scroll-driven animation: Safari 26+,
  // Chrome, Edge), let it: the shape then rides the page's own scroll and can't stutter, even in iOS momentum
  // scrolling. Elsewhere the canvas stays pinned and the script moves the shape each frame.
  var SDA = !!(window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()'));
  if (SDA) canvas.classList.add('is-sda');
  canvas.setAttribute('aria-hidden', 'true');
  hero.appendChild(canvas);

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(30, 1, 1, 20000);

  // backdrop: the hero text, painted to a canvas at screen resolution
  var paint = document.createElement('canvas');
  var ctx = paint.getContext('2d');
  var tex = new THREE.CanvasTexture(paint);
  tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;   // safe for any texture size on older phone GPUs
  var plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  plane.visible = false;                            // the text is only a refraction source, never drawn
  scene.add(plane);

  function css(name, fallback) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return new THREE.Color(v || fallback);
  }

  var uniforms = {
    uText: { value: tex },
    uRes: { value: new THREE.Vector2(1, 1) },
    uScroll: { value: 0 },                           // how far the page has scrolled, in device pixels
    uRefract: { value: 60 },                         // px of bend at grazing angles
    uTint: { value: css('--brand', '#625EFF') },     // what white turns into inside the glass
    uDeep: { value: new THREE.Color('#140A3D') },    // letters seen through the glass (deep on a light page, pale on a dark one)
    uRim: { value: new THREE.Color('#B7A4FF') },
    uInvert: { value: 0 },                           // 1 on a dark page: the glass still reads purple with dark letters
    uWeb: { value: null },                           // the moving word web under the hero, bent through the glass like the text
    uWebRect: { value: new THREE.Vector4(0, 0, 1, 1) },   // where it sits, in device pixels from the hero's top left
    uWebOn: { value: 0 }                             // its current opacity (it fades in after the first scroll)
  };

  var glass = new THREE.ShaderMaterial({
    uniforms: uniforms,
    vertexShader: [
      'varying vec3 vN;',
      'varying vec3 vV;',
      'void main() {',
      '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
      '  vN = normalize(normalMatrix * normal);',
      '  vV = -mv.xyz;',
      '  gl_Position = projectionMatrix * mv;',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform sampler2D uText;',
      'uniform vec2 uRes;',
      'uniform float uScroll;',
      'uniform float uRefract;',
      'uniform vec3 uTint;',
      'uniform vec3 uDeep;',
      'uniform vec3 uRim;',
      'uniform float uInvert;',
      'uniform sampler2D uWeb;',
      'uniform vec4 uWebRect;',
      'uniform float uWebOn;',
      'varying vec3 vN;',
      'varying vec3 vV;',
      'float spot(vec3 n, vec3 v, vec3 l, float p) { vec3 h = normalize(l + v); return pow(max(dot(n, h), 0.0), p); }',
      // what sits behind a point: the headline copy, with the word web laid over it where it is
      'vec3 back(vec2 u) {',
      '  vec3 c = texture2D(uText, u).rgb;',
      '  if (uWebOn > 0.0) {',
      '    vec2 w = (vec2(u.x * uRes.x, (1.0 - u.y) * uRes.y) - uWebRect.xy) / uWebRect.zw;',
      '    if (w.x >= 0.0 && w.x <= 1.0 && w.y >= 0.0 && w.y <= 1.0) { vec4 k = texture2D(uWeb, vec2(w.x, 1.0 - w.y)); c = mix(c, k.rgb, k.a * uWebOn); }',
      '  }',
      '  return c;',
      '}',
      'void main() {',
      '  vec3 n = normalize(vN);',
      '  vec3 v = normalize(vV);',
      '  float facing = clamp(dot(n, v), 0.0, 1.0);',
      // the canvas stays put on screen while the page scrolls, so read the headline copy from where the page is now
      '  vec2 uv = (gl_FragCoord.xy - vec2(0.0, uScroll)) / uRes;',
      // refraction: bend the backdrop along the surface normal, stronger towards the edges
      '  vec2 bend = -n.xy * uRefract * (1.15 - facing) / uRes;',
      '  float r = back(uv + bend * 1.06).r;',
      '  float g = back(uv + bend).g;',
      '  float b = back(uv + bend * 0.94).b;',
      '  float lum = dot(vec3(r, g, b), vec3(0.299, 0.587, 0.114));',
      '  float ink = mix(1.0 - lum, lum, uInvert);',          // how much lettering is behind this point
      '  vec3 col = mix(uTint, uDeep, ink * 0.9);',
      // gentle body shading and a lighter rim
      '  col *= 0.86 + 0.18 * clamp(dot(n, normalize(vec3(-0.4, 0.7, 0.6))), 0.0, 1.0);',
      '  float fres = pow(1.0 - facing, 3.0);',
      '  col = mix(col, uRim, fres * 0.55);',
      // sharp studio highlights (the small white ovals in the reference)
      '  float s = spot(n, v, normalize(vec3(-0.55, 0.75, 0.45)), 420.0) * 1.2;',
      '  s += spot(n, v, normalize(vec3(0.6, 0.55, 0.6)), 520.0);',
      '  s += spot(n, v, normalize(vec3(0.35, -0.65, 0.65)), 380.0) * 0.9;',
      '  s += spot(n, v, normalize(vec3(-0.7, -0.3, 0.6)), 600.0) * 0.8;',
      '  s += spot(n, v, normalize(vec3(0.0, 0.2, 1.0)), 90.0) * 0.08;',
      '  col += vec3(smoothstep(0.25, 0.6, s)) * 0.95 + s * 0.1;',
      '  gl_FragColor = vec4(min(col, 1.0), 1.0);',
      '}'
    ].join('\n')
  });

  /* The shape. Same glass, same refraction, same spin; only the geometry changes.
     'torus' (the original) or 'dome': a half sphere with a flat cut face, lying on its side so the
     flat face swings round to face you and away again as it turns. */
  var EDGE = 1.36 * 0.12;                            // the rounded-edge radius every shape with edges shares (the half sphere's rim)
  // A shape with rounded edges: a sharp core grown outward by EDGE in every direction. support(n, out) gives the
  // core's farthest point in direction n; a finely divided sphere supplies the directions, and each becomes the
  // surface point facing that way, with an exact normal. Flat faces stay flat; every edge and corner gets the same curve.
  function rounded(support, tilt) {
    var geo = new THREE.IcosahedronGeometry(1, 48);
    var pos = geo.attributes.position, nor = new Float32Array(pos.count * 3), n = new THREE.Vector3(), c = new THREE.Vector3();
    for (var q = 0; q < pos.count; q++) {
      n.fromBufferAttribute(pos, q).normalize();
      support(n, c);
      pos.setXYZ(q, c.x + EDGE * n.x, c.y + EDGE * n.y, c.z + EDGE * n.z);
      nor[q * 3] = n.x; nor[q * 3 + 1] = n.y; nor[q * 3 + 2] = n.z;
    }
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    var m = new THREE.Mesh(geo, glass);
    if (tilt) m.rotation.set(tilt[0], tilt[1], tilt[2]);
    var hold = new THREE.Group(); hold.add(m);
    return hold;
  }
  function makeShape(kind) {
    if (kind === 'dome') {
      var r = 1.36;                                   // about the same visual size as the torus (outer radius 1.48)
      var b = EDGE;                                   // the rounded rim where the flat face meets the dome
      // the dome's profile, turned around its axis: flat base, a rounded rim, then the curve up to the top
      var cx = Math.sqrt((r - b) * (r - b) - b * b);  // the rim's curve sits snug inside the sphere and on the flat face
      var a0 = Math.atan2(b, cx);                      // where the rim hands over to the dome
      var pts = [], i;
      for (i = 0; i <= 12; i++) pts.push(new THREE.Vector2(cx * i / 12, 0));
      for (i = 1; i <= 24; i++) { var t = -Math.PI / 2 + (a0 + Math.PI / 2) * i / 24; pts.push(new THREE.Vector2(cx + b * Math.cos(t), b + b * Math.sin(t))); }
      for (i = 1; i <= 64; i++) { var u = a0 + (Math.PI / 2 - a0) * i / 64; pts.push(new THREE.Vector2(r * Math.cos(u), r * Math.sin(u))); }
      pts[pts.length - 1].x = 0;
      var g = new THREE.Mesh(new THREE.LatheGeometry(pts, 160), glass);
      g.rotation.z = Math.PI / 2;                     // lie it on its side: the axis points sideways, so the spin shows the cut face
      g.position.x = r * 0.375;                       // the half sphere's centre of mass sits 3/8 r from the cut: spin about that
      var holder = new THREE.Group(); holder.add(g);
      return holder;
    }
    if (kind === 'ellipsoid') {
      // a smooth glass egg, about 1.45 times as long as it is tall: a wide oval side-on, a circle end-on as it turns
      var e = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 100), glass);
      e.scale.set(1.5, 1.04, 1.04);
      var eh = new THREE.Group(); eh.add(e);
      return eh;
    }
    if (kind === 'tetra') {
      var k = (1.28 - EDGE) / Math.sqrt(3);            // the sharp core's corners, so it fills about the torus's space
      var V = [new THREE.Vector3(k, k, k), new THREE.Vector3(k, -k, -k), new THREE.Vector3(-k, k, -k), new THREE.Vector3(-k, -k, k)];
      return rounded(function (n, out) {
        var best = V[0], bd = -1e9;
        for (var j = 0; j < 4; j++) { var d = V[j].dot(n); if (d > bd) { bd = d; best = V[j]; } }
        out.copy(best);
      }, [0.3, 0, 0.62]);                              // tipped so a corner and a face both show as it turns
    }
    if (kind === 'cuboid') {
      // a long, flat bar, like a stick of butter
      var hx = 1.36 - EDGE, hy = 0.36 - EDGE, hz = 0.66 - EDGE;
      return rounded(function (n, out) { out.set(n.x >= 0 ? hx : -hx, n.y >= 0 ? hy : -hy, n.z >= 0 ? hz : -hz); }, [0.42, 0, 0.12]);
    }
    if (kind === 'cylinder') {
      // a can: a little taller than it is wide
      var cr = 0.78 - EDGE, ch = 0.94 - EDGE;
      return rounded(function (n, out) {
        var l = Math.sqrt(n.x * n.x + n.z * n.z);
        out.set(l > 1e-6 ? cr * n.x / l : 0, n.y >= 0 ? ch : -ch, l > 1e-6 ? cr * n.z / l : 0);
      }, [0.38, 0, 0.1]);                              // tipped toward you so the top's oval shows
    }
    return new THREE.Mesh(new THREE.TorusGeometry(1, 0.48, 96, 220), glass);
  }
  // Each visit gets one of the three shapes at random, never the same one twice in a row for the same visitor.
  // <html data-hero-shape="torus|dome|tetra|cuboid|cylinder|ellipsoid"> pins one (handy for testing).
  var SHAPES = ['torus', 'dome', 'tetra', 'cuboid', 'cylinder', 'ellipsoid'];
  var SHAPE = document.documentElement.getAttribute('data-hero-shape');
  if (SHAPES.indexOf(SHAPE) < 0) {
    var last = null;
    try { last = localStorage.getItem('hd-shape'); } catch (e) {}
    var pool = SHAPES.filter(function (x) { return x !== last; });
    SHAPE = pool[Math.floor(Math.random() * pool.length)];
    try { localStorage.setItem('hd-shape', SHAPE); } catch (e) {}
  }
  var torus = makeShape(SHAPE);
  scene.add(torus);
  // lets a page swap the shape on the fly (used by the preview's switch)
  window.setHeroShape = function (kind) {
    var next = makeShape(kind);
    next.position.copy(torus.position); next.scale.copy(torus.scale); next.rotation.copy(torus.rotation);
    scene.remove(torus); torus = next; scene.add(torus);
    measureShape();
    render(performance.now());
  };

  var W = 0, H = 0;
  // the shape's reach on the page, whichever way it turns (for the word web check below), with a little to spare
  function measureShape() {
    if (!kz) return;
    var r = 0;
    torus.updateMatrixWorld(true);
    torus.traverse(function (o) {
      if (!o.geometry) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      var sp = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld);
      r = Math.max(r, sp.center.distanceTo(torus.position) + sp.radius);
    });
    shapeR = r / kz * 1.05;
  }

  function textBox() {
    var range = document.createRange();
    range.selectNodeContents(title);
    return range.getBoundingClientRect();
  }

  function paintText() {
    var maxTex = renderer.capabilities.maxTextureSize || 4096;
    var dpr = Math.min(renderer.getPixelRatio(), maxTex / W, maxTex / H);   // stay inside the GPU's texture limit
    var hr = hero.getBoundingClientRect();
    var pw = Math.round(W * dpr), ph = Math.round(H * dpr);
    // Paint into a brand-new canvas every time and hand the GPU a brand-new texture.
    // Updating an existing texture in place is unreliable in Safari on iPhone (it can come out blank,
    // which leaves the torus solid with nothing bending through it), so nothing is ever reused.
    var oldCanvas = paint;
    paint = document.createElement('canvas');
    paint.width = pw; paint.height = ph;
    ctx = paint.getContext('2d');
    if (oldCanvas) { oldCanvas.width = oldCanvas.height = 0; }   // hand its memory back straight away
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // fixed colours per theme: reading the page's colours mid-fade gave white-on-white (a blank copy)
    var darkNow = document.documentElement.getAttribute('data-theme') === 'dark';
    var inkNow = darkNow ? '#FFFFFF' : '#0A0A0A';
    ctx.fillStyle = darkNow ? '#000000' : '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'alphabetic';
    Array.prototype.forEach.call(sources, function (el) {
      var st = getComputedStyle(el);
      ctx.font = st.fontWeight + ' ' + st.fontSize + ' ' + st.fontFamily;
      ctx.fillStyle = inkNow;
      var m = ctx.measureText('Hg');
      var asc = m.fontBoundingBoxAscent || parseFloat(st.fontSize) * 0.8;
      var desc = m.fontBoundingBoxDescent || parseFloat(st.fontSize) * 0.2;
      var upper = st.textTransform === 'uppercase';
      var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      var range = document.createRange();
      var node;
      while ((node = walker.nextNode())) {
        var text = node.nodeValue;
        for (var i = 0; i < text.length; i++) {
          var ch = text[i];
          if (/\s/.test(ch)) continue;
          range.setStart(node, i); range.setEnd(node, i + 1);
          var r = range.getClientRects()[0];
          if (!r) continue;
          ctx.fillText(upper ? ch.toUpperCase() : ch, r.left - hr.left, r.top - hr.top + (r.height - (asc + desc)) / 2 + asc);
        }
      }
    });
    var oldTex = tex;
    tex = new THREE.CanvasTexture(paint);
    tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    uniforms.uText.value = tex;
    plane.material.map = tex; plane.material.needsUpdate = true;
    if (oldTex) oldTex.dispose();
  }

  function layout() {
    W = hero.clientWidth; H = hero.clientHeight;
    if (!W || !H) return;
    // pixel budget: phones draw at up to 2x, big screens at up to 1.5x (a Retina laptop at full 2x
    // means 5 million glass pixels a frame, which is what made Safari stutter)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, W > 1000 ? 1.5 : 2));
    renderer.setSize(W, H, false);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    canvas.style.setProperty('--lift-range', H + 'px');   // how far the scroll-driven lift runs (see .hero-gl.is-sda)
    var dpr = renderer.getPixelRatio();
    uniforms.uRes.value.set(W * dpr, H * dpr);

    var dist = (H / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.aspect = W / H;
    camera.position.set(0, 0, dist);
    camera.updateProjectionMatrix();
    plane.scale.set(W, H, 1);

    // size: a little over twice the headline height; centre: just past the end of the headline
    var hr = hero.getBoundingClientRect();
    var tb = textBox();
    var narrow = W < 700;
    // 20% up on the earlier size, centred on the page
    // extra scroll room at the foot of the hero: the torus holds still while the page moves this far
    // the hero starts under the fixed header; size and centre the torus in the space below it
    var hdr = document.querySelector('.site-header');
    var headerRoom = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || (hdr ? hdr.offsetHeight : 0);
    headerRoom = Math.max(0, Math.min(headerRoom, tb.top - hr.top));
    var Hv = H - headerRoom;
    var D = 1.2 * (narrow ? W * 0.74 : Math.min(tb.height * 2.0, W * 0.4, Hv * 0.8));
    D = Math.min(D, Hv * 0.96, W * 0.96);
    var R = D * 0.3375, tube = D * 0.1625;
    var cx = W / 2;
    cy0 = headerRoom + Hv / 2;                        // centred in the hero, below the header
    var z = tube * 1.1;                               // sits just in front of the text
    kz = (dist - z) / dist;                           // undo perspective so size and place match the page
    torus.scale.setScalar(R * kz);
    torus.position.set((cx - W / 2) * kz, 0, z);
    place();
    uniforms.uRefract.value = tube * 0.55 * dpr;
    measureShape();
    layoutCount++;

    paintText();
    render(performance.now());
  }

  /* parallax: the torus rises faster than the page, so it lifts away up out of view and
     uncovers the text, which scrolls at the normal speed.
     The canvas is pinned to the screen (position: fixed) and every frame draws the torus and the
     refracted headline from the same scroll reading. Before, the browser scrolled the canvas while the
     script moved the torus a frame later, and the two disagreeing is what made it judder. */
  var SPEED = 1.0;                                     // extra lift per pixel scrolled (1 = twice the page's speed)
  var cy0 = 0, kz = 1;
  function place() {
    var y = Math.max(0, window.scrollY);
    if (SDA) {
      // the canvas scrolls with the page and the browser lifts it a further pixel per pixel scrolled:
      // the shape stays put inside it, and the headline copy is read from the matching offset
      torus.position.y = (H / 2 - cy0) * kz;
      uniforms.uScroll.value = -Math.min(y, H) * SPEED * renderer.getPixelRatio();
      return;
    }
    var lift = y * (1 + SPEED);                        // the page's own movement plus the extra lift
    torus.position.y = (H / 2 - (cy0 - lift)) * kz;
    uniforms.uScroll.value = y * renderer.getPixelRatio();
  }

  /* The word web under the hero moves all the time. While the shape is near it, its copy is repainted
     whenever it changes and handed to the glass as a second backdrop; the rest of the time the glass ignores
     it, so nothing is copied or uploaded. If a phone ever drops this texture, only the web goes missing from
     inside the glass; the headline copy is separate and unaffected. */
  var webCanvas = null, webCtx = null, webTex = null, webVer = -1, webDark = null, webBoxVer = -1, webLayout = -1;
  var webBox = { x: 0, y: 0, w: 0, h: 0 }, shapeR = 0, layoutCount = 0;
  function updateWeb() {
    var ww = window.hdWordWeb;
    uniforms.uWebOn.value = 0;
    if (!ww || !ww.el || !shapeR) return;
    // where the web sits in the hero, measured only when it has moved or the page has been laid out again
    if (ww.boxVersion !== webBoxVer || layoutCount !== webLayout) {
      webBoxVer = ww.boxVersion; webLayout = layoutCount;
      var el = ww.el;
      webBox = { x: el.offsetLeft - hero.offsetLeft, y: el.offsetTop - hero.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
    }
    if (!webBox.w || !webBox.h) return;
    // is the shape (plus how far the glass bends) anywhere near the web? It sits at the hero's centre line,
    // lifting SPEED extra pixels for every pixel scrolled.
    var cy = cy0 - Math.max(0, window.scrollY) * SPEED, cx = W / 2;
    var reach = shapeR + uniforms.uRefract.value / renderer.getPixelRatio() + 8;
    var nx = Math.max(webBox.x, Math.min(cx, webBox.x + webBox.w)), ny = Math.max(webBox.y, Math.min(cy, webBox.y + webBox.h));
    if ((nx - cx) * (nx - cx) + (ny - cy) * (ny - cy) > reach * reach) return;
    var dpr = renderer.getPixelRatio();
    uniforms.uWebRect.value.set(webBox.x * dpr, webBox.y * dpr, webBox.w * dpr, webBox.h * dpr);
    uniforms.uWebOn.value = 1;
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    // the copy is only ever seen bent and tinted inside the glass, so standard resolution is plenty
    // (a quarter of the upload on a 2x phone screen)
    var k = Math.min(dpr, 1);
    var pw = Math.round(webBox.w * k), ph = Math.round(webBox.h * k);
    if (!webCanvas || webCanvas.width !== pw || webCanvas.height !== ph) {
      webCanvas = document.createElement('canvas'); webCanvas.width = pw; webCanvas.height = ph;
      webCtx = webCanvas.getContext('2d');
      if (webTex) webTex.dispose();
      webTex = new THREE.CanvasTexture(webCanvas);
      webTex.minFilter = THREE.LinearFilter; webTex.generateMipmaps = false;
      webTex.wrapS = webTex.wrapT = THREE.ClampToEdgeWrapping;
      uniforms.uWeb.value = webTex; webVer = -1;
    }
    if (ww.version === webVer && dark === webDark) return;
    webVer = ww.version; webDark = dark;
    ww.draw(webCtx, k, dark);
    webTex.needsUpdate = true;
  }

  var t0 = performance.now();
  function render(now) {
    place();
    updateWeb();
    var t = (now - t0) / 1000;
    if (reduce) { torus.rotation.set(0.22, -0.55, 0); }
    else {
      torus.rotation.set(0.22, -1.0 + t * 0.4, 0);   // a steady spin on one axis, no wobble
    }
    renderer.render(scene, camera);
  }

  var visible = true, raf = 0;
  function loop(now) { raf = 0; if (!visible) return; if ((window.devicePixelRatio || 1) !== shownDpr) checkSharpness(); render(now); raf = requestAnimationFrame(loop); }
  function start() { if (!raf && !reduce) raf = requestAnimationFrame(loop); }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) {
      visible = e[0].isIntersecting;
      canvas.style.visibility = visible ? '' : 'hidden';   // a pinned canvas must never linger over the rest of the page
      if (visible) { render(performance.now()); start(); }
    }).observe(hero);
  }
  if (reduce) window.addEventListener('scroll', function () { render(performance.now()); }, { passive: true });
  /* Phones (iPhones especially) can drop a page's WebGL memory when you switch apps, lock the screen
     or come back to a tab. The torus survives but the hidden copy of the headline it bends can be lost,
     leaving it solid. So rebuild that copy whenever the page comes back or the graphics are restored. */
  function refresh() { if (!H || !W) return; paintText(); render(performance.now()); }
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); }, false);
  canvas.addEventListener('webglcontextrestored', function () { layout(); }, false);
  window.addEventListener('pageshow', function () { layout(); });
  // Chrome on iPhone can load the page hidden, reporting a 1x screen; when it's shown at 3x, lay out again
  // so the glass and the headline copy it bends are drawn sharp
  var shownDpr = window.devicePixelRatio || 1;
  function checkSharpness() { var now = window.devicePixelRatio || 1; if (now !== shownDpr) { shownDpr = now; layout(); } }
  if (window.matchMedia) (function watch() {
    var mq = matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)');
    var on = function () { checkSharpness(); watch(); };
    if (mq.addEventListener) mq.addEventListener('change', on, { once: true }); else if (mq.addListener) mq.addListener(on);
  })();
  window.addEventListener('load', refresh);
  window.addEventListener('orientationchange', function () { setTimeout(layout, 300); });
  setTimeout(refresh, 800); setTimeout(refresh, 2500);   // late font or image loads on slow connections
  document.addEventListener('visibilitychange', function () { visible = !document.hidden; if (visible) { checkSharpness(); refresh(); start(); } });
  if ('ResizeObserver' in window) new ResizeObserver(layout).observe(hero); else window.addEventListener('resize', layout);
  function applyTheme() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    uniforms.uInvert.value = dark ? 1 : 0;
    uniforms.uDeep.value.set(dark ? '#E4DCFF' : '#140A3D');
    paintText(); render(performance.now());
  }
  document.addEventListener('themechange', function () { applyTheme(); setTimeout(applyTheme, 520); });   // again once the colour fade ends
  (function () {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    uniforms.uInvert.value = dark ? 1 : 0;
    uniforms.uDeep.value.set(dark ? '#E4DCFF' : '#140A3D');
  })();

  layout();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  start();
});
