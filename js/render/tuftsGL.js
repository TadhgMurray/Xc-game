// The grass tufts, fallen leaves and stones near the lens (chaseScenery.js tufts()), drawn by the graphics card into the 3D
// ground's picture. What stands in a meter of the course goes up once, as its row comes into view (put); a frame then sends where
// each row is from the lens and how many of its things are near enough to be drawn, not a curve for each of thousands of blades.
//
// As the canvas has it, each of the nine kinds (tufts()'s paths) is one shape however its blades cross, laid over the ground in
// one color: so first how much of each pixel each kind covers (masks, before the ground is drawn: a phone's GPU then needn't
// set the ground's picture aside), then their colors, one kind after another (paint, over the ground).

/** things to a line of the list, lines to begin with for a row, and rows kept (more than are ever in view: 82) */
const LINE = 256, ROWS = 128, WIDE = 1024;
/** numbers a thing in the list: where it stands from its row's middle (3), what it has of its shape (4), which of its row's
 * tufts it is of, its kind, and which side's slope it lies on, or a spare */
export const THING = 12;

const VS = `#version 300 es
precision highp float;precision highp int;
uniform highp sampler2D tB;uniform highp sampler2D tR;uniform highp usampler2D tV;
uniform vec4 uRot;uniform vec4 uLens;uniform vec2 uSize;uniform float uW;uniform int uL;
flat out vec4 p01;flat out vec4 p2;flat out int kind;out vec2 at;
void main(){
  int id=gl_VertexID/6,c=gl_VertexID%6,cap=uL*${LINE},row=id/cap,q=id-row*cap;
  ivec2 t=ivec2((q%${LINE})*3,row*uL+q/${LINE});
  vec4 A=texelFetch(tB,t,0),B=texelFetch(tB,t+ivec2(1,0),0),C=texelFetch(tB,t+ivec2(2,0),0);
  vec4 R=texelFetch(tR,ivec2(0,row),0),S=texelFetch(tR,ivec2(1,row),0);
  gl_Position=vec4(2.0,2.0,0.0,1.0);p01=vec4(0.0);p2=vec4(0.0);kind=0;at=vec2(0.0);
  if(texelFetch(tV,ivec2(int(C.x),row),0).r!=0u)return;
  vec3 d=R.xyz+A.xyz;
  float fwd=d.x*uRot.x+d.y*uRot.y,far=fwd*uRot.z-d.z*uRot.w;
  if(far<0.35)return;
  float k=uLens.z/far,x=uLens.x+(d.x*uRot.y-d.y*uRot.x)*k,y=uLens.y-(fwd*uRot.w+d.z*uRot.z)*k;
  if(y>R.w||y<-40.0||x<-20.0||x>uW+20.0)return;
  float s=uLens.w,ks=k*s;vec2 o=vec2(x,y)*s,lo,hi;
  kind=int(C.y);
  if(kind<4){
    vec2 a=o+vec2(B.x*ks,0.0),b=a+vec2(B.y*0.3,-B.z*0.6)*ks,e=a+vec2(B.y,-B.w)*ks;
    p01=vec4(a,b);p2=vec4(e,0.0,0.0);
    lo=min(min(a,b),e)-1.5;hi=max(max(a,b),e)+1.5;
  }else{
    float v=abs(C.z<0.5?S.x:C.z<1.5?S.y:S.z)/max(1.0,k);
    if(kind<7){float sq=clamp(v*2.0,0.35,0.8);p01=vec4(o,B.xy*ks);p2=vec4(sq,0.0,0.0,0.0);float r=length(B.xy)*ks+1.0;lo=o-r;hi=o+r;}
    else{float r=B.x*ks;p01=vec4(o,r,r*clamp(v*2.2,0.3,0.7));lo=o-r-1.0;hi=o+r+1.0;}
  }
  at=vec2(c==0||c==3||c==5?lo.x:hi.x,c<2||c==3?lo.y:hi.y);
  gl_Position=vec4(at.x/uSize.x*2.0-1.0,1.0-at.y/uSize.y*2.0,0.0,1.0);
}`;
const FS = `#version 300 es
precision highp float;precision highp int;
flat in vec4 p01;flat in vec4 p2;flat in int kind;in vec2 at;
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;layout(location=2) out vec4 o2;
// a line a pixel wide as the canvas draws one: across it, split between the two pixels it is nearest, along it as much of each
// as it reaches
float seg(vec2 p,vec2 a,vec2 b){
  vec2 u=b-a;
  if(abs(u.x)>abs(u.y)){p=p.yx;a=a.yx;b=b.yx;u=u.yx;}
  if(abs(u.y)<1e-4)return 0.0;
  float l=clamp(min(p.y+0.5,max(a.y,b.y))-max(p.y-0.5,min(a.y,b.y)),0.0,1.0);
  return l*max(0.0,1.0-abs(a.x+(p.y-a.y)*u.x/u.y-p.x));
}
void main(){
  float c=0.0;
  if(kind<4){
    // (its round ends a little past where it starts and stops; as many straight pieces as its bend asks for)
    vec2 a=p01.xy,b=p01.zw,e=p2.xy;a-=normalize(b-a+1e-6)*0.3927;e+=normalize(e-b+1e-6)*0.3927;
    vec2 w=ceil(abs((a+e)*0.5-b)),l=a;float d=max(w.x,w.y)+0.5*min(w.x,w.y),o=1.0;int n=d<1.0?1:d<4.0?2:d<16.0?4:8;
    for(int i=1;i<=n;i++){float t=float(i)/float(n);vec2 q=mix(mix(a,b,t),mix(b,e,t),t);o*=1.0-0.5*seg(at,l,q);l=q;}
    c=1.0-o;
  }else{
    for(int i=0;i<64;i++){
      vec2 p=at+(vec2(float(i&7),float(i>>3))-3.5)*0.125-p01.xy;
      if(kind<7){p.y/=p2.x;vec2 u=p01.zw;float r=dot(u,u);p=vec2(dot(p,u),(p.y*u.x-p.x*u.y)/0.45)/max(r,1e-6);c+=abs(p.x)+abs(p.y)<=1.0?0.015625:0.0;}
      else{p=abs(p/p01.zw);c+=max(p.x,p.y)*0.73+min(p.x,p.y)*0.27<=0.73?0.015625:0.0;}
    }
  }
  if(c<=0.0)discard;
  vec4 h=vec4(kind%4==0,kind%4==1,kind%4==2,kind%4==3)*c;int g=kind/4;
  o0=g==0?h:vec4(0.0);o1=g==1?h:vec4(0.0);o2=g==2?h:vec4(0.0);
}`;
const PVS = '#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.0:-1.0,gl_VertexID==2?3.0:-1.0,0.0,1.0);}';
const PFS = `#version 300 es
precision highp float;precision highp int;
uniform sampler2D m0;uniform sampler2D m1;uniform sampler2D m2;uniform vec4 uC[9];out vec4 fc;
void main(){
  ivec2 q=ivec2(gl_FragCoord.xy);
  vec4 M[3];M[0]=texelFetch(m0,q,0);M[1]=texelFetch(m1,q,0);M[2]=texelFetch(m2,q,0);
  vec4 o=vec4(0.0);
  for(int i=0;i<9;i++){float a=M[i/4][i%4]*uC[i].a;o=vec4(uC[i].rgb*a,a)+o*(1.0-a);}
  if(o.a<=0.0)discard;
  // (the canvas, laying blade over blade, loses a little of each to rounding: so much less here)
  fc=vec4(max(o.rgb-2.5*o.a/255.0,0.0),o.a);
}`;

export class TuftsGL {
  /** @param {WebGL2RenderingContext} gl */
  constructor(gl) {
    this.gl = gl;
    /** @param {string} v @param {string} f */
    const link = (v, f) => {
      const p = /** @type {WebGLProgram} */ (gl.createProgram());
      for (const [t, s] of /** @type {[number, string][]} */ ([[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]])) {
        const h = /** @type {WebGLShader} */ (gl.createShader(t)); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h);
      }
      gl.linkProgram(p); return p;
    };
    /** (asked about once they are first wanted, by when they're done) @type {WebGLProgram} */ this.pm = link(VS, FS); /** @type {WebGLProgram} */ this.pp = link(PVS, PFS);
    this.ok = true; this.asked = false; /** rows sent this frame */ this.sent = 0;
    /** lines of the list for each row */ this.L = 2;
    /** what each row of the list holds: its row of tufts, as it was made */ this.of = new Float64Array(ROWS).fill(NaN);
    /** each row's place this frame, and what of it is hidden */ this.R = new Float32Array(ROWS * 8); this.hid = new Uint8Array(WIDE * ROWS); this.some = new Int16Array(ROWS);
    this.first = new Int32Array(ROWS); this.count = new Int32Array(ROWS); this.n = 0; /** 1: a row whose hidden ones have changed since last sent */ this.new = new Uint8Array(ROWS);
    const M = gl.getExtension('WEBGL_multi_draw'); this.multi = M && 'multiDrawArraysWEBGL' in M ? M : null;
    this.vao = gl.createVertexArray(); this.w = 0; this.h = 0;
    this.tB = this.tex(); this.tR = this.tex(); this.tV = this.tex(); this.m = [this.tex(), this.tex(), this.tex()];
    this.fbo = gl.createFramebuffer(); this.lines();
    gl.bindTexture(gl.TEXTURE_2D, this.tR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 2, ROWS, 0, gl.RGBA, gl.FLOAT, null);
    gl.bindTexture(gl.TEXTURE_2D, this.tV); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8UI, WIDE, ROWS, 0, gl.RED_INTEGER, gl.UNSIGNED_BYTE, this.hid);
    gl.activeTexture(gl.TEXTURE0);
  }
  tex() {
    const gl = this.gl, t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    return t;
  }
  lines() {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, this.tB);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, LINE * 3, ROWS * this.L, 0, gl.RGBA, gl.FLOAT, null);
    this.of.fill(NaN); this.buf = new Float32Array(LINE * this.L * THING);
  }
  /** a frame begun: none of its rows yet, nor any sent */
  begin() { this.n = 0; this.sent = 0; }
  /** how many rows' lists are kept, the one after another */ get rows() { return ROWS; }
  /** whether row m's things, as made at gen, are up @param {number} m @param {number} gen */
  has(m, gen) { return this.of[m & (ROWS - 1)] === gen; }
  /** room for n things in a row: its list to fill @param {number} n @returns {Float32Array} */
  room(n) {
    if (n > LINE * this.L) { this.L = Math.ceil(n / LINE); this.lines(); }
    return /** @type {Float32Array} */ (this.buf);
  }
  /** row m's list (room()'s, n things) up @param {number} m @param {number} gen @param {number} n */
  put(m, gen, n) {
    const gl = this.gl, r = m & (ROWS - 1), h = Math.ceil(n / LINE);
    this.of[r] = gen; this.sent++;
    if (this.some[r]) { this.hid.fill(0, r * WIDE, (r + 1) * WIDE); this.some[r] = 0; this.new[r] = 1; }
    if (!h) return;
    gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, this.tB);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, r * this.L, LINE * 3, h, gl.RGBA, gl.FLOAT, /** @type {Float32Array} */ (this.buf));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); // (as whatever sends pictures here finds it)
  }
  /** whether any of row m's are hidden, as it was last left @param {number} m */
  hides(m) { return this.some[m & (ROWS - 1)] > 0; }
  /** tuft i of row m hidden this frame, or not @param {number} m @param {number} i @param {boolean} on */
  hide(m, i, on) {
    const r = m & (ROWS - 1), o = r * WIDE + i, v = on ? 1 : 0;
    if (i >= WIDE) return; // (no row has so many: never another row's)
    if (this.hid[o] === v) return;
    this.hid[o] = v; this.some[r] += on ? 1 : -1; this.new[r] = 1;
  }
  /** the first n things of row m drawn: its middle from the lens, the line it is cut at, and its slopes, left, middle, right
   * @param {number} m @param {number} n @param {number} x @param {number} y @param {number} z @param {number} cy @param {Float64Array} vy */
  // eslint-disable-next-line max-params -- eighty a frame
  row(m, n, x, y, z, cy, vy) {
    const r = m & (ROWS - 1), R = this.R, o = r * 8;
    R[o] = x; R[o + 1] = y; R[o + 2] = z; R[o + 3] = cy; R[o + 4] = vy[0]; R[o + 5] = vy[1]; R[o + 6] = vy[2];
    this.first[this.n] = r * this.L * LINE * 6; this.count[this.n++] = n * 6;
  }
  /** @param {number} w @param {number} h */
  size(w, h) {
    if (this.w === w && this.h === h) return;
    const gl = this.gl; this.w = w; this.h = h;
    gl.activeTexture(gl.TEXTURE10); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    this.m.forEach((t, i) => {
      gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
    });
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT0 + 1, gl.COLOR_ATTACHMENT0 + 2]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** its programs, once they're wanted: false if this card won't have them */
  ready() {
    if (this.asked) return this.ok;
    this.asked = true;
    const gl = this.gl;
    for (const p of [this.pm, this.pp]) if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) { console.warn('tufts', gl.getProgramInfoLog(p)); this.ok = false; }
    if (!this.ok) return false;
    /** @param {WebGLProgram} p @param {string} k */ const at = (p, k) => gl.getUniformLocation(p, k);
    gl.useProgram(this.pm); gl.uniform1i(at(this.pm, 'tB'), 10); gl.uniform1i(at(this.pm, 'tR'), 11); gl.uniform1i(at(this.pm, 'tV'), 12);
    this.u = Object.fromEntries(['uRot', 'uLens', 'uSize', 'uW', 'uL'].map((k) => [k, at(this.pm, k)]));
    gl.useProgram(this.pp); for (let i = 0; i < 3; i++) gl.uniform1i(at(this.pp, `m${i}`), 10 + i);
    this.uC = at(this.pp, 'uC');
    return true;
  }
  /**
   * How much of each pixel each kind covers. @param {{ cx: number, cyS: number, F: number, cy_: number, sy_: number, cp_: number, sp_: number }} v the lens
   * @param {{ w: number, h: number, dpr: number, W: number }} o the picture's size, its pixels to one of the page's, and the page's width
   */
  masks(v, { w, h, dpr, W }) {
    if (!this.n || !this.ready()) return;
    const gl = this.gl, u = /** @type {Record<string, WebGLUniformLocation>} */ (this.u);
    this.size(w, h);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.activeTexture(gl.TEXTURE12); gl.bindTexture(gl.TEXTURE_2D, this.tV);
    // (only the rows changed, and any few between them: once the rows in view went around past the last, all 128 KB went up each frame)
    for (let a = 0, N = this.new; a < ROWS; a++) {
      if (!N[a]) continue;
      let b = a + 1;
      for (let q = b; q < ROWS && q < b + 4; q++) if (N[q]) b = q + 1;
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, a, WIDE, b - a, gl.RED_INTEGER, gl.UNSIGNED_BYTE, this.hid, a * WIDE);
      N.fill(0, a, b); a = b;
    }
    gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, this.tR);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 2, ROWS, gl.RGBA, gl.FLOAT, this.R);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, this.tB);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    gl.useProgram(this.pm); gl.bindVertexArray(this.vao);
    gl.uniform4f(u.uRot, v.cy_, v.sy_, v.cp_, v.sp_); gl.uniform4f(u.uLens, v.cx, v.cyS, v.F, dpr); gl.uniform2f(u.uSize, w, h);
    gl.uniform1f(u.uW, W); gl.uniform1i(u.uL, this.L);
    if (this.multi) this.multi.multiDrawArraysWEBGL(gl.TRIANGLES, this.first, 0, this.count, 0, this.n);
    else for (let i = 0; i < this.n; i++) gl.drawArrays(gl.TRIANGLES, this.first[i], this.count[i]);
    gl.disable(gl.BLEND); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0);
  }
  /** all of it done once with nothing to show, before a race (GroundGL.preDraw): a card's first use of a program is a long one
   * @param {number} w @param {number} h */
  warm(w, h) {
    this.begin(); this.row(0, 1, 0, 0, 0, -1e9, new Float64Array(3)); // (cut away: above all of the picture)
    this.masks({ cx: 0, cyS: 0, F: 1, cy_: 1, sy_: 0, cp_: 1, sp_: 0 }, { w, h, dpr: 1, W: 1 });
    this.paint(new Float32Array(36)); this.begin();
  }
  /** their colors over what is drawn (nothing of the depths touched) @param {Float32Array} C each kind's: r, g, b, how solid */
  paint(C) {
    if (!this.n || !this.ok) return;
    const gl = this.gl;
    this.m.forEach((t, i) => { gl.activeTexture(gl.TEXTURE10 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.pp); gl.bindVertexArray(this.vao); gl.uniform4fv(/** @type {WebGLUniformLocation} */ (this.uC), C);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.activeTexture(gl.TEXTURE0);
  }
}
