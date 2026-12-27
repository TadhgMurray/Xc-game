// Over the picture of an attempt: the strip that says when to press and let go, how a beat was hit, and what it came to.
import * as R from '../field/rules.js';
import { say } from '../field/base.js';

/** @typedef {import('../field/act.js').Act} Act */
/** @typedef {import('../field/act.js').Due} Due */
/** @typedef {import('../field/stage.js').Stage} Stage */
const GOLD = '#ffd23f', GREEN = '#5dff6a', H = 58;

/** @param {Stage} S @param {Act} act @param {string} keys what the button is called */
export function overPicture(S, act, keys) {
  const { x, Wu: W, Hu: Hh } = S, L = act.lane(); x.setTransform(S.u, 0, 0, S.u, 0, 0); if (L) strip(S, act, L, keys);
  if (act.said && act.blip > 0) { x.textAlign = 'center'; S.text(act.said, W / 2, (S.tall ? 690 : Hh) * 0.36, 54, act.said === 'Good' ? '#8dff96' : '#ffb3a3'); }
  act.inset?.(S); const r = act.result; if (!r) return; const bad = r.foul !== null || r.clear === false; let t = r.foul ?? say(act.ev === 'javelin' ? 15015 : 15003, Math.round(r.mark * 1000), act.tier); if (r.clear !== undefined) t = r.clear ? 'Clear' : 'Miss';
  x.textAlign = 'center'; S.text(t, W / 2, S.tall ? 235 : 210, t.length > 12 ? 90 : 130, bad ? '#ff9b87' : '#fffbef');
}
/** real seconds to each moment, coming in from the right to the line that is now @param {Stage} S @param {Act} act @param {import('../field/act.js').Lane} L @param {string} keys */
function strip(S, act, L, keys) {
  const { x, Wu: W, Hu: Hh } = S, w = Math.min(W - 24, 820), X = (W - w) / 2, Y = S.tall ? 754 : Hh - 118, px = Math.min(440, w * 0.7), now = X + Math.min(150, w * 0.24), at = (/** @type {number} */ t) => now + t * px;
  const box = (/** @type {number} */ a, /** @type {number} */ b, /** @type {string} */ c, y = 0, h = H) => { const p = Math.max(X, a), q = Math.min(X + w, b); if (q > p) { x.fillStyle = c; x.fillRect(Math.round(p), Y + y, Math.max(3, Math.round(q - p)), h); } };
  x.fillStyle = '#10152a'; x.fillRect(X - 4, Y - 4, w + 8, H + 8); x.fillStyle = '#222a43'; x.fillRect(X, Y, w, H); if (L.bar) box(L.held ? now : at(L.bar[0]), at(L.bar[1]), '#5c6a96', 20, H - 40);
  for (const d of L.due) { const [soft, hard] = d.k === 'go' ? ['#1f6b2a', GREEN] : ['#8a7419', GOLD]; box(at(d.t - d.w * 2), at(d.line ? d.t + d.w : d.t + d.w * 2), soft); box(at(d.t - d.w), at(d.t + d.w), hard); if (d.line) box(at(d.t + d.w), at(d.t + d.w) + 14, '#d6331f'); }
  x.fillStyle = '#fffbef'; x.fillRect(now - 3, Y - 10, 6, H + 20); x.beginPath(); x.moveTo(now - 12, Y - 18); x.lineTo(now + 12, Y - 18); x.lineTo(now, Y - 4); x.fill();
  // (what each is, over it, where there's room for the word)
  let last = now - 24; x.textAlign = 'center'; for (const d of L.due) { const p = at(d.t); if (p < last + 74 || p > X + w - 10) continue; S.text(d.text, p, Y - 14, 28, d.k === 'go' ? '#8dff96' : GOLD); last = p; }
  S.text(L.held ? 'Holding…' : R.PUSH[act.push], X + w / 2, Y + H + 36, 26, '#fffbef'); if (S.tall) S.text(L.held ? 'Hold on…' : keys, W / 2, Math.min(Hh - 60, 1020), 30, '#8d97bb');
}
