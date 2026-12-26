// The speed report's frames and words (js/ui/speedLog.js, speedReport.js, gpuTimer.js). Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { SpeedLog, LAST } = await import('../js/ui/speedLog.js');
const { GpuTimer } = await import('../js/ui/gpuTimer.js');
const { reportText } = await import('../js/ui/speedReport.js');

/** a view as the log reads one */
const view = () => ({ pp: { n: 0, bt: 0, shown: 0 }, gq: null, chase: { glv: /** @type {any} */ ({ copies: 0, flushes: 0 }) } });
/** @param {InstanceType<typeof SpeedLog>} L @param {number} at @param {ReturnType<typeof view>} v @param {number} [clock] */
const frame = (L, at, v, clock = at / 1000) => { L.start(at, [v]); L.mark(L.sim); L.mark(L.draw); L.note(clock, clock * 5, 2, [v]); L.mark(L.hud); };

test('speed report: the last 600 frames only, each gap the time to the next', () => {
  const L = new SpeedLog(), v = view();
  let t = 1000;
  frame(L, t, v);
  for (let i = 0; i < 700; i++) frame(L, (t += i === 50 ? 400 : i === 690 ? 80 : 16), v);
  const R = L.rows();
  assert.equal(R.length, LAST);
  const g = R.map((k) => L.gap[k]);
  assert.equal(Math.max(...g), 80, 'the hitch of long ago has gone, the late one is there');
  assert.equal(g.filter((x) => x === 16).length, LAST - 1);
  L.dispose();
});

test('speed report: a pause and a tab left are no frames', () => {
  const L = new SpeedLog(), v = view();
  frame(L, 1000, v); frame(L, 1016, v); L.stop();
  frame(L, 2500, v); frame(L, 2516, v); frame(L, 60000, v); frame(L, 60016, v);
  assert.deepEqual(L.rows().map((k) => L.gap[k]), [16, 16, 16]);
  L.dispose();
});

test('speed report: copies and flushes are the frame\'s own, and a view made again starts over', () => {
  const L = new SpeedLog(), v = view(), g = v.chase.glv;
  g.copies = 40; g.flushes = 30; frame(L, 1000, v);
  g.copies = 43; g.flushes = 32; v.pp.n = 7; v.pp.shown = 60; frame(L, 1016, v);
  g.copies = 1; g.flushes = 0; frame(L, 1032, v); frame(L, 1048, v);
  const R = L.rows();
  assert.deepEqual(R.map((k) => L.copies[k]), [0, 3, 0], 'what was copied before the first frame is not its own');
  assert.equal(L.flushes[R[1]], 2); assert.equal(L.made[R[1]], 7); assert.equal(L.people[R[1]], 60);
  L.dispose();
});

test('speed report: the text names the slowest frame, what was in it, and what was not timed', () => {
  const L = new SpeedLog(), v = view();
  let t = 1000;
  for (let i = 0; i < 100; i++) { frame(L, t, v, i); if (i === 60) { L.gc[60] = 1; L.long(t + 5, 70); } t += i === 60 ? 90 : 16; }
  const s = reportText([['Browser', 'Test']], L);
  assert.match(s, /Browser: Test/);
  assert.match(s, /Last 99 frames/);
  assert.match(s, /over 50: 1, over 100: 0/);
  assert.match(s, /slowest frames \(ms\):\n90\.0 {2}at 1:00\.0, 300 m, 2x/);
  assert.match(s.split('slowest frames (ms):\n90.0  at')[1].split('\n')[1], /garbage collection likely/);
  assert.match(s, /GPU, 3D picture +not timed/);
  assert.ok(!/NaN|undefined/.test(s), s);
  L.dispose();
  assert.match(reportText([], new SpeedLog()), /No frames yet/);
});

test('speed report: GPU times go to the frame they were asked in, never waited on, and not after the clock changed pace', () => {
  const was = globalThis.WebGL2RenderingContext;
  class Gl {
    constructor() { this.ready = 0; this.bad = false; this.asked = 0; this.QUERY_RESULT = 1; this.QUERY_RESULT_AVAILABLE = 2; }
    getExtension() { return { TIME_ELAPSED_EXT: 5, GPU_DISJOINT_EXT: 6 }; }
    createQuery() { return { id: 0 }; }
    /** @param {number} _t @param {{ id: number }} q */ beginQuery(_t, q) { q.id = ++this.asked; }
    endQuery() { /* */ }
    getParameter() { return this.bad; }
    /** @param {{ id: number }} q @param {number} p */
    getQueryParameter(q, p) { if (p === 2) return q.id <= this.ready; assert.ok(q.id <= this.ready, 'an answer asked for before it came'); return q.id * 1e6; }
  }
  globalThis.WebGL2RenderingContext = /** @type {any} */ (Gl);
  try {
    const gl = new Gl(), log = { n: 0, gpu3: new Float32Array(601).fill(NaN), gpuP: new Float32Array(601).fill(NaN) }, T = new GpuTimer(log);
    const s = /** @type {any} */ ({ chase: { glv: { gl } } });
    const go = () => { T.begin(s); T.end(); log.n++; };
    go(); go(); go(); gl.ready = 2; go();
    assert.deepEqual([...log.gpu3.slice(0, 3)], [1, 2, NaN]);
    gl.ready = 4; gl.bad = true; go(); gl.bad = false;
    assert.ok(Number.isNaN(log.gpu3[2]) && Number.isNaN(log.gpu3[3]));
    for (let i = 0; i < 20; i++) go(); // (none come back: no more are asked)
    assert.ok(gl.asked <= 4 + 8);
  } finally { globalThis.WebGL2RenderingContext = was; }
});

test('speed report: with one WebGL context asked for, how many frames went that way, and why the rest did not', () => {
  const L = new SpeedLog(), v = /** @type {any} */ (view());
  for (let i = 0; i < 21; i++) { v.oneWay = i < 15 ? 'one' : i < 18 ? 'weather' : 'faded runner'; frame(L, 1000 + i * 16 + (i > 16 ? 9 : 0), v); }
  const s = reportText([], L);
  assert.match(s, /In one WebGL context: 15 of 20 frames\. The usual way: weather 3, faded runner 2\./);
  assert.match(s, /people, one context/); assert.match(s, /people, usual way \(weather\)/);
  L.dispose();
  const M = new SpeedLog(), w = view();
  frame(M, 1000, w); frame(M, 1016, w);
  assert.doesNotMatch(reportText([], M), /WebGL context|usual way/, 'not asked for: nothing said');
  M.dispose();
});

test('speed report: a frame whose palette pass was in the 3D picture\'s context gives no time for it apart', () => {
  let now = 0;
  const gl = () => { const done = new Map(); return Object.assign(Object.create(globalThis.WebGL2RenderingContext?.prototype ?? {}), {
    getExtension: () => ({ TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 }), createQuery: () => ({}), beginQuery: (/** @type {any} */ _, /** @type {any} */ q) => done.set(q, now), endQuery: () => {},
    getParameter: () => false, getQueryParameter: (/** @type {any} */ q, /** @type {number} */ k) => (k === 3 ? true : 5e6 + done.get(q)), QUERY_RESULT_AVAILABLE: 3, QUERY_RESULT: 4 }); };
  const was = globalThis.WebGL2RenderingContext;
  // @ts-expect-error -- only its name is asked of it
  if (!was) globalThis.WebGL2RenderingContext = class {};
  try {
    const log = { n: 0, gpu3: new Float32Array(9).fill(NaN), gpuP: new Float32Array(9).fill(NaN) }, T = new GpuTimer(log);
    const s = /** @type {any} */ ({ chase: { glv: { lost: false, gl: gl() } }, gq: { lost: false, gl: gl() }, oneWay: 'one' });
    T.begin(s); T.end(); log.n = 1; s.oneWay = 'weather'; now = 1;
    T.begin(s); T.end(); log.n = 2; T.begin(s); T.end();
    assert.ok(log.gpu3[0] > 0 && log.gpu3[1] > 0, 'the 3D picture timed in both');
    assert.ok(Number.isNaN(log.gpuP[0]), 'the first palette pass was not on its own');
    assert.ok(log.gpuP[1] > 0);
  } finally { if (!was) delete (/** @type {any} */ (globalThis)).WebGL2RenderingContext; }
});

test('a freeze is told of however long ago in the race it was, with the picture that changed size in it', () => {
  const L = new SpeedLog(), v = { pp: null, gq: null, chase: null, W: 1280, H: 720, insetBottom: 139 };
  let now = 1000;
  /** @param {number} ms @param {number} clock */
  const frame = (ms, clock) => { L.start(now, [v]); L.mark(L.sim); L.mark(L.draw); L.note(clock, clock * 5, 32, [v]); L.mark(L.hud); now += ms; };
  for (let i = 0; i < 5; i++) frame(16, i);
  v.insetBottom = 190; frame(1163, 100);
  for (let i = 0; i < LAST + 50; i++) frame(16, 101 + i);
  frame(47, 900); frame(16, 901);
  const s = reportText([], L), at = s.indexOf('Frames over 60 ms, and 3 times the usual one, in the whole race: 1\n');
  assert.ok(at > 0, s.slice(0, 900));
  assert.match(s.slice(at).split('\n')[1], /^1163\.0 {2}at 1:40\.0, 500 m, 32x: .*picture 1280x581 became 1280x530/);
  assert.equal(L.rows().some((k) => L.gap[k] > 1000), false); // (gone from the last ten seconds by now)
  // on a slow computer a frame of 65 ms is a usual one, and one of 300 isn't
  const slow = new SpeedLog(), M = [65, 70, 60, 66, 300, 64, 65];
  for (let i = 0, t = 1000; i < M.length; t += M[i++]) { slow.start(t, [v]); slow.note(i, i, 32, [v]); }
  assert.deepEqual(slow.freezes.map((z) => z.gap), [300]);
});
