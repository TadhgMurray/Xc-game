// Changing the race screen's words sixty times a second without making its nodes again: a node taken out and another put
// in its place is styled, laid out and painted afresh, and so is what stands beside it; the same node with other words
// in it is far less.

/** @param {Element} e @param {string} v */
export function setText(e, v) {
  const t = e.firstChild;
  if (t?.nodeType === 3 && !t.nextSibling) /** @type {Text} */ (t).data = v; else e.textContent = v;
}

/** @type {HTMLTemplateElement | null} */
let tpl = null;
/** e.innerHTML = html, but for the nodes that can stay: those keep their place and only what differs in them is written
 * @param {Element} e @param {string} html */
export function setHtml(e, html) {
  tpl ??= document.createElement('template');
  tpl.innerHTML = html;
  same(e, tpl.content);
  tpl.innerHTML = '';
}

/** where one row of a board ends and the next begins */
const ROW = /(?=<div class="brow)/;
/** setHtml for a board whose rows were `was`: only those that say something else are read and gone through
 * @param {Element} e @param {string} html @param {string} [was] */
export function setRows(e, html, was) {
  const A = html.split(ROW), B = was ? was.split(ROW) : [], C = e.children;
  if (A.length !== B.length || C.length !== A.length) { setHtml(e, html); return; }
  const at = []; let some = '';
  for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) { at.push(i); some += A[i]; }
  tpl ??= document.createElement('template');
  tpl.innerHTML = some;
  const T = tpl.content.children;
  for (let j = 0; j < at.length; j++) { attrs(C[at[j]], T[j]); same(C[at[j]], T[j]); }
  tpl.innerHTML = '';
}

/** e's children made as those of `to` @param {Element} e @param {ParentNode} to */
function same(e, to) {
  let a = e.firstChild, b = to.firstChild;
  while (b) {
    const next = b.nextSibling;
    if (!a) { e.appendChild(b); b = next; continue; }
    const after = a.nextSibling;
    if (a.nodeName !== b.nodeName) e.replaceChild(b, a);
    else if (a.nodeType === 1) { attrs(/** @type {Element} */ (a), /** @type {Element} */ (b)); same(/** @type {Element} */ (a), /** @type {Element} */ (b)); }
    else if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
    a = after; b = next;
  }
  while (a) { const after = a.nextSibling; a.remove(); a = after; }
}

/** @param {Element} a @param {Element} b */
function attrs(a, b) {
  for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  if (a.attributes.length > b.attributes.length) for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
}
