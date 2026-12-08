// "Report a problem": a short note, what was on screen and a small picture of the game, saved to
// the page database under reports/<your id>. The game never shows reports to anyone; they are
// read with Claude's own tools when the game is being worked on. Away from claude.ai (or signed
// out) a report waits on this device and goes the next time the database is there.
import { store } from '../util.js';
import { backend } from '../net/account.js';
import { q, hit } from './pageKit.js';

const KEEP = 20, WAIT_KEY = 'harrier.reportsWaiting';
/** @type {string[]} */
const errors = [];
/** @param {unknown} m */
const note = (m) => { errors.push(String(m).slice(0, 300)); if (errors.length > 8) errors.shift(); };
if (typeof window !== 'undefined') {
  window.addEventListener('error', (e) => note(`${e.message} @${(e.filename || '').split('/').pop()}:${e.lineno}`));
  window.addEventListener('unhandledrejection', (e) => note(`promise: ${e.reason?.message ?? e.reason}`));
}
/** @returns {unknown[]} */
const waiting = () => { const w = store.get(WAIT_KEY); return Array.isArray(w) ? w : []; };

// A small JPEG of the biggest visible canvas (the race or the title race), or null.
function picture() {
  try {
    const c = [...document.querySelectorAll('canvas')].filter((x) => x.width > 100 && x.offsetParent !== null)
      .sort((a, b) => b.width * b.height - a.width * a.height).at(0);
    if (!c) return null;
    const w = Math.min(480, c.width), t = document.createElement('canvas');
    t.width = w; t.height = Math.round(c.height * w / c.width);
    t.getContext('2d')?.drawImage(c, 0, 0, w, t.height);
    const url = t.toDataURL('image/jpeg', 0.6);
    return url.length < 120000 ? url : null;
  } catch { return null; }
}

/** @param {unknown[]} items */
async function send(items) {
  const b = await backend();
  if (b.kind !== 'claude') return false;
  const p = `reports/${b.uid}`;
  const had = (await b.db.get(p))?.items;
  await b.db.set(p, { items: [...(Array.isArray(had) ? had : []), ...items].slice(-KEEP), updated: Date.now() });
  return true;
}

// Try to send anything left waiting on this device.
export async function flushReports() {
  const w = waiting();
  if (!w.length) return;
  try { if (await send(w)) store.set(WAIT_KEY, []); } catch { /* try again next time */ }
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
      <p class="muted">Say what went wrong and where. Only the people making the game read it. Nobody else in the game sees it.</p>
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
      at: new Date().toISOString(), text, ctx: JSON.parse(JSON.stringify(ctx)),
      screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, ua: navigator.userAgent.slice(0, 200),
      view: store.get('harrier.viewPick') ?? null, errors: errors.slice(),
      shot: shot && /** @type {HTMLInputElement | null} */ (q('.rp-shot input', ov))?.checked ? shot : null,
    };
    /** @type {HTMLButtonElement} */ (b).disabled = true; msg.textContent = 'Sending…';
    const ok = await send([item]).catch(() => false);
    if (!ok) store.set(WAIT_KEY, [...waiting(), { ...item, shot: null }].slice(-KEEP));
    msg.textContent = ok ? 'Sent. Thanks.' : "It couldn't be sent just now, so it's kept on this device and goes the next time it can.";
    setTimeout(() => ov.remove(), ok ? 1200 : 4000);
  });
}
