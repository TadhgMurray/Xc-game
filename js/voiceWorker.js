// The crowd's voices made off the page's thread: started by audio.js, sends them back once, and is done. With #herd in its address it makes
// what raceReal.js asks for instead (raceHerd.js), one thing after another, till it's let go.

import { crowdSamples } from './voices.js';
import { made } from './raceHerd.js';

if (globalThis.location.hash === '#herd') globalThis.onmessage = (e) => { const x = made(e.data); globalThis.postMessage(x, { transfer: x.map((c) => c.buffer) }); };
else {
  const V = crowdSamples();
  let r = V.next();
  while (!r.done) r = V.next();
  globalThis.postMessage(r.value, { transfer: r.value.map((s) => s.buffer) });
}
