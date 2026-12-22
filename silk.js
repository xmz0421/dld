{
'use strict';
/* Silk: the flows of the toy models as inked threads on a light ground, for the hero and the story.
   Every thread is an exact streamline. Member a of the gauge orbit has the flow (1-a)F_A + aF_B, whose radial part
   r' = r(A - Br^2)/(1 + r^2), with A = (1-a) - aK and B = (1-a) + aK, integrates in closed form. Each pixel therefore
   knows the streamline it lies on (its angle at a reference time) and its time along it, and the drops of ink that travel
   along the threads move at the speed of the flow. The two-well flow of the last scene integrates the same way.
   This file also holds the canvas that draws them; sky.js adds the night sky to the same canvas. */
const U = window.DLDU;
const { clamp } = U;

const VS = `#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
const FS = `#version 300 es
precision highp float;precision highp int;
out vec4 o;
uniform vec2 uRes,uCA,uCB,uLight;
uniform float uK,uR,uSeam,uT,uRev,uWells;
uniform vec4 uW;            /* member a and gain, left world then right world */
const float OM=1.15,KA=.9,KC=1.7,TAU=6.28318530718;
const vec3 PAPER=vec3(.988,.989,.992);
uint pcg(uint v){uint s=v*747796405u+2891336453u;uint w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
float h2(float a,float b){return float(pcg(uint(int(a))+pcg(uint(int(b)))))*2.3283064365e-10;}
float wave(float x,float n){float i=floor(x),f=x-i;f=f*f*(3.-2.*f);return mix(h2(mod(i,n),n),h2(mod(i+1.,n),n),f);}
/* threads of one octave: x counts them, tau is time along them, per is how many fall on a css pixel */
vec2 threads(float x,float N,float tau,float per){
  float id=floor(x),f=x-id-.5;
  float a=h2(id,N),b=h2(id,N+1.),c=h2(id,N+2.);
  float w=min(.5,.5*per);
  float cov=1.-smoothstep(w*.3,w*.3+max(per*.95,.001),abs(f+(c-.5)*.3));
  float ph=fract((tau-uT)/(2.6+2.6*b)+a);
  float drop=exp(-(1.-ph)*(3.6+3.*c))*smoothstep(1.,.985,ph);
  return cov*vec2(.2+.8*a*a,drop*(.35+.65*b));
}
vec3 world(vec2 fc,vec2 c,float al,float gain){
  if(gain<.003)return PAPER;
  vec2 p=(fc-c)/uR;float r=max(length(p),1e-4);
  float u,g,tau,rs=0.;vec2 v;float wells=uWells;
  if(wells>.5){
    float ax=max(abs(p.x),1e-3),ay=max(abs(p.y),1e-3),q=max(abs(1.-p.x*p.x),1e-3),lx=log(ax)-.5*log(q);
    tau=lx/KC;u=(log(ay)+1.3*lx)/TAU;
    g=length(vec2(1.3/(ax*q),1./ay))/uR;
    v=vec2(KC*(p.x-p.x*p.x*p.x),-1.3*KC*p.y);
    u+=(p.x>0.?11.:0.)+(p.y>0.?23.:0.)+(ax>1.?47.:0.);
  }else{
    float a=(1.-al)-al*KA,b=(1.-al)+al*KA;if(abs(a)<.012)a=a<0.?-.012:.012;
    float lq=log(max(abs(a/b-r*r),1e-6)),om=(1.-al)*OM,den=a-b*r*r;
    tau=(log(r)-(a+b)/(2.*b)*lq)/a;
    float dt=(1.+r*r)/(r*(abs(den)<1e-4?1e-4:den));
    g=sqrt(1./(r*r)+om*om*dt*dt)/uR;
    u=fract((atan(p.y,p.x)-om*tau)/TAU);
    rs=a>0.?sqrt(a/b):0.;
    vec2 er=p/r;v=er*(r*den/(1.+r*r))+vec2(-er.y,er.x)*(om*r);
  }
  float want=TAU/(3.3*max(g,1e-6)),L=log2(max(want/3.,1.)),k=floor(L),fr=L-k;
  float N0=3.*exp2(k),N1=N0*2.,p0=N0*g/TAU,p1=p0*2.;
  vec2 l=mix(threads(u*N0,N0,tau,p0),threads(u*N1,N1,tau,p1),smoothstep(0.,1.,fr));
  l=mix(l,vec2(.2,.08),smoothstep(.3,.62,p0));
  float uu=wells>.5?fract(u*.25):u;
  float hue=.65*wave(uu*9.,9.)+.35*wave(uu*37.,37.),band=.42+wave(uu*17.,17.)*wave(uu*41.,41.)*1.25;
  /* light: threads turn their colour to it where they run across it, as silk does */
  vec2 T=v/max(length(v),1e-4);
  vec3 Ld=normalize(vec3(uLight-p,1.35)),H=normalize(Ld+vec3(0.,0.,1.));
  float d=dot(T,H.xy),sh=pow(max(0.,1.-d*d),16.);
  float soft=wells>.5?1.:mix(1.,.6,al)*mix(1.,smoothstep(.05,.8,r),al);
  float ink=(l.x*(.34+1.25*sh*soft)*band+l.y*(.5+1.5*sh*soft));
  float fall=wells>.5?smoothstep(3.8,.7,r):smoothstep(4.6,.8,r);
  ink*=.17+.83*fall;
  float front=uRev*5.2,rv=1.-smoothstep(front-.9,front,abs(r-(wells>.5?0.:1.)));
  ink*=rv*gain;
  vec3 pale=mix(vec3(.40,.80,.70),vec3(.38,.72,.86),hue),deep=mix(vec3(.0,.46,.35),vec3(.02,.33,.56),hue*hue);
  vec3 pig=mix(pale,deep,smoothstep(.12,.9,ink));
  /* the ground: porcelain, breathing out of each model's centre */
  vec3 gA=mix(PAPER,vec3(.872,.957,.930),.92*exp(-r*r*.17)),gB=mix(PAPER,vec3(1.,.914,.866),.92*exp(-r*r*.15));
  vec3 ground=mix(PAPER,wells>.5?gA:mix(gA,gB,al),min(1.,gain));
  float ga=exp(-abs(r-rs)*7.)*step(.02,rs),go=abs(r-1.);
  if(wells<.5){
    ground=mix(ground,vec3(.60,.90,.80),ga*.42*(1.-al)*min(1.,uRev*2.)*gain);
    ground=mix(ground,vec3(1.,.72,.58),(exp(-go*9.)*.34+exp(-go*2.6)*.08)*al*min(1.,uRev*2.)*gain);
  }else{
    float dw=min(length(p-vec2(1.,0.)),length(p+vec2(1.,0.)));
    ground=mix(ground,vec3(.60,.90,.80),(exp(-dw*6.)*.5+exp(-dw*2.2)*.12)*gain);
  }
  return mix(ground,pig,1.-exp(-ink*1.55));
}
void main(){
  vec2 fc=gl_FragCoord.xy/uK;bool A=fc.x<uSeam;
  vec3 c=A?world(fc,uCA,uW.x,uW.y):world(fc,uCB,uW.z,uW.w);
  c+=(h2(gl_FragCoord.x+uT*61.,gl_FragCoord.y)-.5)/255.;
  o=vec4(c,1.);
}`;

/* the programs a canvas can run. Each names its uniforms and sets them for one frame; sky.js registers the second. */
U.GLSL = {
  silk: {
    fs: FS, names: ['uRes', 'uCA', 'uCB', 'uLight', 'uK', 'uR', 'uSeam', 'uT', 'uRev', 'uWells', 'uW'],
    set(gl, l, S, f) {
      const cb = f.cb || f.ca, L = f.light || [-1.1, 1], g = f.gain === undefined ? 1 : f.gain;
      gl.uniform2f(l.uCA, f.ca[0], S.h - f.ca[1]); gl.uniform2f(l.uCB, cb[0], S.h - cb[1]);
      gl.uniform1f(l.uR, f.R); gl.uniform1f(l.uSeam, f.seam === undefined ? 1e5 : f.seam);
      gl.uniform1f(l.uT, f.t); gl.uniform1f(l.uRev, f.reveal === undefined ? 1 : clamp(f.reveal, 0, 1));
      gl.uniform1f(l.uWells, f.wells ? 1 : 0); gl.uniform2f(l.uLight, L[0], L[1]);
      gl.uniform4f(l.uW, f.a || 0, g, f.b === undefined ? 1 : f.b, g);
    }
  }
};

/* the marks drawn over the threads: letters with a paper edge, the state with its trail, and the ring,
   a solid limit cycle where the flow turns the state and a dotted path where the input does */
const pen = (r, g, b) => a => 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
const GREEN = pen(0, 143, 104), TANG = pen(240, 82, 34), INK = pen(13, 16, 32), PAPER = pen(252, 252, 253);
U.pen = {
  GREEN, TANG, INK, PAPER, make: pen,
  maths: { italic: true, font: U.MATH, size: 23, weight: 500, align: 'center' },
  /* a label with an edge of the ground's colour that keeps it legible over the threads; the edge fades with the letters */
  halo(ctx, s, x, y, color, o = {}) {
    const al = parseFloat(color.slice(color.lastIndexOf(',') + 1));
    if (!(al > 0.004)) return;
    ctx.font = (o.italic ? 'italic ' : '') + (o.weight || 500) + ' ' + (o.size || 14) + 'px ' + (o.font || U.SANS);
    ctx.textAlign = o.align || 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = 6; ctx.strokeStyle = (o.edge || PAPER)(0.86 * al); ctx.strokeText(s, x, y);
    ctx.fillStyle = color; ctx.fillText(s, x, y);
  },
  /* the state: a bead of ink with a paper rim and a soft shadow */
  dot(ctx, x, y, r = 7) {
    const g = ctx.createRadialGradient(x, y + r * 0.5, 0, x, y + r * 0.5, r * 2.6);
    g.addColorStop(0, INK(0.34)); g.addColorStop(0.45, INK(0.13)); g.addColorStop(1, INK(0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y + r * 0.5, r * 2.6, 0, U.TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r + 2, 0, U.TAU); ctx.fill();
    ctx.fillStyle = INK(1); ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.fill();
  },
  trail(ctx, c, R, th) {
    ctx.lineCap = 'butt';
    for (let i = 0; i < 34; i++) {
      ctx.strokeStyle = INK(0.8 * Math.pow(1 - i / 34, 1.6)); ctx.lineWidth = 3.4 * (1 - i / 48);
      ctx.beginPath(); ctx.arc(c[0], c[1], R, -(th - i * 0.034), -(th - (i + 1.12) * 0.034), false); ctx.stroke();
    }
  },
  cycle(ctx, c, R, k = 1, a = 1) {
    ctx.strokeStyle = GREEN(a); ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(c[0], c[1], R, -Math.PI / 2 - Math.PI * k, -Math.PI / 2 + Math.PI * k); ctx.stroke();
  },
  path(ctx, c, R, k = 1, a = 1) {
    ctx.strokeStyle = TANG(a); ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.setLineDash([0.1, 8.2]);
    ctx.beginPath(); ctx.arc(c[0], c[1], R, -Math.PI / 2 - Math.PI * k, -Math.PI / 2 + Math.PI * k); ctx.stroke(); ctx.setLineDash([]);
  }
};

/* the same threads without WebGL: streamlines integrated once and stroked, redrawn only when the member changes */
function weave(ctx, w, h, f) {
  const OM = 1.15, K = 0.9, KC = 1.7, wells = !!f.wells, cb = f.cb || f.ca, seam = f.seam === undefined ? w : f.seam;
  const g = f.gain === undefined ? 1 : f.gain, bl = f.b === undefined ? 1 : f.b;
  ctx.fillStyle = 'rgb(252,252,253)'; ctx.fillRect(0, 0, w, h);
  if (g < 0.01) return;
  const one = (c, m, x0, x1) => {
    if (x1 - x0 < 1) return;
    ctx.save(); ctx.beginPath(); ctx.rect(x0, 0, x1 - x0, h); ctx.clip();
    const glow = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], f.R * 3.2);
    glow.addColorStop(0, m > 0.5 && !wells ? 'rgba(255,233,221,' + g + ')' : 'rgba(222,244,237,' + g + ')'); glow.addColorStop(1, 'rgba(252,252,253,0)');
    ctx.fillStyle = glow; ctx.fillRect(x0, 0, x1 - x0, h);
    const A = (1 - m) - m * K, B = (1 - m) + m * K, rs = A > 0.02 ? Math.sqrt(A / B) : 0;
    const vel = (x, y) => {
      if (wells) return [KC * (x - x * x * x), -1.3 * KC * y];
      const r2 = x * x + y * y, q = (A - B * r2) / (1 + r2), om = (1 - m) * OM;
      return [x * q - om * y, y * q + om * x];
    };
    const line = (x, y, op) => {
      ctx.beginPath(); ctx.moveTo(c[0] + x * f.R, c[1] - y * f.R);
      for (let k = 0; k < 220; k++) {
        const v = vel(x, y), sp = Math.hypot(v[0], v[1]);
        if (sp < 0.02) break;
        const d = Math.min(0.06, 0.045 / sp); x += v[0] * d; y += v[1] * d;
        ctx.lineTo(c[0] + x * f.R, c[1] - y * f.R);
      }
      ctx.strokeStyle = 'rgba(' + (op * 7 % 1 < 0.5 ? '0,130,98' : '16,104,150') + ',' + ((0.06 + 0.42 * op * op) * g).toFixed(3) + ')';
      ctx.stroke();
    };
    let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    ctx.lineWidth = 1; ctx.lineCap = 'round';
    const far = Math.min(7, Math.hypot(Math.max(c[0], w - c[0]), Math.max(c[1], h - c[1])) / f.R);
    for (let i = 0; i < 210; i++) { const t = (i + rnd()) / 210 * Math.PI * 2, r = far * (0.35 + 0.65 * rnd()); line(r * Math.cos(t), r * Math.sin(t), rnd()); }
    if (rs || wells) for (let i = 0; i < 46; i++) { const t = (i + rnd()) / 46 * Math.PI * 2; line(0.05 * Math.cos(t), 0.05 * Math.sin(t), rnd()); }
    ctx.restore();
  };
  one(f.ca, f.a || 0, 0, Math.min(w, seam)); one(cb, bl, seam, w);
}

/* one renderer per canvas. A program is built on first use, in the background where the browser can; the resolution
   follows the frame rate. Without WebGL the canvas shows the static weave and a still sky.
   A frame names what it needs: the fields of the silk, and sky: { n, ... } for the night, where n runs from day (0) to night (1). */
U.silk = (cv, o = {}) => {
  const S = { ok: false, w: 0, h: 0, q: 0, flat: false };
  let gl = null, lost = false, wait = 0, slow = 0, seen = 0, par = null, c2 = null, key = '', P = {};
  const cap = o.cap || 1.5;
  function open() {
    try { gl = U.NOGL ? null : cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true }); } catch (e) { gl = null; }
    if (!gl) { flat(); return; }
    par = gl.getExtension('KHR_parallel_shader_compile');
    P = {};
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }
  function flat() {
    S.flat = true; S.ok = true; gl = null;
    c2 = cv.getContext('2d');
    if (!c2) { const n = cv.cloneNode(); cv.replaceWith(n); cv = n; c2 = cv.getContext('2d'); }
  }
  /* compile, and later link-check, one program; returns it once it can draw */
  function link(fs) {
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
    return p;
  }
  function linked(p) {
    if (par && !gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR)) return 0;
    if (gl.getProgramParameter(p, gl.LINK_STATUS)) return 1;
    if (!gl.isContextLost()) console.warn('silk', gl.getProgramInfoLog(p));
    return -1;
  }
  function use(name) {
    if (S.flat) return true;
    const D = U.GLSL[name];
    if (!D) return false;
    let r = P[name];
    if (!r) r = P[name] = { on: false, p: link(D.fs), loc: {} };
    if (r.on) return true;
    const st = linked(r.p);
    if (st < 0) { if (!gl.isContextLost()) { flat(); size(); } return S.flat; }
    if (!st) return false;
    D.names.forEach(n => { r.loc[n] = gl.getUniformLocation(r.p, n); });
    if (D.prepare) D.prepare(gl, r);
    r.on = true;
    return true;
  }
  /* true once the program can draw; asking starts its build */
  S.start = (name = 'silk') => { if (!gl && !S.flat && !lost) open(); if (lost) return false; const v = use(name); if (v) S.ok = true; return v; };
  cv.addEventListener('webglcontextlost', e => {
    e.preventDefault(); lost = true; S.ok = false; cv.classList.remove('on');
    wait = setTimeout(() => { if (!lost) return; lost = false; flat(); size(); key = ''; if (o.onRestore) o.onRestore(); }, 3500);
  });
  cv.addEventListener('webglcontextrestored', () => { if (!lost) return; clearTimeout(wait); lost = false; open(); if (o.onRestore) o.onRestore(); });
  S.fit = () => {
    const r = cv.getBoundingClientRect(), dpr = Math.min(cap, window.devicePixelRatio || 1);
    S.w = r.width; S.h = r.height; key = '';
    if (!S.q || S.q > dpr || S.max !== dpr) S.q = dpr;
    S.max = dpr;
    size();
  };
  function size() {
    const W = Math.max(1, Math.round(S.w * S.q)), H = Math.max(1, Math.round(S.h * S.q));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  }
  /* sustained slow frames lower the resolution one notch at a time */
  S.pace = dt => {
    if (S.flat || ++seen < 12) return;
    slow = slow * 0.92 + dt * 0.08;
    if (seen > 45 && slow > 0.024 && S.q > 0.62) { S.q = Math.max(0.6, S.q * 0.8); size(); seen = 0; slow = 0.016; }
  };
  /* f: centres ca and cb and the radius R in css pixels from the top left, seam x, members a and b with their gain */
  S.draw = f => {
    const n = f.sky ? f.sky.n : 0, day = n < 1 && !!f.ca;
    if (lost || (day && !S.start('silk')) || (n > 0 && !S.start('sky'))) return false;
    if (!cv.classList.contains('on')) cv.classList.add('on');
    if (S.flat) {
      const k = (day ? [f.ca, f.cb, f.R, f.seam, f.a, f.b, f.gain].map(v => Array.isArray(v) ? v.map(Math.round).join() : typeof v === 'number' ? v.toFixed(2) : '').join('|') + !!f.wells : '') + n.toFixed(2) + (n > 0 && f.sky.off ? f.sky.off.map(Math.round).join() + f.sky.edge[2].toFixed(1) : '');
      if (k !== key) {
        key = k; c2.setTransform(S.q, 0, 0, S.q, 0, 0);
        if (day) weave(c2, S.w, S.h, f);
        if (n > 0 && U.GLSL.sky && U.GLSL.sky.flat) U.GLSL.sky.flat(c2, S.w, S.h, f.sky);
      }
      return true;
    }
    gl.viewport(0, 0, cv.width, cv.height);
    const run = (name, a) => {
      const r = P[name];
      gl.useProgram(r.p);
      gl.uniform2f(r.loc.uRes, S.w, S.h); gl.uniform1f(r.loc.uK, cv.width / S.w);
      U.GLSL[name].set(gl, r.loc, S, a, r);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    if (day) run('silk', f);
    if (n > 0) {
      if (day) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
      run('sky', f.sky);
      gl.disable(gl.BLEND);
    }
    return true;
  };
  S.finish = () => { if (gl) { const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } };
  return S;
};
}
