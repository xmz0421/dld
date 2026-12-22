{
'use strict';
/* DLD as a loom. Every thread is a number the model computed, one for each neuron, latent dimension, feature or input
   channel, and the light that runs along it is its value on one trial of the paper's own runs (loom.js, written by
   tools/export_loom.py). Two trials run through two trained models of one architecture: a reach in Area2_Bump, which the
   readout predicts, and three bits of the flip-flop, which the head identifies. The paper trains no head on recordings,
   which have no ground truth to score it, so each trial lights one branch while the other branch rests.
   The threads are strips on one WebGL canvas (without WebGL: lines on a 2D canvas); the panels are small canvases over it. */
const U = window.DLDU, D = U.D, LM = window.DLD_LOOM;
const { clamp, lerp, $, $$ } = U;
const box = $('#mapBox'), read = $('#mapStatus'), fig = $('#loomFig');

if (box && read && fig && LM) {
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
  function prep(d, name) {
    const n = d.nHi + d.nHo, a = U.un(d.sharePrior), b = U.un(d.shareEv), hot = d.pi.map(p => p.reduce((s, v) => s + v, 0));
    return { name, d, n, T: d.T, y: b8(d.y), h: s8(d.h), lib: s8(d.lib), a, b, z: a.map((v, i) => v + b[i]), ctx: s8(d.ctx), hot, best: hot.indexOf(Math.max(...hot)) };
  }
  const X = { reach: prep(LM.reach, 'reach'), flip: prep(LM.flip, 'flip') };
  {
    const p = X.reach, d = p.d, W = p.S = d.T + d.F, H = d.nHi;                // 30 observed bins, then 10 of forecast
    p.pts = cat(U.un(d.path), U.un(d.fut));
    p.ll = U.un(d.lam); p.lL = U.un(d.L); p.lm = U.un(d.mem);
    p.lf = p.ll.map((v, i) => { const r = Math.floor(i / W), t = i % W, w = t >= d.T ? d.w[2] : d.w[0]; return t < d.T && r >= H ? p.lm[(r - H) * d.T + t] : (1 - w) * v + w * p.lL[i]; });
    p.rate = unit(p.ll, p.n, W, d); p.L = unit(p.lL, p.n, W, d); p.out = unit(p.lf, p.n, W, d); p.mem = unit(p.lm, d.nHo, d.T, d, H);
    /* the held-in neurons whose rate and library differ most on this trial, in squared differences per expected spike */
    p.six = Array.from({ length: H }, (_, r) => { let s = 0; for (let t = 0; t < d.T; t++) { const a = Math.exp(p.ll[r * W + t] * 10), b = Math.exp(p.lL[r * W + t] * 10); s += (a - b) ** 2 / (a + b); } return [s, r]; }).sort((a, b) => b[0] - a[0]).slice(0, 6).map(v => v[1]).sort((a, b) => a - b);
    p.cloud = s8(d.cloud); p.q = U.un(d.q); p.nbI = U.un(d.nbI).map(v => Math.round(v * 32000)); p.nbW = U.un(d.nbW);
  }
  {
    const p = X.flip, d = p.d;
    p.S = p.T;
    p.pts = U.un(d.path); p.g = U.un(d.roll); p.gp = U.un(d.rollP); p.u = U.un(d.u);
    p.flow = s8(d.flow); p.pred = s8(d.pred); p.ll = U.un(d.lam); p.rate = unit(p.ll, p.n, p.T, d);
    p.dMax = Math.max(...d.drive);
    /* the points in which the streamlines end: eight for G, five for the backbone's flow alone */
    p.ends = [p.flow, p.pred].map((A, f) => {
      const [n, m] = d[f ? 'pred' : 'flow'].n, C = [];
      for (let i = 0; i < n; i++) { const x = A[(i * m + m - 1) * 2], y = A[(i * m + m - 1) * 2 + 1], c = C.find(q => Math.hypot(q[0] / q[2] - x, q[1] / q[2] - y) < 0.1); if (c) { c[0] += x; c[1] += y; c[2]++; } else C.push([x, y, 1]); }
      return C.map(c => [c[0] / c[2], c[1] / c[2]]);
    });
  }
  const tap = (A, T, r, t) => { const x = clamp(t, 0, T - 1), i = Math.min(T - 2, Math.floor(x)), f = x - i; return A[r * T + i] * (1 - f) + A[r * T + i + 1] * f; };
  const pt = (A, t) => { const n = A.length / 2, x = clamp(t, 0, n - 1), i = Math.min(n - 2, Math.floor(x)), f = x - i; return [A[2 * i] * (1 - f) + A[2 * i + 2] * f, A[2 * i + 1] * (1 - f) + A[2 * i + 3] * f]; };

  /* ================================================================ words */
  const M = s => '<i class="m">' + s + '</i>', ss = (a, b) => '<span class="ss"><span>' + a + '</span><span>' + b + '</span></span>', hat = s => '<span class="ht">' + s + '</span>', til = s => '<span class="ht tilde">' + s + '</span>';
  const NAME = { spk: 'spikes', pri: 'retrieval prior', enc: 'evidence encoder', prod: 'product <br>of experts', path: 'latent path ' + M('z'), dec: 'decoder ' + M('D'), mem: 'episodic memory', fuse: 'library fusion', out: 'predicted rates', sg: 'stop-gradient', flow: 'dynamics ' + M('G'), roll: 'rollout', inp: 'inputs ' + M('û'), lik: 'Poisson likelihood' };
  const WHO = { dec: 'reach', mem: 'reach', fuse: 'reach', out: 'reach', sg: 'flip', flow: 'flip', roll: 'flip', inp: 'flip', lik: 'flip' };
  const RB = X.reach.d, neuron = RB.nHi + RB.follow, hz = v => (Math.exp(v * 10) / RB.bin * 1000).toFixed(1);
  const bits = t => { const b = X.flip.d.bits[clamp(Math.round(t), 0, X.flip.T - 1)]; return '<span class="bits">' + [4, 2, 1].map(k => '<i' + (b & k ? ' class="on"' : '') + '></i>').join('') + '</span>'; };
  const count = (p, t) => { let s = 0; const W = p.d.T + p.d.F; for (let r = 0; r < p.d.nHi; r++) s += p.y[r * W + t]; return s; };
  /* title, text, formula, a value that follows the time */
  const TXT = {
    reach: {
      over: ['A reach, predicted', 'A monkey reaches to a target at the upper left. From the spikes of 49 neurons the backbone infers a latent path, and the readout predicts 16 neurons that the model never saw and the next 200 ms.', ''],
      spk: ['Spikes', 'Area 2 of somatosensory cortex: 65 neurons in 20 ms bins. The model reads the 49 held-in neurons. The gray spikes, of 16 held-out neurons and of the last 200 ms, stay hidden from it.', '', t => (t < RB.T ? count(X.reach, Math.floor(t)) + ' spikes in this bin' : 'forecast, nothing to read')],
      pri: ['Retrieval prior', 'A library holds the average activity of 16 reach and bump conditions at five time shifts. The held-in spikes weigh its entries, and what they retrieve becomes a Gaussian for every state.', '<i>π</i>(<i>c</i>, <i>s</i>) ∝ exp(<i>ℓ</i>(<i>c</i>, <i>s</i>) / <i>τ</i>)', () => X.reach.hot[X.reach.best].toFixed(2) + ' of the weight on reaches to 135°'],
      enc: ['Evidence encoder', 'A bidirectional GRU reads the held-in spikes forward and backward in time. Its 256 features, sorted here by the time of their peak, give a second Gaussian for every state.', '<i>h</i> = BiGRU(<i>y</i>),&ensp;<i>h<sub>t</sub></i> ↦ <i>z</i>' + ss('ev', '<i>t</i>') + ', <i>a</i>' + ss('ev', '<i>t</i>')],
      prod: ['Product of experts', 'The two Gaussians are multiplied. In each of the 32 latent dimensions, the state is their mean weighted by precision. Pale bars show the share of the prior, dark bars the share of the evidence.', '<i>z</i>' + ss('post', '<i>t</i>') + ' = <i>z</i>' + ss('ev', '<i>t</i>') + ' + sigmoid(<i>a</i>' + ss('r', '<i>t</i>') + ' − <i>a</i>' + ss('ev', '<i>t</i>') + ') ⊙ (<i>z</i>' + ss('r', '<i>t</i>') + ' − <i>z</i>' + ss('ev', '<i>t</i>') + ')', t => 'weight of the prior ' + RB.pw[clamp(Math.floor(t), 0, RB.T - 1)].toFixed(2)],
      path: ['Latent path', 'The state is 32 numbers per bin, drawn here in their first two principal components among the paths of the other validation trials. The dashed end is the forecast, run on from the last state.', '<i>z</i><sub><i>t</i>+1</sub> = <i>F</i><sub>pred</sub>(<i>z<sub>t</sub></i>) + <i>Bu<sub>t</sub></i>', t => (t < RB.T ? 'observed' : 'forecast')],
      dec: ['Decoder', 'One small network turns each state into the log-rates of all 65 neurons. Darker and wider threads are higher rates. The generative head uses the same decoder, frozen.', 'log ' + hat('<i>λ</i>') + '<sub><i>t</i></sub> = <i>D</i>(<i>z<sub>t</sub></i>)', t => 'dark thread, ' + hz(tap(X.reach.ll, X.reach.S, neuron, t)) + ' spikes/s'],
      mem: ['Episodic memory', 'Each dot is one of 8,160 training bins. The rates of this moment look up bins with similar rates, and the errors that were made there correct the 16 held-out neurons here.', 'log <i>λ</i><sup>mem</sup> = log ' + hat('<i>λ</i>') + ' + <i>g</i><sub>1</sub> log(<i>m<sup>Y</sup></i>/<i>m<sup>P</sup></i>) + <i>g</i><sub>2</sub> log(<i>m<sup>P</sup></i>/' + hat('<i>λ</i>') + ')', t => (t < RB.T ? 'dark thread, ' + hz(tap(X.reach.ll, X.reach.S, neuron, t)) + ' → ' + hz(tap(X.reach.lm, RB.T, RB.follow, t)) + ' spikes/s' : 'not used in the forecast')],
      fuse: ['Library fusion', 'The rates (blue) and the retrieved library (violet) are averaged in the logarithm: six of the 65 neurons, black for the result. The weight is 0.8 for held-in neurons, 0 for held-out ones and 0.2 in the forecast.', til('<i>λ</i>') + ' = <i>λ</i><sup>1−<i>w</i></sup> <i>L</i><sup><i>w</i></sup>', t => '<i class="m">w</i> = ' + (t < RB.T ? '0.8' : '0.2')],
      out: ['Predicted rates', 'One rate for every neuron in every bin. The black ticks are the spikes that stayed hidden: the 16 held-out neurons all along, then all 65 in the forecast.', '', () => RB.gain.toFixed(3) + ' bits per held-out spike']
    },
    flip: {
      over: ['Three bits, identified', 'A simulated network stores three bits, and pulses flip them. From its spikes alone, the head separates the flow that keeps the bits from the input that changes them.', ''],
      spk: ['Spikes', 'Sixty simulated neurons in 10 ms bins, driven by a network that was trained to store three bits. The model reads the 50 held-in neurons and is never told about the pulses.', '', t => count(X.flip, clamp(Math.floor(t), 0, 97)) + ' spikes in this bin'],
      pri: ['Retrieval prior', 'These trials carry no labels, so clustering sorts the training trials into 50 pseudo-conditions. The held-in spikes weigh their averages, here at three-bit histories instead of reaches.', '<i>π</i>(<i>c</i>, <i>s</i>) ∝ exp(<i>ℓ</i>(<i>c</i>, <i>s</i>) / <i>τ</i>)', () => X.flip.hot[X.flip.best].toFixed(2) + ' of the weight on one cluster'],
      enc: ['Evidence encoder', 'The same bidirectional GRU. The blocks in its 256 features are the stored patterns: they change when a pulse arrives and hold in between.', '<i>h</i> = BiGRU(<i>y</i>),&ensp;<i>h<sub>t</sub></i> ↦ <i>z</i>' + ss('ev', '<i>t</i>') + ', <i>a</i>' + ss('ev', '<i>t</i>')],
      prod: ['Product of experts', 'Eight latent dimensions here. Pale bars show the share of the prior, dark bars the share of the evidence, which has more to say than on the reach: a cluster average cannot know when this trial’s pulses came.', '<i>z</i>' + ss('post', '<i>t</i>') + ' = <i>z</i>' + ss('ev', '<i>t</i>') + ' + sigmoid(<i>a</i>' + ss('r', '<i>t</i>') + ' − <i>a</i>' + ss('ev', '<i>t</i>') + ') ⊙ (<i>z</i>' + ss('r', '<i>t</i>') + ' − <i>z</i>' + ss('ev', '<i>t</i>') + ')', t => 'weight of the prior ' + X.flip.d.pw[clamp(Math.floor(t), 0, 97)].toFixed(2)],
      path: ['Latent path', 'Seen from this side, the states form a cube. Its eight corners are the eight patterns of three bits, and each pulse carries the path along an edge to another corner.', '', t => 'bits ' + bits(t)],
      sg: ['Stop-gradient', 'The head reads the states and the encoder’s features, and no gradient passes back. Training it cannot change the backbone, the readout or a single prediction.', ''],
      flow: ['Dynamics', 'The backbone’s flow plus a small residual network. Left to run without input, it takes states from all over the space to eight points, one for each pattern.', '<i>G</i>(<i>z</i>) = <i>F</i><sub>pred</sub>(<i>z</i>) + <i>W</i><sub>2</sub> tanh(<i>W</i><sub>1</sub><i>z</i> + <i>b</i><sub>1</sub>) + <i>b</i><sub>2</sub>', () => 'keeps 8 of 8 patterns'],
      flow0: ['Without the residual', 'The backbone’s own flow, from the same states. Without input they end in five points, so three of the eight patterns are lost. The residual, trained behind the stop-gradient, brings them back.', '<i>F</i><sub>pred</sub>(<i>z</i>)', () => 'keeps 5 of 8 patterns'],
      inp: ['Inputs', 'A linear map with no bias term reads eight channels from changes in the encoder’s features and from spikes that the backbone did not expect. Orange is the size of the drive, triangles are the true pulses.', '<i>û<sub>t</sub></i> = <i>W</i> [<i>h<sub>t</sub></i> − <i>h</i><sub><i>t</i>−1</sub>, <i>y<sub>t</sub></i> − ' + hat('<i>λ</i>') + '<sub><i>t</i></sub>]', t => '|' + M('B') + M('û') + '| = ' + X.flip.d.drive[clamp(Math.floor(t), 0, 97)].toFixed(2)],
      roll: ['Rollout', 'From one posterior state, the head runs alone for 98 bins: flow plus input, step after step. Green is the rollout in its eight dimensions, violet the posterior path for comparison.', '<i>z</i><sub><i>t</i>+1</sub> = <i>G</i>(<i>z<sub>t</sub></i>) + <i>B</i><sub>head</sub><i>û<sub>t</sub></i>', t => 'step ' + (clamp(Math.floor(t), 0, 97) + 1) + ' of 98'],
      lik: ['Poisson likelihood', 'The frozen decoder turns the rollout into the rates of all 60 neurons. The likelihood of the recorded counts under these rates trains the flow and the inputs, and nothing else.', '−log <i>p</i>(<i>y</i>) = Σ (<i>λ</i> − <i>y</i> log <i>λ</i>) + const,&ensp;log <i>λ<sub>t</sub></i> = <i>D</i>(<i>z<sub>t</sub></i>)']
    },
    closed: ['Gradients stop at the gate', 'Three different heads were trained on each of the five benchmark flip-flop backbones. All 54 tensors of the predictor, and every prediction, stayed identical to the last bit.', ''],
    open: ['The gate is open', 'The head’s gradients reach the backbone and move ' + M('z') + ', and every prediction with it. In the ablation, co-bps falls in all eight paired runs, and on the flip-flop the head keeps 1 to 4 patterns instead of 6 to 8.', '']
  };
  const hint = (matchMedia('(hover: none)').matches ? 'Tap' : 'Point at') + ' a part to see what it computes.';
  const plain = s => s.replace(/<br>/g, ' ').replace(/<[^>]+>/g, '');

  /* ================================================================ state */
  const S = { p: 'reach', t: 0, play: !U.RM, hold: 0, auto: true, sel: null, pin: null, open: false, op: 0, train: false, F: 0, vis: false, go: U.RM, all: false, bk: 1, swap: false, rev: U.RM ? 1e5 : -160 };
  const RATE = { reach: 5, flip: 10 };                                   // bins per second
  let L = null, cloth = null, GL = null, dirty = true;

  /* ================================================================ layout, in css px */
  function desk(W) {
    const x = v => Math.round(v * W / 1184), e = Math.round(clamp((1184 - W) / 244) * 64), r = (a, y, w, h) => [x(a), y, x(a + w) - x(a), h], mid = 268 + e / 2;
    return {
      W, H: (W < 1080 ? 718 : 702) + e, wide: true, m: 0,
      R: {
        spk: r(0, 200 + e / 2, 124, 300), pri: r(184, 62, 132, 162), enc: r(184, 476 + e, 132, 162), prod: r(368, mid, 70, 164), path: r(460, mid, 168, 164),
        dec: r(460, 62, 168, 162), mem: r(680, 62, 140, 162), fuse: r(862, 62, 140, 162), out: r(1044, 62, 140, 162),
        sg: [Math.max(x(580), x(460) + 122) - 20, 443 + e, 40, 20], flow: r(460, 476 + e, 168, 162), roll: r(690, 476 + e, 312, 100), inp: r(690, 584 + e, 312, 54), lik: r(1044, 476 + e, 140, 162)
      },
      yLib: 13, yHi: 40, yFeat: 684 + e, gate2: [x(396), 684 + e, 90, 1], read: r(690, 274, 494, 160 + e)
    };
  }
  function phone(W) {
    const k = clamp(W / 350, 1, 1.45), y = v => Math.round(v * k), c = Math.round((W - 26) / 2), b = W - c, r = (a, t, w, h) => [Math.round(a), y(t), Math.round(w), y(t + h) - y(t)];
    return {
      W, H: y(1062), wide: false, m: 16,
      R: {
        spk: r(0, 28, W, 128), pri: r(0, 212, c, 118), enc: r(b, 212, c, 118), prod: r(0, 384, W, 58), path: r(W * 0.13, 482, W * 0.74, 190),
        dec: r(0, 742, c, 128), mem: r(b, 742, c, 128), fuse: r(0, 922, c, 128), out: r(b, 922, c, 128),
        sg: [Math.round(W * 0.3) - 20, y(690), 40, 20], flow: r(0, 742, c, 128), inp: r(b, 742, c, 40), roll: r(b, 790, c, 80), lik: r(0, 946, W, 116)
      },
      gate2: [W + 8, y(690), 0, 0.5], read: null
    };
  }
  /* rows of a panel of neurons: held-in on top, a gap, held-out below */
  const GAP = 6;
  const rowY = (p, h) => { const k = (h - GAP) / p.n; return r => (r + 0.5) * k + (r >= p.d.nHi ? GAP : 0); };
  const even = (n, a, b) => i => (n > 1 ? lerp(a, b, i / (n - 1)) : (a + b) / 2);

  /* ================================================================ threads */
  const N = 48, G = { spP: 0, spE: 1, prP: 2, enP: 3, zIn: 4, zD: 5, dM: 6, dF: 7, lib: 8, mF: 9, fO: 10, zG: 11, gR: 12, feat: 13, rL: 14 }, NG = 15;
  const BACK = [0, 1, 2, 3, 4], PAL = ['violet', 'blue', 'green', 'orange', 'ink'];
  const CON = { spk: [0, 1], pri: [0, 2, 8], enc: [1, 3, 13], prod: [2, 3, 4], path: [4, 5, 11], dec: [5, 6, 7], mem: [6, 9], fuse: [7, 8, 9, 10], out: [10], sg: [11, 13], flow: [11, 12], inp: [13], roll: [12, 14], lik: [14] };
  /* a path through nodes [x, y, tx, ty], one cubic between neighbours; N samples, closer together in the turns: x, y, share of the way */
  function trace(nodes, P, o) {
    const q = [], m = 40;
    for (let i = 1; i < nodes.length; i++) {
      const [x0, y0, ax, ay] = nodes[i - 1], [x1, y1, bx, by] = nodes[i], dx = x1 - x0, dy = y1 - y0;
      const ha = 0.55 * Math.max(Math.abs(ax * dx + ay * dy), 8), hb = 0.55 * Math.max(Math.abs(bx * dx + by * dy), 8);
      const c0 = x0 + ax * ha, d0 = y0 + ay * ha, c1 = x1 - bx * hb, d1 = y1 - by * hb;
      for (let k = i > 1 ? 1 : 0; k <= m; k++) { const u = k / m, v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u; q.push(a * x0 + b * c0 + c * c1 + d * x1, a * y0 + b * d0 + c * d1 + d * y1); }
    }
    const n = q.length / 2, len = new Float32Array(n), met = new Float32Array(n);
    let was = null;
    for (let i = 1; i < n; i++) {
      const dx = q[2 * i] - q[2 * i - 2], dy = q[2 * i + 1] - q[2 * i - 1], l = Math.hypot(dx, dy), an = Math.atan2(dy, dx);
      let turn = was === null || l < 1e-3 ? 0 : Math.abs(an - was); if (turn > Math.PI) turn = 2 * Math.PI - turn;
      if (l > 1e-3) was = an;
      len[i] = len[i - 1] + l; met[i] = met[i - 1] + l + 110 * turn;
    }
    for (let k = 0, i = 1; k < N; k++) {
      const s = met[n - 1] * k / (N - 1);
      while (i < n - 1 && met[i] < s) i++;
      const f = clamp((s - met[i - 1]) / (met[i] - met[i - 1] || 1)), e = o + 4 * k;
      P[e] = lerp(q[2 * i - 2], q[2 * i], f); P[e + 1] = lerp(q[2 * i - 1], q[2 * i + 1], f); P[e + 2] = lerp(len[i - 1], len[i], f) / len[n - 1];
    }
  }
  function weaveCloth(name) {
    const p = X[name], d = p.d, R = L.R, T = p.T, W = p.S, wide = L.wide, n8 = d.d, H = d.nHi, th = [], rows = [];
    const row = (A, n, w) => { const i0 = rows.length; for (let r = 0; r < n; r++) { const v = new Float32Array(W); for (let t = 0; t < w; t++) v[t] = A[r * w + t]; rows.push(v); } return i0; };
    const add = (g, v, ca, cb, nodes, o) => th.push(Object.assign({ g, row: v, ca, cb, nodes, r: 0.5, lag: 3, ug: 0 }, o));
    /* a place on an edge of a panel and the direction of a thread that leaves (o) or enters (i) there; a, b: the stretch it uses, 0 to 1 */
    const port = (k, side, io, n, a = 0.04, b = 0.96) => {
      const [x, y, w, h] = R[k], s = io === 'o' ? 1 : -1, hz = side === 'L' || side === 'R', e = even(n, hz ? y + h * a : x + w * a, hz ? y + h * b : x + w * b);
      const fx = side === 'R' ? x + w + 3 : x - 3, fy = side === 'B' ? y + h + 3 : y - 3, tx = side === 'R' ? s : side === 'L' ? -s : 0, ty = side === 'B' ? s : side === 'T' ? -s : 0;
      return i => (hz ? [fx, e(i), tx, ty] : [e(i), fy, tx, ty]);
    };
    const line = (k, side, io, off = 0) => { const [x, y, w, h] = R[k], f = rowY(p, h), s = io === 'o' ? 1 : -1; return i => [side === 'R' ? x + w + 3 : x - 3, y + f(i + off), side === 'R' ? s : -s, 0]; };

    const y8 = new Float32Array(H * T), big = name === 'flip' ? 3.4 : 1;
    for (let r = 0; r < H; r++) for (let t = 0; t < T; t++) y8[r * T + t] = Math.min(1, p.y[r * (d.T + d.F) + t] / big);
    const sp = row(y8, H, T), za = row(span(p.a, n8, T), n8, T), zb = row(span(p.b, n8, T), n8, T), zz = row(span(p.z, n8, T), n8, T), lag = name === 'reach' ? 3 : 7;
    /* first the threads that hang from the moving state: they are laid again in every frame */
    const pOut = wide ? port('prod', 'R', 'o', n8, 0.5 / n8, 1 - 0.5 / n8) : port('prod', 'B', 'o', n8, 0.5 / n8, 1 - 0.5 / n8), pIn = wide ? port('prod', 'L', 'i', n8, 0.5 / n8, 1 - 0.5 / n8) : port('prod', 'T', 'i', n8, 0.5 / n8, 1 - 0.5 / n8);
    for (let i = 0; i < n8; i++) add(G.zIn, zz + i, 0, 0, null, { from: pOut(i), lag: lag * 0.6 });
    if (name === 'reach') { const e = port('dec', wide ? 'B' : 'T', 'i', n8, 0.03, 0.97); for (let i = 0; i < n8; i++) add(G.zD, zz + i, 0, 1, null, { to: e(i), lag }); }
    else { const e = port('flow', 'T', 'i', n8, 0.1, 0.9); for (let i = 0; i < n8; i++) add(G.zG, zz + i, 0, 2, null, { to: e(i), lag, ug: 0.58, r: 0.7, off: (i - (n8 - 1) / 2) * 2.6 }); }
    const nd = th.length;
    /* the backbone */
    if (wide) {
      const s = line('spk', 'R', 'o'), a = port('pri', 'L', 'i', H, 0.02, 0.98), b = port('enc', 'L', 'i', H, 0.02, 0.98);
      for (let i = 0; i < H; i++) { add(G.spP, sp + i, 0, 0, [s(i), a(i)], { lag }); add(G.spE, sp + i, 0, 0, [s(i), b(i)], { lag }); }
    } else {
      const s = port('spk', 'B', 'o', H, 0.01, 0.46), s2 = port('spk', 'B', 'o', H, 0.54, 0.99), a = port('pri', 'T', 'i', H), b = port('enc', 'T', 'i', H);
      for (let i = 0; i < H; i++) { add(G.spP, sp + i, 0, 0, [s(i), a(i)], { lag }); add(G.spE, sp + i, 0, 0, [s2(i), b(i)], { lag }); }
    }
    { const a = port('pri', wide ? 'R' : 'B', 'o', n8, 0.07, 0.93), b = port('enc', wide ? 'R' : 'B', 'o', n8, 0.07, 0.93); for (let i = 0; i < n8; i++) { add(G.prP, za + i, 0, 0, [a(i), pIn(i)], { lag }); add(G.enP, zb + i, 0, 0, [b(i), pIn(i)], { lag }); } }
    if (name === 'reach') {
      const nh = d.nHo, rt = row(p.rate, p.n, W), mm = row(p.mem, nh, T), lb = row(p.L, p.n, W), ot = row(p.out, p.n, W), me = i => (i === d.follow ? { r: 0.95, ca: 4, cb: 4 } : {});
      const o = line('dec', 'R', 'o'), mi = port('mem', 'L', 'i', nh, 0.14, 0.86), fi = line('fuse', 'L', 'i');
      for (let i = 0; i < nh; i++) add(G.dM, rt + H + i, 1, 1, [o(H + i), mi(i)], Object.assign({ lag: 2 }, me(i)));
      if (wide) {
        const mo = port('mem', 'R', 'o', nh, 0.14, 0.86), [mx, , mw] = R.mem, a = port('pri', 'T', 'o', p.n), b = port('fuse', 'T', 'i', p.n);
        for (let i = 0; i < H; i++) { const y = L.yHi + (i - H / 2) * 0.2; add(G.dF, rt + i, 1, 1, [o(i), [mx + 10, y, 1, 0], [mx + mw - 10, y, 1, 0], fi(i)], { lag: 4 }); }
        for (let i = 0; i < nh; i++) add(G.mF, mm + i, 1, 1, [mo(i), fi(H + i)], Object.assign({ lag: 2 }, me(i)));
        for (let i = 0; i < p.n; i++) { const y = L.yLib + (i - p.n / 2) * 0.17, s = a(i), e = b(p.n - 1 - i), c = s[1] - y; add(G.lib, lb + i, 0, 1, [s, [s[0] + c, y, 1, 0], [e[0] - c, y, 1, 0], e], { lag: 5 }); }
      } else {
        const a = port('dec', 'B', 'o', H, 0.02, 0.98), b = port('fuse', 'T', 'i', H, 0.02, 0.7), mo = port('mem', 'B', 'o', nh, 0.06, 0.6), e = port('fuse', 'T', 'i', nh, 0.76, 0.98), s = port('pri', 'L', 'o', p.n), f = port('fuse', 'L', 'i', p.n);
        for (let i = 0; i < H; i++) add(G.dF, rt + i, 1, 1, [a(i), b(i)]);
        for (let i = 0; i < nh; i++) add(G.mF, mm + i, 1, 1, [mo(i), e(i)], me(i));
        for (let i = 0; i < p.n; i++) { const x = -7 + (i - p.n / 2) * 0.08, q = s(i), g = f(p.n - 1 - i), c = 9; add(G.lib, lb + i, 0, 1, [q, [x, q[1] + c, 0, 1], [x, g[1] - c, 0, 1], g], { lag: 5 }); }
      }
      const fo = line('fuse', 'R', 'o'), oi = line('out', 'L', 'i');
      for (let i = 0; i < p.n; i++) add(G.fO, ot + i, 1, 1, [fo(i), oi(i)], Object.assign({ lag: 1.4 }, i >= H ? me(i - H) : {}));
    } else {
      const rr = row(span(p.g, n8, T), n8, T), nf = 48, q = Math.floor(256 / nf), f8 = new Float32Array(nf * T);
      let mx = 0;
      for (let i = 0; i < nf; i++) for (let t = 1; t < T; t++) { const v = f8[i * T + t] = Math.abs(p.h[i * q * T + t] - p.h[i * q * T + t - 1]); mx = Math.max(mx, v); }
      const ff = row(f8.map(v => Math.min(1, v / mx * 1.6)), nf, T);
      const a = port('flow', 'R', 'o', n8, 0.16, 0.84), b = port('roll', 'L', 'i', n8, 0.08, 0.92), c = port('roll', wide ? 'R' : 'B', 'o', n8, 0.08, 0.92), e = port('lik', wide ? 'L' : 'T', 'i', n8, 0.12, 0.88);
      for (let i = 0; i < n8; i++) { add(G.gR, rr + i, 2, 2, [a(i), b(i)], { lag: 6, r: 0.7 }); add(G.rL, rr + i, 2, 2, [c(i), e(i)], { lag: 6, r: 0.7 }); }
      if (wide) {
        const s = port('enc', 'B', 'o', nf), g = port('inp', 'B', 'i', nf, 0.03, 0.42);
        for (let i = 0; i < nf; i++) { const y = L.yFeat - (i - nf / 2) * 0.22, u = s(i), v = g(nf - 1 - i), k = y - u[1]; add(G.feat, ff + i, 0, 3, [u, [u[0] + k, y, 1, 0], [v[0] - k, y, 1, 0], v], { lag: 9, ug: 0.36 }); }
      } else {
        const s = port('enc', 'R', 'o', nf), g = port('inp', 'R', 'i', nf);
        for (let i = 0; i < nf; i++) { const x = L.W + 8 - (i - nf / 2) * 0.1, u = s(i), v = g(nf - 1 - i); add(G.feat, ff + i, 0, 3, [u, [x, u[1] + 9, 0, 1], [x, v[1] - 9, 0, 1], v], { lag: 9, ug: 0.8 }); }
      }
    }
    const n = th.length, P = new Float32Array(n * N * 4), A = new Float32Array(n * 8), Wd = W + 2, V = new Uint8Array(rows.length * Wd);
    th.forEach((t, i) => {
      if (t.nodes) {
        const o = i * N * 4, ax = wide ? 0 : 1, at = L.gate2[ax]; trace(t.nodes, P, o);
        if (t.g === G.feat) for (let k = N - 1; k > 0; k--) { const a = P[o + 4 * k - 4 + ax], b = P[o + 4 * k + ax]; if (a <= at && b >= at) { t.ug = lerp(P[o + 4 * k - 2], P[o + 4 * k + 2], (at - a) / (b - a || 1)); break; } }
      } else for (let k = 0; k < N; k++) P[(i * N + k) * 4 + 2] = k / (N - 1);
      A.set([t.g, t.row, t.ca, t.cb, t.r, t.lag, t.ug, (i * 0.61803) % 1], i * 8);
    });
    rows.forEach((v, r) => { for (let t = 0; t < W; t++) V[r * Wd + t + 1] = Math.round(clamp(v[t]) * 255); });
    return { name, n, nd, th, P, A, V, Wd, rows: rows.length, tex: null, g: new Float32Array(NG * 4), aim: new Float32Array(NG * 4), first: true };
  }
  const frameOf = (p, w, h) => { const k = Math.min(w / p.d.pathAsp[0], h / p.d.pathAsp[1]) / 2; return [v => w / 2 + v * k, v => h / 2 - v * k]; };
  /* the state in figure coordinates, and the threads that hang from it */
  function bead() { const p = X[S.p], [x, y, w, h] = L.R.path, [fx, fy] = frameOf(p, w, h), [a, b] = pt(p.pts, S.t); return [x + fx(a), y + fy(b)]; }
  function hang(C, bx, by) {
    const P = C.P, g = L.R.sg, gx = g[0] + g[2] / 2, gy = g[1] + g[3] / 2;
    const lay = (o, k0, k1, x0, y0, tx0, ty0, x1, y1, tx1, ty1) => {
      const dx = x1 - x0, dy = y1 - y0, ha = 0.5 * Math.abs(tx0 * dx + ty0 * dy), hb = 0.5 * Math.abs(tx1 * dx + ty1 * dy), c0 = x0 + tx0 * ha, d0 = y0 + ty0 * ha, c1 = x1 - tx1 * hb, d1 = y1 - ty1 * hb;
      for (let k = k0; k <= k1; k++) { const u = (k - k0) / (k1 - k0), v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u, e = o + 4 * k; P[e] = a * x0 + b * c0 + c * c1 + d * x1; P[e + 1] = a * y0 + b * d0 + c * d1 + d * y1; }
    };
    for (let i = 0; i < C.nd; i++) {
      const q = C.th[i], o = i * N * 4;
      if (q.from) { const [x, y, tx, ty] = q.from; lay(o, 0, N - 1, x, y, tx, ty, bx, by, tx, ty); }
      else if (q.off === undefined) { const [x, y, tx, ty] = q.to; lay(o, 0, N - 1, bx, by, tx, ty, x, y, tx, ty); }
      else { const [x, y, tx, ty] = q.to, m = 28; lay(o, 0, m, bx, by, 0, 1, gx + q.off, gy, 0, 1); lay(o, m, N - 1, gx + q.off, gy, 0, 1, x, y, tx, ty); }
    }
  }

  const VS = `#version 300 es
precision highp float;precision highp int;
in float z;uniform highp sampler2D uP,uA;uniform vec3 uRes;uniform vec4 uG[${NG}];uniform float uAx;
out float d;out float u;out float w;flat out vec4 a;flat out vec4 b;flat out vec4 g;
void main(){
  int th=gl_InstanceID,i=gl_VertexID/2;
  a=texelFetch(uA,ivec2(0,th),0);b=texelFetch(uA,ivec2(1,th),0);g=uG[int(a.x)];
  if(g.x<.004){gl_Position=vec4(2.,2.,2.,1.);d=u=w=0.;return;}
  vec4 p=texelFetch(uP,ivec2(i,th),0);vec2 m=texelFetch(uP,ivec2(max(i-1,0),th),0).xy,n=texelFetch(uP,ivec2(min(i+1,${N - 1}),th),0).xy,t=n-m;
  float l=length(t);t=l>1e-4?t/l:vec2(1.,0.);
  d=(float(gl_VertexID%2)*2.-1.+z)*(b.x*2.+1.6);u=p.z;p.xy+=vec2(-t.y,t.x)*d;w=mix(p.x,p.y,uAx);p.x+=uRes.z;
  gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.);
}`;
  const FS = `#version 300 es
precision highp float;
in float d;in float u;in float w;flat in vec4 a;flat in vec4 b;flat in vec4 g;
uniform sampler2D uS;uniform vec2 uSz;uniform float uTau,uT,uRev,uOpen;uniform vec3 uC[5],uPink;
out vec4 o;
void main(){
  float v=texture(uS,vec2((uTau-u*b.y+1.5)/uSz.x,(a.y+.5)/uSz.y)).r*g.y;
  float r=b.x*(.62+.72*v),k=(1.-smoothstep(r-.4,r+.6,abs(d)))*mix(a.z>3.5?.5:.17,.92,v*v)*g.x;
  vec3 q=mix(uC[int(a.z)],uC[int(a.w)],smoothstep(.1,.9,u));
  if(g.z>.01){
    float e0=b.z*(1.-uOpen),on=smoothstep(e0-.02,e0+.02,u)*g.z,f=fract(u*1.4+uT*.6+b.w*.3),e=smoothstep(0.,.04,f)*smoothstep(.4,.05,f)*on;
    q=mix(q,uPink,clamp(.6*on+e,0.,1.));k=max(k*(1.-.45*on),(1.-smoothstep(b.x+.1,b.x+1.1,abs(d)))*(e+.1*on));
  }
  k*=1.-smoothstep(uRev-120.,uRev,w);
  o=vec4(q*k,k);
}`;
  function loom(cv) {
    const C = { ok: false };
    let gl = null, prog = null, loc = null;
    const tex = f => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
    function build() {
      try { gl = U.NOGL ? null : cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, depth: false, stencil: false, failIfMajorPerformanceCaveat: true }); } catch (e) { gl = null; }
      if (!gl) return;
      const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
      prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
      gl.bindAttribLocation(prog, 0, 'z');
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.warn('loom', gl.getProgramInfoLog(prog)); gl = null; return; }
      gl.useProgram(prog);
      loc = {}; ['uP', 'uA', 'uS', 'uRes', 'uG', 'uSz', 'uTau', 'uT', 'uRev', 'uOpen', 'uC', 'uPink', 'uAx'].forEach(n => { loc[n] = gl.getUniformLocation(prog, n); });
      gl.uniform1i(loc.uP, 0); gl.uniform1i(loc.uA, 1); gl.uniform1i(loc.uS, 2);
      gl.bindVertexArray(gl.createVertexArray());
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(2 * N), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, 0);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      C.ok = true;
    }
    const load = c => {
      c.tex = [tex(gl.NEAREST)]; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, c.n, 0, gl.RGBA, gl.FLOAT, c.P);
      c.tex.push(tex(gl.NEAREST)); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 2, c.n, 0, gl.RGBA, gl.FLOAT, c.A);
      c.tex.push(tex(gl.LINEAR)); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, c.Wd, c.rows, 0, gl.RED, gl.UNSIGNED_BYTE, c.V);
    };
    C.drop = c => { if (C.ok && c && c.tex) { c.tex.forEach(t => gl.deleteTexture(t)); c.tex = null; } };
    /* list: [cloth, time in bins] */
    C.draw = (list, time) => {
      const k = Math.min(2, window.devicePixelRatio || 1), W = Math.round((L.W + 2 * L.m) * k), H = Math.round(L.H * k);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform3f(loc.uRes, L.W + 2 * L.m, L.H, L.m); gl.uniform1f(loc.uT, time); gl.uniform1f(loc.uRev, S.rev); gl.uniform1f(loc.uOpen, S.op); gl.uniform1f(loc.uAx, L.wide ? 0 : 1);
      gl.uniform3fv(loc.uC, PAL.flatMap(c => U.C[c].slice(0, 3).map(v => v / 255))); gl.uniform3fv(loc.uPink, U.C.pink.slice(0, 3).map(v => v / 255));
      for (const [c, tau] of list) {
        if (!c.tex) load(c);
        c.tex.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
        gl.activeTexture(gl.TEXTURE0); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, c.nd, gl.RGBA, gl.FLOAT, c.P.subarray(0, c.nd * N * 4));
        gl.uniform2f(loc.uSz, c.Wd, c.rows); gl.uniform1f(loc.uTau, tau); gl.uniform4fv(loc.uG, c.g);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * N, c.n);
      }
    };
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); C.ok = false; for (const k in cloth) cloth[k].tex = null; plainT.still = null; wake(); });
    cv.addEventListener('webglcontextrestored', () => { build(); cvP.getContext('2d').clearRect(0, 0, cvP.width, cvP.height); wake(); });
    build();
    return C;
  }
  /* the same threads without WebGL: the fixed ones once per trial, the ones on the state in every frame */
  const plainT = { still: null };
  function drawPlain(cv, list) {
    const k = Math.min(2, window.devicePixelRatio || 1), W = Math.round((L.W + 2 * L.m) * k), H = Math.round(L.H * k), key = list.map(l => l[0].name).join() + W + 'x' + H + S.sel + S.pin + S.train + S.open;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const lines = (ctx, c, i0, i1) => {
      ctx.setTransform(k, 0, 0, k, L.m * k, 0); ctx.lineWidth = 1;
      for (let i = i0; i < i1; i++) {
        const t = c.th[i], g = c.aim[t.g * 4], o = i * N * 4, hot = c.aim[t.g * 4 + 2] > 0;
        if (g < 0.01) continue;
        ctx.strokeStyle = U.col(hot ? 'pink' : PAL[t.ca], (hot ? 0.6 : t.ca === 4 ? 0.6 : 0.26) * g);
        if (!hot && t.ca !== t.cb) { const q = ctx.createLinearGradient(c.P[o], c.P[o + 1], c.P[o + (N - 1) * 4], c.P[o + (N - 1) * 4 + 1]); q.addColorStop(0.1, U.col(PAL[t.ca], 0.3 * g)); q.addColorStop(0.9, U.col(PAL[t.cb], 0.3 * g)); ctx.strokeStyle = q; }
        ctx.beginPath(); for (let j = 0; j < N; j++) ctx[j ? 'lineTo' : 'moveTo'](c.P[o + 4 * j], c.P[o + 4 * j + 1]);
        ctx.stroke();
      }
    };
    if (plainT.key !== key || !plainT.still) { const s = plainT.still = document.createElement('canvas'); s.width = W; s.height = H; plainT.key = key; const c2 = s.getContext('2d'); for (const [c] of list) lines(c2, c, c.nd, c.n); }
    const ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H); ctx.drawImage(plainT.still, 0, 0);
    for (const [c] of list) lines(ctx, c, 0, c.nd);
  }

  /* ================================================================ drawing helpers */
  const ratio = () => Math.min(2, window.devicePixelRatio || 1);
  const mix = (a, b, t) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t);
  const ramp = k => { const c = U.C[k]; return [mix(c, U.C.bg, 0.5), mix(c, U.C.ink, k === 'green' ? 0.22 : 0.36)]; };
  const stash = new Map();
  const keep = (id, w, h, paint) => {
    const k = ratio(), key = id + '|' + w + '|' + h + '|' + k;
    if (stash.has(key)) return stash.get(key);
    const cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    const c = cv.getContext('2d'), im = c.createImageData(cv.width, cv.height);
    paint(im.data, cv.width, cv.height, k); c.putImageData(im, 0, 0); stash.set(key, cv);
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
  /* more rows than pixels: a plain picture */
  const cloak = (id, V, n, T, w, h, col) => keep(id, w, h, (q, W, H) => {
    const lo = mix(col, U.C.bg, 0.2), hi = mix(col, U.C.ink, 0.3);
    for (let j = 0; j < H; j++) {
      const r = Math.min(n - 1, Math.floor((j + 0.5) / H * n));
      for (let i = 0; i < W; i++) { const v = clamp((tap(V, T, r, (i + 0.5) / W * T - 0.5) + 1) / 2), e = (j * W + i) * 4; q[e] = lerp(lo[0], hi[0], v); q[e + 1] = lerp(lo[1], hi[1], v); q[e + 2] = lerp(lo[2], hi[2], v); q[e + 3] = 255 * v * v * (1.6 - 0.6 * v); }
    }
  });
  /* what has been woven is dark; what is still to come is pale */
  function woven(ctx, img, w, h, x) {
    x = clamp(x, 0, w);
    ctx.globalAlpha = 0.3; ctx.drawImage(img, 0, 0, w, h); ctx.globalAlpha = 1;
    if (x > 0.5) { const k = img.width / w; ctx.drawImage(img, 0, 0, x * k, img.height, 0, 0, x, h); }
  }
  const upright = (ctx, x, y0, y1, c) => { ctx.strokeStyle = c; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); };
  const dot = (ctx, x, y, r, c, ring) => { ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); if (ring) { ctx.lineWidth = ring; ctx.strokeStyle = U.col('bg'); ctx.stroke(); } ctx.fillStyle = c; ctx.fill(); };
  const corner = (ctx, x, y) => { dot(ctx, x, y, 3.5, U.col('ink'), 2.5); dot(ctx, x, y, 1.9, U.col('bg')); };
  const run = (ctx, A, o, n, fx, fy) => { ctx.beginPath(); for (let i = 0; i < n; i++) ctx[i ? 'lineTo' : 'moveTo'](fx(A[o + 2 * i]), fy(A[o + 2 * i + 1])); };
  const poly = (ctx, n, fx, fy) => { ctx.beginPath(); for (let j = 0; j < n; j++) ctx[j ? 'lineTo' : 'moveTo'](fx(j), fy(j)); };

  /* ================================================================ panels: still(ctx, w, h, p) once, live(ctx, w, h, p, t, now) in every frame */
  function heat(ctx, w, h, p, t, key, V, c) {
    woven(ctx, engrave(key + p.name, V, p.n, p.S, w, h, p.d.nHi, ramp(c)), w, h, (t + 0.5) / p.S * w);
    if (p.S > p.T) upright(ctx, p.T / p.S * w, -4, h + 4, U.col('line'));
    upright(ctx, (Math.min(t, p.S - 1) + 0.5) / p.S * w, -5, h + 5, U.col(c, 0.8));
  }
  const K = {
    spk: {
      still(ctx, w, h, p) {
        const d = p.d, all = d.T + d.F, cw = w / p.S, ry = rowY(p, h), k = (h - GAP) / p.n, tw = clamp(cw * 0.56, 0.9, 1.9);
        ctx.fillStyle = U.col('ink', 0.05);
        for (let r = 0; r < d.nHi; r++) ctx.fillRect(0, ry(r) - 0.25, d.T * cw, 0.5);
        for (let r = 0; r < p.n; r++) for (let t = 0; t < p.S; t++) {
          const c = p.y[r * all + t];
          if (!c) continue;
          ctx.fillStyle = r < d.nHi && t < d.T ? U.col('ink', p.name === 'flip' ? (c > 1 ? 0.88 : 0.6) : c > 1 ? 1 : 0.86) : U.col('ink3', r < d.nHi ? 0.36 : 0.62);
          ctx.fillRect((t + 0.5) * cw - tw / 2, ry(r) - k * 0.38, tw, k * 0.76);
        }
        if (p.S > d.T) upright(ctx, d.T * cw, -4, h + 4, U.col('line'));
      },
      live(ctx, w, h, p, t) {
        const d = p.d, all = d.T + d.F, cw = w / p.S, ry = rowY(p, h), k = (h - GAP) / p.n, back = p.name === 'reach' ? 6 : 3;
        if (t < d.T) for (let i = Math.max(0, Math.floor(t) - back + 1); i <= t; i++) {
          const a = 1 - (t - i) / back;
          ctx.fillStyle = U.col('violet', a);
          for (let r = 0; r < d.nHi; r++) if (p.y[r * all + i]) ctx.fillRect((i + 0.5) * cw - 0.8 - a, ry(r) - k * 0.38 - a * 0.4, 1.6 + 2 * a, k * 0.76 + a * 0.8);
        }
        upright(ctx, (Math.min(t, p.S - 1) + 0.5) * cw, -5, h + 5, U.col('violet', 0.8));
      }
    },
    pri: {
      box(p, w, h) { const a = p.d.libAsp, H = h - 34, k = Math.min(w / a[0], H / a[1]) / 2; return [v => w / 2 + v * k, v => H / 2 - v * k]; },
      still(ctx, w, h, p) {
        const [fx, fy] = this.box(p, w, h), n = p.hot.length, T = p.d.lib.n[1], re = p.name === 'reach', cw = w / n, bw = Math.min(5, cw * 0.6);
        /* direction as in the tasks; the condition that the spikes pick wears the colour of the backbone */
        const col = (c, a) => (re && c !== p.best ? U.cyc(p.d.cond[c][0] * Math.PI / 180, a) : U.col('violet', a));
        ctx.lineCap = ctx.lineJoin = 'round';
        for (let c = 0; c < n; c++) if (c !== p.best) {
          run(ctx, p.lib, c * T * 2, T, fx, fy); ctx.strokeStyle = col(c, re ? 0.55 : 0.24); ctx.lineWidth = 1;
          ctx.setLineDash(re && p.d.cond[c][1] ? [1.6, 2.8] : []); ctx.stroke(); ctx.setLineDash([]);
        }
        run(ctx, p.lib, p.best * T * 2, T, fx, fy); ctx.strokeStyle = U.col('bg'); ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = col(p.best, 1); ctx.lineWidth = 2.4; ctx.stroke();
        for (let c = 0; c < n; c++) { ctx.fillStyle = col(c, c === p.best ? 1 : 0.55); ctx.fillRect((c + 0.5) * cw - bw / 2, h - 2 - 24 * p.hot[c], bw, 2 + 24 * p.hot[c]); }
      },
      live(ctx, w, h, p, t) {
        const [fx, fy] = this.box(p, w, h), T = p.d.lib.n[1], q = pt(p.lib.subarray(p.best * T * 2, (p.best + 1) * T * 2), clamp(t / (p.T - 1)) * (T - 1));
        dot(ctx, fx(q[0]), fy(q[1]), 4, U.col('ink'), 3);
      }
    },
    enc: {
      live(ctx, w, h, p, t) {
        woven(ctx, cloak('enc' + p.name, p.h, 256, p.T, w, h, U.C.violet), w, h, (t + 0.5) / p.T * w);
        if (t < p.T) upright(ctx, (t + 0.5) / p.T * w, -5, h + 5, U.col('violet', 0.8));
      }
    },
    prod: {
      live(ctx, w, h, p, t) {
        const n = p.d.d, T = p.T, tt = Math.min(t, T - 1), up = !L.wide, len = up ? w : h, dep = up ? h : w, k = len / n, th = Math.min(6, k * 0.5), s = dep / 2 * 0.96, at = v => dep / 2 + Math.sign(v) * Math.pow(Math.abs(v), 0.6) * s;
        /* on narrow screens the bars stand upright; the axis has a root scale, so that small states show */
        const bar = (a, b, y, c) => { const lo = Math.min(a, b), wd = Math.max(0.6, Math.abs(b - a)); ctx.fillStyle = c; if (up) ctx.fillRect(y - th / 2, dep - lo - wd, th, wd); else ctx.fillRect(lo, y - th / 2, wd, th); };
        ctx.globalAlpha = t >= T ? clamp(1 - (t - T) / 2, 0.25, 1) : 1;
        ctx.fillStyle = U.col('line'); if (up) ctx.fillRect(0, dep / 2 - 0.5, w, 1); else ctx.fillRect(dep / 2 - 0.5, 0, 1, h);
        for (let i = 0; i < n; i++) {
          const y = (i + 0.5) * k, u = tap(p.a, T, i, tt), x1 = at(u), x2 = at(u + tap(p.b, T, i, tt));
          bar(dep / 2, x1, y, U.col('violet', 0.34)); bar(x1, x2, y, U.col('violet'));
          dot(ctx, up ? y : x2, up ? dep - x2 : y, Math.min(3, k * 0.34), U.col('ink'));
        }
        ctx.globalAlpha = 1;
      }
    },
    path: {
      still(ctx, w, h, p) {
        const [fx, fy] = frameOf(p, w, h), re = p.name === 'reach', [n, m] = p.d.ctx.n;
        ctx.lineCap = ctx.lineJoin = 'round';
        for (let i = 0; i < n; i++) { run(ctx, p.ctx, i * m * 2, m, fx, fy); ctx.strokeStyle = re ? U.cyc(p.d.ctxDir[i] * Math.PI / 180, 0.36) : U.col('violet', 0.16); ctx.lineWidth = 0.8; ctx.stroke(); }
        if (!re) p.d.cent.forEach(c => corner(ctx, fx(c[0]), fy(c[1])));
        run(ctx, p.pts, 0, p.T, fx, fy); ctx.strokeStyle = U.col('ink', 0.3); ctx.lineWidth = 1.2; ctx.stroke();
      },
      live(ctx, w, h, p, t) {
        const [fx, fy] = frameOf(p, w, h), T = p.T, q = pt(p.pts, t), m = Math.floor(Math.min(t, T - 1)) + 1;
        ctx.lineCap = ctx.lineJoin = 'round';
        run(ctx, p.pts, 0, m, fx, fy); if (t < T - 1) ctx.lineTo(fx(q[0]), fy(q[1]));
        ctx.strokeStyle = U.col('bg'); ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = U.col('ink'); ctx.lineWidth = 2.2; ctx.stroke();
        if (t > T - 1) { run(ctx, p.pts, (T - 1) * 2, Math.floor(t) - T + 2, fx, fy); ctx.lineTo(fx(q[0]), fy(q[1])); ctx.setLineDash([1, 4.6]); ctx.stroke(); ctx.setLineDash([]); }
        corner(ctx, fx(q[0]), fy(q[1])); dot(ctx, fx(q[0]), fy(q[1]), 5, U.col('ink'), 3); dot(ctx, fx(q[0]), fy(q[1]), 2, U.col('bg'));
      }
    },
    dec: { live(ctx, w, h, p, t) { heat(ctx, w, h, p, t, 'dec', p.rate, 'blue'); } },
    lik: { live(ctx, w, h, p, t) { heat(ctx, w, h, p, t, 'lik', p.rate, 'green'); } },
    out: {
      live(ctx, w, h, p, t) {
        heat(ctx, w, h, p, t, 'out', p.out, 'blue');
        const ry = rowY(p, h), cw = w / p.S, k = (h - GAP) / p.n;
        ctx.fillStyle = U.col('ink');
        for (let r = 0; r < p.n; r++) for (let i = r < p.d.nHi ? p.T : 0; i < Math.min(p.S, t + 0.5); i++) if (p.y[r * p.S + i]) ctx.fillRect((i + 0.5) * cw - 0.7, ry(r) - k * 0.5, 1.4, k);
      }
    },
    mem: {
      box(w, h) { const k = Math.min(w, h) / 2; return [v => w / 2 + v * k, v => h / 2 - v * k]; },
      still(ctx, w, h, p) {
        const [fx, fy] = this.box(w, h), C = p.cloud;
        ctx.fillStyle = U.col('blue', 0.2);
        for (let i = 0; i < C.length; i += 2) if (Math.abs(C[i]) < 0.995 && Math.abs(C[i + 1]) < 0.995) ctx.fillRect(fx(C[i]) - 0.45, fy(C[i + 1]) - 0.45, 0.9, 0.9);
      },
      live(ctx, w, h, p, t) {
        const [fx, fy] = this.box(w, h), T = p.T, tt = clamp(t, 0, T - 1), i = Math.min(T - 2, Math.floor(tt)), f = tt - i, q = pt(p.q, tt), x = fx(q[0]), y = fy(q[1]), al = t >= T ? clamp(1 - (t - T) / 2, 0.15, 1) : 1, nb = p.d.nbI.n[1];
        for (const [k, g] of [[i, 1 - f], [i + 1, f]]) if (g > 0.02) for (let j = 0; j < nb; j++) {
          const a = p.nbW[k * nb + j], e = p.nbI[k * nb + j] * 2, X1 = fx(p.cloud[e]), Y1 = fy(p.cloud[e + 1]), v = Math.min(1, 0.14 + 3.2 * a) * g * al;
          ctx.strokeStyle = U.col('blue', v * 0.6); ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(X1, Y1); ctx.stroke();
          dot(ctx, X1, Y1, 1 + 2.2 * Math.sqrt(a), U.col('blue', v));
        }
        ctx.globalAlpha = al; dot(ctx, x, y, 4.2, U.col('ink'), 2.6); ctx.globalAlpha = 1;
      }
    },
    fuse: {
      lane(p, r, i, h) {
        const T = p.S, k = h / 6; let lo = 1e9, hi = -1e9;
        for (const A of [p.ll, p.lL]) for (let t = 0; t < T; t++) { const v = Math.exp(A[r * T + t] * 10); lo = Math.min(lo, v); hi = Math.max(hi, v); }
        return (A, t) => (i + 1) * k - 4 - (Math.exp(A[r * T + t] * 10) - lo) / (hi - lo) * (k - 8);
      },
      still(ctx, w, h, p) {
        const T = p.S, fx = j => (j + 0.5) / T * w;
        ctx.lineJoin = 'round'; ctx.lineWidth = 1.1;
        p.six.forEach((r, i) => {
          const f = this.lane(p, r, i, h);
          poly(ctx, T, fx, j => f(p.ll, j)); for (let t = T - 1; t >= 0; t--) ctx.lineTo(fx(t), f(p.lL, t));
          ctx.closePath(); ctx.fillStyle = U.col('violet', 0.1); ctx.fill();
          poly(ctx, T, fx, j => f(p.lL, j)); ctx.strokeStyle = U.col('violet', 0.75); ctx.stroke();
          poly(ctx, T, fx, j => f(p.ll, j)); ctx.strokeStyle = U.col('blue', 0.6); ctx.stroke();
          if (i < 5) { ctx.fillStyle = U.col('line2'); ctx.fillRect(0, (i + 1) * h / 6 - 0.5, w, 1); }
        });
        upright(ctx, p.T / T * w, -4, h + 4, U.col('line'));
      },
      live(ctx, w, h, p, t) {
        const T = p.S, fx = j => (j + 0.5) / T * w, x = Math.min(t, T - 1), m = Math.floor(x), g = x - m;
        ctx.lineJoin = 'round';
        p.six.forEach((r, i) => {
          const f = this.lane(p, r, i, h), y = m < T - 1 ? lerp(f(p.lf, m), f(p.lf, m + 1), g) : f(p.lf, m);
          poly(ctx, m + 1, fx, j => f(p.lf, j)); ctx.lineTo(fx(x), y); ctx.strokeStyle = U.col('ink'); ctx.lineWidth = 1.7; ctx.stroke(); dot(ctx, fx(x), y, 2.2, U.col('ink'));
        });
        upright(ctx, fx(x), -5, h + 5, U.col('blue', 0.8));
      }
    },
    flow: {
      still(ctx, w, h, p) {
        const [fx, fy] = frameOf(p, w, h), [n, m] = p.d.flow.n;
        ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = 0.9;
        for (let i = 0; i < n; i++) { run(ctx, S.F ? p.pred : p.flow, i * m * 2, m, fx, fy); ctx.strokeStyle = U.col(S.F ? 'violet' : 'green', 0.42); ctx.stroke(); }
        p.ends[S.F].forEach(c => corner(ctx, fx(c[0]), fy(c[1])));
      },
      live(ctx, w, h, p, t, now) {
        const [fx, fy] = frameOf(p, w, h), [n, m] = p.d.flow.n, A = S.F ? p.pred : p.flow;
        if (!U.RM) for (let i = 0; i < n; i += 4) {
          const f = (now / 2600 + i * 0.38197) % 1, q = pt(A.subarray(i * m * 2, (i + 1) * m * 2), f * (2 - f) * (m - 1));
          dot(ctx, fx(q[0]), fy(q[1]), 1.5, U.col(S.F ? 'violet' : 'green', Math.sin(Math.PI * f)));
        }
        if (S.F) return;                                                    // the rollout belongs to the full flow
        const q = pt(p.gp, t);
        ctx.lineCap = ctx.lineJoin = 'round';
        run(ctx, p.gp, 0, Math.floor(clamp(t, 0, p.T - 1)) + 1, fx, fy); ctx.lineTo(fx(q[0]), fy(q[1])); ctx.strokeStyle = U.col('bg'); ctx.lineWidth = 4.4; ctx.stroke(); ctx.strokeStyle = U.col('green-ink'); ctx.lineWidth = 2; ctx.stroke();
        dot(ctx, fx(q[0]), fy(q[1]), 4.6, U.col('green-ink'), 3);
      }
    },
    roll: {
      lanes(p, w, h) {
        const n = p.d.d, T = p.T, m = Array.from({ length: n }, (_, i) => { let s = 0; for (let j = 0; j < T; j++) s += p.z[i * T + j] / T; return s; });
        return [j => (j + 0.5) / T * w, (A, i, j) => h * 0.08 + i * h * 0.84 / (n - 1) - (A[i * T + j] - m[i]) * h * 0.15];
      },
      still(ctx, w, h, p) {
        const [fx, fy] = this.lanes(p, w, h);
        ctx.lineJoin = 'round';
        for (let i = 0; i < p.d.d; i++) { poly(ctx, p.T, fx, j => fy(p.g, i, j)); ctx.strokeStyle = U.col('green', 0.26); ctx.lineWidth = 2; ctx.stroke(); poly(ctx, p.T, fx, j => fy(p.z, i, j)); ctx.strokeStyle = U.col('violet', 0.66); ctx.lineWidth = 1.2; ctx.stroke(); }
      },
      live(ctx, w, h, p, t) {
        const [fx, fy] = this.lanes(p, w, h), x = clamp(t, 0, p.T - 1), m = Math.floor(x);
        ctx.lineJoin = 'round'; ctx.strokeStyle = U.col('green'); ctx.lineWidth = 1.9;
        for (let i = 0; i < p.d.d; i++) { poly(ctx, m + 1, fx, j => fy(p.g, i, j)); if (m < p.T - 1) ctx.lineTo(fx(x), lerp(fy(p.g, i, m), fy(p.g, i, m + 1), x - m)); ctx.stroke(); }
        upright(ctx, fx(x), L.wide ? -5 : -B, L.wide ? h + B : h + 5, U.col('green-ink', 0.7));
      }
    },
    inp: {
      area(ctx, p, w, h, x) {
        const X1 = j => (j + 0.5) / p.T * w, Y = v => h - 1 - v / p.dMax * (h - 15), D1 = p.d.drive, m = Math.floor(x);
        ctx.beginPath(); ctx.moveTo(X1(0), h - 1); for (let j = 0; j <= m; j++) ctx.lineTo(X1(j), Y(D1[j])); if (m < p.T - 1) ctx.lineTo(X1(x), Y(lerp(D1[m], D1[m + 1], x - m))); ctx.lineTo(X1(x), h - 1); ctx.closePath();
      },
      still(ctx, w, h, p) {
        this.area(ctx, p, w, h, p.T - 1); ctx.fillStyle = U.col('orange', 0.26); ctx.fill();
        ctx.fillStyle = U.col('line'); ctx.fillRect(0, h - 1, w, 1);
        const at = {}; for (const [t, , s] of p.d.pulses) (at[t] = at[t] || []).push(s);
        ctx.fillStyle = U.col('ink');
        for (const t in at) at[t].forEach((s, i) => { const x = (+t + 0.5) / p.T * w, y = 2 + (i - (at[t].length - 1) / 2) * 7; ctx.beginPath(); ctx.moveTo(x, y - 3.4 * s); ctx.lineTo(x + 3.4, y + 2.6 * s); ctx.lineTo(x - 3.4, y + 2.6 * s); ctx.fill(); });
      },
      live(ctx, w, h, p, t) {
        const x = clamp(t, 0, p.T - 1);
        this.area(ctx, p, w, h, x); ctx.fillStyle = U.col('orange', 0.92); ctx.fill();
        upright(ctx, (x + 0.5) / p.T * w, L.wide ? -B : -5, L.wide ? h + 5 : h + B, U.col('green-ink', 0.7));
      }
    }
  };

  /* ================================================================ the figure's parts in the page */
  const B = 10;                                                             // canvases reach this far beyond their panel
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
  box.textContent = '';
  const cvT = mk('canvas', 'lm-t'), cvP = mk('canvas', 'lm-t');
  cvT.setAttribute('aria-hidden', 'true'); cvP.setAttribute('aria-hidden', 'true');
  box.append(cvP, cvT);
  const pane = {};
  for (const k in NAME) {
    const e = mk('button', 'pn pn-' + k), a = mk('canvas'), b = mk('canvas'), l = mk('span', 'nm', NAME[k]), t = TXT[WHO[k] || 'reach'][k];
    e.type = 'button'; e.setAttribute('aria-label', plain(NAME[k]) + '. ' + plain(t[1]));
    e.append(a, b, l); box.append(e);
    pane[k] = { e, a, b, l };
  }
  /* the two gates: a bar between two posts, across the threads that the head reads */
  const gates = U.svg('svg', { class: 'lm-g', 'aria-hidden': 'true' }, box);
  const mkGate = () => { const o = U.svg('g', {}, gates), s = U.svg('g', {}, o), e = U.svg('g', { class: 'gate' }, s); U.svg('line', { x1: -17, y1: 0, x2: 17, y2: 0, class: 'gbar' }, e); U.svg('circle', { cx: -17, cy: 0, r: 4, class: 'gpost' }, e); U.svg('circle', { cx: 17, cy: 0, r: 4, class: 'gpost' }, e); return { o, e }; };
  const gate1 = mkGate(), gate2 = mkGate();
  const nLib = mk('span', 'nt', 'condition library ' + M('L')), nFeat = mk('span', 'nt', 'features ' + M('h')), nSpk = mk('span', 'nt wr', 'gray: hidden from the model');
  box.append(nLib, nFeat, nSpk);
  const res = mk('label', 'sw lm-res'); res.innerHTML = '<input type="checkbox" checked><span>residual</span>';
  box.append(res);
  const over = mk('p', 'lm-over'); box.before(over);                        // narrow screens: the summary above the figure
  let live0 = null;

  function sheet(c, w, h) {
    const r = ratio(), W = Math.round((w + 2 * B) * r), H = Math.round((h + 2 * B) * r), ctx = c.getContext('2d');
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    ctx.setTransform(r, 0, 0, r, 0, 0); ctx.clearRect(0, 0, w + 2 * B, h + 2 * B); ctx.translate(B, B);
    return ctx;
  }
  function still(k) {
    const p = X[WHO[k] || S.p], [, , w, h] = L.R[k];
    if (K[k] && K[k].still) K[k].still(sheet(pane[k].a, w, h), w, h, p);
  }
  function live(k, now) {
    const f = K[k] && K[k].live;
    if (!f) return;
    const who = WHO[k] || S.p, p = X[who], [, , w, h] = L.R[k];
    f.call(K[k], sheet(pane[k].b, w, h), w, h, p, who === S.p ? S.t : p.S, now);
  }
  function place() {
    const W = Math.round(box.clientWidth), at = (e, x, y) => { e.style.left = x + 'px'; e.style.top = y + 'px'; };
    L = W >= 940 ? desk(W) : phone(W);
    fig.classList.toggle('tall', !L.wide); fig.classList.toggle('nar', L.wide && W < 1080);
    box.style.height = L.H + 'px';
    cvT.style.left = cvP.style.left = -L.m + 'px'; cvT.style.width = cvP.style.width = L.W + 2 * L.m + 'px';
    for (const k in pane) { const [x, y, w, h] = L.R[k], s = pane[k].e.style; at(pane[k].e, x, y); s.width = w + 'px'; s.height = h + 'px'; }
    const g = L.R.sg, R = L.R, [ax, ay, ar, as] = L.gate2;
    gates.setAttribute('viewBox', '0 0 ' + L.W + ' ' + L.H);
    gate1.o.setAttribute('transform', 'translate(' + (g[0] + g[2] / 2) + ' ' + (g[1] + g[3] / 2) + ')');
    gate2.o.setAttribute('transform', 'translate(' + ax + ' ' + ay + ') rotate(' + ar + ') scale(' + as + ')');
    if (L.wide) {
      nLib.innerHTML = 'condition library ' + M('L'); at(nLib, R.dec[0], 28); at(nFeat, R.flow[0], L.yFeat - 36); at(nSpk, 0, R.spk[1] + R.spk[3] + 12); nSpk.style.width = R.spk[2] + 'px';
      if (W < 1080) { const y = R.flow[1] + R.flow[3]; at(res, R.flow[0] + 92, y + 5); res.style.width = ''; at(nFeat, R.flow[0], L.yFeat + 11); }
      else { at(res, R.enc[0] + R.enc[2] + 34, R.flow[1] + 22); res.style.width = R.flow[0] - R.enc[0] - R.enc[2] - 46 + 'px'; }
      const [x, y, w] = L.read; at(read, x, y + box.offsetTop); read.style.width = w + 'px';
    } else {
      const [px, py, pw, ph] = R.path; nSpk.style.width = ''; at(nSpk, L.W - 188, R.spk[1] - 27); nLib.innerHTML = 'condition<br>library ' + M('L'); at(nLib, 3, py + ph - 24); at(nFeat, L.W - 78, py + ph - 22); at(res, R.flow[0], R.flow[1] + R.flow[3] + 6); res.style.width = '';
      read.style.width = read.style.left = read.style.top = '';
    }
    if (cloth && GL) for (const k in cloth) GL.drop(cloth[k]);
    cloth = { reach: weaveCloth('reach'), flip: weaveCloth('flip') };
    if (!GL) GL = loom(cvT);
    plainT.still = null; stash.clear();
    for (const k in pane) still(k);
    marks(); dirty = true;
  }

  /* ================================================================ what is lit */
  const sel = () => S.sel || S.pin;
  function marks() {
    const s = sel(), hit = S.train && S.open;
    for (const k in pane) {
      const c = pane[k].e.classList, back = !WHO[k];
      c.toggle('rest', !back && WHO[k] !== S.p); c.toggle('on', s === k); c.toggle('hit', hit && (back || WHO[k] === 'reach') && k !== 'spk');
      pane[k].e.setAttribute('aria-pressed', S.pin === k);
    }
    fig.classList.toggle('flip', S.p === 'flip');
    nLib.classList.toggle('rest', S.p !== 'reach'); nFeat.classList.toggle('rest', S.p !== 'flip'); res.classList.toggle('rest', S.p !== 'flip');
    [gate1, gate2].forEach(g => { g.e.classList.toggle('open', S.open); g.o.setAttribute('class', S.p === 'flip' ? '' : 'rest'); });
    for (const name in cloth) {
      const on = name === S.p, a = cloth[name].aim;
      for (let g = 0; g < NG; g++) {
        const back = BACK.includes(g), mine = s && CON[s].includes(g), head = S.train && on && (g >= G.zG || (S.open && back && g !== G.spP && g !== G.spE));
        a[4 * g] = on ? (back ? S.bk : 1) * (s && !mine ? 0.42 : 1) : back || !L.wide ? 0 : mine && WHO[s] === name ? 0.9 : 0.34;
        a[4 * g + 1] = on ? 1 : 0; a[4 * g + 2] = head ? 1 : 0;
      }
    }
    dirty = true;
  }
  let said = '';
  function tell() {
    const s = sel(), who = s && WHO[s] ? WHO[s] : S.p, q = s === 'flow' && S.F ? 'flow0' : s, t = S.train ? TXT[S.open ? 'open' : 'closed'] : TXT[who][q || 'over'];
    const key = S.train ? 'train' + S.open : who + (q || '');
    if (said !== key) {
      said = key;
      /* spoken only when the reader asked for it: a panel already carries its text in its own label */
      read.setAttribute('aria-live', s || (S.auto && !S.train) ? 'off' : 'polite');
      read.innerHTML = '<div class="lm-top"><p class="lm-h">' + t[0] + '</p><p class="lm-v" aria-hidden="true"></p></div><p class="lm-x">' + t[1] + '</p>' + (t[2] ? '<p class="lm-f">' + t[2] + '</p>' : !s && !S.train ? '<p class="lm-n">' + hint + '</p>' : '') + '<button class="lm-c" type="button" aria-label="Close">' + '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15"/></svg></button>';
      read.classList.toggle('has', !!(s || S.train));
      live0 = $('.lm-v', read); live0._f = S.train ? null : t[3]; live0._w = who; live0._s = '';
    }
    if (over._p !== S.p) { over._p = S.p; over.innerHTML = TXT[S.p].over[1] + ' <span>' + hint + '</span>'; }
    marks(); wake();
  }

  /* ================================================================ time */
  const play = $('#lmPlay'), slide = $('#lmT'), ms = $('#lmMs'), segs = $$('#lmProg button'), bGrad = $('#runGrad'), sgOff = $('#sgOff'), abl = $('#abl');
  let raf = 0, last = 0, shown = 0;
  const other = () => (S.p === 'reach' ? 'flip' : 'reach');
  function setProg(k, user) {
    if (user) S.auto = false;
    if (k === S.p || S.swap) return;
    const go = () => { S.p = k; S.t = U.RM ? (k === 'reach' ? 21 : 70) : 0; S.hold = 0; S.swap = false; S.bk = 1; for (const q in pane) if (!WHO[q]) still(q); cloth[k].first = true; box.classList.remove('swap'); segs.forEach(b => b.setAttribute('aria-pressed', b.dataset.p === k)); plainT.still = null; tell(); };
    if (U.RM) { go(); return; }
    S.swap = true; S.bk = 0; box.classList.add('swap'); marks(); wake();
    setTimeout(go, 230);
  }
  function setPlay(on) { S.play = on; play.classList.toggle('off', !on); play.setAttribute('aria-label', on ? 'Pause' : 'Play'); wake(); }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000), end = X[S.p].S - 1, far = (L.wide ? L.W : L.H) + 260;
    last = now;
    let busy = S.play || S.train;
    if (S.rev < far && S.go) { S.rev += dt * (L.wide ? 1000 : 900); busy = true; }
    if (!S.all) { S.all = S.rev >= far; for (const [e, at] of shows()) if (S.rev > at + 30) e.classList.add('in'); }
    if (S.play && !S.swap && S.rev > 260) {
      S.t += dt * RATE[S.p];
      if (S.t >= end) { S.t = end; S.hold += dt; if (S.hold > 2.2) { S.hold = 0; if (S.auto && !sel() && !S.train) setProg(other()); else S.t = 0; } }
    }
    const e = 1 - Math.exp(-dt * 9);
    if (Math.abs(S.op - (S.open ? 1 : 0)) > 0.004) { S.op += ((S.open ? 1 : 0) - S.op) * e; busy = true; } else S.op = S.open ? 1 : 0;
    for (const k in cloth) { const c = cloth[k]; for (let i = 0; i < c.g.length; i++) { const q = c.aim[i] - c.g[i]; if (Math.abs(q) > 0.004) { c.g[i] += q * (U.RM ? 1 : S.swap || c.first ? 1 - Math.exp(-dt * 16) : e); busy = true; } else c.g[i] = c.aim[i]; } }
    const [bx, by] = bead(), o = other(), list = L.wide ? [[cloth[o], X[o].S - 1], [cloth[S.p], S.t]] : [[cloth[S.p], S.t]];
    for (const [c] of list) hang(c, bx, by);
    if (GL.ok) GL.draw(list, now / 1000); else drawPlain(cvP, list);
    for (const k in pane) if (!WHO[k] || WHO[k] === S.p || (dirty && L.wide)) live(k, now);
    dirty = false;
    if (now - shown > 90 || !busy) {
      shown = now;
      const p = X[S.p], t = Math.min(S.t, end);
      if (document.activeElement !== slide || S.play) slide.value = Math.round(t / end * 1000);
      ms.textContent = Math.round(t) * p.d.bin + ' ms' + (S.p === 'reach' && t >= p.T ? ', forecast' : '');
      const f = live0._f, v = f ? f(live0._w === S.p ? S.t : 0) : '';
      if (v !== live0._s) { live0._s = v; live0.innerHTML = v; }
    }
    if (S.vis && busy) raf = requestAnimationFrame(frame);
  }
  const shows = () => { const i = L.wide ? 0 : 1, at = k => L.R[k][i]; return Object.keys(pane).map(k => [pane[k].e, at(k)]).concat([[nSpk, at('spk')], [nLib, at('dec')], [nFeat, at('flow')], [res, at('flow')], [gates, at('sg')]]); };
  function wake() { if (!raf && cloth) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  /* ================================================================ controls */
  play.addEventListener('click', () => { S.auto = false; if (!S.play && S.t >= X[S.p].S - 1) S.t = 0; setPlay(!S.play); });
  slide.addEventListener('input', () => { S.auto = false; setPlay(false); S.t = slide.value / 1000 * (X[S.p].S - 1); S.rev = 1e5; });
  segs.forEach(b => b.addEventListener('click', () => { if (S.train && b.dataset.p === 'reach') train(false); S.pin = null; setProg(b.dataset.p, true); tell(); }));
  for (const k in pane) {
    const e = pane[k].e;
    e.addEventListener('pointerenter', ev => { if (ev.pointerType === 'mouse') { S.sel = k; tell(); } });
    e.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse' && S.sel === k) { S.sel = null; tell(); } });
    e.addEventListener('focus', () => { if (e.matches(':focus-visible')) { S.sel = k; tell(); } });
    e.addEventListener('blur', () => { if (S.sel === k) { S.sel = null; tell(); } });
    e.addEventListener('click', () => { if (S.train) train(false); S.pin = S.pin === k ? null : k; if (WHO[k] && WHO[k] !== S.p) { S.pin = k; setProg(WHO[k], true); } tell(); });
  }
  const leave = () => { S.pin = S.sel = null; if (S.train) train(false); else tell(); };
  box.addEventListener('click', e => { if (e.target === box) leave(); });
  read.addEventListener('click', e => { if (e.target.closest('.lm-c')) leave(); });
  fig.addEventListener('keydown', e => { if (e.key === 'Escape') leave(); });
  $('input', res).addEventListener('change', e => { S.F = e.target.checked ? 0 : 1; still('flow'); if (S.p !== 'flip') setProg('flip', true); S.pin = 'flow'; tell(); });
  function train(on) { S.train = on; bGrad.setAttribute('aria-pressed', on); if (on) { S.pin = null; setProg('flip', true); } tell(); }
  bGrad.addEventListener('click', () => train(!S.train));
  sgOff.addEventListener('change', () => {
    S.open = sgOff.checked;
    abl.classList.toggle('on', S.open);
    if (S.open) { ablation(); train(true); } else tell();
  });

  /* ================================================================ the ablation: patterns kept and co-bps, isolated against coupled */
  function ablation() {
    const a = $('#ablModes'), b = $('#ablCo');
    if (!a || !b || !D || !D.ablation) return;
    const A = D.ablation, H = 176, say = (p, s, at2, c, w) => { const t = U.svg('text', at2, p); t.textContent = s; t.style.fontFamily = 'var(--sans)'; t.style.fill = c || 'var(--ink2)'; t.style.fontSize = '14px'; if (w) t.style.fontWeight = w; return t; };
    const size = e => { const W = Math.max(240, Math.round(e.getBoundingClientRect().width)); e.setAttribute('viewBox', '0 0 ' + W + ' ' + H); e.textContent = ''; return W; };
    let W = size(a), X1 = i => 34 + i * (W - 60) / (A.modes.length - 1), Y = v => 44 + (8 - v) / 8 * (H - 56);
    say(a, 'Flip-flop patterns kept, six paired fits', { x: 0, y: 15 }, 'var(--ink)', 560);
    for (const v of [0, 4, 8]) { U.svg('line', { x1: 18, y1: Y(v), x2: W, y2: Y(v), stroke: v ? 'var(--line2)' : 'var(--line)', 'stroke-width': 1 }, a); say(a, String(v), { x: 0, y: Y(v) + 5 }, 'var(--ink3)'); }
    A.modes.forEach(([p, q], i) => {
      const x = X1(i);
      U.svg('line', { x1: x, y1: Y(p), x2: x, y2: Y(q), stroke: 'var(--pink)', 'stroke-width': 2, 'stroke-opacity': 0.6 }, a);
      U.svg('circle', { cx: x, cy: Y(p), r: 4, fill: 'var(--green)' }, a); U.svg('circle', { cx: x, cy: Y(q), r: 6.5, fill: 'var(--pink)' }, a);
    });
    a.setAttribute('aria-label', 'Flip-flop patterns kept by the head, isolated and coupled, for six fits: ' + A.modes.map(m => m.join(' to ')).join(', ') + '.');
    W = size(b);
    const n = A.dco.length, lo = -0.005; X1 = i => 58 + i * (W - 74) / (n - 1); Y = v => 44 + v / lo * (H - 56);
    say(b, 'Change in co-bps, eight paired runs', { x: 0, y: 15 }, 'var(--ink)', 560);
    for (const v of [0, -0.002, -0.004]) { U.svg('line', { x1: 44, y1: Y(v), x2: W, y2: Y(v), stroke: v ? 'var(--line2)' : 'var(--line)', 'stroke-width': 1 }, b); say(b, v ? '−' + Math.abs(v).toFixed(3) : '0', { x: 0, y: Y(v) + 5 }, 'var(--ink3)'); }
    A.dco.forEach((v, i) => { U.svg('line', { x1: X1(i), y1: Y(0), x2: X1(i), y2: Y(v), stroke: 'var(--pink)', 'stroke-width': 2, 'stroke-opacity': 0.6 }, b); U.svg('circle', { cx: X1(i), cy: Y(v), r: 6, fill: 'var(--pink)' }, b); });
    b.setAttribute('aria-label', 'Change in co-bps when the parts are coupled, for eight paired runs: between −0.0042 and −0.0013, a loss in every run.');
  }

  /* ================================================================ start */
  if (U.RM) S.t = 21;
  play.classList.toggle('off', !S.play);
  if (!S.play) play.setAttribute('aria-label', 'Play');
  new IntersectionObserver(es => { const e = es[es.length - 1]; S.vis = e.isIntersecting; if (e.intersectionRatio > 0.16) S.go = true; fig.classList.toggle('away', !S.vis); if (S.vis) wake(); }, { threshold: [0, 0.17, 0.4] }).observe(box);
  U.onRedraw(() => { place(); if (S.open) ablation(); wake(); });
  place(); tell();
  window.DLD_LOOM_STATE = { S, wake, tell, setProg, setPlay, train };
}
}
