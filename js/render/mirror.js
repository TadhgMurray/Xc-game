// What surfaces do with the light (chaseGL.js FS): water, puddles and wet roads that mirror the sky, the trees, what is
// built and the runners, and a shine of its own for each: wet asphalt, metal, glass, stone, dry grass, mud. By code, no photographs.
//
// The mirror is a picture half the size of the ground's (its pixels two of the scene's art pixels), drawn only in a frame that has
// water or a wet road in it: the land, the trees and what is built turned upside down about the water's level. Each pixel of water
// looks itself up in it. Its level is one for the whole frame; a surface a little higher or lower looks as much further
// along (right where a thing meets the surface, which is where a wrong one shows). The runners and fans are put in a second
// one from the very sprites already on the card, once a frame, each turned about the ground it stands on: seen in the next.

import { clamp } from '../util.js';

/** how much a face shines, as its normal's length (its direction is all the light needs): plain, metal, glass */
export const PLAIN = 1, METAL = 2, GLASS = 3;

/** FS's uniforms and functions. uMir: how much it mirrors (0: no picture), the mirror's level, the lens in pixels, how wet it is;
 * uMat: what is drawn (0 ground, 1 water, 2 road, 3 built), the sun's strength, the clock */
export const SHINE = `
uniform vec4 uMir; uniform vec4 uMat; uniform vec3 uSkyT; uniform vec2 uRot2; uniform vec3 uCam; uniform vec2 uSize; uniform sampler2D tM; uniform sampler2D tR;
vec3 skyAt(float up) { return mix(uSky, uSkyT, clamp(up * 2.2, 0.0, 1.0)); }
float who = 0.0; // (whether the last looked at was a runner)
// what is seen in a surface here, by dx, dy pixels off
vec3 seenIn(vec2 off, float up, float clear) {
  vec3 s = skyAt(up);
  if (uMir.x <= 0.0) return s;
  vec2 q = (gl_FragCoord.xy + off + vec2(0.0, 2.0 * (uMir.y - vP.z) * uMir.z / vD)) / uSize;
  vec4 m = texture(tM, q), r = texture(tR, (gl_FragCoord.xy + off) / uSize);
  s = mix(s, m.rgb, m.a * clear * smoothstep(0.0, 0.03, q.y));
  float k = sqrt(clear); who = r.a;
  return s * (1.0 - r.a * k) + r.rgb * k;
}
float steps(float x, float n) { return floor(x * n + h2(floor(vP.xy * 7.0)) * 0.9) / n; }
// water: ripples, a row at a time, less far off
vec3 waterOf(vec3 c, vec3 V, float graze, float wet, float sun) {
  float t = uMat.z, a = 26.0 / (vD + 14.0);
  float r0 = vn(vec2(vP.x * 0.5 + t * 0.5, vP.y * 0.5 - t * 0.35)) - 0.5, r1 = vn(vP.xy * 1.9 + vec2(-t * 0.8, t * 0.6)) - 0.5;
  vec2 off = vec2(r0 * 4.0 + r1 * 2.5, r1 * 2.5) * min(a, 1.0) * (1.0 + wet);
  // (far off its ripples, too small to draw, tip toward the lens and show the sky higher up: less of the far bank, and paler)
  float F = 0.2 + 0.52 * pow(graze, 2.0), calm = mix(0.35, 0.9, exp(-vD / 70.0));
  vec3 q = seenIn(off, V.z + 0.12, calm);
  c = mix(c * vec3(0.72, 0.8, 0.88), q * vec3(0.84, 0.93, 1.0), F);
  c = mix(c, uSky, 0.22 * step(0.8, vn(vec2(dot(vP.xy, vec2(uRot2.y, -uRot2.x)) * 0.22, dot(vP.xy, uRot2) * 1.3 + t * 0.4))) * smoothstep(6.0, 30.0, vD) * smoothstep(260.0, 120.0, vD));
  vec3 h = normalize(V + uSun + vec3(r0, r1, 0.0) * 0.35);
  float g = pow(max(h.z, 0.0), 160.0) * sun;
  return g > 0.45 ? mix(c, vec3(1.0, 0.96, 0.84), 0.75) : c;
}
// what is built: metal (len 2), glass (3), and the wet tops of the rest
vec3 builtOf(vec3 c, vec3 V, vec3 n, float len, float graze, float wet, float sun) {
  vec3 H = normalize(V + uSun);
  if (len < 1.5) return wet > 0.0 && n.z > 0.5 ? mix(c * (1.0 - 0.16 * wet), uSky, 0.22 * wet * pow(graze, 3.0)) : c;
  vec3 R = reflect(-V, n);
  float s = max(dot(n, H), 0.0), F = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 3.0);
  if (len > 2.5) return mix(c, skyAt(max(R.z, 0.0)), steps(0.3 + 0.45 * F, 5.0)) + vec3(1.0, 0.95, 0.8) * step(0.5, pow(s, 60.0) * sun) * 0.5;
  return mix(c, skyAt(max(R.z, 0.0)), 0.12 + 0.3 * F) + vec3(1.0, 0.95, 0.82) * steps(pow(s, 14.0) * sun, 4.0) * 0.4;
}
// ground and roads in the wet
vec3 wetOf(vec3 c, vec4 w, vec3 V, vec3 n, float graze, float wet) {
  float hard = uMat.x == 2.0 ? 1.0 : w.w, soil = w.y + w.z;
  float pool = vn(vP.xy * 0.33 + 9.0) * 0.7 + vn(vP.xy * 1.1) * 0.3; // (where it stands)
  float lies = smoothstep(0.5, 0.62, pool) * hard + smoothstep(0.66 - 0.1 * wet, 0.7 - 0.1 * wet, pool) * soil * (1.0 - hard);
  lies *= smoothstep(0.94, 0.985, n.z);
  float red = smoothstep(0.15, 0.4, max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))) * hard; // (a red track stays red between its puddles)
  c *= 1.0 - wet * (hard * (0.32 - 0.24 * red) + soil * 0.24 + w.x * 0.08);
  float F = wet * (hard * (0.26 + 0.34 * pow(graze, 2.0)) * (1.0 - lies) * (1.0 - 0.85 * red) + lies * (0.42 + 0.42 * pow(graze, 2.0)));
  if (F > 0.01) {
    float j = h2(floor(vP.xy * 5.0)) - 0.5;
    vec3 q = seenIn(vec2(j * 2.0, j * 7.0 * min(1.0, 14.0 / vD)) * (1.0 - lies * 0.85), V.z + 0.05, mix(0.2, 0.5, lies));
    c = mix(c, q, min(F + who * 0.22 * wet, 0.85));
  }
  return c;
}
// (each behind its own if, not a return: a card may do what comes after a return all the same. Dry ground and dry walls: nothing)
vec3 shine(vec3 c, vec4 w, vec3 N) {
  float len2 = dot(N, N), wet = uMir.w;
  if (uMat.x == 1.0 || wet > 0.0 || (uMat.x == 3.0 && len2 > 2.25)) {
    vec3 V = normalize(uCam - vP), n = normalize(N); float graze = 1.0 - clamp(V.z, 0.0, 1.0);
    if (uMat.x == 1.0) c = waterOf(c, V, graze, wet, uMat.y);
    else if (uMat.x == 3.0) c = builtOf(c, V, n, sqrt(len2), graze, wet, uMat.y);
    else if (wet > 0.0) c = wetOf(c, w, V, n, graze, wet);
  }
  return c;
}
`;

const VS_M = (/** @type {string} */ A, /** @type {string} */ B) => `#version 300 es
precision highp float;
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aC; layout(location = 2) in vec4 aW; layout(location = 3) in vec3 aN;
uniform vec3 uCam; uniform vec4 uRot; uniform vec4 uLens; uniform vec2 uSize; uniform vec3 uSky; uniform vec4 uFog; uniform vec3 uSun; uniform float uZ; uniform float uLeaf;
out vec3 vC; out float vH;
void main() {
  vH = aP.z - uZ;
  vec3 d = vec3(aP.xy, 2.0 * uZ - aP.z) - uCam;
  float fwd = d.x * uRot.x + d.y * uRot.y, c0 = d.x * uRot.y - d.y * uRot.x, c1 = fwd * uRot.w + d.z * uRot.z, c2 = fwd * uRot.z - d.z * uRot.w;
  float kx = 2.0 * uLens.w / uSize.x, ky = 2.0 * uLens.w / uSize.y;
  gl_Position = vec4((uLens.x * kx - 1.0) * c2 + uLens.z * kx * c0, (1.0 - uLens.y * ky) * c2 + uLens.z * ky * c1, c2 * ${A} - ${B}, c2);
  float l = dot(normalize(aN), uSun);
  vec3 c;
  if (uLeaf > 0.5 && aW.y > 0.5) { l += (aW.z - 0.5) * 0.5; c = l > 0.55 ? aC * 1.24 : l > 0.1 ? aC * 1.02 : l > -0.3 ? aC * 0.82 : aC * vec3(0.62, 0.66, 0.7); }
  else c = aC * (1.0 + clamp((l - uSun.z) * 0.9, -0.14, 0.14));
  vC = mix(c, uSky, clamp(c2 / uFog.x, 0.0, 1.0) * uFog.y);
}`;
const FS_M = `#version 300 es
precision mediump float;
in vec3 vC; in float vH;
out vec4 o;
void main() { if (vH < 0.0) discard; o = vec4(vC, 1.0); }`;
const ROWS = 24, EVERY = 3; // (how far under the lens the ground is, every 3 m from it)

/** @typedef {import('./chaseGL.js').GroundGL} GroundGL */
export class Mirror {
  /** @param {GroundGL} g @param {string} A @param {string} B the depth's two numbers (chaseGL.js) @param {string} SVS @param {string} SFS the sprites' program */
  constructor(g, A, B, SVS, SFS) {
    const gl = g.gl;
    this.g = g; this.w = 0; this.h = 0;
    this.p = g.linked(g.link(VS_M(A, B), FS_M));
    /** @type {Record<string, WebGLUniformLocation | null>} */ this.u = {};
    for (const k of ['uCam', 'uRot', 'uLens', 'uSize', 'uSky', 'uFog', 'uSun', 'uZ', 'uLeaf']) this.u[k] = gl.getUniformLocation(this.p, k);
    // (the sprites' own, each corner turned about its ground's row)
    const vs = SVS.replace('void main() {', `uniform float uRow[${ROWS}]; uniform vec4 uL;\nvoid main() {\n  float d = 1.0 / aZA.x, k = clamp(d / ${EVERY}.0, 0.0, ${ROWS - 1}.0); int i = int(k);\n  float z = mix(uRow[i], uRow[min(i + 1, ${ROWS - 1})], k - float(i)), y = 2.0 * (uL.x - uL.y * ((d + z * uL.w) / uL.z * uL.w + z * uL.z) / d) - aXY.y;`)
      .replace('aXY.y / uSize.y', 'y / uSize.y');
    this.s = g.linked(g.link(vs, SFS, (p) => ['aXY', 'aZA', 'aC', 'aI'].forEach((n) => gl.bindAttribLocation(p, gl.getAttribLocation(/** @type {WebGLProgram} */ (g.sprog), n), n))));
    /** @type {Record<string, WebGLUniformLocation | null>} */ this.su = {};
    for (const k of ['uSize', 't', 'uB', 'uAtlas', 'tS', 'uRow', 'uL']) this.su[k] = gl.getUniformLocation(this.s, k);
    this.row = new Float32Array(ROWS);
    /** this frame's: whether anything mirrors, its level, and whether it is a wet road's */ this.on = false; this.a0 = 0; this.a1 = 0; /** frames since anything mirrored: the scenery's turn and the runners' */ this.turn = 0; this.z = 0; this.road = false;
    /** the runners' picture's: drawn for this frame's ground yet; anything in it */ this.fresh = true; this.any = false;
    /** @type {{ f: WebGLFramebuffer, t: WebGLTexture, d: WebGLRenderbuffer }[]} */ this.F = [];
  }
  size(/** @type {number} */ W, /** @type {number} */ H) {
    const w = Math.max(1, W >> 1), h = Math.max(1, H >> 1), gl = this.g.gl;
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    for (const o of this.F) { gl.deleteFramebuffer(o.f); gl.deleteTexture(o.t); gl.deleteRenderbuffer(o.d); }
    this.F = [0, 1].map(() => {
      const t = /** @type {WebGLTexture} */ (gl.createTexture()), f = /** @type {WebGLFramebuffer} */ (gl.createFramebuffer()), d = /** @type {WebGLRenderbuffer} */ (gl.createRenderbuffer());
      gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      return { f, t, d };
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** Is there anything that mirrors in this frame, and at what level? @param {number} wet @param {(x: number, y: number) => number} hz the ground */
  look(wet, hz) {
    const g = this.g, v = g.v, cam = v.cam;
    let W = 0, Z = 0;
    this.a0 = Infinity; this.a1 = -Infinity;
    for (const m of g.meshes) if (m.mat === 1) {
      const Q = (m.at ??= pointsOf(m.V ?? new Float32Array(0))), kx = v.cx / v.F;
      m.V = undefined;
      for (let i = 0; i < Q.length; i += 3) { // (in front of the lens, not off to a side, and under it)
        const x = Q[i] - cam.x, y = Q[i + 1] - cam.y, f = x * v.cy_ + y * v.sy_;
        if (f < 1 || f > 300 || Q[i + 2] > cam.z || Math.abs(x * v.sy_ - y * v.cy_) > f * kx + 6) continue;
        const k = 1 / (f * f);
        W += k; Z += k * Q[i + 2];
        const a = (x * v.sy_ - y * v.cy_) / f, e = 9 / f;
        if (a - e < this.a0) this.a0 = a - e;
        if (a + e > this.a1) this.a1 = a + e;
      }
    }
    this.road = !W && wet > 0.12; this.on = W > 0 || this.road;
    if (this.road) { this.a0 = -Infinity; this.a1 = Infinity; }
    if (!this.on) { this.turn = 0; return; }
    this.turn++;
    this.z = W ? Z / W : hz(cam.x + v.cy_ * 14, cam.y + v.sy_ * 14);
    for (let k = 0; k < ROWS; k++) {
      this.row[k] = (this.road ? hz(cam.x + v.cy_ * k * EVERY, cam.y + v.sy_ * k * EVERY) : this.z) - cam.z;
    }
  }
  /** does a piece's box stand anywhere in the water's direction? @param {Float32Array} P @param {number} i */
  beyond(P, i) {
    const v = this.g.v, cam = v.cam;
    let l = true, r = true;
    for (let k = 0; k < 4; k++) {
      const x = P[i + (k & 1 ? 5 : 2)] - cam.x, y = P[i + (k & 2 ? 6 : 3)] - cam.y, f = x * v.cy_ + y * v.sy_, a = x * v.sy_ - y * v.cy_;
      if (f < 1) return true;
      if (a > this.a0 * f) l = false;
      if (a < this.a1 * f) r = false;
    }
    return !l && !r;
  }
  /** the land, trees and built things upside down @param {(U: Record<string, WebGLUniformLocation | null>) => void} common */
  draw(common) {
    this.fresh = true;
    if (this.turn > 2 && !(this.turn & 1)) return; // (the runners' turn: never both in a frame, but in the first)
    const g = this.g, gl = g.gl, cam = g.v.cam;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.F[0].f); gl.viewport(0, 0, this.w, this.h);
    gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.p); common(this.u); gl.uniform1f(this.u.uZ, this.z);
    gl.disable(gl.CULL_FACE);
    for (const m of g.meshes) {
      if (m.lines || m.wire || m.beams || m.lod === 1 || m.mat === 1 || (m.bias[0] > 0 && !m.grid)) continue;
      const far = m.lace ? 380 : m.grid ? 500 : 420;
      gl.uniform1f(this.u.uLeaf, m.lace ? 1 : 0);
      gl.bindVertexArray(m.vao);
      if (m.grid) { const ix = m.grid.ix; if (ix) for (let k = 0; k < ix.nGroups; k += 4) gl.drawElements(gl.TRIANGLES, ix.groups[k + 1], gl.UNSIGNED_INT, ix.groups[k] * 4); continue; }
      const P = m.parts;
      let a = -1, n = 0;
      for (let i = 0; i < P.length; i += 8) {
        if (P[i + 7] < this.z || !g.seen(P, i) || !this.beyond(P, i)) continue;
        const x = Math.max(P[i + 2] - cam.x, 0, cam.x - P[i + 5]), y = Math.max(P[i + 3] - cam.y, 0, cam.y - P[i + 6]);
        if (x * x + y * y > far * far) continue;
        if (a >= 0 && a + n === P[i]) { n += P[i + 1]; continue; }
        if (n) gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, a * 4);
        a = P[i]; n = P[i + 1];
      }
      if (n) gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, a * 4);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, g.cv.width, g.cv.height);
  }
  /** nothing of the runners in it, if there was */
  wipe() {
    if (!this.any) return;
    const gl = this.g.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.F[1].f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.any = false;
  }
  /** this flush's sprites, their buffer and rows up and bound (GroundGL.flush), once more and upside down
   * @param {number} W @param {number} H @param {[WebGLTexture, number, number][]} runs @param {{ uB: number, uAtlas: [number, number, number, number], tS: number }} o */
  sprites(W, H, runs, o) {
    if (!this.on || (this.turn > 2 && this.turn & 1)) return;
    const gl = this.g.gl, u = this.su, dpr = W / (2 * this.g.v.cx || W);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.F[1].f); gl.viewport(0, 0, this.w, this.h);
    if (this.fresh) { gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); this.fresh = false; }
    gl.useProgram(this.s);
    gl.uniform2f(u.uSize, W, H); gl.uniform1i(u.t, 0); gl.uniform1f(u.uB, o.uB); gl.uniform4f(u.uAtlas, ...o.uAtlas); gl.uniform1i(u.tS, o.tS);
    gl.uniform1fv(u.uRow, this.row); gl.uniform4f(u.uL, this.g.v.cyS * dpr, this.g.v.F * dpr, this.g.v.cp_, this.g.v.sp_);
    for (const [t, f, n] of runs) { gl.bindTexture(gl.TEXTURE_2D, t); gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_INT, f * 24); }
    this.any = true;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
  }
}
/** water's corners, one in each 10 m square @param {Float32Array} V @returns {Float32Array} x, y, z each */
function pointsOf(V) {
  const seen = new Set(), out = [];
  for (let i = 0; i < V.length; i += 13) { const k = Math.floor(V[i] / 10) * 65536 + Math.floor(V[i + 1] / 10); if (!seen.has(k)) { seen.add(k); out.push(V[i], V[i + 1], V[i + 2]); } }
  return Float32Array.from(out);
}
/** how strong the sun is, 0 to 1, under a sky so dark, foggy and rainy (weather.js state) @param {{ dark: number, fog: number, rain: number } | undefined} w @param {string} still the course's own usual weather */
export const sunOf = (w, still) => (w ? clamp(1 - w.dark / 0.15, 0, 1) * clamp(1 - w.fog * 1.5, 0, 1) * clamp(1 - w.rain * 8, 0, 1) : Number(!/rain|drizzle|fog|overcast/.test(still)));
