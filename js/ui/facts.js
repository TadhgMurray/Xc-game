// Small markup helpers shared by the sheets and the race console.

import { esc } from '../util.js';

// A row of label-over-value facts, the way the head of a printed results sheet or start list
// sets them out: [[label, value], ...]. Empty values are left out.
export const factsRow = (xs) => `<dl class="facts-row">${xs.filter((x) => x && x[1] != null && x[1] !== '').map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(String(v))}</dd></div>`).join('')}</dl>`;

// The status lines with a pecking order: a warning first, then a call to kick, then the ground
// under you (hill, barrier), then whatever came first. That one is shown big; the rest share a line.
const RANK = [/class="[^"]*warn/, /class="[^"]*kick/, /class="[^"]*(hill|jump|water)/];
export function statusHtml(st) {
  if (!st.length) return '';
  let k = 0;
  for (const re of RANK) { const i = st.findIndex((x) => re.test(x)); if (i >= 0) { k = i; break; } }
  const main = st[k].replace(/^<span( class="([^"]*)")?>/, (m, a, c) => `<div class="now ${c || ''}">`).replace(/<\/span>$/, '</div>');
  const rest = st.filter((x, i) => i !== k);
  return main + (rest.length ? `<div class="more">${rest.join('')}</div>` : '');
}
