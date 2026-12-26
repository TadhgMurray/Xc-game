// Names other people will see: slurs and the like are turned away. The words are written thirteen letters on, so that
// nobody reading the code has to read them. A name that only holds one by chance is let by (Van Dyke, Nazir, Pornchai):
// those in ANY are looked for inside a word, those in ALONE only as a word of their own.

const ANY = 'avttre avttn snttbg phag shpx jrgonpx tbbx genaal enturnq gbjryurnq ornare juber fyhg chffl ovgpu uvgyre cravf intvan nffubyr qvyqb wvmm'.split(' ');
const ALONE = new Set('fcvp pbba puvax snt sntf encr phz nany gvgf gjng jnax avt xxx nff nefr ergneq fcret qnexl tbyyvjbt xvxr anmv cbea encvfg fuvg cnxv'.split(' '));
const FINE = /scunthorpe/g;
/** @type {Record<string, string>} */ const LOOKS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't' };
/** @param {string} s */
const on = (s) => s.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 84) % 26) + 97));
/** @param {string} s */
const once = (s) => s.replace(/(.)\1+/g, '$1');

/** Fit for everyone to see? @param {unknown} name */
export function okName(name) {
  const s = String(name ?? '').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/[0134578@$!|+]/g, (c) => LOOKS[c] ?? c);
  const words = s.split(/[^a-z]+/).filter(Boolean), all = words.join('').replace(FINE, '');
  if (words.some((w) => ALONE.has(on(w)) || ALONE.has(on(once(w))))) return false;
  const spelled = words.length > 2 && words.every((w) => w.length === 1);
  if (spelled && ALONE.has(on(all))) return false;
  const hay = on(spelled ? all : words.map((w) => w.replace(FINE, '')).join(' ')).replace(/(.)\1{2,}/g, '$1$1'), thin = once(hay);
  return !ANY.some((w) => hay.includes(w) || thin.includes(w));
}
/** A name as it is shown: no marks or odd letters, not too long. @param {unknown} s */
export const shownName = (s) => [...String(s ?? '')].filter((c) => /[\p{L}\p{M}\p{N} .'_-]/u.test(c)).join('').replace(/\s+/g, ' ').trim().slice(0, 24);
