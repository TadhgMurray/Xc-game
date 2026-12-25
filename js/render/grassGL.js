// A study, off unless the address asks for it (?copytest=gl, copyTest.js): the grass tufts drawn into the 3D
// picture itself, not on the 2D canvas between two copies of it, so the ground stays there until the sprites go over with
// it: one copy a frame, not two. As Chrome's GPU canvas draws them: each pixel looked at in four places, and a color's
// blades laid on once however many of them cross there. So first which of the four each color covers, a tile of a picture
// for each color, and then all of them over the ground at once.

/** @typedef {import('./chaseGL.js').GroundGL} GroundGL */
/** numbers a mark: 3 or 4 corners (canvas pixels), or a middle and two radii; a line's width; what it is; its kind (its color) */
const N = 11, KINDS = 9;

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 a;layout(location=1) in vec4 b;layout(location=2) in vec3 k;
uniform vec2 sz;uniform vec2 T;flat out vec4 vA;flat out vec4 vB;flat out vec2 vK;out vec2 q;
void main(){
  vec2 lo,hi;
  if(k.y>1.5){lo=a.xy-a.zw;hi=a.xy+a.zw;}
  else{lo=min(min(a.xy,a.zw),b.xy);hi=max(max(a.xy,a.zw),b.xy);if(k.y>0.5){lo=min(lo,b.zw);hi=max(hi,b.zw);}}
  float m=k.y<0.5?k.x*0.5:0.0;
  lo=clamp(floor(lo-m),vec2(0.0),sz);hi=clamp(ceil(hi+m),vec2(0.0),sz);
  q=mix(lo,hi,vec2(gl_VertexID&1,gl_VertexID>>1));
  vA=a;vB=b;vK=k.xy;
  vec2 t=vec2(mod(k.z,T.x),floor(k.z/T.x));
  gl_Position=vec4((q+t*sz)/(sz*T)*2.0-1.0,0.0,1.0);
}`;
/** the four places, sixteenths of a pixel from its corner (rows from the top) */
const AT = 'const vec2 AT[4]=vec2[4](vec2(6.0,2.0)/16.0-0.5,vec2(14.0,6.0)/16.0-0.5,vec2(2.0,10.0)/16.0-0.5,vec2(10.0,14.0)/16.0-0.5);';
const FS = `#version 300 es
precision highp float;
flat in vec4 vA;flat in vec4 vB;flat in vec2 vK;in vec2 q;out vec4 o;
${AT}
vec2 sn(vec2 p){return floor(p*16.0+0.5)/16.0;}
float side(vec2 p,vec2 s,vec2 e){return (e.x-s.x)*(p.y-s.y)-(e.y-s.y)*(p.x-s.x);}
void main(){
  vec4 v=vec4(0.0);
  if(vK.y<0.5){
    // (as Chrome has it: cut into the fewest straight pieces that stay within a quarter pixel of the curve, its ends square, each
    // piece a strip between the lines across it at its two ends)
    vec2 A=vA.xy,B=vA.zw,C=vB.xy,s=A,D=A-2.0*B+C;float h=vK.x*0.5;
    int n=int(clamp(ceil(sqrt(length(D))),1.0,8.0));
    vec2 g=B-A;if(dot(g,g)<1e-8)g=C-A;g=normalize(g);vec2 u=vec2(-g.y,g.x)*h;
    if(h>0.25)CAP(A,u,-g)
    for(int i=1;i<=n;i++){
      float t=float(i)/float(n);vec2 e=mix(mix(A,B,t),mix(B,C,t),t);
      vec2 g2=mix(B-A,C-B,t);if(dot(g2,g2)<1e-8)g2=C-A;g2=normalize(g2);vec2 w=vec2(-g2.y,g2.x)*h;
      vec2 a=SNAP(s+u),b=SNAP(e+w),c=SNAP(e-w),f=SNAP(s-u);
      for(int j=0;j<4;j++){vec2 p=q+AT[j]+vec2(1.0/512.0,1.0/4096.0);float x=side(p,a,b),y=side(p,b,c),z=side(p,c,f),k=side(p,f,a);
        if((x>=0.0&&y>=0.0&&z>=0.0&&k>=0.0)||(x<=0.0&&y<=0.0&&z<=0.0&&k<=0.0))v[j]=1.0;}
      s=e;u=w;g=g2;
    }
    if(h>0.25)CAP(C,u,g)
  }else for(int j=0;j<4;j++){
    vec2 p=q+AT[j]+vec2(1.0/512.0,1.0/4096.0);
    if(vK.y>1.5){
      // (an ellipse as Chrome has it: each quarter cut into the fewest straight pieces, often one: a diamond)
      int n=int(clamp(ceil(sqrt(1.3*max(vA.z,vA.w))),1.0,6.0));bool ok=true;vec2 l=vec2(0.0);
      for(int i=0;i<=4*n;i++){
        int k=i%(4*n);float t=float(k%n)/float(n),h=0.70710678,W=(1.0-t)*(1.0-t)+2.0*h*t*(1.0-t)+t*t;
        vec2 e=vec2((1.0-t)*(1.0-t)+2.0*h*t*(1.0-t),2.0*h*t*(1.0-t)+t*t)/W;int z=k/n;
        e=z==0?e:z==1?vec2(-e.y,e.x):z==2?-e:vec2(e.y,-e.x);e=sn(vA.xy+e*vA.zw);
        if(i>0&&side(p,l,e)<0.0)ok=false;l=e;
      }
      v[j]=ok?1.0:0.0;}
    else{vec2 a=sn(vA.xy),b=sn(vA.zw),c=sn(vB.xy),f=sn(vB.zw);float x=side(p,a,b),y=side(p,b,c),z=side(p,c,f),w=side(p,f,a);
      v[j]=(x>=0.0&&y>=0.0&&z>=0.0&&w>=0.0)||(x<=0.0&&y<=0.0&&z<=0.0&&w<=0.0)?1.0:0.0;}
  }
  if(v==vec4(0.0))discard;
  o=v;
}`.replaceAll('SNAP', 'sn').replace(/CAP\((\w),u,(-?g)\)/g, `{ // (a round end of so thin a line: a point)
      vec2 a=sn($1+u),b=sn($1-u),c=sn($1+($2)*h);
      for(int j=0;j<4;j++){vec2 p=q+AT[j]+vec2(1.0/512.0,1.0/4096.0);float x=side(p,a,b),y=side(p,b,c),z=side(p,c,a);
        if((x>=0.0&&y>=0.0&&z>=0.0)||(x<=0.0&&y<=0.0&&z<=0.0))v[j]=1.0;}
    }`);
const VS1 = `#version 300 es
void main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.0-1.0,0.0,1.0);}`;
const FS1 = `#version 300 es
precision highp float;
uniform highp sampler2D mask;uniform ivec2 sz;uniform ivec2 T;uniform vec4 col[9];out vec4 o;
void main(){
  ivec2 q=ivec2(int(gl_FragCoord.x),sz.y-1-int(gl_FragCoord.y));
  mat4 s=mat4(0.0);bool any1=false;
  for(int i=0;i<T.x*T.y&&i<9;i++){
    vec4 m=texelFetch(mask,q+ivec2(i%T.x,i/T.x)*sz,0);
    if(m==vec4(0.0))continue;
    any1=true;
    for(int j=0;j<4;j++)if(m[j]>0.5)s[j]=col[i]+s[j]*(1.0-col[i].a);
  }
  if(!any1)discard;
  o=(s[0]+s[1]+s[2]+s[3])*0.25;
}`;
/** @type {WeakMap<GroundGL, GrassGL>} */ const OF = new WeakMap();
/** @param {GroundGL} g */
export const grassOf = (g) => { let x = OF.get(g); if (!x) OF.set(g, (x = new GrassGL(g))); return x; };

export class GrassGL {
  /** @param {GroundGL} g */
  constructor(g) {
    this.g = g;
    const gl = (this.gl = g.gl);
    this.p = g.linked(g.link(VS, FS)); this.p1 = g.linked(g.link(VS1, FS1));
    this.sz = gl.getUniformLocation(this.p, 'sz'); this.T = gl.getUniformLocation(this.p, 'T');
    /** @type {Record<string, WebGLUniformLocation | null>} */ this.u1 = {};
    for (const k of ['mask', 'sz', 'T', 'col']) this.u1[k] = gl.getUniformLocation(this.p1, k);
    this.fb = gl.createFramebuffer(); this.mask = gl.createTexture(); this.mw = 0; this.mh = 0; this.cols = new Float32Array(36);
    this.vao = gl.createVertexArray(); this.none = gl.createVertexArray(); this.buf = gl.createBuffer(); this.cap = 0;
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    for (const [i, n, t, o] of [[0, 4, gl.FLOAT, 0], [1, 4, gl.FLOAT, 16], [2, 3, gl.FLOAT, 32]]) {
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, false, N * 4, o); gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.mask); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    /** each kind's marks, in the order they are drawn */ this.K = Array.from({ length: KINDS }, () => ({ V: new Float32Array(N * 512), n: 0 }));
    this.all = new Float32Array(N * 4096);
    /** marks drawn in the last frame */ this.marks = 0;
    /** @type {number[]} */ this.m = [1, 0, 0, 1, 0, 0];
  }
  /** @param {CanvasRenderingContext2D} ctx its matrix is the marks' */
  begin(ctx) { const t = ctx.getTransform(); this.m = [t.a, t.b, t.c, t.d, t.e, t.f]; for (const k of this.K) k.n = 0; }
  /** @param {number} kind */
  slot(kind) {
    const k = this.K[kind], o = k.n++ * N;
    if (o + N > k.V.length) { const V = new Float32Array(k.V.length * 2); V.set(k.V); k.V = V; }
    return o;
  }
  /** a mark of 3 or 4 corners, css px @param {number} kind @param {number} type 0 a blade (start, bend, tip), 1 a leaf */
  // eslint-disable-next-line max-params -- thousands a frame
  mark(kind, type, x0 = 0, y0 = 0, x1 = 0, y1 = 0, x2 = 0, y2 = 0, x3 = 0, y3 = 0) {
    const o = this.slot(kind), { V } = this.K[kind], m = this.m;
    V[o] = m[0] * x0 + m[2] * y0 + m[4]; V[o + 1] = m[1] * x0 + m[3] * y0 + m[5]; V[o + 2] = m[0] * x1 + m[2] * y1 + m[4]; V[o + 3] = m[1] * x1 + m[3] * y1 + m[5];
    V[o + 4] = m[0] * x2 + m[2] * y2 + m[4]; V[o + 5] = m[1] * x2 + m[3] * y2 + m[5]; V[o + 6] = m[0] * x3 + m[2] * y3 + m[4]; V[o + 7] = m[1] * x3 + m[3] * y3 + m[5]; V[o + 9] = type;
  }
  /** a stone (its tilt with the picture's roll left out) @param {number} kind @param {number} x @param {number} y @param {number} rx @param {number} ry */
  stone(kind, x, y, rx, ry) {
    const o = this.slot(kind), { V } = this.K[kind], m = this.m, s = Math.hypot(m[0], m[1]);
    V[o] = m[0] * x + m[2] * y + m[4]; V[o + 1] = m[1] * x + m[3] * y + m[5]; V[o + 2] = rx * s; V[o + 3] = ry * s; V[o + 9] = 2;
  }
  /** all of them, kind by kind @param {string[]} cols @param {number} lw the blades' width, css px */
  draw(cols, lw) {
    const { gl, m, u1 } = this, w = Math.max(0.25, lw * Math.hypot(m[0], m[1])), W = this.g.cv.width, H = this.g.cv.height;
    let n = 0, top = 0; this.K.forEach((k, i) => { n += k.n; if (k.n) top = i; });
    this.marks = n;
    if (!n) return;
    if (n * N > this.all.length) this.all = new Float32Array(n * N * 2);
    let at = 0;
    this.K.forEach((k, i) => {
      this.all.set(k.V.subarray(0, k.n * N), at);
      for (let j = 0; j < k.n; j++, at += N) { this.all[at + 8] = w; this.all[at + 10] = i; }
      const c = parseInt(cols[i].slice(1), 16), A = i < 4 ? 0.5 : 1, C = this.cols;
      C[4 * i] = ((c >> 16) / 255) * A; C[4 * i + 1] = (((c >> 8) & 255) / 255) * A; C[4 * i + 2] = ((c & 255) / 255) * A; C[4 * i + 3] = A;
    });
    // --- which of each pixel's four places each color covers
    const tx = top < 4 ? 2 : 3, mw = W * tx, mh = H * tx;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.mask);
    if (this.mw !== mw || this.mh !== mh) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, mw, mh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); this.mw = mw; this.mh = mh;
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.mask, 0);
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.state(this.p);
    gl.viewport(0, 0, mw, mh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendEquation(gl.MAX);
    gl.uniform2f(this.sz, W, H); gl.uniform2f(this.T, tx, tx);
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    if (this.cap < at) { this.cap = Math.max(at, 2 * this.cap, N * 4096); gl.bufferData(gl.ARRAY_BUFFER, this.cap * 4, gl.STREAM_DRAW); }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.all, 0, at);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.blendEquation(gl.FUNC_ADD);
    // --- and those over the ground
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.state(this.p1);
    gl.bindTexture(gl.TEXTURE_2D, this.mask); gl.uniform1i(u1.mask, 0);
    gl.uniform2i(u1.sz, W, H); gl.uniform2i(u1.T, tx, tx); gl.uniform4fv(u1.col, this.cols);
    gl.bindVertexArray(this.none); gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.done();
  }
  /** over all that is there, whatever its distance, as the canvas did @param {WebGLProgram} p */
  state(p) {
    const gl = this.gl;
    gl.viewport(0, 0, this.g.cv.width, this.g.cv.height); gl.useProgram(p);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  done() { const gl = this.gl; gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); }
}
