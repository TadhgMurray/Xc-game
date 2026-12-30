// The last errors of the page and the last screens it showed, for "Report a problem" (report.js). Loaded with the page, so what went wrong
// before the report was opened is in it. Kept in memory; goes nowhere unless a report is sent.

/** @type {string[]} */ export const errors = [];
/** @type {string[]} */ export const trail = [];

/** @param {unknown} m */
const note = (m) => { const t = String(m).slice(0, 300); if (errors.at(-1) === t) return; errors.push(t); if (errors.length > 8) errors.shift(); };
/** a screen shown @param {string | null} name */
export function seen(name) { if (!name || trail.at(-1) === name) return; trail.push(name.slice(0, 80)); if (trail.length > 12) trail.shift(); }

if (typeof window !== 'undefined') {
  window.addEventListener('error', (e) => note(`${e.message} @${(e.filename || '').split('/').pop()}:${e.lineno}`));
  window.addEventListener('unhandledrejection', (e) => note(`promise: ${e.reason?.message ?? e.reason}`));
}
