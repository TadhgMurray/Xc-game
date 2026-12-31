// The behind view's ground in 3D (WebGL 2, with a depth buffer): the land and the whole course as meshes built once
// for the race, drawn each frame from the camera. Nearer ground hides farther ground pixel by pixel, so the
// stretches of course where they cross, a hill in front of the course and the land around it all show as they would
// in the world: no strips sorted far to near, no clipping at crest lines, nothing that comes or goes as the camera
// moves. The things that stand on the ground (trees, runners, props) are still drawn on the 2D canvas over it, each
// hidden where the ground in front of it rises over it (occluder below).
//
// Everything stands on the one ground (ground.js): the course's surface is the ground's, the land beyond the
// ground's own grid is the venue's land (aerialTerrain.js) where it has one, and past that the edge of the grid
// carried on out to the haze.

import { oneSteps } from './oneTrail.js';
import { FadeTrees } from './fadeTrees.js';
import { flyWay, flySight } from './flyCam.js';
import { GrassGL } from './grassGL.js';
import { FarFansGL } from './farFans.js';
import { ALL0, ALL1, ROWS, SPR, corner } from './spriteCorner.js';
import { clamp, hexInt, mix, shade } from '../util.js';
import { rnd as H1 } from './pixelGround.js';
import { groundZ, gridZ, meshZ, drive } from './ground.js';
import { terrainZ } from './aerialTerrain.js';
import { GROUND_COL } from './aerialWorld.js';
import { TP, makeTiles } from './chaseBaked.js';
import { LIGHT, SET, WOOD, GRAIN } from './look.js';
import { treeOf } from './treeKinds.js';
import { cached } from './bakeCache.js';
import { ONE_COPY } from './copyTest.js';
import { ROPE, inF } from './chaseProps.js';
import { roofsOf, sheltered } from './snow.js';
import { mtsacTrails, coursePaint } from './mtsacProps.js';
import { PTS } from './ropes.js';
import { SCRAPS } from '../data/roadScraps.js';
import { bareAt, groundOf, laidAsphalt, onGround, railOut, roadPaint, shouldersOf, trackAt, trackColor, trackMarks, trackPieces, tracksOf } from './xcTracks.js';
import { lidarOf, treeNo } from './lidar.js';
import { WOOD_NEAR, WoodHide } from './woodHide.js';
import { AH, AW } from './brushArt.js';
import { artReady, artSoon } from './brushAhead.js';
import { BV, setDown, treesFlat } from './undergrowth.js';
import { Traffic, BOX, ROAD } from './chaseRoads.js';
import { TROD } from './wetGround.js';
import { WATER_STEPS, waterOf } from './skyFill.js';
import { joined, meshOf, meshOfSteps, triangles } from './solids.js';
import { LastLand, POROUS, WET_UNIFORMS, soaked, wetness, wetShader } from './wetGround.js';
import { drapeSteps, liftBy, wayOf } from './drape.js';
import { besidePath, mappedGround, mappedLines, onMapped } from './mapped.js';
import { gridLodPick, GridIndex } from './groundLod.js';
import { GroundHide, sideOf } from './groundHide.js';
import { letGo } from './corners.js';
import { job, wait, WAIT, workerOn } from './buildPool.js';
import { PixelImage } from './pixelImage.js';
import { bytesOf } from './pixelStore.js';
import { drawnAs } from '../sim/track.js';
export { PixelImage };

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./ground.js').Ground} Ground */

/** how far off (m) a square of land's trees are drawn grown in full, rather than as their crowns' shapes */
const TREE_NEAR = 100;
/** how far off a surface's painted lines are drawn, m: till they are too thin to see (uThin fades them into it) */ const LINES = 900;
const NEAR = 0.35, FAR = 9000, OUT = 6000; // the lens's near and far planes; how far the land is carried past its grid
/** how far (pixels of the picture) the land drawn coarse far off may stray from the full grid's (groundLod.js) */
const LOD_TOL = 2.4;
/** how much of the sprites' atlas (its rows) is kept free for a frame's new sprites (GroundGL.atlasAhead) */
const ATLAS_AHEAD = 384;
/** the shapes a frame's sprites have room for from the start */ const ROOM = 8192;
/** bytes sent up to the GPU a step (GroundGL.fill): a big buffer all at once was a long freeze of its own */
const UPLOAD = 1 << 20;
/** and of the venue's photograph, a band of its rows at a time (GroundGL.photoOf) */
const PHOTO_UP = 4 << 20;
/** how far off (m) a tree's crown has no gaps in it at all (the shader's lace: from 145 m), so its far sides never show */
const SOLID = 145;
/** @type {Record<string, string>} */
const SURF = { paved: '#8e8e88', gravel: '#a39a8a', sand: '#d8c39a', track: '#b5523b' };
/** how paved.js's ground is laid: its share of layMesh's four textures, and a color of its own @type {Record<string, [number[], string?]>} */
const LAID = { road: [[0, 0, 0, 0], ROAD.asphalt], dirt: [[0, 1, 0, 0]], paved: [[0, 0, 0, 1]], turf: [[0.25, 0, 0, 0], GROUND_COL.lawn ?? '#5d8a38'] };

/** @type {Map<string, [number, number, number]>} */ const RGB = new Map();
const WHITE = [1, 1, 1];
/** rgb(), each color worked out once @param {string} hex */
const rgbOf = (hex) => { let c = RGB.get(hex); if (!c) { c = rgb(hex); if (RGB.size > 4096) RGB.clear(); RGB.set(hex, c); } return c; };

/** whether the 3D ground is wanted: not with ?gl=0 */
export function glWanted() {
  try { return new URLSearchParams(globalThis.location?.search ?? '').get('gl') !== '0'; } catch { return true; }
}

/** @param {string} hex @returns {[number, number, number]} */
function rgb(hex) {
  const n = parseInt(hex.slice(1, 7), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export { gridZ, meshZ }; // (ground.js: the worker making the roads (buildJobs.js) needs meshZ without the rest of this)

/**
 * The height of the land as drawn at a world point: the one ground, and the venue's land past it.
 * @param {View} v @returns {(x: number, y: number) => number}
 */
export function landOf(v) {
  const G = /** @type {Ground} */ (v.gnd), T = v.terrain;
  // (the mesh's own triangles, as meshZ has them: straight across each cell between its four corners, the middle of a
  // cell on a bending slope was a few centimeters off the triangles drawn there)
  if (!T) return (x, y) => meshZ(G, x, y);
  return (x, y) => {
    const e = Math.min(x - G.x0, G.x0 + G.nx * G.C - x, y - G.y0, G.y0 + G.ny * G.C - y);
    return e >= 60 ? meshZ(G, x, y) : terrainZ(T, x, y);
  };
}

/** No land as drawn higher than this (m): the highest corner of the ground and the land past it, and a little for
 * the curve between corners @param {View} v */
export function landHi(v) {
  const G = /** @type {any} */ (v.gnd), T = /** @type {any} */ (v.terrain), was = HI.get(v);
  if (was && was.G === G && was.T === T) return was.hi;
  let hi = -Infinity;
  for (const Z of [G?.Z, T?.Z]) if (Z) for (let k = 0; k < Z.length; k++) if (Z[k] > hi) hi = Z[k];
  hi = hi === -Infinity ? Infinity : hi + 3;
  HI.set(v, { G, T, hi });
  return hi;
}
/** @type {WeakMap<object, { G: any, T: any, hi: number }>} */ const HI = new WeakMap();

/** a worn edge: this far (m) the ground comes in over a road, a path or the course, and it out into the ground */
const EDGE = 0.4;
const Z_A = ((FAR + NEAR) / (FAR - NEAR)).toFixed(8);
const Z_B = ((2 * FAR * NEAR) / (FAR - NEAR)).toFixed(8);
const VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aP;
layout(location = 1) in vec3 aC;
layout(location = 2) in vec4 aW;
layout(location = 3) in vec3 aN;
uniform vec3 uCam; uniform vec4 uRot; uniform vec4 uLens; uniform vec2 uSize; uniform vec2 uBias;
uniform vec4 uThin; // thin lines on a surface (paintMesh): the surface's color, and on (1) or off (0); or beams (2: solids.js)
out vec3 vC; out vec4 vW; out vec2 vT; out float vD; out vec3 vN; out vec3 vP;
#ifdef GONE
uniform vec4 uGone, uGone2; // the numbers of the trees left out (fadeTrees.js)
#endif
void main() {
#ifdef GONE
  if (aW.w > 0.0 && (any(equal(vec4(aW.w), uGone)) || any(equal(vec4(aW.w), uGone2)))) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
#endif
  vec3 P = aP, C = aC, N = aN;
  if (uThin.w > 1.5) {
    // a rail or a bar (aW: this corner from the middle of it, and how far apart those like it stand): under a pixel wide it was
    // drawn or not by chance, a fence in odd pieces. So it's never under one, and bars too close to tell apart go all together
    vec3 e = aP - uCam;
    float px = max(e.x * uRot.x + e.y * uRot.y, 0.5) / (uLens.z * uLens.w), h = length(aW.xyz);
    if (h > 0.0) P += aW.xyz * (aW.w > 0.0 && aW.w < 4.0 * px ? -1.0 : max(0.75 * px / h, 1.0) - 1.0);
  } else if (uThin.w > 0.0) {
    // a line a few centimeters wide (aN: which way its edge is, and half its width) is under a pixel from a couple of
    // dozen meters off, and was drawn as dots, wherever a pixel's middle happened to fall on it: so it's never drawn
    // under a pixel wide, and is as much paler as it is drawn wider, until it's the track's own color
    // (aW: the ground's rise a meter along x and y: on a road falling away from the camera a line looks thinner than on the level)
    vec3 e = aP - uCam;
    float z = max(e.x * uRot.x + e.y * uRot.y, 0.5), f = uLens.z * uLens.w / z;
    float nr = aN.x * uRot.y - aN.y * uRot.x, nf = aN.x * uRot.x + aN.y * uRot.y;
    float r = e.x * uRot.y - e.y * uRot.x, w = aN.z * 2.0, ur = aW.x * uRot.y - aW.y * uRot.x, uf = max(-e.z, 0.3) / z + aW.x * uRot.x + aW.y * uRot.y;
    float px = 1.1 * length(vec2(nf + nr * r / z, nr * uf - nf * ur)) / (f * max(abs(uf + ur * r / z), 0.3 / z)); // (a pixel's width across the line, in meters)
    float s = min(w / px, 1.0);
    P.xy += aN.xy * (clamp(px, w, 1.0) - w) * 0.5;
    C = mix(uThin.rgb, aC, s * smoothstep(0.12, 0.35, s));
    N = vec3(0.0, 0.0, 1.0);
  }
  vec3 d = P - uCam;
  float fwd = d.x * uRot.x + d.y * uRot.y;
  float c0 = d.x * uRot.y - d.y * uRot.x;
  float c1 = fwd * uRot.w + d.z * uRot.z;
  float c2 = fwd * uRot.z - d.z * uRot.w;
  float kx = 2.0 * uLens.w / uSize.x, ky = 2.0 * uLens.w / uSize.y;
  // Hardware perspective depth in VS (no gl_FragDepth in FS -> Early-Z enabled across GPU & SwiftShader).
  float zClip = c2 * ${Z_A} - ${Z_B};
  if (uBias.x > 0.0 || uBias.y > 0.0) {
    float cPos = max(c2, ${NEAR});
    float cb = max(cPos * (1.0 - uBias.x) - uBias.y, ${NEAR});
    zClip -= ${Z_B} * (1.0 / cb - 1.0 / cPos) * max(c2, 0.0);
  }
  gl_Position = vec4((uLens.x * kx - 1.0) * c2 + uLens.z * kx * c0, (1.0 - uLens.y * ky) * c2 + uLens.z * ky * c1,
    zClip, c2);
  vC = C; vW = uThin.w > 0.0 ? vec4(0.0) : aW; vT = P.xy / ${TP.toFixed(1)}; vD = c2; vN = N; vP = P;
}`;
/** VS for the ground: with how deep in the woods' shade each corner is, from its map (undergrowth.js shadeMap; none: uSh.z 0) */
const VS_S = VS.replace('void main() {', `uniform vec4 uSh; uniform highp sampler2D tSh; out float vS;
void main() {
  vS = 0.0;
  float far = distance(aP.xy, uCam.xy); // (far off the brush and the trees stand before it)
  if (uSh.z > 0.0 && far < 150.0) vS = textureLod(tSh, (aP.xy - uSh.xy) * uSh.zw, 0.0).r * smoothstep(150.0, 100.0, far);`);
/** how much of the photograph's color the ground takes, 0 to 1, as FS works it out (own): none where it's dark or blue-green, a tree's
 * shade @param {number[]} q the photograph's color there @param {number} l how light it is against the ground's own color
 * @param {number[]} [c] q in the day's light */
export function photoOwn(q, l, c = q) {
  const step = (/** @type {number} */ u, /** @type {number} */ a, /** @type {number} */ b) => { const k = clamp((u - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const g = Math.max(q[1], 0.01);
  return step(l, 0.4, 0.7) * (1 - (1 - step(q[0] / g, 0.78, 0.84)) * step(q[2] / g, 0.92, 0.97)) *
    (1 - (1 - step(c[0] / Math.max(c[1], 0.01), 0.88, 0.98)) * step(c[2] / Math.max(c[1], 0.01), 0.66, 0.8)) *
    (1 - (1 - step(l, 0.75, 1)) * step(c[2] / Math.max(c[1], 0.01), 0.72, 0.84));
}
// Solid terrain/course/roads/buildings pass: NO discard, NO uLace branch, NO gl_FragDepth -> full Early-Z.
export const FS = `#version 300 es
precision highp float;
in vec3 vC; in vec4 vW; in vec2 vT; in float vD; in vec3 vN; in vec3 vP;
uniform sampler2D t0; uniform sampler2D t1; uniform sampler2D t2; uniform sampler2D t3; uniform sampler2D tP;
uniform vec3 uSky; uniform vec4 uFog; uniform vec3 uSun; uniform vec3 uSnowC;
uniform vec4 uPh; uniform vec4 uPg;
uniform vec4 uUse; // which of the four tiles the pieces drawn have any of anywhere (Mesh.use)
// (the land drawn coarse far off: its color, tiles' weights and slope stored in RGBA8 gA/gB)
uniform vec4 uGrid; uniform vec2 uGridSz; uniform sampler2D gA; uniform sampler2D gB;
in float vS; // (the shade under the trees)
uniform float uWorn; // (what lies on the ground with a worn edge: aN's length is how far in from it, and one: EDGE)
out vec4 o;
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { // (steady: by the place on the ground)
  vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + 1.0), f.x), f.y);
}
#ifdef SNOW
// snow lying (uFog.z: how much of it, 0 to 1): in patches that grow together, on what faces up, less where it is run on (trod)
// (none under a roof: uRf, two each: its middle, which way it is long; half its length and width, its height, how much higher further in)
uniform vec4 uRf[16]; uniform int uRn;
float snowAt(vec3 p, float up, float d, float trod) {
  for (int i = 0; i < uRn; i++) {
    vec4 a = uRf[i * 2], b = uRf[i * 2 + 1];
    vec2 e = p.xy - a.xy, q = b.xy - abs(vec2(dot(e, a.zw), e.y * a.z - e.x * a.w));
    if (p.z < b.z + b.w * q.y) trod = max(trod, 2.0 * smoothstep(-0.3, 0.5, min(q.x, q.y)));
  }
  float q = vn(p.xy * 0.4 + 3.0) * 0.6 + mix(vn(p.xy * 2.1 + 9.0), 0.5, smoothstep(30.0, 80.0, d)) * 0.4, k = uFog.z * 1.15 - trod;
  return smoothstep(0.42, 0.7, up) * smoothstep(q - 0.1, q + 0.08, k);
}
#endif
void main() {
  float al = 1.0, ed = vN.z - 1.0;
  if (uWorn > 0.0 && ed < ${(2 * EDGE).toFixed(2)}) {
    float n0 = vn(vP.xy * 0.8), n1 = mix(vn(vP.xy * 2.9 + 17.0), 0.5, smoothstep(40.0, 90.0, vD)), n2 = mix(vn(vP.xy * 11.0 + 5.0), 0.5, smoothstep(14.0, 36.0, vD));
    al = smoothstep(-0.05, 0.16, ed - ${(2 * EDGE).toFixed(2)} * (n0 * 0.4 + n1 * 0.33 + n2 * 0.27) * 1.0);
    if (al <= 0.0) { o = vec4(0.0); return; }
  }
  vec3 gC = vC; vec4 gW = vW; vec3 gN = vN;
  if (uGrid.w > 0.0) { // (coarse ground block: native 8-bit bilinear lookup into RGBA8 gA/gB)
    vec2 uvG = (clamp((vP.xy - uGrid.xy) * uGrid.z, vec2(0.0), uGridSz - 1.0) + 0.5) / uGridSz;
    vec4 A = texture(gA, uvG);
    vec4 B = texture(gB, uvG);
    gC = A.rgb; gW = vec4(A.a, B.x, 0.0, 0.0); gN = vec3(B.y * 4.0 - 2.0, B.z * 4.0 - 2.0, 1.0);
  }
  vec3 c = gC;
  if (vD < 340.0) {
    vec2 uv = vec2(vT.x, -vT.y);
    vec4 a = uUse.x > 0.0 && gW.x > 0.004 ? texture(t0, uv) * gW.x : vec4(0.0);
    if (uUse.y > 0.0 && gW.y > 0.004) a += texture(t1, uv) * gW.y;
    if (uUse.z > 0.0 && gW.z > 0.004) a += texture(t2, uv) * gW.z;
    if (uUse.w > 0.0 && gW.w > 0.004) a += texture(t3, uv) * gW.w;
    c = mix(gC * (1.0 - a.a) + a.rgb, gC, smoothstep(240.0, 340.0, vD)); // (gone by there, where it is finer than a pixel: no edge to it)
  }
  if (uPg.x > 0.0) { // the ground's color from the aerial photograph, the tiles' grain over it
    vec2 q = (vP.xy - uPh.xy) * uPh.zw;
    float e = smoothstep(0.0, 0.04, min(min(q.x, q.y), min(1.0 - q.x, 1.0 - q.y)));
    if (e > 0.0) {
      vec3 raw = texture(tP, vec2(q.x, 1.0 - q.y)).rgb, ph = raw * uPg.yzw;
      float pl = dot(ph, vec3(0.3, 0.59, 0.11)), bl = dot(gC, vec3(0.3, 0.59, 0.11));
      float rg = raw.r / max(raw.g, 0.01), bg = raw.b / max(raw.g, 0.01);
      float own = smoothstep(bl * 0.4, bl * 0.7, pl) * (1.0 - (1.0 - smoothstep(0.78, 0.84, rg)) * smoothstep(0.92, 0.97, bg));
      own *= 1.0 - (1.0 - smoothstep(0.88, 0.98, ph.r / max(ph.g, 0.01))) * smoothstep(0.66, 0.8, ph.b / max(ph.g, 0.01)); // (teal once in the day's light)
      own *= 1.0 - (1.0 - smoothstep(bl * 0.75, bl, pl)) * smoothstep(0.72, 0.84, ph.b / max(ph.g, 0.01)); // (gray and dark: a pine's shade, lifted to pale blue-gray rims)
      ph *= clamp(pl, bl * 0.86, bl * 1.18) / max(pl, 0.01);
      float grain = dot(c, vec3(0.3, 0.59, 0.11)) / max(bl, 0.03);
      c = mix(c, ph * mix(1.0, grain, 0.55), uPg.x * e * own);
    }
  }
  c *= vec3(1.0 - 0.46 * vS, 1.0 - 0.45 * vS, 1.0 - 0.44 * vS);
  vec3 n = normalize(gN);
#ifdef SNOW
  if (uFog.z > 0.0 && (dot(gN, gN) > 0.5 || uGrid.w > 0.0)) c = mix(c, uSnowC, 0.94 * snowAt(vP, n.z, vD, uWorn > 0.0 && ed < 60.0 ? smoothstep(0.7, 2.2, ed) * 0.42 : 0.0));
#endif
  float k = clamp((dot(n, uSun) - uSun.z) * 0.9, -0.14, 0.14);
  c = k > 0.0 ? mix(c, vec3(1.0), k) : c * (1.0 + k);
  c = mix(c, uSky, clamp(vD / uFog.x, 0.0, 1.0) * uFog.y);
  o = vec4(c, al);
}`;

// Open water (skyFill.js waterOf): the sky in it, more the flatter it is looked over, and a low sun's light in a path. A shader of
// its own: a branch in the ground's was a millisecond a frame with a software GPU, on courses with no water too.
const FS_W = `#version 300 es
precision highp float;
in vec3 vC; in float vD; in vec3 vP;
uniform vec3 uCam; uniform vec4 uFog; uniform vec3 uSky; uniform vec3 uSnowC;
uniform vec3 uLow; uniform vec3 uDeep; uniform vec3 uGold; uniform vec3 uPath; uniform vec3 uBank; uniform vec4 uLens; uniform float uTime; uniform float uEdge;
out vec4 o;
float rnd(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float swell(vec2 p) {
  vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f);
  return mix(mix(rnd(i), rnd(i + vec2(1.0, 0.0)), f.x), mix(rnd(i + vec2(0.0, 1.0)), rnd(i + 1.0), f.x), f.y);
}
void main() {
  float haze = clamp(vD / uFog.x, 0.0, 1.0) * uFog.y;
  if (uEdge > 0.5) { o = vec4(mix(mix(vC, uSnowC, uFog.z), uSky, haze), 1.0); return; } // (its bank)
  vec3 d = vP - uCam;
  float h = max(-d.z, 0.3), D = length(d.xy), g = 1.0 - h / length(d);
  // (ripples lie on the lake and drift. As big as show there, six pixels deep: one is meters deep far out over it, and finer ones flickered as
  // the picture went by; and fainter out there)
  float px = D * D / (h * uLens.z * uLens.w), c = log2(max(0.5, 6.0 * px)), a = exp2(floor(c));
  vec2 w = vec2(0.8, 0.6) * uTime;
  float k = floor(c), n = mix(swell((vP.xy + w * 0.25) / a + 7.0 * k), swell((vP.xy + w * 0.25) / (a * 2.0) + 7.0 * (k + 1.0)), fract(c)) - 0.5, r = n * mix(1.0, 0.5, smoothstep(2.0, 20.0, px));
  // from its own color at one's feet to the sky's low over it; the far bank's trees stand dark in it, the longer the nearer to them
  float t = 0.34 + 0.6 * g * g * g * g;
  t = mix(t, 0.06, 0.85 * smoothstep(12.0, 45.0, D) * (1.0 - smoothstep(0.05, 0.8, vC.r + r * 0.25)));
  t = mix(t + r * 0.45, 1.0, haze);
  // (light caught on the ripples, here and there and gone again; never finer than the picture has pixels)
  float q = exp2(floor(log2(max(0.25, 3.0 * px)))), gl = swell(vP.xy * vec2(1.0, 1.0) / q + uTime * vec2(0.9, 0.5)) * swell(vP.yx / (q * 1.7) - uTime * 0.6);
  t = max(t, smoothstep(0.62, 0.74, gl) * (0.9 - 0.35 * smoothstep(40.0, 160.0, D)));
  vec2 e = d.xy / D; // (the sun's light in glints, closer together toward the middle of its path)
  float aside = e.x * uPath.y - e.y * uPath.x, on = uPath.z * smoothstep(0.24, 0.0, abs(aside)) * step(0.0, dot(e, uPath.xy));
  if (on > 0.0) { // (it breaks up on small waves over the big ones, or it lay there in one milky sheet)
    vec2 b = vP.xy * vec2(1.0, 1.15) / a, v = uTime * vec2(0.5, 0.8);
    float m = mix(swell(b * 1.5 - v + 7.0 * k), swell(b * 0.75 - v + 7.0 * (k + 1.0)), fract(c)) - 0.5, s = n * 0.45 + m * 0.75;
    t += on * (0.12 + 0.2 * smoothstep(-0.1, 0.3, n) + 0.95 * smoothstep(0.24 - on * 0.19, 0.38 - on * 0.19, s));
  }
  t = floor(clamp(t, 0.0, 1.5) * ${WATER_STEPS.toFixed(1)} + 0.5) / ${WATER_STEPS.toFixed(1)}; // (not dithered: the dots stood still on the picture as the water went by under them)
  o = vec4(t < 0.375 ? mix(uBank, uDeep, t / 0.375) : t < 1.0 ? mix(uDeep, uLow, (t - 0.375) / 0.625) : mix(uLow, uGold, min(1.0, (t - 1.0) * 2.0)), 1.0);
}`;
// Dedicated zero-sampler, per-vertex-lit shader for distant solid trees (>= SOLID):
// replaces 16 varyings + 7 texture samplers + per-fragment normalize/branch with 3 varyings and 1 line in FS.
/** a tree's corner d from the lens, in VS_T and the lace's VS */
const TRUNK = `  // (a trunk standing in the open never under a pixel or so wide: its crown hung in the air on nothing. Its corners at
  // the foot have which way they are from its middle, and how far,
  // and how much thinner it gets by its crown: it ran out in the air under a high one; less than 0: a palm's or a birch's, half as wide)
  if (aW.y < 0.5 && aN.z < 0.5) d.xy += normalize(aN.xy) * clamp(max(1.6 + 2.0 * min(aN.z, 0.0), 7.0 * aN.z) * length(d.xy) / (uLens.z * uLens.w) - length(aN.xy), 0.0, 1.2);`;
/** the woods' own: a trunk never too thin to see */ const LACE = VS.replace('vec3 d = P - uCam;', `vec3 d = P - uCam;\n${TRUNK}`);
const VS_T = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aP;
layout(location = 1) in vec3 aC;
layout(location = 2) in vec4 aW;
layout(location = 3) in vec3 aN;
uniform vec3 uCam; uniform vec4 uRot; uniform vec4 uLens; uniform vec2 uSize;
uniform vec3 uSky; uniform vec4 uFog; uniform vec3 uSun; uniform vec3 uSnowC;
out vec3 vCol;
void main() {
  vec3 d = aP - uCam;
${TRUNK}
  float fwd = d.x * uRot.x + d.y * uRot.y;
  float c0 = d.x * uRot.y - d.y * uRot.x;
  float c1 = fwd * uRot.w + d.z * uRot.z;
  float c2 = fwd * uRot.z - d.z * uRot.w;
  float kx = 2.0 * uLens.w / uSize.x, ky = 2.0 * uLens.w / uSize.y;
  gl_Position = vec4((uLens.x * kx - 1.0) * c2 + uLens.z * kx * c0, (1.0 - uLens.y * ky) * c2 + uLens.z * ky * c1,
    c2 * ${Z_A} - ${Z_B}, c2);
  vec3 tc;
  if (aW.y > 0.5) {
    float l = dot(normalize(aN), uSun) + (aW.z - 0.5) * 0.5;
    tc = l > 0.55 ? aC * 1.24 + vec3(0.05, 0.05, 0.0) : l > 0.1 ? aC * 1.02 : l > -0.3 ? aC * 0.82 : aC * vec3(0.62, 0.66, 0.7);
#ifdef SNOW
    tc = mix(tc, uSnowC, uFog.z * smoothstep(0.0, 0.6, normalize(aN).z));
#endif
  } else {
#ifdef SNOW
    tc = mix(aC, uSnowC, uFog.z * (aN.z < 0.5 ? 0.12 : 0.6)); // (it lies on a limb, not on a trunk)
#else
    tc = aC;
#endif
  }
  vCol = mix(tc, uSky, clamp(c2 / uFog.x, 0.0, 1.0) * uFog.y);
}`;
// What grows under the trees and their crowns (undergrowth.js, crowns.js): a picture (brushArt.js) turned to the lens, the same one however far off it
// is. Each of its edges is put on a whole pixel, once, from its true place and size: its middle and its size each put on whole ones by themselves, it
// went a pixel to and fro as the lens came up to it. How big it is goes by how far off it is, not by how deep in the picture, so in a bend it only slides by.
const VS_B = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aP;
layout(location = 1) in vec4 aC;
layout(location = 2) in vec2 aW;
layout(location = 3) in vec4 aN; // (cm: how far to the side and up, its middle, how high all of it is)
layout(location = 4) in float aNo;
uniform vec4 uGone, uGone2; // (fadeTrees.js)
uniform vec3 uCam; uniform vec4 uRot; uniform vec4 uLens; uniform vec2 uSize; uniform vec4 uFog;
flat out vec3 vC; out vec2 vT; flat out vec3 vK; // (vK: a bare tree's wood its own color; how far into the haze; a crown beside its tree's own, with no trunk)
void main() {
  if (aNo > 0.0 && (any(equal(vec4(aNo), uGone)) || any(equal(vec4(aNo), uGone2)))) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 d = aP - uCam;
  float end = floor(aC.w * 255.0 + 0.5), crown = step(205.0, end), bare = step(240.5, end), far = length(d.xy);
  // (a crown is put where its trunk comes into it: put by its middle it stood beside its trunk toward the picture's sides, where what is upright leans)
  float mid = aN.z - crown * aN.w * 0.5;
  d.z += mid * 0.01;
  float fwd = d.x * uRot.x + d.y * uRot.y, c0 = d.x * uRot.y - d.y * uRot.x;
  float c1 = fwd * uRot.w + d.z * uRot.z, c2 = fwd * uRot.z - d.z * uRot.w, px = uLens.w * uLens.z;
  vec2 at = floor(uLens.xy * uLens.w + vec2(px * c0, -px * c1) / max(c2, 0.1) + vec2(aN.x, mid - aN.y) * 0.01 * px / max(far, 1.0) + 0.5);
  // (which of two is before the other goes by how far off they are too, along the line it is seen by: by how deep they are, one came before its neighbor all at once in a bend)
  float side = at.x - uLens.x * uLens.w, deep = max(far * px / sqrt(px * px + side * side) * uRot.z - (d.z + (aN.y - mid) * 0.01) * uRot.w, 0.4);
  deep += crown > 0.5 ? -min(1.6, deep * 0.1) : aN.y * 0.0035; // (a crown's leaves before its own trunk, and a thin tree's top up in the crowns, not before them)
  gl_Position = c2 < 0.6 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(at.x * 2.0 / uSize.x - 1.0, 1.0 - at.y * 2.0 / uSize.y, ${Z_A} - ${Z_B} / deep, 1.0);
  vC = aC.rgb; vT = aW; vK = vec3(bare * (1.0 + clamp(max((end - 241.0) / 8.0, (far - 40.0) / 80.0), 0.0, 1.0)), max(clamp(far / uFog.x, 0.0, 1.0) * uFog.y - 0.1, 0.0) / 0.9, step(230.5, end) - bare); // (a haze too thin to see took a whole crown from one color of the palette to the next)
}`;
const FS_B = `#version 300 es
precision highp float;
flat in vec3 vC; in vec2 vT; flat in vec3 vK;
uniform sampler2D tB; uniform vec3 uSky; uniform vec4 uFog; uniform vec3 uSnowC; uniform float uLeft; // (how much of it there is)
out vec4 o;
void main() {
  // (between the picture's own pixels, and at the size down that is nearest to the screen's: cut where half of it is leaf, its tones where one
  // passes into the next, so a clump keeps a clean edge at any size, close by as far off)
  const vec2 T = vec2(${AW}.0, ${AH}.0);
  vec2 at = vT * T, px = fwidth(at);
  // (0.61: a crown 97 pixels high was just on 0.6, and came out of two sizes of it by turns)
  float m = max(px.x, px.y), lod = clamp(floor(log2(m) + 0.61), 0.0, 5.0), row = floor(at.y / 64.0), e = 0.5 * exp2(lod);
  // (never a leaf of the picture beside it. Some are two rows high, the whole crowns two or four, and two columns wide)
  vec2 cell = row > 11.5 ? vec2(128.0, 256.0) : row > 9.5 && at.x > 512.0 ? vec2(64.0) : row > 7.5 ? vec2(128.0) : row > 5.5 && at.x > 512.0 ? vec2(128.0) : row > 5.5 || (row > 0.5 && row < 2.5) ? vec2(64.0, 128.0) : vec2(64.0);
  float top = row > 11.5 ? 768.0 : row > 7.5 ? 512.0 : row > 5.5 ? 384.0 : row > 0.5 && row < 2.5 ? 64.0 : 0.0;
  vec2 c0 = vec2(floor(at.x / cell.x) * cell.x, top + floor((at.y - top) / cell.y) * cell.y);
  vec4 a = textureLod(tB, clamp(at, c0 + e, c0 + cell - e) / T, lod);
  if (a.a < (a.g > a.a * 0.5 ? 0.3 : 0.5)) discard; // (a twig is a pixel wide: cut at half it came apart into bits)
  a.rg /= a.a;
  if (vK.z > 0.5 && a.g > 0.5) { if (at.y > c0.y + cell.y * 0.8) discard; a = vec4(0.0); }
  float t = a.r * 4.25; // 0 deep in it, 4 in the light
  vec3 c = a.g > 0.5 && vK.x > 0.5 ? vC * mix(t > 2.5 ? vec3(1.3, 1.25, 1.18) : t > 1.5 ? vec3(1.1, 1.08, 1.04) : t > 0.6 ? vec3(0.88) : vec3(0.7, 0.7, 0.74), vec3(t > 1.5 ? 1.03 : 0.95), vK.x - 1.0) : a.g > 0.5 ? ( row > 9.5 && row < 11.5 ? vec3(${WOOD[1].join(', ')}) : row > 7.5 ? vec3(${WOOD[0].join(', ')}) : vec3(0.31, 0.25, 0.20)) * (row > 7.5 ? (t > 2.6 ? ${GRAIN[2]} : t > 1.2 ? ${GRAIN[1]} : ${GRAIN[0]}) : 0.7 + t * 0.14) :
    vC * (t > 3.2 ? ${LIGHT[4].toFixed(3)} : t > 2.3 ? ${LIGHT[3].toFixed(3)} : t > 1.3 ? ${LIGHT[2].toFixed(3)} : t > 0.5 ? ${LIGHT[1].toFixed(3)} : ${LIGHT[0].toFixed(3)});
  c = mix(c, uSnowC, uFog.z * 0.6 * step(2.3, t));
  o = vec4(mix(c, uSky, vK.y), 1.0) * uLeft;
}`;
const FS_T = `#version 300 es
precision mediump float;
in vec3 vCol;
out vec4 o;
void main() { o = vec4(vCol, 1.0); }`;

// The highways' cars: a box each (chaseRoads.js Traffic: its corners on the ground, foot and top, the way it faces, its
// color), its corners placed here, so a box sends 60 bytes a frame and not twenty corners of 52. Colored as FS colors plain ground.
const VS_CAR = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aV;
layout(location = 1) in vec4 aA;
layout(location = 2) in vec4 aB;
layout(location = 3) in vec4 aZF;
layout(location = 4) in vec3 aC;
uniform vec3 uCam; uniform vec4 uRot; uniform vec4 uLens; uniform vec2 uSize;
out vec3 vC; out float vD; out vec3 vN;
void main() {
  vec2 q = aV.x < 0.5 ? aA.xy : aV.x < 1.5 ? aA.zw : aV.x < 2.5 ? aB.xy : aB.zw, f = aZF.zw;
  vec3 d = vec3(q, aV.y < 0.5 ? aZF.x : aZF.y) - uCam;
  float fwd = d.x * uRot.x + d.y * uRot.y;
  float c0 = d.x * uRot.y - d.y * uRot.x;
  float c1 = fwd * uRot.w + d.z * uRot.z;
  float c2 = fwd * uRot.z - d.z * uRot.w;
  float kx = 2.0 * uLens.w / uSize.x, ky = 2.0 * uLens.w / uSize.y;
  gl_Position = vec4((uLens.x * kx - 1.0) * c2 + uLens.z * kx * c0, (1.0 - uLens.y * ky) * c2 + uLens.z * ky * c1,
    c2 * ${Z_A} - ${Z_B}, c2);
  vD = c2;
  if (aV.z < 0.5) { vC = aC * 1.12; vN = vec3(0.0, 0.0, 1.2); }
  else if (aV.z < 1.5) { vC = aC * 0.95; vN = vec3(f, 0.2); }
  else if (aV.z < 2.5) { vC = aC * 0.8; vN = vec3(-f, 0.2); }
  else if (aV.z < 3.5) { vC = aC * 0.9; vN = vec3(-f.y, f.x, 0.2); }
  else { vC = aC * 0.75; vN = vec3(f.y, -f.x, 0.2); }
}`;
const FS_CAR = `#version 300 es
precision highp float;
in vec3 vC; in float vD; in vec3 vN;
uniform vec3 uSky; uniform vec4 uFog; uniform vec3 uSun; uniform vec3 uSnowC;
out vec4 o;
void main() {
  vec3 c = vC, n = normalize(vN);
  float k = clamp((dot(n, uSun) - uSun.z) * 0.9, -0.14, 0.14);
  c = k > 0.0 ? mix(c, vec3(1.0), k) : c * (1.0 + k);
#ifdef SNOW
  c = mix(c, uSnowC, uFog.z * smoothstep(0.42, 0.7, n.z));
#endif
  c = mix(c, uSky, clamp(vD / uFog.x, 0.0, 1.0) * uFog.y);
  o = vec4(c, 1.0);
}`;
/** a car's box: its top, front, back, left and right, each four corners (0 to 3 on the ground, 4 more: at its top) */
const CAR = [[4, 5, 6, 7], [1, 2, 6, 5], [3, 0, 4, 7], [2, 3, 7, 6], [0, 1, 5, 4]];

// Alpha-tested pass (near/mid trees < SOLID and rope): no gl_FragDepth so Early-Z test still rejects occluded pixels.
const FS_LACE = `#version 300 es
precision highp float;
in vec3 vC; in vec4 vW; in vec2 vT; in float vD; in vec3 vN; in vec3 vP;
uniform sampler2D tN;
uniform vec3 uSky; uniform vec4 uFog; uniform vec3 uSun; uniform vec3 uSnowC; uniform vec3 uRope; uniform vec3 uCam;
#ifdef FADE
uniform float uLeft; // how much of this one tree there is
#endif
out vec4 o;
float hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float vnoise(vec3 p) { // value noise: soft blobs a unit across (1-fetch 3D lookup via tN)
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec2 uv = (i.xy + vec2(37.0, 17.0) * i.z + f.xy + 0.5) * (1.0 / 64.0);
  vec2 rg = texture(tN, uv).rg;
  return mix(rg.x, rg.y, f.z);
}
void main() {
  if (uRope.z > 0.0) { // a rope line: not where the rope is drawn with the runners (uRope.z: how near that is; vW.x, z: its middle)
    if (distance(vW.xz, uCam.xy) <= uRope.z) discard;
    o = vec4(mix(vC, uSky, clamp(vD / uFog.x, 0.0, 1.0) * uFog.y), 1.0);
    return;
  }
  float all = 1.0;
#ifdef FADE
  all = uLeft;
#endif
  if (vW.y > 0.5) { // a crown in leaf: clumps of leaves, lit in a few steps, their edges ruffled
    vec3 n = normalize(vN), e = normalize(uCam - vP);
    float far = smoothstep(50.0, 145.0, vD);
#ifndef FADE
    // (thinned out close to the lens, and its far side seen from inside, a leaf at a time: by blocks half a meter wide
    // it broke into shards as the lens went through it)
    if (dot(n, e) < 0.0 && hash3(floor(vP * 6.0) + 3.1) > smoothstep(8.0, 20.0, vD)) discard;
    if (vD < 5.0 && hash3(floor(vP * 14.0)) > smoothstep(2.0, 5.0, vD)) discard;
#endif
    float near = 1.0 - smoothstep(12.0, 38.0, vD);
    float rim = 1.0 - abs(dot(n, e));
    float thr = smoothstep(0.38 - 0.12 * near, 1.0, rim) * (1.0 - far) * 0.95 + (1.0 - vW.x) * 0.35;
    float fillBonus = (1.0 - vW.x) * 0.9;
    float lf = 0.5, lf2 = 0.5, lf3 = 0.5, leaf = 0.5;
    if (far < 1.0) {
      if (1.0 + fillBonus < thr) discard;
      lf = vnoise(vP * 1.7);
      lf2 = vD < 85.0 ? vnoise(vP * 4.1 + 7.3) : lf;
      lf3 = near > 0.01 ? vnoise(vP * 9.3 + 2.1) : lf2;
      leaf = mix(mix(lf * 0.65 + lf2 * 0.35, lf * 0.45 + lf2 * 0.3 + lf3 * 0.25, near), 0.5, far);
    }
    if (leaf + fillBonus < thr) discard;
    float l = dot(n, uSun) + (leaf - 0.5) * 1.1 + (vW.z - 0.5) * 0.5;
    vec3 c = vC;
    vec3 tc = l > 0.55 ? c * 1.24 + vec3(0.05, 0.05, 0.0) : l > 0.1 ? c * 1.02 : l > -0.3 ? c * 0.82 : c * vec3(0.62, 0.66, 0.7);
    if (far < 1.0) tc *= mix(0.84 + 0.32 * (lf2 * 0.5 + lf3 * 0.5), 1.0, far);
#ifdef SNOW
    if (uFog.z > 0.0) tc = mix(tc, uSnowC, 0.9 * smoothstep(-0.04, 0.04, n.z + (leaf - 0.5) * 1.3 - mix(1.3, 0.1, uFog.z)));
#endif
    o = vec4(mix(tc, uSky, clamp(vD / uFog.x, 0.0, 1.0) * uFog.y), 1.0) * all;
    return;
  }
  // a tree's crown: leaves and twigs with gaps between (vW.x of it filled), solid far off
  vec3 q = floor(vP * 2.2);
  float h = hash3(q);
  if (h > mix(vW.x, 1.0, smoothstep(35.0, 140.0, vD))) discard;
#ifndef FADE
  if (vD < 2.8 && hash3(floor(vP * 56.0) + 3.1) > smoothstep(1.4, 2.8, vD)) discard; // (no farther off: a hole or two in a whole trunk were white dots on it)
#endif
#ifdef SNOW
  vec3 tc = mix(vC, uSnowC, uFog.z * (vN.z < 0.5 ? 0.12 : 0.6)); // (as VS_T)
#else
  vec3 tc = vC;
#endif
  o = vec4(mix(tc, uSky, clamp(vD / uFog.x, 0.0, 1.0) * uFog.y), 1.0) * all;
}`;

// things standing on the ground, drawn as pictures facing the lens at their own distance: hidden pixel by pixel by
// the ground in front of them
const SVS = `#version 300 es
precision highp float;
in vec2 aXY; in vec2 aZA; in vec4 aC; in uint aI;
uniform vec2 uSize; uniform float uB; uniform vec4 uAtlas; uniform highp sampler2D tS;
out vec2 vUV; out vec4 vC; flat out vec4 vB;
void main() {
  // aZA.x is 1 / d, so perspective NDC depth (Z_A - Z_B * aZ) interpolates linearly in screen space with zero bowing
  gl_Position = vec4(aXY.x / uSize.x * 2.0 - 1.0, 1.0 - aXY.y / uSize.y * 2.0, ${Z_A} - ${Z_B} * aZA.x, 1.0);
  // (divided by a uniform, 255: a constant, or the attribute normalized, is a multiplication that lands a hair off n / 255,
  // and a see-through shape's pixel, rounded, then came out a level apart)
  // (its sprite's row of the list, and which corner of it this is: spriteCorner.js)
  ivec2 at = ivec2(int((aI >> 2u) & ${ROWS - 1}u) * 2, int((aI >> 2u) / ${ROWS}u));
  vec4 r = texelFetch(tS, at, 0), b = texelFetch(tS, at + ivec2(1, 0), 0);
  uint q = aI & 3u;
  vUV = vec2(q == 1u || q == 2u ? r.z : r.x, q > 1u ? r.w : r.y); vC = vec4(aC.rgb / uB, aZA.y);
  // (half a pixel out: around its box a sprite has a pixel of nothing on every side)
  vB = (b + vec4(-0.5, -0.5, 0.5, 0.5)) / uAtlas;
}`;
const SFS = `#version 300 es
precision highp float;
in vec2 vUV; in vec4 vC; flat in vec4 vB;
uniform sampler2D t;
out vec4 o;
void main() {
  vec4 c = texture(t, vUV);
  // (past the box of what is drawn in it, a picture is empty: on the atlas, other sprites are there)
  if (c.a < 0.5 || any(lessThan(vUV, vB.xy)) || any(greaterThan(vUV, vB.zw))) discard;
  o = vec4(c.rgb / c.a * vC.rgb, 1.0) * vC.a;
}`;
/** Two triangles sharing an edge (nearly every shape is made of them: a rectangle, a fan) go as their four corners, once
 * each, drawn by a list of indices that never changes; a lone triangle as four, its last twice. */
const QUAD = [0, 1, 2, 0, 2, 3];
/** a color as four bytes (every one is of 0 to 255 to begin with: rgbOf, colorOf) @param {ArrayLike<number>} c */
const pack = (c) => (byte(c[0]) | (byte(c[1]) << 8) | (byte(c[2]) << 16) | 0xff000000) >>> 0;
const byte = (/** @type {number} */ v) => (v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0);
const PACKED_WHITE = 0xffffffff;
/** the color the runners' pictures are lit in just now (GroundGL.light) */ let LIT = PACKED_WHITE;
/** how many sides an oval so many pixels from its middle to its edge is drawn with @param {number} r */
function sidesOf(r) {
  if (r < 12) return r < 4 ? 6 : 8;
  if (r < 24) return 12;
  return r < 50 ? 16 : 20;
}
/** an oval's corners being written (GroundGL.oval) */ const OV = new Float64Array(42);
/** a circle of so many corners, across and down @type {Record<number, Float64Array>} */ const CIRCLES = {};
/** @param {number} n */
const circleOf = (n) => { const U = new Float64Array(2 * n + 2), step = (Math.PI * 2) / n; for (let i = 0; i <= n; i++) { U[2 * i] = Math.cos(step * i); U[2 * i + 1] = Math.sin(step * i); } return U; };
/** where a sprite is on the GPU: its texture (null: the atlas), its corner and size there (of 1), the frame it was last drawn,
 * its texture's pixels if it is its own, the box of the texture it has anything in (corner), whether it is still there, which
 * GroundGL's it is, and its place in another's (two views of one race). Kept on the sprite itself (_gpu): a Map of them
 * held on to a sprite its maker had let go of, and to its pixels, for the seconds it stayed on the atlas; a WeakMap, until
 * the next full garbage collection.
 * @typedef {{ t: WebGLTexture | null, u0: number, v0: number, su: number, sv: number, f: number, px: number,
 * b0: number, b1: number, live: boolean, of: number, next: Entry | null }} Entry */
/** GroundGLs made, each one's number */
let made = 0;
/** a sprite's place put on it, those it has no more left out @param {any} c @param {Entry} e */
function keep(c, e) {
  let o = /** @type {Entry | null | undefined} */ (c._gpu);
  while (o && !o.live) o = o.next;
  e.next = o ?? null; c._gpu = e;
}
/** the log depth a distance d is tested at (as the fragment shader's) @param {number} d */
export const logDepth = (d) => Math.log(Math.max(d, NEAR) / NEAR) / Math.log(FAR / NEAR);

/** @typedef {{ vao: WebGLVertexArrayObject, n: number, tex: WebGLTexture[], bias: [number, number], back?: boolean, lines?: boolean, late?: boolean, sunny?: boolean,
 * photo?: boolean, lace?: boolean, brush?: boolean, nears?: Float32Array, behind?: boolean, woods?: Uint8Array, use?: Uint8Array, wire?: boolean, lod?: 1 | 2, keys?: Int32Array, near?: number, thin?: number[], beams?: boolean, worn?: boolean, water?: boolean, wets?: boolean,
 * parts: Float32Array, grid?: Grid, faces?: Float32Array | null, solid?: boolean, of?: string, how?: number, vb?: WebGLBuffer | null, eb?: WebGLBuffer | null }} Mesh lod: drawn only in the squares of land near the lens (1) or only in those past it (2), by
 * each piece's square (keys, on the fixed grid TREE_O);  parts: its pieces, 8 numbers each (first index, how many, then the box around them: x0, y0,
 * z0, x1, y1, z1), so only those the lens can see are drawn; use: which of the four tiles each piece has any of (bits);
 * grid: a grid of the land drawn coarser far off (gridMesh); solid: closed and wound outward, its far sides not drawn; of: what it is, of those another
 * race may have made again (redo), vb, eb: its corners and indices; how: what it leaves of the grass (grassGL.js) */

/** @typedef {{ L: import('./groundLod.js').GridLod, V: Float32Array | null, mark: Uint8Array, lev: Int8Array, see: Uint8Array, vao: WebGLVertexArrayObject, eb: WebGLBuffer | null,
 * ix: GridIndex | null, tA: WebGLTexture | null, tB: WebGLTexture | null, x0: number, y0: number, C: number, nx: number, ny: number,
 * o: { nx: number, ny: number, even: number[], mask: Uint8Array | null, B: number } }} Grid
 * a grid of the land drawn coarser far off (gridMesh): its levels, its corners (until the decals are known: mark,
 * the cells something lies on; none if it is to be drawn only in full), each block's level this frame and whether it is seen, the indices
 * drawn (eb, ix), the full grid's colors and slopes as textures (uGrid), where its first corner would be
 * on its spacing, its spacing; how its levels are made */

/** what has a floor no grass grows on: a tent, a bank or a bridge has none */ const FLOORED = new Set(['building', 'barn floor', 'house', 'stand']);

/** (GroundGL.osmJob, asked for as soon as a course's ground is made: chase.js plantSteps) @param {import('./chase.js').ChaseView} v @param {typeof job} [start] */
export function osmJobOf(v, start = job) {
  const G = /** @type {Ground} */ (v.gnd), osm = lidarOf(v.sc.course.id)?.osm;
  return osm ? start('osmGeom', [{ ...osm, blds: [], roads: v.roads ?? osm.roads, water: v.water(), decks: v.planks(), laid: laidAsphalt(v), scraps: SCRAPS[v.sc.course.id] }, { x0: G.x0, y0: G.y0, C: G.C, nx: G.nx, ny: G.ny, Z: G.Z }, wayOf(v), v.lakes]) : null;
}

export class GroundGL {
  /** the frustum's planes this frame (prepFrustum) @type {Float64Array | undefined} */ _pl = undefined;
  /** what the ground hides this frame @type {GroundHide | null} */ hide = null;
  // the sprites' atlas (sprites)
  /** copies of its picture onto the 2D canvas, and flushes, since it was made (js/ui/speedLog.js) */ copies = 0; flushes = 0;
  /** the trees by the course that may fade (treeJob) @type {FadeTrees | null} */ fades = null;
  /** those fading in this picture @type {import('./fadeTrees.js').Tried[]} */ fading = [];
  /** tells a program what they all are told of this picture @type {((U: Record<string, WebGLUniformLocation | null>) => void) | null} */ common = null;
  /** the ground drawn and not yet copied over (only in a test: copyTest.js) */ owed = false;
  /** what stands still drawn from its faces, worked out once (kept.js; null: drawn afresh, to compare) sky: the haze's color
   * (hexInt), this frame's @type {{ sky: number } | null} */ kept = { sky: 0 };
  /** the palette pass done here too, a trial (oneGL.js) @type {import('./oneGL.js').OneGL | null} */ one = null;
  /** its number (Entry of) */ id = ++made;
  atlasSz = 2048; atlasH = 2048; fno = 0; spx = 0; sn = 0;
  /** where the next on the newest shelf goes @type {number} */ ax = 4; /** @type {number} */ ay = 0;
  /** how the runner drawn next is seen in the ground (figure): how clearly (0: not), its row there and the level row's (canvas pixels), and how far off it is */ below = { k: 0, y: 0.5, level: 0.5, d: 0.5 };
  /** how wet hard ground is just now (wetGround.js) */ wet = 0;
  /** its program @type {WebGLProgram | null} */ progWet = null;
  /** @type {LastLand | null} */ lastLand = null;
  /** @type {Record<string, WebGLUniformLocation | null> | undefined} */ uWets = undefined;
  /** the uniforms of the program the ground is being drawn with @type {Record<string, WebGLUniformLocation | null> | undefined} */ uNow = undefined;
  /** the place atlasRoom found */ px = 0; py = 0;
  /** the newest shelf's places: from x, so wide, empty from y down @type {{ x: number, w: number, y: number }[]} */ cols = [];
  /** @type {{ y0: number, y1: number, on: Entry[] }[]} */ shelves = [];
  /** @param {View} v @param {boolean} [lazy] its meshes made later, a piece at a time (more) */
  constructor(v, lazy = false) {
    this.v = v;
    this.cv = document.createElement('canvas');
    const gl = this.cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, depth: true, preserveDrawingBuffer: false,
      powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rend = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    this.softGL = /swiftshader|llvmpipe|software|softpipe|basic render/i.test(rend);
    /** @type {any} */ this.md = gl.getExtension('WEBGL_multi_draw');
    // (a value flat over a triangle is its last corner's in GL, its first's in Metal and Direct3D: there the browser writes every list
    // of indices over, or adds a shader, for it. Every corner of a sprite has the same, so either will do.)
    /** @type {any} */ const pv = gl.getExtension('WEBGL_provoking_vertex');
    pv?.provokingVertexWEBGL(pv.FIRST_VERTEX_CONVENTION_WEBGL);
    this._mdCnt = new Int32Array(256);
    this._mdOff = new Int32Array(256);
    this.noiseTex = this.makeNoiseTex();
    // a lost context (the GPU reset, too many contexts open) is noticed, and the view goes on without it (ChaseView.frame)
    /** @type {boolean} */ this.lost = false;
    /** the grass on the land */ this.grass = new GrassGL(gl, this.softGL);
    /** the fans far off */ this.fans = new FarFansGL(gl);
    this.cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    // (where the browser compiles shaders off the page's thread, its programs are compiled and linked now, all of
    // them, and asked about only once they're done (linkSteps), while the meshes are made: asking at once waited on each)
    /** what keeps snow off the ground, on a day of it @type {import('./snow.js').Roof[]} */ this.roofs = [];
    /** those near, as the card has them */ this._rf = new Float32Array(64);
    /** @type {{ COMPLETION_STATUS_KHR: number } | null} */ this.par = lazy ? gl.getExtension('KHR_parallel_shader_compile') : null;
    // (with no word of snow in them on a day it can't lie: what was asked of each pixel for it cost a millisecond a frame)
    const day = (/** @type {string} */ src) => (v.sc.race.weather?.canSnow ? src.replace('\n', '\n#define SNOW\n') : src);
    this.prog = this.program(VS_S, day(FS), 'solid');
    this.progL = this.program(LACE.replace('\n', '\n#define GONE\n'), day(FS_LACE), 'lace');
    this.progF = this.program(LACE, day(FS_LACE).replace('\n', '\n#define FADE\n'), 'fade');
    this.progT = this.program(day(VS_T), FS_T, 'tree');
    this.progC = this.program(VS_CAR, day(FS_CAR), 'car');
    this.progB = this.program(VS_B, FS_B, 'brush');
    /** @type {WebGLProgram | null} open water's, where there is any */ this.progW = v.water()?.length ? this.program(VS, FS_W, 'water') : null;
    /** @type {WebGLProgram | null} the sprites' program, begun (sprites) */ this.sp0 = this.par ? this.link(SVS, SFS) : null;
    /** scratch for sorting the trees' pieces front to back @type {Float64Array} */ this._sortBuf = new Float64Array(512);
    /** @type {Mesh[]} */ this.meshes = [];
    /** @type {WoodHide | null} */ this.woodHide = null;
    /** the brush's pictures (brushArt.js) @type {WebGLTexture | null} */ this.brushT = null; /** @type {Uint8Array[] | null} */ this.art = null;
    /** @type {{ t: WebGLTexture, x0: number, y0: number, w: number, h: number } | null} the shade under the trees */ this.shadeT = null;
    /** @type {number[] | null} the fixed grid's corner the trees' squares are counted from (treeMesh) */ this.treeO = null;
    /** @type {{ T: Traffic, vao: WebGLVertexArrayObject, buf: WebGLBuffer | null } | null} the highways' cars */ this.traffic = null;
    /** the ground's own textures (buildSteps) @type {Record<string, WebGLTexture>} */ this.tex = {};
    /** the land's height, once it is there (buildSteps) @type {ReturnType<typeof landOf>} */ this.land = landOf(v);
    /** its programs still being made ready @type {Generator<unknown, void> | null} */ this.first = this.firstSteps();
    /** @type {Generator<unknown, void> | null} the meshes still being made */
    this.pend = this.buildSteps();
    /** @type {WebGLSync | null} set when preDraw's picture is begun */ this.fence = null;
    if (!lazy) this.finish();
  }
  /** its context let go of now, rather than whenever the garbage collector gets to it (a browser allows only so many) */
  dispose() {
    // (a picture kept for the next race isn't to keep this one's textures)
    for (const e of this.own?.keys() ?? []) { e.live = false; e.t = null; }
    this.own?.clear(); this.dropShelves(this.shelves.length);
    if (!this.lost) { this.lost = true; this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  }
  /** the rest of the meshes, at once */
  finish() { if (this.pend) { drive(this.pend); this.pend = null; if (!this.lost && !this.own) this.spritesOr(); } }
  /** a few milliseconds more of them: true once they're all made (none more this call once they wait on the worker)
   * @param {number} [ms] */
  more(ms = 8) {
    const t0 = performance.now();
    while (this.pend && performance.now() - t0 < ms) {
      const r = this.pend.next();
      if (r.done) { this.pend = null; if (!this.lost && !this.own) this.spritesOr(); } else if (r.value === WAIT) break;
    }
    return !this.pend;
  }
  /**
   * The first frame's picture drawn once before it, unseen (draw's pre), and a picture with the sprites' program: the
   * GPU's first use of each program, texture and way of drawing (its shaders made ready for each, the textures sent
   * up), most of half a second with a software GPU, done while the start sheet shows rather than in the first frame.
   * A fence after it: preDone says when the GPU has finished. @param {CanvasRenderingContext2D} ctx
   * @param {{ fogD: number, fogK: number, snow: number, ropeNear?: number, tufts?: boolean }} o
   */
  preDraw(ctx, o) {
    if (this.lost || this.pend) return;
    this.draw(ctx, o, true);
    this.everyWay();
    const { sprog, su, svao, white } = this;
    if (sprog && su && svao && white) { // (a square of the white picture, as flush draws: then cleared, as the first flush clears)
      const gl = this.gl, W = this.cv.width, H = this.cv.height, V = new Float32Array(SPR * 4);
      [[0, 0], [8, 0], [8, 8], [0, 8]].forEach(([x, y], k) => V.set([x, y, 1, 1], k * SPR));
      new Uint32Array(V.buffer).forEach((_, k, U) => { if (k % SPR === 4) U[k] = 0xffffffff; });
      gl.viewport(0, 0, W, H);
      gl.useProgram(sprog);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(su.uSize, W, H);
      gl.activeTexture(gl.TEXTURE0); gl.uniform1i(su.t, 0);
      gl.bindVertexArray(svao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.sbuf ?? null);
      // (room at once for more than a frame has been seen to draw, 6,000 shapes in a pack at Mt. SAC: grown in the race it was made anew there)
      this._sbufCap = SPR * 4 * ROOM;
      gl.bufferData(gl.ARRAY_BUFFER, this._sbufCap * 4, gl.STREAM_DRAW);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, V);
      this.quadIndex(ROOM); this.sendRows();
      gl.bindTexture(gl.TEXTURE_2D, white); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
      gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    }
    this.fence = this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    this.gl.flush();
  }
  /**
   * Each program drawn with once, a triangle of no size, in each state the meshes are drawn in: a driver finishes a shader only then, and it
   * has the time now, while the workers make the trees. Left to preDraw, the race waited for them all at the end.
   * @returns {Generator<unknown, void>}
   */
  *firstDraws() {
    const gl = this.gl, I = new Uint32Array(3), a = yield* this.vaoOf(new Float32Array(39), I), b = yield* this.vaoOf(new Float32Array(3 * BV), I, null, true);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    /** @type {[WebGLProgram, WebGLVertexArrayObject, number, boolean, boolean, boolean][]} what, its corners, how, its depth kept, its far sides left out, mixed in */ const ways = [
      [this.prog, a.vao, gl.TRIANGLES, true, false, false], [this.prog, a.vao, gl.TRIANGLES, false, false, false], [this.prog, a.vao, gl.TRIANGLES, true, true, false],
      [this.prog, a.vao, gl.TRIANGLES, false, false, true], [this.progL, a.vao, gl.TRIANGLES, true, false, false], [this.progL, a.vao, gl.LINES, false, false, false],
      [this.progT, a.vao, gl.TRIANGLES, true, true, false], [this.progB, b.vao, gl.TRIANGLES, true, false, false], [this.progF, a.vao, gl.TRIANGLES, true, false, true]];
    if (this.progW) ways.push([this.progW, a.vao, gl.TRIANGLES, true, false, false]);
    if (this.progWet && this.uWets) ways.push([this.progWet, a.vao, gl.TRIANGLES, false, false, false], [this.progWet, a.vao, gl.TRIANGLES, false, false, true]);
    for (const [p, vao, how, deep, cull, mix] of ways) {
      gl.useProgram(p); gl.bindVertexArray(vao); gl.depthMask(deep);
      if (cull) gl.enable(gl.CULL_FACE); else gl.disable(gl.CULL_FACE);
      if (mix) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); }
      gl.drawElements(how, how === gl.LINES ? 2 : 3, gl.UNSIGNED_INT, 0);
      gl.disable(gl.BLEND);
    }
    gl.disable(gl.CULL_FACE); gl.depthMask(true); gl.bindVertexArray(null);
    for (const o of [a, b]) { gl.deleteVertexArray(o.vao); gl.deleteBuffer(o.vb); gl.deleteBuffer(o.eb); }
    gl.flush();
  }
  /**
   * A triangle of every mesh drawn in each way the race may draw it, in one corner pixel of preDraw's picture. A driver may
   * finish a shader, or take in a mesh, only when it is first drawn with, the page held up until it has; and one or two meshes a race aren't
   * in the picture until some hundreds of meters, or some kilometers, on (tools/stalls.cjs).
   */
  everyWay() {
    const gl = this.gl, tf = this.traffic;
    gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, 1, 1);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    for (const m of this.meshes) {
      if (!(m.parts[1] >= 3)) continue;
      const at = m.parts[0] * 4;
      gl.depthMask(m.bias[0] <= 0 && !m.lines);
      gl.bindVertexArray(m.vao);
      gl.useProgram(m.brush ? this.progB : m.lines || m.lace ? this.progL : (m.water ? this.progW : null) ?? this.prog);
      if (m.solid && !m.lines && !m.lace) gl.enable(gl.CULL_FACE); else gl.disable(gl.CULL_FACE);
      gl.drawElements(m.lines || m.wire ? gl.LINES : gl.TRIANGLES, m.lines || m.wire ? 2 : 3, gl.UNSIGNED_INT, at);
      if (!m.lace || m.wire || m.brush) continue;
      gl.useProgram(this.progT); gl.enable(gl.CULL_FACE); // (the far ones)
      gl.drawElements(gl.TRIANGLES, 3, gl.UNSIGNED_INT, at);
    }
    gl.disable(gl.CULL_FACE);
    if (tf) {
      gl.useProgram(this.progC); gl.depthMask(true); gl.bindVertexArray(tf.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, 30, gl.UNSIGNED_BYTE, 0, 1);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.SCISSOR_TEST);
  }
  /** whether the GPU is done with preDraw's picture (never waited on) */
  preDone() {
    const gl = this.gl, f = this.fence;
    if (!f || this.lost) return true;
    if (gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
    gl.deleteSync(f); this.fence = null;
    return true;
  }
  /** a job started (buildPool.js): on the worker, or made here when waited on @param {string} name @param {any[]} args */
  job(name, args) { return job(name, args); }
  /** a job's answer: from the worker, or made here @param {import('./buildPool.js').Job} j @returns {Generator<unknown, any>} */
  *wait(j) { return yield* wait(j); }
  /**
   * A buffer's numbers sent up (bound to target, with vao bound if it's the indices) a slice at a time: one big
   * bufferData was a long freeze of its own. @param {number} target @param {WebGLBuffer} buf
   * @param {Float32Array | Uint32Array} data @param {WebGLVertexArrayObject | null} vao
   */
  *fill(target, buf, data, vao) {
    const gl = this.gl, step = UPLOAD / data.BYTES_PER_ELEMENT, n = data.length;
    const bind = () => { if (vao) gl.bindVertexArray(vao); gl.bindBuffer(target, buf); };
    bind();
    if (n <= step) { gl.bufferData(target, data, gl.STATIC_DRAW); if (vao) gl.bindVertexArray(null); return; }
    gl.bufferData(target, data.byteLength, gl.STATIC_DRAW);
    if (vao) gl.bindVertexArray(null);
    for (let o = 0; o < n; o += step) {
      yield;
      bind(); // (again: something else may have been bound since)
      gl.bufferSubData(target, o * data.BYTES_PER_ELEMENT, data, o, Math.min(step, n - o));
      if (vao) gl.bindVertexArray(null);
    }
  }
  /**
   * A VAO of the mesh format's corners V (or a buffer of them already up: vb) and indices I (none: a buffer for them,
   * filled later), sent up a slice at a time. @param {Float32Array | null} V @param {Uint32Array | null} I
   * @param {WebGLBuffer | null} [vb] @returns {Generator<unknown, { vao: WebGLVertexArrayObject, vb: WebGLBuffer, eb: WebGLBuffer }>}
   */
  *vaoOf(V, I, vb = null, brush = false) {
    const gl = this.gl, vao = /** @type {WebGLVertexArrayObject} */ (gl.createVertexArray());
    const ab = vb ?? /** @type {WebGLBuffer} */ (gl.createBuffer()), eb = /** @type {WebGLBuffer} */ (gl.createBuffer());
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, ab);
    if (brush) for (const [loc, n, type, unit, off] of /** @type {[number, number, number, boolean, number][]} */ ([[0, 3, gl.FLOAT, false, 0],
      [1, 4, gl.UNSIGNED_BYTE, true, 12], [2, 2, gl.UNSIGNED_SHORT, true, 16], [3, 4, gl.SHORT, false, 20], [4, 1, gl.FLOAT, false, 28]])) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, n, type, unit, BV * 4, off);
    } else for (const [name, n, off] of /** @type {[string, number, number][]} */ ([['aP', 3, 0], ['aC', 3, 3], ['aW', 4, 6], ['aN', 3, 10]])) {
      const loc = gl.getAttribLocation(this.prog, name);
      if (loc < 0) continue;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 13 * 4, off * 4);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb);
    gl.bindVertexArray(null);
    if (V && !vb) yield* this.fill(gl.ARRAY_BUFFER, ab, V, null);
    if (I) yield* this.fill(gl.ELEMENT_ARRAY_BUFFER, eb, I, vao);
    return { vao, vb: ab, eb };
  }

  // ---------------------------------------------------------------- the things standing on the ground
  sprites() {
    const gl = this.gl, p = this.linked(this.sp0 ?? this.link(SVS, SFS));
    this.sprog = p;
    this.su = { uSize: gl.getUniformLocation(p, 'uSize'), t: gl.getUniformLocation(p, 't') };
    gl.useProgram(p); gl.uniform1f(gl.getUniformLocation(p, 'uB'), 255);
    const ASZ = (this.atlasSz = 2048), AH = (this.atlasH = gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096 ? 4096 : 2048);
    gl.uniform4f(gl.getUniformLocation(p, 'uAtlas'), ASZ, AH, ASZ, AH); gl.uniform1i(gl.getUniformLocation(p, 'tS'), 9);
    this.svao = /** @type {WebGLVertexArrayObject} */ (gl.createVertexArray());
    gl.bindVertexArray(this.svao);
    this.sbuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sbuf);
    for (const [name, n, off] of /** @type {[string, number, number][]} */ ([['aXY', 2, 0], ['aZA', 2, 2], ['aC', 4, 4], ['aI', 1, 5]])) {
      const loc = gl.getAttribLocation(p, name);
      gl.enableVertexAttribArray(loc);
      if (name === 'aI') gl.vertexAttribIPointer(loc, n, gl.UNSIGNED_INT, SPR * 4, off * 4);
      else gl.vertexAttribPointer(loc, n, name === 'aC' ? gl.UNSIGNED_BYTE : gl.FLOAT, false, SPR * 4, off * 4);
    }
    /** the list of indices (QUAD, for as many as a flush has needed) */ this.sib = gl.createBuffer(); this._sibN = 0;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.sib);
    gl.bindVertexArray(null);
    /** those with a texture of their own, the one drawn longest ago first @type {Map<Entry, HTMLCanvasElement | PixelImage>} */ this.own = new Map();
    this.fno = 0; this.spx = 0;
    // (twice as tall as wide where it can be, as nearly everywhere: two hundred runners' strides, each a sprite at each of
    // its frames, are a little more than a square of 2048 holds, and went up again and again)
    const at = (this.atlasTex = /** @type {WebGLTexture} */ (gl.createTexture()));
    gl.bindTexture(gl.TEXTURE_2D, at);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, ASZ, AH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 2, 2, gl.RGBA, gl.UNSIGNED_BYTE,
        new Uint8Array([255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255]));
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    // filled a shelf at a time from the top, then around again, each new shelf over the oldest ones there (atlasRoom);
    // (its first corner is the white square)
    /** @type {number} */ this.ax = 4; /** @type {number} */ this.ay = 1;
    /** the shelves on it, oldest first: the rows each takes, and the sprites on it
     * @type {{ y0: number, y1: number, on: Entry[] }[]} */
    this.shelves = [{ y0: 1, y1: 1, on: [] }];
    /** rows with nothing left on them: down to clean from the newest shelf, and to cleanTop from the top, for once around */
    this.clean = AH; this.cleanTop = 0;
    /** @type {WebGLFramebuffer | null} what wipe draws to (made here, not at the first wipe, during the race) */
    this.atlasFBO = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.atlasFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, at, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.whiteEntry = { t: null, u0: 0.5 / ASZ, v0: 0.5 / AH, su: 0, sv: 0, f: 0, px: 0, b0: ALL0, b1: ALL1, live: true, of: this.id, next: null };
    this.white = at;
    /** the sprites of this flush, a row each of 8 numbers (spriteCorner.js), the first the white one, and how many @type {Float32Array<ArrayBuffer>} */ this.rows = new Float32Array(ROWS * 8 * 8);
    this.rows.set([0.5 / ASZ, 0.5 / AH, 0.5 / ASZ, 0.5 / AH, -32768, -32768, 32767, 32767]); this.rn = 1;
    /** and as a texture, so many lines of ROWS */ this.rowTex = gl.createTexture();
    /** @type {number} */ this._rowH = 0;
    gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, this.rowTex);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    gl.activeTexture(gl.TEXTURE0);
    /** this flush's vertices @type {Float32Array<ArrayBuffer>} */ this.sv = new Float32Array(SPR * 4 * 4096);
    /** @type {Uint32Array<ArrayBuffer>} the same bytes, as colors */ this.sc = new Uint32Array(this.sv.buffer);
    this.sn = 0;
    /** @type {[WebGLTexture, number, number][]} runs of one texture: it, first pair of triangles, how many */ this.runs = [];
    this.dirty = [Infinity, Infinity, -Infinity, -Infinity];
    this.fresh = true;
    /** the pictures waiting, each its box (canvas pixels): bn numbers of it (kept from batch to batch, as profs is: a
     * list emptied and grown again each time was much of a frame's garbage) @type {Float64Array} */ this.boxes = new Float64Array(16384);
    /** @type {number} */ this.bn = 0;
    /** the most of boxes in use since the last batch (noBoxes) @type {number} */ this.bm = 0;
    /** @type {(Int16Array | null)[]} and the rows each column of it is drawn between (null: all of the box) */ this.profs = [];
  }
  /** sprites; where their program or a texture of theirs can't be made on this card, all of this let go of, and the view goes on
   * without it as it does when a context is lost (an error left to fly here stopped the race from ever being ready) */
  spritesOr() {
    try {
      const gl = this.gl;
      for (let i = 0; i < 8 && gl.getError(); i++); // (any before are not theirs)
      this.sprites(); this.sendRows();
      const e = gl.getError();
      if (e) throw new Error(`the sprites' textures: ${e}`);
    } catch (e) { console.warn('3D ground unavailable', e); this.dispose(); }
  }
  /**
   * Room on the atlas for w by h pixels: this.px, this.py is where, on the newest shelf or a new one after it. The atlas
   * goes around: a shelf's rows are taken from the oldest shelves there, a few sprites at a time, and those still seen
   * go up again as they're next drawn. (Emptied all at once when full, every sprite in view went up again in one frame,
   * and until then each new one had a texture of its own, a draw call or two each.) False if a sprite waiting to be
   * drawn is in the way: more in one picture than it holds. @param {number} w @param {number} h
   */
  atlasRoom(w, h) {
    const Q = this.shelves, W = this.atlasSz, H = this.atlasH;
    let y = this.ay, x = this.ax, sh = Q[Q.length - 1];
    // (under a shorter one on the shelf, in the narrowest place it fits: with one to each place, half of a shelf with a near runner on it was
    // empty, and in a big pack a third of what went up had been let go a second or two before)
    /** @type {{ x: number, w: number, y: number } | null} */ let col = null;
    for (const c of this.cols) if (c.w >= w && c.y + h <= sh.y1 && (!col || c.w < col.w)) col = c;
    if (col) { this.px = col.x; this.py = col.y; col.y += h; return true; }
    const fresh = x + w > W;
    if (fresh) { x = 1; y = sh.y1; }
    const wrap = y + h > H;
    if (wrap) { x = 4; y = 1; } // (an empty row above, as between any two shelves, and an empty column at the left)
    // (going around, the shelves left below this one's end are the oldest: they go first)
    let n = 0;
    for (; n < Q.length - (fresh || wrap ? 0 : 1); n++) {
      const o = Q[n];
      if (!(o.y0 < y + h && o.y1 > y) && !(wrap && o.y0 >= sh.y0 && o !== sh)) break;
      if (this.sn && o.on.some((e) => e.f === this.fno)) return false;
    }
    this.dropShelves(n);
    if (fresh || wrap) { Q.push(sh = { y0: y, y1: y, on: [] }); this.cols.length = 0; }
    if (wrap) { this.clean = this.cleanTop; this.cleanTop = 0; }
    if (y + h > (/** @type {number} */ (this.clean))) { this.wipe((/** @type {number} */ (this.clean)), y + h); this.clean = y + h; }
    this.px = x; this.py = y; this.ax = x + w; this.ay = y; sh.y1 = Math.max(sh.y1, y + h);
    this.cols.push({ x, w, y: y + h });
    return true;
  }
  /** the n oldest shelves taken off the atlas @param {number} n */
  dropShelves(n) { for (const o of this.shelves.splice(0, n)) for (const e of o.on) e.live = false; }
  /** the atlas's rows y0 to y1 made empty: a sprite's edge can land a hair past it, in the pixel left between it and the
   * next, and what an old sprite left there showed as a stray line beside it (the white corner kept)
   * @param {number} y0 @param {number} y1 */
  wipe(y0, y1) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, /** @type {WebGLFramebuffer} */ (this.atlasFBO));
    gl.enable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, 0);
    if (y0 < 2) { gl.scissor(2, y0, this.atlasSz - 2, 2 - y0); gl.clear(gl.COLOR_BUFFER_BIT); y0 = 2; }
    if (y1 > y0) { gl.scissor(0, y0, this.atlasSz, y1 - y0); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** the last race's sprites let go of, the atlas empty as before a race (ChaseView.again): the same sprite somewhere else on it
   * than in a race of its own came out a pixel different at an edge. And what is to be made again, begun (redo: more goes on with it).
   * @param {boolean} course @param {boolean} built */
  again(course, built) {
    if (this.lost || !this.own) return;
    if (course || built) this.pend = this.redo(course, built);
    for (const e of this.own.keys()) { if (e.t) this.gl.deleteTexture(e.t); e.live = false; e.t = null; }
    this.own.clear(); this.spx = 0;
    this.dropShelves(this.shelves.length);
    this.wipe(0, this.atlasH);
    this.ax = 4; this.ay = 1; this.shelves = [{ y0: 1, y1: 1, on: [] }]; this.clean = this.atlasH; this.cleanTop = 0;
  }
  /** the shelves just ahead of the newest let go, ATLAS_AHEAD rows of them, and wiped, while nothing waits to be drawn
   * (once a frame): a frame's new sprites then have room without one of its own sprites in the way */
  atlasAhead() {
    const Q = this.shelves, sh = Q[Q.length - 1], y0 = sh.y1, y1 = y0 + ATLAS_AHEAD, SZ = this.atlasH;
    // (near the end all of them again at the top: a tall one that doesn't fit in what is left goes there. With only the rest of them there,
    // it met one of the picture's own, and had a texture made for it in the race)
    const down = Math.min(y1, SZ), top = y1 > SZ ? ATLAS_AHEAD : 0;
    let n = 0;
    for (; n < Q.length - 1; n++) {
      const o = Q[n];
      if (!(o.y0 >= sh.y0 && o.y0 < y1) && !(o.y0 < sh.y0 && o.y0 < top)) break;
    }
    this.dropShelves(n);
    if (down > (/** @type {number} */ (this.clean))) { this.wipe((/** @type {number} */ (this.clean)), down); this.clean = down; }
    if (top > (/** @type {number} */ (this.cleanTop))) { this.wipe((/** @type {number} */ (this.cleanTop)), top); this.cleanTop = top; }
  }
  /** the box of a sprite with anything drawn in it, onto the texture bound, the whole sprite's corner at x, y (the box's
   * place there is empty) @param {PixelImage} im @param {number} x @param {number} y */
  sendBox(im, x, y) {
    const gl = this.gl, p = im.px, w = im.bx1 - im.bx0, at = im.at(im.bx0, im.by0);
    if (w <= 0) return;
    if (im.solid) gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, im.stride);
    // (from the store's block it is in, seen once for all in it: a view made a sprite was two objects each, the page's and the browser's)
    const all = bytesOf(p.buffer), off = p.byteOffset + at * 4;
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x + im.bx0, y + im.by0, w, im.by1 - im.by0, gl.RGBA, gl.UNSIGNED_BYTE,
        all ?? new Uint8Array(p.buffer, off, (p.length - at) * 4), all ? off : 0);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    if (im.solid) gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }
  /** a sprite's texture & atlas UV region, packed into the atlas when it fits @param {HTMLCanvasElement | PixelImage} c */
  spriteEntry(c) {
    let e = /** @type {Entry | null | undefined} */ (/** @type {any} */ (c)._gpu);
    while (e && e.of !== this.id) e = e.next;
    if (e?.live) { if (e.f !== this.fno) { e.f = this.fno; if (e.t) { (/** @type {Map<Entry, HTMLCanvasElement | PixelImage>} */ (this.own)).delete(e); (/** @type {Map<Entry, HTMLCanvasElement | PixelImage>} */ (this.own)).set(e, c); } } return e; }
    const gl = this.gl, w = c.width, h = c.height, ASZ = this.atlasSz, AH = this.atlasH;
    const im = c instanceof PixelImage ? c : null;
    // (of a sprite known by its pixels, only the box of what is drawn has a place there, and goes up: over half of a runner's
    // picture is empty around them, and with room for it all the atlas went around in a second or less in a big pack)
    const bx = im ? Math.min(im.bx0, w - 1) : 0, by = im ? Math.min(im.by0, h - 1) : 0;
    const bw = im ? Math.max(1, im.bx1 - bx) : w, bh = im ? Math.max(1, im.by1 - by) : h;
    if (w > 0 && h > 0 && bw <= 512 && bh <= 512 && this.atlasRoom(bw + 1, bh + 1)) {
      const x = this.px, y = this.py;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, /** @type {WebGLTexture} */ (this.atlasTex));
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      if (im) this.sendBox(im, x - bx, y - by);
      else gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, /** @type {HTMLCanvasElement} */ (c));
      /** @type {Entry} */ const ent = { t: null, u0: (x - bx) / ASZ, v0: (y - by) / AH, su: w / ASZ, sv: h / AH, f: this.fno, px: 0,
        b0: corner(x, y), b1: corner(x + bw, y + bh), live: true, of: this.id, next: null };
      this.shelves[this.shelves.length - 1].on.push(ent); keep(c, ent);
      return ent;
    }
    const t = /** @type {WebGLTexture} */ (gl.createTexture());
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    if (im) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); this.sendBox(im, 0, 0); }
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, /** @type {HTMLCanvasElement} */ (c));
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const area = w * h;
    /** @type {Entry} */ const ent = { t, u0: 0, v0: 0, su: 1, sv: 1, f: this.fno, px: area, b0: ALL0, b1: ALL1, live: true, of: this.id, next: null };
    keep(c, ent); (/** @type {Map<Entry, HTMLCanvasElement | PixelImage>} */ (this.own)).set(ent, c); this.spx += area;
    return ent;
  }
  /**
   * A picture standing d from the lens: an image (or, with none, a solid color) put at x, y, w by h css pixels.
   * @param {HTMLCanvasElement | null} img @param {number[]} r x, y, w, h @param {number} d @param {number} alpha
   * @param {string} [col] @param {number} dpr
   */
  quad(img, r, d, alpha, dpr, col) {
    const [x, y, w, h] = r, x0 = x * dpr, y0 = y * dpr, x1 = (x + w) * dpr, y1 = (y + h) * dpr;
    if (w <= 0 || h <= 0) return;
    this.push(img, [x0, y0, 0, 0, x1, y0, 1, 0, x1, y1, 1, 1, x0, y0, 0, 0, x1, y1, 1, 1, x0, y1, 0, 1],
        col ? rgbOf(col) : WHITE, alpha, d, /** @type {any} */ (img));
  }
  /**
   * Something see-through d from the lens, over what is behind it and never hiding what comes after (mist: a tent it
   * lies halfway along was cut there). @param {() => void} put draws it, with quad
   */
  veil(put) {
    const R = /** @type {[WebGLTexture, number, number, boolean?][]} */ (this.runs), at = /** @type {WebGLTexture} */ (this.atlasTex), n = this.sn / (SPR * 4);
    R.push([at, n, 0, true]); put(); R.push([at, this.sn / (SPR * 4), 0]);
  }
  /**
   * Many solid rectangles standing d from the lens (a near tree's bark, a pixel at a time): one lot of triangles a
   * color. @param {[number, number, number, number, string][]} R x, y, w, h (css pixels), color @param {number} d
   * @param {number} alpha @param {number} dpr
   */
  rects(R, d, alpha, dpr) {
    /** @type {Map<string, number[]>} */ const by = new Map();
    for (const [x, y, w, h, col] of R) {
      if (w <= 0 || h <= 0) continue;
      const x0 = x * dpr, y0 = y * dpr, x1 = (x + w) * dpr, y1 = (y + h) * dpr;
      let T = by.get(col);
      if (!T) by.set(col, (T = []));
      T.push(x0, y0, 0, 0, x1, y0, 1, 0, x1, y1, 1, 1, x0, y0, 0, 0, x1, y1, 1, 1, x0, y1, 0, 1);
    }
    for (const [col, T] of by) this.push(null, T, rgbOf(col), alpha, d, null);
  }
  /** one more picture waiting: its box, and its columns (profs) @param {number} x0 @param {number} y0 @param {number} x1
   * @param {number} y1 @param {(Int16Array & { h?: number }) | null} prof */
  box(x0, y0, x1, y1, prof) {
    const i = /** @type {number} */ (this.bn);
    let B = /** @type {Float64Array} */ (this.boxes);
    if (i + 4 > B.length) { const a = new Float64Array(B.length * 2); a.set(B); this.boxes = B = a; }
    B[i] = x0; B[i + 1] = y0; B[i + 2] = x1; B[i + 3] = y1; this.bn = i + 4;
    (/** @type {(Int16Array | null)[]} */ (this.profs))[i >> 2] = prof;
    if (i + 4 > /** @type {number} */ (this.bm)) this.bm = i + 4;
  }
  /** none waiting (profs' pictures let go of: left in the list, a busy frame's sprites, up to 27 MB of them, were kept
   * until a frame as busy came) */
  noBoxes() { this.profs?.fill(null, 0, /** @type {number} */ (this.bm) >> 2); this.bn = 0; this.bm = 0; }
  /**
   * Triangles standing d from the lens: x, y (canvas pixels), u, v in fours, three a triangle; an image's (or a solid
   * color's, with none), tinted c, at alpha; an image's are the two of a rectangle of it, from its top left around. prof: the image's columns (profileOf), when the triangles are it, upright.
   * @param {HTMLCanvasElement | PixelImage | null} img @param {ArrayLike<number>} T @param {ArrayLike<number>} c @param {number} alpha @param {number} d
   * @param {(Int16Array & { h?: number }) | null} [prof] @param {ArrayLike<number> | null} [Ds] each corner's own distance
   * @param {number} [nT] how many of T's numbers are the triangles' (all of them)
   */
  push(img, T, c, alpha, d, prof = null, Ds = null, nT = T.length) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < nT; i += 4) {
      const x = T[i], y = T[i + 1];
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const W = this.cv.width, H = this.cv.height;
    if (x1 < 0 || y1 < 0 || x0 > W || y0 > H || !(alpha > 0.003)) return;
    const ent = img ? this.spriteEntry(img) : /** @type {Entry} */ (this.whiteEntry), tex = ent.t ?? /** @type {WebGLTexture} */ (this.atlasTex);
    const at = img ? this.row(ent, T[2], T[3], T[10], T[11]) : 0, z1 = 1 / Math.max(d, NEAR), col = pack(c), first = this.sn / (SPR * 4);
    this.svRoom((nT / 12) * SPR * 4);
    const V = (/** @type {Float32Array<ArrayBuffer>} */ (this.sv)), C = (/** @type {Uint32Array<ArrayBuffer>} */ (this.sc));
    let o = this.sn;
    for (let i = 0; i < nT;) { // (written in place: an array made a corner was most of this, a frame)
      const j = i + 12, k = i >> 2;
      // (the next triangle on this one's first and last corners: one more corner, else this one's last again)
      const two = j < nT && T[j] === T[i] && T[j + 1] === T[i + 1] && T[j + 4] === T[i + 8] && T[j + 5] === T[i + 9]
        && T[j + 2] === T[i + 2] && T[j + 3] === T[i + 3] && T[j + 6] === T[i + 10] && T[j + 7] === T[i + 11]
        && (!Ds || (Ds[k + 3] === Ds[k] && Ds[k + 4] === Ds[k + 2]));
      for (let q = 0; q < 4; q++) {
        const e = q < 3 ? i + q * 4 : two ? i + 20 : i + 8;
        V[o] = T[e]; V[o + 1] = T[e + 1]; V[o + 2] = Ds ? 1 / Math.max(Ds[e >> 2], NEAR) : z1; V[o + 3] = alpha;
        C[o + 4] = col; C[o + 5] = at && at + q;
        o += SPR;
      }
      i += two ? 24 : 12;
    }
    this.sn = o;
    const last = (/** @type {[WebGLTexture, number, number][]} */ (this.runs))[(/** @type {[WebGLTexture, number, number][]} */ (this.runs)).length - 1], n = o / (SPR * 4) - first;
    if (last && last[0] === tex && last[1] + last[2] === first) last[2] += n; else (/** @type {[WebGLTexture, number, number][]} */ (this.runs)).push([tex, first, n]);
    this.box(x0, y0, x1, y1, prof);
    const D = /** @type {number[]} */ (this.dirty);
    D[0] = Math.min(D[0], x0); D[1] = Math.min(D[1], y0); D[2] = Math.max(D[2], x1); D[3] = Math.max(D[3], y1);
  }
  /** a sprite's row in this flush's list, times 4: e's part from u0, v0 to u1, v1 (of its whole picture) @param {Entry} e
   * @param {number} u0 @param {number} v0 @param {number} u1 @param {number} v1 */
  row(e, u0, v0, u1, v1) {
    const n = (/** @type {number} */ (this.rn))++, o = n * 8;
    if (o + 8 > (/** @type {Float32Array<ArrayBuffer>} */ (this.rows)).length) { const a = new Float32Array((/** @type {Float32Array<ArrayBuffer>} */ (this.rows)).length * 2); a.set((/** @type {Float32Array<ArrayBuffer>} */ (this.rows))); this.rows = a; }
    const R = (/** @type {Float32Array<ArrayBuffer>} */ (this.rows));
    R[o] = e.u0 + u0 * e.su; R[o + 1] = e.v0 + v0 * e.sv; R[o + 2] = e.u0 + u1 * e.su; R[o + 3] = e.v0 + v1 * e.sv;
    R[o + 4] = (e.b0 << 16) >> 16; R[o + 5] = e.b0 >> 16; R[o + 6] = (e.b1 << 16) >> 16; R[o + 7] = e.b1 >> 16;
    return n * 4;
  }
  /** the list to the GPU, as much of it as there is, its texture left bound */
  sendRows() {
    const gl = this.gl, H = (/** @type {Float32Array<ArrayBuffer>} */ (this.rows)).length / (ROWS * 8);
    gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, /** @type {WebGLTexture} */ (this.rowTex));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); // (numbers, not colors)
    if (this._rowH !== H) { this._rowH = H; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, ROWS * 2, H, 0, gl.RGBA, gl.FLOAT, (/** @type {Float32Array<ArrayBuffer>} */ (this.rows))); }
    else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ROWS * 2, Math.ceil((/** @type {number} */ (this.rn)) / ROWS), gl.RGBA, gl.FLOAT, (/** @type {Float32Array<ArrayBuffer>} */ (this.rows)));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); // (as whatever sends pictures here finds it)
    gl.activeTexture(gl.TEXTURE0);
  }
  /** how light the runners' pictures from here on are drawn: 1 as they are, less in a barn's shade @param {number} k */
  light(k) { LIT = k === 1 ? PACKED_WHITE : pack([k, k * 0.98, k * 0.95]); }
  /**
   * A runner's picture, upright, from (x0, y0) to (x1, y1) (canvas pixels), alpha solid and d off: the corners push has of
   * the two triangles RecCtx.drawImage makes of it, written straight in (a pack's worth a frame).
   * @param {PixelImage} img @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @param {number} alpha @param {number} d
   */
  // eslint-disable-next-line max-params -- called for each runner, every frame
  figure(img, x0, y0, x1, y1, alpha, d) {
    if (x1 < 0 || y1 < 0 || x0 > this.cv.width || y0 > this.cv.height || !(alpha > 0.003)) return;
    const ent = this.spriteEntry(img), at = this.row(ent, 0, 0, 1, 1), z1 = 1 / Math.max(d, NEAR), low = this.below;
    this.svRoom(SPR * 8);
    const V = (/** @type {Float32Array<ArrayBuffer>} */ (this.sv)), C = (/** @type {Uint32Array<ArrayBuffer>} */ (this.sc));
    let o = this.sn;
    if (low?.k > 0) {
      // (in the wet ground they run on: the same picture turned over about where they touch it, fading away from their feet, at the distance of the
      // ground there: 1 over that goes evenly down the screen, from none at the level row)
      const Y = 2 * low.y, g = (/** @type {number} */ y) => 1 / Math.max(NEAR, (low.d * (low.y - low.level)) / Math.max(y - low.level, 1) - 0.5);
      for (let q = 0; q < 4; q++) {
        const y = Y - (q > 1 ? y1 : y0);
        V[o] = q === 1 || q === 2 ? x1 : x0; V[o + 1] = y; V[o + 2] = g(y); V[o + 3] = alpha * low.k * (q > 1 ? 1 : 0.12);
        C[o + 4] = LIT; C[o + 5] = at + q; o += SPR;
      }
      this.soil(x0, Y - y1, x1, Y - y0);
    }
    for (let q = 0; q < 4; q++) {
      V[o] = q === 1 || q === 2 ? x1 : x0; V[o + 1] = q > 1 ? y1 : y0; V[o + 2] = z1; V[o + 3] = alpha;
      C[o + 4] = LIT; C[o + 5] = at + q; o += SPR;
    }
    this.laid(/** @type {WebGLTexture} */ (ent.t ?? this.atlasTex), o);
    this.box(x0, y0, x1, y1, /** @type {any} */ (img)); this.soil(x0, y0, x1, y1);
  }
  /**
   * A runner's plain shadow, an oval about (x, y), rx by ry, put on the canvas by m (upright): as RecCtx's ellipse and fill, no path made.
   * @param {number[]} m @param {number} x @param {number} y @param {number} rx @param {number} ry @param {string} css @param {number} alpha @param {number} d
   */
  // eslint-disable-next-line max-params -- called for each runner, every frame
  oval(m, x, y, rx, ry, css, alpha, d) {
    const pr = rx * m[0], n = sidesOf(pr), U = CIRCLES[n] ??= circleOf(n), c = colorOf(css);
    if (!c || !(alpha * c[3] > 0.003)) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i <= n; i++) {
      const X = OV[2 * i] = m[0] * (x + U[2 * i] * rx) + m[4], Y = OV[2 * i + 1] = m[3] * (y + U[2 * i + 1] * ry) + m[5];
      if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
    }
    if (x1 < 0 || y1 < 0 || x0 > this.cv.width || y0 > this.cv.height) return;
    const z1 = 1 / Math.max(d, NEAR), col = pack(c), al = alpha * c[3];
    this.svRoom((n >> 1) * SPR * 4);
    const V = (/** @type {Float32Array<ArrayBuffer>} */ (this.sv)), C = (/** @type {Uint32Array<ArrayBuffer>} */ (this.sc));
    let o = this.sn;
    for (let i = 1; i < n; i += 2) for (let q = 0; q < 4; q++) {
      const e = q ? Math.min(n, i + q - 1) * 2 : 0;
      V[o] = OV[e]; V[o + 1] = OV[e + 1]; V[o + 2] = z1; V[o + 3] = al;
      C[o + 4] = col; C[o + 5] = 0; o += SPR;
    }
    this.laid(/** @type {WebGLTexture} */ (this.atlasTex), o);
    this.box(x0, y0, x1, y1, null); this.soil(x0, y0, x1, y1);
  }
  /**
   * A shape of one color, its corners in P (canvas pixels, x, y, n numbers of them), as push of its triangles: Q has them two at a time, each
   * two's four corners by their place in P. @param {ArrayLike<number>} P @param {number} n @param {ArrayLike<number>} Q @param {string} css @param {number} alpha @param {number} d
   * @param {ArrayLike<number>} D how much nearer than d each corner is, m
   */
  // eslint-disable-next-line max-params -- called for each runner's shadow, every frame
  shade(P, n, Q, css, alpha, d, D) {
    const c = colorOf(css);
    if (!c || !(alpha * c[3] > 0.003)) return;
    let x0 = P[0], y0 = P[1], x1 = x0, y1 = y0;
    for (let i = 2; i < n; i += 2) {
      const x = P[i], y = P[i + 1];
      if (x < x0) x0 = x; else if (x > x1) x1 = x;
      if (y < y0) y0 = y; else if (y > y1) y1 = y;
    }
    if (x1 < 0 || y1 < 0 || x0 > this.cv.width || y0 > this.cv.height) return;
    const col = pack(c), al = alpha * c[3], m = Q.length;
    this.svRoom(m * SPR);
    const V = (/** @type {Float32Array<ArrayBuffer>} */ (this.sv)), C = (/** @type {Uint32Array<ArrayBuffer>} */ (this.sc));
    let o = this.sn;
    for (let i = 0; i < m; i++) {
      const e = Q[i] * 2;
      V[o] = P[e]; V[o + 1] = P[e + 1]; V[o + 2] = 1 / Math.max(d - D[Q[i]], NEAR); V[o + 3] = al; C[o + 4] = col; C[o + 5] = 0; o += SPR;
    }
    this.laid(/** @type {WebGLTexture} */ (this.atlasTex), o);
    this.box(x0, y0, x1, y1, null); this.soil(x0, y0, x1, y1);
  }
  /** corners written up to o, of a picture in tex: drawn with those before if they are in it too @param {WebGLTexture} tex @param {number} o */
  laid(tex, o) {
    const R = /** @type {any[]} */ (this.runs), first = this.sn / (SPR * 4), n = o / (SPR * 4) - first, last = R[R.length - 1];
    this.sn = o;
    if (last?.[0] === tex && last[1] + last[2] === first) last[2] += n; else R.push([tex, first, n]);
  }
  /** drawn on from (x0, y0) to (x1, y1) @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 */
  soil(x0, y0, x1, y1) {
    const D = /** @type {number[]} */ (this.dirty);
    if (x0 < D[0]) D[0] = x0; if (y0 < D[1]) D[1] = y0; if (x1 > D[2]) D[2] = x1; if (y1 > D[3]) D[3] = y1;
  }
  /** room for n more numbers of vertices @param {number} n */
  svRoom(n) {
    let L = (/** @type {Float32Array<ArrayBuffer>} */ (this.sv)).length;
    if (this.sn + n <= L) return;
    while (this.sn + n > L) L *= 2;
    // (copied as the bytes they are: a color's four, read as a float, need not come back the same)
    const C = new Uint32Array(L); C.set((/** @type {Uint32Array<ArrayBuffer>} */ (this.sc))); this.sc = C; this.sv = new Float32Array(C.buffer);
  }
  /** the list of indices long enough for n pairs of triangles (its VAO bound) @param {number} n */
  quadIndex(n) {
    if ((/** @type {number} */ (this._sibN)) >= n) return;
    const gl = this.gl, m = Math.max(n, (/** @type {number} */ (this._sibN)) * 2, 2048), I = new Uint32Array(m * 6);
    for (let k = 0; k < I.length; k++) I[k] = ((k / 6) | 0) * 4 + QUAD[k % 6];
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW); this._sibN = m;
  }
  /**
   * A flat shape of one color, as push of its triangles (each its first corner and two next to each other), straight from
   * its corners: x, y and distance each, m numbers of X.
   * @param {ArrayLike<number>} X @param {number} m @param {ArrayLike<number>} c @param {number} alpha
   */
  fan(X, m, c, alpha) {
    let x0 = X[0], y0 = X[1], x1 = x0, y1 = y0;
    for (let i = 3; i < m; i += 3) {
      const x = X[i], y = X[i + 1];
      if (x < x0) x0 = x; else if (x > x1) x1 = x;
      if (y < y0) y0 = y; else if (y > y1) y1 = y;
    }
    if (x1 < 0 || y1 < 0 || x0 > this.cv.width || y0 > this.cv.height || !(alpha > 0.003)) return;
    const ent = this.whiteEntry, D = this.dirty, runs = this.runs, nt = m / 3 - 2; // (triangles)
    if (!ent || !(/** @type {Float32Array<ArrayBuffer>} */ (this.sv)) || !D || !runs) return; // (made with the atlas, before anything is drawn)
    const tex = /** @type {WebGLTexture} */ (this.atlasTex);
    if (nt < 1) return;
    this.svRoom(((nt + 1) >> 1) * SPR * 4);
    const V = (/** @type {Float32Array<ArrayBuffer>} */ (this.sv)), C = (/** @type {Uint32Array<ArrayBuffer>} */ (this.sc)), col = pack(c), first = this.sn / (SPR * 4);
    let o = this.sn;
    for (let i = 3; i + 5 < m; i += 6) for (let k = 0; k < 4; k++) { // (two triangles at a time: its first corner, and three next to each other)
      const j = k ? Math.min(i + (k - 1) * 3, m - 3) : 0;
      V[o] = X[j]; V[o + 1] = X[j + 1]; V[o + 2] = 1 / Math.max(X[j + 2], NEAR); V[o + 3] = alpha; C[o + 4] = col; C[o + 5] = 0;
      o += SPR;
    }
    this.sn = o;
    const last = runs[runs.length - 1], n = o / (SPR * 4) - first;
    if (last && last[0] === tex && last[1] + last[2] === first) last[2] += n; else runs.push([tex, first, n]);
    this.box(x0, y0, x1, y1, null);
    if (x0 < D[0]) D[0] = x0; if (y0 < D[1]) D[1] = y0; if (x1 > D[2]) D[2] = x1; if (y1 > D[3]) D[3] = y1;
  }
  /**
   * Whether anything waiting to go over the canvas covers a box (css pixels, as the canvas is drawn; null: not known,
   * so yes): if not, what is drawn there on the canvas now can go first. @param {number[] | null} b @param {number} dpr
   */
  covers(b, dpr) {
    if (this.owed) return true;
    if (!this.sn) return false;
    if (!b) return true;
    const D = /** @type {number[]} */ (this.dirty), x0 = b[0] * dpr, y0 = b[1] * dpr, x1 = b[2] * dpr, y1 = b[3] * dpr;
    if (x1 < D[0] || x0 > D[2] || y1 < D[1] || y0 > D[3]) return false;
    const B = /** @type {Float64Array} */ (this.boxes), n = /** @type {number} */ (this.bn);
    for (let i = 0; i < n; i += 4) {
      if (x1 < B[i] || x0 > B[i + 2] || y1 < B[i + 1] || y0 > B[i + 3]) continue;
      let P = (/** @type {any} */ (this.profs))[i >> 2];
      if (!P) return true;
      if (!(P instanceof Int16Array)) { P = profileOf(P); (/** @type {any} */ (this.profs))[i >> 2] = P; }
      // only where the picture is drawn: the columns of a tree its box takes in, between their top and bottom
      const n = P.length >> 1, sx = n / (B[i + 2] - B[i]), sy = (B[i + 3] - B[i + 1]);
      const ih = P.h ?? 1, c0 = Math.max(0, Math.floor((x0 - B[i]) * sx)), c1 = Math.min(n - 1, Math.ceil((x1 - B[i]) * sx));
      for (let c = c0; c <= c1; c++) {
        if (P[2 * c] < 0) continue;
        const t = B[i + 1] + (P[2 * c] / ih) * sy, b = B[i + 1] + ((P[2 * c + 1] + 1) / ih) * sy;
        if (y1 >= t && y0 <= b) return true;
      }
    }
    return false;
  }
  /** the pictures since the last flush, drawn over the 2D canvas, each pixel hidden by any ground nearer @param
   * {CanvasRenderingContext2D} ctx @param {boolean} [skipClear] true for the final flush of a frame (next frame clears all)
   * @param {boolean} [here] they stay here, for the palette pass done here too (oneGL.js) */
  flush(ctx, skipClear = false, here = false) {
    if (here && this.one) this.one.owed = true;
    const fade = skipClear && this.fading.some((q) => q.a > 0);
    if (!this.sn && !fade) { if (this.owed) this.whole(ctx, skipClear); return; }
    this.flushes++;
    const gl = this.gl, W = this.cv.width, H = this.cv.height;
    gl.viewport(0, 0, W, H);
    if (this.fresh) { gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); this.fresh = false; }
    if (this.sn) this.drawSprites(W, H);
    if (fade) this.drawFading();
    // only the part drawn on goes over (the GL picture's rows run bottom up)
    if (this.owed) { this.dirty = [0, 0, W, H]; this.owed = false; }
    const D = /** @type {number[]} */ (this.dirty), x0 = Math.max(0, Math.floor(D[0])), y0 = Math.max(0, Math.floor(D[1]));
    const x1 = Math.min(W, Math.ceil(D[2])), y1 = Math.min(H, Math.ceil(D[3]));
    if (x1 > x0 && y1 > y0) {
      if (here && this.one) this.one.keep(x0, y0, x1, y1); else this.blitGL(ctx, x0, y0, x1 - x0, y1 - y0);
      if (skipClear) {
        this.fresh = true;
      } else {
        gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, H - y1, x1 - x0, y1 - y0);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.disable(gl.SCISSOR_TEST);
      }
    }
    this.sn = 0; this.rn = 1; (/** @type {[WebGLTexture, number, number][]} */ (this.runs)).length = 0; this.noBoxes();
    const D0 = /** @type {number[]} */ (this.dirty); D0[0] = Infinity; D0[1] = Infinity; D0[2] = -Infinity; D0[3] = -Infinity;
  }
  /** the sprites waiting drawn into the picture @param {number} W @param {number} H its size */
  drawSprites(W, H) {
    const gl = this.gl;
    gl.useProgram(/** @type {WebGLProgram} */ (this.sprog));
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f((/** @type {Record<string, WebGLUniformLocation | null>} */ (this.su)).uSize, W, H);
    gl.activeTexture(gl.TEXTURE0); gl.uniform1i((/** @type {Record<string, WebGLUniformLocation | null>} */ (this.su)).t, 0);
    gl.bindVertexArray(/** @type {WebGLVertexArrayObject} */ (this.svao));
    gl.bindBuffer(gl.ARRAY_BUFFER, /** @type {WebGLBuffer} */ (this.sbuf));
    if ((this._sbufCap ?? 0) < this.sn) {
      this._sbufCap = Math.max(this.sn, (this._sbufCap ?? 0) * 2, 16384);
      gl.bufferData(gl.ARRAY_BUFFER, this._sbufCap * 4, gl.STREAM_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, (/** @type {Uint32Array<ArrayBuffer>} */ (this.sc)), 0, this.sn);
    this.quadIndex(this.sn / (SPR * 4)); this.sendRows();
    for (const [t, f, n, thin] of /** @type {[WebGLTexture, number, number, boolean?][]} */ (this.runs)) {
      if (thin) gl.depthMask(false);
      gl.bindTexture(gl.TEXTURE_2D, t); gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_INT, f * 24);
      if (thin) gl.depthMask(true);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }
  /** the trees the lens is about to go through, in this picture (fadeTrees.js) @returns {import('./fadeTrees.js').Tried[]} */
  fadingNow() {
    const v = this.v, f = v.lastF, cs = v.cs;
    if (!this.fades || cs == null) return [];
    // (over the course before the race it goes its own way: flyCam.js)
    if (v.sc.fly != null) return this.fades.now({ s: cs, back: v.sc.fly - cs, lat: 0, up: 0, cam: v.cam, way: (s) => flyWay(v, s), sight: flySight(v, v.sc.fly) });
    if (!f) return [];
    const back = f.s - cs, up = v.cam.z - Math.max(v.z(cs), v.z(f.s) - 0.4);
    return this.fades.now({ s: cs, back, lat: v.lat, up, cam: v.cam, way: (s) => [...v.side(v.at(s), v.lat), Math.max(v.z(s), v.z(s + back) - 0.4) + up] });
  }
  /** Those trees, over everything else: each one's depth first (its wood's, its leaves'), then its nearest leaves and boughs alone, all of them as much there
   * as each other (drawn straight, the clumps behind showed through the ones in front) */
  drawFading() {
    const gl = this.gl, U = /** @type {Record<string, WebGLUniformLocation | null>} */ (this.uF), t = this.common;
    const B = /** @type {Record<string, WebGLUniformLocation | null>} */ (this.uB);
    gl.useProgram(this.progB); t?.(B); gl.uniform4f(B.uGone, -1, -1, -1, -1); gl.uniform4f(B.uGone2, -1, -1, -1, -1); gl.uniform1i(B.tB, 8);
    gl.useProgram(this.progF); t?.(U); gl.uniform1i(U.tN, 8);
    gl.uniform2f(U.uBias, 0, 0); gl.uniform3f(U.uRope, 0, 0, 0);
    gl.activeTexture(gl.TEXTURE8);
    gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const q of this.fading) {
      if (!(q.a > 0) || !q.box.length) continue;
      const m = q.vao ??= this.fadeMesh(q);
      this.touch(q.box);
      for (const color of [false, true]) {
        gl.colorMask(color, color, color, color); if (color) gl.enable(gl.BLEND); else gl.disable(gl.BLEND);
        if (m.wood) {
          gl.useProgram(this.progF); gl.bindTexture(gl.TEXTURE_2D, this.noiseTex); gl.uniform1f(U.uLeft, q.a); gl.bindVertexArray(m.wood.vao);
          if (q.I.length) gl.drawElements(gl.TRIANGLES, q.I.length, gl.UNSIGNED_INT, 0);
          if (q.L.length) gl.drawElements(gl.LINES, q.L.length, gl.UNSIGNED_INT, q.I.length * 4);
        }
        if (m.leaves) {
          gl.useProgram(this.progB); gl.bindTexture(gl.TEXTURE_2D, this.brushT); gl.uniform1f(B.uLeft, q.a); gl.bindVertexArray(m.leaves.vao);
          gl.drawElements(gl.TRIANGLES, q.C.I.length, gl.UNSIGNED_INT, 0);
        }
      }
    }
    gl.bindVertexArray(null); gl.disable(gl.BLEND);
  }
  /** what of the picture has a tree in it is drawn on (dirty) @param {Float32Array} B its box: least x, y, z, most x, y, z */
  touch(B) {
    const v = this.v, c = v.cam, k = this.dpr, D = /** @type {number[]} */ (this.dirty);
    for (let i = 0; i < 8; i++) {
      const x = B[i & 1 ? 3 : 0] - c.x, y = B[i & 2 ? 4 : 1] - c.y, z = B[i & 4 ? 5 : 2] - c.z, f = x * v.cy_ + y * v.sy_, d = f * v.cp_ - z * v.sp_;
      if (d < NEAR) { D[0] = 0; D[1] = 0; D[2] = this.cv.width; D[3] = this.cv.height; return; }
      const X = (v.cx + v.F * (x * v.sy_ - y * v.cy_) / d) * k, Y = (v.cyS - v.F * (f * v.sp_ + z * v.cp_) / d) * k;
      D[0] = Math.min(D[0], X - 2); D[1] = Math.min(D[1], Y - 2); D[2] = Math.max(D[2], X + 2); D[3] = Math.max(D[3], Y + 2);
    }
  }
  /** one tree's mesh by itself @param {import('./fadeTrees.js').Tried} q */
  fadeMesh(q) {
    const I = new Uint32Array(q.I.length + q.L.length); I.set(q.I); I.set(q.L, q.I.length);
    return { wood: I.length ? drive(this.vaoOf(q.V, I)) : null, leaves: q.C.I.length ? drive(this.vaoOf(q.C.V, q.C.I, null, true)) : null };
  }
  /** @param {import('./fadeTrees.js').Tried} q */
  dropFade(q) { const gl = this.gl; for (const m of [q.vao.wood, q.vao.leaves]) if (m) { gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vb); gl.deleteBuffer(m.eb); } q.vao = null; }
  /** the ground copied over with no sprites on it (copyTest.js) @param {CanvasRenderingContext2D} ctx @param {boolean} last */
  whole(ctx, last) {
    const gl = this.gl;
    this.owed = false; this.blitGL(ctx, 0, 0, this.cv.width, this.cv.height);
    if (last) { this.fresh = true; return; }
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  }
  /**
   * Copy region [x0, y0, w, h] (top-down canvas pixels) from the WebGL canvas onto ctx.
   * On software WebGL, readPixels into a pure-CPU staging canvas so drawing onto Scene.art
   * does not permanently promote art into Chromium OOP-R GPU mode (which made getImageData 50x slower).
   * @param {CanvasRenderingContext2D} ctx @param {number} x0 @param {number} y0 @param {number} w @param {number} h
   */
  blitGL(ctx, x0, y0, w, h) {
    this.copies++;
    if (!this.softGL) {
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
      ctx.drawImage(this.cv, x0, y0, w, h, x0, y0, w, h);
      ctx.restore();
      return;
    }
    const gl = this.gl, H = this.cv.height, n = w * h * 4;
    if (!this._rb || this._rb.length < n) {
      this._rb = new Uint8Array(n);
      this._rb32 = new Uint32Array(this._rb.buffer);
    }
    gl.readPixels(x0, H - y0 - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, this._rb);
    let st = this._st;
    if (!st || st.width < w || st.height < h) {
      st = this._st = document.createElement('canvas');
      st.width = Math.max(w, this.cv.width); st.height = Math.max(h, this.cv.height);
      this._stx = /** @type {CanvasRenderingContext2D} */ (st.getContext('2d', { willReadFrequently: true }));
      this._sti = this._stx.createImageData(st.width, st.height);
      this._sti32 = new Uint32Array(this._sti.data.buffer);
    }
    const dst32 = /** @type {Uint32Array} */ (this._sti32), src32 = /** @type {Uint32Array} */ (this._rb32), sw = st.width;
    for (let r = 0; r < h; r++) {
      let si = (h - 1 - r) * w, di = r * sw;
      for (let c = 0; c < w; c++, si++, di++) {
        const v = src32[si], a = v >>> 24;
        if (a === 255) { dst32[di] = v; }
        else if (a === 0) { dst32[di] = 0; }
        else {
          const k = 255 / a;
          const rr = Math.min(255, ((v & 255) * k + 0.5) | 0);
          const gg = Math.min(255, (((v >>> 8) & 255) * k + 0.5) | 0);
          const bb = Math.min(255, (((v >>> 16) & 255) * k + 0.5) | 0);
          dst32[di] = (a << 24) | (bb << 16) | (gg << 8) | rr;
        }
      }
    }
    /** @type {CanvasRenderingContext2D} */ (this._stx).putImageData(/** @type {ImageData} */ (this._sti), 0, 0, 0, 0, w, h);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    ctx.drawImage(st, 0, 0, w, h, x0, y0, w, h);
    ctx.restore();
  }

  /**
   * A program compiled and linked, not yet asked whether that worked (linked does). @param {string} vs @param {string} fs
   * @param {(p: WebGLProgram) => void} [bind] before it's linked (its attributes' places)
   */
  link(vs, fs, bind) {
    const gl = this.gl, p = /** @type {WebGLProgram} */ (gl.createProgram());
    for (const [type, src] of /** @type {[number, string][]} */ ([[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]])) {
      const s = /** @type {WebGLShader} */ (gl.createShader(type));
      gl.shaderSource(s, src); gl.compileShader(s);
      gl.attachShader(p, s);
    }
    bind?.(p);
    gl.linkProgram(p);
    return p;
  }
  /** a program begun by link, once it's checked: its shaders compiled and it linked, else an error with why
   * @param {WebGLProgram} p */
  linked(p) {
    const gl = this.gl;
    if (gl.getProgramParameter(p, gl.LINK_STATUS)) return p;
    for (const s of gl.getAttachedShaders(p) ?? []) if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(String(gl.getShaderInfoLog(s)));
    throw new Error(String(gl.getProgramInfoLog(p)));
  }
  /** whether a program begun by link is done compiling and linking (always, where that can't be asked) @param {WebGLProgram} p */
  done(p) { return !this.par || !!this.gl.getProgramParameter(p, this.par.COMPLETION_STATUS_KHR); }
  /** @param {string} vs @param {string} fs @param {'solid' | 'lace' | 'fade' | 'tree' | 'car' | 'brush' | 'water'} [kind] */
  program(vs, fs, kind = 'solid') {
    const p = this.link(vs, fs);
    if (!this.par) this.uniforms(this.linked(p), kind); // (else once it's done: linkSteps)
    return p;
  }
  /** the ground's program's uniforms, once it's linked @param {WebGLProgram} p @param {'solid' | 'lace' | 'fade' | 'tree' | 'car' | 'brush' | 'water' | 'wet'} [kind] */
  uniforms(p, kind = 'solid') {
    const gl = this.gl;
    if (kind === 'lace' || kind === 'fade') {
      /** @type {Record<string, WebGLUniformLocation | null>} */ const U = {};
      if (kind === 'lace') this.uL = U; else this.uF = U;
      for (const k of ['uGone', 'uGone2', 'uLeft', 'uCam', 'uRot', 'uLens', 'uSize', 'uBias', 'uSky', 'uFog', 'uSun', 'uSnowC', 'uRope', 'tN']) {
        U[k] = gl.getUniformLocation(p, k);
      }
      return;
    }
    if (kind === 'water') {
      /** @type {Record<string, WebGLUniformLocation | null>} */ this.uW = {};
      for (const k of ['uCam', 'uRot', 'uLens', 'uSize', 'uBias', 'uSky', 'uFog', 'uSun', 'uSnowC', 'uLow', 'uDeep', 'uGold', 'uPath', 'uBank', 'uTime', 'uEdge', 'uThin']) this.uW[k] = gl.getUniformLocation(p, k);
      return;
    }
    if (kind === 'tree' || kind === 'car' || kind === 'brush') {
      /** @type {Record<string, WebGLUniformLocation | null>} */ const U = {};
      if (kind === 'tree') this.uT = U; else if (kind === 'car') this.uCar = U; else this.uB = U;
      for (const k of ['uCam', 'uRot', 'uLens', 'uSize', 'uSky', 'uFog', 'uSun', 'uSnowC', 'tB', 'uGone', 'uGone2', 'uLeft']) {
        U[k] = gl.getUniformLocation(p, k);
      }
      return;
    }
    /** @type {Record<string, WebGLUniformLocation | null>} */ const U = {};
    if (kind === 'wet') this.uWets = U; else this.uNow = this.u = U;
    for (const k of ['uCam', 'uRot', 'uLens', 'uSize', 'uBias', 'uThin', 'uWorn', 'uSky', 'uFog', 'uSun', 'uSnowC', 't0', 't1', 't2', 't3', 'tP',
      'uPh', 'uPg', 'uUse', 'uGrid', 'uGridSz', 'gA', 'gB', 'uSh', 'tSh', 'uRf', 'uRn', ...(kind === 'wet' ? WET_UNIFORMS : [])]) {
      U[k] = gl.getUniformLocation(p, k);
    }
  }
  /** the wet's program (wetGround.js), begun the first time it is asked for: null until it is done @returns {WebGLProgram | null} */
  wetProg() {
    const p = (this.progWet ??= this.link(VS_S, wetShader(FS)));
    if (!this.uWets) { if (!this.done(p)) return null; this.uniforms(this.linked(p), 'wet'); }
    return p;
  }
  /** 64x64 tiled RGBA noise texture for 1-fetch 3D value noise in FS_LACE (G stores next z-slice at +37,+17) */
  makeNoiseTex() {
    const gl = this.gl, N = 64, base = new Uint8Array(N * N), data = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let h = Math.imul((x * 374761393 + y * 668265263) ^ 0x5bd1e995, 2246822519) >>> 0;
      h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
      base[y * N + x] = (h >>> 24) & 255;
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 4;
      data[o] = base[y * N + x];
      data[o + 1] = base[((y + 17) & 63) * N + ((x + 37) & 63)];
      data[o + 2] = 0; data[o + 3] = 255;
    }
    const t = /** @type {WebGLTexture} */ (gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }
  /** its programs made ready, and each used once: they need nothing of the land @returns {Generator<unknown, void>} */
  *firstSteps() {
    const sc = this.v.sc;
    if (!(yield* this.linkSteps())) return;
    if (wetness(sc.race?.weather, sc.course.weather) > 0) while (!this.wetProg()) yield WAIT; // (already wet; else once it rains)
    yield* this.firstDraws();
    // (a flush alone was put off till something was read back, two seconds later: with a fence asked about, it is begun)
    const gl = this.gl, f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (f) { gl.clientWaitSync(f, gl.SYNC_FLUSH_COMMANDS_BIT, 0); gl.deleteSync(f); }
  }
  /** the same begun while the land is still being worked out (chase.js warmUp): with no graphics card the GPU is at it for half a second,
   * and what is read back from it later waited on it. @returns {boolean} whether there is more to do now */
  soon() {
    if (!this.first) return false;
    const r = this.first.next();
    if (r.done) this.first = null;
    return r.value !== WAIT;
  }
  /**
   * The programs compiled off the page's thread (par), waited for a frame at a time while they're compiled, then checked
   * (an error, as compiling at once would have thrown, ends the 3D ground: drawn without it).
   * @returns {Generator<unknown, boolean>} false: it failed
   */
  *linkSteps() {
    if (!this.par) return true;
    while (!this.done(this.prog) || !this.done(this.progL) || !this.done(this.progT) || !this.done(this.progF) || !this.done(this.progC) || !this.done(this.progB) || (this.progW && !this.done(this.progW))) yield WAIT;
    try {
      this.uniforms(this.linked(this.prog), 'solid');
      this.uniforms(this.linked(this.progL), 'lace');
      this.uniforms(this.linked(this.progT), 'tree');
      this.uniforms(this.linked(this.progF), 'fade');
      this.uniforms(this.linked(this.progC), 'car');
      this.uniforms(this.linked(this.progB), 'brush');
      if (this.progW) this.uniforms(this.linked(this.progW), 'water');
    } catch (e) { console.warn('3D ground unavailable', e); this.lost = true; return false; }
    return true;
  }

  /** a texture from a tile canvas, repeating, mipmapped (far off it is its own average: no shimmer) @param {HTMLCanvasElement} c */
  texture(c) {
    const gl = this.gl, t = /** @type {WebGLTexture} */ (gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, this.softGL ? gl.LINEAR_MIPMAP_NEAREST : gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (!this.softGL) {
      const an = gl.getExtension('EXT_texture_filter_anisotropic');
      if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }
    return t;
  }

  /**
   * A mesh from its vertices: position, color, texture weights and normal (3 + 3 + 4 + 3 floats each), and triangles.
   * @param {Float32Array} V @param {Uint32Array} I @param {WebGLTexture[]} tex @param {[number, number]} bias
   */
  mesh(V, I, tex, bias, prim = 3, origin = /** @type {number[] | null} */ (null)) { return drive(this.meshSteps(V, I, tex, bias, prim, origin)); }
  /**
   * mesh(), a piece at a time: its pieces worked out on the worker (buildJobs.js parts), sent up a slice at a time.
   * @param {Float32Array} V @param {Uint32Array} I @param {WebGLTexture[]} tex @param {[number, number]} bias
   * @param {number} [prim] @param {number[] | null} [origin] @param {boolean} [faced] closed things: those of its faces that look away not sent @returns {Generator<unknown, Mesh>}
   */
  // eslint-disable-next-line max-params -- mesh()'s own
  *meshSteps(V, I, tex, bias, prim = 3, origin = /** @type {number[] | null} */ (null), faced = false) {
    // the pieces: where the triangles may be drawn in any order (each hides what's behind it), by square of land;
    // else (the course over itself in a fixed order, the rope's lines) in their own order, a run at a time
    // (origin: by square of a fixed grid, whatever it is, so two meshes' pieces line up square for square)
    const free = (prim === 3 && bias[0] <= 0) || !!origin;
    if (prim === 3 && bias[0] > 0) yield* this.lies(V, I);
    const r = yield* this.wait(this.job('parts', faced ? [V, I, prim, free, origin, true] : [V, I, prim, free, origin]));
    return yield* this.meshOf(V, r, tex, bias);
  }
  /**
   * A mesh from its corners and its pieces (buildJobs.js parts), sent up. @param {Float32Array} V
   * @param {import('./buildJobs.js').MeshParts} r @param {WebGLTexture[]} tex @param {[number, number]} bias
   * @param {WebGLBuffer | null} [vb] its corners already up @returns {Generator<unknown, Mesh & { vb: WebGLBuffer }>}
   */
  *meshOf(V, r, tex, bias, vb = null) {
    const o = yield* this.vaoOf(V, r.I, vb);
    return { vao: o.vao, n: r.I.length, tex, bias, parts: r.P, keys: r.K, use: r.use, faces: r.F, vb: o.vb, eb: o.eb };
  }

  /**
   * A grid of the land as a mesh drawn coarser far off (groundLod.js): its corners V (nx by ny, C meters apart on
   * its spacing), which cells are on the grid's spacing (even: a0, b0, a1, b1; the rest drawn in full), which are drawn.
   * Its indices are this frame's, put together as it is drawn (drawGrid).
   * @param {Float32Array} V @param {{ nx: number, ny: number, C: number, even: number[], mask: Uint8Array | null }} o mask: per cell, whether it is drawn (none: every one)
   * @param {WebGLTexture[]} tex @param {[number, number]} bias @returns {Generator<unknown, Mesh>}
   */
  *gridMesh(V, o, tex, bias) {
    const { nx, ny, C, even } = o, gl = this.gl, B = Math.max(2, Math.min(16, 2 ** Math.round(Math.log2(64 / C)))); // (blocks about 64 m across)
    // (only the full grid, until where things lie on it is known: buildSteps makes the rest; on the worker, with
    // which tiles each block looks up, and the grid as textures: buildJobs.js gridJob)
    const { L, use, tex: t0 } = yield* this.wait(this.job('gridJob', [V, { nx, ny, even, B, mark: null, full: true, mask: o.mask,
      first: true, maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE) }]));
    yield;
    const { vao, eb } = yield* this.vaoOf(V, null);
    yield;
    const P = L.P, NB = P.length / 8;
    const t = t0 ? yield* this.gridTextures(t0, nx, ny) : null, e = even[0], f = even[1];
    /** @type {Grid} */ const grid = { L, V: /** @type {Float32Array | null} */ (t ? V : null), mark: new Uint8Array((nx - 1) * (ny - 1)),
      lev: new Int8Array(NB), see: new Uint8Array(NB), vao, eb, ix: null, tA: t?.[0] ?? null, tB: t?.[1] ?? null,
      x0: V[(f * nx + e) * 13] - e * C, y0: V[(f * nx + e) * 13 + 1] - f * C, C, nx, ny, o: { ...o, B } };
    // (its room for a frame's indices: once its levels are made, gridLevels; now, if it is to be drawn only in full)
    if (!t) this.room(grid, /** @type {Uint8Array} */ (use));
    return { vao, n: L.I.length, tex, bias, parts: P, use: /** @type {Uint8Array} */ (use), grid };
  }

  /**
   * A grid's colors, weights and slopes as two textures (from buildJobs.js gridJob's numbers), for the shader to work
   * out a coarse block's pixels from as the full grid has them (uGrid), sent up a slice of rows at a time.
   * @param {Uint8Array[]} AB @param {number} nx @param {number} ny @returns {Generator<unknown, WebGLTexture[]>}
   */
  *gridTextures(AB, nx, ny) {
    const gl = this.gl, rows = Math.max(1, Math.floor(UPLOAD / (nx * 4))), out = [];
    for (let ti = 0; ti < AB.length; ti++) {
      const u8 = AB[ti], t = /** @type {WebGLTexture} */ (gl.createTexture());
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, nx, ny, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      for (let j = 0; j < ny; j += rows) {
        const h = Math.min(rows, ny - j);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, j, nx, h, gl.RGBA, gl.UNSIGNED_BYTE, u8, j * nx * 4);
        yield;
      }
      out.push(t);
    }
    return out;
  }

  /** room in a grid's buffer of indices for the most a frame can draw: every block at its largest level, and a
   * filler along each side @param {Grid} g @param {Uint8Array} use its blocks' tiles (Mesh.use) */
  room(g, use) {
    const gl = this.gl;
    g.ix = new GridIndex(g.L, use, g.o.B);
    gl.bindVertexArray(g.vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.eb);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.ix.buf.byteLength, gl.DYNAMIC_DRAW);
    gl.bindVertexArray(null);
  }

  /** mark the venue's land's cells (a grid, landMesh) where the one ground is drawn over it @param {Grid} g */
  under(g) {
    const G = /** @type {Ground} */ (/** @type {unknown} */ (this.v.gnd)), cx = g.nx - 1, cy = g.ny - 1;
    const a0 = Math.floor((G.x0 - g.x0) / g.C) - 1, a1 = Math.floor((G.x0 + G.nx * G.C - g.x0) / g.C) + 1;
    const b0 = Math.floor((G.y0 - g.y0) / g.C) - 1, b1 = Math.floor((G.y0 + G.ny * G.C - g.y0) / g.C) + 1;
    for (let b = Math.max(0, b0); b <= Math.min(cy - 1, b1); b++) for (let a = Math.max(0, a0); a <= Math.min(cx - 1, a1); a++) g.mark[b * cx + a] = 1;
  }

  /**
   * Mark the land's cells that something lies on (the course, a trail, a road: a decal, Mesh.bias), so no coarse
   * square stands over it there (groundLod.js). @param {Float32Array} V @param {Uint32Array} I
   */
  *lies(V, I) {
    for (const m of this.meshes) {
      const g = m.grid;
      if (!g?.V) continue;
      const cx = g.nx - 1, cy = g.ny - 1;
      for (let k = 0; k + 2 < I.length; k += 3) {
        if (k && !(k % 6000)) yield;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let t = 0; t < 3; t++) {
          const o = I[k + t] * 13, x = V[o], y = V[o + 1];
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
        // (row by row of cells, the cells it crosses, and one each side)
        const b0 = Math.max(0, Math.floor((y0 - g.y0) / g.C) - 1), b1 = Math.min(cy - 1, Math.floor((y1 - g.y0) / g.C) + 1);
        for (let b = b0; b <= b1; b++) {
          const [xa, xb] = across(V, I, k, g.y0 + (b - 1) * g.C, g.y0 + (b + 2) * g.C);
          const a0 = Math.max(0, Math.floor((xa - g.x0) / g.C) - 1), a1 = Math.min(cx - 1, Math.floor((xb - g.x0) / g.C) + 1);
          for (let a = a0; a <= a1; a++) g.mark[b * cx + a] = 1;
        }
      }
    }
  }

  /** the ground's meshes, a piece at a time (a generator) @returns {Generator<unknown, void>} */
  *buildSteps() {
    const v = this.v, sc = v.sc, th = sc.theme, G = /** @type {any} */ (v.gnd);
    this.land = landOf(v);
    // (the worker's jobs first (buildJobs.js), so it works on them while the page makes the rest: how near the ground's
    // corners are to the course, the roads and buildings around it (OpenStreetMap), the trees)
    const nearJ = this.nearJob(), osmJ = this.osmJob();
    const Lp = lidarOf(sc.course.id), im = Lp?.photo, noPhoto = !im || /** @type {any} */ (globalThis).__noPhoto;
    const photoJ = !noPhoto && Lp?.bytes && workerOn() ? this.job('photoBytes', [Lp.bytes]) : null; // (its pixels: sent up whole from the picture, the page stood still for it)
    if (!noPhoto) yield* this.photoTintSteps(); // (first: photoPix, for the trees, changes it)
    if (v.aTrees?.size) artSoon();
    const treeJ = yield* this.treeJob(), bldJ = this.bldJob();
    const T = cached(`tiles|${v.scn?.bk ?? sc.course.id}`, () => makeTiles(th, sc.gfx === 'real', v.scn?.seed ?? 1));
    yield;
    const { tex } = this;
    for (const [k, c] of Object.entries(T)) { tex[k] = this.texture(c); yield; }
    while (this.first) { const r = this.first.next(); if (r.done) this.first = null; else yield r.value; } // (the programs, before the first mesh's corners are laid out for them)
    if (this.lost) return;
    this.photo = yield* this.photoOf(photoJ);
    yield;
    this.grass?.begin(); this.fans?.begin();
    const near = yield* this.wait(nearJ);
    this.meshes.push({ ...yield* this.groundMesh(near, [tex.verge, tex.litter, tex.verge, tex.verge]), photo: true });
    yield;
    if (v.terrain) this.meshes.push({ ...yield* this.landMesh(near, [tex.verge, tex.litter, tex.verge, tex.verge]), photo: true });
    yield;
    const treeMeshes = yield* this.treeMeshes(treeJ);
    const grassJ = this.grassJobs(G, near); yield* this.leafJobs(); // (the workers have only small things now, till the land's levels)
    yield;
    // (its grass in the ground's own grain: in the trampled grass's, lighter, the course was a fifth brighter than the
    // field around it, a pale band with hard edges)
    const lay = [tex.verge, tex.dirt, tex.mud, tex.grit], mapped = yield* this.mappedMesh(false, lay), under = yield* this.layMesh(false, lay);
    if (mapped) this.meshes.push({ ...mapped, how: 1, wets: true });
    if (under) this.meshes.push({ ...under, how: 1, wets: true });
    this.meshes.push({ ...yield* this.courseMesh(lay), of: 'course', how: 2, wets: true });
    const across = yield* this.mappedMesh(true, lay), over = yield* this.layMesh(true, lay);
    if (across) this.meshes.push({ ...across, how: 1, wets: true });
    if (over) this.meshes.push({ ...over, how: 1, wets: true });
    for (const o of tracksOf(v)) this.meshes.push({ ...yield* this.ovalMesh(o, [tex.verge, tex.dirt, tex.mud, tex.grit]), how: 1, wets: true }); // (over the course, which ends at its edge)
    yield;
    const trails = mtsacTrails(v);
    if (trails.length) this.meshes.push(yield* this.trailMesh(trails, [tex.trample, tex.dirt, tex.mud, tex.grit]));
    yield;
    const lines = yield* this.mappedPaint([tex.trample, tex.dirt, tex.mud, tex.grit]);
    if (lines) this.meshes.push(lines);
    const paint = yield* this.paintMesh([tex.trample, tex.dirt, tex.mud, tex.grit]);
    const onRoads = roadPaint(v).length > 0; // (on the mapped roads: over them)
    if (paint && !onRoads) this.meshes.push(paint);
    for (const o of tracksOf(v)) this.meshes.push(yield* this.marksMesh(o, [tex.trample, tex.dirt, tex.mud, tex.grit]));
    // the roads and houses around the course (OpenStreetMap), on the land as drawn, and the traffic on the highways
    if (osmJ) {
      const none = [tex.verge, tex.verge, tex.verge, tex.verge];
      const { R, W } = yield* this.wait(osmJ);
      if (W?.I.length) this.meshes.push({ ...yield* this.meshSteps(W.V, W.I, none, [0.0014, 0.025]), water: true, how: 0 });
      if (W?.bank.I.length) this.meshes.push({ ...yield* this.meshSteps(W.bank.V, W.bank.I, none, [0.003, 0.2]), water: true, how: 0, thin: [0.22, 0.29, 0.25] });
      if (R.road.I.length) this.meshes.push({ ...yield* this.meshSteps(R.road.V, R.road.I, none, [0.002, 0.035]), worn: true, wets: true, how: 0 });
      // (its lines are a few centimeters wide: past a couple of hundred meters under a tenth of a pixel, specks that came
      // and went, and a good part of the triangles drawn; so drawn only nearer than that)
      if (R.paint.I.length) this.meshes.push({ ...yield* this.meshSteps(R.paint.V, R.paint.I, none, [0.0026, 0.045]), near: LINES });
      if (paint && onRoads) this.meshes.push(paint);
      yield;
      // (each closed, wound outward: its far sides never show; and the bridges the roads are on)
      if (R.held.I.length) this.meshes.push({ ...yield* this.meshSteps(R.held.V, R.held.I, none, [0, 0]), solid: true });
      if (R.lanes.length) {
        yield;
        const clear = v.clearOf(), T = new Traffic(R.lanes);
        yield;
        yield* T.underSteps(R.lanes, (x, y) => !clear(x, y, 0.8));
        this.traffic = this.trafficMesh(T);
        yield;
      }
    }
    for (const m of treeMeshes) this.meshes.push(m);
    yield* this.structMesh(tex.grit); // the stands, bridges, buildings, tents
    for (const late of [false, true]) {
      const rope = yield* this.ropeMesh([tex.verge, tex.verge, tex.verge, tex.verge], late);
      if (rope) this.meshes.push(rope);
    }
    yield;
    yield* this.gridLevels(this.restSteps(G, grassJ, bldJ));
    this.grassMask();
  }
  /**
   * What is made while the workers make the land's coarser levels: what the ground hides, the houses, what the grass stands on. @param {Ground} G
   * @param {import('./buildPool.js').Job[]} grassJ @param {import('./buildPool.js').Job | null} bldJ @returns {Generator<unknown, void>}
   */
  *restSteps(G, grassJ, bldJ) {
    const v = this.v;
    const hide = new GroundHide(G, v.terrain ? 15 : 0); // (the ground as groundMesh draws it)
    yield* hide.steps();
    this.hide = hide;
    yield;
    // the houses around it, each closed (the workers' last job: waited for last)
    const B = bldJ && (yield* this.wait(bldJ)), vg = this.tex.verge;
    if (B?.I.length) this.meshes.push({ ...yield* this.meshSteps(B.V, B.I, [vg, vg, vg, vg], [0, 0]), solid: true, how: 0, behind: true });
    yield;
    yield* this.feetSteps();
    // (asked for last, while a worker made it; drawn after the trees: a crown or a trunk before it hides it, and not its gaps them)
    if (this.crownJ) { this.meshes.push(yield* this.crownMesh()); this.crownJ = null; }
    if (this.underJ) this.meshes.push(...yield* this.underMeshes(yield* this.wait(this.underJ)));
    // the grass on all of it (grassGL.js)
    for (const j of grassJ) { this.grass.land(yield* this.wait(j)); yield; }
  }
  /** the land the grass stands on, the course's and the venue's, asked for @param {Ground} G @param {{ dist: Float32Array, woods: Float32Array }} near */
  grassJobs(G, near) {
    const v = this.v, T = v.terrain, x1 = G.x0 + G.nx * G.C, y1 = G.y0 + G.ny * G.C, e = T ? 60 : 0, own = [G.x0 + e, G.y0 + e, x1 - e, y1 - e];
    const of = (/** @type {Pick<Ground, 'x0' | 'y0' | 'C' | 'nx' | 'ny' | 'Z'>} */ q) => ({ x0: q.x0, y0: q.y0, C: q.C, nx: q.nx, ny: q.ny, Z: q.Z });
    if (!this.grass) return [];
    return [this.job('grassLand', [of(G), { dist: near.dist, woods: near.woods }, own, !!v.scn?.th.dry]), ...(T ? [this.job('grassLand', [of(T), null, own])] : [])];
  }
  /** the fans far off, over the ground drawn, and their colors left as they are (standers.js) @param {number} dpr @param {boolean} on */
  drawFans(dpr, on) {
    const v = this.v, K = v.stand?.far, q = v.sc.quant;
    if (!on || !K || v.sc.course.track || !v.sc.pixel) return;
    if (q && K.cols.length && !q.has(K.cols[0])) for (const c of K.cols) q.keep(c);
    this.fans.draw(K, v, { w: this.cv.width, h: this.cv.height, dpr, za: +Z_A, zb: +Z_B, cs: v.cs ?? 0 });
  }
  /** the floors of what is built there, for the grass to keep off @returns {Generator<unknown, void>} */
  *feetSteps() {
    /** @type {number[]} */ const V = [], /** @type {number[]} */ I = [];
    for (const s of this.v.structs ?? []) if (FLOORED.has(s.kind)) for (const f of s.foot) {
      const b = V.length / 13;
      for (const [x, y] of f) V.push(x, y, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);
      for (const t of triangles(f.map(([x, y]) => /** @type {[number, number, number]} */ ([x, y, 0])))) I.push(b + t);
    }
    if (!I.length) return;
    const { vao, eb } = yield* this.vaoOf(Float32Array.from(V), Uint32Array.from(I));
    this.feet = { vao, eb, n: I.length, how: 0 };
  }
  /** @type {{ vao: WebGLVertexArrayObject, eb: WebGLBuffer | null, n: number, how: number } | undefined} */ feet;
  /** where the grass may stand: not on what lies on the ground */
  grassMask() {
    const on = this.meshes.filter((m) => m.how !== undefined).map((m) => ({ vao: m.vao, eb: m.eb, n: m.n, how: /** @type {number} */ (m.how) }));
    if (this.feet) on.push(this.feet);
    this.grass?.mask(on, this.v.scn?.aerial);
  }

  /**
   * What another race over the land has otherwise made again, in the place of what was there: the course (the water lying on it), and
   * what stands by it (the teams' tents). @param {boolean} course @param {boolean} built @returns {Generator<unknown, void>}
   */
  *redo(course, built) {
    const { tex } = this, was = this.meshes, /** @type {Mesh[]} */ made = [];
    this.meshes = made;
    try {
      if (course) made.push({ ...yield* this.courseMesh([tex.verge, tex.dirt, tex.mud, tex.grit]), of: 'course', how: 2, wets: true });
      if (built) yield* this.structMesh(tex.grit);
    } finally { this.meshes = was; }
    const gl = this.gl;
    this.meshes = was.map((m) => {
      const n = m.of && made.find((o) => o.of === m.of);
      if (!n) return m;
      gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vb ?? null); gl.deleteBuffer(m.eb ?? null);
      return n;
    });
    if (course) this.grassMask();
  }
  /** the land's coarser levels, now that where things lie on it is known (and the venue's land: not over the one
   * ground's, where they overlap, which is drawn in front of it) @param {Generator<unknown, void>} meanwhile what is made while the workers make them
   * @returns {Generator<unknown, void>} */
  *gridLevels(meanwhile) {
    /** @type {[Grid, import('./buildPool.js').Job][]} */ const jobs = [];
    for (const m of this.meshes) {
      const g = m.grid;
      if (!g?.V) continue;
      if (m.back) this.under(g);
      const { nx, ny, even, B, mask } = g.o;
      jobs.push([g, this.job('gridJob', [g.V, { nx, ny, even, B, mask, mark: g.mark }])]);
    }
    yield* meanwhile;
    for (const [g, j] of jobs) {
      const { L } = yield* this.wait(j);
      // (the same blocks: the tiles each looks up as before)
      g.L = L; g.lev = new Int8Array(L.kind.length); g.see = new Uint8Array(L.kind.length); g.V = null;
      const m = /** @type {Mesh} */ (this.meshes.find((e) => e.grid === g));
      m.n = L.I.length;
      this.room(g, /** @type {Uint8Array} */ (m.use));
      yield;
    }
  }

  /** the traffic's mesh: one box's corners (which corner, foot or top, which face), and a buffer of the boxes, filled afresh
   * each frame @param {Traffic} T */
  trafficMesh(T) {
    const gl = this.gl, vao = /** @type {WebGLVertexArrayObject} */ (gl.createVertexArray());
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(CAR.flatMap((f, k) => f.flatMap((c) => [c & 3, c >> 2, k]))), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, T.V.byteLength, gl.DYNAMIC_DRAW);
    for (const [loc, n, off] of [[1, 4, 0], [2, 4, 4], [3, 4, 8], [4, 3, 12]]) {
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, BOX * 4, off * 4); gl.vertexAttribDivisor(loc, 1);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(CAR.flatMap((_, f) => [0, 1, 2, 0, 2, 3].map((k) => f * 4 + k))), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { T, vao, buf };
  }

  /**
   * A venue's aerial photograph (lidar.js) as a texture the ground is colored from, its colors brought to the race
   * day's (a summer photograph, a November race): null without one.
   * Its pixels decoded by the worker (buildJobs.js photoBytes) are sent up a band of rows at a time; else the picture
   * at once. @param {import('./buildPool.js').Job | null} j
   * @returns {Generator<unknown, { t: WebGLTexture, box: number[], k: number, g: number[] } | null>}
   */
  *photoOf(j) {
    const L = lidarOf(this.v.sc.course.id), im = L?.photo;
    if (!L || !im || (/** @type {any} */ (globalThis)).__noPhoto) return null;
    const px = j ? /** @type {{ w: number, h: number, px: Uint8Array } | null} */ (yield* this.wait(j)) : null;
    const gl = this.gl, t = /** @type {WebGLTexture} */ (gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (px?.w === im.width && px.h === im.height) {
      const { w, h } = px, rows = Math.max(1, Math.floor(PHOTO_UP / (w * 4)));
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (let r = 0; r < h; r += rows) {
        yield;
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, r, w, Math.min(rows, h - r), gl.RGBA, gl.UNSIGNED_BYTE, px.px, r * w * 4);
      }
      yield;
      gl.bindTexture(gl.TEXTURE_2D, t);
    } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, this.softGL ? gl.LINEAR_MIPMAP_NEAREST : gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return { t, box: L.box, k: 0.85, g: this.photoTint() };
  }
  /** the photograph's average color against the day's grass (made once: before photoPix, whose picture drawn small
   * changes how the browser draws this one, and the ground's color by a shade) @returns {number[]} */
  photoTint() { return this._tint ?? drive(this.photoTintSteps()); }
  /** photoTint, read back a frame after it's drawn (the two at once were a long wait) @returns {Generator<void, number[]>} */
  *photoTintSteps() {
    if (this._tint) return this._tint;
    const im = /** @type {HTMLImageElement | HTMLCanvasElement} */ (lidarOf(this.v.sc.course.id)?.photo);
    const c = document.createElement('canvas'); c.width = c.height = 24;
    const x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true }));
    x.drawImage(/** @type {{ small?: ImageBitmap }} */ (im).small ?? im, 0, 0, 24, 24); // (small: made by the page for a worker, standIn.js)
    yield;
    if (this._tint) return this._tint;
    const d = x.getImageData(0, 0, 24, 24).data, m = [0, 0, 0];
    for (let k = 0; k < d.length; k += 4) { m[0] += d[k]; m[1] += d[k + 1]; m[2] += d[k + 2]; }
    const want = rgb(this.v.sc.theme.rough), n = d.length / 4;
    return (this._tint = m.map((s, k) => 1 + ((want[k] * 255 * n) / Math.max(1, s) - 1) * 0.8));
  }

  /**
   * The venue's photograph as numbers (lidar.js), its color at a world point averaged over r meters around it; null
   * without one, or outside it (made once). @returns {((x: number, y: number, r: number) => [number, number, number] | null) | null}
   */
  photoPix() { return this._pix === undefined ? (this._pix = drive(this.photoPixOf())) : this._pix; }
  /** (read back a frame after it's drawn) @returns {Generator<void, ((x: number, y: number, r: number) => [number, number, number] | null) | null>} */
  *photoPixOf() {
    const L = lidarOf(this.v.sc.course.id), im = L?.photo;
    if (!L || !im || typeof document === 'undefined') return null;
    const [x0, y0, x1, y1] = L.box, w = Math.min(1024, im.width), h = Math.max(1, Math.round((w * im.height) / im.width));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true }));
    x.drawImage(im, 0, 0, w, h);
    yield;
    const d = x.getImageData(0, 0, w, h).data, sx = w / (x1 - x0), sy = h / (y1 - y0);
    return (px, py, r) => {
      const ci = (px - x0) * sx, cj = (y1 - py) * sy, ri = Math.max(0, Math.round(r * sx));
      if (ci < 0 || cj < 0 || ci >= w || cj >= h) return null;
      const m = [0, 0, 0]; let n = 0;
      for (let j = Math.max(0, Math.round(cj) - ri); j <= Math.min(h - 1, Math.round(cj) + ri); j++)
        for (let i = Math.max(0, Math.round(ci) - ri); i <= Math.min(w - 1, Math.round(ci) + ri); i++) {
          const q = (j * w + i) * 4; m[0] += d[q]; m[1] += d[q + 1]; m[2] += d[q + 2]; n++;
        }
      return n ? [m[0] / n / 255, m[1] / n / 255, m[2] / n / 255] : null;
    };
  }

  /**
   * The venue's trees as they stand (LiDAR, lidar.js), in 3D: null for a venue without. Bare in a November race
   * (twigs, a gap between them), an oak here and there still holding its brown leaves.
   * Their numbers worked out here, a few thousand trees a step; their meshes made by the worker (buildJobs.js treeMeshes):
   * the jobs, or null. @returns {Generator<unknown, import('./buildPool.js').Job[] | null>}
   */
  *treeJob() {
    const v = this.v, th = v.sc.theme;
    /** @type {any[]} */ const list = [];
    for (const cell of v.aTrees?.values() ?? []) for (const t of cell) if (t.L) list.push(t);
    if (!list.length) return null;
    const az = th.sun[0] * Math.PI * 2, el = 0.6, sun = /** @type {[number, number, number]} */ ([Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el)]);
    // (which it is, and its leaves: treeKinds.js, partly by the photograph)
    if (this._pix === undefined) this._pix = yield* this.photoPixOf();
    const ph = this._pix;
    /** @type {import('./lidar.js').TreeIn[]} */ const trees = [];
    const one = (/** @type {any} */ t, /** @type {number} */ i) => { const [x, y] = besidePath(v.sc.course.id, t.x, t.y); return treeOf(v.sc.course, th, ph, x === t.x && y === t.y ? t : { ...t, x, y }, i, this.land(x, y)); };
    // (500 a step: 1500 were a long task; none standing on a road or a path of paved.js's)
    for (let i = 0; i < list.length; i++) { if (!onGround(v, list[i].x, list[i].y, 0.5)) trees.push(one(list[i], treeNo(list[i].x, list[i].y))); if (!((i + 1) % 500)) yield; }
    // the trees by the course grown in full (limbs, branches, twigs) only in the squares of land near the lens, their
    // crowns' shapes alone past them; the rest are crowns' shapes everywhere. A square switches whole, at TREE_NEAR
    // meters, where a twig is less than a pixel: nothing seen changes
    const bark = rgb('#4f463f'), gd = /** @type {Ground} */ (this.v.gnd), O = this.treeO = [Math.floor(gd.x0) - 8192, Math.floor(gd.y0) - 8192];
    // (two jobs, the far trees' and the near ones', so two workers make them side by side: the same meshes, in the same
    // order, as one job made them)
    const far = trees.filter((t) => !t.near), near = trees.filter((t) => t.near);
    /** @type {import('./buildPool.js').Job[]} */ const js = [];
    if (far.length) js.push(this.job('treeMeshes', [far, sun, bark, O, 1]));
    this.fades = new FadeTrees(near, sun, bark); this.fades.drop = (q) => this.dropFade(q);
    if (near.length) js.push(this.job('treeMeshes', [near, sun, bark, O, 2]));
    this.crownIn = trees;
    return js;
  }
  /**
   * The trees' meshes, from their jobs (treeJob): their wood and crowns, and their twigs, each group's corners sent up
   * once for both. @param {import('./buildPool.js').Job[] | null} js @returns {Generator<unknown, Mesh[]>}
   */
  *treeMeshes(js) {
    if (!js) return [];
    /** @type {Mesh[]} */ const out = [];
    /** @type {Float32Array | null} */ let last = null;
    /** @type {WebGLBuffer | null} */ let vb = null;
    for (const j of js) for (const g of /** @type {{ V: Float32Array, prim: number, lod: 0 | 1 | 2, r: any }[]} */ (yield* this.wait(j))) {
      if (last && last !== g.V) letGo(last);
      const m = /** @type {Mesh & { vb: WebGLBuffer }} */ (yield* this.meshOf(g.V, g.r, [], [0, 0], g.V === last ? vb : null));
      last = g.V; vb = m.vb;
      letGo(g.r.I); // (up on the GPU now, as its corners are: nothing here reads them again)
      out.push({ ...m, lace: true, ...(g.prim === 2 ? { wire: true } : {}), ...(g.lod ? { lod: g.lod } : {}) });
    }
    letGo(last);
    return out;
  }
  /** the trees' leaves, from their job (asked for last: the land needn't wait for them) @returns {Generator<unknown, Mesh>} */
  *crownMesh() {
    const c = yield* this.wait(/** @type {any} */ (this.crownJ)), o = yield* this.vaoOf(c.V, c.I, null, true);
    return { vao: o.vao, vb: o.vb, eb: o.eb, n: c.I.length, tex: [], bias: [0, 0], parts: c.P, use: new Uint8Array(c.P.length / 8), lace: true, brush: true, near: 9999, nears: c.near };
  }

  /** the trees' leaves and what grows under them, asked for: after the land's own jobs, which more waits for @returns {Generator<unknown, void>} */
  *leafJobs() {
    if (this.crownIn) this.crownJ = this.job('crowns', [this.crownIn]);
    this.crownIn = null;
    if (!this.v.aTrees?.size) return;
    const p = yield* artReady();
    this.art = p.art; this.underJ = this.underJob(p.full);
  }
  /** what grows under the trees, begun on a worker (undergrowth.js); null: no trees */
  underJob(/** @type {any} */ full) {
    const v = this.v, th = v.sc.theme, L = lidarOf(v.sc.course.id), bare = th.trees === 'bare';
    if (!v.aTrees?.size) return null;
    const leaves = (bare ? ['#5c4e3e', '#685a44', '#544e3c', '#4a5632'] : th.trees === 'palm' ? ['#54782f', '#608236', '#4a6c30', '#6c8840'] : SET.under).map((h) => rgb(h));
    const { X, Y, hwL, n } = v.over();
    return this.job('under', [L?.brush ?? null, { X, Y, hwL, n }, treesFlat(v.aTrees.values()),
      { az: th.sun[0] * Math.PI * 2, bare, leafy: !bare && th.trees !== 'conifer', leaves, water: L?.osm?.water ?? [], full }]);
  }
  /** its mesh, the shade it is all in and the woods that hide what is behind them, from that @param {any} r @returns {Generator<unknown, Mesh[]>} */
  *underMeshes({ hide, g, shade: M }) {
    const v = this.v, gl = this.gl;
    if (hide) this.woodHide = yield* new WoodHide(hide).over(this.land);
    this.brushT = this.brushTexture(/** @type {Uint8Array[]} */ (this.art)); this.art = null;
    if (!g?.P.length) return [];
    const t = /** @type {WebGLTexture} */ (gl.createTexture());
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, M.nx, M.ny, 0, gl.RED, gl.UNSIGNED_BYTE, M.a); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (const [k, w] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, w);
    this.shadeT = { t, x0: M.x0, y0: M.y0, w: M.nx * M.C, h: M.ny * M.C };
    yield;
    yield* setDown(g, this.land, (x, y) => onGround(v, x, y, 0.8) || onMapped(v.sc.course.id, x, y, 0.5) || !!v.builtAt?.(x, y));
const o = yield* this.vaoOf(g.V, g.I, null, true);
    return [{ vao: o.vao, vb: o.vb, eb: o.eb, n: g.I.length, tex: [], bias: [0, 0], parts: g.P, use: new Uint8Array(g.P.length / 8), lace: true, brush: true, near: 9999, nears: g.near }];
  }
  /** the brush's pictures as a texture, each size down made so that a bush is no thinner far off @param {Uint8Array[]} art @returns {WebGLTexture} */
  brushTexture(art) {
    const gl = this.gl, t = /** @type {WebGLTexture} */ (gl.createTexture()), LEVELS = art.length - 1;
    gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    art.forEach((a, k) => gl.texImage2D(gl.TEXTURE_2D, k, gl.RGBA, AW >> k, AH >> k, 0, gl.RGBA, gl.UNSIGNED_BYTE, a));
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MAX_LEVEL, LEVELS], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }

  /**
   * How near each of the ground's corners is to the course, and how much of that is woods: two grids the size of
   * the ground's corners, worked out by the worker (buildJobs.js nearField): the job.
   */
  nearJob() {
    const v = this.v, G = /** @type {Ground} */ (v.gnd), { X, Y, hwL, n } = v.ways(), wd = new Uint8Array(n);
    // (by lap meters, as X and Y are: a race can start partway around the lap)
    for (let p = 0; p < v.lap; p++) wd[p] = v.terrL[p] === 'woods' ? 1 : 0;
    return this.job('nearField', [{ X, Y, hwL, lap: n, wd }, { x0: G.x0, y0: G.y0, C: G.C, nx: G.nx, ny: G.ny }]);
  }

  /** the roads, water and houses around the course (OpenStreetMap; its houses, those clear of the course) on the ground as
   * drawn: the job (buildJobs.js osmGeom), or null where there are none */
  osmJob() { return osmJobOf(this.v, (n, a) => this.job(n, a)); }
  /** and the houses */
  bldJob() {
    const v = this.v, G = /** @type {Ground} */ (v.gnd), L = v.houses ?? lidarOf(v.sc.course.id)?.osm?.blds;
    return L?.length ? this.job('houses', [L, { x0: G.x0, y0: G.y0, C: G.C, nx: G.nx, ny: G.ny, Z: G.Z }, wayOf(v), v.pixels()]) : null;
  }

  /** the field's color at a world point, d meters from the course's edge, w of it woods @param {number} x
   * @param {number} y @param {number} d @param {number} w @returns {[number, number, number]} */
  fieldColor(x, y, d, w) {
    const v = this.v, th = v.sc.theme, aw = v.scn?.aerial, T = v.terrain;
    let col = mix(th.rough, mix(th.rough, '#2c3a22', 0.45), w);
    if (T && d > 30) col = mix(col, terrainCol(T, x, y), clamp((d - 30) / 20, 0, 1));
    if (aw && d < 160) {
      // the kind most of the cells around it are, blended in by how many: a lone cell of another kind (a speck of
      // lawn on the hillside, of road in the scrub) isn't drawn, and the edge between two kinds is soft
      /** @type {Map<string, number>} */ const n = new Map();
      const e = aw.size;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const g = aw.kind(x + a * e, y + b * e), gc = g && g !== 'tree' ? GROUND_COL[g] : null;
        if (gc) n.set(gc, (n.get(gc) ?? 0) + 1);
      }
      let best = '', bn = 0;
      for (const [gc, k] of n) if (k > bn) { best = gc; bn = k; }
      if (bn > 3) col = mix(col, best, clamp((bn - 3) / 3, 0, 1));
    }
    return rgb(col);
  }

  /**
   * The one ground's grid (with the venue's land: only its inside, where the land is it), carried out past its edge
   * to the haze. @param {{ dist: Float32Array, woods: Float32Array }} near @param {WebGLTexture[]} tex
   */
  *groundMesh(near, tex) {
    const v = this.v, G = /** @type {Ground} */ (v.gnd), T = v.terrain, N = G.nx + 1;
    const cut = T ? 15 : 0; // (with the land drawn: the land from 60 m in from the grid's edge)
    const ia = cut, ib = G.nx - cut, ja = cut, jb = G.ny - cut;
    // the columns' and rows' positions, with one more each side far out (unless the land carries on there)
    const xs = [], ys = [], ii = [], jj = [];
    if (!T) { xs.push(G.x0 + ia * G.C - OUT); ii.push(ia); }
    for (let i = ia; i <= ib; i++) { xs.push(G.x0 + i * G.C); ii.push(i); }
    if (!T) { xs.push(G.x0 + ib * G.C + OUT); ii.push(ib); }
    if (!T) { ys.push(G.y0 + ja * G.C - OUT); jj.push(ja); }
    for (let j = ja; j <= jb; j++) { ys.push(G.y0 + j * G.C); jj.push(j); }
    if (!T) { ys.push(G.y0 + jb * G.C + OUT); jj.push(jb); }
    const nx = xs.length, ny = ys.length, V = new Float32Array(nx * ny * 13);
    for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
      if (!a && b && !(b % 6)) yield; // (a few rows a step: each of its corners a color mixed, 24 rows were a long task)
      const i = ii[a], j = jj[b], q = j * N + i, x = xs[a], y = ys[b], o = (b * nx + a) * 13;
      const far = x !== G.x0 + i * G.C || y !== G.y0 + j * G.C;
      const z = G.Z[q], dzx = G.Z[j * N + Math.min(G.nx, i + 1)] - G.Z[j * N + Math.max(0, i - 1)];
      const dzy = G.Z[Math.min(G.ny, j + 1) * N + i] - G.Z[Math.max(0, j - 1) * N + i];
      const w = far ? 0 : near.woods[q], c = this.fieldColor(x, y, far ? 1e3 : near.dist[q], w);
      V.set([x, y, z, ...c, 1 - w, w, 0, 0, far ? 0 : -dzx / (2 * G.C), far ? 0 : -dzy / (2 * G.C), 1], o);
    }
    // (its cells on the grid's spacing: all but those out to the haze, which are drawn in full)
    const e = T ? 0 : 1;
    return yield* this.gridMesh(V, { nx, ny, C: G.C, even: [e, e, nx - 1 - e, ny - 1 - e], mask: null }, tex, [0, 0]);
  }

  /** the venue's land around the one ground, cells of its own size @param {{ dist: Float32Array, woods: Float32Array }}
   * near @param {WebGLTexture[]} tex */
  *landMesh(near, tex) {
    const T = /** @type {import('./aerialTerrain.js').Terrain} */ (this.v.terrain), N = T.nx + 1;
    const xs = [T.x0 - OUT], ys = [T.y0 - OUT];
    for (let i = 0; i <= T.nx; i++) xs.push(T.x0 + i * T.C);
    for (let j = 0; j <= T.ny; j++) ys.push(T.y0 + j * T.C);
    xs.push(T.x0 + T.nx * T.C + OUT); ys.push(T.y0 + T.ny * T.C + OUT);
    const nx = xs.length, ny = ys.length, V = new Float32Array(nx * ny * 13), land = this.land;
    for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
      if (!a && b && !(b % 24)) yield; // (a few rows a step)
      const x = xs[a], y = ys[b], cx = clamp(x, T.x0, T.x0 + T.nx * T.C), cy = clamp(y, T.y0, T.y0 + T.ny * T.C);
      const z = land(cx, cy), e = 4, nxv = -(land(cx + e, cy) - land(cx - e, cy)) / (2 * e), nyv = -(land(cx, cy + e) - land(cx, cy - e)) / (2 * e);
      const c = rgb(terrainCol(T, cx, cy));
      V.set([x, y, z, ...c, 1, 0, 0, 0, nxv, nyv, 1], (b * nx + a) * 13);
    }
    void N; void near;
    // none of it where the one ground is drawn (all but its outer 60 m): its cells are 16 m, and across them it
    // stood over the ground (and the course on it) wherever the ground curves down, a hill over the course
    const G = /** @type {Ground} */ (this.v.gnd), xa = G.x0 + 60, xb = G.x0 + G.nx * G.C - 60, ya = G.y0 + 60, yb = G.y0 + G.ny * G.C - 60;
    // (as a cell each, whether it is drawn: for the worker, buildJobs.js gridJob)
    const mask = new Uint8Array((nx - 1) * (ny - 1));
    for (let b = 0; b < ny - 1; b++) for (let a = 0; a < nx - 1; a++) mask[b * (nx - 1) + a] = xs[a] >= xa && xs[a + 1] <= xb && ys[b] >= ya && ys[b + 1] <= yb ? 0 : 1;
    return { ...yield* this.gridMesh(V, { nx, ny, C: T.C, even: [1, 1, nx - 2, ny - 2], mask }, tex, [-0.001, -0.02]), back: true };
  }

  /**
   * Trails off the course (one no longer raced): a strip of worn dirt 2.4 m wide, grass coming back into it, on the
   * land as drawn. @param {number[][][]} lines world points @param {WebGLTexture[]} tex
   */
  *trailMesh(lines, tex) {
    const v = this.v, G = /** @type {Ground} */ (v.gnd), T = v.terrain, th = v.sc.theme;
    const xa = G.x0 + 60, xb = G.x0 + G.nx * G.C - 60, ya = G.y0 + 60, yb = G.y0 + G.ny * G.C - 60;
    /** the land as drawn: the one ground's mesh, the venue's land past it @param {number} x @param {number} y */
    const hz = (x, y) => (!T || (x >= xa && x <= xb && y >= ya && y <= yb) ? meshZ(G, x, y) : terrainZ(T, x, y));
    /** @type {number[]} */ const V = [];
    /** @type {number[]} */ const I = [];
    const OFF = [-1.2, -0.5, 0, 0.5, 1.2];
    for (const pts of lines) {
      // every meter along it, smoothly
      /** @type {number[][]} */ const S = [];
      for (let k = 0; k + 1 < pts.length; k++) {
        const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0)));
        for (let t = 0; t < n; t++) S.push([x0 + ((x1 - x0) * t) / n, y0 + ((y1 - y0) * t) / n]);
      }
      S.push(pts[pts.length - 1]);
      const base = V.length / 13;
      S.forEach(([x, y], k) => {
        const a = S[Math.max(0, k - 2)], b = S[Math.min(S.length - 1, k + 2)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
        for (const o of OFF) {
          const px = x + nx * o, py = y + ny * o, worn = 1 - Math.abs(o) / 1.4; // the middle worn bare, its edges grassed over
          const c = rgb(mix(th.rough, mix(th.dirt, '#b89a72', 0.3), 0.35 + 0.45 * worn));
          V.push(px, py, hz(px, py), c[0], c[1], c[2], 1 - worn * 0.6, worn * 0.6, 0, 0, 0, 0, 1);
        }
        if (k) for (let j = 0; j + 1 < OFF.length; j++) {
          const p = base + (k - 1) * OFF.length + j, q = p + OFF.length;
          I.push(p, p + 1, q, p + 1, q + 1, q);
        }
      });
    }
    return yield* this.meshSteps(Float32Array.from(V), Uint32Array.from(I), tex, [0.003, 0.05]);
  }

  /**
   * The paint on a road (mtsacProps.js coursePaint): its center lines, curb and dashes, each a thin flat strip, never under a pixel
   * wide (the shader's uThin) and over the ground by as much as the road is: by less, it sank into the ground here and there and
   * was a row of dots. @param {WebGLTexture[]} tex
   */
  *paintMesh(tex) {
    const v = this.v, G = /** @type {Ground} */ (v.gnd);
    /** @type {number[]} */ const V = [];
    /** @type {number[]} */ const I = [];
    for (const [P, w, col, dash] of [...coursePaint(v), ...roadPaint(v)]) {
      const c = rgb(col);
      let prev = -1, s = 0;
      P.forEach(([x, y], i) => {
        const [ax, ay] = P[Math.max(0, i - 1)], [bx, by] = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(bx - ax, by - ay) || 1;
        if (i) s += Math.hypot(x - ax, y - ay);
        if (dash && s % dash[1] >= dash[0]) { prev = -1; return; }
        const nx = (by - ay) / l, ny = (ax - bx) / l, k = V.length / 13;
        const ux = (meshZ(G, x + 1, y) - meshZ(G, x - 1, y)) / 2, uy = (meshZ(G, x, y + 1) - meshZ(G, x, y - 1)) / 2;
        for (const e of [-1, 1]) {
          const px = x + (nx * e * w) / 2, py = y + (ny * e * w) / 2;
          V.push(px, py, meshZ(G, px, py) + 0.01, c[0], c[1], c[2], ux, uy, 0, 0, nx * e, ny * e, w / 2);
        }
        if (prev >= 0) I.push(prev, prev + 1, k, prev + 1, k + 1, k);
        prev = k;
      });
    }
    if (!I.length) return null;
    yield;
    return { ...yield* this.meshSteps(Float32Array.from(V), Uint32Array.from(I), tex, [0.03, 0.3]), thin: rgb(roadPaint(v).length ? ROAD.asphalt : SURF.paved), near: LINES };
  }

  /** What the map has by the course besides its streets (mapped.js), on the land as drawn: what lies under the course, or crosses over it
   * @param {boolean} over @param {WebGLTexture[]} tex */
  *mappedMesh(over, tex) {
    const v = this.v, M = mappedGround(v.sc.course.id, over);
    if (!M) return null;
    yield;
    const laid = yield* drapeSteps(M.V, M.I, /** @type {any} */ (v.gnd), liftBy(wayOf(v), 0.03), M.on);
    // (past this a path is under a pixel deep, and the photo the land is colored from has it anyway)
    return { ...yield* this.meshSteps(laid.V, laid.I, tex, [0.03, 0.3]), worn: true, near: 360 };
  }
  /** its painted lines @param {WebGLTexture[]} tex */
  *mappedPaint(tex) {
    const v = this.v, M = mappedLines(v.sc.course.id);
    if (!M) return null;
    const laid = yield* drapeSteps(M.V, M.I, /** @type {any} */ (v.gnd), liftBy(wayOf(v), 0.03), M.on);
    return { ...yield* this.meshSteps(laid.V, laid.I, tex, [0.03, 0.3]), thin: rgb('#7f9168'), near: 200 };
  }

  /** The venue's other ground (data/paved.js: a road or a path past where the course leaves it, a speedway), what lies under
   * the course or what lies over it, on the land as drawn @param {boolean} over @param {WebGLTexture[]} tex */
  *layMesh(over, tex) {
    // (what only lies on the ground: bare earth with a trace of grass, too little to see, by which the grass knows to grow up through it: grassGL.js)
    const LITTER = [1 / 255, 254 / 255, 0, 0];
    const v = this.v, G = /** @type {any} */ (v.gnd), L = groundOf(v).filter(({ g }) => !!g.over === over);
    if (!L.length) return null;
    /** @type {number[]} */ const V = [];
    /** @type {number[]} */ const I = [];
    /** @type {number[]} */ const on = []; // (drapeSteps)
    const sh = (/** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ c) => rgb(shade(c, (H1(Math.round(x / 7), Math.round(y / 7)) - 0.5) * 0.025));
    let up = 0; const each = Math.min(0.004, 0.02 / L.length); // (each a hair over the one before, the last not in the air)
    for (const { rows, g } of L) {
      const i = groundOf(v).findIndex((q) => q.rows === rows);
      const road = g.surf === 'road', [w0, own] = LAID[g.surf] ?? LAID.paved, w = g.litter ? LITTER : w0, col = g.col ?? own ?? SURF[g.surf] ?? v.sc.theme.dirt;
      /** a strip of the rows' points @param {number[][][]} R @param {string} c */
      const strip = (R, c, e0 = true, e1 = true) => { // (e0, e1: whether that side is its edge)
        const base = V.length / 13, N = R[0].length, hard = g.surf === 'paved' ? 2 : 1, out = EDGE / hard;
        R.forEach((row, j) => row.forEach(([x0, y0], i) => {
          on.push(up * each);
          const a = Math.hypot(x0 - row[0][0], y0 - row[0][1]), b = Math.hypot(x0 - row[N - 1][0], y0 - row[N - 1][1]);
          let d = Math.min(e0 ? a + out : 99, e1 ? b + out : 99), x = x0, y = y0;
          /** whether more such ground lies on past here, away from q: no edge, but a seam @param {number[]} q */
          const on2 = (q) => { const l = Math.hypot(x0 - q[0], y0 - q[1]) || 1; return onGround(v, x0 + ((x0 - q[0]) * 0.5) / l, y0 + ((y0 - q[1]) * 0.5) / l, 0); };
          if ((e0 && !i) || (e1 && i === N - 1)) { // (a little out past it)
            const q = row[i ? i - 1 : 1], l = Math.hypot(x0 - q[0], y0 - q[1]) || 1;
            if (on2(q)) d = 9;
            else { x += ((x0 - q[0]) * out) / l; y += ((y0 - q[1]) * out) / l; d = 0; }
          }
          if (!g.ring) for (const k of [0, R.length - 1]) {
            const e = Math.hypot(x0 - R[k][i][0], y0 - R[k][i][1]);
            if (e < d && !(k === j && on2(R[j ? j - 1 : 1][i]))) d = Math.min(d, e + (k === j ? 0 : out));
          }
          V.push(x, y, 0, ...(road ? rgb(c) : sh(x, y, c)), ...w, 0, 0, 1 + d * hard);
          if (!i || !j) return;
          const p = base + j * N + i, q = p - N;
          I.push(q - 1, q, p - 1, q, p, p - 1);
        }));
      };
      if (road) for (const { rows: R, end } of shouldersOf(v, i)) strip(R, ROAD.shoulder, !end, !!end);
      strip(rows, col, !road, !road);
      // (an island in a road: a curb of concrete all around it)
      if (g.isle) for (const e of [0, 1]) strip(rows.map((r) => {
        const a = r[e ? r.length - 1 : 0], b = r[e ? r.length - 2 : 1], l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, o = [a[0] + ((a[0] - b[0]) * 0.3) / l, a[1] + ((a[1] - b[1]) * 0.3) / l];
        return e ? [a, o] : [o, a];
      }), '#bdb9ac', false, false);
      up++;
      // (no curb: a strip of the grit between the two along each side, its own edges in and out a hand or two from place to place)
      if (g.worn) for (const e of [0, 1]) strip(rows.map((r) => {
        const a = r[e ? r.length - 1 : 0], b = r[e ? r.length - 2 : 1], l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, ux = (a[0] - b[0]) / l, uy = (a[1] - b[1]) / l;
        const q = [-0.05 - 0.2 * H1(Math.round(a[0]), Math.round(a[1])), 0.2 + 0.35 * H1(Math.round(a[1]), Math.round(a[0]))].map((o) => [a[0] + ux * o, a[1] + uy * o]);
        return e ? q : q.reverse();
      }), mix(col, v.sc.theme.dirt, 0.4), false, false);
    }
    // (the start and finish lines again, where it lies over them)
    if (over) for (const sl of v.openEnd() ? [0, v.sc.track.D] : [0]) {
      const a = v.at(sl), b = V.length / 13, hw = v.hw(Math.max(0, sl - 0.5));
      if (!onGround(v, a.x, a.y, 0.3)) continue;
      for (const ds of [0, 0.25]) for (let k = 0; k <= 6; k++) { const [x, y] = v.side(v.at(sl + ds), (k / 3 - 1) * hw); on.push(0.03); V.push(x, y, 0, ...rgb('#f4f1e8'), 0, 0, 0, 0, 0, 0, 99); }
      for (let k = 0; k < 6; k++) I.push(b + k, b + k + 1, b + k + 7, b + k + 1, b + k + 8, b + k + 7);
    }
    yield;
    const laid = yield* drapeSteps(V, I, G, liftBy(wayOf(v), 0.04), on);
    return { ...yield* this.meshSteps(laid.V, laid.I, tex, [0.03, 0.3]), worn: true };
  }

  /** A running track's surface all the way around, and the field inside it (xcTracks.js trackPieces), on the land as drawn
   * @param {import('../sim/plan.js').TrackOval} o @param {WebGLTexture[]} tex */
  *ovalMesh(o, tex) {
    const v = this.v, G = /** @type {any} */ (v.gnd), turf = GROUND_COL.lawn ?? '#5d8a38';
    /** @type {number[]} */ const V = [];
    /** @type {number[]} */ const I = [];
    /** @type {number[]} */ const on = []; // (drapeSteps)
    trackPieces(v, o).forEach(({ rows, col }, up) => { // (each a hair over the one before)
      const base = V.length / 13, N = rows[0].length, w = col ? [0.25, 0, 0, 0] : [0, 0, 0, 1];
      rows.forEach((row, j) => row.forEach(([x, y], i) => {
        const c = rgb(shade(col ? turf : trackColor(v) ?? SURF.track, col ? (H1(Math.round(x), Math.round(y)) - 0.5) * 0.05 : 0));
        on.push(up * 0.005);
        V.push(x, y, 0, ...c, ...w, 0, 0, 1);
        if (!i || !j) return;
        const p = base + j * N + i, q = p - N;
        I.push(q - 1, q, p - 1, q, p, p - 1);
      }));
    });
    yield;
    const laid = yield* drapeSteps(V, I, G, liftBy(wayOf(v), 0.04), on);
    return yield* this.meshSteps(laid.V, laid.I, tex, [0.03, 0.3]);
  }

  /** A running track's lines (xcTracks.js trackMarks), over the course; each pales into the track far off (the shader's
   * uThin), and past 260 m it's all the track's color. @param {import('../sim/plan.js').TrackOval} o @param {WebGLTexture[]} tex */
  *marksMesh(o, tex) {
    const v = this.v, G = /** @type {any} */ (v.gnd);
    /** @type {number[]} */ const V = [];
    /** @type {number[]} */ const I = [];
    for (const [P, w, col] of trackMarks(v, o)) {
      const c = rgb(col);
      P.forEach(([x, y], i) => {
        const [ax, ay] = P[Math.max(0, i - 1)], [bx, by] = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(bx - ax, by - ay) || 1;
        const nx = (by - ay) / l, ny = (ax - bx) / l, k = V.length / 13;
        for (const e of [-1, 1]) {
          const px = x + (nx * e * w) / 2, py = y + (ny * e * w) / 2;
          V.push(px, py, meshZ(G, px, py) + 0.01, c[0], c[1], c[2], 0, 0, 0, 0, nx * e, ny * e, w / 2);
        }
        if (i) I.push(k - 2, k - 1, k, k - 1, k + 1, k);
      });
    }
    yield;
    return { ...yield* this.meshSteps(Float32Array.from(V), Uint32Array.from(I), tex, [0.004, 0.08]), thin: rgb(trackColor(v) ?? SURF.track), near: LINES };
  }

  /**
   * Every 2 m of the course from s0 to s1, how much it lies on a stretch of another width, 0 to 1 (eased in over 20 m).
   * @param {number} s0 @param {number} s1 @returns {Generator<void, Float32Array>}
   */
  *overlaps(s0, s1) {
    const v = this.v, { X, Y, hwL, lap } = v, n = Math.ceil((s1 - s0) / 2) + 1, on = new Float32Array(n), CELL = 50;
    /** @type {Map<number, number[]>} */ const grid = new Map();
    const key = (/** @type {number} */ x, /** @type {number} */ y) => Math.floor(x / CELL) * 65536 + Math.floor(y / CELL);
    let top = 0;
    for (let p = 0; p < lap; p += 3) {
      const k = key(X[p], Y[p]), g = grid.get(k);
      if (g) g.push(p); else grid.set(k, [p]);
      top = Math.max(top, hwL[p]);
    }
    yield;
    for (let i = 0; i < n; i++) {
      if (i && !(i % 1000)) yield;
      const s = s0 + i * 2, hw = v.hw(s), a = v.at(s), lp = v.lapPos(s), R = hw + top;
      search: for (let x = a.x - R; x < a.x + R + CELL; x += CELL) for (let y = a.y - R; y < a.y + R + CELL; y += CELL) {
        for (const p of grid.get(key(x, y)) ?? []) {
          const ds = Math.abs(p - lp), h = hwL[p];
          if (Math.min(ds, lap - ds) < 60 + hw + h || Math.abs(h - hw) < 3) continue;
          if (Math.hypot(X[p] - a.x, Y[p] - a.y) < hw + h) { on[i] = 1; break search; }
        }
      }
    }
    for (let i = 1; i < n; i++) on[i] = Math.max(on[i], on[i - 1] - 0.1);
    for (let i = n - 2; i >= 0; i--) on[i] = Math.max(on[i], on[i + 1] - 0.1);
    return on;
  }

  /** The course: its surface across its width, on the ground, the whole of it @param {WebGLTexture[]} tex */
  *courseMesh(tex) {
    const v = this.v, sc = v.sc, th = sc.theme, tr = sc.track, D = tr.D, G = /** @type {Ground} */ (v.gnd);
    const open = !!v.openEnd(), s0 = open ? -40 : 0, s1 = open ? D + 70 : v.lap;
    const wet = sc.lying ?? 0;
    const lawn = th.dry && v.scn?.aerial ? GROUND_COL.lawn ?? th.grass : mix(th.grass, '#d9cf9a', 0.12);
    const mudC = mix(th.dirt, '#3e2b1d', 0.5), water = tr.features.filter((f) => f.type === 'water');
    // the grass the course crosses colored as the ground around it is (from the aerial photograph, as the ground's
    // shader does it): in one flat lawn color, the wide start field showed as a big flat shape with hard straight
    // edges, past the rope, wherever the race came back across it
    const pix = this.photoPix(), pg = this.photo?.g ?? [1, 1, 1];
    const lum = (/** @type {number[]} */ c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    // (as light as the ground beside it is drawn, but on its worn line: in the mown course's own lighter color right
    // out to its edge, it showed as a pale shape with hard straight sides, short of the rope)
    // (how much woods the ground there is drawn with, as nearGrid() has it: the course beside it, so far along)
    const woodsAt = (/** @type {number} */ s) => {
      let w = 0;
      for (let k = -42; k <= 42; k += 3) if (tr.terr[tr.idx(clamp(s + k, 0, D - 1))] === 'woods') w = Math.max(w, clamp(1 - (Math.abs(k) - 24) / 18, 0, 1));
      return w;
    };
    const hex = (/** @type {number[]} */ c) => '#' + c.map((u) => Math.round(clamp(u, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
    /** @param {number} x @param {number} y @param {number} e 0 in the middle, 1 at its edges @param {number} s
     * @param {boolean} bare drawn as the ground it lies on: where the ground's shader keeps to the field's own color (photoOwn: the
     * photograph dark there, or blue-green), so does this. At Oatlands it was a green lane across a beige field */
    const grassAt = (x, y, e, s, bare) => {
      const gnd = e ? hex(this.fieldColor(x, y, 0, woodsAt(s))) : lawn, ref = mix(lawn, gnd, e);
      const q = pix?.(x, y, 1.5), rL = lum(rgb(ref));
      if (!q) return ref;
      const c = q.map((u, k) => u * pg[k]), l = lum(c), m = clamp(l, rL * 0.86, rL * 1.18) / Math.max(l, 0.01);
      const h = (/** @type {number} */ u) => Math.round(clamp(u * m, 0, 1) * 255).toString(16).padStart(2, '0');
      // (a tree's shade in the photograph is blue: lifted to the grass's own light it was a teal or blue course. Left
      // out the more, the bluer than the grass itself it is, against its green and its red both: dark but green, or
      // dry and brown, it stays)
      const r = rgb(ref), over = (/** @type {number} */ k, /** @type {number} */ least, /** @type {number} */ w) =>
        clamp((c[2] / Math.max(c[k], 0.01) - Math.max(r[2] / Math.max(r[k], 0.01), least)) / w, 0, 1);
      const own = bare ? photoOwn(q, l / Math.max(rL, 0.01), c) : 1 - Math.min(over(1, 0.58, 0.06), over(0, 0.74, 0.1));
      return mix(`#${h(c[0])}${h(c[1])}${h(c[2])}`, ref, 1 - 0.85 * own);
    };
    /** @type {number[]} */ const V = [];
    /** @type {number[]} */ const I = [];
    // (what lies under a whole running track isn't drawn: ovalMesh goes over it)
    const oval = tracksOf(v).length > 0, under = /** @type {boolean[]} */ ([]);
    /** @param {number} x @param {number} y @param {number[]} c @param {number[]} w */
    const vert = (x, y, c, w, d = 99) => { // (d: m in from its worn edge)
      if (oval) under.push(trackAt(v, x, y, -0.1) !== null);
      // (on the ground as its mesh is drawn, straight between its corners: on the smooth ground's curve the ground
      // came up through it in patches wherever that bulged under the straight)
      const e = 1, z = meshZ(G, x, y);
      V.push(x, y, z, c[0], c[1], c[2], w[0], w[1], w[2], w[3],
          -(groundZ(G, x + e, y) - groundZ(G, x - e, y)) / (2 * e) * (1 + d), -(groundZ(G, x, y + e) - groundZ(G, x, y - e)) / (2 * e) * (1 + d), 1 + d);
    };
    // Where a stretch lies on another much wider or narrower than it (a later lap over the wide start field), how much
    // of it does, 0 to 1. There the ground's color is taken every couple of meters across, and the course's own light
    // and dark, meter by meter, kept to its worn line: with a wide field's five colors ten meters apart, and each
    // stretch shaded for itself, the narrow one's sides were straight lines across the field.
    const over = yield* this.overlaps(s0, s1), one = v.one ??= yield* oneSteps(v);
    let rows = 0, n = 0, prev = 0, was = false;
    for (let s = s0, again = false; ; ) {
      if (rows && !(rows % 120)) yield; // (a couple of hundred meters a step)
      const a = v.at(s), hw = v.hw(s), i = tr.idx(clamp(s, 0, D - 1)), bare = bareAt(v, (i + tr.offset) % v.lap), terr = s > D - 1 || bare ? 'grass' : drawnAs(tr, i);
      const ov = over[Math.round((s - s0) / 2)] ?? 0, half = ov && terr === 'grass' ? Math.max(2, Math.ceil(hw / 2.4)) : 2;
      // (a row with more or fewer points than the last: the last strip ends on its own number, and the next starts here)
      /** @type {number} */ const nn = again || !rows ? half * 2 + 1 : n;
      const OFF = Array.from({ length: nn }, (_, k) => (k * 2) / (nn - 1) - 1);
      const start = V.length / 13;
      const go = tr.goingAt(i), rut = go ? go.rut : tr.mudAt(i);
      const m = clamp(rut + (terr === 'grass' ? wet * 0.4 : 0), 0, 1);
      let base = SURF[terr] ?? th.dirt;
      if (terr === 'grass') base = lawn;
      if (terr === 'mud') base = mudC;
      // (the grass told by its kind, not by its color: shaded a little meter by meter below, it was never the lawn's
      // color exactly, and so never took the photograph's: a green course across a dry country's beige field)
      let lawnHere = terr === 'grass';
      const sh = v.scn ? (/** @type {string} */ c) => v.scn?.courseColor(/** @type {any} */ ({ s }), c) ?? c : (/** @type {string} */ c) => c;
      base = sh(base);
      if (inF(water, s + 0.01)) { base = Math.floor(s) % 3 ? '#6c7f86' : '#8ea3a8'; lawnHere = false; } // a ford
      const deck = !!v.decks?.length && inF(v.decks, s); // (a footbridge's planks)
      if (deck) { base = sh(Math.round(s * 2) & 1 ? '#a39277' : '#837359'); lawnHere = false; }
      const w1 = one.length && s >= 0 && s <= D && !deck ? Math.floor(s) * 2 : -1, L = deck ? railOut(v, s, -1) + 0.3 : hw + (w1 < 0 ? 0 : one[w1]), R = deck ? railOut(v, s, 1) + 0.3 : hw + (w1 < 0 ? 0 : one[w1 + 1]); // (its planks go on under the rails; beside another leg, on to meet it)
      const turned = clamp((Math.abs(a.k) - 0.012) * 28, 0, 1);
      for (const f of OFF) {
        // the racing line down the middle: a few meters, however wide the course (by half its width, the wide start
        // field was a pale shape the size of a field, crossed again later, with hard straight sides)
        // (and none at its open ends: the ground it runs on there; its end was a hard straight edge across the field)
        const [x, y] = v.side(a, f * ((f < 0 ? L : R) + (Math.abs(f) === 1 && !deck ? EDGE : 0))), line = clamp(1 - Math.abs(f * hw) / Math.min(hw * 0.5, 2.5), 0, 1) *
          (open ? clamp(Math.min(s - s0, s1 - s) / 25, 0, 1) : 1);
        // (a turn is cut up right across its inside, not only down the middle)
        const trod = clamp(line + (f * a.k < 0 ? 1.1 : f ? 0.35 : 0.6) * turned * clamp((16 - Math.abs(f * hw)) / 4, 0, 1), 0, 1.7);
        let col = base;
        /** @type {number[]} */ let w;
        if (deck) w = [0, POROUS, 0, 1];
        else if (terr === 'grass') {
          if (lawnHere) {
            const g = grassAt(x, y, 1 - line * 0.5, s, bare);
            col = ov ? mix(sh(g), g, ov * (1 - line)) : sh(g);
          }
          col = mix(mix(col, '#e6dca0', 0.12 * line), mudC, m * 0.6 * line);
          w = [1 - m * 0.7 * line - TROD * trod, 0, m * 0.7 * line, 0];
        } else if (terr === 'woods' || terr === 'dirt') {
          col = mix(base, mudC, m * 0.5 * line);
          if (th.packed && terr === 'dirt') { // (beaten pale where they run, darker and looser toward its sides, in stretches of its own)
            const q = H1(Math.round(x / 3), Math.round(y / 3)) - 0.5, far = clamp((Math.abs(f * hw) - 1.2) / 2.5, 0, 1);
            col = shade(col, 0.03 * (1 - far) - 0.09 * far + q * 0.09);
          }
          w = [0, 1 - m * line, m * line, 0];
        } else if (terr === 'mud') w = [0, 0, 1, 0];
        else w = [0, terr === 'paved' || terr === 'track' ? 0 : POROUS, 0, 1];
        vert(x, y, rgb(col), w, deck ? 9 : Math.abs(f) === 1 ? 0 : hw * (1 - Math.abs(f)) + EDGE); // (planks end clean)
      }
      const twice = v.drawnBefore(s);
      if (rows && !again && !(twice && was)) for (let k = 0; k + 1 < nn; k++) {
        const p = prev + k, q = start + k;
        if (oval && under[p] && under[p + 1] && under[q] && under[q + 1]) continue;
        I.push(p, p + 1, q, p + 1, q + 1, q);
      }
      rows++; prev = start; n = nn; was = twice;
      again = !again && nn !== half * 2 + 1;
      if (again) continue;
      if (s >= s1 - 1e-6) break;
      s = Math.min(s1, s + (deck ? 0.5 : 2)); // (its planks, a pair to a meter)
    }
    // the start and finish lines
    for (const sl of open ? [0, D] : [0]) {
      const hw = v.hw(Math.max(0, sl - 0.5)), b = V.length / 13;
      for (const ds of [0, 0.25]) {
        const a = v.at(sl + ds);
        for (const f of [-1, 1]) { const [x, y] = v.side(a, f * hw); vert(x, y, rgb('#f4f1e8'), [0, 0, 0, 0]); }
      }
      I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
    // The margin the course is drawn with over the ground (meters off its distance, a share and a constant) hides some 10 cm
    // of it. Its cross section has five points: between them on a wide stretch (80 m across at a big race's start) the
    // ground came up through it by a meter and more, in patches of grass with hard straight edges, so it's split until it
    // is within 5 cm of 3 over it (on a far crest, seen along the ground, the margin hides next to nothing).
    const laid = yield* drapeSteps(V, I, G, () => 0.03, null, Infinity, 0.02);
    return { ...yield* this.meshSteps(laid.V, laid.I, tex, [0.03, 0.3]), worn: true };
  }

  /**
   * All that is built on the course (structures.js), as closed solids wound outward, so the card skips their far sides:
   * their walls and roofs seen from afar, their rails, seats and people from near. Made once and never touched again.
   * @param {WebGLTexture} grit @returns {Generator<unknown, void>}
   */
  *structMesh(grit) {
    const L = this.v.structs ?? [], snowy = this.v.sc.race.weather?.canSnow;
    if (!L.length) return;
    /** @type {{ V: Float32Array, I: ArrayLike<number> } | null} */ let roofs = null;
    if (snowy) { this.roofs.push(...roofsOf(L, landOf(this.v))); yield; }
    for (const fine of [false, true]) {
      const P = this.v.structM, M = P?.M[+fine] ?? null, rest = yield* meshOfSteps(M ? L.slice(P?.n) : L, fine), { V, I } = M ? joined(M, rest) : rest;
      yield;
      if (snowy) { roofs ??= { V, I }; sheltered(V, I, roofs.V, roofs.I); yield; }
      if (I.length) this.meshes.push({ ...yield* this.meshSteps(V, I, [grit, grit, grit, grit], [0, 0], 3, null, true), solid: true, beams: fine, near: fine ? 600 : 0, of: fine ? 'built fine' : 'built' });
      yield;
    }
    // (what stands in a castle's rooms: from outside it is through a door that little of it is seen)
    for (const { close } of L) if (close) { const { V, I } = meshOf([{ kind: '', name: '', faces: close, ends: [], foot: [] }], true); if (roofs) sheltered(V, I, roofs.V, roofs.I); this.meshes.push({ ...yield* this.meshSteps(V, I, [grit, grit, grit, grit], [0, 0]), solid: true, beams: true, near: 70, of: 'in the rooms' }); }
    for (const { sun } of L) if (sun) { const { V, I } = meshOf([{ kind: '', name: '', faces: sun.faces, ends: [], foot: [] }], true); this.meshes.push({ ...yield* this.meshSteps(V, I, [grit, grit, grit, grit], [0, 0]), solid: true, near: 190, sunny: true, of: 'sun in the barn' }); }
  }

  /**
   * The rope along both edges, far off (near the camera it is drawn with the runners, chase.js): a line a pixel wide
   * at the rope's height, hidden by the ground in front of it. @param {WebGLTexture[]} tex
   * @param {boolean} late those put up once the field has gone from the start (ropes.js)
   */
  *ropeMesh(tex, late) {
    const v = this.v, R = v.ropes, c = rgb(mix(ROPE, v.sc.theme.rough, 0.62)), w = rgb('#ece8de'), Q = (PTS + 1) * 3;
    // (far off a rope is a thread: a full pixel of white read as paint along the course's edges, so it's the ground's
    // own color, a little paler)
    /** @type {number[]} */ const V = [];
    /** @type {number[]} */ const I = [];
    for (let i = late ? R?.n0 ?? 0 : 0; i < ((late ? R?.n : R?.n0) ?? 0); i++) {
      if (i % 200 === 199) yield;
      // (from stake to stake, by the third; each span's own middle with every corner, so all of it goes at once where it is drawn near)
      const { P, M, last } = /** @type {import('./ropes.js').Ropes} */ (R);
      for (let q = 0; q <= PTS; q += 4) {
        const o = i * Q + q * 3, k = V.length / 13;
        V.push(P[o], P[o + 1], P[o + 2] - 0.05, c[0], c[1], c[2], M[i * 3], 0, M[i * 3 + 1], 0, 0, 0, 1);
        if (q) I.push(k - 1, k);
      }
      // (and its stakes: chaseProps.js stake)
      for (const q of last[i] ? [0, PTS] : [0]) {
        const o = i * Q + q * 3, k = V.length / 13;
        for (const h of [-0.86, 0.09]) V.push(P[o], P[o + 1], P[o + 2] + h, w[0], w[1], w[2], M[i * 3], 0, M[i * 3 + 1], 0, 0, 0, 1);
        I.push(k, k + 1);
      }
    }
    if (!I.length) return null;
    return { ...yield* this.meshSteps(Float32Array.from(V), Uint32Array.from(I), tex, /** @type {[number, number]} */ ([0, 0]), 2), lines: true, late };
  }

  /** the roofs near the lens, for the snow (snowAt) @param {Record<string, WebGLUniformLocation | null>} U */
  underRoofs(U) {
    const c = this.v.cam, A = this._rf;
    let n = 0;
    if (this.roofs.length) {
      const near = this.roofs.map((r) => ({ r, d: Math.hypot(r[0] - c.x, r[1] - c.y) - r[4] })).filter((q) => q.d < 160).sort((a, b) => a.d - b.d);
      for (const { r } of near.slice(0, 8)) A.set(r, n++ * 8);
    }
    if (n) this.gl.uniform4fv(U.uRf, A);
    this.gl.uniform1i(U.uRn, n);
  }
  /** Precompute frustum plane normals once per frame for fast O(1) AABB culling in seen() and depth(). */
  prepFrustum() {
    const v = this.v, W = 2 * v.cx, H = Math.max(v.sc.H, v.cyS / 0.44), m = 0.15 * W, F = v.F;
    const cy = v.cy_, sy_ = v.sy_, cp = v.cp_, sp = v.sp_;
    const kl = v.cx + m, kr = W + m - v.cx, kb = H + m - v.cyS;
    const fx = cy * cp, fy = sy_ * cp, fz = -sp;
    const pl = (this._pl ??= new Float64Array(17));
    pl[0] = v.cam.x; pl[1] = v.cam.y; pl[2] = v.cam.z;
    pl[3] = fx; pl[4] = fy; pl[5] = fz; // forward (q2)
    pl[6] = sy_ * F + kl * fx; pl[7] = -cy * F + kl * fy; pl[8] = kl * fz; // left
    pl[9] = kr * fx - sy_ * F; pl[10] = kr * fy + cy * F; pl[11] = kr * fz; // right
    const bxy = sp * F + kb * cp;
    pl[12] = cy * bxy; pl[13] = sy_ * bxy; pl[14] = cp * F + kb * fz; // bottom
    if (this.hide) this.hide.frame(v.cam, cy, sy_, sideOf(Math.max(kl, kr) / F, cp, sp), F * v.sc.dpr, LOD_TOL);
    pl[15] = Math.hypot(pl[6], pl[7], pl[8]); pl[16] = Math.hypot(pl[9], pl[10], pl[11]); // how long left's and right's are (out)
  }
  /** whether nothing within r meters of (x, y, z) can be in this frame's picture (behind the lens, or off to a side)
   * @param {number} x @param {number} y @param {number} z @param {number} r */
  out(x, y, z, r) {
    const pl = this._pl;
    if (!pl) return false;
    const dx = x - pl[0], dy = y - pl[1], dz = z - pl[2];
    return pl[3] * dx + pl[4] * dy + pl[5] * dz < -r || pl[6] * dx + pl[7] * dy + pl[8] * dz < -r * pl[15]
      || pl[9] * dx + pl[10] * dy + pl[11] * dz < -r * pl[16];
  }
  /**
   * Could the lens see any of a piece's box (P[i + 2 ..] x0, y0, z0, x1, y1, z1)? No when all of it is behind the lens,
   * or all of it off one side of the picture, or all below its foot: all its corners past one of those planes (each
   * through the lens, but the near one: a box partly behind the lens is still away to one side if all of it is).
   * @param {Float32Array} P @param {number} i @returns {boolean}
   */
  seen(P, i) {
    const pl = this._pl;
    if (!pl) { this.prepFrustum(); return this.seen(P, i); }
    const cx = pl[0], cy = pl[1], cz = pl[2];
    const x0 = P[i + 2] - cx, y0 = P[i + 3] - cy, z0 = P[i + 4] - cz;
    const x1 = P[i + 5] - cx, y1 = P[i + 6] - cy, z1 = P[i + 7] - cz;
    // Near plane: max(q2) >= NEAR
    if (pl[3] * (pl[3] >= 0 ? x1 : x0) + pl[4] * (pl[4] >= 0 ? y1 : y0) + pl[5] * (pl[5] >= 0 ? z1 : z0) < NEAR) return false;
    // Left, right, bottom planes: max(n . d) >= 0
    if (pl[6] * (pl[6] >= 0 ? x1 : x0) + pl[7] * (pl[7] >= 0 ? y1 : y0) + pl[8] * (pl[8] >= 0 ? z1 : z0) < 0) return false;
    if (pl[9] * (pl[9] >= 0 ? x1 : x0) + pl[10] * (pl[10] >= 0 ? y1 : y0) + pl[11] * (pl[11] >= 0 ? z1 : z0) < 0) return false;
    if (pl[12] * (pl[12] >= 0 ? x1 : x0) + pl[13] * (pl[13] >= 0 ? y1 : y0) + pl[14] * (pl[14] >= 0 ? z1 : z0) < 0) return false;
    return true;
  }
  /**
   * A grid of the land (gridMesh), each block seen at the coarsest level that strays well under a pixel from the
   * full grid (groundLod.js), its VAO bound. @param {Mesh} m @param {Parameters<typeof gridLodPick>[2]} lens the lens
   * (its F in the picture's pixels)
   */
  drawGrid(m, lens) {
    const gl = this.gl, g = /** @type {NonNullable<Mesh['grid']>} */ (m.grid), L = g.L, u = /** @type {any} */ (this.u), P = L.P, ix = /** @type {GridIndex} */ (g.ix);
    gridLodPick(L, g.lev, lens, LOD_TOL);
    for (let bi = 0; bi < g.see.length; bi++) g.see[bi] = this.seen(P, bi * 8) && !this.hid(P, bi * 8, 0, 0) ? 1 : 0;
    if (ix.update(g.lev, g.see)) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.eb);
      for (let k = 0; k < ix.nUp; k += 2) gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, ix.up[k] * 4, ix.buf, ix.up[k], ix.up[k + 1] - ix.up[k]);
    }
    const groups = ix.groups;
    if (!ix.nGroups) return;
    if (g.tA) {
      gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, g.tA); gl.uniform1i(u.gA, 5);
      gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, g.tB); gl.uniform1i(u.gB, 6);
      gl.uniform2f(u.uGridSz, g.nx, g.ny);
    }
    for (let k = 0; k < ix.nGroups; k += 4) {
      const ub = groups[k + 2];
      gl.uniform4f(u.uUse, ub & 1, (ub >> 1) & 1, (ub >> 2) & 1, (ub >> 3) & 1);
      gl.uniform4f(u.uGrid, g.x0, g.y0, 1 / g.C, groups[k + 3]);
      gl.drawElements(gl.TRIANGLES, groups[k + 1], gl.UNSIGNED_INT, groups[k] * 4);
    }
    gl.uniform4f(u.uGrid, 0, 0, 0, 0);
  }
  /**
   * A mesh's pieces in view, its VAO bound (next to each other in the list: drawn in one go). @param {Mesh} m
   * @param {0 | 1 | 2} only all of them (0), those nearer than SOLID (1), the rest (2)
   * @param {boolean} [pre] drawn with ZFS (zPass): its tiles not set
   */
  drawParts(m, only, pre = false) {
    const v = this.v, gl = this.gl, cam = v.cam;
    const [b0, b1] = m.bias;
    const P = m.parts, mode = m.lines || m.wire ? gl.LINES : gl.TRIANGLES, lod = m.lod, K = m.keys, O = this.treeO, near = m.near ?? 0;
    // (pieces drawn together only if they look up the same tiles)
    const Us = m.use, uUse = /** @type {WebGLUniformLocation | null} */ (pre ? null : this.uNow?.uUse);
    // For trees (m.lace), sort visible pieces front-to-back so Early-Z rejects occluded woods behind nearer crowns
    if (m.lace) {
      if (this._sortBuf.length < P.length >> 2) this._sortBuf = new Float64Array(P.length >> 2);
      const WH = this.woodHide, list = this._sortBuf; // (two numbers a piece: which, how near)
      let ln = 0;
      for (let i = 0; i < P.length; i += 8) {
        if (lod && K && O) { // (its square's middle near the lens or not)
          const key = K[i / 8], ox = O[0] + ((key & 255) + 0.5) * 64 - cam.x, oy = O[1] + ((key >> 8) + 0.5) * 64 - cam.y, d = Math.sqrt(ox * ox + oy * oy);
          if ((d < TREE_NEAR) !== (lod === 1)) continue;
        }
        const zMin = this.depth(P, i);
        if (only && (zMin >= SOLID) !== (only === 2)) continue;
        if (near && boxOff(P, i, cam) > (m.nears ? m.nears[i >> 3] : near)) continue;
        if (!this.seen(P, i) || this.hid(P, i, b0, b1)) continue;
        if (zMin > WOOD_NEAR && WH && WH.hidden(P, i, cam, (m.woods ??= new Uint8Array(P.length >> 3)))) continue;
        list[ln++] = i; list[ln++] = zMin;
      }
      if (!ln) return;
      // Sort by 96m distance ring (front-to-back for Early-Z), then by index offset to coalesce adjacent chunks (brush, thin and one
      // before the other, by 8 m)
      const ring = m.brush ? 8 : 96;
      for (let k = 2; k < ln; k += 2) {
        const pi = list[k], pd = list[k + 1], pb = (pd / ring) | 0;
        let j = k - 2;
        while (j >= 0) {
          const jb = (list[j + 1] / ring) | 0;
          if (jb < pb || (jb === pb && P[list[j]] <= P[pi])) break;
          list[j + 2] = list[j]; list[j + 3] = list[j + 1]; j -= 2;
        }
        list[j + 2] = pi; list[j + 3] = pd;
      }
      if (this.md) {
        let cnt = this._mdCnt, off = this._mdOff, dc = 0, a = -1, n = 0;
        const maxC = ln >> 1;
        if (cnt.length < maxC) { cnt = this._mdCnt = new Int32Array(maxC); off = this._mdOff = new Int32Array(maxC); }
        for (let k = 0; k < ln; k += 2) {
          const i = list[k], st = P[i], c = P[i + 1];
          if (a >= 0 && a + n === st) { n += c; continue; }
          if (n) { cnt[dc] = n; off[dc] = a * 4; dc++; }
          a = st; n = c;
        }
        if (n) { cnt[dc] = n; off[dc] = a * 4; dc++; }
        if (dc === 1) gl.drawElements(mode, cnt[0], gl.UNSIGNED_INT, off[0]);
        else if (dc > 1) this.md.multiDrawElementsWEBGL(mode, cnt, 0, gl.UNSIGNED_INT, off, 0, dc);
        return;
      }
      let a = -1, n = 0;
      for (let k = 0; k < ln; k += 2) {
        const i = list[k], st = P[i], cnt = P[i + 1];
        if (a >= 0 && a + n === st) { n += cnt; continue; }
        if (n) gl.drawElements(mode, n, gl.UNSIGNED_INT, a * 4);
        a = st; n = cnt;
      }
      if (n) gl.drawElements(mode, n, gl.UNSIGNED_INT, a * 4);
      return;
    }
    if (this.md) {
      let cnt = this._mdCnt, off = this._mdOff, dc = 0, a = -1, n = 0, ub = -1, set = -1;
      const maxP = P.length >> 3;
      if (cnt.length < maxP) { cnt = this._mdCnt = new Int32Array(maxP); off = this._mdOff = new Int32Array(maxP); }
      const flushMD = () => {
        if (n) { cnt[dc] = n; off[dc] = a * 4; dc++; n = 0; a = -1; }
        if (!dc) return;
        if (ub !== set && uUse) { set = ub; gl.uniform4f(uUse, ub & 1, (ub >> 1) & 1, (ub >> 2) & 1, (ub >> 3) & 1); }
        if (dc === 1) gl.drawElements(mode, cnt[0], gl.UNSIGNED_INT, off[0]);
        else this.md.multiDrawElementsWEBGL(mode, cnt, 0, gl.UNSIGNED_INT, off, 0, dc);
        dc = 0;
      };
      for (let i = 0; i < P.length; i += 8) {
        if (near && boxOff(P, i, cam) > (m.nears ? m.nears[i >> 3] : near)) continue;
        if (only && (this.depth(P, i) >= SOLID) !== (only === 2)) continue;
        if (!this.seen(P, i) || (m.faces && this.away(P, i, m.faces)) || this.hid(P, i, b0, b1)) continue;
        if (m.behind && this.woodHide && this.depth(P, i) > WOOD_NEAR && this.woodHide.hidden(P, i, cam, (m.woods ??= new Uint8Array(P.length >> 3)))) continue; // (as the trees about it are)
        const b = Us ? Us[i >> 3] : 15;
        if (ub >= 0 && b !== ub) flushMD();
        ub = b;
        if (a >= 0 && a + n === P[i]) { n += P[i + 1]; continue; }
        if (n) { cnt[dc] = n; off[dc] = a * 4; dc++; }
        a = P[i]; n = P[i + 1];
      }
      flushMD();
      return;
    }
    let a = -1, n = 0, ub = -1, set = -1;
    const go = () => {
      if (ub !== set && uUse) { set = ub; gl.uniform4f(uUse, ub & 1, (ub >> 1) & 1, (ub >> 2) & 1, (ub >> 3) & 1); }
      gl.drawElements(mode, n, gl.UNSIGNED_INT, a * 4);
    };
    for (let i = 0; i < P.length; i += 8) {
      if (near && boxOff(P, i, cam) > (m.nears ? m.nears[i >> 3] : near)) continue;
      if (only && (this.depth(P, i) >= SOLID) !== (only === 2)) continue;
      if (!this.seen(P, i) || (m.faces && this.away(P, i, m.faces)) || this.hid(P, i, b0, b1)) continue;
      const b = Us ? Us[i / 8] : 15;
      if (a >= 0 && a + n === P[i] && b === ub) { n += P[i + 1]; continue; }
      if (n) go();
      a = P[i]; n = P[i + 1]; ub = b;
    }
    if (n) go();
  }
  /** whether the ground in front of a piece's box hides all of it (groundHide.js), drawn as much nearer as its mesh is (bias)
   * @param {Float32Array} P @param {number} i @param {number} b0 @param {number} b1 */
  hid(P, i, b0, b1) { return !!this.hide && this.hide.hidden(P, i + 2, b0, b1); }
  /** the picture's pixels to one of the page's */ dpr = 1;
  /** whether nothing is drawn of a piece, wherever in its box it is: its faces all look away from the lens, or it's all bars too close to tell apart (F: Mesh.faces, five numbers a piece) @param {Float32Array} P @param {number} i @param {Float32Array} F */
  away(P, i, F) {
    const v = this.v, c = v.cam, o = (i >> 3) * 5, s = F[o + 3], gap = F[o + 4];
    if (gap) { // (as VS has it, for the nearest of it)
      const f = (v.cy_ > 0 ? P[i + 2] - c.x : P[i + 5] - c.x) * v.cy_ + (v.sy_ > 0 ? P[i + 3] - c.y : P[i + 6] - c.y) * v.sy_;
      if (gap * v.F * this.dpr < 3.99 * f) return true;
    }
    if (s > 1) return false;
    const x = c.x - (P[i + 2] + P[i + 5]) / 2, y = c.y - (P[i + 3] + P[i + 6]) / 2, z = c.z - (P[i + 4] + P[i + 7]) / 2, d = Math.sqrt(x * x + y * y + z * z);
    // (a rail far off is drawn wider than it is, a pixel: some to spare for that)
    const r = (Math.hypot(P[i + 5] - P[i + 2], P[i + 6] - P[i + 3], P[i + 7] - P[i + 4]) / 2 + 0.1) / d + 0.01;
    return r < 1 && F[o] * x + F[o + 1] * y + F[o + 2] * z < -d * (s * Math.sqrt(1 - r * r) + r * Math.sqrt(1 - s * s)) && s * s + r * r < 1;
  }
  /** how far in front of the lens a piece's box's nearest corner is (P[i + 2 ..]) @param {Float32Array} P @param {number} i @returns {number} */
  depth(P, i) {
    const pl = this._pl;
    if (!pl) { this.prepFrustum(); return this.depth(P, i); }
    const fx = pl[3], fy = pl[4], fz = pl[5];
    return fx * ((fx >= 0 ? P[i + 2] : P[i + 5]) - pl[0])
      + fy * ((fy >= 0 ? P[i + 3] : P[i + 6]) - pl[1])
      + fz * ((fz >= 0 ? P[i + 4] : P[i + 7]) - pl[2]);
  }
  /** the grass, over the ground drawn @param {number} dpr @param {number} fogD @param {number} fogK @param {number} snow @param {number[]} sky @param {boolean} pre */
  drawGrass(dpr, fogD, fogK, snow, sky, pre) { // eslint-disable-line max-params
    const v = this.v, g = this.grass, scn = v.scn;
    if (!scn || !g.ready()) return;
    const th = scn.grassOf(), unit = dpr * 3; // (three of the page's pixels to one of the picture's, on most screens: as thick on every one)
    g.look(v, this.cv.width / dpr, this.cv.height / dpr, unit, th, this.sees);
    g.draw(v, { w: this.cv.width, h: this.cv.height, dpr, za: +Z_A, zb: +Z_B, sky, fogD, fogK, snow, unit, pre }, th);
  }
  /** whether any of a box (seen's) can be seen @type {(P: Float32Array, i: number) => boolean} */
  sees = (P, i) => this.seen(P, i) && !this.hid(P, i, 0, 0);
  /**
   * Draw the ground as the camera sees it, onto ctx (whose transform is the view's: css pixels at dpr). @param
   * {CanvasRenderingContext2D} ctx @param {{ fogD: number, fogK: number, snow: number, ropeNear?: number, tufts?: boolean }} o
   * @param {boolean} [pre] only on the GPU, not put on ctx, and not counted a frame (preDraw)
   */
  draw(ctx, { fogD, fogK, snow, ropeNear = 220, tufts = false }, pre = false) {
    const v = this.v, sc = v.sc, gl = this.gl, cvs = ctx.canvas, th = sc.theme;
    this.prepFrustum();
    if (this.cv.width !== cvs.width || this.cv.height !== cvs.height) { this.cv.width = cvs.width; this.cv.height = cvs.height; }
    gl.viewport(0, 0, cvs.width, cvs.height);
    const sky = rgb(th.sky[1]);
    if (this.own && !this.sn) this.atlasAhead(); // (first: it draws to the atlas, and a picture begun would have to be set aside)
    gl.clearColor(0, 0, 0, 0); // (the sky and the far hills behind, painted on the 2D canvas, show where no ground is)
    gl.depthMask(true); // (clear only clears what may be written)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const dpr = this.dpr = ctx.getTransform().a || 1;
    const depth = () => { if ((/** @type {any} */ (globalThis)).__glNoDepth) gl.disable(gl.DEPTH_TEST); else { gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); } };
    depth();
    gl.disable(gl.CULL_FACE);
    const cam = v.cam, az = th.sun[0] * Math.PI * 2, el = 0.6;
    const sx = Math.cos(az) * Math.cos(el), sy = Math.sin(az) * Math.cos(el), sz = Math.sin(el);
    const sn = clamp(snow, 0, 1);
    /** @param {Record<string, WebGLUniformLocation | null>} U */
    const setCommon = (U) => {
      gl.uniform3f(U.uCam, cam.x, cam.y, cam.z);
      gl.uniform4f(U.uRot, v.cy_, v.sy_, v.cp_, v.sp_);
      gl.uniform4f(U.uLens, v.cx, v.cyS, v.F, dpr);
      gl.uniform2f(U.uSize, cvs.width, cvs.height);
      gl.uniform3f(U.uSky, sky[0], sky[1], sky[2]);
      gl.uniform4f(U.uFog, fogD, fogK, sn, 0);
      gl.uniform3f(U.uSun, sx, sy, sz);
      gl.uniform3f(U.uSnowC, 0.93, 0.945, 0.965);
    };
    let u = /** @type {Record<string, WebGLUniformLocation | null>} */ (this.u);
    const uD = u, uL = /** @type {Record<string, WebGLUniformLocation | null>} */ (this.uL), uT = /** @type {Record<string, WebGLUniformLocation | null>} */ (this.uT);
    let curP = /** @type {WebGLProgram | null} */ (this.prog);
    gl.useProgram(curP);
    setCommon(u);
    if (sn > 0) this.underRoofs(u);
    let laceInit = false, treeInit = false;
    const fading = this.fading = this.fadingNow(), gone = fading.map((q) => q.no); this.common = setCommon;
    // (hard ground in the wet: wetGround.js)
    const wxs = sc.race?.weather?.state(), wet = this.wet = sn > 0 ? 0 : wetness(sc.race?.weather, sc.course.weather), wetP = wet > 0 ? this.wetProg() : null;
    if (wetP && !this.lastLand) this.lastLand = new LastLand(gl);
    const useSolid = (/** @type {boolean} */ wets = false) => {
      const p = wets && wetP ? wetP : this.prog;
      if (curP !== p) { curP = p; gl.useProgram(p); this.uNow = u = p === wetP ? /** @type {typeof uD} */ (this.uWets) : uD; }
    };
    /** @param {Record<string, WebGLUniformLocation | null>} W */
    const useWater = (W) => { // (what the ground's shader is told besides and this one has not, passes it by)
      const w = waterOf(sc);
      curP = /** @type {WebGLProgram} */ (this.progW); gl.useProgram(curP); setCommon(W);
      gl.uniform3f(W.uPath, Math.cos(az), Math.sin(az), w.path);
      gl.uniform1f(W.uTime, sc.time);
      for (const [at, c] of /** @type {const} */ ([[W.uLow, w.sky], [W.uDeep, w.deep], [W.uGold, w.gold], [W.uBank, w.bank]])) gl.uniform3f(at, c[0] / 255, c[1] / 255, c[2] / 255);
    };
    const useLace = () => {
      if (curP !== this.progL) {
        curP = this.progL; gl.useProgram(curP);
        if (!laceInit) {
          laceInit = true;
          setCommon(uL);
          gl.uniform4f(uL.uGone, gone[0] ?? -1, gone[1] ?? -1, gone[2] ?? -1, gone[3] ?? -1); gl.uniform4f(uL.uGone2, gone[4] ?? -1, gone[5] ?? -1, gone[6] ?? -1, gone[7] ?? -1);
          gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, this.noiseTex); gl.uniform1i(uL.tN, 8);
        }
      }
    };
    const useTreeSolid = () => {
      if (curP !== this.progT) {
        curP = this.progT; gl.useProgram(curP);
        if (!treeInit) {
          treeInit = true;
          setCommon(uT);
        }
      }
    };
    const useBrush = () => {
      if (curP === this.progB) return;
      curP = this.progB; gl.useProgram(curP);
      const U = /** @type {Record<string, WebGLUniformLocation | null>} */ (this.uB);
      setCommon(U); gl.uniform1f(U.uLeft, 1);
      gl.uniform4f(U.uGone, gone[0] ?? -1, gone[1] ?? -1, gone[2] ?? -1, gone[3] ?? -1); gl.uniform4f(U.uGone2, gone[4] ?? -1, gone[5] ?? -1, gone[6] ?? -1, gone[7] ?? -1);
      gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, this.brushT); gl.uniform1i(U.tB, 8);
      laceInit = false; // (its noise is looked up there too)
    };
    const ph = this.photo;
    if (ph) {
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, ph.t); gl.uniform1i(u.tP, 4);
      gl.uniform4f(u.uPh, ph.box[0], ph.box[1], 1 / (ph.box[2] - ph.box[0]), 1 / (ph.box[3] - ph.box[1]));
    }
    const sh = this.shadeT, shade = () => { gl.uniform1i(u.tSh, 7); if (sh) gl.uniform4f(u.uSh, sh.x0, sh.y0, 1 / sh.w, 1 / sh.h); else gl.uniform4f(u.uSh, 0, 0, 0, 0); };
    if (sh) { gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, sh.t); }
    shade();
    if (wetP) {
      const K = /** @type {LastLand} */ (this.lastLand);
      if (!K.t) K.keep(cvs.width, cvs.height, [v.cy_, v.sy_, v.cp_, v.sp_], [v.cx, v.cyS, v.F, dpr]); // (the first: nothing but sky in it)
      useSolid(true); setCommon(u); shade();
      const top = rgb(mix(th.sky[0], '#6b7480', clamp((wxs?.dark ?? 0.35) * 1.6, 0, 0.8)));
      gl.uniform1f(u.uWet, wet); gl.uniform3f(u.uTop, top[0], top[1], top[2]);
      gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, K.t); gl.uniform1i(u.tM, 14);
      gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, K.pool); gl.uniform1i(u.tPool, 15);
      gl.uniform4fv(u.uRotM, K.rot); gl.uniform4fv(u.uLensM, K.lens); gl.uniform2f(u.uSizeM, K.w, K.h);
      gl.uniform1i(u.tP, 4); gl.uniform1i(u.gA, 5); gl.uniform1i(u.gB, 6);
      useSolid();
    }
    if (this.woodHide) this.woodHide.n++;
    /** @param {Mesh} m */
    const mesh = (m) => {
      if (m.sunny && !this.v.sunIn) return;
      gl.depthMask(m.bias[0] <= 0 && !m.lines); // the course lies on the ground without hiding it from itself: its
      // stretches over each other are drawn one over the other in a fixed order, not by a depth that flickers between them
      gl.bindVertexArray(m.vao);
      if (m.lines) {
        if (m.late && !this.v._laid) return;
        useLace();
        gl.disable(gl.CULL_FACE);
        gl.uniform2f(uL.uBias, m.bias[0], m.bias[1]);
        gl.uniform3f(uL.uRope, 0, 0, ropeNear);
        this.drawParts(m, 0, true);
        return;
      }
      if (m.brush) { useBrush(); gl.disable(gl.CULL_FACE); this.drawParts(m, 0, true); return; }
      if (m.lace) {
        // Near/mid trees (< SOLID) use alpha-tested FS_LACE; far trees (>= SOLID) use zero-sampler per-vertex progT.
        useLace();
        gl.uniform2f(uL.uBias, 0, 0);
        gl.uniform3f(uL.uRope, 0, 0, 0);
        gl.disable(gl.CULL_FACE);
        const split = !m.wire;
        this.drawParts(m, split ? 1 : 0, true);
        if (split) {
          useTreeSolid();
          gl.enable(gl.CULL_FACE);
          this.drawParts(m, 2, true);
        }
        return;
      }
      const W = m.water && this.progW ? this.uW : null;
      if (W) useWater(W); else useSolid(m.wets);
      const q = W ?? u;
      gl.uniform2f(q.uBias, m.bias[0], m.bias[1]);
      gl.uniform4f(q.uThin, m.thin?.[0] ?? 0, m.thin?.[1] ?? 0, m.thin?.[2] ?? 0, m.beams ? 2 : m.thin ? 1 : 0);
      gl.uniform4f(q.uPg, m.photo && ph ? ph.k : 0, ph?.g[0] ?? 1, ph?.g[1] ?? 1, ph?.g[2] ?? 1);
      m.tex.forEach((t, k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(q[`t${k}`], k); });
      if (W) gl.uniform1f(W.uEdge, m.thin ? 1 : 0);
      if (m.solid) gl.enable(gl.CULL_FACE); else gl.disable(gl.CULL_FACE);
      gl.uniform1f(q.uWorn, m.worn ? 1 : 0);
      if (wetP && m.wets) gl.uniform1f(q.uMud, m.of === 'course' ? clamp((wet - 0.3) * 1.6, 0, 1) * (1 + soaked(v.sc.race.weather)) : 0);
      if (m.worn) {
        gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
        this.drawParts(m, 0);
        gl.disable(gl.BLEND);
        return;
      }
      if (m.grid) { this.drawGrid(m, { cam, cy: v.cy_, sy: v.sy_, cp: v.cp_, sp: v.sp_, px: v.F * dpr }); return; }
      this.drawParts(m, 0, !!W);
    };
    for (const m of this.meshes) mesh(m);
    gl.disable(gl.CULL_FACE);
    const tf = this.traffic;
    if (tf) { // the cars where they are now (the race's clock)
      const nb = tf.T.update(sc.race?.t ?? 0, cam, v.F * dpr, this._pl, this.hide);
      if (nb) {
        gl.useProgram(this.progC);
        setCommon(/** @type {Record<string, WebGLUniformLocation | null>} */ (this.uCar));
        gl.depthMask(true);
        gl.bindVertexArray(tf.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, tf.buf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, tf.T.V, 0, nb * BOX);
        gl.drawElementsInstanced(gl.TRIANGLES, 30, gl.UNSIGNED_BYTE, 0, nb);
      }
    }
    gl.bindVertexArray(null); this.uNow = uD;
    if (wetP && !pre) /** @type {LastLand} */ (this.lastLand).keep(cvs.width, cvs.height, [v.cy_, v.sy_, v.cp_, v.sp_], [v.cx, v.cyS, v.F, dpr]);
    if (tufts || pre) this.drawGrass(dpr, fogD, fogK, sn, sky, pre);
    this.drawFans(dpr, tufts || pre);
    if (pre) return;
    if (ONE_COPY) this.owed = true; else this.blitGL(ctx, 0, 0, this.cv.width, this.cv.height);
    // once there are many, the sprites drawn longest ago give their textures back (never one drawn in the last few
    // frames: at high speed a runner's stride runs through all its frames in a moment, and each was made again)
    if (this.own && this.spx > 24e6) {
      for (const e of this.own.keys()) {
        if (this.fno - e.f < 30 || this.spx <= 18e6) break;
        this.gl.deleteTexture(e.t); this.own.delete(e); e.live = false; e.t = null; this.spx -= e.px;
      }
    }
    this.fno++;
    this.fresh = !ONE_COPY; this.sn = 0; this.rn = 1; (/** @type {[WebGLTexture, number, number][]} */ (this.runs)).length = 0; this.noBoxes();
    const D0 = /** @type {number[]} */ (this.dirty); D0[0] = Infinity; D0[1] = Infinity; D0[2] = -Infinity; D0[3] = -Infinity;
  }
}

// ---------------------------------------------------------------- drawing things into the 3D picture

/**
 * How far across a triangle (I[k ..], corners in V) reaches between two lines of y: [Infinity, -Infinity] if not at all.
 * @param {Float32Array} V @param {Uint32Array} I @param {number} k @param {number} ya @param {number} yb @returns {[number, number]}
 */
function across(V, I, k, ya, yb) {
  let lo = Infinity, hi = -Infinity;
  for (let t = 0; t < 3; t++) {
    const p = I[k + t] * 13, q = I[k + ((t + 1) % 3)] * 13, x0 = V[p], y0 = V[p + 1], x1 = V[q], y1 = V[q + 1];
    // (the part of each side between the lines)
    let u0 = 0, u1 = 1;
    if (y1 !== y0) {
      const ua = (ya - y0) / (y1 - y0), ub = (yb - y0) / (y1 - y0);
      u0 = Math.max(0, Math.min(ua, ub)); u1 = Math.min(1, Math.max(ua, ub));
    } else if (y0 < ya || y0 > yb) continue;
    if (u0 > u1) continue;
    for (const u of [u0, u1]) { const x = x0 + (x1 - x0) * u; if (x < lo) lo = x; if (x > hi) hi = x; }
  }
  return [lo, hi];
}

/** how far across the ground a piece's box (P[i + 2 ..]) is from the lens @param {Float32Array} P @param {number} i
 * @param {{ x: number, y: number }} cam */
function boxOff(P, i, cam) {
  const x = Math.max(P[i + 2] - cam.x, 0, cam.x - P[i + 5]), y = Math.max(P[i + 3] - cam.y, 0, cam.y - P[i + 6]);
  return Math.sqrt(x * x + y * y);
}

/** @param {string} s @returns {[number, number, number, number] | null} r, g, b (0 to 1), alpha */
/** @type {Map<string, [number, number, number, number] | null>} */ const COLS = new Map();
/** the last one asked for */ let lastS = '#000', /** @type {[number, number, number, number] | null} */ lastC = [0, 0, 0, 1];
/** what colorOf gives for a '#rrggbb', the one list: read before it is asked again @type {[number, number, number, number]} */ const HEXC = [0.5, 0.5, 0.5, 1];
/** @param {string} s @returns {[number, number, number, number] | null} r, g, b (0 to 1), alpha */
function colorOf(s) {
  if (s === lastS) return lastC; // (a thing's shapes mostly come several to a color)
  if (typeof s !== 'string') return null;
  const n = hexInt(s); // (nearly all of them, thousands a second as the haze changes with distance: not kept)
  if (n >= 0) { const c = HEXC; c[0] = (n >> 16) / 255; c[1] = ((n >> 8) & 255) / 255; c[2] = (n & 255) / 255; lastS = s; return (lastC = c); }
  let c = COLS.get(s);
  if (c === undefined) { c = colorOf1(s); if (COLS.size > 8192) COLS.clear(); COLS.set(s, c); }
  lastS = s; lastC = c;
  return c;
}
/** @param {string} s @returns {[number, number, number, number] | null} */
function colorOf1(s) {
  if (s[0] === '#') {
    const h = s.length === 4 ? [...s.slice(1)].map((c) => c + c).join('') : s.slice(1, 7);
    const n = parseInt(h, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, s.length === 9 ? parseInt(s.slice(7), 16) / 255 : 1];
  }
  const m = /^rgba?\(([^)]+)\)$/.exec(s.trim());
  if (!m) return null;
  const p = m[1].split(',').map(Number);
  return [p[0] / 255, p[1] / 255, p[2] / 255, p.length > 3 ? p[3] : 1];
}

/** scratch for the triangles (and their corners' distances) RecCtx hands to GroundGL.push: the same numbers it built in
 * a new array each shape, kept from shape to shape (a few hundred kilobytes of garbage a frame) */
/** corners' places and distances (RecCtx.world) @type {number[]} */ const PX = [];
let TS = new Float64Array(4096), DS = new Float64Array(1024);
/** TS with room for n numbers (and DS for n / 4), what is in them kept @param {number} n */
const room = (n) => {
  if (n > TS.length) { const a = new Float64Array(Math.max(n, TS.length * 2)); a.set(TS); TS = a; }
  if (n / 4 > DS.length) { const a = new Float64Array(Math.max(n / 4, DS.length * 2)); a.set(DS); DS = a; }
};

/**
 * A stand-in for the canvas a thing draws itself on, that puts what it draws into the 3D picture instead, at the
 * thing's distance (GroundGL.push): its pictures (sprites that never change), rectangles, and filled or stroked
 * shapes. Anything else it draws (text, gradients, clips, a picture that may change) can't go, and the thing is
 * drawn on the canvas as before (ok false: what it put in is taken out again).
 */
export class RecCtx {
  /** @param {GroundGL} g @param {CanvasRenderingContext2D} real */
  constructor(g, real) {
    this.g = g; this.real = real; this.canvas = real.canvas;
    /** the real canvas's matrix this frame (ChaseView.glItems) @type {number[] | null} */
    this.base = null;
    this.ok = true; this.d = 1; this.isRec = true;
    /** a thing that lies flat on the ground (a lawn, a track): under the course, over the ground */ this.flat = false;
    /** @type {number[]} the transform, a b c d e f */ this.m = [1, 0, 0, 1, 0, 0];
    /** getTransform's */ this.tm = { a: 0.5, b: 0.5, c: 0.5, d: 0.5, e: 0.5, f: 0.5 };
    /** @type {any[]} */ this.st = [];
    this.sp = 0;
    this.globalAlpha = 1; /** @type {any} */ this.fillStyle = '#000'; /** @type {any} */ this.strokeStyle = '#000';
    this.lineWidth = 1; this.imageSmoothingEnabled = false; this.lineJoin = 'miter'; this.lineCap = 'butt';
    this.globalCompositeOperation = 'source-over'; this.filter = 'none'; this.font = ''; this.textAlign = 'start';
    this.textBaseline = 'alphabetic';
    /** @type {number[][]} subpaths, canvas pixels */ this.P = [];
    /** round()'s, by their sides and their place in the path @type {number[][][]} */ this.rounds = [];
    /** @type {(number[] | null)[]} each subpath's corners' own distances (null or NaN: the thing's) */ this.PD = [];
    /** the distance of the next corner given, if the drawing knows it (ChaseView.path) */ this.nextD = NaN;
    /** what a picture's colors are multiplied by (drawMask) @type {ArrayLike<number>} */ this.tint = WHITE;
    /** @type {any[]} */ this.mark = [0, 0, 0, 0, 0, [0, 0, 0, 0]];
    // anything not here can't be put in the 3D picture: the canvas's other methods are stubs that say so (stubbed once
    // below, on the class: a Proxy around it made every property read a frame slow)
  }
  /** start a thing d from the lens @param {number} d */
  begin(d) {
    const g = this.g, R = /** @type {[WebGLTexture, number, number][]} */ (g.runs), M = this.mark;
    M[0] = g.sn; M[1] = R.length; M[2] = R.length ? R[R.length - 1][2] : 0; M[3] = g.bn;
    const D = /** @type {number[]} */ (M[5]); D[0] = (/** @type {number[]} */ (g.dirty))[0]; D[1] = (/** @type {number[]} */ (g.dirty))[1]; D[2] = (/** @type {number[]} */ (g.dirty))[2]; D[3] = (/** @type {number[]} */ (g.dirty))[3];
    this.ok = true; this.d = d; this.sp = 0;
    const m = this.m, B = this.base;
    if (B) { m[0] = B[0]; m[1] = B[1]; m[2] = B[2]; m[3] = B[3]; m[4] = B[4]; m[5] = B[5]; }
    else { const t = this.real.getTransform(); m[0] = t.a; m[1] = t.b; m[2] = t.c; m[3] = t.d; m[4] = t.e; m[5] = t.f; }
    this.globalAlpha = this.real.globalAlpha; this.fillStyle = '#000'; this.strokeStyle = '#000'; this.lineWidth = 1;
    this.globalCompositeOperation = 'source-over'; this.filter = 'none'; this.P.length = 0; this.PD.length = 0; this.nextD = NaN;
  }
  /** done: false if it couldn't all go into the 3D picture (and none of it did) */
  end() {
    if (this.ok && this.globalCompositeOperation === 'source-over') return true;
    const g = this.g, [sn, nr, last, nb, , dirty] = this.mark;
    g.sn = sn; (/** @type {[WebGLTexture, number, number][]} */ (g.runs)).length = nr; if (nr) (/** @type {[WebGLTexture, number, number][]} */ (g.runs))[nr - 1][2] = last; g.bn = nb;
    const D = /** @type {number[]} */ (g.dirty); D[0] = dirty[0]; D[1] = dirty[1]; D[2] = dirty[2]; D[3] = dirty[3];
    return false;
  }
  /** @param {number} x @param {number} y @returns {[number, number]} */
  tp(x, y) { const m = this.m; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  save() {
    const m = this.m, sp = this.sp++;
    let s = this.st[sp];
    if (!s) s = this.st[sp] = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, ga: 1, fs: '', ss: '', lw: 1, op: '' };
    s.a = m[0]; s.b = m[1]; s.c = m[2]; s.d = m[3]; s.e = m[4]; s.f = m[5];
    s.ga = this.globalAlpha; s.fs = this.fillStyle; s.ss = this.strokeStyle; s.lw = this.lineWidth; s.op = this.globalCompositeOperation;
  }
  restore() {
    if (this.sp <= 0) return;
    const s = this.st[--this.sp], m = this.m;
    m[0] = s.a; m[1] = s.b; m[2] = s.c; m[3] = s.d; m[4] = s.e; m[5] = s.f;
    this.globalAlpha = s.ga; this.fillStyle = s.fs; this.strokeStyle = s.ss; this.lineWidth = s.lw; this.globalCompositeOperation = s.op;
  }
  // (a plain object with the matrix's numbers, all that's read of it, the one object: read before it is asked again. A
  // DOMMatrix an item was a lot of garbage a frame)
  getTransform() {
    const m = this.m, t = this.tm;
    t.a = m[0]; t.b = m[1]; t.c = m[2]; t.d = m[3]; t.e = m[4]; t.f = m[5];
    return /** @type {DOMMatrix} */ (/** @type {unknown} */ (t));
  }
  /** @param {any} a a matrix, or its first number @param {number} [b] @param {number} [c] @param {number} [d] @param {number} [e] @param {number} [f] */
  setTransform(a, b = 0, c = 0, d = 0, e = 0, f = 0) {
    const m = this.m;
    if (typeof a === 'object') { m[0] = a.a; m[1] = a.b; m[2] = a.c; m[3] = a.d; m[4] = a.e; m[5] = a.f; }
    else { m[0] = a; m[1] = b; m[2] = c; m[3] = d; m[4] = e; m[5] = f; }
  }
  resetTransform() { const m = this.m; m[0] = 1; m[1] = 0; m[2] = 0; m[3] = 1; m[4] = 0; m[5] = 0; }
  /** @param {number} a @param {number} b @param {number} c @param {number} d @param {number} e @param {number} f */
  transform(a, b, c, d, e, f) {
    const m = this.m, m0 = m[0], m1 = m[1], m2 = m[2], m3 = m[3], m4 = m[4], m5 = m[5];
    m[0] = m0 * a + m2 * b; m[1] = m1 * a + m3 * b;
    m[2] = m0 * c + m2 * d; m[3] = m1 * c + m3 * d;
    m[4] = m0 * e + m2 * f + m4; m[5] = m1 * e + m3 * f + m5;
  }
  /** @param {number} x @param {number} y */
  translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
  /** @param {number} x @param {number} y */
  scale(x, y) { this.transform(x, 0, 0, y, 0, 0); }
  /** @param {number} a */
  rotate(a) { const c = Math.cos(a), s = Math.sin(a); this.transform(c, s, -s, c, 0, 0); }
  /** as the canvas's: the picture, then where (2 numbers), where and how big (4), or which part of it, where and how big (8)
   * @param {any} img @param {number} a0 @param {number} a1 @param {number} [a2] @param {number} [a3] @param {number} [a4]
   * @param {number} [a5] @param {number} [a6] @param {number} [a7] */
  // eslint-disable-next-line max-params -- the canvas's own (and a list of them made a call was garbage)
  drawImage(img, a0, a1, a2, a3, a4, a5 = 0, a6 = 0, a7 = 0) {
    if (!(img instanceof PixelImage)) { this.ok = false; return; } // (only pictures that never change: a sprite)
    const W = img.width, H = img.height;
    let sx = 0, sy = 0, sw = W, sh = H, dx = a0, dy = a1, dw = W, dh = H;
    if (a4 !== undefined) { sx = a0; sy = a1; sw = a2 ?? 0; sh = a3 ?? 0; dx = a4; dy = a5; dw = a6; dh = a7; }
    else if (a2 !== undefined) { dw = a2; dh = a3 ?? 0; }
    const u0 = sx / W, v0 = sy / H, u1 = (sx + sw) / W, v1 = (sy + sh) / H, m = this.m;
    // (the corners as tp() has them: A, B, C, D)
    const ax = m[0] * dx + m[2] * dy + m[4], ay = m[1] * dx + m[3] * dy + m[5];
    const bx = m[0] * (dx + dw) + m[2] * dy + m[4], by = m[1] * (dx + dw) + m[3] * dy + m[5];
    const cx = m[0] * (dx + dw) + m[2] * (dy + dh) + m[4], cy = m[1] * (dx + dw) + m[3] * (dy + dh) + m[5];
    const qx = m[0] * dx + m[2] * (dy + dh) + m[4], qy = m[1] * dx + m[3] * (dy + dh) + m[5];
    const upright = !m[1] && !m[2] && sx === 0 && sy === 0 && sw === W && sh === H, T = TS;
    T[0] = ax; T[1] = ay; T[2] = u0; T[3] = v0; T[4] = bx; T[5] = by; T[6] = u1; T[7] = v0; T[8] = cx; T[9] = cy; T[10] = u1; T[11] = v1;
    T[12] = ax; T[13] = ay; T[14] = u0; T[15] = v0; T[16] = cx; T[17] = cy; T[18] = u1; T[19] = v1; T[20] = qx; T[21] = qy; T[22] = u0; T[23] = v1;
    this.g.push(img, T, this.tint, this.globalAlpha, this.d, upright ? /** @type {any} */ (img) : null, null, 24);
  }
  /** a white picture in the fill color, x, y, w by h: one picture does for every color @param {PixelImage} img
   * @param {number} x @param {number} y @param {number} w @param {number} h */
  drawMask(img, x, y, w, h) {
    const c = colorOf(this.fillStyle);
    if (!c) { this.ok = false; return; }
    this.tint = c; this.drawImage(img, x, y, w, h); this.tint = WHITE;
  }
  /** @param {number} x @param {number} y @param {number} w @param {number} h */
  fillRect(x, y, w, h) {
    const c = colorOf(this.fillStyle);
    if (!c) { this.ok = false; return; }
    const m = this.m, ax = m[0] * x + m[2] * y + m[4], ay = m[1] * x + m[3] * y + m[5];
    const bx = ax + m[0] * w, by = ay + m[1] * w, dx = ax + m[2] * h, dy = ay + m[3] * h, cx = bx + m[2] * h, cy = by + m[3] * h;
    const T = TS;
    T[0] = ax; T[1] = ay; T[2] = 0; T[3] = 0; T[4] = bx; T[5] = by; T[6] = 0; T[7] = 0; T[8] = cx; T[9] = cy; T[10] = 0; T[11] = 0;
    T[12] = ax; T[13] = ay; T[14] = 0; T[15] = 0; T[16] = cx; T[17] = cy; T[18] = 0; T[19] = 0; T[20] = dx; T[21] = dy; T[22] = 0; T[23] = 0;
    this.g.push(null, T, c, this.globalAlpha * c[3], this.d, null, null, 24);
  }
  /** triangles in canvas pixels (x, y, 0, 0 in fours, three a triangle) in the fill color: pxLine's line, a strip a
   * segment, not a square a pixel @param {ArrayLike<number>} T @param {number} [n] how many of its numbers (all) */
  fillTris(T, n = T.length) {
    const c = colorOf(this.fillStyle);
    if (!c) { this.ok = false; return; }
    if (n) this.g.push(null, T, c, this.globalAlpha * c[3], this.d, null, null, n);
  }
  clearRect() { this.ok = false; }
  beginPath() { this.P.length = 0; this.PD.length = 0; }
  /** @param {number} x @param {number} y */
  moveTo(x, y) { this.P.push(this.tp(x, y)); this.PD.push(Number.isNaN(this.nextD) ? null : [this.nextD]); this.nextD = NaN; }
  /** @param {number} x @param {number} y */
  lineTo(x, y) {
    if (!this.P.length) { this.P.push([]); this.PD.push(Number.isNaN(this.nextD) ? null : []); }
    const m = this.m, i = this.P.length - 1;
    this.P[i].push(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]);
    const q = this.PD[i];
    if (q) { if (Number.isNaN(this.nextD)) this.PD[i] = null; else q.push(this.nextD); }
    this.nextD = NaN;
  }
  closePath() {
    const i = this.P.length - 1, p = this.P[i], q = this.PD[i];
    if (p && p.length >= 2) { p.push(p[0], p[1]); if (q) q.push(q[0]); }
  }
  /** @param {number} x @param {number} y @param {number} w @param {number} h */
  rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
  /** a list for a round shape of n sides, one of those kept from path to path (a runner's shadow is one, two hundred of
   * them a frame): a path is read only until the next is begun @param {number} n @returns {number[]} */
  round(n) {
    const L = /** @type {number[][]} */ (this.rounds[n] ??= []), i = this.P.length, len = (n + 1) * 2;
    let out = L[i];
    if (!out) L[i] = out = new Array(len).fill(0.5);
    if (out.length !== len) out.length = len; // (one a line was drawn on from)
    return out;
  }
  /** @param {number} x @param {number} y @param {number} rx @param {number} ry @param {number} rot @param {number} a0
   * @param {number} a1 */
  ellipse(x, y, rx, ry, rot, a0, a1) {
    const m = this.m, sc = Math.hypot(m[0], m[1]), pr = Math.max(Math.abs(rx), Math.abs(ry)) * sc;
    const n = sidesOf(pr);
    const c = Math.cos(rot), s = Math.sin(rot), out = this.round(n), step = (a1 - a0) / n;
    for (let i = 0, j = 0; i <= n; i++, j += 2) {
      const a = a0 + step * i, ex = Math.cos(a) * rx, ey = Math.sin(a) * ry;
      const px = x + ex * c - ey * s, py = y + ex * s + ey * c;
      out[j] = m[0] * px + m[2] * py + m[4];
      out[j + 1] = m[1] * px + m[3] * py + m[5];
    }
    this.P.push(out); this.PD.push(null);
  }
  /** @param {number} x @param {number} y @param {number} r @param {number} a0 @param {number} a1 */
  arc(x, y, r, a0, a1) { this.ellipse(x, y, r, r, 0, a0, a1); }
  /**
   * A flat shape filled col: its corners as the lens has them (right, up, depth, m numbers of B), the picture's middle
   * and the lens's F. As moveTo, lineTo, closePath and fill of it, with no path made (ChaseView.poly).
   * @param {number[]} B @param {number} m @param {number} cx @param {number} cy @param {number} F @param {any} col
   */
  // eslint-disable-next-line max-params -- called hundreds of times a frame
  world(B, m, cx, cy, F, col) {
    this.beginPath(); this.fillStyle = col;
    const c = colorOf(col);
    if (!c) { this.ok = false; return; }
    const M = this.m, flat = this.flat, X = PX;
    for (let i = 0; i < m; i += 3) {
      const d = B[i + 2], x = cx + (B[i] * F) / d, y = cy - (B[i + 1] * F) / d;
      X[i] = M[0] * x + M[2] * y + M[4]; X[i + 1] = M[1] * x + M[3] * y + M[5]; X[i + 2] = flat ? d * (1 - 0.0012) - 0.015 : d - 0.3;
    }
    this.g.fan(X, m, c, this.globalAlpha * c[3]);
  }
  /** @param {any} [path] */
  fill(path) {
    const c = colorOf(this.fillStyle);
    if (path || !c) { this.ok = false; return; }
    const flat = this.flat;
    /** a corner's own distance as drawn @param {number} e */
    const dOf = (e) => (flat ? e * (1 - 0.0012) - 0.015 : e - 0.3);
    for (let k = 0; k < this.P.length; k++) {
      const p = this.P[k];
      if (p.length < 6) continue;
      const q = this.PD[k];
      let own = !!q;
      if (q) for (let i = 0; i < q.length; i++) if (!(q[i] > 0)) { own = false; break; }
      room(((p.length - 4) / 2) * 12);
      const T = TS, Ds = DS;
      let n = 0, nd = 0;
      for (let i = 2; i + 3 < p.length; i += 2) {
        T[n] = p[0]; T[n + 1] = p[1]; T[n + 2] = 0; T[n + 3] = 0; T[n + 4] = p[i]; T[n + 5] = p[i + 1]; T[n + 6] = 0; T[n + 7] = 0;
        T[n + 8] = p[i + 2]; T[n + 9] = p[i + 3]; T[n + 10] = 0; T[n + 11] = 0; n += 12;
        // (a little nearer than it is, as the things stood whole at one distance are: it stands on the ground; a thing
        // lying on the ground only just nearer, the course nearer again: GroundGL.courseMesh)
        if (own && q) { Ds[nd] = dOf(q[0]); Ds[nd + 1] = dOf(q[i / 2]); Ds[nd + 2] = dOf(q[i / 2 + 1]); nd += 3; }
      }
      if (n) this.g.push(null, T, c, this.globalAlpha * c[3], this.d, null, own ? Ds : null, n);
    }
  }
  /** @param {any} [path] */
  stroke(path) {
    const c = colorOf(this.strokeStyle);
    if (path || !c) { this.ok = false; return; }
    const m = this.m, w = (this.lineWidth * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]))) / 2;
    let segs = 0;
    for (let k = 0; k < this.P.length; k++) { const pl = this.P[k].length; if (pl >= 4) segs += ((pl - 2) >> 1); }
    if (!segs) return;
    room(segs * 24);
    const T = TS;
    let n = 0;
    for (let k = 0; k < this.P.length; k++) {
      const p = this.P[k];
      for (let i = 0; i + 3 < p.length; i += 2) {
        const x0 = p[i], y0 = p[i + 1], x1 = p[i + 2], y1 = p[i + 3], L = Math.hypot(x1 - x0, y1 - y0) || 1;
        const nx = (-(y1 - y0) / L) * w, ny = ((x1 - x0) / L) * w;
        T[n] = x0 + nx; T[n + 1] = y0 + ny; T[n + 2] = 0; T[n + 3] = 0;
        T[n + 4] = x1 + nx; T[n + 5] = y1 + ny; T[n + 6] = 0; T[n + 7] = 0;
        T[n + 8] = x1 - nx; T[n + 9] = y1 - ny; T[n + 10] = 0; T[n + 11] = 0;
        T[n + 12] = x0 + nx; T[n + 13] = y0 + ny; T[n + 14] = 0; T[n + 15] = 0;
        T[n + 16] = x1 - nx; T[n + 17] = y1 - ny; T[n + 18] = 0; T[n + 19] = 0;
        T[n + 20] = x0 - nx; T[n + 21] = y0 - ny; T[n + 22] = 0; T[n + 23] = 0;
        n += 24;
      }
    }
    if (n) this.g.push(null, T, c, this.globalAlpha * c[3], this.d, null, null, n);
  }
}

if (typeof CanvasRenderingContext2D !== 'undefined') {
  const R = /** @type {any} */ (RecCtx.prototype), C = CanvasRenderingContext2D.prototype;
  for (const k of Object.getOwnPropertyNames(C)) {
    if (k in R || k === 'constructor') continue;
    const desc = Object.getOwnPropertyDescriptor(C, k);
    if (typeof desc?.value === 'function') R[k] = function stub() { /** @type {RecCtx} */ (this).ok = false; };
  }
}

/** @type {WeakMap<HTMLCanvasElement, Int16Array & { h?: number }>} */
const PROF = new WeakMap();
/**
 * Each column of a picture: the first and last rows drawn in it (-1, -1 where none), with the picture's height as h.
 * Read once a picture. @param {HTMLCanvasElement | PixelImage} c
 */
function profileOf(c) {
  if (c instanceof PixelImage) return c.prof;
  let P = PROF.get(c);
  if (P) return P;
  const w = c.width, h = c.height;
  P = /** @type {Int16Array & { h?: number }} */ (new Int16Array(2 * w).fill(-1));
  P.h = h;
  const x = c.getContext('2d');
  if (!x || !w || !h) { for (let i = 0; i < w; i++) { P[2 * i] = 0; P[2 * i + 1] = h - 1; } PROF.set(c, P); return P; }
  const d = x.getImageData(0, 0, w, h).data;
  for (let i = 0; i < w; i++) {
    let t = -1, b = -1;
    for (let j = 0; j < h; j++) if (d[(j * w + i) * 4 + 3] >= 128) { if (t < 0) t = j; b = j; }
    P[2 * i] = t; P[2 * i + 1] = b;
  }
  PROF.set(c, P);
  return P;
}

/** the land's color at a world point, between its corners @param {import('./aerialTerrain.js').Terrain} T @param
 * {number} x @param {number} y */
function terrainCol(T, x, y) {
  const fx = clamp((x - T.x0) / T.C, 0, T.nx), fy = clamp((y - T.y0) / T.C, 0, T.ny);
  const i = Math.min(T.nx - 1, Math.floor(fx)), j = Math.min(T.ny - 1, Math.floor(fy)), u = fx - i, w = fy - j, N = T.nx + 1;
  const c = [0, 1, 2].map((e) => {
    const q = (/** @type {number} */ a, /** @type {number} */ b) => T.CR[(b * N + a) * 3 + e];
    return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - w) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * w;
  });
  const h = (/** @type {number} */ n) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0');
  return `#${h(c[0])}${h(c[1])}${h(c[2])}`;
}

// ---------------------------------------------------------------- what hides things
const STEP = 8, BINS = 130, BK = 14; // columns STEP css px apart; depth in bands of a fourteenth of e
/** the occluder's lines, kept from one to the next */
let OCC = new Float32Array(0);

/**
 * Where the ground hides things in this frame: for each column of the picture, how high on screen the ground nearer
 * than each depth reaches (by marching out over the land along the column). Something d meters off is hidden below
 * that line for its depth. @param {View} v @param {number} W @param {number} H @param {(x: number, y: number) =>
 * number} land @param {number} reach @param {number} [hi] no land higher than this (m)
 */
export function occluder(v, W, H, land, reach, hi = Infinity) {
  // (in an array kept from frame to frame: a new one a frame, a few hundred kilobytes, was much of what the page let go
  // of each frame at speed; what was worked out from the last one is let go before the next is asked for)
  const n = Math.ceil(W / STEP) + 1;
  if (OCC.length < n * BINS) OCC = new Float32Array(n * BINS);
  const top = OCC.subarray(0, n * BINS).fill(Infinity);
  const cam = v.cam, cy = v.cy_, sy = v.sy_, cp = v.cp_, sp = v.sp_, F = v.F;
  // (a column stops once no land as high as the highest there is could come up over the line it has so far: the rest
  // of its bands get that line all the same, below. Land above the lens shows lower on the picture the further off
  // it is; land below it never comes over the horizon)
  const Hh = hi - cam.z, cyS = v.cyS, yHor = cyS - (F * sp) / cp;
  // (every column steps out the same distances: each step's own numbers worked out once, not once a column, the same
  // numbers in the same order; and where the column may stop there, the line it stops under: NaN, it can't)
  let K = 0;
  for (let f = 0.5; f < reach; f = f * 1.06 + 0.35) K++;
  const FS = new Float64Array(K), FC = new Float64Array(K), FY = new Float64Array(K), FX = new Float64Array(K), BR = new Float64Array(K);
  for (let f = 0.5, k = 0; k < K; f = f * 1.06 + 0.35, k++) {
    FS[k] = f * sp; FC[k] = f * cp; FX[k] = f * cy; FY[k] = f * sy; BR[k] = NaN;
    if (hi < Infinity) {
      const den = f * cp - Hh * sp;
      if (den > NEAR) BR[k] = Hh > 0 ? cyS - (F * (f * sp + Hh * cp)) / den : yHor;
    }
  }
  const cx0 = cam.x, cy0 = cam.y, cz = cam.z;
  for (let c = 0; c < n; c++) {
    const u = (c * STEP - v.cx) / F, row = c * BINS;
    // (the land's height a step back is near enough a start that one more look finds where the column meets it)
    let dz = land(cx0 + 0.5 * cy, cy0 + 0.5 * sy) - cz, lo = Infinity;
    for (let k = 0; k < K; k++) {
      if (lo < Infinity && lo <= BR[k]) break;
      const fc = FC[k], lat = u * (fc - dz * sp), x = cx0 + FX[k] + lat * sy, y = cy0 + FY[k] - lat * cy;
      dz = land(x, y) - cz;
      const c2 = fc - dz * sp;
      if (c2 < NEAR) continue;
      const c1 = FS[k] + dz * cp, yS = cyS - (c1 * F) / c2, b = Math.min(BINS - 1, Math.max(0, Math.floor(Math.log(Math.max(1, c2)) * BK)));
      if (yS < top[row + b]) top[row + b] = yS;
      if (yS < lo) lo = yS;
    }
    for (let b = 1; b < BINS; b++) if (top[row + b - 1] < top[row + b]) top[row + b] = top[row + b - 1];
  }
  /** @type {Map<number, { path: Path2D | null, min: number }>} */ const cache = new Map();
  /** the band of depths that hide something d off: those well in front of it @param {number} d */
  const bandOf = (d) => Math.floor(Math.log(Math.max(1, d * 0.95 - 1)) * BK) - 1;
  return {
    /** the line, as a clip of what's above it, and its highest point @param {number} d */
    clipFor(d) {
      const b = bandOf(d);
      if (b < 0) return { path: null, min: Infinity };
      let e = cache.get(b);
      if (e) return e;
      let min = Infinity;
      for (let c = 0; c < n; c++) min = Math.min(min, top[c * BINS + b]);
      let path = null;
      if (min < H) {
        path = new Path2D();
        const at = (/** @type {number} */ c) => Math.min(top[c * BINS + b], 2 * H);
        path.moveTo(-W, -H); path.lineTo(2 * W, -H); path.lineTo(2 * W, at(n - 1));
        for (let c = n - 1; c >= 0; c--) path.lineTo(c * STEP, at(c));
        path.lineTo(-W, at(0)); path.closePath();
      }
      e = { path, min };
      cache.set(b, e);
      return e;
    },
    /** the line at screen x for something d off @param {number} x @param {number} d */
    yAt(x, d) {
      const b = bandOf(d);
      if (b < 0) return Infinity;
      const c = clamp(Math.round(x / STEP), 0, n - 1);
      return top[c * BINS + b];
    },
  };
}
