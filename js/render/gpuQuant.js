// The pixel style's palette pass on the GPU. Each frame of art pixels is snapped to the scene's
// palette (pixel.js Quantizer) by a WebGL shader looking colors up in a 64x64x64 table, instead
// of reading the frame back and remapping it pixel by pixel in JavaScript. Reading back forced
// the art canvas to be drawn on the CPU and stalled every frame; with this it stays on the GPU.
// The table holds, for each color cell (6 bits a channel), its palette color, or "leave it"
// (alpha 0) where the color is far from every palette color or a sprite's own color lies in
// the cell (Quantizer.keep). First a smoothed edge pixel is given to one side of its edge, so edges
// stay crisp instead of fringed with in-between colors. Without WebGL the JavaScript pass stays (scene.js finish).

/** @typedef {import('./pixel.js').Quantizer} Quantizer */

// (the art's rows top down, as the canvas has them: turned over here, not on each upload, where it was a slow copy)
const VS = 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*0.5+0.5,0.5-p.y*0.5);gl_Position=vec4(p,0.0,1.0);}';
const FS = `precision mediump float;
uniform sampler2D art;uniform sampler2D lut;uniform vec2 px;varying vec2 uv;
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
  gl_FragColor=vec4(m.a>0.5?m.rgb:o,1.0);
}`;
// (the same with WebGL 2, where a texel is read by its place: no filtering worked out for each of the six looks a pixel,
// a fifth of the pass's time with a software GPU; the art's rows top down, as above, the edges held as CLAMP_TO_EDGE had)
const VS2 = '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}';
const FS2 = `#version 300 es
precision mediump float;
uniform sampler2D art;uniform sampler2D lut;uniform ivec2 sz;out vec4 fc;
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
  fc=vec4(m.a>0.5?m.rgb:o,1.0);
}`;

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

/** the table index of color 0xRRGGBB @param {number} rgb */
const cellOf = (rgb) => {
  const r = (rgb >>> 18) & 63, g = (rgb >>> 10) & 63, b = (rgb >>> 2) & 63;
  return ((b >> 3) * 64 + g) * 512 + (b & 7) * 64 + r;
};

export class GpuQuant {
  /** @param {Quantizer} q */
  /** its context let go of now (a browser allows only so many) */
  dispose() { if (!this.lost) { this.lost = true; this.gl.getExtension('WEBGL_lose_context')?.loseContext(); } }
  constructor(q) {
    this.q = q;
    const c = (this.canvas = document.createElement('canvas'));
    const attrs = { alpha: false, antialias: false, premultipliedAlpha: false, depth: false, stencil: false, preserveDrawingBuffer: false };
    // (WebGL 2 where there is one, else WebGL 1: the same pass, pixel for pixel)
    const gl = /** @type {WebGLRenderingContext | null} */ (c.getContext('webgl2', attrs) ?? c.getContext('webgl', attrs));
    if (!gl) throw new Error('no webgl');
    this.gl = gl;
    this.gl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    // (a lost context noticed: the scene does its palette pass without it from then on)
    /** @type {boolean} */ this.lost = false;
    /** @type {boolean} run once unseen, before the first frame (Scene.warmUp) */ this.pre = false;
    /** @type {number} the art texture's size as last made */ this.artW = 0; /** @type {number} */ this.artH = 0;
    c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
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
    this.artTex = tex(0); this.lutTex = tex(1);
    this.pxLoc = gl.getUniformLocation(pr, this.gl2 ? 'sz' : 'px');
    gl.uniform1i(gl.getUniformLocation(pr, 'art'), 0); gl.uniform1i(gl.getUniformLocation(pr, 'lut'), 1);
    this.lut = new Uint8Array(512 * 512 * 4);
    this.built = false; this.dirty = false; /** @type {number | undefined} */ this.bAt = undefined;
    this.lutUp = false;
    // the table's rows a new sprite color changed since the last upload (only those go up: the span from the first to
    // the last of them was often most of the table, half a megabyte a frame while new sprites were being made)
    this.rowDirty = new Uint8Array(512); this.rows = /** @type {number[]} */ ([]);
    q.onKeep = (rgb) => { // a sprite's color: its cell is left as it is
      if (!this.built) return; // build() reads keepBits at the end
      const i = cellOf(rgb) * 4;
      if (this.lut[i + 3]) {
        this.lut[i + 3] = 0; const y = i >> 11; // (a row: 512 cells of 4)
        if (!this.rowDirty[y]) { this.rowDirty[y] = 1; this.rows.push(y); }
        this.dirty = true;
      }
    };
  }
  /** the whole table (a fifth of a second on a laptop, once a course) */
  build() { while (!this.buildStep()); }
  /** a thirty-second of the table a call (Scene.warmUp, while the start sheet shows; an eighth was a long task); true once built */
  buildStep() {
    if (this.built) return true;
    const q = this.q, L = this.lut, b0 = (this.bAt ??= 0);
    for (let b = b0; b < b0 + 2; b++) for (let g = 0; g < 64; g++) for (let r = 0; r < 64; r++) {
      const v = q.nearest(r * 4 + 2, g * 4 + 2, b * 4 + 2), i = (((b >> 3) * 64 + g) * 512 + (b & 7) * 64 + r) * 4;
      if (v === -2) { L[i + 3] = 0; continue; }
      L[i] = (v >>> 16) & 255; L[i + 1] = (v >>> 8) & 255; L[i + 2] = v & 255; L[i + 3] = 255;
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
  /**
   * The pass run once, unseen, before the first frame (Scene.warmUp): its first run (the shaders made ready for it, the
   * table and the art's texture sent up) was a good part of the first frame's time. Sent to the GPU now (flush): a
   * canvas that isn't on the page has its work kept back until something waits on it, the first frame.
   * @param {HTMLCanvasElement} art
   */
  warm(art) {
    this.pre = true;
    this.render(art);
    this.gl.flush();
  }
  /**
   * The art canvas through the palette, onto this.canvas (art-sized); draw that on screen in the
   * same task. @param {HTMLCanvasElement} art @returns {HTMLCanvasElement}
   */
  render(art) {
    const gl = this.gl, c = this.canvas;
    if (!this.built) this.build();
    if (c.width !== art.width || c.height !== art.height) {
      c.width = art.width; c.height = art.height;
      gl.viewport(0, 0, c.width, c.height);
      if (this.gl2) gl.uniform2i(this.pxLoc, c.width, c.height); else gl.uniform2f(this.pxLoc, 1 / c.width, 1 / c.height);
    }
    if (this.dirty) {
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      // the whole table once; after, only the rows a new sprite color changed, a run of rows near each other at a time
      if (!this.lutUp) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 512, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.lut); this.lutUp = true; }
      else {
        const R = this.rows.sort((a, b) => a - b);
        for (let k = 0; k < R.length;) {
          let e = k;
          while (e + 1 < R.length && R[e + 1] <= R[e] + 8) e++; // (rows a few apart: the ones between go too, one call)
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, R[k], 512, R[e] - R[k] + 1, gl.RGBA, gl.UNSIGNED_BYTE,
              this.lut.subarray(R[k] * 2048, (R[e] + 1) * 2048));
          k = e + 1;
        }
      }
      for (const y of this.rows) this.rowDirty[y] = 0;
      this.rows.length = 0;
      this.dirty = false;
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.artTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    // (RGBA, the canvas's own layout, into storage kept from frame to frame: RGB made each upload a repacking copy)
    if (this.artW !== art.width || this.artH !== art.height) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
      this.artW = art.width; this.artH = art.height;
    } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, art);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return c;
  }
}
