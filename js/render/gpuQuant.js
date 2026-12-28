// The pixel style's palette pass on the GPU. Each frame of art pixels is snapped to the scene's
// palette (pixel.js Quantizer) by a WebGL shader looking colors up in a 64x64x64 table, instead
// of reading the frame back and remapping it pixel by pixel in JavaScript. Reading back forced
// the art canvas to be drawn on the CPU and stalled every frame; with this it stays on the GPU.
// The table holds, for each color cell (6 bits a channel), its palette color, or "leave it"
// (alpha 0) where the color is far from every palette color or a sprite's own color lies in
// the cell (Quantizer.keep). First a smoothed edge pixel is given to one side of its edge, so edges
// stay crisp instead of fringed with in-between colors. Without WebGL the JavaScript pass stays (scene.js finish).

import { LOOK_GLSL, sendLook } from './sunLight.js';

/** @typedef {import('./pixel.js').Quantizer} Quantizer */

// (the art's rows top down, as the canvas has them: turned over here, not on each upload, where it was a slow copy)
const VS = 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*0.5+0.5,0.5-p.y*0.5);gl_Position=vec4(p,0.0,1.0);}';
const FS = `precision mediump float;
uniform sampler2D art;uniform sampler2D lut;uniform vec2 px;uniform float skyTo;varying vec2 uv;
${LOOK_GLSL}
// an edge's smoothed pixel, part one side and part the other, given to the side it is nearer (pixel.js snapEdges)
vec3 side(vec3 c,vec3 a,vec3 b,inout float best,inout vec3 o){
  vec3 e=b-a;float L=dot(e,e);
  if(L<0.0225||L<=best)return o;
  float t=dot(c-a,e)/L;
  if(t<0.08||t>0.92)return o;
  vec3 r=c-(a+t*e);
  if(dot(r,r)>0.0036)return o;
  best=L;return t<0.5?a:b;
}
void main(){
  vec4 c=texture2D(art,uv);float best=0.0;vec3 o=c.rgb;
  o=side(c.rgb,texture2D(art,uv-vec2(px.x,0.0)).rgb,texture2D(art,uv+vec2(px.x,0.0)).rgb,best,o);
  o=side(c.rgb,texture2D(art,uv-vec2(0.0,px.y)).rgb,texture2D(art,uv+vec2(0.0,px.y)).rgb,best,o);
  vec3 i=floor(floor(o*255.0+0.5)*0.25);
  vec2 cell=vec2(mod(i.b,8.0)*64.0+i.r,floor(i.b*0.125)*64.0+i.g);
  vec4 m=texture2D(lut,(cell+0.5)*(1.0/512.0));
  gl_FragColor=vec4(low(m.a>(uv.y/px.y<skyTo?0.8:0.5)?m.rgb:o,floor(uv/px)),1.0);
}`;
// (the same with WebGL 2, where a texel is read by its place: no filtering worked out for each of the six looks a pixel,
// a fifth of the pass's time with a software GPU; the art's rows top down, as above, the edges held as CLAMP_TO_EDGE had)
const VS2 = '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}';
const FS2 = `#version 300 es
precision mediump float;
uniform sampler2D art;uniform sampler2D lut;uniform ivec2 sz;uniform float skyTo;out vec4 fc;
${LOOK_GLSL}
vec3 side(vec3 c,vec3 a,vec3 b,inout float best,inout vec3 o){
  vec3 e=b-a;float L=dot(e,e);
  if(L<0.0225||L<=best)return o;
  float t=dot(c-a,e)/L;
  if(t<0.08||t>0.92)return o;
  vec3 r=c-(a+t*e);
  if(dot(r,r)>0.0036)return o;
  best=L;return t<0.5?a:b;
}
void main(){
  ivec2 q=ivec2(int(gl_FragCoord.x),sz.y-1-int(gl_FragCoord.y));
  vec4 c=texelFetch(art,q,0);float best=0.0;vec3 o=c.rgb;
  o=side(c.rgb,texelFetch(art,ivec2(max(q.x-1,0),q.y),0).rgb,texelFetch(art,ivec2(min(q.x+1,sz.x-1),q.y),0).rgb,best,o);
  o=side(c.rgb,texelFetch(art,ivec2(q.x,max(q.y-1,0)),0).rgb,texelFetch(art,ivec2(q.x,min(q.y+1,sz.y-1)),0).rgb,best,o);
  ivec3 i=ivec3(o*255.0+0.5)>>2;
  vec4 m=texelFetch(lut,ivec2(((i.b&7)<<6)+i.r,((i.b>>3)<<6)+i.g),0);
  fc=vec4(low(m.a>(float(q.y)<skyTo?0.8:0.5)?m.rgb:o,vec2(q)),1.0);
}`;
// WebGL 2 fine-runner composite pass (runs after FS2 writes quantized+snapped art pixels into quantFBO,
// cutting snapEdges + LUT texture work by f*f = 9x on real GPUs while keeping zero readback).
const FS2_COMP = `#version 300 es
precision mediump float;
uniform sampler2D art;uniform sampler2D quant;uniform sampler2D proxy;uniform sampler2D fine;
uniform ivec2 sz;uniform int f;out vec4 fc;
${LOOK_GLSL}
bool cellVis(ivec2 q){
  vec4 p=texelFetch(proxy,q,0);
  if(p.a<0.5)return false;
  vec3 a=texelFetch(art,q,0).rgb;
  return all(lessThanEqual(abs(a-p.rgb),vec3(0.012)));
}
void cell(){
  ivec2 fq=ivec2(int(gl_FragCoord.x),sz.y*f-1-int(gl_FragCoord.y));
  ivec2 q=fq/f;
  // Pass 1 (quantFBO) stores art rows flipped vertically relative to gl_FragCoord.y in Pass 2
  ivec2 qq=ivec2(q.x,sz.y-1-q.y);
  vec4 fn=texelFetch(fine,fq,0);
  vec4 p=texelFetch(proxy,q,0);
  bool vis=p.a>0.5&&all(lessThanEqual(abs(texelFetch(art,q,0).rgb-p.rgb),vec3(0.012)));
  if(fn.a>0.5){
    if(vis){fc=vec4(fn.rgb,1.0);return;}
    if(p.a<0.5){
      bool adj=(q.x>0&&cellVis(q+ivec2(-1,0)))||(q.x<sz.x-1&&cellVis(q+ivec2(1,0)))
        ||(q.y>0&&cellVis(q+ivec2(0,-1)))||(q.y<sz.y-1&&cellVis(q+ivec2(0,1)));
      if(adj){fc=vec4(fn.rgb,1.0);return;}
    }
  } else if(vis){
    ivec2 sub=fq-q*f;
    int dx=sub.x*2+1<f?-1:1, dy=sub.y*2+1<f?-1:1;
    int ex=dx<0?sub.x:(f-1-sub.x), ey=dy<0?sub.y:(f-1-sub.y);
    ivec2 n1=ex<=ey?ivec2(dx,0):ivec2(0,dy);
    ivec2 n2=ex<=ey?ivec2(0,dy):ivec2(dx,0);
    ivec2 cand[5]=ivec2[5](q+n1,q+n2,q+ivec2(dx,dy),q-n1,q-n2);
    for(int k=0;k<5;k++){
      ivec2 c=cand[k];
      if(c.x>=0&&c.y>=0&&c.x<sz.x&&c.y<sz.y&&!cellVis(c)){fc=texelFetch(quant,ivec2(c.x,sz.y-1-c.y),0);return;}
    }
  }
  fc=texelFetch(quant,qq,0);
}
void main(){cell();fc.rgb=low(fc.rgb,vec2(ivec2(int(gl_FragCoord.x),sz.y*f-1-int(gl_FragCoord.y))/f));}`;

let ok = /** @type {boolean | null} */ (null);
/** whether this browser can run the pass on a hardware GPU (checked once; on software WebGL the CPU LUT pass is much faster) */
export function gpuQuantOk() {
  if (ok === null) {
    try {
      const c = document.createElement('canvas');
      const gl = /** @type {WebGLRenderingContext | null} */ (c.getContext('webgl2') ?? c.getContext('webgl'));
      if (!gl) { ok = false; }
      else {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const rend = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
        ok = !/swiftshader|llvmpipe|software|softpipe|basic render/i.test(rend);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch { ok = false; }
  }
  return ok;
}

/** whether the picture is as sharp as the screen (pixel.js fineScale); ?sharp: so without a graphics card too (tools/film.cjs) */
export const sharpOk = () => gpuQuantOk() || (typeof location !== 'undefined' && /[?&]sharp\b/.test(location.search));

/** the table index of color 0xRRGGBB @param {number} rgb */
const cellOf = (rgb) => {
  const r = (rgb >>> 18) & 63, g = (rgb >>> 10) & 63, b = (rgb >>> 2) & 63;
  return ((b >> 3) * 64 + g) * 512 + (b & 7) * 64 + r;
};

/** the alpha of a cell that is one of the sky's own colors: left as it is above the horizon, snapped below it (Quantizer.sky) */ const OF_SKY = 160;
/** the red of a cell far from every palette color, its green and blue 0: no color of a palette's (forget) */ const FAR_OFF = 1;

export class GpuQuant {
  /** its context let go of now (a browser allows only so many) */
  dispose() { if (!this.lost) { this.lost = true; this.gl.getExtension('WEBGL_lose_context')?.loseContext(); } }
  /** @param {Quantizer} q @param {{ gl: WebGL2RenderingContext, canvas: HTMLCanvasElement, from: GpuQuant } | null} [on] to work in
   * another's WebGL 2 context, with the table of a pass already made (oneGL.js), not one of its own */
  constructor(q, on = null) {
    this.q = q;
    /** the pass that works from this one's table, told of each cell changed @type {GpuQuant | null} */ this.twin = null;
    const c = (this.canvas = on ? on.canvas : document.createElement('canvas'));
    const attrs = { alpha: false, antialias: false, premultipliedAlpha: false, depth: false, stencil: false, preserveDrawingBuffer: false };
    // (WebGL 2 where there is one, else WebGL 1: the same pass, pixel for pixel)
    const gl = /** @type {WebGLRenderingContext | null} */ (on ? on.gl : c.getContext('webgl2', attrs) ?? c.getContext('webgl', attrs));
    if (!gl) throw new Error('no webgl');
    this.gl = gl;
    this.gl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    // (a lost context noticed: the scene does its palette pass without it from then on)
    /** @type {boolean} */ this.lost = false;
    /** @type {boolean} run once unseen, before the first frame (Scene.warmUp) */ this.pre = false;
    /** the low sun's light on the next picture (sunLight.js; null: none) @type {import('./sunLight.js').Look | null} */ this.look = null;
    /** a night's light, a picture of its own (lightOver.js): in slot 7, which nothing else in either context has @type {WebGLTexture | null} */ this.darkTex = null; this.darkW = 0; this.darkH = 0;
    /** where each program has its numbers @type {WeakMap<WebGLProgram, (name: string) => WebGLUniformLocation | null>} */ this.lookAt = new WeakMap();
    /** @type {number} the art texture's size as last made */ this.artW = 0; /** @type {number} */ this.artH = 0;
    if (!on) c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    /** @type {WebGLVertexArrayObject | null} its own, in another's context (bound by whoever calls) */ this.vao = on ? on.gl.createVertexArray() : null;
    if (on) on.gl.bindVertexArray(this.vao);
    /** @param {number} type @param {string} src */
    const sh = (type, src) => {
      const s = /** @type {WebGLShader} */ (gl.createShader(type));
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const pr = /** @type {WebGLProgram} */ (gl.createProgram());
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, this.gl2 ? VS2 : VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, this.gl2 ? FS2 : FS));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('link');
    gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    /** @param {number} unit */
    const tex = (unit) => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.pr = pr; this.buf = buf; this.sh = sh;
    /** @type {WebGLProgram | null} */ this.prF = null;
    /** @type {WebGLFramebuffer | null} */ this.quantFBO = null;
    /** @type {WebGLTexture | null} */ this.quantTex = null;
    this.quantW = 0; this.quantH = 0;
    /** @type {WebGLTexture | null} */ this.proxyTex = null;
    /** @type {WebGLTexture | null} */ this.fineTex = null;
    this.proxyW = 0; this.proxyH = 0; this.fineW = 0; this.fineH = 0;
    /** @type {Uint32Array | null} */ this.proxyBuf = null;
    this.proxyRows = [0, 0]; this.fineRows = [0, 0];
    this.fSzLoc = null; this.fFLoc = null;
    this.artTex = tex(0); this.lutTex = tex(1);
    this.pxLoc = gl.getUniformLocation(pr, this.gl2 ? 'sz' : 'px');
    gl.uniform1i(gl.getUniformLocation(pr, 'art'), 0); gl.uniform1i(gl.getUniformLocation(pr, 'lut'), 1);
    /** @type {Uint8Array<ArrayBuffer>} */ this.lut = on ? on.from.lut : new Uint8Array(512 * 512 * 4);
    this.built = !!on; this.dirty = !!on;
    /** @type {number | undefined} */ this.bAt = undefined;
    this.lutUp = false;
    /** the table's cells new sprite colors changed since they last went up (x, y each): set to "leave it" on the GPU by a
     * point each (syncLut). Sent as rows of the table, they were up to 400 KB a frame while new sprites were being made */
    this.cells = new Uint16Array(8192); this.nCells = 0;
    /** @type {WebGLProgram | null} */ this.prC = null; /** @type {WebGLBuffer | null} */ this.cellBuf = null;
    /** @type {WebGLFramebuffer | null} */ this.lutFBO = null;
    if (on) { on.gl.bindVertexArray(null); on.from.twin = this; return; }
    q.onKeep = (rgb) => { // a sprite's color: its cell is left as it is
      if (!this.built) return; // build() reads keepBits at the end
      const i = cellOf(rgb) * 4;
      if (this.lut[i + 3]) {
        this.lut[i + 3] = 0;
        this.changed(i); this.twin?.changed(i);
      }
    };
  }
  /** the light's numbers to the program in use @param {WebGLProgram} pr @param {import('./sunLight.js').Look | null} L */
  light(pr, L) {
    let u = this.lookAt.get(pr);
    if (!u) {
      /** @type {Record<string, WebGLUniformLocation | null>} */ const at = {};
      for (const k of ['gs', 'gh', 'sun', 'gold', 'skyTo']) at[k] = this.gl.getUniformLocation(pr, k);
      this.lookAt.set(pr, (u = (k) => at[k])); this.gl.uniform1i(this.gl.getUniformLocation(pr, 'dark'), 7);
    }
    this.sendDark(L?.dark);
    sendLook(this.gl, u, L);
    this.gl.uniform1f(u('skyTo'), this.q.skyTo ?? 0);
  }
  /** its picture sent up, where there is one, and at hand @param {ImageData | null} [M] */
  sendDark(M) {
    const gl = this.gl, T = gl.TEXTURE_2D;
    if (this.darkTex && !M) return;
    gl.activeTexture(gl.TEXTURE7);
    if (!this.darkTex) {
      gl.bindTexture(T, (this.darkTex = gl.createTexture()));
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(T, p, gl.LINEAR);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(T, p, gl.CLAMP_TO_EDGE);
      gl.texImage2D(T, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); this.darkW = this.darkH = 1; // (a shader's every picture has to be there)
    }
    if (!M) return;
    gl.bindTexture(T, this.darkTex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    const D = new Uint8Array(M.data.buffer);
    if (this.darkW !== M.width || this.darkH !== M.height) { this.darkW = M.width; this.darkH = M.height; gl.texImage2D(T, 0, gl.RGBA, M.width, M.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, D); }
    else gl.texSubImage2D(T, 0, 0, 0, M.width, M.height, gl.RGBA, gl.UNSIGNED_BYTE, D);
  }
  /** a cell of the table changed, to go up @param {number} i where it is in it */
  changed(i) {
    if (this.nCells * 2 === this.cells.length) { const was = this.cells; this.cells = new Uint16Array(was.length * 2); this.cells.set(was); }
    this.cells[this.nCells * 2] = (i >> 2) & 511; this.cells[this.nCells++ * 2 + 1] = i >> 11; // (a row: 512 cells of 4)
    this.dirty = true;
  }
  /** the whole table (a fifth of a second on a laptop, once a course) */
  build() { while (!this.buildStep()); }
  /** a thirty-second of the table a call (Scene.warmUp, while the start sheet shows; an eighth was a long task); true once built */
  buildStep() {
    if (this.built) return true;
    const q = this.q, L = this.lut, b0 = (this.bAt ??= 0);
    for (let b = b0; b < b0 + 2; b++) for (let g = 0; g < 64; g++) for (let r = 0; r < 64; r++) {
      const v = q.nearest(r * 4 + 2, g * 4 + 2, b * 4 + 2), i = (((b >> 3) * 64 + g) * 512 + (b & 7) * 64 + r) * 4;
      if (v === -2) { L[i] = FAR_OFF; L[i + 3] = 0; continue; } // (marked, for forget: what the pass makes of it is its alpha's alone)
      L[i] = (v >>> 16) & 255; L[i + 1] = (v >>> 8) & 255; L[i + 2] = v & 255; L[i + 3] = q.sky?.[(r << 12) | (g << 6) | b] ? OF_SKY : 255;
    }
    this.bAt = b0 + 2;
    if (this.bAt < 64) return false;
    // the sprite colors kept so far
    const kb = q.keepBits;
    for (let j = 0; j < kb.length; j++) {
      const bits = kb[j];
      if (bits) for (let k = 0; k < 8; k++) if (bits & (1 << k)) L[cellOf((j << 3) | k) * 4 + 3] = 0;
    }
    this.built = true; this.dirty = true; this.lutUp = false; // (all of it goes up)
    return true;
  }
  /** the sprites' colors no longer kept (Quantizer.forget): the table as it was built */
  forget() {
    const L = this.lut;
    if (!this.built) return;
    for (let i = 0; i < L.length; i += 4) {
      if (L[i] === FAR_OFF && !L[i + 1] && !L[i + 2]) { L[i + 3] = 0; continue; }
      const k = i >> 2, r = k & 63, g = (k >> 9) & 63, b = ((k >> 15) << 3) | ((k >> 6) & 7);
      L[i + 3] = this.q.sky?.[(r << 12) | (g << 6) | b] ? OF_SKY : 255;
    }
    this.nCells = 0; this.dirty = true; this.lutUp = false; // (all of it goes up)
  }
  /** the table on the GPU as it is here: all of it once, then the cells changed. The art pass's program, buffer and
   * canvas are bound after it, as render has them. */
  syncLut() {
    if (!this.dirty) return;
    const gl = this.gl;
    if (!this.lutUp) {
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 512, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.lut); this.lutUp = true;
    } else if (this.nCells) this.drawCells();
    this.nCells = 0;
    this.dirty = false;
  }
  /** the cells changed drawn onto the table, a point each: only their alpha, to 0 */
  drawCells() {
    const gl = this.gl, n = this.nCells;
    if (!this.prC) {
      const pr = (this.prC = /** @type {WebGLProgram} */ (gl.createProgram()));
      gl.attachShader(pr, this.sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_PointSize=1.0;gl_Position=vec4((p+0.5)/256.0-1.0,0.0,1.0);}'));
      gl.attachShader(pr, this.sh(gl.FRAGMENT_SHADER, 'void main(){gl_FragColor=vec4(0.0);}'));
      gl.bindAttribLocation(pr, 1, 'p'); // (0: the art pass's triangle's)
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('cells link');
      this.cellBuf = gl.createBuffer(); this.lutFBO = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.lutFBO);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.lutTex, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.lutFBO);
    gl.viewport(0, 0, 512, 512);
    gl.useProgram(this.prC);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cellBuf);
    if (this.gl2) /** @type {WebGL2RenderingContext} */ (/** @type {unknown} */ (gl)).bufferData(gl.ARRAY_BUFFER, this.cells, gl.STREAM_DRAW, 0, n * 2);
    else gl.bufferData(gl.ARRAY_BUFFER, this.cells.subarray(0, n * 2), gl.STREAM_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.UNSIGNED_SHORT, false, 0, 0);
    gl.colorMask(false, false, false, true);
    gl.drawArrays(gl.POINTS, 0, n);
    gl.colorMask(true, true, true, true);
    gl.disableVertexAttribArray(1);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.pr);
  }
  /**
   * The pass run once, unseen, before the first frame (Scene.warmUp): its first run (the shaders made ready for it, the
   * table and the art's texture sent up) was a good part of the first frame's time. Sent to the GPU now (flush): a
   * canvas that isn't on the page has its work kept back until something waits on it, the first frame.
   * @param {HTMLCanvasElement} art
   */
  warm(art) {
    this.pre = true;
    this.render(art);
    // (and the cells' program, else made during the race, at the first sprite with a color of its own: a point past the
    // table's edge, which changes nothing)
    this.cells[0] = 512; this.cells[1] = 0; this.nCells = 1; this.drawCells(); this.nCells = 0;
    this.gl.flush();
  }
  /**
   * The art canvas through the palette, onto this.canvas (art-sized); draw that on screen in the
   * same task. @param {HTMLCanvasElement} art @returns {HTMLCanvasElement}
   */
  render(art) {
    const gl = this.gl, c = this.canvas;
    if (!this.built) this.build();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(this.pr);
    if (c.width !== art.width || c.height !== art.height) {
      c.width = art.width; c.height = art.height;
      gl.viewport(0, 0, c.width, c.height);
      if (this.gl2) gl.uniform2i(this.pxLoc, c.width, c.height); else gl.uniform2f(this.pxLoc, 1 / c.width, 1 / c.height);
    } else gl.viewport(0, 0, c.width, c.height);
    this.syncLut(); this.light(this.pr, this.look);
    this.sendArt(art);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return c;
  }
  /** the art canvas up to its texture @param {HTMLCanvasElement} art */
  sendArt(art) {
    const gl = this.gl, W = art.width, H = art.height;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.artTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    if (this.artW !== W || this.artH !== H) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
      this.artW = W; this.artH = H;
    } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, art);
  }
  /** the pass alone, of a picture already a texture in a WebGL 2 context (oneGL.js), its vao bound
   * @param {WebGLTexture | null} tex @param {number} W @param {number} H */
  plain(tex, W, H) {
    const gl = this.gl;
    this.syncLut();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    gl.useProgram(this.pr); gl.uniform2i(this.pxLoc, W, H); this.light(this.pr, this.look);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /**
   * 2-pass WebGL 2 pipeline onto this.canvas (art.width*f x art.height*f):
   *   Pass 1 (art res): FS2 runs snapEdges + palette LUT once per art pixel into quantFBO (f*f = 9x less work).
   *   Pass 2 (fine res): FS2_COMP composites crisp FineLayer runners over pre-quantized quantTex with exact occlusion.
   * Caller must ensure this.gl2 is true and all records in L.recs have alpha === 1.
   * @param {HTMLCanvasElement} art @param {import('./pixelFine.js').FineLayer} L @returns {HTMLCanvasElement}
   */
  renderWithFine(art, L) {
    const gl = /** @type {WebGL2RenderingContext} */ (this.gl), c = this.canvas;
    const W = art.width, H = art.height, f = L.f, FW = W * f, FH = H * f;
    if (!this.built) this.build();
    if (!this.prF) {
      const pr = /** @type {WebGLProgram} */ (gl.createProgram());
      gl.attachShader(pr, this.sh(gl.VERTEX_SHADER, VS2));
      gl.attachShader(pr, this.sh(gl.FRAGMENT_SHADER, FS2_COMP));
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) ?? 'fine link');
      gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      const loc = gl.getAttribLocation(pr, 'p');
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1i(gl.getUniformLocation(pr, 'art'), 0);
      gl.uniform1i(gl.getUniformLocation(pr, 'quant'), 1);
      gl.uniform1i(gl.getUniformLocation(pr, 'proxy'), 2);
      gl.uniform1i(gl.getUniformLocation(pr, 'fine'), 3);
      this.fSzLoc = gl.getUniformLocation(pr, 'sz');
      this.fFLoc = gl.getUniformLocation(pr, 'f');
      const mkTex = (/** @type {number} */ unit) => {
        const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
        for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
        for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
        return t;
      };
      this.quantTex = mkTex(4);
      this.proxyTex = mkTex(2);
      this.fineTex = mkTex(3);
      this.quantFBO = gl.createFramebuffer();
      this.prF = pr;
    }
    this.syncLut();
    // Upload art texture GPU->GPU (zero readback)
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.artTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    if (this.artW !== W || this.artH !== H) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
      this.artW = W; this.artH = H;
    } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, art);
    // Ensure quantFBO storage matches art resolution
    if (this.quantW !== W || this.quantH !== H) {
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.quantTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.quantFBO);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.quantTex, 0);
      this.quantW = W; this.quantH = H;
    }
    // Pass 1: quantize + snapEdges once per art pixel into quantFBO
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.quantFBO);
    gl.viewport(0, 0, W, H);
    gl.useProgram(this.pr);
    gl.uniform2i(this.pxLoc, W, H); this.light(this.pr, null); // (it comes last, over the people too)
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Write fine pixels (opaque only, back-to-front) into L.buf and touched proxy cells into proxyBuf
    const id = L.id, col = L.col, buf = L.buf;
    if (!this.proxyBuf || this.proxyBuf.length !== W * H) this.proxyBuf = new Uint32Array(W * H);
    const pBuf = this.proxyBuf;
    let fy0 = FH, fy1 = 0, ay0 = H, ay1 = 0;
    for (let idx = 0; idx < L.recs.length; idx++) {
      const { spr, cx, cy, fx, fy } = L.recs[idx], { px, w: sw, h: sh, pw, ph, pp } = spr;
      const a0 = Math.max(0, -fx), a1 = Math.min(sw, FW - fx), b0 = Math.max(0, -fy), b1 = Math.min(sh, FH - fy);
      if (a0 < a1 && b0 < b1) {
        if (fy + b0 < fy0) fy0 = fy + b0;
        if (fy + b1 > fy1) fy1 = fy + b1;
        for (let j = b0; j < b1; j++) {
          const di = (fy + j) * FW + fx, si = j * sw;
          for (let i = a0; i < a1; i++) {
            const v = px[si + i];
            if (v >>> 24) buf[di + i] = v;
          }
        }
      }
      const pa0 = Math.max(0, -cx), pa1 = Math.min(pw, W - cx), pb0 = Math.max(0, -cy), pb1 = Math.min(ph, H - cy);
      if (pa0 < pa1 && pb0 < pb1) {
        if (cy + pb0 < ay0) ay0 = cy + pb0;
        if (cy + pb1 > ay1) ay1 = cy + pb1;
        for (let j = pb0; j < pb1; j++) {
          const row = (cy + j) * W + cx, sr = j * pw;
          for (let i = pa0; i < pa1; i++) {
            const q = row + i;
            if (id[q] >= 0 && (pp[sr + i] >>> 24)) pBuf[q] = col[q];
          }
        }
      }
    }
    // Pass 2: composite fine runners over pre-quantized art at fine resolution
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (c.width !== FW || c.height !== FH) { c.width = FW; c.height = FH; }
    gl.viewport(0, 0, FW, FH);
    gl.useProgram(this.prF);
    gl.uniform2i(this.fSzLoc, W, H); gl.uniform1i(this.fFLoc, f); this.light(this.prF, this.look);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.quantTex);
    const pUp0 = Math.min(ay0, this.proxyRows[0]), pUp1 = Math.max(ay1, this.proxyRows[1]);
    const fUp0 = Math.min(fy0, this.fineRows[0]), fUp1 = Math.max(fy1, this.fineRows[1]);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.proxyTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (this.proxyW !== W || this.proxyH !== H) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(pBuf.buffer));
      this.proxyW = W; this.proxyH = H;
    } else if (pUp1 > pUp0) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, pUp0, W, pUp1 - pUp0, gl.RGBA, gl.UNSIGNED_BYTE,
          new Uint8Array(pBuf.buffer, pUp0 * W * 4, (pUp1 - pUp0) * W * 4));
    }
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.fineTex);
    if (this.fineW !== FW || this.fineH !== FH) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, FW, FH, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(buf.buffer));
      this.fineW = FW; this.fineH = FH;
    } else if (fUp1 > fUp0) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, fUp0, FW, fUp1 - fUp0, gl.RGBA, gl.UNSIGNED_BYTE,
          new Uint8Array(buf.buffer, fUp0 * FW * 4, (fUp1 - fUp0) * FW * 4));
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Clear CPU staging ranges in place for next frame
    if (ay1 > ay0) pBuf.fill(0, ay0 * W, ay1 * W);
    if (fy1 > fy0) buf.fill(0, fy0 * FW, fy1 * FW);
    this.proxyRows[0] = ay0; this.proxyRows[1] = ay1;
    this.fineRows[0] = fy0; this.fineRows[1] = fy1;
    return c;
  }
}
