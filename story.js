{
'use strict';
/* The gauge orbit as a scrolled story on a night stage. Scroll sets the scene s from 0 to 5:
   0 the data, 1 the flow turns the state, 2 the slide along the orbit, 3 the input turns the state,
   4 the same choice in 1543, 5 inputs that fall silent. silk.js draws the flow of the current member of the orbit;
   this file draws the ring, the state, its forces, the traces and the sky over it. The stage opens from a window
   to the full screen as it arrives. With reduced motion each scene is a still picture. */
const U = window.DLDU;
const { clamp, TAU } = U;
const sm = U.smooth;
const story = U.$('#story'), stage = U.$('#stStage'), cv = U.$('#storyCv'), sk = U.$('#storySilk');
const blocks = story ? U.$$('.st-step', story) : [];

if (story && stage && cv && sk && blocks.length === 6) {
  const cards = blocks.map(b => U.$('.st-card', b));
  const { GREEN, TANG, W, halo, dot, trail, cycle, path, maths } = U.lit;
  const S = U.silk(sk, { cap: 1.5, onRestore: () => { S.fit(); start(); } });

  /* the hero's toy model; member a of the orbit has flow (1-a)F_A + aF_B and input a(F_A - F_B) */
  const OM = 1.15, K = 0.9, KC = 1.7, WIN = 6, BIN = 0.05, TH0 = 0.6;
  const fA = (x, y) => { const r2 = x * x + y * y, g = (1 - r2) / (1 + r2); return [x * g - OM * y, y * g + OM * x]; };
  const fB = (x, y) => [-K * x, -K * y];
  const fC = (x, y) => [KC * (x - x * x * x), -KC * 1.3 * y];
  const PHI = [0.3, 1.35, 2.4, 3.45, 4.5, 5.55];
  const rate = (x, y, j) => { const v = 2.3 * (Math.cos(PHI[j]) * x + Math.sin(PHI[j]) * y) - 0.5; return v > 20 ? v : Math.log1p(Math.exp(v)); };
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const BLUE = a => 'rgba(142,168,255,' + a + ')', GOLD = a => 'rgba(255,213,138,' + a + ')';

  let G = null, L = null, wide = true, anchors = [0, 1, 2, 3, 4, 5], stageH = 0, top = 0, bottom = 0;
  let sT = 0, sD = 0, T = 0, raf = 0, last = 0, onScreen = false, snapped = -9, clip = '';
  let seedV = 2024;
  const rnd = () => { seedV = (seedV * 16807) % 2147483647; return seedV / 2147483647; };
  const stars = Array.from({ length: 230 }, () => ({ x: rnd(), y: rnd(), r: 0.35 + rnd() * rnd() * 1.35, f: 0.5 + rnd() * 2.2, ph: rnd() * TAU, b: rnd() }));

  /* the two-well scene: brief pulses that alternate in sign, and silence between them */
  const BDT = 1 / 120, PER = 3.4, PW = 0.15, PU = 9, HB = Math.round(7.5 / BDT), CWIN = 7.2;
  const C = { x: -1, y: 0, t: 0, acc: 0, hx: new Float32Array(HB), hy: new Float32Array(HB), hu: new Int8Array(HB), k: 0 };
  const pulse = t => { const ph = t % (2 * PER), dir = ph < PER ? 1 : -1; return (ph % PER) < PW ? dir : 0; };
  function cStep() {
    const d = pulse(C.t), f = fC(C.x, C.y);
    C.x += (f[0] + d * PU) * BDT; C.y += (f[1] + Math.abs(d) * 2.6) * BDT; C.t += BDT;
    C.hx[C.k] = C.x; C.hy[C.k] = C.y; C.hu[C.k] = d; C.k = (C.k + 1) % HB;
  }
  while (C.t < 10.9) cStep();

  /* on wide screens the figure sits to the right of the text; the header covers the first 62 px */
  function layout() {
    wide = innerWidth >= 900;
    G = U.fit(cv, 2); S.fit();
    const { w, h } = G, H = h - 62;
    let x0 = 0, x1 = w;
    if (wide) { const m = Math.max(28, (w - 1240) / 2 + 28); x0 = m + 408 + 40; x1 = w - m; }
    const bw = x1 - x0, bar = wide ? 58 : 42, g1 = wide ? 38 : 24, sh = wide ? 42 : 28, g2 = wide ? 26 : 18, rh = wide ? 9 : 6.5;
    const rest = bar + g1 + sh + g2 + 6 * rh;
    const R = Math.max(1, Math.min(bw * (wide ? 0.29 : 0.25), (H - rest - (wide ? 70 : 30)) / 2, 250));
    const cx = (x0 + x1) / 2, cy = 62 + (H - rest - 2 * R) / 2 + bar + R;
    L = { x0, x1, bw, R, cx, cy, w, h, H, bar, sh, rh, fs: wide ? 14.5 : 12.5 };
    L.sw = Math.min(R * 2.7, bw - (wide ? 116 : 132)); L.sx = cx - L.sw / 2 + (wide ? 0 : 8);
    L.sy = cy + R + g1; L.ry = L.sy + sh + g2;
  }
  const X = x => L.cx + x * L.R, Y = y => L.cy - y * L.R;

  /* the threads fade behind the labels above the ring and the traces under it */
  function shade(ctx, a, up) {
    const { w, h } = G, y0 = L.cy + L.R + 6, y1 = L.sy + L.sh * 0.5, t1 = L.cy - L.R - 8;
    let g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, 'rgba(6,10,22,0)'); g.addColorStop(1, 'rgba(6,10,22,' + (0.8 * a) + ')');
    ctx.fillStyle = g; ctx.fillRect(0, y0, w, h - y0);
    if (!up) return;
    g = ctx.createLinearGradient(0, 62, 0, t1);
    g.addColorStop(0, 'rgba(6,10,22,' + (0.82 * a) + ')'); g.addColorStop(0.62, 'rgba(6,10,22,' + (0.66 * a) + ')'); g.addColorStop(1, 'rgba(6,10,22,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, t1);
  }

  /* scenes 0 to 3: the ring, its spikes, and the split of the turning */
  function toy(ctx, s) {
    const { R, cx, cy, fs } = L, c = [cx, cy];
    const w1 = sm(0.45, 0.95, s), al = sm(1.7, 2.4, s), th = TH0 + OM * T;
    if (w1 > 0.01) shade(ctx, w1, true);
    if (w1 < 1) { ctx.strokeStyle = W(0.5 * (1 - w1)); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke(); }
    if (w1 * (1 - al) > 0.005) cycle(ctx, c, R, 1, w1 * (1 - al));
    if (w1 * al > 0.005) path(ctx, c, R, 1, w1 * al);
    if (al > 0.01) {
      ctx.fillStyle = GREEN(w1 * al); ctx.beginPath(); ctx.arc(cx, cy, 4, 0, TAU); ctx.fill();
      halo(ctx, 'rest', cx + 11, cy + 15, GREEN(w1 * al), { size: fs });
    }

    /* the state, its recent path, and F + Bu at the state */
    trail(ctx, c, R, th);
    const zx = Math.cos(th), zy = Math.sin(th), px = X(zx), py = Y(zy);
    if (w1 > 0.01) {
      const Lr = R * 0.46, a = fA(zx, zy), b = fB(zx, zy);
      const F = [a[0] + (b[0] - a[0]) * al, a[1] + (b[1] - a[1]) * al], u = [(a[0] - b[0]) * al, (a[1] - b[1]) * al];
      const fx = px + F[0] * Lr, fy = py - F[1] * Lr, fl = Math.hypot(F[0], F[1]) || 1, ul = Math.hypot(u[0], u[1]) || 1;
      ctx.save(); ctx.globalAlpha *= w1;
      if (al > 0.02) {
        ctx.setLineDash([2, 5]); ctx.strokeStyle = W(0.6); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + a[0] * Lr, py - a[1] * Lr); ctx.stroke(); ctx.setLineDash([]);
      }
      U.arrow(ctx, px, py, fx, fy, GREEN(1), 2.6, 12);
      if (al > 0.02) U.arrow(ctx, fx, fy, fx + u[0] * Lr, fy - u[1] * Lr, TANG(1), 2.6, 12);
      /* F sits outside the turn while it does the turning, then on the far side of u */
      const sg = al < 0.35 ? 1 : -1;
      halo(ctx, 'F', (px + fx) / 2 + sg * (F[1] / fl) * 19, (py + fy) / 2 + sg * (F[0] / fl) * 19, GREEN(sm(0.02, 0.12, Math.abs(al - 0.35))), maths);
      if (al > 0.15) halo(ctx, 'u', fx + u[0] * Lr * 0.5 + (u[1] / ul) * 18, fy - u[1] * Lr * 0.5 + (u[0] / ul) * 18, TANG(sm(0.15, 0.3, al)), maths);
      ctx.restore();
    }
    dot(ctx, px, py);

    /* who does the turning: one line in two colours */
    if (w1 > 0.01) {
      ctx.save(); ctx.globalAlpha *= w1;
      const gw = Math.min(R * 2.2, 420), gx = cx - gw / 2, gy = cy - R - (wide ? 40 : 26), cut = gx + gw * (1 - al);
      ctx.lineCap = 'butt'; ctx.lineWidth = 3;
      if (al < 0.999) { ctx.strokeStyle = GREEN(1); ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(cut - (al > 0.001 ? 2 : 0), gy); ctx.stroke(); }
      if (al > 0.001) { ctx.strokeStyle = TANG(1); ctx.beginPath(); ctx.moveTo(cut + (al < 0.999 ? 2 : 0), gy); ctx.lineTo(gx + gw, gy); ctx.stroke(); }
      const y = gy - 13, pc = v => Math.round(v * 100) + '%';
      const wa = U.text(ctx, 'flow ' + pc(1 - al), gx, y, { size: fs, weight: 600, color: GREEN(1) });
      const wb = U.text(ctx, 'input ' + pc(al), gx + gw, y, { size: fs, weight: 600, color: TANG(1), align: 'right' });
      ctx.font = '460 ' + fs + 'px ' + U.SANS;
      const cap = 'share of the turning';
      if (gw - wa - wb - ctx.measureText(cap).width > 34) U.text(ctx, cap, cx, y, { size: fs, weight: 460, color: W(0.66), align: 'center' });
      ctx.restore();
    }

    /* the input along the path, newest on the right */
    const { sx, sw, sy, sh, ry, rh } = L;
    if (w1 > 0.01) {
      ctx.save(); ctx.globalAlpha *= w1;
      const mid = sy + sh / 2, amp = (sh / 2 - 2) / 1.5, n = 120;
      ctx.strokeStyle = W(0.26); ctx.lineWidth = 1; ctx.setLineDash([1, 4]);
      ctx.beginPath(); ctx.moveTo(sx, mid); ctx.lineTo(sx + sw, mid); ctx.stroke(); ctx.setLineDash([]);
      for (const [k, op, lw] of [[1, 0.42, 1.4], [0, 1, 2]]) {
        ctx.strokeStyle = TANG(op); ctx.lineWidth = lw; ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i <= n; i++) {
          const an = TH0 + OM * (T - WIN + WIN * i / n), sn = Math.sin(an), cs = Math.cos(an);
          const v = al * (k ? OM * cs + K * sn : -OM * sn + K * cs), x = sx + sw * i / n, y = mid - v * amp;
          if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
      U.text(ctx, 'input', sx - 14, mid + 5, { size: fs, weight: 560, color: TANG(1), align: 'right' });
      ctx.restore();
    }

    /* the spikes: the same for every member of the orbit */
    const b0 = Math.floor((T - WIN) / BIN), b1 = Math.floor(T / BIN);
    for (let j = 0; j < 6; j++) {
      ctx.fillStyle = BLUE(0.95);
      for (let b = b0; b <= b1; b++) {
        const tb = (b + 0.5) * BIN;
        if (tb < T - WIN || tb > T) continue;
        const an = TH0 + OM * tb;
        if (hash(j + 1, b) < rate(Math.cos(an), Math.sin(an), j) * BIN * 9) ctx.fillRect(sx + (tb - T + WIN) / WIN * sw - 0.8, ry + j * rh, 1.6, rh * 0.74);
      }
    }
    U.text(ctx, 'spikes', sx - 14, ry + 3 * rh + 4, { size: fs, weight: 560, color: BLUE(1), align: 'right' });
    const same = sm(1.3, 1.7, s) * (1 - sm(3.05, 3.35, s));
    if (same > 0.01) U.text(ctx, wide ? 'unchanged' : 'same', sx + sw + 14, ry + 3 * rh + 4, { size: fs, weight: 560, color: W(0.9 * same) });
  }

  /* scene 4: 1543, one path of the Sun, engraved two ways */
  function sky(ctx, a) {
    const { w, h } = G, { cx, bw, fs, H } = L;
    for (const st of stars) {
      const tw = U.RM ? 0.8 : 0.55 + 0.45 * Math.sin(T * st.f + st.ph);
      ctx.fillStyle = 'rgba(255,250,236,' + (a * (0.16 + 0.78 * st.b) * tw).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(st.x * w, st.y * h, st.r, 0, TAU); ctx.fill();
    }
    const D = bw * (wide ? 0.27 : 0.25), Rs = Math.min(bw * (wide ? 0.15 : 0.138), H * 0.24), e = Rs * 0.34, ea = -0.75, cy = 62 + H * 0.47;
    const ex = e * Math.cos(ea), ey = e * Math.sin(ea), ps = U.RM ? 0.9 : 0.62 * T, sx = Math.cos(-ps), sy = Math.sin(-ps);
    const I = op => 'rgba(238,240,251,' + (a * op).toFixed(3) + ')', O = op => GOLD((a * op).toFixed(3));
    const circ = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); };
    [-1, 1].forEach(side => {
      const Ex = cx + side * D, Ey = cy, Cx = Ex + ex, Cy = Ey + ey, Sx = Cx + Rs * sx, Sy = Cy + Rs * sy;
      /* a graduated circle around the Earth, as on an engraved plate */
      const Ro = Rs * 1.48, long = wide ? 11 : 7;
      ctx.strokeStyle = I(0.3); ctx.lineWidth = 0.9; circ(Ex, Ey, Ro); circ(Ex, Ey, Ro + long + 3);
      ctx.beginPath();
      for (let k = 0; k < 72; k++) {
        const an = k / 72 * TAU, r1 = Ro + (k % 6 ? long * 0.45 : long + 3);
        ctx.moveTo(Ex + Ro * Math.cos(an), Ey + Ro * Math.sin(an)); ctx.lineTo(Ex + r1 * Math.cos(an), Ey + r1 * Math.sin(an));
      }
      ctx.stroke();
      /* the line of sight ends on the same mark in both */
      const ux = Sx - Ex, uy = Sy - Ey, ul = Math.hypot(ux, uy);
      ctx.strokeStyle = O(0.5); ctx.setLineDash([1, 5]); ctx.lineCap = 'round'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(Sx, Sy); ctx.lineTo(Ex + ux / ul * Ro, Ey + uy / ul * Ro); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = O(1); ctx.beginPath(); ctx.arc(Ex + ux / ul * Ro, Ey + uy / ul * Ro, 2.4, 0, TAU); ctx.fill();
      ctx.setLineDash([0.1, 6.4]); ctx.strokeStyle = O(0.85); ctx.lineWidth = 2; circ(Cx, Cy, Rs); ctx.setLineDash([]);
      if (side < 0) {
        ctx.strokeStyle = I(0.6); ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(Cx, Cy); ctx.lineTo(Sx, Sy); ctx.stroke();
        ctx.strokeStyle = I(0.9); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(Cx - 5, Cy); ctx.lineTo(Cx + 5, Cy); ctx.moveTo(Cx, Cy - 5); ctx.lineTo(Cx, Cy + 5); ctx.stroke();
      } else {
        const Px = Ex + Rs * sx, Py = Ey + Rs * sy;
        ctx.strokeStyle = I(0.42); ctx.lineWidth = 1.1; circ(Ex, Ey, Rs);
        ctx.strokeStyle = I(0.7); circ(Px, Py, e);
        ctx.strokeStyle = I(0.5); ctx.beginPath(); ctx.moveTo(Ex, Ey); ctx.lineTo(Px, Py); ctx.stroke();
        ctx.strokeStyle = I(0.85); ctx.beginPath(); ctx.moveTo(Px, Py); ctx.lineTo(Sx, Sy); ctx.stroke();
        ctx.fillStyle = I(0.95); ctx.beginPath(); ctx.arc(Px, Py, 2.4, 0, TAU); ctx.fill();
      }
      const gl = ctx.createRadialGradient(Sx, Sy, 0, Sx, Sy, 30);
      gl.addColorStop(0, O(0.7)); gl.addColorStop(0.3, O(0.2)); gl.addColorStop(1, O(0));
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(Sx, Sy, 30, 0, TAU); ctx.fill();
      ctx.fillStyle = O(1); ctx.beginPath(); ctx.arc(Sx, Sy, 7, 0, TAU); ctx.fill();
      ctx.fillStyle = BLUE(a.toFixed(3)); ctx.beginPath(); ctx.arc(Ex, Ey, 5.5, 0, TAU); ctx.fill();
      U.text(ctx, 'Earth', Ex - 11, Ey + 5, { size: fs - 0.5, weight: 500, color: I(0.8), align: 'right' });
      U.text(ctx, side < 0 ? 'eccentric' : 'epicycle', Ex, cy + Ro + long + 38, { size: wide ? 21 : 15, weight: 560, color: I(0.96), align: 'center' });
    });
    U.text(ctx, 'One path of the Sun, two constructions', cx, cy - Rs * 1.48 - (wide ? 52 : 34), { size: fs, weight: 480, color: I(0.72), align: 'center' });
  }

  /* scene 5: a flow with two wells, brief pulses, and silence in between */
  function wells(ctx, a) {
    const { R, sx, sw, sy, sh, fs } = L;
    ctx.save(); ctx.globalAlpha = a;
    shade(ctx, 1, false);
    for (const x of [-1, 1]) { ctx.strokeStyle = GREEN(0.95); ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(X(x), Y(0), 14, 0, TAU); ctx.stroke(); }
    const n0 = Math.round(0.9 / BDT);
    ctx.lineCap = 'round'; ctx.lineWidth = 2.6;
    for (let i = 4; i < n0; i += 4) {
      const p = (C.k - 1 - i + HB * 2) % HB, q = (C.k - 1 - i + 4 + HB * 2) % HB;
      ctx.strokeStyle = W(0.8 * Math.pow(1 - i / n0, 1.5));
      ctx.beginPath(); ctx.moveTo(X(C.hx[q]), Y(C.hy[q])); ctx.lineTo(X(C.hx[p]), Y(C.hy[p])); ctx.stroke();
    }
    const now = C.hu[(C.k - 1 + HB) % HB], px = X(C.x), py = Y(C.y);
    if (now) {
      U.arrow(ctx, px, py, px + now * R * 0.62, py, TANG(1), 2.8, 13);
      halo(ctx, 'u', px + now * R * 0.36, py - 19, TANG(1), maths);
    } else {
      const f = fC(C.x, C.y), sp = Math.hypot(f[0], f[1]);
      if (sp > 0.06) {
        const k = Math.min(R * 0.5, sp * R * 0.32) / sp;
        U.arrow(ctx, px, py, px + f[0] * k, py - f[1] * k, GREEN(1), 2.6, 12);
        halo(ctx, 'F', px + f[0] * k * 0.5, py - 19, GREEN(sm(0.06, 0.4, sp)), maths);
      }
    }
    dot(ctx, px, py);

    /* the input of the last seconds; the silent stretches carry a green line */
    const n = Math.round(CWIN / BDT), h = sh + 10, base = sy + h * 0.52, at = i => C.hu[(C.k - n + i + HB * 2) % HB];
    let run = -1, best = [0, 0];
    ctx.lineCap = 'butt';
    for (let i = 0; i <= n; i++) {
      const silent = i < n && at(i) === 0;
      if (silent && run < 0) run = i;
      if (!silent && run >= 0) {
        const xa = sx + run / n * sw + 3, xb = sx + i / n * sw - 3;
        if (xb > xa) { ctx.strokeStyle = GREEN(1); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xa, base); ctx.lineTo(xb, base); ctx.stroke(); }
        if (xb - xa > best[1] - best[0]) best = [xa, xb];
        run = -1;
      }
    }
    ctx.fillStyle = TANG(1);
    for (let i = 0; i < n; i++) {
      const d = at(i);
      if (d) ctx.fillRect(sx + i / n * sw, d > 0 ? base - h * 0.5 : base, sw / n + 0.6, h * 0.5);
    }
    const lab = wide ? 'zero input: only the flow moves' : 'zero input';
    ctx.font = '520 ' + fs + 'px ' + U.SANS;
    if (ctx.measureText(lab).width < best[1] - best[0] - 10) U.text(ctx, lab, (best[0] + best[1]) / 2, base + 24, { size: fs, weight: 520, color: GREEN(1), align: 'center' });
    U.text(ctx, 'input', sx - 14, base + 5, { size: fs, weight: 560, color: TANG(1), align: 'right' });
    ctx.restore();
  }

  function draw() {
    if (!G) return false;
    const { ctx, w, h } = G, s = sD;
    const al = sm(1.7, 2.4, s), wT = 1 - sm(3.4, 3.8, s), bi = s > 4.2;
    const wS = sm(3.45, 3.9, s) * (1 - sm(4.45, 4.85, s)), wC = sm(4.45, 4.9, s);
    const ok = S.draw({
      ca: [L.cx, L.cy], R: L.R, a: bi ? 0 : al, t: T, wells: bi, gain: bi ? wC : sm(0.4, 1, s) * wT,
      light: [-1.1 + 0.8 * Math.sin(T * 0.17), 1 + 0.5 * Math.cos(T * 0.13)]
    });
    ctx.clearRect(0, 0, w, h);
    if (wS > 0.005) sky(ctx, wS);
    if (wT > 0.005) { ctx.save(); ctx.globalAlpha = wT; toy(ctx, s); ctx.restore(); }
    if (wC > 0.005) wells(ctx, wC);
    return ok;
  }

  /* scroll: the scene is read off the cards' anchors */
  function sAt(yr) {
    const a = anchors, n = a.length;
    if (yr <= a[0]) return (yr - a[0]) / (a[1] - a[0]);
    for (let k = 0; k < n - 1; k++) if (yr <= a[k + 1]) return k + (yr - a[k]) / (a[k + 1] - a[k]);
    return n - 1 + (yr - a[n - 1]) / (a[n - 1] - a[n - 2]);
  }
  U.onMeasure(() => {
    const r = cv.getBoundingClientRect();
    if (!G || wide !== (innerWidth >= 900) || Math.abs(r.width - G.w) > 0.5 || Math.abs(r.height - G.h) > 0.5) { layout(); if (U.RM || !raf) still(); }
    top = U.docY(story); bottom = top + story.offsetHeight; stageH = stage.offsetHeight;
    anchors = blocks.map((b, k) => wide ? U.docY(b) + b.offsetHeight / 2 : U.docY(cards[k]));
  });
  U.onScroll((y, vh) => {
    /* phones: a scene is current when its text starts just under the stage */
    sT = sAt(wide ? y + vh / 2 + 31 : y + stageH + 26);
    const k = Math.round(clamp(sT, 0, 5)), on = Math.abs(sT - k) < 0.42;
    cards.forEach((c, i) => c.classList.toggle('on', on && i === k));
    U.setNight('story', y + 31 >= top && y + 31 <= bottom);
    /* the window opens as the stage arrives */
    if (wide && !U.RM) {
      const p = clamp((y + vh - top) / vh), q = 1 - sm(0.12, 1, p);
      const c = q > 0.001 ? 'inset(0 ' + (q * 9).toFixed(2) + 'vw 0 ' + (q * 9).toFixed(2) + 'vw round ' + (q * 44).toFixed(1) + 'px)' : 'none';
      if (c !== clip) { clip = c; stage.style.clipPath = c; }
    } else if (clip !== 'none') { clip = 'none'; stage.style.clipPath = 'none'; }
    if (U.RM) { const sn = clamp(Math.round(sT), 0, 5); if (sn !== snapped) { snapped = sn; sD = sn; still(); } }
    else start();
  });

  function frame(ts) {
    raf = 0;
    if (U.RM || !onScreen || document.hidden) return;
    const real = last ? (ts - last) / 1000 : 1 / 60, dt = Math.min(0.034, real);
    last = ts; T += dt;
    sD += (sT - sD) * (1 - Math.exp(-dt * 7));
    if (Math.abs(sT - sD) < 0.0005) sD = sT;
    C.acc += dt;
    while (C.acc >= BDT) { cStep(); C.acc -= BDT; }
    if (draw()) S.pace(Math.min(0.1, real));
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf && !U.RM && onScreen && G && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }
  /* a still picture; asked again until the threads are ready */
  function still() { if (!draw() && !raf && near) requestAnimationFrame(() => { if (!raf) still(); }); }
  let near = false;
  new IntersectionObserver(es => { near = es[0].isIntersecting; if (near) { S.start(); if (U.RM) still(); } }, { rootMargin: '80% 0px' }).observe(stage);
  new IntersectionObserver(es => { onScreen = es[0].isIntersecting; if (onScreen) start(); }, { threshold: 0 }).observe(stage);
  document.addEventListener('visibilitychange', start);
  U.onRedraw(() => { snapped = -9; layout(); still(); U.kick(); });

  layout();
  U.measure();
}
}
