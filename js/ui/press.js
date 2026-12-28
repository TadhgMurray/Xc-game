// A press is never lost: where the button under the pointer is drawn again between the press and the release (a page filled in just
// then), the browser sends no click at all, and it had to be pressed twice. Its new self in the same place is clicked instead.

const buttonAt = (/** @type {EventTarget | null} */ t) => (t instanceof Element ? /** @type {HTMLElement | null} */ (t.closest('button, a, [data-go]')) : null);
/** what a button is, whichever copy of it: its id, what it is for and what it says @param {HTMLElement} b */
export const sameAs = (b) => `${b.tagName}|${b.id}|${JSON.stringify(b.dataset)}|${b.id ? '' : (b.textContent ?? '').trim()}`;

export function keepPresses(doc = document) {
  /** @type {{ b: HTMLElement, is: string } | null} */ let down = null;
  doc.addEventListener('pointerdown', (e) => { const b = e.isPrimary && !e.button ? buttonAt(e.target) : null; down = b && { b, is: sameAs(b) }; }, true);
  doc.addEventListener('pointerup', (e) => {
    const was = down; down = null;
    if (!was || was.b.isConnected) return;
    const now = buttonAt(doc.elementFromPoint(e.clientX, e.clientY));
    if (now && sameAs(now) === was.is) now.click();
  }, true);
}
