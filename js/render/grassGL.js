// The grass that stands on the land, in the behind view: tufts, the straw along a dry country's trail, fallen leaves, clods and
// stones, over all of the ground in the picture. (It used to stand in rows by the meter of the course, 6 m to its sides and 80 m
// on: past that a hillside was one bare color, and the tufts came up out of nothing as the lens drew near.)
//
// Each has one place on the land for good, worked out by the graphics card from its number: the land is cut into squares, and the
// things in a square are in the order they come into sight, each prefix of them spread evenly over it. So a frame sends only which
// squares are in view and how many of each square's things to draw, a few hundred short rows. Far off fewer are drawn, as many to
// the picture's area however far, and none smaller than one of them is where they used to end: a hill is as rough at the top as at
// its foot. What is nearer hides them by the picture's depths, as anything else there.
//
// Where they may stand is a picture of the ground from above (mask), drawn once from the meshes that lie on it.

/** a square's side, and that of the small ones the thickest grass near the lens is in, m */
const WIDE = 32, FINE = 8;
/** things to a row sent */ const RUN = 32;
/** things to a square meter that show from far off, and the kinds of them more that show only near the lens */
const PER = 1, MORE = 3, STRAW = 3;
/** how big (pixels a meter, three to one of the picture's) the first of the thickest shows from, and where it all does */
const CLOSE = 21;
/** as far as things grow smaller, pixels a meter: past there they are drawn as they are there */ const LEAST = 10.6;
/** how much of the thickness near the lens is left there */ const LEFT = 0.2;
/** rows a frame has room for from the start, eight numbers a row */ const ROOM = 1024, ROW = 8;
/** a pixel of the mask, m, and the most of them a side */ const FINEST = 1, MOST = 2048;

/** @typedef {import('./ground.js').Ground} Ground */
/** @typedef {{ x0: number, y0: number, C: number, nx: number, ny: number, tz: WebGLTexture, side: number, w: number, h: number, box: Float32Array, own: number[],
 *   edge: Float32Array | null, straw: { at: Uint32Array, S: Float32Array } | null, mask: WebGLTexture | null }} Land land the grass stands on: a grid of heights, its squares' boxes (x0, y0, z0, x1, y1, z1,
 *   how steep it is at most, one spare), what of it is drawn, how near the course each square comes, and the straw at its edge: x, y, which it is, how soon it shows; and where each small square's starts */

const HASH = `
uint hs(uint a){a^=a>>16;a*=0x7feb352du;a^=a>>15;a*=0x846ca68bu;a^=a>>16;return a;}
float h1(uint s,uint k){return float(hs(s+k*0x9e3779b9u)>>8)*(1.0/16777216.0);}`;

const VS = `#version 300 es
precision highp float;precision highp int;
layout(location=0) in float aQ;layout(location=1) in vec4 aA;layout(location=2) in vec4 aB;
uniform highp sampler2D tZ;uniform sampler2D tM;
uniform vec4 uG;uniform vec2 uN;uniform vec4 uMk;uniform vec4 uHole;
uniform vec3 uCam;uniform vec4 uRot;uniform vec4 uLens;uniform vec2 uSize;uniform vec4 uTh;uniform vec4 uFog;uniform float uUnit;
flat out uvec2 vS;flat out vec4 vA;flat out vec4 vB;out vec2 at;
${HASH}
void main(){
  gl_Position=vec4(2.0,2.0,2.0,1.0);vS=uvec2(0u);vA=vec4(0.0);vB=vec4(0.0);at=vec2(0.0);
  int q=int(aQ),c=q&3,lay=int(aB.x),i=int(aA.z)+(q>>2);
  if(lay!=2&&i>=int(aB.y))return;
  uint sq=0u,id;vec2 P;float n=aB.w,H;
  if(lay==2){P=aA.xy;H=aA.w;id=hs(uint(int(aA.z)));} // (straw: its place found already, straws())
  else{
    sq=hs(uint(int(aA.w))+uint(lay)*7919u);id=hs(sq+uint(i));
    float fi=float(i)+0.5;H=fi/n;
    // (each prefix of them spread evenly, and shaken loose of any pattern)
    P=aA.xy+aB.z*fract(vec2(h1(sq,1u),h1(sq,2u))+fi*vec2(0.7548776662,0.5698402910)+(vec2(h1(id,1u),h1(id,2u))-0.5)*1.1/sqrt(fi+1.0));
  }
  if(P.x<uG.x||P.y<uG.y||(P.x>uHole.x&&P.y>uHole.y&&P.x<uHole.z&&P.y<uHole.w))return;
  vec2 f=(P-uG.xy)*uG.z;ivec2 g=ivec2(floor(f));
  if(g.x<0||g.y<0||g.x>=int(uN.x)||g.y>=int(uN.y))return;
  f-=vec2(g);
  vec3 a=texelFetch(tZ,g,0).xyz,b=texelFetch(tZ,g+ivec2(1,0),0).xyz,e=texelFetch(tZ,g+ivec2(0,1),0).xyz,d=texelFetch(tZ,g+ivec2(1,1),0).xyz;
  vec3 z=f.x+f.y<=1.0?a+f.x*(b-a)+f.y*(e-a):d+(1.0-f.x)*(e-d)+(1.0-f.y)*(b-d);
  vec3 D=vec3(P,z.x)-uCam;
  float fwd=D.x*uRot.x+D.y*uRot.y,far=fwd*uRot.z-D.z*uRot.w;
  if(far<0.35)return;
  float k=uLens.z/far,kk=k*uUnit,from;
  // (level ground far off is seen so flat that as many to its area as on a slope facing the lens would be a solid stripe)
  vec2 sl=vec2(b.x-a.x+d.x-e.x,e.x-a.x+d.x-b.x)*0.5*uG.z;float flatly=clamp(dot(vec3(sl,-1.0),D)/length(D)/0.04,0.12,1.0);
  if(lay==1){float u=H*3.0;from=(u<1.0?35.0:u<2.0?80.0:150.0)*(0.6+0.8*fract(u));}
  else if(lay==2)from=${LEAST.toFixed(1)}*sqrt(H/flatly);
  else from=H>${LEFT}?4.0+uTh.z*H:${LEAST.toFixed(1)}*sqrt(H/${LEFT}/flatly);
  float show=smoothstep(from,from*1.2,kk);
  if(show<=0.02)return;
  float on=0.0,free=1.0,lawn=0.0;
  if(uMk.z>0.0){
    vec2 m=(P-uMk.xy)*uMk.z;
    if(m.x>=0.0&&m.y>=0.0&&m.x<uMk.w){vec2 t=texelFetch(tM,ivec2(m),0).rg;free=t.x;on=step(0.75,t.y);lawn=step(0.25,t.y)-on;}
  }
  bool dry=uTh.x>0.0&&on<0.5&&lawn<0.5,hard=free<0.02;
  if(hard)return;
  bool bare=free<0.5;
  float tall=1.0,size,h2=h1(id,3u);int kind;
  if(lay==2){ // the straw along the trail's edge
    if(on>0.5||bare)return;
    tall=3.0+2.6*h1(id,8u);
  }else if(dry)tall=2.6+2.0*h1(id,8u);
  if((on>0.5&&!bare&&h1(id,6u)<0.6)||(lawn>0.5&&h1(id,6u)<0.75))return; // trampled flat on the line; mown
  bool woods=bare&&on>0.5&&z.z>0.6;
  if(lay!=2&&uTh.y>0.0&&h1(id,12u)<(on>0.5?0.22:0.3)){float r=h1(id,15u);kind=r<0.45?4:r<0.75?5:6;size=0.035+h1(id,13u)*0.04;}
  else if(!bare||woods){kind=h2<0.22?0:h2<0.72?1:h2<0.9?2:3;size=0.05+h2*0.09;}
  else if(h1(id,10u)<0.25){kind=h2<0.5?7:8;size=0.02+h2*0.035;}
  else return;
  // (as big as where they used to end, however far)
  float kd=max(k,${LEAST.toFixed(1)}/uUnit)*uLens.w;
  float x=uLens.x+(D.x*uRot.y-D.y*uRot.x)*k,y=uLens.y-(fwd*uRot.w+D.z*uRot.z)*k;
  vec2 o=vec2(x,y)*uLens.w,lo,hi;
  if(kind<4){
    float kt=kd*tall,h=size*kt;int nb=3+int(h1(id,4u)*3.0);
    vA=vec4(o,h,0.012*kt);vB=vec4(float(nb),0.0,0.0,0.0);
    float w=h*0.52+0.036*kt+1.5;lo=o-vec2(w,h+1.5);hi=o+vec2(w,1.5);
  }else{
    float r=size*kd,sq2=clamp((max(0.0,-D.z)+0.6)/max(1.0,fwd)*(kind<7?2.0:2.2),0.35,0.8),an=h1(id,14u)*6.28318;
    vA=vec4(o,r,sq2);vB=vec4(cos(an),sin(an),0.0,0.0);lo=o-r-1.0;hi=o+r+1.0;
  }
  if(hi.x<0.0||hi.y<0.0||lo.x>uSize.x||lo.y>uSize.y)return;
  vS=uvec2(id,uint(kind)|(uint(show*255.0)<<8)|(uint(clamp(far/uFog.x,0.0,1.0)*uFog.y*255.0)<<16));
  at=vec2((c&1)==0?lo.x:hi.x,c<2?lo.y:hi.y);
  // (a little nearer than the ground under it, which far off is drawn coarser than it is)
  float cb=max(far*0.985-0.35,0.35);
  gl_Position=vec4(at.x/uSize.x*2.0-1.0,1.0-at.y/uSize.y*2.0,uFog.z-uFog.w/cb,1.0);
}`;
const FS = `#version 300 es
precision highp float;precision highp int;
flat in uvec2 vS;flat in vec4 vA;flat in vec4 vB;in vec2 at;
uniform vec4 uC[9];uniform vec3 uSky;uniform vec4 uSnow;
out vec4 fc;
${HASH}
// a line a pixel wide as the canvas draws one (tuftsGL.js had it so): split between the two pixels it is nearest
float seg(vec2 p,vec2 a,vec2 b){
  vec2 u=b-a;
  if(abs(u.x)>abs(u.y)){p=p.yx;a=a.yx;b=b.yx;u=u.yx;}
  if(abs(u.y)<1e-4)return 0.0;
  float l=clamp(min(p.y+0.5,max(a.y,b.y))-max(p.y-0.5,min(a.y,b.y)),0.0,1.0);
  return l*max(0.0,1.0-abs(a.x+(p.y-a.y)*u.x/u.y-p.x));
}
void main(){
  int kind=int(vS.y&255u);float c=0.0;
  if(kind<4){
    float o=1.0,h=vA.z,nb=vB.x;int m=h<3.0?1:h<10.0?2:4;
    for(int j=0;j<5;j++){
      if(float(j)>=nb)break;
      uint s=vS.x+uint(j)*31u;
      float lean=((float(j)/(nb-1.0)-0.5)*0.7+(h1(s,5u)-0.5)*0.3)*h;
      float bx=vA.x+(float(j)-nb*0.5)*vA.w,dx=at.x-bx; // (a blade this pixel is well clear of: nothing)
      if(dx<min(lean,0.0)-1.5||dx>max(lean,0.0)+1.5)continue;
      vec2 a=vec2(bx,vA.y),b=a+vec2(lean*0.3,-h*0.6),e=a+vec2(lean,-h*(0.75+0.25*h1(s,7u)));
      a-=normalize(b-a+1e-6)*0.3927;e+=normalize(e-b+1e-6)*0.3927;vec2 l=a;
      for(int i=1;i<=m;i++){float t=float(i)/float(m);vec2 q=mix(mix(a,b,t),mix(b,e,t),t);o*=1.0-0.5*seg(at,l,q);l=q;}
    }
    c=1.0-o;
  }else for(int i=0;i<16;i++){
    vec2 p=at+(vec2(float(i&3),float(i>>2))-1.5)*0.25-vA.xy;p.y/=vA.w;
    if(kind<7){vec2 u=vB.xy;p=vec2(dot(p,u),(p.y*u.x-p.x*u.y)/0.45)/max(vA.z,1e-3);c+=abs(p.x)+abs(p.y)<=1.0?0.0625:0.0;}
    else c+=dot(p,p)<=vA.z*vA.z?0.0625:0.0;
  }
  c*=float((vS.y>>8)&255u)/255.0*uC[kind].a;
  if(c<=0.004)discard;
  fc=vec4(mix(mix(uC[kind].rgb,uSnow.rgb,uSnow.a),uSky,float(vS.y>>16)/255.0)*c,c);
}`;
const MVS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aP;layout(location=2) in vec4 aW;uniform vec4 uBox;out vec4 vW;out vec2 vP;
void main(){vW=aW;vP=aP.xy;gl_Position=vec4((aP.xy-uBox.xy)*uBox.zw*2.0-1.0,0.0,1.0);}`;
/** what a mesh lying on the ground leaves of it: uHow 0 nothing, 1 as its tiles are (grass or not), 2 the course; 3: the venue's picture from above */
const MFS = `#version 300 es
precision highp float;precision highp int;
in vec4 vW;in vec2 vP;uniform int uHow;uniform highp usampler2D tC;uniform vec4 uA;uniform vec4 uB;out vec4 fc;
void main(){
  if(uHow==3){
    ivec2 q=ivec2(floor(vec2(dot(uA.xy,vP)+uA.z,dot(uB.xy,vP)+uB.z)));
    if(q.x<0||q.y<0||q.x>=int(uA.w)||q.y>=int(uB.w))discard;
    uint k=texelFetch(tC,q,0).r;
    fc=k>=3u?vec4(0.0,0.0,0.0,1.0):vec4(1.0,k==1u?0.5:0.0,0.0,1.0);return;
  }
  float all=vW.x+vW.y+vW.z+vW.w,g=vW.x/max(all,0.001),soft=(vW.x+vW.y+vW.z)/max(all,0.001);
  if(uHow==0||all<0.001)fc=vec4(0.0,0.0,0.0,1.0);
  else if(uHow==1&&vW.x>0.002&&vW.x<0.006)fc=vec4(1.0,0.0,0.0,1.0); // (litter, over the start's wide ground too: chaseGL.js layMesh)
  else if(uHow==1)fc=vec4(vW.w>0.5||vW.y>0.5?0.0:1.0,0.5,0.0,1.0);
  else fc=vec4(soft<0.5?0.0:g>0.5?1.0:0.2,1.0,0.0,1.0);
}`;

/** @param {WebGL2RenderingContext} gl @param {string} v @param {string} f */
function begin(gl, v, f) {
  const p = /** @type {WebGLProgram} */ (gl.createProgram());
  for (const [t, s] of /** @type {[number, string][]} */ ([[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]])) {
    const h = /** @type {WebGLShader} */ (gl.createShader(t)); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h);
  }
  gl.linkProgram(p); return p;
}

export class GrassGL {
  /** @param {WebGL2RenderingContext} gl */
  constructor(gl) {
    this.gl = gl; this.ok = true; this.asked = false;
    /** @type {WebGLProgram | null} */ this.p = null;
    /** @type {WebGLProgram | null} */ this.pm = null;
    /** @type {Land[]} */ this.lands = [];
    /** this frame's rows, how many, and where each land's start */ this.R = new Float32Array(ROOM * ROW); this.n = 0; this.starts = /** @type {number[]} */ ([]);
    this.cap = 0; this.rows = gl.createBuffer(); this.sbuf = gl.createBuffer(); this.vao = gl.createVertexArray();
    /** @type {Record<string, WebGLUniformLocation | null>} */ this.u = {};
    gl.bindVertexArray(this.vao);
    const Q = new Float32Array(RUN * 4).map((_, i) => i), I = new Uint16Array(RUN * 6);
    for (let i = 0; i < RUN; i++) I.set([0, 1, 2, 1, 3, 2].map((c) => i * 4 + c), i * 6);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, Q, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.rows);
    for (const l of [1, 2]) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); }
    gl.bindVertexArray(null);
  }
  /** its programs begun, after those the ground waits on (asked about when they are first wanted) */
  begin() { this.p ??= begin(this.gl, VS, FS); this.pm ??= begin(this.gl, MVS, MFS); }
  /** its programs, once they're wanted: false if this card won't have them */
  ready() {
    if (this.asked) return this.ok;
    this.asked = true;
    this.begin();
    const gl = this.gl;
    for (const p of /** @type {WebGLProgram[]} */ ([this.p, this.pm])) if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
      console.warn('grass', gl.getProgramInfoLog(p), ...(gl.getAttachedShaders(p) ?? []).map((s) => gl.getShaderInfoLog(s))); this.ok = false;
    }
    if (!this.ok) return false;
    for (const k of ['tZ', 'tM', 'uG', 'uN', 'uMk', 'uHole', 'uCam', 'uRot', 'uLens', 'uSize', 'uTh', 'uFog', 'uUnit', 'uC', 'uSky', 'uSnow']) this.u[k] = gl.getUniformLocation(/** @type {WebGLProgram} */ (this.p), k);
    for (const k of ['uBox', 'uHow', 'tC', 'uA', 'uB']) this.u[`m${k}`] = gl.getUniformLocation(/** @type {WebGLProgram} */ (this.pm), k);
    return true;
  }
  /** @param {number} fmt @param {number} w @param {number} h @param {number} f @param {number} t @param {ArrayBufferView | null} D */
  tex(fmt, w, h, f, t, D) {
    const gl = this.gl, x = /** @type {WebGLTexture} */ (gl.createTexture());
    gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, x);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, f, t, D);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    return x;
  }
  /**
   * Land for it to stand on. @param {Ground} G its heights @param {{ dist: Float32Array, woods: Float32Array } | null} near how near the course each corner is, and in how
   * much of a wood @param {number[]} own the part of it drawn (x0, y0, x1, y1), or with none of near's, the hole in it @returns {Generator<void, void>}
   */
  *land(G, near, own, dry = false) {
    const gl = this.gl, { nx, ny, C, x0, y0, Z } = G, N = nx + 1, D = new Float32Array(N * (ny + 1) * 3);
    for (let q = 0; q < Z.length; q++) { D[q * 3] = Z[q]; D[q * 3 + 1] = near ? Math.min(near.dist[q], 99) : 99; D[q * 3 + 2] = near ? near.woods[q] : 0; }
    yield;
    const tz = this.tex(gl.RGB32F, N, ny + 1, gl.RGB, gl.FLOAT, D);
    yield;
    const side = near ? WIDE : WIDE * 2, w = Math.ceil((nx * C) / side), h = Math.ceil((ny * C) / side), box = new Float32Array(w * h * 8), edge = near ? new Float32Array(w * h) : null;
    for (let j = 0; j < h; j++) {
      if (j && !(j % 12)) yield;
      for (let i = 0; i < w; i++) {
        const o = (j * w + i) * 8, a0 = Math.floor((i * side) / C), b0 = Math.floor((j * side) / C), a1 = Math.min(nx, Math.ceil(((i + 1) * side) / C)), b1 = Math.min(ny, Math.ceil(((j + 1) * side) / C));
        let lo = Infinity, hi = -Infinity, e = 99, up = 0;
        for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const q = (b * N + a) * 3, z = D[q]; if (z < lo) lo = z; if (z > hi) hi = z; if (D[q + 1] < e) e = D[q + 1];
          if (a < a1) up = Math.max(up, Math.abs(D[q + 3] - z)); if (b < b1) up = Math.max(up, Math.abs(D[q + N * 3] - z)); }
        box.set([x0 + i * side, y0 + j * side, lo, x0 + (i + 1) * side, y0 + (j + 1) * side, hi + 0.7, (up / C) * 1.42], o);
        // (none of it drawn: nothing to stand on)
        if (near ? box[o + 3] < own[0] || box[o] > own[2] || box[o + 4] < own[1] || box[o + 1] > own[3] : box[o] >= own[0] && box[o + 3] <= own[2] && box[o + 1] >= own[1] && box[o + 4] <= own[3]) box[o + 5] = -1e9;
        if (edge) edge[j * w + i] = e;
      }
    }
    this.lands.push({ x0, y0, C, nx, ny, tz, side, w, h, box, own, edge, straw: null, mask: null });
    if (edge && dry) yield* this.straws(this.lands[0], D);
  }
  /**
   * The straw along the course's edge, thickest at it: found once, square by small square, those that show from farthest first.
   * @param {Land} L @param {Float32Array} D its corners' height, meters off the course and woods @returns {Generator<void, void>}
   */
  *straws({ x0, y0, C, nx, w, h, side, edge }, D) {
    const m = side / FINE, N = nx + 1, n = FINE * FINE * STRAW, L = this.lands[0], at = new Uint32Array(w * h * m * m + 1), S = [];
    /** @param {number} a */ const hash = (a) => { a ^= a >>> 16; a = Math.imul(a, 0x7feb352d); a ^= a >>> 15; a = Math.imul(a, 0x846ca68b); return (a ^ (a >>> 16)) >>> 0; };
    for (let q = 0, c = 0; q < w * h; q++) {
      if (!(q % 64)) yield;
      for (let k = 0; k < m * m; k++, c++) {
        at[c] = S.length / 4;
        if (!edge || edge[q] >= 6) continue;
        const X = ((q % w) * m + (k % m)) * FINE, Y = (Math.floor(q / w) * m + Math.floor(k / m)) * FINE;
        for (let i = 0; i < n; i++) {
          const a = hash(c * n + i + 1), x = X + ((a & 65535) / 65536) * FINE, y = Y + ((a >>> 16) / 65536) * FINE, gx = Math.floor(x / C), gy = Math.floor(y / C);
          if (gx >= nx || gy >= L.ny) continue;
          const o = (gy * N + gx) * 3 + 1, fx = x / C - gx, fy = y / C - gy;
          const d = fx + fy <= 1 ? D[o] + fx * (D[o + 3] - D[o]) + fy * (D[o + N * 3] - D[o]) : D[o + N * 3 + 3] + (1 - fx) * (D[o + N * 3] - D[o + N * 3 + 3]) + (1 - fy) * (D[o + 3] - D[o + N * 3 + 3]);
          const u = (d - 0.4) / 5.5;
          if (u > 0 && u < 1 && (hash(a) & 65535) / 65536 < 0.33 / Math.cbrt(Math.max(u, 0.03))) S.push(x0 + x, y0 + y, a & 0xffffff, (i + 0.5) / n);
        }
      }
    }
    at[at.length - 1] = S.length / 4;
    L.straw = { at, S: Float32Array.from(S) };
  }
  /**
   * Where it may stand on the first land: drawn from above, what the picture of the venue has there and then the meshes on the ground, in the order they lie.
   * @param {{ vao: WebGLVertexArrayObject, eb: WebGLBuffer | null | undefined, n: number, how: number }[]} on @param {import('./aerialWorld.js').AerialWorld | null} [air]
   */
  mask(on, air) {
    const L = this.lands[0], gl = this.gl;
    if (!L || !this.ready()) return;
    const W = L.nx * L.C, H = L.ny * L.C, px = Math.max(FINEST, Math.max(W, H) / MOST), w = Math.ceil(W / px), h = Math.ceil(H / px);
    this.px = px; this.mw = w;
    L.mask ??= this.tex(gl.RG8, w, h, gl.RG, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer(), u = this.u;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, L.mask, 0);
    gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true);
    gl.clearColor(1, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.pm); gl.uniform4f(u.muBox, L.x0, L.y0, 1 / (w * px), 1 / (h * px)); gl.uniform1i(u.mtC, 10);
    // (one there always: with the mask itself left bound, nothing would be drawn to it)
    const t = this.tex(gl.R8UI, air?.w ?? 1, air?.h ?? 1, gl.RED_INTEGER, gl.UNSIGNED_BYTE, air?.most() ?? new Uint8Array(1));
    gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, t); gl.activeTexture(gl.TEXTURE0);
    if (air) {
      const o = air.frac(L.x0, L.y0), a = air.frac(L.x0 + 1000, L.y0), b = air.frac(L.x0, L.y0 + 1000), vb = gl.createBuffer(), va = gl.createVertexArray();
      const A = [0, 1].map((k) => { const p = (a[k] - o[k]) / 1000, q = (b[k] - o[k]) / 1000; return [p, q, o[k] - p * L.x0 - q * L.y0]; });
      gl.uniform4f(u.muA, A[0][0], A[0][1], A[0][2], air.w); gl.uniform4f(u.muB, A[1][0], A[1][1], A[1][2], air.h); gl.uniform1i(u.muHow, 3);
      gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, W * 2, 0, 0, H * 2].flatMap((v, i) => (i & 1 ? [L.y0 + v, 0] : [L.x0 + v]))), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null); gl.deleteVertexArray(va); gl.deleteBuffer(vb);
    }
    for (const m of on) { gl.uniform1i(u.muHow, m.how); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); }
    gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(t);
  }
  /** a row: things from i0 on of a square's, to end @param {number} x @param {number} y @param {number} id @param {number} lay @param {number} end @param {number} side @param {number} all */
  // eslint-disable-next-line max-params -- a few hundred a frame
  add(x, y, id, lay, end, side, all) {
    for (let i0 = 0; i0 < end; i0 += RUN) {
      if ((this.n + 1) * ROW > this.R.length) { const R = this.R; this.R = new Float32Array(R.length * 2); this.R.set(R); }
      const R = this.R, o = this.n++ * ROW;
      R[o] = x; R[o + 1] = y; R[o + 2] = i0; R[o + 3] = id; R[o + 4] = lay; R[o + 5] = end; R[o + 6] = side; R[o + 7] = all;
    }
  }
  /**
   * The squares in view, and how many of each one's things. @param {{ x: number, y: number, z: number }} cam @param {number} F how many of its units a meter is a meter off (CLOSE's)
   * @param {{ Q: number }} th @param {(P: Float32Array, i: number) => boolean} sees whether any of a box can be seen
   */
  look(cam, F, { Q }, sees) {
    this.n = 0; this.ns = 0; this.starts.length = 0;
    for (const L of this.lands) {
      this.starts.push(this.n);
      const { box, w, h, side, edge } = L, all = side * side * PER;
      for (let q = 0; q < w * h; q++) {
        const o = q * 8;
        if (box[o + 5] < -1e8 || !sees(box, o - 2)) continue;
        // (as near as any of it is)
        const dx = Math.max(box[o] - cam.x, 0, cam.x - box[o + 3]), dy = Math.max(box[o + 1] - cam.y, 0, cam.y - box[o + 4]), dz = Math.max(box[o + 2] - cam.z, 0, cam.z - box[o + 5]);
        const k = F / Math.max(0.5, Math.sqrt(dx * dx + dy * dy + dz * dz)), s = (k / LEAST) ** 2 * this.flat(box, o, cam, F / k);
        const part = Math.min(1, Math.max(LEFT * Math.min(1, s), (k - 4) / Q));
        this.add(box[o], box[o + 1], q, 0, Math.ceil(part * all), side, all);
        if (!edge) continue;
        const straw = !!L.straw && edge[q] < 6;
        if (k > CLOSE || straw) this.fine(L, q, cam, F, sees, straw);
      }
    }
  }
  /** as the shader's flatly, at most, for a square d m off @param {Float32Array} box @param {number} o @param {{ z: number }} cam @param {number} d */
  flat(box, o, cam, d) { return Math.min(1, Math.max(0.12, ((Math.max(0, cam.z - box[o + 2]) + 0.1) / d + box[o + 6]) / 0.04)); }
  /** the thickest grass, in the small squares of a near one @param {Land} L @param {number} q @param {{ x: number, y: number, z: number }} cam @param {number} F
   * @param {(P: Float32Array, i: number) => boolean} sees @param {boolean} straw whether the course's edge has its straw from them too */
  // eslint-disable-next-line max-params
  fine(L, q, cam, F, sees, straw) {
    const { box, side } = L, T = straw ? L.straw : null, o = q * 8, m = side / FINE, all = FINE * FINE * MORE, B = this.b;
    B[4] = box[o + 2]; B[7] = box[o + 5];
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      const x = box[o] + i * FINE, y = box[o + 1] + j * FINE, dx = Math.max(x - cam.x, 0, cam.x - x - FINE), dy = Math.max(y - cam.y, 0, cam.y - y - FINE);
      const k = F / Math.max(0.5, Math.sqrt(dx * dx + dy * dy));
      const c = q * m * m + j * m + i, a = T?.at[c] ?? 0, edge = T ? T.at[c + 1] - a : 0;
      if (k < CLOSE && !edge) continue;
      B[2] = x; B[3] = y; B[5] = x + FINE; B[6] = y + FINE;
      if (!sees(B, 0)) continue;
      let n = 0; // (as the shader has them: three lots, each over a stretch of sizes)
      for (const s of STEPS) n += Math.min(1, Math.max(0, (k / s - 0.6) / 0.8));
      if (n) this.add(x, y, q * 16 + j * m + i, 1, Math.ceil((n / MORE) * all), FINE, all);
      if (T && edge) {
        const to = Math.min(1, (k / LEAST) ** 2 * this.flat(box, o, cam, F / k));
        let e = a + edge;
        if (to < 1) { let lo = a; while (lo < e) { const g = (lo + e) >> 1; if (T.S[g * 4 + 3] < to) lo = g + 1; else e = g; } }
        if ((this.ns + e - a) * 4 > this.S.length) { const S = this.S; this.S = new Float32Array((S.length + (e - a) * 4) * 2); this.S.set(S); }
        this.S.set(T.S.subarray(a * 4, e * 4), this.ns * 4); this.ns += e - a;
      }
    }
  }
  b = new Float32Array(8);
  /** this frame's straw, and how many */ S = new Float32Array(4096 * 4); ns = 0; scap = 0;
  /** the land what is drawn next stands on @param {Land} L */
  on(L) {
    const gl = this.gl, u = this.u, [L0, L1] = this.lands;
    gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, L.tz);
    gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, /** @type {WebGLTexture} */ (L0.mask));
    gl.uniform4f(u.uG, L.x0, L.y0, 1 / L.C, 0); gl.uniform2f(u.uN, L.nx, L.ny);
    const m = L === L1 ? null : L.mask, e = L === L1 ? L.own : [1, 1, 0, 0];
    gl.uniform4f(u.uMk, L0.x0, L0.y0, m ? 1 / (this.px ?? 1) : 0, this.mw ?? 0); gl.uniform4f(u.uHole, e[0], e[1], e[2], e[3]);
  }
  /**
   * This frame's drawn over the ground, among what is in the picture by its depth. @param {{ cam: { x: number, y: number, z: number }, cx: number, cyS: number, F: number,
   * cy_: number, sy_: number, cp_: number, sp_: number }} v @param {{ w: number, h: number, dpr: number, za: number, zb: number, sky: number[], fogD: number, fogK: number, snow: number, unit: number, pre: boolean }} o pre: seen by nobody, a square of each enough; za, zb: how
   * its depths go @param {{ dry: boolean, fall: boolean, Q: number, C: Float32Array }} th
   */
  draw(v, o, th) {
    if (!this.n || !this.ready()) return;
    const gl = this.gl, u = this.u, [L0] = this.lands;
    gl.useProgram(this.p); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.rows);
    const len = this.n * ROW;
    if (len > this.cap) { this.cap = Math.max(ROOM * ROW, len * 2); gl.bufferData(gl.ARRAY_BUFFER, this.cap * 4, gl.DYNAMIC_DRAW); }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.R, 0, len);
    gl.uniform1i(u.tZ, 10); gl.uniform1i(u.tM, 11);
    gl.uniform3f(u.uCam, v.cam.x, v.cam.y, v.cam.z); gl.uniform4f(u.uRot, v.cy_, v.sy_, v.cp_, v.sp_); gl.uniform4f(u.uLens, v.cx, v.cyS, v.F, o.dpr);
    gl.uniform2f(u.uSize, o.w, o.h); gl.uniform1f(u.uUnit, o.unit); gl.uniform4f(u.uTh, th.dry ? 1 : 0, th.fall ? 1 : 0, th.Q, 0);
    gl.uniform4f(u.uFog, o.fogD, o.fogK, o.za, o.zb); gl.uniform3f(u.uSky, o.sky[0], o.sky[1], o.sky[2]); gl.uniform4f(u.uSnow, 0.93, 0.945, 0.965, o.snow);
    gl.uniform4fv(u.uC, th.C);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE);
    for (let i = 0; i < this.lands.length; i++) {
      const L = this.lands[i], a = this.starts[i], n = (this.starts[i + 1] ?? this.n) - a;
      if (!n) continue;
      this.on(L);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, ROW * 4, a * ROW * 4); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, ROW * 4, a * ROW * 4 + 16);
      gl.drawElementsInstanced(gl.TRIANGLES, RUN * 6, gl.UNSIGNED_SHORT, 0, o.pre ? 1 : n);
    }
    if (this.ns) { // (the straw: one a row, on the first land, its squares' numbers all the same)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.sbuf);
      if (this.ns * 4 > this.scap) { this.scap = this.S.length; gl.bufferData(gl.ARRAY_BUFFER, this.scap * 4, gl.DYNAMIC_DRAW); }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.S, 0, this.ns * 4);
      this.on(L0); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 16, 0); gl.disableVertexAttribArray(2); gl.vertexAttrib4f(2, 2, 1, 0, 1);
      gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, o.pre ? 1 : this.ns); gl.enableVertexAttribArray(2);
    }
    gl.activeTexture(gl.TEXTURE0); gl.disable(gl.BLEND); gl.depthMask(true); gl.bindVertexArray(null);
  }
}
/** the sizes each lot of the thickest shows at */ const STEPS = [35, 80, 150];
