{
'use strict';
/* Results. Identification, on the night plate: the zero-input flows of four systems in 3D, with LFADS as trained or with
   its prior recentered; the patterns each fit keeps; the inputs of one trial; the head against its backbone.
   Prediction, on the page: every benchmark comparison, and the fusion frontier on Area2_Bump. */
const U = window.DLDU;
const { clamp, lerp, TAU } = U;
const D = U.D, T = U.T, N = U.nite;
const fmt3 = v => (v < 0 ? '−' : '') + Math.abs(v).toFixed(3);
const sans = { fontFamily: 'var(--sans)' };
const say = (parent, s, a, style) => { const t = U.svg('text', a, parent); t.textContent = s; Object.assign(t.style, sans, style || {}); return t; };

/* ------------------------------------------------------------------ four flows from the same eight states */
const cvs = ['#c3a', '#c3b', '#c3c', '#c3d'].map(s => U.$(s)), quad = U.$('#quad');
const flowT = U.$('#flowT'), play = U.$('#flowPlay'), seg = U.$('#lzSeg'), note = U.$('#lzNote'), who = U.$('#lzWho');
if (T && quad && cvs.every(Boolean) && flowT && play && seg && note) {
  const COLS = ['ink', 'violet', 'green', 'pink'], glCv = U.$('#cubeGl');
  let spots = [], X3 = null;
  let lz = 0;                                   // 0: LFADS as trained, 1: its prior recentered at zero
  const sysOf = v => U.bffSystem([0, 3, 1, lz ? 4 : 2][v]);
  const NOTE = [
    'LFADS learns where its input prior sits, so a zero input means something different in every fit. As trained, its three fits to the benchmark network keep 2, 2 and 3 patterns.',
    '<b>The prior now sits at zero.</b> A constant has moved from the input into the generator, without retraining, and no prediction made from inferred inputs changes. The three fits keep 6, 8 and 8 patterns.'
  ];
  const ARIA = [cvs[3].getAttribute('aria-label'), 'Zero-input flow of the same LFADS fit with its prior recentered at zero: all eight bit patterns stay where they started.'];
  let yaw = 0.62, pitch = 0.42, q = flowT.value / 100, run = null, raf = 0, last = 0, t = 0, on = false, free = true, key = '', drag = null;

  const tallies = U.$$('.tally', quad).map(p => {
    const dots = Array.from({ length: 8 }, (_, j) => { const i = document.createElement('i'); i.style.setProperty('--i', j); p.appendChild(i); return i; });
    const s = document.createElement('span'); p.appendChild(s);
    return { dots, s };
  });
  function tally() {
    const done = q > 0.985, k = done + '|' + lz;
    if (k === key) return;
    key = k;
    tallies.forEach((o, v) => {
      const held = sysOf(v).patternHeld;
      o.dots.forEach((d, j) => d.classList.toggle('on', done && held[j]));
      o.s.textContent = done ? held.filter(Boolean).length + ' of 8 kept' : 'flowing';
    });
  }
  function draw() {
    const y = yaw + (free && !U.RM ? 0.3 * Math.sin(t * 0.32) : 0), p = pitch + (free && !U.RM ? 0.05 * Math.sin(t * 0.23) : 0), R = U.rot(y, p);
    if (!spots.length) place();
    const gl = X3 && X3.ok && X3.draw(spots.map((s, v) => ({ sys: sysOf(v), color: U.N[COLS[v]], x: s.x, y: s.y, s: s.s, R })), q, t);
    cvs.forEach((cv, v) => {
      const g = U.fit(cv);
      U.flow3d(g.ctx, g.w, g.h, sysOf(v), R, q, { color: COLS[v], nite: true, labels: v === 0 && g.w > 200, scale: spots[v].s, bare: gl });
    });
    tally();
  }
  /* where each view sits on the shared canvas, in layout coordinates: the entry motion moves the plate as a whole */
  function place() {
    if (X3) X3.fit();
    spots = cvs.map(cv => { const f = cv.parentNode, w = cv.offsetWidth, h = cv.offsetHeight; return { x: f.offsetLeft + cv.offsetLeft + w / 2, y: f.offsetTop + cv.offsetTop + h / 2 + 2, s: Math.min(w, h) * 0.47 }; });
  }
  const halt = () => { run = null; play.textContent = 'Run the flow'; };
  function frame(ts) {
    raf = 0;
    if (U.RM || !on || document.hidden) return;
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 1 / 60); last = ts; t += dt;
    if (run !== null) {
      q = Math.min(1, q + dt / 3);
      flowT.value = Math.round(q * 100);
      if (q >= 1) halt();
    }
    draw();
    /* without WebGL the views rest once a run is over */
    if (run !== null || drag || (X3 && X3.ok)) raf = requestAnimationFrame(frame);
  }
  const start = () => { if (!raf && !U.RM && on && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };
  const refresh = () => { if (!raf) draw(); start(); };
  function begin(over) {
    if (U.RM) { q = 1; flowT.value = 100; draw(); return; }
    if (over || q > 0.995) q = 0;
    run = 1; play.textContent = 'Pause';
    refresh();
  }
  play.addEventListener('click', () => { if (run !== null) { halt(); return; } begin(false); });
  flowT.addEventListener('input', () => { halt(); q = flowT.value / 100; refresh(); });
  const lzBtns = U.$$('button', seg);
  lzBtns.forEach(b => b.addEventListener('click', () => {
    if (+b.dataset.lz === lz) return;
    lz = +b.dataset.lz;
    lzBtns.forEach(c => c.setAttribute('aria-pressed', String(c === b)));
    note.innerHTML = NOTE[lz];
    if (who) who.textContent = (lz ? 'prior recentered' : 'as trained') + ', co-bps 0.113';
    cvs[3].setAttribute('aria-label', ARIA[lz]);
    begin(true);
  }));
  note.innerHTML = NOTE[0];

  const take = () => { if (free) { yaw += U.RM ? 0 : 0.3 * Math.sin(t * 0.32); pitch += U.RM ? 0 : 0.05 * Math.sin(t * 0.23); free = false; } };
  cvs.forEach(cv => {
    cv.addEventListener('pointerdown', e => { take(); drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => {
      if (!drag || drag.id !== e.pointerId) return;
      yaw += (e.clientX - drag.x) * 0.01;
      if (e.pointerType !== 'touch') pitch = clamp(pitch + (e.clientY - drag.y) * 0.01, -1.35, 1.35);
      drag.x = e.clientX; drag.y = e.clientY;
      refresh();
    });
    const end = () => { drag = null; };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('keydown', e => {
      const k = e.key, d = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[k];
      if (!d) return;
      e.preventDefault(); take();
      yaw += d[0]; pitch = clamp(pitch + d[1], -1.35, 1.35); refresh();
    });
  });
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { on = es[0].isIntersecting; start(); }, { threshold: 0 }).observe(quad);
  document.addEventListener('visibilitychange', start);
  U.onRedraw(() => { key = ''; spots = []; draw(); });
  U.onMeasure(() => { spots = []; if (!raf) draw(); });
  if (glCv) X3 = U.cubes(glCv, () => { spots = []; draw(); start(); });
  draw();
}

/* ------------------------------------------------------------------ patterns kept, before and after, for every fit */
const stems = U.$('#stems');
if (stems && D) {
  const TXT = { LFADS: ['as trained', 'recentered'], DLD: ['backbone', 'head'] };
  const COL = { LFADS: ['var(--pink)', 'var(--pink)'], DLD: ['var(--violet)', 'var(--green)'] };
  const draw = () => {
    const W = Math.max(280, Math.round(stems.getBoundingClientRect().width)), H = 286, pl = 24, pr = 6, top = 40, bot = 30;
    stems.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    stems.textContent = '';
    const n = D.stems.reduce((s, g) => s + g.pairs.length, 0), g1 = 20, g2 = 34, dx = (W - pl - pr - 2 * g1 - g2 - 16) / (n - 4);
    const Y = v => top + (8 - v) / 8 * (H - top - bot);
    for (let v = 0; v <= 8; v += 2) {
      U.svg('line', { x1: pl, y1: Y(v), x2: W, y2: Y(v), stroke: v ? 'var(--line2)' : 'var(--line)', 'stroke-width': 1 }, stems);
      say(stems, String(v), { x: 0, y: Y(v) + 4.5, fill: 'var(--ink3)', 'font-size': 13.5 });
    }
    let x = pl + 14, i = 0;
    D.stems.forEach((g, k) => {
      if (k) x += (g.model === D.stems[k - 1].model ? g1 : g2);
      const x0 = x, [c0, c1] = COL[g.model];
      if (!k || g.model !== D.stems[k - 1].model) say(stems, g.model, { x: x0 - 7, y: 17, fill: g.model === 'DLD' ? 'var(--green-ink)' : 'var(--pink-ink)', 'font-size': 16, 'font-weight': 620 });
      g.pairs.forEach(([a, b], j) => {
        if (j) x += dx;
        const e = U.svg('g', {}, stems), tt = U.svg('title', {}, e);
        e.style.setProperty('--i', i++);
        tt.textContent = g.model + ', ' + (g.net === 'new' ? 'new network' : 'benchmark network') + ': ' + a + ' ' + TXT[g.model][0] + ', ' + b + ' ' + TXT[g.model][1];
        if (a !== b) U.svg('line', { x1: x, y1: Y(a), x2: x, y2: Y(b), stroke: c1, 'stroke-width': 2, 'stroke-opacity': 0.6, pathLength: 1, class: 'stm' }, e);
        U.svg('circle', { cx: x, cy: Y(b), r: 6.5, fill: c1, class: 'aft' }, e);
        U.svg('circle', { cx: x, cy: Y(a), r: 3.6, fill: c0, stroke: 'var(--night)', 'stroke-width': a === b ? 1.6 : 0 }, e);
      });
      say(stems, g.net === 'new' ? (W < 560 ? 'new' : 'new networks') : 'benchmark', { x: (x0 + x) / 2, y: H - 6, 'text-anchor': 'middle', fill: 'var(--ink2)', 'font-size': 13.5 });
    });
  };
  U.onRedraw(draw);
  draw();
}

/* ------------------------------------------------------------------ the inputs of one trial */
const inCv = U.$('#inCv'), inSeg = U.$('#inSeg'), inCap = U.$('#inCap');
if (inCv && inSeg && inCap && D) {
  let mode = 'bff';
  const CAP = {
    bff: 'The flip-flop trial of median input <i class="m">R</i><sup>2</sup>. White: true pulses, solid where a pulse flips its bit, faint where the bit already had that value. Orange: the inputs the head infers. LFADS recovers these pulses better (<i class="m">R</i><sup>2</sup> 0.202 vs. 0.132).',
    mt: 'The MultiTask trial of median input <i class="m">R</i><sup>2</sup>. White: true inputs. Orange: the head’s (<i class="m">R</i><sup>2</sup> 0.15). Pink: LFADS’s (0.02).'
  };
  const LAB = { bff: ['bit 1', 'bit 2', 'bit 3'], mt: D.mt.names };
  const trace = (ctx, a, n, X, Y, style, lw) => {
    ctx.strokeStyle = style; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    let pen = false;
    for (let k = 0; k < n; k++) {
      const v = a[k];
      if (v === null || Number.isNaN(v)) { pen = false; continue; }
      if (pen) ctx.lineTo(X(k + 0.5), Y(v)); else ctx.moveTo(X(k + 0.5), Y(v));
      pen = true;
    }
    ctx.stroke();
  };
  const draw = () => {
    const { ctx, w, h } = U.fit(inCv), I = D.inputs, M = D.mt, n = mode === 'bff' ? I.T : M.T, x0 = 66, gap = 14, rh = (h - gap * 2 - 4) / 3;
    const X = k => x0 + k / n * (w - x0);
    for (let c = 0; c < 3; c++) {
      const y0 = 2 + c * (rh + gap), lo = mode === 'bff' ? -1.15 : -0.72, hi = mode === 'bff' ? 1.15 : 1.75;
      const Y = v => y0 + (hi - clamp(v, lo, hi)) / (hi - lo) * rh;
      ctx.strokeStyle = N('line'); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x0, Y(0)); ctx.lineTo(w, Y(0)); ctx.stroke();
      U.text(ctx, LAB[mode][c], 0, Y(0) + 5, { size: 14, weight: 480, color: N('ink2') });
      if (mode === 'bff') {
        ctx.lineCap = 'butt';
        for (let k = 1; k < n; k++) {
          const v = I.pulses[c][k];
          if (!v) continue;
          ctx.strokeStyle = N('ink', I.bits[c][k] !== I.bits[c][k - 1] ? 1 : 0.34); ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.moveTo(X(k + 0.5), Y(0)); ctx.lineTo(X(k + 0.5), Y(v)); ctx.stroke();
        }
        trace(ctx, I.u[c], n, X, Y, N('orange'), 1.7);
      } else {
        trace(ctx, M.true[c], n, X, Y, N('ink', 0.42), 1);
        trace(ctx, M.lfads[c], n, X, Y, N('pink'), 1.9);
        trace(ctx, M.head[c], n, X, Y, N('orange'), 2.2);
      }
    }
  };
  U.$$('button', inSeg).forEach(b => b.addEventListener('click', () => {
    mode = b.dataset.in;
    U.$$('button', inSeg).forEach(c => c.setAttribute('aria-pressed', String(c === b)));
    inCap.innerHTML = CAP[mode];
    draw();
  }));
  inCap.innerHTML = CAP[mode];
  U.onRedraw(draw);
  draw();
}

/* ------------------------------------------------------------------ input R2: the head against its own backbone */
const sl = U.$('#slope');
if (sl && D) {
  const draw = () => {
    const W = Math.max(240, Math.round(sl.getBoundingClientRect().width)), step = 60, top = 40, H = top + D.inputR2.length * step - 6, vmax = 0.56, r = 6.5;
    sl.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    sl.textContent = '';
    const X = v => r + v / vmax * (W - 2 * r);
    /* legend */
    let x = 0;
    for (const [t, c, k] of [['backbone', 'var(--violet)', 0], ['head', 'var(--green)', 1], ['LFADS', 'var(--pink)', 2]]) {
      if (k < 2) U.svg('circle', { cx: x + 6, cy: 11, r: k ? 6 : 4, fill: c }, sl);
      else U.svg('line', { x1: x + 6, y1: 4, x2: x + 6, y2: 18, stroke: c, 'stroke-width': 2.4 }, sl);
      x += 17 + say(sl, t, { x: x + 17, y: 16, fill: 'var(--ink2)', 'font-size': 14 }).getComputedTextLength() + 18;
    }
    D.inputR2.forEach((d, i) => {
      const y = top + i * step + 34, g = U.svg('g', {}, sl);
      g.style.setProperty('--i', i);
      say(g, d.task, { x: 0, y: y - 15, fill: 'var(--ink)', 'font-size': 15, 'font-weight': 580 });
      const t = say(g, '', { x: W, y: y - 15, 'text-anchor': 'end', 'font-size': 15, fill: 'var(--ink3)' });
      t.style.fontVariantNumeric = 'tabular-nums';
      [[d.backbone.toFixed(3), 'var(--violet)', 520], [' → ', 'var(--ink3)', 400], [d.head.toFixed(3), 'var(--green-ink)', 640]].forEach(([s, c, w]) => { const p = U.svg('tspan', { fill: c, 'font-weight': w }, t); p.textContent = s; });
      U.svg('line', { x1: X(0), y1: y, x2: W, y2: y, stroke: 'var(--line2)', 'stroke-width': 1 }, g);
      U.svg('line', { x1: X(d.backbone), y1: y, x2: X(d.head), y2: y, stroke: 'var(--green)', 'stroke-width': 2.4, pathLength: 1, class: 'stm' }, g);
      if (d.lfads !== null) {
        const e = U.svg('g', d.aside ? { opacity: 0.45 } : {}, g), tt = U.svg('title', {}, e); tt.textContent = 'LFADS ' + d.lfads.toFixed(3) + (d.aside ? ', not preregistered' : '');
        U.svg('line', { x1: X(d.lfads), y1: y - 8, x2: X(d.lfads), y2: y + 8, stroke: 'var(--pink)', 'stroke-width': 2.4 }, e);
      }
      U.svg('circle', { cx: X(d.backbone), cy: y, r: 4, fill: 'var(--violet)' }, g);
      U.svg('circle', { cx: X(d.head), cy: y, r, fill: 'var(--green)', class: 'aft' }, g);
    });
  };
  U.onRedraw(draw);
  draw();
}

/* ------------------------------------------------------------------ every benchmark comparison */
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
  blocks.forEach((g, bi) => { add(g, 'rl'); add(g, 'gh grp', bi ? '5 ms bins' : '20 ms bins'); add(g, 'rl'); SHORT.forEach(s => add(g, 'gh', s)); });
  const describe = (ds, k, c) => {
    const m = k % 4, met = m === 1 ? (ds === 'DMFC_RSG' ? 'tp corr, lower is better' : 'velocity R²') : D.nlbMetrics[m].replace('R2', 'R²');
    const head = ds + ', ' + (k < 4 ? '20 ms' : '5 ms') + ', ' + met;
    if (!c) return { html: '<span class="w">' + ds + ': no PSTH here, because its reaches never repeat a condition.</span>', aria: head + ': not scored' };
    return {
      html: '<span class="w">' + U.math(head) + '</span><span class="v' + (c.lead ? ' win' : '') + '"><b>' + fmt3(c.dld) + '</b>DLD</span><span class="v"><b>' + fmt3(c.comp) + '</b>best comparable model</span>',
      aria: head + ': DLD ' + fmt3(c.dld) + ', best comparable single model ' + fmt3(c.comp) + '. ' + (c.lead ? 'DLD leads.' : 'The comparator leads.')
    };
  };
  let sel = null;
  D.nlb.forEach((row, i) => {
    blocks.forEach(g => add(g, 'rl', row.dataset));
    row.cells.forEach((c, k) => {
      const b = document.createElement('button'), d = describe(row.dataset, k, c);
      b.type = 'button';
      b.className = 'cell' + (c ? (c.lead ? ' lead' : '') : ' na');
      b.setAttribute('aria-label', d.aria);
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('mouseenter', () => { out.innerHTML = d.html; });
      b.addEventListener('mouseleave', () => { if (sel) out.innerHTML = sel.html; });
      b.addEventListener('click', () => {
        if (sel) { sel.b.classList.remove('sel'); sel.b.setAttribute('aria-pressed', 'false'); }
        sel = { b, html: d.html }; b.classList.add('sel'); b.setAttribute('aria-pressed', 'true'); out.innerHTML = d.html;
      });
      b.style.setProperty('--i', i * 4 + k % 4);
      blocks[k < 4 ? 0 : 1].appendChild(b);
    });
  });
  const first = U.$('.cell', grid);
  if (first) first.click();
}

/* ------------------------------------------------------------------ the fusion frontier on Area2_Bump */
const fc = U.$('#frontCv'), ws = U.$('#wSlider'), wo = U.$('#wOut');
if (fc && ws && wo && D) {
  const star = (ctx, x, y, r) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a)); }
    ctx.closePath();
  };
  const diamond = (ctx, x, y, r) => { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); };
  const lab = (ctx, s, x, y, o) => {
    ctx.font = (o.weight || 500) + ' ' + (o.size || 14) + 'px ' + U.SANS; ctx.textAlign = o.align || 'left'; ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = U.col('bg'); ctx.strokeText(s, x, y);
    ctx.fillStyle = o.color; ctx.fillText(s, x, y);
  };
  /* the clear spot for the weight's label around the three markers, at w = 0, 0.1, ... 1 (px from their mean) */
  const SPOT = [[53, 46], [51, 28], [50, 24], [39, 28], [14, 38], [-9, 41], [-20, 44], [-34, 41], [-44, 37], [-50, 14], [-54, 6]];
  const draw = () => {
    const { ctx, w: Wd, h: Hd } = U.fit(fc), F = D.frontier, small = Wd < 440, w = ws.value / 100;
    wo.textContent = w.toFixed(2);
    const R = { x: 50, y: 34, w: Wd - 58, h: Hd - 34 - 50 }, x0 = 0.77, x1 = 0.9, y0 = 0.893, y1 = 0.9105;
    const X = v => R.x + (v - x0) / (x1 - x0) * R.w, Y = v => R.y + R.h - (v - y0) / (y1 - y0) * R.h;
    ctx.lineWidth = 1; ctx.strokeStyle = U.col('line2');
    for (const v of [0.895, 0.9, 0.905, 0.91]) {
      ctx.beginPath(); ctx.moveTo(R.x, Y(v)); ctx.lineTo(R.x + R.w, Y(v)); ctx.stroke();
      U.text(ctx, v.toFixed(3), R.x - 9, Y(v) + 4.5, { size: 13, weight: 440, align: 'right', color: U.col('ink3') });
    }
    ctx.strokeStyle = U.col('line'); ctx.beginPath(); ctx.moveTo(R.x, R.y + R.h); ctx.lineTo(R.x + R.w, R.y + R.h); ctx.stroke();
    for (const v of [0.78, 0.82, 0.86, 0.9]) U.text(ctx, v.toFixed(2), X(v), R.y + R.h + 20, { size: 13, weight: 440, align: v === 0.9 ? 'right' : 'center', color: U.col('ink3') });
    U.rich(ctx, 'PSTH R², averages over trials', R.x + R.w, R.y + R.h + 43, { size: 14, align: 'right', color: U.col('ink2') });
    U.rich(ctx, 'velocity R², single trials', 0, 14, { size: 14, color: U.col('ink2') });
    F.forEach((f, i) => {
      ctx.strokeStyle = U.col('blue', [1, 0.62, 0.38][i]); ctx.lineWidth = 2; ctx.lineJoin = ctx.lineCap = 'round';
      ctx.beginPath(); f.line.forEach((p, j) => (j ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.stroke();
    });
    const c = k => [0, 1].map(j => F.reduce((s, f) => s + f[k][j], 0) / F.length);
    F.forEach(f => {
      ctx.fillStyle = U.col('blue'); ctx.beginPath(); ctx.arc(X(f.selected[0]), Y(f.selected[1]), 5.5, 0, TAU); ctx.fill();
      ctx.fillStyle = U.col('ink'); star(ctx, X(f.correction[0]), Y(f.correction[1]), 9); ctx.fill();
      ctx.strokeStyle = U.col('ink3'); ctx.lineWidth = 1.7; diamond(ctx, X(f.oracle[0]), Y(f.oracle[1]), 6); ctx.stroke();
    });
    const s = c('selected'), k = c('correction'), o = c('oracle');
    const lx = X(s[0]), ly = Y(0.9074) - 5;
    ctx.strokeStyle = U.col('blue', 0.7); ctx.lineWidth = 1.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(lx - 17, ly); ctx.lineTo(lx - 7, ly); ctx.quadraticCurveTo(lx, ly, lx, ly + 7); ctx.lineTo(lx, Y(Math.max(...F.map(f => f.selected[1]))) - 11); ctx.stroke();
    lab(ctx, 'selected readout', lx - 23, ly + 5, { align: 'right', color: U.col('blue'), weight: 600 });
    ctx.font = '600 14px ' + U.SANS;
    lab(ctx, 'correction', Math.min(X(k[0]) + 4, Wd - 3 - ctx.measureText('correction').width / 2), Y(Math.min(...F.map(f => f.correction[1]))) + 28, { align: 'center', color: U.col('ink'), weight: 600 });
    lab(ctx, 'true labels', X(o[0]) - 12, Y(Math.max(...F.map(f => f.oracle[1]))) - 1, { align: 'right', color: U.col('ink2') });
    let mx = 0, my = 0;
    F.forEach(f => {
      const fw = w * (f.line.length - 1), j = Math.min(f.line.length - 2, Math.floor(fw)), r = fw - j;
      const cx = X(lerp(f.line[j][0], f.line[j + 1][0], r)), cy = Y(lerp(f.line[j][1], f.line[j + 1][1], r));
      ctx.fillStyle = U.col('bg'); ctx.strokeStyle = U.col('blue'); ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(cx, cy, 6.5, 0, TAU); ctx.fill(); ctx.stroke();
      mx += cx / F.length; my += cy / F.length;
    });
    const j = Math.min(9, Math.floor(w * 10)), q = w * 10 - j, d = k => lerp(SPOT[j][k], SPOT[j + 1][k], q), size = small ? 13 : 14;
    const num = ' = ' + w.toFixed(2);
    ctx.font = '600 ' + size + 'px ' + U.SANS;
    const nw = ctx.measureText(num).width, tx = mx + d(0) - (nw + 11) / 2, ty = my + d(1) + 5;
    lab(ctx, num, tx + 11, ty, { color: U.col('blue'), weight: 600, size });
    U.text(ctx, 'w', tx, ty, { size: size + 3, italic: true, font: U.MATH, weight: 500, color: U.col('blue') });
  };
  ws.addEventListener('input', draw);
  U.onRedraw(draw);
  draw();
}

/* ------------------------------------------------------------------ once in view, the flows run and the frontier sweeps its weight */
{
  const once = (el, thr, fn) => {
    if (!el || U.RM || !('IntersectionObserver' in window)) return;
    const o = new IntersectionObserver(es => { if (es[0].isIntersecting) { o.disconnect(); fn(); } }, { threshold: thr });
    o.observe(el);
  };
  const play = U.$('#flowPlay'), flowT = U.$('#flowT');
  if (play && flowT) {
    let touched = false;
    flowT.addEventListener('input', e => { if (e.isTrusted) touched = true; });
    play.addEventListener('click', e => { if (e.isTrusted) touched = true; });
    once(U.$('#quad'), 0.35, () => setTimeout(() => { if (!touched && play.textContent !== 'Pause') play.click(); }, 300));
  }
  const ws = U.$('#wSlider');
  if (ws) {
    let touched = false;
    ['pointerdown', 'keydown'].forEach(k => ws.addEventListener(k, () => { touched = true; }));
    once(U.$('#frontCv'), 0.55, () => {
      if (touched) return;
      const end = +ws.value, t0 = performance.now();
      const f = now => {
        if (touched) return;
        const t = clamp((now - t0) / 1900), e = 1 - Math.pow(1 - t, 3);
        ws.value = String(Math.round(end * e));
        ws.dispatchEvent(new Event('input'));
        if (t < 1) requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });
  }
}
}
