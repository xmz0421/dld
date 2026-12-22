{
'use strict';
/* Silk: the flows of the toy models as lit threads, one fragment shader shared by the hero, the story and the coda.
   Every thread is an exact streamline. Member a of the gauge orbit has the flow (1-a)F_A + aF_B, whose radial part
   r' = r(A - Br^2)/(1 + r^2), with A = (1-a) - aK and B = (1-a) + aK, integrates in closed form. Each pixel therefore
   knows the streamline it lies on (its angle at a reference time) and its time along it, and the glints that travel
   along the threads move at the speed of the flow. The two-well flow of the last scene integrates the same way. */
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
uint pcg(uint v){uint s=v*747796405u+2891336453u;uint w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
float h2(float a,float b){return float(pcg(uint(int(a))+pcg(uint(int(b)))))*2.3283064365e-10;}
float wave(float x,float n){float i=floor(x),f=x-i;f=f*f*(3.-2.*f);return mix(h2(mod(i,n),n),h2(mod(i+1.,n),n),f);}
/* threads of one octave: x counts them, tau is time along them, per is how many fall on a css pixel */
vec2 threads(float x,float N,float tau,float per){
  float id=floor(x),f=x-id-.5;
  float a=h2(id,N),b=h2(id,N+1.),c=h2(id,N+2.);
  float w=min(.5,.52*per);
  float cov=1.-smoothstep(w*.3,w*.3+max(per*.95,.001),abs(f+(c-.5)*.3));
  float ph=fract((tau-uT)/(2.6+2.6*b)+a);
  float glint=exp(-(1.-ph)*(3.2+3.*c))*smoothstep(1.,.985,ph);
  return cov*vec2(.16+.56*a*a,glint*(.35+.65*b));
}
vec3 world(vec2 fc,vec2 c,float al,float gain){
  if(gain<.003)return vec3(.022,.032,.075);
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
  l=mix(l,vec2(.17,.12),smoothstep(.3,.62,p0));
  float uu=wells>.5?fract(u*.25):u;
  float hue=.65*wave(uu*9.,9.)+.35*wave(uu*37.,37.),band=.5+wave(uu*17.,17.)*wave(uu*41.,41.)*1.05;
  /* light: threads shine where they run across it, as silk does */
  vec2 T=v/max(length(v),1e-4);
  vec3 Ld=normalize(vec3(uLight-p,1.35)),H=normalize(Ld+vec3(0.,0.,1.));
  float d=dot(T,H.xy),sh=pow(max(0.,1.-d*d),22.);
  float soft=wells>.5?1.:mix(1.,.42,al)*mix(1.,smoothstep(.05,.8,r),al);
  float lum=(l.x*(.3+1.55*sh*soft)*band+l.y*(.55+1.6*sh*soft))*mix(1.,.8,al);
  float fall=wells>.5?smoothstep(3.6,.7,r):smoothstep(4.8,1.1,r);
  vec3 deep=mix(vec3(.01,.27,.27),vec3(.03,.24,.37),hue),mid=mix(vec3(.1,.82,.6),vec3(.16,.72,.88),hue*hue),hi=vec3(.87,1.,.95);
  vec3 col=mix(deep,mid,clamp(lum*1.5,0.,1.));col=mix(col,hi,smoothstep(.45,1.25,lum));
  col*=lum*(.32+.68*fall);
  float front=uRev*5.2,rv=1.-smoothstep(front-.9,front,abs(r-(wells>.5?0.:1.)));
  col*=rv;
  float ga=exp(-abs(r-rs)*8.)*step(.02,rs),go=abs(r-1.);
  if(wells<.5){
    col+=vec3(.12,.85,.62)*ga*.17*(1.-al*.3)*min(1.,uRev*2.);
    col+=vec3(1.,.4,.18)*(exp(-go*9.)*.2+exp(-go*2.6)*.06)*al*min(1.,uRev*2.);
  }else{
    float dw=min(length(p-vec2(1.,0.)),length(p+vec2(1.,0.)));
    col+=vec3(.12,.85,.62)*(exp(-dw*7.)*.32+exp(-dw*2.4)*.07);
  }
  vec3 n0=vec3(.022,.032,.075);
  vec3 gA=mix(vec3(.022,.034,.075),vec3(.010,.086,.090),exp(-r*r*.16)),gB=mix(vec3(.028,.028,.076),vec3(.120,.040,.062),exp(-r*r*.14));
  return mix(n0,wells>.5?gA:mix(gA,gB,al),min(1.,gain))+col*gain;
}
void main(){
  vec2 fc=gl_FragCoord.xy/uK;bool A=fc.x<uSeam;
  vec3 c=A?world(fc,uCA,uW.x,uW.y):world(fc,uCB,uW.z,uW.w);
  vec2 q=fc/uRes;
  c*=1.-.4*pow(length((q-vec2(.5,.47))*vec2(1.05,.95))*1.25,3.);
  c+=(h2(gl_FragCoord.x+uT*61.,gl_FragCoord.y)-.5)/255.;
  o=vec4(pow(max(c,0.),vec3(.92)),1.);
}`;

/* the marks drawn over the threads: letters with a dark edge, the state with its light and its trail, and the ring,
   a solid limit cycle where the flow turns the state and a dotted path where the input does */
const GREEN = a => 'rgba(74,238,186,' + a + ')', TANG = a => 'rgba(255,154,110,' + a + ')', W = a => 'rgba(255,255,255,' + a + ')', MINT = a => 'rgba(150,250,218,' + a + ')';
U.lit = {
  GREEN, TANG, W, MINT,
  maths: { italic: true, font: U.MATH, size: 22, weight: 400, align: 'center' },
  /* a label with a dark edge that keeps it legible over the threads; the edge fades together with the letters */
  halo(ctx, s, x, y, color, o = {}) {
    const al = parseFloat(color.slice(color.lastIndexOf(',') + 1));
    if (!(al > 0.004)) return;
    ctx.font = (o.italic ? 'italic ' : '') + (o.weight || 500) + ' ' + (o.size || 14) + 'px ' + (o.font || U.SANS);
    ctx.textAlign = o.align || 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(6,14,24,' + 0.72 * al + ')'; ctx.strokeText(s, x, y);
    ctx.fillStyle = color; ctx.fillText(s, x, y);
  },
  dot(ctx, x, y, r = 7) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.7);
    g.addColorStop(0, W(0.55)); g.addColorStop(0.35, W(0.14)); g.addColorStop(1, W(0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3.7, 0, U.TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.fill();
  },
  trail(ctx, c, R, th) {
    ctx.lineCap = 'butt';
    for (let i = 0; i < 34; i++) {
      ctx.strokeStyle = W(0.85 * Math.pow(1 - i / 34, 1.6)); ctx.lineWidth = 3.2 * (1 - i / 48);
      ctx.beginPath(); ctx.arc(c[0], c[1], R, -(th - i * 0.034), -(th - (i + 1.12) * 0.034), false); ctx.stroke();
    }
  },
  cycle(ctx, c, R, k = 1, a = 0.95) {
    ctx.strokeStyle = MINT(a); ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(c[0], c[1], R, -Math.PI / 2 - Math.PI * k, -Math.PI / 2 + Math.PI * k); ctx.stroke();
  },
  path(ctx, c, R, k = 1, a = 0.95) {
    ctx.strokeStyle = TANG(a); ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.setLineDash([0.1, 8.2]);
    ctx.beginPath(); ctx.arc(c[0], c[1], R, -Math.PI / 2 - Math.PI * k, -Math.PI / 2 + Math.PI * k); ctx.stroke(); ctx.setLineDash([]);
  }
};

/* the same threads without WebGL: streamlines integrated once and stroked, redrawn only when the member changes */
function weave(ctx, w, h, f, wells) {
  const OM = 1.15, K = 0.9, KC = 1.7, cb = f.cb || f.ca, seam = f.seam === undefined ? w : f.seam;
  const g = f.gain === undefined ? 1 : f.gain, bl = f.b === undefined ? 1 : f.b;
  ctx.fillStyle = 'rgb(9,13,26)'; ctx.fillRect(0, 0, w, h);
  if (g < 0.01) return;
  const one = (c, m, x0, x1) => {
    if (x1 - x0 < 1) return;
    ctx.save(); ctx.beginPath(); ctx.rect(x0, 0, x1 - x0, h); ctx.clip();
    const glow = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], f.R * 3.2);
    glow.addColorStop(0, m > 0.5 && !wells ? 'rgba(62,24,34,' + g + ')' : 'rgba(6,48,52,' + g + ')'); glow.addColorStop(1, 'rgba(9,13,26,0)');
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
        const d = Math.min(0.06, 0.045 / sp) * 1; x += v[0] * d; y += v[1] * d;
        ctx.lineTo(c[0] + x * f.R, c[1] - y * f.R);
      }
      ctx.strokeStyle = 'rgba(' + (k => k < 0.5 ? '45,190,150' : '60,170,200')(op * 7 % 1) + ',' + ((0.08 + 0.5 * op * op) * g).toFixed(3) + ')';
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

/* one renderer per canvas. The program is built on first use, in the background where the browser can;
   the resolution follows the frame rate. Without WebGL the canvas shows the static weave. */
U.silk = (cv, o = {}) => {
  const S = { ok: false, w: 0, h: 0, q: 0, flat: false };
  let gl = null, P = null, loc = {}, lost = false, wait = 0, slow = 0, seen = 0, par = null, pending = false, c2 = null, key = '';
  const cap = o.cap || 1.5;
  const NAMES = ['uRes', 'uCA', 'uCB', 'uLight', 'uK', 'uR', 'uSeam', 'uT', 'uRev', 'uWells', 'uW'];
  function build() {
    try { gl = U.NOGL ? null : cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true }); } catch (e) { gl = null; }
    if (!gl) { flat(); return; }
    par = gl.getExtension('KHR_parallel_shader_compile');
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
    P = gl.createProgram();
    gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(P, 0, 'p'); gl.linkProgram(P);
    pending = true;
  }
  function flat() {
    S.flat = true; S.ok = true; gl = null;
    c2 = cv.getContext('2d');
    if (!c2) { const n = cv.cloneNode(); cv.replaceWith(n); cv = n; c2 = cv.getContext('2d'); }
  }
  function finish() {
    if (par && !gl.getProgramParameter(P, par.COMPLETION_STATUS_KHR)) return;
    pending = false;
    if (!gl.getProgramParameter(P, gl.LINK_STATUS)) { if (!gl.isContextLost()) { console.warn('silk', gl.getProgramInfoLog(P)); flat(); size(); } return; }
    gl.useProgram(P);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    loc = {}; NAMES.forEach(n => { loc[n] = gl.getUniformLocation(P, n); });
    S.ok = true;
  }
  /* true once a frame can be drawn */
  S.start = () => { if (!gl && !S.flat && !lost) build(); if (pending) finish(); return S.ok; };
  cv.addEventListener('webglcontextlost', e => {
    e.preventDefault(); lost = true; S.ok = false; cv.classList.remove('on');
    wait = setTimeout(() => { if (!lost) return; lost = false; flat(); size(); key = ''; if (o.onRestore) o.onRestore(); }, 3500);
  });
  cv.addEventListener('webglcontextrestored', () => { if (!lost) return; clearTimeout(wait); lost = false; build(); if (o.onRestore) o.onRestore(); });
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
    if (lost || !S.start()) return false;
    if (!cv.classList.contains('on')) cv.classList.add('on');
    if (S.flat) {
      const k = [f.ca, f.cb, f.R, f.seam, f.a, f.b, f.gain].map(v => Array.isArray(v) ? v.map(Math.round).join() : typeof v === 'number' ? v.toFixed(2) : '').join('|') + !!f.wells;
      if (k !== key) { key = k; c2.setTransform(S.q, 0, 0, S.q, 0, 0); weave(c2, S.w, S.h, f, !!f.wells); }
      return true;
    }
    gl.viewport(0, 0, cv.width, cv.height);
    gl.uniform2f(loc.uRes, S.w, S.h); gl.uniform1f(loc.uK, cv.width / S.w);
    gl.uniform2f(loc.uCA, f.ca[0], S.h - f.ca[1]);
    const cb = f.cb || f.ca;
    gl.uniform2f(loc.uCB, cb[0], S.h - cb[1]);
    gl.uniform1f(loc.uR, f.R); gl.uniform1f(loc.uSeam, f.seam === undefined ? 1e5 : f.seam);
    gl.uniform1f(loc.uT, f.t); gl.uniform1f(loc.uRev, f.reveal === undefined ? 1 : clamp(f.reveal, 0, 1));
    gl.uniform1f(loc.uWells, f.wells ? 1 : 0);
    const L = f.light || [-1.1, 1];
    gl.uniform2f(loc.uLight, L[0], L[1]);
    const g = f.gain === undefined ? 1 : f.gain;
    gl.uniform4f(loc.uW, f.a || 0, g, f.b === undefined ? 1 : f.b, g);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  };
  S.finish = () => { if (gl) { const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } };
  return S;
};
}
