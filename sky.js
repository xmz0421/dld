{
'use strict';
/* The night sky of the two dark scenes: 1543 in the story, and the closing. It is the northern sky as it stands over
   Europe, drawn in the stereographic projection of a planisphere around the celestial pole and turning about it. The
   shader holds the ground, the Milky Way (a map from tools/bake_sky.py) and thousands of faint stars; the canvas above it
   draws the bright stars at their catalogue places, the figures of the constellations and a graticule. A longer
   exposure draws every star out into its arc around the pole. */
const U = window.DLDU;
const { clamp, TAU } = U, sm = U.smooth;

const FS = `#version 300 es
precision highp float;precision highp int;
out vec4 o;
uniform vec2 uRes,uPole;uniform vec4 uV;       /* uV: centre and radii of the quiet place where the text stands */
uniform float uK,uS,uTurn,uExpo,uT,uN,uGlow,uE,uAmp;uniform vec4 uEdge;uniform vec2 uOff;   /* uEdge: heights of the dusk above and the dawn below, and how far the dawn has come; uOff: how far the canvas stands inside them */
uniform sampler2D uMap;
const float TAU=6.28318530718;
uint pcg(uint v){uint s=v*747796405u+2891336453u;uint w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
vec3 night(vec2 fc){
  vec2 q=fc/uRes,p=fc-uPole;float r=length(p),ra=uTurn-atan(p.y,p.x),y=q.y;
  vec3 zen=vec3(.021,.028,.082),mid=vec3(.044,.056,.152),low=vec3(.118,.100,.250);
  vec3 c=mix(mix(low,mid,smoothstep(-.1,.42,y)),zen,smoothstep(.3,1.05,y));
  /* the last light under the horizon */
  float side=.72+.28*cos((q.x-.62)*3.4),e=uGlow*side;
  c=mix(c,vec3(.33,.20,.36),e*.78*exp(-y*5.2));
  c=mix(c,vec3(.80,.44,.42),e*.80*exp(-y*10.5));
  c=mix(c,vec3(1.,.77,.56),e*.72*exp(-y*24.));
  float dark=1.-e*smoothstep(.34,.0,y)*.85;
  vec2 z=(fc-uV.xy)/uV.zw;float quiet=mix(.26,1.,smoothstep(.55,1.2,length(z)));
  /* the Milky Way */
  float cs=cos(uTurn),sn=sin(uTurn);vec2 s=p/uS,m=vec2(s.x*cs+s.y*sn,-s.x*sn+s.y*cs);
  vec3 way=texture(uMap,m/uE*vec2(.5,-.5)+.5).rgb*uAmp;
  float mw=dot(way,vec3(.4));
  c+=way*(1.-.35*c)*.86*dark*mix(1.,quiet,.7);
  /* faint stars: every ring around the pole carries a few, more of them inside the band */
  const float W=3.2;float px=1./uK;
  for(int j=0;j<2;j++)for(int k=0;k<5;k++){
    float i=floor(r/W-.5)+float(j);if(i<0.)continue;
    uint h=pcg(uint(int(i))*11u+uint(k)+77u),h1=pcg(h);
    float a=float(h&1023u)/1023.;
    if(a>clamp(i*W/700.,.14,1.)*.46+mw*.55)continue;
    float b=float((h>>10u)&255u)/255.,g=float(h1&4095u)/4096.,m5=float((h1>>12u)&1023u)/1023.,t=float((h1>>22u)&255u)/255.;
    float rr=(i+.12+.76*b)*W,back=mod(ra-g*TAU,TAU),near=min(back,TAU-back)*r,dr=abs(r-rr),mag=pow(m5,7.);
    float sz=.5+.85*mag,lum=(.32+.68*mag)*(.76+.24*sin(uT*(.8+2.6*t)+g*90.));
    float pt=1.-smoothstep(sz-.1,sz+px*1.1,length(vec2(near,dr)));
    float len=uExpo*(.75+.5*t),tr=len>0.?step(back,len)*(1.-smoothstep(sz*.35,sz*.35+px,dr))*pow(1.-clamp(back/max(len,1e-4),0.,1.),.8):0.;
    c+=mix(vec3(.74,.83,1.),vec3(1.,.84,.66),smoothstep(.45,1.,t))*lum*max(pt,tr*.85)*dark*quiet;
  }
  c*=1.-.22*pow(length((q-vec2(.55,.5))*vec2(1.,.9))*1.3,3.);
  return c+(float(pcg(uint(gl_FragCoord.x)+pcg(uint(gl_FragCoord.y))))*2.3283064365e-10-.5)/200.;
}
/* a sky between day (x = 0) and night (x = 1), through four colours, mixed in light rather than in code values */
vec3 mixl(vec3 a,vec3 b,float t){return sqrt(mix(a*a,b*b,t));}
vec3 ramp(float x,vec3 a,vec3 b,vec3 c,vec3 d,vec3 e){x=clamp(x,0.,1.)*4.;
  return x<1.?mixl(a,b,x*x*(1.6-.6*x)):x<2.?mixl(b,c,x-1.):x<3.?mixl(c,d,x-2.):mixl(d,e,x-3.);}
void main(){
  vec2 fc=gl_FragCoord.xy/uK;
  if(uEdge.x>0.){
    vec3 n=night(fc);float qx=fc.x/uRes.x,t=(uRes.y-fc.y+uOff.x)/uEdge.x,b=(fc.y+uOff.y)/uEdge.y;
    if(t<1.){t+=.10*(cos((qx-.30)*2.6)-.55)*smoothstep(0.,.45,t);
      n=mixl(ramp(t*1.22,vec3(.953,.961,.973),vec3(.984,.915,.880),vec3(.925,.735,.720),vec3(.610,.450,.600),vec3(.205,.170,.375)),n,smoothstep(.55,1.,t));}
    if(b<1.){b-=.13*(cos((qx-.68)*2.7)-.35)*smoothstep(0.,.4,b);float k=uEdge.z;
      n=mixl(ramp(b*1.24,vec3(.988,.989,.992),mix(vec3(.90,.84,.87),vec3(1.,.925,.845),k),mix(vec3(.66,.55,.66),vec3(.985,.760,.650),k),mix(vec3(.33,.27,.45),vec3(.700,.455,.560),k),vec3(.165,.135,.330)),n,smoothstep(.52,1.,b));}
    o=vec4(n+(float(pcg(uint(gl_FragCoord.x)*3u+pcg(uint(gl_FragCoord.y))))*2.3283064365e-10-.5)/200.,1.);return;
  }
  if(uN>=.999){o=vec4(night(fc),1.);return;}
  /* nightfall: the edge of the day crosses the plane from the upper right, through peach and rose into the blue */
  vec2 q=fc/uRes;float d=.5+dot(q-.5,normalize(vec2(-.8,-.62)))*.78,k=smoothstep(0.,1.,(uN*1.95-d)/.95);
  vec3 dusk=mix(vec3(1.,.86,.76),vec3(.93,.60,.58),smoothstep(.0,.34,k));dusk=mix(dusk,vec3(.36,.26,.50),smoothstep(.26,.56,k));
  float a=smoothstep(0.,.42,k);
  o=vec4(mix(dusk,night(fc),smoothstep(.42,.92,k))*a,a);
}`;

const E = 1.75;                                   // half the width of the map, in units of the equator's radius
U.GLSL.sky = {
  fs: FS,
  names: ['uRes', 'uPole', 'uV', 'uK', 'uS', 'uTurn', 'uExpo', 'uT', 'uN', 'uGlow', 'uE', 'uAmp', 'uMap', 'uEdge', 'uOff'],
  prepare(gl, r) {
    r.tex = gl.createTexture(); r.since = 0;
    gl.bindTexture(gl.TEXTURE_2D, r.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const im = new Image();
    im.onload = () => {
      if (gl.isContextLost()) return;
      gl.bindTexture(gl.TEXTURE_2D, r.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
      r.since = performance.now();
      if (U.RM) U.redraw();
    };
    im.src = 'figures/sky.webp?v=20261222d';
  },
  /* f: n, how far night has fallen; pole and scale (px of the equator) from the top left; turn; expo, the arc of the
     exposure; glow under the horizon; quiet: [x, y, rx, ry] */
  set(gl, l, S, f, r) {
    const q = f.quiet || [-1e5, 0, 1, 1];
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, r.tex); gl.uniform1i(l.uMap, 0);
    gl.uniform2f(l.uPole, f.pole[0], S.h - f.pole[1]); gl.uniform1f(l.uS, f.scale); gl.uniform1f(l.uE, E);
    gl.uniform1f(l.uTurn, f.turn % TAU); gl.uniform1f(l.uExpo, f.expo || 0); gl.uniform1f(l.uT, f.t % 1000);
    gl.uniform1f(l.uN, f.n); gl.uniform1f(l.uGlow, f.glow || 0); gl.uniform1f(l.uAmp, r.since ? (f.amp === undefined ? 1 : f.amp) * (U.RM ? 1 : sm(0, 1400, performance.now() - r.since)) : 0);
    gl.uniform4f(l.uV, q[0], S.h - q[1], q[2], q[3]);
    const e = f.edge || [0, 0, 0]; gl.uniform4f(l.uEdge, e[0], e[1], e[2], 0); gl.uniform2f(l.uOff, f.off ? f.off[0] : 0, f.off ? f.off[1] : 0);
  },
  /* without WebGL: the ground and a still scatter of stars */
  flat(ctx, w, h, f) {
    ctx.save(); ctx.globalAlpha = f.n;
    const g = ctx.createLinearGradient(0, 0, 0, h), k = f.glow || 0;
    g.addColorStop(0, 'rgb(6,8,22)'); g.addColorStop(0.62, 'rgb(12,15,40)'); g.addColorStop(0.86, 'rgb(' + Math.round(24 + 30 * k) + ',' + Math.round(21 + 14 * k) + ',' + Math.round(56 + 22 * k) + ')');
    g.addColorStop(1, 'rgb(' + Math.round(30 + 170 * k) + ',' + Math.round(26 + 100 * k) + ',' + Math.round(64 + 44 * k) + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const e = f.edge, O = f.off || [0, 0];
    let s = 91; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 520; i++) {
      const x = rnd() * w, y = rnd() * h, m = Math.pow(rnd(), 5), q = f.quiet, dim = q && Math.hypot((x - q[0]) / q[2], (y - q[1]) / q[3]) < 0.9 ? 0.25 : 1;
      ctx.fillStyle = 'rgba(226,232,255,' + ((0.16 + 0.7 * m) * dim * (y > h * 0.86 ? 1 - k * 0.8 : 1)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(x, y, 0.45 + 0.9 * m, 0, TAU); ctx.fill();
    }
    if (e) for (const [y0, y1, c] of [[-O[0], e[0] - O[0], ['243,245,248,1', '250,222,206,1', '213,143,153,.96', '69,51,107,.8', '69,51,107,0']], [h + O[1], h + O[1] - e[1], ['252,252,253,1', '255,221,190,1', '231,139,133,.96', '84,55,107,.8', '84,55,107,0']]]) {
      const q = ctx.createLinearGradient(0, y0, 0, y1);
      c.forEach((v, i) => q.addColorStop([0, 0.22, 0.45, 0.68, 1][i], 'rgba(' + v + ')'));
      ctx.fillStyle = q; ctx.fillRect(0, Math.min(y0, y1), w, Math.abs(y1 - y0));
    }
    ctx.restore();
  }
};

/* ------------------------------------------------------------------ the bright stars: right ascension in hours, declination
   in degrees, magnitude, colour (0 blue-white to 1 orange). Figures join the stars of each constellation. */
const F = {
  uma: [[11.062, 61.75, 1.8, .8], [11.031, 56.38, 2.4, .1], [11.897, 53.69, 2.4, .1], [12.257, 57.03, 3.3, .1], [12.9, 55.96, 1.8, .1], [13.399, 54.93, 2.2, .1], [13.792, 49.31, 1.9, 0], [8.504, 60.72, 3.4, .6], [9.525, 63.06, 3.7, .3], [9.85, 59.04, 3.8, .3], [9.548, 51.68, 3.2, .4], [8.987, 48.04, 3.1, .1], [9.06, 47.16, 3.6, .1], [11.767, 47.78, 3.7, .8], [11.161, 44.5, 3, .8], [10.372, 41.5, 3.1, 1], [10.285, 42.91, 3.5, .1], [11.308, 33.09, 3.5, .8], [11.303, 31.53, 3.8, .5]],
  umi: [[2.53, 89.26, 2, .4], [17.537, 86.59, 4.4, .1], [16.766, 82.04, 4.2, .6], [15.734, 77.79, 4.3, .1], [14.845, 74.16, 2.1, .9], [15.345, 71.83, 3, .1], [16.292, 75.76, 4.9, .3]],
  cas: [[.153, 59.15, 2.3, .3], [.675, 56.54, 2.2, .9], [.945, 60.72, 2.5, 0], [1.43, 60.24, 2.7, .1], [1.907, 63.67, 3.4, 0]],
  cep: [[21.31, 62.59, 2.5, .1], [21.478, 70.56, 3.2, 0], [23.656, 77.63, 3.2, .9], [22.828, 66.2, 3.5, .9], [22.181, 58.2, 3.4, .9]],
  dra: [[11.523, 69.33, 3.8, 1], [12.558, 69.79, 3.9, 0], [14.073, 64.38, 3.7, .1], [15.415, 58.97, 3.3, .9], [16.031, 58.57, 4, .3], [16.4, 61.51, 2.7, .6], [17.146, 65.71, 3.2, 0], [18.351, 72.73, 3.6, .3], [19.803, 70.27, 3.8, .6], [19.209, 67.66, 3.1, .6], [17.892, 56.87, 3.8, .9], [17.943, 51.49, 2.2, 1], [17.507, 52.3, 2.8, .5], [17.537, 55.18, 4.9, .1]],
  per: [[2.845, 55.9, 3.8, .9], [3.08, 53.51, 2.9, .6], [3.405, 49.86, 1.8, .3], [3.715, 47.79, 3, 0], [3.964, 40.01, 2.9, 0], [3.983, 35.79, 4, 0], [3.902, 31.88, 2.9, 0], [3.136, 40.96, 2.1, 0], [3.086, 38.84, 3.4, 1]],
  aur: [[5.278, 46, .1, .5], [5.992, 44.95, 1.9, .1], [5.995, 37.21, 2.6, .1], [5.438, 28.61, 1.7, 0], [4.95, 33.17, 2.7, 1], [5.109, 41.23, 3.2, 0], [5.033, 43.82, 3, .3]],
  and: [[.14, 29.09, 2.1, 0], [.655, 30.86, 3.3, .9], [1.162, 35.62, 2.1, 1], [2.065, 42.33, 2.2, .9]],
  peg: [[23.063, 28.08, 2.4, 1], [23.079, 15.21, 2.5, 0], [.221, 15.18, 2.8, 0], [21.736, 9.88, 2.4, 1], [22.717, 30.22, 2.9, .5]],
  cyg: [[20.69, 45.28, 1.3, .1], [20.371, 40.26, 2.2, .3], [19.938, 35.08, 3.9, .9], [19.512, 27.96, 3.1, .9], [19.285, 53.37, 3.8, .7], [19.495, 51.73, 3.8, .1], [19.75, 45.13, 2.9, 0], [20.77, 33.97, 2.5, .9], [21.216, 30.23, 3.2, .7]],
  lyr: [[18.616, 38.78, 0, .1], [18.746, 37.61, 4.4, .1], [18.835, 33.36, 3.5, 0], [18.982, 32.69, 3.2, 0], [18.908, 36.9, 4.3, 1]],
  her: [[16.504, 21.49, 2.8, .6], [16.688, 31.6, 2.8, .5], [16.715, 38.92, 3.5, .6], [17.251, 36.81, 3.2, 1], [17.005, 30.93, 3.9, .1], [17.25, 24.84, 3.1, .1]],
  crb: [[15.549, 31.36, 4.1, 0], [15.464, 29.11, 3.7, .2], [15.578, 26.71, 2.2, .1], [15.712, 26.3, 3.8, .1], [15.827, 26.07, 4.6, .5], [15.96, 26.88, 4.2, .9]],
  boo: [[14.261, 19.18, 0, .9], [14.75, 27.07, 2.4, .8], [15.258, 33.31, 3.5, .6], [15.032, 40.39, 3.5, .6], [14.535, 38.31, 3, .1], [14.531, 30.37, 3.6, .9], [13.911, 18.4, 2.7, .5]],
  leo: [[10.139, 11.97, 1.4, 0], [10.122, 16.76, 3.5, .1], [10.333, 19.84, 2, .9], [10.278, 23.42, 3.4, .2], [9.879, 26.01, 3.9, .9], [9.764, 23.77, 3, .5], [11.235, 20.52, 2.6, .1], [11.818, 14.57, 2.1, .1], [11.237, 15.43, 3.3, .1]],
  gem: [[7.577, 31.89, 1.6, .1], [6.732, 25.13, 3, .6], [6.383, 22.51, 2.9, 1], [7.755, 28.03, 1.1, .9], [7.335, 21.98, 3.5, .3], [7.069, 20.57, 3.8, .5], [6.629, 16.4, 1.9, .1]],
  tau: [[4.599, 16.51, .9, 1], [5.627, 21.14, 3, 0], [3.791, 24.11, 2.9, 0]],
  ari: [[2.12, 23.46, 2, .9], [1.911, 20.81, 2.6, .1]],
  tri: [[1.885, 29.58, 3.4, .3], [2.159, 34.99, 3, .1], [2.289, 33.85, 4, .1]],
  aql: [[19.846, 8.87, .8, .1], [19.771, 10.61, 2.7, 1], [19.09, 13.86, 3, .1]],
  cvn: [[12.934, 38.32, 2.9, 0], [12.562, 41.36, 4.2, .4]],
  cmi: [[7.655, 5.22, .4, .3], [7.453, 8.29, 2.9, 0]],
  ori: [[5.919, 7.41, .5, 1], [5.419, 6.35, 1.6, 0], [5.533, -.3, 2.2, 0], [5.604, -1.2, 1.7, 0], [5.679, -1.94, 1.8, 0]]
};
const J = {
  uma: [0, 1, 2, 3, 0, -1, 3, 4, 5, 6, -1, 0, 8, 7, 9, 1, -1, 9, 10, 11, -1, 10, 12, -1, 2, 13, 14, 15, 16, -1, 13, 17, 18], umi: [0, 1, 2, 3, 4, 5, 6, 3], cas: [0, 1, 2, 3, 4], cep: [0, 1, 2, 3, 4, 0, -1, 1, 3],
  dra: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 10], per: [0, 1, 2, 3, 4, 5, 6, -1, 2, 7, 8], aur: [0, 1, 2, 3, 4, 5, 6, 0], and: [0, 1, 2, 3], peg: [0, 1, 2, -1, 0, 4, -1, 1, 3],
  cyg: [0, 1, 2, 3, -1, 4, 5, 6, 1, 7, 8], lyr: [0, 1, 2, 3, 4, 1], her: [0, 1, 2, 3, 4, 1, -1, 4, 5], crb: [0, 1, 2, 3, 4, 5], boo: [0, 1, 2, 3, 4, 5, 0, 6], leo: [0, 1, 2, 3, 4, 5, -1, 2, 6, 7, 8, 0], gem: [0, 1, 2, -1, 3, 4, 5, 6, -1, 0, 3],
  tau: [0, 1, -1, 0, 2], ari: [0, 1], tri: [0, 1, 2, 0], aql: [0, 1, 2], cvn: [0, 1], cmi: [0, 1], ori: [0, 1, 2, 3, 4, 0]
};
const RHO = d => Math.tan((90 - d) * Math.PI / 360);
const STARS = [], LINES = [];
for (const k in F) {
  const at = STARS.length;
  for (const [h, d, m, c] of F[k]) STARS.push({ ra: h / 12 * Math.PI, rho: RHO(d), r: Math.max(0.75, 2.5 - 0.46 * m), b: clamp(1.02 - 0.16 * m, 0.3, 1), c, ph: (h * 7.7 + d) % TAU });
  let p = -1;
  for (const i of J[k]) { if (i < 0) { p = -1; continue; } if (p >= 0) LINES.push([at + p, at + i]); p = i; }
}
/* daylight blue-white to orange, for the bright stars */
const tint = c => { const a = [205, 220, 255], b = [255, 208, 160]; return a.map((v, i) => Math.round(v + (b[i] - v) * c * c)).join(','); };
for (const s of STARS) s.rgb = tint(s.c);

/* the sky over the shader. f as in the shader's set, with alpha a, and dim(x, y) -> 0..1 for the quiet places */
U.sky = (ctx, w, h, f, a = 1) => {
  const [x0, y0] = f.pole, S = f.scale, expo = f.expo || 0, dim = f.dim || (() => 1), k = f.figures === undefined ? 1 : f.figures;
  const at = s => { const th = f.turn - s.ra; return [x0 + S * s.rho * Math.cos(th), y0 - S * s.rho * Math.sin(th)]; };
  const pos = STARS.map(at), out = p => p[0] < -40 || p[0] > w + 40 || p[1] < -40 || p[1] > h + 40;
  ctx.save(); ctx.lineCap = 'round';
  /* graticule: circles of declination every 15 degrees and an hour line every two hours */
  if (k > 0) {
    ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(178,192,255,' + (0.085 * a * k).toFixed(3) + ')';
    for (let d = 75; d >= -15; d -= 15) { ctx.beginPath(); ctx.arc(x0, y0, S * RHO(d), 0, TAU); ctx.stroke(); }
    ctx.beginPath();
    for (let i = 0; i < 12; i++) { const th = f.turn + i / 12 * TAU, r0 = S * RHO(82), r1 = S * RHO(-15); ctx.moveTo(x0 + r0 * Math.cos(th), y0 - r0 * Math.sin(th)); ctx.lineTo(x0 + r1 * Math.cos(th), y0 - r1 * Math.sin(th)); }
    ctx.stroke();
    /* figures: the lines stop short of the stars */
    ctx.lineWidth = 0.9;
    for (const [i, j] of LINES) {
      const p = pos[i], q = pos[j];
      if (out(p) && out(q)) continue;
      const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, g0 = 5 + STARS[i].r, g1 = 5 + STARS[j].r;
      if (l < g0 + g1 + 2) continue;
      ctx.strokeStyle = 'rgba(190,204,255,' + (0.27 * a * k * dim((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)).toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(p[0] + dx / l * g0, p[1] + dy / l * g0); ctx.lineTo(q[0] - dx / l * g1, q[1] - dy / l * g1); ctx.stroke();
    }
  }
  STARS.forEach((s, i) => {
    const p = pos[i];
    if (out(p) && !(expo > 0.02)) return;
    const tw = U.RM ? 0.94 : 0.86 + 0.14 * Math.sin(f.t * (1.1 + s.ph * 0.4) + s.ph * 5), al = a * s.b * tw * dim(p[0], p[1]);
    if (al < 0.01) return;
    if (expo > 0.02) {
      /* the arc behind the star, fading towards its start */
      const R = S * s.rho, th = f.turn - s.ra, a0 = al * 0.88;
      ctx.lineWidth = Math.min(2.2, s.r * 0.86);
      if (ctx.createConicGradient) {
        const g = ctx.createConicGradient(-th, x0, y0);
        g.addColorStop(0, 'rgba(' + s.rgb + ',' + a0.toFixed(3) + ')'); g.addColorStop(expo / TAU * 0.5, 'rgba(' + s.rgb + ',' + (a0 * 0.42).toFixed(3) + ')'); g.addColorStop(expo / TAU, 'rgba(' + s.rgb + ',0)');
        ctx.strokeStyle = g; ctx.beginPath(); ctx.arc(x0, y0, R, -th, -(th - expo), false); ctx.stroke();
      } else for (let j = 0; j < 7; j++) {
        ctx.strokeStyle = 'rgba(' + s.rgb + ',' + (a0 * Math.pow(1 - j / 7, 1.15)).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(x0, y0, R, -(th - expo * j / 7), -(th - expo * (j + 1.04) / 7), false); ctx.stroke();
      }
    }
    if (s.r > 1.5) {
      const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], s.r * 5.4);
      g.addColorStop(0, 'rgba(' + s.rgb + ',' + (0.42 * al).toFixed(3) + ')'); g.addColorStop(0.32, 'rgba(' + s.rgb + ',' + (0.11 * al).toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + s.rgb + ',0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p[0], p[1], s.r * 5.4, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = 'rgba(' + s.rgb + ',' + Math.min(1, al * 1.12).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(p[0], p[1], s.r, 0, TAU); ctx.fill();
  });
  ctx.restore();
};
/* a falling star now and then: where it is at time t, or nothing */
U.meteor = (ctx, w, h, t, a = 1) => {
  const P = 11, k = Math.floor(t / P), u = (t - k * P) / 0.9;
  if (u < 0 || u > 1 || k < 1) return;
  const rnd = i => { const v = Math.sin((k * 7 + i) * 127.1) * 43758.5453; return v - Math.floor(v); };
  const x = w * (0.45 + 0.5 * rnd(1)), y = h * (0.1 + 0.2 * rnd(2)), an = 0.55 + 0.5 * rnd(3), L = 150 + 120 * rnd(4), e = sm(0, 1, u);
  const x1 = x - Math.cos(an) * L * 1.7 * e, y1 = y + Math.sin(an) * L * 1.7 * e, x2 = x1 + Math.cos(an) * L * Math.min(1, u * 3), y2 = y1 - Math.sin(an) * L * Math.min(1, u * 3);
  const g = ctx.createLinearGradient(x1, y1, x2, y2), al = a * Math.sin(Math.PI * Math.min(1, u * 1.02));
  g.addColorStop(0, 'rgba(255,250,235,' + (0.95 * al).toFixed(3) + ')'); g.addColorStop(0.25, 'rgba(214,224,255,' + (0.4 * al).toFixed(3) + ')'); g.addColorStop(1, 'rgba(190,206,255,0)');
  ctx.strokeStyle = g; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
};
}
