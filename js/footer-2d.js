(function () {
  const CONFIG = {
    instagramUrl: "https://www.instagram.com/hoffmandesign_/",
    facebookUrl: "https://www.facebook.com/andyhoffmandesign/",
    socialColor: "#625EFF",
    smileyColor: "#000000",
    hLogoColor: "#000000",
    desktop: { totalFloaters: 38, iconSize: 62 },   // 30% smaller (21 Dec; was 88)
    mobile: { totalFloaters: 16, iconSize: 42 },    // 30% smaller (21 Dec; was 60)

    /* ---- Physics (same parameter names as ReactDrops' ShapePhysics) ----
       gravity            px/s². Absolute, not a multiplier: 10 = almost weightless, ~1600 = a normal fall
       wind               px/s² sideways push (negative = left)
       restitution        bounciness, 0 – 0.95
       friction           grip between shapes / floor, 0 – 1
       damping            air resistance, 0 – 5
       spin               how much shapes tumble as they first drop, 0 – 4
       sizeVariation      0 = all shapes the same size, 0.15 = ±15%
       followCursor       some shapes drift toward the pointer and gather around it
       cursorFollowRatio  share of shapes that follow, 0 – 1 (0.4 = 40%)
       followAccel        how hard followers are pulled toward the pointer (px/s²)
       followDrag         how quickly followers slow down near the pointer
       draggable          grab and throw shapes with the mouse (desktop)
       startSettled       start as a pile on the floor (the demo does), then switch to the gravity above
       settleGravity      gravity used only to build that starting pile
       selfRight          resting shapes settle upright; fades out as gravity gets low        */
    physics: {
      gravity: -5,
      wind: 0,
      restitution: 0.42,
      friction: 0.45,
      damping: 0,
      spin: 1,
      sizeVariation: 0,
      followCursor: true,
      cursorFollowRatio: 0.4,
      followAccel: 500,
      followDrag: 1.5,
      draggable: true,
      startSettled: true,
      settleGravity: 1600,
      selfRight: 1.5
    }
  };

  function inkColour() {
    return document.documentElement.getAttribute("data-theme") === "dark" ? "#FFFFFF" : "#000000";
  }
  function svgs(ink) {
    return {
      hLogo: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="none" stroke="${ink}" stroke-width="9"/><path d="M35 29 V71 M65 29 V71 M35 50 H65" stroke="${ink}" stroke-width="9.5" stroke-linecap="square"/></svg>`,
      smiley: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="none" stroke="${ink}" stroke-width="9"/><circle cx="35" cy="40" r="6.5" fill="${ink}"/><circle cx="65" cy="40" r="6.5" fill="${ink}"/><path d="M31 60 Q50 78 69 60" fill="none" stroke="${ink}" stroke-width="9" stroke-linecap="butt"/></svg>`,
      instagram: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="22" fill="none" stroke="${CONFIG.socialColor}" stroke-width="9"/><circle cx="50" cy="50" r="20" fill="none" stroke="${CONFIG.socialColor}" stroke-width="9"/><circle cx="74" cy="26" r="5.5" fill="${CONFIG.socialColor}"/></svg>`,
      facebook: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="${CONFIG.socialColor}" d="M50 4C24.6 4 4 24.6 4 50c0 22.8 16.6 41.7 38.4 45.4V63.3H31v-13.3h11.4V39.8c0-11.3 6.7-17.5 17-17.5 4.9 0 10.1.9 10.1.9v11.1h-5.7c-5.6 0-7.3 3.5-7.3 7v8.7h12.5l-2 13.3H56.5v32.1C78.3 91.7 95 72.8 95 50 95 24.6 74.4 4 50 4z"/></svg>`
    };
  }

  const images = {};
  let started = false;
  function loadImages(onDone) {
    const set = svgs(inkColour()), keys = Object.keys(set);
    let n = 0;
    keys.forEach((key) => {
      const img = new Image();
      img.onload = () => { images[key] = img; if (++n === keys.length) onDone(); };
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(set[key]);
    });
  }
  loadImages(() => { started = true; init(); });
  // dark/light switch: redraw the floating icons in the new ink colour
  document.addEventListener("themechange", () => loadImages(() => { if (started) draw(); }));

  const container = document.getElementById("hoffman-footer");
  const canvas = document.getElementById("hoffman-footer-canvas");
  const ctx = canvas.getContext("2d");
  const igLink = document.getElementById("social-link-ig");
  const fbLink = document.getElementById("social-link-fb");
  igLink.href = CONFIG.instagramUrl;
  fbLink.href = CONFIG.facebookUrl;

  const P = CONFIG.physics;
  const SUBSTEP = 1 / 240;     // fixed physics step, so it behaves the same at any frame rate
  const MAX_FRAME = 1 / 30;
  const REST_SPEED = 20;       // impacts slower than this (px/s) don't bounce, so piles settle
  const SLOP = 0.2, CORRECT = 0.8;
  const DRAG_K = 160, DRAG_C = 22;
  const MAX_SPEED = 2000;

  let width, height, dpr, activeSettings;
  let bodies = [];
  let mouse = { x: -9999, y: -9999, active: false };
  let drag = null;
  let visible = false, running = false, last = 0, acc = 0;

  function getSettings() { return window.innerWidth <= 767 ? CONFIG.mobile : CONFIG.desktop; }

  function resize() {
    const prevMobile = activeSettings === CONFIG.mobile;
    activeSettings = getSettings();
    const isNowMobile = activeSettings === CONFIG.mobile;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    [igLink, fbLink].forEach((l) => {
      l.style.width = activeSettings.iconSize + "px";
      l.style.height = activeSettings.iconSize + "px";
    });
    if (bodies.length === 0 || prevMobile !== isNowMobile) createBodies();
    draw();
  }

  function createBodies() {
    const base = activeSettings.iconSize;
    const refR = base * 0.49;
    function make(type, isSocial) {
      const size = base * (1 + (Math.random() * 2 - 1) * P.sizeVariation);
      const r = size * 0.49;
      const m = (r * r) / (refR * refR);
      return {
        type, isSocial, size, r,
        x: 0, y: 0, vx: 0, vy: 0,
        angle: (Math.random() - 0.5) * 0.5,
        omega: (Math.random() - 0.5) * 1.2 * P.spin,
        invMass: 1 / m,
        invI: 1 / (0.5 * m * r * r),
        hovered: false, frozen: false, touch: false, follower: false,
        // the Instagram icon is a rounded square, so it bumps and rests as one:
        // k = half-width of its straight sides, rc = corner radius (matches the drawn outline)
        box: type === "instagram", k: size * 0.2, rc: size * 0.265
      };
    }
    const list = [make("instagram", true), make("facebook", true)];
    for (let i = 0; i < activeSettings.totalFloaters; i++) {
      list.push(make(i % 2 === 0 ? "smiley" : "hLogo", false));
    }
    // Scatter through the upper part of the zone without overlapping, then let gravity do the rest
    const placed = [];
    list.forEach((b) => {
      for (let t = 0; t < 60; t++) {
        b.x = b.r + Math.random() * Math.max(1, width - 2 * b.r);
        b.y = b.r + Math.random() * Math.max(1, height * 0.8 - b.r);
        if (placed.every((o) => Math.hypot(o.x - b.x, o.y - b.y) > (o.r + b.r) * 1.02)) break;
      }
      placed.push(b);
    });

    // a share of the shapes (never the social icons) will follow the cursor
    const movable = list.filter((b) => !b.isSocial);
    const nFollow = Math.round(movable.length * P.cursorFollowRatio);
    movable.slice().sort(() => Math.random() - 0.5).slice(0, nFollow).forEach((b) => { b.follower = true; });

    bodies = list;
    if (P.startSettled) settle();
  }

  // Drop everything under strong gravity off-screen so the footer starts as a resting pile
  function settle() {
    for (let i = 0; i < 240 * 4; i++) step(SUBSTEP, P.settleGravity, 0.4, false);
    bodies.forEach((b) => { b.vx = b.vy = b.omega = 0; b.touch = false; });
  }

  [igLink, fbLink].forEach((link, idx) => {
    // A hovered social icon holds still so it's easy to click
    link.addEventListener("mouseenter", () => { const b = bodies[idx]; if (b) { b.hovered = true; b.frozen = true; } });
    link.addEventListener("mouseleave", () => { const b = bodies[idx]; if (b) { b.hovered = false; b.frozen = false; } });
  });

  /* ---------------- physics ---------------- */

  function wrapAngle(a) {
    a = a % (Math.PI * 2);
    if (a > Math.PI) a -= Math.PI * 2;
    if (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // how far a shape reaches from its centre along the x or y axis (a tilted square reaches further)
  function reach(b) {
    if (!b.box) return b.r;
    return b.k * (Math.abs(Math.cos(b.angle)) + Math.abs(Math.sin(b.angle))) + b.rc;
  }
  function outer(b) { return b.box ? b.k * Math.SQRT2 + b.rc : b.r; }

  // contact between two shapes: normal (from a to b), overlap depth, and each one's lever arm, or null
  function contact(a, b) {
    if (!a.box && !b.box) {
      const dx = b.x - a.x, dy = b.y - a.y, rs = a.r + b.r, d2 = dx * dx + dy * dy;
      if (d2 >= rs * rs) return null;
      let d = Math.sqrt(d2), nx = 1, ny = 0;
      if (d > 1e-4) { nx = dx / d; ny = dy / d; } else { d = 0; }
      return { nx, ny, depth: rs - d, la: a.r, lb: b.r };
    }
    if (a.box && b.box) return null;   // only one square, never two
    const flip = !a.box, sq = flip ? b : a, c = flip ? a : b;
    const cs = Math.cos(sq.angle), sn = Math.sin(sq.angle);
    const wx = c.x - sq.x, wy = c.y - sq.y;
    const lx = wx * cs + wy * sn, ly = -wx * sn + wy * cs;          // circle centre in the square's own frame
    const qx = Math.max(-sq.k, Math.min(sq.k, lx)), qy = Math.max(-sq.k, Math.min(sq.k, ly));
    let ex = lx - qx, ey = ly - qy, d = Math.hypot(ex, ey);
    const rs = sq.rc + c.r;
    if (d >= rs) return null;
    if (d > 1e-4) { ex /= d; ey /= d; } else { const ax = Math.abs(lx) > Math.abs(ly); ex = ax ? Math.sign(lx) || 1 : 0; ey = ax ? 0 : Math.sign(ly) || 1; d = 0; }
    let nx = ex * cs - ey * sn, ny = ex * sn + ey * cs;              // back to the page's frame, square → circle
    if (flip) { nx = -nx; ny = -ny; }
    const arm = Math.hypot(qx, qy) + sq.rc;
    return { nx, ny, depth: rs - d, la: flip ? c.r : arm, lb: flip ? arm : c.r };
  }

  // g = gravity for this run, extraDamp = extra air resistance, live = pointer input on/off
  function step(h, g, extraDamp, live) {
    const n = bodies.length;
    for (let i = 0; i < n; i++) bodies[i].touch = false;

    // forces
    const damping = P.damping + extraDamp;
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      if (b.frozen) { b.vx = b.vy = b.omega = 0; continue; }
      b.vy += g * h;
      b.vx += P.wind * h;
      if (damping > 0) {
        const k = 1 / (1 + damping * h);
        b.vx *= k; b.vy *= k;
        b.omega *= 1 / (1 + damping * 1.3 * h);
      }
      // followers are pulled toward the pointer and slow down as they gather around it
      if (live && P.followCursor && mouse.active && b.follower && !(drag && drag.body === b)) {
        const tx = Math.max(0, Math.min(width, mouse.x)), ty = Math.max(0, Math.min(height, mouse.y));
        const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
        if (d > 1) {
          const pull = P.followAccel * Math.min(1, d / 120) * h;
          b.vx += (dx / d) * pull;
          b.vy += (dy / d) * pull;
        }
        const k = 1 / (1 + P.followDrag * h);
        b.vx *= k; b.vy *= k;
      }
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > MAX_SPEED) { b.vx *= MAX_SPEED / sp; b.vy *= MAX_SPEED / sp; }
    }

    // soft spring pulling a grabbed shape toward the cursor
    if (live && drag) {
      const b = drag.body;
      const tx = mouse.x - drag.ox, ty = mouse.y - drag.oy;
      b.vx += ((tx - b.x) * DRAG_K - b.vx * DRAG_C) * h;
      b.vy += ((ty - b.y) * DRAG_K - b.vy * DRAG_C) * h;
    }

    // integrate
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      if (b.frozen) continue;
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.angle += b.omega * h;
    }

    // collisions: shape vs shape, then shape vs walls
    for (let it = 0; it < 2; it++) {
      for (let i = 0; i < n; i++) {
        const a = bodies[i];
        for (let j = i + 1; j < n; j++) {
          const b = bodies[j];
          const dx = b.x - a.x, dy = b.y - a.y, rs = outer(a) + outer(b);
          if (dx >= rs || dx <= -rs || dy >= rs || dy <= -rs) continue;
          const ct = contact(a, b);
          if (!ct) continue;
          const nx = ct.nx, ny = ct.ny, la = ct.la, lb = ct.lb;
          const iA = a.frozen ? 0 : a.invMass, iB = b.frozen ? 0 : b.invMass;
          const sum = iA + iB;
          if (sum === 0) continue;

          const corr = Math.max(ct.depth - SLOP, 0) * CORRECT / sum;
          a.x -= nx * corr * iA; a.y -= ny * corr * iA;
          b.x += nx * corr * iB; b.y += ny * corr * iB;
          a.touch = b.touch = true;

          const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (vn < 0) {
            const e = -vn > REST_SPEED ? P.restitution : 0;
            const jn = -(1 + e) * vn / sum;
            a.vx -= jn * nx * iA; a.vy -= jn * ny * iA;
            b.vx += jn * nx * iB; b.vy += jn * ny * iB;

            // friction along the contact, which also makes touching shapes roll against each other
            const tx = -ny, ty = nx;
            const iIa = a.frozen ? 0 : a.invI, iIb = b.frozen ? 0 : b.invI;
            const vt = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty - b.omega * lb - a.omega * la;
            const eff = sum + la * la * iIa + lb * lb * iIb;
            const maxF = P.friction * jn;
            const jt = Math.max(-maxF, Math.min(maxF, -vt / eff));
            a.vx -= jt * tx * iA; a.vy -= jt * ty * iA;
            b.vx += jt * tx * iB; b.vy += jt * ty * iB;
            a.omega -= la * jt * iIa;
            b.omega -= lb * jt * iIb;
          }
        }
      }

      for (let i = 0; i < n; i++) {
        const b = bodies[i];
        if (b.frozen) continue;
        const r = reach(b);
        if (b.y + r > height) {
          b.y = height - r; b.touch = true;
          if (b.vy > 0) {
            const e = b.vy > REST_SPEED ? P.restitution : 0;
            const jn = (1 + e) * b.vy / b.invMass;
            b.vy = -e * b.vy;
            const vt = b.vx - b.omega * r;
            const eff = b.invMass + r * r * b.invI;
            const maxF = P.friction * jn;
            const jt = Math.max(-maxF, Math.min(maxF, -vt / eff));
            b.vx += jt * b.invMass;
            b.omega -= r * jt * b.invI;
          }
        }
        if (b.y - r < 0) {
          b.y = r;
          if (b.vy < 0) b.vy = (-b.vy > REST_SPEED) ? -b.vy * P.restitution : 0;
        }
        if (b.x - r < 0) {
          b.x = r; b.touch = true;
          if (b.vx < 0) b.vx = (-b.vx > REST_SPEED) ? -b.vx * P.restitution : 0;
        } else if (b.x + r > width) {
          b.x = width - r; b.touch = true;
          if (b.vx > 0) b.vx = (b.vx > REST_SPEED) ? -b.vx * P.restitution : 0;
        }
      }
    }

    // resting shapes ease back to upright (only when gravity is strong enough to "rest" them,
    // so in the floaty low-gravity mode shapes keep whatever angle they tumbled to)
    const selfRight = P.selfRight * Math.min(1, g / 400);
    if (selfRight > 0) {
      const k = selfRight * 4, c = 1.8 * Math.sqrt(k);
      for (let i = 0; i < n; i++) {
        const b = bodies[i];
        if (!b.touch || b.frozen || (drag && drag.body === b)) continue;
        b.omega += (-wrapAngle(b.angle) * k - b.omega * c) * h;
      }
    }
  }

  /* ---------------- drawing & loop ---------------- */

  function draw() {
    ctx.clearRect(0, 0, width, height);
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i];
      const scale = b.hovered ? 1.18 : 1;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      ctx.scale(scale, scale);
      ctx.drawImage(images[b.type], -b.size / 2, -b.size / 2, b.size, b.size);
      ctx.restore();
    }
    if (bodies[0]) { igLink.style.left = bodies[0].x + "px"; igLink.style.top = bodies[0].y + "px"; }
    if (bodies[1]) { fbLink.style.left = bodies[1].x + "px"; fbLink.style.top = bodies[1].y + "px"; }
  }

  /* Once the pile has come to rest and nobody is touching it, the simulation sleeps (nothing is
     worked out or redrawn) until the pointer or a finger comes near it again. */
  let still = 0, snap = null;
  function frame(ts) {
    if (!visible) { running = false; return; }
    const dt = Math.min((ts - last) / 1000, MAX_FRAME);
    acc += dt;
    last = ts;
    while (acc >= SUBSTEP) { step(SUBSTEP, P.gravity, 0, true); acc -= SUBSTEP; }
    draw();
    // calm = nothing has drifted more than half a pixel (or a hair of a turn) since the calm began
    let calm = !drag && !mouse.active;
    if (calm && !snap) { snap = bodies.map((b) => [b.x, b.y, b.angle]); still = 0; }
    for (let i = 0; calm && i < bodies.length; i++) {
      const b = bodies[i], s0 = snap[i];
      if (!s0 || Math.abs(b.x - s0[0]) > 0.5 || Math.abs(b.y - s0[1]) > 0.5 || Math.abs(b.angle - s0[2]) > 0.01) calm = false;
    }
    if (!calm) { snap = null; still = 0; }
    else still += dt;
    if (still > 1.5) { running = false; still = 0; snap = null; return; }
    requestAnimationFrame(frame);
  }
  const nudge = () => { if (visible) start(); };
  ["pointermove", "pointerdown", "touchstart"].forEach((t) => container.addEventListener(t, nudge, { passive: true }));

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    acc = 0;
    requestAnimationFrame(frame);
  }

  /* ---------------- input ---------------- */

  function toLocal(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  function pick(x, y) {
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (b.isSocial) continue; // social icons stay clickable links, not draggable
      if (Math.hypot(b.x - x, b.y - y) <= b.r * 1.05) return b;
    }
    return null;
  }

  /* Drag & fling: mouse (pointer events) and touch (touch events, so we can stop the page
     scrolling only when a finger lands on a shape; anywhere else the page scrolls as normal) */
  let touchDragging = false;

  function startDrag(b, p) {
    drag = { body: b, ox: p.x - b.x, oy: p.y - b.y, hist: [{ x: p.x, y: p.y, t: performance.now() }] };
  }
  function trackDrag(p) {
    if (!drag) return;
    const h = drag.hist;
    h.push({ x: p.x, y: p.y, t: performance.now() });
    if (h.length > 8) h.shift();
  }
  function releaseDrag() {
    if (!drag) return;
    const b = drag.body, h = drag.hist, now = performance.now();
    const newest = h[h.length - 1];
    // fling: hand the shape the speed the finger/mouse had just before letting go
    if (now - newest.t < 90) {
      let oldest = newest;
      for (let i = h.length - 2; i >= 0; i--) { if (newest.t - h[i].t <= 100) oldest = h[i]; else break; }
      const dt = (newest.t - oldest.t) / 1000;
      if (dt > 0.008) {
        let vx = (newest.x - oldest.x) / dt, vy = (newest.y - oldest.y) / dt;
        const sp = Math.hypot(vx, vy);
        if (sp > MAX_SPEED) { vx *= MAX_SPEED / sp; vy *= MAX_SPEED / sp; }
        b.vx = vx; b.vy = vy;
      }
    }
    drag = null;
    touchDragging = false;
    container.style.cursor = "";
  }

  container.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const p = toLocal(e);
    mouse.x = p.x; mouse.y = p.y; mouse.active = true;
    if (!drag) container.style.cursor = (P.draggable && pick(p.x, p.y)) ? "grab" : "";
  });
  container.addEventListener("pointerdown", (e) => {
    if (!P.draggable || e.pointerType !== "mouse" || e.button !== 0) return;
    if (e.target.closest && e.target.closest("a")) return;
    const p = toLocal(e);
    const b = pick(p.x, p.y);
    if (b) {
      startDrag(b, p);
      container.style.cursor = "grabbing";
      e.preventDefault();
    }
  });
  window.addEventListener("pointermove", (e) => {
    if (drag && e.pointerType === "mouse") { const p = toLocal(e); mouse.x = p.x; mouse.y = p.y; trackDrag(p); }
  });
  window.addEventListener("pointerup", (e) => { if (e.pointerType === "mouse") releaseDrag(); });
  window.addEventListener("pointercancel", (e) => { if (e.pointerType === "mouse") releaseDrag(); });
  container.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse" && !drag) { mouse.active = false; mouse.x = -9999; mouse.y = -9999; }
  });

  container.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    const p = toLocal(t);
    mouse.x = p.x; mouse.y = p.y; mouse.active = true; // followers gather around the finger
    if (!P.draggable) return;
    if (e.target.closest && e.target.closest("a")) return; // links stay tappable
    const b = pick(p.x, p.y);
    if (b) { startDrag(b, p); touchDragging = true; }
  }, { passive: true });
  container.addEventListener("touchmove", (e) => {
    if (e.touches.length === 0) return;
    const p = toLocal(e.touches[0]);
    mouse.x = p.x; mouse.y = p.y; mouse.active = true;
    if (touchDragging) {
      trackDrag(p);
      if (e.cancelable) e.preventDefault(); // holding a shape: don't scroll the page
    }
  }, { passive: false });
  const touchEnd = () => { mouse.active = false; if (touchDragging) releaseDrag(); };
  container.addEventListener("touchend", touchEnd);
  container.addEventListener("touchcancel", touchEnd);

  function init() {
    resize();
    window.addEventListener("resize", () => { resize(); nudge(); });
    if ("IntersectionObserver" in window) {
      // only simulate while the footer is on screen, so the drop plays when people scroll down to it
      new IntersectionObserver((entries) => {
        visible = entries[entries.length - 1].isIntersecting;
        if (visible) start();
      }, { threshold: 0.1 }).observe(container);
    } else {
      visible = true;
      start();
    }
  }
})();
