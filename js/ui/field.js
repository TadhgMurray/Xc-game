// Field events: the page a jump, a throw or a multi is picked on, playing it, and its results. Loaded when it's asked for (ui/quick.js).
import { esc, ordinal, store } from '../util.js';
import { EVENTS, evShort, isMulti, kindOf, HJ, LJ, PV, SP, TJ, WT } from '../data/events.js';
import { markOf, windText } from '../data/marks.js';
import { rulesOf } from '../data/eventRules.js';
import { divOf } from '../sim/eventRatings.js';
import { points } from '../sim/eventPoints.js';
import { fullName } from '../sim/athlete.js';
import { partsOf } from '../sim/meetEvent.js';
import { noteEvent, recordEvent } from '../game/eventBook.js';
import { eventsFor, fieldN, quickMeet } from '../game/fieldMeet.js';
import { say } from '../field/base.js';
import { eventScene, heroHtml, newsHtml, pickNews, resBar, sceneRoom, secHead } from './resultBox.js';
import { bandPage, footBar, lineHtml, nameRow, nameTyped, onPage, pressRow, segButtons, setRow, tableHtml, val } from './pageKit.js';
import { $opt, courseOf, DIVS } from './screenTypes.js';
import { fieldsFor, LEVELS, paintCourseThumbs, placeCard, quickRace, sportTabs, trackInside } from './quick.js';
import { courseLook } from './look.js';
import { freshSeed, playEvent, playMulti, textOf } from './fieldMeet.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').DivKey} DivKey */
/** @typedef {import('./screenTypes.js').Course} Course */
/** @typedef {import('../game/fieldMeet.js').Meet} Meet */
/** @typedef {import('../sim/meetEvent.js').Finished} Finished */
/** @typedef {{ ev: number, track: string, div: DivKey, field: 'dual' | 'inv' | 'champ', level: import('./quick.js').Level, name: string }} State */

const KEY = 'harrier.field';
/** what was picked last, or as the quick race has it @returns {State} */
function saved() {
  const q = store.get('harrier.quick') ?? {}, s = { ...q, ...(store.get(KEY) ?? {}) }, one = (/** @type {unknown} */ v, /** @type {string[]} */ of, /** @type {string} */ or) => (of.includes(String(v)) ? String(v) : or);
  return /** @type {State} */ ({ ev: Number(s.ev) || 15003, track: courseOf(s.track)?.track ? s.track : 'hayward', div: one(s.div, Object.keys(DIVS), 'hsB'), field: one(s.field, ['dual', 'inv', 'champ'], 'inv'), level: one(s.level, LEVELS.map((l) => l.k), 'star'), name: typeof s.name === 'string' && s.name.trim() ? s.name : 'Jordan Reyes' });
}
/** @param {State} st */
function settle(st) {
  const course = /** @type {Course} */ (courseOf(st.track)), indoor = !!course.indoor, evs = eventsFor(st.div, indoor), tier = /** @type {import('./screenTypes.js').Tier} */ (divOf(st.div).tier), all = [...evs.jumps, ...evs.throws, ...evs.multis];
  if (!all.includes(st.ev)) st.ev = all.find((e) => kindOf(e) === kindOf(st.ev)) ?? all[0];
  const fields = fieldsFor(tier, true, course); return { course, indoor, evs, tier, fields, meetName: `${course.name} ${fields.find((f) => f.k === st.field)?.label ?? ''}`.trim() };
}
/** the weight thrown, or what a multi is made of @param {State} st @param {ReturnType<typeof settle>} s */
function about(st, { indoor, tier }) {
  const w = { tier, sex: divOf(st.div).sex, indoor }; if (isMulti(st.ev)) return partsOf({ ev: st.ev, divKey: st.div, indoor, entrants: [], seed: 1 }).map((e) => EVENTS[e]?.name ?? evShort(e)).join(', '); const grams = rulesOf(st.ev, w)?.grams; if (!grams) return '';
  return grams < 1000 ? `The ${grams} g.` : `The ${tier === 'hs' ? `${Math.round((grams / 453.59) * 10) / 10} lb` : `${(grams / 1000).toFixed(grams % 1000 ? 2 : 0).replace(/0$/, '')} kg`}.`;
}

/** the picture behind the sign and what the page lies on, by the event @param {number} ev @returns {import('./pageKit.js').Look} */
function lookOf(ev) {
  if (ev === LJ || ev === TJ) return { k: 'track', scene: 'longjump', ground: 'sand' };
  if (ev === HJ || ev === PV) return { k: 'track', scene: ev === PV ? 'vault' : 'highjump', ground: 'curve' };
  if (kindOf(ev) === 'throw') return { k: 'track', scene: ev === SP || ev === WT ? 'shot' : 'throw', ground: 'grass' };
  return { k: 'track', scene: 'track' };
}
/** The setup page. @param {App} app */
export function fieldPage(app) {
  const st = saved(), name = () => /** @type {HTMLInputElement | null} */ ($opt('#q-name'))?.value.trim() || st.name;
  let row = 'ev', cardOf = '';
  const render = () => {
    const s = settle(st), { course, evs, fields } = s, n = fieldN(s.tier, st.field), more = about(st, s), same = cardOf === st.track && app.pageKey === 'field' && !!$opt('#scr-page.on .q-card');
    const pick = (/** @type {string} */ k, /** @type {string} */ label, /** @type {(readonly [string | number, string])[]} */ opts, /** @type {string | number} */ on, after = '') => setRow(k, label, opts.find(([v]) => v === on)?.[1] ?? '', `<div class="seg" data-k="${k}">${segButtons(opts, on)}</div>${after}`, row);
    cardOf = st.track;
    bandPage(app, {
      look: lookOf(st.ev), crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>', title: 'Track and field', pageCls: 'q-page', screen: 'field', keep: same ? '.q-card' : '',
      foot: footBar(esc(course.name), esc(`${DIVS[st.div].label} ${EVENTS[st.ev]?.name.toLowerCase()}, ${n} in it`), '<button class="btn go" id="q-go">Start</button>'),
      body: `${sportTabs('field')}${same ? '<div class="pl q-card"></div>' : placeCard(course, trackInside(course))}
        <div class="pl q-set">${pick('div', 'Division', Object.entries(DIVS).map(([k, d]) => [k, esc(d.short)]), st.div)}${pick('ev', 'Event', [...evs.jumps, ...evs.throws, ...evs.multis].map((e) => [e, EVENTS[e]?.name ?? '']), st.ev, more && `<p class="q-note">${esc(more)}</p>`)}${
          pick('field', 'Field', fields.map((f) => [f.k, esc(f.label)]), st.field)}${nameRow('Your name', st.name, row)}${pick('level', 'Level', LEVELS.map((l) => [l.k, l.label]), st.level)}</div>`,
    });
    if (!same) paintCourseThumbs();
  };
  const press = (/** @type {HTMLElement} */ b) => {
    if (b.dataset.row) { row = pressRow(b); return; }
    st.name = name();
    if (b.dataset.nav === 'home') return app.home();
    if (b.id === 'q-go') { store.set(KEY, st); return start(app, st); }
    if (b.dataset.pick) {
      void import('./pickCourse.js').then((m) => m.pickCourse(app, { trk: true, sel: st.track, div: st.div, back: 'Track and field', look: lookOf(st.ev), onPick: (id) => { if (id) { st.track = id; store.set(KEY, st); } open(); } }), (e) => app.loadFailed(e));
      return;
    }
    const k = b.closest('[data-k]')?.getAttribute('data-k'), v = b.dataset.v;
    if (!k || !v) return;
    if (k === 'kind') { if (v !== 'field') { store.set(KEY, st); quickRace(app, { kind: v === 'xc' ? 'xc' : 'track' }); } return; }
    Object.assign(st, { [k]: k === 'ev' ? Number(v) : v });
    render();
  };
  const open = () => { render(); onPage({ click: press, input: (t) => { if (t.id === 'q-name') nameTyped(t); } }); };
  open();
}
/** @param {App} app @param {State} st @param {number} [seed] the same field again */
function start(app, st, seed = freshSeed()) {
  const { course, indoor, meetName } = settle(st), meet = quickMeet({ ev: st.ev, divKey: st.div, indoor, field: st.field, level: LEVELS.findIndex((l) => l.k === st.level), name: st.name, seed, meetName }), back = () => fieldPage(app);
  playField(app, meet, course).then((f) => { if (f) fieldResults(app, meet, course, f, { again: () => start(app, st, seed), fresh: () => start(app, st), done: back, label: 'Back to setup' }); else back(); }, (e) => { console.warn('field', e); back(); });
}
/**
 * Play a jump, a throw or a multi as anybody sets it up (a career too): null if they left it.
 * @param {App} app @param {Meet} meet @param {Course} course @param {string} [hour] @returns {Promise<Finished | null>}
 */
export const playField = (app, meet, course, hour) => (isMulti(meet.setup.ev) ? playMulti : playEvent)(app, meet, { course, hour });

// ------------------------------------------------------------------ results
/** @param {Meet} meet @param {Finished} f */
function sheet(meet, f) {
  const { tier, sex } = divOf(f.divKey), kind = kindOf(f.ev), name = (/** @type {number} */ i) => { const e = meet.setup.entrants[i]; return `${esc(fullName(e.ath))} <small class="muted">${esc(e.team.short)}</small>`; }, me = (/** @type {number} */ i) => (i === meet.me ? ' class="me"' : '');
  const mark = (/** @type {import('../sim/meetEvent.js').Row} */ r) => (isMulti(f.ev) ? String(r.mark ?? '–') : say(f.ev, markOf(f.ev, r), tier) || 'No mark'), wind = (/** @type {number | null | undefined} */ w) => (kind === 'jump' && w != null && !f.indoor ? ` <small class="muted">${windText(w)}</small>` : '');
  
  /** @type {(string | [string, string])[]} */
  const cols = ['', 'Athlete', [isMulti(f.ev) ? 'Points' : 'Mark', 'class="r"']]; 
  /** @type {(r: import('../sim/meetEvent.js').Row) => string} */
  let more = () => '';
  if (isMulti(f.ev)) { const evs = partsOf(meet.setup); cols.push(...evs.map((e) => /** @type {[string, string]} */ ([evShort(e), 'class="r"']))); more = (r) => evs.map((e, k) => { const v = r.parts?.[k] && markOf(e, r.parts[k]); return `<td class="r">${v == null ? '–' : `${textOf(e, v, tier)}<br><small class="muted">${points(e, v, sex)}</small>`}</td>`; }).join(''); }
  else if (kind === 'height') { cols.push(['Heights', 'class="opt"']); more = (r) => `<td class="opt">${(r.heights ?? []).map(([h, w]) => `${say(f.ev, h, tier)} <small class="muted">${w.toUpperCase()}</small>`).join(', ')}</td>`; }
  else { const n = Math.max(...f.rows.map((r) => r.tries?.length ?? 0)); for (let k = 0; k < n; k++) cols.push([String(k + 1), 'class="r"']); more = (r) => Array.from({ length: n }, (_, k) => { const t = r.tries?.[k]; let v = ''; if (t) v = t.k === 'o' ? say(f.ev, t.mark ?? 0, tier) + wind(t.wind) : 'F'; return `<td class="r">${v}</td>`; }).join(''); }
  return tableHtml(cols, f.rows.map((r) => `<tr${me(r.i)}><td class="pl">${r.place ?? '–'}</td><td>${name(r.i)}</td><td class="r"><b>${mark(r)}</b>${wind(r.wind)}</td>${more(r)}</tr>`).join(''), 'res fld-res');
}
/**
 * The results, and the books kept.
 * @param {App} app @param {Meet} meet @param {Course} course @param {Finished} f @param {{ again?: () => void, fresh?: () => void, done: () => void, label: string }} o
 */
export function fieldResults(app, meet, course, f, { again, fresh, done, label }) {
  const { meetName } = meet, r = f.rows.find((x) => x.i === meet.me), { tier } = divOf(f.divKey), lead = f.rows[0], v = r && markOf(f.ev, r), text = (/** @type {number | null | undefined} */ x) => { if (x == null) return 'No mark'; return isMulti(f.ev) ? `${x.toLocaleString('en-US')} points` : say(f.ev, x, tier); };
  
  /** @type {import('../game/records.js').Recorded} */
  let R = { lines: [] }; try { R = recordEvent(f, { course, entrants: meet.setup.entrants, me: meet.me, meetName }); } catch (e) { console.warn('records', e); }
  try { if (noteEvent(f, { i: meet.me, id: `${meet.setup.seed}:${f.ev}`, course, meetName })) void import('./profile.js').then((m) => m.autoSync()); } catch (e) { console.warn('profiles', e); }
  const lead2 = r?.place === 1 ? f.rows[1] : lead, other = lead2 && markOf(f.ev, lead2) != null ? `${r?.place === 1 ? 'Ahead of' : 'Won by'} ${fullName(meet.setup.entrants[lead2.i].ath)}, ${text(markOf(f.ev, lead2))}.` : '', place = r?.place ?? null;
  const news = pickNews(R.lines), scene = eventScene(f.ev), wind = r?.wind != null && kindOf(f.ev) === 'jump' && !f.indoor ? `${windText(r.wind)} m/s` : null, at = meetName.includes(course.name) ? '' : `${esc(course.name)}<br>`;
  bandPage(app, { look: { k: 'track', scene }, crumbs: '<button class="btn ghost small" data-nav="done">← Back</button>', title: esc(meetName), head: `<p class="lead">${at}${esc(`${DIVS[/** @type {DivKey} */ (f.divKey)].label} ${EVENTS[Number(f.ev)]?.name.toLowerCase()}, ${f.rows.length} athletes`)}</p>`, screen: 'fieldres', bandStyle: sceneRoom(scene),
    body: `<div class="fld-top">${heroHtml(place ?? '–', place ? ordinal(place).slice(String(place).length) : '', text(v), esc(other), { figs: [['PR', R.best == null ? null : text(R.best)], ['Wind', wind]], pr: R.pb })}${newsHtml([...news.top, ...news.more])}</div>${secHead('Results', sheet(meet, f))}`,
    foot: resBar('', `${again ? '<button class="btn go" data-nav="again">Same field again</button>' : ''}${fresh ? '<button class="btn" data-nav="fresh">New field</button>' : ''}<button class="btn${again ? '' : ' go'}" data-nav="done">${esc(label)}</button>`) });
  onPage({ click: (b) => { const n = b.dataset.nav; if (n === 'again') again?.(); else if (n === 'fresh') fresh?.(); else if (n === 'done') done(); } }); window.scrollTo(0, 0);
}
