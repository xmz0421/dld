{
'use strict';
/* DLD as one weave that reads like a sentence, told in five views: the whole model, its three parts, and the gate between them.
   Words are computations and stand on the threads, pictures are data, and every thread is one number that a trained model
   computed on one validation trial (loom.js, written by tools/export_loom.py). A reach in Area2_Bump runs through the backbone and
   the readout; a flip-flop trial runs through the head, because recordings have no true dynamics to compare it with.
   A view is a table of positions and widths. Between two views everything moves on springs, so a word opens into its parts
   and a bundle spreads into its threads. The threads are strips on one WebGL canvas (without WebGL: lines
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
  /* name, colour, sign of a plain operation, what it does in one line, formula */
  const PART = {
    y: ['Spikes', 'violet'],
    bb: ['Shared backbone', 'violet'],
    pi: ['Retrieval prior', 'violet', '', 'Which known condition do the spikes resemble?', '<i>π</i>(<i>c</i>, <i>s</i>) ∝ exp(<i>ℓ</i>(<i>c</i>, <i>s</i>) / <i>τ</i>)'],
    enc: ['Evidence encoder', 'violet', '', 'Reads the spikes forward and backward in time.', '<i>h</i> = BiGRU(<i>y</i>)'],
    prod: ['Product of experts', 'violet', '×'],
    z: ['Latent path ' + M('z'), 'violet'],
    ro: ['Retrieval readout', 'blue'],
    dec: ['Decoder', 'blue', '', '', 'log ' + hat('<i>λ</i>') + '<sub><i>t</i></sub> = <i>D</i>(<i>z<sub>t</sub></i>)'],
    lib: ['Library fusion', 'blue', '', 'Blends the held-in rates with the average of the retrieved conditions.', til('<i>λ</i>') + ' = <i>λ</i><sup>1−<i>w</i></sup> <i>L</i><sup><i>w</i></sup>'],
    mem: ['Episodic memory', 'blue', '', 'Corrects the held-out rates with errors made at similar moments.', nb('log <i>λ</i><sup>mem</sup> = log ' + hat('<i>λ</i>')) + ' ' + nb('+ <i>g</i><sub>1</sub> log(<i>m<sup>Y</sup></i>/<i>m<sup>P</sup></i>)') + ' ' + nb('+ <i>g</i><sub>2</sub> log(<i>m<sup>P</sup></i>/' + hat('<i>λ</i>') + ')')],
    out: ['Predicted rates', 'blue'],
    hid: ['Held-out rates', 'blue'],
    sg: ['Stop-gradient', 'ink'],
    gh: ['Generative head', 'green'],
    G: ['Dynamics ' + M('G'), 'green', '', 'Where the state goes by itself.', nb('<i>G</i>(<i>z</i>) = <i>F</i><sub>pred</sub>(<i>z</i>)') + ' <span class="rs">' + nb('+ <i>W</i><sub>2</sub> tanh(<i>W</i><sub>1</sub><i>z</i> + <i>b</i><sub>1</sub>) + <i>b</i><sub>2</sub>') + '</span>'],
    inp: ['Inputs ' + M('û'), 'orange', '', 'What pushes it from outside.', nb('<i>û<sub>t</sub></i> = <i>W</i> [<i>h<sub>t</sub></i> − <i>h</i><sub><i>t</i>−1</sub>, <i>y<sub>t</sub></i> − ' + hat('<i>λ</i>') + '<sub><i>t</i></sub>]')],
    plus: ['Rollout', 'green', '+', '', nb('<i>z</i><sub><i>t</i>+1</sub> = <i>G</i>(<i>z<sub>t</sub></i>) + <i>B</i><sub>head</sub><i>û<sub>t</sub></i>')],
    lik: ['Poisson likelihood', 'green']
  };
  const IDS = Object.keys(PART), BIG = ['bb', 'ro', 'gh'];
  /* sizes at scale 1 */
  const SIZES = { wide: { y: [250, 330], pi: [250, 220], enc: [250, 220], z: [260, 250], lib: [190, 200], mem: [204, 200], out: [240, 200], hid: [240, 66], G: [290, 290], inp: [290, 116], lik: [250, 300] } };
  SIZES.slim = { ...SIZES.wide, y: [200, 250], lib: [260, 200], mem: [230, 200], out: [260, 200], hid: [260, 66], lik: [300, 200] };
  let SZ = SIZES.wide;
  const GAP = 6;                                                            // between held-in and held-out rows
  let RR = 17;                                                              // radius of a sign

  /* ================================================================ views: positions in css px, for a box of W by H.
     m: part -> [x, y, scale, 0 closed to 1 picture, shown]; r: bundle -> its numbers; t: part -> its words (kind, place, alignment, texts) */
  const HOME = { y: 0, bb: 0, pi: 0, enc: 0, prod: 0, z: 0, ro: 1, dec: 1, lib: 1, mem: 1, out: 1, hid: 1, sg: 2, gh: 2, G: 2, inp: 2, plus: 2, lik: 2 };   // backbone, readout, head
  /* parts that a view does not show wait where they belong: inside the word that contains them, or beyond the edge */
  function wings(V, rest) {
    V.forEach((v, i) => { for (const id of IDS) if (!v.m[id]) { const [x, y] = rest(i, HOME[id], id); v.m[id] = [x, y, 0.3, 0, 0]; } });
    return V;
  }
  /* T: where the text of each view ends; F: type sizes; s: scale of the type */
  function desk(W, H, T, F, s) {
    RR = 19 * s; SZ = SIZES.wide;
    const x = v => v * W / 1184, V = [], w = (id, k) => SZ[id][0] * k, h = (id, k) => SZ[id][1] * k, capH = 10 + F.cap * 1.3, title = { k: 'big', x: 0, y: F.top + F.big * 0.55, one: true }, b = 24 * s, o = b / 2 + 4, r = 42 * s, a = { w: b, r };
    /* the space that a word needs under its threads: lines of text, lines of formula */
    const under = (d, f) => F.word * 0.56 + 5 + d * F.d * 1.38 + f * F.f * 1.34 + (f ? F.f * 0.34 : 0);
    /* a trunk and two branches. c: the word, the state, the gate, the words of the branches; scales of the first two pictures */
    const fork = (t0, c, last) => {
      const hp = Math.min(232 * s, (H - 44) / 2 - capH), free = H - 2 * (hp + capH), R1 = free * 0.24 + hp / 2, R2 = R1 + hp + capH + free * 0.44, sy = c[4] * s, sz = c[5] * s, C = Math.max((R1 + R2) / 2, t0 + 24 + h('y', sy) / 2), m = {}, t = {};
      const kO = hp / 272, kG = hp / SZ.G[1], xo = W - w('out', kO) / 2, bw = x(c[0]) + 60 * s;
      m.y = [w('y', sy) / 2, C, sy, 1, 1]; m.bb = [x(c[0]), C, 1, 0, 1]; m.pi = [bw, C - o, 0.3, 0, 0]; m.enc = [bw, C + o, 0.3, 0, 0]; m.prod = [bw, C, 0.3, 0, 0]; m.z = [x(c[1]), C, sz, 1, 1];
      m.ro = [x(c[3]), R1, 1, 0, 1]; m.gh = [x(c[3]), R2, 1, 0, 1]; m.sg = [x(c[2]), R2, b + 1.8 * F.big, 1, 1];
      for (const id of ['dec', 'lib', 'mem']) m[id] = [x(c[3]) + 60 * s, R1, 0.3, 0, 0];
      for (const id of ['inp', 'plus', 'lik']) m[id] = [x(c[3]) + 60 * s, R2, 0.3, 0, 0];
      const on = last ? 0 : 1;
      m.out = [xo, R1 - hp / 2 + h('out', kO) / 2, kO, on, on]; m.hid = [xo, R1 + hp / 2 - h('hid', kO) / 2, kO, on, on]; m.G = [W - w('G', kG) / 2, R2, kG, on, on];
      const cy = C + Math.max(h('y', sy), h('z', sz)) / 2 + 10;
      t.y = { k: 'cap', x: m.y[0], y: cy, a: 'c' }; t.z = { k: 'cap', x: m.z[0], y: cy, a: 'c' };
      t.bb = { k: 'big', x: m.bb[0], y: C, d: 0 }; t.ro = { k: 'big', x: m.ro[0], y: R1, d: 1 }; t.gh = { k: 'big', x: m.gh[0], y: R2, d: 2 };
      if (!last) { t.out = { k: 'cap', x: xo, y: R1 + hp / 2 + 10, a: 'c' }; t.G = { k: 'cap', x: m.G[0], y: R2 + hp / 2 + 10, a: 'c' }; t.sg = { k: 'wall', x: m.sg[0] - 14, y: R2 + m.sg[2] / 2 - F.wall * 0.6, a: 'r' }; }
      return { m, t, R1, R2, C, hp, r: { yp: { ...a, c0: -o }, yh: { ...a, c0: o }, pz: { w: 2 * b + 8, thin: 1 }, zd: { ...a, c0: -o, pos: 9 * s }, zg: { ...a, c0: o, pos: 9 * s }, up: { w: b, c1: R1 - m.out[1] } } };
    };
    /* two lanes, each a word with its picture; txt: what the words need below. Gives the lanes and the height of the pictures */
    const lanes = (t0, txt, max, apart, lead = 0) => {
      for (let hp = max * s; ; hp -= 3) {
        const p = Math.max(t0 + 14 + F.word * 0.6, hp / 2 + lead + 12), q = H - Math.max(hp / 2, txt) - 12;
        if (q - p >= hp + 22 || hp < 90) { const g = Math.min(q - p, hp + apart * s), c = (p + q) / 2; return [c - g / 2, c + g / 2, hp]; }
      }
    };
    V.push(fork(T[0], [192, 488, 691, 719, 0.61, 0.67]));
    /* the backbone: the spikes are read twice, and the two readings are multiplied */
    {
      const [R1, R2, hp] = lanes(T[1], under(2, 1), 218, 104), C = (R1 + R2) / 2, k = hp / 220, sy = Math.min(0.72 * s, (C - T[1] - 18) * 2 / 330), sz = 0.86 * s, m = {}, xt = x(299), xp = x(836) - w('pi', k) / 2, wt = xp - w('pi', k) / 2 - 24 - xt;
      m.bb = [0, title.y, 1, 0, 1];
      m.y = [w('y', sy) / 2, C, sy, 1, 1]; m.pi = [xp, R1, k, 1, 1]; m.enc = [xp, R2, k, 1, 1]; m.prod = [x(906), C, 1, 0, 1]; m.z = [W - w('z', sz) / 2, C, sz, 1, 1];
      V.push({ m, r: { yp: { ...a, c0: -o, pos: 10 * s }, yh: { ...a, c0: o, pos: 10 * s }, pp: { ...a, thin: 0 }, hp: a, pz: { w: b, thin: 0 } },
        t: { bb: title, y: { k: 'cap', x: m.y[0], y: C + h('y', sy) / 2 + 10, a: 'c' }, pi: { k: 'word', x: xt, y: R1, w: wt }, enc: { k: 'word', x: xt, y: R2, w: wt }, z: { k: 'cap', x: m.z[0], y: C + h('z', sz) / 2 + 10, a: 'c' } } });
    }
    /* the readout: neurons that the model reads take the upper lane, neurons that it never reads the lower one */
    {
      const [R1, R2, hp] = lanes(T[2], under(3, 1) + 12 * s, 204, 100), C = (R1 + R2) / 2, k = hp / 200, kO = k * 1.0, sz = 0.58 * s, m = {}, xt = x(420), xo = W - w('out', kO) / 2, xp = x(892) - w('lib', k) / 2, wt = xp - w('lib', k) / 2 - 18 - xt;
      m.ro = [0, title.y, 1, 0, 1];
      m.z = [w('z', sz) / 2, C, sz, 1, 1]; m.dec = [x(188) + 4.2 * F.word, C, 0.3, 0, 1]; m.lib = [xp, R1, k, 1, 1]; m.mem = [xp, R2, k * 0.96, 1, 1]; m.out = [xo, R1, kO, 1, 1]; m.hid = [xo, R2, kO, 1, 1];
      const u = 48 / 49 * h('out', kO), v = 15 / 16 * h('hid', kO);
      V.push({ m, r: { zd: { w: 2 * b + 8, thin: 1 }, dl: { ...a, c0: -o, pos: 17 * s }, lm: { ...a, c0: o, pos: 17 * s }, up: { w: u, thin: 1 }, mo: { w: v, thin: 1 } },
        t: { ro: title, z: { k: 'cap', x: m.z[0], y: C + h('z', sz) / 2 + 10, a: 'c' }, dec: { k: 'word', x: x(188), y: C, w: 190 * s, band: 2 * b + 8 }, lib: { k: 'word', x: xt, y: R1, w: wt }, mem: { k: 'word', x: xt, y: R2, w: wt, wf: W - xt, fy: hp * 0.48 + 8 }, out: { k: 'cap', x: xo, y: R1 + hp / 2 + 10, a: 'c', n: '49 held-in neurons' }, hid: { k: 'cap', x: xo, y: R2 + h('hid', kO) / 2 + 10, a: 'c', n: '16 held-out neurons' } } });
    }
    /* the head: where the state goes by itself, and what pushes it */
    {
      const up = Math.max(60 * s, F.word * 0.56 + 7 + F.f * 1.68), k0 = 0.94 * s, tx = under(2, 1), i0 = h('inp', k0), room = H - 24, need = kk => h('G', kk) + up + F.word * 0.6 + 44 * s + Math.max(h('inp', kk) / 2, 0) + Math.max(h('inp', kk) / 2, tx);
      let k = k0; while (need(k) > room && k > 0.4) k -= 0.01;
      const extra = Math.max(0, room - need(k)), hG = h('G', k), R1 = 12 + extra * 0.42 + F.word * 0.6 + up + hG / 2, R2 = R1 + hG / 2 + 44 * s + h('inp', k) / 2 + extra * 0.16, m = {}, xt = x(226), xp = x(806) - w('G', k) / 2, wt = xp - w('G', k) / 2 - 20 - xt, xw = x(184), kL = Math.min(0.94 * s, hG / 300 + 0.02), xl = W - w('lik', kL) / 2;
      m.gh = [0, title.y, 1, 0, 1];
      m.z = [0, R1, 0.3, 0, 1]; m.enc = [0, R2, 0.3, 0, 1]; m.sg = [xw, (R1 + R2) / 2, R2 - R1 + 2 * (o + 24 * s), 1, 1]; m.G = [xp, R1, k, 1, 1]; m.inp = [xp, R2, k, 1, 1]; m.plus = [x(882), R1, 1, 0, 1]; m.lik = [xl, R1, kL, 1, 1];
      V.push({ m, res: [xt, R1 + under(1, 2) + 8 * s], r: { zg: a, hu: a, gp: a, ip: { ...a, r: 44 * s }, lo: { ...a, up, left: 30 * s }, pd: a },
        t: { gh: title, z: { k: 'src', x: 0, y: R1, n: 'States ' + M('z') }, enc: { k: 'src', x: 0, y: R2, n: 'Features ' + M('h') }, sg: { k: 'wall', x: xw - 14, y: (R1 + R2) / 2, a: 'r' }, G: { k: 'word', x: xt, y: R1, w: wt }, inp: { k: 'word', x: xt, y: R2, w: wt }, plus: { k: 'word', x: xp - w('G', k) / 2 + 24 * s, y: R1 - hG / 2 - up, w: w('G', k) }, lik: { k: 'cap', x: xl, y: R1 + h('lik', kL) / 2 + 10, a: 'c' } } });
    }
    V.push(fork(T[4], [156, 444, 628, 655, 0.49, 0.56], true));
    /* the evidence of the last view */
    const e = V[4], cw = Math.min(292 * s, W - x(660) - 218 * s), he = Math.min(e.hp, 200 * s), E = { co: [W - cw, e.R1 - he / 2, cw, he], mo: [W - cw, e.R2 - he / 2, cw, he], sw: [e.m.sg[0] - 14, e.R2 + e.m.sg[2] / 2 - F.wall * 0.6] };
    V[4].r.up = { w: b, c1: 0 }; V[4].m.out[0] = V[4].m.G[0] = W - cw - 16; V[4].m.out[1] = e.R1;
    const words = [0, title.y];
    return { W, H, wide: true, m: 0, F, E, V: wings(V, (i, home) => (home === 0 ? [i === 3 ? -120 : -160, H * 0.5] : home === 1 ? (i === 1 ? [W + 160, H * 0.3] : [W * 0.72, -160]) : i === 1 ? [W + 160, H * 0.7] : [W * 0.72, H + 160]).concat(words)) };
  }
  /* narrow screens: the sentence wraps. The first line reads the spikes into the latent path, and the two branches hang below it */
  function slim(W, H, F, s) {
    RR = 14 * s; SZ = { ...SIZES.slim };
    const V = [], w = (id, k) => SZ[id][0] * k, h = (id, k) => SZ[id][1] * k, capH = 6 + F.cap * 1.3, cL = W * 0.25 - 3, cR = W * 0.75 + 3, col = W / 2 - 14 * s, b = 17 * s, o = b / 2 + 2.5 * s, a = { w: b, r: 22 * s }, E = {};
    const cap = (x, y, n) => ({ k: 'cap', x, y: y + 5, a: 'c', n }), word = (x, y, q) => ({ k: 'word', x, y, a: 'c', d: '', f: '', ...q }), src = (x, y, n) => ({ k: 'src', x, y, a: 'c', n }), yS = F.src * 0.62 + 3, ww = F.word * 0.62;
    const fork = last => {
      const m = {}, t = {}, two = F.big * 2.24, line = F.d * 1.34, room = 40 * s + F.wall * 1.35, bare = H - 2 * capH - room - two - 21 * s - 6, lines = bare - 5 - 2 * line > 172 * s ? 2 : 0, txt = lines ? 5 + lines * line : 0, rest = bare - txt;
      const h2 = Math.min(rest * 0.56, col), h1 = Math.min(rest - h2, 0.31 * W), free = rest - h1 - h2, gap = room + free * 0.45, g2 = 14 * s + free * 0.25, y0 = 3 + free * 0.1;
      const C = y0 + h1 / 2, ky = h1 / SZ.y[1], kz = h1 / SZ.z[1], xz = Math.min(W - Math.max(w('z', kz) / 2, 3.4 * F.cap), Math.max(cR, w('y', ky) + 5.9 * F.big + 56 * s + w('z', kz) / 2)), xw = (w('y', ky) + xz - w('z', kz) / 2) / 2, yb = y0 + h1 + capH, yw = yb + gap + two / 2, top = yb + gap + two + txt + 7 * s + g2, kO = Math.min(h2 / 272, col / SZ.out[0]), hO = 272 * kO, yp = top + h2 / 2, yg = yb + gap - 16 * s;
      m.y = [w('y', ky) / 2, C, ky, 1, 1]; m.bb = [xw, C, 1, 0, 1]; m.pi = [xw, C - o, 0.3, 0, 0]; m.enc = [xw, C + o, 0.3, 0, 0]; m.prod = [xw, C, 0.3, 0, 0]; m.z = [xz, C, kz, 1, 1];
      m.ro = [cL, yw, 1, 0, 1]; m.gh = [cR, yw, 1, 0, 1]; m.sg = [cR, yg, b + 1.7 * F.big, 1, 1];
      for (const id of ['dec', 'lib', 'mem']) m[id] = [cL, yw, 0.3, 0, 0];
      for (const id of ['inp', 'plus', 'lik']) m[id] = [cR, yw, 0.3, 0, 0];
      const on = last ? 0 : 1;
      m.out = [cL, on ? yp - hO / 2 + h('out', kO) / 2 : top - 2, kO, on, on]; m.hid = [cL, on ? yp + hO / 2 - h('hid', kO) / 2 : top - 2, kO, on, on]; m.G = [cR, on ? yp : top - 2, h2 / SZ.G[1], on, on];
      t.y = cap(m.y[0], y0 + h1); t.z = cap(xz, y0 + h1);
      const at = (x, y, i, wd) => ({ k: 'big', x, y, a: 'c', d: i && !lines ? undefined : i, w: wd });
      t.bb = at(xw, C, 0, 5.4 * F.big); t.ro = at(cL, yw, 1, col); t.gh = at(cR, yw, 2, col);
      if (last) { E.co = [cL - col / 2, top, col, h2]; E.mo = [cR - col / 2, top, col, h2]; E.sw = [cR, yg, m.sg[2] / 2 + 9 * s]; }
      else { t.out = cap(cL, yp + hO / 2); t.G = cap(cR, yp + h2 / 2); t.sg = { k: 'wall', x: cR - m.sg[2] / 2 - 9 * s, y: yg, a: 'r' }; }
      return { m, t, r: { yp: { ...a, c0: -o }, yh: { ...a, c0: o }, pz: { w: 2 * b + 5 * s, thin: 1 }, zd: { ...a, c0: -o, pos: 3 * s, s0: capH }, zg: { ...a, c0: o, pos: 3 * s, s0: capH }, up: a }, way: { zd: 'BT', zg: 'BT', up: 'BT' } };
    };
    V.push(fork());
    /* the backbone: the word of the spikes above, two readings side by side, and their product below */
    {
      const rest = H - (2 * yS + 44 * s + 2 * ww + 12 * s + 32 * s + 2 * RR + 14 * s + capH + 4), hp = Math.min(rest * 0.55, col * 0.88), hz = Math.min(rest - hp, 0.36 * W), free = rest - hp - hz, m = {}, k = hp / 220, kz = hz / SZ.z[1];
      const yW = 2 * yS + 44 * s + free * 0.35 + ww, top = yW + ww + 12 * s + free * 0.1, R = top + hp / 2, yX = top + hp + 32 * s + free * 0.2 + RR, yZ = yX + RR + 14 * s + free * 0.15 + hz / 2, x = W / 2;
      m.y = [x, yS, 0.3, 0, 1]; m.pi = [cL, R, k, 1, 1]; m.enc = [cR, R, k, 1, 1]; m.prod = [x, yX, 1, 0, 1]; m.z = [x, yZ, kz, 1, 1];
      V.push({ m, r: { yp: { ...a, c0: -o }, yh: { ...a, c0: o }, pp: a, hp: a, pz: a }, way: { yp: 'BT', yh: 'BT', pp: 'BL', hp: 'BR', pz: 'BT' }, t: { y: src(x, yS, 'Spikes ' + M('y')), pi: word(cL, yW), enc: word(cR, yW), z: cap(x, yZ + hz / 2) } });
    }
    /* the readout: neurons that the model reads on the left, neurons that it never reads on the right */
    {
      const rest = H - (2 * yS + 16 * s + 2 * ww + 44 * s + 2 * ww + 12 * s + 18 * s + capH + 4), k = Math.min(rest / 400, col / 260), hp = 200 * k, free = rest - 2 * hp, m = {}, x = W / 2;
      const yD = 2 * yS + 16 * s + free * 0.1 + ww, yW = yD + 2 * ww + 44 * s + free * 0.4, top = yW + ww + 12 * s + free * 0.15, t2 = top + hp + 18 * s + free * 0.2;
      m.z = [x, yS, 0.3, 0, 1]; m.dec = [x, yD, 0.3, 0, 1]; m.lib = [cL, top + hp / 2, k, 1, 1]; m.mem = [cR, top + hp / 2, k, 1, 1]; m.out = [cL, t2 + hp / 2, k, 1, 1]; m.hid = [cR, t2 + h('hid', k) / 2, k, 1, 1];
      V.push({ m, r: { zd: { w: 2 * b + 5 * s, thin: 1 }, dl: { ...a, c0: -o }, lm: { ...a, c0: o }, up: a, mo: a }, way: { zd: 'BT', dl: 'BT', lm: 'BT', up: 'BT', mo: 'BT' }, t: { z: src(x, yS, PART.z[0]), dec: word(x, yD), lib: word(cL, yW), mem: word(cR, yW), out: cap(cL, t2 + hp, '49 held-in neurons'), hid: cap(cR, t2 + h('hid', k), '16 held-out neurons') } });
    }
    /* the head: states and features pass the gate; flow and input meet, and the rollout goes back below the flow */
    {
      const yG = 2 * yS + 17 * s, yW = yG + 20 * s + ww, top = yW + ww + 11 * s, down = 28 * s, rest = H - top - down - F.word * 0.56 - 7 - capH - 4, wI = W * 0.44, hG = Math.min(rest * 0.63, W * 0.5), hL = Math.min(rest - hG, wI * 0.72), free = Math.max(0, rest - hG - hL), m = {};
      const ki = wI / 290, hi = 116 * ki, y1 = top + free * 0.15, R = y1 + hG / 2, yP = Math.max(R, y1 + hi + 14 * s + RR), yL = R + hG / 2 + down + free * 0.2, cG = Math.max(hG / 2, W * 0.24), cI = W - wI / 2;
      const yT = yL + F.word * 0.56 + 7 + free * 0.1, hl = Math.min(wI * 0.8, H - capH - 3 - yT), kl = wI / 300, own = H - yL > 88;
      SZ.lik = [300, hl / kl];
      m.z = [cG, yS, 0.3, 0, 1]; m.enc = [cI, yS, 0.3, 0, 1]; m.sg = [W / 2, yG, W - 4, 1, 1]; m.G = [cG, R, hG / SZ.G[1], 1, 1]; m.inp = [cI, y1 + hi / 2, ki, 1, 1]; m.plus = [cI, yP, 1, 0, 1]; m.lik = [cI, yT + hl / 2, kl, 1, 1];
      V.push({ m, res: [cG, yL + (own ? F.word * 0.56 + F.f * 1.7 + 20 : 26 * s)], r: { zg: a, hu: a, gp: a, ip: a, lo: { ...a, c0: -o, c1: 0, up: yL - R - hG / 2 }, pd: { ...a, c0: o, c1: o } }, way: { zg: 'BT', hu: 'BT', ip: 'BT', lo: 'BB', pd: 'BT' },
        t: { z: src(cG, yS, 'States ' + M('z')), enc: src(cI, yS, 'Features ' + M('h')), sg: { k: 'wall', x: (cG + cI) / 2, y: yG, a: 'c' }, G: word(cG, yW), inp: word(cI, yW), plus: word((cG + cI - o) / 2 + 4 * s, yL, own ? { f: undefined, fx: cG - (cG + cI - o) / 2 - 4 * s } : {}), lik: cap(cI, yT + hl) } });
    }
    V.push(fork(true));
    return { W, H, wide: false, m: 0, F, E, V: wings(V, (i, home) => (home === 0 ? [W * 0.5, -90] : home === 1 ? (i === 1 ? [cL, H + 110] : [-130, H * 0.6]) : i === 1 ? [cR, H + 110] : [W + 130, H * 0.6])) };
  }
  /* ================================================================ threads */
  const N = 104;                                                            // stations along a bundle
  /* bundles: from, to, sides, colours, travel of the light in px per bin */
  const RIB = {
    yp: ['y', 'pi', 'RL', 'violet', 'violet'], yh: ['y', 'enc', 'RL', 'violet', 'violet'], pp: ['pi', 'prod', 'RT', 'violet', 'violet'], hp: ['enc', 'prod', 'RB', 'violet', 'violet'], pz: ['prod', 'z', 'RL', 'violet', 'violet'],
    zd: ['z', 'dec', 'RL', 'violet', 'blue'], dl: ['dec', 'lib', 'RL', 'blue', 'blue'], up: ['lib', 'out', 'RL', 'blue', 'blue'], lm: ['dec', 'mem', 'RL', 'blue', 'blue'], mo: ['mem', 'hid', 'RL', 'blue', 'blue'],
    zg: ['z', 'G', 'RL', 'violet', 'green'], hu: ['enc', 'inp', 'RL', 'violet', 'orange'], gp: ['G', 'plus', 'RL', 'green', 'green'], ip: ['inp', 'plus', 'RB', 'orange', 'green'], lo: ['plus', 'G', 'TL', 'green', 'green'], pd: ['plus', 'lik', 'RL', 'green', 'green']
  };
  const RID = Object.keys(RIB), NR = RID.length, FLIP = new Set(['zg', 'hu', 'gp', 'ip', 'lo', 'pd']);
  const RF = ['w', 'w0', 'w1', 'c0', 'c1', 'f0', 'f1', 'e0', 'e1', 'r', 'pos', 'thin', 'up', 'left', 's0'], RDEF = { w: 31, c0: 0, c1: 0, f0: 40, f1: 40, e0: 0, e1: 0, r: 40, pos: 0, thin: 0, up: 60, left: 40, s0: 0 };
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
  /* from one point to another with the same heading at both ends: line, arc, line, arc, line. The first turn comes after pos px; l0 and l1 stay straight */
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
    const l = k0 + Math.min(pos, own - ext);
    return pieces([[l], [0, s * th, R], [mid], [0, -s * th, R], [go - ext - l]], x0, y0, a);
  }
  /* right and up into a part, right and down into it, down and right, down and left; the last one goes down, back to the left and up again */
  const turnUp = (x0, y0, x1, y1, r) => { const R = Math.max(1, Math.min(r, (x1 - x0) * 0.95, (y0 - y1) * 0.95)); return pieces([[x1 - x0 - R], [0, -Math.PI / 2, R], [y0 - y1 - R]], x0, y0, 0); };
  const turnDown = (x0, y0, x1, y1, r) => { const R = Math.max(1, Math.min(r, (x1 - x0) * 0.95, (y1 - y0) * 0.95)); return pieces([[x1 - x0 - R], [0, Math.PI / 2, R], [y1 - y0 - R]], x0, y0, 0); };
  const turnIn = (x0, y0, x1, y1, r) => { const R = Math.max(1, Math.min(r, (x1 - x0) * 0.95, (y1 - y0) * 0.95)); return pieces([[y1 - y0 - R], [0, -Math.PI / 2, R], [x1 - x0 - R]], x0, y0, Math.PI / 2); };
  const turnBack = (x0, y0, x1, y1, r) => { const R = Math.max(1, Math.min(r, (x0 - x1) * 0.95, (y1 - y0) * 0.95)); return pieces([[y1 - y0 - R], [0, Math.PI / 2, R], [x0 - x1 - R]], x0, y0, Math.PI / 2); };
  const dive = (x0, y0, x1, y1, low, r) => { const R = Math.max(1, Math.min(r, low * 0.9, (x0 - x1) * 0.45)), yB = y1 + low; return pieces([[yB - y0 - R], [0, Math.PI / 2, R], [x0 - x1 - 2 * R], [0, Math.PI / 2, R], [low - R]], x0, y0, Math.PI / 2); };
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
    n = Math.min(n, N); stat[n - 1] = L;
    for (let i = 0; i < n; i++) {
      const v = Math.min(L, stat[i]);
      while (j < P.length - 1 && v > base + P[j][3] + 1e-6) { base += P[j][3]; j++; }
      const [x, y, a, , c] = P[j], q = v - base, b = a + c * q, o = e + i * 8;
      PT[o] = c ? x + (Math.sin(b) - Math.sin(a)) / c : x + Math.cos(a) * q;
      PT[o + 1] = c ? y - (Math.cos(b) - Math.cos(a)) / c : y + Math.sin(a) * q;
      PT[o + 2] = -Math.sin(b); PT[o + 3] = Math.cos(b);
      PT[o + 4] = v / L; PT[o + 5] = f0 > 1 ? fan((v - e0) / f0) : 0; PT[o + 6] = f1 > 1 ? fan((L - v - e1) / f1) : 0; PT[o + 7] = 0;
    }
    for (let i = n; i < N; i++) PT.copyWithin(e + i * 8, e + (n - 1) * 8, e + n * 8);          // the rest rests on the last one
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
    const pa = rows(R, span(R.a, 32, R.T), 32, R.T), pb = rows(R, span(R.b, 32, R.T), 32, R.T), pz = rows(R, span(R.z, 32, R.T), 32, R.T), rt = rows(R, R.rate, 65, all), mm = rows(R, R.mem, 16, R.T), ot = rows(R, R.out, 65, all);
    add('pp', pa, 32); add('hp', pb, 32); add('pz', pz, 32); add('zd', pz, 32); add('dl', rt, 49); add('up', ot, 49); add('lm', rt + H, 16, { ink: R.d.follow }); add('mo', mm, 16, { ink: R.d.follow });
    const fz = rows(F, span(F.z, 8, F.T), 8, F.T), fg = rows(F, span(F.g, 8, F.T), 8, F.T);
    let um = 0; for (const v of F.u) um = Math.max(um, Math.abs(v));
    const fu = rows(F, F.u, 8, F.T, v => Math.min(1, Math.abs(v) / um * 1.5)), nf = 24, q = Math.floor(256 / nf), dh = new Float32Array(nf * F.T);
    let mx = 0; for (let i = 0; i < nf; i++) for (let t = 1; t < F.T; t++) mx = Math.max(mx, dh[i * F.T + t] = Math.abs(F.h[i * q * F.T + t] - F.h[i * q * F.T + t - 1]));
    const fh = rows(F, dh, nf, F.T, v => Math.min(1, v / mx * 1.6));
    add('zg', fz, 8); add('hu', fh, nf); add('gp', fg, 8); add('ip', fu, 8); add('lo', fg, 8); add('pd', fg, 8);
  }
  const NT = thr.length, AT = new Float32Array(NT * 8);
  thr.forEach((t, i) => AT.set([t[0], t[1], t[2], (i * 0.61803) % 1, t[3], t[4], t[5], t[2] === 2 ? 0.78 : 0.52], i * 8));

  const VS = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
in float z;uniform sampler2D uP,uA;uniform vec3 uRes;uniform vec2 uDir;uniform vec4 uG[${3 * NR}];uniform int uOff;uniform vec2 uL[${NR}];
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
  d=(float(gl_VertexID%2)*2.-1.+z)*(r.x*2.+1.6);u=p.z;p.xy+=vec2(-t.y,t.x)*d;w=dot(p.xy,uDir);p.x+=uRes.z;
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
      loc = {}; ['uP', 'uA', 'uS', 'uRes', 'uDir', 'uG', 'uSz', 'uTau', 'uPul', 'uL', 'uRev', 'uOpen', 'uC', 'uPink', 'uOff'].forEach(n => { loc[n] = gl.getUniformLocation(prog, n); });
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
      gl.uniform3f(loc.uRes, L.W + 2 * L.m, L.H, L.m); gl.uniform1f(loc.uRev, S.rev); gl.uniform2f(loc.uDir, ...L.dir); gl.uniform1f(loc.uOpen, S.op);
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
    const pitch = (h - (split < n ? GAP : 0)) / n * k;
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
  /* rates of n neurons from row r0 on. The ticks are the spikes that stayed hidden from the model */
  const heat = (key, A, c, r0, n, ticks) => ({
    img: (p, w, h) => engrave(key, p[A].subarray(r0 * p.S, (r0 + n) * p.S), n, p.S, w, h, n, ramp(c)),
    warm(p, w, h) { this.img(p, w, h); },
    still(ctx, w, h, p) { pale(ctx, this.img(p, w, h), 0, 0, w, h); upright(ctx, p.T / p.S * w, -5, h + 5, U.col('line'), 1.4); },
    live(ctx, w, h, p, t) {
      dark(ctx, this.img(p, w, h), 0, 0, w, h, 0, (t + 0.5) / p.S * w);
      if (ticks) {
        const cw = w / p.S, k = h / n;
        ctx.fillStyle = U.col('ink');
        for (let r = 0; r < n; r++) for (let i = r + r0 < p.d.nHi ? p.T : 0; i < Math.min(p.S, t + 0.5); i++) if (p.y[(r + r0) * p.S + i]) ctx.fillRect((i + 0.5) * cw - 0.9, r * k, 1.8, k);
      }
      upright(ctx, (Math.min(t, p.S - 1) + 0.5) / p.S * w, -6, h + 6, U.col(c, 0.85));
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
    out: heat('out', 'out', 'blue', 0, 49, true),
    hid: heat('hid', 'out', 'blue', 49, 16, true),
    lib: heat('lib', 'L', 'violet', 0, 49, false),
    mem: {
      box(w, h) { const k = Math.min(w, h) / 2; return [v => w / 2 + v * k, v => h / 2 - v * k]; },
      still(ctx, w, h, p) {
        const [fx, fy] = this.box(w, h), C = p.cloud;
        ctx.fillStyle = U.col('blue', 0.26);
        for (let i = 0; i < C.length; i += 2) if (Math.abs(C[i]) < 0.995 && Math.abs(C[i + 1]) < 0.995) ctx.fillRect(fx(C[i]) - 0.6, fy(C[i + 1]) - 0.6, 1.2, 1.2);
      },
      live(ctx, w, h, p, t) {
        const [fx, fy] = this.box(w, h), T = p.T, tt = clamp(t, 0, T - 1), i = Math.min(T - 2, Math.floor(tt)), f = tt - i, q = pt(p.q, tt), x = fx(q[0]), y = fy(q[1]), al = t >= T ? clamp(1 - (t - T) / 2, 0.15, 1) : 1, nb = p.d.nbI.n[1];
        ctx.strokeStyle = ctx.fillStyle = U.col('blue'); ctx.lineWidth = 0.9;
        for (const [k, g] of [[i, 1 - f], [i + 1, f]]) if (g > 0.02) for (let j = 0; j < nb; j++) {
          const a = p.nbW[k * nb + j], e = p.nbI[k * nb + j] * 2, X1 = fx(p.cloud[e]), Y1 = fy(p.cloud[e + 1]), v = Math.min(1, 0.14 + 3.2 * a) * g * al;
          ctx.globalAlpha = v * 0.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(X1, Y1); ctx.stroke();
          ctx.globalAlpha = v; ctx.beginPath(); ctx.arc(X1, Y1, 1.3 + 2.8 * Math.sqrt(a), 0, U.TAU); ctx.fill();
        }
        ctx.globalAlpha = al; dot(ctx, x, y, 5.4, U.col('ink'), 3.2); ctx.globalAlpha = 1;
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
    bb: ['Shared backbone', '', 'A sequential variational autoencoder. It is trained once and gives both branches the same latent path.'],
    pi: ['Retrieval prior', PART.pi[4], 'A library holds the average activity of 16 conditions, reaches and bumps in eight directions, at five time shifts. The held-in spikes weigh its entries, and what they retrieve becomes a Gaussian for every state.', () => Math.max(...RB.pi).toFixed(2) + ' of the weight on reaches to 135°'],
    enc: ['Evidence encoder', PART.enc[4], 'A bidirectional GRU reads the held-in spikes from both ends. Its features, sorted by the time of their peak, give a second Gaussian for every state. At each moment the upper half knows the past, the lower half the future.'],
    prod: ['Product of experts', post, 'The two Gaussians are multiplied. In each of the 32 latent dimensions the state is their mean, weighted by precision.', t => 'weight of the prior ' + RB.pw[clamp(Math.floor(t), 0, RB.T - 1)].toFixed(2)],
    z: ['Latent path', '<i>z</i><sub><i>t</i>+1</sub> ≈ <i>F</i><sub>pred</sub>(<i>z<sub>t</sub></i>)', 'The state is 32 numbers per bin, drawn in their first two principal components among the paths of other trials. The dotted end is the forecast, run on by the backbone’s own flow.', t => (t < RB.T ? 'observed' : 'forecast')],
    ro: ['Retrieval readout', '', 'It turns the latent path into rates for all 65 neurons and refines them with two memories of the training data. The dynamics stay as they are.'],
    dec: ['Decoder', PART.dec[4], 'One small network turns each state into the log-rates of all neurons. The generative head uses the same decoder, frozen.'],
    lib: ['Library fusion', PART.lib[4], 'Rates and library are averaged in the logarithm. The library holds the averages that the prior retrieved. Its weight is 0.8 for held-in neurons, 0 for held-out ones and 0.2 in the forecast.', t => M('w') + ' = ' + (t < RB.T ? '0.8 | 0' : '0.2')],
    mem: ['Episodic memory', PART.mem[4], 'Each dot is one of 8,160 training bins. The rates of this moment look up bins with similar rates, and the errors that were made there correct the 16 held-out neurons here.', t => (t < RB.T ? 'one held-out neuron: ' + hz(tap(X.reach.ll, X.reach.S, neuron, t)) + ' → ' + hz(tap(X.reach.lm, RB.T, RB.follow, t)) + ' spikes/s' : 'not used in the forecast')],
    out: ['Predicted rates', '', 'One rate for every neuron in every bin: 49 held-in neurons above, 16 held-out ones below. The black ticks are spikes that stayed hidden from the model.', () => RB.gain.toFixed(3) + ' bits per held-out spike'],
    hid: ['Held-out rates', '', 'The model never reads these 16 neurons. The black ticks are their recorded spikes, drawn over the rates that it predicts for them.', () => RB.gain.toFixed(3) + ' bits per held-out spike'],
    sg: ['Stop-gradient', '', 'States and features pass through, gradients do not pass back. Training the head cannot change the backbone, the readout or a single prediction.'],
    sgO: ['Full coupling', '', 'Gradients of the likelihood reach the backbone, and a consistency term ties the rollout to the latent path. The losses come with this term: on the flip-flop, the gradients alone barely change co-bps and leave all eight patterns.'],
    gh: ['Generative head', '', 'It holds 1.3 to 4.4% of the trainable parameters. From one state it runs alone, with a flow and inputs of its own, and is trained to explain the spikes.'],
    G: ['Dynamics', PART.G[4], 'The backbone’s flow plus a small residual network. Left to run without input, it takes states from all over the space to eight points, one for each pattern of three bits.', () => 'keeps 8 of 8 patterns'],
    G0: ['Without the residual', '<i>F</i><sub>pred</sub>(<i>z</i>)', 'The backbone’s own flow, from the same states. Without input they end in five points, so three of the eight patterns are lost. The residual, trained behind the stop-gradient, brings them back.', () => 'keeps 5 of 8 patterns'],
    inp: ['Inputs', PART.inp[4], 'A linear map with no bias term reads eight channels from changes in the encoder’s features and from spikes that the backbone did not expect. Orange is the size of the drive, triangles are the true pulses.', t => '|' + M('B') + M('û') + '| = ' + FB.drive[clamp(Math.floor(t), 0, 97)].toFixed(2)],
    plus: ['Rollout', PART.plus[4], 'Flow plus input, step after step. From one posterior state the head runs alone for 98 bins, and every new state goes back into the flow.', t => 'step ' + (clamp(Math.floor(t), 0, 97) + 1) + ' of 98'],
    lik: ['Poisson likelihood', '−log <i>p</i>(<i>y</i>) = Σ (<i>λ</i> − <i>y</i> log <i>λ</i>) + const', 'The frozen decoder turns every state of the rollout into rates. Six of the 60 neurons are shown: recorded counts in gray, rates in green. The likelihood of the counts trains the flow and the inputs, and nothing else.'],
    /* what the generative head reads, on the flip-flop */
    enc3: ['Features', '<i>h</i> = BiGRU(<i>y</i>)', 'The encoder of a second model, trained on 60 simulated neurons. Its features change when a pulse arrives and hold in between, so their differences tell when an input came.'],
    z3: ['States', '', 'The states of the flip-flop, from the backbone of a second model. Each pulse carries them to another of eight corners, one for each pattern of three bits.', t => 'bits ' + bits(t)]
  };
  const plain = s => s.replace(/<br>/g, ' ').replace(/<[^>]+>/g, '');
  /* the line under a big word: in the overview, with the gate closed, with the gate open */
  const SUB = [['trained once', 'unchanged', 'now shaped by the head'], ['leaves the dynamics unchanged', 'identical to the last bit', 'co-bps falls in all 8 pairs'], ['leaves every prediction unchanged', 'keeps 6 to 8 of 8 patterns', 'keeps 1 to 4 of 8 patterns']];

  /* ================================================================ state */
  const S = { v: 0, tv: 9, mov: false, s: 0, fade: 1, play: !U.RM, sel: null, open: false, op: 0, F: 0, vis: false, go: U.RM, out: false, rev: U.RM ? 1e5 : -160, demo: U.RM ? 3 : 0, at: 0 };
  let L = null, GL = null, geo = true, raf = 0, last = 0, shown = 0, dressed = -1;
  const DUR = 9.6, DRAIN = 1.2;                                             // seconds for a trial; the light runs out until DRAIN trials
  const WHO = id => (HOME[id] === 2 ? 'flip' : 'reach');

  /* every number of a view moves on a critically damped spring, so a change of view can be turned around at any point */
  const IM = {}, OF = IDS.length * 4, NF = RF.length, NV = OF + NR * NF, NM = IDS.length;
  IDS.forEach((id, i) => { IM[id] = i; });
  const cur = new Float64Array(NV), vel = new Float64Array(NV), aim = new Float64Array(NV), al = new Float64Array(NM + NR), to = new Float64Array(NM + NR), dm = new Float64Array(NM + NR).fill(1), dt1 = new Float64Array(NM + NR).fill(1), pk = new Float64Array(NR), pt1 = new Float64Array(NR);
  function aimAt(V, up) {
    IDS.forEach((id, i) => {
      const q = V.m[id], on = q[4], e = i * 4;
      /* a big word that leaves stays where it is; one that comes back as a title rises into its place */
      if (BIG.includes(id) && !on) { for (let j = 0; j < 4; j++) aim[e + j] = cur[e + j]; aim[e + 1] -= 26 * up; }
      else {
        for (let j = 0; j < 4; j++) aim[e + j] = q[j];
        if (BIG.includes(id) && al[i] < 0.02) { for (let j = 0; j < 4; j++) { cur[e + j] = q[j]; vel[e + j] = 0; } if (V.t[id].one) cur[e + 1] += 30 * up; }
      }
      to[i] = on;
    });
    RID.forEach((g, i) => { const q = { ...RDEF, ...V.r[g] }; if (q.w0 === undefined) q.w0 = q.w; if (q.w1 === undefined) q.w1 = q.w; RF.forEach((f, j) => { aim[OF + i * NF + j] = q[f]; }); to[NM + i] = V.r[g] ? 1 : 0; });
  }
  /* the side on which a bundle leaves its part and the side on which it arrives; narrow screens change it between views */
  const ways = [], wayOf = (v, k) => (L.V[v].way || {})[RID[k]] || RIB[RID[k]][2];
  const half = (i, ax) => { const z = SZ[IDS[i]]; return z ? (z[ax] * cur[i * 4 + 2] / 2 + 3) * cur[i * 4 + 3] : 0; };
  const BACK = [['pd'], ['gp', 'pd', 'plus'], ['ip', 'pd', 'plus'], ['zg', 'gp', 'G'], ['hu', 'ip', 'inp'], ['pz', 'zg', 'z'], ['pp', 'pz', 'prod'], ['hp', 'pz', 'prod'], ['yp', 'pp', 'pi'], ['yh', 'hp', 'enc']];
  function relay() {
    for (let k = 0; k < NR; k++) {
      const [A, B] = RIB[RID[k]], o = OF + k * NF, q = k * 12, a = al[NM + k] * dm[NM + k];
      if (a < 0.004) { GU[q] = 0; GL2[2 * k + 1] = 0; continue; }
      const i = IM[A], j = IM[B], [w, w0, w1, c0, c1, f0, f1, e0, e1, r, pos, thin, up, left, s0] = cur.subarray(o, o + NF), way = ways[k];
      let x0 = cur[i * 4], y0 = cur[i * 4 + 1], x1 = cur[j * 4], y1 = cur[j * 4 + 1], P1;
      const l0 = P[A].g ? RR + 2 : 0, l1 = P[B].g ? RR + 2 : 0;
      if (way === 'BB') P1 = dive(x0 + c0, y0, x1 + c1, y1 + half(j, 1), up, r);
      else if (RID[k] === 'lo') {
        x1 -= half(j, 0);
        const yT = y1 - half(j, 1) - up, xL = x1 - left, R = Math.max(1, Math.min(r, (y0 - yT) * 0.45, left * 0.9)), t = -Math.PI / 2;
        P1 = pieces([[y0 - yT - R], [0, t, R], [x0 - xL - 2 * R], [0, t, R], [y1 - yT - 2 * R], [0, t, R], [left - R]], x0, y0, t);
      } else {
        if (way[0] === 'R') { x0 += half(i, 0); y0 += c0; } else { y0 += half(i, 1) + s0; x0 += c0; }
        if (way[1] === 'L') { x1 -= half(j, 0); y1 += c1; } else if (way[1] === 'R') { x1 += half(j, 0); y1 += c1; } else { y1 += (way[1] === 'T' ? -1 : 1) * half(j, 1); x1 += c1; }
        P1 = way === 'RB' ? turnUp(x0, y0, x1, y1, r) : way === 'RT' ? turnDown(x0, y0, x1, y1, r) : way === 'BL' ? turnIn(x0, y0, x1, y1, r) : way === 'BR' ? turnBack(x0, y0, x1, y1, r) : bend(x0, y0, x1, y1, way === 'RL' ? 0 : Math.PI / 2, r, pos, l0, l1);
      }
      const len = lay(P1, f0, f1, e0, e1, k), who = FLIP.has(RID[k]);
      GU[q] = len ? a : 0; GU[q + 1] = 1; GU[q + 2] = pk[k]; GU[q + 3] = thin; GU[q + 4] = w0; GU[q + 5] = w; GU[q + 6] = w1;
      GU[q + 8] = len / (who ? 14 : 26); GU[q + 9] = RID[k] === 'zg' || RID[k] === 'hu' ? clamp(1 - (L.wide ? x1 - cur[IM.sg * 4] : y1 - cur[IM.sg * 4 + 1]) / (len || 1)) : 0; GU[q + 10] = PAL.indexOf(RIB[RID[k]][3]); GU[q + 11] = PAL.indexOf(RIB[RID[k]][4]);
      GL2[2 * k + 1] = len;
    }
    /* the way of the gradients: from the likelihood back through the sum, the flow and the inputs, and on into the backbone */
    const across = id => { const i = IM[id] * 4; return lerp(2 * RR, SZ[id] ? SZ[id][L.wide ? 0 : 1] * cur[i + 2] : 2 * RR, clamp(cur[i + 3])); };
    for (const [g, from, by] of BACK) { const k = RID.indexOf(g), f = RID.indexOf(from); GL2[2 * k] = from && GL2[2 * f + 1] ? GL2[2 * f] + GL2[2 * f + 1] + across(by) : 0; }
  }

  /* ================================================================ the figure's parts in the page */
  const B = 12, R0 = 17;                                                    // canvases reach this far beyond their picture; a sign as it is drawn
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
  const shift = (e, x, y) => { e.style.transform = 'translate(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px)'; };
  box.textContent = '';
  const cvP = mk('canvas', 'wv-t'), cvT = mk('canvas', 'wv-t');
  cvT.setAttribute('aria-hidden', 'true'); cvP.setAttribute('aria-hidden', 'true');
  box.append(cvP, cvT);
  const wall = U.svg('svg', { class: 'wv-w', 'aria-hidden': 'true' }, box), bar = U.svg('path', { class: 'wv-bar1' }, wall);
  const P = {}, LINE = { '×': 'M-6.2-6.2 6.2 6.2M6.2-6.2-6.2 6.2', '+': 'M-7.6 0H7.6M0-7.6V7.6' };
  for (const id of IDS) {
    const [name, col, sign] = PART[id], e = mk('button', 'wp'), q = P[id] = { id, e, z: null, big: BIG.includes(id), who: '', res: 0, lt: 0, fo: '' };
    e.type = 'button'; e.setAttribute('aria-label', plain(name) + '. ' + plain(TXT[id][2])); e.style.setProperty('--c', 'var(--' + col + ')'); e.style.setProperty('--ci', 'var(--' + (col === 'ink' ? 'ink' : col + '-ink') + ')');
    if (SZ[id] || id === 'sg') { q.w = mk('span', 'wp-w'); if (id !== 'sg') { q.a = mk('canvas'); q.b = mk('canvas'); q.w.append(q.a, q.b); } else { q.w.style.width = '30px'; q.w.style.height = '100px'; } e.append(q.w); }
    if (sign) {
      const R = R0 + 6, g = q.g = U.svg('svg', { class: 'wp-r', viewBox: [-R, -R, 2 * R, 2 * R].join(' '), width: 2 * R, height: 2 * R, 'aria-hidden': 'true' }, e);
      U.svg('circle', { r: R0 + 3.4, class: 'halo' }, g); U.svg('circle', { r: R0, class: 'ring' }, g); U.svg('path', { d: LINE[sign], class: 'op' }, g);
    }
    q.l = mk('span', 'wp-l no', '<span class="n"></span><span class="x"></span>'); q.n = q.l.firstChild; q.x = q.l.lastChild; e.append(q.l);
    if (q.big) { q.l.className = 'wp-l k-big'; q.n.innerHTML = name.split(' ').map(s => '<b><s><i>' + s + '</i></s></b>').join(' '); q.x.innerHTML = '<span class="d"></span>'; }
    box.append(e);
  }
  const res = mk('label', 'sw wv-res no'); res.innerHTML = '<input type="checkbox" checked><span>residual</span>';
  box.append(res);
  /* the size of every picture at scale 1 */
  function frames() { for (const id of IDS) { const q = P[id], z = q.z = SZ[id]; if (!z || !q.a) continue; q.w.style.width = z[0] + 'px'; q.w.style.height = z[1] + 'px'; for (const c of [q.a, q.b]) { c.style.left = c.style.top = -B + 'px'; c.style.width = z[0] + 2 * B + 'px'; c.style.height = z[1] + 2 * B + 'px'; } } }

  /* paint: the resolution follows the scale of the view */
  function sheet(c, z, r) {
    const W = Math.round((z[0] + 2 * B) * r), H = Math.round((z[1] + 2 * B) * r), ctx = c.getContext('2d');
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    RS = r; ctx.setTransform(r, 0, 0, r, 0, 0); ctx.clearRect(0, 0, z[0] + 2 * B, z[1] + 2 * B); ctx.translate(B, B);
    return ctx;
  }
  function still(id) { const q = P[id], k = K[id]; if (!q.a || !q.res) return; const ctx = sheet(q.a, q.z, q.res); if (k.still) k.still(ctx, q.z[0], q.z[1], X[q.who]); }
  function live(id, now) { const q = P[id], k = K[id], p = X[q.who]; if (k.live) k.live(sheet(q.b, q.z, q.res), q.z[0], q.z[1], p, Math.min(S.s, 1) * (p.S - 1), now); }
  /* bring a picture to the resolution that a view needs */
  function ready(id, s) { const q = P[id], r = Math.max(0.2, ratio() * s); if (Math.abs(q.res - r) > 0.004 || q.who !== WHO(id)) { q.res = r; q.who = WHO(id); still(id); } }

  /* the pictures of all views are painted ahead in idle moments, so that no change of view has to wait for them */
  let todo = [], idle = 0;
  const soon = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 1500 }) : f => setTimeout(f, 60);
  function warm() {
    todo = [];
    L.V.forEach(V => { for (const id of IDS) if (SZ[id] && K[id].warm && V.m[id][4] && V.m[id][3] > 0.02) todo.push([id, WHO(id), Math.max(0.2, ratio() * V.m[id][2])]); });
    if (!idle && S.vis) idle = soon(chore);
  }
  function chore() {
    idle = 0;
    if (!S.vis || !todo.length) return;
    if (!S.mov) { const [id, who, r] = todo.shift(), keepRS = RS; RS = r; K[id].warm(X[who], ...SZ[id]); RS = keepRS; }
    idle = soon(chore);
  }

  /* positions on the screen, from the present numbers */
  function pose() {
    IDS.forEach((id, i) => {
      const q = P[id], a = al[i], x = cur[i * 4], y = cur[i * 4 + 1], s = cur[i * 4 + 2], o = cur[i * 4 + 3], on = a > 0.004, z = q.z, d = dm[i] < 0.995 ? dm[i].toFixed(3) : '';
      if (q.on !== on) { q.on = on; q.e.style.display = on ? '' : 'none'; }
      if (!on) return;
      q.e.style.opacity = a > 0.995 ? '' : a.toFixed(3);
      if (q.d !== d) { q.d = d; if (d) q.e.style.setProperty('--d', d); else q.e.style.removeProperty('--d'); if (q.w) q.w.style.opacity = d; }
      if (id === 'sg') q.w.style.transform = L.wide ? 'translate(' + (x - 15).toFixed(2) + 'px,' + (y - s / 2).toFixed(2) + 'px) scaleY(' + (s / 100).toFixed(4) + ')' : 'translate(' + (x - s / 2).toFixed(2) + 'px,' + (y - 15).toFixed(2) + 'px) scale(' + (s / 30).toFixed(4) + ',.3)';
      else if (z) {
        const full = Math.hypot(z[0], z[1]) * s / 2 + 2, rr = lerp(4, full, Math.pow(clamp(o), 1.5));
        q.w.style.transform = 'translate(' + (x - z[0] * s / 2).toFixed(2) + 'px,' + (y - z[1] * s / 2).toFixed(2) + 'px) scale(' + s.toFixed(4) + ')';
        q.w.style.visibility = o < 0.02 ? 'hidden' : ''; q.w.style.clipPath = o > 0.99 ? '' : 'circle(' + (rr / s).toFixed(1) + 'px)'; q.seen = o >= 0.02;
      }
      if (q.g) q.g.style.transform = 'translate(' + (x - R0 - 6).toFixed(2) + 'px,' + (y - R0 - 6).toFixed(2) + 'px) scale(' + (RR / R0).toFixed(3) + ')';
      if (q.big) shift(q.l, x, y);
    });
    /* the wall opens where the bundles cross it */
    const i = IM.sg * 4, n = L.wide ? 1 : 0, x = cur[i + 1 - n], y0 = cur[i + n] - cur[i + 2] / 2, y1 = cur[i + n] + cur[i + 2] / 2, g = S.op * (L.wide ? 17 : 13), a = cur[IM.G * 4 + n], b = cur[IM.inp * 4 + n];
    const cuts = g < 0.5 ? [[y0, y1]] : Math.abs(a - b) < 2 * g + 4 ? [[Math.min(y0, a - g - 8), a - g], [a + g, Math.max(y1, a + g + 8)]] : [[Math.min(y0, Math.min(a, b) - g - 8), Math.min(a, b) - g], [Math.min(a, b) + g, Math.max(a, b) - g], [Math.max(a, b) + g, Math.max(y1, Math.max(a, b) + g + 8)]];
    wall.style.opacity = (al[IM.sg] * dm[IM.sg]).toFixed(3);
    bar.setAttribute('d', cuts.map(([p, q]) => (L.wide ? `M${x} ${p}V${q}` : `M${p} ${x}H${q}`)).join(''));
  }
  /* the words of a view: they leave when it changes and return when it has settled. The big words stay and travel */
  function dress(v) {
    const V = L.V[v];
    dressed = v;
    for (const id of IDS) {
      const t = V.t[id], q = P[id];
      if (q.big) continue;
      if (!t) { q.l.classList.add('no'); continue; }
      const p = PART[id], d = t.d === undefined ? (t.k === 'word' ? p[3] : '') : t.d, f = t.f === undefined ? (t.k === 'word' ? p[4] : '') : t.f;
      q.l.className = 'wp-l k-' + t.k + ' ' + (t.a || 'l');
      q.n.innerHTML = '<i>' + (t.n || p[0]) + '</i>'; q.x.innerHTML = (d ? '<span class="d">' + d + '</span>' : '') + (f ? '<span class="f">' + f + '</span>' : '');
      const css = (k, v) => { if (v === undefined) q.l.style.removeProperty(k); else q.l.style.setProperty(k, v.toFixed(1) + 'px'); }, fs = L.F[t.k];
      css('--w', t.w); css('--wf', t.wf); css('--py', t.band && (t.band - fs * 1.12) / 2 + 3); css('--ty', t.band && t.band / 2 + 6); css('--fx', t.fx);
      if (t.fy) { const [e, g] = q.x.children; g.style.marginTop = Math.max(0.34 * L.F.f, t.fy - q.x.offsetTop - e.offsetHeight).toFixed(1) + 'px'; }
      shift(q.l, t.x, t.y);
    }
    res.classList.toggle('no', !V.res); if (V.res) { shift(res, ...V.res); if (!L.wide) res.style.transform += ' translate(-50%,-50%)'; }
    sub();
  }
  /* the light on the threads goes on through the letters: the mean activity of a bundle as a strip of colour behind each word */
  const RUN = { bb: 'yp', pi: 'yp', enc: 'yh', dec: 'zd', ro: 'zd', lib: 'dl', mem: 'lm', gh: 'zg', G: 'zg', inp: 'hu', plus: 'lo', z: 'zg' }, strips = {};
  function strip(g, col) {
    const key = g + col;
    if (strips[key]) return strips[key];
    const who = FLIP.has(g) ? 'flip' : 'reach', T = X[who].T, k = RID.indexOf(g), rows = thr.filter(t => t[0] === k).map(t => sig[who][t[1]]), A = Array.from({ length: T }, (_, t) => rows.reduce((s, v) => s + v[t], 0) / rows.length), B1 = A.map((v, t) => (A[Math.max(0, t - 1)] + 2 * v + A[Math.min(T - 1, t + 1)]) / 4), so = [...B1].sort((a, b) => a - b), lo = so[Math.floor(T * 0.35)], hi = so[T - 1], px = who === 'flip' ? 14 : 26, c = U.C[col], dk = U.C.ink;
    const at = v => 'rgb(' + mix(c, dk, 0.46 * Math.pow(clamp((v - lo) / (hi - lo || 1)), 1.4)).map(Math.round).join(',') + ')';
    return (strips[key] = { T, px, css: 'linear-gradient(90deg,' + B1.map((_, i) => at(B1[T - 1 - i]) + ' ' + ((i + 0.5) / T * 100).toFixed(2) + '%').join(',') + ')' });
  }
  let lit = [];
  function glow() {
    lit = [];
    for (const id of IDS) {
      const t = L.V[S.v].t[id], q = P[id], g = id === 'enc' && S.v === 3 ? 'hu' : RUN[id];
      if (!t || !g || (t.k === 'cap')) { q.l.classList.remove('lit'); continue; }
      const m = strip(g, PART[id][1]), e = [...q.n.querySelectorAll('i:not(.m)')], from = L.V[S.v].m[RIB[g][0]];
      q.l.classList.add('lit'); q.l.style.setProperty('--li', m.css); q.l.style.setProperty('--lw', m.T * m.px + 'px');
      e.forEach((n, i) => lit.push([n, m, Math.max(0, t.x - (from ? from[0] : 0)) + (t.one && i ? 120 : 0)]));
    }
  }
  function sub() {
    const n = S.v === 4 ? (S.open ? 2 : 1) : 0;
    BIG.forEach((id, i) => {
      const t = L.V[S.v].t[id], q = P[id], fresh = al[IM[id]] < 0.02;                 // a word that was away takes its new form at once
      if (t) { if (fresh) q.l.classList.add('cut'); q.l.classList.toggle('one', !!t.one); q.l.classList.toggle('c', t.a === 'c'); if (t.w) q.l.style.setProperty('--w', t.w.toFixed(0) + 'px'); if (fresh) { q.l.offsetWidth; q.l.classList.remove('cut'); } }
      q.l.classList.toggle('mute', !t || t.d === undefined);
      if (t && t.d !== undefined) { q.x.firstChild.textContent = SUB[i][n]; q.l.classList.toggle('hit', n === 2); }
    });
    glow();
  }

  /* ================================================================ a change of view */
  function view(v, now) {
    if (v === S.v && dressed >= 0 && !now) return;
    const up = v > S.v ? 1 : -1;
    if (v !== S.v) S.sel = null;
    S.v = v; S.tv = 0; S.mov = true;
    aimAt(L.V[v], up); box.classList.add('go'); box.dataset.v = fig.dataset.v = v;
    if (v !== 4) { if (S.open) open(false); if (S.demo < 2) S.demo = S.at = 0; }
    chapters(); tell(); gradient(); sub();
    if (now || U.RM) { cur.set(aim); vel.fill(0); al.set(to); for (let k = 0; k < NR; k++) ways[k] = wayOf(v, k); S.mov = false; pose(); settle(); }
    else for (const id of IDS) if (SZ[id] && to[IM[id]] && aim[IM[id] * 4 + 3] > 0.02) ready(id, Math.max(cur[IM[id] * 4 + 2], aim[IM[id] * 4 + 2]));
    geo = true; wake();
  }
  function settle() {
    for (const id of IDS) if (SZ[id] && to[IM[id]] && aim[IM[id] * 4 + 3] > 0.02) ready(id, aim[IM[id] * 4 + 2]);
    dress(S.v); box.classList.remove('go'); geo = true;
  }
  function gradient() {
    const g = S.v === 4;
    RID.forEach((r, i) => { pt1[i] = g && (r === 'zg' || (S.open && ['yp', 'yh', 'pz'].includes(r))) ? 1 : 0; });
    fig.classList.toggle('open', S.open);
  }
  function open(on) { S.open = on; sgOn.checked = !on; gradient(); sub(); evi.classList.toggle('on', on); if (S.sel === 'sg') tell(); wake(); }

  /* ================================================================ the reading: one text for every view, and one for the part under the pointer */
  const cards = $$('.wv-step'), part = $('#wvPart'), evi = $('#wvEvi'), sgOn = $('#sgOn'), chaps = $$('#wvCh button'), play = $('#lmPlay'), slide = $('#lmT'), ms = $('#lmMs');
  const CON = Object.fromEntries(IDS.map(id => [id, RID.filter(g => RIB[g][0] === id || RIB[g][1] === id)]));
  let said = null, val = null;
  function tell() {
    const s = S.sel, k = s && (s === 'G' && S.F ? 'G0' : s === 'sg' && S.v === 4 && S.open ? 'sgO' : S.v === 3 && TXT[s + '3'] ? s + '3' : s), t = k && TXT[k];
    cards.forEach((c, i) => c.classList.toggle('on', i === S.v)); evi.classList.toggle('show', S.v === 4);
    fig.classList.toggle('told', !!t);
    if (t && said !== k + S.v) {
      const own = L.V[S.v].t[s], twice = own && own.k === 'word' && L.wide;          // the figure shows the formula already
      part.innerHTML = '<div><h3>' + t[0] + '</h3>' + (t[1] && !twice ? '<p class="lm-f">' + t[1] + '</p>' : '') + '<p class="lm-v" aria-hidden="true"></p></div><div><p>' + t[2] + '</p></div><button class="lm-c" type="button" aria-label="Close"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15"/></svg></button>';
      val = $('.lm-v', part); val._f = t[3]; val._w = k === 'z3' ? 'flip' : HOME[s] === 2 ? 'flip' : 'reach'; val._s = null;
    }
    said = k && k + S.v;
    if (t && L.wide) beside(); else if (!L.wide) part.style.transform = '';
    const near = s && new Set(CON[s]);
    IDS.forEach((id, i) => { dt1[i] = !s || id === s || (P[id].big && L.V[S.v].t[id] && L.V[S.v].t[id].one) ? 1 : 0.36; P[id].e.classList.toggle('sel', id === s); });
    RID.forEach((g, i) => { dt1[NM + i] = !s || near.has(g) ? 1 : 0.36; });
    wake();
  }
  /* on wide screens the card stands beside its part, on the side that has room for it */
  function beside() {
    const q = P[S.sel], o = box.getBoundingClientRect(), R = [q.w && S.sel !== 'sg' && q.seen ? q.w : null, q.g, ...(q.big ? [...q.n.querySelectorAll('s'), q.l.classList.contains('mute') ? null : q.x] : [q.n, q.x])].filter(e => e && !(q.l.classList.contains('no') && q.l.contains(e))).map(e => e.getBoundingClientRect()).filter(r => r.width > 1);
    const gate = S.sel === 'sg' && S.v === 4;                                       // here the switch is what the card belongs to
    if (S.sel === 'sg') R.push((gate ? $('#evSw') : q.w).getBoundingClientRect());
    if (!R.length) return;
    const w = part.offsetWidth, h = part.offsetHeight, g = 18;
    /* first with room for the picture and its words, then with room for the picture alone */
    let x = 0, y = 0;
    for (const l of [R, R.slice(0, 1)]) {
      const x0 = Math.min(...l.map(r => r.left)) - o.left, x1 = Math.max(...l.map(r => r.right)) - o.left, y0 = Math.min(...l.map(r => r.top)) - o.top, y1 = Math.max(...l.map(r => r.bottom)) - o.top, yc = clamp((y0 + y1 - h) / 2 + (gate ? 14 : 0), 6, Math.max(6, L.H - h - 6)), xc = clamp(x0, 0, L.W - w);
      const at = [gate ? [x0 - g - w, yc] : [x1 + g, yc], gate ? [x1 + g, yc] : [x0 - g - w, yc], [xc, y1 + g], [xc, y0 - g - h]].find(([a, b]) => a >= -12 && a + w <= L.W + 12 && b >= 0 && b + h <= L.H);
      [x, y] = at || [xc, Math.max(0, y0 - g - h)];
      if (at) break;
    }
    shift(part, x, y);
  }
  const pick = id => { if (S.sel !== id) { S.sel = id; tell(); } };
  /* ================================================================ time */
  function setPlay(on) { S.play = on; play.classList.toggle('off', !on); play.setAttribute('aria-label', on ? 'Pause' : 'Play'); wake(); }
  function wake() { if (!raf && L) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  let lt = 0;
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000), far = L.W * L.dir[0] + L.H * L.dir[1] + 260, ez = r => 1 - Math.exp(-dt * r);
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
      const k = i - NM, turn = k >= 0 && ways[k] !== wayOf(S.v, k), up = !turn && to[i] > al[i], d = (turn ? 0 : to[i]) - al[i];
      if (turn && al[i] < 0.02) { ways[k] = wayOf(S.v, k); busy = geo = true; }          // a bundle that changes sides fades out and comes back
      if (d) { if (!up || S.tv > 0.2 || U.RM) { al[i] += d * ez(up ? 6.5 : 13); if (Math.abs(d) < 0.006) al[i] = turn ? 0 : to[i]; } busy = geo = true; }
      const e = dt1[i] - dm[i]; if (e) { dm[i] += e * (U.RM ? 1 : ez(11)); if (Math.abs(dt1[i] - dm[i]) < 0.005) dm[i] = dt1[i]; busy = geo = true; }
    }
    for (let i = 0; i < NR; i++) { const e = pt1[i] - pk[i]; if (e) { pk[i] += e * (U.RM ? 1 : ez(5)); if (Math.abs(pt1[i] - pk[i]) < 0.005) pk[i] = pt1[i]; busy = geo = true; } }
    { const e = (S.open ? 1 : 0) - S.op; if (e) { S.op += e * (U.RM ? 1 : ez(6)); if (Math.abs((S.open ? 1 : 0) - S.op) < 0.004) S.op = S.open ? 1 : 0; busy = geo = true; } }
    const moved = geo;
    if (geo) { relay(); pose(); geo = false; }
    if (GL.ok) GL.draw(now / 1000, moved); else if (moved) drawPlain(cvP);
    if (!S.out) { reveal(); S.out = S.rev >= far; }
    /* pictures and letters are painted 60 times a second, on narrow screens 30 times: first those that have waited longest */
    const gap = L.wide ? 13 : 28, due = [];
    for (const id of IDS) { const q = P[id]; if (q.on && q.seen && q.b && K[id].live) { const o = S.fade < 1 ? S.fade.toFixed(3) : ''; if (q.fo !== o) q.b.style.opacity = q.fo = o; if (!busy || now - q.lt > gap) due.push(q); } }
    if (busy && !L.wide && due.length > 2) { due.sort((a, b) => a.lt - b.lt); due.length = 2; }
    for (const q of due) { q.lt = now; live(q.id, now); }
    if (!busy || now - lt > gap) { lt = now; for (const [e, m, d] of lit) e.style.backgroundPositionX = Math.round(-((m.T - 1 - S.s * (m.T - 1)) * m.px + d)) + 'px'; }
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
    const e = i => clamp((S.rev - cur[i * 4] * L.dir[0] - cur[i * 4 + 1] * L.dir[1]) / 70);
    IDS.forEach((id, i) => { const v = e(i); P[id].e.style.visibility = v > 0 ? '' : 'hidden'; if (v < 1) P[id].e.style.opacity = (v * al[i]).toFixed(3); else if (al[i] * dm[i] > 0.995) P[id].e.style.opacity = ''; });
    wall.style.opacity = e(IM.sg) * al[IM.sg] * dm[IM.sg];
  }

  /* ================================================================ the evidence at the ends of the branches: isolated and coupled runs of the paper */
  function ablation() {
    const a = $('#ablModes'), b = $('#ablCo'), A = D && D.ablation, E = L.E;
    if (!a || !b || !A) return;
    const txt = (p, s, at, c) => { const t = U.svg('text', at, p); t.textContent = s; if (c) t.style.fill = c; return t; };
    const size = (e, h) => { const W = Math.max(100, Math.round(e.getBoundingClientRect().width)), H = Math.round(h); e.setAttribute('viewBox', '0 0 ' + W + ' ' + H); e.style.height = H + 'px'; e.textContent = ''; return [W, H]; };
    /* change in co-bps: every coupled run falls below its isolated twin */
    let [W, H] = size(b, E.co[3]);
    const n = A.dco.length, lo = -0.0045, pad = L.wide ? 64 : 50, bw = Math.min(20, (W - pad) / n * 0.62), x = i => pad + (i + 0.5) * (W - pad) / n, Y = v => (L.wide ? 12 : 8) + v / lo * (H - (L.wide ? 24 : 14));
    for (const v of [0, -0.002, -0.004]) { U.svg('line', { x1: pad - 8, y1: Y(v), x2: W, y2: Y(v), class: v ? 'gl' : 'gl zero' }, b); txt(b, v ? '−' + Math.abs(v).toFixed(3) : '0', { x: pad - (L.wide ? 16 : 13), y: Y(v) + (L.wide ? 5.5 : 4.4), 'text-anchor': 'end' }); }
    A.dco.forEach((v, i) => { const g = U.svg('g', { class: 'cou', style: '--i:' + i }, b); U.svg('rect', { x: x(i) - bw / 2, y: Y(0), width: bw, height: Y(v) - Y(0), rx: 2 }, g); });
    b.setAttribute('aria-label', 'Change in the backbone’s co-bps under full coupling, for eight pairs of runs: between −0.0042 and −0.0013, a loss in every pair.');
    /* the eight patterns of the flip-flop in six fits: one dot for a pattern that the head keeps */
    [W, H] = size(a, E.mo[3]);
    const m = A.modes.length, py = (H - 6) / 8, r = Math.min(8.4, py * 0.36), X1 = i => r + 2 + i * (W - 2 * r - 4) / (m - 1);
    A.modes.forEach(([p, q], i) => { for (let k = 0; k < 8; k++) U.svg('circle', { cx: X1(i), cy: H - 3 - (k + 0.5) * py, r, class: k < q ? 'kept' : k < p ? 'lost' : 'none', style: '--i:' + (7 - k + i) }, a); });
    a.setAttribute('aria-label', 'Flip-flop patterns kept by the head, isolated and fully coupled, for six pairs of runs: ' + A.modes.map(v => v.join(' to ')).join(', ') + '.');
  }

  /* on narrow screens the figure holds words and pictures only: what each word does, and its formula, follow in the text */
  const MORE = { prod: ['The two Gaussians are multiplied, each with its precision.', post], dec: ['Turns each state into the log-rates of all neurons.'], plus: ['Flow plus input, step after step.'] };
  [[1, ['pi', 'enc', 'prod']], [2, ['dec', 'lib', 'mem']], [3, ['G', 'inp', 'plus']]].forEach(([i, l]) => {
    cards[i].firstElementChild.append(mk('dl', 'wv-dl', l.map(id => { const p = PART[id], q = MORE[id] || []; return '<div style="--c:var(--' + p[1] + ')"><dt>' + p[0] + '</dt><dd>' + (q[0] || p[3]) + '</dd><dd class="lm-f">' + (q[1] || p[4]) + '</dd></div>'; }).join('')));
  });
  cards[4].firstElementChild.append(mk('dl', 'wv-dl', ['sg', 'sgO'].map(k => '<div style="--c:var(--' + (k === 'sg' ? 'ink' : 'pink-ink') + ')"><dt>' + TXT[k][0] + '</dt><dd>' + TXT[k][2] + '</dd></div>').join('')));
  box.append(evi);

  /* ================================================================ size, steps and scroll */
  const track = $('#wvTrack'), stage = $('#wvStage'), steps = cards;
  const narrow = () => innerWidth < 1000;
  let mode = '', trackT = 0, stageH = 1, stepL = 1, tops = [], lock = -1, lockT = 0, pend = -1, pendT = 0;
  /* the type follows the window; then the texts of the views say where the figure may begin */
  function type(W, H, wide) {
    if (!wide) {
      const c = clamp(Math.min(W / 350, H / 415), 0.88, 1.4), F = { big: 22 * c, word: 17.4 * c, src: 17 * c, wall: Math.max(14.5, 15.5 * c), d: Math.max(13.8, 14.2 * c), f: Math.max(15, 16 * c), cap: Math.max(14, 15 * c), p: 17, top: 0 };
      for (const k in F) track.style.setProperty('--f-' + k, F[k].toFixed(2) + 'px');
      return [F, clamp(Math.min(W / 350, H / 430), 0.76, 1.5)];
    }
    const s = clamp(Math.min(W / 1184, H / 720), 0.72, 1), c = clamp(Math.min(W / 1184, H / 600), 0.8, 1), F = { big: 35 * c, word: 28 * c, src: 22 * c, wall: 20 * c, d: Math.max(15.5, 17.5 * c), f: Math.max(17, 20 * c), cap: Math.max(16, 18.5 * c), p: Math.max(16, 18.5 * c), top: Math.round(26 * s) };
    for (const k in F) track.style.setProperty('--f-' + k, F[k].toFixed(2) + 'px');
    return [F, s];
  }
  function place() {
    const W = Math.round(box.clientWidth), H = Math.round(box.clientHeight);
    if (W < 40 || H < 40) return;
    const wide = mode === 'pin' || (mode === 'flat' && innerWidth >= 960);
    track.dataset.flow = wide ? 'h' : 'v';
    const [F, s] = type(W, H, wide), T = wide && cards.map(c => c.firstElementChild.offsetTop + c.firstElementChild.offsetHeight);
    L = wide ? desk(W, H, T, F, s) : slim(W, H, F, s); L.dir = wide ? [1, 0] : [0.35, 1]; frames();
    cvT.style.left = cvP.style.left = -L.m + 'px'; cvT.style.width = cvP.style.width = L.W + 2 * L.m + 'px';
    wall.setAttribute('viewBox', '0 0 ' + L.W + ' ' + L.H);
    BIG.forEach(id => { const e = P[id].e, d = e.style.display; e.style.display = ''; P[id].l.style.setProperty('--g', (P[id].n.querySelector('s').offsetWidth - 2 * 0.36 * F.big + F.big * 0.25).toFixed(1) + 'px'); e.style.display = d; });
    if (!GL) GL = loom(cvT);
    stash.clear(); for (const id of IDS) P[id].res = 0;
    const E = L.E;
    for (const [id, r] of [['#evCo', E.co], ['#evMo', E.mo]]) { const e = $(id); e.style.width = r[2].toFixed(1) + 'px'; shift(e, r[0], r[1]); }
    { const e = $('#evSw'), g = wide ? 0 : E.sw[2]; e.style.setProperty('--gap', 2 * g + 'px'); shift(e, wide ? E.sw[0] - e.offsetWidth : E.sw[0] - g - $('span', e).offsetWidth, E.sw[1] - e.offsetHeight / 2); }
    S.tv = 9; view(S.v, true); ablation(); warm();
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
    if (m === 'flat') track.dataset.flow = innerWidth >= 960 ? 'h' : 'v';
    fig.classList.toggle('nar', narrow());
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
  sgOn.addEventListener('change', () => { S.demo = 3; open(!sgOn.checked); });

  /* ================================================================ start */
  if (U.RM) S.s = 0.7;
  play.classList.toggle('off', !S.play);
  if (!S.play) play.setAttribute('aria-label', 'Play');
  new IntersectionObserver(es => { const e = es[es.length - 1]; S.vis = e.isIntersecting; if (e.intersectionRatio > 0.16) S.go = true; if (S.vis) { wake(); if (!idle && todo.length) idle = soon(chore); } }, { threshold: [0, 0.17, 0.4] }).observe(box);
  /* fonts or pixels are new: paint again without touching a change of view that is under way */
  U.onRedraw(() => {
    if (!L) return;
    if (Math.abs(L.W - box.clientWidth) > 0.6 || Math.abs(L.H - box.clientHeight) > 0.6) place();
    else if (!S.mov) place();
    wake();
  });
  U.measure();
  window.DLD_LOOM_STATE = { S, wake, view, open, setPlay, pick, get L() { return L; }, P, cur, al, PT, GU, N, IDS, RID };
}
}
