{
'use strict';
/* The hero: one toy latent model written two ways, split by a draggable divider.
   Model A: the flow F spirals onto a ring (a limit cycle) and the input is zero.
   Model B: F decays to rest, u = fA(z) - F(z) follows the state, and the state moves exactly as in A.
   Particles show each model's autonomous flow; the dot and its arrows show the state and F + Bu. */
const U = window.DLDU;
const { clamp, TAU } = U;
const stage = U.$('#stage'), cv = U.$('#heroCv'), handle = U.$('#handle');
const split = U.$('.split'), cutBtn = U.$('#cutInput');
const tags = U.$$('.wtag', stage);
const tw = { uA: U.$('#uA'), uB: U.$('#uB'), rA: U.$('#rA'), rB: U.$('#rB') };

if (stage && cv && handle) {
  const OM = 1.15, K = 0.9, H = 9, WIN = 6.5;
  const fA = (x, y) => { const r2 = x * x + y * y, g = (1 - r2) / (1 + r2); return [x * g - OM * y, y * g + OM * x]; };
  const fB = (x, y) => [-K * x, -K * y];
  const FL = [fA, fB];
  const PHI = [0.3, 1.35, 2.4, 3.45, 4.5, 5.55];
  const rate = (x, y, j) => { const v = 2.3 * (Math.cos(PHI[j]) * x + Math.sin(PHI[j]) * y) - 0.5; return v > 20 ? v : Math.log1p(Math.exp(v)); };
  const RMAX = Math.log1p(Math.exp(1.8));

  let d = 0.5, th = 0.35, G = null, V = null, raf = 0, last = 0, onScreen = true;
  let cut = null;
  let seedState = 12345;
  const rnd = () => { seedState = (seedState * 16807) % 2147483647; return seedState / 2147483647; };
  const pools = [{ n: 0 }, { n: 0 }];

  function spawn(p, i) {
    const x = V.x0 + rnd() * (V.x1 - V.x0), y = V.y0 + rnd() * (V.y1 - V.y0);
    p.x[i] = x; p.y[i] = y; p.age[i] = 0; p.life[i] = 1.4 + rnd() * 2.8;
    for (let j = 0; j < H; j++) { p.hx[i * H + j] = x; p.hy[i * H + j] = y; }
  }
  function seed(p, n) {
    p.n = n; p.k = 0;
    p.x = new Float32Array(n); p.y = new Float32Array(n); p.age = new Float32Array(n); p.life = new Float32Array(n);
    p.hx = new Float32Array(n * H); p.hy = new Float32Array(n * H);
    for (let i = 0; i < n; i++) { spawn(p, i); p.age[i] = rnd() * p.life[i]; }
  }
  function step(dt) {
    pools.forEach((p, w) => {
      const f = FL[w];
      p.k = (p.k + 1) % H;
      for (let i = 0; i < p.n; i++) {
        let x = p.x[i], y = p.y[i];
        const v = f(x, y);
        x += v[0] * dt; y += v[1] * dt;
        p.age[i] += dt;
        if (p.age[i] > p.life[i] || x < V.x0 - 0.5 || x > V.x1 + 0.5 || y < V.y0 - 0.5 || y > V.y1 + 0.5 || (w === 1 && x * x + y * y < 0.004)) { spawn(p, i); continue; }
        p.x[i] = x; p.y[i] = y;
        p.hx[i * H + p.k] = x; p.hy[i * H + p.k] = y;
      }
    });
  }

  function layout() {
    G = U.fit(cv);
    const s = Math.min(G.h * 0.31, G.w * 0.25), half = Math.min(G.h * 0.29, G.w * 0.18);
    // Leave room for the grip and its focus ring, even on a narrow phone.
    const edge = clamp(Math.ceil(2900 / G.w), 4, 50);
    V = { s, half, edge, cx: G.w / 2, cy: G.h * 0.595, tagWidths: tags.map(t => t.offsetWidth + 20) };
    handle.setAttribute('aria-valuemin', String(edge));
    handle.setAttribute('aria-valuemax', String(100 - edge));
    setD(d, false);
    V.x0 = -V.cx / s - 0.15; V.x1 = (G.w - V.cx) / s + 0.15;
    V.y0 = -G.h * 0.45 / half - 0.15; V.y1 = G.h * 0.55 / half + 0.15;
    const n = Math.round(clamp(G.w * G.h / 720, 220, 860));
    if (pools[0].n !== n) { pools.forEach(p => seed(p, n)); for (let i = 0; i < 80; i++) step(1 / 60); }
    for (const k in tw) if (tw[k]) tw[k]._g = U.fit(tw[k]);
  }
  const X = x => V.cx + x * V.s, Y = y => V.cy - y * V.s;

  function particles(ctx, w) {
    const p = pools[w];
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // Batch the tails by age so the direction is visible even in a still frame.
    for (let from = 0; from < H - 1; from += 3) {
      ctx.strokeStyle = U.col('green', (U.dark ? 0.23 : 0.17) + from * 0.055);
      ctx.lineWidth = 1 + from * 0.1;
      ctx.beginPath();
      for (let i = 0; i < p.n; i++) {
        for (let j = from; j <= Math.min(from + 3, H - 1); j++) {
          const q = i * H + (p.k + 1 + j) % H, x = X(p.hx[q]), y = Y(p.hy[q]);
          if (j > from) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
      }
      ctx.stroke();
    }
    ctx.fillStyle = U.col('green', 0.85);
    for (let i = 0; i < p.n; i++) ctx.fillRect(X(p.x[i]) - 1.1, Y(p.y[i]) - 1.1, 2.2, 2.2);
  }
  function streams(ctx, w) {
    const f = FL[w], gap = Math.max(26, V.s * 0.3) / V.s;
    ctx.strokeStyle = U.col('green', 0.5); ctx.fillStyle = U.col('green', 0.7); ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    for (let gx = V.x0; gx < V.x1; gx += gap) {
      for (let gy = V.y0; gy < V.y1; gy += gap) {
        let x = gx + gap * 0.3 * Math.sin(gy * 7.1), y = gy + gap * 0.3 * Math.cos(gx * 5.3);
        ctx.beginPath(); ctx.moveTo(X(x), Y(y));
        let v = f(x, y);
        for (let k = 0; k < 16; k++) { v = f(x, y); const sp = Math.hypot(v[0], v[1]) || 1, h = Math.min(0.03, 0.05 / sp); x += v[0] * h; y += v[1] * h; ctx.lineTo(X(x), Y(y)); }
        ctx.stroke();
        const a = Math.atan2(-v[1], v[0]), px = X(x), py = Y(y);
        ctx.beginPath(); ctx.moveTo(px + Math.cos(a) * 4, py + Math.sin(a) * 4);
        ctx.lineTo(px + Math.cos(a + 2.5) * 4, py + Math.sin(a + 2.5) * 4); ctx.lineTo(px + Math.cos(a - 2.5) * 4, py + Math.sin(a - 2.5) * 4);
        ctx.closePath(); ctx.fill();
      }
    }
  }
  function halo(ctx, s, x, y, o, tint) {
    ctx.font = (o.italic ? 'italic ' : '') + (o.weight || 500) + ' ' + o.size + 'px ' + (o.font || U.SANS);
    ctx.textAlign = o.align || 'left'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = U.col(tint, 0.9); ctx.lineJoin = 'round';
    ctx.strokeText(s, x, y);
    ctx.fillStyle = o.color; ctx.fillText(s, x, y);
  }
  function world(ctx, w, x0, x1, open) {
    const { h } = G, sign = w ? 1 : -1;
    const cx = V.cx + sign * open * G.w / 4, cy = U.lerp(V.cy, h * 0.55, open);
    const radius = U.lerp(V.s, V.half, open), tint = w ? 'tint-b' : 'tint-a';
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, 0, x1 - x0, h); ctx.clip();
    ctx.fillStyle = U.col(tint); ctx.fillRect(x0, 0, x1 - x0, h);
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(radius / V.s, radius / V.s); ctx.translate(-V.cx, -V.cy);
    if (U.RM) streams(ctx, w); else particles(ctx, w);
    const fs = G.w < 560 ? 12.5 : 13.5;
    if (!w) {
      ctx.strokeStyle = U.col('green-ink'); ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(V.cx, V.cy, V.s, 0, TAU); ctx.stroke();
      if (cut) state(ctx);
    } else {
      ctx.setLineDash([2.5, 7]); ctx.strokeStyle = U.col('orange-ink', cut ? 0.32 : 0.95); ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(V.cx, V.cy, V.s, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      if (cut) decay(ctx);
      else {
        ctx.fillStyle = U.col('green-ink'); ctx.beginPath(); ctx.arc(V.cx, V.cy, 5, 0, TAU); ctx.fill();
        if (x0 < V.cx + 6) halo(ctx, 'rest', V.cx + 10, V.cy + 14, { size: fs, weight: 600, color: U.col('green-ink') }, tint);
      }
    }
    ctx.restore();
    const side = !cut && G.w / 2 - radius > 180;
    const lx = cut ? cx : cx + sign * (side ? radius + 18 : 10);
    const ly = side ? cy + radius * 0.75 : h - 17;
    const label = w ? (cut ? 'fixed point' : 'input-driven path') : 'limit cycle of F';
    if (cut || (w ? lx > x0 + 4 : lx < x1 - 4)) {
      halo(ctx, label, lx, ly, { size: fs, weight: 600, align: cut ? 'center' : w ? 'left' : 'right', color: U.col(w && !cut ? 'orange-ink' : 'green-ink') }, tint);
    }
    ctx.restore();
  }
  function point(ctx, px, py) {
    ctx.fillStyle = U.col('ink', 0.11);
    ctx.beginPath(); ctx.arc(px, py, 14, 0, TAU); ctx.fill();
    ctx.fillStyle = U.col('ink'); ctx.strokeStyle = U.col('bg'); ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(px, py, 7, 0, TAU); ctx.fill(); ctx.stroke();
  }
  // With u = 0, B follows dz/dt = -Kz from the shared point at the cut.
  function decay(ctx) {
    const [x, y] = zAt(0, 1);
    const x0 = X(cut.x), y0 = Y(cut.y);
    ctx.strokeStyle = U.col('green-ink'); ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(X(x), Y(y)); ctx.stroke();
    ctx.fillStyle = U.col('tint-b');
    ctx.beginPath(); ctx.arc(x0, y0, 5, 0, TAU); ctx.fill(); ctx.stroke();
    point(ctx, X(x), Y(y));
  }
  function state(ctx, dx) {
    const zx = Math.cos(th), zy = Math.sin(th), px = X(zx), py = Y(zy), L = V.s * 0.5;
    ctx.lineCap = 'round';
    for (let i = 0; i < 22; i++) {
      ctx.strokeStyle = U.col('ink', 0.55 * (1 - i / 22)); ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.arc(X(0), Y(0), V.s, -(th - i * 0.045), -(th - (i + 1) * 0.045), false); ctx.stroke();
    }
    const v = fA(zx, zy), fs = 19;
    if (cut || px < dx) {
      U.arrow(ctx, px, py, px + v[0] * L, py - v[1] * L, U.col('green-ink'), 3.2, 12);
      halo(ctx, 'F', px + v[0] * L * 0.55 - v[1] * 14, py - v[1] * L * 0.55 - v[0] * 14, { size: fs, italic: true, font: U.MATH, color: U.col('green-ink'), align: 'center' }, 'tint-a');
    } else {
      const f = fB(zx, zy), u = [v[0] - f[0], v[1] - f[1]], fx = px + f[0] * L, fy = py - f[1] * L;
      ctx.setLineDash([3, 5]); ctx.strokeStyle = U.col('ink', 0.55); ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + v[0] * L, py - v[1] * L); ctx.stroke(); ctx.setLineDash([]);
      U.arrow(ctx, px, py, fx, fy, U.col('green-ink'), 3.2, 12);
      U.arrow(ctx, fx, fy, fx + u[0] * L, fy - u[1] * L, U.col('orange-ink'), 3.2, 12);
      halo(ctx, 'F', (px + fx) / 2 + f[1] * 16, (py + fy) / 2 + f[0] * 16, { size: fs, italic: true, font: U.MATH, color: U.col('green-ink'), align: 'center' }, 'tint-b');
      halo(ctx, 'u', fx + u[0] * L * 0.5 + u[1] * 15, fy - u[1] * L * 0.5 + u[0] * 15, { size: fs, italic: true, font: U.MATH, color: U.col('orange-ink'), align: 'center' }, 'tint-b');
    }
    point(ctx, px, py);
  }
  function draw() {
    if (!G) return;
    const { ctx, w, h } = G, open = cut ? U.smooth(0, 0.62, cut.time) : 0;
    const dx = U.lerp(d, 0.5, open) * w;
    ctx.clearRect(0, 0, w, h);
    world(ctx, 0, 0, dx, open);
    world(ctx, 1, dx, w, open);
    if (!cut) state(ctx, dx);
  }

  /* After a cut, show the first WIN seconds from the shared state. The cursor
     tracks the dots, then the window scrolls as in the paired view. */
  function zAt(lag, model) {
    if (model && cut) {
      const r = Math.exp(-K * (cut.time - lag));
      return [r * cut.x, r * cut.y];
    }
    return [Math.cos(th - OM * lag), Math.sin(th - OM * lag)];
  }
  const cursor = () => cut ? Math.min(1, cut.time / WIN) : 1;
  function uStrip(g, model) {
    if (!g) return;
    const { ctx, w, h } = g, mid = h / 2, amp = (h / 2 - 4) / 1.6, n = 90;
    ctx.clearRect(0, 0, w + 1, h + 1);
    ctx.strokeStyle = U.col('ink', 0.22); ctx.lineWidth = 1; ctx.setLineDash([2, 4]);
    ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke(); ctx.setLineDash([]);
    for (const [c, a, lw] of [[0, 1, 2], [1, 0.45, 1.8]]) {
      ctx.strokeStyle = U.col('orange-ink', a); ctx.lineWidth = lw; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        let val = 0;
        if (model && !cut) { const z = zAt((1 - i / n) * WIN, 1), v = fA(z[0], z[1]), f = fB(z[0], z[1]); val = v[c] - f[c]; }
        const x = i / n * w, y = mid - val * amp;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    const val = model && !cut ? K * Math.cos(th) - OM * Math.sin(th) : 0;
    ctx.fillStyle = U.col('ink'); ctx.beginPath(); ctx.arc(clamp(cursor() * w, 3, w - 3), mid - val * amp, 3, 0, TAU); ctx.fill();
  }
  function rStrip(g, model) {
    if (!g) return;
    const { ctx, w, h } = g, n = 72, rows = PHI.length, rh = h / rows, cw = w / n;
    const now = cursor();
    ctx.clearRect(0, 0, w + 1, h + 1);
    for (let i = 0; i < n; i++) {
      const z = zAt((now - (i + 0.5) / n) * WIN, model);
      for (let j = 0; j < rows; j++) {
        ctx.fillStyle = U.col('blue', 0.08 + 0.92 * clamp(rate(z[0], z[1], j) / RMAX));
        ctx.fillRect(i * cw, j * rh + 0.5, cw + 0.4, rh - 1.2);
      }
    }
    if (now < 1) {
      ctx.fillStyle = U.col('bg', 0.4); ctx.fillRect(now * w, 0, w, h);
      ctx.fillStyle = U.col('ink'); ctx.fillRect(now * w - 1, 0, 2, h);
    }
  }
  function stripsDraw() {
    uStrip(tw.uA?._g, 0); uStrip(tw.uB?._g, 1);
    rStrip(tw.rA?._g, 0); rStrip(tw.rB?._g, 1);
  }

  function advance(dt) {
    th = (th + OM * dt) % TAU;
    if (cut) cut.time += dt;
  }
  function frame(ts) {
    raf = 0;
    if (U.RM || !onScreen || document.hidden) return;
    const dt = Math.min(0.034, last ? (ts - last) / 1000 : 1 / 60);
    last = ts;
    step(dt);
    advance(dt);
    draw(); stripsDraw();
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf && !U.RM && onScreen) { last = 0; raf = requestAnimationFrame(frame); } }
  function render() {
    if (U.RM && cut && cut.time < WIN) advance(WIN - cut.time);
    draw(); stripsDraw(); start();
  }

  /* the divider */
  function setD(v, redraw = true) {
    d = clamp(v, V.edge / 100, 1 - V.edge / 100);
    tags.forEach((tag, i) => tag.classList.toggle('crowded', (i ? 1 - d : d) * G.w < V.tagWidths[i]));
    handle.style.left = (d * 100).toFixed(2) + '%';
    const pct = Math.round(d * 100);
    handle.setAttribute('aria-valuenow', String(pct));
    handle.setAttribute('aria-valuetext', 'Model A fills ' + pct + ' percent of the plane');
    if (redraw && (U.RM || !raf)) draw();
  }
  let drag = false;
  const fromEvent = e => { const r = stage.getBoundingClientRect(); return (e.clientX - r.left) / r.width; };
  handle.addEventListener('pointerdown', e => { drag = true; handle.setPointerCapture(e.pointerId); e.preventDefault(); });
  handle.addEventListener('pointermove', e => { if (drag) setD(fromEvent(e)); });
  const stop = () => { drag = false; };
  handle.addEventListener('pointerup', stop);
  handle.addEventListener('pointercancel', stop);
  stage.addEventListener('pointerdown', e => {
    if (cut || e.target !== cv || e.pointerType === 'touch') return;
    setD(fromEvent(e));
  });
  handle.addEventListener('keydown', e => {
    const k = e.key, s = e.shiftKey ? 0.1 : 0.02;
    if (k === 'ArrowLeft' || k === 'ArrowDown') setD(d - s);
    else if (k === 'ArrowRight' || k === 'ArrowUp') setD(d + s);
    else if (k === 'PageDown') setD(d - 0.1);
    else if (k === 'PageUp') setD(d + 0.1);
    else if (k === 'Home') setD(0);
    else if (k === 'End') setD(1);
    else return;
    e.preventDefault();
  });

  if (cutBtn) {
    const normalLabel = cv.getAttribute('aria-label'), normalNote = U.$('#bNote').textContent;
    const [inputs, rates] = U.$$('.rel span', split);
    cutBtn.hidden = false;
    cutBtn.addEventListener('click', () => {
      // Reset starts B on A's orbit again. Restoring u at the origin would not.
      cut = cut ? null : { x: Math.cos(th), y: Math.sin(th), time: 0 };
      drag = false;
      split.classList.toggle('cut', !!cut);
      handle.hidden = !!cut;
      U.$('span', cutBtn).textContent = cut ? 'Reset models' : 'Cut input to B';
      U.$('#bNote').textContent = cut ? 'The state settles at rest.' : normalNote;
      inputs.textContent = cut ? '=' : '≠';
      rates.textContent = cut ? '≠' : '=';
      cv.setAttribute('aria-label', cut ? 'Zero-input flows from the same point. Model A continues around the ring. Model B moves straight to the center.' : normalLabel);
      U.$('#pairedCap').hidden = !!cut;
      U.$('#cutCap').hidden = !cut;
      render();
    });
  }

  const heroObserver = new IntersectionObserver(es => { onScreen = es[0].isIntersecting; if (onScreen) start(); }, { threshold: 0 });
  heroObserver.observe(split);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });
  U.onRedraw(() => { layout(); render(); });
  layout();
  render();
}
}
