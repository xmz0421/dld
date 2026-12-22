{
'use strict';
/* The coda: a line from Julian Togelius set as a poster. Once the quotation is in view it plays through on its
   own: the words come up, a stroke crosses out "erase" and breaks, and "amplifies" grows from the narrowest,
   lightest cut of the type to the widest, heaviest one while the orbit behind it grows with it. A button plays
   it again. silk.js draws the flow of model A behind the words. Without motion, the poster is drawn in its final state. */
const U = window.DLDU;
const { clamp, TAU } = U;
const sm = U.smooth;
const coda = U.$('#coda'), cv = U.$('#codaCv'), sk = U.$('#codaSilk');

if (coda && cv && sk) {
  const { W, dot, trail } = U.lit;
  const S = U.silk(sk, { cap: 1.25, onRestore: () => { S.fit(); start(); } });
  const pin = U.$('.cd-pin', coda), fig = U.$('.cd-fig', coda), words = U.$$('.cw', coda), open = U.$('.cd-open', coda);
  const by = U.$('.cd-by', coda), again = U.$('.cd-replay', coda), foot = U.$('footer');
  const amp = U.$('.amp', coda), wave = U.$('.cd-wave path', coda), segs = U.$$('.strike b', coda), cdA = U.$('.cd-a', coda);

  /* "amplifies", one span per letter, coloured from the flow's green to the input's tangerine */
  const letters = [];
  const txt = amp.firstChild;
  if (txt && txt.nodeType === 3) {
    const GA = [74, 238, 186], GB = [255, 154, 110], chars = Array.from(txt.nodeValue);
    chars.forEach((ch, i) => {
      const sp = document.createElement('span'), t = i / Math.max(1, chars.length - 1);
      sp.textContent = ch;
      sp.style.color = 'rgb(' + GA.map((a, j) => Math.round(a + (GB[j] - a) * t)).join(',') + ')';
      amp.insertBefore(sp, txt); letters.push(sp);
    });
    amp.removeChild(txt);
  }

  /* the timeline, in seconds: the first sentence word by word, the stroke through "erase" and its break,
     "Perhaps it even", the growth of "amplifies", then the attribution. A replay first fades the poster out. */
  const WT = words.map((w, i) => i <= 12 ? 0.25 + i * 0.13 : i <= 15 ? 2.8 + (i - 13) * 0.17 : 4.75);
  const DRAW = 1.2, DRAWN = 0.42, BREAK = 2.3, GROW0 = 3.35, GROW1 = 5.05, BY = 5.35, END = 5.95, PRE = 0.55;

  let top = 0, figTop = 0, figBot = 0, em = 40, tl = -1, q = 0, q0 = 0, lastW = '', onScreen = false, raf = 0, last = 0, T = 0;
  let near = false, state = 0, mh = -1;   // state: 0 waiting for the reader, 1 playing, 2 done
  let G = null;

  /* the orbit behind the words: the hero's limit cycle at the pace of its flow, brighter as the word grows */
  const OM = 1.15;
  function layout() { G = U.fit(cv, 2); S.fit(); }
  function draw() {
    if (!G) return false;
    const { ctx, w, h } = G, R = Math.min(w * 0.42, h * 0.33) * (1 + 0.24 * q), c = [w * (w > 900 ? 0.66 : 0.5), h * 0.5];
    const ok = S.draw({ ca: c, R, a: 0, t: T, gain: 0.34 + 0.5 * q, light: [1.4 + 0.5 * Math.sin(T * 0.2), 0.9 + 0.4 * Math.cos(T * 0.16)] });
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = 0.4 + 0.6 * q;
    ctx.strokeStyle = W(0.34); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(c[0], c[1], R, 0, TAU); ctx.stroke();
    const th = 0.9 + OM * T;
    trail(ctx, c, R, th); dot(ctx, c[0] + R * Math.cos(th), c[1] - R * Math.sin(th), 6);
    ctx.globalAlpha = 1;
    return ok;
  }
  const still = () => { if (!draw() && !raf && near) requestAnimationFrame(() => { if (!raf) still(); }); };

  /* the type */
  function wavePath(a, ph) {
    let d = '';
    for (let k = 0; k <= 60; k++) {
      const u = k / 60, y = 20 - a * Math.sin(TAU * 2.25 * u - ph) * (0.35 + 0.65 * Math.sin(Math.PI * u));
      d += (k ? ' L' : 'M') + (u * 600).toFixed(1) + ' ' + y.toFixed(2);
    }
    return d;
  }
  function typeTime() {
    const a = q * 15;
    wave.setAttribute('d', wavePath(a, U.RM ? 0.6 : 2.6 * T));
    letters.forEach((l, i) => {
      const y = U.RM ? 0 : -Math.sin(0.95 * i - 2.6 * T) * 0.075 * q;
      l.style.transform = Math.abs(y) < 0.0005 ? '' : 'translateY(' + y.toFixed(4) + 'em)';
    });
  }
  /* the poster at time t of the timeline; below zero it is waiting, or fading out before a replay */
  function typeAt(t) {
    words.forEach((w, i) => w.classList.toggle('lit', t >= WT[i]));
    if (open) open.classList.toggle('lit', t >= 0);
    if (by) by.classList.toggle('lit', t >= BY);
    q = t >= 0 ? sm(GROW0, GROW1, t) : q0 * (1 - sm(-PRE, 0, t));
    if (!U.RM) {
      const d = clamp((t - DRAW) / DRAWN);
      segs.forEach((s, i) => {
        const b = sm(BREAK + i * 0.1, BREAK + 0.6 + i * 0.1, t), sx = clamp(d * 3 - i);
        s.style.transform = 'translateY(' + (b * 1.15 * em).toFixed(1) + 'px) rotate(' + ((i % 2 ? -1 : 1) * (14 + 9 * i) * b).toFixed(1) + 'deg) scaleX(' + sx.toFixed(3) + ')';
        s.style.opacity = (1 - b).toFixed(3);
      });
    }
    const wt = Math.round(200 + 700 * q), st = (62 + 63 * q).toFixed(1), key = wt + '/' + st;
    if (key !== lastW) { lastW = key; amp.style.fontWeight = String(wt); amp.style.fontStretch = st + '%'; }
  }
  function play() {
    if (U.RM) return;
    q0 = q; tl = state === 0 ? 0 : -PRE; state = 1;
    coda.classList.remove('done');
    typeAt(tl);
    start();
  }

  U.onMeasure((y, vh) => {
    /* at the end of the page the poster fills the screen above the footer */
    const h = Math.max(0, Math.round(vh - (foot ? foot.offsetHeight : 0)));
    if (h !== mh) { mh = h; pin.style.minHeight = h ? h + 'px' : ''; }
    top = U.docY(coda); figTop = U.docY(fig); figBot = figTop + fig.offsetHeight;
    em = parseFloat(getComputedStyle(cdA).fontSize) || 40;
    const r = cv.getBoundingClientRect();
    if (!G || Math.abs(r.width - G.w) > 0.5 || Math.abs(r.height - G.h) > 0.5) { layout(); still(); }
  });
  U.onScroll((y, vh) => {
    U.setNight('coda', y + 31 >= top);
    /* start once the whole quotation is on screen, or its top has passed the upper third, or the page ends */
    if (state === 0 && !U.RM && figBot > figTop &&
        (figBot - y <= vh - 24 || figTop - y <= vh * 0.3 || y + vh >= document.documentElement.scrollHeight - 2)) play();
    if (U.RM || !raf) { typeAt(U.RM ? END : tl); typeTime(); still(); }
    start();
  });
  function frame(ts) {
    raf = 0;
    if (U.RM || !onScreen || document.hidden) return;
    const real = last ? (ts - last) / 1000 : 1 / 60, dt = Math.min(0.034, real);
    last = ts; T += dt;
    if (state === 1) {
      tl += dt; typeAt(tl);
      if (tl >= END) { state = 2; coda.classList.add('done'); }
    }
    if (draw()) S.pace(Math.min(0.1, real));
    typeTime();
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf && !U.RM && onScreen && G) { last = 0; raf = requestAnimationFrame(frame); } }
  if (again) again.addEventListener('click', play);
  new IntersectionObserver(es => { near = es[0].isIntersecting; if (near) { S.start(); if (U.RM) still(); } }, { rootMargin: '80% 0px' }).observe(pin);
  new IntersectionObserver(es => { onScreen = es[0].isIntersecting; if (onScreen) start(); }, { threshold: 0 }).observe(pin);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });
  U.onRedraw(() => { layout(); still(); });
  layout();
  typeAt(U.RM ? END : tl);
  U.measure();
}
}
