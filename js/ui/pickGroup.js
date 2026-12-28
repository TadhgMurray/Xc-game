// What a new athlete does and what a new coach coaches: the group first, then the events in it or the other groups beside it. Both are
// parts of the forms in careerCreate.js and manager.js, and know nothing of the rest of them.

import { STARTS, START_KEYS, TYPES, GROUPS, linesOf } from '../game/tfGroups.js';
import { jobOf, groupsOf, partsAt, groupName, groupSub } from '../game/tfCoach.js';

/** @typedef {import('../game/tfGroups.js').StartKey} StartKey */
/** @typedef {import('../game/tfGroups.js').AnyGrp} AnyGrp */
/** @typedef {{ grp: AnyGrp, type: string, evs: number[], sex: 'M' | 'F', state: string, start: StartKey | 'dist', line: number, also: StartKey | null, alsoLine: number }} Pick
 *   grp, type and evs are what the career is made with; the others are what was pressed */

/** @param {string} label @param {string} html */
const row = (label, html) => `<div><span class="label">${label}</span>${html}</div>`;
/** @param {string} attr @param {string | number} v @param {boolean} on @param {string} text */
const chip = (attr, v, on, text) => `<button class="chip ${on ? 'on' : ''}" ${attr}="${v}" aria-pressed="${on}">${text}</button>`;
/** @param {string} attr @param {string} v @param {boolean} on @param {string} b @param {string} sub */
const plan = (attr, v, on, b, sub) => `<button class="plan ${on ? 'on' : ''}" ${attr}="${v}" aria-pressed="${on}"><b>${b}</b><span>${sub}</span></button>`;

// ---------------------------------------------------------------- an athlete
/** The choice before anything is pressed. @type {Omit<Pick, 'sex' | 'state'>} */
export const NO_PICK = { grp: 'dist', type: '', evs: [], start: 'dist', line: 0, also: null, alsoLine: 0 };
/** Those who can go with one: not the same group twice, and a multi has the runs and the jumps in it already. @param {StartKey} k */
const beside = (k) => START_KEYS.filter((x) => STARTS[x].grp !== STARTS[k].grp);
/** @param {Pick} st */
export function groupPicker(st) {
  const k = st.start, tiles = row('Event', `<div class="plan-grid">${plan('data-grp', 'dist', k === 'dist', GROUPS.dist.label, GROUPS.dist.sub)}${START_KEYS.map((x) => plan('data-grp', x, k === x, STARTS[x].label, STARTS[x].sub)).join('')}</div>`);
  if (k === 'dist') return tiles;
  const lines = (/** @type {StartKey} */ x, /** @type {number} */ on, /** @type {string} */ attr) => { const L = linesOf(x, st.sex, st.state); return L.length > 1 ? `<div class="chips">${L.map((l, i) => chip(attr, i, i === on, l.label)).join('')}</div>` : ''; };
  const which = lines(k, st.line, 'data-line'), second = st.also ? lines(st.also, st.alsoLine, 'data-also-line') : '';
  return `${tiles}${which ? row(`Which ${STARTS[k].label.toLowerCase()}`, which) : ''}
    ${row('And also', `<div class="chips">${chip('data-also', '', !st.also, 'Nothing else')}${beside(k).map((x) => chip('data-also', x, st.also === x, STARTS[x].label)).join('')}</div>${second ? `<div style="margin-top:10px">${second}</div>` : ''}`)}`;
}
/** The type of athlete, for a group that has some to choose from (a hurdler is one already). @param {Pick} st */
export function typePicker(st) {
  if (st.start === 'dist' || st.start === 'hur') return '';
  const g = STARTS[st.start].grp;
  return row(`Type of ${GROUPS[g].who}`, `<div class="plan-grid">${Object.entries(TYPES[g]).filter(([k]) => k !== 'hurdler').map(([k, t]) => plan('data-tftype', k, st.type === k, t.label, t.sub)).join('')}</div>`);
}
/** Set the career's own fields from what was pressed (again when the division or the state changes). @param {Pick} st @param {boolean} [type] with the type that suits it */
export function settlePick(st, type = false) {
  if (st.start === 'dist') { Object.assign(st, { ...NO_PICK }); return; }
  const at = (/** @type {StartKey} */ k, /** @type {number} */ i) => { const L = linesOf(k, st.sex, st.state); return L[i] ?? L[0]; };
  const a = at(st.start, st.line), b = st.also ? at(st.also, st.alsoLine) : null;
  st.grp = STARTS[st.start].grp;
  if (type || !st.type) st.type = a.type;
  st.evs = [...a.evs, ...(b?.evs ?? [])].slice(0, 4);
}
/** Take a press; true when it was one of these. @param {Pick} st @param {DOMStringMap} d */
export function pickGroup(st, d) {
  const isKey = (/** @type {string | undefined} */ k) => START_KEYS.includes(/** @type {StartKey} */ (k));
  if (d.grp != null) {
    Object.assign(st, { start: isKey(d.grp) ? d.grp : 'dist', line: 0, also: null, alsoLine: 0 });
    settlePick(st, true);
  } else if (d.line != null) { st.line = Number(d.line); settlePick(st, true); }
  else if (d.also != null) { st.also = isKey(d.also) ? /** @type {StartKey} */ (d.also) : null; st.alsoLine = 0; settlePick(st); }
  else if (d.alsoLine != null) { st.alsoLine = Number(d.alsoLine); settlePick(st); }
  else if (d.tftype) st.type = d.tftype;
  else return false;
  return true;
}
/** The second group as the career keeps it. @param {Pick} st */
export const alsoGrp = (st) => (st.also ? STARTS[st.also].grp : null);

// ---------------------------------------------------------------- a coach
/** @typedef {{ tier: 'hs' | 'college', job?: string }} JobPick job: 'dist' (or none), 'head', or groups joined with + */
/** @param {JobPick} st @returns {AnyGrp[]} */
const has = (st) => (!st.job || st.job === 'dist' ? ['dist'] : groupsOf(st.job));
/** @param {JobPick} st */
export function jobPicker(st) {
  const on = has(st), head = st.job === 'head', P = partsAt(st.tier), main = P.find((p) => p[0] === on[0]) ?? P[0];
  const tiles = P.map((p) => plan('data-job', p.join('+'), !head && p === main, groupName(p), groupSub(p, st.tier))).join('');
  const more = head ? '' : row('And also', `<div class="chips">${P.filter((p) => p !== main).map((p) => chip('data-add', p.join('+'), on.includes(p[0]), groupName(p))).join('')}</div>`);
  return `${row('What you coach', `<div class="plan-grid">${tiles}${plan('data-job', 'head', head, 'Head coach', 'Every group, with assistants')}</div>`)}${more}`;
}
/** @param {JobPick} st @param {DOMStringMap} d */
export function pickJob(st, d) {
  if (d.job) {
    // (a small staff: whoever has a high school's sprinters usually has its jumpers too)
    st.job = d.job === 'spr' && st.tier === 'hs' ? 'spr+jmp+mul' : d.job;
    return true;
  }
  if (d.add == null) return false;
  const now = has(st), p = /** @type {AnyGrp[]} */ (d.add.split('+')), first = now[0];
  const next = now.includes(p[0]) ? now.filter((g) => !p.includes(g)) : [...now, ...p];
  st.job = jobOf(next.length ? next : [first], first);
  return true;
}
/** After a change of level: a high school's jumps and multis go together. @param {JobPick} st */
export function settleJob(st) {
  if (!st.job || st.job === 'dist' || st.job === 'head') return;
  const on = has(st), P = partsAt(st.tier), keep = P.filter((p) => p.some((g) => on.includes(g)));
  st.job = jobOf(keep.flat(), on[0]);
}
