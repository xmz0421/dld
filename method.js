{
'use strict';
/* DLD as a transit map. The violet backbone line forks at the latent path z into the blue prediction line and the green
   identification line, which starts at a stop-gradient gate; the seam of the hero runs between the two. The map is built
   at the box's own width, so its text keeps the CSS sizes: rows of stations with a small picture each on wide screens,
   two columns on narrow ones. Coupling the parts opens the gate and shows what the paper's ablation measured. */
const U = window.DLDU;
const { clamp } = U, D = U.D;
const box = U.$('#mapBox'), status = U.$('#mapStatus'), bFwd = U.$('#runFwd'), bGrad = U.$('#runGrad'), sgOff = U.$('#sgOff'), abl = U.$('#abl');

if (box && status && bFwd && bGrad && sgOff) {
  const M = s => '<i class="m">' + s + '</i>';
  const COL = { v: 'var(--violet)', f: 'var(--violet)', b: 'var(--blue)', g: 'var(--green)' };
  /* name, sub: lines of [text, kind] segments; kind 'm' is maths, 's' a subscript. subN: when room is short */
  const ST = {
    spikes: { ln: 'v', kind: 'end', name: [[['spikes']]], sub: [[['held-in, masked']]],
      tip: 'Spike counts of the held-in neurons. During training, bins are masked at random.' },
    enc: { ln: 'v', name: [[['encoder']]], sub: [[['BiGRU']]],
      tip: 'A bidirectional GRU reads the visible counts and gives Gaussian evidence about the latent state in each bin.' },
    post: { ln: 'v', name: [[['posterior']]], sub: [[['product of Gaussians']]], subN: [[['product of']], [['Gaussians']]],
      tip: 'The encoder’s evidence and the retrieval prior join as a product of Gaussians.' },
    prior: { ln: 'f', kind: 'end', name: [[['retrieval prior']]], sub: [[['condition averages']]],
      tip: 'A retrieval expert weighs time-shifted condition averages from training trials.' },
    z: { ln: 'v', kind: 'hub', name: [[['latent path '], ['z', 'm']]], sub: [],
      tip: 'The posterior latent path ' + M('z') + '. Both parts start here, and neither can change it.' },
    dec: { ln: 'b', name: [[['decoder '], ['D', 'm']]], sub: [[['rates '], ['λ', 'm']]],
      tip: 'The decoder ' + M('D') + ' maps each state to the log-rates of the neurons.' },
    emc: { ln: 'b', name: [[['episodic memory']]], nameN: [[['episodic']], [['memory']]], sub: [[['credibility gate']]], subN: [[['credibility']], [['gate']]],
      tip: 'An episodic memory finds training bins with similar predicted rates and transfers their errors through a credibility gate.' },
    fuse: { ln: 'b', name: [[['library fusion']]], nameN: [[['library']], [['fusion']]], sub: [[['weight '], ['w', 'm']]],
      tip: 'A logarithmic pool of the rates and a library of condition averages, with weight ' + M('w') + '.' },
    corr: { ln: 'b', kind: 'opt', name: [[['correction']]], sub: [[['optional']]],
      tip: 'An optional condition-aware correction. The benchmark table does not use it.' },
    pred: { ln: 'b', kind: 'end', name: [[['predicted rates']]], nameN: [[['predicted']], [['rates']]], sub: [[['scored by the benchmark']]], subN: [[['scored by']], [['the benchmark']]],
      tip: 'Rates of held-out neurons and future bins, as the Neural Latents Benchmark scores them.' },
    sg: { ln: 'g', kind: 'gate', name: [[['stop-gradient']]], nameN: [[['stop-']], [['gradient']]], sub: [[['reads, never writes']]], subN: [[['reads,']], [['never writes']]],
      tip: 'Everything the head reads passes a stop-gradient, so its training cannot reach the backbone or the readout.' },
    flow: { ln: 'g', name: [[['flow '], ['G', 'm']]], sub: [[['F', 'm'], ['pred', 's'], [' + residual']]],
      tip: M('G') + '(' + M('z') + ') = ' + M('F') + '<sub>pred</sub>(' + M('z') + ') plus a residual network.' },
    inp: { ln: 'g', name: [[['inputs '], ['û', 'm']]], sub: [[['no bias']]],
      tip: 'Inputs ' + M('û') + ', linear in the encoder features and without a bias, so that zero features mean zero input.' },
    roll: { ln: 'g', name: [[['rollout']]], sub: [[['G', 'm'], ['('], ['z', 'm'], [') + '], ['Bû', 'm']]],
      tip: 'From the posterior state at the start of each segment, ' + M('z') + '<sub><i>t</i>+1</sub> = ' + M('G') + '(' + M('z') + '<sub><i>t</i></sub>) + ' + M('B') + '<sub>head</sub>' + M('û') + '<sub><i>t</i></sub>.' },
    lik: { ln: 'g', kind: 'end', name: [[['Poisson likelihood']]], nameN: [[['Poisson']], [['likelihood']]], sub: [[['under the decoder']]], subN: [[['under the']], [['decoder']]],
      tip: 'The rollout is scored by the Poisson likelihood of the spikes under the backbone’s decoder.' }
  };
  /* one small picture per station, in a 56 by 30 box around the origin; dots are [x, y, r] */
  const GL = {
    spikes: { d: 'M-24-13v6M-17-13v6M4-13v6M12-13v6M16-13v6M-20-4v6M-6-4v6M-1-4v6M20-4v6M-25 5v6M-12 5v6M3 5v6M8 5v6M24 5v6' },
    enc: { d: 'M-22-6H20m-6-5 6 5-6 5M22 7H-20m6-5-6 5 6 5' },
    prior: { d: 'M-26 9C-15 9-13-12-3-12S9 9 26 9M-26 12C-10 12-7-3 4-3S17 12 26 12' },
    dec: { d: 'M-21 0 17-12M-21 0 17-4M-21 0 17 4M-21 0 17 12', dots: [[-21, 0, 3.4], [19, -12, 2.2], [19, -4, 2.2], [19, 4, 2.2], [19, 12, 2.2]] },
    emc: { grid: true },
    fuse: { d: 'M-26-11C-8-11-7 0 9 0H26M-26 11C-8 11-7 0 9 0' },
    corr: { d: 'M-24-11C-8-11 6-6 9 12', star: [17, -6] },
    pred: { d: 'M-26 9C-18 9-17-11-9-11S0 7 9 7 17-12 26-12' },
    flow: { d: 'M-25 11C-14 10-9 5-6-3m-5 1 5-1 1 5M-6 12C4 10 9 4 11-5m-5 1 5-1 1 5M12 12C19 9 23 3 24-5m-5 2 5-2 2 5' },
    inp: { d: 'M-26 3H-14V-12H-9V3H4V13H9V3H26' },
    roll: { d: 'M-24 9-12 0 0-6 12-7 24-2', dots: [[-24, 9, 3], [-12, 0, 2.4], [0, -6, 2.4], [12, -7, 2.4], [24, -2, 2.4]] },
    lik: { d: 'M-20 13V3M-12 13V-7M-4 13V-13M4 13V-5M12 13V4M20 13V9', w: 4 }
  };
  const ORDER = { v: ['spikes', 'enc', 'post', 'z'], f: ['prior'], b: ['dec', 'emc', 'fuse', 'corr', 'pred'], g: ['sg', 'flow', 'inp', 'roll', 'lik'] };
  const plain = lines => lines.map(l => l.map(s => s[0]).join('')).join(' ');
  const MSG = {
    idle: 'Select a stop to see what it does.',
    f1: '<b>Backbone.</b> The encoder reads the held-in spikes and, with the retrieval prior, infers the latent path ' + M('z') + '.',
    f2: '<b>Fork.</b> The readout turns ' + M('z') + ' into predicted rates, and the head rolls out its own flow from the same states.',
    f3: '<b>Two answers from one path.</b> Predictions come from the readout, dynamics and inputs from the head, and neither can change ' + M('z') + '.',
    g1: '<b>Gradients stop at the gate.</b> Three different heads were trained on each of the five benchmark flip-flop backbones: all 54 tensors of the predictor, and every prediction, stayed identical to the last bit.',
    o1: '<b>The gate is open.</b> The head’s gradients reach the backbone and move ' + M('z') + ', and every prediction with it.',
    o2: '<b>The gate is open.</b> The head’s gradients reach the backbone and move ' + M('z') + ', and every prediction with it. In the ablation, co-bps falls in all eight paired runs, and on the flip-flop the head keeps 1 to 4 patterns instead of 6 to 8.',
    off: 'The gate is open. Train the head to see where its gradients go.',
    on: 'The gate is closed again.'
  };
  const talk = h => { status.innerHTML = h; };

  /* ------------------------------------------------ geometry */
  function poly(pts) {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts, cum, len: cum[cum.length - 1] };
  }
  /* corners become arcs, sampled finely enough to travel along */
  function rounded(pts, r) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], la = Math.hypot(b[0] - a[0], b[1] - a[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
      const d = Math.min(r, la / 2, lc / 2), p = [b[0] + (a[0] - b[0]) * d / la, b[1] + (a[1] - b[1]) * d / la], q = [b[0] + (c[0] - b[0]) * d / lc, b[1] + (c[1] - b[1]) * d / lc];
      for (let k = 0; k <= 14; k++) { const t = k / 14, u = 1 - t; out.push([u * u * p[0] + 2 * u * t * b[0] + t * t * q[0], u * u * p[1] + 2 * u * t * b[1] + t * t * q[1]]); }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  function at(p, s) {
    s = clamp(s, 0, p.len);
    let i = 1;
    while (i < p.pts.length - 1 && p.cum[i] < s) i++;
    const a = p.pts[i - 1], b = p.pts[i], t = (s - p.cum[i - 1]) / ((p.cum[i] - p.cum[i - 1]) || 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
  function arcOf(p, q) {
    let best = 0, bd = 1e9;
    for (let i = 1; i < p.pts.length; i++) {
      const a = p.pts[i - 1], b = p.pts[i], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
      const t = clamp(((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2);
      const d = Math.hypot(a[0] + dx * t - q[0], a[1] + dy * t - q[1]);
      if (d < bd) { bd = d; best = p.cum[i - 1] + t * Math.sqrt(L2); }
    }
    return best;
  }
  function piece(p, s0, s1) {
    const lo = Math.min(s0, s1), hi = Math.max(s0, s1), mids = [];
    for (let i = 0; i < p.pts.length; i++) if (p.cum[i] > lo && p.cum[i] < hi) mids.push(p.pts[i]);
    if (s0 > s1) mids.reverse();
    return [at(p, s0)].concat(mids, [at(p, s1)]);
  }
  /* the same path, shifted by e px to the left of its direction */
  function beside(pts, e) {
    return pts.map((q, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      return [q[0] + dy / l * e, q[1] - dx / l * e];
    });
  }
  const dOf = pts => pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ');

  /* P: x, y and the side of the label; pictures sit on the other side of the line */
  function wide(W) {
    const mL = 58, mR = 84, gap = 106, xF = mL + 0.325 * (W - mL - mR), sV = (xF - mL) / 3, xs = xF + gap + 46, sp = (W - mR - xs) / 4;
    /* close stations stack their labels, which takes two more rows */
    const stack = sp < 126, up = stack ? 36 : 0, yB = 74 + up, yV = yB + gap, yG = yV + gap;
    const P = { spikes: [mL, yV, 'below'], enc: [mL + sV, yV, 'below'], post: [mL + 2 * sV, yV, 'below'], prior: [mL + 2 * sV, yV - 86, 'above'], z: [xF, yV, 'wedge'] };
    ORDER.b.forEach((k, i) => { P[k] = [xs + i * sp, yB, 'above']; });
    ORDER.g.forEach((k, i) => { P[k] = [xs + i * sp, yG, 'below']; });
    return {
      W, H: yG + 58 + up, narrow: false, stack, tight: sp < 138, P, seam: [xF + 150, W, yV],
      pts: { v: [[mL, yV], [xF, yV]], f: [P.prior.slice(0, 2), [P.post[0], yV]], b: rounded([[xF, yV], [xF + gap, yB], [W - mR, yB]], 46), g: rounded([[xF, yV], [xF + gap, yG], [W - mR, yG]], 46) }
    };
  }
  function narrow(W) {
    const cx = Math.round(W / 2), top = 22, st = 58, d = 40, yF = top + 3 * st, y0 = yF + d + 44, s2 = 74, xb = cx - d, xg = cx + d, yEnd = y0 + 4 * s2;
    const P = { spikes: [cx, top, 'right'], enc: [cx, top + st, 'right'], post: [cx, top + 2 * st, 'right'], prior: [cx - 92, top + 2 * st, 'above'], z: [cx, yF, 'right'] };
    ORDER.b.forEach((k, i) => { P[k] = [xb, y0 + i * s2, 'left']; });
    ORDER.g.forEach((k, i) => { P[k] = [xg, y0 + i * s2, 'right']; });
    return {
      W, H: yEnd + 34, narrow: true, stack: true, tight: true, P, seam: null,
      pts: { v: [[cx, top], [cx, yF]], f: [P.prior.slice(0, 2), [cx, P.post[1]]], b: rounded([[cx, yF], [xb, yF + d], [xb, yEnd]], 22), g: rounded([[cx, yF], [xg, yF + d], [xg, yEnd]], 22) }
    };
  }

  /* ------------------------------------------------ drawing */
  let L = null, G = null, svg = null, els = {}, pics = {}, tok = {}, trailEl = null, tipEl = null, flashEl = null, gateEl = null, gateSub = null;
  let visited = new Set(), lit = true, affected = false, trail = null;

  function text(g, x, y, lines, cls, anchor, lh) {
    const t = U.svg('text', { x: x.toFixed(1), y: y.toFixed(1), class: cls, 'text-anchor': anchor }, g);
    let cur = 0;
    lines.forEach((segs, i) => {
      const row = U.svg('tspan', { x: x.toFixed(1), dy: i ? lh - cur : 0 }, t);
      cur = 0;
      for (const [s, kind] of segs) {
        const want = kind === 's' ? 4 : 0, a = {};
        if (kind === 'm') a.class = 'mp-m';
        if (want !== cur) a.dy = want - cur;
        const sp = U.svg('tspan', a, row);
        if (kind === 'm') sp.style.fontSize = '1.14em';
        if (kind === 's') sp.style.fontSize = '0.76em';
        sp.textContent = s;
        cur = want;
      }
    });
    return t;
  }
  function labels(g, k, x, y, side) {
    const s = ST[k], nm = (L.stack && s.nameN) || s.name, sb = (s.subN && (L.stack || (L.tight && k === 'pred'))) ? s.subN : s.sub;
    const n = nm.length + sb.length, lh = 18, off = s.kind === 'gate' ? (L.narrow ? 32 : 27) : s.kind === 'hub' ? 22 : 18;
    let first, x0 = x, anchor = 'middle';
    if (side === 'above') first = y - off - (n - 1) * lh;
    else if (side === 'below') first = y + off + 13;
    else if (side === 'wedge') { anchor = 'start'; x0 = x + 24; first = y + 5; }
    else { first = y + 5 - (n - 1) * lh / 2; anchor = side === 'left' ? 'end' : 'start'; x0 = side === 'left' ? x - off : x + off; }
    text(g, x0, first, nm, 'mp-l', anchor, lh);
    if (sb.length) { const t = text(g, x0, first + nm.length * lh, sb, 'mp-s', anchor, lh); if (k === 'sg') gateSub = t; }
  }
  function picture(k, x, y, side) {
    const p = GL[k];
    if (!p || L.narrow) return;
    const dy = side === 'above' ? 39 : -39, dx = k === 'prior' ? 46 : 0, g = U.svg('g', { class: 'pic', transform: 'translate(' + (x + dx).toFixed(1) + ' ' + (y + (k === 'prior' ? 36 : dy)).toFixed(1) + ')', 'aria-hidden': 'true' }, svg);
    g.style.color = COL[ST[k].ln];
    if (p.d) U.svg('path', { d: p.d, fill: 'none', stroke: 'currentColor', 'stroke-width': p.w || 1.7, 'stroke-linecap': p.w ? 'butt' : 'round', 'stroke-linejoin': 'round' }, g);
    if (p.dots) p.dots.forEach(([a, b, r]) => U.svg('circle', { cx: a, cy: b, r, fill: 'currentColor' }, g));
    if (p.grid) for (let i = 0; i < 18; i++) {
      const on = i === 3 || i === 8 || i === 13;
      U.svg('rect', { x: -27 + (i % 6) * 9.3, y: -14 + Math.floor(i / 6) * 10, width: 7, height: 7.6, rx: 1.6, fill: on ? 'currentColor' : 'none', stroke: 'currentColor', 'stroke-width': 1.1, 'stroke-opacity': on ? 1 : 0.5 }, g);
    }
    if (p.star) {
      const [a, b] = p.star; let q = '';
      for (let i = 0; i < 10; i++) { const an = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 3.2 : 7.2; q += (i ? 'L' : 'M') + (a + r * Math.cos(an)).toFixed(1) + ' ' + (b + r * Math.sin(an)).toFixed(1); }
      U.svg('path', { d: q + 'Z', fill: 'currentColor' }, g);
    }
    pics[k] = g;
  }
  function mark(g, k, x, y) {
    const s = ST[k];
    U.svg('circle', { cx: x, cy: y, r: 22, class: 'ring' }, g);
    if (s.kind === 'gate') {
      /* two posts and a bar across the line; the bar swings open when the parts are coupled */
      const v = L.narrow, e = U.svg('g', { class: 'gate', transform: 'translate(' + x + ' ' + y + ')' + (v ? ' rotate(90)' : '') }, g);
      U.svg('rect', { x: -7, y: -20, width: 14, height: 40, fill: 'var(--bg)' }, e);
      U.svg('line', { x1: 0, y1: -17, x2: 0, y2: 17, class: 'gbar' }, e);
      U.svg('circle', { cx: 0, cy: -17, r: 4.4, class: 'gpost' }, e);
      U.svg('circle', { cx: 0, cy: 17, r: 4.4, class: 'gpost' }, e);
      gateEl = e;
      return e;
    }
    const c = U.svg('circle', { cx: x, cy: y, r: s.kind === 'hub' ? 12 : s.kind === 'end' ? 8 : 6.5, class: 'mk0' }, g);
    c.style.stroke = 'var(--ink)';
    c.style.strokeWidth = s.kind === 'hub' ? '3' : '2.2';
    if (s.kind === 'opt') c.style.strokeDasharray = '3 2.6';
    return c;
  }
  function paint() {
    for (const k in els) {
      const s = ST[k];
      if (s.kind === 'gate') continue;
      const bad = affected && s.ln !== 'g' && k !== 'spikes';   // the spikes are data; everything trained on them moves
      els[k].style.fill = bad ? 'var(--pink)' : visited.has(k) ? COL[s.ln] : 'var(--bg)';
      if (pics[k]) { pics[k].style.color = bad ? 'var(--pink)' : COL[s.ln]; pics[k].classList.toggle('dim', !lit && !visited.has(k)); }
    }
  }
  function drawTrail() {
    if (!trailEl) return;
    const on = trail && trail.length > 1;
    trailEl.style.display = tipEl.style.display = on ? '' : 'none';
    if (!on) return;
    trailEl.setAttribute('d', dOf(trail));
    const n = trail.length - 1, [x, y] = trail[n];
    let i = n - 1;
    while (i > 0 && Math.hypot(trail[i][0] - x, trail[i][1] - y) < 3) i--;
    tipEl.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + (Math.atan2(y - trail[i][1], x - trail[i][0]) * 180 / Math.PI).toFixed(1) + ')');
  }
  function gate() {
    if (gateEl) gateEl.classList.toggle('open', sgOff.checked);
    if (gateSub) {
      const lines = sgOff.checked ? [[['removed']]] : L.stack ? ST.sg.subN : ST.sg.sub, p = gateSub.parentNode, x = +gateSub.getAttribute('x'), y = +gateSub.getAttribute('y'), an = gateSub.getAttribute('text-anchor');
      gateSub.remove();
      gateSub = text(p, x, y, lines, 'mp-s', an, 18);
      if (sgOff.checked) gateSub.style.fill = 'var(--pink-ink)';
    }
  }

  function render() {
    stop();
    const W = Math.max(280, Math.round(box.getBoundingClientRect().width));
    L = W >= 940 ? wide(W) : narrow(W);
    G = {};
    for (const k in L.pts) G[k] = poly(L.pts[k]);
    G.arc = {};
    for (const ln in ORDER) for (const k of ORDER[ln]) G.arc[k] = arcOf(G[ln], L.P[k]);
    G.arc.prior = 0;
    box.textContent = '';
    svg = U.svg('svg', { viewBox: '0 0 ' + L.W + ' ' + L.H, role: 'group', 'aria-label': 'Transit map of DLD: backbone, prediction line and identification line' }, box);
    if (L.seam) {
      const [a, b, y] = L.seam;
      U.svg('line', { x1: a, y1: y, x2: b, y2: y, stroke: 'var(--line)', 'stroke-width': 1 }, svg);
      for (const [t, dy, c] of [['prediction', -11, 'var(--blue)'], ['identification', 23, 'var(--green-ink)']]) {
        const e = U.svg('text', { x: b, y: y + dy, 'text-anchor': 'end', class: 'mp-l', 'aria-hidden': 'true' }, svg);
        e.textContent = t; e.style.fill = c;
      }
    }
    const lay = U.svg('g', { 'aria-hidden': 'true' }, svg);
    for (const ln of ['f', 'v', 'b', 'g']) U.svg('path', { d: dOf(L.pts[ln]), fill: 'none', stroke: COL[ln], 'stroke-width': ln === 'f' ? 2.6 : 4.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, lay);
    trailEl = U.svg('path', { fill: 'none', stroke: 'var(--pink)', 'stroke-width': 3.4, 'stroke-dasharray': '0.1 8.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, lay);
    tipEl = U.svg('path', { d: 'M-9-6 0 0-9 6', fill: 'none', stroke: 'var(--pink)', 'stroke-width': 2.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, lay);
    els = {}; pics = {};
    for (const k in ST) picture(k, L.P[k][0], L.P[k][1], L.P[k][2]);
    const sts = U.svg('g', {}, svg);
    for (const k in ST) {
      const [x, y, side] = L.P[k], s = ST[k];
      const g = U.svg('g', { class: 'stn', tabindex: 0, role: 'button', 'aria-label': plain(s.name) + '. ' + s.tip.replace(/<[^>]+>/g, '') }, sts);
      els[k] = mark(g, k, x, y);
      labels(g, k, x, y, side);
      const show = () => talk('<b>' + plain(s.name) + '.</b> ' + s.tip);
      g.addEventListener('pointerenter', show);
      g.addEventListener('focus', show);
      g.addEventListener('click', show);
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(); } });
    }
    const [gx, gy] = L.P.sg;
    flashEl = U.svg('circle', { cx: gx, cy: gy, r: 18, fill: 'none', stroke: 'var(--pink)', 'stroke-width': 2.4, opacity: 0 }, svg);
    tok = {};
    for (const k of ['a', 'f', 'b', 'g']) tok[k] = U.svg('circle', { r: 7, fill: 'var(--ink)', stroke: 'var(--bg)', 'stroke-width': 2.6, visibility: 'hidden' }, svg);
    tok.p = [0, 1, 2, 3].map(() => U.svg('circle', { r: 5, fill: 'var(--pink)', stroke: 'var(--bg)', 'stroke-width': 2, visibility: 'hidden' }, svg));
    trail = null;
    paint(); drawTrail(); gate();
  }

  /* ------------------------------------------------ motion */
  let raf = 0;
  const put = (el, q) => { el.setAttribute('cx', q[0].toFixed(1)); el.setAttribute('cy', q[1].toFixed(1)); el.setAttribute('visibility', 'visible'); };
  const hide = el => el.setAttribute('visibility', 'hidden');
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (tok.a) { ['a', 'f', 'b', 'g'].forEach(k => hide(tok[k])); tok.p.forEach(hide); }
    if (flashEl) flashEl.setAttribute('opacity', 0);
  }
  function loop(step) {
    const t0 = performance.now();
    const f = now => { raf = 0; if (step(now - t0) !== false) raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
  }
  const visit = (ln, s) => { for (const k of ORDER[ln]) if (G.arc[k] <= s + 0.5) visited.add(k); };

  function forward() {
    stop(); visited = new Set(); affected = false; trail = null; lit = false; paint(); drawTrail();
    if (U.RM) { Object.keys(ST).forEach(k => visited.add(k)); paint(); talk(MSG.f3); return; }
    talk(MSG.f1);
    const T1 = 1500, T2 = 2500, Tp = T1 * G.arc.post / G.v.len, Tf = 560;
    let phase = 1;
    loop(t => {
      if (t < T1) { const s = G.v.len * t / T1; put(tok.a, at(G.v, s)); visit('v', s); } else hide(tok.a);
      if (t >= Tp - Tf && t < Tp) { put(tok.f, at(G.f, G.f.len * (t - Tp + Tf) / Tf)); visited.add('prior'); } else hide(tok.f);
      if (t >= T1) {
        if (phase === 1) { phase = 2; visited.add('z'); talk(MSG.f2); }
        const s = Math.min(1, (t - T1) / T2);
        if (s < 1) { put(tok.b, at(G.b, G.b.len * s)); put(tok.g, at(G.g, G.g.len * s)); }
        visit('b', G.b.len * s); visit('g', G.g.len * s);
        if (s >= 1) { hide(tok.b); hide(tok.g); paint(); talk(MSG.f3); return false; }
      }
      paint();
    });
  }

  function gradients() {
    stop(); affected = false; trail = null; lit = true; visited = new Set(); paint(); drawTrail();
    /* against the traffic and beside the line: up to the gate, or through it to the weights of the encoder */
    const open = sgOff.checked, sGate = G.arc.sg + 15;
    const way = beside(open ? piece(G.g, G.g.len, 0).concat(piece(G.v, G.v.len, G.arc.enc + 15).slice(1)) : piece(G.g, G.g.len, sGate), 9);
    if (U.RM) {
      trail = way; drawTrail();
      if (open) { affected = true; paint(); talk(MSG.o2); } else { flashEl.setAttribute('r', 25); flashEl.setAttribute('opacity', 0.9); talk(MSG.g1); }
      return;
    }
    talk(open ? MSG.o1 : MSG.g1);
    const P = poly(way), v = 0.3, gap = 240, sz = open ? G.g.len : G.g.len - sGate, done = [false, false, false, false];
    let flashAt = -1, hit = false;
    loop(t => {
      let alive = false;
      tok.p.forEach((el, i) => {
        const s = (t - i * gap) * v;
        if (s < 0) { hide(el); alive = true; return; }
        if (s >= P.len) { hide(el); if (!done[i]) { done[i] = true; if (!open) flashAt = t; } return; }
        alive = true;
        put(el, at(P, s));
        if (i === 0) { trail = piece(P, 0, s); drawTrail(); }
        if (open && s >= sz && !hit) { hit = true; affected = true; paint(); }
      });
      if (flashAt >= 0) {
        const k = Math.min(1, (t - flashAt) / 420);
        flashEl.setAttribute('r', (20 + 16 * k).toFixed(1));
        flashEl.setAttribute('opacity', (0.9 * (1 - k)).toFixed(2));
      }
      if (!alive && (flashAt < 0 || t - flashAt > 420)) {
        trail = way; drawTrail();
        if (open) talk(MSG.o2); else { flashEl.setAttribute('r', 25); flashEl.setAttribute('opacity', 0.9); }
        return false;
      }
    });
  }

  /* ------------------------------------------------ the ablation: patterns kept and co-bps, isolated against coupled */
  function ablation() {
    const a = U.$('#ablModes'), b = U.$('#ablCo');
    if (!a || !b || !D || !D.ablation) return;
    const A = D.ablation, H = 176, say = (p, s, at2, c, w) => { const t = U.svg('text', at2, p); t.textContent = s; t.style.fontFamily = 'var(--sans)'; t.style.fill = c || 'var(--ink2)'; t.style.fontSize = '14px'; if (w) t.style.fontWeight = w; return t; };
    const size = e => { const W = Math.max(240, Math.round(e.getBoundingClientRect().width)); e.setAttribute('viewBox', '0 0 ' + W + ' ' + H); e.textContent = ''; return W; };
    let W = size(a), X = i => 34 + i * (W - 60) / (A.modes.length - 1), Y = v => 44 + (8 - v) / 8 * (H - 56);
    say(a, 'Flip-flop patterns kept, six paired fits', { x: 0, y: 15 }, 'var(--ink)', 560);
    for (const v of [0, 4, 8]) { U.svg('line', { x1: 18, y1: Y(v), x2: W, y2: Y(v), stroke: v ? 'var(--line2)' : 'var(--line)', 'stroke-width': 1 }, a); say(a, String(v), { x: 0, y: Y(v) + 5 }, 'var(--ink3)'); }
    A.modes.forEach(([p, q], i) => {
      const x = X(i);
      U.svg('line', { x1: x, y1: Y(p), x2: x, y2: Y(q), stroke: 'var(--pink)', 'stroke-width': 2, 'stroke-opacity': 0.6 }, a);
      U.svg('circle', { cx: x, cy: Y(p), r: 4, fill: 'var(--green)' }, a); U.svg('circle', { cx: x, cy: Y(q), r: 6.5, fill: 'var(--pink)' }, a);
    });
    a.setAttribute('aria-label', 'Flip-flop patterns kept by the head, isolated and coupled, for six fits: ' + A.modes.map(m => m.join(' to ')).join(', ') + '.');
    W = size(b);
    const n = A.dco.length, lo = -0.005; X = i => 58 + i * (W - 74) / (n - 1); Y = v => 44 + v / lo * (H - 56);
    say(b, 'Change in co-bps, eight paired runs', { x: 0, y: 15 }, 'var(--ink)', 560);
    for (const v of [0, -0.002, -0.004]) { U.svg('line', { x1: 44, y1: Y(v), x2: W, y2: Y(v), stroke: v ? 'var(--line2)' : 'var(--line)', 'stroke-width': 1 }, b); say(b, v ? '−' + Math.abs(v).toFixed(3) : '0', { x: 0, y: Y(v) + 5 }, 'var(--ink3)'); }
    A.dco.forEach((v, i) => { U.svg('line', { x1: X(i), y1: Y(0), x2: X(i), y2: Y(v), stroke: 'var(--pink)', 'stroke-width': 2, 'stroke-opacity': 0.6 }, b); U.svg('circle', { cx: X(i), cy: Y(v), r: 6, fill: 'var(--pink)' }, b); });
    b.setAttribute('aria-label', 'Change in co-bps when the parts are coupled, for eight paired runs: between −0.0042 and −0.0013, a loss in every run.');
  }

  bFwd.addEventListener('click', forward);
  bGrad.addEventListener('click', gradients);
  sgOff.addEventListener('change', () => {
    stop(); affected = false; trail = null; lit = true; visited = new Set();
    paint(); drawTrail(); gate();
    if (abl) abl.classList.toggle('on', sgOff.checked);
    talk(sgOff.checked ? MSG.off : MSG.on);
    if (sgOff.checked) { ablation(); setTimeout(() => { if (sgOff.checked) gradients(); }, U.RM ? 0 : 650); }
  });
  U.onRedraw(() => { render(); ablation(); });
  render(); ablation();
  talk(MSG.idle);
}
}
