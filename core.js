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
  T: window.DLD_TASKS || null,
  TAU: Math.PI * 2,
  SANS: 'Archivo, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  MATH: '"STIX Two Text", "Times New Roman", Georgia, serif',
  clamp, lerp,
  smooth(a, b, v) { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); },
  $: (s, r = document) => r.querySelector(s),
  $$: (s, r = document) => Array.from(r.querySelectorAll(s)),
  C: {},
  dark: false
};
window.DLDU = U;

/* colours: resolved from the CSS tokens, so canvases follow the light and dark themes */
const TOK = ['bg', 'ink', 'ink2', 'ink3', 'line', 'surface', 'blue', 'green', 'orange', 'violet', 'pink', 'grey',
  'green-ink', 'orange-ink', 'pink-ink', 'aqua', 'purple', 'tint-a', 'tint-b', 'field-v', 'field-g', 'field-b', 'night'];
const probe = document.createElement('span');
probe.setAttribute('aria-hidden', 'true');
probe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
document.body.appendChild(probe);
function readColors() {
  for (const k of TOK) {
    probe.style.color = 'var(--' + k + ')';
    const s = getComputedStyle(probe).color;
    const n = (s.match(/-?[\d.]+/g) || ['0', '0', '0', '1']).map(Number);
    const unit = s.startsWith('color(') ? 255 : 1;
    U.C[k] = [0, 1, 2].map(i => Math.round((n[i] || 0) * unit));
    U.C[k][3] = n.length > 3 ? n[3] : 1;
  }
  const b = U.C.bg;
  U.dark = (0.2126 * b[0] + 0.7152 * b[1] + 0.0722 * b[2]) < 110;
}
U.col = (k, a = 1) => { const c = U.C[k] || [0, 0, 0, 1]; return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a * (c[3] ?? 1)) + ')'; };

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
U.cyc = (th, a = 1) => rgba(oklch(U.dark ? 0.76 : 0.64, U.dark ? 0.12 : 0.13, th + Math.PI / 6), a);
U.ramp = (x, a = 1) => { x = clamp(x); return rgba(oklch(U.dark ? lerp(0.5, 0.9, x) : lerp(0.86, 0.38, x), 0.13 * (0.45 + 0.55 * x), 255 * Math.PI / 180), a); };

/* packed arrays from tools/export_task_data.py: int16, little endian, value / 32000 */
U.un = p => {
  const s = atob(p.b), n = s.length >> 1, a = new Float32Array(n);
  for (let i = 0; i < n; i++) { const v = s.charCodeAt(2 * i) | (s.charCodeAt(2 * i + 1) << 8); a[i] = (v > 32767 ? v - 65536 : v) / 32000; }
  return a;
};

/* canvas sizing, text, arrows */
U.fit = (cv, cap = 2) => {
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
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { U.redraw(); U.measure(); });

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
  const a = U.$('#icMean'), b = U.$('#icRest');
  if (a) {
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    U.svg('line', { x1: 20, y1: 96, x2: 232, y2: 96, stroke: 'var(--line)', 'stroke-width': 1.5 }, a);
    U.svg('line', { x1: 20, y1: 8, x2: 20, y2: 96, stroke: 'var(--line)', 'stroke-width': 1.5 }, a);
    for (let i = 0; i < 46; i++) {
      const x = 30 + rnd() * 196, y = 64 + (rnd() + rnd() + rnd() - 1.5) * 17;
      U.svg('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 3.4, fill: 'var(--orange)', 'fill-opacity': 0.7 }, a);
    }
    U.svg('line', { x1: 26, y1: 64, x2: 230, y2: 64, stroke: 'var(--ink)', 'stroke-width': 2.5, 'stroke-linecap': 'round' }, a);
    const t1 = U.svg('text', { x: 230, y: 20, 'text-anchor': 'end', fill: 'var(--ink)', 'font-size': 13, 'font-family': 'var(--sans)', 'font-weight': 600 }, a);
    t1.textContent = 'mean of u: flat in z';
    const t2 = U.svg('text', { x: 226, y: 109, 'text-anchor': 'end', fill: 'var(--ink2)', 'font-size': 12.5, 'font-family': 'var(--sans)' }, a);
    t2.textContent = 'state z';
    const t3 = U.svg('text', { x: 14, y: 14, 'text-anchor': 'end', fill: 'var(--ink2)', 'font-size': 12.5, 'font-family': 'var(--sans)' }, a);
    t3.textContent = 'u';
  }
  if (b) {
    const base = 74, pulses = [[46, -1], [118, 1], [178, 1]];
    let x0 = 12;
    for (const [x] of pulses) {
      U.svg('rect', { x: x0, y: 34, width: x - 6 - x0, height: 56, rx: 8, fill: 'var(--green)', 'fill-opacity': 0.14 }, b);
      x0 = x + 6;
    }
    U.svg('rect', { x: x0, y: 34, width: 228 - x0, height: 56, rx: 8, fill: 'var(--green)', 'fill-opacity': 0.14 }, b);
    U.svg('line', { x1: 12, y1: base, x2: 228, y2: base, stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-linecap': 'round' }, b);
    for (const [x, sg] of pulses) {
      U.svg('path', { d: `M${x - 5} ${base} L${x} ${base - sg * 32} L${x + 5} ${base}`, fill: 'none', stroke: 'var(--orange)', 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, b);
    }
    const t1 = U.svg('text', { x: 14, y: 22, fill: 'var(--orange-ink)', 'font-size': 13, 'font-family': 'var(--sans)', 'font-weight': 600 }, b);
    t1.textContent = 'pulses';
    const t2 = U.svg('text', { x: 226, y: 22, 'text-anchor': 'end', fill: 'var(--green-ink)', 'font-size': 13, 'font-family': 'var(--sans)', 'font-weight': 600 }, b);
    t2.textContent = 'u = 0: only the flow moves';
    const t3 = U.svg('text', { x: 226, y: 107, 'text-anchor': 'end', fill: 'var(--ink2)', 'font-size': 12.5, 'font-family': 'var(--sans)' }, b);
    t3.textContent = 'time';
  }
}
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
const figStep = () => { const f = U.$('figure', strip); return f ? f.getBoundingClientRect().width + 16 : 320; };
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
