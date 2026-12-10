{
'use strict';
/* The coda: a line from Julian Togelius set as a poster. Once the quotation is in view it plays through on its
   own: the words come up, a stroke crosses out "erase" and breaks, and "amplifies" grows from the narrowest,
   lightest cut of the type to the widest, heaviest one while the orbit behind it grows with it. A button plays
   it again. Without motion, the poster is drawn in its final state. */
const U = window.DLDU;
const { clamp, TAU } = U;
const sm = U.smooth;
const coda = U.$('#coda'), cv = U.$('#codaCv');

if (coda && cv) {
  const pin = U.$('.cd-pin', coda), fig = U.$('.cd-fig', coda), words = U.$$('.cw', coda), open = U.$('.cd-open', coda);
  const by = U.$('.cd-by', coda), again = U.$('.cd-replay', coda), foot = U.$('footer');
  const amp = U.$('.amp', coda), wave = U.$('.cd-wave path', coda), segs = U.$$('.strike b', coda), cdA = U.$('.cd-a', coda);

  /* "amplifies", one span per letter, coloured from the flow's green to the input's tangerine */
  const letters = [];
  const txt = amp.firstChild;
  if (txt && txt.nodeType === 3) {
    const GA = [47, 214, 160], GB = [255, 139, 99], chars = Array.from(txt.nodeValue);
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
  let state = 0, mh = -1;   // state: 0 waiting for the reader, 1 playing, 2 done
  let G = null;

  /* the orbit behind the words: the hero's limit cycle, slower and faint */
  const OMc = 0.8, HN = 8;
  const fA = (x, y) => { const r2 = x * x + y * y, g = (1 - r2) / (1 + r2); return [x * g - OMc * y, y * g + OMc * x]; };
  const P = { n: 0 };
  let sd = 99;
  const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  const spawn = i => {
    const a = rnd() * TAU, r = 0.15 + rnd() * 2.1, x = r * Math.cos(a), y = r * Math.sin(a);
    P.x[i] = x; P.y[i] = y; P.age[i] = 0; P.life[i] = 1.6 + rnd() * 3;
    for (let j = 0; j < HN; j++) { P.hx[i * HN + j] = x; P.hy[i * HN + j] = y; }
  };
  function seed(n) {
    P.n = n; P.k = 0;
    P.x = new Float32Array(n); P.y = new Float32Array(n); P.age = new Float32Array(n); P.life = new Float32Array(n);
    P.hx = new Float32Array(n * HN); P.hy = new Float32Array(n * HN);
    for (let i = 0; i < n; i++) { spawn(i); P.age[i] = rnd() * P.life[i]; }
  }
  function step(dt) {
    P.k = (P.k + 1) % HN;
    for (let i = 0; i < P.n; i++) {
      let x = P.x[i], y = P.y[i];
      const v = fA(x, y);
      x += v[0] * dt; y += v[1] * dt; P.age[i] += dt;
      if (P.age[i] > P.life[i] || x * x + y * y > 7) { spawn(i); continue; }
      P.x[i] = x; P.y[i] = y; P.hx[i * HN + P.k] = x; P.hy[i * HN + P.k] = y;
    }
  }
  function layout() {
    G = U.fit(cv, 1.5);
    const n = Math.round(clamp(G.w * G.h / 2600, 160, 420));
    if (P.n !== n) { seed(n); for (let i = 0; i < 60; i++) step(1 / 60); }
  }
  function draw() {
    if (!G) return;
    const { ctx, w, h } = G, R = Math.min(w, h) * 0.33 * (1 + 0.24 * q), cx = w * (w > 900 ? 0.62 : 0.5), cy = h * 0.5;
    const X = x => cx + x * R, Y = y => cy - y * R;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(47,214,160,' + (0.1 + 0.16 * q).toFixed(3) + ')'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    if (U.RM) {
      for (let k = 0; k < 26; k++) {
        const a0 = k / 26 * TAU;
        for (const r0 of [0.35, 1.8]) {
          let x = r0 * Math.cos(a0), y = r0 * Math.sin(a0);
          ctx.beginPath(); ctx.moveTo(X(x), Y(y));
          for (let j = 0; j < 40; j++) { const v = fA(x, y); x += v[0] * 0.02; y += v[1] * 0.02; ctx.lineTo(X(x), Y(y)); }
          ctx.stroke();
        }
      }
    } else {
      ctx.beginPath();
      for (let i = 0; i < P.n; i++) {
        for (let j = 0; j < HN; j++) {
          const k = i * HN + (P.k + 1 + j) % HN, x = X(P.hx[k]), y = Y(P.hy[k]);
          if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
      }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(238,240,251,' + (0.12 + 0.14 * q).toFixed(3) + ')'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
    const th = 0.9 + OMc * T, dx = cx + R * Math.cos(th), dy = cy - R * Math.sin(th);
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = 'rgba(238,240,251,' + (0.5 * (1 - i / 26)).toFixed(3) + ')'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(cx, cy, R, -(th - i * 0.04), -(th - (i + 1) * 0.04), false); ctx.stroke();
    }
    const gl = ctx.createRadialGradient(dx, dy, 0, dx, dy, 18);
    gl.addColorStop(0, 'rgba(238,240,251,.45)'); gl.addColorStop(1, 'rgba(238,240,251,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(dx, dy, 18, 0, TAU); ctx.fill();
    ctx.fillStyle = '#eef0fb'; ctx.beginPath(); ctx.arc(dx, dy, 5.5, 0, TAU); ctx.fill();
  }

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
    /* at the end of the page the poster fills the space between the header and the footer */
    const h = U.RM ? 0 : Math.max(0, Math.round(vh - 62 - (foot ? foot.offsetHeight : 0)));
    if (h !== mh) { mh = h; pin.style.minHeight = h ? h + 'px' : ''; }
    top = U.docY(coda); figTop = U.docY(fig); figBot = figTop + fig.offsetHeight;
    em = parseFloat(getComputedStyle(cdA).fontSize) || 40;
    const r = cv.getBoundingClientRect();
    if (!G || Math.abs(r.width - G.w) > 0.5 || Math.abs(r.height - G.h) > 0.5) { layout(); draw(); }
  });
  U.onScroll((y, vh) => {
    U.setNight('coda', y + 62 >= top - 1);
    /* start once the whole quotation is on screen, or its top has passed the upper third, or the page ends */
    if (state === 0 && !U.RM && figBot > figTop &&
        (figBot - y <= vh - 24 || figTop - y <= vh * 0.3 || y + vh >= document.documentElement.scrollHeight - 2)) play();
    if (U.RM || !raf) { typeAt(U.RM ? END : tl); typeTime(); draw(); }
    start();
  });
  function frame(ts) {
    raf = 0;
    if (U.RM || !onScreen || document.hidden) return;
    const dt = Math.min(0.034, last ? (ts - last) / 1000 : 1 / 60);
    last = ts; T += dt;
    if (state === 1) {
      tl += dt; typeAt(tl);
      if (tl >= END) { state = 2; coda.classList.add('done'); }
    }
    step(dt); draw(); typeTime();
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf && !U.RM && onScreen && G) { last = 0; raf = requestAnimationFrame(frame); } }
  if (again) again.addEventListener('click', play);
  new IntersectionObserver(es => { onScreen = es[0].isIntersecting; if (onScreen) start(); }, { threshold: 0 }).observe(pin);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });
  U.onRedraw(() => { layout(); draw(); });
  layout();
  typeAt(U.RM ? END : tl);
  U.measure();
}
}
