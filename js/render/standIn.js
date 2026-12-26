// A page for the drawing to ask of on a worker, where there is none (viewWorker.js): canvases that are never shown, where
// the workers' scripts are, what the settings are. Put in place before the drawing is loaded, so it is the same code there as
// on the page and asks for the same things.

/** @typedef {{ family: string, src: string, d: Record<string, string | undefined> }} Face */
/** @typedef {{ base: string, hrefs: Record<string, string | null>, kept: Record<string, string | null>, dpr: number, win: number[],
 *   faces: Face[], sheets: string[] }} PageFacts sheets: of fonts from another site, which the page isn't let read */

/** what a font is told beside its name and address: in a stylesheet, and to FontFace */
const TOLD = [['font-style', 'style'], ['font-weight', 'weight'], ['font-stretch', 'stretch'], ['unicode-range', 'unicodeRange']];
/** @param {(k: string) => string | undefined} v what its rule says of k @param {string} from the stylesheet's address: its own are from there @returns {Face} */
const faceOf = (v, from) => ({ family: (v('font-family') ?? '').replace(/["']/g, '').trim(), d: Object.fromEntries(TOLD.map(([k, n]) => [n, v(k)])),
  src: (v('src') ?? '').replace(/url\((["']?)([^"')]+)\1\)/g, (_m, _q, u) => `url("${new URL(u, from).href}")`) });

/** The addresses and settings the drawing asks the page for, and its fonts: sent to the worker.
 * @param {string[]} ids the links to workers' scripts @param {string[]} keys the settings @returns {PageFacts} */
export function pageFacts(ids, keys) {
  /** @type {Face[]} */ const faces = [];
  /** @type {string[]} */ const sheets = [];
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch { if (sheet.href) sheets.push(sheet.href); continue; }
    for (const r of rules) if (r instanceof CSSFontFaceRule) faces.push(faceOf((k) => r.style.getPropertyValue(k) || undefined, sheet.href ?? document.baseURI));
  }
  return { base: document.baseURI, dpr: window.devicePixelRatio || 1, win: [window.innerWidth, window.innerHeight], faces, sheets,
    hrefs: Object.fromEntries(ids.map((id) => [id, document.getElementById(id)?.getAttribute('href') ?? null])),
    kept: keptNow(keys) };
}
/** the settings as they are @param {string[]} keys @returns {Record<string, string | null>} */
export const keptNow = (keys) => Object.fromEntries(keys.map((k) => { try { return [k, localStorage.getItem(k)]; } catch { return [k, null]; } }));

/** the page's part in that @param {string} url @returns {Promise<ImageBitmap | null>} */
export const shrunk = (url) => new Promise((res) => {
  const im = new Image();
  im.onload = () => { im.decode().catch(() => {}).then(() => {
    const c = document.createElement('canvas'); c.width = c.height = SMALL;
    c.getContext('2d', { willReadFrequently: true })?.drawImage(im, 0, 0, SMALL, SMALL);
    return globalThis.createImageBitmap(c);
  }).then(res, () => res(null)); };
  im.onerror = () => res(null);
  im.src = url;
});
const SMALL = 24;

/** @param {PageFacts} f @param {(url: string) => Promise<ImageBitmap | null>} shrink */
export function standIn(f, shrink) {
  const g = /** @type {any} */ (globalThis), kept = new Map(Object.entries(f.kept));
  g.window = g; g.devicePixelRatio = f.dpr; [g.innerWidth, g.innerHeight] = f.win;
  g.HTMLCanvasElement = OffscreenCanvas; g.CanvasRenderingContext2D = OffscreenCanvasRenderingContext2D;
  g.localStorage = { getItem: (/** @type {string} */ k) => kept.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { kept.set(k, v); },
    removeItem: (/** @type {string} */ k) => { kept.delete(k); } };
  // (a canvas's style is set by some, and nothing comes of it: it is on no page)
  Object.defineProperty(OffscreenCanvas.prototype, 'style', { configurable: true, get() { return (this._style ??= {}); } });
  g.Image = function Image() { return picture(shrink); };
  g.document = { baseURI: f.base, hidden: false, fonts: g.fonts,
    getElementById: (/** @type {string} */ id) => (f.hrefs[id] ? { getAttribute: () => f.hrefs[id] } : null), querySelector: () => null,
    createElement: (/** @type {string} */ k) => { if (k !== 'canvas') throw new Error(`no ${k} on a worker`); return new OffscreenCanvas(300, 150); } };
}
/** A picture from a file, as the drawing asks for one (new Image(), then its src): a canvas with it on, which can be drawn and read as an image
 * can. But for shrunk to next to nothing (chaseGL.js photoTintSteps): the browser does that to an image in a way of its own, a shade
 * off a canvas's, so the page is asked for that. @param {(url: string) => Promise<ImageBitmap | null>} shrink */
function picture(shrink) {
  const c = /** @type {any} */ (new OffscreenCanvas(1, 1));
  c.decode = () => Promise.resolve();
  Object.defineProperty(c, 'src', { set(/** @type {string} */ u) {
    const whole = fetch(u).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); }).then((b) => globalThis.createImageBitmap(b));
    Promise.all([whole, shrink(u)]).then(([im, small]) => {
      if (small) c.small = small;
      c.width = im.width; c.height = im.height; c.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0); im.close();
      c.onload?.();
    }).catch(() => c.onerror?.());
  } });
  return c;
}

/** The page's fonts, here too; those of Latin letters waited for (a sign lettered before they came would stay so). @param {PageFacts} f */
export async function loadFonts({ faces, sheets }) {
  const own = /** @type {any} */ (globalThis).fonts;
  if (!own || typeof FontFace === 'undefined') return;
  const more = await Promise.all(sheets.map((u) => fetch(u).then((r) => r.text()).then((css) => facesIn(css, u)).catch(() => [])));
  await Promise.all([...faces, ...more.flat()].map(async ({ family, src, d }) => {
    const face = new FontFace(family, src, Object.fromEntries(Object.entries(d).filter((e) => e[1])));
    own.add(face);
    if (hasLetters(d.unicodeRange)) await face.load().catch(() => {}); // (the browser's own instead, as on the page)
  }));
}
/** whether a font has the plain letters, by the range it says: files start at U+0, U+20 or anywhere below A @param {string} [range] */
export const hasLetters = (range) => !range || range.split(',').some((r) => { const m = /U\+([\da-f]+)(?:-([\da-f]+))?/i.exec(r), a = parseInt(m?.[1] ?? '', 16), b = parseInt(m?.[2] ?? m?.[1] ?? '', 16); return a <= 65 && b >= 65; });
/** the fonts a stylesheet has @param {string} css @param {string} from its address @returns {Face[]} */
export const facesIn = (css, from) => [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => faceOf((k) => new RegExp(`(?:^|[;\\s])${k}\\s*:\\s*([^;]+)`).exec(m[1])?.[1].trim(), from));
