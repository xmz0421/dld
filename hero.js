{
'use strict';
/* The hero: one toy latent model written two ways, on either side of a line you can drag.
   Model A: the flow F spirals onto a ring (a limit cycle) and the input is zero.
   Model B: F decays to rest, u = F_A(z) - F(z) follows the state, and the state moves exactly as in A.
   silk.js draws each model's flow; this file draws the ring, the state and F + Bu over it, and the traces below. */
const U = window.DLDU;
const { clamp, lerp, TAU } = U;
const hero = U.$('#top'), cv = U.$('#heroCv'), sk = U.$('#heroSilk'), box = U.$('#ringBox'), handle = U.$('#handle');
const cutBtn = U.$('#cutInput'), ink = U.$('.ink2t', hero), marks = U.$$('.mk', hero);
const tw = { uA: U.$('#uA'), uB: U.$('#uB'), rA: U.$('#rA'), rB: U.$('#rB') };

if (hero && cv && sk && box && handle) {
  const OM = 1.15, K = 0.9, WIN = 6.5;
  const fA = (x, y) => { const r2 = x * x + y * y, g = (1 - r2) / (1 + r2); return [x * g - OM * y, y * g + OM * x]; };
  const fB = (x, y) => [-K * x, -K * y];
  const PHI = [0.3, 1.35, 2.4, 3.45, 4.5, 5.55];
  const rate = (x, y, j) => { const v = 2.3 * (Math.cos(PHI[j]) * x + Math.sin(PHI[j]) * y) - 0.5; return v > 20 ? v : Math.log1p(Math.exp(v)); };
  const RMAX = Math.log1p(Math.exp(1.8));
  const { GREEN, TANG, INK, halo, dot, trail, cycle, path, maths } = U.pen;

  const S = U.silk(sk, { onRestore: () => { S.fit(); start(); } });
  let G = null, V = null, raf = 0, last = 0, onScreen = true;
  let d = 0.5, dT = null, th = 0.35, T = 7.3, cut = null, rev = U.RM ? 1 : 0, touched = false, idle = 0;
  const light = [-1.1, 1], aim = [-1.1, 1];
  let pointer = 0;

  /* ------------------------------------------------ geometry: the ring sits in the free middle of the hero */
  function layout() {
    const H = hero.getBoundingClientRect();
    const rel = el => { const r = el.getBoundingClientRect(); return { l: r.left - H.left, r: r.right - H.left, t: r.top - H.top, w: r.width, h: r.height }; };
    G = U.fit(cv); S.fit();
    const b = rel(box), wide = innerWidth >= 1000, foot = 66;
    const R = clamp(Math.min((b.h - foot) / 2, b.w / 2 - 6), 62, 262), cx = G.w / 2, cy = b.t + (b.h - foot) / 2;
    const side = wide ? Math.min(cx - rel(U.$('.hero-copy')).r, rel(U.$('.hero-try')).l - cx) : cx - 10;
    const R2 = Math.min(R * 0.92, (side - 30) / 2);
    V = { R, R2, off: R2 + 17, cx, cy, edge: clamp(Math.ceil(2700 / G.w), 3, 12), mw: marks.map(m => m.offsetWidth + 44) };
    hero.style.setProperty('--hy', (cy + R + 13).toFixed(1) + 'px');
    if (!wide) { hero.style.setProperty('--st', (cy - R - 40).toFixed(1) + 'px'); hero.style.setProperty('--sh', (2 * R + 52).toFixed(1) + 'px'); }
    handle.setAttribute('aria-valuemin', String(V.edge));
    handle.setAttribute('aria-valuemax', String(100 - V.edge));
    V.ink = ink ? rel(ink).l : 0;
    place(d);
    for (const k in tw) if (tw[k]) tw[k]._g = U.fit(tw[k]);
  }

  /* ------------------------------------------------ the line */
  function place(v) {
    d = clamp(v, V.edge / 100, 1 - V.edge / 100);
    seamAt(d);
    const pct = Math.round(d * 100);
    if (handle._p !== pct) {
      handle._p = pct;
      handle.setAttribute('aria-valuenow', String(pct));
      handle.setAttribute('aria-valuetext', 'Model A fills ' + pct + ' percent of the plane');
    }
    marks.forEach((m, i) => m.classList.toggle('crowded', (i ? 1 - d : d) * G.w < V.mw[i]));
  }
  let seamX = -1;
  function seamAt(f) {
    const x = f * G.w;
    if (Math.abs(x - seamX) < 0.05) return;
    seamX = x;
    hero.style.setProperty('--seam', x.toFixed(1) + 'px');
    if (ink) ink.style.setProperty('--sx', (x - V.ink).toFixed(1) + 'px');
  }

  /* ------------------------------------------------ drawing over the threads */
  function draw() {
    if (!G) return false;
    const { ctx, w, h } = G, open = cut ? U.smooth(0, 0.9, cut.time) : 0;
    const dx = lerp(d, 0.5, open) * w, R = lerp(V.R, V.R2, open), o = V.off * open;
    if (cut) seamAt(lerp(d, 0.5, open));
    const A = [V.cx - o, V.cy], B = [V.cx + o, V.cy];
    const ok = S.draw({ ca: A, cb: B, R, seam: dx, a: 0, b: 1, t: T, reveal: rev, light });
    ctx.clearRect(0, 0, w, h);
    const k = U.smooth(0.04, 0.5, rev), up = U.smooth(0.42, 0.7, rev);
    if (k <= 0) return ok;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, dx, h); ctx.clip(); cycle(ctx, A, R, k); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(dx, 0, w - dx, h); ctx.clip();
    path(ctx, B, R, k, cut ? lerp(0.95, 0.34, open) : 0.95);
    if (!cut && dx < V.cx + 6) {
      ctx.globalAlpha = up;
      ctx.fillStyle = GREEN(1); ctx.beginPath(); ctx.arc(B[0], B[1], 4, 0, TAU); ctx.fill();
      halo(ctx, 'rest', B[0] + 11, B[1] + 15, GREEN(1), { size: 14 });
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (up <= 0) return ok;
    ctx.globalAlpha = up;
    const zx = Math.cos(th), zy = Math.sin(th), L = V.R * 0.46;
    /* letters give way to the names of the models under the ring */
    const name = (s, x, y, c) => {
      const k = 1 - U.smooth(-6, 8, y - V.cy - V.R) * (1 - U.smooth(200, 236, Math.abs(x - dx)));
      if (k < 0.02) return;
      ctx.globalAlpha = up * k; halo(ctx, s, x, y, c, maths); ctx.globalAlpha = up;
    };
    if (cut) {
      trail(ctx, A, R, th);
      const p = [A[0] + zx * R, A[1] - zy * R], v = fA(zx, zy), l = R * 0.42;
      U.arrow(ctx, p[0], p[1], p[0] + v[0] * l, p[1] - v[1] * l, GREEN(1), 2.4, 11);
      halo(ctx, 'F', p[0] + v[0] * l * 0.55 + zx * 17, p[1] - v[1] * l * 0.55 - zy * 17, GREEN(1), maths);
      dot(ctx, p[0], p[1]);
      const r = Math.exp(-K * cut.time), q = [B[0] + r * cut.x * R, B[1] - r * cut.y * R], q0 = [B[0] + cut.x * R, B[1] - cut.y * R];
      ctx.strokeStyle = INK(0.7); ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(q0[0], q0[1], 4.5, 0, TAU); ctx.fill(); ctx.stroke();
      halo(ctx, 'rest', B[0] + 14, B[1] + 18, GREEN(U.smooth(1.2, 2, cut.time)), { size: 14 });
      dot(ctx, q[0], q[1]);
    } else {
      trail(ctx, A, R, th);
      const px = A[0] + zx * R, py = A[1] - zy * R, v = fA(zx, zy);
      if (px < dx) {
        U.arrow(ctx, px, py, px + v[0] * L, py - v[1] * L, GREEN(1), 2.6, 12);
        name('F', px + v[0] * L * 0.55 + zx * 18, py - v[1] * L * 0.55 - zy * 18, GREEN(1));
      } else {
        const f = fB(zx, zy), u = [v[0] - f[0], v[1] - f[1]], fx = px + f[0] * L, fy = py - f[1] * L;
        ctx.setLineDash([2, 5]); ctx.strokeStyle = INK(0.5); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + v[0] * L, py - v[1] * L); ctx.stroke(); ctx.setLineDash([]);
        U.arrow(ctx, px, py, fx, fy, GREEN(1), 2.6, 12);
        U.arrow(ctx, fx, fy, fx + u[0] * L, fy - u[1] * L, TANG(1), 2.6, 12);
        name('F', (px + fx) / 2 - f[1] * 19, (py + fy) / 2 - f[0] * 19, GREEN(1));
        name('u', fx + u[0] * L * 0.5 - u[1] * 13, fy - u[1] * L * 0.5 - u[0] * 13, TANG(1));
      }
      dot(ctx, px, py);
    }
    ctx.globalAlpha = 1;
    return ok;
  }

  /* ------------------------------------------------ the traces: inputs differ, rates agree. After a cut, the first WIN
     seconds from the shared state; then the window scrolls as before. */
  function zAt(lag, model) {
    if (model && cut) { const r = Math.exp(-K * (cut.time - lag)); return [r * cut.x, r * cut.y]; }
    return [Math.cos(th - OM * lag), Math.sin(th - OM * lag)];
  }
  const cursor = () => cut ? Math.min(1, cut.time / WIN) : 1;
  function uTrace(g, model) {
    if (!g) return;
    const { ctx, w, h } = g, mid = h / 2, amp = (h / 2 - 3) / 1.5, n = 120;
    ctx.clearRect(0, 0, w + 1, h + 1);
    ctx.strokeStyle = INK(0.28); ctx.lineWidth = 1; ctx.setLineDash([1, 4]);
    ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke(); ctx.setLineDash([]);
    for (const [c, a, lw] of [[1, 0.4, 1.4], [0, 1, 1.9]]) {
      ctx.strokeStyle = TANG(a); ctx.lineWidth = lw; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        let val = 0;
        if (model && !cut) { const z = zAt((1 - i / n) * WIN, 1), v = fA(z[0], z[1]), f = fB(z[0], z[1]); val = v[c] - f[c]; }
        const x = i / n * (w - 5), y = mid - val * amp;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    const val = model && !cut ? K * Math.cos(th) - OM * Math.sin(th) : 0;
    ctx.fillStyle = INK(1); ctx.beginPath(); ctx.arc(clamp(cursor() * (w - 5), 3, w - 4), mid - val * amp, 3, 0, TAU); ctx.fill();
  }
  function rTrace(g, model) {
    if (!g) return;
    const { ctx, w, h } = g, n = 84, rows = PHI.length, rh = h / rows, cw = w / n, now = cursor();
    ctx.clearRect(0, 0, w + 1, h + 1);
    for (let i = 0; i < n; i++) {
      const z = zAt((now - (i + 0.5) / n) * WIN, model);
      for (let j = 0; j < rows; j++) {
        const k = 0.05 + 0.9 * clamp(rate(z[0], z[1], j) / RMAX);     // opaque, so that neighbours can overlap without a seam
        ctx.fillStyle = 'rgb(' + Math.round(255 - 210 * k) + ',' + Math.round(255 - 164 * k) + ',255)';
        ctx.fillRect(i * cw, j * rh + 0.5, cw + 0.35, rh - 1.2);
      }
    }
    if (now < 1) {
      ctx.fillStyle = 'rgba(255,255,255,.72)'; ctx.fillRect(now * w, 0, w, h);
      ctx.fillStyle = INK(1); ctx.fillRect(now * w - 1, 0, 1.5, h);
    }
  }
  function traces() { uTrace(tw.uA?._g, 0); uTrace(tw.uB?._g, 1); rTrace(tw.rA?._g, 0); rTrace(tw.rB?._g, 1); }

  /* ------------------------------------------------ time */
  function advance(dt) { th = (th + OM * dt) % TAU; if (cut) cut.time += dt; }
  function frame(ts) {
    raf = 0;
    if (U.RM || !onScreen || document.hidden) return;
    const real = last ? (ts - last) / 1000 : 1 / 60, dt = Math.min(0.034, real);
    last = ts; T += dt; idle += dt;
    advance(dt);
    if (S.ok && rev < 1) rev = Math.min(1, rev + dt / 1.9);
    if (dT !== null) { const e = dT - d; if (Math.abs(e) < 0.0006) { place(dT); dT = null; } else place(d + e * (1 - Math.exp(-dt * 9))); }
    /* one small sway shows that the line moves */
    if (!touched && !cut && rev >= 1) {
      const s = idle - 3.4;
      if (s > 0 && s < 2.6) place(0.5 + 0.042 * Math.sin(s * TAU / 1.7) * Math.exp(-s * 1.1) * (1 - U.smooth(2, 2.6, s)));
    }
    if (pointer <= 0) { aim[0] = -1.1 + 0.7 * Math.sin(T * 0.19); aim[1] = 1 + 0.45 * Math.cos(T * 0.15); } else pointer -= dt;
    for (const i of [0, 1]) light[i] += (aim[i] - light[i]) * (1 - Math.exp(-dt * 3));
    if (draw()) S.pace(Math.min(0.1, real));
    traces();
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf && !U.RM && onScreen && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }
  /* a still picture: with reduced motion, or for a change while the loop rests */
  function still() {
    if (U.RM && cut && cut.time < WIN) advance(WIN - cut.time);
    if (!draw() && !raf) requestAnimationFrame(() => { if (!raf) still(); });
    traces();
  }
  const refresh = () => { if (U.RM || !raf) still(); start(); };

  /* ------------------------------------------------ hands on */
  let drag = false;
  const fromEvent = e => (e.clientX - hero.getBoundingClientRect().left) / G.w;
  handle.addEventListener('pointerdown', e => { drag = touched = true; dT = null; handle.setPointerCapture(e.pointerId); e.preventDefault(); handle.focus({ preventScroll: true }); });
  handle.addEventListener('pointermove', e => { if (drag) { place(fromEvent(e)); if (U.RM || !raf) still(); } });
  const stop = () => { drag = false; };
  handle.addEventListener('pointerup', stop);
  handle.addEventListener('pointercancel', stop);
  cv.addEventListener('pointerdown', e => {
    if (cut || e.pointerType === 'touch') return;
    touched = true;
    if (U.RM) { place(fromEvent(e)); still(); } else dT = clamp(fromEvent(e), V.edge / 100, 1 - V.edge / 100);
  });
  handle.addEventListener('keydown', e => {
    const k = e.key, s = e.shiftKey ? 0.1 : 0.02;
    const to = k === 'ArrowLeft' || k === 'ArrowDown' ? d - s : k === 'ArrowRight' || k === 'ArrowUp' ? d + s
      : k === 'PageDown' ? d - 0.1 : k === 'PageUp' ? d + 0.1 : k === 'Home' ? 0 : k === 'End' ? 1 : null;
    if (to === null) return;
    e.preventDefault(); touched = true; dT = null; place(to); if (U.RM || !raf) still();
  });
  hero.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' || !V) return;
    const H = hero.getBoundingClientRect(), x = (e.clientX - H.left - V.cx) / V.R, y = -(e.clientY - H.top - V.cy) / V.R, l = Math.hypot(x, y) || 1, m = Math.min(1, 2.4 / l);
    aim[0] = x * m; aim[1] = y * m; pointer = 2.5;
  });

  if (cutBtn) {
    const normal = cv.getAttribute('aria-label'), notes = marks.map(m => U.$('span', m)), said = notes.map(n => n.textContent);
    const [inputs, rates] = U.$$('.hs-r b', hero);
    cutBtn.hidden = false;
    cutBtn.addEventListener('click', () => {
      /* restoring starts B on A's orbit again; restoring u at the origin would not */
      cut = cut ? null : { x: Math.cos(th), y: Math.sin(th), time: 0 };
      drag = false; touched = true; dT = null;
      hero.classList.toggle('cut', !!cut);
      handle.hidden = !!cut;
      cutBtn.textContent = cut ? 'Restore the input' : 'Cut the input to B';
      notes[0].textContent = cut ? 'The cycle goes on.' : said[0];
      notes[1].textContent = cut ? 'The state settles at rest.' : said[1];
      inputs.textContent = cut ? '=' : '≠';
      rates.textContent = cut ? '≠' : '=';
      cv.setAttribute('aria-label', cut ? 'Zero-input flows from the same point. Model A continues around its ring. Model B moves straight to the center.' : normal);
      U.$('#pairedCap').hidden = !!cut;
      U.$('#cutCap').hidden = !cut;
      if (!cut) { seamX = -1; place(d); }
      refresh();
    });
  }

  new IntersectionObserver(es => { onScreen = es[0].isIntersecting; if (onScreen) start(); }, { threshold: 0 }).observe(hero);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });
  U.onMeasure(() => {
    const r = hero.getBoundingClientRect();
    if (!G || Math.abs(r.width - G.w) > 0.5 || Math.abs(r.height - G.h) > 0.5) { layout(); refresh(); }
  });
  const head = U.$('.top');
  U.onScroll(y => {
    if (head) head.classList.toggle('clear', y < 12);
  });
  U.onRedraw(() => { layout(); refresh(); });
  layout();
  refresh();
  U.measure();
}
}
