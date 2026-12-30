// "Report a problem": a short note, what was on screen and a small picture of the game. On the game's own site it goes to its server
// (server/reports.mjs), and the owner reads it on the stats page; on claude.ai, to the page database under reports/<your id>. The game
// never shows reports to anyone. One that can't be sent waits on this device and goes the next time the menu is open.
import { store } from '../util.js';
import { backend, accountBase } from '../net/account.js';
import { q, hit } from './pageKit.js';
import { errors, trail } from './errorLog.js';

const KEEP = 20, WAIT_KEY = 'harrier.reportsWaiting';
/** @returns {any[]} */
const waiting = () => { const w = store.get(WAIT_KEY); return Array.isArray(w) ? w : []; };
const newKey = () => [...crypto.getRandomValues(new Uint8Array(14))].map((x) => (x % 36).toString(36)).join('');

// A small JPEG of the canvases on show as they lie over each other (the race's picture is two of them, one of which may be empty, and its map
// and hills are their own), or null.
function picture() {
  try {
    const on = [...document.querySelectorAll('canvas')].filter((x) => x.width && x.height && x.offsetParent !== null && !x.closest('.overlay, #modal')).map((c) => ({ c, r: c.getBoundingClientRect() }));
    const big = on.reduce((/** @type {typeof on[0] | null} */ a, x) => (!a || x.r.width * x.r.height > a.r.width * a.r.height ? x : a), null)?.r;
    if (!big || big.width < 100) return null;
    const k = Math.min(1, 640 / big.width, 640 / big.height), t = document.createElement('canvas'), x = t.getContext('2d');
    t.width = Math.round(big.width * k); t.height = Math.round(big.height * k);
    if (!x) return null;
    x.fillStyle = '#14182a'; x.fillRect(0, 0, t.width, t.height);
    for (const { c, r } of on) x.drawImage(c, (r.left - big.left) * k, (r.top - big.top) * k, r.width * k, r.height * k);
    for (const q of [0.7, 0.5, 0.3]) { const url = t.toDataURL('image/jpeg', q); if (url.length < 120000) return url; }
    return null;
  } catch { return null; }
}

/** Send one. False: not now, so keep it. (Turned down for good is as good as sent: it would be turned down every time.) @param {any} item @returns {Promise<boolean>} */
async function send(item) {
  const base = accountBase();
  if (base) {
    const r = await fetch(`${base}api/report`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...item, key: item.key ?? newKey() }), signal: AbortSignal.timeout?.(15000) });
    return r.ok || r.status === 400 || r.status === 413;
  }
  const b = await backend();
  if (b.kind !== 'claude') return false;
  const p = `reports/${b.uid}`, had = (await b.db.get(p))?.items;
  await b.db.set(p, { items: [...(Array.isArray(had) ? had : []), item].slice(-KEEP), updated: Date.now() });
  return true;
}

let busy = false;
/** Try to send anything left waiting on this device, one at a time. */
export async function flushReports() {
  if (busy) return;
  busy = true;
  try { for (let w = waiting(); w.length; w = waiting()) { if (!(await send(w[0]))) break; store.set(WAIT_KEY, waiting().slice(1)); } } catch { /* try again next time */ }
  busy = false;
}

/** @param {object} [ctx] what the player was doing, e.g. { screen: 'race', course: 'holyrood', t: 312 } */
export function openReport(ctx = {}) {
  q('.report-ov')?.remove();
  const shot = picture();
  const ov = document.createElement('div');
  ov.className = 'overlay report-ov';
  ov.innerHTML = `<div class="card sheetc report">
    <div class="st-head plain"><h3>Report a problem</h3></div>
    <div class="st-body">
      <p class="muted">Say what went wrong and where. Only the people making the game will see it.</p>
      <textarea maxlength="2000" rows="5" placeholder="What happened?"></textarea>
      ${shot ? `<label class="rp-shot"><input type="checkbox" checked> Include a picture of the screen<img src="${shot}" alt=""></label>` : ''}
      <p class="rp-msg muted" aria-live="polite"></p>
    </div>
    <div class="st-foot"><button class="btn go" data-r="send">Send</button><button class="btn ghost" data-r="close">Cancel</button></div></div>`;
  document.body.appendChild(ov);
  const ta = /** @type {HTMLTextAreaElement} */ (q('textarea', ov)), msg = /** @type {HTMLElement} */ (q('.rp-msg', ov));
  ta.focus();
  ov.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') ov.remove(); }); // typing doesn't steer the race
  ov.addEventListener('click', async (e) => {
    const b = hit(e, '[data-r]'), r = b?.dataset.r;
    if (r === 'close' || e.target === ov) return ov.remove();
    if (!b || r !== 'send') return;
    const text = ta.value.trim();
    if (!text) { msg.textContent = 'Write a line about what went wrong first.'; return; }
    const item = {
      key: newKey(), at: new Date().toISOString(), text, ctx: JSON.parse(JSON.stringify(ctx)),
      screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, ua: navigator.userAgent.slice(0, 200),
      view: store.get('harrier.viewPick') ?? null, errors: errors.slice(), trail: trail.slice(),
      build: (/** @type {HTMLScriptElement | null} */ (q('script[type=module][src]'))?.src ?? '').split('/').pop(),
      shot: shot && /** @type {HTMLInputElement | null} */ (q('.rp-shot input', ov))?.checked ? shot : null,
    };
    /** @type {HTMLButtonElement} */ (b).disabled = ta.disabled = true; msg.textContent = 'Sending…';
    const ok = await send(item).catch(() => false);
    if (!ok) store.set(WAIT_KEY, [...waiting(), { ...item, shot: null }].slice(-KEEP));
    msg.textContent = ok ? 'Sent. Thanks.' : "It couldn't be sent now. It's saved on this device and will go by itself next time you're on the menu.";
    /** @type {HTMLElement} */ (q('[data-r=close]', ov)).textContent = 'Close';
    setTimeout(() => ov.remove(), ok ? 1200 : 4000);
  });
}
