{
'use strict';
/* The two goals, each with a picture of real data. Left: hand paths of the 108 MC_Maze conditions, measured and decoded
   from DLD's rates; they unfold once, on entry. Right: the eight hold states of the 3BFF network and the input pulses of
   one trial; a dot marks the pattern those pulses set. */
const U = window.DLDU;
const { clamp, lerp, TAU } = U;
const T = U.T, D = U.D, L = U.$('#pbL'), R = U.$('#pbR');

if (T && D && L && R) {
  /* ---------------------------------------------------------------- hand paths */
  const M = T.maze, TRUE = U.un(M.true), DEC = U.un(M.dec), N = M.n, LEN = 35;
  let p = U.RM ? 1 : 0, hot = -1, g = null, fit = null, seen = U.RM;
  const order = M.th.map((a, i) => [((a % TAU) + TAU) % TAU, i]).sort((a, b) => a[0] - b[0]).map((x, k) => [x[1], k]);
  const rank = []; order.forEach(([i, k]) => { rank[i] = k / N; });
  /* the frame follows the paths themselves */
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (const A of [TRUE, DEC]) for (let i = 0; i < A.length; i += 2) { x0 = Math.min(x0, A[i]); x1 = Math.max(x1, A[i]); y0 = Math.min(y0, A[i + 1]); y1 = Math.max(y1, A[i + 1]); }
  function frameOf() {
    g = U.fit(L);
    const { w, h } = g, s = Math.min((w - 8) / (x1 - x0), (h - 34) / (y1 - y0));
    fit = { s, ox: w / 2 - (x0 + x1) / 2 * s, oy: (h - 22) / 2 + (y0 + y1) / 2 * s };
  }
  /* the piece of path c between shares q0 and q1 of its length in time */
  function trace(ctx, A, c, q0, q1) {
    const { s, ox, oy } = fit, b = c * LEN * 2, a = q0 * (LEN - 1), z = q1 * (LEN - 1);
    const at = v => { const m = Math.min(LEN - 2, Math.floor(v)), f = v - m; return [ox + lerp(A[b + 2 * m], A[b + 2 * m + 2], f) * s, oy - lerp(A[b + 2 * m + 1], A[b + 2 * m + 3], f) * s]; };
    ctx.moveTo(...at(a));
    for (let i = Math.floor(a) + 1; i < z; i++) ctx.lineTo(ox + A[b + 2 * i] * s, oy - A[b + 2 * i + 1] * s);
    ctx.lineTo(...at(z));
  }
  const share = (c, v) => { const t = clamp(v * 1.55 - rank[c] * 0.55); return 1 - Math.pow(1 - t, 3); };
  function grow(p0, p1) {
    const { ctx } = g;
    ctx.lineJoin = ctx.lineCap = 'round'; ctx.lineWidth = 1.35;
    for (let c = 0; c < N; c++) {
      const a = share(c, p0), b = share(c, p1);
      if (b <= a) continue;
      ctx.strokeStyle = U.cyc(M.th[c]); ctx.beginPath(); trace(ctx, DEC, c, a, b); ctx.stroke();
    }
  }
  function paths() {
    frameOf();
    const { ctx, h } = g, { s } = fit;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = U.col('ink', hot >= 0 ? 0.06 : 0.12); ctx.lineWidth = 3;
    ctx.beginPath(); for (let c = 0; c < N; c++) trace(ctx, TRUE, c, 0, 1); ctx.stroke();
    if (hot < 0) grow(0, p);
    else {
      ctx.lineWidth = 1.35;
      for (let c = 0; c < N; c++) if (c !== hot) { ctx.strokeStyle = U.cyc(M.th[c], 0.13); ctx.beginPath(); trace(ctx, DEC, c, 0, 1); ctx.stroke(); }
      ctx.strokeStyle = U.col('ink', 0.34); ctx.lineWidth = 6; ctx.beginPath(); trace(ctx, TRUE, hot, 0, 1); ctx.stroke();
      ctx.strokeStyle = U.cyc(M.th[hot]); ctx.lineWidth = 3; ctx.beginPath(); trace(ctx, DEC, hot, 0, 1); ctx.stroke();
    }
    const px = 50 / M.unitMM * s;
    ctx.strokeStyle = U.col('ink3'); ctx.lineWidth = 1.4; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(1, h - 6); ctx.lineTo(1 + px, h - 6); ctx.stroke();
    U.text(ctx, '5 cm', px + 9, h - 2, { size: 13.5, weight: 480, color: U.col('ink2') });
  }
  const pick = e => {
    if (!fit || p < 1) return -1;
    const b = L.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top;
    let best = -1, bd = 400;
    for (let i = 0; i < DEC.length / 2; i++) { const dx = fit.ox + DEC[2 * i] * fit.s - mx, dy = fit.oy - DEC[2 * i + 1] * fit.s - my, q = dx * dx + dy * dy; if (q < bd) { bd = q; best = Math.floor(i / LEN); } }
    return best;
  };
  L.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const v = pick(e); if (v !== hot) { hot = v; paths(); } });
  L.addEventListener('pointerleave', () => { if (hot >= 0) { hot = -1; paths(); } });

  /* ---------------------------------------------------------------- one trial on the eight states */
  const sys = U.bffSystem(0), S = sys._S, mean = Array.from({ length: 8 }, () => [0, 0, 0, 0]);
  for (let t = 0; t < sys._N; t++) { const b = t * S * 3, m = mean[sys.lab[t]]; for (let k = 0; k < 3; k++) m[k] += sys._a[b + k]; m[3]++; }
  const C = mean.map(m => [m[0] / m[3], m[1] / m[3], m[2] / m[3]]);
  /* patterns are numbered as in the data: the label is the integer of the three bits, first bit highest */
  const bits = D.inputs.bits, n = D.inputs.T, lab = [];
  for (let k = 0; k < n; k++) lab.push((bits[0][k] > 0.5 ? 4 : 0) + (bits[1][k] > 0.5 ? 2 : 0) + (bits[2][k] > 0.5 ? 1 : 0));
  const pos = C[lab[0]].slice(), tail = [];
  let clock = 0, yawT = 0;
  function states(dt) {
    const f = U.fit(R), { ctx, w, h } = f, foot = 84, hc = h - foot, sc = Math.min(w * 0.36, hc * 0.47), cx = w / 2, cy = hc / 2 + 2;
    const rot = U.rot(0.62 + 0.42 * Math.sin(yawT * 0.24), 0.42 + 0.06 * Math.sin(yawT * 0.17));
    const P = q => { const X = rot[0] * q[0] + rot[1] * q[1] + rot[2] * q[2], Y = rot[3] * q[0] + rot[4] * q[1] + rot[5] * q[2], Z = rot[6] * q[0] + rot[7] * q[1] + rot[8] * q[2], k = 3.4 / (3.4 - Z); return [cx + X * sc * k, cy - Y * sc * k, Z]; };
    const c = C.map(P), t = clock % n, k = Math.floor(t), now = lab[k];
    ctx.lineCap = 'round';
    for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) {
      if (![1, 2, 4].includes(a ^ b)) continue;
      ctx.strokeStyle = U.col('ink', 0.16 + 0.16 * clamp(0.5 + (c[a][2] + c[b][2]) / 4)); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(c[a][0], c[a][1]); ctx.lineTo(c[b][0], c[b][1]); ctx.stroke();
    }
    c.map((q, j) => [q, j]).sort((a, b) => a[0][2] - b[0][2]).forEach(([q, j]) => {
      const on = j === now, near = clamp(0.5 + q[2] / 2), r = 26 + 10 * near;
      const g2 = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], r);
      g2.addColorStop(0, U.col('green', on ? 0.5 : 0.2)); g2.addColorStop(1, U.col('green', 0));
      ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, TAU); ctx.fill();
      ctx.fillStyle = on ? U.col('green') : U.col('bg'); ctx.strokeStyle = U.col('green', on ? 1 : 0.45 + 0.45 * near); ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(q[0], q[1], on ? 11 : 6 + 2.5 * near, 0, TAU); ctx.fill(); ctx.stroke();
      U.text(ctx, j.toString(2).padStart(3, '0'), q[0] + 17, q[1] - 11, { size: 15, weight: on ? 640 : 480, color: U.col(on ? 'green-ink' : 'ink3') });
    });
    /* the dot heads for the state of the current bits */
    const e = 1 - Math.exp(-dt * 7);
    for (let i = 0; i < 3; i++) pos[i] += (C[now][i] - pos[i]) * e;
    if (dt) { tail.push(pos.slice()); if (tail.length > 44) tail.shift(); }
    const tp = tail.map(P);
    for (let i = 1; i < tp.length; i++) {
      ctx.strokeStyle = U.col('ink', 0.75 * i / tp.length); ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(tp[i - 1][0], tp[i - 1][1]); ctx.lineTo(tp[i][0], tp[i][1]); ctx.stroke();
    }
    const q = P(pos);
    ctx.fillStyle = U.col('ink'); ctx.beginPath(); ctx.arc(q[0], q[1], 5.6, 0, TAU); ctx.fill();

    /* the input pulses of the trial, one channel per bit; a pulse that flips its bit is drawn solid */
    const x0 = 58, x1 = w - 4, rh = 24, y0 = h - 3 * rh + 6, X = v => x0 + v / n * (x1 - x0), px = X(t);
    U.text(ctx, 'input', 0, y0 + rh + 5, { size: 14, weight: 500, color: U.col('orange-ink') });
    for (let i = 0; i < 3; i++) {
      const y = y0 + i * rh;
      ctx.lineWidth = 1; ctx.strokeStyle = U.col('line');
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
      for (let m = 0; m < n; m++) {
        const v = D.inputs.pulses[i][m];
        if (!v) continue;
        const flip = m > 0 && bits[i][m] !== bits[i][m - 1];
        ctx.strokeStyle = U.col('orange', (m <= t ? 1 : 0.42) * (flip ? 1 : 0.5)); ctx.lineWidth = flip ? 2.6 : 1.6; ctx.lineCap = 'butt';
        ctx.beginPath(); ctx.moveTo(X(m + 0.5), y); ctx.lineTo(X(m + 0.5), y - v * 9); ctx.stroke();
      }
    }
    ctx.strokeStyle = U.col('ink'); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(px, y0 - 12); ctx.lineTo(px, y0 + 2 * rh + 12); ctx.stroke();
  }

  /* ---------------------------------------------------------------- time */
  let raf = 0, last = 0, onL = false, onR = false;
  function frame(ts) {
    raf = 0;
    if (U.RM || document.hidden || !(onR || (onL && p < 1))) return;
    const dt = Math.min(0.034, last ? (ts - last) / 1000 : 1 / 60); last = ts;
    if (seen && p < 1) { const v = p; p = Math.min(1, p + dt / 2.6); if (p < 1) grow(v, p); else paths(); }
    if (onR) { clock += dt * 34; yawT += dt; states(dt); }
    raf = requestAnimationFrame(frame);
  }
  const start = () => { if (!raf && !U.RM) { last = 0; raf = requestAnimationFrame(frame); } };
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => { onL = es[0].isIntersecting; if (es[0].intersectionRatio > 0.35) seen = true; if (onL) start(); }, { threshold: [0, 0.36] }).observe(L);
    new IntersectionObserver(es => { onR = es[0].isIntersecting; if (onR) start(); }, { threshold: 0 }).observe(R);
  } else { p = 1; }
  document.addEventListener('visibilitychange', start);
  const still = () => { if (U.RM) p = 1; paths(); states(0); };
  U.onRedraw(still);
  still();
}
}
