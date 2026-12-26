// The crowd's voices made off the page's thread: started by audio.js, sends them back once, and is done.

import { crowdSamples } from './voices.js';

const V = crowdSamples();
let r = V.next();
while (!r.done) r = V.next();
globalThis.postMessage(r.value, { transfer: r.value.map((s) => s.buffer) });
