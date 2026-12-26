// The whole minutes a high school runner has got under for 5K, on the team page (game/varsity.js).
import { esc, fmtTime } from '../util.js';
import { minutes, nextMinute } from '../game/varsity.js';
import { classOf } from '../game/career.js';
import { panel } from './pageKit.js';

/** @param {number[]} ms one race's, slowest first */
const said = (ms) => (ms.length < 3 ? ms.join(' and ') : `${ms[0]} to ${ms[ms.length - 1]}`);
/** @param {import('../game/career.js').Career} c */
export function minutesPanel(c) {
  const all = c.tier === 'hs' ? minutes(c) : [], next = nextMinute(c);
  if (!all.length || !next) return '';
  /** @type {{ ms: number[], time: number, year: number }[]} */
  const rows = [];
  for (const x of all) { const r = rows.at(-1); if (r?.time === x.time) r.ms.push(x.m); else rows.push({ ms: [x.m], time: x.time, year: x.year }); }
  return panel('Minutes broken', `<table class="mins">${rows.map((r, i) => `<tr><th scope="row">${i ? '' : '5K, under '}${said(r.ms)}</th><td>${fmtTime(r.time, 0)}</td><td>${esc(classOf(r.year))}</td></tr>`).join('')}</table><p>Next: ${fmtTime(next.m * 60, 0)}, ${Math.max(1, Math.ceil(next.away))} s away.</p>`);
}
