{
'use strict';
/* Task explorer: nine tasks, two panels each, drawn from tasks.js (tools/export_task_data.py).
   Also defines U.flow3d, the 3D renderer of the flip-flop flows used again in results.js. */
const U = window.DLDU;
const { clamp, lerp, TAU } = U;
const T = U.T;

/* ------------------------------------------------------------------ shared 3D flow renderer */
const EDGES = [];
for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) { const x = a ^ b; if (x === 1 || x === 2 || x === 4) EDGES.push([a, b]); }
U.rot = (yaw, pitch) => {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return [cy, 0, sy, sp * sy, cp, -sp * cy, -cp * sy, sp, cp * cy];
};
U.bffSystem = k => {
  const s = T.bff.systems[k];
  if (!s._a) { s._a = U.un(s.traj); s._N = s.traj.n[0]; s._S = s.traj.n[1]; }
  return s;
};
/* the network's eight hold states, the frame in which every system is shown */
let REF = null;
const refCube = () => {
  if (REF) return REF;
  const s = U.bffSystem(0), m = Array.from({ length: 8 }, () => [0, 0, 0, 0]);
  for (let t = 0; t < s._N; t++) { const b = t * s._S * 3, v = m[s.lab[t]]; for (let k = 0; k < 3; k++) v[k] += s._a[b + k]; v[3]++; }
  return (REF = m.map(v => [v[0] / v[3], v[1] / v[3], v[2] / v[3]]));
};
U.flow3d = (ctx, w, h, sys, R, q, o = {}) => {
  const A = sys._a, N = sys._N, S = sys._S, sc = o.scale || Math.min(w, h) * 0.42, cx = w / 2, cy = h / 2 + 2, col = o.nite ? U.nite : U.col;
  const P = (x, y, z) => {
    const X = R[0] * x + R[1] * y + R[2] * z, Y = R[3] * x + R[4] * y + R[5] * z, Z = R[6] * x + R[7] * y + R[8] * z;
    const f = 3.4 / (3.4 - Z);
    return [cx + X * sc * f, cy - Y * sc * f, Z];
  };
  const C = refCube().map(c => P(c[0], c[1], c[2]));
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = 1;
  for (const [a, b] of EDGES) {
    ctx.strokeStyle = col('ink', 0.12 + 0.16 * clamp(0.5 + (C[a][2] + C[b][2]) / 4));
    ctx.beginPath(); ctx.moveTo(C[a][0], C[a][1]); ctx.lineTo(C[b][0], C[b][1]); ctx.stroke();
  }
  const n = q * (S - 1), i1 = Math.min(S - 1, Math.floor(n)), fr = n - i1, heads = [];
  for (let t = 0; t < N && !o.bare; t++) {
    const b = t * S * 3;
    let zsum = 0;
    ctx.beginPath();
    for (let i = 0; i <= i1; i++) {
      const p = P(A[b + i * 3], A[b + i * 3 + 1], A[b + i * 3 + 2]);
      zsum += p[2];
      if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
    }
    let hx = A[b + i1 * 3], hy = A[b + i1 * 3 + 1], hz = A[b + i1 * 3 + 2];
    if (i1 < S - 1 && fr > 0) {
      hx = lerp(hx, A[b + (i1 + 1) * 3], fr); hy = lerp(hy, A[b + (i1 + 1) * 3 + 1], fr); hz = lerp(hz, A[b + (i1 + 1) * 3 + 2], fr);
      const p = P(hx, hy, hz); ctx.lineTo(p[0], p[1]);
    }
    const depth = clamp(0.5 + zsum / (i1 + 1) * 0.45, 0.15, 1);
    ctx.strokeStyle = col(o.color, 0.25 + 0.5 * depth); ctx.lineWidth = 1 + 0.6 * depth;
    ctx.stroke();
    heads.push(P(hx, hy, hz));
  }
  for (const d of heads) {
    ctx.fillStyle = col(o.color, 0.95); ctx.beginPath(); ctx.arc(d[0], d[1], 2.1, 0, TAU); ctx.fill();
  }
  /* the start of each pattern; a filled center once it has kept its place */
  C.forEach((s, j) => {
    const kept = sys.patternHeld[j] && q > 0.985;
    ctx.strokeStyle = col('ink', kept ? 0.95 : 0.5); ctx.lineWidth = kept ? 1.8 : 1.2;
    ctx.beginPath(); ctx.arc(s[0], s[1], 7.5, 0, TAU); ctx.stroke();
    if (kept) { ctx.fillStyle = col('ink'); ctx.beginPath(); ctx.arc(s[0], s[1], 3.4, 0, TAU); ctx.fill(); }
    if (o.labels) U.text(ctx, j.toString(2).padStart(3, '0'), s[0] + 12, s[1] - 9, { size: 13.5, weight: 480, color: col('ink2') });
  });
};

/* ------------------------------------------------------------------ explorer */
const tabsEl = U.$('#taskTabs'), cvL = U.$('#cvL'), cvR = U.$('#cvR'), segL = U.$('#segL'), segR = U.$('#segR');
if (T && tabsEl && cvL && cvR) {
  const cache = {};
  const get = (key, name) => { const k = key + '.' + name; return cache[k] || (cache[k] = U.un(name.split('.').reduce((o, p) => o[p], T[key]))); };
  const fmt = (v, n = 3) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(n);

  /* drawing helpers */
  function line2(ctx, A, off, n, X, Y) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) { const x = X(A[(off + i) * 2]), y = Y(A[(off + i) * 2 + 1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
  }
  function axes2(ctx, x, y, a, b, len = 30) {
    ctx.strokeStyle = U.col('ink3'); ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y - len); ctx.lineTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
    U.text(ctx, a, x + len + 6, y + 4, { size: 13.5, weight: 480 });
    U.text(ctx, b, x - 2, y - len - 7, { size: 13.5, weight: 480 });
  }
  function wheel(ctx, cx, cy, r) {
    for (let k = 0; k < 48; k++) {
      const a0 = k / 48 * TAU, a1 = (k + 1.15) / 48 * TAU;
      ctx.strokeStyle = U.cyc(a0 + 0.5 / 48 * TAU); ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx, cy, r, -a1, -a0); ctx.stroke();
    }
  }
  function scaleBar(ctx, x, y, px, label) {
    ctx.strokeStyle = U.col('ink3'); ctx.lineWidth = 1.4; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + px, y); ctx.stroke();
    U.text(ctx, label, x + px + 9, y + 4, { size: 13.5, weight: 480 });
  }
  function legend(ctx, items, x, y) {
    let yy = y;
    for (const it of items) {
      ctx.lineCap = 'round';
      if (it.dot) { ctx.fillStyle = it.color; ctx.beginPath(); ctx.arc(x + 9, yy - 4, 4, 0, TAU); ctx.fill(); }
      else { ctx.strokeStyle = it.color; ctx.lineWidth = it.lw || 2.4; ctx.setLineDash(it.dash || []); ctx.beginPath(); ctx.moveTo(x, yy - 4); ctx.lineTo(x + 20, yy - 4); ctx.stroke(); ctx.setLineDash([]); }
      U.text(ctx, it.t, x + 27, yy, { size: 13.5, weight: 480, color: U.col('ink2') });
      yy += 18;
    }
  }
  const nearest = (A, rows, len, X, Y, mx, my, lim = 16) => {
    let best = -1, bd = lim * lim;
    for (let c = 0; c < rows; c++) for (let i = 0; i < len; i++) {
      const dx = X(A[(c * len + i) * 2]) - mx, dy = Y(A[(c * len + i) * 2 + 1]) - my, dd = dx * dx + dy * dy;
      if (dd < bd) { bd = dd; best = c; }
    }
    return best;
  };

  /* ---------------- per-task drawings: (ctx, w, h, st) */
  const M = T.maze, A2 = T.area2, DM = T.dmfc, RT = T.rtt, CT = T.rt, MT = T.mt, CD = T.cdm, PC = T.pcm;

  function mazeL(ctx, w, h, st) {
    const key = st.segL || 'dld', A = get('maze', key), n = M.n, L = 11, B = U.box(w, h, 22);
    const hl = st.hl;
    for (let c = 0; c < n; c++) {
      if (hl >= 0 && c === hl) continue;
      line2(ctx, A, c * L, L, B.X, B.Y);
      ctx.strokeStyle = U.cyc(M.th[c], hl >= 0 ? 0.16 : 0.9); ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = U.cyc(M.th[c], hl >= 0 ? 0.16 : 0.9); ctx.beginPath(); ctx.arc(B.X(A[c * L * 2]), B.Y(A[c * L * 2 + 1]), 2.1, 0, TAU); ctx.fill();
    }
    if (hl >= 0) {
      line2(ctx, A, hl * L, L, B.X, B.Y); ctx.strokeStyle = U.cyc(M.th[hl]); ctx.lineWidth = 3.6; ctx.stroke();
      const e = (hl * L + L - 1) * 2; U.arrow(ctx, B.X(A[e - 2]), B.Y(A[e - 1]), B.X(A[e]), B.Y(A[e + 1]), U.cyc(M.th[hl]), 3.6, 11);
    }
    axes2(ctx, 16, h - 16, 'jPC1', 'jPC2', 26);
  }
  function mazeR(ctx, w, h, st) {
    const Tm = get('maze', 'true'), Dc = get('maze', 'dec'), n = M.n, L = 35, B = U.box(w, h, 22), hl = st.hl;
    for (const pass of [0, 1]) {
      for (let c = 0; c < n; c++) {
        if (hl >= 0 && c === hl) continue;
        line2(ctx, pass ? Dc : Tm, c * L, L, B.X, B.Y);
        ctx.strokeStyle = pass ? U.cyc(M.th[c], hl >= 0 ? 0.16 : 0.9) : U.col('ink', hl >= 0 ? 0.05 : 0.13);
        ctx.lineWidth = pass ? 1.4 : 3.2; ctx.stroke();
      }
    }
    if (hl >= 0) {
      line2(ctx, Tm, hl * L, L, B.X, B.Y); ctx.strokeStyle = U.col('ink', 0.35); ctx.lineWidth = 5; ctx.stroke();
      line2(ctx, Dc, hl * L, L, B.X, B.Y); ctx.strokeStyle = U.cyc(M.th[hl]); ctx.lineWidth = 2.6; ctx.stroke();
    }
    scaleBar(ctx, 16, h - 14, 50 / M.unitMM * B.s, '5 cm');
    wheel(ctx, w - 26, 26, 12);
  }
  function mazePick(side, mx, my, w, h, st) {
    const B = U.box(w, h, 22);
    return side ? nearest(get('maze', 'dec'), M.n, 35, B.X, B.Y, mx, my) : nearest(get('maze', st.segL || 'dld'), M.n, 11, B.X, B.Y, mx, my);
  }

  function area2L(ctx, w, h, st) {
    const A = get('area2', 'P'), L = 18, B = U.box(w, h, 24), hl = st.hl;
    for (let c = 0; c < 16; c++) {
      const on = hl < 0 || c === hl;
      line2(ctx, A, c * L, L, B.X, B.Y);
      ctx.setLineDash(A2.passive[c] ? [5, 4] : []);
      ctx.strokeStyle = U.cyc(A2.dirs[c], on ? 0.95 : 0.15); ctx.lineWidth = c === hl ? 3.6 : 2; ctx.stroke(); ctx.setLineDash([]);
      const o = (c * L + 5) * 2;
      ctx.fillStyle = U.cyc(A2.dirs[c], on ? 1 : 0.15); ctx.strokeStyle = U.col('bg'); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(B.X(A[o]), B.Y(A[o + 1]), 3.6, 0, TAU); ctx.fill(); ctx.stroke();
    }
    legend(ctx, [{ t: 'active reach', color: U.col('ink2') }, { t: 'passive bump', color: U.col('ink2'), dash: [5, 4] }, { t: 'onset', dot: true, color: U.col('ink2') }], w - 134, h - 50);
    axes2(ctx, 16, h - 16, 'PC1', 'PC2', 26);
  }
  function area2R(ctx, w, h, st) {
    if ((st.segR || 'drive') === 'paths') {
      const Tm = get('area2', 'true'), Dc = get('area2', 'dec'), L = 30, B = U.box(w, h, 24), hl = st.hl;
      for (let c = 0; c < 16; c++) {
        const on = hl < 0 || c === hl;
        ctx.setLineDash(A2.passive[c] ? [5, 4] : []);
        line2(ctx, Tm, c * L, L, B.X, B.Y); ctx.strokeStyle = U.col('ink', on ? 0.16 : 0.05); ctx.lineWidth = 4; ctx.stroke();
        line2(ctx, Dc, c * L, L, B.X, B.Y); ctx.strokeStyle = U.cyc(A2.dirs[c], on ? 0.95 : 0.15); ctx.lineWidth = c === hl ? 3 : 1.8; ctx.stroke();
        ctx.setLineDash([]);
      }
      scaleBar(ctx, 16, h - 14, 2 / A2.unitCM * B.s, '2 cm');
      wheel(ctx, w - 26, 26, 12);
      return;
    }
    const dv = A2.drive, n = dv.passive[0].length, t0 = dv.t0, t1 = t0 + (n - 1) * dv.bin;
    const pl = 44, pr = 12, pt = 38, pb = 40, top = Math.ceil(dv.top * 1.08 * 2) / 2;
    const X = t => pl + (t - t0) / (t1 - t0) * (w - pl - pr), Y = v => h - pb - v / top * (h - pt - pb);
    ctx.strokeStyle = U.col('line'); ctx.lineWidth = 1;
    for (let v = 0; v <= top + 1e-6; v += 1) { ctx.beginPath(); ctx.moveTo(pl, Y(v)); ctx.lineTo(w - pr, Y(v)); ctx.stroke(); U.text(ctx, String(v), pl - 8, Y(v) + 4, { size: 13, weight: 440, align: 'right', color: U.col('ink3') }); }
    for (let t = Math.ceil(t0 / 100) * 100; t <= t1; t += 100) U.text(ctx, String(t), X(t), h - pb + 17, { size: 13, weight: 440, align: 'center', color: U.col('ink3') });
    U.text(ctx, 'ms from onset', w - pr, h - 6, { size: 13.5, align: 'right', weight: 480 });
    ctx.strokeStyle = U.col('ink', 0.5); ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]);
    ctx.beginPath(); ctx.moveTo(X(0), pt); ctx.lineTo(X(0), h - pb); ctx.stroke(); ctx.setLineDash([]);
    const grp = [['active', U.col('ink2')], ['passive', U.col('orange-ink')]];
    for (const [g, c] of grp) {
      const curves = dv[g];
      for (const cv of curves) { ctx.beginPath(); cv.forEach((v, i) => (i ? ctx.lineTo(X(t0 + i * dv.bin), Y(v)) : ctx.moveTo(X(t0), Y(v)))); ctx.strokeStyle = c; ctx.globalAlpha = 0.3; ctx.lineWidth = 1.3; ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.beginPath();
      for (let i = 0; i < n; i++) { const v = curves.reduce((s, cv) => s + cv[i], 0) / curves.length; if (i) ctx.lineTo(X(t0 + i * dv.bin), Y(v)); else ctx.moveTo(X(t0), Y(v)); }
      ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.stroke();
    }
    U.text(ctx, 'drive / its mean', pl - 36, pt - 17, { size: 13.5, weight: 480 });
    legend(ctx, [{ t: 'passive bump', color: U.col('orange-ink'), lw: 3 }, { t: 'active reach', color: U.col('ink2'), lw: 3 }], w - 140, pt + 14);
  }
  function area2Pick(side, mx, my, w, h, st) {
    const B = U.box(w, h, 24);
    if (!side) return nearest(get('area2', 'P'), 16, 18, B.X, B.Y, mx, my);
    return (st.segR || 'drive') === 'paths' ? nearest(get('area2', 'dec'), 16, 30, B.X, B.Y, mx, my) : -1;
  }

  function dmfcL(ctx, w, h) {
    const A = get('dmfc', 'traj'), lens = DM.lens, pl = 20, pr = 14, pt = 16, pb = 38, tmax = 1400;
    const X = t => pl + t / tmax * (w - pl - pr), Y = v => pt + (1 - (v + 1) / 2) * (h - pt - pb);
    ctx.strokeStyle = U.col('line'); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pl, h - pb); ctx.lineTo(w - pr, h - pb); ctx.stroke();
    for (let t = 0; t <= 1200; t += 400) U.text(ctx, String(t), X(t), h - pb + 17, { size: 13, weight: 440, align: 'center', color: U.col('ink3') });
    U.text(ctx, 'ms from set', w - pr, h - 6, { size: 13.5, align: 'right', weight: 480 });
    const offs = []; let o = 0; for (const n of lens) { offs.push(o); o += n; }
    const order = DM.tp.map((v, i) => i).sort((a, b) => DM.tp[a] - DM.tp[b]);
    for (const i of order) {
      const c = U.ramp((DM.tp[i] - DM.tpLo) / (DM.tpHi - DM.tpLo));
      ctx.beginPath();
      for (let k = 0; k < lens[i]; k++) { const x = X(k * 20), y = Y(A[offs[i] + k]); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.strokeStyle = c; ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.stroke();
      const e = offs[i] + lens[i] - 1;
      ctx.fillStyle = U.col('bg'); ctx.strokeStyle = c; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(X((lens[i] - 1) * 20), Y(A[e]), 3.6, 0, TAU); ctx.fill(); ctx.stroke();
    }
    const bw = Math.min(120, w * 0.3), bx = pl + 4, by = pt + 4;
    for (let k = 0; k < 40; k++) { ctx.fillStyle = U.ramp(k / 39); ctx.fillRect(bx + k / 40 * bw, by + 14, bw / 40 + 0.5, 8); }
    U.text(ctx, 'tp ' + DM.tpLo + ' to ' + DM.tpHi + ' ms', bx, by + 8, { size: 13.5, weight: 480 });
    U.text(ctx, 'PC1', pl - 4, h - pb - 8, { size: 13.5, weight: 480, align: 'left' });
  }
  function dmfcR(ctx, w, h) {
    const tp = get('dmfc', 'zTp'), dl = get('dmfc', 'zDLD'), ob = get('dmfc', 'zObs'), n = tp.length;
    const pl = 36, pr = 12, pt = 14, pb = 38, R = 3.2;
    const X = v => pl + (v * R + 2.8) / 5.6 * (w - pl - pr), Y = v => pt + (1 - (v * R + 3.2) / 6.4) * (h - pt - pb);
    ctx.strokeStyle = U.col('line'); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(0), pt); ctx.lineTo(X(0), h - pb); ctx.moveTo(pl, Y(0)); ctx.lineTo(w - pr, Y(0)); ctx.stroke();
    const fitLine = (ys, c) => {
      let sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (let i = 0; i < n; i++) { sx += tp[i]; sy += ys[i]; sxx += tp[i] * tp[i]; sxy += tp[i] * ys[i]; }
      const b = (n * sxy - sx * sy) / (n * sxx - sx * sx), a = (sy - b * sx) / n;
      ctx.strokeStyle = c; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(X(-0.8), Y(a - 0.8 * b)); ctx.lineTo(X(0.8), Y(a + 0.8 * b)); ctx.stroke();
    };
    ctx.fillStyle = U.col('ink', 0.18);
    for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(X(tp[i]), Y(ob[i]), 2.2, 0, TAU); ctx.fill(); }
    ctx.fillStyle = U.col('blue', 0.75);
    for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(X(tp[i]), Y(dl[i]), 2.2, 0, TAU); ctx.fill(); }
    fitLine(ob, U.col('ink', 0.45)); fitLine(dl, U.col('blue'));
    U.text(ctx, 'tp (z within group)', w - pr, h - 6, { size: 13.5, align: 'right', weight: 480 });
    U.text(ctx, 'neural speed (z)', pl - 30, pt + 2, { size: 13.5, weight: 480, base: 'top' });
    U.text(ctx, 'DLD  r = ' + fmt(DM.rDLD, 2), w - pr, pt + 12, { size: 14.5, weight: 620, align: 'right', color: U.col('blue') });
    U.text(ctx, 'smoothed spikes  r = ' + fmt(DM.rObs, 2), w - pr, pt + 32, { size: 13.5, weight: 480, align: 'right' });
  }

  function rttL(ctx, w, h) {
    const pc = get('rtt', 'zpc'), sp = get('rtt', 'zsp'), L = 30, gap = 14, pl = 6, pr = 6, pt = 16, pb = 34;
    let lo = 0, hi = 0;
    for (let i = 0; i < 4 * L; i++) { lo = Math.min(lo, pc[i], sp[i]); hi = Math.max(hi, pc[i], sp[i]); }
    const cw = (w - pl - pr - gap * 3) / 4, Y = v => pt + (hi - v) / (hi - lo) * (h - pt - pb - 14);
    for (let k = 0; k < 4; k++) {
      const x0 = pl + k * (cw + gap), X = i => x0 + i / (L - 1) * cw;
      ctx.strokeStyle = U.col('line'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, Y(0)); ctx.lineTo(x0 + cw, Y(0)); ctx.stroke();
      for (const [A, c, lw] of [[sp, U.col('ink', 0.3), 4], [pc, U.col('blue'), 2]]) {
        ctx.beginPath();
        for (let i = 0; i < L; i++) { const x = X(i), y = Y(A[k * L + i]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
        ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke();
      }
      U.text(ctx, 'trial ' + (k + 1), x0, h - pb + 19, { size: 13.5, weight: 480 });
    }
  }
  /* equal scales, around the points themselves; foot: room kept at the bottom */
  function fitted(w, h, pad, foot, As, n) {
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (const A of As) for (let i = 0; i < n; i++) { x0 = Math.min(x0, A[2 * i]); x1 = Math.max(x1, A[2 * i]); y0 = Math.min(y0, A[2 * i + 1]); y1 = Math.max(y1, A[2 * i + 1]); }
    const s = Math.min((w - 2 * pad) / (x1 - x0), (h - 2 * pad - foot) / (y1 - y0)), cx = w / 2 - (x0 + x1) / 2 * s, cy = (h - foot) / 2 + (y0 + y1) / 2 * s;
    return { s, X: x => cx + x * s, Y: y => cy - y * s };
  }
  function rttR(ctx, w, h) {
    const Tm = get('rtt', 'true'), Dc = get('rtt', 'dec'), L = 30, n = RT.ang.length, B = fitted(w, h, 16, 26, [Tm, Dc], n * L);
    for (let c = 0; c < n; c++) { line2(ctx, Tm, c * L, L, B.X, B.Y); ctx.strokeStyle = U.col('ink', 0.14); ctx.lineWidth = 3.6; ctx.stroke(); }
    for (let c = 0; c < n; c++) { line2(ctx, Dc, c * L, L, B.X, B.Y); ctx.strokeStyle = U.cyc(RT.ang[c], 0.9); ctx.lineWidth = 1.5; ctx.stroke(); }
    scaleBar(ctx, 16, h - 14, 50 / RT.unitMM * B.s, '5 cm');
    wheel(ctx, w - 26, 26, 12);
  }

  const BFF_R = U.rot(0.62, 0.42);
  const bffDraw = k => (ctx, w, h) => { U.flow3d(ctx, w, h, U.bffSystem(k), BFF_R, 1, { color: k ? 'green' : 'ink2', labels: w > 260, scale: Math.min(w, h) * 0.52 }); };

  function rtDraw(key) {
    return (ctx, w, h) => {
      const A = get('rt', key), n = CT.ang.length, L = CT.T, pl = 8, pr = 8, pt = 30, pb = 34;
      const X = i => pl + i / (L - 1) * (w - pl - pr), Y = v => pt + (1 - (v + 1) / 2) * (h - pt - pb);
      ctx.strokeStyle = U.col('ink', 0.5); ctx.lineWidth = 1.4; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(X(CT.go), pt); ctx.lineTo(X(CT.go), h - pb); ctx.stroke(); ctx.setLineDash([]);
      U.text(ctx, 'go cue', X(CT.go), pt - 9, { size: 13.5, weight: 520, align: 'center' });
      const brk = key === 'head' ? CT.rl : 1e9;
      for (let c = 0; c < n; c++) {
        ctx.beginPath();
        for (let i = 0; i < L; i++) { const x = X(i), y = Y(A[c * L + i]); if (i && i % brk) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
        ctx.strokeStyle = U.cyc(CT.ang[c], 0.85); ctx.lineWidth = 1.4; ctx.lineJoin = 'round'; ctx.stroke();
      }
      for (let i = 0; i < L; i += 50) U.text(ctx, String(i), X(i), h - pb + 17, { size: 13, weight: 440, align: 'center', color: U.col('ink3') });
      U.text(ctx, 'time (bins)', w - pr, h - 6, { size: 13.5, align: 'right', weight: 480 });
      U.text(ctx, 'PC2', pl, h - pb - 6, { size: 13.5, weight: 480 });
    };
  }

  function piecesDraw(ctx, P, ix, X, Y, colorOf, lw, dashOf) {
    for (const [o, s, n] of ix) {
      ctx.beginPath();
      for (let i = 0; i < n; i++) { const x = X(P[(s + i) * 2]), y = Y(P[(s + i) * 2 + 1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.setLineDash(dashOf ? dashOf(o) : []);
      ctx.strokeStyle = colorOf(o); ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  function mtDraw(key) {
    return (ctx, w, h) => {
      const P = get('mt', key + '.pts'), B = U.box(w, h, 20), D = MT[key];
      piecesDraw(ctx, P, D.ix, B.X, B.Y, o => U.cyc(MT.th[o], 0.85), 1.3);
      for (const [o, x, y] of D.dots) { ctx.fillStyle = U.cyc(MT.th[o]); ctx.beginPath(); ctx.arc(B.X(x), B.Y(y), 2.8, 0, TAU); ctx.fill(); }
      axes2(ctx, 16, h - 16, 'PC1', 'PC2', 24);
      if (key === 'net') wheel(ctx, w - 26, 26, 12);
    };
  }
  const CDM_C = ['aqua', 'aqua', 'purple', 'purple'], CDM_D = [[], [6, 5], [], [6, 5]];
  function cdmDraw(key) {
    return (ctx, w, h) => {
      const P = get('cdm', key + '.pts'), B = U.box(w, h, 22), D = CD[key];
      piecesDraw(ctx, P, D.ix, B.X, B.Y, o => U.col(CDM_C[o]), 2.4, o => CDM_D[o]);
      D.marks.forEach((ms, j) => ms.forEach(m => { ctx.fillStyle = U.col(CDM_C[j]); ctx.strokeStyle = U.col('bg'); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(B.X(m[0]), B.Y(m[1]), 3.8, 0, TAU); ctx.fill(); ctx.stroke(); }));
      ctx.fillStyle = U.col('ink'); ctx.beginPath(); ctx.arc(B.X(D.start[0]), B.Y(D.start[1]), 4.4, 0, TAU); ctx.fill();
      axes2(ctx, 16, h - 16, 'memory', 'decision', 24);
    };
  }
  function pcmDraw(key) {
    return (ctx, w, h) => {
      const G = get('pcm', key + '.gray'), a = get('pcm', key + '.inPhase'), b = get('pcm', key + '.antiPhase'), B = U.box(w, h, 20);
      piecesDraw(ctx, G, PC[key].grayIx, B.X, B.Y, () => U.col('ink', 0.16), 1);
      for (const [A, c] of [[a, 'aqua'], [b, 'purple']]) {
        ctx.fillStyle = U.col(c, 0.75);
        for (let i = 0; i < A.length / 2; i++) { ctx.beginPath(); ctx.arc(B.X(A[2 * i]), B.Y(A[2 * i + 1]), 2.1, 0, TAU); ctx.fill(); }
      }
      axes2(ctx, 16, h - 16, 'PC1', 'PC2', 24);
      if (key === 'net') legend(ctx, [{ t: 'in-phase cue', dot: true, color: U.col('aqua') }, { t: 'antiphase cue', dot: true, color: U.col('purple') }], w - 138, h - 34);
    };
  }

  /* ---------------- the nine tasks */
  const nlb = name => (U.D && U.D.nlb.find(r => r.dataset === name)) || null;
  const leads = name => { const r = nlb(name); return r ? r.cells.filter(c => c && c.lead).length + ' of ' + r.cells.filter(Boolean).length : ''; };
  const TASKS = [
    { id: 'maze', grp: 0, name: 'MC_Maze', line: 'instructed reaches, 108 conditions',
      tags: ['monkey', 'motor cortex', 'Neural Latents Benchmark'],
      blurb: 'A monkey reaches to targets, often around virtual barriers, in 108 conditions while 182 neurons of motor cortex are recorded (Churchland et al., 2010). The first plot shows the population state on one validation trial per condition, in the jPCA plane of the condition-averaged rates, from 50 ms before to 170 ms after movement onset. Point at or tap a trajectory to find its reach.',
      capL: '', capLFor: st => ({ dld: 'DLD’s rates, one validation trial per condition', sm: 'Held-in spikes smoothed (s.d. 40 ms), the same trials', psth: 'The benchmark’s PSTH targets of the 108 conditions' })[st.segL || 'dld'],
      capR: 'Hand paths of the same trials: measured (gray), decoded from DLD’s rates (color)',
      segL: [['dld', 'DLD rates'], ['sm', 'spikes'], ['psth', 'PSTH']],
      L: mazeL, R: mazeR, pick: mazePick,
      nums: [['co-bps, 20 ms', '0.387', 'LangevinFlow 0.365'], ['co-bps, 5 ms', '0.389', 'best ensemble 0.387'], ['comparisons led on the four MC_Maze sets', '31 of 32', '']],
      note: () => 'Color: reach direction. Backbone of seed 1, before the readout; velocity R² of the decoded paths ' + M.velR2.toFixed(3) + '. Smoothed spikes are drawn at their own scale.',
      ariaL: 'Rotational trajectories of the population state, one per reach condition, colored by reach direction.',
      ariaR: 'Hand paths of one trial per condition: measured in gray, decoded from DLD rates in color; they fan out in all directions.' },
    { id: 'area2', grp: 0, name: 'Area2_Bump', line: 'reaches and passive bumps',
      tags: ['monkey', 'somatosensory cortex', 'Neural Latents Benchmark'],
      blurb: 'On some trials a monkey reaches to one of eight targets; on others a motor bumps its hand in one of eight directions (Chowdhury et al., 2020). Area 2 of somatosensory cortex responds to both. The second plot shows the size of the input that DLD’s generative head infers, aligned to the onset of the bump or the reach.',
      capL: 'Condition means of DLD’s rates, −100 to 240 ms', capR: '',
      segR: [['drive', 'drive'], ['paths', 'hand paths']],
      capRFor: st => ((st.segR || 'drive') === 'paths' ? 'Hand paths, condition means: measured (gray), decoded (color)' : 'Size of the inferred drive: three heads (thin) and their mean'),
      L: area2L, R: area2R, pick: area2Pick,
      nums: [['velocity R², 20 ms', '0.907', 'best behavior-supervised model 0.889'], ['PSTH R² with the correction', '0.889', 'validation trials, +0.015 over the readout'], ['training trials identified by condition', '0.93', 'other datasets 0.13–0.55']],
      note: () => 'The drive peaks at the onset of passive bumps, an external input, and not at the onset of active reaches.',
      ariaL: 'Condition-averaged trajectories for eight active reaches and eight passive bumps, colored by direction.',
      ariaR: 'Inferred input drive against time from onset: it peaks at the onset of passive bumps; for active reaches it stays flat around onset and rises later.' },
    { id: 'dmfc', grp: 0, name: 'DMFC_RSG', line: 'ready, set, go: timing an interval',
      tags: ['monkey', 'frontal cortex', 'Neural Latents Benchmark'],
      blurb: 'A monkey measures the interval between two flashes, ready and set, and reproduces it by responding at go (Sohn et al., 2019). In frontal cortex, the population’s speed between set and go depends on the interval: on longer produced intervals tp, the state moves more slowly.',
      capL: 'First PC of DLD’s rates from set to go, single trials', capR: 'Neural speed against tp, standardized within condition groups',
      L: dmfcL, R: dmfcR,
      nums: [['speed vs tp, DLD rates', fmt(T.dmfc.rDLD, 2), 'smoothed spikes ' + fmt(T.dmfc.rObs, 2)], ['tp corr comparisons led', '0 of 2', 'lower is better']],
      note: () => 'One condition group (hand, right target, long prior), ' + DM.nGroup + ' trials; open circles mark go. r is the mean correlation within the eight groups; for DLD’s rates it is the benchmark’s tp corr, where DLD trails the best comparable model at both bin sizes.',
      ariaL: 'Single-trial trajectories from set to go in the first principal component, colored by produced interval.',
      ariaR: 'Scatter of neural speed against produced interval: a negative correlation, stronger for DLD rates than for smoothed spikes.' },
    { id: 'rtt', grp: 0, name: 'MC_RTT', line: 'self-paced reaches, no repeats',
      tags: ['monkey', 'motor cortex', 'Neural Latents Benchmark'],
      blurb: 'A monkey moves to targets that appear at random on a grid, continuously, so no two reaches repeat a condition (O’Doherty et al., 2017). There are no condition averages to retrieve, and the benchmark scores no PSTH here.',
      capL: 'First PC of DLD’s rates (blue) and hand speed (gray), four trials of 600 ms', capR: 'Hand paths of 40 trials: measured (gray), decoded (color)',
      L: rttL, R: rttR,
      nums: [['velocity R², this backbone', T.rtt.velR2.toFixed(3), 'validation trials'], ['PC1 vs hand speed', '<i class="m">r</i> = ' + T.rtt.rSpeed.toFixed(2), 'over all bins'], ['comparisons led', leads('MC_RTT') || '0 of 6', '']],
      note: () => 'The readout relies on repeated conditions: DLD trails in all six MC_RTT comparisons.',
      ariaL: 'Four trials: the first principal component of DLD rates follows hand speed.',
      ariaR: 'Hand paths of forty trials, measured in gray and decoded in color.' },
    { id: 'bff', grp: 1, name: '3BFF', line: '3-bit flip-flop, both conditions hold',
      tags: ['trained network', 'eight memory states', 'both conditions hold'],
      blurb: 'A recurrent network stores three bits (Sussillo and Barak, 2013). Each input channel sends brief pulses that set its bit, and between pulses the network holds one of eight states. The pulses are drawn independently of the network’s state and vanish in between, so both conditions hold.',
      capL: 'Network: zero-input flow from its eight memory states', capR: 'DLD head: the same, turned onto the network’s axes',
      L: bffDraw(0), R: bffDraw(1),
      nums: [['memory patterns kept, head', '8 of 8', 'LFADS as trained 2–3, LangevinFlow 1'], ['memory retention', '0.97', 'LFADS as trained 0.46'], ['input R²', '0.132', 'LFADS 0.202']],
      note: () => 'Turn these flows in 3D, next to the backbone and LFADS, under <a href="#identify">Switch the input off</a>.',
      ariaL: 'The network’s eight memory states at the corners of a cube; each flow stays at its start.',
      ariaR: 'The DLD head’s eight memory states, also at the corners of a cube.' },
    { id: 'rt', grp: 1, name: 'RandomTarget', line: 'reaching with a simulated arm',
      tags: ['trained network', 'closed loop', 'outside the conditions'],
      blurb: 'A network controls a simulated arm (MotorNet) and reaches to targets after a go cue, receiving the arm’s state back as input. The loop is closed, so the inputs depend on the state and the conditions do not hold.',
      capL: 'Network: second PC of the states, 48 reaches', capR: 'DLD head, mapped into the network’s states; it restarts every 25 bins',
      L: rtDraw('net'), R: rtDraw('head'),
      nums: [['DSA, lower is better', '0.058', 'lowest of all models; LFADS 0.146'], ['input R²', '0.349', 'its backbone 0.164, LFADS 0.536']],
      note: () => 'Color: reach direction. The component orders the reaches by direction before the go cue and swings with the movement after it. LFADS recovers the inputs better here.',
      ariaL: 'Second principal component of the network’s states over time for 48 reaches, ordered by direction before the go cue and swinging after it.',
      ariaR: 'The same for the DLD head, broken into 25-bin segments, ordered and swinging the same way.' },
    { id: 'mt', grp: 1, name: 'MultiTask', line: 'cognitive tasks in one network',
      tags: ['trained network', 'sustained inputs', 'outside the conditions'],
      blurb: 'One network performs a set of cognitive tasks, after Yang et al. (2019) and Driscoll et al. (2024). On MemoryPro trials it carries a stimulus direction out from a common state and holds it on a ring through the memory epoch. Its inputs are sustained, and the state integrates them.',
      capL: 'Network: MemoryPro trials in the plane of the memory epoch', capR: 'DLD head, mapped into the network’s states',
      L: mtDraw('net'), R: mtDraw('head'),
      nums: [['input R²', '0.145', 'its backbone 0.029, LFADS 0.018'], ['DSA, lower is better', '0.029', 'LFADS 0.018']],
      note: () => 'Color: stimulus direction; from stimulus onset to response onset, with dots at the end of the memory epoch. ' + MT.trials + ' trials. The head is mapped into the network’s states by the affine map of reverse State R².',
      ariaL: 'Memory-epoch trajectories of the network, fanning out from a common state onto a ring ordered by stimulus direction.',
      ariaR: 'The DLD head’s trajectories in the same plane, fanning out in the same order.' },
    { id: 'cdm', grp: 1, name: 'CDM', line: 'chaotic delayed matching',
      tags: ['trained network', 'sustained inputs', 'outside the conditions'],
      blurb: 'Two cues, each A or B, arrive one after another, each followed by a delay, and the response separates matching from non-matching pairs. The memory axis separates the first cue during the first delay; the decision axis, orthogonal to it, separates match from non-match in the response epoch.',
      capL: 'Network: averages of the four cue pairs on the memory and decision axes', capR: 'DLD head, mapped into the network’s states',
      L: cdmDraw('net'), R: cdmDraw('head'),
      nums: [['co-bps, backbone', '0.986', '96% of the oracle; LFADS 0.958'], ['co-bps, head rollouts', '0.965', 'above LFADS, 0.021 below its backbone']],
      note: () => 'Green: first cue A, violet: first cue B; solid when the second cue matches, dashed when it does not. Dots: ends of cue 1, delay 1, cue 2 and delay 2; large dot: trial start. LFADS leads here in DSA and in reverse State R².',
      ariaL: 'Condition means of the network: the four cue pairs separate first along the memory axis and then along the decision axis.',
      ariaR: 'The DLD head’s condition means in the same axes, following the same paths.' },
    { id: 'pcm', grp: 1, name: 'PCM', line: 'phase-coded memory, a miss',
      tags: ['trained network', 'sustained inputs', 'outside the conditions'],
      blurb: 'The network receives a reference oscillation and a cue that is either in phase or in antiphase with it. Sampled once per cycle of the reference after the cue, its state falls into one of two clusters by cue, ten within-cluster standard deviations apart.',
      capL: 'Network: the state once per reference cycle, over 12 trajectories (gray)', capR: 'DLD head, mapped into the network’s states, same scale',
      L: pcmDraw('net'), R: pcmDraw('head'),
      nums: [['cluster distance, network', PC.sep.network.toFixed(2), 'within-cluster SDs'], ['cluster distance, head', PC.sep.head.toFixed(2), 'reverse State R² 0.006']],
      note: () => 'Without the true inputs, the head does not recover this state: its mapped states span 4% of the network’s spread and do not separate the two cues.',
      ariaL: 'Stroboscopic samples of the network’s state form two separate clusters by cue.',
      ariaR: 'The DLD head’s samples stay in one small cluster near the network’s mean.' }
  ];

  /* ---------------- tabs and panel */
  const st = { i: 0, segL: null, segR: null, hl: -1 };
  const tabs = [];
  ['Recorded, Neural Latents Benchmark', 'Trained networks, CtD benchmark'].forEach((g, gi) => {
    const p = document.createElement('p'); p.className = 'grp'; p.textContent = g; p.setAttribute('aria-hidden', 'true');
    tabsEl.appendChild(p);
    TASKS.forEach((t, i) => {
      if (t.grp !== gi) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tab' + (gi ? ' ctd' : ''); b.id = 'tab-' + t.id;
      b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'taskPanel');
      const dot = document.createElement('i'), nm = document.createElement('b'), ln = document.createElement('span');
      nm.textContent = t.name; ln.textContent = t.line;
      b.append(dot, nm, ln);
      b.addEventListener('click', () => select(i, true));
      b.addEventListener('keydown', e => {
        const k = e.key, cur = tabs.indexOf(b);
        let nx = -1;
        if (k === 'ArrowDown' || k === 'ArrowRight') nx = (cur + 1) % tabs.length;
        else if (k === 'ArrowUp' || k === 'ArrowLeft') nx = (cur - 1 + tabs.length) % tabs.length;
        else if (k === 'Home') nx = 0; else if (k === 'End') nx = tabs.length - 1;
        if (nx < 0) return;
        e.preventDefault(); tabs[nx].focus(); tabs[nx].click();
      });
      b._i = i;
      tabs.push(b);
      tabsEl.appendChild(b);
    });
  });
  const order = tabs.map(b => b._i);

  function seg(el, opts, key) {
    el.textContent = '';
    if (!opts) { el.hidden = true; return; }
    el.hidden = false;
    el.setAttribute('aria-label', 'Show');
    opts.forEach(([v, label], k) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label;
      b.setAttribute('aria-pressed', String((st[key] || opts[0][0]) === v || (!st[key] && k === 0)));
      b.addEventListener('click', () => {
        st[key] = v; st.hl = -1;
        Array.from(el.children).forEach(c => c.setAttribute('aria-pressed', String(c === b)));
        draw();
      });
      el.appendChild(b);
    });
  }
  function draw() {
    const t = TASKS[st.i];
    for (const [cv, f, side] of [[cvL, t.L, 0], [cvR, t.R, 1]]) {
      const g = U.fit(cv);
      f(g.ctx, g.w, g.h, st, side);
    }
    if (t.capLFor) U.$('#capL').textContent = t.capLFor(st);
    if (t.capRFor) U.$('#capR').textContent = t.capRFor(st);
  }
  function select(i, focusSafe) {
    st.i = i; st.segL = null; st.segR = null; st.hl = -1;
    const t = TASKS[i];
    tabs.forEach(b => { const on = b._i === i; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    const tab = tabs.find(b => b._i === i);
    U.$('#taskPanel').setAttribute('aria-labelledby', tab.id);
    U.$('#taskName').textContent = t.name;
    const tags = U.$('#taskTags'); tags.textContent = '';
    for (const s of t.tags) { const li = document.createElement('li'); li.textContent = s; tags.appendChild(li); }
    U.$('#taskBlurb').textContent = t.blurb;
    U.$('#capL').textContent = t.capL; U.$('#capR').textContent = t.capR;
    seg(segL, t.segL, 'segL'); seg(segR, t.segR, 'segR');
    cvL.setAttribute('aria-label', t.ariaL); cvR.setAttribute('aria-label', t.ariaR);
    const dl = U.$('#taskNums'); dl.textContent = '';
    for (const [k, v, sub] of t.nums) {
      const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.innerHTML = U.math(k); dd.innerHTML = v;
      if (sub) { const s = document.createElement('small'); s.innerHTML = '  ' + U.math(sub); dd.appendChild(s); }
      d.append(dt, dd); dl.appendChild(d);
    }
    U.$('#taskNote').innerHTML = U.math(t.note());
    draw();
    if (focusSafe && innerWidth <= 980) tab.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: U.RM ? 'auto' : 'smooth' });
  }
  for (const [cv, side] of [[cvL, 0], [cvR, 1]]) {
    cv.addEventListener('pointermove', e => {
      const t = TASKS[st.i];
      if (!t.pick || e.pointerType === 'touch') return;
      const r = cv.getBoundingClientRect(), v = t.pick(side, e.clientX - r.left, e.clientY - r.top, r.width, r.height, st);
      if (v !== st.hl) { st.hl = v; draw(); }
    });
    cv.addEventListener('pointerleave', () => { if (st.hl !== -1) { st.hl = -1; draw(); } });
    cv.addEventListener('click', e => {
      const t = TASKS[st.i];
      if (!t.pick) return;
      const r = cv.getBoundingClientRect(), v = t.pick(side, e.clientX - r.left, e.clientY - r.top, r.width, r.height, st);
      st.hl = v === st.hl ? -1 : v; draw();
    });
  }
  U.onRedraw(draw);
  select(order[0], false);
}
}
