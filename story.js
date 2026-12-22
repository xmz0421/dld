{
'use strict';
/* The gauge orbit as a scrolled story. Scroll sets the scene s from 0 to 5:
   0 the data, 1 the flow turns the state, 2 the slide along the orbit, 3 the input turns the state,
   4 the same choice in 1543, 5 inputs that fall silent. silk.js draws the flow of the current member of the orbit;
   this file draws the ring, the state, its forces and the traces over it. Night falls for 1543 only: sky.js draws the
   northern sky, and two engraved plates show one path of the Sun built in two ways. The stage opens from a window
   to the full screen as it arrives. With reduced motion each scene is a still picture. */
const U = window.DLDU;
const { clamp, TAU } = U;
const sm = U.smooth;
const story = U.$('#story'), stage = U.$('#stStage'), cv = U.$('#storyCv'), sk = U.$('#storySilk');
const blocks = story ? U.$$('.st-step', story) : [];

if (story && stage && cv && sk && blocks.length === 6) {
  const cards = blocks.map(b => U.$('.st-card', b));
  const { GREEN, TANG, INK, PAPER, make, halo, dot, trail, cycle, path, maths } = U.pen;
  const S = U.silk(sk, { cap: 1.5, onRestore: () => { S.fit(); start(); } });

  /* the hero's toy model; member a of the orbit has flow (1-a)F_A + aF_B and input a(F_A - F_B) */
  const OM = 1.15, K = 0.9, KC = 1.7, WIN = 6, BIN = 0.05, TH0 = 0.6;
  const fA = (x, y) => { const r2 = x * x + y * y, g = (1 - r2) / (1 + r2); return [x * g - OM * y, y * g + OM * x]; };
  const fB = (x, y) => [-K * x, -K * y];
  const fC = (x, y) => [KC * (x - x * x * x), -KC * 1.3 * y];
  const PHI = [0.3, 1.35, 2.4, 3.45, 4.5, 5.55];
  const rate = (x, y, j) => { const v = 2.3 * (Math.cos(PHI[j]) * x + Math.sin(PHI[j]) * y) - 0.5; return v > 20 ? v : Math.log1p(Math.exp(v)); };
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const BLUE = make(45, 91, 255), GOLD = make(255, 212, 140), IVORY = make(240, 236, 224);

  let G = null, L = null, wide = true, anchors = [0, 1, 2, 3, 4, 5], stageH = 0, top = 0, bottom = 0;
  let sT = 0, sD = 0, T = 0, raf = 0, last = 0, onScreen = false, snapped = -9, clip = '', dusk = -1;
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
    g.addColorStop(0, PAPER(0)); g.addColorStop(1, PAPER(0.86 * a));
    ctx.fillStyle = g; ctx.fillRect(0, y0, w, h - y0);
    if (!up) return;
    g = ctx.createLinearGradient(0, 62, 0, t1);
    g.addColorStop(0, PAPER(0.86 * a)); g.addColorStop(0.62, PAPER(0.72 * a)); g.addColorStop(1, PAPER(0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, t1);
  }

  /* scenes 0 to 3: the ring, its spikes, and the split of the turning */
  function toy(ctx, s) {
    const { R, cx, cy, fs } = L, c = [cx, cy];
    const w1 = sm(0.45, 0.95, s), al = sm(1.7, 2.4, s), th = TH0 + OM * T;
    if (w1 > 0.01) shade(ctx, w1, true);
    if (w1 < 1) { ctx.strokeStyle = INK(0.34 * (1 - w1)); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke(); }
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
        ctx.setLineDash([2, 5]); ctx.strokeStyle = INK(0.5); ctx.lineWidth = 1.4;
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
      if (gw - wa - wb - ctx.measureText(cap).width > 34) U.text(ctx, cap, cx, y, { size: fs, weight: 460, color: U.col('ink2'), align: 'center' });
      ctx.restore();
    }

    /* the input along the path, newest on the right */
    const { sx, sw, sy, sh, ry, rh } = L;
    if (w1 > 0.01) {
      ctx.save(); ctx.globalAlpha *= w1;
      const mid = sy + sh / 2, amp = (sh / 2 - 2) / 1.5, n = 120;
      ctx.strokeStyle = INK(0.28); ctx.lineWidth = 1; ctx.setLineDash([1, 4]);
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
    if (same > 0.01) U.text(ctx, wide ? 'unchanged' : 'same', sx + sw + 14, ry + 3 * rh + 4, { size: fs, weight: 560, color: INK(0.86 * same) });
  }

  /* scene 4: 1543. The sky turns about the pole between two plates; each builds the same path of the Sun around the
     Earth its own way, and the line of sight meets the zodiac at the same degree on both */
  const SIGN = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
  const GLYPH = ['M10 18V8C10 2.6 3 2 3 6C3 8 5 8.8 6 7.6M10 8C10 2.6 17 2 17 6C17 8 15 8.8 14 7.6', 'M14.6 13A4.6 4.6 0 1 1 5.4 13A4.6 4.6 0 1 1 14.6 13M4 2.6C5 7.6 7.6 8.4 10 8.4C12.4 8.4 15 7.6 16 2.6',
    'M3.6 3C8 5 12 5 16.4 3M3.6 17C8 15 12 15 16.4 17M7.4 4.3V15.7M12.6 4.3V15.7', 'M8.4 8A2.4 2.4 0 1 1 3.6 8A2.4 2.4 0 1 1 8.4 8M16.4 12A2.4 2.4 0 1 1 11.6 12A2.4 2.4 0 1 1 16.4 12M3.6 7.6C5 3 12.5 2.8 17 6.2M16.4 12.4C15 17 7.5 17.2 3 13.8',
    'M8.4 13A2.4 2.4 0 1 1 3.6 13A2.4 2.4 0 1 1 8.4 13M7.8 11.4C4.6 6 6.6 2.8 10 2.8C13.6 2.8 14.2 6.4 12.6 9.6C11 12.8 11 17 13.6 17C15.2 17 16.2 16 16.4 14.6', 'M2.6 4.6C4.8 4 5.4 6 5.4 8V15.4M5.4 7C6 4.4 9 4.4 9 7V15.4M9 7C9.6 4.4 12.6 4.4 12.6 7V13.6C12.6 16 14 17.4 16.4 17.8M12.6 8.4C14.2 6.2 17.2 7.4 16.2 10.6C15.2 13.4 12.8 15.4 10.6 16.8',
    'M3 16.4H17M3 12.6H7.6C5 9 6.4 4.6 10 4.6C13.6 4.6 15 9 12.4 12.6H17', 'M2.6 4.6C4.8 4 5.4 6 5.4 8V15M5.4 7C6 4.4 9 4.4 9 7V15M9 7C9.6 4.4 12.6 4.4 12.6 7V13.4C12.6 15.6 14 16.2 17 15.8M15 13.8L17.2 15.8L15 17.8',
    'M4 16L16 4M10 4H16V10M6 9L11 14', 'M2.8 4C5.4 4 6 6 6 9V14M6 9C6.6 5.4 10.6 5 10.6 9V13.6C10.6 17 8 18 6.8 17M10.6 13A2.8 2.8 0 1 1 13.4 15.8C11.6 15.8 10.6 14.6 10.6 13',
    'M3 8.6L6 6L8.6 8.6L11.4 6L14 8.6L17 6M3 14L6 11.4L8.6 14L11.4 11.4L14 14L17 11.4', 'M5 3C8.6 7 8.6 13 5 17M15 3C11.4 7 11.4 13 15 17M4.4 10H15.6'].map(d => new Path2D(d));
  /* where the pole stands, how large the sky is, and the quiet place behind the text */
  function heavens(n) {
    const { w, h } = G, cy = 62 + L.H * (wide ? 0.475 : 0.45);
    return { n, pole: [L.cx, cy], scale: wide ? Math.max(860, h * 1.02) : Math.max(430, w * 1.15), turn: 2.35 + (U.RM ? 0 : T * 0.011), t: T, glow: 1,
      quiet: wide ? [L.x0 - 250, 62 + L.H * 0.5, 330, L.H * 0.5] : null, figures: 1 };
  }
  function sun(ctx, x, y, r, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 5);
    g.addColorStop(0, GOLD(0.5 * a)); g.addColorStop(0.3, GOLD(0.16 * a)); g.addColorStop(1, GOLD(0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 5, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(U.RM ? 0.2 : T * 0.12);
    ctx.fillStyle = GOLD(a); ctx.strokeStyle = GOLD(0.9 * a); ctx.lineWidth = Math.max(0.8, r * 0.13); ctx.lineCap = 'round';
    for (let k = 0; k < 16; k++) {
      ctx.rotate(TAU / 16);
      ctx.beginPath();
      if (k % 2) { ctx.moveTo(r * 1.28, -r * 0.2); ctx.lineTo(r * 2.15, 0); ctx.lineTo(r * 1.28, r * 0.2); ctx.closePath(); ctx.fill(); }
      else { ctx.moveTo(r * 1.3, 0); ctx.bezierCurveTo(r * 1.5, r * 0.26, r * 1.6, -r * 0.26, r * 1.86, 0); ctx.stroke(); }
    }
    ctx.restore();
    const d = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, 0, x, y, r);
    d.addColorStop(0, 'rgba(255,244,214,' + a + ')'); d.addColorStop(1, 'rgba(255,200,112,' + a + ')');
    ctx.fillStyle = d; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  function earth(ctx, x, y, r, a) {
    const d = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x, y, r);
    d.addColorStop(0, 'rgba(150,178,255,' + a + ')'); d.addColorStop(1, 'rgba(56,82,190,' + a + ')');
    ctx.fillStyle = d; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = IVORY(0.62 * a); ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.34, -0.4, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y, r * 0.38, r, -0.4, 0, TAU); ctx.stroke();
    ctx.strokeStyle = IVORY(0.95 * a); ctx.lineWidth = 1.1; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  }
  /* the frame of a plate: a dark field, a scale of degrees in alternating bars, and the band of the zodiac */
  function plate(ctx, x, y, R, bar, band, a) {
    const circ = r => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); }, R1 = R + bar, R2 = R1 + band;
    const g = ctx.createRadialGradient(x, y, 0, x, y, R2);
    g.addColorStop(0, 'rgba(12,16,44,' + 0.84 * a + ')'); g.addColorStop(0.8, 'rgba(10,14,38,' + 0.74 * a + ')'); g.addColorStop(1, 'rgba(10,14,38,' + 0.66 * a + ')');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R2 + 4, 0, TAU); ctx.fill();
    ctx.strokeStyle = GOLD(0.62 * a); ctx.lineWidth = 0.9; circ(R); circ(R1); circ(R2);
    ctx.strokeStyle = GOLD(0.34 * a); ctx.lineWidth = 0.8; circ(R2 + 4);
    ctx.strokeStyle = GOLD(0.6 * a); ctx.lineWidth = bar; ctx.lineCap = 'butt';
    for (let k = 0; k < 72; k += 2) { ctx.beginPath(); ctx.arc(x, y, R + bar / 2, -(k + 1) / 72 * TAU, -k / 72 * TAU); ctx.stroke(); }
    ctx.lineWidth = 0.9; ctx.strokeStyle = GOLD(0.5 * a);
    ctx.beginPath();
    for (let k = 0; k < 12; k++) { const an = -k / 12 * TAU; ctx.moveTo(x + R1 * Math.cos(an), y + R1 * Math.sin(an)); ctx.lineTo(x + R2 * Math.cos(an), y + R2 * Math.sin(an)); }
    ctx.stroke();
    if (band < 11) return;
    const z = band * 0.62 / 20; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = IVORY(0.86 * a);
    GLYPH.forEach((p, k) => {
      const an = -(k + 0.5) / 12 * TAU, r = (R1 + R2) / 2;
      ctx.save(); ctx.translate(x + r * Math.cos(an), y + r * Math.sin(an)); ctx.rotate(an + Math.PI / 2); ctx.scale(z, z); ctx.translate(-10, -10);
      ctx.lineWidth = 1.05 / z; ctx.stroke(p); ctx.restore();
    });
  }
  function sky(ctx, a, f) {
    const { w, h } = G, { cx, bw, fs, H } = L, q = f.quiet;
    f.dim = (x, y) => (q ? 0.2 + 0.8 * sm(0.55, 1.2, Math.hypot((x - q[0]) / q[2], (y - q[1]) / q[3])) : 1) * (1 - 0.9 * sm(h * 0.8, h * 0.97, y));
    U.sky(ctx, w, h, f, a);
    if (!U.RM) U.meteor(ctx, w, h, T, a);
    const bar = wide ? 4.5 : 3, band = wide ? 22 : 10, cy = f.pole[1];
    const Rs = Math.min((bw * (wide ? 0.262 : 0.243) - bar - band - 6) / 1.46, (H * (wide ? 0.34 : 0.3) - bar - band) / 1.46), D = Rs * 1.46 + bar + band + (wide ? 15 : 5), Ro = Rs * 1.46;
    const e = Rs * 0.34, ea = -0.75, ex = e * Math.cos(ea), ey = e * Math.sin(ea), ps = U.RM ? 0.9 : 0.9 + 0.24 * T, sx = Math.cos(-ps), sy = Math.sin(-ps);
    const circ = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); }, line = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
    [-1, 1].forEach(side => {
      const Ex = cx + side * D, Ey = cy, Cx = Ex + ex, Cy = Ey + ey, Sx = Cx + Rs * sx, Sy = Cy + Rs * sy;
      plate(ctx, Ex, Ey, Ro, bar, band, a);
      /* the line of sight, and its mark on the scale */
      const ux = Sx - Ex, uy = Sy - Ey, ul = Math.hypot(ux, uy), vx = ux / ul, vy = uy / ul;
      ctx.lineCap = 'round'; ctx.setLineDash([1, 4.6]); ctx.strokeStyle = GOLD(0.62 * a); ctx.lineWidth = 1.2; line(Sx, Sy, Ex + vx * Ro, Ey + vy * Ro); ctx.setLineDash([]);
      ctx.strokeStyle = GOLD(0.95 * a); ctx.lineWidth = 1.6; line(Ex + vx * (Ro - 1), Ey + vy * (Ro - 1), Ex + vx * (Ro + bar + band + 4), Ey + vy * (Ro + bar + band + 4));
      /* the path of the Sun, the same in both */
      ctx.setLineDash([0.1, wide ? 6.2 : 4.6]); ctx.strokeStyle = GOLD(0.9 * a); ctx.lineWidth = wide ? 2 : 1.6; circ(Cx, Cy, Rs); ctx.setLineDash([]);
      ctx.lineWidth = 1.1;
      if (side < 0) {
        ctx.strokeStyle = IVORY(0.34 * a); line(Ex, Ey, Cx, Cy);
        ctx.strokeStyle = IVORY(0.72 * a); line(Cx, Cy, Sx, Sy);
        ctx.strokeStyle = IVORY(0.95 * a); ctx.lineWidth = 1.4; line(Cx - 5, Cy, Cx + 5, Cy); line(Cx, Cy - 5, Cx, Cy + 5);
      } else {
        const Px = Ex + Rs * sx, Py = Ey + Rs * sy;
        ctx.strokeStyle = IVORY(0.42 * a); circ(Ex, Ey, Rs); line(Ex, Ey, Px, Py);
        ctx.strokeStyle = IVORY(0.8 * a); circ(Px, Py, e); line(Px, Py, Sx, Sy);
        ctx.fillStyle = IVORY(a); ctx.beginPath(); ctx.arc(Px, Py, 2.4, 0, TAU); ctx.fill();
      }
      earth(ctx, Ex, Ey, wide ? 8.5 : 5.5, a); sun(ctx, Sx, Sy, wide ? 7.5 : 4.8, a);
      /* the prediction: where on the zodiac the Sun stands */
      const lon = ((Math.atan2(-uy, ux) / TAU * 360) % 360 + 360) % 360, y1 = cy + Ro + bar + band + (wide ? 40 : 28);
      U.text(ctx, side < 0 ? 'eccentric' : 'epicycle', Ex, y1, { size: wide ? 25 : 18, weight: 380, italic: true, font: U.SERIF, color: IVORY(a), align: 'center' });
      U.text(ctx, SIGN[Math.floor(lon / 30)] + ' ' + (Math.floor(lon % 30 / 5) * 5) + '°', Ex, y1 + (wide ? 25 : 19), { size: fs, weight: 480, color: GOLD(0.92 * a), align: 'center' });
    });
    U.text(ctx, wide ? 'One path of the Sun, two constructions' : 'One path, two constructions', cx, cy - Ro - bar - band - (wide ? 30 : 18), { size: fs, weight: 480, color: IVORY(0.82 * a), align: 'center' });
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
      ctx.strokeStyle = INK(0.75 * Math.pow(1 - i / n0, 1.5));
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
    const al = sm(1.7, 2.4, s), n = sm(3.36, 3.72, s) * (1 - sm(4.4, 4.78, s)), bi = s > 4.1;
    const wT = 1 - sm(3.3, 3.52, s), wS = sm(3.56, 3.84, s) * (1 - sm(4.34, 4.56, s)), wC = sm(4.56, 4.86, s), f = n > 0 ? heavens(n) : null;
    const ok = S.draw({
      ca: [L.cx, L.cy], R: L.R, a: bi ? 0 : al, t: T, wells: bi, gain: bi ? wC : sm(0.4, 1, s) * (1 - sm(3.5, 3.72, s)),
      light: [-1.1 + 0.8 * Math.sin(T * 0.17), 1 + 0.5 * Math.cos(T * 0.13)], sky: f
    });
    if (Math.abs(n - dusk) > 0.002 || (n !== dusk && (n === 0 || n === 1))) {
      dusk = n;
      stage.style.setProperty('--d', (1 - sm(0.42, 0.72, n)).toFixed(3));
      story.classList.toggle('dusk', n > 0.5);
      hush();
    }
    ctx.clearRect(0, 0, w, h);
    if (wS > 0.005 && f) sky(ctx, wS, f);
    if (wT > 0.005) { ctx.save(); ctx.globalAlpha = wT; toy(ctx, s); ctx.restore(); }
    if (wC > 0.005) wells(ctx, wC);
    return ok;
  }
  /* the header follows the night */
  let inside = false;
  const hush = () => U.setNight('story', inside && dusk > 0.62);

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
    inside = y + 31 >= top && y + 31 <= bottom; hush();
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
  new IntersectionObserver(es => { near = es[0].isIntersecting; if (near) { S.start(); S.start('sky'); if (U.RM) still(); } }, { rootMargin: '80% 0px' }).observe(stage);
  new IntersectionObserver(es => { onScreen = es[0].isIntersecting; if (onScreen) start(); }, { threshold: 0 }).observe(stage);
  document.addEventListener('visibilitychange', start);
  U.onRedraw(() => { snapped = -9; layout(); still(); U.kick(); });

  layout();
  U.measure();
}
}
