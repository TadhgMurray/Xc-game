// How long the GPU took over each frame's 3D picture and palette pass, where the browser says (EXT_disjoint_timer_query_webgl2:
// Chrome on most computers, few phones). Asked for only while the FPS counter is on; an answer is looked for each frame and
// never waited on, and is a few frames old when it comes. The 2D canvas's own copies aren't in it: no browser times those.

/** questions waiting on an answer, a context: with all of them out, a frame goes untimed */
const OUT = 8;

class Ctx {
  /** @param {WebGL2RenderingContext} gl @param {Float32Array} col where the answers go */
  constructor(gl, col) {
    this.gl = gl; this.col = col;
    const real = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    this.ext = real ? gl.getExtension('EXT_disjoint_timer_query_webgl2') : null;
    /** @type {WebGLQuery[]} */
    this.q = this.ext ? Array.from({ length: OUT }, () => /** @type {WebGLQuery} */ (gl.createQuery())) : [];
    /** the frame each was asked in */ this.row = new Float64Array(OUT);
    this.head = 0; this.tail = 0; this.on = false;
  }
}

export class GpuTimer {
  /** @param {{ n: number, gpu3: Float32Array, gpuP: Float32Array }} log */
  constructor(log) {
    this.log = log;
    /** @type {Ctx | null} */ this.a = null; /** @type {Ctx | null} */ this.b = null;
    /** @type {import('./speedLog.js').Seen | null} the one being timed */ this.scene = null;
  }
  /** before a frame is drawn @param {import('./speedLog.js').Seen} scene */
  begin(scene) {
    const g = scene.chase?.glv, p = scene.gq;
    this.scene = scene;
    this.a = this.of(this.a, g && !g.lost ? g.gl : null, this.log.gpu3);
    this.b = this.of(this.b, p && !p.lost ? /** @type {WebGL2RenderingContext} */ (p.gl) : null, this.log.gpuP);
    this.ask(this.a); this.ask(this.b);
  }
  /** after it */
  end() {
    // (the palette pass done in the 3D picture's context, oneGL.js: it's in that time, and this one's is of nothing)
    if (this.b?.on && this.scene?.oneWay === 'one') this.b.row[this.b.head % OUT] = -Infinity;
    this.close(this.a); this.close(this.b);
  }
  dispose() { this.a = null; this.b = null; this.scene = null; }
  /** the context timed: made again when the view's is @param {Ctx | null} c @param {WebGL2RenderingContext | null} gl @param {Float32Array} col */
  of(c, gl, col) { return !gl ? null : c?.gl === gl ? c : new Ctx(gl, col); }
  /** @param {Ctx | null} c */
  ask(c) {
    if (!c?.ext) return;
    this.read(c);
    if (c.head - c.tail >= OUT) return;
    const k = c.head % OUT;
    c.gl.beginQuery(c.ext.TIME_ELAPSED_EXT, c.q[k]); c.row[k] = this.log.n; c.on = true;
  }
  /** @param {Ctx | null} c */
  close(c) { if (c?.on) { c.gl.endQuery(c.ext.TIME_ELAPSED_EXT); c.on = false; c.head++; } }
  /** the answers that have come @param {Ctx} c */
  read(c) {
    const { gl, ext, col } = c;
    if (c.head === c.tail) return;
    const bad = gl.getParameter(ext.GPU_DISJOINT_EXT); // (the GPU's clock changed pace: none of those out can be trusted)
    while (c.tail < c.head) {
      const k = c.tail % OUT, q = c.q[k];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return;
      const ns = gl.getQueryParameter(q, gl.QUERY_RESULT);
      if (!bad && this.log.n - c.row[k] < col.length - 1) col[c.row[k] % col.length] = ns / 1e6;
      c.tail++;
    }
  }
}
