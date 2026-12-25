// A trial, off unless the address asks for it (?onegl=1): the behind view's last steps done in the 3D ground's own WebGL
// context. Without it each frame's picture goes from WebGL to the 2D canvas (the ground), again (the sprites, over the
// grass tufts and tree shadows drawn there), to a second WebGL context (the palette pass), and to the screen's canvas.
// With it the second of those is left out: the 2D canvas goes up to WebGL as it is before the sprites, they are laid
// over it there (Over, below), and the palette pass (gpuQuant.js) follows in the same context. The picture is the same,
// pixel for pixel. Weather is still painted on the 2D canvas over the sprites, so a frame with any goes the usual way
// (Scene.oneGo), unless it is only a flat tint over the whole of it: a hot day's, a gray one's.
// (Nor with people on a finer pixel grid than the ground's, pixelFine.js, which only tools ask for.)
//
// How the browser's canvas rounds as it lays one picture over another differs from device to device, by a shade in 255,
// and a shade is enough for the palette pass to pick another color. So it is looked up, not worked out: two tables, drawn
// once by the browser's own canvas (overTable, tintTable). So are the picture's last column's, where the page is not a whole
// number of art pixels wide: the canvas is clipped to the page, so only part of what is drawn there takes (edgeTable).
import { GpuQuant } from './gpuQuant.js';
import { COPY_TEST } from './copyTest.js';

/** whether it's asked for (the two tests each change what is copied: not both) */
export const ONE_GL = !COPY_TEST && /[?&]onegl=1\b/.test(typeof location !== 'undefined' ? location.search : '');

const VS = '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}';
// the art canvas (its rows top down, as they stay) with the sprites (premultiplied, bottom up, only in the box drawn on) over
// it, then the tint, looked up; nothing of either past row clip, which the page covers (Scene.hideClip)
const FS = `#version 300 es
precision highp float;precision highp int;
uniform sampler2D art;uniform sampler2D lay;uniform sampler2D tint;uniform sampler2D under;
uniform sampler2D edge;uniform bool part;
uniform ivec4 box;uniform int rows;uniform int clip;uniform bool hot;out vec4 fc;
ivec3 of(vec3 c){return ivec3(c*255.0+0.5);}
void main(){
  ivec2 q=ivec2(gl_FragCoord.xy);
  vec3 c=texelFetch(art,q,0).rgb;
  if(q.y<clip){
    if(q.x>=box.x&&q.x<box.z&&q.y>=box.y&&q.y<box.w){
      vec4 l=texelFetch(lay,ivec2(q.x,rows-1-q.y),0);
      ivec3 i=of(c);int a=int(l.a*255.0+0.5);
      vec3 o=min(l.rgb+vec3(texelFetch(under,ivec2(i.r,a),0).r,texelFetch(under,ivec2(i.g,a),0).g,texelFetch(under,ivec2(i.b,a),0).b),1.0);
      if(part&&q.x==textureSize(art,0).x-1){ivec3 j=of(o);o=vec3(texelFetch(edge,ivec2(i.r,j.r),0).r,texelFetch(edge,ivec2(i.g,j.g),0).g,texelFetch(edge,ivec2(i.b,j.b),0).b);}
      c=o;
    }
    if(hot){
      ivec3 i=of(c);int k=part&&q.x==textureSize(art,0).x-1?255:0;
      c=vec3(texelFetch(tint,ivec2(i.r,k),0).r,texelFetch(tint,ivec2(i.g,k),0).g,texelFetch(tint,ivec2(i.b,k),0).b);
    }
  }
  fc=vec4(c,1.0);
}`;

/** a canvas of shades 0 to 255 across, 256 rows (that big, it is drawn on the GPU where the art canvas is), each pixel's
 * shade and opacity as f has them @param {(x: number, y: number) => [number, number]} f */
function shades(f) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')), im = x.createImageData(256, 256);
  for (let i = 0; i < 65536; i++) { const [v, a] = f(i & 255, i >> 8), o = i * 4; im.data[o] = v; im.data[o + 1] = v; im.data[o + 2] = v; im.data[o + 3] = a; }
  x.putImageData(im, 0, 0);
  return { c, x };
}
/** what is left of each shade (across) under something of each opacity (down): black that see-through laid over them */
function overTable() {
  const S = shades((v) => [v, 255]), over = shades((_, a) => [0, a]);
  S.x.imageSmoothingEnabled = false; S.x.drawImage(over.c, 0, 0);
  return S.c;
}
/** column i of x with only the part w of it open to be drawn on, as the last column of the art canvas is, and draw's work done
 * @param {CanvasRenderingContext2D} x @param {number} i @param {number} w @param {() => void} draw */
function sliver(x, i, w, draw) { x.save(); x.beginPath(); x.rect(i, 0, w, 256); x.clip(); draw(); x.restore(); }
/** each shade (across) with the colors cols painted over it; in the lower half as the last column has it, w of it on the page
 * @param {number} w @param {string[]} cols */
function tintTable(w, cols) {
  const S = shades((v) => [v, 255]), x = S.x;
  for (const col of cols) {
    x.fillStyle = col; x.fillRect(0, 0, 256, 128);
    // (clipped to the page, and itself only as wide as the page)
    if (w > 0) for (let i = 0; i < 256; i++) sliver(x, i, w, () => x.fillRect(i, 128, w, 128));
  }
  return S.c;
}
/** each shade (across) with each other (down) laid over it in the last column, w of it on the page @param {number} w */
function edgeTable(w) {
  const S = shades((v) => [v, 255]), on = shades((_, y) => [y, 255]), x = S.x;
  x.imageSmoothingEnabled = false;
  if (w > 0) for (let i = 0; i < 256; i++) sliver(x, i, w, () => x.drawImage(on.c, i, 0, 1, 256, i, 0, 1, 256));
  return S.c;
}

export class OneGL {
  /** @param {import('./chaseGL.js').GroundGL} g @param {GpuQuant} from the palette pass whose table it uses */
  constructor(g, from) {
    const gl = (this.gl = g.gl);
    this.g = g; this.from = from;
    this.gq = new GpuQuant(from.q, { gl, canvas: g.cv, from });
    /** a frame's sprites are in this.lay, not on the 2D canvas: show() is owed */ this.owed = false;
    /** where in it, canvas pixels: x0, y0, x1, y1 */ this.box = new Int32Array(4);
    /** some weather is flat over it */ this.hot = false; /** its colors, as the table has them */ this.cols = ''; /** the row the page covers the picture from */ this.clip = 0;
    this.w = 0; this.h = 0;
    const tex = () => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.lay = tex(); this.all = tex();
    this.under = tex(); this.tint = tex(); this.edge = tex();
    this.table(this.under, overTable());
    /** how much of the last column is on the page (0: all of it), as the tables have it */ this.part = -1;
    this.fbo = gl.createFramebuffer();
    const pr = (this.pr = /** @type {WebGLProgram} */ (gl.createProgram()));
    gl.attachShader(pr, this.gq.sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, this.gq.sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(pr, 0, 'p'); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) ?? 'over link');
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.gq.buf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    gl.useProgram(pr);
    const at = (/** @type {string} */ k) => gl.getUniformLocation(pr, k);
    ['art', 'lay', 'tint', 'under', 'edge'].forEach((k, i) => gl.uniform1i(at(k), i));
    this.u = { box: at('box'), rows: at('rows'), clip: at('clip'), hot: at('hot'), part: at('part') };
  }
  /** a table up to its texture @param {WebGLTexture | null} t @param {HTMLCanvasElement} c */
  table(t, c) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); // (as the sprites' uploads have it)
  }
  /** the tables that go by how much of the last column of art pixels is on the page (0: all of it), and by the flat colors
   * the weather lays over the picture: made again when either is another @param {number} w @param {string[]} cols */
  tables(w, cols) {
    const key = cols.join(), wide = this.part !== w;
    if (wide) { this.part = w; this.table(this.edge, edgeTable(w)); }
    this.hot = cols.length > 0;
    if (this.hot && (wide || key !== this.cols)) this.table(this.tint, tintTable(w, cols));
    if (this.hot || wide) this.cols = key;
  }
  /** its two pictures as big as the art canvas @param {number} w @param {number} h */
  size(w, h) {
    if (this.w === w && this.h === h) return;
    const gl = this.gl;
    this.w = w; this.h = h;
    for (const t of [this.lay, this.all]) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.all, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** the sprites just drawn kept (GroundGL.flush, in place of their copy onto the 2D canvas): the box of them, canvas pixels
   * @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 */
  keep(x0, y0, x1, y1) {
    const gl = this.gl, ph = this.g.cv.height;
    this.size(this.g.cv.width, ph);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.lay);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x0, ph - y1, x0, ph - y1, x1 - x0, y1 - y0);
    const B = this.box; B[0] = x0; B[1] = y0; B[2] = x1; B[3] = y1;
  }
  /** the 2D canvas, the sprites over it, the palette pass: left on g.cv @param {HTMLCanvasElement} art */
  show(art) {
    const gl = this.gl, q = this.gq, W = art.width, H = art.height, B = this.box;
    this.owed = false;
    this.size(W, H);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true);
    // (all of the canvas's own picture is drawn over now: a phone's GPU needn't keep it, nor the depths)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR, gl.DEPTH]);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    q.sendArt(art);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); // (as the sprites' uploads have it)
    let t = q.artTex;
    if ((B[2] > B[0] && B[3] > B[1]) || this.hot) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, W, H);
      gl.useProgram(this.pr); gl.bindVertexArray(this.vao);
      gl.uniform4iv(this.u.box, B); gl.uniform1i(this.u.rows, H); gl.uniform1i(this.u.clip, this.clip); gl.uniform1i(this.u.hot, this.hot ? 1 : 0); gl.uniform1i(this.u.part, this.part > 0 ? 1 : 0);
      [q.artTex, this.lay, this.tint, this.under, this.edge].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      t = this.all;
    }
    gl.bindVertexArray(q.vao); q.plain(t, W, H); gl.bindVertexArray(null);
    B.fill(0);
  }
}
