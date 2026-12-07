// Pixel sprites of the runners (and anyone else drawn as a figure) for the pixel style.
// Each runner's look and kit is baked once per frame of the run cycle and size band, using
// the same figures as the other styles (runner.js), so falls, dips, hills and barriers still
// read. Unusual poses (a fall, a dip, a barrier) are baked fresh each frame.

import { computePose, drawRunnerFigure, drawRunnerBack, drawSpectatorFront, kitFor } from './runner.js';
import { bake, band, frameOf, phaseOf } from './pixel.js';

let nextId = 1;

export class PixelPeople {
  constructor(sc) {
    this.sc = sc; this.cache = new Map(); this.t0 = 0; this.n = 0; this.px = 0;
  }
  // called once a frame: sprites are baked within a time budget, so a crowd of new runners
  // coming into view never stalls a frame
  tick() { this.t0 = performance.now(); this.n = 0; }
  room() { return this.n < 4 || performance.now() - this.t0 < 7; }
  // a figure taller than the view (right by the lens) is left to the plain drawing
  tooBig(k) { return k > this.sc.art.height * 0.8; }
  keep(cols) { const q = this.sc.quant; if (q) for (const c of cols) q.keep(c); }
  // bake w x h art pixels; draw(ctx) is in art pixels
  bakeArt(w, h, draw, o = {}) { this.n++; return bake(w, h, draw, { ...o, onColours: (c) => this.keep(c) }); }
  // bake a sprite sized in CSS pixels whose drawing code works in CSS pixels
  bakeCss(w, h, draw, o = {}) {
    const a = this.sc.dpr;
    return this.bakeArt(w * a, h * a, (x) => { x.scale(a, a); draw(x); }, o);
  }
  get(key, make) {
    let s = this.cache.get(key);
    if (s || !this.room()) return s || null;
    // kept to a few thousand sprites and about 16 million pixels
    if (this.cache.size > 5000 || this.px > 16e6) { this.cache.clear(); this.px = 0; }
    s = make(); this.cache.set(key, s); this.px += s.width * s.height;
    return s;
  }
  // put an art-pixel sprite on the frame with its origin (ox, oy) at CSS point (x, y),
  // snapped to whole art pixels
  put(ctx, spr, x, y) {
    const a = this.sc.dpr;
    ctx.drawImage(spr, (Math.round(x * a) - spr.ox) / a, (Math.round(y * a) - spr.oy) / a, spr.width / a, spr.height / a);
  }

  // The side view: (x, y) the ground below the hip, kpx CSS pixels per metre.
  // o: { phase, intensity, lean, bonk, walk, gloves, baton, jp, down, dip, noBib }
  side(ctx, r, x, y, kpx, o, poseFn) {
    const a = this.sc.dpr, look = r.ath.look, kit = kitFor(r.team);
    const k = band(kpx * a);
    if (this.tooBig(k)) return false;
    const odd = o.down || o.dip || o.jp;
    const f = frameOf(o.phase);
    const sprint = o.intensity > 1.3 ? 1.45 : o.intensity > 1.08 ? 1.22 : 1;
    const leanB = Math.round(o.lean / 0.07) * 0.07;
    const make = () => {
      const wide = o.down ? 4.2 : 1.8;
      const w = Math.ceil(k * wide) + 4, h = Math.ceil(k * 2.4) + 4, ox = Math.ceil(w / 2), oy = h - 2;
      const pose = odd ? poseFn() : computePose(phaseOf(f), { height: look.height, gait: look.gait, arm: look.arm, intensity: sprint, lean: leanB, bonk: o.bonk, walk: o.walk });
      const spr = this.bakeArt(w, h, (x) => {
        x.translate(ox, oy); x.scale(k, -k);
        if (o.down) { x.translate(0, -0.06 * o.down); x.rotate(-o.down * 1.45); } else if (o.dip) x.rotate(-o.dip * 0.95);
        drawRunnerFigure(x, pose, look, kit, { gloves: o.gloves, phase: odd ? o.phase : phaseOf(f), noBib: k < 11, baton: r.baton, head: 1.12 });
      }, { ss: k > 30 ? 2 : 3 });
      spr.ox = ox; spr.oy = oy;
      return spr;
    };
    const id = (r._pk ||= nextId++);
    const spr = odd ? (this.room() ? make() : null) : this.get(`s${id}|${k}|${f}|${leanB.toFixed(2)}|${sprint}|${o.bonk ? 1 : 0}${o.walk ? 1 : 0}${o.gloves ? 1 : 0}|${r.baton || ''}`, make);
    if (!spr) return false;
    // a sprite baked at a size band a little off the true size is drawn at its own size
    this.put(ctx, spr, x, y);
    return true;
  }

  // A spectator facing the camera (the camera behind): (x, y) the feet, s CSS pixels per
  // metre. Six frames of clapping, cheering or waving.
  fan(ctx, x, y, s, sp, t, o) {
    const a = this.sc.dpr, k = band(s * a);
    if (k * sp.h < 6 || this.tooBig(k)) return false; // a few pixels: drawn as blocks anyway
    const ph = t * 7 + (sp.seed || 0), f = (((Math.floor((ph / (Math.PI * 2)) * 6) % 6) + 6) % 6);
    const tf = ((f + 0.5) / 6 * Math.PI * 2 - (sp.seed || 0)) / 7;
    const key = `f${sp.seed}|${k}|${sp.cheer > 0.4 ? f : 0}|${o.cold ? 1 : 0}|${sp.umbrella || ''}|${sp.hat || ''}|${sp.coat}`;
    const spr = this.get(key, () => {
      const w = Math.ceil(k * 1.5) + 4, h = Math.ceil(k * (sp.h + 0.6)) + 4, ox = Math.ceil(w / 2), oy = h - 2;
      const c = this.bakeArt(w, h, (x) => drawSpectatorFront(x, ox, oy, k, sp, tf, o), { ss: k > 30 ? 2 : 3 });
      c.ox = ox; c.oy = oy;
      return c;
    });
    if (!spr) return false;
    this.put(ctx, spr, x, y);
    return true;
  }

  // The camera behind: (x, y) the ground between the feet, s CSS pixels per metre.
  back(ctx, r, x, y, s, o) {
    const a = this.sc.dpr, look = r.ath.look, kit = kitFor(r.team);
    const k = band(s * a);
    if (this.tooBig(k)) return false;
    const f = frameOf(r.phase);
    const odd = !!o.hurdle;
    const make = () => {
      const w = Math.ceil(k * (odd ? 1.5 : 0.95)) + 4, h = Math.ceil(k * 2.05) + 4, ox = Math.ceil(w / 2), oy = h - 2;
      const spr = this.bakeArt(w, h, (x) => drawRunnerBack(x, ox, oy, k, odd ? r.phase : phaseOf(f), look, kit, { ...o, head: 1.1 }), { ss: k > 30 ? 2 : 3 });
      spr.ox = ox; spr.oy = oy;
      return spr;
    };
    const id = (r._pk ||= nextId++);
    const spr = odd ? (this.room() ? make() : null) : this.get(`b${id}|${k}|${f}|${o.bonk ? 1 : 0}${o.gloves ? 1 : 0}${o.bib ? 1 : 0}|${o.baton || ''}`, make);
    if (!spr) return false;
    this.put(ctx, spr, x, y);
    return true;
  }
}
