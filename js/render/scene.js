// Broadcast-style side view of a cross country race.
// Oblique projection: distance along the course runs left→right, lateral position
// on the course runs into the screen. Far scenery is parallax tiles; everything
// on the course (trees, fans, tape, features) is world-locked and seeded per metre.

import { clamp, lerp, mix, shade, rgba, hashStr, RNG, fmtTime, luminance, store } from '../util.js';
import { GRADE, lightSprite, lightClouds, soften, groundTile, lightLeak, realTree } from './realism.js';
import { computePose, drawRunnerFigure, drawSpectator, kitFor, roundRect, fallAmount } from './runner.js';
import { shortName } from '../sim/athlete.js';
import { ChaseView } from './chase.js';
import { sideItems, runnerShift, jumpPose, jumpLegs, splashFx } from './steeple.js';
import { placeLandmarks } from './landmarks.js';
import { standAt, standKind, across, trackProps, makeStandTile, drawMast, drawBoard, boardInfo, drawArenaRoof } from './stadium.js';
import { ovalOf, bankLift, acrossOn, trackWidth } from '../data/oval.js';
import { buildSide, drawPuddle, drawSideMid, sideCanopy, sideField, sideCourse, sideShadows, sideTreeList, sideCrowd, sideFurniture, sideCourseItems, sideNear } from './sideScenery.js';
import { sideTrackGround, sideTrack, thinAt } from './trackScenery.js';
import { styleFrom, artScale, scenePalette, Quantizer } from './pixel.js';
import { PixelPeople } from './pixelPeople.js';
import { sunIn, easeTo } from './skyEase.js';
import { fineFactor } from './pixelFine.js';
import { cached, lookKey } from './bakeCache.js';
import { treePlan, pixelTree, treeBand, trunkRects } from './pixelArt.js';
import { pxFieldSide, pxCourseSide, flattenScene, flattenFar, flattenSide, bandFill, PxBatch } from './pixelGround.js';

const TAU = Math.PI * 2;
const BANK_SIDE = 0.7; // how much of a bank's true height the side view draws (see bankY)
const H1 = (i, salt) => {
  let x = (Math.imul(i | 0, 374761393) + Math.imul(salt, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};

const AUTUMN = ['#c8641e', '#d98b2b', '#b8452a', '#e2b13c', '#8a8f3a', '#a8662a', '#c97a2c'];
const COATS = ['#1f3a5f', '#8b1e2d', '#2f5d3a', '#d4a017', '#3a3a3a', '#6b4c9a', '#c4512d', '#e8e4da', '#1b6b73', '#a33b5c', '#556b2f', '#203040'];

export class Scene {
  // opts (split screen, js/ui/splitScreen.js): res, a share of the device's resolution to draw
  // at (not the pixel style); artW(), the width whose art pixels the pixel style uses, so a view
  // of a split screen has pixels as big as the whole screen's; near, how much closer the side
  // view is; reach, how far ahead the behind view draws (chase.js); shared, an object { tick }
  // that the views of one race share, so what moves runners on screen moves them once a frame,
  // and the pictures of people are baked once for all of them
  constructor(canvas, opts = {}) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.opts = opts;
    this.camS = 0; this.camElev = 0; this.ex = 1.5; this.zoom = 1; this.zoomTarget = 1;
    this.parts = []; this.rain = []; this.time = 0;
    this.follow = null; this.highlightTeam = null;
    this.timeScale = 1;
    this.insetBottom = 0;
    this.labels = 'auto';
    this.view = 'side'; // or 'chase': behind the followed runner
    this.useStyle(store.get('harrier.gfx'));
  }

  // graphics style (this.style): 'pixel' (pixel art, the default: pixel.js), 'real' (light,
  // texture, haze, a filmic grade) or 'cartoon' (flat colour). The pixel style draws the
  // realistic scene's detail, so this.gfx, which the drawing code checks, is 'real' for it.
  useStyle(g) {
    this.style = styleFrom(g);
    this.gfx = this.style === 'cartoon' ? 'cartoon' : 'real';
    this.pixel = this.style === 'pixel';
    this.cv.style.filter = this.style === 'real' ? GRADE : '';
  }
  setGfx(g) {
    this.useStyle(g);
    store.set('harrier.gfx', this.style);
    if (this.course) { this.resize(true); this.chase = null; }
  }

  setRace(race) {
    this.race = race; this.track = race.track; this.course = race.course; this.theme = race.course.theme;
    this.seed = hashStr(race.course.id);
    this.sunDir = this.theme.sun[0] < 0.5 ? -1 : 1; // which side the sun is on
    this.cold = this.course.temp <= 7;
    this.wet = this.course.weather === 'rain' || this.course.weather === 'drizzle';
    this.hays = this.track.features.filter((f) => f.type === 'hay');
    this.geom = this.course.track ? ovalOf(this.course) : null; // lanes, and the bank on an indoor oval
    this.camS = (race.player || race.runners[0]).s;
    this.camElev = this.track.elevAt(Math.max(0, this.camS));
    this.parts = [];
    this.chase = null;
    this.sunE = null;
    this.resize(true);
  }

  // put the side view's camera straight on the runner it follows, as if it had been there all
  // along (the title screen's race starts mid-race: without this the first second was the
  // camera swooping in from the last course, a screen of grass at the wrong height)
  snapCamera() {
    const f = this.follow || this.race?.player || this.race?.leader;
    if (!f) return;
    this.zoom = this.zoomTarget;
    const ppm = this.basePpm * this.zoom;
    this.camS = this.fixedS != null ? this.fixedS : f.s + (this.W * 0.12) / ppm;
    this.camElev = this.track.elevAt(clamp(this.camS, 0, this.track.D));
    this.exSnap = true;
  }

  resize(force) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * (this.pixel ? 1 : this.opts.res || 1);
    const W = this.cv.clientWidth || 800, H = this.cv.clientHeight || 450;
    if (!force && W === this.W && H === this.H && dpr === this.devDpr) return;
    this.W = W; this.H = H; this.dpr = this.devDpr = dpr;
    this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr);
    // the pixel style draws into a small canvas of art pixels (this.dpr < 1 then: everything
    // cached is built at the art resolution too) and puts it on screen at the end of a frame
    this.out = this.cv.getContext('2d');
    if (this.pixel) {
      const A = (this.artPx = artScale(this.opts.artW?.() || W, dpr));
      this.dpr = dpr / A;
      this.art ||= document.createElement('canvas');
      this.art.width = Math.ceil(this.cv.width / A); this.art.height = Math.ceil(this.cv.height / A);
      this.ctx = this.art.getContext('2d', { willReadFrequently: true });
      this.ctx.imageSmoothingEnabled = false; // every sprite and tile is put down pixel for pixel
      this.fine = fineFactor(A, dpr); // people are drawn on a finer grid (pixelFine.js)
      this.pp = new PixelPeople(this);
    } else { this.ctx = this.out; this.art = null; this.pp = null; }
    // a phone held upright shows less of the course, closer: 42 m across was ants on a 390 px screen
    // (and closer still in the pixel style, where a runner needs some 40 pixels to have a face)
    this.basePpm = this.course?.track ? clamp(Math.min(W / (W < H ? 15 : 26), H / 13), 12, 52) : clamp(Math.min(W / (W < H ? (this.pixel ? 16 : 19) : 33), H / 17), 10, 42)
    this.basePpm *= this.opts.near || 1; // a small view of a split screen: a little closer, so less to draw and bigger runners
    if (this.course) this.buildLayers();
  }

  // ---------------------------------------------------------------- layers
  buildLayers() {
    const { W, H, dpr, theme } = this;
    this.skyFor = -1;
    const tileW = 2200;
    // the backdrop is kept for the next race on this course in this style at this size (bakeCache.js)
    this.backTile = cached(`back|${lookKey(this.course)}|${this.style}|${this.gfx}|${H}|${dpr}`, () => {
      let c = this.makeBackdrop(tileW, Math.round(H * 0.34), this.course.track && theme.backdrop === 'stadium' ? 'rolling' : theme.backdrop);
      if (this.gfx === 'real') c = soften(c, this.pixel ? 0 : 1.4 * dpr, theme.sky[1], 0.1);
      if (this.pixel) flattenScene(c); // flat colour, hard edges (pixelGround.js)
      return c;
    });
    // a track: one tile per kind of stand the venue has, and a fence where it has none
    this.standTiles = null;
    if (this.course.track) {
      this.standTiles = {};
      const kinds = new Set(['none', ...(this.course.stands || []).map(standKind)]);
      [...kinds].forEach((k, i) => { this.standTiles[k] = makeStandTile((w, h) => this.canvas(w, h), tileW, Math.round(H * 0.24), k, theme, this.seed + 101 + i, { course: this.course, pxm: this.basePpm * 0.3 }); });
      this.props = trackProps(this.course);
    }
    // the clouds, far tree line, tree sprites and the side view's layers are made when first
    // wanted (farLayers, sideLayers): the behind view on a cross country course needs none of them
    this.farDone = this.sideDone = false;
    this.cloudTile = this.farTreeTile = this.side = null;
    const kinds = new Set([theme.trees]);
    if (theme.trees === 'palm') kinds.add('eucalyptus');
    this.treeKinds = [...kinds];
    this.tex = null;
    // (the views of a split screen share one: the colours kept for people baked in one view are
    // kept in all of them, as they share those people: pixelPeople.js)
    const sh = this.opts.shared, newQ = () => new Quantizer(scenePalette(theme, this.course));
    this.quant = !this.pixel ? null : sh ? (sh.quant?.course === this.course ? sh.quant.q : (sh.quant = { course: this.course, q: newQ() }).q) : newQ();
    this.treeMaps = null; this.treePx = 0; this.gk = null;
    if (this.gfx === 'real') {
      const pat = (kind, base, sd) => { const p = this.ctx.createPattern(groundTile(kind, base, sd), 'repeat'); return p; };
      if (!this.course.indoor && !this.pixel) this.tex = { rough: pat('grass', theme.rough, 3), grass: pat('grass', theme.grass, 5), mud: pat('mud', theme.dirt, 7), dirt: pat('dirt', theme.dirt, 9) };
    }
    // vignette + grain
    const v = document.createElement('canvas'); v.width = Math.round(W * dpr / 2); v.height = Math.round(H * dpr / 2);
    const vc = v.getContext('2d');
    const g = vc.createRadialGradient(v.width / 2, v.height * 0.55, Math.min(v.width, v.height) * 0.35, v.width / 2, v.height * 0.55, Math.max(v.width, v.height) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,14,12,0.38)');
    vc.fillStyle = g; vc.fillRect(0, 0, v.width, v.height);
    this.vignette = v;
    const gr = document.createElement('canvas'); gr.width = gr.height = 160;
    const gc = gr.getContext('2d'); const id = gc.createImageData(160, 160);
    const R = new RNG(this.seed);
    for (let i = 0; i < id.data.length; i += 4) { const n = R.next() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = n; id.data[i + 3] = 12; }
    gc.putImageData(id, 0, 0);
    this.grain = this.ctx.createPattern(gr, 'repeat');
    // rain
    this.rain = [];
    const nRain = this.race?.weather ? 320 : this.course.weather === 'rain' ? 220 : this.course.weather === 'drizzle' ? 90 : 0;
    for (let i = 0; i < nRain; i++) this.rain.push({ x: Math.random() * W, y: Math.random() * H, l: 10 + Math.random() * 16, v: 700 + Math.random() * 400 });
    this.flakes = [];
    if (this.race?.weather) for (let i = 0; i < 260; i++) this.flakes.push({ x: Math.random() * W, y: Math.random() * H, r: 1.4 + Math.random() * 2.4, v: 40 + Math.random() * 60, p: Math.random() * TAU });
  }

  // the clouds and the far tree line (the side view, and the behind view at a track)
  farLayers() {
    if (this.farDone) return;
    this.farDone = true;
    const { H, dpr } = this, tileW = 2200;
    this.cloudTile = this.makeClouds(tileW, Math.round(H * 0.4));
    this.farTreeTile = this.makeFarTrees(tileW, Math.round(H * 0.12));
    if (this.gfx === 'real') {
      lightClouds(this.cloudTile);
      if (!this.pixel) this.farTreeTile = soften(this.farTreeTile, 0.7 * dpr);
    }
    if (this.pixel) flattenFar(this);
  }
  // the side view's: tree sprites, and on a cross country course its sky, tree lines, field,
  // crowd and furniture (sideScenery.js)
  sideLayers() {
    if (this.sideDone) return;
    this.farLayers();
    this.sideDone = true;
    this.sprites = {};
    for (const k of this.treeKinds) {
      this.sprites[k] = [];
      for (let i = 0; i < 6; i++) this.sprites[k].push(this.makeTree(k, new RNG(this.seed + i * 17), Math.round(this.basePpm * 13 * this.dpr)));
    }
    buildSide(this);
    if (this.pixel) flattenSide(this.side);
  }

  canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * this.dpr)); c.height = Math.max(1, Math.round(h * this.dpr)); const x = c.getContext('2d'); x.scale(this.dpr, this.dpr); return [c, x]; }

  makeClouds(w, h) {
    const [c, x] = this.canvas(w, h);
    const R = new RNG(this.seed + 3);
    const wx = this.course.weather;
    if (wx === 'fog') return c;
    const base = mix(this.theme.sky[1], '#ffffff', 0.5);
    if (wx === 'clear') {
      for (let i = 0; i < 7; i++) {
        const cx = R.range(0, w), cy = R.range(h * 0.15, h * 0.6), s = R.range(40, 110);
        for (let k = 0; k < 7; k++) {
          const px = cx + R.range(-s, s), py = cy + R.range(-s * 0.2, s * 0.15), r = R.range(s * 0.3, s * 0.6);
          for (const dx of [-w, 0, w]) {
            const g = x.createRadialGradient(px + dx, py - r * 0.3, 1, px + dx, py, r);
            g.addColorStop(0, rgba('#ffffff', 0.85)); g.addColorStop(0.7, rgba(base, 0.5)); g.addColorStop(1, rgba(base, 0));
            x.fillStyle = g; x.beginPath(); x.arc(px + dx, py, r, 0, TAU); x.fill();
          }
        }
      }
    } else {
      const dark = wx === 'rain' ? 0.35 : 0.2;
      for (let i = 0; i < 26; i++) {
        const cx = R.range(0, w), cy = R.range(0, h * 0.75), rw = R.range(120, 320), rh = R.range(14, 40);
        const col = mix(this.theme.sky[0], '#2a2f35', R.range(0, dark));
        for (const dx of [-w, 0, w]) {
          const g = x.createRadialGradient(cx + dx, cy, 1, cx + dx, cy, rw);
          g.addColorStop(0, rgba(col, 0.55)); g.addColorStop(1, rgba(col, 0));
          x.save(); x.translate(cx + dx, cy); x.scale(1, rh / rw); x.translate(-cx - dx, -cy);
          x.fillStyle = g; x.beginPath(); x.arc(cx + dx, cy, rw, 0, TAU); x.fill(); x.restore();
        }
      }
    }
    return c;
  }

  makeBackdrop(w, h, kind = this.theme.backdrop) {
    const [c, x] = this.canvas(w, h);
    const R = new RNG(this.seed + 11);
    const th = this.theme, haze = th.sky[1];
    const far = mix(th.back, haze, 0.55), mid = mix(th.back, haze, 0.25), near = th.back;
    const wrap = (fn) => { for (const dx of [-w, 0, w]) { x.save(); x.translate(dx, 0); fn(); x.restore(); } };
    const ridge = (col, y0, amp, rough, seed) => {
      const r2 = new RNG(seed); const pts = [];
      const n = 64; const ph = [r2.range(0, 6), r2.range(0, 6), r2.range(0, 6)];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const yy = y0 - amp * (0.5 + 0.3 * Math.sin(t * TAU * 2 + ph[0]) + 0.15 * Math.sin(t * TAU * 5 + ph[1]) + rough * 0.12 * Math.sin(t * TAU * 13 + ph[2]) + rough * 0.06 * (r2.next() - 0.5));
        pts.push([t * w, yy]);
      }
      wrap(() => { x.fillStyle = col; x.beginPath(); x.moveTo(0, h); for (const [px, py] of pts) x.lineTo(px, py); x.lineTo(w, h); x.fill(); });
      return pts;
    };
    const buildings = (col, n, hmin, hmax, opts = {}) => {
      let px = 0;
      while (px < w) {
        const bw = R.range(18, 60), bh = R.range(hmin, hmax) * h;
        x.fillStyle = col; x.fillRect(px, h - bh, bw - 2, bh);
        if (opts.windows) {
          x.fillStyle = rgba('#ffffff', 0.13);
          for (let wy = h - bh + 5; wy < h - 4; wy += 6) for (let wx = px + 3; wx < px + bw - 5; wx += 5) if (R.chance(0.6)) x.fillRect(wx, wy, 2, 2.5);
        }
        if (opts.tanks && R.chance(0.22)) { // rooftop water tower
          const tx = px + bw * 0.5; const ty = h - bh;
          x.fillStyle = col; x.fillRect(tx - 5, ty - 14, 10, 10);
          x.beginPath(); x.moveTo(tx - 6, ty - 14); x.lineTo(tx, ty - 20); x.lineTo(tx + 6, ty - 14); x.fill();
          x.fillRect(tx - 5, ty - 4, 1.2, 4); x.fillRect(tx + 4, ty - 4, 1.2, 4);
        }
        px += bw + R.range(0, 6);
      }
    };
    switch (kind) {
      case 'stadium': {
        ridge(far, h * 0.85, h * 0.12, 0.2, this.seed);
        this.dotTrees(x, w, h, mid, R, 0.9);
        const top = h * 0.22, seat = mix('#5b6470', haze, 0.1), roof = mix('#d9dde2', haze, 0.1);
        x.fillStyle = mix('#3f4750', haze, 0.08); x.fillRect(0, top, w, h - top); // the stand's back wall
        // crowd: tiers of seats packed with heads and shirts, darker in the shade under the roof
        const shirts = ['#e8e4da', '#2f5c9e', '#c8102e', '#f2c230', '#1d6b3c', '#ffffff', '#3b3b3b', '#d97a2b', '#7b4fa0', '#5fa8d3'];
        const skin = ['#f1c9a5', '#d19a6e', '#8d5a3b', '#5a3624'];
        const rows = Math.max(14, Math.floor((h - top) / 7)), rh = (h - top - 6) / rows;
        for (let row = 0; row < rows; row++) {
          const y = top + 6 + row * rh, f = row / rows, shadeK = f < 0.3 ? 0.4 - f : 0.08;
          x.fillStyle = mix(seat, '#000', shadeK); x.fillRect(0, y + rh * 0.55, w, rh * 0.45);
          if (row % 9 === 8) { x.fillStyle = mix('#8a939c', '#000', shadeK); x.fillRect(0, y + rh * 0.4, w, rh * 0.6); continue; } // a walkway
          const sz = rh * 0.42;
          for (let px = R.range(0, 3); px < w; px += sz * R.range(1.25, 1.6)) {
            if (R.next() < 0.1) continue; // empty seats
            x.fillStyle = mix(mix(shirts[Math.floor(R.next() * shirts.length)], haze, 0.08), '#000', shadeK);
            x.fillRect(px, y + rh * 0.25, sz, rh * 0.5);
            x.fillStyle = mix(skin[Math.floor(R.next() * 4)], '#000', shadeK);
            x.fillRect(px + sz * 0.15, y, sz * 0.7, rh * 0.28);
          }
        }
        // stairways up through the stand
        x.fillStyle = mix('#a2a9b0', '#000', 0.1);
        for (let sx2 = 60; sx2 < w; sx2 += 180) x.fillRect(sx2, top + 6, 5, h - top - 6);
        // roof canopy and its shadow
        x.fillStyle = roof; x.fillRect(0, top - 8, w, 8);
        x.fillStyle = 'rgba(0,0,0,0.2)'; x.fillRect(0, top, w, (h - top) * 0.22);
        // floodlight towers
        for (const fx of [w * 0.12, w * 0.46, w * 0.8]) {
          x.fillStyle = mix('#6b737c', haze, 0.3); x.fillRect(fx - 1.5, h * 0.02, 3, top);
          x.fillStyle = mix('#e9ecef', haze, 0.2); x.fillRect(fx - 14, h * 0.02 - 8, 28, 10);
        }
        break;
      }
      case 'city':
        ridge(far, h * 0.75, h * 0.25, 0.3, this.seed);
        buildings(mix(far, th.back, 0.4), 0, 0.15, 0.42, { windows: false });
        buildings(mid, 0, 0.08, 0.3, { windows: true, tanks: true });
        break;
      case 'citysmall': {
        ridge(far, h * 0.8, h * 0.2, 0.3, this.seed);
        buildings(mid, 0, 0.05, 0.16, { windows: true });
        for (const [px, bh, bw] of [[w * 0.3, 0.62, 26], [w * 0.36, 0.5, 34], [w * 0.72, 0.4, 22]]) { x.fillStyle = mix(mid, far, 0.3); x.fillRect(px, h - bh * h, bw, bh * h); }
        x.fillRect(w * 0.3 + 12, h - 0.62 * h - 24, 2, 24);
        break;
      }
      case 'mountains': ridge(far, h * 0.45, h * 0.55, 1.6, this.seed); ridge(mid, h * 0.75, h * 0.4, 1.2, this.seed + 1); break;
      case 'rolling': ridge(far, h * 0.75, h * 0.35, 0.2, this.seed); ridge(mid, h * 0.92, h * 0.3, 0.2, this.seed + 1); this.dotTrees(x, w, h, mid, R); break;
      case 'mesa': {
        ridge(far, h * 0.7, h * 0.3, 0.6, this.seed);
        for (let i = 0; i < 5; i++) { const mx = R.range(0, w), mw = R.range(120, 300), mh = R.range(0.25, 0.45) * h; wrap(() => { x.fillStyle = mid; x.beginPath(); x.moveTo(mx - mw * 0.6, h); x.lineTo(mx - mw * 0.4, h - mh); x.lineTo(mx + mw * 0.4, h - mh); x.lineTo(mx + mw * 0.6, h); x.fill(); }); }
        break;
      }
      case 'firs': ridge(far, h * 0.6, h * 0.4, 0.5, this.seed); this.firRidge(x, w, h * 0.85, mid, R, 18); break;
      case 'plains': {
        ridge(far, h * 0.94, h * 0.08, 0.2, this.seed);
        this.dotTrees(x, w, h, mid, R, 0.96);
        const wt = w * 0.4; x.fillStyle = mid; x.fillRect(wt - 1, h * 0.62, 2, h * 0.32); x.fillRect(wt + 10, h * 0.62, 2, h * 0.32);
        x.beginPath(); x.ellipse(wt + 6, h * 0.58, 16, 9, 0, 0, TAU); x.fill();
        x.fillRect(w * 0.75, h * 0.7, 12, h * 0.3); x.beginPath(); x.arc(w * 0.75 + 6, h * 0.7, 6, Math.PI, TAU); x.fill();
        break;
      }
      case 'london': {
        ridge(far, h * 0.92, h * 0.06, 0.2, this.seed);
        buildings(mix(far, mid, 0.5), 0, 0.06, 0.2, { windows: false });
        const cx = w * 0.45; x.fillStyle = mid;
        x.beginPath(); x.moveTo(cx - 22, h); x.lineTo(cx - 2, h * 0.08); x.lineTo(cx + 3, h * 0.12); x.lineTo(cx + 22, h); x.fill(); // glass spire
        x.fillStyle = mix(mid, '#ffffff', 0.12); x.beginPath(); x.moveTo(cx + 1, h * 0.12); x.lineTo(cx + 22, h); x.lineTo(cx + 8, h); x.fill();
        x.fillStyle = mid;
        const dx = w * 0.3; x.fillRect(dx - 26, h * 0.72, 52, h * 0.28); x.fillRect(dx - 15, h * 0.62, 30, h * 0.12);
        x.beginPath(); x.arc(dx, h * 0.62, 15, Math.PI, TAU); x.fill(); x.fillRect(dx - 2, h * 0.5, 4, h * 0.08); // dome
        const gx = w * 0.55; x.beginPath(); x.moveTo(gx - 10, h); x.quadraticCurveTo(gx - 13, h * 0.4, gx, h * 0.33); x.quadraticCurveTo(gx + 13, h * 0.4, gx + 10, h); x.fill();
        x.fillRect(w * 0.6, h * 0.42, 18, h * 0.58); x.fillRect(w * 0.64, h * 0.3, 14, h * 0.7); x.fillRect(w * 0.52, h * 0.5, 16, h * 0.5);
        x.strokeStyle = mid; x.lineWidth = 1.5;
        for (const kx of [w * 0.38, w * 0.68]) { x.beginPath(); x.moveTo(kx, h); x.lineTo(kx, h * 0.35); x.lineTo(kx + 50, h * 0.35); x.moveTo(kx - 14, h * 0.35); x.lineTo(kx, h * 0.35); x.stroke(); }
        buildings(mix(mid, near, 0.3), 0, 0.04, 0.12, { windows: true });
        break;
      }
      case 'crag': {
        ridge(far, h * 0.9, h * 0.12, 0.3, this.seed);
        const cx = w * 0.42;
        x.fillStyle = mid;
        x.beginPath(); x.moveTo(cx - 420, h); x.quadraticCurveTo(cx - 260, h * 0.5, cx - 120, h * 0.38); x.lineTo(cx - 40, h * 0.06); x.lineTo(cx + 10, h * 0.03);
        x.quadraticCurveTo(cx + 80, h * 0.2, cx + 160, h * 0.3); x.lineTo(cx + 230, h * 0.33); x.lineTo(cx + 250, h * 0.5); x.quadraticCurveTo(cx + 380, h * 0.75, cx + 520, h); x.fill();
        // the crags: a cliff band with vertical hatching
        x.fillStyle = shade(mid, -0.12);
        x.beginPath(); x.moveTo(cx + 120, h * 0.42); x.lineTo(cx + 330, h * 0.45); x.lineTo(cx + 340, h * 0.55); x.lineTo(cx + 130, h * 0.53); x.fill();
        x.strokeStyle = shade(mid, -0.22); x.lineWidth = 1;
        for (let i = 0; i < 40; i++) { const px = cx + 125 + i * 5.2; x.beginPath(); x.moveTo(px, h * 0.43 + i * 0.1); x.lineTo(px + 1, h * 0.53 + i * 0.05); x.stroke(); }
        x.fillStyle = mix(mid, near, 0.4);
        for (let i = 0; i < 8; i++) { const sx = w * 0.78 + i * 18; x.fillRect(sx, h * 0.8, 10, h * 0.2); if (i % 3 === 0) { x.beginPath(); x.moveTo(sx, h * 0.8); x.lineTo(sx + 5, h * 0.62); x.lineTo(sx + 10, h * 0.8); x.fill(); } }
        break;
      }
      case 'sea': {
        x.fillStyle = mix('#7d93a3', haze, 0.3); x.fillRect(0, h * 0.72, w, h * 0.28);
        x.strokeStyle = rgba('#ffffff', 0.25); x.lineWidth = 1;
        for (let i = 0; i < 60; i++) { const yy = h * 0.74 + R.next() * h * 0.25, xx = R.next() * w; x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + R.range(10, 40), yy); x.stroke(); }
        ridge(far, h * 0.72, h * 0.1, 0.2, this.seed);
        // museum wedge in the distance
        const mx = w * 0.6; x.fillStyle = mix('#6f8b4f', haze, 0.35);
        x.beginPath(); x.moveTo(mx - 160, h * 0.98); x.lineTo(mx + 60, h * 0.6); x.lineTo(mx + 70, h * 0.98); x.fill();
        x.fillStyle = mix('#3b4652', haze, 0.3); x.fillRect(mx + 58, h * 0.6, 12, h * 0.38);
        break;
      }
      case 'raceway': {
        ridge(far, h * 0.8, h * 0.2, 0.3, this.seed);
        const mx = w * 0.5; x.fillStyle = mid;
        x.beginPath(); x.moveTo(mx - 600, h); x.quadraticCurveTo(mx - 200, h * 0.1, mx + 80, h * 0.12); x.quadraticCurveTo(mx + 400, h * 0.2, mx + 700, h); x.fill();
        x.strokeStyle = mix('#cfcabd', haze, 0.3); x.lineWidth = 3;
        x.beginPath(); x.moveTo(mx - 500, h * 0.9); x.lineTo(mx - 150, h * 0.55); x.lineTo(mx - 260, h * 0.4); x.lineTo(mx + 40, h * 0.18); x.lineTo(mx + 300, h * 0.42); x.lineTo(mx + 120, h * 0.6); x.lineTo(mx + 560, h * 0.92); x.stroke();
        this.dotTrees(x, w, h, shade(mid, -0.1), R, 0.85);
        x.fillStyle = mix('#e8e4da', haze, 0.3); x.fillRect(w * 0.15, h * 0.86, 120, h * 0.1);
        x.fillStyle = mix('#b33', haze, 0.4); x.fillRect(w * 0.15, h * 0.84, 120, 4);
        break;
      }
      case 'farms': {
        ridge(far, h * 0.9, h * 0.08, 0.2, this.seed);
        const roof = mix('#b5583a', haze, 0.55), wall = mix('#e2d3b5', haze, 0.5);
        for (let i = 0; i < 9; i++) {
          const fx = R.range(0, w), fw = R.range(40, 90), fh = R.range(18, 30);
          wrap(() => { x.fillStyle = wall; x.fillRect(fx, h - fh, fw, fh); x.fillStyle = roof; x.beginPath(); x.moveTo(fx - 4, h - fh); x.lineTo(fx + fw / 2, h - fh - 12); x.lineTo(fx + fw + 4, h - fh); x.fill(); });
        }
        const tx = w * 0.55; x.fillStyle = wall; x.fillRect(tx, h * 0.35, 18, h * 0.65); x.fillStyle = roof; x.beginPath(); x.moveTo(tx - 2, h * 0.35); x.lineTo(tx + 9, h * 0.26); x.lineTo(tx + 20, h * 0.35); x.fill();
        x.fillStyle = shade(wall, -0.2); x.fillRect(tx + 6, h * 0.4, 6, 9);
        for (let i = 0; i < 40; i++) { const px = R.range(0, w), ph2 = R.range(0.3, 0.55) * h; wrap(() => { x.fillStyle = mix('#6b6a5a', haze, 0.5); x.beginPath(); x.ellipse(px, h - ph2 / 2, 5, ph2 / 2, 0, 0, TAU); x.fill(); }); }
        break;
      }
      case 'pines': {
        // north Florida pine flatwoods: tall bare trunks with tufted crowns, saw palmetto below
        ridge(far, h * 0.92, h * 0.05, 0.2, this.seed);
        const trunk = mix(shade(th.back, -0.3), haze, 0.35), crown = mix(shade(th.back, -0.12), haze, 0.3), crown2 = mix(shade(th.back, -0.22), haze, 0.3);
        for (let i = 0; i < 170; i++) {
          const px = R.range(0, w), tall = R.range(0.38, 0.78) * h, cw = R.range(7, 16), lean = R.range(-3, 3);
          const tufts = [0, 1, 2, 3].map(() => [R.range(-cw * 0.7, cw * 0.7), R.range(-3, 7), cw * R.range(0.3, 0.55), R.range(2.5, 5), R.chance(0.5)]);
          wrap(() => {
            x.strokeStyle = trunk; x.lineWidth = 1.4; x.beginPath(); x.moveTo(px, h); x.lineTo(px + lean, h - tall); x.stroke();
            for (const [dx, dy, rx, ry, dk] of tufts) { x.fillStyle = dk ? crown2 : crown; x.beginPath(); x.ellipse(px + lean + dx, h - tall + dy, rx, ry, 0, 0, TAU); x.fill(); }
          });
        }
        x.fillStyle = mix(shade(th.back, -0.18), haze, 0.15);
        for (let px = -6; px < w + 6; px += 5) { const hh = R.range(0.05, 0.12) * h; x.beginPath(); x.ellipse(px, h, 6, hh, 0, Math.PI, TAU); x.fill(); }
        break;
      }
      case 'prairie': {
        // Oklahoma: a flat horizon, post-oak woods along the creeks, red cedars, the town's
        // water tower and a grain elevator, and tallgrass gone rust-red in November
        ridge(far, h * 0.93, h * 0.05, 0.15, this.seed);
        const oak = mix(shade(th.back, -0.25), haze, 0.4), cedar = mix('#3d553a', haze, 0.4), base = h * 0.92;
        for (let i = 0; i < 80; i++) {
          const px = R.range(0, w), r = R.range(4, 11), lumps = [0, 1, 2].map(() => [R.range(-r, r), R.range(-2, 1), r * R.range(0.6, 1)]);
          wrap(() => { x.fillStyle = oak; for (const [dx, dy, rr] of lumps) { x.beginPath(); x.arc(px + dx, base + dy, rr, Math.PI, TAU); x.fill(); } });
        }
        for (let i = 0; i < 50; i++) { const px = R.range(0, w), ch = R.range(7, 15); wrap(() => { x.fillStyle = cedar; x.beginPath(); x.moveTo(px - 3, base + 1); x.lineTo(px, base - ch); x.lineTo(px + 3, base + 1); x.fill(); }); }
        const tc = mix('#dcd8cf', haze, 0.45), wt = w * 0.62;
        x.strokeStyle = tc; x.lineWidth = 1.5;
        for (const d of [-10, -3, 3, 10]) { x.beginPath(); x.moveTo(wt + d, base); x.lineTo(wt + d * 0.5, h * 0.5); x.stroke(); }
        x.fillStyle = tc; x.fillRect(wt - 1.5, h * 0.5, 3, base - h * 0.5);
        x.beginPath(); x.ellipse(wt, h * 0.44, 17, 10, 0, 0, TAU); x.fill();
        x.fillStyle = mix('#e07a2a', haze, 0.45); x.fillRect(wt - 15, h * 0.43, 30, 3);
        const ge = w * 0.2, gc = mix('#c9c3b5', haze, 0.45);
        x.fillStyle = gc; for (let j = 0; j < 4; j++) x.fillRect(ge + j * 9, h * 0.6, 8, base - h * 0.6);
        x.fillRect(ge + 12, h * 0.5, 12, h * 0.1);
        x.strokeStyle = mix('#a8653f', haze, 0.25); x.lineWidth = 1;
        for (let px = 0; px < w; px += 2.2) { const gh = R.range(3, 10); x.beginPath(); x.moveTo(px, h); x.lineTo(px + R.range(-2, 2), h - gh); x.stroke(); }
        break;
      }
      case 'bluegrass': {
        // the Kentucky Bluegrass: rolling paddocks fenced with white planks, dark barns and
        // horses grazing
        ridge(far, h * 0.72, h * 0.3, 0.2, this.seed);
        const p2 = ridge(mid, h * 0.9, h * 0.28, 0.2, this.seed + 1);
        this.dotTrees(x, w, h, shade(mid, -0.12), R, 0.86);
        const yAt = (px) => { const f = clamp(px / w, 0, 1) * (p2.length - 1), i = Math.min(p2.length - 2, Math.floor(f)); return p2[i][1] + (p2[i + 1][1] - p2[i][1]) * (f - i); };
        const fence = mix('#f6f4ee', haze, 0.3);
        for (const dy of [h * 0.04, h * 0.14]) {
          x.strokeStyle = fence; x.lineWidth = 1;
          for (const r of [0, 2.2, 4.4]) { x.beginPath(); for (let px = 0; px <= w; px += 8) { const yy = yAt(px) + dy + r; px ? x.lineTo(px, yy) : x.moveTo(px, yy); } x.stroke(); }
          x.fillStyle = fence; for (let px = 0; px <= w; px += 14) x.fillRect(px, yAt(px) + dy - 1, 1.2, 7);
        }
        for (let i = 0; i < 7; i++) {
          const bw = R.range(36, 70), bx = R.range(0, w - bw - 4), bh = R.range(10, 15), by = yAt(bx + bw / 2) + R.range(3, 7);
          x.fillStyle = mix('#2b2927', haze, 0.4); x.fillRect(bx, by - bh, bw, bh);
          x.fillStyle = mix('#8d8a84', haze, 0.4); x.beginPath(); x.moveTo(bx - 3, by - bh); x.lineTo(bx + bw / 2, by - bh - 8); x.lineTo(bx + bw + 3, by - bh); x.fill();
          x.fillStyle = fence; x.fillRect(bx + bw / 2 - 2, by - bh - 12, 4, 4);
        }
        const coats = ['#5a3a26', '#3a2a20', '#7a4a2a', '#2a2422'];
        for (let i = 0; i < 18; i++) {
          const px = R.range(10, w - 10), py = Math.min(h - 2, yAt(px) + R.range(h * 0.08, h * 0.22)), dir = R.chance(0.5) ? 1 : -1;
          x.fillStyle = mix(coats[i % 4], haze, 0.3);
          x.beginPath(); x.ellipse(px, py - 4, 4.2, 1.8, 0, 0, TAU); x.fill();
          for (const lx of [-3, -1.8, 1.8, 3]) x.fillRect(px + lx - 0.4, py - 3, 0.8, 3);
          x.beginPath(); x.moveTo(px + dir * 3, py - 5); x.lineTo(px + dir * 6, py - 1.5); x.lineTo(px + dir * 6.8, py - 2.5); x.lineTo(px + dir * 4.5, py - 5.8); x.fill(); // grazing: head down
        }
        break;
      }
      case 'belgrade': {
        // across the Sava from Usce: the old town on its ridge, Kalemegdan's walls, the
        // Victor on his column, the cathedral spire, and the Belgrade Waterfront tower upriver
        ridge(far, h * 0.66, h * 0.14, 0.15, this.seed);
        const town = mix(far, mid, 0.45), stone = mix('#b5a68a', haze, 0.4);
        let px = 0;
        while (px < w) { const bw = R.range(14, 40), bh = R.range(0.22, 0.42) * h; x.fillStyle = town; x.fillRect(px, h * 0.84 - bh, bw - 1.5, bh); x.fillStyle = mix('#a86a4a', haze, 0.5); x.fillRect(px, h * 0.84 - bh - 2, bw - 1.5, 2); px += bw + R.range(0, 4); }
        // Kalemegdan: a long wall with bastions and crenellations above the river
        const k0 = w * 0.12, k1 = w * 0.42, ky = h * 0.62;
        x.fillStyle = stone; x.fillRect(k0, ky, k1 - k0, h * 0.84 - ky);
        for (let bx = k0; bx < k1; bx += 60) { x.fillRect(bx, ky - 10, 26, 12); }
        for (let bx = k0; bx < k1; bx += 6) x.fillRect(bx, ky - 3, 3, 3);
        x.fillStyle = mix(stone, '#000', 0.12); for (let bx = k0 + 10; bx < k1; bx += 60) x.fillRect(bx, ky + 8, 2, 10);
        // the Victor on his column
        const vx = w * 0.36; x.fillStyle = mid; x.fillRect(vx - 2, h * 0.28, 4, ky - h * 0.28); x.fillRect(vx - 5, ky - 6, 10, 6);
        x.fillRect(vx - 1.5, h * 0.22, 3, h * 0.06); x.beginPath(); x.arc(vx, h * 0.215, 2, 0, TAU); x.fill();
        // the cathedral: nave and green spire
        const cx = w * 0.52; x.fillStyle = mix('#d8cfbf', haze, 0.4); x.fillRect(cx - 18, h * 0.5, 36, h * 0.34); x.fillRect(cx - 5, h * 0.3, 10, h * 0.2);
        x.fillStyle = mix('#4e7a62', haze, 0.4); x.beginPath(); x.moveTo(cx - 6, h * 0.3); x.lineTo(cx, h * 0.12); x.lineTo(cx + 6, h * 0.3); x.fill();
        // Belgrade Waterfront tower: slim, glass, twisting to its top
        const tx = w * 0.8; x.fillStyle = mix('#7d93a4', haze, 0.35);
        x.beginPath(); x.moveTo(tx - 12, h * 0.84); x.lineTo(tx - 8, h * 0.04); x.lineTo(tx + 6, h * 0.02); x.lineTo(tx + 12, h * 0.84); x.fill();
        x.fillStyle = mix('#a9bccb', haze, 0.35); x.beginPath(); x.moveTo(tx + 2, h * 0.84); x.lineTo(tx + 1, h * 0.03); x.lineTo(tx + 6, h * 0.02); x.lineTo(tx + 12, h * 0.84); x.fill();
        // the river
        x.fillStyle = mix('#6e8c95', haze, 0.3); x.fillRect(0, h * 0.84, w, h * 0.16);
        x.strokeStyle = rgba('#ffffff', 0.22); x.lineWidth = 1;
        for (let i = 0; i < 70; i++) { const yy = h * 0.86 + R.next() * h * 0.13, xx = R.next() * w; x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + R.range(8, 30), yy); x.stroke(); }
        break;
      }
      default: ridge(far, h * 0.8, h * 0.3, 0.4, this.seed);
    }
    // atmospheric haze toward the bottom
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, rgba(haze, 0)); g.addColorStop(1, rgba(haze, this.course.weather === 'fog' ? 0.75 : 0.35));
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    return c;
  }

  dotTrees(x, w, h, col, R, yb = 0.92) {
    for (let i = 0; i < 160; i++) { const px = R.next() * w, py = h * yb - R.next() * h * 0.08, r = R.range(2, 6); x.fillStyle = col; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); }
  }
  firRidge(x, w, y, col, R, size) {
    for (let px = -10; px < w + 10; px += R.range(4, 9)) {
      const hh = R.range(size * 0.6, size * 1.3), yy = y + Math.sin(px / 140) * 10;
      x.fillStyle = col; x.beginPath(); x.moveTo(px - hh * 0.3, yy + 20); x.lineTo(px, yy - hh); x.lineTo(px + hh * 0.3, yy + 20); x.fill();
    }
    x.fillRect(0, y + 10, w, 200);
  }

  makeFarTrees(w, h) {
    const [c, x] = this.canvas(w, h);
    const R = new RNG(this.seed + 21);
    const haze = this.theme.sky[1];
    const k = this.theme.trees;
    const baseCol = k === 'autumn' ? '#9a6a3a' : k === 'conifer' ? '#2c4632' : k === 'bare' || k === 'poplar' ? '#6a6058' : k === 'palm' ? '#6b7a4a' : '#7d8b6a';
    for (let layer = 0; layer < 2; layer++) {
      const fog = layer === 0 ? 0.62 : 0.42;
      const col = mix(baseCol, haze, fog);
      const yb = h - (layer === 0 ? h * 0.18 : 0);
      if (k === 'conifer') {
        for (let px = -20; px < w + 20; px += R.range(4, 10)) {
          const th = R.range(0.4, 1) * h * (layer ? 0.85 : 1);
          x.fillStyle = col; x.beginPath(); x.moveTo(px - th * 0.2, yb); x.lineTo(px, yb - th); x.lineTo(px + th * 0.2, yb); x.fill();
        }
      } else if (k === 'bare' || k === 'poplar') {
        x.strokeStyle = col; x.lineWidth = 1;
        for (let px = -20; px < w + 20; px += R.range(6, 16)) {
          const th = R.range(0.4, 1) * h * (layer ? 0.85 : 1), sp = k === 'poplar' ? 0.12 : 0.35;
          x.globalAlpha = 0.85;
          for (let j = 0; j < 9; j++) { x.beginPath(); x.moveTo(px, yb); x.quadraticCurveTo(px + R.range(-sp, sp) * th * 0.5, yb - th * 0.5, px + R.range(-sp, sp) * th, yb - th * R.range(0.6, 1)); x.stroke(); }
          x.globalAlpha = 0.35; x.fillStyle = col; x.beginPath(); x.ellipse(px, yb - th * 0.55, th * sp, th * 0.42, 0, 0, TAU); x.fill(); x.globalAlpha = 1;
        }
      } else {
        // a continuous canopy: overlapping crowns along an undulating line
        x.fillStyle = col; x.fillRect(0, yb - h * 0.25, w, h * 0.25);
        for (let px = -20; px < w + 20; px += R.range(6, 12)) {
          const r = R.range(0.16, 0.34) * h * (layer ? 0.9 : 1);
          const tc = k === 'autumn' ? mix(R.pick(AUTUMN), haze, fog) : mix(baseCol, haze, fog + R.range(-0.06, 0.06));
          const cy = yb - h * 0.25 - r * 0.2 + Math.sin(px / 90) * h * 0.08;
          if (this.gfx !== 'real') { x.fillStyle = tc; x.beginPath(); x.arc(px, cy, r, 0, TAU); x.fill(); continue; }
          // realistic: a crown of small leaf clumps, lit on top and on the sun's side, dark
          // underneath, with a ragged edge instead of a clean circle (they read as balls)
          for (let i = 0; i < 46; i++) {
            const a = R.range(0, TAU), d = Math.sqrt(R.next()) * r, qx = px + Math.cos(a) * d * 1.15, qy = cy + Math.sin(a) * d * 0.9;
            const t = clamp(0.5 - Math.sin(a) * (d / r) * 0.45 + Math.cos(a) * (d / r) * this.sunDir * 0.2 + R.range(-0.2, 0.2), 0, 1);
            x.fillStyle = shade(tc, -0.22 + t * 0.3);
            x.beginPath(); x.ellipse(qx, qy, r * R.range(0.12, 0.22), r * R.range(0.1, 0.17), R.range(0, Math.PI), 0, TAU); x.fill();
          }
        }
        if (k === 'palm' || k === 'eucalyptus') {
          x.strokeStyle = col; x.lineWidth = 1.2;
          for (let i = 0; i < 18; i++) { const px = R.range(0, w), th = R.range(0.7, 1) * h; x.beginPath(); x.moveTo(px, yb); x.lineTo(px + R.range(-4, 4), yb - th); x.stroke(); x.fillStyle = col; x.beginPath(); x.arc(px, yb - th, h * 0.08, 0, TAU); x.fill(); }
        }
      }
    }
    return c;
  }

  // trees: the realistic style builds them from leaf clusters (or lights the cartoon ones)
  makeTree(kind, R, hPx) {
    if (this.pixel) { const P = treePlan(kind, R.int(0, 1e9), kind === 'autumn' || !!this.theme.leaves), c = pixelTree(P, Math.min(hPx, 160), this.sunDir); c.plan = P; return c; }
    if (this.gfx !== 'real') return this.makeTreeCartoon(kind, R, hPx);
    const c = realTree(kind, R, hPx, this.sunDir, AUTUMN);
    return c ? lightSprite(c, this.sunDir, R.int ? R.int(0, 1e6) : 1, { speckle: 0 }) : lightSprite(this.makeTreeCartoon(kind, R, hPx), this.sunDir, 3, { speckle: 0 });
  }

  makeTreeCartoon(kind, R, hPx) {
    const wPx = Math.round(hPx * (kind === 'poplar' ? 0.35 : kind === 'conifer' ? 0.5 : 0.85));
    const c = document.createElement('canvas'); c.width = wPx; c.height = hPx;
    const x = c.getContext('2d');
    const cx = wPx / 2, base = hPx;
    const sun = -this.sunDir; // highlight offset direction
    const trunk = (top, wb, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(cx - wb, base); x.lineTo(cx - wb * 0.45, base - top); x.lineTo(cx + wb * 0.45, base - top); x.lineTo(cx + wb, base); x.fill(); };
    const blob = (bx, by, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(bx, by, r, 0, TAU); x.fill(); };
    if (kind === 'autumn' || kind === 'eucalyptus') {
      const euc = kind === 'eucalyptus';
      const tcol = euc ? '#d6cdbb' : '#4a3a2c';
      trunk(hPx * (euc ? 0.62 : 0.5), hPx * (euc ? 0.03 : 0.04), tcol);
      x.strokeStyle = tcol; x.lineWidth = hPx * 0.012;
      for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(cx, base - hPx * (0.35 + i * 0.08)); x.lineTo(cx + R.range(-1, 1) * hPx * 0.22, base - hPx * (0.55 + i * 0.07)); x.stroke(); }
      const col = euc ? R.pick(['#7d8b6a', '#86947a', '#6f7d5e']) : R.pick(AUTUMN);
      const ccy = base - hPx * (euc ? 0.72 : 0.62), Rr = hPx * (euc ? 0.24 : 0.3);
      const n = euc ? 7 : 10;
      const pts = []; for (let i = 0; i < n; i++) pts.push([cx + R.range(-1, 1) * Rr * 0.75, ccy + R.range(-0.8, 0.7) * Rr * 0.7, R.range(0.35, 0.6) * Rr * (euc ? 0.8 : 1)]);
      for (const [bx, by, r] of pts) blob(bx, by + r * 0.25, r, shade(col, -0.3));
      for (const [bx, by, r] of pts) blob(bx, by, r, col);
      for (const [bx, by, r] of pts) blob(bx + sun * r * 0.3, by - r * 0.32, r * 0.55, shade(col, 0.16));
      x.globalAlpha = 0.6;
      for (let i = 0; i < 70; i++) { const a = R.range(0, TAU), d = R.next() * Rr; blob(cx + Math.cos(a) * d, ccy + Math.sin(a) * d * 0.8, hPx * 0.008, R.chance(0.5) ? shade(col, 0.25) : shade(col, -0.35)); }
      x.globalAlpha = 1;
      if (euc) { x.fillStyle = 'rgba(120,110,90,0.5)'; for (let i = 0; i < 6; i++) x.fillRect(cx - hPx * 0.01, base - R.range(0.05, 0.55) * hPx, hPx * 0.02, hPx * 0.02); }
    } else if (kind === 'conifer') {
      trunk(hPx * 0.2, hPx * 0.025, '#3a2c22');
      const col = R.pick(['#2c4632', '#34523a', '#263f2d', '#2f4a3a']);
      const tiers = 7;
      for (let i = 0; i < tiers; i++) {
        const t = i / tiers, yb = base - hPx * (0.1 + t * 0.8), wd = wPx * 0.48 * (1 - t * 0.85), ht = hPx * 0.22;
        x.fillStyle = shade(col, -0.05 * (tiers - i) / tiers);
        x.beginPath(); x.moveTo(cx - wd, yb); x.quadraticCurveTo(cx - wd * 0.3, yb - ht * 0.2, cx, yb - ht); x.quadraticCurveTo(cx + wd * 0.3, yb - ht * 0.2, cx + wd, yb); x.quadraticCurveTo(cx, yb - ht * 0.15, cx - wd, yb); x.fill();
        x.fillStyle = shade(col, 0.14);
        x.beginPath(); x.moveTo(cx, yb - ht); x.quadraticCurveTo(cx + sun * wd * 0.3, yb - ht * 0.2, cx + sun * wd, yb); x.lineTo(cx + sun * wd * 0.5, yb - ht * 0.1); x.fill();
      }
    } else if (kind === 'palm') {
      x.strokeStyle = '#8b6f4e'; x.lineCap = 'round';
      const bend = R.range(-0.15, 0.15) * wPx; let px = cx, py = base;
      for (let i = 0; i < 12; i++) { const nx = cx + bend * Math.sin((i + 1) / 12 * 1.4), ny = base - hPx * 0.78 * (i + 1) / 12; x.lineWidth = hPx * (0.03 - i * 0.0012); x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); px = nx; py = ny; }
      for (let i = 0; i < 11; i++) {
        const a = -Math.PI / 2 + (i - 5) * 0.32 + R.range(-0.1, 0.1), L = hPx * R.range(0.22, 0.3);
        x.strokeStyle = i % 2 ? '#4f6b34' : '#5f7d3c'; x.lineWidth = hPx * 0.022;
        x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * L * 0.7, py + Math.sin(a) * L * 0.5 - L * 0.2, px + Math.cos(a) * L, py + Math.sin(a) * L + L * 0.45); x.stroke();
      }
    } else if (kind === 'poplar') {
      trunk(hPx * 0.9, hPx * 0.018, '#5a5048');
      x.strokeStyle = 'rgba(90,80,72,0.75)'; x.lineWidth = Math.max(1, hPx * 0.005);
      for (let i = 0; i < 46; i++) { const y0 = base - hPx * R.range(0.12, 0.85), len = hPx * R.range(0.08, 0.22), dir = R.chance(0.5) ? 1 : -1; x.beginPath(); x.moveTo(cx, y0); x.quadraticCurveTo(cx + dir * wPx * 0.25, y0 - len * 0.5, cx + dir * wPx * R.range(0.1, 0.42), y0 - len); x.stroke(); }
    } else { // bare winter tree
      const col = '#4b4038';
      const branch = (bx, by, len, ang, w, d) => {
        const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
        x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.moveTo(bx, by); x.lineTo(ex, ey); x.stroke();
        if (d > 0) { const nb = d > 3 ? 2 : 3; for (let i = 0; i < nb; i++) branch(ex, ey, len * R.range(0.58, 0.78), ang + R.range(-0.6, 0.6), w * 0.62, d - 1); }
      };
      branch(cx, base, hPx * 0.34, -Math.PI / 2 + R.range(-0.08, 0.08), hPx * 0.04, 5);
    }
    return c;
  }

  // The pixel style redraws a tree for the size it is seen at, in bands (pixelArt.js), and
  // puts it down on whole art pixels: a pixel tree is never smoothly scaled. A tree taller
  // than the view is drawn at half that and put down in 2x2 blocks, and its trunk is drawn
  // again over it at full detail (trunkRects).
  pxTree(spr, hArt) {
    if (!spr.plan) return spr;
    const b = treeBand(hArt), m = (spr.bands ||= new Map());
    let c = m.get(b);
    if (c) return c;
    // the nearest band drawn so far, a bigger one rather than a much smaller one
    let best = null, bs = 1e9;
    for (const [k, v] of m) { const sc = Math.abs(Math.log(k / b)) * (k < b ? 2 : 1); if (sc < bs) { bs = sc; best = v; } }
    // Redraws: one a frame, more while they've taken under 3 ms, and one more a frame for a
    // tree that has nothing near its size yet (a near tree is never left waiting behind the
    // small far ones, which come first).
    const f = this.frameNo || 0;
    if (this.treeAt !== f) { this.treeAt = f; this.treeMs = -1; this.treeBig = false; }
    const lost = bs > 0.6;
    if (this.treeMs < 3 || (lost && !this.treeBig)) {
      if (this.treeMs >= 3) this.treeBig = true;
      const t0 = performance.now(); this.pp.n += b > 120 ? 2 : 1;
      // all the trees' redrawn sizes together are kept to about 12 million pixels
      const all = (this.treeMaps ||= new Set());
      if ((this.treePx || 0) > 12e6) { for (const o of all) o.clear(); all.clear(); this.treePx = 0; }
      c = pixelTree(spr.plan, b, this.sunDir); m.set(b, c); all.add(m); this.treePx = (this.treePx || 0) + c.width * c.height;
      this.treeMs = Math.max(0, this.treeMs) + performance.now() - t0;
    }
    c ||= best || spr;
    return c;
  }
  drawPxTree(ctx, spr, x, yb, hCss) {
    const a = this.dpr, hA = hCss * a, H = this.art.height;
    // a tree right beside the lens fades as it goes by
    const ga = ctx.globalAlpha, fade = 1 - clamp((hA - 1.7 * H) / (0.45 * H), 0, 1);
    if (fade <= 0) return;
    ctx.globalAlpha = ga * fade;
    const s = hA > H ? 2 : 1, c = this.pxTree(spr, hA / s);
    const k = Math.abs(c.height * s - hA) / hA < 0.06 ? s : hA / c.height, dw = Math.round(c.width * k), dh = Math.round(c.height * k);
    const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    const left = Math.round(x * a - dw / 2);
    ctx.drawImage(c, left / a, (Math.round(yb * a) - dh) / a, dw / a, dh / a);
    // a trunk that big is drawn again at the art resolution: bark, a lit edge, a shadow side
    const P = spr.plan;
    if (s > 1 && P) {
      const cxS = P.kind === 'conifer' ? c.width / 2 : (P.cx - 0.5) * c.height + c.width / 2;
      for (const [rx, ry, rw, rh, col] of trunkRects(P, left + cxS * k, yb * a, hA, this.sunDir || 1)) { if (ctx.fillStyle !== col) ctx.fillStyle = col; ctx.fillRect(rx / a, ry / a, rw / a, rh / a); }
    }
    ctx.imageSmoothingEnabled = sm; ctx.globalAlpha = ga;
  }

  // The rows at the bottom an opaque panel covers (hideBottom, CSS pixels: the race screen's
  // console) aren't drawn: a clip to the rest, ending on a whole art pixel so no pixel that shows
  // is cut. True if it clipped (restore after).
  hideClip(ctx) {
    const hb = this.hideBottom || 0;
    if (hb <= 0) return false;
    const y = Math.ceil((this.H - hb) * this.dpr + 1) / this.dpr;
    if (y >= this.H) return false;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, this.W, y); ctx.clip();
    return true;
  }

  // While the start sheet hides the race: what the first frame needs is made a piece a call
  // (on a phone that's most of a second in all), so the sheet shows at once. True when done.
  warmUp() {
    if (!this.race) return true;
    if (this.view === 'chase') return (this.chase ||= new ChaseView(this)).warmUp();
    if (!this.sideDone) { this.sideLayers(); return false; }
    return true;
  }

  // ---------------------------------------------------------------- frame
  frame(dt) {
    dt = Math.max(0, dt); // never a step back in time
    this.dtLast = dt;
    if (!this.race) return;
    this.time += dt;
    this.frameNo = (this.frameNo || 0) + 1;
    const { ctx, W, H, dpr, track, theme } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.pp?.tick();
    // a displayed lane that eases toward the simulated one (both cameras use it), so
    // jostling in the pack reads as drifting rather than shaking. It never snaps
    // mid-race: a big gap closes quickly but visibly.
    const ease = Math.min(1, dt * 7), sh = this.opts.shared;
    if (sh) { if (sh.laneT === sh.tick) sh.skipLanes = true; else { sh.laneT = sh.tick; sh.skipLanes = false; } }
    if (!sh?.skipLanes) for (const r of this.race.runners) {
      if (r.vl == null || this.race.t < 0.05) { r.vl = r.l; continue; }
      const d = r.l - r.vl;
      r.vl += Math.abs(d) > 1.5 ? Math.sign(d) * Math.max(Math.abs(d) * ease, Math.min(Math.abs(d), 9 * dt)) : d * ease;
      // never draw anyone outside the tapes, however the easing lags a narrowing trail
      const wv = track.widthAt(clamp(r.s, 0, track.D));
      r.vl = clamp(r.vl, Math.min(0.2, wv / 2), Math.max(wv - 0.2, wv / 2));
    }
    if (this.view === 'chase') {
      this.chase ||= new ChaseView(this);
      this.ppm ||= this.basePpm;
      const hid = this.hideClip(ctx);
      this.chase.frame(ctx, dt);
      this.drawWeather(ctx, dt);
      if (hid) ctx.restore();
      this.finish(ctx, this.chase.s0 ?? 0, this.chase.s1 ?? 0, dt);
      return;
    }
    this.sideLayers();
    // camera
    const f = this.follow || this.race.player || this.race.leader;
    this.zoom += (this.zoomTarget - this.zoom) * Math.min(1, dt * 2.5);
    const ppm = (this.ppm = this.basePpm * this.zoom);
    const dpm = (this.dpm = ppm * (this.course.track ? 0.3 : 0.42)); // a flatter look across a flat track
    const tgt = this.fixedS != null ? this.fixedS : f ? f.s + (W * 0.12) / ppm : 0;
    // the camera eases in race time, so at 16x it trails the runner by the same metres as at 1x
    const k = 1 - Math.exp(-dt * (Math.abs(tgt - this.camS) > 120 ? 30 : 5) * Math.max(1, this.timeScale));
    this.camS += (tgt - this.camS) * k;
    const half = W / 2 / ppm;
    const s0 = this.camS - half - 4, s1 = this.camS + half + 4;
    let lo = Infinity, hi = -Infinity;
    for (let s = s0; s <= s1; s += 4) { const e = track.elevAt(clamp(s, 0, track.D)); lo = Math.min(lo, e); hi = Math.max(hi, e); }
    const exT = clamp((H * 0.42) / ((hi - lo) * ppm + 1), 1.0, 2.6); // hills are exaggerated, so they read as hills
    this.ex += (exT - this.ex) * (this.exSnap ? 1 : Math.min(1, dt * 2));
    this.exSnap = false;
    this.camElev += (track.elevAt(clamp(this.camS, 0, track.D)) - this.camElev) * (1 - Math.exp(-dt * 4 * Math.max(1, this.timeScale)));
    // the pixel style scrolls in whole art pixels, like a pixel-art game: the camera is drawn
    // from a copy snapped to the art grid, and eases on from where it really is
    const camRaw = this.camS, elevRaw = this.camElev;
    if (this.pixel) {
      const q = ppm * dpr; this.camS = Math.round(camRaw * q) / q;
      const qe = ppm * this.ex * dpr; this.camElev = Math.round(elevRaw * qe) / qe;
    }
    const Hv = H - this.insetBottom;
    this.baseY = Hv * (this.course.track ? 0.9 : 0.84);
    this.horizonY = Hv * 0.37;
    if (this.skyFor !== Hv) {
      this.skyFor = Hv;
      const sky = ctx.createLinearGradient(0, 0, 0, this.horizonY + Hv * 0.1);
      sky.addColorStop(0, theme.sky[0]); sky.addColorStop(1, theme.sky[1]);
      this.skyGrad = sky;
    }

    const hid = this.hideClip(ctx);
    this.drawSky(ctx);
    this.drawGround(ctx, s0, s1);
    this.drawBackObjects(ctx, s0, s1);
    this.drawCourse(ctx, s0, s1);
    if (this.side) sideShadows(this, ctx, s0, s1);
    this.drawWet(ctx, s0, s1);
    this.drawFeatures(ctx, s0, s1, 'back');
    this.drawRunners(ctx, s0, s1, dt);
    this.drawFrontTape(ctx, s0, s1);
    this.drawFeatures(ctx, s0, s1, 'front');
    this.drawForeground(ctx, s0, s1);
    this.updateParticles(ctx, dt);
    this.drawWeather(ctx, dt);
    if (hid) ctx.restore();
    this.camS = camRaw; this.camElev = elevRaw;
    this.finish(ctx, s0, s1, dt);
  }

  // the end of a frame: a light leak, the labels, a vignette and grain; or, in the pixel
  // style, the art pixels snapped to the palette and put on screen, then the labels sharp
  finish(ctx, s0, s1, dt) {
    const { W, H } = this;
    if (this.pixel) {
      const a = this.art, img = ctx.getImageData(0, 0, a.width, a.height);
      // the dither pattern moves with the ground in the side view, so it doesn't crawl
      const ox = this.view === 'chase' ? 0 : Math.round(this.camS * this.ppm * this.dpr);
      this.pp.look(img); // where people still show, before the palette pass
      this.quant.apply(img, ox & 3, 0);
      ctx.putImageData(img, 0, 0);
      const out = this.out, A = this.artPx;
      out.setTransform(1, 0, 0, 1, 0, 0); out.imageSmoothingEnabled = false;
      out.drawImage(a, 0, 0, a.width * A, a.height * A);
      this.pp.compose(out, img, A); // the people, on their finer grid
      out.setTransform(this.devDpr, 0, 0, this.devDpr, 0, 0);
      this.drawLabels(out, s0, s1, dt);
      return;
    }
    if (this.gfx === 'real' && !this.course.indoor) lightLeak(ctx, W, H, this.theme.sun[0] * W);
    this.drawLabels(ctx, s0, s1, dt);
    ctx.drawImage(this.vignette, 0, 0, W, H);
    ctx.fillStyle = this.grain; ctx.fillRect(0, 0, W, H);
  }

  sx(s) { return this.W / 2 + (s - this.camS) * this.ppm; }
  gy(s) { return this.baseY - (this.track.elevAt(clamp(s, 0, this.track.D)) - this.camElev) * this.ppm * this.ex; }
  // squeeze very wide fields so the far tape stays below the tree line
  vd(s, l) {
    const w = this.track.widthAt(clamp(s, 0, this.track.D)), lim = this.topDepth - 3;
    if (w <= lim) return l;
    return l <= w ? (l * lim) / w : lim + (l - w) * 0.5;
  }
  ly(s, l) { return this.gy(s) - this.vd(s, l) * this.dpm - (this.geom?.bank ? this.bankY(s, l) : 0); }
  // On a banked bend the track rises to the outside. The camera is outside the near track, so
  // its outer edge (depth 0, nearest) lifts towards the camera and the kerb stays on the floor
  // with the infield: the surface tilts away, and its outer face shows as a wall below it. The
  // far side of the oval, across the infield, tilts towards the camera: its outer edge (the
  // top of its band) rises, so a far bend reads as a raised band. This camera looks down at
  // a shallow angle (depth is drawn at 0.3 of height), from which a bank at its true height
  // would squash the near lanes to a sliver, so heights are drawn at BANK_SIDE of life.
  lapAt(s) { const L = this.geom.lap; return (((this.track.offset + s) % L) + L) % L; }
  bankY(s, l) {
    const g = this.geom, w = this.track.widthAt(clamp(s, 0, this.track.D));
    if (l <= w) return bankLift(g, this.lapAt(s), w - l) * this.ppm * BANK_SIDE;
    const f0 = this.topDepth - 3.6, f1 = this.topDepth - 1.0; // the far side's band (trackScenery.js)
    if (!(f0 > w + 2) || l < f0) return 0;
    return bankLift(g, acrossOn(g, this.lapAt(s)), ((l - f0) / (f1 - f0)) * trackWidth(g)) * this.ppm * BANK_SIDE * 0.75; // smaller, across the infield
  }
  depthScale(l) { return clamp(1 - l * 0.009, 0.6, 1.12); }

  drawSky(ctx) {
    const { W, H, theme } = this;
    if (this.course.indoor) return this.drawArena(ctx);
    const [sxp, syp, sc] = theme.sun;
    const sunX = W * sxp, sunY = H * syp;
    // how far the sun has gone in (0 sun out, 1 overcast): rain arriving dims it over the
    // seconds the rain takes to build, rather than switching it off in one frame
    const ov = (this.sunE = easeTo(this.sunE, sunIn(this.course.weather, this.race.weather?.state().dark ?? 0), this.dtLast));
    if (this.pixel) {
      // the pixel style: the sky in flat bands, the sun's glow in flat rings
      bandFill(ctx, [[0, theme.sky[0]], [1, theme.sky[1]]], 0, this.horizonY + (H - this.insetBottom) * 0.1, W, 8, 0, H, this.dpr);
      for (const [r, al] of [[0.42, 0.1], [0.26, 0.12], [0.13, 0.2]]) { ctx.fillStyle = rgba(sc, al * (1 - 0.4 * ov)); ctx.beginPath(); ctx.arc(sunX, sunY, r * H * (1 + 0.3 * ov), 0, TAU); ctx.fill(); }
    } else {
      ctx.fillStyle = this.skyGrad; ctx.fillRect(0, 0, W, H);
      const g = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, H * (0.5 + 0.2 * ov));
      g.addColorStop(0, rgba(sc, 0.9 - 0.45 * ov)); g.addColorStop(0.15, rgba(sc, 0.35 - 0.15 * ov)); g.addColorStop(1, rgba(sc, 0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    if (ov < 1) { ctx.fillStyle = rgba('#fffdf4', 0.95 * (1 - ov)); ctx.beginPath(); ctx.arc(sunX, sunY, H * 0.03, 0, TAU); ctx.fill(); }
    const clouds = this.side?.clouds || this.cloudTile, tw = clouds.width / this.dpr;
    const cxo = -((this.camS * this.ppm * 0.02 + this.time * 4) % tw);
    for (let x = cxo - tw; x < W; x += tw) ctx.drawImage(clouds, x, 0, tw, clouds.height / this.dpr);
    const lift = clamp((this.camElev - this.track.minE) * this.ppm * this.ex * 0.08, 0, (H - this.insetBottom) * 0.05);
    const bw = this.backTile.width / this.dpr, bh = this.backTile.height / this.dpr;
    if (this.course.track) {
      // the camera is in the stand on the outside, looking across the track and the infield
      // to the far side of the oval: a stand there if the venue has one, open ground if not
      const Hv = H - this.insetBottom, w = this.track.widthAt(clamp(this.camS, 0, this.track.D));
      this.farTreeBase = Math.max(Hv * 0.3, this.gy(this.camS) - (w + 16) * this.dpm);
      this.topDepth = (this.baseY - this.farTreeBase) / this.dpm;
      const LP = this.geom.lap, lp = (((this.track.offset + this.camS) % LP) + LP) % LP, opp = across(lp, this.course);
      const st = standAt(this.course, opp), kind = standKind(st), ease = Math.min(1, (this.dtLast || 0.016) * 2);
      // blend from one kind of stand to the next as the far side changes
      this.kindW ||= {};
      for (const k of Object.keys(this.standTiles)) this.kindW[k] = (this.kindW[k] ?? (k === kind ? 1 : 0)) + ((k === kind ? 1 : 0) - (this.kindW[k] ?? 0)) * ease;
      const hT = st ? st[3] : 10;
      this.standH = (this.standH ?? hT) + (hT - (this.standH ?? hT)) * ease;
      const bxo = -((this.camS * this.ppm * 0.05) % bw);
      for (let x = bxo - bw; x < W; x += bw) ctx.drawImage(this.backTile, x, this.farTreeBase + 2 - bh, bw, bh);
      const tileH = this.standTiles.none.height / this.dpr, sh = tileH * clamp(this.standH / 22, 0.55, 1) * 0.78;
      // floodlight masts and the scoreboard stand behind the stands, across the infield
      const haze = this.theme.sky[1];
      for (const pr of this.props) {
        const dx = (((opp - pr.p) % LP) + LP * 1.5) % LP - LP / 2;
        const x = W / 2 + dx * this.ppm * 0.3;
        if (x < -W * 0.2 || x > W * 1.2) continue;
        if (pr.k === 'mast') drawMast(ctx, x, this.farTreeBase, Math.min(this.farTreeBase - 12, Math.max(sh * 1.5, Hv * 0.2)), mix('#6b737c', haze, 0.3), mix('#f6f3df', haze, 0.15));
      }
      for (const [k, wgt] of Object.entries(this.kindW)) {
        if (wgt < 0.01) continue;
        const tile = this.standTiles[k], sw = tile.width / this.dpr, hk = k === 'grand' || k === 'open' ? sh : tileH * (k === 'none' ? 0.7 : 0.8);
        const sxo = -((this.camS * this.ppm * 0.3) % sw);
        ctx.globalAlpha = wgt;
        for (let x = sxo - sw; x < W; x += sw) ctx.drawImage(tile, x, this.farTreeBase + 2 - hk, sw, hk);
        // the stand across is fuller near the finish: empty seats laid over the crowd elsewhere
        const thin = Math.min(0.95, thinAt(this.course, opp) * 1.6);
        if (tile.thin && thin > 0.04) { ctx.globalAlpha = wgt * thin; for (let x = sxo - sw; x < W; x += sw) ctx.drawImage(tile.thin, x, this.farTreeBase + 2 - hk, sw, hk); }
      }
      ctx.globalAlpha = 1;
      // the scoreboard stands on the infield, in front of the far side
      for (const pr of this.props) if (pr.k === 'board') {
        const dx = (((opp - pr.p) % LP) + LP * 1.5) % LP - LP / 2, x = W / 2 + dx * this.ppm * 0.3;
        if (x < -W * 0.2 || x > W * 1.2) continue;
        const bwid = Math.min(W * 0.13, 150), bhgt = bwid * 0.42, y1 = this.farTreeBase - Math.min(sh * 0.45, bhgt * 0.8);
        drawBoard(ctx, x - bwid / 2, y1 - bhgt, x + bwid / 2, y1, this.farTreeBase + 4, boardInfo(this.race), { frame: mix('#3a4048', haze, 0.2) });
      }
      return;
    }
    const bxo = -((this.camS * this.ppm * 0.05) % bw);
    const by = this.horizonY - bh + (H - this.insetBottom) * 0.06 + lift;
    for (let x = bxo - bw; x < W; x += bw) ctx.drawImage(this.backTile, x, by, bw, bh);
    this.drawLandmarks(ctx, this.horizonY + (H - this.insetBottom) * 0.06 + lift * 1.3 - (this.farTreeTile.height / this.dpr) * 0.45, false);
    const farT = this.side?.far || this.farTreeTile, fw = farT.width / this.dpr, fh = farT.height / this.dpr;
    const fxo = -((this.camS * this.ppm * 0.22) % fw);
    this.farTreeBase = this.horizonY + (H - this.insetBottom) * 0.06 + lift * 1.3;
    this.topDepth = Math.max(10, (this.baseY - this.farTreeBase) / this.dpm);
    for (let x = fxo - fw; x < W; x += fw) ctx.drawImage(farT, x, this.farTreeBase - fh, fw, fh);
    if (this.side) drawSideMid(this, ctx); // a nearer tree line, then tents and buses at the field's edge
    this.drawLandmarks(ctx, this.farTreeBase, true);
  }

  // Indoors, seen from the side: across the infield the far stand climbs steeply to the
  // roof, with its trusses and lights overhead and the scoreboard hung from them.
  drawArena(ctx) {
    const { W, H } = this, Hv = H - this.insetBottom, w = this.track.widthAt(clamp(this.camS, 0, this.track.D));
    this.farTreeBase = Math.max(Hv * 0.34, this.gy(this.camS) - (w + 16) * this.dpm);
    this.topDepth = (this.baseY - this.farTreeBase) / this.dpm;
    const LP = this.geom.lap, lp = (((this.track.offset + this.camS) % LP) + LP) % LP, opp = across(lp, this.course);
    const st = standAt(this.course, opp), kind = standKind(st), ease = Math.min(1, (this.dtLast || 0.016) * 2);
    this.kindW ||= {};
    for (const k of Object.keys(this.standTiles)) this.kindW[k] = (this.kindW[k] ?? (k === kind ? 1 : 0)) + ((k === kind ? 1 : 0) - (this.kindW[k] ?? 0)) * ease;
    const tileH = this.standTiles.none.height / this.dpr, sh = tileH * 1.25;
    const roofY = Math.max(Hv * 0.08, this.farTreeBase - sh);
    drawArenaRoof(ctx, W, roofY + 4, this.camS * this.ppm * 0.12, this.theme.roof);
    // the hall's back wall where there is no stand, then the stands over it
    ctx.fillStyle = '#2a2d33'; ctx.fillRect(0, roofY, W, this.farTreeBase - roofY + 2);
    for (const [k, wgt] of Object.entries(this.kindW)) {
      if (wgt < 0.01) continue;
      const tile = this.standTiles[k], sw = tile.width / this.dpr, hk = k === 'arena' ? this.farTreeBase - roofY : tileH * (k === 'none' ? 0.55 : 0.8);
      const sxo = -((this.camS * this.ppm * 0.3) % sw);
      ctx.globalAlpha = wgt;
      for (let x = sxo - sw; x < W; x += sw) ctx.drawImage(tile, x, this.farTreeBase + 2 - hk, sw, hk);
      const thin = Math.min(0.95, thinAt(this.course, opp) * 1.6);
      if (tile.thin && thin > 0.04) { ctx.globalAlpha = wgt * thin; for (let x = sxo - sw; x < W; x += sw) ctx.drawImage(tile.thin, x, this.farTreeBase + 2 - hk, sw, hk); }
    }
    ctx.globalAlpha = 1;
    for (const pr of this.props) if (pr.k === 'board') {
      const dx = (((opp - pr.p) % LP) + LP * 1.5) % LP - LP / 2, x = W / 2 + dx * this.ppm * 0.3;
      if (x < -W * 0.2 || x > W * 1.2) continue;
      const bwid = Math.min(W * 0.16, 170), bhgt = bwid * 0.42, y0 = roofY + (this.farTreeBase - roofY) * 0.12;
      ctx.strokeStyle = '#555a63'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - bwid * 0.3, roofY * 0.6); ctx.lineTo(x - bwid * 0.3, y0); ctx.moveTo(x + bwid * 0.3, roofY * 0.6); ctx.lineTo(x + bwid * 0.3, y0); ctx.stroke();
      drawBoard(ctx, x - bwid / 2, y0, x + bwid / 2, y0 + bhgt, y0 + bhgt, boardInfo(this.race), { frame: '#30343a' });
    }
  }

  drawGround(ctx, s0, s1) {
    if (this.course.track) return sideTrackGround(this, ctx, s0, s1); // the infield and the apron (trackScenery.js)
    const { W, H, theme } = this;
    const step = 6 / this.ppm * 4;
    const topDepth = this.topDepth;
    const topY = (s) => Math.min(this.gy(s) - topDepth * this.dpm, this.farTreeBase + 2);
    const g = ctx.createLinearGradient(0, this.farTreeBase, 0, H);
    g.addColorStop(0, theme.rough); g.addColorStop(1, shade(theme.rough, -0.25));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let s = s0; s <= s1 + step; s += step) ctx.lineTo(this.sx(s), topY(s));
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    if (this.tex) {
      // texture fixed to the ground, so it scrolls with the course
      this.tex.rough.setTransform(new DOMMatrix().translate(-((this.camS * this.ppm) % 192), 0).scale(clamp(this.ppm / 24, 0.6, 1.4)));
      ctx.save(); ctx.clip(); ctx.globalAlpha = 1; ctx.fillStyle = this.tex.rough; ctx.fillRect(0, this.farTreeBase, W, H); ctx.restore();
    }
    if (this.side) sideField(this, ctx, s0, s1); // patches, mown stripes, fallen leaves
    if (this.side && this.pixel) pxFieldSide(this, ctx, s0, s1); // tufts, clover, bare spots (pixelGround.js)
    // distance haze that follows the land
    const hz = topDepth * this.dpm * 0.35;
    ctx.fillStyle = rgba(theme.sky[1], 0.32);
    ctx.beginPath();
    for (let s = s0; s <= s1 + step; s += step) ctx.lineTo(this.sx(s), topY(s));
    for (let s = s1 + step; s >= s0; s -= step) ctx.lineTo(this.sx(s), topY(s) + hz);
    ctx.fill();
    ctx.fillStyle = rgba(theme.sky[1], 0.22);
    ctx.beginPath();
    for (let s = s0; s <= s1 + step; s += step) ctx.lineTo(this.sx(s), topY(s));
    for (let s = s1 + step; s >= s0; s -= step) ctx.lineTo(this.sx(s), topY(s) + hz * 0.45);
    ctx.fill();
    // rough-grass texture strokes (the pixel style has its own tufts)
    if (this.pixel) return;
    ctx.strokeStyle = rgba(shade(theme.rough, -0.25), 0.45); ctx.lineWidth = 1;
    ctx.beginPath();
    const m0 = Math.floor(s0), m1 = Math.ceil(s1);
    for (let m = m0; m < m1; m++) {
      for (let j = 0; j < 3; j++) {
        const d = H1(m * 3 + j, 31) * 40 - 6;
        const w = this.track.widthAt(clamp(m, 0, this.track.D));
        if (d > -0.5 && d < w + 0.5) continue;
        const x = this.sx(m + H1(m, 32 + j)), y = this.ly(m, d);
        if (y < this.farTreeBase || y > H) continue;
        const hh = (3 + H1(m, 40 + j) * 4) * this.depthScale(d) * this.ppm / 24;
        ctx.moveTo(x, y); ctx.lineTo(x + 1.5, y - hh); ctx.moveTo(x + 2, y); ctx.lineTo(x + 1, y - hh * 0.8);
      }
    }
    ctx.stroke();
  }

  inWoods(s) { const t = this.track.terr[this.track.idx(s)]; return t === 'woods'; }

  // landmarks slide past slowly, near the stretch of course closest to them
  // far ones sit behind the distant tree line, near ones (beside the course, or across open
  // ground: `open` in the course data) in front of it
  drawLandmarks(ctx, baseY, near) {
    const plan = this.race.plan; if (!plan) return;
    this.lms ||= placeLandmarks(this.course, plan);
    const { W, H } = this, Hv = H - this.insetBottom, tr = this.track, lap = tr.lap;
    const haze = this.theme.sky[1], fog = this.course.weather === 'fog';
    for (const lm of [...this.lms].sort((a, b) => b.dist - a.dist)) {
      if (near !== (lm.dist < 400 || !!lm.open)) continue;
      // this landmark's nearest race position, on the lap the camera is on
      let s = lm.p - tr.offset; s += Math.round((this.camS - s) / lap) * lap;
      // low buildings get a minimum height so they show over the tree line
      const k = Math.max(Hv * 0.0022 * clamp(500 / Math.max(1, lm.dist), 0.3, 1.2) * Math.sqrt(lm.zoom || 1), (Hv * 0.085) / lm.def.h);
      const x = W * 0.5 + (s - this.camS) * this.ppm * 0.06;
      const half = (lm.def.w / 2) * k;
      if (x + half < 0 || x - half > W) continue;
      const t = fog ? 0.65 : clamp(0.15 + lm.dist / 14000, 0.15, 0.5);
      lm.def.draw(ctx, x, baseY, k, (c) => mix(c, haze, t), lm);
    }
  }

  drawBackObjects(ctx, s0, s1) {
    const tr = this.track, th = this.theme, ppm = this.ppm, D = tr.D;
    const items = [];
    const topDepth = this.topDepth;
    // trees
    if (this.side) { items.push(...sideTreeList(this, s0, s1)); sideCrowd(this, s0, s1, items); sideFurniture(this, s0, s1, items); }
    for (let m = Math.floor(s0 / 3) * 3 - 30; m < s1 + 10 && !this.course.track && !this.side; m += 3) {
      const sc = clamp(m, 0, D);
      const woods = this.inWoods(sc);
      const dens = woods ? 0.95 : th.trees === 'bare' || th.trees === 'poplar' ? 0.3 : 0.26;
      if (H1(m, 11) > dens) continue;
      const w = tr.widthAt(sc);
      const depth = woods ? w + 1.2 + H1(m, 12) * 4 : this.course.track ? w + 14 + H1(m, 12) * 10 : w + 3 + H1(m, 12) * 10;
      if (this.vd(sc, depth) > topDepth + 6) continue;
      const kinds = this.treeKinds;
      const kind = kinds[Math.floor(H1(m, 15) * kinds.length)];
      items.push({ type: 'tree', s: m + H1(m, 13) * 3, d: depth, h: (woods ? 13 : 8) + H1(m, 14) * 7, v: Math.floor(H1(m, 16) * 6), kind });
      // in the woods, more rows of trunks going back to the tree line, so it reads as a forest
      if (woods) for (let row = 0; row < 2; row++) {
        const d2 = w + 6 + row * 7 + H1(m * 3 + row, 18) * 6;
        if (H1(m * 3 + row, 17) < 0.75 && this.vd(sc, d2) <= topDepth + 6) items.push({ type: 'tree', s: m + 1 + H1(m * 3 + row, 19) * 2, d: d2, h: 14 + H1(m * 3 + row, 20) * 8, v: Math.floor(H1(m * 3 + row, 21) * 6), kind });
      }
    }
    // spectators
    const crowd = th.crowd;
    for (let m = Math.floor(s0) - 2; m < s1 + 2 && !this.course.track && !this.side; m++) { // a track's crowd is in the stands
      if (m < -30 || m > D + 40) continue;
      if (this.onBridge(m, 3)) continue; // the parkway is below
      const sc = clamp(m, 0, D);
      const g = tr.grade[tr.idx(sc)];
      let dens = this.course.track ? crowd * 0.3 : crowd * 0.22 * (m < 150 || D - m < 350 ? 3 : 1) * (g > 0.04 ? 2.2 : 1) * (this.inWoods(sc) ? 0.35 : 1);
      if (H1(m, 21) > dens) continue;
      const w = tr.widthAt(sc);
      const depth = w + 0.8 + H1(m, 22) * 2.4;
      if (this.vd(sc, depth) > topDepth) continue;
      items.push({ type: 'fan', s: m + H1(m, 23), d: depth, sp: this.fan(m) });
    }
    items.sort((a, b) => b.d - a.d);
    for (const it of items) {
      const x = this.sx(it.s), y = this.ly(it.s, it.d), dsc = this.depthScale(this.vd(it.s, it.d));
      if (it.draw) { if (x > -this.W * 0.3 && x < this.W * 1.3) it.draw(this, ctx, x, y, dsc, it); }
      else if (it.type === 'tree') {
        const spr = it.spr || this.sprites[it.kind][it.v];
        // in the open a tree is never taller than the picture above its foot: cut off by the
        // top of the frame, tall palms and eucalyptus left only their trunks standing there
        // like towers (the title screen's picture is shorter still). The woods keep their
        // canopy overhead.
        let hpx = it.h * ppm * dsc;
        if (!it.woods) hpx = Math.min(hpx, Math.max(ppm * 4, y - (this.H - this.insetBottom) * 0.03));
        const wpx = hpx * spr.width / spr.height;
        if (x + wpx < 0 || x - wpx > this.W) continue;
        ctx.fillStyle = 'rgba(20,25,15,0.12)';
        ctx.beginPath(); ctx.ellipse(x - this.sunDir * hpx * 0.1, y, wpx * 0.3, Math.max(2, wpx * 0.04), 0, 0, TAU); ctx.fill();
        if (this.pixel) this.drawPxTree(ctx, spr, x, y, hpx);
        else ctx.drawImage(spr, x - wpx / 2, y - hpx, wpx, hpx);
      } else {
        drawSpectator(ctx, x, y, ppm * dsc, it.sp, this.time);
      }
    }
    // back tape
    this.drawTape(ctx, s0, s1, (s) => (this.onBridge(s, 2) ? null : tr.widthAt(clamp(s, 0, D))), true);
    for (const f of tr.features) if (f.type === 'bridge' && f.at + f.len / 2 > s0 && f.at - f.len / 2 < s1) this.drawRailing(ctx, f, (s) => tr.widthAt(clamp(s, 0, D)) + 0.15, 0);
    // km markers
    for (let k = 1000; k < D && !this.course.track && !this.side; k += 1000) {
      if (k < s0 - 5 || k > s1 + 5) continue;
      const w = tr.widthAt(k); const x = this.sx(k), y = this.ly(k, w + 0.4), sc = this.depthScale(this.vd(k, w)) * ppm;
      ctx.fillStyle = '#d8d4c8'; ctx.fillRect(x - 0.04 * sc, y - 1.5 * sc, 0.08 * sc, 1.5 * sc);
      ctx.fillStyle = '#111'; roundRect(ctx, x - 0.42 * sc, y - 2.05 * sc, 0.84 * sc, 0.6 * sc, 0.06 * sc); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.round(0.42 * sc)}px "Barlow Condensed", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(`${k / 1000}K`, x, y - 1.74 * sc);
    }
  }

  fan(m) {
    const cold = this.cold;
    return {
      h: 1.6 + H1(m, 24) * 0.25,
      coat: COATS[Math.floor(H1(m, 25) * COATS.length)],
      pants: H1(m, 26) < 0.6 ? '#2a2d33' : '#4a5160',
      skin: ['#f1c9a5', '#d19a6e', '#8d5a3b', '#e5b48f', '#5a3624'][Math.floor(H1(m, 27) * 5)],
      hat: cold && H1(m, 28) < 0.6 ? COATS[Math.floor(H1(m, 29) * COATS.length)] : null,
      umbrella: this.wet && H1(m, 30) < 0.35 ? ['#1d3557', '#e63946', '#2a9d8f', '#f1faee', '#111'][Math.floor(H1(m, 33) * 5)] : null,
      cheer: H1(m, 34), seed: m,
      build: [0.86, 1, 1, 1.1, 1.22][Math.floor(H1(m, 35) * 5)], // slight to stocky
      flag: H1(m, 36) < 0.07 ? this.fanFlag(m) : null, // a small flag in club colours
    };
  }

  fanFlag(m) {
    const teams = Object.values(this.race?.teams || {}).filter((t) => t && t.colors && t.colors[0]);
    return teams.length ? teams[Math.floor(H1(m, 37) * teams.length)].colors : null;
  }

  onBridge(s, pad = 0) {
    for (const f of this.track.features) if (f.type === 'bridge' && Math.abs(s - f.at) < f.len / 2 + pad) return true;
    return false;
  }

  // a bridge railing: steel posts every 2.5 m, a top rail and a mid rail, standing on the
  // deck edge at depth d(s) (or on the parapet, lifted by `lift` metres)
  drawRailing(ctx, f, depthFn, lift, ht = 1.1) {
    const ppm = this.ppm, a = f.at - f.len / 2, b = f.at + f.len / 2;
    const at = (s, h) => { const d = depthFn(s), k = this.depthScale(d) * ppm; return [this.sx(s), this.ly(s, d) - (lift + h) * k, k]; };
    ctx.strokeStyle = '#34403b';
    for (let s = a; s <= b + 0.01; s += 2.5) {
      const [x, y0, k] = at(s, 0), [, y1] = at(s, ht);
      ctx.lineWidth = Math.max(1, 0.07 * k); ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
    }
    for (const [h, w] of lift ? [[ht, 0.08], [ht * 0.5, 0.045]] : [[ht, 0.08], [ht * 0.55, 0.045], [0.12, 0.04]]) {
      ctx.lineWidth = Math.max(1, w * this.depthScale(depthFn(f.at)) * ppm);
      ctx.beginPath();
      for (let s = a; s <= b + 0.01; s += 1) { const [x, y] = at(Math.min(s, b), h); if (s === a) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.stroke();
    }
  }

  drawTape(ctx, s0, s1, depthFn, back) {
    if (this.course.track) return; // a track has kerbs and lane lines, not tape
    const ppm = this.ppm;
    const post = 7;
    const first = Math.floor(s0 / post) * post;
    ctx.lineWidth = Math.max(1, ppm * 0.035);
    ctx.strokeStyle = back ? 'rgba(245,242,232,0.8)' : 'rgba(250,248,240,0.95)';
    ctx.beginPath();
    let started = false;
    for (let s = first; s <= s1 + post; s += post / 4) {
      const d = depthFn(s);
      if (d == null) { started = false; continue; }
      const u = (((s - first) / post) % 1 + 1) % 1, y = this.ly(s, d) - (0.86 - 0.09 * Math.sin(Math.PI * u)) * ppm * this.depthScale(d);
      if (!started) { ctx.moveTo(this.sx(s), y); started = true; } else ctx.lineTo(this.sx(s), y);
    }
    ctx.stroke();
    for (let s = first; s <= s1 + post; s += post) {
      const d = depthFn(s);
      if (d == null) continue;
      const sc = this.depthScale(d) * ppm, x = this.sx(s), y = this.ly(s, d);
      ctx.fillStyle = '#efece2'; ctx.fillRect(x - 0.03 * sc, y - 0.95 * sc, 0.06 * sc, 0.95 * sc);
      const fi = Math.round(s / post);
      if (H1(fi, back ? 51 : 52) < 0.45) {
        const flagC = H1(fi, 53) < 0.5 ? '#e2231a' : '#f5c400';
        const wave = Math.sin(this.time * 5 + fi) * 0.04 * sc;
        ctx.fillStyle = flagC; ctx.beginPath(); ctx.moveTo(x, y - 0.95 * sc); ctx.lineTo(x + 0.32 * sc, y - 0.86 * sc + wave); ctx.lineTo(x, y - 0.74 * sc); ctx.fill();
      }
    }
  }

  surfaceColor(i) {
    const tr = this.track, th = this.theme;
    const t = tr.terr[i];
    let c;
    switch (t) {
      case 'grass': c = th.grass; break;
      case 'dirt': c = th.dirt; break;
      case 'woods': c = mix(th.dirt, '#3d3326', 0.25); break;
      case 'mud': c = mix(th.dirt, '#4a3526', 0.45); break;
      case 'paved': c = this.course.id === 'cinque' ? '#9b9184' : '#7f7d78'; break;
      case 'gravel': c = '#a39a8a'; break;
      case 'sand': c = '#d8c39a'; break;
      case 'track': c = this.course.surface || '#b5523b'; break;
      default: c = th.grass;
    }
    const mud = tr.goingAt?.(i)?.firm ?? tr.mudAt(i); // mud lines: the ground beside the churned line
    if (t === 'grass' && mud > 0.15) c = mix(c, '#5a4330', mud * 0.5);
    const g = tr.grade[i] * 1.6 * -this.sunDir;
    return shade(c, clamp(g, -0.16, 0.16));
  }

  drawCourse(ctx, s0, s1) {
    const tr = this.track, ppm = this.ppm, D = tr.D, th = this.theme;
    const topDepth = this.topDepth;
    const step = 1;
    const a = Math.floor(s0), b = Math.ceil(s1);
    // surface slices
    for (let s = a; s < b; s += step) {
      const i = tr.idx(clamp(s, 0, D));
      const w = tr.widthAt(clamp(s, 0, D)), w2 = tr.widthAt(clamp(s + step, 0, D));
      let c = this.surfaceColor(i);
      if (tr.terr[i] === 'grass' && Math.floor(s / 5) % 2) c = shade(c, 0.045);
      // feather a change of surface over a few metres rather than a ruled edge
      for (let k = 1; k <= 3; k++) {
        const jb = tr.idx(clamp(s - k, 0, D)), jf = tr.idx(clamp(s + k, 0, D));
        const j = tr.terr[jb] !== tr.terr[i] ? jb : tr.terr[jf] !== tr.terr[i] ? jf : -1;
        if (j >= 0) { c = mix(c, this.surfaceColor(j), 0.5 * (1 - (k - 0.5) / 3.5)); break; }
      }
      ctx.fillStyle = c;
      const x0 = this.sx(s) - 0.5, x1 = this.sx(s + step) + 0.5;
      ctx.beginPath();
      const n0 = this.geom?.bank ? this.ly(s, 0) : this.gy(s), n1 = this.geom?.bank ? this.ly(s + step, 0) : this.gy(s + step); // a banked bend's near edge is raised
      ctx.moveTo(x0, n0); ctx.lineTo(x0, this.ly(s, w)); ctx.lineTo(x1, this.ly(s + step, w2)); ctx.lineTo(x1, n1); ctx.fill();
    }
    if (this.tex) {
      // texture over the course surface, by terrain, in one clip per surface run
      const sc = clamp(this.ppm / 24, 0.6, 1.4), M = new DOMMatrix().translate(-((this.camS * this.ppm) % 192), 0).scale(sc);
      for (const p of Object.values(this.tex)) p.setTransform(M);
      let run = null;
      const flush = (end) => {
        if (!run) return;
        const t = run.t, p = t === 'mud' ? this.tex.mud : t === 'grass' ? this.tex.grass : t === 'woods' || t === 'dirt' || t === 'gravel' || t === 'sand' ? this.tex.dirt : null;
        if (p) {
          ctx.save(); ctx.beginPath();
          for (let s = run.s; s <= end; s += 2) ctx.lineTo(this.sx(s), this.gy(s));
          for (let s = end; s >= run.s; s -= 2) ctx.lineTo(this.sx(s), this.ly(s, tr.widthAt(clamp(s, 0, D))));
          ctx.closePath(); ctx.clip(); ctx.globalAlpha = 0.9; ctx.fillStyle = p; ctx.fillRect(this.sx(run.s), 0, this.sx(end) - this.sx(run.s) + 1, this.H); ctx.restore();
        }
        run = null;
      };
      for (let s = a; s <= b; s++) {
        const t = tr.terr[tr.idx(clamp(s, 0, D))];
        if (!run || run.t !== t) { flush(s); run = { t, s }; }
      }
      flush(b);
    }
    if (this.side) sideCourse(this, ctx, a, b); // the running line: trampled, worn, muddy
    if (this.side && this.pixel) pxCourseSide(this, ctx, a, b);
    // the track: its grain and wear, lane lines and the kerb, the painted marks, the infield
    // with its field-event areas, and the far side of the oval (trackScenery.js)
    if (this.course.track) sideTrack(this, ctx, a, b, s0, s1);
    // detail: mud ruts and puddles, leaf litter, chalk lines
    for (let m = a; m < b; m++) {
      const i = tr.idx(clamp(m, 0, D)), w = tr.widthAt(clamp(m, 0, D));
      const mud = tr.goingAt?.(i)?.firm ?? tr.mudAt(i); // the churned line itself is drawn by sideCourse
      const t = tr.terr[i];
      if (mud > 0.4) {
        // ruts: broken, wandering tracks spread over the width, not ruled parallel lines
        const nR = Math.max(2, Math.round(w / 1.8));
        for (let r = 0; r < nR; r++) {
          if (H1(Math.floor(m / 3) * 7 + r, 58) < 0.35) continue;
          const lr = (k) => ((r + 0.5) / nR) * w + Math.sin(k * 0.09 + r * 2.1) * 0.45 + Math.sin(k * 0.031 + r) * 0.3;
          const l0 = lr(m), l1 = lr(m + 1);
          if (l0 > w - 0.3 || l0 < 0.3) continue;
          ctx.strokeStyle = rgba('#2e2016', (0.12 + 0.18 * H1(Math.floor(m / 4) + r * 31, 59)) * mud); ctx.lineWidth = Math.max(1, ppm * (0.07 + 0.08 * H1(Math.floor(m / 5) + r, 60)));
          ctx.beginPath(); ctx.moveTo(this.sx(m), this.ly(m, l0)); ctx.lineTo(this.sx(m + 1), this.ly(m + 1, l1)); ctx.stroke();
        }
        if (H1(m, 61) < 0.07 * mud + (this.wet ? 0.05 : 0)) {
          const l = H1(m, 62) * (w - 1) + 0.5, x = this.sx(m), y = this.ly(m, l), rw = (0.6 + H1(m, 63) * 1.2) * ppm, rh = Math.max(2, rw * 0.13);
          if (this.side) drawPuddle(this, ctx, x, y, rw, rh * 1.2, m + 7, this.race.weather?.state().rain ?? (this.wet ? 0.3 : 0));
          else {
            ctx.fillStyle = rgba('#3b2a1c', 0.55); ctx.beginPath(); ctx.ellipse(x, y + 1, rw * 1.06, rh * 1.25, 0, 0, TAU); ctx.fill();
            ctx.fillStyle = rgba(mix(th.sky[1], th.sky[0], 0.4), 0.75); ctx.beginPath(); ctx.ellipse(x, y, rw, rh, 0, 0, TAU); ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - rw * 0.5, y - rh * 0.2); ctx.lineTo(x + rw * 0.1, y - rh * 0.2); ctx.stroke();
          }
        }
      }
      if ((t === 'woods' || th.leaves) && H1(m, 64) < (t === 'woods' ? 0.9 : 0.25)) {
        for (let j = 0; j < 4; j++) {
          const l = H1(m * 4 + j, 65) * w;
          ctx.fillStyle = th.leaves ? AUTUMN[Math.floor(H1(m * 4 + j, 66) * AUTUMN.length)] : '#5c4a36';
          ctx.fillRect(this.sx(m + H1(m * 4 + j, 67)), this.ly(m, l), ppm * 0.12, ppm * 0.06);
        }
      }
      if (t === 'paved' && this.course.id === 'cinque') {
        ctx.strokeStyle = 'rgba(60,50,40,0.25)'; ctx.lineWidth = 1;
        for (let l = 0.4; l < w; l += 0.5) { ctx.beginPath(); ctx.moveTo(this.sx(m + (l * 3) % 1), this.ly(m, l)); ctx.lineTo(this.sx(m + (l * 3) % 1) + ppm * 0.3, this.ly(m, l)); ctx.stroke(); }
      }
    }
    // woods shade
    for (const sec of tr.sections) {
      if (sec.terrain !== 'woods' || sec.end < s0 || sec.start > s1) continue;
      const lo = Math.max(s0, sec.start), hi = Math.min(s1, sec.end);
      ctx.fillStyle = 'rgba(10,25,10,0.22)';
      ctx.beginPath(); ctx.moveTo(this.sx(lo), this.gy(lo));
      for (let s = lo; s <= hi; s += 2) ctx.lineTo(this.sx(s), this.ly(s, tr.widthAt(s)));
      for (let s = hi; s >= lo; s -= 2) ctx.lineTo(this.sx(s), this.gy(s));
      ctx.fill();
      // dappled light
      for (let m = Math.floor(lo); m < hi; m++) {
        if (H1(m, 71) > 0.3) continue;
        const l = H1(m, 72) * tr.widthAt(m), x = this.sx(m), y = this.ly(m, l), r = (0.3 + H1(m, 73) * 0.6) * ppm;
        ctx.fillStyle = 'rgba(255,240,190,0.16)'; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.3, 0, 0, TAU); ctx.fill();
      }
    }
    // start line, start boxes and finish
    if (s0 < 8) {
      const w = tr.widthAt(0);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(2, ppm * 0.1);
      ctx.beginPath(); ctx.moveTo(this.sx(0), this.gy(0)); ctx.lineTo(this.sx(0), this.ly(0, w)); ctx.stroke();
      ctx.lineWidth = Math.max(1, ppm * 0.05); ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      if (!this.course.track) for (let l = 4; l < w; l += 4) { ctx.beginPath(); ctx.moveTo(this.sx(0), this.ly(0, l)); ctx.lineTo(this.sx(-8), this.ly(-8, l)); ctx.stroke(); }
    }
    if (s1 > D - 30) {
      const w = tr.widthAt(D);
      // timing mat just before the line, then the painted line itself. Seen from the side a
      // line across the course stands upright on screen, so both stay thin.
      if (!this.course.track) {
        ctx.fillStyle = 'rgba(30,30,30,0.35)';
        ctx.beginPath(); ctx.moveTo(this.sx(D - 0.2), this.gy(D)); ctx.lineTo(this.sx(D - 0.2), this.ly(D, w)); ctx.lineTo(this.sx(D - 0.7), this.ly(D, w)); ctx.lineTo(this.sx(D - 0.7), this.gy(D)); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(2, ppm * 0.1);
      ctx.beginPath(); ctx.moveTo(this.sx(D), this.gy(D)); ctx.lineTo(this.sx(D), this.ly(D, w)); ctx.stroke();
    }
    // on a track the runners cross the same finish line every lap
    if (this.course.track) {
      const off = tr.offset || 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(2, ppm * 0.1);
      const L = this.geom.lap;
      for (let s = Math.ceil((s0 - 2 + off) / L) * L - off; s <= s1 + 2; s += L) {
        if (s < 1 || s > D - 1) continue;
        const w = tr.widthAt(s);
        ctx.beginPath(); ctx.moveTo(this.sx(s), this.gy(s)); ctx.lineTo(this.sx(s), this.ly(s, w)); ctx.stroke();
      }
    }
  }

  drawFeatures(ctx, s0, s1, layer) {
    const tr = this.track, ppm = this.ppm, H = this.H;
    for (const f of tr.features) {
      const len = f.len || 0;
      if (f.at + len + 20 < s0 || f.at - 20 > s1) continue;
      if (f.type === 'hay' && layer === 'never') {
        const w = tr.widthAt(f.at);
        for (let l = w - 0.6; l > 0; l -= 1.25) {
          const x = this.sx(f.at), y = this.ly(f.at, l), sc = this.depthScale(l) * ppm;
          const bw = 0.45 * sc, bh = 0.5 * sc, dep = 1.2 * this.dpm;
          ctx.fillStyle = '#c9a646'; ctx.beginPath(); ctx.moveTo(x - bw / 2, y - bh); ctx.lineTo(x + bw / 2, y - bh); ctx.lineTo(x + bw / 2, y - bh - dep * 0.5); ctx.lineTo(x - bw / 2, y - bh - dep * 0.5); ctx.fill();
          ctx.fillStyle = '#b48f36'; ctx.fillRect(x - bw / 2, y - bh, bw, bh);
          ctx.strokeStyle = 'rgba(90,60,20,0.5)'; ctx.lineWidth = 1;
          for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x - bw / 2, y - bh + k * bh / 4); ctx.lineTo(x + bw / 2, y - bh + k * bh / 4); ctx.stroke(); }
        }
      }
      if (f.type === 'water' && layer === 'back') {
        const a = f.at, b = f.at + len;
        // muddy banks first, a little wider than the water
        ctx.fillStyle = rgba(mix(this.theme.dirt, '#2e2016', 0.4), 0.8);
        ctx.beginPath(); ctx.moveTo(this.sx(a - 1.2), this.gy(a - 1.2));
        for (let s = a - 1.2; s <= b + 1.2; s += 1) ctx.lineTo(this.sx(s), this.ly(s, tr.widthAt(clamp(s, 0, tr.D))));
        ctx.lineTo(this.sx(b + 1.2), this.gy(b + 1.2)); ctx.closePath(); ctx.fill();
        const wg = ctx.createLinearGradient(0, this.ly(a, tr.widthAt(a)), 0, this.gy(a));
        wg.addColorStop(0, mix(this.theme.sky[1], '#9cc0cc', 0.45)); wg.addColorStop(0.45, mix('#6f97a6', this.theme.sky[1], 0.2)); wg.addColorStop(1, '#2f4b57');
        ctx.fillStyle = wg;
        ctx.beginPath(); ctx.moveTo(this.sx(a), this.gy(a) - 2);
        for (let s = a; s <= b; s += 1) ctx.lineTo(this.sx(s), this.ly(s, tr.widthAt(s) - 0.2));
        for (let s = b; s >= a; s -= 1) ctx.lineTo(this.sx(s), this.gy(s) - 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(230,238,242,0.55)'; ctx.lineWidth = Math.max(1, ppm * 0.04);
        for (let k = 0; k < 22; k++) { const s = a + H1(k, 81) * len, l = H1(k, 82) * tr.widthAt(s); const x = this.sx(s), y = this.ly(s, l); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (0.5 + Math.sin(this.time * 2 + k) * 0.3) * ppm, y); ctx.stroke(); }
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        for (let k = 0; k < 7; k++) { const l = (0.1 + 0.8 * H1(k, 83)) * tr.widthAt(a), x = this.sx(a + ((H1(k, 84) * len + this.time * 0.6) % len)), y = this.ly(a, l); ctx.fillRect(x, y, Math.min(this.sx(b) - x, (1.5 + H1(k, 85) * 3) * ppm), Math.max(1, ppm * 0.06)); }
      }
      if (f.type === 'mill') {
        const a = f.at - 7, b = f.at + 7;
        const w = tr.widthAt(f.at);
        if (layer === 'back') {
          const yb = this.ly(f.at, w + 0.3), hh = 7 * ppm;
          ctx.fillStyle = '#d9c8a5'; ctx.fillRect(this.sx(a - 3), yb - hh, (b - a + 6) * ppm, hh);
          ctx.fillStyle = '#b1583a'; ctx.beginPath(); ctx.moveTo(this.sx(a - 4), yb - hh); ctx.lineTo(this.sx(f.at), yb - hh - 2.2 * ppm); ctx.lineTo(this.sx(b + 4), yb - hh); ctx.fill();
          ctx.fillStyle = '#5c4a3a';
          for (let k = 0; k < 4; k++) { ctx.fillRect(this.sx(a + k * 4), yb - hh * 0.75, 1.2 * ppm, 1.4 * ppm); ctx.fillRect(this.sx(a + k * 4), yb - hh * 0.4, 1.2 * ppm, 1.4 * ppm); }
          ctx.fillStyle = 'rgba(0,0,0,0.25)';
          ctx.beginPath(); ctx.moveTo(this.sx(a), this.gy(a)); ctx.lineTo(this.sx(a), this.ly(a, w)); ctx.lineTo(this.sx(b), this.ly(b, w)); ctx.lineTo(this.sx(b), this.gy(b)); ctx.fill();
        } else {
          // portico: roof eave and front pillars over the runners
          const y0 = this.gy(f.at) - 3.4 * ppm;
          ctx.fillStyle = '#a14d31'; ctx.fillRect(this.sx(a), y0 - 0.5 * ppm, (b - a) * ppm, 0.5 * ppm);
          ctx.fillStyle = '#c9b48d'; ctx.fillRect(this.sx(a), y0, (b - a) * ppm, 0.35 * ppm);
          for (const ps of [a, f.at, b]) { ctx.fillStyle = '#cdb994'; ctx.fillRect(this.sx(ps) - 0.25 * ppm, y0, 0.5 * ppm, this.gy(ps) - y0); ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(this.sx(ps) + 0.05 * ppm, y0, 0.2 * ppm, this.gy(ps) - y0); }
          // waterwheel below the bank
          const wx = this.sx(b + 3), wy = this.gy(b + 3) + 1.4 * ppm, wr = 1.8 * ppm;
          ctx.fillStyle = '#8e8676'; ctx.fillRect(this.sx(b + 0.4), this.gy(b + 3) + 0.2 * ppm, 5.2 * ppm, 3.6 * ppm);
          const mg = ctx.createLinearGradient(0, wy - wr * 0.2, 0, wy + wr * 1.3);
          mg.addColorStop(0, '#5f7c88'); mg.addColorStop(1, '#2c3d45');
          ctx.fillStyle = mg; ctx.fillRect(this.sx(b + 0.8), wy - wr * 0.1, 4.4 * ppm, wr * 1.4);
          ctx.strokeStyle = 'rgba(235,242,245,0.6)'; ctx.lineWidth = 1;
          for (let k = 0; k < 5; k++) { const yy = wy + wr * (0.05 + k * 0.22), xo = ((this.time * 30 + k * 23) % (4 * ppm)); ctx.beginPath(); ctx.moveTo(this.sx(b + 0.8) + xo, yy); ctx.lineTo(this.sx(b + 0.8) + xo + 0.6 * ppm, yy); ctx.stroke(); }
          ctx.strokeStyle = '#4a3828'; ctx.lineWidth = Math.max(2, ppm * 0.15);
          ctx.beginPath(); ctx.arc(wx, wy, wr, 0, TAU); ctx.stroke();
          for (let k = 0; k < 8; k++) { const ang = this.time * 0.8 + k * TAU / 8; ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + Math.cos(ang) * wr * 1.12, wy + Math.sin(ang) * wr * 1.12); ctx.stroke(); }
        }
      }
      if (f.type === 'bridge' && layer === 'front') {
        const a = f.at - len / 2, b = f.at + len / 2;
        // void beneath the deck with the parkway below
        ctx.save();
        ctx.beginPath(); ctx.moveTo(this.sx(a), this.gy(a)); for (let s = a; s <= b; s += 2) ctx.lineTo(this.sx(s), this.gy(s)); ctx.lineTo(this.sx(b), H); ctx.lineTo(this.sx(a), H); ctx.closePath(); ctx.clip();
        const gyMid = this.gy(f.at);
        ctx.fillStyle = '#4b5158'; ctx.fillRect(this.sx(a), gyMid, (b - a) * ppm, H);
        ctx.fillStyle = '#2f3338'; ctx.fillRect(this.sx(a), gyMid + 2.2 * ppm, (b - a) * ppm, H);
        ctx.fillStyle = '#e8d36a'; for (let s = a; s < b; s += 4) ctx.fillRect(this.sx(s), gyMid + 3.6 * ppm, 1.5 * ppm, 0.12 * ppm);
        for (let k = 0; k < 4; k++) {
          const span = (b - a + 10) * ppm, cx = this.sx(a - 5) + (((this.time * (k % 2 ? 1 : -1) * (6 + k) * ppm + k * span * 0.27) % span) + span) % span;
          const cy = gyMid + (k % 2 ? 3.1 : 4.6) * ppm, L = 4.2 * ppm, Hc = 0.7 * ppm, col = ['#b23a3a', '#d8d8d8', '#2b5a8a', '#3a3a3a'][k];
          ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(cx + 0.1 * ppm, cy - 0.05 * ppm, L, 0.15 * ppm);
          ctx.fillStyle = col; roundRect(ctx, cx, cy - Hc, L, Hc * 0.75, 0.18 * ppm); ctx.fill();
          ctx.beginPath(); ctx.moveTo(cx + L * 0.22, cy - Hc); ctx.lineTo(cx + L * 0.32, cy - Hc * 1.65); ctx.lineTo(cx + L * 0.7, cy - Hc * 1.65); ctx.lineTo(cx + L * 0.82, cy - Hc); ctx.fill();
          ctx.fillStyle = 'rgba(170,200,220,0.75)'; ctx.beginPath(); ctx.moveTo(cx + L * 0.28, cy - Hc * 1.02); ctx.lineTo(cx + L * 0.35, cy - Hc * 1.55); ctx.lineTo(cx + L * 0.67, cy - Hc * 1.55); ctx.lineTo(cx + L * 0.76, cy - Hc * 1.02); ctx.fill();
          ctx.fillStyle = '#151515'; for (const wx of [0.2, 0.8]) { ctx.beginPath(); ctx.arc(cx + L * wx, cy - 0.22 * ppm, 0.3 * ppm, 0, TAU); ctx.fill(); }
        }
        ctx.restore();
        // abutments: stone walls the deck sits on, with the bank sloping down beside them
        for (const [e, dir] of [[a, 1], [b, -1]]) {
          const x = this.sx(e), y = this.gy(e) + 0.6 * ppm, bw = 1.6 * ppm;
          ctx.fillStyle = '#7d7566'; ctx.fillRect(dir > 0 ? x : x - bw, y, bw, H - y);
          ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(dir > 0 ? x + bw * 0.7 : x - bw, y, bw * 0.3, H - y);
          ctx.strokeStyle = 'rgba(40,35,30,0.3)'; ctx.lineWidth = 1;
          for (let yy = y + 0.5 * ppm; yy < H; yy += 0.5 * ppm) { ctx.beginPath(); ctx.moveTo(dir > 0 ? x : x - bw, yy); ctx.lineTo(dir > 0 ? x + bw : x, yy); ctx.stroke(); }
        }
        // stone parapet with a railing on it
        this.drawRailing(ctx, f, () => -0.05, 0.75, 0.45);
        ctx.fillStyle = '#8e8676';
        ctx.beginPath(); ctx.moveTo(this.sx(a), this.gy(a) + 0.15 * ppm); for (let s = a; s <= b; s += 2) ctx.lineTo(this.sx(s), this.gy(s) - 0.75 * ppm); ctx.lineTo(this.sx(b), this.gy(b) + 0.15 * ppm); for (let s = b; s >= a; s -= 2) ctx.lineTo(this.sx(s), this.gy(s) + 0.6 * ppm); ctx.fill();
        ctx.strokeStyle = 'rgba(40,35,30,0.35)'; ctx.lineWidth = 1;
        for (let s = a; s < b; s += 1.2) { ctx.beginPath(); ctx.moveTo(this.sx(s), this.gy(s) - 0.75 * ppm); ctx.lineTo(this.sx(s), this.gy(s) + 0.6 * ppm); ctx.stroke(); }
      }
      if (f.type === 'roof' && layer === 'front') {
        const a = f.at, b = f.at + len;
        const baseE = tr.elevAt(a);
        ctx.save();
        const yBase = (s) => this.baseY - (baseE - this.camElev) * ppm * this.ex + 0.3 * ppm;
        ctx.beginPath(); ctx.moveTo(this.sx(a), this.gy(a));
        for (let s = a; s <= b; s += 2) ctx.lineTo(this.sx(s), this.gy(s) + 0.4 * ppm);
        for (let s = b; s >= a; s -= 2) ctx.lineTo(this.sx(s), Math.max(yBase(s), this.gy(s) + 0.4 * ppm));
        ctx.closePath(); ctx.clip();
        const g = ctx.createLinearGradient(0, this.gy(a + len * 0.6), 0, yBase(a));
        g.addColorStop(0, '#2c3a44'); g.addColorStop(1, '#5d6d78');
        ctx.fillStyle = g; ctx.fillRect(this.sx(a), 0, len * ppm, H);
        ctx.strokeStyle = 'rgba(220,230,235,0.35)'; ctx.lineWidth = Math.max(1, ppm * 0.06);
        for (let s = a; s < b; s += 2.5) { ctx.beginPath(); ctx.moveTo(this.sx(s), 0); ctx.lineTo(this.sx(s), H); ctx.stroke(); }
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        for (let s = a; s < b; s += 9) { ctx.beginPath(); ctx.moveTo(this.sx(s), H); ctx.lineTo(this.sx(s + 3), 0); ctx.lineTo(this.sx(s + 5), 0); ctx.lineTo(this.sx(s + 2), H); ctx.fill(); }
        ctx.restore();
        ctx.fillStyle = '#c9c6bd';
        ctx.beginPath(); for (let s = a; s <= b; s += 2) ctx.lineTo(this.sx(s), this.gy(s) + 0.05 * ppm); for (let s = b; s >= a; s -= 2) ctx.lineTo(this.sx(s), this.gy(s) + 0.45 * ppm); ctx.fill();
      }
    }
    // finish gantry
    const D = tr.D;
    if (s1 > D - 40 && s0 < D + 20) {
      const w = tr.widthAt(D); // the chute
      const xf = this.sx(D), yFront = this.gy(D), yBack = this.ly(D, w + 0.5);
      const hgt = 4.2 * ppm;
      if (layer === 'back' && !this.course.track) {
        const yN = yFront + 0.5 * this.dpm, bw = 1.1 * ppm;
        // far leg: a fat inflatable column, shaded on the side away from the sun
        ctx.fillStyle = '#a3160f'; roundRect(ctx, xf - 0.4 * ppm, yBack - hgt, 0.8 * ppm, hgt, 0.35 * ppm); ctx.fill();
        // the banner, from the top of the far leg to the top of the near one
        ctx.fillStyle = '#e2231a';
        ctx.beginPath(); ctx.moveTo(xf - bw / 2, yBack - hgt - 0.2 * ppm); ctx.lineTo(xf + bw / 2, yBack - hgt - 0.2 * ppm); ctx.lineTo(xf + bw / 2, yN - hgt + 0.2 * ppm); ctx.lineTo(xf - bw / 2, yN - hgt + 0.2 * ppm); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(xf + bw * 0.25, yBack - hgt - 0.2 * ppm, bw * 0.25, yN - yBack + 0.4 * ppm);
        ctx.fillStyle = '#fff'; ctx.fillRect(xf - bw / 2, yBack - hgt - 0.2 * ppm, bw, 0.12 * ppm); ctx.fillRect(xf - bw / 2, yN - hgt + 0.08 * ppm, bw, 0.12 * ppm);
        if (yN - yBack > 2.2 * ppm) {
          ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.round(0.62 * ppm)}px "Barlow Condensed", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.save(); ctx.translate(xf, (yBack + yN) / 2 - hgt); ctx.rotate(-Math.PI / 2); ctx.fillText('FINISH', 0, 0); ctx.restore();
        }
        // chute fencing beyond the line
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = Math.max(1, ppm * 0.04);
        for (const l of [w * 0.35, w * 0.7]) { ctx.beginPath(); ctx.moveTo(this.sx(D + 1), this.ly(D, l) - 0.8 * ppm); ctx.lineTo(this.sx(D + 30), this.ly(D, l) - 0.8 * ppm); ctx.stroke(); }
      } else if (layer !== 'back') {
        const yN = yFront + 0.5 * this.dpm;
        if (!this.course.track) {
          // near leg
          ctx.fillStyle = '#e2231a'; roundRect(ctx, xf - 0.42 * ppm, yN - hgt, 0.84 * ppm, hgt, 0.38 * ppm); ctx.fill();
          ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(xf + 0.1 * ppm, yN - hgt + 0.4 * ppm, 0.3 * ppm, hgt - 0.6 * ppm);
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(xf, yN, 0.7 * ppm, 0.14 * ppm, 0, 0, TAU); ctx.fill();
        }
        // the race clock on its own stand just past the line, nearest the camera
        const cw = 2.2 * ppm, ch = 0.72 * ppm, sx2 = this.sx(D + 3), yG = this.ly(D + 3, -1.2), cx = sx2 - cw / 2, cy = yG - 2.3 * ppm;
        ctx.fillStyle = '#2b2b2b'; ctx.fillRect(sx2 - 0.06 * ppm, cy + ch, 0.12 * ppm, yG - cy - ch);
        ctx.fillRect(sx2 - 0.45 * ppm, yG - 0.06 * ppm, 0.9 * ppm, 0.1 * ppm);
        ctx.fillStyle = '#111'; roundRect(ctx, cx, cy, cw, ch, 0.08 * ppm); ctx.fill();
        ctx.fillStyle = '#ffd34d'; ctx.font = `700 ${Math.round(0.54 * ppm)}px "Barlow Condensed", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(fmtTime(this.race.t, 0), cx + cw / 2, cy + ch / 2 + 1);
      }
    }
  }

  drawRunners(ctx, s0, s1, dt) {
    const race = this.race, ppm = this.ppm, tr = this.track;
    const vis = race.runners.concat(race.figures || []).filter((r) => r.s > s0 - 2 && r.s < s1 + 2); // relays: + runners waiting in the exchange zone
    // depth from the near tape. Runners run left to right across the screen, so their
    // left-hand side is the far side: lane 0 (the left tape) is drawn at the back.
    for (const r of vis) r.dep = Math.max(0, tr.widthAt(r.s) - r.vl) - (race.steeple ? runnerShift(race, r.s, true) : 0); // off to the water jump
    vis.sort((a, b) => b.dep - a.dep);
    const shadowA = this.course.weather === 'clear' ? 0.26 : 0.12;
    const gloves = this.cold;
    const rate = Math.min(this.timeScale, 2.5);
    // hay bales across the course, sorted in with the runners so whoever is in front is in front
    const bales = [];
    for (const f of tr.features) {
      if (f.type !== 'hay' || f.at < s0 - 3 || f.at > s1 + 3) continue;
      const w = tr.widthAt(f.at);
      for (let l = w - 1.1, i = 0; l > -0.5; l -= 1.22, i++) bales.push({ s: f.at + (H1(i, 152 + f.at) - 0.5) * 0.25, dep: l, k: Math.round(l * 7 + f.at) });
    }
    if (race.steeple) bales.push(...sideItems(this, s0, s1)); // steeplechase barriers, sorted the same way
    if (this.side) bales.push(...sideCourseItems(this, s0, s1)); // the team flags behind the start boxes
    bales.sort((a, b) => b.dep - a.dep);
    let bi = 0;
    const bale = (b) => {
      if (b.draw) return b.draw(ctx);
      const sc = this.depthScale(this.vd(b.s, b.dep)) * ppm, x0 = this.sx(b.s - 0.3), x1 = this.sx(b.s + 0.3), y = this.ly(b.s, b.dep), hh = 0.45 * sc;
      const yB = this.ly(b.s, b.dep + 0.95); // the far end of the bale
      ctx.fillStyle = 'rgba(30,25,10,0.28)'; // shadow on the ground, thrown away from the sun
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.lineTo(x1 - this.sunDir * hh * 0.9, yB + 1); ctx.lineTo(x0 - this.sunDir * hh * 0.9, yB + 1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d8b75a'; // top
      ctx.beginPath(); ctx.moveTo(x0, y - hh); ctx.lineTo(x1, y - hh); ctx.lineTo(x1, yB - hh); ctx.lineTo(x0, yB - hh); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b8923a'; ctx.fillRect(x0, y - hh, x1 - x0, hh); // the cut end facing the camera
      ctx.strokeStyle = 'rgba(120,85,30,0.55)'; ctx.lineWidth = Math.max(1, sc * 0.02);
      for (let k = 1; k < 5; k++) { const xx = x0 + ((x1 - x0) * k) / 5 + (H1(b.k * 5 + k, 151) - 0.5) * 2; ctx.beginPath(); ctx.moveTo(xx, y - hh); ctx.lineTo(xx + 1, y); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(70,50,20,0.7)'; // baling twine
      for (const t of [0.3, 0.7]) { ctx.beginPath(); ctx.moveTo(x0, y - hh * t); ctx.lineTo(x1, y - hh * t); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,240,190,0.35)'; ctx.fillRect(x0, y - hh, x1 - x0, Math.max(1, hh * 0.08));
      ctx.fillStyle = 'rgba(90,65,20,0.45)'; ctx.fillRect(x0, yB - hh - 1, x1 - x0, Math.max(1, hh * 0.1)); // far edge of the top
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(this.sunDir < 0 ? x1 - (x1 - x0) * 0.3 : x0, yB - hh, (x1 - x0) * 0.3, y - yB); // the side in shade
    };
    for (const r of vis) {
      while (bi < bales.length && bales[bi].dep > r.dep) bale(bales[bi++]);
      const x = this.sx(r.s), sc = this.depthScale(this.vd(r.s, r.dep)), y = this.ly(r.s, r.dep);
      const kpx = ppm * sc;
      const intensity = r.ph ? r.vEq / r.ph.cs : 1;
      const walk = r.done && r.v < 2.6;
      const gr = tr.grade[tr.idx(clamp(r.s, 0, tr.D))];
      const cad = walk ? 0.9 : 0.55 + r.v * 0.18 + clamp(gr, 0, 0.2) * 1.6;
      if (r.v > 0.05 || !race.t) this.stride(r, dt * cad * TAU * rate * (r.v > 0.05 ? 1 : 0));
      const g = tr.grade[tr.idx(clamp(r.s, 0, tr.D))];
      const lean = walk ? 0.03 : 0.12 + clamp(g * 2.6, -0.12, 0.34) + (intensity > 1.2 ? 0.05 : 0) - (r.bonk ? 0.05 : 0);
      let hop = 0;
      for (const hb of this.hays) { const d = r.s - (hb.at - 1.2); if (d > 0 && d < 2.4) hop = Math.sin((d / 2.4) * Math.PI) * 0.5; }
      const jp = race.steeple ? jumpPose(race, r) : null; // over a barrier, or into the water
      if (jp) { hop = jp.h; splashFx(this, r, jp); }
      // shadow
      ctx.fillStyle = `rgba(15,20,10,${shadowA})`;
      ctx.beginPath(); ctx.ellipse(x - this.sunDir * 0.35 * kpx, y, 0.42 * kpx, 0.09 * kpx, 0, 0, TAU); ctx.fill();
      if (r.isPlayer || (this.highlightTeam && r.teamId === this.highlightTeam)) {
        ctx.strokeStyle = r.isPlayer ? r.tag || '#e2231a' : 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1.5, kpx * 0.05);
        ctx.beginPath(); ctx.ellipse(x, y, 0.5 * kpx, 0.13 * kpx, 0, 0, TAU); ctx.stroke();
      }
      const pose = jumpLegs(computePose(r.phase, { height: r.ath.look.height, gait: r.ath.look.gait, arm: r.ath.look.arm, intensity, lean, bonk: r.bonk && !r.done, walk }), jp);
      const down = fallAmount(r, race.t);
      const dip = !down && r.lean ? r.lean * (r.done ? clamp(1 - (race.t - r.time) / 0.6, 0, 1) : 1) : 0;
      // the pixel style: a baked sprite (pixelPeople.js)
      if (!(this.pixel && this.pp.side(ctx, r, x + down * 0.35 * kpx, y - hop * kpx, kpx, { phase: r.phase, intensity, lean, bonk: r.bonk && !r.done, walk, gloves, jp, down, dip }, () => pose))) {
        ctx.save();
        ctx.translate(x + down * 0.35 * kpx, y - hop * kpx);
        ctx.scale(kpx, -kpx);
        if (down) { ctx.translate(0, -0.06 * down); ctx.rotate(-down * 1.45); } // face first, then up through a kneel
        else if (dip > 0) ctx.rotate(-dip * 0.95); // the dip: chest at the line
        drawRunnerFigure(ctx, pose, r.ath.look, kitFor(r.team), { gloves, phase: r.phase, noBib: kpx < 14, baton: r.baton });
        ctx.restore();
      }
      r._sx = x; r._sy = y - ((r.ath.look.height + 0.25) * (1 - down * 0.75) + hop) * kpx;
      // particles
      if (!r.done && Math.abs(x - this.W / 2) < this.W * 0.6) {
        const i = tr.idx(clamp(r.s, 0, tr.D));
        const foot = Math.sin(r.phase) > 0.95 || Math.sin(r.phase + Math.PI) > 0.95;
        if (foot && tr.mudAt(i) > 0.45 && Math.random() < 0.35 * this.timeScale ** -0.3) this.emit('mud', r, 2);
        if (tr.obst[i] > 1.1 && tr.obst[i] < 1.3 && foot && Math.random() < 0.5) this.emit('splash', r, 3);
        if (this.cold && Math.random() < dt * 1.2) this.emit('breath', r, 1);
      }
    }
    while (bi < bales.length) bale(bales[bi++]);
  }

  // a runner's stride moves on by d, once a frame however many views draw them (opts.shared)
  stride(r, d) {
    const sh = this.opts.shared;
    if (sh) { if (r._stT === sh.tick) return; r._stT = sh.tick; }
    r.phase += d;
  }

  emit(kind, r, n) {
    if (this.parts.length > 400) return;
    for (let i = 0; i < n; i++) {
      if (kind === 'mud') this.parts.push({ k: kind, s: r.s - 0.2, l: r.dep, h: 0.05, vs: -1 - Math.random() * 2, vl: (Math.random() - 0.5) * 0.6, vh: 1.2 + Math.random() * 1.6, life: 0.6, c: Math.random() < 0.5 ? '#3e2b1d' : '#5a4330', r: 0.04 + Math.random() * 0.04 });
      else if (kind === 'splash') this.parts.push({ k: kind, s: r.s, l: r.dep, h: 0.05, vs: (Math.random() - 0.3) * 2, vl: (Math.random() - 0.5), vh: 1.5 + Math.random() * 2, life: 0.5, c: 'rgba(200,210,215,0.8)', r: 0.035 });
      else if (kind === 'breath') this.parts.push({ k: kind, s: r.s + 0.25, l: r.dep, h: r.ath.look.height - 0.12, vs: r.v * 0.6, vl: 0, vh: 0.15, life: 1.0, c: 'rgba(255,255,255,', r: 0.06 });
    }
  }

  updateParticles(ctx, dt) {
    const ppm = this.ppm;
    const sdt = dt * Math.min(this.timeScale, 3);
    const keep = [];
    for (const p of this.parts) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.s += p.vs * sdt; p.l += p.vl * sdt; p.h += p.vh * sdt;
      if (p.k !== 'breath') p.vh -= 9.8 * sdt;
      if (p.h < 0 && p.k !== 'breath') continue;
      const x = this.sx(p.s), y = this.ly(p.s, p.l) - p.h * ppm * this.depthScale(p.l);
      if (p.k === 'breath') {
        const a = p.life * 0.35, r = (p.r + (1 - p.life) * 0.18) * ppm;
        ctx.fillStyle = p.c + a + ')'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      } else { ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(x, y, Math.max(1, p.r * ppm), 0, TAU); ctx.fill(); }
      keep.push(p);
    }
    this.parts = keep;
    // falling leaves
    if (this.theme.leaves && Math.random() < dt * 3 && this.parts.length < 400) {
      this.parts.push({ k: 'leaf', s: this.camS + (Math.random() - 0.3) * this.W / ppm, l: Math.random() * 8, h: 6 + Math.random() * 4, vs: -0.6, vl: 0, vh: -0.9, life: 8, c: AUTUMN[Math.floor(Math.random() * AUTUMN.length)], r: 0.07 });
    }
    for (const p of this.parts) if (p.k === 'leaf') { p.vh = -0.9; p.vs = -0.6 + Math.sin(this.time * 2 + p.l) * 0.8; if (p.h < 0.02) { p.h = 0.02; p.vs = 0; } }
  }

  drawFrontTape(ctx, s0, s1) {
    // the front verge: drawn as a soft bank of grass below the course edge
    const tr = this.track, ppm = this.ppm;
    const bridge = tr.features.filter((f) => f.type === 'bridge');
    const onBridge = (s) => bridge.some((f) => Math.abs(s - f.at) < f.len / 2 + 2);
    ctx.fillStyle = rgba(shade(this.theme.rough, -0.35), 0.35);
    ctx.beginPath();
    for (let s = s0; s <= s1; s += 2) ctx.lineTo(this.sx(s), this.gy(s) + 0.15 * ppm);
    for (let s = s1; s >= s0; s -= 2) ctx.lineTo(this.sx(s), this.gy(s) + 0.5 * ppm);
    ctx.fill();
    this.drawTape(ctx, s0, s1, (s) => (onBridge(s) ? null : -0.25), false);
  }

  drawForeground(ctx, s0, s1) {
    const tr = this.track, ppm = this.ppm, D = tr.D;
    if (this.side) sideNear(this, ctx, s0, s1);
    // grass tufts along the near edge
    ctx.strokeStyle = shade(this.theme.rough, -0.2); ctx.lineWidth = Math.max(1, ppm * 0.05);
    ctx.beginPath();
    const bridges = tr.features.filter((f) => f.type === 'bridge');
    for (let m = Math.floor(s0); m < s1 && !this.course.indoor; m++) { // no grass indoors
      if (bridges.some((f) => Math.abs(m - f.at) < f.len / 2 + 1)) continue; // nothing grows on the parapet
      for (let j = 0; j < 2; j++) {
        const d = -0.8 - H1(m * 2 + j, 91) * 2.5;
        const x = this.sx(m + H1(m * 2 + j, 92)), y = this.ly(m, d), hh = (0.15 + H1(m, 93 + j) * 0.25) * ppm;
        ctx.moveTo(x, y); ctx.lineTo(x - hh * 0.3, y - hh); ctx.moveTo(x + 2, y); ctx.lineTo(x + hh * 0.2, y - hh * 0.9);
      }
    }
    ctx.stroke();
    // trunks in the woods and the occasional fan, in front of the action
    const items = [];
    for (let m = Math.floor(s0 / 9) * 9 - 18; m < s1 + 18; m += 9) {
      const sc = clamp(m, 0, D);
      if (this.inWoods(sc) && H1(m, 95) < 0.2) items.push({ k: 'trunk', s: m + H1(m, 96) * 9, d: -3 - H1(m, 97) * 3 });
    }
    for (let m = Math.floor(s0 / 5) * 5; m < s1 + 5; m += 5) {
      const sc = clamp(m, 0, D);
      const hot = m < 120 || D - m < 260 || tr.grade[tr.idx(sc)] > 0.05;
      if (!this.course.track && !this.inWoods(sc) && !this.onBridge(m, 4) && hot && H1(m, 98) < 0.32 * this.theme.crowd) items.push({ k: 'fan', s: m + H1(m, 99) * 5, d: -1.6 - H1(m, 100) * 1.6, sp: this.fan(m + 5000) });
    }
    items.sort((a, b) => b.d - a.d);
    for (const it of items) {
      const x = this.sx(it.s), y = this.ly(it.s, it.d), sc = this.depthScale(it.d) * ppm;
      if (it.k === 'trunk') {
        const n = Math.round(it.s), w = (0.5 + H1(n, 101) * 0.35) * sc, wt = w * 0.62, lean = (H1(n, 102) - 0.5) * 0.25 * sc;
        const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
        g.addColorStop(0, '#1e1a14'); g.addColorStop(this.sunDir < 0 ? 0.3 : 0.7, '#4a3f30'); g.addColorStop(1, '#16130f');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x - w * 0.95, y); ctx.quadraticCurveTo(x - w * 0.5, y - 0.15 * sc, x - w / 2, y - 0.6 * sc); // root flare
        ctx.lineTo(x - wt / 2 + lean, 0); ctx.lineTo(x + wt / 2 + lean, 0);
        ctx.lineTo(x + w / 2, y - 0.6 * sc); ctx.quadraticCurveTo(x + w * 0.5, y - 0.15 * sc, x + w * 0.95, y);
        ctx.closePath(); ctx.fill();
        // bark: a few dark vertical fissures
        ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = Math.max(1, w * 0.05);
        for (let k = 0; k < 4; k++) {
          const fx = (H1(n * 4 + k, 103) - 0.5) * 0.7, y0 = y * H1(n * 4 + k, 104), len = y * (0.15 + H1(n * 4 + k, 105) * 0.25);
          ctx.beginPath(); ctx.moveTo(x + fx * w + lean * (1 - y0 / y), y0); ctx.lineTo(x + fx * w * 0.9 + lean * (1 - (y0 + len) / y), Math.min(y - 2, y0 + len)); ctx.stroke();
        }
        // a branch forking off near the top of the frame
        if (H1(n, 106) < 0.6) {
          const by = y * (0.12 + H1(n, 107) * 0.2), dir = H1(n, 108) < 0.5 ? -1 : 1;
          ctx.strokeStyle = '#231d16'; ctx.lineWidth = wt * 0.35; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(x + lean * (1 - by / y), by); ctx.quadraticCurveTo(x + dir * w * 1.2, by - 0.6 * sc, x + dir * w * 2.4, 0); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(10,15,8,0.35)'; ctx.beginPath(); ctx.ellipse(x, y, w * 1.4, 0.12 * sc, 0, 0, TAU); ctx.fill();
      } else {
        ctx.save(); ctx.globalAlpha = 0.95;
        drawSpectator(ctx, x, y, sc, { ...it.sp, coat: shade(it.sp.coat, -0.35), pants: '#15171b', skin: shade(it.sp.skin, -0.3) }, this.time);
        ctx.restore();
      }
    }
    if (this.side) sideCanopy(this, ctx, s0, s1); // leaves (or bare branches) overhead in the woods
    // canopy overhead in the woods
    const leaf = this.theme.leaves ? '#5a4a22' : '#1f3320', leaf2 = this.theme.leaves ? '#8a6a2c' : '#2f4a2a';
    const top = this.H * 0.2, ramp = 25;
    for (const sec of tr.sections) {
      if (this.side || sec.terrain !== 'woods' || sec.end + ramp < s0 - 10 || sec.start - ramp > s1 + 10) continue;
      const a = Math.max(Math.floor(s0) - 8, sec.start - ramp), b = Math.min(Math.ceil(s1) + 8, sec.end + ramp);
      for (let m = Math.floor(a); m < b; m++) {
        const k = clamp(Math.min(m - (sec.start - ramp), sec.end + ramp - m) / ramp, 0, 1);
        if (k <= 0) continue;
        for (let j = 0; j < 2; j++) {
          const u = H1(m * 2 + j, 141), x = this.sx(m + u), r = (0.9 + H1(m * 2 + j, 142) * 1.6) * ppm * k;
          const y = -r * 0.3 + (top * 0.15 + H1(m * 2 + j, 143) * top * 0.55) * k;
          ctx.fillStyle = rgba(H1(m * 2 + j, 144) < 0.3 ? leaf2 : leaf, 0.82);
          ctx.beginPath(); ctx.ellipse(x, y, r * 1.3, r, 0, 0, TAU); ctx.fill();
        }
        if (k > 0.5 && H1(m, 145) < 0.4) { ctx.fillStyle = rgba(leaf, 0.82); ctx.fillRect(this.sx(m), 0, this.sx(m + 1) - this.sx(m) + 1, top * 0.25 * k); }
      }
    }
  }

  // Rain, snow, fog and the light. With live weather (weather.js) everything follows the race's
  // weather now; without it (track races), the venue's usual sky.
  drawWeather(ctx, dt) {
    const { W, H } = this;
    const wx = this.course.weather, st = this.race.weather?.state();
    // a darker sky under heavy cloud and rain
    const dark = st ? st.dark : wx === 'rain' || wx === 'drizzle' ? 0.2 : 0;
    if (dark > 0.02) { ctx.fillStyle = `rgba(36,44,54,${(dark * 0.42).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
    const fog = st ? st.fog : wx === 'fog' ? 1 : 0;
    if (fog > 0.02) {
      const g = ctx.createLinearGradient(0, 0, 0, H), c = (a) => `rgba(225,225,218,${(a * fog).toFixed(3)})`;
      if (this.view === 'chase') {
        // behind the runners, fog belongs in the distance: thick at the horizon, none on the nearest runners
        g.addColorStop(0, c(0.3)); g.addColorStop(0.36, c(0.38)); g.addColorStop(0.62, c(0.04)); g.addColorStop(1, c(0));
      } else { g.addColorStop(0, c(0.25)); g.addColorStop(0.42, c(0.42)); g.addColorStop(1, c(0.06)); }
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    // rain: as many streaks as it's raining, slanting with the wind; sleet is half rain
    const rain = st ? (st.kind === 'snow' ? 0 : st.kind === 'sleet' ? st.rain * 0.5 : st.rain) : wx === 'rain' ? 0.55 : wx === 'drizzle' ? 0.22 : 0;
    const n = Math.min(this.rain.length, Math.round(rain * 420));
    if (n > 0 && this.pixel) this.pxRain(ctx, dt, n, rain, st);
    else if (n > 0) {
      const slant = 0.1 + clamp((st ? st.wind.speed : 3) / 8, 0, 1) * 0.35;
      ctx.strokeStyle = `rgba(210,220,230,${(0.2 + clamp(rain, 0, 1) * 0.3).toFixed(3)})`; ctx.lineWidth = rain > 0.55 ? 1.4 : 1;
      ctx.beginPath();
      for (let k = 0; k < n; k++) {
        const d = this.rain[k];
        d.y += d.v * dt; d.x -= d.v * slant * dt;
        if (d.y > H) { d.y = -20; d.x = Math.random() * (W + 100); }
        if (d.x < -20) d.x = W + 10;
        ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.l * slant, d.y - d.l);
      }
      ctx.stroke();
      if (!st) { ctx.fillStyle = 'rgba(60,70,80,0.08)'; ctx.fillRect(0, 0, W, H); }
    }
    // snow and sleet: flakes drifting on the wind
    if (st?.snowing && this.flakes?.length && this.pixel) this.pxSnow(ctx, dt, st);
    else if (st?.snowing && this.flakes?.length) {
      const nf = Math.min(this.flakes.length, Math.round(st.rain * (st.kind === 'snow' ? 380 : 160)));
      ctx.fillStyle = 'rgba(250,252,255,0.85)';
      ctx.beginPath();
      for (let k = 0; k < nf; k++) {
        const f = this.flakes[k];
        f.y += f.v * dt; f.x += (Math.sin(this.time * 1.3 + f.p) * 14 - st.wind.speed * 7) * dt;
        if (f.y > H) { f.y = -6; f.x = Math.random() * W; }
        if (f.x < -6) f.x = W + 4; else if (f.x > W + 6) f.x = -4;
        ctx.moveTo(f.x + f.r, f.y); ctx.arc(f.x, f.y, f.r, 0, TAU);
      }
      ctx.fill();
    }
    if (this.theme.heat && (!st || st.rain < 0.1)) {
      ctx.fillStyle = 'rgba(255,200,120,0.06)'; ctx.fillRect(0, 0, W, H);
    }
  }

  // The pixel style's rain: each drop a short streak of whole art pixels, slanting a pixel
  // across every few down with the wind, brighter at its head.
  pxRain(ctx, dt, n, rain, st) {
    const { W, H } = this, a = this.dpr, B = new PxBatch();
    const slant = 0.1 + clamp((st ? st.wind.speed : 3) / 8, 0, 1) * 0.35;
    const head = rgba('#e6eef6', 0.75), tail = rgba('#b4c2d0', 0.5);
    for (let k = 0; k < n; k++) {
      const d = this.rain[k];
      d.y += d.v * dt; d.x -= d.v * slant * dt;
      if (d.y > H) { d.y = -20; d.x = Math.random() * (W + 100); }
      if (d.x < -20) d.x = W + 10;
      const X = Math.round(d.x * a), Y = Math.round(d.y * a), L = 2 + Math.round(d.l * a * 0.35);
      for (let i = 0; i < L; i++) B.px(X + Math.round(i * slant), Y - i, i ? tail : head);
    }
    B.draw(ctx, a);
    if (!st) { ctx.fillStyle = 'rgba(60,70,80,0.08)'; ctx.fillRect(0, 0, W, H); }
  }
  // and its snow and sleet: flakes of one pixel, the bigger ones a little cross
  pxSnow(ctx, dt, st) {
    const { W, H } = this, a = this.dpr, B = new PxBatch();
    const nf = Math.min(this.flakes.length, Math.round(st.rain * (st.kind === 'snow' ? 380 : 160)));
    const white = '#fafcff', grey = '#c8d2de';
    for (let k = 0; k < nf; k++) {
      const f = this.flakes[k];
      f.y += f.v * dt; f.x += (Math.sin(this.time * 1.3 + f.p) * 14 - st.wind.speed * 7) * dt;
      if (f.y > H) { f.y = -6; f.x = Math.random() * W; }
      if (f.x < -6) f.x = W + 4; else if (f.x > W + 6) f.x = -4;
      const X = Math.round(f.x * a), Y = Math.round(f.y * a);
      B.px(X, Y, white);
      if (f.r > 2.9) { B.px(X - 1, Y, grey); B.px(X + 1, Y, grey); B.px(X, Y - 1, grey); B.px(X, Y + 1, grey); } else if (f.r > 2.2) B.px(X + 1, Y + 1, grey);
    }
    B.draw(ctx, a);
  }

  // The ground in the weather (side view): puddles on the soft stretches as they fill, a wet
  // shine on the course, and snow lying on the grass.
  drawWet(ctx, s0, s1) {
    const st = this.race.weather?.state();
    if (!st) return;
    const tr = this.track, D = tr.D;
    const wet = Math.max(0, st.wet) + st.rain * 0.25;
    if (wet > 0.06) {
      // a sheen on the course
      ctx.fillStyle = `rgba(205,218,232,${(clamp(wet, 0, 1) * 0.07).toFixed(3)})`;
      ctx.beginPath();
      for (let s = s0; s <= s1; s += 4) ctx.lineTo(this.sx(s), this.gy(s));
      for (let s = s1; s >= s0; s -= 4) ctx.lineTo(this.sx(s), this.ly(s, tr.widthAt(clamp(s, 0, D))));
      ctx.closePath(); ctx.fill();
      // puddles: fixed spots on the soft ground that fill as it gets wetter
      const sky = this.theme.sky[1];
      for (let m = Math.floor(s0 / 3) * 3; m < s1; m += 3) {
        const i = tr.idx(clamp(m, 0, D)), soak = tr.soak[i];
        if (soak < 0.3 || H1(m, 201) > wet * soak * 0.45) continue;
        const w = tr.widthAt(clamp(m, 0, D)), l = (0.1 + H1(m, 203) * 0.8) * w;
        const x = this.sx(m + H1(m, 209) * 2), y = this.ly(m, l);
        const rx = (0.7 + H1(m, 205) * 1.5) * this.ppm, ry = Math.max(1, (0.3 + H1(m, 207) * 0.5) * this.dpm);
        if (this.side) { drawPuddle(this, ctx, x, y, rx * 0.85, ry, m, st.rain); continue; }
        ctx.fillStyle = 'rgba(70,78,86,0.5)'; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba(sky, 0.45); ctx.beginPath(); ctx.ellipse(x - rx * 0.15, y - ry * 0.1, rx * 0.6, ry * 0.45, 0, 0, TAU); ctx.fill();
      }
    }
    if (st.snow > 0.03) {
      // snow lying on the course and the grass in front of it
      ctx.fillStyle = `rgba(244,247,252,${clamp(st.snow * 0.7, 0, 0.7).toFixed(3)})`;
      ctx.beginPath();
      for (let s = s0; s <= s1; s += 4) ctx.lineTo(this.sx(s), this.ly(s, tr.widthAt(clamp(s, 0, D))));
      ctx.lineTo(this.W + 10, this.H); ctx.lineTo(-10, this.H);
      ctx.closePath(); ctx.fill();
    }
  }

  drawLabels(ctx, s0, s1, dt = 0.016) {
    const race = this.race;
    const show = [];
    const leader = race.order.some((r) => r.done) ? null : race.order[0];
    // More than a handful of people racing (online): your own tag, and those of the few people
    // nearest you on screen and the one the camera follows; tags never pile up more than two high
    const me = race.player, humans = race.humans, many = humans.length > 4;
    let rank = null;
    if (many) {
      const near = humans.filter((r) => r !== me && r._sx != null && r.s >= s0 && r.s <= s1);
      if (me?._sx != null) near.sort((a, b) => Math.hypot(a._sx - me._sx, a._sy - me._sy) - Math.hypot(b._sx - me._sx, b._sy - me._sy));
      rank = new Map(near.slice(0, this.W < 600 ? 3 : 5).map((r, i) => [r, i + 1]));
      if (me) rank.set(me, 0);
      if (this.follow?.isPlayer && !rank.has(this.follow)) rank.set(this.follow, 0.5);
    }
    for (const r of race.runners) {
      if (r._sx == null || r.s < s0 || r.s > s1) continue;
      if (r.isPlayer && (!many || rank.has(r))) show.push([r, 'player']);
      else if (this.highlightTeam && r.teamId === this.highlightTeam) show.push([r, 'team']);
      else if (r === leader || (r === this.follow)) show.push([r, 'lead']);
    }
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    const fs = clamp(Math.round(this.ppm * 0.48), 11, 15);
    ctx.font = `700 ${fs}px "Barlow Condensed", sans-serif`;
    const placed = [];
    if (many) show.sort((a, b) => (rank.get(a[0]) ?? 99) - (rank.get(b[0]) ?? 99) || a[0].idx - b[0].idx);
    else show.sort((a, b) => (a[1] === 'player' ? -1 : 0) - (b[1] === 'player' ? -1 : 0) || a[0].idx - b[0].idx);
    const ease = Math.min(1, dt * 9);
    for (const [r, kind] of show) {
      const name = (kind === 'lead' && r === leader ? '1st · ' : r.done ? r.place + ' · ' : r.curPlace + ' · ') + shortName(r.ath).toUpperCase();
      const tw = ctx.measureText(name).width + 12, th = fs + 8;
      let x = r._sx, y = r._sy - th / 2 - 4, up = 0;
      for (const p of placed) if (Math.abs(p[0] - x) < (tw + p[2]) / 2 && Math.abs(p[1] - y) < th) { y = p[1] - th - 2; up++; }
      if (many && up > 1) continue;
      placed.push([x, y, tw]);
      // stacked labels glide to their slot instead of hopping between slots
      // (kept per view: with a split screen another view has its own tags for the same runner)
      const off = y - r._sy, lo = (this.tagLo ||= new WeakMap()), o = lo.get(r);
      const v = !o || o.seen !== this.frameNo - 1 ? off : o.v + (off - o.v) * ease;
      lo.set(r, { v, seen: this.frameNo });
      y = r._sy + v;
      // r.tag: each player's own colour when several people race (multiplayer)
      const bg = kind === 'player' ? r.tag || '#e2231a' : kind === 'team' ? (r.team?.colors[0] || '#222') : 'rgba(255,255,255,0.92)';
      const fg = kind === 'lead' ? '#111' : kind === 'team' || r.tag ? (luminance(bg) > 0.6 ? '#111' : '#fff') : '#fff';
      // keep the tag on screen; the pointer still points at the runner
      const bx = clamp(x, tw / 2 + 4, this.W - tw / 2 - 4), px = clamp(x, bx - tw / 2 + 6, bx + tw / 2 - 6);
      y = Math.max(y, th / 2 + 4);
      ctx.fillStyle = bg; roundRect(ctx, bx - tw / 2, y - th / 2, tw, th, 3); ctx.fill();
      ctx.beginPath(); ctx.moveTo(px - 4, y + th / 2); ctx.lineTo(px + 4, y + th / 2); ctx.lineTo(px, y + th / 2 + 5); ctx.fill();
      ctx.fillStyle = fg; ctx.fillText(name, bx, y + 1);
    }
  }
}
