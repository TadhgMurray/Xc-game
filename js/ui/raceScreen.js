// The race view: canvas scene + broadcast HUD + controls for the player,
// coaching calls for the manager, or a plain broadcast to watch.

import { $, $$, esc, clamp, fmtTime, fmtPace, ordinal, rgba } from '../util.js';
import { Scene } from '../render/scene.js';
import { drawProfile, drawMap } from '../render/overview.js';
import { shortName, fullName } from '../sim/athlete.js';
import { showResults } from './results.js';

const SPEEDS = [1, 2, 4, 8, 16, 32];

export function runRace(app, opts) {
  const { race, mode = 'player', myTeam = null } = opts;
  const root = $('#scr-race');
  const unit = race.course.country === 'USA' ? 'mi' : 'km';
  const P = race.player;
  root.innerHTML = `
    <canvas class="race-cv"></canvas>
    <div class="hud">
      <div class="hud-top">
        <div class="hud-where">
          <div class="c">${esc(race.meetName || race.course.name)} · ${esc(race.div.short)} ${(race.D / 1000).toFixed(race.D % 1000 ? 2 : 0)}K</div>
          <div class="s" id="h-sec"></div>
          <div class="n" id="h-next"></div>
        </div>
        <div class="clock num" id="h-clock">0:00</div>
        <div class="dist"><b id="h-rem"></b>km to go</div>
        <button class="iconbtn" id="h-board" title="Leaderboard">Board</button>
        <button class="iconbtn" id="h-pause" title="Pause (P)">Pause</button>
      </div>
      <div class="board" id="board">
        <div class="tabs"><button class="on" data-t="ind">Individuals</button>${Object.keys(race.teams).length > 1 ? '<button data-t="team">Teams</button>' : ''}</div>
        <div class="rows" id="board-rows"></div>
      </div>
      <div class="ticker" id="ticker"></div>
      <div class="console" id="console">
        <div class="pl-place"><b id="c-place">—</b><span id="c-of">of ${race.runners.length}</span></div>
        ${mode === 'player' ? playerCtrls() : mode === 'manager' ? `<div class="ctrls"><div class="label" style="color:rgba(255,255,255,.75);margin:0">Your runners · tap a name to follow, call orders as they pass</div><div class="team-list" id="team-list"></div></div>` : `<div class="ctrls"><div class="status" id="c-status"></div><div class="btns"><button class="cbtn" data-cam="leader">Follow leader</button><button class="cbtn" data-cam="next">Next runner</button><button class="cbtn" data-cam="prev">Previous</button></div></div>`}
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
  if (mode === 'manager' && myTeam) {
    scene.highlightTeam = myTeam;
    const mine = race.runners.filter((r) => r.teamId === myTeam).sort((a, b) => b.ath.a.end - a.ath.a.end);
    scene.follow = mine[0] || null;
  }
  const state = { speed: opts.speed || (mode === 'player' ? 2 : 8), paused: true, acc: 0, lastEv: 0, raf: 0, ended: false, autoSlowed: false, boardT: 0, tab: 'ind', playerDoneShown: false };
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
  const effortBy = (d) => { if (!ctrl) return; touch(); ctrl.auto = false; ctrl.follow = false; ctrl.effort = clamp(ctrl.effort + d, 0.8, 1.3); };
  let holdTimer = null;
  const hold = (fn) => { fn(); clearInterval(holdTimer); holdTimer = setInterval(fn, 90); };
  const release = () => { clearInterval(holdTimer); holdTimer = null; };
  const onKey = (e) => {
    if (e.repeat && !['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(e.code)) return;
    const down = e.type === 'keydown';
    switch (e.code) {
      case 'ArrowUp': case 'KeyW': if (down) effortBy(0.005); e.preventDefault(); break;
      case 'ArrowDown': case 'KeyS': if (down) effortBy(-0.005); e.preventDefault(); break;
      case 'Space': if (ctrl) { touch(); ctrl.surge = down; } e.preventDefault(); break;
      case 'KeyF': if (down && ctrl) { touch(); ctrl.follow = !ctrl.follow; ctrl.auto = false; } break;
      case 'KeyA': if (down && ctrl) { touch(); ctrl.auto = !ctrl.auto; ctrl.follow = false; } break;
      case 'ArrowLeft': if (down && P) { P.lt = P.l - 0.8; P.passT = 2; } e.preventDefault(); break;
      case 'ArrowRight': if (down && P) { P.lt = P.l + 0.8; P.passT = 2; } e.preventDefault(); break;
      case 'KeyP': case 'Escape': if (down) togglePause(); break;
      case 'KeyC': if (down) cycleCam(1); break;
      default:
        if (down && /^Digit[1-6]$/.test(e.code)) setSpeed(SPEEDS[+e.code.slice(5) - 1]);
    }
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);

  root.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'up') hold(() => effortBy(0.005));
    if (a === 'down') hold(() => effortBy(-0.005));
    if (a === 'surge' && ctrl) { touch(); ctrl.surge = true; b.setPointerCapture?.(e.pointerId); }
  });
  const up = (e) => { release(); if (ctrl && ctrl.surge && e.type !== 'pointerleave') ctrl.surge = false; };
  root.addEventListener('pointerup', up);
  root.addEventListener('pointercancel', up);
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.sp) setSpeed(+b.dataset.sp);
    if (b.dataset.act === 'follow' && ctrl) { touch(); ctrl.follow = !ctrl.follow; ctrl.auto = false; }
    if (b.dataset.act === 'auto' && ctrl) { touch(); ctrl.auto = !ctrl.auto; ctrl.follow = false; }
    if (b.dataset.act === 'left' && P) { P.lt = P.l - 0.8; P.passT = 2; }
    if (b.dataset.act === 'right' && P) { P.lt = P.l + 0.8; P.passT = 2; }
    if (b.dataset.cam) cycleCam(b.dataset.cam === 'prev' ? -1 : b.dataset.cam === 'leader' ? 0 : 1);
    if (b.id === 'h-pause') togglePause();
    if (b.id === 'h-board') $('#board', root).classList.toggle('hidden-sm');
    if (b.dataset.t) { state.tab = b.dataset.t; $$('.board .tabs button', root).forEach((x) => x.classList.toggle('on', x === b)); state.boardT = 0; }
    if (b.dataset.order) {
      const r = race.runners.find((x) => x.ath.id === b.dataset.rid);
      if (r) r.order = { type: b.dataset.order, until: race.t + 75 };
      state.boardT = 0;
    }
    const tr = e.target.closest('.trow');
    if (tr && !b.dataset.order) { scene.follow = race.runners.find((x) => x.ath.id === tr.dataset.rid); }
  });
  if (window.innerWidth < 760) $('#board', root).classList.add('hidden-sm');

  function cycleCam(dir) {
    if (dir === 0) { scene.follow = race.order.find((r) => !r.done) || race.order[0]; return; }
    const list = race.order;
    const cur = scene.follow || race.player || list[0];
    const i = list.indexOf(cur);
    scene.follow = list[clamp(i + dir, 0, list.length - 1)];
  }

  // --- overlays ----------------------------------------------------------
  function overlay(html) {
    let ov = $('.overlay', root);
    if (!ov) { ov = document.createElement('div'); ov.className = 'overlay'; root.appendChild(ov); }
    ov.innerHTML = html; return ov;
  }
  const closeOverlay = () => $('.overlay', root)?.remove();
  function togglePause() {
    if (state.ended || state.countdown) return;
    state.paused = !state.paused;
    $('#h-pause', root).textContent = state.paused ? 'Play' : 'Pause';
    if (state.paused) {
      const ov = overlay(`<div class="card"><h3>Paused</h3>${mode === 'player' ? keysHelp() : '<p>The race is stopped where it is.</p>'}
        <div class="btn-row"><button class="btn go" data-o="resume">Resume</button><button class="btn" data-o="sim">Sim to finish</button><button class="btn ghost" data-o="quit">Leave race</button></div></div>`);
      ov.onclick = (e) => {
        const o = e.target.closest('[data-o]')?.dataset.o; if (!o) return;
        if (o === 'resume') togglePause();
        if (o === 'sim') { closeOverlay(); finishNow(); }
        if (o === 'quit') { cleanup(); opts.onQuit ? opts.onQuit() : app.home(); }
      };
    } else closeOverlay();
  }

  function startSequence() {
    const intro = overlay(`<div class="card">
      <h3>${esc(race.course.name)}</h3>
      <p class="muted" style="margin:2px 0 12px">${esc(race.course.place)} · ${esc(race.div.label)} · ${(race.D / 1000).toFixed(race.D % 1000 ? 2 : 0)}K · ${race.runners.length} starters · ${race.course.temp}°C, ${race.course.weather}</p>
      ${mode === 'player' ? keysHelp() : mode === 'manager' ? '<p>Watch your seven. Tap a name to follow them. <b>Push</b> asks for more for the next 75 seconds, <b>Settle</b> asks them to ease off and save it.</p>' : ''}
      <div class="btn-row"><button class="btn go" data-o="go">To the line</button>${mode !== 'player' ? '<button class="btn" data-o="sim">Sim result</button>' : ''}</div></div>`);
    intro.onclick = (e) => {
      const o = e.target.closest('[data-o]')?.dataset.o; if (!o) return;
      if (o === 'sim') { closeOverlay(); finishNow(); return; }
      state.countdown = 3;
      const ov = overlay(`<div class="countdown">3</div>`); ov.style.background = 'transparent';
      const t = setInterval(() => {
        state.countdown--;
        if (state.countdown <= 0) { clearInterval(t); closeOverlay(); state.countdown = 0; state.paused = false; $('#h-pause', root).textContent = 'Pause'; }
        else $('.countdown', root).textContent = state.countdown;
      }, 650);
    };
  }

  function finishNow() {
    state.paused = true;
    race.simulateToEnd(0.25);
    end();
  }
  function end() {
    if (state.ended) return;
    state.ended = true;
    cleanup();
    showResults(app, race, { mode, myTeam, onContinue: opts.onDone, continueLabel: opts.continueLabel });
  }
  function cleanup() {
    cancelAnimationFrame(state.raf);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKey);
    window.removeEventListener('resize', onResize);
    release();
  }
  const onResize = () => scene.resize();
  window.addEventListener('resize', onResize);

  // --- HUD updates -------------------------------------------------------
  const el = {
    sec: $('#h-sec', root), next: $('#h-next', root), clock: $('#h-clock', root), rem: $('#h-rem', root),
    place: $('#c-place', root), pace: $('#c-pace', root), rows: $('#board-rows', root), tick: $('#ticker', root),
    prof: $('#prof', root), mini: $('#mini', root), console: $('#console', root),
  };
  function hud(dt) {
    const focus = scene.follow || P || race.order[0];
    const s = clamp(focus.s, 0, race.D);
    const sec = race.track.sectionAt(s);
    el.sec.textContent = sec.name;
    const nx = race.track.nextSection(s);
    el.next.textContent = focus.done ? (focus.isPlayer ? 'Finished' : `${shortName(focus.ath)} finished ${ordinal(focus.place)}`) : nx ? `Next: ${nx.name} in ${Math.round(nx.start - s)} m` : `Finish in ${Math.round(race.D - s)} m`;
    el.clock.textContent = fmtTime(race.t, 0);
    el.rem.textContent = ((race.D - s) / 1000).toFixed(2);
    el.place.textContent = focus.done ? focus.place : focus.curPlace;
    el.pace.textContent = focus.done ? `${shortName(focus.ath)} · ${fmtTime(focus.time)}` : `${focus.isPlayer ? 'Pace' : shortName(focus.ath)} ${fmtPace(focus.v, unit)}`;
    const ch = el.console.offsetHeight;
    if (ch !== state.ch) { state.ch = ch; document.documentElement.style.setProperty('--console-h', ch + 'px'); }
    scene.insetBottom = ch;
    if (mode === 'player' && P) playerHud();
    state.boardT -= dt;
    if (state.boardT <= 0) {
      state.boardT = 0.25;
      board();
      if (mode === 'manager') teamList();
      if (mode === 'watch') { const st = $('#c-status', root); if (st) st.innerHTML = focus.done ? '' : `<span>${esc(fullName(focus.ath))}</span><span>${esc(focus.team?.name || '')}</span>${focus.draft ? '<span>Drafting</span>' : ''}${focus.bonk ? '<span class="warn">Fading</span>' : ''}`; }
      drawProfile(el.prof, { track: race.track, race, focus, highlightTeam: myTeam, labels: el.prof.clientWidth > 420 });
      if (el.mini.offsetParent) drawMap(el.mini, race.course, { race, highlightTeam: myTeam });
    }
    // ticker
    while (state.lastEv < race.events.length) {
      const ev = race.events[state.lastEv++];
      if (ev.type === 'info' && race.t > 1) continue;
      const d = document.createElement('div'); d.className = ev.type; d.textContent = ev.text;
      el.tick.appendChild(d);
      while (el.tick.children.length > 3) el.tick.firstChild.remove();
      setTimeout(() => d.remove(), 9000);
    }
  }
  function playerHud() {
    const cs = race.csNow(P);
    const sus = race.sustainable(P) / cs;
    const eff = (P.ctrl.surge ? P.ph.vmax : P.ctrl.auto || P.ctrl.follow || (!P.ctrl.touched && P.s < 150) ? P.target : cs * P.ctrl.effort) / cs;
    const pos = (e) => clamp((e - 0.85) / 0.45, 0, 1) * 100 + '%';
    $('.gauge .mk', root).style.left = pos(eff);
    $('.gauge .sus', root).style.left = pos(sus);
    $('#c-eff', root).textContent = Math.round(eff * 100) + '%';
    const g = P.w / P.ph.dprime;
    const tank = $('.tank', root);
    tank.querySelector('i').style.width = g * 100 + '%';
    tank.classList.toggle('low', g < 0.35); tank.classList.toggle('empty', g < 0.08);
    $('#c-gas', root).textContent = Math.round(g * 100) + '%';
    const st = [];
    if (P.done) st.push(`<span>Finished ${ordinal(P.place)} · ${fmtTime(P.time)}</span>`);
    else {
      if (P.s < 150 && !P.ctrl.touched) st.push('<span class="kick">Start: everyone sprints for position</span>');
      if (race.kickFeasible(P) && race.D - P.s < 900) st.push('<span class="kick">Kick now: you have enough left</span>');
      if (P.vEq > cs * 1.002 && !P.done) { const sec = P.w / (P.vEq - cs); st.push(`<span class="${sec < 40 ? 'warn' : ''}">Empty in ${Math.round(sec * P.v)} m</span>`); }
      else if (g < 0.98) st.push('<span>Recovering</span>');
      if (P.draft) st.push('<span>Drafting −3%</span>');
      if (P.blocked) st.push('<span class="warn">Boxed in: move left or right</span>');
      if (P.bonk) st.push('<span class="warn">Legs gone</span>');
      if (P.ctrl.auto) st.push('<span>Auto-pace</span>');
      if (P.ctrl.follow) st.push('<span>Following</span>');
    }
    $('#c-status', root).innerHTML = st.join('');
    $$('[data-act=follow]', root).forEach((b) => b.classList.toggle('on', !!P.ctrl.follow));
    $$('[data-act=auto]', root).forEach((b) => b.classList.toggle('on', !!P.ctrl.auto));
    $$('[data-act=surge]', root).forEach((b) => b.classList.toggle('on', !!P.ctrl.surge));
  }
  function board() {
    if (state.tab === 'team') {
      const sc = race.teamScores(true).slice(0, 12);
      el.rows.innerHTML = sc.map((x, i) => {
        const t = race.teams[x.teamId];
        return `<div class="brow ${x.teamId === (myTeam || P?.teamId) ? 'me' : ''}"><span class="p">${i + 1}</span><span class="sw" style="background:${t.colors[0]}"></span><span class="nm">${esc(t.name)}</span><span class="g">${x.score}</span></div>`;
      }).join('') || '<div class="brow gap">Teams need five runners to score</div>';
      return;
    }
    const rows = [];
    const W0 = race.finishers.length ? race.results()[0].r : null;
    const add = (r, i) => {
      const cls = r.isPlayer ? 'me' : myTeam && r.teamId === myTeam ? 'mine' : '';
      const g = r.done ? (i === 0 ? fmtTime(r.time) : '+' + fmtTime(r.time - W0.time)) : i === 0 ? fmtTime(race.t, 0) : '+' + race.gapAt(r).toFixed(1);
      rows.push(`<div class="brow ${cls}"><span class="p">${i + 1}</span><span class="sw" style="background:${r.team?.colors[0] || '#888'}"></span><span class="nm">${esc(shortName(r.ath))}<small>${esc(r.team?.short || '')}</small></span><span class="g">${g}</span></div>`);
    };
    const list = race.order;
    const cur = scene.follow || race.player || list[0];
    const i = list.indexOf(cur);
    scene.follow = list[clamp(i + dir, 0, list.length - 1)];
  }

  // --- overlays ----------------------------------------------------------
  function overlay(html) {
    let ov = $('.overlay', root);
    if (!ov) { ov = document.createElement('div'); ov.className = 'overlay'; root.appendChild(ov); }
    ov.innerHTML = html; return ov;
  }
  const closeOverlay = () => $('.overlay', root)?.remove();
  function togglePause() {
    if (state.ended || state.countdown) return;
    state.paused = !state.paused;
    $('#h-pause', root).textContent = state.paused ? 'Play' : 'Pause';
    if (state.paused) {
      const ov = overlay(`<div class="card"><h3>Paused</h3>${mode === 'player' ? keysHelp() : '<p>The race is stopped where it is.</p>'}
        <div class="btn-row"><button class="btn go" data-o="resume">Resume</button><button class="btn" data-o="sim">Sim to finish</button><button class="btn ghost" data-o="quit">Leave race</button></div></div>`);
      ov.onclick = (e) => {
        const o = e.target.closest('[data-o]')?.dataset.o; if (!o) return;
        if (o === 'resume') togglePause();
        if (o === 'sim') { closeOverlay(); finishNow(); }
        if (o === 'quit') { cleanup(); opts.onQuit ? opts.onQuit() : app.home(); }
      };
    } else closeOverlay();
  }

  function startSequence() {
    const intro = overlay(`<div class="card">
      <h3>${esc(race.course.name)}</h3>
      <p class="muted" style="margin:2px 0 12px">${esc(race.course.place)} · ${esc(race.div.label)} · ${(race.D / 1000).toFixed(race.D % 1000 ? 2 : 0)}K · ${race.runners.length} starters · ${race.course.temp}°C, ${race.course.weather}</p>
      ${mode === 'player' ? keysHelp() : mode === 'manager' ? '<p>Watch your seven. Tap a name to follow them. <b>Push</b> asks for more for the next 75 seconds, <b>Settle</b> asks them to ease off and save it.</p>' : ''}
      <div class="btn-row"><button class="btn go" data-o="go">To the line</button>${mode !== 'player' ? '<button class="btn" data-o="sim">Sim result</button>' : ''}</div></div>`);
    intro.onclick = (e) => {
      const o = e.target.closest('[data-o]')?.dataset.o; if (!o) return;
      if (o === 'sim') { closeOverlay(); finishNow(); return; }
      state.countdown = 3;
      const ov = overlay(`<div class="countdown">3</div>`); ov.style.background = 'transparent';
      const t = setInterval(() => {
        state.countdown--;
        if (state.countdown <= 0) { clearInterval(t); closeOverlay(); state.countdown = 0; state.paused = false; $('#h-pause', root).textContent = 'Pause'; }
        else $('.countdown', root).textContent = state.countdown;
      }, 650);
    };
  }

  function finishNow() {
    state.paused = true;
    race.simulateToEnd(0.25);
    end();
  }
  function end() {
    if (state.ended) return;
    state.ended = true;
    cleanup();
    showResults(app, race, { mode, myTeam, onContinue: opts.onDone, continueLabel: opts.continueLabel });
  }
  function cleanup() {
    cancelAnimationFrame(state.raf);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKey);
    window.removeEventListener('resize', onResize);
    release();
  }
  const onResize = () => scene.resize();
  window.addEventListener('resize', onResize);

  // --- HUD updates -------------------------------------------------------
  const el = {
    sec: $('#h-sec', root), next: $('#h-next', root), clock: $('#h-clock', root), rem: $('#h-rem', root),
    place: $('#c-place', root), pace: $('#c-pace', root), rows: $('#board-rows', root), tick: $('#ticker', root),
    prof: $('#prof', root), mini: $('#mini', root), console: $('#console', root),
  };
  function hud(dt) {
    const focus = scene.follow || P || race.order[0];
    const s = clamp(focus.s, 0, race.D);
    const sec = race.track.sectionAt(s);
    el.sec.textContent = sec.name;
    const nx = race.track.nextSection(s);
    el.next.textContent = focus.done ? (focus.isPlayer ? 'Finished' : `${shortName(focus.ath)} finished ${ordinal(focus.place)}`) : nx ? `Next: ${nx.name} in ${Math.round(nx.start - s)} m` : `Finish in ${Math.round(race.D - s)} m`;
    el.clock.textContent = fmtTime(race.t, 0);
    el.rem.textContent = ((race.D - s) / 1000).toFixed(2);
    el.place.textContent = focus.done ? focus.place : focus.curPlace;
    el.pace.textContent = focus.done ? `${shortName(focus.ath)} · ${fmtTime(focus.time)}` : `${focus.isPlayer ? 'Pace' : shortName(focus.ath)} ${fmtPace(focus.v, unit)}`;
    const ch = el.console.offsetHeight;
    if (ch !== state.ch) { state.ch = ch; document.documentElement.style.setProperty('--console-h', ch + 'px'); }
    scene.insetBottom = ch;
    if (mode === 'player' && P) playerHud();
    state.boardT -= dt;
    if (state.boardT <= 0) {
      state.boardT = 0.25;
      board();
      if (mode === 'manager') teamList();
      if (mode === 'watch') { const st = $('#c-status', root); if (st) st.innerHTML = focus.done ? '' : `<span>${esc(fullName(focus.ath))}</span><span>${esc(focus.team?.name || '')}</span>${focus.draft ? '<span>Drafting</span>' : ''}${focus.bonk ? '<span class="warn">Fading</span>' : ''}`; }
      drawProfile(el.prof, { track: race.track, race, focus, highlightTeam: myTeam, labels: el.prof.clientWidth > 420 });
      if (el.mini.offsetParent) drawMap(el.mini, race.course, { race, highlightTeam: myTeam });
    }
    // ticker
    while (state.lastEv < race.events.length) {
      const ev = race.events[state.lastEv++];
      if (ev.type === 'info' && race.t > 1) continue;
      const d = document.createElement('div'); d.className = ev.type; d.textContent = ev.text;
      el.tick.appendChild(d);
      while (el.tick.children.length > 3) el.tick.firstChild.remove();
      setTimeout(() => d.remove(), 9000);
    }
  }
  function playerHud() {
    const cs = race.csNow(P);
    const sus = race.sustainable(P) / cs;
    const eff = (P.ctrl.surge ? P.ph.vmax : P.ctrl.auto || P.ctrl.follow || (!P.ctrl.touched && P.s < 150) ? P.target : cs * P.ctrl.effort) / cs;
    const pos = (e) => clamp((e - 0.85) / 0.45, 0, 1) * 100 + '%';
    $('.gauge .mk', root).style.left = pos(eff);
    $('.gauge .sus', root).style.left = pos(sus);
    $('#c-eff', root).textContent = Math.round(eff * 100) + '%';
    const g = P.w / P.ph.dprime;
    const tank = $('.tank', root);
    tank.querySelector('i').style.width = g * 100 + '%';
    tank.classList.toggle('low', g < 0.35); tank.classList.toggle('empty', g < 0.08);
    $('#c-gas', root).textContent = Math.round(g * 100) + '%';
    const st = [];
    if (P.done) st.push(`<span>Finished ${ordinal(P.place)} · ${fmtTime(P.time)}</span>`);
    else {
      if (P.s < 150 && !P.ctrl.touched) st.push('<span class="kick">Start: everyone sprints for position</span>');
      if (race.kickFeasible(P) && race.D - P.s < 900) st.push('<span class="kick">Kick now: you have enough left</span>');
      if (P.vEq > cs * 1.002 && !P.done) { const sec = P.w / (P.vEq - cs); st.push(`<span class="${sec < 40 ? 'warn' : ''}">Empty in ${Math.round(sec * P.v)} m</span>`); }
      else if (g < 0.98) st.push('<span>Recovering</span>');
      if (P.draft) st.push('<span>Drafting −3%</span>');
      if (P.blocked) st.push('<span class="warn">Boxed in: move left or right</span>');
      if (P.bonk) st.push('<span class="warn">Legs gone</span>');
      if (P.ctrl.auto) st.push('<span>Auto-pace</span>');
      if (P.ctrl.follow) st.push('<span>Following</span>');
    }
    $('#c-status', root).innerHTML = st.join('');
    $$('[data-act=follow]', root).forEach((b) => b.classList.toggle('on', !!P.ctrl.follow));
    $$('[data-act=auto]', root).forEach((b) => b.classList.toggle('on', !!P.ctrl.auto));
    $$('[data-act=surge]', root).forEach((b) => b.classList.toggle('on', !!P.ctrl.surge));
  }
  function board() {
    if (state.tab === 'team') {
      const sc = race.teamScores(true).slice(0, 12);
      el.rows.innerHTML = sc.map((x, i) => {
        const t = race.teams[x.teamId];
        return `<div class="brow ${x.teamId === (myTeam || P?.teamId) ? 'me' : ''}"><span class="p">${i + 1}</span><span class="sw" style="background:${t.colors[0]}"></span><span class="nm">${esc(t.name)}</span><span class="g">${x.score}</span></div>`;
      }).join('') || '<div class="brow gap">Teams need five runners to score</div>';
      return;
    }
    const L = race.order[0];
    const rows = [];
    const add = (r, i) => {
      const gap = r.done ? (r.time - race.results()[0].r.time) : (L.s - r.s) / Math.max(3, r.v || 3);
      const cls = r.isPlayer ? 'me' : myTeam && r.teamId === myTeam ? 'mine' : '';
      rows.push(`<div class="brow ${cls}"><span class="p">${r.done ? r.place : i + 1}</span><span class="sw" style="background:${r.team?.colors[0] || '#888'}"></span><span class="nm">${esc(shortName(r.ath))}<small>${esc(r.team?.short || '')}</small></span><span class="g">${i === 0 && !r.done ? fmtTime(race.t, 0) : r.done ? fmtTime(r.time) : '+' + gap.toFixed(1)}</span></div>`);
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
    const mine = race.order.filter((r) => r.teamId === myTeam);
    tl.innerHTML = mine.map((r) => {
      const i = race.order.indexOf(r);
      const o = r.order && race.t < r.order.until ? r.order.type : '';
      return `<div class="trow ${scene.follow === r ? 'on' : ''}" data-rid="${r.ath.id}"><span class="p">${r.done ? r.place : i + 1}</span><span class="nm">${esc(shortName(r.ath))}</span><span class="tk"><i style="width:${(r.w / r.ph.dprime) * 100}%"></i></span>
        <span class="ob">${r.done ? `<small>${fmtTime(r.time)}</small>` : `<button data-order="push" data-rid="${r.ath.id}" class="${o === 'push' ? 'on' : ''}">Push</button><button data-order="settle" data-rid="${r.ath.id}" class="${o === 'settle' ? 'on' : ''}">Settle</button>`}</span></div>`;
    }).join('');
  }

  // --- loop --------------------------------------------------------------
  function frame(now) {
    const dt = Math.min(0.1, (now - lastFrame) / 1000); lastFrame = now;
    if (!state.paused && !race.done) {
      const focus = scene.follow || P;
      if (focus && !state.autoSlowed && !focus.done && race.D - focus.s < 320 && state.speed > 2 && !(state.userSpeedAt > 0 && race.t - state.userSpeedAt < 20)) { state.autoSlowed = true; setSpeed(2, false); }
      state.acc += dt * state.speed;
      let n = 0;
      while (state.acc >= 0.1 && n++ < 60) { race.step(0.1); state.acc -= 0.1; if (race.done) break; }
      if (state.acc > 1) state.acc = 0;
    }
    scene.timeScale = state.paused ? 0 : state.speed;
    scene.frame(state.paused ? 0 : dt);
    hud(dt);
    if (P && P.done && !state.playerDoneShown) {
      state.playerDoneShown = true;
      const ov = overlay(`<div class="card"><h3>${ordinal(P.place)} · ${fmtTime(P.time)}</h3><p>${P.place === 1 ? 'You won it.' : `${fmtTime(P.time - race.results()[0].r.time)} behind the winner.`} ${race.runners.length - race.finishers.length} still out on the course.</p>
        <div class="btn-row"><button class="btn go" data-o="res">See results</button><button class="btn" data-o="watch">Watch the rest</button></div></div>`);
      ov.style.background = 'rgba(4,18,13,.25)';
      ov.onclick = (e) => {
        const o = e.target.closest('[data-o]')?.dataset.o;
        if (o === 'res') finishNow();
        if (o === 'watch') { closeOverlay(); setSpeed(16); scene.follow = race.order.find((r) => !r.done) || null; }
      };
    }
    if (race.done && !state.ended) { if (!state.doneAt) state.doneAt = now; if (now - state.doneAt > 1800) { end(); return; } }
    state.raf = requestAnimationFrame(frame);
  }
  state.raf = requestAnimationFrame(frame);
  startSequence();
  return { scene, cleanup };
}

function playerCtrls() {
  return `<div class="ctrls">
    <div class="gauge-row"><span>Effort</span><div class="gauge" title="White: your effort. Green arrow: the hardest effort you can hold to the finish."><div class="sus"></div><div class="mk"></div></div><span class="v" id="c-eff">100%</span></div>
    <div class="gauge-row"><span>Reserve</span><div class="tank" title="Anaerobic reserve. Drains above your threshold, refills below it."><i></i></div><span class="v" id="c-gas">100%</span></div>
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

function keysHelp() {
  return `<div class="keys">
    <kbd>↑ ↓</kbd><span>Push or ease your effort. Keep the white marker near the green arrow and you will empty the tank right at the line.</span>
    <kbd>Space</kbd><span>Hold to surge: a break, a hill attack or the kick. Burns your reserve fast.</span>
    <kbd>F</kbd><span>Follow the runner ahead and sit in their draft (3% cheaper).</span>
    <kbd>A</kbd><span>Auto-pace to your plan; step in whenever you like.</span>
    <kbd>← →</kbd><span>Change your line. On narrow trails you can get boxed in.</span>
    <kbd>1–6</kbd><span>Broadcast speed, 1× to 32×. <kbd>P</kbd> pauses.</span>
  </div>`;
}
