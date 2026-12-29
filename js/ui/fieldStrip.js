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
  let last = now - 24; x.textAlign = 'center'; for (const d of L.due) { const p = at(d.t); if (p < last + 74 || p > X + w - 34) continue; S.text(d.text, p, Y - 14, 28, d.k === 'go' ? '#8dff96' : GOLD); last = p; }
  power(S, act, L, { X, Y: Y + H + 14, w, keys });
}
/** the two that are tapped, and the speed they have built; on a tall screen as big as thumbs need
 * @param {Stage} S @param {Act} act @param {import('../field/act.js').Lane} L @param {{ X: number, Y: number, w: number, keys: string }} o */
function power(S, act, L, { X, Y, w, keys }) {
  const { x, Hu: Hh } = S, over = act.phase !== 'run', h = 30, cw = 56, words = keys === 'Space' ? ['Q', 'E'] : keys === 'A' ? ['LB', 'RB'] : ['Tap', 'Tap'];
  let c = '#e2482f'; if (act.build > 0.55) c = GOLD; if (act.build > 0.82) c = '#7de08a';
  /** @param {number} a @param {number} b @param {number} cw1 @param {number} ch @param {number} i */
  const chip = (a, b, cw1, ch, i) => { const on = act.keys[i] && !over; x.fillStyle = on ? GOLD : '#222a43'; x.fillRect(a, b, cw1, ch); let ink = '#fffbef'; if (over) ink = '#4a5578'; if (on) ink = '#10152a'; x.textAlign = 'center'; x.fillStyle = ink; const z = ch > 60 ? 38 : 26; x.font = `400 ${z}px "Jersey 15", sans-serif`; x.fillText(words[i], a + cw1 / 2, b + ch / 2 + z * 0.3); };
  x.fillStyle = '#10152a'; x.fillRect(X - 4, Y - 4, w + 8, h + 8); if (!S.tall) { chip(X, Y, cw, h, 0); chip(X + w - cw, Y, cw, h, 1); }
  const a = S.tall ? X : X + cw + 6, bw = S.tall ? w : w - 2 * cw - 12; x.fillStyle = '#222a43'; x.fillRect(a, Y, bw, h); x.fillStyle = c; x.fillRect(a, Y, Math.round(bw * Math.min(1, act.build)), h);
  let say = `Speed, ${R.PUSH[act.push].toLowerCase()}`; if (act.ready) say = 'Tap to go'; else if (L.held) say = 'Holding…'; x.textAlign = 'center'; S.text(say, a + bw / 2, Y + 24, 26, '#fffbef');
  if (!S.tall) return; const y = Y + h + 16, ph = Hh - y - 16; S.pads = y * (window.innerHeight / Hh); if (ph > 40) { chip(X, y, w / 2 - 6, ph, 0); chip(X + w / 2 + 6, y, w / 2 - 6, ph, 1); }
}
