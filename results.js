{
'use strict';
/* Results: the flip-flop flows of three models in 3D, bits kept, the inputs of one trial, the predictor's own split,
   every benchmark cell, and the readout frontier on Area2_Bump. */
const U = window.DLDU;
const { clamp, lerp, TAU } = U;
const D = U.D, T = U.T;
const fmt3 = v => (v < 0 ? '−' : '') + Math.abs(v).toFixed(3);

/* ------------------------------------------------------------------ the three flows */
const cvs = ['#c3a', '#c3b', '#c3c'].map(s => U.$(s));
const flowT = U.$('#flowT'), play = U.$('#flowPlay'), cubeOn = U.$('#cubeOn');
if (T && cvs.every(Boolean) && flowT && play && cubeOn) {
  const COLS = ['ink2', 'green', 'pink'];
  let yaw = 0.62, pitch = 0.42, q = flowT.value / 100, raf = 0;
  const draw = () => {
    const R = U.rot(yaw, pitch);
    cvs.forEach((cv, k) => {
      const g = U.fit(cv);
      U.flow3d(g.ctx, g.w, g.h, U.bffSystem(k), R, q, { color: COLS[k], cube: cubeOn.checked, labels: g.w > 250 });
    });
  };
  const halt = () => { if (raf) cancelAnimationFrame(raf); raf = 0; play.textContent = 'Run the flow'; };
  play.addEventListener('click', () => {
    if (raf) { halt(); return; }
    if (U.RM) { q = 1; flowT.value = 100; draw(); return; }
    if (q > 0.995) q = 0;
    const q0 = q, t0 = performance.now();
    play.textContent = 'Pause';
    const f = now => {
      raf = 0;
      q = Math.min(1, q0 + (now - t0) / 2800);
      flowT.value = Math.round(q * 100);
      draw();
      if (q < 1) raf = requestAnimationFrame(f); else halt();
    };
    raf = requestAnimationFrame(f);
  });
  flowT.addEventListener('input', () => { halt(); q = flowT.value / 100; draw(); });
  cubeOn.addEventListener('change', draw);
  let drag = null;
  cvs.forEach(cv => {
    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => {
      if (!drag || drag.id !== e.pointerId) return;
      yaw += (e.clientX - drag.x) * 0.01;
      if (e.pointerType !== 'touch') pitch = clamp(pitch + (e.clientY - drag.y) * 0.01, -1.35, 1.35);
      drag.x = e.clientX; drag.y = e.clientY;
      draw();
    });
    const end = () => { drag = null; };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('keydown', e => {
      const k = e.key;
      if (k === 'ArrowLeft') yaw -= 0.12; else if (k === 'ArrowRight') yaw += 0.12;
      else if (k === 'ArrowUp') pitch = clamp(pitch - 0.12, -1.35, 1.35); else if (k === 'ArrowDown') pitch = clamp(pitch + 0.12, -1.35, 1.35);
      else return;
      e.preventDefault(); draw();
    });
  });
  U.onRedraw(draw);
  draw();
}

/* ------------------------------------------------------------------ bits kept over 200 steps */
const mb = U.$('#memBars');
if (mb && D) {
  const mem = D.ctd['3BFF'].Memory;
  const groups = [
    [null, [['DLD head', 'DLD', 'var(--green)', true], ['LFADS', 'LFADS', 'var(--pink)'], ['LangevinFlow', 'LangevinFlow', 'var(--grey)']]],
    ['Given the true inputs', [['GRU*', 'GRU*'], ['NODE*', 'NODE*'], ['FINDR*', 'FINDR*'], ['LDS*', 'LDS*']]]
  ];
  for (const [title, rows] of groups) {
    if (title) { const p = document.createElement('p'); p.className = 'bgrp'; p.textContent = title; mb.appendChild(p); }
    for (const [name, key, color, me] of rows) {
      const v = mem[key];
      if (v === null || v === undefined) continue;
      const row = document.createElement('div'), a = document.createElement('span'), t = document.createElement('div'), i = document.createElement('i'), b = document.createElement('span');
      row.className = 'brow' + (me ? ' me' : '');
      a.textContent = name;
      t.className = 't';
      i.style.setProperty('--c', color || 'var(--grey)');
      i.style.width = (v * 100).toFixed(1) + '%';
      b.className = 'v'; b.textContent = Math.round(v * 100) + '%';
      t.appendChild(i);
      row.append(a, t, b);
      row.setAttribute('aria-label', name + ': ' + Math.round(v * 100) + ' percent');
      mb.appendChild(row);
    }
  }
}

/* ------------------------------------------------------------------ the inputs of one trial */
const inCv = U.$('#inCv');
if (inCv && D) {
  const draw = () => {
    const { ctx, w, h } = U.fit(inCv), I = D.inputs, n = I.T, gap = 8;
    const l1 = 'true pulses', l2 = 'inferred input ';
    ctx.font = '600 13px ' + U.SANS;
    const w1 = ctx.measureText(l1).width;
    ctx.strokeStyle = U.col('ink'); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(4, 8); ctx.lineTo(4, 16); ctx.stroke();
    U.text(ctx, l1, 12, 16, { size: 13, weight: 600, color: U.col('ink') });
    ctx.strokeStyle = U.col('orange'); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(w1 + 28, 12); ctx.lineTo(w1 + 44, 12); ctx.stroke();
    const w2 = U.text(ctx, l2, w1 + 50, 16, { size: 13, weight: 600, color: U.col('orange-ink') });
    U.text(ctx, 'û', w1 + 50 + w2, 16, { size: 15, font: U.MATH, italic: true, weight: 400, color: U.col('orange-ink') });
    const top = 28, rh = (h - top - gap * 2) / 3, cw = w / n;
    for (let c = 0; c < 3; c++) {
      const y0 = top + c * (rh + gap), mid = y0 + rh / 2, amp = rh * 0.44;
      ctx.fillStyle = U.col('ink', U.dark ? 0.08 : 0.05);
      let run = -1;
      for (let k = 0; k <= n; k++) {
        const on = k < n && I.bits[c][k] > 0.5;
        if (on && run < 0) run = k;
        if (!on && run >= 0) { ctx.fillRect(run * cw, y0, (k - run) * cw, rh); run = -1; }
      }
      ctx.strokeStyle = U.col('line'); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();
      for (let k = 0; k < n; k++) {
        const v = I.pulses[c][k];
        if (!v) continue;
        const flip = k > 0 && I.bits[c][k] !== I.bits[c][k - 1], x = (k + 0.5) * cw;
        ctx.strokeStyle = U.col('ink', flip ? 0.92 : 0.3); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, mid); ctx.lineTo(x, mid - v * amp); ctx.stroke();
      }
      ctx.strokeStyle = U.col('orange', 0.95); ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
      ctx.beginPath();
      let pen = false;
      for (let k = 0; k < n; k++) {
        const v = I.u[c][k];
        if (v === null) { pen = false; continue; }
        const x = (k + 0.5) * cw, y = mid - clamp(v, -1.2, 1.2) * amp;
        if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        pen = true;
      }
      ctx.stroke();
    }
  };
  U.onRedraw(draw);
  draw();
}

/* ------------------------------------------------------------------ the predictor's own split */
const sl = U.$('#slope');
if (sl) {
  const ROWS = [['3BFF', 0.064, 0.132], ['RandomTarget', 0.164, 0.349], ['MultiTask', 0.029, 0.145]];
  const draw = () => {
    const W = Math.max(240, Math.round(sl.getBoundingClientRect().width)), H = 236, pl = 8, pr = 14, top = 64, step = 56, axY = top + 2 * step + 32;
    sl.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    sl.textContent = '';
    const x = v => pl + v / 0.4 * (W - pl - pr);
    const T2 = (s, a, cls, style) => { const t = U.svg('text', a, sl); t.textContent = s; if (cls) t.setAttribute('class', cls); if (style) Object.assign(t.style, style); return t; };
    const sans = { fontFamily: 'var(--sans)' };
    /* legend */
    U.svg('circle', { cx: pl + 6, cy: 14, r: 5.5, fill: 'var(--bg)', stroke: 'var(--ink2)', 'stroke-width': 2.4 }, sl);
    const t1 = T2('predictor’s own flow', { x: pl + 17, y: 18.5, fill: 'var(--ink2)', 'font-size': 12.5 }, null, sans);
    const lx = pl + 17 + t1.getComputedTextLength() + 16;
    U.svg('circle', { cx: lx + 6, cy: 14, r: 6.5, fill: 'var(--green)' }, sl);
    T2('generative head', { x: lx + 17, y: 18.5, fill: 'var(--ink2)', 'font-size': 12.5 }, null, sans);
    /* grid */
    for (const v of [0.1, 0.2, 0.3, 0.4]) {
      U.svg('line', { x1: x(v), y1: 34, x2: x(v), y2: axY, stroke: 'var(--line)', 'stroke-width': 1, 'stroke-dasharray': '2 4' }, sl);
      if (x(v) > 66) T2(v.toFixed(1), { x: x(v), y: axY + 16, 'text-anchor': v === 0.4 ? 'end' : 'middle', fill: 'var(--ink2)', 'font-size': 12 }, null, sans);
    }
    U.svg('line', { x1: x(0), y1: axY, x2: x(0.4), y2: axY, stroke: 'var(--line)', 'stroke-width': 1.5 }, sl);
    const ax = T2('input ', { x: pl, y: axY + 16, fill: 'var(--ink)', 'font-size': 12.5, 'font-weight': 600 }, null, sans);
    const r2 = U.svg('tspan', { 'font-style': 'italic' }, ax); r2.textContent = 'R';
    r2.style.fontFamily = 'var(--math)';
    const sup = U.svg('tspan', { dy: -5, 'font-size': 9 }, ax); sup.textContent = '2';
    ROWS.forEach(([name, a, b], i) => {
      const y = top + i * step, xa = x(a), xb = x(b);
      T2(name, { x: pl, y: y - 14, fill: 'var(--ink)', 'font-size': 13.5, 'font-weight': 700 }, null, sans);
      U.svg('line', { x1: xa + 8, y1: y, x2: xb - 12, y2: y, stroke: 'var(--green)', 'stroke-width': 3, 'stroke-linecap': 'round' }, sl);
      U.svg('path', { d: `M${xb - 8} ${y} L${xb - 17} ${y - 5.5} L${xb - 17} ${y + 5.5} Z`, fill: 'var(--green)' }, sl);
      U.svg('circle', { cx: xa, cy: y, r: 6, fill: 'var(--bg)', stroke: 'var(--ink2)', 'stroke-width': 2.4 }, sl);
      U.svg('circle', { cx: xb, cy: y, r: 7, fill: 'var(--green)' }, sl);
      T2(a.toFixed(3), { x: Math.max(pl, Math.min(xa - 6, xb - 57)), y: y + 21, fill: 'var(--ink2)', 'font-size': 12.5 }, null, sans);
      const end = xb + 20 > W;
      T2(b.toFixed(3), { x: end ? xb + 7 : xb, y: y + 21, 'text-anchor': end ? 'end' : 'middle', fill: 'var(--green-ink)', 'font-size': 12.5, 'font-weight': 700 }, null, sans);
    });
  };
  U.onRedraw(draw);
  draw();
}

/* ------------------------------------------------------------------ every benchmark cell */
const grid = U.$('#nlbGrid'), out = U.$('#nlbOut');
if (grid && out && D) {
  const SHORT = ['co', 'beh', 'psth', 'fp'];
  const inner = document.createElement('div'); inner.className = 'nlbin'; grid.appendChild(inner);
  const blocks = ['20 ms', '5 ms'].map((lab, bi) => {
    const g = document.createElement('div');
    g.className = 'nlbg' + (bi ? ' b5' : '');
    g.setAttribute('role', 'group'); g.setAttribute('aria-label', lab + ' bins');
    inner.appendChild(g);
    return g;
  });
  const add = (g, cls, txt) => { const d = document.createElement('div'); if (cls) d.className = cls; if (txt) d.textContent = txt; g.appendChild(d); return d; };
  blocks.forEach((g, bi) => { add(g, 'rl'); add(g, 'gh grp', bi ? '5 ms' : '20 ms'); add(g, 'rl'); SHORT.forEach(s => add(g, 'gh', s)); });
  const describe = (ds, k, c) => {
    const bin = k < 4 ? '20 ms' : '5 ms', m = k % 4;
    const met = m === 1 ? (ds === 'DMFC_RSG' ? 'behavior (tp corr, lower is better)' : 'behavior (velocity R²)') : D.nlbMetrics[m].replace('R2', 'R²');
    if (!c) return '<b>' + ds + '</b>, ' + bin + ', PSTH R²: not scored, because its reaches never repeat a condition.';
    return '<b>' + ds + '</b>, ' + bin + ', ' + met + ': DLD <b>' + fmt3(c.dld) + '</b>, best comparable single model ' + fmt3(c.comp) + '. ' + (c.lead ? 'DLD leads.' : 'The comparator leads.');
  };
  let sel = null;
  D.nlb.forEach(row => {
    blocks.forEach(g => add(g, 'rl', row.dataset));
    row.cells.forEach((c, k) => {
      const b = document.createElement('button'), html = describe(row.dataset, k, c);
      b.type = 'button';
      b.className = 'cell' + (c ? (c.lead ? ' lead' : '') : ' na');
      b.setAttribute('aria-label', html.replace(/<[^>]+>/g, ''));
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('mouseenter', () => { out.innerHTML = html; });
      b.addEventListener('mouseleave', () => { if (sel) out.innerHTML = sel.html; });
      b.addEventListener('click', () => {
        if (sel) { sel.b.classList.remove('sel'); sel.b.setAttribute('aria-pressed', 'false'); }
        sel = { b, html }; b.classList.add('sel'); b.setAttribute('aria-pressed', 'true'); out.innerHTML = html;
      });
      blocks[k < 4 ? 0 : 1].appendChild(b);
    });
  });
  const first = U.$('.cell', grid);
  if (first) first.click();
}

/* ------------------------------------------------------------------ the readout frontier on Area2_Bump */
const fc = U.$('#frontCv'), ws = U.$('#wSlider'), wo = U.$('#wOut');
if (fc && ws && wo && D) {
  const star = (ctx, x, y, r) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a)); }
    ctx.closePath();
  };
  const diamond = (ctx, x, y, r) => { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); };
  const draw = () => {
    const { ctx, w: Wd, h: Hd } = U.fit(fc), F = D.frontier, small = Wd < 440, w = ws.value / 100;
    wo.textContent = w.toFixed(2);
    const items = [['line', 'fusion weight w from 0 to 1'], ['circle', 'selected readout'], ['star', 'correction'], ['diamond', 'true labels']];
    ctx.font = '500 12.5px ' + U.SANS;
    let lx = 0, ly = 10;
    items.forEach(([s, t]) => {
      const wd = ctx.measureText(t).width + 30;
      if (lx + wd > Wd) { lx = 0; ly += 20; }
      const cx = lx + 8;
      if (s === 'line') { ctx.strokeStyle = U.col('blue'); ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 16, ly); ctx.stroke(); }
      if (s === 'circle') { ctx.fillStyle = U.col('blue'); ctx.beginPath(); ctx.arc(cx, ly, 5, 0, TAU); ctx.fill(); }
      if (s === 'star') { ctx.fillStyle = U.col('ink'); star(ctx, cx, ly, 7.5); ctx.fill(); }
      if (s === 'diamond') { ctx.strokeStyle = U.col('ink3'); ctx.lineWidth = 1.6; diamond(ctx, cx, ly, 5.5); ctx.stroke(); }
      U.text(ctx, t, lx + 22, ly + 4.5, { size: 12.5, weight: 500 });
      lx += wd + 6;
    });
    const top = ly + 40;
    const R = { x: small ? 40 : 48, y: top, w: Wd - (small ? 44 : 56), h: Hd - top - 36 };
    const x0 = 0.77, x1 = 0.9, y0 = 0.893, y1 = 0.91;
    const X = v => R.x + (v - x0) / (x1 - x0) * R.w, Y = v => R.y + R.h - (v - y0) / (y1 - y0) * R.h;
    ctx.lineWidth = 1;
    for (const v of [0.78, 0.82, 0.86, 0.9]) {
      ctx.strokeStyle = U.col('line'); ctx.beginPath(); ctx.moveTo(X(v), R.y); ctx.lineTo(X(v), R.y + R.h); ctx.stroke();
      U.text(ctx, v.toFixed(2), X(v), R.y + R.h + 17, { size: 12, align: v === 0.9 ? 'right' : 'center' });
    }
    for (const v of [0.895, 0.9, 0.905, 0.91]) {
      ctx.strokeStyle = U.col('line'); ctx.beginPath(); ctx.moveTo(R.x, Y(v)); ctx.lineTo(R.x + R.w, Y(v)); ctx.stroke();
      U.text(ctx, v.toFixed(3), R.x - 6, Y(v) + 4, { size: 12, align: 'right' });
    }
    U.text(ctx, 'PSTH R² (trial-averaged)', R.x + R.w, R.y + R.h + 33, { size: 12.5, align: 'right', color: U.col('ink'), weight: 600 });
    U.text(ctx, 'velocity R² (single trials)', R.x - (small ? 36 : 44), R.y - 12, { size: 12.5, color: U.col('ink'), weight: 600 });
    F.forEach((f, i) => {
      ctx.strokeStyle = U.col('blue', [0.95, 0.7, 0.5][i]); ctx.lineWidth = 1.8; ctx.lineJoin = 'round';
      ctx.beginPath(); f.line.forEach((p, j) => (j ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.stroke();
      ctx.fillStyle = U.col('blue', 0.55);
      f.line.forEach(p => { ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), 1.8, 0, TAU); ctx.fill(); });
    });
    F.forEach(f => {
      ctx.fillStyle = U.col('blue'); ctx.beginPath(); ctx.arc(X(f.selected[0]), Y(f.selected[1]), 5, 0, TAU); ctx.fill();
      ctx.fillStyle = U.col('ink'); star(ctx, X(f.correction[0]), Y(f.correction[1]), 8); ctx.fill();
      ctx.strokeStyle = U.col('ink3'); ctx.lineWidth = 1.6; diamond(ctx, X(f.oracle[0]), Y(f.oracle[1]), 5.5); ctx.stroke();
    });
    let lp = null;
    F.forEach((f, i) => {
      const fw = w * (f.line.length - 1), j = Math.min(f.line.length - 2, Math.floor(fw)), r = fw - j;
      const cx = X(lerp(f.line[j][0], f.line[j + 1][0], r)), cy = Y(lerp(f.line[j][1], f.line[j + 1][1], r));
      ctx.strokeStyle = U.col('bg'); ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cx, cy, 6.5, 0, TAU); ctx.stroke();
      ctx.strokeStyle = U.col('blue'); ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(cx, cy, 6.5, 0, TAU); ctx.stroke();
      if (i === 0) lp = [cx - 10, cy - 12];
    });
    if (lp) {
      const lab = 'w = ' + w.toFixed(2);
      ctx.font = '650 13px ' + U.SANS; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = U.col('bg'); ctx.strokeText(lab, lp[0], lp[1]);
      U.text(ctx, lab, lp[0], lp[1], { color: U.col('blue'), size: 13, weight: 650, align: 'right' });
    }
  };
  ws.addEventListener('input', draw);
  U.onRedraw(draw);
  draw();
}
}
