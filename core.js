{
'use strict';

/* ------------------------------------------------------------------ settings
   Fill these in before sharing the page. Empty fields stay hidden.            */
const SITE = {
  authors: [],                                 // e.g. ['First Author', 'Second Author']; empty: "Anonymous authors"
  affiliation: '',                             // shown under the authors when set
  venue: 'Manuscript',
  year: 2026,
  links: { paper: '', arxiv: '', code: '' },   // full URLs; each shows a button when set
  contact: '',                                 // an email address or a URL
  bibKey: 'dld2026'
};

/* ------------------------------------------------------------------ shared helpers (window.DLDU) */
const root = document.documentElement;
const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const U = {
  SITE,
  RM: mqReduce.matches,
  D: window.DLD_DATA || null,
  get T() { return window.DLD_TASKS || null; },   // arrives after the opening scenes
  TAU: Math.PI * 2,
  SANS: 'Archivo, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  MATH: '"STIX Two Text", "Times New Roman", Georgia, serif',
  clamp, lerp,
  smooth(a, b, v) { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); },
  $: (s, r = document) => r.querySelector(s),
  $$: (s, r = document) => Array.from(r.querySelectorAll(s)),
  C: {},
  N: {},
  dark: false,
  NOGL: new URLSearchParams(location.search).has('nogl')
};
window.DLDU = U;

/* colours: resolved from the CSS tokens, so canvases follow the light and dark themes. U.col reads the page's palette,
   U.nite the dark one, for the scenes that are night in both themes. */
const TOK = ['bg', 'ink', 'ink2', 'ink3', 'line', 'line2', 'surface', 'blue', 'green', 'orange', 'violet', 'pink', 'grey',
  'green-ink', 'orange-ink', 'pink-ink', 'aqua', 'purple', 'night'];
const mkProbe = extra => {
  const e = document.createElement('span');
  e.setAttribute('aria-hidden', 'true');
  e.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;' + extra;
  document.body.appendChild(e);
  return e;
};
const probes = [[mkProbe(''), U.C], [mkProbe('color-scheme:dark'), U.N]];
probes[1][0].className = 'nite';
function readColors() {
  for (const [el, to] of probes) for (const k of TOK) {
    el.style.color = 'var(--' + k + ')';
    const s = getComputedStyle(el).color;
    const n = (s.match(/-?[\d.]+/g) || ['0', '0', '0', '1']).map(Number);
    const unit = s.startsWith('color(') ? 255 : 1;
    to[k] = [0, 1, 2].map(i => Math.round((n[i] || 0) * unit));
    to[k][3] = n.length > 3 ? n[3] : 1;
  }
  const b = U.C.bg;
  U.dark = (0.2126 * b[0] + 0.7152 * b[1] + 0.0722 * b[2]) < 110;
}
const pick = P => (k, a = 1) => { const c = P[k] || [0, 0, 0, 1]; return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a * (c[3] ?? 1)) + ')'; };
U.col = pick(U.C);
U.nite = pick(U.N);

/* OKLCH to sRGB, for the paper's cyclic direction colours and its one-hue ramp */
function oklch(L, Ch, h) {
  const a = Ch * Math.cos(h), b = Ch * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  const f = x => { x = clamp(x); return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055)); };
  return [f(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    f(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    f(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)];
}
const rgba = (c, a) => 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
U.cyc = (th, a = 1, dk = U.dark) => rgba(oklch(dk ? 0.78 : 0.63, dk ? 0.125 : 0.14, th + Math.PI / 6), a);
U.ramp = (x, a = 1) => { x = clamp(x); return rgba(oklch(U.dark ? lerp(0.5, 0.9, x) : lerp(0.86, 0.38, x), 0.13 * (0.45 + 0.55 * x), 255 * Math.PI / 180), a); };

/* packed arrays from tools/export_task_data.py: int16, little endian, value / 32000 */
U.un = p => {
  const s = atob(p.b), n = s.length >> 1, a = new Float32Array(n);
  for (let i = 0; i < n; i++) { const v = s.charCodeAt(2 * i) | (s.charCodeAt(2 * i + 1) << 8); a[i] = (v > 32767 ? v - 65536 : v) / 32000; }
  return a;
};

/* canvas sizing, text, arrows; a canvas that lost its pixels with the graphics process is drawn again */
const revive = () => { if (revive.on) return; revive.on = true; setTimeout(() => { revive.on = false; U.redraw(); }, 120); };
U.fit = (cv, cap = 2) => {
  if (!cv._live) { cv._live = true; cv.addEventListener('contextrestored', revive); }
  const r = cv.getBoundingClientRect();
  const dpr = Math.min(cap, window.devicePixelRatio || 1);
  const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, r.width, r.height);
  return { ctx, w: r.width, h: r.height };
};
U.text = (ctx, s, x, y, o = {}) => {
  ctx.font = (o.italic ? 'italic ' : '') + (o.weight || 500) + ' ' + (o.size || 13) + 'px ' + (o.font || U.SANS);
  ctx.fillStyle = o.color || U.col('ink2');
  ctx.textAlign = o.align || 'left';
  ctx.textBaseline = o.base || 'alphabetic';
  ctx.fillText(s, x, y);
  return ctx.measureText(s).width;
};
/* the same for labels with R²: the letter in the maths italic and the 2 raised, as in the text */
U.rich = (ctx, s, x, y, o = {}) => {
  const z = o.size || 13, wt = (o.weight || 500) + ' ', runs = [];
  s.split('R²').forEach((t, i) => {
    if (i) runs.push(['R', 'italic ' + wt + z * 1.12 + 'px ' + U.MATH, 0, 0.6], ['2', wt + z * 0.72 + 'px ' + U.SANS, z * 0.36, 0]);
    if (t) runs.push([t, wt + z + 'px ' + U.SANS, 0, 0]);
  });
  const W = runs.map(r => { ctx.font = r[1]; return ctx.measureText(r[0]).width + r[3]; }), sum = W.reduce((a, b) => a + b, 0);
  let px = x - (o.align === 'right' ? sum : o.align === 'center' ? sum / 2 : 0);
  ctx.fillStyle = o.color || U.col('ink2'); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  runs.forEach((r, i) => { ctx.font = r[1]; ctx.fillText(r[0], px, y - r[2]); px += W[i]; });
  return sum;
};
/* and for strings that go into the page as HTML */
U.math = s => s.replace(/R²/g, '<i class="m">R</i><sup>2</sup>');
U.arrow = (ctx, x0, y0, x1, y1, color, width = 2, head = 9) => {
  const a = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0);
  if (L < 2) return;
  const h = Math.min(head, L * 0.6), xe = x1 - Math.cos(a) * h * 0.6, ye = y1 - Math.sin(a) * h * 0.6;
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(xe, ye); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - Math.cos(a - 0.42) * h, y1 - Math.sin(a - 0.42) * h);
  ctx.lineTo(x1 - Math.cos(a + 0.42) * h, y1 - Math.sin(a + 0.42) * h);
  ctx.closePath(); ctx.fill();
};
/* a frame for points in [-1, 1]^2 with equal scales on both axes */
U.box = (w, h, pad = 14) => {
  const s = Math.min(w - 2 * pad, h - 2 * pad) / 2, cx = w / 2, cy = h / 2;
  return { s, X: x => cx + x * s, Y: y => cy - y * s };
};

/* redraw on resize (width changes only) and on theme changes */
const redraws = [];
U.onRedraw = f => { redraws.push(f); };
U.redraw = () => { for (const f of redraws) { try { f(); } catch (e) { console.error(e); } } };
let lastW = innerWidth, pend = false;
addEventListener('resize', () => {
  if (pend || innerWidth === lastW) return;
  pend = true;
  requestAnimationFrame(() => { pend = false; lastW = innerWidth; U.redraw(); });
});
const themeChanged = () => { readColors(); U.redraw(); };

/* one scroll listener for every scroll-driven piece: measure on layout changes, then read only scrollY */
const scrollFns = [], measureFns = [];
let sTick = false, mTick = false;
U.onScroll = f => { scrollFns.push(f); };
U.onMeasure = f => { measureFns.push(f); };
U.kick = () => {
  if (sTick) return;
  sTick = true;
  requestAnimationFrame(() => { sTick = false; const y = scrollY, vh = innerHeight; for (const f of scrollFns) f(y, vh); });
};
U.measure = () => {
  if (mTick) return;
  mTick = true;
  requestAnimationFrame(() => { mTick = false; const y = scrollY, vh = innerHeight; for (const f of measureFns) f(y, vh); U.kick(); });
};
U.docY = el => { let y = 0; for (let e = el; e; e = e.offsetParent) y += e.offsetTop; return y; };
addEventListener('scroll', U.kick, { passive: true });
addEventListener('resize', U.measure);
addEventListener('load', U.measure);
if ('ResizeObserver' in window) new ResizeObserver(U.measure).observe(document.body);

/* the header turns dark over the night scenes */
const nights = new Set();
U.setNight = (key, on) => {
  const had = nights.size > 0;
  if (on) nights.add(key); else nights.delete(key);
  if (had !== nights.size > 0) { const t = document.querySelector('.top'); if (t) t.classList.toggle('night', nights.size > 0); }
};
if (!mqReduce.matches) document.body.classList.add('mo');
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeChanged);
const themeObserver = new MutationObserver(themeChanged);
themeObserver.observe(root, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
mqReduce.addEventListener('change', e => { U.RM = e.matches; document.body.classList.toggle('mo', !e.matches); U.redraw(); U.measure(); });
readColors();
if (document.fonts && document.fonts.ready) {
  const settle = () => { U.redraw(); U.measure(); };
  document.fonts.ready.then(settle);
  if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', settle);
}

/* ------------------------------------------------------------------ the two conditions, sketched */
const NS = 'http://www.w3.org/2000/svg';
U.svg = (tag, attrs, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (typeof v === 'string' && v.includes('var(')) e.style.setProperty(k, v); else e.setAttribute(k, v);
  }
  if (parent) parent.appendChild(e);
  return e;
};
function sketches() {
  const a = U.$('#icMean'), b = U.$('#icRest'), H = 190;
  /* drawn at the width they are shown at, so the labels keep their size */
  const open = e => { const W = Math.max(260, Math.round(e.getBoundingClientRect().width)); e.setAttribute('viewBox', '0 0 ' + W + ' ' + H); e.textContent = ''; return W; };
  /* |x| marks a maths letter */
  const label = (p, s, x, y, o = {}) => {
    const t = U.svg('text', { x, y, 'text-anchor': o.anchor || 'start', fill: o.fill || 'var(--ink2)', 'font-size': o.size || 15, 'font-family': 'var(--sans)', 'font-weight': o.weight || 480 }, p);
    s.split('|').forEach((q, i) => {
      if (!q) return;
      const e = U.svg('tspan', {}, t);
      e.textContent = q;
      if (i % 2) { e.style.fontFamily = 'var(--math)'; e.style.fontStyle = 'italic'; e.style.fontWeight = 500; e.style.fontSize = '1.16em'; }
    });
  };
  if (a) {
    const W = open(a), n = Math.round(W * 0.29);
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    /* the spread of u may change along z; its average may not */
    for (let i = 0; i < n; i++) {
      const u = rnd(), x = 30 + u * (W - 50), sp = 20 + 26 * Math.sin(Math.PI * u) ** 2, y = 92 + (rnd() + rnd() + rnd() - 1.5) * sp * 1.2;
      U.svg('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 3, fill: 'var(--orange)', 'fill-opacity': (0.35 + 0.5 * rnd()).toFixed(2) }, a);
    }
    U.svg('line', { x1: 24, y1: 92, x2: W - 12, y2: 92, stroke: 'var(--ink)', 'stroke-width': 2.4, 'stroke-linecap': 'round' }, a);
    U.svg('path', { d: 'M12 24V168H' + (W - 8), fill: 'none', stroke: 'var(--line)', 'stroke-width': 1.2 }, a);
    label(a, 'input |u|', 0, 13, { fill: 'var(--orange-ink)', weight: 560 });
    label(a, 'average input: flat in |z|', W - 8, 13, { anchor: 'end', fill: 'var(--ink)', weight: 560 });
    label(a, 'state |z|', W - 8, 187, { anchor: 'end' });
  }
  if (b) {
    const W = open(b), end = W - 8, base = 118, at = f => Math.round(12 + f * (end - 12));
    const pulses = (W < 430 ? [[0.12, -1], [0.25, 1], [0.9, -1]] : [[0.108, -1], [0.268, 1], [0.348, 1], [0.856, -1]]).map(([f, g]) => [at(f), g]);
    let x0 = 12, d = 'M12 ' + base;
    const rest = [];
    for (const [x, g] of pulses) { rest.push([x0, x - 7]); d += 'H' + (x - 7) + 'V' + (base - 50 * g) + 'H' + (x + 7) + 'V' + base; x0 = x + 7; }
    rest.push([x0, end]);
    /* the state between pulses: only the flow moves it, into one of two wells */
    const P = [];
    let y = 58, k = 0;
    for (let x = 12; x <= end; x += 2) {
      while (k < pulses.length && x > pulses[k][0] + 7) k++;
      const on = k < pulses.length && x >= pulses[k][0] - 7, last = pulses.slice(0, k).reduce((v, p) => p[1], 1), goal = on ? (pulses[k][1] > 0 ? 34 : 62) : last > 0 ? 34 : 62;
      y += (goal - y) * (on ? 0.4 : 0.09);
      P.push([x, y]);
    }
    U.svg('path', { d: P.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1].toFixed(1)).join(''), fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-linejoin': 'round' }, b);
    for (const [p, q] of rest) U.svg('line', { x1: p + 3, y1: base, x2: q - 3, y2: base, stroke: 'var(--green)', 'stroke-width': 3, 'stroke-linecap': 'round' }, b);
    for (const [x, g] of pulses) U.svg('rect', { x: x - 5, y: g > 0 ? base - 50 : base, width: 10, height: 50, rx: 1.5, fill: 'var(--orange)' }, b);
    const long = rest.reduce((m, r) => (r[1] - r[0] > m[1] - m[0] ? r : m));
    label(b, 'state |z|', 0, 13, { weight: 560, fill: 'var(--ink)' });
    label(b, 'input |u|', 0, 187, { weight: 560, fill: 'var(--orange-ink)' });
    label(b, 'at rest, only the flow moves', (long[0] + long[1]) / 2, base + 24, { anchor: 'middle', fill: 'var(--green-ink)', weight: 560 });
    label(b, 'time', end, 187, { anchor: 'end' });
  }
}
U.onRedraw(sketches);
sketches();

/* ------------------------------------------------------------------ paper, links, citation, figures */
function applySite() {
  const authors = SITE.authors.length ? SITE.authors.join(', ') : '';
  const venue = [SITE.venue, SITE.year].filter(Boolean).join(', ');
  U.$$('[data-authors]').forEach(e => { e.textContent = e.closest('.byline') ? authors : (authors || 'Anonymous authors'); });
  U.$$('[data-venue]').forEach(e => { e.textContent = venue; });
  if (SITE.affiliation) {
    const p = document.createElement('p'); p.className = 'pauth'; p.textContent = SITE.affiliation;
    U.$('.pauth').after(p);
  }
  const items = [['paper', 'Paper (PDF)'], ['arxiv', 'arXiv'], ['code', 'Code']].filter(([k]) => SITE.links[k]);
  const make = cls => items.map(([k, t]) => {
    const a = document.createElement('a'); a.className = cls; a.href = SITE.links[k]; a.textContent = t;
    a.target = '_blank'; a.rel = 'noopener'; return a;
  });
  U.$('#heroLinks').prepend(...make('btn solid'));
  U.$('#paperLinks').append(...make('btn'));
  const lines = ['@misc{' + SITE.bibKey + ',',
    '  title  = {Same Predictions, Different Dynamics: Decoupling Prediction from Identification in Neural Population Models},',
    '  author = {' + (SITE.authors.length ? SITE.authors.join(' and ') : 'Anonymous') + '},',
    '  year   = {' + SITE.year + '},'];
  const url = SITE.links.arxiv || SITE.links.paper;
  if (url) lines.push('  url    = {' + url + '},');
  lines.push('  note   = {' + (SITE.venue || 'Manuscript') + '}', '}');
  U.$('#bibText').textContent = lines.join('\n');
  if (SITE.contact) {
    const c = U.$('#contact'), a = document.createElement('a');
    const mail = SITE.contact.includes('@') && !SITE.contact.includes('://');
    a.href = mail ? 'mailto:' + SITE.contact : SITE.contact; a.textContent = SITE.contact;
    c.append('Contact: ', a);
  }
}
applySite();

U.$('#copyBib').addEventListener('click', async () => {
  const pre = U.$('#bibText'), msg = U.$('#copyMsg');
  let ok = false;
  try { await navigator.clipboard.writeText(pre.textContent); ok = true; } catch (e) {
    const r = document.createRange(); r.selectNodeContents(pre);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
  }
  msg.textContent = ok ? 'Copied.' : 'Selected. Press Ctrl+C (or ⌘C) to copy.';
});

const strip = U.$('#strip');
const figStep = () => { const f = U.$('figure', strip); return f ? f.getBoundingClientRect().width + 20 : 320; };
U.$('#galPrev').addEventListener('click', () => strip.scrollBy({ left: -figStep(), behavior: U.RM ? 'auto' : 'smooth' }));
U.$('#galNext').addEventListener('click', () => strip.scrollBy({ left: figStep(), behavior: U.RM ? 'auto' : 'smooth' }));
const lb = U.$('#lightbox'), lbImg = U.$('#lbImg');
let lbFrom = null;
U.$$('button', strip).forEach(b => b.addEventListener('click', () => {
  lbFrom = b; lbImg.src = b.dataset.src; lbImg.alt = U.$('img', b).alt;
  lb.classList.add('open'); U.$('#lbClose').focus();
}));
const lbShut = () => { lb.classList.remove('open'); lbImg.removeAttribute('src'); if (lbFrom) lbFrom.focus(); };
U.$('#lbClose').addEventListener('click', lbShut);
lb.addEventListener('click', e => { if (e.target === lb) lbShut(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && lb.classList.contains('open')) lbShut(); });
}
