// Pixel sprites of the runners (and anyone else drawn as a figure) for the pixel style.
// People are drawn on a finer pixel grid than the ground: f fine pixels to an art pixel, about
// one CSS pixel each (pixelFine.js), so a runner on a phone is some 40 pixels tall rather than
// 18. Each runner's look and kit is baked once per frame of the run cycle and size band, using
// the same figures as the other styles (runner.js), so falls, dips, hills and barriers still
// read. Unusual poses (a fall, a dip, a barrier) are baked fresh each frame.

import { computePose, drawRunnerFigure, drawRunnerBack, drawSpectator, drawSpectatorFront, kitFor } from './runner.js';
import { bake, bakePx, outline, spriteColours, band, frameOf, phaseOf } from './pixel.js';
import { FineLayer, proxyOf, shadeSprite } from './pixelFine.js';

let nextId = 1;
// some runners wear a headband in their second kit colour (not with a cap)
const headband = (r, look) => look.hairStyle !== 'cap' && hash(r.ath.id || r.ath.name || '') % 6 === 0;
function hash(s) { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }

export class PixelPeople {
  constructor(sc) {
    this.sc = sc; this.n = 0; this.bt = 0;
    this.f = sc.fine || 1;
    // the views of a split screen (Scene opts.shared) share what they bake: a runner at a size
    // and a frame of the stride is baked once for all of them (at the same fine grid)
    const sh = sc.opts?.shared, mem = { cache: new Map(), px: 0 };
    this.mem = sh ? ((sh.people ||= {})[this.f] ||= mem) : mem;
    this.cache = this.mem.cache;
    this.layer = this.f > 1 ? new FineLayer(sc.art.width, sc.art.height, this.f) : null;
  }
  // called once a frame: sprites are baked within a budget of baking time (bt, ms), so a
  // crowd of new runners coming into view never stalls a frame
  // (with a split screen the views share 2.4 ms a frame between them, and each still gets one)
  tick() {
    this.n = 0; this.bt = 0; this.waited = this.wait; this.wait = 0; this.big = 0; this.layer?.reset();
    const t = this.sc.opts?.shared?.tick;
    if (t === undefined || this.mem.btTick !== t) { this.mem.btTick = t; this.mem.bt = 0; }
  }
  room() { return this.n < 1 || (this.bt < 1.2 && !(this.mem.bt > 2.4)); }
  // a figure taller than the view (right by the lens) is left to the plain drawing
  tooBig(kArt) { return kArt > this.sc.art.height * 0.8; }
  // supersampling for a bake: less for big sprites, which have pixels to spare
  ss(k) { const ss = k > 90 || (k > 30 && this.f > 2) ? 1 : k > 18 ? 2 : 3; return { ss, cover: ss }; }
  keep(cols) { const q = this.sc.quant; if (q) for (const c of cols) q.keep(c); }

  // A sprite wc x hc art pixels with its origin at art pixel (ox, oy). draw(ctx, X, Y, f) draws
  // it in fine pixels with the origin at (X, Y). Returns the fine pixels, the proxy and its
  // canvas (pixelFine.js).
  sprite(wc, hc, ox, oy, draw, o = {}) {
    this.n++;
    const t0 = performance.now(), f = this.f, w = wc * f, h = hc * f;
    let px = bakePx(w, h, (x) => draw(x, ox * f, oy * f, f), { ...o, line: false });
    px = outline(shadeSprite(px, w, h, this.sc.sunDir || 1), w, h);
    const pp = f > 1 ? proxyOf(px, w, h, f) : px;
    this.keep(spriteColours(pp));
    const cv = document.createElement('canvas'); cv.width = wc; cv.height = hc;
    cv.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(new Uint8ClampedArray(pp.buffer.slice(0)), wc, hc), 0, 0);
    this.bt += performance.now() - t0; this.mem.bt = (this.mem.bt || 0) + performance.now() - t0;
    return { px, w, h, pp, pw: wc, ph: hc, cv, ox, oy, size: w * h + wc * hc };
  }
  // a sprite sized in CSS pixels whose drawing code works in CSS pixels (a canvas at art pixels,
  // for things drawn scaled)
  bakeCss(w, h, draw, o = {}) {
    const a = this.sc.dpr;
    this.n++;
    const t0 = performance.now();
    const c = bake(w * a, h * a, (x) => { x.scale(a, a); draw(x); }, { ...o, onColours: (c) => this.keep(c) });
    this.bt += performance.now() - t0;
    return c;
  }
  get(key, make, must = false) {
    let s = this.cache.get(key);
    if (s) { this.cache.delete(key); this.cache.set(key, s); return s; } // most recently used last
    if (!must && !this.room()) { this.wait++; return null; }
    s = make(); this.cache.set(key, s); this.mem.px += s.size;
    // kept to about 24 million pixels: the least recently used go first
    for (const [k, v] of this.cache) { if (this.mem.px <= 24e6) break; this.cache.delete(k); this.mem.px -= v.size; }
    return s;
  }
  // get(), but while a runner's sprite at a new size waits its turn to be baked, the one they
  // had at that frame of the stride (or the nearest frame they have) stands in, a size band
  // off for a frame or two
  held(r, view, fr, k, key, make) {
    const last = (r._pxLast ||= {});
    const stand = () => {
      for (let d = 0; d < 5; d++) for (const g of d ? [fr + d, fr - d] : [fr]) {
        const o = last[view + ((g + 8) % 8)];
        if (o && Math.abs(o.k - k) < k * 0.25) return o;
      }
      return null;
    };
    // the runner followed can't wait, nor (one a frame) a runner big beside the camera with
    // nothing to stand in: the rest take their turn
    let must = r === this.sc.follow || r.isPlayer;
    if (!must && k / this.f > this.sc.art.height * 0.12 && this.big < 1 && !this.cache.has(key) && !stand()) { must = true; this.big++; }
    const s = this.get(key, make, must);
    if (s) { s.k = k; last[view + fr] = s; return s; }
    return stand();
  }
  // put a sprite on the frame with its origin at CSS point (x, y), snapped to whole art pixels;
  // its fine pixels go down when the frame is finished (compose)
  put(ctx, spr, x, y) {
    const a = this.sc.dpr, X = Math.round(x * a) - spr.ox, Y = Math.round(y * a) - spr.oy;
    const L = this.layer, ga = ctx.globalAlpha;
    const m = L ? ctx.getTransform() : null;
    // the fine grid needs the sprite square to the art grid at its own size; a faded runner
    // is worth it only near the camera
    const fine = m && !m.b && !m.c && Math.abs(m.a - a) < 1e-6 && Math.abs(m.d - a) < 1e-6 && Number.isInteger(m.e) && Number.isInteger(m.f) && (ga >= 0.94 || spr.ph >= 16);
    if (!fine) { ctx.drawImage(spr.cv, X / a, Y / a, spr.pw / a, spr.ph / a); return; }
    const cx = X + m.e, cy = Y + m.f, f = this.f, fx = Math.round((x * a + m.e) * f) - spr.ox * f, fy = Math.round((y * a + m.f) * f) - spr.oy * f;
    if (ga >= 0.94) {
      ctx.globalAlpha = 1; // a hint of haze is dropped rather than lose the detail
      ctx.drawImage(spr.cv, X / a, Y / a, spr.pw / a, spr.ph / a);
      ctx.globalAlpha = ga;
      L.add(spr, cx, cy, fx, fy);
      return;
    }
    const under = new Uint32Array(ctx.getImageData(cx, cy, spr.pw, spr.ph).data.buffer);
    ctx.drawImage(spr.cv, X / a, Y / a, spr.pw / a, spr.ph / a);
    L.add(spr, cx, cy, fx, fy, ga, under);
  }
  // the art frame as drawn, before the palette pass: where people still show
  look(img) { this.layer?.look(new Uint32Array(img.data.buffer, img.data.byteOffset, img.width * img.height)); }
  // the finished art frame (ImageData, after the palette pass) is on `out` at A device pixels per
  // art pixel: draw the people's fine pixels over it
  compose(out, img, A) {
    const L = this.layer; if (!L) return;
    const box = L.compose(new Uint32Array(img.data.buffer, img.data.byteOffset, img.width * img.height));
    if (!box) return;
    const f = this.f, FW = L.w * f, FH = L.h * f;
    // two canvases in turn: the one drawn from last frame may still be held by the screen, and
    // writing into it would copy all of it first
    this.ovs ||= [];
    const k = (this.ovk = (this.ovk || 0) ^ 1);
    if (!this.ovs[k] || this.ovs[k].width !== FW || this.ovs[k].height !== FH) {
      const c = document.createElement('canvas'); c.width = FW; c.height = FH;
      this.ovs[k] = c; c.x = c.getContext('2d');
    }
    const ov = this.ovs[k], s = A / f;
    // box by box (people far apart are in boxes of their own): only what they cover is copied,
    // all of them in, then all of them out
    for (const [x0, y0, x1, y1] of L.boxes) {
      // the box's rows copied out (putting part of the whole picture reads all of it)
      const w = x1 - x0, h = y1 - y0, part = new ImageData(w, h), d = new Uint32Array(part.data.buffer);
      for (let y = 0; y < h; y++) d.set(L.buf.subarray((y0 + y) * FW + x0, (y0 + y) * FW + x1), y * w);
      ov.x.putImageData(part, x0, y0); // the whole box, empty cells too
    }
    out.save(); out.setTransform(1, 0, 0, 1, 0, 0); out.imageSmoothingEnabled = false;
    for (const [x0, y0, x1, y1] of L.boxes) out.drawImage(ov, x0, y0, x1 - x0, y1 - y0, x0 * s, y0 * s, (x1 - x0) * s, (y1 - y0) * s);
    out.restore();
    L.clear();
  }

  // The side view: (x, y) the ground below the hip, kpx CSS pixels per metre.
  // o: { phase, intensity, lean, bonk, walk, gloves, baton, jp, down, dip, noBib }
  side(ctx, r, x, y, kpx, o, poseFn) {
    const a = this.sc.dpr, f = this.f, look = r.ath.look, kit = kitFor(r.team);
    const k = band(kpx * a) * f; // fine pixels per metre, in the art grid's size bands
    if (this.tooBig(k / f)) return false;
    const odd = o.down || o.dip || o.jp;
    const fr = frameOf(o.phase);
    const sprint = o.intensity > 1.3 ? 1.45 : o.intensity > 1.08 ? 1.22 : 1;
    const leanB = Math.round(o.lean / 0.07) * 0.07;
    const make = () => {
      const wide = o.down ? 4.2 : 1.8;
      const wc = Math.ceil((k * wide) / f) + 4, hc = Math.ceil((k * 2.4) / f) + 4, ox = Math.ceil(wc / 2), oy = hc - 2;
      // a livelier arm swing with the elbows bent more than the other styles: it reads at this size
      const pose = odd ? poseFn() : computePose(phaseOf(fr), { height: look.height, gait: look.gait, arm: (look.arm || 1) * 1.25, elbow: 0.3, intensity: sprint, lean: leanB, bonk: o.bonk, walk: o.walk });
      return this.sprite(wc, hc, ox, oy, (x, X, Y) => {
        x.translate(X, Y); x.scale(k, -k);
        if (o.down) { x.translate(0, -0.06 * o.down); x.rotate(-o.down * 1.45); } else if (o.dip) x.rotate(-o.dip * 0.95);
        drawRunnerFigure(x, pose, look, kit, { gloves: o.gloves, phase: odd ? o.phase : phaseOf(fr), noBib: k < 14, baton: r.baton, head: 1.12 + Math.max(0, Math.min(0.13, (40 - k) / 150)), px: 1 / k, headband: headband(r, look) });
      }, this.ss(k));
    };
    const id = (r._pk ||= nextId++);
    const spr = odd ? (this.room() ? make() : null) : this.held(r, 's', fr, k, `s${id}|${k}|${fr}|${leanB.toFixed(2)}|${sprint}|${o.bonk ? 1 : 0}${o.walk ? 1 : 0}${o.gloves ? 1 : 0}|${r.baton || ''}`, make);
    if (!spr) return false;
    // a sprite baked at a size band a little off the true size is drawn at its own size
    this.put(ctx, spr, x, y);
    return true;
  }

  // A spectator facing the camera (the camera behind): (x, y) the feet, s CSS pixels per
  // metre. Six frames of clapping, cheering or waving.
  fan(ctx, x, y, s, sp, t, o) {
    const a = this.sc.dpr, f = this.f, k = band(s * a) * f;
    if ((k / f) * sp.h < 6 || this.tooBig(k / f)) return false; // a few pixels: drawn as blocks anyway
    const ph = t * 7 + (sp.seed || 0), fr = (((Math.floor((ph / (Math.PI * 2)) * 6) % 6) + 6) % 6);
    const tf = ((fr + 0.5) / 6 * Math.PI * 2 - (sp.seed || 0)) / 7;
    const key = `f${sp.seed}|${k}|${sp.cheer > 0.4 ? fr : 0}|${o.cold ? 1 : 0}|${sp.umbrella || ''}|${sp.hat || ''}|${sp.coat}`;
    // fans get what baking time the runners leave; meanwhile the last one baked stands in
    let spr = this.cache.has(key) || (!this.waited && this.bt < 0.7) ? this.get(key, () => {
      const wc = Math.ceil((k * 1.5) / f) + 4, hc = Math.ceil((k * (sp.h + 0.6)) / f) + 4, ox = Math.ceil(wc / 2), oy = hc - 2;
      return this.sprite(wc, hc, ox, oy, (x, X, Y) => drawSpectatorFront(x, X, Y, k, sp, tf, o), this.ss(k));
    }) : null;
    const fans = (this.fans ||= new Map()), last = fans.get(sp.seed);
    if (spr) { spr.k = k; if (fans.size > 3000) fans.clear(); fans.set(sp.seed, spr); }
    else if (last && Math.abs(last.k - k) < k * 0.25) spr = last;
    if (!spr) return false;
    this.put(ctx, spr, x, y);
    return true;
  }

  // A fan in a side-view crowd: (x, y) the feet, s CSS pixels per metre; sp and t the fan and
  // the moment of their cheer (sideScenery.js), key names the pair. Near the course they face
  // the camera; far back they are small side-on figures.
  crowd(ctx, x, y, s, sp, t, key) {
    const a = this.sc.dpr, f = this.f, k = band(s * a) * f;
    if ((k / f) * sp.h < 8 || this.tooBig(k / f)) return false;
    const front = sp.h * s >= 20, cold = !!this.sc.cold;
    const ck = `c${key}|${k}|${cold ? 1 : 0}`;
    if (!this.cache.has(ck) && (this.waited || this.bt >= 0.7)) return false; // the runners come first
    const spr = this.get(ck, () => {
      const wc = Math.ceil((k * 1.5) / f) + 4, hc = Math.ceil((k * (sp.h + 0.75)) / f) + 4, ox = Math.ceil(wc / 2), oy = hc - 2;
      return this.sprite(wc, hc, ox, oy, (x, X, Y) => (front ? drawSpectatorFront(x, X, Y, k, sp, t, { cold }) : drawSpectator(x, X, Y, k, sp, t)), this.ss(k));
    });
    if (!spr) return false;
    this.put(ctx, spr, x, y);
    return true;
  }

  // The camera behind: (x, y) the ground between the feet, s CSS pixels per metre.
  back(ctx, r, x, y, s, o) {
    const a = this.sc.dpr, f = this.f, look = r.ath.look, kit = kitFor(r.team);
    const k = band(s * a) * f;
    if (this.tooBig(k / f)) return false;
    const fr = frameOf(r.phase);
    const odd = !!o.hurdle;
    const make = () => {
      const wc = Math.ceil((k * (odd ? 1.5 : 0.95)) / f) + 4, hc = Math.ceil((k * 2.05) / f) + 4, ox = Math.ceil(wc / 2), oy = hc - 2;
      return this.sprite(wc, hc, ox, oy, (x, X, Y) => drawRunnerBack(x, X, Y, k, odd ? r.phase : phaseOf(fr), look, kit, { ...o, head: 1.1, px: 1 / k, headband: headband(r, look) }), this.ss(k));
    };
    const id = (r._pk ||= nextId++);
    const spr = odd ? (this.room() ? make() : null) : this.held(r, 'b', fr, k, `b${id}|${k}|${fr}|${o.turn || 0}|${o.bonk ? 1 : 0}${o.gloves ? 1 : 0}${o.bib ? 1 : 0}|${o.baton || ''}`, make);
    if (!spr) return false;
    this.put(ctx, spr, x, y);
    return true;
  }
}
