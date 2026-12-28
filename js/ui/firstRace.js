// Your first race: until you've finished one, the four controls you need come first on a phone's start sheet, and what the race says
// ("Boxed in") names the button that helps.

import { store } from '../util.js';
import { onTouch } from './touch.js';

const KEY = 'harrier.raced';
/** nothing finished yet: no race since this was kept, and nothing in the records book of anyone who raced before it was */
export const firstRace = () => !store.get(KEY) && !anyBefore();
function anyBefore() {
  const r = /** @type {any} */ (store.get('harrier.records'));
  return !!r && typeof r === 'object' && Object.values(r).some((v) => !!v && typeof v === 'object' && Object.keys(v).length > 0);
}
/** a race of your own finished */
export const ranOne = () => { if (!store.get(KEY)) store.set(KEY, 1); };

/** the four you need */
export const firstKeys = () => `<div class="st-sec"><h4>The four you need</h4><div class="keys k first-keys">
    <kbd>+ Push / − Ease</kbd><span>Run harder or easier</span>
    <kbd>◀ ▶</kbd><span>Move over, to get around someone</span>
    <kbd>Surge</kbd><span>A short burst</span>
    <kbd>Auto</kbd><span>Sets the pace for you</span>
  </div></div>`;

/** the button, a controller's and a key's @type {Record<'steer' | 'push' | 'ease' | 'surge' | 'follow', [string, string, string]>} */
const HELP = { steer: ['◀ ▶', 'Stick', '← →'], push: ['+ Push', 'Stick up', '↑'], ease: ['− Ease', 'Stick down', '↓'], surge: ['Surge', 'A', 'Space'], follow: ['Follow', 'X', 'F'] };
/** what to press, after what is said @param {keyof typeof HELP} k */
export function helpWith(k) {
  const pad = globalThis.document?.documentElement.classList.contains('pad');
  return ` <kbd class="help">${HELP[k][onTouch() ? 0 : pad ? 1 : 2]}</kbd>`;
}
