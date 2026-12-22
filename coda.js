{
'use strict';
/* The coda: a line from Julian Togelius set as a poster in the night between two pages. The page darkens as it scrolls
   in; once the quotation is in view it plays through on its own: the words come up, a stroke crosses out "erase" and
   breaks, and "amplifies" grows from the narrowest, lightest cut of the type to the widest, heaviest one. The sky takes
   part: with the word its exposure lengthens, every star draws its arc around the pole, and morning comes up under the
   horizon. A button plays it again. sky.js draws the sky. Without motion, the poster is drawn in its final state. */
const U = window.DLDU;
const { clamp, TAU } = U;
const sm = U.smooth;
const coda = U.$('#coda'), cv = U.$('#codaCv'), sk = U.$('#codaSilk');

if (coda && cv && sk) {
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

  let top = 0, bottom = 0, dusk = 400, dawn = 300, qTop = 0, qBot = 0, qx = 0, qw = 1, figTop = 0, figBot = 0, em = 40, tl = -1, q = 0, q0 = 0, lastW = '', onScreen = false, raf = 0, last = 0, T = 0;
  let near = false, state = 0, odd = false;   // state: 0 waiting for the reader, 1 playing, 2 done
  let G = null;

  /* the sky behind the words. The canvas stays with the window while the section scrolls past it, so the stars stand still
     and only the dusk above and the dawn below move with the page */
  function layout() { G = U.fit(cv, 1.5); S.fit(); }
  function draw() {
    if (!G) return false;
    const { ctx, w, h } = G, y = scrollY, at = clamp(y, top, Math.max(top, bottom - h)), wide = w > 900;
    const f = {
      n: 1, t: T, pole: wide ? [w * 0.73, h * 0.37] : [w * 0.62, h * 0.3], scale: Math.max(w * 0.72, h * 0.86), turn: 0.62 + (U.RM ? 0 : T * 0.011),
      expo: 0.03 + 0.62 * q, amp: 0.92, glow: 0, figures: 0.9 * (1 - 0.72 * q),
      quiet: [qx, (qTop + qBot) / 2 - at, qw, (qBot - qTop) * 0.62], edge: [dusk, dawn, 0.25 + 0.75 * q], off: [at - top, bottom - at - h]
    };
    const Q = f.quiet, dim = f.dim = (x, v) => (0.34 + 0.66 * sm(0.55, 1.2, Math.hypot((x - Q[0]) / Q[2], (v - Q[1]) / Q[3]))) * sm(0.56, 1, (v + f.off[0]) / dusk) * sm(0.5, 1, (h - v + f.off[1]) / dawn);
    const ok = S.draw({ sky: f });
    ctx.clearRect(0, 0, w, h);
    if (ok) { U.sky(ctx, w, h, f); if (!U.RM && dim(w * 0.7, h * 0.2) > 0.9) U.meteor(ctx, w, h, T); }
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
    top = U.docY(coda); bottom = top + coda.offsetHeight; figTop = U.docY(fig) + parseFloat(getComputedStyle(fig).paddingTop); figBot = U.docY(by) + by.offsetHeight;
    dusk = U.docY(pin.querySelector('.cd-dusk')) + pin.querySelector('.cd-dusk').offsetHeight - top; dawn = pin.querySelector('.cd-dawn').offsetHeight;
    const box = U.$('.cd-v', coda); qTop = U.docY(box) - 30; qBot = figBot + 20; qw = box.offsetWidth * 0.62; qx = U.$('.cd-q', coda).getBoundingClientRect().left + box.offsetWidth * 0.46;
    em = parseFloat(getComputedStyle(cdA).fontSize) || 40;
    const r = cv.getBoundingClientRect();
    if (!G || Math.abs(r.width - G.w) > 0.5 || Math.abs(r.height - G.h) > 0.5) { layout(); still(); }
  });
  U.onScroll((y, vh) => {
    U.setNight('coda', y + 31 >= top + dusk * 0.5 && y + 31 <= bottom - dawn * 0.5);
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
    /* once the poster is up, the slow sky needs only every other frame */
    odd = !odd;
    if (state !== 2 || odd) { if (draw()) S.pace(Math.min(0.1, real)); }
    typeTime();
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf && !U.RM && onScreen && G) { last = 0; raf = requestAnimationFrame(frame); } }
  if (again) again.addEventListener('click', play);
  new IntersectionObserver(es => { near = es[0].isIntersecting; if (near) { S.start('sky'); if (U.RM) still(); } }, { rootMargin: '80% 0px' }).observe(coda);
  new IntersectionObserver(es => { onScreen = es[0].isIntersecting; if (onScreen) start(); }, { threshold: 0 }).observe(coda);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });
  U.onRedraw(() => { layout(); still(); });
  layout();
  typeAt(U.RM ? END : tl);
  U.measure();
}
}
