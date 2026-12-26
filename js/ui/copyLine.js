// A line of text copied from a button, to send to someone: or, where the browser won't, shown to be selected.

/** @param {HTMLElement} b the button (it says so) @param {string} text @param {string} [label] what it is */
export async function copyLine(b, text, label = 'Your result, to copy') {
  const was = b.dataset.was ?? (b.dataset.was = b.textContent ?? ''), row = b.closest('.btn-row, .mp-code') ?? b;
  /** @param {string} s */
  const say = (s) => { b.textContent = s; setTimeout(() => { b.textContent = was; }, 2500); };
  try { await navigator.clipboard.writeText(text); say('Copied'); return true; } catch { /* not allowed here: the old way, or by hand */ }
  const had = row.nextElementSibling;
  let box = /** @type {HTMLTextAreaElement | null} */ (had?.matches('.copy-line') ? had : null);
  if (!box) { box = document.createElement('textarea'); box.className = 'copy-line'; box.readOnly = true; box.rows = 3; box.setAttribute('aria-label', label); row.after(box); }
  box.value = text; box.focus(); box.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* by hand, then */ }
  say(ok ? 'Copied' : 'Select it below');
  return ok;
}
