{
'use strict';
/* DLD as a transit map. The violet backbone line forks at the latent path z into the blue prediction line
   and the green identification line, which starts at a stop-gradient gate. The map is built at the box's
   own width, so its text keeps the CSS sizes: one row of stations on wide screens, two columns on narrow ones. */
const U = window.DLDU;
const box = U.$('#mapBox'), status = U.$('#mapStatus'), bFwd = U.$('#runFwd'), bGrad = U.$('#runGrad'), sgOff = U.$('#sgOff');

if (box && status && bFwd && bGrad && sgOff) {
  const M = s => '<i class="m">' + s + '</i>';
  const COL = { v: 'var(--violet)', f: 'var(--violet)', b: 'var(--blue)', g: 'var(--green)' };
  /* name, sub: lines of [text, kind] segments; kind 'm' is maths, 's' a subscript. nameN, subN: the narrow layout */
  const ST = {
    spikes: { ln: 'v', kind: 'end', name: [[['spikes']]], sub: [[['held-in, masked']]],
      tip: 'Spike counts of the held-in neurons. During training, bins are masked at random.' },
    enc: { ln: 'v', name: [[['encoder']]], sub: [[['BiGRU']]],
      tip: 'A bidirectional GRU reads the masked counts and gives evidence about the latent state in each bin.' },
    post: { ln: 'v', name: [[['posterior']]], sub: [[['product of Gaussians']]],
      tip: 'The encoder’s evidence and the retrieval prior join as a product of Gaussians.' },
    prior: { ln: 'f', kind: 'end', name: [[['retrieval prior']]], sub: [[['condition averages']]],
      tip: 'A prior expert that retrieves from a library of condition-averaged training trajectories.' },
    z: { ln: 'v', kind: 'hub', name: [[['latent path '], ['z', 'm']]], sub: [],
      tip: 'The posterior latent path ' + M('z') + '. Both readouts start here, and neither can change it.' },
    dec: { ln: 'b', name: [[['decoder '], ['D', 'm']]], sub: [[['log-rates '], ['λ̂', 'm']]],
      tip: 'The decoder ' + M('D') + ' maps each state to log-rates ' + M('λ̂') + '.' },
    emc: { ln: 'b', name: [[['episodic memory']]], nameN: [[['episodic']], [['memory']]],
      sub: [[['credibility gate']]], subN: [[['credibility']], [['gate']]],
      tip: 'An episodic memory transfers the backbone’s error on similar training trials, gated by a credibility weight.' },
    fuse: { ln: 'b', name: [[['library fusion']]], nameN: [[['library']], [['fusion']]], sub: [[['weight '], ['w', 'm']]],
      tip: 'Fusion with the condition library, a logarithmic opinion pool with weight ' + M('w') + '.' },
    corr: { ln: 'b', kind: 'opt', name: [[['correction']]], sub: [[['optional']]],
      tip: 'An optional condition-aware correction. The benchmark table does not use it.' },
    pred: { ln: 'b', kind: 'end', name: [[['predicted rates']]], nameN: [[['predicted']], [['rates']]],
      sub: [[['scored by the benchmark']]], subN: [[['scored by']], [['the benchmark']]],
      tip: 'Rates of held-out neurons and future bins, as the Neural Latents Benchmark scores them.' },
    sg: { ln: 'g', kind: 'gate', name: [[['stop-gradient']]], nameN: [[['stop-']], [['gradient']]],
      sub: [[['reads, never writes']]], subN: [[['reads,']], [['never writes']]],
      tip: 'Everything the head reads passes a stop-gradient, so its training cannot reach the backbone or the readout.' },
    flow: { ln: 'g', name: [[['flow '], ['G', 'm']]], sub: [[['F', 'm'], ['pred', 's'], [' + residual']]],
      tip: M('G') + '(' + M('z') + ') = ' + M('F') + '<sub>pred</sub>(' + M('z') + ') plus a residual network.' },
    inp: { ln: 'g', name: [[['inputs '], ['û', 'm']]], sub: [[['no bias']]],
      tip: 'Inputs ' + M('û') + ', linear in the encoder features and without a bias, so that zero means no input. Their prior is an autoregressive Gaussian plus a sparse Laplace term.' },
    roll: { ln: 'g', name: [[['rollout']]], sub: [[['G', 'm'], ['('], ['z', 'm'], [') + '], ['Bû', 'm']]],
      tip: 'From the posterior state at the start of each segment, ' + M('z') + '<sub><i>t</i>+1</sub> = ' + M('G') + '(' + M('z') + '<sub><i>t</i></sub>) + ' + M('Bû') + '<sub><i>t</i></sub>.' },
    lik: { ln: 'g', kind: 'end', name: [[['Poisson likelihood']]], nameN: [[['Poisson']], [['likelihood']]],
      sub: [[['under the decoder']]], subN: [[['under the']], [['decoder']]],
      tip: 'The rollout is scored by the Poisson likelihood of the spikes under the backbone’s decoder.' }
  };
  const ORDER = { v: ['spikes', 'enc', 'post', 'z'], f: ['prior'], b: ['dec', 'emc', 'fuse', 'corr', 'pred'], g: ['sg', 'flow', 'inp', 'roll', 'lik'] };
  const plain = lines => lines.map(l => l.map(s => s[0]).join('')).join(' ');
  const R2 = M('R') + '<sup>2</sup>';
  const MSG = {
    idle: 'Select a stop to see what it does.',
    f1: '<b>Backbone.</b> The encoder reads the held-in spikes and, with the retrieval prior, infers the latent path ' + M('z') + '.',
    f2: '<b>Fork.</b> The readout turns ' + M('z') + ' into predicted rates, and the head rolls out its own flow from the same states.',
    f3: '<b>Two readouts of one path.</b> The predictions come from the readout, the dynamics and inputs from the head, and neither can change ' + M('z') + '.',
    g1: '<b>Gradients stop at the gate.</b> The head’s training cannot reach the backbone or the readout: across heads, the predictor weights are bit-identical on all five 3BFF backbones.',
    o1: '<b>No stop-gradient.</b> The head’s gradients reach the backbone and move ' + M('z') + ', and every prediction with it.',
    o2: '<b>No stop-gradient.</b> The head’s gradients reach the backbone and change its predictions. In the ablation on the 3BFF development split, with the trajectory-consistency term this lowers co-bps on every backbone and keeps 2 to 4 of the 8 attractors (6 to 8 with isolation); without that term co-bps holds, but input ' + R2 + ' and DSA worsen by up to 0.026 and 0.09.',
    off: 'Stop-gradient removed. Train the head to see where its gradients go.',
    on: 'Stop-gradient restored.'
  };
  const say = h => { status.innerHTML = h; };

  /* ------------------------------------------------ geometry */
  function poly(pts) {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts, cum, len: cum[cum.length - 1] };
  }
  function at(p, s) {
    s = Math.max(0, Math.min(p.len, s));
    let i = 1;
    while (i < p.pts.length - 1 && p.cum[i] < s) i++;
    const a = p.pts[i - 1], b = p.pts[i], t = (s - p.cum[i - 1]) / ((p.cum[i] - p.cum[i - 1]) || 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
  function arcOf(p, q) {
    let best = 0, bd = 1e9;
    for (let i = 1; i < p.pts.length; i++) {
      const a = p.pts[i - 1], b = p.pts[i], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2));
      const d = Math.hypot(a[0] + dx * t - q[0], a[1] + dy * t - q[1]);
      if (d < bd) { bd = d; best = p.cum[i - 1] + t * Math.sqrt(L2); }
    }
    return best;
  }
  function piece(p, s0, s1) {
    const lo = Math.min(s0, s1), hi = Math.max(s0, s1), out = [at(p, s0)];
    const mids = [];
    for (let i = 0; i < p.pts.length; i++) if (p.cum[i] > lo && p.cum[i] < hi) mids.push(p.pts[i]);
    if (s0 > s1) mids.reverse();
    return out.concat(mids, [at(p, s1)]);
  }
  const dOf = pts => pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ');

  function wide(W) {
    const mL = 56, mR = 84, gap = 96, yB = 66, yV = yB + gap, yG = yV + gap;
    const xF = mL + 0.33 * (W - mL - mR), sV = (xF - mL) / 3, xs = xF + gap + 34, sp = (W - mR - xs) / 4;
    const P = {
      spikes: [mL, yV, 'below'], enc: [mL + sV, yV, 'above'], post: [mL + 2 * sV, yV, 'below'],
      prior: [mL + 2 * sV, yV - 70, 'above'], z: [xF, yV, 'wedge']
    };
    ORDER.b.forEach((k, i) => { P[k] = [xs + i * sp, yB, i % 2 ? 'below' : 'above']; });
    ORDER.g.forEach((k, i) => { P[k] = [xs + i * sp, yG, i % 2 ? 'above' : 'below']; });
    return {
      W, H: yG + 64, narrow: false, P, legend: [10, yG - 8],
      pts: { v: [[mL, yV], [xF, yV]], f: [P.prior.slice(0, 2), [P.post[0], yV]], b: [[xF, yV], [xF + gap, yB], [W - mR, yB]], g: [[xF, yV], [xF + gap, yG], [W - mR, yG]] }
    };
  }
  function narrow(W) {
    const cx = Math.round(W / 2), top = 36, st = 58, d = 44, yF = top + 3 * st, y0 = yF + d + 40, s2 = 74;
    const xb = cx - d, xg = cx + d, yEnd = y0 + 4 * s2;
    const P = {
      spikes: [cx, top, 'right'], enc: [cx, top + st, 'right'], post: [cx, top + 2 * st, 'right'],
      prior: [cx - 86, top + 2 * st, 'above'], z: [cx, yF, 'right']
    };
    ORDER.b.forEach((k, i) => { P[k] = [xb, y0 + i * s2, 'left']; });
    ORDER.g.forEach((k, i) => { P[k] = [xg, y0 + i * s2, 'right']; });
    return {
      W, H: yEnd + 44, narrow: true, P, legend: [10, 22],
      pts: { v: [[cx, top], [cx, yF]], f: [P.prior.slice(0, 2), [cx, P.post[1]]], b: [[cx, yF], [xb, yF + d], [xb, yEnd]], g: [[cx, yF], [xg, yF + d], [xg, yEnd]] }
    };
  }

  /* ------------------------------------------------ drawing */
  let L = null, G = null, svg = null, els = {}, tok = {}, trailEl = null, flashEl = null;
  let visited = new Set(), affected = false, trail = null;

  function text(g, x, y, lines, cls, anchor, lh = 16) {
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
        if (kind === 's') sp.style.fontSize = '0.74em';
        sp.textContent = s;
        cur = want;
      }
    });
    return t;
  }
  function labels(g, k, x, y, side) {
    const s = ST[k], nm = (L.narrow && s.nameN) || s.name;
    let sb = (L.narrow && s.subN) || s.sub;
    if (k === 'sg' && sgOff.checked) sb = [[['removed']]];
    const n = nm.length + sb.length, lh = 16, off = s.kind === 'gate' ? 28 : s.kind === 'hub' ? 24 : 19;
    let first, x0 = x, anchor = 'middle';
    if (side === 'above') first = y - off - (n - 1) * lh - 1;
    else if (side === 'below') first = y + off + 11;
    else {
      first = y + 5 - (n - 1) * lh / 2;
      anchor = side === 'left' ? 'end' : 'start';
      x0 = side === 'left' ? x - off : x + off;
      if (side === 'wedge') { anchor = 'start'; x0 = x + 22; first = y + 5; }
    }
    text(g, x0, first, nm, 'mp-l', anchor, lh);
    if (sb.length) {
      const t = text(g, x0, first + nm.length * lh, sb, 'mp-s', anchor, lh);
      if (k === 'sg' && sgOff.checked) t.style.fill = 'var(--pink-ink)';
    }
  }
  function mark(g, k, x, y) {
    const s = ST[k];
    U.svg('circle', { cx: x, cy: y, r: 24, class: 'ring' }, g);
    if (s.kind === 'gate') {
      const off = sgOff.checked;
      const r = U.svg('rect', { x: x - 19, y: y - 13, width: 38, height: 26, rx: 9, class: 'mk' }, g);
      r.style.fill = off ? 'var(--bg)' : 'var(--ink)';
      r.style.stroke = off ? 'var(--pink)' : 'var(--ink)';
      r.style.strokeWidth = '2.5';
      if (off) r.style.strokeDasharray = '4 3';
      const t = U.svg('text', { x, y: y + 4.5, 'text-anchor': 'middle', class: 'mp-g' }, g);
      t.textContent = 'sg';
      if (off) t.style.fill = 'var(--pink-ink)';
      return r;
    }
    const r = s.kind === 'hub' ? 15 : s.kind === 'end' ? 11 : 9;
    const c = U.svg('circle', { cx: x, cy: y, r, class: 'mk' }, g);
    c.style.stroke = 'var(--ink)';
    c.style.strokeWidth = s.kind === 'hub' ? '4' : s.kind === 'opt' ? '2.5' : '3';
    if (s.kind === 'opt') c.style.strokeDasharray = '3.5 3';
    return c;
  }
  function paint() {
    for (const k in els) {
      const s = ST[k], e = els[k];
      if (s.kind === 'gate') continue;
      let f = 'var(--bg)';
      if (visited.has(k)) f = COL[s.ln];
      if (affected && s.ln === 'b') f = 'var(--pink)';
      e.style.fill = f;
    }
  }
  function drawTrail() {
    if (!trailEl) return;
    if (trail && trail.length > 1) { trailEl.setAttribute('d', dOf(trail)); trailEl.style.display = ''; }
    else trailEl.style.display = 'none';
  }

  function render() {
    stop();
    const W = Math.max(280, Math.round(box.getBoundingClientRect().width));
    L = W >= 720 ? wide(W) : narrow(W);
    G = {};
    for (const k in L.pts) G[k] = poly(L.pts[k]);
    G.arc = {};
    for (const ln in ORDER) for (const k of ORDER[ln]) G.arc[k] = arcOf(G[ln], L.P[k]);
    G.arc.prior = 0;
    G.arc.postF = G.f.len;
    box.textContent = '';
    svg = U.svg('svg', { viewBox: '0 0 ' + L.W + ' ' + L.H, role: 'group', 'aria-label': 'Transit map of DLD: backbone, prediction line and identification line' }, box);
    const lay = U.svg('g', {}, svg);
    for (const ln of ['f', 'v', 'b', 'g']) {
      const p = U.svg('path', { d: dOf(L.pts[ln]), fill: 'none', stroke: COL[ln], 'stroke-width': ln === 'f' ? 6 : 10, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, lay);
      p.setAttribute('aria-hidden', 'true');
    }
    trailEl = U.svg('path', { fill: 'none', stroke: 'var(--pink)', 'stroke-width': 5, 'stroke-dasharray': '0.1 11', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, lay);
    /* legend */
    const lg = U.svg('g', { 'aria-hidden': 'true' }, svg);
    (L.narrow ? [['v', 'backbone'], ['b', 'readout'], ['g', 'head']] : [['v', 'backbone'], ['b', 'readout: predicts'], ['g', 'head: identifies']]).forEach(([ln, t], i) => {
      const [x, y] = [L.legend[0], L.legend[1] + i * 19];
      U.svg('path', { d: 'M' + (x + 4) + ' ' + y + ' L' + (x + 22) + ' ' + y, stroke: COL[ln], 'stroke-width': 7, 'stroke-linecap': 'round' }, lg);
      const tt = U.svg('text', { x: x + 32, y: y + 4.5, class: 'mp-s' }, lg);
      tt.textContent = t;
    });
    els = {};
    const sts = U.svg('g', {}, svg);
    for (const k in ST) {
      const [x, y, side] = L.P[k], s = ST[k];
      const g = U.svg('g', { class: 'stn', tabindex: 0, role: 'button', 'aria-label': plain(s.name) + '. ' + s.tip.replace(/<[^>]+>/g, '') }, sts);
      els[k] = mark(g, k, x, y);
      labels(g, k, x, y, side);
      const show = () => say('<b>' + plain(s.name) + '.</b> ' + s.tip);
      g.addEventListener('pointerenter', show);
      g.addEventListener('focus', show);
      g.addEventListener('click', show);
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(); } });
    }
    const [gx, gy] = L.P.sg;
    flashEl = U.svg('circle', { cx: gx, cy: gy, r: 18, fill: 'none', stroke: 'var(--pink)', 'stroke-width': 3, opacity: 0 }, svg);
    tok = {};
    for (const k of ['a', 'f', 'b', 'g']) {
      tok[k] = U.svg('circle', { r: 7.5, fill: 'var(--ink)', stroke: 'var(--bg)', 'stroke-width': 3, visibility: 'hidden' }, svg);
    }
    tok.p = [0, 1, 2, 3].map(() => U.svg('circle', { r: 6, fill: 'var(--pink)', stroke: 'var(--bg)', 'stroke-width': 2.5, visibility: 'hidden' }, svg));
    if (trail) trail = null;
    paint(); drawTrail();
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
  function visit(ln, s, up = true) {
    for (const k of ORDER[ln]) if (up ? G.arc[k] <= s + 0.5 : G.arc[k] >= s - 0.5) visited.add(k);
  }

  function forward() {
    stop(); visited = new Set(); affected = false; trail = null; paint(); drawTrail();
    if (U.RM) { Object.keys(ST).forEach(k => visited.add(k)); paint(); say(MSG.f3); return; }
    say(MSG.f1);
    const T1 = 1500, T2 = 2300, Tp = T1 * G.arc.post / G.v.len, Tf = 560;
    let phase = 1;
    loop(t => {
      if (t < T1) { const s = G.v.len * t / T1; put(tok.a, at(G.v, s)); visit('v', s); }
      else hide(tok.a);
      if (t >= Tp - Tf && t < Tp) { put(tok.f, at(G.f, G.f.len * (t - Tp + Tf) / Tf)); visited.add('prior'); }
      else hide(tok.f);
      if (t >= T1) {
        if (phase === 1) { phase = 2; visited.add('z'); say(MSG.f2); }
        const s = Math.min(1, (t - T1) / T2);
        if (s < 1) { put(tok.b, at(G.b, G.b.len * s)); put(tok.g, at(G.g, G.g.len * s)); }
        visit('b', G.b.len * s); visit('g', G.g.len * s);
        if (s >= 1) { hide(tok.b); hide(tok.g); paint(); say(MSG.f3); return false; }
      }
      paint();
    });
  }

  function gradients() {
    stop(); affected = false; trail = null; paint(); drawTrail();
    const open = sgOff.checked, sGate = G.arc.sg;
    const path = open ? piece(G.g, G.g.len, 0).concat(piece(G.v, G.v.len, 0).slice(1)) : piece(G.g, G.g.len, sGate);
    if (U.RM) {
      trail = path; drawTrail();
      if (open) { affected = true; paint(); say(MSG.o2); }
      else { flashEl.setAttribute('r', 24); flashEl.setAttribute('opacity', 0.9); say(MSG.g1); }
      return;
    }
    say(open ? MSG.o1 : MSG.g1);
    const P = poly(path), v = 0.28, gap = 240, sz = open ? G.g.len : G.g.len - sGate, done = [false, false, false, false];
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
        flashEl.setAttribute('r', (19 + 16 * k).toFixed(1));
        flashEl.setAttribute('opacity', (0.9 * (1 - k)).toFixed(2));
      }
      if (!alive && (flashAt < 0 || t - flashAt > 420)) {
        trail = path; drawTrail();
        if (open) say(MSG.o2); else { flashEl.setAttribute('r', 24); flashEl.setAttribute('opacity', 0.9); }
        return false;
      }
    });
  }

  bFwd.addEventListener('click', forward);
  bGrad.addEventListener('click', gradients);
  sgOff.addEventListener('change', () => { affected = false; trail = null; render(); say(sgOff.checked ? MSG.off : MSG.on); });
  U.onRedraw(render);
  render();
  say(MSG.idle);
}
}
