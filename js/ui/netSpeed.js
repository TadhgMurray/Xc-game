// The speed of an online race on the screens: the buttons of the lobby, and the one line in the race when someone asks for
// another. Which speeds there are, and who decides, is net/pace.js.

import { esc } from '../util.js';
import { DEF_SPEED, NET_SPEEDS, topSpeed } from '../net/pace.js';
import { segButtons } from './pageKit.js';
import { factsRow } from './facts.js';
import { measured } from './paceTrial.js';

/** @typedef {import('../net/protocol.js').Player} Player */
/** @typedef {{ setup?: { speed?: number, full?: true }, pl?: Player[], pub?: boolean, gv?: number }} RaceLobby */
/** @typedef {{ v: number, idx: number, yes: number, need: number }} AskSnap */
/** @typedef {{ idx: number, pid?: string, pname?: string, done: boolean, out?: unknown, ath: { first: string } }} Person */

/** what a race starts with @param {{ lobby: RaceLobby, list?: () => Player[] }} S @param {number} n runners */
export function speedRules(S, n) {
  const L = S.lobby, s = L.setup ?? {}, { top } = topSpeed(S.list?.() ?? L.pl ?? [], n);
  return { speed: s.speed ?? DEF_SPEED, full: !!s.full, open: !!L.pub, top };
}
/** the race's speed buttons past what everyone's device holds: not to be pressed
 * @param {{ querySelectorAll?: (s: string) => Iterable<HTMLElement> }} root @param {number} top */
export function limitSpeeds(root, top) {
  for (const b of root.querySelectorAll?.('#speed [data-sp]') ?? []) /** @type {HTMLButtonElement} */ (b).disabled = Number(b.dataset.sp) > top;
}
/** @param {number} v */
const x = (v) => `${v}×`;

/** The lobby's speed row. @param {{ speed?: number, full?: true }} s @param {Player[]} pl @param {number} n runners */
export function speedRow(s, pl, n) {
  const { top, by } = topSpeed(pl, n), v = Math.min(s.speed ?? DEF_SPEED, top);
  const seg = segButtons(NET_SPEEDS.map((k) => [k, x(k)]), v).replace(/data-v="(\d+)"/g, (m, k) => (Number(k) > top ? `${m} disabled` : m));
  const end = v > DEF_SPEED ? `<div class="seg" data-s="full">${segButtons([['0', 'Finish at 2×'], ['1', `Finish at ${x(v)}`]], s.full ? '1' : '0')}</div>` : '';
  return `<div class="mp-speed"><span class="label">Speed</span><div class="seg" data-s="speed">${seg}</div>${end}${by ? `<p class="muted mp-small">${esc(by.name)}'s device can't go past ${x(top)}.</p>` : ''}</div>`;
}
/** and as the others read it @param {{ speed?: number, full?: true }} s @param {Player[]} pl @param {number} n */
export function speedFact(s, pl, n) {
  const { top } = topSpeed(pl, n), v = Math.min(s.speed ?? DEF_SPEED, top);
  return v > DEF_SPEED && !s.full ? `${x(v)}, finish at 2×` : x(v);
}
/** a press in the speed row, as the race's settings @template {{ speed?: number, full?: true }} T @param {T} s @param {string} k @param {string} v @returns {T} */
export function pickSpeed(s, k, v) {
  const o = { ...s };
  if (k === 'speed') o.speed = Number(v); else if (v === '1') o.full = true; else delete o.full;
  return o;
}

/** a career's meet, before its field is drawn */
const MEET = 150;
/** @typedef {{ lobby: RaceLobby, list(): Player[], closed: boolean, setSetup(s: unknown): unknown, setMe(m: Partial<Player>): void }} HostLike */
/** The speed row of a career's live meet, for its host. @param {HostLike} S */
export const meetSpeed = (S) => `<div id="mt-speed">${speedRow(S.lobby.setup ?? {}, S.list(), MEET)}</div>`;
/** ...with its buttons working @param {HostLike} S */
export function bindMeetSpeed(S) {
  const el = document.getElementById('mt-speed');
  if (el) el.onclick = (e) => {
    const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('button[data-v]')), g = /** @type {HTMLElement | null} */ (b?.closest('[data-s]') ?? null);
    if (!b || !g) return;
    S.setSetup(pickSpeed(S.lobby.setup ?? {}, String(g.dataset.s), String(b.dataset.v)));
    el.innerHTML = speedRow(S.lobby.setup ?? {}, S.list(), MEET);
  };
}
/** and what the others are told of it, before the start @param {{ lobby: RaceLobby | null }} S */
export function showMeetSpeed(S) {
  const el = document.getElementById('mt-speed'), L = S.lobby;
  if (el && L) el.innerHTML = factsRow([['Speed', speedFact(L.setup ?? {}, L.pl ?? [], MEET)]]);
}
/** this device measured, and the others told @param {{ me: Partial<Player>, closed: boolean, setMe(m: Partial<Player>): void }} S */
export function measureFor(S) {
  void measured().then((pc) => { if (!S.closed && S.me.pc !== pc) S.setMe({ pc }); });
}

/** Someone wants another speed: one line, which is itself the button that agrees. */
export class AskLine {
  /** @param {{ querySelector?: (s: string) => HTMLElement | null, querySelectorAll?: (s: string) => Iterable<Element>, prepend?: (n: Node) => void }} root @param {Person[]} humans @param {string} pid */
  constructor(root, humans, pid) {
    this.root = root; this.humans = humans; this.pid = pid; this.said = '';
    /** @type {HTMLButtonElement | null} */ this.el = null;
  }
  /** @param {AskSnap | null} a */
  show(a) {
    const k = a ? `${a.v},${a.idx},${a.yes},${a.need}` : '';
    if (k === this.said) return;
    this.said = k;
    for (const b of this.root.querySelectorAll?.('#speed .asked') ?? []) b.classList.remove('asked');
    if (!a) { this.el?.remove(); this.el = null; return; }
    if (typeof document === 'undefined') return;
    if (!this.el) { this.el = document.createElement('button'); this.el.className = 'mp-ask'; /** @type {ParentNode} */ (this.root.querySelector?.('#speed')?.parentElement ?? this.root).prepend(this.el); }
    const who = this.humans.find((r) => r.idx === a.idx), mine = who?.pid === this.pid;
    this.el.dataset.sp = String(a.v);
    this.el.innerHTML = `<b>${esc(mine ? 'You' : who?.pname ?? who?.ath.first ?? '')}</b> ${x(a.v)}? <span>${a.yes}/${a.need}</span>`;
    this.root.querySelector?.(`#speed [data-sp="${a.v}"]`)?.classList.add('asked');
  }
  remove() { this.el?.remove(); this.el = null; }
}
