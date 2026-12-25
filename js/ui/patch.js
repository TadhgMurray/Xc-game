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

/** @type {WeakMap<Element, string[]>} what each board's rows were last made from */
const rowsOf = new WeakMap();
/** setHtml for the board, whose rows are each a div.brow: only those that differ from last time are read and compared
 * @param {Element} e @param {string} html */
export function setRows(e, html) {
  const rows = html.split(/(?=<div class="brow)/), was = rowsOf.get(e), n = rows.length;
  rowsOf.set(e, rows);
  if (was?.length !== n || e.childNodes.length !== n) { setHtml(e, html); return; }
  const at = rows.flatMap((r, i) => (r === was[i] ? [] : [i]));
  tpl ??= document.createElement('template');
  tpl.innerHTML = at.map((i) => rows[i]).join('');
  const to = [...tpl.content.childNodes], now = at.map((i) => e.childNodes[i]);
  if (to.length !== at.length) { setHtml(e, html); return; } // (a row that isn't one div)
  to.forEach((b, k) => one(now[k], b));
  tpl.innerHTML = '';
}

/** a made as b, itself if it can stay @param {ChildNode} a @param {ChildNode} b */
function one(a, b) {
  if (a.nodeName !== b.nodeName) a.replaceWith(b);
  else if (a.nodeType === 1) { attrs(/** @type {Element} */ (a), /** @type {Element} */ (b)); same(/** @type {Element} */ (a), /** @type {Element} */ (b)); }
  else if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
}

/** e's children made as those of `to` @param {Element} e @param {ParentNode} to */
function same(e, to) {
  let a = e.firstChild, b = to.firstChild;
  while (b) {
    const next = b.nextSibling;
    if (!a) { e.appendChild(b); b = next; continue; }
    const after = a.nextSibling;
    one(a, b);
    a = after; b = next;
  }
  while (a) { const after = a.nextSibling; a.remove(); a = after; }
}

/** @param {Element} a @param {Element} b */
function attrs(a, b) {
  for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  if (a.attributes.length > b.attributes.length) for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
}
