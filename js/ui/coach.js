// Coach mode screens: the coach's office (your athletes, their weeks), race day (the plan, then
// watch or simulate), the week's report, and the end of the year (signing day, contracts, new
// runners who want you). The rules are in js/game/coach.js; each athlete is a career.

import { esc, clamp, fmtTime, ordinal } from '../util.js';
import { ATTRS, TACTICS, ovr, fullName, shortName } from '../sim/athlete.js';
import { courseById, eventName, xcDist } from '../data/courses.js';
import { REGIONS } from '../game/schedule.js';
import { REHAB, INJURIES, NIGGLE_WORD, siteName, niggleLevel, worstNiggle } from '../game/training.js';
import * as K from '../game/career.js';
import * as T from '../game/track.js';
import * as R from '../game/recruiting.js';
import * as C from '../game/coach.js';
import { PHILOSOPHY, scholLabel } from '../game/programs.js';
import * as TR from './training.js';
import { rivalsPanel, honoursPanel } from './rivals.js';
import { onPage, ask, q, flashHtml, stars, segButtons, plural, BIG } from './pageKit.js';
import * as CY from './coachYear.js'; // race day, the week's report, the end of the year

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('./pageKit.js').Flash} Flash */
/** @typedef {import('./pageKit.js').Line} Line */
/** @typedef {import('./pageKit.js').Career} Career */
/** @typedef {import('./coachYear.js').Coach} Coach */
/** @typedef {import('./coachYear.js').Ath} Ath */
/** @typedef {import('./coachYear.js').Race} Race */

/** @type {Record<string, { label: string } | undefined>} */
const TACT = TACTICS;
/** @type {Record<string, { label: string }>} */
const PLANS = C.PLANS;
/** @type {Record<string, { label: string }>} */
const PHIL = PHILOSOPHY;
/** @type {Record<string, { label: string } | undefined>} */
const INJ = INJURIES;
/** @type {string[]} */
const NIGGLE = NIGGLE_WORD;
/** @param {string} id */
const course = (id) => /** @type {NonNullable<ReturnType<typeof courseById>>} */ (courseById(id));

export const hasCoach = () => !!C.loadCoach();
/** @type {string | null | undefined} the athlete open in the office */
let sel = null;

/** @param {App} app */
export function coachEntry(app) {
  const g = C.loadCoach();
  if (!g) return create(app);
  route(app, g);
}
/** where the other screens go back to @param {App} app @param {Coach} g @returns {import('./coachYear.js').Nav} */
const nav = (app, g) => ({ route: () => route(app, g), office: (f) => office(app, g, f), prospects: (first) => prospects(app, g, first) });
/** @param {App} app @param {Coach} g */
function route(app, g) {
  if (g.phase === 'yearend') return CY.yearEnd(app, g, nav(app, g));
  if (g.pending) return CY.nextRace(app, g, nav(app, g));
  if (!g.squad.length) return prospects(app, g, true);
  office(app, g);
}
const { save, sgn } = CY;
/** @param {number} pot */
const potStars = (pot) => clamp(Math.round((pot - 70) / 6), 1, 5);
/** @type {Record<string, string | undefined>} */
const ARCH = { balanced: 'All-rounder', grinder: 'Grinder', climber: 'Climber', kicker: 'Kicker', mudder: 'Mudder' };
/** @type {Record<string, string | undefined>} */
const TALENT = { walkon: 'Raw', prospect: 'Promising', phenom: 'Phenom' };

/**
 * @param {string} label @param {number} v @param {number} max @param {boolean} [warn] @param {string} [txt] instead of a percentage
 */
function meter(label, v, max, warn = false, txt) {
  const w = clamp(v / max, 0, 1);
  return `<div class="meter"><span class="label">${label}</span><div class="bar ${warn ? 'warn' : ''}"><i style="width:${w * 100}%"></i>\
</div><div class="v">${txt ?? Math.round(w * 100) + '%'}</div></div>`;
}
/** @param {Coach} g */
function repBar(g) {
  /** @type {number} */
  const cap = C.capacity(g);
  /** @type {number[]} */
  const steps = C.REP_STEPS;
  const next = /** @type {number | undefined} */ (steps[cap - 1]);
  return `<div class="ch-rep"><div class="ch-rep-h"><span class="label">Reputation</span><b class="num">${Math.round(g.rep)}</b></div>\
<div class="ch-repbar"><i style="width:${clamp(g.rep, 0, 100)}%"></i>\
${steps.map((x) => `<b style="left:${x}%" title="${x}: room for one more athlete"></b>`).join('')}</div>
    <p class="muted">${g.squad.length} of ${cap} athlete${cap > 1 ? 's' : ''}${next ? `, one more at ${next}` : ''}.</p></div>`;
}

// ---------------------------------------------------------------- a new coach
/** @param {App} app */
function create(app) {
  const st = { name: 'Coach Morgan', region: 'Northeast' };
  const render = () => app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button></div>
      <h2>Coach</h2>
      <p class="lead">Your own runners, high school to the pros.</p>
    </div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:22px;max-width:760px">
      <div class="form-grid">
        <div class="full"><label class="label" for="k-name">Your name</label><input type="text" id="k-name" value="${esc(st.name)}" maxlength="24"></div>
        <div class="full"><span class="label">Where you coach</span><div class="seg" data-k="region">\
${segButtons(Object.keys(REGIONS).map((r) => [r, r]), st.region)}</div>
          <p class="muted" style="font-size:14px;margin:6px 0 0">${['Northeast', 'Midwest'].includes(st.region)
    ? 'There\'s an indoor season in the winter.' : 'There\'s no indoor season here.'}</p></div>
      </div>
      <div class="panel"><h3>How it works</h3><div class="log">
        <p>You start with one freshman. If you win, more runners come to you, up to four at a time.</p>
        <p>You set their training and their race plans, and in a race you get two calls from the side.</p>
        <p>If they stop trusting you, they stop listening.</p>
      </div></div>
      <div class="btn-row"><button class="btn go" id="k-go" style="font-size:22px;min-height:54px">Meet the runners</button></div>
    </div></div>`, 'coach-create');
  render();
  onPage({
    input: (t) => { if (t.id === 'k-name') st.name = t.value; },
    click: (b) => {
      if (b.dataset.nav === 'home') return app.home();
      if (b.closest('[data-k]') && b.dataset.v) { st.region = b.dataset.v; return render(); }
      if (b.id === 'k-go') {
        const g = C.newCoach({ name: st.name.trim() || 'Coach', region: st.region });
        save(g);
        prospects(app, g, true);
      }
    },
  });
}

// ---------------------------------------------------------------- prospects
/** @type {Record<string, string>} */
const ATTR_LABEL = Object.fromEntries(ATTRS.map((x) => [x.k, x.label]));
/** @param {import('../game/coach.js').Prospect} p */
function prospectCard(p) {
  const words = C.traitWords(p);
  const tags = [TALENT[p.talent] ?? p.talent, ARCH[p.archetype] ?? p.archetype, TACT[p.tactic]?.label ?? ''];
  return `<div class="kc-card">
    <div class="kc-h"><span class="swatch" style="background:${p.colors[0]}"></span><div><b>${esc(p.first)} ${esc(p.last)}</b>\
<small>${esc(p.school)}, ${p.sex === 'F' ? 'Girls' : 'Boys'}, Freshman</small></div>\
<span class="stars" title="Potential">${stars(potStars(p.pot))}</span></div>
    <div class="chips kc-tags">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
    <div class="ratings">${/** @type {const} */ (['end', 'spd', 'hil', 'kck']).map((k) => `<div class="rating"><span>${ATTR_LABEL[k]}</span><span class="bar">\
<i style="width:${Math.round(p.a[k])}%"></i></span><span class="v">${Math.round(p.a[k])}</span></div>`).join('')}</div>
    <p class="muted kc-line">About ${fmtTime(C.prospectFlat5k(p), 0)} for 5K on a flat track today.</p>
    <ul class="kc-traits"><li>${esc(words.follow)}</li><li>${esc(words.body)}</li><li>${esc(words.ambition)}</li></ul>
    <button class="btn go" data-sign="${esc(p.id)}" style="width:100%">Coach ${esc(p.first)}</button>
  </div>`;
}
/** @param {App} app @param {Coach} g @param {boolean} [first] the coach's first runner */
function prospects(app, g, first = false) {
  C.refreshProspects(g);
  save(g);
  const room = g.squad.length < C.capacity(g);
  let lead = room ? 'Pick one, or none.' : 'Your group is full.';
  if (first) lead = 'Pick one.';
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><button class="btn ghost small" data-nav="${first ? 'home' : 'office'}">← ${first ? 'Menu' : 'Back'}</button>\
<span class="tag">Year ${g.year}</span></div>
      <h2>${first ? 'Your first runner' : 'Runners who want you'}</h2>
      <p class="lead">${lead}</p>
    </div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:20px">
      ${room ? `<div class="kc-grid">${g.prospects.map(prospectCard).join('')}</div>` : ''}
      ${first ? '' : '<div class="btn-row"><button class="btn" data-nav="office">Not now</button></div>'}
    </div></div>`, 'coach-prospects');
  onPage({ click: (b) => {
    if (b.dataset.nav === 'home') return app.home();
    if (b.dataset.nav === 'office') return office(app, g);
    if (!b.dataset.sign) return;
    /** @type {Ath | null} */
    const en = C.signProspect(g, b.dataset.sign);
    if (!en) return;
    sel = en.id;
    save(g);
    const nm = fullName(en.c.ath);
    office(app, g, { title: `${nm} joins you`, lines: [{ t: `${nm}, ${en.c.team.name}. ${en.c.coachRest ? 'Starts next season.' : ''}`, k: 'good' }] });
  } });
}

// ---------------------------------------------------------------- the office
/** @type {Record<string, string>} */
const STAGE_LINE = { winter: 'Cross country over', spring: 'Indoors over', done: 'Done for the year' };
/** @param {Career} c */
const startsNext = (c) => c.coachRest === c.season && c.wi === 0;
/** @param {Ath} e */
function athStatus(e) {
  const c = e.c, st = C.stage(c);
  if (startsNext(c)) return 'Starts next season';
  if (st !== 'season') return STAGE_LINE[st];
  const ev = K.weekNow(c);
  let part = 'XC';
  if (c.part === 'track') part = T.isIndoorSeason(c) ? 'Indoor' : 'Track';
  if (c.ath.injury > 0) return `${part}, injured, ${c.ath.injury} wk`;
  return ev.type === 'meet' && !K.meetSkipped(c, ev) ? `${part}, race week` : `${part}, week ${ev.week}`;
}
/** decisions that have to be made before the week can run @param {Ath} e */
function pendingFor(e) {
  const c = e.c, b = c.ath.body ?? {};
  if (C.stage(c) !== 'season') return null;
  if (c.ath.injury > 0 && b.inj && !b.inj.chosen) return 'rehab';
  if (!(c.ath.injury > 0) && b.flare) return 'niggle';
  return null;
}

/** @type {Record<string, string>} */
const REHAB_NOTE = { rest: 'Loses most fitness', cross: 'Keeps fitness, slower' };
const NIGGLE_OPTS = '<div class="dopts three"><button class="plan" data-niggle="rest"><b>Rest</b><span>Fastest, misses races</span></button>\
<button class="plan" data-niggle="cross"><b>Cross-train</b><span>Keeps fitness, slower</span></button>\
<button class="plan" data-niggle="train"><b>Train through it</b><span>Could get hurt</span></button></div></div>';
/** injuries and niggles: the choice, or a note @param {Ath} e */
function bodyCard(e) {
  const c = e.c, a = c.ath, b = a.body ?? {}, nm = shortName(a);
  if (a.injury > 0 && b.inj) {
    const inj = b.inj;
    /** @type {[string, { label: string }][]} */
    const plans = Object.entries(REHAB);
    return `<div class="decide"><span class="label">Injured, ${plural(a.injury, 'week')} to go</span><p>\
<b>${esc(INJ[inj.type]?.label ?? 'Injury')}</b>${inj.site ? `, ${esc(siteName(a, inj.site))}` : ''}</p>
      <div class="dopts three">${plans.map(([k, r]) => `<button class="plan ${inj.chosen && inj.plan === k ? 'on' : ''}" data-rehab="${k}">\
<b>${esc(r.label)}</b><span>${REHAB_NOTE[k] ?? `Fastest, ${esc(K.physioCost(c).text)}`}</span></button>`).join('')}</div></div>`;
  }
  if (b.flare) {
    const s = b.flare.site, L = niggleLevel(b.load[s]), w = NIGGLE[L];
    return `<div class="decide"><span class="label">${esc(nm)}'s ${esc(siteName(a, s))}, ${L} of 5</span>\
<p>${esc(w[0].toUpperCase() + w.slice(1))}.</p>
      ${NIGGLE_OPTS}`;
  }
  const w = worstNiggle(a);
  if (b.mode && b.mode !== 'train' && b.modeSite) {
    return `<p class="selline">${b.mode === 'rest' ? 'Resting' : 'Cross-training'} until the ${esc(siteName(a, b.modeSite))} settles. \
<button class="btn small ghost" data-niggle="train" style="min-height:30px;padding:2px 10px">Back to full training</button></p>`;
  }
  if (w && w.level >= 2) return `<p class="selline out">${esc(nm)}'s ${esc(siteName(a, w.site))} is ${esc(NIGGLE[w.level])}, ${w.level} of 5.</p>`;
  return '';
}

/** between seasons: indoors, outdoors or rest @param {Ath} e */
function winterCard(e) {
  const c = e.c, st = C.stage(c);
  if (st !== 'winter' && st !== 'spring') return '';
  const win = st === 'winter', ind = win && T.canStartIndoor(c);
  let track = ind ? 'Skip indoors' : 'Track season';
  if (!win) track = 'Outdoor season';
  return `<div class="decide"><span class="label">${win ? 'Cross country over' : 'Indoors over'}</span>\
<p>Best event: <b>${esc(eventName(T.eventOutlook(c, c.ath, ind)[0].ev))}</b>.</p>
    <div class="dopts three">${ind ? '<button class="plan" data-season="indoor"><b>Indoor season</b><span>200 m tracks</span></button>' : ''}\
<button class="plan" data-season="track"><b>${track}</b><span>${win ? 'Rest, then spring' : ''}</span></button>\
<button class="plan" data-season="rest"><b>Done for the year</b><span>No more racing until next autumn.</span></button></div></div>`;
}

/** @param {Ath} e */
function eventsCard(e) {
  const c = e.c;
  if (c.part !== 'track' || C.stage(c) !== 'season') return '';
  /** @type {number[]} */
  const mine = T.seasonEvents(c);
  /** @type {{ ev: number, t: number }[]} */
  const all = T.eventOutlook(c, c.ath, T.isIndoorSeason(c));
  return `<div class="kc-events"><span class="label">Events</span><div class="chips">${all.map((o) => {
    const i = mine.indexOf(o.ev);
    return `<button class="chip ${i >= 0 ? 'on' : ''}" data-ev="${o.ev}" title="Trial ${fmtTime(o.t, 2)}">\
${esc(eventName(o.ev))}${i === 0 && mine.length > 1 ? ', main' : ''}</button>`;
  }).join('')}</div></div>`;
}

/** @typedef {import('../game/career.js').Meet} Meet */
/** @param {Meet} meet */
function meetLine(meet) {
  if (meet.track) {
    let kind = 'Dual meet';
    if (meet.champ) kind = '<span class="tag red">Championship</span>';
    else if (meet.big) kind = '<span class="tag">Invitational</span>';
    return `${esc(T.venueCourse(meet).name)}, ${kind}${meet.needs ? ', qualifiers only' : ''}`;
  }
  const cs = course(meet.course);
  return `${esc(cs.name)}, ${esc(cs.place)}, ${meet.nTeams} teams${meet.champ ? ', <span class="tag red">Championship</span>' : ''}`;
}

/** the athlete's name, trust and condition @param {Ath} e */
function athHead(e) {
  const c = e.c, a = c.ath, words = C.traitWords(e);
  const tags = [words.follow, words.body, words.ambition, `${TACT[a.tactic]?.label ?? ''} by nature`];
  return `<div class="kc-ath-h"><div><h3>${esc(fullName(a))}</h3><div class="when">${esc(K.classLabel(c))}, ${esc(c.team.name)}\
${c.tier === 'college' ? `, ${esc(scholLabel(c.schol))}` : ''}</div></div><div class="ovr kc-ovr">${ovr(a.a)}<small>OVR</small></div></div>
    <div class="chips kc-tags">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
    <div class="meters">
      ${meter('Fitness', a.fitness, 1.1)}
      ${meter('Fatigue', a.fatigue, 1.4, a.fatigue > 0.9)}
      ${meter('Morale', a.morale, 1)}
      ${meter('Trust in you', e.trust, 100, e.trust < 35, `${Math.round(e.trust)}`)}
    </div>
    <p class="muted kc-trust">${esc(C.trustWord(e.trust))}. Sticks to a race plan about ${Math.round(C.planChance(e) * 100)}% of the time.</p>`;
}
/** whether they race, and in what @param {Career} c @param {Meet} meet */
function whoRuns(c, meet) {
  const out = K.outThisWeek(c);
  if (meet.track) {
    const en = T.trackEntry(c, meet, { injured: !!out });
    return en.runs ? `Races the ${en.events.map(eventName).join(', then the ')}.` : 'Not racing.';
  }
  const sq = K.squadFor(c, meet, { injured: !!out, why: out ?? 'injured' });
  if (sq.runs) return '';
  return sq.why === 'not-selected' ? 'Not picked.' : 'Out.';
}
/** this week's meet, if there is one @param {Career} c */
function meetCard(c) {
  const ev = K.weekNow(c);
  if (ev.type !== 'meet') return '';
  /** @type {Meet} */
  const meet = ev.meet;
  const raceWeek = !K.meetSkipped(c, ev), skipped = C.isSkipped(c, ev);
  const who = raceWeek ? whoRuns(c, meet) : '';
  let head = skipped ? 'Skipping this meet' : 'Not entered';
  if (raceWeek) head = 'Race week';
  return `<div class="kc-meet ${raceWeek ? '' : 'off'}"><span class="label">${head}</span><h4>${esc(meet.name)}</h4><p>${meetLine(meet)}</p>\
${who ? `<p class="muted">${esc(who)}</p>` : ''}
      ${!meet.needs || skipped ? `<button class="btn small" data-skip="${c.wi}">${skipped ? 'Enter after all' : 'Skip it'}</button>` : ''}</div>`;
}
/** @param {Career} c */
function redshirtLine(c) {
  if (K.canRedshirt(c)) {
    return `<p class="selline">A redshirt year: they train, race only open meets and keep the year of eligibility. \
<button class="btn small ghost" data-rs="1" style="min-height:30px;padding:2px 10px">Ask them to redshirt</button></p>`;
  }
  return c.redshirt ? '<p class="selline">Redshirting this season.</p>' : '';
}
/** @param {Career} c @param {boolean} raceWeek @param {boolean} injured */
function planHtml(c, raceWeek, injured) {
  const wk = K.thisWeek(c), ev = K.weekNow(c), p = K.program(c);
  const collegeCoach = p && K.coachPlanFor(c) ? { why: `Follows ${p.coach}'s plan at ${p.name}: ${PHIL[p.phil].label}.` } : null;
  const meet = K.meetOf(ev);
  const temp = meet && (meet.track ? T.venueCourse(meet) : courseById(meet.course))?.temp;
  return `${injured ? '' : C.themify(c, TR.decisionCard(c, wk))}
    ${redshirtLine(c)}
    ${formLine(c)}
    ${raceWeek && !injured ? TR.warmupCard(c, temp ?? 12) : ''}
    ${TR.planCard(c, wk, { raceWeek, champ: !!meet?.champ, injured, collegeCoach }).replace("Coach's plan</button>", 'Auto plan</button>')}`;
}
/** @param {Career} c */
function formLine(c) {
  const pf = K.projectForm(c);
  return pf ? `<p class="kc-form ${pf.tone}">Race-day form <b>${sgn(pf.f)}</b>, ${esc(pf.label.toLowerCase())}.\
${pf.fat > 1.05 ? ' Too tired.' : ''}</p>` : '';
}
/** the open athlete's card @param {Ath} e */
function athCard(e) {
  const c = e.c, st = C.stage(c), head = athHead(e);
  if (startsNext(c)) return `<div class="week-card">${head}<p class="selline">Starts next season.</p></div>`;
  if (st !== 'season') return `<div class="week-card">${head}${winterCard(e)}${st === 'done' ? `<p class="selline">Done for the year.</p>` : ''}</div>`;
  const ev = K.weekNow(c);
  const raceWeek = ev.type === 'meet' && !K.meetSkipped(c, ev);
  return `<div class="week-card">${head}
    ${meetCard(c)}
    ${eventsCard(e)}
    ${bodyCard(e)}
    ${planHtml(c, raceWeek, c.ath.injury > 0)}
    <p class="muted" id="k-risk" style="font-size:14px;margin:8px 0 0">${riskText(K.weekRisk(c))}</p>
  </div>`;
}
/** @param {{ p: number } | null} risk */
function riskText(risk) {
  if (!risk) return 'Injured.';
  const p = Math.round(risk.p * 1000) / 10;
  return `Injury risk ${p < 0.5 ? 'very low' : `${p}%`}.`;
}

/** @param {Coach} g */
function groupPanel(g) {
  const li = (/** @type {Ath} */ e) => `<li class="${e.id === sel ? 'on' : ''}"><button data-sel="${e.id}"><span class="swatch" \
style="background:${e.c.team.colors[0]}"></span><span class="t"><b>${esc(fullName(e.c.ath))}</b><small>${esc(K.classLabel(e.c))}, \
${esc(athStatus(e))}${pendingFor(e) ? ', <em>needs a decision</em>' : ''}</small></span><span class="kc-tr" title="Trust">\
${Math.round(e.trust)}</span></button></li>`;
  return `<div class="panel"><div class="fc-h"><h3>Your runners</h3></div>${repBar(g)}
    <ul class="kc-group">${g.squad.map(li).join('')}</ul>
    ${g.squad.length < C.capacity(g) ? `<button class="btn dark" data-act="prospects" style="width:100%;margin-top:12px">Room for one more</button>` : ''}
  </div>`;
}

/** @param {import('../game/career.js').MeetResult | undefined} res @param {boolean} sk @param {boolean} dnq */
function resultText(res, sk, dnq) {
  const events = res && 'events' in res ? res.events : [];
  if (events.length) {
    return events.filter((r) => r.place).map((r) => `${ordinal(r.place ?? 0)} ${esc(eventName(r.ev).replace(' m', ''))}`).join('<br>') || 'DNS';
  }
  if (res) return res.place ? `${ordinal(res.place)}, ${fmtTime('time' in res ? res.time : null, 0)}` : 'DNS';
  if (sk) return 'Skipped';
  return dnq ? 'DNQ' : '';
}
/** @param {Ath} e */
function schedPanel(e) {
  const c = e.c;
  let title = 'Schedule';
  if (c.part === 'track') title = T.isIndoorSeason(c) ? 'Indoor schedule' : 'Track schedule';
  const row = (/** @type {import('../game/career.js').SchedEntry} */ x, /** @type {number} */ i) => {
    if (x.type !== 'meet') return '';
    const done = i < c.wi, now = i === c.wi && C.stage(c) === 'season';
    const sk = C.isSkipped(c, x);
    const rs = resultText(c.results[c.season + ':' + x.meet.key], sk, done && K.meetSkipped(c, x));
    const can = !done && (!x.meet.needs || sk);
    let cls = done ? 'done' : '';
    if (now) cls = 'now';
    return `<li class="${cls}"><span class="wk">W${x.week}</span><span class="t">${esc(x.meet.name)}\
<small>${esc(x.meet.track ? T.venueName(x.meet) : course(x.meet.course).name)}${x.meet.needs ? ', qualifiers' : ''}</small></span>\
<span class="rs">${rs}${can && !now ? ` <button class="btn small ghost kc-skip" data-skip="${i}">${sk ? 'Enter' : 'Skip'}</button>` : ''}</span></li>`;
  };
  return `<div class="panel"><h3>${title}</h3><ul class="sched">${c.sched.map(row).join('')}</ul></div>`;
}

/** @param {Race} r */
const raceRow = (r) => `<li><span class="wk">Y${r.y}</span><span class="t">${esc(r.meet)}<small>\
${r.plan ? `${esc(PLANS[r.plan].label)}${r.followed ? '' : ', not followed'}` : 'No plan'}, expected about ${ordinal(r.exp)}</small></span>\
<span class="rs">${ordinal(r.place)} / ${r.of}</span></li>`;
/** @param {{ place: number, label: string }} t */
const trophy = (t) => {
  let cls = t.place >= 3 ? 'b' : '';
  if (t.place === 2) cls = 's';
  return `<span class="trophy ${cls}"><i></i>${esc(t.label)}</span>`;
};
/** PRs, recent races and trophies @param {Ath} e */
function recordsPanel(e) {
  const c = e.c;
  /** @type {[string, { time: number }][]} */
  const prs = Object.entries(c.prs);
  const xc = prs.map(([k, v]) => {
    const [cid, d] = k.split(':');
    return { name: courseById(cid)?.name ?? cid, d: +d, ...v };
  }).sort((x, y) => x.d - y.d || x.time - y.time).slice(0, 6);
  const trk = T.records(c).flatMap((r) => (r.pr ? [{ ev: r.ev, pr: r.pr }] : []));
  const races = e.races.slice(-6).reverse();
  /** @type {{ place: number, label: string }[]} */
  const trophies = c.trophies;
  if (!xc.length && !trk.length && !races.length) return '';
  return `<div class="panel"><h3>Records</h3>
    ${trk.length ? `<p style="margin:0 0 6px">${trk.map((r) => `${esc(eventName(r.ev))} <b class="num">${fmtTime(r.pr.time, 2)}</b>`).join(', ')}</p>` : ''}
    ${xc.length ? `<p style="margin:0 0 6px">${xc.map((p) => `${esc(p.name)} ${esc(xcDist(p.d))} <b class="num">${fmtTime(p.time)}</b>`).join(', ')}</p>` : ''}
    ${races.length ? `<span class="label" style="margin-top:10px">Recent races</span><ul class="sched">${races.map(raceRow).join('')}</ul>` : ''}
    ${trophies.length ? `<div class="chips" style="margin-top:10px">${trophies.slice(-6).map(trophy).join('')}</div>` : ''}
  </div>`;
}

/** college coaches watching a high schooler @param {Ath} e */
function recruitPanel(e) {
  const c = e.c;
  if (c.tier !== 'hs' || c.year < 2) return '';
  const r = R.ensureRecruit(c);
  /** @type {number[]} */
  const interest = Object.values(r.interest);
  const offers = Object.keys(r.offers).length, watching = interest.filter((v) => v >= 20).length;
  /** @type {{ title?: string, text?: string }[]} */
  const latest = r.inbox.slice(0, 2);
  return `<div class="panel"><div class="fc-h"><h3>College coaches</h3><span class="stars" title="Recruit rating">\
${stars(R.recruitStars(R.recruitScore(c)))}</span></div>
    <p style="margin:0">${watching} watching, ${plural(offers, 'offer')}. </p>
    ${latest.length ? `<div class="log" style="margin-top:8px">${latest.map((m) => `<p>${esc(m.title ?? '')}: \
${esc(C.themify(c, m.text ?? ''))}</p>`).join('')}</div>` : ''}</div>`;
}

/** @param {Coach} g */
function alumniPanel(g) {
  const al = g.alumni;
  if (!al.length) return '';
  return `<div class="panel"><h3>Former runners</h3><ul class="sched">${al.slice(-6).reverse().map((x) => `<li><span class="wk">${x.years}y</span>\
<span class="t">${esc(x.name)}<small>${esc(x.why)}${x.best ? `, best: ${esc(x.best)}` : ''}</small></span><span class="rs"></span></li>`).join('')}</ul></div>`;
}
/** what stands between the coach and the week @param {Coach} g @param {Ath[]} act @param {boolean} over */
function runPanel(g, act, over) {
  const blocked = act.filter(pendingFor);
  /** @type {Ath[]} */
  const waiting = g.squad.filter((/** @type {Ath} */ x) => ['winter', 'spring'].includes(C.stage(x.c)));
  const races = racing(act);
  const run = `<button class="btn go" data-act="week" ${BIG} ${act.length && !blocked.length ? '' : 'disabled'}>\
${races ? 'Run the week: race day' : 'Run the week'}</button>`;
  return `<div class="kc-run">
          ${blocked.length ? `<p class="selline out">${blocked.map((x) => `${esc(shortName(x.c.ath))}: \
${pendingFor(x) === 'rehab' ? 'pick a rehab plan' : 'decide about the niggle'}`).join('. ')}.</p>` : ''}
          ${!over && !act.length && waiting.length ? `<p class="selline">${waiting.map((x) => esc(shortName(x.c.ath))).join(' and ')}: choose what's next.</p>` : ''}
          <div class="btn-row">${over ? `<button class="btn go" data-act="year" ${BIG}>End the year</button>` : run}</div>
        </div>`;
}
/** how many race this week @param {Ath[]} act */
const racing = (act) => act.filter((x) => { const ev = K.weekNow(x.c); return ev.type === 'meet' && !K.meetSkipped(x.c, ev); }).length;
/** the open athlete's panels @param {Ath} e */
const athPanels = (e) => `${e.c.coachRest !== e.c.season ? schedPanel(e) : ''}
        ${recruitPanel(e)}
        ${C.stage(e.c) === 'season' ? TR.workoutPanel(e.c) : ''}
        ${recordsPanel(e)}
        ${C.themify(e.c, rivalsPanel(e.c, ''))}
        ${honoursPanel(e.c)}`;

/** @param {App} app @param {Coach} g @param {Flash | null} [flash] */
export function office(app, g, flash) {
  /** @type {Ath[]} */
  const squad = g.squad;
  if (!squad.some((x) => x.id === sel)) sel = squad.at(0)?.id;
  const e = sel ? C.byId(g, sel) : null;
  if (e && C.stage(e.c) === 'season') K.autoPlan(e.c);
  /** @type {Ath[]} */
  const act = C.active(g);
  const over = C.yearOver(g);
  let lead = act.length ? `${racing(act) ? `${racing(act)} racing this week.` : ''}` : 'Nobody in season.';
  if (over) lead = 'Year over.';
  /** @type {{ kind: string, text: string, y: number }[]} */
  const diary = g.log.slice(0, 8);
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button><span class="tag">Year ${g.year}</span>\
<span>${esc(g.region)}, ${plural(squad.length, 'runner')}</span></div>
      <h2>${esc(g.name)}</h2>
      <p class="lead">Reputation ${Math.round(g.rep)}. ${lead}</p>
    </div></div>
    <div class="page"><div class="page-in hub">
      <div style="display:grid;gap:20px;align-content:start">
        ${flash ? flashHtml(flash, ' id="flash" style="border-color:var(--ink)"') : ''}
        ${squad.length > 1 ? `<div class="kc-tabs" role="tablist">${squad.map((x) => `<button role="tab" aria-selected="${x.id === sel}" \
class="${x.id === sel ? 'on' : ''}" data-sel="${x.id}"><b>${esc(shortName(x.c.ath))}</b><small>${esc(athStatus(x))}</small></button>`).join('')}</div>` : ''}
        ${e ? athCard(e) : ''}
        ${runPanel(g, act, over)}
        <div><h3 style="font-size:24px;margin-bottom:8px">Diary</h3><div class="log">${diary.map((l) => `<p class="${l.kind}">${esc(l.text)} \
<span class="muted" style="font-size:13px">Y${l.y}</span></p>`).join('')}</div></div>
      </div>
      <div style="display:grid;gap:20px;align-content:start">
        ${groupPanel(g)}
        ${e ? athPanels(e) : ''}
        ${alumniPanel(g)}
        <div class="btn-row"><button class="btn small ghost" data-act="quit">Stop coaching</button></div>
      </div>
    </div></div>`, 'coach-office');
  if (flash) q('#flash')?.scrollIntoView({ block: 'nearest' });
  officeHandlers(app, g, e);
}
/** @param {App} app @param {Coach} g @param {Ath | null} e */
function officeHandlers(app, g, e) {
  const c = e?.c;
  const rer = () => { save(g); office(app, g); };
  const ctx = c ? TR.careerCtx(c, { autoFn: () => K.autoPlan(c) }) : null;
  const saver = { save: () => save(g) };
  onPage({
    input: (t) => {
      if (t.id !== 'miles' || !c) return;
      c.plan.miles = +t.value;
      c.plan.auto = false;
      const v = q('#mi-v'), r = q('#k-risk');
      if (v) v.textContent = c.plan.miles + ' mi';
      if (r) r.innerHTML = riskText(K.weekRisk(c));
    },
    change: (t) => {
      if (!ctx) return;
      if (t.id === 'miles') rer();
      else if (TR.onChange(ctx, t, saver)) office(app, g);
    },
    click: (b) => {
      if (b.dataset.nav === 'home') return app.home();
      if (b.dataset.sel) { sel = b.dataset.sel; return office(app, g); }
      if (ctx && TR.onClick(app, ctx, b, () => office(app, g), saver)) return;
      if (e && onAthClick(app, g, e, b)) return;
      const act = b.dataset.act;
      if (act === 'prospects') return prospects(app, g);
      if (act === 'week') { C.startWeek(g); save(g); return route(app, g); }
      if (act === 'year') { C.endYear(g); save(g); return CY.yearEnd(app, g, nav(app, g)); }
      if (act === 'quit') {
        const head = '<h3>Stop coaching?</h3>';
        ask(app, `${head}<p>This deletes the save.</p>`, ['Delete', 'Keep coaching'], () => { C.deleteCoach(); app.home(); });
      }
    },
  });
}
/** @param {number[]} cur the events @param {number} ev the one tapped */
function toggleEvent(cur, ev) {
  if (cur.includes(ev)) return cur.length > 1 ? cur.filter((x) => x !== ev) : cur;
  return cur.length < 2 ? [...cur, ev] : [cur[0], ev];
}
/** the open athlete's buttons; true when handled @param {App} app @param {Coach} g @param {Ath} e @param {HTMLElement} b */
function onAthClick(app, g, e, b) {
  const c = e.c, { niggle, rehab, rs, skip, ev, season } = b.dataset;
  if (niggle) {
    if (niggle === 'train' || niggle === 'cross' || niggle === 'rest') K.setNiggleMode(c, niggle);
    if (niggle !== 'train') e.trust = clamp(e.trust + 1, 0, 100);
  } else if (rehab) { if (rehab === 'rest' || rehab === 'cross' || rehab === 'physio') K.setRehab(c, rehab); }
  else if (skip !== undefined) {
    const se = c.sched[+skip]; // a skip button is always on a meet
    C.setSkip(g, e.id, +skip, !(se.type === 'meet' && C.isSkipped(c, se)));
  }
  else if (ev) T.setEvents(c, toggleEvent([...T.seasonEvents(c)], +ev));
  else if (rs) {
    const r = C.askRedshirt(g, e.id);
    save(g);
    office(app, g, r ? { title: 'Redshirt', lines: [{ t: r.t, k: r.ok ? 'good' : 'bad' }] } : null);
    return true;
  } else if (season) {
    if (season === 'indoor') C.startIndoor(g, e.id);
    else if (season === 'track') C.startTrack(g, e.id);
    else C.restYear(g, e.id);
    save(g);
    const lines = [{ t: `${fullName(c.ath)}, ${T.seasonEvents(c).map(eventName).join(' and ')}.`, k: 'good' }];
    office(app, g, season === 'rest' ? null : { title: season === 'indoor' ? 'The indoor season' : 'The track season', lines });
    return true;
  } else return false;
  save(g);
  office(app, g);
  return true;
}
