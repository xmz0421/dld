{
'use strict';
/* The gauge orbit as a scrolled story. Scroll sets the scene s from 0 to 5:
   0 the data, 1 the flow turns the state, 2 the slide along the orbit, 3 the input turns the state,
   4 the same choice in 1543, 5 inputs that fall silent. The flow, the state and the stars move on their own;
   with reduced motion each scene is drawn still. */
const U = window.DLDU;
const { clamp, TAU } = U;
const sm = U.smooth;
const story = U.$('#story'), stage = U.$('#stStage'), cv = U.$('#storyCv');
const blocks = story ? U.$$('.st-step', story) : [];

if (story && stage && cv && blocks.length === 6) {
  const cards = blocks.map(b => U.$('.st-card', b));

  /* the hero's toy model; member a of the orbit has flow (1-a)F_A + aF_B and input a(F_A - F_B) */
  const OM = 1.15, K = 0.9, KC = 1.7, HN = 7, WIN = 6, BIN = 0.05;
  const fA = (x, y) => { const r2 = x * x + y * y, g = (1 - r2) / (1 + r2); return [x * g - OM * y, y * g + OM * x]; };
  const fB = (x, y) => [-K * x, -K * y];
  const fC = (x, y) => [KC * (x - x * x * x), -KC * 1.3 * y];
  const PHI = [0.3, 1.35, 2.4, 3.45, 4.5, 5.55];
  const rate = (x, y, j) => { const v = 2.3 * (Math.cos(PHI[j]) * x + Math.sin(PHI[j]) * y) - 0.5; return v > 20 ? v : Math.log1p(Math.exp(v)); };
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const TH0 = 0.6;

  let G = null, L = null, wide = true, anchors = [0, 1, 2, 3, 4, 5], stageH = 0, top = 0, bottom = 0;
  let sT = 0, sD = 0, T = 0, raf = 0, last = 0, onScreen = false, snapped = -9, bgKey = '';
  let seedV = 2024;
  const rnd = () => { seedV = (seedV * 16807) % 2147483647; return seedV / 2147483647; };
  const stars = Array.from({ length: 170 }, () => ({ x: rnd(), y: rnd(), r: 0.45 + rnd() * rnd() * 1.7, f: 0.5 + rnd() * 2.2, ph: rnd() * TAU, b: rnd() }));

  /* the two-well scene: brief pulses that alternate in sign, and silence between them */
  const BDT = 1 / 120, PER = 3.4, PW = 0.15, PU = 9, HB = Math.round(7.5 / BDT), CWIN = 7.2;
  const C = { x: -1, y: 0, t: 0, acc: 0, hx: new Float32Array(HB), hu: new Int8Array(HB), k: 0 };
  const pulse = t => { const ph = t % (2 * PER), dir = ph < PER ? 1 : -1; return (ph % PER) < PW ? dir : 0; };
  function cStep() {
    const d = pulse(C.t), f = fC(C.x, C.y);
    C.x += (f[0] + d * PU) * BDT; C.y += (f[1] + d * 1.1) * BDT; C.t += BDT;
    C.hx[C.k] = C.x; C.hu[C.k] = d; C.k = (C.k + 1) % HB;
  }
  while (C.t < 9.6) cStep();

  /* particles of the current flow */
  const P = { n: 0 };
  const VMAX = 2.6;
  function field(x, y, al, bi) {
    let vx, vy;
    if (bi) { const c = fC(x, y); vx = c[0]; vy = c[1]; } else { const a = fA(x, y), b = fB(x, y); vx = a[0] + (b[0] - a[0]) * al; vy = a[1] + (b[1] - a[1]) * al; }
    const sp = Math.hypot(vx, vy);
    if (sp > VMAX) { vx *= VMAX / sp; vy *= VMAX / sp; }
    return [vx, vy];
  }
  function spawn(i) {
    const x = L.dx0 + rnd() * (L.dx1 - L.dx0), y = L.dy0 + rnd() * (L.dy1 - L.dy0);
    P.x[i] = x; P.y[i] = y; P.age[i] = 0; P.life[i] = 1.2 + rnd() * 2.6;
    for (let j = 0; j < HN; j++) { P.hx[i * HN + j] = x; P.hy[i * HN + j] = y; }
  }
  function seed(n) {
    P.n = n; P.k = 0;
    P.x = new Float32Array(n); P.y = new Float32Array(n); P.age = new Float32Array(n); P.life = new Float32Array(n);
    P.hx = new Float32Array(n * HN); P.hy = new Float32Array(n * HN);
    for (let i = 0; i < n; i++) { spawn(i); P.age[i] = rnd() * P.life[i]; }
  }
  function pStep(dt, al, bi) {
    P.k = (P.k + 1) % HN;
    for (let i = 0; i < P.n; i++) {
      let x = P.x[i], y = P.y[i];
      const v = field(x, y, al, bi);
      x += v[0] * dt; y += v[1] * dt; P.age[i] += dt;
      const sink = bi ? ((x - 1) * (x - 1) + y * y < 0.003 || (x + 1) * (x + 1) + y * y < 0.003) : (al > 0.6 && x * x + y * y < 0.004);
      if (P.age[i] > P.life[i] || sink || x < L.dx0 - 0.4 || x > L.dx1 + 0.4 || y < L.dy0 - 0.4 || y > L.dy1 + 0.4) { spawn(i); continue; }
      P.x[i] = x; P.y[i] = y; P.hx[i * HN + P.k] = x; P.hy[i * HN + P.k] = y;
    }
  }

  /* layout: on wide screens the figure sits to the right of the cards */
  function layout() {
    // Resize can request a redraw before the next scroll measurement.
    wide = innerWidth >= 900;
    G = U.fit(cv, 1.75);
    const { w, h } = G;
    let x0 = 0, x1 = w;
    if (wide) { const m = Math.max(28, (w - 1180) / 2 + 28); x0 = m + 420 + 36; x1 = w - m; }
    const bw = x1 - x0;
    const R = Math.max(1, wide ? Math.min(bw * 0.25, h * 0.2) : Math.min(w * 0.27, h * 0.19));
    const cx = (x0 + x1) / 2, cy = h * (wide ? 0.45 : 0.42);
    L = { x0, x1, bw, R, cx, cy, w, h, fs: wide ? 13.5 : 12 };
    L.dx0 = -cx / R - 0.2; L.dx1 = (w - cx) / R + 0.2; L.dy0 = -(h - cy) / R - 0.2; L.dy1 = cy / R + 0.2;
    L.sw = Math.min(R * 2.6, bw - 90); L.sx = cx - L.sw / 2;
    L.sy = cy + R + (wide ? 36 : 26); L.sh = wide ? 40 : 30;
    L.ry = L.sy + L.sh + (wide ? 24 : 18); L.rh = wide ? 9 : 7;
    const n = Math.round(clamp(w * h / 1700, 240, 720));
    if (P.n !== n) seed(n); else for (let i = 0; i < P.n; i++) spawn(i);
  }
  const X = x => L.cx + x * L.R, Y = y => L.cy - y * L.R;

  /* the stage colour follows the scene */
  const KF = [[0.3, 'bg'], [0.95, 'tint-a'], [1.7, 'tint-a'], [2.4, 'tint-b'], [3.42, 'tint-b'], [3.85, 'night'], [4.48, 'night'], [4.92, 'field-g']];
  function bgAt(s) {
    if (s <= KF[0][0]) return U.C[KF[0][1]];
    for (let i = 0; i < KF.length - 1; i++) {
      const a = KF[i], b = KF[i + 1];
      if (s <= b[0]) { const t = sm(a[0], b[0], s), A = U.C[a[1]], B = U.C[b[1]]; return [0, 1, 2].map(j => Math.round(A[j] + (B[j] - A[j]) * t)); }
    }
    return U.C[KF[KF.length - 1][1]];
  }

  function halo(ctx, str, x, y, o, bg) {
    ctx.font = (o.italic ? 'italic ' : '') + (o.weight || 600) + ' ' + (o.size || L.fs) + 'px ' + (o.font || U.SANS);
    ctx.textAlign = o.align || 'left'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = bg; ctx.strokeText(str, x, y);
    ctx.fillStyle = o.color; ctx.fillText(str, x, y);
  }
  /* a right-aligned label that breaks onto two lines when it would run off the left edge */
  function halo2(ctx, str, x, y, o, bg) {
    ctx.font = (o.weight || 600) + ' ' + (o.size || L.fs) + 'px ' + U.SANS;
    if (x - ctx.measureText(str).width >= 6) return halo(ctx, str, x, y, o, bg);
    const ws = str.split(' '), h = Math.floor(ws.length / 2), lh = (o.size || L.fs) * 1.25;
    halo(ctx, ws.slice(0, h).join(' '), x, y - lh / 2, o, bg);
    halo(ctx, ws.slice(h).join(' '), x, y + lh / 2, o, bg);
  }
  function ring(ctx, r, color, width, dash) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || []);
    ctx.beginPath(); ctx.arc(L.cx, L.cy, Math.max(0, r), 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  }
  function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }

  function particles(ctx, a) {
    ctx.strokeStyle = U.col('green', (U.dark ? 0.5 : 0.4) * a); ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < P.n; i++) {
      for (let j = 0; j < HN; j++) {
        const q = i * HN + (P.k + 1 + j) % HN, x = X(P.hx[q]), y = Y(P.hy[q]);
        if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
    }
    ctx.stroke();
    ctx.fillStyle = U.col('green', 0.85 * a);
    for (let i = 0; i < P.n; i++) ctx.fillRect(X(P.x[i]) - 1.1, Y(P.y[i]) - 1.1, 2.2, 2.2);
  }
  function streams(ctx, a, al, bi) {
    const gap = Math.max(30, L.R * 0.3) / L.R;
    ctx.strokeStyle = U.col('green', 0.5 * a); ctx.fillStyle = U.col('green', 0.7 * a); ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    for (let gx = L.dx0; gx < L.dx1; gx += gap) {
      for (let gy = L.dy0; gy < L.dy1; gy += gap) {
        let x = gx + gap * 0.3 * Math.sin(gy * 7.1), y = gy + gap * 0.3 * Math.cos(gx * 5.3);
        ctx.beginPath(); ctx.moveTo(X(x), Y(y));
        let v = field(x, y, al, bi);
        for (let k = 0; k < 16; k++) { v = field(x, y, al, bi); const sp = Math.hypot(v[0], v[1]) || 1, hh = Math.min(0.03, 0.05 / sp); x += v[0] * hh; y += v[1] * hh; ctx.lineTo(X(x), Y(y)); }
        ctx.stroke();
        const an = Math.atan2(-v[1], v[0]), px = X(x), py = Y(y);
        ctx.beginPath(); ctx.moveTo(px + Math.cos(an) * 4, py + Math.sin(an) * 4);
        ctx.lineTo(px + Math.cos(an + 2.5) * 4, py + Math.sin(an + 2.5) * 4); ctx.lineTo(px + Math.cos(an - 2.5) * 4, py + Math.sin(an - 2.5) * 4);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  /* scenes 0 to 3: the ring, its spikes, and the split of the turning */
  function toy(ctx, s, bg) {
    const { R, cx, cy, fs } = L;
    const w1 = sm(0.45, 0.95, s), al = sm(1.7, 2.4, s), th = TH0 + OM * T;
    ring(ctx, R, U.col('ink', 0.5 * (1 - w1)), 2.4);
    ring(ctx, R, U.col('green-ink', w1 * (1 - al)), 2.6);
    ring(ctx, R, U.col('orange-ink', w1 * al), 2.6, [2.5, 7]);
    if (al > 0.01) {
      ctx.fillStyle = U.col('green-ink', w1 * al); ctx.beginPath(); ctx.arc(cx, cy, 5, 0, TAU); ctx.fill();
      halo(ctx, 'rest', cx + 10, cy + 14, { color: U.col('green-ink', w1 * al) }, bg);
    }
    const lx = cx - R * Math.cos(0.75) - 10, ly = cy + R * Math.sin(0.75) + 14;
    if (w1 < 0.99) halo2(ctx, 'path of the state', lx, ly, { color: U.col('ink2', 1 - w1), align: 'right' }, bg);
    if (w1 * (1 - al) > 0.01) halo2(ctx, 'limit cycle of F', lx, ly, { color: U.col('green-ink', w1 * (1 - al)), align: 'right' }, bg);
    if (w1 * al > 0.01) halo2(ctx, 'path held by the input', lx, ly, { color: U.col('orange-ink', w1 * al), align: 'right' }, bg);

    /* the state, its recent path, and F + Bu at the state */
    ctx.lineCap = 'round';
    for (let i = 0; i < 22; i++) {
      ctx.strokeStyle = U.col('ink', 0.55 * (1 - i / 22)); ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.arc(cx, cy, R, -(th - i * 0.045), -(th - (i + 1) * 0.045), false); ctx.stroke();
    }
    const zx = Math.cos(th), zy = Math.sin(th), px = X(zx), py = Y(zy);
    if (w1 > 0.01) {
      const Lr = R * 0.46, a = fA(zx, zy), b = fB(zx, zy);
      const F = [a[0] + (b[0] - a[0]) * al, a[1] + (b[1] - a[1]) * al], u = [(a[0] - b[0]) * al, (a[1] - b[1]) * al];
      ctx.save(); ctx.globalAlpha = w1;
      ctx.setLineDash([3, 5]); ctx.strokeStyle = U.col('ink', 0.5); ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + a[0] * Lr, py - a[1] * Lr); ctx.stroke(); ctx.setLineDash([]);
      const fx = px + F[0] * Lr, fy = py - F[1] * Lr;
      U.arrow(ctx, px, py, fx, fy, U.col('green-ink'), 3.2, 12);
      if (al > 0.02) U.arrow(ctx, fx, fy, fx + u[0] * Lr, fy - u[1] * Lr, U.col('orange-ink'), 3.2, 12);
      const fl = Math.hypot(F[0], F[1]) || 1;
      halo(ctx, 'F', (px + fx) / 2 + (F[1] / fl) * 15, (py + fy) / 2 + (F[0] / fl) * 15, { size: 19, italic: true, weight: 400, font: U.MATH, color: U.col('green-ink'), align: 'center' }, bg);
      if (al > 0.15) { const ul = Math.hypot(u[0], u[1]) || 1; halo(ctx, 'u', fx + u[0] * Lr * 0.5 + (u[1] / ul) * 15, fy - u[1] * Lr * 0.5 + (u[0] / ul) * 15, { size: 19, italic: true, weight: 400, font: U.MATH, color: U.col('orange-ink'), align: 'center' }, bg); }
      ctx.restore();
    }
    ctx.fillStyle = U.col('ink'); ctx.strokeStyle = bg; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(px, py, 7, 0, TAU); ctx.fill(); ctx.stroke();

    /* who does the turning */
    if (w1 > 0.01) {
      ctx.save(); ctx.globalAlpha = w1;
      const gw = Math.min(R * 2.3, 340), gx = cx - gw / 2, gh = wide ? 12 : 10, gy = cy - R - (wide ? 46 : 36);
      const cut = gx + gw * (1 - al);
      ctx.fillStyle = U.col('green'); rrect(ctx, gx, gy, gw, gh, gh / 2); ctx.fill();
      if (al > 0.002) {
        ctx.save(); ctx.beginPath(); ctx.rect(cut, gy - 1, gx + gw - cut + 1, gh + 2); ctx.clip();
        ctx.fillStyle = U.col('orange'); rrect(ctx, gx, gy, gw, gh, gh / 2); ctx.fill(); ctx.restore();
        ctx.fillStyle = bg; ctx.fillRect(cut - 1, gy - 2, 2, gh + 4);
      }
      U.text(ctx, 'flow ' + Math.round((1 - al) * 100) + '%', gx, gy - 8, { size: fs, weight: 700, color: U.col('green-ink') });
      U.text(ctx, 'input ' + Math.round(al * 100) + '%', gx + gw, gy - 8, { size: fs, weight: 700, color: U.col('orange-ink'), align: 'right' });
      /* the middle caption moves above the bar when the bar is too short for all three labels */
      ctx.font = '700 ' + fs + 'px ' + U.SANS;
      const room = gw - ctx.measureText('flow 100%').width - ctx.measureText('input 100%').width;
      ctx.font = '500 ' + (fs - 1) + 'px ' + U.SANS;
      const mid = room - ctx.measureText('share of the turning').width > 28;
      U.text(ctx, 'share of the turning', cx, mid ? gy - 8 : gy - 14 - fs, { size: fs - 1, weight: 500, color: U.col('ink2'), align: 'center' });
      ctx.restore();
    }

    /* the input along the path, newest on the right */
    const { sx, sw, sy, sh, ry, rh } = L;
    if (w1 > 0.01) {
      ctx.save(); ctx.globalAlpha = w1;
      const mid = sy + sh / 2, amp = (sh / 2 - 3) / 1.55, n = 120;
      ctx.strokeStyle = U.col('ink', 0.22); ctx.lineWidth = 1; ctx.setLineDash([2, 4]);
      ctx.beginPath(); ctx.moveTo(sx, mid); ctx.lineTo(sx + sw, mid); ctx.stroke(); ctx.setLineDash([]);
      for (const [c, op, lw] of [[1, 0.45, 1.6], [0, 1, 2.2]]) {
        ctx.strokeStyle = U.col('orange-ink', op); ctx.lineWidth = lw; ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i <= n; i++) {
          const t = T - WIN + WIN * i / n, an = TH0 + OM * t, sn = Math.sin(an), cs = Math.cos(an);
          const v = al * (c ? OM * cs + K * sn : -OM * sn + K * cs), x = sx + sw * i / n, y = mid - v * amp;
          if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
      U.text(ctx, 'input', sx - 10, mid + 4, { size: fs, weight: 650, color: U.col('orange-ink'), align: 'right' });
      ctx.restore();
    }

    /* the spikes: the same for every member of the orbit */
    const b0 = Math.floor((T - WIN) / BIN), b1 = Math.floor(T / BIN);
    ctx.fillStyle = U.col('blue', 0.9);
    for (let j = 0; j < 6; j++) {
      for (let b = b0; b <= b1; b++) {
        const tb = (b + 0.5) * BIN;
        if (tb < T - WIN || tb > T) continue;
        const an = TH0 + OM * tb;
        if (hash(j + 1, b) < rate(Math.cos(an), Math.sin(an), j) * BIN * 9) ctx.fillRect(sx + (tb - T + WIN) / WIN * sw - 1, ry + j * rh, 2, rh * 0.72);
      }
    }
    U.text(ctx, 'spikes', sx - 10, ry + 3 * rh + 3, { size: fs, weight: 650, color: U.col('blue'), align: 'right' });
    const same = sm(1.3, 1.7, s) * (1 - sm(3.05, 3.35, s));
    if (same > 0.01) {
      const yy = ry - (wide ? 9 : 8), tw = U.text(ctx, 'unchanged', sx + sw, yy + 4, { size: fs - 0.5, weight: 700, color: U.col('green-ink', same), align: 'right' });
      const cx0 = sx + sw - tw - 16;
      ctx.strokeStyle = U.col('green-ink', same); ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(cx0, yy); ctx.lineTo(cx0 + 4, yy + 4); ctx.lineTo(cx0 + 11, yy - 4); ctx.stroke();
    }
  }

  /* scene 4: 1543, one path of the Sun drawn two ways */
  function sky(ctx, a) {
    const { w, h } = G, { R, cx, cy, bw, fs } = L;
    for (const st of stars) {
      const tw = U.RM ? 0.8 : 0.55 + 0.45 * Math.sin(T * st.f + st.ph);
      ctx.fillStyle = 'rgba(255,255,255,' + (a * (0.22 + 0.78 * st.b) * tw).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(st.x * w, st.y * h, st.r, 0, TAU); ctx.fill();
    }
    const D = Math.min(bw * 0.25, R * 1.45), Rs = Math.min(R * 0.78, bw * 0.16), e = Rs * 0.32, ea = -0.75;
    const ex = e * Math.cos(ea), ey = e * Math.sin(ea), ps = (U.RM ? 0.9 : 0.62 * T), sx = Math.cos(-ps), sy = Math.sin(-ps);
    const W = op => 'rgba(238,240,251,' + (a * op).toFixed(3) + ')', GOLD = op => 'rgba(255,209,102,' + (a * op).toFixed(3) + ')';
    [-1, 1].forEach(side => {
      const Ex = cx + side * D, Ey = cy;
      const Cx = Ex + ex, Cy = Ey + ey, Sx = Cx + Rs * sx, Sy = Cy + Rs * sy;
      ctx.setLineDash([2.5, 6]); ctx.strokeStyle = GOLD(0.55); ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(Cx, Cy, Rs, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      if (side < 0) {
        ctx.strokeStyle = W(0.55); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(Cx, Cy); ctx.lineTo(Sx, Sy); ctx.stroke();
        ctx.strokeStyle = W(0.85); ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(Cx - 5, Cy - 5); ctx.lineTo(Cx + 5, Cy + 5); ctx.moveTo(Cx + 5, Cy - 5); ctx.lineTo(Cx - 5, Cy + 5); ctx.stroke();
      } else {
        const Px = Ex + Rs * sx, Py = Ey + Rs * sy;
        ctx.strokeStyle = W(0.28); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(Ex, Ey, Rs, 0, TAU); ctx.stroke();
        ctx.strokeStyle = W(0.5); ctx.beginPath(); ctx.arc(Px, Py, e, 0, TAU); ctx.stroke();
        ctx.strokeStyle = W(0.45); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(Ex, Ey); ctx.lineTo(Px, Py); ctx.stroke();
        ctx.strokeStyle = W(0.75); ctx.beginPath(); ctx.moveTo(Px, Py); ctx.lineTo(Sx, Sy); ctx.stroke();
        ctx.fillStyle = W(0.85); ctx.beginPath(); ctx.arc(Px, Py, 2.6, 0, TAU); ctx.fill();
      }
      const gl = ctx.createRadialGradient(Sx, Sy, 0, Sx, Sy, 22);
      gl.addColorStop(0, GOLD(0.55)); gl.addColorStop(1, GOLD(0));
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(Sx, Sy, 22, 0, TAU); ctx.fill();
      ctx.fillStyle = GOLD(1); ctx.beginPath(); ctx.arc(Sx, Sy, 7, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(127,155,255,' + a.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(Ex, Ey, 6, 0, TAU); ctx.fill();
      U.text(ctx, 'Earth', Ex - 10, Ey + 4, { size: fs - 1, weight: 600, color: W(0.75), align: 'right' });
      U.text(ctx, side < 0 ? 'eccentric' : 'epicycle', Ex + ex, Cy + Rs + 30, { size: fs + 1.5, weight: 720, color: W(0.92), align: 'center' });
    });
    U.text(ctx, 'One path of the Sun, two constructions', cx, cy + ey - Rs - 26, { size: fs, weight: 600, color: W(0.7), align: 'center' });
  }

  /* scene 5: a flow with two wells, brief pulses, and silence in between */
  function wells(ctx, a, bg) {
    const { R, sx, sw, sy, fs } = L;
    ctx.save(); ctx.globalAlpha = a;
    for (const x of [-1, 1]) { ctx.strokeStyle = U.col('green-ink'); ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(X(x), Y(0), 11, 0, TAU); ctx.stroke(); }
    halo(ctx, 'two stable states of F', L.cx, Y(0) - R * 0.62, { color: U.col('green-ink'), align: 'center' }, bg);
    const last = C.hu[(C.k - 1 + HB) % HB], px = X(C.x), py = Y(C.y);
    if (last) {
      U.arrow(ctx, px, py, px + last * R * 0.62, py, U.col('orange-ink'), 3.4, 13);
      halo(ctx, 'u', px + last * R * 0.36, py - 16, { size: 19, italic: true, weight: 400, font: U.MATH, color: U.col('orange-ink'), align: 'center' }, bg);
    } else {
      const f = fC(C.x, C.y), sp = Math.hypot(f[0], f[1]);
      if (sp > 0.06) {
        const k = Math.min(R * 0.5, sp * R * 0.32) / sp;
        U.arrow(ctx, px, py, px + f[0] * k, py - f[1] * k, U.col('green-ink'), 3.2, 12);
        halo(ctx, 'F', px + f[0] * k * 0.5, py - 16, { size: 19, italic: true, weight: 400, font: U.MATH, color: U.col('green-ink'), align: 'center' }, bg);
      }
    }
    ctx.fillStyle = U.col('ink'); ctx.strokeStyle = bg; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(px, py, 7, 0, TAU); ctx.fill(); ctx.stroke();

    /* the input of the last seconds; silent stretches shaded */
    const n = Math.round(CWIN / BDT), h = L.sh + 14, y0 = sy, mid = y0 + h * 0.58;
    const at = i => C.hu[(C.k - n + i + HB * 2) % HB];
    let run = -1, best = [0, 0];
    ctx.fillStyle = U.col('green', 0.16);
    for (let i = 0; i <= n; i++) {
      const silent = i < n && at(i) === 0;
      if (silent && run < 0) run = i;
      if (!silent && run >= 0) {
        const xa = sx + run / n * sw, xb = sx + i / n * sw;
        rrect(ctx, xa + 1.5, y0, Math.max(0, xb - xa - 3), h, 7); ctx.fill();
        if (xb - xa > best[1] - best[0]) best = [xa, xb];
        run = -1;
      }
    }
    ctx.strokeStyle = U.col('ink', 0.25); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(sx, mid); ctx.lineTo(sx + sw, mid); ctx.stroke();
    ctx.strokeStyle = U.col('orange-ink'); ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < n; i++) { const x = sx + i / n * sw, y = mid - at(i) * h * 0.5; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.stroke();
    const lab = 'u = 0: only the flow moves';
    ctx.font = '650 ' + (fs - 0.5) + 'px ' + U.SANS;
    if (ctx.measureText(lab).width < best[1] - best[0] - 16) U.text(ctx, lab, (best[0] + best[1]) / 2, y0 + 15, { size: fs - 0.5, weight: 650, color: U.col('green-ink'), align: 'center' });
    U.text(ctx, 'input', sx - 10, mid + 4, { size: fs, weight: 650, color: U.col('orange-ink'), align: 'right' });
    ctx.restore();
  }

  function draw() {
    if (!G) return;
    const { ctx, w, h } = G, s = sD;
    const c = bgAt(s), bg = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    if (bg !== bgKey) { bgKey = bg; story.style.backgroundColor = bg; }
    const al = sm(1.7, 2.4, s), w1 = sm(0.45, 0.95, s), wT = 1 - sm(3.4, 3.8, s);
    const wS = sm(3.45, 3.9, s) * (1 - sm(4.45, 4.85, s)), wC = sm(4.45, 4.9, s), bi = s > 4.2;
    if (wS > 0.005) sky(ctx, wS);
    const wP = bi ? wC : w1 * wT;
    if (wP > 0.005) { if (U.RM) streams(ctx, wP, al, bi); else particles(ctx, wP); }
    if (wT > 0.005) { ctx.save(); ctx.globalAlpha = wT; toy(ctx, s, bg); ctx.restore(); }
    if (wC > 0.005) wells(ctx, wC, bg);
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
    if (!G || wide !== (innerWidth >= 900) || Math.abs(r.width - G.w) > 0.5 || Math.abs(r.height - G.h) > 0.5) { layout(); if (U.RM || !raf) draw(); }
    top = U.docY(story); bottom = top + story.offsetHeight; stageH = stage.offsetHeight;
    anchors = blocks.map((b, k) => {
      if (wide) return U.docY(b) + b.offsetHeight / 2;
      return U.docY(cards[k]);
    });
  });
  U.onScroll((y, vh) => {
    /* phones: a scene is current when its card's top sits just under the stage */
    const yr = wide ? y + vh / 2 : y + 62 + stageH + 24;
    sT = sAt(yr);
    const k = Math.round(clamp(sT, 0, 5)), on = Math.abs(sT - k) < 0.42;
    cards.forEach((c, i) => c.classList.toggle('on', on && i === k));
    U.setNight('story', y + 62 >= top - 1 && y + 62 + stageH <= bottom + 2 && sT > 3.72 && sT < 4.6);
    if (U.RM) { const sn = clamp(Math.round(sT), 0, 5); if (sn !== snapped) { snapped = sn; sD = sn; draw(); } }
    else start();
  });

  function frame(ts) {
    raf = 0;
    if (U.RM || !onScreen || document.hidden) return;
    const dt = Math.min(0.034, last ? (ts - last) / 1000 : 1 / 60);
    last = ts;
    T += dt;
    sD += (sT - sD) * (1 - Math.exp(-dt * 7));
    if (Math.abs(sT - sD) < 0.0005) sD = sT;
    pStep(dt, sm(1.7, 2.4, sD), sD > 4.2);
    C.acc += dt;
    while (C.acc >= BDT) { cStep(); C.acc -= BDT; }
    draw();
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf && !U.RM && onScreen && G) { last = 0; raf = requestAnimationFrame(frame); } }
  new IntersectionObserver(es => { onScreen = es[0].isIntersecting; if (onScreen) start(); }, { threshold: 0 }).observe(stage);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });
  U.onRedraw(() => { snapped = -9; layout(); draw(); U.kick(); });

  layout();
  for (let i = 0; i < 90; i++) pStep(1 / 60, 0, false);
  draw();
  U.measure();
}
}
