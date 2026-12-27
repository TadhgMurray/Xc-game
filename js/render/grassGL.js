// The grass that stands on the land, in the behind view: tufts, the straw along a dry country's trail, fallen leaves, clods and
// stones, over all of the ground in the picture. (It used to stand in rows by the meter of the course, 6 m to its sides and 80 m
// on: past that a hillside was one bare color, and the tufts came up out of nothing as the lens drew near.)
//
// Each has one place on the land for good, worked out by the graphics card from its number: the land is cut into squares, and the
// things in a square are in the order they come into sight, each prefix of them spread evenly over it. So a frame sends only which
// squares are in view and how many of each square's things to draw, a few hundred short rows, and all is one draw: a small one for
// each square costs a software GPU more than what is in it. Far off fewer are drawn, as many to
// the picture's area however far, and none smaller than one of them is where they used to end: a hill is as rough at the top as at
// its foot. What is nearer hides them by the picture's depths, as anything else there.
//
// Where they may stand is a picture of the ground from above (mask), drawn once from the meshes that lie on it.

import { FINE } from './grassLand.js';

/** numbers kept of each thing where there is no graphics card (Kept), and of how many things at once */ const EACH = 7, KEPT = 120000;
/** things to a square meter that show from far off, and the kinds of them more that show only near the lens */
const PER = 1, MORE = 3;
/** how big (pixels a meter, three to one of the picture's) the first of the thickest shows from, and where it all does */
const CLOSE = 21;
/** as far as things grow smaller, pixels a meter: past there they are drawn as they are there */ const LEAST = 10.6;
/** how much of the thickness near the lens is left there */ const LEFT = 0.2;
/** squares, and things, to a line of the pictures they are sent in; numbers a square */ const ACROSS = 256, LOTS = 1024, ROW = 8;
/** a thing's two triangles */ const CORNERS = [0, 1, 2, 1, 3, 2];
/** straws to a line of their picture */ const LINE = 1024;
/** a pixel of the mask, m, and the most of them a side */ const FINEST = 1, MOST = 2048;

/** a square's first n things that ever show, for pick: which each is, where (x, y, z), how the land slopes there, and how big it shows from on land facing the lens @typedef {{ n: number, P: Float32Array }} Kept */
/** @typedef {Omit<import('./grassLand.js').Laid, 'D'> & { tz: WebGLTexture, ts: WebGLTexture | null, D: Float32Array | null, mask: WebGLTexture | null }} Land */

const HASH = `
uint hs(uint a){a^=a>>16;a*=0x7feb352du;a^=a>>15;a*=0x846ca68bu;a^=a>>16;return a;}
float h1(uint s,uint k){return float(hs(s+k*0x9e3779b9u)>>8)*(1.0/16777216.0);}`;

const VS = `#version 300 es
precision highp float;precision highp int;
uniform highp sampler2D tZ;uniform highp sampler2D tS;uniform highp sampler2D tR;uniform highp usampler2D tL;uniform sampler2D tM;
uniform vec4 uG;uniform vec2 uN;uniform vec4 uMk;uniform vec4 uHole;
uniform vec3 uCam;uniform vec4 uRot;uniform vec4 uLens;uniform vec2 uSize;uniform vec4 uTh;uniform vec4 uFog;uniform float uUnit;
flat out uvec2 vS;flat out vec4 vA;flat out vec4 vB;out vec2 at;
${HASH}
void main(){
  gl_Position=vec4(2.0,2.0,2.0,1.0);vS=uvec2(0u);vA=vec4(0.0);vB=vec4(0.0);at=vec2(0.0);
  int c=gl_VertexID&3,q=gl_VertexID>>2;ivec2 l=ivec2(texelFetch(tL,ivec2(q%${LOTS},q/${LOTS}),0).rg);int w=l.x;
  ivec2 e2=ivec2((w%${ACROSS})*2,w/${ACROSS});
  vec4 aA=texelFetch(tR,e2,0),aB=texelFetch(tR,e2+ivec2(1,0),0);int lay=int(aB.x),i=int(aA.z)+l.y;
  uint sq=0u,id;vec2 P;float n=aB.w,H;
  if(lay==2){vec4 t=texelFetch(tS,ivec2(i%${LINE},i/${LINE}),0);P=t.xy;H=t.w;id=hs(uint(int(t.z)));} // (straw: its place found already, straws())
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

/** as the shader's (HASH) @param {number} a */
const hs = (a) => { a ^= a >>> 16; a = Math.imul(a, 0x7feb352d); a ^= a >>> 15; a = Math.imul(a, 0x846ca68b); return (a ^ (a >>> 16)) >>> 0; };
/** @param {number} s @param {number} k */ const h1 = (s, k) => (hs(s + Math.imul(k, 0x9e3779b9)) >>> 8) / 16777216;

/** @param {WebGL2RenderingContext} gl @param {string} v @param {string} f */
function begin(gl, v, f) {
  const p = /** @type {WebGLProgram} */ (gl.createProgram());
  for (const [t, s] of /** @type {[number, string][]} */ ([[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]])) {
    const h = /** @type {WebGLShader} */ (gl.createShader(t)); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h);
  }
  gl.linkProgram(p); return p;
}

export class GrassGL {
  /** @param {WebGL2RenderingContext} gl @param {boolean} [soft] no graphics card: the page draws it all itself */
  constructor(gl, soft = false) {
    this.gl = gl; this.soft = soft; this.ok = true; this.asked = false;
    /** @type {WebGLProgram | null} */ this.p = null;
    /** @type {WebGLProgram | null} */ this.pm = null;
    /** @type {Land[]} */ this.lands = [];
    /** this frame's squares, how many; and for each thing which square's it is and which of them, how many, and where each land's start */
    this.R = new Float32Array(ACROSS * ROW * 4); this.n = 0; this.O = new Uint32Array(LOTS * 16); this.lots = 0; this.starts = /** @type {number[]} */ ([]);
    this.tR = gl.createTexture(); this.tL = gl.createTexture(); this.hR = 0; this.hL = 0; this.O16 = new Uint16Array(0); this.cap = 0; this.ib = gl.createBuffer(); this.vao = gl.createVertexArray();
    /** @type {Record<string, WebGLUniformLocation | null>} */ this.u = {};
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib); gl.bindVertexArray(null);
    for (const x of [this.tR, this.tL]) { gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, x); this.plain(); }
    gl.activeTexture(gl.TEXTURE0);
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
    for (const k of ['tZ', 'tS', 'tR', 'tL', 'tM', 'uG', 'uN', 'uMk', 'uHole', 'uCam', 'uRot', 'uLens', 'uSize', 'uTh', 'uFog', 'uUnit', 'uC', 'uSky', 'uSnow']) this.u[k] = gl.getUniformLocation(/** @type {WebGLProgram} */ (this.p), k);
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
    this.plain(); gl.activeTexture(gl.TEXTURE0);
    return x;
  }
  /** the texture bound looked up pixel by pixel */
  plain() {
    const gl = this.gl;
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  }
  /** land for it to stand on, worked out by landSteps @param {import('./grassLand.js').Laid} l */
  land({ D, straw, ...l }) {
    const gl = this.gl, h = Math.ceil((straw?.S.length ?? 0) / 4 / LINE);
    let ts = null;
    if (straw && h) { const S = new Float32Array(LINE * h * 4); S.set(straw.S); ts = this.tex(gl.RGBA32F, LINE, h, gl.RGBA, gl.FLOAT, S); }
    this.lands.push({ ...l, straw: h ? straw : null, tz: this.tex(gl.RGB32F, l.nx + 1, l.ny + 1, gl.RGB, gl.FLOAT, D), ts, D: this.soft ? D : null, mask: null });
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
    if (this.soft) {
      const A = new Uint8Array(w * h * 4), M = this.M = new Uint8Array(w * h);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, A); this.kept.clear();
      for (let i = 0; i < M.length; i++) { const r = A[i * 4], g = A[i * 4 + 1]; M[i] = (r < 5 ? 1 : 0) | (r < 127 ? 2 : 0) | (g > 192 ? 4 : 0) | (g > 64 && g < 190 ? 8 : 0); }
    }
    gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(t);
  }
  /** a square's things, up to end @param {Land} L @param {number} x @param {number} y @param {number} id @param {number} lay @param {number} end @param {number} side @param {number} all @param {number} [from] the first */
  // eslint-disable-next-line max-params -- a few hundred a frame
  add(L, x, y, id, lay, end, side, all, from = 0) {
    if (end <= from) return;
    if ((this.n + 1) * ROW > this.R.length) { const R = this.R; this.R = new Float32Array(R.length * 2); this.R.set(R); }
    while (this.lots + end - from > this.O.length) { const O = this.O; this.O = new Uint32Array(O.length * 2); this.O.set(O); }
    const R = this.R, o = this.n * ROW, O = this.O, w = this.n, k = end - from;
    let l = this.lots;
    if (this.soft) l = this.pick(this.keep(L, x, y, id, lay, k, side, all, from), k, l);
    else for (let c = w; c < w + k * 65536; c += 65536) O[l++] = c; // (two short numbers: its square, and which of its things)
    if (l === this.lots) return;
    this.lots = l;
    R[o] = x; R[o + 1] = y; R[o + 2] = from; R[o + 3] = id; R[o + 4] = lay; R[o + 5] = end; R[o + 6] = side; R[o + 7] = all;
    this.n++;
  }
  /**
   * With no graphics card: those of a square's things that may be in the picture, not behind the lens, outside the picture or too small to
   * show (four in five aren't, and each took the page as long as one that is). The shader has the last word: what is let through for nothing
   * costs a little, no more, so everything here is with some to spare. @param {Kept} K @param {number} end @param {number} l where to @returns {number}
   */
  pick({ P, n }, end, l) {
    const { x, y, z, c, s, cp, sp, F, left, right, up, down, unit } = this.eye, O = this.O, w = this.n, G = F * unit * 1.02, least = LEAST / unit;
    for (let o = 0; o < n * EACH && P[o] < end; o += EACH) {
      const dx = P[o + 1] - x, dy = P[o + 2] - y, dz = P[o + 3] - z, f = dx * c + dy * s, far = f * cp - dz * sp;
      if (far < 0.3) continue;
      const k = F / far, big = Math.max(k, least) + 4, side = (dx * s - dy * c) * k, h = -(f * sp + dz * cp) * k; // (none is a meter high or wide)
      if (side > right + big || -side > left + big || h > down + big || -h > up + big) continue;
      const lean = ((dx * P[o + 4] + dy * P[o + 5] - dz) / Math.sqrt(dx * dx + dy * dy + dz * dz)) * 25, flatly = Math.min(1, Math.max(0.12, lean) + 0.01);
      const from = P[o + 6];
      if (from > 0 ? G < from * far : G * G * flatly < from * from * far * far) continue; // (under 0: where what the lens sees flat shows later)
      O[l++] = w + P[o] * 65536;
    }
    return l;
  }
  /** a square's things that ever show, the first of them (as many as were asked for yet) @param {Land} L @param {number} x @param {number} y @param {number} id @param {number} lay @param {number} end @param {number} side @param {number} all @param {number} from @returns {Kept} */
  // eslint-disable-next-line max-params
  keep(L, x, y, id, lay, end, side, all, from) {
    const key = (lay === 2 ? from : id) * 6 + lay * 2 + (L === this.lands[0] ? 0 : 1), had = this.kept.get(key);
    if (had && had.n0 >= end) return had;
    const S = lay === 2 ? /** @type {{ S: Float32Array }} */ (L.straw).S : null, n0 = Math.min(S ? S.length / 4 - from : all, 1 << Math.ceil(Math.log2(Math.max(16, end)))), P = new Float32Array(n0 * EACH);
    if ((this.many += n0) > KEPT) { this.kept.clear(); this.many = n0; }
    const sq = hs(id + lay * 7919), a = h1(sq, 1), b = h1(sq, 2);
    let o = 0;
    for (let i = 0; i < n0; i++) {
      let px, py, H, n, edge = false;
      if (S) { const q = (from + i) * 4; px = S[q]; py = S[q + 1]; H = S[q + 3]; n = hs(S[q + 2]); }
      else {
        n = hs(sq + i); H = (i + 0.5) / all;
        const k = 1.1 / Math.sqrt(i + 1.5), u = a + (i + 0.5) * 0.7548776662 + (h1(n, 1) - 0.5) * k, v = b + (i + 0.5) * 0.569840291 + (h1(n, 2) - 0.5) * k, p = u - Math.floor(u), q = v - Math.floor(v);
        px = x + side * p; py = y + side * q; edge = Math.abs(p - 0.5) > 0.4995 || Math.abs(q - 0.5) > 0.4995; // (by the very edge the card, whose numbers are shorter, may have it at the other)
      }
      if (!edge && this.never(L, px, py, n, lay)) continue;
      P[o] = i; P[o + 1] = edge ? NaN : px; P[o + 2] = py; this.lie(L, px, py, P, o + 3); P[o + 6] = this.shows(lay, H); o += EACH;
    }
    const K = { n: o / EACH, n0, P };
    this.kept.set(key, K);
    return K;
  }
  /** how high the land is at a place, and how it slopes (the shader's z and sl) @param {Land} L @param {number} x @param {number} y @param {Float32Array} P @param {number} o where to */
  lie(L, x, y, P, o) {
    const D = /** @type {Float32Array} */ (L.D), N = (L.nx + 1) * 3, X = (x - L.x0) / L.C, Y = (y - L.y0) / L.C, i = Math.min(L.nx - 1, Math.max(0, Math.floor(X))), j = Math.min(L.ny - 1, Math.max(0, Math.floor(Y))), q = j * N + i * 3;
    const a = D[q], b = D[q + 3], e = D[q + N], d = D[q + N + 3], u = X - i, v = Y - j;
    P[o] = u + v <= 1 ? a + u * (b - a) + v * (e - a) : d + (1 - u) * (e - d) + (1 - v) * (b - d);
    P[o + 1] = (b - a + d - e) / 2 / L.C; P[o + 2] = (e - a + d - b) / 2 / L.C;
  }
  /** how big a thing shows from at least (the shader's from), on land that faces the lens; less than 0: later where it doesn't @param {number} lay @param {number} H */
  shows(lay, H) {
    if (lay === 2) return -LEAST * Math.sqrt(H);
    const u = H * 3, f = u % 1;
    if (lay === 1) return f > 0.9999 || f < 0.0001 ? 1e-3 : STEPS[Math.floor(u)] * (0.6 + 0.8 * f);
    return H > LEFT ? 4 + this.eye.Q * H : -LEAST * Math.sqrt(H / LEFT);
  }
  /** whether nothing is ever drawn of a thing: hard ground, or the course's, trampled @param {Land} L @param {number} x @param {number} y @param {number} n its number @param {number} lay */
  never(L, x, y, n, lay) {
    const M = this.M, [L0, L1] = this.lands, e = L.own;
    if (L === L1) return x > e[0] + 0.01 && y > e[1] + 0.01 && x < e[2] - 0.01 && y < e[3] - 0.01;
    if (!M) return false;
    const px = this.px ?? 1, u = (x - L0.x0) / px, v = (y - L0.y0) / px, i = Math.floor(u), j = Math.floor(v), w = this.mw ?? 0;
    if (i < 0 || j < 0 || i >= w || (j + 1) * w > M.length || Math.abs(u - i - 0.5) > 0.49 || Math.abs(v - j - 0.5) > 0.49) return false; // (between two, the card may have the other)
    const m = M[j * w + i];
    if (m & 1) return true;
    const bare = !!(m & 2), on = !!(m & 4), lawn = !!(m & 8);
    if (lay === 2 && (on || bare)) return true;
    const r = h1(n, 6);
    return (on && !bare && r < 0.599) || (lawn && r < 0.749);
  }
  /** what is where on the mask, with no graphics card: 1 hard, 2 bare, 4 the course, 8 lawn @type {Uint8Array | null} */ M = null;
  /** @type {Map<number, Kept & { n0: number }>} */ kept = new Map(); many = 0;
  /** the lens, for pick: where, which way (cos and sin of its turn and its dip), its length, how far the picture reaches each way from its middle, and for sizes unit and Q */
  eye = { x: 0, y: 0, z: 0, c: 1, s: 0, cp: 1, sp: 0, F: 1, left: 0, right: 0, up: 0, down: 0, unit: 1, Q: 0 };
  /**
   * The squares in view, and how many of each one's things. @param {{ cam: { x: number, y: number, z: number }, cx: number, cyS: number, F: number, cy_: number, sy_: number, cp_: number, sp_: number }} v
   * @param {number} W how wide the picture is, in its pixels @param {number} H how high @param {number} unit of CLOSE's pixels to one of those @param {{ Q: number }} th @param {(P: Float32Array, i: number) => boolean} sees whether any of a box can be seen
   */
  look(v, W, H, unit, { Q }, sees) { // eslint-disable-line max-params
    const cam = v.cam, F = v.F * unit, e = this.eye;
    if (e.Q !== Q) this.kept.clear();
    e.x = cam.x; e.y = cam.y; e.z = cam.z; e.c = v.cy_; e.s = v.sy_; e.cp = v.cp_; e.sp = v.sp_; e.F = v.F; e.left = v.cx; e.right = W - v.cx; e.up = v.cyS; e.down = H - v.cyS; e.unit = unit; e.Q = Q;
    this.n = 0; this.lots = 0; this.starts.length = 0; this.T.length = 0;
    for (const L of this.lands) {
      this.starts.push(this.lots);
      const { box, w, h, side, edge } = L, all = side * side * PER;
      for (let q = 0; q < w * h; q++) {
        const o = q * 8;
        if (box[o + 5] < -1e8 || !sees(box, o - 2)) continue;
        // (as near as any of it is)
        const dx = Math.max(box[o] - cam.x, 0, cam.x - box[o + 3]), dy = Math.max(box[o + 1] - cam.y, 0, cam.y - box[o + 4]), dz = Math.max(box[o + 2] - cam.z, 0, cam.z - box[o + 5]);
        const k = F / Math.max(0.5, Math.sqrt(dx * dx + dy * dy + dz * dz)), s = (k / LEAST) ** 2 * this.flat(box, o, cam, F / k);
        const part = Math.min(1, Math.max(LEFT * Math.min(1, s), (k - 4) / Q));
        this.add(L, box[o], box[o + 1], q, 0, Math.ceil(part * all), side, all);
        if (!edge) continue;
        const straw = !!L.straw && edge[q] < 6;
        if (k > CLOSE || straw) this.fine(L, q, cam, F, sees, straw);
      }
    }
    // (the straw last, over the rest)
    this.starts.push(this.lots);
    for (let i = 0, T = this.T; i < T.length; i += 2) this.add(this.lands[0], 0, 0, 0, 2, T[i + 1], 0, 1, T[i]);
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
      if (n) this.add(L, x, y, q * 16 + j * m + i, 1, Math.ceil((n / MORE) * all), FINE, all);
      if (T && edge) {
        const to = Math.min(1, (k / LEAST) ** 2 * this.flat(box, o, cam, F / k));
        let e = a + edge;
        if (to < 1) { let lo = a; while (lo < e) { const g = (lo + e) >> 1; if (T.S[g * 4 + 3] < to) lo = g + 1; else e = g; } }
        if (e > a) this.T.push(a, e);
      }
    }
  }
  b = new Float32Array(8);
  /** this frame's straw: from which to which, square by small square @type {number[]} */ T = [];
  /** the land what is drawn next stands on @param {Land} L */
  on(L) {
    const gl = this.gl, u = this.u, [L0, L1] = this.lands;
    gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, L.tz);
    gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, /** @type {WebGLTexture} */ (L0.mask));
    gl.uniform4f(u.uG, L.x0, L.y0, 1 / L.C, 0); gl.uniform2f(u.uN, L.nx, L.ny);
    const m = L === L1 ? null : L.mask, e = L === L1 ? L.own : [1, 1, 0, 0];
    gl.uniform4f(u.uMk, L0.x0, L0.y0, m ? 1 / (this.px ?? 1) : 0, this.mw ?? 0); gl.uniform4f(u.uHole, e[0], e[1], e[2], e[3]);
  }
  /** this frame's squares and lots, onto the card */
  send() {
    const gl = this.gl, h = Math.ceil(this.n / ACROSS), k = Math.ceil(this.lots / LOTS);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, this.tR);
    if (h > this.hR) { this.hR = this.R.length / ACROSS / ROW; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, ACROSS * 2, this.hR, 0, gl.RGBA, gl.FLOAT, null); }
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ACROSS * 2, h, gl.RGBA, gl.FLOAT, this.R);
    gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, this.tL);
    if (k > this.hL || this.O16.buffer !== this.O.buffer) { this.hL = this.O.length / LOTS; this.O16 = new Uint16Array(this.O.buffer); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16UI, LOTS, this.hL, 0, gl.RG_INTEGER, gl.UNSIGNED_SHORT, null); }
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LOTS, k, gl.RG_INTEGER, gl.UNSIGNED_SHORT, this.O16);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }
  /**
   * This frame's drawn over the ground, among what is in the picture by its depth. @param {{ cam: { x: number, y: number, z: number }, cx: number, cyS: number, F: number,
   * cy_: number, sy_: number, cp_: number, sp_: number }} v @param {{ w: number, h: number, dpr: number, za: number, zb: number, sky: number[], fogD: number, fogK: number, snow: number, unit: number, pre: boolean }} o pre: seen by nobody, a square of each enough; za, zb: how
   * its depths go @param {{ dry: boolean, fall: boolean, Q: number, C: Float32Array }} th
   */
  draw(v, o, th) {
    if (!this.n || !this.ready()) return;
    const gl = this.gl, u = this.u, [L0] = this.lands;
    gl.useProgram(this.p); gl.bindVertexArray(this.vao);
    if (this.lots > this.cap) {
      this.cap = this.O.length;
      const I = new Uint32Array(this.cap * 6); for (let i = 0; i < I.length; i++) I[i] = Math.floor(i / 6) * 4 + CORNERS[i % 6];
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW);
    }
    this.send();
    gl.uniform1i(u.tZ, 10); gl.uniform1i(u.tM, 11); gl.uniform1i(u.tS, 12); gl.uniform1i(u.tR, 13); gl.uniform1i(u.tL, 14);
    if (L0.ts) { gl.activeTexture(gl.TEXTURE12); gl.bindTexture(gl.TEXTURE_2D, L0.ts); }
    gl.uniform3f(u.uCam, v.cam.x, v.cam.y, v.cam.z); gl.uniform4f(u.uRot, v.cy_, v.sy_, v.cp_, v.sp_); gl.uniform4f(u.uLens, v.cx, v.cyS, v.F, o.dpr);
    gl.uniform2f(u.uSize, o.w, o.h); gl.uniform1f(u.uUnit, o.unit); gl.uniform4f(u.uTh, th.dry ? 1 : 0, th.fall ? 1 : 0, th.Q, 0);
    gl.uniform4f(u.uFog, o.fogD, o.fogK, o.za, o.zb); gl.uniform3f(u.uSky, o.sky[0], o.sky[1], o.sky[2]); gl.uniform4f(u.uSnow, 0.93, 0.945, 0.965, o.snow * 0.5); // (snow lies in it, and it stands out of the snow)
    gl.uniform4fv(u.uC, th.C);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE);
    for (let i = 0; i < this.starts.length; i++) { // (each land's, and the straw, on the first)
      const a = this.starts[i], n = (this.starts[i + 1] ?? this.lots) - a;
      if (!n) continue;
      this.on(this.lands[i] ?? L0);
      gl.drawElements(gl.TRIANGLES, (o.pre ? 1 : n) * 6, gl.UNSIGNED_INT, a * 24);
    }
    gl.activeTexture(gl.TEXTURE0); gl.disable(gl.BLEND); gl.depthMask(true); gl.bindVertexArray(null);
  }
}
/** the sizes each lot of the thickest shows at */ const STEPS = [35, 80, 150];
