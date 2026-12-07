// Boot, title screen with a live attract-mode race, and simple screen routing.

import { $, $$, esc, RNG, store, clamp } from './util.js';
import { COURSES, raceDistance } from './data/courses.js';
import { Race } from './sim/race.js';
import { Scene } from './render/scene.js';
import { makeField, scoringFor } from './game/fields.js';
import { quickRace, atlas } from './ui/quick.js';
import { careerEntry, hasCareer } from './ui/career.js';
import { managerEntry, hasDynasty } from './ui/manager.js';
import { coachEntry, hasCoach } from './ui/coach.js';
import { recordsPage } from './ui/records.js';
import { multiEntry, joinFromLink } from './ui/lobby.js';
import { whoStrip, onWho, autoSync } from './ui/profile.js';
import { sharedEntry } from './ui/mpCareer.js';
import { hasShared } from './game/mpCareer.js';
import { setCareerOwner } from './game/profiles.js';
import './ui/leagueLive.js'; // league friends at the same meet: race it live
import { openReport, flushReports } from './ui/report.js';
import './ui/look.js'; // pixel runners on the career hub and profile

const app = {
  show(name) {
    for (const s of $$('.screen')) s.classList.toggle('on', s.id === 'scr-' + name);
    if (name !== 'title') attract.stop();
  },
  // Render a page. Re-rendering the same view (same key) keeps the scroll position
  // and keyboard focus, so changing a setting doesn't throw you back to the top.
  page(html, key = null) {
    const p = $('#scr-page');
    const same = key != null && key === this.pageKey && p.classList.contains('on');
    const top = p.scrollTop;
    const fsel = same ? focusSelector(document.activeElement, p) : null;
    p.innerHTML = html;
    this.pageKey = key;
    this.show('page');
    p.scrollTop = same ? top : 0;
    if (fsel) { try { p.querySelector(fsel)?.focus({ preventScroll: true }); } catch { /* selector from odd ids */ } }
  },
  home() { setCareerOwner(null); this.show('title'); renderMenu(); attract.start(); autoSync(); flushReports(); },
  modal(html) {
    const m = $('#modal'); m.innerHTML = `<div class="card" role="dialog" aria-modal="true">${html}</div>`; m.hidden = false;
    m.onclick = (e) => { if (e.target === m) app.closeModal(); };
    return m;
  },
  closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; },
  toast(msg, ms = 2600) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(this._tt); this._tt = setTimeout(() => (t.hidden = true), ms);
  },
};
window.harrier = app;

function focusSelector(el, root) {
  if (!el || el === root || !root.contains(el)) return null;
  if (el.id) return '#' + CSS.escape(el.id);
  for (const at of el.attributes) if (at.name.startsWith('data-')) return `${el.tagName.toLowerCase()}[${at.name}="${CSS.escape(at.value)}"]`;
  return null;
}

function renderMenu() {
  const cont = hasCareer() ? { k: 'career', t: 'Continue career', s: '' } : hasDynasty() ? { k: 'manager', t: 'Continue programme', s: '' } : hasCoach() ? { k: 'coach', t: 'Continue coaching', s: '' } : hasShared() ? { k: 'shared', t: 'Continue shared career', s: '' } : null;
  try { $('#who').innerHTML = whoStrip(); } catch (e) { console.warn('profiles', e); }
  $('#menu').innerHTML = `
    ${cont ? `<button class="bib cont" data-go="${cont.k}"><span class="lbl">${cont.t}</span><span class="sub">${cont.s}</span></button>` : ''}
    <button class="bib" data-go="career"><span class="lbl">Career</span><span class="sub">High school to the pros</span></button>
    <button class="bib" data-go="coach"><span class="lbl">Coach</span><span class="sub">Your own runners</span></button>
    <button class="bib" data-go="manager"><span class="lbl">Team manager</span><span class="sub">Lineups, training, recruiting</span></button>
    <button class="bib" data-go="quick"><span class="lbl">Quick race</span><span class="sub">Any course, any field</span></button>
    <button class="bib" data-go="multi"><span class="lbl">Race friends</span><span class="sub">One screen or online</span></button>
    <button class="bib" data-go="atlas"><span class="lbl">Course atlas</span><span class="sub">${COURSES.length} courses, mapped</span></button>
    <button class="bib" data-go="records"><span class="lbl">Records</span><span class="sub">Top 10s and PBs</span></button>
    <button class="report-link" data-go="report">Report a problem</button>`;
}
$('#menu').addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]'); if (!b) return;
  const go = b.dataset.go;
  if (go === 'quick') quickRace(app);
  if (go === 'atlas') atlas(app);
  if (go === 'multi') multiEntry(app);
  if (go === 'career') careerEntry(app);
  if (go === 'manager') managerEntry(app);
  if (go === 'coach') coachEntry(app);
  if (go === 'records') recordsPage(app);
  if (go === 'shared') sharedEntry(app);
  if (go === 'report') openReport({ screen: 'title', course: attract.race?.course?.id });
});
$('#who').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) onWho(app, b, () => renderMenu()); });

// --- attract mode: a real race, simulated live behind the menu --------------
const attract = {
  raf: 0, scene: null, race: null, t0: 0, idx: Math.floor(Math.random() * COURSES.length),
  start() {
    if (this.raf) return;
    // the first time, once the menu is on screen: getting a race to its first picture takes
    // most of a second on a phone, and the menu needn't wait for it
    if (!this.scene) {
      if (this.later) return;
      this.later = true;
      requestAnimationFrame(() => setTimeout(() => {
        this.later = false;
        if (!$('#scr-title').classList.contains('on')) return; // gone from the title meanwhile
        this.scene = new Scene($('#attract'));
        this.start();
      }, 0));
      return;
    }
    const cv = $('#attract');
    if (!this.scene) this.scene = new Scene(cv);
    // frame the race in the part of the screen the menu panel leaves showing, so nobody is cut
    // off at the waist; the panel's height changes with the screen and with what the menu holds
    const fit = () => { const w = $('.title-wrap'); this.scene.insetBottom = w ? Math.min(window.innerHeight * 0.8, w.getBoundingClientRect().height + 6) : window.innerHeight * 0.3; };
    fit();
    if (!this.ro && window.ResizeObserver && $('.title-wrap')) { this.ro = new ResizeObserver(() => fit()); this.ro.observe($('.title-wrap')); }
    this.fit = fit;
    this.next();
    let last = performance.now();
    const loop = (now) => {
      this.raf = requestAnimationFrame(loop);
      // drawn at 30 frames a second: it's behind the menu, and half the work keeps a phone
      // sitting on the title cool
      if (now - last < 1000 / 30 - 4) return;
      const dt = clamp((now - last) / 1000, 0, 0.1); last = now; // a frame stamped before start() ran is not a step back
      if (this.race) {
        const simDt = dt * 1.5, n = Math.max(1, Math.ceil(simDt / 0.1));
        for (let i = 0; i < n; i++) this.race.step(simDt / n);
        this.scene.timeScale = 1.5;
        this.scene.frame(dt);
        this.fadeOut(dt);
        this.age += dt;
        if (this.age > 24 || this.race.done) this.next();
        const L = this.scene.follow;
        if (L) {
          const c = this.race.course, cap = `${c.name}, ${c.place}|${this.race.track.sectionAt(Math.max(0, L.s)).name}`;
          if (cap !== this.cap) { this.cap = cap; const [a, b] = cap.split('|'); $('#attract-cap').innerHTML = `<span class="cap-c">${esc(a)}</span><span class="cap-s">${esc(b)}</span>`; }
        }
      }
    };
    this.raf = requestAnimationFrame(loop);
    this.onResize = () => { if (!this.scene) return; this.fit?.(); this.scene.resize(); };
    window.addEventListener('resize', this.onResize);
  },
  // a change of course is a cross-fade: the last picture of the old race is held over the
  // new one and fades out over about a second, instead of a hard cut to a new sky
  hold() {
    const cv = this.scene?.cv;
    if (!this.race || !cv?.width) return;
    const c = (this.snap ||= document.createElement('canvas'));
    c.width = cv.width; c.height = cv.height;
    c.getContext('2d').drawImage(cv, 0, 0);
    this.fade = 1;
  },
  fadeOut(dt) {
    if (!(this.fade > 0)) return;
    const cv = this.scene.cv, x = cv.getContext('2d');
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = this.fade * this.fade * (3 - 2 * this.fade);
    x.drawImage(this.snap, 0, 0, cv.width, cv.height); x.restore();
    this.fade -= dt / 1.2;
  },
  next() {
    this.hold();
    const rng = new RNG();
    const course = COURSES[this.idx++ % COURSES.length];
    const divKey = rng.pick(['proM', 'proW', 'colM', 'colW', 'hsB', 'hsG']);
    const tier = divKey.startsWith('pro') ? 'pro' : divKey.startsWith('col') ? 'college' : 'hs';
    const field = makeField(rng, { divKey, nTeams: tier === 'pro' ? 10 : 12 });
    const D = raceDistance(course, divKey);
    const race = new Race({ course, divKey, distance: D, entrants: field.entrants, teams: field.teams, scoring: scoringFor(tier) });
    // jump into the race at an interesting moment: the start of a named hill or a random point
    const hills = race.track.sections.filter((s) => s.start > 300 && s.start < D - 600 && race.track.grade[Math.floor((s.start + s.end) / 2)] > 0.02);
    const target = hills.length && rng.chance(0.7) ? rng.pick(hills).start - 120 : rng.range(250, D * 0.8);
    while (race.order[0].s < target && !race.done) race.step(0.5);
    this.race = race; this.age = 0;
    this.scene.setRace(race);
    const pack = race.order.slice(0, 12);
    this.scene.follow = pack[Math.min(pack.length - 1, rng.int(0, 4))];
    this.scene.zoomTarget = this.scene.zoom = 1;
    this.scene.snapCamera();
  },
  stop() {
    cancelAnimationFrame(this.raf); this.raf = 0;
    if (this.onResize) window.removeEventListener('resize', this.onResize);
  },
};

// hot-reload snapshot of saved games (the host may keep it across reloads)
try {
  const hot = window.claude?.hot;
  if (hot?.snapshot) hot.snapshot(() => ({ career: store.get('harrier.career'), dynasty: store.get('harrier.dynasty'), coach: store.get('harrier.coach'), shared: store.get('harrier.shared'), teams: store.get('harrier.teams'), profiles: store.get('harrier.profiles') }));
  const boot = (data = {}) => {
    if (data.shared && !store.get('harrier.shared')) store.set('harrier.shared', data.shared);
    if (data.profiles && !store.get('harrier.profiles')) store.set('harrier.profiles', data.profiles);
    if (data.teams && !store.get('harrier.teams')) store.set('harrier.teams', data.teams);
    if (data.career && !store.get('harrier.career')) store.set('harrier.career', data.career);
    if (data.dynasty && !store.get('harrier.dynasty')) store.set('harrier.dynasty', data.dynasty);
    if (data.coach && !store.get('harrier.coach')) store.set('harrier.coach', data.coach);
    app.home();
    // a team career invitation: ?team=CODE
    const team = new URLSearchParams(location.search).get('team');
    if (team) import('./ui/teamCareer.js').then((m) => m.teamInvite(app, team)).catch((e) => console.error(e));
    joinFromLink(app); // an invite link: straight into that race
  };
  hot?.ready ? hot.ready(boot) : boot(hot?.data ?? {});
} catch (e) { console.error(e); app.home(); }
