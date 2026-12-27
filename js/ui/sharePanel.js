// The panel a Share button opens: the picture, made here from the race just run, and a link that shows the same picture where it is sent and puts
// whoever opens it in the same race. Where the server has no links to give (it is older than this, or there is none, or no connection), there is
// still the picture, and the game's plain address.

import { cardOf, wordsOf, KEPT_DAYS, TALL, WIDE } from '../game/shareCard.js';
import { accountBase, api } from '../net/account.js';
import { claudeUse } from '../net/config.js';
import { copyLine } from './copyLine.js';
import { drawCard } from './shareDraw.js';
import { FinishCamera } from './finishPic.js';
import { holdAhead } from './aheadMeet.js';
import { gameLink } from './share.js';
import { $ } from './screenTypes.js';

/** @typedef {import('./share.js').ToShare} ToShare */
/** @typedef {{ im: any, arch: number[] | null }} Pic */

/** links had already, so the same race is one link however often it is shared @type {WeakMap<object, Promise<string>>} */ const had = new WeakMap();
/** the race of the day's, by the day and how it went @type {Map<string, Promise<string>>} */ const days = new Map();

/** the race itself, small enough to send, for whoever opens the link: with your runner's name left off (they put their own on) @param {ToShare} x */
function again(x) {
  const { race } = x;
  if (!race || !x.note) return {};
  const note = { ...x.note, R: [...x.note.R] };
  const me = [...note.R[note.me]]; me[9] = 'Your'; me[10] = 'Runner'; note.R[note.me] = me;
  return { note, col: note.tm.map((id) => { const c = race.teams[id]?.colors ?? []; return [0, 1].map((i) => (/^#[0-9a-f]{6}$/i.test(c[i] ?? '') ? c[i] : ['#888888', '#ffffff'][i])); }) };
}
/** its link, asked for once; '' where there is none to be had @param {ToShare} x @returns {Promise<string>} */
function linkOf(x) {
  const key = JSON.stringify(x.s), was = x.race ? had.get(x.race) : days.get(key);
  if (was) return was;
  const p = (async () => {
    const base = claudeUse() ? '' : accountBase();
    if (!base) return '';
    try {
      const r = await Promise.race([api({ base }, 'POST', 'share', { s: x.s, ...again(x) }), new Promise((f) => { setTimeout(() => f(null), 8000); })]);
      return typeof r?.id === 'string' && /^[0-9a-z]{12}$/.test(r.id) ? `${base}api/r/${r.id}` : '';
    } catch (e) { console.warn('no link', e); return ''; }
  })();
  const keep = (/** @type {boolean} */ on) => { if (x.race) { if (on) had.set(x.race, p); else had.delete(x.race); } else if (on) days.set(key, p); else days.delete(key); };
  keep(true); void p.then((l) => { if (!l) keep(false); }); // (asked again the next time)
  return p;
}
/** a picture of the finish made ahead, for a race with none of its own @param {string} id @returns {Promise<Pic | null>} */
async function stock(id) {
  const im = new Image();
  im.src = `img/finish/${id}.png`;
  try { await im.decode(); } catch { return id === 'any' ? null : stock('any'); }
  const all = await fetch('img/finish/arch.json').then((r) => r.json()).catch(() => ({}));
  return { im, arch: all[id] ?? null };
}
const blobOf = (/** @type {HTMLCanvasElement} */ c) => /** @type {Promise<Blob | null>} */ (new Promise((r) => { c.toBlob(r, 'image/png'); }));

/** @param {ToShare} x */
export function sharePanel(x) {
  const c = cardOf(/** @type {any} */ (x.s)), words = wordsOf(c), back = /** @type {HTMLElement | null} */ (document.activeElement), phone = matchMedia('(pointer: coarse)').matches, box = document.createElement('div');
  const cam = x.race && x.who && !c.hide ? new FinishCamera(x.race, x.who, x.tape) : null, resume = holdAhead();
  box.className = 'modal share'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Share your race');
  box.innerHTML = `<div class="card"><h3>Share your race</h3><div class="sh-pic"><p class="race-load">Drawing it…</p></div>
    <div class="btn-row"><button class="btn go" data-sh="send" hidden>Share</button><button class="btn" data-sh="copy">Copy link</button><button class="btn" data-sh="save" disabled>Save picture</button><button class="btn" data-sh="tall" aria-pressed="false" disabled>Tall picture</button><button class="btn ghost" data-sh="close">Close</button></div>
    <p class="muted sh-say" aria-live="polite"></p></div>`;
  let link = '', open = true, tall = false, /** @type {HTMLCanvasElement | null} */ cv = null, /** @type {File | null} */ file = null, turn = 0;
  const btn = (/** @type {string} */ k) => /** @type {HTMLButtonElement} */ ($(`[data-sh=${k}]`, box)), say = (/** @type {string} */ t) => { $('.sh-say', box).textContent = t; };
  /** @type {Record<string, HTMLCanvasElement>} */ const drawn = {};
  const canSend = () => { try { return !!navigator.share && phone && !!file && (navigator.canShare?.({ files: [file] }) ?? false); } catch { return false; } };

  async function draw() {
    const n = ++turn, k = tall ? 'tall' : 'wide', size = tall ? TALL : WIDE;
    if (!drawn[k]) {
      for (const b of ['save', 'tall']) btn(b).disabled = true;
      const pic = (await cam?.take(size)) ?? (open ? await stock(c.hide ? 'any' : c.c) : null);
      if (!open) return;
      drawn[k] = await drawCard(c, pic, tall);
      if (pic && 'close' in pic.im) pic.im.close();
    }
    if (n !== turn || !open) return;
    cv = drawn[k]; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', `${words}. ${c.course}`);
    $('.sh-pic', box).replaceChildren(cv);
    const b = await blobOf(cv);
    if (n !== turn || !open) return;
    file = b && new File([b], `harrier-${c.name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'race'}.png`, { type: 'image/png' });
    btn('save').disabled = btn('tall').disabled = false;
    const sheet = phone && !!navigator.share; btn('send').hidden = !sheet; btn('copy').classList.toggle('go', !sheet);
  }
  async function send() {
    const url = link || gameLink(), text = `${words}. ${c.course}`;
    try { await navigator.share(canSend() && file ? { files: [file], text: `${text} ${url}` } : { title: words, text, url }); } catch (e) {
      if (/** @type {Error} */ (e)?.name !== 'AbortError') void copyLine(btn('copy'), url, 'The link, to copy'); // (no share sheet after all)
    }
  }
  function save() {
    if (!file) return;
    const a = document.createElement('a'), u = URL.createObjectURL(file);
    a.href = u; a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => { URL.revokeObjectURL(u); }, 30000);
  }
  function close() {
    if (!open) return;
    open = false; cam?.close(); resume?.(); box.remove(); document.removeEventListener('keydown', onKey, true); look.disconnect();
    back?.focus?.({ preventScroll: true });
  }
  /** @param {KeyboardEvent} e */
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') return;
    const L = /** @type {HTMLElement[]} */ ([...box.querySelectorAll('button:not([hidden]):not([disabled])')]), i = L.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    e.preventDefault(); L[(i + (e.shiftKey ? -1 : 1) + L.length) % L.length]?.focus();
  }
  box.onclick = (e) => {
    const t = /** @type {HTMLElement} */ (e.target), k = t === box ? 'close' : t.closest('[data-sh]')?.getAttribute('data-sh');
    if (k === 'close') close();
    else if (k === 'copy') void copyLine(btn('copy'), link || gameLink(), 'The link, to copy');
    else if (k === 'save') save();
    else if (k === 'send') void send();
    else if (k === 'tall') { tall = !tall; btn('tall').textContent = tall ? 'Wide picture' : 'Tall picture'; void draw().catch(fail); }
  };
  const fail = (/** @type {unknown} */ e) => { console.warn('share picture', e); if (open) $('.sh-pic', box).innerHTML = '<p class="race-load">The picture couldn’t be drawn.</p>'; };
  document.addEventListener('keydown', onKey, true); document.body.append(box);
  // (another page put up behind it: it goes too)
  const page = document.querySelector('.screen.on')?.firstElementChild, look = new MutationObserver(() => { if (page && !page.isConnected) close(); });
  look.observe(document.querySelector('.screen.on') ?? document.body, { childList: true });
  btn('copy').classList.add('go'); btn('copy').disabled = true; btn('copy').focus({ preventScroll: true });
  void linkOf(x).then((l) => {
    link = l; if (!open) return;
    btn('copy').disabled = false;
    if (!/** @type {HTMLElement | null} */ (document.activeElement)?.closest('.share')) btn('copy').focus({ preventScroll: true });
    if (l) say(`Anyone with the link sees this picture and can race ${x.note || x.s.day != null ? 'it' : 'the course'}. The link works for ${KEPT_DAYS} days.${c.hide ? ' It doesn’t say which course until the day is over.' : ''}`);
    else say('No link to this race right now, so the link goes to the game. The picture is yours to save.');
  });
  void draw().catch(fail);
}
