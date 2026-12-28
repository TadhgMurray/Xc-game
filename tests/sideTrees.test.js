// Trees and the woods' canopy in the cross country side view, on the title screen and in a
// race. Along every course, with the picture as tall as each screen shows it, every tree in view
// has its foot on the field (they stood in the air past its top edge, over the far tree line or
// the sky, wherever the land in view rose above the camera), and the leaves overhead in the
// woods stay a band along the top edge, clear of the runners (on the title screen they hung
// down over the whole field). Imported by sim.test.js. Only the parts that don't need a canvas.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG, clamp } = await import('../js/util.js');
const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { Scene, basePpm } = await import('../js/render/scene.js');
const { artScale } = await import('../js/render/pixel.js');
const { sideTreeList, groundTop, canopyDepth } = await import('../js/render/sideScenery.js');

// [what, W, H, insetBottom]: the title screen's race (the menu covers the bottom of the
// canvas) on a phone, a sideways phone, a tall phone, a small phone and a laptop; a race
// on a phone and a laptop
const SCREENS = [['title phone', 390, 664, 429], ['title sideways', 664, 390, 256], ['title tall', 430, 932, 430], ['title small', 360, 560, 435], ['title laptop', 1280, 720, 395], ['race phone', 390, 600, 0], ['race laptop', 1280, 640, 0], ['title big', 2560, 1440, 395], ['race big', 2560, 1360, 0]];

function sceneFor(course) {
  const f = makeField(new RNG(5), { divKey: 'colW', nTeams: 4 });
  const race = new Race({ course, divKey: 'colW', distance: raceDistance(course, 'colW'), entrants: f.entrants, teams: f.teams, scoring: scoringFor('college'), seed: 5 });
  const sc = Object.create(Scene.prototype);
  Object.assign(sc, { race, track: race.track, course, theme: course.theme, geom: null, dpr: 1, zoom: 1, frameNo: 0 });
  return sc;
}

// the camera at s, as Scene.frame sets it up once it has settled (the pixel style's scale)
function look(sc, s, W, H, inset) {
  const tr = sc.track, Hv = H - inset;
  Object.assign(sc, { W, H, insetBottom: inset });
  sc.basePpm = basePpm(false, true, W, H, artScale(W));
  sc.ppm = sc.basePpm; sc.dpm = sc.ppm * 0.42;
  sc.camS = s; sc.camElev = tr.elevAt(clamp(s, 0, tr.D));
  const half = W / 2 / sc.ppm, s0 = s - half - 4, s1 = s + half + 4;
  let lo = Infinity, hi = -Infinity;
  for (let x = s0; x <= s1; x += 4) { const e = tr.elevAt(clamp(x, 0, tr.D)); lo = Math.min(lo, e); hi = Math.max(hi, e); }
  sc.ex = clamp((H * 0.42) / ((hi - lo) * sc.ppm + 1), 1.0, 2.6);
  sc.baseY = Hv * 0.84; sc.horizonY = Hv * 0.37;
  sc.farTreeBase = sc.horizonY + Hv * 0.06;
  sc.topDepth = Math.max(10, (sc.baseY - sc.farTreeBase) / sc.dpm);
  sc.frameNo++;
  return [s0, s1];
}

const xc = COURSES.filter((c) => !c.track && !c.indoor);

test('side view: every tree stands on the field, on the title screen and in a race', () => {
  let checked = 0, edge = 0;
  for (const course of xc) {
    const sc = sceneFor(course), D = sc.track.D;
    const trees = course.theme.trees, alt = trees === 'conifer' || trees === 'poplar';
    sc.side = { main: [{}], alt: alt ? [{}] : null, altP: alt ? 0.25 : 0 };
    for (const [what, W, H, inset] of SCREENS) {
      for (let s = 0; s < D; s += 30) {
        const [s0, s1] = look(sc, s, W, H, inset);
        for (const t of sideTreeList(sc, s0, s1)) {
          const x = sc.sx(t.s);
          if (x < 0 || x > W) continue; // (its foot is not in the picture)
          const y = sc.ly(t.s, t.d), top = groundTop(sc, t.s);
          checked++;
          if (y < top + 4) edge++;
          assert.ok(y >= top + 1.5, `${course.id}, ${what}, camera at ${s} m: a tree's foot ${Math.round(top - y)} px above the field's top edge`);
          assert.ok(t.d > sc.track.widthAt(clamp(t.s, 0, D)), `${course.id} ${what} ${s}: a tree brought forward onto the course ${t.d} ${sc.track.widthAt(clamp(t.s, 0, D))} ${t.s}`);
        }
      }
    }
  }
  assert.ok(checked > 50000, `${checked} trees checked`);
  assert.ok(edge > 500, `${edge} trees brought forward to the field's edge`);
});

test('side view: the canopy in the woods is a band along the top, clear of the runners', () => {
  const runs = {};
  for (const course of xc) {
    const sc = sceneFor(course), tr = sc.track;
    if (!tr.sections.some((x) => x.terrain === 'woods')) continue;
    for (const [what, W, H, inset] of SCREENS) {
      const Hv = H - inset;
      sc.side = { canopy: { height: Math.round(H * 0.3) } };
      for (const sec of tr.sections) {
        if (sec.terrain !== 'woods') continue;
        for (let s = sec.start; s < sec.end; s += 10) {
          const [s0, s1] = look(sc, s, W, H, inset);
          const hh = canopyDepth(sc, s0, s1);
          assert.ok(hh <= Hv * 0.3 + 1e-6, `${course.id}, ${what}: the canopy reaches ${Math.round(hh)} px down a ${Hv} px picture`);
          for (let x = s0; x <= s1 && hh > 0; x += 0.5) { // none at all where a head is at the top of the frame
            const w = tr.widthAt(clamp(x, 0, tr.D)), head = sc.ly(x, w) - 2.3 * sc.ppm * sc.depthScale(sc.vd(x, w));
            assert.ok(hh <= head + 4, `${course.id}, ${what}, ${Math.round(x)} m: the canopy hangs ${Math.round(hh - head)} px over a runner's head`);
          }
          (runs[what] ||= []).push(hh / Hv);
        }
      }
    }
  }
  // the effect is still there: on many frames in the woods a real band of leaves shows (fewer on
  // climbs, which put the runners' heads near the top: 24% at Wickham, 73% at Watts), except
  // where the picture is a strip (the title on a sideways or small phone: under 150 px of it
  // above the menu, the runners' heads near its top)
  for (const [what, , H, inset] of SCREENS) {
    if (H - inset < 150) continue;
    const r = runs[what], shown = r.filter((k) => k > 0.1).length / r.length;
    assert.ok(shown > 0.4, `${what}: the canopy shows on ${Math.round(shown * 100)}% of the frames in the woods`);
  }
});

test('side view: a tree stands where it stood all the while the runners go by it', () => {
  let seen = 0;
  for (const id of ['vcp', 'griak', 'newhall']) {
    const sc = sceneFor(/** @type {any} */ (xc.find((c) => c.id === id))), D = sc.track.D, [, W, H, inset] = SCREENS[SCREENS.length - 1];
    sc.side = { main: [{}], alt: null, altP: 0 };
    /** @type {Map<string, number>} */ const was = new Map();
    for (let s = 0; s < D; s += 2) {
      const [s0, s1] = look(sc, s, W, H, inset);
      for (const t of sideTreeList(sc, s0, s1)) { const k = `${t.s}|${t.h}`, d = was.get(k); if (d !== undefined) { seen++; assert.equal(t.d, d, `${id}: moved from ${d} to ${t.d} m with the camera at ${s}`); } was.set(k, t.d); }
    }
  }
  assert.ok(seen > 10000, String(seen));
});
