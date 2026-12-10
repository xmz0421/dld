{
'use strict';
/* Page motion: reveals on entry, counters, liquid edges between the colour fields, the header's progress dot
   and current section, and the interstitial "Same predictions, different dynamics". Without motion, every
   piece rests in its final state. */
const U = window.DLDU;
const { clamp, lerp, TAU } = U;
const sm = U.smooth;

/* ---------------------------------------------------------------- reveal once, on entry */
const io = ('IntersectionObserver' in window) ? new IntersectionObserver(es => {
  for (const e of es) {
    if (!e.isIntersecting) continue;
    e.target.classList.add('in');
    io.unobserve(e.target);
    if (e.target._in) e.target._in();
  }
}, { rootMargin: '0px 0px -8% 0px' }) : null;
const reveal = (el, fn) => {
  if (!el) return;
  if (U.RM || !io) { el.classList.add('in'); return; }
  if (fn) el._in = fn;
  io.observe(el);
};

U.$$('.shead h2').forEach(h => {
  const words = h.textContent.trim().split(/\s+/);
  h.textContent = '';
  words.forEach((wd, i) => {
    const o = document.createElement('span'), n = document.createElement('span');
    o.className = 'hw'; n.textContent = wd; n.style.setProperty('--i', i);
    o.appendChild(n); h.appendChild(o);
    if (i < words.length - 1) h.appendChild(document.createTextNode(' '));
  });
  reveal(h);
});
U.$$('.shead .lede, .map, .explorer, .strip, .galbar, .trioctl, .post-h').forEach(e => { e.classList.add('rv'); reveal(e); });
U.$$('.jobs, .fix, .parts, .tiles, .lims, .idgrid, .pgrid, .papg, .trio').forEach(g => {
  g.classList.add('rvg');
  Array.from(g.children).forEach((c, i) => c.style.setProperty('--i', i));
  reveal(g);
});

/* the three numbers count up; the zero is checked digit by digit */
const tiles = U.$('.tiles');
if (tiles) {
  const bigs = U.$$('.tile .big', tiles).map(b => ({ node: b.firstChild, to: parseInt(b.firstChild.nodeValue, 10) })).filter(b => !isNaN(b.to));
  if (!U.RM) bigs.forEach(b => { b.node.nodeValue = '0'; });
  reveal(tiles, () => {
    const t0 = performance.now();
    const f = now => {
      const t = clamp((now - t0) / 1400), e = 1 - Math.pow(1 - t, 3);
      bigs.forEach(b => { b.node.nodeValue = b.to > 0 ? String(Math.round(b.to * e)) : (t < 0.72 ? String(Math.floor(Math.random() * 10)) : '0'); });
      if (t < 1) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
}

/* bars grow, benchmark cells pop in */
const mb = U.$('#memBars');
if (mb) { U.$$('.brow', mb).forEach((r, i) => r.style.setProperty('--i', i)); reveal(mb); }
const ng = U.$('#nlbGrid');
if (ng) { U.$$('.nlbg', ng).forEach(g => U.$$('.cell', g).forEach((c, i) => c.style.setProperty('--i', i))); reveal(ng); }

/* the flip-flop flows run once when they come into view; the readout frontier sweeps its weight */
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
  once(U.$('#trio'), 0.5, () => setTimeout(() => { if (!touched && play.textContent !== 'Pause') play.click(); }, 300));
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

/* ---------------------------------------------------------------- liquid edges: each colour field rises in and settles flat */
const edges = U.RM ? [] : U.$$('[data-edge]').map((sec, i) => {
  const svg = U.svg('svg', { class: 'edge', viewBox: '0 0 1200 64', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' });
  const path = U.svg('path', { fill: 'var(--' + sec.dataset.edge + ')', d: 'M0 64 L1200 64 Z' }, svg);
  sec.prepend(svg);
  return { sec, path, i, top: 0, flat: true };
});
function edgePath(A, ph) {
  let d = 'M0 64';
  for (let k = 0; k <= 40; k++) {
    const u = k / 40, wv = 0.55 + 0.45 * (0.62 * Math.sin(TAU * 1.15 * u + ph) + 0.38 * Math.sin(TAU * 2.6 * u - 1.6 * ph));
    d += ' L' + (u * 1200).toFixed(1) + ' ' + (64 - A * wv).toFixed(2);
  }
  return d + ' L1200 64 Z';
}

/* ---------------------------------------------------------------- header: current section, progress dot */
const navA = U.$$('.nav a'), dot = U.$('.brand circle');
let navT = [], docH = 1, lastDot = '';

/* ---------------------------------------------------------------- Same predictions, different dynamics */
const tw = U.$('#twinsec');
const lines = tw ? U.$$('.tw-line', tw).map(line => {
  const text = line.textContent.trim();
  line.textContent = '';
  const lay = cls => {
    const el = document.createElement('span'), ls = [];
    el.className = 'tw-lay ' + cls;
    text.split(' ').forEach((wd, i, arr) => {
      const w = document.createElement('span'); w.className = 'tw-w';
      for (const ch of wd) { const l = document.createElement('span'); l.className = 'tw-l'; l.textContent = ch; w.appendChild(l); ls.push(l); }
      el.appendChild(w);
      if (i < arr.length - 1) el.appendChild(document.createTextNode(' '));
    });
    line.appendChild(el);
    return ls;
  };
  return { line, b: lay('b'), p: lay('p') };
}) : [];
let twTop = 0, twH = 1, twPin = 1, twF = 60, twLast = -1;
if (lines.length === 2) {
  let r = 77;
  const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  lines.forEach(L => { L.kick = L.b.map(() => [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]); L.jit = L.b.map(() => [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]); });
}
const setL = (l, x, y, rot, op, sc) => {
  l.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)' + (rot ? ' rotate(' + rot.toFixed(1) + 'deg)' : '') + (sc !== 1 ? ' scale(' + sc.toFixed(3) + ')' : '');
  l.style.opacity = op >= 0.999 ? '' : op.toFixed(3);
};
function twRender(p) {
  const [L0, L1] = lines, F = twF;
  /* line one: the two copies arrive apart, lock together, and move as one */
  L0.b.forEach((l, i) => {
    const ap = sm(0, 0.1, p - i * 0.004), lock = sm(0.1, 0.24, p - i * 0.005);
    const off = (1 - lock) * 0.34 * F, wave = 0.1 * F * sm(0.22, 0.27, p) * (1 - sm(0.37, 0.42, p)) * Math.sin(0.62 * i - 26 * p);
    const dy = (1 - ap) * 0.45 * F + wave;
    setL(l, -off, dy, 0, ap, 1); setL(L0.p[i], off, dy, 0, ap, 1);
  });
  /* line two: one push for both, then each relaxes under its own flow */
  L1.b.forEach((l, i) => {
    const ap = sm(0.3, 0.4, p - i * 0.004), k = L1.kick[i], g = L1.tgt[i], e = sm(0.45, 0.52, p);
    const kx = k[0] * 1.1 * F, ky = k[1] * 0.9 * F, kr = k[2] * 50;
    let bx = kx * e, by = ky * e, br = kr * e, px = bx, py = by, pr = br, ps = 1;
    if (p > 0.54) {
      const t = clamp((p - 0.54) / 0.3), d = Math.exp(-4 * t) * Math.cos(7 * t) * (1 - sm(0.85, 1, t)), q = sm(0, 1, t);
      bx = kx * d; by = ky * d; br = kr * d;
      px = lerp(kx, g[0], q); py = lerp(ky, g[1], q); pr = lerp(kr, g[2], q); ps = 1 - 0.4 * q;
    }
    const dy = (1 - ap) * 0.45 * F;
    setL(l, bx, by + dy, br, ap, 1); setL(L1.p[i], px, py + dy, pr, ap, ps);
  });
  tw.classList.toggle('lit', p > 0.02);
}

/* ---------------------------------------------------------------- measure, then read only scrollY */
U.onMeasure((y, vh) => {
  navT = navA.map(a => { const t = U.$(a.getAttribute('href')); return t ? U.docY(t) : Infinity; });
  docH = document.documentElement.scrollHeight;
  edges.forEach(e => { e.top = U.docY(e.sec); });
  if (lines.length === 2) {
    twTop = U.docY(tw); twH = tw.offsetHeight; twPin = vh - 62;
    twF = parseFloat(getComputedStyle(lines[0].line).fontSize) || 60;
    lines.forEach(L => {
      L.home = L.b.map(l => [l.offsetLeft + l.offsetWidth / 2, l.offsetTop + l.offsetHeight / 2]);
      /* pink letters fall under their word into a small heap of type: a wide row, a short row on top */
      const ws = [...new Set(L.b.map(l => l.parentNode))];
      L.tgt = [];
      ws.forEach(w => {
        const ids = L.b.map((l, i) => l.parentNode === w ? i : -1).filter(i => i >= 0);
        const cx = ids.reduce((a, i) => a + L.home[i][0], 0) / ids.length, cy = ids.reduce((a, i) => a + L.home[i][1], 0) / ids.length;
        const ord = ids.slice().sort((a, b) => L.jit[a][1] - L.jit[b][1]), nb = Math.ceil(ord.length * 0.62), sp = 0.4 * twF;
        ord.forEach((i, k) => {
          const up = k >= nb, n = up ? ord.length - nb : nb, kk = up ? k - nb : k, j = L.jit[i];
          const x = cx + (kk - (n - 1) / 2) * sp + j[0] * 0.07 * twF, y = cy + (up ? 0.9 : 1.2) * twF + j[1] * 0.05 * twF;
          L.tgt[i] = [x - L.home[i][0], y - L.home[i][1], j[2] * (up ? 80 : 44)];
        });
      });
    });
    twLast = -1;
  }
});
U.onScroll((y, vh) => {
  let k = -1;
  navT.forEach((t, i) => { if (t <= y + vh * 0.4) k = i; });
  navA.forEach((a, i) => a.classList.toggle('on', i === k));
  if (dot && !U.RM) {
    const a = -Math.PI / 4 + TAU * clamp(y / Math.max(1, docH - vh)), key = (15 + 11 * Math.cos(a)).toFixed(2) + ',' + (15 + 11 * Math.sin(a)).toFixed(2);
    if (key !== lastDot) { lastDot = key; const [cx, cy] = key.split(','); dot.setAttribute('cx', cx); dot.setAttribute('cy', cy); }
  }
  const Amax = Math.min(46, innerWidth * 0.045);
  edges.forEach(e => {
    const rel = e.top - y;
    if (rel > vh + 80 || rel < -80) return;
    const A = Amax * (1 - sm(0, 1, (vh - rel) / (vh * 0.72)));
    if (A < 0.25) { if (!e.flat) { e.path.setAttribute('d', 'M0 64 L1200 64 Z'); e.flat = true; } return; }
    e.flat = false;
    e.path.setAttribute('d', edgePath(A, y * 0.0035 + e.i * 1.7));
  });
  if (lines.length === 2 && lines[1].tgt) {
    const p = U.RM ? 1 : clamp((y + 62 - twTop) / Math.max(1, twH - twPin));
    if (Math.abs(p - twLast) > 0.0003) { twLast = p; twRender(p); }
  }
});
const blend = () => { if (tw) tw.dataset.blend = U.dark ? 'screen' : 'multiply'; };
U.onRedraw(blend);
blend();
U.measure();
}
