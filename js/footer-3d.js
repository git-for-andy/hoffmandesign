/* Hoffman Design footer, 3D version: floating smileys and H-logos in zero gravity.
   Plain WebGL2, no libraries. Dithered (1-bit) look, brand purple #625EFF, follows the site's light/dark switch (html[data-theme]).
   Hover Instagram / Facebook: the icon pauses and pops forward and the crowd parts, so the link is easy to click.
   Press and hold on empty space: black hole. Let go: blast. Grab any smiley or H and throw it (mouse or finger).
   Settings: CFG (counts, depth, fog, push, holdPull, release), HIT (click area of the social icons), HOVER, FX.
   This file is generated from the footer prototype; the old 2D footer lives on as js/footer-2d.js (used when WebGL2 isn't available). */
const HF3 = (function () {
  const CONFIG = {
    instagramUrl: "https://www.instagram.com/hoffmandesign_/",
    facebookUrl: "https://www.facebook.com/andyhoffmandesign/"
  };
  const TAU = Math.PI * 2;
  const DARK = true; /*@DARK*/
  const INK = DARK ? [0.92, 0.93, 1.0] : [0.045, 0.045, 0.068], BLUE = [0.384, 0.369, 1.0];
  const container = document.getElementById("hoffman-footer");
  const canvas = document.getElementById("hoffman-footer-canvas");
  const igLink = document.getElementById("social-link-ig");
  const fbLink = document.getElementById("social-link-fb");
  igLink.href = CONFIG.instagramUrl; fbLink.href = CONFIG.facebookUrl;

  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const elastic = (u) => (u <= 0 ? 0 : u > 1.4 ? 1 : 1 - Math.exp(-7 * u) * Math.cos(11 * u));
  const rnd = (a, b) => a + Math.random() * (b - a);

  const S = {
    w: 0, h: 0, dpr: 1, mobile: false, t: 0, icon: 88, F: 700, fov: 15 * Math.PI / 180,
    mouse: { x: -9999, y: -9999, vx: 0, vy: 0, active: false, down: false }
  };

  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) {
    const msg = document.createElement("div");
    msg.textContent = "This prototype needs WebGL2 (any recent browser).";
    msg.style.cssText = "position:absolute;left:24px;top:16px;font:600 12px sans-serif;color:#888";
    container.appendChild(msg);
    return { gl: null, S };
  }

  /* =================== geometry =================== */
  function MB() { this.p = []; this.n = []; this.i = []; }
  MB.prototype.v = function (x, y, z, nx, ny, nz) { this.p.push(x, y, z); this.n.push(nx, ny, nz); return this.p.length / 3 - 1; };
  MB.prototype.q = function (a, b, c, d) { this.i.push(a, b, c, a, c, d); };

  // rounded-rectangle cross-section loop: [u, z, nu, nz], half width w, half thickness T, corner radius b
  function rrLoop(w, T, b, seg) {
    seg = seg || 5; b = Math.min(b, w, T);
    const out = [], cs = [[w - b, T - b, 0], [-(w - b), T - b, 90], [-(w - b), -(T - b), 180], [w - b, -(T - b), 270]];
    cs.forEach((c) => {
      for (let k = 0; k <= seg; k++) {
        const a = (c[2] + 90 * k / seg) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
        out.push([c[0] + b * ca, c[1] + b * sa, ca, sa]);
      }
    });
    return out;
  }

  // sweep a cross-section along a centreline in the xy-plane
  function sweep(mb, pts, closed, loop, loopClosed, caps) {
    const n = pts.length, L = loop.length, base = mb.p.length / 3, tans = [];
    for (let i = 0; i < n; i++) {
      const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tans.push([tx / l, ty / l]);
    }
    for (let i = 0; i < n; i++) {
      const nx = tans[i][1], ny = -tans[i][0];
      for (let j = 0; j < L; j++) { const q = loop[j]; mb.v(pts[i][0] + nx * q[0], pts[i][1] + ny * q[0], q[1], nx * q[2], ny * q[2], q[3]); }
    }
    const segN = closed ? n : n - 1, segL = loopClosed ? L : L - 1;
    for (let i = 0; i < segN; i++) {
      const i2 = (i + 1) % n;
      for (let j = 0; j < segL; j++) {
        const j2 = (j + 1) % L;
        mb.q(base + i * L + j, base + i2 * L + j, base + i2 * L + j2, base + i * L + j2);
      }
    }
    if (!closed && caps !== false && loopClosed) {
      [[0, -1], [n - 1, 1]].forEach(([i, s]) => {
        const nx = tans[i][0] * s, ny = tans[i][1] * s, c = mb.v(pts[i][0], pts[i][1], 0, nx, ny, 0), ring = [];
        for (let j = 0; j < L; j++) { const q = loop[j], nn = tans[i][1], mm = -tans[i][0]; ring.push(mb.v(pts[i][0] + nn * q[0], pts[i][1] + mm * q[0], q[1], nx, ny, 0)); }
        for (let j = 0; j < L; j++) mb.i.push(c, ring[j], ring[(j + 1) % L]);
      });
    }
  }

  // revolve a profile [r, z, nr, nz] around the z axis, centred on (ox, oy)
  function revolve(mb, prof, closed, ox, oy, N) {
    N = N || 56; const P = prof.length, base = mb.p.length / 3;
    for (let k = 0; k < N; k++) {
      const a = k / N * TAU, ca = Math.cos(a), sa = Math.sin(a);
      for (let j = 0; j < P; j++) { const q = prof[j]; mb.v(ox + q[0] * ca, oy + q[0] * sa, q[1], q[2] * ca, q[2] * sa, q[3]); }
    }
    const segP = closed ? P : P - 1;
    for (let k = 0; k < N; k++) {
      const k2 = (k + 1) % N;
      for (let j = 0; j < segP; j++) { const j2 = (j + 1) % P; mb.q(base + k * P + j, base + k2 * P + j, base + k2 * P + j2, base + k * P + j2); }
    }
  }
  function ringMesh(mb, rc, w, T, b, ox, oy) {
    revolve(mb, rrLoop(w, T, b, 5).map((q) => [rc + q[0], q[1], q[2], q[3]]), true, ox || 0, oy || 0, 72);
  }
  function discMesh(mb, r, T, b, ox, oy) {
    const prof = [[0, T, 0, 1]], seg = 5;
    for (let k = 0; k <= seg; k++) { const a = (90 - 90 * k / seg) * Math.PI / 180; prof.push([r - b + b * Math.cos(a), T - b + b * Math.sin(a), Math.cos(a), Math.sin(a)]); }
    for (let k = 0; k <= seg; k++) { const a = (0 - 90 * k / seg) * Math.PI / 180; prof.push([r - b + b * Math.cos(a), -(T - b) + b * Math.sin(a), Math.cos(a), Math.sin(a)]); }
    prof.push([0, -T, 0, -1]);
    revolve(mb, prof, false, ox, oy, 40);
  }
  function bar(mb, x0, y0, x1, y1, w, T, b) { sweep(mb, [[x0, y0], [(x0 + x1) / 2, (y0 + y1) / 2], [x1, y1]], false, rrLoop(w, T, b, 4), true); }
  function roundRectPts(hw, hh, rad, seg) {
    const pts = [], cs = [[hw - rad, -(hh - rad), -90], [hw - rad, hh - rad, 0], [-(hw - rad), hh - rad, 90], [-(hw - rad), -(hh - rad), 180]];
    cs.forEach((c) => { for (let k = 0; k <= seg; k++) { const a = (c[2] + 90 * k / seg) * Math.PI / 180; pts.push([c[0] + rad * Math.cos(a), c[1] + rad * Math.sin(a)]); } });
    return pts;
  }

  // simple-polygon helpers (for the Facebook disc with its "f" cut-out)
  function parsePath(d) {
    const toks = d.match(/[MmCcLlHhVvZz]|-?\d*\.?\d+(?:e-?\d+)?/g); let i = 0, cx = 0, cy = 0, cmd = "", pts = [];
    const num = () => parseFloat(toks[i++]);
    const bez = (x0, y0, x1, y1, x2, y2, x3, y3) => { for (let k = 1; k <= 10; k++) { const t = k / 10, u = 1 - t; pts.push([u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3]); } };
    while (i < toks.length) {
      if (/[A-Za-z]/.test(toks[i])) cmd = toks[i++];
      switch (cmd) {
        case "M": cx = num(); cy = num(); pts.push([cx, cy]); cmd = "L"; break;
        case "C": { const a = [num(), num(), num(), num(), num(), num()]; bez(cx, cy, a[0], a[1], a[2], a[3], a[4], a[5]); cx = a[4]; cy = a[5]; break; }
        case "c": { const a = [num(), num(), num(), num(), num(), num()]; bez(cx, cy, cx + a[0], cy + a[1], cx + a[2], cy + a[3], cx + a[4], cy + a[5]); cx += a[4]; cy += a[5]; break; }
        case "L": cx = num(); cy = num(); pts.push([cx, cy]); break;
        case "l": cx += num(); cy += num(); pts.push([cx, cy]); break;
        case "H": cx = num(); pts.push([cx, cy]); break;
        case "h": cx += num(); pts.push([cx, cy]); break;
        case "V": cy = num(); pts.push([cx, cy]); break;
        case "v": cy += num(); pts.push([cx, cy]); break;
        case "z": case "Z": i = toks.length; break;
        default: i = toks.length;
      }
    }
    return pts;
  }
  function earClip(pts) {
    let idx = pts.map((_, i) => i), area = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    if (area < 0) idx.reverse();
    const tris = [], inTri = (p, a, b, c) => {
      const s = (p1, p2, p3) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]);
      const d1 = s(p, a, b), d2 = s(p, b, c), d3 = s(p, c, a);
      return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
    };
    let guard = 0;
    while (idx.length > 3 && guard++ < 5000) {
      let found = false;
      for (let i = 0; i < idx.length; i++) {
        const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
        const A = pts[a], B = pts[b], C = pts[c];
        if ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) <= 1e-9) continue;
        let bad = false;
        for (let k = 0; k < idx.length; k++) { const q = idx[k]; if (q === a || q === b || q === c) continue; if (inTri(pts[q], A, B, C)) { bad = true; break; } }
        if (bad) continue;
        tris.push([a, b, c]); idx.splice(i, 1); found = true; break;
      }
      if (!found) break;
    }
    if (idx.length === 3) tris.push([idx[0], idx[1], idx[2]]);
    return tris;
  }
  function extrudePoly(mb, pts, T, b) {
    const n = pts.length; let area = 0;
    for (let i = 0; i < n; i++) { const a = pts[i], c = pts[(i + 1) % n]; area += a[0] * c[1] - c[0] * a[1]; }
    const sgn = area > 0 ? 1 : -1, nrm = [];
    for (let i = 0; i < n; i++) {
      const p = pts[(i - 1 + n) % n], q = pts[i], r = pts[(i + 1) % n];
      const e = (a, c) => { const dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1; return [sgn * dy / l, -sgn * dx / l]; };
      const n1 = e(p, q), n2 = e(q, r); let nx = n1[0] + n2[0], ny = n1[1] + n2[1]; const l = Math.hypot(nx, ny) || 1; nrm.push([nx / l, ny / l]);
    }
    // wall + bevels as a swept open profile along the outline
    const prof = [], seg = 5;
    for (let k = 0; k <= seg; k++) { const a = (-90 - 90 * k / seg) * Math.PI / 180; /* from bottom face up to wall */ prof.push([-b + b * Math.cos(a + Math.PI / 2 * 0) * 0, 0, 0, 0]); }
    prof.length = 0;
    for (let k = 0; k <= seg; k++) { const a = (-90 + 90 * k / seg) * Math.PI / 180; prof.push([-b + b * Math.cos(a), -(T - b) + b * Math.sin(a), Math.cos(a), Math.sin(a)]); }
    for (let k = 0; k <= seg; k++) { const a = (90 * k / seg) * Math.PI / 180; prof.push([-b + b * Math.cos(a), (T - b) + b * Math.sin(a), Math.cos(a), Math.sin(a)]); }
    const base = mb.p.length / 3, L = prof.length;
    for (let i = 0; i < n; i++) for (let j = 0; j < L; j++) { const q = prof[j]; mb.v(pts[i][0] + nrm[i][0] * q[0], pts[i][1] + nrm[i][1] * q[0], q[1], nrm[i][0] * q[2], nrm[i][1] * q[2], q[3]); }
    for (let i = 0; i < n; i++) { const i2 = (i + 1) % n; for (let j = 0; j < L - 1; j++) mb.q(base + i * L + j, base + i2 * L + j, base + i2 * L + j + 1, base + i * L + j + 1); }
    const inset = pts.map((p, i) => [p[0] - nrm[i][0] * b, p[1] - nrm[i][1] * b]), tris = earClip(inset);
    [[T, 1], [-T, -1]].forEach(([z, s]) => {
      const vb = mb.p.length / 3;
      inset.forEach((p) => mb.v(p[0], p[1], z, 0, 0, s));
      tris.forEach((t) => mb.i.push(vb + t[0], vb + t[1], vb + t[2]));
    });
  }

  /* ---- the four logo meshes, built from the original SVG numbers (100 x 100 box, centred) ---- */
  const TH = 12, BV = 4;   // half thickness, bevel (model units)
  function buildSmiley() {
    const mb = new MB();
    ringMesh(mb, 44, 4.5, TH, BV);
    discMesh(mb, 6.5, TH, BV, -15, -10); discMesh(mb, 6.5, TH, BV, 15, -10);
    const pts = []; // M31 60 Q50 78 69 60  (centred)
    for (let k = 0; k <= 28; k++) { const t = k / 28, u = 1 - t; pts.push([u * u * -19 + 2 * u * t * 0 + t * t * 19, u * u * 10 + 2 * u * t * 28 + t * t * 10]); }
    sweep(mb, pts, false, rrLoop(4.5, TH, BV, 4), true);
    return mb;
  }
  function buildH() {
    const mb = new MB();
    ringMesh(mb, 44, 4.5, TH, BV);
    bar(mb, -15, -25.75, -15, 25.75, 4.75, TH, BV);
    bar(mb, 15, -25.75, 15, 25.75, 4.75, TH, BV);
    bar(mb, -13, 0, 13, 0, 4.75, TH, BV);
    return mb;
  }
  function buildIG() {
    const mb = new MB();
    sweep(mb, roundRectPts(42, 42, 22, 10), true, rrLoop(4.5, TH, BV, 4), true);
    ringMesh(mb, 20, 4.5, TH, BV);
    discMesh(mb, 5.5, TH, BV, 24, -24);
    return mb;
  }
  function buildFB() {
    const mb = new MB();
    const d = "M50 4C24.6 4 4 24.6 4 50c0 22.8 16.6 41.7 38.4 45.4V63.3H31v-13.3h11.4V39.8c0-11.3 6.7-17.5 17-17.5 4.9 0 10.1.9 10.1.9v11.1h-5.7c-5.6 0-7.3 3.5-7.3 7v8.7h12.5l-2 13.3H56.5v32.1C78.3 91.7 95 72.8 95 50 95 24.6 74.4 4 50 4z";
    let pts = parsePath(d).map((p) => [p[0] - 50, p[1] - 50]);
    const clean = [pts[0]]; // drop duplicate neighbours
    for (let i = 1; i < pts.length; i++) { const a = clean[clean.length - 1]; if (Math.hypot(a[0] - pts[i][0], a[1] - pts[i][1]) > 0.05) clean.push(pts[i]); }
    if (Math.hypot(clean[0][0] - clean[clean.length - 1][0], clean[0][1] - clean[clean.length - 1][1]) < 0.05) clean.pop();
    extrudePoly(mb, clean, TH, BV);
    return mb;
  }

  /* =================== shaders =================== */
  const VS = `#version 300 es
in vec3 aPos; in vec3 aNor;
uniform vec3 uPos; uniform vec4 uQ; uniform float uScale; uniform vec3 uSqA; uniform float uSqS;
uniform vec3 uC; uniform vec2 uS; uniform vec2 uAB;
out vec3 vN; out vec3 vW;
vec3 rot(vec4 q, vec3 v){ return v + 2.0*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
void main(){
  vec3 p = rot(uQ, aPos * uScale);
  vec3 n = rot(uQ, aNor);
  float ps = inversesqrt(uSqS);
  vec3 pa = uSqA * dot(uSqA, p); p = pa * uSqS + (p - pa) * ps;
  vec3 na = uSqA * dot(uSqA, n); n = normalize(na / uSqS + (n - na) / ps);
  vec3 wp = uPos + p;
  vec3 v = vec3(wp.x - uC.x, -(wp.y - uC.y), wp.z - uC.z);
  gl_Position = vec4(v.x * uS.x, v.y * uS.y, uAB.x * v.z + uAB.y, -v.z);
  vN = n; vW = wp;
}`;
  const FS = `#version 300 es
precision highp float;
in vec3 vN; in vec3 vW;
uniform vec3 uCol; uniform vec3 uCam; uniform float uFog; uniform float uGloss; uniform float uHeat; uniform float uSocial;
out vec4 o;
void main(){
  vec3 n = normalize(vN);
  vec3 v = normalize(uCam - vW);
  if (dot(n, v) < 0.0) n = -n;
  vec3 up = vec3(0.0, -1.0, 0.0);
  vec3 L1 = normalize(vec3(-0.45, -0.70, 0.62));
  vec3 L2 = normalize(vec3(0.75, -0.15, 0.55));
  float d1 = max(dot(n, L1), 0.0), d2 = max(dot(n, L2), 0.0);
  float hemi = 0.5 + 0.5 * dot(n, up);
  vec3 diff = uCol * (${DARK ? '0.16 + 0.78 * d1 + 0.22 * d2 + 0.08 * hemi' : '0.22 + 0.70 * d1 + 0.20 * d2 + 0.16 * hemi'});
  vec3 r = reflect(-v, n);
  float sky = smoothstep(-0.5, 0.9, dot(r, up));
  vec3 env = mix(${DARK ? 'vec3(0.02, 0.02, 0.07), vec3(0.55, 0.6, 0.95)' : 'vec3(0.10, 0.10, 0.20), vec3(0.96, 0.97, 1.0)'}, sky);
  env += vec3(1.0) * pow(max(dot(r, L1), 0.0), 10.0) * 1.3 + vec3(0.8, 0.85, 1.0) * pow(max(dot(r, L2), 0.0), 24.0) * 0.8;
  float fr = pow(1.0 - max(dot(n, v), 0.0), 3.5);
  float F = mix(0.10, 1.0, fr);
  vec3 h1 = normalize(L1 + v);
  float spec = pow(max(dot(n, h1), 0.0), 140.0) * 1.5 + pow(max(dot(n, normalize(L2 + v)), 0.0), 60.0) * 0.35;
  vec3 col = diff + env * F * uGloss + vec3(spec);
  ${DARK ? 'col += vec3(0.25, 0.22, 1.0) * pow(fr, 2.2) * 0.55;' : ''}
  col = mix(col, vec3(${DARK ? '0.0' : '1.0'}), uFog);
  o = uHeat < 0.0 ? vec4(col, 1.0) : vec4(mix(0.30, 1.0, smoothstep(0.25, 0.82, dot(n, v))) * mix(1.0, 0.72, uFog), uHeat, uSocial, 1.0);      // heat: faces hot, edges and far-off shapes cooler
}`;
  const SVS = `#version 300 es
uniform vec3 uP; uniform vec2 uSz; uniform vec3 uC; uniform vec2 uS; uniform vec2 uAB;
out vec2 vUV;
void main(){
  vec2 c = vec2((gl_VertexID & 1) == 0 ? -1.0 : 1.0, (gl_VertexID & 2) == 0 ? -1.0 : 1.0);
  vUV = c;
  vec3 wp = vec3(uP.x + c.x * uSz.x, uP.y + c.y * uSz.y, uP.z);
  vec3 v = vec3(wp.x - uC.x, -(wp.y - uC.y), wp.z - uC.z);
  gl_Position = vec4(v.x * uS.x, v.y * uS.y, uAB.x * v.z + uAB.y, -v.z);
}`;
  const SFS = `#version 300 es
precision highp float;
in vec2 vUV; uniform float uA; uniform vec3 uCol; uniform float uRing; out vec4 o;
void main(){ float d = length(vUV); float a;
  if (uRing > 0.0) { a = uA * smoothstep(uRing - 0.16, uRing, d) * (1.0 - smoothstep(uRing, uRing + 0.07, d)); }
  else { a = uA * (1.0 - smoothstep(0.0, 1.0, d)); a *= a * 0.5 + 0.5 * (1.0 - d); }
  o = vec4(uCol * a, a); }`;

  function prog(vs, fs) {
    const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(sh)); return sh; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
    return { p, u };
  }
  const PM = prog(VS, FS), PS = prog(SVS, SFS);
  const emptyVAO = gl.createVertexArray();

  function upload(mb) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    const data = new Float32Array(mb.p.length * 2);
    for (let i = 0; i < mb.p.length / 3; i++) { data.set(mb.p.slice(i * 3, i * 3 + 3), i * 6); data.set(mb.n.slice(i * 3, i * 3 + 3), i * 6 + 3); }
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const a0 = gl.getAttribLocation(PM.p, "aPos"), a1 = gl.getAttribLocation(PM.p, "aNor");
    gl.enableVertexAttribArray(a0); gl.vertexAttribPointer(a0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(a1); gl.vertexAttribPointer(a1, 3, gl.FLOAT, false, 24, 12);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mb.i), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: mb.i.length };
  }
  const MESH = { smile: upload(buildSmiley()), h: upload(buildH()), ig: upload(buildIG()), fb: upload(buildFB()) };
  const COLOR = { smile: INK, h: INK, ig: BLUE, fb: BLUE };


  /* =================== post-processing (dither / halftone / riso) =================== */
  const FX = "dither"; /*@FX*/
  const POST_VS = `#version 300 es
out vec2 vUV;
void main(){ vec2 c = vec2((gl_VertexID & 1) == 0 ? 0.0 : 1.0, (gl_VertexID & 2) == 0 ? 0.0 : 1.0); vUV = c; gl_Position = vec4(c * 2.0 - 1.0, 0.0, 1.0); }`;
  const POST_HEAD = `#version 300 es
precision highp float;
in vec2 vUV; uniform sampler2D uTex; uniform vec2 uRes; uniform float uDpr; uniform float uT; uniform float uLight;
out vec4 o;
vec4 clear(vec3 c){ c = clamp(c, 0.0, 1.0); float a = uLight > 0.5 ? 1.0 - min(c.r, min(c.g, c.b)) : max(c.r, max(c.g, c.b)); return vec4(c - uLight * (1.0 - a), a); }      // takes the page colour out, so the page shows through
float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
float blueness(vec3 c){ return clamp((c.b - max(c.r, c.g)) * 3.0, 0.0, 1.0); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float m2(vec2 p){ p = mod(p, 2.0); return p.x < 1.0 ? (p.y < 1.0 ? 0.0 : 3.0) : (p.y < 1.0 ? 2.0 : 1.0); }
float bayer4(vec2 p){ return (4.0 * m2(p) + m2(floor(p / 2.0)) + 0.5) / 16.0; }
`;
  const POST_BODY = {
    dither: `void main(){
  float cell = max(1.0, floor(uDpr * 2.5 + 0.5));
  vec2 pc = floor(gl_FragCoord.xy / cell);
  vec3 c = texture(uTex, (pc + 0.5) * cell / uRes).rgb;
  float bl = blueness(c);
  float v = mix(lum(c) * 1.2, c.b * 0.95, bl);
  float on = step(bayer4(pc), v);
  vec3 ink = mix(vec3(0.96, 0.97, 1.0), vec3(0.384, 0.369, 1.0), bl);
  vec3 inkL = mix(vec3(0.0), vec3(0.384, 0.369, 1.0), bl);
  o = clear(uLight > 0.5 ? mix(vec3(1.0), inkL, on) : ink * on);
}`,
    halftone: `void main(){
  float cs = 6.5 * uDpr, ang = 0.7854;
  mat2 R = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
  vec2 p = R * gl_FragCoord.xy;
  vec2 id = floor(p / cs), ctr = (id + 0.5) * cs;
  vec2 back = ctr * R;                       // inverse rotation
  vec3 c = vec3(0.0); float k = cs * 0.3;
  vec2 offs[5] = vec2[5](vec2(0.0), vec2(k, 0.0), vec2(-k, 0.0), vec2(0.0, k), vec2(0.0, -k));
  for (int i = 0; i < 5; i++) c += texture(uTex, (back + offs[i] * R) / uRes).rgb;
  c /= 5.0;
  float v = max(max(c.r, c.g), c.b);
  float rad = cs * 0.74 * sqrt(clamp(v * 1.05, 0.0, 1.0));
  float aa = 0.75 * uDpr;
  float a = smoothstep(rad + aa, rad - aa, length(p - ctr)) * step(0.02, v);
  vec3 col = c / max(v, 0.001);
  o = vec4(col * a, 1.0);
}`,
    riso: `void main(){
  float u = uDpr;
  vec3 paper = vec3(0.0);
  vec4 t1 = texture(uTex, vUV + vec2(2.4, -1.5) * u / uRes);     // cream plate (slightly misregistered)
  vec4 t2 = texture(uTex, vUV + vec2(-2.6, 1.7) * u / uRes);     // blue plate
  float g1 = 0.62 * hash(floor(gl_FragCoord.xy / (0.9 * u)) + 3.1) + 0.38 * hash(floor(gl_FragCoord.xy / (5.0 * u)) + 7.7);
  float g2 = 0.62 * hash(floor(gl_FragCoord.xy / (0.9 * u)) + 19.4) + 0.38 * hash(floor(gl_FragCoord.xy / (5.0 * u)) + 11.2);
  float c1 = smoothstep(0.18, 0.72, lum(t1.rgb)) * (1.0 - blueness(t1.rgb) * 0.95);
  float tok = smoothstep(0.85, 1.0, t2.a);
  float bl2 = blueness(t2.rgb) * smoothstep(0.08, 0.5, t2.b);
  float shade = tok * (1.0 - smoothstep(0.08, 0.7, lum(t2.rgb))) * (1.0 - bl2);   // blue ink fills the shadows of the white tokens
  float glow = (1.0 - tok) * clamp(t2.a * 1.6, 0.0, 1.0);
  float c2 = clamp(bl2 + shade * 0.9 + glow * 0.8, 0.0, 1.0);
  float ink1 = smoothstep(g1 - 0.14, g1 + 0.14, c1 * 1.04);
  float ink2 = smoothstep(g2 - 0.14, g2 + 0.14, c2 * 1.04);
  vec3 col = paper + vec3(0.035, 0.034, 0.05) * step(0.93, hash(floor(gl_FragCoord.xy / u) + 5.5));
  col = mix(col, vec3(0.29, 0.29, 1.0) * (0.9 + 0.14 * g2), ink2 * 0.96);
  col = mix(col, vec3(0.97, 0.95, 0.88) * (0.88 + 0.16 * g1), ink1 * 0.97);
  o = vec4(col, 1.0);
}`
  };
  let PP = null, msFbo = null, msRb = null, msDepth = null, rsFbo = null, rsTex = null;
  if (FX !== "none") PP = prog(POST_VS, POST_HEAD + POST_BODY[FX]);
  function makeTargets() {
    if (FX === "none") return;
    const w = canvas.width, h = canvas.height;
    [msFbo, rsFbo].forEach((f) => f && gl.deleteFramebuffer(f)); [msRb, msDepth].forEach((r) => r && gl.deleteRenderbuffer(r)); if (rsTex) gl.deleteTexture(rsTex);
    msFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, msFbo);
    msRb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, msRb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.RGBA8, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msRb);
    msDepth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, msDepth); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msDepth);
    rsTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, rsTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    rsFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, rsFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rsTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function endFrame() {
    if (FX === "none") return;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msFbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, rsFbo);
    gl.blitFramebuffer(0, 0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    if (LOOK === "heat") return heatFrame();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(PP.p); gl.bindVertexArray(emptyVAO);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rsTex); gl.uniform1i(PP.u.uTex, 0);
    gl.uniform2f(PP.u.uRes, canvas.width, canvas.height); gl.uniform1f(PP.u.uDpr, S.dpr); gl.uniform1f(PP.u.uT, S.t); gl.uniform1f(PP.u.uLight, document.documentElement.getAttribute('data-theme') === 'light' ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /* =================== heat map =================== */
  // Every shape gives off heat: near and well-lit is hotter. That heat is softened, and also fed into a second, slowly cooling picture that trails
  // behind anything that moves. Dark mode: white-hot cores with bands of heat round every edge, crisp in some places and melting in others. Light mode: the reverse.
  // One colour only: black and white, or purple.
  let LOOK = "heat", TONE = 0;                                      // draft: LOOK heat / dither, TONE 0 black and white / 1 purple
  const HEAT_SRC = POST_HEAD + `uniform vec2 uStep;
void main(){ vec3 r = vec3(0.0); float n = 0.0;
  for (int i = -4; i <= 4; i++) { float k = exp(-float(i * i) / 7.0); vec4 c = texture(uTex, vUV + uStep * float(i)); r += vec3(c.a * c.r, c.g, c.b) * k; n += k; }
  o = vec4(r / n, 1.0); }`;
  const HEAT_BLUR = POST_HEAD + `uniform vec2 uStep;
void main(){ vec3 r = vec3(0.0); float n = 0.0;
  for (int i = -4; i <= 4; i++) { float k = exp(-float(i * i) / 7.0); r += texture(uTex, vUV + uStep * float(i)).rgb * k; n += k; }
  o = vec4(r / n, 1.0); }`;
  const HEAT_COOL = POST_HEAD + `uniform sampler2D uOld; uniform vec2 uStep; uniform float uKeep;
void main(){ vec2 h = texture(uTex, vUV).rg, w = texture(uOld, vUV).rg * 0.4;
  w += (texture(uOld, vUV + vec2(uStep.x, 0.0)).rg + texture(uOld, vUV - vec2(uStep.x, 0.0)).rg + texture(uOld, vUV + vec2(0.0, uStep.y)).rg + texture(uOld, vUV - vec2(0.0, uStep.y)).rg) * 0.15;
  o = vec4(max(h, w * uKeep - 0.002), 0.0, 1.0); }`;
  const HEAT_OUT = POST_HEAD + `uniform sampler2D uOld, uMid, uWide; uniform float uTone; uniform float uSize;
vec3 ramp(float f, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e){            // the heat scale: cold, thin halo, warm band, hot band, core
  return f < 0.16 ? mix(a, b, smoothstep(0.02, 0.16, f)) : f < 0.36 ? mix(b, c, smoothstep(0.16, 0.36, f)) : f < 0.56 ? mix(c, d, smoothstep(0.36, 0.56, f)) : mix(d, e, smoothstep(0.56, 0.86, f)); }
void main(){
  float x = gl_FragCoord.x / uDpr; vec2 q = gl_FragCoord.xy / uDpr / uSize;                // place, measured in shapes
  vec2 a = texture(uTex, vUV).rg, m = texture(uMid, vUV).rg, w = texture(uWide, vUV).rg, z = texture(uOld, vUV).rg;      // sharp, soft, softest, and the fading trail
  float s = 0.5 + 0.34 * sin(q.x * 1.25 - uT * 1.05 + 1.4 * sin(q.y * 0.9 + uT * 0.5)) + 0.3 * sin(q.y * 1.5 - q.x * 0.55 + uT * 0.8);   // waves of heat rolling through: crisp in some places, melting in others
  s = clamp(s, 0.0, 1.0);
  s *= 1.0 - 0.85 * smoothstep(0.03, 0.22, texture(uMid, vUV).b);                        // Instagram and Facebook stay crisp, so they can always be told apart
  float f = mix(a.r, m.r, smoothstep(0.0, 0.55, s)); f = mix(f, m.r * 0.45 + w.r * 0.62, smoothstep(0.55, 1.0, s));
  f = max(f, z.r * z.r * 0.26) + w.r * 0.10; float hot = max(a.g, max(m.g, w.g)); vec3 mono, purple;
  if (uLight > 0.5) {                                                                    // light: black core
    mono = ramp(f, vec3(1.0), vec3(0.86), vec3(0.58), vec3(0.24), vec3(0.0));
    purple = ramp(f, vec3(1.0), vec3(0.85, 0.845, 1.0), vec3(0.47, 0.455, 1.0), vec3(0.20, 0.17, 0.86), vec3(0.02, 0.01, 0.10));
  } else {                                                                               // dark: white-hot core
    mono = ramp(f, vec3(0.0), vec3(0.13), vec3(0.40), vec3(0.74), vec3(1.0));
    purple = ramp(f, vec3(0.0), vec3(0.12, 0.10, 0.44), vec3(0.36, 0.34, 1.0), vec3(0.70, 0.69, 1.0), vec3(1.0));
  }
  float edge = smoothstep(0.0, 14.0, gl_FragCoord.y / uDpr) * smoothstep(0.0, 14.0, (uRes.y - gl_FragCoord.y) / uDpr) * smoothstep(0.0, 10.0, x) * smoothstep(0.0, 10.0, uRes.x / uDpr - x);   // glows melt away before the edge of the drawing area
  vec3 c = mix(mono, purple, max(uTone, clamp(hot * 1.6, 0.0, 1.0))) + (hash(gl_FragCoord.xy) - 0.5) * 0.025 * smoothstep(0.0, 0.05, f);
  o = clear(mix(vec3(uLight), c, edge));
}`;
  const PH = { src: prog(POST_VS, HEAT_SRC), blur: prog(POST_VS, HEAT_BLUR), cool: prog(POST_VS, HEAT_COOL), out: prog(POST_VS, HEAT_OUT) };
  let heat = null, heatT = 0;
  function target(w, h) {
    const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k[0], k[1]));
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return { t, f, w, h };
  }
  function heatTargets() {
    if (heat) [].concat(heat.sharp, heat.warm, heat.mid, heat.wide).forEach((x) => { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); });
    const w = Math.max(1, Math.round(S.w)), h = Math.max(1, Math.round(S.tall)), w2 = Math.ceil(w / 2), h2 = Math.ceil(h / 2);
    heat = { sharp: [target(w, h), target(w, h)], warm: [target(w2, h2), target(w2, h2)], mid: [target(w2, h2), target(w2, h2)], wide: [target(w2, h2), target(w2, h2)] };
  }
  function pass(P, to, tex, old, set) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? to.w : canvas.width, to ? to.h : canvas.height); gl.useProgram(P.p);
    if (old) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, old); gl.uniform1i(P.u.uOld, 1); }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(P.u.uTex, 0); set(P.u); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function heatFrame() {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(emptyVAO);
    const a = heat.sharp, w = heat.warm, c = heat.mid, g = heat.wide, light = document.documentElement.getAttribute('data-theme') === 'light', k = S.icon / 88, dt = Math.min(0.05, Math.max(0.001, S.t - heatT)); heatT = S.t;
    pass(PH.src, a[0], rsTex, null, (u) => gl.uniform2f(u.uStep, 0.7 * k / a[0].w, 0));
    pass(PH.blur, a[1], a[0].t, null, (u) => gl.uniform2f(u.uStep, 0, 0.7 * k / a[0].h));
    pass(PH.blur, c[0], a[1].t, null, (u) => gl.uniform2f(u.uStep, 3.4 * k / a[0].w, 0));
    pass(PH.blur, c[1], c[0].t, null, (u) => gl.uniform2f(u.uStep, 0, 3.4 * k / a[0].h));
    pass(PH.blur, g[0], c[1].t, null, (u) => gl.uniform2f(u.uStep, 13 * k / a[0].w, 0));
    pass(PH.blur, g[1], g[0].t, null, (u) => gl.uniform2f(u.uStep, 0, 13 * k / a[0].h));
    pass(PH.cool, w[1], c[1].t, w[0].t, (u) => { gl.uniform2f(u.uStep, 1.5 / w[0].w, 1.5 / w[0].h); gl.uniform1f(u.uKeep, Math.exp(-dt * 1.1)); }); w.reverse();
    pass(PH.out, null, a[1].t, w[0].t, (u) => { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, c[1].t); gl.uniform1i(u.uMid, 2); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, g[1].t); gl.uniform1i(u.uWide, 3); gl.activeTexture(gl.TEXTURE0); gl.uniform2f(u.uRes, canvas.width, canvas.height); gl.uniform1f(u.uDpr, S.dpr); gl.uniform1f(u.uTone, TONE); gl.uniform1f(u.uSize, S.icon * 1.25); gl.uniform1f(u.uT, S.t); gl.uniform1f(u.uLight, light ? 1 : 0); });
  }

  /* =================== camera + drawing =================== */
  let uA = 0, uB = 0;
  function sharpness() {                                            // the heat look is soft, so it needs fewer dots than the dither
    S.dpr = Math.min(window.devicePixelRatio || 1, LOOK === "heat" ? 1.5 : 2, S.fine || 2);
    canvas.width = Math.round(S.w * S.dpr); canvas.height = Math.round(S.tall * S.dpr); makeTargets();
  }
  function resize() {
    S.mobile = window.innerWidth <= 767; S.icon = S.mobile ? 60 : 88;
    S.w = canvas.clientWidth; S.tall = canvas.clientHeight; S.pad = Math.max(0, -canvas.offsetTop); S.h = S.tall - 2 * S.pad;      // pad: how far shapes may be seen past the top and bottom (--hf-spill)
    S.F = (S.h / 2) / Math.tan(S.fov / 2);
    const near = S.F * 0.25, far = S.F * 5;
    uA = -(far + near) / (far - near); uB = -2 * far * near / (far - near);
    sharpness(); heatTargets();
    if (app && app.resize) app.resize();
  }
  function camUniforms(P) {
    gl.uniform3f(P.u.uC, S.w / 2, S.h / 2, S.F);
    gl.uniform2f(P.u.uS, S.F / (S.w / 2), S.F / (S.tall / 2));
    gl.uniform2f(P.u.uAB, uA, uB);
  }
  function begin() {
    if (FX !== "none") gl.bindFramebuffer(gl.FRAMEBUFFER, msFbo);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.depthMask(true); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);
  }
  // soft blob shadow on a plane at depth z
  function shadow(x, y, z, sx, sy, a, ring) {
    if (a < 0.004) return;
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(PS.p); gl.bindVertexArray(emptyVAO); camUniforms(PS);
    gl.uniform3f(PS.u.uP, x, y, z); gl.uniform2f(PS.u.uSz, sx, sy); if (DARK) { gl.uniform3f(PS.u.uCol, 0.38, 0.36, 1.0); a *= 1.3; } else gl.uniform3f(PS.u.uCol, 0.22, 0.22, 0.6);
    if (LOOK === "heat") gl.uniform3f(PS.u.uCol, 0.8, z === -4 ? 0 : 0.8, 0);
    gl.uniform1f(PS.u.uA, a); gl.uniform1f(PS.u.uRing, ring || 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND);
  }
  // o: { kind, x, y, z, q:[w,x,y,z], s (px per model unit), sa:[x,y,z], ss (squash scale), fog, gloss }
  function drawObj(o) {
    const m = MESH[o.kind], col = LOOK === "heat" ? INK : COLOR[o.kind];
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.useProgram(PM.p); gl.bindVertexArray(m.vao); camUniforms(PM);
    const u = PM.u;
    gl.uniform3f(u.uPos, o.x, o.y, o.z);
    gl.uniform4f(u.uQ, o.q[1], o.q[2], o.q[3], o.q[0]);
    gl.uniform1f(u.uScale, o.s);
    const sa = o.sa || [0, 1, 0];
    gl.uniform3f(u.uSqA, sa[0], sa[1], sa[2]); gl.uniform1f(u.uSqS, o.ss || 1);
    gl.uniform3f(u.uCol, col[0], col[1], col[2]);
    gl.uniform3f(u.uCam, S.w / 2, S.h / 2, S.F);
    gl.uniform1f(u.uFog, o.fog || 0); gl.uniform1f(u.uHeat, LOOK === "heat" ? o.hot || 0 : -1); gl.uniform1f(u.uSocial, o.kind === "ig" || o.kind === "fb" ? 1 : 0); gl.uniform1f(u.uGloss, o.gloss == null ? 1 : o.gloss);
    gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
  }
  function project(x, y, z) {
    const k = S.F / (S.F - z);
    return { x: (x - S.w / 2) * k + S.w / 2, y: (y - S.h / 2) * k + S.h / 2, k };
  }
  function place(link, x, y, z, d) {
    const p = project(x, y, z);
    link.style.left = (p.x + canvas.offsetLeft) + "px"; link.style.top = (p.y + canvas.offsetTop + S.pad) + "px";
    link.style.width = d * p.k + "px"; link.style.height = d * p.k + "px";
  }

  /* =================== quaternions [w,x,y,z] =================== */
  const Q = {
    id: () => [1, 0, 0, 0],
    axis(ax, ay, az, a) { const l = Math.hypot(ax, ay, az) || 1, s = Math.sin(a / 2) / l; return [Math.cos(a / 2), ax * s, ay * s, az * s]; },
    mul(a, b) { return [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]]; },
    random() { const u1 = Math.random(), u2 = Math.random() * TAU, u3 = Math.random() * TAU, a = Math.sqrt(1 - u1), b = Math.sqrt(u1); return [b * Math.cos(u3), a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3)]; },
    integrate(q, wx, wy, wz, h) {
      const hw = 0.5 * h, w = q[0], x = q[1], y = q[2], z = q[3];
      q[0] += hw * (-wx * x - wy * y - wz * z); q[1] += hw * (wx * w + wy * z - wz * y);
      q[2] += hw * (wy * w + wz * x - wx * z); q[3] += hw * (wz * w + wx * y - wy * x);
      const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l;
    }
  };

  /* =================== input + loop =================== */
  let app = null, visible = false, running = false, last = 0, entered = false, pmx = 0, pmy = 0, grabbed = false;
  function loc(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top - S.pad }; }
  container.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse") return; const p = loc(e); S.mouse.x = p.x; S.mouse.y = p.y; S.mouse.active = true; });
  container.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !S.mouse.down) S.mouse.active = false; });
  container.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    if (e.target.closest && e.target.closest("a")) return;
    const p = loc(e); S.mouse.x = p.x; S.mouse.y = p.y; S.mouse.active = true; S.mouse.down = true;
    if (app && app.down) app.down(p);
  });
  window.addEventListener("pointerup", (e) => { if (e.pointerType === "mouse" && S.mouse.down) { S.mouse.down = false; if (app && app.up) app.up(); } });
  container.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) return;
    const p = loc(e.touches[0]); S.mouse.x = p.x; S.mouse.y = p.y; S.mouse.active = true; S.mouse.down = true; pmx = p.x; pmy = p.y;
    if (e.target.closest && e.target.closest("a")) return;
    grabbed = !!(app && app.down && app.down(p));
  }, { passive: true });
  container.addEventListener("touchmove", (e) => {
    const p = loc(e.touches[0]); S.mouse.x = p.x; S.mouse.y = p.y;
    if (grabbed && e.cancelable) e.preventDefault();   // only block page scrolling while holding something
  }, { passive: false });
  const touchEnd = () => { const was = S.mouse.down; S.mouse.active = false; S.mouse.down = false; grabbed = false; if (was && app && app.up) app.up(); };
  container.addEventListener("touchend", touchEnd); container.addEventListener("touchcancel", touchEnd);

  let slow = 0, seen = 0;
  function keepUp(gone) {                                           // if the pictures come too slowly for a second or so, draw them a little less finely
    if (gone > 0.5) return; slow += gone; if (++seen < 30) return;
    if (slow / seen > 0.026 && S.dpr > 0.8) { S.fine = Math.max(0.75, S.dpr * 0.75); sharpness(); }
    slow = seen = 0;
  }
  function frame(ts) {
    if (!visible) { running = false; return; }
    const gone = (ts - last) / 1000, dt = Math.max(0.001, Math.min(gone, 0.2)); last = ts; S.t += dt; keepUp(gone);      // slow screens draw fewer pictures but everything still moves at its real speed
    const m = S.mouse;
    if (m.active && dt > 0) { const k = Math.min(1, dt * 12); m.vx += ((m.x - pmx) / dt - m.vx) * k; m.vy += ((m.y - pmy) / dt - m.vy) * k; } else { m.vx *= 0.9; m.vy *= 0.9; }
    pmx = m.x; pmy = m.y;
    begin(); app.frame(dt); endFrame();
    requestAnimationFrame(frame);
  }
  function start(a) {
    app = a; resize(); window.addEventListener("resize", resize);
    const go = (v) => { visible = v; if (!v || running) return; if (!entered) { entered = true; if (app.enter) app.enter(); } running = true; last = performance.now(); requestAnimationFrame(frame); };
    if ("IntersectionObserver" in window) new IntersectionObserver((en) => go(en[0].isIntersecting), { threshold: 0.1 }).observe(container); else go(true);
    
  }

  return { look: (n, t) => { if (n) { LOOK = n; TONE = t || 0; S.fine = 0; sharpness(); } return LOOK; }, gl, S, TAU, ss, elastic, rnd, Q, MESH, begin, shadow, drawObj, project, place, start, igLink, fbLink, INK, BLUE };
})();

/* Shared 3D rigid-body-ish physics for the toy-box and zero-g scenes.
   Each token is a sphere (radius = half the icon) with full 3D spin, friction, jelly squash. */
function Phys3(cfg) {
  const { S, Q } = HF3;
  const P = Object.assign({
    gravity: 1500, restitution: 0.55, friction: 0.35, damping: 0.05, rollDamp: 2.5,
    floor: true, ceil: false, walls: true, D: 120, settle: 1, squash: 0.3, cursorR: 60,
    cursorBounce: 0.7, onHit: null, drift: 0
  }, cfg);
  const SUB = 1 / 240, REST = 22, SLOP = 0.2, CORR = 0.8, MAXV = 2600, SQW = 15;
  const bodies = [];
  let acc = 0;

  function add(kind, r) {
    const b = {
      kind, r, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, q: Q.random(), wx: 0, wy: 0, wz: 0,
      invI: 1 / (0.4 * r * r), sq: 0, sqv: 0, sa: [0, 1, 0], pulse: 0, pulsev: 0, touch: false, held: false,
      popAt: 0, ph: Math.random() * 6.28, social: kind === "ig" || kind === "fb"
    };
    bodies.push(b); return b;
  }

  function hit(b, nx, ny, nz, speed) {
    if (speed < 70 || P.squash <= 0) return;
    const amt = Math.min(1, speed / 1000) * P.squash * SQW;
    if (amt > Math.abs(b.sq) * SQW * 0.5) { b.sq *= 0.3; b.sqv *= 0.3; b.sa = [nx, ny, nz]; b.sqv -= amt; }
    if (P.onHit) P.onHit(b, speed);
  }

  function wall(b, nx, ny, nz) {
    const vn = b.vx * nx + b.vy * ny + b.vz * nz;
    if (vn >= 0) return;
    const e = -vn > REST ? P.restitution : 0, jn = -(1 + e) * vn;
    b.vx += nx * jn; b.vy += ny * jn; b.vz += nz * jn;
    const rx = -nx * b.r, ry = -ny * b.r, rz = -nz * b.r;
    const cx = b.vx + (b.wy * rz - b.wz * ry), cy = b.vy + (b.wz * rx - b.wx * rz), cz = b.vz + (b.wx * ry - b.wy * rx);
    const dn = cx * nx + cy * ny + cz * nz, tx = cx - dn * nx, ty = cy - dn * ny, tz = cz - dn * nz, ts = Math.hypot(tx, ty, tz);
    if (ts > 1e-3) {
      const jt = Math.min(P.friction * jn, ts / (1 + b.invI * b.r * b.r)), jx = -jt * tx / ts, jy = -jt * ty / ts, jz = -jt * tz / ts;
      b.vx += jx; b.vy += jy; b.vz += jz;
      b.wx += b.invI * (ry * jz - rz * jy); b.wy += b.invI * (rz * jx - rx * jz); b.wz += b.invI * (rx * jy - ry * jx);
    }
    hit(b, nx, ny, nz, -vn);
  }

  function step(h, live, extra) {
    const n = bodies.length, m = S.mouse;
    for (let i = 0; i < n; i++) bodies[i].touch = false;
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      if (b.held) { continue; }
      b.vy += P.gravity * h;
      const k = 1 / (1 + P.damping * h); b.vx *= k; b.vy *= k; b.vz *= k;
      if (extra) extra(b, h);
      const sp = Math.hypot(b.vx, b.vy, b.vz); if (sp > MAXV) { const s = MAXV / sp; b.vx *= s; b.vy *= s; b.vz *= s; }
    }
    for (let i = 0; i < n; i++) {
      const b = bodies[i]; if (!b.held) { b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; }
      Q.integrate(b.q, b.wx, b.wy, b.wz, h);
    }
    for (let it = 0; it < 2; it++) {
      for (let i = 0; i < n; i++) {
        const a = bodies[i];
        for (let j = i + 1; j < n; j++) {
          const b = bodies[j], rs = a.r + b.r, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
          if (dx >= rs || dx <= -rs || dy >= rs || dy <= -rs || dz >= rs || dz <= -rs) continue;
          const d2 = dx * dx + dy * dy + dz * dz; if (d2 >= rs * rs) continue;
          let d = Math.sqrt(d2), nx = 1, ny = 0, nz = 0; if (d > 1e-4) { nx = dx / d; ny = dy / d; nz = dz / d; } else d = 0;
          const iA = a.held ? 0 : 1, iB = b.held ? 0 : 1, sum = iA + iB; if (!sum) continue;
          const corr = Math.max(rs - d - SLOP, 0) * CORR / sum;
          a.x -= nx * corr * iA; a.y -= ny * corr * iA; a.z -= nz * corr * iA; b.x += nx * corr * iB; b.y += ny * corr * iB; b.z += nz * corr * iB;
          a.touch = b.touch = true;
          const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz;
          if (vn < 0) {
            const e = -vn > REST ? P.restitution : 0, jn = -(1 + e) * vn / sum;
            a.vx -= jn * nx * iA; a.vy -= jn * ny * iA; a.vz -= jn * nz * iA; b.vx += jn * nx * iB; b.vy += jn * ny * iB; b.vz += jn * nz * iB;
            hit(a, nx, ny, nz, -vn); hit(b, -nx, -ny, -nz, -vn);
            const rax = nx * a.r, ray = ny * a.r, raz = nz * a.r, rbx = -nx * b.r, rby = -ny * b.r, rbz = -nz * b.r;
            const vax = a.vx + (a.wy * raz - a.wz * ray), vay = a.vy + (a.wz * rax - a.wx * raz), vaz = a.vz + (a.wx * ray - a.wy * rax);
            const vbx = b.vx + (b.wy * rbz - b.wz * rby), vby = b.vy + (b.wz * rbx - b.wx * rbz), vbz = b.vz + (b.wx * rby - b.wy * rbx);
            let rx = vbx - vax, ry = vby - vay, rz = vbz - vaz; const rn = rx * nx + ry * ny + rz * nz; rx -= rn * nx; ry -= rn * ny; rz -= rn * nz;
            const ts = Math.hypot(rx, ry, rz);
            if (ts > 1e-3) {
              const eff = sum + a.invI * a.r * a.r * iA + b.invI * b.r * b.r * iB, jt = Math.min(P.friction * jn, ts / eff);
              const jx = -jt * rx / ts, jy = -jt * ry / ts, jz = -jt * rz / ts;
              b.vx += jx * iB; b.vy += jy * iB; b.vz += jz * iB; a.vx -= jx * iA; a.vy -= jy * iA; a.vz -= jz * iA;
              if (iB) { b.wx += b.invI * (rby * jz - rbz * jy); b.wy += b.invI * (rbz * jx - rbx * jz); b.wz += b.invI * (rbx * jy - rby * jx); }
              if (iA) { a.wx -= a.invI * (ray * jz - raz * jy); a.wy -= a.invI * (raz * jx - rax * jz); a.wz -= a.invI * (rax * jy - ray * jx); }
            }
          }
        }
      }
      // the cursor is a solid bumper that you can knock tokens around with
      if (live && m.active && P.cursorR > 0) {
        for (let i = 0; i < n; i++) {
          const b = bodies[i]; if (b.held) continue;
          const dx = b.x - m.x, dy = b.y - m.y, dz = b.z, rs = b.r + P.cursorR, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= rs * rs) continue;
          const d = Math.sqrt(d2) || 0.01, nx = dx / d, ny = dy / d, nz = dz / d;
          b.x = m.x + nx * rs; b.y = m.y + ny * rs; b.z = nz * rs; b.touch = true;
          const rvx = b.vx - m.vx, rvy = b.vy - m.vy, rvz = b.vz, vn = rvx * nx + rvy * ny + rvz * nz;
          if (vn < 0) {
            const jn = -(1 + P.cursorBounce) * vn;
            b.vx += nx * jn; b.vy += ny * jn; b.vz += nz * jn;
            const tx = rvx - vn * nx, ty = rvy - vn * ny, tz = rvz - vn * nz, ts = Math.hypot(tx, ty, tz);
            if (ts > 1e-3) {
              const jt = Math.min(P.friction * jn, ts * 0.7), jx = -jt * tx / ts, jy = -jt * ty / ts, jz = -jt * tz / ts, rx = -nx * b.r, ry = -ny * b.r, rz = -nz * b.r;
              b.vx += jx; b.vy += jy; b.vz += jz;
              b.wx += b.invI * (ry * jz - rz * jy); b.wy += b.invI * (rz * jx - rx * jz); b.wz += b.invI * (rx * jy - ry * jx);
            }
            hit(b, nx, ny, nz, -vn);
          }
        }
      }
      for (let i = 0; i < n; i++) {
        const b = bodies[i]; if (b.held) continue; const r = b.r;
        // the walls follow the view: near shapes look bigger and further out, so they turn back sooner. A little spill at the top and bottom, none at the sides.
        const k = Math.max(1, S.F / (S.F - b.z)), hw = (S.w / 2 - 20) / k, hh = S.h / 2, x0 = S.w / 2 - hw, x1 = S.w / 2 + hw, y0 = hh - (hh + 26) / k, y1 = hh + (hh + 12) / k;
        if (P.floor && b.y + r > y1) { b.y = y1 - r; b.touch = true; wall(b, 0, -1, 0); }
        if (P.ceil && b.y - r < y0) { b.y = y0 + r; wall(b, 0, 1, 0); }
        if (P.walls) {
          if (b.x - r < x0) { b.x = x0 + r; b.touch = true; wall(b, 1, 0, 0); } else if (b.x + r > x1) { b.x = x1 - r; b.touch = true; wall(b, -1, 0, 0); }
        }
        if (b.z > P.D) { b.z = P.D; b.touch = true; wall(b, 0, 0, -1); } else if (b.z < -P.D) { b.z = -P.D; b.touch = true; wall(b, 0, 0, 1); }
      }
    }
    // tokens roll to a stop, then rock back to face you like a weeble
    for (let i = 0; i < n; i++) {
      const b = bodies[i]; if (b.held) continue;
      const kw = 1 / (1 + (b.touch ? P.rollDamp : (P.freeSpin == null ? 0.15 : P.freeSpin)) * h); b.wx *= kw; b.wy *= kw; b.wz *= kw;
      if (P.settle > 0 && b.touch) {
        const sp = Math.hypot(b.vx, b.vy, b.vz), q = b.q, w = q[0], x = q[1], y = q[2], z = q[3];
        const nx = 2 * (x * z + w * y), ny = 2 * (y * z - w * x), nz = 1 - 2 * (x * x + y * y);
        const calm = 1 - Math.min(1, sp / 130), sg = nz >= 0 ? 1 : -1;
        const ex = ny * sg * 1 - 0, ey = -nx * sg, k = P.settle * 38 * calm, c = Math.sqrt(k) * 1.3;
        // torque = n x target(0,0,sg)  ->  (ny*sg, -nx*sg, 0)
        b.wx += (ex * k - b.wx * c * calm) * h; b.wy += (ey * k - b.wy * c * calm) * h;
      }
    }
  }

  function update(dt, live, extra) {
    acc += dt; let guard = 0;
    while (acc >= SUB && guard++ < 12) { step(SUB, live, extra); acc -= SUB; }
    if (acc > SUB * 12) acc = 0;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      b.sqv += (-300 * b.sq - 9 * b.sqv) * dt; b.sq += b.sqv * dt; b.sq = Math.max(-0.38, Math.min(0.32, b.sq));
      b.pulsev += (-260 * b.pulse - 8 * b.pulsev) * dt; b.pulse += b.pulsev * dt;
    }
  }

  function toObj(b, unit, extra) {
    const u = unit / 100, pop = HF3.elastic((S.t - b.popAt) / 0.9);
    return Object.assign({ kind: b.kind, x: b.x, y: b.y, z: b.z, q: b.q, s: u * Math.max(0.001, pop) * (1 + b.pulse), sa: b.sa, ss: 1 + b.sq }, extra);
  }

  return { bodies, add, update, toObj, P };
}

/* ===================== PROTOTYPE 8: Zero-G (real 3D tokens floating in space) ===================== */
(function () {
  const { S, gl, rnd, ss, shadow, drawObj, place, igLink, fbLink, Q, elastic } = HF3;
  const HIT = 1.5;   // clickable area of the social icons, as a multiple of the icon size (bigger = easier to catch)
  const HOVER = "part"; /*@HOVER*/  // wiggle | flip | part
  if (!gl) return;

  /* ---- Settings ----
     tokens        how many smileys / H-logos (desktop / mobile), plus the Instagram + Facebook tokens
     depth         how deep the floating volume is, in token widths. More = more sense of space
     push          hovering shoves tokens aside (cursor bubble strength)
     holdPull      hold the mouse button (or press and hold a finger) to open a black hole
     holdSwirl     how hard the black hole spins everything around
     release       letting go blasts them out. Longer holds = bigger blast
     drift         how lively they float when left alone
     fog           far-away tokens fade towards white (0 = none)                                  */
  const REDUCE = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;   // calm mode: tokens drift to rest instead of floating forever
  const CFG = {
    tokens: { desktop: 26, mobile: 11 },
    depth: 3.4, push: 1, holdPull: 1, holdSwirl: 1, release: 1, drift: REDUCE ? 0 : 1, fog: 0.32,
    squash: 0.25, bounce: 0.9
  };

  let phys, holdAt = 0, hold = null, started = false, spawnT = 0, grab = null;
  const hov = { ig: { on: false, v: 0, t0: 0, off: 0, near: 0 }, fb: { on: false, v: 0, t0: 0, off: 0, near: 0 } };
  [["ig", igLink], ["fb", fbLink]].forEach(([k, el]) => {
    el.addEventListener("mouseenter", () => { if (!hov[k].on) hov[k].t0 = S.t; hov[k].on = true; hov[k].off = 0; if (hov[k].wasOn) return; if (HOVER === "part") partCrowd(k); });
    el.addEventListener("mouseleave", () => { hov[k].off = S.t + 0.3; });   // short grace period so slipping off the edge does not drop it
  });
  const social = (k) => phys.bodies.find((b) => b.kind === k);
  function partCrowd(k) { // the crowd gets a shove so there is room around the icon
    const t = social(k); if (!t) return;
    phys.bodies.forEach((b) => { if (b === t) return; const dx = b.x - t.x, dy = b.y - t.y, dz = b.z - t.z, d = Math.hypot(dx, dy, dz) || 1, f = Math.max(0, 1 - d / 330); b.vx += dx / d * 700 * f; b.vy += dy / d * 700 * f; b.vz += dz / d * 300 * f; b.pulsev += 2 * f; });
  }

  function create() {
    const icon = S.icon, n = S.mobile ? CFG.tokens.mobile : CFG.tokens.desktop;
    phys = Phys3({
      gravity: 0, restitution: CFG.bounce, friction: 0.2, squash: CFG.squash, settle: 0, damping: REDUCE ? 3 : 0.18, rollDamp: REDUCE ? 2.5 : 0, freeSpin: REDUCE ? 3 : 0.15,
      D: icon * CFG.depth * 0.5, cursorR: 0, floor: true, ceil: true, walls: true
    });
    const kinds = ["ig", "fb"];
    for (let i = 0; i < n; i++) kinds.push(i % 3 === 0 ? "h" : "smile");
    kinds.sort(() => Math.random() - 0.5);
    kinds.forEach((k, i) => {
      const b = phys.add(k, icon * 0.5);
      for (let t = 0; t < 40; t++) {
        if (b.social) { b.x = rnd(S.w * 0.3, S.w * 0.7); b.y = rnd(S.h * 0.3, S.h * 0.7); b.z = rnd(-phys.P.D * 0.3, phys.P.D * 0.3); }   // social icons start near the middle
        else { b.x = rnd(b.r, S.w - b.r); b.y = rnd(b.r, S.h - b.r); b.z = rnd(-phys.P.D + b.r, phys.P.D - b.r); }
        if (phys.bodies.every((o) => o === b || Math.hypot(o.x - b.x, o.y - b.y, o.z - b.z) > o.r + b.r)) break;
      }
      const sp = rnd(15, 45) * CFG.drift, a = rnd(0, 6.28), e = rnd(-1, 1);
      b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp; b.vz = e * sp * 0.6;
      b.wx = rnd(-0.9, 0.9); b.wy = rnd(-0.9, 0.9); b.wz = rnd(-0.6, 0.6);
      b.popAt = S.t + 0.2 + i * 0.045;
    });
    started = false;
  }
  function resize() { create(); }

  function extra(b, h) {
    const m = S.mouse, D = phys.P.D;
    // a little brownian nudge so nothing ever stops
    b.vx += rnd(-1, 1) * 40 * CFG.drift * h; b.vy += rnd(-1, 1) * 40 * CFG.drift * h; b.vz += rnd(-1, 1) * 30 * CFG.drift * h;
    const sp = Math.hypot(b.vx, b.vy, b.vz);
    if (sp < 14 * CFG.drift) { const k = 1 + h * 2; b.vx *= k; b.vy *= k; b.vz *= k; }
    if (HOVER === "part" && !b.social) {
      ["ig", "fb"].forEach((k) => { if (!hov[k].on) return; const t = social(k), ex = b.x - t.x, ey = b.y - t.y, ez = b.z - t.z, ed = Math.hypot(ex, ey, ez) || 1, R = b.r * 3.1; if (ed < R) { const f = 1 - ed / R; b.vx += ex / ed * 2200 * f * h; b.vy += ey / ed * 2200 * f * h; b.vz += ez / ed * 900 * f * h; } });
    }
    if (grab && grab === b) {
      // being dragged: spring toward the finger/cursor, come forward to the focal plane, keep spinning freely
      const k = Math.min(1, h * 70);
      b.vx += ((m.x - b.x) * 22 - b.vx) * k; b.vy += ((m.y - b.y) * 22 - b.vy) * k; b.vz += ((0 - b.z) * 10 - b.vz) * k;
      b.wx *= 1 - 2 * h; b.wy *= 1 - 2 * h; b.wz *= 1 - 2 * h;
      return;
    }
    if (b.social && !(grab === b) && !b.held) {
      // keep the social icons out of the edges: a soft push back toward the middle band, and toward the front so they stay clear of the fog
      const ex = (b.x - S.w / 2) / (S.w / 2), ey = (b.y - S.h / 2) / (S.h / 2), fx = Math.max(0, Math.abs(ex) - 0.45), fy = Math.max(0, Math.abs(ey) - 0.4);
      // and turn them back to face the viewer, the right way up, with a little sway
      const g = b.q[0] < 0 ? -1 : 1, sway = b.kind === "ig" ? 0 : 2;
      b.wx += ((Math.sin(S.t * 0.7 + sway) * 0.22 - 2 * g * b.q[1]) * 7 - b.wx * 3) * h; b.wy += ((Math.sin(S.t * 0.55 + sway * 2) * 0.35 - 2 * g * b.q[2]) * 7 - b.wy * 3) * h; b.wz += ((Math.sin(S.t * 0.4 + sway) * 0.18 - 2 * g * b.q[3]) * 7 - b.wz * 3) * h;
      b.vx -= Math.sign(ex) * fx * 1400 * h; b.vy -= Math.sign(ey) * fy * 1400 * h; b.vz += (D * 0.6 - b.z) * 2 * h;
    }
    if (b.social && m.active && !hold) {
      const ax = m.x - b.x, ay = m.y - b.y, ad = Math.hypot(ax, ay), R = 230;
      if (ad < R) {
        const f = 1 - ad / R, k = 1 / (1 + 7 * f * f * h * 60 * 0.0166 * 60);
        b.vx *= k; b.vy *= k; b.vz *= k;                                         // ease to a stop as you approach
        const pull = 260 * f * Math.min(1, ad / 40);                             // gentle magnet that settles right under the cursor
        b.vx += (ax / (ad || 1)) * pull * h; b.vy += (ay / (ad || 1)) * pull * h;
        b.wx *= 1 - 3 * f * h; b.wy *= 1 - 3 * f * h; b.wz *= 1 - 3 * f * h;
      }
      return;                                                                    // the cursor bubble never shoves the social icons away
    }
    if (!m.active) return;
    const dx = b.x - m.x, dy = b.y - m.y, dz = b.z - 0, d = Math.hypot(dx, dy, dz) || 1;
    if (hold) {
      // black hole: pull in, swirl around the view axis, squash toward the middle depth
      const f = Math.exp(-d / 380), t = Math.min(1, (S.t - holdAt) / 0.5);
      const pull = (900 + 900 * t) * CFG.holdPull * f, sw = 1100 * CFG.holdSwirl * f;
      b.vx += (-dx / d) * pull * h + (-dy / d) * sw * h; b.vy += (-dy / d) * pull * h + (dx / d) * sw * h; b.vz += (-dz / d) * pull * 0.6 * h;
      b.wz += (dx / d) * 0; b.wx += 8 * f * h; b.wy += 6 * f * h;
      const k = 1 / (1 + 1.6 * f * h); b.vx *= k; b.vy *= k; b.vz *= k;     // gather rather than fly past
    } else {
      const R = 170 + b.r; if (d < R) { const f = (1 - d / R); const push = 3200 * f * f * CFG.push; b.vx += (dx / d) * push * h; b.vy += (dy / d) * push * h; b.vz += (dz / d) * push * 0.5 * h; b.wx += (dy / d) * 14 * f * h; b.wy -= (dx / d) * 14 * f * h; }
    }
  }

  function blast(p, power) {
    phys.bodies.forEach((b) => {
      const dx = b.x - p.x, dy = b.y - p.y, dz = b.z, d = Math.hypot(dx, dy, dz) || 1, f = Math.max(0.12, 1 - d / 700) * power;
      b.vx += (dx / d) * 1500 * f; b.vy += (dy / d) * 1500 * f; b.vz += (dz / d + rnd(-0.5, 0.5)) * 1000 * f;
      b.wx += rnd(-12, 12) * f; b.wy += rnd(-12, 12) * f; b.wz += rnd(-8, 8) * f; b.pulsev += 3 * f;
    });
  }

  HF3.start({
    resize,
    down(p) {
      // try to pick up the nearest smiley / H under the finger or cursor (front-most wins); empty space opens the black hole
      let best = null, bz = -1e9;
      phys.bodies.forEach((b) => {
        if (b.social) return;
        const q = HF3.project(b.x, b.y, b.z), rr = b.r * q.k * 1.15 + 14;
        if (Math.hypot(p.x - q.x, p.y - q.y) < rr && b.z > bz) { best = b; bz = b.z; }
      });
      if (best) { grab = best; best.pulsev += 2; best.sqv = 0; return true; }
      hold = { x: p.x, y: p.y }; holdAt = S.t; return false;
    },
    up() {
      if (grab) {   // throw it with the speed of the swipe
        const m = S.mouse, sp = Math.hypot(m.vx, m.vy), cap = 2200, k = sp > cap ? cap / sp : 1;
        grab.vx = m.vx * k * 1.1; grab.vy = m.vy * k * 1.1; grab.vz = 0;
        grab.wx += -m.vy * k * 0.01; grab.wy += m.vx * k * 0.01; grab = null; return;
      }
      if (!hold) return;
      const t = Math.min(1.6, S.t - holdAt), power = (0.35 + t * 1.1) * CFG.release;
      blast({ x: S.mouse.x, y: S.mouse.y }, power); hold = null;
    },
    enter() { started = true; },
    frame(dt) {
      ["ig", "fb"].forEach((k) => {
        const h = hov[k], b = social(k); if (!b) return;
        if (h.on && h.off && S.t > h.off) { h.on = false; h.off = 0; }
        const nd = S.mouse.active ? Math.hypot(S.mouse.x - b.x, S.mouse.y - b.y) : 999; h.near += ((nd < 200 ? 1 - nd / 200 : 0) - h.near) * Math.min(1, dt * 8);
        h.v += ((h.on ? 1 : 0) - h.v) * Math.min(1, dt * (h.on ? 9 : 5));
        if (h.on) { b.held = true; b.wx *= 0.85; b.wy *= 0.85; b.wz *= 0.85; b.vx = b.vy = b.vz = 0; b.z += (phys.P.D * 0.5 - b.z) * Math.min(1, dt * 7); }
        else if (b.held) { b.held = false; b.vx += rnd(-30, 30); b.vy += rnd(-30, 30); b.wx = rnd(-1.2, 1.2); b.wy = rnd(-1.2, 1.2); }
      });
      if (started) for (let n = Math.ceil(dt * 30), i = 0; i < n; i++) phys.update(dt / n, false, extra);
      const D = phys.P.D, unit = S.icon, order = phys.bodies.slice().sort((a, b) => a.z - b.z);
      // a faint glow where the black hole sits
      if (hold && S.mouse.active) { const g = Math.min(1, (S.t - holdAt) / 0.4); shadow(S.mouse.x, S.mouse.y, -4, 90 * g + 20, 90 * g + 20, 0.5 * g); }
      if (HF3.look() !== "heat") order.forEach((b) => {
        const gap = b.z + D, sc = 1 + gap / 500;
        shadow(b.x + gap * 0.2, b.y + gap * 0.28, -D - 10, b.r * 1.1 * sc, b.r * 1.1 * sc, 0.14 * Math.exp(-gap / 600));
      });
      order.forEach((b) => {
        const h = b.social ? hov[b.kind] : null, v = h ? h.v : 0;
        const o = phys.toObj(b, unit, { fog: CFG.fog * ss(-D * 0.1, D, -b.z) * (1 - v) });
        if (h && !h.on) o.s *= 1 + 0.12 * h.near;                              // icons swell a little as the cursor nears
        if (v > 0.003) {
          const t = S.t - h.t0, pop = h.on ? Math.max(0.0, elastic(t / 0.75)) : v;
          o.s *= 1 + 0.4 * pop;
          // face the camera, leaning a little towards the cursor
          const ax = Math.max(-0.5, Math.min(0.5, (S.mouse.y - b.y) * 0.004)), ay = Math.max(-0.5, Math.min(0.5, (S.mouse.x - b.x) * -0.004));
          let qt = Q.mul(Q.axis(1, 0, 0, ax), Q.axis(0, 1, 0, ay));
          if (HOVER === "wiggle") { qt = Q.mul(Q.axis(0, 0, 1, Math.sin(t * 9) * 0.2 * Math.exp(-t * 0.25)), qt); o.ss *= 1 + 0.07 * Math.sin(t * 11) * v; o.sa = [0, 1, 0]; }
          if (HOVER === "flip") qt = Q.mul(Q.axis(0, 1, 0, t * 4.4), qt);
          if (HOVER === "part") { o.y -= Math.abs(Math.sin(t * 6.5)) * 20 * v; qt = Q.mul(Q.axis(0, 0, 1, Math.sin(t * 6.5) * 0.12), qt); }
          // blend from the tumbling orientation to the target one
          const q0 = o.q, dot = q0[0] * qt[0] + q0[1] * qt[1] + q0[2] * qt[2] + q0[3] * qt[3], sg = dot < 0 ? -1 : 1;
          const qq = [0, 1, 2, 3].map((i) => q0[i] * (1 - v) + qt[i] * sg * v), ql = Math.hypot(qq[0], qq[1], qq[2], qq[3]);
          o.q = qq.map((c) => c / ql);
          // glow + effects behind the token
          if (HOVER === "part") {
            for (let r = 0; r < 3; r++) { const ph = ((t * 0.9 + r / 3) % 1); shadow(b.x, b.y, b.z - 10, b.r * (1.1 + 2.6 * ph) / 0.9, b.r * (1.1 + 2.6 * ph) / 0.9, 0.9 * (1 - ph) * v, 0.9); }
          } else {
            shadow(b.x, b.y, b.z - 12, b.r * 2.1, b.r * 2.1, (0.55 + 0.15 * Math.sin(t * 6)) * v);
          }
        }
        o.hot = v; drawObj(o);
      });
      const a = phys.bodies.find((b) => b.kind === "ig"), f = phys.bodies.find((b) => b.kind === "fb");
      if (a) place(igLink, a.x, a.y, a.z, S.icon * HIT); if (f) place(fbLink, f.x, f.y, f.z, S.icon * HIT);
    }
  });
})();
