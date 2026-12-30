// Small markup helpers shared by the sheets and the race console.

import { esc } from '../util.js';

/** @typedef {[string, string | number | null | undefined]} Fact */

// A row of label-over-value facts, the way the head of a printed results sheet or start list
// sets them out. Empty values are left out.
/** @param {(Fact | null | false | undefined | '' | 0)[]} xs */
export const factsRow = (xs) => `<dl class="facts-row">${xs
  .map((x) => (x && x[1] != null && x[1] !== '' ? `<div><dt>${esc(x[0])}</dt><dd>${esc(String(x[1]))}</dd></div>` : ''))
  .join('')}</dl>`;

// The status lines with a pecking order: a jump to time first (it's gone in a few strides), then a warning, then a call to kick, then a cut coming up (a guillotine race), then the ground
// under you (how a jump went, your team's answer, a small target, hill, barrier), then whatever came first of what changes your running. That one is shown big; the
// rest share a line, and with them always the ones marked sm: who is near, and what you're doing already.
const RANK = [/class="jump tap"/, /class="[^"]*warn/, /class="[^"]*kick/, /class="jump tap/, /class="cut near/, /class="call news/, /class="tgt/, /class="[^"]*(hill|jump|water)/, /^<span(?! class="sm\b)/];
/** @param {string[]} st */
export function statusHtml(st) {
  if (!st.length) return '';
  const k = RANK.map((re) => st.findIndex((x) => re.test(x))).find((i) => i >= 0) ?? -1;
  if (k < 0) return `<div class="more">${st.join('')}</div>`;
  const main = st[k].replace(/^<span( class="([^"]*)")?>/, (_m, _a, c) => `<div class="now ${c ?? ''}">`)
    .replace(/<\/span>$/, '</div>');
  const rest = st.filter((_x, i) => i !== k);
  return main + (rest.length ? `<div class="more">${rest.join('')}</div>` : '');
}
