// The race view: canvas scene + broadcast HUD + controls for the player,
// coaching calls for the manager, or a plain broadcast to watch.

import { $, $$, esc, clamp, fmtTime, fmtPace, ordinal, rgba, store, effPct } from '../util.js';
import { Scene } from '../render/scene.js';
import { nextStyle } from '../render/pixel.js';
import { drawProfile, drawMap } from '../render/overview.js';
import { shortName, fullName } from '../sim/athlete.js';
import { takeDial, DIP_M } from '../sim/race.js';
import { showResults, distLabel } from './results.js';
import { factsRow, statusHtml } from './facts.js';
import { courseRating, courseParts, conditions, raceDay, dayParts, secText } from '../sim/rating.js';
import { steepleCue, realAt } from '../sim/trackEvents.js';
import { mudCue } from '../sim/mudLines.js';
import { sound } from '../audio.js';
import { forecastLines, forecastShort } from '../sim/weather.js';
import { courseLook } from './look.js';
import { openReport } from './report.js';

const SPEEDS = [1, 2, 4, 8, 16, 32];

// The climb or descent you're on: how steep, and how far to the top or bottom.
function hillAhead(tr, s) {
  if (tr.D < 1 || s > tr.D - 15) return null;
  const e = (x) => tr.elevAt(Math.min(tr.D, Math.max(0, x)));
  const g = (e(s + 25) - e(s - 5)) / 30;
  if (Math.abs(g) < 0.03) return null;
  const up = g > 0;
  let end = s + 25;
  while (end < tr.D && end - s < 2000 && ((e(end + 20) - e(end)) / 20) * (up ? 1 : -1) > 0.012) end += 10;
  const rise = Math.abs(e(end) - e(s)), dist = Math.round((end - s) / 10) * 10;
  const pct = Math.round(Math.abs(g) * 100);
  return { up, text: up ? `Uphill ${pct}%, ${dist} m to the top` : `Downhill ${pct}%, ${dist} m` };
}

export function runRace(app, opts) {
  const { race, mode = 'player', myTeam = null } = opts;
  const root = $('#scr-race');
  const unit = race.course.country === 'USA' ? 'mi' : 'km';
  const P = race.player;
  const mp = opts.multi || null; // several people in the race: on this screen or online (multi.js)
  root.innerHTML = `
    <canvas class="race-cv"></canvas>
    <div class="hud">
      <div class="hud-top">
        <div class="hud-where">
          <div class="c"><b>${esc(race.meetName || race.course.name)}</b>&ensp;${esc(race.div.short)} ${distLabel(race)}</div>
          <div class="s" id="h-sec"></div>
          <div class="n" id="h-next"></div>
          ${race.weather ? '<div class="wx" id="h-wx"></div>' : ''}
        </div>
        <div class="timer"><div class="clock num" id="h-clock">0:00</div>
        <div class="dist"><b id="h-rem"></b><span id="h-remu">${race.course.track ? 'laps to go' : unit + ' to go'}</span></div></div>
        <button class="iconbtn" id="h-view" title="Switch camera (V)">Behind</button>
        <button class="iconbtn" id="h-board" title="Leaderboard">Board</button>
        <button class="iconbtn" id="h-pause" title="Pause (P)">Pause</button>
        ${sound.button()}
      </div>
      <div class="board" id="board">
        <div class="tabs"><button class="on" data-t="ind">${race.relay ? 'Teams' : 'Individuals'}</button>${Object.keys(race.teams).length > 1 && !race.course.track ? '<button data-t="team">Teams</button>' : ''}</div>
        <div class="rows" id="board-rows"></div>
      </div>
      <div class="ticker" id="ticker"></div>
      <div class="console" id="console">
        <div class="pl-place"><b id="c-place">—</b><span id="c-of">of ${race.runners.length}</span></div>
        ${mode === 'player' ? mp?.consoleHtml?.() ?? playerCtrls() : mode === 'coach' ? `<div class="ctrls"><div class="label" style="color:rgba(255,255,255,.75);margin:0">Call from the side: <b id="calls-left"></b></div><div class="team-list" id="team-list"></div></div>` : mode === 'manager' ? `<div class="ctrls"><div class="label" style="color:rgba(255,255,255,.75);margin:0">Your runners</div><div class="team-list" id="team-list"></div></div>` : watchCtrls(race, myTeam)}
        <div class="prof-box">
          <div class="lbl"><span id="c-pace"></span><span class="speed" id="speed">${SPEEDS.map((s) => `<button class="cbtn" data-sp="${s}">${s}×</button>`).join('')}</span></div>
          <canvas class="prof" id="prof"></canvas>
        </div>
        <canvas class="mini" id="mini"></canvas>
      </div>
    </div>`;
  app.show('race');
  const cv = $('.race-cv', root);
  const scene = new Scene(cv);
  scene.setRace(race);
  sound.begin(race);
  // behind is the default; a view you pick yourself is remembered
  const setView = (v, pick = false) => {
    scene.view = v;
    if (pick) store.set('harrier.viewPick', v);
    $('#h-view', root).textContent = v === 'chase' ? 'Side view' : 'Behind';
    $('#h-view', root).classList.toggle('on', v === 'chase');
    mp?.onView?.(v); // split screen: every view
  };
  setView(store.get('harrier.viewPick') === 'side' ? 'side' : 'chase');
  if (mode === 'manager' && myTeam) {
    scene.highlightTeam = myTeam;
    const mine = race.runners.filter((r) => r.teamId === myTeam).sort((a, b) => b.ath.a.end - a.ath.a.end);
    scene.follow = mine[0] || null;
  }
  // coach mode: your athlete is followed and outlined; you can call out a couple of times (opts.coach)
  const coachR = mode === 'coach' ? race.runners.find((r) => r.ath.id === opts.coach?.id) || null : null;
  if (coachR) { scene.follow = coachR; scene.highlightTeam = coachR.teamId; }
  const state = { cam: mode === 'watch' ? 'dir' : null, camT: 0, pickT: 0, spectating: mode === 'watch', speed: opts.speed || (mode === 'player' ? 2 : 4), paused: true, acc: 0, lastEv: 0, raf: 0, ended: false, autoSlowed: false, boardT: 0, tab: 'ind', playerDoneShown: false };
  let lastFrame = performance.now();

  const setSpeed = (s, user = true) => {
    state.speed = s; if (user) state.userSpeedAt = race.t;
    $$('#speed [data-sp]', root).forEach((b) => b.classList.toggle('on', +b.dataset.sp === s));
    scene.zoomTarget = clamp(1.5 / Math.sqrt(s), 0.32, 1);
  };
  setSpeed(state.speed, false);
  scene.zoom = scene.zoomTarget;

  // --- input -------------------------------------------------------------
  const ctrl = P?.ctrl;
  const touch = () => { if (ctrl) ctrl.touched = true; };
  const effortBy = (d) => { if (!ctrl) return; takeDial(race, P); ctrl.effort = clamp(ctrl.effort + d, 0.7, 1.4); };
  const setGfx = (g) => { scene.setGfx(g); mp?.setGfx?.(); $$('[data-gfx]', root).forEach((x) => x.classList.toggle('on', x.dataset.gfx === scene.style)); };
  // steering: hold a direction to drift across the course, let go to hold that line
  const steer = (dir) => { if (!ctrl) return; ctrl.steer = dir; if (!dir && P) P.lt = P.l; };
  // assists: full (pacing arrow, hints, auto-pace), hints (no arrow or auto-pace), or none
  let assist = store.get('harrier.assist') || 'full';
  const applyAssist = () => {
    root.dataset.assist = assist;
    if (ctrl && assist !== 'full') ctrl.auto = false;
  };
  applyAssist();
  let holdTimer = null;
  const hold = (fn) => { fn(); clearInterval(holdTimer); holdTimer = setInterval(fn, 90); };
  const release = () => { clearInterval(holdTimer); holdTimer = null; };
  // in the last few metres the surge button is the dip: lean the chest at the line
  const tryDip = () => { const P = race.player; if (ctrl && P && !P.done && race.D - P.s < DIP_M && P.dipAt == null) ctrl.dip = true; };
  const onKey = (e) => {
    if (mp?.onKey?.(e)) return;
    if (e.repeat && !['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(e.code)) return;
    const down = e.type === 'keydown';
    switch (e.code) {
      case 'ArrowUp': case 'KeyW': if (down) effortBy(0.005); e.preventDefault(); break;
      case 'ArrowDown': case 'KeyS': if (down) effortBy(-0.005); e.preventDefault(); break;
      case 'Space': if (ctrl) { touch(); ctrl.surge = down; if (down) tryDip(); } e.preventDefault(); break;
      case 'KeyD': if (down) tryDip(); break;
      case 'KeyF': if (down && ctrl) { touch(); ctrl.follow = !ctrl.follow; ctrl.auto = false; } break;
      case 'KeyA': if (down && ctrl && assist === 'full') { touch(); ctrl.auto = !ctrl.auto; ctrl.follow = false; } break;
      case 'ArrowLeft': if (down) steer(-1); else if (ctrl?.steer === -1) steer(0); e.preventDefault(); break;
      case 'ArrowRight': if (down) steer(1); else if (ctrl?.steer === 1) steer(0); e.preventDefault(); break;
      case 'KeyP': case 'Escape': if (down) togglePause(); break;
      case 'KeyC': if (down) { cycleCam(1); if (state.spectating) setCam('manual', true); } break;
      case 'KeyV': if (down) setView(scene.view === 'chase' ? 'side' : 'chase', true); break;
      case 'KeyG': if (down) setGfx(nextStyle(scene.style)); break;
      case 'KeyM': if (down) sound.toggle(); break;
      default:
        if (down && /^Digit[1-6]$/.test(e.code)) setSpeed(SPEEDS[+e.code.slice(5) - 1]);
    }
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);

  // assigned, not added: #scr-race outlives each race, so listeners must not pile up
  root.onpointerdown = (e) => {
    if (mp?.pointer?.(e)) return;
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'up') hold(() => effortBy(0.005));
    if (a === 'down') hold(() => effortBy(-0.005));
    if (a === 'surge' && ctrl) { touch(); ctrl.surge = true; tryDip(); b.setPointerCapture?.(e.pointerId); }
    if (a === 'left' || a === 'right') { steer(a === 'left' ? -1 : 1); b.setPointerCapture?.(e.pointerId); }
  };
  const up = (e) => { if (mp?.pointer?.(e)) return; release(); if (ctrl && ctrl.surge && e.type !== 'pointerleave') ctrl.surge = false; if (ctrl?.steer && e.type !== 'pointerleave') steer(0); };
  root.onpointerup = up;
  root.onpointercancel = up;
  root.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.sp) setSpeed(+b.dataset.sp);
    if (b.dataset.act === 'follow' && ctrl) { touch(); ctrl.follow = !ctrl.follow; ctrl.auto = false; }
    if (b.dataset.act === 'auto' && ctrl && assist === 'full') { touch(); ctrl.auto = !ctrl.auto; ctrl.follow = false; }
    if (b.dataset.gfx) setGfx(b.dataset.gfx);
    if (b.dataset.assist) {
      assist = b.dataset.assist; store.set('harrier.assist', assist); applyAssist();
      $$('[data-assist]', root).forEach((x) => x.classList.toggle('on', x === b));
    }
    if (b.dataset.cam) setCam(b.dataset.cam);
    if (b.id === 'h-pause') togglePause();
    if (b.dataset.o2 === 'res') finishNow();
    if (b.id === 'h-view') setView(scene.view === 'chase' ? 'side' : 'chase', true);
    if (b.id === 'h-board') $('#board', root).classList.toggle('hidden-sm');
    if (b.dataset.t) { state.tab = b.dataset.t; $$('.board .tabs button', root).forEach((x) => x.classList.toggle('on', x === b)); state.boardT = 0; }
    if (b.dataset.order) {
      const r = race.runners.find((x) => x.ath.id === b.dataset.rid);
      if (mode === 'coach') opts.coach?.call?.(b.dataset.order); // the coach module decides whether they listen
      else if (r) r.order = { type: b.dataset.order, until: race.t + 75 };
      state.boardT = 0;
    }
    const tr = e.target.closest('.trow');
    if (tr && !b.dataset.order) { scene.follow = race.runners.find((x) => x.ath.id === tr.dataset.rid); if (state.spectating) setCam('manual', true); }
    const fr = e.target.closest('[data-frid]');
    if (fr && state.spectating) { const r = race.runners.find((x) => x.ath.id === fr.dataset.frid); if (r && !r.done) { scene.follow = r; setCam('manual', true); } }
  };
  if (window.innerWidth < 760 || window.innerHeight < 520) $('#board', root).classList.add('hidden-sm');

  function cycleCam(dir) {
    if (dir === 0) { scene.follow = race.order.find((r) => !r.done) || race.order[0]; return; }
    const list = race.order;
    const cur = scene.follow || race.player || list[0];
    const i = list.indexOf(cur);
    scene.follow = list[clamp(i + dir, 0, list.length - 1)];
  }

  // --- spectating ---------------------------------------------------------
  // A director picks who to watch: a fight for places, someone closing on the line, your
  // own team. Or park the camera on the finish line and watch them come in.
  const mineId = myTeam || P?.teamId || null;
  const hasMine = mineId && race.runners.filter((r) => r.teamId === mineId).length > 1;
  function setCam(c, keep = false) {
    if (c === 'next' || c === 'prev') { cycleCam(c === 'prev' ? -1 : 1); c = 'manual'; keep = true; }
    if (c === 'team') {
      const mine = race.order.filter((r) => r.teamId === mineId && !r.done);
      if (mine.length) { const i = mine.indexOf(scene.follow); scene.follow = mine[(i + 1) % mine.length]; }
      keep = true;
    }
    if (c === 'leader') { scene.follow = race.order.find((r) => !r.done) || race.order[0]; keep = true; }
    const wasFinish = state.cam === 'finish';
    state.cam = c; state.camT = race.t; state.pickT = 0;
    if (c === 'finish') {
      if (!wasFinish) state.viewBefore = scene.view;
      if (scene.view === 'chase') setView('side');
      scene.fixedS = race.D - 4;
    } else {
      scene.fixedS = null;
      if (wasFinish && state.viewBefore === 'chase') setView('chase');
    }
    if (c === 'dir' && !keep) directorTick(true);
    $$('[data-cam]', root).forEach((b) => b.classList.toggle('on', b.dataset.cam === c));
    state.boardT = 0;
  }
  function battleGap(r) {
    const i = race.order.indexOf(r), a = race.order[i - 1], b = race.order[i + 1];
    return Math.min(a && !a.done ? a.s - r.s : 99, b && !b.done ? r.s - b.s : 99);
  }
  function directorPick() {
    let best = null, bs = -1e9;
    race.order.forEach((r, i) => {
      if (r.done) return;
      const g = battleGap(r), toGo = race.D - r.s;
      let sc = g < 4 ? (4 - g) * 1.2 : 0;
      sc += toGo < 300 ? 4 : toGo < 800 ? 1.5 : 0;
      if (hasMine && r.teamId === mineId) sc += 2.5;
      if (i < 3) sc += 1.5;
      if (r === scene.follow) sc += 1.5; // don't flick between near-equals
      sc -= toGo / 1500;
      if (sc > bs) { bs = sc; best = r; }
    });
    return best;
  }
  function directorTick(force = false) {
    const f = scene.follow;
    const finished = f && f.done && race.t - f.time > 2.5; // let them cross the line first
    if (!force && f && !finished && race.t - state.camT < 14 * Math.max(1, state.speed / 2)) return;
    const pick = directorPick();
    if (pick && pick !== f) { scene.follow = pick; state.camT = race.t; }
  }
  function camReason(r) {
    if (!r) return '';
    if (state.cam === 'finish') return r.done ? 'Finish line' : `Finish line. Next in: <b>${esc(shortName(r.ath))}</b>, ${Math.round(race.D - r.s)} m out`;
    const place = r.done ? r.place : r.curPlace, g = battleGap(r), toGo = race.D - r.s;
    const why = r.done ? `finished ${ordinal(r.place)}, ${fmtTime(r.time)}`
      : g < 3 ? `fighting for ${ordinal(place)}` : toGo < 300 ? `${ordinal(place)}, closing on the line` : place === 1 ? 'leading' : ordinal(place);
    const tag = state.cam === 'dir' ? 'Director' : state.cam === 'team' ? 'Your team' : state.cam === 'leader' ? 'Leader' : 'Following';
    return `<span class="tag">${tag}</span> <b>${esc(shortName(r.ath))}</b> <small>${esc(r.team?.short || '')}</small>, ${why}`;
  }
  function spectateHud() {
    const now = $('#w-now', root), feed = $('#w-feed', root), tm = $('#w-teams', root);
    if (state.cam === 'finish') {
      const next = race.order.find((r) => !r.done);
      if (next) scene.follow = next;
    }
    if (now) now.innerHTML = camReason(scene.follow);
    if (feed) {
      const last = race.finishers.slice(-4).reverse();
      const W0 = race.finishers[0];
      feed.innerHTML = last.length ? last.map((r) => `<div class="fr ${r.isPlayer ? 'me' : hasMine && r.teamId === mineId ? 'mine' : ''}"><span class="p">${r.place}</span><span class="sw" style="background:${r.team?.colors[0] || '#888'}"></span><span class="nm">${esc(shortName(r.ath))} <small>${esc(r.team?.short || '')}</small></span><span class="t">${r === W0 ? fmtTime(r.time) : '+' + fmtTime(r.time - W0.time)}</span></div>`).join('')
        : `<div class="fr gap">No finishers yet</div>`;
    }
    if (tm) {
      const sc = race.course.track ? [] : race.teamScores(true);
      const live = race.order.filter((r) => !r.done).length;
      const k = sc.findIndex((x) => x.teamId === mineId);
      tm.innerHTML = sc.slice(0, 3).map((x, i) => `<span class="${x.teamId === mineId ? 'me' : ''}"><b>${i + 1}</b> ${esc(race.teams[x.teamId].short)} ${x.score}</span>`).join('')
        + (k > 2 ? `<span class="me"><b>${k + 1}</b> ${esc(race.teams[mineId].short)} ${sc[k].score}</span>` : '')
        + `<span class="muted">${race.finishers.length} in, ${live} out</span>`;
    }
  }
  function spectate() {
    // swap the effort controls for the spectator console
    mp?.spectate?.();
    state.spectating = true;
    const c = $('.console .ctrls', root);
    if (c) c.outerHTML = watchCtrls(race, myTeam || P?.teamId);
    setSpeed(4);
    setView('side'); // watching reads better from the side; the next race starts behind again
    setCam('dir');
  }
  if (mode === 'watch') queueMicrotask(() => { setView('side'); setCam('dir'); });

  // --- overlays ----------------------------------------------------------
  function overlay(html) {
    let ov = $('.overlay', root);
    if (!ov) { ov = document.createElement('div'); ov.className = 'overlay'; root.appendChild(ov); }
    ov.innerHTML = html; return ov;
  }
  const closeOverlay = () => $('.overlay', root)?.remove();
  function togglePause() {
    if (state.ended || state.countdown) return;
    if ($('.overlay [data-o=go]', root)) return; // the start sheet is up: To the line starts the race
    if (mp?.menu) { mp.menu(); return; } // online: the race can't stop for one person
    state.paused = !state.paused;
    $('#h-pause', root).textContent = state.paused ? 'Play' : 'Pause';
    if (state.paused) {
      const ov = overlay(`<div class="card sheetc"><div class="st-head"><h3>Paused</h3>${factsRow([['Clock', fmtTime(race.t, 0)], ['Race', `${race.div.short} ${distLabel(race)}`], ['Where', race.course.name]])}</div>
        <div class="st-body">${mode === 'player' ? `<div class="st-sec"><h4>Controls</h4>${mp?.keysHtml?.() || keysHelp()}</div>` : ''}<div class="st-sec"><h4>Settings</h4>${gfxPicker(scene.style)}${sound.panel()}</div></div>
        <div class="st-foot"><button class="btn go" data-o="resume">Resume</button><button class="btn" data-o="sim">Sim to finish</button><button class="btn ghost" data-o="quit">Leave race</button><button class="report-link" data-o="report">Report a problem</button></div></div>`);
      ov.onclick = (e) => {
        const o = e.target.closest('[data-o]')?.dataset.o; if (!o) return;
        if (o === 'resume') togglePause();
        if (o === 'report') openReport({ screen: 'race', mode, course: race.course.id, div: race.div.short, t: Math.round(race.t), view: scene.view, style: scene.style });
        if (o === 'sim') { closeOverlay(); finishNow(); }
        if (o === 'quit') { cleanup(); autoRest(race); opts.onQuit ? opts.onQuit() : app.home(); }
      };
    } else closeOverlay();
  }

  function startSequence() {
    // the start sheet: the race in a header strip, what to know on the left, how to run it on the right
    const brief = mode === 'player' && race.cfg.raceDay ? briefing(race) : mode === 'player' && race.watch && race.player ? watchBrief(race) : '';
    const how = mode === 'player' ? `<div class="st-sec"><h4>Controls</h4>${mp?.keysHtml?.() || keysHelp()}</div>` : mode === 'manager' ? '<div class="st-sec"><h4>Your runners</h4><p style="margin:0 0 8px">Tap a name to follow them. You can tell a runner to <b>Push</b> for 75 s, or to <b>Settle</b>.</p></div>' : mode === 'coach' ? `<div class="st-sec"><h4>From the side</h4><p style="margin:0 0 8px">${esc(opts.coach?.intro || '')}</p></div>` : '';
    const intro = overlay(`<div class="card sheetc">
      <div class="st-head" style="${courseLook(race.course)}"><h3>${esc(race.course.name)}</h3>
        ${factsRow([['Where', race.course.place], ['Race', `${race.div.label}, ${distLabel(race)}`], ['Starters', race.runners.length], ['Weather', race.forecast ? forecastShort(race.forecast) : `${race.course.temp}°C, ${race.course.weather}`]])}</div>
      <div class="st-body">
        <div>${brief}${race.forecast || courseNote(race) ? `<div class="st-sec"><h4>Course</h4>${race.forecast ? forecastBlock(race) : ''}${courseNote(race)}</div>` : ''}</div>
        <div>${how}<div class="st-sec"><h4>Settings</h4>${mode === 'player' ? assistPicker(assist) : ''}${gfxPicker(scene.style)}${sound.panel()}</div></div>
      </div>
      <div class="st-foot"><button class="btn go" data-o="go">To the line</button>${mode !== 'player' ? '<button class="btn" data-o="sim">Sim result</button>' : ''}</div></div>`);
    intro.onclick = (e) => {
      const o = e.target.closest('[data-o]')?.dataset.o; if (!o) return;
      if (o === 'sim') { closeOverlay(); finishNow(); return; }
      if (mp?.onGo?.()) return; // online guests: the host starts the race
      state.countdown = 3;
      const ov = overlay(`<div class="countdown">3</div>`); ov.style.background = 'transparent';
      const t = setInterval(() => {
        state.countdown--;
        const cd = $('.countdown', root);
        if (!cd) { clearInterval(t); state.countdown = 0; return; } // the race was ended under the countdown
        if (state.countdown <= 0) { clearInterval(t); closeOverlay(); state.countdown = 0; state.paused = false; const hp = $('#h-pause', root); if (hp) hp.textContent = 'Pause'; }
        else cd.textContent = state.countdown;
      }, 650);
    };
  }

  function finishNow() {
    if (mp?.canFinish && !mp.canFinish()) return;
    state.paused = true;
    autoRest(race);
    race.simulateToEnd(0.25);
    end();
  }
  function end() {
    if (state.ended) return;
    state.ended = true;
    cleanup();
    mp?.ended?.();
    showResults(app, race, { mode, myTeam, focusId: coachR?.ath.id, onContinue: opts.onDone, continueLabel: opts.continueLabel });
  }
  function cleanup() {
    cancelAnimationFrame(state.raf);
    sound.end();
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKey);
    window.removeEventListener('resize', onResize);
    root.onpointerdown = root.onpointerup = root.onpointercancel = root.onclick = null;
    release();
    mp?.cleanup?.();
  }
  const onResize = () => { scene.resize(); mp?.resize?.(); };
  window.addEventListener('resize', onResize);

  // --- HUD updates -------------------------------------------------------
  const el = {
    sec: $('#h-sec', root), next: $('#h-next', root), clock: $('#h-clock', root), rem: $('#h-rem', root),
    place: $('#c-place', root), pace: $('#c-pace', root), rows: $('#board-rows', root), tick: $('#ticker', root),
    prof: $('#prof', root), mini: $('#mini', root), console: $('#console', root), wx: $('#h-wx', root),
  };
  // the weather chip under the section name: flashes when the weather changes
  function wxChip() {
    const c = race.weather.chip();
    if (c.text === state.wxText) return;
    const sky = (t) => (t || '').split(' · ')[0];
    const changed = state.wxText != null && sky(c.text) !== sky(state.wxText);
    state.wxText = c.text;
    el.wx.textContent = c.text.replace(/ · /g, ', ');
    el.wx.className = `wx${c.wet ? ' wet' : ''}${c.cold ? ' cold' : ''}`;
    if (changed) { el.wx.classList.remove('flash'); void el.wx.offsetWidth; el.wx.classList.add('flash'); }
  }
  function hud(dt) {
    const focus = scene.follow || P || race.order[0];
    const s = clamp(focus.s, 0, race.D);
    const sec = race.track.sectionAt(s);
    const fin = focus.done ? (focus.isPlayer ? 'Finished' : `${shortName(focus.ath)} finished ${ordinal(focus.place)}`) : null;
    if (race.course.track) {
      // laps, not sections: "Lap 3 of 4", the last lap's split, the bell
      const N = race.splitAt.length, done = race.splitAt.filter((x) => x <= s + 0.01).length, left = N - done;
      el.sec.textContent = focus.done ? 'Finished' : left <= 1 ? 'Bell lap' : `Lap ${done + 1} of ${N}`;
      const sp = focus.splits, last = sp.length ? sp[sp.length - 1] - (sp.length > 1 ? sp[sp.length - 2] : 0) : null;
      const part = sp.length === 1 && race.splitAt[0] < (race.course.lap || 400) - 1 ? `first ${Math.round(realAt(race, race.splitAt[0]))} m` : 'last lap';
      el.next.textContent = fin || `${sec.name}${last != null ? `, ${part} ${last.toFixed(1)}` : ''}`;
      el.rem.textContent = focus.done ? '0' : String(left);
      // relays: the leg, who has the baton and the team's splits
      const rh = race.relayHud?.(focus);
      if (rh) { el.sec.textContent = rh.sec; el.next.textContent = rh.next; }
    } else {
      el.sec.textContent = sec.name;
      const nx = race.track.nextSection(s);
      el.next.textContent = fin || (nx ? `Next: ${nx.name} in ${Math.round(nx.start - s)} m` : `Finish in ${Math.round(race.D - s)} m`);
      el.rem.textContent = ((race.D - s) / (unit === 'mi' ? 1609.344 : 1000)).toFixed(2);
    }
    el.clock.textContent = fmtTime(race.t, 0);
    const pf = state.spectating && P ? P : focus; // once you're home, the big number is yours
    el.place.textContent = pf.done ? pf.place : pf.curPlace;
    const pace = (v) => (v < 0.5 ? '–' : race.course.track ? `${((race.lapReal || race.course.lap || 400) / Math.max(0.5, v)).toFixed(1)} /lap` : fmtPace(v, unit));
    el.pace.textContent = focus.done ? `${shortName(focus.ath)}, ${fmtTime(focus.time)}` : `${focus.isPlayer ? 'Pace' : shortName(focus.ath)} ${pace(focus.v)}`;
    const ch = el.console.offsetHeight;
    if (ch !== state.ch) { state.ch = ch; document.documentElement.style.setProperty('--console-h', ch + 'px'); }
    scene.insetBottom = ch;
    // the console is opaque: what's under it needn't be drawn (unless it leaves the sides open)
    scene.hideBottom = el.console.offsetWidth >= root.clientWidth - 1 ? ch : 0;
    if (mode === 'player' && P && !state.spectating) mp?.hud ? mp.hud(dt) : playerHud();
    state.boardT -= dt;
    if (state.boardT <= 0) {
      state.boardT = 0.25;
      board();
      if (el.wx) wxChip();
      if (mode === 'manager' || mode === 'coach') teamList();
      if (state.spectating) spectateHud();
      drawProfile(el.prof, { track: race.track, race, focus, highlightTeam: myTeam, labels: el.prof.clientWidth > 420 });
      if (el.mini.offsetParent) drawMap(el.mini, race.course, { race, highlightTeam: myTeam });
    }
    // ticker
    while (state.lastEv < race.events.length) {
      const ev = race.events[state.lastEv++];
      if (ev.type === 'info' && race.t > 1) continue;
      const text = mp?.evText ? mp.evText(ev) : ev.text; // another player's "you" lines
      if (text == null) continue;
      const d = document.createElement('div'); d.className = ev.type; d.textContent = text;
      el.tick.appendChild(d);
      while (el.tick.children.length > 3) el.tick.firstChild.remove();
      setTimeout(() => d.remove(), 9000);
    }
  }
  // The start scramble is over once you take over, at 150 m (where your own start sprint
  // ends), after 15 s, or once you've had a second of clear running after the first 5 s.
  function startOver(P) {
    if (state.startOver) return true;
    const t = race.t;
    const crowd = race.runners.some((q) => q !== P && !q.done && Math.abs(q.s - P.s) < 2.5 && Math.abs(q.l - P.l) < 1);
    if (crowd || P.fall || t < 5) state.roomT = null;
    else if (state.roomT == null) state.roomT = t;
    return (state.startOver = t > 15 || (state.roomT != null && t - state.roomT >= 1));
  }
  // A status that is still true but has said its piece: shown for `secs` of race time, then
  // hidden until it stops being true.
  function lasting(key, on, secs) {
    const L = (state.lasting ||= {});
    if (!on) { delete L[key]; return false; }
    L[key] ??= race.t;
    return race.t - L[key] < secs;
  }
  function playerHud() {
    const cs = race.csNow(P);
    const ref = race.effortRef ? race.effortRef(P) : cs; // a relay's 400 or 800 leg: % of the leg's even pace
    const sus = race.sustainable(P) / ref;
    const eff = (P.ctrl.surge ? P.ph.vmax : P.ctrl.auto || P.ctrl.follow || (!P.ctrl.touched && P.s < 150) ? P.target : ref * P.ctrl.effort) / ref;
    const pos = (e) => clamp((e - 0.7) / 0.7, 0, 1) * 100 + '%';
    $('.gauge .mk', root).style.left = pos(eff);
    $('.gauge .sus', root).style.left = pos(sus);
    $('#c-eff', root).textContent = effPct(eff);
    const g = P.w / P.ph.dprime;
    const tank = $('.tank', root);
    tank.querySelector('i').style.width = g * 100 + '%';
    tank.classList.toggle('low', g < 0.35); tank.classList.toggle('empty', g < 0.08);
    $('#c-gas', root).textContent = Math.round(g * 100) + '%';
    const st = [];
    const rs = race.relayStatus?.(P); // relays: whose leg it is
    if (P.done) st.push(`<span>Finished ${ordinal(P.place)} in ${fmtTime(P.time)}</span>`);
    else if (rs?.teammate) st.push(`<span class="${rs.cls}">${esc(rs.text)}</span>`);
    else {
      state.contact = (state.contact || 0) * 0.85 + (P.contact || 0) * 0.15;
      if (P.fall) st.push('<span class="warn">Down, getting back up</span>');
      else if (assist !== 'none' && state.contact > 0.12) st.push('<span class="warn">Tight in here, find room</span>');
      const autoStart = !P.ctrl.touched && P.s < 150; // the automatic start sprint, until you take over
      if (autoStart && !startOver(P)) st.push('<span class="kick">Get out fast</span>');
      if (rs) st.push(`<span class="${rs.cls}">${esc(rs.text)}</span>`);
      if (assist === 'full' && race.kickFeasible(P) && race.legEnd(P) - P.s < 900 && !P.ctrl.surge) st.push('<span class="kick">Kick now</span>');
      if (assist !== 'none' && race.D - P.s < 30 && P.dipAt == null && race.runners.some((q) => q !== P && Math.abs(q.s - P.s) < 2.5))
        st.push('<span class="kick">It\'s close: tap Dip a stride out</span>');
      if (autoStart) { /* the start sprint eases off by itself at 150 m: no reserve forecast yet */ }
      else if (assist !== 'none' && P.vEq > cs * 1.002) { const sec = P.w / (P.vEq - cs), m = Math.round(sec * P.v), left = race.legEnd(P) - P.s; st.push(m >= left ? `<span>Reserve lasts to the ${race.relay && P.relay?.k < race.relay.legs.length - 1 ? 'exchange' : 'finish'}</span>` : `<span class="${sec < 40 ? 'warn' : ''}">Reserve empty in ${m >= 1000 ? (m / 1000).toFixed(1) + ' km' : m + ' m'} at this effort</span>`); }
      else if (lasting('refill', g < 0.98 && !P.bonk, 20)) st.push('<span>Reserve refilling</span>');
      { const h = hillAhead(race.track, P.s); if (h) st.unshift(`<span class="${h.up ? 'hill' : 'hill down'}">${h.text}</span>`); }
      { const j = steepleCue(race, P, assist); if (j) st.unshift(`<span class="${j.cls}">${esc(j.text)}</span>`); } // steeplechase: the next barrier
      if (P.draft) st.push('<span>Drafting</span>');
      if (P.blocked) st.push('<span class="warn">Boxed in</span>');
      if (P.bonk) st.push('<span class="warn">Blown up, ease off</span>');
      // on a track every bend is the same, so the reminder stops after the first two laps
      if (assist !== 'none' && P.s > 200 && !(race.course.track && P.s > 2 * race.course.lap)) {
        const bend = race.track.bendAhead[race.track.idx(P.s)];
        // a muddy bend whose inside the field has cut up: the firmer line is wider (mudLines.js)
        const cue = Math.abs(bend) > 0.003 && mudCue(race, P);
        if (cue) st.unshift(`<span class="hill">${esc(cue)}</span>`);
        else if (Math.abs(bend) > 0.006) st.push(`<span>${bend > 0 ? 'Left' : 'Right'} bend</span>`);
      }
      // the wind where you are, and the rivals around you
      const h = race.track.head[race.track.idx(P.s)];
      if (h > 1.2) st.push(`<span class="${P.draft ? '' : 'warn'}">Headwind${P.draft ? ', tucked in' : assist !== 'none' ? ', tuck in' : ''}</span>`);
      else if (h < -1.2) st.push('<span>Tailwind</span>');
      const near = rivalsNear(race, P);
      for (const [o, gap] of near) { const c = race.condition(o); st.push(`<span class="riv ${c.k}">${gap > 0 ? '▲' : '▼'} ${esc(shortName(o.ath))} ${Math.abs(gap).toFixed(0)} m, ${c.label.toLowerCase()}</span>`); }
      if (P.ctrl.auto) st.push('<span>Auto-pace</span>');
      if (P.ctrl.follow) st.push('<span>Following</span>');
    }
    $('#c-status', root).innerHTML = statusHtml(st);
    $$('[data-act=follow]', root).forEach((b) => b.classList.toggle('on', !!P.ctrl.follow));
    $$('[data-act=auto]', root).forEach((b) => b.classList.toggle('on', !!P.ctrl.auto));
    $$('[data-act=surge]', root).forEach((b) => {
      b.classList.toggle('on', !!P.ctrl.surge);
      const dipNow = !P.done && race.D - P.s < DIP_M && P.dipAt == null;
      if (b.dataset.dip !== String(dipNow)) { b.dataset.dip = dipNow; b.firstChild.textContent = dipNow ? 'Dip' : 'Surge'; }
    });
  }
  function board() {
    if (state.tab === 'team') {
      const sc = race.teamScores(true).slice(0, 12);
      el.rows.innerHTML = sc.map((x, i) => {
        const t = race.teams[x.teamId];
        return `<div class="brow ${x.teamId === (myTeam || P?.teamId) ? 'me' : ''}"><span class="p">${i + 1}</span><span class="sw" style="background:${t.colors[0]}"></span><span class="nm">${esc(t.name)}</span><span class="g">${x.score}</span></div>`;
      }).join('') || '<div class="brow gap">No team scores yet</div>';
      return;
    }
    const rows = [];
    const W0 = race.finishers.length ? race.results()[0].r : null;
    const shown = new Set();
    const add = (r, i) => {
      if (shown.has(r)) return; // a team-mate right beside you is listed once
      shown.add(r);
      const cls = r.isPlayer ? 'me' : myTeam && r.teamId === myTeam ? 'mine' : '';
      const g = r.done ? (i === 0 ? fmtTime(r.time) : '+' + fmtTime(r.time - W0.time)) : i === 0 ? fmtTime(race.t, 0) : '+' + race.gapAt(r).toFixed(1);
      rows.push(`<div class="brow ${cls}"><span class="p">${i + 1}</span><span class="sw" style="background:${r.team?.colors[0] || '#888'}"></span><span class="nm">${esc(shortName(r.ath))}<small>${esc(r.team?.short || '')}</small></span><span class="g">${g}</span></div>`);
    };
    const list = race.standings();
    const n = Math.min(8, list.length);
    for (let i = 0; i < n; i++) add(list[i], i);
    const extra = list.map((r, i) => [r, i]).filter(([r, i]) => i >= n && (r.isPlayer || (myTeam && r.teamId === myTeam)));
    if (extra.length) {
      rows.push('<div class="brow gap">· · ·</div>');
      for (const [r, i] of extra.slice(0, 7)) {
        if (r.isPlayer && i > n) add(list[i - 1], i - 1);
        add(r, i);
        if (r.isPlayer && list[i + 1]) add(list[i + 1], i + 1);
      }
    }
    el.rows.innerHTML = rows.join('');
  }
  function teamList() {
    const tl = $('#team-list', root); if (!tl) return;
    const mine = coachR ? [coachR] : race.order.filter((r) => r.teamId === myTeam);
    const left = coachR ? opts.coach.left() : 1;
    if (coachR) { const cl = $('#calls-left', root); if (cl) cl.textContent = left ? `${left} call${left > 1 ? 's' : ''} left` : 'no calls left'; }
    // update rows in place when the same runners are listed, so a button isn't replaced mid-tap
    const rows = [...tl.children];
    if (rows.length === mine.length && mine.every((r, k) => rows[k].dataset.rid === r.ath.id && !r.done && !rows[k].querySelector('small'))) {
      mine.forEach((r, k) => {
        const row = rows[k], o = r.order && race.t < r.order.until ? r.order.type : '';
        row.classList.toggle('on', scene.follow === r);
        row.querySelector('.p').textContent = race.order.indexOf(r) + 1;
        row.querySelector('.tk i').style.width = `${(r.w / r.ph.dprime) * 100}%`;
        for (const bt of row.querySelectorAll('[data-order]')) { bt.classList.toggle('on', o === bt.dataset.order); bt.disabled = !left; }
      });
      return;
    }
    tl.innerHTML = mine.map((r) => {
      const i = race.order.indexOf(r);
      const o = r.order && race.t < r.order.until ? r.order.type : '';
      const dis = left ? '' : ' disabled';
      return `<div class="trow ${scene.follow === r ? 'on' : ''}" data-rid="${r.ath.id}"><span class="p">${r.done ? r.place : i + 1}</span><span class="nm">${esc(shortName(r.ath))}</span><span class="tk"><i style="width:${(r.w / r.ph.dprime) * 100}%"></i></span>
        <span class="ob">${r.done ? `<small>${fmtTime(r.time)}</small>` : `<button data-order="push" data-rid="${r.ath.id}" class="${o === 'push' ? 'on' : ''}"${dis}>Push</button><button data-order="settle" data-rid="${r.ath.id}" class="${o === 'settle' ? 'on' : ''}"${dis}>Settle</button>`}</span></div>`;
    }).join('');
  }

  // --- loop --------------------------------------------------------------
  function frame(now) {
    const dt = Math.min(0.1, (now - lastFrame) / 1000); lastFrame = now;
    if (mp?.advance) mp.advance(dt); // an online guest: the host's race, as it arrives
    else if (!state.paused && !race.done) {
      if (state.spectating && state.cam === 'dir') { state.pickT -= dt; if (state.pickT <= 0) { state.pickT = 0.5; directorTick(); } }
      const focus = scene.follow || P;
      if (focus && !state.spectating && !state.autoSlowed && !focus.done && race.D - focus.s < 320 && state.speed > 2 && !(state.userSpeedAt > 0 && race.t - state.userSpeedAt < 20)) { state.autoSlowed = true; setSpeed(2, false); }
      // advance exactly the sim time this frame represents, in even sub-steps,
      // so motion is smooth at every speed (fixed 0.1 s steps made it stutter)
      const simDt = dt * state.speed;
      const n = Math.max(1, Math.ceil(simDt / 0.1));
      for (let i = 0; i < n && !race.done; i++) race.step(simDt / n);
    }
    mp?.frame?.(dt);
    scene.timeScale = state.paused ? 0 : state.speed;
    // while the start sheet covers the race, the scene's pictures are made a piece a frame;
    // once it's gone, whatever is left all at once
    // (split screen: a view each, drawn by the multi hooks)
    const warmUp = () => (mp?.warmUp ? mp.warmUp() : scene.warmUp());
    if (!state.warm) state.warm = $('.sheetc', root) ? warmUp() : (() => { while (!warmUp()); return true; })();
    if (state.warm) mp?.draw ? mp.draw(state.paused ? 0 : dt) : scene.frame(state.paused ? 0 : dt);
    hud(dt);
    sound.update({ race, focus: scene.follow || P || race.order[0], P, speed: state.speed, paused: state.paused && race.t > 0, view: scene.view, dt });
    if ((mp?.localDone ? mp.localDone() : P && P.done) && !state.playerDoneShown) {
      state.playerDoneShown = true;
      const ov = overlay(mp?.doneHtml?.() || `<div class="card done"><h3><span class="lcd">${ordinal(P.place)}</span> <span class="lcd">${fmtTime(P.time)}</span></h3><p>${P.place === 1 ? 'You won.' : `${fmtTime(P.time - race.results()[0].r.time)} behind the winner.`} ${race.runners.length - race.finishers.length} still running.</p>
        <div class="btn-row"><button class="btn go" data-o="res">See results</button><button class="btn" data-o="watch">Watch the rest</button></div></div>`);
      ov.style.background = 'rgba(6,7,6,.25)';
      ov.onclick = (e) => {
        const o = e.target.closest('[data-o]')?.dataset.o;
        if (o === 'res') finishNow();
        if (o === 'watch') { closeOverlay(); spectate(); }
      };
    }
    if (race.done && !state.ended) { if (!state.doneAt) state.doneAt = now; if (now - state.doneAt > 1800) { end(); return; } }
    state.raf = requestAnimationFrame(frame);
  }
  mp?.attach?.({ app, race, root, scene, state, overlay, closeOverlay, setSpeed, end, finishNow, spectate, cleanup, opts });
  state.raf = requestAnimationFrame(frame);
  startSequence();
  return { scene, cleanup };
}

// Simming the rest of a race: anyone still running is paced sensibly to the line, not left on
// whatever the dial said (eased right off to recover, or a held surge)
export function autoRest(race) {
  for (const r of race.humans) if (r.ctrl && !r.done) Object.assign(r.ctrl, { auto: true, follow: false, surge: false, dip: false, steer: 0, touched: true });
}

function watchCtrls(race, mine) {
  const team = mine && race.runners.filter((r) => r.teamId === mine).length > 1;
  return `<div class="ctrls watch">
    <div class="w-now" id="w-now"></div>
    <div class="btns"><button class="cbtn on" data-cam="dir" title="Best fight on the course">Director</button><button class="cbtn" data-cam="finish" >Finish line</button><button class="cbtn" data-cam="leader">Leader</button>${team ? '<button class="cbtn" data-cam="team" >Your team</button>' : ''}<button class="cbtn" data-cam="prev" title="Runner ahead">◀</button><button class="cbtn" data-cam="next" title="Runner behind (C)">▶</button><button class="cbtn" data-o2="res">Results</button></div>
    <div class="w-row"><div class="w-feed" id="w-feed"></div><div class="w-teams" id="w-teams"></div></div>
  </div>`;
}

function playerCtrls() {
  return `<div class="ctrls">
    <div class="gauge-row"><span>Effort</span><div class="gauge" title="Your effort"><div class="sus"></div><div class="mk"></div></div><span class="v" id="c-eff">100%</span></div>
    <div class="gauge-row"><span>Reserve</span><div class="tank" title="Reserve"><i></i></div><span class="v" id="c-gas">100%</span></div>
    <div class="btns">
      <button class="cbtn" data-act="down" aria-label="Ease off">− Ease<kbd>↓</kbd></button>
      <button class="cbtn" data-act="up" aria-label="Push harder">+ Push<kbd>↑</kbd></button>
      <button class="cbtn surge" data-act="surge">Surge<kbd>Space</kbd></button>
      <button class="cbtn" data-act="follow">Follow<kbd>F</kbd></button>
      <button class="cbtn" data-act="auto">Auto<kbd>A</kbd></button>
      <button class="cbtn" data-act="left" aria-label="Move out">◀</button><button class="cbtn" data-act="right" aria-label="Move in">▶</button>
    </div>
    <div class="status" id="c-status"></div>
  </div>`;
}

// the nearest rival ahead (within 40 m) and behind (within 20 m), not counting teammates
function rivalsNear(race, P) {
  const o = race.order, i = o.indexOf(P), out = [];
  for (let j = i - 1; j >= 0; j--) { const q = o[j], g = q.s - P.s; if (g > 40) break; if (!q.done && q.teamId !== P.teamId && g > 1) { out.push([q, g]); break; } }
  for (let j = i + 1; j < o.length; j++) { const q = o[j], g = q.s - P.s; if (g < -20) break; if (q.teamId !== P.teamId && g < -1) { out.push([q, g]); break; } }
  return out;
}

// The forecast before the gun: the ground, and the honest odds of a change
function forecastBlock(race) {
  const [, ...rest] = forecastLines(race.forecast, race.course);
  return `<div class="forecast">${rest.map((x) => `<div>${esc(x)}</div>`).join('')}</div>`;
}

const best = (a) => { const x = [['hil', 'climber'], ['mud', 'mudder'], ['kck', 'kicker'], ['spd', 'surger']].sort((p, q) => a[q[0]] - a[p[0]])[0]; return a[x[0]] > a.end - 2 ? x[1] : 'all-rounder'; };
const style = { front: 'front-runner', pack: 'pack runner', even: 'even pace', kick: 'sits in' };

// Career race preview: your rivals in the field with your record against each (race.watch,
// from js/game/rivals.js), then the strongest of the rest
function watchBrief(race) {
  const P = race.player, ids = new Map(race.watch.map((x) => [x.id, x]));
  const riv = race.runners.filter((r) => ids.has(r.ath.id));
  const rest = race.runners.filter((r) => r.teamId !== P.teamId && r !== P && !ids.has(r.ath.id)).sort((a, b) => b.ph.cs - a.ph.cs).slice(0, Math.max(1, 4 - riv.length));
  return `<div class="st-sec brief"><h4>Watch for</h4><table class="startlist"><tbody>${riv.map((r) => { const x = ids.get(r.ath.id); return `<tr><td>${esc(shortName(r.ath))}</td><td class="tm">${esc(r.team?.short || '')}</td><td><span class="tag red">${x.w + x.l ? `${x.w}–${x.l}` : 'Rival'}</span> ${esc(x.style)}${x.last ? `<small>${esc(x.last)}</small>` : ''}</td></tr>`; }).join('')}${rest.map(rivalRow).join('')}</tbody></table></div>`;
}

// Race-day briefing: the goal, the wind, and who to watch
function briefing(race) {
  const P = race.player, tr = race.track;
  // the strongest on other teams; in a small online race all in one kit, the strongest others
  const others = race.runners.filter((r) => r !== P), away = others.filter((r) => r.teamId !== P.teamId);
  const rivals = (away.length ? away : others).sort((a, b) => b.ph.cs - a.ph.cs).slice(0, 3);
  // where the wind is in your face, by section
  const secs = tr.sections.map((x) => { let h = 0, n = 0; for (let i = x.start; i < x.end; i += 5) { h += tr.head[i]; n++; } return { name: x.name, h: h / Math.max(1, n), len: x.end - x.start }; }).filter((x) => x.len > 150);
  const seen = new Set(), into = secs.filter((x) => x.h > 1 && !seen.has(x.name) && seen.add(x.name)).sort((a, b) => b.h - a.h).slice(0, 2);
  const w = race.wind.speed;
  const indoor = race.course.indoor ? indoorNote(race.course) : '';
  if (indoor) return briefHtml(race, indoor, rivals);
  const windTxt = w < 1.5 ? 'Hardly any.' : `${w.toFixed(0)} m/s${into.length ? `, into your face on ${into.map((x) => esc(x.name.replace(/^The /, 'the '))).join(' and ')}` : ''}.`;
  return briefHtml(race, windTxt, rivals);
}
const rivalRow = (r) => `<tr><td>${esc(shortName(r.ath))}</td><td class="tm">${esc(r.team?.short || '')}</td><td>${best(r.ath.a)}, ${style[r.tactic] || 'own race'}</td></tr>`;
function briefHtml(race, cond, rivals) {
  return `${race.goal ? `<div class="st-sec brief"><h4>Goal</h4><div class="goal"><b>${race.goal === 1 ? 'Win' : `Top ${race.goal}`}</b><span>of ${race.runners.length}</span></div></div>` : ''}
    <div class="st-sec brief"><h4>${race.course.indoor ? 'Track' : 'Wind'}</h4><div>${cond}</div></div>
    ${rivals.length ? `<div class="st-sec brief"><h4>Watch for</h4><table class="startlist"><tbody>${rivals.map(rivalRow).join('')}</tbody></table></div>` : ''}`;
}

// The course rating and the day before the gun: what this course and these conditions do
// to a time (js/sim/rating.js)
function courseNote(race) {
  if (race.relay || race.course.track) return '';
  try {
    const cr = courseRating(race.course, race.D), parts = courseParts(cr).slice(0, 3);
    const day = dayParts(conditions(race.course, race.D, raceDay(race)), raceDay(race));
    return `<p class="muted" style="margin:6px 0 10px;font-size:15px"><b style="color:var(--ink)">${secText(cr.sec5k)} per 5 km</b> slower than a track${parts.length ? `, ${esc(parts.join(', '))}` : ''}.${day.length ? ` Today ${esc(day.join(', '))}.` : ''}</p>`;
  } catch (e) { console.warn('course rating', e); return ''; }
}

// what a 200 m indoor oval means for the race, in plain words
function indoorNote(c) {
  const g = c.oval, laps = c.lap;
  const t = [`${laps} m, ${g.lanes || 6} lanes, ${g.bank ? `banked ${g.bank}°` : 'flat'}.`];
  t.push('Most passing happens on the straights.');
  if ((c.alt || 0) > 1000) t.push(`Altitude ${c.alt.toLocaleString('en-US')} m.`);
  return t.join(' ');
}

function gfxPicker(cur) {
  const o = [['pixel', 'Pixel', 'Pixel art'], ['real', 'Realistic', 'Light and haze'], ['cartoon', 'Cartoon', 'Flat colour']];
  return `<div class="assist"><span class="lbl">Graphics</span>${o.map(([k, n, d]) => `<button class="chip ${k === cur ? 'on' : ''}" data-gfx="${k}" title="${d}">${n}<small>${d}</small></button>`).join('')}</div>`;
}

function assistPicker(cur) {
  const o = [['full', 'Full', 'Pace arrow, auto-pace'], ['hints', 'Hints', 'Warnings only'], ['none', 'None', 'Gauge only']];
  return `<div class="assist"><span class="lbl">Assists</span>${o.map(([k, n, d]) => `<button class="chip ${k === cur ? 'on' : ''}" data-assist="${k}" title="${d}">${n}<small>${d}</small></button>`).join('')}</div>`;
}

function keysHelp() {
  return `<div class="keys">
    <kbd>↑ ↓</kbd><span>Push or ease off</span>
    <kbd>Space</kbd><span>Surge</span>
    <kbd>F</kbd><span>Tuck in</span>
    <kbd>A</kbd><span>Auto-pace</span>
    <kbd>← →</kbd><span>Steer</span>
    
    <kbd>V</kbd><span>Camera</span><kbd>G</kbd><span>Graphics</span>
    <kbd>1–6</kbd><span>Speed</span><kbd>P</kbd><span>Pause</span>
  </div>`;
}
