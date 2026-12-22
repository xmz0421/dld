{
'use strict';
/* DLD as one weave, told in five views: the whole model, its three parts, and the gate between them.
   Pictures are quantities, rings are operations, and every thread between them is one number that a trained model computed
   on one validation trial (loom.js, written by tools/export_loom.py). A reach in Area2_Bump runs through the backbone and
   the readout; a flip-flop trial runs through the head, because recordings have no true dynamics to compare it with.
   A view is a table of positions and widths. Between two views everything moves on straight interpolation, so a ring opens
   into its picture and a bundle spreads into its threads. The threads are strips on one WebGL canvas (without WebGL: lines
   on a 2D canvas); the pictures are small canvases over it. */
const U = window.DLDU, D = U.D, LM = window.DLD_LOOM;
const { clamp, lerp, $, $$ } = U;
const fig = $('#wvFig'), box = $('#mapBox');

if (fig && box && LM) {
  /* ================================================================ data */
  const b8 = p => { const s = atob(p.u), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
  const s8 = p => { const a = b8(p), o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] / 127.5 - 1; return o; };
  const cat = (a, b) => { const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
  /* log-rates / 10, rows of neurons: to 0..1 between each neuron's 1st and 99th percentile */
  const unit = (A, n, T, d, r0 = 0) => {
    const o = new Float32Array(n * T);
    for (let r = 0; r < n; r++) for (let t = 0; t < T; t++) o[r * T + t] = clamp((Math.exp(A[r * T + t] * 10) - d.lo[r + r0]) / (d.hi[r + r0] - d.lo[r + r0]));
    return o;
  };
  /* each row to 0..1 over the trial */
  const span = (A, n, T) => {
    const o = new Float32Array(n * T);
    for (let r = 0; r < n; r++) {
      let lo = 1e9, hi = -1e9;
      for (let t = 0; t < T; t++) { const v = A[r * T + t]; if (v < lo) lo = v; if (v > hi) hi = v; }
      for (let t = 0; t < T; t++) o[r * T + t] = (A[r * T + t] - lo) / (hi - lo || 1);
    }
    return o;
  };
  /* the features of one direction of the GRU that move most, each to 0..1, in the order of their peaks */
  const waves = (H, r0, T, n) => {
    const g = Array.from({ length: 128 }, (_, r) => { let lo = 9, hi = -9; for (let t = 0; t < T; t++) { const v = H[(r0 + r) * T + t]; lo = Math.min(lo, v); hi = Math.max(hi, v); } return [hi - lo, r]; });
    const pick = g.sort((a, b) => b[0] - a[0]).slice(0, n).map(v => v[1]).sort((a, b) => a - b), o = new Float32Array(n * T);
    pick.forEach((r, i) => o.set(H.subarray((r0 + r) * T, (r0 + r + 1) * T), i * T));
    return span(o, n, T);
  };
  const NW = 88;
  const X = {};
  {
    const d = LM.reach, n = d.nHi + d.nHo, W = d.T + d.F, H = d.nHi, p = X.reach = { name: 'reach', d, n, T: d.T, S: W, y: b8(d.y) };
    const h = s8(d.h);
    p.hf = waves(h, 0, d.T, NW); p.hb = waves(h, 128, d.T, NW);
    p.a = U.un(d.sharePrior); p.b = U.un(d.shareEv); p.z = p.a.map((v, i) => v + p.b[i]);
    p.ctx = s8(d.ctx); p.pts = cat(U.un(d.path), U.un(d.fut)); p.best = d.pi.indexOf(Math.max(...d.pi)); p.spine = b8(d.spine);
    p.view = [0, 1].map(k => { let lo = 9, hi = -9; for (const A of [p.ctx, p.pts]) for (let i = k; i < A.length; i += 2) { lo = Math.min(lo, A[i]); hi = Math.max(hi, A[i]); } return [(lo + hi) / 2, (hi - lo) / 2]; });
    p.ll = U.un(d.lam); p.lL = U.un(d.L); p.lm = U.un(d.mem);
    p.lf = p.ll.map((v, i) => { const r = Math.floor(i / W), t = i % W, w = t >= d.T ? d.w[2] : d.w[0]; return t < d.T && r >= H ? p.lm[(r - H) * d.T + t] : (1 - w) * v + w * p.lL[i]; });
    p.rate = unit(p.ll, n, W, d); p.L = unit(p.lL, n, W, d); p.out = unit(p.lf, n, W, d); p.mem = unit(p.lm, d.nHo, d.T, d, H);
    p.cloud = s8(d.cloud); p.q = U.un(d.q); p.nbI = U.un(d.nbI).map(v => Math.round(v * 32000)); p.nbW = U.un(d.nbW);
  }
  {
    const d = LM.flip, n = d.nHi + d.nHo, p = X.flip = { name: 'flip', d, n, T: d.T, S: d.T, y: b8(d.y) };
    const h = s8(d.h);
    p.h = h; p.hf = waves(h, 0, d.T, NW); p.hb = waves(h, 128, d.T, NW);
    p.z = U.un(d.z); p.g = U.un(d.roll); p.gp = U.un(d.rollP); p.u = U.un(d.u); p.ctx = s8(d.ctx); p.pts = U.un(d.path);
    p.flow = s8(d.flow); p.pred = s8(d.pred); p.ll = U.un(d.lam); p.rate = unit(p.ll, n, d.T, d); p.dMax = Math.max(...d.drive);
    /* the points in which the streamlines end: eight for G, five for the backbone's flow alone */
    p.ends = [p.flow, p.pred].map((A, f) => {
      const [k, m] = d[f ? 'pred' : 'flow'].n, C = [];
      for (let i = 0; i < k; i++) { const x = A[(i * m + m - 1) * 2], y = A[(i * m + m - 1) * 2 + 1], c = C.find(q => Math.hypot(q[0] / q[2] - x, q[1] / q[2] - y) < 0.1); if (c) { c[0] += x; c[1] += y; c[2]++; } else C.push([x, y, 1]); }
      return C.map(c => [c[0] / c[2], c[1] / c[2]]);
    });
    /* the neurons whose rate changes most against its own noise, in the order of the raster */
    p.six = Array.from({ length: n }, (_, r) => { let m = 0, v = 0; for (let t = 0; t < d.T; t++) m += Math.exp(p.ll[r * d.T + t] * 10) / d.T; for (let t = 0; t < d.T; t++) v += (Math.exp(p.ll[r * d.T + t] * 10) - m) ** 2; return [v / m, r]; }).sort((a, b) => b[0] - a[0]).slice(0, 6).map(v => v[1]).sort((a, b) => a - b);
  }
  const tap = (A, T, r, t) => { const x = clamp(t, 0, T - 1), i = Math.min(T - 2, Math.floor(x)), f = x - i; return A[r * T + i] * (1 - f) + A[r * T + i + 1] * f; };
  const pt = (A, t) => { const n = A.length / 2, x = clamp(t, 0, n - 1), i = Math.min(n - 2, Math.floor(x)), f = x - i; return [A[2 * i] * (1 - f) + A[2 * i + 2] * f, A[2 * i + 1] * (1 - f) + A[2 * i + 3] * f]; };

  /* ================================================================ the parts */
  const M = s => '<i class="m">' + s + '</i>', ss = (a, b) => '<span class="ss"><span>' + a + '</span><span>' + b + '</span></span>', hat = s => '<span class="ht">' + s + '</span>', til = s => '<span class="ht tilde">' + s + '</span>', nb = s => '<span class="nb">' + s + '</span>';
  /* name, formula, the sign in its ring, colour */
  const PART = {
    y: ['Spikes', '', '', 'violet'],
    pi: ['Retrieval prior', '<i>π</i>(<i>c</i>, <i>s</i>) ∝ exp(<i>ℓ</i>(<i>c</i>, <i>s</i>) / <i>τ</i>)', 'π', 'violet'],
    enc: ['Evidence encoder', '<i>h</i> = BiGRU(<i>y</i>)', 'h', 'violet'],
    prod: ['Product of experts', '', '×', 'violet'],
    z: ['Latent path ' + M('z'), '', '', 'violet'],
    dec: ['Decoder', '', 'D', 'blue'],
    lam: ['Rates ' + hat(M('λ')), 'log ' + hat('<i>λ</i>') + '<sub><i>t</i></sub> = <i>D</i>(<i>z<sub>t</sub></i>)', '', 'blue'],
    mem: ['Episodic memory', '', '+', 'blue'],
    lib: ['Condition library ' + M('L'), '', '', 'violet'],
    fus: ['Library fusion', til('<i>λ</i>') + ' = <i>λ</i><sup>1−<i>w</i></sup> <i>L</i><sup><i>w</i></sup>', 'w', 'blue'],
    out: ['Predicted rates ' + til(M('λ')), '', '', 'blue'],
    sg: ['Stop-gradient', '', '', 'ink'],
    G: ['Dynamics ' + M('G'), '<i>G</i>(<i>z</i>) = <i>F</i><sub>pred</sub>(<i>z</i>) <span class="rs">+ <i>W</i><sub>2</sub> tanh(<i>W</i><sub>1</sub><i>z</i> + <i>b</i><sub>1</sub>) + <i>b</i><sub>2</sub></span>', '', 'green'],
    inp: ['Inputs ' + M('û'), '<i>û<sub>t</sub></i> = <i>W</i> [<i>h<sub>t</sub></i> − <i>h</i><sub><i>t</i>−1</sub>, <i>y<sub>t</sub></i> − ' + hat('<i>λ</i>') + '<sub><i>t</i></sub>]', 'W', 'orange'],
    plus: ['Rollout', '<i>z</i><sub><i>t</i>+1</sub> = <i>G</i>(<i>z<sub>t</sub></i>) + <i>B</i><sub>head</sub><i>û<sub>t</sub></i>', '+', 'green'],
    dec2: ['Decoder', '', 'D', 'green'],
    lik: ['Poisson likelihood', '', '', 'green']
  };
  const IDS = Object.keys(PART);
  /* sizes at scale 1 */
  const SZ = { y: [250, 330], pi: [250, 220], enc: [250, 220], z: [260, 250], lam: [240, 290], mem: [210, 200], lib: [240, 150], fus: [20, 316], out: [240, 290], G: [290, 290], inp: [290, 120], lik: [250, 300] };
  const GAP = 6;                                                            // between held-in and held-out rows
  let RR = 17;                                                              // radius of a ring; smaller on narrow screens

  /* ================================================================ views: positions in css px, for a box of W by H.
     m: part -> [x, y, scale, 0 ring to 1 picture, shown]; r: bundle -> its numbers; l: part -> [side of the label, formula, dx, dy, name]; h: region -> [x, y] */
  const HOME = { y: 0, pi: 0, enc: 0, prod: 0, z: 0, dec: 1, lam: 1, mem: 1, lib: 1, fus: 1, out: 1, sg: 2, G: 2, inp: 2, plus: 2, dec2: 2, lik: 2 };   // backbone, readout, head
  const w0 = (id, s) => SZ[id][0] * s, h0 = (id, s) => SZ[id][1] * s;
  /* the whole model. c: columns (spikes, two readers, product, state, decoder, memory, fusion, dynamics) and the room beside the sum; big: with names */
  function whole(W, H, c, s, o) {
    const m = {}, yT = H * o.mid, g = o.g, yP = o.top + h0('out', s.out) / 2, yU = H - RR - o.foot, yG = Math.min(yU - RR - o.gap - h0('G', s.G) / 2, H - o.foot - h0('lik', s.lik) / 2), l1 = W - w0('lik', s.lik), xP = l1 - RR - c[8];
    m.y = [c[0] + w0('y', s.y) / 2, yT, s.y, 1, 1]; m.pi = [c[1], yT - g, 0.3, 0, 1]; m.enc = [c[1], yT + g, 0.3, 0, 1]; m.prod = [c[2], yT, 1, 0, 1]; m.z = [c[3], yT, s.z, 1, 1];
    m.dec = [c[4], yP, 1, 0, 1]; m.lam = [c[4], yP, 0.1, 0, 0]; m.mem = [c[5], yP, 0.3, 0, 1]; m.lib = [c[6], yP - 60, 0.3, 0, 0]; m.fus = [c[6], yP, 0.3, 0, 1]; m.out = [W - w0('out', s.out) / 2, yP, s.out, 1, 1];
    m.G = [c[7] + w0('G', s.G) / 2, yG, s.G, 1, 1]; m.inp = [m.G[0], yU, 0.3, 0, 1]; m.plus = [xP, yG, 1, 0, 1]; m.lik = [l1 + w0('lik', s.lik) / 2, yG, s.lik, 1, 1]; m.dec2 = [l1 - 3, yG, 1, 0, 0];
    m.sg = [c[7] - o.wall, (yG + yU) / 2, yU - yG + 2 * o.over, 1, 1];
    const t = { w: o.w, r: o.r, thin: o.big ? 0 : -1 }, u = { w: o.u, r: o.r };
    return {
      m, two: o.big,
      r: { yp: t, yh: t, pp: t, hp: t, pz: t, zd: { ...t, pos: 0.3 }, up: t, zg: { ...u, pos: 0.3 }, hu: { ...u, thin: t.thin, pos: 0 }, gp: u, ip: u, pd: u },
      l: o.big ? { y: ['T'], pi: ['A'], enc: ['U'], z: ['T'], dec: ['U'], mem: o.low ? ['U', 0, 0, 0, 'Memory'] : ['U'], fus: o.low ? ['U', 0, 0, 0, 'Fusion'] : ['U'], out: [w0('out', s.out) < 134 ? 'Q' : 'T'], sg: ['W'], G: ['T'], inp: ['U'], plus: ['A'], lik: [w0('lik', s.lik) < 134 ? 'Q' : 'T'] } : o.l || { sg: ['W'] },
      h: [[c[0], yT - h0('y', s.y) / 2 - o.t0], [c[7], yP - o.t1], [c[7], yG - h0('G', s.G) / 2 - o.t2]]
    };
  }
  /* parts that a view does not show wait on the side to which they belong */
  function wings(V, far) {
    V.forEach((v, i) => {
      for (const id of IDS) if (!v.m[id]) {
        const q = V[i === 4 ? 4 : 0].m[id], home = HOME[id];
        v.m[id] = [q[0] + (home === 0 ? (id === 'z' ? -0.4 : -0.73) * far : i === 1 ? 1.26 * far : 0), q[1] + (home === 0 || i === 1 ? 0 : home === 1 ? -far : far), q[2], q[3], 0];
      }
    });
    return V;
  }
  function desk(W, H) {
    RR = 17;
    const x = v => v * W / 1184, low = H < 470, k = clamp(H / 640, 0.6, 1.04) * clamp(W / 1184, 0.8, 1), V = [], w = w0, h = h0, kk = k * 0.64;
    V.push(whole(W, H, [0, 278, 384, 542, 773, 868, 963, 756, 33].map(x), { y: 0.64 * k, z: 0.78 * k, out: (low ? 0.6 : 0.66) * k, G: 0.6 * k, lik: 0.6 * k }, { big: true, low, mid: 0.5, g: Math.max(46, 74 * k), top: low ? 26 : 34, foot: low ? 29 : 32, gap: low ? 9 : 18, wall: 22, over: 31, w: low ? 24 : 31, u: low ? 16 : 20, r: low ? 30 : 44, t0: low ? (W < 1100 ? 90 : 79) : 92, t1: low ? 61 : 90, t2: low ? 68 : 92 }));
    /* the backbone */
    {
      const C = H * 0.5 + 10, g = (H - 20) / 4 + 6, se = Math.min(1.02 * k, (H / 2 - 74) / SZ.pi[1]), sy = 0.88 * k, sz = 1.12 * Math.min(k, 1), m = {};
      m.y = [w('y', sy) / 2, C + 8 / 65 * h('y', sy), sy, 1, 1]; m.pi = [x(556), C - g, se, 1, 1]; m.enc = [x(556), C + g, se, 1, 1]; m.prod = [x(806), C, 1, 0, 1]; m.z = [W - w('z', sz) / 2, C, sz, 1, 1];
      const hy = h('y', sy), a = { r: 44, w0: 49 / 65 * hy, c0: -8 / 65 * hy, pos: 1, f0: 104 }, b = { r: 44, pos: 0.4 };
      V.push({ m, r: { yp: a, yh: a, pp: b, hp: b, pz: {} }, l: { y: ['T'], pi: ['T', 1], enc: ['T', 1], prod: ['U', 0, 38, 0, 'Product<br>of experts'], z: ['T'] }, h: [] });
    }
    /* the retrieval readout */
    {
      const C = H * 0.5, sl = 0.84 * k, sm = 0.74 * k, sb = 0.86 * k, sz = 0.62 * k, m = {}, hl = h('lam', sl), pc = (hl - GAP * sl) / 65, hiC = -hl / 2 + 49 * pc / 2, hiW = 48 * pc, loC = hl / 2 - 8 * pc, loW = 15 * pc;
      m.z = [w('z', sz) / 2, C, sz, 1, 1]; m.dec = [x(238), C, 1, 0, 1]; m.lam = [x(436), C, sl, 1, 1]; m.mem = [x(706), H - h('mem', sm) / 2 - 4, sm, 1, 1]; m.lib = [x(926), h('lib', sb) / 2 + 4, sb, 1, 1]; m.fus = [x(926), C, sl, 1, 1]; m.out = [W - w('out', sl) / 2, C, sl, 1, 1];
      const go = { w: loW, thin: 1, r: 44 };
      V.push({
        m,
        r: { zd: { w1: 26, f1: 40 }, dl: { w: hl * 0.96, w0: 24, w1: hl * 0.96, f0: 400, f1: 0, e0: 22, thin: 1 }, up: { w: hiW, w0: hiW, w1: hiW, c0: hiC, c1: hiC, thin: 1 }, lm: { ...go, c0: loC, pos: 0.4 }, mo: { ...go, c1: loC, e1: (W - w('out', sl) - 3) - (x(926) - 12), pos: 0 }, lb: { w: 74, w1: 13, f1: 400, thin: 1 } },
        l: { z: ['T'], dec: ['U', 0, -12], lam: ['T', 1], mem: ['L', 0, 0, h('mem', sm) / 2 - 14], lib: ['L'], fus: ['U', 1], out: [w('out', sl) < 134 ? 'Q' : 'T'] }, h: []
      });
    }
    /* the generative head */
    {
      const sG = Math.min(0.92 * k, (H - 220) / (SZ.G[1] + SZ.inp[1])), sz = 0.74 * k, se = 0.5 * k, sL = 0.88 * k, up = 26, m = {}, yU = H - h('inp', sG) / 2 - 4, C = 50 + up + 16 + h('G', sG) / 2;
      m.z = [w('z', sz) / 2, C, sz, 1, 1]; m.enc = [w('enc', se) / 2, yU, se, 1, 1]; m.sg = [x(268), (C - 60 + H - 12) / 2, H - 12 - C + 60, 1, 1];
      m.G = [x(570), C, sG, 1, 1]; m.inp = [x(570), yU, sG, 1, 1]; m.plus = [x(806), C, 1, 0, 1]; m.dec2 = [x(886), C, 1, 0, 1]; m.lik = [W - w('lik', sL) / 2, C, sL, 1, 1];
      const t = { w: 28, thin: 1, r: 40 }, hL = h('lik', sL), dx = Math.min(0, x(806) - 318 - x(570) + w('G', sG) / 2);
      V.push({
        m,
        r: { zg: t, hu: { ...t, w: 52 }, gp: t, ip: { ...t, r: 44 }, lo: { ...t, r: 30, up: 50 + 16, left: Math.max(46, 24 - dx) }, pd: t, dk: { w: hL * 0.9, w0: 22, w1: hL * 0.9, f0: 400, f1: 0, e0: 22, thin: 1 } },
        l: { z: ['T'], enc: ['T', 0, 0, 0, 'Features ' + M('h')], sg: ['W'], G: ['T', 1, dx], inp: ['T', 1], plus: ['A', 0, 46], dec2: ['U', 0, -4], lik: [w('lik', sL) < 134 ? 'Q' : 'T'] }, h: []
      });
    }
    V.push(whole(W, H, [418, 580, 648, 762, 910, 962, 1014, 893, 19].map(x), { y: 0.64 * kk, z: 0.78 * kk, out: 0.66 * kk, G: 0.6 * kk, lik: 0.6 * kk }, { big: false, mid: 0.5, g: 60 * k, top: 34, foot: 4, gap: 18, wall: 15, over: 20, w: 18, u: 14, r: 24, t0: 60, t1: 80, t2: 60 }));
    return { W, H, wide: true, low, m: 0, V: wings(V, 300), k, sd: {} };
  }
  /* narrow screens: the same views, closer together. The memory hangs below the cloth */
  function slim(W, H, flat) {
    const x = v => v * W / 350, f = clamp(Math.min(W / 350, H / 350), 0.78, 1.9), V = [], w = w0, h = h0;
    RR = 11 * clamp(flat ? Math.min(f, 0.6 * W / 350) : f, flat ? 0.9 : 1, 1.5);
    const STOP = 'Stop-<br>gradient', LZ = 'Latent ' + M('z');
    const map = (o, X0 = 0) => {
      const u = (W - X0) / 350, g = clamp(Math.min(u, H / 350), 0.7, 1.9), q = 31 * g + RR - 33 * g;
      return whole(W, H, [0, 76, 107, 156, 219, 247, 275, 208].map(v => X0 + v * u).concat(4 * u), { y: 0.2 * g, z: 0.225 * g, out: 0.235 * g, G: 0.23 * g, lik: 0.185 * g }, { big: false, mid: 0.5, g: 31 * g, foot: 4, gap: 9 * g, wall: 9, over: 14, w: 13, u: 11, r: 15 * g, top: o.top, l: o.l, t0: q + o.t0, t1: 34 * g + o.t1, t2: o.t2 });
    };
    const t = { w: 13, thin: -1, r: 15 * f };
    V.push(map({ top: 26, t0: 27, t1: 26, t2: 25, l: { y: ['U', 0, 0, -3], z: ['U', 0, 0, -3, LZ], sg: ['W', 0, 0, 0, STOP] } }));
    {
      const C = H * 0.5 + 8, g = (H - 16) / 4 + 9, se = Math.min(0.48 * f, (H / 2 - 40) / SZ.pi[1]), sy = 0.265 * f, sz = 0.255 * f, lx = Math.min(0, w('enc', se) - 105);
      V.push({
        m: { y: [w('y', sy) / 2, C + 8 / 65 * h('y', sy), sy, 1, 1], pi: [x(164), C - g, se, 1, 1], enc: [x(164), C + g, se, 1, 1], prod: [x(262), C, 1, 0, 1], z: [W - w('z', sz) / 2, C, sz, 1, 1] },
        r: { yp: { ...t, c0: -8 / 65 * h('y', sy), pos: 0.5 }, yh: { ...t, c0: -8 / 65 * h('y', sy), pos: 0.5 }, pp: t, hp: t, pz: t }, l: { y: ['T'], pi: ['T', 0, lx], enc: ['T', 0, lx], z: ['Q'] }, h: []
      });
    }
    {
      const C = H * 0.5, sl = Math.min(0.35 * f, (H * 0.36) / 290), sb = 0.35 * f, sm = 0.36 * f, hl = h('lam', sl), pc = (hl - GAP * sl) / 65, hi = { w: 48 * pc, c0: -hl / 2 + 49 * pc / 2, c1: -hl / 2 + 49 * pc / 2, thin: 1 };
      V.push({
        m: { z: [w('z', 0.18 * f) / 2, C, 0.18 * f, 1, 1], dec: [x(69), C, 1, 0, 1], lam: [x(136), C, sl, 1, 1], mem: [x(222), H - h('mem', sm) / 2 - 2, sm, 1, 1], lib: [x(246), h('lib', sb) / 2 + 2, sb, 1, 1], fus: [x(246), C, sl, 1, 1], out: [W - w('out', sl) / 2, C, sl, 1, 1] },
        r: { zd: t, dl: { w: hl * 0.96, w0: 12, w1: hl * 0.96, f0: 400, f1: 0, thin: 0.35 }, up: { ...hi, thin: 0.3 }, lm: { w: 19, thin: 0, r: 18 * f }, mo: { w: 19, thin: 0, r: 18 * f }, lb: { w: 40, w1: 6, f1: 400, thin: 0 } },
        l: { lam: ['T'], mem: ['L', 0, 0, h('mem', sm) / 2 - 10], lib: ['L'], out: ['Q', 0, 0, 0, 'Output ' + til(M('λ'))] }, h: []
      });
    }
    {
      const sG = Math.min(0.45 * f, (H - 118) / (SZ.G[1] + SZ.inp[1])), sz = 0.235 * f, se = 0.24 * f, sL = 0.29 * f, C = 46 + h('G', sG) / 2, yU = H - h('inp', sG) / 2 - 4, l1 = W - w('lik', sL), ys = (C - 34 * f + H - 6) / 2;
      V.push({
        m: { z: [w('z', sz) / 2, C, sz, 1, 1], enc: [w('enc', se) / 2, yU, se, 1, 1], sg: [x(79), ys, H - 6 - C + 34 * f, 1, 1], G: [x(170), C, sG, 1, 1], inp: [x(170), yU, sG, 1, 1], plus: [(x(170) + w('G', sG) / 2 + l1) / 2, C, 1, 0, 1], dec2: [l1 - 3, C, 1, 0, 0], lik: [W - w('lik', sL) / 2, C, sL, 1, 1] },
        r: { zg: { w: 14, r: 15 * f }, hu: { w: 22, thin: 0, r: 15 * f }, gp: { w: 14 }, ip: { w: 14, r: 18 * f }, lo: { w: 14, r: 15 * f, up: 34, left: 14 * f }, pd: { w: 14 } },
        l: { z: ['T', 0, 0, 0, LZ], enc: ['T', 0, 0, 0, 'Features'], sg: ['X', 0, 0, Math.max(0, C + h('G', sG) / 2 + 45 - ys)], G: ['T'], inp: ['T'], lik: ['Q', 0, 0, 0, 'Likelihood'] }, h: []
      });
    }
    V.push(map({ top: 48, t0: 44, t1: 44, t2: 42, l: { sg: ['W', 0, 0, 0, STOP] } }, flat ? W * 0.4 : 0));
    return { W, H, wide: false, m: 0, V: wings(V, 150 * f), k: f, sd: { lm: 'BL', mo: 'RB' } };
  }

  /* ================================================================ threads */
  const N = 104;                                                            // stations along a bundle
  /* bundles: from, to, sides, colours, travel of the light in px per bin */
  const RIB = {
    yp: ['y', 'pi', 'RL', 'violet', 'violet'], yh: ['y', 'enc', 'RL', 'violet', 'violet'], pp: ['pi', 'prod', 'RL', 'violet', 'violet'], hp: ['enc', 'prod', 'RL', 'violet', 'violet'], pz: ['prod', 'z', 'RL', 'violet', 'violet'],
    zd: ['z', 'dec', 'RL', 'violet', 'blue'], dl: ['dec', 'lam', 'RL', 'blue', 'blue'], up: ['lam', 'out', 'RL', 'blue', 'blue'], lm: ['lam', 'mem', 'RL', 'blue', 'blue'], mo: ['mem', 'out', 'RL', 'blue', 'blue'], lb: ['lib', 'fus', 'BT', 'violet', 'violet'],
    zg: ['z', 'G', 'RL', 'violet', 'green'], hu: ['enc', 'inp', 'RL', 'violet', 'orange'], gp: ['G', 'plus', 'RL', 'green', 'green'], ip: ['inp', 'plus', 'RB', 'orange', 'green'], lo: ['plus', 'G', 'TL', 'green', 'green'], pd: ['plus', 'dec2', 'RL', 'green', 'green'], dk: ['dec2', 'lik', 'RL', 'green', 'green']
  };
  const RID = Object.keys(RIB), NR = RID.length, FLIP = new Set(['zg', 'hu', 'gp', 'ip', 'lo', 'pd', 'dk']);
  const RF = ['w', 'w0', 'w1', 'c0', 'c1', 'f0', 'f1', 'e0', 'e1', 'r', 'pos', 'thin', 'up', 'left'], RDEF = { w: 31, c0: 0, c1: 0, f0: 40, f1: 40, e0: 0, e1: 0, r: 40, pos: 0.5, thin: 0, up: 60, left: 40 };
  const PAL = ['violet', 'blue', 'green', 'orange', 'ink'];

  /* a path of lines and arcs. A piece: x, y, heading, length, curvature */
  function pieces(list, x, y, a) {
    const P = [];
    for (const [len, turn, r] of list) {
      const l = turn ? Math.abs(turn) * r : len;
      if (l < 1e-6) continue;
      const c = turn ? Math.sign(turn) / r : 0;
      P.push([x, y, a, l, c]);
      if (c) { const b = a + turn; x += (Math.sin(b) - Math.sin(a)) / c; y -= (Math.cos(b) - Math.cos(a)) / c; a = b; } else { x += Math.cos(a) * l; y += Math.sin(a) * l; }
    }
    return P;
  }
  /* from one point to another with the same heading at both ends: line, arc, line, arc, line; l0 and l1 stay straight */
  function bend(x0, y0, x1, y1, a, r, pos, l0, l1) {
    const fx = Math.cos(a), fy = Math.sin(a), dx = x1 - x0, dy = y1 - y0, go = dx * fx + dy * fy, lat = -dx * fy + dy * fx, s = lat < 0 ? -1 : 1, q = Math.abs(lat);
    if (go < 1) return [];
    if (q < 0.05) return pieces([[go]], x0, y0, a);
    const own = Math.max(1, go - l0 - l1), k0 = go - l0 - l1 < 1 ? 0 : l0;
    let R = r, th, mid = 0, ext;
    if (q >= 2 * R) { th = Math.PI / 2; mid = q - 2 * R; ext = 2 * R; } else { th = Math.acos(1 - q / (2 * R)); ext = 2 * R * Math.sin(th); }
    if (ext > own) {
      if (q >= own) { R = own / 2; th = Math.PI / 2; mid = q - own; } else { R = (own * own + q * q) / (4 * q); th = Math.acos(1 - q / (2 * R)); mid = 0; }
      ext = own;
    }
    const l = k0 + (own - ext) * pos;
    return pieces([[l], [0, s * th, R], [mid], [0, -s * th, R], [go - ext - l]], x0, y0, a);
  }
  /* right and up into a part, or down and right into it */
  const turnUp = (x0, y0, x1, y1, r) => { const R = Math.max(1, Math.min(r, (x1 - x0) * 0.95, (y0 - y1) * 0.95)); return pieces([[x1 - x0 - R], [0, -Math.PI / 2, R], [y0 - y1 - R]], x0, y0, 0); };
  const turnIn = (x0, y0, x1, y1, r) => { const R = Math.max(1, Math.min(r, (x1 - x0) * 0.95, (y1 - y0) * 0.95)); return pieces([[y1 - y0 - R], [0, -Math.PI / 2, R], [x1 - x0 - R]], x0, y0, Math.PI / 2); };
  /* stations of a path into a texture: x, y, normal | share of the way, weight of the fan at the start, at the end, 0. Returns its length */
  const PT = new Float32Array(NR * N * 8), stat = [];
  function lay(P, f0, f1, e0, e1, row) {
    let L = 0;
    const e = row * N * 8;
    for (const p of P) L += p[3];
    if (L < 0.5) { PT.fill(0, e, e + N * 8); return 0; }
    stat.length = 0;
    let s = 0;
    for (const p of P) { const m = p[4] ? Math.max(4, Math.ceil(p[3] * Math.abs(p[4]) / 0.13)) : 1; for (let i = 0; i < m; i++) stat.push(s + p[3] * i / m); s += p[3]; }
    f0 = Math.min(f0, (L - e0) * 0.62); f1 = Math.min(f1, (L - e1) * 0.6);
    if (f0 > 1) for (let i = e0 > 1 ? 0 : 1; i <= 24; i++) stat.push(e0 + f0 * i / 24);
    if (f1 > 1) for (let i = e1 > 1 ? 0 : 1; i <= 24; i++) stat.push(L - e1 - f1 * i / 24);
    stat.push(L); stat.sort((a, b) => a - b);
    /* stations that nearly coincide would fold the ribbon of a thread over itself and leave a dot */
    let n = 0;
    for (const v of stat) if (!n || v - stat[n - 1] > 1.3) stat[n++] = v;
    if (n > 1 && L - stat[n - 1] < 1.3) stat[n - 1] = L; else if (stat[n - 1] < L) stat[n++] = L;
    const fan = v => { const t = clamp(v); return 1 - t * t * t * (t * (t * 6 - 15) + 10); };
    let j = 0, base = 0;
    for (let i = 0; i < N; i++) {
      const v = Math.min(L, stat[Math.min(n - 1, i)]);
      while (j < P.length - 1 && v > base + P[j][3] + 1e-6) { base += P[j][3]; j++; }
      const [x, y, a, , c] = P[j], q = v - base, b = a + c * q, o = e + i * 8;
      PT[o] = c ? x + (Math.sin(b) - Math.sin(a)) / c : x + Math.cos(a) * q;
      PT[o + 1] = c ? y - (Math.cos(b) - Math.cos(a)) / c : y + Math.sin(a) * q;
      PT[o + 2] = -Math.sin(b); PT[o + 3] = Math.cos(b);
      PT[o + 4] = v / L; PT[o + 5] = f0 > 1 ? fan((v - e0) / f0) : 0; PT[o + 6] = f1 > 1 ? fan((L - v - e1) / f1) : 0; PT[o + 7] = 0;
    }
    return L;
  }

  /* threads: [bundle, row of the signal, class, place at the start, in the bundle, at the end]. Classes: 0 always there, 3 left out of the small map, 1 only in the wide bundles, 2 the neuron to follow */
  const thr = [], sig = { reach: [], flip: [] };
  {
    const rows = (p, A, n, T, f) => { const i0 = sig[p.name].length; for (let r = 0; r < n; r++) { const v = new Float32Array(p.S); for (let t = 0; t < Math.min(T, p.S); t++) v[t] = f ? f(A[r * T + t]) : A[r * T + t]; sig[p.name].push(v); } return i0; };
    const even = (n, i) => (n > 1 ? i / (n - 1) - 0.5 : 0);
    /* 13 threads stay when a bundle is narrow */
    const main = n => { const s = new Map(); for (let i = 0; i < Math.min(13, n); i++) s.set(Math.round(i * (n - 1) / (Math.min(13, n) - 1)), n > 12 && i % 2 ? 3 : 0); return s; };
    const add = (g, i0, n, o = {}) => { const k = main(n), at = o.at || (i => even(n, i)); for (let i = 0; i < n; i++) thr.push([RID.indexOf(g), i0 + (o.pick ? o.pick(i) : i), o.ink === i ? 2 : k.has(i) ? k.get(i) : 1, at(i), even(n, i), (o.end || at)(i)]); };
    const R = X.reach, F = X.flip, H = R.d.nHi, all = R.d.T + R.d.F;
    const y0 = (() => { const i0 = sig.reach.length; for (let r = 0; r < H; r++) { const v = new Float32Array(R.S); for (let t = 0; t < R.T; t++) v[t] = Math.min(1, R.y[r * all + t]); sig.reach.push(v); } return i0; })();
    for (const g of ['yp', 'yh']) add(g, y0, 25, { pick: i => 2 * i });
    const pa = rows(R, span(R.a, 32, R.T), 32, R.T), pb = rows(R, span(R.b, 32, R.T), 32, R.T), pz = rows(R, span(R.z, 32, R.T), 32, R.T), rt = rows(R, R.rate, 65, all), mm = rows(R, R.mem, 16, R.T), ot = rows(R, R.out, 65, all), lb = rows(R, R.L, 65, all);
    add('pp', pa, 32); add('hp', pb, 32); add('pz', pz, 32); add('zd', pz, 32); add('dl', rt, 65); add('up', ot, 49); add('lm', rt + H, 16, { ink: R.d.follow }); add('mo', mm, 16, { ink: R.d.follow }); add('lb', lb, 33, { pick: i => 2 * i });
    const fz = rows(F, span(F.z, 8, F.T), 8, F.T), fg = rows(F, span(F.g, 8, F.T), 8, F.T), fr = rows(F, F.rate, 60, F.T);
    let um = 0; for (const v of F.u) um = Math.max(um, Math.abs(v));
    const fu = rows(F, F.u, 8, F.T, v => Math.min(1, Math.abs(v) / um * 1.5)), nf = 24, q = Math.floor(256 / nf), dh = new Float32Array(nf * F.T);
    let mx = 0; for (let i = 0; i < nf; i++) for (let t = 1; t < F.T; t++) mx = Math.max(mx, dh[i * F.T + t] = Math.abs(F.h[i * q * F.T + t] - F.h[i * q * F.T + t - 1]));
    const fh = rows(F, dh, nf, F.T, v => Math.min(1, v / mx * 1.6));
    add('zg', fz, 8); add('hu', fh, nf); add('gp', fg, 8); add('ip', fu, 8); add('lo', fg, 8); add('pd', fg, 8); add('dk', fr, 30, { pick: i => 2 * i });
  }
  const NT = thr.length, AT = new Float32Array(NT * 8);
  thr.forEach((t, i) => AT.set([t[0], t[1], t[2], (i * 0.61803) % 1, t[3], t[4], t[5], t[2] === 2 ? 0.78 : 0.52], i * 8));

  const VS = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
in float z;uniform sampler2D uP,uA;uniform vec3 uRes;uniform vec4 uG[${3 * NR}];uniform int uOff;uniform vec2 uL[${NR}];
out float d;out float u;out float w;flat out vec4 a;flat out vec4 g;flat out vec4 h;flat out vec4 r;
vec4 A;vec4 B;vec4 G1;
vec4 at(int i,int k){vec4 c=texelFetch(uP,ivec2(2*i,k),0),e=texelFetch(uP,ivec2(2*i+1,k),0);
  float o=mix(mix(A.y*G1.y,A.x*G1.x,e.y),A.z*G1.z,e.z);return vec4(c.xy+c.zw*o,e.x,atan(c.w,-c.z));}
void main(){
  int th=gl_InstanceID+uOff,i=gl_VertexID/2;
  a=texelFetch(uA,ivec2(0,th),0);A=texelFetch(uA,ivec2(1,th),0);
  int k=int(a.x);r=vec4(A.w,uL[k],A.y);g=uG[3*k];G1=uG[3*k+1];h=uG[3*k+2];
  float q=g.x*(a.z<.5?1.:a.z<1.5?max(g.w,0.):a.z>2.5?1.+min(g.w,0.):1.);
  if(q<.004){gl_Position=vec4(2.,2.,2.,1.);d=u=w=0.;return;}
  g.x=q;
  vec4 p=at(i,k);vec2 m=at(max(i-1,0),k).xy,n=at(min(i+1,${N - 1}),k).xy,t=n-m;
  float l=length(t);vec2 c=texelFetch(uP,ivec2(2*i,k),0).zw;t=l>.02?t/l:vec2(c.y,-c.x);
  d=(float(gl_VertexID%2)*2.-1.+z)*(r.x*2.+1.6);u=p.z;p.xy+=vec2(-t.y,t.x)*d;w=p.x;p.x+=uRes.z;
  gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.);
}`;
  const FS = `#version 300 es
precision highp float;precision highp sampler2D;
in float d;in float u;in float w;flat in vec4 a;flat in vec4 g;flat in vec4 h;flat in vec4 r;
uniform sampler2D uS;uniform vec2 uSz;uniform float uTau,uRev,uOpen;uniform vec3 uC[5],uPink,uPul;
out vec4 o;
void main(){
  float v=texture(uS,vec2((uTau-u*h.x+1.5)/uSz.x,(a.y+.5)/uSz.y)).r*g.y,ink=step(1.5,a.z)*step(a.z,2.5);
  float q=r.x*(.8+.5*v),k=(1.-smoothstep(q-.4,q+.6,abs(d)))*mix(ink>.5?.62:.2,.94,v*v)*g.x;
  vec3 c=mix(uC[int(h.z)],uC[int(h.w)],smoothstep(.1,.9,u));c=mix(c,uC[4],ink);
  float e=0.;
  if(g.z>.01){
    float e0=h.y*(1.-uOpen),on=smoothstep(e0-.02,e0+.02,u)*g.z,f=mod(uPul.x-r.y-(1.-u)*r.z+(.5-abs(r.w))*uPul.z*.3,uPul.y);
    e=(1.-smoothstep(r.x-.05,r.x+.95,abs(d)))*smoothstep(0.,4.,f)*pow(1.-min(f/uPul.z,1.),1.6)*on*g.x;k*=1.-.6*on;
  }
  float s=1.-smoothstep(uRev-120.,uRev,w);
  o=vec4(uPink*e+c*k*(1.-e),e+k*(1.-e))*s;
}`;
  const GU = new Float32Array(NR * 12), GL2 = new Float32Array(NR * 2);    // numbers of a bundle; its distance from the likelihood on the way back, and its length
  function loom(cv) {
    const C = { ok: false };
    let gl = null, loc = null, tP = null, tA = null, tS = {};
    const tex = f => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
    function build() {
      try { gl = U.NOGL ? null : cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, depth: false, stencil: false, failIfMajorPerformanceCaveat: true }); } catch (e) { gl = null; }
      if (!gl) return;
      const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }, prog = gl.createProgram(), v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS);
      gl.attachShader(prog, v); gl.attachShader(prog, f); gl.bindAttribLocation(prog, 0, 'z'); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.warn('loom', gl.getProgramInfoLog(prog), gl.getShaderInfoLog(v), gl.getShaderInfoLog(f)); gl = null; return; }
      gl.useProgram(prog);
      loc = {}; ['uP', 'uA', 'uS', 'uRes', 'uG', 'uSz', 'uTau', 'uPul', 'uL', 'uRev', 'uOpen', 'uC', 'uPink', 'uOff'].forEach(n => { loc[n] = gl.getUniformLocation(prog, n); });
      gl.uniform1i(loc.uP, 0); gl.uniform1i(loc.uA, 1); gl.uniform1i(loc.uS, 2);
      gl.bindVertexArray(gl.createVertexArray());
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(2 * N), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, 0);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      tP = tex(gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 2 * N, NR, 0, gl.RGBA, gl.FLOAT, PT);
      tA = tex(gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 2, NT, 0, gl.RGBA, gl.FLOAT, AT);
      for (const k in sig) {
        const n = sig[k].length, Wd = X[k].S + 2, V = new Uint8Array(n * Wd);
        sig[k].forEach((v, r) => { for (let t = 0; t < X[k].S; t++) V[r * Wd + t + 1] = Math.round(clamp(v[t]) * 255); });
        tS[k] = tex(gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, Wd, n, 0, gl.RED, gl.UNSIGNED_BYTE, V);
      }
      C.ok = true;
    }
    /* the threads of a trial are neighbours in the list, so each trial is one call */
    const cut = thr.findIndex(t => FLIP.has(RID[t[0]]));
    C.draw = (time, fresh) => {
      const k = ratio(), W = Math.round((L.W + 2 * L.m) * k), H = Math.round(L.H * k);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tA);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tP);
      if (fresh || !C.sent) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 2 * N, NR, gl.RGBA, gl.FLOAT, PT); C.sent = true; }
      gl.uniform3f(loc.uRes, L.W + 2 * L.m, L.H, L.m); gl.uniform1f(loc.uRev, S.rev); gl.uniform1f(loc.uOpen, S.op);
      gl.uniform3fv(loc.uC, PAL.flatMap(c => U.C[c].slice(0, 3).map(v => v / 255))); gl.uniform3fv(loc.uPink, U.C.pink.slice(0, 3).map(v => v / 255));
      const gap = clamp(L.W * 0.27, 130, 300); gl.uniform3f(loc.uPul, (time * gap * 0.85) % gap, gap, gap * 0.42);
      gl.uniform4fv(loc.uG, GU); gl.uniform2fv(loc.uL, GL2);
      gl.activeTexture(gl.TEXTURE2);
      for (const [q, a, b] of [['reach', 0, cut], ['flip', cut, NT]]) {
        if (!RID.some((g, i) => GU[i * 12] > 0.004 && FLIP.has(g) === (q === 'flip'))) continue;
        gl.bindTexture(gl.TEXTURE_2D, tS[q]); gl.uniform2f(loc.uSz, X[q].S + 2, sig[q].length); gl.uniform1f(loc.uTau, S.s * (X[q].S - 1)); gl.uniform1i(loc.uOff, a);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * N, b - a);
      }
    };
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); C.ok = false; geo = true; wake(); });
    cv.addEventListener('webglcontextrestored', () => { C.sent = false; build(); cvP.getContext('2d').clearRect(0, 0, cvP.width, cvP.height); wake(); });
    build();
    return C;
  }
  /* the same threads without WebGL, drawn when they move */
  function drawPlain(cv) {
    const k = ratio(), W = Math.round((L.W + 2 * L.m) * k), H = Math.round(L.H * k), ctx = cv.getContext('2d');
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H); ctx.setTransform(k, 0, 0, k, L.m * k, 0); ctx.lineWidth = 1;
    for (const [b, , cls, p0, p1, p2] of thr) {
      const g = b * 12, a = GU[g] * (cls === 1 ? Math.max(0, GU[g + 3]) : cls === 3 ? 1 + Math.min(0, GU[g + 3]) : 1), e = b * N * 8;
      if (a < 0.01) continue;
      const at = i => { const o = e + i * 8, m = lerp(lerp(p1 * GU[g + 5], p0 * GU[g + 4], PT[o + 5]), p2 * GU[g + 6], PT[o + 6]); return [PT[o] + PT[o + 2] * m, PT[o + 1] + PT[o + 3] * m]; };
      const [x0, y0] = at(0), [x1, y1] = at(N - 1), q = ctx.createLinearGradient(x0, y0, x1, y1), hot = GU[g + 2] > 0.5;
      q.addColorStop(0.1, U.col(hot ? 'pink' : cls === 2 ? 'ink' : PAL[GU[g + 10]], (cls === 2 ? 0.7 : 0.36) * a)); q.addColorStop(0.9, U.col(hot ? 'pink' : cls === 2 ? 'ink' : PAL[GU[g + 11]], (cls === 2 ? 0.7 : 0.36) * a));
      ctx.strokeStyle = q; ctx.beginPath(); ctx.moveTo(x0, y0); for (let i = 1; i < N; i++) ctx.lineTo(...at(i)); ctx.stroke();
    }
  }

  /* ================================================================ drawing helpers */
  const ratio = () => Math.min(2, window.devicePixelRatio || 1);
  let RS = 1;                                                               // device pixels per unit of the picture being drawn
  const mix = (a, b, t) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t);
  const ramp = k => { const c = U.C[k]; return [mix(c, U.C.bg, 0.5), mix(c, U.C.ink, k === 'green' ? 0.22 : 0.36)]; };
  const stash = new Map();
  const keep = (id, w, h, paint) => {
    const W = Math.max(1, Math.round(w * RS)), H = Math.max(1, Math.round(h * RS)), key = id + '|' + W + '|' + H;
    if (stash.has(key)) return stash.get(key);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), im = c.createImageData(W, H);
    paint(im.data, W, H, H / h); c.putImageData(im, 0, 0); stash.set(key, cv);
    return cv;
  };
  /* rows of values as an engraving: one line per row, as wide and as dark as its value */
  const engrave = (id, V, n, T, w, h, split, [c0, c1]) => keep(id, w, h, (q, W, H, k) => {
    const pitch = (h - GAP) / n * k;
    for (let r = 0; r < n; r++) {
      const y = (r + 0.5) * pitch + (r >= split ? GAP * k : 0), y0 = Math.max(0, Math.floor(y - pitch * 0.75)), y1 = Math.min(H - 1, Math.ceil(y + pitch * 0.75));
      for (let i = 0; i < W; i++) {
        const v = tap(V, T, r, (i + 0.5) / W * T - 0.5), hw = pitch * (0.13 + 0.4 * v), al = 0.2 + 0.72 * v;
        for (let j = y0; j <= y1; j++) {
          const cov = clamp(hw - Math.abs(j + 0.5 - y) + 0.5) * al, e = (j * W + i) * 4;
          if (cov * 255 > q[e + 3]) { q[e] = lerp(c0[0], c1[0], v); q[e + 1] = lerp(c0[1], c1[1], v); q[e + 2] = lerp(c0[2], c1[2], v); q[e + 3] = cov * 255; }
        }
      }
    }
  });
  /* rows as thin as a pixel: a plain picture */
  const cloak = (id, V, n, T, w, h, col) => keep(id, w, h, (q, W, H) => {
    const lo = mix(col, U.C.bg, 0.3), hi = mix(col, U.C.ink, 0.3);
    for (let j = 0; j < H; j++) {
      const r = Math.min(n - 1, Math.floor((j + 0.5) / H * n));
      for (let i = 0; i < W; i++) { const v = tap(V, T, r, (i + 0.5) / W * T - 0.5), e = (j * W + i) * 4; q[e] = lerp(lo[0], hi[0], v); q[e + 1] = lerp(lo[1], hi[1], v); q[e + 2] = lerp(lo[2], hi[2], v); q[e + 3] = 255 * v * v * (1.5 - 0.5 * v); }
    }
  });
  /* the whole picture pale underneath, and dark what the time has passed */
  const PALE = 0.26;
  const pale = (ctx, img, x, y, w, h) => { ctx.globalAlpha = PALE; ctx.drawImage(img, x, y, w, h); ctx.globalAlpha = 1; };
  const dark = (ctx, img, x, y, w, h, a, b) => { a = clamp(a, 0, w); b = clamp(b, 0, w); if (b - a > 0.3) { const k = img.width / w; ctx.drawImage(img, a * k, 0, (b - a) * k, img.height, x + a, y, b - a, h); } };
  const upright = (ctx, x, y0, y1, c, w = 1.2) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); };
  const dot = (ctx, x, y, r, c, ring) => { ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); if (ring) { ctx.lineWidth = ring; ctx.strokeStyle = U.col('bg'); ctx.stroke(); } ctx.fillStyle = c; ctx.fill(); };
  const corner = (ctx, x, y) => { dot(ctx, x, y, 4.2, U.col('ink'), 3); dot(ctx, x, y, 2.2, U.col('bg')); };
  const run = (ctx, A, o, n, fx, fy) => { ctx.beginPath(); for (let i = 0; i < n; i++) ctx[i ? 'lineTo' : 'moveTo'](fx(A[o + 2 * i]), fy(A[o + 2 * i + 1])); };
  const poly = (ctx, n, fx, fy) => { ctx.beginPath(); for (let j = 0; j < n; j++) ctx[j ? 'lineTo' : 'moveTo'](fx(j), fy(j)); };
  const rowY = (p, h) => { const k = (h - GAP) / p.n; return r => (r + 0.5) * k + (r >= p.d.nHi ? GAP : 0); };
  const frameOf = (p, w, h) => { const [[cx, rx], [cy, ry]] = p.view || [[0, p.d.pathAsp[0]], [0, p.d.pathAsp[1]]], k = Math.min(w / rx, h / ry) / 2; return [v => w / 2 + (v - cx) * k, v => h / 2 - (v - cy) * k]; };

  /* ================================================================ pictures: still(ctx, w, h, p) once, live(ctx, w, h, p, t, now) in every frame */
  const heat = (key, A, c, line) => ({
    img: (p, w, h) => engrave(key, p[A], p.n, p.S, w, h, p.d.nHi, ramp(c)),
    warm(p, w, h) { this.img(p, w, h); },
    still(ctx, w, h, p) { pale(ctx, this.img(p, w, h), 0, 0, w, h); if (p.S > p.T) upright(ctx, p.T / p.S * w, -5, h + 5, U.col('line'), 1.4); },
    live(ctx, w, h, p, t) {
      dark(ctx, this.img(p, w, h), 0, 0, w, h, 0, (t + 0.5) / p.S * w);
      if (key === 'out') {
        const ry = rowY(p, h), cw = w / p.S, k = (h - GAP) / p.n;
        ctx.fillStyle = U.col('ink');
        for (let r = 0; r < p.n; r++) for (let i = r < p.d.nHi ? p.T : 0; i < Math.min(p.S, t + 0.5); i++) if (p.y[r * p.S + i]) ctx.fillRect((i + 0.5) * cw - 0.9, ry(r) - k * 0.5, 1.8, k);
      }
      upright(ctx, (Math.min(t, p.S - 1) + 0.5) / p.S * w, -6, h + 6, U.col(line || c, 0.85));
    }
  });
  const K = {
    y: {
      still(ctx, w, h, p) {
        const d = p.d, all = d.T + d.F, cw = w / p.S, ry = rowY(p, h), k = (h - GAP) / p.n, tw = clamp(cw * 0.36, 1.2, 2.3);
        for (let r = 0; r < p.n; r++) for (let t = 0; t < p.S; t++) {
          const c = p.y[r * all + t];
          if (!c) continue;
          ctx.fillStyle = r < d.nHi && t < d.T ? U.col('ink', c > 1 ? 1 : 0.84) : U.col('ink3', 0.42);
          ctx.fillRect((t + 0.5) * cw - tw / 2, ry(r) - k * 0.39, tw, k * 0.78);
        }
        upright(ctx, d.T * cw, -5, h + 5, U.col('line'), 1.4);
      },
      live(ctx, w, h, p, t) {
        const d = p.d, all = d.T + d.F, cw = w / p.S, ry = rowY(p, h), k = (h - GAP) / p.n, back = 6;
        for (let i = Math.max(0, Math.floor(t) - back + 1); i <= Math.min(t, d.T - 1); i++) {
          const a = 1 - (t - i) / back;
          ctx.fillStyle = U.col('violet', a);
          for (let r = 0; r < d.nHi; r++) if (p.y[r * all + i]) ctx.fillRect((i + 0.5) * cw - 1.2 - 1.3 * a, ry(r) - k * 0.39 - a * 0.5, 2.4 + 2.6 * a, k * 0.78 + a);
        }
        upright(ctx, (Math.min(t, p.S - 1) + 0.5) * cw, -6, h + 6, U.col('violet', 0.85));
      }
    },
    /* the library as a shelf: a narrow spine for every condition, and the one that the spikes pick stands open */
    pi: {
      cw: 7, g: 3.4,
      at(p, w, c) { const q = this.cw + this.g, o = w - 15 * q; return c < p.best ? [c * q, this.cw] : c === p.best ? [c * q, o] : [o + this.g + (c - 1) * q, this.cw]; },
      page(p, w, h, c) {
        const sp = p.sp || (p.sp = Float32Array.from(p.spine, v => v / 255));
        return c === p.best ? engrave('open', p.L, p.n, p.S, this.at(p, w, c)[1], h - 38, p.d.nHi, ramp('violet')) : engrave('spine' + c, sp.subarray(c * 260, (c + 1) * 260), p.n, 4, this.cw, h - 38, p.d.nHi, ramp('violet'));
      },
      warm(p, w, h) { for (let c = 0; c < 16; c++) this.page(p, w, h, c); },
      still(ctx, w, h, p) {
        const H = h - 38;
        for (let c = 0; c < 16; c++) {
          const [x, bw] = this.at(p, w, c), hot = c === p.best;
          if (hot) pale(ctx, this.page(p, w, h, c), x, 0, bw, H);
          else { ctx.globalAlpha = 0.62; ctx.drawImage(this.page(p, w, h, c), x, 0, bw, H); ctx.globalAlpha = 1; }
          ctx.fillStyle = U.col('violet', hot ? 1 : 0.4); ctx.fillRect(x, H + 7, bw, 1.6 + 5.4 * p.d.pi[c]);
          if (c % 2) continue;
          /* reaches and bumps share a direction: one arrow for each pair */
          const [x2, b2] = this.at(p, w, c + 1), o = hot || c + 1 === p.best, cx = hot ? x + bw / 2 : c + 1 === p.best ? x2 + b2 / 2 : (x + x2 + b2) / 2, cy = h - 7, a = -p.d.cond[c][0] * Math.PI / 180, r = 6.4;
          const X0 = cx - Math.cos(a) * r, Y0 = cy - Math.sin(a) * r, X1 = cx + Math.cos(a) * r, Y1 = cy + Math.sin(a) * r;
          ctx.strokeStyle = o ? U.col('ink') : U.col('ink3', 0.8); ctx.lineWidth = o ? 2 : 1.4; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(X0, Y0); ctx.lineTo(X1, Y1);
          for (const s of [-1, 1]) { ctx.moveTo(X1, Y1); ctx.lineTo(X1 - Math.cos(a + s * 0.62) * 5.4, Y1 - Math.sin(a + s * 0.62) * 5.4); }
          ctx.stroke();
        }
      },
      live(ctx, w, h, p, t) {
        const H = h - 38, [x, bw] = this.at(p, w, p.best), e = (Math.min(t, p.S - 1) + 0.5) / p.S * bw;
        dark(ctx, this.page(p, w, h, p.best), x, 0, bw, H, 0, e);
        upright(ctx, x + e, -6, H + 4, U.col('violet', 0.85));
      }
    },
    /* the features of the two reading directions; at every moment one has come from the left and the other from the right */
    enc: {
      gap: 20,
      warm(p, w, h) { this.maps(p, w, h); },
      maps(p, w, h) { const H = (h - this.gap) / 2; return [cloak('hf' + p.name, p.hf, NW, p.T, w, H, U.C.violet), cloak('hb' + p.name, p.hb, NW, p.T, w, H, U.C.violet), H]; },
      still(ctx, w, h, p) { const [a, b, H] = this.maps(p, w, h); pale(ctx, a, 0, 0, w, H); pale(ctx, b, 0, H + this.gap, w, H); },
      live(ctx, w, h, p, t) {
        const [a, b, H] = this.maps(p, w, h), x = (Math.min(t, p.T - 1) + 0.5) / p.T * w, y = h / 2, c = U.col('violet');
        dark(ctx, a, 0, 0, w, H, 0, x); dark(ctx, b, 0, H + this.gap, w, H, x, w);
        upright(ctx, x, -6, h + 6, U.col('violet', 0.85));
        ctx.strokeStyle = ctx.fillStyle = c; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(x - 6, y); ctx.moveTo(w, y); ctx.lineTo(x + 6, y); ctx.stroke();
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + s * 3, y); ctx.lineTo(x + s * 11, y - 4.4); ctx.lineTo(x + s * 11, y + 4.4); ctx.fill(); }
      }
    },
    z: {
      still(ctx, w, h, p) {
        const [fx, fy] = frameOf(p, w, h), [n, m] = p.d.ctx.n;
        ctx.lineCap = ctx.lineJoin = 'round';
        for (let i = 0; i < n; i++) { run(ctx, p.ctx, i * m * 2, m, fx, fy); ctx.strokeStyle = U.col('violet', p.name === 'reach' ? 0.34 : 0.24); ctx.lineWidth = 1; ctx.stroke(); }
        if (p.name === 'flip') p.d.cent.forEach(c => corner(ctx, fx(c[0]), fy(c[1])));
        run(ctx, p.pts, 0, p.T, fx, fy); ctx.strokeStyle = U.col('ink', 0.24); ctx.lineWidth = 1.6; ctx.stroke();
      },
      live(ctx, w, h, p, t) {
        const [fx, fy] = frameOf(p, w, h), T = p.T, q = pt(p.pts, t), m = Math.floor(Math.min(t, T - 1)) + 1;
        ctx.lineCap = ctx.lineJoin = 'round';
        run(ctx, p.pts, 0, m, fx, fy); if (t < T - 1) ctx.lineTo(fx(q[0]), fy(q[1]));
        ctx.strokeStyle = U.col('bg'); ctx.lineWidth = 6.4; ctx.stroke(); ctx.strokeStyle = U.col('ink'); ctx.lineWidth = 2.8; ctx.stroke();
        if (t > T - 1) { run(ctx, p.pts, (T - 1) * 2, Math.floor(t) - T + 2, fx, fy); ctx.lineTo(fx(q[0]), fy(q[1])); ctx.setLineDash([1, 5.6]); ctx.stroke(); ctx.setLineDash([]); }
        dot(ctx, fx(q[0]), fy(q[1]), 6.4, U.col('ink'), 3.6); dot(ctx, fx(q[0]), fy(q[1]), 2.6, U.col('bg'));
      }
    },
    lam: heat('lam', 'rate', 'blue'),
    out: heat('out', 'out', 'blue'),
    lib: heat('lib', 'L', 'violet'),
    mem: {
      box(w, h) { const k = Math.min(w, h) / 2; return [v => w / 2 + v * k, v => h / 2 - v * k]; },
      still(ctx, w, h, p) {
        const [fx, fy] = this.box(w, h), C = p.cloud;
        ctx.fillStyle = U.col('blue', 0.26);
        for (let i = 0; i < C.length; i += 2) if (Math.abs(C[i]) < 0.995 && Math.abs(C[i + 1]) < 0.995) ctx.fillRect(fx(C[i]) - 0.6, fy(C[i + 1]) - 0.6, 1.2, 1.2);
      },
      live(ctx, w, h, p, t) {
        const [fx, fy] = this.box(w, h), T = p.T, tt = clamp(t, 0, T - 1), i = Math.min(T - 2, Math.floor(tt)), f = tt - i, q = pt(p.q, tt), x = fx(q[0]), y = fy(q[1]), al = t >= T ? clamp(1 - (t - T) / 2, 0.15, 1) : 1, nb = p.d.nbI.n[1];
        for (const [k, g] of [[i, 1 - f], [i + 1, f]]) if (g > 0.02) for (let j = 0; j < nb; j++) {
          const a = p.nbW[k * nb + j], e = p.nbI[k * nb + j] * 2, X1 = fx(p.cloud[e]), Y1 = fy(p.cloud[e + 1]), v = Math.min(1, 0.14 + 3.2 * a) * g * al;
          ctx.strokeStyle = U.col('blue', v * 0.6); ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(X1, Y1); ctx.stroke();
          dot(ctx, X1, Y1, 1.3 + 2.8 * Math.sqrt(a), U.col('blue', v));
        }
        ctx.globalAlpha = al; dot(ctx, x, y, 5.4, U.col('ink'), 3.2); ctx.globalAlpha = 1;
      }
    },
    /* the weight of the library: violet its share, blue the share of the rates, held-in rows above held-out rows */
    fus: {
      live(ctx, w, h, p, t) {
        const k = (h - 26 - GAP) / p.n, f = clamp(t - p.T + 1), wi = lerp(p.d.w[0], p.d.w[2], f), wo = lerp(p.d.w[1], p.d.w[2], f);
        ctx.fillStyle = U.col('bg'); ctx.fillRect(-3, 0, w + 6, h);
        for (let r = 0; r < p.n; r++) { const y = 13 + (r + 0.5) * k + (r >= p.d.nHi ? GAP : 0) - k * 0.32, v = r < p.d.nHi ? wi : wo; ctx.fillStyle = U.col('blue', 0.85); ctx.fillRect(w * v, y, w * (1 - v), k * 0.64); ctx.fillStyle = U.col('violet'); ctx.fillRect(0, y, w * v, k * 0.64); }
        ctx.fillStyle = U.col('ink'); for (const x of [-4, w + 2.6]) ctx.fillRect(x, 0, 1.4, h);
      }
    },
    G: {
      still(ctx, w, h, p) {
        const [fx, fy] = frameOf(p, w, h), [n, m] = p.d.flow.n;
        ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = 1.1;
        for (let i = 0; i < n; i++) { run(ctx, S.F ? p.pred : p.flow, i * m * 2, m, fx, fy); ctx.strokeStyle = U.col(S.F ? 'violet' : 'green', 0.46); ctx.stroke(); }
        p.ends[S.F].forEach(c => corner(ctx, fx(c[0]), fy(c[1])));
      },
      live(ctx, w, h, p, t, now) {
        const [fx, fy] = frameOf(p, w, h), [n, m] = p.d.flow.n, A = S.F ? p.pred : p.flow;
        if (!U.RM) for (let i = 0; i < n; i += 4) {
          const f = (now / 2600 + i * 0.38197) % 1, q = pt(A.subarray(i * m * 2, (i + 1) * m * 2), f * (2 - f) * (m - 1));
          dot(ctx, fx(q[0]), fy(q[1]), 1.9, U.col(S.F ? 'violet' : 'green', Math.sin(Math.PI * f)));
        }
        if (S.F) return;                                                    // the rollout belongs to the full flow
        const q = pt(p.gp, t);
        ctx.lineCap = ctx.lineJoin = 'round';
        run(ctx, p.gp, 0, Math.floor(clamp(t, 0, p.T - 1)) + 1, fx, fy); ctx.lineTo(fx(q[0]), fy(q[1])); ctx.strokeStyle = U.col('bg'); ctx.lineWidth = 5.6; ctx.stroke(); ctx.strokeStyle = U.col('green-ink'); ctx.lineWidth = 2.6; ctx.stroke();
        dot(ctx, fx(q[0]), fy(q[1]), 6, U.col('green-ink'), 3.6);
      }
    },
    inp: {
      area(ctx, p, w, h, x) {
        const X1 = j => (j + 0.5) / p.T * w, Y = v => h - 1 - v / p.dMax * (h - 26), D1 = p.d.drive, m = Math.floor(x);
        ctx.beginPath(); ctx.moveTo(X1(0), h - 1); for (let j = 0; j <= m; j++) ctx.lineTo(X1(j), Y(D1[j])); if (m < p.T - 1) ctx.lineTo(X1(x), Y(lerp(D1[m], D1[m + 1], x - m))); ctx.lineTo(X1(x), h - 1); ctx.closePath();
      },
      still(ctx, w, h, p) {
        this.area(ctx, p, w, h, p.T - 1); ctx.fillStyle = U.col('orange', 0.24); ctx.fill();
        ctx.fillStyle = U.col('line'); ctx.fillRect(0, h - 1.4, w, 1.4);
        const at = {}; for (const [t, , s] of p.d.pulses) (at[t] = at[t] || []).push(s);
        ctx.fillStyle = U.col('ink');
        for (const t in at) at[t].forEach((s, i) => { const x = (+t + 0.5) / p.T * w, y = 10 + (i - (at[t].length - 1) / 2) * 9; ctx.beginPath(); ctx.moveTo(x, y - 4.2 * s); ctx.lineTo(x + 4.2, y + 3.2 * s); ctx.lineTo(x - 4.2, y + 3.2 * s); ctx.fill(); });
      },
      live(ctx, w, h, p, t) {
        const x = clamp(t, 0, p.T - 1);
        this.area(ctx, p, w, h, x); ctx.fillStyle = U.col('orange', 0.94); ctx.fill();
        upright(ctx, (x + 0.5) / p.T * w, 22, h + 6, U.col('orange-ink', 0.85));
      }
    },
    /* six neurons: recorded counts in gray, the rates of the rollout in green */
    lik: {
      lane(p, w, h, i) {
        const r = p.six[i], k = h / 6, all = p.d.T + p.d.F; let m = 0; for (let t = 0; t < p.T; t++) m = Math.max(m, p.y[r * all + t]);
        return [j => (j + 0.5) / p.T * w, v => (i + 1) * k - 2 - Math.min(1, v / (m * 0.86)) * (k - 9), t => p.y[r * all + t], t => Math.exp(p.ll[r * p.T + t] * 10)];
      },
      still(ctx, w, h, p) {
        const bw = w / p.T * 0.74;
        p.six.forEach((_, i) => {
          const [fx, fy, c, l] = this.lane(p, w, h, i), y0 = fy(0);
          ctx.fillStyle = U.col('ink3', 0.34); for (let t = 0; t < p.T; t++) { const v = c(t); if (v) ctx.fillRect(fx(t) - bw / 2, fy(v), bw, y0 - fy(v)); }
          ctx.fillStyle = U.col('line'); ctx.fillRect(0, y0, w, 1);
          poly(ctx, p.T, fx, t => fy(l(t))); ctx.strokeStyle = U.col('green', 0.3); ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
        });
      },
      live(ctx, w, h, p, t) {
        const x = clamp(t, 0, p.T - 1), m = Math.floor(x), bw = w / p.T * 0.74;
        ctx.lineJoin = 'round';
        p.six.forEach((_, i) => {
          const [fx, fy, c, l] = this.lane(p, w, h, i), y0 = fy(0);
          ctx.fillStyle = U.col('ink2', 0.42); for (let j = 0; j <= m; j++) { const v = c(j); if (v) ctx.fillRect(fx(j) - bw / 2, fy(v), bw, y0 - fy(v)); }
          poly(ctx, m + 1, fx, j => fy(l(j))); const e = m < p.T - 1 ? lerp(l(m), l(m + 1), x - m) : l(m); ctx.lineTo(fx(x), fy(e));
          ctx.strokeStyle = U.col('bg'); ctx.lineWidth = 5.4; ctx.stroke(); ctx.strokeStyle = U.col('green'); ctx.lineWidth = 2.8; ctx.stroke();
        });
        upright(ctx, (x + 0.5) / p.T * w, -6, h + 6, U.col('green-ink', 0.7));
      }
    }
  };

  /* ================================================================ words */
  const RB = X.reach.d, FB = X.flip.d, neuron = RB.nHi + RB.follow, hz = v => (Math.exp(v * 10) / RB.bin * 1000).toFixed(1);
  const bits = t => { const b = FB.bits[clamp(Math.round(t), 0, X.flip.T - 1)]; return '<span class="bits">' + [4, 2, 1].map(k => '<i' + (b & k ? ' class="on"' : '') + '></i>').join('') + '</span>'; };
  const count = t => { let s = 0; for (let r = 0; r < RB.nHi; r++) s += X.reach.y[r * X.reach.S + t]; return s; };
  const post = '<i>z</i>' + ss('post', '<i>t</i>') + ' = <i>z</i>' + ss('ev', '<i>t</i>') + ' + ' + nb('sigmoid(<i>a</i>' + ss('r', '<i>t</i>') + ' − <i>a</i>' + ss('ev', '<i>t</i>') + ')') + ' ⊙ ' + nb('(<i>z</i>' + ss('r', '<i>t</i>') + ' − <i>z</i>' + ss('ev', '<i>t</i>') + ')');
  /* title, formula, text, a value that follows the time */
  const TXT = {
    y: ['Spikes', '', 'Area 2 of somatosensory cortex during a reach: 65 neurons in 20 ms bins. The model reads the 49 held-in neurons. The gray spikes, of 16 held-out neurons and of the last 200 ms, stay hidden from it.', t => (t < RB.T ? count(Math.floor(t)) + ' spikes in this bin' : 'forecast, nothing to read')],
    pi: ['Retrieval prior', PART.pi[1], 'A library holds the average activity of 16 conditions, reaches and bumps in eight directions, at five time shifts. The held-in spikes weigh its entries, and what they retrieve becomes a Gaussian for every state.', () => Math.max(...RB.pi).toFixed(2) + ' of the weight on reaches to 135°'],
    enc: ['Evidence encoder', PART.enc[1], 'A bidirectional GRU reads the held-in spikes from both ends. Its features, sorted by the time of their peak, give a second Gaussian for every state. At each moment the upper half knows the past, the lower half the future.'],
    prod: ['Product of experts', post, 'The two Gaussians are multiplied. In each of the 32 latent dimensions the state is their mean, weighted by precision.', t => 'weight of the prior ' + RB.pw[clamp(Math.floor(t), 0, RB.T - 1)].toFixed(2)],
    z: ['Latent path', '<i>z</i><sub><i>t</i>+1</sub> ≈ <i>F</i><sub>pred</sub>(<i>z<sub>t</sub></i>)', 'The state is 32 numbers per bin, drawn in their first two principal components among the paths of other validation trials. The dotted end is the forecast, run on from the last state by the backbone’s own flow.', t => (t < RB.T ? 'observed' : 'forecast')],
    dec: ['Decoder', PART.lam[1], 'One small network turns each state into the log-rates of all neurons. The generative head uses the same decoder, frozen.'],
    lam: ['Rates before the readout', PART.lam[1], 'One line per neuron, darker and wider for higher rates. The dark thread follows a single held-out neuron through the memory.', t => 'dark thread ' + hz(tap(X.reach.ll, X.reach.S, neuron, t)) + ' spikes/s'],
    mem: ['Episodic memory', 'log <i>λ</i><sup>mem</sup> = log ' + hat('<i>λ</i>') + ' ' + nb('+ <i>g</i><sub>1</sub> log(<i>m<sup>Y</sup></i>/<i>m<sup>P</sup></i>)') + ' ' + nb('+ <i>g</i><sub>2</sub> log(<i>m<sup>P</sup></i>/' + hat('<i>λ</i>') + ')'), 'Each dot is one of 8,160 training bins. The rates of this moment look up bins with similar rates, and the errors that were made there correct the 16 held-out neurons here.', t => (t < RB.T ? 'one held-out neuron: ' + hz(tap(X.reach.ll, X.reach.S, neuron, t)) + ' → ' + hz(tap(X.reach.lm, RB.T, RB.follow, t)) + ' spikes/s' : 'not used in the forecast')],
    lib: ['Condition library', '', 'The averages that the prior retrieved, read a second time, now as rates for all 65 neurons.'],
    fus: ['Library fusion', PART.fus[1], 'Rates and library are averaged in the logarithm. The bar shows the weight of the library in violet: 0.8 for held-in neurons, 0 for held-out ones and 0.2 in the forecast.', t => M('w') + ' = ' + (t < RB.T ? '0.8 | 0' : '0.2')],
    out: ['Predicted rates', '', 'One rate for every neuron in every bin. The black ticks are the spikes that stayed hidden: the 16 held-out neurons all along, then all 65 in the forecast.', () => RB.gain.toFixed(3) + ' bits per held-out spike'],
    sg: ['Stop-gradient', '', 'States and features pass from left to right, gradients do not pass back. Training the head cannot change the backbone, the readout or a single prediction.'],
    G: ['Dynamics', PART.G[1], 'The backbone’s flow plus a small residual network. Left to run without input, it takes states from all over the space to eight points, one for each pattern of three bits.', () => 'keeps 8 of 8 patterns'],
    G0: ['Without the residual', '<i>F</i><sub>pred</sub>(<i>z</i>)', 'The backbone’s own flow, from the same states. Without input they end in five points, so three of the eight patterns are lost. The residual, trained behind the stop-gradient, brings them back.', () => 'keeps 5 of 8 patterns'],
    inp: ['Inputs', '<i>û<sub>t</sub></i> = <i>W</i> [<i>h<sub>t</sub></i> − <i>h</i><sub><i>t</i>−1</sub>, <i>y<sub>t</sub></i> − ' + hat('<i>λ</i>') + '<sub><i>t</i></sub>]', 'A linear map with no bias term reads eight channels from changes in the encoder’s features and from spikes that the backbone did not expect. Orange is the size of the drive, triangles are the true pulses.', t => '|' + M('B') + M('û') + '| = ' + FB.drive[clamp(Math.floor(t), 0, 97)].toFixed(2)],
    plus: ['Rollout', PART.plus[1], 'Flow plus input, step after step. From one posterior state the head runs alone for 98 bins, and every new state goes back into the flow.', t => 'step ' + (clamp(Math.floor(t), 0, 97) + 1) + ' of 98'],
    dec2: ['Decoder', 'log <i>λ<sub>t</sub></i> = <i>D</i>(<i>z<sub>t</sub></i>)', 'The same decoder as in the readout, frozen. It turns every state of the rollout into the rates of all 60 neurons.'],
    lik: ['Poisson likelihood', '−log <i>p</i>(<i>y</i>) = Σ (<i>λ</i> − <i>y</i> log <i>λ</i>) + const', 'Six of the 60 neurons: recorded counts in gray, the rates of the rollout in green. The likelihood of the counts under these rates trains the flow and the inputs, and nothing else.'],
    /* what the generative head reads, on the flip-flop */
    enc3: ['Features', '<i>h</i> = BiGRU(<i>y</i>)', 'The encoder of a second model, trained on 60 simulated neurons. Its features change when a pulse arrives and hold in between, so their differences tell when an input came.'],
    z3: ['Latent path', '', 'Seen from this side, the states of the flip-flop form a cube. Its eight corners are the eight patterns of three bits, and each pulse carries the path along an edge to another corner.', t => 'bits ' + bits(t)]
  };
  const plain = s => s.replace(/<br>/g, ' ').replace(/<[^>]+>/g, '');
  const HEAD = [['Shared backbone', 'violet'], ['Prediction', 'blue'], ['Identification', 'green']];
  /* the line under a region: in the overview, with the gate closed, with the gate open */
  const SUB = [['trained once', 'unchanged', 'moved by the head’s gradients'], ['leaves the dynamics unchanged', 'identical to the last bit', 'co-bps falls in all 8 runs'], ['leaves every prediction unchanged', 'keeps 6 to 8 of 8 patterns', 'keeps 1 to 4 of 8 patterns']];
  const SUBN = [['', 'unchanged', 'moved by the head'], ['', 'identical bits', 'co-bps falls'], ['', 'keeps 6 to 8 of 8', 'keeps 1 to 4 of 8']];

  /* ================================================================ state */
  const S = { v: 0, tv: 9, mov: false, s: 0, fade: 1, play: !U.RM, sel: null, open: false, op: 0, F: 0, vis: false, go: U.RM, out: false, rev: U.RM ? 1e5 : -160, demo: U.RM ? 3 : 0, at: 0 };
  let L = null, GL = null, geo = true, raf = 0, last = 0, shown = 0, dressed = -1;
  const DUR = 9.6, DRAIN = 1.2;                                             // seconds for a trial; the light runs out until DRAIN trials
  const WHO = id => (HOME[id] === 2 || (S.v === 3 && (id === 'z' || id === 'enc')) ? 'flip' : 'reach');

  /* every number of a view moves on a critically damped spring, so a change of view can be turned around at any point */
  const IM = {}, OF = IDS.length * 4, NF = RF.length, NV = OF + NR * NF, NM = IDS.length;
  IDS.forEach((id, i) => { IM[id] = i; });
  const cur = new Float64Array(NV), vel = new Float64Array(NV), aim = new Float64Array(NV), al = new Float64Array(NM + NR), to = new Float64Array(NM + NR), dm = new Float64Array(NM + NR).fill(1), dt1 = new Float64Array(NM + NR).fill(1), pk = new Float64Array(NR), pt1 = new Float64Array(NR);
  function aimAt(V) {
    IDS.forEach((id, i) => { const q = V.m[id]; for (let j = 0; j < 4; j++) aim[i * 4 + j] = q[j]; to[i] = q[4]; });
    RID.forEach((g, i) => { const q = { ...RDEF, ...V.r[g] }; if (q.w0 === undefined) q.w0 = q.w; if (q.w1 === undefined) q.w1 = q.w; RF.forEach((f, j) => { aim[OF + i * NF + j] = q[f]; }); to[NM + i] = V.r[g] ? 1 : 0; });
  }
  const half = (i, ax) => { const z = SZ[IDS[i]]; return z ? (z[ax] * cur[i * 4 + 2] / 2 + (IDS[i] === 'fus' ? 0 : 3)) * cur[i * 4 + 3] : 0; };
  const BACK = [['pd'], ['gp', 'pd', 'plus'], ['ip', 'pd', 'plus'], ['zg', 'gp', 'G'], ['hu', 'ip', 'inp'], ['pz', 'zg', 'z'], ['pp', 'pz', 'prod'], ['hp', 'pz', 'prod'], ['yp', 'pp', 'pi'], ['yh', 'hp', 'enc']];
  function relay() {
    for (let k = 0; k < NR; k++) {
      const [A, B, sd] = RIB[RID[k]], o = OF + k * NF, q = k * 12, a = al[NM + k] * dm[NM + k];
      if (a < 0.004) { GU[q] = 0; continue; }
      const i = IM[A], j = IM[B], [w, w0, w1, c0, c1, f0, f1, e0, e1, r, pos, thin, up, left] = cur.subarray(o, o + NF), way = L.sd[RID[k]] || sd;
      let x0 = cur[i * 4], y0 = cur[i * 4 + 1], x1 = cur[j * 4], y1 = cur[j * 4 + 1], P;
      const l0 = (RR + 2) * (1 - cur[i * 4 + 3]), l1 = (RR + 2) * (1 - cur[j * 4 + 3]);
      if (RID[k] === 'lo') {
        x1 -= half(j, 0);
        const yT = y1 - half(j, 1) - up, xL = x1 - left, R = Math.max(1, Math.min(r, (y0 - yT) * 0.45, left * 0.9)), t = -Math.PI / 2;
        P = pieces([[y0 - yT - R], [0, t, R], [x0 - xL - 2 * R], [0, t, R], [y1 - yT - 2 * R], [0, t, R], [left - R]], x0, y0, t);
      } else {
        if (way[0] === 'R') { x0 += half(i, 0); y0 += c0; } else { y0 += half(i, 1); x0 += c0; }
        if (way[1] === 'L') { x1 -= half(j, 0); y1 += c1; } else { y1 += (way[1] === 'T' ? -1 : 1) * half(j, 1); x1 += c1; }
        P = way === 'RB' ? turnUp(x0, y0, x1, y1, r) : way === 'BL' ? turnIn(x0, y0, x1, y1, r) : bend(x0, y0, x1, y1, way === 'RL' ? 0 : Math.PI / 2, r, pos, l0, l1);
      }
      const len = lay(P, f0, f1, e0, e1, k), who = FLIP.has(RID[k]);
      GU[q] = len ? a : 0; GU[q + 1] = 1; GU[q + 2] = pk[k]; GU[q + 3] = thin; GU[q + 4] = w0; GU[q + 5] = w; GU[q + 6] = w1;
      GU[q + 8] = len / (who ? 14 : 26); GU[q + 9] = RID[k] === 'zg' || RID[k] === 'hu' ? clamp(1 - (x1 - cur[IM.sg * 4]) / (len || 1)) : 0; GU[q + 10] = PAL.indexOf(RIB[RID[k]][3]); GU[q + 11] = PAL.indexOf(RIB[RID[k]][4]);
      GL2[2 * k + 1] = len;
    }
    /* the way of the gradients: from the likelihood back through the sum, the flow and the inputs, and on into the backbone */
    const across = id => { const i = IM[id] * 4; return lerp(2 * RR, SZ[id] ? SZ[id][0] * cur[i + 2] : 2 * RR, clamp(cur[i + 3])); };
    for (const [g, from, by] of BACK) { const k = RID.indexOf(g), f = RID.indexOf(from); GL2[2 * k] = from ? GL2[2 * f] + GL2[2 * f + 1] + across(by) : 0; }
  }

  /* ================================================================ the figure's parts in the page */
  const B = 12, R0 = 17;                                                    // canvases reach this far beyond their picture; a ring as it is drawn
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
  box.textContent = '';
  const cvP = mk('canvas', 'wv-t'), cvT = mk('canvas', 'wv-t');
  cvT.setAttribute('aria-hidden', 'true'); cvP.setAttribute('aria-hidden', 'true');
  box.append(cvP, cvT);
  const wall = U.svg('svg', { class: 'wv-w', 'aria-hidden': 'true' }, box), bar = U.svg('path', { class: 'wv-bar1' }, wall);
  const P = {}, LINE = { '×': 'M-6.2-6.2 6.2 6.2M6.2-6.2-6.2 6.2', '+': 'M-7.6 0H7.6M0-7.6V7.6' };
  for (const id of IDS) {
    const [name, , sign, col] = PART[id], e = mk('button', 'wp'), z = id === 'sg' ? [30, 100] : SZ[id], q = P[id] = { e, z, who: '', next: '', mix: 1, res: 0 };
    e.type = 'button'; e.setAttribute('aria-label', plain(name) + '. ' + plain(TXT[id][2])); e.style.setProperty('--c', 'var(--' + col + ')');
    if (z) { q.w = mk('span', 'wp-w'); q.w.style.width = z[0] + 'px'; q.w.style.height = z[1] + 'px'; if (id !== 'sg') { q.a = mk('canvas'); q.b = mk('canvas'); for (const c of [q.a, q.b]) { c.style.left = c.style.top = -B + 'px'; c.style.width = z[0] + 2 * B + 'px'; c.style.height = z[1] + 2 * B + 'px'; } q.w.append(q.a, q.b); } e.append(q.w); }
    if (sign) {
      const R = R0 + 6, g = q.g = U.svg('svg', { class: 'wp-r', viewBox: [-R, -R, 2 * R, 2 * R].join(' '), width: 2 * R, height: 2 * R, 'aria-hidden': 'true' }, e);
      U.svg('circle', { r: R0 + 3.4, class: 'halo' }, g); U.svg('circle', { r: R0, class: 'ring' }, g);
      if (LINE[sign]) U.svg('path', { d: LINE[sign], class: 'op' }, g); else { const t = U.svg('text', { class: 'op', y: /[πw]/.test(sign) ? 5.4 : 6.8 }, g); t.textContent = sign; }
    }
    q.l = mk('span', 'wp-l', '<span class="n"></span><span class="f">' + PART[id][1] + '</span>'); q.n = q.l.firstChild; e.append(q.l);
    box.append(e);
  }
  const heads = HEAD.map(([t, c]) => { const e = mk('p', 'wv-h', '<b>' + t + '</b><span></span>'); e.style.setProperty('--c', 'var(--' + c + ')'); box.append(e); return e; });
  const nHid = mk('span', 'wv-n', 'gray: hidden from the model'), nWall = mk('span', 'wv-n', 'values pass,<br>gradients do not');
  const res = mk('label', 'sw wv-res'); res.innerHTML = '<input type="checkbox" checked><span>residual</span>';
  box.append(nHid, nWall, res);

  /* paint: the resolution follows the scale of the view */
  function sheet(c, z, r) {
    const W = Math.round((z[0] + 2 * B) * r), H = Math.round((z[1] + 2 * B) * r), ctx = c.getContext('2d');
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    RS = r; ctx.setTransform(r, 0, 0, r, 0, 0); ctx.clearRect(0, 0, z[0] + 2 * B, z[1] + 2 * B); ctx.translate(B, B);
    return ctx;
  }
  function still(id) { const q = P[id], k = K[id]; if (!q.a || !q.res) return; const ctx = sheet(q.a, q.z, q.res); if (k.still) k.still(ctx, q.z[0], q.z[1], X[q.who]); }
  function live(id, now) { const q = P[id], k = K[id], p = X[q.who]; if (k.live) k.live(sheet(q.b, q.z, q.res), q.z[0], q.z[1], p, Math.min(S.s, 1) * (p.S - 1), now); }
  /* bring a picture to the trial and the resolution that a view needs */
  function ready(id, s) { const q = P[id], r = Math.max(0.2, ratio() * s); if (Math.abs(q.res - r) > 0.004 || q.who !== q.next) { q.res = r; q.who = q.next; still(id); q.dirty = true; } }

  /* the pictures of all views are painted ahead in idle moments, so that no change of view has to wait for them */
  let todo = [], idle = 0;
  const soon = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 1500 }) : f => setTimeout(f, 60);
  function warm() {
    todo = [];
    L.V.forEach((V, v) => { for (const id of IDS) if (SZ[id] && K[id].warm && V.m[id][4] && V.m[id][3] > 0.02) todo.push([id, HOME[id] === 2 || (v === 3 && id === 'enc') ? 'flip' : 'reach', Math.max(0.2, ratio() * V.m[id][2])]); });
    if (!idle && S.vis) idle = soon(chore);
  }
  function chore() {
    idle = 0;
    if (!S.vis || !todo.length) return;
    if (!S.mov) { const [id, who, r] = todo.shift(), keepRS = RS; RS = r; K[id].warm(X[who], ...SZ[id]); RS = keepRS; }
    idle = soon(chore);
  }

  const SIDE = {
    T: (x, y, hw, hh) => [x - hw, y - hh - 9, 'translateY(-100%)', 'left'], Q: (x, y, hw, hh) => [x + hw, y - hh - 9, 'translate(-100%,-100%)', 'right'], A: (x, y, hw, hh) => [x, y - Math.max(hh, RR) - 9, 'translate(-50%,-100%)', 'center'], U: (x, y, hw, hh) => [x, y + Math.max(hh, RR) + 9, 'translateX(-50%)', 'center'],
    L: (x, y, hw) => [x - hw - 14, y, 'translate(-100%,-50%)', 'right'], W: (x, y) => [x - 12, y, 'translate(-100%,-50%)', 'right'], X: (x, y) => [x + 14, y, 'translateY(-50%)', 'left']
  };
  /* positions on the screen, from the present numbers */
  function pose() {
    const dress = L.V[Math.max(0, dressed)];
    IDS.forEach((id, i) => {
      const q = P[id], a = al[i] * dm[i], x = cur[i * 4], y = cur[i * 4 + 1], s = cur[i * 4 + 2], o = cur[i * 4 + 3], on = a > 0.004, z = q.z;
      if (q.on !== on) { q.on = on; q.e.style.display = on ? '' : 'none'; }
      if (!on) return;
      const ring = !q.w || (id !== 'sg' && o < 0.02), v = ring ? al[i] : a, d = ring && dm[i] < 0.995 ? dm[i].toFixed(3) : '';
      q.e.style.opacity = v > 0.995 ? '' : v.toFixed(3);
      if (q.d !== d) { q.d = d; if (d) q.e.style.setProperty('--d', d); else q.e.style.removeProperty('--d'); }
      if (id === 'sg') { q.w.style.transform = 'translate(' + (x - 15).toFixed(2) + 'px,' + (y - s / 2).toFixed(2) + 'px) scaleY(' + (s / 100).toFixed(4) + ')'; }
      else if (q.w) {
        const full = Math.hypot(z[0], z[1]) * s / 2 + 2, rr = lerp(RR, full, Math.pow(clamp(o), 1.5));
        q.w.style.transform = 'translate(' + (x - z[0] * s / 2).toFixed(2) + 'px,' + (y - z[1] * s / 2).toFixed(2) + 'px) scale(' + s.toFixed(4) + ')';
        q.w.style.visibility = o < 0.02 ? 'hidden' : '';
        q.w.style.clipPath = o > 0.99 ? '' : 'circle(' + (rr / s).toFixed(1) + 'px)';
        q.seen = o >= 0.02;
        if (q.g) { q.g.style.transform = 'translate(' + (x - R0 - 6).toFixed(2) + 'px,' + (y - R0 - 6).toFixed(2) + 'px) scale(' + (rr / R0).toFixed(3) + ')'; q.g.style.opacity = clamp(1 - o * 1.5).toFixed(3); q.g.style.visibility = o > 0.68 ? 'hidden' : ''; }
      } else q.g.style.transform = 'translate(' + (x - R0 - 6).toFixed(2) + 'px,' + (y - R0 - 6).toFixed(2) + 'px) scale(' + (RR / R0).toFixed(3) + ')';
      const l = dress.l[id];
      if (l) { const hw = z && id !== 'sg' ? z[0] * s / 2 * o : 0, hh = z && id !== 'sg' ? z[1] * s / 2 * o : 0, [lx, ly, tr] = SIDE[l[0]](x, y, hw, hh); q.l.style.transform = 'translate(' + (lx + (l[2] || 0)).toFixed(1) + 'px,' + (ly + (l[3] || 0)).toFixed(1) + 'px) ' + tr; }
    });
    /* the wall opens where the two bundles cross it */
    const i = IM.sg * 4, x = cur[i], y0 = cur[i + 1] - cur[i + 2] / 2, y1 = cur[i + 1] + cur[i + 2] / 2, g = S.op * 17, a = cur[IM.G * 4 + 1], b = cur[IM.inp * 4 + 1];
    wall.style.opacity = (al[IM.sg] * dm[IM.sg]).toFixed(3);
    bar.setAttribute('d', g < 0.5 ? `M${x} ${y0}V${y1}` : `M${x} ${Math.min(y0, a - g - 8)}V${a - g}M${x} ${a + g}V${b - g}M${x} ${b + g}V${Math.max(y1, b + g + 8)}`);
  }
  /* the words of a view: they leave when it changes and return when it has settled */
  function dress(v) {
    const V = L.V[v];
    dressed = v;
    for (const id of IDS) {
      const l = V.l[id], q = P[id], e = q.l;
      e.classList.toggle('no', !l);
      if (!l) continue;
      q.n.innerHTML = l[4] || PART[id][0]; e.classList.toggle('ff', !!l[1] && !!PART[id][1]); e.style.textAlign = SIDE[l[0]](0, 0, 0, 0)[3]; e.classList.toggle('two', !!V.two && (l[0] === 'U' || l[0] === 'A') && id !== 'inp');
    }
    heads.forEach((e, i) => { const h = V.h[i]; e.classList.toggle('no', !h); if (h) e.style.transform = 'translate(' + h[0].toFixed(1) + 'px,' + h[1].toFixed(1) + 'px)'; });
    const at = (e, x, y) => { e.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; }, m = V.m;
    nHid.classList.toggle('no', v !== 1 || !L.wide); at(nHid, 0, m.y[1] + SZ.y[1] * m.y[2] / 2 + 12);
    nWall.classList.toggle('no', v !== 3 || !L.wide); at(nWall, m.sg[0] + 14, (m.G[1] + m.inp[1]) / 2 - 20);
    res.classList.toggle('no', v !== 3); at(res, m.G[0] + SZ.G[0] * m.G[2] / 2 - (L.wide ? 104 : 92), m.G[1] + SZ.G[1] * m.G[2] / 2 + (L.wide ? 2 : 0));
    sub();
  }
  function sub() {
    const n = dressed === 4 ? (S.open ? 2 : 1) : 0, l = L.V[Math.max(0, dressed)].l.sg;
    if (l) P.sg.n.innerHTML = n !== 2 ? l[4] || PART.sg[0] : L.wide ? 'Stop-gradient<br><em>removed</em>' : '<em>Gate<br>open</em>';
    heads.forEach((e, i) => { e.lastChild.textContent = (L.wide ? SUB : SUBN)[i][n]; e.classList.toggle('hit', n === 2); });
  }

  /* ================================================================ a change of view */
  function view(v, now) {
    if (v === S.v && dressed >= 0 && !now) return;
    if (v !== S.v) S.sel = null;
    S.v = v; S.tv = 0; S.mov = true;
    aimAt(L.V[v]); box.classList.add('go'); box.dataset.v = v;
    for (const id of IDS) if (SZ[id]) { P[id].next = WHO(id); }
    if (v !== 4) { if (S.open) open(false); if (S.demo < 2) S.demo = S.at = 0; }
    chapters(); tell(); gradient();
    if (now || U.RM) { cur.set(aim); vel.fill(0); al.set(to); S.mov = false; settle(); }
    else for (const id of IDS) if (SZ[id] && to[IM[id]] && aim[IM[id] * 4 + 3] > 0.02) { const s = Math.max(cur[IM[id] * 4 + 2], aim[IM[id] * 4 + 2]); if (P[id].next === P[id].who || al[IM[id]] < 0.02 || cur[IM[id] * 4 + 3] < 0.05) ready(id, s); }
    geo = true; wake();
  }
  function settle() {
    for (const id of IDS) if (SZ[id] && to[IM[id]] && aim[IM[id] * 4 + 3] > 0.02) ready(id, aim[IM[id] * 4 + 2]);
    dress(S.v); box.classList.remove('go'); geo = true;
  }
  function gradient() {
    const g = S.v === 4;
    RID.forEach((r, i) => { pt1[i] = g && (['zg', 'hu', 'gp', 'ip', 'pd'].includes(r) || (S.open && ['yp', 'yh', 'pp', 'hp', 'pz'].includes(r))) ? 1 : 0; });
    fig.classList.toggle('open', S.open);
  }
  function open(on) { S.open = on; sgOff.checked = on; gradient(); sub(); evi.classList.toggle('on', on); wake(); }

  /* ================================================================ the reading: one text for every view, and one for the part under the pointer */
  const cards = $$('.wv-step'), part = $('#wvPart'), evi = $('#wvEvi'), sgOff = $('#sgOff'), chaps = $$('#wvCh button'), play = $('#lmPlay'), slide = $('#lmT'), ms = $('#lmMs');
  const CON = Object.fromEntries(IDS.map(id => [id, RID.filter(g => RIB[g][0] === id || RIB[g][1] === id)]));
  let said = null, val = null;
  function tell() {
    const s = S.sel, k = s && (s === 'G' && S.F ? 'G0' : S.v === 3 && TXT[s + '3'] ? s + '3' : s), t = k && TXT[k];
    cards.forEach((c, i) => c.classList.toggle('on', i === S.v));
    fig.classList.toggle('told', !!t);
    if (t && said !== k) {
      part.innerHTML = '<div><h3>' + t[0] + '</h3>' + (t[1] ? '<p class="lm-f">' + t[1] + '</p>' : '') + '<p class="lm-v" aria-hidden="true"></p></div><div><p>' + t[2] + '</p></div><button class="lm-c" type="button" aria-label="Close"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15"/></svg></button>';
      val = $('.lm-v', part); val._f = t[3]; val._w = SZ[s] || s === 'plus' || s === 'prod' ? (P[s].next || (HOME[s] === 2 ? 'flip' : 'reach')) : 'reach'; val._s = null;
    }
    said = k;
    const near = s && new Set(CON[s]);
    IDS.forEach((id, i) => { dt1[i] = !s || id === s ? 1 : 0.36; P[id].e.classList.toggle('sel', id === s); });
    RID.forEach((g, i) => { dt1[NM + i] = !s || near.has(g) ? 1 : 0.36; });
    wake();
  }
  const pick = id => { if (S.sel !== id) { S.sel = id; tell(); } };

  /* ================================================================ time */
  function setPlay(on) { S.play = on; play.classList.toggle('off', !on); play.setAttribute('aria-label', on ? 'Pause' : 'Play'); wake(); }
  function wake() { if (!raf && L) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000), far = L.W + 260, ez = r => 1 - Math.exp(-dt * r);
    last = now;
    let busy = S.play || (S.v === 4 && !U.RM);
    if (S.rev < far && S.go) { S.rev += dt * (far + 160) / 1.5; busy = true; }
    if (S.play && S.rev > 260) {
      if (S.s < DRAIN) S.s = Math.min(DRAIN, S.s + dt / DUR);
      else { S.fade -= dt / 0.45; if (S.fade <= 0) { S.fade = 1; S.s = 0; } }
    }
    /* on its first showing the gate opens once by itself and closes again, unless a reader takes the switch */
    if (S.v === 4 && S.demo < 2 && !S.mov) { S.at += dt; if (!S.demo && S.at > 2.6) { S.demo = 1; open(true); } else if (S.demo && S.at > 8.4) { S.demo = 2; open(false); } }
    /* springs, then what is shown and what is dimmed */
    if (S.mov) {
      S.tv += dt; busy = geo = true;
      const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n, k = 8;
      for (let j = 0; j < n; j++) for (let i = 0; i < NV; i++) { vel[i] += (k * k * (aim[i] - cur[i]) - 2 * k * vel[i]) * h; cur[i] += vel[i] * h; }
      if (S.tv > 0.62 && dressed !== S.v) dress(S.v);
      if (S.tv > 0.66) box.classList.remove('go');
      if (S.tv > 1.4) { cur.set(aim); vel.fill(0); S.mov = false; settle(); }
    }
    for (let i = 0; i < NM + NR; i++) {
      const up = to[i] > al[i], d = to[i] - al[i];
      if (d) { if (!up || S.tv > 0.2 || U.RM) { al[i] += d * ez(up ? 6.5 : 13); if (Math.abs(to[i] - al[i]) < 0.005) al[i] = to[i]; } busy = geo = true; }
      const e = dt1[i] - dm[i]; if (e) { dm[i] += e * (U.RM ? 1 : ez(11)); if (Math.abs(dt1[i] - dm[i]) < 0.005) dm[i] = dt1[i]; busy = geo = true; }
    }
    for (let i = 0; i < NR; i++) { const e = pt1[i] - pk[i]; if (e) { pk[i] += e * (U.RM ? 1 : ez(5)); if (Math.abs(pt1[i] - pk[i]) < 0.005) pk[i] = pt1[i]; busy = geo = true; } }
    { const e = (S.open ? 1 : 0) - S.op; if (e) { S.op += e * (U.RM ? 1 : ez(6)); if (Math.abs((S.open ? 1 : 0) - S.op) < 0.004) S.op = S.open ? 1 : 0; busy = geo = true; } }
    /* a picture that changes its trial does so behind a short fade */
    for (const id of ['z', 'enc']) { const q = P[id]; if (q.next !== q.who || q.mix < 1) { if (q.next !== q.who) { q.mix -= dt / 0.2; if (q.mix <= 0 || U.RM) { q.mix = 0; ready(id, Math.max(cur[IM[id] * 4 + 2], aim[IM[id] * 4 + 2])); } } else q.mix = Math.min(1, q.mix + dt / 0.34); q.w.style.opacity = q.mix; busy = true; } }
    const moved = geo;
    if (geo) { relay(); pose(); geo = false; }
    if (GL.ok) GL.draw(now / 1000, moved); else if (moved) drawPlain(cvP);
    if (!S.out) { reveal(); S.out = S.rev >= far; }
    for (const id of IDS) { const q = P[id]; if (q.on && q.seen && q.b && K[id].live) { q.b.style.opacity = S.fade < 1 ? S.fade.toFixed(3) : ''; live(id, now); } }
    if (now - shown > 90 || !busy) {
      shown = now;
      if (document.activeElement !== slide || S.play) slide.value = Math.round(Math.min(1, S.s) * 1000);
      const p = X[S.v === 3 ? 'flip' : 'reach'], t = Math.min(1, S.s) * (p.S - 1), m = S.v === 0 || S.v === 4 ? '' : Math.round(t) * p.d.bin + ' ms' + (p.S > p.T && t >= p.T ? ', forecast' : '');
      if (m !== ms._s) ms.textContent = ms._s = m;
      if (S.sel && val && val._f) { const v = val._f(Math.min(1, S.s) * (X[val._w].S - 1)); if (v !== val._s) { val._s = v; val.innerHTML = v; } }
    }
    if (S.vis && busy) raf = requestAnimationFrame(frame);
  }
  /* on its first showing the figure appears behind the first light */
  function reveal() {
    const e = i => clamp((S.rev - cur[i * 4]) / 70);
    IDS.forEach((id, i) => { const v = e(i); P[id].e.style.visibility = v > 0 ? '' : 'hidden'; if (v < 1) P[id].e.style.opacity = (v * al[i]).toFixed(3); else if (al[i] * dm[i] > 0.995) P[id].e.style.opacity = ''; });
    heads.forEach((h, i) => { const p = L.V[0].h[i]; if (p) h.style.opacity = S.rev > p[0] + 130 ? '' : 0; });
    wall.style.opacity = e(IM.sg) * al[IM.sg] * dm[IM.sg];
  }

  /* ================================================================ the ablation: patterns kept and co-bps, isolated against coupled */
  function ablation() {
    const a = $('#ablModes'), b = $('#ablCo');
    if (!a || !b || !D || !D.ablation) return;
    const A = D.ablation, H = Math.round(clamp((evi.clientHeight - 150) / 2, 96, 210)) || 132, say = (p, s, at, c, w) => { const t = U.svg('text', at, p); t.textContent = s; t.style.fill = c || 'var(--ink2)'; if (w) t.style.fontWeight = w; return t; };
    const size = e => { const W = Math.max(220, Math.round(e.getBoundingClientRect().width)); e.setAttribute('viewBox', '0 0 ' + W + ' ' + H); e.style.height = H + 'px'; e.textContent = ''; return W; };
    let W = size(a), X1 = i => 34 + i * (W - 48) / (A.modes.length - 1), Y = v => 36 + (8 - v) / 8 * (H - 46);
    say(a, 'Patterns kept, six paired fits', { x: 0, y: 14 }, 'var(--ink)', 580);
    for (const v of [0, 4, 8]) { U.svg('line', { x1: 20, y1: Y(v), x2: W, y2: Y(v), stroke: v ? 'var(--line2)' : 'var(--line)', 'stroke-width': 1 }, a); say(a, String(v), { x: 0, y: Y(v) + 5 }, 'var(--ink3)'); }
    A.modes.forEach(([p, q], i) => {
      const x = X1(i), g = U.svg('g', { class: 'cou' }, a);
      U.svg('line', { x1: x, y1: Y(p), x2: x, y2: Y(q), stroke: 'var(--pink)', 'stroke-width': 2, 'stroke-opacity': 0.6 }, g); U.svg('circle', { cx: x, cy: Y(q), r: 6, fill: 'var(--pink)' }, g);
      U.svg('circle', { cx: x, cy: Y(p), r: 6, fill: 'var(--green)', class: 'iso' }, a);
    });
    a.setAttribute('aria-label', 'Flip-flop patterns kept by the head, isolated and coupled, for six fits: ' + A.modes.map(m => m.join(' to ')).join(', ') + '.');
    W = size(b);
    const n = A.dco.length, lo = -0.0046; X1 = i => 62 + i * (W - 76) / (n - 1); Y = v => 40 + v / lo * (H - 50);
    say(b, 'Change in co-bps, eight paired runs', { x: 0, y: 14 }, 'var(--ink)', 580);
    for (const v of [0, -0.002, -0.004]) { U.svg('line', { x1: 48, y1: Y(v), x2: W, y2: Y(v), stroke: v ? 'var(--line2)' : 'var(--line)', 'stroke-width': 1 }, b); say(b, v ? '−' + Math.abs(v).toFixed(3) : '0', { x: 0, y: Y(v) + 5 }, 'var(--ink3)'); }
    A.dco.forEach((v, i) => { const g = U.svg('g', { class: 'cou' }, b); U.svg('line', { x1: X1(i), y1: Y(0), x2: X1(i), y2: Y(v), stroke: 'var(--pink)', 'stroke-width': 2, 'stroke-opacity': 0.6 }, g); U.svg('circle', { cx: X1(i), cy: Y(v), r: 6, fill: 'var(--pink)' }, g); U.svg('circle', { cx: X1(i), cy: Y(0), r: 6, fill: 'var(--green)', class: 'iso' }, b); });
    b.setAttribute('aria-label', 'Change in co-bps when the parts are coupled, for eight paired runs: between −0.0042 and −0.0013, a loss in every run.');
  }

  /* ================================================================ size, steps and scroll */
  const track = $('#wvTrack'), stage = $('#wvStage'), steps = cards;
  const narrow = () => innerWidth < 1000, short = matchMedia('(max-height:700px)');
  let mode = '', trackT = 0, stageH = 1, stepL = 1, tops = [], lock = -1, lockT = 0, pend = -1, pendT = 0;
  function place() {
    const W = Math.round(box.clientWidth), H = Math.round(box.clientHeight);
    if (W < 40 || H < 40) return;
    L = narrow() ? slim(W, H, mode === 'flat') : desk(W, H); fig.classList.toggle('low', !!L.low); fig.classList.toggle('bare', !!L.low && W < 1100);
    cvT.style.left = cvP.style.left = -L.m + 'px'; cvT.style.width = cvP.style.width = L.W + 2 * L.m + 'px';
    wall.setAttribute('viewBox', '0 0 ' + L.W + ' ' + L.H);
    if (!GL) GL = loom(cvT);
    stash.clear(); for (const id of IDS) P[id].res = 0;
    S.tv = 9; view(S.v, true); ablation(); warm();
  }
  /* the row of words is as high as its highest text at this width, so no text ever runs into the picture */
  let sized = '';
  function words() {
    const key = Math.round(fig.clientWidth) + mode + short.matches, tall = mode === 'tall';
    if (sized === key) return;
    sized = key;
    if (tall) { track.style.removeProperty('--say'); return; }
    const probe = part.cloneNode(false), h = []; probe.removeAttribute('id'); probe.style.cssText = 'visibility:hidden;transition:none;pointer-events:none'; part.parentNode.append(probe);
    for (const k in TXT) { const t = TXT[k]; probe.innerHTML = '<div><h3>' + t[0] + '</h3>' + (t[1] ? '<p class="lm-f">' + t[1] + '</p>' : '') + (t[3] ? '<p class="lm-v">0</p>' : '') + '</div><div><p>' + t[2] + '</p></div>'; h.push(probe.offsetHeight); }
    probe.remove();
    for (const s of cards) h.push(s.firstElementChild.offsetHeight);
    track.style.setProperty('--say', Math.min(230, Math.max(...h) + 8) + 'px');
  }
  function chapters() { chaps.forEach((b, i) => { b.setAttribute('aria-current', i === S.v ? 'step' : 'false'); }); }
  chaps.forEach((b, i) => b.addEventListener('click', () => {
    lock = i; lockT = performance.now(); view(i);
    if (mode === 'pin') scrollTo({ top: trackT - 62 + (i + 0.45) * stepL, behavior: U.RM ? 'auto' : 'smooth' });
    else if (mode === 'tall') scrollTo({ top: tops[i] - 62 - stageH - 18, behavior: U.RM ? 'auto' : 'smooth' });
  }));
  U.onMeasure(() => {
    const m = innerHeight < 600 && innerWidth > innerHeight ? 'flat' : narrow() ? 'tall' : 'pin';
    if (m !== mode) { mode = m; fig.dataset.mode = track.dataset.mode = m; L = null; }
    fig.classList.toggle('nar', narrow()); words();
    trackT = U.docY(track); stageH = stage.offsetHeight; stepL = Math.max(1, (track.offsetHeight - stageH) / 5); tops = steps.slice(0, 5).map(s => U.docY(s));
    if (!L || Math.abs(L.W - box.clientWidth) > 0.6 || Math.abs(L.H - box.clientHeight) > 0.6) place();
  });
  U.onScroll((y, vh) => {
    if (mode === 'flat' || !L) return;
    let k;
    if (mode === 'pin') k = clamp(Math.floor((y + 62 - trackT) / stepL), 0, 4);
    else { k = 0; const line = y + 62 + stageH + (vh - 62 - stageH) * 0.5; tops.forEach((t, i) => { if (t <= line) k = i; }); }
    if (lock >= 0) { if (k === lock || performance.now() - lockT > 1600) lock = -1; else return; }
    if (k === S.v) { pend = -1; clearTimeout(pendT); return; }
    if (k !== pend) { pend = k; clearTimeout(pendT); pendT = setTimeout(() => { if (pend === k) { pend = -1; view(k); } }, 80); }
  });

  /* ================================================================ controls */
  play.addEventListener('click', () => { if (!S.play && S.s >= 1) S.s = 0; setPlay(!S.play); });
  slide.addEventListener('input', () => { setPlay(false); S.s = slide.value / 1000; S.fade = 1; S.rev = 1e5; wake(); });
  let was = null, down = false;                                              // what a press found picked
  for (const id of IDS) {
    const e = P[id].e;
    e.addEventListener('pointerdown', () => { was = S.sel; down = true; });
    /* only a pointer that moves picks a part: a picture that slides under a resting pointer does not */
    e.addEventListener('pointermove', ev => { if (ev.pointerType === 'mouse' && (ev.movementX || ev.movementY)) pick(id); });
    e.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse' && S.sel === id) pick(null); });
    e.addEventListener('focus', () => { if (!down && e.matches(':focus-visible')) pick(id); });
    e.addEventListener('blur', () => { if (S.sel === id) pick(null); });
    e.addEventListener('click', () => { pick(down && was === id && !matchMedia('(hover:hover)').matches ? null : id); down = false; });
  }
  box.addEventListener('click', e => { if (e.target === box) pick(null); });
  part.addEventListener('click', e => { if (e.target.closest('.lm-c')) pick(null); });
  fig.addEventListener('keydown', e => { if (e.key === 'Escape') pick(null); });
  $('input', res).addEventListener('change', e => { S.F = e.target.checked ? 0 : 1; fig.classList.toggle('nores', !!S.F); still('G'); said = null; pick('G'); tell(); });
  sgOff.addEventListener('change', () => { S.demo = 3; open(sgOff.checked); });

  /* ================================================================ start */
  if (U.RM) S.s = 0.7;
  play.classList.toggle('off', !S.play);
  if (!S.play) play.setAttribute('aria-label', 'Play');
  new IntersectionObserver(es => { const e = es[es.length - 1]; S.vis = e.isIntersecting; if (e.intersectionRatio > 0.16) S.go = true; if (S.vis) { wake(); if (!idle && todo.length) idle = soon(chore); } }, { threshold: [0, 0.17, 0.4] }).observe(box);
  /* fonts or pixels are new: paint again without touching a change of view that is under way */
  U.onRedraw(() => {
    if (!L) return;
    sized = ''; words();
    if (Math.abs(L.W - box.clientWidth) > 0.6 || Math.abs(L.H - box.clientHeight) > 0.6) place();
    else { stash.clear(); IDS.forEach((id, i) => { const q = P[id]; if (!SZ[id] || !q.res) return; const r = q.res; q.res = 0; if (to[i] || al[i] > 0.02) { q.res = r; still(id); } }); ablation(); warm(); geo = true; }
    wake();
  });
  U.measure();
  window.DLD_LOOM_STATE = { S, wake, view, open, setPlay, pick, get L() { return L; }, P, cur, al, PT, GU, N, IDS, RID };
}
}
