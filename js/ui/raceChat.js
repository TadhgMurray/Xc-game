// Chat over an online guillotine race, for those who are out of it: the last few lines over the picture, and a box to say
// something (say: null for someone only watching, who has the lines and no box). It's written only when a line comes or a button is pressed.
import { esc } from '../util.js';
import { CHAT_LEN } from '../net/protocol.js';

/** @typedef {{ p: string, nm: string, t: string }} Line */
const SHOWN = 3;

/** @param {HTMLElement} hud what it lies over @param {{ pid: string, say: ((t: string) => boolean) | null, toast: (s: string) => void }} o */
export function raceChat(hud, { pid, say, toast }) {
  const el = document.createElement('div'); el.className = 'race-chat';
  if (!say) el.classList.add('read');
  el.innerHTML = `<div class="rc-log" aria-live="polite"></div><button class="cbtn" data-rc="open">Chat</button>
    <form class="rc-say" hidden><input type="text" maxlength="${CHAT_LEN}" autocomplete="off" placeholder="Say something" aria-label="Chat"><button class="cbtn">Send</button><button type="button" class="cbtn" data-rc="close">Close</button></form>`;
  hud.appendChild(el);
  const log = /** @type {HTMLElement} */ (el.querySelector('.rc-log')), form = /** @type {HTMLFormElement} */ (el.querySelector('form'));
  const open = /** @type {HTMLElement} */ (el.querySelector('[data-rc=open]')), box = /** @type {HTMLInputElement} */ (el.querySelector('input'));
  const show = (/** @type {boolean} */ on) => { form.hidden = !on; open.hidden = on; if (on) box.focus(); else box.blur(); };
  el.onclick = (e) => { const k = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-rc]'))?.dataset.rc; if (k) show(k === 'open'); };
  box.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); show(false); } };
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!say || !box.value.trim()) return;
    if (say(box.value)) box.value = ''; else toast('One line at a time.');
  };
  return {
    /** @param {Line[]} lines */
    lines(lines) { log.innerHTML = lines.slice(-SHOWN).map((c) => `<p class="${c.p === pid ? 'me' : ''}"><b>${esc(c.nm)}</b> ${esc(c.t)}</p>`).join(''); },
    remove() { el.remove(); },
  };
}
