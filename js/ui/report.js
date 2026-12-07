// "Report a problem": a short note, what was on screen and a small picture of the game, saved to
// the page database under reports/<your id>. The game never shows reports to anyone; they are
// read with Claude's own tools when the game is being worked on. Away from claude.ai (or signed
// out) a report waits on this device and goes the next time the database is there.
import { esc, store } from '../util.js';
import { backend } from '../net/account.js';

const KEEP = 20, WAIT_KEY = 'harrier.reportsWaiting';
const errors = [];
const note = (m) => { errors.push(String(m).slice(0, 300)); if (errors.length > 8) errors.shift(); };
if (typeof window !== 'undefined') {
  window.addEventListener('error', (e) => note(`${e.message} @${(e.filename || '').split('/').pop()}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => note(`promise: ${e.reason?.message || e.reason}`));
}

// A small JPEG of the biggest visible canvas (the race or the title race), or null.
function picture() {
  try {
    const cvs = [...document.querySelectorAll('canvas')].filter((c) => c.width > 100 && c.offsetParent !== null);
    const c = cvs.sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (!c) return null;
    const w = Math.min(480, c.width), h = Math.round(c.height * w / c.width);
    const t = document.createElement('canvas'); t.width = w; t.height = h;
    t.getContext('2d').drawImage(c, 0, 0, w, h);
    const url = t.toDataURL('image/jpeg', 0.6);
    return url.length < 120000 ? url : null;
  } catch { return null; }
}

async function send(items) {
  const b = await backend();
  if (b.kind !== 'claude') return false;
  const p = `reports/${b.uid}`;
  const had = (await b.db.get(p))?.items;
  const list = [...(Array.isArray(had) ? had : []), ...items].slice(-KEEP);
  await b.db.set(p, { items: list, updated: Date.now() });
  return true;
}

// Try to send anything left waiting on this device.
export async function flushReports() {
  const w = store.get(WAIT_KEY);
  if (!Array.isArray(w) || !w.length) return;
  try { if (await send(w)) store.set(WAIT_KEY, []); } catch { /* try again next time */ }
}

// ctx: what the player was doing, e.g. { screen: 'race', course: 'holyrood', t: 312 }
export function openReport(ctx = {}) {
  document.querySelector('.report-ov')?.remove();
  const shot = picture();
  const ov = document.createElement('div');
  ov.className = 'overlay report-ov';
  ov.innerHTML = `<div class="card sheetc report">
    <div class="st-head"><h3>Report a problem</h3></div>
    <div class="st-body">
      <p class="muted">Say what went wrong and where. This goes to Claude, who works on the game. It isn't shown to anyone in the game.</p>
      <textarea maxlength="2000" rows="5" placeholder="What happened?"></textarea>
      ${shot ? `<label class="rp-shot"><input type="checkbox" checked> Include a picture of the screen<img src="${shot}" alt=""></label>` : ''}
      <p class="rp-msg muted" aria-live="polite"></p>
    </div>
    <div class="st-foot"><button class="btn go" data-r="send">Send</button><button class="btn ghost" data-r="close">Cancel</button></div></div>`;
  document.body.appendChild(ov);
  const ta = ov.querySelector('textarea'); ta.focus();
  ov.addEventListener('keydown', (e) => e.stopPropagation()); // typing doesn't steer the race
  ov.addEventListener('click', async (e) => {
    const r = e.target.closest('[data-r]')?.dataset.r;
    if (r === 'close' || e.target === ov) return ov.remove();
    if (r !== 'send') return;
    const text = ta.value.trim();
    const msg = ov.querySelector('.rp-msg');
    if (!text) { msg.textContent = 'Write a line about what went wrong first.'; return; }
    const item = {
      at: new Date().toISOString(), text,
      ctx: JSON.parse(JSON.stringify(ctx)),
      screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, ua: navigator.userAgent.slice(0, 200),
      view: store.get('harrier.viewPick') ?? null, errors: errors.slice(),
      shot: shot && ov.querySelector('.rp-shot input')?.checked ? shot : null,
    };
    e.target.disabled = true; msg.textContent = 'Sending…';
    let ok = false;
    try { ok = await send([item]); } catch { ok = false; }
    if (!ok) { const w = store.get(WAIT_KEY); store.set(WAIT_KEY, [...(Array.isArray(w) ? w : []), { ...item, shot: null }].slice(-KEEP)); }
    msg.textContent = ok ? 'Sent. Thanks.' : "Couldn't send it from here, so it's saved on this device and will go next time the game is opened on claude.ai.";
    setTimeout(() => ov.remove(), ok ? 1200 : 4000);
  });
}
