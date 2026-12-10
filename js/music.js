// Music while you play: your own audio files, kept in this browser (IndexedDB) so they're there next time, or a
// Spotify link played in Spotify's own embedded player. A dock in the corner holds it, outside every screen, so it
// plays on through menus and races; open it from the title's Music button or a race's settings.
//
// Nothing is uploaded: the files stay in this browser. A Spotify link loads Spotify's player from Spotify; it plays
// whole tracks for someone signed in to Spotify in this browser, previews otherwise.

import { store, clamp } from './util.js';

const PREF = 'harrier.music';
/** @typedef {{ id: number, name: string }} Track */
/** @type {{ vol: number, shuffle: boolean, spotify: string, src: 'files' | 'spotify' }} */
const prefs = { vol: 0.6, shuffle: false, spotify: '', src: 'files', ...store.get(PREF, {}) };
const save = () => store.set(PREF, prefs);

/** @type {Track[]} */
let tracks = [];
let idx = -1, open = false, ready = false;
/** @type {HTMLAudioElement | null} */
let audio = null;
/** @type {HTMLElement | null} */
let dock = null;
let url = '';
/** @type {number[]} the shuffled order, as indexes into tracks */
let order = [];

// --- the files, in IndexedDB ----------------------------------------------------------------------
/** @type {Promise<IDBDatabase | null> | null} */
let dbP = null;
function db() {
  return (dbP ??= new Promise((res) => {
    try {
      const rq = globalThis.indexedDB.open('harrier-music', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('tracks', { keyPath: 'id', autoIncrement: true });
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
    } catch { res(null); }
  }));
}
/** @template T @param {'readonly' | 'readwrite'} mode @param {(s: IDBObjectStore) => IDBRequest<T>} fn
 * @returns {Promise<T | null>} */
async function tx(mode, fn) {
  const d = await db();
  if (!d) return null;
  return new Promise((res) => {
    try {
      const rq = fn(d.transaction('tracks', mode).objectStore('tracks'));
      rq.onsuccess = () => res(rq.result); rq.onerror = () => res(null);
    } catch { res(null); }
  });
}
async function loadList() {
  /** @type {{ id: number, name: string }[]} */
  const all = /** @type {any} */ (await tx('readonly', (s) => s.getAll())) ?? [];
  tracks = all.map((t) => ({ id: t.id, name: t.name }));
  reorder();
}
/** @param {FileList | File[]} files */
async function addFiles(files) {
  let n = 0;
  for (const f of files) {
    if (!f.type.startsWith('audio/') && !/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i.test(f.name)) continue;
    const id = await tx('readwrite', (s) => s.add({ name: f.name.replace(/\.[^.]+$/, ''), blob: f }));
    if (id != null) n++;
  }
  await loadList();
  if (n && prefs.src === 'files' && (!audio || audio.paused)) { idx = order[0] ?? 0; play(); }
  render();
  return n;
}
/** @param {number} id */
async function remove(id) {
  const was = tracks[idx]?.id;
  await tx('readwrite', (s) => s.delete(id));
  await loadList();
  if (was === id) { stop(); idx = -1; }
  else idx = tracks.findIndex((t) => t.id === was);
  render();
}

// --- playing ------------------------------------------------------------------------------------
function reorder() {
  order = tracks.map((_, i) => i);
  if (prefs.shuffle) for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
}
function player() {
  if (!audio) {
    audio = new globalThis.Audio();
    audio.preload = 'auto';
    audio.volume = prefs.vol;
    audio.addEventListener('ended', () => next(1));
    audio.addEventListener('play', render); audio.addEventListener('pause', render);
  }
  return audio;
}
async function play() {
  if (!tracks.length) return;
  if (idx < 0 || idx >= tracks.length) idx = order[0] ?? 0;
  const t = tracks[idx], a = player();
  if (a.dataset.id !== String(t.id)) {
    const rec = /** @type {{ blob: Blob } | null} */ (await tx('readonly', (s) => s.get(t.id)));
    if (!rec) return;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(rec.blob);
    a.src = url; a.dataset.id = String(t.id);
  }
  a.play().catch(() => {});
  render();
}
function stop() { audio?.pause(); }
/** @param {number} d +1 or -1 */
function next(d) {
  if (!tracks.length) return;
  const at = Math.max(0, order.indexOf(idx));
  idx = order[(at + d + order.length) % order.length];
  play();
}

// --- Spotify ------------------------------------------------------------------------------------
/** a Spotify link or URI as the address of its embedded player, or '' @param {string} s */
export function spotifyEmbed(s) {
  const m = s.trim().match(/(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?|spotify:)(track|album|playlist|artist|episode|show)[/:]([A-Za-z0-9]{10,})/);
  return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}?utm_source=generator&theme=0` : '';
}

// --- the dock -------------------------------------------------------------------------------------
const esc = (/** @type {string} */ s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
const playing = () => !!audio && !audio.paused;

function render() {
  if (!dock) return;
  const has = prefs.src === 'spotify' ? !!prefs.spotify : tracks.length > 0;
  dock.classList.toggle('open', open);
  dock.hidden = !open && !has;
  let now = prefs.src === 'spotify' ? 'Spotify' : '';
  if (prefs.src === 'files' && idx >= 0) now = tracks[idx]?.name ?? '';
  const ctl = prefs.src === 'files' && tracks.length
    ? `<button class="mu-b" data-mu="prev" aria-label="Previous track">&#9198;</button>`
      + `<button class="mu-b" data-mu="toggle" aria-label="${playing() ? 'Pause' : 'Play'}">${playing() ? '&#9208;' : '&#9654;'}</button>`
      + `<button class="mu-b" data-mu="next" aria-label="Next track">&#9197;</button>` : '';
  const bar = `<div class="mu-bar"><button class="mu-b mu-note" data-mu="open" aria-label="Music" title="Music">&#9835;</button>`
    + `<span class="mu-now">${esc(now)}</span>${ctl}${open ? '<button class="mu-b" data-mu="close" aria-label="Close">&#10005;</button>' : ''}</div>`;
  const list = tracks.map((t, i) => `<li class="${i === idx ? 'on' : ''}"><button class="mu-t" data-mu="pick" data-i="${i}">${esc(t.name)}</button>`
    + `<button class="mu-x" data-mu="del" data-id="${t.id}" aria-label="Remove ${esc(t.name)}">&#10005;</button></li>`).join('');
  const body = !open ? '' : `<div class="mu-body">
    <div class="mu-src"><button class="chip ${prefs.src === 'files' ? 'on' : ''}" data-mu="src" data-v="files">Your files</button>`
    + `<button class="chip ${prefs.src === 'spotify' ? 'on' : ''}" data-mu="src" data-v="spotify">Spotify</button></div>
    ${prefs.src === 'files' ? `
      <label class="btn mu-add">Add music files<input type="file" accept="audio/*,.mp3,.m4a,.ogg,.opus,.wav,.flac" multiple data-mu-files hidden></label>
      <p class="mu-note-t">They stay in this browser, nothing is uploaded.</p>
      ${tracks.length ? `<ol class="mu-list">${list}</ol>` : ''}
      <div class="mu-row"><button class="chip ${prefs.shuffle ? 'on' : ''}" data-mu="shuffle">Shuffle</button>`
        + `<input type="range" min="0" max="100" value="${Math.round(prefs.vol * 100)}" data-mu-vol aria-label="Music volume"></div>`
    : `
      <form class="mu-row" data-mu-form><input type="text" name="sp" placeholder="Paste a Spotify playlist, album or song link" value="${esc(prefs.spotify)}" autocomplete="off" spellcheck="false">`
        + `<button class="btn" type="submit">Load</button></form>
      <p class="mu-note-t">Plays whole songs if you're signed in to Spotify in this browser, 30-second previews if not. Use its own play button below.</p>`}
  </div>`;
  // the Spotify player is made once and kept, out of sight when the dock is shut, so it plays on
  dock.querySelector('.mu-ui')?.remove();
  dock.insertAdjacentHTML('afterbegin', `<div class="mu-ui">${bar}${body}</div>`);
  const fr = /** @type {HTMLIFrameElement | null} */ (dock.querySelector('iframe'));
  const src = prefs.src === 'spotify' ? spotifyEmbed(prefs.spotify) : '';
  if (!src) fr?.remove();
  else if (!fr) dock.insertAdjacentHTML('beforeend', `<iframe class="mu-sp" title="Spotify player" src="${src}" height="152"`
    + ' allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>');
  else if (fr.src !== src) fr.src = src;
  dock.classList.toggle('sp-hide', !open);
}

/** @param {Event} e */
function onClick(e) {
  const t = /** @type {HTMLElement} */ (e.target);
  if (t.closest('[data-music-open]')) { open = true; render(); return; }
  const b = /** @type {HTMLElement | null} */ (t.closest('[data-mu]'));
  if (!b || !dock?.contains(b)) return;
  switch (b.dataset.mu) {
    case 'open': open = !open; break;
    case 'close': open = false; break;
    case 'toggle': if (playing()) stop(); else void play(); return;
    case 'next': next(1); return;
    case 'prev': if (audio && audio.currentTime > 4) { audio.currentTime = 0; return; } next(-1); return;
    case 'pick': idx = +(b.dataset.i ?? 0); void play(); return;
    case 'del': void remove(+(b.dataset.id ?? 0)); return;
    case 'shuffle': prefs.shuffle = !prefs.shuffle; save(); reorder(); break;
    case 'src': prefs.src = b.dataset.v === 'spotify' ? 'spotify' : 'files'; save(); if (prefs.src === 'spotify') stop(); break;
    case undefined: default: return;
  }
  render();
}

export const music = {
  init() {
    if (ready || typeof document === 'undefined') return;
    ready = true;
    dock = document.createElement('div');
    dock.id = 'music-dock'; dock.hidden = true;
    document.body.append(dock);
    document.addEventListener('click', onClick);
    dock.addEventListener('change', (e) => {
      const i = /** @type {HTMLInputElement} */ (e.target);
      if (i.dataset.muFiles != null && i.files?.length) void addFiles(i.files);
    });
    dock.addEventListener('input', (e) => {
      const i = /** @type {HTMLInputElement} */ (e.target);
      if (i.dataset.muVol != null) { prefs.vol = clamp(+i.value / 100, 0, 1); if (audio) audio.volume = prefs.vol; save(); }
    });
    dock.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = String(new FormData(/** @type {HTMLFormElement} */ (e.target)).get('sp') ?? '');
      if (v && !spotifyEmbed(v)) { const inp = dock?.querySelector('input[name=sp]'); inp?.setAttribute('aria-invalid', 'true'); return; }
      prefs.spotify = v.trim(); save(); render();
    });
    // keys typed into the dock stay there: the race reads M, the arrows and space
    dock.addEventListener('keydown', (e) => e.stopPropagation());
    loadList().then(render).catch(() => {});
  },
  // the button that opens the dock, for a race's settings
  button() { return '<button class="chip" data-music-open>Music</button>'; },
};
