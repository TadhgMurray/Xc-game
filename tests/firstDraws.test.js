// The behind view's shaders are each drawn with once while its trees are still being made (chaseGL.js firstDraws), in every state its first
// picture draws them in. A driver finishes a shader only at its first draw in a state: one left out here would be waited for at the end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

/** @type {any} */ const { serve } = createRequire(import.meta.url)('../tools/pagekit.cjs');
/** @type {any} */ let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* (none here) */ }

test('no shader of the ground, the trees or the ropes is first drawn with once they are made', { skip: !chromium && 'no playwright', timeout: 240000 }, async () => {
  const S = await serve(new URL('..', import.meta.url).pathname), b = await chromium.launch();
  try {
    const p = await b.newPage({ viewport: { width: 640, height: 400 } });
    await p.goto(S.url + 'tests/'); await p.setContent('<canvas id="c" style="display:block;width:640px;height:400px"></canvas>');
    const r = await p.evaluate(async () => {
      const get = (/** @type {string} */ q) => import(/** @type {any} */ (q));
      const [{ COURSES, raceDistance }, { makeField, scoringFor }, { Race }, { RNG }, { Scene }, Li] = await Promise.all(['/js/data/courses.js', '/js/game/fields.js',
        '/js/sim/race.js', '/js/util.js', '/js/render/scene.js', '/js/render/lidar.js'].map(get));
      const id = 'wingate', div = 'colM', course = COURSES.find((/** @type {any} */ c) => c.id === id);
      Li.loadLidar(id); while (Li.lidarPending(id)) await new Promise((k) => { setTimeout(k, 20); });
      const f = makeField(new RNG(3), { divKey: div, nTeams: 4 });
      const race = new Race({ course, divKey: div, distance: raceDistance(course, div), entrants: f.entrants, teams: f.teams, scoring: scoringFor('college'), seed: 9 });
      const s = new Scene(document.getElementById('c'), { noPrewarm: true });
      s.view = 'chase'; s.follow = race.runners[5]; s.setRace(race);
      /** @type {Set<string>} */ const early = new Set(), late = new Set();
      const G = WebGL2RenderingContext.prototype, draw = G.drawElements;
      G.drawElements = function (how, n, type, at) {
        const g = s.chase?.glv ?? s.chase?._gl0, k = g?.gl === this ? ['prog', 'progL', 'progT', 'progB'].find((q) => g[q] === this.getParameter(this.CURRENT_PROGRAM)) : null;
        const on = (/** @type {number} */ q) => (this.getParameter(q) ? 1 : 0);
        if (k) (g.meshes.length ? late : early).add(`${k} ${how === this.LINES ? 'lines' : 'faces'} depth ${on(this.DEPTH_WRITEMASK)} cull ${on(this.CULL_FACE)} blend ${on(this.BLEND)}`);
        draw.call(this, how, n, type, at);
      };
      while (!s.warmUp()) await new Promise((k) => { setTimeout(k, 2); });
      return { early: [...early], late: [...late] };
    });
    assert.ok(r.late.length >= 4, 'the picture was drawn');
    assert.deepEqual(r.late.filter((/** @type {string} */ k) => !r.early.includes(k)), []);
  } finally { await b.close(); S.close?.(); }
});
