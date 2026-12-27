// The fans far off in the 3D behind view, all of them in one go. One under ten of the picture's pixels tall is a few blocks of color
// (spectators.js fanBlocks): of those there are half a dozen sizes, each a hundred pixels at most, so every fan's are made once for a
// race's course and lie on the graphics card, which puts each where they stand. (One at a time, as nearer ones are, a frame spent as
// long on each of them as on a runner by the lens, and there are a thousand to be seen from a hill.)

import { modeDownInto, outlineInto } from './pixel.js';
import { shadeInto } from './pixelFine.js';
import { BLOCKS, fanBlocks } from './spectators.js';
import { hexInt } from '../util.js';

/** @typedef {import('./sceneryShared.js').Fan} Fan */
/** @typedef {{ x: number, y: number, z: number, from: number, to: number, who: Fan }} Far a fan: where, between which meters of the lens's they are there, and who */
/** V: eight numbers a fan; px: their pictures, a byte a pixel, w wide and h high: which of cols it is (0: nothing) @typedef {{ n: number, V: Float32Array, px: Uint8Array, w: number, h: number, cols: number[] }} Baked */

/** the sizes, pixels a meter */ const SIZES = 6;
/** the pictures' width together, pixels */ const WIDE = 2048;
/** a picture's size at k pixels a meter: across, up from the feet, and all */ const across = (/** @type {number} */ k) => Math.ceil(0.45 * k) + 1, up = (/** @type {number} */ k) => Math.ceil(2.32 * k) + 1;
const CELLS = Array.from({ length: SIZES }, (_, i) => ({ w: 2 * across(i + 1), h: up(i + 1) + 1, up: up(i + 1) }));

/** the size (pixels a meter) a fan is drawn as blocks up to @param {Fan} sp */
export const blocksTo = (sp) => (sp.sign ? 0 : Math.min(SIZES, Math.ceil(BLOCKS / sp.h) - 1) + 0.5);

/** a canvas's fillRect alone, into a picture of plain numbers */
class Blocks {
  /** @param {number} n */
  constructor(n) { this.px = new Uint32Array(n); this.w = 0; this.h = 0; this.c = 0; }
  /** @param {string} s */
  set fillStyle(s) { const n = hexInt(s.length === 4 ? `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}` : s); this.c = (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; }
  /** @param {number} x @param {number} y @param {number} w @param {number} h */
  fillRect(x, y, w, h) {
    const x0 = Math.max(0, Math.round(x)), x1 = Math.min(this.w, Math.round(x + w)), y1 = Math.min(this.h, Math.round(y + h));
    for (let q = Math.max(0, Math.round(y)); q < y1; q++) this.px.fill(this.c, q * this.w + x0, q * this.w + x1);
  }
}

/** every fan's pictures made, some at a time @param {Far[]} L @param {number} sun which side the light is from @returns {Generator<void, Baked>} */
export function* bakeSteps(L, sun) {
  const n = L.length, V = new Float32Array(n * 8), rows = CELLS.map((c) => Math.ceil(n / Math.floor(WIDE / c.w)) * c.h), h = Math.max(1, rows.reduce((a, b) => a + b, 0));
  const px = new Uint8Array(WIDE * h), most = 24 * 36, B = new Blocks(most * 4), raw = new Uint32Array(most), lit = new Uint32Array(most), out = new Uint32Array(most);
  /** @type {Map<number, number>} */ const ids = new Map();
  /** a color's number (once there are all there is room for, the nearest one's) @param {number} v */
  const idOf = (v) => {
    let i = ids.get(v);
    if (i !== undefined) return i;
    i = ids.size + 1;
    if (i > 255) {
      let bd = Infinity;
      for (const [c, k] of ids) {
        const d = ((c & 255) - (v & 255)) ** 2 + (((c >> 8) & 255) - ((v >> 8) & 255)) ** 2 + (((c >> 16) & 255) - ((v >> 16) & 255)) ** 2;
        if (d < bd) { bd = d; i = k; }
      }
      return i;
    }
    ids.set(v, i); return i;
  };
  for (let f = 0; f < n; f++) {
    if (f % 100 === 99) yield;
    const q = L[f], to = blocksTo(q.who);
    V.set([q.x, q.y, q.z, to, Math.max(q.from, -1e9), Math.min(q.to, 1e9), f, 0], f * 8);
    for (let i = 0, y0 = 0; i < SIZES && i + 1 < to; y0 += rows[i++]) {
      const c = CELLS[i], m = c.w * c.h, per = Math.floor(WIDE / c.w), at = (y0 + Math.floor(f / per) * c.h) * WIDE + (f % per) * c.w;
      B.w = c.w * 2; B.h = c.h * 2; B.px.fill(0, 0, m * 4);
      fanBlocks(/** @type {any} */ (B), q.who, (i + 1) * 2, c.w, c.up * 2);
      modeDownInto(B.px, [c.w, c.h, 2, 2], raw); shadeInto(raw, c.w, c.h, sun, lit); outlineInto(lit, c.w, c.h, out);
      for (let y = 0, p = 0; y < c.h; y++) for (let x = 0; x < c.w; x++, p++) if (out[p]) px[at + y * WIDE + x] = idOf(out[p]);
    }
  }
  return { n, V, px, w: WIDE, h, cols: [...ids.keys()].map((v) => ((v & 255) << 16) | (v & 0xff00) | ((v >> 16) & 255)) };
}

const VS = `#version 300 es
precision highp float;precision highp int;
layout(location=0) in vec4 aA;layout(location=1) in vec4 aB;
uniform vec3 uCam;uniform vec4 uRot;uniform vec4 uLens;uniform vec2 uSize;uniform vec3 uAt;uniform vec4 uCell[${SIZES}];
flat out ivec4 vC;out vec2 vP;
void main(){
  gl_Position=vec4(2.0,2.0,2.0,1.0);vC=ivec4(0);vP=vec2(0.0);
  if(uAt.x<=aB.x||uAt.x>aB.y)return;
  vec3 D=aA.xyz-uCam;float fwd=D.x*uRot.x+D.y*uRot.y,d=fwd*uRot.z-D.z*uRot.w;
  if(d<2.5)return;
  float k=uLens.z/d,ka=k*uLens.w;
  if(ka>=aA.w||ka<0.3)return;
  int i=max(1,int(floor(ka+0.5)))-1,f=int(aB.z);
  vec4 c=uCell[i];int per=${WIDE}/int(c.x);
  float r=ka/float(i+1),sc=abs(r-1.0)>0.03?r:1.0; // (as PixelPeople.put has them)
  vec2 at=floor(vec2(uLens.x+(D.x*uRot.y-D.y*uRot.x)*k,uLens.y-(fwd*uRot.w+D.z*uRot.z)*k)*uLens.w+0.5);
  vec2 q=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*c.xy,p=at+(q-vec2(c.x*0.5,c.z))*sc;
  vC=ivec4((f%per)*int(c.x),int(c.w)+(f/per)*int(c.y),int(c.x)-1,int(c.y)-1);vP=q;
  gl_Position=vec4(p.x/uSize.x*2.0-1.0,1.0-p.y/uSize.y*2.0,uAt.y-uAt.z/max(d-0.6,0.35),1.0);
}`;
const FS = `#version 300 es
precision highp float;precision highp int;
flat in ivec4 vC;in vec2 vP;uniform highp usampler2D tF;uniform sampler2D tC;out vec4 fc;
void main(){
  uint i=texelFetch(tF,vC.xy+clamp(ivec2(floor(vP)),ivec2(0),vC.zw),0).r;
  if(i==0u)discard;
  fc=vec4(texelFetch(tC,ivec2(int(i),0),0).rgb,1.0);
}`;

/** a fan's two triangles */ const CORNERS = [0, 1, 2, 2, 1, 3];
export class FarFansGL {
  /** @param {WebGL2RenderingContext} gl */
  constructor(gl) {
    this.gl = gl; this.asked = false; this.ok = true; /** what is on the card @type {Baked | null} */ this.had = null;
    /** @type {WebGLProgram | null} */ this.p = null;
    this.buf = gl.createBuffer(); this.vao = gl.createVertexArray(); this.tF = gl.createTexture(); this.tC = gl.createTexture();
    /** @type {Record<string, WebGLUniformLocation | null>} */ this.u = {};
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    for (const l of [0, 1]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, l * 16); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib = gl.createBuffer());
    gl.bindVertexArray(null);
  }
  /** its program begun, after those the ground waits on (asked about when it is first wanted) @returns {WebGLProgram} */
  begin() {
    if (this.p) return this.p;
    const gl = this.gl, p = this.p = /** @type {WebGLProgram} */ (gl.createProgram());
    for (const [t, s] of /** @type {[number, string][]} */ ([[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]])) {
      const h = /** @type {WebGLShader} */ (gl.createShader(t)); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    return p;
  }
  /** its program, once it's wanted: false if this card won't have it */
  ready() {
    if (this.asked) return this.ok;
    this.asked = true;
    const gl = this.gl, p = this.begin();
    this.ok = !!gl.getProgramParameter(p, gl.LINK_STATUS) || gl.isContextLost();
    if (!this.ok) { console.warn('far fans', gl.getProgramInfoLog(p), ...(gl.getAttachedShaders(p) ?? []).map((s) => gl.getShaderInfoLog(s))); return false; }
    for (const k of ['uCam', 'uRot', 'uLens', 'uSize', 'uAt', 'uCell', 'tF', 'tC']) this.u[k] = gl.getUniformLocation(p, k);
    return true;
  }
  /** a race's fans, onto the card @param {Baked} K */
  load(K) {
    const gl = this.gl, C = new Uint8Array(256 * 4), Y = new Float32Array(SIZES * 4);
    this.had = K;
    K.cols.forEach((c, i) => C.set([c >> 16, (c >> 8) & 255, c & 255, 255], (i + 1) * 4));
    // (each one's numbers at all four of its corners, and all in one draw: a fan an instance, a software GPU took 2 us over each)
    const A = new Float32Array(K.n * 32), I = new Uint32Array(K.n * 6);
    for (let f = 0; f < K.n; f++) { for (let c = 0; c < 4; c++) A.set(K.V.subarray(f * 8, f * 8 + 8), f * 32 + c * 8); for (let c = 0; c < 6; c++) I[f * 6 + c] = f * 4 + CORNERS[c]; }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, A, gl.STATIC_DRAW);
    gl.bindVertexArray(this.vao); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW); gl.bindVertexArray(null);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, this.tF); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8UI, K.w, K.h, 0, gl.RED_INTEGER, gl.UNSIGNED_BYTE, K.px); this.plain();
    gl.bindTexture(gl.TEXTURE_2D, this.tC); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, C); this.plain();
    gl.activeTexture(gl.TEXTURE0);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    CELLS.reduce((y, c, i) => { Y.set([c.w, c.h, c.up, y], i * 4); return y + Math.ceil(K.n / Math.floor(WIDE / c.w)) * c.h; }, 0);
    gl.useProgram(this.p); gl.uniform4fv(this.u.uCell, Y); gl.uniform1i(this.u.tF, 10); gl.uniform1i(this.u.tC, 11);
  }
  /** the texture bound looked up pixel by pixel */
  plain() {
    const gl = this.gl;
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  }
  /**
   * Those small enough in the picture, over the ground in it. @param {Baked} K @param {{ cam: { x: number, y: number, z: number }, cx: number, cyS: number, F: number,
   * cy_: number, sy_: number, cp_: number, sp_: number }} v @param {{ w: number, h: number, dpr: number, za: number, zb: number, cs: number }} o za, zb: how its depths go; cs: where the lens is
   */
  draw(K, v, o) {
    if (!K.n || !this.ready()) return;
    const gl = this.gl, u = this.u;
    if (this.had !== K) this.load(K);
    gl.useProgram(this.p); gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, this.tF); gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, this.tC);
    gl.uniform3f(u.uCam, v.cam.x, v.cam.y, v.cam.z); gl.uniform4f(u.uRot, v.cy_, v.sy_, v.cp_, v.sp_); gl.uniform4f(u.uLens, v.cx, v.cyS, v.F, o.dpr);
    gl.uniform2f(u.uSize, o.w, o.h); gl.uniform3f(u.uAt, o.cs, o.za, o.zb);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.drawElements(gl.TRIANGLES, K.n * 6, gl.UNSIGNED_INT, 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(null);
  }
}
