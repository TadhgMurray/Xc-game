// The crowd's voices and the race's samples made off the page's thread: started by audio.js, raceSounds.js or raceReal.js, sends back what was asked
// for (after a # in its address, the samples by name; with nothing there, the crowd's voices), and is done.

import { crowdSamples } from './voices.js';
import { samplesOf } from './raceSamples.js';
import { made } from './raceHerd.js';

const names = decodeURIComponent(globalThis.location.hash.slice(1));
if (names === 'herd') globalThis.onmessage = (e) => { const x = made(e.data); globalThis.postMessage(x, { transfer: x.map((c) => c.buffer) }); }; // (one after another, till it's let go: raceReal.js)
else if (names) {
  for (const n of names.split(',')) { const x = samplesOf(n); globalThis.postMessage([n, x], { transfer: x.flat().map((c) => c.buffer) }); }
  globalThis.postMessage(null);
} else {
  const V = crowdSamples();
  let r = V.next();
  while (!r.done) r = V.next();
  globalThis.postMessage(r.value, { transfer: r.value.map((s) => s.buffer) });
}
