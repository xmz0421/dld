{
'use strict';
/* The flip-flop flows of the identification plate as lit threads in 3D: every trajectory of the four systems, drawn with
   instanced segments on one canvas behind the four views. Lights run along the threads in the time of the data, so they
   show where each state goes. Threads that overlap take the brighter value, so a bundle keeps its colour. */
const U = window.DLDU;

const VS = `#version 300 es
in vec2 c;in vec3 a,b;in vec4 s;      /* corner; ends of the segment; s: their times, a seed, the radius in css px */
uniform mat3 uR;uniform vec3 uV;      /* rotation; centre and scale of the view in css px, y up */
uniform vec2 uRes;uniform float uQ;
out vec2 xy;flat out vec4 seg;flat out vec4 k;out float z;
vec3 P(vec3 p){vec3 q=uR*p;return vec3(uV.xy+q.xy*uV.z*3.4/(3.4-q.z),q.z);}
void main(){
  if(s.x>uQ){gl_Position=vec4(2.,2.,2.,1.);xy=vec2(0.);seg=vec4(0.);k=vec4(0.);z=0.;return;}
  float f=clamp((uQ-s.x)/max(s.y-s.x,1e-5),0.,1.);
  vec3 p=P(a),q=P(mix(a,b,f));
  vec2 d=q.xy-p.xy;float L=length(d);vec2 t=L>1e-4?d/L:vec2(1.,0.),n=vec2(-t.y,t.x);
  float w=s.w+7.;
  xy=mix(p.xy,q.xy,c.x)+n*c.y*w+t*(c.x*2.-1.)*w;
  seg=vec4(p.xy,q.xy);k=vec4(s.x,mix(s.x,s.y,f),s.z,s.w);z=mix(p.z,q.z,c.x);
  gl_Position=vec4(xy/uRes*2.-1.,0.,1.);
}`;
const FS = `#version 300 es
precision highp float;
in vec2 xy;flat in vec4 seg;flat in vec4 k;in float z;
uniform vec3 uC;uniform float uT;
out vec4 o;
void main(){
  vec2 d=seg.zw-seg.xy;float L2=max(dot(d,d),1e-6),u=clamp(dot(xy-seg.xy,d)/L2,0.,1.),r=length(xy-seg.xy-d*u);
  float near=smoothstep(-1.1,1.1,z),core=1.-smoothstep(k.w-.35,k.w+.75,r),halo=exp(-r*r/(3.2+k.w*k.w*1.6));
  float at=mix(k.x,k.y,u),g=fract(uT/3.1+k.z)*1.3,run=k.w<1.5?exp(-abs(g-at)*26.)*step(at,g):0.;
  float l=core*(.34+.5*near+.5*run)+halo*(.13+.12*near+.5*run);
  vec3 c=mix(uC,vec3(1.),.62*run*core)*min(l,1.);
  o=vec4(c,max(c.r,max(c.g,c.b)));
}`;

U.cubes = (cv, onRestore) => {
  const C = { ok: false, w: 0, h: 0 };
  let gl = null, prog = null, loc = null, corner = null, heads = null, geo = {}, q = 1;
  const F = 10, B = 4 * F;
  function vao(buf) {
    const v = gl.createVertexArray();
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, corner);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    [[1, 3, 0], [2, 3, 12], [3, 4, 24]].forEach(([i, n, at]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, B, at); gl.vertexAttribDivisor(i, 1); });
    gl.bindVertexArray(null);
    return v;
  }
  function build() {
    try { gl = U.NOGL ? null : cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, depth: false, stencil: false, failIfMajorPerformanceCaveat: true }); } catch (e) { gl = null; }
    if (!gl) return;
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    ['c', 'a', 'b', 's'].forEach((n, i) => gl.bindAttribLocation(prog, i, n));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.warn('cubes', gl.getProgramInfoLog(prog)); gl = null; return; }
    gl.useProgram(prog);
    loc = {}; ['uR', 'uV', 'uRes', 'uQ', 'uC', 'uT'].forEach(n => { loc[n] = gl.getUniformLocation(prog, n); });
    corner = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, corner);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const b = gl.createBuffer(); heads = { b, v: null, a: null };
    geo = {};
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
    C.ok = true;
  }
  /* the segments of one system; steps that stay put are left out */
  function segments(sys) {
    if (geo[sys.name]) return geo[sys.name];
    const A = sys._a, N = sys._N, S = sys._S, d = new Float32Array(N * (S - 1) * F);
    let n = 0;
    for (let t = 0; t < N; t++) {
      const b = t * S * 3, seed = (t * 0.61803) % 1;
      let i0 = 0;
      for (let i = 1; i < S; i++) {
        const p = b + i0 * 3, r = b + i * 3;
        if (i < S - 1 && Math.hypot(A[r] - A[p], A[r + 1] - A[p + 1], A[r + 2] - A[p + 2]) < 0.006) continue;
        d.set([A[p], A[p + 1], A[p + 2], A[r], A[r + 1], A[r + 2], i0 / (S - 1), i / (S - 1), seed, 0.7], n * F);
        n++; i0 = i;
      }
    }
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, d.subarray(0, n * F), gl.STATIC_DRAW);
    return (geo[sys.name] = { v: vao(buf), n });
  }
  function ends(sys, q) {
    const A = sys._a, N = sys._N, S = sys._S, x = q * (S - 1), i = Math.min(S - 2, Math.floor(x)), f = x - i;
    if (!heads.a || heads.a.length !== N * F) heads.a = new Float32Array(N * F);
    for (let t = 0; t < N; t++) {
      const b = (t * S + i) * 3, o = t * F;
      for (let k = 0; k < 3; k++) heads.a[o + k] = heads.a[o + 3 + k] = A[b + k] + (A[b + 3 + k] - A[b + k]) * f;
      heads.a[o + 6] = heads.a[o + 7] = 0; heads.a[o + 8] = 0; heads.a[o + 9] = 2;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, heads.b); gl.bufferData(gl.ARRAY_BUFFER, heads.a, gl.DYNAMIC_DRAW);
    if (!heads.v) heads.v = vao(heads.b);
    return N;
  }
  C.fit = () => {
    const k = Math.min(1.75, window.devicePixelRatio || 1);
    C.w = cv.offsetWidth; C.h = cv.offsetHeight;
    const W = Math.max(1, Math.round(C.w * k)), H = Math.max(1, Math.round(C.h * k));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  };
  /* views: { sys, color: [r, g, b] in 0..255, x, y, s: centre and scale in css px from the top left, R: rows of the rotation } */
  C.draw = (views, q, t) => {
    if (!C.ok) return false;
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(loc.uRes, C.w, C.h); gl.uniform1f(loc.uT, t);
    for (const v of views) {
      gl.uniformMatrix3fv(loc.uR, true, v.R);
      gl.uniform3f(loc.uV, v.x, C.h - v.y, v.s);
      gl.uniform3f(loc.uC, v.color[0] / 255, v.color[1] / 255, v.color[2] / 255);
      const g = segments(v.sys);
      gl.uniform1f(loc.uQ, q); gl.bindVertexArray(g.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, g.n);
      const n = ends(v.sys, q);
      gl.uniform1f(loc.uQ, 2); gl.bindVertexArray(heads.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    }
    gl.bindVertexArray(null);
    return true;
  };
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); C.ok = false; cv.style.visibility = 'hidden'; onRestore(); });
  cv.addEventListener('webglcontextrestored', () => { build(); cv.style.visibility = ''; onRestore(); });
  build();
  return C;
};
}
