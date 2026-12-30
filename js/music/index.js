// Music: one place that decides what plays, from one of three sources, and draws its controls wherever they're
// shown (the Music page, a race's settings, the race HUD's now-playing line).
//
//   game     Harrier's own chiptune, written as it plays (soundtrack.js): calm in the menus, building through a race
//            toward the finish, a slow outro after it
//   files    your own audio files, kept in this browser (files.js)
//   spotify  your Spotify, the game a Spotify device of its own (spotify.js)
//   off
//
// It follows the game: sound.begin/update/end (audio.js) tell it a race opened, how it's going and that it closed; the
// gun, the bell and the finish duck it for a moment.

import { store, clamp, esc } from '../util.js';
import { Soundtrack } from './soundtrack.js';
import { BAND, Band, NAMES } from './band.js';
import * as F from './files.js';
import * as SP from './spotify.js';

/** @typedef {'off' | 'game' | 'files' | 'spotify'} Src */
/** @typedef {import('../sim/race.js').Race} Race */
/** @typedef {Race['runners'][number]} Runner */

const PREF = 'harrier.music2';
// in a race it's the race's own sound (feet, breathing, the crowd), with the game's music under it, or the music by itself; your own files and
// Spotify aren't played over it
/** @type {{ src: Src, vol: number, shuffle: boolean, list: { uri: string, name: string } | null, inRace: 'sound' | 'music', paused: boolean, song: string }} */
const P = { src: 'game', song: '', vol: 0.5, shuffle: true, list: null, inRace: 'sound', paused: false, ...store.get(PREF, {}) };
if (P.inRace !== 'music') P.inRace = 'sound';
if (!NAMES[P.song]) P.song = '';
delete /** @type {any} */ (P).races;
const save = () => store.set(PREF, P);

// --- state ------------------------------------------------------------------------------------------
/** @type {AudioContext | null} */ let ac = null;
/** @type {Soundtrack | Band | null} */ let st = null;
/** @type {F.Track[]} */ let tracks = [];
let fi = -1;
/** @type {number[]} */ let order = [];
/** @type {HTMLAudioElement | null} */ let el = null;
let elUrl = '';
let started = false; // sound has been tried: by itself once the page is up, or at the first press
let filesOk = false; // the browser has let your files play
/** @type {'menu' | 'race' | 'results'} */ let scene = 'menu';
let spName = '', spErr = '';
/** @type {SP.Playlist[] | null} */ let spLists = null;
let busy = '';
let spHeld = false; // Spotify paused by a race, to go on after it

// --- the game's soundtrack --------------------------------------------------------------------------
function track() {
  if (st || typeof window === 'undefined') return st;
  try {
    const A = /** @type {any} */ (globalThis).AudioContext ?? /** @type {any} */ (globalThis).webkitAudioContext;
    if (!A) return null;
    ac = new A(); const a = /** @type {AudioContext} */ (ac);
    const comp = a.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.connect(a.destination);
    st = BAND.on ? new Band(a, comp) : new Soundtrack(a, comp); if (st instanceof Band && P.song) st.choose(P.song); st.setVolume(P.vol); st.onSong = refresh; a.onstatechange = apply;
  } catch { st = null; }
  return st;
}

// --- your files ---------------------------------------------------------------------------------------
function reorder() {
  order = tracks.map((_, i) => i);
  if (P.shuffle) for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
}
function audioEl() {
  if (!el) {
    el = new globalThis.Audio(); el.volume = P.vol;
    el.addEventListener('ended', () => fileStep(1));
    el.addEventListener('play', refresh); el.addEventListener('playing', () => { filesOk = true; refresh(); }); el.addEventListener('pause', refresh);
  }
  return el;
}
async function filePlay() {
  if (!tracks.length) return;
  if (fi < 0 || fi >= tracks.length) fi = order[0] ?? 0;
  const t = tracks[fi], a = audioEl();
  if (a.dataset.id !== String(t.id)) {
    const b = await F.blob(t.id);
    if (!b) return;
    if (elUrl) URL.revokeObjectURL(elUrl);
    elUrl = URL.createObjectURL(b); a.src = elUrl; a.dataset.id = String(t.id);
  }
  a.play().catch(() => {});
  refresh();
}
/** @param {number} d */
function fileStep(d) {
  if (!tracks.length) return;
  const at = Math.max(0, order.indexOf(fi));
  fi = order[(at + d + order.length) % order.length];
  void filePlay();
}
async function loadFiles() { tracks = await F.list(); reorder(); if (fi >= tracks.length) fi = -1; refresh(); }

// --- Spotify --------------------------------------------------------------------------------------------
async function spStart() {
  if (!SP.connected()) return;
  try {
    busy = 'Connecting to Spotify…'; refresh();
    await SP.start({ volume: P.vol, error: (e) => { spErr = e; refresh(); }, change: refresh });
    spName ||= await SP.me().catch(() => '');
    spLists ??= await SP.playlists().catch(() => null);
  } catch (e) { spErr = e instanceof Error ? e.message : String(e); }
  busy = ''; refresh();
}

// --- what plays ----------------------------------------------------------------------------------------
/** whether music is wanted now: the listener's play/pause, and the scene */
const wanted = () => P.src !== 'off' && !P.paused && (P.inRace === 'music' || scene === 'menu' || both());
/** the new music plays under a race's own sound, as well as in its place */
const both = () => BAND.on && P.src === 'game';
/** start, stop and swap sources to match the choice, the scene and play/pause */
function apply() {
  if (!started) return;
  const on = wanted();
  // the game's own
  if (P.src === 'game' && on) { const s = track(); if (s) { if (ac && ac.state !== 'running') ac.resume().catch(() => {}); s.play(); } }
  else st?.pause();
  // files
  if (P.src === 'files' && on) { if (el?.paused !== false) void filePlay(); }
  else el?.pause();
  // spotify: held while it shouldn't play and let go after; never started without a pick
  if (P.src !== 'spotify' || !on) { if (SP.now && !SP.now.paused) { spHeld = P.src === 'spotify'; SP.pause(); } }
  else if (spHeld) { spHeld = false; SP.resume(); }
  refresh();
}

/** music is wanted and the browser is holding it back till the page is pressed */
const waiting = () => started && wanted() && (P.src === 'game' ? !!ac && ac.state !== 'running' : P.src === 'files' && tracks.length > 0 && !filesOk);
/** Start it, or try again. Not every press counts for a browser (a finger only as it lifts, Escape never), and a call or another app
 * can stop the sound later: so every press tries for as long as it's held back. @param {Event} [e] */
function unlock(e) {
  if (e && /** @type {Element | null} */ (e.target)?.closest?.('[data-mus]')) return; // (its own controls: their click does it)
  if (started && !waiting()) return;
  started = true;
  apply();
}

// --- the controls, drawn wherever they're asked for -------------------------------------------------------------
const playing = () => {
  if (P.paused) return false;
  if (P.src === 'game') return !!st?.playing && ac?.state === 'running';
  if (P.src === 'files') return !!el && !el.paused;
  if (P.src === 'spotify') return !!SP.now && !SP.now.paused;
  return false;
};
/** what's on, as a line @returns {string} */
function nowText() {
  if (P.src === 'game') return st ? st.name : 'Harrier soundtrack';
  if (P.src === 'files') return fi >= 0 ? tracks[fi]?.name ?? '' : tracks.length ? 'Your files' : '';
  if (P.src === 'spotify') return SP.now ? `${SP.now.title} · ${SP.now.artist}` : '';
  return '';
}
const SRC_LABEL = /** @type {Record<Src, string>} */ ({ off: 'Off', game: 'Harrier', files: 'Your files', spotify: 'Spotify' });
// (small pictures of our own: the signs for these two are color emoji on a phone)
const pix = (/** @type {string} */ d) => `<svg viewBox="0 0 12 12" width="16" height="16" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}"/></svg>`;
const QUAVERS = pix('M4 1h7v7h-1v1H8V8H7V6h1V5h2V3H5v7H4v1H2v-1H1V8h1V7h2z');
const ICON = { play: '&#9654;', pause: '&#10074;&#10074;', next: pix('M1 2h1v1h1v1h1v1h1V2h1v1h1v1h1v1h1V2h2v8H9V7H8v1H7v1H6v1H5V7H4v1H3v1H2v1H1z'), prev: pix('M11 2h-1v1H9v1H8v1H7V2H6v1H5v1H4v1H3V2H1v8h2V7h1v1h1v1h1v1h1V7h1v1h1v1h1v1h1z') };
const btn = (/** @type {string} */ act, /** @type {string} */ label, /** @type {string} */ icon, cls = 'mus-b') => `<button class="${cls}" data-mus="${act}" aria-label="${label}" title="${label}">${icon}</button>`;
function transport() {
  if (P.src === 'off') return '';
  const pp = playing() ? btn('pause', 'Pause music', ICON.pause) : btn('play', 'Play music', ICON.play);
  return `${P.src === 'game' ? '' : btn('prev', 'Previous', ICON.prev)}${pp}${P.src === 'game' && BAND.on && P.song ? '' : btn('next', P.src === 'game' ? 'New song' : 'Next', ICON.next)}`;
}
const srcSeg = () => `<div class="seg mus-src">${/** @type {Src[]} */ (['off', 'game', 'files', 'spotify']).map((s) => `<button data-mus="src" data-v="${s}" class="${P.src === s ? 'on' : ''}">${SRC_LABEL[s]}</button>`).join('')}</div>`;
const volRow = () => `<label class="mus-vol"><span class="label">Volume</span><input type="range" min="0" max="100" value="${Math.round(P.vol * 100)}" data-mus-vol></label>`;

/** the game's own songs: all of them in turn, or the one you like */
const songSeg = () => (BAND.on && P.src === 'game' ? `<div class="seg mus-src">${[['', 'All'], ...Object.entries(NAMES)].map(([id, l]) => `<button data-mus="song" data-v="${id}" class="${P.song === id ? 'on' : ''}" aria-pressed="${P.song === id}">${l}</button>`).join('')}</div>` : '');

/** the race HUD's line: what's on. The skip is in the pause (panelHtml), and N */
function hudHtml() {
  const t = P.src === 'off' || !playing() ? '' : nowText();
  return t ? `${QUAVERS}<span class="mus-np-t">${esc(t)}</span>` : '';
}
/** a race's settings: the source, play and skip, volume; the rest is on the Music page */
/** in a race: its own sound, or the music */
function raceSeg() {
  return `<div class="seg mus-seg">${[['sound', both() ? 'Race and music' : 'Race sounds'], ['music', both() ? 'Music only' : 'Music']].map(([v, l]) =>
    `<button class="${P.inRace === v ? 'on' : ''}" data-mus="inrace" data-v="${v}" aria-pressed="${P.inRace === v}">${l}</button>`).join('')}</div>`;
}
function panelHtml() {
  const t = nowText(), hear = `<span class="lbl">Hear</span>${raceSeg()}`;
  if (P.inRace !== 'music' && !both()) return `<div class="mus-panel">${hear}</div>`;
  return `<div class="mus-panel">${hear}<span class="lbl">Music</span>${srcSeg()}${songSeg()}
    <div class="mus-row">${transport()}<span class="mus-now">${esc(t)}</span></div>
    ${P.src === 'off' ? '' : volRow()}
    ${P.src === 'spotify' && !SP.now ? '<p class="muted">Pick a playlist on the Music page, from the main menu.</p>' : ''}
    ${P.src === 'files' && !tracks.length ? '<p class="muted">Add files on the Music page, from the main menu.</p>' : ''}</div>`;
}
function pageGame() {
  return `<div class="panel"><h3>Harrier soundtrack</h3>
    ${songSeg()}
    <div class="mus-row mus-big">${transport()}<span class="mus-now">${esc(nowText())}</span></div></div>`;
}
function pageFiles() {
  const list = tracks.map((t, i) => `<li class="${i === fi ? 'on' : ''}"><button class="mus-t" data-mus="pick" data-i="${i}">${esc(t.name)}</button>${btn('del', `Remove ${t.name}`, '&#10005;', 'mus-x')}</li>`.replace('data-mus="del"', `data-mus="del" data-id="${t.id}"`)).join('');
  return `<div class="panel"><h3>Your files</h3>
    <p>MP3, M4A, OGG, WAV or FLAC from this device. They're kept in this browser for next time; nothing is uploaded.</p>
    <div class="btn-row"><label class="btn">Add music files<input type="file" accept="audio/*,.mp3,.m4a,.ogg,.opus,.wav,.flac" multiple data-mus-files hidden></label>
    <button class="chip ${P.shuffle ? 'on' : ''}" data-mus="shuffle">Shuffle</button></div>
    ${tracks.length ? `<div class="mus-row mus-big">${transport()}<span class="mus-now">${esc(nowText())}</span></div><ol class="mus-list">${list}</ol>` : '<p class="muted">No files yet.</p>'}</div>`;
}
function pageSpotify() {
  const head = '<div class="panel"><h3>Spotify</h3>';
  if (!SP.clientId()) {
    return `${head}<p>To play your Spotify here, the game needs a Spotify app of its own (free, two minutes):</p>
      <ol class="mus-steps"><li>Open <b>developer.spotify.com/dashboard</b>, sign in and create an app. Tick <b>Web Playback SDK</b> and <b>Web API</b>.</li>
      <li>Add this redirect URI: <code>${esc(SP.redirectUri())}</code></li>
      <li>Under <b>User management</b>, add the Spotify account of everyone who'll listen (while the app is in development mode).</li>
      <li>Paste its <b>Client ID</b> here:</li></ol>
      <form class="mus-row" data-mus-form="id"><input type="text" name="id" placeholder="Client ID" autocomplete="off" spellcheck="false"><button class="btn" type="submit">Save</button></form>
      <p class="muted">Playing in the browser needs Spotify Premium. Nothing about your account leaves your browser except to Spotify.</p></div>`;
  }
  if (!SP.connected()) {
    return `${head}<p>Sign in with Spotify and pick a playlist; the game becomes a Spotify device called "Harrier".</p>
      ${spErr ? `<p class="mus-err">${esc(spErr)}</p>` : ''}
      <div class="btn-row"><button class="btn go" data-mus="sp-in">Connect Spotify</button><button class="chip" data-mus="sp-id">Change client ID</button></div>
      <p class="muted">Needs Spotify Premium. The sign-in leaves the game for a moment and comes back here.</p></div>`;
  }
  const lists = spLists === null ? `<p class="muted">${busy || 'Loading your playlists…'}</p>`
    : spLists.length ? `<ul class="mus-pl">${spLists.map((p) => `<li class="${P.list?.uri === p.uri ? 'on' : ''}"><button data-mus="sp-list" data-uri="${esc(p.uri)}" data-name="${esc(p.name)}">${p.image ? `<img src="${esc(p.image)}" alt="" width="40" height="40" loading="lazy">` : '<i></i>'}<span>${esc(p.name)}<small>${p.tracks} songs</small></span></button></li>`).join('')}</ul>`
      : '<p class="muted">No playlists on this account.</p>';
  return `${head}<p>Signed in${spName ? ` as <b>${esc(spName)}</b>` : ''}. ${SP.ready() ? 'The game is ready as the Spotify device "Harrier".' : busy || 'Getting the player ready…'}</p>
    ${spErr ? `<p class="mus-err">${esc(spErr)}</p>` : ''}
    <div class="mus-row mus-big">${transport()}<span class="mus-now">${esc(nowText())}</span></div>
    <div class="btn-row"><button class="chip ${P.shuffle ? 'on' : ''}" data-mus="shuffle">Shuffle</button><button class="chip" data-mus="sp-out">Disconnect</button></div>
    <h4>Your playlists</h4>${lists}</div>`;
}
function pageHtml() {
  const body = { off: '<div class="panel"><p>No music. The race sounds (feet, breathing, the crowd) are separate: Sound, in a race\'s settings.</p></div>', game: pageGame(), files: pageFiles(), spotify: pageSpotify() }[P.src];
  return `<div class="mus-page"><div><span class="label">Play</span>${srcSeg()}</div>
    ${P.src === 'off' ? '' : volRow()}
    ${P.src === 'off' ? '' : `<div><span class="label">In races</span>${raceSeg()}</div>`}
    ${body}</div>`;
}
// the title screen's button: a pixel pair of quavers, and a little level meter bouncing while something plays
const NOTE = '<svg class="mus-note" viewBox="0 0 16 16" width="28" height="28" shape-rendering="crispEdges" aria-hidden="true">'
  + '<rect x="6" y="2" width="9" height="3"/><rect x="6" y="2" width="2" height="10"/><rect x="13" y="2" width="2" height="9"/>'
  + '<rect x="2" y="12" width="6" height="2"/><rect x="3" y="11" width="4" height="4"/>'
  + '<rect x="9" y="11" width="6" height="2"/><rect x="10" y="10" width="4" height="4"/></svg>';
const fabText = () => (P.src === 'off' ? 'Music off' : waiting() ? 'Press for music' : 'Music');
function fabHtml() {
  const on = P.src !== 'off' && playing();
  return `${NOTE}<span class="mus-eq ${on ? 'on' : ''}" aria-hidden="true"><i></i><i></i><i></i></span><span class="mus-fab-l ${waiting() ? 'wait' : ''}">${fabText()}</span>`;
}
const VIEWS = { hud: hudHtml, panel: panelHtml, page: pageHtml, fab: fabHtml };
function refresh() {
  if (typeof document === 'undefined') return;
  for (const n of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-mus-view]'))) {
    const v = /** @type {keyof typeof VIEWS} */ (n.dataset.musView), h = VIEWS[v]?.();
    if (h == null || n.dataset.musHtml === h) continue;
    // the button: change it in place, so a click that began on it still lands (replacing it mid-press loses the click)
    const eq = v === 'fab' ? n.querySelector('.mus-eq') : null, lb = eq && n.querySelector('.mus-fab-l');
    if (eq && lb) { eq.classList.toggle('on', P.src !== 'off' && playing()); lb.textContent = fabText(); lb.classList.toggle('wait', waiting()); }
    else n.innerHTML = h;
    n.dataset.musHtml = h;
  }
}

// --- the listener's hand --------------------------------------------------------------------------------
/** @param {string} act @param {HTMLElement} b */
function act(act, b) {
  unlock();
  switch (act) {
    case 'src': {
      const v = /** @type {Src} */ (b.dataset.v);
      P.src = v; P.paused = false; save();
      if (v === 'files') void loadFiles();
      if (v === 'spotify') void spStart();
      apply(); return;
    }
    case 'play':
      P.paused = false; save();
      if (P.src === 'spotify') { if (SP.now) SP.resume(); else if (P.list) void SP.playList(P.list.uri, P.shuffle).catch((e) => { spErr = e.message; refresh(); }); }
      apply(); return;
    case 'inrace': P.inRace = b.dataset.v === 'music' ? 'music' : 'sound'; save(); apply(); return;
    case 'song': P.song = b.dataset.v ?? ''; P.paused = false; save(); if (st instanceof Band) st.choose(P.song); apply(); return;
    case 'pause': P.paused = true; save(); if (P.src === 'spotify') SP.pause(); apply(); return;
    case 'next':
      if (P.src === 'game') { st?.newSong(); refresh(); } else if (P.src === 'files') fileStep(1); else if (P.src === 'spotify') SP.next();
      return;
    case 'prev':
      if (P.src === 'files') { if (el && el.currentTime > 4) el.currentTime = 0; else fileStep(-1); } else if (P.src === 'spotify') SP.prev();
      return;
    case 'pick': fi = +(b.dataset.i ?? 0); P.paused = false; save(); void filePlay(); return;
    case 'del': void F.remove(+(b.dataset.id ?? 0)).then(() => { const a = el; if (a && a.dataset.id === b.dataset.id) { a.pause(); a.removeAttribute('data-id'); fi = -1; } return loadFiles(); }); return;
    case 'shuffle': P.shuffle = !P.shuffle; save(); reorder(); refresh(); return;
    case 'sp-in': SP.signIn().catch((e) => { spErr = e.message; refresh(); }); return;
    case 'sp-id': SP.setClientId(''); refresh(); return;
    case 'sp-out': SP.signOut(); spLists = null; spName = ''; refresh(); return;
    case 'sp-list': {
      P.list = { uri: b.dataset.uri ?? '', name: b.dataset.name ?? '' }; P.paused = false; save(); spErr = '';
      if (!SP.ready()) { spErr = 'The player isn\'t ready yet: give it a moment.'; refresh(); return; }
      SP.playList(P.list.uri, P.shuffle).catch((e) => { spErr = `Couldn't start it: ${e.message}`; refresh(); });
      refresh(); return;
    }
    default:
  }
}

export const music = {
  /** Once, at start: music by itself where the browser lets it, else at the first press; finish a Spotify sign-in if this is the return from one.
   * @returns {Promise<boolean>} whether this load is the return from Spotify (show the Music page) */
  async init() {
    if (typeof document === 'undefined') return false;
    for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(ev, unlock, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) unlock(); });
    // once the page has drawn, so the menu isn't held up (a press from before this ran counts too)
    const first = () => { if (!started) unlock(); };
    if ('requestIdleCallback' in globalThis) requestIdleCallback(first, { timeout: 1500 }); else setTimeout(first, 400);
    document.addEventListener('click', (e) => {
      const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-mus]'));
      if (b && b.dataset.mus) act(b.dataset.mus, b);
    });
    document.addEventListener('input', (e) => {
      const i = /** @type {HTMLInputElement} */ (e.target);
      if (i.dataset.musVol == null) return;
      P.vol = clamp(+i.value / 100, 0, 1); save();
      st?.setVolume(P.vol); if (el) el.volume = P.vol; SP.volume(P.vol);
    });
    document.addEventListener('change', (e) => {
      const i = /** @type {HTMLInputElement} */ (e.target);
      if (i.dataset.musFiles != null && i.files?.length) void F.add(i.files).then(async (n) => { await loadFiles(); if (n && P.src === 'files') { P.paused = false; save(); apply(); } });
    });
    document.addEventListener('submit', (e) => {
      const f = /** @type {HTMLFormElement} */ (e.target);
      if (f.dataset.musForm !== 'id') return;
      e.preventDefault();
      const v = String(new FormData(f).get('id') ?? '').trim();
      if (/^[0-9a-f]{32}$/i.test(v)) { SP.setClientId(v); refresh(); } else f.querySelector('input')?.setAttribute('aria-invalid', 'true');
    });
    // controls put on screen later (a race's settings, its HUD) are drawn as they arrive
    let due = false;
    new MutationObserver(() => { if (!due) { due = true; queueMicrotask(() => { due = false; refresh(); }); } }).observe(document.body, { childList: true, subtree: true });
    if (P.src === 'files') void loadFiles().then(apply);
    const r = await SP.finishSignIn().catch((e) => String(e?.message ?? e));
    if (r !== 'none') { P.src = 'spotify'; save(); if (r !== 'ok') spErr = r; else void spStart(); return true; }
    if (P.src === 'spotify') void spStart();
    return false;
  },
  refresh,
  /** a race opened @param {Race} _race */
  raceBegin(_race) { scene = 'race'; st?.setScene('race', 0.45); apply(); },
  /** a race's frame: how it's going sets the soundtrack's intensity
   * @param {{ race: Race, focus: Runner, P?: Runner | null, paused: boolean, speed?: number }} u */
  raceTick({ race, focus, P: me, paused, speed = 1 }) {
    if (!st || P.src !== 'game') return;
    if (st instanceof Band) { st.race(race, me ?? focus, { paused, speed, beside: P.inRace !== 'music' }); return; }
    const r = me ?? focus, D = race.D, toGo = D - r.s;
    if (r.done || (me && me.done)) { if (st.scene !== 'results') st.setScene('results', 0.3); return; }
    let lv = 0.45 + 0.3 * clamp(r.s / D, 0, 1);
    if (toGo < 600) lv = Math.max(lv, 0.85);
    if (toGo < 250) lv = 1;
    if (r.ctrl?.surge) lv += 0.15;
    if (paused) lv = 0.2;
    st.intensity(lv);
  },
  /** the race screen closed */
  raceEnd() { scene = 'menu'; st?.setScene('menu', 0.3); apply(); },
  /** the gun, the bell, the finish: the music dips a moment @param {number} [s] */
  duck(s) {
    st?.duck(s);
    if (el && !el.paused) { const v = P.vol; el.volume = v * 0.3; setTimeout(() => { if (el) el.volume = P.vol; }, (s ?? 1.2) * 1000); }
  },
  /** N in a race */
  next() { act('next', /** @type {any} */ ({ dataset: {} })); },
  /** whether music plays under a race's own sound */
  under: () => both() && !P.paused && P.vol > 0,
  /** whether music, not the race's own sound, plays in a race */
  inRaceMusic: () => P.src !== 'off' && P.inRace === 'music' && !P.paused,
  /** for checks in the browser */
  _debug: () => ({ src: P.src, started, playing: playing(), now: nowText(), level: st?.level ?? null, scene: st?.scene ?? null, ac, st }),
  hud: () => '<div class="mus-np" data-mus-view="hud"></div>',
  panel: () => '<div data-mus-view="panel"></div>',
  page: () => '<div data-mus-view="page"></div>',
};
