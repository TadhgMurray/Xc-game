// Runs sent runs again, off the server's own thread (server/marks.mjs). One at a time.
import os from 'node:os';
import { parentPort } from 'node:worker_threads';

// races and pages first: on Linux this is for this thread alone (elsewhere it would be the whole server)
if (process.platform === 'linux') try { os.setPriority(0, 15); } catch { /* as it is, then */ }

const mem = new Map(); // (the game's code keeps settings in the browser's storage: here there are none)
globalThis.localStorage ??= { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); } };
const { checkSteps } = await import('../js/game/markCheck.js');
const [{ OWN }, { decodeCourse }, { courseOf }] = await Promise.all([import('../js/data/courses.js'), import('../js/game/ownCode.js'), import('../js/game/ownCourse.js')]);

/** A course somebody made, known by its id for this one check. The run is on this one, whatever the id it came with. */
function made(s, code) {
  const r = decodeCourse(code), c = 'doc' in r ? courseOf(r.doc) : null;
  OWN.get = (id) => (id === c?.id ? c : undefined);
  return c && s.o ? { ...s, o: { ...s.o, c: c.id } } : s;
}

parentPort.on('message', async ({ s, code }) => {
  let out = null;
  try { const g = await checkSteps(code ? made(s, code) : s); for (;;) { const x = g.next(); if (x.done) { out = x.value; break; } } } catch { /* not a run */ }
  parentPort.postMessage(out);
});
